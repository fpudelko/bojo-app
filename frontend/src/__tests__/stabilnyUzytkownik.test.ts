import { describe, it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { stabilnyUzytkownik } from '@/lib/stabilnyUzytkownik';

const u = (nadpisz: Partial<User> = {}): User => ({
  id: 'u1', aud: 'authenticated', app_metadata: {}, created_at: '2026-01-01',
  user_metadata: { full_name: 'Jan Kowalski' }, ...nadpisz,
} as User);

describe('stabilnyUzytkownik', () => {
  it('ten sam użytkownik o tej samej treści zostaje TYM SAMYM obiektem', () => {
    // Inaczej każdy efekt z `[user]` pobiera dane drugi raz po INITIAL_SESSION.
    const stary = u();
    expect(stabilnyUzytkownik(stary, u())).toBe(stary);
  });

  it('zmiana treści (np. imię po updateUser) daje nowy obiekt', () => {
    const nowy = u({ user_metadata: { full_name: 'Jan Nowak' } });
    expect(stabilnyUzytkownik(u(), nowy)).toBe(nowy);
  });

  it('inne konto, wylogowanie i pierwsze logowanie przechodzą wprost', () => {
    const inny = u({ id: 'u2' });
    expect(stabilnyUzytkownik(u(), inny)).toBe(inny);
    expect(stabilnyUzytkownik(u(), null)).toBeNull();
    const pierwszy = u();
    expect(stabilnyUzytkownik(null, pierwszy)).toBe(pierwszy);
  });
});
