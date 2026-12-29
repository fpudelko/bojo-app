import { wszystkieRozmowyMeczow, type RozmowaNaLiscie } from './comments';
import { wszystkieRozmowyGrup } from './groupPosts';
import { wszystkieRozmowyDm } from './dm';
import { wszystkieRozmowySkladow } from './sparingi';
import { supabase } from './supabase';

/**
 * Jedno źródło prawdy o rozmowach: lista dla ekranu `/rozmowy` ORAZ liczba
 * nieprzeczytanych dla plakietki w dolnej nawigacji.
 *
 * DLACZEGO RAZEM. Zanim to powstało, nawigacja liczyła nieprzeczytane inaczej
 * niż ekran rozmów: `nieprzeczytaneWMeczach()` zwracało liczbę MECZÓW
 * z nieprzeczytanymi, `hasUnreadGroupMessages()` samo `true/false`, a rozmowy
 * prywatne nie były sprawdzane W OGÓLE — wskaźnik nie zapalał się od DM-a,
 * choć DM to jedyna rozmowa skierowana wprost do jednej osoby. Trzy różne
 * odpowiedzi na to samo pytanie w dwóch miejscach interfejsu to gwarantowany
 * rozjazd; plakietka z LICZBĄ nie ma prawa pokazywać czegoś innego, niż
 * człowiek zobaczy po jej dotknięciu.
 */

/** Jedna rozmowa na liście. `typ` jest po to, żeby lista nie musiała zgadywać
 *  adresu z samego id — mecz, ekipa i rozmowa prywatna mają różne trasy. */
export interface WpisRozmowy extends RozmowaNaLiscie {
  typ: 'mecz' | 'grupa' | 'dm' | 'sparing';
  href: string;
}

/**
 * Mecze, ekipy, rozmowy prywatne i składy sparingów w JEDNĄ listę, od najnowszej. Komunikator
 * nie pyta, skąd wiadomość przyszła — pokazuje, co się ostatnio działo.
 * Czysta funkcja, żeby dało się ją sprawdzić bez bazy i bez renderowania.
 *
 * WSZYSTKIE TRZY TRASY ZOSTAJĄ POD `/rozmowy`. Wcześniej mecz prowadził na
 * `/wydarzenia/[id]?tab=rozmowa`, a ekipa na `/grupy/[id]?tab=tablica` —
 * dotknięcie rozmowy WYRZUCAŁO z komunikatora na stronę meczu albo ekipy,
 * z paskiem zakładek, składem i zarządzaniem, a „wstecz" wracało stamtąd na
 * `/grupy` zamiast do listy rozmów (zgłoszone wprost). Kontekst ekipy i meczu
 * jest dziś ODNOŚNIKIEM w nagłówku rozmowy (`NaglowekRozmowy`), nie miejscem,
 * do którego prowadzi lista.
 */
export function polaczRozmowy(
  mecze: RozmowaNaLiscie[],
  ekipy: RozmowaNaLiscie[],
  prywatne: RozmowaNaLiscie[] = [],
  sklady: RozmowaNaLiscie[] = [],
): WpisRozmowy[] {
  return [
    ...mecze.map((r) => ({ ...r, typ: 'mecz' as const, href: `/rozmowy/mecz/${r.id}` })),
    ...ekipy.map((r) => ({ ...r, typ: 'grupa' as const, href: `/rozmowy/grupa/${r.id}` })),
    ...prywatne.map((r) => ({ ...r, typ: 'dm' as const, href: `/rozmowy/${r.id}` })),
    ...sklady.map((r) => ({ ...r, typ: 'sparing' as const, href: `/rozmowy/sparing/${r.id}` })),
  ].sort((a, b) => b.najnowsza.localeCompare(a.najnowsza));
}

/** Suma nieprzeczytanych WIADOMOŚCI (nie rozmów) — to jest liczba, którą
 *  pokazuje plakietka i nagłówek ekranu rozmów. */
export function policzNieprzeczytane(wpisy: Pick<WpisRozmowy, 'ile'>[]): number {
  return wpisy.reduce((suma, w) => suma + w.ile, 0);
}

/** Najświeższa rozmowa z nieprzeczytanymi danego typu — wyłącznie do treści
 *  dymka („Nowa wiadomość w meczu {tytuł}"). `null`, gdy nie ma takiej. */
export function najswiezszaNieprzeczytana<T extends Pick<WpisRozmowy, 'typ' | 'ile'>>(
  wpisy: T[],
  typ: WpisRozmowy['typ'],
): T | null {
  return wpisy.find((w) => w.typ === typ && w.ile > 0) ?? null;
}

/** Wszystkie rozmowy zalogowanego, gotowe do wyświetlenia i policzenia.
 *  `grupy` przekazuje wywołujący, bo i tak ma je pod ręką — bez tego doszłoby
 *  drugie zapytanie o listę ekip przy każdej zmianie trasy. */
