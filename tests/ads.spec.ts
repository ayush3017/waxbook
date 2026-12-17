import { expect, test } from '@playwright/test';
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
    });
  }
}
