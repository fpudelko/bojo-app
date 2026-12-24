import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import WierszMeczu from '@/components/turnieje/WierszMeczu';
import KartaMeczu from '@/components/turnieje/KartaMeczu';
import KartaDruzyny from '@/components/turnieje/KartaDruzyny';
import ZasadyGry, { DOMYSLNE_ZASADY } from '@/components/turnieje/ZasadyGry';
import { czasGryMeczu } from '@/lib/zegarMeczu';
import { centrumTurnieju, meczeTejSamejGodziny } from '@/lib/turniejPulpit';
import type { TurniejDruzyna, TurniejMecz } from '@/types';

// Turniej bez wyników i czas gry ustawiany na meczu (migracja 201). Turniej
// dzieci w Luboniu (5.12.2026) gra bez liczenia wyników, a tury grają różnie
// długo (11 i 12 min). Wynik 0:0 leży w bazie, bo kolumny są NOT NULL, więc
// każde miejsce, które go rysuje, musi go świadomie schować.

afterEach(cleanup);

const mecz = (n: Partial<TurniejMecz> = {}): TurniejMecz => ({
  id: 'm1', turniejId: 't1', numer: 1, faza: 'grupa', status: 'zakonczony',
  wynikA: 2, wynikB: 1, wynikRecznie: false, druzynaAId: 'd1', druzynaBId: 'd2', zwyciezcaId: 'd1',
  zaplanowanyAt: '2026-12-05T08:00:00Z', createdAt: '2026-11-01T08:00:00Z', updatedAt: '2026-11-01T08:00:00Z', ...n,
} as TurniejMecz);

const druzynyPoId = new Map([['d1', 'Orlik Mosina'], ['d2', 'FC Luboń']]);

describe('czasGryMeczu', () => {
  it('bierze czas z meczu, gdy jest ustawiony', () => {
    expect(czasGryMeczu({ czasGryMin: 11 }, { czasMeczuMin: 12 })).toBe(11);
  });
  it('bez czasu na meczu bierze czas turnieju', () => {
    expect(czasGryMeczu({}, { czasMeczuMin: 12 })).toBe(12);
  });
});

describe('centrumTurnieju: „trwa za długo” liczy czas TEGO meczu', () => {
  it('mecz 5-minutowy po 11 min jest przeciągnięty, choć turniej ma 12 min', () => {
    const teraz = new Date('2026-12-05T08:11:00Z');
    const m = mecz({ status: 'trwa', rozpoczetyAt: '2026-12-05T08:00:00Z', czasGryMin: 5 });
    expect(centrumTurnieju([m], teraz, { czasMeczuMin: 12 }).przeciagniete).toHaveLength(1);
    expect(centrumTurnieju([{ ...m, czasGryMin: undefined }], teraz, { czasMeczuMin: 12 }).przeciagniete).toHaveLength(0);
  });
});

describe('WierszMeczu', () => {
  const props = { href: '/x', druzynyPoId, meczePoId: new Map(), arenyPoId: new Map(), pokazBoisko: false };
  it('z wynikami pokazuje wynik', () => {
    render(<WierszMeczu mecz={mecz()} {...props} />);
    // Names stacked (second review 2026-12-10): each score next to its team.
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
  });
  it('bez wyników nie pokazuje wyniku', () => {
    render(<WierszMeczu mecz={mecz()} {...props} bezWyniku />);
    expect(screen.queryByText('2')).toBeNull();
    expect(screen.queryByText('1')).toBeNull();
  });
});

describe('KartaMeczu', () => {
  it('bez wyników nie pokazuje wyniku także w trakcie meczu', () => {
    render(<KartaMeczu mecz={mecz({ status: 'trwa' })} druzynyPoId={druzynyPoId} meczePoId={new Map()} arenyPoId={new Map()} bezWyniku />);
    expect(screen.queryByText('2:1')).toBeNull();
    expect(screen.getByText('vs')).toBeTruthy();
  });
});

describe('KartaDruzyny', () => {
  const d: TurniejDruzyna = {
    id: 'd1', turniejId: 't1', nazwa: 'Orlik Mosina', status: 'przyjeta',
    dodanaRecznie: true, liczbaZawodnikow: 5, createdAt: '2026-09-01T10:00:00Z',
  };
  it('bez wyników nie ma sekcji „Wyniki”', () => {
    render(<KartaDruzyny d={d} zalogowany czyMoja={false} onZamienWEkipe={() => {}} mecze={[mecz()]} bezWynikow
      nazwaSlotu={(m, s) => druzynyPoId.get((s === 'a' ? m.druzynaAId : m.druzynaBId) ?? '') ?? '?'} />);
    fireEvent.click(screen.getByRole('button', { name: /Pokaż mecze/ }));
    expect(screen.queryByText('Wyniki')).toBeNull();
  });
});

describe('ZasadyGry', () => {
  it('ma przełącznik „bez wyników” i wybór trybu meczów', () => {
    render(<ZasadyGry liczbaDruzyn={8} format="liga" wartosci={DOMYSLNE_ZASADY} onChange={() => {}} />);
    expect(screen.getByText('Ukryj wyniki przed kibicami')).toBeTruthy();
    expect(screen.getByText('Automatycznie wg godzin')).toBeTruthy();
  });
  it('ukryte wyniki zostawiają punktację: organizator dalej liczy tabelę (2026-12-03)', () => {
    render(<ZasadyGry liczbaDruzyn={8} format="liga" wartosci={{ ...DOMYSLNE_ZASADY, bezWynikow: true }} onChange={() => {}} />);
    expect(screen.getByText('Punkty za wygraną')).toBeTruthy();
  });
});

describe('meczeTejSamejGodziny: równoległe mecze na tablicy', () => {
  const m = (id: string, godz: string | undefined, b: string | null = 'd2') =>
    mecz({ id, status: 'zaplanowany', zaplanowanyAt: godz, druzynaBId: b ?? undefined });
  it('zbiera wszystkie mecze z tej samej godziny, bez kolejnej', () => {
    const lista = [m('a', '2026-12-05T08:00:00Z'), m('b', '2026-12-05T08:00:00.000Z'), m('c', '2026-12-05T08:00:00Z'), m('d', '2026-12-05T08:15:00Z')];
    expect(meczeTejSamejGodziny(lista, lista[0]).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
  it('pomija mecz bez drugiej drużyny i nie zgaduje bez godziny', () => {
    const lista = [m('a', '2026-12-05T08:00:00Z'), m('b', '2026-12-05T08:00:00Z', null), m('c', undefined)];
    expect(meczeTejSamejGodziny(lista, lista[0]).map((x) => x.id)).toEqual(['a']);
    expect(meczeTejSamejGodziny(lista, lista[2]).map((x) => x.id)).toEqual(['c']);
    expect(meczeTejSamejGodziny(lista, undefined)).toEqual([]);
  });
});
