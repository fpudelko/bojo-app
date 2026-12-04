import { describe, expect, it } from 'vitest';
import { cofniecieTerminarza, opisMinut, przesuniecieTerminarza } from '@/lib/przesuniecieTerminarza';
import type { TurniejPrzerwa } from '@/types';

const m = (id: string, numer: number, godz: string, status: 'zaplanowany' | 'trwa' | 'zakonczony' = 'zaplanowany') =>
  ({ id, numer, status, zaplanowanyAt: `2026-12-05T${godz}:00.000Z` });
const p = (id: string, od: string, doo: string): TurniejPrzerwa =>
  ({ id, turniejId: 't', nazwa: 'Dekoracja', odAt: `2026-12-05T${od}:00.000Z`, doAt: `2026-12-05T${doo}:00.000Z` });

const mecze = [
  m('m1', 1, '08:00', 'zakonczony'),
  m('m2', 2, '08:00', 'trwa'),
  m('m3', 3, '08:15'),
  m('m4', 4, '08:15'),
  m('m5', 5, '08:30'),
];
const przerwy = [p('p1', '07:00', '07:30'), p('p2', '09:00', '09:30')];

describe('przesuniecieTerminarza', () => {
  it('przesuwa zaplanowane od wskazanego meczu po godzinie, razem z późniejszymi przerwami', () => {
    const w = przesuniecieTerminarza(mecze, przerwy, 'm4', 10);
    expect(w.mecze).toEqual([
      { id: 'm3', zaplanowanyAt: '2026-12-05T08:25:00.000Z' },
      { id: 'm4', zaplanowanyAt: '2026-12-05T08:25:00.000Z' },
      { id: 'm5', zaplanowanyAt: '2026-12-05T08:40:00.000Z' },
    ]);
    expect(w.przerwy.map((x) => [x.id, x.odAt, x.doAt])).toEqual([
      ['p2', '2026-12-05T09:10:00.000Z', '2026-12-05T09:40:00.000Z'],
    ]);
  });

  it('nie rusza meczów w toku ani rozegranych; przyśpieszenie to ujemne minuty', () => {
    const w = przesuniecieTerminarza(mecze, przerwy, 'm5', -5);
    expect(w.mecze).toEqual([{ id: 'm5', zaplanowanyAt: '2026-12-05T08:25:00.000Z' }]);
  });

  it('zero minut albo nieznany mecz nic nie robi', () => {
    expect(przesuniecieTerminarza(mecze, przerwy, 'm3', 0).mecze).toEqual([]);
    expect(przesuniecieTerminarza(mecze, przerwy, 'm2', 5).mecze).toEqual([]);
  });

  it('cofnięcie wraca o tyle samo i pomija mecz, który w międzyczasie się zaczął', () => {
    const po = mecze.map((x) => (x.id === 'm3' ? { ...x, status: 'trwa' as const } : x));
    const c = cofniecieTerminarza(
      { minuty: 10, odNumeru: 3, meczIds: ['m3', 'm4', 'm5'], przerwyIds: ['p2'], kiedy: '' },
      po, przerwy,
    );
    expect(c.minuty).toBe(-10);
    expect(c.mecze.map((x) => x.id)).toEqual(['m4', 'm5']);
    expect(c.mecze[0].zaplanowanyAt).toBe('2026-12-05T08:05:00.000Z');
    expect(c.przerwy[0].odAt).toBe('2026-12-05T08:50:00.000Z');
  });

  it('opis minut ze znakiem', () => {
    expect(opisMinut(10)).toBe('+10 min');
    expect(opisMinut(-5)).toBe('−5 min');
  });
});
