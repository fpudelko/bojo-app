import { describe, it, expect } from 'vitest';
import { zdanieORozegranychMeczach, opisObiektu, zdaniePotwierdzen, metaOpisObiektu } from '@/content/opisObiektu';
import type { PotwierdzeniaZliczone } from '@/lib/potwierdzeniaObiektu';

// F3 SEO/GEO (roadmapa poz. 21): ślad rozegranych meczów na stronie obiektu.
// Odmiana przez liczbę ma trzy niezależne miejsca (czasownik, liczebnik,
// przymiotnik) — łatwo o rozjazd, stąd test na kilku reprezentatywnych liczbach,
// w tym pułapkę 12-14 (patrz lib/plural.ts).

describe('zdanieORozegranychMeczach', () => {
  it('zwraca null przy zerze — brak danych nie jest faktem do pokazania', () => {
    expect(zdanieORozegranychMeczach(0)).toBeNull();
  });

  it('liczba pojedyncza dla jednego meczu', () => {
    expect(zdanieORozegranychMeczach(1)).toBe(
      'Na tym obiekcie odbył się już 1 mecz zorganizowany przez Bojo.',
    );
  });

  it('forma "few" dla 2-4', () => {
    expect(zdanieORozegranychMeczach(3)).toBe(
      'Na tym obiekcie odbyły się już 3 mecze zorganizowane przez Bojo.',
    );
  });

  it('forma "many" dla 5+', () => {
    expect(zdanieORozegranychMeczach(5)).toBe(
      'Na tym obiekcie odbyło się już 5 meczów zorganizowanych przez Bojo.',
    );
  });

  it('wyjątek 12-14 bierze formę "many" mimo końcówki 2-4', () => {
    expect(zdanieORozegranychMeczach(13)).toBe(
      'Na tym obiekcie odbyło się już 13 meczów zorganizowanych przez Bojo.',
    );
  });

  it('22 wraca do formy "few" (końcówka 2, poza wyjątkiem 12-14)', () => {
    expect(zdanieORozegranychMeczach(22)).toBe(
      'Na tym obiekcie odbyły się już 22 mecze zorganizowane przez Bojo.',
    );
  });

  // Fosa F4 (docs/seo-geo-strategia.md, rozdział 8): sama liczba nie mówi,
  // czy na obiekcie GRA SIĘ dziś, czy grało się rok temu. `ostatniaData`
  // dokłada świeżość — opcjonalnie, więc wszystkie testy wyżej (bez tego
  // argumentu) muszą dalej przechodzić bez zmian.
  it('bez ostatniej daty — dokładnie to samo zdanie co dotąd', () => {
    expect(zdanieORozegranychMeczach(5)).toBe(
      'Na tym obiekcie odbyło się już 5 meczów zorganizowanych przez Bojo.',
    );
  });

  it('z ostatnią datą dokłada świeżość po polsku', () => {
    expect(zdanieORozegranychMeczach(1, '2026-08-12')).toBe(
      'Na tym obiekcie odbył się już 1 mecz zorganizowany przez Bojo, ostatni 12 sierpnia 2026.',
    );
  });

  it('null jako ostatnia data zachowuje się jak brak argumentu', () => {
    expect(zdanieORozegranychMeczach(3, null)).toBe(
      'Na tym obiekcie odbyły się już 3 mecze zorganizowane przez Bojo.',
    );
  });
});

