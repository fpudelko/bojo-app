'use client';

// Empty schedule / table for a fan (second review 2026-12-10). The "Kibicuję"
// tile led to one sentence, "Terminarz jeszcze nie jest gotowy.", under the
// captain's sign-up card: the fan learned nothing and had no reason to come
// back. Now the empty tab says when the tournament starts, offers the
// calendar and the link, and lists who has signed up so far.
import Link from 'next/link';
import { CalendarPlus, Share2 } from 'lucide-react';
import { pobierzIcs } from '@/lib/kalendarz';
import { turniejDoKalendarza } from '@/lib/turniejKalendarz';
import { linkDoTurnieju } from '@/lib/turniejShare';
import { etykietaTerminu, zajmujeMiejsce } from '@/lib/turniejEtykiety';
import type { Turniej, TurniejDruzyna } from '@/types';

export default function TerminarzWkrotce({ turniej, adres, druzyny, tryb, onWyslijLink, hrefDruzyny }: {
  turniej: Turniej;
  adres: string;
  druzyny: TurniejDruzyna[];
  tryb: 'mecze' | 'tabela';
  onWyslijLink: () => void;
  hrefDruzyny: (id: string) => string;
}) {
  const zgloszone = druzyny.filter((d) => zajmujeMiejsce(d.status));
  return (
    <div className="space-y-4 py-2" data-terminarz-wkrotce>
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
        <p className="font-semibold text-ink">
          {tryb === 'mecze' ? 'Terminarz pojawi się po zamknięciu zapisów.' : 'Tabela pojawi się po pierwszym wyniku.'}
        </p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Start: {etykietaTerminu(turniej.dataStartu, turniej.godzinaStartu)}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              pobierzIcs(turniejDoKalendarza(turniej, [], [], linkDoTurnieju(adres, window.location.origin)));
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 text-sm font-semibold text-ink"
          >
            <CalendarPlus className="h-4 w-4" /> Dodaj do kalendarza
          </button>
          <button
            type="button"
            onClick={onWyslijLink}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 text-sm font-semibold text-ink"
          >
            <Share2 className="h-4 w-4" /> Wyślij link
          </button>
        </div>
      </div>
      {zgloszone.length > 0 && (
        <div>
          <h2 className="mb-2 font-display text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Zgłoszone drużyny ({zgloszone.length})
          </h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
            {zgloszone.map((d) => (
              <li key={d.id}>
                <Link prefetch={false} href={hrefDruzyny(d.id)} className="block px-4 py-3 text-sm font-medium text-ink">
                  {d.nazwa}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
