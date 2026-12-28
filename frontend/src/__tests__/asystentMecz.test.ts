import { describe, it, expect } from 'vitest';
import { SCHEMAT_ODPOWIEDZI, gotowyDoKreatora, normalizujMecz, normalizujOdpowiedz } from '@/lib/asystent/mecz';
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
    expect(o).toEqual({ odpowiedz: 'Jasne, zrobimy to', przyciski: ['a', 'b', 'c', 'd'], link: null, mecz: null });
    expect(normalizujOdpowiedz({ odpowiedz: 'x', link: 'toString' }, TERAZ)?.link).toBeNull();
    expect(normalizujOdpowiedz({ odpowiedz: 'x', link: 'kontakt' }, TERAZ)?.link).toBe('kontakt');
  });
  it('odpowiedź bez treści jest błędem', () => {
    expect(normalizujOdpowiedz({ odpowiedz: '  ' }, TERAZ)).toBeNull();
    expect(normalizujOdpowiedz('tekst', TERAZ)).toBeNull();
  });
});

it('do kreatora trzeba dnia i godziny', () => {
  expect(gotowyDoKreatora({ data: '2026-12-31' })).toBe(false);
  expect(gotowyDoKreatora({ data: '2026-12-31', godzina: '18:00' })).toBe(true);
});

it('schemat wymaga każdego pola, jak chce tego API', () => {
  const mecz = SCHEMAT_ODPOWIEDZI.properties.mecz.items;
  expect([...mecz.required].sort()).toEqual(Object.keys(mecz.properties).sort());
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
