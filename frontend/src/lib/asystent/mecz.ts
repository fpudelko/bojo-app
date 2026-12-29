// What the assistant may say about a match or a tournament, and the only door
// its answer goes through before it reaches the wizard. The model is an
// untrusted source: every field is checked here, and a field that does not
// make sense is dropped, so the wizard keeps its own default instead.
import { FOCUS_SPORTS } from '@/lib/sports';
import type { Kiedy, Poziom } from '@/lib/sparingi';
import type { PaymentMethod, TurniejFormat } from '@/types';

export type SportAsystenta = (typeof FOCUS_SPORTS)[number];

export interface MeczZRozmowy {
  sport?: SportAsystenta;
  /** `YYYY-MM-DD`, never in the past. */
  data?: string;
  /** `HH:MM` */
  godzina?: string;
  czasMin?: number;
  /** Words to look up in OUR venue catalogue. Never a chosen venue. */
  miejsce?: string;
  gracze?: number;
  cenaOdOsobyZl?: number;
  kosztObiektuZl?: number;
  metody?: PaymentMethod[];
  blik?: string;
  publiczny?: boolean;
  akceptacja?: boolean;
  organizatorGra?: boolean;
  tytul?: string;
  opis?: string;
}

/** Every field has its twin in the tournament form (`/turnieje/nowe`). Team
 *  names are not here: they are pasted in the panel, after the tournament exists. */
export interface TurniejZRozmowy {
  nazwa?: string;
  sport?: SportAsystenta;
  data?: string;
  godzina?: string;
  miejsce?: string;
  format?: TurniejFormat;
  maxDruzyn?: number;
  maxZawodnikow?: number;
  liczbaBoisk?: number;
  czasMeczuMin?: number;
  przerwaMin?: number;
  zapisyDo?: string;
  wpisoweZl?: number;
  publiczny?: boolean;
  akceptacja?: boolean;
  regulamin?: string;
  opis?: string;
}

/** A team looking for an opponent (`/sparingi/nowy`). Either a fixed date with
 *  a venue, or `doUstalenia`: then `miejsce` is a town and `kiedy` says when. */
export interface SparingZRozmowy {
  druzyna?: string;
  sport?: SportAsystenta;
  /** 7 = "7 na 7" */
  naStrone?: number;
  doUstalenia?: boolean;
  data?: string;
  godzina?: string;
  czasMin?: number;
  miejsce?: string;
  kosztOdDruzynyZl?: number;
  kosztObiektuZl?: number;
  kiedy?: Kiedy;
  promienKm?: number;
  poziom?: Poziom;
  publiczny?: boolean;
  opis?: string;
}

/** Screens the assistant may point at. A closed list, so a pasted text can
 *  never talk the model into showing somebody a foreign link. */
export const LINKI_ASYSTENTA = {
  nowy_mecz: { href: '/wydarzenia/nowe', etykieta: 'Zorganizuj mecz' },
  nowy_turniej: { href: '/turnieje/nowe', etykieta: 'Zorganizuj turniej' },
  nowy_sparing: { href: '/sparingi/nowy', etykieta: 'Szukaj rywala na sparing' },
  moje_mecze: { href: '/moje-gry', etykieta: 'Moje mecze' },
  szukaj_meczu: { href: '/wydarzenia', etykieta: 'Szukaj meczu' },
  turnieje: { href: '/turnieje', etykieta: 'Turnieje' },
  ekipy: { href: '/grupy', etykieta: 'Ekipy' },
  boiska: { href: '/mapa?gry=0', etykieta: 'Mapa boisk' },
  profil: { href: '/profil', etykieta: 'Twój profil' },
  pomoc: { href: '/faq', etykieta: 'Pytania i odpowiedzi' },
  kontakt: { href: '/zglos-blad', etykieta: 'Napisz do nas' },
} as const;
export type LinkAsystenta = keyof typeof LINKI_ASYSTENTA;

