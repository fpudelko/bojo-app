'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import SekcjaTurniejeProfilu from '@/components/turnieje/SekcjaTurniejeProfilu';
import { ChevronLeft, Loader2, User, Trophy, Calendar, Star, ChevronRight, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import Header from '@/components/layout/Header';
import { useAuth } from '@/lib/auth';
import { getPublicPlayer, getPlayerStats, getPlayerHistory, type PublicPlayer } from '@/lib/players';
import { sportEmoji } from '@/lib/sports';
import type { PlayerAggregateStats, PlayerHistoryItem } from '@/types';
import { withCount } from '@/lib/plural';
import { useWstecz } from '@/lib/historia';
import PodgladZdjecia from '@/components/ui/PodgladZdjecia';

export default function PublicPlayerPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [podglad, setPodglad] = useState(false);
  // Profil gracza otwiera się ze składu meczu, z awatara w rozmowie i z listy
  // ekipy — a nie miał ŻADNEGO wyjścia poza gestem przeglądarki. `/wydarzenia`
  // jest zapasem na wejście z linku; normalnie wraca się tam, skąd się przyszło.
  const wstecz = useWstecz('/wydarzenia');
  const [profile, setProfile] = useState<PublicPlayer | null>(null);
  const [stats, setStats] = useState<PlayerAggregateStats | null>(null);
  const [history, setHistory] = useState<PlayerHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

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
        <button
          type="button"
          onClick={wstecz}
          className="-ml-2 inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm text-slate-500 transition-colors hover:text-ink"
        >
          <ChevronLeft className="h-4 w-4" /> Wróć
        </button>
        {loading ? (
          <div className="flex justify-center py-20 text-slate-300 dark:text-slate-600">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : notFound || !profile ? (
          <div className="text-center py-20">
            <p className="text-slate-500 dark:text-slate-400 mb-4">Nie znaleziono gracza</p>
            <Link href="/wydarzenia" className="text-primary-700 text-sm font-medium hover:underline">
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
            {/* Profile card */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-6">
              <div className="flex items-center gap-4">
                {profile.avatarUrl ? (
                  <button
                    type="button"
                    onClick={() => setPodglad(true)}
                    aria-label={`Powiększ zdjęcie: ${profile.displayName}`}
                    className="shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={profile.avatarUrl}
                      alt=""
                      className="w-16 h-16 rounded-full object-cover"
                    />
                  </button>
                ) : (
                  <div className="w-16 h-16 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center shrink-0">
                    <User className="w-7 h-7" />
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl font-bold text-ink">{profile.displayName}</h1>
                    {reliablePlayer && (
                      <span
                        title="Niezawodny gracz (powyżej 80% frekwencji, min. 5 meczów)"
                        className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium"
                      >
                        <Star className="w-3 h-3" /> Niezawodny
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    W Bojo od {new Date(profile.createdAt).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}
                  </p>
                </div>
              </div>
              {/* Wejście do rozmowy prywatnej (migracja 125). Do tej pory
                  jedyny kontakt z graczem znanym TYLKO z boiska szedł poza
                  aplikację — na Messengera, do kogoś, kogo nie ma się
                  w kontaktach. Na WŁASNYM profilu przycisku nie ma: rozmowa
                  z samym sobą nie istnieje (CHECK w migracji też jej broni). */}
              {user && user.id !== profile.id && (
                <Link
                  href={`/rozmowy/${profile.id}`}
                  className="mt-4 flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  <MessageCircle className="h-4 w-4" /> Napisz wiadomość
                </Link>
              )}
            </div>

            {/* Stats */}
            {stats && (
              <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-6">
                <h2 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-4">
                  <Trophy className="w-4 h-4" /> Statystyki
                </h2>
                <div className="grid grid-cols-2 gap-4">
                  <StatBox
                    icon={<Calendar className="w-4 h-4" />}
                    label="Mecze rozegrane"
                    value={stats.matchesPlayed}
                    color="text-green-700"
                  />
                  <StatBox
                    icon={<Star className="w-4 h-4" />}
                    label="Zorganizowane"
                    value={stats.eventsOrganized}
                    color="text-primary-700"
                  />
                </div>

                {stats.noShows > 0 && stats.eventsJoined > 0 && (
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700">
                    {(() => {
                      const rate = Math.round(((stats.eventsJoined - stats.noShows) / stats.eventsJoined) * 100);
                      return (
                        <>
                          <div className="flex items-center justify-between text-sm mb-1.5">
                            <span className="text-slate-500 dark:text-slate-400">Frekwencja</span>
                            <span className={rate >= 80 ? 'font-semibold text-amber-600' : 'font-semibold text-red-500'}>
                              {rate}%
                            </span>
                          </div>
                          <div className="h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${rate >= 80 ? 'bg-amber-400' : 'bg-red-400'}`}
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* Turnieje — osobna sekcja i osobna funkcja w bazie (156).
                Nie mieszamy tego z „Statystykami" wyżej: tamte liczby sterują
                odznaką rzetelnego gracza i paskiem frekwencji, więc dorzucenie
                do nich turniejów zmieniłoby po cichu znaczenie czegoś, co
                ludzie już widzieli. Sekcja znika, gdy gracz nie grał w żadnym
                turnieju. */}
            <SekcjaTurniejeProfilu userId={id} />

            {/* Game history */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-6">
              <h2 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-4">
                <Calendar className="w-4 h-4" /> Historia gier
              </h2>
              {history.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-2">Brak rozegranych meczów.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                  {history.map((h) => (
                    <li key={h.eventId}>
                      <Link
                        href={`/wydarzenia/${h.eventId}`}
                        className="flex items-center gap-3 py-3 -mx-2 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span className="text-2xl shrink-0" aria-hidden="true">{sportEmoji(h.sport)}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-ink truncate">
                            {h.title || h.fieldName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {(() => { try { return format(parseISO(h.date), 'd MMM yyyy', { locale: pl }); } catch { return h.date; } })()}
                            {h.isOrganizer && ' · organizator'}
                            {h.isReserve && ' · rezerwa'}
                          </p>
                        </div>
                        {h.goals > 0 && (
                          <span className="shrink-0 text-xs font-bold text-amber-600 bg-amber-50 dark:bg-amber-950 rounded-full px-2 py-0.5">
                            {withCount(h.goals, 'gol', 'gole', 'goli')}
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4 shrink-0 text-slate-300 dark:text-slate-600" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function StatBox({
  icon, label, value, color = 'text-slate-800',
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  color?: string;
}) {
  return (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3">
      <div className={`flex items-center gap-1.5 text-xs mb-1 ${color}`}>
        {icon}
        <span className="text-slate-500 dark:text-slate-400">{label}</span>
      </div>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}
