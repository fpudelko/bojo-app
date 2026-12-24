'use client';

// PLAKAT TURNIEJU DO WYDRUKU (2026-12-02, turniej GKS Cup w Bezledach):
// kartka A4 albo A3 na drzwi hali, bufet, tablicę klubu. Duży kod QR do
// strony turnieju, hasło i zachęta do śledzenia wyników na żywo, w zielonej
// ramce w kolorach Bojo.
//
// Zasady:
// - JEDEN UKŁAD DLA A4 I A3. Oba formaty mają proporcje 1 : √2, więc arkusz
//   ma stałe proporcje, a wszystkie rozmiary są w `em` od `font-size`
//   liczonego z szerokości arkusza (`cqw`). Format zmienia tylko `@page`.
// - PODGLĄD = WYDRUK. Na ekranie arkusz mieści się w szerokości okna (także
//   na telefonie), na wydruku wypełnia całą stronę bez marginesów drukarki.
// - Bez ramki aplikacji (`jestSciezkaWidgetu()` w lib/widget.ts): baner
//   cookies czy dolny pasek wydrukowałyby się na plakacie.
// - Kolory drukują się zawsze (`print-color-adjust: exact`), inaczej
//   przeglądarka zdejmuje zielone tło i zostaje sama ramka.
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { Printer, Download, Trophy, ListOrdered, Goal, Clock, MapPin, Users } from 'lucide-react';
import { getTurniej } from '@/lib/turnieje';
import { useLinkPubliczny } from '@/lib/useLinkPubliczny';
import { useAdres } from '@/lib/useAdres';
import { useWstecz } from '@/lib/historia';
import KodQr from '@/components/ui/KodQr';
import { pobierzJakoPdf, nazwaPlikuPdf } from '@/lib/pobierzPdf';
import { LogoIcon } from '@/components/Logo';
import {
  trescPlakatu, czyFormatPlakatu, terminNaPlakacie, miejsceNaPlakacie, linkDoPodpisu,
  type FormatPlakatu,
} from '@/lib/plakatTurnieju';
import { rodzajWyniku } from '@/lib/turniejEtykiety';
import type { Turniej } from '@/types';

const IKONY = [Trophy, ListOrdered, Goal] as const;
const IKONY_TERMINARZA = [Clock, MapPin, Users] as const;
// Siatkówka: trzeci kafelek to terminarz, nie klasyfikacja strzelców.
const IKONY_SIATKOWKI = [Trophy, ListOrdered, Clock] as const;

