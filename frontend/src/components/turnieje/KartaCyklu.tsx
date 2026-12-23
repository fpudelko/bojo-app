// Kafel imprezy z kilkoma kategoriami (223) na liście `/turnieje`. Układ jak
// `KartaTurnieju`: termin, nazwa, miejsce, stan.
import Link from 'next/link';
import { sciezkaCyklu, stanKategorii, zakresCyklu } from '@/lib/turniejCykle';
import { miejsceTurnieju } from '@/lib/turniejEtykiety';
import { withCount } from '@/lib/plural';
import type { Turniej, TurniejCykl } from '@/types';

export default function KartaCyklu({ cykl, turnieje }: { cykl: TurniejCykl; turnieje: Turniej[] }) {
  const otwarte = turnieje.filter((t) => stanKategorii(t).przyjmuje).length;
  const miejsce = miejsceTurnieju(cykl);
  return (
    <Link
      prefetch={false}
      href={sciezkaCyklu(cykl.slug)}
      className="block w-full min-w-0 overflow-hidden rounded-[20px] border border-slate-700 bg-slate-800 p-[18px] transition-colors hover:border-[#2c6a49]"
      data-karta-cyklu
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-accent-500">{zakresCyklu(turnieje)}</p>
          <h3 className="mt-2 min-h-[2.5em] font-display text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-white line-clamp-2 [overflow-wrap:anywhere]">{cykl.nazwa}</h3>
          {miejsce && <p className="mt-1 truncate text-sm text-slate-400">{miejsce}</p>}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${otwarte > 0 ? 'bg-primary-700/30 text-primary-300' : 'bg-white/10 text-white/80'}`}>
              {otwarte > 0 ? 'Trwają zapisy' : 'Zapisy zamknięte'}
            </span>
            <span className="text-xs font-semibold tabular-nums text-white/70">
              {withCount(turnieje.length, 'kategoria', 'kategorie', 'kategorii')}
            </span>
          </div>
        </div>
        {cykl.okladkaUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cykl.okladkaUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
        )}
      </div>
    </Link>
  );
}
