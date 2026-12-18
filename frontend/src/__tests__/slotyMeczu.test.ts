import { describe, expect, it } from 'vitest';
import { kolumnySlotow, MAKS_SLOTOW_W_RZEDZIE } from '@/lib/slotyMeczu';

describe('kolumnySlotow', () => {
  it('14 miejsc to dwa równe rzędy po 7', () => {
    expect(kolumnySlotow(14)).toBe(7);
  });
  it('mały mecz w jednym rzędzie', () => {
    expect(kolumnySlotow(6)).toBe(6);
    expect(kolumnySlotow(8)).toBe(8);
    expect(kolumnySlotow(10)).toBe(10);
  });
  it('nigdy więcej niż limit w rzędzie', () => {
    for (let n = 1; n <= 30; n++) expect(kolumnySlotow(n)).toBeLessThanOrEqual(MAKS_SLOTOW_W_RZEDZIE);
  });
  it('22 miejsca: trzy rzędy po 8, 8, 6 (nie 10, 10, 2)', () => {
    expect(kolumnySlotow(22)).toBe(8);
  });
  it('bzdury nie wywracają siatki', () => {
    expect(kolumnySlotow(0)).toBe(1);
    expect(kolumnySlotow(NaN)).toBe(1);
  });
});
