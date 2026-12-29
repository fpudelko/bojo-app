'use client';

import { useEffect, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { szukajMiejscowosci, type Miejscowosc } from '@/lib/miejscowosci';

/** Town for a sparing without a date. A choice even with one hit: there are
 *  dozens of places called "Nowa Wieś". */
export default function WyborOkolicy({ fraza, onWybierz }: { fraza: string; onWybierz: (m: Miejscowosc) => void }) {
  const [trafienia, setTrafienia] = useState<Miejscowosc[] | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setTrafienia(null);
    void szukajMiejscowosci(fraza, ctrl.signal).then((t) => { if (!ctrl.signal.aborted) setTrafienia(t.slice(0, 4)); });
    return () => ctrl.abort();
  }, [fraza]);

  if (!trafienia) {
    return <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Szukam miejscowości „{fraza}”…</p>;
  }
  return (
    <div className="space-y-2" data-wybor-okolicy>
      <p className="text-sm font-semibold text-white">
        {!trafienia.length ? `Nie znalazłem miejscowości „${fraza}”. Napisz jej nazwę albo kod pocztowy.` : trafienia.length === 1 ? 'Czy to ta miejscowość?' : 'Która to miejscowość?'}
      </p>
      {trafienia.map((m) => (
        <button
          key={`${m.lat},${m.lng}`}
          type="button"
          onClick={() => onWybierz(m)}
          className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-slate-600 px-3 py-2 text-left transition-colors hover:border-accent-500"
        >
          <MapPin className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-white">{m.nazwa}</span>
            <span className="block truncate text-xs text-slate-500">{m.kontekst}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
