'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { LogoIcon } from '@/components/Logo';
import { useAuth } from '@/lib/auth';

/**
 * Screen title row from the direction-A mockups (2026-12-04): big display
 * title on the left, the screen's own actions on the right. On a phone it
 * replaces the site bar, which `Header` no longer shows to signed-in users.
 * From `md:` the desktop top nav carries the logo, so the title just sits
 * at the top of the content.
 *
 * 20 px on a phone, not 28: next to the logo, three icons and the avatar
 * "Turnieje i ligi" has to fit one line at 360 px.
 */
export default function TytulEkranu({ tytul, prawo, podtytul, className = '' }: {
  tytul: string;
  prawo?: ReactNode;
  podtytul?: ReactNode;
  className?: string;
}) {
  const { user, loading } = useAuth();
  return (
    <div className={`flex min-h-[64px] items-center gap-2 pt-2 md:gap-3 ${className}`}>
      {!loading && user && (
        <Link href="/" aria-label="Bojo, strona główna" className="shrink-0 md:hidden">
          <LogoIcon size={44} className="rounded-[11px]" />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-xl font-extrabold leading-tight tracking-[-0.02em] text-white md:text-4xl">
          {tytul}
        </h1>
        {podtytul && <div className="mt-0.5 text-sm text-slate-400">{podtytul}</div>}
      </div>
      {prawo && <div className="flex shrink-0 items-center gap-2">{prawo}</div>}
    </div>
  );
}
