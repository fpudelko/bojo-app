import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { czyPominacWeb, kluczeZSekretow, wyslijNaTelefony, type Urzadzenie } from './pushNatywny.ts';

/**
 * Wysyłka powiadomień push.
 *
 * KTO TO WOŁA: wyzwalacz `trg_wyslij_push` na tabeli `notifications`
 * (migracja `102`), przez `pg_net`. Nie aplikacja — powiadomienia powstają
 * w bazie, z wyzwalaczy, i aplikacja często nawet nie wie, że powstały
 * (mecz zakłada jedna osoba, powiadomienia dostaje dziesięć).
 *
 * UWIERZYTELNIENIE nagłówkiem `x-bojo-sekret`, nie tokenem użytkownika:
 * wołający jest bazą danych, nie człowiekiem. Sekret siedzi w tabeli
 * `konfiguracja_push` (RLS bez polityk, więc przez API nieczytelna)
 * i w zmiennych funkcji. Funkcja MUSI być wdrożona z `--no-verify-jwt`,
 * inaczej Supabase odrzuci wywołanie z bazy, zanim ono tu dotrze.
 *
 * WYMAGANE ZMIENNE (Supabase → Edge Functions → Secrets):
 *   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...),
 *   BOJO_PUSH_SEKRET  — ta sama wartość co w `konfiguracja_push`.
 * DLA APLIKACJI ZE SKLEPÓW (bez nich telefony są pomijane, patrz mobile/README.md):
 *   APNS_KLUCZ, APNS_KEY_ID, APNS_TEAM_ID — iPhone; FCM_KONTO_JSON — Android.
 */

const VAPID_PUBLIC  = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:kontakt@bojo.pl';
const SEKRET        = Deno.env.get('BOJO_PUSH_SEKRET') ?? '';

/** Dokąd prowadzi kliknięcie w powiadomienie. Ta sama logika co
 *  `celPowiadomienia()` w `NotificationBell.tsx` — powiadomienie na telefonie
 *  ma otwierać dokładnie to samo miejsce co powiadomienie w aplikacji, łącznie
 *  z zakładką: wiadomość prowadzi wprost na „Rozmowa"/„Tablica", nie na
 *  domyślną zakładkę meczu/grupy (zgłoszone wprost). */
