import KartaGotowe from './KartaGotowe';

/** Opening screen under the plus: one sentence, the example says the rest
 *  (what to write, and that nothing happens before the click). It steps aside
 *  while the person types on a phone. */
export default function PoczatekAsystenta({ zPrzykladem }: { zPrzykladem: boolean }) {
  return (
    <div data-poczatek-asystenta>
      <p className="text-lg font-semibold leading-snug text-white">
        Podaj szczegóły, ja go utworzę.
      </p>

      {zPrzykladem && (
        <div className="mt-5" data-przyklad-asystenta>
          <p className="mb-2 text-sm font-semibold text-slate-500">Przykład</p>
          <div
            role="img"
            aria-label="Wiadomość: piłka w czwartek o 20, orlik na Rolnej, 14 osób, po 15 zł. Wynik: gotowy mecz z przyciskiem Utwórz mecz."
            className="w-4/5 max-w-[300px] space-y-2 rounded-2xl border border-dashed border-slate-600 p-3"
          >
            <p className="ml-auto w-fit max-w-[90%] rounded-xl rounded-br-sm bg-primary-700 px-3 py-2 text-[13px] leading-snug text-white">
              Piłka w czwartek o 20, orlik na Rolnej, 14 osób, po 15 zł
            </p>
            <KartaGotowe tytul="Piłka nożna" wiersze={['Czwartek, 20:00, Orlik Rolna', '14 miejsc, 15 zł od osoby', 'Prywatny, tylko z linku']} przycisk="Utwórz mecz" />
          </div>
        </div>
      )}
    </div>
  );
}