export interface OdpowiedzAsystenta {
  odpowiedz: string;
  przyciski: string[];
  link: LinkAsystenta | null;
  /** At most one of the three: a conversation prepares one thing at a time. */
  mecz: MeczZRozmowy | null;
  turniej: TurniejZRozmowy | null;
  sparing: SparingZRozmowy | null;
  /** Messages left today; absent when unknown. */
  zostalo?: number;
}

export interface WiadomoscAsystenta {
  rola: 'user' | 'assistant';
  tekst: string;
}

export const MAKS_ZNAKOW_WIADOMOSCI = 4000;
export const MAKS_WIADOMOSCI = 20;

const METODY: PaymentMethod[] = ['blik', 'gotowka', 'inne'];
const FORMATY: TurniejFormat[] = ['grupy_puchar', 'grupy_finalowa', 'puchar', 'liga'];
const KIEDY: Kiedy[] = ['weekendy', 'wieczory', 'obojetnie'];
const POZIOMY: Poziom[] = ['zabawa', 'regularnie', 'liga'];
const TAK_NIE = { type: 'string', enum: ['tak', 'nie', 'nieznane'] } as const;

/** Schema sent to the API. "Unknown" is an empty string, 0 or `nieznane`
 *  instead of null, because the API limits the number of union types. */
