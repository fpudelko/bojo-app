import { describe, expect, it } from 'vitest';
import {
  INSTRUKCJA_KAPITAN, INSTRUKCJA_ZAWODNIK, adresInstrukcji, adresZnajdzDruzyne, trescInstrukcji,
} from '@/lib/instrukcjaTurnieju';

describe('instrukcja dla drużyn', () => {
  it('adresy kartki i „Znajdź swoją drużynę”', () => {
    expect(adresInstrukcji('cup-2027')).toBe('/turnieje/cup-2027/instrukcja');
    expect(adresZnajdzDruzyne('cup-2027')).toBe('/turnieje/cup-2027/jestem');
  });

  it('kroki mieszczą się na kartce: kapitan 4, zawodnik 3', () => {
    expect(INSTRUKCJA_KAPITAN.kroki).toHaveLength(4);
    expect(INSTRUKCJA_ZAWODNIK.kroki).toHaveLength(3);
  });

  it('turniej bez wyników nie obiecuje kibicom wyników', () => {
    expect(trescInstrukcji({ bezWynikow: true }).kibic).not.toMatch(/wynik/i);
    expect(trescInstrukcji({ bezWynikow: false }).kibic).toMatch(/wyniki/);
  });

  it('bez długiego myślnika w treści', () => {
    const wszystko = JSON.stringify([INSTRUKCJA_KAPITAN, INSTRUKCJA_ZAWODNIK, trescInstrukcji({ bezWynikow: false }), trescInstrukcji({ bezWynikow: true })]);
    expect(wszystko).not.toContain('—');
  });
});
