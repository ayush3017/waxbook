package com.cozypuzzleworks.waxbook;

import static com.android.billingclient.api.BillingClient.BillingResponseCode.*;

import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Consumer;

@CapacitorPlugin(name = "WaxbookStore")
public final class WaxbookStorePlugin extends Plugin implements BillingClientStateListener {
    private static final List<String> IDS = Arrays.asList("no_ads", "premium_books");
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Consumer<Boolean>> waiting = new ArrayList<>();
    private final Set<String> acknowledging = new HashSet<>();
    private List<String> awaitingDelivery = Collections.emptyList();
    private BillingClient client;
    private PluginCall checkout;
    private boolean connected;
    private boolean destroyed;

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener((result, purchases) -> main.post(() -> onPurchases(result, purchases)))
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    // Serialize startup and billing callbacks on the main thread. Subsequent
    // service reconnects are handled by BillingClient itself.
    private void ready(PluginCall call, Runnable action) {
        main.post(() -> {
            if (destroyed) {
                call.reject("Store closed.");
            } else if (connected) {
                action.run();
            } else {
                waiting.add(ok -> {
                    if (ok) action.run();
                    else call.reject("Google Play is unavailable.", "STORE_UNAVAILABLE");
                });
                if (waiting.size() == 1) client.startConnection(this);
            }
        });
    }

    @Override
    public void onBillingSetupFinished(BillingResult result) {
        main.post(() -> {
            if (destroyed) return;
            connected = result.getResponseCode() == OK;
            List<Consumer<Boolean>> callbacks = new ArrayList<>(waiting);
            waiting.clear();
            for (Consumer<Boolean> callback : callbacks) callback.accept(connected);
        });
    }

    @Override
    public void onBillingServiceDisconnected() {
        // Auto-reconnect on the next operation.
    }

    private void queryProducts(PluginCall call, Consumer<List<ProductDetails>> success) {
        List<QueryProductDetailsParams.Product> items = new ArrayList<>();
        for (String id : IDS) {
            items.add(QueryProductDetailsParams.Product.newBuilder()
                .setProductType(BillingClient.ProductType.INAPP).setProductId(id).build());
        }
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder().setProductList(items).build();
        client.queryProductDetailsAsync(params, (result, catalog) -> main.post(() -> {
            if (destroyed) return;
            if (result.getResponseCode() != OK) {
                if (checkout == call) checkout = null;
                call.reject("Google Play catalog unavailable.", "STORE_UNAVAILABLE");
                return;
            }
            success.accept(catalog.getProductDetailsList());
        }));
    }

    // Each permanent upgrade uses the default buy option. Never select a rental.
    private ProductDetails.OneTimePurchaseOfferDetails offer(ProductDetails product) {
        ProductDetails.OneTimePurchaseOfferDetails option = product.getOneTimePurchaseOfferDetails();
        if (option == null || option.getRentalDetails() != null || option.getPreorderDetails() != null) return null;
        return option;
    }

    @PluginMethod
    public void products(PluginCall call) {
        ready(call, () -> queryProducts(call, catalog -> {
            JSArray items = new JSArray();
            for (ProductDetails product : catalog) {
                ProductDetails.OneTimePurchaseOfferDetails option = offer(product);
                if (option == null || !IDS.contains(product.getProductId())) continue;
                items.put(new JSObject().put("id", product.getProductId()).put("price", option.getFormattedPrice()));
            }
            call.resolve(new JSObject().put("products", items));
        }));
    }

