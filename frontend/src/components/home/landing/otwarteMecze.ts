import { cache } from 'react';
import { getPublicEvents } from '@/lib/events';
import { czyPrzedStartemWPolsce } from '@/lib/czasPolski';
import type { EventItem } from '@/types';

/**
 * Public matches anyone can still join, fetched ONCE per request for the
 * whole landing (`cache`): the hero scoreboard and "Możesz dołączyć już
 * dziś" read the same list, so they can never disagree and the page sends
 * one query, not two.
 *
 * Czas POLSKI, nie strefa procesu: to są komponenty serwerowe, a serwer
 * stoi na UTC (W-3, docs/faza1-przejscie-e2e-plan.md).
 */
export const pobierzOtwarteMecze = cache(async (): Promise<EventItem[]> => {
  const events = await getPublicEvents().catch(() => []);
  return events.filter((e) => {
    if (e.status === 'cancelled') return false;
    const taken = e.participantsCount ?? 0;
    return czyPrzedStartemWPolsce(e.date, e.time) && taken < e.maxPlayers;
  });
});

/** The match for the hero scoreboard: the fullest open one (the board is
 *  about a squad that fills itself), the earliest among equals. */
export function meczNaTablice(otwarte: EventItem[]): EventItem | null {
  const zapelnienie = (e: EventItem) => (e.participantsCount ?? 0) / Math.max(1, e.maxPlayers);
  return [...otwarte].sort((a, b) =>
    zapelnienie(b) - zapelnienie(a) || `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`),
  )[0] ?? null;
}
