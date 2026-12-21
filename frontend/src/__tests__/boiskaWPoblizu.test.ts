import { describe, it, expect } from 'vitest';
import { wybierzBoiskaWPoblizu, opisOdleglosci } from '@/lib/boiskaWPoblizu';
import type { Field } from '@/types';

const f = (id: string, lat: number, lng: number, sport: string[]): Field =>
  ({ id, name: `Boisko ${id}`, address: 'ul. Testowa 1, Poznań', lat, lng, sport } as unknown as Field);

const punkt = { lat: 52.4, lng: 16.9 };

describe('wybierzBoiskaWPoblizu (przegląd Lovable 21.12, P4)', () => {
  const pole = [
    f('daleko', 52.43, 16.9, ['pilka_nozna']),
    f('blisko', 52.401, 16.9, ['pilka_nozna']),
    f('kosz', 52.4005, 16.9, ['koszykowka']),
    f('poza', 52.6, 16.9, ['pilka_nozna']),
  ];

  it('najpierw obiekty z wybranym sportem, od najbliższego, bez tych poza promieniem', () => {
    expect(wybierzBoiskaWPoblizu(pole, punkt, 'pilka_nozna').map((b) => b.field.id)).toEqual(['blisko', 'daleko']);
  });

  it('bez obiektów z danym sportem bierze najbliższe w ogóle, zamiast pustej listy', () => {
    expect(wybierzBoiskaWPoblizu(pole, punkt, 'siatkowka')[0].field.id).toBe('kosz');
  });

  it('pomija boiska, które już stoją w „Ostatnio”', () => {
    expect(wybierzBoiskaWPoblizu(pole, punkt, 'pilka_nozna', ['blisko']).map((b) => b.field.id)).toEqual(['daleko']);
  });

  it('odległość po polsku', () => {
    expect(opisOdleglosci(0.34)).toBe('350 m');
    expect(opisOdleglosci(2.14)).toBe('2,1 km');
  });
});
