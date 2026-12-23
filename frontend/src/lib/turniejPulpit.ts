/**
 * Pulpit organizatora — czyste funkcje liczące to, czego panel dotąd nie mówił:
 * „jak mi idzie" przed turniejem i „co się dzieje teraz" w jego dniu.
 *
 * Panel wyglądał identycznie trzy tygodnie przed turniejem i w sobotę o 11:40:
 * cztery zakładki z listami. Organizator musiał policyć wzrokiem, ile drużyn
 * zapłaciło, i wyłuskać z terminarza, co trwa na którym boisku.
 *
 * Wszystko tutaj jest funkcją bez bazy — wynik zależy WYŁĄCZNIE od argumentów,
 * łącznie z „teraz". Zegar podawany z zewnątrz, bo inaczej nie dałoby się tego
 * przetestować, a dzień turnieju to jedyny stan, którego nie da się obejrzeć
 * bez czekania na sobotę.
 */

import { czasGryMeczu } from './zegarMeczu';
import { wymaganeKarne } from './turniejWynik';
import type { OpcjePotwierdzenia } from './usePotwierdzenie';
import type { Turniej, TurniejDruzyna, TurniejMecz } from '@/types';
import { maWpisowe } from './turniejWpisowe';

export type StanPozycji = 'gotowe' | 'uwaga' | 'brak';

export interface PozycjaPulpitu {
  klucz: string;
  stan: StanPozycji;
  tekst: string;
}

/**
 * Wpisowe i numer BLIK przed startem. Drużyny, zgłoszenia i terminarz liczy
 * od 2026-12-23 karta „Następny krok” (`lib/nastepnyKrok.ts`); te dwie rzeczy
 * stoją obok niej, bo turniej bez nich się odbędzie.
 */
export function brakiWpisowego(
  t: Pick<Turniej, 'wpisoweGrosze'> & { wpisoweBezKwoty?: boolean },
  druzyny: readonly Pick<TurniejDruzyna, 'status' | 'wpisoweOplaconeAt'>[],
  maNumerBlik: boolean,
): PozycjaPulpitu[] {
  const przyjete = druzyny.filter((d) => d.status === 'przyjeta');
  const oplacone = przyjete.filter((d) => d.wpisoweOplaconeAt);

  const pozycje: PozycjaPulpitu[] = [];

  if (maWpisowe(t)) {
    pozycje.push({
      klucz: 'wpisowe',
      stan: przyjete.length > 0 && oplacone.length === przyjete.length ? 'gotowe' : 'uwaga',
      // „0 z 0 opłaciło” (audyt Lovable, J4): bez przyjętych drużyn nie ma
      // czego liczyć. Licznik po dwukropku nie wymaga odmiany czasownika.
      tekst: przyjete.length === 0
        ? 'Wpisowe: nie ma jeszcze przyjętych drużyn'
        : `Wpisowe opłacone: ${oplacone.length} z ${przyjete.length}`,
    });
    pozycje.push({
      klucz: 'blik',
      stan: maNumerBlik ? 'gotowe' : 'brak',
      tekst: maNumerBlik ? 'Numer BLIK podany' : 'Nie masz numeru BLIK, więc kapitanowie nie wiedzą, gdzie zapłacić',
    });
  }

  return pozycje;
}

/**
 * Ile meczów turnieju jest już rozstrzygniętych (wynik albo walkower).
 *
 * ZASTĄPIŁO `opoznienieWMinutach()`. Pulpit w dniu turnieju mówił „Opóźnienie:
 * +40 min" i proponował „Przesuń resztę", licząc obsuwę z godzin w terminarzu.
 * Decyzja właściciela z 2026-11-08: turniejem steruje KLIKANIE organizatora,
 * nie zegar. Godziny w terminarzu na amatorskim turnieju rozjeżdżają się od
 * pierwszego meczu, więc komunikat o spóźnieniu był szumem, a nie informacją.
 * Postęp „rozegrane X z Y" mówi prawdę niezależnie od tego, co pokazuje zegar.
 */
export function postepTurnieju(
  mecze: readonly Pick<TurniejMecz, 'status'>[],
): { rozegrane: number; wszystkie: number } {
  const rozegrane = mecze.filter((m) => m.status === 'zakonczony' || m.status === 'walkower').length;
  return { rozegrane, wszystkie: mecze.filter((m) => m.status !== 'odwolany').length };
}

/**
 * Mecze, w które organizator może teraz wpisać wynik: obie drużyny znane,
 * mecz jeszcze nierozstrzygnięty. Najpierw te w toku, potem po NUMERZE
 * meczu, nie po godzinie: kolejność gry na boisku i tak ustala organizator.
 */
export function meczeDoWpisania<T extends Pick<TurniejMecz, 'status' | 'numer' | 'druzynaAId' | 'druzynaBId'>>(
  mecze: readonly T[],
): T[] {
  return mecze
    .filter((m) => (m.status === 'zaplanowany' || m.status === 'trwa') && m.druzynaAId && m.druzynaBId)
    .sort((a, b) => (a.status === 'trwa' ? 0 : 1) - (b.status === 'trwa' ? 0 : 1) || a.numer - b.numer);
}

