// Etykiety statusów, formatów i faz turnieju — jedno miejsce, żeby ta sama
// wartość bazy nie doczekała się dwóch różnych podpisów w dwóch komponentach.
// Wzorem `lib/teamLabels.ts` i `lib/tournamentLabels.ts` (usunięte razem ze
// starym modułem — to jest ich duchowy następca, inny kształt danych).

import { plural, withCount } from './plural';
import { PLAKIETKA_KOMPLET } from './komplet';
import { chwilaWPolsce, terazWPolsce } from '@/lib/czasPolski';
import { czasGryMeczu } from '@/lib/zegarMeczu';
import { czyLiga } from '@/lib/rodzajTurnieju';
import { stawkaMeczuOMiejsce } from '@/lib/turniejFormat';
import { linkDojazdu } from '@/lib/utils';
import type { DruzynaStatus, MeczFaza, MeczStatus, TurniejFormat, TurniejStatus, Turniej, TurniejMecz, TurniejGrupa, TurniejPrzerwa, TurniejZdarzenie, SezonLigi, TurniejWidocznosc, TurniejOsoba } from '@/types';

export const STATUS_TURNIEJU: Record<TurniejStatus, { label: string; ton: string }> = {
  szkic:            { label: 'W przygotowaniu', ton: 'bg-slate-100 text-slate-600' },
  zapisy:           { label: 'Trwają zapisy',   ton: 'bg-primary-50 text-primary-700' },
  // Ten sam szary i to samo znaczenie co „Zapisy zamknięte" przy meczu
  // (`lib/stanZapisow.ts`, migracja `141`) — „ta droga jest zamknięta, nic
  // się nie zepsuło", nie czerwień („coś poszło źle") ani błękit (zajęty przez
  // „wymaga akceptacji" i komplet). Patrz AGENTS.md, sekcja o kolorystyce.
  zamkniete_zapisy: { label: 'Zapisy zamknięte', ton: 'bg-slate-100 text-slate-600' },
  trwa:             { label: 'Trwa',             ton: 'bg-primary-50 text-primary-700' },
  zakonczony:       { label: 'Zakończony',       ton: 'bg-slate-100 text-slate-600' },
  odwolany:         { label: 'Odwołany',         ton: 'bg-red-50 text-red-600' },
};

/**
 * Które drużyny ZAJMUJĄ MIEJSCE w turnieju.
 *
 * Powstało, bo trzy miejsca liczyły to na trzy sposoby: kafelek na liście brał
 * WSZYSTKIE wiersze (więc drużyna odrzucona dalej zajmowała slot i blokowała
 * zapisy), pulpit organizatora liczył wyłącznie `przyjeta` (więc pokazywał
 * zero przy jednej czekającej), a `przyjmujeZgloszenia()` znów wszystkie.
 * Organizator widział przez to dwie różne liczby na dwóch ekranach.
 *
 * Miejsce zajmuje drużyna przyjęta ORAZ czekająca na decyzję: dopóki
 * organizator nie odpowie, ta druga ma prawo do slotu. Odrzucona i wycofana
 * nie zajmują nic. To jest cała reguła.
 */
/**
 * Jak nazwać to, co zawodnik zdobywa. W koszykówce i siatkówce nie ma goli,
 * a nagłówek „Najwięcej goli" nad tabelą koszykarskiej ligi jest tym rodzajem
 * szczegółu, po którym ludzie zakładają, że aplikacja jest do piłki i tylko
 * udaje inne sporty. Zgłoszone z audytu UX.
 *
 * Siatkówka łapie się przez prefiks, bo `FOCUS_SPORTS` ma osobno „siatkówkę"
 * i „siatkówkę plażową", a obie liczą punkty.
 */
export function etykietaZdobyczy(sport: string): {
  naglowek: string;
  kolumna: string;
  puste: string;
} {
  const punkty = sport === 'koszykówka' || sport.startsWith('siatkówka');
  return punkty
    ? { naglowek: 'Najwięcej punktów', kolumna: 'Punkty', puste: 'Jeszcze nikt nie zdobył punktu.' }
    : { naglowek: 'Najwięcej goli', kolumna: 'Gole', puste: 'Jeszcze nikt nie strzelił.' };
}

/**
 * Czym sport turnieju liczy wynik i czy ma bramkarza. Jedno miejsce dla
 * tekstów, które bez tego mówiłyby o golach na turnieju siatkówki
 * (2026-12-05: plakat Mikołajkowego Turnieju Siatkówki obiecywał „każdy gol
 * od razu w Twoim telefonie”).
 *
 * - `gole`: piłka nożna, futsal i reszta sportów zdarzeniowych,
 * - `punkty`: koszykówka (punkty 1/2/3 ze strzelcem),
 * - `sety`: siatkówka i plażówka, wynik z setów, bez zdarzeń i bez strzelców.
 */
export type RodzajWyniku = 'gole' | 'punkty' | 'sety';

export function rodzajWyniku(sport: string | null | undefined): RodzajWyniku {
  const s = sport ?? '';
  if (s.startsWith('siatkówka')) return 'sety';
  if (s === 'koszykówka') return 'punkty';
  return 'gole';
}

/** „Najlepszy bramkarz” ma sens tylko tam, gdzie jest bramka. */
export function maBramkarza(sport: string | null | undefined): boolean {
  return rodzajWyniku(sport) === 'gole';
}

/** Co z turnieju trafi do profilu gracza po „To ja”. W siatkówce nie ma
 *  goli, kartek ani punktów zawodnika, zostaje sam udział w turnieju. */
export function coTrafiDoProfilu(sport: string | null | undefined): string {
  switch (rodzajWyniku(sport)) {
    case 'sety': return 'Ten turniej pojawi się w Twoim profilu';
    case 'punkty': return 'Punkty z tego turnieju trafią do Twojego profilu';
    default: return 'Gole i kartki z tego turnieju trafią do Twojego profilu';
  }
}

/** Opis roli prowadzącego mecze w panelu organizatora. */
export function opisRoliProwadzacego(sport: string | null | undefined): string {
  const co = {
    gole: 'prowadzą zegar, wpisują gole, kartki i wynik',
    punkty: 'prowadzą zegar, wpisują punkty i wynik',
    sety: 'wpisują punkty i wyniki setów',
  }[rodzajWyniku(sport)];
  return `Obsługują stolik: startują mecze, ${co}. Nie zmieniają ustawień, drużyn ani terminarza.`;
}

/**
 * Podpis wiersza „Współorganizatorzy”: sama liczba, jedna linia. Imiona i opis
 * ról są po rozwinięciu.
 */
export function podpisWspolorganizatorow(osoby: readonly Pick<TurniejOsoba, 'mozeEdytowac' | 'mozeProwadzic'>[]): string {
  const wspol = osoby.filter((o) => o.mozeEdytowac).length;
  const wyniki = osoby.filter((o) => !o.mozeEdytowac && o.mozeProwadzic).length;
  if (wspol + wyniki === 0) return 'Dodaj kogoś do pomocy';
  const razem = withCount(wspol + wyniki, 'osoba', 'osoby', 'osób');
  if (wyniki === 0) return razem;
  return wspol === 0 ? `${razem}, tylko do wyników` : `${razem}, w tym ${wyniki} tylko do wyników`;
}

/**
 * Czy drużyna zajmuje miejsce w turnieju. WYŁĄCZNIE przyjęta.
 *
 * Do 2026-09-22 liczyły się także zgłoszenia czekające na decyzję, żeby
 * publiczna karta i pulpit organizatora nie pokazywały w tej samej chwili
 * dwóch różnych liczb. Spójność została, ale ceną było kłamstwo w drugą
 * stronę: kapitan czytał „6 z 8" i nie miał jak odróżnić turnieju prawie
 * pełnego od takiego, w którym przyjęta jest jedna drużyna, a pięć czeka.
 * W skrajnym przypadku turniej wyglądał na zamknięty, choć organizator nie
 * przyjął jeszcze nikogo. Spójność bierzemy teraz z drugiej strony: obie
 * powierzchnie liczą przyjęte, a czekające pokazują OSOBNYM wierszem.
 *
 * Z tego wynika też, co znaczy `max_druzyn`: limit PRZYJĘTYCH, nie limit
 * zgłoszeń. Bramka `przyjmujeZgloszenia()` używa tej samej liczby, bo licznik
 * mówiący „jest miejsce" przy formularzu, który odmawia, jest gorszy niż
 * jedno i drugie osobno.
 */
export function zajmujeMiejsce(status: DruzynaStatus): boolean {
  return status === 'przyjeta';
}

/** Zgłoszenia czekające na decyzję organizatora. Liczone osobno od tych,
 *  które już są w turnieju — patrz `zajmujeMiejsce()`. */
export function liczCzekajaceZgloszenia(
  druzyny: readonly { status: DruzynaStatus }[],
): number {
  return druzyny.filter((d) => d.status === 'zgloszona').length;
}

export function liczDruzynyWTurnieju(
  druzyny: readonly { status: DruzynaStatus }[],
): number {
  return druzyny.filter((d) => zajmujeMiejsce(d.status)).length;
}

