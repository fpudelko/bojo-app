'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/lib/toast';
import { nazwyZablokowanych, ustawBlokade, useZablokowani, type Zablokowany } from '@/lib/zablokowani';

/** The way back from a block. Shown in the profile only when there is someone. */
export default function ZablokowaneOsoby() {
  const { user } = useAuth();
  const { toast } = useToast();
  const zablokowani = useZablokowani();
  const [osoby, setOsoby] = useState<Zablokowany[]>([]);
  useEffect(() => {
    let aktualne = true;
    nazwyZablokowanych(Array.from(zablokowani)).then((o) => { if (aktualne) setOsoby(o); }, (e) => console.warn('[ZablokowaneOsoby]', e));
    return () => { aktualne = false; };
  }, [zablokowani]);
  if (!user || osoby.length === 0) return null;
  return (
    <section aria-label="Zablokowane osoby" className="py-2">
      <h2 className="pt-2 text-[15px] text-white">Zablokowane osoby</h2>
      <ul>
        {osoby.map((o) => (
          <li key={o.id} className="flex min-h-[48px] items-center gap-3">
            <span className="min-w-0 flex-1 truncate text-sm text-slate-300">{o.nazwa}</span>
            <button
              type="button"
              onClick={() => ustawBlokade(user.id, o.id, false).catch((e) => toast(e instanceof Error ? e.message : 'Nie udało się odblokować.', 'error'))}
              className="min-h-[44px] px-2 text-sm font-semibold text-primary-300 hover:text-white"
            >
              Odblokuj
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
