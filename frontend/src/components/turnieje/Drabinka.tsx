// Drabinka pucharowa narysowana jako drzewko (2026-12-23, prośba właściciela):
// rundy w kolumnach na całą szerokość, linie od meczu do meczu. Układ liczy
// `lib/ukladDrabinki.ts`, linie to zwykłe ramki w procentach komórki siatki,
// bez mierzenia DOM-u i bez SVG. Na telefonie to samo drzewko w węższych
// kolumnach: półfinały i finał mieszczą się na ekranie, dłuższe przewija się w bok.
import { FAZA_LABEL, STATUS_MECZU, etykietaFazyMeczu, terminMeczuNaKarcie } from '@/lib/turniejEtykiety';
import { czyWolnyLos, stronaZwyciezcy } from '@/lib/turniejWynik';
import { ulozDrabinke } from '@/lib/ukladDrabinki';
import { nazwaSlotu } from './KartaMeczu';
import type { TurniejGrupa, TurniejMecz } from '@/types';

export interface DrabinkaProps {
  mecze: readonly TurniejMecz[];
  druzynyPoId: Map<string, string>;
  meczePoId: Map<string, TurniejMecz>;
  arenyPoId: Map<string, string>;
  grupyPoId?: ReadonlyMap<string, TurniejGrupa>;
  onKlikMeczu?: (meczId: string) => void;
}

const LINIA = 'pointer-events-none absolute border-slate-300 dark:border-slate-500';
const NAGLOWEK = 'text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300';

export default function Drabinka({ mecze, druzynyPoId, meczePoId, arenyPoId, grupyPoId, onKlikMeczu }: DrabinkaProps) {
  if (mecze.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-400">Drabinka jeszcze nie jest wygenerowana.</p>;
  }

  const { rundy, liczbaWierszy, pola, oMiejsca } = ulozDrabinke(mecze);
  const kolumny = Math.max(rundy.length, 1);
  // Mecz o 3. miejsce stoi pod finałem; mecze o dalsze miejsca (227) bywają
  // trzy naraz, więc idą osobnym rzędem pod drzewkiem.
  const podFinalem = oMiejsca.filter((m) => m.faza !== 'o_miejsce');
  const dalsze = oMiejsca.filter((m) => m.faza === 'o_miejsce');

  const karta = (m: TurniejMecz) => (
    <KartaDrabinki
      mecz={m}
      nazwy={(['a', 'b'] as const).map((s) => (
        czyWolnyLos(m) && !(s === 'a' ? m.druzynaAId : m.druzynaBId)
          ? 'awans bez gry'
          : nazwaSlotu(m, s, druzynyPoId, meczePoId, grupyPoId)
      )) as [string, string]}
      arena={m.arenaId ? arenyPoId.get(m.arenaId) : undefined}
      onClick={onKlikMeczu ? () => onKlikMeczu(m.id) : undefined}
    />
  );

  return (
    <div className="space-y-6">
    {rundy.length + podFinalem.length > 0 && (
    <div className="-mx-1 overflow-x-auto px-1 pb-2">
      <div
        className={`grid gap-x-6 [--kolumna:9.5rem] md:gap-x-12 md:[--kolumna:13rem] ${kolumny === 1 ? 'max-w-md' : ''}`}
        style={{
          gridTemplateColumns: `repeat(${kolumny}, minmax(var(--kolumna), 1fr))`,
          gridTemplateRows: `auto repeat(${Math.max(liczbaWierszy, 1)}, 1fr)`,
        }}
        data-drabinka
      >
        {rundy.map((faza, k) => (
          <h3 key={faza} className={NAGLOWEK} style={{ gridColumn: k + 1, gridRow: 1 }}>
            {FAZA_LABEL[faza]}
          </h3>
        ))}
        {pola.map((p) => (
          <div
            key={p.mecz.id}
            className="relative flex min-w-0 items-center py-1.5"
            style={{ gridColumn: p.kolumna + 1, gridRow: `${p.wiersz + 2} / span ${p.rozpietosc}` }}
          >
            {(p.liniaA || p.liniaB) && (
              <span aria-hidden className={`${LINIA} -left-3 top-1/2 w-3 border-t-2 md:-left-6 md:w-6`} />
            )}
            {p.liniaA && <span aria-hidden className={`${LINIA} -left-3 bottom-1/2 top-1/4 border-l-2 md:-left-6`} />}
            {p.liniaB && <span aria-hidden className={`${LINIA} -left-3 bottom-1/4 top-1/2 border-l-2 md:-left-6`} />}
            {p.liniaDalej && (
              <span aria-hidden className={`${LINIA} -right-3 top-1/2 w-3 border-t-2 md:-right-6 md:w-6`} />
            )}
            {karta(p.mecz)}
          </div>
        ))}
        {/* Mecze przegranych pod finałem, poza drzewkiem: nikt z nich nie idzie dalej. */}
        {podFinalem.map((m, i) => (
            <div
              key={m.id}
              className="min-w-0 space-y-1.5 pt-4"
              style={{ gridColumn: kolumny, gridRow: Math.max(liczbaWierszy, 1) + 2 + i }}
            >
              <h3 className={NAGLOWEK}>{m.faza === 'o_3_miejsce' ? FAZA_LABEL[m.faza] : 'Mecz o miejsce'}</h3>
              {karta(m)}
            </div>
        ))}
      </div>
    </div>
    )}
    {dalsze.length > 0 && (
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Mecze o dalsze miejsca">
        {dalsze.map((m) => (
          <div key={m.id} className="min-w-0 space-y-1.5">
            <h3 className={NAGLOWEK}>{etykietaFazyMeczu(m)}</h3>
            {karta(m)}
          </div>
        ))}
      </section>
    )}
    </div>
  );
}

