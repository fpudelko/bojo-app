import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { LANDING_FAQ } from './content';
import NaglowekSekcji, { KARTA, KONTENER, LINK_SEKCJI, SEKCJA } from './NaglowekSekcji';

/** Native <details> — zero JS, and the same array that feeds faqJsonLd, so
 *  the visible text and the schema can never drift apart. */
export default function LandingFaq() {
  return (
    <section className={SEKCJA}>
      <div className={KONTENER}>
        <NaglowekSekcji nadtytul="Pytania" tytul="Zanim zaczniesz" />

        <div className={`${KARTA} mt-8 max-w-3xl px-5 md:px-6`}>
          {LANDING_FAQ.map((item) => (
            <details key={item.q} className="group border-b border-white/10 py-4 last:border-b-0">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold text-white [&::-webkit-details-marker]:hidden">
                {item.q}
                <ChevronDown
                  className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <p className="mt-2.5 text-[15px] leading-relaxed text-slate-200">{item.a}</p>
            </details>
          ))}
        </div>

        <p className="mt-8">
          <Link href="/faq" className={LINK_SEKCJI}>
            Wszystkie pytania i odpowiedzi <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </p>
      </div>
    </section>
  );
}