// „Grać w X" wymaga biernika, a `field.sport` niesie mianownik prosto z importu
// OSM. Test na wprost, nie tylko przez `tresciStron.test.ts` (który sprawdza
// wyłącznie brak zakazanych fraz, nie poprawność odmiany) — regresja tutaj
// wygląda jak literówka na 32 tysiącach stron naraz, nie jak awaria.
describe('opisObiektu — biernik dla „do gry w X"', () => {
  it('piłka nożna → piłkę nożną', () => {
    expect(opisObiektu({
      name: 'Orlik', sport: ['piłka nożna'], city: 'Poznań', surface: 'artificial', isIndoor: false, lit: true,
    })).toContain('do gry w piłkę nożną');
  });

  it('kilka sportów naraz, każdy w bierniku', () => {
    expect(opisObiektu({
      name: 'Hala', sport: ['koszykówka', 'siatkówka'], city: undefined, surface: '', isIndoor: true, lit: undefined,
    })).toContain('do gry w koszykówkę, siatkówkę.');
  });

  it('„wielofunkcyjne" (import OSM sport=multi) dostaje opisowe zastępstwo, nie fałszywą odmianę', () => {
    expect(opisObiektu({
      name: 'Orlik przy SP 4', sport: ['wielofunkcyjne'], city: 'Łódź', surface: 'concrete', isIndoor: false, lit: false,
    })).toContain('do gry w różne sporty');
  });

  it('sport spoza mapy (nierozpoznany) zostaje w mianowniku zamiast wywalić się', () => {
    expect(opisObiektu({
      name: 'Kort', sport: ['kort do squasha'], city: undefined, surface: '', isIndoor: true, lit: undefined,
    })).toContain('do gry w kort do squasha.');
  });
});

describe('opisObiektu — miejscowość i cechy (przegląd 2026-12-18)', () => {
  it('miejscowość w nawiasie, bez „w miejscowości” (import OSM wpisuje tam dzielnice)', () => {
    const o = opisObiektu({
      name: '„Orlik” w dzielnicy Wilanów', sport: ['piłka nożna'], city: 'Ursynów', surface: '', isIndoor: false, lit: undefined,
    });
    expect(o.startsWith('„Orlik” w dzielnicy Wilanów (Ursynów) to obiekt na wolnym powietrzu do gry w piłkę nożną.')).toBe(true);
    expect(o).not.toContain('w miejscowości');
    expect(o).not.toContain(': na wolnym');
  });

  it('nie powtarza miejscowości, którą nazwa już zawiera', () => {
    const o = opisObiektu({ name: 'Orlik Poznań', sport: ['piłka nożna'], city: 'Poznań', surface: '', isIndoor: false, lit: undefined });
    expect(o).not.toContain('(Poznań)');
  });

  it('kryty, z nawierzchnią i oświetleniem', () => {
    const o = opisObiektu({ name: 'Hala', sport: ['koszykówka'], city: 'Łódź', surface: 'artificial', isIndoor: true, lit: true });
    expect(o).toMatch(/^Hala \(Łódź\) to kryty obiekt do gry w koszykówkę, nawierzchnia: [^,]+, z oświetleniem\./);
  });
});

describe('zdaniePotwierdzen', () => {
  it('null, gdy nikt nie głosował', () => {
    expect(zdaniePotwierdzen([])).toBeNull();
  });

  it('null, gdy głosy nie osiągają kworum (próg współdzielony z venueAmenityFeatures)', () => {
    const zliczone: PotwierdzeniaZliczone[] = [{ fakt: 'oswietlenie', wartosc: 'tak', liczba: 1 }];
    expect(zdaniePotwierdzen(zliczone)).toBeNull();
  });

  it('samo oświetlenie po osiągnięciu kworum', () => {
    const zliczone: PotwierdzeniaZliczone[] = [{ fakt: 'oswietlenie', wartosc: 'tak', liczba: 2 }];
    expect(zdaniePotwierdzen(zliczone)).toBe('Gracze potwierdzili na Bojo: jest oświetlenie.');
  });

  it('brak oświetlenia — inne zdanie niż jego obecność', () => {
    const zliczone: PotwierdzeniaZliczone[] = [{ fakt: 'oswietlenie', wartosc: 'nie', liczba: 2 }];
    expect(zdaniePotwierdzen(zliczone)).toBe('Gracze potwierdzili na Bojo: nie ma oświetlenia.');
  });

  it('oświetlenie i nawierzchnia razem, jedno zdanie', () => {
    const zliczone: PotwierdzeniaZliczone[] = [
      { fakt: 'oswietlenie', wartosc: 'tak', liczba: 4 },
      { fakt: 'nawierzchnia', wartosc: 'artificial', liczba: 3 },
    ];
    expect(zdaniePotwierdzen(zliczone)).toBe(
      'Gracze potwierdzili na Bojo: jest oświetlenie, nawierzchnia to sztuczna trawa.',
    );
  });
});

