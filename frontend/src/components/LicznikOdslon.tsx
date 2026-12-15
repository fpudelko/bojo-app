'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { track, zrodloWejscia } from '@/lib/analytics';
import {
  adresBezZrodla, CO_ILE_ZNAK_MS, czyDalejZnak, hostOdsylajacy, kampaniaZAdresu, numerOdslony,
  type Odslona,
} from '@/lib/odslony';

const ADRES_CZASU = '/api/odslona/czas';

/** Strona otwarta z ikony na ekranie telefonu (zainstalowana aplikacja). */
function zAplikacji(): boolean {
  try {
    return window.matchMedia?.('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

/**
 * Liczy wejścia na strony (migracja `214`, raport w `/admin/analityka`).
 * Jedno wysłanie na zmianę adresu albo zakładki turnieju (`?tab=`), bez
 * ciasteczek i bez identyfikatora w przeglądarce (patrz `lib/odslony.ts`).
 *
 * Od migracji `217` także czas na stronie: liczymy tylko czas, gdy karta jest
 * WIDOCZNA, co minutę wysyłamy stan (z tego żyje widok „Teraz”), a przy
 * schowaniu karty, zamknięciu albo przejściu dalej wysyłamy wynik końcowy.
 *
 * Musi siedzieć w `<Suspense>` (layout): `useSearchParams()` poza nim wywraca
 * build produkcyjny na trasach prerenderowanych (pułapka z AGENTS.md).
 */
export default function LicznikOdslon() {
  const sciezka = usePathname();
  const zakladka = useSearchParams()?.get('tab') ?? null;
  const pierwsze = useRef(true);

  // Instalacja aplikacji na ekranie telefonu: jedno zdarzenie na instalację.
  useEffect(() => {
    const zainstalowana = () => { void track('pwa_zainstalowana'); };
    window.addEventListener('appinstalled', zainstalowana);
    return () => window.removeEventListener('appinstalled', zainstalowana);
  }, []);

  useEffect(() => {
    if (!sciezka || typeof window === 'undefined') return;
    // Testy (Playwright) i automaty nie są ludźmi; serwer odsiewa resztę po nagłówku.
    if (navigator.webdriver) return;

    const zewnetrzne = pierwsze.current;
    pierwsze.current = false;

    const cialo: Odslona = { sciezka, zakladka, szerokosc: window.innerWidth, pwa: zAplikacji() || null };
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

    // Czas na stronie: numer wejścia przychodzi z odpowiedzi, potem do niego
    // dopisujemy sekundy WIDOCZNEGO czasu (karta w tle się nie liczy).
    let id: number | null = null;
    let zakonczone = false;
    let widoczneMs = 0;
    let odKiedy: number | null = document.visibilityState === 'visible' ? Date.now() : null;
    let ostatnioWyslane = 0;
    const sekundy = () => Math.round((widoczneMs + (odKiedy !== null ? Date.now() - odKiedy : 0)) / 1000);

    const wyslijCzas = (naPozegnanie: boolean) => {
      if (!id) return;
      const s = sekundy();
      if (s <= ostatnioWyslane) return;
      ostatnioWyslane = s;
      const tresc = JSON.stringify({ id, s });
      // Przy zamykaniu karty zwykły fetch bywa ucinany; sendBeacon nie. Typ
      // `text/plain`: Chrome odrzuca sendBeacon z typem spoza listy „prostych”
      // (application/json), a serwer i tak czyta treść jako tekst.
      try {
        if (naPozegnanie && typeof navigator.sendBeacon === 'function'
          && navigator.sendBeacon(ADRES_CZASU, new Blob([tresc], { type: 'text/plain;charset=UTF-8' }))) return;
      } catch {
        // Spadamy do fetch niżej.
      }
      try {
        void fetch(ADRES_CZASU, {
          method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: tresc,
        }).catch(() => {});
      } catch {
        // Pomiar nie może psuć strony.
      }
    };

    const naWidocznosc = () => {
      if (document.visibilityState === 'hidden') {
        if (odKiedy !== null) { widoczneMs += Date.now() - odKiedy; odKiedy = null; }
        wyslijCzas(true);
      } else if (odKiedy === null) {
        odKiedy = Date.now();
      }
    };
    const naZamkniecie = () => wyslijCzas(true);
    const znak = window.setInterval(() => {
      if (odKiedy === null || !czyDalejZnak(sciezka, sekundy())) return;
      wyslijCzas(false);
    }, CO_ILE_ZNAK_MS);
    document.addEventListener('visibilitychange', naWidocznosc);
    window.addEventListener('pagehide', naZamkniecie);

    const wyslij = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        const odp = await fetch('/api/odslona', {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(cialo),
        });
        if (odp.status === 200) {
          id = numerOdslony(await odp.json());
          // Ktoś przeszedł dalej, zanim przyszła odpowiedź: czas i tak się należy.
          if (zakonczone) wyslijCzas(true);
        }
      } catch {
        // Pomiar nie może psuć strony.
      }
    };
    // Po narysowaniu strony, nie w trakcie: licznik nie konkuruje z jej danymi.
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(() => { void wyslij(); }, { timeout: 3000 });
    else window.setTimeout(() => { void wyslij(); }, 500);

    // Zmiana adresu albo zakładki: to wejście się skończyło.
    return () => {
      zakonczone = true;
      window.clearInterval(znak);
      document.removeEventListener('visibilitychange', naWidocznosc);
      window.removeEventListener('pagehide', naZamkniecie);
      if (odKiedy !== null) { widoczneMs += Date.now() - odKiedy; odKiedy = null; }
      wyslijCzas(true);
    };
  }, [sciezka, zakladka]);

  return null;
}
