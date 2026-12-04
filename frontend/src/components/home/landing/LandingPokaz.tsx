import { LANDING_POKAZ } from './content';
import HeroChip from './hero/HeroChip';
import HeroTelefon from './hero/HeroTelefon';
import HeroKolo from './hero/HeroKolo';

/**
 * The phone animation (formerly the first screen, owner decision 2026-12-03:
 * it always plays, `prefers-reduced-motion` deliberately ignored). Since the
 * direction-A hero (2026-12-04) it lives here, under "Koniec liczenia w
 * wątku.". `.ha-kolumna` keeps its CSS sizing: from 768 px the phone column
 * stretches to the text column, with the 593 px floor in hero.css.
 */
export default function LandingPokaz() {
  return (
    <section className="hero-surface-deep relative overflow-hidden py-16 text-white md:py-24">
      <div className="relative mx-auto w-full max-w-6xl px-5 md:flex md:items-stretch md:gap-8 md:px-12">
        {/* min-h: `.ha-kolumna` takes its height from this column (container
            query), so a short text column would clip the phone. */}
        <div className="md:flex md:min-h-[720px] md:w-7/12 md:flex-col md:justify-center">
          <div><HeroChip /></div>
          <h2 className="mt-4 font-display text-[40px] font-extrabold leading-none tracking-[-0.02em] md:text-[56px]">{LANDING_POKAZ.h2}</h2>
          <p className="mt-4 max-w-md text-[17px] leading-relaxed text-slate-200">{LANDING_POKAZ.lead}</p>
        </div>
        <div className="ha-kolumna relative mt-8 md:mt-0 md:w-5/12">
          <HeroKolo />
          <HeroTelefon className="mx-auto w-full" />
        </div>
      </div>
    </section>
  );
}