export const STATUS_DRUZYNY: Record<DruzynaStatus, { label: string; ton: string }> = {
  // Niebieski jak wszędzie w tej apce: „wymaga akceptacji uczestnictwa"
  // (organizator ma decyzję do podjęcia), nie inny odcień znaczenia.
  zgloszona: { label: 'Czeka na przyjęcie', ton: 'bg-blue-50 text-blue-600' },
  przyjeta:  { label: 'W turnieju',         ton: 'bg-primary-50 text-primary-700' },
  rezerwa:   { label: 'Rezerwa',            ton: 'bg-slate-100 text-slate-600' },
  odrzucona: { label: 'Nieprzyjęta',        ton: 'bg-slate-100 text-slate-600' },
  wycofana:  { label: 'Wycofana',           ton: 'bg-slate-100 text-slate-600' },
};

export const STATUS_MECZU: Record<MeczStatus, { label: string; ton: string }> = {
  zaplanowany: { label: 'Zaplanowany', ton: 'bg-slate-100 text-slate-500' },
  // Zielony jak licznik meczów w dolnej nawigacji: to STAN, nie zdarzenie
  // wymagające reakcji — nie błękit (zajęty przez „wymaga akceptacji").
  trwa:        { label: 'Na żywo',     ton: 'bg-primary-50 text-primary-700' },
  zakonczony:  { label: 'Zakończony',  ton: 'bg-slate-100 text-slate-500' },
  walkower:    { label: 'Walkower',    ton: 'bg-slate-100 text-slate-500' },
  odwolany:    { label: 'Odwołany',    ton: 'bg-red-50 text-red-600' },
};

export const FORMAT_LABEL: Record<TurniejFormat, string> = {
  grupy_puchar: 'Grupy → puchar',
  grupy_finalowa: 'Grupy → grupa finałowa',
  puchar:       'Puchar',
  // Not „Liga”: that word means a season (`czyLiga`), this is a system of play.
  liga:         'Każdy z każdym',
};

export const FORMAT_OPIS: Record<TurniejFormat, string> = {
  grupy_puchar: 'Drużyny grają najpierw w grupach, dwie najlepsze z każdej awansują do drabinki pucharowej.',
  grupy_finalowa: 'Drużyny grają najpierw w grupach, zwycięzcy grup grają potem każdy z każdym w grupie finałowej, która ustala podium.',
  puchar:       'Od razu drabinka pucharowa, przegrana kończy udział w turnieju.',
  liga:         'Bez drabinki: każda drużyna gra z każdą i liczy się tylko tabela.',
};

/** Fazy pucharowe, czyli wszystko poza grupą i ligą. Używane do rozstrzygnięcia,
 *  czy turniej formatu „grupy → puchar" ma już drabinkę. */
const FAZY_PUCHAROWE: ReadonlySet<MeczFaza> = new Set<MeczFaza>([
  '1/32', '1/16', '1/8', 'cwierc', 'polfinal', 'o_3_miejsce', 'final',
]);

export function maDrabinke(mecze: readonly { faza: MeczFaza }[]): boolean {
  return mecze.some((m) => FAZY_PUCHAROWE.has(m.faza));
}

export const FAZA_LABEL: Record<MeczFaza, string> = {
  grupa:        'Faza grupowa',
  liga:         'Liga',
  '1/32':       '1/32 finału',
  '1/16':       '1/16 finału',
  '1/8':        '1/8 finału',
  cwierc:       'Ćwierćfinał',
  polfinal:     'Półfinał',
  o_miejsce:    'Mecz o miejsce',
  o_3_miejsce:  'Mecz o 3. miejsce',
  final:        'Finał',
};

/** Zdanie po ludzku pod nazwą formatu w kreatorze i na stronie turnieju. */
export function opisFormatu(t: Pick<Turniej, 'format'> & Partial<Pick<Turniej, 'awansujeZGrupy'>>, liczbaDruzyn: number): string {
  const baza = FORMAT_OPIS[t.format];
  // The generic text promises two teams per group; a tournament set to one
  // said something untrue to every team that came second (2026-12-28).
  if (t.format === 'grupy_puchar' && t.awansujeZGrupy === 1) {
    return 'Drużyny grają najpierw w grupach, zwycięzca każdej awansuje do drabinki pucharowej.';
  }
  if (t.format === 'liga') {
    // No accepted teams yet: "0 drużyn gra między sobą" said nothing (audit J4).
    if (liczbaDruzyn <= 0) return baza;
    // Czasownik idzie za liczbą: „4 drużyny grają”, „6 drużyn gra” (audyt
    // Lovable, J4: było „4 drużyny gra”).
    return `${baza} ${odmienDruzyny(liczbaDruzyn)} ${plural(liczbaDruzyn, 'gra', 'grają', 'gra')} między sobą.`;
  }
  return baza;
}

export function odmienDruzyny(n: number): string {
  return withCount(n, 'drużyna', 'drużyny', 'drużyn');
}

// Rzeczownik męskoosobowy — ta sama odmiana co „gracz" (`EventBrowseCard.tsx`):
// 1 zawodnik, 2-4 zawodnicy, 5+/12-14 zawodników.
export function odmienZawodnikow(n: number): string {
  return withCount(n, 'zawodnik', 'zawodnicy', 'zawodników');
}

// ---------------------------------------------------------------------------
// Termin i stan — czyste funkcje, bo obie odpowiadają na pytania zadawane
// w kilku miejscach naraz i obie łatwo policzyć inaczej w każdym z nich.
// ---------------------------------------------------------------------------

/**
 * Godzina bez sekund. `turnieje.godzina_startu` to kolumna `time`, którą
 * PostgREST oddaje jako `"10:00:00"` — wypisana wprost pokazywała użytkownikowi
 * sekundy, których nikt nigdy nie ustawił.
 */
export function bezSekund(godzina: string): string {
  return godzina.slice(0, 5);
}

/**
 * Jeden format terminu dla całego modułu: „śr, 16 września, 18:00", a dla
 * najbliższych dni „Dziś, 18:00" / „Jutro, 18:00".
 *
 * Powstała, bo to samo wydarzenie pokazywało się w trzech zapisach naraz:
 * „środa, 9 września" (lista), „środa, 16 września · 10:00:00" (turniej)
 * i „Środa 16.09, 18:00" (karta meczu). Data przeczytana trzy razy inaczej
 * każe czytającemu sprawdzać, czy to na pewno ten sam mecz.
 *
 * `dzisiaj` wstrzykiwalne — inaczej test „Dziś" przechodziłby tylko w dniu,
 * w którym go napisano.
 */
/** Termin meczu z `zaplanowany_at` (chwila w UTC) zapisany po polsku,
 *  w czasie polskim. Jedyna droga od kolumny do ekranu: patrz `chwilaWPolsce()`. */
export function etykietaTerminuMeczu(iso: string, dzisiaj: Date = new Date()): string {
  const { data, godzina } = chwilaWPolsce(iso);
  return etykietaTerminu(data, godzina, dzisiaj);
}

/** Termin meczu na kafelku terminarza, w dwóch kawałkach: dzień skrótem
 *  („Dziś”, „Jutro”, „sob. 28 lis”) i godzina („08:30”). Kafelek pokazuje je
 *  osobno, tak jak zwykła karta meczu (`EventBrowseCard`): godzina na
 *  zielonej plakietce, dzień obok. */
export function terminMeczuNaKarcie(iso: string, dzisiaj: Date = new Date()): { dzien: string; godzina: string } {
  const { data, godzina } = chwilaWPolsce(iso);
  const dzien = new Date(`${data}T00:00:00`);
  const doPolnocy = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const roznicaDni = Math.round((doPolnocy(dzien) - doPolnocy(dzisiaj)) / 86_400_000);
  const nazwaDnia = ['niedz.', 'pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.'][dzien.getDay()];
  const miesiace = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
  const dzienTekst =
    roznicaDni === 0 ? 'Dziś'
      : roznicaDni === 1 ? 'Jutro'
      : roznicaDni === -1 ? 'Wczoraj'
      : `${nazwaDnia} ${dzien.getDate()} ${miesiace[dzien.getMonth()]}`;
  return { dzien: dzienTekst, godzina: bezSekund(godzina) };
}

/** Short term for a card overline: "Dziś, 10:00", "27 wrz, 10:00". The full
 *  "niedz. 27 września, 10:00" did not fit one line next to the status on a
 *  phone (owner, 2026-12-05); the weekday is on the tournament page. */
export function etykietaTerminuKrotka(data: string, godzina?: string, dzisiaj: Date = new Date()): string {
  const dzien = new Date(`${data}T00:00:00`);
  if (Number.isNaN(dzien.getTime())) return etykietaTerminu(data, godzina, dzisiaj);
  const doPolnocy = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const roznicaDni = Math.round((doPolnocy(dzien) - doPolnocy(dzisiaj)) / 86_400_000);
  const miesiace = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
  const dataTekst =
    roznicaDni === 0 ? 'Dziś'
      : roznicaDni === 1 ? 'Jutro'
      : roznicaDni === -1 ? 'Wczoraj'
      : `${dzien.getDate()} ${miesiace[dzien.getMonth()]}`;
  return godzina ? `${dataTekst}, ${bezSekund(godzina)}` : dataTekst;
}

