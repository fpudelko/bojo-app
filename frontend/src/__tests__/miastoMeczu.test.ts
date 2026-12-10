import { describe, it, expect } from 'vitest';
import { miastoMeczu, miejsceZMiastem } from '@/lib/utils';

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
