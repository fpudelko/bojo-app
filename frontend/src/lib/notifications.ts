import { supabase } from './supabase';
import type { AppNotification } from '@/types';
import { pobierzMojeSparingi } from './sparingi';

/** Typy powiadomień o WIADOMOŚCIACH — dostają własną ikonę/panel w dzwonku
 *  (`NotificationBell.tsx`, chmurka obok dzwonka) zamiast ginąć w tej samej
 *  liście co „nowy mecz w grupie" czy „prośba o dołączenie" (zgłoszone
 *  wprost). Zgodnie z AGENTS.md — różowy = wyłącznie wiadomości. */
export const TYPY_WIADOMOSCI = new Set(['wiadomosc_w_meczu', 'wiadomosc_w_grupie', 'ogloszenie_w_grupie', 'wiadomosc_w_skladzie']);

/** Trasy dla powiadomień, które nie dotyczą żadnego meczu ani grupy. Bez tej
 *  mapy powiadomienie bez `event_id`/`group_id` renderowało się jako martwy,
 *  nieklikalny wiersz — mówiło „zrób coś" i nie dawało jak. */
const TYP_NA_TRASE: Record<string, string> = {
  uzupelnij_profil: '/profil',
  admin_zgloszenie_tresci: '/admin/zgloszenia',
  tresc_usunieta: '/bezpieczenstwo',
};

/** Dokąd prowadzi powiadomienie; `null`, gdy donikąd.
 *
 *  `niepotwierdzony_wpis_goscia` niesie `event_id` (do treści: „mecz X"), ale
 *  kliknięcie ma prowadzić do przejęcia wpisu, nie od razu na stronę meczu —
 *  inaczej kliknięcie nie robiłoby tego, co obiecuje treść („Potwierdź").
 *
 *  Powiadomienie o WIADOMOŚCI prowadzi wprost na zakładkę „Rozmowa"/„Tablica"
 *  (`?tab=rozmowa` dla meczu, `?tab=tablica` dla grupy), nie na domyślną
 *  zakładkę „Skład"/„Mecze" — zgłoszone wprost: kliknięcie w powiadomienie
 *  o wiadomości ma otworzyć rozmowę, nie zmuszać do drugiego kliknięcia.
 *  Ta sama reguła (typ → tab) żyje w `adresPowiadomienia()` funkcji brzegowej
 *  `supabase/functions/send-push/index.ts` (Deno, osobny runtime — nie da się
 *  współdzielić importu), bo push ma prowadzić dokładnie tam, gdzie dzwonek. */
