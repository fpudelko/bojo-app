// Udostępnianie meczu: jeden adres i jeden tekst dla całej aplikacji.
//
// Skąd to się wzięło. Strona meczu miała DWA różne linki pod przyciskami o tej
// samej nazwie „Udostępnij": pasek górny wysyłał `window.location.href`
// (/wydarzenia/<uuid>), a panel „Zaproś" — /d/<kod>. Do tego
// `navigator.share` dostawał sam adres, bez daty, miejsca i ceny, więc na
// czacie lądował goły odnośnik. Post na grupie WhatsApp niósł więcej informacji
// niż udostępnienie z Bojo — czyli dokładnie odwrotnie, niż obiecuje produkt.
import { zDopiskiemZrodla } from './odslony';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { sportEmoji } from './sports';
import { eventDisplayTitle } from './eventTitle';
import { miejsceKrotko } from './utils';
import { plural, withCount } from './plural';
import { momentZapisu } from './events';
import { kolejkaRezerwy } from './kolejkaRezerwy';
import type { EventItem, EventParticipant } from '@/types';
import { zl } from './kwota';
import { PAYMENT_METHOD_LABELS } from './payments';

/**
 * Kanoniczny adres meczu.
 *
 * Celowo NIE `/d/{joinCode}`, choć jest krótszy: `robots.ts` trzyma `/d/` poza
 * indeksowaniem (kod dołączenia to jedyna kontrola dostępu do meczu
 * prywatnego), a crawlery Facebooka i WhatsAppa respektują robots.txt — więc
 * krótki link leci na czat BEZ podglądu. Trasa `/d/[code]` żyje dalej dla
 * linków już rozesłanych, po prostu nie jest tym, co proponujemy do wysłania.
 */
export function eventUrl(eventId: string, origin: string): string {
  return `${origin.replace(/\/+$/, '')}/wydarzenia/${eventId}`;
}

/** Pola meczu potrzebne do złożenia tekstu — węższe niż cały `EventItem`,
 *  żeby dało się to wołać także z listy, gdzie wiersz bywa niepełny. */
export type DaneDoUdostepnienia = Pick<
  EventItem,
  'sport' | 'title' | 'maxPlayers' | 'date' | 'time' | 'endTime' | 'costGrosze'
> & Partial<Pick<EventItem,
  'fieldName' | 'fieldAddress' | 'fieldCity' | 'customLocationName' | 'customAddress' | 'district' | 'goalkeepersEnabled'
  | 'requireApproval' | 'acceptedPaymentMethods'
>>;

/** „18:00" z „18:00:00" — baza zwraca godziny z sekundami, czat ich nie potrzebuje. */
function hhmm(t?: string | null): string {
  return (t ?? '').slice(0, 5);
}

/**
 * Stan zapisów w chwili wysyłania — opcjonalny, bo `eventShareText()` woła się
 * też z listy, gdzie składu nie ma pod ręką. Bez tego wiadomość mówiła zawsze
 * „14 miejsc", niezależnie od tego, czy brakuje dwóch osób, czy mecz dopiero
 * powstał — a to jest dokładnie pytanie, z którym organizator wraca na grupę
 * (audyt 2026-09-12, ustalenie `S-5`): „ile jeszcze brakuje" i „czy trzeba
 * konto". Pola nazwane po polach `EventItem`, żeby wywołujący przekazywał je
 * wprost bez tłumaczenia.
 */
export interface StanUdostepnienia {
  /** Wolne miejsca w składzie — `wolneMiejscaWgRol(regulars, event).razem`. */
  wolneMiejsca: number;
  reserveEnabled: boolean;
  /** Migracja `141` — organizator zamknął zapisy; wygrywa nad kompletem. */
  zapisyZamkniete: boolean;
}

