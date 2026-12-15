'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { terazWPolsce } from '@/lib/czasPolski';
import { useAdminStan } from '@/lib/admin';
import {
  ETYKIETY_KAMPANII, ETYKIETY_RODZAJOW, ETYKIETY_URZADZEN, ETYKIETY_ZRODEL,
  krotkaData, procent, zakresDni, zbijHosty,
} from '@/lib/analitykaRaporty';
import { Karta, Liczba, ListaSlupkow, RamaAnalityki, SlupkiPionowe, WyborZakresu } from '@/components/admin/Analityka';

interface Przeglad {
  suma: { odslony: number; goscie: number; zalogowani: number; z_zewnatrz: number; nowe_konta: number };
  dni: { dzien: string; odslony: number; goscie: number; zalogowani: number; turniej: number; nowe_konta: number }[];
  rodzaje: { rodzaj: string; odslony: number; goscie: number }[];
  zrodla: { zrodlo: string; odslony: number; goscie: number }[];
  strony_odsylajace: { host: string; goscie: number }[];
  kampanie: { kampania: string; goscie: number }[];
  urzadzenia: { urzadzenie: string; goscie: number }[];
  miasta: { miasto: string; goscie: number }[];
  strony: { sciezka: string; odslony: number; goscie: number }[];
  turnieje: {
    id: string; nazwa: string; format: string; status: string; widocznosc: string;
    data_startu: string; data_konca: string | null; miasto: string | null; adres: string | null;
    odslony: number; goscie: number; zalogowani: number; z_zewnatrz: number; najlepszy_dzien: string | null;
  }[];
  akcje: { typ: string; ile: number; osoby: number }[];
}

const AKCJE: Record<string, string> = {
  login: 'Logowanie',
  event_created: 'Utworzony mecz',
  event_joined: 'Dołączenie do meczu',
  guest_joined: 'Zapis bez konta',
  guest_claimed: 'Gość założył konto',
  group_created: 'Utworzona ekipa',
  group_joined: 'Dołączenie do ekipy',
  event_shared: 'Wysłany link do meczu',
  event_link_opened: 'Otwarty link do meczu',
  turniej_utworzony: 'Utworzony turniej',
  turniej_druzyna_zgloszona: 'Zgłoszona drużyna',
  turniej_dolaczyl_do_druzyny: 'Dołączenie do drużyny z linku',
  turniej_udostepniony: 'Udostępniony turniej',
  turniej_mecz_poprowadzony: 'Mecz turnieju poprowadzony',
  boisko_otwarte: 'Wejście na stronę boiska',
  boisko_zorganizuj: 'Klik „Zorganizuj tutaj”',
};

