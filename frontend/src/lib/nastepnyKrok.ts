/**
 * „NASTĘPNY KROK” ORGANIZATORA (2026-12-23, przegląd modułu turniejowego).
 *
 * Lista „Przed startem” znała tylko liczbę drużyn, terminarz i wpisowe, więc
 * po wpisaniu ośmiu drużyn i ułożeniu terminarza znikała: panel wyglądał na
 * gotowy, choć żadna drużyna nie miała kapitana ani zawodników. Tutaj jest
 * cała droga od pierwszej drużyny do gwizdka i JEDNA rzecz do zrobienia teraz.
 *
 * Czyste funkcje: stan wynika z danych turnieju, nic nie odhacza się ręcznie
 * (wyjątek: „dzień turnieju przygotowany”, bo wydrukowanego plakatu aplikacja
 * nie zobaczy). „Dziś” przychodzi z zewnątrz, w dacie polskiej `RRRR-MM-DD`.
 */
import type { Turniej, TurniejDruzyna } from '@/types';
import { odmienDruzyny } from './turniejEtykiety';
import { plural, withCount } from './plural';
import { czyLiga, slowoTurnieju } from './rodzajTurnieju';

export type KluczKroku = 'druzyny' | 'kapitanowie' | 'terminarz' | 'sklady' | 'dzien' | 'start';
/** `czeka`: organizator zrobił swoje, teraz ruch kapitanów. */
export type StanKroku = 'gotowe' | 'czeka' | 'zrob' | 'pozniej';

/** Co robi przycisk. Wykonuje to `KartaNastepnegoKroku`, ta funkcja tylko wskazuje. */
export type CelKroku =
  | { typ: 'panel'; tab: 'druzyny' | 'terminarz' | 'ustawienia' | 'prowadz' | 'wyglad' | 'ekran'; sekcja?: string; kotwica?: string }
  | { typ: 'linki' }
  | { typ: 'udostepnij' }
  | { typ: 'zamknij_zapisy' }
  | { typ: 'dzien_gotowy' }
  | { typ: 'start' };

export interface PrzyciskKroku { etykieta: string; cel: CelKroku }

export interface Krok {
  klucz: KluczKroku;
  /** Nazwa na liście („Kapitanowie”). */
  nazwa: string;
  stan: StanKroku;
  /** Stan w kilku słowach, po prawej na liście („5 z 8”). */
  skrot?: string;
  tytul: string;
  opis: string;
  /** Główny przycisk; bez niego krok jest informacją. */
  przycisk?: PrzyciskKroku;
  drugi?: PrzyciskKroku;
  /** Ktoś czeka na akceptację: przycisk niebieski, nie bursztynowy. */
  decyzja?: boolean;
}

export interface DaneKrokow {
  turniej: Pick<Turniej, 'status' | 'format' | 'maxDruzyn' | 'dataStartu' | 'dataKonca' | 'zapisyDo'>;
  druzyny: readonly Pick<TurniejDruzyna, 'id' | 'status' | 'kapitanId' | 'liczbaZawodnikow'>[];
  liczbaMeczow: number;
  /** Drużyny, którym organizator wysłał już link kapitana. */
  wyslane: ReadonlySet<string>;
  /** „Składy wpiszę samodzielnie”: kapitanowie nie są potrzebni. */
  skladySamodzielnie: boolean;
  dzienGotowy: boolean;
  dzis: string;
}

/** Ile dni do startu; 0 to dziś, ujemne: termin minął. */
export function dniDoStartu(dataStartu: string, dzis: string): number {
  return Math.round((Date.parse(`${dataStartu}T00:00:00Z`) - Date.parse(`${dzis}T00:00:00Z`)) / 86_400_000);
}

export function zaIleDni(dni: number): string {
  return dni === 1 ? 'jutro' : `za ${withCount(dni, 'dzień', 'dni', 'dni')}`;
}

