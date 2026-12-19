// Liczenie wyniku meczu — czyste funkcje, bez bazy. Lustro logiki z
// `przelicz_wynik_meczu()` (migracja 147) do OPTYMISTYCZNEGO odświeżenia
// konsoli prowadzącego (kliknięcie ma pokazać nowy wynik natychmiast, nie po
// odpowiedzi serwera) — baza i tak liczy jeszcze raz i to jej wynik wygrywa.
import type { MeczFaza, MeczStatus, TurniejMecz, TurniejZdarzenie } from '@/types';

/**
 * Suma zdarzeń piłkarskich/koszykarskich na wynik meczu. SAMOBÓJCZY dolicza
 * się PRZECIWNIKOWI drużyny z `druzynaId` — ta sama reguła co w bazie (147).
 * Siatkówka/plażówka NIE korzysta z tej funkcji — tam liczą się wygrane sety,
 * patrz `wygranSetow()` niżej.
 */
export function wynikZeZdarzen(
  zdarzenia: readonly Pick<TurniejZdarzenie, 'typ' | 'druzynaId' | 'wartosc'>[],
  druzynaAId: string,
  druzynaBId: string,
): { wynikA: number; wynikB: number } {
  let wynikA = 0;
  let wynikB = 0;
  for (const z of zdarzenia) {
    if (z.typ === 'gol' || z.typ === 'punkty') {
      if (z.druzynaId === druzynaAId) wynikA += z.wartosc;
      else if (z.druzynaId === druzynaBId) wynikB += z.wartosc;
    } else if (z.typ === 'samobojczy') {
      if (z.druzynaId === druzynaAId) wynikB += z.wartosc;
      else if (z.druzynaId === druzynaBId) wynikA += z.wartosc;
    }
  }
  return { wynikA, wynikB };
}

/**
 * Wolny los: miejsce w pierwszej rundzie drabinki bez przeciwnika. Generator
 * (`zbudujDrabinke()`) zapisuje go jako `walkower` z jedną drużyną, żeby baza
 * od razu przepchnęła ją do drugiej rundy, ale to NIE jest rozegrany mecz:
 * nie blokuje układania terminarza od nowa, nie ma wyniku i nie ląduje
 * w „Rozegranych". Do 2026-11-08 panel liczył go jako rozegrany, karta
 * pokazywała „0:0 … TBD", a przycisk „Wygeneruj od nowa" gasł na zawsze.
 *
 * Ta sama definicja co `czy_wolny_los()` w bazie (migracja 171): jedna strona
 * pusta i ŻADNEGO meczu-źródła. Bez warunku na źródła łapałby prawdziwy
 * walkower z konsoli w meczu, którego druga strona czeka jeszcze na zwycięzcę.
 */
export function czyWolnyLos(
  mecz: Pick<TurniejMecz, 'status' | 'druzynaAId' | 'druzynaBId' | 'zrodloAMeczId' | 'zrodloBMeczId'>,
): boolean {
  return mecz.status === 'walkower'
    && !mecz.druzynaAId !== !mecz.druzynaBId
    && !mecz.zrodloAMeczId
    && !mecz.zrodloBMeczId;
}

/** Mecz da się prowadzić (rozpocząć/zapisywać zdarzenia), dopóki nie jest rozstrzygnięty. */
export function mozeZapisywacZdarzenia(status: MeczStatus): boolean {
  return status === 'zaplanowany' || status === 'trwa';
}

export function mozeZakonczycMecz(status: MeczStatus): boolean {
  return status === 'zaplanowany' || status === 'trwa';
}

/**
 * Remis w fazie innej niż grupa/liga wymaga karnych, żeby drabinka miała kogo
 * przenieść do kolejnej rundy (`zakoncz_mecz()`, 147, ta sama reguła).
 */
export function wymaganeKarne(faza: MeczFaza, wynikA: number, wynikB: number): boolean {
  return wynikA === wynikB && faza !== 'grupa' && faza !== 'liga';
}

