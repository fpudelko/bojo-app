'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { clsx } from 'clsx';
import { DNI, dodajDni, formatDnia, poczatekTygodnia } from '@/lib/rezerwacjeObiektu';
import { FOKUS } from './styl';

/** Month calendar of the sidebar: jumps the schedule to any day. */
export default function KalendarzMini({ data, dzis, tydzien, onWybierz }: {
  data: string; dzis: string; tydzien: boolean; onWybierz: (d: string) => void;
}) {
  const [miesiac, setMiesiac] = useState(`${data.slice(0, 7)}-01`);
  useEffect(() => { setMiesiac(`${data.slice(0, 7)}-01`); }, [data]);
  const start = poczatekTygodnia(miesiac);
  const wybranyTydzien = poczatekTygodnia(data);
  const skok = (o: number) => setMiesiac(`${dodajDni(miesiac, o > 0 ? 32 : -1).slice(0, 7)}-01`);

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-sm font-semibold capitalize text-white">{formatDnia(miesiac, { month: 'long', year: 'numeric' })}</p>
        <div className="flex">
          <button type="button" aria-label="Poprzedni miesiąc" onClick={() => skok(-1)} className={clsx('rounded-lg p-1.5 text-[#9dbfab] hover:bg-white/[0.06] hover:text-white', FOKUS)}><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" aria-label="Następny miesiąc" onClick={() => skok(1)} className={clsx('rounded-lg p-1.5 text-[#9dbfab] hover:bg-white/[0.06] hover:text-white', FOKUS)}><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-xs">
        {DNI.map((d) => <span key={d} className="py-1 text-[#6f9381]">{d}</span>)}
        {Array.from({ length: 42 }, (_, i) => dodajDni(start, i)).map((d, i) => {
          const wTygodniu = tydzien && poczatekTygodnia(d) === wybranyTydzien;
          return (
            <button
              key={d} type="button" onClick={() => onWybierz(d)}
              aria-label={formatDnia(d, { day: 'numeric', month: 'long' })} aria-current={d === data ? 'date' : undefined}
              className={clsx(
                'h-8 tabular-nums transition-colors', FOKUS,
                wTygodniu && 'bg-[#1d4a32]', wTygodniu && i % 7 === 0 && 'rounded-l-lg', wTygodniu && i % 7 === 6 && 'rounded-r-lg',
                !wTygodniu && 'rounded-lg',
                d === data && !tydzien ? 'bg-[#f2f7f4] font-bold text-[#061d12]' : 'hover:bg-white/[0.08]',
                d === data && !tydzien ? '' : d === dzis ? 'font-bold text-accent-500' : d.slice(0, 7) === miesiac.slice(0, 7) ? 'text-[#cfe3d7]' : 'text-[#4d7460]',
              )}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
