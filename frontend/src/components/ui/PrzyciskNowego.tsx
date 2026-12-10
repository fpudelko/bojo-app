'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { WARSTWA } from '@/lib/warstwy';
import { useCookieBannerVisible } from '@/lib/cookieConsent';

/**
 * Pływający przycisk „+ Nowy turniej” / „+ Nowa ekipa” w prawym dolnym rogu,
 * nad dolną nawigacją (opcja 3 z propozycji, decyzja właściciela 2026-12-05).
 * Zastąpił kwadratowy „+” w nagłówku ekranu: tamten był daleko od kciuka
 * i nie mówił, co tworzy.
 *
 * Przy przewijaniu w dół zwija się do samego kółka z plusem (nie zasłania
 * kart), przy przewijaniu w górę wraca napis. Podpis dla czytników ekranu
 * zostaje zawsze (`aria-label`).
 *
 * Odstęp od dołu bierze `--dol-bezpieczny` (globals.css): nad paskiem
 * nawigacji na telefonie, nad krawędzią ekranu na komputerze.
 * `data-pasek-dolny`: chowany przy otwartej klawiaturze i w zrzutach
 * elementów, tak samo jak dolna nawigacja.
 */
export default function PrzyciskNowego({ href, etykieta }: { href: string; etykieta: string }) {
  const [zwiniety, setZwiniety] = useState(false);
  // Second review 2026-12-10: over the cookie banner the button covered
  // "OK, rozumiem". It waits until the banner is closed.
  const cookies = useCookieBannerVisible();

  useEffect(() => {
    let ostatni = window.scrollY;
    const naPrzewiniecie = () => {
      const y = window.scrollY;
      if (Math.abs(y - ostatni) < 8) return;
      setZwiniety(y > 40 && y > ostatni);
      ostatni = y;
    };
    window.addEventListener('scroll', naPrzewiniecie, { passive: true });
    return () => window.removeEventListener('scroll', naPrzewiniecie);
  }, []);

  return (
    <>
    {/* Room under the last card: without it the button covered the last
        tile on the list and nothing could scroll it free (second review). */}
    <div aria-hidden className="h-24" />
    {!cookies && <Link
      href={href}
      prefetch={false}
      aria-label={etykieta}
      data-pasek-dolny
      style={{ bottom: 'calc(var(--dol-bezpieczny) + 16px)' }}
      className={`fixed right-4 ${WARSTWA.przyciskPlywajacy} flex h-14 items-center justify-center rounded-full bg-accent-500 font-bold text-[#1a1205] shadow-[0_10px_24px_rgba(0,0,0,0.45)] transition-[width,padding] duration-200 hover:brightness-105 active:scale-[0.97] md:right-8 ${
        zwiniety ? 'w-14 px-0' : 'gap-2 px-5'
      }`}
    >
      <Plus className="h-6 w-6 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      <span className={zwiniety ? 'sr-only' : 'whitespace-nowrap text-base'}>{etykieta}</span>
    </Link>}
    </>
  );
}
