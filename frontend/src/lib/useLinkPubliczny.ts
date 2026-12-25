'use client';

// Link do pokazania ludziom (2026-12-24, prośba właścicieli): kategoria cyklu
// (223) pod „Udostępnij” i kodami QR prowadzi domyślnie na wspólną stronę
// imprezy, a stamtąd wybiera się turniej. Turniej bez cyklu: jego własna strona.
// Ekran na telewizor, „znajdź swoją drużynę” i wyniki zostają przy kategorii:
// kto je skanuje, jest już na tym jednym turnieju.
import { useEffect, useState } from 'react';
import { getCykle, linkDoCyklu } from './turniejCykle';
import { linkDoTurnieju } from './turniejShare';
import type { Turniej, TurniejCykl } from '@/types';

const znane = new Map<string, TurniejCykl>();

export interface LinkPubliczny {
  link: string;
  /** Nazwa tego, dokąd prowadzi link: impreza albo turniej. */
  nazwa: string;
  cykl: TurniejCykl | null;
  /** false, dopóki nie wiadomo, czy link nie zmieni się na wspólny. */
  gotowy: boolean;
}

export function useLinkPubliczny(turniej: Pick<Turniej, 'nazwa' | 'cyklId' | 'dataStartu' | 'dataKonca'> | null, adres: string): LinkPubliczny {
  const cyklId = turniej?.cyklId;
  // Wynik razem z id, żeby po zmianie turnieju nie został cudzy cykl.
  const [pobrany, setPobrany] = useState<{ id: string; cykl: TurniejCykl | null } | null>(null);
  useEffect(() => {
    if (!cyklId || znane.has(cyklId)) return;
    let aktualne = true;
    getCykle([cyklId])
      .then(([c]) => { if (c) znane.set(cyklId, c); if (aktualne) setPobrany({ id: cyklId, cykl: c ?? null }); })
      // Bez cyklu link do samej kategorii dalej działa.
      .catch(() => { if (aktualne) setPobrany({ id: cyklId, cykl: null }); });
    return () => { aktualne = false; };
  }, [cyklId]);

  const zPobranego = pobrany && pobrany.id === cyklId ? pobrany.cykl : null;
  const cykl = cyklId ? znane.get(cyklId) ?? zPobranego : null;
  return {
    link: cykl ? linkDoCyklu(cykl.slug) : linkDoTurnieju(adres, undefined, turniej),
    nazwa: cykl?.nazwa ?? turniej?.nazwa ?? '',
    cykl,
    gotowy: !cyklId || !!cykl || pobrany?.id === cyklId,
  };
}
