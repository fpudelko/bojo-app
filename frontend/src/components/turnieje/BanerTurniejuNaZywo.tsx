'use client';

// BANER „TURNIEJ NA ŻYWO” (zgłoszenie z turnieju 2026-11-28: „w trakcie
// turnieju wyświetlać go jako baner na górze strony głównej z CTA: grasz?
// dołącz do swojej drużyny”). Zawodnik, który wpisał w telefonie samo
// „bojo.pl” z plakatu na hali, lądował na stronie sprzedażowej bez śladu
// turnieju, który trwał dwa metry od niego.
//
// Pasek pokazuje się tylko, gdy publiczny turniej ma status `trwa` (próby
// pomijamy). Wczytanie po montażu, bez blokowania strony. Zamknięcie pamięta
// się per turniej w `localStorage` (wygoda jednej przeglądarki, nic więcej).
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { getTurniejeNaZywo } from '@/lib/turnieje';
import type { Turniej } from '@/types';

const KLUCZ = (id: string) => `bojo:baner-turnieju-zamkniety:${id}`;

function zamkniety(id: string): boolean {
  try { return localStorage.getItem(KLUCZ(id)) === '1'; } catch { return false; }
}

export default function BanerTurniejuNaZywo() {
  const [turniej, setTurniej] = useState<Turniej | null>(null);

  useEffect(() => {
    let aktualne = true;
    getTurniejeNaZywo()
      .then((lista) => {
        if (!aktualne) return;
        setTurniej(lista.find((t) => !zamkniety(t.id)) ?? null);
      })
      .catch(() => { /* baner jest dodatkiem: bez niego strona działa tak samo */ });
    return () => { aktualne = false; };
  }, []);

  if (!turniej) return null;

  const zamknij = () => {
    try { localStorage.setItem(KLUCZ(turniej.id), '1'); } catch { /* tryb prywatny */ }
    setTurniej(null);
  };

  return (
    <div className="bg-primary-800 text-white">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 text-sm">
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-white" aria-hidden />
        <Link prefetch={false} href={`/turnieje/${turniej.id}?tab=mecze`} className="min-w-0 flex-1">
          <span className="block truncate font-semibold">Na żywo: {turniej.nazwa}</span>
          <span className="block truncate text-xs text-primary-100">Wyniki i tabela na bieżąco</span>
        </Link>
        <Link
          prefetch={false}
          href={`/turnieje/${turniej.id}?tab=druzyny`}
          className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-primary-800"
        >
          Grasz? Twoja drużyna
        </Link>
        <button type="button" onClick={zamknij} aria-label="Zamknij" className="-mr-1 shrink-0 rounded p-1 text-primary-100 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
