// Generator terminarza — WYŁĄCZNIE czyste funkcje. Baza (migracja 146,
// `zapisz_terminarz()`) tylko PRZYJMUJE gotowy plan i pilnuje jego
// integralności (własności, blokada nadpisania rozegranego terminarza).
// Kolejność drużyn na wejściu ustala WYWOŁUJĄCY (np. `rozlosujGrupy()` niżej)
// — te funkcje same niczego nie losują, żeby dało się je testować bez mocków.
import type { MeczFaza } from '@/types';
import { plural, withCount } from '@/lib/plural';
import { czasGryMeczu, czyFazaPucharowa } from '@/lib/zegarMeczu';

/** Kształt jednego meczu do zapisania przez `zapiszTerminarz()`
 *  (`lib/turniejMecze.ts` → RPC `zapisz_terminarz`, migracja 146). Klucze po
 *  camelCase — to jest kontrakt z `zapisz_terminarz()`, nie kolumny bazy. */
export interface NowyMecz {
  id: string;
  numer: number;
  faza: MeczFaza;
  grupaId?: string;
  kolejka?: number;
  pozycjaWDrabince?: number;
  druzynaAId?: string;
  druzynaBId?: string;
  zrodloAMeczId?: string;
  zrodloBMeczId?: string;
  zrodloATyp?: 'zwyciezca' | 'przegrany';
  zrodloBTyp?: 'zwyciezca' | 'przegrany';
  /** Miejsce z grupy (migracja 175): baza wpisze drużynę sama, gdy grupa
   *  rozegra wszystkie mecze (`wypelnij_z_grupy()`). */
  zrodloAGrupaId?: string;
  zrodloAMiejsce?: number;
  zrodloBGrupaId?: string;
  zrodloBMiejsce?: number;
  arenaId?: string;
  zaplanowanyAt?: string;
  status?: 'zaplanowany' | 'walkower';
  zwyciezcaId?: string;
  walkowerDla?: string;
}

/**
 * Ile grup dla danej liczby drużyn — cel: 3-4 drużyny w grupie, żeby każda
 * rozegrała choć 2-3 mecze fazy grupowej. Poniżej 5 drużyn grupa jest jedna
 * (dzielenie nie miałoby sensu).
 *
 * RÓWNE GRUPY WYGRYWAJĄ Z IDEALNĄ CZWÓRKĄ (uwaga organizatora, 2026-12-19).
 * Wcześniej liczba szła z samego `round(n / 4)`, więc 10 drużyn dawało
 * 3 grupy (4, 3, 3): drużyny z grupy trzyosobowej grają mecz mniej, tabele
 * nie są porównywalne, a podpowiedź „3 grupy na 10 drużyn” czytała się
 * jak błąd. Dziś każda liczba grup dostaje koszt: odległość średniej
 * wielkości grupy od 4 plus kara za grupy nierówne. 10 → 2 × 5, 12 → 3 × 4,
 * 9 → 3 × 3, 11 → 4, 4, 3 (równo się nie da).
 */
export function domyslnaLiczbaGrup(liczbaDruzyn: number): number {
  if (liczbaDruzyn <= 4) return 1;
  const KARA_ZA_NIEROWNE = 0.75;
  let najlepsza = 1;
  let najnizszyKoszt = Infinity;
  // Co najmniej 3 drużyny w grupie, więc najwyżej n/3 grup.
  for (let grupy = 1; grupy <= Math.floor(liczbaDruzyn / 3); grupy++) {
    const koszt = Math.abs(liczbaDruzyn / grupy - 4)
      + (liczbaDruzyn % grupy === 0 ? 0 : KARA_ZA_NIEROWNE);
    if (koszt < najnizszyKoszt) { najnizszyKoszt = koszt; najlepsza = grupy; }
  }
  return najlepsza;
}

/**
 * Liczba grup, którą panel podpowiada przy losowaniu: ta z ustawień turnieju
 * (`turnieje.liczba_grup`, kreator albo skrypt), a dopiero bez niej
 * `domyslnaLiczbaGrup()`. Do 2026-12-20 panel brał wyłącznie wzór, więc
 * turniej „4 grupy po 5” (Tyczyn) losował się w 5 grup po 4, a pola
 * „Ile grup” po pierwszym losowaniu już nie było (zgłoszenie właściciela).
 * Ustawienie spoza zakresu (więcej grup niż drużyn) wraca do wzoru.
 */
export function liczbaGrupDoLosowania(ustawiona: number | null | undefined, liczbaDruzyn: number): number {
  if (ustawiona && ustawiona >= 1 && ustawiona <= Math.max(1, liczbaDruzyn)) return ustawiona;
  return domyslnaLiczbaGrup(liczbaDruzyn);
}

