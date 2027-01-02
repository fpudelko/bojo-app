// Kafel imprezy z kilkoma kategoriami (223) na liście `/turnieje`. Układ jak
// `KartaTurnieju`: termin, nazwa, miejsce, stan.
import Link from 'next/link';
import { sciezkaCyklu, stanCyklu } from '@/lib/turniejCykle';
import { miejsceTurnieju, terminNaKafel } from '@/lib/turniejEtykiety';
import { withCount } from '@/lib/plural';
import { PLAKIETKA_KOMPLET } from '@/lib/komplet';
import type { RolaWTurnieju } from '@/lib/turnieje';
import { KolumnaTerminu } from '@/components/ui/KolumnaBoiska';
import { ETYKIETA_ROLI } from './KartaTurnieju';
import PlakietkaWidocznosci from './PlakietkaWidocznosci';
import type { Turniej, TurniejCykl } from '@/types';

export default function KartaCyklu({ cykl, turnieje, rola }: { cykl: TurniejCykl; turnieje: Turniej[]; rola?: RolaWTurnieju }) {
  const stan = stanCyklu(turnieje);
  const zywy = stan === 'Trwa' || stan === 'Trwają zapisy';
  const miejsce = miejsceTurnieju(cykl);
  // One public category puts the whole event on the list, so the tile says
  // "hidden" only when none is; the widest access of the rest wins.
  const widocznosc = (['publiczny', 'na_link'] as const).find((w) => turnieje.some((t) => t.widocznosc === w)) ?? 'ukryty';
  const daty = turnieje.flatMap((t) => [t.dataStartu, t.dataKonca ?? t.dataStartu]).sort();
  return (
    <Link
      prefetch={false}
      href={sciezkaCyklu(cykl.slug)}
      className="flex h-full w-full min-w-0 flex-col overflow-hidden rounded-[20px] border border-slate-700 bg-slate-800 transition-colors hover:border-[#2c6a49]"
      data-karta-cyklu
    >
      <div className="flex flex-1">
        {daty.length > 0 && (
          <KolumnaTerminu sport={turnieje[0].sport} termin={terminNaKafel({ dataStartu: daty[0], dataKonca: daty[daty.length - 1] })} />
        )}
        <div className="flex min-w-0 flex-1 flex-col px-4 py-3.5">
            {rola && <span className="mb-1.5 self-start rounded-full bg-primary-700 px-2.5 py-1 text-[11px] font-bold text-white">{ETYKIETA_ROLI[rola]}</span>}
          <h3 className="text-balance font-display text-[18px] font-extrabold leading-tight tracking-[-0.02em] text-white line-clamp-5 [overflow-wrap:anywhere]">{cykl.nazwa}</h3>
          {miejsce && <p className="mt-1 line-clamp-2 text-sm leading-snug text-slate-400">{miejsce}</p>}
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-2.5">
            <PlakietkaWidocznosci widocznosc={widocznosc} />
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${stan === 'Komplet' ? PLAKIETKA_KOMPLET : zywy ? 'bg-primary-700/30 text-primary-300' : 'bg-white/10 text-white/80'}`}>
              {stan}
            </span>
            <span className="text-xs font-semibold tabular-nums text-white/70">
              {withCount(turnieje.length, 'kategoria', 'kategorie', 'kategorii')}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