/**
 * Cztery (albo pięć) linii do wklejenia na czat:
 *
 *   ⚽ Piłka nożna 7v7
 *   środa, 12 sierpnia · 18:00–19:30
 *   Orlik Sołacz, ul. Niestachowska 8
 *   Zostały 2 miejsca · 20 zł od osoby
 *   Zapisujesz się bez zakładania konta.
 *
 * Bez języka marketingowego i bez wołania o kliknięcie — to ma wyglądać jak
 * dobrze napisany post organizatora, nie jak reklama aplikacji. Adres meczu
 * dokładany jest osobno (patrz `shareEvent`), żeby podgląd linku nadal działał.
 *
 * Bez `stan` (wywołania z listy, gdzie składu nie ma) linia miejsc zostaje
 * dokładnie taka jak dotąd — to jest bezpiecznik wsteczny, nie ozdoba.
 */
// `withCount` zamiast reguły `n < 5`: ta myli się na 12–14, a 14 to domyślny
// skład piłkarski w kreatorze — czyli najczęstsza liczba w całej aplikacji.
//
// Wydzielone z `eventShareText()` (F-4, docs/faza1-organizator-plan.md), żeby
// `tekstSkladu()` liczyła DOKŁADNIE to samo — dwa teksty pokazujące ten sam
// stan meczu nie mogą się rozjechać w jednej z dwóch liczb, które gracz
// faktycznie sprawdza przed kliknięciem.
function liniaMiejscICeny(
  e: Pick<DaneDoUdostepnienia, 'maxPlayers' | 'costGrosze'>,
  stan?: StanUdostepnienia,
): string {
  const opisMiejsc = (() => {
    if (!stan) return withCount(e.maxPlayers, 'miejsce', 'miejsca', 'miejsc');
    if (stan.zapisyZamkniete) return 'Zapisy zamknięte';
    if (stan.wolneMiejsca > 0) {
      // Czasownik odmienia się TAK SAMO jak rzeczownik: „Zostało 1 miejsce",
      // „Zostały 3 miejsca", „Zostało 8 miejsc" — ten sam wyjątek 12-14, który
      // `plural()` już liczy, więc druga, osobna reguła by się z nim rozjechała.
      const czasownik = plural(stan.wolneMiejsca, 'Zostało', 'Zostały', 'Zostało');
      return `${czasownik} ${withCount(stan.wolneMiejsca, 'miejsce', 'miejsca', 'miejsc')}`;
    }
    return stan.reserveEnabled ? 'Komplet, wejdź na rezerwę' : 'Komplet';
  })();
  const cena = e.costGrosze > 0
    ? `${zl(e.costGrosze)} od osoby`
    : 'za darmo';
  return `${opisMiejsc} · ${cena}`;
}

/** Argument, którym organizator przebija opór graczy przed zakładaniem konta
 *  — pada TYLKO wtedy, gdy da się go uczciwie złożyć: ta sama bramka, która na
 *  stronie meczu decyduje, czy pokazać „Dołącz bez konta" zamiast „Komplet —
 *  zapisy zamknięte" (`EventDetailClient.tsx`, ustalenie `P-7`). Obietnica bez
 *  pokrycia byłaby tu gorsza niż jej brak. `null`, gdy zdania nie da się złożyć
 *  uczciwie — wywołujący pomija linię zamiast wstawiać pustkę. */
function zdanieBezKonta(stan?: StanUdostepnienia): string | null {
  if (stan && !stan.zapisyZamkniete && (stan.wolneMiejsca > 0 || stan.reserveEnabled)) {
    return 'Zapisujesz się bez zakładania konta.';
  }
  return null;
}

export function eventShareText(e: DaneDoUdostepnienia, stan?: StanUdostepnienia): string {
  const linie: string[] = [];

  linie.push(`${sportEmoji(e.sport)} ${eventDisplayTitle({
    title: e.title, sport: e.sport, maxPlayers: e.maxPlayers,
  })}`);

  let kiedy: string;
  try {
    kiedy = format(parseISO(e.date), 'EEEE, d MMMM', { locale: pl });
  } catch {
    kiedy = e.date;
  }
  const start = hhmm(e.time);
  const koniec = hhmm(e.endTime);
  // Półpauza, nie myślnik — to zakres godzin, a nie dywiz.
  linie.push(`${kiedy} · ${koniec ? `${start}–${koniec}` : start}`);

  const gdzie = miejsceKrotko(e);
  linie.push(gdzie);

  // Sposób płatności w nawiasie po cenie (audyt Lovable, D3): gracz pyta
  // „BLIK czy gotówka" zaraz po „ile", więc odpowiedź stoi w tej samej linii.
  const metody = e.costGrosze > 0 ? opisMetodPlatnosci(e.acceptedPaymentMethods) : null;
  linie.push(metody ? `${liniaMiejscICeny(e, stan)} (${metody})` : liniaMiejscICeny(e, stan));

  const zdanie = zdanieBezKonta(stan);
  if (zdanie) linie.push(zdanie);
  // Bez tej linii gracz z zaproszenia klikał „Zapisz się" i dopiero na stronie
  // dowiadywał się, że czeka na decyzję organizatora (D3).
  if (e.requireApproval) linie.push('Organizator zatwierdza każdy zapis.');

  return linie.join('\n');
}

