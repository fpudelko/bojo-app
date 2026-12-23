'use client';

import { slowoTurnieju } from '@/lib/rodzajTurnieju';
import { useAdres, useAdresTurniejuWPasku, useSekcjaTurnieju } from '@/lib/useAdres';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { MapPin, Undo2, Timer, ChevronRight, MoreHorizontal, Minus, Plus } from 'lucide-react';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import { useToast } from '@/lib/toast';
import { usePotwierdzenie } from '@/lib/usePotwierdzenie';
import { meczNaTymSamymBoisku, pytanieOZajeteBoisko } from '@/lib/turniejPulpit';
import RamkaTurnieju, { SZEROKOSC_TURNIEJU } from '@/components/turnieje/RamkaTurnieju';
import { withCount } from '@/lib/plural';
import { getTurniej } from '@/lib/turnieje';
import { useAuth } from '@/lib/auth';
import {
  getZgloszonyWynikMeczu, zglosWynikMeczu, przyjmijZgloszonyWynik, odrzucZgloszonyWynik, type WynikZgloszony,
} from '@/lib/turniejWynikiZgloszone';
import { getDruzynyZeSkladem } from '@/lib/turniejDruzyny';
import {
  getMecz, getMecze, getAreny, getZdarzenia, dodajZdarzenie, cofnijOstatnieZdarzenie,
  rozpocznijMecz, zakonczMecz, updateMecz, czyProwadziMecz, walkowerMeczu, wpiszWynikMeczu,
  wpiszWynikZeStrzelcami, cofnijWynikMeczu, resetujMecz, getGrupy,
  ustawStrzelca, dopiszZawodnikaWMeczu,
  zamienGolSamoboj, usunZdarzenie,
} from '@/lib/turniejMecze';
import {
  wynikZeZdarzen, wymaganeKarne, jestSportemSetowym, jestKoszykowka, wygranSetow,
  setOsiagnalProg, meczRozstrzygnietySetami, opisZasadSetow, wynikZSetow, rozdzielSety,
  czyWolnyLos, opisSetow, podpisPunktow, punktyTabeliZaMecz,
} from '@/lib/turniejWynik';
import { STATUS_MECZU, etykietaTerminuMeczu, etykietaFazyMeczu, porownajTermin, czyBezTerminu } from '@/lib/turniejEtykiety';
import ZmianaTerminuMeczu from '@/components/turnieje/ZmianaTerminuMeczu';
import { chwilaWPolsce } from '@/lib/czasPolski';
import { nazwaMiejscaWGrupie } from '@/lib/turniejFormat';
import ArkuszSkladu from '@/components/turnieje/ArkuszSkladu';
import {
  fazaZegara, sekundyPolowy, formatZegara, minutaMeczu, poCzasiePolowy,
  startZegara, pauzaZegara, koniecPolowy, zPolowami, type ZmianaZegara,
  czasGryMeczu,
} from '@/lib/zegarMeczu';
import type { Turniej, TurniejMecz, TurniejDruzyna, TurniejArena, TurniejZdarzenie, ZdarzenieTyp, TurniejGrupa } from '@/types';
import { kluczTurnieju as K, zPamieci } from '@/lib/turniejPamiec';
import EkranLadowania from '@/components/ui/EkranLadowania';

const TYTUL_ARKUSZA: Record<ZdarzenieTyp, string> = {
  gol: 'Kto strzelił?',
  punkty: 'Kto zdobył punkty?',
  samobojczy: 'Kto strzelił samobója?',
  zolta: 'Kto dostał żółtą kartkę?',
  czerwona: 'Kto dostał czerwoną kartkę?',
};

const ETYKIETA_ZDARZENIA: Record<ZdarzenieTyp, string> = {
  gol: '⚽ Gol', samobojczy: '⚽ Samobójczy', zolta: '🟨 Żółta kartka', czerwona: '🟥 Czerwona kartka', punkty: '🏀 Punkty',
};

/**
 * Strona meczu i ZARAZEM konsola meczu w zakładce „Prowadź” panelu.
 *
 * OSADZONA W „PROWADŹ” (2026-12-04, decyzja właściciela: „niech Prowadź ma
 * wszystko to, co na stronie meczu”). Panel miał własną, uboższą konsolę
 * (sam „+ GOL”, bez kartek, bez listy goli, karne tylko przez przejście na
 * stronę meczu) i każda poprawka trafiała do jednej z dwóch kopii. Teraz
 * panel renderuje TEN komponent z `osadzony` dla każdego meczu w toku, więc
 * obie drogi są z definicji takie same. Osadzony nie ma nagłówka, ramki
 * turnieju, listy kolejnych meczów ani kafla „Następny na tym boisku” (panel
 * ma terminarz pod spodem) i nie zmienia adresu w pasku.
 */
