import { describe, it, expect } from 'vitest';
import {
  cenaTerminu, cennikNaSiatke, dodajDni, dzienTygodnia, koliduje, oblozenie, poczatekTygodnia, podsumuj,
  rodzajKafla, siatkaNaCennik, zakresGodzin, type NowaRezerwacja, type RezerwacjaObiektu,
} from '@/lib/rezerwacjeObiektu';
import { zrodloPokazowe } from '@/lib/rezerwacjeObiektuPokaz';

const cennik = [
  { boiskoId: 'h', dzien: 4, od: '16:00', do: '18:00', cenaGrosze: 16000 },
  { boiskoId: 'h', dzien: 4, od: '18:00', do: '24:00', cenaGrosze: 21000 },
];
const CZW = '2027-01-14';
const rez = (z: Partial<RezerwacjaObiektu>): RezerwacjaObiektu => ({
  id: 'x', boiskoId: 'h', data: CZW, od: '18:00', do: '19:00', czesc: null, rodzaj: 'rezerwacja', status: 'potwierdzona', seriaId: null,
  nazwa: 'X', telefon: null, email: null, notatka: null, eventId: null, waznaDo: null, cenaGrosze: 21000, oplacona: false, ...z,
});

describe('daty', () => {
  it('tydzień zaczyna się w poniedziałek, także od niedzieli i przez zmianę czasu', () => {
    expect(dzienTygodnia(CZW)).toBe(4);
    expect(poczatekTygodnia('2027-01-17')).toBe('2027-01-11');
    expect(dodajDni('2027-03-27', 2)).toBe('2027-03-29');
  });
});

// Te same przypadki co w supabase/test/rezerwacje-obiektow.sql: podpowiedź
// ceny w formularzu nie może się różnić od tego, co zapisze baza.
describe('cenaTerminu', () => {
  it('liczy przez granicę stawek, do północy i odmawia poza godzinami', () => {
    expect(cenaTerminu(cennik, 'h', CZW, '17:00', '18:30')).toBe(26500);
    expect(cenaTerminu(cennik, 'h', CZW, '23:00', '24:00')).toBe(21000);
    expect(cenaTerminu(cennik, 'h', CZW, '15:30', '16:30')).toBeNull();
    expect(cenaTerminu(cennik, 'h', '2027-01-15', '18:00', '19:00')).toBeNull();
  });
});

it('cennik przechodzi przez siatkę malowania bez strat', () => {
  const bez = cennik.map(({ dzien, od, do: d, cenaGrosze }) => ({ dzien, od, do: d, cenaGrosze }));
  expect(siatkaNaCennik(cennikNaSiatke(bez))).toEqual(bez);
});

describe('koliduje', () => {
  it('styk nie koliduje, połowy nie kolidują ze sobą, ale z całością tak', () => {
    expect(koliduje(rez({}), rez({ od: '19:00', do: '20:00' }))).toBe(false);
    expect(koliduje(rez({ czesc: 1 }), rez({ czesc: 2 }))).toBe(false);
    expect(koliduje(rez({ czesc: 1 }), rez({}))).toBe(true);
  });
});

it('prośba jest prośbą także wtedy, gdy ma serię', () => {
  expect(rodzajKafla(rez({ status: 'prosba', seriaId: 's' }))).toBe('prosba');
  expect(rodzajKafla(rez({ seriaId: 's' }))).toBe('stala');
});

it('podsumowanie: prośby nie liczą się do przychodu, blokada zdejmuje godziny ze sprzedaży, połowa to pół godziny', () => {
  const dane = { id: 'o', nazwa: '', adres: '', boiska: [{ id: 'h', nazwa: 'H', czesci: 2 }], cennik,
    ustawienia: { wymagaTelefonu: true, wymagaEmail: true, wymagaKonta: false, autoPotwierdzanie: false } };
  const p = podsumuj(dane, ['h'], [CZW], [
    rez({ oplacona: true }), rez({ od: '19:00', do: '20:00', czesc: 1, cenaGrosze: 10000 }),
    rez({ od: '20:00', do: '21:00', status: 'prosba' }), rez({ od: '16:00', do: '18:00', rodzaj: 'blokada', cenaGrosze: 0 }),
  ]);
  expect(p).toEqual({ otwarteMin: 360, zajeteMin: 90, przychodGrosze: 31000, doZaplatyGrosze: 10000 });
  expect(oblozenie(p)).toBe(25);
});

it('zakres godzin rozciąga się o rezerwację poza godzinami otwarcia', () => {
  expect(zakresGodzin(cennik, ['h'], [CZW], [rez({ od: '09:30', do: '10:30' })])).toEqual([9, 24]);
  expect(zakresGodzin([], ['h'], [CZW], [])).toEqual([8, 22]);
});

describe('obiekt pokazowy', () => {
  const n: NowaRezerwacja = { boiskoId: 'b1', data: CZW, od: '18:00', do: '19:00', czesc: null, rodzaj: 'rezerwacja', nazwa: 'Test',
    telefon: '', email: '', notatka: '', cenaGrosze: null, coIleDni: null, doDnia: null };
  it('żadne dwie rezerwacje w danych pokazowych nie nachodzą na siebie', async () => {
    const z = zrodloPokazowe(CZW);
    const l = await z.rezerwacje('2020-01-01', '2030-01-01');
    expect(l.length).toBeGreaterThan(100);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) expect(koliduje(l[i], l[j])).toBe(false);
  });
  it('zachowuje się jak baza: zajęty termin oddaje daty, wolny dodaje z ceną z cennika', async () => {
    const z = zrodloPokazowe(CZW);
    expect(await z.dodaj(n, false)).toEqual({ dodane: 0, zajete: [CZW] });
    expect((await z.dodaj({ ...n, od: '22:00', do: '23:00' }, false)).dodane).toBe(1);
    expect((await z.rezerwacje(CZW, CZW)).find((r) => r.nazwa === 'Test')?.cenaGrosze).toBe(18000);
  });
});