/** „2 grupy po 5 drużyn”, „3 grupy po 3-4 drużyny”: podpowiedź przy wyborze. */
export function opisPodzialuNaGrupy(liczbaDruzyn: number, liczbaGrup: number): string {
  const g = Math.max(1, Math.floor(liczbaGrup));
  if (liczbaDruzyn < 1) return '';
  const min = Math.floor(liczbaDruzyn / g);
  const max = Math.ceil(liczbaDruzyn / g);
  const grupy = withCount(g, 'grupa', 'grupy', 'grup');
  if (min === 0) return `${grupy}: za mało drużyn, część grup zostanie pusta`;
  const wielkosc = min === max ? `${min}` : `${min}-${max}`;
  return `${grupy} po ${wielkosc} ${max === 1 ? 'drużynie' : plural(max, 'drużyna', 'drużyny', 'drużyn')}`;
}

/**
 * Losowy podział na grupy równej (±1) wielkości. Tasowanie Fisher-Yates
 * z wstrzykiwalnym RNG (domyślnie `Math.random`) — bez tego test losowania
 * musiałby mockować globalny `Math.random`, co jest kruche i nieczytelne.
 */
export function rozlosujGrupy<T>(
  druzyny: readonly T[],
  liczbaGrup: number,
  losuj: () => number = Math.random,
): T[][] {
  const n = Math.max(1, Math.floor(liczbaGrup));
  const potasowane = [...druzyny];
  for (let i = potasowane.length - 1; i > 0; i--) {
    const j = Math.floor(losuj() * (i + 1));
    [potasowane[i], potasowane[j]] = [potasowane[j], potasowane[i]];
  }
  const wynik: T[][] = Array.from({ length: n }, () => []);
  potasowane.forEach((druzyna, i) => wynik[i % n].push(druzyna));
  return wynik;
}

export interface OpcjeRundy {
  startNumer: number;
  grupaId?: string;
  /** Domyślnie 'grupa', gdy podano `grupaId`, inaczej 'liga'. */
  faza?: MeczFaza;
  /** Domyślnie `crypto.randomUUID` — patrz nagłówek `146_turniej_terminarz.sql`
   *  o tym, dlaczego ID meczów nadaje przeglądarka. Wstrzykiwalne dla testów. */
  noweId?: () => string;
}

const PAUZA = Symbol('pauza');

/**
 * „Każdy z każdym" metodą karuzeli: przy nieparzystej liczbie drużyn dokłada
 * jeden wolny los (PAUZA) — drużyna sparowana z nim pauzuje w tej kolejce,
 * bez meczu. `kolejka` na każdym meczu pozwala `ulozHarmonogram()` rozstawić
 * je po turach, nie zgadując z kolejności w tablicy.
 */
export function meczeKazdyZKazdym(druzynyId: readonly string[], opcje: OpcjeRundy): NowyMecz[] {
  if (druzynyId.length < 2) return [];
  const noweId = opcje.noweId ?? (() => crypto.randomUUID());
  const faza: MeczFaza = opcje.faza ?? (opcje.grupaId ? 'grupa' : 'liga');

  const lista: (string | typeof PAUZA)[] = [...druzynyId];
  if (lista.length % 2 !== 0) lista.push(PAUZA);

  const n = lista.length;
  const polowa = n / 2;
  const mecze: NowyMecz[] = [];
  let numer = opcje.startNumer;
  let arr = lista;

  for (let kolejka = 1; kolejka <= n - 1; kolejka++) {
    for (let i = 0; i < polowa; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a !== PAUZA && b !== PAUZA) {
        // Na przemian, która strona jest „gospodarzem" — bez tego drużyna na
        // pozycji 0 (nieruszana przez obrót karuzeli) grałaby jako A w KAŻDEJ
        // kolejce.
        const aGospodarzem = kolejka % 2 === 1;
        mecze.push({
          id: noweId(),
          numer: numer++,
          faza,
          grupaId: opcje.grupaId,
          kolejka,
          druzynaAId: aGospodarzem ? a : b,
          druzynaBId: aGospodarzem ? b : a,
        });
      }
    }
    // Karuzela: pozycja 0 stoi w miejscu, reszta obraca się o jedno miejsce.
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  return mecze;
}

export interface OpcjeDrabinki {
  startNumer: number;
  /** Mecz o 3. miejsce między przegranymi półfinałów. Domyślnie false. */
  meczO3Miejsce?: boolean;
  noweId?: () => string;
}

/** Kolejność siewu dla drabinki o rozmiarze `rozmiar` (potęga dwójki) metodą
 *  rekurencyjnego podwajania: [1] → [1,2] → [1,4,2,3] → [1,8,4,5,2,7,3,6] …
 *  Standardowy sposób na rozstawienie tak, żeby wolne losy (gdy drużyn jest
 *  mniej niż `rozmiar`) rozłożyły się równo, a nie zbiły w jednym rogu. */
