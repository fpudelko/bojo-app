// Entry fee display rules for tournaments (migration 204).
//
// An organiser may say "there is an entry fee" without publishing the amount
// (Lipnica 19.12: the fee is collected on site and the poster does not name
// it). `wpisowe_bez_kwoty` keeps the fee "on" (captains see paid/unpaid, the
// organiser ticks it off, BLIK works) while every public surface drops the
// number. One helper so the eight places that print the fee cannot drift.

export interface WpisoweTurnieju {
  wpisoweGrosze: number | null | undefined;
  wpisoweBezKwoty?: boolean | null;
}

/** Is there an entry fee at all (with or without a published amount)? */
export function maWpisowe(t: WpisoweTurnieju): boolean {
  return Boolean(t.wpisoweBezKwoty) || (t.wpisoweGrosze ?? 0) > 0;
}

/** The amount as shown to players, e.g. "50 zł"; null when there is no fee
 *  or the organiser chose not to publish it. */
export function kwotaWpisowego(t: WpisoweTurnieju): string | null {
  if (t.wpisoweBezKwoty) return null;
  const g = t.wpisoweGrosze ?? 0;
  return g > 0 ? `${Math.round(g / 100)} zł` : null;
}

/** Full sentence for the tournament page: "Wpisowe 50 zł od drużyny",
 *  "Wpisowe od drużyny" or "Bez wpisowego". */
export function etykietaWpisowego(t: WpisoweTurnieju): string {
  if (!maWpisowe(t)) return 'Bez wpisowego';
  const kwota = kwotaWpisowego(t);
  return kwota ? `Wpisowe ${kwota} od drużyny` : 'Wpisowe od drużyny';
}
