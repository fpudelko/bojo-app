import { describe, it, expect } from 'vitest';
import { czyLiga, sciezkaTurnieju, sekcjaTurnieju, slowoTurnieju } from '@/lib/rodzajTurnieju';
import {
  biezacaKolejka, czyBezTerminu, czyZalegly, etykietaSezonu, kolejkiLigi, ligaWieleDni, podsumujSezon, stanTurnieju, zakresKolejki,
} from '@/lib/turniejEtykiety';
import type { MeczStatus } from '@/types';
import { doUdostepnieniaTurnieju, linkDoTurnieju } from '@/lib/turniejShare';
import { naglowekTurniejWiecej } from '@/content/turniejWiecej';

// Liga to nie turniej (2026-12-11): sezon trwa miesiącami, mecze idą
// kolejkami, a część z nich przekłada się na później. Te testy pilnują
// słów, adresu i tego, którą kolejkę widz zobaczy jako pierwszą.

// 11 grudnia 2026, 12:00 w Warszawie (UTC+1).
const DZIS = new Date('2026-12-11T11:00:00Z');

type M = { status: MeczStatus; zaplanowanyAt?: string; faza: 'liga'; kolejka?: number };
const m = (kolejka: number, status: MeczStatus, zaplanowanyAt?: string): M =>
  ({ kolejka, status, zaplanowanyAt, faza: 'liga' });

const LIGA = { dataStartu: '2026-08-01', dataKonca: '2027-05-29' };
const TURNIEJ = { dataStartu: '2026-12-19' };

describe('co jest ligą: czas trwania, nie system gry (2026-12-25)', () => {
  it('jeden dzień, weekend i tydzień to turniej', () => {
    expect(czyLiga(TURNIEJ)).toBe(false);
    expect(czyLiga({ dataStartu: '2026-12-19', dataKonca: '2026-12-20' })).toBe(false);
    expect(czyLiga({ dataStartu: '2026-12-14', dataKonca: '2026-12-20' })).toBe(false);
  });

  it('dłużej niż tydzień to liga', () => {
    expect(czyLiga({ dataStartu: '2026-12-14', dataKonca: '2026-12-21' })).toBe(true);
    expect(czyLiga(LIGA)).toBe(true);
  });

  it('jednodniowy „każdy z każdym” (Lipnica) nie jest ligą, sezon z play-offami jest', () => {
    const lipnica = { ...TURNIEJ, format: 'liga' as const };
    const sezon = { ...LIGA, format: 'grupy_puchar' as const };
    expect(czyLiga(lipnica)).toBe(false);
    expect(czyLiga(sezon)).toBe(true);
    expect(stanTurnieju({ ...lipnica, status: 'trwa' }, [], DZIS).label).toBe('Trwa');
  });
});

describe('słowo i adres', () => {
  it('liga mówi „liga” i mieszka pod /ligi', () => {
    expect(sekcjaTurnieju(LIGA)).toBe('ligi');
    expect(sciezkaTurnieju('ekstraliga-zabrze', LIGA)).toBe('/ligi/ekstraliga-zabrze');
    expect(slowoTurnieju(LIGA).biernik).toBe('ligę');
    expect(slowoTurnieju(LIGA).ten).toBe('Ta liga');
  });

  it('reszta zostaje turniejem', () => {
    expect(sciezkaTurnieju('x', TURNIEJ)).toBe('/turnieje/x');
    expect(sciezkaTurnieju('x', undefined)).toBe('/turnieje/x');
    expect(slowoTurnieju(TURNIEJ).dopelniacz).toBe('turnieju');
  });

  it('link do udostępnienia ma właściwą sekcję', () => {
    expect(linkDoTurnieju('abc', 'https://bojo.pl', LIGA)).toBe('https://bojo.pl/ligi/abc');
    expect(linkDoTurnieju('abc', 'https://bojo.pl')).toBe('https://bojo.pl/turnieje/abc');
  });

  it('tekst udostępnienia ligi nie mówi „turniej”', () => {
    const tekst = doUdostepnieniaTurnieju({ nazwa: 'Ekstraliga', ...LIGA }, 'https://bojo.pl/ligi/ekstraliga').title;
    expect(tekst).toContain('liga w Bojo');
    expect(tekst).not.toMatch(/turniej/i);
  });

  it('zakładka „O Bojo” w lidze mówi o lidze', () => {
    expect(naglowekTurniejWiecej(LIGA)).toMatch(/^Ta liga/);
    expect(naglowekTurniejWiecej(TURNIEJ)).toMatch(/^Ten turniej/);
  });
});

describe('karta ligi', () => {
  it('miesiące sezonu', () => {
    expect(etykietaSezonu(LIGA)).toBe('sie 2026 - maj 2027');
    expect(etykietaSezonu({ dataStartu: '2026-11-16', dataKonca: '2026-12-28' })).toBe('lis - gru 2026');
    expect(etykietaSezonu({ dataStartu: '2026-11-02', dataKonca: '2026-11-30' })).toBe('lis 2026');
  });

  it('kolejka, następny dzień gry i rozegrane; zaległy mecz niczego nie cofa', () => {
    expect(podsumujSezon([
      m(1, 'zakonczony', '2026-11-29T10:00:00Z'),
      m(2, 'zaplanowany', '2026-12-06T10:00:00Z'),
      m(2, 'walkower', '2026-12-06T12:00:00Z'),
      m(3, 'zaplanowany', '2026-12-13T10:00:00Z'),
      m(4, 'zaplanowany'),
    ], DZIS)).toEqual({ kolejka: 3, kolejek: 4, nastepnyDzien: '2026-12-13', rozegrane: 2, wszystkie: 5 });
  });

  it('mecz na żywo: gra się dziś; bez terminarza nie ma czego pokazać', () => {
    expect(podsumujSezon([m(1, 'trwa', '2026-12-11T10:00:00Z'), m(2, 'zaplanowany', '2026-12-18T10:00:00Z')], DZIS)?.nastepnyDzien)
      .toBe('2026-12-11');
    expect(podsumujSezon([], DZIS)).toBeUndefined();
  });
});