function kolejnoscObsadzenia(rozmiar: number): number[] {
  let kolejnosc = [1];
  while (kolejnosc.length < rozmiar) {
    const dl = kolejnosc.length * 2;
    const nowa: number[] = [];
    for (const s of kolejnosc) nowa.push(s, dl + 1 - s);
    kolejnosc = nowa;
  }
  return kolejnosc;
}

// Nazwa fazy licząc OD FINAŁU wstecz (0 = finał, 1 = półfinał, …) — bo liczba
// rund zależy od rozmiaru drabinki, a nazwa fazy zależy od ODLEGŁOŚCI od
// finału, nie od numeru rundy licząc od początku.
const FAZY_OD_KONCA: MeczFaza[] = ['final', 'polfinal', 'cwierc', '1/8', '1/16', '1/32'];

function fazaRundy(rundOdKonca: number): MeczFaza {
  return FAZY_OD_KONCA[rundOdKonca] ?? '1/32';
}

/**
 * Drabinka pucharowa pojedynczej eliminacji. Drużyny wchodzą w kolejności
 * PRZEKAZANEJ (losowanie robi wywołujący, np. `rozlosujGrupy()` z jedną
 * „grupą" albo zwykłe tasowanie) — funkcja tylko rozstawia je w siatce.
 *
 * Wolne losy (drabinka niebędąca potęgą dwójki) wchodzą do pierwszej rundy
 * OD RAZU jako `status: 'walkower'` z ustawionym zwycięzcą — `zapisz_terminarz()`
 * propaguje je do drugiej rundy bez czyjegokolwiek kliknięcia (patrz migracja 146).
 */
export function zbudujDrabinke(druzynyId: readonly string[], opcje: OpcjeDrabinki): NowyMecz[] {
  const n = druzynyId.length;
  if (n < 2) return [];
  const noweId = opcje.noweId ?? (() => crypto.randomUUID());

  let rozmiarDrabinki = 1;
  while (rozmiarDrabinki < n) rozmiarDrabinki *= 2;
  const liczbaRund = Math.log2(rozmiarDrabinki);

  const kolejnosc = kolejnoscObsadzenia(rozmiarDrabinki);
  const sloty: (string | undefined)[] = kolejnosc.map((pozycjaSiewu) => druzynyId[pozycjaSiewu - 1]);

  let numer = opcje.startNumer;
  const rundy: NowyMecz[][] = [];

  const runda1: NowyMecz[] = [];
  for (let i = 0; i < rozmiarDrabinki / 2; i++) {
    const a = sloty[2 * i];
    const b = sloty[2 * i + 1];
    const mecz: NowyMecz = {
      id: noweId(),
      numer: numer++,
      faza: fazaRundy(liczbaRund - 1),
      kolejka: 1,
      pozycjaWDrabince: i,
      druzynaAId: a,
      druzynaBId: b,
    };
    if (a && !b) {
      mecz.status = 'walkower';
      mecz.zwyciezcaId = a;
      mecz.walkowerDla = a;
    } else if (b && !a) {
      mecz.status = 'walkower';
      mecz.zwyciezcaId = b;
      mecz.walkowerDla = b;
    }
    runda1.push(mecz);
  }
  rundy.push(runda1);

  for (let r = 2; r <= liczbaRund; r++) {
    const poprzednia = rundy[r - 2];
    const biezaca: NowyMecz[] = [];
    for (let i = 0; i < poprzednia.length / 2; i++) {
      biezaca.push({
        id: noweId(),
        numer: numer++,
        faza: fazaRundy(liczbaRund - r),
        kolejka: r,
        pozycjaWDrabince: i,
        zrodloAMeczId: poprzednia[2 * i].id,
        zrodloATyp: 'zwyciezca',
        zrodloBMeczId: poprzednia[2 * i + 1].id,
        zrodloBTyp: 'zwyciezca',
      });
    }
    rundy.push(biezaca);
  }

  const wszystkie = rundy.flat();

  if (opcje.meczO3Miejsce && liczbaRund >= 2) {
    const polfinaly = rundy[liczbaRund - 2];
    wszystkie.push({
      id: noweId(),
      numer: numer++,
      faza: 'o_3_miejsce',
      kolejka: liczbaRund,
      zrodloAMeczId: polfinaly[0].id,
      zrodloATyp: 'przegrany',
      zrodloBMeczId: polfinaly[1].id,
      zrodloBTyp: 'przegrany',
    });
  }

  return wszystkie;
}

