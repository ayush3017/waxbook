import { test, expect, type Page } from '@playwright/test';

async function openBooks(page: Page) {
  await page.locator('#album').click();
  await page.getByRole('button', { name: 'Premium books', exact: true }).click();
  await expect(page.locator('#premium-books')).toBeInViewport();
}

test('Public web shows locked book art and ignores any previously cached native ownership', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('waxbook_books', 'yes'));
  await page.goto('/');
  await openBooks(page);
  await expect(page.getByRole('button', { name: /🔒/ })).toHaveCount(6);
  await page.getByRole('button', { name: '🔒 Lantern' }).click();
  await expect(page.locator('.store')).toContainText('iOS and Android apps');
  await expect(page.getByRole('button', { name: 'Remove ads', exact: true })).toBeVisible();
  await expect(page.getByText('Restore purchases')).toHaveCount(0);
});

async function preview(page: Page) {
  await page.route('**/index.html', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      '<head>',
      '<head><meta name="waxbook-preview" content="books">'
    );
    await route.fulfill({ response, body });
  });
  await page.goto('/index.html');
}

test('The phone preview explains Remove ads beside premium books without granting a purchase', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await preview(page);
  await page.locator('#btn-studio-menu').tap();
  const store = page.locator('.store');
  const books = store.getByRole('button', { name: 'Play premium books' });
  const ads = store.getByRole('button', { name: 'Remove ads', exact: true });
  await expect(books).toBeInViewport();
  await expect(ads).toBeInViewport();
  await expect(store).toContainText('already ad-free');
  await ads.tap();
  await expect(ads).toHaveAttribute('aria-expanded', 'true');
  await expect(store.getByText(/iOS and Android apps/)).toBeVisible();
  await expect(store).toContainText('unlimited hints');
  await ads.tap();
  await expect(ads).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => localStorage.getItem('chromapress_ads_removed_v1'))).toBeNull();
  await books.tap();
  await expect(page.locator('#premium-books')).toBeInViewport();
});

test('Local preview plays the six premium prints without persisting an unlock', async ({ page }) => {
  await preview(page);
  for (const name of ['Lantern', 'Paper fan', 'Firework', 'Fir tree', 'Mittens', 'Snowflake']) {
    await openBooks(page);
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.locator('#level-subtitle')).toHaveText(name);
  }
  expect(await page.evaluate(() => localStorage.getItem('waxbook_books'))).toBeNull();
  await page.goto('/');
  await openBooks(page);
  await expect(page.getByRole('button', { name: '🔒 Mittens' })).toBeVisible();
});

// Exercise the actual Capacitor JS proxy with only its native side replaced.
async function mockStore(page: Page, platform: 'ios' | 'android', owned: string[] = []) {
  const initial = { platform, owned };
  await page.addInitScript(({ platform, owned }) => {
    const win = window as any;
    const state = (win.testStore = {
      owned,
      pending: [] as string[],
      next: 'cancelled',
      restores: 0,
      deliveries: [] as string[][],
      changed: () => {},
    });
    if (platform === 'android') win.androidBridge = {};
    else win.webkit = { messageHandlers: { bridge: {} } };
    win.Capacitor = {
      PluginHeaders: [
        {
          name: 'WaxbookStore',
          methods: [
            ...['products', 'ownership', 'purchase', 'delivered'].map((name) => ({ name, rtype: 'promise' })),
            { name: 'addListener', rtype: 'callback' },
          ],
        },
      ],
      nativeCallback(plugin: string, method: string, options: any, callback: () => void) {
        if (plugin === 'WaxbookStore' && method === 'addListener' && options.eventName === 'purchasesChanged')
          state.changed = callback;
        return 'listener';
      },
      async nativePromise(plugin: string, method: string, options: any) {
        if (plugin !== 'WaxbookStore' || localStorage.getItem('offline')) throw Error('Unavailable');
        if (method === 'products')
          return {
            products: [
              { id: 'no_ads', price: '£1.49' },
              { id: 'premium_books', price: '£2.99' },
            ],
          };
        if (method === 'ownership') {
          if (options.restore) state.restores++;
          return {
            owned: [...state.owned],
            ...(platform === 'android' ? { pending: [...state.pending] } : {}),
          };
        }
        if (method === 'delivered') {
          state.deliveries.push([
            localStorage.getItem('waxbook_books') ?? '',
            localStorage.getItem('chromapress_ads_removed_v1') ?? '',
          ]);
          return;
        }
        if (method !== 'purchase') throw Error('Unknown method');
        if (state.next === 'pending') state.pending.push(options.id);
        if (state.next === 'completed') state.owned.push(options.id);
        return { status: state.next === 'unconfirmed' ? 'completed' : state.next };
      },
    };
  }, initial);
}

