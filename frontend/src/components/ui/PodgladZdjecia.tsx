'use client';

// POWIĘKSZONE ZDJĘCIE GRACZA (uwaga właściciela z turnieju 2026-11-28:
// „zdjęcie usera klikalne, żeby wyświetlić duże”). Okrągła miniatura 64 px
// nie pozwalała rozpoznać, kto to jest, a w składzie turnieju ludzie się nie
// znają z imienia. To samo zachowanie co podgląd galerii turnieju: warstwa
// nad dolną nawigacją, blokada przewijania, Escape i dotknięcie tła zamykają.
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { WARSTWA } from '@/lib/warstwy';
import { useBlokadaPrzewijania } from '@/lib/blokadaPrzewijania';

/** Awatar z Google przychodzi jako miniatura (`=s96-c`). Do podglądu prosimy
 *  o większą wersję tym samym adresem; inne adresy zostają bez zmian. */
export function duzaWersjaZdjecia(url: string): string {
  return /googleusercontent\.com/.test(url) ? url.replace(/=s\d+(-c)?$/, '=s800-c') : url;
}

export default function PodgladZdjecia({ src, opis, onZamknij }: { src: string | null; opis: string; onZamknij: () => void }) {
  const otwarty = !!src;
  useBlokadaPrzewijania(otwarty);
  useEffect(() => {
    if (!otwarty) return;
    const klawisz = (e: KeyboardEvent) => { if (e.key === 'Escape') onZamknij(); };
    window.addEventListener('keydown', klawisz);
    return () => window.removeEventListener('keydown', klawisz);
  }, [otwarty, onZamknij]);
  if (!src || typeof document === 'undefined') return null;
  // Portal do `body`: strona profilu stoi w kontekście nakładania, w którym
  // nawet `z-[1300]` lądowało pod nagłówkiem (zrzut z 2026-11-30).
  return createPortal(
    <div
      className={`fixed inset-0 ${WARSTWA.modal} flex items-center justify-center bg-black/85 p-4`}
      onClick={onZamknij}
      role="dialog"
      aria-modal="true"
      aria-label={opis}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={duzaWersjaZdjecia(src)} alt={opis} className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
      <button type="button" onClick={onZamknij} aria-label="Zamknij" className="absolute right-4 top-4 rounded-full bg-black/40 p-2 text-white">
        <X className="h-5 w-5" />
      </button>
    </div>,
    document.body,
  );
}
