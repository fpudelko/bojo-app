import { useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LogoIcon } from '@/components/Logo';
import { ADRES_STRONY, WARIANT_TESTOWY } from './stale';
import { adresAktualizacji } from './wersja';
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

/** Covers everything: an app this old would only show errors. */
export function ZaStaraWersja() {
  const [sklep, setSklep] = useState<string | null>(null);
  useEffect(() => {
    const system = Capacitor.getPlatform();
    if (WARIANT_TESTOWY || (system !== 'ios' && system !== 'android')) return;
    void App.getInfo().then((i) => adresAktualizacji(system, i.version)).then(setSklep);
  }, []);
  if (!sklep) return null;
  return (
    <div role="alertdialog" aria-modal="true" aria-label="Zaktualizuj Bojo" className="fixed inset-0 z-[1400] flex flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <LogoIcon size={64} />
      <h1 className="font-display text-2xl font-bold text-white">Zaktualizuj Bojo</h1>
      <p className="text-base text-slate-300">Ta wersja już nie działa. Aktualizacja trwa chwilę.</p>
      <button type="button" onClick={() => void otworzNaZewnatrz(sklep)} className="min-h-[56px] w-full max-w-xs rounded-[14px] bg-accent-500 text-base font-semibold text-[#1a1205]">
        Otwórz sklep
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
