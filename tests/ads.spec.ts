import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { releaseUnits, testUnits } from '../src/services/adUnits';

test('Release ad units belong to their native AdMob apps and use distinct IDs', () => {
  const android = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  const ios = readFileSync('ios/App/App/Info.plist', 'utf8');
  const apps = {
    android: android.match(
      /android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"\s+android:value="([^"]+)"/
    )?.[1],
    ios: ios.match(/<key>GADApplicationIdentifier<\/key>\s*<string>([^<]+)<\/string>/)?.[1],
  };
  const used = new Set<string>();
  for (const platform of ['android', 'ios'] as const) {
    const app = apps[platform]!;
    expect(app).toMatch(/^ca-app-pub-\d{16}~\d{10}$/);
    const publisher = app.split('~')[0];
    expect(publisher).not.toBe('ca-app-pub-3940256099942544');
    for (const unit of [releaseUnits[platform].interstitial, releaseUnits[platform].rewarded]) {
      expect(unit).toMatch(/^ca-app-pub-\d{16}\/\d{10}$/);
      expect(unit.split('/')[0]).toBe(publisher);
      expect(used.has(unit)).toBe(false);
      used.add(unit);
    }
  }
  expect(apps.ios).not.toBe(apps.android);
});

// Mock the native SDK so checking Release never requests live inventory.
for (const platform of ['android', 'ios'] as const) {
  for (const debug of [true, false]) {
    test(`${platform} ${debug ? 'Debug' : 'Release'} requests the right interstitial and rewarded units`, async ({
      page,
    }) => {
      await page.addInitScript(
        ({ platform, debug }) => {
          const win = window as any;
          const calls = (win.adCalls = {} as Record<string, unknown>);
          localStorage.setItem('waxbook_opened', '1');
          if (platform === 'android') win.androidBridge = {};
          else win.webkit = { messageHandlers: { bridge: {} } };
          win.Capacitor = {
            DEBUG: debug,
            PluginHeaders: [
              {
                name: 'AdMob',
                methods: [
                  ...[
                    'initialize',
                    'trackingAuthorizationStatus',
                    'requestConsentInfo',
                    'prepareInterstitial',
                    'prepareRewardVideoAd',
                    'showBanner',
                  ].map((name) => ({ name, rtype: 'promise' })),
                  { name: 'addListener', rtype: 'callback' },
                ],
              },
            ],
            nativeCallback() {
              return 'listener';
            },
            async nativePromise(plugin: string, method: string, options: unknown) {
              if (plugin !== 'AdMob') throw Error('Unavailable');
              calls[method] = options;
              if (method === 'trackingAuthorizationStatus') return { status: 'authorized' };
              if (method === 'requestConsentInfo') {
                return {
                  status: 'NOT_REQUIRED',
                  privacyOptionsRequirementStatus: 'NOT_REQUIRED',
                  canRequestAds: true,
                };
              }
              return {};
            },
          };
        },
        { platform, debug }
      );
      await page.goto('/');
      await page.waitForFunction(() => !!(window as any).adCalls.prepareRewardVideoAd);
      const calls = await page.evaluate(() => (window as any).adCalls);
      const units = (debug ? testUnits : releaseUnits)[platform];
      expect(calls.initialize.initializeForTesting).toBe(debug);
      expect(calls.prepareInterstitial.adId).toBe(units.interstitial);
      expect(calls.prepareRewardVideoAd.adId).toBe(units.rewarded);
      expect(calls.prepareInterstitial.isTesting).toBeFalsy();
      expect(calls.prepareRewardVideoAd.isTesting).toBeFalsy();
      expect(calls.showBanner).toBeUndefined();
      await page.locator('#btn-studio-menu').tap();
      await expect(page.getByRole('button', { name: 'Ad privacy options' })).toHaveCount(0);
      await expect(page.getByText(/Google has no additional ad privacy options/)).toBeVisible();
      await expect(page.getByRole('link', { name: 'Privacy Policy' })).toBeVisible();
    });
  }
}

async function privacyDrawer(page: Page, platform: 'ios' | 'android', failCheck = false) {
  await page.addInitScript(
    ({ platform, failCheck }) => {
      const win = window as any;
      if (platform === 'ios') win.webkit = { messageHandlers: { bridge: {} } };
      else win.androidBridge = {};
      const state = (win.privacyTest = {
        calls: [] as string[],
        failCheck,
        failForm: false,
        failInitialization: false,
        allowAds: false,
        hold: false,
        initialConsent: true,
        dismiss: () => {},
      });
      win.Capacitor = {
        PluginHeaders: [
          {
            name: 'AdMob',
            methods: [
              ...[
                'initialize',
                'trackingAuthorizationStatus',
                'requestConsentInfo',
                'showConsentForm',
                'showPrivacyOptionsForm',
                'prepareRewardVideoAd',
                'prepareInterstitial',
              ].map((name) => ({ name, rtype: 'promise' })),
              { name: 'addListener', rtype: 'callback' },
            ],
          },
        ],
        nativeCallback: () => 'listener',
        async nativePromise(plugin: string, method: string) {
          if (plugin !== 'AdMob') throw Error('Unavailable');
          state.calls.push(method);
          if (method === 'initialize' && state.failInitialization) throw Error('Ad SDK unavailable');
          if (method === 'trackingAuthorizationStatus') return { status: 'denied' };
          if (method === 'requestConsentInfo' || method === 'showConsentForm') {
            if (state.failCheck) throw Error('Consent information unavailable');
            if (method === 'showConsentForm') state.initialConsent = false;
            return {
              status: state.initialConsent ? 'REQUIRED' : 'OBTAINED',
              isConsentFormAvailable: state.initialConsent,
              privacyOptionsRequirementStatus: state.initialConsent ? 'UNKNOWN' : 'REQUIRED',
              canRequestAds: state.allowAds,
            };
          }
          if (method === 'showPrivacyOptionsForm') {
            if (state.failForm) throw Error('Form unavailable');
            if (state.hold) await new Promise<void>((resolve) => (state.dismiss = resolve));
          }
          return {};
        },
      };
    },
    { platform, failCheck }
  );
  await page.goto('/');
  await page.locator('#btn-studio-menu').tap();
}

const privacyCalls = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as any).privacyTest.calls);

