import { describe, it, expect } from 'vitest';
import { turniejeNaMojeMecze, turniejNaMojeMecze, MARKER_PROBY, type MojTurniej, type RolaWTurnieju } from '@/lib/turnieje';
import type { Turniej } from '@/types';

// „Twoje turnieje” na /moje-gry (2026-11-22): co trafia na konto, a co nie.

const t = (id: string, n: Partial<Turniej>, rola: RolaWTurnieju = 'grasz'): MojTurniej => ({
  turniej: { id, nazwa: id, status: 'zapisy', dataStartu: '2026-11-28', opis: '', ...n } as Turniej,
  rola,
});

describe('turniejeNaMojeMecze', () => {
  const dzis = '2026-11-22';

  it('zostawia nadchodzące i trwające, w których grasz albo które obserwujesz', () => {
    const wynik = turniejeNaMojeMecze([
      t('a', {}),
      t('b', { status: 'trwa', dataStartu: '2026-11-22' }, 'obserwujesz'),
    ], dzis);
    expect(wynik.map((m) => m.turniej.id)).toEqual(['a', 'b']);
  });

  it('próbę pokazuje tylko grającemu w jej drużynie', () => {
    const wynik = turniejeNaMojeMecze([
      t('proba-gram', { opis: `${MARKER_PROBY} kopia` }, 'grasz'),
      t('proba-obs', { opis: `${MARKER_PROBY} kopia` }, 'obserwujesz'),
    ], dzis);
    expect(wynik.map((m) => m.turniej.id)).toEqual(['proba-gram']);
  });

  it('chowa próbę organizatora i odwołany', () => {
    const wynik = turniejeNaMojeMecze([
      t('proba', { opis: `${MARKER_PROBY} kopia` }, 'organizujesz'),
      t('odw', { status: 'odwolany' }),
    ], dzis);
    expect(wynik).toEqual([]);
  });

  it('zakończony zostaje 3 dni, potem znika', () => {
    const wynik = turniejeNaMojeMecze([
      t('swiezy', { status: 'zakonczony', dataStartu: '2026-11-19' }),
      t('stary', { status: 'zakonczony', dataStartu: '2026-11-18' }),
    ], dzis);
    expect(wynik.map((m) => m.turniej.id)).toEqual(['swiezy']);
  });

  it('szkic widzi tylko ten, kto go przygotowuje', () => {
    const wynik = turniejeNaMojeMecze([
      t('moj', { status: 'szkic' }, 'organizujesz'),
      t('wspol', { status: 'szkic' }, 'wspolorganizujesz'),
      t('cudzy', { status: 'szkic' }, 'obserwujesz'),
    ], dzis);
    expect(wynik.map((m) => m.turniej.id)).toEqual(['moj', 'wspol']);
  });
});

describe('turniejNaMojeMecze', () => {
  const dzis = '2026-12-05';

  it('bierze najbliższy od dziś, a dzisiejszy wygrywa z późniejszymi', () => {
    const lista = [
      t('wczoraj', { status: 'zakonczony', dataStartu: '2026-12-04' }),
      t('dzis', { status: 'trwa', dataStartu: '2026-12-05' }, 'wspolorganizujesz'),
      t('grudzien', { dataStartu: '2026-12-19' }),
      t('styczen', { dataStartu: '2027-01-06' }, 'organizujesz'),
    ];
    expect(turniejNaMojeMecze(lista, dzis)?.turniej.id).toBe('dzis');
  });

  it('gdy wszystkie już były, pokazuje najświeższy zakończony', () => {
    const lista = [
      t('stary', { status: 'zakonczony', dataStartu: '2026-12-02' }),
      t('swiezy', { status: 'zakonczony', dataStartu: '2026-12-04' }),
    ];
    expect(turniejNaMojeMecze(lista, dzis)?.turniej.id).toBe('swiezy');
  });

  it('pusta lista daje null', () => {
    expect(turniejNaMojeMecze([], dzis)).toBeNull();
  });
});
