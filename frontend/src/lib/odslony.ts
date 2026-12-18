/**
 * Liczenie wejść na strony (migracja `214`). Czyste funkcje, bez przeglądarki,
 * żeby Vitest mógł je sprawdzić; wysyłkę robi `components/LicznikOdslon.tsx`,
 * a zapis `app/api/odslona/route.ts` (tam są IP i miasto z nagłówków Vercela).
 *
 * Czego tu NIE ma: żadnego identyfikatora w przeglądarce (ciasteczka,
 * localStorage). „Ta sama osoba” to skrót liczony w bazie z soli dnia, IP
 * i przeglądarki, który po północy przestaje się łączyć z poprzednim dniem.
 * Tak to opisuje polityka prywatności (punkt 11), i tak ma zostać.
 */

/** Parametr w naszych linkach, który mówi, skąd ktoś przyszedł (`?z=qr-plakat`). */
export const PARAM_ZRODLA = 'z';

/**
 * Skąd kod QR albo link: krótka etykieta dopisywana do adresu jako `?z=…`.
 * Lista zamknięta, żeby w raporcie nie wyrosło dziesięć pisowni tego samego.
 */
export type ZrodloLinku =
  | 'qr-plakat'
  | 'qr-ekran'
  | 'qr-instrukcja'
  | 'qr-telefon'
  /** Link wysłany przyciskiem „Udostępnij” (migracja 217). WhatsApp i Messenger
   *  zwykle nie podają, skąd ktoś przyszedł, więc bez tego dopisku takie wejścia
   *  wpadały w „Bezpośrednio”. */
  | 'link';

/** Dopisuje `?z=<zrodlo>` do linku, zachowując resztę adresu (inne parametry, `#`). */
export function zDopiskiemZrodla(link: string, zrodlo: ZrodloLinku): string {
  try {
    const url = new URL(link);
    url.searchParams.set(PARAM_ZRODLA, zrodlo);
    return url.toString();
  } catch {
    return link;
  }
}

/**
 * Etykieta wejścia z adresu: najpierw nasze `?z=`, potem `utm_source`
 * (z `utm_campaign`, jeśli jest), żeby linki z kampanii też dało się policzyć.
 */
export function kampaniaZAdresu(search: string): string | null {
  const p = new URLSearchParams(search);
  const z = p.get(PARAM_ZRODLA)?.trim().toLowerCase();
  if (z && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(z)) return z;
  const zrodlo = p.get('utm_source')?.trim().toLowerCase();
  if (!zrodlo) return null;
  const kampania = p.get('utm_campaign')?.trim().toLowerCase();
  return (kampania ? `${zrodlo}/${kampania}` : zrodlo).slice(0, 60);
}

/** Adres bez `?z=`: zostaje w pasku przeglądarki do przekazania dalej, a dopisek nie powinien. */
export function adresBezZrodla(search: string): string {
  const p = new URLSearchParams(search);
  if (!p.has(PARAM_ZRODLA)) return search;
  p.delete(PARAM_ZRODLA);
  const reszta = p.toString();
  return reszta ? `?${reszta}` : '';
}

/** Host strony, z której ktoś przyszedł, bez `www.`; `null` przy pustym albo zepsutym referrerze. */
export function hostOdsylajacy(referrer: string | null | undefined): string | null {
  const ref = (referrer ?? '').trim();
  if (!ref) return null;
  try {
    return new URL(ref).hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

export type Urzadzenie = 'telefon' | 'tablet' | 'komputer';

/** Rodzaj urządzenia z nagłówka przeglądarki. Szerokość ekranu decyduje tylko, gdy nagłówek milczy. */
export function urzadzenieZ(ua: string | null | undefined, szerokosc?: number | null): Urzadzenie {
  const u = (ua ?? '').toLowerCase();
  if (/ipad|tablet|(android(?!.*mobile))/.test(u)) return 'tablet';
  if (/iphone|ipod|android.*mobile|mobile|windows phone/.test(u)) return 'telefon';
  // iPadOS przedstawia się jako Macintosh i liczy się tu jako komputer: bez
  // dodatkowego odczytu ekranu dotykowego nie da się go odróżnić, a dla
  // raportu „telefon czy komputer” to bez znaczenia.
  if (/macintosh|windows nt|x11|cros|linux/.test(u)) return 'komputer';
  if (szerokosc) return szerokosc < 768 ? 'telefon' : 'komputer';
  return 'komputer';
}

/**
 * Automaty, których nie liczymy. Większość robotów i tak nie wykonuje
 * JavaScriptu, a licznik siedzi w przeglądarce; ta lista łapie te, które
 * wykonują (przeglądarki bez okna, podglądy linków renderujące stronę).
 */
export function czyAutomat(ua: string | null | undefined): boolean {
  const u = (ua ?? '').toLowerCase();
  if (!u) return true;
  return /bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp|telegram|vercel-screenshot|playwright|puppeteer|curl\/|wget\//.test(u);
}

/** Pierwszy adres z `x-forwarded-for` (to jest klient; dalsze to pośrednicy). */
export function ipZNaglowka(xff: string | null | undefined, realIp?: string | null): string | null {
  const pierwszy = (xff ?? '').split(',')[0]?.trim();
  return pierwszy || realIp?.trim() || null;
}

/** Ciało zapytania do `/api/odslona`. */
export interface Odslona {
  sciezka: string;
  zakladka?: string | null;
  zrodlo?: string | null;
  ref?: string | null;
  kampania?: string | null;
  szerokosc?: number | null;
  /** Strona otwarta z zainstalowanej aplikacji (ikona na ekranie telefonu). */
  pwa?: boolean | null;
}

/** Ciało zapytania do `/api/odslona/czas`: wejście `id` trwa już `s` sekund widocznego czasu. */
export interface CzasOdslony {
  id: number;
  s: number;
}

/** Co ile wysyłamy znak, że strona jest otwarta i widoczna (widok „Teraz”). */
export const CO_ILE_ZNAK_MS = 60_000;

/**
 * Czy dalej wysyłać znak życia. Zwykła strona: przez pierwsze 30 minut
 * widocznego czasu (dłużej to karta zostawiona na wierzchu, nie oglądanie).
 * Ekran turniejowy na telewizorze wisi cały dzień i właśnie o nim chcemy
 * wiedzieć, że jest włączony, więc tam do 12 godzin (tyle przyjmuje baza).
 */
export function czyDalejZnak(sciezka: string, sekundy: number): boolean {
  const limit = /\/ekran(\/|$)/.test(sciezka) ? 12 * 3600 : 30 * 60;
  return sekundy < limit;
}

/** Numer wejścia z odpowiedzi `/api/odslona` albo `null`, gdy nie jest to dodatnia liczba całkowita. */
export function numerOdslony(odpowiedz: unknown): number | null {
  const id = (odpowiedz as { id?: unknown } | null | undefined)?.id;
  const n = typeof id === 'string' ? Number(id) : id;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
}
