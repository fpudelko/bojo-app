'use client';

// WHAT AM I SIGNING UP FOR (audit 2026-12-10, proposal C): after "Zgłoś
// drużynę" a guest landed on a bare account screen with no trace of the
// tournament. The card names it, with the date, so the account reads as a
// step of the entry and not as a detour.
import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { getTurniej } from '@/lib/turnieje';
import { etykietaTerminu } from '@/lib/turniejEtykiety';
import type { Turniej } from '@/types';

/** Tournament id from a `next` like `/turnieje/<id>/zglos`, else null. */
export function turniejZNext(next: string | undefined): string | null {
  const m = next?.match(/^\/turnieje\/([^/?#]+)\/zglos(?:[/?#]|$)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export default function TurniejZgloszenia({ turniejId }: { turniejId: string }) {
  const [turniej, setTurniej] = useState<Turniej | null>(null);
  useEffect(() => {
    let aktualne = true;
    getTurniej(turniejId).then((t) => { if (aktualne) setTurniej(t); }, () => undefined);
    return () => { aktualne = false; };
  }, [turniejId]);
  if (!turniej) return null;
  return (
    <div className="mb-6 flex items-center gap-3 rounded-[16px] border border-slate-700 bg-slate-800 p-3.5" data-turniej-zgloszenia>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-700 text-white">
        <Trophy className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">Zgłaszasz drużynę na</p>
        <p className="font-semibold leading-snug text-white">{turniej.nazwa}</p>
        <p className="text-sm text-slate-400">{etykietaTerminu(turniej.dataStartu, turniej.godzinaStartu ?? undefined)}</p>
      </div>
    </div>
  );
}
