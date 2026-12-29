'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';
import { LogIn, Search, X } from 'lucide-react';
import Header from '@/components/layout/Header';
import TytulEkranu from '@/components/layout/TytulEkranu';
import MobileIdentityRow from '@/components/layout/MobileIdentityRow';
import { useAuth } from '@/lib/auth';
import { etykietaZapisu } from '@/lib/time';
import { foldText } from '@/lib/searchText';
import { getMyGroups } from '@/lib/groups';
import { pobierzRozmowy, policzNieprzeczytane, type WpisRozmowy } from '@/lib/rozmowy';
import { withCount } from '@/lib/plural';
import { oznaczWiadomosciPrzeczytane } from '@/lib/notifications';

/**
 * `/rozmowy` — pełny ekran, który zastąpił arkusz otwierany z dolnej nawigacji.
 *
 * Arkusz miał dwa ograniczenia, z których żadne nie dawało się naprawić bez
 * zmiany formy: nie mieścił niczego poza listą (wyszukiwarki, zakładek,
 * miejsca na rozmowy prywatne), a jako warstwa nad inną stroną nie miał
 * własnego adresu — więc nie dało się do rozmów wrócić przyciskiem „wstecz"
 * ani wysłać linku.
 *
 * `hideMobileBarForUser`: na mobile dla zalogowanego pasek Header znika
 * całkiem, a jego miejsce zajmuje WŁASNY, kompaktowy nagłówek ekranu (tytuł +
 * `MobileIdentityRow` + szukajka) — ten sam wzorzec co `/mapa`, `/wydarzenia`.
 * Bez tego ekran wyglądał jak strona ze wstawionym czatem, nie jak
 * komunikator: generyczny pasek serwisu nad listą rozmów.
 */
function inicjalyRozmowy(tytul: string) {
  const slowa = tytul.replace(/[^A-Za-z0-9ĄĆĘŁŃÓŚŹŻąćęłńóśźż\s]/g, ' ').split(/\s+/).filter(Boolean);
  return ((slowa[0]?.[0] ?? '?') + (slowa[1]?.[0] ?? '')).toUpperCase();
}

