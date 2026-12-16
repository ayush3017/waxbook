import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tactilegames.chromapress',
  appName: 'Chroma Press',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    AdMob: {
      // Replace with your production AdMob App IDs before release
    },
  },
};

export default config;
