import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { type DaneSms, opisKonta, trescKodu, trescSms, wynikSzybkiSms } from './tresc.ts';

/**
 * SMS z Bojo: kod potwierdzający numer (`236`) i wiadomość o meczu do gościa
 * bez konta (`224`). Wysyłka przez SzybkiSMS (dawniej GSMService).
 *
 * KTO TO WOŁA: baza, przez `pg_net` (`wyslij_kod_telefonu()`,
 * `wyslij_sms_z_kolejki()`).
 * Kto, kiedy i czy w ogóle ma dostać SMS, rozstrzyga baza; tutaj jest tylko
 * złożenie treści, jedno żądanie i odpisanie wyniku do `sms_kolejka`.
 *
 * Funkcja MUSI być wdrożona z `--no-verify-jwt` (lista `BEZ_JWT` w workflow
 * „Wdróż funkcje brzegowe"). Uwierzytelnienie: nagłówek `x-bojo-sekret`.
 *
 * SEKRETY (Supabase → Edge Functions → Secrets):
 *   GSMSERVICE_TOKEN  — REST API Access Token z panelu SzybkiSMS,
 *   BOJO_SMS_SEKRET   — ta sama wartość co `sekret` w `konfiguracja_sms`,
 *   BOJO_SMS_NADAWCA  — opcjonalny, domyślnie "bojo.pl". Wartość "-" wysyła
 *                       z nazwą domyślną bramki: do prób, zanim ją zatwierdzą,
 *   BOJO_SMS_PIASKOWNICA — opcjonalny, "1" = tryb testowy bramki: nic nie
 *                       wychodzi i nic nie kosztuje.
 * SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY Supabase podaje sam.
 */

const TOKEN = Deno.env.get('GSMSERVICE_TOKEN')?.trim() ?? '';
const SEKRET = Deno.env.get('BOJO_SMS_SEKRET')?.trim() ?? '';
const NADAWCA = Deno.env.get('BOJO_SMS_NADAWCA')?.trim() ?? 'bojo.pl';
const PIASKOWNICA = Deno.env.get('BOJO_SMS_PIASKOWNICA') === '1';
const BAZA = Deno.env.get('SUPABASE_URL') ?? '';
const KLUCZ = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

async function zapisz(id: string, pola: Record<string, unknown>) {
  const res = await fetch(`${BAZA}/rest/v1/sms_kolejka?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      apikey: KLUCZ, Authorization: `Bearer ${KLUCZ}`,
      'Content-Type': 'application/json', Prefer: 'return=minimal',
    },
    body: JSON.stringify(pola),
  });
  if (!res.ok) console.error('[wyslij-sms] zapis wyniku', res.status, await res.text());
}

const odpowiedz = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });

/** „Sprawdź połączenie" z /admin/sms: czy bramka przyjmuje token i ile jest na koncie. */
async function sprawdzKonto(): Promise<{ opis?: string; blad?: string }> {
  if (!TOKEN) return { blad: 'Brakuje sekretu GSMSERVICE_TOKEN.' };
  try {
    const res = await fetch(`https://api.szybkisms.pl/${PIASKOWNICA ? 'rest-sandbox' : 'rest'}/account`, {
      headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    return opisKonta(res.status, await res.json().catch(() => null), NADAWCA);
  } catch {
    return { blad: 'Bramka SzybkiSMS nie odpowiada.' };
  }
}

serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  // Treść czyta `opis_odmowy_sms()` w bazie (`237`), żeby powód był w /admin/sms.
  if (!SEKRET) return new Response('Brak BOJO_SMS_SEKRET', { status: 401 });
  if (req.headers.get('x-bojo-sekret') !== SEKRET) {
    return new Response('Zły sekret', { status: 401 });
  }

  const dane = (await req.json().catch(() => null)) as (DaneSms & { kod?: string; test?: boolean }) | null;
  if (dane?.test === true) return odpowiedz({ test: true, ...(await sprawdzKonto()) });
  const toKod = (dane?.powod as string | undefined) === 'kod';
  if (!dane?.id || !dane?.numer || !(toKod ? dane.kod : dane.token)) return odpowiedz({ pominiete: 'brak danych' });

  const tresc = toKod ? trescKodu(dane.kod ?? '') : trescSms(dane);
  if (!tresc) {
    await zapisz(dane.id, { status: 'blad', blad: 'nie da się złożyć treści' });
    return odpowiedz({ wyslane: false });
  }
  if (!TOKEN) {
    await zapisz(dane.id, { status: 'blad', blad: 'brak sekretu GSMSERVICE_TOKEN' });
    return odpowiedz({ wyslane: false });
  }

  try {
    const res = await fetch(`https://api.szybkisms.pl/${PIASKOWNICA ? 'rest-sandbox' : 'rest'}/messages/sms`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json', Accept: 'application/json',
      },
      body: JSON.stringify({
        // `cid` = nasz identyfikator, żeby wiersz dziennika dało się znaleźć w panelu.
        recipients: { nr: `+${dane.numer}`, cid: dane.id },
        message: tresc,
        ...(NADAWCA !== '-' ? { sender: NADAWCA } : {}),
        type: 1, // SMS PRO: jedyny typ z własną nazwą nadawcy
        unicode: false,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const wynik = wynikSzybkiSms(res.status, await res.json().catch(() => null));
    if (!wynik.ok) console.error('[wyslij-sms]', wynik.blad);
    await zapisz(dane.id, wynik.ok
      ? { status: 'wyslane', dostawca_id: wynik.id ?? null, czesci: wynik.czesci, blad: PIASKOWNICA ? 'tryb testowy bramki, SMS nie wyszedł' : null }
      : { status: 'blad', blad: wynik.blad });
    return odpowiedz({ wyslane: wynik.ok });
  } catch (e) {
    // Nie wiemy, czy bramka przyjęła wiadomość. `niepewne` liczy się do limitu
    // i nie jest ponawiane: lepiej nie dosłać, niż wysłać dwa razy.
    console.error('[wyslij-sms]', e);
    await zapisz(dane.id, { status: 'niepewne', blad: 'przerwane połączenie z SzybkiSMS' });
    return odpowiedz({ wyslane: false });
  }
});
