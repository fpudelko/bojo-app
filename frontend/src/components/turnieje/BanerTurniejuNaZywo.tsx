'use client';

// BANER „TURNIEJ NA ŻYWO” (zgłoszenie z turnieju 2026-11-28: „w trakcie
// turnieju wyświetlać go jako baner na górze strony głównej z CTA: grasz?
// dołącz do swojej drużyny”). Zawodnik, który wpisał w telefonie samo
// „bojo.pl” z plakatu na hali, lądował na stronie sprzedażowej bez śladu
// turnieju, który trwał dwa metry od niego.
//
// Układ od 2026-12-05 (makieta zaakceptowana przez właściciela): trzy rzędy.
//  1. meta (12 px): kropka „na żywo” i „Dziś · na żywo” / „Twój mecz 14:20…”
//     / „Dziś · 1 z 3”; po prawej „Wszystkie turnieje →” i krzyżyk,
//  2. pełna nazwa turnieju, dwie linie, dopiero potem „…” (wcześniej jedna
//     linia ucinała nazwę w połowie),
//  3. dwa przyciski 50/50: „Wyniki i tabela” i „Twoja drużyna”; zawodnik
//     z drużyną ma je zamienione miejscami.
// Od 768 px nazwa i przyciski stoją w jednym wierszu (przyciski po prawej,
// stała szerokość): na komputerze dwa przyciski 50/50 na całą szerokość
// ekranu wyglądały jak pasy, a baner był niepotrzebnie wysoki.
// Kilka turniejów naraz: poziome przewijanie z przyciąganiem (CSS
// `scroll-snap`, bez biblioteki) i kropki pod przyciskami, klikalne, bo
// myszką nie przesunie się palcem.
//
// Baner NIE jest już w przyklejonym nagłówku, tylko nad nim, w zwykłym
// przepływie strony: wysoki baner przyklejony na stałe zjadał ćwierć ekranu
// telefonu. Przewija się ze stroną, nagłówek przykleja się dalej sam. Swoją
// wysokość zgłasza przez `onWysokosc`, bo nagłówek nad hero landingu jest
// `fixed` i musi zacząć się pod banerem (`Header.tsx`).
//
// Wczytanie po montażu, bez blokowania strony. Krzyżyk chowa cały baner na
// ten dzień (`localStorage`, wygoda jednej przeglądarki); turniej, którego
// jeszcze nie było na banerze, pokaże go znowu.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { clsx } from 'clsx';
import { useAuth } from '@/lib/auth';
import {
  pobierzTurniejeNaPasek, kartyPaska, ukryteDzis, ukryjDzis, type TurniejNaPasku,
} from '@/lib/pasekTurnieju';

const PRZYCISK = 'flex h-10 min-w-0 items-center justify-center rounded-xl px-2 text-sm';
const GLOWNY = `${PRZYCISK} bg-white font-semibold text-primary-800`;
const DRUGI = `${PRZYCISK} border border-primary-200/60 font-medium text-white`;