for (const platform of ['web', 'ios', 'android'] as const) {
  test(`${platform} keeps the privacy policy separate from ad controls`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    if (platform !== 'web') await mockStore(page, platform, ['no_ads']);
    await page.goto('/');
    await page.locator('#btn-studio-menu').tap();
    const policy = page.getByRole('link', { name: 'Privacy Policy', exact: true });
    const url = 'https://irontidestudios.com/privacy/';
    await expect(policy).toHaveAttribute('href', url);
    await policy.scrollIntoViewIfNeeded();
    await expect(policy).toBeInViewport();
    const consent = page.getByRole('button', { name: 'Ad privacy options' });
    if (platform === 'web') {
      await expect(policy).toHaveAttribute('target', '_blank');
      await expect(consent).toHaveCount(0);
      await page.context().route(url, (route) => route.fulfill({ body: 'Privacy Policy' }));
      const [tab] = await Promise.all([page.waitForEvent('popup'), policy.tap()]);
      await expect(tab).toHaveURL(url);
      await tab.close();
      await expect(policy).toBeInViewport();
    } else {
      await expect(page.getByText('✓ Ad-free')).toBeVisible();
      await expect(consent).toHaveCount(0);
      await expect(page.getByText('Ads are off on this device.')).toBeVisible();
      await expect(page.getByText('Retry privacy check')).toBeHidden();
    }
  });
}

test('Android checkout honors cancellation, delayed payment, revocation, ad removal and offline access', async ({
  page,
}) => {
  await mockStore(page, 'android');
  await preview(page);
  await openBooks(page);
  await page.getByRole('button', { name: '🔒 Lantern' }).click();
  const pack = page.getByRole('button', { name: /Paper Lanterns .*£2.99/ });
  await pack.click();
  await expect(page.locator('.store').getByRole('status')).toContainText('cancelled');
  await page.evaluate(() => ((window as any).testStore.next = 'pending'));
  await pack.click();
  await expect(page.getByRole('button', { name: /Winter Walk .* Pending/ })).toBeDisabled();
  await expect(page.getByText('Play premium books')).toHaveCount(0);
  await page.evaluate(() => {
    const state = (window as any).testStore;
    state.owned = ['premium_books'];
    state.pending = [];
    state.next = 'completed';
    state.changed();
  });
  await expect(page.getByText('Play premium books')).toBeVisible();
  await page.getByRole('button', { name: /Remove ads .*£1.49/ }).click();
  await expect(page.getByText('✓ Ad-free')).toBeVisible();
  await expect(page.getByText('Ads are off on this device.')).toBeVisible();
  await expect(page.getByText('Retry privacy check')).toBeHidden();
  await expect(page.getByText('Claim Sunshine cover')).toBeVisible();
  expect(await page.evaluate(() => (window as any).testStore.deliveries)).toEqual([
    ['no', ''],
    ['yes', ''],
    ['yes', '1'],
  ]);
  await page.evaluate(() => localStorage.setItem('offline', 'yes'));
  await page.reload();
  await page.locator('#btn-studio-menu').click();
  await page.getByText('Restore purchases').click();
  await expect(page.locator('.store').getByRole('status')).toContainText('Could not restore');
  await expect(page.getByText('✓ Ad-free')).toBeVisible();
  await page.getByText('Play premium books').click();
  await expect(page.getByRole('button', { name: 'Lantern', exact: true })).toBeVisible();
  await page.evaluate(() => {
    localStorage.removeItem('offline');
    window.dispatchEvent(new Event('online'));
  });
  await expect(page.getByRole('button', { name: '🔒 Lantern' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('chromapress_ads_removed_v1'))).toBe('0');
});

test('iOS requires confirmed ownership and supports explicit restore with a missing catalog', async ({
  page,
}) => {
  await mockStore(page, 'ios');
  await page.goto('/');
  await page.locator('#btn-studio-menu').click();
  await page.evaluate(() => ((window as any).testStore.next = 'unconfirmed'));
  await page.getByRole('button', { name: /Winter Walk .*£2.99/ }).click();
  await expect(page.locator('.store').getByRole('status')).toContainText('Waiting for payment');
  await expect(page.getByText('Play premium books')).toHaveCount(0);
  await page.locator('#btn-sheet-close').click();
  await page.evaluate(() => localStorage.setItem('offline', 'yes'));
  await page.locator('#btn-studio-menu').click();
  await expect(page.getByRole('button', { name: /Remove ads .*Unavailable/ })).toBeDisabled();
  await page.evaluate(() => {
    localStorage.removeItem('offline');
    (window as any).testStore.owned = ['premium_books', 'no_ads'];
  });
  await page.getByText('Restore purchases').click();
  await expect(page.locator('.store').getByRole('status')).toContainText('Purchases restored');
  expect(await page.evaluate(() => (window as any).testStore.restores)).toBe(1);
  expect(await page.evaluate(() => (window as any).testStore.deliveries.at(-1))).toEqual(['yes', '1']);
  await expect(page.getByText('✓ Ad-free')).toBeVisible();
  await page.getByText('Play premium books').click();
  await page.getByRole('button', { name: 'Mittens', exact: true }).click();
  await expect(page.locator('#level-subtitle')).toHaveText('Mittens');
});
