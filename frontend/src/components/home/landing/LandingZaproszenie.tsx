import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { LANDING_ZAPROSZENIE } from './content';
import LinieBoiska from './LinieBoiska';

/**
 * Zamknięcie landingu, tuż nad stopką. Powtarza MAŁĄ prośbę z rozmowy
 * z organizatorem („weź jedną gierkę na próbę"), nie dużą („przenieś ekipę") —
 * patrz komentarz przy `LANDING_ZAPROSZENIE` w `content.ts`.
 *
 * Since 2026-12-05 a card ON THE PITCH (the same markings as the hero), on
 * the page background, instead of a bright `primary-700` band: the page
 * opens and closes on the pitch, so it reads as one piece, and the closing
 * stands out by its frame and the amber button, not by a fourth green.
 *
 * `pb-24 md:pb-24` keeps the buffer for the floating `StickyCta` (mobile
 * only) INSIDE this section, so nothing of another colour shows between it
 * and the footer.
 */
export default function LandingZaproszenie() {
  return (
    <section className="bg-slate-950 px-5 pb-24 pt-8 text-white md:px-12 md:pt-12">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[28px] border border-slate-700 bg-slate-900">
        <LinieBoiska szeroko />
        <div className="relative mx-auto max-w-2xl px-5 py-16 text-center md:py-24">
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-slate-400">
            {LANDING_ZAPROSZENIE.nadtytul}
          </p>
          <h2 className="mt-3 font-display text-[40px] font-extrabold leading-none tracking-[-0.02em] md:text-[56px]">
            {LANDING_ZAPROSZENIE.tytul}
          </h2>
          <p className="mt-5 text-[17px] leading-relaxed text-slate-200">
            {LANDING_ZAPROSZENIE.body}
          </p>

          <Link
            href={LANDING_ZAPROSZENIE.cta.href}
            className="mt-8 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[14px] bg-accent-500 px-8 text-[17px] font-bold text-[#1a1205] transition-colors hover:bg-accent-400 active:scale-[0.98] motion-reduce:active:scale-100 sm:mx-auto sm:inline-flex sm:w-auto"
          >
            {LANDING_ZAPROSZENIE.cta.label} <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm">
            {LANDING_ZAPROSZENIE.poboczne.map((p) => (
              p.href.startsWith('mailto:') ? (
                <a key={p.label} href={p.href} className="font-medium text-slate-200 underline underline-offset-4 hover:text-white">
                  {p.label}
                </a>
              ) : (
                <Link key={p.label} href={p.href} className="font-medium text-slate-200 underline underline-offset-4 hover:text-white">
                  {p.label}
                </Link>
              )
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