export default function RozmowyClient() {
  const { user, loading: authLoading } = useAuth();
  const [ladowanie, setLadowanie] = useState(true);
  const [wpisy, setWpisy] = useState<WpisRozmowy[]>([]);
  const [szukane, setSzukane] = useState('');

  const zaladuj = useCallback(async (userId: string) => {
    const grupy = await getMyGroups(userId);
    setWpisy(await pobierzRozmowy(userId, grupy));
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { setLadowanie(false); return; }
    let aktualne = true;
    setLadowanie(true);
    zaladuj(user.id)
      .catch((e) => console.warn('[Rozmowy]', e))
      .finally(() => { if (aktualne) setLadowanie(false); });
    // Wejście na ekran rozmów gasi powiadomienia o wiadomościach — dawniej
    // robiło to otwarcie panelu chmurki w nagłówku, który odszedł razem z tą
    // trasą. Bez tego wiersze `TYPY_WIADOMOSCI` nie mają już ŻADNEJ drogi do
    // przeczytania: zostają w bazie na zawsze, a plakietka na ikonie aplikacji
    // (liczona z `notifications`, tak samo w `public/sw.js`) nigdy nie gaśnie.
    // Stan nieprzeczytania samej rozmowy liczy się osobno, ze znaczników
    // „widziano" — lista nadal pokazuje, czego nie czytano.
    oznaczWiadomosciPrzeczytane(user.id).catch(() => {});
    return () => { aktualne = false; };
  }, [user, authLoading, zaladuj]);

  // Powrót na tę kartę odświeża listę. Komunikator, do którego wraca się po
  // przeczytaniu rozmowy, nie może pokazywać jej nadal jako nieprzeczytanej —
  // a znacznik „widziano" siedzi w `localStorage`, więc React sam się o nim
  // nie dowie.
  useEffect(() => {
    if (!user) return;
    const odswiez = () => {
      if (document.visibilityState === 'visible') zaladuj(user.id).catch(() => {});
    };
    document.addEventListener('visibilitychange', odswiez);
    return () => document.removeEventListener('visibilitychange', odswiez);
  }, [user, zaladuj]);

  const nieprzeczytane = policzNieprzeczytane(wpisy);

  // Szukajka filtruje w pamięci — cała lista jest już wczytana, więc nie ma
  // po co iść po nią do bazy drugi raz. Dopasowuje tytuł ORAZ zajawkę
  // ostatniej wiadomości (`ostatnia`): „Boisko" znajdzie „Widzimy się na
  // boisku o 18", nie tylko rozmowę zatytułowaną tak samo.
  const wpisyPrzefiltrowane = useMemo(() => {
    const wzorzec = foldText(szukane.trim());
    if (!wzorzec) return wpisy;
    return wpisy.filter((w) => foldText(w.tytul).includes(wzorzec) || foldText(w.ostatnia ?? '').includes(wzorzec));
  }, [wpisy, szukane]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header hideMobileBarForUser />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-4 md:py-6">
        {/* Nagłówek komunikatora: na mobile zastępuje CAŁY pasek Header
            (`hideMobileBarForUser` wyżej) — tytuł, tożsamość i szukajka w
            jednym miejscu, jak w prawdziwym komunikatorze, nie jak strona ze
            wstawionym czatem pod nawigacją serwisu. */}
        <TytulEkranu
          tytul="Rozmowy"
          className="-mt-4 md:mt-0"
          podtytul={nieprzeczytane > 0 ? (
            <span className="text-accent-500">
              {withCount(nieprzeczytane, 'nieprzeczytana wiadomość', 'nieprzeczytane wiadomości', 'nieprzeczytanych wiadomości')}
            </span>
          ) : undefined}
          prawo={<span className="md:hidden"><MobileIdentityRow /></span>}
        />

        {user && wpisy.length > 0 && (
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={szukane}
              onChange={(e) => setSzukane(e.target.value)}
              placeholder="Szukaj w rozmowach"
              className="h-12 w-full rounded-[14px] border border-slate-700 bg-slate-800 pl-10 pr-9 text-[15px] text-white placeholder:text-slate-400 focus:border-primary-500 focus:outline-none"
            />
            {szukane && (
              <button
                type="button"
                onClick={() => setSzukane('')}
                aria-label="Wyczyść szukanie"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {authLoading || ladowanie ? (
          <div className="mt-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-700" />
            ))}
          </div>
        ) : !user ? (
          <div className="mt-10 text-center">
            <p className="text-3xl" aria-hidden="true">💬</p>
            <p className="mt-2 text-sm font-semibold text-ink">Rozmowy są dla zalogowanych</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500 dark:text-slate-400">
              Zaloguj się, żeby zobaczyć rozmowy ze swoich meczów i ekip.
            </p>
            <Link
              href="/logowanie"
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary-700 px-4 text-sm font-semibold text-white transition hover:bg-primary-800"
            >
              <LogIn className="h-4 w-4" /> Zaloguj się
            </Link>
          </div>
        ) : wpisy.length === 0 ? (
          <div className="mt-10 text-center">
            <p className="text-3xl" aria-hidden="true">💬</p>
            <p className="mt-2 text-sm font-semibold text-ink">Jeszcze cicho</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500 dark:text-slate-400">
              Rozmowy z Twoich meczów i ekip pojawią się tutaj, razem, od najnowszej.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Link
                href="/mapa?gry=1"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-primary-700 px-4 text-sm font-semibold text-white transition hover:bg-primary-800"
              >
                Znajdź mecz
              </Link>
              <Link
                href="/grupy"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Twoje ekipy
              </Link>
            </div>
          </div>
        ) : wpisyPrzefiltrowane.length === 0 ? (
          <p className="mt-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Nic nie pasuje do „{szukane}".
          </p>
        ) : (
          <ul className="-mx-2 mt-2 flex flex-col">
            {wpisyPrzefiltrowane.map((w) => (
              <li key={`${w.typ}-${w.id}`}>
                <Link href={w.href} className="flex min-h-[44px] items-center gap-3.5 rounded-[16px] px-2 py-3 hover:bg-white/5 active:opacity-70">
                  {/* Direction A: a match is an amber-on-dark tile, a team a
                      green tile, a private chat a round avatar (a PERSON). */}
                  <span
                    className={clsx(
                      'flex h-[52px] w-[52px] shrink-0 items-center justify-center font-display text-base font-extrabold',
                      w.typ === 'dm' ? 'rounded-full bg-primary-700 text-white'
                        : w.typ === 'mecz' || w.typ === 'sparing' ? 'rounded-[16px] bg-[#0b3420] text-accent-500'
                          : 'rounded-[16px] bg-primary-700 text-white',
                    )}
                    aria-hidden="true"
                  >
                    {inicjalyRozmowy(w.tytul)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={clsx('min-w-0 truncate text-white', w.ile > 0 ? 'font-bold' : 'font-semibold')}>
                        {w.tytul}
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">{etykietaZapisu(w.najnowsza)}</span>
                    </span>
                    {/* Preview of the last message: without it the list only
                        says "something is here". */}
                    <span className="flex items-center justify-between gap-2">
                      <span className={clsx('min-w-0 truncate text-sm', w.ile > 0 ? 'text-white' : 'text-slate-400')}>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#6f9381]">
                          {w.typ === 'mecz' ? 'Mecz' : w.typ === 'dm' ? 'Prywatna' : w.typ === 'sparing' ? 'Sparing' : 'Ekipa'} ·{' '}
                        </span>
                        {w.ostatnia ? `${w.moja ? 'Ty' : w.autor.split(' ')[0]}: ${w.ostatnia}` : 'Brak wiadomości'}
                      </span>
                      {w.ile > 0 && (
                        <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-accent-500 px-1.5 text-[11px] font-extrabold text-[#1a1205]">
                          {w.ile}
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