/** `null`, dopóki karne nie rozstrzygają (równe albo niepodane). */
export function zwyciezcaZKarnych(karneA?: number, karneB?: number): 'a' | 'b' | null {
  if (karneA === undefined || karneB === undefined || karneA === karneB) return null;
  return karneA > karneB ? 'a' : 'b';
}

/**
 * Po której stronie karty stoi zwycięzca — 'a', 'b' albo `null` (remis, mecz
 * nierozstrzygnięty, walkower bez wskazanej drużyny).
 *
 * Czyta `zwyciezca_id`, a NIE porównuje wyniku, bo to jedyna odpowiedź zgodna
 * z bazą we wszystkich trzech przypadkach, w których wynik kłamie: walkower
 * (0:0, a zwycięzca jest), karne (1:1, a zwycięzca jest) i siatkówka, gdzie
 * `wynik_a`/`wynik_b` to wygrane SETY. `zakoncz_mecz()` (migracja 147) ustawia
 * tę kolumnę raz, przy zamknięciu meczu.
 */
export function stronaZwyciezcy(
  mecz: Pick<TurniejMecz, 'druzynaAId' | 'druzynaBId' | 'zwyciezcaId'>,
): 'a' | 'b' | null {
  if (!mecz.zwyciezcaId) return null;
  if (mecz.zwyciezcaId === mecz.druzynaAId) return 'a';
  if (mecz.zwyciezcaId === mecz.druzynaBId) return 'b';
  return null;
}

/**
 * Dopisuje punkt do WSKAZANEGO seta siatkówki/plażówki (dopełnia tablicę
 * zerami, jeśli set jeszcze nie istnieje) — `delta` ujemne cofa pomyłkę,
 * z dolnym ograniczeniem na zero (wynik seta nie bywa ujemny).
 */
export function ustawPunktSetu(
  sety: readonly { a: number; b: number }[],
  indeksSetu: number,
  strona: 'a' | 'b',
  delta: number,
): { a: number; b: number }[] {
  const nowe = sety.map((s) => ({ ...s }));
  while (nowe.length <= indeksSetu) nowe.push({ a: 0, b: 0 });
  nowe[indeksSetu][strona] = Math.max(0, nowe[indeksSetu][strona] + delta);
  return nowe;
}

/**
 * Sety zakończone osobno od seta w toku. Konsola zapisuje bieżący set przy
 * każdym punkcie (żeby wynik przetrwał odświeżenie i był widoczny na drugim
 * urządzeniu) i oznacza go `trwa: true`. Dawniej bez znacznika: po
 * odświeżeniu, także automatycznym co 10 s, bieżący set liczył się jako
 * zakończony, a kolejny punkt dopisywał go drugi raz.
 */
export function rozdzielSety(sety: readonly { a: number; b: number; trwa?: boolean }[] | undefined | null): {
  zakonczone: { a: number; b: number }[];
  biezacy: { a: number; b: number } | null;
} {
  const lista = sety ?? [];
  const zakonczone = lista.filter((s) => !s.trwa).map((s) => ({ a: s.a, b: s.b }));
  const wToku = lista.find((s) => s.trwa);
  return { zakonczone, biezacy: wToku ? { a: wToku.a, b: wToku.b } : null };
}

/** Ile setów wygrała każda strona — wyższy wynik w secie = wygrany set. Remisu
 *  w secie nie liczymy jako niczyjego, wynik seta wskazuje zwycięzcę wprost. */
export function wygranSetow(sety: readonly { a: number; b: number }[]): { a: number; b: number } {
  return sety.reduce(
    (acc, s) => {
      if (s.a > s.b) acc.a += 1;
      else if (s.b > s.a) acc.b += 1;
      return acc;
    },
    { a: 0, b: 0 },
  );
}

/** Set skończony, gdy jedna strona osiągnęła próg z co najmniej 2-punktową
 *  przewagą — sam próg (`doPunktow`), nie egzekwuje niczego: prowadzący może
 *  kliknąć „Zakończ set" wcześniej albo później, to tylko podpowiedź w UI. */
