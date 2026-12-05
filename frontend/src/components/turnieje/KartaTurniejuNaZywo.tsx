'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { withCount } from '@/lib/plural';
import { pobierzTurniejeNaPasek, trescPaska, type TurniejNaPasku } from '@/lib/pasekTurnieju';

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

  const tresc = lista ? trescPaska(lista) : null;
  if (!tresc || !lista) return null;
  const t = lista[0];
  const trwa = t.status === 'trwa';

  return (
    <section aria-label="Turniej" className="rounded-[20px] border border-[#2c6a49] bg-slate-800 p-[18px]">
      <Link prefetch={false} href={tresc.link} className="block">
        <p className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] ${trwa ? 'text-primary-400' : 'text-accent-500'}`}>
          {trwa && <span className="h-2 w-2 animate-pulse rounded-full bg-primary-400" aria-hidden />}
          {trwa ? 'Trwa turniej' : `Dziś turniej${t.godzinaStartu ? ` · start ${t.godzinaStartu}` : ''}`}
          {t.mojaDruzynaNazwa && <span className="truncate text-slate-400">· {t.mojaDruzynaNazwa}</span>}
        </p>
        <p className="mt-1.5 flex items-center gap-2 font-display text-2xl font-extrabold leading-tight text-white">
          <span className="min-w-0 flex-1">{t.nazwa}</span>
          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden />
        </p>
        {tresc.szczegol && <p className="mt-1 text-[15px] text-slate-200">{tresc.szczegol}</p>}
      </Link>
      {(tresc.linkZnajdz || tresc.ileInnych > 0) && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {tresc.linkZnajdz && (
            <Link
              prefetch={false}
              href={tresc.linkZnajdz}
              className="flex min-h-[44px] items-center justify-center rounded-[12px] bg-accent-500 px-4 text-[15px] font-bold text-[#1a1205]"
            >
              Grasz? Znajdź swoją drużynę
            </Link>
          )}
          {tresc.ileInnych > 0 && (
            <Link prefetch={false} href="/mapa?gry=turnieje" className="text-sm font-semibold text-primary-300 underline underline-offset-4">
              +{withCount(tresc.ileInnych, 'inny turniej', 'inne turnieje', 'innych turniejów')}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