export default function BanerTurniejuNaZywo({ onWysokosc }: { onWysokosc?: (px: number) => void }) {
  const { user, loading } = useAuth();
  const [lista, setLista] = useState<TurniejNaPasku[] | null>(null);
  const [ukryte, setUkryte] = useState<Set<string>>(new Set());
  const [biezacy, setBiezacy] = useState(0);
  const korzen = useRef<HTMLDivElement>(null);
  const tor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (loading) return;
    let aktualne = true;
    pobierzTurniejeNaPasek().then((l) => {
      if (!aktualne) return;
      setLista(l);
      setUkryte(ukryteDzis(l));
    });
    return () => { aktualne = false; };
    // Po zalogowaniu baza zna „moją drużynę”, więc pytamy jeszcze raz.
  }, [loading, user?.id]);

  const karty = lista ? kartyPaska(lista, ukryte) : [];
  const widoczny = karty.length > 0;

  // Wysokość dla nagłówka nad hero; 0, gdy banera nie ma.
  useEffect(() => {
    if (!onWysokosc) return;
    const el = korzen.current;
    if (!el) { onWysokosc(0); return; }
    const zglos = () => onWysokosc(el.offsetHeight);
    zglos();
    const ro = new ResizeObserver(zglos);
    ro.observe(el);
    return () => { ro.disconnect(); onWysokosc(0); };
  }, [widoczny, onWysokosc]);

  if (!widoczny) return null;
  const nr = Math.min(biezacy, karty.length - 1);
  const karta = karty[nr];
  const wiele = karty.length > 1;

  const zamknij = () => {
    const id = karty.map((k) => k.id);
    ukryjDzis(id);
    setUkryte((u) => new Set(Array.from(u).concat(id)));
  };

  const poPrzewinieciu = () => {
    const el = tor.current;
    if (!el || !el.clientWidth) return;
    setBiezacy(Math.round(el.scrollLeft / el.clientWidth));
  };

  const idzDo = (i: number) => {
    const el = tor.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
    setBiezacy(i);
  };

  return (
    <div ref={korzen} className="bg-primary-800 text-white" role="region" aria-label="Turnieje dziś" data-baner-turnieju>
      <div className="mx-auto max-w-6xl px-4 pb-3 pt-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-primary-200">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden
              className={clsx(
                'h-2 w-2 shrink-0 rounded-full',
                karta.trwa ? 'animate-pulse bg-primary-400' : 'border-[1.5px] border-primary-200',
              )}
            />
            <span className="truncate">{karta.meta}</span>
          </div>
          <div className="flex shrink-0 items-center">
            <Link prefetch={false} href="/turnieje" className="px-1.5 py-1 font-medium text-primary-100 hover:text-white">
              {wiele ? 'Wszystkie →' : 'Wszystkie turnieje →'}
            </Link>
            <button
              type="button"
              onClick={zamknij}
              aria-label="Zamknij baner turniejów do końca dnia"
              className="-mr-1.5 rounded p-1.5 text-primary-200 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={tor}
          onScroll={wiele ? poPrzewinieciu : undefined}
          className={clsx('mt-1.5 flex', wiele && 'scrollbar-hide snap-x snap-mandatory overflow-x-auto')}
        >
          {karty.map((k) => {
            const wyniki = (
              <Link key="w" prefetch={false} href={k.linkWyniki} className={k.mojaDruzyna ? DRUGI : GLOWNY}>
                Wyniki i tabela
              </Link>
            );
            const druzyna = (
              <Link key="d" prefetch={false} href={k.linkDruzyna} className={k.mojaDruzyna ? GLOWNY : DRUGI}>
                Twoja drużyna
              </Link>
            );
            return (
              <div key={k.id} className="w-full shrink-0 snap-start md:flex md:items-center md:gap-6" aria-roledescription={wiele ? 'slajd' : undefined}>
                <p className="line-clamp-2 text-base font-medium leading-snug md:min-w-0 md:flex-1">{k.nazwa}</p>
                <div className="mt-2.5 grid grid-cols-2 gap-2 md:mt-0 md:w-[22rem] md:shrink-0">
                  {k.mojaDruzyna ? [druzyna, wyniki] : [wyniki, druzyna]}
                </div>
              </div>
            );
          })}
        </div>

        {wiele && (
          <div className="mt-1.5 flex justify-center">
            {karty.map((k, i) => (
              <button
                key={k.id}
                type="button"
                onClick={() => idzDo(i)}
                aria-label={`Turniej ${i + 1} z ${karty.length}`}
                aria-current={i === nr ? 'true' : undefined}
                className="p-1"
              >
                <span
                  className={clsx(
                    'block h-1.5 rounded-full transition-all',
                    i === nr ? 'w-4 bg-white' : 'w-1.5 bg-primary-200/50',
                  )}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
