'use client';

import type { ReactNode } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { sportEmoji, sportLabel } from '@/lib/sports';

/**
 * Shared frame of the three creators (match, sparing, tournament). They are
 * separate routes, so switching between them must not move anything above the
 * form: same width, same top row, same title, sport always first.
 */
export const GLOWNA_KREATORA = 'mx-auto w-full max-w-2xl flex-1 px-4 pt-5';
export const TYTUL_KREATORA = 'mb-6 font-display text-[36px] font-extrabold leading-none tracking-[-0.02em] text-white';

/** Sticky top row: steps (only the match has them) and the close button. */
export function PasekKreatora({ zamknij, etykieta, children }: { zamknij: () => void; etykieta: string; children?: ReactNode }) {
  return (
    <div className="sticky top-0 z-[900] bg-canvas md:top-16">
      <div className="mx-auto flex h-11 max-w-2xl items-center gap-2 px-4">
        {children ?? <span className="flex-1" />}
        <button
          type="button"
          onClick={zamknij}
          aria-label={etykieta}
          data-zamknij-kreator
          className="ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

/** One scrollable row of chips plus a compact dropdown, so the rest of the
 *  form stays above the fold on a phone. */
export function WyborSportu({ sporty, sport, onChange }: { sporty: readonly string[]; sport: string; onChange: (s: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      {/* Right edge fades out: a chip cut by a hard edge looked like the end of the
          list, so nobody scrolled to the rest of the sports. */}
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 -mb-1 pr-6 [mask-image:linear-gradient(to_right,#000_calc(100%-32px),transparent)] [-webkit-overflow-scrolling:touch] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sporty.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={sport === s}
            onClick={() => onChange(s)}
            className={[
              'flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[14px] border-2 px-4 text-[15px] font-semibold transition-colors',
              sport === s
                ? 'border-accent-500 bg-slate-800 text-white'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-[#2c6a49]',
            ].join(' ')}
          >
            <span>{sportEmoji(s)}</span>
            <span>{sportLabel(s)}</span>
          </button>
        ))}
      </div>
      {/* Native select disguised as a small button — opens the system
          picker, useful when the wanted sport is scrolled out of view. */}
      <div className="relative shrink-0">
        <div className="flex h-12 w-12 items-center justify-center rounded-[14px] border-2 border-slate-700 bg-slate-800 text-slate-300">
          <ChevronDown className="h-4 w-4" />
        </div>
        <select
          value={sport}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label="Wybierz sport"
        >
          {sporty.map((s) => <option key={s} value={s}>{sportEmoji(s)} {sportLabel(s)}</option>)}
        </select>
      </div>
    </div>
  );
}

/** Sticky bottom bar with the main action, at the same height in every creator. */
export function PasekAkcji({ children }: { children: ReactNode }) {
  return (
    <div
      className="sticky bottom-0 z-30 -mx-4 mt-2 border-t border-slate-700 bg-canvas px-4 pt-3 shadow-[0_-2px_12px_rgba(0,0,0,0.06)]"
      style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
    >
      {children}
    </div>
  );
}

/** The card exactly as the lists draw it. `inert`: it links to a page that does not exist yet. */
export function PodgladKarty({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Tak zobaczą to inni" className="flex flex-col gap-2.5" data-podglad-karty>
      <h2 className="text-[15px] font-semibold text-slate-200">Tak zobaczą to inni</h2>
      <div className="pointer-events-none" {...({ inert: '' } as object)}>{children}</div>
    </section>
  );
}
