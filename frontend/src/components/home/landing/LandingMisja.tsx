import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { LANDING_MISJA } from './content';
import NaglowekSekcji, { KARTA, KONTENER, LINK_SEKCJI, SEKCJA } from './NaglowekSekcji';

/**
 * Misja Bojo na landingu — po „Jak to działa", przed dowodem (otwarte gry).
 * Kolejność jest celowa: człowiek najpierw rozumie CO to robi (trzy kroki),
 * potem pyta KTO i PO CO, a dopiero potem chce zobaczyć DOWÓD.
 *
 * Serwerowa, zero JS — jak reszta sekcji landingu. Blok „Gdzie jesteśmy
 * dziś" ma świadomie inny wygląd (karta na tle strony)
 * — to jest zastrzeżenie, nie kolejna zaleta, i ma się różnić wizualnie.
 */
export default function LandingMisja() {
  return (
    <section className={SEKCJA}>
      <div className={KONTENER}>
        <NaglowekSekcji nadtytul={LANDING_MISJA.nadtytul} tytul={LANDING_MISJA.tytul} />

        <div className="mt-8 grid gap-8 md:grid-cols-2 md:gap-12">
          <div className="space-y-4 text-[17px] leading-relaxed text-slate-200">
            {LANDING_MISJA.akapity.map((a, i) => <p key={i}>{a}</p>)}
          </div>

          <div className={`${KARTA} self-start p-5 md:p-6`}>
            <p className="font-display text-base font-bold text-white">
              {LANDING_MISJA.uczciwie.tytul}
            </p>
            <ul className="mt-3 space-y-2.5">
              {LANDING_MISJA.uczciwie.punkty.map((p) => (
                <li key={p} className="flex gap-2.5 text-[15px] leading-relaxed text-slate-200">
                  <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent-500" aria-hidden="true" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-8">
          <Link href={LANDING_MISJA.cta.href} className={LINK_SEKCJI}>
            {LANDING_MISJA.cta.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </p>
      </div>
    </section>
  );
}
