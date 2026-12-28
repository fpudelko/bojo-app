'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import type { Rozgrywki } from '@/lib/rozgrywki';
import { POLE } from '@/components/rezerwacje/styl';

/** Applies a pure change; an exception from the rules becomes a message. */
export type Zmien = (f: (r: Rozgrywki) => Rozgrywki) => boolean;
export interface PropsZakladki { r: Rozgrywki; zmien: Zmien; teraz: { data: string; godzina: string } }

export const PRZYCISK = 'inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-50';
export const GLOWNY = `${PRZYCISK} bg-accent-500 text-[#1a1205] hover:bg-accent-400`;
export const DRUGI = `${PRZYCISK} border border-[#2a5f43] text-white hover:bg-white/[0.05]`;
export const CICHY = 'inline-flex min-h-[44px] items-center text-sm font-semibold text-[#9dbfab] hover:text-white';
export const LISTA = 'divide-y divide-[#1d4a32] border-y border-[#1d4a32]';
export const TEKST = 'text-sm text-[#9dbfab]';

/** Keeps typing local and reports on leaving the field: one save per edit. */
export function PoleTekstu({ value, onZmiana, className, etykieta, wiele, ...reszta }: {
  value: string; onZmiana: (v: string) => void; etykieta: string; wiele?: boolean;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onBlur'>) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const koniec = () => { if (v !== value) onZmiana(v); };
  if (wiele) return <textarea aria-label={etykieta} placeholder={reszta.placeholder} rows={8} value={v} onChange={(e) => setV(e.target.value)} onBlur={koniec} className={clsx(POLE, 'h-auto py-2.5', className)} />;
  return <input aria-label={etykieta} {...reszta} value={v} onChange={(e) => setV(e.target.value)} onBlur={koniec}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} className={clsx(POLE, className)} />;
}
export function PoleLiczby({ value, onZmiana, ...reszta }: { value: number; onZmiana: (n: number) => void; etykieta: string; className?: string }) {
  return <PoleTekstu {...reszta} inputMode="numeric" value={String(value)} onZmiana={(v) => { const n = Number(v.replace(',', '.')); onZmiana(Number.isFinite(n) && n >= 0 ? Math.round(n) : value); }} />;
}
export function Naglowek({ children, obok }: { children: React.ReactNode; obok?: React.ReactNode }) {
  return <div className="mb-3 mt-10 flex flex-wrap items-baseline justify-between gap-2 first:mt-0"><h2 className="text-xl font-bold text-white">{children}</h2>{obok && <span className={TEKST}>{obok}</span>}</div>;
}