export function krokiOrganizatora(d: DaneKrokow): Krok[] {
  const { turniej } = d;
  const slowo = slowoTurnieju(turniej);
  const liga = czyLiga(turniej);
  const przyjete = d.druzyny.filter((x) => x.status === 'przyjeta');
  const czekajace = d.druzyny.filter((x) => x.status === 'zgloszona');
  const dni = dniDoStartu(turniej.dataStartu, d.dzis);
  const n = przyjete.length;
  const maTerminarz = d.liczbaMeczow > 0;
  const zapisyOtwarte = turniej.status === 'zapisy' && n < turniej.maxDruzyn && dni >= 0
    && (!turniej.zapisyDo || turniej.zapisyDo.slice(0, 10) >= d.dzis);

  // ── Drużyny ────────────────────────────────────────────────────────────
  const druzyny: Krok = { klucz: 'druzyny', nazwa: 'Drużyny', skrot: `${n} z ${turniej.maxDruzyn}`, stan: 'gotowe', tytul: '', opis: '' };
  if (czekajace.length > 0) {
    Object.assign(druzyny, {
      stan: 'zrob',
      tytul: `${odmienDruzyny(czekajace.length)} ${plural(czekajace.length, 'czeka', 'czekają', 'czeka')} na Twoją decyzję`,
      opis: 'Przyjmij, odrzuć albo wpisz na rezerwę. Kapitan dostanie powiadomienie.',
      decyzja: true,
      przycisk: { etykieta: `Zobacz zgłoszenia (${czekajace.length})`, cel: { typ: 'panel', tab: 'druzyny', kotwica: 'zgloszenia' } },
    } satisfies Partial<Krok>);
  } else if (n < 2) {
    Object.assign(druzyny, {
      stan: 'zrob',
      tytul: n === 0 ? 'Zbierz drużyny' : 'Potrzebna jeszcze co najmniej jedna drużyna',
      opis: 'Masz już listę? Wklej ją naraz. Jeśli nie, wyślij link i kapitanowie zgłoszą się sami.',
      przycisk: { etykieta: 'Wklej listę drużyn', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'dodaj-druzyne' } },
      drugi: { etykieta: 'Wyślij link do zapisów', cel: { typ: 'udostepnij' } },
    } satisfies Partial<Krok>);
  } else if (zapisyOtwarte && !maTerminarz) {
    Object.assign(druzyny, {
      stan: 'zrob',
      tytul: `Masz ${odmienDruzyny(n)}, wolnych miejsc: ${turniej.maxDruzyn - n}`,
      opis: 'Wyślij link do zapisów dalej albo zamknij zapisy, jeśli gracie w tym składzie.',
      przycisk: { etykieta: 'Wyślij link do zapisów', cel: { typ: 'udostepnij' } },
      drugi: { etykieta: 'Mam komplet, zamknij zapisy', cel: { typ: 'zamknij_zapisy' } },
    } satisfies Partial<Krok>);
  }

  // ── Kapitanowie ────────────────────────────────────────────────────────
  const bezKapitana = przyjete.filter((x) => !x.kapitanId);
  const niewyslane = bezKapitana.filter((x) => !d.wyslane.has(x.id));
  const kapitanowie: Krok = {
    klucz: 'kapitanowie', nazwa: 'Kapitanowie', stan: 'gotowe', tytul: '', opis: '',
    skrot: d.skladySamodzielnie ? 'składy wpisujesz Ty' : `${n - bezKapitana.length} z ${n}`,
  };
  if (n === 0) Object.assign(kapitanowie, { stan: 'pozniej', skrot: undefined });
  else if (!d.skladySamodzielnie && niewyslane.length > 0) {
    Object.assign(kapitanowie, {
      stan: 'zrob',
      tytul: 'Wyślij linki kapitanom',
      opis: `${odmienDruzyny(niewyslane.length)} ${plural(niewyslane.length, 'nie dostała', 'nie dostały', 'nie dostało')} jeszcze linku. Kapitan przejmie drużynę i sam uzupełni skład.`,
      przycisk: { etykieta: `Wyślij linki (${niewyslane.length})`, cel: { typ: 'linki' } },
    } satisfies Partial<Krok>);
  } else if (!d.skladySamodzielnie && bezKapitana.length > 0) {
    Object.assign(kapitanowie, {
      stan: 'czeka',
      tytul: 'Czekasz na kapitanów',
      opis: `Linki wysłane. ${odmienDruzyny(bezKapitana.length)} ${plural(bezKapitana.length, 'nie została', 'nie zostały', 'nie zostało')} jeszcze ${plural(bezKapitana.length, 'przejęta', 'przejęte', 'przejętych')}.`,
      przycisk: { etykieta: 'Zobacz, kto jeszcze nie przejął', cel: { typ: 'linki' } },
    } satisfies Partial<Krok>);
  }

  // ── Terminarz ──────────────────────────────────────────────────────────
  const terminarz: Krok = {
    klucz: 'terminarz', nazwa: 'Terminarz', stan: maTerminarz ? 'gotowe' : n < 2 ? 'pozniej' : 'zrob',
    skrot: maTerminarz ? withCount(d.liczbaMeczow, 'mecz', 'mecze', 'meczów') : undefined,
    tytul: 'Ułóż terminarz',
    opis: 'Bojo rozpisze mecze i godziny. Zobaczysz podgląd, zanim cokolwiek zapiszesz.',
    przycisk: { etykieta: 'Ułóż terminarz', cel: { typ: 'panel', tab: 'terminarz' } },
  };

  // ── Składy ─────────────────────────────────────────────────────────────
  // Sam kapitan na liście to jeszcze nie skład. Drużyny bez kapitana liczą się
  // tu tylko, gdy składy wpisuje organizator: inaczej pilnuje ich krok wyżej.
  const pusteSklady = przyjete.filter((x) => (x.liczbaZawodnikow ?? 0) <= 1 && (d.skladySamodzielnie || !!x.kapitanId));
  const zeSkladem = przyjete.filter((x) => (x.liczbaZawodnikow ?? 0) > 1).length;
  const sklady: Krok = {
    klucz: 'sklady', nazwa: 'Składy', skrot: n > 0 ? `${zeSkladem} z ${n}` : undefined,
    stan: n === 0 ? 'pozniej' : pusteSklady.length > 0 ? 'zrob' : zeSkladem < n ? 'pozniej' : 'gotowe',
    tytul: 'Dopilnuj składów',
    opis: d.skladySamodzielnie
      ? `${odmienDruzyny(pusteSklady.length)} ${plural(pusteSklady.length, 'ma', 'mają', 'ma')} pusty skład. Wejdź w drużynę i wklej listę zawodników.`
      : `${odmienDruzyny(pusteSklady.length)} z kapitanem ${plural(pusteSklady.length, 'ma', 'mają', 'ma')} pusty skład. Przypomnij kapitanom, żeby wysłali link drużyny zawodnikom.`,
    przycisk: { etykieta: 'Zobacz drużyny', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'w-turnieju' } },
  };

  // ── Dzień turnieju ─────────────────────────────────────────────────────
  const dzien: Krok = {
    klucz: 'dzien', nazwa: 'Dzień turnieju', stan: d.dzienGotowy ? 'gotowe' : maTerminarz ? 'zrob' : 'pozniej',
    tytul: 'Przygotuj dzień turnieju',
    opis: 'Plakat z kodem QR na drzwi, wyniki na telewizorze i osoba, która będzie wpisywać gole.',
    przycisk: { etykieta: 'Przygotuj', cel: { typ: 'panel', tab: 'ekran' } },
    drugi: { etykieta: 'Mam to gotowe', cel: { typ: 'dzien_gotowy' } },
  };

  // ── Start ──────────────────────────────────────────────────────────────
  const start: Krok = {
    klucz: 'start', nazwa: 'Start', stan: 'pozniej', skrot: dni > 0 ? zaIleDni(dni) : dni === 0 ? 'dziś' : undefined,
    tytul: dni > 0 ? 'Wszystko gotowe' : dni === 0 ? 'Dziś gracie' : `Termin ${slowo.dopelniacz} minął`,
    opis: dni > 0
      ? `${liga ? 'Liga' : 'Turniej'} ${zaIleDni(dni)}. Przycisk startu pojawi się tutaj tego dnia.`
      : dni === 0
        ? 'Od startu wpisujesz wyniki, a zawodnicy dostają przypomnienia o swoich meczach.'
        : `Jeśli gracie, rozpocznij ${slowo.biernik}. Jeśli nie, przesuń termin w ustawieniach.`,
  };
  if (maTerminarz && (turniej.status === 'zapisy' || turniej.status === 'zamkniete_zapisy') && dni <= 0) {
    start.stan = 'zrob';
    start.przycisk = { etykieta: `Rozpocznij ${slowo.biernik}`, cel: { typ: 'start' } };
    if (dni < 0) start.drugi = { etykieta: 'Przesuń termin', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'termin' } };
  }

  return [druzyny, kapitanowie, terminarz, sklady, ...(liga ? [] : [dzien]), start];
}

