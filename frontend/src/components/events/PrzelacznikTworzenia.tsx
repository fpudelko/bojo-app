'use client';

import Link from 'next/link';
import { clsx } from 'clsx';

/**
 * "Mecz | Sparing | Turniej" at the top of both creators (Jachu's idea, 2026-12-05):
 * the centre "+" opens the match creator straight away, so creating a match
 * costs no extra tap, and a tournament is one switch away. Links, not state:
 * the creators are separate routes with their own forms.
 */
export default function PrzelacznikTworzenia({ aktywny }: { aktywny: 'mecz' | 'sparing' | 'turniej' }) {
  const opcje = [
    { klucz: 'mecz', etykieta: 'Mecz', href: '/wydarzenia/nowe' },
    { klucz: 'sparing', etykieta: 'Sparing', href: '/sparingi/nowy' },
    { klucz: 'turniej', etykieta: 'Turniej', href: '/turnieje/nowe' },
  ] as const;
  return (
    <nav aria-label="Co tworzysz" className="mb-5 grid grid-cols-3 gap-1 rounded-[14px] bg-slate-800 p-1">
      {opcje.map((o) => (
        <Link
          key={o.klucz}
          href={o.href}
          replace
          aria-current={o.klucz === aktywny ? 'page' : undefined}
          className={clsx(
            'flex min-h-[44px] items-center justify-center rounded-[10px] text-[15px] font-semibold transition-colors',
            o.klucz === aktywny ? 'bg-primary-700 text-white' : 'text-slate-300 hover:text-white',
          )}
        >
          {o.etykieta}
        </Link>
      ))}
    </nav>
  );
}
