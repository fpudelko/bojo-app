'use client';

// Strzelcy NA GÓRZE zakładki tabel (uwaga po XIV Mikołajkowym Turnieju,
// 2026-12-14: „nie widzieliśmy na bieżąco tabeli strzelców”). Pełna
// klasyfikacja stała wyłącznie na dole zakładki Mecze, pod całym terminarzem,
// czyli tam, gdzie nikt nie przewija. Tu: pierwsza trójka i rozwinięcie.
import { useState } from 'react';
import Klasyfikacja from '@/components/turnieje/Klasyfikacja';
import type { WpisKlasyfikacji } from '@/types';

const NA_START = 3;

export default function LiderzyStrzelcow({ wpisy, naglowek, kolumna }: {
  /** Posortowane `posortujKlasyfikacje(…, 'gole')`. */
  wpisy: readonly WpisKlasyfikacji[];
  naglowek: string;
  kolumna: string;
}) {
  const [wszyscy, setWszyscy] = useState(false);
  const zGolami = wpisy.filter((w) => w.gole > 0);
  if (zGolami.length === 0) return null;
  return (
    <section
      aria-label={naglowek}
      className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-3"
      data-liderzy-strzelcow
    >
      <h2 className="mb-1 px-2 font-display text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        👟 {naglowek}
      </h2>
      <Klasyfikacja
        wpisy={zGolami}
        klucz="gole"
        etykietaKolumny={kolumna}
        pusteMiejsce=""
        limit={wszyscy ? 50 : NA_START}
      />
      {zGolami.length > NA_START && (
        <button
          type="button"
          onClick={() => setWszyscy((w) => !w)}
          className="mt-1 px-2 text-sm font-medium text-primary-600 dark:text-primary-300"
        >
          {wszyscy ? 'Zwiń' : `Pokaż wszystkich (${Math.min(zGolami.length, 50)})`}
        </button>
      )}
    </section>
  );
}
