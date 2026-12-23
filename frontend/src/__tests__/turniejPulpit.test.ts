import { describe, it, expect } from 'vitest';
import {
  brakiWpisowego, meczNaTymSamymBoisku, postepTurnieju, meczeDoWpisania, mozeRozpoczacTurniej,
} from '@/lib/turniejPulpit';
import type { TurniejMecz } from '@/types';

// Pulpit organizatora liczy stan dnia turnieju — jedynego stanu w tym module,
// którego nie da się obejrzeć bez czekania na sobotę. Dlatego „teraz" jest
// argumentem, a nie `new Date()` w środku.

const druzyna = (status: string, oplacone = false) =>
  ({ status, wpisoweOplaconeAt: oplacone ? '2026-10-01T10:00:00Z' : undefined }) as never;

const mecz = (n: Partial<TurniejMecz> = {}): TurniejMecz => ({
  id: `m${n.numer ?? 1}`, turniejId: 't1', numer: n.numer ?? 1, faza: 'grupa',
  status: 'zaplanowany', wynikA: 0, wynikB: 0, wynikRecznie: false,
  druzynaAId: 'dA', druzynaBId: 'dB',
  createdAt: '2026-10-01T08:00:00Z', ...n,
} as TurniejMecz);

describe('brakiWpisowego', () => {
  const turniej = { wpisoweGrosze: 10000 };

  it('wpisowe i BLIK pokazują się TYLKO przy płatnym turnieju', () => {
    const darmowy = brakiWpisowego({ wpisoweGrosze: 0 }, [druzyna('przyjeta')], false);
    expect(darmowy.find((x) => x.klucz === 'wpisowe')).toBeUndefined();
    expect(darmowy.find((x) => x.klucz === 'blik')).toBeUndefined();
  });

  it('wpisowe liczy się względem PRZYJĘTYCH drużyn', () => {
    const p = brakiWpisowego(
      turniej,
      [druzyna('przyjeta', true), druzyna('przyjeta'), druzyna('zgloszona', true)],
      true,
    );
    expect(p.find((x) => x.klucz === 'wpisowe')?.tekst).toBe('Wpisowe opłacone: 1 z 2');
    expect(p.find((x) => x.klucz === 'wpisowe')?.stan).toBe('uwaga');
  });

  it('bez przyjętych drużyn nie pisze „0 z 0 opłaciło”', () => {
    const p = brakiWpisowego(turniej, [druzyna('zgloszona')], true);
    expect(p.find((x) => x.klucz === 'wpisowe')?.tekst).toBe('Wpisowe: nie ma jeszcze przyjętych drużyn');
  });

  it('brak numeru BLIK mówi, co z tego wynika dla kapitanów', () => {
    const p = brakiWpisowego(turniej, [druzyna('przyjeta')], false);
    expect(p.find((x) => x.klucz === 'blik')?.stan).toBe('brak');
    expect(p.find((x) => x.klucz === 'blik')?.tekst).toContain('kapitanowie');
  });
});

describe('postepTurnieju', () => {
  it('liczy wynik i walkower jako rozegrane, odwołanych nie liczy wcale', () => {
    const mecze = [
      mecz({ numer: 1, status: 'zakonczony' }),
      mecz({ numer: 2, status: 'walkower' }),
      mecz({ numer: 3, status: 'trwa' }),
      mecz({ numer: 4, status: 'zaplanowany' }),
      mecz({ numer: 5, status: 'odwolany' }),
    ];
    expect(postepTurnieju(mecze)).toEqual({ rozegrane: 2, wszystkie: 4 });
  });
});

describe('meczeDoWpisania', () => {
  it('najpierw mecze w toku, potem po numerze, bez meczów czekających na drużynę', () => {
    const mecze = [
      mecz({ numer: 3, status: 'zaplanowany' }),
      mecz({ numer: 1, status: 'zakonczony' }),
      mecz({ numer: 4, status: 'trwa' }),
      mecz({ numer: 2, status: 'zaplanowany' }),
      mecz({ numer: 5, status: 'zaplanowany', druzynaBId: undefined }),
    ];
    expect(meczeDoWpisania(mecze).map((m) => m.numer)).toEqual([4, 2, 3]);
  });

  it('godzina w terminarzu nie zmienia kolejności', () => {
    const mecze = [
      mecz({ numer: 2, status: 'zaplanowany', zaplanowanyAt: '2026-10-18T09:00:00Z' }),
      mecz({ numer: 1, status: 'zaplanowany', zaplanowanyAt: '2026-10-18T15:00:00Z' }),
    ];
    expect(meczeDoWpisania(mecze).map((m) => m.numer)).toEqual([1, 2]);
  });
});

describe('mozeRozpoczacTurniej', () => {
  it('wymaga terminarza', () => {
    expect(mozeRozpoczacTurniej({ status: 'zamkniete_zapisy' }, [])).toBe(false);
    expect(mozeRozpoczacTurniej({ status: 'zamkniete_zapisy' }, [{}])).toBe(true);
    expect(mozeRozpoczacTurniej({ status: 'zapisy' }, [{}])).toBe(true);
  });

  it('nie proponuje startu turnieju, który trwa, skończył się albo jest szkicem', () => {
    for (const status of ['szkic', 'trwa', 'zakonczony', 'odwolany'] as const) {
      expect(mozeRozpoczacTurniej({ status }, [{}])).toBe(false);
    }
  });
});

describe('meczNaTymSamymBoisku', () => {
  const trwa = mecz({ numer: 1, status: 'trwa', arenaId: 'a1' });
  it('jedno boisko: każdy trwający mecz je zajmuje, także bez wpisanego boiska', () => {
    expect(meczNaTymSamymBoisku(mecz({ numer: 2 }), [trwa], 1)?.numer).toBe(1);
  });
  it('kilka boisk: tylko mecz na tym samym; ten sam mecz i nieznane boisko nie blokują', () => {
    expect(meczNaTymSamymBoisku(mecz({ numer: 2, arenaId: 'a1' }), [trwa], 3)?.numer).toBe(1);
    expect(meczNaTymSamymBoisku(mecz({ numer: 2, arenaId: 'a2' }), [trwa], 3)).toBeUndefined();
    expect(meczNaTymSamymBoisku(mecz({ numer: 2 }), [trwa], 3)).toBeUndefined();
    expect(meczNaTymSamymBoisku(trwa, [trwa], 1)).toBeUndefined();
  });
});
