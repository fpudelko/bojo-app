// `lib/push.ts` for the app: a native device token instead of a web-push
// subscription. Same function names, so the bell, the profile and the nudges
// work unchanged. Delivery: `push_urzadzenia` and the FCM branch of `send-push`
// (mobile/do-wdrozenia/).
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from './supabase';
import { idz } from '../historia';

// The notice deferral is plain localStorage logic, shared with the website.
export { odlozZachetePush, czyZachetaOdlozona, widziDiagnostyke } from '../../../frontend/src/lib/push';
export type StanPush = 'nieobslugiwane' | 'wymaga-instalacji' | 'zablokowane' | 'wylaczone' | 'wlaczone';

const KLUCZ_TOKENU = 'bojo-push-token';
// Without the Firebase config file `register()` crashes the app on Android, so
// push stays off until the build says the file is there.
const dostepny = process.env.NEXT_PUBLIC_PUSH_NATYWNY === '1' && Capacitor.isNativePlatform();

const wezToken = async () => (await Preferences.get({ key: KLUCZ_TOKENU })).value;

export async function stanPush(): Promise<StanPush> {
  if (!dostepny) return 'nieobslugiwane';
  const { receive } = await PushNotifications.checkPermissions();
  if (receive === 'denied') return 'zablokowane';
  return receive === 'granted' && (await wezToken()) ? 'wlaczone' : 'wylaczone';
}

function pobierzToken(): Promise<string> {
  return new Promise((ok, nie) => {
    const uchwyty: Promise<{ remove: () => Promise<void> }>[] = [];
    const koniec = (f: () => void) => {
      clearTimeout(limit);
      uchwyty.forEach((u) => { void u.then((x) => x.remove()); });
      f();
    };
    const limit = setTimeout(() => koniec(() => nie(new Error('Telefon nie odpowiedział. Spróbuj ponownie.'))), 15_000);
    uchwyty.push(
      PushNotifications.addListener('registration', ({ value }) => koniec(() => ok(value))),
      PushNotifications.addListener('registrationError', ({ error }) => koniec(() => nie(new Error(error)))),
    );
    void Promise.all(uchwyty).then(() => PushNotifications.register()).catch((e) => koniec(() => nie(e)));
  });
}

async function zapiszToken(): Promise<void> {
  const token = await pobierzToken();
  const { error } = await supabase.rpc('zapisz_urzadzenie_push', {
    p_token: token, p_system: Capacitor.getPlatform(), p_wersja: (await App.getInfo()).version,
  });
  if (error) throw new Error(error.message);
  await Preferences.set({ key: KLUCZ_TOKENU, value: token });
}

export async function wlaczPush(_userId: string): Promise<void> {
  const { receive } = await PushNotifications.requestPermissions();
  if (receive !== 'granted') throw new Error('Powiadomienia są wyłączone. Włączysz je w ustawieniach telefonu.');
  await zapiszToken();
}

/** After every sign-in and resume: tokens rotate, and the phone may have
 *  changed hands between accounts. Only for someone who turned push on. */
export async function dopnijSubskrypcjePush(): Promise<void> {
  if ((await stanPush()) === 'wlaczone') await zapiszToken().catch(() => {});
}

export async function wylaczPush(_userId: string): Promise<void> {
  const token = await wezToken();
  if (token) await supabase.from('push_urzadzenia').delete().eq('token', token);
  await Preferences.remove({ key: KLUCZ_TOKENU });
  await PushNotifications.unregister();
}

export async function probnePowiadomienie(): Promise<void> {
  throw new Error('W aplikacji sprawdzisz to wiadomością z drugiego konta.');
}

export function uruchomPush(): void {
  if (!dostepny) return;
  void PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
    const { adres, id } = (notification.data ?? {}) as { adres?: string; id?: string };
    if (!adres?.startsWith('/')) return;
    // `przeczytaj` is read by NotificationBell, as with web push.
    idz(id ? `${adres}${adres.includes('?') ? '&' : '?'}przeczytaj=${encodeURIComponent(id)}` : adres);
  });
  // Signing out while still signed in on the server side is the last moment
  // at which the row can be removed; see `signOut` below.
  const wyloguj = supabase.auth.signOut.bind(supabase.auth);
  supabase.auth.signOut = async (opcje) => {
    if (await wezToken()) await wylaczPush('').catch(() => {});
    return wyloguj(opcje);
  };
}
