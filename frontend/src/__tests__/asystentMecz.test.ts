import { describe, it, expect } from 'vitest';
import { SCHEMAT_ODPOWIEDZI, normalizujMecz, normalizujOdpowiedz, normalizujSparing, normalizujTurniej } from '@/lib/asystent/mecz';
import { wariantySzukania } from '@/lib/asystent/szukajBoiska';

const TERAZ = { data: '2026-12-28', godzina: '20:00' };
const PUSTY = {
  sport: 'nieznany', data: '', godzina: '', czasMin: 0, miejsce: '', gracze: 0, cenaOdOsobyZl: 0, kosztObiektuZl: 0,
  metody: [], blik: '', publiczny: 'nieznane', akceptacja: 'nieznane', organizatorGra: 'nieznane', tytul: '', opis: '',
};

describe('normalizujMecz', () => {
  it('przepuszcza kompletne ogłoszenie', () => {
    expect(normalizujMecz({
      ...PUSTY, sport: 'piłka nożna', data: '2026-12-31', godzina: '18:30', czasMin: 90, miejsce: 'orlik Rolna Poznań',
      gracze: 14, cenaOdOsobyZl: 15, metody: ['blik'], blik: '+48 600 700 800', publiczny: 'tak',
    }, TERAZ)).toEqual({
      sport: 'piłka nożna', data: '2026-12-31', godzina: '18:30', czasMin: 90, miejsce: 'orlik Rolna Poznań',
      gracze: 14, cenaOdOsobyZl: 15, metody: ['blik'], blik: '600700800', publiczny: true,
    });
  });

  it('„nie wiem” w każdym polu znaczy: nie ma meczu, a nie mecz z zerami', () => {
    expect(normalizujMecz(PUSTY, TERAZ)).toBeNull();
    expect(normalizujMecz(null, TERAZ)).toBeNull();
  });

  it('odrzuca termin, który minął albo nie istnieje', () => {
    expect(normalizujMecz({ data: '2026-12-27', godzina: '18:00' }, TERAZ)).toEqual({ godzina: '18:00' });
    expect(normalizujMecz({ data: '2026-12-28', godzina: '19:00' }, TERAZ)).toEqual({ godzina: '19:00' });
    expect(normalizujMecz({ data: '2026-12-28', godzina: '21:00' }, TERAZ)).toEqual({ data: '2026-12-28', godzina: '21:00' });
    expect(normalizujMecz({ data: '2027-02-30' }, TERAZ)).toBeNull();
    expect(normalizujMecz({ godzina: '25:00' }, TERAZ)).toBeNull();
  });

  it('odrzuca wartości spoza rozsądku zamiast je przycinać', () => {
    expect(normalizujMecz({ gracze: 5000, cenaOdOsobyZl: 9999, czasMin: 3, blik: '123', sport: 'szachy' }, TERAZ)).toBeNull();
  });

  it('cena od osoby wygrywa z kosztem boiska', () => {
    expect(normalizujMecz({ cenaOdOsobyZl: 20, kosztObiektuZl: 280 }, TERAZ)).toEqual({ cenaOdOsobyZl: 20 });
    expect(normalizujMecz({ cenaOdOsobyZl: 0, kosztObiektuZl: 280 }, TERAZ)).toEqual({ kosztObiektuZl: 280 });
  });

  it('wynik da się podać z powrotem w następnej wiadomości bez zmian', () => {
    const m = normalizujMecz({ data: '2026-12-31', godzina: '18:00', publiczny: 'nie', organizatorGra: 'tak' }, TERAZ);
    expect(normalizujMecz(m, TERAZ)).toEqual(m);
  });
});

describe('normalizujOdpowiedz', () => {
  it('nie przepuszcza ekranu spoza listy, nadmiaru przycisków ani długiego myślnika', () => {
    const o = normalizujOdpowiedz({
      odpowiedz: 'Jasne — zrobimy to', przyciski: ['a', 'a', 'b', '', 'c', 'd', 'e'], link: 'https://zlo.example', mecz: [],
    }, TERAZ);
    expect(o).toEqual({ odpowiedz: 'Jasne, zrobimy to', przyciski: ['a', 'b', 'c', 'd'], link: null, mecz: null, turniej: null, sparing: null });
    expect(normalizujOdpowiedz({ odpowiedz: 'x', link: 'toString' }, TERAZ)?.link).toBeNull();
    expect(normalizujOdpowiedz({ odpowiedz: 'x', link: 'kontakt' }, TERAZ)?.link).toBe('kontakt');
  });
  it('odpowiedź bez treści jest błędem', () => {
    expect(normalizujOdpowiedz({ odpowiedz: '  ' }, TERAZ)).toBeNull();
    expect(normalizujOdpowiedz('tekst', TERAZ)).toBeNull();
  });
});

it('schemat wymaga każdego pola, jak chce tego API', () => {
  const { mecz, turniej, sparing } = SCHEMAT_ODPOWIEDZI.properties;
  for (const { items } of [mecz, turniej, sparing]) expect([...items.required].sort()).toEqual(Object.keys(items.properties).sort());
  expect([...SCHEMAT_ODPOWIEDZI.required].sort()).toEqual(Object.keys(SCHEMAT_ODPOWIEDZI.properties).sort());
});