export async function pobierzRozmowy(
  userId: string,
  grupy: { id: string; name: string }[],
): Promise<WpisRozmowy[]> {
  const [mecze, ekipy, prywatne, sklady] = await Promise.all([
    wszystkieRozmowyMeczow(userId),
    wszystkieRozmowyGrup(userId, grupy),
    wszystkieRozmowyDm(userId),
    wszystkieRozmowySkladow(userId),
  ]);
  return polaczRozmowy(mecze, ekipy, prywatne, sklady);
}

/** Rozmowa z nieprzeczytanymi, BEZ treści: tyle, ile potrzebuje plakietka
 *  i dymki na dolnym pasku. */
export type NieprzeczytanaRozmowa = Pick<WpisRozmowy, 'typ' | 'id' | 'tytul' | 'ile' | 'najnowsza'>;

/** Przedrostki znaczników „widziano" w `localStorage`: rozmowa meczu i rozmowa
 *  prywatna (`kluczRozmowyWidziano`, `kluczDmWidziano`) oraz tablica ekipy
 *  (`kluczTablicaWidziano`). */
const PRZEDROSTKI_WIDZIANO = ['bojo:rozmowa-widziano:', 'bojo:tablica-widziano:'];

/**
 * Znaczniki „widziano" z `localStorage`, pod tymi samymi kluczami, do wysłania
 * funkcji `nieprzeczytane_rozmowy()` (migracja `206`). Wartości normalizowane do
 * ISO: baza rzuca błędem na napis, który nie jest datą, a klient taki znacznik
 * traktuje jak brak znacznika (`nieprzeczytaneKomentarze()`), więc tu po prostu
 * wypada. Czysta funkcja na interfejsie `Storage`, żeby dała się sprawdzić bez
 * przeglądarki.
 */
export function znacznikiWidziano(
  pamiec: Pick<Storage, 'length' | 'key' | 'getItem'>,
): Record<string, string> {
  const wynik: Record<string, string> = {};
  for (let i = 0; i < pamiec.length; i++) {
    const klucz = pamiec.key(i);
    if (!klucz || !PRZEDROSTKI_WIDZIANO.some((p) => klucz.startsWith(p))) continue;
    const wartosc = pamiec.getItem(klucz);
    if (!wartosc) continue;
    const t = new Date(wartosc).getTime();
    if (Number.isNaN(t)) continue;
    wynik[klucz] = new Date(t).toISOString();
  }
  return wynik;
}

/**
 * Rozmowy z nieprzeczytanymi dla plakietki „Rozmowy" — liczone W BAZIE
 * (`nieprzeczytane_rozmowy()`, migracja `206`), bez pobierania treści
 * wiadomości. Wcześniej pasek ściągał przy przejściach całą historię rozmów
 * (`pobierzRozmowy`) po to, żeby wyliczyć jedną liczbę.
 *
 * Baza bez `206` (podgląd na nieodświeżonym dev, okno między deployem
 * a migracją) nie gasi plakietki: wraca stara droga, ta sama co na `/rozmowy`.
 * `grupy` są potrzebne wyłącznie tej drodze zapasowej, więc przychodzą jako
 * funkcja wołana dopiero wtedy.
 */
export async function pobierzNieprzeczytaneRozmowy(
  userId: string,
  grupy: () => Promise<{ id: string; name: string }[]>,
): Promise<NieprzeczytanaRozmowa[]> {
  const widziano = typeof window !== 'undefined' ? znacznikiWidziano(window.localStorage) : {};
  const { data, error } = await supabase.rpc('nieprzeczytane_rozmowy', { widziano });
  if (!error) return zWierszyBazy(data);

  const wszystkie = await pobierzRozmowy(userId, await grupy());
  return wszystkie
    .filter((w) => w.ile > 0)
    .map(({ typ, id, tytul, ile, najnowsza }) => ({ typ, id, tytul, ile, najnowsza }));
}

/** Wiersze z `nieprzeczytane_rozmowy()` w kształcie klienta, od najświeższej
 *  (ta kolejność wybiera rozmowę do dymka w `najswiezszaNieprzeczytana`). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function zWierszyBazy(wiersze: any): NieprzeczytanaRozmowa[] {
  if (!Array.isArray(wiersze)) return [];
  return wiersze
    .filter((w) => ['mecz', 'grupa', 'dm', 'sparing'].includes(w.typ) && Number(w.ile) > 0)
    .map((w) => ({
      typ: w.typ as WpisRozmowy['typ'],
      id: String(w.id),
      tytul: (w.tytul as string | null) ?? '',
      ile: Number(w.ile),
      najnowsza: String(w.najnowsza),
    }))
    .sort((a, b) => b.najnowsza.localeCompare(a.najnowsza));
}
