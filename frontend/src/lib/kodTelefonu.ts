import { supabase } from './supabase';

/**
 * Potwierdzenie numeru kodem z SMS-a (migracja `236`, docs/sms-plan.md).
 *
 * O tym, CZY kod jest potrzebny, decyduje baza: przy wyłączonych kodach
 * (`konfiguracja_sms.kody_tryb`) odpowiada „niepotrzebny" i zapis idzie jak
 * dotąd. Tak samo strażnik w bazie, a nie ten plik, odbija zapis bez kodu.
 */

export type StanWyslania =
  | { stan: 'niepotrzebny' | 'awaria' | 'zly_numer' | 'limit' | 'potwierdzony' }
  | { stan: 'wyslany'; id: string; za: number };

const KLUCZ = 'bojo:telefon-potwierdzony';

/** Potwierdzenie gościa zapamiętane na tym urządzeniu, tylko dla tego numeru. */
export function potwierdzenieGoscia(numer: string): string | null {
  try {
    const w = JSON.parse(localStorage.getItem(KLUCZ) ?? 'null');
    return w?.numer === numer && typeof w.potwierdzenie === 'string' ? w.potwierdzenie : null;
  } catch { return null; }
}

export function zapamietajPotwierdzenie(numer: string, potwierdzenie: string): void {
  try { localStorage.setItem(KLUCZ, JSON.stringify({ numer, potwierdzenie })); } catch { /* tryb prywatny */ }
}

/** `eventId === null`: kapitan drużyny w sparingu (`241`), bez meczu i tylko z kontem. */
export async function wyslijKod(eventId: string | null, numer: string): Promise<StanWyslania> {
  const { data, error } = eventId === null
    ? await supabase.rpc('wyslij_kod_kapitana', { p_telefon: numer })
    : await supabase.rpc('wyslij_kod_telefonu', {
      p_event_id: eventId, p_telefon: numer, p_potwierdzenie: potwierdzenieGoscia(numer),
    });
  // Nieudane pytanie nie zamyka zapisu: jeśli kod naprawdę jest wymagany,
  // odbije go baza i powie dlaczego.
  if (error || !data?.stan) return { stan: 'niepotrzebny' };
  return data as StanWyslania;
}

export async function stanKodu(id: string): Promise<'w_drodze' | 'wyslany' | 'awaria'> {
  const { data, error } = await supabase.rpc('stan_kodu_telefonu', { p_id: id });
  return error || (data !== 'wyslany' && data !== 'awaria') ? 'w_drodze' : data;
}

export type WynikKodu =
  | { stan: 'ok'; potwierdzenie?: string }
  | { stan: 'zly'; zostalo: number }
  | { stan: 'niewazny' };

export async function sprawdzKod(id: string, kod: string): Promise<WynikKodu> {
  const { data, error } = await supabase.rpc('potwierdz_kod_telefonu', { p_id: id, p_kod: kod });
  if (error) throw new Error('Nie udało się sprawdzić kodu. Spróbuj jeszcze raz.');
  return data as WynikKodu;
}

/** Czy przełącznik w kreatorze może obiecywać POTWIERDZONY numer. */
export async function kodyDostepne(): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('kody_dostepne');
    return !error && data === true;
  } catch { return false; }
}

/** Wpis → czy numer potwierdzony. Pusta mapa, gdy mecz kodów nie używa. */
export async function telefonyPotwierdzone(eventId: string): Promise<Record<string, boolean>> {
  try {
    const { data, error } = await supabase.rpc('telefony_potwierdzone', { p_event_id: eventId });
    if (error || !Array.isArray(data)) return {};
    return Object.fromEntries((data as { uczestnik: string; potwierdzony: boolean }[])
      .map((w) => [w.uczestnik, w.potwierdzony]));
  } catch { return {}; }
}

/** Fragment komunikatu strażnika w bazie (`pilnuj_wymaganego_telefonu()`). */
export function czyBladBrakuKodu(blad: unknown): boolean {
  return (blad instanceof Error ? blad.message : String(blad ?? '')).includes('kodem z SMS-a');
}