export function setOsiagnalProg(set: { a: number; b: number }, doPunktow: number): boolean {
  return (set.a >= doPunktow || set.b >= doPunktow) && Math.abs(set.a - set.b) >= 2;
}

/** Zasady setów turnieju (migracja 200). */
export interface ZasadySetow {
  /** Ile setów najwyżej (do wygrania większości), albo dokładnie, gdy `wszystkieSety`. */
  liczbaSetow: number;
  /** Grane zawsze wszystkie sety: przy parzystej liczbie remis jest możliwy. */
  wszystkieSety: boolean;
  setDoPunktow: number;
}

/**
 * Czy po tych ZAKOŃCZONYCH setach mecz jest rozstrzygnięty, czyli konsola ma
 * przestać pokazywać licznik kolejnego seta i podsunąć „Zakończ mecz”.
 *
 * Do wygrania większości (do 2 wygranych przy 3 setach): koniec, gdy ktoś
 * ma ponad połowę. Wszystkie sety (np. „zawsze 2 sety”, Lipnica 19.12):
 * koniec dopiero po rozegraniu wszystkich, także przy 2:0 po dwóch z trzech.
 * Podpowiedź, nie zamek: prowadzący i tak może zakończyć mecz kiedy chce.
 */
export function meczRozstrzygnietySetami(
  sety: readonly { a: number; b: number }[],
  zasady: Pick<ZasadySetow, 'liczbaSetow' | 'wszystkieSety'>,
): boolean {
  if (sety.length >= zasady.liczbaSetow) return true;
  if (zasady.wszystkieSety) return false;
  const w = wygranSetow(sety);
  const potrzeba = Math.floor(zasady.liczbaSetow / 2) + 1;
  return w.a >= potrzeba || w.b >= potrzeba;
}

/** Krótki opis zasad do konsoli i strony turnieju, np. „2 sety do 15, grane oba”
 *  albo „do 2 wygranych setów, set do 25”. */
export function opisZasadSetow(z: ZasadySetow): string {
  const sety = (n: number) => (n === 1 ? 'set' : n < 5 ? 'sety' : 'setów');
  if (z.wszystkieSety) {
    const grane = z.liczbaSetow === 1 ? '' : z.liczbaSetow === 2 ? ', grane oba' : ', grane wszystkie';
    return `${z.liczbaSetow} ${sety(z.liczbaSetow)} do ${z.setDoPunktow}${grane}`;
  }
  const potrzeba = Math.floor(z.liczbaSetow / 2) + 1;
  if (potrzeba === 1) return `1 set do ${z.setDoPunktow}`;
  return `do ${potrzeba} wygranych setów, set do ${z.setDoPunktow}`;
}

/**
 * Sety z szybkiego wpisu wyniku: puste wiersze (0:0) odpadają, wynik meczu to
 * liczba wygranych setów. `blad` dla seta zakończonego remisem, którego
 * w siatkówce nie ma, i dla wpisu bez żadnego seta.
 */
export function wynikZSetow(sety: readonly { a: number; b: number }[]): {
  sety: { a: number; b: number }[];
  wynikA: number;
  wynikB: number;
  blad?: string;
} {
  const wpisane = sety
    .map((s) => ({ a: Math.max(0, Math.floor(s.a) || 0), b: Math.max(0, Math.floor(s.b) || 0) }))
    .filter((s) => s.a + s.b > 0);
  const w = wygranSetow(wpisane);
  let blad: string | undefined;
  if (wpisane.length === 0) blad = 'Wpisz wynik co najmniej jednego seta';
  else if (wpisane.some((s) => s.a === s.b)) blad = 'Set nie może skończyć się remisem';
  return { sety: wpisane, wynikA: w.a, wynikB: w.b, blad };
}

