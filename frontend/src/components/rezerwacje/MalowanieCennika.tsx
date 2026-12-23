'use client';

import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { clsx } from 'clsx';
import { DNI, zlKrotko, type SiatkaCennika } from '@/lib/rezerwacjeObiektu';
import { FOKUS, KRESKI, POLE_BEZ_SZER } from './styl';

const OD = 6;
// Light to dark by price rank: the evening peak stands out at a glance.
const ODCIENIE = ['bg-[#1d4a32] text-[#cfe3d7]', 'bg-[#1a7a4b] text-white', 'bg-[#44be80] text-[#04150d]', 'bg-[#b2ebca] text-[#04150d]'];

/** Price list painted onto a week: pick a rate, drag over the hours. Empty
 *  hours are closed. Used by the panel and by the "add a venue" screen. */
export default function MalowanieCennika({ siatka, onZmien }: { siatka: SiatkaCennika; onZmien: (s: SiatkaCennika) => void }) {
  const wSiatce = Array.from(new Set(siatka.flat().filter((c): c is number => c !== null)));
  const [dodane, setDodane] = useState<number[]>([]);
  const stawki = Array.from(new Set([...wSiatce, ...dodane])).sort((a, b) => a - b);
  const [pedzel, setPedzel] = useState<number | null>(stawki[stawki.length - 1] ?? null);
  const [nowa, setNowa] = useState('');
  const biezaca = useRef(siatka);
  biezaca.current = siatka;
  // Rectangle from the pressed cell to the one under the pointer, painted over
  // the grid as it was at press time, so dragging back un-paints.
  const start = useRef<{ d: number; h: number; przed: SiatkaCennika } | null>(null);
  useEffect(() => {
    const puszczone = () => { start.current = null; };
    window.addEventListener('pointerup', puszczone);
    window.addEventListener('pointercancel', puszczone);
    return () => { window.removeEventListener('pointerup', puszczone); window.removeEventListener('pointercancel', puszczone); };
  }, []);

  const maluj = (d: number, h: number) => {
    const s = start.current;
    if (!s) return;
    const [d1, d2, h1, h2] = [Math.min(s.d, d), Math.max(s.d, d), Math.min(s.h, h), Math.max(s.h, h)];
    onZmien(s.przed.map((dzien, i) => dzien.map((c, j) => (i >= d1 && i <= d2 && j >= h1 && j <= h2 ? pedzel : c))));
  };
  const odcien = (c: number) => ODCIENIE[stawki.length <= 1 ? 2 : Math.round((stawki.indexOf(c) / (stawki.length - 1)) * (ODCIENIE.length - 1))];
  const dodajStawke = () => {
    const gr = Math.round(Number(nowa.replace(',', '.')) * 100);
    if (!Number.isFinite(gr) || gr < 0 || nowa.trim() === '' || gr > 1_000_000) return;
    setDodane((x) => [...x, gr]); setPedzel(gr); setNowa('');
  };
  const probka = 'h-11 rounded-xl px-4 text-sm font-bold tabular-nums ring-offset-2 ring-offset-[#061d12]';

  return (
    <div>
      <div role="radiogroup" aria-label="Stawka do malowania" className="mb-5 flex flex-wrap items-center gap-2.5">
        {stawki.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={pedzel === c} onClick={() => setPedzel(c)} className={clsx(probka, FOKUS, odcien(c), pedzel === c && 'ring-2 ring-accent-500')}>{zlKrotko(c)}</button>
        ))}
        <button type="button" role="radio" aria-checked={pedzel === null} onClick={() => setPedzel(null)} style={KRESKI} className={clsx(probka, FOKUS, 'bg-[#0b1f15] text-[#9dbfab]', pedzel === null && 'ring-2 ring-accent-500')}>Zamknięte</button>
        <div className="flex gap-1.5">
          <input aria-label="Nowa stawka w zł za godzinę" className={clsx(POLE_BEZ_SZER, 'w-28')} inputMode="decimal" placeholder="Nowa, zł/h" value={nowa} onChange={(e) => setNowa(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); dodajStawke(); } }} />
          <button type="button" aria-label="Dodaj stawkę" onClick={dodajStawke} className={clsx('flex h-11 w-11 items-center justify-center rounded-xl border border-[#2a5f43] text-white hover:bg-white/[0.06]', FOKUS)}><Plus className="h-5 w-5" /></button>
        </div>
      </div>
      <div className="grid select-none grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] gap-[3px]">
        <span />
        {DNI.map((d) => <span key={d} className="pb-1 text-center text-sm font-semibold text-[#cfe3d7]">{d}</span>)}
        {Array.from({ length: 24 - OD }, (_, i) => OD + i).map((h) => (
          <div key={h} className="contents">
            <span className="self-center text-xs tabular-nums text-[#7fa18e]">{h}:00</span>
            {siatka.map((dzien, d) => {
              const c = dzien[h];
              return (
                <button
                  key={d} type="button" data-komorka={`${d + 1}-${h}`}
                  aria-label={`${DNI[d]} ${h}:00, ${c === null ? 'zamknięte' : zlKrotko(c)}`}
                  style={c === null ? KRESKI : undefined}
                  className={clsx('h-8 truncate rounded-md text-xs font-semibold tabular-nums', FOKUS, c === null ? 'bg-[#0b1f15] text-transparent' : odcien(c))}
                  onPointerDown={(e) => {
                    if (e.pointerType !== 'mouse' || e.button !== 0) return;
                    start.current = { d, h, przed: biezaca.current };
                    maluj(d, h);
                  }}
                  onPointerEnter={() => maluj(d, h)}
                  onClick={(e) => {
                    // Mouse painted on press; this is a tap or the keyboard.
                    if ((e.nativeEvent as PointerEvent).pointerType === 'mouse') return;
                    start.current = { d, h, przed: biezaca.current }; maluj(d, h); start.current = null;
                  }}
                >
                  {c === null ? '' : c / 100}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