function adresPowiadomienia(dane: Record<string, unknown>): string {
  const typ = dane.typ;
  // Przejęcie wpisu gościa idzie na SWOJĄ stronę, nie na mecz — na stronie meczu
  // nie ma czego potwierdzić. Do migracji `136` `claim_token` w ogóle nie
  // docierał do tej funkcji, więc push „Potwierdź, że to Ty" lądował o jedno
  // miejsce za daleko, mimo że dzwonek prowadził poprawnie.
  if (typ === 'niepotwierdzony_wpis_goscia' && dane.claim_token) {
    return `/gracz/przejmij/${dane.claim_token}`;
  }
  if (dane.event_id) {
    return typ === 'wiadomosc_w_meczu' ? `/wydarzenia/${dane.event_id}?tab=rozmowa` : `/wydarzenia/${dane.event_id}`;
  }
  if (dane.group_id) {
    const naTablice = typ === 'wiadomosc_w_grupie' || typ === 'ogloszenie_w_grupie';
    return naTablice ? `/grupy/${dane.group_id}?tab=tablica` : `/grupy/${dane.group_id}`;
  }
  // Turniej (145/146) — lustro gałęzi `celPowiadomienia()` w `lib/notifications.ts`.
  if (dane.turniej_id) {
    if (typ === 'turniej_zgloszenie_druzyny' || typ === 'turniej_kapitan_przejal') {
      return `/turnieje/${dane.turniej_id}/panel`;
    }
    if (typ === 'turniej_terminarz_gotowy' || typ === 'turniej_zmiana_terminu') {
      return `/turnieje/${dane.turniej_id}?tab=terminarz`;
    }
    return `/turnieje/${dane.turniej_id}?tab=druzyny`;
  }
  if (dane.sparing_id) return typ === 'wiadomosc_w_skladzie' ? `/rozmowy/sparing/${dane.sparing_id}` : `/sparingi/${dane.sparing_id}`;
  if (typ === 'admin_zgloszenie_tresci') return '/admin/zgloszenia';
  if (typ === 'tresc_usunieta') return '/bezpieczenstwo';
  return '/';
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }
  if (!SEKRET || req.headers.get('x-bojo-sekret') !== SEKRET) {
    return new Response('Unauthorized', { status: 401 });
  }
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
    // Brak kluczy to błąd wdrożenia, nie żądania — logujemy i wychodzimy
    // z 200, żeby `pg_net` nie ponawiał w nieskończoność.
    console.error('[send-push] brak kluczy VAPID');
    return new Response(JSON.stringify({ pominiete: 'brak kluczy' }), { status: 200 });
  }

  const dane = await req.json().catch(() => null);
  if (!dane?.user_id) {
    return new Response('Bad request', { status: 400 });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const { data: subskrypcje, error } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth, przegladarka')
    .eq('user_id', dane.user_id);

  if (error) {
    console.error('[send-push] odczyt subskrypcji', error.message);
    return new Response('DB error', { status: 500 });
  }
  // Telefony z aplikacją ze sklepu (251). Bez kluczy Apple i Google nie ma czym
  // do nich wysłać, więc nawet o nie nie pytamy.
  const klucze = kluczeZSekretow((n) => Deno.env.get(n));
  const { data: telefony, error: bladTelefonow } = klucze.apns || klucze.fcm
    ? await supabase.from('push_urzadzenia').select('id, token, system').eq('user_id', dane.user_id)
    : { data: [], error: null };
  if (bladTelefonow) console.error('[send-push] odczyt telefonów', bladTelefonow.message);
  const urzadzenia = (telefony ?? []) as Urzadzenie[];
  const przegladarki = (subskrypcje ?? []).filter((s) => !czyPominacWeb(s.przegladarka, urzadzenia.length > 0));

  if (przegladarki.length === 0 && urzadzenia.length === 0) {
    // Nikt z tego konta nie włączył pusha — to normalny przypadek, nie błąd.
    return new Response(JSON.stringify({ wyslane: 0 }), { status: 200 });
  }

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

  // Liczba nieprzeczytanych na IKONĘ APLIKACJI (`public/sw.js` → Badging API).
  // Liczymy ją TUTAJ, bo service worker nie ma dostępu do sesji Supabase, a
  // strona przy zamkniętej aplikacji nie działa — czyli w jedynym momencie,
  // w którym plakietka ma sens, nikt inny tej liczby nie zna.
  //
  // Wyzwalacz `trg_wyslij_push` odpala się PO wstawieniu wiersza, więc świeże
  // powiadomienie już się tu liczy. Błąd zapytania daje `null` i pole nie
  // jedzie w treści — worker zostawia wtedy plakietkę w spokoju, zamiast
  // zgadywać (patrz komentarz w `public/sw.js`).
  const { count: nieprzeczytane, error: bladLicznika } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', dane.user_id)
    .is('read_at', null);
  if (bladLicznika) console.error('[send-push] licznik nieprzeczytanych', bladLicznika.message);

  const wiadomosc = {
    tytul: dane.tytul ?? 'Bojo',
    tresc: dane.tresc ?? '',
    adres: adresPowiadomienia(dane),
    // `tag` po meczu: kolejne powiadomienie o tym samym meczu PODMIENIA
    // poprzednie zamiast układać stos pięciu (patrz `public/sw.js`).
    tag: dane.event_id ? `mecz-${dane.event_id}` : dane.group_id ? `ekipa-${dane.group_id}`
      : dane.turniej_id ? `turniej-${dane.turniej_id}`
      : dane.sparing_id ? `sparing-${dane.sparing_id}` : 'bojo',
    // Identyfikator wiersza `notifications` (migracja 119) — `public/sw.js`
    // dokleja go do adresu po kliknięciu, żeby `NotificationBell.tsx` mógł
    // oznaczyć TĘ pozycję jako przeczytaną w dzwonku.
    id: dane.id ?? null,
    // Na ikonę aplikacji. `null` = nie policzyliśmy; worker plakietki wtedy
    // nie dotyka.
    nieprzeczytane: bladLicznika ? null : nieprzeczytane ?? null,
  };
  const tresc = JSON.stringify(wiadomosc);

  const martwe: string[] = [];
  const zywe: string[] = [];

  await Promise.all(przegladarki.map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        tresc,
      );
      zywe.push(s.id);
    } catch (e) {
      // 404/410 = subskrypcja wygasła albo użytkownik odinstalował aplikację.
      // Taki wiersz nigdy już nie zadziała, więc kasujemy go od razu — inaczej
      // tabela puchnie o martwe adresy, a każda wysyłka próbuje ich na nowo.
      const status = (e as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) martwe.push(s.id);
      else console.error('[send-push] wysyłka', status, (e as Error)?.message);
    }
  }));

  if (martwe.length > 0) {
    await supabase.from('push_subscriptions').delete().in('id', martwe);
  }
  if (zywe.length > 0) {
    await supabase.from('push_subscriptions')
      .update({ last_ok_at: new Date().toISOString() })
      .in('id', zywe);
  }

  const wyniki = urzadzenia.length > 0 ? await wyslijNaTelefony(urzadzenia, wiadomosc, klucze) : new Map();
  const telefonyZ = (w: string) => [...wyniki].filter(([, x]) => x === w).map(([id]) => id as string);
  const [dotarly, odinstalowane] = [telefonyZ('ok'), telefonyZ('martwe')];
  if (odinstalowane.length > 0) await supabase.from('push_urzadzenia').delete().in('id', odinstalowane);
  if (dotarly.length > 0) {
    await supabase.from('push_urzadzenia').update({ last_ok_at: new Date().toISOString() }).in('id', dotarly);
  }

  return new Response(
    JSON.stringify({ wyslane: zywe.length + dotarly.length, skasowane: martwe.length + odinstalowane.length }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
});