export function etykietaTerminu(
  data: string,
  godzina?: string,
  dzisiaj: Date = new Date(),
): string {
  const dzien = new Date(`${data}T00:00:00`);
  if (Number.isNaN(dzien.getTime())) return godzina ? `${data}, ${bezSekund(godzina)}` : data;

  const doPolnocy = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const roznicaDni = Math.round((doPolnocy(dzien) - doPolnocy(dzisiaj)) / 86_400_000);

  const nazwaDnia = ['niedz.', 'pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.'][dzien.getDay()];
  const miesiace = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
                    'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  const dataTekst =
    roznicaDni === 0 ? 'Dziś'
      : roznicaDni === 1 ? 'Jutro'
      : roznicaDni === -1 ? 'Wczoraj'
      : `${nazwaDnia} ${dzien.getDate()} ${miesiace[dzien.getMonth()]}`;

  return godzina ? `${dataTekst}, ${bezSekund(godzina)}` : dataTekst;
}

/**
 * Dzień startu minął, a kolumna dalej mówi `zapisy` (2026-12-05, przegląd
 * właściciela: turniej z 27 września wisiał na liście jako „Trwają zapisy”).
 * Kolumnę zmienia organizator ręcznie, więc turniej, którego nikt nie
 * przesunął ani nie odwołał, zostawał otwarty na zawsze. Dzień liczony
 * w Polsce, bo serwer renderuje w UTC.
 */
export function terminMinal(
  t: Pick<Turniej, 'status'> & { dataStartu?: string },
  teraz: Date = new Date(),
): boolean {
  return t.status === 'zapisy' && !!t.dataStartu && t.dataStartu < terazWPolsce(teraz).data;
}

/** Every place is taken. Unknown count or limit is not full. */
export function pelnaLista(t: { maxDruzyn?: number; liczbaDruzyn?: number }): boolean {
  return !!t.maxDruzyn && (t.liczbaDruzyn ?? 0) >= t.maxDruzyn;
}

export interface StanTurnieju {
  label: string;
  ton: string;
  /** Drugi wiersz na karcie — `undefined`, gdy nie ma nic konkretnego do dodania. */
  szczegol?: string;
}

/**
 * Stan turnieju liczony z TERMINARZA, nie z samej kolumny `status`.
 *
 * SKĄD TO. `turnieje.status` zmienia organizator ręcznie i nikt tego za niego
 * nie robi — więc turniej sprzed tygodnia, w którym rozegrano wszystkie mecze,
 * nadal miał plakietkę „Trwa". Cztery turnieje na liście wyglądały wtedy
 * identycznie, choć jeden czekał na finał, a drugi skończył się dawno.
 * Kolumna dalej rządzi tam, gdzie niesie decyzję organizatora (szkic, odwołany,
 * zamknięte zapisy) — terminarz dokłada to, czego kolumna nie wie.
 */
export function stanTurnieju(
  t: Pick<Turniej, 'status' | 'dataStartu' | 'dataKonca' | 'zapisyDo' | 'format'> & { maxDruzyn?: number; liczbaDruzyn?: number },
  mecze: readonly { status: string; zaplanowanyAt?: string; faza: MeczFaza }[],
  dzisiaj: Date = new Date(),
): StanTurnieju {
  if (t.status === 'odwolany') return { label: 'Odwołany', ton: 'bg-red-50 text-red-600' };
  if (t.status === 'szkic') return { label: 'W przygotowaniu', ton: 'bg-slate-100 text-slate-600' };
  // Before the `zapisyDo` rule: a past start says more than a past deadline.
  // Only without any played or live match: then the event did take place and
  // the rest of this function tells its real state.
  if (terminMinal(t, dzisiaj) && !mecze.some((m) => m.status !== 'zaplanowany')) {
    return {
      label: 'Termin minął',
      ton: 'bg-slate-100 text-slate-600',
      szczegol: `Start był ${etykietaTerminu(t.dataStartu, undefined, dzisiaj).toLowerCase()}`,
    };
  }
  // Full (owner, 2026-12-25): „Trwają zapisy" stood next to „10/10 drużyn",
  // while `przyjmujeZgloszenia()` already refused. The column stays `zapisy`,
  // so a withdrawn team reopens registration by itself. Full also WINS over
  // closed registration (same day): 24/24 closed by hand and 10/10 left open
  // are one situation for the reader. Matches keep the opposite order
  // (`lib/stanZapisow.ts`), because a full match still has a waiting list.
  const pelny = pelnaLista(t);
  if (t.status === 'zapisy' && pelny) {
    return {
      label: 'Komplet',
      ton: PLAKIETKA_KOMPLET,
      szczegol: `Start ${etykietaTerminu(t.dataStartu, undefined, dzisiaj).toLowerCase()}`,
    };
  }
  // PO TERMINIE ZAPISÓW zapisy są zamknięte, choć kolumna dalej mówi
  // `zapisy` (organizator nic nie kliknął, termin minął sam). Do 2026-11-11
  // strona pokazywała wtedy naraz „Trwają zapisy", „Zostało 1 miejsce"
  // i „Zapisy zamknięte" (audyt 6 i 7, turniej w Luboniu), choć sam formularz
  // `/zglos` poprawnie odmawiał. Ta sama reguła co `przyjmujeZgloszenia()`.
  if (t.status === 'zapisy' && t.zapisyDo && new Date(t.zapisyDo).getTime() <= dzisiaj.getTime()) {
    return {
      label: 'Zapisy zamknięte',
      ton: 'bg-slate-100 text-slate-600',
      szczegol: `Start ${etykietaTerminu(t.dataStartu, undefined, dzisiaj).toLowerCase()}`,
    };
  }
  if (t.status === 'zapisy') {
    // KONKRETNA DATA BIJE CZASOWNIK. Sam fakt, że zapisy trwają, mówi tylko,
    // że drzwi są otwarte; termin graniczny mówi, ile zostało czasu, i to jest
    // jedyny powód, żeby kapitan zgłosił drużynę dziś, a nie kiedyś.
    const doKiedy = t.zapisyDo && new Date(t.zapisyDo).getTime() > dzisiaj.getTime()
      ? etykietaTerminu(t.zapisyDo.slice(0, 10), undefined, dzisiaj).toLowerCase()
      : null;
    return {
      label: doKiedy ? `Zapisy do ${doKiedy}` : 'Trwają zapisy',
      ton: 'bg-primary-50 text-primary-700',
      szczegol: `Start ${etykietaTerminu(t.dataStartu, undefined, dzisiaj).toLowerCase()}`,
    };
  }

  const rozegrane = mecze.filter((m) => m.status === 'zakonczony' || m.status === 'walkower');
  const zostalo = mecze.filter((m) => m.status !== 'zakonczony' && m.status !== 'walkower');
  const naZywo = mecze.find((m) => m.status === 'trwa');

  if (naZywo) return { label: 'Na żywo', ton: 'bg-primary-50 text-primary-700', szczegol: 'Mecz w toku' };

  // Komplet rozegrany to koniec, choćby kolumna twierdziła inaczej — ALE
  // wyłącznie wtedy, gdy format nie jest jeszcze nikomu winien meczów.
  //
  // Przy „grupy → puchar" ten warunek trafiał w moment tuż PO fazie grupowej:
  // wszystkie istniejące mecze były rozegrane, bo drabinka jeszcze nie
  // powstała. Publiczna strona ogłaszała wtedy „Zakończony" w chwili, w której
  // turniej dopiero wchodzi w najciekawszą część, a kapitanowie czytali koniec
  // przed ćwierćfinałem. Zgłoszone z audytu 5, na pełnym przejściu turnieju.
  const czekaNaDrabinke = t.format === 'grupy_puchar' && !maDrabinke(mecze);
  if (mecze.length > 0 && zostalo.length === 0 && !czekaNaDrabinke) {
    return { label: 'Zakończony', ton: 'bg-slate-100 text-slate-600' };
  }
  if (czekaNaDrabinke && zostalo.length === 0 && mecze.length > 0) {
    // Stan przejściowy z własną nazwą, nie udawany koniec i nie udawane
    // „trwa": organizator ma tu do wykonania krok, a widz ma wiedzieć,
    // że najciekawsze dopiero przed nim.
    return {
      label: 'Grupy rozegrane',
      ton: 'bg-primary-50 text-primary-700',
      szczegol: 'Czeka na drabinkę',
    };
  }
  if (t.status === 'zakonczony') return { label: 'Zakończony', ton: 'bg-slate-100 text-slate-600' };

  const najblizszy = zostalo
    .filter((m) => m.zaplanowanyAt)
    .sort((a, b) => a.zaplanowanyAt!.localeCompare(b.zaplanowanyAt!))[0];
  const szczegol = najblizszy?.zaplanowanyAt
    ? `${etykietaFazyMeczu({ ...najblizszy, grupaId: undefined })} ${etykietaTerminu(
        chwilaWPolsce(najblizszy.zaplanowanyAt).data,
        chwilaWPolsce(najblizszy.zaplanowanyAt).godzina,
        dzisiaj,
      ).toLowerCase()}`
    : undefined;

  if (t.status === 'zamkniete_zapisy') {
    return pelny
      ? { label: 'Komplet', ton: PLAKIETKA_KOMPLET, szczegol }
      : { label: 'Zapisy zamknięte', ton: 'bg-slate-100 text-slate-600', szczegol };
  }
  // A LEAGUE runs for months (2026-12-11): "Trwa" with the date of the
  // earliest unplayed match pointed at a postponed game from August. The
  // season has its own label and names the next round with a date still ahead.
  if (czyLiga(t)) {
    const k = biezacaKolejka(mecze, dzisiaj);
    const nastepny = zostalo
      .filter((m) => m.zaplanowanyAt && chwilaWPolsce(m.zaplanowanyAt).data >= terazWPolsce(dzisiaj).data)
      .sort((a, b) => a.zaplanowanyAt!.localeCompare(b.zaplanowanyAt!))[0];
    const kiedy = nastepny?.zaplanowanyAt
      ? etykietaTerminu(chwilaWPolsce(nastepny.zaplanowanyAt).data, undefined, dzisiaj).toLowerCase()
      : undefined;
    return {
      label: 'Sezon trwa',
      ton: 'bg-primary-50 text-primary-700',
      szczegol: nastepny && k ? `Kolejka ${k} ${kiedy}` : undefined,
    };
  }
  // `trwa` z niepustym terminarzem: rozróżniamy początek od końcówki, bo
  // „zostały dwa mecze" i „nic jeszcze nie rozegrano" to dla widza dwa różne
  // turnieje, a kolumna nazywa oba tak samo.
  if (rozegrane.length > 0 && zostalo.length <= 2) {
    return { label: 'Ostatnie mecze', ton: 'bg-primary-50 text-primary-700', szczegol };
  }
  return { label: 'Trwa', ton: 'bg-primary-50 text-primary-700', szczegol };
}

