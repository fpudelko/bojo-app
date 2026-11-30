import { describe, it, expect } from 'vitest';
import { czyKodGrupy, podpisGrupy, skrotGrupy, krotkaEtykietaFazy, etykietaFazyMeczu, znacznikFazy } from '@/lib/turniejEtykiety';
import type { TurniejGrupa } from '@/types';

// Turniej dzieci 5.12.2026: trzy tury jako trzy grupy („Tura 1”…). Kod
// dokładał „Grupa ” przed każdą nazwą („Grupa Tura 1”), a pełna nazwa na
// plakietce meczu wypychała z wiersza nazwy drużyn.
const grupa = (id: string, nazwa: string, finalowa = false) =>
  ({ id, nazwa, finalowa } as unknown as TurniejGrupa);
const grupy = new Map([['a', grupa('a', 'A')], ['t', grupa('t', 'Tura 1')], ['f', grupa('f', 'F', true)]]);

describe('podpis grupy: kod albo nazwa własna', () => {
  it('kod grupy (do 3 znaków, bez spacji) dostaje „Grupa”, nazwa własna stoi sama', () => {
    expect(czyKodGrupy('A')).toBe(true);
    expect(czyKodGrupy('B2')).toBe(true);
    expect(czyKodGrupy('Tura 1')).toBe(false);
    expect(podpisGrupy({ nazwa: 'A', finalowa: false })).toBe('Grupa A');
    expect(podpisGrupy({ nazwa: 'Tura 1', finalowa: false })).toBe('Tura 1');
    expect(podpisGrupy({ nazwa: 'F', finalowa: true })).toBe('Grupa F (finałowa)');
  });

  it('skrót na plakietkę: kod bez zmian, nazwa własna z pierwszych liter i liczb', () => {
    expect(skrotGrupy('A')).toBe('A');
    expect(skrotGrupy('Tura 1')).toBe('T1');
    expect(skrotGrupy('Tura 12')).toBe('T12');
    expect(skrotGrupy('Młodzicy starsi')).toBe('MS');
    expect(skrotGrupy('Żaki')).toBe('Ż');
  });

  it('karta, plakietka i wiersz nad godziną mówią to samo', () => {
    const mecz = (grupaId: string) => ({ faza: 'grupa' as const, grupaId });
    expect(etykietaFazyMeczu(mecz('a'), grupy)).toBe('Grupa A');
    expect(etykietaFazyMeczu(mecz('t'), grupy)).toBe('Tura 1');
    expect(etykietaFazyMeczu(mecz('f'), grupy)).toBe('Grupa finałowa F');
    expect(znacznikFazy(mecz('t'), grupy)).toBe('T1');
    expect(krotkaEtykietaFazy(mecz('a'), grupy)).toBe('Gr. A');
    expect(krotkaEtykietaFazy(mecz('t'), grupy)).toBe('T1');
  });
});
