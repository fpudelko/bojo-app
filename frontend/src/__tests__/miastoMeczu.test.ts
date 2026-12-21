import { describe, it, expect } from 'vitest';
import { miastoMeczu, miejsceZMiastem, adresZMiastemNaPoczatku } from '@/lib/utils';

describe('miastoMeczu', () => {
  it('bierze fields.city, gdy jest', () => {
    expect(miastoMeczu({ fieldCity: 'Poznań', fieldAddress: 'ul. X 1, Luboń' })).toBe('Poznań');
  });
  it('bierze ostatni człon adresu bez kodu pocztowego', () => {
    expect(miastoMeczu({ fieldAddress: 'ul. Szkolna 4, 22-200 Włodawa' })).toBe('Włodawa');
    expect(miastoMeczu({ customAddress: 'Rataje, Poznań, Polska' })).toBe('Poznań');
  });
  it('sama ulica to nie miasto', () => {
    expect(miastoMeczu({ fieldAddress: 'ul. Szkolna 4' })).toBeNull();
    expect(miastoMeczu({})).toBeNull();
  });
});

describe('miejsceZMiastem', () => {
  it('miasto przed nazwą obiektu', () => {
    expect(miejsceZMiastem({ fieldName: 'Ośrodek Golęcin', fieldCity: 'Poznań' })).toBe('Poznań · Ośrodek Golęcin');
  });
  it('nie powtarza miasta, które jest w nazwie', () => {
    expect(miejsceZMiastem({ fieldName: 'Orlik Poznań Rataje', fieldCity: 'Poznań' })).toBe('Orlik Poznań Rataje');
  });
});

describe('adresZMiastemNaPoczatku', () => {
  it('dokleja miasto przed ulicę', () => {
    expect(adresZMiastemNaPoczatku('ul. Pawia', 'Gniezno')).toBe('Gniezno, ul. Pawia');
  });
  it('przenosi miasto z końca adresu na początek, bez powtórzenia', () => {
    expect(adresZMiastemNaPoczatku('ul. Szkolna 4, Włodawa', 'Włodawa')).toBe('Włodawa, ul. Szkolna 4');
    expect(adresZMiastemNaPoczatku('ul. Szkolna 4, 22-200 Włodawa', 'Włodawa')).toBe('Włodawa, ul. Szkolna 4');
  });
  it('zostawia adres, który już zaczyna się od miasta albo gdy miasta brak', () => {
    expect(adresZMiastemNaPoczatku('Poznań, ul. Jana Pawła II 12', 'Poznań')).toBe('Poznań, ul. Jana Pawła II 12');
    expect(adresZMiastemNaPoczatku('ul. Pawia', null)).toBe('ul. Pawia');
  });
});