/**
 * Czy organizator może kliknąć „Rozpocznij turniej". Warunkiem jest gotowy
 * terminarz i stan przed startem. Data i godzina startu NIE są sprawdzane:
 * turniej zaczyna się, kiedy organizator tak zdecyduje.
 */
export function mozeRozpoczacTurniej(
  t: Pick<Turniej, 'status'>,
  mecze: readonly unknown[],
): boolean {
  return (t.status === 'zapisy' || t.status === 'zamkniete_zapisy') && mecze.length > 0;
}

/**
 * „Centrum dowodzenia" w dniu turnieju na komputerze (2026-11-21): co trwa,
 * co następne, co już rozegrane i czy coś czeka na decyzję. Panel na
 * telefonie pokazuje to samo jako jedną listę terminarza; od `lg` te same
 * dane stoją obok siebie, żeby organizator przy laptopie nie przełączał
 * zakładek co mecz.
 *
 * Czyste: „teraz" przychodzi z zewnątrz, jak w reszcie tego pliku.
 *
 * BEZ „OPÓŹNIENIA" (decyzja właściciela z 2026-11-08, patrz `postepTurnieju`).
 * Jedyne, co tu wynika z zegara, to wskazanie meczu, który WEDŁUG PLANU już
 * powinien grać, a nikt go nie rozpoczął. To pytanie o decyzję („rozpocząć?"),
 * nie wyrzut o obsuwę, i znika przy pierwszym trwającym meczu.
 */
export interface CentrumTurnieju<T> {
  /** Mecze w toku (zwykle jeden; przy kilku arenach więcej). */
  naZywo: T[];
  /** Kolejne mecze do rozegrania, po terminie, bez wolnych losów. */
  najblizsze: T[];
  /** Ostatnio rozstrzygnięte, od najświeższego. */
  ostatnie: T[];
  /** Ile rozstrzygniętych łącznie (do „Wszystkie rozegrane (n)"). */
  liczbaRozegranych: number;
  /** Ile nierozegranych łącznie (do „Cały terminarz (n)"). */
  liczbaDoRozegrania: number;
  /** Mecz, który według planu już powinien trwać, gdy nic nie trwa. */
  zaleglyStart: T | null;
  /**
   * Mecz do rozpoczęcia TERAZ: pierwszy gotowy (obie drużyny znane) na
   * wolnej arenie. `null`, gdy wszystkie areny grają. Przy jednej hali
   * i meczu w toku „Rozpocznij” przy następnym meczu tylko myliło: nie da
   * się zacząć drugiego meczu na zajętym boisku.
   */
  doRozpoczecia: T | null;
  /**
   * Mecze w toku dwa razy dłużej niż czas gry: prawie zawsze ktoś zapomniał
   * kliknąć „Zakończ mecz”. Ten sam próg, przy którym `czasGry()` przestaje
   * pokazywać zegar.
   */
  przeciagniete: T[];
}

type MeczCentrum = Pick<
  TurniejMecz,
  'status' | 'numer' | 'zaplanowanyAt' | 'zakonczonyAt' | 'druzynaAId' | 'druzynaBId' | 'arenaId' | 'rozpoczetyAt' | 'czasGryMin'
> & Partial<Pick<TurniejMecz, 'faza'>>;

export function centrumTurnieju<T extends MeczCentrum>(
  mecze: readonly T[],
  teraz: Date,
  opcje: { najblizsze?: number; ostatnie?: number; liczbaAren?: number; czasMeczuMin?: number; czasMeczuPucharMin?: number } = {},
): CentrumTurnieju<T> {
  // Wolny los (171): nikt w nim nie gra, więc nie jest ani następnym meczem,
  // ani wynikiem. Ta sama reguła co na stronie publicznej.
  const prawdziwe = mecze.filter((m) => !(m.status === 'walkower' && (!m.druzynaAId || !m.druzynaBId)));
  const naZywo = prawdziwe.filter((m) => m.status === 'trwa').sort(porownajTerminMeczu);
  const doRozegrania = prawdziwe.filter((m) => m.status === 'zaplanowany').sort(porownajTerminMeczu);
  const rozegrane = prawdziwe
    .filter((m) => m.status === 'zakonczony' || m.status === 'walkower')
    // Od NAJŚWIEŻSZEGO zakończenia, nie od godziny w planie: „Popraw” jest
    // dla meczu, który właśnie wpisano, a ten bywa rozegrany poza kolejnością.
    .sort((a, b) => (b.zakonczonyAt ?? b.zaplanowanyAt ?? '').localeCompare(a.zakonczonyAt ?? a.zaplanowanyAt ?? '')
      || b.numer - a.numer);

  const pierwszyGotowy = doRozegrania.find((m) => m.druzynaAId && m.druzynaBId);
  const zaleglyStart = naZywo.length === 0 && pierwszyGotowy?.zaplanowanyAt
    && new Date(pierwszyGotowy.zaplanowanyAt).getTime() <= teraz.getTime()
    ? pierwszyGotowy
    : null;

  const zajeteAreny = new Set(naZywo.map((m) => m.arenaId).filter(Boolean));
  const wolnaArena = naZywo.length < Math.max(1, opcje.liczbaAren ?? 1);
  const doRozpoczecia = wolnaArena
    ? doRozegrania.find((m) => m.druzynaAId && m.druzynaBId && !(m.arenaId && zajeteAreny.has(m.arenaId))) ?? null
    : null;

  // Próg „trwa za długo” = dwa czasy gry TEGO meczu (200: mecz może mieć własny).
  const prog = (m: T) => czasGryMeczu(m, { czasMeczuMin: opcje.czasMeczuMin ?? 0, czasMeczuPucharMin: opcje.czasMeczuPucharMin }) * 2 * 60_000;
  const przeciagniete = naZywo.filter((m) =>
    prog(m) > 0 && m.rozpoczetyAt && teraz.getTime() - new Date(m.rozpoczetyAt).getTime() > prog(m));

  return {
    doRozpoczecia,
    przeciagniete,
    naZywo,
    najblizsze: doRozegrania.slice(0, opcje.najblizsze ?? 4),
    ostatnie: rozegrane.slice(0, opcje.ostatnie ?? 4),
    liczbaRozegranych: rozegrane.length,
    liczbaDoRozegrania: doRozegrania.length,
    zaleglyStart,
  };
}

