import { describe, it, expect } from 'vitest';
import {
  zamienMecze, wstawMecz, przeniesMecz, przesunPrzerwe, problemyUkladu, noweBlokady, odpoczynekDruzyn, zmianyUkladu, porownajMiejsca,
  type MeczUkladu,
} from '@/lib/ukladMeczow';

const CZASY = { czasMeczuMin: 11, przerwaMin: 1 };
const T0 = Date.parse('2027-02-21T12:15:00Z');
const at = (slot: number) => new Date(T0 + slot * 12 * 60_000).toISOString();
const mecz = (nr: number, a: string, b: string, slot: number, extra: Partial<MeczUkladu> = {}): MeczUkladu =>
  ({ id: `m${nr}`, numer: nr, faza: 'liga', druzynaAId: a, druzynaBId: b, arenaId: 'x', zaplanowanyAt: at(slot), ...extra });
const lista = (m: MeczUkladu[]) => [...m].sort(porownajMiejsca(['x', 'y'])).map((x) => x.id).join(' ');
const jedno = [mecz(1, 'a', 'b', 0), mecz(2, 'c', 'd', 1), mecz(3, 'e', 'f', 2), mecz(4, 'g', 'h', 3)];
const dwa = [
  mecz(1, 'a', 'b', 0), mecz(2, 'c', 'd', 0, { arenaId: 'y' }),
  mecz(3, 'e', 'f', 1), mecz(4, 'g', 'h', 1, { arenaId: 'y' }),
  mecz(5, 'a', 'c', 2), mecz(6, 'b', 'd', 2, { arenaId: 'y' }),
];
const miejsca = (m: MeczUkladu[]) => m.map((x) => `${x.arenaId}${x.zaplanowanyAt}`).sort();

describe('upuszczenie na mecz: zamiana', () => {
  it('zamienia dwa mecze, reszta stoi, numery idą po godzinie', () => {
    const po = zamienMecze(jedno, 'm1', 'm4');
    expect(lista(po)).toBe('m4 m2 m3 m1');
    expect(po.find((m) => m.id === 'm4')).toMatchObject({ numer: 1, zaplanowanyAt: at(0) });
    expect(po.find((m) => m.id === 'm2')).toEqual(jedno[1]);
  });
  it('nie rusza meczu rozegranego', () => {
    const z = [{ ...jedno[0], status: 'zakonczony' }, ...jedno.slice(1)];
    expect(zamienMecze(z, 'm1', 'm4')).toEqual(z);
    expect(wstawMecz(z, 'm1', 'm4', 'po')).toEqual(z);
  });
});

describe('upuszczenie między meczami: wstawienie', () => {
  it.each([
    ['m1', 'm3', 'po', 'm2 m3 m1 m4'],
    ['m1', 'm3', 'przed', 'm2 m1 m3 m4'],
    ['m4', 'm1', 'przed', 'm4 m1 m2 m3'],
    ['m2', 'm1', 'po', 'm1 m2 m3 m4'],
  ] as const)('%s %s %s', (id, cel, strona, wynik) => {
    const po = wstawMecz(jedno, id, cel, strona);
    expect(lista(po)).toBe(wynik);
    expect(miejsca(po)).toEqual(miejsca(jedno));
  });
  it('siatka: na tym samym boisku drugie boisko stoi', () => {
    const po = wstawMecz(dwa, 'm1', 'm5', 'po', { areny: ['x', 'y'], kolumny: true });
    expect(lista(po)).toBe('m3 m2 m5 m4 m1 m6');
  });
  it('siatka: na inne boisko w dół i w górę trafia dokładnie tam, gdzie upuszczono', () => {
    const wDol = wstawMecz(dwa, 'm1', 'm4', 'po', { areny: ['x', 'y'], kolumny: true });
    expect(wDol.find((m) => m.id === 'm1')).toMatchObject({ arenaId: 'y', zaplanowanyAt: at(1) });
    expect(miejsca(wDol)).toEqual(miejsca(dwa));
    const wGore = wstawMecz(dwa, 'm5', 'm2', 'przed', { areny: ['x', 'y'], kolumny: true });
    expect(wGore.find((m) => m.id === 'm5')).toMatchObject({ arenaId: 'y', zaplanowanyAt: at(0) });
    expect(wGore.find((m) => m.id === 'm3')).toEqual(dwa[2]);
    expect(miejsca(wGore)).toEqual(miejsca(dwa));
  });
  it('puste miejsce przyjmuje mecz', () => {
    expect(przeniesMecz(jedno, 'm1', { arenaId: 'y', zaplanowanyAt: at(3) }).find((m) => m.id === 'm1'))
      .toMatchObject({ arenaId: 'y', zaplanowanyAt: at(3) });
  });
});

