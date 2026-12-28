'use client';

import { useState } from 'react';
import { Clock } from 'lucide-react';

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue' | 'placeholder'> & {
  value?: string;
  defaultValue?: string;
  /** Text of the empty field. */
  pusto?: string;
  /** Classes of the visible box (same as the other inputs of the form). */
  className?: string;
};

/**
 * Time field that looks like a field before a time is picked and always reads
 * "17:32", like `PoleDaty` does for dates.
 *
 * An empty native `<input type="time">` has no content in iOS Safari, so it
 * collapses to a thin empty strip, lower than the filled field next to it
 * (reported 2026-12-28), and an English-language phone writes "05:32 PM".
 * Here the box prints the text and the native input lies over it, invisible.
 * With a mouse it appears on focus, so typing the time stays visible.
 */
export default function PoleGodziny({ value, defaultValue, pusto = 'Wybierz', className = '', onChange, ...reszta }: Props) {
  // Uncontrolled use (`defaultValue`) still needs to know if it is empty.
  const [wlasna, setWlasna] = useState(defaultValue ?? '');
  const biezaca = (value ?? wlasna).slice(0, 5);

  return (
    <div className={`group relative flex min-w-0 items-center focus-within:ring-2 focus-within:ring-primary-500 ${className}`} data-pole-godziny>
      <span
        aria-hidden="true"
        className={`flex min-w-0 items-center gap-2 [@media(pointer:fine)]:group-focus-within:invisible ${biezaca ? 'tabular-nums' : 'text-slate-500 dark:text-slate-400'}`}
      >
        <Clock className="h-4 w-4 shrink-0 text-slate-400" />
        <span className="truncate">{biezaca || pusto}</span>
      </span>
      <input
        type="time"
        {...(value !== undefined ? { value } : { defaultValue })}
        onChange={(e) => { if (value === undefined) setWlasna(e.target.value); onChange?.(e); }}
        {...reszta}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none border-0 bg-transparent text-left text-inherit opacity-0 [padding:inherit] focus:outline-none [@media(pointer:fine)]:focus:opacity-100"
      />
    </div>
  );
}