/**
 * The message for the "Brakuje N" card (Lovable review 21.12, P3): what an
 * organiser writes on the group when people are missing, with the number in
 * it. Shorter than the full invitation on purpose; the group already knows the
 * match, it needs the gap and the price.
 *
 *   ⚽ Czwartek, 11 lutego, 18:00, Boisko przy Termach Maltańskich, Poznań
 *   Brakuje nam 11 osób, 20 zł od osoby (gotówka).
 *   Wpisujcie się z linku, bez zakładania konta.
 */
export function tekstBrakujacych(e: DaneDoUdostepnienia, brakuje: number): string {
  let kiedy: string;
  try {
    kiedy = format(parseISO(e.date), 'EEEE, d MMMM', { locale: pl });
  } catch {
    kiedy = e.date;
  }
  kiedy = kiedy.charAt(0).toUpperCase() + kiedy.slice(1);
  const metody = e.costGrosze > 0 ? opisMetodPlatnosci(e.acceptedPaymentMethods) : null;
  const cena = e.costGrosze > 0 ? `${zl(e.costGrosze)} od osoby${metody ? ` (${metody})` : ''}` : 'za darmo';
  return [
    `${sportEmoji(e.sport)} ${kiedy}, ${hhmm(e.time)}, ${miejsceKrotko(e)}`,
    `Brakuje nam ${withCount(brakuje, 'osoby', 'osób', 'osób')}, ${cena}.`,
    'Wpisujcie się z linku, bez zakładania konta.',
  ].join('\n');
}

/** „BLIK lub gotówka" z listy metod; `null`, gdy organizator żadnej nie podał. */
export function opisMetodPlatnosci(metody?: EventItem['acceptedPaymentMethods']): string | null {
  if (!metody || metody.length === 0) return null;
  const nazwy = metody
    .filter((m) => PAYMENT_METHOD_LABELS[m])
    .map((m) => (m === 'blik' ? PAYMENT_METHOD_LABELS[m] : PAYMENT_METHOD_LABELS[m].toLowerCase()));
  if (nazwy.length === 0) return null;
  if (nazwy.length === 1) return nazwy[0];
  return `${nazwy.slice(0, -1).join(', ')} lub ${nazwy[nazwy.length - 1]}`;
}

/**
 * Cztery linie o odwołanym meczu — do wysłania tam, gdzie ekipa rozmawia.
 *
 * PO CO. `cancelEvent()` powiadamia uczestników Z KONTEM (migracja `070`, plus
 * push). Wyzwalacz ma warunek `user_id IS NOT NULL`, więc GOŚĆ BEZ KONTA nie
 * dostaje nic — a to jest zwykle ta część składu, którą organizator dopiero
 * przyprowadził. Bez tej wiadomości człowiek przyjeżdża na boisko.
 *
 * Świadomie ta sama forma co `eventShareText`: kto dostał zaproszenie, dostaje
 * odwołanie w tym samym kształcie i rozpoznaje je bez czytania.
 */
