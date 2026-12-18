'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAdminStan } from '@/lib/admin';
import { ETYKIETY_AKCJI, ETYKIETY_ZRODEL, krotkaData, procent } from '@/lib/analitykaRaporty';
import {
  Karta, Liczba, ListaSlupkow, PrzyciskCsv, RamaAnalityki, SlupkiPionowe, kiedy,
} from '@/components/admin/Analityka';

// Akcje z `analytics_events` (migracja 047), liczone W BAZIE (`analityka_akcje`,
// migracja 217). Wcześniej strona ciągnęła surowe zdarzenia z limitem 10 000
// i liczyła w przeglądarce, więc przy większym ruchu pokazywała „9999 zdarzeń”
// i zaniżała wszystko, co z nich wynikało. Reguły liczenia są te same co
// w `lib/analytics.ts` (`powtarzalnoscOrganizatora`, `konwersjaGoscia`).

interface Akcje {
  dni_okna: number;
  zdarzenia: number;
  aktywni_dzis: number;
  aktywni_7: number;
  aktywni_okno: number;
  powracajacy: number;
  typy: { typ: string; dzis: number; d7: number; okno: number; osoby: number }[];
  dni: { dzien: string; zdarzenia: number; osoby: number }[];
  organizatorzy: { organizatorzy: number; z_drugim: number; mediana_dni: number | null };
  goscie: { zapisy: number; przejecia: number };
  boisko_zrodla_7: { zrodlo: string; ile: number }[];
  ostatnie: { id: string; typ: string; email: string | null; sciezka: string | null; metadata: Record<string, unknown> | null; created_at: string }[];
}

const OKNA = [7, 30, 90, 365] as const;

