'use client';

// „Centrum dowodzenia" w dniu turnieju: panel organizatora od `lg`
// (2026-11-21, ocena „Gramy dla Marysi!” na komputerze). Na laptopie przy
// stoliku organizator ma widzieć naraz: mecz w toku, kolejne mecze, ostatnie
// wyniki i tabele grup. Do tej pory to były trzy miejsca (terminarz w panelu,
// Mecze i Tabele na stronie turnieju), a przy meczu co 14 minut oznaczało to
// przełączanie zakładek przy każdym gwizdku.
//
// OD 2026-11-27 TAKŻE NA TELEFONIE i w kolejności prowadzenia (test przed
// turniejem 28.11): na górze mecz w trakcie, wyróżniony; pod nim następne do
// rozegrania, każdy z „Start”; rozegrane niżej, w dwóch liniach z podpisem „zakończony”.
// Tabele grup stąd wypadły: są w zakładce Tabela, a tu tylko zasłaniały to,
// co prowadzący ma kliknąć za chwilę.
//
// Kolory wg AGENTS.md: zielony to mecz w toku i awans, niebieski „wymaga
// decyzji”, szary przerwy. Bez „opóźnienia” (decyzja właściciela
// z 2026-11-08, `postepTurnieju()`).
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Coffee, MapPin } from 'lucide-react';
import Button from '@/components/ui/Button';
import { nazwaSlotu } from '@/components/turnieje/KartaMeczu';
import { centrumTurnieju } from '@/lib/turniejPulpit';
import { terminarzZPrzerwami, bezNaglowkowDni, meczPrzed, etykietaFazyMeczu, czyMeczFazyKoncowej, naglowekFazyKoncowej } from '@/lib/turniejEtykiety';
import { czasGryMeczu } from '@/lib/zegarMeczu';
import { chwilaWPolsce } from '@/lib/czasPolski';
import { plural, withCount } from '@/lib/plural';
import type { Turniej, TurniejGrupa, TurniejMecz, TurniejPrzerwa, WierszTabeli } from '@/types';

export interface CentrumTurniejuProps {
  turniej: Turniej;
  mecze: TurniejMecz[];
  przerwy: TurniejPrzerwa[];
  druzynyPoId: Map<string, string>;
  meczePoId: Map<string, TurniejMecz>;
  arenyPoId: Map<string, string>;
  grupyPoId: ReadonlyMap<string, TurniejGrupa>;
  tabele: { grupa?: TurniejGrupa; wiersze: WierszTabeli[] }[];
  liczbaZgloszen: number;
  liczbaAren: number;
  teraz: Date;
  /** Akcje: wywołujący zapisuje i odświeża dane panelu. */
  onRozpocznij: (m: TurniejMecz) => void;
  onZakoncz: (m: TurniejMecz) => void;
  /** Pełna konsola meczu w toku, ta sama co na stronie meczu (2026-12-04). */
  konsolaMeczu: (m: TurniejMecz) => ReactNode;
  /** Przycisk „Przesuń terminarz” w nagłówku następnych meczów (2026-12-04). */
  przesunTerminarz?: ReactNode;
}

/** Ile następnych meczów na telefonie i od `lg` (lista przewija się w okienku). */
const NAJBLIZSZE_TELEFON = 4;
const NAJBLIZSZE_LG = 16;

const karta = 'rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm';
const naglowek = 'mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400';

const godzina = (m: Pick<TurniejMecz, 'zaplanowanyAt'>) =>
  m.zaplanowanyAt ? chwilaWPolsce(m.zaplanowanyAt).godzina.slice(0, 5) : '--:--';