/**
 * Małe punkty pod wynikiem (Lipnica 19.12, prośba właściciela): wyniki setów
 * po przecinku, np. „15:12, 13:15”. Set w toku idzie na końcu w nawiasie,
 * „15:12, (8:5)”, tak jak zapisuje się go w siatkówce. `null`, gdy setów brak
 * (każdy sport poza siatkówką i mecz przed pierwszym punktem).
 */
export function opisSetow(sety: readonly { a: number; b: number; trwa?: boolean }[] | undefined | null): string | null {
  const lista = (sety ?? []).filter((s) => !s.trwa || s.a + s.b > 0);
  if (lista.length === 0) return null;
  return lista.map((s) => (s.trwa ? `(${s.a}:${s.b})` : `${s.a}:${s.b}`)).join(', ');
}

/**
 * Ile punktów do tabeli dostała każda drużyna za ten mecz: 3/1/0 albo
 * cokolwiek ustawił organizator. TA SAMA reguła co `obliczTabele()`
 * (`lib/turniejTabela.ts`): zwycięzca po `zwyciezcaId`, bez zwycięzcy remis.
 * `null` dla meczu, który do tabeli się nie liczy: drabinka, mecz nie
 * zakończony, brak którejś drużyny.
 */
export function punktyTabeliZaMecz(
  mecz: Pick<TurniejMecz, 'faza' | 'status' | 'druzynaAId' | 'druzynaBId' | 'zwyciezcaId'>,
  opcje: { punktyZaWygrana: number; punktyZaRemis: number },
): { a: number; b: number } | null {
  if (mecz.faza !== 'grupa' && mecz.faza !== 'liga') return null;
  if (mecz.status !== 'zakonczony' && mecz.status !== 'walkower') return null;
  if (!mecz.druzynaAId || !mecz.druzynaBId) return null;
  if (mecz.zwyciezcaId === mecz.druzynaAId) return { a: opcje.punktyZaWygrana, b: 0 };
  if (mecz.zwyciezcaId === mecz.druzynaBId) return { a: 0, b: opcje.punktyZaWygrana };
  return { a: opcje.punktyZaRemis, b: opcje.punktyZaRemis };
}

/** Podpis punktów przy drużynie: „3 pkt”, „1 pkt”, „0 pkt”. */
export function podpisPunktow(n: number): string {
  return `${n} pkt`;
}

const SPORTY_SETOWE = new Set(['siatkówka', 'siatkówka plażowa']);

/** Siatkówka/plażówka liczą się w setach (`turniej_mecze.sety`), nie zdarzeniami
 *  — jedyny rozgałęzienie sportu, jakiego potrzebuje konsola prowadzącego. */
export function jestSportemSetowym(sport: string): boolean {
  return SPORTY_SETOWE.has(sport);
}

/** Koszykówka liczy punkty 1/2/3 (`typ: 'punkty'`), nie gole — reszta sportów
 *  zdarzeniowych (piłka nożna, futsal, …) używa `typ: 'gol'`/`'samobojczy'`. */
export function jestKoszykowka(sport: string): boolean {
  return sport === 'koszykówka';
}

/**
 * Ile minut i sekund gra się ten mecz — do zegara w konsoli prowadzącego.
 *
 * Liczone z `rozpoczety_at` (kolumna, czyli prawda serwera), NIE z licznika
 * w przeglądarce: odświeżenie strony w 34. minucie nie może zaczynać odliczania
 * od zera. Cena tego wyboru jest jawna — **nie ma pauzy**. Przerwa między
 * połowami wymagałaby zapisania jej długości w bazie, a zegar, który po
 * odświeżeniu kłamie, jest gorszy niż zegar bez pauzy. Prowadzący widzi więc
 * czas od pierwszego gwizdka, wraz z przerwą, i to jest w opisie pod nim
 * napisane wprost.
 */
