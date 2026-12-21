'use client';

// "DO KALENDARZA" WITH A CHOICE (owner, 2026-12-21). One tap used to download
// an `.ics` file, which an iPhone always opens in Apple Calendar: someone who
// keeps everything in Google had no way in. Now the button opens a small menu:
// Google Calendar (pre-filled link) or the `.ics` file (Apple, Outlook, any
// other). The button itself is filled, like "Nawiguj" next to it: as a dark
// tile with a grey icon it looked disabled.
import { useEffect, useRef, useState } from 'react';
import { CalendarPlus, Download } from 'lucide-react';

/** `podpis` + `klasa`: a labelled button for confirmation screens ("Do
 *  kalendarza" next to another button); without them the round icon of the
 *  "Kiedy i gdzie" card. The menu is the same in both. */
export default function PrzyciskKalendarza({ onGoogle, onPlik, podpis, klasa }: {
  onGoogle: () => void;
  onPlik: () => void;
  podpis?: string;
  klasa?: string;
}) {
  const [menu, setMenu] = useState(false);
  const ramka = useRef<HTMLDivElement>(null);

  // Close on a tap outside and on Escape, like `UdostepnijTurniej`.
  useEffect(() => {
    if (!menu) return;
    const klik = (e: PointerEvent) => { if (!ramka.current?.contains(e.target as Node)) setMenu(false); };
    const klawisz = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('pointerdown', klik);
    document.addEventListener('keydown', klawisz);
    return () => { document.removeEventListener('pointerdown', klik); document.removeEventListener('keydown', klawisz); };
  }, [menu]);

  const pozycja = 'flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold text-white hover:bg-slate-700';
  return (
    <div ref={ramka} className={podpis ? 'relative' : 'relative -mr-1 shrink-0'}>
      <button
        type="button"
        onClick={() => setMenu((m) => !m)}
        aria-label={podpis ? undefined : 'Dodaj mecz do kalendarza'}
        aria-expanded={menu}
        title="Dodaj do kalendarza"
        className={klasa ?? 'inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary-700 text-white transition hover:bg-primary-600 active:scale-95'}
      >
        <CalendarPlus className={podpis ? 'h-4 w-4 shrink-0' : 'h-[18px] w-[18px]'} strokeWidth={podpis ? 2 : 2.25} />
        {podpis}
      </button>
      {menu && (
        <div role="menu" className="absolute right-0 top-12 z-30 w-60 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-700 bg-slate-800 p-1.5 shadow-xl">
          <button type="button" role="menuitem" className={pozycja} onClick={() => { setMenu(false); onGoogle(); }}>
            <CalendarPlus className="h-4 w-4 shrink-0 text-primary-600" aria-hidden /> Kalendarz Google
          </button>
          <button type="button" role="menuitem" className={pozycja} onClick={() => { setMenu(false); onPlik(); }}>
            <Download className="h-4 w-4 shrink-0 text-primary-600" aria-hidden /> Apple, Outlook (plik .ics)
          </button>
        </div>
      )}
    </div>
  );
}