// ---------------------------------------------------------------------------
// Zapisy — plakat na stronie turnieju
// ---------------------------------------------------------------------------

export interface StanZapisow {
  /** Ile jeszcze drużyn wejdzie. Zero = komplet. */
  wolne: number;
  /** Zapełnienie 0–100, do paska. */
  procent: number;
  /** „Zostały 2 miejsca" / „Komplet drużyn" — zdanie, nie liczba. */
  miejscaLabel: string;
  /** „Zapisy do czwartku 16 października" albo `undefined`, gdy bez terminu. */
  terminLabel?: string;
  /** Czy termin już minął — zapisy zamknięte mimo wolnych miejsc. */
  poTerminie: boolean;
}

/**
 * Wszystko, co plakat mówi o zapisach, policzone raz i w jednym miejscu.
 *
 * Powód istnienia: „6/8 drużyn" to informacja, a „Zostały 2 miejsca · zapisy
 * do czwartku" to powód, żeby zgłosić drużynę DZIŚ. Ta sama różnica, którą
 * moduł meczowy rozstrzygnął dawno licznikiem miejsc i oknem zapisu.
 */
export function stanZapisowTurnieju(
  t: Pick<Turniej, 'maxDruzyn' | 'zapisyDo'>,
  liczbaDruzyn: number,
  teraz: Date = new Date(),
): StanZapisow {
  const wolne = Math.max(0, t.maxDruzyn - liczbaDruzyn);
  const procent = t.maxDruzyn > 0
    ? Math.min(100, Math.round((liczbaDruzyn / t.maxDruzyn) * 100))
    : 0;

  const poTerminie = !!t.zapisyDo && new Date(t.zapisyDo).getTime() <= teraz.getTime();

  return {
    wolne,
    procent,
    // Czasownik odmienia się razem z rzeczownikiem: „Zostało 1 miejsce",
    // „Zostały 2 miejsca", „Zostało 5 miejsc".
    // Po terminie nie zachęcamy do zgłoszenia: „Zostało 1 miejsce" obok
    // „Zapisy zamknięte" było sprzecznością (audyt 6/7). Zostaje sam stan.
    miejscaLabel: poTerminie && wolne > 0
      ? `${withCount(liczbaDruzyn, 'drużyna', 'drużyny', 'drużyn')} z ${t.maxDruzyn}`
      : wolne === 0
        ? 'Komplet drużyn'
        : `${plural(wolne, 'Zostało', 'Zostały', 'Zostało')} ${withCount(wolne, 'miejsce', 'miejsca', 'miejsc')}`,
    // Full: „Zapisy do czwartku" would invite to a closed door.
    terminLabel: t.zapisyDo && wolne > 0
      ? (poTerminie
          ? 'Zapisy zamknięte'
          : `Zapisy do ${etykietaTerminu(t.zapisyDo.slice(0, 10), undefined, teraz).toLowerCase()}`)
      : undefined,
    poTerminie,
  };
}

/**
 * Kolejność meczów na liście: po GODZINIE, a numer rozstrzyga tylko remis.
 * Numer mówi, w jakiej kolejności mecze powstały, a przy ręcznie ułożonym
 * harmonogramie (Luboń: mecz finałowy M24 o 14:10, zanim grupa C skończy)
 * to godzina mówi, co jest następne. Mecz bez godziny idzie na koniec.
 */
export function porownajTermin(
  a: Pick<TurniejMecz, 'zaplanowanyAt' | 'numer'>,
  b: Pick<TurniejMecz, 'zaplanowanyAt' | 'numer'>,
): number {
  if (a.zaplanowanyAt && b.zaplanowanyAt && a.zaplanowanyAt !== b.zaplanowanyAt) {
    return a.zaplanowanyAt < b.zaplanowanyAt ? -1 : 1;
  }
  if (a.zaplanowanyAt && !b.zaplanowanyAt) return -1;
  if (!a.zaplanowanyAt && b.zaplanowanyAt) return 1;
  return a.numer - b.numer;
}

/**
 * Przerwa przed meczem, gdy odstęp od poprzedniego jest wyraźnie dłuższy niż
 * zwykły slot (czas meczu + przerwa + 5 min zapasu). Zwraca godziny przerwy
 * w czasie polskim, np. { od: '12:40', do: '13:00' }; `poprzedni` to mecz
 * tuż przed nim na liście posortowanej `porownajTermin()`.
 */
export function przerwaPrzedMeczem(
  poprzedni: Pick<TurniejMecz, 'zaplanowanyAt' | 'czasGryMin'> & Partial<Pick<TurniejMecz, 'faza'>> | undefined,
  mecz: Pick<TurniejMecz, 'zaplanowanyAt'>,
  opcje: { czasMeczuMin: number; czasMeczuPucharMin?: number; przerwaMin: number },
): { od: string; do: string } | null {
  if (!poprzedni?.zaplanowanyAt || !mecz.zaplanowanyAt) return null;
  // Own duration of the previous match (migration 201) wins over the
  // tournament default: Suchy Las 9.01.2027 plays groups 10 min and the
  // knockout 12 min every 15 min, and the default produced a fake
  // "Przerwa 19:40–19:45" after every quarterfinal.
  const czasMin = czasGryMeczu(poprzedni, opcje);
  const koniecPoprzedniego = new Date(poprzedni.zaplanowanyAt).getTime() + czasMin * 60_000;
  const start = new Date(mecz.zaplanowanyAt).getTime();
  const slotMin = czasMin + opcje.przerwaMin;
  // Próg: slot + 2 min. Przy +5 znikał pięciominutowy odpoczynek zwycięzcy
  // grupy C przed ostatnim meczem w Luboniu (16:22–16:27, audyt 2026-11-18).
  if (start - new Date(poprzedni.zaplanowanyAt).getTime() <= (slotMin + 2) * 60_000) return null;
  const godzina = (ms: number) => chwilaWPolsce(new Date(ms).toISOString()).godzina.slice(0, 5);
  return { od: godzina(koniecPoprzedniego), do: godzina(start) };
}

/**
 * Podpis fazy na karcie i nagłówku meczu. Mecz grupowy mówi, KTÓREJ grupy
 * („Grupa A”), a mecz grupy finałowej nie udaje zwykłej fazy grupowej
 * („Grupa finałowa F”, audyt 2026-11-18, F3).
 */
/**
 * Grupa nazwana „T1”, „T2”… to TURA, nie grupa (turniej dzieci w Luboniu,
 * 5.12.2026: trzy tury po kolei, każda z własnymi drużynami i godzinami).
 * Znacznik w wierszu meczu zostaje krótki („T1”), a pełna etykieta mówi
 * „Tura 1”, nie „Grupa T1”.
 */
/**
 * Miejsce turnieju: ZAWSZE najpierw miasto, potem nazwa obiektu (decyzja
 * właściciela 2026-12-07: „Tarnowo Podgórne, Hala sportowa ZST”). Kibic
 * i kapitan pytają najpierw „gdzie, w jakim mieście”, a sama nazwa hali
 * spoza ich okolicy nic im nie mówi. Jedno miejsce dla listy, strony
 * turnieju, plakatu, instrukcji, zaproszeń i tekstu do udostępnienia.
 */
