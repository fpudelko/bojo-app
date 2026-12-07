import { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { useAuth } from './auth';
import { kluczTurnieju, zPamieci, zapamietaj } from './turniejPamiec';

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
      ({ data }) => zapamietaj(kluczTurnieju.admin(userId), (data?.is_admin as boolean | undefined) ?? false),
      () => false,
    );
    wLocie.set(userId, p);
    void p.finally(() => wLocie.delete(userId));
  }
  return p;
}

export function useAdmin(): boolean {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(() => (user ? zPamieci<boolean>(kluczTurnieju.admin(user.id)) ?? false : false));

  useEffect(() => {
    if (!user) { setIsAdmin(false); return; }
    const znane = zPamieci<boolean>(kluczTurnieju.admin(user.id));
    if (znane !== undefined) { setIsAdmin(znane); return; }
    let aktualne = true;
    void czyAdmin(user.id).then((w) => { if (aktualne) setIsAdmin(w); });
    return () => { aktualne = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  return isAdmin;
}
