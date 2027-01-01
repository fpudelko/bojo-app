import { describe, expect, it } from 'vitest';
import { jestWAplikacji, kolejnosc, pasuje, wzorZPliku, znajdzTrase } from './trasy';

describe('trasy aplikacji', () => {
  it('czyta wzór z pliku strony', () => {
    expect(wzorZPliku('../../frontend/src/app/turnieje/[id]/mecz/[meczId]/page.tsx')).toEqual(['turnieje', '[id]', 'mecz', '[meczId]']);
  });
  it('dopasowuje parametry', () => {
    expect(pasuje(['boisko', '[id]'], '/boisko/orlik-a%C4%85')).toEqual({ id: 'orlik-aą' });
    expect(pasuje(['boisko', '[id]'], '/boisko')).toBeNull();
  });
  it('trasa stała wygrywa ze zmienną', () => {
    expect(kolejnosc(['wydarzenia', 'nowe'], ['wydarzenia', '[id]'])).toBe(-1);
    expect(znajdzTrase('/wydarzenia/nowe')?.trasa.wzor).toEqual(['wydarzenia', 'nowe']);
    expect(znajdzTrase('/wydarzenia/abc')?.params).toEqual({ id: 'abc' });
  });
  it.each(['/', '/moje-gry', '/mapa', '/grupy/1', '/rozmowy/mecz/1', '/ligi/abc', '/ligi', '/g/KOD', '/regulamin'])('%s jest w aplikacji', (s) => {
    expect(jestWAplikacji(s)).toBe(true);
  });
  it.each(['/admin/sms', '/boiska/pilka-nozna', '/pilka-nozna/poznan', '/turnieje/1/plakat', '/obiekt/1', '/tv'])('%s otwiera się w przeglądarce', (s) => {
    expect(jestWAplikacji(s)).toBe(false);
  });
});
