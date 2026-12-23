'use client';

import { PUSTA_TABELA } from '@/content/asystentTurnieju';
import WierszMeczu from '@/components/turnieje/WierszMeczu';
import { etykietaWpisowego, kwotaWpisowego, maWpisowe } from '@/lib/turniejWpisowe';
import { SHOW_TURNIEJ_OGLOSZENIA } from '@/lib/features';
import { useAdmin } from '@/lib/admin';
import { useAdresTurniejuWPasku, useSekcjaTurnieju } from '@/lib/useAdres';
import { slowoTurnieju } from '@/lib/rodzajTurnieju';
import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { MapPin, Users, Navigation, Share2, ChevronDown, ChevronRight, Trophy, Wallet, Bell, BellRing, HeartHandshake, ExternalLink } from 'lucide-react';
import { zbiorkaTurnieju, adresDoPodpisu } from '@/lib/ekranTurnieju';
import Header from '@/components/layout/Header';
import EkranLadowania from '@/components/ui/EkranLadowania';
import Button from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/lib/toast';
import { usePotwierdzenie } from '@/lib/usePotwierdzenie';
import {
  getTurniej, uprawnieniaTurnieju, getMojaOsobe, przyjmujeZgloszenia,
  getOgloszenia, dodajOgloszenie, usunOgloszenie, getBlikTurnieju,
  czyTurniejProbny, czyObserwujeTurniej, obserwujTurniej, ustawWyroznieniaTurnieju } from '@/lib/turnieje';
import { getDruzyny, getDruzynyZeSkladem, getMojaDruzyne, zamienDruzyneWEkipe } from '@/lib/turniejDruzyny';
import { getMecze, getAreny, getGrupy, getZdarzeniaTurnieju, getPrzerwy, zapiszPrzesuniecieTerminarza } from '@/lib/turniejMecze';
import PrzesunTerminarz from '@/components/turnieje/PrzesunTerminarz';
import WierszPrzerwy from '@/components/turnieje/WierszPrzerwy';
import WierszDnia from '@/components/turnieje/WierszDnia';
import TerminarzLigi from '@/components/turnieje/TerminarzLigi';
import { chwilaWPolsce } from '@/lib/czasPolski';
import { etykietaFazyMeczu, FORMAT_LABEL, opisFormatu, etykietaTerminuTurnieju, kolejkaDnia, stanTurnieju, stanZapisowTurnieju, liczDruzynyWTurnieju, liczCzekajaceZgloszenia, etykietaZdobyczy, maBramkarza, etykietaTerminuMeczu, porownajTermin, terminarzZPrzerwami, meczPrzed, zawezDoMeczow, nazwaGrupyPelna, tytulGrupy, terminMinal, miejsceTurnieju, ligaWieleDni, opisCzasuMeczu } from '@/lib/turniejEtykiety';
import { kolejnoscEtapow, najpierwMoje, opisAwansu, tabeleTurnieju, type EtapTabeli } from '@/lib/turniejTabela';
import { krolStrzelcow as wyznaczKrolaStrzelcow, obliczKlasyfikacje, posortujKlasyfikacje } from '@/lib/turniejStatystyki';
import { linkDoTurnieju, udostepnijTurniej } from '@/lib/turniejShare';
import { getZdjecia, getSponsorzy } from '@/lib/turniejGaleria';
import { podiumTurnieju, tabelaPodiumGrupFinalowych, tekstPodium, medal, imieZDruzyna, type KrolStrzelcowPodium, type Wyroznienie } from '@/lib/turniejPodium';
import { linkDojazdu } from '@/lib/utils';
import { withCount } from '@/lib/plural';
import { czyUkrycOrganizatora } from '@/lib/organizatorTurnieju';
import { adresZgloszeniaGoscia } from '@/lib/zgloszenieDruzyny';
import { sportEmoji, sportLabel } from '@/lib/sports';
import TabelaGrupy from '@/components/turnieje/TabelaGrupy';
import Drabinka from '@/components/turnieje/Drabinka';
import Klasyfikacja from '@/components/turnieje/Klasyfikacja';
import LiderzyStrzelcow from '@/components/turnieje/LiderzyStrzelcow';
import RozstrzygnijKrolaStrzelcow from '@/components/turnieje/RozstrzygnijKrolaStrzelcow';
import Ogloszenia from '@/components/turnieje/Ogloszenia';
import Galeria from '@/components/turnieje/Galeria';
import Sponsorzy from '@/components/turnieje/Sponsorzy';
import ProsbyDoRozpatrzenia from '@/components/turnieje/ProsbyDoRozpatrzenia';
import WynikiDoZatwierdzenia from '@/components/turnieje/WynikiDoZatwierdzenia';
import AsystentOrganizatora from '@/components/turnieje/AsystentOrganizatora';
import RamkaTurnieju, { SZEROKOSC_TURNIEJU } from '@/components/turnieje/RamkaTurnieju';
import TurniejWiecej from '@/components/turnieje/TurniejWiecej';
import PasekZorganizujMecz from '@/components/turnieje/PasekZorganizujMecz';
import UdostepnijTurniej from '@/components/turnieje/UdostepnijTurniej';
import LinkDoCyklu from '@/components/turnieje/LinkDoCyklu';
import KartaDruzyny from '@/components/turnieje/KartaDruzyny';
import { nazwaSlotu } from '@/components/turnieje/KartaMeczu';
import SciankaLogowania from '@/components/turnieje/SciankaLogowania';
import type { Turniej, TurniejDruzyna, TurniejOsoba, TurniejMecz, TurniejArena, TurniejGrupa, TurniejZdarzenie, TurniejOgloszenie, TurniejZdjecie, TurniejSponsor, TurniejPrzerwa } from '@/types';
import { czyWolnyLos, jestSportemSetowym, opisZasadSetow } from '@/lib/turniejWynik';
import { kluczTurnieju as K, zPamieci, zapamietaj } from '@/lib/turniejPamiec';

// Sześć zakładek zamiast czterech. „Terminarz" i „Wyniki" dzieliły wcześniej
// ten sam zbiór meczów, a tabela i drabinka siedziały razem w „Wynikach" —
// czyli jedna zakładka odpowiadała na trzy różne pytania naraz („kiedy gramy",
// „jak poszło", „kto awansuje"). Dziś każde ma swoje miejsce, a zakładki bez
// treści (tabela bez grup, drabinka bez fazy pucharowej) w ogóle się nie
// pokazują — pusta zakładka jest gorsza niż jej brak.
// TRZY zakładki, nie sześć — po przeglądzie modułu na żywo (2026-09-17).
//
// Sześć nie mieściło się w szerokości telefonu: „Drabinka" była ucięta, więc
// istniała wyłącznie dla kogoś, kto pomyślał, żeby przewinąć pasek w bok.
// Do tego połowa z nich pokazywała TE SAME karty meczów w innym opakowaniu:
// Terminarz mecze przyszłe, Wyniki te same karty po rozegraniu, Drabinka
// jeszcze raz półfinały i finał.
//
// „Info" WRACA jako zakładka (2026-09-19) — cofnięcie jednej, konkretnej
// części decyzji z 2026-09-17. Wtedy pełna karta (termin, miejsce, format,
// zasady, wpisowe, organizator, opis, regulamin) przeniosła się na sam
// początek strony jako „nagłówek", ale to znaczyło, że zasłania górną część
// KAŻDEJ zakładki — na Tabeli i drabince trzeba było przewinąć ją całą, żeby
// zobaczyć samą tabelę. Zostaje po niej jeden skondensowany wiersz (emoji,
// status, termin skrócony, liczba drużyn, Udostępnij) widoczny zawsze —
// to jest treść, której czytający potrzebuje niezależnie od tego, na którą
// zakładkę patrzy. Reszta wraca do bycia zakładką, bo to właśnie „rzecz do
// porównania" z resztą — ktoś, kto już wie, kiedy grają, nie musi jej wcale
// otwierać.
type Zakladka = 'info' | 'mecze' | 'tabela' | 'druzyny' | 'wiecej';


type WidokMeczow = 'najblizsze' | 'rozegrane';