    @PluginMethod
    public void purchase(PluginCall call) {
        String id = call.getString("id");
        if (!IDS.contains(id)) {
            call.reject("Unknown product.", "INVALID_PRODUCT");
            return;
        }
        ready(call, () -> {
            if (checkout != null) {
                call.reject("A purchase is already in progress.", "BUSY");
                return;
            }
            checkout = call;
            // Fetch fresh ProductDetails. Play can invalidate old offer tokens.
            queryProducts(call, catalog -> {
                for (ProductDetails product : catalog) {
                    if (!id.equals(product.getProductId())) continue;
                    ProductDetails.OneTimePurchaseOfferDetails option = offer(product);
                    if (option == null) break;
                    BillingFlowParams.ProductDetailsParams.Builder item =
                        BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product);
                    String token = option.getOfferToken();
                    if (token != null && !token.isEmpty()) item.setOfferToken(token);
                    BillingFlowParams flow = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(item.build())).build();
                    BillingResult result = client.launchBillingFlow(getActivity(), flow);
                    if (result.getResponseCode() != OK) onPurchases(result, null);
                    return;
                }
                checkout = null;
                call.reject("Product unavailable.", "ITEM_UNAVAILABLE");
            });
        });
    }

    private void onPurchases(BillingResult result, List<Purchase> purchases) {
        if (destroyed) return;
        int code = result.getResponseCode();
        PluginCall call = checkout;
        if (code == OK || code == ITEM_ALREADY_OWNED) {
            // The callback is only a signal. The JS side always queries Play
            // for a complete ownership snapshot before unlocking anything.
            notifyListeners("purchasesChanged", new JSObject());
        }
        if (call == null) return;
        String status;
        if (code == USER_CANCELED) {
            status = "cancelled";
        } else if (code == ITEM_ALREADY_OWNED) {
            status = "completed";
        } else if (code == OK && purchases != null && !purchases.isEmpty()) {
            Purchase match = null;
            for (Purchase purchase : purchases) {
                if (purchase.getProducts().contains(call.getString("id"))) match = purchase;
            }
            // A deferred payment for a different item can complete during checkout.
            if (match == null) return;
            status = match.getPurchaseState() == Purchase.PurchaseState.PENDING ? "pending" : "completed";
        } else {
            checkout = null;
            call.reject("Google Play could not finish this purchase.", "PURCHASE_FAILED");
            return;
        }
        checkout = null;
        call.resolve(new JSObject().put("status", status));
    }

    private boolean validPurchase(Purchase purchase) {
        if (!getContext().getPackageName().equals(purchase.getPackageName()) ||
            purchase.getPurchaseToken().isEmpty() || purchase.getSignature().isEmpty()) return false;
        String key = getContext().getString(R.string.play_billing_public_key);
        if (key.isEmpty()) return true; // Direct BillingClient query, no additional local signature check.
        try {
            Signature verifier = Signature.getInstance("SHA1withRSA");
            verifier.initVerify(KeyFactory.getInstance("RSA")
                .generatePublic(new X509EncodedKeySpec(Base64.decode(key, Base64.DEFAULT))));
            verifier.update(purchase.getOriginalJson().getBytes(StandardCharsets.UTF_8));
            return verifier.verify(Base64.decode(purchase.getSignature(), Base64.DEFAULT));
        } catch (IllegalArgumentException | GeneralSecurityException invalid) {
            return false;
        }
    }

    @PluginMethod
    public void ownership(PluginCall call) {
        // Querying active INAPP purchases also restores a reinstall on the same Play account.
        ready(call, () -> client.queryPurchasesAsync(QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP).build(), (result, purchases) -> main.post(() -> {
                if (destroyed) return;
                if (result.getResponseCode() != OK) {
                    call.reject("Could not check purchases.", "STORE_UNAVAILABLE");
                    return;
                }
                Set<String> owned = new HashSet<>();
                Set<String> pending = new HashSet<>();
                List<String> tokens = new ArrayList<>();
                for (Purchase purchase : purchases) {
                    if (Collections.disjoint(purchase.getProducts(), IDS)) continue;
                    if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                        pending.addAll(purchase.getProducts());
                    } else if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                        if (!validPurchase(purchase)) {
                            call.reject("Purchase verification failed.", "UNVERIFIED");
                            return;
                        }
                        owned.addAll(purchase.getProducts());
                        if (!purchase.isAcknowledged()) tokens.add(purchase.getPurchaseToken());
                    }
                }
                owned.retainAll(IDS);
                pending.retainAll(IDS);
                awaitingDelivery = tokens;
                call.resolve(new JSObject().put("owned", new JSArray(owned)).put("pending", new JSArray(pending)));
            })));
    }

    @PluginMethod
    public void delivered(PluginCall call) {
        // The game applied the snapshot. Only acknowledge tokens verified in that query.
        ready(call, () -> {
            for (String token : awaitingDelivery) acknowledge(token, 0);
            awaitingDelivery = Collections.emptyList();
            call.resolve();
        });
    }

    // These products are non-consumable. Retry transient failures and check again
    // on every app foreground, including after process death.
    private void acknowledge(String token, int attempt) {
        if (destroyed || !acknowledging.add(token)) return;
        client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(token).build(),
            result -> main.post(() -> {
                acknowledging.remove(token);
                if (result.getResponseCode() != OK && attempt < 3 && !destroyed) {
                    main.postDelayed(() -> acknowledge(token, attempt + 1), 2000L << attempt);
                }
            }));
    }

    @Override
    protected void handleOnResume() {
        // Returning from a payment app doesn't always trigger WebView visibilitychange.
        if (!destroyed) notifyListeners("purchasesChanged", new JSObject());
    }

    @Override
    protected void handleOnDestroy() {
        destroyed = true;
        main.removeCallbacksAndMessages(null);
        waiting.clear();
        checkout = null;
        client.endConnection();
    }
}
