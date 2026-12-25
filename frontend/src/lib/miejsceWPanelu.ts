/**
 * Przejście do konkretnego miejsca panelu turnieju: zakładka, sekcja Ustawień,
 * element na stronie. W panelu zmienia sam adres (bez rundy do serwera, jak
 * podzakładki), spoza niego otwiera panel z kompletnym linkiem.
 */
import { sciezkaTurnieju } from './rodzajTurnieju';
import type { Turniej } from '@/types';

export interface MiejsceWPanelu { tab: string; sekcja?: string; kotwica?: string }

export function adresWPanelu(turniej: Pick<Turniej, 'id' | 'dataStartu' | 'dataKonca'>, m: MiejsceWPanelu): string {
  return `${sciezkaTurnieju(turniej.id, turniej)}/panel?tab=${m.tab}${m.sekcja ? `&sekcja=${m.sekcja}` : ''}${m.kotwica ? `#${m.kotwica}` : ''}`;
}

/**
 * Przewija do elementu, gdy ten się pojawi: zakładka rysuje się dopiero po
 * zmianie adresu, a po wejściu z innej strony po wczytaniu turnieju.
 */
export function przewinDo(id: string, prob = 20): void {
  const el = document.getElementById(id);
  if (!el) { if (prob > 0) window.setTimeout(() => przewinDo(id, prob - 1), 100); return; }
  el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  el.querySelector<HTMLElement>('[data-kursor]')?.focus({ preventScroll: true });
}

export function przejdzWPanelu(
  router: { push: (href: string) => void }, sciezka: string | null,
  turniej: Pick<Turniej, 'id' | 'dataStartu' | 'dataKonca'>, m: MiejsceWPanelu,
): void {
  if (!/^\/(turnieje|ligi)\/[^/]+\/panel\/?$/.test(sciezka ?? '')) { router.push(adresWPanelu(turniej, m)); return; }
  window.history.pushState(null, '', `${window.location.pathname}?tab=${m.tab}${m.sekcja ? `&sekcja=${m.sekcja}` : ''}`);
  if (m.kotwica) przewinDo(m.kotwica);
  else if (m.sekcja) przewinDo(`sekcja-${m.sekcja}`);
  else window.scrollTo({ top: 0 });
}
