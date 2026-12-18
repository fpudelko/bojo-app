import { foldText, foldedIncludes } from './searchText';
// Filtrowanie, grupowanie i sortowanie listy publicznych meczów (/wydarzenia).
//
// Wydzielone z komponentu tak samo jak lib/eventWizard.ts z kreatora: to jest
// logika, którą da się pomylić na kilka sposobów (strefy czasowe, granica
// tygodnia, mecze bez współrzędnych), a w useMemo nie da się jej przetestować.

import { isSameWeek } from 'date-fns';
import type { EventItem } from '@/types';

/**
 * „KIEDY" — CZTERY OPCJE W JEDNEJ LINII, nie suwak. 2026-09-14, zgłoszone
 * wprost („kiedy nie suwak, tylko dzisiaj, najbliższe 3 dni, ten tydzień, lub
 * własny termin, wtedy kalendarz do kiedy").
 *
 * Suwak miał pięć pozycji (Dzisiaj / Jutro / Ten tydzień / Ten miesiąc /
 * Wszystko) i kazał szukać wartości ruchem, zamiast pokazać wszystkie naraz.
 * Dawne „Jutro" było przy tym najwęższą możliwą odpowiedzią — wykluczało
 * DZISIAJ, czyli mecz za dwie godziny — a „Ten miesiąc" pod koniec miesiąca
 * znaczyło co innego niż na jego początku.
 *
 * BRAK WYBORU ZNACZY „WSZYSTKIE TERMINY" — ta sama zasada co przy sportach
 * (`multiLabel`), więc stan domyślny niczego nie ucina. Własny termin niesie
 * datę w samej wartości (`do:2026-09-30`), żeby filtr dalej był JEDNYM
 * stringiem: wchodzi do adresu, porównuje się przez `===` i nie wymaga
 * drugiego pola, które mogłoby się z nim rozjechać.
 */
export type DateFilter = 'wszystkie' | 'dzisiaj' | 'trzy-dni' | 'tydzien' | `do:${string}`;

/** Cztery przyciski w rzędzie. Podpisy krótkie, bo mają się zmieścić w jednej
 *  linii na najwęższym telefonie — pełne znaczenie mówi podpis pod rzędem
 *  (`etykietaKiedy`), tak samo jak przy ikonach sportów. */
export const KIEDY_OPCJE: { value: Exclude<DateFilter, 'wszystkie' | `do:${string}`> | 'wlasny'; label: string }[] = [
  { value: 'dzisiaj',  label: 'Dzisiaj' },
  { value: 'trzy-dni', label: '3 dni' },
  { value: 'tydzien',  label: 'Tydzień' },
  { value: 'wlasny',   label: 'Termin' },
];

/** `do:YYYY-MM-DD` → `YYYY-MM-DD`; cokolwiek innego → `null`. */
export function dataZKiedy(filter: DateFilter): string | null {
  return filter.startsWith('do:') ? filter.slice(3) : null;
}

/** Pełnym zdaniem, do podpisu pod rzędem przycisków. */
export function etykietaKiedy(filter: DateFilter): string {
  const data = dataZKiedy(filter);
  if (data) {
    const [r, m, d] = data.split('-');
    return `Do ${Number(d)}.${m}.${r}`;
  }
  switch (filter) {
    case 'dzisiaj':  return 'Tylko dzisiaj';
    case 'trzy-dni': return 'Najbliższe 3 dni';
    case 'tydzien':  return 'Ten tydzień';
    default:         return 'Wszystkie terminy';
  }
}
export type SortBy = 'termin' | 'odleglosc' | 'miejsca';
export type DayGroup = 'dzisiaj' | 'jutro' | 'tydzien' | 'pozniej';

export const DAY_GROUP_ORDER: DayGroup[] = ['dzisiaj', 'jutro', 'tydzien', 'pozniej'];

export const DAY_GROUP_LABEL: Record<DayGroup, string> = {
  dzisiaj: 'Dzisiaj',
  jutro: 'Jutro',
  tydzien: 'W tym tygodniu',
  pozniej: 'Później',
};

