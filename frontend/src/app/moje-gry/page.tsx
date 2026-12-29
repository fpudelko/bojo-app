'use client';

import { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn, Users } from 'lucide-react';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { czytajPamiec, zapiszPamiec, uidZSesji, usePrzedMalowaniem } from '@/lib/pamiecEkranu';
import { getMyParticipatedEvents, getMyGroupEvents, OKNO_ROZLICZEN_DNI, type MyEventRelation } from '@/lib/events';
import { terazWPolsce } from '@/lib/czasPolski';
import { isUpcoming } from '@/lib/eventDates';
import { getCommentsForUnread, policzNieprzeczytanePerWydarzenie, kluczRozmowyWidziano } from '@/lib/comments';
import { splitMyEvents } from '@/lib/myEvents';
import { EventBrowseCard } from '@/components/EventBrowseCard';
import { DoRozliczeniaSection, GroupGamesSection, InvitesSection } from '@/components/home/dashboard/DashboardSections';
import { doRozliczenia } from '@/lib/myEvents';
import PustyStanMeczow from '@/components/home/dashboard/PustyStanMeczow';
import { useMyInvites } from '@/lib/useMyInvites';
import ZaproszeniaTurniejowe from '@/components/turnieje/ZaproszeniaTurniejowe';
import MojeTurniejeSekcja from '@/components/turnieje/MojeTurniejeSekcja';
import MojeSparingi from '@/components/sparingi/MojeSparingi';
import KartaTurniejuNaZywo, { useTurniejeNaPasek } from '@/components/turnieje/KartaTurniejuNaZywo';
import EkranLadowania from '@/components/ui/EkranLadowania';
import TytulEkranu from '@/components/layout/TytulEkranu';
import MobileIdentityRow from '@/components/layout/MobileIdentityRow';
import type { EventItem } from '@/types';

