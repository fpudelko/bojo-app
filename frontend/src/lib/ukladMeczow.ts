// ZMIANA KOLEJNOŚCI MECZÓW (2026-12-28, prośba właściciela: „godziny po lewej
// i można zamieniać mecze drag and drop”). Zasada całego pliku: GODZINY STOJĄ,
// MECZE SIĘ RUSZAJĄ. Termin i boisko to miejsce w planie, a zmiana kolejności
// rozdziela te same miejsca między mecze inaczej. Dzięki temu przerwy i koniec
// dnia zostają tam, gdzie były.
//
//   • upuszczenie NA mecz    → `zamienMecze()`: dwa mecze zamieniają się miejscami,
//   • upuszczenie MIĘDZY     → `wstawMecz()`: reszta przesuwa się o jedno miejsce.
//
// Mecze rozegrane, w toku i bez godziny nie biorą w tym udziału. Czyste funkcje,
// wspólne dla podglądu generatora (`NowyMecz`) i zapisanego terminarza (`TurniejMecz`).
import type { MeczFaza, TurniejPrzerwa } from '@/types';
import { czasGryMeczu } from './zegarMeczu';
import { chwilaWPolsce } from './czasPolski';

export interface MeczUkladu {
  id: string;
  numer: number;
  faza: MeczFaza;
  grupaId?: string;
  kolejka?: number;
  druzynaAId?: string;
  druzynaBId?: string;
  zrodloAMeczId?: string;
  zrodloBMeczId?: string;
  zrodloAGrupaId?: string;
  zrodloBGrupaId?: string;
  arenaId?: string;
  zaplanowanyAt?: string;
  status?: string;
  czasGryMin?: number;
}

export interface CzasyUkladu { czasMeczuMin: number; czasMeczuPucharMin?: number; przerwaMin: number }
export type StronaCelu = 'przed' | 'po';

const ms = (iso: string) => new Date(iso).getTime();
const iso = (t: number) => new Date(t).toISOString();

export function czyRuchomy(m: MeczUkladu): boolean {
  return (m.status ?? 'zaplanowany') === 'zaplanowany' && !!m.zaplanowanyAt;
}

/** Po godzinie, potem po boisku (kolejność boisk z ustawień), potem po numerze. */
export function porownajMiejsca(areny: readonly string[] = []) {
  const nr = (id?: string) => { const i = id ? areny.indexOf(id) : -1; return i < 0 ? areny.length : i; };
  return (a: MeczUkladu, b: MeczUkladu): number => {
    if (!a.zaplanowanyAt || !b.zaplanowanyAt) return Number(!a.zaplanowanyAt) - Number(!b.zaplanowanyAt) || a.numer - b.numer;
    return ms(a.zaplanowanyAt) - ms(b.zaplanowanyAt) || nr(a.arenaId) - nr(b.arenaId) || a.numer - b.numer;
  };
}

/** Numery idą po godzinie (ta sama reguła co w `ulozHarmonogram()`): ruchome
 *  mecze dzielą między siebie SWÓJ zestaw numerów, rozegrane zachowują własne. */
export function przenumeruj<M extends MeczUkladu>(mecze: readonly M[], areny: readonly string[] = []): M[] {
  const ruchome = mecze.filter(czyRuchomy);
  const numery = ruchome.map((m) => m.numer).sort((a, b) => a - b);
  const nowe = new Map([...ruchome].sort(porownajMiejsca(areny)).map((m, i) => [m.id, numery[i]]));
  return mecze.map((m) => (nowe.has(m.id) ? { ...m, numer: nowe.get(m.id)! } : m));
}

type Miejsce = Pick<MeczUkladu, 'arenaId' | 'zaplanowanyAt'>;
const naMiejsca = <M extends MeczUkladu>(mecze: readonly M[], zmiany: ReadonlyMap<string, Miejsce>): M[] =>
  mecze.map((m) => (zmiany.has(m.id) ? { ...m, ...zmiany.get(m.id)! } : m));
