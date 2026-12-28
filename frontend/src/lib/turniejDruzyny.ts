// Drużyny turniejowe: zgłoszenia, składy, kod dołączenia. Wzorem
// `lib/turnieje.ts` — komponenty nie omijają tego pliku.

import { linijkaInstrukcji } from '@/lib/instrukcjaTurnieju';
import { supabase } from './supabase';
import { validateName, validatePhone, normalizePhone, validateEmail } from './validation';
import { track } from './analytics';
import { kanonicznyOrigin } from './powrotPoLogowaniu';
import { zaktualizujJedenWiersz } from './zapytania';
import { kluczTurnieju as K, zapamietaj } from './turniejPamiec';
import type { DruzynaStatus, Turniej, TurniejDruzyna, TurniejZawodnik } from '@/types';

// BEZ `kod_dolaczenia` (225, bez grantu od 229): kto zna kod, ten dopisuje się do składu,
// a tę listę czyta każdy odwiedzający. Kod dają `getKodyDruzyn()` i `getKodDruzyny()`.
const DRUZYNA_COLS =
  'id,turniej_id,nazwa,kapitan_id,status,dodana_recznie,grupa_id,' +
  'rozstawienie,pozycja_recznie,kontakt_imie,wpisowe_oplacone_at,regulamin_zaakceptowany_at,created_at';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toDruzyna(row: any): TurniejDruzyna {
  return {
    id: row.id,
    turniejId: row.turniej_id,
    nazwa: row.nazwa,
    kapitanId: row.kapitan_id ?? undefined,
    status: row.status,
    dodanaRecznie: row.dodana_recznie,
    grupaId: row.grupa_id ?? undefined,
    rozstawienie: row.rozstawienie ?? undefined,
    pozycjaRecznie: row.pozycja_recznie ?? undefined,
    kontaktImie: row.kontakt_imie ?? undefined,
    wpisoweOplaconeAt: row.wpisowe_oplacone_at ?? undefined,
    regulaminZaakceptowanyAt: row.regulamin_zaakceptowany_at ?? undefined,
    createdAt: row.created_at,
    zawodnicy: Array.isArray(row.turniej_zawodnicy) ? row.turniej_zawodnicy.map(toZawodnik) : undefined,
    liczbaZawodnikow: Array.isArray(row.turniej_zawodnicy) ? row.turniej_zawodnicy.length : undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toZawodnik(row: any): TurniejZawodnik {
  return {
    id: row.id,
    druzynaId: row.druzyna_id,
    turniejId: row.turniej_id,
    userId: row.user_id ?? undefined,
    imie: row.imie,
    numer: row.numer ?? undefined,
    kapitan: row.kapitan,
    createdAt: row.created_at,
  };
}

export interface ZgloszenieDruzyny {
  nazwa: string;
  kontaktImie?: string;
  kontaktTelefon?: string;
  kontaktEmail?: string;
}

export interface KontaktDruzyny {
  druzynaId: string;
  druzyna: string;
  kapitan?: string;
  telefon?: string;
  email?: string;
  oplacone: boolean;
}

// ---------------------------------------------------------------------------
// Odczyt
// ---------------------------------------------------------------------------

export async function getDruzyny(turniejId: string): Promise<TurniejDruzyna[]> {
  const { data, error } = await supabase
    .from('turniej_druzyny')
    .select(DRUZYNA_COLS)
    .eq('turniej_id', turniejId)
    .order('created_at', { ascending: true })
    // Drużyny z wklejonej listy mają ten sam `created_at`; bez drugiego klucza
    // każdy zapis przestawiał wiersze pod palcem organizatora.
    .order('id', { ascending: true });
  if (error) throw new Error(error.message);
  return zapamietaj(K.druzyny(turniejId), (data ?? []).map(toDruzyna));
}

/** Ze składem — dla `anon` `turniej_zawodnicy` przyjdzie zawsze puste (ściana
 *  logowania w RLS), więc wywołanie jest bezpieczne niezależnie od tego, kto pyta. */
export async function getDruzynyZeSkladem(turniejId: string): Promise<TurniejDruzyna[]> {
  const { data, error } = await supabase
    .from('turniej_druzyny')
    .select(`${DRUZYNA_COLS}, turniej_zawodnicy(*)`)
    .eq('turniej_id', turniejId)
    .order('created_at', { ascending: true })
    // Drużyny z wklejonej listy mają ten sam `created_at`; bez drugiego klucza
    // każdy zapis przestawiał wiersze pod palcem organizatora.
    .order('id', { ascending: true });
  if (error) throw new Error(error.message);
  return zapamietaj(K.druzynyZeSkladem(turniejId), (data ?? []).map(toDruzyna));
}

export async function getDruzyna(id: string): Promise<TurniejDruzyna | null> {
  const { data, error } = await supabase
    .from('turniej_druzyny')
    .select(`${DRUZYNA_COLS}, turniej_zawodnicy(*)`)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return zapamietaj(K.druzyna(id), data ? toDruzyna(data) : null);
}

/** Drużyna z linku `/t/<kod>`: kod sprawdza funkcja w bazie (225). */
export async function getDruzynaPoKodzie(kod: string): Promise<TurniejDruzyna | null> {
  const { data, error } = await supabase.rpc('druzyna_po_kodzie', { p_kod: kod });
  if (error) throw new Error(error.message);
  const wiersz = Array.isArray(data) ? data[0] : data;
  return wiersz ? getDruzyna(wiersz.druzyna_id) : null;
}

/**
 * Kody dołączenia (`/t/<kod>`) podanych drużyn. Baza oddaje tylko te, które
 * wolno mi rozsyłać (kapitan, organizator, zawodnik) albo do których mam
 * zaproszenie; reszty po prostu nie ma w mapie.
 */
export async function getKodyDruzyn(druzynyId: readonly string[]): Promise<Map<string, string>> {
  if (druzynyId.length === 0) return new Map();
  const { data, error } = await supabase.rpc('kody_druzyn', { p_druzyny: druzynyId });
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as { druzyna_id: string; kod: string }[]).map((r) => [r.druzyna_id, r.kod]));
}