export function miejsceTurnieju(t: { miejsceNazwa?: string | null; miasto?: string | null }): string {
  return [t.miasto?.trim(), t.miejsceNazwa?.trim()].filter(Boolean).join(', ');
}

/**
 * Directions link for a tournament. The organiser often types only the venue
 * name ("Hala sportowa w Bezledach") with no pin and no address; the name with
 * the town is still enough for Google Maps. A town alone is not a destination.
 */
export function dojazdTurnieju(t: {
  lat?: number | null; lng?: number | null;
  miejsceAdres?: string | null; miejsceNazwa?: string | null; miasto?: string | null;
}): string | null {
  const zNazwy = t.miejsceNazwa?.trim()
    ? [t.miejsceNazwa.trim(), t.miasto?.trim()].filter(Boolean).join(', ')
    : null;
  return linkDojazdu({ lat: t.lat, lng: t.lng, adres: t.miejsceAdres?.trim() || zNazwy });
}

/** Who can see the tournament, as said in the panel's settings row. */
export const KTO_WIDZI_TURNIEJ: Record<TurniejWidocznosc, string> = {
  publiczny: 'Każdy, jest na liście w Bojo',
  na_link: 'Tylko osoby z linkiem',
  ukryty: 'Tylko admini Bojo',
};

/**
 * Play-off group: second places meet in a small group and only its winner
 * joins the bracket. Technically a `finalowa` group (teams come from other
 * groups), but it decides neither the podium nor a final, so it keeps its own
 * name („Baraż 1”), the same way „T1” means „Tura 1”.
 */
export function czyBaraz(nazwa: string | undefined): boolean {
  return !!nazwa && /^baraż( |$)/i.test(nazwa.trim());
}

export const BARAZE_BEZ_AUTOMATU =
  'Ten turniej ma baraże, a automat jeszcze ich nie układa. Zmień nazwę drużyny albo godzinę przy meczu.';

export function nazwaGrupyPelna(nazwa: string): string {
  if (czyBaraz(nazwa)) return nazwa.trim();
  const tura = /^T(\d{1,2})$/.exec(nazwa.trim());
  if (tura) return `Tura ${tura[1]}`;
  const miejsca = miejscaGrupy(nazwa);
  return miejsca ? `Grupa o miejsca ${miejsca.od}-${miejsca.do}` : `Grupa ${nazwa}`;
}

/**
 * Grupa „o miejsca” (Świąteczny Turniej Funinio, Ruda Śląska 19.12.2026):
 * grupa finałowa nazwana zakresem miejsc, np. „1-4” albo „5-8”. Po dwóch
 * grupach 1. i 2. miejsca grają razem o miejsca 1-4, a 3. i 4. o miejsca 5-8.
 * Żadna z nich nie jest półfinałem (po nich nie ma drabinki), a tabela grupy
 * „1-4” JEST podium turnieju. Nazwa niesie znaczenie tak samo jak „T1” → „Tura 1”.
 */
export function miejscaGrupy(nazwa: string): { od: number; do: number } | null {
  const m = /^(\d{1,2})\s*[-–]\s*(\d{1,2})$/.exec(nazwa.trim());
  if (!m) return null;
  const od = Number(m[1]);
  const doM = Number(m[2]);
  return od >= 1 && doM > od ? { od, do: doM } : null;
}

/** Nagłówek tabeli grupy: „Grupa A”, „Grupa D (półfinałowa)”, „Grupa o miejsca 1-4”. */
export function tytulGrupy(
  grupa: Pick<TurniejGrupa, 'nazwa' | 'finalowa'>,
  grupy: Iterable<Pick<TurniejGrupa, 'nazwa' | 'finalowa'>>,
): string {
  if (grupa.finalowa && (miejscaGrupy(grupa.nazwa) || czyBaraz(grupa.nazwa))) return nazwaGrupyPelna(grupa.nazwa);
  return `Grupa ${grupa.nazwa}${grupa.finalowa ? ` (${rodzajGrupyFinalowej(grupy)})` : ''}`;
}

/**
 * Grupa „finałowa” (175) nie zawsze jest ostatnia. Mikołajkowy turniej OSiR
 * Tarnowo Podgórne (13.12.2026) ma DWIE takie grupy (D: 1A, 2B, 1C i E: 2A,
 * 1B, 2C), a po nich mecz o 3. miejsce i finał. Żadna z nich sama nie ustala
 * podium, więc organizator nazywa je półfinałowymi i tak samo mówi Bojo.
 * Jedna grupa finałowa zostaje „finałową” (Luboń 28.11: grupa F daje podium).
 */
export function rodzajGrupyFinalowej(
  grupy: Iterable<Pick<TurniejGrupa, 'finalowa'> & { nazwa?: string }>,
): 'finałowa' | 'półfinałowa' {
  // Grupy „o miejsca” (`miejscaGrupy()`) nie są półfinałami, choćby było ich kilka.
  const ile = Array.from(grupy).filter((g) => g.finalowa && !(g.nazwa && (miejscaGrupy(g.nazwa) || czyBaraz(g.nazwa)))).length;
  return ile >= 2 ? 'półfinałowa' : 'finałowa';
}

/** Mecz fazy końcowej: mecz grupy finałowej/półfinałowej albo mecz drabinki.
 *  Wspólne dla „Prowadź” i ekranu na halę: przy dwóch grupach półfinałowych
 *  oba widoki brały dotąd mecze tylko PIERWSZEJ z nich, bez drugiej i bez finału. */
export function czyMeczFazyKoncowej(
  mecz: Pick<TurniejMecz, 'faza' | 'grupaId'>,
  grupyPoId: ReadonlyMap<string, Pick<TurniejGrupa, 'finalowa'>>,
): boolean {
  if (mecz.faza !== 'grupa' && mecz.faza !== 'liga') return true;
  return !!mecz.grupaId && grupyPoId.get(mecz.grupaId)?.finalowa === true;
}

/** Nagłówek fazy końcowej: sama grupa finałowa, sama drabinka albo jedno
 *  i drugie (grupy półfinałowe, potem finał). */
export function naglowekFazyKoncowej(grupy: Iterable<Pick<TurniejGrupa, 'finalowa'> & { nazwa?: string }>): string {
  const lista = Array.from(grupy);
  const finalowe = lista.filter((g) => g.finalowa).length;
  if (finalowe === 0) return 'Faza pucharowa';
  // Kilka grup (półfinałowych albo „o miejsca”) to faza, nie jedna grupa.
  return finalowe >= 2 ? 'Faza finałowa' : 'Grupa finałowa';
}

export function etykietaFazyMeczu(
  mecz: Pick<TurniejMecz, 'faza' | 'grupaId' | 'zrodloAMiejsce'>,
  grupyPoId?: ReadonlyMap<string, Pick<TurniejGrupa, 'nazwa' | 'finalowa'>>,
): string {
  const grupa = mecz.faza === 'grupa' && mecz.grupaId ? grupyPoId?.get(mecz.grupaId) : undefined;
  if (grupa) {
    if (grupa.finalowa && (miejscaGrupy(grupa.nazwa) || czyBaraz(grupa.nazwa))) return nazwaGrupyPelna(grupa.nazwa);
    return grupa.finalowa
      ? `Grupa ${rodzajGrupyFinalowej(grupyPoId!.values())} ${grupa.nazwa}`
      : nazwaGrupyPelna(grupa.nazwa);
  }
  if (mecz.faza === 'o_miejsce' && mecz.zrodloAMiejsce) {
    return `Mecz o ${stawkaMeczuOMiejsce(mecz.zrodloAMiejsce)}. miejsce`;
  }
  return FAZA_LABEL[mecz.faza];
}

/** Wiersz listy meczów: mecz, przerwa (z nazwą od organizatora lub wyliczona
 *  z odstępu) albo nagłówek dnia (`data` w Polsce, RRRR-MM-DD), gdy terminarz
 *  obejmuje więcej niż jeden dzień. */
export type WierszTerminarza<M> =
  | { typ: 'mecz'; mecz: M }
  | { typ: 'przerwa'; od: string; do: string; nazwa?: string; opis?: string; przerwaId?: string }
  | { typ: 'dzien'; data: string };

const godzinaPl = (iso: string) => chwilaWPolsce(iso).godzina.slice(0, 5);

/**
 * Lista meczów z przerwami (176). Przerwa z nazwą staje przed pierwszym meczem,
 * który zaczyna się nie wcześniej niż ona (przerwa po ostatnim meczu, np.
 * dekoracja, ląduje na końcu). Odstęp, w który wpada przerwa z nazwą, nie
 * dostaje już drugiego, gołego „Przerwa”. `mecze` muszą być posortowane
 * `porownajTermin()`. `zPrzerwamiWyliczonymi: false` pokazuje tylko przerwy
 * z nazwą (np. lista „tylko nasze mecze”, gdzie odstępy nic nie znaczą).
 *
 * Terminarz na kilka dni (liga co tydzień, turniej dwudniowy) dostaje
 * nagłówek dnia przed pierwszym meczem każdego dnia, a odstęp MIĘDZY dniami
 * nie jest przerwą: liga pokazywała „Przerwa 21:55–19:00” między kolejkami
 * (2026-12-10). Kolejność listy dowolna, liczy się zmiana daty między
 * sąsiednimi meczami, więc działa też na „Rozegranych” od najnowszych.
 */