const miejsce = (m: MeczUkladu): Miejsce => ({ arenaId: m.arenaId, zaplanowanyAt: m.zaplanowanyAt });

export function zamienMecze<M extends MeczUkladu>(mecze: readonly M[], idA: string, idB: string, areny: readonly string[] = []): M[] {
  const a = mecze.find((m) => m.id === idA);
  const b = mecze.find((m) => m.id === idB);
  if (!a || !b || a === b || !czyRuchomy(a) || !czyRuchomy(b)) return [...mecze];
  return przenumeruj(naMiejsca(mecze, new Map([[a.id, miejsce(b)], [b.id, miejsce(a)]])), areny);
}

/** Mecz przechodzi z pozycji `z` na `na`, a mecze pomiędzy przesuwają się
 *  o jedno miejsce. `kolejka` wyznacza, o które miejsca chodzi. */
function obroc<M extends MeczUkladu>(mecze: readonly M[], kolejka: readonly M[], z: number, na: number, areny: readonly string[]): M[] {
  if (z === na || z < 0 || na < 0) return [...mecze];
  const nowa = [...kolejka];
  const [wyjety] = nowa.splice(z, 1);
  nowa.splice(na, 0, wyjety);
  return przenumeruj(naMiejsca(mecze, new Map(nowa.map((m, i) => [m.id, miejsce(kolejka[i])]))), areny);
}

/**
 * Wstawienie meczu przed albo po innym.
 *
 * `kolumny: false` (lista): przesuwają się mecze między starym a nowym miejscem,
 * w kolejności, którą widać na liście.
 * `kolumny: true` (siatka z boiskami w kolumnach): na tym samym boisku tak samo,
 * a przy przejściu na inne boisko przesuwają się tylko mecze TAMTEGO boiska
 * i jeden z nich zajmuje zwolnione miejsce. Zestaw godzin się nie zmienia, więc
 * nic nie wydłuża dnia.
 */
export function wstawMecz<M extends MeczUkladu>(
  mecze: readonly M[], id: string, celId: string, strona: StronaCelu,
  { areny = [], kolumny = false }: { areny?: readonly string[]; kolumny?: boolean } = {},
): M[] {
  const m = mecze.find((x) => x.id === id);
  const cel = mecze.find((x) => x.id === celId);
  if (!m || !cel || m === cel || !czyRuchomy(m) || !czyRuchomy(cel)) return [...mecze];
  const ruchome = mecze.filter(czyRuchomy).sort(porownajMiejsca(areny));

  if (!kolumny || m.arenaId === cel.arenaId) {
    const kolejka = kolumny ? ruchome.filter((x) => x.arenaId === cel.arenaId) : ruchome;
    const z = kolejka.indexOf(m);
    let na = kolejka.indexOf(cel) + (strona === 'po' ? 1 : 0);
    if (na > z) na -= 1;
    return obroc(mecze, kolejka, z, na, areny);
  }

  const kolumna = ruchome.filter((x) => x.arenaId === cel.arenaId);
  const przed = kolumna.indexOf(cel) + (strona === 'po' ? 1 : 0); // miejsce wstawienia w kolumnie
  const czas = ms(m.zaplanowanyAt!);
  const wczesniejsze = kolumna.slice(0, przed).filter((x) => ms(x.zaplanowanyAt!) >= czas);
  if (wczesniejsze.length > 0) {
    // W dół: mecze tamtego boiska idą w górę, pierwszy z nich na zwolnione miejsce.
    return obroc(mecze, [m, ...wczesniejsze], 0, wczesniejsze.length, areny);
  }
  const pozniejsze = kolumna.slice(przed).filter((x) => ms(x.zaplanowanyAt!) <= czas);
  if (pozniejsze.length > 0) return obroc(mecze, [...pozniejsze, m], pozniejsze.length, 0, areny);
  return zamienMecze(mecze, id, celId, areny);
}

