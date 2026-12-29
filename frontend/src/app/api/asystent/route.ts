// The in-app assistant: the only place that talks to the language model, because the
// API key must never reach the browser. It reads nothing from the user's data
// and writes nothing: the answer is text plus a proposal of a match or
// a tournament, which the browser creates only after the person's click.
//
// The conversation is not stored or logged here; only the daily count is
// (`zuzyj_wiadomosc_asystenta()`, migration 237).
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Anthropic from '@anthropic-ai/sdk';
import { terazWPolsce } from '@/lib/czasPolski';
import {
  MAKS_WIADOMOSCI, MAKS_ZNAKOW_WIADOMOSCI, SCHEMAT_ODPOWIEDZI, normalizujMecz, normalizujOdpowiedz, normalizujTurniej,
  type WiadomoscAsystenta,
} from '@/lib/asystent/mecz';
import { kalendarz, polecenieSystemowe } from './_polecenie';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const MODEL = process.env.ASYSTENT_MODEL || 'claude-haiku-5-5';
const NIEDOSTEPNY = 'Asystent jest teraz niedostępny. Spróbuj za chwilę albo wypełnij formularz ręcznie.';

const PRZERWA = 'Asystent ma teraz przerwę. Mecz albo turniej utworzysz formularzem.';

const blad = (status: number, tresc: string) => NextResponse.json({ blad: tresc }, { status });

/** Keeps the newest messages, starting from a user turn (API requirement).
 *  `null` when the request is not a conversation at all. */
function wczytajWiadomosci(surowe: unknown): WiadomoscAsystenta[] | null {
  if (!Array.isArray(surowe) || surowe.length === 0) return null;
  const lista = surowe.slice(-MAKS_WIADOMOSCI);
  for (const w of lista) {
    if (!w || (w.rola !== 'user' && w.rola !== 'assistant')) return null;
    if (typeof w.tekst !== 'string' || !w.tekst.trim() || w.tekst.length > MAKS_ZNAKOW_WIADOMOSCI) return null;
  }
  while (lista.length && lista[0].rola !== 'user') lista.shift();
  return lista.length && lista[lista.length - 1].rola === 'user' ? lista : null;
}

function ekipaZZapytania(e: unknown): { sport?: string; miejsce?: string } | null {
  if (!e || typeof e !== 'object') return null;
  // The same checks as for a match: only these two fields may pass.
  const m = normalizujMecz({ sport: (e as { sport?: unknown }).sport, miejsce: (e as { miejsce?: unknown }).miejsce }, terazWPolsce());
  return m && { sport: m.sport, miejsce: m.miejsce };
}

/** Why the provider refuses every request, or `null` for a passing problem.
 *  A limit set by us in the Console comes back as a plain 400 without a code
 *  (docs: API rate limits, "Setting your own spend limit"), so its message is
 *  the only sign. In case the wording changes, any other refusal of this kind
 *  is reported as well, only less precisely. */
function powodAwarii(e: unknown): 'limit' | 'blad' | null {
  if (!(e instanceof Anthropic.APIError)) return null;
  if (e.status === 402 || e.errorCode?.endsWith('spend_limit_reached')) return 'limit';
  if (e.status === 400 && /usage limits|credit balance/i.test(e.apiMessage ?? '')) return 'limit';
  return e.status === 400 || e.status === 401 || e.status === 403 ? 'blad' : null;
}

export async function POST(req: Request) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  if (!token) return blad(401, 'Zaloguj się, żeby skorzystać z asystenta.');

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !process.env.ANTHROPIC_API_KEY) return blad(503, 'Asystent nie jest jeszcze włączony.');

  const supabase = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: konto } = await supabase.auth.getUser(token);
  if (!konto.user) return blad(401, 'Zaloguj się, żeby skorzystać z asystenta.');

  // Stage 1: admins only. Hiding the button is not a gate; this is.
  const { data: profil } = await supabase.from('profiles').select('is_admin').eq('id', konto.user.id).maybeSingle();
  if (profil?.is_admin !== true) return blad(403, 'Asystent jest na razie dostępny tylko dla zespołu Bojo.');

  const body = await req.json().catch(() => null);
  const wiadomosci = wczytajWiadomosci(body?.wiadomosci);
  if (!wiadomosci) return blad(400, `Wiadomość jest pusta albo za długa (najwyżej ${MAKS_ZNAKOW_WIADOMOSCI} znaków).`);

  const { data: zostalo, error: bladLimitu } = await supabase.rpc('zuzyj_wiadomosc_asystenta');
  // Fail closed: without the counter there is no spending limit.
  if (bladLimitu || typeof zostalo !== 'number') {
    console.error('asystent: licznik', bladLimitu?.code);
    return blad(503, NIEDOSTEPNY);
  }
  if (zostalo < 0) return blad(429, 'To już wszystkie wiadomości na dziś. Asystent wróci jutro.');

  const teraz = terazWPolsce();
  const stan = {
    mecz: normalizujMecz(body?.mecz, teraz),
    turniej: normalizujTurniej(body?.turniej, teraz),
    boiskoWybrane: typeof body?.boisko === 'string' ? body.boisko.slice(0, 120) : null,
    ekipa: ekipaZZapytania(body?.ekipa),
  };

  try {
    const klient = new Anthropic({ timeout: 20_000, maxRetries: 1 });
    const odp = await klient.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: [
        { type: 'text', text: await polecenieSystemowe(), cache_control: { type: 'ephemeral' } },
        { type: 'text', text: kalendarz(teraz) },
      ],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMAT_ODPOWIEDZI } },
      messages: wiadomosci.map((w, i) => ({
        role: w.rola,
        content: i === wiadomosci.length - 1 && (stan.mecz || stan.turniej || stan.boiskoWybrane || stan.ekipa)
          ? `<stan_rozmowy>${JSON.stringify(stan)}</stan_rozmowy>\n\n${w.tekst}`
          : w.tekst,
      })),
    });

    if (odp.stop_reason === 'refusal') {
      return NextResponse.json({
        odpowiedz: 'W tym nie pomogę. Zapytaj mnie o mecze, turnieje albo boiska w Bojo.',
        przyciski: [], link: null, mecz: stan.mecz, turniej: stan.turniej, zostalo,
      });
    }
    if (odp.stop_reason !== 'end_turn') {
      console.error('asystent: stop_reason', odp.stop_reason);
      return blad(502, NIEDOSTEPNY);
    }
    const tekst = odp.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).pop() ?? '';
    const wynik = normalizujOdpowiedz(JSON.parse(tekst), teraz);
    if (!wynik) return blad(502, NIEDOSTEPNY);
    return NextResponse.json({ ...wynik, zostalo });
  } catch (e) {
    // Status only: the message of an API error can quote the conversation.
    console.error('asystent: model', e instanceof Anthropic.APIError ? e.status : e instanceof Error ? e.name : 'nieznany');
    const powod = powodAwarii(e);
    if (!powod) return blad(502, NIEDOSTEPNY);
    // Awaited: the function may be frozen as soon as the answer goes out.
    const { error } = await supabase.rpc('zglos_awarie_asystenta', { p_powod: powod });
    if (error) console.error('asystent: powiadomienie', error.code);
    return blad(503, PRZERWA);
  }
}
