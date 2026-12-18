'use client';

// INSTRUKCJA DLA DRUŻYN (2026-12-04): kartka A4, ten sam szkielet co plakat
// (`../plakat/PlakatClient.tsx`): rozmiary w `em` od szerokości arkusza,
// podgląd = wydruk, bez ramki aplikacji (`jestSciezkaWidgetu()`), kolory
// drukują się zawsze. Do tego „Pobierz PDF” (`lib/pobierzPdf.ts`), bo
// organizator najczęściej wysyła ją kapitanom na WhatsAppie.
// Treść w `lib/instrukcjaTurnieju.ts`.
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { Download, Printer, ShieldCheck, User, Eye } from 'lucide-react';
import { getTurniej } from '@/lib/turnieje';
import { useAdres } from '@/lib/useAdres';
import { useWstecz } from '@/lib/historia';
import KodQr from '@/components/ui/KodQr';
import { LogoIcon } from '@/components/Logo';
import { kanonicznyOrigin } from '@/lib/powrotPoLogowaniu';
import { terminNaPlakacie, miejsceNaPlakacie, linkDoPodpisu } from '@/lib/plakatTurnieju';
import {
  INSTRUKCJA_KAPITAN, INSTRUKCJA_ZAWODNIK, adresZnajdzDruzyne, trescInstrukcji, type Sekcja,
} from '@/lib/instrukcjaTurnieju';
import { pobierzJakoPdf, nazwaPlikuPdf } from '@/lib/pobierzPdf';
import type { Turniej } from '@/types';

