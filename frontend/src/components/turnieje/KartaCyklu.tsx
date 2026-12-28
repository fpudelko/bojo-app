// Kafel imprezy z kilkoma kategoriami (223) na liście `/turnieje`. Układ jak
// `KartaTurnieju`: termin, nazwa, miejsce, stan.
import Link from 'next/link';
import { sciezkaCyklu, stanCyklu, zakresCyklu } from '@/lib/turniejCykle';
import { miejsceTurnieju } from '@/lib/turniejEtykiety';
import { withCount } from '@/lib/plural';
import { PLAKIETKA_KOMPLET } from '@/lib/komplet';
import type { RolaWTurnieju } from '@/lib/turnieje';
import { KafelZGrafika } from './GrafikaTurnieju';
import { ETYKIETA_ROLI } from './KartaTurnieju';
import type { Turniej, TurniejCykl } from '@/types';

export default function KartaCyklu({ cykl, turnieje, rola }: { cykl: TurniejCykl; turnieje: Turniej[]; rola?: RolaWTurnieju }) {
  const stan = stanCyklu(turnieje);
  const zywy = stan === 'Trwa' || stan === 'Trwają zapisy';
  const miejsce = miejsceTurnieju(cykl);
  return (
    <Link
      prefetch={false}
      href={sciezkaCyklu(cykl.slug)}
      className="flex h-full w-full min-w-0 flex-col overflow-hidden rounded-[20px] border border-slate-700 bg-slate-800 transition-colors hover:border-[#2c6a49]"
      data-karta-cyklu
    >
      <KafelZGrafika url={cykl.okladkaUrl}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <p className="grow text-xs font-bold uppercase tracking-[0.06em] text-accent-500">{zakresCyklu(turnieje)}</p>
            {rola && <span className="shrink-0 rounded-full bg-primary-700 px-2.5 py-1 text-[11px] font-bold text-white">{ETYKIETA_ROLI[rola]}</span>}
          </div>
          <h3 className="mt-1.5 text-balance font-display text-[18px] font-extrabold leading-tight tracking-[-0.02em] text-white line-clamp-5 [overflow-wrap:anywhere]">{cykl.nazwa}</h3>
          {miejsce && <p className="mt-1 line-clamp-2 text-sm leading-snug text-slate-400">{miejsce}</p>}
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-2.5">
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${stan === 'Komplet' ? PLAKIETKA_KOMPLET : zywy ? 'bg-primary-700/30 text-primary-300' : 'bg-white/10 text-white/80'}`}>
              {stan}
            </span>
            <span className="text-xs font-semibold tabular-nums text-white/70">
              {withCount(turnieje.length, 'kategoria', 'kategorie', 'kategorii')}
            </span>
          </div>
      </KafelZGrafika>
    </Link>
  );
}
