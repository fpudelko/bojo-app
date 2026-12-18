'use client';

// Every tournament, also those nobody has visited yet (migration 216). The
// table on „Wejścia” lists only visited ones, so an old tournament or one
// before its first visitor could not be opened at all. Migration 217 adds the
// numbers to compare tournaments by, a sort and a CSV export.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Share2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAdminStan } from '@/lib/admin';
import { czasCzytelnie, krotkaData, procent } from '@/lib/analitykaRaporty';
import { PrzyciskCsv, RamaAnalityki } from '@/components/admin/Analityka';
import type { KolumnaCsv } from '@/lib/csv';

interface TurniejNaLiscie {
  id: string; nazwa: string; format: string; status: string;
  data_startu: string; data_konca: string | null; miasto: string | null; widocznosc: string;
  organizator: string | null; druzyny: number; zawodnicy: number; z_kontem: number;
  odwiedzajacy: number; udostepnione: boolean;
  // 217 (absent before it reaches the database):
  odslony?: number; z_zewnatrz?: number; linki_wyslane?: number; mediana_czasu_s?: number | null;
  szczyt_dnia?: number | null; nowe_konta?: number; mecze?: number; rozegrane?: number;
  sponsor_klik?: number; udostepnienia?: number;
}

const SORTOWANIA = [
  { klucz: 'data', etykieta: 'Data', wartosc: (t: TurniejNaLiscie) => t.data_startu },
  { klucz: 'odwiedzajacy', etykieta: 'Odwiedzający', wartosc: (t: TurniejNaLiscie) => t.odwiedzajacy },
  { klucz: 'szczyt', etykieta: 'Szczyt dnia', wartosc: (t: TurniejNaLiscie) => t.szczyt_dnia ?? 0 },
  { klucz: 'konta', etykieta: 'Nowe konta', wartosc: (t: TurniejNaLiscie) => t.nowe_konta ?? 0 },
  { klucz: 'z_kontem', etykieta: '% z kontem', wartosc: (t: TurniejNaLiscie) => (t.zawodnicy ? t.z_kontem / t.zawodnicy : -1) },
  { klucz: 'sponsorzy', etykieta: 'Klik w sponsorów', wartosc: (t: TurniejNaLiscie) => t.sponsor_klik ?? 0 },
  { klucz: 'czas', etykieta: 'Czas wizyty', wartosc: (t: TurniejNaLiscie) => t.mediana_czasu_s ?? -1 },
] as const;
type Sortowanie = (typeof SORTOWANIA)[number]['klucz'];

const KOLUMNY_CSV: KolumnaCsv<TurniejNaLiscie>[] = [
  { naglowek: 'Nazwa', wartosc: (t) => t.nazwa },
  { naglowek: 'Start', wartosc: (t) => t.data_startu },
  { naglowek: 'Koniec', wartosc: (t) => t.data_konca },
  { naglowek: 'Miasto', wartosc: (t) => t.miasto },
  { naglowek: 'Status', wartosc: (t) => t.status },
  { naglowek: 'Organizator', wartosc: (t) => t.organizator },
  { naglowek: 'Drużyny', wartosc: (t) => t.druzyny },
  { naglowek: 'Zawodnicy', wartosc: (t) => t.zawodnicy },
  { naglowek: 'Z kontem', wartosc: (t) => t.z_kontem },
  { naglowek: 'Nowe konta zawodników', wartosc: (t) => t.nowe_konta },
  { naglowek: 'Mecze', wartosc: (t) => t.mecze },
  { naglowek: 'Rozegrane', wartosc: (t) => t.rozegrane },
  { naglowek: 'Odwiedzający (osobo-dni)', wartosc: (t) => t.odwiedzajacy },
  { naglowek: 'Szczyt dnia', wartosc: (t) => t.szczyt_dnia },
  { naglowek: 'Wyświetlenia', wartosc: (t) => t.odslony },
  { naglowek: 'Spoza Bojo', wartosc: (t) => t.z_zewnatrz },
  { naglowek: 'Z wysłanego linku', wartosc: (t) => t.linki_wyslane },
  { naglowek: 'Mediana czasu wejścia (s)', wartosc: (t) => t.mediana_czasu_s },
  { naglowek: 'Udostępnienia', wartosc: (t) => t.udostepnienia },
  { naglowek: 'Kliknięcia w sponsorów', wartosc: (t) => t.sponsor_klik },
  { naglowek: 'Udostępnione organizatorowi', wartosc: (t) => t.udostepnione },
];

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
  const [sortuj, setSortuj] = useState<Sortowanie>('data');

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
    const pasujace = q ? lista.filter((t) => bezOgonkow(`${t.nazwa} ${t.miasto ?? ''} ${t.organizator ?? ''}`).includes(q)) : lista;
    const klucz = SORTOWANIA.find((x) => x.klucz === sortuj) ?? SORTOWANIA[0];
    return [...pasujace].sort((a, b) => {
      const va = klucz.wartosc(a);
      const vb = klucz.wartosc(b);
      return va < vb ? 1 : va > vb ? -1 : a.nazwa.localeCompare(b.nazwa, 'pl');
    });
  }, [lista, szukaj, sortuj]);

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

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Sortuj
          <select
            value={sortuj}
            onChange={(e) => setSortuj(e.target.value as Sortowanie)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-900"
          >
            {SORTOWANIA.map((x) => <option key={x.klucz} value={x.klucz}>{x.etykieta}</option>)}
          </select>
        </label>
        <span className="ml-auto">
          <PrzyciskCsv nazwa="turnieje porownanie" kolumny={KOLUMNY_CSV} wiersze={widoczne} />
        </span>
      </div>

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
              {(t.szczyt_dnia || t.nowe_konta || t.sponsor_klik || t.mediana_czasu_s) ? (
                <p className="mt-1 text-xs tabular-nums text-slate-500">
                  {[
                    t.szczyt_dnia ? `szczyt ${t.szczyt_dnia} os./dzień` : '',
                    t.z_zewnatrz ? `${t.z_zewnatrz} spoza Bojo` : '',
                    t.nowe_konta ? `${t.nowe_konta} nowych kont` : '',
                    t.mediana_czasu_s ? `wejście ${czasCzytelnie(t.mediana_czasu_s)}` : '',
                    t.sponsor_klik ? `${t.sponsor_klik} klik. w sponsorów` : '',
                  ].filter(Boolean).join(' · ')}
                </p>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
      {lista && widoczne.length === 0 && <p className="text-sm text-slate-500">Nic nie pasuje.</p>}
    </RamaAnalityki>
  );
}