/** Dwie drużyny jedna pod drugą, wynik po prawej: w wąskiej kolumnie układ
 *  „A vs B” z listy meczów łamał nazwy na trzy wiersze. */
function KartaDrabinki({ mecz, nazwy, arena, onClick }: {
  mecz: TurniejMecz;
  nazwy: [string, string];
  arena?: string;
  onClick?: () => void;
}) {
  const wolnyLos = czyWolnyLos(mecz);
  const zWynikiem = !wolnyLos && (mecz.status === 'zakonczony' || mecz.status === 'walkower' || mecz.status === 'trwa');
  const poMeczu = wolnyLos || mecz.status === 'zakonczony' || mecz.status === 'walkower' || mecz.status === 'odwolany';
  const zwyciezca = zWynikiem && mecz.status !== 'trwa' ? stronaZwyciezcy(mecz) : null;
  const termin = mecz.zaplanowanyAt ? terminMeczuNaKarcie(mecz.zaplanowanyAt) : null;
  const status = wolnyLos
    ? { label: 'Wolny los', ton: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300' }
    : mecz.status !== 'zaplanowany' && mecz.status !== 'zakonczony' ? STATUS_MECZU[mecz.status] : null;
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      onClick={onClick}
      className={[
        'block w-full min-w-0 overflow-hidden rounded-xl border-l-4 bg-white text-left ring-1 ring-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)] dark:bg-slate-800 dark:ring-slate-700',
        poMeczu ? 'border-l-slate-300 dark:border-l-slate-600' : 'border-l-primary-600',
        onClick ? 'transition-shadow hover:shadow-[0_4px_16px_rgba(0,0,0,0.08)] active:scale-[0.995]' : '',
        wolnyLos ? 'opacity-60' : '',
      ].join(' ')}
    >
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-2.5 pt-2 text-xs text-slate-500 dark:text-slate-300 md:px-3">
        <span className="min-w-0 truncate font-medium">M{mecz.numer}{arena && ` · ${arena}`}</span>
        {status ? (
          <span className={`shrink-0 rounded-full px-2 py-0.5 font-medium ${status.ton}`}>{status.label}</span>
        ) : termin ? (
          <span className="shrink-0">
            {termin.dzien}{' '}
            <span className={poMeczu ? 'font-bold' : 'font-bold text-primary-700 dark:text-primary-300'}>{termin.godzina}</span>
          </span>
        ) : null}
      </span>
      <span className="mt-1 block divide-y divide-slate-100 dark:divide-slate-700">
        {(['a', 'b'] as const).map((s, i) => {
          const karne = s === 'a' ? mecz.karneA : mecz.karneB;
          return (
            <span
              key={s}
              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-sm leading-snug md:px-3 md:text-[15px] ${
                zwyciezca === s ? 'font-bold text-ink' : zwyciezca ? 'text-slate-500 dark:text-slate-400' : 'font-medium text-ink'
              }`}
            >
              <span className="line-clamp-2 min-w-0 break-words">{nazwy[i]}</span>
              {zWynikiem && (
                <span className="shrink-0 font-mono">
                  {s === 'a' ? mecz.wynikA : mecz.wynikB}
                  {karne !== undefined && <span className="text-xs font-normal"> ({karne})</span>}
                </span>
              )}
            </span>
          );
        })}
      </span>
    </Wrapper>
  );
}
