import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPosition,
  BannerAdSize,
  InterstitialAdPluginEvents,
  MaxAdContentRating,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';

// Flip per platform once its PROD_IDS below are filled in.
const USE_TEST_ADS = {
  ios: false,
  android: false,
} as const;

const ADS_REMOVED_KEY = 'chromapress_ads_removed_v1';
const INTERSTITIAL_MIN_COOLDOWN_MS = 90_000;
const INTERSTITIAL_LEVEL_CADENCE = 4;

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

const PROD_IDS = {
  android: {
    banner: 'REPLACE_WITH_ANDROID_BANNER_ID',
    interstitial: 'ca-app-pub-7995499236973899/4471169299',
    rewarded: 'ca-app-pub-7995499236973899/4690515352',
  },
  ios: {
    banner: 'REPLACE_WITH_IOS_BANNER_ID',
    interstitial: 'ca-app-pub-7995499236973899/1088301365',
    rewarded: 'ca-app-pub-7995499236973899/8418007374',
  },
} as const;

let initialized = false;
let onlineListenerBound = false;
let nonPersonalizedAds = false;
let desiredMuted = false;
let interstitialReady = false;
let interstitialLoading = false;
let rewardedReady = false;
let rewardedLoading = false;
let bannerVisible = false;

let levelsSinceLastInterstitial = 0;
let lastInterstitialShownAt = 0;

export function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

// A session here lasts until the app process or web document is reloaded.
function firstVisit(): boolean {
  try {
    const key = 'waxbook_opened';
    const first = !localStorage.getItem(key);
    localStorage.setItem(key, '1');
    return first;
  } catch {
    return true;
  }
}
const protectFirstSession = firstVisit();

type AdSlot = 'banner' | 'interstitial' | 'rewarded';

function isTestingPlatform(): boolean {
  return Capacitor.getPlatform() === 'ios' ? USE_TEST_ADS.ios : USE_TEST_ADS.android;
}

function getAdId(slot: AdSlot): { adId: string; isTesting: boolean } {
  const platform = Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
  const prodId = PROD_IDS[platform][slot];
  const useTest = USE_TEST_ADS[platform] || prodId.startsWith('REPLACE_');
  return {
    adId: useTest ? TEST_IDS[platform][slot] : prodId,
    isTesting: useTest,
  };
}

let adFree = cachedAdFree();

export function isAdsRemoved(): boolean {
  return adFree;
}

function cachedAdFree(): boolean {
  try {
    return localStorage.getItem(ADS_REMOVED_KEY) === '1';
  } catch {
    return false;
  }
}

export async function setAdsRemoved(removed: boolean): Promise<void> {
  if (adFree === removed) return;
  adFree = removed;
  try {
    localStorage.setItem(ADS_REMOVED_KEY, removed ? '1' : '0');
  } catch {
    // Ignore storage quota issues
  }
  if (removed) {
    await removeBanner();
  } else if (!initialized) {
    await initAds();
  } else if (!protectFirstSession) {
    void preloadInterstitial();
  }
}

export async function setAdsMuted(muted: boolean): Promise<void> {
  desiredMuted = muted;
  if (!Capacitor.isNativePlatform() || !initialized) return;
  try {
    await AdMob.setApplicationMuted({ muted });
  } catch {
    // Ignore
  }
}

export async function openPrivacyOptions(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !initialized) return;
  try {
    await AdMob.showPrivacyOptionsForm();
  } catch (err) {
    console.warn('[AdMob] privacy options unavailable:', err);
  }
}

async function runConsentAndTrackingFlow(): Promise<void> {
  try {
    if (Capacitor.getPlatform() === 'ios') {
      const tracking = await AdMob.trackingAuthorizationStatus();
      if (tracking.status === 'notDetermined') {
        await AdMob.requestTrackingAuthorization();
      }
      const updated = await AdMob.trackingAuthorizationStatus();
      nonPersonalizedAds = updated.status !== 'authorized';
    }

    const consentInfo = await AdMob.requestConsentInfo();
    if (consentInfo.isConsentFormAvailable && consentInfo.status === AdmobConsentStatus.REQUIRED) {
      await AdMob.showConsentForm();
    }
  } catch (err) {
    console.warn('[AdMob] consent/ATT step skipped:', err);
  }
}

