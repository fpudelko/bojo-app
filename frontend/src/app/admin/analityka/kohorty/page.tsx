'use client';

// Do new accounts come back? (migration 217, `analityka_kohorty`). Accounts
// grouped by the week they were created, with the share that came back on days
// 1-7 and 8-30 and what they did. A rate counts only accounts old enough for
// its window to close, so a fresh week does not drag it down.

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAdminStan } from '@/lib/admin';
import { krotkaData, procent } from '@/lib/analitykaRaporty';
import type { KolumnaCsv } from '@/lib/csv';
import { Karta, PrzyciskCsv, RamaAnalityki } from '@/components/admin/Analityka';

interface Wiersz {
  nowe: number;
  dojrzale7: number; wrocili7: number;
  dojrzale30: number; wrocili30: number;
  mecz_zalozyl: number; zagral: number; ekipa: number;
}
interface Tydzien extends Wiersz { tydzien: string; google: number; z_turniejem: number; turniej_zalozyl: number }
interface Zrodlo extends Wiersz { zrodlo: 'turniej' | 'inne' }
interface Kohorty { od: string; tygodnie: Tydzien[]; wg_zrodla: Zrodlo[] }

const OKNA = [8, 12, 26, 52] as const;

const KOLUMNY_CSV: KolumnaCsv<Tydzien>[] = [
  { naglowek: 'Tydzień od', wartosc: (t) => t.tydzien },
  { naglowek: 'Nowe konta', wartosc: (t) => t.nowe },
  { naglowek: 'Przez Google', wartosc: (t) => t.google },
  { naglowek: 'Związane z turniejem', wartosc: (t) => t.z_turniejem },
  { naglowek: 'Wrócili w 1-7 dni', wartosc: (t) => t.wrocili7 },
  { naglowek: 'Konta starsze niż 7 dni', wartosc: (t) => t.dojrzale7 },
  { naglowek: 'Wrócili w 8-30 dni', wartosc: (t) => t.wrocili30 },
  { naglowek: 'Konta starsze niż 30 dni', wartosc: (t) => t.dojrzale30 },
  { naglowek: 'Założyli mecz', wartosc: (t) => t.mecz_zalozyl },
  { naglowek: 'Zagrali w meczu', wartosc: (t) => t.zagral },
  { naglowek: 'W ekipie', wartosc: (t) => t.ekipa },
  { naglowek: 'Założyli turniej', wartosc: (t) => t.turniej_zalozyl },
];

function Stopa({ czesc, calosc }: { czesc: number; calosc: number }) {
  const p = procent(czesc, calosc);
  if (p === null) return <span className="text-slate-400">–</span>;
  return (
    <span>
      <span className="font-semibold">{p}%</span>
      <span className="ml-1 text-xs text-slate-500">{czesc}/{calosc}</span>
    </span>
  );
}

