'use client';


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
  // Since 2026-12-04 the Header bar (logo, bell, avatar) is visible on every
  // screen, so this row would only duplicate it. Kept as a no-op so the pages
  // that mount it keep their layout; remove call sites when convenient.
  return null;
}
