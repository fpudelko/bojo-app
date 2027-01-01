import type { CapacitorConfig } from '@capacitor/cli';
import { ID_APLIKACJI } from './src/stale';

const TLO = '#061d12';

const config: CapacitorConfig = {
  appId: ID_APLIKACJI,
  appName: 'Bojo',
  webDir: 'dist',
  backgroundColor: TLO,
  appendUserAgent: 'BojoApp',
  plugins: {
    SplashScreen: { launchAutoHide: false, backgroundColor: TLO, showSpinner: false },
    StatusBar: { overlaysWebView: false, style: 'DARK', backgroundColor: TLO },
    SystemBars: { insetsHandling: 'native', style: 'DARK' },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
  },
};
export default config;
