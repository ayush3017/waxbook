import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isAdsRemoved, setAdsRemoved } from './ads';

export type ProductId = 'no_ads' | 'premium_books';
export interface Offer {
  id: ProductId;
  price: string;
}
interface Ownership {
  owned: string[];
  pending?: string[];
}
type Status = 'completed' | 'cancelled' | 'pending';
interface NativeStore {
  products(): Promise<{ products: Offer[] }>;
  ownership(options: { restore: boolean }): Promise<Ownership>;
  delivered(): Promise<void>;
  purchase(options: { id: ProductId }): Promise<{ status: Status }>;
  addListener(name: 'purchasesChanged', fn: () => void): Promise<PluginListenerHandle>;
}

const store = registerPlugin<NativeStore>('WaxbookStore');
export const storeEnabled = Capacitor.isNativePlatform();
export const previewBooks =
  !storeEnabled &&
  (import.meta.env.DEV ||
    document.querySelector('meta[name="waxbook-preview"]')?.getAttribute('content') === 'books');

let premium = false;
if (storeEnabled) {
  try {
    premium = localStorage.getItem('waxbook_books') === 'yes';
  } catch {
    /* A successful store query still works without storage. */
  }
}
export const ownsBooks = () => premium || previewBooks;
let pending = new Set<string>();
export const isPending = (id: ProductId) => pending.has(id);
let changed = () => {};
let busy = false;
export const checkoutBusy = () => busy;

// Queue snapshots so an older foreground refresh can't overwrite a completed purchase.
// Keep the last known grants when the store cannot be reached.
let queue = Promise.resolve();
function refresh(restore = false) {
  const next = queue.then(async () => {
    const result = await store.ownership({ restore });
    if (!Array.isArray(result.owned)) throw Error('Invalid ownership response');
    premium = result.owned.includes('premium_books');
    if (result.pending) pending = new Set(result.pending);
    for (const id of result.owned) pending.delete(id);
    try {
      localStorage.setItem('waxbook_books', premium ? 'yes' : 'no');
    } catch {
      /* Session only */
    }
    void setAdsRemoved(result.owned.includes('no_ads'));
    changed();
    // Finish only after applying the unlock. A later refresh retries interrupted deliveries.
    await store.delivered().catch(() => {});
  });
  queue = next.catch(() => {});
  return next;
}

export async function setupShop(onChange: () => void) {
  if (!storeEnabled) return;
  changed = onChange;
  const update = () => {
    void refresh().catch(() => {});
  };
  void store.addListener('purchasesChanged', update).catch(() => {});
  // Android's native onResume also covers payment apps that leave the WebView visible.
  if (Capacitor.getPlatform() === 'ios') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) update();
    });
  }
  window.addEventListener('online', update);
  await refresh();
}

export async function offers(): Promise<Offer[]> {
  if (!storeEnabled) return [];
  const { products } = await store.products();
  return products.filter((item) => (item.id === 'no_ads' || item.id === 'premium_books') && !!item.price);
}

export async function buy(id?: ProductId): Promise<Status> {
  if (!storeEnabled || busy) throw Error('Store unavailable');
  busy = true;
  changed();
  try {
    if (!id) {
      await refresh(true);
      return 'completed';
    }
    const { status } = await store.purchase({ id });
    if (status === 'cancelled') return status;
    if (status === 'pending') {
      pending.add(id);
      return status;
    }
    // Neither the purchase callback nor the selected button is proof of ownership.
    await refresh();
    if (id === 'no_ads' ? isAdsRemoved() : premium) return 'completed';
    pending.add(id);
    return 'pending';
  } finally {
    busy = false;
    changed();
  }
}