// `<meta name="description">` strony obiektu — zdanie widoczne w wyniku wyszukiwania.
//
// Powód istnienia tych asercji jest liczbowy, nie estetyczny. Eksport Search Console
// z 2026-09-16 (7 dni do 14.09): strony obiektów zebrały 5 844 wyświetlenia przy
// dobrych pozycjach — dziesiątki zapytań w pierwszej piątce — i mimo to 58 zapytań
// stojących w TOP5 nie dostało ANI JEDNEGO kliknięcia (20% wszystkich wyświetleń).
// Poprzedni opis powtarzał nazwę i adres z tytułu, a potem obiecywał „nadchodzące
// mecze", których na 99,9% obiektów nie ma (ryzyko R2 z rozdz. 9 strategii).
describe('metaOpisObiektu — opis pod wynik wyszukiwania', () => {
  const BOISKO = {
    name: 'Boisko w Robakowie',
    sport: ['piłka nożna'],
    city: 'Robakowo',
    address: 'ul. Polna 4, 62-023 Robakowo',
    surface: 'artificial',
    isIndoor: false,
    lit: true,
  };

  it('niesie fakty rozstrzygające o wyborze boiska', () => {
    const opis = metaOpisObiektu(BOISKO);
    expect(opis).toContain('Sztuczna trawa');
    expect(opis).toContain('oświetlenie');
    expect(opis).toContain('obiekt otwarty');
  });

  it('NIE obiecuje nadchodzących meczów — na 99,9% obiektów żadnego nie ma', () => {
    const opis = metaOpisObiektu(BOISKO);
    expect(opis).not.toMatch(/nadchodząc/i);
    expect(opis).not.toMatch(/zbierz skład/i);
  });

  it('nie powtarza nazwy ani sportu — tytuł wyniku niesie je tuż nad opisem', () => {
    const opis = metaOpisObiektu(BOISKO);
    expect(opis).not.toContain('Boisko w Robakowie');
    expect(opis).not.toMatch(/piłka nożna/i);
  });

  it('nie odmienia miejscowości, bo miejscownika nie da się wyprowadzić regułą', () => {
    // „w Robakowo"/„w Bieruń" to błąd, którego nie naprawi żadna reguła przy
    // dziesiątkach tysięcy nazw z katalogu — stąd opis w ogóle nie używa tej formy.
    expect(metaOpisObiektu(BOISKO)).not.toMatch(/\bw Robakowo\b/);
  });

  it('mieści się w długości, której wyszukiwarka nie ucina', () => {
    expect(metaOpisObiektu(BOISKO).length).toBeLessThanOrEqual(160);
  });

  it('dokłada adres, gdy się mieści — po ulicy wybiera się między boiskami w jednym mieście', () => {
    expect(metaOpisObiektu(BOISKO)).toContain('ul. Polna 4');
  });

  it('adres wypada, gdy nie mieści się w limicie — fakt o nawierzchni jest ważniejszy', () => {
    const opis = metaOpisObiektu({
      ...BOISKO,
      address: 'aleja Marszałka Józefa Piłsudskiego 145B lokal 7, 43-150 Bystrzyca Kłodzka-Zabłocie',
    });
    expect(opis.length).toBeLessThanOrEqual(160);
    expect(opis).toContain('Sztuczna trawa');
    expect(opis).not.toContain('Piłsudskiego');
  });

  it('obiekt kryty mówi o tym wprost', () => {
    expect(metaOpisObiektu({ ...BOISKO, isIndoor: true })).toContain('obiekt kryty');
  });

  it('brak nawierzchni nie zostawia dziury w zdaniu', () => {
    const opis = metaOpisObiektu({ ...BOISKO, surface: '', lit: false });
    expect(opis).toContain('Obiekt otwarty');
    expect(opis).not.toMatch(/ ,|, \./);
  });

  it('obiekt bez adresu zwraca poprawne zdanie, nie urwane', () => {
    const opis = metaOpisObiektu({ ...BOISKO, address: undefined });
    expect(opis).toBe('Sztuczna trawa, obiekt otwarty, oświetlenie. Szczegóły obiektu i organizacja meczu na Bojo.');
  });

  it('zaczyna się wielką literą, bo to samodzielne zdanie w wyniku', () => {
    const opis = metaOpisObiektu(BOISKO);
    expect(opis[0]).toBe(opis[0].toUpperCase());
  });
});