export default function CentrumTurnieju({
  turniej, mecze, przerwy, druzynyPoId, meczePoId, arenyPoId, grupyPoId,
  liczbaZgloszen, liczbaAren, teraz, onRozpocznij, onZakoncz, konsolaMeczu, przesunTerminarz,
}: CentrumTurniejuProps) {
  // DŁUŻSZA LISTA NASTĘPNYCH (2026-12-04, próba Lubonia): przy czterech
  // meczach karta obok meczu w toku była w połowie pusta. Od `lg` lista ma
  // NAJBLIZSZE_LG meczów i przewija się w swoim okienku; na telefonie
  // zostają cztery, bo tam lista stoi pod meczem w toku, nie obok.
  const c = centrumTurnieju(mecze, teraz, {
    najblizsze: NAJBLIZSZE_LG, ostatnie: 6, liczbaAren, czasMeczuMin: turniej.czasMeczuMin, czasMeczuPucharMin: turniej.czasMeczuPucharMin,
  });
  // Boisko małym drukiem w wierszu meczu, tylko przy kilku arenach: przy
  // jednej powtarzałoby się w każdym wierszu (2026-12-04, Luboń: 3 boiska).
  const boisko = (m: TurniejMecz) => (liczbaAren > 1 && m.arenaId ? arenyPoId.get(m.arenaId) : undefined);
  const nazwa = (m: TurniejMecz, s: 'a' | 'b') => nazwaSlotu(m, s, druzynyPoId, meczePoId, grupyPoId);
  // „Gr. A” nad godziną w wierszu meczu (2026-11-27).
  // Mecze końcowe po krótkiej nazwie: „Mecz o 3. miejsce” nie mieści się nad godziną.
  const fazaKrotko = (m: TurniejMecz) => m.faza === 'o_3_miejsce' ? 'o 3. m.'
    : m.faza === 'final' ? 'Finał'
    : etykietaFazyMeczu(m, grupyPoId).replace(/^Grupa (pół)?finałowa /, 'Gr. ').replace(/^Grupa o miejsca /, 'o m. ').replace(/^Mecz o (\d+)\. miejsce$/, 'o $1. m.').replace(/^Grupa /, 'Gr. ');
  const para = (m: TurniejMecz) => `${nazwa(m, 'a')} – ${nazwa(m, 'b')}`;
  const adresMeczu = (m: TurniejMecz) => `/turnieje/${turniej.id}/mecz/${m.id}`;
  // Rozpocząć można tylko mecz na wolnej arenie (`doRozpoczecia`).
  const nastepny = c.doRozpoczecia;

  const tytulFazyKoncowej = naglowekFazyKoncowej(grupyPoId.values());
  const meczeFazyKoncowej = mecze
    .filter((m) => czyMeczFazyKoncowej(m, grupyPoId))
    .filter((m) => m.status === 'zaplanowany' || m.status === 'trwa')
    .sort((a, b) => (a.zaplanowanyAt ?? '').localeCompare(b.zaplanowanyAt ?? '') || a.numer - b.numer)
    .slice(0, 4);
  const startFazyKoncowej = meczeFazyKoncowej[0];

  // ── Teraz ────────────────────────────────────────────────────────────────
  // MECZ W TOKU = KONSOLA ZE STRONY MECZU (2026-12-04, decyzja właściciela:
  // „niech Prowadź ma wszystko to, co na stronie meczu”). Wcześniej karta
  // miała własną, uboższą wersję: sam „+ GOL” bez kartek, bez listy goli
  // z poprawianiem strzelca, bez karnych i punktów koszykówki. Zielona ramka
  // zostaje: to wyróżnienie „teraz”, a konsola ma w środku własne karty.
  const kartaTerazCls = 'rounded-2xl border-2 border-primary-600 bg-primary-50/70 p-2 dark:border-primary-500 dark:bg-primary-950/30';
  const meczWToku = (m: TurniejMecz) => konsolaMeczu(m);

  // KILKA MECZÓW NARAZ (2026-12-04, Luboń: 3 boiska grają równolegle).
  // Do tej pory mecze w toku stały jeden pod drugim w jednej karcie, więc
  // trzeci był pod krawędzią ekranu. Od dwóch meczów w toku każdy dostaje
  // własną kartę i stają OBOK SIEBIE, a następne do rozegrania schodzą pod
  // nie (pomysł Jacha).
  const kilkaNaZywo = c.naZywo.length >= 2;
  const kartaTeraz = kilkaNaZywo ? (
    <div
      aria-label="Teraz"
      className={`grid min-w-0 grid-cols-1 gap-4 lg:col-span-2 lg:grid-cols-2 [&>*]:min-w-0 ${c.naZywo.length >= 3 ? 'xl:grid-cols-3' : ''}`}
    >
      {c.naZywo.map((m) => (
        <section key={m.id} className={kartaTerazCls} aria-label={`Mecz M${m.numer} w trakcie`}>
          {meczWToku(m)}
        </section>
      ))}
    </div>
  ) : (
    <section className={kartaTerazCls} aria-label="Teraz">
      {c.naZywo.length === 1 ? meczWToku(c.naZywo[0]) : nastepny ? (
        <>
          <p className={naglowek}>
            Teraz nic nie trwa · następny o {godzina(nastepny)}{boisko(nastepny) ? ` · ${boisko(nastepny)}` : ''}
          </p>
          <div className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1 break-words text-lg font-semibold text-ink">{para(nastepny)}</span>
            <Button onClick={() => onRozpocznij(nastepny)} className="shrink-0 min-h-[44px]">
              Rozpocznij M{nastepny.numer}
            </Button>
          </div>
          <Link prefetch={false} href={adresMeczu(nastepny)} className="text-xs font-medium text-slate-500 hover:text-ink dark:text-slate-400">
            Albo wpisz od razu wynik końcowy
          </Link>
        </>
      ) : (
        <>
          <p className={naglowek}>Teraz nic nie trwa</p>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {c.liczbaDoRozegrania > 0
              ? 'Kolejne mecze czekają na drużyny z poprzednich rund.'
              : 'Wszystkie mecze rozegrane.'}
          </p>
          {/* Koniec turnieju to moment, w którym organizator ma w głowie
              następny (2026-12-07, prośba właściciela po Luboniu). */}
          {c.liczbaDoRozegrania === 0 && c.liczbaRozegranych > 0 && (
            <Link
              prefetch={false}
              href="/turnieje/nowe"
              className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800"
            >
              Zorganizuj kolejny turniej
            </Link>
          )}
        </>
      )}
    </section>
  );

  // ── Najbliższe ───────────────────────────────────────────────────────────
  // Obok jednego meczu w toku karta rozciąga się do jego wysokości, a lista
  // przewija się w środku. Pod kilkoma meczami w toku stoi na całą szerokość.
  let licznikMeczow = 0;
  const kartaNajblizsze = (
    <section className={`${karta} flex flex-col ${kilkaNaZywo ? 'lg:col-span-2' : ''}`} aria-label="Najbliższe mecze">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className={`${naglowek} mb-0`}>Następne do rozegrania</p>
        {przesunTerminarz}
      </div>
      {c.najblizsze.length === 0 ? (
        <p className="text-sm text-slate-500">Nic więcej w terminarzu.</p>
      ) : (
        <div
          data-testid="lista-nastepnych"
          className={`-mx-1 divide-y divide-slate-100 px-1 dark:divide-slate-700 lg:min-h-0 lg:flex-1 lg:overflow-y-auto ${kilkaNaZywo
            // Pod kilkoma meczami w toku lista ma całą szerokość, więc idzie
            // W KOLUMNACH: przy trzech boiskach jeden rząd to jedna kolejka.
            ? 'lg:grid lg:max-h-[26rem] lg:grid-cols-2 lg:gap-x-6 lg:divide-y-0 xl:grid-cols-3'
            : 'lg:max-h-[34rem]'}`}
        >
          {bezNaglowkowDni(terminarzZPrzerwami(c.najblizsze, przerwy.filter((p) => new Date(p.doAt) > teraz), { ...turniej, poprzedni: meczPrzed(mecze, c.najblizsze[0]) })).map((w) => {
            // Na telefonie pierwsze NAJBLIZSZE_TELEFON meczów, reszta od `lg`.
            const tylkoSzeroko = licznikMeczow >= NAJBLIZSZE_TELEFON;
            if (w.typ === 'przerwa') {
              return (
                <p key={w.przerwaId ?? `p-${w.od}`} className={`my-1.5 items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-600 dark:bg-slate-700/60 dark:text-slate-300 lg:col-span-full ${tylkoSzeroko ? 'hidden lg:flex' : 'flex'}`}>
                  <Coffee className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                  <span className="min-w-0 truncate">{w.nazwa ?? 'Przerwa'} {w.od}–{w.do}</span>
                </p>
              );
            }
            licznikMeczow += 1;
            return (
              <WierszMeczu
                key={w.mecz.id}
                className={`${tylkoSzeroko ? 'hidden lg:flex' : 'flex'} ${kilkaNaZywo ? 'lg:border-b lg:border-slate-100 dark:lg:border-slate-700' : ''}`}
                godzina={godzina(w.mecz)}
                numer={w.mecz.numer}
                faza={fazaKrotko(w.mecz)}
                boisko={boisko(w.mecz)}
                druzyny={[nazwa(w.mecz, 'a'), nazwa(w.mecz, 'b')]}
                href={adresMeczu(w.mecz)}
                // „Start” na każdym meczu, który ma obie drużyny (2026-11-27):
                // prowadzący klika mecz, który faktycznie wychodzi na boisko.
                // Także pierwszy z listy, choć karta wyżej ma „Rozpocznij” (2026-11-27).
                akcja={w.mecz.druzynaAId && w.mecz.druzynaBId
                  ? { etykieta: 'Start', onClick: () => onRozpocznij(w.mecz) }
                  : undefined}
              />
            );
          })}
        </div>
      )}
      {c.liczbaDoRozegrania > c.najblizsze.length && (
        <a href="#terminarz" className="mt-2 inline-block text-sm font-medium text-primary-600">
          Cały terminarz ({c.liczbaDoRozegrania})
        </a>
      )}
    </section>
  );

  // ── Wymaga decyzji ───────────────────────────────────────────────────────
  const decyzje: { klucz: string; tresc: ReactNode }[] = [];
  for (const m of c.przeciagniete) {
    const minut = m.rozpoczetyAt ? Math.floor((teraz.getTime() - new Date(m.rozpoczetyAt).getTime()) / 60_000) : 0;
    decyzje.push({
      klucz: `dlugo-${m.id}`,
      tresc: (
        <button type="button" onClick={() => onZakoncz(m)} className="w-full text-left">
          M{m.numer} trwa już {minut} min (czas gry {czasGryMeczu(m, turniej)} min) · zakończ mecz
        </button>
      ),
    });
  }
  if (c.zaleglyStart) {
    const m = c.zaleglyStart;
    decyzje.push({
      klucz: 'start',
      tresc: (
        <button type="button" onClick={() => onRozpocznij(m)} className="w-full text-left">
          M{m.numer} miał zacząć się o {godzina(m)} · rozpocznij
        </button>
      ),
    });
  }
  if (liczbaZgloszen > 0) {
    decyzje.push({
      klucz: 'zgloszenia',
      tresc: (
        <Link prefetch={false} href={`/turnieje/${turniej.id}/panel?tab=druzyny`} className="block">
          {withCount(liczbaZgloszen, 'zgłoszenie', 'zgłoszenia', 'zgłoszeń')} {plural(liczbaZgloszen, 'czeka', 'czekają', 'czeka')} na decyzję
        </Link>
      ),
    });
  }
  // ALERTY NA GÓRZE, nie karta na dole (2026-11-21): to, co wymaga decyzji,
  // ma być pierwszą rzeczą na ekranie, a gdy nic nie czeka, nie zajmuje
  // miejsca. Niebieski: „wymaga decyzji” (AGENTS.md, kolorystyka).
  const pasekAlertow = decyzje.length > 0 && (
    <section aria-label="Wymaga decyzji" className="lg:col-span-2">
      <ul className="flex flex-wrap gap-2">
        {decyzje.map((d) => (
          <li key={d.klucz} className="min-w-0 flex-1 basis-80 rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300">
            {d.tresc}
          </li>
        ))}
      </ul>
    </section>
  );

  // ── Ostatnie wyniki ──────────────────────────────────────────────────────
  const kartaWyniki = (
    <section className={karta} aria-label="Ostatnie wyniki">
      <p className={naglowek}>Rozegrane</p>
      {c.ostatnie.length === 0 ? (
        <p className="text-sm text-slate-500">Jeszcze żaden mecz się nie skończył.</p>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-700">
          {c.ostatnie.map((m) => (
            <WierszRozegranego
              key={m.id}
              numer={m.numer}
              walkower={m.status === 'walkower'}
              druzyny={[
                { nazwa: nazwa(m, 'a'), wynik: m.wynikA, karne: m.karneA },
                { nazwa: nazwa(m, 'b'), wynik: m.wynikB, karne: m.karneB },
              ]}
              href={adresMeczu(m)}
            />
          ))}
        </div>
      )}
      {c.liczbaRozegranych > c.ostatnie.length && (
        <Link prefetch={false} href={`/turnieje/${turniej.id}?tab=wyniki`} className="mt-2 inline-block text-sm font-medium text-primary-600">
          Wszystkie rozegrane ({c.liczbaRozegranych})
        </Link>
      )}
    </section>
  );

  // ── Faza końcowa ─────────────────────────────────────────────────────────
  const kartaFinal = startFazyKoncowej && (
    <section className={karta} aria-label={tytulFazyKoncowej}>
      <p className={naglowek}>
        {tytulFazyKoncowej}
        {startFazyKoncowej.zaplanowanyAt ? ` · od ${godzina(startFazyKoncowej)}` : ''}
      </p>
      <div className="divide-y divide-slate-100 dark:divide-slate-700">
        {meczeFazyKoncowej.map((m) => (
          <WierszMeczu key={m.id} godzina={godzina(m)} numer={m.numer} faza={fazaKrotko(m)} boisko={boisko(m)} druzyny={[nazwa(m, 'a'), nazwa(m, 'b')]} href={adresMeczu(m)} />
        ))}
      </div>
    </section>
  );

  // Kolejność to kolejność pytań prowadzącego: co wymaga decyzji, co gra
  // teraz, co wychodzi następne, a na końcu co już było.
  return (
    <div className="mb-6 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
      {pasekAlertow}
      {/* Od `lg` mecz w toku po lewej, a KOLEJNE MECZE PO PRAWEJ (prośba
          właściciela z 2026-11-28): przy stoliku widać naraz, co się gra
          i co wychodzi po gwizdku. Wcześniej karta „Teraz” zajmowała całą
          szerokość, a następne mecze były dopiero pod nią. */}
      {kartaTeraz}
      {kartaNajblizsze}
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
        {kartaFinal}
        {kartaWyniki}
      </div>
    </div>
  );
}

