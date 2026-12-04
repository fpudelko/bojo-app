'use client';

// „Moje gry” in direction A (mockup 2026-12-04): the next match as a big
// scoreboard card, everything after it as compact calendar rows. Same data
// and the same relation axes as `EventBrowseCard` (status × ownership).
import Link from 'next/link';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { MessageCircle } from 'lucide-react';
import type { EventItem } from '@/types';
import type { MyEventRelation } from '@/lib/events';
import { eventDisplayTitle } from '@/lib/eventTitle';
import { eventLocation } from '@/lib/utils';
import { withCount } from '@/lib/plural';
import { usePoMontazu } from '@/lib/usePoMontazu';

type Wpis = { event: EventItem; relation: MyEventRelation };

const ROLA: Partial<Record<MyEventRelation['status'], string>> = {
  playing: 'grasz',
  reserve: 'rezerwa',
  pending: 'czeka na akceptację',
  observing: 'obserwujesz',
};

function kolorLicznika(e: EventItem) {
  const max = e.maxPlayers ?? 0;
  const ile = e.participantsCount ?? 0;
  if (e.zapisyZamkniete) return 'text-zinc-400';
  if (max > 0 && ile >= max) return 'text-blue-300';
  if (max > 0 && max - ile <= 2) return 'text-accent-500';
  return 'text-white';
}

function Nieprzeczytane({ ile }: { ile?: number }) {
  if (!ile) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-pink-500 px-1.5 py-0.5 text-[11px] font-bold text-white">
      <MessageCircle className="h-3 w-3" /> {ile}
    </span>
  );
}

export function NajblizszyMecz({ wpis, nieprzeczytane }: { wpis: Wpis; nieprzeczytane?: number }) {
  const { event: e, relation: r } = wpis;
  const poMontazu = usePoMontazu();
  const d = parseISO(e.date);
  const dni = poMontazu ? differenceInCalendarDays(d, new Date()) : null;
  const kiedy = dni === null ? '' : dni === 0 ? 'Dziś' : dni === 1 ? 'Jutro' : `Za ${dni} dni`;
  const max = e.maxPlayers ?? 0;
  const ile = e.participantsCount ?? 0;
  const prosby = r.isOrganizer ? (e.pendingApprovalCount ?? 0) : 0;
  return (
    <Link href={`/wydarzenia/${e.id}`} className="block rounded-[20px] border border-slate-700 bg-slate-800 p-5 transition-colors hover:border-[#2c6a49]">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em]">
        <span className="text-accent-500" data-termin-meczu>
          {kiedy && `${kiedy} · `}{format(d, 'EEE', { locale: pl }).replace('.', '')} {e.time?.slice(0, 5)}
        </span>
        <span className="text-slate-400">{r.isOrganizer ? 'Organizujesz' : ROLA[r.status] ?? ''}</span>
        <span className="ml-auto"><Nieprzeczytane ile={nieprzeczytane} /></span>
      </div>
      <h2 className="mt-2 font-display text-2xl font-extrabold leading-tight tracking-[-0.02em] text-white">{eventDisplayTitle(e)}</h2>
      <p className="mt-0.5 truncate text-sm text-slate-400">{eventLocation(e).primary}</p>
      {max > 0 && (
        <>
          <div className="mt-3 flex items-end gap-2 font-display tabular-nums">
            <span className={`text-[64px] font-extrabold leading-[0.85] tracking-[-0.04em] ${kolorLicznika(e) === 'text-white' ? 'text-accent-500' : kolorLicznika(e)}`}>{ile}</span>
            <span className="pb-1 text-[28px] font-semibold leading-none text-[#4f7a62]">/ {max}</span>
            {prosby > 0 && (
              <span className="mb-1 ml-auto flex items-center gap-1.5 font-sans text-sm font-bold text-blue-300">
                <span className="h-2 w-2 rounded-full bg-blue-400" />
                {withCount(prosby, 'prośba', 'prośby', 'próśb')}
              </span>
            )}
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-700">
            <div className={`h-full ${ile >= max ? 'bg-blue-500' : 'bg-primary-500'}`} style={{ width: `${Math.min(100, Math.round((ile / max) * 100))}%` }} />
          </div>
        </>
      )}
    </Link>
  );
}

export function WierszKalendarza({ wpis, nieprzeczytane }: { wpis: Wpis; nieprzeczytane?: number }) {
  const { event: e, relation: r } = wpis;
  const d = parseISO(e.date);
  const max = e.maxPlayers ?? 0;
  const ile = e.participantsCount ?? 0;
  const prosby = r.isOrganizer ? (e.pendingApprovalCount ?? 0) : 0;
  const rola = r.isOrganizer && r.status !== 'playing' ? 'organizujesz' : ROLA[r.status];
  return (
    <Link href={`/wydarzenia/${e.id}`} className="flex items-center gap-3.5 rounded-[18px] border border-slate-700 bg-slate-800 p-3.5 transition-colors hover:border-[#2c6a49]">
      <div className="w-10 shrink-0 text-center" data-termin-meczu>
        <div className="text-[11px] font-bold uppercase text-slate-400">{format(d, 'EEE', { locale: pl }).replace('.', '')}</div>
        <div className="font-display text-[22px] font-extrabold leading-none text-white">{format(d, 'd')}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-white">{eventDisplayTitle(e)}</div>
        <div className="truncate text-[13px] text-slate-400">
          {e.time?.slice(0, 5)} · {eventLocation(e).primary}{rola ? ` · ${rola}` : ''}
        </div>
        {(prosby > 0 || !!nieprzeczytane) && (
          <div className="mt-1 flex items-center gap-2 text-[11px] font-bold">
            {prosby > 0 && <span className="rounded-full bg-blue-900 px-2 py-0.5 text-blue-100">{withCount(prosby, 'prośba', 'prośby', 'próśb')}</span>}
            <Nieprzeczytane ile={nieprzeczytane} />
          </div>
        )}
      </div>
      {max > 0 && (
        <span className={`shrink-0 font-display text-xl font-extrabold tabular-nums ${kolorLicznika(e)}`}>{ile}/{max}</span>
      )}
    </Link>
  );
}
