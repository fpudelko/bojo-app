'use client';

// Who has Bojo open right now (migration 217, `analityka_teraz`). Built for a
// tournament day: one glance tells how many people follow the results live and
// whether the hall screen is still on. Refreshes itself every 20 seconds.

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAdminStan } from '@/lib/admin';
import { ETYKIETY_URZADZEN } from '@/lib/analitykaRaporty';
import { Karta, Liczba, ListaSlupkow, RamaAnalityki, SlupkiPionowe } from '@/components/admin/Analityka';

interface Teraz {
  teraz: number;
  ostatnia_godzina: number;
  dzis: number;
  ekrany: number;
  turnieje: { id: string; nazwa: string; teraz: number }[];
  strony: { strona: string; teraz: number }[];
  urzadzenia: Record<string, number>;
  minuty: { minuta: string; osoby: number }[];
}

const CO_ILE_MS = 20_000;

function godzinaMinuta(iso: string): string {
  return new Date(iso).toLocaleTimeString('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' });
}

export default function TerazPage() {
  const admin = useAdminStan();
  const [dane, setDane] = useState<Teraz | null>(null);
  const [laduje, setLaduje] = useState(true);
  const [blad, setBlad] = useState<string | null>(null);
  const [kiedyWczytane, setKiedyWczytane] = useState<string | null>(null);

  const wczytaj = useCallback(async () => {
    setLaduje(true);
    const { data, error } = await supabase.rpc('analityka_teraz');
    setBlad(error ? error.message : null);
    if (!error) {
      setDane(data as Teraz);
      setKiedyWczytane(new Date().toISOString());
    }
    setLaduje(false);
  }, []);

  useEffect(() => {
    if (!admin) return;
    void wczytaj();
    // Only while the tab is visible: a forgotten tab should not keep asking.
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void wczytaj(); }, CO_ILE_MS);
    return () => window.clearInterval(t);
  }, [admin, wczytaj]);

  const urzadzenia = Object.entries(dane?.urzadzenia ?? {}).sort((a, b) => b[1] - a[1]);

  return (
    <RamaAnalityki
      tytul="Teraz"
      podtytul={kiedyWczytane ? `Odświeża się co 20 s · stan na ${godzinaMinuta(kiedyWczytane)}` : 'Ładowanie…'}
      laduje={laduje}
      odswiez={wczytaj}
    >
      {blad && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Nie udało się wczytać: {blad}. Jeśli to „function does not exist”, migracja 217 nie doszła jeszcze do tej bazy.
        </p>
      )}

      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Liczba etykieta="Teraz na stronie" wartosc={dane?.teraz ?? '…'} pod="znak z otwartej karty w ostatnich 3 min" wyroznij />
        <Liczba etykieta="W ostatniej godzinie" wartosc={dane?.ostatnia_godzina ?? '…'} />
        <Liczba etykieta="Dziś" wartosc={dane?.dzis ?? '…'} pod="różne osoby" />
        <Liczba etykieta="Ekrany turniejów" wartosc={dane?.ekrany ?? '…'} pod="włączone teraz" />
      </div>
      <p className="mb-5 text-xs text-slate-500">
        Bez obsługi turniejów i administratorów. Strona wysyła znak raz na minutę, gdy jest widoczna, przez pierwsze
        30 minut (ekran turnieju do 12 godzin), więc ktoś, kto zostawił kartę na wierzchu na godzinę, w „teraz” już nie jest.
      </p>

      {dane && (
        <Karta tytul="Ostatnia godzina minuta po minucie" opis="Różne osoby, które dały znak w danej minucie." className="mb-5">
          <SlupkiPionowe
            dane={dane.minuty.map((m, i) => ({
              klucz: m.minuta,
              podpis: godzinaMinuta(m.minuta),
              pokazPodpis: i % 10 === 0,
              wartosc: m.osoby,
              opis: `${godzinaMinuta(m.minuta)}: ${m.osoby} osób`,
            }))}
          />
        </Karta>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <Karta tytul="Turnieje teraz">
          <ListaSlupkow
            pozycje={(dane?.turnieje ?? []).map((t) => ({
              klucz: t.id, nazwa: t.nazwa, wartosc: t.teraz, href: `/admin/analityka/turnieje/${t.id}`,
            }))}
            pusto="Nikt nie ogląda teraz żadnego turnieju."
          />
        </Karta>
        <Karta tytul="Strony teraz" opis="Gdzie każda osoba była ostatnio.">
          <ListaSlupkow
            pozycje={(dane?.strony ?? []).map((p) => ({ klucz: p.strona, nazwa: p.strona, wartosc: p.teraz }))}
            pusto="Nikogo teraz nie ma."
          />
        </Karta>
        <Karta tytul="Urządzenia teraz">
          <ListaSlupkow
            pozycje={urzadzenia.map(([u, ile]) => ({ klucz: u, nazwa: ETYKIETY_URZADZEN[u] ?? u, wartosc: ile }))}
            pusto="Nikogo teraz nie ma."
          />
        </Karta>
      </div>
    </RamaAnalityki>
  );
}
