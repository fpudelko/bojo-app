// League or tournament: one word map and one URL section for the whole app
// (2026-12-11, owner's decision). A league (`turnieje.format = 'liga'`) lives
// in the same tables and on the same screens as a tournament, but the player
// should read "liga" and see `bojo.pl/ligi/...`, never "turniej".
//
// Screens under `/ligi/...` do not exist as separate routes: `middleware.ts`
// rewrites them to `/turnieje/...`, and `useAdresTurniejuWPasku()` swaps the
// section in the address bar once it knows the format. So links built with
// `/turnieje/<id>` keep working; only the URLs people COPY (share, QR,
// canonical) are built here with the right section.
import type { TurniejFormat } from '@/types';

export type SekcjaTurnieju = 'turnieje' | 'ligi';

export function czyLiga(format: TurniejFormat | null | undefined): boolean {
  return format === 'liga';
}

/** Section of the URL: `/ligi/<adres>` for a league, `/turnieje/<adres>` otherwise. */
export function sekcjaTurnieju(format: TurniejFormat | null | undefined): SekcjaTurnieju {
  return czyLiga(format) ? 'ligi' : 'turnieje';
}

/** Path of the tournament's main page (adres = slug or uuid). */
export function sciezkaTurnieju(adres: string, format: TurniejFormat | null | undefined): string {
  return `/${sekcjaTurnieju(format)}/${adres}`;
}

/** Polish forms of the noun, so a sentence does not have to branch. */
export interface SlowoTurnieju {
  /** „turniej” / „liga” */
  mianownik: string;
  /** „Turniej” / „Liga” */
  Mianownik: string;
  /** „turnieju” / „ligi” (nie ma turnieju, strona ligi) */
  dopelniacz: string;
  /** „turniej” / „ligę” (zakończ turniej, zakończ ligę) */
  biernik: string;
  /** „turnieju” / „lidze” (o turnieju, o lidze) */
  miejscownik: string;
  /** „Ten turniej” / „Ta liga” */
  ten: string;
}

const TURNIEJ: SlowoTurnieju = {
  mianownik: 'turniej', Mianownik: 'Turniej', dopelniacz: 'turnieju',
  biernik: 'turniej', miejscownik: 'turnieju', ten: 'Ten turniej',
};
const LIGA: SlowoTurnieju = {
  mianownik: 'liga', Mianownik: 'Liga', dopelniacz: 'ligi',
  biernik: 'ligę', miejscownik: 'lidze', ten: 'Ta liga',
};

export function slowoTurnieju(format: TurniejFormat | null | undefined): SlowoTurnieju {
  return czyLiga(format) ? LIGA : TURNIEJ;
}
