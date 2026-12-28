'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import Header from '@/components/layout/Header';
import { useAdmin } from '@/lib/admin';
import { sprawdzPolaczenieSms, stanSms, type StanSms, type WierszSms } from '@/lib/sms';

const TRYB: Record<StanSms['tryb'], string> = {
  wylaczony: 'Wyłączone',
  test: 'Próba, tylko numery z listy',
  wlaczony: 'Włączone dla wszystkich',
};

// Kody w próbie nie patrzą na listę numerów, tylko na to, kto założył mecz (`239`).
const TRYB_KODOW = { ...TRYB, test: 'Próba: każdy numer, tylko mecze administratora' };

const STATUS: Record<WierszSms['status'], string> = {
  czeka: 'Czeka',
  wysylane: 'Wysyłany',
  wyslane: 'Wysłany',
  niepewne: 'Niepewny',
  blad: 'Błąd',
  pominiete: 'Pominięty',
};

const POWOD: Record<string, string> = {
  odwolanie: 'Mecz odwołany',
  przywrocenie: 'Mecz przywrócony',
  zmiana: 'Zmiana w meczu',
  oferta: 'Zwolnione miejsce',
  kod: 'Kod potwierdzający numer',
};

function kiedy(iso: string) {
  return new Date(iso).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** Zużycie limitu i dziennik SMS-ów (migracja `224`). Numerów tu nie ma. */
export default function AdminSmsPage() {
  const jestAdmin = useAdmin();
  const [stan, setStan] = useState<StanSms | null>(null);
  const [blad, setBlad] = useState<string | null>(null);

  const [sprawdzam, setSprawdzam] = useState(false);
  const [polaczenie, setPolaczenie] = useState<{ ok: boolean; opis: string } | null>(null);

  const wczytaj = useCallback(async () => {
    setBlad(null);
    try {
      setStan(await stanSms());
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się wczytać');
    }
  }, []);

  useEffect(() => { if (jestAdmin) void wczytaj(); }, [jestAdmin, wczytaj]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        {!jestAdmin ? (
          <p className="py-16 text-center text-sm text-slate-500">Ta strona jest tylko dla administratorów.</p>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h1 className="font-display text-2xl font-bold text-ink">SMS-y</h1>
              <button
                onClick={() => void wczytaj()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" /> Odśwież
              </button>
            </div>

            {blad && <p className="mb-4 text-sm text-red-600">{blad}</p>}
            {!stan && !blad && <Loader2 className="mx-auto my-16 h-6 w-6 animate-spin text-slate-400" />}

            {stan && (
              <>
                <dl className="mb-6 space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Kody potwierdzające numer</dt>
                    <dd className="text-right font-semibold text-ink">{TRYB_KODOW[stan.kody_tryb ?? 'wylaczony']}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">SMS-y o meczu do gości</dt>
                    <dd className="text-right font-semibold text-ink">
                      {TRYB[stan.tryb]}{!stan.skonfigurowany && ' (brak konfiguracji)'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Zużyte w tym miesiącu</dt>
                    <dd className="font-semibold text-ink">{stan.zuzyte} z {stan.limit}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Numery, które wyłączyły SMS-y</dt>
                    <dd className="font-semibold text-ink">{stan.wypisani}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  disabled={sprawdzam}
                  onClick={async () => {
                    setSprawdzam(true);
                    setPolaczenie(null);
                    setPolaczenie(await sprawdzPolaczenieSms().catch(() => ({ ok: false, opis: 'Nie udało się sprawdzić.' })));
                    setSprawdzam(false);
                    void wczytaj();
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-ink transition hover:bg-slate-50 disabled:opacity-60"
                >
                  {sprawdzam && <Loader2 className="h-4 w-4 animate-spin" />}
                  {sprawdzam ? 'Sprawdzam…' : 'Sprawdź połączenie (nie wysyła SMS-a)'}
                </button>
                <p role="status" className={`mb-6 mt-2 text-sm ${polaczenie && !polaczenie.ok ? 'text-red-600' : 'text-slate-600'}`}>
                  {polaczenie?.opis}
                </p>

                <h2 className="mb-2 font-semibold text-ink">Ostatnie 50</h2>
                {stan.ostatnie.length === 0 ? (
                  <p className="text-sm text-slate-500">Jeszcze nic nie wyszło.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-4">
                    {stan.ostatnie.map((w) => (
                      <li key={w.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{w.mecz ?? 'Mecz usunięty'}</p>
                          <p className="text-xs text-slate-500">
                            {POWOD[w.powod ?? w.rodzaj] ?? 'Wiadomość o meczu'}, {kiedy(w.created_at)}
                          </p>
                          {w.blad && <p className="break-words text-xs text-slate-500">{w.blad}</p>}
                        </div>
                        <span className={`shrink-0 text-xs font-semibold ${w.status === 'blad' ? 'text-red-600' : 'text-slate-600'}`}>
                          {STATUS[w.status]}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