export const SCHEMAT_ODPOWIEDZI = {
  type: 'object',
  additionalProperties: false,
  required: ['odpowiedz', 'przyciski', 'link', 'mecz', 'turniej', 'sparing'],
  properties: {
    odpowiedz: { type: 'string' },
    przyciski: { type: 'array', items: { type: 'string' } },
    link: { type: 'string', enum: ['brak', ...Object.keys(LINKI_ASYSTENTA)] },
    mecz: {
      type: 'array',
      description: 'Pusta lista, gdy rozmowa nie dotyczy zakładania meczu. Inaczej dokładnie jeden mecz.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'sport', 'data', 'godzina', 'czasMin', 'miejsce', 'gracze', 'cenaOdOsobyZl', 'kosztObiektuZl',
          'metody', 'blik', 'publiczny', 'akceptacja', 'organizatorGra', 'tytul', 'opis',
        ],
        properties: {
          sport: { type: 'string', enum: ['nieznany', ...FOCUS_SPORTS] },
          data: { type: 'string', description: 'YYYY-MM-DD albo pusty tekst' },
          godzina: { type: 'string', description: 'HH:MM albo pusty tekst' },
          czasMin: { type: 'integer', description: 'Czas gry w minutach, 0 gdy nie podano' },
          miejsce: { type: 'string', description: 'Słowa do wyszukania boiska w mianowniku: nazwa, ulica, miasto' },
          gracze: { type: 'integer', description: 'Limit miejsc razem z organizatorem, 0 gdy nie podano' },
          cenaOdOsobyZl: { type: 'number' },
          kosztObiektuZl: { type: 'number', description: 'Koszt całego boiska' },
          metody: { type: 'array', items: { type: 'string', enum: METODY } },
          blik: { type: 'string', description: 'Numer telefonu do BLIKA' },
          publiczny: TAK_NIE,
          akceptacja: TAK_NIE,
          organizatorGra: TAK_NIE,
          tytul: { type: 'string' },
          opis: { type: 'string' },
        },
      },
    },
    turniej: {
      type: 'array',
      description: 'Pusta lista, gdy rozmowa nie dotyczy zakładania turnieju albo ligi. Inaczej dokładnie jeden turniej.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'nazwa', 'sport', 'data', 'godzina', 'miejsce', 'format', 'maxDruzyn', 'maxZawodnikow', 'liczbaBoisk',
          'czasMeczuMin', 'przerwaMin', 'zapisyDo', 'wpisoweZl', 'publiczny', 'akceptacja', 'regulamin', 'opis',
        ],
        properties: {
          nazwa: { type: 'string' },
          sport: { type: 'string', enum: ['nieznany', ...FOCUS_SPORTS] },
          data: { type: 'string', description: 'Dzień startu, YYYY-MM-DD albo pusty tekst' },
          godzina: { type: 'string', description: 'Pierwszy mecz, HH:MM albo pusty tekst' },
          miejsce: { type: 'string', description: 'Słowa do wyszukania boiska w mianowniku: nazwa, ulica, miasto' },
          format: { type: 'string', enum: ['nieznany', ...FORMATY] },
          maxDruzyn: { type: 'integer', description: 'Liczba drużyn, 0 gdy nie podano' },
          maxZawodnikow: { type: 'integer', description: 'Najwięcej zawodników w jednej drużynie razem z rezerwą, 0 gdy nie podano' },
          liczbaBoisk: { type: 'integer', description: 'Ile meczów gra się naraz, 0 gdy nie podano' },
          czasMeczuMin: { type: 'integer', description: 'Minuty, 0 gdy nie podano' },
          przerwaMin: { type: 'integer', description: 'Minuty między meczami, -1 gdy nie podano' },
          zapisyDo: { type: 'string', description: 'YYYY-MM-DD albo pusty tekst' },
          wpisoweZl: { type: 'number', description: 'Wpisowe za drużynę, 0 gdy nie podano' },
          publiczny: TAK_NIE,
          akceptacja: TAK_NIE,
          regulamin: { type: 'string' },
          opis: { type: 'string' },
        },
      },
    },
    sparing: {
      type: 'array',
      description: 'Pusta lista, gdy rozmowa nie dotyczy szukania rywala dla drużyny. Inaczej dokładnie jeden sparing.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'druzyna', 'sport', 'naStrone', 'doUstalenia', 'data', 'godzina', 'czasMin', 'miejsce', 'kosztOdDruzynyZl',
          'kosztObiektuZl', 'kiedy', 'promienKm', 'poziom', 'publiczny', 'opis',
        ],
        properties: {
          druzyna: { type: 'string', description: 'Nazwa drużyny użytkownika' },
          sport: { type: 'string', enum: ['nieznany', ...FOCUS_SPORTS] },
          naStrone: { type: 'integer', description: 'Ilu graczy na boisku w jednej drużynie, „7 na 7” to 7, 0 gdy nie podano' },
          doUstalenia: { ...TAK_NIE, description: 'tak, gdy termin i boisko mają być ustalone dopiero z rywalem' },
          data: { type: 'string', description: 'YYYY-MM-DD albo pusty tekst' },
          godzina: { type: 'string', description: 'HH:MM albo pusty tekst' },
          czasMin: { type: 'integer', description: 'Czas gry w minutach, 0 gdy nie podano' },
          miejsce: { type: 'string', description: 'Słowa do wyszukania boiska w mianowniku; przy terminie do ustalenia sama miejscowość' },
          kosztOdDruzynyZl: { type: 'number', description: 'Ile płaci jedna drużyna, 0 gdy nie podano' },
          kosztObiektuZl: { type: 'number', description: 'Koszt całego boiska, 0 gdy nie podano' },
          kiedy: { type: 'string', enum: ['nieznane', ...KIEDY] },
          promienKm: { type: 'integer', description: 'Ile kilometrów od miejscowości, 0 gdy nie podano' },
          poziom: { type: 'string', enum: ['nieznany', ...POZIOMY] },
          publiczny: TAK_NIE,
          opis: { type: 'string' },
        },
      },
    },
  },
} as const;

const GODZINA = /^([01]\d|2[0-3]):[0-5]\d$/;

function tekst(v: unknown, maks: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  // The long dash is banned in anything the user sees; models love it.
  const t = v.replace(/\s*\u2014\s*/g, ', ').trim().slice(0, maks);
  return t || undefined;
}

function liczba(v: unknown, min: number, maks: number): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= maks ? v : undefined;
}

function takNie(v: unknown): boolean | undefined {
  if (v === 'tak' || v === true) return true;
  if (v === 'nie' || v === false) return false;
  return undefined;
}

