import type { ReactNode } from 'react';

/**
 * One heading for every landing section below the hero (2026-12-05): small
 * overline, big display title, left-aligned, the same as "Jak to działa".
 * Until then half the page used the direction-A heading and the other half
 * the old centred 24/30 px one, so the page read as two sites glued together.
 */
export default function NaglowekSekcji({
  nadtytul, tytul, prawo,
}: { nadtytul: string; tytul: ReactNode; prawo?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-slate-400">{nadtytul}</p>
        <h2 className="mt-2 max-w-3xl font-display text-[40px] font-extrabold leading-none tracking-[-0.02em] text-white md:text-[56px]">
          {tytul}
        </h2>
      </div>
      {prawo}
    </div>
  );
}

/** Section frame: the page background (one for the whole landing), the same
 *  width and rhythm as the hero. */
export const SEKCJA = 'bg-slate-950 py-16 text-white md:py-24';
export const KONTENER = 'mx-auto max-w-6xl px-5 md:px-12';
/** The one card surface of the landing: the same as the hero scoreboard. */
export const KARTA = 'rounded-[20px] border border-slate-700 bg-slate-800';
/** Secondary link under a section. */
export const LINK_SEKCJI = 'inline-flex items-center gap-1.5 text-sm font-semibold text-accent-500 hover:text-accent-400';
