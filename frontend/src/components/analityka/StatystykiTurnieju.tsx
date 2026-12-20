'use client';

// Visit report for one tournament (migrations 214, 215). Shared by the admin
// page `/admin/analityka/turnieje/[id]` and the organizer panel tab
// „Statystyki”, which shows up only after an admin shares it.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FileText, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { terazWPolsce } from '@/lib/czasPolski';
import {
  ETYKIETY_KAMPANII, ETYKIETY_URZADZEN, ETYKIETY_ZRODEL, czasCzytelnie, dodajDni, godzinyDnia,
  krotkaData, najlepszyDzien, nazwaPodstrony, procent, zbijHosty, type GodzinaRaportu,
} from '@/lib/analitykaRaporty';
import { Karta, Liczba, ListaSlupkow, SlupkiPionowe, kiedy } from '@/components/admin/Analityka';
import {
  sekcjeRaportu, sekcjeWiecej, type AktywnoscTurnieju, type WiecejOTurnieju, type Zaangazowanie,
} from '@/lib/raportTurnieju';

/** `analityka_teraz` (migration 217): people with the page open in the last 3 minutes. */
interface Teraz { teraz: number; ostatnia_godzina: number; dzis: number; ekrany: number }

export interface RaportTurnieju {
  turniej: {
    id: string; nazwa: string; format: string; status: string; sport: string; widocznosc: string;
    data_startu: string; data_konca: string | null; miasto: string | null; organizator: string | null;
    adres: string | null; druzyny: number; zawodnicy: number; zawodnicy_z_kontem: number;
    mecze: number; mecze_rozegrane: number;
  } | null;
  suma: { odslony: number; goscie: number; zalogowani: number; z_zewnatrz: number; nowe_konta: number; pierwsze: string | null; ostatnie: string | null };
  dni: { dzien: string; odslony: number; goscie: number; zalogowani: number }[];
  godziny: GodzinaRaportu[];
  podstrony: { podstrona: string | null; zakladka: string | null; odslony: number; goscie: number }[];
  mecze: { numer: string; para: string | null; odslony: number; goscie: number }[];
  druzyny: { nazwa: string; odslony: number; goscie: number }[];
  zrodla: { zrodlo: string; goscie: number }[];
  strony_odsylajace: { host: string; goscie: number }[];
  kampanie: { kampania: string; goscie: number }[];
  urzadzenia: { urzadzenie: string; goscie: number }[];
  miasta: { miasto: string; goscie: number }[];
  /** True for admins; organizers get counts only, no names or emails. */
  pelny?: boolean;
  konta: { id: string; email: string | null; nazwa: string | null; created_at: string; pierwsze_wejscie: string }[];
}

const OKNA = [
  { klucz: 'turniej', etykieta: 'Cały turniej' },
  { klucz: '30', etykieta: '30 dni' },
  { klucz: '90', etykieta: '90 dni' },
] as const;
type Okno = (typeof OKNA)[number]['klucz'];

