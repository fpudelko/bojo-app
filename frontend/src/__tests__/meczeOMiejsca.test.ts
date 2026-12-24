import { describe, it, expect } from 'vitest';
import { drabinkaZGrup, meczeKazdyZKazdym, meczeOMiejscaZGrup, mozliweMiejsca, ulozHarmonogram } from '@/lib/turniejFormat';
import { etykietaFazyMeczu, znacznikFazy } from '@/lib/turniejEtykiety';
import { wymaganeKarne } from '@/lib/turniejWynik';
import { szacunekZParametrow } from '@/lib/turniejKreator';

const A = { id: 'A', nazwa: 'A' };
const B = { id: 'B', nazwa: 'B' };
const opcje = { startNumer: 21, kolejka: 6, awansuje: 2, najmniejszaGrupa: 5 };

describe('mecze o miejsca po dwóch grupach', () => {
  it('Tur Jaktorów: 5-5, 4-4, 3-3, półfinały, o 3. miejsce i finał, w sumie 338 minut', () => {
    const grupy = [A, B].flatMap((g, i) => meczeKazdyZKazdym(
      [1, 2, 3, 4, 5].map((n) => `${g.id}${n}`), { startNumer: 1 + i * 10, grupaId: g.id }));
    const miejsca = meczeOMiejscaZGrup([A, B], opcje);
    const drabinka = drabinkaZGrup([A, B], { startNumer: 24, startKolejka: 7, awansuje: 2, meczO3Miejsce: true });
    const t = ulozHarmonogram([...grupy, ...miejsca, ...drabinka], {
      arenyId: ['b1'], startAt: '2027-02-20T07:00:00.000Z', czasMeczuMin: 10, czasMeczuPucharMin: 12, przerwaMin: 2,
    });
    expect(t).toHaveLength(27);
    expect(t.map((m) => m.numer)).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
    expect(t.slice(20).map((m) => etykietaFazyMeczu(m))).toEqual([
      'Mecz o 9. miejsce', 'Mecz o 7. miejsce', 'Mecz o 5. miejsce', 'Półfinał', 'Półfinał',
      'Mecz o 3. miejsce', 'Finał',
    ]);
    // 20 × 12 min grup, potem co 14 min; ostatni gwizdek mieści się w bloku 6 h.
    const minuta = (i: number) => (Date.parse(t[i].zaplanowanyAt!) - Date.parse(t[0].zaplanowanyAt!)) / 60_000;
    expect([minuta(20), minuta(21), minuta(26)]).toEqual([240, 254, 324]);
  });
  it('nierówne grupy: ostatnia drużyna większej grupy nie ma pary', () => {
    expect(meczeOMiejscaZGrup([A, B], { ...opcje, najmniejszaGrupa: 4 }).map((m) => m.zrodloAMiejsce)).toEqual([4, 3]);
  });
  it('trzy grupy albo sami awansujący: nic', () => {
    expect(meczeOMiejscaZGrup([A, B, { id: 'C', nazwa: 'C' }], opcje)).toEqual([]);
    expect(meczeOMiejscaZGrup([A, B], { ...opcje, najmniejszaGrupa: 2 })).toEqual([]);
  });
  it('jeden awansujący: drugie drużyny grają o podium', () => {
    expect(meczeOMiejscaZGrup([A, B], { ...opcje, awansuje: 1, najmniejszaGrupa: 3 }).map((m) => m.faza)).toEqual(['o_miejsce', 'o_3_miejsce']);
  });
  it('remis wymaga karnych, znacznik jest krótki', () => {
    expect(wymaganeKarne('o_miejsce', 1, 1)).toBe(true);
    expect(znacznikFazy({ faza: 'o_miejsce', zrodloAMiejsce: 3 })).toBe('5. m.');
  });
  it('kreator dolicza te mecze do czasu', () => {
    const p = { format: 'grupy_puchar' as const, liczbaDruzyn: 10, liczbaGrup: 2, liczbaAren: 1, czasMeczuMin: 10, czasMeczuPucharMin: 12, przerwaMin: 2, meczO3Miejsce: true };
    expect(szacunekZParametrow({ ...p, meczeOMiejsca: true })).toMatchObject({ liczbaMeczow: 27, czasCalkowityMin: 338 });
    expect(szacunekZParametrow(p).liczbaMeczow).toBe(24);
  });
  it('tylko wybrane miejsca (230); brak listy to wszystkie', () => {
    const k = (miejsca?: number[] | null) => meczeOMiejscaZGrup([A, B], { ...opcje, miejsca }).map((m) => m.zrodloAMiejsce);
    expect(k([5])).toEqual([3]);
    expect(k([9, 5])).toEqual([5, 3]);
    expect(k(null)).toEqual([5, 4, 3]);
    expect(meczeOMiejscaZGrup([A, B], { ...opcje, miejsca: [5, 9] }).map((m) => m.numer)).toEqual([21, 22]);
  });
  it('o co da się grać, wynika z liczby drużyn i awansu', () => {
    expect(mozliweMiejsca(10, 2)).toEqual([5, 7, 9]);
    expect(mozliweMiejsca(9, 2)).toEqual([5, 7]);
    expect(mozliweMiejsca(8, 1)).toEqual([3, 5, 7]);
    expect(mozliweMiejsca(4, 2)).toEqual([]);
  });
});
