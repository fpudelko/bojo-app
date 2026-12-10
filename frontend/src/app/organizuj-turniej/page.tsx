import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import SiteFooter from '@/components/layout/SiteFooter';
import TurniejTelefon from '@/components/turnieje/animacja/TurniejTelefon';
import { ORGANIZUJ_TURNIEJ as T } from '@/content/organizujTurniej';

export const metadata: Metadata = {
  title: T.tytulStrony,
  description: T.opisStrony,
  alternates: { canonical: T.sciezka },
};

/**
 * `/organizuj-turniej`: strona do wysyłania organizatorom turniejów
 * (2026-12-05). Animacja turnieju z trzech perspektyw, cztery rzeczy, które
 * Bojo robi za organizatora, i przycisk do kreatora (kreator sam odsyła
 * niezalogowanego do logowania i z powrotem).
 *
 * Kolejność na telefonie: nagłówek z przyciskami, animacja, kafelki. Od
 * 768 px animacja jest osobną kolumną po prawej, obok obu bloków tekstu.
 */
export default function OrganizujTurniejPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:grid md:grid-cols-[1fr_340px] md:grid-rows-[auto_1fr] md:gap-x-12 md:py-12">
        <section className="md:col-start-1">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-accent-500">{T.nadtytul}</p>
          <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-ink md:text-5xl">{T.h1}</h1>
          <p className="mt-3 max-w-xl text-base text-slate-200 md:text-lg">{T.lead}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              href={T.cta.href}
              className="inline-flex min-h-[48px] items-center rounded-xl bg-accent-500 px-5 text-base font-bold text-[#1a1205] hover:brightness-105"
            >
              {T.cta.label}
            </Link>
            <Link
              href={T.ctaDrugi.href}
              className="inline-flex min-h-[48px] items-center rounded-xl border border-slate-600 px-5 text-base font-semibold text-ink hover:bg-slate-800"
            >
              {T.ctaDrugi.label}
            </Link>
          </div>
        </section>

        <div
          className="mt-10 md:col-start-2 md:row-span-2 md:row-start-1 md:mt-0 md:self-start"
          style={{ ['--ha-h' as string]: '560px' }}
        >
          <TurniejTelefon className="mx-auto w-full" />
        </div>

        <section className="mt-10 md:col-start-1" aria-labelledby="co-robi-bojo">
          <h2 id="co-robi-bojo" className="font-display text-xl font-bold text-ink">{T.coRobiNaglowek}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {T.coRobi.map((p) => (
              <li key={p.tytul} className="rounded-[20px] border border-slate-700 bg-slate-800 p-4">
                <p className="font-semibold text-ink">{p.tytul}</p>
                <p className="mt-1 text-sm text-slate-200">{p.tresc}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
