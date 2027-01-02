import type { CapacitorConfig } from '@capacitor/cli';
import { dependencies } from './package.json';
import { ID_APLIKACJI } from './src/stale';

const TLO = '#061d12';

const config: CapacitorConfig = {
  appId: ID_APLIKACJI,
  appName: 'Bojo',
  webDir: 'dist',
  backgroundColor: TLO,
  appendUserAgent: 'BojoApp',
  ios: {
    // Without StatusBar: it moves the web view down by hand, SwiftUI lays it out
    // again at the very top and only the bar stays, covering the header. On the
    // iPhone the room for the clock comes from App.swift.
    includePlugins: Object.keys(dependencies).filter((p) => p !== '@capacitor/status-bar'),
  },
  plugins: {
    SplashScreen: { launchAutoHide: false, backgroundColor: TLO, showSpinner: false },
    // Android only.
    StatusBar: { overlaysWebView: false, style: 'DARK', backgroundColor: TLO },
    SystemBars: { insetsHandling: 'native', style: 'DARK' },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
  },
};
export default config;
