import { describe, expect, it, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import WierszMeczu from '@/components/turnieje/WierszMeczu';
import KartaMeczu from '@/components/turnieje/KartaMeczu';
import { opisSetow, podpisPunktow, punktyTabeliZaMecz } from '@/lib/turniejWynik';
import { obliczTabele } from '@/lib/turniejTabela';
import type { TurniejMecz } from '@/types';

// Lipnica 19.12: small points under the result, table points next to teams.
describe('opisSetow', () => {
  it('lists finished sets', () => {
    expect(opisSetow([{ a: 15, b: 12 }, { a: 13, b: 15 }])).toBe('15:12, 13:15');
  });
  it('puts the set in progress in brackets', () => {
    expect(opisSetow([{ a: 15, b: 12 }, { a: 8, b: 5, trwa: true }])).toBe('15:12, (8:5)');
  });
  it('skips an untouched set in progress and returns null without sets', () => {
    expect(opisSetow([{ a: 0, b: 0, trwa: true }])).toBeNull();
    expect(opisSetow(undefined)).toBeNull();
    expect(opisSetow([])).toBeNull();
  });
});

describe('punktyTabeliZaMecz', () => {
  const opcje = { punktyZaWygrana: 3, punktyZaRemis: 1 };
  const mecz = (m: Partial<TurniejMecz>) => ({
    faza: 'liga' as const, status: 'zakonczony' as const, druzynaAId: 'A', druzynaBId: 'B', zwyciezcaId: undefined, ...m,
  });

  it('3/0 for a win, 1/1 for a draw', () => {
    expect(punktyTabeliZaMecz(mecz({ zwyciezcaId: 'A' }), opcje)).toEqual({ a: 3, b: 0 });
    expect(punktyTabeliZaMecz(mecz({ zwyciezcaId: 'B' }), opcje)).toEqual({ a: 0, b: 3 });
    expect(punktyTabeliZaMecz(mecz({}), opcje)).toEqual({ a: 1, b: 1 });
  });

  it('nothing for a match outside the table or not finished', () => {
    expect(punktyTabeliZaMecz(mecz({ faza: 'final' }), opcje)).toBeNull();
    expect(punktyTabeliZaMecz(mecz({ status: 'trwa' }), opcje)).toBeNull();
    expect(punktyTabeliZaMecz(mecz({ druzynaBId: undefined }), opcje)).toBeNull();
  });

  it('agrees with obliczTabele()', () => {
    for (const zwyciezcaId of ['A', 'B', undefined]) {
      const m = mecz({ zwyciezcaId, status: 'walkower', wynikA: 0, wynikB: 0 } as Partial<TurniejMecz>);
      const tabela = obliczTabele([{ ...m, wynikA: 0, wynikB: 0 }], [{ id: 'A', nazwa: 'A' }, { id: 'B', nazwa: 'B' }], opcje);
      const p = punktyTabeliZaMecz(m, opcje)!;
      expect(tabela.find((w) => w.druzynaId === 'A')!.punkty).toBe(p.a);
      expect(tabela.find((w) => w.druzynaId === 'B')!.punkty).toBe(p.b);
    }
  });

  it('label', () => {
    expect(podpisPunktow(0)).toBe('0 pkt');
    expect(podpisPunktow(3)).toBe('3 pkt');
  });
});

describe('listy meczów: punkty przy drużynach, sety tylko na stronie meczu', () => {
  afterEach(cleanup);
  const m = {
    id: 'm1', turniejId: 't1', numer: 3, faza: 'liga', status: 'zakonczony',
    wynikA: 1, wynikB: 1, wynikRecznie: false, druzynaAId: 'd1', druzynaBId: 'd2',
    sety: [{ a: 15, b: 12 }, { a: 13, b: 15 }],
    zaplanowanyAt: '2026-12-19T07:45:00Z', createdAt: '2026-12-01T08:00:00Z', updatedAt: '2026-12-01T08:00:00Z',
  } as TurniejMecz;
  const wspolne = {
    druzynyPoId: new Map([['d1', 'Srebrne Mikołaje'], ['d2', 'Holni']]),
    meczePoId: new Map(), arenyPoId: new Map(),
  };
  const punktacja = { punktyZaWygrana: 3, punktyZaRemis: 1 };

  it('WierszMeczu: remis 1:1 daje po 1 pkt, setów na liście nie ma', () => {
    render(<WierszMeczu mecz={m} href="/x" pokazBoisko={false} punktacja={punktacja} {...wspolne} />);
    expect(screen.queryByText('15:12, 13:15')).toBeNull();
    expect(screen.getAllByText('1 pkt')).toHaveLength(2);
  });

  it('KartaMeczu: wygrana 2:0 daje 3 i 0 pkt', () => {
    render(<KartaMeczu mecz={{ ...m, wynikA: 2, wynikB: 0, zwyciezcaId: 'd1', sety: [{ a: 15, b: 9 }, { a: 15, b: 13 }] }} punktacja={punktacja} {...wspolne} />);
    expect(screen.queryByText('15:9, 15:13')).toBeNull();
    expect(screen.getByText('3 pkt')).toBeTruthy();
    expect(screen.getByText('0 pkt')).toBeTruthy();
  });

  it('turniej bez wyników: ani setów, ani punktów', () => {
    render(<WierszMeczu mecz={m} href="/x" pokazBoisko={false} punktacja={punktacja} bezWyniku {...wspolne} />);
    expect(screen.queryByText('15:12, 13:15')).toBeNull();
    expect(screen.queryByText('1 pkt')).toBeNull();
  });
});