function Kroki({ sekcja, Ikona }: { sekcja: Sekcja; Ikona: typeof User }) {
  return (
    <section>
      <h2 className="flex items-center gap-[0.45em] text-[1.6em] font-black leading-none text-primary-800">
        <span className="inline-flex h-[1.5em] w-[1.5em] items-center justify-center rounded-full bg-primary-700 text-white">
          <Ikona className="h-[0.9em] w-[0.9em]" aria-hidden />
        </span>
        {sekcja.kto}
      </h2>
      <p className="mt-[0.3em] text-[1em] font-semibold text-slate-500">{sekcja.podtytul}</p>
      <ol className="mt-[0.7em] space-y-[0.55em]">
        {sekcja.kroki.map((k, i) => (
          <li key={k.tytul} className="flex gap-[0.7em]">
            <span className="mt-[0.05em] inline-flex h-[1.7em] w-[1.7em] shrink-0 items-center justify-center rounded-full border-[0.12em] border-primary-700 text-[1em] font-black text-primary-800">
              {i + 1}
            </span>
            <div className="min-w-0">
              <p className="text-[1.15em] font-bold leading-tight text-slate-900">{k.tytul}</p>
              <p className="mt-[0.15em] text-[0.95em] leading-snug text-slate-600">{k.opis}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function InstrukcjaClient() {
  const { id } = useParams<{ id: string }>();
  const adres = useAdres('turniej', id) ?? id;
  const wstecz = useWstecz(`/turnieje/${adres}/panel`);
  const [turniej, setTurniej] = useState<Turniej | null | undefined>(undefined);
  const [origin, setOrigin] = useState('https://bojo.pl');
  const arkusz = useRef<HTMLElement>(null);
  const [pdf, setPdf] = useState<'gotowe' | 'robie' | 'blad'>('gotowe');

  useEffect(() => { setOrigin(kanonicznyOrigin(window.location.origin)); }, []);
  useEffect(() => {
    let aktualne = true;
    void getTurniej(id).catch(() => null).then((t) => { if (aktualne) setTurniej(t); });
    return () => { aktualne = false; };
  }, [id]);

  if (turniej === undefined) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-500">Wczytuję instrukcję…</div>;
  }
  if (turniej === null) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 text-center text-slate-600">Nie ma takiego turnieju albo link jest nieaktualny.</div>;
  }

  const link = `${origin}${adresZnajdzDruzyne(adres)}`;
  const tresc = trescInstrukcji(turniej);
  const miejsce = miejsceNaPlakacie(turniej);

  const pobierzPdf = async () => {
    if (!arkusz.current) return;
    setPdf('robie');
    try {
      await pobierzJakoPdf(arkusz.current, 'A4', nazwaPlikuPdf(turniej.nazwa, 'instrukcja'));
      setPdf('gotowe');
    } catch {
      setPdf('blad');
    }
  };

  return (
    <div className="min-h-screen bg-slate-200 px-4 py-4 sm:py-6">
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        .in-ramka { container-type: inline-size; }
        .in-arkusz {
          font-size: 2.1cqw; aspect-ratio: 210 / 297; width: 100%;
          -webkit-print-color-adjust: exact; print-color-adjust: exact;
        }
        @media print {
          html, body { background: #fff !important; height: 100%; overflow: hidden; }
          body * { visibility: hidden; }
          .in-ramka, .in-ramka * { visibility: visible; }
          .in-ramka { position: fixed; inset: 0; width: 100vw; max-width: none; margin: 0; box-shadow: none; }
          .in-arkusz { height: 100vh; aspect-ratio: auto; }
        }
      `}</style>

      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center gap-2 print:hidden">
        <button type="button" onClick={wstecz} className="min-h-[40px] rounded-xl px-3 text-sm font-medium text-slate-700 hover:bg-slate-300">
          ← Wróć
        </button>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={pobierzPdf}
            disabled={pdf === 'robie'}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800 disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden /> {pdf === 'robie' ? 'Przygotowuję…' : 'Pobierz PDF'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-primary-700 bg-white px-4 text-sm font-semibold text-primary-800 hover:bg-primary-50"
          >
            <Printer className="h-4 w-4" aria-hidden /> Drukuj
          </button>
        </div>
        <p className="w-full text-xs text-slate-600">
          {pdf === 'blad'
            ? 'Nie udało się przygotować PDF. Spróbuj „Drukuj” i w oknie drukowania wybierz „Zapisz jako PDF”.'
            : 'Wyślij PDF kapitanom na WhatsAppie albo wydrukuj i połóż na stoliku organizatora.'}
        </p>
      </div>

      <div className="in-ramka mx-auto max-w-[210mm] shadow-xl">
        <article ref={arkusz} className="in-arkusz flex flex-col bg-white p-[1.4em] text-slate-900">
          <div className="flex flex-1 flex-col overflow-hidden rounded-[1.6em] border-[0.45em] border-primary-700">
            <header className="bg-primary-700 px-[1.6em] pb-[1.1em] pt-[1em] text-white">
              <p className="inline-flex items-center rounded-full bg-white px-[0.9em] py-[0.25em] text-[0.9em] font-extrabold uppercase tracking-[0.12em] text-primary-700">
                {tresc.naglowek}
              </p>
              <h1 className="mt-[0.45em] text-[2.2em] font-black leading-[1.05] tracking-tight [overflow-wrap:anywhere]">
                {turniej.nazwa}
              </h1>
              <p className="mt-[0.35em] text-[1.05em] font-semibold text-primary-100">
                {terminNaPlakacie(turniej)}{miejsce ? ` · ${miejsce}` : ''}
              </p>
            </header>

            <div className="flex flex-1 flex-col gap-[1.3em] px-[1.6em] py-[1.3em]">
              <Kroki sekcja={INSTRUKCJA_KAPITAN} Ikona={ShieldCheck} />

              <div className="border-t-[0.1em] border-dashed border-primary-200" />

              <div className="grid grid-cols-[1fr_auto] items-start gap-[1.2em]">
                <Kroki sekcja={INSTRUKCJA_ZAWODNIK} Ikona={User} />
                <div className="flex w-[13em] flex-col items-center text-center">
                  <div className="rounded-[1em] border-[0.18em] border-primary-700 bg-white p-[0.45em]">
                    <KodQr tekst={link} zrodlo="qr-instrukcja" etykieta={`Kod QR: znajdź swoją drużynę w turnieju ${turniej.nazwa}`} className="block h-[11.5em] w-[11.5em]" />
                  </div>
                  <p className="mt-[0.45em] text-[0.95em] font-bold leading-tight text-slate-900">{tresc.skanuj}</p>
                  <p className="mt-[0.15em] max-w-full text-[0.75em] font-semibold text-primary-700 [overflow-wrap:anywhere]">
                    {linkDoPodpisu(link)}
                  </p>
                </div>
              </div>

              <div className="mt-auto space-y-[0.5em]">
                <p className="flex items-center gap-[0.6em] rounded-[0.8em] bg-primary-50 px-[0.9em] py-[0.6em] text-[1em] font-semibold text-slate-800">
                  <Eye className="h-[1.3em] w-[1.3em] shrink-0 text-primary-700" aria-hidden />
                  {tresc.kibic}
                </p>
                <p className="text-center text-[0.95em] text-slate-600">{tresc.pomoc}</p>
              </div>
            </div>

            <footer className="flex items-center justify-center gap-[0.5em] border-t-[0.1em] border-primary-100 py-[0.6em] text-[0.9em] text-slate-500">
              <LogoIcon size={22} className="h-[1.6em] w-[1.6em]" />
              <span>{tresc.stopka} · <strong className="text-primary-700">bojo.pl</strong></span>
            </footer>
          </div>
        </article>
      </div>
    </div>
  );
}
