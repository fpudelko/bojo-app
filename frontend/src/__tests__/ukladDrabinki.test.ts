import { describe, expect, it } from 'vitest';
import { ulozDrabinke } from '@/lib/ukladDrabinki';
import { zbudujDrabinke } from '@/lib/turniejFormat';
import type { TurniejMecz } from '@/types';

const m = (numer: number, faza: string, reszta: Partial<TurniejMecz> = {}) =>
  ({ id: `m${numer}`, numer, faza, status: 'zaplanowany', ...reszta }) as TurniejMecz;
const zZwyciezcow = (a: number, b: number) => ({
  zrodloAMeczId: `m${a}`, zrodloATyp: 'zwyciezca', zrodloBMeczId: `m${b}`, zrodloBTyp: 'zwyciezca',
}) as Partial<TurniejMecz>;
const skrot = (u: ReturnType<typeof ulozDrabinke>) =>
  u.pola.map((p) => `M${p.mecz.numer}@${p.kolumna}:${p.wiersz}+${p.rozpietosc}`);

describe('ulozDrabinke', () => {
  it('dzieli na rundy po fazie, nie po numerze kolejki', () => {
    const u = ulozDrabinke([
      m(21, 'polfinal', { kolejka: 6 }),
      m(22, 'polfinal', { kolejka: 6 }),
      m(23, 'o_3_miejsce', { kolejka: 6, zrodloAMeczId: 'm21', zrodloATyp: 'przegrany', zrodloBMeczId: 'm22', zrodloBTyp: 'przegrany' }),
      m(24, 'final', { kolejka: 6, ...zZwyciezcow(21, 22) }),
    ]);
    expect(u.rundy).toEqual(['polfinal', 'final']);
    expect(skrot(u)).toEqual(['M21@0:0+1', 'M22@0:1+1', 'M24@1:0+2']);
    expect(u.pola[2]).toMatchObject({ liniaA: true, liniaB: true, liniaDalej: false });
    expect(u.oMiejsca.map((x) => x.numer)).toEqual([23]);
  });

  it('stawia mecz obok tych, z których wchodzą zwycięzcy, nie po numerze', () => {
    const u = ulozDrabinke([
      m(1, 'cwierc'), m(2, 'cwierc'), m(3, 'cwierc'), m(4, 'cwierc'),
      m(5, 'polfinal', zZwyciezcow(1, 3)), m(6, 'polfinal', zZwyciezcow(4, 2)),
      m(7, 'final', zZwyciezcow(5, 6)),
    ]);
    expect(u.pola.filter((p) => p.kolumna === 0).map((p) => p.mecz.numer)).toEqual([1, 3, 4, 2]);
    expect(u.liczbaWierszy).toBe(4);
  });

  it('bez powiązań rozstawia mecze, ale nie rysuje linii', () => {
    const u = ulozDrabinke([m(1, 'polfinal'), m(2, 'polfinal'), m(3, 'final')]);
    expect(skrot(u)).toEqual(['M1@0:0+1', 'M2@0:1+1', 'M3@1:0+2']);
    expect(u.pola.some((p) => p.liniaA || p.liniaB || p.liniaDalej)).toBe(false);
  });

  it('mecze o dalsze miejsca po grupach nie wchodzą do drzewka', () => {
    const u = ulozDrabinke([m(1, 'o_miejsce'), m(2, 'polfinal'), m(3, 'polfinal'), m(4, 'final', zZwyciezcow(2, 3))]);
    expect(u.rundy).toEqual(['polfinal', 'final']);
    expect(u.oMiejsca.map((x) => x.numer)).toEqual([1]);
  });

  it('drużyna z wolnym losem: linia tylko od meczu, który się odbywa', () => {
    const u = ulozDrabinke([
      m(1, 'cwierc'),
      m(2, 'polfinal', { druzynaAId: 'x', zrodloBMeczId: 'm1', zrodloBTyp: 'zwyciezca' }),
      m(3, 'polfinal'), m(4, 'final', zZwyciezcow(2, 3)),
    ]);
    expect(u.pola.find((p) => p.mecz.numer === 1)?.wiersz).toBe(1);
    expect(u.pola.find((p) => p.mecz.numer === 2)).toMatchObject({ liniaA: false, liniaB: true });
  });

  it('każdy mecz z generatora ma swoje miejsce i żadne dwa się nie nakładają', () => {
    for (const n of [2, 3, 5, 8, 12, 16]) {
      let i = 0;
      const mecze = zbudujDrabinke(Array.from({ length: n }, (_, k) => `d${k}`), {
        startNumer: 1, meczO3Miejsce: true, noweId: () => `id${i++}`,
      }) as unknown as TurniejMecz[];
      const u = ulozDrabinke(mecze);
      expect(u.pola.length + u.oMiejsca.length).toBe(mecze.length);
      const komorki = u.pola.flatMap((p) => Array.from({ length: p.rozpietosc }, (_, k) => `${p.kolumna}:${p.wiersz + k}`));
      expect(new Set(komorki).size).toBe(komorki.length);
    }
  });
});
