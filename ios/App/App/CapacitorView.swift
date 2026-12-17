import SwiftUI
import Capacitor

private final class WaxbookBridgeController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(WaxbookStorePlugin())
        if let id = Bundle.main.object(forInfoDictionaryKey: "WaxbookRushLeaderboardID") as? String,
           !id.isEmpty {
            bridge?.registerPluginInstance(WaxbookLeaderboardPlugin(leaderboardID: id))
        }
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        WaxbookBridgeController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