function porownajTerminMeczu(a: MeczCentrum, b: MeczCentrum): number {
  if (a.zaplanowanyAt && b.zaplanowanyAt && a.zaplanowanyAt !== b.zaplanowanyAt) {
    return a.zaplanowanyAt < b.zaplanowanyAt ? -1 : 1;
  }
  if (a.zaplanowanyAt && !b.zaplanowanyAt) return -1;
  if (!a.zaplanowanyAt && b.zaplanowanyAt) return 1;
  return a.numer - b.numer;
}

/**
 * Mecze o tej samej godzinie co `pierwszy` (2026-12-03, Luboń: trzy boiska
 * grają równolegle). Tablica pokazywała jeden „Następny mecz” na całą
 * szerokość, a dwa pozostałe z tej samej godziny spadały na listę
 * „Kolejne mecze”, jakby grały później. Bez godziny w planie: sam `pierwszy`.
 */
export function meczeTejSamejGodziny<T extends Pick<TurniejMecz, 'id' | 'zaplanowanyAt' | 'druzynaAId' | 'druzynaBId'>>(
  najblizsze: readonly T[],
  pierwszy: T | undefined,
): T[] {
  if (!pierwszy) return [];
  if (!pierwszy.zaplanowanyAt) return [pierwszy];
  const godzina = new Date(pierwszy.zaplanowanyAt).getTime();
  return najblizsze.filter((m) => m.id === pierwszy.id
    || (!!m.zaplanowanyAt && new Date(m.zaplanowanyAt).getTime() === godzina && !!m.druzynaAId && !!m.druzynaBId));
}

/**
 * Mecz, który już trwa tam, gdzie ma się zacząć `m`. Przy jednym boisku każdy
 * trwający; przy kilku tylko ten z tym samym boiskiem (bez wpisanego boiska
 * nie wiadomo, więc nie pytamy).
 */
export function meczNaTymSamymBoisku<T extends Pick<TurniejMecz, 'id' | 'status' | 'arenaId'>>(
  m: Pick<TurniejMecz, 'id' | 'arenaId'>, mecze: readonly T[], liczbaAren: number,
): T | undefined {
  return mecze.find((x) => x.id !== m.id && x.status === 'trwa' && (liczbaAren <= 1 || (!!m.arenaId && x.arenaId === m.arenaId)));
}

/**
 * „Na »Boisko 1« trwa M1. Zakończyć go?”. Remis w meczu pucharowym potrzebuje
 * karnych, więc wtedy zamiast końca jednym dotknięciem jest przejście do M1.
 */
export function pytanieOZajeteBoisko(
  m: Pick<TurniejMecz, 'numer'>,
  trwajacy: Pick<TurniejMecz, 'numer' | 'faza' | 'wynikA' | 'wynikB'>,
  boisko?: string,
): OpcjePotwierdzenia & { doDokonczenia: boolean } {
  const doDokonczenia = wymaganeKarne(trwajacy.faza, trwajacy.wynikA, trwajacy.wynikB);
  return {
    doDokonczenia,
    tytul: `Na ${boisko ? `„${boisko}”` : 'boisku'} trwa M${trwajacy.numer}. Zakończyć go?`,
    konsekwencje: doDokonczenia
      ? [`W M${trwajacy.numer} jest remis ${trwajacy.wynikA}:${trwajacy.wynikB}, trzeba wpisać karne`]
      : [`Wynik M${trwajacy.numer} ${trwajacy.wynikA}:${trwajacy.wynikB} trafi do tabeli`, 'Pomyłkę poprawisz na stronie meczu'],
    potwierdzLabel: doDokonczenia ? `Wpisz karne w M${trwajacy.numer}` : `Zakończ M${trwajacy.numer} i zacznij M${m.numer}`,
    akcjaDodatkowaLabel: `Zacznij M${m.numer} mimo to`,
  };
}
