import { describe, it, expect, beforeEach } from 'vitest';
import { czytajPamiec, zapiszPamiec, wyczyscPamiec, zapomnijRam, uidZSesji } from '@/lib/pamiecEkranu';

describe('pamiecEkranu', () => {
  beforeEach(() => { wyczyscPamiec(); sessionStorage.clear(); localStorage.clear(); });

  it('oddaje ostatnią wartość z pamięci, a po „przeładowaniu” z sessionStorage', () => {
    zapiszPamiec('grupy:u1', [{ id: 'g1' }]);
    expect(czytajPamiec('grupy:u1')).toEqual([{ id: 'g1' }]);
    zapomnijRam(); // as after a reload: memory gone, sessionStorage stays
    expect(czytajPamiec('grupy:u1')).toEqual([{ id: 'g1' }]);
  });

  it('wylogowanie czyści i pamięć, i zapis w karcie', () => {
    zapiszPamiec('grupy:u1', [1]);
    sessionStorage.setItem('cudzy-klucz', 'zostaje');
    wyczyscPamiec();
    expect(czytajPamiec('grupy:u1')).toBeUndefined();
    expect(sessionStorage.getItem('cudzy-klucz')).toBe('zostaje');
  });

  it('nie miesza kont: klucz z innym id nic nie oddaje', () => {
    zapiszPamiec('grupy:u1', [1]);
    expect(czytajPamiec('grupy:u2')).toBeUndefined();
  });

  it('zepsuty zapis nie wywraca ekranu', () => {
    sessionStorage.setItem('bojo:ekran:x', '{nie json');
    expect(czytajPamiec('x')).toBeUndefined();
  });

  it('uidZSesji czyta id z zapisu supabase-js bez czekania na getSession', () => {
    expect(uidZSesji()).toBeNull();
    localStorage.setItem('sb-abc-auth-token', JSON.stringify({ user: { id: 'u-123' } }));
    expect(uidZSesji()).toBe('u-123');
  });
});