/** Nagłówek sekcji listy meczów. „Później” ma sens tylko pod czymś WCZEŚNIEJ:
 *  gdy najbliższy mecz jest za dwa tygodnie, lista zaczynała się od samego
 *  „Później” i nie było wiadomo, od czego (przegląd 2026-12-18). Pierwsza
 *  sekcja nazywa się wtedy „Nadchodzące”. */
export function etykietaGrupyDnia(group: DayGroup, pierwsza: boolean): string {
  if (group === 'pozniej' && pierwsza) return 'Nadchodzące';
  if (group === 'dzisiaj') return 'Dziś';
  return DAY_GROUP_LABEL[group];
}

/** Data meczu jako lokalna północ. Bez tego `new Date('2026-08-07')` jest
 *  parsowane jako UTC i w naszej strefie wypada dzień wcześniej. */
export function eventDay(dateStr: string): Date | null {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return null;
    const dt = new Date(y, m - 1, d);
    return Number.isNaN(dt.getTime()) ? null : dt;
  } catch { return null; }
}

/** Ile dni dzieli datę od dzisiaj. Ujemne = przeszłość. */
export function daysFromToday(dt: Date, now = new Date()): number {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  return Math.round((dt.getTime() - today.getTime()) / 86_400_000);
}

export function matchesDateFilter(dateStr: string, filter: DateFilter, now = new Date()): boolean {
  if (filter === 'wszystkie') return true;
  const dt = eventDay(dateStr);
  if (!dt) return false;
  const diff = daysFromToday(dt, now);
  // Przeszłość odpada zawsze — każda z opcji patrzy do przodu.
  if (diff < 0) return false;

  const data = dataZKiedy(filter);
  if (data) {
    const granica = eventDay(data);
    // Niepoprawna data w adresie nie ma prawa wyciąć całej listy: wtedy filtr
    // zachowuje się jak „wszystkie terminy", a nie jak „nic nie pasuje".
    return granica ? dt.getTime() <= granica.getTime() : true;
  }

  switch (filter) {
    // „Najbliższe 3 dni" liczy DZISIAJ jako pierwszy z nich — człowiek, który
    // mówi „w ciągu trzech dni", ma na myśli dziś, jutro i pojutrze, a nie
    // trzy dni zaczynające się od jutra.
    case 'dzisiaj':  return diff === 0;
    case 'trzy-dni': return diff <= 2;
    case 'tydzien':  return isSameWeek(dt, now, { weekStartsOn: 1 });
    default: return true;
  }
}

/** `isSameWeek(dt, now, …)`, nie `isThisWeek(dt, …)`.
 *
 *  `isThisWeek` porównuje z PRAWDZIWĄ dzisiejszą datą i ignoruje `now`, które
 *  te funkcje przyjmują właśnie po to, żeby dało się je wywołać dla dowolnego
 *  punktu w czasie. W produkcji różnicy nie widać (tam `now` to i tak dziś),
 *  ale test na ustalonej środzie 2026-08-05 zaczął padać sam z siebie, gdy ta
 *  środa minęła — i taki sam rozjazd wyszedłby wszędzie, gdzie chcielibyśmy
 *  filtrować względem innej daty niż bieżąca. */
export function dayGroup(dateStr: string, now = new Date()): DayGroup {
  const dt = eventDay(dateStr);
  if (!dt) return 'pozniej';
  const diff = daysFromToday(dt, now);
  if (diff === 0) return 'dzisiaj';
  if (diff === 1) return 'jutro';
  if (isSameWeek(dt, now, { weekStartsOn: 1 })) return 'tydzien';
  return 'pozniej';
}

/** Klucz sortowania po realnym starcie meczu.
 *
 *  `getPublicEvents()` sortuje wyłącznie kolumną `event_date`, bez godziny —
 *  mecze tego samego dnia wracały więc w kolejności, jaką akurat dała baza:
 *  ten o 21:00 potrafił stanąć przed tym o 8:00. */
export function startKey(e: Pick<EventItem, 'date' | 'time'>): string {
  return `${e.date}T${(e.time || '23:59').slice(0, 5)}`;
}

export function freeSpots(e: Pick<EventItem, 'maxPlayers' | 'participantsCount'>): number {
  return (e.maxPlayers ?? 0) - (e.participantsCount ?? 0);
}

