// Boiska w pobliżu dla kroku „Gdzie gracie?” w kreatorze meczu (przegląd
// Lovable 21.12, P4). Krok zaczynał się od mapy z kółkami: trzeba było wpisać
// adres i trafić w lupę albo celować palcem w pinezkę, a większość ekip gra
// wciąż w tym samym miejscu. Dziś najpierw lista (ostatnie miejsca, kilka
// najbliższych obiektów z katalogu), a mapa zostaje wyjściem awaryjnym.
//
// Reguła doboru jest czystą funkcją, żeby dała się sprawdzić bez bazy.

import type { Field } from '@/types';
import { getExplorerFields, kadrWokol } from './api';
import { distanceKm } from './geo';

/** Promień kadru. Kwadrat, nie koło (baza bez PostGIS, patrz `kadrWokol`). */
export const PROMIEN_KREATORA_KM = 6;
/** Pięć pozycji mieści się na telefonie razem z polem i ostatnimi miejscami. */
export const MAKS_W_POBLIZU = 5;

export interface BoiskoWPoblizu {
  field: Field;
  odlegloscKm: number;
}

/**
 * Najbliższe obiekty z wybranym sportem. Gdy w okolicy nie ma ani jednego
 * z tym sportem, lista bierze najbliższe w ogóle: pusta lista zmuszałaby do
 * mapy dokładnie tam, gdzie miała ją zastąpić. Pomija obiekty, które już stoją
 * w „Ostatnio” (`pomin`), żeby jedno boisko nie było na ekranie dwa razy.
 */
export function wybierzBoiskaWPoblizu(
  fields: Field[],
  punkt: { lat: number; lng: number },
  sport: string | undefined,
  pomin: string[] = [],
  maks = MAKS_W_POBLIZU,
): BoiskoWPoblizu[] {
  const kandydaci = fields
    .filter((f) => f.lat != null && f.lng != null && f.name && !pomin.includes(f.id))
    .map((field) => ({ field, odlegloscKm: distanceKm(punkt.lat, punkt.lng, field.lat, field.lng) }))
    .filter((b) => b.odlegloscKm <= PROMIEN_KREATORA_KM * 1.5);
  const zeSportem = sport ? kandydaci.filter((b) => b.field.sport?.includes(sport)) : kandydaci;
  const pula = zeSportem.length > 0 ? zeSportem : kandydaci;
  return [...pula].sort((a, b) => a.odlegloscKm - b.odlegloscKm).slice(0, maks);
}

export async function pobierzBoiskaWPoblizu(
  punkt: { lat: number; lng: number },
  sport: string | undefined,
  pomin: string[] = [],
): Promise<BoiskoWPoblizu[]> {
  const fields = await getExplorerFields(kadrWokol(punkt.lat, punkt.lng, PROMIEN_KREATORA_KM));
  return wybierzBoiskaWPoblizu(fields, punkt, sport, pomin);
}

/** „0,8 km” / „350 m”: jak na liście obiektów. */
export function opisOdleglosci(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km.toFixed(1).replace('.', ',')} km`;
}
