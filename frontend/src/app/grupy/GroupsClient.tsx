'use client';

import { czytajPamiec, zapiszPamiec, uidZSesji, usePrzedMalowaniem } from '@/lib/pamiecEkranu';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { Users, LogIn, ChevronRight, Plus, CalendarPlus } from 'lucide-react';
import Header from '@/components/layout/Header';
import TytulEkranu from '@/components/layout/TytulEkranu';
import MobileIdentityRow from '@/components/layout/MobileIdentityRow';
import Button from '@/components/ui/Button';
import EkranLadowania from '@/components/ui/EkranLadowania';
import PrzyciskNowego from '@/components/ui/PrzyciskNowego';
import KodGrupySheet from '@/components/groups/KodGrupySheet';
import { useAuth } from '@/lib/auth';
import { getMyGroupsZTerminem } from '@/lib/groups';
import { getGroupPostsForUnread, policzNieprzeczytanePerGrupa, kluczTablicaWidziano } from '@/lib/groupPosts';
import { sportEmoji } from '@/lib/sports';
import { withCount } from '@/lib/plural';
import type { GroupWithNext } from '@/types';
import { zWielkiejLitery } from '@/lib/utils';

function KartaEkipy({ g, nieprzeczytane }: { g: GroupWithNext; nieprzeczytane: number }) {
  const max = g.nextEvent?.maxPlayers ?? 0;
  const taken = g.nextEvent?.participantsCount ?? 0;
  const brakuje = Math.max(0, max - taken);
  const pct = max > 0 ? Math.min(100, Math.round((taken / max) * 100)) : 0;

  let dzien = '';
  if (g.nextEvent) {
    try { dzien = format(parseISO(g.nextEvent.date), 'EEE d MMM', { locale: pl }); }
    catch { dzien = g.nextEvent.date; }
  }

  // DIRECTION A (2026-12-04): initials tile, name, one meta line, next match
  // with its headcount as a scoreboard number. Only indicator: the amber
  // count of unread board posts (dots removed 2026-12-05).
  const inicjaly = g.name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <Link
      href={`/grupy/${g.id}`}
      className="block rounded-[20px] border border-slate-700 bg-slate-800 p-4 transition-colors hover:border-[#2c6a49]"
    >
      <div className="flex items-center gap-3.5">
        <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary-700 font-display text-lg font-extrabold text-white">
          {inicjaly || (g.sport ? sportEmoji(g.sport) : '👥')}
          {nieprzeczytane > 0 && (
            <span
              className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-500 px-1 text-[11px] font-extrabold leading-none text-[#1a1205] ring-2 ring-slate-800"
              aria-label={withCount(nieprzeczytane, 'nieprzeczytana wiadomość', 'nieprzeczytane wiadomości', 'nieprzeczytanych wiadomości')}
            >
              {nieprzeczytane > 99 ? '99+' : nieprzeczytane}
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-bold text-white">{g.name}</p>
          <p className="mt-0.5 truncate text-[13px] text-slate-400">
            {withCount(g.memberCount ?? 0, 'członek', 'członkowie', 'członków')}
            {g.city && ` · ${g.city}`}
            {g.sport && ` · ${sportEmoji(g.sport)}`}
          </p>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
      </div>

      {g.nextEvent ? (
        <div className="mt-3.5 flex items-center gap-3 border-t border-slate-700 pt-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.1em] text-accent-500">
              Najbliższy · {zWielkiejLitery(dzien)} · {g.nextEvent.time.slice(0, 5)}
            </p>
            {g.nextEvent.fieldName && (
              <p className="mt-0.5 min-w-0 truncate text-[13px] text-slate-400" title={g.nextEvent.fieldName}>
                {g.nextEvent.fieldName}
              </p>
            )}
            {max > 0 && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-700">
                <div className={`h-full rounded-full ${brakuje > 0 ? 'bg-primary-500' : 'bg-blue-500'}`} style={{ width: `${pct}%` }} />
              </div>
            )}
          </div>
          {max > 0 && (
            <div className="shrink-0 text-right">
              <span className={`font-display text-2xl font-extrabold leading-none tabular-nums ${brakuje > 0 ? 'text-white' : 'text-blue-300'}`}>
                {taken}/{max}
              </span>
              <span className="block text-[11px] font-semibold text-slate-400">
                {brakuje > 0 ? `brakuje ${brakuje}` : 'komplet'}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3.5 flex items-center justify-between border-t border-slate-700 pt-3">
          <span className="text-[13px] text-slate-400">Brak terminu</span>
          <span className="inline-flex items-center gap-1 text-[13px] font-bold text-accent-500">
            Ustaw termin <CalendarPlus className="h-3.5 w-3.5" />
          </span>
        </div>
      )}
    </Link>
  );
}

type WpisyGrup = Awaited<ReturnType<typeof getGroupPostsForUnread>>;
const widzianoTablicy = (groupId: string) => window.localStorage.getItem(kluczTablicaWidziano(groupId));

export default function GroupsPage() {
  const { user, loading: authLoading } = useAuth();
  const [groups, setGroups] = useState<GroupWithNext[]>([]);
  const [loading, setLoading] = useState(true);
  const [kodOtwarty, setKodOtwarty] = useState(false);
  // `null` until the first answer: the badges are waited for under the
  // loading screen instead of popping onto cards already drawn (2026-12-07).
  const [nieprzeczytane, setNieprzeczytane] = useState<Record<string, number> | null>(null);

  // Last list first, fresh one in the background (`lib/pamiecEkranu.ts`).
  // The id comes from storage while auth is still settling, so a reload does
  // not wait for `getSession()` before showing anything.
  const uid = user?.id ?? (authLoading ? uidZSesji() : null);
  usePrzedMalowaniem(() => {
    if (!uid) return;
    const zapis = czytajPamiec<GroupWithNext[]>(`grupy:${uid}`);
    if (zapis) { setGroups(zapis); setLoading(false); }
    // Posts, not counts: what was read since is checked again right here.
    const wpisy = czytajPamiec<WpisyGrup>(`grupy-wpisy:${uid}`);
    if (wpisy) setNieprzeczytane(policzNieprzeczytanePerGrupa(wpisy, uid, widzianoTablicy));
  }, [uid]);

  useEffect(() => {
    if (!uid) { if (!authLoading) setLoading(false); return; }
    let aktualne = true;
    getMyGroupsZTerminem(uid)
      .then((g) => { if (!aktualne) return; setGroups(g); zapiszPamiec(`grupy:${uid}`, g); })
      .catch(() => {})
      .finally(() => { if (aktualne) setLoading(false); });
    return () => { aktualne = false; };
  }, [uid, authLoading]);

  // Plakietki „nieprzeczytane" — jedno zapytanie dla wszystkich kart naraz.
  const idsGrup = groups.map((g) => g.id).join(',');
  useEffect(() => {
    if (!uid || !idsGrup) { if (!loading) setNieprzeczytane({}); return; }
    let aktualne = true;
    getGroupPostsForUnread(idsGrup.split(','))
      .then((posts) => {
        if (!aktualne) return;
        setNieprzeczytane(policzNieprzeczytanePerGrupa(posts, uid, widzianoTablicy));
        zapiszPamiec(`grupy-wpisy:${uid}`, posts);
      })
      .catch(() => { if (aktualne) setNieprzeczytane((p) => p ?? {}); });
    return () => { aktualne = false; };
  }, [uid, idsGrup, loading]);

  if (!authLoading && !user) {
    return (
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex flex-1 items-center justify-center px-4">
          <div className="max-w-sm text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50">
              <Users className="h-7 w-7 text-primary-700" />
            </div>
            <h1 className="mb-2 font-display text-2xl font-bold text-ink">Zbierz ekipę w jednym miejscu</h1>
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
              Ekipa to stała grupa ludzi, z którymi grasz, np. czwartkowa piłka z pracy.
            </p>
            {/* What an ekipa does, said before the login wall (audit
                2026-12-10): the footer link led a guest to a bare "log in"
                with nothing to tell them why. */}
            <ul className="mb-6 space-y-2 rounded-[16px] border border-slate-700 bg-slate-800 p-4 text-left text-sm text-slate-200" data-ekipa-objasnienie>
              <li>📅 Nowy mecz ekipy trafia do wszystkich naraz, bez wklejania linku.</li>
              <li>💬 Własna tablica do ustaleń, poza czatem meczu.</li>
              <li>🔒 Mecz może być widoczny tylko dla ekipy.</li>
            </ul>
            <Button onClick={() => { window.location.href = `/logowanie?next=${encodeURIComponent('/grupy')}`; }} className="inline-flex items-center gap-2">
              <LogIn className="h-4 w-4" /> Zaloguj się
            </Button>
          </div>
        </main>
      </div>
    );
  }

  const laduje = loading || (groups.length > 0 && nieprzeczytane === null);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 pb-28 pt-8">
        {/* Same screen title as the other tabs ("b" mark, bell, avatar). */}
        <TytulEkranu
          tytul="Ekipy"
          className="-mt-6"
          prawo={<span className="md:hidden"><MobileIdentityRow /></span>}
        />

        {laduje ? (
          <EkranLadowania className="min-h-[60vh]" />
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <span className="text-5xl">👥</span>
            <p className="text-base font-semibold text-ink">Nie masz jeszcze ekipy</p>
            <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">
              Ekipa to stała paczka, z którą grasz. Terminy, skład i rozliczenia w jednym miejscu,
              zamiast liczenia plusów w czacie.
            </p>
            <Link href="/grupy/nowe" className="mt-1">
              <Button size="sm" variant="accent" className="inline-flex items-center gap-1.5"><Plus className="h-4 w-4" /> Załóż ekipę</Button>
            </Link>
            <button onClick={() => setKodOtwarty(true)} className="text-sm font-medium text-slate-500 hover:text-primary-700">
              Mam kod
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((g) => (
              <KartaEkipy key={g.id} g={g} nieprzeczytane={nieprzeczytane?.[g.id] ?? 0} />
            ))}
          </div>
        )}

        {!laduje && groups.length > 0 && (
          <button
            onClick={() => setKodOtwarty(true)}
            className="mx-auto block text-sm font-medium text-slate-400 hover:text-primary-700"
          >
            Masz kod zaproszenia? →
          </button>
        )}
      </main>

      {/* Not over the empty state: "Załóż ekipę" is right there (owner, 2026-12-08). */}
      {(loading || groups.length > 0) && <PrzyciskNowego href="/grupy/nowe" etykieta="Nowa ekipa" />}

      {kodOtwarty && <KodGrupySheet onClose={() => setKodOtwarty(false)} />}
    </div>
  );
}
