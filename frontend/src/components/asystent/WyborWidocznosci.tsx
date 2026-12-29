import { Globe, Lock } from 'lucide-react';

const OPCJE = {
  mecz: [
    { publiczny: false, Ikona: Lock, tytul: 'Prywatny', opis: 'Tylko dla osób, którym wyślesz link' },
    { publiczny: true, Ikona: Globe, tytul: 'Publiczny', opis: 'Każdy znajdzie go w Bojo i może się zapisać' },
  ],
  sparing: [
    { publiczny: false, Ikona: Lock, tytul: 'Prywatny', opis: 'Tylko dla drużyn, którym wyślesz link' },
    { publiczny: true, Ikona: Globe, tytul: 'Publiczny', opis: 'Każda drużyna znajdzie go w Bojo i może się zgłosić' },
  ],
  turniej: [
    { publiczny: false, Ikona: Lock, tytul: 'Prywatny', opis: 'Tylko dla osób, którym wyślesz link' },
    { publiczny: true, Ikona: Globe, tytul: 'Publiczny', opis: 'Każdy znajdzie go w Bojo i może zgłosić drużynę' },
  ],
};

const NAZWA = { mecz: 'Mecz', sparing: 'Sparing', turniej: 'Turniej' };

/** Asked by the app, not by the model, so it can never be skipped or guessed:
 *  a private match shown to the whole town cannot be taken back. */
export default function WyborWidocznosci({ rodzaj, ekipa, onWybierz }: {
  rodzaj: keyof typeof OPCJE;
  /** Name of the squad the match belongs to: its members see it anyway. */
  ekipa?: string;
  onWybierz: (publiczny: boolean) => void;
}) {
  return (
    <div className="space-y-2" data-wybor-widocznosci>
      <p className="text-sm font-semibold text-white">{NAZWA[rodzaj]} prywatny czy publiczny?</p>
      {OPCJE[rodzaj].map(({ publiczny, Ikona, tytul, opis }) => (
        <button
          key={tytul}
          type="button"
          onClick={() => onWybierz(publiczny)}
          className="flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-slate-600 px-3 py-2 text-left transition-colors hover:border-accent-500"
        >
          <Ikona className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">{tytul}</span>
            <span className="block text-xs text-slate-500">{ekipa && !publiczny ? `Tylko dla ekipy ${ekipa} i osób z linkiem` : opis}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
