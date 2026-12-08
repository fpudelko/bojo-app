import { Loader2 } from 'lucide-react';
import LinieBoiska from '@/components/home/landing/LinieBoiska';

/**
 * ONE LOADING SCREEN FOR THE APP (2026-12-07, owner: "taki ekran ładowania
 * jak po zalogowaniu, z boiskiem, a nie 0, a potem że jednak jest").
 *
 * The same picture as `/logowanie` while the session settles: faint pitch
 * markings and a spinner. A screen shows it until it has what it needs to be
 * drawn WHOLE, instead of drawing zeros, dots or empty sections that fill in
 * (and push the page down) a moment later. Rule for callers: a part that
 * would change the layout or show a number waits under this screen; a part
 * far below the fold may still arrive later.
 *
 * Server-safe (no hooks), so it also works as a `<Suspense>` fallback.
 */
export default function EkranLadowania({ className = '' }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Ładowanie"
      className={`relative flex min-h-[70vh] flex-1 items-center justify-center overflow-hidden ${className}`}
    >
      <LinieBoiska />
      <Loader2 className="relative h-6 w-6 animate-spin text-slate-400" aria-hidden />
    </div>
  );
}
