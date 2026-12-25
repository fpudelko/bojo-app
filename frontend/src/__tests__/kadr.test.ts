import { describe, it, expect } from 'vitest';
import { adresKadru, adresOryginalu, proporcjaZAdresu, proporcjaZdjecia, prostokatKadru, wGranicach } from '@/lib/kadr';

const PLAKAT = { w: 1000, h: 1500 };

describe('kadr okładki', () => {
  it('„całe zdjęcie” bez przybliżenia obejmuje całe zdjęcie', () => {
    expect(prostokatKadru(PLAKAT, proporcjaZdjecia(PLAKAT), { zoom: 1, cx: 500, cy: 750 }))
      .toEqual({ x: 0, y: 0, w: 1000, h: 1500 });
  });

  it('pasek z plakatu trzyma proporcję i wybrane miejsce', () => {
    expect(prostokatKadru(PLAKAT, 2.5, { zoom: 1, cx: 500, cy: 300 })).toEqual({ x: 0, y: 100, w: 1000, h: 400 });
  });

  it('kadr nie wychodzi poza zdjęcie, a stan nie zbiera nadmiaru', () => {
    expect(prostokatKadru(PLAKAT, 1, { zoom: 2, cx: -900, cy: 9999 })).toEqual({ x: 0, y: 1000, w: 500, h: 500 });
    expect(wGranicach(PLAKAT, 1, { zoom: 0.2, cx: -900, cy: 9999 })).toEqual({ zoom: 1, cx: 500, cy: 1000 });
  });

  it('skrajna proporcja zdjęcia jest przycinana', () => {
    expect(proporcjaZdjecia({ w: 100, h: 1000 })).toBe(0.4);
  });
});

describe('adres okładki', () => {
  it('niesie proporcję i prowadzi do oryginału', () => {
    const url = adresKadru('https://x.pl/covers/turnieje/1/cover', 2 / 3, 7);
    expect(proporcjaZAdresu(url)).toBe(0.667);
    expect(adresOryginalu(url)).toBe('https://x.pl/covers/turnieje/1/cover-oryginal?t=7&kadr=0.667');
  });

  it('okładka sprzed kadrowania jest swoim oryginałem', () => {
    for (const url of ['https://x.pl/covers/a/cover?t=1', '/materialy/turnieje/a.jpg']) {
      expect(proporcjaZAdresu(url)).toBeNull();
      expect(adresOryginalu(url)).toBe(url);
    }
  });
});