export default function WejsciaPage() {
  const admin = useAdminStan();
  const [dni, setDni] = useState(7);
  const [dane, setDane] = useState<Przeglad | null>(null);
  const [laduje, setLaduje] = useState(true);
  const [blad, setBlad] = useState<string | null>(null);

  const zakres = useMemo(() => zakresDni(dni, terazWPolsce().data), [dni]);

  const wczytaj = useCallback(async () => {
    setLaduje(true);
    setBlad(null);
    const { data, error } = await supabase.rpc('analityka_przeglad', { p_od: zakres.od, p_do: zakres.do });
    if (error) setBlad(error.message);
    setDane((data as Przeglad | null) ?? null);
    setLaduje(false);
  }, [zakres]);

  useEffect(() => { if (admin) void wczytaj(); }, [admin, wczytaj]);

  const s = dane?.suma;
  const hosty = useMemo(() => zbijHosty(dane?.strony_odsylajace ?? []), [dane]);
  const sumaZrodel = (dane?.zrodla ?? []).reduce((a, b) => a + b.goscie, 0);
  const sumaUrzadzen = (dane?.urzadzenia ?? []).reduce((a, b) => a + b.goscie, 0);

  return (
    <RamaAnalityki
      tytul="Wejścia i turnieje"
      podtytul={`${krotkaData(zakres.od)}${dni > 1 ? ` – ${krotkaData(zakres.do)}` : ''} · liczone od wdrożenia pomiaru (migracja 214)`}
      laduje={laduje}
      odswiez={wczytaj}
    >
      <WyborZakresu dni={dni} onZmiana={setDni} />

      {blad && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Nie udało się wczytać raportu: {blad}. Jeśli to „function does not exist”, migracja 214 nie doszła jeszcze do tej bazy.
        </p>
      )}

      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Liczba etykieta="Odwiedzający" wartosc={s?.goscie ?? '…'} pod="różne osoby, liczone w każdym dniu" wyroznij />
        <Liczba etykieta="Wyświetlenia stron" wartosc={s?.odslony ?? '…'} />
        <Liczba etykieta="Wejścia spoza Bojo" wartosc={s?.z_zewnatrz ?? '…'} pod="pierwsza strona wizyty" />
        <Liczba etykieta="Zalogowani" wartosc={s?.zalogowani ?? '…'} pod="różne konta" />
        <Liczba etykieta="Nowe konta" wartosc={s?.nowe_konta ?? '…'} />
      </div>
      <p className="mb-5 text-xs text-slate-500">
        „Odwiedzający” to osoby rozpoznane po dziennym, zmieniającym się pseudonimie (bez ciasteczek).
        Ta sama osoba w dwa różne dni liczy się dwa razy; zalogowanych liczymy dokładnie.
      </p>

      {dane && dane.dni.length > 1 && (
        <Karta tytul="Odwiedzający dzień po dniu" className="mb-5">
          <SlupkiPionowe
            dane={dane.dni.map((d, i) => ({
              klucz: d.dzien,
              podpis: krotkaData(d.dzien).slice(3),
              pokazPodpis: dane.dni.length <= 7 || i % Math.ceil(dane.dni.length / 6) === 0,
              wartosc: d.goscie,
              opis: `${krotkaData(d.dzien)}: ${d.goscie} osób (${d.turniej} na turniejach), ${d.odslony} wyświetleń, ${d.nowe_konta} nowych kont`,
            }))}
          />
        </Karta>
      )}

      <Karta
        tytul="Turnieje i ligi"
        opis="Ile osób oglądało stronę każdego turnieju (z meczami, drużynami i linkami drużyn). Kliknij, żeby zobaczyć godziny, źródła i nowe konta."
        className="mb-5"
      >
        {!dane || dane.turnieje.length === 0 ? (
          <p className="text-sm text-slate-500">{laduje ? 'Ładowanie…' : 'Nikt nie wszedł na turniej w tym okresie.'}</p>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="px-5 py-2 font-medium">Turniej</th>
                  <th className="px-2 py-2 text-right font-medium">Osoby</th>
                  <th className="px-2 py-2 text-right font-medium">Spoza Bojo</th>
                  <th className="px-2 py-2 text-right font-medium">Zalogowani</th>
                  <th className="px-2 py-2 text-right font-medium">Wyświetlenia</th>
                  <th className="px-5 py-2 text-right font-medium">Najlepszy dzień</th>
                </tr>
              </thead>
              <tbody>
                {dane.turnieje.map((t) => (
                  <tr key={t.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-5 py-2.5">
                      <Link href={`/admin/analityka/turnieje/${t.id}`} className="font-medium text-primary-700 hover:underline">
                        {t.nazwa}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {krotkaData(t.data_startu)}{t.miasto ? ` · ${t.miasto}` : ''}
                        {t.widocznosc === 'na_link' ? ' · tylko z linku' : ''}
                      </p>
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold tabular-nums">{t.goscie}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{t.z_zewnatrz}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{t.zalogowani}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{t.odslony}</td>
                    <td className="px-5 py-2.5 text-right text-slate-600">{t.najlepszy_dzien ? krotkaData(t.najlepszy_dzien) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Karta>

      <div className="mb-5 grid gap-5 md:grid-cols-2">
        <Karta tytul="Skąd przychodzą" opis="Pierwsza strona wizyty, bez przejść wewnątrz Bojo.">
          <ListaSlupkow
            pozycje={(dane?.zrodla ?? []).map((z) => ({
              klucz: z.zrodlo, nazwa: ETYKIETY_ZRODEL[z.zrodlo] ?? z.zrodlo, wartosc: z.goscie,
              dopisek: `${procent(z.goscie, sumaZrodel) ?? 0}%`,
            }))}
          />
        </Karta>
        <Karta tytul="Strony, które odesłały" opis="Facebook i Messenger zbite w jedną pozycję każdy.">
          <ListaSlupkow pozycje={hosty.map((h) => ({ klucz: h.nazwa, nazwa: h.nazwa, wartosc: h.goscie }))} />
        </Karta>
        <Karta tytul="Kody QR i kampanie" opis="Skany kodów z plakatu, ekranu na hali i instrukcji oraz linki z utm_source.">
          <ListaSlupkow
            pozycje={(dane?.kampanie ?? []).map((k) => ({ klucz: k.kampania, nazwa: ETYKIETY_KAMPANII[k.kampania] ?? k.kampania, wartosc: k.goscie }))}
            pusto="Nikt jeszcze nie wszedł z kodu QR ani linku z kampanii."
          />
        </Karta>
        <Karta tytul="Urządzenia">
          <ListaSlupkow
            pozycje={(dane?.urzadzenia ?? []).map((u) => ({
              klucz: u.urzadzenie, nazwa: ETYKIETY_URZADZEN[u.urzadzenie] ?? u.urzadzenie, wartosc: u.goscie,
              dopisek: `${procent(u.goscie, sumaUrzadzen) ?? 0}%`,
            }))}
          />
        </Karta>
        <Karta tytul="Miasta" opis="Przybliżone, z adresu sieci (operator komórkowy potrafi wskazać inne miasto).">
          <ListaSlupkow pozycje={(dane?.miasta ?? []).map((m) => ({ klucz: m.miasto, nazwa: m.miasto, wartosc: m.goscie }))} limit={12} />
        </Karta>
        <Karta tytul="Części Bojo">
          <ListaSlupkow
            pozycje={(dane?.rodzaje ?? []).map((r) => ({
              klucz: r.rodzaj, nazwa: ETYKIETY_RODZAJOW[r.rodzaj] ?? `/${r.rodzaj}`, wartosc: r.goscie, dopisek: `${r.odslony} wyśw.`,
            }))}
            limit={12}
          />
        </Karta>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Karta tytul="Najczęściej oglądane strony (poza turniejami)">
          <ListaSlupkow
            pozycje={(dane?.strony ?? []).map((p) => ({ klucz: p.sciezka, nazwa: p.sciezka, wartosc: p.goscie, dopisek: `${p.odslony} wyśw.` }))}
            limit={15}
          />
        </Karta>
        <Karta tytul="Co ludzie zrobili" opis="Akcje z pomiaru produktowego w tym samym okresie; „osoby” liczą tylko zalogowanych.">
          <ListaSlupkow
            pozycje={(dane?.akcje ?? []).map((a) => ({
              klucz: a.typ, nazwa: AKCJE[a.typ] ?? a.typ, wartosc: a.ile, dopisek: a.osoby ? `${a.osoby} os.` : undefined,
            }))}
            limit={15}
          />
        </Karta>
      </div>
    </RamaAnalityki>
  );
}