function prawdziwaData(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** `teraz` in Polish time (`terazWPolsce()`), passed in so tests can fix it. */
export function normalizujMecz(surowe: unknown, teraz: { data: string; godzina: string }): MeczZRozmowy | null {
  if (!surowe || typeof surowe !== 'object') return null;
  const s = surowe as Record<string, unknown>;
  const m: MeczZRozmowy = {};

  if ((FOCUS_SPORTS as readonly unknown[]).includes(s.sport)) m.sport = s.sport as SportAsystenta;

  if (typeof s.godzina === 'string' && GODZINA.test(s.godzina)) m.godzina = s.godzina;
  if (typeof s.data === 'string' && prawdziwaData(s.data) && s.data >= teraz.data) {
    // "Today at 18:00" pasted at 20:00: keep the hour, ask about the day.
    if (!(s.data === teraz.data && m.godzina && m.godzina <= teraz.godzina)) m.data = s.data;
  }

  const czas = liczba(s.czasMin, 15, 600);
  if (czas) m.czasMin = Math.round(czas);
  const gracze = liczba(s.gracze, 2, 100);
  if (gracze) m.gracze = Math.round(gracze);

  // The total wins only when there is no price per person: the ad's own
  // "20 zł od osoby" is what players were promised.
  const cena = liczba(s.cenaOdOsobyZl, 0.01, 500);
  const koszt = liczba(s.kosztObiektuZl, 0.01, 20_000);
  if (cena) m.cenaOdOsobyZl = Math.round(cena * 100) / 100;
  else if (koszt) m.kosztObiektuZl = Math.round(koszt * 100) / 100;

  if (Array.isArray(s.metody)) {
    const metody = METODY.filter((x) => (s.metody as unknown[]).includes(x));
    if (metody.length) m.metody = metody;
  }
  if (typeof s.blik === 'string') {
    const cyfry = s.blik.replace(/\D/g, '').replace(/^(?:00)?48(?=\d{9}$)/, '');
    if (cyfry.length === 9) m.blik = cyfry;
  }

  m.publiczny = takNie(s.publiczny);
  m.akceptacja = takNie(s.akceptacja);
  m.organizatorGra = takNie(s.organizatorGra);
  m.miejsce = tekst(s.miejsce, 120);
  m.tytul = tekst(s.tytul, 60);
  m.opis = tekst(s.opis, 500);

  const wynik = Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)) as MeczZRozmowy;
  return Object.keys(wynik).length ? wynik : null;
}

export function normalizujTurniej(surowe: unknown, teraz: { data: string; godzina: string }): TurniejZRozmowy | null {
  if (!surowe || typeof surowe !== 'object') return null;
  const s = surowe as Record<string, unknown>;
  const calkowita = (v: unknown, min: number, maks: number) => {
    const n = liczba(v, min, maks);
    return n === undefined ? undefined : Math.round(n);
  };
  const dzien = (v: unknown) => (typeof v === 'string' && prawdziwaData(v) && v >= teraz.data ? v : undefined);
  const data = dzien(s.data);
  const zapisyDo = dzien(s.zapisyDo);
  const wpisowe = liczba(s.wpisoweZl, 0.01, 20_000);
  const t: TurniejZRozmowy = {
    nazwa: tekst(s.nazwa, 80),
    sport: (FOCUS_SPORTS as readonly unknown[]).includes(s.sport) ? (s.sport as SportAsystenta) : undefined,
    data,
    godzina: typeof s.godzina === 'string' && GODZINA.test(s.godzina) ? s.godzina : undefined,
    miejsce: tekst(s.miejsce, 120),
    format: FORMATY.find((f) => f === s.format),
    // The same limits as the fields of the form and the CHECKs behind them.
    maxDruzyn: calkowita(s.maxDruzyn, 2, 64),
    maxZawodnikow: calkowita(s.maxZawodnikow, 1, 40),
    liczbaBoisk: calkowita(s.liczbaBoisk, 1, 12),
    czasMeczuMin: calkowita(s.czasMeczuMin, 5, 120),
    przerwaMin: calkowita(s.przerwaMin, 0, 60),
    // Sign-ups ending after the start would lock the form's own button.
    zapisyDo: zapisyDo && (!data || zapisyDo <= data) ? zapisyDo : undefined,
    wpisoweZl: wpisowe && Math.round(wpisowe * 100) / 100,
    publiczny: takNie(s.publiczny),
    akceptacja: takNie(s.akceptacja),
    regulamin: tekst(s.regulamin, 4000),
    opis: tekst(s.opis, 1000),
  };
  const wynik = Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined)) as TurniejZRozmowy;
  return Object.keys(wynik).length ? wynik : null;
}