export function terminarzZPrzerwami<M extends Pick<TurniejMecz, 'zaplanowanyAt' | 'numer'> & Partial<Pick<TurniejMecz, 'czasGryMin' | 'faza'>>>(
  mecze: readonly M[],
  przerwy: readonly TurniejPrzerwa[],
  opcje: {
    czasMeczuMin: number; czasMeczuPucharMin?: number; przerwaMin: number; zPrzerwamiWyliczonymi?: boolean;
    /**
     * Mecz tuż przed pierwszym z listy (trwający albo ostatni rozegrany).
     * Bez niego odstęp przed pierwszym meczem listy znikał: na „Najbliższych”
     * przerwa zaraz po meczu w toku (licytacje 11:44–13:00) nie miała się
     * do czego policzyć (zgłoszenie właściciela 2026-11-22).
     */
    poprzedni?: Pick<TurniejMecz, 'zaplanowanyAt' | 'czasGryMin'> & Partial<Pick<TurniejMecz, 'faza'>>;
  },
): WierszTerminarza<M>[] {
  const nazwane = [...przerwy].sort((a, b) => a.odAt.localeCompare(b.odAt));
  const uzyte = new Set<string>();
  const wynik: WierszTerminarza<M>[] = [];
  const dzienMeczu = (m?: Pick<TurniejMecz, 'zaplanowanyAt'>) =>
    m?.zaplanowanyAt ? chwilaWPolsce(m.zaplanowanyAt).data : undefined;
  const wieleDni = new Set(mecze.map((m) => dzienMeczu(m)).filter(Boolean)).size > 1;
  let ostatniNaglowek: string | undefined;
  const dodajNazwana = (p: TurniejPrzerwa) => {
    uzyte.add(p.id);
    wynik.push({ typ: 'przerwa', od: godzinaPl(p.odAt), do: godzinaPl(p.doAt), nazwa: p.nazwa, opis: p.opis, przerwaId: p.id });
  };
  mecze.forEach((m, i) => {
    let wstawionoNazwana = false;
    const dzien = dzienMeczu(m);
    const poprzedni = i === 0 ? opcje.poprzedni : mecze[i - 1];
    if (wieleDni && dzien && dzien !== ostatniNaglowek) {
      wynik.push({ typ: 'dzien', data: dzien });
      ostatniNaglowek = dzien;
    }
    if (m.zaplanowanyAt) {
      const start = new Date(m.zaplanowanyAt).getTime();
      for (const p of nazwane) {
        if (!uzyte.has(p.id) && new Date(p.odAt).getTime() <= start) {
          dodajNazwana(p);
          wstawionoNazwana = true;
        }
      }
    }
    if (!wstawionoNazwana && opcje.zPrzerwamiWyliczonymi !== false) {
      // Inny dzień niż poprzedni mecz: to nie przerwa, tylko następny dzień gry.
      const tenSamDzien = !dzien || !dzienMeczu(poprzedni) || dzienMeczu(poprzedni) === dzien;
      const wyliczona = tenSamDzien ? przerwaPrzedMeczem(poprzedni, m, opcje) : null;
      if (wyliczona) wynik.push({ typ: 'przerwa', ...wyliczona });
    }
    wynik.push({ typ: 'mecz', mecz: m });
  });
  for (const p of nazwane) if (!uzyte.has(p.id)) dodajNazwana(p);
  return wynik;
}

/** Terminarz bez nagłówków dni: ekran w hali i „Centrum” pokazują jeden dzień
 *  gry, tam nagłówek tylko zabierałby wiersz. */
export function bezNaglowkowDni<M>(
  wiersze: readonly WierszTerminarza<M>[],
): Exclude<WierszTerminarza<M>, { typ: 'dzien' }>[] {
  return wiersze.filter((w): w is Exclude<WierszTerminarza<M>, { typ: 'dzien' }> => w.typ !== 'dzien');
}

/** Kolejka ligi grana danego dnia (data w Polsce), gdy cały dzień to jedna
 *  kolejka. Dzień z meczami dwóch kolejek (zaległy mecz) zostaje bez numeru. */
export function kolejkaDnia(
  mecze: readonly Pick<TurniejMecz, 'zaplanowanyAt' | 'kolejka' | 'faza'>[],
  data: string,
): number | undefined {
  const kolejki = new Set(
    mecze
      .filter((m) => m.faza === 'liga' && m.zaplanowanyAt && chwilaWPolsce(m.zaplanowanyAt).data === data)
      .map((m) => m.kolejka),
  );
  if (kolejki.size !== 1) return undefined;
  const [k] = Array.from(kolejki);
  return typeof k === 'number' && k > 0 ? k : undefined;
}

/** Nagłówek dnia w terminarzu: „Dziś”, „Jutro”, „Pon. 14 grudnia”. */
export function etykietaDniaTerminarza(data: string, dzisiaj: Date = new Date()): string {
  const t = etykietaTerminu(data, undefined, dzisiaj);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Termin turnieju w nagłówku: jeden dzień („Sob. 13 grudnia”) albo okres
 *  („16 listopada - 28 grudnia”) dla ligi i turnieju na kilka dni. */
export function etykietaTerminuTurnieju(
  t: Pick<Turniej, 'dataStartu' | 'dataKonca'>,
  dzisiaj: Date = new Date(),
): string {
  if (!t.dataKonca || t.dataKonca <= t.dataStartu) return etykietaDniaTerminarza(t.dataStartu, dzisiaj);
  const miesiace = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
                    'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  const dzien = (d: string) => {
    const [, m, dd] = d.split('-').map(Number);
    return `${dd} ${miesiace[m - 1]}`;
  };
  return `${dzien(t.dataStartu)} - ${dzien(t.dataKonca)}`;
}

export interface TerminKafla { duze: string; male: string; godzina?: string }

/** Termin rozbity na kolumnę kafla (`KolumnaTerminu`): „9 / sty / 08:30”,
 *  „20-28 / lut”, „28 lut / - 2 mar”, liga „lis - gru / 2026”. */
export function terminNaKafel(
  t: Pick<Turniej, 'dataStartu' | 'dataKonca'> & { godzinaStartu?: string },
  liga = false,
  dzisiaj: Date = new Date(),
): TerminKafla {
  // Only the creator's preview has no date yet.
  if (!t.dataStartu) return { duze: '?', male: 'data', godzina: t.godzinaStartu ? bezSekund(t.godzinaStartu) : undefined };
  const miesiace = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
  const [r1, m1, d1] = t.dataStartu.split('-').map(Number);
  const [r2, m2, d2] = (t.dataKonca && t.dataKonca > t.dataStartu ? t.dataKonca : t.dataStartu).split('-').map(Number);
  if (liga) {
    return r1 === r2 && m1 === m2
      ? { duze: miesiace[m1 - 1], male: String(r1) }
      : { duze: `${miesiace[m1 - 1]} - ${miesiace[m2 - 1]}`, male: r1 === r2 ? String(r1) : `${r1}/${String(r2).slice(2)}` };
  }
  if (r1 !== r2 || m1 !== m2) return { duze: `${d1} ${miesiace[m1 - 1]}`, male: `- ${d2} ${miesiace[m2 - 1]}` };
  if (d1 !== d2) return { duze: `${d1}-${d2}`, male: miesiace[m1 - 1] };
  const godzina = t.godzinaStartu ? bezSekund(t.godzinaStartu) : undefined;
  // „Dziś” i „Jutro” zostają słowem, jak w etykiecie krótkiej.
  const [krotka] = etykietaTerminuKrotka(t.dataStartu, undefined, dzisiaj).split(' ');
  return /^\d+$/.test(krotka)
    ? { duze: krotka, male: miesiace[m1 - 1], godzina }
    : { duze: krotka, male: '', godzina };
}

/** Zakres z `terminNaKafel()` rozcięty na początek i koniec, dla boiska
 *  plażowego: siatka stoi między nimi zamiast myślnika. Jeden dzień albo jeden
 *  miesiąc ligi nie jest zakresem i zwraca `undefined`. */
export function podzielTermin({ duze, male }: TerminKafla): { od: string; do: string; dopisek?: string } | undefined {
  if (male.startsWith('- ')) return { od: duze, do: male.slice(2) };
  const [od, koniec] = duze.split(/ ?- ?/);
  return koniec ? { od, do: koniec, dopisek: male } : undefined;
}

