import { cache } from 'react';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import { getTurniejePubliczne, przyjmujeZgloszenia } from '@/lib/turnieje';
import { pobierzOtwarteMecze } from './otwarteMecze';
import { terazWPolsce } from '@/lib/czasPolski';
import type { Turniej } from '@/types';

/** Tournament statuses that count as real (no drafts, no cancelled ones). */
const STATUSY_TURNIEJU = ['zapisy', 'zamkniete_zapisy', 'trwa', 'zakonczony'];

export interface LiczbyBojo {
  /** Tournaments open for entries, closed for entries or under way (not finished). */
  turnieje: number;
  turniejeZMiejscami: number;
  otwarteMecze: number;
  /** "Poznań, 7 stycznia" of the nearest open match, or null without one. */
  najblizszyMecz: string | null;
  /** Every match in Bojo, tournament matches included (owner, 2026-12-10). */
  mecze: number;
  /** Matches already played in Bojo, tournament ones included but not named
   *  as such (owner, 2026-12-10): the tile shown when no match is open. */
  rozegrane: number;
  /** Tournaments still taking teams, nearest first (fills the open-games
   *  section when there are fewer than three open matches). */
  wolneTurnieje: Turniej[];
}

/**
 * The three tiles under the hero (audit 2026-12-10, proposal A): someone who
 * does not organise sees at once what lives in Bojo today. Real numbers from
 * the database, one request per page render (`cache`). A failing count shows
 * as 0 rather than breaking the landing.
 */
export const pobierzLiczbyBojo = cache(async (): Promise<LiczbyBojo> => {
  const dzis = terazWPolsce().data;
  const [turnieje, otwarte, mecze, meczeTurniejowe, minione, minioneTurniejowe] = await Promise.all([
    getTurniejePubliczne(200).catch(() => []),
    pobierzOtwarteMecze(),
    supabase.from('events').select('id', { count: 'exact', head: true }).neq('status', 'cancelled'),
    supabase.from('turniej_mecze').select('id, turnieje!inner(status)', { count: 'exact', head: true })
      .in('turnieje.status', STATUSY_TURNIEJU),
    supabase.from('events').select('id', { count: 'exact', head: true }).neq('status', 'cancelled').lt('event_date', dzis),
    supabase.from('turniej_mecze').select('id, turnieje!inner(status)', { count: 'exact', head: true })
      .in('status', ['zakonczony', 'walkower']).in('turnieje.status', STATUSY_TURNIEJU),
  ]);
  const pierwszy = [...otwarte].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0];
  const wolneTurnieje = turnieje
    .filter((t) => przyjmujeZgloszenia(t, t.liczbaDruzyn ?? 0))
    .sort((a, b) => a.dataStartu.localeCompare(b.dataStartu));
  return {
    // Lovable audit G5: the tile counted finished tournaments too, so "5
    // Turnieje" led to a list where most were over. Ongoing and upcoming only.
    turnieje: turnieje.filter((t) => t.status !== 'zakonczony').length,
    turniejeZMiejscami: wolneTurnieje.length,
    wolneTurnieje,
    otwarteMecze: otwarte.length,
    najblizszyMecz: pierwszy
      ? (() => {
        const dzien = format(parseISO(pierwszy.date), 'd MMMM', { locale: pl });
        const gdzie = pierwszy.fieldCity ?? pierwszy.district;
        return gdzie ? `${gdzie}, ${dzien}` : `najbliższy ${dzien}`;
      })()
      : null,
    mecze: (mecze.count ?? 0) + (meczeTurniejowe.count ?? 0),
    rozegrane: (minione.count ?? 0) + (minioneTurniejowe.count ?? 0),
  };
});
