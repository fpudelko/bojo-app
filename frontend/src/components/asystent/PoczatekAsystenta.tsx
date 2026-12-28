import { CalendarPlus, HelpCircle, ShieldCheck, Trophy } from 'lucide-react';
import KartaGotowe from './KartaGotowe';

const ZLECENIA = [
  { Ikona: CalendarPlus, tytul: 'Utwórz mecz', opis: 'Wystarczy, że podasz kiedy i gdzie', tresc: 'Utwórz mecz' },
  { Ikona: Trophy, tytul: 'Utwórz turniej', opis: 'Z rozmowy albo z ogłoszenia', tresc: 'Utwórz turniej' },
  { Ikona: HelpCircle, tytul: 'Podpowiedz, jak coś zrobić', opis: 'Krok po kroku, gdzie co kliknąć', tresc: 'Podpowiedz mi, jak coś zrobić w Bojo' },
];

/** Opening screen: things to hand over, not a greeting to answer. The example
 *  shows the whole deal at a glance, including who has the last word. */
export default function PoczatekAsystenta({ onZlec }: { onZlec: (tresc: string) => void }) {
  return (
    <div className="space-y-5" data-poczatek-asystenta>
      <ul className="space-y-2">
        {ZLECENIA.map(({ Ikona, tytul, opis, tresc }) => (
          <li key={tytul}>
            <button
              type="button"
              onClick={() => onZlec(tresc)}
              className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-slate-600 px-4 py-2 text-left transition-colors hover:border-accent-500"
            >
              <Ikona className="h-5 w-5 shrink-0 text-accent-500" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-white">{tytul}</span>
                <span className="block text-sm text-slate-500">{opis}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div>
        <p className="mb-2 text-sm font-semibold text-white">Tak to działa</p>
        <div className="space-y-2" aria-hidden="true">
          <p className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-primary-700 px-3.5 py-2 text-sm text-white">
            Piłka w czwartek o 20, orlik na Rolnej, 14 osób, po 15 zł
          </p>
          <KartaGotowe tytul="Piłka nożna" wiersze={['Czwartek, 20:00, Orlik Rolna', '14 miejsc, 15 zł od osoby']} />
        </div>
        <p className="mt-2 flex items-start gap-2 text-sm text-slate-700">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary-400" />
          <span>Ja przygotowuję, Ty zatwierdzasz. Bez Twojego kliknięcia nic nie powstanie i nic się nie zmieni.</span>
        </p>
      </div>
    </div>
  );
}
