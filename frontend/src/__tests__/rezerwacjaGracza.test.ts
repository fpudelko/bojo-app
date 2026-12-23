import { describe, it, expect } from 'vitest';
import { najblizszyWolnyDzien, wolneTerminy, type OfertaObiektu } from '@/lib/rezerwacjaGracza';
import { zrodloPokazowe } from '@/lib/rezerwacjeObiektuPokaz';

// 2027-01-14 to czwartek (4).
const DZIEN = '2027-01-14';
const TERAZ = { data: '2027-01-11', godzina: '12:00' };
const B1 = { id: 'b1', nazwa: 'Boisko 1', czesci: 1 };
const HALA = { id: 'hala', nazwa: 'Hala', czesci: 2 };
const oferta = (zajete: OfertaObiektu['zajete'] = []): OfertaObiektu => ({
  nazwa: 'X', adres: '', telefon: null,
  ustawienia: { wymagaTelefonu: true, wymagaEmail: true, wymagaKonta: false, autoPotwierdzanie: false },
  boiska: [B1, HALA],
  cennik: ['b1', 'hala'].flatMap((boiskoId) => [
    { boiskoId, dzien: 4, od: '16:00', do: '18:00', cenaGrosze: 16000 },
    { boiskoId, dzien: 4, od: '18:00', do: '20:00', cenaGrosze: 20000 },
  ]),
  zajete,
});
const od = (o: OfertaObiektu, b = B1, minuty = 60, polowa = false, teraz = TERAZ) =>
  wolneTerminy(o, b, DZIEN, minuty, polowa, teraz).map((t) => t.od);

describe('wolne terminy dla gracza', () => {
  it('co pół godziny w godzinach otwarcia, z ceną z cennika', () => {
    const t = wolneTerminy(oferta(), B1, DZIEN, 60, false, TERAZ);
    expect(t.map((x) => x.od)).toEqual(['16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00']);
    expect(t[3].cenaGrosze).toBe(18000);
  });
  it('zajęta godzina znika razem z terminami, które na nią zachodzą', () => {
    expect(od(oferta([{ boiskoId: 'b1', data: DZIEN, od: '17:00', do: '18:00', czesc: null }]))).toEqual(['16:00', '18:00', '18:30', '19:00']);
  });
  it('połowa hali: bierze wolną część i kosztuje połowę', () => {
    const o = oferta([{ boiskoId: 'hala', data: DZIEN, od: '16:00', do: '20:00', czesc: 1 }]);
    expect(od(o, HALA)).toEqual([]);
    const t = wolneTerminy(o, HALA, DZIEN, 60, true, TERAZ)[0];
    expect([t.czesc, t.cenaGrosze]).toEqual([2, 8000]);
  });
  it('dziś bez godzin, które minęły; przeszłość i ponad 60 dni puste', () => {
    expect(od(oferta(), B1, 60, false, { data: DZIEN, godzina: '18:00' })).toEqual(['18:30', '19:00']);
    expect(od(oferta(), B1, 60, false, { data: '2027-01-15', godzina: '08:00' })).toEqual([]);
    expect(od(oferta(), B1, 60, false, { data: '2026-11-01', godzina: '08:00' })).toEqual([]);
  });
  it('podpowiada najbliższy wolny dzień', () => {
    expect(najblizszyWolnyDzien(oferta(), '2027-01-11', 60, TERAZ)).toBe(DZIEN);
    expect(najblizszyWolnyDzien({ ...oferta(), cennik: [] }, '2027-01-11', 60, TERAZ)).toBeNull();
  });
});

describe('obiekt pokazowy', () => {
  it('prośba klienta trafia do grafiku zarządcy i zajmuje termin', async () => {
    const z = zrodloPokazowe(TERAZ.data);
    const o = (await z.gracz.wczytaj())!;
    expect(JSON.stringify(o.zajete)).not.toContain('Marcin');
    const t = wolneTerminy(o, o.boiska[2], DZIEN, 60, false, TERAZ)[0];
    const prosba = { ...t, nazwa: 'Klient', telefon: '', email: 'k@example.com', notatka: '' };
    expect((await z.gracz.popros(prosba)).status).toBe('prosba');
    const wpis = (await z.rezerwacje(DZIEN, DZIEN)).find((r) => r.nazwa === 'Klient');
    expect(wpis).toMatchObject({ status: 'prosba', cenaGrosze: t.cenaGrosze });
    await expect(z.gracz.popros(prosba)).rejects.toThrow('zajął');
  });
});