/**
 * Skład w formacie „8/14" — na pinezkę mapy i wszędzie, gdzie liczy się jedno
 * spojrzenie zamiast czytania.
 *
 * `null`, gdy nie znamy liczby zapisanych. To nie jest ostrożność na zapas:
 * `participantsCount` wypełniają WYŁĄCZNIE zapytania listowe (join do
 * `event_participants`), więc wywołanie na meczu z innego źródła narysowałoby
 * „undefined/14". Lepiej nie pokazać nic niż liczbę, której nie ma.
 *
 * `komplet` niesie stan, nie kolor — kolor bierze się z `lib/komplet.ts`,
 * żeby wszystkie miejsca w apce malowały komplet tak samo (niebiesko, patrz
 * decyzja właściciela w nagłówku tamtego pliku).
 */
export function etykietaSkladu(
  e: Pick<EventItem, 'maxPlayers' | 'participantsCount'> & { zapisyZamkniete?: boolean },
): { tekst: string; komplet: boolean; zamkniete: boolean } | null {
  if (e.participantsCount == null || e.maxPlayers == null) return null;
  return {
    tekst: `${e.participantsCount}/${e.maxPlayers}`,
    komplet: e.participantsCount >= e.maxPlayers,
    // Pinezka jest jedynym miejscem, gdzie mecz widać BEZ karty, więc i tu
    // musi być widać, że zapisy są zamknięte (migracja `141`). Napisu nie
    // dokładamy — pinezka ma na niego jakieś 90 pikseli; niesie to kolor
    // pigułki, tak samo jak przy komplecie.
    zamkniete: e.zapisyZamkniete === true,
  };
}

export interface EventRow {
  event: EventItem;
  /** Kilometry od użytkownika; undefined, gdy mecz nie ma współrzędnych. */
  distance?: number;
}

/**
 * Porządkuje listę. Mecz bez współrzędnych przy sortowaniu po odległości
 * ląduje na końcu — ale nie wypada z wyników, bo brak pinezki nie znaczy,
 * że mecz jest daleko.
 */
export function sortEvents(rows: EventRow[], sortBy: SortBy): EventRow[] {
  const out = [...rows];
  if (sortBy === 'odleglosc') {
    out.sort((a, b) => {
      if (a.distance == null && b.distance == null) {
        return startKey(a.event) < startKey(b.event) ? -1 : 1;
      }
      if (a.distance == null) return 1;
      if (b.distance == null) return -1;
      return a.distance - b.distance;
    });
  } else if (sortBy === 'miejsca') {
    out.sort((a, b) => freeSpots(b.event) - freeSpots(a.event));
  } else {
    out.sort((a, b) => (startKey(a.event) < startKey(b.event) ? -1 : 1));
  }
  return out;
}

/** Zawęża do wierszy z policzoną odległością ≤ promień. Wiersz bez odległości
 *  (mecz bez współrzędnych albo brak znanej pozycji użytkownika) wypada —
 *  inaczej promień nic by nie znaczył. */
export function filterByRadius(rows: EventRow[], radiusKm: number | null): EventRow[] {
  if (radiusKm == null) return rows;
  return rows.filter((r) => r.distance != null && r.distance <= radiusKm);
}

/** Minimalna liczba wolnych miejsc; 0 = brak ograniczenia. */
export function filterByMinFreeSpots(rows: EventRow[], minSpots: number): EventRow[] {
  if (minSpots <= 0) return rows;
  return rows.filter((r) => freeSpots(r.event) >= minSpots);
}

/** 0 → allLabel; 1 → etykieta jedynej wybranej opcji; >1 → „N wybrane". */
/**
 * Podpis pod rzędem ikon sportów: „Wszystkie sporty" przy pustym wyborze,
 * inaczej nazwy wybranych po przecinku.
 *
 * WYMIENIA NAZWY, NIE LICZY ICH — zmiana z 2026-09-14. Funkcja zwracała
 * wcześniej „2 wybrane" powyżej jednego wyboru i nie miała ani jednego
 * wywołania w interfejsie (tylko test), więc nic się na tym nie opiera.
 * Podpis istnieje po to, żeby przeczytać, CO jest wybrane — a „2 wybrane"
 * odsyła z powrotem do liczenia podświetlonych ikon, czyli do pytania,
 * na które miał odpowiedzieć. Sportów jest cztery, więc pełna lista mieści
 * się w jednej, najwyżej dwóch linijkach.
 *
 * Kolejność bierze się z `options`, nie z kolejności klikania: ten sam wybór
 * ma dawać ten sam napis niezależnie od tego, co ktoś dotknął pierwsze.
 */