export function tekstOdwolania(e: DaneDoUdostepnienia, notatka?: string): string {
  const tytul = eventDisplayTitle({ title: e.title, sport: e.sport, maxPlayers: e.maxPlayers });

  let kiedy: string;
  try {
    kiedy = format(parseISO(e.date), 'EEEE, d MMMM', { locale: pl });
  } catch {
    kiedy = e.date;
  }

  const gdzie = miejsceKrotko(e);

  const linie = [
    `❌ Odwołane: ${tytul}`,
    `${kiedy} · ${hhmm(e.time)}`,
    gdzie,
    'Mecz się nie odbędzie.',
  ];
  // Ta sama notatka, którą organizator wpisał w oknie odwołania (migracja
  // `142`) — na czacie ma ją zobaczyć w tej samej wiadomości, nie osobnym
  // wpisem zaraz pod nią. Dopisana na końcu: „Mecz się nie odbędzie" ma
  // zostać pierwszym, jednoznacznym zdaniem niezależnie od długości notatki.
  if (notatka && notatka.trim()) linie.push(notatka.trim());
  return linie.join('\n');
}

/** Otwiera arkusz udostępniania z informacją o odwołaniu; bez `url`, bo nie ma
 *  po co klikać w mecz, który się nie odbędzie — liczy się sama wiadomość. */
export async function udostepnijOdwolanie(e: DaneDoUdostepnienia, notatka?: string): Promise<WynikUdostepnienia> {
  const text = tekstOdwolania(e, notatka);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Mecz odwołany', text });
      return 'shared';
    } catch {
      return 'failed';
    }
  }

  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/**
 * Cztery linie o meczu, który jednak się odbędzie.
 *
 * PO CO. Migracja `139` powiadamia o przywróceniu DOKŁADNIE te osoby, które
 * dostały wcześniej `mecz_odwolany` — ale gość bez konta i tak dostaje mail
 * tylko wtedy, gdy ma zapisany adres, a kto go nie podał, nie dowie się
 * niczym poza czatem. Ten sam powód, dla którego istnieje `tekstOdwolania`.
 *
 * Świadomie ta sama czterolinijkowa forma co `eventShareText`
 * i `tekstOdwolania`: ekipa rozpoznaje kształt bez czytania, a różnicę niesie
 * pierwsza linia.
 */
export function tekstPrzywrocenia(e: DaneDoUdostepnienia): string {
  const tytul = eventDisplayTitle({ title: e.title, sport: e.sport, maxPlayers: e.maxPlayers });

  let kiedy: string;
  try {
    kiedy = format(parseISO(e.date), 'EEEE, d MMMM', { locale: pl });
  } catch {
    kiedy = e.date;
  }

  const gdzie = miejsceKrotko(e);

  const start = hhmm(e.time);
  const koniec = hhmm(e.endTime);

  return [
    `✅ Wraca: ${tytul}`,
    `${kiedy} · ${koniec ? `${start}–${koniec}` : start}`,
    gdzie,
    'Mecz jednak się odbędzie.',
  ].join('\n');
}

/**
 * Wiadomość o zmianie w meczu — z wypunktowaniem „było → jest".
 *
 * PO CO. `065` i `114` powiadamiają uczestników Z KONTEM, `133` — gości
 * z zapisanym adresem. Zostaje gość bez adresu, czyli zwykle ta część składu,
 * którą organizator sam przyprowadził. Dla niego czat jest jedynym kanałem —
 * dokładnie ten sam powód, dla którego istnieje `tekstOdwolania`.
 *
 * `zmiany` przychodzą gotowe z `lib/zmianyMeczu.ts`, żeby nie było dwóch
 * niezależnych opisów tej samej zmiany: to, co widzi organizator w oknie
 * potwierdzenia, i to, co wysyła na czat, musi być tym samym zdaniem.
 */
export function tekstZmiany(
  e: DaneDoUdostepnienia,
  zmiany: { etykieta: string; przed: string; po: string }[],
): string {
  const tytul = eventDisplayTitle({ title: e.title, sport: e.sport, maxPlayers: e.maxPlayers });

  let kiedy: string;
  try {
    kiedy = format(parseISO(e.date), 'EEEE, d MMMM', { locale: pl });
  } catch {
    kiedy = e.date;
  }

  const gdzie = miejsceKrotko(e);

  const start = hhmm(e.time);
  const koniec = hhmm(e.endTime);

  return [
    `🔄 Zmiana: ${tytul}`,
    ...zmiany.map((z) => `${z.etykieta}: ${z.przed} → ${z.po}`),
    '',
    `${kiedy} · ${koniec ? `${start}–${koniec}` : start}`,
    gdzie,
  ].join('\n');
}