export default function KohortyPage() {
  const admin = useAdminStan();
  const [tygodni, setTygodni] = useState<number>(12);
  const [dane, setDane] = useState<Kohorty | null>(null);
  const [laduje, setLaduje] = useState(true);
  const [blad, setBlad] = useState<string | null>(null);

  const wczytaj = useCallback(async () => {
    setLaduje(true);
    const { data, error } = await supabase.rpc('analityka_kohorty', { p_tygodni: tygodni });
    setBlad(error ? error.message : null);
    setDane((data as Kohorty | null) ?? null);
    setLaduje(false);
  }, [tygodni]);

  useEffect(() => { if (admin) void wczytaj(); }, [admin, wczytaj]);

  return (
    <RamaAnalityki
      tytul="Czy nowe konta wracają"
      podtytul="Konta pogrupowane po tygodniu założenia"
      laduje={laduje}
      odswiez={wczytaj}
    >
      <div className="mb-5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Okres">
        {OKNA.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setTygodni(n)}
            aria-pressed={tygodni === n}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${tygodni === n ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            {n} tyg.
          </button>
        ))}
        <span className="ml-auto">
          <PrzyciskCsv nazwa={`kohorty ${tygodni} tyg`} kolumny={KOLUMNY_CSV} wiersze={dane?.tygodnie ?? []} />
        </span>
      </div>

      {blad && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Nie udało się wczytać: {blad}. Jeśli to „function does not exist”, migracja 217 nie doszła jeszcze do tej bazy.
        </p>
      )}

      <p className="mb-5 text-xs text-slate-500">
        „Wrócił” to dowolny ślad zalogowanego (wejście na stronę albo akcja) w innym dniu niż założenie konta. Stopa liczy
        tylko konta dość stare, żeby okno się domknęło: tydzień sprzed trzech dni nie ma jeszcze stopy „1-7 dni”.
        Wejścia na strony zbieramy od 15.12.2026, wcześniej widać tylko akcje, więc starsze tygodnie są zaniżone.
      </p>

      {dane && dane.wg_zrodla.length > 0 && (
        <Karta tytul="Turniej czy reszta" opis="Konta związane z turniejem (zawodnik, kapitan, obserwujący) obok pozostałych." className="mb-5">
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="px-5 py-2 font-medium">Konta</th>
                  <th className="px-2 py-2 text-right font-medium">Nowe</th>
                  <th className="px-2 py-2 text-right font-medium">Wróciły 1-7 dni</th>
                  <th className="px-2 py-2 text-right font-medium">Wróciły 8-30 dni</th>
                  <th className="px-2 py-2 text-right font-medium">Założyły mecz</th>
                  <th className="px-5 py-2 text-right font-medium">Zagrały</th>
                </tr>
              </thead>
              <tbody>
                {dane.wg_zrodla.map((z) => (
                  <tr key={z.zrodlo} className="border-b border-slate-100 last:border-0">
                    <td className="px-5 py-2">{z.zrodlo === 'turniej' ? 'Z turnieju' : 'Pozostałe'}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{z.nowe}</td>
                    <td className="px-2 py-2 text-right tabular-nums"><Stopa czesc={z.wrocili7} calosc={z.dojrzale7} /></td>
                    <td className="px-2 py-2 text-right tabular-nums"><Stopa czesc={z.wrocili30} calosc={z.dojrzale30} /></td>
                    <td className="px-2 py-2 text-right tabular-nums"><Stopa czesc={z.mecz_zalozyl} calosc={z.nowe} /></td>
                    <td className="px-5 py-2 text-right tabular-nums"><Stopa czesc={z.zagral} calosc={z.nowe} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Karta>
      )}

      <Karta tytul="Tydzień po tygodniu">
        {!dane || dane.tygodnie.length === 0 ? (
          <p className="text-sm text-slate-500">{laduje ? 'Ładowanie…' : 'Brak nowych kont w tym okresie.'}</p>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="px-5 py-2 font-medium">Tydzień</th>
                  <th className="px-2 py-2 text-right font-medium">Nowe</th>
                  <th className="px-2 py-2 text-right font-medium">Z turnieju</th>
                  <th className="px-2 py-2 text-right font-medium">Wróciły 1-7 dni</th>
                  <th className="px-2 py-2 text-right font-medium">Wróciły 8-30 dni</th>
                  <th className="px-2 py-2 text-right font-medium">Mecz założony</th>
                  <th className="px-2 py-2 text-right font-medium">Zagrali</th>
                  <th className="px-5 py-2 text-right font-medium">Ekipa</th>
                </tr>
              </thead>
              <tbody>
                {dane.tygodnie.map((t) => (
                  <tr key={t.tydzien} className="border-b border-slate-100 last:border-0">
                    <td className="whitespace-nowrap px-5 py-2">od {krotkaData(t.tydzien)}</td>
                    <td className="px-2 py-2 text-right font-semibold tabular-nums">{t.nowe}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{t.z_turniejem}</td>
                    <td className="px-2 py-2 text-right tabular-nums"><Stopa czesc={t.wrocili7} calosc={t.dojrzale7} /></td>
                    <td className="px-2 py-2 text-right tabular-nums"><Stopa czesc={t.wrocili30} calosc={t.dojrzale30} /></td>
                    <td className="px-2 py-2 text-right tabular-nums">{t.mecz_zalozyl}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{t.zagral}</td>
                    <td className="px-5 py-2 text-right tabular-nums">{t.ekipa}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Karta>
    </RamaAnalityki>
  );
}
