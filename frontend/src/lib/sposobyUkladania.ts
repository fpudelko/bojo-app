// JAK UŁOŻYĆ TERMINARZ (2026-12-28). `turniejFormat.ts` mówi, KTO z kim gra,
// a ten plik, KIEDY: jeden z czterech sposobów, życzenia drużyn, mecz otwarcia,
// przerwy i „muszę skończyć do”. Mecze ze znanymi drużynami (grupy, liga)
// układamy sami, a drabinkę i grupę finałową stawia za nimi `ulozHarmonogram()`.
//
// Szukanie: poprawny układ początkowy, potem losowe zamiany dwóch meczów
// (wyżarzanie). Ziarno jest jawne, więc ten sam `wariant` daje ten sam układ,
// a „Ułóż inaczej” to po prostu następny wariant.
import type { TurniejPrzerwa } from '@/types';
import { ulozHarmonogram, type NowyMecz } from './turniejFormat';
import { przesuniecieZaPrzerwe } from './turniejEtykiety';
import { instantZCzasuPolskiego, chwilaWPolsce } from './czasPolski';
import { koniecUkladu, przenumeruj } from './ukladMeczow';

export type SposobUkladania = 'rowno' | 'grupami' | 'na_zmiane' | 'zwarcie';

export interface ZyczenieDruzyny {
  druzynaId: string;
  /** HH:MM: nie grają wcześniej. */
  od?: string;
  /** HH:MM: do tej godziny mają skończyć ostatni mecz. */
  do?: string;
}

export interface OpcjeUkladania {
  sposob: SposobUkladania;
  arenyId: readonly string[];
  /** ISO pierwszego gwizdka. */
  startAt: string;
  czasMeczuMin: number;
  czasMeczuPucharMin?: number;
  przerwaMin: number;
  przerwy?: readonly TurniejPrzerwa[];
  zyczenia?: readonly ZyczenieDruzyny[];
  otwarcie?: { a: string; b: string };
  /** Pary drużyn jednego klubu, które mają zagrać ze sobą na początku. */
  derby?: readonly (readonly [string, string])[];
  /** Grupa, która zaczyna przy `grupami` i `na_zmiane`. */
  pierwszaGrupa?: string;
  wariant?: number;
  /** `false` = sam układ początkowy: wystarcza do policzenia godziny końca. */
  szukaj?: boolean;
}

/** Które sposoby mają sens: bez grup nie ma „grupa po grupie”, a w samym
 *  pucharze kolejność wynika z drabinki. */
export function dostepneSposoby(format: string, liczbaGrup: number): SposobUkladania[] {
  if (format === 'puchar') return [];
  return format === 'liga' || liczbaGrup < 2 ? ['rowno', 'na_zmiane', 'zwarcie'] : ['rowno', 'grupami', 'na_zmiane', 'zwarcie'];
}

