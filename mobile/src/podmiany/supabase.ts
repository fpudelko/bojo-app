// `lib/supabase.ts` for the app.
//
// 1. The session lives in native preferences: iOS may clear a web view's
//    localStorage, which shows up as being signed out for no reason.
// 2. Google refuses to sign anyone in inside a web view, so OAuth goes through
//    the system browser and comes back on our own address scheme. PKCE, because
//    another app could claim the same scheme: a code without the verifier kept
//    here is worthless, while a token in the address would not be.
import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { zapamietajTokenApple } from '@/lib/apple';
import { POWROT_Z_LOGOWANIA } from '../stale';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://placeholder.supabase.co';
const klucz = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'placeholder-anon-key';

const schowek: SupportedStorage = {
  getItem: async (key) => (await Preferences.get({ key })).value,
  setItem: (key, value) => Preferences.set({ key, value }),
  removeItem: (key) => Preferences.remove({ key }),
};

export const supabase = createClient(url, klucz, { auth: { storage: schowek } });

if (Capacitor.isNativePlatform()) {
  const doLogowania = createClient(url, klucz, {
    auth: { storage: schowek, storageKey: 'bojo-oauth', flowType: 'pkce', autoRefreshToken: false, detectSessionInUrl: false },
  });
  const zeStrony = supabase.auth.signInWithOAuth.bind(supabase.auth);

  supabase.auth.signInWithOAuth = async (dane) => {
    const wynik = await doLogowania.auth.signInWithOAuth({
      ...dane, options: { ...dane.options, redirectTo: POWROT_Z_LOGOWANIA, skipBrowserRedirect: true },
    });
    if (wynik.data.url) await Browser.open({ url: wynik.data.url });
    return wynik as Awaited<ReturnType<typeof zeStrony>>;
  };

  void App.addListener('appUrlOpen', async ({ url: adres }) => {
    if (!adres.startsWith(POWROT_Z_LOGOWANIA)) return;
    await Browser.close().catch(() => {});
    const kod = new URL(adres).searchParams.get('code');
    const { data } = kod ? await doLogowania.auth.exchangeCodeForSession(kod) : { data: null };
    if (data?.session) {
      await supabase.auth.setSession(data.session);
      // `setSession` drops Apple's own token, so it has to be taken from here.
      zapamietajTokenApple(data.session);
      // Only this device's helper copy; the session itself lives on.
      await schowek.removeItem('bojo-oauth');
    }
    // The website's callback screen: goes on to the remembered target, or says
    // that the link is no good.
    window.location.href = '/auth/callback';
  });
}