export interface OpcjeHarmonogramu {
  arenyId: readonly string[];
  /** ISO — moment pierwszego meczu. */
  startAt: string;
  czasMeczuMin: number;
  /** Czas meczu w fazie pucharowej (221); brak = `czasMeczuMin`. Kolejka
   *  drabinki dostaje wtedy dłuższy (albo krótszy) slot niż kolejka grupy. */
  czasMeczuPucharMin?: number;
  przerwaMin: number;
}

/** Slot jednej fali kolejki w minutach: czas gry jej meczów + przerwa.
 *  Kolejka jest jednorodna (cała grupowa albo cała w drabince), więc
 *  wystarczy spojrzeć na pierwszy mecz. */
function slotKolejkiMin(
  mecze: readonly Pick<NowyMecz, 'faza'>[],
  opcje: { czasMeczuMin: number; czasMeczuPucharMin?: number; przerwaMin: number },
): number {
  return czasGryMeczu({ faza: mecze[0]?.faza }, opcje) + opcje.przerwaMin;
}

/**
 * Rozstawia mecze na arenach i w czasie. Grupuje po `kolejka` (w fazie
 * grupowej/lidze — kolejny „przelot" karuzeli; w drabince — runda), bo w
 * obrębie jednej kolejki żadna drużyna nie gra dwa razy — więc mecze tej
 * samej kolejki mogą iść RÓWNOLEGLE na różnych arenach, bez ryzyka kolizji.
 * Gdy aren jest mniej niż meczów w kolejce, kolejka rozlewa się na kolejne
 * „fale" tej samej godziny startowej + wielokrotność (czas meczu + przerwa).
 *
 * Mecze już rozstrzygnięte (wolne losy z `zbudujDrabinke()`, `status` inny niż
 * `zaplanowany`) NIE dostają terminu — nie będą rozgrywane.
 */
function druzynyMeczow(mecze: readonly NowyMecz[]): Set<string> {
  const wynik = new Set<string>();
  for (const m of mecze) {
    if (m.druzynaAId) wynik.add(m.druzynaAId);
    if (m.druzynaBId) wynik.add(m.druzynaBId);
  }
  return wynik;
}

/**
 * Kolejność meczów jednej kolejki: na pierwszą falę (pierwsze `liczbaAren`
 * meczów) idą mecze bez drużyn z `poprzedniaFala`, reszta w pierwotnej
 * kolejności. Gdy takich meczów jest za mało, fala dopełnia się zwykłymi:
 * terminarz ma powstać zawsze, przerwa to preferencja, nie warunek.
 *
 * NUMERY zostają przy godzinach: przestawione mecze wymieniają się numerami,
 * więc „M3" dalej gra przed „M4". Drabinka wiąże mecze po `id`, nie numerze,
 * a w drabince drużyn jeszcze nie ma, więc nic się w niej nie przestawia.
 */
function bezMeczuPodRzad(
  mecze: readonly NowyMecz[],
  poprzedniaFala: ReadonlySet<string>,
  liczbaAren: number,
): NowyMecz[] {
  const koliduje = (m: NowyMecz) =>
    (!!m.druzynaAId && poprzedniaFala.has(m.druzynaAId)) || (!!m.druzynaBId && poprzedniaFala.has(m.druzynaBId));
  if (poprzedniaFala.size === 0 || !mecze.slice(0, liczbaAren).some(koliduje)) return [...mecze];

  const wolne = mecze.filter((m) => !koliduje(m));
  const pierwsza = wolne.slice(0, liczbaAren);
  const wybrane = new Set(pierwsza);
  const kolejnosc = [...pierwsza, ...mecze.filter((m) => !wybrane.has(m))];
  const numery = mecze.map((m) => m.numer).sort((a, b) => a - b);
  return kolejnosc.map((m, i) => ({ ...m, numer: numery[i] }));
}