describe('przerwa', () => {
  // m1, m2, przerwa 24-39, m3 od 39, m4 od 51.
  const p = { id: 'p', turniejId: 't', nazwa: 'Konkurs', odAt: at(2), doAt: new Date(Date.parse(at(2)) + 15 * 60_000).toISOString() };
  const plus = (slot: number, min: number) => new Date(Date.parse(at(slot)) + min * 60_000).toISOString();
  const z = [jedno[0], jedno[1], { ...jedno[2], zaplanowanyAt: plus(2, 15) }, { ...jedno[3], zaplanowanyAt: plus(3, 15) }];
  it('w dół: mecze wchodzą na jej miejsce', () => {
    const w = przesunPrzerwe(z, [p], 'p', 'm4', 'przed', CZASY)!;
    expect(w.mecze[2].zaplanowanyAt).toBe(at(2));
    expect(w.przerwy[0]).toMatchObject({ odAt: at(3), doAt: plus(3, 15) });
    expect(w.mecze[3]).toEqual(z[3]);
  });
  it('w górę i na koniec', () => {
    const w = przesunPrzerwe(z, [p], 'p', 'm2', 'przed', CZASY)!;
    expect(w.przerwy[0].odAt).toBe(at(1));
    expect(w.mecze[1].zaplanowanyAt).toBe(plus(1, 15));
    expect(przesunPrzerwe(z, [p], 'p', 'm4', 'po', CZASY)!.przerwy[0].odAt).toBe(at(4));
  });
  it('nie przechodzi przez mecz, który już się zaczął', () => {
    expect(przesunPrzerwe([z[0], { ...z[1], status: 'trwa' }, z[2], z[3]], [p], 'p', 'm2', 'przed', CZASY)).toBeNull();
  });
});

describe('problemy układu', () => {
  const p = (m: MeczUkladu[]) => problemyUkladu(m, CZASY, (id) => id.toUpperCase());
  it('dwa mecze pod rząd to uwaga, naraz to blokada', () => {
    expect(p([mecz(1, 'a', 'b', 0), mecz(2, 'a', 'c', 1)])).toMatchObject([{ typ: 'uwaga', tekst: 'A gra dwa mecze pod rząd' }]);
    expect(p([mecz(1, 'a', 'b', 0), mecz(2, 'a', 'c', 2)])).toEqual([]);
    expect(p([mecz(1, 'a', 'b', 0), mecz(2, 'a', 'c', 0, { arenaId: 'y' })])[0].typ).toBe('blokada');
  });
  it('finał przed półfinałem i półfinał przed końcem grupy to blokada', () => {
    expect(p([mecz(1, 'a', 'b', 1, { faza: 'polfinal' }), { ...mecz(2, '', '', 0), faza: 'final', druzynaAId: undefined, druzynaBId: undefined, zrodloAMeczId: 'm1' }])[0].typ).toBe('blokada');
    const po = p([mecz(1, 'a', 'b', 1, { faza: 'grupa', grupaId: 'g' }), { ...mecz(2, '', '', 0), faza: 'final', druzynaAId: undefined, druzynaBId: undefined, zrodloAGrupaId: 'g' }]);
    expect(po[0].typ).toBe('blokada');
    expect(noweBlokady(po, po)).toEqual([]);
    expect(noweBlokady([], po)).toHaveLength(1);
  });
});

it('odpoczynek i zmiany do zapisu', () => {
  const o = odpoczynekDruzyn([mecz(1, 'a', 'b', 0), mecz(2, 'a', 'c', 2), mecz(3, 'a', 'b', 3)], CZASY);
  expect(o.find((x) => x.druzynaId === 'a')).toMatchObject({ mecze: 3, najkrotsza: 1, najdluzsza: 13 });
  expect(zmianyUkladu(jedno, zamienMecze(jedno, 'm1', 'm2')).map((z) => z.id)).toEqual(['m1', 'm2']);
});
