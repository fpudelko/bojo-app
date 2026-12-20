'use client';

// RAPORT TURNIEJU (2026-12-15, prośba właściciela: „wygenerować raport w PDF
// i przesłać”). Arkusze A4 jak plakat i instrukcja: rozmiary w `em` od
// szerokości arkusza, podgląd = wydruk, bez ramki aplikacji
// (`jestSciezkaWidgetu()`). „Pobierz PDF” robi zdjęcie każdego arkusza
// (`pdfZArkuszy()`), „Wyślij” podaje plik do arkusza systemowego (WhatsApp,
// poczta). Kolory arkusza są wpisane wprost (hex), bo ciemny motyw aplikacji
// przemalowuje `bg-white` i `text-slate-*`, a kartka ma być papierem.
// Sekcje i ich kolejność: `lib/raportTurnieju.ts`, wspólne z zakładką „Statystyki”.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { Download, Printer, Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getTurniej } from '@/lib/turnieje';
import { useWstecz } from '@/lib/historia';
import { terazWPolsce } from '@/lib/czasPolski';
import { krotkaData } from '@/lib/analitykaRaporty';
import { LogoIcon } from '@/components/Logo';
import {
  liczbyGlowne, rozlozNaStrony, sekcjaOgladalnosci, sekcjeRaportu, sekcjeWiecej,
  type AktywnoscTurnieju, type OgladalnoscDoRaportu, type SekcjaRaportu, type WiecejOTurnieju, type Zaangazowanie,
} from '@/lib/raportTurnieju';
import { nazwaPlikuPdf, pdfZArkuszy, udostepnijPlik, zapiszPlik } from '@/lib/pobierzPdf';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Wejścia liczymy od wdrożenia pomiaru (migracja 214); wcześniej nic nie ma.
const POCZATEK_POMIARU = '2026-12-15';

// Pojemność kolumny w „wierszach” (`wysokoscSekcji()`), dobrana do rozmiarów niżej.
const POJEMNOSC_PIERWSZEJ = 31;
const POJEMNOSC = 43;

interface MetaTurnieju {
  nazwa: string; data_startu: string; data_konca: string | null; miasto: string | null;
  organizator: string | null; format: string;
}

type Stan = 'laduje' | 'brak-dostepu' | 'brak' | 'gotowe';

