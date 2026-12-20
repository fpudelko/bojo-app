import { describe, it, expect, vi, beforeEach } from 'vitest';

// Każde zapytanie to łańcuch, który na końcu daje wynik ustawiony per tabela.
const { wyniki, wywolania, fromMock } = vi.hoisted(() => {
  const wyniki: Record<string, unknown> = {};
  const wywolania: Record<string, Array<[string, unknown[]]>> = {};
  const fromMock = vi.fn((tabela: string) => {
    wywolania[tabela] = [];
    const lancuch: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'neq', 'lt', 'order', 'limit', 'is', 'gte']) {
      lancuch[m] = (...args: unknown[]) => { wywolania[tabela].push([m, args]); return lancuch; };
    }
    lancuch.then = (ok: (v: unknown) => unknown) => Promise.resolve(wyniki[tabela]).then(ok);
    return lancuch;
  });
  return { wyniki, wywolania, fromMock };
});

vi.mock('@/lib/supabase', () => ({ supabase: { from: fromMock } }));

import { poprzedniSklad } from '@/lib/playerInvites';

const mecz = { id: 'teraz', organizerId: 'org', sport: 'piłka nożna', date: '2026-12-22', groupId: undefined };

beforeEach(() => {
  vi.clearAllMocks();
  wyniki.events = { data: [{ id: 'wczesniej' }], error: null };
  wyniki.event_participants = {
    data: [
      { user_id: 'a', is_guest: false, is_reserve: false, pending_approval: false, rsvp: 'yes' },
      { user_id: 'b', is_guest: false, is_reserve: false, pending_approval: false, rsvp: 'yes' },
      { user_id: 'c', is_guest: false, is_reserve: true, pending_approval: false, rsvp: 'yes' },
      { user_id: null, is_guest: true, is_reserve: false, pending_approval: false, rsvp: 'yes' },
      { user_id: 'org', is_guest: false, is_reserve: false, pending_approval: false, rsvp: 'yes' },
      { user_id: 'd', is_guest: false, is_reserve: false, pending_approval: false, rsvp: 'yes' },
    ],
    error: null,
  };
  wyniki.event_player_invites = { data: [{ id: 'i1', event_id: 'teraz', user_id: 'd', created_at: 'x' }], error: null };
});

describe('poprzedniSklad (B4)', () => {
  it('bierze graczy z kontem z poprzedniego meczu, bez już zapisanych i już zaproszonych', async () => {
    const w = await poprzedniSklad(mecz, ['b']);
    expect(w).toEqual({ eventId: 'wczesniej', userIds: ['a'] });
  });

  it('szuka wcześniejszego meczu tego organizatora w tym samym sporcie', async () => {
    await poprzedniSklad(mecz, []);
    const filtry = wywolania.events.map(([m, a]) => `${m}:${a.join(',')}`);
    expect(filtry).toEqual(expect.arrayContaining([
      'eq:organizer_id,org', 'eq:sport,piłka nożna', 'lt:event_date,2026-12-22', 'neq:status,cancelled',
    ]));
    expect(filtry.some((f) => f.startsWith('eq:group_id'))).toBe(false);
  });

  it('przy meczu ekipy zawęża do meczów tej ekipy', async () => {
    await poprzedniSklad({ ...mecz, groupId: 'g1' }, []);
    expect(wywolania.events.map(([m, a]) => `${m}:${a.join(',')}`)).toContain('eq:group_id,g1');
  });

  it('bez poprzedniego meczu zwraca null', async () => {
    wyniki.events = { data: [], error: null };
    expect(await poprzedniSklad(mecz, [])).toBeNull();
  });
});
