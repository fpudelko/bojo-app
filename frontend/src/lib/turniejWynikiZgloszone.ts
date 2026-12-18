// Wyniki zgłaszane przez kapitanów (migracja 219, 2026-12-18): kapitan jednej
// z drużyn meczu wpisuje wynik i strzelców, organizator (albo prowadzący ten
// mecz) zatwierdza. Działa tylko w turnieju z włączonym „Kapitanowie
// zgłaszają wyniki” (`turnieje.wyniki_od_kapitanow`).
//
// Kapitan nigdy nie pisze do meczu. Przyjęcie wpisuje wynik TĄ SAMĄ drogą co
// własny wynik organizatora (`wpiszWynikMeczu()` / `wpiszWynikZeStrzelcami()`),
// więc tabela, drabinka i strzelcy liczą się zwykłymi wyzwalaczami. Dopiero
// potem zgłoszenie dostaje status „przyjęte”; baza odmawia go meczowi bez wyniku.
import { supabase } from './supabase';
import { wpiszWynikMeczu, wpiszWynikZeStrzelcami } from './turniejMecze';

export interface WynikZgloszony {
  id: string;
  turniejId: string;
  meczId: string;
  /** Drużyna zgłaszającego kapitana. */
  druzynaId: string;
  zglosil: string;
  wynikA: number;
  wynikB: number;
  karneA?: number;
  karneB?: number;
  sety?: { a: number; b: number }[];
  strzelcyA: string[];
  strzelcyB: string[];
  status: 'czeka' | 'przyjete' | 'odrzucone';
  powod?: string;
  createdAt: string;
}

const BRAK_MIGRACJI = 'Zgłaszanie wyników przez kapitanów jeszcze nie działa na tej bazie (brak migracji 219).';

function blad(error: { code?: string; message: string }): Error {
  if (error.code === 'PGRST202' || error.code === '42P01' || error.code === 'PGRST205') return new Error(BRAK_MIGRACJI);
  return new Error(error.message);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function toWynik(r: any): WynikZgloszony {
  return {
    id: r.id,
    turniejId: r.turniej_id,
    meczId: r.mecz_id,
    druzynaId: r.druzyna_id,
    zglosil: r.zglosil,
    wynikA: r.wynik_a,
    wynikB: r.wynik_b,
    karneA: r.karne_a ?? undefined,
    karneB: r.karne_b ?? undefined,
    sety: Array.isArray(r.sety) ? r.sety : undefined,
    strzelcyA: r.strzelcy_a ?? [],
    strzelcyB: r.strzelcy_b ?? [],
    status: r.status,
    powod: r.powod ?? undefined,
    createdAt: r.created_at,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Czekające zgłoszenia w turnieju, które zalogowany widzi (RLS). Bez migracji: pusta lista. */
export async function getWynikiDoZatwierdzenia(turniejId: string): Promise<WynikZgloszony[]> {
  const { data, error } = await supabase
    .from('turniej_wyniki_zgloszone')
    .select('*')
    .eq('turniej_id', turniejId)
    .eq('status', 'czeka')
    .order('created_at');
  if (error) return [];
  return (data ?? []).map(toWynik);
}

/** Ostatnie zgłoszenie meczu widoczne dla zalogowanego (czekające albo ostatnio rozpatrzone). */
export async function getZgloszonyWynikMeczu(meczId: string): Promise<WynikZgloszony | null> {
  const { data, error } = await supabase
    .from('turniej_wyniki_zgloszone')
    .select('*')
    .eq('mecz_id', meczId)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error || !data || data.length === 0) return null;
  return toWynik(data[0]);
}

/** Kapitan zgłasza wynik. Nowe zgłoszenie zastępuje czekające. */
export async function zglosWynikMeczu(meczId: string, wynik: {
  wynikA: number; wynikB: number; karneA?: number; karneB?: number;
  sety?: { a: number; b: number }[];
  strzelcyA?: readonly string[]; strzelcyB?: readonly string[];
}): Promise<string> {
  const { data, error } = await supabase.rpc('zglos_wynik_meczu', {
    p_mecz: meczId,
    p_wynik_a: wynik.wynikA,
    p_wynik_b: wynik.wynikB,
    p_karne_a: wynik.karneA ?? null,
    p_karne_b: wynik.karneB ?? null,
    p_sety: wynik.sety ?? null,
    p_strzelcy_a: [...(wynik.strzelcyA ?? [])],
    p_strzelcy_b: [...(wynik.strzelcyB ?? [])],
  });
  if (error) throw blad(error);
  return data as string;
}

/** Odrzucenie z opcjonalnym powodem (do 200 znaków), który kapitan zobaczy w powiadomieniu. */
export async function odrzucZgloszonyWynik(zgloszenieId: string, powod?: string): Promise<void> {
  const { error } = await supabase.rpc('rozpatrz_wynik_zgloszony', {
    p_zgloszenie: zgloszenieId, p_przyjmij: false, p_powod: powod ?? null,
  });
  if (error) throw blad(error);
}

/**
 * Przyjęcie: najpierw wynik do meczu zwykłą drogą, potem status zgłoszenia.
 * Gdy drugi krok padnie, mecz ma już wynik, a zgłoszenie wisi jako czekające;
 * ponowne „Zatwierdź” nie wpisze wyniku drugi raz (mecz rozstrzygnięty),
 * tylko domknie zgłoszenie.
 */
export async function przyjmijZgloszonyWynik(
  z: WynikZgloszony,
  mecz: { druzynaAId?: string; druzynaBId?: string; status: string },
): Promise<void> {
  const rozstrzygniety = mecz.status === 'zakonczony' || mecz.status === 'walkower';
  if (!rozstrzygniety) {
    const wynik = { wynikA: z.wynikA, wynikB: z.wynikB, karneA: z.karneA, karneB: z.karneB };
    if ((z.strzelcyA.length + z.strzelcyB.length) > 0 && mecz.druzynaAId && mecz.druzynaBId) {
      await wpiszWynikZeStrzelcami(z.meczId, { a: mecz.druzynaAId, b: mecz.druzynaBId }, wynik, { a: z.strzelcyA, b: z.strzelcyB });
    } else {
      await wpiszWynikMeczu(z.meczId, { ...wynik, sety: z.sety });
    }
  }
  const { error } = await supabase.rpc('rozpatrz_wynik_zgloszony', {
    p_zgloszenie: z.id, p_przyjmij: true, p_powod: null,
  });
  if (error) throw blad(error);
}
