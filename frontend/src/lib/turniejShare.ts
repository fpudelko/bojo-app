// Udostępnianie turnieju — jeden link i jeden tekst dla całej aplikacji,
// wzorem `lib/groupShare.ts`/`lib/eventShare.ts`. Cały tekst jako czysta
// funkcja, żeby dało się go przypiąć testem bez renderowania.
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { kanonicznyOrigin } from './powrotPoLogowaniu';
import { track } from './analytics';
import { zDopiskiemZrodla } from './odslony';
import type { Turniej, TurniejFormat } from '@/types';
import { kwotaWpisowego, maWpisowe } from './turniejWpisowe';
import { etykietaTerminuTurnieju, miejsceTurnieju } from './turniejEtykiety';
import { sciezkaTurnieju, slowoTurnieju } from './rodzajTurnieju';

/** Public link to a tournament. `format` picks the section: a league is
 *  `/ligi/<adres>`, everything else `/turnieje/<adres>` (`lib/rodzajTurnieju.ts`). */
export function linkDoTurnieju(turniejId: string, origin?: string, format?: TurniejFormat | null): string {
  const baza = origin
    ? kanonicznyOrigin(origin)
    : (typeof window !== 'undefined' ? kanonicznyOrigin(window.location.origin) : (process.env.NEXT_PUBLIC_SITE_URL || 'https://bojo.pl'));
  return `${baza}${sciezkaTurnieju(turniejId, format)}`;
}

/** Tekst udostępnienia — data, miejsce i wpisowe, jeśli jest, żeby kapitan
 *  dostał od razu to, co potrzebuje do decyzji, a nie sam link do klikania. */
export function tekstUdostepnieniaTurnieju(
  t: Pick<Turniej, 'nazwa' | 'dataStartu' | 'godzinaStartu' | 'miejsceNazwa' | 'miasto' | 'wpisoweGrosze'>
    & { wpisoweBezKwoty?: boolean; format?: TurniejFormat; dataKonca?: string },
  link: string,
): string {
  let kiedy = t.dataStartu;
  try {
    kiedy = format(parseISO(t.dataStartu), 'EEEE, d MMMM', { locale: pl });
  } catch {
    // zostaw surową datę
  }
  // A league or a multi-day tournament: the season's date range, not
  // "sobota, 1 sierpnia, godz. 18:00" (that is only the first match).
  const wieleDni = !!t.dataKonca && t.dataKonca > t.dataStartu;
  const termin = wieleDni ? etykietaTerminuTurnieju(t) : `${kiedy}, godz. ${t.godzinaStartu}`;

  const linie = [`🏆 ${t.nazwa}: ${slowoTurnieju(t.format).mianownik} w Bojo`, '', termin];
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
  t: Pick<Turniej, 'nazwa' | 'dataStartu' | 'godzinaStartu' | 'miejsceNazwa' | 'miasto' | 'wpisoweGrosze'>
    & { wpisoweBezKwoty?: boolean; format?: TurniejFormat; dataKonca?: string; id?: string },
  link: string,
): Promise<WynikUdostepnieniaTurnieju> {
  // `?z=link`: wejście z wysłanego linku da się odróżnić od wpisanego adresu
  // (WhatsApp nie mówi, skąd ktoś przyszedł). Licznik zdejmuje dopisek z paska
  // adresu zaraz po wejściu (`components/LicznikOdslon.tsx`).
  const text = tekstUdostepnieniaTurnieju(t, zDopiskiemZrodla(link, 'link'));
  let wynik: WynikUdostepnieniaTurnieju;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: `${t.nazwa}: ${slowoTurnieju(t.format).mianownik} w Bojo`, text });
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

  // turniejId feeds the tournament report (migration 216); absent in the creator.
  if (wynik !== 'failed') track('turniej_udostepniony', { skad: wynik, turniejId: t.id });
  return wynik;
}
