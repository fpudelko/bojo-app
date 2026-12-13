// Forma drużyny: ostatnie mecze jako kwadraciki W/R/P (`formaDruzyn()`
// w `lib/turniejTabela.ts`). Kolory jak w serwisach wynikowych: zielony
// wygrana, szary remis, czerwony porażka. Czerwień jest tu uczciwa: porażka
// to wynik, który poszedł źle, a nie stan aplikacji.
import type { WynikFormy } from '@/lib/turniejTabela';

const STYL: Record<WynikFormy, string> = {
  W: 'bg-primary-600 text-white',
  R: 'bg-slate-500 text-white',
  P: 'bg-red-600 text-white',
};
const OPIS: Record<WynikFormy, string> = { W: 'wygrana', R: 'remis', P: 'porażka' };

export default function FormaDruzyny({ forma, rozmiar = 'maly' }: { forma: readonly WynikFormy[]; rozmiar?: 'maly' | 'duzy' }) {
  if (forma.length === 0) return null;
  const kafel = rozmiar === 'duzy' ? 'h-6 w-6 text-[11px]' : 'h-4 w-4 text-[9px]';
  return (
    <span
      className="inline-flex items-center gap-0.5 align-middle"
      data-forma-druzyny
      role="img"
      aria-label={`Forma, od najstarszego: ${forma.map((w) => OPIS[w]).join(', ')}`}
    >
      {forma.map((w, i) => (
        <span key={i} aria-hidden className={`flex ${kafel} items-center justify-center rounded-[3px] font-bold leading-none ${STYL[w]}`}>
          {w}
        </span>
      ))}
    </span>
  );
}
