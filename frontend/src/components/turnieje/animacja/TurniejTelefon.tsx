'use client';

import { useEffect, useRef, useState } from 'react';
import '@/components/home/landing/hero/hero.css';
import './turniej-animacja.css';
import { SPRITE_IKON } from '@/components/home/landing/hero/heroEkrany';
import { datyHero } from '@/lib/datyHero';
import { ROZDZIALY_TURNIEJU, TURNIEJ_ANIMACJA } from '@/content/turniejAnimacja';
import { turniejEkranyHtml } from './turniejEkrany';
import { uruchomTurniej, type SilnikTurnieju } from './turniejSilnik';

const SZEROKOSC_TELEFONU = 376;
const PERSPEKTYWY = TURNIEJ_ANIMACJA.perspektywy;
/** Indeks pierwszego rozdziału każdej perspektywy w całej pętli. */
const POCZATKI = PERSPEKTYWY.map((_, pi) => ROZDZIALY_TURNIEJU.findIndex((r) => r.perspektywa === pi));

/**
 * Telefon z animacją turnieju, przełącznik perspektywy (Organizator, Kapitan,
 * Zawodnik), podpis i trzy paski rozdziałów bieżącej perspektywy.
 *
 * Ten sam układ i ta sama ramka co `HeroTelefon` (animacja meczu): serwer daje
 * pustą ramkę o zarezerwowanym rozmiarze, ekrany i silnik powstają po
 * zamontowaniu (bez błędów hydracji). Pętla idzie przez wszystkie perspektywy
 * po kolei, przełącznik pokazuje, czyimi oczami patrzymy teraz, a klik
 * w perspektywę albo pasek przeskakuje na początek tego miejsca.
 *
 * Poza `.ha-kolumna` strony głównej `.ha-slot` od 768 px potrzebuje zmiennej
 * `--ha-h` (patrz `hero.css`), więc ustawia ją rodzic.
 */
export default function TurniejTelefon({ className = '' }: { className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const podpisRef = useRef<HTMLDivElement>(null);
  const paskiRef = useRef<(HTMLElement | null)[]>([]);
  const silnikRef = useRef<SilnikTurnieju | null>(null);
  const [rozdzial, setRozdzial] = useState(0);
  const biezacy = ROZDZIALY_TURNIEJU[rozdzial];
  const perspektywa = PERSPEKTYWY[biezacy.perspektywa];

  useEffect(() => {
    const root = rootRef.current;
    const ekran = root?.querySelector<HTMLElement>('.screen');
    if (!root || !ekran) return;
    const daty = datyHero();
    ekran.innerHTML = SPRITE_IKON + turniejEkranyHtml(daty);

    const ustawSkale = () => {
      root.style.setProperty('--s', Math.max(0.4, root.clientWidth / SZEROKOSC_TELEFONU).toFixed(4));
    };
    ustawSkale();
    root.dataset.gotowy = '1';
    const ro = new ResizeObserver(ustawSkale);
    ro.observe(root);

    let timer = 0;
    const silnik = uruchomTurniej({
      root,
      daty,
      ui: {
        podpis: (tekst) => {
          const e = podpisRef.current;
          if (!e || e.textContent === tekst) return;
          e.classList.add('opacity-0');
          window.clearTimeout(timer);
          timer = window.setTimeout(() => { e.textContent = tekst; e.classList.remove('opacity-0'); }, 200);
        },
        rozdzial: (i) => setRozdzial(i),
        paski: (aktualny, procent) => {
          const { wPerspektywie } = ROZDZIALY_TURNIEJU[aktualny];
          paskiRef.current.forEach((pasek, k) => {
            const wypelnienie = pasek?.firstElementChild as HTMLElement | null;
            if (!pasek || !wypelnienie) return;
            pasek.style.width = k === wPerspektywie ? '40px' : '20px';
            pasek.style.background = k < wPerspektywie ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.25)';
            wypelnienie.style.width = k === wPerspektywie ? `${procent}%` : '0';
          });
        },
      },
    });
    silnikRef.current = silnik;

    return () => {
      silnik.zatrzymaj();
      silnikRef.current = null;
      ro.disconnect();
      window.clearTimeout(timer);
      delete root.dataset.gotowy;
      ekran.innerHTML = '';
    };
  }, []);

  return (
    // `data-zrzut-maskuj`: klatka zmienia się w czasie rzeczywistym (silnik JS),
    // zrzut całej strony łapałby losowy moment (jak w `HeroTelefon`).
    <div data-zrzut-maskuj className={`flex flex-col items-center ${className}`}>
      <div
        role="group"
        aria-label={TURNIEJ_ANIMACJA.przelacznikGrupa}
        className="mb-4 inline-flex rounded-full border border-slate-700 bg-slate-800 p-1"
      >
        {PERSPEKTYWY.map((p, pi) => {
          const aktywna = pi === biezacy.perspektywa;
          return (
            <button
              key={p.klucz}
              type="button"
              aria-pressed={aktywna}
              onClick={() => silnikRef.current?.przejdzDo(POCZATKI[pi])}
              className={`min-h-[40px] rounded-full px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:px-4 ${
                aktywna ? 'bg-primary-600 text-white' : 'text-slate-200 hover:text-white'
              }`}
            >
              {p.nazwa}
            </button>
          );
        })}
      </div>

      <div ref={rootRef} className="ha ha-slot" aria-hidden="true">
        <div className="phone"><div className="screen" /></div>
      </div>

      <div aria-hidden="true" className="mt-3 h-4 text-xs font-semibold leading-4 text-white/60">
        {biezacy.nazwa}
      </div>
      <div
        ref={podpisRef}
        aria-live="off"
        className="mt-1 h-5 w-full max-w-[340px] truncate text-center text-sm leading-5 text-white/80 transition-opacity duration-200"
      >
        {TURNIEJ_ANIMACJA.podpisy.nazwa}
      </div>

      <div role="group" aria-label={TURNIEJ_ANIMACJA.paskiGrupa} className="mt-2.5 flex justify-center">
        {perspektywa.rozdzialy.map((r, k) => (
          <button
            key={`${perspektywa.klucz}-${r.nazwa}`}
            type="button"
            aria-label={`${TURNIEJ_ANIMACJA.paskiPrzycisk} ${r.nazwa}`}
            aria-current={k === biezacy.wPerspektywie ? 'step' : undefined}
            onClick={() => silnikRef.current?.przejdzDo(POCZATKI[biezacy.perspektywa] + k)}
            className="grid h-6 min-w-11 place-items-center rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          >
            <i
              ref={(e) => { paskiRef.current[k] = e; }}
              className="relative block h-1 overflow-hidden rounded-sm transition-[width,background-color] duration-300"
              style={{ width: 20, background: 'rgba(255,255,255,.25)' }}
            >
              <b className="absolute inset-y-0 left-0 block w-0 rounded-sm bg-white" />
            </i>
          </button>
        ))}
      </div>
    </div>
  );
}
