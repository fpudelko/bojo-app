import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { LANDING_CTA, LANDING_HERO } from '@/components/home/landing/content';
import HeroTelefon from '@/components/home/landing/hero/HeroTelefon';
import HeroKolo from '@/components/home/landing/hero/HeroKolo';
import TrustRow from '@/components/home/landing/TrustRow';
import { TURNIEJ_WIECEJ } from '@/content/turniejWiecej';

/**
 * Zakładka „Więcej” na stronie turnieju (2026-12-03, decyzja właściciela):
 * gość i gracz, który wszedł z linku do turnieju, dostaje tę samą animację
 * i obietnicę co na stronie głównej, z przyciskami „Zorganizuj mecz”
 * i „przejrzyj otwarte gry”. Zarządzający jej nie widzą (mają „Prowadź”
 * i „Edytuj”).
 *
 * Telefon stoi POZA `.ha-kolumna` ze strony głównej (tamta rozciąga się na
 * wysokość kolumny tekstu, której tu nie ma), więc `--ha-h` ustawiamy sami:
 * bez tej zmiennej `.ha-slot` od 768 px nie ma szerokości.
 */
export default function TurniejWiecej() {
  return (
    <section className="hero-surface-deep relative overflow-hidden rounded-2xl px-5 py-7 text-white sm:px-8">
      <p className="text-sm font-semibold text-white/70">{TURNIEJ_WIECEJ.wstep}</p>
      <h2 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.05] tracking-[-0.01em] sm:text-4xl">
        {LANDING_HERO.h1[0]}<br />{LANDING_HERO.h1[1]}
      </h2>
      <p className="mt-3 max-w-[36ch] text-base leading-relaxed text-white/75">{LANDING_HERO.lead}</p>

      <div className="mt-5 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
        <Link
          href={LANDING_CTA.primary.href}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-accent-500 px-6 text-base font-bold text-[#0A2B1A] shadow-lg shadow-black/20 transition-colors hover:bg-accent-400 active:scale-[0.98] motion-reduce:active:scale-100 sm:w-auto"
        >
          {LANDING_CTA.primary.label} <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Link>
        <Link
          href={LANDING_CTA.secondary.href}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-white/70 underline underline-offset-4 hover:text-white"
        >
          {LANDING_CTA.secondary.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
      <TrustRow className="mt-4" />

      <div className="relative mt-8" style={{ ['--ha-h' as string]: '520px' }}>
        <HeroKolo />
        <HeroTelefon className="relative mx-auto w-full" />
      </div>
    </section>
  );
}
