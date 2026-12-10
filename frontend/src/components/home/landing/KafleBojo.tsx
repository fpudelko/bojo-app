import Link from 'next/link';
import { LANDING_KAFLE } from './content';
import type { LiczbyBojo } from './liczbyBojo';

/** Big number in the scoreboard style, compact for thousands ("34 tys."). */
function liczba(n: number): string {
  return n >= 10000 ? `${Math.floor(n / 1000)} tys.` : String(n);
}

/**
 * Three tiles under the hero button (audit 2026-12-10, proposal A): what is
 * alive in Bojo right now, for someone who came to play or watch, not to
 * organise. Each tile is a way in.
 */
export default function KafleBojo({ liczby }: { liczby: LiczbyBojo }) {
  const kafle = [
    {
      ...LANDING_KAFLE.turnieje,
      n: liczby.turnieje,
      podpis: liczby.turniejeZMiejscami > 0 ? `${liczby.turniejeZMiejscami} z wolnymi miejscami` : 'terminarze i wyniki',
    },
    {
      href: LANDING_KAFLE.otwarte.href,
      label: liczby.otwarteMecze === 1 ? LANDING_KAFLE.otwarte.label : LANDING_KAFLE.otwarte.labelWiele,
      n: liczby.otwarteMecze,
      podpis: liczby.najblizszyMecz ?? 'dołącz z linku',
    },
    { ...LANDING_KAFLE.mecze, n: liczby.mecze },
  ];
  return (
    <section aria-label={LANDING_KAFLE.naglowek} className="flex flex-col gap-3">
      <p className="text-xs font-bold uppercase tracking-[0.1em] text-slate-400">{LANDING_KAFLE.naglowek}</p>
      <div className="grid grid-cols-3 gap-2.5">
        {kafle.map((k) => (
          <Link
            key={k.label}
            href={k.href}
            aria-label={`${k.label}: ${k.n}, ${k.podpis}`}
            className="flex flex-col rounded-[16px] border border-slate-700 bg-slate-800/70 p-3 transition-colors hover:border-accent-500/60"
          >
            <span className="font-display text-[26px] font-extrabold leading-none tracking-[-0.02em] text-accent-500 tabular-nums">{liczba(k.n)}</span>
            <span className="mt-2 text-[15px] font-bold leading-tight text-white">{k.label}</span>
            <span className="mt-1 text-xs leading-snug text-slate-400">{k.podpis}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
