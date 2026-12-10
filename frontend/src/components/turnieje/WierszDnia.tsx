// Day header inside a multi-day schedule (weekly league, two-day tournament).
// Replaces the computed "Przerwa 21:55–19:00" that used to span a whole week.
// A league day also names its round ("Kolejka 5"), the unit league fans count in.
import { CalendarDays } from 'lucide-react';
import { etykietaDniaTerminarza } from '@/lib/turniejEtykiety';

export default function WierszDnia({ data, kolejka }: { data: string; kolejka?: number }) {
  return (
    <h3 className="flex items-center gap-2 pt-3 text-sm font-semibold text-slate-600 first:pt-0 dark:text-slate-300">
      <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      {kolejka ? `Kolejka ${kolejka} · ` : ''}{etykietaDniaTerminarza(data)}
    </h3>
  );
}
