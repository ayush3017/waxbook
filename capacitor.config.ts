import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cozypuzzleworks.waxbook',
  appName: 'Waxbook',
  webDir: 'dist',
  backgroundColor: '#dfd4be',
  server: {
    androidScheme: 'https',
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#dfd4be',
  },
  android: {
    backgroundColor: '#dfd4be',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      launchFadeOutDuration: 300,
      backgroundColor: '#fcf8ee',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      overlaysWebView: true,
      backgroundColor: '#dfd4be',
    },
    AdMob: {
      // Configure production App IDs in AndroidManifest.xml & Info.plist before store release
    },
  },
};

export default config;
