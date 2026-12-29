'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { isUuid } from '@/lib/utils';
import { pobierzSparing, useSparingi, type StronaSparingu } from '@/lib/sparingi';

/** `undefined` while loading, `null` when there is nothing to show this person. */
export function useStronaSparingu(id: string) {
  const { user, loading } = useAuth();
  const widzi = useSparingi();
  const [strona, setStrona] = useState<StronaSparingu | null | undefined>();
  const [blad, setBlad] = useState<string | null>(null);

  const odswiez = useCallback(async () => {
    try {
      setStrona(isUuid(id) ? await pobierzSparing(id) : null);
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

  return { strona, blad, odswiez };
}