export function ulozHarmonogram(mecze: readonly NowyMecz[], opcje: OpcjeHarmonogramu): NowyMecz[] {
  const doZaplanowania = mecze.filter((m) => (m.status ?? 'zaplanowany') === 'zaplanowany');
  const juzRozstrzygniete = mecze.filter((m) => (m.status ?? 'zaplanowany') !== 'zaplanowany');

  const poKolejkach = new Map<number, NowyMecz[]>();
  for (const m of doZaplanowania) {
    const k = m.kolejka ?? 1;
    if (!poKolejkach.has(k)) poKolejkach.set(k, []);
    poKolejkach.get(k)!.push(m);
  }
  const kolejki = Array.from(poKolejkach.keys()).sort((a, b) => a - b);

  const areny = opcje.arenyId.length > 0 ? opcje.arenyId : [undefined];
  let slotStart = new Date(opcje.startAt).getTime();

  // Nieprawidłowa data NIE ma po cichu zamienić się w terminarz z NaN.
  // Bez tej osłony `toISOString()` niżej rzucało gołe „RangeError: Invalid
  // time value" wewnątrz obsługi kliknięcia, czyli organizator klikał
  // „Wygeneruj terminarz" i nie działo się nic: ani terminarz, ani komunikat.
  // Realny przypadek: `godzina_startu` z Postgresa ma sekundy, więc sklejenie
  // `${data}T${godzina}:00` dawało `...T10:00:00:00`.
  if (Number.isNaN(slotStart)) {
    throw new Error(`Nie umiem odczytać godziny startu turnieju („${opcje.startAt}").`);
  }

  const zaplanowane: NowyMecz[] = [];
  // Drużyny z poprzedniej fali (2026-12-02, Lipnica: 10 drużyn, jedno boisko).
  // W obrębie kolejki nikt nie gra dwa razy, ale na STYKU kolejek ostatni mecz
  // jednej i pierwszy następnej potrafiły mieć wspólną drużynę, czyli mecz
  // pod rząd bez przerwy. Pierwszą falę kolejki układamy więc z meczów bez
  // tych drużyn, o ile się da.
  let poprzedniaFala = new Set<string>();
  for (const k of kolejki) {
    // Na jednym boisku finał zamyka turniej: mecz o 3. miejsce idzie przed nim.
    // Przy kilku boiskach grają równocześnie, więc finał zostaje na pierwszym.
    const poFinale = (m: NowyMecz) => (areny.length === 1 && m.faza === 'final' ? 1 : 0);
    const wKolejce = [...poKolejkach.get(k)!].sort((a, b) => poFinale(a) - poFinale(b) || a.numer - b.numer);
    const meczeKolejki = bezMeczuPodRzad(wKolejce, poprzedniaFala, areny.length);
    const czasSlotuMs = slotKolejkiMin(meczeKolejki, opcje) * 60_000;
    const liczbaFal = Math.ceil(meczeKolejki.length / areny.length);
    for (let fala = 0; fala < liczbaFal; fala++) {
      const czasFali = new Date(slotStart + fala * czasSlotuMs).toISOString();
      const naFali = meczeKolejki.slice(fala * areny.length, (fala + 1) * areny.length);
      naFali.forEach((m, i) => {
        zaplanowane.push({ ...m, arenaId: areny[i] as string | undefined, zaplanowanyAt: czasFali });
      });
      poprzedniaFala = druzynyMeczow(naFali);
    }
    slotStart += liczbaFal * czasSlotuMs;
  }

  // NUMERY IDĄ PO GODZINIE (2026-12-20, Rzeszów: 5 grup po 4). Generator
  // numeruje fazę grupową grupa po grupie (A: M1-M6, B: M7-M12…), a godziny
  // układa kolejkami przez wszystkie grupy, więc M7 grał o 9:00, przed M3
  // o 10:00. Organizator i hala czytają terminarz po numerach, więc numery
  // przydzielamy na nowo w kolejności rozegrania (godzina, potem arena).
  // Ten sam zestaw numerów, tylko w innej kolejności; drabinka i grupa
  // finałowa wiążą mecze po `id`, nie po numerze.
  const numery = zaplanowane.map((m) => m.numer).sort((a, b) => a - b);
  const poGodzinie = zaplanowane.map((m, i) => ({ ...m, numer: numery[i] }));

  return [...poGodzinie, ...juzRozstrzygniete].sort((a, b) => a.numer - b.numer);
}

export interface SzacunekCzasu {
  liczbaMeczow: number;
  /** Ile „fal" czasowych zajmie terminarz przy tylu arenach. */
  liczbaFal: number;
  czasCalkowityMin: number;
  /** ISO, gdy podano `startAt` — moment końca ostatniej fali. */
  koniecAt?: string;
}

/**
 * Podsumowanie do podglądu w kreatorze/panelu: „12 meczów, ok. 6 fal, koniec
 * ok. 13:40" — bez tego organizator dowiaduje się, że terminarz się nie mieści
 * w oknie boiska dopiero PO wygenerowaniu.
 */
export function szacunekCzasu(
  mecze: readonly NowyMecz[],
  opcje: { liczbaAren: number; czasMeczuMin: number; czasMeczuPucharMin?: number; przerwaMin: number; startAt?: string },
): SzacunekCzasu {
  const doRozegrania = mecze.filter((m) => (m.status ?? 'zaplanowany') === 'zaplanowany');
  // Klucz z fazą: kreator numeruje kolejki drabinki od 1, tak jak grup,
  // a mecze grupy i pucharu mają różny slot (221).
  const poKolejkach = new Map<string, NowyMecz[]>();
  for (const m of doRozegrania) {
    const k = `${m.kolejka ?? 1}|${czyFazaPucharowa(m.faza)}`;
    poKolejkach.set(k, [...(poKolejkach.get(k) ?? []), m]);
  }
  const areny = Math.max(1, opcje.liczbaAren);
  let liczbaFal = 0;
  let czasCalkowityMin = 0;
  for (const meczeKolejki of Array.from(poKolejkach.values())) {
    const fale = Math.ceil(meczeKolejki.length / areny);
    liczbaFal += fale;
    czasCalkowityMin += fale * slotKolejkiMin(meczeKolejki, opcje);
  }

  const wynik: SzacunekCzasu = { liczbaMeczow: doRozegrania.length, liczbaFal, czasCalkowityMin };
  if (opcje.startAt) {
    wynik.koniecAt = new Date(new Date(opcje.startAt).getTime() + czasCalkowityMin * 60_000).toISOString();
  }
  return wynik;
}

