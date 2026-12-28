import { supabase } from './supabase';
import { validatePhone, normalizePhone } from './validation';

/**
 * SMS-y do gości bez konta (migracja `224`, docs/sms-plan.md).
 *
 * Stan kanału siedzi w bazie (`konfiguracja_sms.tryb`), nie we fladze: przy
 * wyłączonym kanale każde z pytań niżej oddaje `false` i żadne pole SMS się nie
 * pokazuje. Pytania zawodzą PO CICHU, bo brak SMS-ów nie może przeszkodzić
 * w zapisie na mecz ani w jego odwołaniu; zapisy zgody zawodzą głośno.
 */

/** Czy w tym meczu w ogóle zbieramy numery do SMS-ów. */
export async function smsDlaMeczu(eventId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('sms_dla_meczu', { p_event_id: eventId });
    return !error && data === true;
  } catch { return false; }
}

export interface SmsWpisu { dostepne: boolean; maNumer: boolean; maZgode: boolean }

export async function smsWpisu(token: string): Promise<SmsWpisu> {
  const nic: SmsWpisu = { dostepne: false, maNumer: false, maZgode: false };
  try {
    const { data, error } = await supabase.rpc('sms_wpisu', { p_token: token });
    const w = Array.isArray(data) ? data[0] : data;
    if (error || !w) return nic;
    return { dostepne: !!w.dostepne, maNumer: !!w.ma_numer, maZgode: !!w.ma_zgode };
  } catch { return nic; }
}

/** Wpisy gości, do których wyjdzie SMS o zmianie albo odwołaniu. */
export async function goscieZSms(eventId: string): Promise<Set<string>> {
  try {
    const { data, error } = await supabase.rpc('goscie_z_sms', { p_event_id: eventId });
    if (error || !Array.isArray(data)) return new Set();
    return new Set(data as string[]);
  } catch { return new Set(); }
}

/** Numer komórkowy gotowy do zapisu. Rzuca zdanie do pokazania pod polem. */
export function numerDoSms(surowy: string): string {
  if (!validatePhone(surowy.trim())) throw new Error('Podaj polski numer komórkowy, 9 cyfr.');
  return normalizePhone(surowy.trim());
}

function sprawdzWynik(wynik: unknown): void {
  if (wynik === 'ok') return;
  if (wynik === 'wypisany') {
    throw new Error('Ten numer ma wyłączone SMS-y z Bojo. Żeby je włączyć, napisz do nas.');
  }
  throw new Error('Nie udało się zapisać numeru do SMS-ów.');
}

/** Gość sam zostawia numer i zgodę. Uprawnieniem jest token z jego linku. */
export async function ustawTelefonGoscia(token: string, telefon: string): Promise<void> {
  const { data, error } = await supabase.rpc('ustaw_telefon_goscia', { p_token: token, p_telefon: numerDoSms(telefon) });
  if (error) throw new Error(error.message);
  sprawdzWynik(data);
}

/** Numer wpisuje dopisujący (organizator, delegat, gracz z gościem). */
export async function ustawSmsGoscia(uczestnikId: string, telefon: string): Promise<void> {
  const { data, error } = await supabase.rpc('ustaw_sms_goscia', { p_uczestnik: uczestnikId, p_telefon: numerDoSms(telefon) });
  if (error) throw new Error(error.message);
  sprawdzWynik(data);
}

export async function wypiszZSms(token: string): Promise<void> {
  const { data, error } = await supabase.rpc('wypisz_z_sms', { p_token: token });
  if (error) throw new Error(error.message);
  if (data !== true) throw new Error('Nie udało się wyłączyć SMS-ów. Odśwież stronę.');
}

export interface WierszSms {
  id: string;
  created_at: string;
  wyslij_po: string;
  powod: string | null;
  rodzaj: 'mecz' | 'oferta' | 'kod';
  status: 'czeka' | 'wysylane' | 'wyslane' | 'niepewne' | 'blad' | 'pominiete';
  czesci: number;
  blad: string | null;
  mecz: string | null;
}

export interface StanSms {
  tryb: 'wylaczony' | 'test' | 'wlaczony';
  /** Kody potwierdzające numer (migracja `236`); brak = migracja nie poszła. */
  kody_tryb?: 'wylaczony' | 'test' | 'wlaczony';
  skonfigurowany: boolean;
  limit: number;
  zuzyte: number;
  wypisani: number;
  ostatnie: WierszSms[];
}

export async function stanSms(): Promise<StanSms> {
  const { data, error } = await supabase.rpc('stan_sms');
  if (error) throw new Error(error.message);
  return data as StanSms;
}

/**
 * „Sprawdź połączenie" (migracja `238`): sekret, wdrożenie funkcji, token i saldo,
 * bez wysyłania SMS-a. Baza dostaje odpowiedź po chwili, więc pytamy do skutku.
 */
export async function sprawdzPolaczenieSms(): Promise<{ ok: boolean; opis: string }> {
  const { data: id, error } = await supabase.rpc('sprawdz_sms');
  if (error) return { ok: false, opis: error.message };
  for (let i = 0; i < 12; i += 1) {
    await new Promise((r) => setTimeout(r, 1500));
    const { data } = await supabase.rpc('wynik_sprawdzenia_sms', { p_id: id });
    if (data?.stan === 'ok' || data?.stan === 'blad') return { ok: data.stan === 'ok', opis: data.opis };
  }
  return { ok: false, opis: 'Funkcja wyslij-sms nie odpowiedziała. Sprawdź „url" w konfiguracja_sms.' };
}
