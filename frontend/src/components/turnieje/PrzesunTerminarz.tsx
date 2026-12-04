'use client';

// „PRZESUŃ TERMINARZ” (2026-12-04, prośba z próby Lubonia): opóźnij albo
// przyśpiesz wszystkie mecze od wskazanego o N minut, z cofnięciem. Stoi
// w „Prowadź” (nagłówek „Następne do rozegrania”) i w Ustawienia → Terminarz.
// Przy wąskim miejscu sama ikona zegara (`kompakt`).
//
// Ostatnie przesunięcie leży w localStorage, więc „Cofnij” przeżywa
// odświeżenie strony. Liczenie w `lib/przesuniecieTerminarza.ts`.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Undo2, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import { useBlokadaPrzewijania } from '@/lib/blokadaPrzewijania';
import { WARSTWA } from '@/lib/warstwy';
import { chwilaWPolsce } from '@/lib/czasPolski';
import { withCount } from '@/lib/plural';
import {
  cofniecieTerminarza, kluczPrzesuniecia, meczeDoPrzesuniecia, opisMinut, przesuniecieTerminarza,
  type PrzesuniecieTerminarza, type ZapisPrzesuniecia,
} from '@/lib/przesuniecieTerminarza';
import type { TurniejMecz, TurniejPrzerwa } from '@/types';

const MINUTY = [5, 10, 15, 20, 30];

const godzina = (iso: string) => chwilaWPolsce(iso).godzina.slice(0, 5);

function czytajZapis(turniejId: string): ZapisPrzesuniecia | null {
  try {
    const z = JSON.parse(window.localStorage.getItem(kluczPrzesuniecia(turniejId)) ?? 'null') as ZapisPrzesuniecia | null;
    // Cofnięcie ma sens w dniu turnieju, nie tydzień później.
    if (!z || Date.now() - new Date(z.kiedy).getTime() > 12 * 3600_000) return null;
    return z;
  } catch {
    return null;
  }
}

export default function PrzesunTerminarz({
  turniejId, mecze, przerwy, nazwaMeczu, onZastosuj, kompakt = false,
}: {
  turniejId: string;
  mecze: TurniejMecz[];
  /** Przerwy do przesunięcia razem z meczami; pusta lista, gdy osoba nie może ich zmieniać. */
  przerwy: TurniejPrzerwa[];
  nazwaMeczu: (m: TurniejMecz) => string;
  /** Zapisuje zmiany i odświeża dane. Rzuca przy błędzie. */
  onZastosuj: (p: PrzesuniecieTerminarza) => Promise<void>;
  /** Sama ikona zegara, podpis tylko od `sm`. */
  kompakt?: boolean;
}) {
  const [otwarte, setOtwarte] = useState(false);
  const [zapis, setZapis] = useState<ZapisPrzesuniecia | null>(null);
  const [pracuje, setPracuje] = useState(false);
  useEffect(() => { setZapis(czytajZapis(turniejId)); }, [turniejId, otwarte]);

  const cofnij = async () => {
    if (!zapis) return;
    setPracuje(true);
    try {
      await onZastosuj(cofniecieTerminarza(zapis, mecze, przerwy));
      window.localStorage.removeItem(kluczPrzesuniecia(turniejId));
      setZapis(null);
    } finally {
      setPracuje(false);
    }
  };

  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {zapis && (
        <button
          type="button"
          onClick={cofnij}
          disabled={pracuje}
          title={`Cofnij przesunięcie terminarza o ${opisMinut(zapis.minuty)} od M${zapis.odNumeru}`}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          <Undo2 className="h-3.5 w-3.5" aria-hidden /> Cofnij {opisMinut(zapis.minuty)}
        </button>
      )}
      <button
        type="button"
        onClick={() => setOtwarte(true)}
        aria-label="Przesuń terminarz"
        title="Opóźnij albo przyśpiesz terminarz"
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 px-2.5 text-sm font-medium text-ink hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700"
      >
        <Clock className="h-4 w-4" aria-hidden />
        <span className={kompakt ? 'hidden sm:inline' : ''}>Przesuń terminarz</span>
      </button>
      {otwarte && typeof document !== 'undefined' && createPortal(
        <OknoPrzesuniecia
          mecze={mecze}
          przerwy={przerwy}
          nazwaMeczu={nazwaMeczu}
          onZamknij={() => setOtwarte(false)}
          onZastosuj={async (p, odNumeru) => {
            await onZastosuj(p);
            const nowy: ZapisPrzesuniecia = {
              minuty: p.minuty, odNumeru, meczIds: p.mecze.map((m) => m.id), przerwyIds: p.przerwy.map((x) => x.id),
              kiedy: new Date().toISOString(),
            };
            window.localStorage.setItem(kluczPrzesuniecia(turniejId), JSON.stringify(nowy));
            setZapis(nowy);
            setOtwarte(false);
          }}
        />,
        document.body,
      )}
    </span>
  );
}

