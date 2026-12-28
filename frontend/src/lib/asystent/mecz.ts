// What the assistant "Zapytaj Bojo" may say about a match, and the only door
// its answer goes through before it reaches the wizard. The model is an
// untrusted source: every field is checked here, and a field that does not
// make sense is dropped, so the wizard keeps its own default instead.
import { FOCUS_SPORTS } from '@/lib/sports';
import type { PaymentMethod } from '@/types';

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

/** Screens the assistant may point at. A closed list, so a pasted text can
 *  never talk the model into showing somebody a foreign link. */
export const LINKI_ASYSTENTA = {
  nowy_mecz: { href: '/wydarzenia/nowe', etykieta: 'Zorganizuj mecz' },
  nowy_turniej: { href: '/turnieje/nowe', etykieta: 'Zorganizuj turniej' },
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
  mecz: MeczZRozmowy | null;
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
const TAK_NIE = { type: 'string', enum: ['tak', 'nie', 'nieznane'] } as const;

/** Schema sent to the API. "Unknown" is an empty string, 0 or `nieznane`
 *  instead of null, because the API limits the number of union types. */
export const SCHEMAT_ODPOWIEDZI = {
  type: 'object',
  additionalProperties: false,
  required: ['odpowiedz', 'przyciski', 'link', 'mecz'],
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
  },
} as const;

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

  if (typeof s.godzina === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.godzina)) m.godzina = s.godzina;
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

export function normalizujOdpowiedz(surowe: unknown, teraz: { data: string; godzina: string }): OdpowiedzAsystenta | null {
  if (!surowe || typeof surowe !== 'object') return null;
  const s = surowe as Record<string, unknown>;
  const odpowiedz = tekst(s.odpowiedz, 3000);
  if (!odpowiedz) return null;
  const przyciski = Array.isArray(s.przyciski)
    ? Array.from(new Set(s.przyciski.map((p) => tekst(p, 40)).filter((p): p is string => !!p))).slice(0, 4)
    : [];
  const link = typeof s.link === 'string' && Object.hasOwn(LINKI_ASYSTENTA, s.link) ? (s.link as LinkAsystenta) : null;
  return { odpowiedz, przyciski, link, mecz: normalizujMecz(Array.isArray(s.mecz) ? s.mecz[0] : null, teraz) };
}

/** Enough to be worth opening the wizard; the rest has defaults there. */
export function gotowyDoKreatora(m: MeczZRozmowy | null): m is MeczZRozmowy {
  return !!m?.data && !!m.godzina;
}
