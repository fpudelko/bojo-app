'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { clsx } from 'clsx';

/** Desktop only (lg+): collapses the list next to the map, or brings it back. */
export default function PrzyciskZwinieciaListy({
  zwinieta, onClick, className,
}: { zwinieta: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={!zwinieta}
      className={clsx(
        'hidden lg:flex h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-md transition-colors hover:bg-slate-50',
        className,
      )}
    >
      {zwinieta
        ? <><PanelLeftOpen className="h-4 w-4" aria-hidden />Pokaż listę</>
        : <><PanelLeftClose className="h-4 w-4" aria-hidden />Zwiń listę</>}
    </button>
  );
}
