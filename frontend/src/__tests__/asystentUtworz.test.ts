import { describe, expect, it } from 'vitest';
import type { Field } from '@/types';
import { brakujeMeczowi, brakujeSparingowi, brakujeTurniejowi, meczDoZapisu, sparingDoZapisu, turniejDoZapisu } from '@/lib/asystent/utworz';
import type { MeczZRozmowy, SparingZRozmowy, TurniejZRozmowy } from '@/lib/asystent/mecz';

const BOISKO = { id: 'b1', name: 'Orlik Rolna', address: 'Rolna 5, Poznań', lat: 52.3, lng: 16.9, sport: ['piłka nożna'] } as unknown as Field;
const MECZ: MeczZRozmowy = { sport: 'piłka nożna', data: '2027-01-14', godzina: '20:00', miejsce: 'Rolna', gracze: 14, publiczny: false };
const TURNIEJ: TurniejZRozmowy = { nazwa: 'Kejbi Cup', sport: 'piłka nożna', data: '2027-01-16', godzina: '09:00', miejsce: 'hala Pawłowice', maxDruzyn: 7, publiczny: true };

describe('mecz z rozmowy', () => {
  it('wylicza, o co jeszcze zapytać', () => {
    expect(brakujeMeczowi({})).toEqual(['sportu', 'dnia', 'godziny', 'miejsca', 'liczby osób']);
    expect(brakujeMeczowi(MECZ)).toEqual([]);
  });
  it('bez decyzji o widoczności mecz nie powstanie', () => {
    expect(() => meczDoZapisu({ ...MECZ, publiczny: undefined }, BOISKO)).toThrow(/prywatny/);
    expect(meczDoZapisu(MECZ, BOISKO).visibility).toBe('private');
    expect(meczDoZapisu({ ...MECZ, publiczny: true }, BOISKO).visibility).toBe('public');
  });
  it('pinezka z mapy zapisuje nazwę i adres, a ekipa przechodzi do meczu', () => {
    const pinezka = { name: 'Łąka', address: 'Polna, Poznań', lat: 52.4, lng: 16.8 };
    expect(meczDoZapisu(MECZ, pinezka, 'g1')).toMatchObject({ fieldId: undefined, fieldName: 'Łąka', customLocationName: 'Łąka', customAddress: 'Polna, Poznań', lat: 52.4, groupId: 'g1' });
    expect(meczDoZapisu(MECZ, BOISKO)).toMatchObject({ fieldId: 'b1', customLocationName: undefined, groupId: undefined });
  });
  it('bez podanej ceny jest bezpłatny i nie śledzi płatności', () => {
    expect(meczDoZapisu(MECZ, BOISKO)).toMatchObject({ costGrosze: 0, trackPayments: false, acceptedPaymentMethods: [], endTime: '21:30' });
  });
  it('koszt boiska dzieli na miejsca, a BLIK wymaga numeru', () => {
    expect(meczDoZapisu({ ...MECZ, kosztObiektuZl: 200, metody: ['blik'] }, BOISKO)).toMatchObject({ costGrosze: 1429, acceptedPaymentMethods: ['gotowka'] });
    expect(meczDoZapisu({ ...MECZ, cenaOdOsobyZl: 15, blik: '600700800' }, BOISKO)).toMatchObject({ costGrosze: 1500, acceptedPaymentMethods: ['blik'], blikPhone: '600700800' });
    expect(() => meczDoZapisu({ ...MECZ, gracze: 2, kosztObiektuZl: 5000 }, BOISKO)).toThrow(/pomyłkę/);
  });
});

describe('turniej z rozmowy', () => {
  it('wylicza, o co jeszcze zapytać, i pilnuje widoczności', () => {
    expect(brakujeTurniejowi({ nazwa: 'ab' })).toEqual(['sportu', 'dnia', 'godziny', 'liczby drużyn', 'miejsca', 'nazwy']);
    expect(() => turniejDoZapisu({ ...TURNIEJ, publiczny: undefined }, null)).toThrow(/prywatny/);
  });
  it('bez boiska z katalogu zostaje nazwa, reszta jak w formularzu', () => {
    expect(turniejDoZapisu(TURNIEJ, null)).toMatchObject({ miejsceNazwa: 'hala Pawłowice', fieldId: undefined, format: 'grupy_puchar', maxZawodnikow: 12, czasMeczuMin: 15, wymagaAkceptacji: true, widocznosc: 'publiczny' });
    expect(turniejDoZapisu({ ...TURNIEJ, publiczny: false }, BOISKO)).toMatchObject({ miejsceNazwa: 'Orlik Rolna', fieldId: 'b1', widocznosc: 'na_link' });
  });
});

describe('sparing z rozmowy', () => {
  const SPARING: SparingZRozmowy = {
    druzyna: 'FC Winogrady', sport: 'piłka nożna', naStrone: 7, data: '2027-01-14', godzina: '20:00', miejsce: 'Rolna', publiczny: true,
  };
  it('wylicza, o co jeszcze zapytać, w obu wariantach terminu', () => {
    expect(brakujeSparingowi({})).toEqual(['sportu', 'tego, ilu na ilu gracie', 'dnia', 'godziny', 'miejsca', 'nazwy drużyny']);
    expect(brakujeSparingowi({ sport: 'piłka nożna', naStrone: 7, doUstalenia: true })).toEqual(['miejscowości', 'nazwy drużyny']);
    expect(brakujeSparingowi(SPARING)).toEqual([]);
  });
  it('z terminem zapisuje boisko, a resztę bierze jak formularz', () => {
    expect(sparingDoZapisu({ ...SPARING, kosztObiektuZl: 301 }, BOISKO)).toEqual({
      druzyna: 'FC Winogrady', sport: 'piłka nożna', naStrone: 7, data: '2027-01-14', godzina: '20:00', czasMin: 90, kiedy: null,
      fieldId: 'b1', miejsce: 'Orlik Rolna', adres: 'Rolna 5, Poznań', miasto: 'Poznań', promienKm: null, lat: 52.3, lng: 16.9,
      kosztGrosze: 15050, poziom: 'regularnie', opis: null, publiczny: true, wymagaTelefonu: true,
    });
  });
  it('bez terminu zapisuje okolicę i porę, bez boiska i kosztu', () => {
    const s = { ...SPARING, data: undefined, godzina: undefined, doUstalenia: true, miejsce: 'Poznań', kosztOdDruzynyZl: 100 };
    expect(sparingDoZapisu(s, { name: 'Poznań', address: 'wielkopolskie', lat: 52.4, lng: 16.9 })).toMatchObject({
      data: null, godzina: null, kiedy: 'obojetnie', promienKm: 15, miejsce: 'Poznań i 15 km wokół', miasto: 'Poznań', adres: null, fieldId: null, kosztGrosze: 0,
    });
  });
  it('bez decyzji o widoczności nie powstanie', () => {
    expect(() => sparingDoZapisu({ ...SPARING, publiczny: undefined }, BOISKO)).toThrow(/prywatny/);
  });
});
