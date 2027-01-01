import { useEffect } from 'react';
import { LogoIcon } from '@/components/Logo';
import { ADRES_STRONY } from './stale';
import { otworzNaZewnatrz } from './zewnetrzne';

export function Ladowanie() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas" role="status" aria-label="Wczytywanie">
      <LogoIcon size={64} className="animate-pulse" />
    </div>
  );
}

/** An address the app has no screen for, e.g. a city page from an old chat. */
export function PozaAplikacja({ sciezka }: { sciezka: string }) {
  const adres = ADRES_STRONY + sciezka;
  useEffect(() => { void otworzNaZewnatrz(adres); }, [adres]);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <p className="text-base text-slate-300">Ta strona otwiera się w przeglądarce.</p>
      <button type="button" onClick={() => void otworzNaZewnatrz(adres)} className="min-h-[48px] rounded-xl bg-accent-500 px-5 font-semibold text-[#1a1205]">
        Otwórz bojo.pl
      </button>
      <button type="button" onClick={() => { window.location.href = '/'; }} className="min-h-[44px] text-sm font-semibold text-primary-300">
        Wróć do aplikacji
      </button>
    </div>
  );
}

export function BrakSieci() {
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[1300] bg-slate-700 px-4 pb-2 text-center text-sm text-white" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.5rem)' }}>
      Brak internetu. Dane mogą być nieaktualne.
    </div>
  );
}
