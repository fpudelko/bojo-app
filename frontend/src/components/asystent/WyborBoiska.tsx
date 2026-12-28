'use client';

import { useEffect, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import type { Field } from '@/types';
import { szukajBoiska } from '@/lib/asystent/szukajBoiska';
import { skrocAdres } from '@/lib/utils';

/** Venues from our catalogue matching the words from the conversation. Always a choice,
 *  even with one hit: a wrong venue set silently is only noticed on site. */
export default function WyborBoiska({ fraza, sport, onWybierz, inne }: {
  fraza: string;
  sport?: string;
  onWybierz: (f: Field) => void;
  /** Ways out when the place is not on the list. */
  inne: { etykieta: string; onClick: () => void }[];
}) {
  const [trafienia, setTrafienia] = useState<Field[] | null>(null);

  useEffect(() => {
    let anulowane = false;
    setTrafienia(null);
    szukajBoiska(fraza, sport)
      .catch(() => [] as Field[])
      .then((t) => { if (!anulowane) setTrafienia(t); });
    return () => { anulowane = true; };
  }, [fraza, sport]);

  if (!trafienia) {
    return <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Szukam boiska „{fraza}”…</p>;
  }
  return (
    <div className="space-y-2" data-wybor-boiska>
      <p className="text-sm font-semibold text-white">
        {!trafienia.length ? `Nie znalazłem w katalogu „${fraza}”. Napisz dokładniejszą nazwę albo:` : trafienia.length === 1 ? 'Czy to to boisko?' : 'Które to boisko?'}
      </p>
      {trafienia.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onWybierz(f)}
          className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-slate-600 px-3 py-2 text-left transition-colors hover:border-accent-500"
        >
          <MapPin className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-white">{f.name}</span>
            <span className="block truncate text-xs text-slate-500">{skrocAdres(f.address)}</span>
          </span>
        </button>
      ))}
      {inne.map((i) => (
        <button key={i.etykieta} type="button" onClick={i.onClick} className="block min-h-[44px] text-left text-sm font-semibold text-accent-500">{i.etykieta}</button>
      ))}
    </div>
  );
}
