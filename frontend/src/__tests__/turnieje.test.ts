import { describe, it, expect } from 'vitest';
import { uprawnieniaTurnieju, przyjmujeZgloszenia, normalizujLinkEkranu, turniejeNadchodzace, turniejeZakonczone, turniejeMojeIZakonczone } from '@/lib/turnieje';
import type { Turniej } from '@/types';

describe('uprawnieniaTurnieju', () => {
  const turniej = { organizatorId: 'org-1' };

  it('organizator ma komplet uprawnień, choćby nie miał wiersza w turniej_osoby', () => {
    const u = uprawnieniaTurnieju(turniej, null, 'org-1');
    expect(u).toEqual({
      jestOrganizatorem: true, mozeEdytowac: true, mozeProwadzic: true, mozeZarzadzacDruzynami: true,
    });
  });

  it('admin Bojo jest organizatorem każdego turnieju (jak czy_organizator_turnieju w bazie)', () => {
    expect(uprawnieniaTurnieju(turniej, null, 'admin-1', true).jestOrganizatorem).toBe(true);
    expect(uprawnieniaTurnieju(turniej, null, 'admin-1', false).jestOrganizatorem).toBe(false);
  });

  it('obcy bez wiersza w turniej_osoby nie ma żadnego uprawnienia', () => {
    const u = uprawnieniaTurnieju(turniej, null, 'obcy-1');
    expect(u).toEqual({
      jestOrganizatorem: false, mozeEdytowac: false, mozeProwadzic: false, mozeZarzadzacDruzynami: false,
    });
  });

  it('niezalogowany (userId undefined) nie ma żadnego uprawnienia', () => {
    const u = uprawnieniaTurnieju(turniej, null, undefined);
    expect(u.jestOrganizatorem).toBe(false);
    expect(u.mozeEdytowac).toBe(false);
  });

  it('mozeEdytowac implikuje pozostałe dwa, nawet gdy w bazie stoją na false', () => {
    const osoba = { userId: 'u1', mozeEdytowac: true, mozeProwadzic: false, mozeZarzadzacDruzynami: false };
    const u = uprawnieniaTurnieju(turniej, osoba, 'u1');
    expect(u).toEqual({
      jestOrganizatorem: false, mozeEdytowac: true, mozeProwadzic: true, mozeZarzadzacDruzynami: true,
    });
  });

  it('prowadzący z samym moze_prowadzic nie dostaje pozostałych uprawnień', () => {
    const osoba = { userId: 'u1', mozeEdytowac: false, mozeProwadzic: true, mozeZarzadzacDruzynami: false };
    const u = uprawnieniaTurnieju(turniej, osoba, 'u1');
    expect(u).toEqual({
      jestOrganizatorem: false, mozeEdytowac: false, mozeProwadzic: true, mozeZarzadzacDruzynami: false,
    });
  });

  it('wiersz cudzej osoby (inny user_id) nie liczy się mimo obecności w tabeli', () => {
    const osoba = { userId: 'kolegs', mozeEdytowac: true, mozeProwadzic: true, mozeZarzadzacDruzynami: true };
    const u = uprawnieniaTurnieju(turniej, osoba, 'obcy');
    expect(u.mozeEdytowac).toBe(false);
  });
});

describe('przyjmujeZgloszenia', () => {
  it('true przy statusie zapisy i wolnych miejscach', () => {
    expect(przyjmujeZgloszenia({ status: 'zapisy', maxDruzyn: 8 }, 5)).toBe(true);
  });

  it('false przy komplecie drużyn, mimo statusu zapisy', () => {
    expect(przyjmujeZgloszenia({ status: 'zapisy', maxDruzyn: 8 }, 8)).toBe(false);
  });

  it('false, gdy status inny niż zapisy', () => {
    (['szkic', 'zamkniete_zapisy', 'trwa', 'zakonczony', 'odwolany'] as const).forEach((status) => {
      expect(przyjmujeZgloszenia({ status, maxDruzyn: 8 }, 2)).toBe(false);
    });
  });
});

describe('przyjmujeZgloszenia — termin graniczny', () => {
  const baza = { status: 'zapisy', maxDruzyn: 8 } as const;

  it('zamyka zapisy po terminie, choć miejsca zostały', () => {
    expect(przyjmujeZgloszenia(
      { ...baza, zapisyDo: '2026-10-12T23:59:00Z' }, 3, new Date('2026-10-13T08:00:00Z'),
    )).toBe(false);
  });

  it('przed terminem przyjmuje', () => {
    expect(przyjmujeZgloszenia(
      { ...baza, zapisyDo: '2026-10-12T23:59:00Z' }, 3, new Date('2026-10-10T08:00:00Z'),
    )).toBe(true);
  });

  it('bez terminu zachowuje się jak dotąd', () => {
    expect(przyjmujeZgloszenia({ ...baza, zapisyDo: undefined }, 3, new Date('2030-01-01'))).toBe(true);
  });
});

describe('normalizujLinkEkranu (180)', () => {
  it('dopisuje https:// do adresu wpisanego z ręki i zostawia pełny adres', () => {
    expect(normalizujLinkEkranu('zrzutka.pl/marysia')).toBe('https://zrzutka.pl/marysia');
    expect(normalizujLinkEkranu(' https://pomagam.pl/x ')).toBe('https://pomagam.pl/x');
    expect(normalizujLinkEkranu('')).toBeNull();
  });

  it('odrzuca schemat inny niż http(s) i tekst, który nie jest adresem', () => {
    expect(() => normalizujLinkEkranu('javascript:alert(1)')).toThrow();
    expect(() => normalizujLinkEkranu('zbiórka dla Marysi')).toThrow();
  });
});

