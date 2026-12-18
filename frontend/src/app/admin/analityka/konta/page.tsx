'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { terazWPolsce } from '@/lib/czasPolski';
import { useAdminStan } from '@/lib/admin';
import {
  ETYKIETY_KAMPANII, ETYKIETY_ZRODEL, dodajDni, krotkaData, nazwaHosta, zakresDni,
} from '@/lib/analitykaRaporty';
import {
  Karta, Liczba, ListaSlupkow, PrzyciskCsv, RamaAnalityki, SlupkiPionowe, WyborZakresu, kiedy,
} from '@/components/admin/Analityka';
import type { KolumnaCsv } from '@/lib/csv';

// CSV bez e-maila i imienia: arkusz łatwo wysłać dalej, a do analizy
// wystarczy identyfikator konta. Dane osobowe zostają w panelu.
const KOLUMNY_CSV: KolumnaCsv<NoweKonto>[] = [
  { naglowek: 'Konto (id)', wartosc: (k) => k.id },
  { naglowek: 'Założone', wartosc: (k) => k.created_at },
  { naglowek: 'Logowanie przez', wartosc: (k) => k.dostawca },
  { naglowek: 'Pierwsza strona', wartosc: (k) => k.pierwsza_sciezka },
  { naglowek: 'Źródło', wartosc: (k) => k.pierwsze_zrodlo },
  { naglowek: 'Strona odsyłająca', wartosc: (k) => k.pierwszy_ref },
  { naglowek: 'Kampania', wartosc: (k) => k.pierwsza_kampania },
  { naglowek: 'Turniej', wartosc: (k) => k.turniej_nazwa },
  { naglowek: 'Miasto', wartosc: (k) => k.miasto },
  { naglowek: 'Urządzenie', wartosc: (k) => k.urzadzenie },
  { naglowek: 'Wyświetlenia', wartosc: (k) => k.odslon },
  { naglowek: 'Dni aktywne', wartosc: (k) => k.dni_aktywne },
  { naglowek: 'Ostatnio', wartosc: (k) => k.ostatnio },
  { naglowek: 'Mecze założone', wartosc: (k) => k.mecze_zalozone },
  { naglowek: 'Mecze zagrane', wartosc: (k) => k.mecze_zagrane },
  { naglowek: 'Turnieje założone', wartosc: (k) => k.turnieje_zalozone },
  { naglowek: 'W drużynie turnieju', wartosc: (k) => k.w_druzynie_turnieju },
];

interface NoweKonto {
  id: string; email: string | null; nazwa: string | null; created_at: string; dostawca: string;
  pierwsza_sciezka: string | null; pierwsze_zrodlo: string | null; pierwszy_ref: string | null;
  pierwsza_kampania: string | null; turniej_id: string | null; turniej_nazwa: string | null;
  miasto: string | null; urzadzenie: string | null; odslon: number; dni_aktywne: number; ostatnio: string | null;
  mecze_zalozone: number; mecze_zagrane: number; turnieje_zalozone: number; w_druzynie_turnieju: number;
}

const DOSTAWCY: Record<string, string> = { google: 'Google', email: 'E-mail' };

/** Jedno zdanie „skąd”: turniej, QR, strona odsyłająca albo rodzaj wejścia. */
function skad(k: NoweKonto): string {
  const czesci: string[] = [];
  if (k.pierwsza_kampania) czesci.push(ETYKIETY_KAMPANII[k.pierwsza_kampania] ?? k.pierwsza_kampania);
  if (k.pierwszy_ref) czesci.push(nazwaHosta(k.pierwszy_ref));
  else if (k.pierwsze_zrodlo && k.pierwsze_zrodlo !== 'wewnetrzne') czesci.push(ETYKIETY_ZRODEL[k.pierwsze_zrodlo] ?? k.pierwsze_zrodlo);
  return czesci.join(' · ');
}

