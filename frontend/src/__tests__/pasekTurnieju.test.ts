import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
import { kartyPaska, kluczUkrycia, type TurniejNaPasku } from '@/lib/pasekTurnieju';

const baza: TurniejNaPasku = {
  id: 't1', nazwa: 'Gramy dla Marysi', miasto: 'Luboń', status: 'trwa',
  dataStartu: '2026-11-28', godzinaStartu: '10:00',
  mojaDruzynaId: null, mojaDruzynaNazwa: null,
  naZywo: null, nastepnyAt: null, nastepnyBoisko: null, nastepnyRywal: null,
};

describe('baner „turnieje dziś” (migracja 199, układ 2026-12-05)', () => {
  it('bez turniejów nie ma banera', () => {
    expect(kartyPaska([])).toEqual([]);
  });

  it('obcy: pełna nazwa, „Dziś · na żywo”, wyniki jako główny, „Twoja drużyna” na wybór drużyny', () => {
    const [k] = kartyPaska([baza]);
    expect(k.nazwa).toBe('Gramy dla Marysi');
    expect(k.trwa).toBe(true);
    expect(k.meta).toBe('Dziś · na żywo');
    expect(k.linkWyniki).toBe('/turnieje/t1');
    expect(k.linkDruzyna).toBe('/turnieje/t1/jestem');
    expect(k.mojaDruzyna).toBe(false);
  });

  it('wynik meczu w toku trafia do górnego rzędu', () => {
    expect(kartyPaska([{ ...baza, naZywo: 'Orły 2:1 Sokoły' }])[0].meta).toBe('Na żywo · Orły 2:1 Sokoły');
  });

  it('turniej, który dopiero dziś startuje, nie udaje „na żywo”: godzina startu', () => {
    const [k] = kartyPaska([{ ...baza, status: 'zamkniete_zapisy' }]);
    expect(k.trwa).toBe(false);
    expect(k.meta).toBe('Dziś · start 10:00');
    expect(kartyPaska([{ ...baza, status: 'zapisy', godzinaStartu: null }])[0].meta).toBe('Dziś');
  });

  it('zawodnik: najbliższy mecz w czasie polskim, „Twoja drużyna” główna i prowadzi do drużyny', () => {
    const [k] = kartyPaska([{
      ...baza, mojaDruzynaId: 'd1', mojaDruzynaNazwa: 'Orły',
      // 13:20 UTC = 14:20 w Warszawie (listopad, CET)
      nastepnyAt: '2026-11-28T13:20:00+00:00', nastepnyBoisko: 'Boisko 2', nastepnyRywal: 'Sokoły',
      naZywo: 'Inne 0:0 Mecz',
    }]);
    expect(k.meta).toBe('Twój mecz 14:20 · Boisko 2');
    expect(k.mojaDruzyna).toBe(true);
    expect(k.linkDruzyna).toBe('/turnieje/t1/druzyna/d1');
    expect(k.linkWyniki).toBe('/turnieje/t1');
  });

  it('rozegrany dziś: nie udaje „na żywo”, mówi o wynikach (migracja 212)', () => {
    const [k] = kartyPaska([{ ...baza, status: 'zakonczony', naZywo: null }]);
    expect(k.trwa).toBe(false);
    expect(k.zakonczony).toBe(true);
    expect(k.meta).toBe('Zakończony · wyniki i podium');
    // Zawodnik też: po ostatnim meczu nie ma już „Twój mecz 14:20”.
    expect(kartyPaska([{ ...baza, status: 'zakonczony', mojaDruzynaId: 'd1', nastepnyAt: null }])[0].meta)
      .toBe('Zakończony · wyniki i podium');
  });

  it('kilka naraz: karta na turniej z licznikiem „1 z 3”; ukryte krzyżykiem odpadają', () => {
    const lista = [baza, { ...baza, id: 't2', nazwa: 'Puchar Wiosny' }, { ...baza, id: 't3' }];
    expect(kartyPaska(lista).map((k) => k.meta)).toEqual(['Dziś · 1 z 3', 'Dziś · 2 z 3', 'Dziś · 3 z 3']);
    const po = kartyPaska(lista, new Set(['t1', 't3']));
    expect(po.map((k) => k.nazwa)).toEqual(['Puchar Wiosny']);
    expect(po[0].meta).toBe('Dziś · na żywo');
  });

  it('ukrycie jest na jeden dzień, per turniej', () => {
    expect(kluczUkrycia('t1', '2026-11-28')).not.toBe(kluczUkrycia('t1', '2026-11-29'));
    expect(kluczUkrycia('t1', '2026-11-28')).not.toBe(kluczUkrycia('t2', '2026-11-28'));
  });
});
