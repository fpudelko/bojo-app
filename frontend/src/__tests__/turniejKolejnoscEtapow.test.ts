import { describe, expect, it } from 'vitest';
import { kolejnoscEtapow } from '@/lib/turniejTabela';
import type { TurniejMecz } from '@/types';

// Prośba z XIV Mikołajkowego Turnieju (2026-12-14): po rozegraniu grup
// grupa półfinałowa ma przeskoczyć na górę zakładki tabel.
const m = (status: TurniejMecz['status']) => ({ status });
const R = m('zakonczony');
const Z = m('zaplanowany');

describe('kolejnoscEtapow', () => {
  it('dopóki trwają grupy, kolejność jest naturalna', () => {
    expect(kolejnoscEtapow([
      { etap: 'grupy', mecze: [R, Z] },
      { etap: 'finalowe', mecze: [Z] },
      { etap: 'drabinka', mecze: [Z] },
    ])).toEqual(['grupy', 'finalowe', 'drabinka']);
  });

  it('po grupach na górę idzie grupa półfinałowa, rozegrane grupy na koniec', () => {
    expect(kolejnoscEtapow([
      { etap: 'grupy', mecze: [R, m('walkower')] },
      { etap: 'finalowe', mecze: [R, Z] },
      { etap: 'drabinka', mecze: [Z] },
    ])).toEqual(['finalowe', 'drabinka', 'grupy']);
  });

  it('po grupach w formacie z pucharem na górze jest drabinka', () => {
    expect(kolejnoscEtapow([
      { etap: 'grupy', mecze: [R] },
      { etap: 'finalowe', mecze: [] },
      { etap: 'drabinka', mecze: [Z, m('trwa')] },
    ])).toEqual(['drabinka', 'grupy', 'finalowe']);
  });

  it('po ostatnim gwizdku najwyżej stoi ostatni etap, potem od najświeższego', () => {
    expect(kolejnoscEtapow([
      { etap: 'grupy', mecze: [R] },
      { etap: 'finalowe', mecze: [R] },
      { etap: 'drabinka', mecze: [R] },
    ])).toEqual(['drabinka', 'finalowe', 'grupy']);
  });

  it('sam etap grup (liga) stoi w miejscu', () => {
    expect(kolejnoscEtapow([{ etap: 'grupy', mecze: [R] }])).toEqual(['grupy']);
  });
});