function losowanie(ziarno: number) {
  let a = (ziarno + 1) * 0x9e3779b1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const czyZnany = (m: NowyMecz) =>
  (m.faza === 'grupa' || m.faza === 'liga') && !!m.druzynaAId && !!m.druzynaBId && (m.status ?? 'zaplanowany') === 'zaplanowany';

/** Kolejność startowa: dla „grupa po grupie” blokami, inaczej kolejka po kolejce. */
function kolejnoscStartowa(mecze: readonly NowyMecz[], o: OpcjeUkladania): NowyMecz[] {
  const grupy = Array.from(new Set(mecze.map((m) => m.grupaId ?? '')));
  // Kolejny wariant startuje z innego rozdania: grupy i kolejki w innej
  // kolejności. Przy „kolejka po kolejce” kolejki zostają, bo mają numery.
  const los = losowanie(o.wariant ?? 0);
  const rangi = new Map<string, number>();
  const ranga = (k: string) => { if (!rangi.has(k)) rangi.set(k, los()); return rangi.get(k)!; };
  if (o.wariant) grupy.sort((a, b) => ranga(`g${a}`) - ranga(`g${b}`));
  const kolejka = (m: NowyMecz) => (o.wariant && o.sposob !== 'na_zmiane' ? ranga(`k${m.kolejka ?? 1}`) : m.kolejka ?? 1);
  if (o.pierwszaGrupa && grupy.includes(o.pierwszaGrupa)) {
    grupy.splice(grupy.indexOf(o.pierwszaGrupa), 1);
    grupy.unshift(o.pierwszaGrupa);
  }
  const g = (m: NowyMecz) => grupy.indexOf(m.grupaId ?? '');
  const blokami = o.sposob === 'grupami' || o.sposob === 'zwarcie';
  return [...mecze].sort((a, b) => (blokami
    ? g(a) - g(b) || kolejka(a) - kolejka(b)
    : kolejka(a) - kolejka(b) || g(a) - g(b)) || (o.wariant ? ranga(a.id) - ranga(b.id) : a.numer - b.numer));
}

/** Mecze po kolei na pierwsze miejsce, w którym żadna z drużyn nie gra. */
function rozstaw(kolejnosc: readonly NowyMecz[], boisk: number): (NowyMecz | null)[] {
  const tury: NowyMecz[][] = [];
  const zajete: Set<string>[] = [];
  let pierwszaWolna = 0;
  for (const m of kolejnosc) {
    let t = pierwszaWolna;
    while (tury[t] && (tury[t].length >= boisk || zajete[t].has(m.druzynaAId!) || zajete[t].has(m.druzynaBId!))) t++;
    if (!tury[t]) { tury[t] = []; zajete[t] = new Set(); }
    tury[t].push(m);
    zajete[t].add(m.druzynaAId!).add(m.druzynaBId!);
    while (tury[pierwszaWolna]?.length >= boisk) pierwszaWolna++;
  }
  return tury.flatMap((t) => Array.from({ length: boisk }, (_, i) => t[i] ?? null));
}

/** Start każdej tury, z pominięciem przerw. */
function startyTur(ile: number, startMs: number, o: OpcjeUkladania): number[] {
  const przerwy = [...(o.przerwy ?? [])].map((p) => [new Date(p.odAt).getTime(), new Date(p.doAt).getTime()]).sort((a, b) => a[0] - b[0]);
  const wynik: number[] = [];
  let t = startMs;
  for (let i = 0; i < ile; i++) {
    for (const [od, doMs] of przerwy) if (t < doMs && t + o.czasMeczuMin * 60_000 > od) t = doMs;
    wynik.push(t);
    t += (o.czasMeczuMin + o.przerwaMin) * 60_000;
  }
  return wynik;
}

export function ulozTerminarz(mecze: readonly NowyMecz[], o: OpcjeUkladania): NowyMecz[] {
  const startMs = new Date(o.startAt).getTime();
  if (Number.isNaN(startMs)) throw new Error(`Nie umiem odczytać godziny startu turnieju („${o.startAt}”).`);
  const boisk = Math.max(1, o.arenyId.length);
  const znane = mecze.filter(czyZnany);
  const reszta = mecze.filter((m) => !czyZnany(m));

  // Mecz otwarcia przy układzie blokami musi być z grupy, która zaczyna.
  const otwarcie = o.otwarcie && znane.find((m) =>
    [m.druzynaAId, m.druzynaBId].includes(o.otwarcie!.a) && [m.druzynaAId, m.druzynaBId].includes(o.otwarcie!.b));
  const opcje = otwarcie?.grupaId ? { ...o, pierwszaGrupa: otwarcie.grupaId } : o;

  const pola = rozstaw(kolejnoscStartowa(znane, opcje), boisk);
  const tur = pola.length / boisk;
  const starty = startyTur(tur, startMs, o);
  if (o.szukaj !== false && znane.length > 2) szukajLepszego(pola, boisk, starty, opcje, otwarcie?.id);

  const ulozone: NowyMecz[] = [];
  for (let t = 0; t < tur; t++) {
    const tura = pola.slice(t * boisk, (t + 1) * boisk).filter((m): m is NowyMecz => !!m)
      .sort((a, b) => Number(b.id === otwarcie?.id) - Number(a.id === otwarcie?.id) || a.numer - b.numer);
    tura.forEach((m, i) => ulozone.push({ ...m, arenaId: o.arenyId[i], zaplanowanyAt: new Date(starty[t]).toISOString() }));
  }

  // Tury poza ostatnią zajmują pełny slot, więc dalsza faza zaczyna się po nim.
  const poGrupach = tur > 0 ? starty[tur - 1] + (o.czasMeczuMin + o.przerwaMin) * 60_000 : startMs;
  let dalej = reszta.length > 0 ? ulozHarmonogram(reszta, { ...o, startAt: new Date(poGrupach).toISOString() }) : [];
  for (const p of [...(o.przerwy ?? [])].sort((a, b) => a.odAt.localeCompare(b.odAt))) {
    const nowe = new Map(przesuniecieZaPrzerwe(
      dalej.map((m) => ({ ...m, status: m.status ?? ('zaplanowany' as const) })), p.odAt, p.doAt, o,
    ).map((z) => [z.id, z.zaplanowanyAt]));
    dalej = dalej.map((m) => (nowe.has(m.id) ? { ...m, zaplanowanyAt: nowe.get(m.id) } : m));
  }
  return przenumeruj([...ulozone, ...dalej], o.arenyId).sort(porownajPoNumerze);
}
const porownajPoNumerze = (a: NowyMecz, b: NowyMecz) => a.numer - b.numer;

function szukajLepszego(pola: (NowyMecz | null)[], boisk: number, starty: readonly number[], o: OpcjeUkladania, otwarcieId?: string) {
  const los = losowanie(o.wariant ?? 0);
  const tur = starty.length;
  const druzyny = new Map<string, number>();
  const nr = (id: string) => { if (!druzyny.has(id)) druzyny.set(id, druzyny.size); return druzyny.get(id)!; };
  const mecze = pola.filter((m): m is NowyMecz => !!m);
  const A = mecze.map((m) => nr(m.druzynaAId!));
  const B = mecze.map((m) => nr(m.druzynaBId!));
  const uklad = new Int32Array(pola.length).fill(-1);
  let k = 0;
  pola.forEach((m, i) => { if (m) uklad[i] = k++; });

  // Kto może się z kim zamienić: bloki grup i kolejki zostają na miejscu.
  const blok = mecze.map((m) => (o.sposob === 'grupami' ? m.grupaId ?? '' : o.sposob === 'na_zmiane' ? String(m.kolejka ?? 1) : ''));
  const ile = new Array<number>(druzyny.size).fill(0);
  const minT = new Array<number>(druzyny.size).fill(Infinity);
  const maxT = new Array<number>(druzyny.size).fill(-1);
  uklad.forEach((m, i) => {
    if (m < 0) return;
    const t = Math.floor(i / boisk);
    for (const d of [A[m], B[m]]) { ile[d]++; minT[d] = Math.min(minT[d], t); maxT[d] = Math.max(maxT[d], t); }
  });
  // Idealny odstęp: dzień (albo blok grupy) podzielony na mecze drużyny.
  const zakresBloku = new Map<string, [number, number]>();
  uklad.forEach((m, i) => {
    if (m < 0) return;
    const t = Math.floor(i / boisk);
    const z = zakresBloku.get(mecze[m].grupaId ?? '') ?? [Infinity, -1];
    zakresBloku.set(mecze[m].grupaId ?? '', [Math.min(z[0], t), Math.max(z[1], t)]);
  });
  const idealny = new Array<number>(druzyny.size).fill(1);
  mecze.forEach((m, i) => {
    const [od, doT] = o.sposob === 'grupami' ? zakresBloku.get(m.grupaId ?? '')! : [0, tur - 1];
    for (const d of [A[i], B[i]]) idealny[d] = Math.max(1, (doT - od + 1) / Math.max(1, ile[d]));
  });

  // Życzenia w numerach tur: pierwsza dozwolona i ostatnia dozwolona.
  const dzien = chwilaWPolsce(new Date(starty[0]).toISOString()).data;
  const odTury = new Array<number>(druzyny.size).fill(0);
  const doTury = new Array<number>(druzyny.size).fill(tur);
  for (const z of o.zyczenia ?? []) {
    const d = druzyny.get(z.druzynaId);
    if (d === undefined) continue;
    if (z.od) { const t = new Date(instantZCzasuPolskiego(dzien, z.od)).getTime(); const i = starty.findIndex((s) => s >= t); odTury[d] = i < 0 ? tur : i; }
    if (z.do) { const t = new Date(instantZCzasuPolskiego(dzien, z.do)).getTime(); doTury[d] = starty.filter((s) => s + o.czasMeczuMin * 60_000 <= t).length - 1; }
  }
  const derby = new Set((o.derby ?? []).map(([a, b]) => [druzyny.get(a), druzyny.get(b)].sort().join()));
  const czyDerby = mecze.map((_, i) => derby.has([A[i], B[i]].sort().join()));
  const otwarcie = otwarcieId ? mecze.findIndex((m) => m.id === otwarcieId) : -1;

  const ostatnia = new Int32Array(druzyny.size);
  const zagrane = new Int32Array(druzyny.size);
  const zwarcie = o.sposob === 'zwarcie';
  const koszt = (): number => {
    ostatnia.fill(-1);
    zagrane.fill(0);
    let suma = 0;
    for (let i = 0; i < uklad.length; i++) {
      const m = uklad[i];
      if (m < 0) continue;
      const t = (i / boisk) | 0;
      if (m === otwarcie) suma += 400 * t;
      if (czyDerby[m]) suma += 300 * (zagrane[A[m]] + zagrane[B[m]]);
      for (let s = 0; s < 2; s++) {
        const d = s === 0 ? A[m] : B[m];
        if (t < odTury[d]) suma += 2000 + 100 * (odTury[d] - t);
        if (t > doTury[d]) suma += 2000 + 100 * (t - doTury[d]);
        if (ostatnia[d] >= 0) {
          const odstep = t - ostatnia[d];
          if (odstep === 0) suma += 100_000;
          else {
            if (odstep === 1) suma += zwarcie ? 12 : 100;
            suma += zwarcie ? odstep * 2 : (odstep - idealny[d]) ** 2;
          }
        }
        ostatnia[d] = t;
        zagrane[d]++;
      }
    }
    return suma;
  };

  let biezacy = koszt();
  let najlepszy = biezacy;
  let kopia = uklad.slice();
  const krokow = Math.round(Math.min(60_000, Math.max(1500, 5_000_000 / (uklad.length + druzyny.size))));
  for (let i = 0; i < krokow; i++) {
    const x = (los() * uklad.length) | 0;
    const y = (los() * uklad.length) | 0;
    const mx = uklad[x];
    const my = uklad[y];
    if (mx === my || ((x / boisk) | 0) === ((y / boisk) | 0)) continue;
    // Puste pole tylko tam, gdzie nic nie trzyma kolejności bloków.
    if (mx < 0 || my < 0 ? o.sposob === 'grupami' || o.sposob === 'na_zmiane' : blok[mx] !== blok[my]) continue;
    uklad[x] = my;
    uklad[y] = mx;
    const nowy = koszt();
    const temperatura = 40 * (1 - i / krokow) ** 2 + 0.05;
    if (nowy <= biezacy || los() < Math.exp((biezacy - nowy) / temperatura)) {
      biezacy = nowy;
      // Kolejne warianty wędrują po układach RÓWNIE dobrych: bez tego „Ułóż
      // inaczej” przy małym turnieju oddawało w kółko układ początkowy.
      if (nowy < najlepszy || (nowy === najlepszy && (o.wariant ?? 0) > 0)) { najlepszy = nowy; kopia = uklad.slice(); }
    } else {
      uklad[x] = mx;
      uklad[y] = my;
    }
  }
  kopia.forEach((m, i) => { pola[i] = m < 0 ? null : mecze[m]; });
}

/** Życzenia, których ten układ nie spełnia. Mówimy wprost, zamiast udawać. */
export function niespelnioneZyczenia(
  mecze: readonly NowyMecz[], zyczenia: readonly ZyczenieDruzyny[], czasy: { czasMeczuMin: number; czasMeczuPucharMin?: number; przerwaMin: number },
): ZyczenieDruzyny[] {
  return zyczenia.filter((z) => mecze.some((m) => {
    if (!m.zaplanowanyAt || (m.druzynaAId !== z.druzynaId && m.druzynaBId !== z.druzynaId)) return false;
    const start = chwilaWPolsce(m.zaplanowanyAt).godzina;
    const koniec = chwilaWPolsce(koniecUkladu([m], czasy)!).godzina;
    return (!!z.od && start < z.od) || (!!z.do && koniec > z.do);
  }));
}

export interface PropozycjaCzasu { czasMeczuMin: number; czasMeczuPucharMin?: number; przerwaMin: number; koniecAt: string }

/**
 * „Muszę skończyć do”: najdłuższy mecz, który się zmieści, przy obecnej przerwie
 * i przy krótszych. Pusta lista = obecne czasy już się mieszczą albo nie zmieści
 * się nawet pięć minut gry (`mozliwe` rozróżnia te dwa przypadki).
 */
export function zmiescDo(mecze: readonly NowyMecz[], o: OpcjeUkladania, koniecDoAt: string): { mozliwe: boolean; miesciSie: boolean; propozycje: PropozycjaCzasu[] } {
  const granica = new Date(koniecDoAt).getTime();
  const licz = (czasMeczuMin: number, przerwaMin: number): PropozycjaCzasu => {
    const puchar = o.czasMeczuPucharMin ? Math.max(5, o.czasMeczuPucharMin - (o.czasMeczuMin - czasMeczuMin)) : undefined;
    const c = { czasMeczuMin, przerwaMin, czasMeczuPucharMin: puchar };
    return { ...c, koniecAt: koniecUkladu(ulozTerminarz(mecze, { ...o, ...c, szukaj: false }), c)! };
  };
  const miesci = (p: PropozycjaCzasu) => new Date(p.koniecAt).getTime() <= granica;
  if (miesci(licz(o.czasMeczuMin, o.przerwaMin))) return { mozliwe: true, miesciSie: true, propozycje: [] };
  const wynik: PropozycjaCzasu[] = [];
  for (let przerwa = o.przerwaMin; przerwa >= Math.min(1, o.przerwaMin); przerwa--) {
    for (let czas = o.czasMeczuMin; czas >= 5; czas--) {
      const p = licz(czas, przerwa);
      if (!miesci(p)) continue;
      // Krótsza przerwa tylko wtedy, gdy kupuje dłuższy mecz.
      if (!wynik.some((w) => w.czasMeczuMin >= czas)) wynik.push(p);
      break;
    }
  }
  return { mozliwe: wynik.length > 0, miesciSie: false, propozycje: wynik.slice(-3) };
}

/** Pary drużyn jednego klubu, po nazwie: „KEJBI Pawłowice 1” i „KEJBI 2”. */
const SKROTY_KLUBOW = new Set(['ks', 'gks', 'mks', 'uks', 'lks', 'rks', 'wks', 'tks', 'mrks', 'fc', 'sc', 'ap', 'sp', 'sms', 'klub', 'akademia', 'football', 'szkoła', 'team', 'drużyna']);
export function paryKlubowe(druzyny: readonly { id: string; nazwa: string; grupaId?: string }[]): [string, string][] {
  const rdzen = (nazwa: string) => nazwa.toLowerCase().trim().split(/\s+/);
  const bezNumeru = (nazwa: string) => {
    const s = rdzen(nazwa);
    while (s.length > 1 && /^(\d+|[ivx]+|[a-d])$/.test(s[s.length - 1])) s.pop();
    return s;
  };
  const wynik: [string, string][] = [];
  druzyny.forEach((a, i) => druzyny.slice(i + 1).forEach((b) => {
    if (a.grupaId !== b.grupaId) return;
    const [x, y] = [bezNumeru(a.nazwa), bezNumeru(b.nazwa)].sort((p, q) => p.length - q.length);
    if (x.every((s, j) => y[j] === s) && !(x.length === 1 && SKROTY_KLUBOW.has(x[0]))) wynik.push([a.id, b.id]);
  }));
  return wynik;
}