export async function getKodDruzyny(druzynaId: string): Promise<string | null> {
  return (await getKodyDruzyn([druzynaId])).get(druzynaId) ?? null;
}

/** Drużyna, w której gram w tym turnieju (kapitan albo zawodnik) — steruje
 *  filtrem „tylko moja drużyna" na terminarzu (od Etapu 1). */
export async function getMojaDruzyne(turniejId: string, userId: string): Promise<TurniejDruzyna | null> {
  const { data, error } = await supabase
    .from('turniej_zawodnicy')
    .select(`turniej_druzyny(${DRUZYNA_COLS})`)
    .eq('turniej_id', turniejId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const druzyna = (data as any)?.turniej_druzyny; // eslint-disable-line @typescript-eslint/no-explicit-any
  return zapamietaj(K.mojaDruzyna(turniejId, userId), druzyna ? toDruzyna(druzyna) : null);
}

export async function getKontakty(turniejId: string): Promise<KontaktDruzyny[]> {
  const { data, error } = await supabase.rpc('turniej_kontakty', { p_turniej: turniejId });
  if (error) throw new Error(error.message);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((r: any) => ({
    druzynaId: r.druzyna_id,
    druzyna: r.druzyna,
    kapitan: r.kapitan ?? undefined,
    telefon: r.telefon ?? undefined,
    email: r.email ?? undefined,
    oplacone: r.oplacone,
  }));
}

// ---------------------------------------------------------------------------
// Zapis — drużyny
// ---------------------------------------------------------------------------

/**
 * Zamienia naruszenia ograniczeń bazy na zdanie, które coś znaczy dla czytającego.
 *
 * Kapitan zgłaszający drużynę o zajętej nazwie dostawał wprost treść
 * z Postgresa: `duplicate key value violates unique constraint
 * "idx_druzyna_nazwa_w_turnieju"`. Z tego nie wynika, że wystarczy zmienić
 * nazwę, więc zgłoszenie kończyło się w tym miejscu.
 */
export function czytelnyBladDruzyny(wiadomosc: string): string {
  if (wiadomosc.includes('idx_druzyna_nazwa_w_turnieju')) {
    return 'Taka nazwa jest już zajęta w tym turnieju. Wybierz inną.';
  }
  if (wiadomosc.includes('idx_zawodnik_raz_w_turnieju')) {
    return 'Ta osoba gra już w innej drużynie tego turnieju.';
  }
  // Komunikat techniczny z bazy (nazwa kolumny, funkcji, kod PostgREST) nigdy
  // nie idzie na ekran. Gracz z linku dostał 2026-11-08 wprost `column
  // reference "druzyna_id" is ambiguous`. Zdania z `RAISE EXCEPTION` w naszych
  // funkcjach są po polsku i przechodzą bez zmian.
  if (/column|relation|function|syntax|violates|PGRST|permission denied|does not exist/i.test(wiadomosc)) {
    return 'Coś poszło nie tak po naszej stronie. Spróbuj jeszcze raz za chwilę.';
  }
  return wiadomosc;
}

export async function zglosDruzyne(turniejId: string, dane: ZgloszenieDruzyny, userId: string): Promise<string> {
  const nazwa = validateName(dane.nazwa, 'Nazwa drużyny', 40);
  if (nazwa.length < 2) throw new Error('Nazwa drużyny musi mieć co najmniej 2 znaki.');
  if (dane.kontaktTelefon && !validatePhone(dane.kontaktTelefon)) {
    throw new Error('Podaj poprawny numer telefonu.');
  }
  const email = dane.kontaktEmail ? validateEmail(dane.kontaktEmail) : undefined;

  const { data, error } = await supabase
    .from('turniej_druzyny')
    .insert({
      turniej_id: turniejId,
      nazwa,
      kapitan_id: userId,
      kontakt_imie: dane.kontaktImie?.trim() || null,
      kontakt_telefon: dane.kontaktTelefon ? normalizePhone(dane.kontaktTelefon) : null,
      kontakt_email: email ?? null,
    })
    .select('id')
    .single();
  if (error) throw new Error(czytelnyBladDruzyny(error.message));
  track('turniej_druzyna_zgloszona', { turniejId, druzynaId: data.id });
  return data.id as string;
}

export async function dodajDruzyneRecznie(turniejId: string, nazwa: string, kontaktImie?: string): Promise<string> {
  const safeName = validateName(nazwa, 'Nazwa drużyny', 40);
  const { data, error } = await supabase
    .from('turniej_druzyny')
    .insert({
      turniej_id: turniejId,
      nazwa: safeName,
      dodana_recznie: true,
      status: 'przyjeta',
      kontakt_imie: kontaktImie?.trim() || null,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

/** „Wklej listę”: kilka drużyn jednym zapisem, wszystkie albo żadna. */
export async function dodajDruzynyZListy(turniejId: string, nazwy: readonly string[]): Promise<void> {
  if (nazwy.length === 0) return;
  // `created_at` rośnie o milisekundę, żeby lista trzymała kolejność z kartki:
  // domyślne `now()` jest takie samo dla całego zapisu.
  const start = Date.now();
  const { error } = await supabase.from('turniej_druzyny').insert(nazwy.map((n, i) => ({
    turniej_id: turniejId,
    nazwa: validateName(n, 'Nazwa drużyny', 40),
    dodana_recznie: true,
    status: 'przyjeta',
    created_at: new Date(start + i).toISOString(),
  })));
  if (error) throw new Error(czytelnyBladDruzyny(error.message));
}

export async function setStatusDruzyny(id: string, status: DruzynaStatus): Promise<void> {
  await zaktualizujJedenWiersz('turniej_druzyny', id, { status }, 'Nie udało się zmienić statusu drużyny');
}

export async function setWpisowe(id: string, oplacone: boolean): Promise<void> {
  await zaktualizujJedenWiersz(
    'turniej_druzyny', id,
    { wpisowe_oplacone_at: oplacone ? new Date().toISOString() : null },
    'Nie udało się zapisać wpisowego',
  );
}

export async function ustawGrupeDruzyny(id: string, grupaId: string | null): Promise<void> {
  await zaktualizujJedenWiersz('turniej_druzyny', id, { grupa_id: grupaId }, 'Nie udało się przypisać drużyny do grupy');
}

export async function updateDruzyne(id: string, dane: Partial<ZgloszenieDruzyny>): Promise<void> {
  const zmiany: Record<string, unknown> = {};
  if (dane.nazwa !== undefined) zmiany.nazwa = validateName(dane.nazwa, 'Nazwa drużyny', 40);
  if (dane.kontaktImie !== undefined) zmiany.kontakt_imie = dane.kontaktImie?.trim() || null;
  if (dane.kontaktTelefon !== undefined) {
    if (dane.kontaktTelefon && !validatePhone(dane.kontaktTelefon)) throw new Error('Podaj poprawny numer telefonu.');
    zmiany.kontakt_telefon = dane.kontaktTelefon ? normalizePhone(dane.kontaktTelefon) : null;
  }
  if (dane.kontaktEmail !== undefined) zmiany.kontakt_email = dane.kontaktEmail ? validateEmail(dane.kontaktEmail) : null;
  await zaktualizujJedenWiersz('turniej_druzyny', id, zmiany, 'Nie udało się zapisać drużyny');
}

export async function usunDruzyne(id: string): Promise<void> {
  const { error } = await supabase.from('turniej_druzyny').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Zapis — skład
// ---------------------------------------------------------------------------

/**
 * Dopisanie zawodnika przez funkcję w bazie (197), nie wprost do tabeli:
 * wpuszcza też PROWADZĄCEGO MECZE, który nie ma prawa do składów (RLS),
 * a na hali dopisuje zawodnika, którego nie było na liście. Tylko dopisanie.
 */
export async function dopiszZawodnikaDoDruzyny(druzynaId: string, imie: string): Promise<string> {
  const safeName = validateName(imie, 'Imię i nazwisko', 60);
  const { data, error } = await supabase.rpc('dopisz_zawodnika_do_druzyny', { p_druzyna: druzynaId, p_imie: safeName });
  if (error) throw new Error(czytelnyBladDruzyny(error.message));
  return data as string;
}

/** Czy zalogowany prowadzi mecze w turnieju (organizator, współorganizator
 *  albo prowadzący z 185). Błąd znaczy „nie”: przycisk się po prostu nie pokaże. */
export async function czyProwadziWTurnieju(turniejId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('czy_prowadzi_w_turnieju', { p_turniej: turniejId });
  if (error) return false;
  return data === true;
}

export async function updateZawodnika(id: string, dane: { imie?: string; numer?: number | null }): Promise<void> {
  const zmiany: Record<string, unknown> = {};
  if (dane.imie !== undefined) zmiany.imie = validateName(dane.imie, 'Imię i nazwisko', 60);
  if (dane.numer !== undefined) zmiany.numer = dane.numer;
  await zaktualizujJedenWiersz('turniej_zawodnicy', id, zmiany, 'Nie udało się zapisać zawodnika');
}

/** Zalogowany sam opuszcza drużynę (191). Kapitan też: drużyna zostaje bez kapitana. */
export async function opuscDruzyne(druzynaId: string): Promise<void> {
  const { error } = await supabase.rpc('opusc_druzyne', { p_druzyna: druzynaId });
  if (error) {
    if (error.code === 'PGRST202') throw new Error('Opuszczanie drużyny jeszcze nie działa na tej bazie (brak migracji 191).');
    throw new Error(error.message);
  }
}

export async function usunZawodnika(id: string): Promise<void> {
  const { error } = await supabase.from('turniej_zawodnicy').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/** Jedyna droga wejścia do drużyny — RPC `dolacz_do_druzyny_kodem` (145).
 *  Przypisanie do wolnego wpisu („to ja") albo dopisanie nowego zawodnika,
 *  w JEDNEJ transakcji ze sprawdzeniem stanu turnieju, limitu składu
 *  i unikalności osoby. Kapitanatu link nie nadaje od migracji `172`:
 *  kapitana wskazuje organizator, `ustawKapitana()` niżej. */
export async function dolaczDoDruzyny(
  kod: string,
  opcje: { zawodnikId?: string; imie?: string } = {},
): Promise<{ druzynaId: string; turniejId: string; zostalKapitanem: boolean; zawodnikId: string }> {
  const { data, error } = await supabase.rpc('dolacz_do_druzyny_kodem', {
    p_kod: kod,
    p_jako_kapitan: false,
    p_zawodnik_id: opcje.zawodnikId ?? null,
    p_imie: opcje.imie ?? null,
  });
  if (error) throw new Error(czytelnyBladDruzyny(error.message));
  const wiersz = Array.isArray(data) ? data[0] : data;
  track('turniej_dolaczyl_do_druzyny', { druzynaId: wiersz.druzyna_id, zostalKapitanem: wiersz.zostal_kapitanem });
  return {
    druzynaId: wiersz.druzyna_id,
    turniejId: wiersz.turniej_id,
    zostalKapitanem: wiersz.zostal_kapitanem,
    zawodnikId: wiersz.zawodnik_id,
  };
}

/** Wskazanie kapitana drużyny — RPC `ustaw_kapitana_druzyny` (172).
 *  Woła organizator (drużyny dodane ręcznie nie mają kapitana) albo obecny
 *  kapitan, który przekazuje funkcję. Kapitanem zostaje tylko zawodnik
 *  z kontem: kapitan zarządza składem w aplikacji. */
export async function ustawKapitana(druzynaId: string, zawodnikId: string): Promise<void> {
  const { error } = await supabase.rpc('ustaw_kapitana_druzyny', {
    p_druzyna: druzynaId,
    p_zawodnik: zawodnikId,
  });
  if (error) throw new Error(error.message);
  track('turniej_kapitan_ustawiony', { druzynaId });
}

/** „Zamień drużynę w ekipę" — RPC `zamien_druzyne_w_ekipe` (150). Tylko
 *  kapitan drużyny (RLS/RPC sprawdza to wprost, nie tylko zarządzający
 *  turniejem — to jego przycisk). Zwraca id nowo powstałej grupy. */
export async function zamienDruzyneWEkipe(druzynaId: string, nazwa?: string): Promise<string> {
  const { data, error } = await supabase.rpc('zamien_druzyne_w_ekipe', {
    p_druzyna: druzynaId,
    p_nazwa: nazwa?.trim() || null,
  });
  if (error) throw new Error(error.message);
  track('turniej_zamieniony_w_ekipe', { druzynaId, grupaId: data as string });
  return data as string;
}

// ---------------------------------------------------------------------------
// Czyste funkcje
// ---------------------------------------------------------------------------

/** Czy skład wolno jeszcze zmieniać — stan turnieju i drużyny razem. */
export function mozeEdytowacSklad(t: Pick<Turniej, 'status'>, d: Pick<TurniejDruzyna, 'status'>): boolean {
  if (t.status === 'zakonczony' || t.status === 'odwolany') return false;
  if (d.status === 'odrzucona' || d.status === 'wycofana') return false;
  return true;
}



// ---------------------------------------------------------------------------
// Link kapitana (181): jednorazowe przejęcie drużyny wpisanej przez organizatora
// ---------------------------------------------------------------------------

export interface LinkKapitana {
  druzynaId: string;
  nazwa: string;
  /** Kod linku `/k/<kod>`; `undefined`, gdy drużyna ma już kapitana. */
  kod?: string;
  /** Imię obecnego kapitana, gdy jest. */
  kapitan?: string;
  /** Kiedy organizator wysłał albo skopiował ten link (225). */
  wyslanyAt?: string;
}

/** Organizator: kody dla drużyn bez kapitana (nadaje brakujące) i stan reszty. */
export async function przygotujLinkiKapitanow(turniejId: string): Promise<LinkKapitana[]> {
  const { data, error } = await supabase.rpc('przygotuj_linki_kapitanow', { p_turniej: turniejId });
  if (error) throw new Error(error.message);
  const wyslane = await getWyslaneLinki(turniejId).catch(() => new Map<string, string>());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((r) => ({
    druzynaId: r.druzyna_id,
    nazwa: r.nazwa,
    kod: r.kod ?? undefined,
    kapitan: r.kapitan ?? undefined,
    wyslanyAt: r.kod ? wyslane.get(r.druzyna_id) : undefined,
  }));
}

/** Drużyna → kiedy wysłano jej link kapitana. RLS oddaje to tylko zarządzającym. */
export async function getWyslaneLinki(turniejId: string): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from('turniej_kody_kapitana')
    .select('druzyna_id, wyslany_at')
    .eq('turniej_id', turniejId)
    .not('wyslany_at', 'is', null);
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((r) => [r.druzyna_id as string, r.wyslany_at as string]));
}

export async function oznaczLinkiWyslane(druzynyId: readonly string[]): Promise<void> {
  if (druzynyId.length === 0) return;
  const { error } = await supabase.rpc('oznacz_linki_kapitanow_wyslane', { p_druzyny: druzynyId });
  if (error) throw new Error(error.message);
}

/**
 * Tekst do wklejenia na WhatsApp (2026-11-22, druga wersja po uwadze
 * właściciela: „nazwa: link” w jednej linii zlewało się w ścianę tekstu).
 * Nagłówek pogrubiony (`*…*` to pogrubienie w WhatsAppie i Messengerze),
 * instrukcja w osobnej linii, potem każda drużyna jako numerowany blok:
 * nazwa pogrubiona, link w następnej linii, pusta linia między drużynami.
 * Adres zawsze kanoniczny (bojo.pl, nie www.bojo.pl).
 */
/**
 * Wiadomość z linkiem kapitana JEDNEJ drużyny (2026-11-25): ta sama treść co
 * przy komplecie, bo sam goły adres w WhatsAppie nie mówił, co to za link.
 */
export function tekstLinkuKapitana(
  nazwaTurnieju: string, link: Pick<LinkKapitana, 'nazwa' | 'kod'>, origin: string, adresTurnieju?: string,
): string {
  return [
    `*${nazwaTurnieju}: link dla kapitana drużyny ${link.nazwa}*`, '',
    'Otwórz link, zaloguj się i przejmij drużynę jako kapitan.',
    'Link działa tylko raz, nie przesyłaj go dalej.', '',
    `${kanonicznyOrigin(origin)}/k/${link.kod}`,
    ...dopiskiInstrukcji(origin, adresTurnieju),
  ].join('\n');
}

/** Instrukcja dla drużyn (2026-12-04) na końcu wiadomości: kapitan, który
 *  nie wie, co kliknąć, ma ją pod ręką zamiast dzwonić do organizatora. */
function dopiskiInstrukcji(origin: string, adresTurnieju?: string): string[] {
  return adresTurnieju ? ['', linijkaInstrukcji(kanonicznyOrigin(origin), adresTurnieju)] : [];
}

export function tekstLinkowKapitanow(
  nazwaTurnieju: string, linki: readonly LinkKapitana[], origin: string, adresTurnieju?: string,
): string {
  const baza = kanonicznyOrigin(origin);
  const doWyslania = linki.filter((l) => l.kod);
  return [
    `*${nazwaTurnieju}: linki dla kapitanów*`,
    '',
    'Otwórz link swojej drużyny, zaloguj się i przejmij drużynę jako kapitan.',
    'Każdy link działa tylko raz, nie przesyłaj go dalej.',
    '',
    doWyslania.map((l, i) => `${i + 1}. *${l.nazwa}*\n${baza}/k/${l.kod}`).join('\n\n'),
    ...dopiskiInstrukcji(origin, adresTurnieju),
  ].join('\n');
}

export interface DruzynaZLinkuKapitana {
  druzynaId: string;
  nazwa: string;
  turniejId: string;
  turniejNazwa: string;
  maKapitana: boolean;
}

export async function getDruzynaPoKodzieKapitana(kod: string): Promise<DruzynaZLinkuKapitana | null> {
  const { data, error } = await supabase.rpc('druzyna_po_kodzie_kapitana', { p_kod: kod });
  if (error) throw new Error(error.message);
  const r = Array.isArray(data) ? data[0] : data;
  if (!r) return null;
  return {
    druzynaId: r.druzyna_id, nazwa: r.nazwa, turniejId: r.turniej_id, turniejNazwa: r.turniej_nazwa,
    maKapitana: !!r.ma_kapitana,
  };
}

export async function przejmijDruzyneKapitanem(
  kod: string,
  opcje: { zawodnikId?: string; imie?: string } = {},
): Promise<{ druzynaId: string; turniejId: string }> {
  const { data, error } = await supabase.rpc('przejmij_druzyne_kapitanem', {
    p_kod: kod, p_zawodnik_id: opcje.zawodnikId ?? null, p_imie: opcje.imie ?? null,
  });
  if (error) throw new Error(czytelnyBladDruzyny(error.message));
  const r = Array.isArray(data) ? data[0] : data;
  track('turniej_kapitan_przejal_druzyne', { druzynaId: r.druzyna_id });
  return { druzynaId: r.druzyna_id, turniejId: r.turniej_id };
}

/** Name for the "Twoje imię" field of the team sign-up: `profiles.display_name`,
 *  the same name the rest of Bojo shows. The field used to start empty for a
 *  signed-in player whose profile already had a name (owner, 2026-12-08). */
export async function imieZProfilu(userId: string): Promise<string | null> {
  const { data } = await supabase
    .from('profiles').select('display_name').eq('id', userId).maybeSingle();
  const imie = (data?.display_name as string | null | undefined)?.trim();
  return imie || null;
}
