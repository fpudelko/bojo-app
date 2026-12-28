// Turniej: CRUD, listy, uprawnienia. Wzorem `lib/groups.ts` — komponenty nie
// omijają tego pliku, żadne zapytanie do `turnieje`/`turniej_osoby` nie żyje
// bezpośrednio w komponencie. Plan → docs/turnieje-plan-*.md.

import { podsumujSezon, terminMinal } from '@/lib/turniejEtykiety';
import { supabase } from './supabase';
import { validateName, sanitizeDescription } from './validation';
import { track } from './analytics';
import { pobierzWszystkie, zaktualizujJedenWiersz } from './zapytania';
import { czyLiga } from './rodzajTurnieju';
import { kluczTurnieju as K, zapamietaj } from './turniejPamiec';
import type { MeczFaza, MeczStatus, Turniej, TurniejCreate, TurniejOsoba, TurniejOgloszenie, TurniejStatus, TurniejUprawnienia } from '@/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toTurniej(row: any): Turniej {
  return {
    id: row.id,
    organizatorId: row.organizator_id,
    nazwa: row.nazwa,
    sport: row.sport,
    format: row.format,
    status: row.status,
    widocznosc: row.widocznosc,
    fieldId: row.field_id ?? undefined,
    miejsceNazwa: row.miejsce_nazwa ?? undefined,
    miejsceAdres: row.miejsce_adres ?? undefined,
    lat: row.lat ?? undefined,
    lng: row.lng ?? undefined,
    miasto: row.miasto ?? undefined,
    dataStartu: row.data_startu,
    dataKonca: row.data_konca ?? undefined,
    // HH:MM, nie HH:MM:SS. Postgres oddaje kolumnę `time` z sekundami, a cała
    // reszta aplikacji zakłada format z TimeSelect, czyli bez nich. Rozjazd
    // wywracał układanie terminarza: `${dataStartu}T${godzinaStartu}:00` dawało
    // `2026-10-24T10:00:00:00`, czyli nieprawidłową datę, a `toISOString()`
    // rzucało RangeError wewnątrz obsługi kliknięcia. Przycisk „Wygeneruj
    // terminarz" nie robił NIC i nie mówił dlaczego.
    //
    // Normalizacja siedzi tutaj, na granicy z bazą, bo to jedyne miejsce,
    // przez które ta wartość wchodzi do aplikacji.
    godzinaStartu: String(row.godzina_startu ?? '').slice(0, 5),
    zapisyDo: row.zapisy_do ?? undefined,
    maxDruzyn: row.max_druzyn,
    minDruzyn: row.min_druzyn ?? undefined,
    minZawodnikow: row.min_zawodnikow,
    maxZawodnikow: row.max_zawodnikow,
    graczyWPolu: row.graczy_w_polu ?? undefined,
    liczbaGrup: row.liczba_grup ?? undefined,
    awansujeZGrupy: row.awansuje_z_grupy,
    meczO3Miejsce: row.mecz_o_3_miejsce,
    meczeOMiejsca: row.mecze_o_miejsca ?? false,
    miejscaDoGry: row.miejsca_do_gry ?? null,
    czasMeczuMin: row.czas_meczu_min,
    // Przed migracją 221 kolumny nie ma: wtedy puchar gra jak grupy.
    czasMeczuPucharMin: row.czas_meczu_puchar_min ?? undefined,
    przerwaMin: row.przerwa_min,
    punktyZaWygrana: row.punkty_za_wygrana,
    punktyZaRemis: row.punkty_za_remis,
    karnePrzyRemisie: row.karne_przy_remisie,
    wpisoweGrosze: row.wpisowe_grosz,
    // `?? false`: przed migracją 204 kolumny nie ma.
    wpisoweBezKwoty: row.wpisowe_bez_kwoty ?? false,
    regulamin: row.regulamin ?? undefined,
    opis: row.opis ?? undefined,
    okladkaUrl: row.okladka_url ?? undefined,
    ekranKomunikat: row.ekran_komunikat ?? undefined,
    ekranLink: row.ekran_link ?? undefined,
    ekranLinkOpis: row.ekran_link_opis ?? undefined,
    kapitanZmieniaNazwe: row.kapitan_zmienia_nazwe ?? 'do_zamkniecia_zapisow',
    wymagaAkceptacji: row.wymaga_akceptacji,
    mvpZawodnikId: row.mvp_zawodnik_id ?? undefined,
    bramkarzZawodnikId: row.bramkarz_zawodnik_id ?? undefined,
    // Przed migracją 213 kolumn nie ma: brak wskazania, remis zostaje ex aequo.
    krolStrzelcowZawodnikId: row.krol_strzelcow_zawodnik_id ?? undefined,
    krolStrzelcowUzasadnienie: row.krol_strzelcow_uzasadnienie ?? undefined,
    // `?? false`: przed migracją 197 kolumny nie ma, a brak to zegar bez połów.
    meczWPolowach: row.mecz_w_polowach ?? false,
    // `?? …`: przed migracją 201 kolumn nie ma, a brak to dotychczasowe zachowanie.
    bezWynikow: row.bez_wynikow ?? false,
    // Przed migracją 219 kolumny nie ma: wyniki wpisuje organizator.
    wynikiOdKapitanow: row.wyniki_od_kapitanow ?? false,
    // Przed migracją 223 kolumn nie ma: skład jawny, turniej poza cyklem.
    skladUkryty: row.sklad_ukryty ?? false,
    cyklId: row.cykl_id ?? undefined,
    organizatorWidoczny: row.organizator_widoczny ?? undefined,
    kategoria: row.kategoria ?? undefined,
    trybMeczow: row.tryb_meczow === 'automatyczny' ? 'automatyczny' : 'reczny',
    // Przed migracją 200 kolumn nie ma: zwykła siatkówka, do 3 setów po 25.
    liczbaSetow: row.liczba_setow ?? 3,
    wszystkieSety: row.wszystkie_sety ?? false,
    setDoPunktow: row.set_do_punktow ?? 25,
    createdAt: row.created_at,
    // WYŁĄCZNIE przyjęte, ta sama reguła co `zajmujeMiejsce()`. Surowa długość
    // osadzonej tablicy liczyła też zgłoszenia czekające na decyzję, więc karta
    // na liście mówiła „2/8 drużyn" w chwili, gdy strona turnieju mówiła
    // „0 drużyn z 8". To CZWARTE miejsce, w którym ta reguła się rozjechała,
    // dlatego liczenie schodzi tu, do mapowania wiersza: wyżej nikt już nie
    // musi o niej pamiętać.
    liczbaDruzyn: Array.isArray(row.turniej_druzyny)
      ? (row.turniej_druzyny as { status?: string }[]).filter((d) => d.status === 'przyjeta').length
      : undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toOsoba(row: any, profil?: { display_name?: string | null; avatar_url?: string | null }): TurniejOsoba {
  return {
    turniejId: row.turniej_id,
    userId: row.user_id,
    mozeEdytowac: row.moze_edytowac,
    mozeProwadzic: row.moze_prowadzic,
    mozeZarzadzacDruzynami: row.moze_zarzadzac_druzynami,
    imie: profil?.display_name?.trim() || undefined,
    avatarUrl: profil?.avatar_url ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// Uprawnienia — czyste funkcje, lustro tego, co liczy RLS w bazie
// ---------------------------------------------------------------------------

/**
 * Uprawnienia wyliczone TAK SAMO, jak liczą je funkcje `czy_organizator_turnieju()`
 * / `czy_zarzadza_turniejem()` / `czy_zarzadza_druzynami()` w bazie (migracja `145`):
 * organizator ma zawsze komplet, niezależnie od tego, czy ma wiersz w `turniej_osoby`.
 * Czysta funkcja — UI może jej użyć od razu, bez czekania na drugi round-trip.
 */
export function uprawnieniaTurnieju(
  turniej: Pick<Turniej, 'organizatorId'>,
  osoba: Pick<TurniejOsoba, 'userId' | 'mozeEdytowac' | 'mozeProwadzic' | 'mozeZarzadzacDruzynami'> | null | undefined,
  userId: string | undefined,
  /** Admin Bojo jest organizatorem KAŻDEGO turnieju (2026-11-21), tak samo
   *  jak w bazie: `czy_organizator_turnieju()` (145) przepuszcza `is_admin`. */
  jestAdmin = false,
): TurniejUprawnienia {
  const jestOrganizatorem = !!userId && (turniej.organizatorId === userId || jestAdmin);
  if (jestOrganizatorem) {
    return { jestOrganizatorem: true, mozeEdytowac: true, mozeProwadzic: true, mozeZarzadzacDruzynami: true };
  }
  const maWlasny = !!osoba && !!userId && osoba.userId === userId;
  const mozeEdytowac = !!maWlasny && osoba!.mozeEdytowac;
  return {
    jestOrganizatorem: false,
    mozeEdytowac,
    // `mozeEdytowac` jest nadzbiorem pozostałych dwóch — dokładnie jak
    // w polityce RLS `czy_zarzadza_druzynami()`, która woła `czy_zarzadza_turniejem()`.
    mozeProwadzic: mozeEdytowac || (!!maWlasny && osoba!.mozeProwadzic),
    mozeZarzadzacDruzynami: mozeEdytowac || (!!maWlasny && osoba!.mozeZarzadzacDruzynami),
  };
}

/** Czy w tym stanie i przy tej liczbie drużyn wolno jeszcze przyjmować zgłoszenia. */
export function przyjmujeZgloszenia(
  t: Pick<Turniej, 'status' | 'maxDruzyn' | 'zapisyDo'> & { dataStartu?: string },
  liczbaDruzyn: number,
  teraz: Date = new Date(),
): boolean {
  if (t.status !== 'zapisy' || liczbaDruzyn >= t.maxDruzyn) return false;
  // Day of the start is behind us: no more teams, whatever the column says.
  if (terminMinal(t, teraz)) return false;
  // `zapisy_do` istniało w bazie od migracji `145` i było IGNOROWANE: kolumna
  // bez skutku to gorzej niż brak kolumny, bo organizator ją wypełnia i wierzy,
  // że działa. Termin graniczny jest też jedynym powodem, dla którego kapitan
  // zgłasza drużynę dziś, a nie „kiedyś".
  if (t.zapisyDo && new Date(t.zapisyDo).getTime() <= teraz.getTime()) return false;
  return true;
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toRow(dane: Partial<TurniejCreate>): Record<string, any> {
  const row: Record<string, unknown> = {};
  if (dane.nazwa !== undefined) row.nazwa = validateName(dane.nazwa, 'Nazwa turnieju', 80);
  if (dane.sport !== undefined) row.sport = dane.sport;
  if (dane.format !== undefined) row.format = dane.format;
  if (dane.widocznosc !== undefined) row.widocznosc = dane.widocznosc;
  if (dane.fieldId !== undefined) row.field_id = dane.fieldId || null;
  if (dane.miejsceNazwa !== undefined) row.miejsce_nazwa = dane.miejsceNazwa?.trim() || null;
  if (dane.miejsceAdres !== undefined) row.miejsce_adres = dane.miejsceAdres?.trim() || null;
  if (dane.lat !== undefined) row.lat = dane.lat;
  if (dane.lng !== undefined) row.lng = dane.lng;
  if (dane.miasto !== undefined) row.miasto = dane.miasto?.trim() || null;
  if (dane.dataStartu !== undefined) row.data_startu = dane.dataStartu;
  if (dane.dataKonca !== undefined) row.data_konca = dane.dataKonca || null;
  if (dane.godzinaStartu !== undefined) row.godzina_startu = dane.godzinaStartu;
  if (dane.zapisyDo !== undefined) row.zapisy_do = dane.zapisyDo || null;
  if (dane.maxDruzyn !== undefined) row.max_druzyn = dane.maxDruzyn;
  // `null`, nie pominięcie: organizator kasujący minimum w edycji musi móc
  // wrócić do stanu „nie podałem". Bez tego raz wpisana liczba zostawała
  // w bazie na zawsze.
  if (dane.minDruzyn !== undefined) row.min_druzyn = dane.minDruzyn || null;
  if (dane.minZawodnikow !== undefined) row.min_zawodnikow = dane.minZawodnikow;
  if (dane.maxZawodnikow !== undefined) row.max_zawodnikow = dane.maxZawodnikow;
  if (dane.graczyWPolu !== undefined) row.graczy_w_polu = dane.graczyWPolu ?? null;
  if (dane.liczbaGrup !== undefined) row.liczba_grup = dane.liczbaGrup ?? null;
  if (dane.awansujeZGrupy !== undefined) row.awansuje_z_grupy = dane.awansujeZGrupy;
  if (dane.meczO3Miejsce !== undefined) row.mecz_o_3_miejsce = dane.meczO3Miejsce;
  if (dane.meczeOMiejsca !== undefined) row.mecze_o_miejsca = dane.meczeOMiejsca;
  if (dane.miejscaDoGry !== undefined) row.miejsca_do_gry = dane.miejscaDoGry;
  if (dane.czasMeczuMin !== undefined) row.czas_meczu_min = dane.czasMeczuMin;
  if (dane.czasMeczuPucharMin !== undefined) row.czas_meczu_puchar_min = dane.czasMeczuPucharMin ?? null;
  if (dane.meczWPolowach !== undefined) row.mecz_w_polowach = dane.meczWPolowach;
  if (dane.bezWynikow !== undefined) row.bez_wynikow = dane.bezWynikow;
  if (dane.wynikiOdKapitanow !== undefined) row.wyniki_od_kapitanow = dane.wynikiOdKapitanow;
  if (dane.skladUkryty !== undefined) row.sklad_ukryty = dane.skladUkryty;
  if (dane.trybMeczow !== undefined) row.tryb_meczow = dane.trybMeczow;
  if (dane.liczbaSetow !== undefined) row.liczba_setow = dane.liczbaSetow;
  if (dane.wszystkieSety !== undefined) row.wszystkie_sety = dane.wszystkieSety;
  if (dane.setDoPunktow !== undefined) row.set_do_punktow = dane.setDoPunktow;
  if (dane.przerwaMin !== undefined) row.przerwa_min = dane.przerwaMin;
  if (dane.punktyZaWygrana !== undefined) row.punkty_za_wygrana = dane.punktyZaWygrana;
  if (dane.punktyZaRemis !== undefined) row.punkty_za_remis = dane.punktyZaRemis;
  if (dane.karnePrzyRemisie !== undefined) row.karne_przy_remisie = dane.karnePrzyRemisie;
  if (dane.wpisoweGrosze !== undefined) row.wpisowe_grosz = dane.wpisoweGrosze;
  if (dane.wpisoweBezKwoty !== undefined) row.wpisowe_bez_kwoty = dane.wpisoweBezKwoty;
  if (dane.regulamin !== undefined) row.regulamin = dane.regulamin?.trim() || null;
  if (dane.opis !== undefined) row.opis = dane.opis ? sanitizeDescription(dane.opis) : null;
  if (dane.wymagaAkceptacji !== undefined) row.wymaga_akceptacji = dane.wymagaAkceptacji;
  if (dane.ekranKomunikat !== undefined) row.ekran_komunikat = dane.ekranKomunikat?.trim() || null;
  if (dane.ekranLink !== undefined) row.ekran_link = normalizujLinkEkranu(dane.ekranLink);
  if (dane.ekranLinkOpis !== undefined) row.ekran_link_opis = dane.ekranLinkOpis?.trim() || null;
  if (dane.kapitanZmieniaNazwe !== undefined) row.kapitan_zmienia_nazwe = dane.kapitanZmieniaNazwe;
  return row;
}

/**
 * Link pod kodem QR na ekranie na halę (180). Bez schematu dopisuje
 * `https://` („zrzutka.pl/marysia” wpisane z ręki), cokolwiek innego niż
 * http(s) odrzuca z czytelnym błędem zamiast odmowy CHECK z bazy.
 */
export function normalizujLinkEkranu(link: string | undefined | null): string | null {
  const t = (link ?? '').trim();
  if (!t) return null;
  const z = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  if (!/^https?:\/\/[^\s]+\.[^\s]+$/i.test(z)) {
    throw new Error('Link na ekranie musi być adresem strony, np. zrzutka.pl/twoja-zbiorka');
  }
  return z;
}

export async function createTurniej(dane: TurniejCreate, userId: string): Promise<string> {
  const row = toRow(dane);
  row.organizator_id = userId;
  // Kreator jest jednym ekranem, bez osobnego kroku „Opublikuj" — kliknięcie
  // „Utwórz turniej" znaczy „otwórz zapisy teraz". Domyślne `szkic` w bazie
  // zostaje dla ewentualnego wejścia z panelu (np. import/duplikacja w
  // przyszłości), które tego kroku by nie chciało.
  row.status = 'zapisy';
  const { data, error } = await supabase.from('turnieje').insert(row).select('id').single();
  if (error) throw new Error(error.message);
  track('turniej_utworzony', { turniejId: data.id, sport: dane.sport, format: dane.format });
  return data.id as string;
}

export async function updateTurniej(id: string, dane: Partial<TurniejCreate>): Promise<void> {
  await zaktualizujJedenWiersz('turnieje', id, toRow(dane), 'Nie udało się zapisać turnieju');
}

/**
 * Wyróżnienia całego turnieju (197): najlepszy gracz i najlepszy bramkarz.
 * Wskazuje je organizator po turnieju (zgłoszenie z 2026-11-30: „żeby było
 * widać w podsumowaniu”). `null` zdejmuje wyróżnienie. Osobno od
 * `updateTurniej`, bo to nie jest pole kreatora ani ustawień.
 */
export async function ustawWyroznieniaTurnieju(
  id: string,
  dane: {
    mvpZawodnikId?: string | null;
    bramkarzZawodnikId?: string | null;
    /** Król strzelców przy remisie (213). */
    krolStrzelcowZawodnikId?: string | null;
    krolStrzelcowUzasadnienie?: string | null;
  },
): Promise<void> {
  const row: Record<string, string | null> = {};
  if (dane.mvpZawodnikId !== undefined) row.mvp_zawodnik_id = dane.mvpZawodnikId;
  if (dane.bramkarzZawodnikId !== undefined) row.bramkarz_zawodnik_id = dane.bramkarzZawodnikId;
  if (dane.krolStrzelcowZawodnikId !== undefined) row.krol_strzelcow_zawodnik_id = dane.krolStrzelcowZawodnikId;
  if (dane.krolStrzelcowUzasadnienie !== undefined) {
    const tekst = dane.krolStrzelcowUzasadnienie?.trim().slice(0, 200);
    row.krol_strzelcow_uzasadnienie = tekst ? tekst : null;
  }
  await zaktualizujJedenWiersz('turnieje', id, row, 'Nie udało się zapisać wyróżnienia');
}

export async function setStatusTurnieju(id: string, status: TurniejStatus): Promise<void> {
  await zaktualizujJedenWiersz('turnieje', id, { status }, 'Nie udało się zmienić stanu turnieju');
}

export async function deleteTurniej(id: string): Promise<void> {
  const { error } = await supabase.from('turnieje').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function setOkladkaTurnieju(id: string, url: string | null): Promise<void> {
  await zaktualizujJedenWiersz('turnieje', id, { okladka_url: url }, 'Nie udało się zapisać okładki');
}

// ---------------------------------------------------------------------------
// Listy
// ---------------------------------------------------------------------------

export async function getTurniej(id: string): Promise<Turniej | null> {
  const { data, error } = await supabase.from('turnieje').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return zapamietaj(K.turniej(id), data ? toTurniej(data) : null);
}

/** Publiczne, nie-szkic i nie-odwołane, posortowane po dacie startu — na `/turnieje`. */
/**
 * Adds the round and the next match day to leagues in progress (the league
 * tile). One extra query, and only when there is a league on the list.
 * A failure leaves the tile without the round instead of losing the list.
 */
export async function dolaczSezony(lista: Turniej[]): Promise<Turniej[]> {
  const ids = lista.filter((t) => t.status === 'trwa' && czyLiga(t)).map((t) => t.id);
  if (ids.length === 0) return lista;
  type Wiersz = { turniej_id: string; faza: MeczFaza; kolejka: number | null; status: MeczStatus; zaplanowany_at: string | null };
  try {
    const wiersze = await pobierzWszystkie<Wiersz>((od, doIndeksu) => supabase
      .from('turniej_mecze')
      .select('turniej_id, faza, kolejka, status, zaplanowany_at')
      .in('turniej_id', ids)
      .order('id')
      .range(od, doIndeksu));
    return lista.map((t) => (ids.includes(t.id) ? {
      ...t,
      sezon: podsumujSezon(wiersze.filter((w) => w.turniej_id === t.id).map((w) => ({
        faza: w.faza, status: w.status, kolejka: w.kolejka ?? undefined, zaplanowanyAt: w.zaplanowany_at ?? undefined,
      }))),
    } : t));
  } catch {
    return lista;
  }
}

export async function getTurniejePubliczne(limit = 50): Promise<Turniej[]> {
  const { data, error } = await supabase
    .from('turnieje')
    .select('*, turniej_druzyny(id, status)')
    .eq('widocznosc', 'publiczny')
    .in('status', ['zapisy', 'zamkniete_zapisy', 'trwa', 'zakonczony'])
    .order('data_startu', { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);
  return dolaczSezony((data ?? []).map(toTurniej));
}

/**
 * Wszystkie turnieje, także szkice, prywatne, odwołane i próby: lista dla
 * admina (2026-11-22). RLS i tak przepuszcza SELECT na `turnieje` każdemu
 * (145), więc to nie jest nowe uprawnienie, tylko lista, której reszta
 * aplikacji nie pokazuje. Najnowsze terminy na górze.
 */
/**
 * Karta „Nadchodzące” na `/turnieje` (2026-12-07, decyzja właściciela):
 * dawne „Zapisy” i „Trwające” w jednej liście. Trwający na górze, potem od
 * najbliższego terminu (do 2026-12-18 na górze stały otwarte zapisy).
 * Wcześniej lista szła w kolejności z bazy, a turniej z zamkniętymi zapisami
 * lądował w „Trwających”, choć jeszcze się nie zaczął.
 */
export function turniejeNadchodzace(lista: readonly Turniej[]): Turniej[] {
  // ORDER CHANGED 2026-12-18 (owner's "kolejność wyświetlania turniejów",
  // 2026-12-15): open registration no longer jumps the queue. A tournament
  // in January with open sign-ups stood above the one in progress and the
  // one tomorrow. Now: in progress first, then strictly by date and hour.
  return lista
    .filter((t) => t.status === 'zapisy' || t.status === 'zamkniete_zapisy' || t.status === 'trwa')
    // A LEAGUE in progress runs for months and would hold the top of the list
    // until May (2026-12-25): it stands at the day of its next match instead.
    .sort((a, b) =>
      Number(naGorze(b)) - Number(naGorze(a))
      || terminNaLiscie(a).localeCompare(terminNaLiscie(b))
      || a.nazwa.localeCompare(b.nazwa, 'pl'));
}

const ligaWToku = (t: Turniej) => t.status === 'trwa' && czyLiga(t);
const naGorze = (t: Turniej) => t.status === 'trwa' && !ligaWToku(t);
const terminNaLiscie = (t: Turniej) => (ligaWToku(t) ? t.sezon?.nastepnyDzien ?? t.dataKonca! : terminTurnieju(t));

/** Finished things are ordered by when they ended, not when they began. */
const koniecTurnieju = (t: Turniej) => (t.dataKonca && t.dataKonca > t.dataStartu ? t.dataKonca : terminTurnieju(t));

const terminTurnieju = (t: Pick<Turniej, 'dataStartu' | 'godzinaStartu'>) => `${t.dataStartu} ${t.godzinaStartu ?? ''}`;

/** Karta „Zakończone” na `/turnieje`: NAJNOWSZE na górze (2026-12-18). Lista
 *  z bazy idzie rosnąco, więc wczorajszy turniej lądował na samym dole. */
/**
 * Karty „Moje” i „Zakończone” na `/turnieje` (2026-12-20, decyzja właściciela:
 * zakończony turniej nie wisi w „Moje”, tylko w „Zakończonych”). Zakończony
 * to ta sama reguła co karta „Zakończone”: kolumna `zakonczony` albo dzień
 * startu minął przy otwartych zapisach (`terminMinal`). Moje zakończone idą do
 * „Zakończonych” także wtedy, gdy turniej nie jest publiczny: inaczej po
 * końcu znikałby z całej strony. Próba tam nie trafia (to kopia do testów).
 */
export function turniejeMojeIZakonczone(
  publiczne: readonly Turniej[],
  moje: readonly Turniej[],
): { moje: Turniej[]; zakonczone: Turniej[] } {
  const zakonczony = (t: Turniej) => t.status === 'zakonczony' || terminMinal(t);
  const zakonczone = new Map<string, Turniej>();
  for (const t of publiczne) if (zakonczony(t)) zakonczone.set(t.id, t);
  for (const t of moje) if (zakonczony(t) && !czyTurniejProbny(t) && !zakonczone.has(t.id)) zakonczone.set(t.id, t);
  return {
    moje: moje.filter((t) => !zakonczony(t)),
    zakonczone: turniejeZakonczone(Array.from(zakonczone.values())),
  };
}

export function turniejeZakonczone(lista: readonly Turniej[]): Turniej[] {
  return [...lista].sort((a, b) =>
    koniecTurnieju(b).localeCompare(koniecTurnieju(a)) || a.nazwa.localeCompare(b.nazwa, 'pl'));
}

export async function getWszystkieTurnieje(limit = 200): Promise<Turniej[]> {
  const { data, error } = await supabase
    .from('turnieje')
    .select('*, turniej_druzyny(id, status)')
    .order('data_startu', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return dolaczSezony((data ?? []).map(toTurniej));
}

/** Organizowane przeze mnie + te, w których gram (przez `turniej_zawodnicy`). */
/** Skąd turniej jest „mój”. Kolejność = ważność, gdy źródeł jest kilka. */
export type RolaWTurnieju = 'organizujesz' | 'wspolorganizujesz' | 'prowadzisz' | 'grasz' | 'obserwujesz';

export interface MojTurniej {
  turniej: Turniej;
  rola: RolaWTurnieju;
  /** Nazwa drużyny, w której gra zalogowany (rola „grasz”). */
  druzyna?: string;
}

const KOLEJNOSC_ROL: RolaWTurnieju[] = ['organizujesz', 'wspolorganizujesz', 'prowadzisz', 'grasz', 'obserwujesz'];

/**
 * Turnieje zalogowanego z rolą (2026-11-22, prośba właściciela: turniej,
 * w którego drużynie gram, ma być „na koncie”). Cztery źródła: organizator,
 * współorganizator (`turniej_osoby`, 178), zawodnik (`turniej_zawodnicy`)
 * i obserwujący (`turniej_obserwujacy`, 184). Bez migracji 184 obserwowane
 * po prostu nie dochodzą, reszta działa.
 */
export async function getMojeTurniejeZRola(userId: string): Promise<MojTurniej[]> {
  const [organizowane, wspol, grane, obserwowane] = await Promise.all([
    supabase.from('turnieje').select('id').eq('organizator_id', userId),
    supabase.from('turniej_osoby').select('turniej_id, moze_edytowac').eq('user_id', userId),
    supabase.from('turniej_zawodnicy').select('turniej_id, druzyna:turniej_druzyny(nazwa)').eq('user_id', userId),
    supabase.from('turniej_obserwujacy').select('turniej_id').eq('user_id', userId),
  ]);
  if (organizowane.error) throw new Error(organizowane.error.message);
  if (grane.error) throw new Error(grane.error.message);

  const rola = new Map<string, RolaWTurnieju>();
  const dopisz = (ids: string[], r: RolaWTurnieju) => {
    for (const id of ids) {
      const byla = rola.get(id);
      if (!byla || KOLEJNOSC_ROL.indexOf(r) < KOLEJNOSC_ROL.indexOf(byla)) rola.set(id, r);
    }
  };
  dopisz((organizowane.data ?? []).map((r) => r.id as string), 'organizujesz');
  const osoby = wspol.error ? [] : (wspol.data ?? []);
  dopisz(osoby.filter((r) => r.moze_edytowac).map((r) => r.turniej_id as string), 'wspolorganizujesz');
  dopisz(osoby.filter((r) => !r.moze_edytowac).map((r) => r.turniej_id as string), 'prowadzisz');
  dopisz((grane.data ?? []).map((r) => r.turniej_id as string), 'grasz');
  const nazwaDruzyny = new Map<string, string>();
  for (const r of (grane.data ?? []) as { turniej_id: string; druzyna: { nazwa: string } | { nazwa: string }[] | null }[]) {
    const d = Array.isArray(r.druzyna) ? r.druzyna[0] : r.druzyna;
    if (d?.nazwa) nazwaDruzyny.set(r.turniej_id, d.nazwa);
  }
  dopisz(obserwowane.error ? [] : (obserwowane.data ?? []).map((r) => r.turniej_id as string), 'obserwujesz');
  if (rola.size === 0) return [];

  const { data, error } = await supabase.from('turnieje').select('*, turniej_druzyny(id, status)').in('id', Array.from(rola.keys()));
  if (error) throw new Error(error.message);
  return (await dolaczSezony((data ?? []).map(toTurniej)))
    .map((t) => ({ turniej: t, rola: rola.get(t.id)!, druzyna: nazwaDruzyny.get(t.id) }))
    .sort((a, b) => a.turniej.dataStartu.localeCompare(b.turniej.dataStartu));
}

export async function getMojeTurnieje(userId: string): Promise<Turniej[]> {
  return (await getMojeTurniejeZRola(userId)).map((m) => m.turniej);
}

/**
 * Turnieje do pokazania na „Moje mecze”: bez prób, odwołanych i zakończonych
 * dawniej niż 3 dni temu (podium zostaje chwilę, potem lista ma pokazywać to,
 * co przed nami). Czysta funkcja, żeby dało się ją testować.
 */
export function turniejeNaMojeMecze(lista: readonly MojTurniej[], dzisiaj: string): MojTurniej[] {
  const granica = new Date(`${dzisiaj}T00:00:00Z`);
  granica.setUTCDate(granica.getUTCDate() - 3);
  const odKiedy = granica.toISOString().slice(0, 10);
  return lista.filter(({ turniej: t, rola }) =>
    // Próbę widzi tylko ten, kto dołączył do jej drużyny (testowanie linku
    // drużyny, 2026-11-25); organizatorowi zaśmiecałaby listę kopią.
    (!czyTurniejProbny(t) || rola === 'grasz') && t.status !== 'odwolany'
    // Szkic widzi tylko ten, kto go przygotowuje.
    && (t.status !== 'szkic' || rola === 'organizujesz' || rola === 'wspolorganizujesz')
    && (t.status !== 'zakonczony' || t.dataStartu >= odKiedy));
}

/**
 * Jeden turniej na „Mecze” (2026-12-05, uwaga właściciela: trzy karty
 * organizatora zajmowały cały ekran, a mecze lądowały pod zgięciem). Najbliższy
 * od dziś w przód (dzisiejszy, czyli trwający, wygrywa); gdy wszystkie już
 * były, najświeższy z zakończonych. Reszta jest pod „Więcej turniejów”.
 * Lista przychodzi posortowana rosnąco po `dataStartu`.
 */
export function turniejNaMojeMecze(lista: readonly MojTurniej[], dzisiaj: string): MojTurniej | null {
  if (lista.length === 0) return null;
  return lista.find((m) => m.turniej.dataStartu >= dzisiaj) ?? lista[lista.length - 1];
}

/** Czy zalogowany obserwuje turniej (184). Bez migracji: false. */
export async function czyObserwujeTurniej(turniejId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('turniej_obserwujacy')
    .select('turniej_id').eq('turniej_id', turniejId).eq('user_id', userId).maybeSingle();
  return !error && !!data;
}

export async function obserwujTurniej(turniejId: string, userId: string, obserwuj: boolean): Promise<void> {
  const { error } = obserwuj
    ? await supabase.from('turniej_obserwujacy').upsert({ turniej_id: turniejId, user_id: userId }, { onConflict: 'turniej_id,user_id', ignoreDuplicates: true })
    : await supabase.from('turniej_obserwujacy').delete().eq('turniej_id', turniejId).eq('user_id', userId);
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') throw new Error('Obserwowanie jeszcze nie działa na tej bazie (brak migracji 184).');
    throw new Error(error.message);
  }
}

// ---------------------------------------------------------------------------
// Uprawnienia osób
// ---------------------------------------------------------------------------

/**
 * Osoby z uprawnieniami razem z nazwą i awatarem — dla panelu turnieju.
 *
 * Dwa zapytania, nie jeden `select` z zagnieżdżeniem: `turniej_osoby.user_id`
 * ma klucz obcy do `auth.users`, nie do `profiles` (migracja `145`), więc
 * PostgREST nie ma jak wbudować tego joinem i odpowiada `PGRST200`
 * („Could not find a relationship between 'turniej_osoby' and 'profiles'").
 * Ten sam wzorzec co `getEventInvitesWithNames()` w `lib/playerInvites.ts`.
 * `profiles` jest publicznie czytelne (migracja `005`), więc drugie zapytanie
 * nie wymaga dodatkowych uprawnień.
 */
/**
 * Współorganizator po e-mailu (migracja 178): pełne prawa do prowadzenia
 * turnieju. Konto musi już istnieć; inaczej baza mówi, co zrobić.
 */
export async function dodajWspolorganizatora(turniejId: string, email: string): Promise<string> {
  const { data, error } = await supabase.rpc('dodaj_wspolorganizatora', { p_turniej: turniejId, p_email: email.trim() });
  if (error) {
    if (error.code === 'PGRST202') throw new Error('Ta funkcja jeszcze nie działa na tej bazie (brak migracji 178).');
    throw new Error(error.message);
  }
  const wiersz = Array.isArray(data) ? data[0] : data;
  return (wiersz?.nazwa as string | undefined) ?? 'Współorganizator';
}

/**
 * Przekazanie organizacji współorganizatorowi (migracja 183). Dotychczasowy
 * organizator zostaje współorganizatorem, więc nie traci dostępu.
 */
export async function przekazOrganizacje(turniejId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('przekaz_organizacje_turnieju', { p_turniej: turniejId, p_user: userId });
  if (error) {
    if (error.code === 'PGRST202') throw new Error('Ta funkcja jeszcze nie działa na tej bazie (brak migracji 183).');
    throw new Error(error.message);
  }
}

/** Rola osoby dodanej do turnieju (185). */
export type RolaOsobyTurnieju = 'wspolorganizator' | 'prowadzacy';

/**
 * Dodanie osoby po e-mailu z rolą (185): współorganizator dostaje pełne prawa,
 * prowadzący mecze tylko start, zegar, gole i wynik. Bez migracji 185
 * współorganizator idzie starą drogą (178), a prowadzący dostaje komunikat.
 */
export async function dodajOsobeTurnieju(turniejId: string, email: string, rola: RolaOsobyTurnieju): Promise<string> {
  const { data, error } = await supabase.rpc('dodaj_osobe_turnieju', { p_turniej: turniejId, p_email: email.trim(), p_rola: rola });
  if (error) {
    if (error.code === 'PGRST202') {
      if (rola === 'wspolorganizator') return dodajWspolorganizatora(turniejId, email);
      throw new Error('Rola „Tylko wyniki” jeszcze nie działa na tej bazie (brak migracji 185).');
    }
    throw new Error(error.message);
  }
  const wiersz = Array.isArray(data) ? data[0] : data;
  return (wiersz?.nazwa as string | undefined) ?? 'Bez nazwy';
}

// ---------------------------------------------------------------------------
// Zaproszenie linkiem (189): dla kogoś bez konta w Bojo, bez wysyłania maili
// ---------------------------------------------------------------------------

export interface ZaproszenieOsoby {
  turniejId: string;
  turniejNazwa: string;
  rola: RolaOsobyTurnieju;
  zapraszajacy: string;
}

const BRAK_189 = 'Zaproszenia linkiem jeszcze nie działają na tej bazie (brak migracji 189).';

/** Jednorazowy kod zaproszenia z rolą; link to `/o/<kod>`. */
export async function utworzZaproszenieOsoby(turniejId: string, rola: RolaOsobyTurnieju): Promise<string> {
  const { data, error } = await supabase.rpc('utworz_zaproszenie_osoby', { p_turniej: turniejId, p_rola: rola });
  if (error) throw new Error(error.code === 'PGRST202' ? BRAK_189 : error.message);
  return data as string;
}

/** Zaproszenie wysłane MAILEM przez Bojo (192): kod jak w 189 + mail z przyciskiem „Dołącz”. */
export async function zaprosOsobeMailem(turniejId: string, rola: RolaOsobyTurnieju, email: string): Promise<string> {
  const { data, error } = await supabase.rpc('zapros_osobe_mailem', { p_turniej: turniejId, p_rola: rola, p_email: email });
  if (error) {
    throw new Error(error.code === 'PGRST202' ? 'Zaproszenia mailem jeszcze nie działają na tej bazie (brak migracji 192).' : error.message);
  }
  return data as string;
}

/** Co jest za linkiem; null, gdy kod nie działa (użyty albo nieznany). */
export async function getZaproszenieOsoby(kod: string): Promise<ZaproszenieOsoby | null> {
  const { data, error } = await supabase.rpc('zaproszenie_osoby_info', { p_kod: kod });
  if (error) throw new Error(error.code === 'PGRST202' ? BRAK_189 : error.message);
  const w = (Array.isArray(data) ? data[0] : data) as
    { turniej_id: string; turniej_nazwa: string; rola: RolaOsobyTurnieju; zapraszajacy: string } | undefined;
  return w ? { turniejId: w.turniej_id, turniejNazwa: w.turniej_nazwa, rola: w.rola, zapraszajacy: w.zapraszajacy } : null;
}

/** Przyjęcie zaproszenia; zwraca id turnieju. */
export async function przyjmijZaproszenieOsoby(kod: string): Promise<string> {
  const { data, error } = await supabase.rpc('przyjmij_zaproszenie_osoby', { p_kod: kod });
  if (error) throw new Error(error.code === 'PGRST202' ? BRAK_189 : error.message);
  return data as string;
}

/** Wiadomość do skopiowania (WhatsApp, SMS, mail z własnej skrzynki). Bez długiego myślnika. */
export function tekstZaproszeniaOsoby(opcje: {
  nazwaTurnieju: string; zapraszajacy: string; rola: RolaOsobyTurnieju; link: string;
}): string {
  const coRobi = opcje.rola === 'prowadzacy'
    ? 'wpisywania wyników (start meczu, gole, kartki i wynik)'
    : 'współorganizowania turnieju';
  return [
    `Cześć! ${opcje.zapraszajacy} zaprasza Cię do ${coRobi}: *${opcje.nazwaTurnieju}* w Bojo.`,
    '',
    'Otwórz link, zaloguj się albo załóż konto i przyjmij zaproszenie:',
    opcje.link,
    '',
    'Link działa raz, nie przesyłaj go dalej.',
  ].join('\n');
}

/** Odebranie praw współorganizatorowi (polityka z 145: tylko organizator). */
export async function usunOsobeTurnieju(turniejId: string, userId: string): Promise<void> {
  const { error } = await supabase.from('turniej_osoby').delete().eq('turniej_id', turniejId).eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function getOsobyTurnieju(turniejId: string): Promise<TurniejOsoba[]> {
  const { data, error } = await supabase
    .from('turniej_osoby')
    .select('*')
    .eq('turniej_id', turniejId);
  if (error) throw new Error(error.message);
  const wiersze = data ?? [];
  if (wiersze.length === 0) return zapamietaj(K.osoby(turniejId), []);

  const { data: profile, error: bladProfili } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url')
    .in('id', wiersze.map((r) => r.user_id as string));
  if (bladProfili) throw new Error(bladProfili.message);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wgId = new Map((profile ?? []).map((p: any) => [p.id as string, p]));

  return zapamietaj(K.osoby(turniejId), wiersze.map((r) => toOsoba(r, wgId.get(r.user_id as string))));
}

export async function getMojaOsobe(turniejId: string, userId: string): Promise<TurniejOsoba | null> {
  const { data, error } = await supabase
    .from('turniej_osoby')
    .select('*')
    .eq('turniej_id', turniejId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return zapamietaj(K.mojaOsoba(turniejId, userId), data ? toOsoba(data) : null);
}

export async function setUprawnieniaOsoby(
  turniejId: string,
  userId: string,
  u: Partial<Pick<TurniejOsoba, 'mozeEdytowac' | 'mozeProwadzic' | 'mozeZarzadzacDruzynami'>>,
): Promise<void> {
  const zmiany: Record<string, unknown> = {};
  if (u.mozeEdytowac !== undefined) zmiany.moze_edytowac = u.mozeEdytowac;
  if (u.mozeProwadzic !== undefined) zmiany.moze_prowadzic = u.mozeProwadzic;
  if (u.mozeZarzadzacDruzynami !== undefined) zmiany.moze_zarzadzac_druzynami = u.mozeZarzadzacDruzynami;

  const { error } = await supabase
    .from('turniej_osoby')
    .upsert({ turniej_id: turniejId, user_id: userId, ...zmiany }, { onConflict: 'turniej_id,user_id' });
  if (error) throw new Error(error.message);
}

export async function usunOsobeZTurnieju(turniejId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('turniej_osoby')
    .delete()
    .eq('turniej_id', turniejId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Ogłoszenia — publiczne, pisze wyłącznie zarządzający turniejem (migracja `150`)
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toOgloszenie(row: any): TurniejOgloszenie {
  return {
    id: row.id,
    turniejId: row.turniej_id,
    autorId: row.autor_id,
    tresc: row.tresc,
    createdAt: row.created_at,
  };
}

export async function getOgloszenia(turniejId: string): Promise<TurniejOgloszenie[]> {
  const { data, error } = await supabase
    .from('turniej_ogloszenia')
    .select('*')
    .eq('turniej_id', turniejId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return zapamietaj(K.ogloszenia(turniejId), (data ?? []).map(toOgloszenie));
}

export async function dodajOgloszenie(turniejId: string, autorId: string, tresc: string): Promise<string> {
  const bezpieczneTresc = sanitizeDescription(tresc).trim();
  if (!bezpieczneTresc) throw new Error('Treść ogłoszenia nie może być pusta.');
  const { data, error } = await supabase
    .from('turniej_ogloszenia')
    .insert({ turniej_id: turniejId, autor_id: autorId, tresc: bezpieczneTresc })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function usunOgloszenie(id: string): Promise<void> {
  const { error } = await supabase.from('turniej_ogloszenia').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// BLIK organizatora — osobna tabela, ten sam powód co `event_blik` (migracja
// `120`): RLS jest wierszowe, a `turnieje` czyta każdy (migracja `150`).
// ---------------------------------------------------------------------------

export async function getBlikTurnieju(turniejId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('turniej_blik')
    .select('blik_telefon')
    .eq('turniej_id', turniejId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return zapamietaj(K.blik(turniejId), (data?.blik_telefon as string | undefined) ?? null);
}

/** Organizator ustawia/zmienia numer. RLS (migracja `150`) przepuszcza
 *  wyłącznie zarządzającego turniejem. */
export async function ustawBlikTurnieju(turniejId: string, telefon: string): Promise<void> {
  const bezpiecznyTelefon = telefon.trim();
  if (!bezpiecznyTelefon) throw new Error('Podaj numer telefonu.');
  const { error } = await supabase
    .from('turniej_blik')
    .upsert({ turniej_id: turniejId, blik_telefon: bezpiecznyTelefon }, { onConflict: 'turniej_id' });
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Statystyki turniejowe gracza — sekcja „Turnieje" na /gracz/[id]
// ---------------------------------------------------------------------------

export interface StatystykiTurniejoweGracza {
  turniejow: number;
  meczow: number;
  goli: number;
  asyst: number;
  mvp: number;
}

export interface TurniejGracza {
  turniejId: string;
  nazwa: string;
  sport: string;
  dataStartu: string;
  druzyna: string;
  wygrany: boolean;
  meczow: number;
  goli: number;
}

/**
 * Liczby do sekcji „Turnieje" na profilu (migracja `156`).
 *
 * ŚWIADOMIE OSOBNO od `get_player_stats()`: tamta liczy mecze, a jej
 * `matchesPlayed`/`noShows` sterują odznaką rzetelnego gracza i paskiem
 * frekwencji. Dopisanie tam turniejów zmieniłoby po cichu znaczenie liczb,
 * które ludzie już widzieli.
 *
 * Funkcja w bazie jest `SECURITY INVOKER`, więc ściana logowania modułu
 * egzekwuje się sama — niezalogowany dostanie zera, nie błąd.
 */
export async function getStatystykiTurniejoweGracza(userId: string): Promise<StatystykiTurniejoweGracza | null> {
  const { data, error } = await supabase.rpc('get_player_turniej_stats', { p_user_id: userId });
  if (error) throw new Error(error.message);
  const wiersz = Array.isArray(data) ? data[0] : data;
  if (!wiersz) return null;
  return {
    turniejow: wiersz.turniejow ?? 0,
    meczow: wiersz.meczow ?? 0,
    goli: wiersz.goli ?? 0,
    asyst: wiersz.asyst ?? 0,
    mvp: wiersz.mvp ?? 0,
  };
}

/** Ostatnie turnieje gracza — nazwa, drużyna i czy wygrała finał (`156`). */
export async function getTurniejeGracza(userId: string, limit = 3): Promise<TurniejGracza[]> {
  const { data, error } = await supabase.rpc('get_player_turnieje', { p_user_id: userId, p_limit: limit });
  if (error) throw new Error(error.message);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((r) => ({
    turniejId: r.turniej_id,
    nazwa: r.nazwa,
    sport: r.sport,
    dataStartu: r.data_startu,
    druzyna: r.druzyna,
    wygrany: !!r.wygrany,
    meczow: r.meczow ?? 0,
    goli: r.goli ?? 0,
  }));
}

/** Opis turnieju próbnego zaczyna się od tego markera (migracja 173,
 *  `supabase/zadania/kopia-turnieju-do-testow.sql`, `wyczysc-testowe.sql`). */
export const MARKER_PROBY = '[TURNIEJ-TEST]';

/** Turniej próbny: kopia do przećwiczenia dnia turnieju, bez skutków. */
export function czyTurniejProbny(t: Pick<Turniej, 'opis'> | null | undefined): boolean {
  return !!t?.opis?.startsWith(MARKER_PROBY);
}

/**
 * „Przetestuj" obok „Rozpocznij turniej" (2026-11-08) — RPC
 * `utworz_probe_turnieju` (173). Kopia z tym samym terminarzem, od razu
 * w stanie „trwa", składy bez kont, więc nikt nie dostaje powiadomień.
 * Zwraca id kopii; poprzednia próba tego turnieju znika.
 */
export async function utworzProbeTurnieju(turniejId: string): Promise<string> {
  const { data, error } = await supabase.rpc('utworz_probe_turnieju', { p_turniej: turniejId });
  if (error) throw new Error(error.message);
  return data as string;
}
