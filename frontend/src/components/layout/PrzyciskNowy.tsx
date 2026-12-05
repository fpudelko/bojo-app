'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { clsx } from 'clsx';
import { useAuth } from '@/lib/auth';
import { WARSTWA } from '@/lib/warstwy';

/**
 * What the "create" button makes on a given screen, or null when the screen
 * gets no button (details, forms, conversations).
 *
 * Owner's decision 2026-12-04 ("wariant 3"): the centre "+ Nowy" left the
 * bottom bar to make room for "Turnieje", and came back as an extended FAB
 * in the bottom-right corner (thumb zone), labelled with what it creates on
 * the current tab. One button per screen, one primary action.
 */
export function celPrzyciskuNowy(pathname: string): { etykieta: string; href: string } | null {
  // Not on `/mapa` ("Szukaj"): its own floating "Powiadom o nowych meczach"
  // pill sits there, and two floating buttons on one screen collide (one
  // primary action per screen). Its empty list has "Zorganizuj mecz".
  if (pathname === '/moje-gry' || pathname === '/wydarzenia') {
    return { etykieta: 'Nowy mecz', href: '/wydarzenia/nowe' };
  }
  if (pathname === '/turnieje') return { etykieta: 'Nowy turniej', href: '/turnieje/nowe' };
  if (pathname === '/grupy') return { etykieta: 'Nowa ekipa', href: '/grupy/nowe' };
  // A squad's own page: the match is created already pinned to that squad,
  // as the old centre "+" did.
  const ekipa = pathname.match(/^\/grupy\/([^/]+)$/);
  if (ekipa && ekipa[1] !== 'nowe') {
    return { etykieta: 'Nowy mecz', href: `/wydarzenia/nowe?group=${ekipa[1]}` };
  }
  return null;
}

export default function PrzyciskNowy({ pathname, hidden = false }: { pathname: string; hidden?: boolean }) {
  const { user } = useAuth();
  const cel = celPrzyciskuNowy(pathname);

  // Collapses to a round "+" while scrolling down, so it does not cover the
  // cards being read; the label comes back on the way up and at the top.
  const [zwiniety, setZwiniety] = useState(false);
  useEffect(() => {
    setZwiniety(false);
    let ostatni = window.scrollY;
    const naPrzewiniecie = () => {
      const y = window.scrollY;
      if (y < 40) setZwiniety(false);
      else if (y > ostatni + 4) setZwiniety(true);
      else if (y < ostatni - 4) setZwiniety(false);
      ostatni = y;
    };
    window.addEventListener('scroll', naPrzewiniecie, { passive: true });
    return () => window.removeEventListener('scroll', naPrzewiniecie);
  }, [pathname]);

  // Lists get extra room at the bottom so the last card is not hidden under
  // the button (`globals.css`, `data-przycisk-nowy`).
  const widoczny = !!cel && !hidden;
  useEffect(() => {
    const html = document.documentElement;
    if (widoczny) html.dataset.przyciskNowy = '1';
    else delete html.dataset.przyciskNowy;
    return () => { delete html.dataset.przyciskNowy; };
  }, [widoczny]);

  if (!cel || hidden) return null;
  const href = user ? cel.href : `/logowanie?next=${encodeURIComponent(cel.href)}`;

  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={cel.etykieta}
      // `data-pasek-dolny`: hidden with the keyboard open and in element
      // screenshots, like the bottom bar (`globals.css`, `scenariusze.spec.ts`).
      data-pasek-dolny
      data-przycisk-nowy
      className={clsx(
        'fixed right-4 flex h-14 items-center justify-center gap-2 rounded-full bg-accent-500 font-bold text-[#1a1205] shadow-[0_8px_24px_-6px_rgba(245,166,35,0.55),0_4px_12px_rgba(0,0,0,0.4)] transition-[width,padding] duration-200 active:scale-95 md:hidden',
        WARSTWA.nawigacjaDolna,
        zwiniety ? 'w-14 px-0' : 'pl-4 pr-5',
      )}
    >
      <Plus className="h-6 w-6 shrink-0" strokeWidth={2.6} aria-hidden />
      {!zwiniety && <span className="whitespace-nowrap text-[15px]">{cel.etykieta}</span>}
    </Link>
  );
}
