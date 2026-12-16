import { describe, it, expect } from 'vitest';
import { sciezkaTurnieju, sekcjaTurnieju, slowoTurnieju } from '@/lib/rodzajTurnieju';
import {
  biezacaKolejka, czyBezTerminu, czyZalegly, kolejkiLigi, ligaWieleDni, stanTurnieju, zakresKolejki,
} from '@/lib/turniejEtykiety';
import type { MeczStatus } from '@/types';
import { linkDoTurnieju, tekstUdostepnieniaTurnieju } from '@/lib/turniejShare';
import { naglowekTurniejWiecej } from '@/content/turniejWiecej';

// Liga to nie turniej (2026-12-11): sezon trwa miesiącami, mecze idą
// kolejkami, a część z nich przekłada się na później. Te testy pilnują
// słów, adresu i tego, którą kolejkę widz zobaczy jako pierwszą.

// 11 grudnia 2026, 12:00 w Warszawie (UTC+1).
const DZIS = new Date('2026-12-11T11:00:00Z');

type M = { status: MeczStatus; zaplanowanyAt?: string; faza: 'liga'; kolejka?: number };
const m = (kolejka: number, status: MeczStatus, zaplanowanyAt?: string): M =>
  ({ kolejka, status, zaplanowanyAt, faza: 'liga' });

describe('słowo i adres', () => {
  it('liga mówi „liga” i mieszka pod /ligi', () => {
    expect(sekcjaTurnieju('liga')).toBe('ligi');
    expect(sciezkaTurnieju('ekstraliga-zabrze', 'liga')).toBe('/ligi/ekstraliga-zabrze');
    expect(slowoTurnieju('liga').biernik).toBe('ligę');
    expect(slowoTurnieju('liga').ten).toBe('Ta liga');
  });

  it('każdy inny format zostaje turniejem', () => {
    expect(sciezkaTurnieju('x', 'grupy_puchar')).toBe('/turnieje/x');
    expect(sciezkaTurnieju('x', undefined)).toBe('/turnieje/x');
    expect(slowoTurnieju('puchar').dopelniacz).toBe('turnieju');
  });

  it('link do udostępnienia ma właściwą sekcję', () => {
    expect(linkDoTurnieju('abc', 'https://bojo.pl', 'liga')).toBe('https://bojo.pl/ligi/abc');
    expect(linkDoTurnieju('abc', 'https://bojo.pl')).toBe('https://bojo.pl/turnieje/abc');
  });

  it('tekst udostępnienia ligi nie mówi „turniej”', () => {
    const tekst = tekstUdostepnieniaTurnieju({
      nazwa: 'Ekstraliga', dataStartu: '2026-09-06', dataKonca: '2027-06-13', godzinaStartu: '10:00',
      miejsceNazwa: undefined, miasto: 'Zabrze', wpisoweGrosze: 0, format: 'liga',
    } as unknown as Parameters<typeof tekstUdostepnieniaTurnieju>[0], 'https://bojo.pl/ligi/ekstraliga');
    expect(tekst).toContain('liga w Bojo');
    expect(tekst).not.toMatch(/turniej/i);
  });

  it('zakładka „O Bojo” w lidze mówi o lidze', () => {
    expect(naglowekTurniejWiecej('liga')).toMatch(/^Ta liga/);
    expect(naglowekTurniejWiecej('puchar')).toMatch(/^Ten turniej/);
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
    const stan = stanTurnieju({ format: 'liga' as const, status: 'trwa', dataStartu: '2026-09-06' }, sezon, DZIS);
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
