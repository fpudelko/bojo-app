import { describe, it, expect } from 'vitest';
import { dojazdTurnieju } from '@/lib/turniejEtykiety';

const cel = (url: string | null) => url && new URL(url).searchParams.get('destination');

describe('dojazdTurnieju', () => {
  it('sama nazwa hali i miasto wystarczą na link', () => {
    expect(cel(dojazdTurnieju({ miejsceNazwa: 'Hala sportowa w Bezledach', miasto: 'Bezledy' })))
      .toBe('Hala sportowa w Bezledach, Bezledy');
  });

  it('pinezka wygrywa z adresem, adres z nazwą', () => {
    const t = { miejsceNazwa: 'Hala', miasto: 'Luboń', miejsceAdres: 'Kołłątaja 1, Luboń' };
    expect(cel(dojazdTurnieju({ ...t, lat: 52.3, lng: 16.8 }))).toBe('52.3,16.8');
    expect(cel(dojazdTurnieju(t))).toBe('Kołłątaja 1, Luboń');
    expect(cel(dojazdTurnieju({ ...t, miejsceAdres: '  ' }))).toBe('Hala, Luboń');
  });

  it('samo miasto to nie cel podróży', () => {
    expect(dojazdTurnieju({ miasto: 'Bezledy' })).toBeNull();
  });
});
