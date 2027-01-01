import type { Metadata } from 'next';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { kiedyTekst, kosztTekst, formatTekst, miejsceTekst, pobierzSklad, pobierzSparing, tytulSparingu, type StronaSparingu } from '@/lib/sparingi';
import { sportLabel } from '@/lib/sports';
import { isUuid, zWielkiejLitery } from '@/lib/utils';

// Link preview of a sparing (WhatsApp, Messenger). Read without a session, so the
// database has already left out everything a stranger must not see.

/** A broken connection gives the neutral preview, never a 500 under the link. */
export const stronaDoPodgladu = (id: string): Promise<StronaSparingu | null> =>
  isUuid(id) ? pobierzSparing(id).catch(() => null) : Promise.resolve(null);

export const nazwaSkladu = (id: string, kod: string | undefined): Promise<string | null> =>
  isUuid(id) && kod ? pobierzSklad(id, kod).then((k) => k?.nazwa ?? null).catch(() => null) : Promise.resolve(null);

export function terminPodgladu({ sparing: s }: StronaSparingu): string {
  if (!s.data) return s.kiedy === 'obojetnie' ? 'Termin do ustalenia' : `${kiedyTekst(s.kiedy)}, do ustalenia`;
  return `${zWielkiejLitery(format(parseISO(s.data), 'EEEE d MMMM', { locale: pl }))}, ${s.godzina}`;
}

/** Amber only while another team can still apply. */
export function stanPodgladuSparingu({ sparing: s, minal }: StronaSparingu): { tekst: string; szuka: boolean } {
  if (s.status === 'odwolany') return { tekst: 'Sparing odwołany', szuka: false };
  if (minal) return { tekst: s.data ? 'Termin minął' : 'Ogłoszenie wygasło', szuka: false };
  if (s.status === 'dogadany') return { tekst: 'Rywal znaleziony', szuka: false };
  if (s.zamkniety) return { tekst: 'Zgłoszenia zamknięte', szuka: false };
  return { tekst: 'Szukamy rywala', szuka: true };
}

/** `sklad`: team name when the link invites into a squad, not to challenge the team. */
export function metadataSparingu(strona: StronaSparingu | null, sklad: string | null): Metadata {
  const robots = { index: false, follow: false };
  if (!strona) {
    const title = 'Sparing w Bojo';
    const description = 'Otwórz link, żeby zobaczyć szczegóły.';
    return { title, description, robots, openGraph: { title, description, type: 'website' } };
  }
  const { sparing: s, rywal } = strona;
  const stan = stanPodgladuSparingu(strona);
  const trwa = s.status !== 'odwolany' && !strona.minal;
  const title = !trwa ? `${stan.tekst}: ${s.druzyna}` : sklad ? `Dołącz do składu ${sklad} na sparing` : tytulSparingu(s, rywal);
  const description = [
    terminPodgladu(strona), miejsceTekst(s), `${sportLabel(s.sport)}${s.naStrone ? ` ${formatTekst(s.naStrone)}` : ''}`,
    ...(trwa && sklad ? ['zapis bez konta'] : [kosztTekst(s)]),
  ].join(' · ');
  return { title, description, robots, openGraph: { title, description, type: 'website' } };
}