/**
 * Który krok pokazać na karcie. W dniu turnieju z gotowym terminarzem zawsze
 * start: o 9:00 przy stoliku nikt nie rozsyła już linków kapitanom. Wcześniej
 * pierwszy, w którym jest coś do zrobienia, z jednym wyjątkiem: wolne miejsca
 * nie zatrzymują drogi, dopóki kapitanowie wpisanych drużyn nie mają linków.
 */
export function biezacyKrok(kroki: readonly Krok[]): Krok {
  const po = (k: KluczKroku) => kroki.find((x) => x.klucz === k)!;
  const start = po('start');
  if (start.stan === 'zrob') return start;
  if (po('kapitanowie').stan === 'zrob' && po('druzyny').przycisk?.cel.typ === 'udostepnij') return po('kapitanowie');
  return kroki.find((k) => k.stan === 'zrob') ?? kroki.find((k) => k.stan === 'czeka') ?? start;
}

/** Drużyny, którym warto jeszcze wysłać link: bez kapitana i bez wysyłki. */
export function druzynyBezLinku(d: Pick<DaneKrokow, 'druzyny' | 'wyslane'>): number {
  return d.druzyny.filter((x) => x.status === 'przyjeta' && !x.kapitanId && !d.wyslane.has(x.id)).length;
}

/**
 * Czy okno „Wyślij linki kapitanom” ma wyskoczyć samo. Drugie i trzecie
 * wejście, potem już nie; odłożone wraca raz, wskazanego dnia. Nigdy w dniu
 * turnieju ani w trakcie: wtedy zasłania to, po co organizator przyszedł.
 */
export function czySamoOtworzycLinki(o: {
  wejscia: number; odlozoneDo: string | null; skladySamodzielnie: boolean;
  bezLinku: number; status: Turniej['status']; dataStartu: string; dzis: string;
}): boolean {
  if (o.skladySamodzielnie || o.bezLinku < 2) return false;
  if (o.status !== 'zapisy' && o.status !== 'zamkniete_zapisy') return false;
  if (dniDoStartu(o.dataStartu, o.dzis) <= 0) return false;
  if (o.odlozoneDo) return o.dzis >= o.odlozoneDo;
  return o.wejscia === 2 || o.wejscia === 3;
}
