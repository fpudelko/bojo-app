'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePrzedMalowaniem } from '@/lib/pamiecEkranu';

/**
 * Date row of the header card, always ONE line (owner, 2026-12-21). Measured
 * after render, so it follows the real width (font, phone, rotation) instead of
 * a guessed character count. While the line overflows it gives up, in order:
 * the long weekday („Śr., 23 grudnia": a full month reads better than „gru"),
 * the long month („Śr., 23 gru"), the end time and finally the countdown pill
 * (a cut „za …" pill reads as a glitch). Only then an ellipsis.
 */
export default function TerminJednaLinia({ daty, start, koniec, zaCzas }: { daty: string; start: string; koniec: string; zaCzas: string | null }) {
  // `daty`: the date forms joined with „|" so the prop compares by value.
  const warianty = useMemo(() => {
    const w = daty.split('|').map((data) => ({ data, godzina: koniec ? `${start}–${koniec}` : start, zaCzas }));
    const ost = w[w.length - 1];
    if (koniec) w.push({ ...ost, godzina: start });
    if (zaCzas) w.push({ ...w[w.length - 1], zaCzas: null });
    return w;
  }, [daty, start, koniec, zaCzas]);
  const ref = useRef<HTMLSpanElement>(null);
  const [poziom, setPoziom] = useState(0);
  // `setPoziom(0)` alone is not a re-measure. At level 0 it is a no-op, and on
  // mount it lands in the same batch as the step down below and cancels it, so
  // React bails out and the row stays cut (production, 2026-12-28). The counter
  // forces the render that measures again.
  const [, setPomiar] = useState(0);
  const zmierzOdNowa = useCallback(() => { setPoziom(0); setPomiar((n) => n + 1); }, []);
  useEffect(() => { zmierzOdNowa(); }, [warianty, zmierzOdNowa]);
  // One step down per paint while the line still overflows.
  usePrzedMalowaniem(() => {
    const el = ref.current;
    if (el && el.scrollWidth > el.clientWidth + 1 && poziom < warianty.length - 1) setPoziom(poziom + 1);
  });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let szer = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== szer) { szer = el.clientWidth; zmierzOdNowa(); }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [zmierzOdNowa]);
  const w = warianty[Math.min(poziom, warianty.length - 1)];
  return (
    // `data-termin-meczu`: everything here changes from day to day, scenario
    // screenshots mask it.
    <span ref={ref} className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap py-2 text-sm" data-termin-meczu>
      <span className="font-semibold text-white">{w.data}</span>
      {w.godzina && <span className="text-slate-400"> · {w.godzina}</span>}
      {w.zaCzas && (
        <span className="ml-1.5 rounded-full bg-primary-950 px-2 py-0.5 text-xs font-bold text-primary-300">{w.zaCzas}</span>
      )}
    </span>
  );
}