/**
 * Rozegrany mecz w DWÓCH liniach (2026-11-27, uwaga właściciela: „przez
 * badge Zakończony nie widać nazwy drugiej drużyny”). Plakietka, numer,
 * wynik i „Popraw” w jednej linii zostawiały na 360 px kilka liter na obie
 * nazwy. Teraz drużyny stoją jedna pod drugą, każda z własnym wynikiem
 * (zwycięzca pogrubiony), a „Zakończony” to podpis przy numerze.
 */
function WierszRozegranego({ numer, walkower, druzyny, href }: {
  numer: number;
  walkower: boolean;
  druzyny: [{ nazwa: string; wynik: number; karne?: number }, { nazwa: string; wynik: number; karne?: number }];
  href: string;
}) {
  const [a, b] = druzyny;
  const karne = a.karne !== undefined && b.karne !== undefined;
  const wygrywa = (x: typeof a, y: typeof a) => x.wynik > y.wynik || (karne && x.wynik === y.wynik && (x.karne ?? 0) > (y.karne ?? 0));
  return (
    <div className="flex items-center gap-3 py-2 text-sm">
      <Link prefetch={false} href={href} className="min-w-0 flex-1">
        <span className="block text-xs text-slate-500 dark:text-slate-400">M{numer} · {walkower ? 'walkower' : 'zakończony'}</span>
        {[[a, b], [b, a]].map(([x, y], i) => (
          <span key={i} className={`flex items-baseline gap-2 ${wygrywa(x, y) ? 'font-semibold text-ink' : 'text-slate-600 dark:text-slate-300'}`}>
            <span className="min-w-0 flex-1 truncate">{x.nazwa}</span>
            {!walkower && (
              <span className="shrink-0 tabular-nums">
                {x.wynik}{karne && <span className="text-xs font-normal text-slate-400"> ({x.karne})</span>}
              </span>
            )}
          </span>
        ))}
      </Link>
      <Link prefetch={false} href={href} className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl border border-slate-300 px-3 text-sm font-medium text-ink hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700">
        Popraw
      </Link>
    </div>
  );
}

