import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { LANDING_STEPS } from './content';

export default function LandingHowItWorks() {
  return (
    // Direction A (2026-12-04): big amber step numbers over a rule, three
    // columns from md, as on the mockup.
    <section className="bg-slate-950 py-16 text-white md:py-24">
      <div className="mx-auto max-w-6xl px-5 md:px-12">
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-slate-400">Jak to działa</p>
        <h2 className="mt-2 font-display text-[40px] font-extrabold leading-none tracking-[-0.02em] md:text-[56px]">
          Trzy kroki do składu
        </h2>

        {/* Krok z `href` (dziś tylko pierwszy) staje się odnośnikiem — sekcja
            prowadzi do akcji własnym pierwszym punktem, zamiast powtarzać pod
            listą ten sam przycisk, który stoi już w hero. */}
        <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
          {LANDING_STEPS.map((step, i) => {
            const href = 'href' in step ? step.href : undefined;
            const inner = (
              <>
                <span className="font-display text-[72px] font-extrabold leading-[0.8] text-accent-500" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="flex items-center gap-1.5 text-xl font-bold">
                  {step.title}
                  {href && <ArrowRight className="h-5 w-5 shrink-0 text-accent-500" aria-hidden="true" />}
                </span>
                <span className="leading-relaxed text-slate-200">{step.body}</span>
              </>
            );
            const base = 'flex flex-col gap-3 border-t-2 border-slate-700 pt-5';
            return (
              <li key={step.title}>
                {href ? (
                  <Link href={href} className={`${base} transition-colors hover:border-accent-500`}>{inner}</Link>
                ) : (
                  <div className={base}>{inner}</div>
                )}
              </li>
            );
          })}
        </ol>

        {/* Osobny link pod listą, nie przycisk — sekcja świadomie ma jedno
            wejście do akcji (pierwszy krok, patrz komentarz wyżej); to jest
            wyjście w głąb, do strony z pełnym opisem mechaniki, nie druga
            ścieżka do kreatora. */}
        <p className="mt-10 text-sm">
          <Link href="/jak-dziala-bojo" className="font-semibold text-accent-500 hover:text-accent-400">
            Zobacz krok po kroku, co się dzieje po publikacji →
          </Link>
        </p>
      </div>
    </section>
  );
}
