'use client';

// "UDOSTĘPNIJ" WITH THE QR INSIDE (audit of the first visit, 2026-12-10):
// the QR next to the tournament name took a third of the header for a guest,
// who came from a link and has nobody to show a code to. The guest finds it
// here, one tap deeper; managers keep it next to the name (RamkaTurnieju),
// because at the venue they show it all day.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Link2, QrCode, Share2 } from 'lucide-react';
import { linkDoTurnieju } from '@/lib/turniejShare';
import { useLinkPubliczny } from '@/lib/useLinkPubliczny';
import { useToast } from '@/lib/toast';
import OknoKodowTurnieju from '@/components/turnieje/OknoKodowTurnieju';
import type { Turniej } from '@/types';

export default function UdostepnijTurniej({ turniej, adres, userId, zarzadzaDruzynami, onWyslijLink }: {
  turniej: Turniej;
  adres: string;
  userId?: string;
  zarzadzaDruzynami: boolean;
  onWyslijLink: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [qr, setQr] = useState(false);
  const ramka = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const publiczny = useLinkPubliczny(turniej, adres);

  // Plain copy next to the share sheet (owner, 2026-12-10): on a phone the
  // share sheet is a detour when the link is going to a chat already open.
  const kopiuj = async (link: string) => {
    setMenu(false);
    try {
      await navigator.clipboard.writeText(link);
      toast('Link skopiowany');
    } catch {
      toast('Nie udało się skopiować', 'error');
    }
  };

  // Close on a tap outside and on Escape, like any small menu.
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
    <div ref={ramka} className="relative -mr-1.5 shrink-0">
      <button
        type="button"
        onClick={() => setMenu((m) => !m)}
        aria-label="Udostępnij"
        aria-expanded={menu}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-700 text-primary-600"
      >
        <Share2 className="h-4 w-4" />
      </button>
      {menu && (
        <div role="menu" className="absolute right-0 top-12 z-30 w-64 rounded-2xl border border-slate-700 bg-slate-800 p-1.5 shadow-xl">
          <button type="button" role="menuitem" className={pozycja} onClick={() => { setMenu(false); onWyslijLink(); }}>
            <Link2 className="h-4 w-4 text-primary-600" aria-hidden /> Wyślij link
          </button>
          <button type="button" role="menuitem" className={pozycja} onClick={() => void kopiuj(publiczny.link)}>
            <Copy className="h-4 w-4 text-primary-600" aria-hidden /> Kopiuj link
          </button>
          {/* Dwa wiersze wyżej prowadzą na wspólną stronę imprezy; link do
              jednej kategorii zostaje dla trenera tej kategorii. */}
          {publiczny.cykl && (
            <button type="button" role="menuitem" className={pozycja} onClick={() => void kopiuj(linkDoTurnieju(adres, undefined, turniej.format))}>
              <Copy className="h-4 w-4 text-primary-600" aria-hidden /> Kopiuj link do kategorii
            </button>
          )}
          <button type="button" role="menuitem" className={pozycja} onClick={() => { setMenu(false); setQr(true); }}>
            <QrCode className="h-4 w-4 text-primary-600" aria-hidden /> Pokaż kod QR
          </button>
        </div>
      )}
      {qr && createPortal(
        <OknoKodowTurnieju
          turniej={turniej}
          adres={adres}
          userId={userId}
          zarzadzaDruzynami={zarzadzaDruzynami}
          onZamknij={() => setQr(false)}
        />,
        document.body,
      )}
    </div>
  );
}