/**
 * Wiersz meczu do rozegrania (2026-11-27, uwaga z testu: „nie widać drugiej
 * drużyny M15”). Numer i grupa małym drukiem NAD godziną, a nazwy drużyn
 * mniejszą czcionką w dwóch równych połówkach: każda ucina się sama, więc
 * zawsze widać początek obu, zamiast pierwszej w całości i „Mł…”.
 */
function WierszMeczu({ godzina, numer, faza, boisko, druzyny, href, akcja, className = 'flex' }: {
  godzina?: string;
  numer: number;
  faza?: string;
  /** Boisko pod godziną, małym drukiem (tylko przy kilku arenach). */
  boisko?: string;
  /** Wyświetlanie wiersza (`flex` albo `hidden lg:flex`). */
  className?: string;
  druzyny: [string, string];
  href: string;
  akcja?: { etykieta: string; onClick?: () => void; href?: string };
}) {
  const przycisk = 'inline-flex min-h-[36px] shrink-0 items-center rounded-xl border border-slate-300 px-2.5 text-sm font-medium text-ink hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700';
  const [a, b] = druzyny;
  return (
    <div className={`${className} min-h-[48px] items-center gap-3 py-1.5`}>
      <span className="w-[4.5rem] shrink-0 leading-tight">
        <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">M{numer}{faza ? ` · ${faza}` : ''}</span>
        {godzina && <span className="block text-sm font-bold tabular-nums text-ink">{godzina}</span>}
        {boisko && (
          <span className="flex items-center gap-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden /><span className="truncate">{boisko}</span>
          </span>
        )}
      </span>
      <Link prefetch={false} href={href} title={`${a} – ${b}`} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 text-[13px] text-ink hover:underline">
        <span className="truncate text-right">{a}</span>
        <span className="text-slate-400" aria-hidden>:</span>
        <span className="truncate">{b}</span>
      </Link>
      {akcja && (akcja.href
        ? <Link prefetch={false} href={akcja.href} className={przycisk}>{akcja.etykieta}</Link>
        : <button type="button" onClick={akcja.onClick} className={przycisk}>{akcja.etykieta}</button>)}
    </div>
  );
}
