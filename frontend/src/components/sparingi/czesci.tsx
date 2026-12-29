'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import Header from '@/components/layout/Header';
import { useAuth } from '@/lib/auth';
import { useBlokadaPrzewijania } from '@/lib/blokadaPrzewijania';
import { getMyGroups } from '@/lib/groups';
import { mojTelefon, przygotujTelefon, zapiszMojTelefon } from '@/lib/telefon';
import { usePotwierdzenieNumeru } from '@/components/events/PotwierdzNumer';
import { WARSTWA } from '@/lib/warstwy';

export const POLE = 'w-full rounded-[14px] border border-slate-700 bg-slate-800 px-3.5 py-3 text-[16px] font-normal text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500';
export const ETYKIETA = 'flex flex-col gap-1.5 text-[15px] font-semibold text-slate-200';
export const GLOWNY = 'flex min-h-[56px] items-center justify-center gap-2 rounded-[14px] bg-accent-500 px-6 text-[17px] font-bold text-[#1a1205] transition hover:bg-accent-400 disabled:opacity-40';
export const DRUGI = 'flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-white/10 px-5 text-[15px] font-semibold text-white transition hover:bg-white/15 disabled:opacity-40';

export function Pigulka({ zaznaczona, onClick, children }: { zaznaczona: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={zaznaczona}
      onClick={onClick}
      className={`min-h-[44px] max-w-full truncate rounded-full border px-4 text-sm font-semibold ${zaznaczona ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-700 text-slate-200'}`}
    >
      {children}
    </button>
  );
}

/** Bottom sheet on the phone, centred card from sm. */
export function Okno({ tytul, zamknij, children }: { tytul: string; zamknij: () => void; children: ReactNode }) {
  useBlokadaPrzewijania(true);
  return (
    <div className={`fixed inset-0 ${WARSTWA.modal} flex items-end justify-center bg-black/60 sm:items-center`} onClick={zamknij}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tytul}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full flex-col gap-4 overflow-y-auto rounded-t-[24px] border border-slate-700 bg-slate-900 p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-white sm:max-w-lg sm:rounded-[24px]"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[26px] font-extrabold leading-tight">{tytul}</h2>
          <button type="button" onClick={zamknij} aria-label="Zamknij" className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Team name. An existing ekipa is only a shortcut that fills the field in. */
export function PoleDruzyny({ nazwa, ustaw }: { nazwa: string; ustaw: (s: string) => void }) {
  const { user } = useAuth();
  const [ekipy, setEkipy] = useState<string[]>([]);
  useEffect(() => {
    if (!user) return;
    let aktualne = true;
    getMyGroups(user.id).then((g) => { if (aktualne) setEkipy(g.slice(0, 3).map((x) => x.name.slice(0, 60))); }).catch(() => undefined);
    return () => { aktualne = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  return (
    <div className="flex flex-col gap-2">
      <label className={ETYKIETA}>
        Nazwa drużyny
        <input value={nazwa} onChange={(e) => ustaw(e.target.value)} maxLength={60} placeholder="np. FC Winogrady" className={POLE} />
      </label>
      {ekipy.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-400">
          {ekipy.length === 1 ? 'Twoja ekipa:' : 'Twoje ekipy:'}
          {ekipy.map((e) => <Pigulka key={e} zaznaczona={nazwa === e} onClick={() => ustaw(e)}>{e}</Pigulka>)}
        </div>
      )}
    </div>
  );
}

/**
 * The captain's number: the field, the SMS code and saving it to the profile.
 * `przygotuj()` answers whether the caller may go on; it is a no-op when the
 * ad does not require numbers.
 */
export function useNumerKapitana(wymagany: boolean, opis: string) {
  const [numer, setNumer] = useState('');
  const [zapisany, setZapisany] = useState<string | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const { potwierdz, okno } = usePotwierdzenieNumeru();

  useEffect(() => {
    let aktualne = true;
    mojTelefon().then(({ phone }) => {
      if (!aktualne || !phone) return;
      setZapisany(phone);
      setNumer((n) => n || phone);
    }).catch(() => undefined);
    return () => { aktualne = false; };
  }, []);

  const przygotuj = async (): Promise<boolean> => {
    if (!wymagany) return true;
    setBlad(null);
    try {
      const n = przygotujTelefon(numer);
      if (!n) { setBlad('Podaj numer telefonu.'); return false; }
      if (!(await potwierdz(null, n)).ok) return false;
      if (n !== zapisany) { await zapiszMojTelefon(n, true); setZapisany(n); }
      return true;
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się potwierdzić numeru.');
      return false;
    }
  };

  const pole = wymagany ? (
    <div>
      <label className={ETYKIETA}>
        Twój numer telefonu
        <input
          type="tel" inputMode="tel" autoComplete="tel" value={numer} placeholder="600 100 200" className={POLE}
          onChange={(e) => { setNumer(e.target.value); setBlad(null); }}
        />
      </label>
      {blad
        ? <p role="alert" className="mt-1.5 text-sm text-red-400">{blad}</p>
        : <p className="mt-1.5 text-[13px] text-slate-400">{opis}</p>}
    </div>
  ) : null;

  return { pole, okno, przygotuj };
}

/** Shown to anyone the feature is closed to, and for a wrong or deleted id. */
export function BrakSparingu() {
  const { user } = useAuth();
  const sciezka = usePathname();
  // The squad code in the address has to survive signing in.
  const [dopisek, setDopisek] = useState('');
  useEffect(() => setDopisek(window.location.search), []);
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-white">
      <Header />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-5 text-center">
        <h1 className="font-display text-[28px] font-extrabold leading-tight">Nie ma tu żadnego sparingu.</h1>
        <p className="text-slate-300">Link może być stary albo ogłoszenie zniknęło.</p>
        <Link href="/mapa?gry=1" className={`${GLOWNY} w-full`}>Zobacz mecze w okolicy</Link>
        {!user && <Link href={`/logowanie?next=${encodeURIComponent((sciezka ?? '/') + dopisek)}`} className="min-h-[44px] text-sm font-semibold text-primary-300 underline underline-offset-4">Zaloguj się</Link>}
      </main>
    </div>
  );
}
