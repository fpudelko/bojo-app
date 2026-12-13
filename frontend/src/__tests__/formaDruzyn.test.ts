import { describe, expect, it } from 'vitest';
import { formaDruzyn } from '@/lib/turniejTabela';

const m = (numer: number, a: string, b: string, zwyciezcaId: string | undefined, status = 'zakonczony', zakonczonyAt?: string) =>
  ({ numer, druzynaAId: a, druzynaBId: b, zwyciezcaId, status, zakonczonyAt } as never);

describe('formaDruzyn', () => {
  it('wygrana, remis i porażka z obu stron, od najstarszego', () => {
    const f = formaDruzyn([m(1, 'A', 'B', 'A'), m(2, 'A', 'C', undefined), m(3, 'B', 'A', 'B')]);
    expect(f.get('A')).toEqual(['W', 'R', 'P']);
    expect(f.get('B')).toEqual(['P', 'W']);
    expect(f.get('C')).toEqual(['R']);
  });
  it('pomija mecze nierozegrane, liczy walkower', () => {
    const f = formaDruzyn([m(1, 'A', 'B', undefined, 'zaplanowany'), m(2, 'A', 'B', 'B', 'walkower'), m(3, 'A', 'B', undefined, 'trwa')]);
    expect(f.get('A')).toEqual(['P']);
  });
  it('tylko ostatnie pięć, porządek po czasie zakończenia', () => {
    const lista = Array.from({ length: 7 }, (_, i) => m(10 - i, 'A', 'B', i % 2 ? 'A' : 'B', 'zakonczony', `2026-12-0${i + 1}T10:00:00Z`));
    expect(formaDruzyn(lista).get('A')).toEqual(['P', 'W', 'P', 'W', 'P']);
  });
});
