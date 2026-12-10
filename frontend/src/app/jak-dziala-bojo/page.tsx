import type { Metadata } from 'next';
import Link from 'next/link';
import StronaTresci from '@/components/tresc/StronaTresci';
import { ChevronDown } from 'lucide-react';
import MiniFaq from '@/components/tresc/MiniFaq';
import { JAK_DZIALA, JAK_DZIALA_KROKI, JAK_DZIALA_ODPOWIEDZ } from '@/content/jakDziala';
import { FAQ } from '@/content/faq';
import { faqJsonLd, howToJsonLd } from '@/lib/structuredData';

export const metadata: Metadata = {
  title: 'Jak działa Bojo',
  description:
    'Od kreatora meczu po rozliczenie po meczu: co dokładnie robi organizator, co widzi ' +
    'zaproszony gracz i czy dołączenie do meczu wymaga konta.',
  alternates: { canonical: '/jak-dziala-bojo' },
};

const KROKI_ZAKLADANIA = JAK_DZIALA.find((s) => s.id === 'zakladasz-mecz')!.akapity;

const HOW_TO_JSON_LD = howToJsonLd('Jak zorganizować mecz w Bojo', [
  { name: 'Sport i miejsce', text: KROKI_ZAKLADANIA[0] },
  { name: 'Termin i liczba miejsc', text: KROKI_ZAKLADANIA[1] },
  { name: 'Opcje i publikacja', text: KROKI_ZAKLADANIA[2] },
]);

const PYTANIA_TUTAJ = [
  'Ile zajmuje zorganizowanie meczu?',
  'Czym różni się mecz publiczny od prywatnego?',
  'Co się dzieje, gdy zbierze się komplet?',
  'Jak Bojo dzieli koszt na graczy?',
  'Czy Bojo wysyła SMS-y albo maile o meczu?',
];
const FAQ_TUTAJ = FAQ.filter((p) => PYTANIA_TUTAJ.includes(p.q));

export default function JakDzialaBojoPage() {
  return (
    <StronaTresci
      nadtytul="Jak działa Bojo"
      h1="Jak działa Bojo"
      lead="Trzy kroki od pomysłu na mecz do pełnego składu. Szczegóły niżej, w pytaniach."
      tytulDlaOkruszkow="Jak działa Bojo"
    >
      {/* THREE STEPS WITH SCREENSHOTS FIRST (audit 2026-12-10, 8.1): the page
          used to be eight sections of text with no picture. The sections
          stay, folded as questions, so nothing that answered someone before
          is gone (and search still reads them: <details> is in the HTML). */}
      <ol className="grid gap-5 sm:grid-cols-3" data-kroki-jak-dziala>
        {JAK_DZIALA_KROKI.map((k, i) => (
          <li key={k.tytul} className="flex flex-col gap-3">
            {/* Number and title ABOVE the picture (second review 2026-12-10):
                below it, the first picture looked like it had no caption. */}
            <div className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-500 font-display text-sm font-extrabold text-[#1a1205]">{i + 1}</span>
              <div>
                <h2 className="font-display text-lg font-bold text-ink">{k.tytul}</h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{k.opis}</p>
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={k.obraz}
              alt={k.alt}
              width={390}
              height={560}
              loading={i === 0 ? 'eager' : 'lazy'}
              className="aspect-[390/560] w-full rounded-[20px] border border-slate-700 object-cover object-top"
            />
          </li>
        ))}
      </ol>

      <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-900">
        {JAK_DZIALA_ODPOWIEDZ}
      </p>

      <section id="szczegoly" className="scroll-mt-20">
        <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">Szczegóły</h2>
        <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white px-5 dark:border-slate-700/80 dark:bg-slate-800 sm:px-6">
          {JAK_DZIALA.map((sekcja) => (
            <details key={sekcja.id} id={sekcja.id} className="group scroll-mt-20 border-b border-slate-200 py-4 last:border-b-0 dark:border-slate-700">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
                <h3 className="font-semibold text-ink">{sekcja.tytul}</h3>
                <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="mt-2.5 space-y-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {sekcja.id === 'co-widza-gracze' ? (
                  <ol className="list-decimal space-y-2 pl-5">
                    {sekcja.akapity.map((a, j) => <li key={j}>{a}</li>)}
                  </ol>
                ) : (
                  sekcja.akapity.map((a, j) => <p key={j}>{a}</p>)
                )}
                {sekcja.id === 'pieniadze' && (
                  <p>
                    <Link href="/kalkulator-kosztow-boiska" className="text-primary-600 hover:underline">
                      Policz to na własnych liczbach w kalkulatorze kosztów →
                    </Link>
                  </p>
                )}
              </div>
            </details>
          ))}
        </div>
      </section>

      <section id="pytania-organizatora" className="scroll-mt-20">
        <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
          Pytania organizatorów
        </h2>
        <div className="mt-3">
          <MiniFaq pytania={FAQ_TUTAJ} />
        </div>
      </section>

      <section className="rounded-2xl border border-primary-200 bg-primary-50 p-5 dark:border-primary-800 dark:bg-primary-950">
        <p className="font-display text-lg font-bold text-ink">Gotowy spróbować?</p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Kreator zajmuje dwie minuty: sport, boisko z mapy, termin, liczba miejsc.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/wydarzenia/nowe"
            className="inline-flex h-11 items-center justify-center rounded-xl bg-primary-700 px-5 text-sm font-bold text-white transition hover:bg-primary-800 active:scale-95"
          >
            Zorganizuj mecz
          </Link>
          <Link
            href="/dlaczego-bojo"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 transition hover:bg-white dark:border-slate-600 dark:text-slate-300"
          >
            Dlaczego Bojo zamiast Messengera
          </Link>
          <Link
            href="/faq"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 transition hover:bg-white dark:border-slate-600 dark:text-slate-300"
          >
            Wszystkie pytania
          </Link>
          <Link
            href="/mapa?gry=0"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 transition hover:bg-white dark:border-slate-600 dark:text-slate-300"
          >
            Mapa boisk
          </Link>
        </div>
      </section>

      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(HOW_TO_JSON_LD) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(FAQ_TUTAJ)) }}
      />
    </StronaTresci>
  );
}
