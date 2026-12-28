'use client';

// ZWIJANY WIERSZ USTAWIEŃ (2026-12-23): nazwa po lewej, bieżąca wartość pod
// nią, szczegóły po dotknięciu. Ekran Ustawień turnieju miał ponad sześć
// wysokości telefonu, a żeby sprawdzić godzinę startu, trzeba było przewinąć
// obok ludzi, telewizora i areny.
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export default function WierszUstawien({ id, tytul, wartosc, zmieniony = false, otwarty, onPrzelacz, children }: {
  id: string;
  tytul: string;
  /** Co jest ustawione teraz („21 lut, 10:00 · Hala Rataje”). */
  wartosc: ReactNode;
  /** Zmiana jeszcze niezapisana. */
  zmieniony?: boolean;
  otwarty: boolean;
  onPrzelacz: () => void;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-40 rounded-2xl border border-slate-100 bg-white dark:border-slate-700 dark:bg-slate-800" data-wiersz-ustawien={id}>
      <h3>
        <button type="button" onClick={onPrzelacz} aria-expanded={otwarty} aria-controls={`${id}-tresc`} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">{tytul}</span>
            {/* One line on purpose: the row says what is set, not what it means. */}
            <span className="flex gap-1 font-sans text-sm font-normal text-slate-500 dark:text-slate-400">
              <span className="min-w-0 truncate">{wartosc}</span>{zmieniony && <span className="shrink-0 font-medium text-ink">(niezapisane)</span>}
            </span>
          </span>
          <ChevronDown className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${otwarty ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </h3>
      {otwarty && <div id={`${id}-tresc`} className="space-y-3 border-t border-slate-100 p-4 dark:border-slate-700">{children}</div>}
    </section>
  );
}