export function normalizujSparing(surowe: unknown, teraz: { data: string; godzina: string }): SparingZRozmowy | null {
  if (!surowe || typeof surowe !== 'object') return null;
  const s = surowe as Record<string, unknown>;
  // What a sparing shares with a match is checked in one place.
  const m = normalizujMecz({ sport: s.sport, data: s.data, godzina: s.godzina, miejsce: s.miejsce, publiczny: s.publiczny }, teraz) ?? {};
  const calkowita = (v: unknown, min: number, maks: number) => {
    const n = liczba(v, min, maks);
    return n === undefined ? undefined : Math.round(n);
  };
  const grosze = (v: unknown, maks: number) => {
    const n = liczba(v, 0.01, maks);
    return n && Math.round(n * 100) / 100;
  };
  // A concrete date beats "to be agreed": the database allows only one.
  const doUstalenia = m.data && m.godzina ? false : takNie(s.doUstalenia);
  const { data, godzina, ...wspolne } = m;
  const koszt = grosze(s.kosztOdDruzynyZl, 10_000);
  const p: SparingZRozmowy = {
    ...wspolne,
    druzyna: tekst(s.druzyna, 60),
    naStrone: calkowita(s.naStrone, 1, 15),
    doUstalenia: doUstalenia || undefined,
    poziom: POZIOMY.find((x) => x === s.poziom),
    opis: tekst(s.opis, 1000),
    ...(doUstalenia
      ? { kiedy: KIEDY.find((x) => x === s.kiedy), promienKm: calkowita(s.promienKm, 1, 100) }
      : {
        data, godzina, czasMin: calkowita(s.czasMin, 15, 480),
        kosztOdDruzynyZl: koszt, kosztObiektuZl: koszt ? undefined : grosze(s.kosztObiektuZl, 20_000),
      }),
  };
  const wynik = Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) as SparingZRozmowy;
  return Object.keys(wynik).length ? wynik : null;
}

export function normalizujOdpowiedz(surowe: unknown, teraz: { data: string; godzina: string }): OdpowiedzAsystenta | null {
  if (!surowe || typeof surowe !== 'object') return null;
  const s = surowe as Record<string, unknown>;
  const odpowiedz = tekst(s.odpowiedz, 3000);
  if (!odpowiedz) return null;
  const przyciski = Array.isArray(s.przyciski)
    ? Array.from(new Set(s.przyciski.map((p) => tekst(p, 40)).filter((p): p is string => !!p))).slice(0, 4)
    : [];
  const link = typeof s.link === 'string' && Object.hasOwn(LINKI_ASYSTENTA, s.link) ? (s.link as LinkAsystenta) : null;
  const turniej = normalizujTurniej(Array.isArray(s.turniej) ? s.turniej[0] : null, teraz);
  const sparing = turniej ? null : normalizujSparing(Array.isArray(s.sparing) ? s.sparing[0] : null, teraz);
  const mecz = turniej || sparing ? null : normalizujMecz(Array.isArray(s.mecz) ? s.mecz[0] : null, teraz);
  return { odpowiedz, przyciski, link, mecz, turniej, sparing };
}
