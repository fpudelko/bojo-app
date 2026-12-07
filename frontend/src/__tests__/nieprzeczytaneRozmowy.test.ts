import { describe, it, expect, vi, beforeEach } from 'vitest';

// Plakietka „Rozmowy" liczona w bazie (migracja `206`). Testy pilnują trzech
// rzeczy, których baza nie sprawdzi sama: jakie znaczniki klient wysyła, jak
// czyta odpowiedź i że baza bez `206` nie gasi plakietki.

const { rpcMock, pobierzRozmowyMeczow } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  pobierzRozmowyMeczow: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({ supabase: { rpc: rpcMock } }));
vi.mock('@/lib/comments', () => ({ wszystkieRozmowyMeczow: pobierzRozmowyMeczow }));
vi.mock('@/lib/groupPosts', () => ({ wszystkieRozmowyGrup: async () => [] }));
vi.mock('@/lib/dm', () => ({ wszystkieRozmowyDm: async () => [] }));

import { znacznikiWidziano, zWierszyBazy, pobierzNieprzeczytaneRozmowy } from '@/lib/rozmowy';

function pamiec(wpisy: Record<string, string>) {
  const klucze = Object.keys(wpisy);
  return { length: klucze.length, key: (i: number) => klucze[i] ?? null, getItem: (k: string) => wpisy[k] ?? null };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe('znacznikiWidziano', () => {
  it('bierze znaczniki meczów, ekip i rozmów prywatnych pod ich własnymi kluczami', () => {
    const wynik = znacznikiWidziano(pamiec({
      'bojo:rozmowa-widziano:e1': '2026-12-01T10:00:00.000Z',
      'bojo:tablica-widziano:g1': '2026-12-02T10:00:00.000Z',
      'bojo:rozmowa-widziano:dm:a:b': '2026-12-03T10:00:00.000Z',
      'bojo:goscie-cta-widziano:e1': '2026-12-04T10:00:00.000Z',
      'inny-klucz': 'x',
    }));
    expect(wynik).toEqual({
      'bojo:rozmowa-widziano:e1': '2026-12-01T10:00:00.000Z',
      'bojo:tablica-widziano:g1': '2026-12-02T10:00:00.000Z',
      'bojo:rozmowa-widziano:dm:a:b': '2026-12-03T10:00:00.000Z',
    });
  });

  it('pomija znacznik, który nie jest datą (klient liczy go jak brak), a resztę sprowadza do ISO', () => {
    const wynik = znacznikiWidziano(pamiec({
      'bojo:rozmowa-widziano:e1': 'zepsute',
      'bojo:rozmowa-widziano:e2': '2026-12-01T11:00:00+01:00',
    }));
    expect(wynik).toEqual({ 'bojo:rozmowa-widziano:e2': '2026-12-01T10:00:00.000Z' });
  });
});

describe('zWierszyBazy', () => {
  it('układa od najświeższej i odrzuca puste oraz nieznane rodzaje', () => {
    const wynik = zWierszyBazy([
      { typ: 'mecz', id: 'e1', tytul: 'Środa', ile: 2, najnowsza: '2026-12-01T10:00:00+00:00' },
      { typ: 'dm', id: 'u2', tytul: 'Marek', ile: 1, najnowsza: '2026-12-03T10:00:00+00:00' },
      { typ: 'grupa', id: 'g1', tytul: 'Ekipa', ile: 0, najnowsza: '2026-12-04T10:00:00+00:00' },
      { typ: 'cos', id: 'x', tytul: '?', ile: 5, najnowsza: '2026-12-05T10:00:00+00:00' },
    ]);
    expect(wynik.map((w) => w.id)).toEqual(['u2', 'e1']);
  });

  it('nie wywraca się na odpowiedzi, która nie jest tablicą', () => {
    expect(zWierszyBazy(null)).toEqual([]);
  });
});

describe('pobierzNieprzeczytaneRozmowy', () => {
  it('wysyła znaczniki z localStorage i nie pyta o listę ekip', async () => {
    window.localStorage.setItem('bojo:rozmowa-widziano:e1', '2026-12-01T10:00:00.000Z');
    rpcMock.mockResolvedValue({ data: [{ typ: 'mecz', id: 'e1', tytul: 'Środa', ile: 3, najnowsza: '2026-12-02T10:00:00+00:00' }], error: null });
    const grupy = vi.fn();
    const wynik = await pobierzNieprzeczytaneRozmowy('u1', grupy);
    expect(rpcMock).toHaveBeenCalledWith('nieprzeczytane_rozmowy', {
      widziano: { 'bojo:rozmowa-widziano:e1': '2026-12-01T10:00:00.000Z' },
    });
    expect(grupy).not.toHaveBeenCalled();
    expect(wynik).toEqual([{ typ: 'mecz', id: 'e1', tytul: 'Środa', ile: 3, najnowsza: '2026-12-02T10:00:00+00:00' }]);
  });

  it('baza bez funkcji: wraca stara droga i plakietka dalej liczy', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    pobierzRozmowyMeczow.mockResolvedValue([
      { id: 'e1', tytul: 'Środa', ile: 2, najnowsza: '2026-12-02T10:00:00Z', ostatnia: 'hej', autor: 'Ala', moja: false },
      { id: 'e2', tytul: 'Piątek', ile: 0, najnowsza: '2026-12-03T10:00:00Z', ostatnia: 'ok', autor: 'Ola', moja: false },
    ]);
    const grupy = vi.fn().mockResolvedValue([]);
    const wynik = await pobierzNieprzeczytaneRozmowy('u1', grupy);
    expect(grupy).toHaveBeenCalledOnce();
    expect(wynik).toEqual([{ typ: 'mecz', id: 'e1', tytul: 'Środa', ile: 2, najnowsza: '2026-12-02T10:00:00Z' }]);
  });
});