/** Puste miejsce w siatce boisk: mecz po prostu tam przechodzi. */
export function przeniesMecz<M extends MeczUkladu>(mecze: readonly M[], id: string, na: Miejsce, areny: readonly string[] = []): M[] {
  const m = mecze.find((x) => x.id === id);
  if (!m || !czyRuchomy(m)) return [...mecze];
  return przenumeruj(naMiejsca(mecze, new Map([[id, na]])), areny);
}

/**
 * Przerwa przeciągnięta w inne miejsce dnia. Mecze, które mija, przesuwają się
 * o długość przerwy w przeciwną stronę, reszta dnia stoi. `null`, gdy nie da się
 * tego zrobić: inny dzień albo po drodze jest mecz już rozpoczęty.
 */
export function przesunPrzerwe<M extends MeczUkladu>(
  mecze: readonly M[], przerwy: readonly TurniejPrzerwa[], przerwaId: string, celId: string, strona: StronaCelu,
  czasy: CzasyUkladu,
): { mecze: M[]; przerwy: TurniejPrzerwa[] } | null {
  const p = przerwy.find((x) => x.id === przerwaId);
  const cel = mecze.find((x) => x.id === celId);
  if (!p || !cel?.zaplanowanyAt) return null;
  const dzien = chwilaWPolsce(p.odAt).data;
  if (chwilaWPolsce(cel.zaplanowanyAt).data !== dzien) return null;
  const dnia = mecze.filter((m) => m.zaplanowanyAt && chwilaWPolsce(m.zaplanowanyAt).data === dzien);
  const starty = Array.from(new Set(dnia.map((m) => ms(m.zaplanowanyAt!)))).sort((a, b) => a - b);
  const od = ms(p.odAt);
  const dlugosc = ms(p.doAt) - od;
  const tCel = ms(cel.zaplanowanyAt);
  const t = strona === 'przed' ? tCel : starty.find((s) => s > tCel);

  const przesun = (warunek: (s: number) => boolean, oIle: number, nowyOd: (przesuniete: M[]) => number) => {
    const objete = dnia.filter((m) => warunek(ms(m.zaplanowanyAt!)));
    if (objete.some((m) => !czyRuchomy(m))) return null;
    if (objete.length === 0) return { mecze: [...mecze], przerwy: [...przerwy] };
    const zmiany = new Map(objete.map((m) => [m.id, { arenaId: m.arenaId, zaplanowanyAt: iso(ms(m.zaplanowanyAt!) + oIle) }]));
    const nowe = naMiejsca(mecze, zmiany);
    const start = nowyOd(nowe.filter((m) => zmiany.has(m.id)));
    return {
      mecze: nowe,
      przerwy: przerwy.map((x) => (x.id === p.id ? { ...x, odAt: iso(start), doAt: iso(start + dlugosc) } : x)),
    };
  };

  if (t !== undefined && t < od) return przesun((s) => s >= t && s < od, dlugosc, () => t);
  // W dół dnia: mecze po przerwie wchodzą na jej miejsce, a ona staje za nimi.
  return przesun(
    (s) => s >= od && (t === undefined || s < t),
    -dlugosc,
    (objete) => Math.max(...objete.map((m) => ms(m.zaplanowanyAt!) + (czasGryMeczu(m, czasy) + czasy.przerwaMin) * 60_000)),
  );
}

// ── Co jest nie tak z układem ───────────────────────────────────────────────

export interface ProblemUkladu {
  /** `blokada`: tak się nie da zagrać. `uwaga`: da się, ale lepiej wiedzieć. */
  typ: 'blokada' | 'uwaga';
  /** Stały klucz, żeby odróżnić nowy problem od tego, który już był. */
  klucz: string;
  tekst: string;
  meczIds: string[];
}

