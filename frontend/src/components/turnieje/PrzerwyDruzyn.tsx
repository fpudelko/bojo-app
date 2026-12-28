'use client';

// Ile odpoczywa każda drużyna. Od `lg` stoi obok terminarza, na telefonie jest
// zwinięta z jednym zdaniem podsumowania. Dotknięcie drużyny podświetla jej mecze.
import { useEffect, useMemo, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { odpoczynekDruzyn, koniecUkladu, type CzasyUkladu, type MeczUkladu } from '@/lib/ukladMeczow';
import { chwilaWPolsce } from '@/lib/czasPolski';
import { withCount } from '@/lib/plural';
import { useSzeroko } from './UkladTerminarza';

const godzina = (iso: string) => chwilaWPolsce(iso).godzina.slice(0, 5);

export default function PrzerwyDruzyn({ mecze, czasy, nazwaDruzyny, wyrozniona, onWyroznij }: {
  mecze: readonly MeczUkladu[];
  czasy: CzasyUkladu;
  nazwaDruzyny: (id: string) => string;
  wyrozniona: string | null;
  onWyroznij: (id: string | null) => void;
}) {
  const druzyny = useMemo(
    () => odpoczynekDruzyn(mecze, czasy).sort((a, b) => nazwaDruzyny(a.druzynaId).localeCompare(nazwaDruzyny(b.druzynaId), 'pl')),
    [mecze, czasy, nazwaDruzyny],
  );
  const zPrzerwa = druzyny.filter((d) => d.najkrotsza !== undefined);
  const koniec = koniecUkladu(mecze, czasy);
  const wieleDni = new Set(mecze.flatMap((m) => (m.zaplanowanyAt ? [chwilaWPolsce(m.zaplanowanyAt).data] : []))).size > 1;
  const najkrotsza = Math.min(...zPrzerwa.map((d) => d.najkrotsza!));
  const najdluzsza = Math.max(...zPrzerwa.map((d) => d.najdluzsza!));
  // Na szerokim ekranie jest obok wolne miejsce, więc lista stoi otwarta.
  const szeroko = useSzeroko();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (szeroko && ref.current) ref.current.open = true; }, [szeroko]);
  if (druzyny.length === 0) return null;
  return (
    <details ref={ref} className="group rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 lg:sticky lg:top-44 lg:max-h-[calc(100svh-17rem)] lg:overflow-y-auto" data-przerwy-druzyn>
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">
            {koniec && !wieleDni ? `Koniec o ${godzina(koniec)}` : 'Przerwy drużyn'}
          </span>
          {zPrzerwa.length > 0 && (
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              Między swoimi meczami drużyny mają {najkrotsza === najdluzsza ? najkrotsza : `od ${najkrotsza} do ${najdluzsza}`} min
            </span>
          )}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="border-t border-slate-100 p-1.5 dark:border-slate-700">
        {druzyny.map((d) => (
          <li key={d.druzynaId}>
            <button
              type="button"
              aria-pressed={wyrozniona === d.druzynaId}
              onClick={() => onWyroznij(wyrozniona === d.druzynaId ? null : d.druzynaId)}
              className={`flex min-h-[44px] w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left ${wyrozniona === d.druzynaId ? 'bg-primary-50 dark:bg-primary-950/50' : 'hover:bg-slate-50 dark:hover:bg-slate-700/50'}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-medium text-ink">{nazwaDruzyny(d.druzynaId)}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {withCount(d.mecze, 'mecz', 'mecze', 'meczów')}{!wieleDni && `, ${godzina(d.odAt)}–${godzina(d.doAt)}`}
                </span>
              </span>
              {d.najkrotsza !== undefined && (
                <span className="shrink-0 text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">
                  {d.najkrotsza === d.najdluzsza ? d.najkrotsza : `${d.najkrotsza}–${d.najdluzsza}`} min
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
