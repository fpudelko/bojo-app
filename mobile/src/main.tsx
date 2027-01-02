import { StrictMode, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from 'next-themes';
import { SplashScreen } from '@capacitor/splash-screen';
import '@/app/globals.css';
import { AuthProvider } from '@/lib/auth';
import { ToastProvider } from '@/lib/toast';
import { BottomNavVisibilityProvider } from '@/lib/bottomNavVisibility';
import { SledzenieHistorii } from '@/lib/historia';
import AsystentGate from '@/components/asystent/AsystentGate';
import BottomNavGate from '@/components/layout/BottomNavGate';
import LicznikOdslon from '@/components/LicznikOdslon';
import PostSignupRoleModal from '@/components/onboarding/PostSignupRoleModal';
import PrzechwytywanieBledow from '@/components/PrzechwytywanieBledow';
import Ekran from './Ekran';
import { uruchomHistorie } from './historia';
import { uruchomNatywne } from './natywne';
import { uruchomPush } from './podmiany/push';
import { BrakSieci, ZaStaraWersja } from './stany';

// Before the first render: screens take `fetch`, `history` and `share` as they are.
uruchomHistorie();
uruchomNatywne();
uruchomPush();

const naZmianeSieci = (f: () => void) => {
  window.addEventListener('online', f);
  window.addEventListener('offline', f);
  return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
};

/** The website's `app/layout.tsx` without what only a browser needs: metadata,
 *  the cookie notice (the app has no cookies) and the service worker. */
function Aplikacja() {
  const siec = useSyncExternalStore(naZmianeSieci, () => navigator.onLine);
  return (
    <ThemeProvider attribute="class" forcedTheme="dark" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
      <AuthProvider>
        <ToastProvider>
          <BottomNavVisibilityProvider>
            <SledzenieHistorii />
            {!siec && <BrakSieci />}
            <Ekran />
            <BottomNavGate />
            <AsystentGate />
            <PostSignupRoleModal />
            <PrzechwytywanieBledow />
            <LicznikOdslon />
            <ZaStaraWersja />
          </BottomNavVisibilityProvider>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Aplikacja /></StrictMode>);
void SplashScreen.hide().catch(() => {});
