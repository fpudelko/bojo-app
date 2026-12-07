// Udostępnianie turnieju — jeden link i jeden tekst dla całej aplikacji,
// wzorem `lib/groupShare.ts`/`lib/eventShare.ts`. Cały tekst jako czysta
// funkcja, żeby dało się go przypiąć testem bez renderowania.
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { kanonicznyOrigin } from './powrotPoLogowaniu';
import { track } from './analytics';
import type { Turniej } from '@/types';
import { kwotaWpisowego, maWpisowe } from './turniejWpisowe';
import { miejsceTurnieju } from './turniejEtykiety';

export function linkDoTurnieju(turniejId: string, origin?: string): string {
  const baza = origin
    ? kanonicznyOrigin(origin)
    : (typeof window !== 'undefined' ? kanonicznyOrigin(window.location.origin) : (process.env.NEXT_PUBLIC_SITE_URL || 'https://bojo.pl'));
  return `${baza}/turnieje/${turniejId}`;
}

/** Tekst udostępnienia — data, miejsce i wpisowe, jeśli jest, żeby kapitan
 *  dostał od razu to, co potrzebuje do decyzji, a nie sam link do klikania. */
export function tekstUdostepnieniaTurnieju(
  t: Pick<Turniej, 'nazwa' | 'dataStartu' | 'godzinaStartu' | 'miejsceNazwa' | 'miasto' | 'wpisoweGrosze'> & { wpisoweBezKwoty?: boolean },
  link: string,
): string {
  let kiedy = t.dataStartu;
  try {
    kiedy = format(parseISO(t.dataStartu), 'EEEE, d MMMM', { locale: pl });
  } catch {
    // zostaw surową datę
  }

  const linie = [`🏆 ${t.nazwa}: turniej w Bojo`, '', `${kiedy}, godz. ${t.godzinaStartu}`];
  const miejsce = miejsceTurnieju(t);
  if (miejsce) linie.push(miejsce);
  if (maWpisowe(t)) {
    const kwota = kwotaWpisowego(t);
    linie.push(kwota ? `Wpisowe: ${kwota}/drużyna` : 'Wpisowe od drużyny');
  }
  // Sam link, bez „Zgłoś drużynę:” (decyzja właściciela z 2026-11-21): link
  // idzie też do kibiców i rodziców, a po zamknięciu zapisów zachęta kłamała.
  linie.push('', link);
  return linie.join('\n');
}

export type WynikUdostepnieniaTurnieju = 'shared' | 'copied' | 'failed';

/** Web Share API z fallbackiem do schowka — ten sam wzorzec co
 *  `udostepnijGrupe()`. Anulowanie arkusza też zwraca `'failed'`, bo to nie
 *  jest błąd — wywołujący nic wtedy nie pokazuje. */
export async function udostepnijTurniej(
  t: Pick<Turniej, 'nazwa' | 'dataStartu' | 'godzinaStartu' | 'miejsceNazwa' | 'miasto' | 'wpisoweGrosze'> & { wpisoweBezKwoty?: boolean },
  link: string,
): Promise<WynikUdostepnieniaTurnieju> {
  const text = tekstUdostepnieniaTurnieju(t, link);
  let wynik: WynikUdostepnieniaTurnieju;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: `${t.nazwa}: turniej w Bojo`, text });
      wynik = 'shared';
    } catch {
      wynik = 'failed';
    }
  } else {
    try {
      await navigator.clipboard.writeText(text);
      wynik = 'copied';
    } catch {
      wynik = 'failed';
    }
  }

  if (wynik !== 'failed') track('turniej_udostepniony', { skad: wynik });
  return wynik;
}
