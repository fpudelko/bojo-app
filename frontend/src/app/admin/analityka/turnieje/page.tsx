'use client';

// Every tournament, also those nobody has visited yet (migration 216). The
// table on „Wejścia” lists only visited ones, so an old tournament or one
// before its first visitor could not be opened at all.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Share2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAdminStan } from '@/lib/admin';
import { krotkaData, procent } from '@/lib/analitykaRaporty';
import { RamaAnalityki } from '@/components/admin/Analityka';

interface TurniejNaLiscie {
  id: string; nazwa: string; format: string; status: string;
  data_startu: string; data_konca: string | null; miasto: string | null; widocznosc: string;
  organizator: string | null; druzyny: number; zawodnicy: number; z_kontem: number;
  odwiedzajacy: number; udostepnione: boolean;
}

const STATUSY: Record<string, string> = {
  szkic: 'szkic', zapisy: 'zapisy', zamkniete_zapisy: 'zapisy zamknięte', trwa: 'trwa', zakonczony: 'zakończony', odwolany: 'odwołany',
};

function bezOgonkow(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');
}

export default function AnalitykaListaTurniejowPage() {
  const admin = useAdminStan();
  const [lista, setLista] = useState<TurniejNaLiscie[] | null>(null);
  const [laduje, setLaduje] = useState(true);
  const [blad, setBlad] = useState<string | null>(null);
  const [szukaj, setSzukaj] = useState('');

  const wczytaj = useCallback(async () => {
    setLaduje(true);
    setBlad(null);
    const { data, error } = await supabase.rpc('analityka_lista_turniejow');
    if (error) setBlad(error.message);
    setLista((data as TurniejNaLiscie[] | null) ?? []);
    setLaduje(false);
  }, []);

  useEffect(() => { if (admin) void wczytaj(); }, [admin, wczytaj]);

  const widoczne = useMemo(() => {
    const q = bezOgonkow(szukaj.trim());
    if (!lista) return [];
    if (!q) return lista;
    return lista.filter((t) => bezOgonkow(`${t.nazwa} ${t.miasto ?? ''} ${t.organizator ?? ''}`).includes(q));
  }, [lista, szukaj]);

  return (
    <RamaAnalityki
      tytul="Turnieje"
      podtytul={lista ? `${lista.length} turniejów i lig · kliknij, żeby zobaczyć raport i pobrać PDF` : undefined}
      laduje={laduje}
      odswiez={wczytaj}
    >
      <label className="mb-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
        <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
        <input
          type="search"
          value={szukaj}
          onChange={(e) => setSzukaj(e.target.value)}
          placeholder="Szukaj po nazwie, mieście, organizatorze"
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
        />
      </label>

      {blad && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">Nie udało się wczytać listy: {blad}</p>}

      <ul className="space-y-2">
        {widoczne.map((t) => (
          <li key={t.id}>
            <Link
              href={`/admin/analityka/turnieje/${t.id}`}
              className="block rounded-2xl border border-slate-200 bg-white p-4 hover:border-primary-300"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{t.nazwa}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {krotkaData(t.data_startu)}
                    {t.data_konca && t.data_konca !== t.data_startu ? ` – ${krotkaData(t.data_konca)}` : ''}
                    {t.miasto ? ` · ${t.miasto}` : ''} · {STATUSY[t.status] ?? t.status}
                    {t.organizator ? ` · ${t.organizator}` : ''}
                  </p>
                </div>
                {t.udostepnione && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                    <Share2 className="h-3 w-3" aria-hidden /> organizator widzi
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm tabular-nums text-slate-700">
                {t.druzyny} drużyn · {t.zawodnicy} zawodników
                {t.zawodnicy ? ` (${procent(t.z_kontem, t.zawodnicy)}% z kontem)` : ''} · {t.odwiedzajacy} odwiedzających
              </p>
            </Link>
          </li>
        ))}
      </ul>
      {lista && widoczne.length === 0 && <p className="text-sm text-slate-500">Nic nie pasuje.</p>}
    </RamaAnalityki>
  );
}
