/**
 * Where a guest goes after "Zgłoś drużynę": straight to CREATING an account
 * (a captain arriving from a tournament link usually has none, and typed the
 * e-mail into the login form only to get an error), with a reason that names
 * the team entry, and back to the entry form afterwards (2026-12-10).
 */
export function adresZgloszeniaGoscia(turniejId: string): string {
  const cel = `/turnieje/${turniejId}/zglos`;
  return `/logowanie?mode=rejestracja&powod=zgloszenie&next=${encodeURIComponent(cel)}`;
}
