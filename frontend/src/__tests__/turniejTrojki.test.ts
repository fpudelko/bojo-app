import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { kolejnoscMeczow, policzWieczor, zmyslonySezon } from '@/lib/turniejTrojki';

describe('wieczór trzech drużyn', () => {
  it('w drugim meczu gra przegrany pierwszego', () => {
    expect(kolejnoscMeczow(3, [2, 1])).toEqual([[0, 1], [1, 2], [0, 2]]);
    expect(kolejnoscMeczow(3, [0, 1])).toEqual([[0, 1], [0, 2], [1, 2]]);
  });
  it('układa tabelę po punktach, potem po różnicy bramek', () => {
    const { tabela, remis } = policzWieczor(3, [[2, 1], [1, 1], [2, 0]]);
    expect(tabela.map((m) => [m.druzyna, m.punkty])).toEqual([[0, 6], [1, 1], [2, 1]]);
    expect(remis).toBe(false);
  });
  it('pełny remis trzech drużyn zgłasza karne', () => {
    expect(policzWieczor(3, [[1, 0], [1, 0], [0, 1]]).remis).toBe(true);
  });
  it('dwie drużyny grają jeden mecz', () => {
    expect(policzWieczor(2, [[0, 3], [9, 9], [9, 9]]).tabela.map((m) => m.druzyna)).toEqual([1, 0]);
  });
});

describe('zmyślony sezon', () => {
  const s = zmyslonySezon(Array.from({ length: 36 }, (_, i) => `D${i}`));
  const ile = (tekst: string) => s.filter((d) => d.kroki.some((k) => k.startsWith(tekst))).length;
  it('z 36 drużyn przechodzi 16, 8, 4, 2 i jedna', () => {
    expect(['Baraże', '1/8 finału', 'Ćwierćfinał', 'Półfinał', 'Finał', 'Mistrz'].map(ile)).toEqual([12, 16, 8, 4, 2, 1]);
  });
  it('trzecia drużyna kończy po jednym wieczorze', () => {
    expect(s[2]).toMatchObject({ wieczory: 1, kroki: ['Grupa A: 3. miejsce, koniec gry'] });
  });
});

it('strona jest za bramką admina', () => {
  expect(readFileSync(join(__dirname, '../app/admin/turniej/layout.tsx'), 'utf8')).toContain('<TylkoAdmin>{children}</TylkoAdmin>');
});