export function celPowiadomienia(n: AppNotification): string | null {
  if (n.type === 'niepotwierdzony_wpis_goscia' && n.claimToken) {
    return `/gracz/przejmij/${n.claimToken}`;
  }
  if (n.eventId) {
    return n.type === 'wiadomosc_w_meczu' ? `/wydarzenia/${n.eventId}?tab=rozmowa` : `/wydarzenia/${n.eventId}`;
  }
  // Ogłoszenie i wiadomość na tablicy grupy (093/109) nie mają meczu —
  // prowadzą na samą grupę, na zakładkę „Rozmowa" (`tablica` w URL-u).
  if (n.groupId) {
    const naTablice = n.type === 'wiadomosc_w_grupie' || n.type === 'ogloszenie_w_grupie';
    return naTablice ? `/grupy/${n.groupId}?tab=tablica` : `/grupy/${n.groupId}`;
  }
  // Turniej (145/146). Dwa typy proszą ORGANIZATORA o decyzję — prowadzą
  // wprost do panelu, nie na publiczną stronę turnieju, którą i tak zna na
  // pamięć. Terminarz (146) prowadzi na zakładkę Terminarz — tam widać plan
  // meczów, którego dotyczy powiadomienie. Reszta (dziś: decyzja o zgłoszeniu
  // widziana przez kapitana) prowadzi na zakładkę Drużyny.
  if (n.turniejId) {
    // Prośba o zasady (230) idzie do administratora, odpowiedź do organizatora.
    if (n.type === 'turniej_prosba_o_zasady') return '/admin/bledy';
    if (n.type === 'turniej_zasady_gotowe') return `/turnieje/${n.turniejId}/panel?tab=ustawienia&sekcja=zasady`;
    if (n.type === 'turniej_zgloszenie_druzyny' || n.type === 'turniej_kapitan_przejal') {
      return `/turnieje/${n.turniejId}/panel`;
    }
    if (n.type === 'turniej_terminarz_gotowy' || n.type === 'turniej_zmiana_terminu'
        || n.type === 'turniej_nastepny_mecz') {
      return `/turnieje/${n.turniejId}?tab=terminarz`;
    }
    // Zaproszenie do drużyny (154) prowadzi na listę drużyn — stamtąd karta
    // drużyny wchodzi na jej ekran z przyciskiem dołączenia. Powiadomienie nie
    // niesie `druzyna_id` (jedyną kolumną turniejową w `notifications` jest
    // `turniej_id`), a prawdziwą drogą na jedno dotknięcie jest i tak karta
    // „Zaproszenia do drużyn" na `/moje-gry`.
    if (n.type === 'turniej_zaproszenie_do_druzyny') {
      return `/turnieje/${n.turniejId}?tab=druzyny`;
    }
    // Prośba do drużyny (186): karta „Prośby do rozpatrzenia” stoi na górze
    // strony turnieju, z „Przyjmij” i „Odrzuć” na jedno dotknięcie.
    if (n.type === 'turniej_prosba_do_druzyny') return `/turnieje/${n.turniejId}?tab=info`;
    return `/turnieje/${n.turniejId}?tab=druzyny`;
  }
  if (n.sparingId) return n.type === 'wiadomosc_w_skladzie' ? `/rozmowy/sparing/${n.sparingId}` : `/sparingi/${n.sparingId}`;
  return TYP_NA_TRASE[n.type] ?? null;
}

export function toNotif(row: any): AppNotification {
  return {
    id:        row.id,
    userId:    row.user_id,
    type:      row.type,
    title:     row.title,
    body:      row.body ?? undefined,
    eventId:   row.event_id ?? undefined,
    alertId:   row.alert_id ?? undefined,
    claimToken: row.claim_token ?? undefined,
    groupId:   row.group_id ?? undefined,
    turniejId: row.turniej_id ?? undefined,
    sparingId: row.sparing_id ?? undefined,
    readAt:    row.read_at ?? undefined,
    createdAt: row.created_at,
  };
}

export async function getMyNotifications(limit = 20): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map(toNotif);
}

/** Typy powiadomień, które proszą użytkownika o zrobienie czegoś. */
export const WYMAGA_AKCJI = new Set(['prosba_o_dolaczenie', 'reserve_claim_offered', 'pytanie_o_udzial', 'zaproszenie_na_mecz', 'turniej_zgloszenie_druzyny', 'turniej_prosba_do_druzyny', 'sparing_zgloszenie']);