export default function StatystykiTurnieju({ turniejId, onRaport, dlaOrganizatora = false }: {
  turniejId: string;
  onRaport?: (r: RaportTurnieju | null) => void;
  /** The organizer panel tab: always the organizer's view, also for an admin
   *  (owner's decision 2026-12-20), so what an admin sees there is exactly
   *  what the organizer sees. The full view lives on the admin page. */
  dlaOrganizatora?: boolean;
}) {
  const [okno, setOkno] = useState<Okno>('turniej');
  const [dane, setDane] = useState<RaportTurnieju | null>(null);
  const [aktywnosc, setAktywnosc] = useState<AktywnoscTurnieju | null>(null);
  const [wiecej, setWiecej] = useState<WiecejOTurnieju | null>(null);
  const [zaangazowanie, setZaangazowanie] = useState<Zaangazowanie | null>(null);
  const [teraz, setTeraz] = useState<Teraz | null>(null);
  const [laduje, setLaduje] = useState(true);
  const [blad, setBlad] = useState<string | null>(null);
  const [dzien, setDzien] = useState<string | null>(null);
  // Daty turnieju znamy dopiero z pierwszego raportu; do tego czasu okno „wokół
  // turnieju” liczy się od ostatnich 30 dni.
  const [daty, setDaty] = useState<{ start: string; koniec: string | null } | null>(null);

  const zakres = useMemo(() => {
    const dzis = terazWPolsce().data;
    if (okno === 'turniej' && daty) {
      // Od dwóch tygodni przed startem (zapowiedzi, zapisy) do dziś: wyniki
      // i galerię ogląda się długo po turnieju, a ucięcie okna tydzień po
      // końcu dawało zera przy turniejach sprzed wdrożenia pomiaru (15.12.2026).
      const od = dodajDni(daty.start, -14);
      return { od: od < dzis ? od : dzis, do: dzis };
    }
    const n = okno === '90' ? 90 : 30;
    return { od: dodajDni(dzis, -(n - 1)), do: dzis };
  }, [okno, daty]);

  const wczytaj = useCallback(async () => {
    setLaduje(true);
    setBlad(null);
    const [{ data, error }, akt, wiec, zaang, tera] = await Promise.all([
      supabase.rpc('analityka_turnieju', { p_turniej: turniejId, p_od: zakres.od, p_do: zakres.do }),
      // Without migration 216/217 these are missing: the visit report still works.
      supabase.rpc('analityka_turnieju_aktywnosc', { p_turniej: turniejId }),
      supabase.rpc('analityka_turnieju_wiecej', { p_turniej: turniejId }),
      supabase.rpc('analityka_zaangazowanie', { p_od: zakres.od, p_do: zakres.do, p_turniej: turniejId }),
      supabase.rpc('analityka_teraz', { p_turniej: turniejId }),
    ]);
    if (error) setBlad(error.message);
    setAktywnosc(akt.error ? null : (akt.data as AktywnoscTurnieju | null));
    setWiecej(wiec.error ? null : (wiec.data as WiecejOTurnieju | null));
    setZaangazowanie(zaang.error ? null : (zaang.data as Zaangazowanie | null));
    setTeraz(tera.error ? null : (tera.data as Teraz | null));
    const r = (data as RaportTurnieju | null) ?? null;
    setDane(r);
    onRaport?.(r);
    if (r?.turniej && !daty) setDaty({ start: r.turniej.data_startu, koniec: r.turniej.data_konca });
    setLaduje(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turniejId, zakres, daty]);

  useEffect(() => { void wczytaj(); }, [wczytaj]);

  // Domyślnie dzień z największym ruchem (zwykle dzień turnieju).
  const wybranyDzien = dzien && dane?.dni.some((d) => d.dzien === dzien) ? dzien : najlepszyDzien(dane?.dni ?? []);
  const godziny = useMemo(() => (wybranyDzien ? godzinyDnia(dane?.godziny ?? [], wybranyDzien) : []), [dane, wybranyDzien]);
  const hosty = useMemo(() => zbijHosty(dane?.strony_odsylajace ?? []), [dane]);
  const t = dane?.turniej;
  const s = dane?.suma;
  const sumaZrodel = (dane?.zrodla ?? []).reduce((a, b) => a + b.goscie, 0);
  const sumaUrzadzen = (dane?.urzadzenia ?? []).reduce((a, b) => a + b.goscie, 0);

  const admin = !!dane?.pelny;
  const pelny = admin && !dlaOrganizatora;

  // Organizers get the tournament's statistics; Bojo's own analytics
  // (accounts, requests, road into a team) stays with admins.
  const sekcje = aktywnosc ? [...sekcjeRaportu(aktywnosc, pelny), ...sekcjeWiecej(wiecej, pelny)] : [];
  const zPomiarem = !!zaangazowanie && zaangazowanie.z_pomiarem > 0;

  return (
    <>
      {admin && dlaOrganizatora && (
        <p className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700" data-testid="widok-organizatora">
          Tak te statystyki widzi organizator. Pełne dane Bojo (konta, prośby, droga do drużyny, czas wizyt):{' '}
          <Link href={`/admin/analityka/turnieje/${turniejId}`} className="font-semibold text-primary-700 underline">
            analityka turnieju
          </Link>
          .
        </p>
      )}
      {sekcje.length > 0 && (
        <section className="mb-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Turniej w liczbach</h2>
              <p className="text-xs text-slate-500">
                {pelny
                  ? 'Z danych turnieju, od jego ogłoszenia: drużyny, kapitanowie, konta, kody, mecze.'
                  : 'Z danych turnieju, od jego ogłoszenia: drużyny, mecze, kibice, sponsorzy.'}
              </p>
            </div>
            <Link
              href={`/turnieje/${turniejId}/raport${dlaOrganizatora ? '?dla=organizatora' : ''}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-700 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-800"
            >
              <FileText className="h-4 w-4" aria-hidden /> Raport PDF
            </Link>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {sekcje.map((sek) => (
              <Karta key={sek.tytul} tytul={sek.tytul}>
                <dl className="divide-y divide-slate-100 text-sm">
                  {sek.wiersze.map((w) => (
                    <div key={w.etykieta} className="flex items-baseline justify-between gap-3 py-1.5">
                      <dt className="min-w-0 text-slate-700">
                        {w.etykieta}
                        {w.dopisek && <span className="block text-xs text-slate-500">{w.dopisek}</span>}
                      </dt>
                      <dd className="shrink-0 font-semibold tabular-nums text-slate-900">{w.wartosc}</dd>
                    </div>
                  ))}
                </dl>
              </Karta>
            ))}
          </div>
        </section>
      )}

      <h2 className="mb-3 text-lg font-bold text-slate-900">Oglądalność</h2>
      <div className="mb-5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Okres">
        {OKNA.map((o) => (
          <button
            key={o.klucz}
            type="button"
            onClick={() => setOkno(o.klucz)}
            aria-pressed={okno === o.klucz}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${okno === o.klucz ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            {o.etykieta}
          </button>
        ))}
        <span className="text-xs text-slate-500">{krotkaData(zakres.od)} – {krotkaData(zakres.do)}</span>
        <button
          type="button"
          onClick={() => void wczytaj()}
          disabled={laduje}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${laduje ? 'animate-spin' : ''}`} aria-hidden /> Odśwież
        </button>
      </div>
      <p className="mb-4 text-xs text-slate-500">
        Liczymy publiczność: bez organizatorów, obsługi turnieju i administratorów. „Osoba” to jedna przeglądarka w danym dniu
        (bez cookies), więc ten sam kibic w dwa dni liczy się dwa razy.
      </p>

      {blad && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">Nie udało się wczytać raportu: {blad}</p>}

      <div className={`mb-3 grid grid-cols-2 gap-3 ${pelny ? 'md:grid-cols-5' : 'md:grid-cols-3'}`}>
        <Liczba etykieta="Odwiedzający" wartosc={s?.goscie ?? '…'} pod="różne osoby w każdym dniu" wyroznij />
        <Liczba etykieta="Spoza Bojo" wartosc={s?.z_zewnatrz ?? '…'} pod="przyszli linkiem, z QR, z Google" />
        <Liczba etykieta="Wyświetlenia" wartosc={s?.odslony ?? '…'} pod={s?.goscie ? `${(s.odslony / s.goscie).toFixed(1).replace('.', ',')} na osobę` : undefined} />
        {pelny && (
          <>
            <Liczba etykieta="Zalogowani" wartosc={s?.zalogowani ?? '…'} pod="różne konta" />
            <Liczba etykieta="Nowe konta" wartosc={s?.nowe_konta ?? '…'} pod="założone po wejściu na turniej" />
          </>
        )}
      </div>
      {(teraz || zPomiarem) && (
        <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {teraz && (
            <Liczba
              etykieta="Teraz na stronie"
              wartosc={teraz.teraz}
              pod={`w ostatniej godzinie ${teraz.ostatnia_godzina}${teraz.ekrany ? `, ekran włączony` : ''}`}
            />
          )}
          {zPomiarem && (
            <>
              {pelny && <Liczba etykieta="Typowa wizyta" wartosc={czasCzytelnie(zaangazowanie.mediana_wizyty_s)} pod="mediana czasu na stronach turnieju" />}
              <Liczba etykieta="Łączny czas oglądania" wartosc={czasCzytelnie(zaangazowanie.czas_laczny_s)} pod="wszystkich osób razem" />
              {pelny && (
                <Liczba
                  etykieta="Zostali dłużej niż minutę"
                  wartosc={zaangazowanie.ponad_minute}
                  pod={`z ${zaangazowanie.wizyty} wizyt${zaangazowanie.pwa ? `, ${zaangazowanie.pwa} z aplikacji` : ''}`}
                />
              )}
            </>
          )}
        </div>
      )}
      {t && (
        <p className="mb-5 text-sm text-slate-600">
          {t.druzyny} drużyn · {t.zawodnicy} zawodników na listach
          {pelny && <>, z tego {t.zawodnicy_z_kontem} z kontem w Bojo{t.zawodnicy ? ` (${procent(t.zawodnicy_z_kontem, t.zawodnicy)}%)` : ''}</>}
          {' '}· mecze {t.mecze_rozegrane}/{t.mecze}
          {s?.pierwsze && <> · pierwsze wejście {kiedy(s.pierwsze)}, ostatnie {kiedy(s.ostatnie)}</>}
        </p>
      )}

      {dane && dane.dni.length > 0 && (
        <div className="mb-5 grid gap-5 md:grid-cols-2">
          <Karta tytul="Dzień po dniu" opis="Kliknij dzień, żeby zobaczyć go godzina po godzinie.">
            <ul className="space-y-1">
              {dane.dni.map((d) => {
                const max = Math.max(1, ...dane.dni.map((x) => x.goscie));
                const aktywny = d.dzien === wybranyDzien;
                return (
                  <li key={d.dzien}>
                    <button
                      type="button"
                      onClick={() => setDzien(d.dzien)}
                      aria-pressed={aktywny}
                      className={`flex w-full items-center gap-3 rounded-lg px-2 py-1 text-left text-sm ${aktywny ? 'bg-primary-50' : 'hover:bg-slate-50'}`}
                    >
                      <span className="w-16 shrink-0 text-slate-600">{krotkaData(d.dzien)}</span>
                      <span className="h-2 flex-1 rounded-full bg-slate-100">
                        <span className="block h-2 rounded-full bg-primary-600" style={{ width: `${(d.goscie / max) * 100}%` }} />
                      </span>
                      <span className="w-20 shrink-0 text-right tabular-nums font-semibold text-slate-900">
                        {d.goscie} <span className="text-xs font-normal text-slate-500">os.</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Karta>
          <Karta tytul={wybranyDzien ? `Godziny: ${krotkaData(wybranyDzien)}` : 'Godziny'} opis="Różne osoby w każdej godzinie (czas polski).">
            <SlupkiPionowe
              dane={godziny.map((g) => ({
                klucz: String(g.godzina),
                podpis: String(g.godzina),
                pokazPodpis: g.godzina % 3 === 0,
                wartosc: g.goscie,
                opis: `${String(g.godzina).padStart(2, '0')}:00–${String(g.godzina).padStart(2, '0')}:59: ${g.goscie} osób, ${g.odslony} wyświetleń`,
              }))}
            />
          </Karta>
        </div>
      )}

      <div className="mb-5 grid gap-5 md:grid-cols-2">
        <Karta tytul="Co oglądali" opis="Podstrony i zakładki turnieju.">
          <ListaSlupkow
            pozycje={(dane?.podstrony ?? []).map((p) => ({
              klucz: `${p.podstrona}-${p.zakladka}`, nazwa: nazwaPodstrony(p.podstrona, p.zakladka), wartosc: p.goscie, dopisek: `${p.odslony} wyśw.`,
            }))}
          />
        </Karta>
        {zPomiarem && (
          <Karta tytul="Gdzie zostawali najdłużej" opis="Łączny czas na podstronie; obok typowy czas jednego wejścia. Mierzony od 15.12.2026.">
            <ListaSlupkow
              pozycje={[...zaangazowanie.strony]
                .filter((p) => p.czas_laczny_s > 0)
                .sort((a, b) => b.czas_laczny_s - a.czas_laczny_s)
                .map((p) => ({
                  klucz: `${p.podstrona}-${p.zakladka}`,
                  nazwa: nazwaPodstrony(p.podstrona, p.zakladka),
                  wartosc: p.czas_laczny_s,
                  pokaz: czasCzytelnie(p.czas_laczny_s),
                  dopisek: `typowo ${czasCzytelnie(p.mediana_s)}`,
                }))}
              pusto="Brak pomiaru czasu."
            />
          </Karta>
        )}
        <Karta tytul="Skąd przyszli">
          <ListaSlupkow
            pozycje={(dane?.zrodla ?? []).map((z) => ({
              klucz: z.zrodlo, nazwa: ETYKIETY_ZRODEL[z.zrodlo] ?? z.zrodlo, wartosc: z.goscie, dopisek: `${procent(z.goscie, sumaZrodel) ?? 0}%`,
            }))}
          />
          {hosty.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-medium text-slate-500">Strony, które odesłały</p>
              <ListaSlupkow pozycje={hosty.map((h) => ({ klucz: h.nazwa, nazwa: h.nazwa, wartosc: h.goscie }))} limit={8} />
            </div>
          )}
        </Karta>
        <Karta tytul="Kody QR" opis="Liczą się kody wydrukowane albo pokazane po 15.12.2026; starsze plakaty nie mają znacznika i wpadają w „Bezpośrednio”.">
          <ListaSlupkow
            pozycje={(dane?.kampanie ?? []).map((k) => ({ klucz: k.kampania, nazwa: ETYKIETY_KAMPANII[k.kampania] ?? k.kampania, wartosc: k.goscie }))}
            pusto="Nikt nie wszedł z oznaczonego kodu QR."
          />
        </Karta>
        <Karta tytul="Najczęściej oglądane mecze">
          <ListaSlupkow
            pozycje={(dane?.mecze ?? []).map((m) => ({ klucz: m.numer, nazwa: `M${m.numer}${m.para ? ` · ${m.para}` : ''}`, wartosc: m.goscie }))}
            pusto="Nikt nie otwierał stron pojedynczych meczów."
          />
        </Karta>
        <Karta tytul="Drużyny" opis="Strona drużyny oraz linki drużyny i kapitana.">
          <ListaSlupkow
            pozycje={(dane?.druzyny ?? []).map((d) => ({ klucz: d.nazwa, nazwa: d.nazwa, wartosc: d.goscie }))}
            pusto="Nikt nie otwierał stron drużyn."
          />
        </Karta>
        <Karta tytul="Urządzenia i miasta">
          <ListaSlupkow
            pozycje={(dane?.urzadzenia ?? []).map((u) => ({
              klucz: u.urzadzenie, nazwa: ETYKIETY_URZADZEN[u.urzadzenie] ?? u.urzadzenie, wartosc: u.goscie, dopisek: `${procent(u.goscie, sumaUrzadzen) ?? 0}%`,
            }))}
          />
          {(dane?.miasta.length ?? 0) > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <ListaSlupkow pozycje={(dane?.miasta ?? []).map((m) => ({ klucz: m.miasto, nazwa: m.miasto, wartosc: m.goscie }))} limit={8} />
            </div>
          )}
        </Karta>
      </div>

      {pelny && (
      <Karta
        tytul={`Konta założone po wejściu na turniej (${dane?.konta.length ?? 0})`}
        opis="Konto założone tego samego dnia, po pierwszym wejściu na ten turniej z tej samej przeglądarki."
      >
        {!dane || dane.konta.length === 0 ? (
          <p className="text-sm text-slate-500">Brak.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {dane.konta.map((k) => (
              <li key={k.id} className="py-2 sm:flex sm:items-center sm:justify-between sm:gap-3">
                <span className="block min-w-0 truncate">
                  <Link href={`/gracz/${k.id}`} className="font-medium text-primary-700 hover:underline">{k.nazwa || k.email || k.id}</Link>
                  {k.nazwa && k.email && <span className="ml-2 text-xs text-slate-500">{k.email}</span>}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500 sm:mt-0 sm:shrink-0">
                  wszedł {kiedy(k.pierwsze_wejscie)}, konto {kiedy(k.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Karta>
      )}
    </>
  );
}
