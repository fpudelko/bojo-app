'use client';

// POLE „CO CHCESZ ZROBIĆ?” (2026-12-23). Nie wie nic o turniejach: dostaje
// listę czynności i oddaje wybraną, więc to samo pole stanie kiedyś na stronie
// meczu i ekipy.
import { useId, useRef, useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import { szukajCzynnosci, type Czynnosc } from '@/lib/coChceszZrobic';
import { CO_CHCESZ_ZROBIC } from '@/content/asystentTurnieju';
import { KONTAKT_HREF } from '@/content/kontakt';

export default function CoChceszZrobic<K>({ czynnosci, skroty, onWybor, onBrak }: {
  czynnosci: readonly Czynnosc<K>[];
  /** Identyfikatory czynności pod pustym polem. */
  skroty: readonly string[];
  onWybor: (c: Czynnosc<K>) => void;
  /** Fraza bez wyniku, gdy ktoś skończył pisać (Enter albo wyjście z pola). */
  onBrak?: (fraza: string) => void;
}) {
  const id = useId();
  const karta = useRef<HTMLDivElement>(null);
  const [fraza, setFraza] = useState('');
  const [otwarte, setOtwarte] = useState(false);
  const wyniki = szukajCzynnosci(fraza, czynnosci);
  const szuka = fraza.trim().length >= 2;
  const wybierz = (c: Czynnosc<K>) => { setFraza(''); setOtwarte(false); onWybor(c); };
  const zglosBrak = () => { if (fraza.trim().length >= 3 && wyniki.length === 0) onBrak?.(fraza.trim().slice(0, 80)); };

  const lista = szuka ? wyniki : czynnosci.filter((c) => skroty.includes(c.id));
  return (
    <div ref={karta} className="scroll-mt-40 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800" data-co-zrobic>
      <label htmlFor={id} className="block text-sm font-semibold text-ink">{CO_CHCESZ_ZROBIC.etykieta}</label>
      <form className="relative mt-2" onSubmit={(e) => { e.preventDefault(); if (szuka && wyniki[0]) wybierz(wyniki[0]); else zglosBrak(); }}>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          id={id} value={fraza} autoComplete="off" enterKeyHint="go" maxLength={80}
          onChange={(e) => { setFraza(e.target.value); setOtwarte(true); }}
          onFocus={() => {
            setOtwarte(true);
            // Na telefonie klawiatura zabiera pół ekranu: pole jedzie do góry,
            // żeby wyniki miały się gdzie pokazać.
            if (window.innerWidth < 768) karta.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
          }}
          onBlur={zglosBrak}
          placeholder={CO_CHCESZ_ZROBIC.podpowiedz}
          // 16 px: przy mniejszej czcionce iOS przybliża stronę po dotknięciu pola.
          className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-transparent pl-9 pr-11 text-base text-ink placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-900"
        />
        {(fraza || otwarte) && (
          <button type="button" aria-label="Wyczyść" onClick={() => { setFraza(''); setOtwarte(false); }} className="absolute right-0 top-0 flex h-12 w-11 items-center justify-center text-slate-400">
            <X className="h-4 w-4" />
          </button>
        )}
      </form>
      {(otwarte || szuka) && (
        <div className="mt-1" aria-live="polite">
          {lista.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {lista.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => wybierz(c)} className="flex min-h-[52px] w-full items-center gap-2 py-1.5 text-left" data-czynnosc={c.id}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">{c.nazwa}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{c.gdzie}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : szuka && (
            <div className="pt-2 text-sm text-slate-600 dark:text-slate-300">
              <p>{CO_CHCESZ_ZROBIC.brak}</p>
              <a href={KONTAKT_HREF} className="inline-flex min-h-[44px] items-center font-medium text-primary-600">{CO_CHCESZ_ZROBIC.napisz}</a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