for (const platform of ['ios', 'android'] as const) {
  test(
    platform + ' shows required privacy controls without ad serving and recovers from a form failure',
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await privacyDrawer(page, platform);
      const options = page.getByRole('button', { name: 'Ad privacy options' });
      await expect(options).toBeVisible();
      expect(await privacyCalls(page)).toContain('showConsentForm');
      expect(await privacyCalls(page)).not.toContain('initialize');
      await page.evaluate(() => ((window as any).privacyTest.failForm = true));
      await options.tap();
      await expect(page.getByText(/Couldn’t open ad privacy options/)).toBeInViewport();
      await page.evaluate(() =>
        Object.assign((window as any).privacyTest, { failForm: false, hold: true, allowAds: true })
      );
      await options.tap();
      await expect(page.getByRole('button', { name: 'Opening…' })).toBeDisabled();
      await page.evaluate(() => (window as any).privacyTest.dismiss());
      await expect(options).toBeEnabled();
      await expect(page.getByText(/Couldn’t open ad privacy options/)).toHaveCount(0);
      const calls = await privacyCalls(page);
      expect(calls.filter((c) => c === 'showPrivacyOptionsForm')).toHaveLength(2);
      expect(calls.filter((c) => c === 'requestConsentInfo')).toHaveLength(2);
      expect(calls.indexOf('initialize')).toBeGreaterThan(calls.lastIndexOf('requestConsentInfo'));
      expect(calls).toContain('prepareRewardVideoAd');
    }
  );
}

test('Privacy checks can be retried and the open drawer responds to connectivity changes', async ({
  page,
  context,
}) => {
  await privacyDrawer(page, 'ios', true);
  const retry = page.getByRole('button', { name: 'Retry privacy check' });
  await expect(retry).toBeVisible();
  await expect(page.getByText(/Couldn’t check ad privacy options/)).toBeVisible();
  expect(await privacyCalls(page)).not.toContain('initialize');
  await page.evaluate(() => ((window as any).privacyTest.failCheck = false));
  await retry.tap();
  const options = page.getByRole('button', { name: 'Ad privacy options' });
  await expect(options).toBeVisible();
  await context.setOffline(true);
  await expect(options).toHaveCount(0);
  await expect(page.getByText(/Reconnect to check ad privacy options/)).toBeVisible();
  await context.setOffline(false);
  await expect(options).toBeVisible();
  expect(await privacyCalls(page)).not.toContain('prepareRewardVideoAd');
});

test('Google privacy choices still work when ad initialization fails', async ({ page }) => {
  await privacyDrawer(page, 'ios', true);
  await page.evaluate(() => {
    Object.assign((window as any).privacyTest, {
      failCheck: false,
      allowAds: true,
      failInitialization: true,
    });
  });
  await page.getByRole('button', { name: 'Retry privacy check' }).tap();
  const options = page.getByRole('button', { name: 'Ad privacy options' });
  await expect(options).toBeEnabled();
  expect(await privacyCalls(page)).toContain('initialize');
  await options.tap();
  await expect(options).toBeEnabled();
  expect(await privacyCalls(page)).toContain('showPrivacyOptionsForm');
  expect(await privacyCalls(page)).not.toContain('prepareRewardVideoAd');
});
