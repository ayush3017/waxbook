import { Capacitor } from '@capacitor/core';
import { AdMob, BannerAdPosition, BannerAdSize } from '@capacitor-community/admob';

// Official Google AdMob test unit IDs — replace with production IDs before store submission.
const TEST_IDS = {
  android: {
    banner: 'ca-app-pub-3940256099942544/6300978111',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  ios: {
    banner: 'ca-app-pub-3940256099942544/2934735716',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
    rewarded: 'ca-app-pub-3940256099942544/1712485313',
  },
} as const;

let initialized = false;

function getPlatformIds() {
  return Capacitor.getPlatform() === 'ios' ? TEST_IDS.ios : TEST_IDS.android;
}

export async function initAds(): Promise<void> {
  if (!Capacitor.isNativePlatform() || initialized) return;
  try {
    await AdMob.initialize({ initializeForTesting: true });
    initialized = true;
  } catch (err) {
    console.warn('[AdMob] init skipped:', err);
  }
}

export async function showBanner(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !initialized) return;
  await AdMob.showBanner({
    adId: getPlatformIds().banner,
    adSize: BannerAdSize.ADAPTIVE_BANNER,
    position: BannerAdPosition.BOTTOM_CENTER,
    isTesting: true,
  });
}

export async function showInterstitial(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !initialized) return;
  await AdMob.prepareInterstitial({
    adId: getPlatformIds().interstitial,
    isTesting: true,
  });
  await AdMob.showInterstitial();
}

export async function showRewarded(): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || !initialized) return true;
  await AdMob.prepareRewardVideoAd({
    adId: getPlatformIds().rewarded,
    isTesting: true,
  });
  const reward = await AdMob.showRewardVideoAd();
  return Boolean(reward);
}
