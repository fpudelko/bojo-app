'use client';
// League schedule by ROUND (2026-12-11). A season has 200+ matches; as one
// list sorted by date it was unreadable, and a postponed game from August
// sat on top of "Najbliższe" until May. A league fan thinks in rounds:
// "what is in round 17", "who pauses", "what is still owed".
//
// Two views: one round at a time (arrows and a picker, opens on the current
// round, `biezacaKolejka()`), and "Zaległe": overdue and undated matches of
// all rounds, the list the organizer works through when rescheduling.
import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, CalendarClock } from 'lucide-react';
import WierszDnia from './WierszDnia';
import {
  biezacaKolejka, czyBezTerminu, czyZalegly, kolejkiLigi, porownajTermin, zakresKolejki, terminarzZPrzerwami,
} from '@/lib/turniejEtykiety';
import type { TurniejMecz } from '@/types';

type Widok = 'kolejki' | 'zalegle';

export default function TerminarzLigi({ mecze, druzynyPoId, renderMecz }: {
  /** League matches (no byes). */
  mecze: readonly TurniejMecz[];
  druzynyPoId: ReadonlyMap<string, string>;
  renderMecz: (m: TurniejMecz) => ReactNode;
}) {
  const kolejki = kolejkiLigi(mecze);
  const [wybrana, setWybrana] = useState<number | null>(null);
  const [widok, setWidok] = useState<Widok>('kolejki');
  const kolejka = wybrana ?? biezacaKolejka(mecze) ?? kolejki[0];
  const zalegle = mecze
    .filter((m) => czyZalegly(m) || czyBezTerminu(m))
    .sort((a, b) => (a.kolejka ?? 0) - (b.kolejka ?? 0) || porownajTermin(a, b));

  if (kolejki.length === 0 || kolejka === undefined) return null;

  const i = kolejki.indexOf(kolejka);
  const wKolejce = mecze.filter((m) => m.kolejka === kolejka).sort(porownajTermin);
  const zTerminem = wKolejce.filter((m) => m.zaplanowanyAt);
  const bezTerminu = wKolejce.filter((m) => !m.zaplanowanyAt);
  const zakres = zakresKolejki(wKolejce);

  // Who sits this round out: every league team minus those playing in it.
  // With an odd number of teams one team pauses each round, and fans ask.
  const wLidze = new Set(mecze.flatMap((m) => [m.druzynaAId, m.druzynaBId]).filter(Boolean) as string[]);
  const grajacy = new Set(wKolejce.flatMap((m) => [m.druzynaAId, m.druzynaBId]).filter(Boolean) as string[]);
  const pauzuja = Array.from(wLidze).filter((d) => !grajacy.has(d)).map((d) => druzynyPoId.get(d)).filter(Boolean);

  const przycisk = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white ring-1 ring-slate-200 text-slate-600 disabled:opacity-30 dark:bg-slate-800 dark:ring-slate-700 dark:text-slate-300';

  return (
    <div className="space-y-3">
      {zalegle.length > 0 && (
        <div className="flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          {(['kolejki', 'zalegle'] as Widok[]).map((w) => (
            <button
              key={w}
              onClick={() => setWidok(w)}
              className={[
                'flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                widok === w ? 'bg-white dark:bg-slate-700 text-ink shadow-sm' : 'text-slate-500',
              ].join(' ')}
            >
              {w === 'kolejki' ? 'Kolejki' : `Zaległe (${zalegle.length})`}
            </button>
          ))}
        </div>
      )}

      {widok === 'zalegle' && zalegle.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Mecze bez wyniku, których termin minął, i mecze bez terminu.
          </p>
          {zalegle.map((m, j) => (
            <div key={m.id} className="space-y-2">
              {(j === 0 || zalegle[j - 1].kolejka !== m.kolejka) && (
                <h3 className="pt-2 text-sm font-semibold text-slate-600 first:pt-0 dark:text-slate-300">Kolejka {m.kolejka}</h3>
              )}
              {renderMecz(m)}
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Poprzednia kolejka"
              disabled={i <= 0}
              onClick={() => setWybrana(kolejki[i - 1])}
              className={przycisk}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <label className="min-w-0 flex-1 text-center">
              <span className="sr-only">Kolejka</span>
              <select
                value={kolejka}
                onChange={(e) => setWybrana(Number(e.target.value))}
                className="w-full appearance-none rounded-xl bg-white px-3 py-2.5 text-center font-display text-base font-bold text-ink ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
              >
                {kolejki.map((k) => (
                  <option key={k} value={k}>Kolejka {k} z {kolejki[kolejki.length - 1]}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-label="Następna kolejka"
              disabled={i >= kolejki.length - 1}
              onClick={() => setWybrana(kolejki[i + 1])}
              className={przycisk}
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          {(zakres || pauzuja.length > 0) && (
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              {zakres}
              {zakres && pauzuja.length > 0 && ' · '}
              {pauzuja.length > 0 && `Pauzuje: ${pauzuja.join(', ')}`}
            </p>
          )}

          <div className="space-y-2">
            {/* Days inside the round, without repeating "Kolejka N". */}
            {terminarzZPrzerwami(zTerminem, [], { czasMeczuMin: 0, przerwaMin: 0, zPrzerwamiWyliczonymi: false }).map((w) =>
              w.typ === 'dzien' ? <WierszDnia key={`d-${w.data}`} data={w.data} />
                : w.typ === 'mecz' ? <div key={w.mecz.id}>{renderMecz(w.mecz)}</div>
                  : null)}
            {bezTerminu.length > 0 && (
              <>
                <h3 className="flex items-center gap-2 pt-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
                  <CalendarClock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                  Termin do ustalenia
                </h3>
                {bezTerminu.map((m) => <div key={m.id}>{renderMecz(m)}</div>)}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
