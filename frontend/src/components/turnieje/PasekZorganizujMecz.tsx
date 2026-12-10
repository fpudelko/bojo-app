'use client';

// PŁYWAJĄCY PASEK „Twój mecz też w Bojo?” na stronie turnieju (wariant C
// z makiety stopki, 2026-12-05; pomysł z turnieju w Luboniu: rodzice
// i zawodnicy siedzą na stronie turnieju cały dzień, a o zwykłych meczach
// w Bojo nie wiedzą).
//
// `fixed` nad dolną krawędzią (nad dolną nawigacją, `--dol-bezpieczny`).
// Nie pokazuje się, dopóki na dole stoi baner cookies: dwa paski jeden
// na drugim zasłaniałyby pół ekranu. Krzyżyk chowa go do końca dnia
// (`localStorage`, wspólny dla wszystkich turniejów). Stawiany na końcu
// treści: oprócz paska wstawia pusty odstęp jego wysokości, żeby pasek
// nie zasłaniał ostatnich meczów.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { useCookieBannerVisible } from '@/lib/cookieConsent';
import { useJestWidget } from '@/lib/widget';
import { terazWPolsce } from '@/lib/czasPolski';
import { TURNIEJ_PASEK } from '@/content/turniejWiecej';

const KLUCZ = 'bojo:turniej-pasek-zorganizuj-ukryty';

export function kluczDniaPaska(dzien: string = terazWPolsce().data): string {
  return `${KLUCZ}:${dzien}`;
}

export default function PasekZorganizujMecz() {
  const cookies = useCookieBannerVisible();
  const jestWidget = useJestWidget();
  // Po montażu: localStorage nie istnieje na serwerze, a pasek pokazany
  // przed sprawdzeniem mignąłby u kogoś, kto go dziś zamknął.
  const [ukryty, setUkryty] = useState(true);
  useEffect(() => {
    try { setUkryty(!!localStorage.getItem(kluczDniaPaska())); } catch { setUkryty(false); }
  }, []);

  // Only once the reader reached the end of the list (second review
  // 2026-12-10): shown at once, it covered the bottom row of the schedule
  // before anyone had read it.
  const koniec = useRef<HTMLDivElement>(null);
  const [doszedl, setDoszedl] = useState(false);
  useEffect(() => {
    const el = koniec.current;
    if (!el || doszedl || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(([w]) => { if (w.isIntersecting) setDoszedl(true); });
    obs.observe(el);
    return () => obs.disconnect();
  }, [doszedl, ukryty]);

  const widoczny = !ukryty && !cookies && !jestWidget;
  if (!widoczny) return null;
  if (!doszedl) return <div ref={koniec} aria-hidden className="h-px" />;

  const zamknij = () => {
    try { localStorage.setItem(kluczDniaPaska(), '1'); } catch { /* tryb prywatny: zamknie się do odświeżenia */ }
    setUkryty(true);
  };

  return (
    <>
    <div aria-hidden className="h-20" />
    <div
      className="fixed inset-x-0 bottom-0 z-40 px-3 pb-3"
      style={{ marginBottom: 'var(--dol-bezpieczny)' }}
      data-pasek-zorganizuj
    >
      <div className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-primary-800 py-2.5 pl-4 pr-2.5 text-white shadow-[0_8px_24px_rgba(6,29,18,0.35)]">
        <div className="min-w-0 flex-1 text-sm leading-snug">
          <p className="font-semibold">{TURNIEJ_PASEK.tytul}</p>
          <p className="text-xs text-primary-200">{TURNIEJ_PASEK.opis}</p>
        </div>
        <Link
          href={TURNIEJ_PASEK.przycisk.href}
          prefetch={false}
          className="flex h-10 shrink-0 items-center rounded-xl bg-white px-3.5 text-sm font-semibold text-primary-800"
        >
          {TURNIEJ_PASEK.przycisk.label}
        </Link>
        <button
          type="button"
          onClick={zamknij}
          aria-label={TURNIEJ_PASEK.zamknij}
          className="shrink-0 rounded p-1.5 text-primary-200 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
    </>
  );
}
