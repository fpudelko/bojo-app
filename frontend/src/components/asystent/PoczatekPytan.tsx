import { MapPin, Repeat, Trophy, UserMinus, Users, Wallet, type LucideIcon } from 'lucide-react';

/** A situation somebody is in, and what they will learn. Every promise in
 *  `opis` has to be covered by `docs/llm-context.md`: that is all the
 *  assistant knows. A tap sends the question. */
const PYTANIA: { ikona: LucideIcon; pytanie: string; opis: string }[] = [
  { ikona: Users, pytanie: 'Jak zebrać skład bez pisania do każdego?', opis: 'Jeden link, limit miejsc i zapisy bez konta' },
  { ikona: UserMinus, pytanie: 'Ktoś się wypisał. Co teraz?', opis: 'Lista rezerwowa i zwolnione miejsce' },
  { ikona: Wallet, pytanie: 'Jak pilnować, kto zapłacił za boisko?', opis: 'Podział kosztów, BLIK, gotówka, karty sportowe' },
  { ikona: Repeat, pytanie: 'Gramy co tydzień. Jak to sobie ułatwić?', opis: 'Stała ekipa, jej mecze, rozmowa i statystyki' },
  { ikona: Trophy, pytanie: 'Jak poprowadzić turniej?', opis: 'Zapisy drużyn, terminarz, tabela i wyniki na żywo' },
  { ikona: MapPin, pytanie: 'Szukam gry w okolicy. Od czego zacząć?', opis: 'Otwarte mecze, mapa boisk i alert o nowych' },
];

/** Opening screen behind the question mark. */
export default function PoczatekPytan({ onZapytaj }: { onZapytaj: (pytanie: string) => void }) {
  return (
    <div data-poczatek-pytan>
      <p className="text-lg font-semibold leading-snug text-white">W czym pomóc?</p>
      <p className="mt-1.5 text-[15px] leading-relaxed text-slate-700">Wybierz temat albo zapytaj po swojemu. Powiem, co kliknąć i co się stanie.</p>
      <ul className="mt-4 divide-y divide-slate-700 border-y border-slate-700">
        {PYTANIA.map(({ ikona: Ikona, pytanie, opis }) => (
          <li key={pytanie}>
            <button
              type="button"
              onClick={() => onZapytaj(pytanie)}
              className="group flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left"
            >
              <Ikona className="h-5 w-5 shrink-0 text-accent-500" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug text-white group-hover:text-accent-500">{pytanie}</span>
                <span className="mt-0.5 block text-sm leading-snug text-slate-500">{opis}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
