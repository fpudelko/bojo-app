'use client';

import PoleDaty from '@/components/ui/PoleDaty';
import TimeSelect from '@/components/ui/TimeSelect';
import { dzisLokalnie } from '@/lib/eventDates';

export const CZASY_GRY = [30, 45, 60, 75, 90, 105, 120, 150, 180];

/** HH:MM plus N minutes; null when it would roll past midnight (no end time then). */
export function addMinutes(time: string, minutes: number): string | null {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  if (total >= 24 * 60) return null;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Data + Rozpoczęcie + Czas gry (czas trwania, nie surowa godzina końca —
 * koniec jest zawsze pochodną `time + durationMin`, więc nigdy nie da się tu
 * ustawić końca przed początkiem). Wspólne dla kreatora (`wydarzenia/nowe`)
 * i edycji wydarzenia — edycja miała dotąd osobne pole „Zakończenie”,
 * niezależne od godziny startu.
 */
export default function EventDateTimeField({
  date, setDate,
  time, setTime,
  durationMin, setDurationMin,
  czasWlasny, setCzasWlasny,
  dateError,
  inputCls,
  extraSlot,
}: {
  date: string;
  setDate: (v: string) => void;
  time: string;
  setTime: (v: string) => void;
  durationMin: number;
  setDurationMin: (v: number) => void;
  czasWlasny: boolean;
  setCzasWlasny: (v: boolean) => void;
  dateError?: string;
  inputCls: string;
  extraSlot?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-2 gap-4">
      {/* Data zajmuje pełną szerokość na telefonie, a `extraSlot` stoi POD
          wierszami, nie obok daty. Wciśnięty w połowę 360-pikselowego ekranu
          łamał swój opis na pięć linijek i rozpychał wiersz w pionie — tekst
          reklamował funkcję szerszą niż miejsce, które mu daliśmy. */}
      {/* `data-pole-daty` istnieje WYŁĄCZNIE dla regresji wizualnej —
          `scenariusze.spec.ts` zasłania tym selektorem datę na zrzucie kroku
          pierwszego. Powód: kreator ustawia domyślnie JUTRO, więc ta wartość
          zmienia się z dnia na dzień, a wzorzec zapisany dziś jutro już nie
          pasuje. Zasada „zrzuty obejmują fragmenty bez daty" stoi w nagłówku
          tamtego pliku; ten atrybut pozwala jej dotrzymać bez rezygnowania
          z pełnego zrzutu kroku. */}
      <div data-pole-daty className="col-span-2 sm:col-span-1">
        <label className="block text-sm font-medium text-slate-700 mb-1">Data</label>
        <PoleDaty
          value={date}
          min={dzisLokalnie()}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Data"
          // iOS Safari: natywne pole daty ma własną minimalną szerokość
          // i ignoruje `w-full`, więc wystawało poza ekran (zgłoszone ze
          // zrzutem 2026-12-04). `appearance-none` + `min-w-0` + `block`
          // przywracają mu szerokość rodzica, a wartość wyrównujemy do lewej
          // jak w pozostałych polach (Safari domyślnie ją centruje).
          className={[
            inputCls,
            'min-h-[2.5rem]',
            dateError ? 'border-red-400 ring-1 ring-red-400' : '',
          ].join(' ')}
        />
        {/* DZIEŃ TYGODNIA POD DATĄ. Natywne pole pokazuje samą datę i nigdy
            nie mówi, jaki to dzień — a organizator rezerwuje boisko „na
            czwartek", nie „na 13.08". Podsumowanie przed publikacją łapało tę
            pomyłkę dopiero dwa kroki dalej, a w edycji nie łapie jej nic.
            Ustępuje miejsca komunikatowi błędu: dwie linijki pod jednym polem
            to już szum. */}
        {dateError ? (
          <p data-field-error className="mt-1 text-xs font-medium text-red-600 flex items-center gap-1">
            <span aria-hidden>⚠</span> {dateError}
          </p>
) : null}
        {/* The weekday line under the field is gone (owner, 2026-12-08): the
            field itself now reads „śr., 9 grudnia 2026” (`PoleDaty`), so the
            line only said the date a second time. */}
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Rozpoczęcie</label>
        <TimeSelect value={time} onChange={setTime} />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Czas gry</label>
        {/* Lista zaczyna się od 30 minut, bo nie każdy sport gra 90. Ostatnia
            pozycja przełącza na wpisywanie wprost — treningi i turnieje mają
            czasy, których żadna lista nie odgadnie. */}
        {czasWlasny ? (
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={5}
              max={600}
              step={5}
              value={durationMin}
              onChange={(e) => setDurationMin(Math.max(5, Number(e.target.value) || 0))}
              className={inputCls}
              autoFocus
            />
            <span className="shrink-0 text-sm text-slate-500">min</span>
            <button
              type="button"
              onClick={() => { setCzasWlasny(false); setDurationMin(90); }}
              className="shrink-0 text-xs font-medium text-slate-500 underline hover:text-slate-700"
            >
              z listy
            </button>
          </div>
        ) : (
          <select
            value={CZASY_GRY.includes(durationMin) ? durationMin : 'wlasny'}
            onChange={(e) => {
              if (e.target.value === 'wlasny') { setCzasWlasny(true); return; }
              setDurationMin(Number(e.target.value));
            }}
            className={inputCls}
          >
            {CZASY_GRY.map((m) => (
              <option key={m} value={m}>{m} min</option>
            ))}
            <option value="wlasny">Inny: wpisz…</option>
          </select>
        )}
        {addMinutes(time, durationMin) && (
          <p className="mt-1 text-xs text-slate-500">Koniec o {addMinutes(time, durationMin)}</p>
        )}
      </div>
      {extraSlot && <div className="col-span-2">{extraSlot}</div>}
    </div>
  );
}
