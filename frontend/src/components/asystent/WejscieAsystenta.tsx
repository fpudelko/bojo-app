'use client';

import { ChevronRight } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { ustawOknoAsystenta } from '@/lib/asystent/okno';
import IkonaAsystenta from './IkonaAsystenta';

const TRESC = {
  mecz: { tytul: 'Opisz mecz, a ja go utworzę', opis: 'Napisz, kiedy, gdzie i ile osób. O resztę dopytam.' },
  sparing: { tytul: 'Opisz sparing, a ja go utworzę', opis: 'Napisz, kiedy, gdzie i ilu na ilu. O resztę dopytam.' },
  turniej: { tytul: 'Opisz turniej, a ja go utworzę', opis: 'Napisz, kiedy, gdzie i ile drużyn. O resztę dopytam.' },
};

/** Row above the form: the same conversation as the button in the header,
 *  offered where somebody is about to fill everything in by hand. */
export default function WejscieAsystenta({ rodzaj }: { rodzaj: keyof typeof TRESC }) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <button
      type="button"
      onClick={() => ustawOknoAsystenta(true, 'nowy')}
      data-wejscie-asystenta
      className="mb-5 flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-left transition-colors hover:border-accent-500"
    >
      <IkonaAsystenta className="h-6 w-6 shrink-0 text-accent-500" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-white">{TRESC[rodzaj].tytul}</span>
        <span className="block text-sm text-slate-500">{TRESC[rodzaj].opis}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
    </button>
  );
}