/** Miejsce drużyny w pierwszej rundzie drabinki: mecz i strona. */
export interface MiejsceWDrabince {
  meczId: string;
  strona: 'a' | 'b';
}

const czyPierwszaRundaPucharu = (m: NowyMecz) =>
  m.faza !== 'grupa' && m.faza !== 'liga' && !m.zrodloAMeczId && !m.zrodloBMeczId;

/**
 * Ręczna zmiana par w pierwszej rundzie pucharu: zamienia miejscami dwie
 * DRUŻYNY w podglądzie terminarza, zanim organizator go zapisze.
 *
 * Losowanie drabinki zostaje punktem wyjścia, ale organizator zna drużyny
 * i chce np. rozdzielić dwie z tego samego klubu (decyzja właściciela
 * z 2026-11-08). Zamiana działa wyłącznie między dwoma zajętymi miejscami:
 * liczba i pozycja wolnych losów się nie zmienia, więc godziny i boiska
 * z harmonogramu zostają ważne. Wolny los po zamianie dostaje nowego
 * zwycięzcę (drużynę, która na nim stoi), inaczej `zapisz_terminarz()`
 * przepchnęłaby do drugiej rundy drużynę, której tam już nie ma.
 *
 * Zwraca NOWĄ tablicę; przy niedozwolonej zamianie zwraca wejście bez zmian.
 */
export function zamienDruzynyWDrabince(
  mecze: readonly NowyMecz[],
  pierwsze: MiejsceWDrabince,
  drugie: MiejsceWDrabince,
): NowyMecz[] {
  const kopia = mecze.map((m) => ({ ...m }));
  const znajdz = (x: MiejsceWDrabince) => kopia.find((m) => m.id === x.meczId);
  const m1 = znajdz(pierwsze);
  const m2 = znajdz(drugie);
  if (!m1 || !m2 || !czyPierwszaRundaPucharu(m1) || !czyPierwszaRundaPucharu(m2)) return [...mecze];
  const pole = (s: 'a' | 'b'): 'druzynaAId' | 'druzynaBId' => (s === 'a' ? 'druzynaAId' : 'druzynaBId');
  const d1 = m1[pole(pierwsze.strona)];
  const d2 = m2[pole(drugie.strona)];
  if (!d1 || !d2 || (m1 === m2 && pierwsze.strona === drugie.strona)) return [...mecze];

  m1[pole(pierwsze.strona)] = d2;
  m2[pole(drugie.strona)] = d1;

  for (const m of m1 === m2 ? [m1] : [m1, m2]) {
    if (m.status === 'walkower') {
      const zostaje = m.druzynaAId ?? m.druzynaBId;
      m.zwyciezcaId = zostaje;
      m.walkowerDla = zostaje;
    }
  }
  return kopia;
}

// ---------------------------------------------------------------------------
// Faza po grupach (migracja 175)
// ---------------------------------------------------------------------------

export interface GrupaDoAwansu {
  id: string;
  nazwa: string;
}

export interface OpcjeFazyPoGrupach {
  startNumer: number;
  /** Pierwsza kolejka nowej fazy: po ostatniej kolejce grup. */
  startKolejka: number;
  /** Ile drużyn z KAŻDEJ grupy przechodzi dalej. */
  awansuje: number;
  meczO3Miejsce?: boolean;
  noweId?: () => string;
}

// Drużyny kolejnej fazy nie są jeszcze znane, więc generator pracuje na
// znacznikach „miejsce w grupie" i dopiero na końcu zamienia je na źródła.
const ZNACZNIK = 'miejsce:';
const znacznik = (grupaId: string, miejsce: number) => `${ZNACZNIK}${miejsce}:${grupaId}`;
function odczytajZnacznik(id: string | undefined): { grupaId: string; miejsce: number } | null {
  if (!id || !id.startsWith(ZNACZNIK)) return null;
  const reszta = id.slice(ZNACZNIK.length);
  const i = reszta.indexOf(':');
  return { miejsce: Number(reszta.slice(0, i)), grupaId: reszta.slice(i + 1) };
}