export default function PlakatClient() {
  const { id } = useParams<{ id: string }>();
  const adres = useAdres('turniej', id) ?? id;
  const wstecz = useWstecz(`/turnieje/${adres}/panel`);
  const [turniej, setTurniej] = useState<Turniej | null | undefined>(undefined);
  const publiczny = useLinkPubliczny(turniej ?? null, adres);
  const [formatPlakatu, setFormatPlakatu] = useState<FormatPlakatu>('A4');
  const arkusz = useRef<HTMLElement>(null);
  const [pdf, setPdf] = useState<'gotowe' | 'robie' | 'blad'>('gotowe');

  useEffect(() => {
    const f = new URLSearchParams(window.location.search).get('format');
    if (czyFormatPlakatu(f)) setFormatPlakatu(f);
  }, []);

  useEffect(() => {
    let aktualne = true;
    void getTurniej(id).catch(() => null).then((t) => { if (aktualne) setTurniej(t); });
    return () => { aktualne = false; };
  }, [id]);

  const zmienFormat = (f: FormatPlakatu) => {
    setFormatPlakatu(f);
    const url = new URL(window.location.href);
    if (f === 'A4') url.searchParams.delete('format'); else url.searchParams.set('format', f);
    window.history.replaceState(window.history.state, '', url.toString());
  };

  if (turniej === undefined || (turniej && !publiczny.gotowy)) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-500">Wczytuję plakat…</div>;
  }
  if (turniej === null) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 text-center text-slate-600">Nie ma takiego turnieju albo link jest nieaktualny.</div>;
  }

  const pobierzPdf = async () => {
    if (!arkusz.current) return;
    setPdf('robie');
    try {
      await pobierzJakoPdf(arkusz.current, formatPlakatu, nazwaPlikuPdf(turniej.nazwa, `plakat-${formatPlakatu}`));
      setPdf('gotowe');
    } catch {
      setPdf('blad');
    }
  };

  const { link } = publiczny;
  const miejsce = miejsceNaPlakacie(turniej);
  const tresc = trescPlakatu(turniej);
  const ikony = turniej.bezWynikow ? IKONY_TERMINARZA : rodzajWyniku(turniej.sport) === 'sety' ? IKONY_SIATKOWKI : IKONY;
  const komunikat = turniej.ekranKomunikat?.trim();

  return (
    <div className="min-h-screen bg-slate-200 px-4 py-4 sm:py-6">
      <style>{`
        @page { size: ${formatPlakatu} portrait; margin: 0; }
        .pl-ramka { container-type: inline-size; }
        .pl-arkusz {
          font-size: 2.1cqw; aspect-ratio: 210 / 297; width: 100%;
          -webkit-print-color-adjust: exact; print-color-adjust: exact;
        }
        @media print {
          html, body { background: #fff !important; height: 100%; overflow: hidden; }
          body * { visibility: hidden; }
          .pl-ramka, .pl-ramka * { visibility: visible; }
          .pl-ramka { position: fixed; inset: 0; width: 100vw; max-width: none; margin: 0; box-shadow: none; }
          .pl-arkusz { height: 100vh; aspect-ratio: auto; }
        }
      `}</style>

      {/* Pasek sterowania: tylko na ekranie, nigdy na wydruku. */}
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center gap-2 print:hidden">
        <button type="button" onClick={wstecz} className="min-h-[40px] rounded-xl px-3 text-sm font-medium text-slate-700 hover:bg-slate-300">
          ← Wróć
        </button>
        <div className="flex gap-1 rounded-lg bg-white p-1" role="group" aria-label="Format kartki">
          {(['A4', 'A3'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => zmienFormat(f)}
              aria-pressed={formatPlakatu === f}
              className={`min-h-[36px] rounded-md px-4 text-sm font-semibold ${formatPlakatu === f ? 'bg-primary-700 text-white' : 'text-slate-600'}`}
            >
              {f}
            </button>
          ))}
        </div>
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
            : `PDF w formacie ${formatPlakatu} wyślesz do drukarni albo na WhatsAppa. Drukując z przeglądarki, wybierz bez marginesów i z grafiką tła.`}
        </p>
      </div>

      <div className="pl-ramka mx-auto max-w-[210mm] shadow-xl">
        <article ref={arkusz} className="pl-arkusz flex flex-col bg-white p-[1.4em] text-slate-900">
          {/* Ramka: gruba zielona, w środku cienka jasnozielona linia. */}
          <div className="flex flex-1 flex-col overflow-hidden rounded-[1.6em] border-[0.45em] border-primary-700 p-[0.35em]">
            <div className="flex flex-1 flex-col overflow-hidden rounded-[1.1em] border-[0.12em] border-primary-300">

              {/* Nagłówek: zielony pas z nazwą turnieju. */}
              <header className="bg-primary-700 px-[1.6em] pb-[1.3em] pt-[1.2em] text-center text-white">
                <p className="inline-flex items-center gap-[0.5em] rounded-full bg-white px-[0.9em] py-[0.25em] text-[0.95em] font-extrabold uppercase tracking-[0.12em] text-primary-700">
                  <span className="inline-block h-[0.6em] w-[0.6em] rounded-full bg-primary-500" aria-hidden />
                  {tresc.naglowek}
                </p>
                <h1 className="mt-[0.5em] text-[2.6em] font-black leading-[1.05] tracking-tight [overflow-wrap:anywhere]">
                  {turniej.nazwa}
                </h1>
                <p className="mt-[0.45em] text-[1.15em] font-semibold text-primary-100">
                  {terminNaPlakacie(turniej)}
                </p>
                {miejsce && <p className="text-[1.15em] text-primary-100">📍 {miejsce}</p>}
              </header>

              <div className="flex flex-1 flex-col items-center justify-between px-[1.6em] pb-[1em] pt-[1.2em] text-center">
                <div>
                  <p className="text-[2.05em] font-black leading-[1.1] text-primary-800">{tresc.haslo}</p>
                  {komunikat && (
                    <p className="mx-auto mt-[0.5em] max-w-[34em] text-[1.05em] font-semibold text-slate-700 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                      {komunikat}
                    </p>
                  )}
                </div>

                {/* Kod QR: największa rzecz na kartce. */}
                <div className="flex flex-col items-center">
                  <div className="rounded-[1.2em] border-[0.2em] border-primary-700 bg-white p-[0.6em]">
                    <KodQr tekst={link} zrodlo="qr-plakat" etykieta={`Kod QR do strony turnieju ${publiczny.nazwa}`} className="block h-[19em] w-[19em]" />
                  </div>
                  <p className="mt-[0.55em] text-[1.2em] font-bold text-slate-900">📱 {tresc.skanuj}</p>
                  <p className="mt-[0.15em] max-w-full text-[0.95em] font-semibold text-primary-700 [overflow-wrap:anywhere]">
                    {linkDoPodpisu(link)}
                  </p>
                </div>

                <div className="w-full">
                  <ul className="grid grid-cols-3 gap-[0.6em]">
                    {tresc.co.map((tekst, i) => {
                      const Ikona = ikony[i];
                      return (
                        <li key={tekst} className="flex flex-col items-center gap-[0.35em] rounded-[0.8em] bg-primary-50 px-[0.4em] py-[0.6em]">
                          <Ikona className="h-[1.6em] w-[1.6em] text-primary-700" aria-hidden />
                          <span className="text-[0.95em] font-bold leading-tight text-slate-800">{tekst}</span>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-[0.6em] text-[0.95em] text-slate-600">{tresc.bezKonta}</p>
                </div>
              </div>

              {/* Stopka: logo Bojo. */}
              <footer className="flex items-center justify-center gap-[0.5em] border-t-[0.1em] border-primary-100 py-[0.6em] text-[0.9em] text-slate-500">
                <LogoIcon size={22} className="h-[1.6em] w-[1.6em]" />
                <span>{tresc.stopka} · <strong className="text-primary-700">bojo.pl</strong></span>
              </footer>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
