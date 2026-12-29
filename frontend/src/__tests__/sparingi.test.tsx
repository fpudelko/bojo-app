import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import KartaSparingu from '@/components/sparingi/KartaSparingu';
import SkladDruzyny from '@/components/sparingi/SkladDruzyny';
import { dzienTekst, filtrujSparingi, ileBrakuje, koniecSparingu, kosztTekst, miejsceTekst, wplecSparingi, type SkladSparingu, type Sparing } from '@/lib/sparingi';

vi.mock('@/lib/admin', () => ({ useAdminStan: () => true }));
afterEach(cleanup);

const s = (x: Partial<Sparing> = {}): Sparing => ({
  id: 's1', organizatorId: 'o', druzyna: 'FC Winogrady', sport: 'piłka nożna', naStrone: 7, data: '2099-01-10', godzina: '18:00',
  czasMin: 90, kiedy: null, fieldId: null, miejsce: 'Orlik Winogrady', adres: null, miasto: 'Poznań', promienKm: null, lat: 52.4, lng: 16.93,
  kosztGrosze: 8000, poziom: 'regularnie', opis: null, publiczny: true, wymagaTelefonu: true, zamkniety: false, status: 'otwarty', ...x,
});
const bez = s({ id: 'bez', data: null, godzina: null, kiedy: 'weekendy', miejsce: 'Poznań i 15 km wokół', promienKm: 15, kosztGrosze: 0 });
const wszystko = { sporty: [], kiedy: 'wszystkie' as const, szukaj: '', srodek: null, promienKm: null };

describe('sparingi na liście', () => {
  it('stoją między meczami według godziny, a bez terminu na końcu', () => {
    const w = wplecSparingi(['2099-01-10T17:00', '2099-01-10T19:00'], [bez, s({ id: 'pozny', godzina: '21:00' }), s()], (m) => m);
    expect(w.lista.map((x) => ('mecz' in x ? x.mecz.slice(11) : x.sparing.id))).toEqual(['17:00', 's1', '19:00', 'pozny']);
    expect(w.bezTerminu).toEqual([bez]);
  });

  it('słuchają filtrów meczów', () => {
    const f = (x: object) => filtrujSparingi([s(), bez], { ...wszystko, ...x }).map((y) => y.id);
    expect(f({})).toEqual(['s1', 'bez']);
    expect(f({ sporty: ['siatkówka'] })).toEqual([]);
    expect(f({ szukaj: 'winogrady orlik' })).toEqual([]);
    expect(f({ szukaj: 'ORLIK' })).toEqual(['s1']);
    expect(f({ szukaj: 'poznan' })).toEqual(['s1', 'bez']);
    expect(f({ kiedy: 'dzisiaj' })).toEqual([]);
  });

  it('do promienia szukającego dochodzi promień drużyny', () => {
    // Ok. 20 km na północ: poza 10 km, ale w zasięgu 10 + 15.
    const srodek = { lat: 52.58, lng: 16.93 };
    expect(filtrujSparingi([s(), bez], { ...wszystko, srodek, promienKm: 10 }).map((y) => y.id)).toEqual(['bez']);
  });
});

describe('teksty sparingu', () => {
  it('koszt, miejsce, dzień i koniec gry', () => {
    expect(kosztTekst(s())).toBe('80 zł / drużyna');
    expect(kosztTekst(s({ kosztGrosze: 0 }))).toBe('za darmo');
    expect(kosztTekst(bez)).toBe('koszt na pół');
    expect(miejsceTekst(s())).toBe('Poznań · Orlik Winogrady');
    expect(miejsceTekst(bez)).toBe('Poznań i 15 km wokół');
    expect(dzienTekst('2027-01-09')).toBe('Sob. 9 sty');
    expect(koniecSparingu(s({ godzina: '23:00' }))).toBe('00:30');
  });

  it('karta nie zdradza, ilu ludzi ma drużyna', () => {
    render(<KartaSparingu s={s()} href="/sparingi/s1" />);
    expect(screen.getByRole('link').getAttribute('href')).toBe('/sparingi/s1');
    expect(screen.getByRole('link').textContent).toContain('FC Winogrady szuka rywala');
    expect(screen.getByRole('link').textContent).not.toMatch(/\d+\s*\/\s*\d+/);
  });
});

describe('skład drużyny', () => {
  const sklad = (x: Partial<SkladSparingu> = {}): SkladSparingu => ({
    nazwa: 'FC Winogrady', kod: 'k', miejsc: 7, rywal: false, kapitan: 'Kuba', jestemKapitanem: false, mojaOdpowiedz: null, nieGraja: [],
    zawodnicy: [{ id: 'z1', userId: 'u1', imie: 'Kuba', avatar: null, kapitan: true }, { id: 'z2', userId: null, imie: 'Olek', avatar: null, kapitan: false }],
    ...x,
  });
  const pokaz = (k: SkladSparingu, wykonaj = vi.fn(async () => undefined)) => {
    render(<SkladDruzyny id="s1" sklad={k} aktywny busy={false} wykonaj={wykonaj} wyslij={() => undefined} />);
    return wykonaj;
  };

  it('ile brakuje, a bez limitu nic', () => {
    expect(ileBrakuje(sklad())).toBe(5);
    expect(ileBrakuje(sklad({ miejsc: null }))).toBe(0);
    expect(ileBrakuje(sklad({ miejsc: 1 }))).toBe(0);
  });

  it('zaproszony widzi skład, ale nie rozmowę ani narzędzia kapitana', () => {
    pokaz(sklad());
    expect(screen.getByText('Olek')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('kapitan dopisuje i zmienia limit, ale nie poniżej zapisanych', () => {
    const wykonaj = pokaz(sklad({ jestemKapitanem: true, mojaOdpowiedz: 'gra', miejsc: 2 }));
    expect(screen.getByRole('button', { name: 'Mniej miejsc' })).toHaveProperty('disabled', true);
    expect(screen.queryByRole('button', { name: /Dopisz/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Więcej miejsc' }));
    expect(wykonaj).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Usuń ze składu: Kuba' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Usuń ze składu: Olek' })).toBeTruthy();
  });
});
