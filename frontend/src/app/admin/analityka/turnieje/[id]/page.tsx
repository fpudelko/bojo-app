'use client';

import { sekcjaTurnieju } from '@/lib/rodzajTurnieju';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Share2 } from 'lucide-react';
import { useAdminStan } from '@/lib/admin';
import { krotkaData } from '@/lib/analitykaRaporty';
import { czyStatystykiUdostepnione, ustawUdostepnienieStatystyk } from '@/lib/udostepnienieStatystyk';
import { RamaAnalityki } from '@/components/admin/Analityka';
import StatystykiTurnieju, { type RaportTurnieju } from '@/components/analityka/StatystykiTurnieju';

export default function AnalitykaTurniejuPage({ params }: { params: { id: string } }) {
  const admin = useAdminStan();
  const [raport, setRaport] = useState<RaportTurnieju | null>(null);
  const [udostepnione, setUdostepnione] = useState<boolean | null>(null);
  const [zapisuje, setZapisuje] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);

  useEffect(() => {
    if (admin) void czyStatystykiUdostepnione(params.id).then(setUdostepnione);
  }, [admin, params.id]);

  const przelacz = async () => {
    if (udostepnione === null) return;
    setZapisuje(true);
    setBlad(null);
    try {
      await ustawUdostepnienieStatystyk(params.id, !udostepnione);
      setUdostepnione(!udostepnione);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się zapisać.');
    } finally {
      setZapisuje(false);
    }
  };

  const t = raport?.turniej;
  const sekcja = sekcjaTurnieju(t && { dataStartu: t.data_startu, dataKonca: t.data_konca ?? undefined });

  return (
    <RamaAnalityki
      nad={
        <Link href="/admin/analityka/turnieje" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" /> Wszystkie turnieje
        </Link>
      }
      tytul={t?.nazwa ?? 'Turniej'}
      podtytul={t ? (
        <>
          {krotkaData(t.data_startu)}{t.data_konca && t.data_konca !== t.data_startu ? ` – ${krotkaData(t.data_konca)}` : ''}
          {t.miasto ? ` · ${t.miasto}` : ''} · organizuje {t.organizator ?? '?'}
          {' · '}
          <Link href={`/${sekcja}/${t.adres ?? t.id}`} className="text-primary-700 underline">strona turnieju</Link>
        </>
      ) : undefined}
    >
      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-semibold text-slate-900">
            <Share2 className="h-4 w-4 text-slate-500" aria-hidden /> Statystyki w panelu organizatora
          </p>
          <p className="mt-0.5 text-sm text-slate-500">
            {udostepnione === null ? 'Sprawdzam…'
              : udostepnione
                ? 'Udostępnione: organizator i współorganizatorzy widzą zakładkę „Statystyki” w panelu (bez imion i e-maili nowych kont).'
                : 'Nieudostępnione: organizator nie widzi tych liczb.'}
          </p>
          {blad && <p className="mt-1 text-sm text-red-700">{blad}</p>}
        </div>
        <button
          type="button"
          onClick={() => void przelacz()}
          disabled={udostepnione === null || zapisuje}
          className={`shrink-0 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50 ${udostepnione
            ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            : 'bg-primary-700 text-white hover:bg-primary-800'}`}
        >
          {udostepnione ? 'Wyłącz udostępnienie' : 'Udostępnij organizatorowi'}
        </button>
      </div>

      {admin && <StatystykiTurnieju turniejId={params.id} onRaport={setRaport} />}
    </RamaAnalityki>
  );
}
