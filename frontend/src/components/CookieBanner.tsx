'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useCookieBannerVisible, dismissCookieConsent } from '@/lib/cookieConsent';
import { useJestWidget } from '@/lib/widget';
import { useAuth } from '@/lib/auth';

export default function CookieBanner() {
  const visible = useCookieBannerVisible();
  const jestWidget = useJestWidget();

  const { user } = useAuth();

  const ref = useRef<HTMLDivElement>(null);
  // Not for a signed-in player (Lovable 21.12, 3.3): the banner came back
  // after login and covered the bottom of "Mecz gotowy". It only informs
  // (necessary cookies, no consent collected) and the account holder accepted
  // the terms when signing up, so being signed in counts as having seen it,
  // once per device, the same as tapping "OK".
  useEffect(() => {
    if (user) dismissCookieConsent();
  }, [user]);
  const pokazany = visible && !jestWidget && !user;

  // MIEJSCE NA BANER (audyt 7, 2026-11-11). Baner jest `fixed`, więc treść
  // strony nie wiedziała, że coś ją przykrywa: „Utwórz turniej" na dole
  // kreatora lądował pod banerem i dolnym menu i nie dało się go dotknąć.
  // Dopóki baner jest na ekranie, jego wysokość trafia do `--cookie-h`,
  // a <body> dostaje tyle samo dopełnienia (globals.css).
  useEffect(() => {
    const html = document.documentElement;
    const el = ref.current;
    if (!pokazany || !el) {
      delete html.dataset.cookieBaner;
      html.style.removeProperty('--cookie-h');
      return;
    }
    const ustaw = () => html.style.setProperty('--cookie-h', `${el.offsetHeight}px`);
    ustaw();
    html.dataset.cookieBaner = '1';
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(ustaw) : null;
    obs?.observe(el);
    return () => {
      obs?.disconnect();
      delete html.dataset.cookieBaner;
      html.style.removeProperty('--cookie-h');
    };
  }, [pokazany]);

  if (!pokazany) return null;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Informacja o cookies"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white shadow-[0_-2px_12px_rgba(0,0,0,0.06)]"
      // Baner jest `fixed`, więc dopełnienie <body> go nie dotyczy — musi
      // sam odsunąć się o wysokość dolnej nawigacji. --bottom-nav-h wynosi
      // 0 px wszędzie tam, gdzie paska nie ma (wylogowany, desktop, strona
      // ze schowanym paskiem), więc warunek z useAuth/useBottomNavHidden
      // przestał być potrzebny.
      style={{ marginBottom: 'var(--dol-bezpieczny)' }}
    >
      {/* Audit E6: on a phone the banner was ~100 px tall and covered the
          bottom of the page for longer than needed. One short line plus a
          small button keeps it at roughly half that. */}
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2 text-xs sm:text-sm">
        <p className="flex-1 text-slate-600 leading-snug">
          Tylko niezbędne cookies (logowanie), bez śledzenia i reklam.{' '}
          <Link href="/prywatnosc" className="font-medium text-primary-700 underline underline-offset-2">
            Szczegóły
          </Link>
        </p>
        <button
          onClick={dismissCookieConsent}
          className="shrink-0 min-h-9 rounded-lg bg-primary-700 px-4 py-1.5 text-xs font-semibold sm:text-sm text-white transition hover:bg-primary-800 active:scale-95"
        >
          OK
        </button>
      </div>
    </div>
  );
}