/** Otwiera arkusz udostępniania z opisem zmiany. Z adresem meczu — inaczej niż
 *  przy odwołaniu, bo tutaj jest po co kliknąć: aktualny stan składu i miejsca
 *  jest właśnie tym, co ekipa ma sprawdzić. */
export async function udostepnijZmiane(
  e: DaneDoUdostepnienia,
  zmiany: { etykieta: string; przed: string; po: string }[],
  url: string,
): Promise<WynikUdostepnienia> {
  const text = tekstZmiany(e, zmiany);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Zmiana w meczu', text, url });
      return 'shared';
    } catch {
      return 'failed';
    }
  }

  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/**
 * Otwiera arkusz udostępniania z informacją o przywróceniu meczu.
 *
 * W ODRÓŻNIENIU OD ODWOŁANIA — z adresem meczu. Przy odwołaniu link nie ma po
 * co istnieć, bo nie ma w co klikać; tutaj jest odwrotnie: to jest zaproszenie
 * z powrotem do składu, więc adres jest w nim najważniejszy.
 */
export async function udostepnijPrzywrocenie(
  e: DaneDoUdostepnienia,
  url: string,
): Promise<WynikUdostepnienia> {
  const text = tekstPrzywrocenia(e);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Mecz jednak się odbędzie', text, url });
      return 'shared';
    } catch {
      return 'failed';
    }
  }

  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** Tekst + adres w jednej linijce niżej — to samo, co dziś robi fallback
 *  schowka w `shareEvent()`. Wydzielone, żeby przyciski „Kopiuj link" (pasek
 *  meczu, panel „Zaproś") nie kopiowały gołego adresu — to ten sam
 *  błąd, który `shareEvent()` naprawiał dla `navigator.share`. */
export function textDoKopiowania(e: DaneDoUdostepnienia, url: string, stan?: StanUdostepnienia): string {
  return `${eventShareText(e, stan)}\n${url}`;
}

export type WynikUdostepnienia = 'shared' | 'copied' | 'failed';

/**
 * Otwiera systemowy arkusz udostępniania, a gdy przeglądarka go nie ma —
 * kopiuje tekst razem z adresem do schowka.
 *
 * `url` przekazujemy osobno od `text`, żeby cel udostępnienia mógł zbudować
 * podgląd linku. Anulowanie arkusza przez użytkownika też zwraca `'failed'` —
 * wywołujący ma wtedy NIC nie pokazywać, bo to nie jest błąd.
 */
export async function shareEvent(
  e: DaneDoUdostepnienia,
  urlBazowy: string,
  stan?: StanUdostepnienia,
  /** The organiser's own wording from the "Mecz gotowy" preview (5A). Empty
   *  or missing falls back to the generated text. */
  tekstWlasny?: string,
): Promise<WynikUdostepnienia> {
  const wlasny = tekstWlasny?.trim();
  const text = wlasny || eventShareText(e, stan);
  const title = eventDisplayTitle({ title: e.title, sport: e.sport, maxPlayers: e.maxPlayers });
  // `?z=link` odróżnia wejście z wysłanego linku od wpisanego adresu (migracja 217).
  const url = zDopiskiemZrodla(urlBazowy, 'link');

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch {
      return 'failed';
    }
  }

  try {
    await navigator.clipboard.writeText(wlasny ? `${wlasny}\n${url}` : textDoKopiowania(e, url, stan));
    return 'copied';
  } catch {
    return 'failed';
  }
}

