'use client';

import { useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatujDatePolsko } from '@/lib/eventDates';

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue'> & {
  value?: string;
  defaultValue?: string;
  /** Classes of the visible box (same as the other inputs of the form). */
  className?: string;
};

/**
 * Date field that always READS in Polish ("niedz., 6 grudnia 2026"), whatever
 * language the phone or browser is set to.
 *
 * The native `<input type="date">` formats its value by the browser's locale,
 * so an English-language phone showed "12/06/2026" in a Polish app (reported
 * in the 2026-12-05 review: "data po polsku zamiast 12/06/2026"). The native
 * input stays (it gives the system picker, keyboard and form behaviour for
 * free) but is transparent and stretched over a box that prints the date
 * itself. A tap anywhere opens the system picker via `showPicker()`.
 */
export default function PoleDaty({ value, defaultValue, className = '', onChange, disabled, ...reszta }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  // Uncontrolled use (`defaultValue`) still needs the current value to print it.
  const [wlasna, setWlasna] = useState(defaultValue ?? '');
  const biezaca = value ?? wlasna;
  const tekst = formatujDatePolsko(biezaca);

  return (
    <div className={`relative flex min-w-0 items-center gap-2 ${className}`} data-pole-daty-polskie>
      <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      <span className={`min-w-0 flex-1 truncate text-left ${tekst ? '' : 'text-slate-400'}`} aria-hidden="true">
        {tekst || 'Wybierz datę'}
      </span>
      <input
        ref={ref}
        type="date"
        {...(value !== undefined ? { value } : { defaultValue })}
        onChange={(e) => { if (value === undefined) setWlasna(e.target.value); onChange?.(e); }}
        onClick={() => { try { ref.current?.showPicker?.(); } catch { /* older browsers open it themselves */ } }}
        disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
        {...reszta}
      />
    </div>
  );
}