/** What the league tile says about the season, from its schedule. */
export function podsumujSezon(
  mecze: readonly (MeczKolejki & Pick<TurniejMecz, 'zaplanowanyAt' | 'status'>)[],
  dzisiaj: Date = new Date(),
): SezonLigi | undefined {
  if (mecze.length === 0) return undefined;
  const dzis = terazWPolsce(dzisiaj).data;
  const nastepny = mecze
    .filter((m) => m.status === 'zaplanowany' && m.zaplanowanyAt)
    .map((m) => chwilaWPolsce(m.zaplanowanyAt!).data)
    .filter((d) => d >= dzis)
    .sort()[0];
  const kolejki = kolejkiLigi(mecze);
  return {
    kolejka: biezacaKolejka(mecze, dzisiaj),
    kolejek: kolejki.length > 0 ? kolejki[kolejki.length - 1] : undefined,
    nastepnyDzien: mecze.some((m) => m.status === 'trwa') ? dzis : nastepny,
    rozegrane: mecze.filter((m) => m.status === 'zakonczony' || m.status === 'walkower').length,
    wszystkie: mecze.length,
  };
}

/**
 * Mecze, na które nachodzi przerwa (2026-11-21): zaplanowane, z godziną,
 * których czas gry [start, start + czasMeczuMin) przecina [odAt, doAt).
 * Panel ostrzega przed zapisem takiej przerwy i proponuje przesunięcie.
 */
export function meczeNachodzaceNaPrzerwe<M extends Pick<TurniejMecz, 'id' | 'zaplanowanyAt' | 'status'> & Partial<Pick<TurniejMecz, 'czasGryMin' | 'faza'>>>(
  mecze: readonly M[],
  odAt: string,
  doAt: string,
  czas: number | { czasMeczuMin: number; czasMeczuPucharMin?: number },
): M[] {
  const turniej = typeof czas === 'number' ? { czasMeczuMin: czas } : czas;
  const od = new Date(odAt).getTime();
  const doMs = new Date(doAt).getTime();
  return mecze.filter((m) => {
    if (m.status !== 'zaplanowany' || !m.zaplanowanyAt) return false;
    const start = new Date(m.zaplanowanyAt).getTime();
    const koniec = start + czasGryMeczu(m, turniej) * 60_000;
    return start < doMs && koniec > od;
  });
}

/**
 * Przesunięcie terminarza za przerwę: pierwszy nachodzący mecz startuje o
 * końcu przerwy, a wszystkie zaplanowane mecze od niego dalej przesuwają się
 * o tyle samo, więc kolejność i odstępy zostają. Pusta lista = nic nie koliduje.
 */
export function przesuniecieZaPrzerwe<M extends Pick<TurniejMecz, 'id' | 'zaplanowanyAt' | 'status'> & Partial<Pick<TurniejMecz, 'czasGryMin' | 'faza'>>>(
  mecze: readonly M[],
  odAt: string,
  doAt: string,
  czas: number | { czasMeczuMin: number; czasMeczuPucharMin?: number },
): { id: string; zaplanowanyAt: string }[] {
  const kolizje = meczeNachodzaceNaPrzerwe(mecze, odAt, doAt, czas);
  if (kolizje.length === 0) return [];
  const pierwszy = Math.min(...kolizje.map((m) => new Date(m.zaplanowanyAt!).getTime()));
  const delta = new Date(doAt).getTime() - pierwszy;
  if (delta <= 0) return [];
  return mecze
    .filter((m) => m.status === 'zaplanowany' && m.zaplanowanyAt && new Date(m.zaplanowanyAt).getTime() >= pierwszy)
    .map((m) => ({ id: m.id, zaplanowanyAt: new Date(new Date(m.zaplanowanyAt!).getTime() + delta).toISOString() }));
}

/** Zakładki publicznej strony turnieju, w tej kolejności. */
export const ZAKLADKI_TURNIEJU = ['info', 'mecze', 'tabela', 'druzyny'] as const;
export type ZakladkaTurnieju = (typeof ZAKLADKI_TURNIEJU)[number];

/** Podpis zakładki: wspólny dla strony turnieju i ekranów meczu i drużyny,
 *  żeby ta sama zakładka nie nazywała się w dwóch miejscach inaczej. */
export function etykietaZakladkiTurnieju(
  z: ZakladkaTurnieju,
  format: Turniej['format'],
  liczbaDruzyn?: number,
): string {
  if (z === 'info') return 'Info';
  if (z === 'mecze') return 'Mecze';
  if (z === 'druzyny') return liczbaDruzyn !== undefined ? `Drużyny (${liczbaDruzyn})` : 'Drużyny';
  // Bez drabinki w formacie nie obiecujemy drabinki w nazwie zakładki.
  // Liga ma jedną tabelę, więc liczba pojedyncza (2026-12-10, właściciel).
  if (format === 'liga') return 'Tabela';
  return format === 'grupy_finalowa' ? 'Tabele' : 'Tabela i drabinka';
}

/** Krótki znacznik grupy albo fazy na jednowierszowym wyniku (2026-11-21):
 *  „A”, „F” (grupa finałowa), „½”, „Finał”. Pełna nazwa jest w szczegółach.
 *  Mecz ligi nie ma znacznika: w lidze KAŻDY mecz jest ligowy, więc „Liga”
 *  przy każdym wierszu nic nie mówiło (właściciel, 2026-12-10). */
const ZNACZNIK_FAZY: Record<MeczFaza, string> = {
  grupa: 'Gr.',
  liga: '',
  '1/32': '1/32',
  '1/16': '1/16',
  '1/8': '1/8',
  cwierc: '¼',
  polfinal: '½',
  o_miejsce: 'o m.',
  o_3_miejsce: '3. m.',
  final: 'Finał',
};
export function znacznikFazy(
  mecz: Pick<TurniejMecz, 'faza' | 'grupaId' | 'zrodloAMiejsce'>,
  grupyPoId?: ReadonlyMap<string, TurniejGrupa>,
): string {
  if (mecz.grupaId) {
    const g = grupyPoId?.get(mecz.grupaId);
    if (g) return g.nazwa;
  }
  if (mecz.faza === 'o_miejsce' && mecz.zrodloAMiejsce) return `${stawkaMeczuOMiejsce(mecz.zrodloAMiejsce)}. m.`;
  return ZNACZNIK_FAZY[mecz.faza];
}

/** Strzelcy meczu po stronach. Samobój liczy się drużynie przeciwnej
 *  (tak liczy wynik wyzwalacz z 147), z dopiskiem „(sam.)”. Gol bez
 *  wskazanego strzelca (albo bez nazwiska, gdy gość nie widzi składu, RLS
 *  z 145) jest POMIJANY: lista mówi tylko, kogo wpisano, nigdy „bez goli”. */
export function strzelcyMeczu(
  mecz: Pick<TurniejMecz, 'id' | 'druzynaAId' | 'druzynaBId'>,
  zdarzenia: readonly TurniejZdarzenie[],
  zawodnicyPoId: ReadonlyMap<string, string>,
): { a: string[]; b: string[] } {
  const wynik = { a: [] as string[], b: [] as string[] };
  for (const z of zdarzenia) {
    if (z.meczId !== mecz.id || (z.typ !== 'gol' && z.typ !== 'samobojczy')) continue;
    const zDruzynyA = z.druzynaId === mecz.druzynaAId;
    const dlaA = z.typ === 'gol' ? zDruzynyA : !zDruzynyA;
    const imie = z.zawodnikId ? zawodnicyPoId.get(z.zawodnikId) : undefined;
    if (!imie) continue;
    const minuta = z.minuta !== undefined ? ` ${z.minuta}'` : '';
    const opis = `${imie}${z.typ === 'samobojczy' ? ' (sam.)' : ''}${minuta}`;
    for (let i = 0; i < Math.max(1, z.wartosc); i++) (dlaA ? wynik.a : wynik.b).push(opis);
  }
  return wynik;
}

/**
 * Mecz, który w CAŁYM terminarzu stoi tuż przed `pierwszy` (po terminie).
 * Kontekst dla `terminarzZPrzerwami({ poprzedni })`, gdy lista zaczyna się
 * w środku dnia (najbliższe, kolejne).
 */
export function meczPrzed<M extends Pick<TurniejMecz, 'id' | 'zaplanowanyAt' | 'numer'>>(
  wszystkie: readonly M[],
  pierwszy: Pick<TurniejMecz, 'id'> | undefined,
): M | undefined {
  if (!pierwszy) return undefined;
  const posortowane = [...wszystkie].filter((m) => m.zaplanowanyAt).sort(porownajTermin);
  const i = posortowane.findIndex((m) => m.id === pierwszy.id);
  return i > 0 ? posortowane[i - 1] : undefined;
}

/**
 * Terminarz zawężony do meczów jednej drużyny („Nasze mecze”), ale z
 * przerwami CAŁEGO turnieju. Dotąd lista „tylko nasze” pokazywała same
 * przerwy z nazwą, więc przerwa wyliczona z harmonogramu (obiad, licytacje
 * bez nazwy) znikała zawodnikowi. Przerwa zostaje, jeśli po niej jest jeszcze
 * nasz mecz; po ostatnim naszym meczu zostają tylko przerwy z nazwą
 * (dekoracja), bo goły odstęp między cudzymi meczami nic nam nie mówi.
 */
