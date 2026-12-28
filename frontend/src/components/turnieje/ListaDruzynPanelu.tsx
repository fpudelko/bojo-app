'use client';

// Lista „W turnieju” w panelu. Domyślnie wiersz robi jedno: otwiera drużynę.
// Wpisowe i usuwanie są w trybie edycji (2026-12-28): krzyżyk przy każdej
// z 20 drużyn i plakietka przełączana przypadkowym dotknięciem sprawiały, że
// organizator bał się przewijać tę listę.
import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Trash2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import { odmienZawodnikow } from '@/lib/turniejEtykiety';
import type { TurniejDruzyna } from '@/types';

export default function ListaDruzynPanelu({ druzyny, wpisowe, hrefDruzyny, onOplacone, onUsun }: {
  druzyny: TurniejDruzyna[];
  /** Turniej ma wpisowe: pokaż, kto zapłacił. */
  wpisowe: boolean;
  hrefDruzyny: (id: string) => string;
  onOplacone: (d: TurniejDruzyna) => Promise<void>;
  onUsun: (d: TurniejDruzyna) => void;
}) {
  const [edycja, setEdycja] = useState(false);
  const [zapisuje, setZapisuje] = useState<string | null>(null);

  const opis = (d: TurniejDruzyna) =>
    `${d.liczbaZawodnikow ? `${odmienZawodnikow(d.liczbaZawodnikow)} · ` : ''}${d.kapitanId ? 'ma kapitana' : 'bez kapitana'}`;
  const ramka = 'rounded-xl border border-slate-100 bg-white p-3 dark:border-slate-700 dark:bg-slate-800';

  return (
    <>
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-sm font-semibold text-slate-500">W turnieju ({druzyny.length})</h2>
        {druzyny.length > 0 && (
          <Button size="sm" variant={edycja ? 'primary' : 'outline'} onClick={() => setEdycja(!edycja)} className="min-h-[44px] shrink-0">
            {edycja ? 'Gotowe' : wpisowe ? 'Wpisowe i usuwanie' : 'Usuń drużynę'}
          </Button>
        )}
      </div>
      {druzyny.map((d) => edycja ? (
        <div key={d.id} className={ramka}>
          <p className="break-words font-medium text-ink">{d.nazwa}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            {wpisowe ? (
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={!!d.wpisoweOplaconeAt}
                  disabled={zapisuje === d.id}
                  onChange={async () => { setZapisuje(d.id); await onOplacone(d); setZapisuje(null); }}
                  aria-label={`Wpisowe opłacone: ${d.nazwa}`}
                  className="h-5 w-5 accent-primary-600"
                />
                Wpisowe opłacone
              </label>
            ) : <span className="text-xs text-slate-500 dark:text-slate-400">{opis(d)}</span>}
            <button type="button" onClick={() => onUsun(d)} aria-label={`Usuń drużynę ${d.nazwa}`} className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-2 text-sm font-medium text-red-600 dark:text-red-400">
              <Trash2 className="h-4 w-4" aria-hidden /> Usuń
            </button>
          </div>
        </div>
      ) : (
        <Link key={d.id} prefetch={false} href={hrefDruzyny(d.id)} className={`flex items-center gap-2 ${ramka}`}>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 break-words font-medium text-ink">{d.nazwa}</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {opis(d)}{wpisowe && ` · wpisowe ${d.wpisoweOplaconeAt ? 'opłacone' : 'nieopłacone'}`}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
        </Link>
      ))}
      {druzyny.length === 0 && <p className="text-sm text-slate-400">Jeszcze nikogo.</p>}
    </>
  );
}
