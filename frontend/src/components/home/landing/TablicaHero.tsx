import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { ArrowRight } from 'lucide-react';
import type { EventItem } from '@/types';
import { sportLabel } from '@/lib/sports';
import { eventDisplayTitle } from '@/lib/eventTitle';
import { withCount } from '@/lib/plural';
import { LANDING_TABLICA as T } from './content';

/**
 * Scoreboard card next to the hero headline (direction A, 2026-12-04).
 *
 * CLICKABLE since 2026-12-05 (owner: "to otwarte wydarzenie powinno być
 * klikalne"): it looked like a real open match, so people tapped it and
 * nothing happened. Now:
 *  - an open public match exists → the board shows the fullest one
 *    (`meczNaTablice()`) and opens it;
 *  - none → the sample match stays, labelled as a sample, and leads to the
 *    list of open matches.
 * Slots of a real match carry no initials: the landing does not load names.
 */
export default function TablicaHero({ mecz }: { mecz?: EventItem | null }) {
  const d = mecz ? daneMeczu(mecz) : null;
  const ile = d?.ile ?? T.ile;
  const z = d?.z ?? T.z;
  const pokazSloty = z <= 20;

  return (
    <Link
      href={mecz ? `/wydarzenia/${mecz.id}` : '/mapa?gry=1'}
      aria-label={mecz ? `Otwarty mecz: ${d!.tytul}${d!.obiekt ? `, ${d!.obiekt}` : ''}, ${d!.kiedy}` : `${T.etykieta}. Zobacz otwarte mecze`}
      data-tablica-hero
      className="group flex min-w-0 flex-col gap-4 rounded-[20px] border border-slate-700 bg-slate-800 p-5 shadow-[0_30px_80px_rgba(0,0,0,0.45)] transition-colors hover:border-primary-500 md:p-8"
    >
      <div className="flex justify-between gap-3 text-xs font-bold uppercase tracking-[0.1em] text-slate-400">
        <span>{d?.kiedy ?? T.kiedy}</span><span className="truncate">{d?.sport ?? T.sport}</span>
      </div>
      {/* Audit G7: the card showed only the venue, so two matches at one
          place looked identical. The match title leads, the venue goes under. */}
      <div className="min-w-0">
        <div className="line-clamp-2 break-words text-lg font-semibold leading-snug text-white md:text-xl">{d?.tytul ?? T.miejsce}</div>
        {d?.obiekt && <div className="mt-0.5 truncate text-sm text-slate-400">{d.obiekt}</div>}
      </div>
      {/* Score never breaks; with a two-digit squad the badge drops below it
          on a narrow phone instead of squeezing "/ 18" onto its own line. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <span className="flex items-baseline gap-2 whitespace-nowrap font-display tabular-nums">
          <span className="text-[84px] font-extrabold leading-[0.85] tracking-[-0.045em] text-accent-500">{ile}</span>
          <span className="text-4xl font-semibold leading-none text-[#4f7a62]">/ {z}</span>
        </span>
        <span className="ml-auto whitespace-nowrap rounded-full bg-primary-700 px-3 py-1.5 text-sm font-semibold text-white">
          {d?.plakietka ?? T.plakietka}
        </span>
      </div>
      {pokazSloty && (
        <div className="grid grid-cols-10 gap-1.5" aria-hidden="true">
          {Array.from({ length: z }, (_, i) =>
            i < ile ? (
              <span key={i} className="flex aspect-square items-center justify-center rounded-full bg-primary-700 text-[10px] font-bold text-white">
                {mecz ? '' : T.sklad[i]}
              </span>
            ) : (
              <span key={i} className="aspect-square rounded-full border-2 border-dashed border-accent-500" />
            ),
          )}
        </div>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-slate-700 pt-4 text-sm text-slate-400">
        <span className="truncate">{mecz ? (d!.dzielnica ?? T.otwarty) : T.rezerwa}</span>
        <span className="flex shrink-0 items-center gap-1 font-semibold text-white">
          {mecz ? T.dolacz : T.cena}
          {mecz && <ArrowRight className="h-4 w-4 text-accent-500 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
        </span>
      </div>
    </Link>
  );
}

function daneMeczu(e: EventItem) {
  const ile = e.participantsCount ?? 0;
  // Full date (2026-12-10): a bare weekday read as "this Thursday" for a
  // match four weeks away.
  const dzien = format(parseISO(e.date), 'EEE d MMMM', { locale: pl });
  const wolne = e.maxPlayers - ile;
  return {
    ile,
    z: e.maxPlayers,
    kiedy: `${dzien.charAt(0).toUpperCase()}${dzien.slice(1)} · ${e.time.slice(0, 5)}`,
    sport: sportLabel(e.sport),
    tytul: eventDisplayTitle(e),
    obiekt: e.fieldName && e.fieldName !== eventDisplayTitle(e) ? e.fieldName : null,
    plakietka: `${czasownikZostalo(wolne)} ${withCount(wolne, 'miejsce', 'miejsca', 'miejsc')}`,
    dzielnica: e.district ?? null,
  };
}

/** „Zostało 1 miejsce”, „Zostały 3 miejsca”, „Zostało 5 miejsc”. */
function czasownikZostalo(n: number): string {
  const j = n % 10;
  const d = n % 100;
  return j >= 2 && j <= 4 && (d < 12 || d > 14) ? 'Zostały' : 'Zostało';
}