export default function MeczClient({ osadzony }: {
  /** Konsola w „Prowadź”: `meczId` i `onZmianaStatusu` od panelu. */
  osadzony?: { meczId: string; onZmianaStatusu?: () => void };
} = {}) {
  const parametry = useParams<{ id: string; meczId: string }>();
  const id = parametry.id;
  const meczId = osadzony?.meczId ?? parametry.meczId;
  const { toast } = useToast();
  const { potwierdz, oknoPotwierdzenia } = usePotwierdzenie();
  const router = useRouter();
  const { user } = useAuth();
  const uid = user?.id;
  // Wynik zgłoszony przez kapitana (219): ostatnie zgłoszenie tego meczu,
  // które zalogowany widzi (RLS: kapitanowie meczu i zatwierdzający).
  const [zgloszony, setZgloszony] = useState<WynikZgloszony | null>(null);
  const [rozpatruje, setRozpatruje] = useState(false);
  // Powrót ZAWSZE na turniej (decyzja właściciela z 2026-11-21): „‹ Mecze”
  // w ramce turnieju (2026-11-25), a do pozostałych zakładek prowadzi ramka.
  const adresTurnieju = useAdres('turniej', id) ?? id;

  // Start z pamięci (`lib/turniejPamiec.ts`): mecz otwarty z listy meczów
  // turnieju albo z „Prowadź” ma już na ekranie turniej, drużyny i sam mecz,
  // więc rysuje się od razu, a świeży stan dochodzi w tle.
  const [startowe] = useState(() => {
    const t = zPamieci<Turniej | null>(K.turniej(id));
    const m = zPamieci<TurniejMecz | null>(K.mecz(meczId)) ?? zPamieci<TurniejMecz[]>(K.mecze(id))?.find((x) => x.id === meczId);
    const zeSkladem = zPamieci<TurniejDruzyna[]>(K.druzynyZeSkladem(id));
    const prowadziZ = zPamieci<boolean>(K.prowadziMecz(meczId)) ?? false;
    // Prowadzący bez składów w pamięci czeka: arkusz strzelca bez zawodników
    // to gol zapisany bez strzelca.
    const druzynyZ = zeSkladem ?? (prowadziZ ? undefined : zPamieci<TurniejDruzyna[]>(K.druzyny(id)));
    if (!t || !m || !druzynyZ) return null;
    return {
      t, m, d: druzynyZ, prowadzi: prowadziZ,
      a: zPamieci<TurniejArena[]>(K.areny(id)) ?? [],
      z: zPamieci<TurniejZdarzenie[]>(K.zdarzeniaMeczu(meczId))
        ?? zPamieci<TurniejZdarzenie[]>(K.zdarzenia(id))?.filter((x) => x.meczId === meczId) ?? [],
      g: zPamieci<TurniejGrupa[]>(K.grupy(id)) ?? [],
    };
  });
  const [turniej, setTurniej] = useState<Turniej | null>(startowe?.t ?? null);
  const slowo = slowoTurnieju(turniej?.format);
  const [mecz, setMecz] = useState<TurniejMecz | null>(startowe?.m ?? null);
  // Adres z nazwą (177): /turnieje/<nazwa-i-data>/mecz/<numer> w pasku przeglądarki.
  useAdresTurniejuWPasku(id, { [meczId]: mecz?.numer !== undefined ? String(mecz.numer) : undefined }, !!osadzony);
  const sekcjaUrl = useSekcjaTurnieju(id) ?? 'turnieje';
  const [druzyny, setDruzyny] = useState<TurniejDruzyna[]>(startowe?.d ?? []);
  const [areny, setAreny] = useState<TurniejArena[]>(startowe?.a ?? []);
  const [zdarzenia, setZdarzenia] = useState<TurniejZdarzenie[]>(startowe?.z ?? []);
  const [prowadzi, setProwadzi] = useState(startowe?.prowadzi ?? false);
  const [ladowanie, setLadowanie] = useState(!startowe);
  const [notFound, setNotFound] = useState(false);

  // Arkusz składu zastąpił natywny `<select>` strzelca; trzyma zdarzenie do
  // zapisania, dopóki prowadzący nie wskaże zawodnika albo nie pominie.
  const [arkusz, setArkusz] = useState<{
    druzynaId: string;
    typ: ZdarzenieTyp;
    wartosc: number;
    /** Zmiana strzelca w zdarzeniu już zapisanym (194), zamiast nowego. */
    zdarzenieId?: string;
    /** Zamiana gola na samobój albo odwrotnie (195): arkusz pokazuje skład
     *  drużyny, która będzie strzelającą PO zamianie. */
    zamiana?: boolean;
    /** Gol zapisany od pierwszego dotknięcia (2026-11-28): arkusz tylko
     *  przypisuje strzelca, a zamknięcie arkusza kasuje gola. Id zapisu
     *  przychodzi w `swiezyGol`, bo zapis jeszcze trwa, gdy arkusz się otwiera. */
    swiezy?: boolean;
  } | null>(null);
  const swiezyGol = useRef<Promise<string | undefined> | null>(null);
  const [aktualnySet, setAktualnySet] = useState(() => (startowe ? rozdzielSety(startowe.m.sety).biezacy ?? { a: 0, b: 0 } : { a: 0, b: 0 }));
  const [menuOtwarte, setMenuOtwarte] = useState(false);
  const [nastepnyNaArenie, setNastepnyNaArenie] = useState<TurniejMecz | null>(null);
  const [kolejne, setKolejne] = useState<TurniejMecz[]>([]);
  // Gdy po tym meczu nic na arenie nie zostało, karta wskazuje zaległy mecz
  // sprzed niego i MÓWI to wprost (audyt 2026-11-18, F6).
  const [nastepnyZalegly, setNastepnyZalegly] = useState(false);
  // Tyka co sekundę wyłącznie wtedy, gdy mecz trwa — zegar liczy się i tak
  // z `rozpoczetyAt`, to tylko powód do przerysowania.
  const [tik, setTik] = useState(0);
  const [pokazZakoncz, setPokazZakoncz] = useState(false);
  const [karneA, setKarneA] = useState(0);
  const [karneB, setKarneB] = useState(0);
  const [mvpId, setMvpId] = useState('');
  // Szybkie wpisanie wyniku końcowego (bez prowadzenia meczu na żywo).
  const [wpisA, setWpisA] = useState(0);
  const [wpisB, setWpisB] = useState(0);
  // Siatkówka (200): szybki wpis to punkty w każdym secie, nie sama liczba
  // wygranych setów, bo bez nich tabela nie zna małych punktów. Pusta tablica
  // znaczy „wiersze domyślne z zasad turnieju”.
  const [setyWpis, setSetyWpis] = useState<{ a: number; b: number }[]>([]);
  // Strzelcy wskazani przy szybkim wyniku: opcjonalni (2026-11-08).
  const [strzelcyWpis, setStrzelcyWpis] = useState<{ a: string[]; b: string[] }>({ a: [], b: [] });
  /** Poprawa wyniku rozstrzygniętego meczu: formularz z obecnym wynikiem, bez zerowania (2026-11-27). */
  const [poprawia, setPoprawia] = useState(false);
  const [zapisujeWynik, setZapisujeWynik] = useState(false);
  const [grupyPoId, setGrupyPoId] = useState<Map<string, TurniejGrupa>>(() => new Map((startowe?.g ?? []).map((x) => [x.id, x])));

  const wczytaj = useCallback(async () => {
    // Jedna runda do bazy, nie dwie: mecz szedł PRZED resztą tylko po to,
    // żeby przy złym adresie nie pytać o resztę, a za tę oszczędność płacił
    // każdy poprawny adres przy każdym wejściu i po każdej akcji.
    const [m, t, d, a, z, p, g, zg] = await Promise.all([
      getMecz(meczId), getTurniej(id), getDruzynyZeSkladem(id), getAreny(id), getZdarzenia(meczId), czyProwadziMecz(meczId),
      getGrupy(id),
      // Only signed-in users can see a submitted result (RLS); guests skip the query.
      uid ? getZgloszonyWynikMeczu(meczId) : Promise.resolve(null),
    ]);
    if (!m) { setNotFound(true); return; }
    setGrupyPoId(new Map(g.map((x) => [x.id, x])));
    setMecz(m);
    // Set w toku wraca do licznika po odświeżeniu. Tylko tutaj, nie przy
    // odświeżaniu co 10 s: tamto nadpisałoby punkt właśnie dodany ręką.
    setAktualnySet(rozdzielSety(m.sety).biezacy ?? { a: 0, b: 0 });
    setTurniej(t);
    setDruzyny(d);
    setAreny(a);
    setZdarzenia(z);
    setProwadzi(p);
    setZgloszony(zg);
  }, [id, meczId, uid]);

  useEffect(() => {
    let aktualne = true;
    if (!startowe) setLadowanie(true);
    wczytaj()
      .catch(() => { if (aktualne) setNotFound(true); })
      .finally(() => { if (aktualne) setLadowanie(false); });
    return () => { aktualne = false; };
  }, [wczytaj, startowe]);

  const trwa = mecz?.status === 'trwa';
  useEffect(() => {
    if (!trwa) return;
    const id = setInterval(() => setTik((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [trwa]);

  // ODŚWIEŻANIE WYNIKU NA ŻYWO (2026-11-27, zgłoszenie z testu: organizator
  // widział inny wynik niż gracz). Strona meczu wczytywała wynik RAZ, przy
  // otwarciu, więc kibic i drugi prowadzący patrzyli na stary stan do
  // przeładowania. Co 10 s, gdy mecz trwa albo zaraz się zacznie, i od razu
  // po powrocie do karty. Tylko mecz i zdarzenia, nie cały komplet.
  const zywy = mecz?.status === 'trwa' || mecz?.status === 'zaplanowany';
  useEffect(() => {
    if (!zywy) return;
    const odswiez = () => {
      if (document.visibilityState !== 'visible') return;
      void Promise.all([getMecz(meczId), getZdarzenia(meczId)])
        .then(([m, z]) => { if (m) setMecz(m); setZdarzenia(z); })
        .catch(() => { /* następna próba za chwilę */ });
    };
    const t = window.setInterval(odswiez, 10_000);
    document.addEventListener('visibilitychange', odswiez);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', odswiez); };
  }, [zywy, meczId]);

  // Co dalej na tej arenie — pytanie, które prowadzący zadaje sobie w sekundzie
  // po ostatnim gwizdku. Dotąd wracał na listę meczów i szukał wzrokiem.
  const rozstrzygniety = mecz?.status === 'zakonczony' || mecz?.status === 'walkower';
  useEffect(() => {
    if (osadzony || !rozstrzygniety || !mecz?.arenaId || !prowadzi) { setNastepnyNaArenie(null); return; }
    let aktualne = true;
    getMecze(id)
      .then((lista) => {
        if (!aktualne) return;
        // „Następny" znaczy PO tym meczu w terminarzu, nie najwcześniejszy
        // bez wyniku: przy wpisywaniu poza kolejnością (najpierw cała grupa A)
        // karta cofała organizatora z M20 13:14 do M2 08:44.
        const naArenie = lista
          .filter((m) => m.arenaId === mecz.arenaId && m.id !== mecz.id && m.status === 'zaplanowany')
          .sort(porownajTermin);
        const pozniejszy = naArenie.find((m) => porownajTermin(m, mecz) > 0);
        setNastepnyNaArenie(pozniejszy ?? naArenie[0] ?? null);
        setNastepnyZalegly(!pozniejszy && naArenie.length > 0);
      })
      .catch(() => undefined);
    return () => { aktualne = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rozstrzygniety, mecz?.arenaId, mecz?.id, prowadzi, id, !!osadzony]);

  // KOLEJNE MECZE OBOK (2026-11-28, prośba właściciela): na laptopie przy
  // stoliku widać, co wychodzi po tym meczu, bez wychodzenia ze strony.
  // Tylko od `lg`: na telefonie lista zepchnęłaby konsolę meczu w dół.
  useEffect(() => {
    if (osadzony || !mecz || (mecz.status !== 'trwa' && mecz.status !== 'zaplanowany')) { setKolejne([]); return; }
    let aktualne = true;
    const wczytajKolejne = () => getMecze(id)
      .then((lista) => {
        if (!aktualne) return;
        const naZywo = lista.filter((m) => m.status === 'trwa' && m.id !== mecz.id);
        const planowane = lista
          .filter((m) => m.status === 'zaplanowany' && m.id !== mecz.id && !czyWolnyLos(m))
          .sort(porownajTermin);
        setKolejne([...naZywo, ...planowane].slice(0, 8));
      })
      .catch(() => undefined);
    void wczytajKolejne();
    const t = window.setInterval(wczytajKolejne, 20_000);
    return () => { aktualne = false; window.clearInterval(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, mecz?.id, mecz?.status, !!osadzony]);

  // Osadzony w „Prowadź”: zmiana statusu (zakończony, walkower, reset do
  // zaplanowanego) przestawia listy panelu, więc panel wczytuje mecze od razu,
  // nie po 15 s. Pierwsze wczytanie się nie liczy.
  const statusMeczu = mecz?.status;
  const poprzedniStatus = useRef<string | undefined>(undefined);
  const onZmianaStatusu = osadzony?.onZmianaStatusu;
  useEffect(() => {
    if (!statusMeczu) return;
    if (poprzedniStatus.current && poprzedniStatus.current !== statusMeczu) onZmianaStatusu?.();
    poprzedniStatus.current = statusMeczu;
  }, [statusMeczu, onZmianaStatusu]);

  if (ladowanie && osadzony) {
    return <div className="py-10 text-center text-sm text-slate-400">Ładuję mecz…</div>;
  }
  if (ladowanie) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <EkranLadowania />
      </div>
    );
  }

  if ((notFound || !mecz) && osadzony) {
    return <div className="py-10 text-center text-sm text-slate-400">Nie udało się wczytać meczu.</div>;
  }
  if (notFound || !mecz) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <div className="flex-1 py-24 text-center">
          <p className="font-medium text-ink">Nie znaleziono meczu</p>
          <Link prefetch={false} href={`/${sekcjaUrl}/${id}`} className="mt-2 inline-block text-sm text-primary-600">Wróć do {slowo.dopelniacz}</Link>
        </div>
      </div>
    );
  }

  const druzynaA = druzyny.find((d) => d.id === mecz.druzynaAId);
  const druzynaB = druzyny.find((d) => d.id === mecz.druzynaBId);
  const arena = mecz.arenaId ? areny.find((a) => a.id === mecz.arenaId) : undefined;
  const status = STATUS_MECZU[mecz.status];
  const sport = turniej?.sport ?? '';
  const setowy = jestSportemSetowym(sport);
  const koszykowka = jestKoszykowka(sport);
  const setyZakonczone = rozdzielSety(mecz.sety).zakonczone;
  const setyOpis = !(turniej?.bezWynikow && !prowadzi) && mecz.status !== 'zaplanowany'
    // A finished match ignores a leftover set in progress, as the result does.
    ? opisSetow(mecz.status === 'trwa' ? mecz.sety : mecz.sety?.filter((s) => !s.trwa)) : null;
  const punktyZaMecz = !(turniej?.bezWynikow && !prowadzi) && turniej ? punktyTabeliZaMecz(mecz, turniej) : null;
  const zasadySetow = {
    liczbaSetow: turniej?.liczbaSetow ?? 3,
    wszystkieSety: turniej?.wszystkieSety ?? false,
    setDoPunktow: turniej?.setDoPunktow ?? 25,
  };
  // Wiersze szybkiego wpisu: przy „wszystkie sety” tyle, ile się gra; przy
  // „do wygrania większości” minimum potrzebne do wygranej (2 z 3), resztę
  // dokłada „+ Kolejny set”.
  const domyslneSety = Array.from(
    { length: zasadySetow.wszystkieSety ? zasadySetow.liczbaSetow : Math.floor(zasadySetow.liczbaSetow / 2) + 1 },
    () => ({ a: 0, b: 0 }),
  );
  const wierszeWpisane = setyWpis.length > 0 ? setyWpis : domyslneSety;
  // Do wygrania większości: gdy wpisane sety są wypełnione, a mecz dalej
  // nierozstrzygnięty (1:1 przy grze do dwóch), sam pojawia się kolejny set.
  const dokladacSet = !zasadySetow.wszystkieSety
    && wierszeWpisane.length < zasadySetow.liczbaSetow
    && wierszeWpisane.every((x) => x.a + x.b > 0 && x.a !== x.b)
    && !meczRozstrzygnietySetami(wierszeWpisane, zasadySetow);
  const wierszeSetow = dokladacSet ? [...wierszeWpisane, { a: 0, b: 0 }] : wierszeWpisane;
  const wynikSetowy = setowy ? wynikZSetow(wierszeSetow) : null;
  // Wynik, który nie rozstrzyga meczu (np. 1:1 przy grze do dwóch wygranych).
  const wpisNierozstrzygniety = !!wynikSetowy && !wynikSetowy.blad && !zasadySetow.wszystkieSety
    && !meczRozstrzygnietySetami(wynikSetowy.sety, zasadySetow);
  const ustawPunktyWpisu = (indeks: number, strona: 'a' | 'b', wartosc: number) => {
    const nowe = wierszeSetow.map((x) => ({ ...x }));
    nowe[indeks][strona] = Math.max(0, Math.min(99, Math.floor(wartosc) || 0));
    setSetyWpis(nowe);
  };
  const poleSetu = (i: number, strona: 'a' | 'b') => (
    <input
      type="number"
      inputMode="numeric"
      min={0}
      max={99}
      value={wierszeSetow[i][strona] || ''}
      placeholder="0"
      onFocus={(e) => e.target.select()}
      onChange={(e) => ustawPunktyWpisu(i, strona, Number(e.target.value))}
      aria-label={`Set ${i + 1}, ${(strona === 'a' ? druzynaA?.nazwa : druzynaB?.nazwa) ?? 'drużyna'}`}
      className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-600 bg-transparent py-1.5 text-center font-mono text-2xl font-bold text-ink focus:outline-none focus:ring-2 focus:ring-primary-500"
    />
  );
  const obieDruzynyZnane = !!mecz.druzynaAId && !!mecz.druzynaBId;
  const trwajacy = mecz.status === 'trwa';
  // Turniej bez wyników (201): zegar, start i koniec. Bez goli, wyniku,
  // zawodnika meczu i poprawiania wyniku, którego nie ma.
  // Ukryte wyniki (201) chowają wynik przed KIBICAMI. Prowadzący wpisuje
  // wynik i strzelców normalnie (decyzja właściciela 2026-12-03).
  const bezWynikow = (turniej?.bezWynikow ?? false) && !prowadzi;
  const automat = turniej?.trybMeczow === 'automatyczny';
  // Turniej na zapisach zaczyna się sam przy pierwszym meczu (190,
  // 2026-11-27): prowadzący może zacząć mecz od razu, a okno pyta, czy
  // rozpocząć turniej. Godzina meczu w terminarzu NIE jest sprawdzana: kolejność i tempo gry
  // ustala organizator na boisku (decyzja właściciela z 2026-11-08).
  const turniejTrwa = turniej?.status === 'trwa';
  // Po „Popraw wynik" mecz wraca do planu także w turnieju już zakończonym,
  // więc formularz wyniku musi się wtedy pokazać, inaczej poprawka utknęłaby
  // w połowie.
  const turniejPrzedStartem = turniej?.status === 'zapisy' || turniej?.status === 'zamkniete_zapisy';
  const mozeZaczac = mecz.status === 'zaplanowany' && obieDruzynyZnane
    && (turniejTrwa || turniej?.status === 'zakonczony' || turniejPrzedStartem);
  // KAPITAN ZGŁASZA WYNIK (219, 2026-12-18): w turnieju z „Kapitanowie
  // zgłaszają wyniki” kapitan jednej z drużyn widzi ten sam formularz co
  // prowadzący, ale wynik idzie do zatwierdzenia, nie do meczu.
  const jestKapitanemMeczu = !!uid && (druzynaA?.kapitanId === uid || druzynaB?.kapitanId === uid);
  const zglaszaKapitan = !!turniej?.wynikiOdKapitanow && !prowadzi && jestKapitanemMeczu
    && !turniej?.bezWynikow && obieDruzynyZnane && (mecz.status === 'zaplanowany' || trwajacy);
  const zgloszonyCzeka = zgloszony?.status === 'czeka' ? zgloszony : null;
  const mozePoprawic = !bezWynikow && prowadzi && (mecz.status === 'zakonczony' || mecz.status === 'walkower')
    && !czyWolnyLos(mecz);
  const wszyscyZawodnicy = [...(druzynaA?.zawodnicy ?? []), ...(druzynaB?.zawodnicy ?? [])];
  const skladDruzyny = (druzynaId: string) =>
    (druzynaId === mecz.druzynaAId ? druzynaA?.zawodnicy : druzynaB?.zawodnicy) ?? [];
  const nazwaDruzyny = (druzynaId: string) =>
    (druzynaId === mecz.druzynaAId ? druzynaA?.nazwa : druzynaB?.nazwa) ?? 'drużyna';
  /** Następny mecz na arenie gra INNYMI drużynami niż ten — nazwa musi przyjść
   *  z pełnej listy, nie z dwóch drużyn tego meczu. */
  /** „Zwycięzca A" zamiast „TBD", dopóki grupa się nie rozstrzygnie (175). */
  const slotZGrupy = (strona: 'a' | 'b') => {
    const grupaId = strona === 'a' ? mecz.zrodloAGrupaId : mecz.zrodloBGrupaId;
    const miejsce = strona === 'a' ? mecz.zrodloAMiejsce : mecz.zrodloBMiejsce;
    const nazwa = grupaId ? grupyPoId.get(grupaId)?.nazwa : undefined;
    return nazwa && miejsce ? nazwaMiejscaWGrupie(nazwa, miejsce) : 'TBD';
  };
  const nazwaDruzynyZListy = (druzynaId?: string) =>
    (druzynaId ? druzyny.find((d) => d.id === druzynaId)?.nazwa : undefined) ?? 'TBD';

  // `tik` jest tu po to, żeby zegar przerysował się co sekundę — wartość
  // nieużywana wprost, liczy się sam fakt zmiany stanu.
  void tik;
  // ZEGAR STEROWANY RĘCZNIE (182, 2026-11-22): start, pauza, koniec połowy.
  const faza = fazaZegara(mecz);
  const czas = formatZegara(sekundyPolowy(mecz, new Date()));
  // Połowy tylko w turnieju, który je ma (197), albo w meczu, który już
  // jest w 2. połowie. Bez połów zegar liczy cały mecz w jednym ciągu.
  const polowy = zPolowami(mecz, turniej?.meczWPolowach ?? false);
  /** Czy pod zegarem stoi „Koniec meczu” (ostatnia połowa albo mecz bez połów). */
  const koniecPodZegarem = trwajacy && !setowy && (faza === 'gra' || faza === 'pauza') && !(polowy && (mecz.polowa ?? 1) === 1);
  const czasGry = turniej ? czasGryMeczu(mecz, turniej) : 0;
  const polowaMin = polowy ? Math.round(czasGry / 2) : czasGry;
  const meczPucharowy = mecz.faza !== 'grupa' && mecz.faza !== 'liga';
  const minalCzas = poCzasiePolowy(mecz, new Date(), czasGry, turniej?.meczWPolowach ?? false);
  const zmienZegar = async (z: ZmianaZegara) => {
    setMecz((m) => (m ? { ...m, zegarOd: z.zegarOd ?? undefined, zegarSekundy: z.zegarSekundy, polowa: z.polowa } : m));
    try { await updateMecz(meczId, z); }
    catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać zegara', 'error');
      await wczytaj();
    }
  };
  const doKoncaMeczu = () => {
    setPokazZakoncz(true);
    window.setTimeout(() => document.getElementById('koniec-meczu')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  };

  const przeliczLokalnie = (lista: TurniejZdarzenie[]) => {
    if (!mecz.druzynaAId || !mecz.druzynaBId) return;
    const { wynikA, wynikB } = wynikZeZdarzen(lista, mecz.druzynaAId, mecz.druzynaBId);
    setMecz((m) => (m ? { ...m, wynikA, wynikB } : m));
  };

  /**
   * `wartosc` JEST PRZEKAZYWANA — i to jest poprawka błędu, nie nowa funkcja.
   * Koszykarskie przyciski `+1/+2/+3` wołały tę funkcję bez tego argumentu,
   * a `dodajZdarzenie()` domyślała `wartosc: 1`. Trójka zapisywała się jako
   * punkt: kolumna `turniej_zdarzenia.wartosc` i wyzwalacz `przelicz_wynik_meczu()`
   * (147) liczyły wszystko poprawnie, tylko nikt im nie powiedział ile.
   * Turniej koszykarski prowadzony tą konsolą kończył się fałszywym wynikiem.
   */
  /** Minuta meczu liczona z `rozpoczetyAt`, a nie wpisywana z ręki.
   *  Kolumna `minuta` istniała od migracji 147 i była ZAWSZE pusta, bo nic jej
   *  nie podawało: przebieg meczu czytał się „⚽ Gol : Ekipa z Osiedla", bez
   *  informacji, kiedy padł. Prowadzący nie ma jak wpisywać minut, ale zegar
   *  i tak je zna. Gdy mecz nie jest rozpoczęty, zostaje `undefined`. */
  const minutaTeraz = (): number | undefined =>
    mecz ? minutaMeczu(mecz, new Date(), czasGry) : undefined;

  const dodajZdarzenieAkcja = async (
    druzynaId: string, typ: ZdarzenieTyp, zawodnikId?: string, asystaZawodnikId?: string, wartosc = 1,
  ): Promise<string | undefined> => {
    const minuta = minutaTeraz();
    const tymczasowe: TurniejZdarzenie = {
      id: `tymczasowe-${Date.now()}`, meczId, turniejId: turniej?.id ?? id, druzynaId,
      zawodnikId: zawodnikId || undefined, asystaZawodnikId: asystaZawodnikId || undefined,
      typ, wartosc, minuta, createdAt: new Date().toISOString(),
    };
    const nowaLista = [...zdarzenia, tymczasowe];
    setZdarzenia(nowaLista);
    przeliczLokalnie(nowaLista);
    try {
      const realne = await dodajZdarzenie(meczId, {
        druzynaId, typ, wartosc, minuta,
        zawodnikId: zawodnikId || undefined,
        asystaZawodnikId: asystaZawodnikId || undefined,
      });
      setZdarzenia((obecne) => obecne.map((z) => (z.id === tymczasowe.id ? realne : z)));
      return realne.id;
    } catch (e) {
      const cofnieta = nowaLista.filter((z) => z.id !== tymczasowe.id);
      setZdarzenia(cofnieta);
      przeliczLokalnie(cofnieta);
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać zdarzenia', 'error');
      return undefined;
    }
  };

  /**
   * GOL OD PIERWSZEGO DOTKNIĘCIA (uwaga właściciela z turnieju 2026-11-28:
   * „już po kliknięciu pierwszym niech dodaje gola, nawet przed kliknięciem
   * strzelca. A jak anuluję, niech cofnie”). Wynik rośnie od razu, więc
   * kibice i hala widzą go bez czekania, aż prowadzący znajdzie nazwisko.
   * Arkusz tylko dopisuje strzelca do zapisanego gola; zamknięcie arkusza
   * kasuje gola (pomyłka drużyny), „Samobój” zamienia go w samobója.
   */
  const golOdRazu = (druzynaId: string) => {
    swiezyGol.current = dodajZdarzenieAkcja(druzynaId, 'gol');
    setArkusz({ druzynaId, typ: 'gol', wartosc: 1, swiezy: true });
  };

  const anulujSwiezyGol = async () => {
    const idZ = await swiezyGol.current;
    swiezyGol.current = null;
    if (!idZ) return;
    const poprzednie = zdarzenia;
    const bez = zdarzenia.filter((z) => z.id !== idZ);
    setZdarzenia(bez);
    przeliczLokalnie(bez);
    try {
      await usunZdarzenie(idZ);
      toast('Gol cofnięty');
    } catch (e) {
      setZdarzenia(poprzednie);
      przeliczLokalnie(poprzednie);
      toast(e instanceof Error ? e.message : 'Nie udało się cofnąć gola', 'error');
    }
  };

  /** Zdarzenie wymagające wskazania człowieka otwiera arkusz; reszta (kartka
   *  bez nazwiska, samobójczy) zapisuje się od razu. */
  const zapytajOZawodnika = (druzynaId: string, typ: ZdarzenieTyp, wartosc = 1) => {
    setArkusz({ druzynaId, typ, wartosc });
  };

  const przeciwnik = (druzynaId: string): string | undefined =>
    druzynaId === mecz?.druzynaAId ? mecz?.druzynaBId : druzynaId === mecz?.druzynaBId ? mecz?.druzynaAId : undefined;

  const odpowiedzArkusza = (zawodnikId: string | undefined) => {
    if (!arkusz) return;
    // Bez pytania o asystę: asysty wypadły z modułu (decyzja właściciela
    // z 2026-11-08). Jedno pytanie mniej to sekunda na boisku.
    setArkusz(null);
    if (arkusz.swiezy) {
      const zapis = swiezyGol.current;
      swiezyGol.current = null;
      void (zapis ?? Promise.resolve(undefined)).then((idZ) => {
        if (!idZ) return;
        if (arkusz.zamiana) void zamienGolSamobojAkcja(idZ, zawodnikId ?? null);
        else if (zawodnikId) void zmienStrzelcaAkcja(idZ, zawodnikId);
      });
      return;
    }
    if (arkusz.zdarzenieId && arkusz.zamiana) {
      void zamienGolSamobojAkcja(arkusz.zdarzenieId, zawodnikId ?? null);
      return;
    }
    if (arkusz.zdarzenieId) {
      void zmienStrzelcaAkcja(arkusz.zdarzenieId, zawodnikId ?? null);
      return;
    }
    void dodajZdarzenieAkcja(arkusz.druzynaId, arkusz.typ, zawodnikId, undefined, arkusz.wartosc);
  };

  /** STRZELEC PO FAKCIE (194, 2026-11-28): w trwającym i rozegranym meczu.
   *  Zmienia tylko zawodnika, wynik zostaje. */
  const zmienStrzelcaAkcja = async (zdarzenieId: string, zawodnikId: string | null) => {
    const poprzednie = zdarzenia;
    setZdarzenia((lista) => lista.map((z) => (z.id === zdarzenieId ? { ...z, zawodnikId: zawodnikId ?? undefined } : z)));
    try {
      await ustawStrzelca(zdarzenieId, zawodnikId);
      toast(zawodnikId ? 'Strzelec zapisany' : 'Zapisano bez strzelca');
    } catch (e) {
      setZdarzenia(poprzednie);
      toast(e instanceof Error ? e.message : 'Nie udało się zmienić strzelca', 'error');
    }
  };

  /** Gol ↔ samobój w zdarzeniu już zapisanym (195). Wynik zostaje. */
  const zamienGolSamobojAkcja = async (zdarzenieId: string, zawodnikId: string | null) => {
    try {
      await zamienGolSamoboj(zdarzenieId, zawodnikId);
      await wczytaj();
      toast('Zapisano');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zmienić gola', 'error');
    }
  };

  /** Dopisanie zawodnika spoza składu prosto z arkusza (194). */
  const dopiszZawodnikaAkcja = async (druzynaId: string, imie: string): Promise<string> => {
    try {
      const noweId = await dopiszZawodnikaWMeczu(meczId, druzynaId, imie);
      await wczytaj();
      return noweId;
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się dopisać zawodnika', 'error');
      throw e;
    }
  };

  const walkowerAkcja = async (zwyciezcaId: string, nazwaZwyciezcy: string) => {
    setMenuOtwarte(false);
    const wynik = await potwierdz({
      tytul: 'Walkower?',
      konsekwencje: [
        `${nazwaZwyciezcy} wygrywa bez gry`,
        'Wynik zostaje 0:0, a drużyna dostaje trzy punkty',
        'Pomyłkę cofniesz przyciskiem „Popraw wynik”',
      ],
      potwierdzLabel: 'Wpisz walkower',
      wariant: 'destrukcyjny',
    });
    if (wynik !== 'tak') return;
    try {
      await walkowerMeczu(meczId, zwyciezcaId);
      await wczytaj();
      toast('Walkower zapisany');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać walkoweru', 'error');
    }
  };

  const cofnijAkcja = async () => {
    if (zdarzenia.length === 0) return;
    const bezOstatniego = zdarzenia.slice(0, -1);
    setZdarzenia(bezOstatniego);
    przeliczLokalnie(bezOstatniego);
    try {
      await cofnijOstatnieZdarzenie(meczId);
    } catch (e) {
      await wczytaj();
      toast(e instanceof Error ? e.message : 'Nie udało się cofnąć zdarzenia', 'error');
    }
  };

  /** Pierwszy mecz rusza turniej (190): pytamy, zanim to się stanie. */
  const zgodaNaStartTurnieju = async (): Promise<boolean> => {
    if (!turniejPrzedStartem) return true;
    const wynik = await potwierdz({
      tytul: `Rozpocząć ${slowo.biernik}?`,
      konsekwencje: [
        `To pierwszy mecz, więc ${slowo.mianownik} ${turniej?.format === 'liga' ? 'przejdzie w „sezon trwa”' : 'przejdzie w „w trakcie”'}`,
        'Zapisy zostaną zamknięte',
        'Zawodnicy z kontami dostaną powiadomienie przed swoim kolejnym meczem',
      ],
      potwierdzLabel: `Rozpocznij ${slowo.biernik}`,
    });
    return wynik === 'tak';
  };

  const rozpocznijAkcja = async () => {
    if (!(await zgodaNaStartTurnieju())) return;
    // Zajęte boisko: to samo pytanie co w „Prowadź”. Świeża lista, bo ten
    // ekran nie śledzi innych meczów; bez niej po prostu nie pytamy.
    const trwajacy = meczNaTymSamymBoisku(mecz, await getMecze(id).catch(() => []), areny.length);
    if (trwajacy) {
      const pytanie = pytanieOZajeteBoisko(mecz, trwajacy, areny.find((a) => a.id === trwajacy.arenaId)?.nazwa);
      const wynik = await potwierdz(pytanie);
      if (wynik === 'nie') return;
      if (wynik === 'tak') {
        if (pytanie.doDokonczenia) { router.push(`/turnieje/${id}/mecz/${trwajacy.id}`); return; }
        try { await zakonczMecz(trwajacy.id); }
        catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się zakończyć meczu', 'error'); return; }
      }
    }
    try { await rozpocznijMecz(meczId); await wczytaj(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się rozpocząć meczu', 'error'); }
  };

  const zapiszPunktSetu = async (nowySet: { a: number; b: number }) => {
    setAktualnySet(nowySet);
    try { await updateMecz(meczId, { sety: [...setyZakonczone, { ...nowySet, trwa: true }] }); }
    catch { /* najbliższe „Zakończ set" i tak zapisze aktualny stan */ }
  };

  const zakonczSetAkcja = async () => {
    if (!mecz.druzynaAId || !mecz.druzynaBId) return;
    const noweSety = [...setyZakonczone, { a: aktualnySet.a, b: aktualnySet.b }];
    const wygrane = wygranSetow(noweSety);
    setAktualnySet({ a: 0, b: 0 });
    setMecz({ ...mecz, sety: noweSety, wynikA: wygrane.a, wynikB: wygrane.b });
    // Mecz rozstrzygnięty według zasad turnieju (200): od razu panel końca
    // meczu, zamiast licznika kolejnego seta, którego nikt nie zagra.
    if (meczRozstrzygnietySetami(noweSety, zasadySetow)) doKoncaMeczu();
    try {
      await updateMecz(meczId, { sety: noweSety, wynikA: wygrane.a, wynikB: wygrane.b });
    } catch (e) {
      await wczytaj();
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać seta', 'error');
    }
  };

  const wymagaKarnych = wymaganeKarne(mecz.faza, mecz.wynikA, mecz.wynikB);
  // W siatkówce wynik wpisu wynika z setów, nie z pól liczbowych.
  const wpisWynikA = wynikSetowy ? wynikSetowy.wynikA : wpisA;
  const wpisWynikB = wynikSetowy ? wynikSetowy.wynikB : wpisB;
  const wpisWymagaKarnych = wymaganeKarne(mecz.faza, wpisWynikA, wpisWynikB);
  const jednostkaWyniku = setowy ? 'Wygrane sety' : koszykowka ? 'Punkty' : 'Gole';

  // Strzelców pytamy tylko w sportach z golami i tylko, gdy jest kogo wskazać.
  const strzelcyMozliwi = !setowy && !koszykowka
    && ((druzynaA?.zawodnicy?.length ?? 0) > 0 || (druzynaB?.zawodnicy?.length ?? 0) > 0);
  const ustawWpis = (strona: 'a' | 'b', wartosc: number) => {
    const n = Math.max(0, Math.min(99, Math.floor(wartosc) || 0));
    (strona === 'a' ? setWpisA : setWpisB)(n);
    // Mniej goli niż wskazanych strzelców: obcinamy od końca listy.
    setStrzelcyWpis((st) => ({ ...st, [strona]: st[strona].slice(0, n) }));
  };

  const zapiszWynikAkcja = async () => {
    if (wynikSetowy?.blad) {
      toast(wynikSetowy.blad, 'error');
      return;
    }
    if (wpisNierozstrzygniety) {
      toast(`Mecz gra się ${opisZasadSetow(zasadySetow)}: wpisz kolejny set`, 'error');
      return;
    }
    if (wpisWymagaKarnych && karneA === karneB) {
      toast('Remis w tej fazie musi mieć rozstrzygnięcie: wpisz różne wyniki karnych', 'error');
      return;
    }
    // Pytanie z prośby właściciela: „na pewno chcesz wpisać wynik bez wpisania
    // wszystkich strzelców?". Raz, przy zapisie, nie przy każdym golu.
    const bezStrzelca = strzelcyMozliwi
      ? Math.max(0, wpisA - strzelcyWpis.a.length) + Math.max(0, wpisB - strzelcyWpis.b.length)
      : 0;
    if (bezStrzelca > 0) {
      const wynik = await potwierdz({
        tytul: 'Zapisać wynik bez wszystkich strzelców?',
        konsekwencje: [
          `${withCount(bezStrzelca, 'gol zostanie', 'gole zostaną', 'goli zostanie')} bez strzelca`,
          'Takie gole liczą się do wyniku, ale nie do klasyfikacji strzelców',
        ],
        potwierdzLabel: 'Zapisz wynik',
      });
      if (wynik !== 'tak') return;
    }
    if (zglaszaKapitan) {
      setZapisujeWynik(true);
      try {
        await zglosWynikMeczu(meczId, {
          wynikA: wpisWynikA,
          wynikB: wpisWynikB,
          karneA: wpisWymagaKarnych ? karneA : undefined,
          karneB: wpisWymagaKarnych ? karneB : undefined,
          sety: wynikSetowy?.sety,
          strzelcyA: strzelcyWpis.a,
          strzelcyB: strzelcyWpis.b,
        });
        setZgloszony(await getZgloszonyWynikMeczu(meczId));
        toast('Wynik wysłany do organizatora');
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Nie udało się wysłać wyniku', 'error');
      } finally {
        setZapisujeWynik(false);
      }
      return;
    }
    if (!poprawia && !(await zgodaNaStartTurnieju())) return;
    setZapisujeWynik(true);
    try {
      const wynik = {
        wynikA: wpisWynikA,
        wynikB: wpisWynikB,
        karneA: wpisWymagaKarnych ? karneA : undefined,
        karneB: wpisWymagaKarnych ? karneB : undefined,
        sety: wynikSetowy?.sety,
      };
      // Poprawa: stary wynik znika dopiero tutaj, tuż przed zapisem nowego.
      if (poprawia) await cofnijWynikMeczu(meczId);
      const saStrzelcy = strzelcyWpis.a.length + strzelcyWpis.b.length > 0;
      if (saStrzelcy && mecz?.druzynaAId && mecz.druzynaBId) {
        await wpiszWynikZeStrzelcami(meczId, { a: mecz.druzynaAId, b: mecz.druzynaBId }, wynik, strzelcyWpis);
      } else {
        await wpiszWynikMeczu(meczId, wynik);
      }
      setPoprawia(false);
      await wczytaj();
      toast(poprawia ? 'Wynik poprawiony' : 'Wynik zapisany');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać wyniku', 'error');
    } finally {
      setZapisujeWynik(false);
    }
  };

  // POPRAW WYNIK (Luboń, 2026-11-18). Do tej pory pomyłka w wyniku była
  // nieodwracalna, a na turnieju z jednym boiskiem i 33 meczami ktoś w końcu
  // wpisze 2:1 zamiast 1:2. Baza (`cofnij_wynik_meczu()`, migracja 175)
  // otwiera mecz od nowa i cofa drużynę z kolejnej rundy albo grupy
  // finałowej; odmawia, gdy tamten mecz już się zaczął. Nowy wynik idzie
  // tą samą drogą co pierwszy, więc tabela i drabinka liczą się same.
  // POPRAWA WYNIKU BEZ ZEROWANIA (2026-11-27, test przed turniejem: „resetuje
  // wynik od razu po kliknięciu zamiast poprawić”). Formularz startuje z
  // obecnym wynikiem i strzelcami; mecz zostaje nietknięty, dopóki prowadzący
  // nie zapisze nowego wyniku (`zapiszWynikAkcja` cofa stary tuż przed zapisem).
  // RESET MECZU (193, dzień turnieju 2026-11-28): zły mecz wystartowany albo
  // gole nabite nie tej drużynie. Mecz wraca do „zaplanowany”, 0:0, bez
  // zdarzeń, i da się go odpalić od nowa. W trakcie i po meczu.
  const resetujAkcja = async () => {
    const wynik = await potwierdz({
      tytul: `Zresetować M${mecz.numer}?`,
      konsekwencje: [
        'Gole, kartki, wynik i zegar znikną',
        'Mecz wróci do listy „do rozegrania” i odpalisz go od nowa',
        'Tego nie da się cofnąć',
      ],
      potwierdzLabel: 'Resetuj mecz',
      wariant: 'destrukcyjny',
    });
    if (wynik !== 'tak') return;
    try {
      await resetujMecz(meczId);
      setPoprawia(false);
      setPokazZakoncz(false);
      await wczytaj();
      toast(`M${mecz.numer} zresetowany`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zresetować meczu', 'error');
    }
  };

  const przyjmijZgloszonyAkcja = async () => {
    if (!zgloszonyCzeka || !mecz) return;
    setRozpatruje(true);
    try {
      await przyjmijZgloszonyWynik(zgloszonyCzeka, mecz);
      await wczytaj();
      toast(`Wynik ${zgloszonyCzeka.wynikA}:${zgloszonyCzeka.wynikB} zatwierdzony`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zatwierdzić wyniku', 'error');
    } finally {
      setRozpatruje(false);
    }
  };
  const odrzucZgloszonyAkcja = async () => {
    if (!zgloszonyCzeka) return;
    const decyzja = await potwierdz({
      tytul: `Odrzucić wynik ${zgloszonyCzeka.wynikA}:${zgloszonyCzeka.wynikB}?`,
      konsekwencje: ['Kapitan dostanie powiadomienie i może zgłosić wynik jeszcze raz', 'Wynik możesz też wpisać sam niżej'],
      potwierdzLabel: 'Odrzuć',
    });
    if (decyzja !== 'tak') return;
    setRozpatruje(true);
    try {
      await odrzucZgloszonyWynik(zgloszonyCzeka.id);
      setZgloszony(await getZgloszonyWynikMeczu(meczId));
      toast('Zgłoszenie odrzucone');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się odrzucić zgłoszenia', 'error');
    } finally {
      setRozpatruje(false);
    }
  };

  const poprawWynikAkcja = () => {
    if (!mecz) return;
    const strzelcy = (druzynaId?: string) => zdarzenia
      .filter((z) => z.typ === 'gol' && z.druzynaId === druzynaId && z.zawodnikId)
      .map((z) => z.zawodnikId!);
    setWpisA(mecz.wynikA);
    setWpisB(mecz.wynikB);
    setSetyWpis(setyZakonczone.length > 0 ? setyZakonczone.map((x) => ({ ...x })) : []);
    setKarneA(mecz.karneA ?? 0);
    setKarneB(mecz.karneB ?? 0);
    setStrzelcyWpis({ a: strzelcy(mecz.druzynaAId), b: strzelcy(mecz.druzynaBId) });
    setPoprawia(true);
    window.setTimeout(() => document.getElementById('wynik-koncowy')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  };


  const zakonczMeczAkcja = async () => {
    if (wymagaKarnych && karneA === karneB) {
      toast('Wpisz różne wyniki karnych, remis w tej fazie musi mieć rozstrzygnięcie', 'error');
      return;
    }
    // Siatkówka: „Zakończ mecz” w trakcie seta zamyka też ten set (z wynikiem
    // rozstrzygniętym), inaczej jego punkty nie weszłyby do wyniku meczu ani
    // do małych punktów w tabeli.
    if (setowy && aktualnySet.a !== aktualnySet.b) {
      const noweSety = [...setyZakonczone, { a: aktualnySet.a, b: aktualnySet.b }];
      const wygrane = wygranSetow(noweSety);
      try {
        await updateMecz(meczId, { sety: noweSety, wynikA: wygrane.a, wynikB: wygrane.b });
        setAktualnySet({ a: 0, b: 0 });
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Nie udało się zapisać seta', 'error');
        return;
      }
    }
    // BEZ OSOBNEGO OKNA. Zakończenie meczu wymagało trzech stuknięć:
    // „Zakończ mecz" otwierało panel, „Potwierdź zakończenie" w panelu,
    // a potem jeszcze okno „Zakończyć mecz?". Panel JEST potwierdzeniem:
    // trzeba go świadomie otworzyć, wpisać w nim karne i MVP, i dopiero
    // wtedy zatwierdzić. Czwarta bramka w tym miejscu niczego nie chroni,
    // a prowadzący robi to kilkanaście razy w ciągu dnia, jedną ręką.
    // Konsekwencje przeniesione do panelu, nad przycisk.
    try {
      await zakonczMecz(meczId, {
        karneA: wymagaKarnych ? karneA : undefined,
        karneB: wymagaKarnych ? karneB : undefined,
        mvpZawodnikId: mvpId || undefined,
      });
      await wczytaj();
      setPokazZakoncz(false);
      toast('Mecz zakończony');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zakończyć meczu', 'error');
    }
  };

  const menuWalkowera = (
    <>
          {/* WALKOWER. Status istniał od migracji `146` i wpisywał go wyłącznie
              generator terminarza przy wolnych losach — prowadzący, któremu
              drużyna nie dojechała, nie miał jak go zapisać. Pod „⋯", bo to
              wyjście awaryjne, nie codzienna akcja. */}
          {prowadzi && (mecz.status === 'zaplanowany' || mecz.status === 'trwa') && obieDruzynyZnane && (
            <div className="relative shrink-0">
              <button
                onClick={() => setMenuOtwarte((v) => !v)}
                aria-label="Więcej"
                aria-expanded={menuOtwarte}
                className="flex h-10 w-10 items-center justify-center text-slate-500 hover:text-ink"
              >
                <MoreHorizontal className="h-5 w-5" />
              </button>
              {menuOtwarte && (
                <div className="absolute right-0 top-11 z-30 w-60 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-lg">
                  <p className="px-3 pt-2.5 text-xs font-medium text-slate-400">Drużyna się nie zgłosiła</p>
                  {([mecz.druzynaAId!, mecz.druzynaBId!] as const).map((zwyciezcaId) => (
                    <button
                      key={zwyciezcaId}
                      onClick={() => walkowerAkcja(zwyciezcaId, nazwaDruzyny(zwyciezcaId))}
                      className="block w-full px-3 py-2.5 text-left text-sm text-ink hover:bg-slate-50 dark:hover:bg-slate-700"
                    >
                      Walkower dla {nazwaDruzyny(zwyciezcaId)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
    </>
  );

  const konsola = (
        <div className="space-y-3 lg:w-full lg:max-w-2xl">
        <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 space-y-2 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            {/* Title on its own line, in full (second review 2026-12-10): next
                to the date and the pitch it was cut to "M." on a phone. */}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${status.ton}`}>{status.label}</span>
                <h1 className="text-sm font-semibold text-ink">
                  {etykietaFazyMeczu(mecz, grupyPoId)}, mecz {mecz.numer}
                </h1>
              </div>
              {(mecz.zaplanowanyAt || arena || czyBezTerminu(mecz)) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {/* Termin obok boiska: przed startem było widać samo „Boisko 1"
                      (audyt 5, N9). */}
                  {mecz.zaplanowanyAt && mecz.status === 'zaplanowany' && (
                    <span>{etykietaTerminuMeczu(mecz.zaplanowanyAt)}</span>
                  )}
                  {czyBezTerminu(mecz) && <span>Termin do ustalenia</span>}
                  {arena && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {arena.nazwa}</span>}
                </div>
              )}
              {/* PRZEŁOŻENIE (2026-12-11): nowy dzień i godzina albo „termin do
                  ustalenia”. W lidze to cotygodniowa codzienność. */}
              {prowadzi && !osadzony && mecz.status === 'zaplanowany' && turniej && (
                <ZmianaTerminuMeczu
                  mecz={mecz}
                  areny={areny}
                  domyslnyDzien={turniej.dataStartu}
                  onZapisz={async (t) => {
                    try {
                      await updateMecz(meczId, t);
                      toast(t.zaplanowanyAt ? 'Termin zmieniony' : 'Mecz czeka na nowy termin');
                    } catch (e) {
                      toast(e instanceof Error ? e.message : 'Nie udało się zmienić terminu', 'error');
                      throw e;
                    } finally {
                      await wczytaj();
                    }
                  }}
                />
              )}
            </div>
            {/* Osadzony w „Prowadź” nie ma ramki turnieju, w której stoi „⋯”. */}
            {osadzony && menuWalkowera}
          </div>
          {/* ZEGAR MECZU NAD WYNIKIEM, DUŻY (uwaga z turnieju 2026-11-28:
              „bardziej wyraźny zegar, nad wynikiem”). Rusza po „Start”
              prowadzącego (182), stan w bazie, więc hala i panel pokazują ten
              sam czas. */}
          {trwajacy && !setowy && (
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {faza === 'przerwa'
                  ? 'Przerwa po 1. połowie'
                  : faza === 'czeka'
                    ? 'Przed pierwszym gwizdkiem'
                    : `${polowy ? `${mecz.polowa ?? 1}. połowa` : 'Czas gry'}${faza === 'pauza' ? ' · pauza' : ''}`}
                {polowaMin > 0 && faza !== 'przerwa' && (
                  <span className={`font-normal normal-case tracking-normal ${minalCzas ? 'text-amber-600' : 'text-slate-400'}`}>
                    {' · '}{minalCzas ? `minęło ${polowaMin} min` : `${polowaMin} min`}
                  </span>
                )}
              </p>
              {faza !== 'przerwa' && (
                // START/PAUZA OBOK ZEGARA, po prawej (prośba właściciela
                // 2026-12-04): najczęstszy przycisk prowadzącego stoi tam,
                // gdzie i tak patrzy. „Koniec połowy/meczu” zostaje niżej,
                // z dala od palca, który klika pauzę.
                <div className="flex items-center justify-center gap-3">
                  <p className={`inline-flex items-center gap-2 font-mono text-5xl font-bold leading-tight tabular-nums ${minalCzas ? 'text-amber-600' : faza === 'gra' ? 'text-ink' : 'text-slate-400'}`}>
                    <Timer className="h-7 w-7" aria-hidden /> {czas}
                  </p>
                  {prowadzi && faza === 'czeka' && (
                    <Button onClick={() => zmienZegar(startZegara(mecz, new Date()))} className="min-h-[48px] shrink-0 px-5">Start</Button>
                  )}
                  {prowadzi && faza === 'gra' && (
                    <Button variant="outline" onClick={() => zmienZegar(pauzaZegara(mecz, new Date()))} className="min-h-[48px] shrink-0 px-5">Pauza</Button>
                  )}
                  {prowadzi && faza === 'pauza' && (
                    <Button onClick={() => zmienZegar(startZegara(mecz, new Date()))} className="min-h-[48px] shrink-0 px-5">Wznów</Button>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            {/* Nazwy drużyn prowadzą do ich kart (skład, wyniki), także
                w trakcie prowadzenia meczu (prośba właściciela 2026-11-27). */}
            {druzynaA ? (
              <Link prefetch={false} href={`/${sekcjaUrl}/${id}/druzyna/${druzynaA.id}`} className="min-w-0 flex-1 line-clamp-3 break-words text-lg font-semibold leading-6 text-ink underline-offset-2 hover:underline sm:text-2xl">
                {druzynaA.nazwa}
              </Link>
            ) : (
              <span className="min-w-0 flex-1 line-clamp-3 break-words text-lg font-semibold leading-6 text-ink sm:text-2xl">{slotZGrupy('a')}</span>
            )}
            {/* Przed pierwszym gwizdkiem „0:0" wyglądało jak wynik (audyt 6). */}
            {mecz.status === 'zaplanowany' || bezWynikow ? (
              <span className="shrink-0 text-sm font-medium text-slate-400">vs</span>
            ) : (
              <span className="shrink-0 font-mono text-3xl font-bold text-ink">{mecz.wynikA}:{mecz.wynikB}</span>
            )}
            {druzynaB ? (
              <Link prefetch={false} href={`/${sekcjaUrl}/${id}/druzyna/${druzynaB.id}`} className="min-w-0 flex-1 line-clamp-3 break-words text-right text-lg font-semibold leading-6 text-ink underline-offset-2 hover:underline sm:text-2xl">
                {druzynaB.nazwa}
              </Link>
            ) : (
              <span className="min-w-0 flex-1 line-clamp-3 break-words text-right text-lg font-semibold leading-6 text-ink sm:text-2xl">{slotZGrupy('b')}</span>
            )}
          </div>
          {/* MAŁE PUNKTY I PUNKTY DO TABELI (Lipnica 19.12): pod wynikiem
              sety „15:12, 13:15”, pod drużynami to, co mecz dał im w tabeli. */}
          {(punktyZaMecz || setyOpis) && (
            <div className="flex items-start justify-between gap-3 text-xs">
              <span className="flex-1">
                {punktyZaMecz && (
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200" data-punkty-za-mecz>
                    {podpisPunktow(punktyZaMecz.a)}
                  </span>
                )}
              </span>
              {setyOpis && <span className="shrink-0 text-center font-mono text-sm text-slate-500 dark:text-slate-400" data-male-punkty>{setyOpis}</span>}
              <span className="flex-1 text-right">
                {punktyZaMecz && (
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200" data-punkty-za-mecz>
                    {podpisPunktow(punktyZaMecz.b)}
                  </span>
                )}
              </span>
            </div>
          )}
          {/* PRZYCISKI ZEGARA pod wynikiem: koniec połowy/meczu i start
              2. połowy. Start/Pauza/Wznów stoją obok zegara (2026-12-04).
              Bez połów (197): sam „Koniec meczu”. */}
          {trwajacy && !setowy && prowadzi && faza !== 'czeka' && (
            <div className="grid grid-cols-1 gap-2">
              {(faza === 'gra' || faza === 'pauza') && (polowy && (mecz.polowa ?? 1) === 1 ? (
                <Button variant="outline" onClick={() => zmienZegar(koniecPolowy())} className="min-h-[48px]">Koniec połowy</Button>
              ) : (
                <Button variant="outline" onClick={() => { void zmienZegar(pauzaZegara(mecz, new Date())); doKoncaMeczu(); }} className="min-h-[48px]">Koniec meczu</Button>
              ))}
              {faza === 'przerwa' && (
                <Button onClick={() => zmienZegar(startZegara(mecz, new Date()))} className="min-h-[48px]">Start 2. połowy</Button>
              )}
            </div>
          )}
          {automat && prowadzi && obieDruzynyZnane && (mecz.status === 'zaplanowany' || trwajacy) && mecz.zaplanowanyAt && (
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              Tryb automatyczny: mecz zaczyna się o {chwilaWPolsce(mecz.zaplanowanyAt).godzina.slice(0, 5)} i kończy po {czasGry} min bez klikania.
            </p>
          )}
          {mecz.karneA !== undefined && mecz.karneB !== undefined && (
            <p className="text-center text-xs text-slate-400">Karne: {mecz.karneA}:{mecz.karneB}</p>
          )}
          {!obieDruzynyZnane && (
            <p className="text-center text-xs text-slate-400">
              {/* Konkretnie na kogo, nie „na obie”, gdy jedna już jest (F7). */}
              {!mecz.druzynaAId && !mecz.druzynaBId
                ? 'Ten mecz czeka jeszcze na obie drużyny.'
                : (() => {
                    const brak = slotZGrupy(!mecz.druzynaAId ? 'a' : 'b');
                    return brak === 'TBD' ? 'Czekamy jeszcze na drugą drużynę.' : `Czekamy na: ${brak}.`;
                  })()}
            </p>
          )}
        </div>


        {/* PROWADZENIE NA ŻYWO NA GÓRZE, Z OPISEM (sugestia Jana, 2026-11-22).
            Przycisk stał pod formularzem wyniku i nie mówił, co się stanie po
            kliknięciu: był „lekki opór, żeby kliknąć”. Teraz karta mówi
            hasłami, co tam jest, a szybki wynik zostaje pod nią jako druga
            droga („albo”). */}
        {prowadzi && mozeZaczac && (
          <div className="rounded-xl border border-primary-100 bg-primary-50/50 p-4 dark:border-primary-900 dark:bg-primary-950/30">
            <p className="text-sm font-semibold text-ink">Prowadź mecz na żywo</p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {bezWynikow
                ? 'Zegar meczu · start i koniec · bez wpisywania wyniku'
                : setowy
                ? 'Punkty na bieżąco albo wynik po każdym secie · kibice widzą wynik od razu · tabela liczy się sama'
                : 'Zegar meczu · gol jednym dotknięciem · strzelcy i kartki · kibice widzą wynik od razu'}
            </p>
            <Button onClick={rozpocznijAkcja} className="mt-3 w-full">
              Zacznij mecz teraz
            </Button>
          </div>
        )}
        {prowadzi && mozeZaczac && !bezWynikow && (
          <p className="text-center text-xs font-medium uppercase tracking-wide text-slate-400">albo, gdy mecz już się skończył</p>
        )}

        {/* WYNIK KOŃCOWY JEDNYM RUCHEM. Główna ścieżka prowadzącego: po meczu
            wpisuje „3:1" i gotowe. Gole ze strzelcami to opcja dla chętnych,
            pod przyciskiem niżej, bo przy kilku boiskach naraz nikt nie stoi
            z telefonem przy każdej bramce. */}
        {/* ZGŁOSZONY WYNIK DO ZATWIERDZENIA (219): nad formularzem, bo to
            najkrótsza droga do wyniku: jeden przycisk. */}
        {prowadzi && zgloszonyCzeka && (
          <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900 dark:bg-blue-950/30" data-wynik-zgloszony>
            <p className="text-sm font-semibold text-ink">
              Kapitan {nazwaDruzyny(zgloszonyCzeka.druzynaId)} zgłosił wynik
            </p>
            <p className="text-center font-mono text-3xl font-bold text-ink">
              {zgloszonyCzeka.wynikA}:{zgloszonyCzeka.wynikB}
            </p>
            {zgloszonyCzeka.sety && zgloszonyCzeka.sety.length > 0 && (
              <p className="text-center text-xs text-slate-600 dark:text-slate-300">
                Sety: {zgloszonyCzeka.sety.map((x) => `${x.a}:${x.b}`).join(', ')}
              </p>
            )}
            {zgloszonyCzeka.karneA !== undefined && zgloszonyCzeka.karneB !== undefined && (
              <p className="text-center text-xs text-slate-600 dark:text-slate-300">Karne: {zgloszonyCzeka.karneA}:{zgloszonyCzeka.karneB}</p>
            )}
            {([['a', zgloszonyCzeka.strzelcyA], ['b', zgloszonyCzeka.strzelcyB]] as const).map(([strona, lista]) => lista.length > 0 && (
              <p key={strona} className="text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium">{strona === 'a' ? druzynaA?.nazwa : druzynaB?.nazwa}:</span>{' '}
                {lista.map((zid) => wszyscyZawodnicy.find((z) => z.id === zid)?.imie ?? 'zawodnik').join(', ')}
              </p>
            ))}
            {rozstrzygniety ? (
              <>
                <p className="text-xs text-slate-600 dark:text-slate-300">Mecz ma już wynik {mecz.wynikA}:{mecz.wynikB}.</p>
                <Button variant="outline" onClick={odrzucZgloszonyAkcja} disabled={rozpatruje} className="w-full">Zamknij zgłoszenie</Button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={odrzucZgloszonyAkcja} disabled={rozpatruje}>Odrzuć</Button>
                <Button onClick={przyjmijZgloszonyAkcja} disabled={rozpatruje}>Zatwierdź</Button>
              </div>
            )}
          </div>
        )}

        {/* Kapitan widzi stan swojego zgłoszenia. */}
        {zglaszaKapitan && zgloszony && zgloszony.status !== 'przyjete' && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-700 dark:bg-slate-800" data-moje-zgloszenie>
            {zgloszony.status === 'czeka' ? (
              <p className="text-ink">
                Wynik <span className="font-mono font-semibold">{zgloszony.wynikA}:{zgloszony.wynikB}</span> czeka na zatwierdzenie organizatora.
                <span className="block text-xs text-slate-500 dark:text-slate-400">Nowe zgłoszenie niżej zastąpi to.</span>
              </p>
            ) : (
              <p className="text-ink">
                Organizator nie przyjął wyniku <span className="font-mono font-semibold">{zgloszony.wynikA}:{zgloszony.wynikB}</span>
                {zgloszony.powod ? `: ${zgloszony.powod}` : '.'}
                <span className="block text-xs text-slate-500 dark:text-slate-400">Możesz zgłosić wynik jeszcze raz.</span>
              </p>
            )}
          </div>
        )}

        {((prowadzi && !bezWynikow && (mozeZaczac || poprawia)) || zglaszaKapitan) && (
          <div id="wynik-koncowy" className={`scroll-mt-40 rounded-xl border p-4 space-y-4 ${poprawia
            ? 'border-primary-300 bg-white dark:border-primary-700 dark:bg-slate-800'
            : 'border-slate-100 bg-white dark:border-slate-700 dark:bg-slate-800'}`}>
            <p className="text-sm font-semibold text-ink">{zglaszaKapitan ? 'Zgłoś wynik meczu' : poprawia ? 'Popraw wynik' : 'Wpisz wynik końcowy'}</p>
            {zglaszaKapitan && (
              <p className="-mt-2 text-xs text-slate-500 dark:text-slate-400">Organizator zatwierdzi wynik, zanim trafi do tabeli.</p>
            )}
            {setowy && (
              <div className="space-y-2">
                <p className="text-xs text-slate-500">{opisZasadSetow(zasadySetow)}. Wpisz punkty w każdym secie.</p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-ink">
                    <span className="w-12 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-center">{druzynaA?.nazwa ?? 'TBD'}</span>
                    <span className="w-2 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-center">{druzynaB?.nazwa ?? 'TBD'}</span>
                  </div>
                  {wierszeSetow.map((_, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-12 shrink-0 text-xs text-slate-500">Set {i + 1}</span>
                      {poleSetu(i, 'a')}
                      <span className="w-2 shrink-0 text-center text-slate-400">:</span>
                      {poleSetu(i, 'b')}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  {wierszeSetow.length < zasadySetow.liczbaSetow ? (
                    <button
                      type="button"
                      onClick={() => setSetyWpis([...wierszeSetow.map((x) => ({ ...x })), { a: 0, b: 0 }])}
                      className="min-h-[44px] text-sm font-medium text-primary-700"
                    >+ Kolejny set</button>
                  ) : <span />}
                  {wierszeSetow.length > 1 && wierszeSetow.length > domyslneSety.length && (
                    <button
                      type="button"
                      onClick={() => setSetyWpis(wierszeSetow.slice(0, -1))}
                      className="min-h-[44px] text-sm font-medium text-slate-500"
                    >Usuń ostatni set</button>
                  )}
                </div>
                <p className="text-center text-sm text-slate-600 dark:text-slate-300">
                  Wygrane sety: <span className="font-mono font-semibold text-ink">{wpisWynikA}:{wpisWynikB}</span>
                </p>
              </div>
            )}
            {!setowy && (<>
            <div className="grid grid-cols-2 gap-3">
              {([
                ['a', druzynaA?.nazwa, wpisA],
                ['b', druzynaB?.nazwa, wpisB],
              ] as const).map(([strona, nazwa, wartosc]) => (
                <div key={strona} className="flex flex-col items-center gap-2">
                  <span className="line-clamp-2 min-h-[2.5rem] text-center text-sm font-medium text-ink">{nazwa ?? 'TBD'}</span>
                  {/* Liczbę da się WPISAĆ, nie tylko wyklikać (2026-11-08):
                      przy 7:5 stukanie plusa dwanaście razy to strata czasu. */}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={99}
                    value={wartosc}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => ustawWpis(strona, Number(e.target.value))}
                    aria-label={`${jednostkaWyniku}, ${nazwa ?? 'drużyna'}`}
                    className="w-20 rounded-xl border border-slate-200 dark:border-slate-600 bg-transparent py-1 text-center font-mono text-4xl font-bold text-ink focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => ustawWpis(strona, wartosc - 1)}
                      aria-label={`Odejmij, ${nazwa ?? 'drużyna'}`}
                      className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 active:bg-slate-200"
                    ><Minus className="h-5 w-5" /></button>
                    <button
                      onClick={() => ustawWpis(strona, wartosc + 1)}
                      aria-label={`Dodaj, ${nazwa ?? 'drużyna'}`}
                      className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50 dark:bg-primary-950 text-primary-700 dark:text-primary-300 active:bg-primary-100"
                    ><Plus className="h-5 w-5" /></button>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-center text-xs text-slate-400">{jednostkaWyniku}</p>
            </>)}
            {/* STRZELCY OPCJONALNIE. Wskazani zapisują się jako gole ze
                strzelcem, reszta jako gole bez strzelca (`goleZWyniku()`),
                więc wynik zawsze równa się sumie goli w historii meczu. */}
            {strzelcyMozliwi && wpisA + wpisB > 0 && (
              <div className="space-y-2 border-t border-slate-100 dark:border-slate-700 pt-3">
                <p className="text-sm font-medium text-ink">Strzelcy <span className="font-normal text-slate-400">(opcjonalnie)</span></p>
                {([
                  ['a', druzynaA, wpisA],
                  ['b', druzynaB, wpisB],
                ] as const).map(([strona, druzyna, gole]) => {
                  if (!druzyna || gole === 0) return null;
                  const wybrani = strzelcyWpis[strona];
                  const sklad = druzyna.zawodnicy ?? [];
                  return (
                    <div key={strona}>
                      <p className="text-xs text-slate-500">
                        {druzyna.nazwa}: {wybrani.length} z {gole}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {wybrani.map((zid, i) => (
                          <button
                            key={`${zid}-${i}`}
                            onClick={() => setStrzelcyWpis((st) => ({ ...st, [strona]: st[strona].filter((_, k) => k !== i) }))}
                            className="rounded-full bg-primary-50 dark:bg-primary-950 px-2.5 py-1 text-xs font-medium text-primary-700 dark:text-primary-300"
                            aria-label={`Usuń strzelca ${sklad.find((z) => z.id === zid)?.imie ?? ''}`}
                          >
                            ⚽ {sklad.find((z) => z.id === zid)?.imie ?? 'zawodnik'} ×
                          </button>
                        ))}
                        {wybrani.length < gole && sklad.length > 0 && (
                          <select
                            value=""
                            onChange={(e) => {
                              const zid = e.target.value;
                              if (zid) setStrzelcyWpis((st) => ({ ...st, [strona]: [...st[strona], zid] }));
                            }}
                            aria-label={`Dodaj strzelca, ${druzyna.nazwa}`}
                            className="rounded-full border border-slate-300 dark:border-slate-600 px-2.5 py-1 text-xs dark:bg-slate-700 dark:text-slate-100"
                          >
                            <option value="">+ strzelec</option>
                            {sklad.map((z) => <option key={z.id} value={z.id}>{z.imie}</option>)}
                          </select>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {wpisWymagaKarnych && (
              <div>
                <p className="text-sm font-medium text-ink">Remis: potrzebny wynik karnych</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <input type="number" min={0} inputMode="numeric" value={karneA} onChange={(e) => setKarneA(Number(e.target.value) || 0)}
                    aria-label={`Karne, ${druzynaA?.nazwa ?? 'drużyna A'}`}
                    className="w-20 rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1.5 text-sm dark:bg-slate-700 dark:text-slate-100" />
                  <span className="text-slate-400">:</span>
                  <input type="number" min={0} inputMode="numeric" value={karneB} onChange={(e) => setKarneB(Number(e.target.value) || 0)}
                    aria-label={`Karne, ${druzynaB?.nazwa ?? 'drużyna B'}`}
                    className="w-20 rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1.5 text-sm dark:bg-slate-700 dark:text-slate-100" />
                </div>
              </div>
            )}
            <Button onClick={zapiszWynikAkcja} disabled={zapisujeWynik} className="w-full">
              {zglaszaKapitan
                ? `Wyślij wynik ${wpisWynikA}:${wpisWynikB} do zatwierdzenia`
                : poprawia ? `Zapisz poprawiony wynik ${wpisWynikA}:${wpisWynikB}` : `Zapisz wynik ${wpisWynikA}:${wpisWynikB}`}
            </Button>
            {zglaszaKapitan ? null : poprawia ? (
              <Button variant="outline" onClick={() => setPoprawia(false)} disabled={zapisujeWynik} className="w-full">
                Anuluj, zostaw {mecz.wynikA}:{mecz.wynikB}
              </Button>
            ) : (
              <p className="text-xs text-slate-400">
                {meczPucharowy ? 'Zwycięzca przejdzie do kolejnej rundy. ' : ''}Pomyłkę poprawisz później przyciskiem „Popraw wynik”.
              </p>
            )}
          </div>
        )}


        {/* DWA WIELKIE PRZYCISKI OBOK SIEBIE, po jednym na drużynę. Sześć
            godzin na stojąco, w słońcu, jedną ręką: gol pada i trzeba go
            zapisać w jednym dotknięciu, a dopiero potem odpowiedzieć na
            pytanie „kto strzelił" (arkusz ze składem, `ArkuszSkladu`). */}
        {prowadzi && trwajacy && !setowy && obieDruzynyZnane && !bezWynikow && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {([mecz.druzynaAId!, mecz.druzynaBId!] as const).map((druzynaId) => (
                <div key={druzynaId} className="space-y-2">
                  {koszykowka ? (
                    <>
                      <p className="truncate text-center text-sm font-medium text-ink">{nazwaDruzyny(druzynaId)}</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[1, 2, 3].map((pkt) => (
                          <button
                            key={pkt}
                            onClick={() => zapytajOZawodnika(druzynaId, 'punkty', pkt)}
                            className="min-h-[64px] rounded-xl bg-primary-50 dark:bg-primary-950 text-lg font-bold text-primary-700 dark:text-primary-300 active:bg-primary-100"
                          >
                            +{pkt}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <button
                      onClick={() => golOdRazu(druzynaId)}
                      // Niższy przycisk (2026-11-27): kartki i „Cofnij” mają
                      // się zmieścić na jednym ekranie telefonu z zegarem.
                      className="flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl bg-primary-50 dark:bg-primary-950 px-2 py-2 active:bg-primary-100 dark:active:bg-primary-900"
                    >
                      {/* Plus mówi „dodaj” (prośba właściciela 2026-11-22):
                          samo „GOL” czytało się jak etykieta, nie przycisk. */}
                      <span className="text-base font-bold text-primary-700 dark:text-primary-300">⚽ + GOL</span>
                      <span className="line-clamp-2 text-center text-xs text-slate-500 dark:text-slate-400">
                        {nazwaDruzyny(druzynaId)}
                      </span>
                    </button>
                  )}

                  {!koszykowka && (
                    <div className="flex justify-center gap-1.5">
                      <button
                        onClick={() => zapytajOZawodnika(druzynaId, 'zolta')}
                        aria-label={`Żółta kartka, ${nazwaDruzyny(druzynaId)}`}
                        className="min-h-[44px] min-w-[56px] rounded-lg bg-amber-50 px-2 text-base font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                      >+ 🟨</button>
                      <button
                        onClick={() => zapytajOZawodnika(druzynaId, 'czerwona')}
                        aria-label={`Czerwona kartka, ${nazwaDruzyny(druzynaId)}`}
                        // Neutralne tło: czerwień w Bojo znaczy „coś poszło źle",
                        // a znaczenie niesie sama ikona kartki (audyt 5, N10).
                        className="min-h-[44px] min-w-[56px] rounded-lg bg-slate-100 px-2 text-base font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                      >+ 🟥</button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {zdarzenia.length > 0 && (
              <button onClick={cofnijAkcja} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-ink">
                <Undo2 className="h-4 w-4" /> Cofnij ostatnie
              </button>
            )}
          </div>
        )}

        {prowadzi && trwajacy && setowy && obieDruzynyZnane && !bezWynikow && !meczRozstrzygnietySetami(setyZakonczone, zasadySetow) && (
          <div className="rounded-xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3">
            <p className="text-sm font-medium text-ink">
              Set {setyZakonczone.length + 1} z {zasadySetow.liczbaSetow}, do {zasadySetow.setDoPunktow} pkt.
              {' '}Wygrane sety: {wygranSetow(setyZakonczone).a}:{wygranSetow(setyZakonczone).b}
            </p>
            <div className="flex items-center justify-around gap-3">
              {(['a', 'b'] as const).map((strona) => (
                <div key={strona} className="flex flex-col items-center gap-2">
                  <span className="text-xs text-slate-400">{strona === 'a' ? druzynaA?.nazwa : druzynaB?.nazwa}</span>
                  {/* Wynik seta da się WPISAĆ (2026-12-02): kto nie liczy punkt
                      po punkcie, wpisuje „15:12” po secie i stuka „Zakończ set”. */}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={99}
                    value={aktualnySet[strona]}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => zapiszPunktSetu({ ...aktualnySet, [strona]: Math.max(0, Math.min(99, Math.floor(Number(e.target.value)) || 0)) })}
                    aria-label={`Punkty w secie, ${(strona === 'a' ? druzynaA?.nazwa : druzynaB?.nazwa) ?? 'drużyna'}`}
                    className="w-20 rounded-xl border border-slate-200 dark:border-slate-600 bg-transparent py-1 text-center font-mono text-3xl font-bold text-ink focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => zapiszPunktSetu({ ...aktualnySet, [strona]: Math.max(0, aktualnySet[strona] - 1) })}
                      className="h-11 w-11 rounded-lg bg-slate-100 text-lg font-semibold text-slate-600"
                    >−</button>
                    {/* A won set takes no more points (2026-12-15, Lipnica
                        trial: "25:0 and still counting"). Typing stays free
                        for an agreed score; "−" fixes a misclick. */}
                    <button
                      onClick={() => zapiszPunktSetu({ ...aktualnySet, [strona]: aktualnySet[strona] + 1 })}
                      disabled={setOsiagnalProg(aktualnySet, zasadySetow.setDoPunktow)}
                      aria-label={`Punkt dla: ${(strona === 'a' ? druzynaA?.nazwa : druzynaB?.nazwa) ?? 'drużyna'}`}
                      className="h-11 w-11 rounded-lg bg-primary-50 text-lg font-semibold text-primary-700 disabled:opacity-30"
                    >+</button>
                  </div>
                </div>
              ))}
            </div>
            {/* Próg z zasad turnieju (200): podpowiedź, nie zamek. Prowadzący
                kończy set sam, także przy innym wyniku (np. umowa na hali). */}
            {setOsiagnalProg(aktualnySet, zasadySetow.setDoPunktow) ? (
              <Button onClick={zakonczSetAkcja} className="w-full">
                Zakończ set {setyZakonczone.length + 1} ({aktualnySet.a}:{aktualnySet.b})
              </Button>
            ) : (
              <Button variant="outline" onClick={zakonczSetAkcja} className="w-full">Zakończ set</Button>
            )}
          </div>
        )}

        {/* Jeden przycisk końca naraz (2026-12-23): gdy pod zegarem stoi
            „Koniec meczu”, drugi tutaj tylko kazał się zastanawiać, który jest właściwy. */}
        {prowadzi && trwajacy && obieDruzynyZnane && (pokazZakoncz || !koniecPodZegarem) && (
          <div id="koniec-meczu" className="scroll-mt-24 rounded-xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3">
            {!pokazZakoncz ? (
              <Button variant="outline" onClick={() => setPokazZakoncz(true)} className="w-full">Zakończ mecz</Button>
            ) : (
              <div className="space-y-3">
                {wymagaKarnych && (
                  <div>
                    <p className="text-sm font-medium text-ink">Remis: potrzebny wynik karnych</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input type="number" min={0} value={karneA} onChange={(e) => setKarneA(Number(e.target.value) || 0)}
                        className="w-20 rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1.5 text-sm dark:bg-slate-700 dark:text-slate-100" />
                      <span className="text-slate-400">:</span>
                      <input type="number" min={0} value={karneB} onChange={(e) => setKarneB(Number(e.target.value) || 0)}
                        className="w-20 rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1.5 text-sm dark:bg-slate-700 dark:text-slate-100" />
                    </div>
                  </div>
                )}
                {/* Zawodnik meczu: zwinięty, bo bardzo opcjonalny (2026-11-08). */}
                {wszyscyZawodnicy.length > 0 && !bezWynikow && (
                  <details>
                    <summary className="cursor-pointer text-sm text-slate-500">Zawodnik meczu (opcjonalnie)</summary>
                    <select
                      value={mvpId}
                      onChange={(e) => setMvpId(e.target.value)}
                      aria-label="Zawodnik meczu"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1.5 text-sm dark:bg-slate-700 dark:text-slate-100"
                    >
                      <option value="">Bez wskazania</option>
                      {wszyscyZawodnicy.map((z) => <option key={z.id} value={z.id}>{z.imie}</option>)}
                    </select>
                  </details>
                )}
                {!bezWynikow && <div className="rounded-lg bg-slate-50 dark:bg-slate-700/40 px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                  Pomyłkę poprawisz później przyciskiem „Popraw wynik”.
                  {/* Zdanie o kolejnej rundzie tylko w meczu PUCHAROWYM.
                      Wcześniej stało wszędzie z dopiskiem „(jeśli to mecz
                      drabinki)", czyli aplikacja pytała prowadzącego o coś,
                      co sama wie. */}
                  {meczPucharowy && ' Zwycięzca przejdzie do kolejnej rundy.'}
                </div>}
                <div className="flex gap-2">
                  <Button onClick={zakonczMeczAkcja}>Zakończ mecz</Button>
                  <Button variant="outline" onClick={() => setPokazZakoncz(false)}>Anuluj</Button>
                </div>
              </div>
            )}
          </div>
        )}

        {mozePoprawic && !poprawia && (
          <Button variant="outline" onClick={poprawWynikAkcja} className="w-full">
            Popraw wynik
          </Button>
        )}

        {prowadzi && (trwajacy || mecz.status === 'zakonczony' || mecz.status === 'walkower') && !czyWolnyLos(mecz) && (
          <button
            type="button"
            onClick={resetujAkcja}
            className="w-full min-h-[44px] text-sm font-medium text-slate-500 hover:text-red-600"
          >
            {bezWynikow ? 'Resetuj mecz (od nowa)' : 'Resetuj mecz (od nowa, 0:0)'}
          </button>
        )}

        {zdarzenia.length > 0 && !setowy && (
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-500">Przebieg meczu</h2>
            {prowadzi && (
              <p className="text-xs text-slate-500 dark:text-slate-400">Dotknij gola albo kartki, żeby dodać lub zmienić zawodnika.</p>
            )}
            {/* PRZEBIEG PO STRONIE DRUŻYNY (2026-11-27, prośba właściciela):
                zdarzenie stoi po stronie drużyny, której dotyczy, jak nazwy
                w karcie wyniku. Gol (i samobój) po stronie drużyny, która
                dostała bramkę; kartka po stronie ukaranej. Minuta na środku,
                ikona przy zewnętrznej krawędzi: po prawej napis, a ikona na
                końcu. Nazwy drużyny w wierszu już nie ma, mówi o niej strona. */}
            {zdarzenia.map((z) => {
              const zDruzynyA = z.druzynaId === mecz.druzynaAId;
              const poLewej = z.typ === 'samobojczy' ? !zDruzynyA : zDruzynyA;
              const zawodnik = wszyscyZawodnicy.find((zw) => zw.id === z.zawodnikId);
              const [ikona, ...nazwaTypu] = ETYKIETA_ZDARZENIA[z.typ].split(' ');
              const tekst = zawodnik
                ? `${zawodnik.imie}${z.typ === 'samobojczy' ? ' (sam.)' : ''}${z.typ === 'punkty' && z.wartosc > 1 ? ` +${z.wartosc}` : ''}`
                : nazwaTypu.join(' ');
              const opis = (
                <span className={`flex min-w-0 items-center gap-2 ${poLewej ? '' : 'justify-end text-right'}`}>
                  {poLewej && <span className="shrink-0" aria-hidden>{ikona}</span>}
                  <span className="min-w-0 truncate">{tekst}</span>
                  {!poLewej && <span className="shrink-0" aria-hidden>{ikona}</span>}
                </span>
              );
              // Prowadzący dotyka wiersza i zmienia albo dopisuje strzelca
              // (194, 2026-11-28), także po meczu. Wynik się nie zmienia.
              const doEdycji = prowadzi && !z.id.startsWith('tymczasowe-');
              const etykieta = `${nazwaTypu.join(' ')}, ${zDruzynyA ? druzynaA?.nazwa : druzynaB?.nazwa}${zawodnik ? `, ${zawodnik.imie}` : ''}`;
              const wnetrze = (
                <>
                  {poLewej ? opis : <span />}
                  <span className="w-8 text-center font-mono text-xs text-slate-400">
                    {z.minuta !== undefined ? `${z.minuta}'` : ''}
                  </span>
                  {poLewej ? <span /> : opis}
                </>
              );
              return doEdycji ? (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setArkusz({ druzynaId: z.druzynaId, typ: z.typ, wartosc: z.wartosc, zdarzenieId: z.id })}
                  aria-label={`${etykieta}. ${zawodnik ? 'Zmień' : 'Dodaj'} ${z.typ === 'zolta' || z.typ === 'czerwona' ? 'zawodnika' : 'strzelca'}`}
                  className="-mx-2 grid min-h-[40px] w-[calc(100%+1rem)] grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg px-2 text-left text-sm text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {wnetrze}
                </button>
              ) : (
                <div
                  key={z.id}
                  aria-label={etykieta}
                  className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm text-slate-600 dark:text-slate-300"
                >
                  {wnetrze}
                </div>
              );
            })}
          </div>
        )}
        {/* CO DALEJ NA TEJ ARENIE. Sekunda po ostatnim gwizdku prowadzący
            wracał na listę meczów i szukał kolejnego wzrokiem. Jedno zdanie
            zamienia sześć godzin klikania po terminarzu w kolejkę. */}
        {prowadzi && nastepnyNaArenie && (
          <Link prefetch={false}
            href={`/${sekcjaUrl}/${id}/mecz/${nastepnyNaArenie.id}`}
            className="flex items-center gap-3 rounded-2xl border border-primary-100 dark:border-primary-900 bg-primary-50/60 dark:bg-primary-950/30 p-4"
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {nastepnyZalegly ? 'Najwcześniejszy mecz bez wyniku' : 'Następny na tym boisku'}
              </p>
              <p className="truncate text-sm font-semibold text-ink">
                {nazwaDruzynyZListy(nastepnyNaArenie.druzynaAId)} – {nazwaDruzynyZListy(nastepnyNaArenie.druzynaBId)}
              </p>
              {nastepnyNaArenie.zaplanowanyAt && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {etykietaTerminuMeczu(nastepnyNaArenie.zaplanowanyAt)}
                </p>
              )}
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-primary-600" />
          </Link>
        )}
        </div>
  );

  const okna = (
    <>
      {arkusz && (
        <ArkuszSkladu
          // Świeży gol już jest w wyniku: tytuł mówi to wprost, żeby nikt nie
          // dotknął „GOL” drugi raz, myśląc, że pierwszy się nie zapisał.
          tytul={arkusz.swiezy && arkusz.typ === 'gol' ? 'Gol zapisany. Kto strzelił?' : TYTUL_ARKUSZA[arkusz.typ]}
          podtytul={nazwaDruzyny(arkusz.druzynaId)}
          zawodnicy={skladDruzyny(arkusz.druzynaId)}
          // „Zapisz bez strzelca”, bez „Nie wiem kto” (decyzja właściciela
          // z 2026-11-21): brak nazwiska to normalny przypadek, nie niewiedza.
          etykietaPominiecia={arkusz.zdarzenieId
            ? (arkusz.typ === 'zolta' || arkusz.typ === 'czerwona' ? 'Bez nazwiska' : 'Bez strzelca')
            : arkusz.typ === 'gol' || arkusz.typ === 'samobojczy' || arkusz.typ === 'punkty'
              ? 'Zapisz bez strzelca' : 'Zapisz bez nazwiska'}
          onDopisz={(imie) => dopiszZawodnikaAkcja(arkusz.druzynaId, imie)}
          // SAMOBÓJ POD GOLEM (2026-11-21): gol drużyny X padł z samobója
          // rywala. Osobny przycisk „Samobójczy” stał przy kartkach i nie było
          // jasne, czyj to gol. Teraz: „GOL” drużyny X → „Samobój” → skład
          // RYWALA. Zdarzenie dostaje drużynę strzelającego, a wyzwalacz z 147
          // liczy je drużynie przeciwnej.
          // „Samobój” także przy zmianie już wpisanego gola (195), a przy
          // samobóju droga powrotna „To nie samobój”. Arkusz pokazuje wtedy
          // skład drużyny, która po zamianie jest strzelającą.
          akcjaDodatkowa={!przeciwnik(arkusz.druzynaId) ? undefined
            // Świeży gol: „Samobój” przełącza arkusz na skład rywala, a zamiana
            // gola w samobója dzieje się dopiero po wyborze. „To nie samobój”
            // wraca do zwykłego gola.
            : arkusz.swiezy ? (arkusz.typ === 'gol' ? {
                etykieta: 'Samobój',
                czerwona: true,
                onClick: () => setArkusz({ druzynaId: przeciwnik(arkusz.druzynaId)!, typ: 'samobojczy', wartosc: 1, zamiana: true, swiezy: true }),
              } : {
                etykieta: 'To nie samobój',
                onClick: () => setArkusz({ druzynaId: przeciwnik(arkusz.druzynaId)!, typ: 'gol', wartosc: 1, swiezy: true }),
              })
            : arkusz.zamiana ? undefined
            : arkusz.typ === 'gol' ? {
                etykieta: 'Samobój',
                czerwona: true,
                onClick: () => setArkusz({
                  druzynaId: przeciwnik(arkusz.druzynaId)!, typ: 'samobojczy', wartosc: 1,
                  zdarzenieId: arkusz.zdarzenieId, zamiana: !!arkusz.zdarzenieId,
                }),
              }
            : arkusz.typ === 'samobojczy' && arkusz.zdarzenieId ? {
                etykieta: 'To nie samobój',
                onClick: () => setArkusz({
                  druzynaId: przeciwnik(arkusz.druzynaId)!, typ: 'gol', wartosc: 1,
                  zdarzenieId: arkusz.zdarzenieId, zamiana: true,
                }),
              }
            : undefined}
          onWybor={odpowiedzArkusza}
          onZamknij={() => {
            // Zamknięcie arkusza anuluje zdarzenie (prowadzący pomylił drużynę).
            // Gol zapisany od pierwszego dotknięcia trzeba wtedy skasować.
            if (arkusz.swiezy) void anulujSwiezyGol();
            setArkusz(null);
          }}
        />
      )}
    </>
  );

  if (osadzony) {
    return (
      <>
        {konsola}
        {okna}
        {oknoPotwierdzenia}
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      {/* STAŁA RAMKA (2026-11-25): ten sam nagłówek i zakładki co na stronie
          turnieju; zaznaczone „Mecze”, a „‹ Mecze” wraca do listy. */}
      {turniej && (
        <RamkaTurnieju
          turniej={turniej}
          adres={adresTurnieju}
          // Prowadzący przychodzi z „Prowadź” i tam ma wrócić (2026-11-27,
          // test: „klikam mecz, żeby go prowadzić, a przenosi mnie do Mecze”).
          aktywna={prowadzi ? 'prowadz' : 'mecze'}
          // Prowadzący nie dostaje „‹ Prowadź” (2026-11-27): zakładka
          // „Prowadź” jest zaznaczona w ramce tuż nad, a linia zabierała
          // miejsce na ekranie prowadzenia.
          powrot={prowadzi ? undefined : { etykieta: 'Mecze', href: `/${sekcjaUrl}/${adresTurnieju}?tab=mecze` }}
          // Na meczu nagłówek nie jedzie za ekranem: na telefonie zabierał
          // miejsce, w którym prowadzący ma mieć gole, kartki i zegar.
          przyklejona={false}
          akcje={<>
          {menuWalkowera}
          </>}
        />
      )}

      {/* ZBITY EKRAN PROWADZENIA (2026-11-27, uwaga właściciela: „żeby było
          na jednym ekranie”): numer i faza meczu w karcie wyniku zamiast
          osobnego nagłówka, zegar w dwóch liniach, mniejsze odstępy. */}
      <main className={`mx-auto w-full ${SZEROKOSC_TURNIEJU} flex-1 px-4 py-3 lg:flex lg:justify-center lg:gap-6`}>
        {konsola}
        {kolejne.length > 0 && (
          <aside aria-label="Kolejne mecze" className="hidden w-64 shrink-0 self-start lg:sticky lg:top-24 lg:block">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Kolejne mecze</p>
            <ul className="space-y-1">
              {kolejne.map((m) => (
                <li key={m.id}>
                  <Link prefetch={false}
                    href={`/${sekcjaUrl}/${id}/mecz/${m.id}`}
                    className="block rounded-lg px-2.5 py-1.5 hover:bg-white dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {m.status === 'trwa' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-primary-700 dark:text-primary-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary-600" /> na żywo
                        </span>
                      ) : m.zaplanowanyAt ? (
                        <span className="font-semibold tabular-nums text-ink">{chwilaWPolsce(m.zaplanowanyAt).godzina.slice(0, 5)}</span>
                      ) : null}
                      <span>M{m.numer} · {etykietaFazyMeczu(m, grupyPoId)}</span>
                    </span>
                    <span className="block truncate text-sm text-ink">
                      {nazwaDruzynyZListy(m.druzynaAId)} – {nazwaDruzynyZListy(m.druzynaBId)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </main>

      {okna}
      {oknoPotwierdzenia}
    </div>
  );
}
