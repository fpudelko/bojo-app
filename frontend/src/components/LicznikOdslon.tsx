'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { zrodloWejscia } from '@/lib/analytics';
import { adresBezZrodla, hostOdsylajacy, kampaniaZAdresu, type Odslona } from '@/lib/odslony';

/**
 * Liczy wejścia na strony (migracja `214`, raport w `/admin/analityka`).
 * Jedno wysłanie na zmianę adresu albo zakładki turnieju (`?tab=`), bez
 * ciasteczek i bez identyfikatora w przeglądarce (patrz `lib/odslony.ts`).
 *
 * Musi siedzieć w `<Suspense>` (layout): `useSearchParams()` poza nim wywraca
 * build produkcyjny na trasach prerenderowanych (pułapka z AGENTS.md).
 */
export default function LicznikOdslon() {
  const sciezka = usePathname();
  const zakladka = useSearchParams()?.get('tab') ?? null;
  const pierwsze = useRef(true);

  useEffect(() => {
    if (!sciezka || typeof window === 'undefined') return;
    // Testy (Playwright) i automaty nie są ludźmi; serwer odsiewa resztę po nagłówku.
    if (navigator.webdriver) return;

    const zewnetrzne = pierwsze.current;
    pierwsze.current = false;

    const cialo: Odslona = { sciezka, zakladka, szerokosc: window.innerWidth };
    if (zewnetrzne) {
      const zrodlo = zrodloWejscia(document.referrer, window.location.hostname);
      cialo.zrodlo = zrodlo;
      cialo.ref = zrodlo === 'wewnetrzne' ? null : hostOdsylajacy(document.referrer);
      cialo.kampania = kampaniaZAdresu(window.location.search);
      // `?z=qr-plakat` zrobił swoje: nie zostaje w adresie, który ktoś skopiuje
      // i wyśle dalej (inaczej każde przekazanie liczyłoby się jako skan).
      const bez = adresBezZrodla(window.location.search);
      if (bez !== window.location.search) {
        window.history.replaceState(window.history.state, '', `${window.location.pathname}${bez}${window.location.hash}`);
      }
    } else {
      cialo.zrodlo = 'wewnetrzne';
    }

    const wyslij = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        await fetch('/api/odslona', {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(cialo),
        });
      } catch {
        // Pomiar nie może psuć strony.
      }
    };
    // Po narysowaniu strony, nie w trakcie: licznik nie konkuruje z jej danymi.
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(() => { void wyslij(); }, { timeout: 3000 });
    else window.setTimeout(() => { void wyslij(); }, 500);
  }, [sciezka, zakladka]);

  return null;
}
