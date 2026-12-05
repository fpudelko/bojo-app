'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { withCount } from '@/lib/plural';
import { kartyPaska, pobierzTurniejeNaPasek, type TurniejNaPasku } from '@/lib/pasekTurnieju';

/**
 * Tournament card at the top of "Moje mecze" (owner's decision 2026-12-05,
 * agreed with Jachu): whoever plays in a tournament looks for it among their
 * own things, so on a tournament day it stands first, above the next match.
 *
 * Same data and wording as the header banner (`BanerTurniejuNaZywo`, migration
 * `199`): public tournaments in progress or starting today; a player sees
 * their team and its next match, anyone else the live score and "Grasz?".
 * Replaces that banner on this screen: on a phone the header is hidden for
 * signed-in users, so the banner never showed there.
 */
export default function KartaTurniejuNaZywo() {
  const { user, loading } = useAuth();
  const [lista, setLista] = useState<TurniejNaPasku[] | null>(null);

  useEffect(() => {
    if (loading) return;
    let aktualne = true;
    pobierzTurniejeNaPasek().then((l) => { if (aktualne) setLista(l); });
    return () => { aktualne = false; };
  }, [loading, user?.id]);

  const t = lista?.[0];
  if (!t) return null;
  // Same wording as the header banner (`kartyPaska()`, master #534), for one
  // tournament: "Twój mecz 14:20 · Boisko 2", "Na żywo · Orły 2:1 Sokoły"…
  const k = kartyPaska([t])[0];

  return (
    <section aria-label="Turniej" className="rounded-[20px] border border-[#2c6a49] bg-slate-800 p-[18px]">
      <Link prefetch={false} href={k.linkWyniki} className="block">
        <p className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] ${k.trwa ? 'text-primary-400' : 'text-accent-500'}`}>
          {k.trwa && <span className="h-2 w-2 animate-pulse rounded-full bg-primary-400" aria-hidden />}
          {k.trwa ? 'Trwa turniej' : 'Dziś turniej'}
          {t.mojaDruzynaNazwa && <span className="truncate text-slate-400">· {t.mojaDruzynaNazwa}</span>}
        </p>
        <p className="mt-1.5 flex items-center gap-2 font-display text-2xl font-extrabold leading-tight text-white">
          <span className="min-w-0 flex-1">{k.nazwa}</span>
          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden />
        </p>
        <p className="mt-1 text-[15px] text-slate-200">{k.meta}</p>
      </Link>
      {/* No "+N inne turnieje" link (2026-12-05): the Turnieje tab is one tap away. */}
      <Link
        prefetch={false}
        href={k.linkDruzyna}
        className="mt-4 flex min-h-[44px] items-center justify-center rounded-[12px] bg-accent-500 px-4 text-[15px] font-bold text-[#1a1205]"
      >
        {k.mojaDruzyna ? 'Twoja drużyna' : 'Grasz? Znajdź swoją drużynę'}
      </Link>
    </section>
  );
}
