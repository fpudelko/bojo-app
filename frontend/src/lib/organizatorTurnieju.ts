import { supabase } from './supabase';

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

/** An explicit choice (231) wins over the owner rule above. */
export function czyPokazacOrganizatora(nazwa: string | null | undefined, widoczny?: boolean): boolean {
  return !!nazwa && (widoczny ?? !czyUkrycOrganizatora(nazwa));
}

export interface OrganizatorTurnieju { nazwa: string | null; avatar: string | null }

/** Separate query: `organizator_id` points at `auth.users`, not at `profiles`,
 *  so PostgREST will not build the join (docs/baza-danych.md). Never rejects:
 *  a missing organiser row must not keep the page loading. */
export async function pobierzOrganizatora(organizatorId: string): Promise<OrganizatorTurnieju> {
  const { data: p } = await supabase.from('profiles').select('display_name, avatar_url').eq('id', organizatorId).maybeSingle();
  return {
    nazwa: (p?.display_name as string | undefined) ?? null,
    avatar: (p?.avatar_url as string | undefined) ?? null,
  };
}