function attachAdLifecycleListeners(): void {
  void AdMob.addListener(InterstitialAdPluginEvents.Loaded, () => {
    interstitialReady = true;
    interstitialLoading = false;
  });
  void AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, () => {
    interstitialReady = false;
    interstitialLoading = false;
  });
  void AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => {
    interstitialReady = false;
    void preloadInterstitial();
  });

  void AdMob.addListener(RewardAdPluginEvents.Loaded, () => {
    rewardedReady = true;
    rewardedLoading = false;
  });
  void AdMob.addListener(RewardAdPluginEvents.FailedToLoad, () => {
    rewardedReady = false;
    rewardedLoading = false;
  });
  void AdMob.addListener(RewardAdPluginEvents.Dismissed, () => {
    rewardedReady = false;
    void preloadRewarded();
  });
}

export async function preloadInterstitial(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !initialized || isAdsRemoved()) return;
  if (interstitialReady || interstitialLoading) return;

  interstitialLoading = true;
  try {
    const { adId, isTesting } = getAdId('interstitial');
    await AdMob.prepareInterstitial({
      adId,
      isTesting,
      npa: nonPersonalizedAds,
    });
    interstitialReady = true;
  } catch {
    interstitialReady = false;
  } finally {
    interstitialLoading = false;
  }
}

export async function preloadRewarded(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !initialized || isAdsRemoved()) return;
  if (rewardedReady || rewardedLoading) return;

  rewardedLoading = true;
  try {
    const { adId, isTesting } = getAdId('rewarded');
    await AdMob.prepareRewardVideoAd({
      adId,
      isTesting,
      npa: nonPersonalizedAds,
    });
    rewardedReady = true;
  } catch {
    rewardedReady = false;
  } finally {
    rewardedLoading = false;
  }
}

export async function initAds(): Promise<void> {
  if (!Capacitor.isNativePlatform() || isAdsRemoved()) return;
  if (!onlineListenerBound && typeof window !== 'undefined') {
    onlineListenerBound = true;
    window.addEventListener('online', () => {
      if (!initialized) {
        void initAds();
      } else {
        if (!isAdsRemoved()) void preloadInterstitial();
        void preloadRewarded();
      }
    });
  }
  if (initialized || !isOnline()) return;
  try {
    await AdMob.initialize({
      initializeForTesting: isTestingPlatform(),
      maxAdContentRating: MaxAdContentRating.General,
    });
    initialized = true;
    if (desiredMuted) {
      await AdMob.setApplicationMuted({ muted: true }).catch(() => {});
    }
    attachAdLifecycleListeners();
    await runConsentAndTrackingFlow();

    if (!protectFirstSession && !isAdsRemoved()) {
      void preloadInterstitial();
    }
    void preloadRewarded();
  } catch (err) {
    console.warn('[AdMob] init skipped:', err);
  }
}

export async function showBanner(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !initialized || isAdsRemoved() || bannerVisible) return;
  try {
    const { adId, isTesting } = getAdId('banner');
    await AdMob.showBanner({
      adId,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      isTesting,
      npa: nonPersonalizedAds,
    });
    bannerVisible = true;
  } catch (err) {
    console.warn('[AdMob] banner failed:', err);
  }
}

export async function removeBanner(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !bannerVisible) return;
  try {
    await AdMob.removeBanner();
    bannerVisible = false;
  } catch {
    bannerVisible = false;
  }
}

export async function maybeShowInterstitialAfterLevel(levelNumber: number): Promise<void> {
  if (protectFirstSession || isAdsRemoved() || levelNumber <= 3) return;
  levelsSinceLastInterstitial += 1;
  if (levelsSinceLastInterstitial < INTERSTITIAL_LEVEL_CADENCE) return;

  const now = Date.now();
  if (now - lastInterstitialShownAt < INTERSTITIAL_MIN_COOLDOWN_MS) return;

  if (!Capacitor.isNativePlatform() || !initialized) return;
  if (!interstitialReady) {
    void preloadInterstitial();
    return;
  }
  try {
    levelsSinceLastInterstitial = 0;
    lastInterstitialShownAt = now;
    interstitialReady = false;
    await AdMob.showInterstitial();
  } catch (err) {
    console.warn('[AdMob] interstitial failed:', err);
    void preloadInterstitial();
  }
}

export async function showRewarded(): Promise<boolean> {
  if (isAdsRemoved()) return true;
  if (!isOnline()) return false;
  if (!Capacitor.isNativePlatform()) return true;

  if (!initialized) {
    await initAds();
  }
  if (!initialized) return false;

  try {
    if (!rewardedReady) await preloadRewarded();
    if (!rewardedReady) return false;
    rewardedReady = false;
    const reward = await AdMob.showRewardVideoAd();
    return Boolean(reward);
  } catch (err) {
    console.warn('[AdMob] rewarded failed:', err);
    void preloadRewarded();
    return false;
  }
}