function Sekcja({ s }: { s: SekcjaRaportu }) {
  return (
    <section className="mb-[1em] break-inside-avoid">
      <h2 className="mb-[0.4em] border-b-[0.12em] border-primary-700 pb-[0.2em] text-[0.95em] font-extrabold leading-[1.2] text-primary-800">
        {s.tytul}
      </h2>
      <dl>
        {s.wiersze.map((w) => (
          <div key={w.etykieta} className="flex items-baseline justify-between gap-[0.8em] border-b-[0.06em] border-[#ECEAE5] py-[0.25em] text-[0.8em] leading-[1.3]">
            <dt className="min-w-0 text-[#1A1D21]">
              {w.etykieta}
              {w.dopisek && <span className="block text-[0.75em] leading-[1.2] text-[#64748b]">{w.dopisek}</span>}
            </dt>
            <dd className="shrink-0 font-bold tabular-nums text-[#1A1D21]">{w.wartosc}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function RaportClient() {
  const { id } = useParams<{ id: string }>();
  const wstecz = useWstecz(`/turnieje/${id}/panel?tab=statystyki`);
  const [stan, setStan] = useState<Stan>('laduje');
  const [meta, setMeta] = useState<MetaTurnieju | null>(null);
  const [aktywnosc, setAktywnosc] = useState<AktywnoscTurnieju | null>(null);
  const [ogladalnosc, setOgladalnosc] = useState<OgladalnoscDoRaportu | null>(null);
  // Migracja 217: sponsorzy, droga do drużyny, po turnieju, czas na stronie.
  // Bez niej raport powstaje jak wcześniej.
  const [wiecej, setWiecej] = useState<WiecejOTurnieju | null>(null);
  // Admin (`pelny` from `analityka_turnieju`): Bojo's own analytics on top
  // of the organizer's report. An admin can switch to the organizer's
  // version before sending the PDF on, so internal numbers do not leak out
  // with a file the admin forwards.
  const [admin, setAdmin] = useState(false);
  const [dlaOrganizatora, setDlaOrganizatora] = useState(false);
  const pelny = admin && !dlaOrganizatora;
  // Opened from the organizer panel (`?dla=organizatora`): start with the
  // organizer's version. Read after mount, not via useSearchParams (see AGENTS.md).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('dla') === 'organizatora') setDlaOrganizatora(true);
  }, []);
  const [zaangazowanie, setZaangazowanie] = useState<Zaangazowanie | null>(null);
  const [plik, setPlik] = useState<'gotowe' | 'robie' | 'blad' | 'pobrano'>('gotowe');
  const arkusze = useRef<(HTMLElement | null)[]>([]);
  const dzis = terazWPolsce().data;

  useEffect(() => {
    let aktualne = true;
    (async () => {
      const turniejId = UUID.test(id) ? id : (await getTurniej(id).catch(() => null))?.id;
      if (!turniejId) { if (aktualne) setStan('brak'); return; }
      const [akt, ogl, wiec, zaang] = await Promise.all([
        supabase.rpc('analityka_turnieju_aktywnosc', { p_turniej: turniejId }),
        supabase.rpc('analityka_turnieju', { p_turniej: turniejId, p_od: POCZATEK_POMIARU, p_do: terazWPolsce().data }),
        supabase.rpc('analityka_turnieju_wiecej', { p_turniej: turniejId }),
        supabase.rpc('analityka_zaangazowanie', { p_od: POCZATEK_POMIARU, p_do: terazWPolsce().data, p_turniej: turniejId }),
      ]);
      if (!aktualne) return;
      if (akt.error || ogl.error) { setStan(akt.error?.code === '42501' || ogl.error?.code === '42501' ? 'brak-dostepu' : 'brak'); return; }
      const raport = ogl.data as (OgladalnoscDoRaportu & { turniej: MetaTurnieju | null; pelny?: boolean }) | null;
      if (!raport?.turniej || !akt.data) { setStan('brak'); return; }
      setMeta(raport.turniej);
      setAdmin(!!raport.pelny);
      setAktywnosc(akt.data as AktywnoscTurnieju);
      setOgladalnosc(raport);
      setWiecej(wiec.error ? null : (wiec.data as WiecejOTurnieju | null));
      setZaangazowanie(zaang.error ? null : (zaang.data as Zaangazowanie | null));
      setStan('gotowe');
    })();
    return () => { aktualne = false; };
  }, [id]);

  const sekcje = useMemo(() => {
    if (!aktywnosc) return [];
    const lista = sekcjeRaportu(aktywnosc, pelny);
    const ogl = sekcjaOgladalnosci(ogladalnosc, krotkaData, zaangazowanie, pelny);
    // Oglądalność zaraz po ludziach: to pierwsze pytanie organizatora i sponsora.
    // U organizatora „ludzie” to jedna sekcja (drużyny), u admina dwie (+ konta).
    const poLudziach = Math.min(pelny ? 2 : 1, lista.length);
    if (ogl) lista.splice(poLudziach, 0, ogl);
    // Sponsorzy tuż za oglądalnością (to dla nich organizator wysyła raport),
    // reszta na końcu.
    const dodatki = sekcjeWiecej(wiecej, pelny);
    const sponsorzy = dodatki.filter((d) => d.tytul === 'Sponsorzy');
    const reszta = dodatki.filter((d) => d.tytul !== 'Sponsorzy');
    const poOgladalnosci = ogl ? lista.indexOf(ogl) + 1 : poLudziach;
    lista.splice(poOgladalnosci, 0, ...sponsorzy);
    return [...lista, ...reszta];
  }, [aktywnosc, ogladalnosc, wiecej, zaangazowanie, pelny]);
  const strony = useMemo(() => rozlozNaStrony(sekcje, POJEMNOSC_PIERWSZEJ, POJEMNOSC), [sekcje]);

  if (stan === 'laduje') {
    return <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-500">Przygotowuję raport…</div>;
  }
  if (stan !== 'gotowe' || !meta || !aktywnosc) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 text-center text-slate-600">
        {stan === 'brak-dostepu'
          ? 'Raport tego turnieju nie jest dla Ciebie dostępny. Statystyki udostępnia organizatorom zespół Bojo.'
          : 'Nie ma takiego turnieju albo link jest nieaktualny.'}
      </div>
    );
  }

  const nazwaPliku = nazwaPlikuPdf(meta.nazwa, pelny ? 'raport-bojo' : 'raport');
  const zrobPlik = async (): Promise<Blob | null> => {
    setPlik('robie');
    try {
      const pdf = await pdfZArkuszy(arkusze.current.filter((x): x is HTMLElement => !!x));
      setPlik('gotowe');
      return pdf;
    } catch {
      setPlik('blad');
      return null;
    }
  };
  const pobierz = async () => {
    const pdf = await zrobPlik();
    if (pdf) { zapiszPlik(pdf, nazwaPliku); setPlik('pobrano'); }
  };
  const wyslij = async () => {
    const pdf = await zrobPlik();
    if (!pdf) return;
    // Bez udostępniania plików (komputer) zostaje pobranie.
    if (!(await udostepnijPlik(pdf, nazwaPliku, `Raport: ${meta.nazwa}`))) { zapiszPlik(pdf, nazwaPliku); setPlik('pobrano'); }
  };

  const termin = `${krotkaData(meta.data_startu)}${meta.data_konca && meta.data_konca !== meta.data_startu ? ` – ${krotkaData(meta.data_konca)}` : ''}`;
  const glowne = liczbyGlowne(aktywnosc, ogladalnosc && ogladalnosc.suma.goscie > 0 ? ogladalnosc.suma.goscie : null, pelny);
  const bezPomiaru = !ogladalnosc || ogladalnosc.suma.goscie === 0;

  return (
    <div className="min-h-screen bg-slate-200 px-4 py-4 sm:py-6">
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        .rp-ramka { container-type: inline-size; }
        .rp-arkusz {
          font-size: 2.1cqw; aspect-ratio: 210 / 297; width: 100%;
          -webkit-print-color-adjust: exact; print-color-adjust: exact;
        }
        @media print {
          html, body { background: #fff !important; }
          body * { visibility: hidden; }
          .rp-ramka, .rp-ramka * { visibility: visible; }
          .rp-ramka { position: absolute; left: 0; top: 0; width: 100%; max-width: none; margin: 0; }
          .rp-arkusz { box-shadow: none; margin: 0; break-after: page; }
        }
      `}</style>

      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center gap-2 print:hidden">
        <button type="button" onClick={wstecz} className="min-h-[40px] rounded-xl px-3 text-sm font-medium text-slate-700 hover:bg-slate-300">
          ← Wróć
        </button>
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void wyslij()}
            disabled={plik === 'robie'}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800 disabled:opacity-60"
          >
            <Send className="h-4 w-4" aria-hidden /> {plik === 'robie' ? 'Przygotowuję…' : 'Wyślij PDF'}
          </button>
          <button
            type="button"
            onClick={() => void pobierz()}
            disabled={plik === 'robie'}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-primary-700 bg-white px-4 text-sm font-semibold text-primary-800 hover:bg-primary-50 disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden /> Pobierz
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-primary-700 bg-white px-4 text-sm font-semibold text-primary-800 hover:bg-primary-50"
          >
            <Printer className="h-4 w-4" aria-hidden /> Drukuj
          </button>
        </div>
        <p className="w-full text-xs text-slate-600">
          {plik === 'blad'
            ? 'Nie udało się przygotować PDF. Spróbuj „Drukuj” i w oknie drukowania wybierz „Zapisz jako PDF”.'
            : plik === 'pobrano'
              ? `Zapisano ${nazwaPliku}.`
              : '„Wyślij PDF” otwiera udostępnianie telefonu (WhatsApp, Messenger, poczta). Na komputerze plik się pobierze.'}
        </p>
        {admin && (
          <div className="w-full rounded-xl border border-slate-300 bg-white p-3" data-testid="wersja-raportu">
            <div role="group" aria-label="Wersja raportu" className="inline-flex rounded-lg bg-slate-100 p-1">
              {([
                { dla: false, etykieta: 'Pełny (Bojo)' },
                { dla: true, etykieta: 'Dla organizatora' },
              ] as const).map((w) => (
                <button
                  key={w.etykieta}
                  type="button"
                  aria-pressed={dlaOrganizatora === w.dla}
                  onClick={() => { setDlaOrganizatora(w.dla); setPlik('gotowe'); }}
                  className={`min-h-[36px] rounded-md px-3 text-sm font-semibold ${dlaOrganizatora === w.dla ? 'bg-primary-700 text-white' : 'text-slate-700 hover:bg-slate-200'}`}
                >
                  {w.etykieta}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-600">
              {dlaOrganizatora
                ? 'Taki raport widzi organizator: drużyny, mecze, oglądalność, sponsorzy. Ten plik możesz mu wysłać.'
                : 'Pełny raport z analityką Bojo (konta, prośby, droga do drużyny, po turnieju). Tylko dla nas: nie wysyłaj go organizatorowi.'}
            </p>
          </div>
        )}
      </div>

      <div className="rp-ramka mx-auto max-w-[210mm] space-y-4 print:space-y-0">
        {strony.map((kolumny, nr) => (
          <article
            key={nr}
            ref={(el) => { arkusze.current[nr] = el; }}
            className="rp-arkusz flex flex-col bg-[#ffffff] px-[1.8em] py-[1.6em] text-[#1A1D21] shadow-xl"
          >
            {nr === 0 ? (
              <header className="mb-[1.2em] rounded-[1em] bg-primary-700 px-[1.3em] pb-[1em] pt-[0.9em] text-[#ffffff]">
                <p className="text-[0.75em] font-extrabold uppercase tracking-[0.14em] text-primary-100">Raport turnieju · Bojo</p>
                <h1 className="mt-[0.3em] text-[1.9em] font-black leading-[1.05] tracking-tight [overflow-wrap:anywhere]">{meta.nazwa}</h1>
                <p className="mt-[0.35em] text-[0.9em] font-semibold text-primary-100">
                  {termin}{meta.miasto ? ` · ${meta.miasto}` : ''}{meta.organizator ? ` · organizator: ${meta.organizator}` : ''}
                </p>
              </header>
            ) : (
              <header className="mb-[1em] flex items-center justify-between border-b-[0.1em] border-[#E4E2DD] pb-[0.5em] text-[0.8em] text-[#64748b]">
                <span className="font-bold text-primary-800">{meta.nazwa}</span>
                <span>Raport turnieju · Bojo</span>
              </header>
            )}

            {nr === 0 && (
              <div className="mb-[1.2em] grid grid-cols-5 gap-[0.5em]">
                {glowne.map((g) => (
                  <div key={g.etykieta} className="rounded-[0.7em] border-[0.1em] border-primary-200 bg-[#F3F8F5] px-[0.6em] py-[0.55em]">
                    <p className="text-[1.6em] font-black leading-none tabular-nums text-primary-800">{g.wartosc}</p>
                    <p className="mt-[0.35em] text-[0.68em] font-semibold leading-[1.2] text-[#1A1D21]">{g.etykieta}</p>
                    {g.dopisek && <p className="text-[0.6em] leading-[1.2] text-[#64748b]">{g.dopisek}</p>}
                  </div>
                ))}
              </div>
            )}

            <div className="grid flex-1 grid-cols-2 gap-x-[1.6em] overflow-hidden">
              {kolumny.map((kolumna, k) => (
                <div key={k} className="min-w-0">
                  {kolumna.map((s) => <Sekcja key={s.tytul} s={s} />)}
                </div>
              ))}
            </div>

            <footer className="mt-[0.8em] border-t-[0.1em] border-[#E4E2DD] pt-[0.5em] text-[0.62em] leading-[1.35] text-[#64748b]">
              {nr === strony.length - 1 && (
                <p className="mb-[0.4em]">
                  {bezPomiaru
                    ? 'Wejścia na strony Bojo liczy od 15.12.2026; dla wcześniejszych dni raport opiera się na danych turnieju (drużyny, składy, mecze).'
                    : 'Oglądalność liczona bez ciasteczek: „osoba” to jedna przeglądarka w danym dniu, bez obsługi turnieju. Wejścia liczone od 15.12.2026.'}
                  {pelny && ' „Nowe konta” to konta związane z turniejem, założone po jego ogłoszeniu.'}
                </p>
              )}
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-[0.5em]">
                  <LogoIcon size={18} className="h-[1.8em] w-[1.8em]" />
                  <strong className="text-primary-700">bojo.pl</strong>
                </span>
                <span>Stan na {krotkaData(dzis)} · strona {nr + 1} z {strony.length}</span>
              </div>
            </footer>
          </article>
        ))}
      </div>
    </div>
  );
}
