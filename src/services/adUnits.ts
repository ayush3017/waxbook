// Google demo units for development and native Debug builds.
export const testUnits = {
  android: {
    banner: 'ca-app-pub-3940256099942544/9214589741',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  ios: {
    banner: 'ca-app-pub-3940256099942544/2435281174',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
    rewarded: 'ca-app-pub-3940256099942544/1712485313',
  },
} as const;

// Waxbook has no banner placements. Both optional rewards use the same rewarded unit.
export const releaseUnits = {
  android: {
    banner: '',
    interstitial: 'ca-app-pub-7953529973167894/7710666020',
    rewarded: 'ca-app-pub-7953529973167894/8341221412',
  },
  ios: {
    banner: '',
    interstitial: 'ca-app-pub-7953529973167894/9003887194',
    rewarded: 'ca-app-pub-7953529973167894/3248676830',
  },
} as const;
