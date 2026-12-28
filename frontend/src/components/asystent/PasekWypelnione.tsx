import { X } from 'lucide-react';

/** Bar above the match form when the conversation ended on a place missing
 *  from our catalogue: everything else is filled in, only the map is left. */
export default function PasekWypelnione({ onZamknij }: { onZamknij: () => void }) {
  return (
    <div className="mb-5 flex items-start gap-3 rounded-2xl border border-accent-500/50 bg-slate-800 px-4 py-3" data-z-rozmowy>
      <p className="min-w-0 flex-1 text-sm text-slate-700">
        Wszystko z rozmowy jest już wpisane. Wskaż miejsce i przejdź dalej. Mecz powstanie, gdy go opublikujesz.
      </p>
      <button type="button" onClick={onZamknij} aria-label="Zamknij informację o wypełnieniu" className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center text-slate-500 hover:text-white">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