const KOLUMNY_RZEDU = { 1: 'lg:grid-cols-1', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3' } as const;

/** Glues neighbouring matches with the same start time into one row (one
 *  match per pitch), so on a computer they stand side by side. Breaks and
 *  day headers stay as they are. */
function rzedyPoGodzinie<W extends { typ: string; mecz?: TurniejMecz }>(
  pozycje: readonly W[],
): (Exclude<W, { typ: 'mecz' }> | { typ: 'rzad'; mecze: TurniejMecz[] })[] {
  const wynik: (Exclude<W, { typ: 'mecz' }> | { typ: 'rzad'; mecze: TurniejMecz[] })[] = [];
  for (const p of pozycje) {
    if (p.typ !== 'mecz' || !p.mecz) { wynik.push(p as Exclude<W, { typ: 'mecz' }>); continue; }
    const ostatni = wynik[wynik.length - 1];
    if (ostatni && ostatni.typ === 'rzad' && 'mecze' in ostatni && p.mecz.zaplanowanyAt
      && ostatni.mecze[0].zaplanowanyAt === p.mecz.zaplanowanyAt) ostatni.mecze.push(p.mecz);
    else wynik.push({ typ: 'rzad', mecze: [p.mecz] });
  }
  return wynik;
}

/** Rozegrane mecze jednej grupy, zwinięte pod jej tabelą. */
function MeczeGrupy({ mecze, wiersz }: {
  mecze: TurniejMecz[];
  /** Jak narysować mecz (`WierszMeczu`, jeden wiersz). */
  wiersz: (m: TurniejMecz) => React.ReactNode;
}) {
  const [rozwiniete, setRozwiniete] = useState(false);
  if (mecze.length === 0) return null;
  return (
    <div>
      <button
        onClick={() => setRozwiniete((v) => !v)}
        className="inline-flex items-center gap-1 text-xs font-medium text-primary-600"
        aria-expanded={rozwiniete}
      >
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${rozwiniete ? 'rotate-180' : ''}`} />
        {rozwiniete ? 'Zwiń' : `Wyniki i terminarz (${mecze.length})`}
      </button>
      {rozwiniete && (
        <div className="mt-2 space-y-2">
          {mecze.map(wiersz)}
        </div>
      )}
    </div>
  );
}

/** "Obserwuj turniej" hidden for now (owner, 2026-12-05). The logic and
 *  `obserwujTurniej()` stay; flip to bring the button back. */
const POKAZ_OBSERWUJ = false;

const wielkaLitera = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function TurniejClient() {
  const { id } = useParams<{ id: string }>();
  const jestAdmin = useAdmin();
  // Adres z nazwą (177): do linków udostępniania i do paska przeglądarki.
  const adresTurnieju = useAdresTurniejuWPasku(id);
  const sekcjaUrl = useSekcjaTurnieju(id) ?? 'turnieje';
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: sesjaSieOdtwarza } = useAuth();
  const { toast } = useToast();
  const { potwierdz, oknoPotwierdzenia } = usePotwierdzenie();
  // Do listy turniejów tylko z linku (pusta historia). Na ten ekran prowadzi
  // też karta meczu, profil gracza i link z WhatsAppa, a `router.push` na
  // sztywnego rodzica odbijał wtedy systemowe „wstecz" z powrotem tutaj.

  // Stan startowy z tego, co karta już widziała (`lib/turniejPamiec.ts`):
  // powrót z meczu, drużyny albo panelu rysuje stronę od razu, a świeże dane
  // dochodzą w tle. Po przeładowaniu pamięć jest pusta i wszystko jak dawniej.
  const [turniej, setTurniej] = useState<Turniej | null>(() => zPamieci<Turniej | null>(K.turniej(id)) ?? null);
  const [druzyny, setDruzyny] = useState<TurniejDruzyna[]>(
    () => zPamieci<TurniejDruzyna[]>(K.druzynyZeSkladem(id)) ?? zPamieci<TurniejDruzyna[]>(K.druzyny(id)) ?? [],
  );
  const [osoba, setOsoba] = useState<TurniejOsoba | null>(() => (user ? zPamieci<TurniejOsoba | null>(K.mojaOsoba(id, user.id)) ?? null : null));
  const [mecze, setMecze] = useState<TurniejMecz[]>(() => zPamieci<TurniejMecz[]>(K.mecze(id)) ?? []);
  const [areny, setAreny] = useState<TurniejArena[]>(() => zPamieci<TurniejArena[]>(K.areny(id)) ?? []);
  const [przerwy, setPrzerwy] = useState<TurniejPrzerwa[]>(() => zPamieci<TurniejPrzerwa[]>(K.przerwy(id)) ?? []);
  const [grupy, setGrupy] = useState<TurniejGrupa[]>(() => zPamieci<TurniejGrupa[]>(K.grupy(id)) ?? []);
  const [zdarzenia, setZdarzenia] = useState<TurniejZdarzenie[]>(() => zPamieci<TurniejZdarzenie[]>(K.zdarzenia(id)) ?? []);
  const [ogloszenia, setOgloszenia] = useState<TurniejOgloszenie[]>(() => zPamieci<TurniejOgloszenie[]>(K.ogloszenia(id)) ?? []);
  /** Ogłoszeń nie dało się wczytać — puste miejsce ma powiedzieć co innego niż „nie ma ogłoszeń". */
  const [ogloszeniaBlad, setOgloszeniaBlad] = useState(false);
  const [zdjecia, setZdjecia] = useState<TurniejZdjecie[]>(() => zPamieci<TurniejZdjecie[]>(K.zdjecia(id)) ?? []);
  const [sponsorzy, setSponsorzy] = useState<TurniejSponsor[]>(() => zPamieci<TurniejSponsor[]>(K.sponsorzy(id)) ?? []);
  const [mojaDruzyna, setMojaDruzyna] = useState<TurniejDruzyna | null>(
    () => (user ? zPamieci<TurniejDruzyna | null>(K.mojaDruzyna(id, user.id)) ?? null : null),
  );
  const [blikTelefon, setBlikTelefon] = useState<string | null>(() => zPamieci<string | null>(K.blik(id)) ?? null);
  const [ladowanie, setLadowanie] = useState(() => !zPamieci<Turniej | null>(K.turniej(id)));
  const [notFound, setNotFound] = useState(false);
  const [bladWczytania, setBladWczytania] = useState(false);
  const [widokReczny, setWidokReczny] = useState<WidokMeczow | null>(null);
  // `null` = użytkownik jeszcze nie wybrał, więc obowiązuje domyślne „nasze"
  // dla kogoś, kto w turnieju gra.
  const [tylkoNaszeReczne, setTylkoNaszeReczne] = useState<boolean | null>(null);
  const [organizator, setOrganizator] = useState<string | null>(() => zPamieci<OrganizatorTurnieju>(K.organizator(id))?.nazwa ?? null);
  // 2A (2026-12-06): the organiser with a face, right under the name. A guest
  // from a link trusts a person more than an app; the count of their
  // tournaments shows only from the second one (a "1" says nothing).
  const [organizatorAvatar, setOrganizatorAvatar] = useState<string | null>(() => zPamieci<OrganizatorTurnieju>(K.organizator(id))?.avatar ?? null);
  // OBSERWOWANIE (184, 2026-11-22): kibic albo zawodnik bez drużyny ma
  // turniej na koncie („Moje mecze”, „/turnieje” → Moje) bez szukania linku.
  const [obserwuje, setObserwuje] = useState(false);
  const [obserwujeZapis, setObserwujeZapis] = useState(false);
  useEffect(() => {
    if (!user) { setObserwuje(false); return; }
    let aktualne = true;
    czyObserwujeTurniej(id, user.id).then((w) => { if (aktualne) setObserwuje(w); });
    return () => { aktualne = false; };
  }, [id, user]);
  const przelaczObserwowanie = async () => {
    if (!user) return;
    setObserwujeZapis(true);
    try {
      await obserwujTurniej(id, user.id, !obserwuje);
      setObserwuje(!obserwuje);
      toast(obserwuje ? 'Nie obserwujesz już turnieju' : 'Obserwujesz. Turniej jest w „Moje mecze”');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać', 'error');
    } finally {
      setObserwujeZapis(false);
    }
  };

  // ODŚWIEŻANIE CO 20 SEKUND, gdy turniej trwa. Plan (§10) zakładał je od
  // początku — świadomie zamiast Supabase Realtime, który wymaga ręcznego
  // włączenia replikacji („działa u mnie, milczy na produkcji"). W kodzie nie
  // było ani jednego `setInterval`, więc wynik „na żywo" wymagał pociągnięcia
  // strony w dół, czyli nie był na żywo.
  //
  // Odświeżamy WYŁĄCZNIE to, co się zmienia w trakcie gry (mecze i zdarzenia),
  // nie cały komplet: drużyny, grupy i areny stoją w miejscu, a turniej na
  // 200 meczów odpytywany co 20 sekund komplet by odczuł.
  const turniejTrwa = !!turniej && turniej.status === 'trwa';
  useEffect(() => {
    if (!turniejTrwa) return;
    // 15 s i od razu po powrocie do karty (2026-11-27): telefon wyjęty
    // z kieszeni pokazywał wynik sprzed kilku minut.
    const odswiez = () => {
      if (document.visibilityState !== 'visible') return;
      Promise.all([getMecze(id), getZdarzeniaTurnieju(id)])
        .then(([m, z]) => { setMecze(m); setZdarzenia(z); })
        .catch(() => undefined);
    };
    const czasomierz = setInterval(odswiez, 15_000);
    document.addEventListener('visibilitychange', odswiez);
    return () => { clearInterval(czasomierz); document.removeEventListener('visibilitychange', odswiez); };
  }, [turniejTrwa, id]);

  // Inna zakładka TEJ SAMEJ strony: sam adres, bez rundy do serwera
  // (`RamkaTurnieju`, audyt 2026-12-05). `useSearchParams` słucha pushState.
  const naZakladke = (zakladka: string) => {
    window.history.pushState(null, '', `${window.location.pathname}?tab=${zakladka}`);
    window.scrollTo({ top: 0 });
  };

  const tabParam = searchParams.get('tab');
  // Stare adresy (`?tab=terminarz`, `?tab=wyniki`, `?tab=drabinka`) prowadzą
  // tam, gdzie ich treść dziś mieszka.
  //
  // BRAK `?tab=` znaczy Info, w każdym stanie turnieju (patrz niżej).
  const zakladkaZAdresu: Zakladka | null =
    tabParam === 'info' ? 'info'
      : tabParam === 'wiecej' ? 'wiecej'
      : tabParam === 'druzyny' ? 'druzyny'
      : tabParam === 'tabela' || tabParam === 'drabinka' ? 'tabela'
      : tabParam === 'mecze' || tabParam === 'terminarz' || tabParam === 'wyniki' ? 'mecze'
      : null;
  const widokZAdresu: WidokMeczow | null =
    tabParam === 'wyniki' ? 'rozegrane' : tabParam === 'terminarz' ? 'najblizsze' : null;

  // JEDNA ZAKŁADKA „DRUŻYNY” (2026-12-23). Organizator miał dwie o tej samej
  // nazwie: publiczną listę i narzędzia w panelu. Zostają narzędzia; stare linki
  // i powiadomienia (`?tab=druzyny`) prowadzą do nich, a widok gości otwiera
  // z panelu `&widok=gosc`.
  const widokGoscia = searchParams.get('widok') === 'gosc';
  const zarzadzaDruzynami = !!turniej && uprawnieniaTurnieju(turniej, osoba, user?.id, jestAdmin).mozeZarzadzacDruzynami;
  useEffect(() => {
    if (tabParam === 'druzyny' && !widokGoscia && zarzadzaDruzynami) router.replace(`/${sekcjaUrl}/${id}/panel?tab=druzyny`);
  }, [tabParam, widokGoscia, zarzadzaDruzynami, router, sekcjaUrl, id]);

  // Turniej, który już stoi na ekranie. Sesja odtwarza się PO pierwszym
  // renderze (`user` z null na konto), więc efekt niżej leci drugi raz:
  // dociąga to, co dotyczy mnie, ale nie może przy tym zasłonić gotowej
  // strony ekranem „Ładuję…” (audyt 2026-12-05: zalogowany widział stronę
  // turnieju dwa razy).
  const wczytanyId = useRef<string | null>(zPamieci<Turniej | null>(K.turniej(id)) ? id : null);
  /** Dla kogo poszedł poprzedni przebieg efektu niżej (turniej i konto). */
  const przebiegDla = useRef<{ id: string; userId: string | null } | null>(null);
  const biezacyId = useRef(id);
  biezacyId.current = id;
  useEffect(() => {
    // Najpierw sesja, potem turniej (2026-12-07). Bez tego pierwszy przebieg
    // szedł jako gość, a sesja odtworzona w jego trakcie wyrzucała go do kosza
    // i pobierała wszystko drugi raz. Gość czeka tu tylko na odczyt
    // z pamięci przeglądarki, bez sieci.
    if (sesjaSieOdtwarza) return;
    let aktualne = true;
    if (wczytanyId.current !== id) setLadowanie(true);
    // DWA ETAPY (2026-11-28, „czasami długo ładuje”). Strona czekała na
    // jedenaście zapytań naraz, w tym składy wszystkich drużyn, gole, galerię
    // i sponsorów, zanim pokazała cokolwiek. Teraz:
    //  1. RAZEM Z TURNIEJEM (równolegle, nie po nim): drużyny bez składów,
    //     mecze, grupy i to, co dotyczy MNIE (uprawnienia, moja drużyna).
    //     Tyle wystarcza, żeby narysować każdą zakładkę.
    //  2. W TLE, gdy strona już stoi: składy, zdarzenia (strzelcy), boiska,
    //     przerwy, ogłoszenia, galeria, sponsorzy, BLIK, organizator.
    //
    // `allSettled`, NIE `all`, z tego samego powodu co wcześniej: baza bez
    // migracji `150` nie miała `turniej_ogloszenia` i `Promise.all` zamieniał
    // brak jednej sekcji w „Nie znaleziono turnieju”. Każda sekcja ma własny
    // stan pusty; „nie znaleziono” znaczy wyłącznie brak samego turnieju.
    const wynik = <T,>(r: PromiseSettledResult<T>, zapas: T): T => (r.status === 'fulfilled' ? r.value : zapas);

    // SESJA DOSZŁA PO STRONIE (2026-12-07). Przebieg bez konta przed chwilą
    // pobrał komplet tego turnieju; teraz brakuje wyłącznie tego, co zależy
    // od konta: moja rola, moja drużyna, składy (RLS) i BLIK. Wcześniej leciał
    // jeszcze raz cały komplet, czyli przy każdym przeładowaniu ~10 zapytań
    // na darmo.
    const poprzedni = przebiegDla.current;
    przebiegDla.current = { id, userId: user?.id ?? null };
    if (user && poprzedni?.id === id && poprzedni.userId === null && wczytanyId.current === id) {
      void Promise.allSettled([
        getMojaOsobe(id, user.id),
        getMojaDruzyne(id, user.id),
        getDruzynyZeSkladem(id),
      ]).then(([o, mj, sklady]) => {
        if (!aktualne) return;
        setOsoba(wynik(o, null));
        setMojaDruzyna(wynik(mj, null));
        const zeSkladem = wynik(sklady, null);
        if (zeSkladem) setDruzyny(zeSkladem);
      });
      const t = zPamieci<Turniej | null>(K.turniej(id));
      if (t && maWpisowe(t)) getBlikTurnieju(id).then((tel) => { if (aktualne) setBlikTelefon(tel); }).catch(() => {});
      return () => { aktualne = false; };
    }
    Promise.all([
      getTurniej(id),
      Promise.allSettled([
        getDruzyny(id),
        getMecze(id),
        getGrupy(id),
        user ? getMojaOsobe(id, user.id) : Promise.resolve(null),
        user ? getMojaDruzyne(id, user.id) : Promise.resolve(null),
      ]),
    ])
      .then(async ([t, [d, m, g, o, mj]]) => {
        if (!aktualne) return;
        if (!t) { setNotFound(true); return; }
        // PAGE DRAWN WHOLE (2026-12-07, owner: "nie 0, a potem że jednak
        // jest"). Two things used to land after the page was up and push it
        // down: the organiser row above the date card, and on a finished
        // tournament the top scorer and awards inside the podium card (they
        // need squads and goals). They are waited for here, under the loading
        // screen; the rest of stage 2 stays in the background.
        const zakonczony = t.status === 'zakonczony';
        const [org, podium] = await Promise.all([
          pobierzOrganizatora(t.organizatorId),
          zakonczony
            ? Promise.allSettled([user ? getDruzynyZeSkladem(id) : Promise.resolve(null), getZdarzeniaTurnieju(id)])
            : Promise.resolve(null),
        ]);
        if (!aktualne) return;
        zapamietaj(K.organizator(id), org);
        setOrganizator(org.nazwa);
        setOrganizatorAvatar(org.avatar);
        wczytanyId.current = id;
        setTurniej(t);
        // Lekka lista (bez składów) nie może zgasić składów, które ekran już
        // pokazuje z pamięci: zostają do czasu świeżych z etapu 2.
        setDruzyny((poprzednie) => {
          const lekkie = wynik(d, poprzednie);
          const sklady = new Map(poprzednie.filter((x) => x.zawodnicy).map((x) => [x.id, x]));
          return lekkie.map((x) => {
            const zeSkladem = sklady.get(x.id);
            return zeSkladem && !x.zawodnicy
              ? { ...x, zawodnicy: zeSkladem.zawodnicy, liczbaZawodnikow: zeSkladem.liczbaZawodnikow }
              : x;
          });
        });
        setMecze(wynik(m, []));
        setGrupy(wynik(g, []));
        setOsoba(wynik(o, null));
        setMojaDruzyna(wynik(mj, null));
        if (podium) {
          const zeSkladem = wynik(podium[0], null);
          if (zeSkladem) setDruzyny(zeSkladem);
          setZdarzenia(wynik(podium[1], []));
        }
        setLadowanie(false);

        // ── Etap 2: w tle ──────────────────────────────────────────────────
        // Squads and goals of a finished tournament came with stage 1.
        void Promise.allSettled([
          user && !podium ? getDruzynyZeSkladem(id) : Promise.resolve(null),
          getAreny(id),
          podium ? Promise.resolve(null) : getZdarzeniaTurnieju(id),
          getOgloszenia(id),
          getZdjecia(id),
          getSponsorzy(id),
          getPrzerwy(id),
        ]).then(([sklady, a, z, og, zd, sp, pr]) => {
          // Ten sam turniej, choć efekt poleciał drugi raz (doszła sesja):
          // przebieg z kontem nie pyta już o galerię, boiska i gole, więc
          // wynik tego przebiegu ma trafić na ekran.
          if (!aktualne && biezacyId.current !== id) return;
          // Składy podmieniają lekką listę drużyn tylko, gdy przyszły: bez nich
          // (gość, błąd) zostaje lista z etapu 1.
          const zeSkladem = wynik(sklady, null);
          if (zeSkladem) setDruzyny(zeSkladem);
          setAreny(wynik(a, []));
          const noweZdarzenia = wynik(z, null);
          if (noweZdarzenia) setZdarzenia(noweZdarzenia);
          setOgloszenia(wynik(og, []));
          setOgloszeniaBlad(og.status === 'rejected');
          // Galeria, sponsorzy (159) i przerwy (176): bez migracji sekcje
          // po prostu się nie pokazują.
          setZdjecia(wynik(zd, []));
          setSponsorzy(wynik(sp, []));
          setPrzerwy(wynik(pr, []));
        });
        // BLIK: tylko zarządzający i kapitanowie mają RLS-owe prawo do wiersza,
        // reszta nie dostanie nic, więc wołanie jest bezpieczne bez roli.
        if (maWpisowe(t) && user) {
          getBlikTurnieju(id).then((tel) => { if (aktualne) setBlikTelefon(tel); }).catch(() => {});
        }
      })
      // Tu dochodzi się WYŁĄCZNIE wtedy, gdy padło samo `getTurniej` (sieć,
      // RLS). „Nie znaleziono" byłoby wtedy kłamstwem — turniej może istnieć.
      .catch(() => { if (aktualne) setBladWczytania(true); })
      .finally(() => { if (aktualne) setLadowanie(false); });
    return () => { aktualne = false; };
  }, [id, user, sesjaSieOdtwarza]);

  if (ladowanie) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <EkranLadowania />
      </div>
    );
  }

  if (bladWczytania && !turniej) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <div className="flex-1 py-24 text-center">
          <p className="font-medium text-ink">Nie udało się wczytać turnieju</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Sprawdź połączenie i spróbuj ponownie.</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-3 text-sm font-medium text-primary-600"
          >
            Spróbuj ponownie
          </button>
        </div>
      </div>
    );
  }

  if (notFound || !turniej) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <div className="flex-1 py-24 text-center">
          <p className="font-medium text-ink">Nie znaleziono turnieju</p>
          <Link prefetch={false} href="/turnieje" className="mt-2 inline-block text-sm text-primary-600">Wróć do listy turniejów</Link>
        </div>
      </div>
    );
  }

  // Przełącznik „Organizator / Uczestnik” usunięty 2026-11-25 (decyzja
  // właściciela): ukrywał tylko „Panel”, galerię i ogłoszenia, a zarządzanie
  // wyjeżdża do osobnych zakładek organizatora, więc nie miał czego chować.
  const uprawnienia = uprawnieniaTurnieju(turniej, osoba, user?.id, jestAdmin);
  const zbiorka = zbiorkaTurnieju(turniej);
  // Liga mówi „liga”, nie „turniej” (2026-12-11, `lib/rodzajTurnieju.ts`).
  const slowo = slowoTurnieju(turniej.format);
  const liga = turniej.format === 'liga';
  const druzynyPoId = new Map(druzyny.map((d) => [d.id, d.nazwa]));
  const meczePoId = new Map(mecze.map((m) => [m.id, m]));
  const arenyPoId = new Map(areny.map((a) => [a.id, a.nazwa]));
  const grupyPoId = new Map(grupy.map((g) => [g.id, g]));
  // Grupa finałowa (175) nie ma przypisanych drużyn: grają w niej ci, których
  // baza wpisała do jej meczów po rozstrzygnięciu grup.
  const grupyZwykle = grupy.filter((g) => !g.finalowa);

  const meczeGrupowe = mecze.filter((m) => m.faza === 'grupa' || m.faza === 'liga');
  const meczeDrabinki = mecze.filter((m) => m.faza !== 'grupa' && m.faza !== 'liga');

  // Rozegrany = ma wynik, który się już nie zmieni. Mecz TRWAJĄCY nie jest
  // wynikiem, tylko najbliższą rzeczą do obejrzenia, więc ląduje na górze
  // terminarza, nie w wynikach — tak samo liczy go `obliczTabele()`, które
  // bierze wyłącznie `zakonczony` i `walkower`.
  const rozegrany = (m: TurniejMecz) => m.status === 'zakonczony' || m.status === 'walkower';
  // Wolny los nie jest ani nadchodzącym meczem, ani wynikiem: nikt w nim nie
  // gra. Widać go w drabince (przygaszony), na liście meczów byłby „0:0".
  const meczeNaLiscie = mecze.filter((m) => !czyWolnyLos(m));
  const meczePrzyszle = meczeNaLiscie
    .filter((m) => !rozegrany(m))
    .sort((a, b) => (a.status === 'trwa' ? -1 : b.status === 'trwa' ? 1 : porownajTermin(a, b)));
  const meczeRozegrane = meczeNaLiscie.filter(rozegrany).sort((a, b) => porownajTermin(b, a));
  // Moja grupa pierwsza (2026-11-28); wiersze w tabeli zostają po miejscach.
  const tabeleGrup = najpierwMoje(tabeleTurnieju(turniej, grupy, mecze, druzyny),
    (t) => !!mojaDruzyna && t.wiersze.some((w) => w.druzynaId === mojaDruzyna.id));
  // BIEŻĄCY ETAP NA GÓRZE (2026-12-14, XIV Mikołajkowy Turniej): po
  // rozegraniu grup grupa półfinałowa (albo drabinka) przeskakuje nad
  // rozegrane grupy. Kolejność liczy `kolejnoscEtapow()`.
  const czyFinalowa = (m: TurniejMecz) => !!(m.grupaId && grupyPoId.get(m.grupaId)?.finalowa);
  const etapyTabeli = kolejnoscEtapow([
    { etap: 'grupy', mecze: meczeGrupowe.filter((m) => !czyFinalowa(m)) },
    { etap: 'finalowe', mecze: meczeGrupowe.filter(czyFinalowa) },
    { etap: 'drabinka', mecze: meczeDrabinki },
  ]);
  const tabeleEtapu = (etap: EtapTabeli) => (etap === 'drabinka'
    ? []
    : tabeleGrup.filter((t) => (etap === 'finalowe') === !!t.grupa?.finalowa));
  const tabeleWKolejnosci = etapyTabeli.flatMap(tabeleEtapu);
  const etapyWidoczne = etapyTabeli.filter((e) => (e === 'drabinka' ? meczeDrabinki.length > 0 : tabeleEtapu(e).length > 0));

  // Drużyny pogrupowane tak, jak realnie grają. „Bez grupy" zbiera te, których
  // losowanie jeszcze nie dotknęło albo których turniej nie ma grup wcale.
  // Moja drużyna pierwsza w swojej grupie, a jej grupa pierwsza (2026-11-28).
  const mojaPierwsza = (lista: TurniejDruzyna[]) => najpierwMoje(lista, (d) => d.id === mojaDruzyna?.id);
  const sekcjeDruzyn = najpierwMoje(
    grupy.length > 0
      ? [
          ...grupyZwykle.map((g) => ({ tytul: nazwaGrupyPelna(g.nazwa), lista: mojaPierwsza(druzyny.filter((d) => d.grupaId === g.id)) })),
          { tytul: 'Bez grupy', lista: mojaPierwsza(druzyny.filter((d) => !d.grupaId)) },
        ].filter((sekcja) => sekcja.lista.length > 0)
      : [{ tytul: 'Wszystkie drużyny', lista: mojaPierwsza(druzyny) }],
    (sekcja) => sekcja.lista.some((d) => d.id === mojaDruzyna?.id),
  );

  // Turniej bez wyników (201): bez zakładki tabeli, podium i statystyk graczy.
  const bezWynikow = turniej.bezWynikow;
  const tabelaMaTresc = !bezWynikow && (tabeleGrup.length > 0 || meczeDrabinki.length > 0);
  const stan = stanTurnieju(turniej, mecze);
  const liczbaWTurnieju = liczDruzynyWTurnieju(druzyny);
  const czekajace = liczCzekajaceZgloszenia(druzyny);
  const zapisy = stanZapisowTurnieju(turniej, liczbaWTurnieju);
  const meczeNaZywo = mecze.filter((m) => m.status === 'trwa');
  // Tabela LIGI (nie grupy) jako podstawa podium — patrz `turniejPodium.ts`.
  // Przy grupie finałowej podium daje JEJ tabela (Luboń, 2026-11-18).
  const tabelaLigi = turniej.format === 'liga' && tabeleGrup.length === 1
    ? tabeleGrup[0].wiersze
    : turniej.format === 'grupy_finalowa'
      ? tabelaPodiumGrupFinalowych(tabeleGrup)
      : undefined;
  const podium = stan.label === 'Zakończony' && !bezWynikow
    ? podiumTurnieju(mecze, druzynyPoId, tabelaLigi)
    : [];

  // Najbliższy mecz MOJEJ drużyny — do paska „co dotyczy mnie".
  const mojNastepnyMecz = mojaDruzyna
    ? meczePrzyszle.find((m) => m.druzynaAId === mojaDruzyna.id || m.druzynaBId === mojaDruzyna.id)
    : undefined;

  const legendaAwansu = opisAwansu(
    tabeleGrup.filter((t) => t.grupa && !t.grupa.finalowa).map((t) => t.wiersze.length),
    turniej.awansujeZGrupy,
    turniej.format === 'grupy_finalowa' ? 'grupa_finalowa' : 'puchar',
  );

  // Without `?tab=` the page ALWAYS opens on Info (owner's decision
  // 2026-12-04, replacing the status-based `domyslnaZakladka()`): whoever
  // enters first sees what the tournament is, then picks Mecze/Tabela.
  const zakladka: Zakladka = zakladkaZAdresu ?? 'info';
  // The tab opens even before the schedule exists (owner, 2026-12-23): it used
  // to jump back to Mecze, which read as a dead button.
  const aktywna: Zakladka = !bezWynikow || zakladka !== 'tabela' ? zakladka : 'mecze';

  // Domyślny widok meczów zależy od tego, co jest do zobaczenia: przed
  // turniejem najbliższe, po ostatnim gwizdku rozegrane. Ręczny wybór
  // i adres biją domyślny.
  const domyslnyWidok: WidokMeczow = meczePrzyszle.length > 0 ? 'najblizsze' : 'rozegrane';
  const widokMeczow: WidokMeczow = widokReczny ?? widokZAdresu ?? domyslnyWidok;

  // NASZE PRZED WSZYSTKIMI. Uczestnik nie szuka terminarza turnieju, tylko
  // terminarza swojej drużyny — trzech pozycji z czterdziestu dwóch. Filtr
  // jest prostopadły do przełącznika „najbliższe/rozegrane": tamten dzieli
  // mecze po czasie, ten po drużynie.
  const czyNasz = (m: TurniejMecz) =>
    !!mojaDruzyna && (m.druzynaAId === mojaDruzyna.id || m.druzynaBId === mojaDruzyna.id);
  const naszychMeczow = mecze.filter(czyNasz).length;
  const tylkoNasze = mojaDruzyna ? (tylkoNaszeReczne ?? true) : false;

  // Round view only for a league over several days (a season). A one-day
  // round robin gets "Terminarz / Rozegrane" like any tournament (2026-12-16).
  const terminarzPoKolejkach = liga && !tylkoNasze && meczeNaLiscie.some((m) => (m.kolejka ?? 0) > 0)
    && ligaWieleDni(meczeNaLiscie);
  const listaPoCzasie = widokMeczow === 'najblizsze' ? meczePrzyszle : meczeRozegrane;
  const listaMeczow = tylkoNasze ? listaPoCzasie.filter(czyNasz) : listaPoCzasie;
  // Przerwa, która skończyła się przed ostatnim rozegranym meczem, nie należy
  // już do „najbliższych”.
  const ostatniRozegrany = meczeRozegrane.reduce<string | undefined>(
    (max, m) => (m.zaplanowanyAt && (!max || m.zaplanowanyAt > max) ? m.zaplanowanyAt : max), undefined);
  const przerwyPrzedNami = ostatniRozegrany ? przerwy.filter((p) => p.doAt > ostatniRozegrany) : przerwy;

  const zawodnicyDoStatystyk = druzyny.flatMap((d) => d.zawodnicy ?? []);
  // KAŻDY MECZ JEDNYM WIERSZEM (2026-11-21): przyszły i rozegrany tak samo,
  // szczegóły na stronie meczu. Boisko tylko przy kilku boiskach.
  const kafelekMeczu = (m: TurniejMecz) => (
    <WierszMeczu
      key={m.id}
      mecz={m}
      href={`/${sekcjaUrl}/${id}/mecz/${m.id}`}
      druzynyPoId={druzynyPoId}
      meczePoId={meczePoId}
      arenyPoId={arenyPoId}
      grupyPoId={grupyPoId}
      pokazBoisko={areny.length > 1}
      mojaDruzynaId={mojaDruzyna?.id}
      bezWyniku={bezWynikow}
    />
  );
  // Ile meczów naraz (ta sama godzina) gra się najwięcej: tyle kolumn ma
  // terminarz od `lg`, najwyżej trzy. Jedno boisko = jedna, wąska kolumna.
  const kolumnyMeczow = Math.min(3, Math.max(1, ...Array.from(
    mecze.reduce((m, x) => (x.zaplanowanyAt ? m.set(x.zaplanowanyAt, (m.get(x.zaplanowanyAt) ?? 0) + 1) : m), new Map<string, number>()).values(),
  ))) as 1 | 2 | 3;
  const mvpPoMeczach = mecze
    .filter((m) => m.status === 'zakonczony' || m.status === 'walkower')
    .map((m) => ({ mvpZawodnikId: m.mvpZawodnikId }));
  const klasyfikacje = obliczKlasyfikacje(zdarzenia, mvpPoMeczach, zawodnicyDoStatystyk, druzynyPoId);
  const strzelcy = posortujKlasyfikacje(klasyfikacje, 'gole');
  // Z samych zdarzeń, nie z klasyfikacji: niezalogowany nie widzi składów,
  // więc klasyfikacja jest u niego pusta, a strzelcy mimo to są wpisani.
  const maWpisanychStrzelcow = zdarzenia.some((z) => !!z.zawodnikId && (z.typ === 'gol' || z.typ === 'punkty'));
  const zdobycz = etykietaZdobyczy(turniej?.sport ?? '');
  const mvpList = posortujKlasyfikacje(klasyfikacje, 'mvp');
  const dojazd = linkDojazdu({ lat: turniej.lat, lng: turniej.lng, adres: turniej.miejsceAdres });

  // Król strzelców i MVP do podium — liczone z tych samych klasyfikacji, które
  // stoją niżej na zakładce Mecze, więc nie mogą się z nimi rozjechać.
  // Remis na czele rozstrzyga organizator (213); bez wskazania: ex aequo.
  const krol = wyznaczKrolaStrzelcow(strzelcy, turniej.krolStrzelcowZawodnikId, turniej.krolStrzelcowUzasadnienie);
  const krolStrzelcow: KrolStrzelcowPodium | undefined = krol && {
    krolowie: (krol.krol ? [krol.krol] : krol.kandydaci).map((w) => ({ imie: w.imie, druzyna: w.druzynaNazwa })),
    gole: krol.gole,
    uzasadnienie: krol.uzasadnienie,
  };
  const zapiszKrolaStrzelcow = async (zawodnikId: string | null, uzasadnienie: string | null) => {
    try {
      await ustawWyroznieniaTurnieju(turniej.id, { krolStrzelcowZawodnikId: zawodnikId, krolStrzelcowUzasadnienie: uzasadnienie });
      setTurniej((t) => (t ? { ...t, krolStrzelcowZawodnikId: zawodnikId ?? undefined, krolStrzelcowUzasadnienie: uzasadnienie?.trim().slice(0, 200) || undefined } : t));
      toast(zawodnikId ? 'Król strzelców zapisany' : 'Król strzelców: ex aequo');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać króla strzelców', 'error');
    }
  };
  // WYRÓŻNIENIA ORGANIZATORA (197, prośba z 2026-11-30): najlepszy gracz
  // i najlepszy bramkarz całego turnieju, wskazani ręcznie po finale. Imię
  // i drużynę bierzemy ze składów, więc widzi je zalogowany (tak samo jak
  // króla strzelców: niezalogowany nie czyta składów, RLS z 145).
  const zawodnikPoId = new Map(zawodnicyDoStatystyk.map((z) => [z.id, z]));
  const wyroznienie = (zawodnikId?: string): Wyroznienie | undefined => {
    const z = zawodnikId ? zawodnikPoId.get(zawodnikId) : undefined;
    return z ? { imie: z.imie, druzyna: druzynyPoId.get(z.druzynaId) } : undefined;
  };
  const najlepszyGracz = wyroznienie(turniej.mvpZawodnikId);
  // Siatkówka i koszykówka nie mają bramkarza: wyróżnienia nie ma w wyborze ani na podium.
  const bramkarzWSporcie = maBramkarza(turniej.sport);
  const najlepszyBramkarz = bramkarzWSporcie ? wyroznienie(turniej.bramkarzZawodnikId) : undefined;
  const zapiszWyroznienie = async (pole: 'mvpZawodnikId' | 'bramkarzZawodnikId', zawodnikId: string) => {
    const wartosc = zawodnikId || null;
    try {
      await ustawWyroznieniaTurnieju(turniej.id, { [pole]: wartosc });
      setTurniej((t) => (t ? { ...t, [pole]: wartosc ?? undefined } : t));
      toast(wartosc ? 'Wyróżnienie zapisane' : 'Wyróżnienie zdjęte');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać wyróżnienia', 'error');
    }
  };
  const turniejowyMvp = mvpList.length > 0 && mvpList[0].mvp > 0
    ? { imie: mvpList[0].imie }
    : undefined;

  const udostepnijWyniki = async () => {
    const tekst = tekstPodium(turniej.nazwa, podium, linkDoTurnieju(adresTurnieju ?? id, undefined, turniej.format), krolStrzelcow, { najlepszyGracz, najlepszyBramkarz });
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `Wyniki: ${turniej.nazwa}`, text: tekst });
        return;
      } catch {
        return; // anulowanie arkusza nie jest błędem
      }
    }
    try {
      await navigator.clipboard.writeText(tekst);
      toast('Wyniki skopiowane');
    } catch {
      toast('Nie udało się skopiować', 'error');
    }
  };

  const udostepnij = async () => {
    const wynik = await udostepnijTurniej(turniej, linkDoTurnieju(adresTurnieju ?? id, undefined, turniej.format));
    if (wynik === 'copied') toast('Link skopiowany');
    else if (wynik === 'failed') toast('Nie udało się udostępnić', 'error');
  };

  const dodajOgloszenieAkcja = async (tresc: string) => {
    if (!user) return;
    try {
      await dodajOgloszenie(id, user.id, tresc);
      setOgloszenia(await getOgloszenia(id));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się opublikować ogłoszenia', 'error');
    }
  };

  const usunOgloszenieAkcja = async (ogloszenieId: string) => {
    try {
      await usunOgloszenie(ogloszenieId);
      setOgloszenia((poprzednie) => poprzednie.filter((o) => o.id !== ogloszenieId));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się usunąć ogłoszenia', 'error');
    }
  };

  const zamienWEkipeAkcja = async (d: TurniejDruzyna) => {
    const wynik = await potwierdz({
      tytul: `Zamienić ${d.nazwa} w ekipę?`,
      konsekwencje: [
        'Cały skład z kontem w Bojo dołączy jako członkowie nowej ekipy',
        'Będziesz mógł umawiać z nimi mecze poza turniejami',
      ],
      potwierdzLabel: 'Zamień w ekipę',
    });
    if (wynik !== 'tak') return;
    try {
      const grupaId = await zamienDruzyneWEkipe(d.id);
      toast('Ekipa utworzona');
      router.push(`/grupy/${grupaId}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się utworzyć ekipy', 'error');
    }
  };

  // DWIE KOLUMNY OD `lg` na zakładce Mecze (2026-11-21): terminarz po lewej,
  // tabele grup przyklejone po prawej. Na komputerze kibic i organizator
  // widzą skutek wyniku w tabeli bez przełączania zakładek. Na telefonie bez
  // zmian: jedna kolumna i osobna zakładka Tabele (z drabinką, która zostaje
  // tam też na komputerze). Pozostałe zakładki trzymają wąską kolumnę, bo
  // tekst i formularze na 1100 px czyta się gorzej.
  // Ramka i <main> mają TĘ SAMĄ szerokość na każdej zakładce (2026-11-25):
  // wcześniej Mecze rozszerzały całą stronę, a reszta była wąska, więc
  // nagłówek i zakładki skakały. Wąskie zakładki trzymają treść w kolumnie
  // na środku tej samej ramki.
  // Tabela obok listy meczów wypadła 2026-11-27 (test przed turniejem:
  // „dublowanie zmniejsza czytelność”, tabela jest w zakładce Tabela).
  const dwieKolumny = false;
  const szerokosc = SZEROKOSC_TURNIEJU;
  // SZEROKO NA KOMPUTERZE (2026-12-21): Info, Mecze, Tabela i Drużyny używają
  // całej ramki (do 1104 px) zamiast kolumny 672 px na środku. Każda zakładka
  // dzieli szerokość po swojemu: Info na treść i boczny pasek, Mecze na
  // mecze o tej samej godzinie obok siebie, Tabela na grupy obok siebie,
  // Drużyny na grupy w kolumnach. Wąsko zostaje tylko „O Bojo” (sam tekst).
  const kolumna = aktywna === 'wiecej' ? 'lg:mx-auto lg:max-w-2xl' : '';
  // Info od `lg` (2026-12-23, uwaga właściciela): dwie równe kolumny. Po lewej
  // bilet, „Jak gramy” i galeria, po prawej zapisy i opis turnieju. Wcześniej
  // prawa kolumna bywała pusta poza dwoma kaflami, które powtarzały zakładki.
  // Na telefonie kolumny znikają (`contents`), a kolejność ustawia `order`:
  // bilet, zapisy, „Jak gramy”, opis, galeria.
  const infoSzeroko = aktywna === 'info';
  const ukladInfo = infoSzeroko
    ? 'flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6'
    : 'flex flex-col gap-4 empty:hidden';
  const kolumnaInfo = infoSzeroko ? 'contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4' : 'contents';
  const maOpis = !!(turniej.opis || turniej.regulamin);

  const jakGramy = (
          <div className="order-3 space-y-3 rounded-[20px] border border-slate-700 bg-slate-800 p-4 lg:order-none">
            <h2 className="font-display text-[17px] font-bold text-white">Jak gramy</h2>
            <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0">
                <div className="font-medium text-ink">{bezWynikow ? 'Bez wyników' : FORMAT_LABEL[turniej.format]}</div>
                <div className="text-xs text-slate-500 dark:text-slate-300">
                  {bezWynikow
                    ? 'Gramy dla zabawy: organizator nie pokazuje wyników ani tabeli. Sprawdź w terminarzu, kiedy i na którym boisku gra Twoja drużyna.'
                    : opisFormatu(turniej, liczbaWTurnieju)}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0">
                <div className="font-medium text-ink">Skład do {turniej.maxZawodnikow} osób{turniej.status !== 'zapisy' && <> · {withCount(liczbaWTurnieju, 'drużyna', 'drużyny', 'drużyn')}</>}</div>
                <div className="text-xs text-slate-500 dark:text-slate-300">
                  {/* Siatkówka (200): zasady setów mówią więcej niż minuty. */}
                  {jestSportemSetowym(turniej.sport)
                    ? <>Mecz: {opisZasadSetow(turniej)}</>
                    : <>{opisCzasuMeczu(turniej).replace(/^m/, 'M')}</>}
                  {turniej.przerwaMin > 0 && `, przerwa ${turniej.przerwaMin} min`}
                  {/* Punkty tylko, gdy odbiegają od 3/1, a o karnych wcale: to,
                      co oczywiste, zasłaniało to, co ważne (uwaga właściciela
                      2026-11-20). */}
                  {!bezWynikow && (turniej.punktyZaWygrana !== 3 || turniej.punktyZaRemis !== 1)
                    && <>{' · '}zwycięstwo {turniej.punktyZaWygrana} pkt, remis {turniej.punktyZaRemis}</>}
                  {turniej.format !== 'liga' && turniej.meczO3Miejsce && ' · gramy mecz o 3. miejsce'}
                  {turniej.format === 'grupy_puchar' && turniej.meczeOMiejsca
                    && (turniej.miejscaDoGry ? ` · po grupach mecze o miejsca: ${turniej.miejscaDoGry.join(', ')}` : ' · po grupach mecze o dalsze miejsca')}
                </div>
              </div>
            </div>

            {/* „50 zł" bez tej jednej informacji jest pytaniem, nie odpowiedzią. */}
            {turniej.status !== 'zapisy' && (
            <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span>
                {etykietaWpisowego(turniej)}
              </span>
            </div>
            )}

            {/* Przerwy z nazwą (176) także na Info: uczestnik z linku czyta
                tu „konkurs 12:40–13:00, grupa C do 12:25”, zanim otworzy
                terminarz (audyt 2026-11-18). */}
            {przerwy.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-slate-500">Przerwy w programie</h2>
                {przerwy.map((p) => (
                  <WierszPrzerwy
                    key={p.id}
                    od={chwilaWPolsce(p.odAt).godzina.slice(0, 5)}
                    do={chwilaWPolsce(p.doAt).godzina.slice(0, 5)}
                    nazwa={p.nazwa}
                    opis={p.opis}
                  />
                ))}
              </div>
            )}
            {/* The organiser line moved to the top of the Info tab (2A, 2026-12-06). */}

          </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      {/* STAŁA RAMKA (2026-11-25): ten sam nagłówek i zakładki na stronie
          turnieju, w panelu, na meczu i na drużynie. Dawny przycisk „Panel”
          to dziś zakładki „Prowadź” i „Edytuj” w tym samym rzędzie. */}
      <RamkaTurnieju naglowek turniej={turniej} adres={adresTurnieju ?? id} aktywna={aktywna} liczbaDruzyn={liczbaWTurnieju} />

      {/* Bottom room for the round "Nowy" button only when the bottom bar is
          shown (`.miejsce-na-przycisk-nowy` in globals.css). */}
      <main className={`miejsce-na-przycisk-nowy mx-auto w-full ${szerokosc} flex-1 space-y-4 px-4 pt-5`}>
        <div className={`flex flex-col gap-4 ${kolumna}`}>
        <div className="space-y-4 empty:hidden">
        {turniej.status === 'szkic' && uprawnienia.mozeEdytowac && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-sm text-amber-800 dark:text-amber-300">
            {slowo.ten} jest szkicem: nie ma {liga ? 'jej' : 'go'} na liście, ale każdy, kto ma link, {liga ? 'ją' : 'go'} zobaczy.
          </div>
        )}
        {/* PROŚBY GRACZY (186): kapitan i organizator widzą je na górze
            każdej zakładki; tu prowadzi powiadomienie. */}
        {user && (
          <ProsbyDoRozpatrzenia
            turniejId={id}
            userId={user.id}
            onZmiana={() => { getDruzynyZeSkladem(id).then(setDruzyny).catch(() => undefined); }}
          />
        )}
        {/* WYNIKI OD KAPITANÓW (219): tylko dla tych, którzy mogą je wpisać. */}
        {user && turniej.wynikiOdKapitanow && (uprawnienia.mozeProwadzic || uprawnienia.mozeEdytowac) && (
          <WynikiDoZatwierdzenia
            turniejId={turniej.id}
            mecze={mecze}
            druzynyPoId={druzynyPoId}
            hrefMeczu={(meczId) => `/${sekcjaUrl}/${id}/mecz/${meczId}`}
            onZmiana={() => { getMecze(turniej.id).then(setMecze).catch(() => undefined); }}
          />
        )}
        {/* ASYSTENT ORGANIZATORA (2026-12-23) na górze „Info”: tu organizator
            trafia z linku i z listy turniejów. Czeka na składy (etap 2), bo bez
            nich krok „Składy” na chwilę kłamałby, że drużyny są puste. */}
        {aktywna === 'info' && uprawnienia.mozeEdytowac && !terminMinal(turniej) && !czyTurniejProbny(turniej)
          && (turniej.status === 'zapisy' || turniej.status === 'zamkniete_zapisy')
          && druzyny.every((d) => d.zawodnicy !== undefined) && (
          <AsystentOrganizatora
            turniej={turniej} adres={adresTurnieju ?? id} druzyny={druzyny} liczbaMeczow={mecze.length}
            onZmiana={async () => { setTurniej(await getTurniej(id)); }}
          />
        )}
        {czyTurniejProbny(turniej) && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3.5 text-sm text-slate-700 dark:text-slate-300">
            To jest próba turnieju: kopia do przećwiczenia dnia turnieju, zrobiona przyciskiem „Przetestuj” w panelu. Wyniki wpisane tutaj nie trafiają do prawdziwego turnieju. Usuniesz ją w panelu: „Zakończ próbę”.
          </div>
        )}
        </div>

        <div className={ukladInfo}>
        <div className={kolumnaInfo}>
        <div className="order-1 space-y-4 empty:hidden lg:order-none">
        {/* OKŁADKA na stronie turnieju, nie tylko jako miniatura na liście
            (decyzja właściciela z 2026-11-08). Organizator wgrywał ją
            w Ustawieniach i nie widział jej nigdzie poza `/turnieje`. */}
        {/* Tylko na Info: na pozostałych zakładkach zdjęcie spychało terminarz
            i tabelę poniżej pierwszego ekranu (audyt 7, Z-6). */}
        {turniej.okladkaUrl && aktywna === 'info' && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={turniej.okladkaUrl}
            alt=""
            className="h-36 w-full rounded-2xl object-cover sm:h-48"
          />
        )}

        {/* Pasek tożsamości — widoczny na KAŻDEJ zakładce, w jednej linii.
            Pełny opis (termin, miejsce, format, zasady, wpisowe, organizator,
            opis, regulamin) mieszka dziś w zakładce „Info" (niżej) — tu
            zostaje tylko to, co trzeba widzieć niezależnie od tego, na co
            patrzysz: czy turniej trwa, kiedy i ile drużyn. Wcześniej (od
            2026-09-17) cała karta stała tutaj i zasłaniała górę KAŻDEJ
            zakładki, tabelę i drabinkę szczególnie. */}
        {/* Od 2026-11-20 tylko na Info (uwaga właściciela): na „Mecze”,
            „Tabele” i „Drużyny” kafelek powtarzał „Zapisy zamknięte” nad
            każdą listą, a tam nikt już o zapisy nie pyta. */}
        {/* DIRECTION A, "bilet" (owner's pick, 2026-12-05): status and sport
            on top, the date once and big, the place with "Nawiguj" under it.
            The team count moved next to the progress bar (zapisy card below);
            date and place left the details card, so nothing says it twice. */}
        {aktywna === 'info' && (
        <div className="rounded-[20px] border border-slate-700 bg-slate-800 p-4">
          <div className="flex items-center gap-2">
            {/* `liczbaWTurnieju` (not `druzyny.length`) is used by the zapisy
                card: pending entries do not count, see #411. */}
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${stan.ton}`}>{stan.label}</span>
            <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-400">
              {sportEmoji(turniej.sport)} {sportLabel(turniej.sport)}
            </span>
            <UdostepnijTurniej
              turniej={turniej}
              adres={adresTurnieju ?? id}
              userId={user?.id}
              zarzadzaDruzynami={uprawnienia.mozeZarzadzacDruzynami}
              onWyslijLink={() => void udostepnij()}
            />
          </div>
          <p className="mt-2 font-display text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-white">
            {wielkaLitera(etykietaTerminuTurnieju(turniej))}
          </p>
          {/* Na kilka dni (liga) nagłówek to zakres dat; godzina pierwszego
              meczu nic tu nie mówi, terminy są przy meczach (2026-12-10). */}
          {turniej.godzinaStartu && !(turniej.dataKonca && turniej.dataKonca > turniej.dataStartu) && (
            <p className="font-display text-xl font-bold text-accent-500">{turniej.godzinaStartu.slice(0, 5)}</p>
          )}
          <div className="mt-3 flex items-start gap-2.5 border-t border-slate-700 pt-3 text-sm">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            {(turniej.miejsceNazwa || turniej.miasto || turniej.miejsceAdres) ? (
              <div className="min-w-0 flex-1">
                {miejsceTurnieju(turniej) && <div className="font-semibold text-white">{miejsceTurnieju(turniej)}</div>}
                {turniej.miejsceAdres && <div className="text-xs text-slate-400">{turniej.miejsceAdres}</div>}
                {dojazd && (
                  <a href={dojazd} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-primary-600">
                    <Navigation className="h-4 w-4" /> Nawiguj
                  </a>
                )}
              </div>
            ) : (
              // No place yet is still said out loud: silence here reads like a
              // test tournament, not "the organiser is still booking".
              <div className="min-w-0 flex-1 text-slate-400">
                Miejsce jeszcze nieustalone. Organizator dopisze je przed startem.
              </div>
            )}
          </div>
        </div>
        )}
        </div>
        {aktywna === 'info' && maOpis && jakGramy}
        <div className="order-5 space-y-4 empty:hidden lg:order-none">
        {/* Galeria i sponsorzy pod kartą szczegółów — zakładka Info ma być
            stroną turnieju do przewijania w dół, nie tylko listą faktów.
            Plan → docs/turniej-galeria-sponsorzy-plan.md §7. */}
        {aktywna === 'info' && (
          <>
            <Galeria
              zdjecia={zdjecia}
              // Zarządzanie zdjęciami tylko w Edytuj → Ustawienia (2026-11-27):
              // na Info zostaje sama galeria, taka jak widzą ją kibice.
              mozeZarzadzac={false}
              linkDoPanelu={`/${sekcjaUrl}/${id}/panel?tab=wyglad`}
            />
            <Sponsorzy sponsorzy={sponsorzy} turniejId={turniej.id} />
          </>
        )}

        {/* Organizer at the BOTTOM, small (owner, 2026-12-10): at the top it
            took the first screen, and the "N turniejów w Bojo" count was 0
            for almost everyone, so it is gone. */}
        {aktywna === 'info' && organizator && !czyUkrycOrganizatora(organizator) && (
          <Link
            prefetch={false}
            href={`/gracz/${turniej.organizatorId}`}
            className="flex items-center gap-2.5 rounded-xl px-1 py-2 text-sm text-slate-400"
            data-organizator-turnieju
          >
            {organizatorAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={organizatorAvatar} alt="" onError={() => setOrganizatorAvatar(null)} className="h-7 w-7 shrink-0 rounded-full object-cover" />
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-[11px] font-bold text-white" aria-hidden>
                {organizator.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate">
              Organizuje <span className="font-semibold text-slate-200">{organizator}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          </Link>
        )}
        </div>
        </div>

        <div className={kolumnaInfo}>
        {/* Same kafle dla gościa są na komputerze ukryte: bez tego puste
            opakowanie spychałoby opis o odstęp w dół. */}
        <div className="order-2 space-y-4 empty:hidden lg:order-none lg:[&:not(:has(>*:not([data-wejscia-gosc])))]:hidden">
        {/* Jedna z kategorii większej imprezy (223): kto trafił tu z linku do
            innego rocznika, ma stąd drogę do swojego. */}
        {aktywna === 'info' && turniej.cyklId && <LinkDoCyklu cyklId={turniej.cyklId} />}

        {/* PODIUM — koniec turnieju. Dotąd turniej nie miał końca, tylko
            wygasanie: status zmieniał się na `zakonczony` i strona pokazywała
            tabelę. A to jest moment o największym zasięgu w całym module:
            wszyscy uczestnicy patrzą w telefon w tej samej minucie. */}
        {podium.length > 0 && (
          <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 text-center shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Zakończony</p>
            <div className="mt-3 space-y-1.5">
              {podium.map((m) => (
                <p
                  key={m.druzynaId}
                  className={m.miejsce === 1
                    ? 'font-display text-xl font-bold text-ink'
                    : 'text-sm font-medium text-slate-600 dark:text-slate-300'}
                >
                  {medal(m.miejsce)} {m.nazwa}
                  {m.exAequo && <span className="ml-1.5 text-xs font-normal text-slate-500">ex aequo</span>}
                </p>
              ))}
            </div>

            {(krolStrzelcow || turniejowyMvp || najlepszyGracz || najlepszyBramkarz) && (
              <div className="mt-4 space-y-0.5 border-t border-slate-100 dark:border-slate-700 pt-3 text-sm text-slate-600 dark:text-slate-300">
                {krolStrzelcow && (
                  <p>
                    👟 {krolStrzelcow.krolowie.length > 1 ? 'Królowie strzelców (ex aequo)' : 'Król strzelców'}:{' '}
                    <span className="font-medium text-ink">{krolStrzelcow.krolowie.map(imieZDruzyna).join(', ')}</span> · {krolStrzelcow.gole}
                    {krolStrzelcow.uzasadnienie && (
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{krolStrzelcow.uzasadnienie}</span>
                    )}
                  </p>
                )}
                {/* Wskazany przez organizatora wygrywa z policzonym z MVP meczów. */}
                {najlepszyGracz
                  ? <p>⭐ Najlepszy gracz: <span className="font-medium text-ink">{imieZDruzyna(najlepszyGracz)}</span></p>
                  : turniejowyMvp && <p>⭐ MVP: <span className="font-medium text-ink">{turniejowyMvp.imie}</span></p>}
                {najlepszyBramkarz && <p>🧤 Najlepszy bramkarz: <span className="font-medium text-ink">{imieZDruzyna(najlepszyBramkarz)}</span></p>}
              </div>
            )}

            {uprawnienia.mozeEdytowac && zawodnicyDoStatystyk.length > 0 && (
              <details className="mt-3 rounded-xl border border-slate-100 dark:border-slate-700 p-3 text-left text-sm">
                <summary className="cursor-pointer font-medium text-primary-700 dark:text-primary-300">
                  {krol && krol.kandydaci.length > 1 && !krol.krol ? 'Rozstrzygnij remis króla strzelców'
                    : najlepszyGracz || najlepszyBramkarz ? 'Zmień wyróżnienia' : bramkarzWSporcie ? 'Wskaż najlepszego gracza i bramkarza' : 'Wskaż najlepszego gracza'}
                </summary>
                <div className="mt-3 space-y-3">
                  {krol && krol.kandydaci.length > 1 && (
                    <RozstrzygnijKrolaStrzelcow
                      kandydaci={krol.kandydaci}
                      gole={krol.gole}
                      wskazanyId={turniej.krolStrzelcowZawodnikId}
                      uzasadnienie={turniej.krolStrzelcowUzasadnienie}
                      onZapisz={zapiszKrolaStrzelcow}
                    />
                  )}
                  {([
                    ['mvpZawodnikId', '⭐ Najlepszy gracz turnieju', turniej.mvpZawodnikId],
                    ['bramkarzZawodnikId', '🧤 Najlepszy bramkarz turnieju', turniej.bramkarzZawodnikId],
                  ] as const).filter(([pole]) => bramkarzWSporcie || pole !== 'bramkarzZawodnikId').map(([pole, etykieta, wartosc]) => (
                    <label key={pole} className="block">
                      <span className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">{etykieta}</span>
                      <select
                        value={wartosc ?? ''}
                        onChange={(e) => void zapiszWyroznienie(pole, e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-ink dark:border-slate-600 dark:bg-slate-700"
                      >
                        <option value="">Nikt</option>
                        {druzyny.filter((d) => (d.zawodnicy ?? []).length > 0).map((d) => (
                          <optgroup key={d.id} label={d.nazwa}>
                            {(d.zawodnicy ?? []).map((z) => <option key={z.id} value={z.id}>{z.imie}</option>)}
                          </optgroup>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </details>
            )}

            <Button variant="accent" onClick={udostepnijWyniki} className="mt-4 w-full inline-flex items-center justify-center gap-2">
              <Share2 className="h-4 w-4" /> Udostępnij wyniki
            </Button>

            {/* Dwa wyjścia, każde dla innej osoby: kapitan zabiera skład dalej,
                a ktoś, kto właśnie zobaczył, jak to wygląda, może zrobić swój
                turniej. Do 2026-09-20 „Zamień w ekipę" siedziało trzy
                kliknięcia głębiej, w rozwiniętej karcie drużyny. */}
            {mojaDruzyna && mojaDruzyna.kapitanId === user?.id && (
              <Link prefetch={false}
                href={`/${sekcjaUrl}/${id}/druzyna/${mojaDruzyna.id}`}
                className="mt-3 block rounded-xl border border-primary-100 dark:border-primary-900 bg-primary-50/60 dark:bg-primary-950/30 p-3 text-left"
              >
                <span className="text-sm font-semibold text-ink">🔁 Zamień drużynę w ekipę</span>
                <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-300">
                  Graliście razem, grajcie dalej. Zostanie Wam ekipa z całym składem.
                </span>
              </Link>
            )}
            {/* 4B (2026-12-06): a calm way to your own game under the results,
                for everyone who is not running this tournament. Two equal
                choices, because most people leaving a tournament want a
                weekly match, not a tournament of their own. */}
            {!uprawnienia.mozeEdytowac && (
              <div className="mt-4 rounded-[16px] border border-slate-700 p-4 text-left" data-zrob-wlasny>
                <p className="font-display text-lg font-bold text-white">Podobało się? Zagraj znowu.</p>
                <p className="mt-1 text-sm text-slate-400">Zapisy, skład i przypomnienia zrobią się same, Ty wysyłasz jeden link.</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Link prefetch={false}
                    href={user ? '/wydarzenia/nowe' : '/logowanie?next=%2Fwydarzenia%2Fnowe'}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-600 px-3 text-sm font-semibold text-white hover:bg-slate-700"
                  >
                    Zwykły mecz
                  </Link>
                  <Link prefetch={false}
                    href={user ? '/turnieje/nowe' : '/logowanie?next=%2Fturnieje%2Fnowe'}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-600 px-3 text-sm font-semibold text-white hover:bg-slate-700"
                  >
                    Własny turniej
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TABLICA NA ŻYWO — w dniu turnieju to jest ekran, na który patrzy
            sto osób naraz: uczestnicy między meczami, kibice na ławce, rodzice
            przy juniorach. Wcześniej wynik trwającego meczu trzeba było
            znaleźć na liście czterdziestu dwóch. */}
        {meczeNaZywo.length > 0 && (
          <div className="rounded-2xl border border-primary-100 dark:border-primary-900 bg-primary-50/60 dark:bg-primary-950/30 p-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary-700 dark:text-primary-300">
              <span className="inline-block h-2 w-2 rounded-full bg-primary-600" /> Na żywo
            </p>
            <div className="space-y-2">
              {meczeNaZywo.map((m) => (
                <button
                  key={m.id}
                  onClick={() => router.push(`/${sekcjaUrl}/${id}/mecz/${m.id}`)}
                  className="flex w-full items-center gap-3 rounded-xl bg-white dark:bg-slate-800 px-3 py-2.5 text-left"
                >
                  <div className="min-w-0 flex-1">
                    {m.arenaId && arenyPoId.get(m.arenaId) && (
                      <p className="truncate text-xs text-slate-400">{arenyPoId.get(m.arenaId)}</p>
                    )}
                    <p className="truncate text-sm font-medium text-ink">
                      {druzynyPoId.get(m.druzynaAId ?? '') ?? 'TBD'} – {druzynyPoId.get(m.druzynaBId ?? '') ?? 'TBD'}
                    </p>
                  </div>
                  {!bezWynikow && (
                    <span className="shrink-0 font-mono text-lg font-bold text-ink">
                      {m.wynikA}:{m.wynikB}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PLAKAT ZAPISÓW — to, po co człowiek z Facebooka klika w link.
            „6/8 drużyn" (pasek wyżej) jest informacją; „Zostały 2 miejsca ·
            zapisy do czwartku" jest powodem, żeby zgłosić drużynę DZIŚ. Ta
            sama różnica, którą moduł meczowy rozstrzygnął dawno licznikiem
            miejsc i oknem zapisu. Pokazuje się wyłącznie w zapisach — po ich
            zamknięciu nie niesie już nic. */}
        {/* PAST START DATE with registration still open (owner review
            2026-12-05): instead of the sign-up poster, say what happened and,
            to the organizer, what to do about it. */}
        {terminMinal(turniej) && (
          <div className="space-y-2 rounded-[20px] border border-slate-700 bg-slate-800 p-4">
            <p className="font-semibold text-white">Termin {slowo.dopelniacz} minął</p>
            {uprawnienia.mozeEdytowac ? (
              <>
                <p className="text-sm text-slate-200">
                  Zapisy są wciąż otwarte, ale dzień startu jest już za nami. Przesuń termin albo odwołaj {slowo.biernik}, żeby nie {liga ? 'wisiała' : 'wisiał'} na liście.
                </p>
                <Link prefetch={false} href={`/${sekcjaUrl}/${id}/panel?tab=ustawienia&sekcja=termin`} className="inline-flex min-h-[44px] items-center rounded-xl bg-accent-500 px-4 text-sm font-bold text-[#1a1205]">
                  Przesuń termin
                </Link>
              </>
            ) : (
              <p className="text-sm text-slate-200">{slowo.ten} nie przyjmuje już zgłoszeń drużyn.</p>
            )}
          </div>
        )}

        {turniej.status === 'zapisy' && !terminMinal(turniej) && (
          <div className="space-y-2.5 rounded-[20px] border border-slate-700 bg-slate-800 p-4">
            {/* Count sits by the bar it describes (owner, 2026-12-05). */}
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold text-white">{zapisy.miejscaLabel}</span>
              <span className="shrink-0 font-display text-lg font-extrabold tabular-nums text-white">
                {liczbaWTurnieju}<span className="font-semibold text-slate-400">/{turniej.maxDruzyn} drużyn</span>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-700">
              <div className="h-full rounded-full bg-primary-600 transition-all" style={{ width: `${zapisy.procent}%` }} />
            </div>
            <p className="text-sm text-slate-400">
              {kwotaWpisowego(turniej)
                ? `${kwotaWpisowego(turniej)} od drużyny · `
                : `${etykietaWpisowego(turniej)} · `}
              skład do {turniej.maxZawodnikow} osób
              {zapisy.terminLabel && <> · ⏳ {zapisy.terminLabel}</>}
            </p>
            {/* The counter is about ACCEPTED teams; without this line a captain
                can't tell two free places from two places five teams fight for. */}
            {czekajace > 0 && (
              <p className="text-xs text-slate-400">
                {czekajace === 1
                  ? 'Dodatkowo 1 zgłoszenie czeka na decyzję organizatora.'
                  : `Dodatkowo ${czekajace} zgłoszenia czekają na decyzję organizatora.`}
              </p>
            )}
            {/* Organizator zgłaszający drużynę zostaje jej KAPITANEM, więc dla
                niego to boczna droga, a nie główny przycisk strony (2026-12-23).
                Drużyny dodaje z karty „Następny krok”. */}
            {przyjmujeZgloszenia(turniej, liczbaWTurnieju) && !mojaDruzyna && uprawnienia.mozeEdytowac && (
              <Link prefetch={false} href={`/${sekcjaUrl}/${id}/zglos`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-slate-300 underline underline-offset-4">
                Też gram, zgłaszam swoją drużynę
              </Link>
            )}
            {przyjmujeZgloszenia(turniej, liczbaWTurnieju) && !mojaDruzyna && !uprawnienia.mozeEdytowac && (
              <>
                <Link prefetch={false} href={user ? `/${sekcjaUrl}/${id}/zglos` : adresZgloszeniaGoscia(id)} className="block pt-1">
                  <span className="flex min-h-[48px] items-center justify-center rounded-2xl bg-accent-500 text-base font-bold text-[#1a1205]">Zgłoś drużynę</span>
                </Link>
                {/* Said BEFORE the tap (2026-12-10): the home page promises
                    "no account needed", and the account wall came unannounced. */}
                {!user && <p className="text-center text-xs text-slate-400">Drużynę zgłasza kapitan. Potrzebne będzie konto.</p>}
              </>
            )}
          </div>
        )}

        {/* TWO WAYS IN FOR A PLAYER AND A FAN (audit 2026-12-10, owner: "te
            2 kafelki są super, ale poniżej musi być info"). Most people who
            open a tournament link are not captains: one looks for their own
            team, the other for the schedule. The details stay below.
            Phone only (owner, 2026-12-23): on a computer the tabs are in sight. */}
        {aktywna === 'info' && !mojaDruzyna && !uprawnienia.mozeEdytowac
          && turniej.status !== 'szkic' && turniej.status !== 'zakonczony' && (
          <div className="grid grid-cols-2 gap-2.5 lg:hidden" data-wejscia-gosc>
            {([
              ['druzyny', 'Gram w drużynie:', turniej.skladUkryty ? 'znajdź swoją drużynę' : 'znajdź swój skład'],
              ['mecze', 'Kibicuję:', 'terminarz i wyniki'],
            ] as const).map(([tab, a, b]) => (
              <a
                key={tab}
                href={`/${sekcjaUrl}/${adresTurnieju ?? id}?tab=${tab}`}
                onClick={(e) => {
                  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  naZakladke(tab);
                }}
                className="flex min-h-[64px] flex-col items-center justify-center rounded-[16px] border border-slate-700 px-3 py-2.5 text-center text-sm font-bold leading-snug text-white transition-colors hover:bg-slate-800"
              >
                <span>{a}</span>
                <span>{b}</span>
              </a>
            ))}
          </div>
        )}

        {/* Pasek „co dotyczy MNIE" — turniej bez niego jest zestawem tabelek
            dla widza, a wchodzi w niego przede wszystkim uczestnik. */}
        {mojaDruzyna && (
          <div className="rounded-2xl border border-primary-100 dark:border-primary-900 bg-primary-50/60 dark:bg-primary-950/30 p-4 space-y-1.5">
            {/* Nazwa drużyny jest ODNOŚNIKIEM na jej ekran — tam stoi stały
                link do wysłania kolegom, licznik składu i zaproszenia. Do
                2026-09-20 ten pasek był ślepy: pokazywał nazwę i nie prowadził
                donikąd, a link do drużyny kapitan widział jeden raz w życiu,
                na ekranie potwierdzenia zgłoszenia. */}
            <Link prefetch={false}
              href={`/${sekcjaUrl}/${id}/druzyna/${mojaDruzyna.id}`}
              className="flex items-center gap-1 text-sm font-semibold text-ink"
            >
              <span className="min-w-0 truncate">Twoja drużyna: {mojaDruzyna.nazwa}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-primary-600" />
            </Link>
            {mojNastepnyMecz ? (
              <button
                onClick={() => router.push(`/${sekcjaUrl}/${id}/mecz/${mojNastepnyMecz.id}`)}
                className="text-sm text-primary-700 dark:text-primary-300"
              >
                Następny mecz: {mojNastepnyMecz.zaplanowanyAt
                  ? etykietaTerminuMeczu(mojNastepnyMecz.zaplanowanyAt)
                  : etykietaFazyMeczu(mojNastepnyMecz)} →
              </button>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">Nie macie już meczów w terminarzu.</p>
            )}
            {maWpisowe(turniej) && mojaDruzyna.kapitanId === user?.id && (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Wpisowe{kwotaWpisowego(turniej) ? ` ${kwotaWpisowego(turniej)}` : ''}:{' '}
                {mojaDruzyna.wpisoweOplaconeAt
                  ? <span className="text-primary-700">opłacone ✓</span>
                  : blikTelefon
                    ? <>nieopłacone, BLIK: {blikTelefon}</>
                    : <>nieopłacone (organizator nie podał jeszcze numeru BLIK)</>}
              </p>
            )}
          </div>
        )}

        {/* Ogłoszenia w całości tylko na Info. Na pozostałych zakładkach jeden
            wiersz z liczbą: zawodnik w „Mecze" szuka swojej godziny, a pełne
            ogłoszenie stało przed terminarzem na każdej zakładce (audyt 7). */}
        {!SHOW_TURNIEJ_OGLOSZENIA ? null : aktywna === 'info' ? (
          <Ogloszenia
            ogloszenia={ogloszenia}
            blad={ogloszeniaBlad}
            mozeZarzadzac={uprawnienia.mozeEdytowac}
            onDodaj={dodajOgloszenieAkcja}
            onUsun={usunOgloszenieAkcja}
          />
        ) : ogloszenia.length > 0 ? (
          <button
            onClick={() => naZakladke('info')}
            className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-pink-100 dark:border-pink-900 bg-pink-50/60 dark:bg-pink-950/30 px-3.5 py-2 text-left text-sm"
          >
            <span className="font-medium text-pink-700 dark:text-pink-300">Ogłoszenia ({ogloszenia.length})</span>
            <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">{ogloszenia[0].tresc}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
        ) : null}

        {/* Jedno działanie zgodne ze stanem turnieju, widoczne TAKŻE dla
            niezalogowanego — przegląd złapał stronę bez żadnego przycisku,
            bo „Zgłoś drużynę" wisiało wyłącznie na zakładce Info, a „Utwórz
            turniej" tylko dla zalogowanych. */}
        {przyjmujeZgloszenia(turniej, liczbaWTurnieju) && !mojaDruzyna && turniej.status !== 'zapisy' && (
          <Link prefetch={false} href={user ? `/${sekcjaUrl}/${id}/zglos` : adresZgloszeniaGoscia(id)}>
            <Button className="w-full">Zgłoś drużynę</Button>
          </Link>
        )}

        {/* Obserwuj: dla każdego, kto nie ma turnieju na koncie z innego
            powodu (nie gra, nie organizuje). Niezalogowany idzie przez
            logowanie i wraca tutaj. */}
        {POKAZ_OBSERWUJ && aktywna === 'info' && !mojaDruzyna && !uprawnienia.mozeEdytowac && !czyTurniejProbny(turniej) && (
          user ? (
            <Button
              variant={obserwuje ? 'outline' : 'secondary'}
              onClick={przelaczObserwowanie}
              disabled={obserwujeZapis}
              aria-pressed={obserwuje}
              className="w-full inline-flex items-center justify-center gap-2"
            >
              {obserwuje ? <><BellRing className="h-4 w-4" /> Obserwujesz turniej</> : <><Bell className="h-4 w-4" /> Obserwuj turniej</>}
            </Button>
          ) : (
            <Link prefetch={false}
              href={`/logowanie?next=${encodeURIComponent(`/${sekcjaUrl}/${id}`)}`}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-semibold text-ink dark:border-slate-700"
            >
              <Bell className="h-4 w-4" /> Obserwuj turniej
            </Link>
          )
        )}

        {/* ZBIÓRKA NA INFO (2026-12-04, prośba właściciela): link ustawiony
            w „Wyniki na TV” był widoczny wyłącznie na tablicy na hali, więc
            kibic w domu i zawodnik z telefonem nie mieli jak go otworzyć. */}
        {aktywna === 'info' && zbiorka && (
          <a
            href={zbiorka.link}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-2xl border border-primary-200 bg-primary-50 p-4 shadow-sm hover:bg-primary-100 dark:border-primary-800 dark:bg-primary-900/30 dark:hover:bg-primary-900/50"
          >
            <HeartHandshake className="h-6 w-6 shrink-0 text-primary-700 dark:text-primary-300" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink">{zbiorka.opis}</span>
              <span className="block truncate text-xs text-slate-600 dark:text-slate-300">{adresDoPodpisu(zbiorka.link)}</span>
            </span>
            <ExternalLink className="h-4 w-4 shrink-0 text-primary-700 dark:text-primary-300" aria-hidden />
          </a>
        )}

        </div>
        {/* Bez opisu prawa kolumna nie może zostać pusta. */}
        {aktywna === 'info' && !maOpis && jakGramy}
        {aktywna === 'info' && maOpis && (
          <div className="order-4 space-y-3 rounded-[20px] border border-slate-700 bg-slate-800 p-4 lg:order-none" data-opis-turnieju>
            {/* 16/24 px i długość wiersza do ~65 znaków: opis organizatora jest
                tu najważniejszą treścią, a 14 px czytało się jak przypis. */}
            {turniej.opis && (
              <div>
                <h2 className="mb-1.5 font-display text-[17px] font-bold text-white">O {slowo.miejscownik}</h2>
                <p className="max-w-prose whitespace-pre-wrap break-words text-base leading-6 text-slate-700 dark:text-slate-200">{turniej.opis}</p>
              </div>
            )}
            {turniej.regulamin && (
              <details className="text-sm">
                <summary className="cursor-pointer font-medium text-ink">Regulamin</summary>
                <p className="mt-2 whitespace-pre-wrap break-words text-slate-600 dark:text-slate-300">{turniej.regulamin}</p>
              </details>
            )}
          </div>
        )}
        </div>
        </div>

        {aktywna === 'druzyny' && (
          <div className="space-y-5">
            {uprawnienia.mozeZarzadzacDruzynami ? (
              // Podgląd oczami gości: organizator wszedł tu z panelu świadomie.
              <Link prefetch={false} href={`/${sekcjaUrl}/${id}/panel?tab=druzyny`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-primary-600">
                Tak widzą drużyny inni. Wróć do zarządzania
              </Link>
            ) : przyjmujeZgloszenia(turniej, liczbaWTurnieju) && (
              <div className="flex items-center justify-end">
                <Link prefetch={false} href={`/${sekcjaUrl}/${id}/zglos`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-primary-600">+ Zgłoś drużynę</Link>
              </div>
            )}
            {druzyny.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">Nikt się jeszcze nie zgłosił.</p>
            ) : (
              /* Drużyny pod nagłówkami grup, a nie jedną listą: przy ośmiu
                 drużynach w dwóch grupach lista bez podziału wymaga trzymania
                 w głowie, kto z kim gra. Drużyny bez grupy (faza pucharowa,
                 zgłoszenia przed losowaniem) mają własną sekcję na końcu. */
              /* Od `lg` grupy stoją obok siebie (jak tabele w zakładce
                 Tabela), a bez grup karty idą w dwóch kolumnach. */
              <div className={sekcjeDruzyn.length > 1
                ? 'space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:gap-y-6 lg:space-y-0'
                : ''}>
              {sekcjeDruzyn.map(({ tytul, lista }) => (
                <div key={tytul} className={sekcjeDruzyn.length > 1
                  ? 'space-y-2'
                  : 'space-y-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-2 lg:space-y-0'}>
                  {sekcjeDruzyn.length > 1 && (
                    <h2 className="font-display text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {tytul}
                    </h2>
                  )}
                  {lista.map((d) => (
                    <KartaDruzyny
                      key={d.id}
                      d={d}
                      zalogowany={!!user}
                      czyMoja={d.id === mojaDruzyna?.id && d.kapitanId === user?.id}
                      wMojejDruzynie={d.id === mojaDruzyna?.id}
                      onZamienWEkipe={zamienWEkipeAkcja}
                      mecze={mecze}
                      nazwaSlotu={(m, strona) => nazwaSlotu(m, strona, druzynyPoId, meczePoId, grupyPoId)}
                      bezWynikow={bezWynikow}
                      skladUkryty={turniej.skladUkryty}
                    />
                  ))}
                </div>
              ))}
              </div>
            )}
          </div>
        )}

        {aktywna === 'mecze' && (
          <div className={dwieKolumny ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-6' : kolumnyMeczow === 1 || terminarzPoKolejkach ? 'lg:mx-auto lg:w-full lg:max-w-3xl' : ''}>
          <div className="min-w-0 space-y-4">
            {/* „PRZESUŃ TERMINARZ” TAKŻE TUTAJ (2026-12-04, prośba z próby
                Lubonia): organizator i prowadzący często stoją właśnie na
                liście meczów, kiedy turniej się spóźnia. Kibic tego nie widzi. */}
            {(uprawnienia.mozeProwadzic || uprawnienia.mozeEdytowac)
              && mecze.some((m) => m.status === 'zaplanowany' && m.zaplanowanyAt) && (
              <div className="flex justify-end">
                <PrzesunTerminarz
                  turniejId={turniej.id}
                  mecze={mecze}
                  przerwy={uprawnienia.mozeEdytowac ? przerwy : []}
                  nazwaMeczu={(m) => `${nazwaSlotu(m, 'a', druzynyPoId, meczePoId, grupyPoId)} – ${nazwaSlotu(m, 'b', druzynyPoId, meczePoId, grupyPoId)}`}
                  onZastosuj={async (p) => {
                    try {
                      await zapiszPrzesuniecieTerminarza(p);
                      toast(`Terminarz przesunięty o ${Math.abs(p.minuty)} min`);
                    } finally {
                      const [m, pr] = await Promise.all([getMecze(turniej.id), getPrzerwy(turniej.id).catch(() => przerwy)]);
                      setMecze(m);
                      setPrzerwy(pr);
                    }
                  }}
                />
              </div>
            )}
            {mojaDruzyna && naszychMeczow > 0 && (
              <div className="flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                {([true, false] as const).map((nasze) => (
                  <button
                    key={String(nasze)}
                    onClick={() => setTylkoNaszeReczne(nasze)}
                    className={[
                      'flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                      tylkoNasze === nasze ? 'bg-white dark:bg-slate-700 text-ink shadow-sm' : 'text-slate-500',
                    ].join(' ')}
                  >
                    {nasze ? `Nasze (${naszychMeczow})` : `Wszystkie (${mecze.length})`}
                  </button>
                ))}
              </div>
            )}
            {/* Przełącznik zamiast dwóch zakładek: „co jeszcze gramy"
                i „jak poszło" to jedno pytanie o mecze z dwiema odpowiedziami,
                a nie dwa osobne miejsca w nawigacji. */}
            {/* LIGA, wszystkie mecze: po kolejkach (2026-12-11), bo sezon to
                ponad dwieście meczów. „Nasze” zostają listą po czasie: drużyna
                szuka swoich meczów, nie kolejki. */}
            {terminarzPoKolejkach ? (
              <TerminarzLigi mecze={meczeNaLiscie} druzynyPoId={druzynyPoId} renderMecz={kafelekMeczu} />
            ) : (<>
            {meczePrzyszle.length > 0 && meczeRozegrane.length > 0 && (
              <div className="flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                {(['najblizsze', 'rozegrane'] as WidokMeczow[]).map((w) => (
                  <button
                    key={w}
                    onClick={() => setWidokReczny(w)}
                    className={[
                      'flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                      widokMeczow === w ? 'bg-white dark:bg-slate-700 text-ink shadow-sm' : 'text-slate-500',
                    ].join(' ')}
                  >
                    {w === 'najblizsze' ? `Terminarz (${meczePrzyszle.length})` : `Rozegrane (${meczeRozegrane.length})`}
                  </button>
                ))}
              </div>
            )}

            {listaMeczow.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-slate-400">
                  {mecze.length > 0 && tylkoNasze
                    ? (widokMeczow === 'najblizsze'
                        ? 'Nie macie już meczów w terminarzu.'
                        : 'Nie rozegraliście jeszcze żadnego meczu.')
                    : uprawnienia.mozeEdytowac
                      ? 'Terminarz jeszcze nie jest wygenerowany.'
                      : 'Terminarz jeszcze nie jest gotowy.'}
                </p>
                {/* WEJŚCIE DO GENEROWANIA (uwaga organizatora, 2026-12-19):
                    pusta lista mówiła „nie jest wygenerowany” i nie mówiła,
                    gdzie to zrobić. Przycisk prowadzi do Ustawienia →
                    Terminarz, gdzie jest opis i podgląd przed zapisem. */}
                {mecze.length === 0 && uprawnienia.mozeEdytowac && (
                  <Link prefetch={false}
                    href={`/${sekcjaUrl}/${id}/panel?tab=terminarz`}
                    className="mt-3 inline-flex min-h-[44px] items-center rounded-xl bg-primary-600 px-4 text-sm font-semibold text-white hover:bg-primary-700"
                    data-wygeneruj-terminarz
                  >
                    Wygeneruj terminarz
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {rzedyPoGodzinie(widokMeczow === 'najblizsze'
                  // Przerwa w harmonogramie (konkurs, dekoracja) widać jako
                  // przerwę, nie jako zagadkę „czemu następny mecz o 13:00".
                  // Liczona na CAŁYM terminarzu (z meczem przed pierwszym
                  // najbliższym), a „Nasze mecze” dostają przerwy turnieju
                  // między swoimi meczami (2026-11-22: dotąd tylko z nazwą).
                  ? (() => {
                      const wszystkie = terminarzZPrzerwami(meczePrzyszle, przerwyPrzedNami, {
                        // Przed meczem w toku przerwa już minęła: bez poprzedniego.
                        ...turniej, poprzedni: meczePrzyszle[0]?.status === 'trwa' ? undefined : meczPrzed(meczeNaLiscie, meczePrzyszle[0]),
                      });
                      return tylkoNasze ? zawezDoMeczow(wszystkie, czyNasz) : wszystkie;
                    })()
                  // Rozegrane: bez przerw, ale z podziałem na dni, gdy liga
                  // albo turniej trwa dłużej niż jeden dzień.
                  : terminarzZPrzerwami(listaMeczow, [], { ...turniej, zPrzerwamiWyliczonymi: false })
                ).map((w) => (w.typ === 'przerwa' ? (
                  <WierszPrzerwy key={w.przerwaId ?? `p-${w.od}`} od={w.od} do={w.do} nazwa={w.nazwa} opis={w.opis} />
                ) : w.typ === 'dzien' ? (
                  <WierszDnia key={`d-${w.data}`} data={w.data} kolejka={kolejkaDnia(mecze, w.data)} />
                ) : (
                  // Mecze o tej samej godzinie (różne boiska) od `lg` w jednym
                  // rzędzie: „co się dzieje o 15:00” czyta się w poprzek.
                  <div key={`r-${w.mecze[0].id}`} className={`space-y-2 lg:grid lg:gap-2 lg:space-y-0 ${KOLUMNY_RZEDU[kolumnyMeczow]}`}>
                    {w.mecze.map(kafelekMeczu)}
                  </div>
                )))}
              </div>
            )}
            </>)}

            {/* Tylko gdy ktoś WPISAŁ strzelca albo zawodnika meczu (2026-11-21).
                „Jeszcze nikt nie strzelił” kłamało przy wynikach wpisanych bez
                strzelców: gole padły, tylko nikt ich nie przypisał. */}
            {!bezWynikow && meczeRozegrane.length > 0 && (maWpisanychStrzelcow || mvpList.some((w) => w.mvp > 0)) && (
              <div className="space-y-3 border-t border-slate-100 dark:border-slate-700 pt-4">
                <h2 className="text-sm font-semibold text-slate-500">Statystyki graczy</h2>
                {!user ? (
                  <SciankaLogowania tytul="Statystyki graczy" />
                ) : (
                  <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
                    {strzelcy.some((w) => w.gole > 0) && (
                      <div>
                        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{zdobycz.naglowek}</h3>
                        <Klasyfikacja wpisy={strzelcy.filter((w) => w.gole > 0)} klucz="gole" etykietaKolumny={zdobycz.kolumna} pusteMiejsce="" />
                      </div>
                    )}
                    {/* Bez klasyfikacji asyst (asysty wypadły z modułu 2026-11-08).
                        Zawodnik meczu jest opcjonalny, więc jego lista pokazuje
                        się dopiero, gdy ktoś go faktycznie wskazał. */}
                    {mvpList.some((w) => w.mvp > 0) && (
                      <div>
                        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Zawodnik meczu</h3>
                        <Klasyfikacja wpisy={mvpList.filter((w) => w.mvp > 0)} klucz="mvp" etykietaKolumny="Razy" pusteMiejsce="" />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
          {dwieKolumny && (
            <aside
              aria-label="Tabele"
              className="hidden space-y-3 lg:sticky lg:top-36 lg:block lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto"
            >
              {legendaAwansu && (
                <p className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="h-3 w-[3px] shrink-0 rounded-full bg-primary-600" aria-hidden />
                  {legendaAwansu}
                </p>
              )}
              {user && !bezWynikow && (
                <LiderzyStrzelcow wpisy={strzelcy} naglowek={zdobycz.naglowek} kolumna={zdobycz.kolumna} />
              )}
              {tabeleWKolejnosci.filter(({ grupa, wiersze }) => !grupa?.finalowa || wiersze.length > 0).map(({ grupa, wiersze }) => (
                <div key={grupa?.id ?? 'liga'} className="space-y-1.5">
                  {grupa && (
                    <h2 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {tytulGrupy(grupa, grupy)}
                    </h2>
                  )}
                  <TabelaGrupy setowy={jestSportemSetowym(turniej.sport)} wiersze={wiersze} awansujeZGrupy={grupa && !grupa.finalowa ? turniej.awansujeZGrupy : undefined} mojaDruzynaId={mojaDruzyna?.id} hrefDruzyny={(dId) => `/${sekcjaUrl}/${adresTurnieju ?? id}/druzyna/${dId}`} />
                </div>
              ))}
              <button
                onClick={() => naZakladke('tabela')}
                className="text-sm font-medium text-primary-600"
              >
                {meczeDrabinki.length > 0 ? 'Drabinka i mecze grup' : 'Mecze grup'}
              </button>
            </aside>
          )}
          </div>
        )}

        {aktywna === 'tabela' && (
          <div className="space-y-5">
            {/* Legenda NAD tabelami: zielony pasek awansu był wyjaśniony dopiero
                pod grupą finałową, czyli po kilku ekranach przewijania. */}
            {legendaAwansu && (
              <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <span className="h-3 w-[3px] shrink-0 rounded-full bg-primary-600" aria-hidden />
                {legendaAwansu}
              </p>
            )}

            {/* Strzelcy NA GÓRZE (2026-12-14): na dole zakładki Mecze nikt ich
                nie znalazł w trakcie turnieju. */}
            {user && <LiderzyStrzelcow wpisy={strzelcy} naglowek={zdobycz.naglowek} kolumna={zdobycz.kolumna} />}

            {/* Etapy w kolejności `kolejnoscEtapow()`: bieżący na górze. Drabinka
                pod tabelami, nie w osobnej zakładce: obie odpowiadają na „kto
                wygrywa”, a rozdzielone kazały przeskakiwać tam i z powrotem. */}
            {etapyWidoczne.map((etap, i) => (
              <div key={etap} className={i > 0 ? 'space-y-5 border-t border-slate-100 dark:border-slate-700 pt-5' : 'space-y-5'}>
              {etap === 'drabinka' ? (
              <div className="space-y-2">
                  <h2 className="font-display text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Drabinka
                  </h2>
                  <Drabinka
                    mecze={meczeDrabinki}
                    druzynyPoId={druzynyPoId}
                    meczePoId={meczePoId}
                    arenyPoId={arenyPoId}
                    grupyPoId={grupyPoId}
                    onKlikMeczu={(meczId) => router.push(`/${sekcjaUrl}/${id}/mecz/${meczId}`)}
                  />
              </div>
            ) : (
              // Od `lg` grupy etapu obok siebie, po dwie w rzędzie: na 672 px
              // ośmiu drużyn w dwóch grupach nie było widać na jednym ekranie.
              <div className={tabeleEtapu(etap).length > 1 ? 'space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:gap-y-6 lg:space-y-0' : 'space-y-5'}>
              {tabeleEtapu(etap).map(({ grupa, wiersze }) => (
                <div key={grupa?.id ?? 'liga'} className="min-w-0 space-y-2">
                  {grupa && (
                    <h2 className="font-display text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {tytulGrupy(grupa, grupy)}
                    </h2>
                  )}
                  {grupa?.finalowa ? (
                    <>
                      {wiersze.length > 0 ? (
                        <TabelaGrupy setowy={jestSportemSetowym(turniej.sport)} wiersze={wiersze} komentarz={grupa?.komentarz} mojaDruzynaId={mojaDruzyna?.id} hrefDruzyny={(dId) => `/${sekcjaUrl}/${adresTurnieju ?? id}/druzyna/${dId}`} />
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Drużyny wejdą tu po rozstrzygnięciu swoich grup.
                        </p>
                      )}
                      <div className="space-y-2">
                        {meczeGrupowe
                          .filter((m) => m.grupaId === grupa.id)
                          .sort(porownajTermin)
                          .map((m) => (
                            kafelekMeczu(m)
                          ))}
                      </div>
                    </>
                  ) : (
                    <TabelaGrupy setowy={jestSportemSetowym(turniej.sport)} wiersze={wiersze} awansujeZGrupy={grupa ? turniej.awansujeZGrupy : undefined} komentarz={grupa?.komentarz} mojaDruzynaId={mojaDruzyna?.id} hrefDruzyny={(dId) => `/${sekcjaUrl}/${adresTurnieju ?? id}/druzyna/${dId}`} />
                  )}
                  {grupa && !grupa.finalowa && (
                    <MeczeGrupy
                      // Rozegrane i najbliższe mecze grupy, po godzinie (2026-11-21):
                      // pod tabelą czytający pyta też „z kim jeszcze gramy”.
                      mecze={meczeGrupowe.filter((m) => m.grupaId === grupa.id).sort(porownajTermin)}
                      wiersz={kafelekMeczu}
                    />
                  )}
                </div>
              ))}
              </div>
            )}
              </div>
            ))}

            {!tabelaMaTresc && (
              <div className="mx-auto max-w-md py-10 text-center" data-tabela-pusta>
                <p className="font-display text-lg font-bold text-ink">{PUSTA_TABELA[turniej.format].tytul}</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{PUSTA_TABELA[turniej.format].opis}</p>
                {uprawnienia.mozeEdytowac ? (
                  <Link prefetch={false} href={`/turnieje/${id}/panel?tab=${liczbaWTurnieju < 2 ? 'druzyny' : 'terminarz'}`} className="mt-4 inline-block">
                    <Button variant="accent" className="min-h-[44px]">{liczbaWTurnieju < 2 ? 'Dodaj drużyny' : 'Ułóż terminarz'}</Button>
                  </Link>
                ) : (
                  <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Organizator jeszcze nie ułożył terminarza.</p>
                )}
              </div>
            )}
          </div>
        )}
        {aktywna === 'wiecej' && <TurniejWiecej format={turniej.format} />}
        {/* Zaproszenie do zwykłych meczów: gość i gracz, nie zarządzający;
            na „Więcej” stoi już w treści. */}
        {/* After the tournament the bar hides (owner, 2026-12-07): the calm
            "Podobało się? Zagraj znowu." card under the results says the same,
            and a guest should not get three invitations at once. */}
        {/* Not on the first screen any more (audit 2026-12-10): a guest who
            has just opened the link was invited to organise before knowing
            what the tournament is. It waits until they look at the schedule
            or the table. */}
        {(aktywna === 'mecze' || aktywna === 'tabela') && !uprawnienia.mozeEdytowac && turniej.status !== 'zakonczony' && turniej.status !== 'zapisy' && podium.length === 0 && <PasekZorganizujMecz />}
        </div>
      </main>
      {oknoPotwierdzenia}
    </div>
  );
}

/** Organiser row under the tournament name: name, face and how many
 *  tournaments they ran in Bojo (from the second one on). */
interface OrganizatorTurnieju { nazwa: string | null; avatar: string | null }

/** Separate queries: `turnieje.organizator_id` points at `auth.users`, not at
 *  `profiles`, so PostgREST will not build the join (docs/baza-danych.md).
 *  Never rejects: a missing organiser row must not keep the page loading. */
async function pobierzOrganizatora(organizatorId: string): Promise<OrganizatorTurnieju> {
  const { data: p } = await supabase.from('profiles').select('display_name, avatar_url').eq('id', organizatorId).maybeSingle();
  return {
    nazwa: (p?.display_name as string | undefined) ?? null,
    avatar: (p?.avatar_url as string | undefined) ?? null,
  };
}
