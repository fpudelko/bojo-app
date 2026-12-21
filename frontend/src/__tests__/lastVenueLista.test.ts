// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { wczytajOstatnieBoiska, zapiszOstatnieBoisko, wczytajOstatnieBoisko } from '@/lib/lastVenue';

const b = (id: string) => ({ id, name: `B${id}`, lat: 52, lng: 16, address: 'x' });

describe('ostatnie boiska (lista do kroku „Gdzie gracie?”)', () => {
  beforeEach(() => localStorage.clear());

  it('najświeższe pierwsze, bez powtórzeń, najwyżej trzy', () => {
    ['1', '2', '3', '2', '4'].forEach((id) => zapiszOstatnieBoisko(b(id)));
    expect(wczytajOstatnieBoiska().map((x) => x.id)).toEqual(['4', '2', '3']);
    expect(wczytajOstatnieBoisko()?.id).toBe('4');
  });

  it('zapis sprzed listy (klucz v1) nadal daje jedno boisko', () => {
    localStorage.setItem('bojo_ostatnie_boisko_v1', JSON.stringify({ ...b('7'), ts: Date.now() }));
    expect(wczytajOstatnieBoiska().map((x) => x.id)).toEqual(['7']);
  });
});