function OknoPrzesuniecia({ mecze, przerwy, nazwaMeczu, onZamknij, onZastosuj }: {
  mecze: TurniejMecz[];
  przerwy: TurniejPrzerwa[];
  nazwaMeczu: (m: TurniejMecz) => string;
  onZamknij: () => void;
  onZastosuj: (p: PrzesuniecieTerminarza, odNumeru: number) => Promise<void>;
}) {
  useBlokadaPrzewijania(true);
  const kolejka = useMemo(() => meczeDoPrzesuniecia(mecze), [mecze]);
  const [odId, setOdId] = useState(kolejka[0]?.id ?? '');
  const [kierunek, setKierunek] = useState<1 | -1>(1);
  const [minuty, setMinuty] = useState(10);
  const [pracuje, setPracuje] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);

  const od = kolejka.find((m) => m.id === odId);
  const plan = przesuniecieTerminarza(mecze, przerwy, odId, kierunek * minuty);
  const pierwszy = plan.mecze.find((m) => m.id === odId);

  const zastosuj = async () => {
    if (!od || plan.mecze.length === 0) return;
    setPracuje(true);
    setBlad(null);
    try {
      await onZastosuj(plan, od.numer);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się przesunąć terminarza.');
      setPracuje(false);
    }
  };

  const przelacznik = (aktywny: boolean) => [
    'min-h-[40px] flex-1 rounded-lg px-3 text-sm font-medium transition-colors',
    aktywny ? 'bg-white text-ink shadow-sm dark:bg-slate-700' : 'text-slate-500 hover:text-ink dark:text-slate-400',
  ].join(' ');

  return (
    <div
      className={`fixed inset-0 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4 ${WARSTWA.modal}`}
      onClick={onZamknij}
      role="dialog"
      aria-modal="true"
      aria-label="Przesuń terminarz"
    >
      <div
        className="relative w-full max-w-md rounded-t-2xl bg-white p-5 dark:bg-slate-800 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onZamknij}
          aria-label="Zamknij"
          className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
        <h3 className="flex items-center gap-2 pr-6 font-semibold text-ink">
          <Clock className="h-4 w-4 text-slate-500" aria-hidden /> Przesuń terminarz
        </h3>
        {kolejka.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Nie ma już zaplanowanych meczów z godziną.</p>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-900" role="group" aria-label="Kierunek">
              <button type="button" aria-pressed={kierunek === 1} onClick={() => setKierunek(1)} className={przelacznik(kierunek === 1)}>
                Opóźnij
              </button>
              <button type="button" aria-pressed={kierunek === -1} onClick={() => setKierunek(-1)} className={przelacznik(kierunek === -1)}>
                Przyśpiesz
              </button>
            </div>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-ink">Od meczu</span>
              <select
                value={odId}
                onChange={(e) => setOdId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-ink dark:border-slate-600 dark:bg-slate-700"
              >
                {kolejka.map((m) => (
                  <option key={m.id} value={m.id}>
                    {godzina(m.zaplanowanyAt!)} · M{m.numer} · {nazwaMeczu(m)}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <span className="mb-1 block text-sm font-medium text-ink">O ile minut</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {MINUTY.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={minuty === n}
                    onClick={() => setMinuty(n)}
                    className={`min-h-[40px] min-w-[3rem] rounded-xl border px-3 text-sm font-medium ${
                      minuty === n
                        ? 'border-primary-600 bg-primary-50 text-primary-800 dark:bg-primary-950/40 dark:text-primary-200'
                        : 'border-slate-300 text-ink hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={240}
                  aria-label="Inna liczba minut"
                  value={minuty}
                  onChange={(e) => setMinuty(Math.max(0, Math.min(240, Math.round(Number(e.target.value) || 0))))}
                  className="min-h-[40px] w-20 rounded-xl border border-slate-300 bg-white px-2 text-center text-sm text-ink dark:border-slate-600 dark:bg-slate-700"
                />
              </div>
            </div>

            {od && pierwszy && (
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
                M{od.numer}: {godzina(od.zaplanowanyAt!)} → <b>{godzina(pierwszy.zaplanowanyAt)}</b>.{' '}
                Przesunie się {withCount(plan.mecze.length, 'mecz', 'mecze', 'meczów')}
                {plan.przerwy.length > 0 && <> i {withCount(plan.przerwy.length, 'przerwa', 'przerwy', 'przerw')}</>}, każdy o {opisMinut(plan.minuty)}.
                Mecze w trakcie i rozegrane zostają.
              </p>
            )}
            {blad && <p className="text-sm text-red-600">{blad}</p>}

            <div className="flex gap-2">
              <Button variant="outline" className="min-h-[44px] flex-1" onClick={onZamknij} disabled={pracuje}>Anuluj</Button>
              <Button className="min-h-[44px] flex-1" onClick={zastosuj} disabled={pracuje || plan.mecze.length === 0}>
                {pracuje ? 'Przesuwam…' : kierunek === 1 ? `Opóźnij o ${minuty} min` : `Przyśpiesz o ${minuty} min`}
              </Button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Po przesunięciu obok przycisku pojawi się „Cofnij”.</p>
          </div>
        )}
      </div>
    </div>
  );
}
