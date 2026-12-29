'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { isUuid } from '@/lib/utils';
import { pobierzSklad, pobierzSparing, pobierzWpisBezKonta, useSparingi, type SkladSparingu, type StronaSparingu, type WpisBezKonta } from '@/lib/sparingi';

/** `undefined` while loading, `null` when there is nothing to show this person. */
export function useStronaSparingu(id: string) {
  const { user, loading } = useAuth();
  const widzi = useSparingi();
  const [strona, setStrona] = useState<StronaSparingu | null | undefined>();
  const [sklad, setSklad] = useState<SkladSparingu | null>(null);
  /** Squad link this person came from (`?sklad=`). */
  const [kod, setKod] = useState<string | null>(null);
  /** This phone's spot in the squad taken without an account. */
  const [wpis, setWpis] = useState<WpisBezKonta | null>(null);
  const [blad, setBlad] = useState<string | null>(null);

  const odswiez = useCallback(async () => {
    try {
      const adres = new URLSearchParams(window.location.search);
      const w = isUuid(id) ? await pobierzWpisBezKonta(id, adres.get('wpis')) : null;
      const k = adres.get('sklad') ?? w?.kod ?? null;
      const [s, moj] = isUuid(id) ? await Promise.all([pobierzSparing(id), pobierzSklad(id, k)]) : [null, null];
      setKod(k);
      setWpis(w);
      setSklad(moj);
      setStrona(s);
      setBlad(null);
    } catch {
      setBlad('Nie udało się wczytać sparingu. Sprawdź internet i odśwież stronę.');
    }
  }, [id]);

  useEffect(() => {
    if (loading || widzi === undefined) return;
    if (!widzi) { setStrona(null); return; }
    void odswiez();
  }, [loading, user?.id, widzi, odswiez]);

  return { strona, sklad, kod, wpis, blad, odswiez };
}
