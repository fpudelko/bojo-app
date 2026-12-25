// League or tournament: one word map and one URL section for the whole app
// (2026-12-11, owner's decision). A league lives in the same tables and on the
// same screens as a tournament, but the player should read "liga" and see
// `bojo.pl/ligi/...`, never "turniej".
//
// WHAT A LEAGUE IS: how LONG it runs, not how it is played (2026-12-25). Until
// then it was `format = 'liga'`, i.e. "everyone plays everyone", so a one-day
// volleyball cup without a bracket stood on the list as a league, and a season
// with a play-off would have been a tournament. `format` is only the system of
// play now; do not use it to pick the word.
//
// Screens under `/ligi/...` do not exist as separate routes: `middleware.ts`
// rewrites them to `/turnieje/...`, and `useAdresTurniejuWPasku()` swaps the
// section in the address bar once it knows the dates. So links built with
// `/turnieje/<id>` keep working; only the URLs people COPY (share, QR,
// canonical) are built here with the right section.
import type { Turniej } from '@/types';

export type SekcjaTurnieju = 'turnieje' | 'ligi';

/** What decides between a league and a tournament. */
export type OkresTurnieju = Partial<Pick<Turniej, 'dataStartu' | 'dataKonca'>>;

/** A week still is a tournament (a cup over a long weekend); longer is a season. */
export const LIGA_POWYZEJ_DNI = 7;

export function czyLiga(t: OkresTurnieju | null | undefined): boolean {
  if (!t?.dataStartu || !t.dataKonca) return false;
  const dni = (Date.parse(`${t.dataKonca}T00:00:00Z`) - Date.parse(`${t.dataStartu}T00:00:00Z`)) / 86_400_000;
  return dni >= LIGA_POWYZEJ_DNI;
}

/** Section of the URL: `/ligi/<adres>` for a league, `/turnieje/<adres>` otherwise. */
export function sekcjaTurnieju(t: OkresTurnieju | null | undefined): SekcjaTurnieju {
  return czyLiga(t) ? 'ligi' : 'turnieje';
}

/** Path of the tournament's main page (adres = slug or uuid). */
export function sciezkaTurnieju(adres: string, t: OkresTurnieju | null | undefined): string {
  return `/${sekcjaTurnieju(t)}/${adres}`;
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

export function slowoTurnieju(t: OkresTurnieju | null | undefined): SlowoTurnieju {
  return czyLiga(t) ? LIGA : TURNIEJ;
}
