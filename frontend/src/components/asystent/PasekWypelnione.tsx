import { X } from 'lucide-react';
import type { Field } from '@/types';
import WyborBoiska from './WyborBoiska';

export interface Wypelnione {
  /** Words from the ad to look the venue up; absent once nothing is to pick. */
  miejsce?: string;
  /** What the text did not say, in the genitive: „dnia”, „godziny”. */
  brakuje: string[];
}

/** Bar above a form filled by the assistant. It says outright that nothing
 *  exists yet: people are afraid a machine will do something behind them. */
export default function PasekWypelnione({ dane, sport, wybrane, onWybierz, onZamknij }: {
  dane: Wypelnione;
  sport?: string;
  /** Venue or pin already set in the form. */
  wybrane?: { nazwa?: string } | null;
  onWybierz: (f: Field) => void;
  onZamknij: () => void;
}) {
  return (
    <div className="mb-5 space-y-3 rounded-2xl border border-accent-500/50 bg-slate-800 px-4 py-3" data-z-ogloszenia>
      <div className="flex items-start gap-3">
        <p className="min-w-0 flex-1 text-sm text-slate-700">
          Formularz wypełniony za Ciebie. Zmień, co chcesz. Nic jeszcze nie powstało.
          {dane.brakuje.length > 0 && (
            <span className="mt-1 block font-semibold text-white">Brakuje: {dane.brakuje.join(', ')}. Uzupełnij te pola.</span>
          )}
        </p>
        <button type="button" onClick={onZamknij} aria-label="Zamknij informację o wypełnieniu" className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center text-slate-500 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      {dane.miejsce && !wybrane && <WyborBoiska fraza={dane.miejsce} sport={sport} onWybierz={onWybierz} />}
      {wybrane?.nazwa && <p className="truncate text-sm font-semibold text-white">Miejsce: {wybrane.nazwa}</p>}
    </div>
  );
}
