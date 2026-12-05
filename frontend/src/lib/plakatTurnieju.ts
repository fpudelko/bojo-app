// Plakat turnieju do wydruku (A4/A3): kod QR do strony turnieju, hasło
// i zachęta do śledzenia wyników na żywo. Wisi na drzwiach hali, przy
// bufecie, na tablicy ogłoszeń klubu. Kibic skanuje telefonem i ma wyniki,
// tabele i strzelców bez pytania „jak stoi?” przy linii boiska. Turniej bez
// wyników dostaje wariant o terminarzu (`PLAKAT_BEZ_WYNIKOW`).
//
// Treść i formaty jako czyste funkcje, żeby test sprawdził je bez renderowania
// (m.in. zakaz długiego myślnika w treści widocznej dla użytkownika).
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import type { Turniej } from '@/types';
import { rodzajWyniku } from '@/lib/turniejEtykiety';

export type FormatPlakatu = 'A4' | 'A3';

/** Wymiary w milimetrach. Proporcje obu są takie same (1 : √2), więc układ
 *  plakatu jest jeden, a format zmienia wyłącznie rozmiar strony w `@page`. */
export const FORMATY_PLAKATU: Record<FormatPlakatu, { szerMm: number; wysMm: number }> = {
  A4: { szerMm: 210, wysMm: 297 },
  A3: { szerMm: 297, wysMm: 420 },
};

export function czyFormatPlakatu(x: string | null | undefined): x is FormatPlakatu {
  return x === 'A4' || x === 'A3';
}

/** Adres plakatu. Format w adresie, żeby link „wydrukuj A3” dało się wysłać
 *  komuś z drukarką. */
export function adresPlakatu(adresTurnieju: string, formatPlakatu: FormatPlakatu = 'A4'): string {
  return `/turnieje/${adresTurnieju}/plakat${formatPlakatu === 'A4' ? '' : `?format=${formatPlakatu}`}`;
}

export const PLAKAT = {
  naglowek: 'Wyniki na żywo',
  haslo: 'Każdy gol od razu w Twoim telefonie',
  skanuj: 'Zeskanuj kod aparatem telefonu',
  co: ['Wyniki meczów na żywo', 'Tabele grup i drabinka', 'Klasyfikacja strzelców'],
  bezKonta: 'Bez instalowania aplikacji. Otwierasz i kibicujesz.',
  stopka: 'Turniej prowadzony w Bojo',
};

/** Turniej bez wyników (201, np. dzieci w Luboniu): plakat nie obiecuje
 *  wyników, goli ani tabel, których strona turnieju nie pokaże. Zostaje to,
 *  po co rodzic skanuje kod: kiedy i gdzie gra jego drużyna. */
export const PLAKAT_BEZ_WYNIKOW: typeof PLAKAT = {
  naglowek: 'Terminarz na żywo',
  haslo: 'Kto, kiedy i na którym boisku',
  skanuj: PLAKAT.skanuj,
  co: ['Godziny wszystkich meczów', 'Boisko i kolejność gry', 'Mecze Twojej drużyny'],
  bezKonta: 'Bez instalowania aplikacji. Otwierasz i wiesz, kiedy grasz.',
  stopka: PLAKAT.stopka,
};

/** Siatkówka i plażówka (2026-12-05, III Mikołajkowy Turniej Siatkówki MIX):
 *  nie ma goli ani strzelców, wynik rośnie punkt po punkcie w setach. Trzeci
 *  kafelek obiecuje terminarz, bo klasyfikacji zawodników siatkówka nie ma. */
export const PLAKAT_SIATKOWKA: typeof PLAKAT = {
  ...PLAKAT,
  haslo: 'Każdy punkt od razu w Twoim telefonie',
  co: ['Wyniki meczów i setów na żywo', 'Tabele grup i drabinka', 'Terminarz wszystkich meczów'],
};

/** Koszykówka: punkty, a klasyfikacja zbiera punkty, nie gole. */
export const PLAKAT_KOSZYKOWKA: typeof PLAKAT = {
  ...PLAKAT,
  haslo: 'Każdy punkt od razu w Twoim telefonie',
  co: ['Wyniki meczów na żywo', 'Tabele grup i drabinka', 'Klasyfikacja punktujących'],
};

export function trescPlakatu(t: Pick<Turniej, 'bezWynikow'> & { sport?: string | null }): typeof PLAKAT {
  if (t.bezWynikow) return PLAKAT_BEZ_WYNIKOW;
  switch (rodzajWyniku(t.sport)) {
    case 'sety': return PLAKAT_SIATKOWKA;
    case 'punkty': return PLAKAT_KOSZYKOWKA;
    default: return PLAKAT;
  }
}

/** „środa, 6 stycznia 2027, godz. 9:00”. Surowa data, gdy format zawiedzie. */
export function terminNaPlakacie(t: Pick<Turniej, 'dataStartu' | 'godzinaStartu'>): string {
  let dzien = t.dataStartu;
  try {
    dzien = format(parseISO(t.dataStartu), 'EEEE, d MMMM yyyy', { locale: pl });
  } catch {
    // zostaw surową datę
  }
  const godz = (t.godzinaStartu ?? '').slice(0, 5).replace(/^0(\d)/, '$1');
  return godz ? `${dzien}, godz. ${godz}` : dzien;
}

/** Miejsce: nazwa obiektu, a miasto tylko wtedy, gdy nazwa go jeszcze nie
 *  zawiera („Hala sportowa w Bezledach” + „Bezledy” daje powtórzenie). */
export function miejsceNaPlakacie(t: Pick<Turniej, 'miejsceNazwa' | 'miasto'>): string {
  const nazwa = t.miejsceNazwa?.trim() ?? '';
  const miasto = t.miasto?.trim() ?? '';
  if (!nazwa) return miasto;
  if (!miasto) return nazwa;
  const rdzen = miasto.toLowerCase().slice(0, Math.max(4, miasto.length - 3));
  return nazwa.toLowerCase().includes(rdzen) ? nazwa : `${nazwa}, ${miasto}`;
}

/** Adres do podpisu pod kodem: bez `https://` i bez `www.`. */
export function linkDoPodpisu(link: string): string {
  return link.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
}
