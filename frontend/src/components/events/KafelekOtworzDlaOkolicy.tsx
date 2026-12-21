'use client';

import { Loader2, Radar } from 'lucide-react';
import { withCount } from '@/lib/plural';

/**
 * „Otwórz dla okolicy" jako OSOBNY kafelek z jednym zdaniem wyjaśnienia
 * (decyzja właściciela 2026-12-13). Jako czwarty przycisk w karcie „Zaproś"
 * stał w jednym rzędzie z „Kopiuj" i „Zaproś z grupy", choć robi coś innego
 * rodzaju: nie wysyła linku nikomu, tylko zmienia widoczność meczu. Bez opisu
 * nie było wiadomo, co się stanie po dotknięciu.
 *
 * Pytanie z konsekwencjami zostaje w `EventDetailClient` (`handleOtworzDlaOkolicy`),
 * bo to zmiana widoczności; kafelek tylko je wywołuje.
 */
export default function KafelekOtworzDlaOkolicy(
  { onOtworz, busy = false, brakuje }: { onOtworz: () => void; busy?: boolean; brakuje?: number },
) {
  return (
    <div
      data-otworz-dla-okolicy
      className="flex items-center gap-3 rounded-[16px] border border-slate-700 bg-slate-800 px-4 py-3"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-700/30 text-primary-300">
        <Radar className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        {/* Lovable review 2026-12-21: the tile did not say how many were
            missing, so the organiser had to count the squad to judge it. */}
        <p className="text-sm font-semibold text-white">
          {brakuje && brakuje > 0
            ? `Brakuje ${withCount(brakuje, 'osoby', 'osób', 'osób')}?`
            : 'Brakuje ludzi?'}
        </p>
        <p className="text-xs text-slate-400">
          Pokaż mecz na publicznej liście. Dołączyć mogą gracze z okolicy.
        </p>
      </div>
      <button
        type="button"
        onClick={onOtworz}
        disabled={busy}
        className="flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-slate-600 px-3 text-xs font-semibold text-slate-200 transition hover:bg-white/5 active:scale-95 disabled:opacity-50"
      >
        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
        Zmień na publiczny
      </button>
    </div>
  );
}
