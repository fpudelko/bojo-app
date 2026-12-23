'use client';

// Droga z jednej kategorii do pozostałych (cykl turniejów, 223). Bez cyklu
// albo przy błędzie nie pokazuje nic: turniej działa sam z siebie.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { getCykle, sciezkaCyklu } from '@/lib/turniejCykle';
import type { TurniejCykl } from '@/types';

export default function LinkDoCyklu({ cyklId, tekst = 'Zobacz wszystkie kategorie' }: { cyklId: string; tekst?: string }) {
  const [cykl, setCykl] = useState<TurniejCykl | null>(null);
  useEffect(() => {
    let aktualne = true;
    getCykle([cyklId]).then(([c]) => { if (aktualne) setCykl(c ?? null); }).catch(() => undefined);
    return () => { aktualne = false; };
  }, [cyklId]);
  if (!cykl) return null;
  return (
    <Link
      prefetch={false}
      href={sciezkaCyklu(cykl.slug)}
      className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-left hover:border-[#2c6a49]"
      data-link-do-cyklu
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-slate-400">{cykl.nazwa}</span>
        <span className="block text-sm font-semibold text-white">{tekst}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
    </Link>
  );
}
