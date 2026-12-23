import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { type DaneSms, trescSms, wynikSmsapi } from './tresc.ts';

/**
 * SMS do gościa bez konta — wysyłka przez SMSAPI.
 *
 * KTO TO WOŁA: baza, przez `pg_net` (`wyslij_sms_z_kolejki()`, migracja `224`).
 * Kto, kiedy i czy w ogóle ma dostać SMS, rozstrzyga baza; tutaj jest tylko
 * złożenie treści, jedno żądanie i odpisanie wyniku do `sms_kolejka`.
 *
 * Funkcja MUSI być wdrożona z `--no-verify-jwt` (lista `BEZ_JWT` w workflow
 * „Wdróż funkcje brzegowe"). Uwierzytelnienie: nagłówek `x-bojo-sekret`.
 *
 * SEKRETY (Supabase → Edge Functions → Secrets):
 *   SMSAPI_TOKEN      — token OAuth z panelu SMSAPI, z prawem do wysyłki SMS,
 *   BOJO_SMS_SEKRET   — ta sama wartość co `sekret` w `konfiguracja_sms`,
 *   BOJO_SMS_NADAWCA  — opcjonalny, domyślnie "Bojo". Wartość "-" wysyła bez
 *                       pola nadawcy: do prób, zanim SMSAPI zatwierdzi nazwę.
 * SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY Supabase podaje sam.
 */

const TOKEN = Deno.env.get('SMSAPI_TOKEN') ?? '';
const SEKRET = Deno.env.get('BOJO_SMS_SEKRET') ?? '';
const NADAWCA = Deno.env.get('BOJO_SMS_NADAWCA') ?? 'Bojo';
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

serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!SEKRET || req.headers.get('x-bojo-sekret') !== SEKRET) {
    return new Response('Unauthorized', { status: 401 });
  }

  const dane = (await req.json().catch(() => null)) as DaneSms | null;
  if (!dane?.id || !dane?.numer || !dane?.token) return odpowiedz({ pominiete: 'brak danych' });

  const tresc = trescSms(dane);
  if (!tresc) {
    await zapisz(dane.id, { status: 'blad', blad: 'nie da się złożyć treści' });
    return odpowiedz({ wyslane: false });
  }
  if (!TOKEN) {
    await zapisz(dane.id, { status: 'blad', blad: 'brak sekretu SMSAPI_TOKEN' });
    return odpowiedz({ wyslane: false });
  }

  try {
    const res = await fetch('https://api.smsapi.pl/sms.do', {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        to: dane.numer,
        message: tresc,
        ...(NADAWCA !== '-' ? { from: NADAWCA } : {}),
        format: 'json',
        encoding: 'utf-8',
        details: '1',
        // Druga linia obrony przed kosztem: ponad jedną część albo znak spoza
        // ASCII dostawca ma odrzucić, nie wysłać drożej.
        max_parts: '1',
        nounicode: '1',
        // To samo żądanie powtórzone przez pg_net nie wyśle drugiego SMS-a.
        idx: dane.id,
        check_idx: '1',
      }).toString(),
    });
    const wynik = wynikSmsapi(await res.json().catch(() => null));
    if (!wynik.ok) console.error('[wyslij-sms]', res.status, wynik.blad);
    await zapisz(dane.id, wynik.ok
      ? { status: 'wyslane', dostawca_id: wynik.id ?? null, czesci: wynik.czesci, blad: null }
      : { status: 'blad', blad: (res.ok ? '' : `HTTP ${res.status} `) + wynik.blad });
    return odpowiedz({ wyslane: wynik.ok });
  } catch (e) {
    // Nie wiemy, czy SMSAPI przyjęło wiadomość. `niepewne` liczy się do limitu
    // i nie jest ponawiane: lepiej nie dosłać, niż wysłać dwa razy.
    console.error('[wyslij-sms]', e);
    await zapisz(dane.id, { status: 'niepewne', blad: 'przerwane połączenie z SMSAPI' });
    return odpowiedz({ wyslane: false });
  }
});