describe('wariantySzukania', () => {
  it('luzuje frazę: całość, bez słów ogólnych, same rdzenie', () => {
    expect(wariantySzukania('orlik na Kórnickiej, Poznań')).toEqual([
      'orlik na Kórnickiej Poznań', 'Kórnickiej Poznań', 'Kórnick Poznań',
    ]);
  });
  it('nie szuka pustej frazy', () => {
    expect(wariantySzukania('boisko')).toEqual(['boisko']);
    expect(wariantySzukania(' ')).toEqual([]);
  });
});

describe('normalizujTurniej', () => {
  const PUSTY_TURNIEJ = {
    nazwa: '', sport: 'nieznany', data: '', godzina: '', miejsce: '', format: 'nieznany', maxDruzyn: 0, maxZawodnikow: 0, liczbaBoisk: 0,
    czasMeczuMin: 0, przerwaMin: -1, zapisyDo: '', wpisoweZl: 0, publiczny: 'nieznane', akceptacja: 'nieznane', regulamin: '', opis: '',
  };
  it('przepuszcza kompletne ogłoszenie', () => {
    const t = normalizujTurniej({
      ...PUSTY_TURNIEJ, nazwa: 'Kejbi Cup', sport: 'piłka nożna', data: '2027-01-16', godzina: '09:00', miejsce: 'hala Pawłowice', format: 'liga',
      maxDruzyn: 7, maxZawodnikow: 10, czasMeczuMin: 11, przerwaMin: 0, zapisyDo: '2027-01-10', wpisoweZl: 199.999, akceptacja: 'nie',
    }, TERAZ);
    expect(t).toEqual({
      nazwa: 'Kejbi Cup', sport: 'piłka nożna', data: '2027-01-16', godzina: '09:00', miejsce: 'hala Pawłowice', format: 'liga',
      maxDruzyn: 7, maxZawodnikow: 10, czasMeczuMin: 11, przerwaMin: 0, zapisyDo: '2027-01-10', wpisoweZl: 200, akceptacja: false,
    });
  });
  it('same niewiadome to brak turnieju', () => {
    expect(normalizujTurniej(PUSTY_TURNIEJ, TERAZ)).toBeNull();
  });
  it('odrzuca to, czego formularz albo baza by nie przyjęły', () => {
    expect(normalizujTurniej({
      data: '2027-01-16', zapisyDo: '2027-01-17', maxDruzyn: 100, maxZawodnikow: 41, liczbaBoisk: 13, czasMeczuMin: 3, przerwaMin: 90, format: 'inna',
    }, TERAZ)).toEqual({ data: '2027-01-16' });
  });
  it('odpowiedź niesie jedno: turniej wygrywa z meczem', () => {
    const o = normalizujOdpowiedz({ odpowiedz: 'x', mecz: [{ gracze: 10 }], turniej: [{ maxDruzyn: 8 }] }, TERAZ);
    expect(o).toMatchObject({ mecz: null, turniej: { maxDruzyn: 8 } });
  });
});

describe('normalizujSparing', () => {
  const PUSTY_SPARING = {
    druzyna: '', sport: 'nieznany', naStrone: 0, doUstalenia: 'nieznane', data: '', godzina: '', czasMin: 0, miejsce: '', kosztOdDruzynyZl: 0,
    kosztObiektuZl: 0, kiedy: 'nieznane', promienKm: 0, poziom: 'nieznany', publiczny: 'nieznane', opis: '',
  };
  it('same niewiadome to brak sparingu', () => {
    expect(normalizujSparing(PUSTY_SPARING, TERAZ)).toBeNull();
  });
  it('przepuszcza ogłoszenie z terminem i wraca bez zmian', () => {
    const s = normalizujSparing({
      ...PUSTY_SPARING, druzyna: 'FC Winogrady', sport: 'piłka nożna', naStrone: 7, data: '2027-01-14', godzina: '20:00', miejsce: 'orlik Rolna',
      kosztObiektuZl: 300, poziom: 'liga', kiedy: 'weekendy', doUstalenia: 'tak',
    }, TERAZ);
    expect(s).toEqual({
      druzyna: 'FC Winogrady', sport: 'piłka nożna', naStrone: 7, data: '2027-01-14', godzina: '20:00', miejsce: 'orlik Rolna', kosztObiektuZl: 300, poziom: 'liga',
    });
    expect(normalizujSparing(s, TERAZ)).toEqual(s);
  });
  it('termin do ustalenia wypiera połówkę terminu i koszt', () => {
    const s = normalizujSparing({ ...PUSTY_SPARING, doUstalenia: 'tak', godzina: '20:00', miejsce: 'Poznań', kiedy: 'wieczory', promienKm: 20, kosztOdDruzynyZl: 50 }, TERAZ);
    expect(s).toEqual({ doUstalenia: true, miejsce: 'Poznań', kiedy: 'wieczory', promienKm: 20 });
    expect(normalizujSparing(s, TERAZ)).toEqual(s);
  });
  it('odrzuca to, czego baza by nie przyjęła', () => {
    expect(normalizujSparing({ naStrone: 16, czasMin: 500, kosztOdDruzynyZl: 20000, poziom: 'mistrz', data: '2026-01-01' }, TERAZ)).toBeNull();
  });
  it('odpowiedź niesie jedno: sparing wygrywa z meczem', () => {
    const o = normalizujOdpowiedz({ odpowiedz: 'x', mecz: [{ gracze: 10 }], sparing: [{ naStrone: 5 }] }, TERAZ);
    expect(o).toMatchObject({ mecz: null, turniej: null, sparing: { naStrone: 5 } });
  });
});
