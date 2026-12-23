import { describe, expect, it } from 'vitest';
import { rozbijListe } from '@/lib/wklejonaLista';

const o = { istniejace: [] as string[], maxZnakow: 40 };

describe('wklejona lista', () => {
  it('jeden wpis na linię, bez numeracji i punktorów z czatu', () => {
    expect(rozbijListe('1. FC Kebab\n2) Orły \n- Wilki\n• Dzikie Koty,\n\n3.Lwy', o).nowe)
      .toEqual(['FC Kebab', 'Orły', 'Wilki', 'Dzikie Koty', 'Lwy']);
  });
  it('liczba w nazwie zostaje', () => {
    expect(rozbijListe('1 FC Katowice\n11 Muszkieterów\nSP 7\n1. FC Köln', o).nowe)
      .toEqual(['1 FC Katowice', '11 Muszkieterów', 'SP 7', 'FC Köln']);
  });
  it('pomija powtórzone, także te już dodane i z inną wielkością liter', () => {
    const w = rozbijListe('Orły\nORŁY\nWilki', { ...o, istniejace: ['wilki'] });
    expect(w.nowe).toEqual(['Orły']);
    expect(w.powtorzone).toEqual(['ORŁY', 'Wilki']);
  });
  it('nie ucina po cichu: za długie i ponad limit wracają osobno', () => {
    const w = rozbijListe(`${'x'.repeat(41)}\nA\nBB\nCC\nDD`, { ...o, wolnychMiejsc: 2 });
    expect(w).toMatchObject({ nowe: ['BB', 'CC'], zaKrotkie: ['A'], ponadLimit: ['DD'] });
    expect(w.zaDlugie).toHaveLength(1);
  });
});
