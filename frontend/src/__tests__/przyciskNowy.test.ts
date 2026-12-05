import { describe, it, expect } from 'vitest';
import { celPrzyciskuNowy } from '@/components/layout/PrzyciskNowy';

describe('celPrzyciskuNowy — co tworzy pływający „+” na danej zakładce', () => {
  it('mecze i lista meczów: nowy mecz', () => {
    expect(celPrzyciskuNowy('/moje-gry')).toEqual({ etykieta: 'Nowy mecz', href: '/wydarzenia/nowe' });
    expect(celPrzyciskuNowy('/wydarzenia')).toEqual({ etykieta: 'Nowy mecz', href: '/wydarzenia/nowe' });
  });

  it('turnieje i ekipy tworzą swoje', () => {
    expect(celPrzyciskuNowy('/turnieje')?.href).toBe('/turnieje/nowe');
    expect(celPrzyciskuNowy('/grupy')?.href).toBe('/grupy/nowe');
  });

  it('strona ekipy tworzy mecz od razu przypięty do ekipy', () => {
    expect(celPrzyciskuNowy('/grupy/abc')).toEqual({ etykieta: 'Nowy mecz', href: '/wydarzenia/nowe?group=abc' });
    expect(celPrzyciskuNowy('/grupy/nowe')).toBeNull();
  });

  it('nie ma go na mapie, w rozmowach ani na ekranach szczegółów', () => {
    for (const p of ['/mapa', '/rozmowy', '/wydarzenia/123', '/turnieje/xyz', '/wydarzenia/nowe', '/profil']) {
      expect(celPrzyciskuNowy(p)).toBeNull();
    }
  });
});