export function problemyUkladu(
  mecze: readonly MeczUkladu[], czasy: CzasyUkladu, nazwaDruzyny: (id: string) => string,
  przerwy: readonly Pick<TurniejPrzerwa, 'odAt' | 'doAt' | 'nazwa'>[] = [],
): ProblemUkladu[] {
  const wynik: ProblemUkladu[] = [];
  const zCzasem = mecze.filter((m) => m.zaplanowanyAt && m.status !== 'odwolany').sort(porownajMiejsca());
  const start = (m: MeczUkladu) => ms(m.zaplanowanyAt!);
  const koniec = (m: MeczUkladu) => start(m) + czasGryMeczu(m, czasy) * 60_000;
  const poId = new Map(mecze.map((m) => [m.id, m]));

  const druzyny = new Map<string, MeczUkladu[]>();
  const boiska = new Map<string, MeczUkladu[]>();
  const koniecGrupy = new Map<string, MeczUkladu>();
  const dopisz = (mapa: Map<string, MeczUkladu[]>, k: string | undefined, m: MeczUkladu) => {
    if (k) mapa.set(k, [...(mapa.get(k) ?? []), m]);
  };
  for (const m of zCzasem) {
    dopisz(druzyny, m.druzynaAId, m);
    dopisz(druzyny, m.druzynaBId, m);
    dopisz(boiska, m.arenaId ?? 'brak', m);
    if (m.faza === 'grupa' && m.grupaId) {
      const ostatni = koniecGrupy.get(m.grupaId);
      if (!ostatni || koniec(m) > koniec(ostatni)) koniecGrupy.set(m.grupaId, m);
    }
  }

  druzyny.forEach((lista, d) => {
    for (let i = 1; i < lista.length; i++) {
      const [a, b] = [lista[i - 1], lista[i]];
      const odpoczynek = start(b) - koniec(a);
      if (odpoczynek < 0) {
        wynik.push({ typ: 'blokada', klucz: `naraz|${d}|${[a.id, b.id].sort().join()}`, tekst: `${nazwaDruzyny(d)} gra w dwóch meczach naraz`, meczIds: [a.id, b.id] });
      } else if (odpoczynek < czasGryMeczu(a, czasy) * 60_000 && czyRuchomy(b)) {
        // Mniej niż jeden mecz odpoczynku = drugi mecz pod rząd.
        wynik.push({ typ: 'uwaga', klucz: `podrzad|${d}|${[a.id, b.id].sort().join()}`, tekst: `${nazwaDruzyny(d)} gra dwa mecze pod rząd`, meczIds: [a.id, b.id] });
      }
    }
  });
  boiska.forEach((lista) => {
    for (let i = 1; i < lista.length; i++) {
      if (start(lista[i]) < koniec(lista[i - 1]) && czyRuchomy(lista[i])) {
        wynik.push({
          typ: 'uwaga', klucz: `boisko|${[lista[i - 1].id, lista[i].id].sort().join()}`,
          tekst: `M${lista[i - 1].numer} i M${lista[i].numer} nachodzą na siebie na tym samym boisku`, meczIds: [lista[i - 1].id, lista[i].id],
        });
      }
    }
  });
  for (const m of zCzasem) {
    if (!czyRuchomy(m)) continue;
    for (const zrodlo of [m.zrodloAMeczId, m.zrodloBMeczId]) {
      const z = zrodlo ? poId.get(zrodlo) : undefined;
      if (z?.zaplanowanyAt && koniec(z) > start(m)) {
        wynik.push({ typ: 'blokada', klucz: `drabinka|${z.id}|${m.id}`, tekst: `M${m.numer} czeka na wynik M${z.numer}, więc nie może być wcześniej`, meczIds: [z.id, m.id] });
      }
    }
    for (const g of Array.from(new Set([m.zrodloAGrupaId, m.zrodloBGrupaId]))) {
      const z = g ? koniecGrupy.get(g) : undefined;
      if (z && koniec(z) > start(m)) {
        wynik.push({ typ: 'blokada', klucz: `grupa|${g}|${m.id}`, tekst: `M${m.numer} czeka na koniec meczów w grupie, więc nie może być wcześniej`, meczIds: [z.id, m.id] });
      }
    }
    for (const p of przerwy) {
      if (start(m) < ms(p.doAt) && koniec(m) > ms(p.odAt)) {
        wynik.push({ typ: 'uwaga', klucz: `przerwa|${p.odAt}|${m.id}`, tekst: `M${m.numer} wypada w przerwie „${p.nazwa}”`, meczIds: [m.id] });
      }
    }
  }
  return wynik;
}

