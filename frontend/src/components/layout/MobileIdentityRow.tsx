'use client';

import Link from 'next/link';
import { useAuth, displayName, avatarUrl } from '@/lib/auth';
import NotificationBell from './NotificationBell';
import PrzyciskRozmow from './PrzyciskRozmow';
import PrzyciskAsystenta from '@/components/asystent/PrzyciskAsystenta';
import { SHOW_TURNIEJE } from '@/lib/features';

/**
 * Dzwonek + awatar w jednym wierszu — zastępuje mobilny pasek Header tam,
 * gdzie strona sama pokazuje ten sam zestaw w swoim własnym górnym wierszu
 * (patrz Header.tsx#hideMobileBarForUser). Markup identyczny z mobilnym
 * klastrem Header, żeby nie było wizualnej różnicy między stronami.
 *
 * Zwraca null, gdy nikt nie jest zalogowany — wywołujący może wstawiać
 * bezwarunkowo.
 */
export default function MobileIdentityRow() {
  const { user } = useAuth();
  if (!user) return null;
  const userAvatar = avatarUrl(user);
  return (
    <div className="flex shrink-0 items-center gap-1">
      <PrzyciskAsystenta />
      <NotificationBell />
      {SHOW_TURNIEJE && <PrzyciskRozmow />}
      <Link href="/profil" aria-label="Twój profil" className="shrink-0">
        {userAvatar ? (
          <img src={userAvatar} alt="" className="h-9 w-9 rounded-full object-cover" />
        ) : (
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-700 text-xs font-bold text-white">
            {displayName(user).charAt(0).toUpperCase()}
          </span>
        )}
      </Link>
    </div>
  );
}