function naZrodla(m: NowyMecz): NowyMecz {
  const wynik = { ...m };
  const a = odczytajZnacznik(m.druzynaAId);
  if (a) {
    wynik.druzynaAId = undefined;
    wynik.zrodloAGrupaId = a.grupaId;
    wynik.zrodloAMiejsce = a.miejsce;
  }
  const b = odczytajZnacznik(m.druzynaBId);
  if (b) {
    wynik.druzynaBId = undefined;
    wynik.zrodloBGrupaId = b.grupaId;
    wynik.zrodloBMiejsce = b.miejsce;
  }
  return wynik;
}

/** Rozstawienie do drabinki: najpierw wszystkie pierwsze miejsca, potem drugie
 *  itd. Kolejność wewnątrz „piętra" dobieramy tak, żeby w pierwszej rundzie
 *  jak najrzadziej spotkały się drużyny z tej samej grupy. */
function rozstawienieZGrup(grupy: readonly GrupaDoAwansu[], awansuje: number): string[] {
  const pietra = Array.from({ length: awansuje }, (_, i) => grupy.map((g) => znacznik(g.id, i + 1)));
  const n = grupy.length * awansuje;
  let rozmiar = 1;
  while (rozmiar < n) rozmiar *= 2;
  const kolejnosc = kolejnoscObsadzenia(rozmiar);
  const konflikty = (siew: string[]) => {
    let ile = 0;
    for (let i = 0; i < rozmiar; i += 2) {
      const a = odczytajZnacznik(siew[kolejnosc[i] - 1]);
      const b = odczytajZnacznik(siew[kolejnosc[i + 1] - 1]);
      if (a && b && a.grupaId === b.grupaId) ile++;
    }
    return ile;
  };
  const warianty = (pietro: string[]) => {
    const w: string[][] = [];
    for (let r = 0; r < pietro.length; r++) {
      const obrot = [...pietro.slice(r), ...pietro.slice(0, r)];
      w.push(obrot, [...obrot].reverse());
    }
    return w;
  };
  let najlepsze = pietra.flat();
  let najmniej = konflikty(najlepsze);
  // Pierwsze piętro zostaje w kolejności grup (A1, B1, C1…), przestawiamy dalsze.
  const przeszukaj = (i: number, dotad: string[]) => {
    if (najmniej === 0) return;
    if (i === pietra.length) {
      const k = konflikty(dotad);
      if (k < najmniej) {
        najmniej = k;
        najlepsze = dotad;
      }
      return;
    }
    for (const w of warianty(pietra[i])) przeszukaj(i + 1, [...dotad, ...w]);
  };
  if (pietra.length > 1 && pietra.length <= 4) przeszukaj(1, pietra[0]);
  return najlepsze;
}

/**
 * Drabinka z miejsc w grupach (`grupy_puchar`): „Zwycięzca A" kontra
 * „2. miejsce B" itd. Drabinka liczy się tak samo jak przy pucharze
 * (`zbudujDrabinke()`); wolny los nie staje się tu meczem-walkowerem, bo jego
 * zwycięzca nie jest jeszcze znany. Miejsce z grupy wchodzi wtedy wprost
 * do meczu drugiej rundy.
 */
export function drabinkaZGrup(grupy: readonly GrupaDoAwansu[], opcje: OpcjeFazyPoGrupach): NowyMecz[] {
  const siew = rozstawienieZGrup(grupy, opcje.awansuje);
  if (siew.length < 2) return [];
  const drabinka = zbudujDrabinke(siew, {
    startNumer: opcje.startNumer,
    meczO3Miejsce: opcje.meczO3Miejsce,
    noweId: opcje.noweId,
  });
  const wolneLosy = new Map<string, string>();
  for (const m of drabinka) {
    if (m.status === 'walkower' && m.walkowerDla) wolneLosy.set(m.id, m.walkowerDla);
  }
  const bezWolnych = drabinka
    .filter((m) => !wolneLosy.has(m.id))
    .map((m) => {
      const kopia = { ...m };
      if (kopia.zrodloAMeczId && wolneLosy.has(kopia.zrodloAMeczId)) {
        kopia.druzynaAId = wolneLosy.get(kopia.zrodloAMeczId);
        kopia.zrodloAMeczId = undefined;
        kopia.zrodloATyp = undefined;
      }
      if (kopia.zrodloBMeczId && wolneLosy.has(kopia.zrodloBMeczId)) {
        kopia.druzynaBId = wolneLosy.get(kopia.zrodloBMeczId);
        kopia.zrodloBMeczId = undefined;
        kopia.zrodloBTyp = undefined;
      }
      return kopia;
    });
  return bezWolnych.map((m, i) => naZrodla({
    ...m,
    numer: opcje.startNumer + i,
    kolejka: (m.kolejka ?? 1) + opcje.startKolejka - 1,
  }));
}

