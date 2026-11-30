'use client';

// TABLICA NA TELEWIZOR (uwaga z turnieju 2026-11-28: „panel z przyciskiem
// znajdź urządzenia w pobliżu, info, że najlepiej ta sama sieć WiFi”).
//
// Strona nie umie sama przeszukać sieci w poszukiwaniu telewizorów: żadna
// przeglądarka nie daje takiego dostępu. Realne są trzy drogi i to okno
// pokazuje je wprost, zamiast obiecywać „znajdź”:
//   1. Chrome z Chromecastem albo Android TV: `PresentationRequest` otwiera
//      systemowe okno „Przesyłaj” z listą urządzeń w tej samej sieci WiFi.
//      Przycisk pokazuje się tylko tam, gdzie przeglądarka to umie.
//   2. Smart TV z przeglądarką: krótki adres `bojo.pl/tv`, łatwy do wpisania
//      pilotem, prowadzi do listy trwających turniejów.
//   3. Laptop przez HDMI: pełny ekran (F11).
import { useEffect, useState } from 'react';
import { MonitorUp, X } from 'lucide-react';
import { WARSTWA } from '@/lib/warstwy';

type ZPrezentacja = typeof globalThis & {
  PresentationRequest?: new (urls: string[]) => { start: () => Promise<unknown> };
};

export default function OknoNaTelewizor({ adresTablicy, onZamknij }: { adresTablicy: string; onZamknij: () => void }) {
  const [przesylanie, setPrzesylanie] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  useEffect(() => { setPrzesylanie(typeof (globalThis as ZPrezentacja).PresentationRequest === 'function'); }, []);

  const przeslij = async () => {
    setBlad(null);
    const Req = (globalThis as ZPrezentacja).PresentationRequest;
    if (!Req) return;
    try {
      await new Req([adresTablicy]).start();
    } catch (e) {
      // Zamknięcie okna wyboru urządzenia to `AbortError`: nie błąd.
      if (e instanceof Error && e.name !== 'AbortError' && e.name !== 'NotAllowedError') {
        setBlad('Nie udało się przesłać. Sprawdź, czy telewizor jest w tej samej sieci WiFi.');
      }
    }
  };

  const krok = 'rounded-xl bg-slate-50 p-3 dark:bg-slate-700/50';
  return (
    <div className={`fixed inset-0 ${WARSTWA.modal} flex items-center justify-center bg-black/60 p-4`} onClick={onZamknij} role="dialog" aria-modal="true" aria-label="Tablica na telewizorze">
      <div className="relative w-full max-w-md rounded-2xl bg-white p-5 text-left text-slate-700 shadow-xl dark:bg-slate-800 dark:text-slate-200" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onZamknij} aria-label="Zamknij" className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
          <X className="h-4 w-4" />
        </button>
        <h2 className="pr-6 text-base font-semibold text-slate-900 dark:text-white">Tablica na telewizorze</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Najlepiej, gdy telefon albo laptop i telewizor są w tej samej sieci WiFi.</p>
        <div className="mt-4 space-y-2.5 text-sm">
          {przesylanie && (
            <div className={krok}>
              <p className="font-medium text-slate-900 dark:text-white">Chromecast, Android TV</p>
              <button type="button" onClick={przeslij} className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800">
                <MonitorUp className="h-4 w-4" aria-hidden /> Znajdź telewizor i przesyłaj
              </button>
              {blad && <p className="mt-2 text-xs text-red-600">{blad}</p>}
            </div>
          )}
          <div className={krok}>
            <p className="font-medium text-slate-900 dark:text-white">Telewizor z przeglądarką</p>
            <p className="mt-0.5">Wpisz pilotem <span className="font-mono font-semibold">bojo.pl/tv</span> i wybierz turniej.</p>
          </div>
          <div className={krok}>
            <p className="font-medium text-slate-900 dark:text-white">Laptop przez HDMI</p>
            <p className="mt-0.5">Otwórz tę tablicę na laptopie podłączonym do telewizora i naciśnij F11 (pełny ekran).</p>
          </div>
          {!przesylanie && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Przesyłanie na Chromecast działa w przeglądarce Chrome. W tej przeglądarce skorzystaj z adresu albo kabla.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
