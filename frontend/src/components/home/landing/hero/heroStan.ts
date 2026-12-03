'use client';

/**
 * Stan animacji z pierwszego ekranu strony głównej, współdzielony między
 * plakietką nad nagłówkiem (`HeroChip`) a telefonem (`HeroTelefon`).
 *
 * Oba elementy stoją w różnych kolumnach układu, a `LandingHero` jest
 * komponentem serwerowym, więc nie ma wspólnego rodzica klienckiego, w którym
 * dałoby się trzymać stan Reacta. Mały zewnętrzny magazyn załatwia to bez
 * kontekstu i bez opakowywania całego hero w komponent kliencki (co
 * wyrzuciłoby z HTML-a serwera nagłówek, opis i przyciski, czyli to, co czyta
 * wyszukiwarka).
 */
import { useSyncExternalStore } from 'react';

export interface StanHero {
  /** Indeks rozdziału, który właśnie gra (0-4). */
  rozdzial: number;
}

const STAN_POCZATKOWY: StanHero = { rozdzial: 0 };
let stan: StanHero = STAN_POCZATKOWY;
const sluchacze = new Set<() => void>();

export function ustawStanHero(zmiana: Partial<StanHero>): void {
  const nowy = { ...stan, ...zmiana };
  if (nowy.rozdzial === stan.rozdzial) return;
  stan = nowy;
  sluchacze.forEach((f) => f());
}

function subskrybuj(f: () => void): () => void {
  sluchacze.add(f);
  return () => { sluchacze.delete(f); };
}

/** Serwer i pierwszy render klienta zawsze widzą stan początkowy, więc HTML
 *  się zgadza (bez błędów hydracji). */
export function useStanHero(): StanHero {
  return useSyncExternalStore(subskrybuj, () => stan, () => STAN_POCZATKOWY);
}