export function multiLabel<T extends string>(
  selected: T[],
  allLabel: string,
  options: { value: T; label: string }[],
): string {
  if (selected.length === 0) return allLabel;
  const nazwy = options.filter((o) => selected.includes(o.value)).map((o) => o.label);
  return nazwy.length > 0 ? nazwy.join(', ') : allLabel;
}

export function toggleInArray<T>(arr: T[], value: T): T[] {
  return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
}

/** Dzieli listę na sekcje dzienne, zachowując kolejność od dziś w przyszłość. */
export function groupByDay(rows: EventRow[], now = new Date()): { group: DayGroup; rows: EventRow[] }[] {
  const map = new Map<DayGroup, EventRow[]>();
  for (const row of rows) {
    const g = dayGroup(row.event.date, now);
    map.set(g, [...(map.get(g) ?? []), row]);
  }
  return DAY_GROUP_ORDER.filter((g) => map.has(g)).map((g) => ({ group: g, rows: map.get(g)! }));
}

/** Który mecz pokazać po swipe w panelu szczegółów na mapie — ta sama
 *  kolejność co pinezki (`rows`), zawija się na końcach listy. `null`, gdy
 *  bieżący mecz już nie jest w zbiorze (np. filtr go wyrzucił). */
export function swipeEventId(rows: EventRow[], currentId: string, direction: 1 | -1): string | null {
  if (rows.length === 0) return null;
  const idx = rows.findIndex((r) => r.event.id === currentId);
  if (idx === -1) return null;
  const next = (idx + direction + rows.length) % rows.length;
  return rows[next].event.id;
}

/**
 * Zawężenia trybu gier na `/mapa`, które NIE zależą od punktu odniesienia:
 * sport, „tylko z wolnymi miejscami", „tylko za darmo" i fraza szukania.
 *
 * Wyniesione z `VenueExplorer` po błędzie zgłoszonym wprost: podgląd
 * „Pokaż N meczy" w arkuszu filtrów liczył po wartościach ZASTOSOWANYCH,
 * a nie po szkicu, więc klikanie sportu nie ruszało licznika ani o jeden
 * mecz. Poprawka polega na wywołaniu tej samej funkcji dwa razy — raz dla
 * wyniku, raz dla podglądu — a funkcja w komponencie nie dałaby się
 * przetestować bez renderowania mapy z Leafletem.
 *
 * `piłka nożna` łapie też `futsal` — w interfejsie to odmiana tego samego
 * sportu, tak samo jak w filtrach na `/wydarzenia`.
 */
export function filtrujGryMapy(events: EventItem[], zawezenia: {
  sporty: string[];
  tylkoWolne: boolean;
  tylkoZaDarmo: boolean;
  szukaj: string;
}): EventItem[] {
  let list = events;
  if (zawezenia.sporty.length > 0) {
    const chciane = zawezenia.sporty.includes('piłka nożna')
      ? [...zawezenia.sporty, 'futsal']
      : zawezenia.sporty;
    list = list.filter((e) => chciane.includes(e.sport));
  }
  if (zawezenia.tylkoWolne) {
    list = list.filter((e) => (e.participantsCount ?? 0) < (e.maxPlayers ?? 0));
  }
  if (zawezenia.tylkoZaDarmo) {
    list = list.filter((e) => (e.costGrosze ?? 0) <= 0);
  }
  // Name, town, street (2026-12-05, placeholder "Nazwa, miasto, adres…"):
  // the list query brings `fields.city`/`address`, so a town or street
  // finds the match too. Folded, so "poznan" finds "Poznań".
  const q = foldText(zawezenia.szukaj.trim());
  if (q) {
    list = list.filter((e) =>
      [e.title, e.fieldName, e.district, e.fieldCity, e.fieldAddress, e.customLocationName, e.customAddress]
        .some((pole) => foldedIncludes(pole, q)));
  }
  return list;
}
