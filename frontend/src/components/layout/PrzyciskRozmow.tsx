'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MessageCircle } from 'lucide-react';
import { clsx } from 'clsx';
import { useLicznikRozmow } from '@/lib/licznikRozmow';
import { withCount } from '@/lib/plural';

/**
 * "Rozmowy" as a chat bubble next to the bell (owner's decision 2026-12-05:
 * the bottom bar gives this slot to Turnieje). Same size, padding and badge
 * geometry as the bell in `NotificationBell`, so the two read as one pair;
 * the badge is pink, because pink always means messages in Bojo.
 */
export default function PrzyciskRozmow() {
  const ile = useLicznikRozmow();
  const pathname = usePathname() ?? '';
  const aktywny = pathname === '/rozmowy' || pathname.startsWith('/rozmowy/');
  return (
    <Link
      href="/rozmowy"
      aria-label={ile > 0 ? `Rozmowy · ${withCount(ile, 'nieprzeczytana wiadomość', 'nieprzeczytane wiadomości', 'nieprzeczytanych wiadomości')}` : 'Rozmowy'}
      aria-current={aktywny ? 'page' : undefined}
      className={clsx(
        'relative p-2 rounded-lg transition-colors hover:bg-slate-100',
        aktywny ? 'text-primary-400' : 'text-slate-500',
      )}
    >
      <MessageCircle className="w-5 h-5" />
      {ile > 0 && (
        <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-extrabold text-[#1a1205] leading-none">
          {ile > 9 ? '9+' : ile}
        </span>
      )}
    </Link>
  );
}
