'use client';

// „POKAŻ, JAK TO DZIAŁA” (2026-12-23): trzy klatki po dwie sekundy zamiast
// akapitu wyjaśnienia. Rozwija się na dotknięcie, nic nie rusza się samo.
// Klatki przełącza zegar w JS, nie CSS, żeby podpis i obraz szły razem;
// po ostatniej staje, bo zapętlony ruch rozprasza przy czytaniu.
import { useEffect, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import { POKAZY, type KluczPokazu } from '@/content/asystentTurnieju';

const KLATKA_MS = 2200;

const Awatar = ({ litera, zielony = false }: { litera: string; zielony?: boolean }) => (
  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${zielony ? 'bg-primary-600 text-white' : 'bg-slate-200 text-slate-600 dark:bg-slate-600 dark:text-slate-100'}`}>
    {litera}
  </span>
);

const Dymek = ({ kto, tekst }: { kto: string; tekst: string }) => (
  <div className="pokaz-wjazd ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-primary-700 px-3 py-2 text-left">
    <p className="text-[11px] font-semibold text-white/80">{kto}</p>
    <p className="text-sm text-white">{tekst}</p>
    <p className="text-sm font-medium text-white underline">bojo.pl/…</p>
  </div>
);

const Przycisk = ({ children }: { children: string }) => (
  <span className="pokaz-dotyk block rounded-xl bg-accent-500 px-3 py-2 text-center text-sm font-bold text-[#1a1205]">{children}</span>
);

const Wiersz = ({ litera, imie, dopisek, nowy = false }: { litera: string; imie: string; dopisek?: string; nowy?: boolean }) => (
  <div className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${nowy ? 'pokaz-wjazd border-primary-600' : 'border-slate-200 dark:border-slate-600'}`}>
    <Awatar litera={litera} zielony={nowy} />
    <span className="min-w-0 flex-1 truncate text-left text-sm font-medium text-ink">{imie}</span>
    {dopisek && <span className="shrink-0 text-xs text-slate-500 dark:text-slate-300">{dopisek}</span>}
    {nowy && <Check className="h-4 w-4 shrink-0 text-primary-600" aria-hidden />}
  </div>
);

function Klatka({ pokaz, nr }: { pokaz: KluczPokazu; nr: number }) {
  if (pokaz === 'kapitan') {
    if (nr === 0) return <Dymek kto="Ty" tekst="Cześć Olek, to link kapitana FC Orły" />;
    if (nr === 1) return <div className="space-y-2 text-center"><p className="text-sm font-semibold text-ink">FC Orły</p><Przycisk>Przejmij drużynę</Przycisk></div>;
    return <div className="space-y-1.5"><Wiersz litera="O" imie="Olek" dopisek="kapitan" nowy /><Wiersz litera="B" imie="Bartek" /></div>;
  }
  if (pokaz === 'zawodnik') {
    if (nr === 0) return <Dymek kto="Olek, kapitan" tekst="Wbijajcie do składu FC Orły" />;
    if (nr === 1) return <div className="space-y-1.5"><Wiersz litera="K" imie="Kuba" /><Przycisk>To ja</Przycisk></div>;
    return <div className="space-y-1.5"><Wiersz litera="O" imie="Olek" dopisek="kapitan" /><Wiersz litera="K" imie="Kuba" nowy /></div>;
  }
  const wynik = (a: number) => (
    <div className="flex items-center justify-center gap-3 text-ink">
      <span className="text-sm font-medium">FC Orły</span>
      <span key={a} className={`font-display text-3xl font-extrabold tabular-nums ${a ? 'pokaz-dotyk' : ''}`}>{a}:0</span>
      <span className="text-sm font-medium">Wilki</span>
    </div>
  );
  if (nr === 0) return <div className="space-y-2">{wynik(0)}<Przycisk>⚽ Gol FC Orły</Przycisk></div>;
  if (nr === 1) return <div className="space-y-1.5"><Wiersz litera="K" imie="Kuba" dopisek="nr 9" nowy /><Wiersz litera="B" imie="Bartek" dopisek="nr 4" /></div>;
  return <div className="space-y-2">{wynik(1)}<p className="text-center text-xs text-slate-500 dark:text-slate-300">Kuba, 12. minuta</p></div>;
}

export default function PokazJakToDziala({ pokaz }: { pokaz: KluczPokazu }) {
  const [otwarty, setOtwarty] = useState(false);
  const [nr, setNr] = useState(0);
  const [gra, setGra] = useState(true);
  const { tytul, klatki } = POKAZY[pokaz];

  useEffect(() => {
    if (!otwarty || !gra) return;
    if (nr >= klatki.length - 1) { setGra(false); return; }
    const t = window.setTimeout(() => setNr((n) => n + 1), KLATKA_MS);
    return () => window.clearTimeout(t);
  }, [otwarty, gra, nr, klatki.length]);

  const koniec = !gra && nr === klatki.length - 1;
  return (
    <div data-pokaz={pokaz} className={otwarty ? 'w-full' : 'min-w-0'}>
      <button
        type="button"
        aria-expanded={otwarty}
        onClick={() => { setOtwarty((v) => !v); setNr(0); setGra(true); }}
        className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-primary-600"
      >
        <Play className="h-3.5 w-3.5" aria-hidden /> {otwarty ? 'Zwiń pokaz' : 'Pokaż, jak to działa'}
      </button>
      {otwarty && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-600 dark:bg-slate-900" role="group" aria-label={tytul}>
          <div className="mx-auto flex h-[104px] w-full max-w-[17rem] flex-col justify-center" key={nr} aria-hidden>
            <Klatka pokaz={pokaz} nr={nr} />
          </div>
          <p className="mt-2 min-h-[2.5rem] text-center text-sm text-ink" aria-live="polite">
            <span className="font-semibold">{nr + 1}.</span> {klatki[nr]}
          </p>
          <div className="flex items-center justify-center gap-1">
            {klatki.map((k, i) => (
              <button
                key={k} type="button" onClick={() => { setNr(i); setGra(false); }}
                aria-label={`Krok ${i + 1}: ${k}`} aria-current={i === nr ? 'step' : undefined}
                className="flex h-9 w-9 items-center justify-center"
              >
                <span className={`block h-1.5 w-6 rounded-full ${i <= nr ? 'bg-primary-600' : 'bg-slate-300 dark:bg-slate-600'}`} />
              </button>
            ))}
            <button
              type="button"
              onClick={() => { if (koniec) { setNr(0); setGra(true); } else setGra((g) => !g); }}
              aria-label={koniec ? 'Odtwórz jeszcze raz' : gra ? 'Zatrzymaj' : 'Odtwarzaj'}
              className="flex h-9 w-9 items-center justify-center text-slate-500 dark:text-slate-300"
            >
              {koniec ? <RotateCcw className="h-4 w-4" /> : gra ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
