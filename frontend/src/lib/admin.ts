import { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { useAuth } from './auth';
import { kluczTurnieju, zPamieci, zapamietaj } from './turniejPamiec';
import { czytajPamiec, zapiszPamiec, usePrzedMalowaniem } from './pamiecEkranu';

// Jedno zapytanie na konto, nie na komponent (2026-12-07): na ekranie turnieju
// `useAdmin` wołały naraz strona i ramka, a po każdym przejściu między
// zakładkami jeszcze raz. Rola admina nie zmienia się w trakcie wizyty.
const wLocie = new Map<string, Promise<boolean>>();

function czyAdmin(userId: string): Promise<boolean> {
  let p = wLocie.get(userId);
  if (!p) {
    p = Promise.resolve(
      supabase.from('profiles').select('is_admin').eq('id', userId).maybeSingle(),
    ).then(
      ({ data }) => {
        const jest = zapamietaj(kluczTurnieju.admin(userId), (data?.is_admin as boolean | undefined) ?? false);
        zapiszPamiec(`admin:${userId}`, jest);
        return jest;
      },
      () => false,
    );
    wLocie.set(userId, p);
    void p.finally(() => wLocie.delete(userId));
  }
  return p;
}

export function useAdmin(): boolean {
  return useAdminStan() ?? false;
}

/**
 * Like `useAdmin`, but `undefined` while the answer is not known yet, so a
 * screen that looks different for an admin can wait under its loading screen
 * instead of redrawing itself once the role arrives (`/turnieje`: the extra
 * "Wszystkie" tab used to appear late and switch the selected tab). The
 * answer is also kept in `lib/pamiecEkranu.ts`, so a reload does not wait.
 */
export function useAdminStan(): boolean | undefined {
  const { user, loading } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | undefined>(() => (user ? zPamieci<boolean>(kluczTurnieju.admin(user.id)) : undefined));
  usePrzedMalowaniem(() => {
    if (!user || isAdmin !== undefined) return;
    const zapis = czytajPamiec<boolean>(`admin:${user.id}`);
    if (zapis !== undefined) setIsAdmin(zapis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (!user) { if (!loading) setIsAdmin(false); return; }
    const znane = zPamieci<boolean>(kluczTurnieju.admin(user.id));
    if (znane !== undefined) { setIsAdmin(znane); return; }
    let aktualne = true;
    void czyAdmin(user.id).then((w) => { if (aktualne) setIsAdmin(w); });
    return () => { aktualne = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, loading]);

  return isAdmin;
}