/**
 * Które z tych powiadomień mają jeszcze COŚ DO ZROBIENIA.
 *
 * Powiadomienie samo w sobie nie wie, czy sprawa została załatwiona — niesie
 * tylko fakt „coś się wydarzyło". Dzwonek oznacza wszystko jako przeczytane
 * przy otwarciu, więc bez tego zapytania każdy stan wizualny jest zgadywaniem:
 * albo prośba rozpatrzona wygląda na czekającą, albo czekająca na rozpatrzoną.
 * Oba warianty już się w tej apce zdarzyły.
 *
 * Stan bierzemy stamtąd, gdzie naprawdę jest:
 *   - `prosba_o_dolaczenie` — czy w tym meczu wisi jeszcze jakiś wpis
 *     `pending_approval` (RLS pokazuje je organizatorowi),
 *   - `reserve_claim_offered` — czy MÓJ wpis w tym meczu ma nadal aktywną
 *     ofertę zwolnionego miejsca,
 *   - `pytanie_o_udzial` (097) — czy JA nadal nie odpowiedziałem, czyli nie
 *     mam ani wpisu w `event_participants`, ani jawnej odmowy w
 *     `event_declines`. Odmowa jest tu kluczowym przypadkiem: zamyka sprawę
 *     dokładnie tak samo jak dołączenie — „nie gram" to odpowiedź, nie cisza.
 *   - `turniej_zgloszenie_druzyny` (145) — czy w tym turnieju wisi jeszcze
 *     jakaś drużyna o statusie `zgloszona` (RLS pokazuje je zarządzającemu).
 *     Ziarnistość jest per turniej, nie per zgłoszenie — tak samo jak
 *     `prosba_o_dolaczenie` pyta „czy w tym MECZU jest coś do zrobienia",
 *     nie „czy dokładnie TA prośba wciąż czeka".
 *   - `sparing_zgloszenie` (241) — czy w tym sparingu czeka jeszcze drużyna.
 *
 * Zwraca zbiór identyfikatorów powiadomień, które są nadal otwarte. Błąd
 * zapytania oznacza `null` — wywołujący ma wtedy zostawić dotychczasowy
 * wygląd, a nie zgadywać w drugą stronę.
 */
