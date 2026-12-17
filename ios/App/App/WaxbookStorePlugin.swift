import Capacitor
import StoreKit

/// StoreKit is the source of truth. The web layer never supplies receipts or ownership.
@objc(WaxbookStorePlugin)
public final class WaxbookStorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WaxbookStorePlugin"
    public let jsName = "WaxbookStore"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ownership", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "delivered", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise)
    ]

    private static let ids: Set<String> = ["no_ads", "premium_books"]
    private var updates: Task<Void, Never>?
    @MainActor private var purchasing = false
    @MainActor private var currentProducts = Set<String>()

    public override func load() {
        // Listen from launch for Ask to Buy approvals, purchases on other devices and refunds.
        updates = Task { @MainActor [weak self] in
            for await update in StoreKit.Transaction.updates {
                guard let self, !Task.isCancelled else { return }
                guard case .verified(let transaction) = update,
                      Self.ids.contains(transaction.productID),
                      transaction.productType == .nonConsumable else { continue }
                self.notifyListeners("purchasesChanged", data: [:])
            }
        }
    }

    deinit {
        updates?.cancel()
    }

    @objc func products(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                let products = try await Product.products(for: Self.ids)
                let items = products.filter { $0.type == .nonConsumable }.map {
                    ["id": $0.id, "price": $0.displayPrice]
                }
                call.resolve(["products": items])
            } catch {
                call.reject("The App Store catalog is unavailable.", "STORE_UNAVAILABLE", error)
            }
        }
    }

    @objc func ownership(_ call: CAPPluginCall) {
        let restore = call.getBool("restore") ?? false
        Task { @MainActor in
            if restore {
                // Sync can prompt for credentials, so only do this on an explicit restore.
                do {
                    try await AppStore.sync()
                } catch {
                    call.reject("Could not restore purchases.", "RESTORE_FAILED", error)
                    return
                }
            }
            var owned = Set<String>()
            for await result in StoreKit.Transaction.currentEntitlements {
                guard case .verified(let transaction) = result,
                      transaction.productType == .nonConsumable,
                      transaction.revocationDate == nil,
                      Self.ids.contains(transaction.productID) else { continue }
                owned.insert(transaction.productID)
            }
            self.currentProducts = owned
            call.resolve(["owned": Array(owned)])
        }
    }

    // The game confirms it applied the snapshot. Recover unfinished deliveries
    // from an interrupted session using StoreKit's verified transaction history.
    @objc func delivered(_ call: CAPPluginCall) {
        Task { @MainActor in
            for await result in StoreKit.Transaction.unfinished {
                guard case .verified(let transaction) = result,
                      transaction.productType == .nonConsumable,
                      Self.ids.contains(transaction.productID),
                      self.currentProducts.contains(transaction.productID) || transaction.revocationDate != nil
                else { continue }
                await transaction.finish()
            }
            call.resolve()
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), Self.ids.contains(id) else {
            call.reject("Unknown product.", "INVALID_PRODUCT")
            return
        }
        Task { @MainActor in
            guard !self.purchasing else {
                call.reject("A purchase is already in progress.", "BUSY")
                return
            }
            self.purchasing = true
            defer { self.purchasing = false }
            do {
                let catalog = try await Product.products(for: [id])
                guard let product = catalog.first(where: { $0.id == id && $0.type == .nonConsumable }) else {
                    call.reject("Product unavailable.", "ITEM_UNAVAILABLE")
                    return
                }
                switch try await product.purchase() {
                case .success(let result):
                    guard case .verified(let transaction) = result,
                          transaction.productID == id,
                          transaction.revocationDate == nil else {
                        call.reject("Purchase verification failed.", "UNVERIFIED")
                        return
                    }
                    call.resolve(["status": "completed"])
                case .pending:
                    call.resolve(["status": "pending"])
                case .userCancelled:
                    call.resolve(["status": "cancelled"])
                @unknown default:
                    call.reject("Unknown purchase result.", "PURCHASE_FAILED")
                }
            } catch {
                call.reject("The App Store could not finish this purchase.", "PURCHASE_FAILED", error)
            }
        }
    }
}