export default function AkcjePage() {
  const admin = useAdminStan();
  const [dni, setDni] = useState<number>(30);
  const [dane, setDane] = useState<Akcje | null>(null);
  const [laduje, setLaduje] = useState(true);
  const [blad, setBlad] = useState<string | null>(null);

  const wczytaj = useCallback(async () => {
    setLaduje(true);
    setBlad(null);
    const { data, error } = await supabase.rpc('analityka_akcje', { p_dni: dni });
    if (error) setBlad(error.message);
    setDane((data as Akcje | null) ?? null);
    setLaduje(false);
  }, [dni]);

  useEffect(() => { if (admin) void wczytaj(); }, [admin, wczytaj]);

  const ile = (typ: string, pole: 'dzis' | 'd7' | 'okno' = 'd7') => dane?.typy.find((t) => t.typ === typ)?.[pole] ?? 0;
  const org = dane?.organizatorzy;
  const procOrg = org ? procent(org.z_drugim, org.organizatorzy) : null;
  const procGosci = dane ? procent(dane.goscie.przejecia, dane.goscie.zapisy) : null;
  const wejsciaBoisk = (dane?.boisko_zrodla_7 ?? []).reduce((a, b) => a + b.ile, 0);
  const zZewnatrz = (dane?.boisko_zrodla_7 ?? []).filter((z) => z.zrodlo !== 'wewnetrzne').reduce((a, b) => a + b.ile, 0);
  const zorganizuj = ile('boisko_zorganizuj');

  return (
    <RamaAnalityki
      tytul="Akcje (lejek)"
      podtytul={dane ? `Ostatnie ${dane.dni_okna} dni · ${dane.zdarzenia.toLocaleString('pl-PL')} zdarzeń` : 'Ładowanie…'}
      laduje={laduje}
      odswiez={wczytaj}
    >
      <div className="mb-5 flex flex-wrap gap-1.5" role="group" aria-label="Okres">
        {OKNA.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setDni(n)}
            aria-pressed={dni === n}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${dni === n ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            {n === 365 ? 'Rok' : `${n} dni`}
          </button>
        ))}
      </div>

      {blad && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Nie udało się wczytać: {blad}. Jeśli to „function does not exist”, migracja 217 nie doszła jeszcze do tej bazy.
        </p>
      )}

      <div className="mb-3 grid grid-cols-3 gap-3">
        <Liczba etykieta="Aktywni dziś" wartosc={dane?.aktywni_dzis ?? '…'} pod="ostatnie 24 h, zalogowani" wyroznij />
        <Liczba etykieta="Aktywni / 7 dni" wartosc={dane?.aktywni_7 ?? '…'} />
        <Liczba etykieta={`Aktywni / ${dane?.dni_okna ?? dni} dni`} wartosc={dane?.aktywni_okno ?? '…'} />
      </div>

      <div className="mb-5 grid gap-5 md:grid-cols-3">
        <Karta tytul="Organizator wrócił po drugi mecz" opis="Miernik tezy „organizator przyprowadza 10 do 14 osób”. Zaniżony: pierwszy mecz sprzed okna się nie liczy.">
          <p className="text-3xl font-bold text-slate-900">{procOrg === null ? 'brak danych' : `${procOrg}%`}</p>
          <p className="mt-1 text-sm text-slate-600">
            {org ? `${org.z_drugim} z ${org.organizatorzy}` : '…'}
            {org?.mediana_dni !== null && org?.mediana_dni !== undefined && `, zwykle po ${org.mediana_dni} dniach`}
          </p>
        </Karta>
        <Karta tytul="Zapis bez konta → przejęcie wpisu" opis="Proporcja zdarzeń, nie osób: gość nie jest zalogowany, więc jedna osoba na trzech meczach to trzy zapisy.">
          <p className="text-3xl font-bold text-slate-900">{procGosci === null ? 'brak danych' : `${procGosci}%`}</p>
          <p className="mt-1 text-sm text-slate-600">{dane ? `${dane.goscie.przejecia} przejęć na ${dane.goscie.zapisy} zapisów` : '…'}</p>
        </Karta>
        <Karta tytul="Wracają w innym dniu" opis="Zalogowani aktywni w co najmniej dwóch różnych dniach okna.">
          <p className="text-3xl font-bold text-slate-900">{dane ? `${procent(dane.powracajacy, dane.aktywni_okno) ?? 0}%` : '…'}</p>
          <p className="mt-1 text-sm text-slate-600">{dane ? `${dane.powracajacy} z ${dane.aktywni_okno}` : '…'}</p>
        </Karta>
      </div>

      {dane && (
        <Karta tytul="Aktywność dzienna (14 dni)" opis="Słupek: różne zalogowane osoby z jakąkolwiek akcją." className="mb-5">
          <SlupkiPionowe
            dane={dane.dni.map((d, i) => ({
              klucz: d.dzien,
              podpis: krotkaData(d.dzien).slice(3),
              pokazPodpis: i % 2 === 0,
              wartosc: d.osoby,
              opis: `${krotkaData(d.dzien)}: ${d.osoby} osób, ${d.zdarzenia} zdarzeń`,
            }))}
          />
        </Karta>
      )}

      <Karta
        tytul="Wszystkie akcje"
        opis="Liczba zdarzeń dziś, w 7 dniach i w całym oknie; „osoby” to różni zalogowani."
        className="mb-5"
      >
        <div className="mb-3 flex justify-end">
          <PrzyciskCsv
            nazwa={`akcje ${dane?.dni_okna ?? dni} dni`}
            wiersze={dane?.typy ?? []}
            kolumny={[
              { naglowek: 'Akcja', wartosc: (t) => ETYKIETY_AKCJI[t.typ] ?? t.typ },
              { naglowek: 'Klucz', wartosc: (t) => t.typ },
              { naglowek: 'Dziś', wartosc: (t) => t.dzis },
              { naglowek: '7 dni', wartosc: (t) => t.d7 },
              { naglowek: 'Okno', wartosc: (t) => t.okno },
              { naglowek: 'Osoby', wartosc: (t) => t.osoby },
            ]}
          />
        </div>
        {!dane || dane.typy.length === 0 ? (
          <p className="text-sm text-slate-500">{laduje ? 'Ładowanie…' : 'Brak zdarzeń.'}</p>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full min-w-[30rem] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="px-5 py-2 font-medium">Akcja</th>
                  <th className="px-2 py-2 text-right font-medium">Dziś</th>
                  <th className="px-2 py-2 text-right font-medium">7 dni</th>
                  <th className="px-2 py-2 text-right font-medium">{dane.dni_okna} dni</th>
                  <th className="px-5 py-2 text-right font-medium">Osoby</th>
                </tr>
              </thead>
              <tbody>
                {dane.typy.map((t) => (
                  <tr key={t.typ} className="border-b border-slate-100 last:border-0">
                    <td className="px-5 py-2">{ETYKIETY_AKCJI[t.typ] ?? t.typ}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{t.dzis}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{t.d7}</td>
                    <td className="px-2 py-2 text-right font-semibold tabular-nums">{t.okno}</td>
                    <td className="px-5 py-2 text-right tabular-nums">{t.osoby}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Karta>

      <Karta
        tytul="Ruch na stronach boisk (7 dni)"
        opis="Strony boisk zbierają ruch z wyszukiwarki. „Wewnątrz Bojo” to przejścia w aplikacji; nie liczą się do konwersji."
        className="mb-5"
      >
        <ListaSlupkow
          pozycje={(dane?.boisko_zrodla_7 ?? []).map((z) => ({
            klucz: z.zrodlo,
            nazwa: ETYKIETY_ZRODEL[z.zrodlo] ?? (z.zrodlo === 'nieznane' ? 'Bez źródła' : z.zrodlo),
            wartosc: z.ile,
            dopisek: `${procent(z.ile, wejsciaBoisk) ?? 0}%`,
          }))}
          pusto="Brak wejść w ostatnich 7 dniach."
        />
        <p className="mt-3 text-xs text-slate-500">
          {zZewnatrz > 0
            ? `Konwersja na „Zorganizuj tutaj”: ${zorganizuj} na ${zZewnatrz} wejść spoza Bojo (${String(Math.round((zorganizuj / zZewnatrz) * 1000) / 10).replace('.', ',')}%).`
            : 'Konwersja policzy się, gdy pojawi się pierwsze wejście spoza Bojo.'}
          {` Klik w pobliskie boisko: ${ile('boisko_pobliskie')}.`}
        </p>
      </Karta>

      <Karta tytul="Ostatnie zdarzenia" opis="Sto najnowszych.">
        {!dane || dane.ostatnie.length === 0 ? (
          <p className="text-sm text-slate-500">{laduje ? 'Ładowanie…' : 'Brak zdarzeń.'}</p>
        ) : (
          <ul className="-mx-5 divide-y divide-slate-100">
            {dane.ostatnie.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-2 text-sm">
                <span className="inline-flex shrink-0 items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                  {ETYKIETY_AKCJI[r.typ] ?? r.typ}
                </span>
                <span className="min-w-0 flex-1 truncate text-slate-600">
                  {r.email ?? <span className="text-slate-400">anonim</span>}
                  {r.sciezka && <span className="ml-2 text-xs text-slate-400">{r.sciezka}</span>}
                </span>
                <span className="shrink-0 text-xs text-slate-400">{kiedy(r.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Karta>
    </RamaAnalityki>
  );
}
