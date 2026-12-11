import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { LANDING_KAFLE } from './content';
import type { LiczbyBojo } from './liczbyBojo';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { eventDisplayTitle } from '@/lib/eventTitle';

/**
 * What lives in Bojo today, right under the hero button (audit 2026-12-10,
 * proposal A; second review the same day: two tiles plus the nearest
 * tournament, held by the owner until then). Replaces the lone link "albo
 * przejrzyj otwarte mecze", which led to a list with one match.
 *
 * Small numbers: with zero open matches the second tile counts matches
 * already played in Bojo instead of showing a zero.
 */
export default function KafleBojo({ liczby }: { liczby: LiczbyBojo }) {
  const k = LANDING_KAFLE;
  const najblizszy = liczby.wolneTurnieje[0];
  const mecz = liczby.pierwszyMecz;
  const gdzieMecz = mecz ? (mecz.fieldCity ?? mecz.district ?? mecz.fieldName) : null;
  const kafle = [
    {
      href: k.turnieje.href,
      n: liczby.turnieje > 0 ? String(liczby.turnieje) : null,
      label: liczby.turnieje > 0 ? k.turnieje.label : k.turnieje.labelZero,
      podpis: liczby.turniejeZMiejscami > 0 ? `${liczby.turniejeZMiejscami} z wolnymi miejscami` : k.turnieje.podpis,
    },
    liczby.otwarteMecze > 0
      ? {
          href: k.otwarte.href,
          n: String(liczby.otwarteMecze),
          label: liczby.otwarteMecze === 1 ? k.otwarte.label : k.otwarte.labelWiele,
          podpis: liczby.najblizszyMecz ?? k.otwarte.podpis,
        }
      // No open match (owner, 2026-12-10): a tile without a number looked
      // weak, so it shows how many matches were already played in Bojo.
      : { href: k.otwarte.href, n: String(liczby.rozegrane), label: k.rozegrane.label, podpis: k.rozegrane.podpis },
  ];
  return (
    <section aria-label={k.naglowek} className="flex flex-col gap-2.5" data-kafle-bojo>
      <p className="text-xs font-bold uppercase tracking-[0.1em] text-slate-400">{k.naglowek}</p>
      <div className="grid grid-cols-2 gap-2.5">
        {kafle.map((x) => (
          <Link
            key={x.label}
            href={x.href}
            aria-label={`${x.n ? `${x.n} ` : ''}${x.label}: ${x.podpis}`}
            className="flex flex-col rounded-[16px] border border-slate-700 bg-slate-800/70 p-3 transition-colors hover:border-accent-500/60"
          >
            {x.n && <span className="font-display text-[26px] font-extrabold leading-none tracking-[-0.02em] text-accent-500 tabular-nums">{x.n}</span>}
            <span className={`${x.n ? 'mt-1.5' : ''} text-[15px] font-bold leading-tight text-white`}>{x.label}</span>
            <span className="mt-1 text-xs leading-snug text-slate-400">{x.podpis}</span>
          </Link>
        ))}
      </div>
      {/* Nearest open match above the nearest tournament (owner,
          2026-12-11). Absolute date and time: the page is cached. */}
      {mecz && (
        <Link
          href={`/wydarzenia/${mecz.id}`}
          className="flex items-center gap-3 rounded-[16px] border border-slate-700 px-3.5 py-3 transition-colors hover:border-accent-500/60"
          data-najblizszy-mecz
        >
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-slate-400">{k.najblizszyMecz}, {format(parseISO(mecz.date), 'd MMMM', { locale: pl })}, {mecz.time.slice(0, 5)}</span>
            <span className="block truncate text-[15px] font-bold text-white">{eventDisplayTitle(mecz)}{gdzieMecz ? `, ${gdzieMecz}` : ''}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
        </Link>
      )}
      {najblizszy && (
        <Link
          href={`/turnieje/${najblizszy.id}`}
          className="flex items-center gap-3 rounded-[16px] border border-slate-700 px-3.5 py-3 transition-colors hover:border-accent-500/60"
          data-najblizszy-turniej
        >
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-slate-400">{k.najblizszy}, {/* Absolute date: the page is cached, "Jutro" would go stale. */}{format(parseISO(najblizszy.dataStartu), 'd MMMM', { locale: pl })}</span>
            <span className="block truncate text-[15px] font-bold text-white">{najblizszy.nazwa}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}