// NO TABS since 2026-12-05 (owner: "będzie czyściej"). The screen is one
// list: invitations, my matches, watched matches, my crew's matches and my
// tournaments, each section only when it has something. History moved to
// the profile (`/profil/historia`). Old links with `?tab=` still work:
// `historia` goes there, the rest land here (everything is on one screen).
function MojeGryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<{ event: EventItem; relation: MyEventRelation }[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const staraZakladka = searchParams.get('tab');
  useEffect(() => {
    if (staraZakladka === 'historia') router.replace('/profil/historia');
    else if (staraZakladka) router.replace('/moje-gry', { scroll: false });
  }, [staraZakladka, router]);

  const { open: openInvites, statusFor: inviteStatusFor, loading: invitesLoading } = useMyInvites();
  const turniejeNaPasek = useTurniejeNaPasek();

  // LAST LIST FIRST, FRESH LIST RIGHT AFTER (2026-12-05, "4 seconds of empty
  // cards"; 2026-12-07 moved to `lib/pamiecEkranu.ts`). The previous answer
  // is drawn before the first paint (memory, then sessionStorage) and the
  // query replaces it. The id comes from storage while auth is settling, so
  // a reload does not wait for `getSession()`, and the effects key on the id
  // string, not the `user` object, so a token refresh does not refetch.
  const uid = user?.id ?? (authLoading ? uidZSesji() : null);
  type Zapis = { event: EventItem; relation: MyEventRelation }[];
  usePrzedMalowaniem(() => {
    if (!uid) return;
    const zapis = czytajPamiec<Zapis>(`moje-mecze:${uid}`);
    if (zapis) { setItems(zapis); setLoading(false); }
  }, [uid]);

  useEffect(() => {
    if (!uid) { if (!authLoading) setLoading(false); return; }
    setLoadError(false);
    const zPamieci = czytajPamiec<Zapis>(`moje-mecze:${uid}`) !== undefined;
    let aktualne = true;
    getMyParticipatedEvents(uid, oknoMoichMeczow())
      .then((v) => { if (!aktualne) return; setItems(v); zapiszPamiec(`moje-mecze:${uid}`, v); })
      .catch(() => { if (aktualne && !zPamieci) setLoadError(true); })
      .finally(() => { if (aktualne) setLoading(false); });
    return () => { aktualne = false; };
  }, [uid, authLoading]);

  // MECZE MOICH EKIP, DO KTÓRYCH JESZCZE NIE DOŁĄCZYŁEM. Przyszło tu razem
  // z likwidacją drugiego pulpitu na „/" — i jako JEDYNA sekcja stamtąd, bo
  // jako jedyna niosła treść, której nie ma nigdzie indziej. Reszta miała już
  // swoje miejsca: otwarte mecze to zakładka „Szukaj", obserwowane i historia
  // to zakładki obok, ekipy to `/grupy`, a „Jak to działa" i FAQ mają własne
  // strony (`/jak-dziala-bojo`, `/faq`).
  //
  // Bez tego przeniesienia gracz nie miałby ANI JEDNEGO miejsca, w którym widzi
  // „moja ekipa gra, a mnie jeszcze nie ma" — pozostałe listy tutaj pokazują
  // mecze, w których już jest. To jest pętla, po którą wraca się do aplikacji.
  const [groupEvents, setGroupEvents] = useState<EventItem[]>([]);
  // Secondary: starts only once the main list is on screen (cached or fresh),
  // so it never competes with it; its own last answer is shown meanwhile.
  usePrzedMalowaniem(() => {
    if (!uid) return;
    const zapis = czytajPamiec<EventItem[]>(`mecze-ekip:${uid}`);
    if (zapis) setGroupEvents(zapis.filter(isUpcoming));
  }, [uid]);
  useEffect(() => {
    if (!uid) { if (!authLoading) setGroupEvents([]); return; }
    if (loading) return;
    let aktualne = true;
    getMyGroupEvents(uid)
      .then((evs) => { if (!aktualne) return; setGroupEvents(evs.filter(isUpcoming)); zapiszPamiec(`mecze-ekip:${uid}`, evs); })
      .catch(() => {});
    return () => { aktualne = false; };
  }, [uid, authLoading, loading]);

  // Relacja do meczu ekipy liczona z `items`, bez osobnego zapytania:
  // `getMyParticipatedEvents` bierze WSZYSTKIE moje wiersze z
  // `event_participants` plus mecze, które organizuję, więc brak meczu na tej
  // liście naprawdę znaczy „nie mam z nim nic wspólnego".
  const statusMeczuEkipy = useCallback((event: EventItem): MyEventRelation => ({
    isOrganizer: event.organizerId === uid,
    status: items.find((i) => i.event.id === event.id)?.relation.status ?? 'none',
  }), [items, uid]);

  // Plakietki „nieprzeczytane" na kartach meczów — jedno zapytanie dla
  // wszystkich naraz (gram/organizuję/rezerwa, patrz `getMyActiveEventIds`).
  const [unreadByEvent, setUnreadByEvent] = useState<Record<string, number>>({});
  // Ids come from `items` (2026-12-05): the same set `getMyActiveEventIds()`
  // gives (playing, reserve, organizing), but only within the loaded window.
  // Before, it re-read every participation ever and every comment of every
  // past match, to badge a handful of cards.
  const idsAktywnych = useMemo(() => items
    .filter(({ relation }) => relation.isOrganizer || relation.status === 'playing' || relation.status === 'reserve')
    .map(({ event }) => event.id)
    .sort()
    .join(','), [items]);
  useEffect(() => {
    if (!uid || !idsAktywnych) { setUnreadByEvent({}); return; }
    let aktualne = true;
    getCommentsForUnread(idsAktywnych.split(','))
      .then((comments) => { if (aktualne) setUnreadByEvent(
        policzNieprzeczytanePerWydarzenie(comments, uid, (eventId) => window.localStorage.getItem(kluczRozmowyWidziano(eventId))),
      ); })
      .catch(() => {});
    return () => { aktualne = false; };
  }, [uid, idsAktywnych]);

  // Cancelled games never count as "upcoming" — they drop into History so the
  // calendar only shows games that are actually happening. Observing is split
  // out: seeing it next to real sign-ups reads as "I'm in". Organizing and
  // playing stay together in one list — both are "your match".
  const { history, playing, observing } = splitMyEvents(items);

  // TRZY KUBEŁKI WG RELACJI, nie jeden wyróżniony mecz na górze (zgłoszone
  // wprost: „bez sensu jest ten jeden osobny najbliższy mecz"). Przy podziale
  // na „Grasz" / „Organizujesz" pierwszy element pierwszej sekcji I TAK jest
  // meczem najbliższym w czasie — `splitMyEvents` sortuje rosnąco po terminie —
  // więc osobna karta-hero mówiła to, co lista mówi sama.
  //
  // Podstawą jest `playing` (czyli `upcoming` bez obserwowanych, bo te mają
  // własną zakładkę). Kubełki są ROZŁĄCZNE i razem pokrywają całość:
  const graszWidoczne = playing.filter((r) => r.relation.status === 'playing');
  const organizujeszWidoczne = playing.filter((r) => r.relation.isOrganizer && r.relation.status !== 'playing');
  // Reszta: rezerwa i czekanie na akceptację na CUDZYM meczu. Osobna sekcja,
  // bo „Grasz" byłoby nieprawdą (nie masz miejsca w składzie), a wrzucenie ich
  // pod „Organizujesz" jest bez sensu. Pokazuje się tylko wtedy, gdy jest co
  // pokazać — u większości ludzi nie będzie jej nigdy.
  const pozostaleWidoczne = playing.filter((r) => r.relation.status !== 'playing' && !r.relation.isOrganizer);
  const wszystkieNadchodzace = [...graszWidoczne, ...organizujeszWidoczne, ...pozostaleWidoczne]
    .sort((a, b) => `${a.event.date} ${a.event.time ?? ''}`.localeCompare(`${b.event.date} ${b.event.time ?? ''}`));

  if (!authLoading && !user) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4">
          <div className="text-center max-w-sm">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50">
              <Users className="w-7 h-7 text-primary-700" />
            </div>
            <h1 className="font-display text-2xl font-bold text-ink mb-2">Twoje mecze</h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">Zaloguj się, aby zobaczyć swoje mecze.</p>
            <Button onClick={() => { window.location.href = `/logowanie?next=${encodeURIComponent(window.location.pathname)}`; }} className="inline-flex items-center gap-2">
              <LogIn className="w-4 h-4" /> Zaloguj się
            </Button>
          </div>
        </main>
      </div>
    );
  }

  const laduje = loading || (invitesLoading && items.length === 0) || turniejeNaPasek === null;

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      {/* No header banner here: the tournament stands as a card under the
          title (`KartaTurniejuNaZywo`), on a phone too. */}
      <Header />
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-8 space-y-6">

        {/* Bez nagłówka "Twoje mecze" i przycisku "+ Nowy mecz" — mecz
            tworzy się z FAB-a w dolnej nawigacji, dostępnego z każdego ekranu. */}

        <TytulEkranu tytul="Moje mecze" prawo={<span className="md:hidden"><MobileIdentityRow /></span>} className="-mt-6" />
        {/* ONE LOADING SCREEN (2026-12-07): the screen shows up whole, the
            tournament card included, instead of filling in piece by piece. */}
        {laduje ? <EkranLadowania className="min-h-[60vh]" /> : <KartaTurniejuNaZywo lista={turniejeNaPasek} />}

        {laduje ? null : loadError ? (
          <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
            <span className="text-4xl">⚠️</span>
            <p className="text-base font-semibold text-ink">Nie udało się załadować meczy</p>
            <button onClick={() => { setLoading(true); setLoadError(false); getMyParticipatedEvents(user!.id, oknoMoichMeczow()).then(setItems).catch(() => setLoadError(true)).finally(() => setLoading(false)); }} className="text-sm font-semibold text-primary-700 hover:text-primary-800">Spróbuj ponownie</button>
          </div>
        ) : (
          // ONE SCREEN, NO TABS (2026-12-05). Reguła sprzed zmiany zostaje:
          // FAKT O MECZU (prośby, brakujący skład, nieprzeczytane) należy do
          // KARTY meczu, a osobną sekcję dostaje wyłącznie to, czego na liście
          // moich meczów NIE MA: zaproszenie (jeszcze nie mój mecz), mecz
          // obserwowany (nie zajmuję miejsca), mecz ekipy, do którego nie
          // dołączyłem. Każda z nich znika, gdy jest pusta.
          <div className="space-y-8">
            {/* All invitations, not a teaser: there is no tab to link to
                (`limit={0}` = no limit in `InviteList`). */}
            <InvitesSection invites={openInvites} statusFor={inviteStatusFor} limit={0} />
            {/* Zaproszenie do drużyny turniejowej (migracja 154) stoi obok
                zaproszeń na mecz, bo dla czytającego to ta sama rzecz: ktoś
                czeka na moją odpowiedź. Świadomie POZA flagą SHOW_TURNIEJE —
                patrz komentarz w samym komponencie. */}
            {user && <ZaproszeniaTurniejowe userId={user.id} />}
            {/* Organizer's unpaid shares stay here, not in the profile's
                history: it is something to do, not something to look back at. */}
            <DoRozliczeniaSection items={doRozliczenia(history)} />
            {/* Same card as in Szukaj (owner, 2026-12-05: "niech wygląda tak
                jak w szukanych"), with the role on it: Grasz / Organizujesz /
                Rezerwa. Replaced the big scoreboard card + calendar rows. */}
            {wszystkieNadchodzace.length === 0 ? (
              <PustyStanMeczow />
            ) : (
              <section className="space-y-3" aria-label="Nadchodzące mecze">
                {wszystkieNadchodzace.map(({ event, relation }) => (
                  <EventBrowseCard key={event.id} event={event} relation={relation} unreadMessages={unreadByEvent[event.id]} odznakiOrganizatora />
                ))}
              </section>
            )}
            <MojeSparingi />
            {/* Watched matches: their own section, because next to real
                sign-ups they would read as "I'm in". */}
            {observing.length > 0 && (
              <section className="space-y-3" aria-label="Obserwujesz">
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-slate-400">Obserwujesz</p>
                {observing.map(({ event, relation }) => (
                  <EventBrowseCard key={event.id} event={event} relation={relation} unreadMessages={unreadByEvent[event.id]} />
                ))}
              </section>
            )}
            {/* Mecze ekipy, w których jeszcze mnie nie ma — POD moimi meczami,
                bo najpierw odpowiadamy „co mam zaklepane", a dopiero potem
                „gdzie mógłbym dojść". Sekcja sama się chowa, gdy nie ma czego
                pokazać (`GroupGamesSection` zwraca null przy pustej liście). */}
            <GroupGamesSection events={groupEvents} statusFor={statusMeczuEkipy} />
            {/* My tournaments as cards; no "Turnieje" link: the bottom bar has
                the Turnieje tab since 2026-12-05. */}
            <MojeTurniejeSekcja userId={user?.id ?? null} />
          </div>
        )}

      </main>
    </div>
  );
}

export default function MojeGryPage() {
  return (
    <Suspense>
      <MojeGryContent />
    </Suspense>
  );
}

/** Upcoming matches plus the last `OKNO_ROZLICZEN_DNI` days (for "Do
 *  rozliczenia"); the full history lives at `/profil/historia`. */
function oknoMoichMeczow(): { od: string } {
  const d = new Date(`${terazWPolsce().data}T12:00:00`);
  d.setDate(d.getDate() - OKNO_ROZLICZEN_DNI);
  return { od: d.toISOString().slice(0, 10) };
}