export interface OpcjeMeczowOMiejsca {
  startNumer: number;
  kolejka: number;
  /** Ile drużyn z grupy gra w drabince; o miejsca gra reszta. */
  awansuje: number;
  /** Liczba drużyn w mniejszej z dwóch grup. */
  najmniejszaGrupa: number;
  /** O które miejsca gramy (230): 5, 7, 9…; brak = o wszystkie. */
  miejsca?: readonly number[] | null;
  noweId?: () => string;
}

/** O które miejsce grają k-te drużyny DWÓCH grup: 3. z 3. o 5., 4. z 4. o 7. */
export function stawkaMeczuOMiejsce(miejsceWGrupie: number): number {
  return 2 * miejsceWGrupie - 1;
}

/** Miejsca, o które da się zagrać przy tylu drużynach w dwóch równych grupach. */
export function mozliweMiejsca(liczbaDruzyn: number, awansuje: number): number[] {
  const wynik: number[] = [];
  for (let k = Math.max(1, awansuje) + 1; k <= Math.floor(liczbaDruzyn / 2); k++) wynik.push(stawkaMeczuOMiejsce(k));
  return wynik;
}

/**
 * Mecze o dalsze miejsca po dwóch grupach (227): 5-5, 4-4, 3-3, od najniższej
 * stawki, w jednej kolejce PRZED drabinką. Półfinaliści dostają wtedy przerwę
 * po grupach. Przy trzech i więcej grupach „trzecie miejsca” nie tworzą par,
 * więc nie powstaje nic. Drużyna bez odpowiednika w mniejszej grupie nie gra.
 *
 * Przy jednym awansującym mecz drugich drużyn JEST meczem o 3. miejsce, więc
 * dostaje tę fazę: z niej podium bierze trzecie miejsce.
 */
export function meczeOMiejscaZGrup(grupy: readonly GrupaDoAwansu[], opcje: OpcjeMeczowOMiejsca): NowyMecz[] {
  if (grupy.length !== 2) return [];
  const noweId = opcje.noweId ?? (() => crypto.randomUUID());
  const wynik: NowyMecz[] = [];
  for (let k = opcje.najmniejszaGrupa; k > opcje.awansuje; k--) {
    if (opcje.miejsca && !opcje.miejsca.includes(stawkaMeczuOMiejsce(k))) continue;
    wynik.push({
      id: noweId(),
      numer: opcje.startNumer + wynik.length,
      faza: stawkaMeczuOMiejsce(k) === 3 ? 'o_3_miejsce' : 'o_miejsce',
      kolejka: opcje.kolejka,
      zrodloAGrupaId: grupy[0].id,
      zrodloAMiejsce: k,
      zrodloBGrupaId: grupy[1].id,
      zrodloBMiejsce: k,
    });
  }
  return wynik;
}

/**
 * Grupa finałowa (`grupy_finalowa`): awansujący z każdej grupy grają każdy
 * z każdym w jednej, dodatkowej grupie. Wzór: turniej „Gramy dla Marysi"
 * (trzy grupy po pięć, zwycięzcy grają o podium w grupie finałowej F).
 */
export function grupaFinalowaZGrup(
  grupy: readonly GrupaDoAwansu[],
  grupaFinalowaId: string,
  opcje: OpcjeFazyPoGrupach,
): NowyMecz[] {
  const uczestnicy: string[] = [];
  for (let miejsce = 1; miejsce <= opcje.awansuje; miejsce++) {
    for (const g of grupy) uczestnicy.push(znacznik(g.id, miejsce));
  }
  return meczeKazdyZKazdym(uczestnicy, {
    startNumer: opcje.startNumer,
    grupaId: grupaFinalowaId,
    faza: 'grupa',
    noweId: opcje.noweId,
  }).map((m) => naZrodla({ ...m, kolejka: (m.kolejka ?? 1) + opcje.startKolejka - 1 }));
}

/** „Zwycięzca A", „2. miejsce B": podpis miejsca, zanim grupa się rozstrzygnie. */
export function nazwaMiejscaWGrupie(nazwaGrupy: string, miejsce: number): string {
  // „Zwycięzca barażu 1”: the name is a Polish noun here, not a letter.
  const baraz = /^baraż\s+(.+)$/i.exec(nazwaGrupy.trim());
  if (baraz) return miejsce === 1 ? `Zwycięzca barażu ${baraz[1]}` : `${miejsce}. miejsce, baraż ${baraz[1]}`;
  return miejsce === 1 ? `Zwycięzca ${nazwaGrupy}` : `${miejsce}. miejsce ${nazwaGrupy}`;
}