describe('zaległe i bez terminu', () => {
  it('zaległy to niezagrany mecz z dniem przed dzisiejszym', () => {
    expect(czyZalegly(m(1, 'zaplanowany', '2026-12-10T18:00:00Z'), DZIS)).toBe(true);
    // Dziś wieczorem: jeszcze nie zaległy.
    expect(czyZalegly(m(1, 'zaplanowany', '2026-12-11T19:00:00Z'), DZIS)).toBe(false);
    expect(czyZalegly(m(1, 'zakonczony', '2026-12-10T18:00:00Z'), DZIS)).toBe(false);
    expect(czyZalegly(m(1, 'zaplanowany'), DZIS)).toBe(false);
  });

  it('bez terminu to niezagrany mecz bez daty', () => {
    expect(czyBezTerminu(m(1, 'zaplanowany'))).toBe(true);
    expect(czyBezTerminu(m(1, 'zaplanowany', '2026-12-10T18:00:00Z'))).toBe(false);
  });
});

describe('kolejki', () => {
  const sezon = [
    m(1, 'zakonczony', '2026-11-29T10:00:00Z'),
    m(2, 'zaplanowany', '2026-12-06T10:00:00Z'), // przełożony, zaległy
    m(2, 'zakonczony', '2026-12-06T12:00:00Z'),
    m(3, 'zaplanowany', '2026-12-13T10:00:00Z'),
    m(3, 'zaplanowany', '2026-12-14T10:00:00Z'),
    m(4, 'zaplanowany'),
  ];

  it('lista kolejek rosnąco, bez powtórzeń', () => {
    expect(kolejkiLigi(sezon)).toEqual([1, 2, 3, 4]);
  });

  it('zaległy mecz nie zatrzymuje ligi na starej kolejce', () => {
    expect(biezacaKolejka(sezon, DZIS)).toBe(3);
  });

  it('mecz na żywo wygrywa', () => {
    expect(biezacaKolejka([...sezon, m(2, 'trwa', '2026-12-11T10:00:00Z')], DZIS)).toBe(2);
  });

  it('po sezonie: ostatnia kolejka z wynikiem', () => {
    expect(biezacaKolejka([m(1, 'zakonczony', '2026-11-01T10:00:00Z'), m(2, 'walkower', '2026-11-08T10:00:00Z')], DZIS)).toBe(2);
  });

  it('zakres dat kolejki', () => {
    expect(zakresKolejki([{ zaplanowanyAt: '2026-12-13T10:00:00Z' }])).toBe('13 grudnia');
    expect(zakresKolejki([{ zaplanowanyAt: '2026-12-14T10:00:00Z' }, { zaplanowanyAt: '2026-12-13T10:00:00Z' }])).toBe('13-14 grudnia');
    expect(zakresKolejki([{ zaplanowanyAt: '2027-02-28T10:00:00Z' }, { zaplanowanyAt: '2027-03-02T10:00:00Z' }])).toBe('28 lutego - 2 marca');
    expect(zakresKolejki([{ zaplanowanyAt: undefined }])).toBeUndefined();
  });

  it('status ligi: „Sezon trwa” i najbliższa kolejka', () => {
    const stan = stanTurnieju({ format: 'liga' as const, status: 'trwa', dataStartu: '2026-09-06', dataKonca: '2027-05-30' }, sezon, DZIS);
    expect(stan.label).toBe('Sezon trwa');
    expect(stan.szczegol).toMatch(/^Kolejka 3 /);
  });
});

describe('kolejki tylko w lidze na wiele dni', () => {
  it('jednodniowy turniej każdy z każdym nie jest sezonem (Lipnica, 19.12)', () => {
    // 8:45 i 16:30 w Warszawie: ten sam dzień, choć różne godziny UTC.
    expect(ligaWieleDni([
      m(1, 'zaplanowany', '2026-12-19T07:45:00Z'),
      m(15, 'zaplanowany', '2026-12-19T15:30:00Z'),
      m(15, 'zaplanowany'),
    ])).toBe(false);
  });

  it('mecze w różne dni to sezon', () => {
    expect(ligaWieleDni([
      m(1, 'zakonczony', '2026-11-29T10:00:00Z'),
      m(2, 'zaplanowany', '2026-12-06T10:00:00Z'),
    ])).toBe(true);
  });

  it('północ liczy się po polsku, nie w UTC', () => {
    // 23:30 UTC 18.12 to już 19.12 w Warszawie.
    expect(ligaWieleDni([
      m(1, 'zaplanowany', '2026-12-18T23:30:00Z'),
      m(2, 'zaplanowany', '2026-12-19T15:00:00Z'),
    ])).toBe(false);
  });
});