export function czasGry(
  rozpoczetyAt: string | undefined,
  teraz: Date = new Date(),
  regulaminoweMin?: number,
): string | null {
  if (!rozpoczetyAt) return null;
  const start = new Date(rozpoczetyAt).getTime();
  if (Number.isNaN(start)) return null;
  const sekundy = Math.max(0, Math.floor((teraz.getTime() - start) / 1000));

  // GÓRNA GRANICA. Mecz, którego nikt nie zakończył, liczy dalej w
  // nieskończoność: na produkcji seedowy mecz „na żywo" pokazywał 9472:41,
  // czyli szósty dzień gry. Czterocyfrowa minuta jest najbardziej widocznym
  // dowodem, że danych nikt nie pilnuje, a to ekran, który ludzie odświeżają
  // w trakcie turnieju.
  //
  // Próg to DWUKROTNOŚĆ regulaminowego czasu, nie sam regulaminowy: doliczony
  // czas, przerwa i karne mieszczą się poniżej, więc prowadzący nadal widzi
  // prawdziwy zegar wtedy, kiedy go potrzebuje. Powyżej progu zegar nie kłamie
  // dokładniej, tylko głośniej, więc znika.
  if (regulaminoweMin && regulaminoweMin > 0 && sekundy > regulaminoweMin * 60 * 2) {
    return null;
  }

  const m = Math.floor(sekundy / 60);
  const s = sekundy % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Czy minął regulaminowy czas gry — zegar robi się bursztynowy, nie czerwony.
 * Czerwień w tej aplikacji znaczy „coś poszło źle" (AGENTS.md), a koniec czasu
 * jest informacją dla prowadzącego, nie awarią.
 */
export function poCzasie(
  rozpoczetyAt: string | undefined,
  czasMeczuMin: number,
  teraz: Date = new Date(),
): boolean {
  if (!rozpoczetyAt) return false;
  const start = new Date(rozpoczetyAt).getTime();
  if (Number.isNaN(start)) return false;
  return teraz.getTime() - start >= czasMeczuMin * 60_000;
}

/**
 * Mecze jednej drużyny do karty na liście drużyn (2026-11-22): najbliższy
 * mecz do rozegrania (trwający pierwszy) i wyniki od najświeższego, każdy
 * z perspektywy tej drużyny (jej gole pierwsze, Z/R/P). Wolny los pomijamy:
 * nikt w nim nie grał.
 */
export function meczeDruzyny<M extends Pick<TurniejMecz,
  'id' | 'status' | 'numer' | 'zaplanowanyAt' | 'druzynaAId' | 'druzynaBId' | 'wynikA' | 'wynikB' | 'zwyciezcaId' | 'zrodloAMeczId' | 'zrodloBMeczId'>>(
  mecze: readonly M[],
  druzynaId: string,
): {
  najblizszy: M | null;
  wyniki: { mecz: M; strona: 'a' | 'b'; bilans: 'Z' | 'R' | 'P'; zdobyte: number; stracone: number }[];
} {
  const moje = mecze.filter((m) => (m.druzynaAId === druzynaId || m.druzynaBId === druzynaId) && !czyWolnyLos(m));
  const termin = (m: M) => m.zaplanowanyAt ?? '';
  const najblizszy = moje
    .filter((m) => m.status === 'trwa' || m.status === 'zaplanowany')
    .sort((a, b) => (a.status === 'trwa' ? -1 : b.status === 'trwa' ? 1 : 0) || termin(a).localeCompare(termin(b)) || a.numer - b.numer)[0] ?? null;
  const wyniki = moje
    .filter((m) => m.status === 'zakonczony' || m.status === 'walkower')
    .sort((a, b) => termin(b).localeCompare(termin(a)) || b.numer - a.numer)
    .map((m) => {
      const strona: 'a' | 'b' = m.druzynaAId === druzynaId ? 'a' : 'b';
      const zwyciezca = stronaZwyciezcy(m);
      return {
        mecz: m,
        strona,
        bilans: (zwyciezca === null ? 'R' : zwyciezca === strona ? 'Z' : 'P') as 'Z' | 'R' | 'P',
        zdobyte: strona === 'a' ? m.wynikA : m.wynikB,
        stracone: strona === 'a' ? m.wynikB : m.wynikA,
      };
    });
  return { najblizszy, wyniki };
}