export function zawezDoMeczow<M>(
  wiersze: readonly WierszTerminarza<M>[],
  zostaw: (m: M) => boolean,
): WierszTerminarza<M>[] {
  const wynik: WierszTerminarza<M>[] = [];
  let czekajace: WierszTerminarza<M>[] = [];
  for (const w of wiersze) {
    if (w.typ === 'dzien') {
      // Nowy dzień: przerwy wyliczone z poprzedniego dnia już nic nie znaczą,
      // a nagłówek dnia bez żadnego naszego meczu nie wchodzi.
      czekajace = czekajace.filter((c) => c.typ === 'przerwa' && !!c.nazwa);
      czekajace.push(w);
    } else if (w.typ === 'przerwa') {
      // Ta sama przerwa wyliczona dwa razy pod rząd (dwie areny) wchodzi raz.
      if (!czekajace.some((c) => c.typ === 'przerwa' && c.od === w.od && c.do === w.do)) czekajace.push(w);
    } else if (zostaw(w.mecz)) {
      wynik.push(...czekajace, w);
      czekajace = [];
    }
  }
  return [...wynik, ...czekajace.filter((w) => w.typ === 'przerwa' && !!w.nazwa)];
}

// ---------------------------------------------------------------------------
// Liga: kolejki i mecze przełożone (2026-12-11)
// ---------------------------------------------------------------------------

type MeczKolejki = { status: string; zaplanowanyAt?: string; faza: MeczFaza; kolejka?: number };

/** Unplayed match with no date: postponed, "termin do ustalenia". */
export function czyBezTerminu(m: Pick<TurniejMecz, 'status' | 'zaplanowanyAt'>): boolean {
  return m.status === 'zaplanowany' && !m.zaplanowanyAt;
}

/** Unplayed match whose DAY (in Poland) has passed: a league game that did
 *  not happen when planned and waits for a result or a new date. A match
 *  later today is not overdue. */
export function czyZalegly(
  m: Pick<TurniejMecz, 'status' | 'zaplanowanyAt'>,
  dzisiaj: Date = new Date(),
): boolean {
  return m.status === 'zaplanowany' && !!m.zaplanowanyAt
    && chwilaWPolsce(m.zaplanowanyAt).data < terazWPolsce(dzisiaj).data;
}

/** Round numbers of a league, ascending. */
export function kolejkiLigi(mecze: readonly MeczKolejki[]): number[] {
  const k = new Set<number>();
  for (const m of mecze) if (m.faza === 'liga' && typeof m.kolejka === 'number' && m.kolejka > 0) k.add(m.kolejka);
  return Array.from(k).sort((a, b) => a - b);
}

/**
 * Does the league run over SEVERAL days (a season)? Only then the schedule is
 * shown round by round (`TerminarzLigi`). A one-day round robin (Lipnica,
 * 19.12.2026: 15 rounds of 3 matches in one afternoon) read as a strange
 * round picker; there the fan wants "Terminarz / Rozegrane" like any
 * tournament. Undated matches do not count.
 */
export function ligaWieleDni(mecze: readonly Pick<MeczKolejki, 'zaplanowanyAt'>[]): boolean {
  const dni = new Set<string>();
  for (const m of mecze) if (m.zaplanowanyAt) dni.add(chwilaWPolsce(m.zaplanowanyAt).data);
  return dni.size > 1;
}

/**
 * The round a league fan opens first:
 * 1. the round of a match in progress,
 * 2. else the round of the nearest match dated today or later,
 * 3. else (season over or nothing dated ahead) the last round with a result,
 * 4. else the first round.
 * Overdue and undated matches never decide it: a game postponed in August
 * would otherwise keep the league on round 2 until May. They have their
 * own list (`czyZalegly`, `czyBezTerminu`).
 */
export function biezacaKolejka(mecze: readonly MeczKolejki[], dzisiaj: Date = new Date()): number | undefined {
  const ligowe = mecze.filter((m) => m.faza === 'liga' && typeof m.kolejka === 'number' && m.kolejka > 0);
  const naZywo = ligowe.find((m) => m.status === 'trwa');
  if (naZywo) return naZywo.kolejka;
  const dzis = terazWPolsce(dzisiaj).data;
  const nastepny = ligowe
    .filter((m) => m.status === 'zaplanowany' && m.zaplanowanyAt && chwilaWPolsce(m.zaplanowanyAt).data >= dzis)
    .sort((a, b) => a.zaplanowanyAt!.localeCompare(b.zaplanowanyAt!))[0];
  if (nastepny) return nastepny.kolejka;
  const rozegrane = ligowe.filter((m) => m.status === 'zakonczony' || m.status === 'walkower');
  if (rozegrane.length > 0) return Math.max(...rozegrane.map((m) => m.kolejka!));
  return kolejkiLigi(mecze)[0];
}

/** Date range of a round in Poland ("14 lutego" or "14-16 lutego"), from its
 *  dated matches; `undefined` when none of them has a date. */
export function zakresKolejki(mecze: readonly Pick<TurniejMecz, 'zaplanowanyAt'>[]): string | undefined {
  const dni = mecze.filter((m) => m.zaplanowanyAt).map((m) => chwilaWPolsce(m.zaplanowanyAt!).data).sort();
  if (dni.length === 0) return undefined;
  const miesiace = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
                    'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  const czesci = (d: string) => { const [, m, dd] = d.split('-').map(Number); return { m, dd }; };
  const od = czesci(dni[0]);
  const doo = czesci(dni[dni.length - 1]);
  if (dni[0] === dni[dni.length - 1]) return `${od.dd} ${miesiace[od.m - 1]}`;
  if (od.m === doo.m) return `${od.dd}-${doo.dd} ${miesiace[od.m - 1]}`;
  return `${od.dd} ${miesiace[od.m - 1]} - ${doo.dd} ${miesiace[doo.m - 1]}`;
}

/**
 * „mecz 11 min” albo, gdy puchar gra inaczej niż grupy (221), „mecz w grupach
 * 11 min, w pucharze 12 min”. Wspólne dla opisu generowania i strony turnieju.
 */
export function opisCzasuMeczu(
  t: Pick<Turniej, 'czasMeczuMin'> & Partial<Pick<Turniej, 'czasMeczuPucharMin' | 'format'>>,
): string {
  const puchar = t.czasMeczuPucharMin;
  const rozne = !!puchar && puchar !== t.czasMeczuMin && (t.format === undefined || t.format === 'grupy_puchar');
  return rozne
    ? `mecz w grupach ${t.czasMeczuMin} min, w pucharze ${puchar} min`
    : `mecz ${t.czasMeczuMin} min`;
}

/**
 * Co zrobi „Wygeneruj terminarz”, zdanie po zdaniu, pod samym przyciskiem.
 *
 * Powstała po uwadze organizatora (2026-12-19): goły przycisk na pustej
 * zakładce nie mówił, co się stanie, czy od razu zobaczą to drużyny ani skąd
 * wezmą się godziny. A to jest moment, w którym organizator boi się kliknąć,
 * bo „może coś roześle”. Liczby (areny, godzina, czas meczu) idą z ustawień
 * turnieju, więc zdanie przy okazji pokazuje, czego terminarz się trzyma.
 */
export function opisGenerowaniaTerminarza(
  t: Pick<Turniej, 'format' | 'godzinaStartu' | 'czasMeczuMin' | 'przerwaMin'> & Partial<Pick<Turniej, 'czasMeczuPucharMin'>>,
  o: { liczbaDruzyn: number; liczbaGrup: number; liczbaAren: number },
): string[] {
  const zdania: string[] = [];
  const n = o.liczbaDruzyn;
  if (t.format === 'liga') {
    const mecze = (n * (n - 1)) / 2;
    zdania.push(`Bojo ułoży mecze każdy z każdym: ${withCount(mecze, 'mecz', 'mecze', 'meczów')} dla ${odmienDruzyny(n)}.`);
  } else if (t.format === 'puchar') {
    zdania.push('Bojo rozlosuje pary pierwszej rundy i ułoży całą drabinkę aż do finału.');
  } else {
    const dalej = t.format === 'grupy_finalowa' ? 'grupę finałową' : 'drabinkę pucharową';
    zdania.push(
      o.liczbaGrup > 0
        ? `Bojo ułoży mecze każdy z każdym w ${o.liczbaGrup === 1 ? 'grupie' : `każdej z ${o.liczbaGrup} grup`}, a po nich ${dalej}. Drużyny do kolejnej fazy wpisze samo, gdy grupy skończą grać.`
        : 'Najpierw podziel drużyny na grupy (zakładka Drużyny): terminarz układa się z grup.',
    );
  }
  if (o.liczbaAren > 0 && t.godzinaStartu) {
    zdania.push(
      `Godziny: od ${bezSekund(t.godzinaStartu)} na ${withCount(o.liczbaAren, 'arenie', 'arenach', 'arenach')}, `
      + `${opisCzasuMeczu(t)}, przerwa ${t.przerwaMin} min.`,
    );
  }
  zdania.push('Najpierw zobaczysz podgląd. Drużyny i kibice zobaczą terminarz dopiero, gdy klikniesz „Zapisz terminarz”.');
  return zdania;
}