/** Blokady, których wcześniej nie było. Stary błąd w terminarzu nie zamyka
 *  drogi do jego naprawienia. */
export function noweBlokady(przed: readonly ProblemUkladu[], po: readonly ProblemUkladu[]): ProblemUkladu[] {
  const byly = new Set(przed.map((p) => p.klucz));
  return po.filter((p) => p.typ === 'blokada' && !byly.has(p.klucz));
}

// ── Odpoczynek drużyn ───────────────────────────────────────────────────────

export interface OdpoczynekDruzyny {
  druzynaId: string;
  mecze: number;
  /** ISO pierwszego gwizdka i końca ostatniego meczu. */
  odAt: string;
  doAt: string;
  /** Minuty między meczami tego samego dnia; brak przy jednym meczu. */
  najkrotsza?: number;
  najdluzsza?: number;
}

export function odpoczynekDruzyn(mecze: readonly MeczUkladu[], czasy: CzasyUkladu): OdpoczynekDruzyny[] {
  const mapa = new Map<string, MeczUkladu[]>();
  for (const m of mecze.filter((x) => x.zaplanowanyAt && x.status !== 'odwolany').sort(porownajMiejsca())) {
    for (const d of [m.druzynaAId, m.druzynaBId]) if (d) mapa.set(d, [...(mapa.get(d) ?? []), m]);
  }
  return Array.from(mapa, ([druzynaId, lista]) => {
    const koniec = (m: MeczUkladu) => ms(m.zaplanowanyAt!) + czasGryMeczu(m, czasy) * 60_000;
    const przerwy = lista.slice(1).flatMap((m, i) =>
      chwilaWPolsce(m.zaplanowanyAt!).data === chwilaWPolsce(lista[i].zaplanowanyAt!).data
        ? [Math.round((ms(m.zaplanowanyAt!) - koniec(lista[i])) / 60_000)] : []);
    return {
      druzynaId, mecze: lista.length, odAt: lista[0].zaplanowanyAt!, doAt: iso(koniec(lista[lista.length - 1])),
      ...(przerwy.length > 0 ? { najkrotsza: Math.min(...przerwy), najdluzsza: Math.max(...przerwy) } : {}),
    };
  });
}

/** Koniec ostatniego meczu (ISO). */
export function koniecUkladu(mecze: readonly MeczUkladu[], czasy: CzasyUkladu): string | undefined {
  const konce = mecze.filter((m) => m.zaplanowanyAt && m.status !== 'odwolany').map((m) => ms(m.zaplanowanyAt!) + czasGryMeczu(m, czasy) * 60_000);
  return konce.length > 0 ? iso(Math.max(...konce)) : undefined;
}

/** Tylko to, co się zmieniło: do zapisu jednym wywołaniem bazy. */
export function zmianyUkladu(przed: readonly MeczUkladu[], po: readonly MeczUkladu[]) {
  const stare = new Map(przed.map((m) => [m.id, m]));
  return po.filter((m) => {
    const s = stare.get(m.id);
    return czyRuchomy(m) && s && (s.numer !== m.numer || s.arenaId !== m.arenaId
      || !s.zaplanowanyAt || ms(s.zaplanowanyAt) !== ms(m.zaplanowanyAt!));
  }).map((m) => ({ id: m.id, numer: m.numer, arenaId: m.arenaId, zaplanowanyAt: m.zaplanowanyAt! }));
}
