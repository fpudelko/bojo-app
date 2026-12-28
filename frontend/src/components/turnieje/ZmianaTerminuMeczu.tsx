'use client';
// Reschedule ONE match (2026-12-11): new day and time, another pitch, or
// "termin do ustalenia" (no date). In a league this is weekly routine: a team
// cannot make it, the game moves to a Wednesday or waits for a date.
//
// The panel's time editor keeps the day (one-day tournaments); this form is
// the only place that moves a match to another day. Saved with `updateMecz()`,
// guarded by RLS `czy_prowadzi_mecz` like every other change of a match.
import PoleGodziny from '@/components/ui/PoleGodziny';
import { useState } from 'react';
import Button from '@/components/ui/Button';
import { chwilaWPolsce, instantZCzasuPolskiego } from '@/lib/czasPolski';
import type { TurniejArena, TurniejMecz } from '@/types';

export interface NowyTermin {
  zaplanowanyAt: string | null;
  arenaId?: string | null;
}

const pole = 'w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-ink dark:border-slate-700 dark:bg-slate-900';

export default function ZmianaTerminuMeczu({ mecz, areny, domyslnyDzien, onZapisz }: {
  mecz: Pick<TurniejMecz, 'zaplanowanyAt' | 'arenaId'>;
  areny: readonly TurniejArena[];
  /** Day to start from when the match has no date (e.g. tournament start). */
  domyslnyDzien: string;
  onZapisz: (t: NowyTermin) => Promise<void>;
}) {
  const teraz = mecz.zaplanowanyAt ? chwilaWPolsce(mecz.zaplanowanyAt) : null;
  const [otwarte, setOtwarte] = useState(false);
  const [data, setData] = useState(teraz?.data ?? domyslnyDzien);
  const [godzina, setGodzina] = useState(teraz?.godzina.slice(0, 5) ?? '');
  const [arena, setArena] = useState(mecz.arenaId ?? '');
  const [zapisuje, setZapisuje] = useState(false);

  const zapisz = async (t: NowyTermin) => {
    setZapisuje(true);
    try {
      await onZapisz(t);
      setOtwarte(false);
    } finally {
      setZapisuje(false);
    }
  };

  if (!otwarte) {
    return (
      <button
        type="button"
        onClick={() => setOtwarte(true)}
        className="text-xs font-medium text-primary-600 underline-offset-2 hover:underline dark:text-primary-400"
      >
        Zmień termin
      </button>
    );
  }

  const zArena = (zaplanowanyAt: string | null): NowyTermin =>
    areny.length > 1 && arena !== (mecz.arenaId ?? '') ? { zaplanowanyAt, arenaId: arena || null } : { zaplanowanyAt };

  return (
    <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
      <p className="text-sm font-semibold text-ink">Nowy termin meczu</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-xs text-slate-500">
          Dzień
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} className={pole} />
        </label>
        <label className="space-y-1 text-xs text-slate-500">
          Godzina
          <PoleGodziny value={godzina} onChange={(e) => setGodzina(e.target.value)} className={pole} />
        </label>
      </div>
      {areny.length > 1 && (
        <label className="block space-y-1 text-xs text-slate-500">
          Boisko
          <select value={arena} onChange={(e) => setArena(e.target.value)} className={pole}>
            <option value="">Bez boiska</option>
            {areny.map((a) => <option key={a.id} value={a.id}>{a.nazwa}</option>)}
          </select>
        </label>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button
          onClick={() => zapisz(zArena(instantZCzasuPolskiego(data, godzina)))}
          disabled={zapisuje || !data || !godzina}
          className="min-h-[44px]"
        >
          Zapisz termin
        </Button>
        {mecz.zaplanowanyAt && (
          <Button variant="outline" onClick={() => zapisz(zArena(null))} disabled={zapisuje} className="min-h-[44px]">
            Termin do ustalenia
          </Button>
        )}
        <button type="button" onClick={() => setOtwarte(false)} className="min-h-[44px] px-2 text-sm text-slate-500">
          Anuluj
        </button>
      </div>
    </div>
  );
}
