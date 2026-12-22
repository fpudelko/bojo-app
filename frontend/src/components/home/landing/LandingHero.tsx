import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { LANDING_CTA, LANDING_HERO } from './content';
import TablicaHero from './TablicaHero';
import { meczNaTablice, pobierzOtwarteMecze } from './otwarteMecze';
import LinieBoiska from './LinieBoiska';
import KafleBojo, { NajblizszyTurniej } from './KafleBojo';
import { pobierzLiczbyBojo } from './liczbyBojo';

/**
 * First screen, direction A (owner decision 2026-12-04, "1:1 like the
 * mockups"): headline about the result, one amber action, a sample match
 * scoreboard. The phone animation moved one section down (`LandingPokaz`).
 */
export default async function LandingHero() {
  const [mecz, liczby] = await Promise.all([pobierzOtwarteMecze().then(meczNaTablice), pobierzLiczbyBojo()]);
  return (
    // pt-24 on the phone: the fixed header plus the live-tournament banner
    // (`BanerTurniejuNaZywo`) must not cover the headline.
    <section className="relative overflow-hidden bg-slate-950 pt-24 text-white md:pt-16">
      <LinieBoiska szeroko />
      <div className="relative mx-auto grid max-w-6xl grid-cols-1 gap-10 px-5 pb-14 pt-6 lg:grid-cols-[minmax(0,1fr)_480px] lg:items-center lg:gap-16 md:px-12 md:pb-24 md:pt-16">
        <div className="flex flex-col gap-5 md:max-w-[600px] md:gap-7 lg:max-w-none">
          <h1 className="font-display text-[clamp(34px,11.2vw,44px)] font-extrabold leading-[0.98] tracking-[-0.03em] sm:text-[56px] lg:text-[52px] xl:text-[60px]">
            {/* The space between lines keeps the accessible name readable
                („Zorganizuj mecz w dwie…”, not „meczw dwie”). */}
            {LANDING_HERO.h1.map((wers, i) => <span key={i} className="block">{i > 0 && ' '}{wers}</span>)}
          </h1>
          <p className="max-w-md text-[17px] leading-relaxed text-slate-200 md:text-[19px]">{LANDING_HERO.lead}</p>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-6">
            <Link
              href={LANDING_CTA.primary.href}
              className="flex min-h-[56px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] bg-accent-500 px-6 text-[17px] font-bold text-[#1a1205] transition-colors hover:bg-accent-400 active:scale-[0.98]"
            >
              {LANDING_CTA.primary.label} <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
            </Link>
            <p className="text-center text-[15px] text-slate-300 md:text-left">
              {LANDING_CTA.gracz.pytanie}{' '}
              {/* No wrap inside the link (Lovable 21.12, desktop): at 1280 px
                  "Znajdź mecz" broke into two lines next to the button. */}
              <Link href={LANDING_CTA.gracz.href} className="whitespace-nowrap font-semibold text-white underline underline-offset-2 hover:text-accent-400">
                {LANDING_CTA.gracz.label}
              </Link>
            </p>
          </div>
          <KafleBojo liczby={liczby} tablica={<TablicaHero mecz={mecz} />} />
          {/* Dot before each item, not between: when the row wraps on a phone,
              a separator would otherwise start the second line. */}
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-400">
            {LANDING_HERO.trust.map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent-500" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
        {/* Two columns only from lg (owner, 2026-12-21): at 768 px the 480 px
            scoreboard left the headline about 130 px, one word per line and
            the card over the text. A tablet gets the phone's single column. */}
        <div className="hidden lg:flex lg:flex-col lg:gap-3">
          <TablicaHero mecz={mecz} />
          {liczby.wolneTurnieje[0] && <NajblizszyTurniej turniej={liczby.wolneTurnieje[0]} />}
        </div>
      </div>
      {/* Sentinel for StickyCta's IntersectionObserver — appears once this
          leaves the viewport. Plain element so it stays in the RSC tree. */}
      <div id="hero-cta-sentinel" aria-hidden="true" />
    </section>
  );
}
