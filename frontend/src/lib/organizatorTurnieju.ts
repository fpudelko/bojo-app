/**
 * Whether the "Organizuje …" row on a tournament page should be hidden.
 *
 * The Bojo owner sets up tournaments on behalf of organizers who are not in
 * Bojo yet. Showing the owner's name as the organizer would be untrue, so an
 * owner-run tournament shows no organizer at all (owner's decision,
 * 2026-12-10). Matched by surname, ignoring case and Polish diacritics.
 */
const NAZWISKA_ZASTEPCZE = ['pudelko'];

function bezOgonkow(s: string): string {
  return s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function czyUkrycOrganizatora(nazwa: string | null | undefined): boolean {
  if (!nazwa) return true;
  const slowa = bezOgonkow(nazwa).split(/[^a-z]+/).filter(Boolean);
  return slowa.some((s) => NAZWISKA_ZASTEPCZE.includes(s));
}