export default function NoweKontaPage() {
  const admin = useAdminStan();
  const [dni, setDni] = useState(30);
  const [konta, setKonta] = useState<NoweKonto[] | null>(null);
  const [laduje, setLaduje] = useState(true);
  const [blad, setBlad] = useState<string | null>(null);
  const zakres = useMemo(() => zakresDni(dni, terazWPolsce().data), [dni]);

  const wczytaj = useCallback(async () => {
    setLaduje(true);
    setBlad(null);
    const { data, error } = await supabase.rpc('analityka_konta', { p_od: zakres.od, p_do: zakres.do });
    if (error) setBlad(error.message);
    setKonta((data as NoweKonto[] | null) ?? null);
    setLaduje(false);
  }, [zakres]);

  useEffect(() => { if (admin) void wczytaj(); }, [admin, wczytaj]);

  const lista = useMemo(() => konta ?? [], [konta]);
  const podsumowanie = useMemo(() => {
    const zTurnieju = new Map<string, { nazwa: string; ile: number }>();
    const zrodla = new Map<string, number>();
    let wrocili = 0;
    let dzialali = 0;
    for (const k of lista) {
      if (k.turniej_id) {
        const w = zTurnieju.get(k.turniej_id) ?? { nazwa: k.turniej_nazwa ?? 'Turniej', ile: 0 };
        w.ile += 1;
        zTurnieju.set(k.turniej_id, w);
      }
      const z = k.pierwsza_sciezka === null ? 'Brak śladu (sprzed pomiaru albo bez wejścia)' : (skad(k) || 'Bezpośrednio');
      zrodla.set(z, (zrodla.get(z) ?? 0) + 1);
      if (k.dni_aktywne >= 2) wrocili += 1;
      if (k.mecze_zalozone + k.mecze_zagrane + k.turnieje_zalozone + k.w_druzynie_turnieju > 0) dzialali += 1;
    }
    // Konta dzień po dniu, z zerami.
    const naDzien = new Map<string, number>();
    for (const k of lista) {
      const d = new Date(k.created_at).toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });
      naDzien.set(d, (naDzien.get(d) ?? 0) + 1);
    }
    return {
      zTurnieju: Array.from(zTurnieju.entries()).map(([id, w]) => ({ id, ...w })).sort((a, b) => b.ile - a.ile),
      zrodla: Array.from(zrodla.entries()).map(([nazwa, ile]) => ({ nazwa, ile })).sort((a, b) => b.ile - a.ile),
      wrocili,
      dzialali,
      naDzien,
      google: lista.filter((k) => k.dostawca === 'google').length,
    };
  }, [lista]);

  const dniOsi = useMemo(() => {
    const wynik: string[] = [];
    for (let d = zakres.od; d <= zakres.do; d = dodajDni(d, 1)) wynik.push(d);
    return wynik;
  }, [zakres]);

  return (
    <RamaAnalityki tytul="Nowe konta" podtytul="Kiedy powstały, skąd przyszli ich właściciele i co zrobili potem" laduje={laduje} odswiez={wczytaj}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <WyborZakresu dni={dni} onZmiana={setDni} />
        <PrzyciskCsv nazwa={`nowe konta ${dni} dni`} kolumny={KOLUMNY_CSV} wiersze={lista} />
      </div>
      {blad && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">Nie udało się wczytać: {blad}</p>}

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Liczba etykieta="Nowe konta" wartosc={konta ? lista.length : '…'} pod={`przez Google: ${podsumowanie.google}`} wyroznij />
        <Liczba etykieta="Z turnieju" wartosc={konta ? podsumowanie.zTurnieju.reduce((a, b) => a + b.ile, 0) : '…'} pod="pierwsze wejście na turniej" />
        <Liczba etykieta="Wróciły innego dnia" wartosc={konta ? podsumowanie.wrocili : '…'} />
        <Liczba etykieta="Coś zrobiły" wartosc={konta ? podsumowanie.dzialali : '…'} pod="mecz, turniej albo drużyna" />
      </div>

      {dniOsi.length > 1 && (
        <Karta tytul="Konta dzień po dniu" className="mb-5">
          <SlupkiPionowe
            jednostka="kont"
            dane={dniOsi.map((d, i) => ({
              klucz: d,
              podpis: krotkaData(d).slice(3),
              pokazPodpis: dniOsi.length <= 7 || i % Math.ceil(dniOsi.length / 6) === 0,
              wartosc: podsumowanie.naDzien.get(d) ?? 0,
              opis: `${krotkaData(d)}: ${podsumowanie.naDzien.get(d) ?? 0} nowych kont`,
            }))}
          />
        </Karta>
      )}

      <div className="mb-5 grid gap-5 md:grid-cols-2">
        <Karta tytul="Skąd przyszły" opis="Pierwsze wejście w dniu założenia konta, z tej samej przeglądarki.">
          <ListaSlupkow pozycje={podsumowanie.zrodla.map((z) => ({ klucz: z.nazwa, nazwa: z.nazwa, wartosc: z.ile }))} />
        </Karta>
        <Karta tytul="Turnieje, które przyprowadziły konta">
          <ListaSlupkow
            pozycje={podsumowanie.zTurnieju.map((t) => ({ klucz: t.id, nazwa: t.nazwa, wartosc: t.ile, href: `/admin/analityka/turnieje/${t.id}` }))}
            pusto="Żadne konto nie zaczęło od turnieju w tym okresie."
          />
        </Karta>
      </div>

      <Karta tytul={`Lista (${lista.length})`}>
        {lista.length === 0 ? (
          <p className="text-sm text-slate-500">{laduje ? 'Ładowanie…' : 'Brak nowych kont w tym okresie.'}</p>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="px-5 py-2 font-medium">Konto</th>
                  <th className="px-2 py-2 font-medium">Założone</th>
                  <th className="px-2 py-2 font-medium">Pierwsze wejście</th>
                  <th className="px-2 py-2 font-medium">Potem</th>
                  <th className="px-5 py-2 text-right font-medium">Ostatnio</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((k) => {
                  const zrobil = [
                    k.mecze_zalozone ? `${k.mecze_zalozone} mecz. założ.` : '',
                    k.mecze_zagrane ? `${k.mecze_zagrane} w składzie` : '',
                    k.turnieje_zalozone ? `${k.turnieje_zalozone} turn.` : '',
                    k.w_druzynie_turnieju ? 'w drużynie turnieju' : '',
                  ].filter(Boolean).join(', ');
                  return (
                    <tr key={k.id} className="border-b border-slate-100 align-top last:border-0">
                      <td className="px-5 py-2.5">
                        <Link href={`/gracz/${k.id}`} className="font-medium text-primary-700 hover:underline">{k.nazwa || k.email || 'bez nazwy'}</Link>
                        {k.nazwa && k.email && <p className="text-xs text-slate-500">{k.email}</p>}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-slate-600">
                        {kiedy(k.created_at)}
                        <p className="text-xs text-slate-500">{DOSTAWCY[k.dostawca] ?? k.dostawca}{k.urzadzenie ? ` · ${k.urzadzenie}` : ''}</p>
                      </td>
                      <td className="max-w-[16rem] px-2 py-2.5">
                        {k.pierwsza_sciezka ? (
                          <>
                            {k.turniej_id
                              ? <Link href={`/admin/analityka/turnieje/${k.turniej_id}`} className="text-primary-700 hover:underline">{k.turniej_nazwa}</Link>
                              : <span className="break-all text-slate-700">{k.pierwsza_sciezka}</span>}
                            <p className="text-xs text-slate-500">{[skad(k), k.miasto].filter(Boolean).join(' · ') || 'bezpośrednio'}</p>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">brak śladu</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">
                        {zrobil || <span className="text-slate-400">nic</span>}
                        <p className="text-xs text-slate-500">{k.dni_aktywne} dni aktywnych, {k.odslon} wyśw.</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-2.5 text-right text-slate-600">{kiedy(k.ostatnio)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Karta>
    </RamaAnalityki>
  );
}
