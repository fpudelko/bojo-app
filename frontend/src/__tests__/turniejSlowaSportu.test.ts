import { describe, expect, it } from 'vitest';
import { coTrafiDoProfilu, maBramkarza, opisPomocnikow, opisRoliProwadzacego, rodzajWyniku } from '@/lib/turniejEtykiety';
import { UKLADY_EKRANU, opisUkladu } from '@/lib/ekranTurnieju';

// Turniej siatkówki nie może mówić o golach, strzelcach ani bramkarzach
// (2026-12-05, plakat III Mikołajkowego Turnieju Siatkówki MIX).
describe('słowa zależne od sportu turnieju', () => {
  it('rodzaj wyniku', () => {
    expect(rodzajWyniku('siatkówka')).toBe('sety');
    expect(rodzajWyniku('siatkówka plażowa')).toBe('sety');
    expect(rodzajWyniku('koszykówka')).toBe('punkty');
    expect(rodzajWyniku('piłka nożna')).toBe('gole');
    expect(rodzajWyniku(undefined)).toBe('gole');
  });

  it('bramkarz tylko tam, gdzie jest bramka', () => {
    expect(maBramkarza('piłka nożna')).toBe(true);
    expect(maBramkarza('futsal')).toBe(true);
    expect(maBramkarza('siatkówka')).toBe(false);
    expect(maBramkarza('koszykówka')).toBe(false);
  });

  it('siatkówka: żadnych goli, kartek, strzelców w tekstach', () => {
    for (const sport of ['siatkówka', 'siatkówka plażowa']) {
      const teksty = [
        coTrafiDoProfilu(sport),
        opisRoliProwadzacego(sport),
        ...UKLADY_EKRANU.map((u) => opisUkladu(u, sport)),
      ].join(' ');
      expect(teksty).not.toMatch(/gol|kartk|strzel|bramk|zegar/i);
      expect(teksty).not.toContain('—');
    }
  });

  it('piłka bez zmian', () => {
    expect(coTrafiDoProfilu('piłka nożna')).toBe('Gole i kartki z tego turnieju trafią do Twojego profilu');
    expect(opisRoliProwadzacego('piłka nożna')).toContain('wpisują gole, kartki i wynik');
    expect(opisUkladu(UKLADY_EKRANU[0], 'piłka nożna')).toBe(UKLADY_EKRANU[0].opis);
  });
});

describe('opisPomocnikow', () => {
  const wyjasnienie = 'Mogą wpisywać wyniki albo zmieniać ustawienia.';
  it('zawsze mówi, co te osoby mogą', () => {
    expect(opisPomocnikow([])).toBe(`${wyjasnienie}\nNa razie nikogo nie ma.`);
  });
  it('podaje imiona z rolą', () => {
    expect(opisPomocnikow([
      { imie: 'Jan', mozeEdytowac: true, mozeProwadzic: true },
      { imie: 'Ola', mozeEdytowac: true, mozeProwadzic: true },
      { imie: undefined, mozeEdytowac: false, mozeProwadzic: true },
    ])).toBe(`${wyjasnienie}\nWspółorganizatorzy: Jan, Ola\nProwadzi mecze: Bez nazwy`);
  });
});