// Karta „Nadchodzące” na /turnieje (2026-12-07): dawne „Zapisy” i „Trwające”.
describe('turniejeNadchodzace', () => {
  const t = (nazwa: string, status: Turniej['status'], dataStartu: string, godzinaStartu = '10:00') =>
    ({ id: nazwa, nazwa, status, dataStartu, godzinaStartu } as Turniej);

  it('trwający na górze, potem od najbliższego terminu (bez względu na zapisy)', () => {
    const lista = [
      t('Lipnica', 'zamkniete_zapisy', '2026-12-19', '08:45'),
      t('Zapisy później', 'zapisy', '2027-01-10'),
      t('Tarnowo', 'zamkniete_zapisy', '2026-12-13', '09:00'),
      t('Zapisy wcześniej', 'zapisy', '2026-12-20'),
      t('Trwa', 'trwa', '2026-12-07'),
    ];
    expect(turniejeNadchodzace(lista).map((x) => x.nazwa)).toEqual(
      ['Trwa', 'Tarnowo', 'Lipnica', 'Zapisy wcześniej', 'Zapisy później']);
  });

  it('liga w toku stoi przy dniu najbliższego meczu, nie na górze przez cały sezon', () => {
    const liga = { ...t('Liga', 'trwa', '2026-08-01'), dataKonca: '2027-05-29', sezon: { nastepnyDzien: '2026-12-15', rozegrane: 1, wszystkie: 9 } };
    const lista = [liga, t('Później', 'zapisy', '2026-12-20'), t('Trwa', 'trwa', '2026-12-13'), t('Jutro', 'zapisy', '2026-12-14')];
    expect(turniejeNadchodzace(lista).map((x) => x.nazwa)).toEqual(['Trwa', 'Jutro', 'Liga', 'Później']);
  });

  it('ten sam dzień: wcześniejsza godzina pierwsza', () => {
    const lista = [t('B', 'zamkniete_zapisy', '2026-12-13', '12:00'), t('A', 'zamkniete_zapisy', '2026-12-13', '09:00')];
    expect(turniejeNadchodzace(lista).map((x) => x.nazwa)).toEqual(['A', 'B']);
  });

  it('bez zakończonych, szkiców i odwołanych', () => {
    const lista = [t('K', 'zakonczony', '2026-12-01'), t('S', 'szkic' as Turniej['status'], '2026-12-30'), t('Z', 'zapisy', '2026-12-30')];
    expect(turniejeNadchodzace(lista).map((x) => x.nazwa)).toEqual(['Z']);
  });
});

describe('turniejeZakonczone', () => {
  const t = (nazwa: string, dataStartu: string, godzinaStartu = '10:00') =>
    ({ id: nazwa, nazwa, status: 'zakonczony', dataStartu, godzinaStartu } as Turniej);

  it('najnowszy na górze', () => {
    const lista = [t('Luboń', '2026-11-28'), t('Tarnowo', '2026-12-13'), t('Międzyrzecz', '2026-12-12')];
    expect(turniejeZakonczone(lista).map((x) => x.nazwa)).toEqual(['Tarnowo', 'Międzyrzecz', 'Luboń']);
  });

  it('ligę ustawia dzień końca, nie początku sezonu', () => {
    const lista = [t('Turniej', '2026-12-13'), { ...t('Liga', '2026-08-01'), dataKonca: '2026-12-20' }];
    expect(turniejeZakonczone(lista).map((x) => x.nazwa)).toEqual(['Liga', 'Turniej']);
  });
});

// Zakończony turniej nie wisi w „Moje”, tylko w „Zakończonych” (2026-12-20).
describe('turniejeMojeIZakonczone', () => {
  const t = (nazwa: string, status: Turniej['status'], dataStartu = '2026-12-19', opis?: string) =>
    ({ id: nazwa, nazwa, status, dataStartu, godzinaStartu: '10:00', opis } as Turniej);

  it('zakończony przechodzi z „Moje” do „Zakończonych”', () => {
    const lipnica = t('Lipnica', 'zakonczony');
    const { moje, zakonczone } = turniejeMojeIZakonczone([lipnica], [lipnica, t('Liga', 'trwa'), t('Szkic', 'szkic')]);
    expect(moje.map((x) => x.nazwa)).toEqual(['Liga', 'Szkic']);
    expect(zakonczone.map((x) => x.nazwa)).toEqual(['Lipnica']);
  });

  it('mój zakończony niepubliczny nie znika ze strony, próba tak', () => {
    const { zakonczone } = turniejeMojeIZakonczone([], [
      t('Prywatny', 'zakonczony', '2026-12-10'),
      t('Próba', 'zakonczony', '2026-12-11', '[TURNIEJ-TEST] kopia'),
    ]);
    expect(zakonczone.map((x) => x.nazwa)).toEqual(['Prywatny']);
  });

  it('termin minął przy otwartych zapisach: też zakończone', () => {
    const { moje, zakonczone } = turniejeMojeIZakonczone([], [t('Stary', 'zapisy', '2020-01-01')]);
    expect(moje).toHaveLength(0);
    expect(zakonczone.map((x) => x.nazwa)).toEqual(['Stary']);
  });
});