export async function otwarteSprawy(
  userId: string,
  powiadomienia: AppNotification[],
): Promise<Set<string> | null> {
  const doSprawdzenia = powiadomienia.filter((n) => WYMAGA_AKCJI.has(n.type) && (n.eventId || n.turniejId || n.sparingId));
  if (doSprawdzenia.length === 0) return new Set();

  const turnieje = Array.from(new Set(
    doSprawdzenia.filter((n) => n.type === 'turniej_zgloszenie_druzyny').map((n) => n.turniejId!),
  ));
  const turniejeProsb = Array.from(new Set(
    doSprawdzenia.filter((n) => n.type === 'turniej_prosba_do_druzyny').map((n) => n.turniejId!),
  ));

  const meczeProsb = Array.from(new Set(
    doSprawdzenia.filter((n) => n.type === 'prosba_o_dolaczenie').map((n) => n.eventId!),
  ));
  const meczeOfert = Array.from(new Set(
    doSprawdzenia.filter((n) => n.type === 'reserve_claim_offered').map((n) => n.eventId!),
  ));
  // `zaproszenie_na_mecz` liczy się tak samo jak `pytanie_o_udzial`: oba
  // pytają MNIE, czy gram, i oba zamyka ta sama odpowiedź — wpis w składzie
  // albo jawna odmowa. Zaproszenie było wcześniej poza tym mechanizmem, więc
  // wisiało w panelu jako zwykła informacja, mimo że czekało na decyzję.
  const meczePytan = Array.from(new Set(
    doSprawdzenia
      .filter((n) => n.type === 'pytanie_o_udzial' || n.type === 'zaproszenie_na_mecz')
      .map((n) => n.eventId!),
  ));

  try {
    const [prosby, oferty, udzial, odmowy, zgloszeniaTurniejowe, prosbyTurniejowe, sparingi] = await Promise.all([
      meczeProsb.length
        ? supabase.from('event_participants').select('event_id')
            .eq('pending_approval', true).in('event_id', meczeProsb)
        : Promise.resolve({ data: [], error: null }),
      meczeOfert.length
        ? supabase.from('event_participants').select('event_id')
            .eq('user_id', userId).not('claim_offered_at', 'is', null).in('event_id', meczeOfert)
        : Promise.resolve({ data: [], error: null }),
      meczePytan.length
        ? supabase.from('event_participants').select('event_id')
            .eq('user_id', userId).in('event_id', meczePytan)
        : Promise.resolve({ data: [], error: null }),
      meczePytan.length
        ? supabase.from('event_declines').select('event_id')
            .eq('user_id', userId).in('event_id', meczePytan)
        : Promise.resolve({ data: [], error: null }),
      turnieje.length
        ? supabase.from('turniej_druzyny').select('turniej_id')
            .eq('status', 'zgloszona').in('turniej_id', turnieje)
        : Promise.resolve({ data: [], error: null }),
      // Prośby do drużyny (186): RLS oddaje tylko te, które ja mogę rozpatrzyć
      // (albo moje własne, ale tych nie ma w moich powiadomieniach-prośbach).
      turniejeProsb.length
        ? supabase.from('turniej_prosby').select('turniej_id')
            .eq('status', 'czeka').neq('user_id', userId).in('turniej_id', turniejeProsb)
        : Promise.resolve({ data: [], error: null }),
      // Zgłoszeń do sparingu nie da się czytać wprost (241), liczy je baza.
      doSprawdzenia.some((n) => n.type === 'sparing_zgloszenie')
        ? pobierzMojeSparingi().catch(() => null)
        : Promise.resolve([]),
    ]);
    if (prosby.error || oferty.error || udzial.error || odmowy.error || zgloszeniaTurniejowe.error || !sparingi) return null;

    const zProsbami = new Set((prosby.data ?? []).map((r: any) => r.event_id as string));
    const zOfertami = new Set((oferty.data ?? []).map((r: any) => r.event_id as string));
    const zOdpowiedzia = new Set([
      ...(udzial.data ?? []).map((r: any) => r.event_id as string),
      ...(odmowy.data ?? []).map((r: any) => r.event_id as string),
    ]);
    const zNieprzyjetymiDruzynami = new Set(
      (zgloszeniaTurniejowe.data ?? []).map((r: any) => r.turniej_id as string),
    );
    // Bez migracji 186 tabeli nie ma: prośby traktujemy jak rozpatrzone.
    const zCzekajacymiProsbami = new Set(
      (prosbyTurniejowe.error ? [] : prosbyTurniejowe.data ?? []).map((r: any) => r.turniej_id as string),
    );

    const zCzekajacymiRywalami = new Set(sparingi.filter((x) => x.ileCzeka > 0).map((x) => x.id));

    return new Set(
      doSprawdzenia
        .filter((n) => {
          if (n.type === 'prosba_o_dolaczenie') return zProsbami.has(n.eventId!);
          if (n.type === 'reserve_claim_offered') return zOfertami.has(n.eventId!);
          if (n.type === 'turniej_zgloszenie_druzyny') return zNieprzyjetymiDruzynami.has(n.turniejId!);
          if (n.type === 'turniej_prosba_do_druzyny') return zCzekajacymiProsbami.has(n.turniejId!);
          if (n.type === 'sparing_zgloszenie') return zCzekajacymiRywalami.has(n.sparingId!);
          return !zOdpowiedzia.has(n.eventId!);
        })
        .map((n) => n.id),
    );
  } catch {
    return null;
  }
}

export async function markRead(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids)
    .is('read_at', null);
}

/**
 * Oznacza jako przeczytane WSZYSTKIE powiadomienia o wiadomościach.
 *
 * Woła to ekran `/rozmowy` przy wejściu — jeden do jednego z tym, co robił
 * panel chmurki w nagłówku, zanim panel odszedł. Bez tego wiersze
 * `TYPY_WIADOMOSCI` nie mają już w aplikacji ŻADNEJ drogi do przeczytania:
 * zostają w bazie na zawsze, a plakietka na ikonie aplikacji (liczona z
 * `notifications` — tak samo w `public/sw.js`) nigdy nie gaśnie.
 *
 * Stan „nieprzeczytane" samej rozmowy tego nie dotyczy — ten liczy się ze
 * znaczników ostatniej wizyty (`wszystkieRozmowyMeczow`,
 * `rozmowyGrupZNieprzeczytanymi`, `dm`), nie z tabeli powiadomień.
 */
export async function oznaczWiadomosciPrzeczytane(userId: string): Promise<void> {
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .in('type', Array.from(TYPY_WIADOMOSCI))
    .is('read_at', null);
}
