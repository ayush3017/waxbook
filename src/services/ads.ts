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
import { releaseUnits, testUnits } from './adUnits';

// Capacitor embeds the same Vite bundle in native Debug and Release builds.
// Pass explicit IDs. The plugin's isTesting override substitutes an Android
// interstitial ID on iOS, even if the caller supplied the correct iOS demo ID.
const useTestAds = import.meta.env.DEV || Capacitor.DEBUG === true;
const platform = Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
const units = (useTestAds ? testUnits : releaseUnits)[platform];

const ADS_REMOVED_KEY = 'chromapress_ads_removed_v1';
const INTERSTITIAL_MIN_COOLDOWN_MS = 90_000;
const INTERSTITIAL_LEVEL_CADENCE = 4;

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
    await AdMob.prepareInterstitial({
      adId: units.interstitial,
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
    await AdMob.prepareRewardVideoAd({
      adId: units.rewarded,
      npa: nonPersonalizedAds,
    });
    rewardedReady = true;
  } catch {
    rewardedReady = false;
  } finally {
    rewardedLoading = false;
  }
}

// A reward request or ownership refresh during launch must wait for the same prompts.
let starting: Promise<void> | undefined;
export function initAds(ready: Promise<unknown> = Promise.resolve()): Promise<void> {
  starting ??= ready.then(startAds).finally(() => {
    starting = undefined;
  });
  return starting;
}

async function startAds(): Promise<void> {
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
      initializeForTesting: useTestAds,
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
    if (!units.banner) return;
    await AdMob.showBanner({
      adId: units.banner,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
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

  if (starting || !initialized) await initAds();
  if (isAdsRemoved()) return true;
  if (!initialized || !isOnline()) return false;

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
