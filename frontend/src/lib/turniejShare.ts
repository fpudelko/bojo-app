// Udostępnianie turnieju — jeden link dla całej aplikacji, wzorem
// `lib/groupShare.ts`/`lib/eventShare.ts`. Treść arkusza jako czysta
// funkcja, żeby dało się ją przypiąć testem bez renderowania.
import { kanonicznyOrigin } from './powrotPoLogowaniu';
import { track } from './analytics';
import { zDopiskiemZrodla } from './odslony';
import type { Turniej, TurniejFormat } from '@/types';
import { sciezkaTurnieju, slowoTurnieju } from './rodzajTurnieju';

/** Public link to a tournament. `format` picks the section: a league is
 *  `/ligi/<adres>`, everything else `/turnieje/<adres>` (`lib/rodzajTurnieju.ts`). */
export function linkDoTurnieju(turniejId: string, origin?: string, format?: TurniejFormat | null): string {
  const baza = origin
    ? kanonicznyOrigin(origin)
    : (typeof window !== 'undefined' ? kanonicznyOrigin(window.location.origin) : (process.env.NEXT_PUBLIC_SITE_URL || 'https://bojo.pl'));
  return `${baza}${sciezkaTurnieju(turniejId, format)}`;
}

/** Co trafia do arkusza udostępniania: SAM link (decyzja właściciela
 *  z 2026-12-19). Do tego dnia szedł też tekst z nazwą, datą, miejscem
 *  i wpisowym, ale WhatsApp, Messenger i iMessage i tak rysują pod linkiem
 *  kartę z tym samym (`turniejMeta.ts`, `opengraph-image.tsx`), więc nazwa
 *  turnieju stała w wiadomości trzy razy: na obrazku, w tytule karty
 *  i w tekście. `title` czytają tylko cele, które mają na niego pole
 *  (temat maila); komunikatory go pomijają.
 *  `?z=link`: wejście z wysłanego linku da się odróżnić od wpisanego adresu
 *  (WhatsApp nie mówi, skąd ktoś przyszedł). Licznik zdejmuje dopisek z paska
 *  adresu zaraz po wejściu (`components/LicznikOdslon.tsx`). */
export function doUdostepnieniaTurnieju(
  t: Pick<Turniej, 'nazwa'> & { format?: TurniejFormat | null },
  link: string,
): { title: string; url: string } {
  return {
    title: `${t.nazwa}: ${slowoTurnieju(t.format).mianownik} w Bojo`,
    url: zDopiskiemZrodla(link, 'link'),
  };
}

export type WynikUdostepnieniaTurnieju = 'shared' | 'copied' | 'failed';

/** Web Share API z fallbackiem do schowka — ten sam wzorzec co
 *  `udostepnijGrupe()`. Anulowanie arkusza też zwraca `'failed'`, bo to nie
 *  jest błąd — wywołujący nic wtedy nie pokazuje. */
export async function udostepnijTurniej(
  t: Pick<Turniej, 'nazwa'> & { format?: TurniejFormat | null; id?: string },
  link: string,
): Promise<WynikUdostepnieniaTurnieju> {
  const { title, url } = doUdostepnieniaTurnieju(t, link);
  let wynik: WynikUdostepnieniaTurnieju;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, url });
      wynik = 'shared';
    } catch {
      wynik = 'failed';
    }
  } else {
    try {
      await navigator.clipboard.writeText(url);
      wynik = 'copied';
    } catch {
      wynik = 'failed';
    }
  }

  // turniejId feeds the tournament report (migration 216); absent in the creator.
  if (wynik !== 'failed') track('turniej_udostepniony', { skad: wynik, turniejId: t.id });
  return wynik;
}
