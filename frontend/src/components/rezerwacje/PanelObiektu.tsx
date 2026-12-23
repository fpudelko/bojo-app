'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Banknote, CalendarRange, Settings2, Smartphone } from 'lucide-react';
import { clsx } from 'clsx';
import { LogoIcon } from '@/components/Logo';
import Header from '@/components/layout/Header';
import EkranLadowania from '@/components/ui/EkranLadowania';
import { HideBottomNav } from '@/lib/bottomNavVisibility';
import { terazWPolsce } from '@/lib/czasPolski';
import type { PanelObiektuDane, ZrodloGrafiku } from '@/lib/rezerwacjeObiektu';
import CennikObiektu from './CennikObiektu';
import GrafikObiektu from './GrafikObiektu';
import KalendarzMini from './KalendarzMini';
import UstawieniaPanelu from './UstawieniaPanelu';
import { FOKUS, KAFEL, KRESKI, LEGENDA } from './styl';

const ZAKLADKI = [
  ['grafik', 'Grafik', CalendarRange], ['cennik', 'Cennik i godziny', Banknote], ['ustawienia', 'Boiska i ustawienia', Settings2],
] as const;

/**
 * The venue owner's panel (migration 226). Built for a monitor at the
 * reception desk: from `lg` up it fills the window exactly, sidebar on the
 * left, schedule in the middle, details on the right, and only the grid
 * scrolls. No site header here: matches and teams are the player's side. Below that it is an ordinary scrolling page with tabs on top.
 */
export default function PanelObiektu({ zrodlo, widokGracza, poczatkowyDzien, pokaz = false }: { zrodlo: ZrodloGrafiku; widokGracza: string; poczatkowyDzien?: string; pokaz?: boolean }) {
  const [dzis] = useState(() => terazWPolsce().data);
  const [dane, setDane] = useState<PanelObiektuDane | null | undefined>(undefined);
  const [blad, setBlad] = useState('');
  const [zakladka, setZakladka] = useState<(typeof ZAKLADKI)[number][0]>('grafik');
  const [data, setData] = useState(poczatkowyDzien ?? dzis);
  const [widok, setWidok] = useState<'dzien' | 'tydzien'>('dzien');
  const wczytaj = useCallback(async () => {
    try { setDane(await zrodlo.wczytaj()); } catch (e) { setBlad(e instanceof Error ? e.message : 'Nie udało się wczytać obiektu.'); }
  }, [zrodlo]);
  useEffect(() => { void wczytaj(); }, [wczytaj]);

  if (blad || dane === null) {
    return <div className="flex min-h-screen flex-col bg-canvas"><Header /><main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-white">{blad || 'Ten obiekt nie ma włączonych rezerwacji.'}</p><Link href="/admin/rezerwacje" className="font-semibold text-accent-500">Wróć do listy obiektów</Link></main></div>;
  }
  if (!dane) return <div className="flex min-h-screen flex-col bg-canvas"><Header /><EkranLadowania /></div>;

  return (
    <div className="flex min-h-screen flex-col bg-[#061d12] lg:h-screen lg:min-h-0 lg:overflow-hidden">
      <HideBottomNav />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="flex shrink-0 flex-col border-b border-[#1d4a32] bg-[#04150d] px-4 pt-3 lg:w-[248px] lg:overflow-y-auto lg:border-b-0 lg:border-r lg:py-5">
          <div className="mb-4 flex items-center justify-between">
            <Link href="/" aria-label="Bojo, strona główna" className={clsx('rounded-lg', FOKUS)}><LogoIcon size={32} /></Link>
            <Link href="/admin/rezerwacje" className={clsx('inline-flex items-center gap-1.5 rounded-md text-sm text-[#9dbfab] hover:text-white', FOKUS)}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Obiekty</Link>
          </div>
          <p className="font-display text-xl font-bold leading-tight text-white">{dane.nazwa}</p>
          <p className="mt-0.5 text-[13px] text-[#7fa18e]">{dane.adres}</p>
          {pokaz && <p className="mt-2 text-[13px] text-[#cfe3d7]">Dane są przykładowe, a zmiany znikną po odświeżeniu.</p>}
          <nav aria-label="Panel obiektu" className="scrollbar-hide -mx-1 mt-3 flex gap-1 overflow-x-auto pb-3 lg:mt-5 lg:flex-col lg:pb-0">
            {ZAKLADKI.map(([id, nazwa, Ikona]) => (
              <button key={id} type="button" onClick={() => setZakladka(id)} aria-current={zakladka === id ? 'page' : undefined}
                className={clsx('flex h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-[15px] font-semibold transition-colors', FOKUS, zakladka === id ? 'bg-[#1d4a32] text-white' : 'text-[#9dbfab] hover:bg-white/[0.05] hover:text-white')}>
                <Ikona className="h-[18px] w-[18px]" aria-hidden="true" />{nazwa}
              </button>
            ))}
            <Link href={widokGracza} className={clsx('flex h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-[15px] font-semibold text-[#9dbfab] transition-colors hover:bg-white/[0.05] hover:text-white', FOKUS)}>
              <Smartphone className="h-[18px] w-[18px]" aria-hidden="true" />Zobacz jako klient
            </Link>
          </nav>
          {zakladka === 'grafik' && (
            <div className="mt-6 hidden flex-1 flex-col lg:flex">
              <KalendarzMini data={data} dzis={dzis} tydzien={widok === 'tydzien'} onWybierz={setData} />
              <ul className="mt-auto space-y-2 pt-6 text-[13px] text-[#9dbfab]" aria-label="Kolory w grafiku">
                {LEGENDA.map(([k, n]) => <li key={k} className="flex items-center gap-2.5"><span className={clsx('h-3.5 w-3.5 rounded', KAFEL[k])} style={k === 'blokada' ? KRESKI : undefined} />{n}</li>)}
              </ul>
            </div>
          )}
        </aside>
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {zakladka === 'grafik' && <GrafikObiektu dane={dane} zrodlo={zrodlo} dzis={dzis} data={data} onData={setData} widok={widok} onWidok={setWidok} />}
          {zakladka === 'cennik' && <CennikObiektu dane={dane} zrodlo={zrodlo} onZapisano={wczytaj} />}
          {zakladka === 'ustawienia' && <UstawieniaPanelu dane={dane} zrodlo={zrodlo} onZapisano={wczytaj} />}
        </main>
      </div>
    </div>
  );
}
