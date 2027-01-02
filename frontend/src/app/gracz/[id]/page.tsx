'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import SekcjaTurniejeProfilu from '@/components/turnieje/SekcjaTurniejeProfilu';
import { ChevronLeft, Loader2, User, Star, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import Header from '@/components/layout/Header';
import { useAuth } from '@/lib/auth';
import { getPublicPlayer, getPlayerStats, getPlayerHistory, getMeczPowrotu, type PublicPlayer, type MeczPowrotu } from '@/lib/players';
import { sportEmoji } from '@/lib/sports';
import { terazWPolsce } from '@/lib/czasPolski';
import type { PlayerAggregateStats, PlayerHistoryItem } from '@/types';
import { plural, withCount } from '@/lib/plural';
import { useWstecz } from '@/lib/historia';
import PodgladZdjecia from '@/components/ui/PodgladZdjecia';
import ZglosTresc from '@/components/moderacja/ZglosTresc';

export default function PublicPlayerPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [podglad, setPodglad] = useState(false);
  // Profil gracza otwiera się ze składu meczu, z awatara w rozmowie i z listy
  // ekipy — a nie miał ŻADNEGO wyjścia poza gestem przeglądarki. `/wydarzenia`
  // jest zapasem na wejście z linku; normalnie wraca się tam, skąd się przyszło.
  const wstecz = useWstecz('/mapa?gry=1');
  const [profile, setProfile] = useState<PublicPlayer | null>(null);
  const [stats, setStats] = useState<PlayerAggregateStats | null>(null);
  const [history, setHistory] = useState<PlayerHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  // `?z=<eventId>` read after mount, not with useSearchParams (see AGENTS.md:
  // the hook breaks the production build on prerendered routes).
  const [meczPowrotu, setMeczPowrotu] = useState<MeczPowrotu | null>(null);
  useEffect(() => {
    const z = new URLSearchParams(window.location.search).get('z');
    if (z) getMeczPowrotu(z).then(setMeczPowrotu, () => undefined);
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const p = await getPublicPlayer(id);
        if (!p) { setNotFound(true); return; }
        setProfile(p);

        // Statystyki i historia dociągane OSOBNO od profilu i osobno od siebie.
        // Wcześniej wszystko siedziało pod jednym `catch`, więc awaria funkcji
        // liczącej statystyki pokazywała „Nie znaleziono gracza" — także przy
        // wejściu na własny profil, który przecież istnieje. Błąd jednej liczby
        // nie może udawać nieistniejącego konta.
        const [s, h] = await Promise.allSettled([getPlayerStats(id), getPlayerHistory(id)]);
        if (s.status === 'fulfilled') setStats(s.value);
        else console.error('[PublicProfile] statystyki', s.reason);
        if (h.status === 'fulfilled') setHistory(h.value);
        else console.error('[PublicProfile] historia', h.reason);
      } catch (e) {
        console.error('[PublicProfile]', e);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  const reliablePlayer =
    !!stats && stats.eventsJoined >= 5 && stats.noShows === 0;

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-8 space-y-4">
        {/* Opened from a match (`?z=`, audit 2026-12-10): the arrow says where
            it goes back to. A separate card said the same as the arrow
            (owner: "bez sensu ten kafelek"). */}
        <button
          type="button"
          onClick={wstecz}
          aria-label={meczPowrotu ? `Wróć do meczu: ${meczPowrotu.tytul}` : 'Wróć'}
          className="-ml-2 -mt-4 flex min-h-[44px] min-w-[44px] max-w-full items-center gap-1 rounded-full pr-3 text-white transition-colors hover:bg-white/5"
          data-mecz-powrotu={meczPowrotu ? '' : undefined}
        >
          <ChevronLeft className="h-6 w-6 shrink-0" />
          {/* "Wróć do meczu", not the match title (owner, 2026-12-21): the
              title of most matches is the venue name, so the arrow read like
              a link to the venue. The title stays in the aria-label. */}
          {meczPowrotu && <span className="min-w-0 truncate text-sm font-semibold text-slate-300">Wróć do meczu</span>}
        </button>
        {loading ? (
          <div className="flex justify-center py-20 text-slate-300 dark:text-slate-600">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : notFound || !profile ? (
          <div className="text-center py-20">
            <p className="text-slate-500 dark:text-slate-400 mb-4">Nie znaleziono gracza</p>
            <Link href="/mapa?gry=1" className="text-primary-700 text-sm font-medium hover:underline">
              Wróć do wydarzeń
            </Link>
          </div>
        ) : (
          <>
            <PodgladZdjecia
              src={podglad ? profile.avatarUrl ?? null : null}
              opis={`Zdjęcie: ${profile.displayName}`}
              onZamknij={() => setPodglad(false)}
            />
            {/* Direction A (2026-12-04): identity as a header, not a card,
                then the three scoreboard tiles and a flat match list. */}
            <div className="flex items-center gap-4">
              {profile.avatarUrl ? (
                <button
                  type="button"
                  onClick={() => setPodglad(true)}
                  aria-label={`Powiększ zdjęcie: ${profile.displayName}`}
                  className="shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={profile.avatarUrl} alt="" className="h-20 w-20 rounded-full object-cover" />
                </button>
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-primary-700 font-display text-2xl font-extrabold text-white">
                  {inicjaly(profile.displayName) || <User className="h-7 w-7" />}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="truncate font-display text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-white">{profile.displayName}</h1>
                <p className="text-sm text-slate-400">
                  W Bojo od {format(new Date(profile.createdAt), 'MMMM yyyy', { locale: pl })}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {stats && stats.eventsOrganized > 0 && (
                    <span className="rounded-full bg-primary-700 px-2.5 py-1 text-xs font-bold text-white">
                      Organizator · {stats.eventsOrganized}
                    </span>
                  )}
                  {reliablePlayer && (
                    <span
                      title="Niezawodny gracz (powyżej 80% frekwencji, min. 5 meczów)"
                      className="flex items-center gap-1 rounded-full border border-accent-500/60 px-2.5 py-1 text-xs font-bold text-accent-500"
                    >
                      <Star className="h-3 w-3" /> Niezawodny
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* All zeros told a guest nothing and looked like an empty
                account; one sentence says the same honestly. */}
            {stats && stats.matchesPlayed === 0 && stats.goalsTotal === 0 && stats.eventsJoined === 0 && history.length === 0 && (
              <p className="rounded-[18px] border border-slate-700 bg-slate-800 px-4 py-3.5 text-sm text-slate-300">
                {stats.eventsOrganized > 0
                  ? `Organizuje mecze w Bojo (${withCount(stats.eventsOrganized, 'mecz', 'mecze', 'meczów')}). Nie ma jeszcze rozegranych meczów jako zawodnik.`
                  : 'Nie ma jeszcze rozegranych meczów w Bojo.'}
              </p>
            )}
            {stats && !(stats.matchesPlayed === 0 && stats.goalsTotal === 0 && stats.eventsJoined === 0 && history.length === 0) && (
              <div className="grid grid-cols-3 gap-2.5">
                {([
                  [String(stats.matchesPlayed), plural(stats.matchesPlayed, 'mecz', 'mecze', 'meczów')],
                  [String(stats.goalsTotal), plural(stats.goalsTotal, 'gol', 'gole', 'goli')],
                  [stats.eventsJoined > 0 ? `${Math.round(((stats.eventsJoined - stats.noShows) / stats.eventsJoined) * 100)}%` : '–', 'obecności'],
                ] as const).map(([liczba, podpis]) => (
                  <div key={podpis} className="rounded-[18px] border border-slate-700 bg-slate-800 px-2 py-4 text-center">
                    <div className="font-display text-[32px] font-extrabold leading-none tracking-[-0.03em] text-accent-500 tabular-nums">{liczba}</div>
                    <div className="mt-1.5 text-xs text-slate-400">{podpis}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Turnieje — osobna sekcja i osobna funkcja w bazie (156).
                Nie mieszamy tego z kafelkami wyżej: tamte liczby sterują
                odznaką rzetelnego gracza, więc dorzucenie do nich turniejów
                zmieniłoby po cichu znaczenie czegoś, co ludzie już widzieli.
                Sekcja znika, gdy gracz nie grał w żadnym turnieju. */}
            <SekcjaTurniejeProfilu userId={id} />

            {/* Audit L3: "Ostatnie mecze" listed future matches too, newest
                first, so next week's game sat above last night's result.
                Split by date in Poland; a match from today counts as played
                once it has a result. Loaded after mount, so no SSR mismatch. */}
            {(() => {
              const dzis = terazWPolsce().data;
              const nadchodzace = history
                .filter((h) => h.date > dzis || (h.date === dzis && !h.hasResult))
                .sort((a, b) => a.date.localeCompare(b.date));
              const rozegrane = history.filter((h) => !nadchodzace.includes(h));
              return ([['Nadchodzące mecze', nadchodzace], ['Rozegrane mecze', rozegrane]] as const)
                .filter(([, lista]) => lista.length > 0)
                .map(([naglowek, lista]) => (
                  <div key={naglowek}>
                    <h2 className="mb-1 text-xs font-bold uppercase tracking-[0.1em] text-slate-400">{naglowek}</h2>
                    <ul className="divide-y divide-[#12392577]">
                      {lista.map((h) => (
                        <li key={h.eventId}>
                          <Link
                            href={`/wydarzenia/${h.eventId}`}
                            className="flex min-h-[52px] items-center gap-3 py-2.5 hover:bg-white/5"
                          >
                            <span className="w-[68px] shrink-0 text-[13px] text-slate-400">
                              {(() => { try { return format(parseISO(h.date), 'EEE d.MM', { locale: pl }).replace('.', ''); } catch { return h.date; } })()}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[15px] text-white">
                                <span aria-hidden="true">{sportEmoji(h.sport)} </span>{h.title || h.fieldName}
                              </span>
                              {(h.isOrganizer || h.isReserve) && (
                                <span className="block text-xs text-slate-400">
                                  {[h.isOrganizer && 'organizator', h.isReserve && 'rezerwa'].filter(Boolean).join(' · ')}
                                </span>
                              )}
                            </span>
                            {h.goals > 0 && (
                              <span className="shrink-0 text-[13px] font-bold text-accent-500">
                                {withCount(h.goals, 'gol', 'gole', 'goli')}
                              </span>
                            )}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ));
            })()}

            {/* Wejście do rozmowy prywatnej (migracja 125). Na WŁASNYM profilu
                przycisku nie ma: rozmowa z samym sobą nie istnieje. */}
            {user && user.id !== profile.id && (
              <Link
                href={`/rozmowy/${profile.id}`}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-[14px] bg-slate-800 px-4 text-[15px] font-bold text-white transition hover:bg-slate-700"
              >
                <MessageCircle className="h-4 w-4" /> Napisz wiadomość
              </Link>
            )}
            <ZglosTresc typ="profil" celId={profile.id} autorId={profile.id} autorNazwa={profile.displayName} napis="Zgłoś albo zablokuj" />
          </>
        )}
      </main>
    </div>
  );
}

function inicjaly(imie: string) {
  const s = imie.trim().split(/\s+/).filter(Boolean);
  return ((s[0]?.[0] ?? '') + (s[1]?.[0] ?? '')).toUpperCase();
}