/**
 * Skład ponumerowaną listą — to jest to, co organizator dziś wkleja ręcznie
 * na WhatsApp: „1. Marek 2. Kuba … 12. ___ 13. ___ — brakuje dwóch". Bojo
 * prowadzi tę listę lepiej (twardy limit, rezerwa, kolejność), ale nie umiało
 * jej wysłać (F-4, docs/faza1-organizator-plan.md).
 *
 * Ostatnie dwie linie (miejsca/cena, „bez konta") liczą DOKŁADNIE to samo co
 * `eventShareText()` — `liniaMiejscICeny()`/`zdanieBezKonta()` są wspólne, więc
 * oba teksty nie mogą pokazać dwóch różnych liczb wolnych miejsc.
 *
 *   ⚽ Piłka nożna 7v7 · czwartek, 25 września · 18:00
 *   Orlik Sołacz
 *
 *   Skład 10/14:
 *   1. Marek Kowalski
 *   2. Kuba Nowak 🧤
 *   …
 *   10. Ola Wiśniewska
 *   11–14: wolne
 *
 *   Rezerwa: Adam Z., Piotr K.
 *   Zostały 4 miejsca · 20,00 zł od osoby
 *   Zapisujesz się bez zakładania konta.
 *
 * @param regulars skład (`is_reserve = false`), bez obserwujących i
 *   oczekujących na akceptację — nie grają, nie mają co robić na liście.
 * @param rezerwa  WSZYSTKIE wpisy `is_reserve = true` z tego meczu; kolejność
 *   liczy `kolejkaRezerwy()` (ta sama reguła co baza), więc wywołujący nie
 *   sortuje niczego z góry.
 */
export function tekstSkladu(
  e: DaneDoUdostepnienia,
  regulars: EventParticipant[],
  rezerwa: EventParticipant[],
  stan?: StanUdostepnienia,
): string {
  const linie: string[] = [];

  let kiedy: string;
  try {
    kiedy = format(parseISO(e.date), 'EEEE, d MMMM', { locale: pl });
  } catch {
    kiedy = e.date;
  }
  linie.push(`${sportEmoji(e.sport)} ${eventDisplayTitle({
    title: e.title, sport: e.sport, maxPlayers: e.maxPlayers,
  })} · ${kiedy} · ${hhmm(e.time)}`);

  const gdzie = miejsceKrotko(e);
  linie.push(gdzie);
  linie.push('');

  const posortowani = [...regulars].sort((a, b) => momentZapisu(a).localeCompare(momentZapisu(b)));
  linie.push(`Skład ${posortowani.length}/${e.maxPlayers}:`);
  posortowani.forEach((p, i) => {
    linie.push(`${i + 1}. ${p.name}${p.isGoalkeeper ? ' 🧤' : ''}`);
  });
  const wolne = e.maxPlayers - posortowani.length;
  if (wolne === 1) linie.push(`${e.maxPlayers}: wolne`);
  else if (wolne > 1) linie.push(`${posortowani.length + 1}–${e.maxPlayers}: wolne`);

  // Dwie osobne kolejki przy bramkarzach — pole, potem bramkarze, każda we
  // WŁASNEJ kolejności rozdawania ofert. Bez podziału na role, gdy mecz ich
  // nie rozróżnia: `kolejkaRezerwy(…, false, false)` ignoruje wtedy rolę.
  const gkEnabled = e.goalkeepersEnabled ?? false;
  const wKolejce = gkEnabled
    ? [...kolejkaRezerwy(rezerwa, true, false), ...kolejkaRezerwy(rezerwa, true, true)]
    : kolejkaRezerwy(rezerwa, false, false);
  if (wKolejce.length > 0) {
    linie.push('');
    linie.push(`Rezerwa: ${wKolejce.map((p) => p.name).join(', ')}`);
  }

  linie.push(liniaMiejscICeny(e, stan));
  const zdanie = zdanieBezKonta(stan);
  if (zdanie) linie.push(zdanie);

  return linie.join('\n');
}

/** Otwiera systemowy arkusz udostępniania ze składem; bez `url` w
 *  `navigator.share` — to wiadomość do ludzi, którzy już mają link (są w
 *  meczu albo dostali go wcześniej), więc adres jest już w tekście przez
 *  `textDoKopiowania()` wyłącznie na ścieżce schowka. */
export async function udostepnijSklad(
  e: DaneDoUdostepnienia,
  regulars: EventParticipant[],
  rezerwa: EventParticipant[],
  url: string,
  stan?: StanUdostepnienia,
): Promise<WynikUdostepnienia> {
  const text = tekstSkladu(e, regulars, rezerwa, stan);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Skład meczu', text, url });
      return 'shared';
    } catch {
      return 'failed';
    }
  }

  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}
