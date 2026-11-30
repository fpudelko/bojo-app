'use client';

// ZEGAR, KTÓRY TYKA SAM (2026-11-28, zgłoszenie z turnieju: „w Prowadź czas
// nie leci na żywo”). Panel organizatora odświeża „teraz” co 15 s, bo tyle
// wystarcza terminarzowi i opóźnieniom. Zegar meczu pokazany z tego samego
// „teraz” skakał więc co kwadrans minuty i wyglądał na zatrzymany. Ten
// komponent ma własne „teraz” co sekundę, tylko gdy zegar biegnie; reszta
// panelu nie przerysowuje się co sekundę.
import { useEffect, useState } from 'react';
import type { TurniejMecz } from '@/types';
import { fazaZegara, opisZegara, poCzasiePolowy } from '@/lib/zegarMeczu';

type MeczZegar = Pick<TurniejMecz, 'zegarOd' | 'zegarSekundy' | 'polowa'>;

/** „Teraz” co sekundę, gdy `aktywny`; inaczej stoi (pauza, przerwa). */
export function useTerazCoSekunde(aktywny: boolean): Date {
  const [teraz, setTeraz] = useState(() => new Date());
  useEffect(() => {
    setTeraz(new Date());
    if (!aktywny) return;
    const t = window.setInterval(() => setTeraz(new Date()), 1000);
    return () => window.clearInterval(t);
  }, [aktywny]);
  return teraz;
}

export default function ZegarNaZywo({ mecz, czasMeczuMin, meczWPolowach, className = '' }: {
  mecz: MeczZegar;
  czasMeczuMin: number;
  meczWPolowach: boolean;
  className?: string;
}) {
  const faza = fazaZegara(mecz);
  const teraz = useTerazCoSekunde(faza === 'gra');
  // Po czasie bursztynowy, nie czerwony: informacja dla prowadzącego, nie awaria.
  const poCzasie = poCzasiePolowy(mecz, teraz, czasMeczuMin, meczWPolowach);
  const kolor = poCzasie
    ? 'text-amber-600 dark:text-amber-400'
    : faza === 'gra' ? 'text-ink' : 'text-slate-400';
  // Duży krój zegara tylko dla cyfr. „Za chwilę start” i „Przerwa” w tym
  // rozmiarze rozpychały kartę na dwie linie (zrzut z 2026-11-30).
  const slowa = faza === 'czeka' || faza === 'przerwa';
  return (
    <span
      className={slowa ? 'text-base font-semibold text-slate-500 dark:text-slate-400' : `font-mono font-bold tabular-nums ${kolor} ${className}`}
      role="timer"
      aria-live="off"
    >
      {opisZegara(mecz, teraz, meczWPolowach)}
    </span>
  );
}
