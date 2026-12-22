import { describe, it, expect } from 'vitest';
import { adresSzukajZListy } from '@/lib/filtryListy';

describe('adresSzukajZListy (/wydarzenia → „Szukaj”, przegląd Lovable 21.12)', () => {
  it('bez parametrów: sama lista meczów', () => {
    expect(adresSzukajZListy({})).toBe('/mapa?gry=1');
  });

  it('przenosi sporty i zamiar alertu, gubi filtry, których mapa nie zna', () => {
    const adres = new URL(adresSzukajZListy({ sport: ['piłka nożna', 'koszykówka'], alert: '1', kiedy: 'dzisiaj', km: '10' }), 'https://bojo.pl');
    expect(adres.pathname).toBe('/mapa');
    expect(adres.searchParams.getAll('sport')).toEqual(['piłka nożna', 'koszykówka']);
    expect(adres.searchParams.get('alert')).toBe('1');
    expect(adres.searchParams.has('kiedy')).toBe(false);
    expect(adres.searchParams.has('km')).toBe(false);
  });
});
