'use client';

import PoleDaty from '@/components/ui/PoleDaty';
import { tabeleGrupTurnieju, maRemisWTabeli } from '@/lib/turniejTabela';
import { useAdmin } from '@/lib/admin';
import { useAdresTurniejuWPasku, useSekcjaTurnieju } from '@/lib/useAdres';
import { czyLiga, slowoTurnieju } from '@/lib/rodzajTurnieju';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { kwotaWpisowego, maWpisowe } from '@/lib/turniejWpisowe';
import { czySekcja, type SekcjaUstawien } from '@/lib/sekcjeUstawien';
import { przewinDo } from '@/lib/miejsceWPanelu';
import { dniDoStartu, zaIleDni } from '@/lib/nastepnyKrok';
import { Download, Plus, Check, X as XIcon, Trash2, Ban, ChevronRight, ClipboardList, Loader2, Mail, Printer, BookOpen, Share2, Shuffle, SlidersHorizontal, AlertTriangle } from 'lucide-react';
import { adresPlakatu } from '@/lib/plakatTurnieju';
import { adresInstrukcji } from '@/lib/instrukcjaTurnieju';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import CoverUpload from '@/components/ui/CoverUpload';
import PanelGaleria from '@/components/turnieje/PanelGaleria';
import PanelSponsorzy from '@/components/turnieje/PanelSponsorzy';
import AsystentOrganizatora from '@/components/turnieje/AsystentOrganizatora';
import PokazJakToDziala from '@/components/turnieje/PokazJakToDziala';
import WklejListe from '@/components/turnieje/WklejListe';
import WyslijLinkiKapitanom from '@/components/turnieje/WyslijLinkiKapitanom';
import ToggleRow from '@/components/ui/ToggleRow';
import WierszUstawien from '@/components/ui/WierszUstawien';
import { liczDruzynyWTurnieju } from '@/lib/turniejEtykiety';
import NiestandardoweZasady from '@/components/turnieje/NiestandardoweZasady';
import PanelProsbaOWyglad from '@/components/turnieje/PanelProsbaOWyglad';
import KartaMeczu, { nazwaSlotu } from '@/components/turnieje/KartaMeczu';
import PrzesunTerminarz from '@/components/turnieje/PrzesunTerminarz';
import type { PrzesuniecieTerminarza } from '@/lib/przesuniecieTerminarza';
import CentrumTurnieju from '@/components/turnieje/CentrumTurnieju';
import WyborEkranu from '@/components/turnieje/WyborEkranu';
import MeczClient from '../mecz/[meczId]/MeczClient';
import { displayName } from '@/lib/profileName';
import { kanonicznyOrigin } from '@/lib/powrotPoLogowaniu';
import RamkaTurnieju, { SZEROKOSC_TURNIEJU, SZEROKOSC_PROWADZENIA } from '@/components/turnieje/RamkaTurnieju';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/lib/toast';
import { usePotwierdzenie } from '@/lib/usePotwierdzenie';
import { blikPhoneDigits, formatBlikPhone } from '@/lib/payments';
import {
  getTurniej, uprawnieniaTurnieju, getOsobyTurnieju, czyTurniejProbny, utworzProbeTurnieju,
  dodajOsobeTurnieju, usunOsobeTurnieju, przekazOrganizacje, type RolaOsobyTurnieju,
  utworzZaproszenieOsoby, zaprosOsobeMailem, tekstZaproszeniaOsoby,
  updateTurniej, setStatusTurnieju, deleteTurniej,
  getBlikTurnieju, ustawBlikTurnieju, setOkladkaTurnieju,
} from '@/lib/turnieje';
import {
  getDruzynyZeSkladem, setStatusDruzyny, dodajDruzyneRecznie, getKontakty, usunDruzyne,
  ustawGrupeDruzyny, setWpisowe, getKodDruzyny, dodajDruzynyZListy,
} from '@/lib/turniejDruzyny';
import {
  getGrupy, dodajGrupe, usunGrupe, getAreny, dodajArene, zmienNazweAreny, usunArene,
  ustawKolejnoscGrupy, ustawKomentarzGrupy,
  getMecze, zapiszTerminarz, updateMecz, rozpocznijMecz, zakonczMecz,
  getPrzerwy, dodajPrzerwe, zmienPrzerwe, usunPrzerwe, zapiszPrzesuniecieTerminarza, zapiszKolejnoscMeczow,
} from '@/lib/turniejMecze';
import WierszPrzerwy from '@/components/turnieje/WierszPrzerwy';
import WierszDnia from '@/components/turnieje/WierszDnia';
import EdytorTerminarza, { type SzkicUkladu } from '@/components/turnieje/EdytorTerminarza';
import UstawieniaUkladania, { domyslnyWybor, opcjeZWyboru, type WyborUkladania } from '@/components/turnieje/UstawieniaUkladania';
import { ulozTerminarz, niespelnioneZyczenia } from '@/lib/sposobyUkladania';
import {
  liczbaGrupDoLosowania, opisPodzialuNaGrupy, rozlosujGrupy, meczeKazdyZKazdym, zbudujDrabinke,
  zamienDruzynyWDrabince, type NowyMecz, drabinkaZGrup, grupaFinalowaZGrup,
  meczeOMiejscaZGrup,
} from '@/lib/turniejFormat';
import {
  odmienZawodnikow, odmienDruzyny, etykietaTerminu, etykietaTerminuTurnieju, FORMAT_LABEL, porownajTermin, terminarzZPrzerwami, kolejkaDnia,
  meczeNachodzaceNaPrzerwe, przesuniecieZaPrzerwe,
  nazwaGrupyPelna,
  czyBaraz,
  BARAZE_BEZ_AUTOMATU,
  KTO_WIDZI_TURNIEJ,
  opisRoliProwadzacego,
  tytulGrupy,
  opisGenerowaniaTerminarza, opisCzasuMeczu,
} from '@/lib/turniejEtykiety';
import {
  brakiWpisowego, postepTurnieju, mozeRozpoczacTurniej, centrumTurnieju, meczNaTymSamymBoisku, pytanieOZajeteBoisko,
} from '@/lib/turniejPulpit';
import { tabeleTurnieju } from '@/lib/turniejTabela';
import { plural, withCount } from '@/lib/plural';
import type { Turniej, TurniejDruzyna, TurniejOsoba, TurniejGrupa, TurniejArena, TurniejMecz, TurniejPrzerwa } from '@/types';
import type { KontaktDruzyny } from '@/lib/turniejDruzyny';
import { czyWolnyLos } from '@/lib/turniejWynik';
import { instantZCzasuPolskiego, chwilaWPolsce, terazWPolsce } from '@/lib/czasPolski';
import ZasadyGry, { taSamaZasada, type WartosciZasad } from '@/components/turnieje/ZasadyGry';
import SegmentedToggle from '@/components/ui/SegmentedToggle';
import type { TurniejCreate, KapitanZmieniaNazwe } from '@/types';
import { zmianyUkladu } from '@/lib/ukladMeczow';
import { kluczTurnieju as K, zPamieci } from '@/lib/turniejPamiec';
import EkranLadowania from '@/components/ui/EkranLadowania';
import StatystykiTurnieju from '@/components/analityka/StatystykiTurnieju';
import { czyStatystykiUdostepnione } from '@/lib/udostepnienieStatystyk';

// Bez zakładki „Ludzie” (decyzja właściciela z 2026-11-08): na start jedna
// rola, organizator. Uprawnienia współorganizatorów zostają w bazie
// (`turniej_osoby`, 145), gdyby sędzia albo inna rola wróciła później.
// Bez „Pulpitu” od 2026-11-20 (decyzja właściciela): widok terminarza mówi
// organizatorowi więcej niż osobny pulpit, więc stan turnieju, „Rozpocznij”
// i „Przetestuj” stoją nad terminarzem. Podział na grupy siedzi w „Drużynach”
// (przełącznik grupy przy każdej drużynie): w terminarzu organizator szuka
// meczów, nie losowania.
// ROZBICIE NA „PROWADŹ” I „EDYTUJ” (2026-11-25, uwaga właściciela: panel był
// naraz edytorem wydarzenia i konsolą prowadzącego). „Prowadź” to dzień
// turnieju: centrum dowodzenia, start i koniec turnieju, lista meczów do
// kliknięcia. „Edytuj” to przygotowanie, z podzakładkami: Terminarz
// (generowanie, godziny, przerwy), Drużyny, Ustawienia. Obie są zakładkami
// w stałej ramce turnieju (`RamkaTurnieju`).
type PanelTab = 'prowadz' | 'terminarz' | 'druzyny' | 'wyglad' | 'ustawienia' | 'statystyki';

// Etykiety, nie surowe klucze z CSS-owym `capitalize`. Tamto wypisywało
// `Druzyny` bez ogonka, bo klucz jest bez polskich znaków (i musi być, bo
// idzie do adresu jako `?tab=`). Zgłoszone z testu na żywo.
const ETYKIETY_PANELU: Record<PanelTab, string> = {
  prowadz: 'Prowadź',
  terminarz: 'Terminarz',
  druzyny: 'Drużyny',
  wyglad: 'Wygląd strony',
  // „Ogólne”, nie „Ustawienia”: od 2026-12-04 tak nazywa się cała zakładka
  // zarządzania w ramce (dawne „Edytuj”), więc podzakładka by ją powtarzała.
  ustawienia: 'Ogólne',
  statystyki: 'Statystyki',
};

const LITERY_GRUP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const inputCls =
  'w-full border border-slate-300 dark:border-slate-600 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent dark:bg-slate-700 dark:text-slate-100';

function toCsv(kontakty: KontaktDruzyny[]): string {
  const naglowek = 'Drużyna,Kapitan,Telefon,E-mail,Wpisowe opłacone\n';
  const wiersze = kontakty.map((k) => [
    k.druzyna, k.kapitan ?? '', k.telefon ?? '', k.email ?? '', k.oplacone ? 'tak' : 'nie',
  ].map((v) => `"${v.replace(/"/g, '""')}"`).join(','));
  return naglowek + wiersze.join('\n');
}

export default function PanelClient() {
  const { id } = useParams<{ id: string }>();
  const jestAdmin = useAdmin();
  const adresTurnieju = useAdresTurniejuWPasku(id);
  const sekcjaUrl = useSekcjaTurnieju(id) ?? 'turnieje';
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { potwierdz, oknoPotwierdzenia } = usePotwierdzenie();

  // Start z pamięci (`lib/turniejPamiec.ts`): wejście z „Prowadź” na stronę
  // turnieju i z powrotem nie zasłania panelu „Ładuję…”. Zasłona zostaje,
  // gdy brakuje czegokolwiek z kompletu, który panel czyta naraz.
  const zPamieciPanelu = () => {
    const t = zPamieci<Turniej | null>(K.turniej(id));
    const d = zPamieci<TurniejDruzyna[]>(K.druzynyZeSkladem(id));
    // Pełnej listy osób panel potrzebuje dopiero w „Ustawieniach”; do
    // uprawnień wystarcza moja rola, którą zna już ramka turnieju.
    const moja = user ? zPamieci<TurniejOsoba | null>(K.mojaOsoba(id, user.id)) : undefined;
    const o = zPamieci<TurniejOsoba[]>(K.osoby(id)) ?? (moja === undefined ? undefined : moja ? [moja] : []);
    const g = zPamieci<TurniejGrupa[]>(K.grupy(id));
    const a = zPamieci<TurniejArena[]>(K.areny(id));
    const m = zPamieci<TurniejMecz[]>(K.mecze(id));
    return t && d && o && g && a && m ? { t, d, o, g, a, m } : null;
  };
  const [startowe] = useState(zPamieciPanelu);
  const [turniej, setTurniej] = useState<Turniej | null>(startowe?.t ?? null);
  const [druzyny, setDruzyny] = useState<TurniejDruzyna[]>(startowe?.d ?? []);
  const [osoby, setOsoby] = useState<TurniejOsoba[]>(startowe?.o ?? []);
  const [grupy, setGrupy] = useState<TurniejGrupa[]>(startowe?.g ?? []);
  const [areny, setAreny] = useState<TurniejArena[]>(startowe?.a ?? []);
  const [mecze, setMecze] = useState<TurniejMecz[]>(startowe?.m ?? []);
  const [ladowanie, setLadowanie] = useState(!startowe);
  const [nowaNazwa, setNowaNazwa] = useState('');
  // The team just added, for "Wyślij link drużynie". Not copied on its own:
  // after the inserts and refetch the tap is long gone, and iOS Safari refuses
  // the clipboard without one ("Nie udało się skopiować" on every add).
  const [dodanaDruzyna, setDodanaDruzyna] = useState<{ nazwa: string; kod: string } | null>(null);
  const [nowaArenaNazwa, setNowaArenaNazwa] = useState('');
  const [emailWspolorganizatora, setEmailWspolorganizatora] = useState('');
  const [rolaNowejOsoby, setRolaNowejOsoby] = useState<RolaOsobyTurnieju>('prowadzacy');
  /** Gotowa wiadomość z linkiem zaproszenia (189) do skopiowania. */
  const [wiadomoscZaproszenia, setWiadomoscZaproszenia] = useState<string | null>(null);
  const [wysylaMail, setWysylaMail] = useState(false);
  // Remis w tabeli (179): kolejność i komentarz grupy w trakcie edycji.
  const [kolejnoscEdycja, setKolejnoscEdycja] = useState<Record<string, string[]>>({});
  const [komentarzEdycja, setKomentarzEdycja] = useState<Record<string, string>>({});
  const [liczbaGrupWybor, setLiczbaGrupWybor] = useState<number | null>(null);
  const [podglad, setPodglad] = useState<NowyMecz[] | null>(null);
  // UKŁADANIE TERMINARZA (2026-12-28): mecze bez godzin (`pula`), wybrany sposób
  // i to, co organizator przestawił ręką. Szkice żyją tu, nie w edytorze, bo
  // edytor znika przy zmianie podzakładki.
  const [pula, setPula] = useState<NowyMecz[]>([]);
  const [wyborUkladania, setWyborUkladania] = useState<WyborUkladania | null>(null);
  const wariantUkladu = useRef(0);
  const szacunekPuli = useRef<{ klucz: string; mecze: NowyMecz[] } | null>(null);
  const [ukladaOdNowa, setUkladaOdNowa] = useState(false);
  const [szkicPodgladu, setSzkicPodgladu] = useState<SzkicUkladu<NowyMecz> | null>(null);
  const [szkicUkladu, setSzkicUkladu] = useState<SzkicUkladu<TurniejMecz> | null>(null);
  // W „Prowadź” w trakcie turnieju cały terminarz jest zwinięty: na górze
  // stoi to, co prowadzący klika za chwilę.
  const [pokazCalyTerminarz, setPokazCalyTerminarz] = useState(false);
  const [blikTelefon, setBlikTelefon] = useState<string | null>(() => zPamieci<string | null>(K.blik(id)) ?? null);
  const [oknoLinkow, setOknoLinkow] = useState(false);
  const [wkleja, setWkleja] = useState(false);
  // Rozwinięte wiersze Ustawień (`WierszUstawien`).
  const [otwarteSekcje, setOtwarteSekcje] = useState<ReadonlySet<SekcjaUstawien>>(new Set());
  const [blikWpis, setBlikWpis] = useState(() => {
    const tel = zPamieci<string | null>(K.blik(id));
    return tel ? formatBlikPhone(tel) : '';
  });
  // Zasady gry w trakcie edycji; `null` = pokaż to, co jest w bazie.
  const [zasadyEdycja, setZasadyEdycja] = useState<WartosciZasad | null>(null);
  // USTAWIENIA BEZ AUTOZAPISU (decyzja właściciela z 2026-11-20). Do tej pory
  // każde pole zapisywało się samo po wyjściu z niego, więc „sprawdzę, jak to
  // wygląda” było od razu zmianą na żywo. Teraz zmiany zbierają się w szkicu,
  // a zapisuje je jeden przycisk przyklejony do dołu ekranu.
  const [szkic, setSzkic] = useState<Partial<TurniejCreate>>({});
  const [szkicAren, setSzkicAren] = useState<Record<string, string>>({});
  // Podbijane przy „Odrzuć”: pola są niekontrolowane, nowy klucz je odświeża.
  const [wersjaUstawien, setWersjaUstawien] = useState(0);
  const [zapisujeUstawienia, setZapisujeUstawienia] = useState(false);
  const maSzkic = Object.keys(szkic).length > 0 || Object.keys(szkicAren).length > 0 || zasadyEdycja !== null;
  const maSzkicRef = useRef(maSzkic);
  maSzkicRef.current = maSzkic;
  useEffect(() => {
    if (!maSzkic) return;
    const ostrzez = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', ostrzez);
    return () => window.removeEventListener('beforeunload', ostrzez);
  }, [maSzkic]);
  // Ręczne godziny meczów (Luboń, 2026-11-18): id meczu → „HH:MM" w trakcie
  // edycji; `null` = terminarz w trybie czytania.
  const [godzinyEdycja, setGodzinyEdycja] = useState<Record<string, string> | null>(null);
  const [zapisujeGodziny, setZapisujeGodziny] = useState(false);
  // Arena meczu w tym samym trybie edycji co godziny (2026-11-20): id meczu → id areny.
  const [arenyEdycja, setArenyEdycja] = useState<Record<string, string>>({});
  // Przerwy z nazwą (176) i formularz jednej przerwy (nowej albo edytowanej).
  const [przerwy, setPrzerwy] = useState<TurniejPrzerwa[]>(() => zPamieci<TurniejPrzerwa[]>(K.przerwy(id)) ?? []);
  const [przerwaEdycja, setPrzerwaEdycja] = useState<
    // `wiersz`: klucz wiersza przerwy w terminarzu, w którego miejscu stoi
    // formularz („Nazwij” / „Edytuj”). Bez niego (nowa przerwa) formularz
    // stoi nad terminarzem.
    { id?: string; wiersz?: string; nazwa: string; od: string; do: string; opis: string } | null
  >(null);

  // Zegar centrum dowodzenia (od `lg`, w trakcie turnieju): czas gry meczu
  // w toku i „miał zacząć się o…”. Ustawiany po montażu, żeby nie liczyć
  // „teraz” w renderze (AGENTS.md, „Serwer renderuje w UTC”).
  const [teraz, setTeraz] = useState<Date | null>(null);
  useEffect(() => {
    setTeraz(new Date());
    const t = window.setInterval(() => setTeraz(new Date()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  // SAMO ODŚWIEŻANIE w trakcie turnieju (2026-11-21). Wynik wpisany przez
  // współorganizatora z telefonu ma się pojawić na laptopie bez przeładowania
  // strony: inaczej dwa ekrany pokazują dwa różne stany. Odpytywanie, nie
  // Realtime: tabele turnieju nie są w publikacji `supabase_realtime`, a mecz
  // co kilkanaście minut nie potrzebuje opóźnienia poniżej 15 s. Pauza, gdy
  // karta jest w tle albo organizator coś edytuje (podgląd terminarza,
  // godziny): odświeżenie nie może nadpisać tego, co ma przed oczami.
  const statusTurnieju = turniej?.status;
  const edytuje = podglad !== null || godzinyEdycja !== null || szkicUkladu !== null;
  useEffect(() => {
    if (statusTurnieju !== 'trwa' || edytuje) return;
    const odswiez = () => {
      if (document.visibilityState !== 'visible') return;
      void Promise.all([getMecze(id), getDruzynyZeSkladem(id)])
        .then(([m, d]) => { setMecze(m); setDruzyny(d); })
        .catch(() => { /* następna próba za chwilę */ });
    };
    const t = window.setInterval(odswiez, 15_000);
    document.addEventListener('visibilitychange', odswiez);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', odswiez); };
  }, [id, statusTurnieju, edytuje]);

  // Podzakładka panelu to ten sam ekran z innym `?tab=`: sam adres, bez rundy
  // do serwera (2026-12-07; `router.push` czekał na render trasy na serwerze).
  const naZakladke = (zakladka: string) => {
    window.history.pushState(null, '', `${window.location.pathname}?tab=${zakladka}`);
  };

  const tabParam = searchParams.get('tab');
  // Domyślnie PROWADŹ (2026-11-25). `?tab=terminarz` (stare powiadomienia)
  // to dziś „Edytuj → Terminarz”, `?tab=grupy` idzie do „Drużyn”, gdzie jest
  // podział na grupy, a każdy inny adres (`?tab=pulpit`) do „Prowadź”.
  const zakladkaZAdresu: PanelTab =
    tabParam === 'druzyny' || tabParam === 'grupy' ? 'druzyny'
      : tabParam === 'ustawienia' ? 'ustawienia'
      : tabParam === 'wyglad' ? 'wyglad'
      : tabParam === 'terminarz' ? 'terminarz'
      : tabParam === 'statystyki' ? 'statystyki'
      : 'prowadz';

  // WSZYSTKO NARAZ (2026-12-04, „czasem 5–7 sekund czekania” z próby
  // Lubonia). Przerwy i numer BLIK szły PO reszcie, czyli dwie dodatkowe
  // rundy do bazy za każdym wejściem na panel i po każdej akcji. Numer BLIK
  // pobiera się zawsze: o tym, czy go pokazać, decyduje wpisowe, a pusta
  // odpowiedź kosztuje mniej niż czekanie na turniej, żeby o nią zapytać.
  const wczytaj = async () => {
    const [t, d, o, g, a, m, pr, tel] = await Promise.all([
      getTurniej(id), getDruzynyZeSkladem(id), getOsobyTurnieju(id), getGrupy(id), getAreny(id), getMecze(id),
      // Bez migracji 176 tabela nie istnieje: terminarz działa dalej bez nazw przerw.
      getPrzerwy(id).catch(() => [] as TurniejPrzerwa[]),
      getBlikTurnieju(id).catch(() => null),
    ]);
    setTurniej(t);
    setDruzyny(d);
    setOsoby(o);
    setGrupy(g);
    setAreny(a);
    setMecze(m);
    setPrzerwy(pr);
    if (t && maWpisowe(t)) {
      setBlikTelefon(tel);
      setBlikWpis(tel ? formatBlikPhone(tel) : '');
    }
  };

  useEffect(() => {
    let aktualne = true;
    if (!zPamieciPanelu()) setLadowanie(true);
    const przed = JSON.stringify(zPamieci<Turniej | null>(K.turniej(id)) ?? null);
    wczytaj()
      .then(() => {
        // Pola „Ustawień” są niekontrolowane: gdy panel wszedł z pamięci,
        // a w bazie turniej wygląda już inaczej (zmiana z drugiego telefonu),
        // nowy klucz rysuje je od nowa z bazy. Tylko bez szkicu w toku.
        const po = JSON.stringify(zPamieci<Turniej | null>(K.turniej(id)) ?? null);
        if (aktualne && po !== przed && !maSzkicRef.current) setWersjaUstawien((v) => v + 1);
      })
      .catch(() => undefined)
      .finally(() => { if (aktualne) setLadowanie(false); });
    return () => { aktualne = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const uprawnienia = useMemo(
    () => (turniej ? uprawnieniaTurnieju(turniej, osoby.find((o) => o.userId === user?.id) ?? null, user?.id, jestAdmin) : null),
    [turniej, osoby, user, jestAdmin],
  );
  // PROWADZĄCY MECZE (2026-11-25, migracja 185): obsługuje stolik, czyli
  // start, zegar, gole, kartki i wynik. Widzi tylko terminarz z centrum
  // dowodzenia, bez ustawień, drużyn, godzin, przerw i końca turnieju.
  const tylkoProwadzi = !!uprawnienia?.mozeProwadzic && !uprawnienia.mozeEdytowac;
  // STATYSTYKI (migracja 215, 2026-12-15): ile osób oglądało turniej i skąd
  // przyszli. Zakładka pojawia się dopiero, gdy admin udostępni statystyki
  // tego turnieju; liczby dopiero się zbierają i chcemy je omawiać
  // z organizatorem, a nie wrzucać wszystkim naraz.
  const [statystykiUdostepnione, setStatystykiUdostepnione] = useState(false);
  const idTurnieju = turniej?.id;
  useEffect(() => {
    if (!idTurnieju || !user) return;
    let aktualne = true;
    void czyStatystykiUdostepnione(idTurnieju).then((v) => { if (aktualne) setStatystykiUdostepnione(v); });
    return () => { aktualne = false; };
  }, [idTurnieju, user]);
  const pokazStatystyki = !tylkoProwadzi && !!uprawnienia?.mozeEdytowac && (statystykiUdostepnione || jestAdmin);
  // Podzakładki „Edytuj”. Prowadzący mecze ich nie ma: widzi samo „Prowadź”
  // (a z prawem do składów także „Drużyny”).
  const zakladkiEdycji: PanelTab[] = !tylkoProwadzi
    ? ['ustawienia', 'terminarz', 'druzyny', 'wyglad', ...(pokazStatystyki ? ['statystyki' as const] : [])]
    : uprawnienia?.mozeZarzadzacDruzynami ? ['druzyny'] : [];
  const zakladka: PanelTab = zakladkaZAdresu === 'prowadz' || zakladkiEdycji.includes(zakladkaZAdresu)
    ? zakladkaZAdresu : 'prowadz';

  // Link do konkretnego miejsca panelu (`lib/miejsceWPanelu.ts`): sekcja
  // Ustawień otwiera się sama, kotwica przewija do elementu. „+ Dodaj drużynę”
  // ląduje z #dodaj-druzyne i kursorem w polu (`data-kursor`).
  const panelGotowy = !ladowanie && !!turniej;
  const sekcjaParam = searchParams.get('sekcja');
  useEffect(() => {
    if (!panelGotowy) return;
    if (zakladka === 'ustawienia' && czySekcja(sekcjaParam)) {
      setOtwarteSekcje((o) => new Set(o).add(sekcjaParam));
      przewinDo(`sekcja-${sekcjaParam}`);
    }
  }, [panelGotowy, zakladka, sekcjaParam]);
  useEffect(() => {
    if (panelGotowy && window.location.hash.length > 1) przewinDo(window.location.hash.slice(1));
  }, [panelGotowy]);

  if (authLoading || ladowanie) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <EkranLadowania />
      </div>
    );
  }

  if (!user) {
    if (typeof window !== 'undefined') window.location.href = `/logowanie?next=${encodeURIComponent(`/${sekcjaUrl}/${id}/panel`)}`;
    return null;
  }

  if (!turniej) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <div className="flex-1 py-24 text-center text-sm text-slate-500">Nie znaleziono turnieju.</div>
      </div>
    );
  }

  // Liga mówi „liga”, nie „turniej” (2026-12-11, `lib/rodzajTurnieju.ts`).
  const slowo = slowoTurnieju(turniej);
  const liga = czyLiga(turniej);

  if (!uprawnienia?.mozeEdytowac && !uprawnienia?.mozeZarzadzacDruzynami && !uprawnienia?.mozeProwadzic) {
    return (
      <div className="flex min-h-screen flex-col bg-canvas">
        <Header />
        <main className="mx-auto w-full max-w-lg flex-1 px-4 py-16 text-center">
          <p className="font-medium text-ink">Ten panel jest dla organizatora {slowo.dopelniacz}</p>
          <Link prefetch={false} href={`/${sekcjaUrl}/${id}`} className="mt-3 inline-block text-sm text-primary-600">Wróć do {slowo.dopelniacz}</Link>
        </main>
      </div>
    );
  }

  // Galeria, sponsorzy (migracja `159`) i prośba o inny wygląd (migracja
  // `162`) — w Ustawieniach, NIE jako osobna zakładka panelu: sześć nie
  // mieści się w szerokości telefonu (lekcja z 2026-09-17 na stronie
  // turnieju).
  const sekcjeMediow = (
    <>
      <PanelGaleria turniejId={id} userId={user.id} potwierdz={potwierdz} />
      <PanelSponsorzy turniejId={id} potwierdz={potwierdz} />
      <PanelProsbaOWyglad turniejId={id} />
    </>
  );

  /**
   * Każdy zapis ustawień kończy się komunikatem, sukcesem albo błędem.
   * Do 2026-11-08 pola zapisywały się po wyjściu z nich bez żadnego sygnału,
   * a błąd (np. CHECK w bazie) ginął w konsoli: organizator nie wiedział,
   * czy zmiana poszła.
   */
  const zapiszUstawienie = async (dane: Partial<TurniejCreate>) => {
    try {
      await updateTurniej(id, dane);
      await wczytaj();
      toast('Zapisano');
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać zmiany', 'error');
      return false;
    }
  };
  /** Zmiana pola w szkicu; powrót do wartości z bazy zdejmuje ją ze szkicu. */
  const ustawWSzkicu = <K extends keyof TurniejCreate>(klucz: K, wartosc: TurniejCreate[K], zBazy: TurniejCreate[K]) => {
    setSzkic((s) => {
      const nowy = { ...s };
      const rowne = typeof wartosc === 'string' && typeof zBazy === 'string'
        ? wartosc.trim() === zBazy.trim()
        : wartosc === zBazy;
      if (rowne) delete nowy[klucz]; else nowy[klucz] = wartosc;
      return nowy;
    });
  };

  const zasadyTurnieju: WartosciZasad = {
    czasMeczuMin: turniej.czasMeczuMin,
    czasMeczuPucharMin: turniej.czasMeczuPucharMin ?? null,
    przerwaMin: turniej.przerwaMin,
    punktyZaWygrana: turniej.punktyZaWygrana,
    punktyZaRemis: turniej.punktyZaRemis,
    awansujeZGrupy: turniej.awansujeZGrupy,
    meczeOMiejsca: turniej.meczeOMiejsca,
    miejscaDoGry: turniej.miejscaDoGry ?? null,
    meczO3Miejsce: turniej.meczO3Miejsce,
    meczWPolowach: turniej.meczWPolowach,
    bezWynikow: turniej.bezWynikow,
    wynikiOdKapitanow: turniej.wynikiOdKapitanow,
    skladUkryty: turniej.skladUkryty,
    trybMeczow: turniej.trybMeczow,
    liczbaSetow: turniej.liczbaSetow,
    wszystkieSety: turniej.wszystkieSety,
    setDoPunktow: turniej.setDoPunktow,
  };

  const zmianyZasad = (): Partial<WartosciZasad> => {
    if (!zasadyEdycja) return {};
    const wynik: Partial<WartosciZasad> = {};
    for (const k of Object.keys(zasadyEdycja) as (keyof WartosciZasad)[]) {
      if (!taSamaZasada(zasadyEdycja[k], zasadyTurnieju[k])) Object.assign(wynik, { [k]: zasadyEdycja[k] });
    }
    return wynik;
  };

  const odrzucSzkic = () => {
    setSzkic({});
    setSzkicAren({});
    setZasadyEdycja(null);
    setWersjaUstawien((v) => v + 1);
  };

  const zapiszSzkic = async () => {
    const dane: Partial<TurniejCreate> = { ...szkic, ...zmianyZasad() };
    // Osobny czas pucharu żyje tylko w „grupy + puchar” (221). Po zmianie
    // formatu na inny zdejmujemy go, inaczej drabinka samego pucharu grałaby
    // czasem, którego panel już nie pokazuje.
    if ((dane.format ?? turniej.format) !== 'grupy_puchar' && turniej.czasMeczuPucharMin) dane.czasMeczuPucharMin = null;
    if (dane.maxDruzyn !== undefined) dane.maxDruzyn = Math.min(64, Math.max(2, Number(dane.maxDruzyn) || 2));
    // Minimalny skład wypadł z modułu; wysyłamy 1, żeby CHECK `min <= max`
    // (145) nie odrzucił małego składu w starym turnieju.
    if (dane.maxZawodnikow !== undefined) {
      dane.maxZawodnikow = Math.min(40, Math.max(1, Number(dane.maxZawodnikow) || 1));
      dane.minZawodnikow = 1;
    }
    if (dane.wpisoweGrosze !== undefined) dane.wpisoweGrosze = Math.max(0, Math.round(Number(dane.wpisoweGrosze) || 0));
    if (dane.dataStartu === '') delete dane.dataStartu;
    if (dane.godzinaStartu === '') delete dane.godzinaStartu;
    // The database refuses it too (145), but with a raw constraint name.
    const koniec = dane.dataKonca ?? turniej.dataKonca;
    if (koniec && koniec < (dane.dataStartu ?? turniej.dataStartu)) {
      toast('Ostatni dzień nie może być przed datą startu', 'error');
      return;
    }
    const zmianyAren = Object.entries(szkicAren).filter(([, n]) => n.trim().length > 0);
    setZapisujeUstawienia(true);
    try {
      if (Object.keys(dane).length > 0) await updateTurniej(id, dane);
      for (const [arenaId, nazwa] of zmianyAren) await zmienNazweAreny(arenaId, nazwa.trim());
      setSzkic({});
      setSzkicAren({});
      setZasadyEdycja(null);
      await wczytaj();
      toast('Zapisano zmiany');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać zmian', 'error');
    } finally {
      setZapisujeUstawienia(false);
    }
  };

  /** Zakładka panelu i element na niej: przyciski „najpierw zrób to” prowadzą prosto tam. */
  const naMiejsce = (tab: PanelTab, kotwica?: string, sekcja?: SekcjaUstawien) => {
    naZakladke(sekcja ? `${tab}&sekcja=${sekcja}` : tab);
    if (kotwica) przewinDo(kotwica);
  };
  const przelaczSekcje = (k: SekcjaUstawien) => setOtwarteSekcje((o) => {
    const n = new Set(o);
    if (n.has(k)) n.delete(k); else n.add(k);
    return n;
  });

  const kopiuj = async (tekst: string, etykieta = 'Link') => {
    try { await navigator.clipboard.writeText(tekst); toast(`${etykieta} skopiowany`); }
    catch { toast('Nie udało się skopiować', 'error'); }
  };

  const przyjmij = async (d: TurniejDruzyna, status: TurniejDruzyna['status']) => {
    try { await setStatusDruzyny(d.id, status); await wczytaj(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się zapisać', 'error'); }
  };

  const dodajRecznie = async () => {
    if (nowaNazwa.trim().length < 2) return;
    try {
      const druzynaId = await dodajDruzyneRecznie(id, nowaNazwa);
      setNowaNazwa('');
      await wczytaj();
      const kod = await getKodDruzyny(druzynaId).catch(() => null);
      if (kod) setDodanaDruzyna({ nazwa: nowaNazwa.trim(), kod });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się dodać drużyny', 'error');
    }
  };

  const wyslijLinkDodanej = async () => {
    if (!dodanaDruzyna || !turniej) return;
    const link = `${window.location.origin}/t/${dodanaDruzyna.kod}`;
    const tekst = `Dołącz do drużyny ${dodanaDruzyna.nazwa} w turnieju ${turniej.nazwa}, ${etykietaTerminu(turniej.dataStartu, turniej.godzinaStartu)}`;
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: dodanaDruzyna.nazwa, text: tekst, url: link }); } catch { /* sheet cancelled */ }
      return;
    }
    void kopiuj(`${tekst}\n${link}`, 'Link drużyny');
  };

  const usunDruzyneZTurnieju = async (d: TurniejDruzyna) => {
    const wynik = await potwierdz({
      tytul: `Usunąć drużynę ${d.nazwa}?`,
      konsekwencje: [`Zniknie ${odmienZawodnikow(d.liczbaZawodnikow ?? 0)}`, 'Link drużyny przestanie działać', 'Tego nie da się cofnąć'],
      potwierdzLabel: 'Usuń drużynę',
      wariant: 'destrukcyjny',
    });
    if (wynik !== 'tak') return;
    try { await usunDruzyne(d.id); await wczytaj(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się usunąć drużyny', 'error'); }
  };

  const pobierzKontaktyCsv = async () => {
    try {
      const kontakty = await getKontakty(id);
      const blob = new Blob([toCsv(kontakty)], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `kontakty-${turniej.nazwa}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się pobrać kontaktów', 'error');
    }
  };

  const przelaczOplacone = async (d: TurniejDruzyna) => {
    try {
      await setWpisowe(d.id, !d.wpisoweOplaconeAt);
      await wczytaj();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać wpisowego', 'error');
    }
  };

  const zapiszBlikAkcja = async () => {
    try {
      await ustawBlikTurnieju(id, blikPhoneDigits(blikWpis));
      setBlikTelefon(blikPhoneDigits(blikWpis));
      toast('Numer BLIK zapisany');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać numeru BLIK', 'error');
    }
  };

  const zamknijLubOtworzZapisy = async () => {
    const nowyStatus = turniej.status === 'zamkniete_zapisy' ? 'zapisy' : 'zamkniete_zapisy';
    try { await setStatusTurnieju(id, nowyStatus); await wczytaj(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się zmienić stanu zapisów', 'error'); }
  };

  const odwolaj = async () => {
    const wynik = await potwierdz({
      tytul: `Odwołać ${slowo.biernik}?`,
      konsekwencje: ['Wszyscy zawodnicy dostaną powiadomienie', liga ? 'Liga zostaje w aplikacji jako odwołana' : 'Turniej zostaje w aplikacji jako odwołany'],
      potwierdzLabel: `Odwołaj ${slowo.biernik}`,
      wariant: 'destrukcyjny',
      wpiszAby: turniej.nazwa,
    });
    if (wynik !== 'tak') return;
    try { await setStatusTurnieju(id, 'odwolany'); await wczytaj(); toast(liga ? 'Liga odwołana' : 'Turniej odwołany'); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się odwołać turnieju', 'error'); }
  };

  const usunTurniej = async () => {
    const wynik = await potwierdz({
      tytul: `Usunąć ${slowo.biernik}?`,
      konsekwencje: [
        `${plural(druzyny.length, 'Zniknie', 'Znikną', 'Zniknie')} ${withCount(druzyny.length, 'drużyna', 'drużyny', 'drużyn')} i cały skład`,
        `Linki do ${slowo.dopelniacz} i drużyn przestaną działać`,
        'Tego nie da się cofnąć',
      ],
      potwierdzLabel: `Usuń ${slowo.biernik}`,
      wariant: 'destrukcyjny',
      wpiszAby: turniej.nazwa,
    });
    if (wynik !== 'tak') return;
    try { await deleteTurniej(id); toast('Turniej usunięty'); router.push('/turnieje'); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się usunąć turnieju', 'error'); }
  };

  const czekajace = druzyny.filter((d) => d.status === 'zgloszona');
  const wTurnieju = druzyny.filter((d) => d.status === 'przyjeta');
  // Rozegrany mecz zamyka drogę do układania terminarza od nowa: baza broni
  // wyniku (`zapisz_terminarz` odmawia), więc interfejs ma tego nie proponować.
  // Wolny los się nie liczy (migracja 171): wstawia go sam generator, nikt
  // w nim nie zagrał, a liczony dawał „Rozegrano już 2 mecze" przed startem.
  const rozegranych = mecze.filter(
    (m) => (m.status === 'zakonczony' || m.status === 'walkower' || m.status === 'trwa') && !czyWolnyLos(m),
  ).length;
  const rezerwa = druzyny.filter((d) => d.status === 'rezerwa');
  const zKapitanem = wTurnieju.filter((d) => d.kapitanId).length;

  const potrzebujeGrup = turniej.format === 'grupy_puchar' || turniej.format === 'grupy_finalowa';
  // Grupa finałowa (175) powstaje sama przy generowaniu terminarza i nie ma
  // przypisanych drużyn, więc nie pokazuje się w losowaniu ani przy wyborze.
  const grupyZwykle = grupy.filter((g) => !g.finalowa);
  // Grupy, w których jest remis do rozstrzygnięcia albo kolejność już ustalona
  // ręcznie (179). Tylko z rozegranym meczem: pusta tabela to nie remis.
  const tabeleDoRozstrzygniecia = tabeleGrupTurnieju(grupy, druzyny, mecze, {
    punktyZaWygrana: turniej.punktyZaWygrana, punktyZaRemis: turniej.punktyZaRemis,
  }).filter(({ grupa, wiersze }) => wiersze.some((w) => w.mecze > 0)
    && (!!grupa.kolejnoscReczna || maRemisWTabeli(wiersze)));
  const grupyPoId = new Map(grupy.map((g) => [g.id, g]));
  // The generator does not know play-off groups yet: running it would drop
  // them from the schedule without a word (2026-12-28).
  const maBaraze = grupy.some((g) => czyBaraz(g.nazwa));
  const liczbaGrupDomyslna = liczbaGrupDoLosowania(turniej.liczbaGrup, wTurnieju.length);

  /** Przeniesienie drużyny do innej grupy po losowaniu (2026-11-08). */
  const przeniesDoGrupy = async (druzyna: TurniejDruzyna, grupaId: string) => {
    if (druzyna.grupaId === grupaId) return;
    try {
      await ustawGrupeDruzyny(druzyna.id, grupaId);
      setPodglad(null);
      await wczytaj();
      const g = grupy.find((x) => x.id === grupaId);
      toast(`${druzyna.nazwa} w grupie ${g?.nazwa ?? ''}`.trim());
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się przenieść drużyny', 'error');
    }
  };

  const losujGrupy = async (bezLosowania = false) => {
    if (maBaraze) { toast(BARAZE_BEZ_AUTOMATU, 'error'); return; }
    const n = liczbaGrupWybor ?? liczbaGrupDomyslna;
    if (grupy.length > 0) {
      const wynik = await potwierdz({
        tytul: bezLosowania ? 'Ułożyć grupy od nowa?' : 'Wylosować grupy jeszcze raz?',
        konsekwencje: ['Obecny podział na grupy zniknie', 'Wygenerowany wcześniej terminarz trzeba będzie zrobić od nowa'],
        potwierdzLabel: bezLosowania ? 'Ułóż od nowa' : 'Losuj ponownie',
      });
      if (wynik !== 'tak') return;
    }
    try {
      for (const g of grupy) await usunGrupe(g.id);
      // „Ustaw ręcznie" dzieli drużyny po kolei (bez losowania), a resztę
      // organizator przestawia wyborem grupy przy każdej drużynie.
      const podzial = bezLosowania
        ? Array.from({ length: Math.max(1, n) }, (_, i) => wTurnieju.filter((_, k) => k % Math.max(1, n) === i))
        : rozlosujGrupy(wTurnieju, n);
      for (let i = 0; i < podzial.length; i++) {
        const g = await dodajGrupe(id, LITERY_GRUP[i] ?? `G${i + 1}`);
        await Promise.all(podzial[i].map((d) => ustawGrupeDruzyny(d.id, g.id)));
      }
      setPodglad(null);
      await wczytaj();
      toast(bezLosowania ? 'Grupy utworzone, przestaw drużyny niżej' : 'Grupy wylosowane');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się wylosować grup', 'error');
    }
  };

  /** Mecze do rozegrania, jeszcze bez godzin. Bez zapisu do bazy, więc służy
   *  też do szacunku godziny końca, zanim cokolwiek powstanie. */
  const zbudujPule = (finalowaId: string): NowyMecz[] => {
    let nowe: NowyMecz[];
    if (turniej.format === 'liga') {
      nowe = meczeKazdyZKazdym(wTurnieju.map((d) => d.id), { startNumer: 1 });
    } else if (turniej.format === 'puchar') {
      const losowe = rozlosujGrupy(wTurnieju.map((d) => d.id), 1)[0];
      nowe = zbudujDrabinke(losowe, { startNumer: 1, meczO3Miejsce: turniej.meczO3Miejsce });
    } else {
      let numer = 1;
      const fazaGrupowa = grupyZwykle.flatMap((g) => {
        const wGrupie = wTurnieju.filter((d) => d.grupaId === g.id).map((d) => d.id);
        const czesc = meczeKazdyZKazdym(wGrupie, { startNumer: numer, grupaId: g.id });
        numer += czesc.length;
        return czesc;
      });
      // FAZA PO GRUPACH POWSTAJE OD RAZU (175). Do 2026-11-18 terminarz
      // „grupy → puchar" kończył się na grupach, a drabinkę trzeba było
      // dopisywać ręcznie (audyt 5, N1). Dziś mecze kolejnej fazy stoją
      // w terminarzu z podpisem „Zwycięzca A", a drużyny wpisuje baza, gdy
      // grupa rozegra ostatni mecz.
      const najmniejszaGrupa = Math.min(
        ...grupyZwykle.map((g) => wTurnieju.filter((d) => d.grupaId === g.id).length),
      );
      const awansuje = Math.max(1, Math.min(turniej.awansujeZGrupy, najmniejszaGrupa));
      const opcjeFazy = {
        startNumer: numer,
        startKolejka: Math.max(0, ...fazaGrupowa.map((m) => m.kolejka ?? 1)) + 1,
        awansuje,
        meczO3Miejsce: turniej.meczO3Miejsce,
      };
      let dalej: NowyMecz[] = [];
      if (grupyZwykle.length * awansuje >= 2) {
        if (turniej.format === 'grupy_finalowa') {
          dalej = grupaFinalowaZGrup(grupyZwykle, finalowaId, opcjeFazy);
        } else {
          // Mecze o miejsca (227) idą przed drabinką, w osobnej kolejce.
          const oMiejsca = turniej.meczeOMiejsca
            ? meczeOMiejscaZGrup(grupyZwykle, { startNumer: numer, kolejka: opcjeFazy.startKolejka, awansuje, najmniejszaGrupa, miejsca: turniej.miejscaDoGry })
            : [];
          dalej = [...oMiejsca, ...drabinkaZGrup(grupyZwykle, {
            ...opcjeFazy,
            startNumer: numer + oMiejsca.length,
            startKolejka: opcjeFazy.startKolejka + (oMiejsca.length > 0 ? 1 : 0),
          })];
        }
      }
      nowe = [...fazaGrupowa, ...dalej];
    }
    return nowe;
  };

  const wybor = wyborUkladania ?? domyslnyWybor(turniej);
  const druzynyDoUkladania = wTurnieju.map((d) => ({ id: d.id, nazwa: d.nazwa, grupaId: potrzebujeGrup ? d.grupaId : undefined }));
  const opcjeUkladania = (w: WyborUkladania) => opcjeZWyboru(w, turniej, areny.map((a) => a.id), przerwy, druzynyDoUkladania);

  const generujPodglad = async () => {
    if (maBaraze) { toast(BARAZE_BEZ_AUTOMATU, 'error'); return; }
    if (wTurnieju.length < 2) { toast('Potrzeba co najmniej 2 przyjętych drużyn', 'error'); return; }
    if (potrzebujeGrup && grupyZwykle.length === 0) { toast('Najpierw wylosuj grupy', 'error'); naMiejsce('druzyny', 'grupy'); return; }
    try {
      let finalowa = grupy.find((g) => g.finalowa);
      if (turniej.format === 'grupy_finalowa' && !finalowa) {
        const zajete = new Set(grupyZwykle.map((g) => g.nazwa));
        finalowa = await dodajGrupe(id, zajete.has('F') ? 'Finałowa' : 'F', true);
        setGrupy((g) => [...g, finalowa!]);
      }
      if (turniej.format === 'grupy_puchar' && turniej.meczeOMiejsca && grupyZwykle.length !== 2) {
        toast('Mecze o dalsze miejsca układamy tylko przy dwóch grupach, więc tym razem ich nie ma.', 'error');
      }
      const nowe = zbudujPule(finalowa?.id ?? '');
      wariantUkladu.current = 0;
      setPula(nowe);
      setSzkicPodgladu(null);
      setPodglad(ulozTerminarz(nowe, opcjeUkladania(wybor)));
      setUkladaOdNowa(false);
      przewinDo('terminarz');
    } catch (e) {
      // CISZA JEST TU NAJGORSZĄ ODPOWIEDZIĄ. Generator rzucał wyjątek wewnątrz
      // obsługi kliknięcia (nieprawidłowa godzina startu dawała `RangeError:
      // Invalid time value`), więc organizator klikał główny przycisk panelu
      // i nie działo się NIC: ani terminarz, ani komunikat. To jest moment,
      // w którym wraca do Excela.
      toast(e instanceof Error ? e.message : 'Nie udało się ułożyć terminarza.', 'error');
    }
  };

  /** Zmiana ustawień nad podglądem układa mecze od nowa. */
  const zmienWyborUkladania = (w: WyborUkladania) => {
    setWyborUkladania(w);
    if (!podglad) return;
    setSzkicPodgladu(null);
    setPodglad(ulozTerminarz(pula, { ...opcjeUkladania(w), wariant: wariantUkladu.current }));
  };

  /** Następny układ. Poprzedni zostaje pod „Cofnij”. Sam puchar losuje pary. */
  const ulozInaczej = () => {
    if (!podglad) return;
    const nowaPula = turniej.format === 'puchar' ? zbudujPule('') : pula;
    setPula(nowaPula);
    const obecny = szkicPodgladu?.robocze ?? { mecze: podglad, przerwy };
    const odcisk = (m: readonly NowyMecz[]) => [...m].sort((a, b) => a.numer - b.numer)
      .map((x) => `${x.druzynaAId}-${x.druzynaBId}-${x.arenaId}`).join();
    // Dwa warianty potrafią wyjść takie same, a przycisk, po którym nic się nie
    // zmienia, wygląda na zepsuty.
    let nowe: NowyMecz[] = [];
    for (let proba = 0; proba < 6; proba++) {
      wariantUkladu.current += 1;
      nowe = ulozTerminarz(nowaPula, { ...opcjeUkladania(wybor), wariant: wariantUkladu.current });
      if (odcisk(nowe) !== odcisk(obecny.mecze)) break;
    }
    if (odcisk(nowe) === odcisk(obecny.mecze)) { toast('Przy tych ustawieniach to jedyny sensowny układ. Zmień ustawienia albo przestaw mecze ręcznie.'); return; }
    setSzkicPodgladu({
      robocze: { mecze: nowe, przerwy },
      historia: [...(szkicPodgladu?.historia ?? []), obecny].slice(-50),
    });
  };

  const rozpocznijGenerowanie = async () => {
    if (mecze.length === 0) { await generujPodglad(); return; }
    const wynik = await potwierdz({
      tytul: 'Wygenerować terminarz jeszcze raz?',
      // Cała treść ostrzeżenia jest TU, nie przy przycisku (2026-12-24).
      konsekwencje: [
        `Obecny terminarz (${withCount(mecze.length, 'mecz', 'mecze', 'meczów')}) zastąpi nowy, a godziny zmienione ręcznie przepadną`,
        ...(przerwy.length > 0 ? ['Twoje przerwy zostaną o swoich godzinach, a mecze ułożą się wokół nich'] : []),
        'Najpierw wybierzesz sposób i zobaczysz podgląd. Nic się nie zmieni, dopóki nie klikniesz „Zapisz terminarz”',
      ],
      potwierdzLabel: 'Dalej',
    });
    if (wynik !== 'tak') return;
    setUkladaOdNowa(true);
    przewinDo('terminarz');
  };

  const zapiszPodgladTerminarza = async (ulozone: NowyMecz[], zmienionePrzerwy: TurniejPrzerwa[]) => {
    try {
      const czasy = {
        ...(wybor.czasMeczuMin !== turniej.czasMeczuMin ? { czasMeczuMin: wybor.czasMeczuMin } : {}),
        ...(wybor.przerwaMin !== turniej.przerwaMin ? { przerwaMin: wybor.przerwaMin } : {}),
        ...(wybor.czasMeczuPucharMin !== turniej.czasMeczuPucharMin ? { czasMeczuPucharMin: wybor.czasMeczuPucharMin } : {}),
      };
      if (Object.keys(czasy).length > 0) await updateTurniej(id, czasy);
      await zapiszTerminarz(id, ulozone);
      for (const p of zmienionePrzerwy) await zmienPrzerwe(p.id, { nazwa: p.nazwa, opis: p.opis, odAt: p.odAt, doAt: p.doAt });
      setPodglad(null);
      await wczytaj();
      toast('Terminarz zapisany');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać terminarza', 'error');
      throw e;
    }
  };

  const zapiszUklad: React.ComponentProps<typeof EdytorTerminarza<TurniejMecz>>['onZapisz'] = async (u) => {
    try {
      const zmiany = zmianyUkladu(mecze, u.mecze);
      await zapiszKolejnoscMeczow(id, { mecze: zmiany, przerwy: u.zmienionePrzerwy, powiadom: u.powiadom });
      await wczytaj();
      toast(`Zapisano nową kolejność (${withCount(zmiany.length, 'mecz', 'mecze', 'meczów')})`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać kolejności', 'error');
      throw e;
    }
  };

  const meczePoTerminie = [...mecze].sort(porownajTermin);

  const zapiszPrzerwe = async () => {
    if (!przerwaEdycja) return;
    const { nazwa, od, do: doGodz, opis } = przerwaEdycja;
    if (!nazwa.trim()) { toast('Nazwij przerwę, np. „Konkurs” albo „Dekoracja”', 'error'); return; }
    if (!od || !doGodz || doGodz <= od) { toast('Koniec przerwy musi być po jej początku', 'error'); return; }
    // Dzień: ten sam co dotąd przy edycji, dzień turnieju przy nowej przerwie.
    const istniejaca = przerwaEdycja.id ? przerwy.find((p) => p.id === przerwaEdycja.id) : undefined;
    const dzien = istniejaca ? chwilaWPolsce(istniejaca.odAt).data : turniej.dataStartu;
    const dane = {
      nazwa,
      opis,
      odAt: instantZCzasuPolskiego(dzien, od),
      doAt: instantZCzasuPolskiego(dzien, doGodz),
    };
    // PRZERWA NA MECZACH (2026-11-21): nie blokujemy, pytamy. Organizator
    // czasem świadomie gra obok przerwy na drugiej arenie; częściej pomylił
    // godzinę albo chce, żeby mecze poszły po przerwie.
    const kolizje = meczeNachodzaceNaPrzerwe(mecze, dane.odAt, dane.doAt, turniej);
    let przesun: { id: string; zaplanowanyAt: string }[] = [];
    if (kolizje.length > 0) {
      const numery = [...kolizje].sort((a, b) => a.numer - b.numer).map((m) => `M${m.numer}`).join(', ');
      const wynik = await potwierdz({
        tytul: 'Przerwa nachodzi na mecze',
        konsekwencje: [
          `${od}–${doGodz} pokrywa się z: ${numery}`,
          '„Przesuń mecze”: te mecze i wszystkie po nich zaczną się po przerwie, odstępy zostają',
        ],
        potwierdzLabel: 'Przesuń mecze',
        akcjaDodatkowaLabel: 'Zapisz bez przesuwania',
        anulujLabel: 'Popraw godziny',
      });
      if (wynik === 'nie') return;
      if (wynik === 'tak') przesun = przesuniecieZaPrzerwe(mecze, dane.odAt, dane.doAt, turniej);
    }
    try {
      if (przerwaEdycja.id) await zmienPrzerwe(przerwaEdycja.id, dane);
      else await dodajPrzerwe(id, dane);
      for (const z of przesun) await updateMecz(z.id, { zaplanowanyAt: z.zaplanowanyAt });
      setPrzerwaEdycja(null);
      setPrzerwy(await getPrzerwy(id));
      if (przesun.length > 0) await wczytaj();
      toast(przesun.length > 0
        ? `Przerwa zapisana, przesunięto ${withCount(przesun.length, 'mecz', 'mecze', 'meczów')}`
        : 'Przerwa zapisana');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać przerwy', 'error');
    }
  };
  const usunPrzerweAkcja = async (przerwaId: string) => {
    try {
      await usunPrzerwe(przerwaId);
      setPrzerwaEdycja(null);
      setPrzerwy(await getPrzerwy(id));
      toast('Przerwa usunięta');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się usunąć przerwy', 'error');
    }
  };

  const mozeGenerowac = wTurnieju.length >= 2 && !(potrzebujeGrup && grupyZwykle.length === 0);

  // Czego brakuje, żeby dało się ułożyć terminarz, z drogą do tego miejsca.
  const brakiDoTerminarza = () => (
    <>
      {wTurnieju.length < 2 && (
        <button type="button" onClick={() => naMiejsce('druzyny', 'dodaj-druzyne')} className="flex min-h-[44px] items-center gap-1 text-left text-sm font-medium text-primary-600">
          Najpierw dodaj drużyny: potrzebne co najmniej 2, masz {wTurnieju.length} <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      )}
      {wTurnieju.length >= 2 && potrzebujeGrup && grupyZwykle.length === 0 && (
        <button type="button" onClick={() => naMiejsce('druzyny', 'grupy')} className="flex min-h-[44px] items-center gap-1 text-left text-sm font-medium text-primary-600">
          Najpierw podziel drużyny na grupy <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      )}
      {wTurnieju.length >= 2 && areny.length === 0 && (
        <button type="button" onClick={() => naMiejsce('ustawienia', undefined, 'boiska')} className="flex min-h-[44px] items-center gap-1 text-left text-sm font-medium text-primary-600">
          Dodaj boisko, na którym gracie <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      )}
    </>
  );

  // Losowanie pucharu nie zmienia liczby meczów, więc do szacunku wystarczy
  // jedna pula na zestaw drużyn: bez tego każde przerysowanie losowałoby od nowa.
  const pulaDoSzacunku = () => {
    const klucz = [turniej.format, turniej.meczO3Miejsce, turniej.meczeOMiejsca, turniej.miejscaDoGry, turniej.awansujeZGrupy,
      ...wTurnieju.map((d) => `${d.id}:${d.grupaId ?? ''}`)].join('|');
    if (szacunekPuli.current?.klucz !== klucz) szacunekPuli.current = { klucz, mecze: zbudujPule('szacunek') };
    return szacunekPuli.current.mecze;
  };

  // Pierwsze układanie terminarza. Gdy terminarz już jest, „Wygeneruj od nowa”
  // stoi obok „Zmień godziny”, a skutki opisuje dopiero okno po kliknięciu.
  const sekcjaGenerowania = () => (
    <div className="space-y-1.5">
      {/* OPIS PRZED PRZYCISKIEM (2026-12-19): goły przycisk nie mówił, co się
          stanie i czy drużyny zobaczą to od razu. */}
      {mozeGenerowac && (
        <ul className="space-y-1 pb-1 text-sm text-slate-600 dark:text-slate-300" data-opis-generowania>
          {opisGenerowaniaTerminarza({ ...turniej, czasMeczuMin: wybor.czasMeczuMin, czasMeczuPucharMin: wybor.czasMeczuPucharMin, przerwaMin: wybor.przerwaMin }, {
            liczbaDruzyn: wTurnieju.length,
            liczbaGrup: grupyZwykle.length,
            liczbaAren: areny.length,
          }).map((z) => <li key={z}>{z}</li>)}
        </ul>
      )}
      {mozeGenerowac && (
        <div className="py-3">
          <UstawieniaUkladania
            turniej={turniej} grupy={grupyZwykle} druzyny={druzynyDoUkladania} arenyId={areny.map((a) => a.id)}
            przerwy={przerwy} szacunek={pulaDoSzacunku()} wartosc={wybor} onZmiana={zmienWyborUkladania}
          />
        </div>
      )}
      <div className="flex gap-2">
        <Button onClick={generujPodglad} disabled={!mozeGenerowac} className="flex-1 sm:flex-none">Wygeneruj terminarz</Button>
        {ukladaOdNowa && <Button variant="outline" onClick={() => setUkladaOdNowa(false)}>Anuluj</Button>}
      </div>
      {brakiDoTerminarza()}
    </div>
  );

  const formularzPrzerwy = () => przerwaEdycja && (
    <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5">
      <p className="text-sm font-semibold text-ink">{przerwaEdycja.id ? 'Edytuj przerwę' : 'Nowa przerwa'}</p>
      <div>
        <label htmlFor="przerwa-nazwa" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Nazwa</label>
        <input
          id="przerwa-nazwa"
          value={przerwaEdycja.nazwa}
          maxLength={60}
          placeholder="np. Konkurs obijania poprzeczki"
          onChange={(e) => setPrzerwaEdycja((p) => (p ? { ...p, nazwa: e.target.value } : p))}
          className={inputCls}
        />
      </div>
      {/* `min-w-0` + `appearance-none`: pole godziny w Safari ma własną
          minimalną szerokość i wychodziło poza kartę. */}
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="przerwa-od" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Od</label>
          <input id="przerwa-od" type="time" value={przerwaEdycja.od}
            onChange={(e) => setPrzerwaEdycja((p) => (p ? { ...p, od: e.target.value } : p))}
            className={`${inputCls} min-w-0 appearance-none`} />
        </div>
        <div className="min-w-0">
          <label htmlFor="przerwa-do" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Do</label>
          <input id="przerwa-do" type="time" value={przerwaEdycja.do}
            onChange={(e) => setPrzerwaEdycja((p) => (p ? { ...p, do: e.target.value } : p))}
            className={`${inputCls} min-w-0 appearance-none`} />
        </div>
      </div>
      <div>
        <label htmlFor="przerwa-opis" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">Opis (opcjonalnie)</label>
        <textarea
          id="przerwa-opis"
          rows={2}
          maxLength={300}
          value={przerwaEdycja.opis}
          placeholder="np. Grupa C: przyjazd do 12:25. A i B zostają do końca konkursu."
          onChange={(e) => setPrzerwaEdycja((p) => (p ? { ...p, opis: e.target.value } : p))}
          className={inputCls}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={zapiszPrzerwe}>Zapisz przerwę</Button>
        <Button size="sm" variant="outline" onClick={() => setPrzerwaEdycja(null)}>Anuluj</Button>
        {przerwaEdycja.id && (
          <button
            type="button"
            onClick={() => usunPrzerweAkcja(przerwaEdycja.id!)}
            className="ml-auto text-sm font-medium text-red-600"
          >
            Usuń przerwę
          </button>
        )}
      </div>
    </div>
  );

  const zacznijEdycjeGodzin = () => {
    const start: Record<string, string> = {};
    for (const m of mecze) {
      start[m.id] = m.zaplanowanyAt ? chwilaWPolsce(m.zaplanowanyAt).godzina.slice(0, 5) : '';
    }
    setGodzinyEdycja(start);
    setArenyEdycja(Object.fromEntries(mecze.map((m) => [m.id, m.arenaId ?? ''])));
  };

  const zapiszGodziny = async () => {
    if (!godzinyEdycja) return;
    // Dzień zostaje ten sam co dotąd (albo dzień turnieju, gdy mecz nie miał
    // godziny): turniej jednodniowy, a pole dnia przy każdym meczu byłoby
    // trzydzieści trzy razy tym samym pytaniem.
    const zmiany = mecze.flatMap((m) => {
      if (m.status !== 'zaplanowany' || czyWolnyLos(m)) return [];
      const zmiana: { id: string; zaplanowanyAt?: string; arenaId?: string } = { id: m.id };
      const godzina = godzinyEdycja[m.id];
      // Kilkudniowy turniej albo liga: mecz bez terminu nie dostaje dnia
      // startu z samej godziny (wylądowałby w pierwszej kolejce). Dzień
      // ustawia „Zmień termin” na stronie meczu (2026-12-11).
      const wieleDni = !!turniej.dataKonca && turniej.dataKonca > turniej.dataStartu;
      if (godzina && !(wieleDni && !m.zaplanowanyAt)) {
        const dzien = m.zaplanowanyAt ? chwilaWPolsce(m.zaplanowanyAt).data : turniej.dataStartu;
        const nowa = instantZCzasuPolskiego(dzien, godzina);
        if (!m.zaplanowanyAt || new Date(m.zaplanowanyAt).getTime() !== new Date(nowa).getTime()) {
          zmiana.zaplanowanyAt = nowa;
        }
      }
      const arena = arenyEdycja[m.id];
      if (arena && arena !== (m.arenaId ?? '')) zmiana.arenaId = arena;
      return zmiana.zaplanowanyAt || zmiana.arenaId ? [zmiana] : [];
    });
    if (zmiany.length === 0) { setGodzinyEdycja(null); return; }
    setZapisujeGodziny(true);
    try {
      for (const { id: meczId, ...z } of zmiany) await updateMecz(meczId, z);
      setGodzinyEdycja(null);
      await wczytaj();
      toast(`Zapisano zmiany (${withCount(zmiany.length, 'mecz', 'mecze', 'meczów')})`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać godzin', 'error');
      await wczytaj();
    } finally {
      setZapisujeGodziny(false);
    }
  };

  const zapiszRozstrzygniecie = async (grupaId: string, kolejnosc: string[] | null, komentarz: string) => {
    try {
      await ustawKolejnoscGrupy(grupaId, kolejnosc);
      await ustawKomentarzGrupy(grupaId, komentarz);
      setKolejnoscEdycja((k) => { const n = { ...k }; delete n[grupaId]; return n; });
      setKomentarzEdycja((k) => { const n = { ...k }; delete n[grupaId]; return n; });
      await wczytaj();
      toast(kolejnosc ? 'Kolejność zapisana' : 'Wróciła kolejność liczona');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać kolejności', 'error');
    }
  };

  const dodajWspolorganizatoraAkcja = async () => {
    try {
      const nazwa = await dodajOsobeTurnieju(id, emailWspolorganizatora, rolaNowejOsoby);
      setEmailWspolorganizatora('');
      await wczytaj();
      toast(rolaNowejOsoby === 'prowadzacy' ? `${nazwa} prowadzi mecze` : `${nazwa} jest współorganizatorem`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się dodać osoby', 'error');
    }
  };

  const usunWspolorganizatoraAkcja = async (userId: string, imie?: string) => {
    const wynik = await potwierdz({
      tytul: `Odebrać uprawnienia${imie ? `: ${imie}` : ''}?`,
      konsekwencje: ['Ta osoba przestanie widzieć panel turnieju'],
      potwierdzLabel: 'Odbierz',
      wariant: 'destrukcyjny',
    });
    if (wynik !== 'tak') return;
    try { await usunOsobeTurnieju(id, userId); await wczytaj(); toast('Uprawnienia odebrane'); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się odebrać uprawnień', 'error'); }
  };

  // ZAPROSZENIE MAILEM (192, 2026-11-27): Bojo wysyła maila z przyciskiem
  // „Dołącz jako …” na podany adres; działa też dla kogoś bez konta.
  const zaprosMailemAkcja = async () => {
    setWysylaMail(true);
    try {
      await zaprosOsobeMailem(id, rolaNowejOsoby, emailWspolorganizatora);
      toast(`Zaproszenie wysłane na ${emailWspolorganizatora.trim()}`);
      setEmailWspolorganizatora('');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się wysłać zaproszenia', 'error');
    } finally {
      setWysylaMail(false);
    }
  };

  // ZAPROSZENIE LINKIEM (189, 2026-11-27): dla kogoś bez konta albo gdy nie
  // znamy jego e-maila. Bojo nie wysyła maila: organizator dostaje gotową
  // wiadomość i wysyła ją sam (WhatsApp, SMS, własna poczta).
  const zaprosLinkiem = async () => {
    try {
      const kod = await utworzZaproszenieOsoby(id, rolaNowejOsoby);
      const tekst = tekstZaproszeniaOsoby({
        nazwaTurnieju: turniej?.nazwa ?? 'Turniej',
        zapraszajacy: user ? displayName(user) : 'Organizator',
        rola: rolaNowejOsoby,
        link: `${kanonicznyOrigin(window.location.origin)}/o/${kod}`,
      });
      setWiadomoscZaproszenia(tekst);
      try { await navigator.clipboard.writeText(tekst); toast('Wiadomość z linkiem skopiowana'); }
      catch { toast('Skopiuj wiadomość z pola poniżej'); }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się przygotować zaproszenia', 'error');
    }
  };

  const przekazOrganizacjeAkcja = async (userId: string, imie?: string) => {
    const kto = imie ?? 'współorganizator';
    const wynik = await potwierdz({
      tytul: `Przekazać organizację: ${kto}?`,
      konsekwencje: [
        `Na stronie turnieju będzie „Organizuje ${kto}”`,
        'Ty zostajesz współorganizatorem i dalej prowadzisz turniej',
        `Tylko ${kto} będzie mógł usunąć turniej i dodawać współorganizatorów`,
      ],
      potwierdzLabel: 'Przekaż',
    });
    if (wynik !== 'tak') return;
    try { await przekazOrganizacje(id, userId); await wczytaj(); toast(`Organizuje teraz ${kto}`); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się przekazać organizacji', 'error'); }
  };

  const dodajAreneAkcja = async () => {
    if (nowaArenaNazwa.trim().length < 1) return;
    try {
      await dodajArene(id, nowaArenaNazwa.trim(), areny.length + 1);
      setNowaArenaNazwa('');
      await wczytaj();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się dodać areny', 'error');
    }
  };

  const usunAreneAkcja = async (arenaId: string) => {
    try { await usunArene(arenaId); await wczytaj(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się usunąć areny', 'error'); }
  };


  // ── Pulpit ───────────────────────────────────────────────────────────────
  const brakiPrzedStartem = brakiWpisowego(turniej, druzyny, !!blikTelefon).filter((b) => b.stan !== 'gotowe');
  // STEROWANIE KLIKANIEM, NIE ZEGAREM (decyzja właściciela z 2026-11-08).
  // Godziny w terminarzu na amatorskim turnieju rozjeżdżają się od pierwszego
  // meczu, więc pulpit nie liczy już „opóźnienia". Turniej startuje, gdy
  // organizator kliknie „Rozpocznij turniej", a mecz kończy się, gdy ktoś
  // wpisze jego wynik.
  const postep = postepTurnieju(mecze);
  const mozeRozpoczac = mozeRozpoczacTurniej(turniej, mecze);

  const dniDoTurnieju = dniDoStartu(turniej.dataStartu, terazWPolsce().data);

  const rozpocznijTurniej = async () => {
    const wczesniej = dniDoTurnieju > 0;
    const wynik = await potwierdz({
      // Przycisk startu jest widoczny od ułożenia terminarza, czyli czasem
      // dwa miesiące wcześniej. Pomyłka zamykała zapisy i nie było odwrotu.
      tytul: wczesniej ? `${slowo.Mianownik} jest ${zaIleDni(dniDoTurnieju)}. Zacząć dziś?` : `Rozpocząć ${slowo.biernik}?`,
      konsekwencje: [
        'Zapisy zostaną zamknięte',
        'Od teraz wpisujesz wyniki meczów',
        'Zawodnicy z kontami dostaną powiadomienie przed swoim kolejnym meczem',
        ...(wczesniej ? ['Dopóki żaden mecz nie ruszył, start da się cofnąć'] : []),
      ],
      potwierdzLabel: wczesniej ? 'Tak, zaczynamy dziś' : `Rozpocznij ${slowo.biernik}`,
    });
    if (wynik !== 'tak') return;
    try { await setStatusTurnieju(id, 'trwa'); await wczytaj(); toast(liga ? 'Liga rozpoczęta' : 'Turniej rozpoczęty'); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się rozpocząć turnieju', 'error'); }
  };

  const cofnijStart = async () => {
    const otwarte = wTurnieju.length < turniej.maxDruzyn && dniDoTurnieju >= 0;
    const wynik = await potwierdz({
      tytul: 'Cofnąć start?',
      konsekwencje: [
        `${slowo.Mianownik} wróci do przygotowań, drużyny i terminarz zostają bez zmian`,
        otwarte ? 'Zapisy znów będą otwarte' : 'Zapisy zostaną zamknięte',
      ],
      potwierdzLabel: 'Cofnij start',
    });
    if (wynik !== 'tak') return;
    try { await setStatusTurnieju(id, otwarte ? 'zapisy' : 'zamkniete_zapisy'); await wczytaj(); toast('Start cofnięty'); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się cofnąć startu', 'error'); }
  };

  const proba = czyTurniejProbny(turniej);

  // START A PIERWSZY MECZ (audyt 6, P-9). Od #463 godzinę startu da się
  // zmienić w Ustawieniach bez przeliczenia terminarza, więc nagłówek mówi
  // jedno, a pierwszy mecz drugie. Nie poprawiamy tego po cichu: organizator
  // wybiera, która godzina jest prawdziwa.
  const pierwszyMecz = mecze
    .filter((m) => m.zaplanowanyAt && m.status === 'zaplanowany')
    .sort((a, b) => a.zaplanowanyAt!.localeCompare(b.zaplanowanyAt!))[0];
  const pierwszyMeczPl = pierwszyMecz?.zaplanowanyAt ? chwilaWPolsce(pierwszyMecz.zaplanowanyAt) : null;
  const startNieZgadzaSie = !!pierwszyMeczPl && turniej.status !== 'trwa' && turniej.status !== 'zakonczony'
    && (pierwszyMeczPl.data !== turniej.dataStartu || pierwszyMeczPl.godzina !== (turniej.godzinaStartu ?? '').slice(0, 5));

  const przetestuj = async () => {
    const wynik = await potwierdz({
      tytul: 'Przetestować dzień turnieju?',
      konsekwencje: [
        'Powstanie kopia z tym samym terminarzem, od razu „w trakcie”',
        'Wpisujesz w niej wyniki jak w dniu turnieju',
        'Prawdziwy turniej i zawodnicy nic nie zobaczą ani nie dostaną',
      ],
      potwierdzLabel: 'Przetestuj',
    });
    if (wynik !== 'tak') return;
    try {
      const kopia = await utworzProbeTurnieju(id);
      toast('Próba gotowa. Klikaj śmiało');
      router.push(`/turnieje/${kopia}/panel`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się przygotować próby', 'error');
    }
  };

  const zakonczProbe = async () => {
    const wynik = await potwierdz({
      tytul: 'Zakończyć próbę?',
      konsekwencje: ['Kopia turnieju i wpisane w niej wyniki znikną', 'Prawdziwy turniej zostaje bez zmian'],
      potwierdzLabel: 'Zakończ próbę',
      wariant: 'destrukcyjny',
    });
    if (wynik !== 'tak') return;
    try { await deleteTurniej(id); toast('Próba usunięta'); router.push('/turnieje'); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się usunąć próby', 'error'); }
  };

  const zakonczTurniej = async () => {
    const zostalo = postep.wszystkie - postep.rozegrane;
    const wynik = await potwierdz({
      tytul: `Zakończyć ${slowo.biernik}?`,
      konsekwencje: zostalo > 0
        ? [`${withCount(zostalo, 'mecz zostaje', 'mecze zostają', 'meczów zostaje')} bez wyniku`, liga ? 'Liga pokaże się jako zakończona' : 'Turniej pokaże się jako zakończony']
        : [liga ? 'Liga pokaże się jako zakończona' : 'Turniej pokaże się jako zakończony'],
      potwierdzLabel: `Zakończ ${slowo.biernik}`,
    });
    if (wynik !== 'tak') return;
    try { await setStatusTurnieju(id, 'zakonczony'); await wczytaj(); toast(liga ? 'Liga zakończona' : 'Turniej zakończony'); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się zakończyć turnieju', 'error'); }
  };

  const druzynyPoId = new Map(druzyny.map((d) => [d.id, d.nazwa]));
  const nazwaDruzyny = (druzynaId: string) => druzynyPoId.get(druzynaId) ?? '-';
  const meczePoId = new Map(mecze.map((m) => [m.id, m]));
  const arenyPoId = new Map(areny.map((a) => [a.id, a.nazwa]));

  // PRZESUNIĘCIE TERMINARZA (2026-12-04). Przerwy przesuwa tylko ten, kto
  // może je edytować (prowadzący mecze nie): `przerwy` niżej.
  const przesunTerminarzAkcja = async (p: PrzesuniecieTerminarza) => {
    try {
      await zapiszPrzesuniecieTerminarza(p);
      toast(`Terminarz przesunięty o ${Math.abs(p.minuty)} min (${withCount(p.mecze.length, 'mecz', 'mecze', 'meczów')})`);
    } finally {
      await wczytaj();
    }
  };
  const przesunTerminarz = (kompakt: boolean) => (
    <PrzesunTerminarz
      turniejId={id}
      mecze={mecze}
      przerwy={uprawnienia?.mozeEdytowac ? przerwy : []}
      nazwaMeczu={(m) => `${nazwaSlotu(m, 'a', druzynyPoId, meczePoId, grupyPoId)} – ${nazwaSlotu(m, 'b', druzynyPoId, meczePoId, grupyPoId)}`}
      onZastosuj={przesunTerminarzAkcja}
      kompakt={kompakt}
    />
  );

  // ── Centrum dowodzenia (od `lg`, w trakcie turnieju) ─────────────────────
  const trwa = turniej.status === 'trwa';
  const centrum = centrumTurnieju(mecze, teraz ?? new Date(0), { liczbaAren: areny.length });
  const meczNaZywo = centrum.naZywo[0];
  const nastepnyGotowy = centrum.doRozpoczecia;

  const rozpocznijMeczAkcja = async (m: TurniejMecz) => {
    // Zajęte boisko (2026-12-23): poprzedni mecz zwykle po prostu nie został
    // zakończony, więc proponujemy to od razu zamiast dwóch meczów naraz.
    const trwajacy = meczNaTymSamymBoisku(m, mecze, areny.length);
    if (trwajacy) {
      const pytanie = pytanieOZajeteBoisko(m, trwajacy, trwajacy.arenaId ? arenyPoId.get(trwajacy.arenaId) : undefined);
      const wynik = await potwierdz(pytanie);
      if (wynik === 'nie') return;
      if (wynik === 'tak') {
        if (pytanie.doDokonczenia) { router.push(`/${sekcjaUrl}/${id}/mecz/${trwajacy.id}`); return; }
        try { await zakonczMecz(trwajacy.id); }
        catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się zakończyć meczu', 'error'); return; }
      }
    }
    try { await rozpocznijMecz(m.id); await wczytaj(); toast(`M${m.numer} rozpoczęty`); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się rozpocząć meczu', 'error'); }
  };

  // Zwykła funkcja, nie useCallback (stoi za wczesnymi `return`). Konsola
  // woła ją tylko przy ZMIANIE statusu meczu, więc nowa referencja co render
  // niczego nie uruchamia.
  const odswiezMecze = () => {
    void getMecze(id).then(setMecze).catch(() => { /* panel i tak odświeża co 15 s */ });
  };

  const zakonczMeczAkcja = async (m: TurniejMecz) => {
    const wynik = await potwierdz({
      tytul: `Zakończyć M${m.numer}?`,
      konsekwencje: [
        `Wynik ${m.wynikA}:${m.wynikB} trafi do tabeli${turniej.bezWynikow ? ' (kibice go nie widzą)' : ''}`,
        'Pomyłkę poprawisz na stronie meczu',
      ],
      potwierdzLabel: 'Zakończ mecz',
    });
    if (wynik !== 'tak') return;
    try { await zakonczMecz(m.id); await wczytaj(); toast(`M${m.numer} zakończony`); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się zakończyć meczu', 'error'); }
  };



  const dzienMiesiac = (iso: string) => etykietaTerminu(iso.slice(0, 10)).toLowerCase();
  const wiersz = (klucz: SekcjaUstawien, tytul: string, wartosc: string, zmieniony: boolean, tresc: React.ReactNode) => (
    <WierszUstawien
      key={klucz} id={`sekcja-${klucz}`} tytul={tytul} wartosc={wartosc} zmieniony={zmieniony}
      otwarty={otwarteSekcje.has(klucz)} onPrzelacz={() => przelaczSekcje(klucz)}
    >
      {tresc}
    </WierszUstawien>
  );

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      {/* STAŁA RAMKA (2026-11-25): ten sam nagłówek i zakładki co na stronie
          turnieju. „Prowadź” i „Edytuj” to zakładki w tym samym rzędzie,
          a „Edytuj” ma pod spodem podzakładki Terminarz, Drużyny, Ustawienia. */}
      <RamkaTurnieju
        naglowek
        turniej={turniej}
        adres={adresTurnieju}
        aktywna={zakladka === 'prowadz' ? 'prowadz' : zakladka === 'druzyny' && uprawnienia.mozeZarzadzacDruzynami ? 'druzyny' : 'edytuj'}
        szeroka={zakladka === 'prowadz'}
        liczbaDruzyn={wTurnieju.length}
        akcje={
          <div className="hidden items-center gap-2 lg:flex">
            {/* Nowa karta: tablica idzie na telewizor albo projektor, panel
                zostaje na laptopie. Wybór układu przed otwarciem. */}
            <details className="relative">
              <summary className="inline-flex min-h-[36px] cursor-pointer list-none items-center rounded-xl border border-slate-300 px-3 text-sm font-medium text-ink hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800 [&::-webkit-details-marker]:hidden">
                Wyniki na TV
              </summary>
              <div className="absolute right-0 z-30 mt-1 max-h-[75vh] w-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-800">
                <WyborEkranu adresTurnieju={adresTurnieju} sport={turniej.sport} />
              </div>
            </details>
            <Link prefetch={false}
              href={adresPlakatu(adresTurnieju)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-sm font-medium text-ink hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" aria-hidden /> Plakat z kodem QR
            </Link>
            {trwa && (meczNaZywo ? (
              <Link prefetch={false}
                href={`/${sekcjaUrl}/${id}/mecz/${meczNaZywo.id}`}
                className="inline-flex min-h-[36px] items-center rounded-xl bg-primary-600 px-3 text-sm font-semibold text-white hover:bg-primary-700"
              >
                Prowadź M{meczNaZywo.numer} (w trakcie)
              </Link>
            ) : nastepnyGotowy ? (
              <Button size="sm" onClick={() => rozpocznijMeczAkcja(nastepnyGotowy)}>
                Rozpocznij M{nastepnyGotowy.numer}
              </Button>
            ) : null)}
          </div>
        }
      >
        {/* „Drużyny” są tylko w górnym rzędzie (2026-12-23): dwie zakładki o tej
            samej nazwie prowadziły w dwa miejsca, a narzędzia były w tej ukrytej. */}
        {zakladka !== 'prowadz' && zakladka !== 'druzyny' && zakladkiEdycji.length > 1 && (
          <div className={`mx-auto flex gap-1 overflow-x-auto px-4 pb-2 scrollbar-hide ${SZEROKOSC_TURNIEJU}`}>
            {zakladkiEdycji.filter((z) => z !== 'druzyny').map((z) => (
              <button
                key={z}
                onClick={() => naZakladke(z)}
                aria-pressed={zakladka === z}
                className={[
                  'shrink-0 rounded-full border px-3 py-1 text-sm font-medium transition-colors',
                  zakladka === z
                    ? 'border-primary-600 bg-white text-primary-700 dark:bg-slate-800 dark:text-primary-300'
                    : 'border-transparent text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800',
                ].join(' ')}
              >
                {ETYKIETY_PANELU[z]}
              </button>
            ))}
          </div>
        )}
      </RamkaTurnieju>

      {/* SZEROKI PANEL od `lg` (2026-11-21): przy 1440 px kolumna 640 px
          zostawiała ponad połowę ekranu pustą. Szeroko jest tylko to, co
          z szerokości korzysta (centrum dowodzenia w trakcie turnieju);
          formularze Drużyn i Ustawień zostają w czytelnej kolumnie. */}
      <main className={`mx-auto w-full flex-1 px-4 py-5 ${zakladka === 'prowadz' ? SZEROKOSC_PROWADZENIA : SZEROKOSC_TURNIEJU}`}>
        {zakladka === 'prowadz' && trwa && teraz && mecze.length > 0 && (
          <CentrumTurnieju
            turniej={turniej}
            mecze={mecze}
            przerwy={przerwy}
            druzynyPoId={druzynyPoId}
            meczePoId={meczePoId}
            arenyPoId={arenyPoId}
            grupyPoId={grupyPoId}
            tabele={tabeleTurnieju(turniej, grupy, mecze, druzyny)}
            liczbaZgloszen={tylkoProwadzi ? 0 : czekajace.length}
            liczbaAren={areny.length}
            teraz={teraz}
            onRozpocznij={rozpocznijMeczAkcja}
            // Ta sama konsola co na stronie meczu (2026-12-04): gole ze
            // strzelcami, kartki, lista goli, karne, punkty, walkower.
            // Zmiana statusu (koniec meczu) od razu przestawia listy panelu.
            konsolaMeczu={(m) => <MeczClient key={m.id} osadzony={{ meczId: m.id, onZmianaStatusu: odswiezMecze }} />}
            onZakoncz={zakonczMeczAkcja}
            przesunTerminarz={przesunTerminarz(true)}
          />
        )}
        {/* Pod centrum dowodzenia pełny terminarz stoi pod jego lewą kolumną,
            nie na środku: inaczej wisiał między dwiema kolumnami. */}
        <div className={`mx-auto w-full max-w-2xl space-y-5 ${zakladka === 'terminarz' && (podglad || mecze.length > 0) ? 'lg:max-w-none' : 'lg:max-w-3xl'} ${trwa && mecze.length > 0 ? 'lg:mx-0' : ''}`}>
        {/* STAN TURNIEJU NAD TERMINARZEM (dawny „Pulpit”, 2026-11-20): próba,
            „Rozpocznij / Przetestuj”, braki przed startem, postęp w trakcie.
            Listy „Wpisz wynik” już nie ma: terminarz pod spodem jest tą listą. */}
        {zakladka === 'prowadz' && !tylkoProwadzi && (
          <div className="space-y-4">
            {(turniej.status === 'zapisy' || turniej.status === 'zamkniete_zapisy') && !proba && (
              <AsystentOrganizatora
                turniej={turniej} adres={adresTurnieju} druzyny={druzyny} liczbaMeczow={mecze.length}
                onZmiana={wczytaj} onStart={rozpocznijTurniej}
              />
            )}
            {/* Ile już rozegrano (2026-11-20). Przed startem „0 z 15” nic nie mówi. */}
            {postep.wszystkie > 0 && (trwa || turniej.status === 'zakonczony') && (
              <div className={`rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm ${trwa ? 'lg:hidden' : ''}`}>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Rozegrane <span className="font-display text-lg font-bold text-ink">{postep.rozegrane}</span>
                  {' '}z {withCount(postep.wszystkie, 'meczu', 'meczów', 'meczów')}
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                  <div
                    className="h-full rounded-full bg-primary-600 transition-all"
                    style={{ width: `${Math.round((postep.rozegrane / postep.wszystkie) * 100)}%` }}
                  />
                </div>
              </div>
            )}
            {/* W DNIU TURNIEJU pulpit jest wieżą kontrolną: ile rozegrano
                i które mecze czekają na wynik. Do 2026-11-08 stało tu „o ile
                jesteśmy spóźnieni" z przyciskiem „Przesuń resztę", liczone
                z godzin terminarza. Wycofane decyzją właściciela: turniejem
                steruje klikanie, a godziny i tak rozjeżdżają się od pierwszego
                meczu. Ręczne „Przesuń od meczu" z zakładki Terminarz też wypadło: godziny
                są orientacyjne i niczego nie uruchamiają. */}
            {proba && (
              // Neutralny szary, nie bursztyn: próba to osobna, zamknięta droga
              // (nic nie trafia do prawdziwego turnieju), a nie ostrzeżenie
              // ani nowość (audyt 7, Z-8).
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 space-y-2">
                <p className="text-sm font-semibold text-ink">To jest próba</p>
                <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-600 dark:text-slate-300">
                  <li>Kopia z przycisku „Przetestuj”, ten sam terminarz i drużyny</li>
                  <li>Od razu „w trakcie”: wejdź w mecz, prowadź go na żywo, wpisz wynik</li>
                  <li>Sprawdź tabelę, drabinkę i tablicę wyników</li>
                  <li>Nic nie trafia do prawdziwego turnieju, zawodnicy nic nie dostają</li>
                  <li>Kolejne „Przetestuj” zastępuje tę kopię nową</li>
                </ul>
                <Button variant="outline" onClick={zakonczProbe} className="w-full">Zakończ próbę i usuń kopię</Button>
              </div>
            )}
            {turniej.status === 'zakonczony' ? (
              // Pulpit zakończonego turnieju pokazywał listę przygotowań sprzed
              // startu. Teraz mówi to samo co strona publiczna.
              <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm space-y-2">
                <p className="text-sm font-semibold text-ink">Turniej zakończony</p>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Pomyłkę w wyniku poprawisz na stronie meczu.
                </p>
                <Link prefetch={false} href={`/${sekcjaUrl}/${id}?tab=tabela`} className="inline-block text-sm font-medium text-primary-600">
                  Zobacz podium i tabele
                </Link>
              </div>
            ) : turniej.status === 'trwa' ? (
              <>
                {/* KOMPLET WYNIKÓW (audyt 2026-11-18, F5). Przy 33 z 33 pulpit
                    dalej mówił „Turniej trwa”, a strona publiczna już
                    „Zakończony” z podium. */}
                {postep.wszystkie > 0 && postep.rozegrane >= postep.wszystkie ? (
                  <div className="rounded-2xl border border-primary-100 dark:border-primary-900 bg-primary-50/60 dark:bg-primary-950/30 p-4 space-y-2">
                    <p className="text-sm font-semibold text-ink">Wszystkie mecze rozegrane</p>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Podium i tabele są już na stronie turnieju.
                      {!proba && ' Zakończ turniej, gdy skończycie dekorację.'}
                    </p>
                    <Link prefetch={false} href={`/${sekcjaUrl}/${id}?tab=tabela`} className="inline-block text-sm font-medium text-primary-600">
                      Zobacz podium i tabele
                    </Link>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-primary-100 dark:border-primary-900 bg-primary-50/60 dark:bg-primary-950/30 p-4 lg:hidden">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <span className="inline-block h-2 w-2 rounded-full bg-primary-600" /> Turniej trwa
                    </p>
                    <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                      Stuknij mecz w terminarzu, żeby wpisać wynik.
                    </p>
                    <PokazJakToDziala pokaz="gol" />
                  </div>
                )}
                {!proba && rozegranych === 0 && (
                  <button type="button" onClick={cofnijStart} className="min-h-[44px] text-sm font-medium text-slate-600 underline underline-offset-4 dark:text-slate-300">
                    Rozpoczęte przez pomyłkę? Cofnij start
                  </button>
                )}

              </>
            ) : (
              <>
                {/* Wpisowe i BLIK obok drogi, nie na niej: turniej bez nich się odbędzie. */}
                {brakiPrzedStartem.length > 0 && (
                  <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-white px-4 shadow-sm dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
                    {brakiPrzedStartem.map((b) => (
                      <li key={b.klucz}>
                        <button
                          type="button"
                          onClick={() => (b.klucz === 'blik' ? naMiejsce('ustawienia', undefined, 'wpisowe') : naMiejsce('druzyny', 'w-turnieju'))}
                          className="flex min-h-[48px] w-full items-center gap-2 py-2 text-left text-sm text-ink"
                        >
                          <span className="min-w-0 flex-1">{b.tekst}</span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {startNieZgadzaSie && pierwszyMeczPl && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2 shadow-sm">
                    <p className="text-sm font-semibold text-ink">⚠ Start i pierwszy mecz się nie zgadzają</p>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Na stronie turnieju start to {etykietaTerminu(turniej.dataStartu, turniej.godzinaStartu)}, a pierwszy
                      mecz w terminarzu jest {etykietaTerminu(pierwszyMeczPl.data, pierwszyMeczPl.godzina).toLowerCase()}.
                      Uczestnicy zobaczą obie godziny.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => zapiszUstawienie({ dataStartu: pierwszyMeczPl.data, godzinaStartu: pierwszyMeczPl.godzina })}
                      >
                        Ustaw start na {pierwszyMeczPl.godzina}
                      </Button>
                      {rozegranych === 0 && (
                        <Button size="sm" variant="outline" onClick={() => naZakladke('terminarz')}>
                          Ułóż terminarz od {(turniej.godzinaStartu ?? '').slice(0, 5)}
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {/* „Przetestuj" OBOK „Rozpocznij" (decyzja właściciela
                    z 2026-11-08): widok dnia turnieju organizator ma zobaczyć
                    wcześniej, na kopii, a nie pierwszy raz w sobotę o 10:00. */}
                {/* „Przetestuj” od 2026-11-21 tylko dla admina (decyzja
                    właściciela): organizator dostaje gotowy turniej, a próby
                    robi Bojo przed przekazaniem. */}
                {mozeRozpoczac && (
                  <div className="flex gap-2">
                    {/* W dniu startu duży przycisk jest w karcie „Następny krok”. */}
                    {dniDoTurnieju > 0 && <Button variant="outline" onClick={rozpocznijTurniej} className="min-h-[44px] flex-1">Zacznij {slowo.biernik} wcześniej</Button>}
                    {jestAdmin && <Button variant="outline" onClick={przetestuj} className="flex-1">Przetestuj</Button>}
                  </div>
                )}
                {mozeRozpoczac && jestAdmin && (
                  <p className="text-xs text-slate-500">
                    „Przetestuj” robi kopię „Próba: {turniej.nazwa}” z tym samym terminarzem, od razu
                    w trakcie. Przećwiczysz w niej dzień turnieju (wyniki, zegar, drabinka, ekran),
                    a prawdziwy turniej i zawodnicy niczego nie zobaczą. Kopię usuwa „Zakończ próbę”.
                  </p>
                )}

              </>
            )}
          </div>
        )}

        {zakladka === 'statystyki' && (
          <StatystykiTurnieju turniejId={turniej.id} dlaOrganizatora />
        )}

        {zakladka === 'druzyny' && (
          <div className="space-y-6">
            {/* ORGANIZER ADDS A TEAM (owner feedback, 2026-12-13). The form used
                to sit at the very bottom of this tab, below every list, so an
                organizer with teams signing up by phone did not find it and went
                through "Zgłoś drużynę" instead: that path makes HIM the captain
                and refuses a second team ("Masz już drużynę"). On top, with one
                sentence saying how it differs from a sign-up. */}
            <form
              id="dodaj-druzyne"
              onSubmit={(e) => { e.preventDefault(); void dodajRecznie(); }}
              className="scroll-mt-32 space-y-2 rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 shadow-sm"
            >
              <h2 className="text-sm font-semibold text-ink">Dodaj drużynę</h2>
              <p className="text-xs text-slate-400">
                Bez zgłoszenia i bez kapitana: drużyna od razu jest w turnieju. Potem wyślij link kapitanowi, a on zbierze skład.
              </p>
              {wkleja ? (
                <WklejListe
                  czego="drużyn" przyklad={'FC Orły\nWilki\nDzikie Koty'} maxZnakow={40}
                  istniejace={druzyny.filter((d) => d.status !== 'odrzucona' && d.status !== 'wycofana').map((d) => d.nazwa)}
                  wolnychMiejsc={Math.max(0, turniej.maxDruzyn - wTurnieju.length)}
                  odmien={(n) => withCount(n, 'drużynę', 'drużyny', 'drużyn')}
                  onDodaj={async (nazwy) => { await dodajDruzynyZListy(id, nazwy); await wczytaj(); toast(`Dodano ${withCount(nazwy.length, 'drużynę', 'drużyny', 'drużyn')}`); }}
                  onAnuluj={() => setWkleja(false)}
                />
              ) : (<>
              <div className="flex gap-2">
                <input
                  data-kursor
                  value={nowaNazwa}
                  onChange={(e) => { setNowaNazwa(e.target.value); setDodanaDruzyna(null); }}
                  placeholder="Nazwa drużyny"
                  maxLength={40}
                  className={inputCls}
                />
                <Button type="submit" size="sm" disabled={nowaNazwa.trim().length < 2} className="shrink-0 inline-flex items-center gap-1.5">
                  <Plus className="h-4 w-4" /> Dodaj
                </Button>
              </div>
              {/* J4 (audyt Lovable): limit 40 znaków był niewidoczny, licznik
                  pokazuje się dopiero przy końcu limitu. */}
              {nowaNazwa.length >= 30 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{nowaNazwa.length}/40 znaków</p>
              )}
              <button type="button" onClick={() => { setDodanaDruzyna(null); setWkleja(true); }} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-primary-600">
                <ClipboardList className="h-4 w-4" aria-hidden /> Mam gotową listę, wkleję wszystkie
              </button>
              </>)}
              {dodanaDruzyna && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1" data-dodana-druzyna>
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-ink">
                    <Check className="h-4 w-4 shrink-0 text-primary-500" />
                    <span className="truncate">Dodano „{dodanaDruzyna.nazwa}”</span>
                  </span>
                  <button
                    type="button"
                    onClick={wyslijLinkDodanej}
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-primary-600"
                  >
                    <Share2 className="h-4 w-4" /> Wyślij link drużynie
                  </button>
                </div>
              )}
            </form>

            {czekajace.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-blue-700">Czekają na decyzję</h2>
                {czekajace.map((d) => (
                  <div key={d.id} className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/60 dark:bg-blue-950/30 p-3">
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">{d.nazwa}</span>
                    {/* Z tekstem, nie samą ikoną. To akcja, która wysyła sygnał
                        do kapitana i wchodzi do terminarza, a „ptaszek obok
                        krzyżyka" każe zgadywać, który jest który — organizator
                        klika to w biegu, jedną ręką. Etykieta tylko dla czytnika
                        ekranu nie pomaga nikomu, kto patrzy. */}
                    <button onClick={() => przyjmij(d, 'przyjeta')} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"><Check className="h-3.5 w-3.5" /> Przyjmij</button>
                    <button onClick={() => przyjmij(d, 'rezerwa')} className="shrink-0 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium text-slate-600">Rezerwa</button>
                    <button onClick={() => przyjmij(d, 'odrzucona')} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500"><XIcon className="h-3.5 w-3.5" /> Odrzuć</button>
                  </div>
                ))}
              </div>
            )}

            {/* REMIS W TABELI (179, 2026-11-21). Grupa finałowa w Luboniu
                skończyła się trzema drużynami z identycznym bilansem, a Bojo
                ogłosiło podium alfabetem. Karta pojawia się przy grupie z
                miejscem ex aequo (albo z kolejnością już ustaloną ręcznie):
                organizator przestawia drużyny i może dopisać, jak rozstrzygnął. */}
            {tabeleDoRozstrzygniecia.length > 0 && (
              <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-4 shadow-sm">
                <div>
                  <h2 className="text-sm font-semibold text-ink">Remis w tabeli</h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Drużyny z tymi samymi punktami, bilansem i bramkami zajmują miejsce ex aequo. Ustal kolejność strzałkami; komentarz pokaże się pod tabelą.
                  </p>
                </div>
                {tabeleDoRozstrzygniecia.map(({ grupa, wiersze }) => {
                  const kolejnosc = kolejnoscEdycja[grupa.id] ?? wiersze.map((w) => w.druzynaId);
                  const komentarz = komentarzEdycja[grupa.id] ?? grupa.komentarz ?? '';
                  const przesun = (i: number, o: number) => {
                    const nowa = [...kolejnosc];
                    [nowa[i], nowa[i + o]] = [nowa[i + o], nowa[i]];
                    setKolejnoscEdycja((k) => ({ ...k, [grupa.id]: nowa }));
                  };
                  return (
                    <div key={grupa.id} className="space-y-2 rounded-xl border border-slate-100 dark:border-slate-700 p-3">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-300">
                        {tytulGrupy(grupa, grupy)}
                      </p>
                      <ol className="space-y-1">
                        {kolejnosc.map((dId, i) => {
                          const w = wiersze.find((x) => x.druzynaId === dId);
                          return (
                            <li key={dId} className="flex items-center gap-2">
                              <span className="w-5 shrink-0 text-center text-sm font-semibold text-slate-500">{i + 1}</span>
                              <span className="min-w-0 flex-1 break-words text-sm font-medium text-ink">
                                {w?.nazwa ?? '?'} <span className="text-xs font-normal text-slate-500">{w ? `${w.punkty} pkt, ${w.bramkiZdobyte}:${w.bramkiStracone}` : ''}</span>
                              </span>
                              <button onClick={() => przesun(i, -1)} disabled={i === 0} aria-label={`Wyżej: ${w?.nazwa ?? ''}`}
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 disabled:opacity-30">↑</button>
                              <button onClick={() => przesun(i, 1)} disabled={i === kolejnosc.length - 1} aria-label={`Niżej: ${w?.nazwa ?? ''}`}
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 disabled:opacity-30">↓</button>
                            </li>
                          );
                        })}
                      </ol>
                      <textarea
                        value={komentarz}
                        maxLength={300}
                        rows={2}
                        placeholder="Komentarz pod tabelą, np. „O 1. miejscu zdecydowały karne po meczu”"
                        onChange={(e) => setKomentarzEdycja((k) => ({ ...k, [grupa.id]: e.target.value }))}
                        className={inputCls}
                        aria-label={`Komentarz pod tabelą grupy ${grupa.nazwa}`}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" onClick={() => zapiszRozstrzygniecie(grupa.id, kolejnosc, komentarz)}>Zapisz kolejność</Button>
                        {grupa.kolejnoscReczna && (
                          <button onClick={() => zapiszRozstrzygniecie(grupa.id, null, komentarz)} className="min-h-[44px] px-2 text-sm font-medium text-slate-500">
                            Wróć do liczonej
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* KAPITANOWIE (2026-12-23): stan i jeden przycisk; wysyłanie siedzi
                w oknie, które otwiera też karta „Następny krok”. */}
            {wTurnieju.length > 0 && uprawnienia?.mozeZarzadzacDruzynami && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800" data-kapitanowie>
                <div className="min-w-0 flex-1 basis-40">
                  <h2 className="text-sm font-semibold text-ink">Kapitanowie: {zKapitanem} z {wTurnieju.length}</h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {zKapitanem < wTurnieju.length ? 'Kapitan przejmuje drużynę i sam zbiera skład.' : 'Każda drużyna ma kapitana.'}
                  </p>
                </div>
                <Button variant={zKapitanem < wTurnieju.length ? 'primary' : 'outline'} onClick={() => setOknoLinkow(true)} className="min-h-[44px] shrink-0">
                  {zKapitanem < wTurnieju.length ? 'Wyślij linki' : 'Zobacz'}
                </Button>
              </div>
            )}

            {/* PODZIAŁ NA GRUPY W OSOBNEJ KARCIE (2026-11-21): grupy jedna pod
                drugą z drużynami i przełącznikiem przy każdej. Lista „W turnieju”
                niżej jest już tylko listą drużyn (skład, kapitan, wpisowe). */}
            {potrzebujeGrup && (
              <div id="grupy" className="scroll-mt-32 rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3 shadow-sm">
                <h2 className="text-sm font-semibold text-ink">Podział na grupy</h2>
                {grupyZwykle.length === 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="liczba-grup" className="text-sm text-slate-600 dark:text-slate-300">Ile grup</label>
                    <input
                      id="liczba-grup"
                      type="number"
                      min={1}
                      value={liczbaGrupWybor ?? liczbaGrupDomyslna}
                      onChange={(e) => setLiczbaGrupWybor(e.target.value === '' ? null : Number(e.target.value))}
                      onBlur={() => setLiczbaGrupWybor((v) => (v ? Math.max(1, v) : null))}
                      className={`${inputCls} w-20`}
                    />
                    {wTurnieju.length > 0 && (
                      <span className="text-xs text-slate-500 dark:text-slate-400" data-opis-podzialu>
                        {opisPodzialuNaGrupy(wTurnieju.length, liczbaGrupWybor ?? liczbaGrupDomyslna)}
                      </span>
                    )}
                    <Button size="sm" onClick={() => losujGrupy()} disabled={wTurnieju.length < 2}>Losuj grupy</Button>
                    <Button size="sm" variant="outline" onClick={() => losujGrupy(true)} disabled={wTurnieju.length < 2}>Ustaw ręcznie</Button>
                    {wTurnieju.length < 2 && (
                      <button type="button" onClick={() => przewinDo('dodaj-druzyne')} className="min-h-[44px] w-full text-left text-sm font-medium text-primary-600">
                        Najpierw dodaj drużyny: potrzebne co najmniej 2, masz {wTurnieju.length}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {[...grupyZwykle.map((g) => ({ klucz: g.id, nazwa: nazwaGrupyPelna(g.nazwa), druzyny: wTurnieju.filter((d) => d.grupaId === g.id), bez: false })),
                      { klucz: 'bez', nazwa: 'Bez grupy', druzyny: wTurnieju.filter((d) => !d.grupaId || !grupyZwykle.some((g) => g.id === d.grupaId)), bez: true }]
                      .filter((g) => !g.bez || g.druzyny.length > 0)
                      .map((g) => (
                        <div key={g.klucz} className={`rounded-xl border p-3 ${g.bez ? 'border-amber-100 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30' : 'border-slate-100 dark:border-slate-700'}`}>
                          <p className={`text-xs font-semibold ${g.bez ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500 dark:text-slate-300'}`}>
                            {g.nazwa} · {odmienDruzyny(g.druzyny.length)}
                          </p>
                          {g.druzyny.length === 0 && <p className="mt-1 text-sm text-slate-500">Pusta</p>}
                          <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-700">
                            {g.druzyny.map((d) => (
                              <li key={d.id} className="flex min-h-[44px] items-center gap-2 py-1">
                                <span className="min-w-0 flex-1 break-words text-sm font-medium text-ink">{d.nazwa}</span>
                                {/* Przełącznik grupy: po pierwszym rozegranym meczu
                                    zablokowany, jak układanie terminarza. */}
                                {rozegranych === 0 && (
                                  <select
                                    value={g.bez ? '' : g.klucz}
                                    onChange={(e) => e.target.value && przeniesDoGrupy(d, e.target.value)}
                                    aria-label={`Grupa drużyny ${d.nazwa}`}
                                    className="shrink-0 rounded-lg border border-slate-300 dark:border-slate-600 bg-white px-2 py-1.5 text-xs font-medium dark:bg-slate-700 dark:text-slate-100"
                                  >
                                    {g.bez && <option value="">Wybierz…</option>}
                                    {grupyZwykle.map((x) => <option key={x.id} value={x.id}>Grupa {x.nazwa}</option>)}
                                  </select>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    {rozegranych > 0 ? (
                      <p className="text-xs text-slate-500">Rozegrano już mecze, więc grup nie da się zmienić.</p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        {/* Liczba grup także PO losowaniu (2026-12-20): wcześniej pole
                            znikało razem z pierwszym podziałem, więc zły podział
                            (5 grup zamiast 4) dało się tylko powtórzyć, nie poprawić. */}
                        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                          Ile grup
                          <input
                            type="number"
                            min={1}
                            value={liczbaGrupWybor ?? liczbaGrupDomyslna}
                            onChange={(e) => setLiczbaGrupWybor(e.target.value === '' ? null : Number(e.target.value))}
                            onBlur={() => setLiczbaGrupWybor((v) => (v ? Math.max(1, v) : null))}
                            className={`${inputCls} w-20`}
                          />
                        </label>
                        <button onClick={() => losujGrupy()} className="min-h-[44px] text-sm font-medium text-primary-600">Losuj ponownie</button>
                        <button onClick={() => losujGrupy(true)} className="min-h-[44px] text-sm font-medium text-primary-600">Ustaw ręcznie od nowa</button>
                        {mecze.length > 0 && <p className="text-xs text-slate-500">Po zmianie grup wygeneruj terminarz od nowa.</p>}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <div id="w-turnieju" className="scroll-mt-32 space-y-2">
              <h2 className="text-sm font-semibold text-slate-500">W turnieju ({wTurnieju.length})</h2>
              {/* Wiersz: nazwa (dwie linie, bez wielokropka) i pod nią skład,
                  po prawej wpisowe i usunięcie. „Link do drużyny” wypadł
                  (2026-11-21): rozpychał wiersz na telefonie, a link wysyła się
                  z ekranu drużyny (dotknięcie nazwy). */}
              {wTurnieju.map((d) => (
                <div key={d.id} className="flex items-center gap-2 rounded-xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-3">
                  <Link prefetch={false} href={`/${sekcjaUrl}/${id}/druzyna/${d.id}`} className="min-w-0 flex-1">
                    <span className="block line-clamp-2 break-words font-medium text-ink">{d.nazwa}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {d.liczbaZawodnikow ? `${odmienZawodnikow(d.liczbaZawodnikow)} · ` : ''}{d.kapitanId ? 'ma kapitana' : 'bez kapitana'}
                    </span>
                  </Link>
                  {maWpisowe(turniej) && (
                    <button
                      onClick={() => przelaczOplacone(d)}
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${d.wpisoweOplaconeAt ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-slate-500'}`}
                    >
                      {d.wpisoweOplaconeAt ? 'Opłacone ✓' : 'Nieopłacone'}
                    </button>
                  )}
                  <button onClick={() => usunDruzyneZTurnieju(d)} className="flex h-11 w-11 shrink-0 items-center justify-center text-slate-400 hover:text-red-500" aria-label={`Usuń drużynę ${d.nazwa}`}>
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {wTurnieju.length === 0 && <p className="text-sm text-slate-400">Jeszcze nikogo.</p>}
            </div>

            {rezerwa.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-slate-500">Rezerwa</h2>
                {rezerwa.map((d) => (
                  <div key={d.id} className="flex items-center gap-2 rounded-xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-3">
                    <span className="min-w-0 flex-1 truncate text-ink">{d.nazwa}</span>
                    <button onClick={() => przyjmij(d, 'przyjeta')} className="text-xs font-medium text-primary-600">Przyjmij</button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 border-t border-slate-100 dark:border-slate-700 pt-4">
              <button onClick={pobierzKontaktyCsv} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                <Download className="h-4 w-4" /> Pobierz kontakty (CSV)
              </button>
              <div>
                <Link prefetch={false} href={`/${sekcjaUrl}/${id}?tab=druzyny&widok=gosc`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-slate-600 dark:text-slate-300">
                  Zobacz drużyny tak, jak widzą je inni
                </Link>
              </div>
            </div>
          </div>
        )}

        {(zakladka === 'prowadz' || zakladka === 'terminarz') && (
          <div id="terminarz" className="scroll-mt-44 space-y-6">
            {trwa && mecze.length > 0 && zakladka === 'prowadz' && (
              <button
                type="button"
                onClick={() => setPokazCalyTerminarz((v) => !v)}
                aria-expanded={pokazCalyTerminarz}
                className="font-display text-sm font-semibold uppercase tracking-wide text-slate-500 hover:text-ink dark:text-slate-400"
              >
                {pokazCalyTerminarz ? '▾' : '▸'} Cały terminarz ({mecze.length})
              </button>
            )}
            {(zakladka !== 'prowadz' || !trwa || pokazCalyTerminarz) && (
            <div className="space-y-3">

              {podglad && zakladka === 'terminarz' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-ink">Podgląd terminarza</h2>
                    <Button size="sm" variant="outline" onClick={ulozInaczej}><Shuffle className="h-4 w-4" aria-hidden /> Ułóż inaczej</Button>
                  </div>
                  {(() => {
                    const zle = niespelnioneZyczenia(szkicPodgladu?.robocze.mecze ?? podglad, opcjeUkladania(wybor).zyczenia ?? [], wybor);
                    return zle.length > 0 && (
                      <p className="flex items-start gap-2 rounded-xl bg-slate-100 px-3.5 py-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                        Nie wszystko się zmieściło. Poza swoimi godzinami {zle.length === 1 ? 'gra' : 'grają'}: {zle.map((z) => druzynyPoId.get(z.druzynaId)).join(', ')}.
                      </p>
                    );
                  })()}
                  <details className="group rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
                    <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
                      <SlidersHorizontal className="h-4 w-4 text-slate-400" aria-hidden />
                      <span className="flex-1">Ustawienia układania</span>
                      <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" aria-hidden />
                    </summary>
                    <div className="border-t border-slate-100 p-4 dark:border-slate-700">
                      <UstawieniaUkladania
                        turniej={turniej} grupy={grupyZwykle} druzyny={druzynyDoUkladania} arenyId={areny.map((a) => a.id)}
                        przerwy={przerwy} szacunek={pula} wartosc={wybor} onZmiana={zmienWyborUkladania}
                      />
                    </div>
                  </details>
                  <EdytorTerminarza
                    tryb="podglad" mecze={podglad} przerwy={przerwy} areny={areny} grupyPoId={grupyPoId} czasy={wybor}
                    szkic={szkicPodgladu} onSzkic={setSzkicPodgladu}
                    nazwaStrony={(m, strona, poId) => (m.status === 'walkower' && !(strona === 'a' ? m.druzynaAId : m.druzynaBId)
                      ? 'wolny los' : nazwaSlotu(m, strona, druzynyPoId, poId, grupyPoId))}
                    nazwaDruzyny={nazwaDruzyny}
                    zamienDruzyny={(m, x, y) => zamienDruzynyWDrabince([...m], x, y)}
                    onOdmowa={(powod) => toast(powod, 'error')}
                    onZapisz={(u) => zapiszPodgladTerminarza(u.mecze, u.zmienionePrzerwy)}
                    onAnuluj={() => setPodglad(null)}
                  />
                </div>
              ) : podglad ? null : ukladaOdNowa && zakladka === 'terminarz' ? (
                <div className="space-y-2 lg:max-w-3xl">
                  <h2 className="font-display text-lg font-bold text-ink">Wygeneruj terminarz od nowa</h2>
                  {sekcjaGenerowania()}
                </div>
              ) : zakladka === 'prowadz' ? (
                mecze.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Terminarza jeszcze nie ma.{!tylkoProwadzi && <> Ułożysz go w <Link prefetch={false} href={`/${sekcjaUrl}/${id}/panel?tab=terminarz`} className="font-medium text-primary-600">Ustawienia → Terminarz</Link>.</>}
                  </p>
                ) : null
              ) : mecze.length === 0 ? sekcjaGenerowania() : null}

              {mecze.length > 0 && (zakladka === 'prowadz' || (!podglad && !ukladaOdNowa)) && (
                <div className="space-y-2 pt-2">
                  {/* RĘCZNE GODZINY (Luboń, 2026-11-18). Harmonogram turnieju
                      charytatywnego miał przerwę na konkurs, dekorację i mecz
                      finałowy wpleciony między mecze grupy C: tego generator
                      nie zgadnie. Organizator przepisuje godziny z kartki,
                      a lista układa się po godzinie, nie po numerze. */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Mecze w kolejności godzin.</p>
                    {godzinyEdycja ? (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={zapiszGodziny} disabled={zapisujeGodziny}>
                          {zapisujeGodziny ? 'Zapisuję…' : 'Zapisz'}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setGodzinyEdycja(null)} disabled={zapisujeGodziny}>
                          Anuluj
                        </Button>
                      </div>
                    ) : zakladka === 'prowadz' || szkicUkladu ? null : (
                      <div className="flex flex-wrap gap-2">
                        {przesunTerminarz(false)}
                        <Button size="sm" variant="outline" onClick={() => setPrzerwaEdycja({ nazwa: '', od: '', do: '', opis: '' })}>
                          Dodaj przerwę
                        </Button>
                        <Button size="sm" variant="outline" onClick={zacznijEdycjeGodzin}>
                          {areny.length > 1 ? 'Zmień godziny i areny' : 'Zmień godziny'}
                        </Button>
                        {/* Po pierwszym rozegranym meczu baza i tak odmówi
                            (`zapisz_terminarz`), więc przycisku nie ma. */}
                        {rozegranych === 0 && (
                          <Button size="sm" variant="outline" onClick={rozpocznijGenerowanie} disabled={!mozeGenerowac}>
                            Wygeneruj od nowa
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                  {/* PRZERWA Z NAZWĄ (176, Luboń): „Konkurs obijania poprzeczki”
                      z opisem „grupa C do 12:25” zamiast gołego „Przerwa”.
                      Nowa przerwa: formularz nad terminarzem. „Nazwij” i
                      „Edytuj”: w miejscu przerwy, bez przewijania (2026-11-21). */}
                  {przerwaEdycja && !przerwaEdycja.wiersz && formularzPrzerwy()}
                  {zakladka === 'terminarz' && rozegranych === 0 && !mozeGenerowac && brakiDoTerminarza()}
                  {zakladka === 'terminarz' && !godzinyEdycja ? (
                    <EdytorTerminarza
                      tryb="zapisany" mecze={mecze} przerwy={przerwy} areny={areny} grupyPoId={grupyPoId} czasy={turniej}
                      szkic={szkicUkladu} onSzkic={setSzkicUkladu}
                      nazwaStrony={(m, strona, poId) => nazwaSlotu(m, strona, druzynyPoId, poId, grupyPoId)}
                      nazwaDruzyny={nazwaDruzyny}
                      onOdmowa={(powod) => toast(powod, 'error')}
                      onOtworzMecz={szkicUkladu ? undefined : (m) => router.push(`/${sekcjaUrl}/${id}/mecz/${m.id}`)}
                      onPrzerwa={szkicUkladu ? undefined : (w) => {
                        const p = przerwy.find((x) => x.id === w.przerwaId);
                        setPrzerwaEdycja({ id: p?.id, wiersz: w.klucz, nazwa: p?.nazwa ?? '', od: w.od, do: w.do, opis: p?.opis ?? '' });
                      }}
                      formularzPrzerwy={przerwaEdycja?.wiersz ? { klucz: przerwaEdycja.wiersz, wezel: formularzPrzerwy() } : null}
                      onZapisz={zapiszUklad}
                      onAnuluj={() => void wczytaj()}
                    />
                  ) : terminarzZPrzerwami(meczePoTerminie, przerwy, turniej).map((w) => {
                    if (w.typ === 'przerwa') {
                      const klucz = w.przerwaId ?? `p-${w.od}`;
                      return (
                        <WierszPrzerwy
                          key={klucz}
                          od={w.od}
                          do={w.do}
                          nazwa={w.nazwa}
                          opis={w.opis}
                        />
                      );
                    }
                    if (w.typ === 'dzien') return <WierszDnia key={`d-${w.data}`} data={w.data} kolejka={kolejkaDnia(mecze, w.data)} />;
                    const m = w.mecz;
                    const edytowalny = godzinyEdycja && m.status === 'zaplanowany' && !czyWolnyLos(m)
                      && !(turniej.dataKonca && turniej.dataKonca > turniej.dataStartu && !m.zaplanowanyAt);
                    return (
                      <div key={m.id}>
                        {edytowalny ? (
                          <div className="flex items-center gap-2">
                            <div className="flex w-28 shrink-0 flex-col gap-1.5">
                              <input
                                type="time"
                                aria-label={`Godzina meczu M${m.numer}`}
                                value={godzinyEdycja[m.id] ?? ''}
                                onChange={(e) => setGodzinyEdycja((g) => (g ? { ...g, [m.id]: e.target.value } : g))}
                                className={`${inputCls} min-w-0 appearance-none px-2`}
                              />
                              {/* Arena tylko, gdy jest z czego wybierać. */}
                              {areny.length > 1 && (
                                <select
                                  aria-label={`Arena meczu M${m.numer}`}
                                  value={arenyEdycja[m.id] ?? ''}
                                  onChange={(e) => setArenyEdycja((a) => ({ ...a, [m.id]: e.target.value }))}
                                  className={`${inputCls} px-2 py-1.5 text-xs`}
                                >
                                  {!arenyEdycja[m.id] && <option value="">Arena…</option>}
                                  {areny.map((a) => <option key={a.id} value={a.id}>{a.nazwa}</option>)}
                                </select>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <KartaMeczu
                                mecz={m}
                                druzynyPoId={druzynyPoId}
                                meczePoId={meczePoId}
                                arenyPoId={arenyPoId}
                                grupyPoId={grupyPoId}
                              />
                            </div>
                          </div>
                        ) : (
                          <KartaMeczu
                            mecz={m}
                            druzynyPoId={druzynyPoId}
                            meczePoId={meczePoId}
                            arenyPoId={arenyPoId}
                            grupyPoId={grupyPoId}
                            przygaszona={czyWolnyLos(m)}
                            onClick={godzinyEdycja ? undefined : () => router.push(`/${sekcjaUrl}/${id}/mecz/${m.id}`)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {mecze.length > 0 && !podglad && zakladka === 'terminarz' && rozegranych > 0 && !szkicUkladu && (
                <p className="text-xs text-slate-400">
                  Rozegrano już {withCount(rozegranych, 'mecz', 'mecze', 'meczów')}, więc terminarz da się
                  tylko przesuwać, nie układać od nowa.
                </p>
              )}
            </div>
            )}
          </div>
        )}

        {/* „Zakończ turniej” pod terminarzem, nie nad nim: to ostatni ruch dnia. */}
        {zakladka === 'prowadz' && turniej.status === 'trwa' && !proba && !tylkoProwadzi && (
          <Button variant="outline" onClick={zakonczTurniej} className="w-full">
            Zakończ {slowo.biernik}
          </Button>
        )}

        {/* Ustawienia dla organizatora, admina i współorganizatora (178,
            2026-11-21). Współorganizatorowi brakuje tylko kasowania turnieju
            i nadawania praw dalej: tego RLS z 145 i tak by nie przepuścił. */}
        {(zakladka === 'ustawienia' || zakladka === 'wyglad') && uprawnienia?.mozeEdytowac && (
          <div key={wersjaUstawien} className={`space-y-5 ${maSzkic ? 'pb-24' : ''}`}>
            {/* Ta zakładka edytuje publiczną stronę turnieju (zakładka Info)
                razem z ustawieniami operacyjnymi (BLIK, zapisy) w jednym
                miejscu — świadomie, patrz komentarz przy `sekcjeMediow`
                niżej. Zdanie tutaj orientuje, dokąd się trafiło: kliknięcie
                „+ Dodaj zdjęcia" na Info otwiera WSZYSTKO poniżej, nie samą
                galerię, i bez tego zdania to zaskakuje. */}
            {/* WYGLĄD OSOBNO OD USTAWIEŃ (2026-11-27, test przed turniejem:
                „osobno strona wizualna, czyli Info, a osobno ustawienia
                działania”). Jedna wspólna kopia robocza i pasek „Zapisz zmiany”. */}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {zakladka === 'wyglad'
                ? 'To widzi każdy na zakładce Info: okładka, nazwa, opis, regulamin, zdjęcia i sponsorzy.'
                : 'Pod nazwą widać, co jest ustawione. Dotknij, żeby zmienić.'}
            </p>

            {zakladka === 'wyglad' && (<>
            {/* Okładka: miniatura na liście `/turnieje` i (od 2026-11-08)
                szeroki baner na górze strony turnieju. */}
            <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
              <h2 className="mb-3 text-sm font-semibold text-ink">Okładka</h2>
              <CoverUpload
                wariant="baner"
                currentUrl={turniej.okladkaUrl}
                path={`turnieje/${id}/cover`}
                onSaved={async (url) => {
                  try {
                    await setOkladkaTurnieju(id, url ?? null);
                    setTurniej((t) => (t ? { ...t, okladkaUrl: url ?? undefined } : t));
                  } catch { toast('Nie udało się zapisać okładki', 'error'); }
                }}
              />
            </div>

            <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Nazwa turnieju</label>
              <input
                defaultValue={szkic.nazwa ?? turniej.nazwa}
                onChange={(e) => ustawWSzkicu('nazwa', e.target.value, turniej.nazwa)}
                className={inputCls}
              />
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Opis</label>
              <textarea
                defaultValue={szkic.opis ?? turniej.opis ?? ''}
                onChange={(e) => ustawWSzkicu('opis', e.target.value, turniej.opis ?? '')}
                rows={3}
                className={inputCls}
              />
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Regulamin</label>
              <textarea
                defaultValue={szkic.regulamin ?? turniej.regulamin ?? ''}
                onChange={(e) => ustawWSzkicu('regulamin', e.target.value, turniej.regulamin ?? '')}
                rows={3}
                className={inputCls}
              />
            </div>

            {sekcjeMediow}
            </>)}

            {/* ZWIJANE WIERSZE (2026-12-23): na wierzchu bieżąca wartość, szczegóły
                po dotknięciu. Kolejność od tego, co zmienia się najczęściej.
                Klucze i kolejność: `lib/sekcjeUstawien.ts`. */}
            {zakladka === 'ustawienia' && (<div className="space-y-2">
            {wiersz('zapisy', 'Zapisy', turniej.status === 'zapisy'
              ? `Otwarte${turniej.zapisyDo ? ` do ${dzienMiesiac(turniej.zapisyDo)}` : ''}, ${turniej.wymagaAkceptacji ? 'zgłoszenia akceptujesz Ty' : 'drużyny wchodzą od razu'}`
              : 'Zamknięte', 'zapisyDo' in szkic || 'wymagaAkceptacji' in szkic, (<>
              {/* Termin graniczny obok ręcznego zamknięcia, nie zamiast niego:
                  data pilnuje zapisów, gdy organizator o nich zapomni, a
                  przycisk zamyka je wcześniej, gdy komplet zbierze się szybciej. */}
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Zapisy do</label>
              <PoleDaty
                aria-label="Zapisy do"
                defaultValue={(szkic.zapisyDo ?? turniej.zapisyDo ?? '').slice(0, 10)}
                max={szkic.dataStartu ?? turniej.dataStartu}
                onChange={(e) => {
                  const zBazy = turniej.zapisyDo ? `${turniej.zapisyDo.slice(0, 10)}T23:59:59` : '';
                  ustawWSzkicu('zapisyDo', e.target.value ? `${e.target.value}T23:59:59` : '', zBazy);
                }}
                className={inputCls}
              />
              <p className="text-xs text-slate-400">
                Po tym dniu nikt nie zgłosi drużyny. Puste = zapisy zamykasz ręcznie.
              </p>

              <ToggleRow
                label="Zgłoszenia wymagają akceptacji"
                desc="Drużyna zgłasza się i czeka na Twoją decyzję. Wyłącz, żeby wchodziły od razu."
                checked={szkic.wymagaAkceptacji ?? turniej.wymagaAkceptacji}
                onChange={(v) => ustawWSzkicu('wymagaAkceptacji', v, turniej.wymagaAkceptacji)}
              />
              {/* W trakcie turnieju zapisy i tak są zamknięte, a ten przycisk
                  przestawiał status z „trwa” na „zamknięte zapisy”. */}
              {(turniej.status === 'zapisy' || turniej.status === 'zamkniete_zapisy') && (
                <Button variant="outline" onClick={zamknijLubOtworzZapisy} className="min-h-[44px] w-full">
                  {turniej.status === 'zamkniete_zapisy' ? 'Otwórz zapisy' : 'Zamknij zapisy'}
                </Button>
              )}
            </>))}

            {wiersz('termin', 'Termin i miejsce', `${turniej.dataKonca && turniej.dataKonca > turniej.dataStartu ? etykietaTerminuTurnieju(turniej) : etykietaTerminu(turniej.dataStartu, turniej.godzinaStartu)}${turniej.miejsceNazwa ? ` · ${turniej.miejsceNazwa}` : ''}`, 'dataStartu' in szkic || 'dataKonca' in szkic || 'godzinaStartu' in szkic || 'miejsceNazwa' in szkic, (<>
              {/* `items-end` + `min-w-0`: pola daty i godziny w Safari mają własną
                  minimalną szerokość i wychodziły poza kartę (zgłoszenie 2026-11-22). */}
              <div className="grid grid-cols-2 items-end gap-3">
                <div className="min-w-0">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Data startu</label>
                  <PoleDaty
                    defaultValue={szkic.dataStartu ?? turniej.dataStartu}
                    onChange={(e) => ustawWSzkicu('dataStartu', e.target.value, turniej.dataStartu)}
                    aria-label="Data startu"
                    className={inputCls}
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Godzina startu</label>
                  <input
                    type="time"
                    defaultValue={szkic.godzinaStartu ?? (turniej.godzinaStartu ?? '').slice(0, 5)}
                    onChange={(e) => ustawWSzkicu('godzinaStartu', e.target.value, (turniej.godzinaStartu ?? '').slice(0, 5))}
                    className={`${inputCls} min-w-0 appearance-none`}
                  />
                </div>
              </div>
              {/* The end date decides whether this is a league (`czyLiga`), and
                  until 2026-12-25 it could only be set in the database. */}
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Ostatni dzień (opcjonalnie)</label>
              <PoleDaty
                aria-label="Ostatni dzień"
                defaultValue={szkic.dataKonca ?? turniej.dataKonca ?? ''}
                min={szkic.dataStartu ?? turniej.dataStartu}
                onChange={(e) => ustawWSzkicu('dataKonca', e.target.value, turniej.dataKonca ?? '')}
                className={inputCls}
              />
              <p className="text-xs text-slate-400">
                Tylko gdy gracie dłużej niż jeden dzień. Rozgrywki dłuższe niż tydzień pokażą się w Bojo jako liga.
              </p>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Miejsce</label>
              <input
                defaultValue={szkic.miejsceNazwa ?? turniej.miejsceNazwa ?? ''}
                maxLength={80}
                onChange={(e) => ustawWSzkicu('miejsceNazwa', e.target.value, turniej.miejsceNazwa ?? '')}
                className={inputCls}
              />
            </>))}

            {wiersz('druzyny', 'Drużyny i składy', `Do ${withCount(turniej.maxDruzyn, 'drużyny', 'drużyn', 'drużyn')}, skład do ${withCount(turniej.maxZawodnikow, 'osoby', 'osób', 'osób')}`, 'maxDruzyn' in szkic || 'maxZawodnikow' in szkic || 'kapitanZmieniaNazwe' in szkic, (<>
              <div className="grid grid-cols-2 items-end gap-3">
                <div className="min-w-0">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Maks. drużyn</label>
                  <input
                    type="number" min={2} max={64}
                    defaultValue={szkic.maxDruzyn ?? turniej.maxDruzyn}
                    onChange={(e) => ustawWSzkicu('maxDruzyn', Number(e.target.value), turniej.maxDruzyn)}
                    className={inputCls}
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Maks. zawodników w drużynie</label>
                  <input
                    type="number" min={1} max={40}
                    defaultValue={szkic.maxZawodnikow ?? turniej.maxZawodnikow}
                    onChange={(e) => ustawWSzkicu('maxZawodnikow', Number(e.target.value), turniej.maxZawodnikow)}
                    className={inputCls}
                  />
                </div>
              </div>
              {/* 187: zmiana nazwy przez kapitana. Pilnuje jej wyzwalacz w bazie;
                  wycofanie drużyny kapitan może już tylko poprosić organizatora. */}
              <label htmlFor="nazwa-kapitana" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Kapitan może zmienić nazwę drużyny</label>
              <select
                id="nazwa-kapitana"
                defaultValue={szkic.kapitanZmieniaNazwe ?? turniej.kapitanZmieniaNazwe}
                onChange={(e) => ustawWSzkicu('kapitanZmieniaNazwe', e.target.value as KapitanZmieniaNazwe, turniej.kapitanZmieniaNazwe)}
                className={inputCls}
              >
                <option value="do_zamkniecia_zapisow">Do zamknięcia zapisów</option>
                <option value="zawsze">Zawsze</option>
                <option value="nigdy">Nigdy (zmienia tylko organizator)</option>
              </select>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Wycofać drużynę może tylko organizator. Kapitan wysyła prośbę o wycofanie.
              </p>
            </>))}

            {wiersz('wpisowe', 'Wpisowe', `${maWpisowe(turniej) ? `${kwotaWpisowego(turniej) ?? 'Bez podanej kwoty'} od drużyny` : 'Bez wpisowego'}${maWpisowe(turniej) ? (blikTelefon ? ', BLIK podany' : ', bez numeru BLIK') : ''}`, 'wpisoweGrosze' in szkic || 'wpisoweBezKwoty' in szkic, (<>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Wpisowe za drużynę (zł)</label>
              <input
                type="text" inputMode="decimal"
                defaultValue={(() => {
                  const g = szkic.wpisoweGrosze ?? turniej.wpisoweGrosze;
                  return g > 0 ? String(g / 100) : '';
                })()}
                placeholder="0"
                onChange={(e) => ustawWSzkicu(
                  'wpisoweGrosze',
                  Math.max(0, Math.round((parseFloat(e.target.value.replace(',', '.')) || 0) * 100)),
                  turniej.wpisoweGrosze,
                )}
                className={inputCls}
              />
              <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={szkic.wpisoweBezKwoty ?? turniej.wpisoweBezKwoty}
                  onChange={(e) => ustawWSzkicu('wpisoweBezKwoty', e.target.checked, turniej.wpisoweBezKwoty)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300"
                />
                <span>
                  Wpisowe jest, ale nie podawaj kwoty
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Strona turnieju i udostępniany link pokażą „Wpisowe od drużyny” bez ceny. Kwota wyżej może zostać pusta.
                  </span>
                </span>
              </label>
            {maWpisowe(turniej) && (
              <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-700">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Numer BLIK do wpisowego {blikTelefon && <span className="font-normal text-primary-700">(zapisany)</span>}
                </label>
                <div className="flex gap-2">
                  <input
                    value={blikWpis}
                    onChange={(e) => setBlikWpis(formatBlikPhone(e.target.value))}
                    placeholder="500 600 700"
                    className={inputCls}
                  />
                  <Button size="sm" onClick={zapiszBlikAkcja} disabled={blikPhoneDigits(blikWpis).length !== 9} className="shrink-0">
                    Zapisz
                  </Button>
                </div>
                <p className="text-xs text-slate-400">Zobaczą go kapitanowie zgłoszonych drużyn.</p>
              </div>
            )}

            </>))}

            {wiersz('zasady', 'Zasady gry', `${FORMAT_LABEL[turniej.format]}, ${opisCzasuMeczu(turniej)}${turniej.skladUkryty ? ', składy ukryte' : ''}${turniej.bezWynikow ? ', wyniki ukryte' : ''}`, zasadyEdycja !== null || 'format' in szkic, (<>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Format</label>
                <select
                  value={szkic.format ?? turniej.format}
                  disabled={mecze.length > 0}
                  onChange={(e) => ustawWSzkicu('format', e.target.value as Turniej['format'], turniej.format)}
                  className={inputCls}
                >
                  {(['grupy_puchar', 'grupy_finalowa', 'puchar', 'liga'] as const).map((f) => (
                    <option key={f} value={f}>{FORMAT_LABEL[f]}</option>
                  ))}
                </select>
                {mecze.length > 0 && (
                  <p className="mt-1 text-xs text-slate-500">Format zmienisz po usunięciu terminarza (Terminarz → Wygeneruj od nowa).</p>
                )}
              </div>
              <ZasadyGry
                format={szkic.format ?? turniej.format}
                sport={szkic.sport ?? turniej.sport}
                wartosci={zasadyEdycja ?? zasadyTurnieju}
                liczbaDruzyn={Math.max(liczDruzynyWTurnieju(druzyny), 0) || turniej.maxDruzyn}
                onChange={(z) => setZasadyEdycja((w) => {
                  const nowe = { ...(w ?? zasadyTurnieju), ...z };
                  // Powrót do wartości z bazy zdejmuje szkic zasad.
                  const bezZmian = (Object.keys(nowe) as (keyof WartosciZasad)[]).every((k) => taSamaZasada(nowe[k], zasadyTurnieju[k]));
                  return bezZmian ? null : nowe;
                })}
              />
              <p className="text-xs text-slate-500">Czas meczu i przerwa liczą godziny przy generowaniu terminarza. Zmiana nie przesuwa godzin w gotowym terminarzu, ale zegar meczu od razu liczy nowy czas.</p>
              <NiestandardoweZasady turniejId={id} />
            </>))}

            {wiersz('boiska', 'Boiska', areny.map((a) => a.nazwa).join(', ') || 'Żadnego jeszcze nie ma', Object.keys(szkicAren).length > 0, (<>
              <p className="text-xs text-slate-500 dark:text-slate-400">Każde miejsce, na którym w tym samym czasie gra się mecz.</p>
              {areny.map((a) => (
                <div key={a.id} className="flex items-center gap-2">
                  <input
                    defaultValue={szkicAren[a.id] ?? a.nazwa}
                    aria-label={`Nazwa areny ${a.nazwa}`}
                    onChange={(e) => {
                      const v = e.target.value;
                      setSzkicAren((s) => {
                        const nowy = { ...s };
                        if (v.trim() === a.nazwa || v.trim() === '') delete nowy[a.id]; else nowy[a.id] = v;
                        return nowy;
                      });
                    }}
                    className={inputCls}
                  />
                  {areny.length > 1 && (
                    <button onClick={() => usunAreneAkcja(a.id)} className="flex h-11 w-11 shrink-0 items-center justify-center text-slate-400 hover:text-red-500" aria-label={`Usuń arenę ${a.nazwa}`}>
                      <XIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
              <div className="flex gap-2">
                <input
                  value={nowaArenaNazwa}
                  onChange={(e) => setNowaArenaNazwa(e.target.value)}
                  placeholder="np. Hala B, Kort 1"
                  aria-label="Nazwa nowej areny"
                  className={inputCls}
                />
                <Button size="sm" variant="outline" onClick={dodajAreneAkcja} disabled={nowaArenaNazwa.trim().length < 1} className="shrink-0 inline-flex items-center gap-1.5">
                  <Plus className="h-4 w-4" /> Dodaj
                </Button>
              </div>
            </>))}

            {wiersz('ludzie', 'Ludzie', osoby.length === 0 ? 'Na razie tylko Ty. Dodaj kogoś do wpisywania wyników' : osoby.map((o) => o.imie ?? 'Bez nazwy').join(', '), false, (<>
              <p className="text-xs text-slate-500 dark:text-slate-400">Każdy loguje się na swoim koncie. Nie musisz nikomu dawać swojego.</p>
                {([
                  ['wspolorganizator', 'Współorganizatorzy', 'Mogą wszystko co Ty, poza usunięciem turnieju i przekazaniem organizacji. „Przekaż organizację” robi z tej osoby organizatora widocznego na stronie turnieju.'],
                  ['prowadzacy', 'Prowadzący mecze', opisRoliProwadzacego(turniej.sport)],
                ] as const).map(([rola, tytul, opis]) => {
                  const lista = osoby.filter((o) => (rola === 'wspolorganizator' ? o.mozeEdytowac : !o.mozeEdytowac && o.mozeProwadzic));
                  return (
                    <div key={rola} className="space-y-1.5">
                      <h3 className="text-sm font-medium text-ink">{tytul}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{opis}</p>
                      {lista.length === 0 && <p className="text-xs text-slate-400">Nikogo jeszcze nie ma.</p>}
                      {lista.map((o) => (
                        <div key={o.userId} className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{o.imie ?? 'Bez nazwy'}</span>
                          {/* PRZEKAZANIE (183): turniej przygotowany przez Bojo
                              dostaje prawdziwego organizatora na stronie. */}
                          {rola === 'wspolorganizator' && uprawnienia?.jestOrganizatorem && (
                            <button
                              onClick={() => przekazOrganizacjeAkcja(o.userId, o.imie)}
                              className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium text-primary-700 hover:bg-primary-50 dark:text-primary-400 dark:hover:bg-primary-950/40"
                            >
                              Przekaż organizację
                            </button>
                          )}
                          <button
                            onClick={() => usunWspolorganizatoraAkcja(o.userId, o.imie)}
                            className="flex h-11 w-11 shrink-0 items-center justify-center text-slate-400 hover:text-red-500"
                            aria-label={`Odbierz uprawnienia: ${o.imie ?? 'osoba'}`}
                          >
                            <XIcon className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                })}
                <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-700">
                  <p className="text-sm font-medium text-ink">Dodaj osobę</p>
                  <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900" role="group" aria-label="Rola nowej osoby">
                    {([['prowadzacy', 'Prowadzący mecze'], ['wspolorganizator', 'Współorganizator']] as const).map(([rola, etykieta]) => (
                      <button
                        key={rola}
                        type="button"
                        onClick={() => setRolaNowejOsoby(rola)}
                        aria-pressed={rolaNowejOsoby === rola}
                        className={`min-h-[36px] flex-1 rounded-md text-sm font-medium ${
                          rolaNowejOsoby === rola ? 'bg-white text-ink shadow-sm dark:bg-slate-700' : 'text-slate-500'
                        }`}
                      >
                        {etykieta}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      inputMode="email"
                      autoComplete="off"
                      value={emailWspolorganizatora}
                      onChange={(e) => setEmailWspolorganizatora(e.target.value)}
                      placeholder="E-mail"
                      aria-label="E-mail nowej osoby"
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      onClick={zaprosMailemAkcja}
                      disabled={!emailWspolorganizatora.includes('@') || wysylaMail}
                      className="inline-flex items-center justify-center gap-1.5"
                    >
                      {wysylaMail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Wyślij zaproszenie
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={dodajWspolorganizatoraAkcja}
                      disabled={!emailWspolorganizatora.includes('@')}
                      className="inline-flex items-center justify-center gap-1.5"
                    >
                      <Plus className="h-4 w-4" /> Dodaj od razu
                    </Button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    „Wyślij zaproszenie”: Bojo wyśle maila z przyciskiem „Dołącz jako
                    {rolaNowejOsoby === 'prowadzacy' ? ' prowadzący mecze' : ' współorganizator'}”, także do kogoś bez konta.
                    „Dodaj od razu”: gdy ta osoba ma już konto w Bojo na ten adres.
                  </p>
                  <div className="space-y-2 pt-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Nie znasz e-maila? Wyślij link WhatsAppem albo SMS-em. Po kliknięciu ta osoba zaloguje się
                      albo założy konto i dostanie wybraną rolę. Link działa raz.
                    </p>
                    <Button size="sm" variant="outline" onClick={zaprosLinkiem} className="w-full">
                      Zaproś linkiem ({rolaNowejOsoby === 'prowadzacy' ? 'prowadzący mecze' : 'współorganizator'})
                    </Button>
                    {wiadomoscZaproszenia && (
                      <div className="space-y-1.5">
                        <textarea
                          readOnly
                          value={wiadomoscZaproszenia}
                          rows={7}
                          onFocus={(e) => e.target.select()}
                          aria-label="Wiadomość z zaproszeniem"
                          className={inputCls}
                        />
                        <Button size="sm" variant="outline" onClick={() => kopiuj(wiadomoscZaproszenia, 'Wiadomość')} className="w-full">
                          Kopiuj wiadomość
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
            </>))}

            {wiersz('widocznosc', `Kto widzi ${slowo.biernik}`, KTO_WIDZI_TURNIEJ[turniej.widocznosc], 'widocznosc' in szkic, (<>
              <div>
                <SegmentedToggle
                  value={szkic.widocznosc ?? turniej.widocznosc}
                  onChange={(v) => ustawWSzkicu('widocznosc', v, turniej.widocznosc)}
                  ariaLabel="Widoczność turnieju"
                  options={[
                    // Three segments have to fit a phone, hence the shorter labels.
                    { value: 'publiczny', label: jestAdmin ? 'Na liście' : 'Na liście turniejów' },
                    { value: 'na_link', label: jestAdmin ? 'Z linku' : 'Tylko z linku' },
                    // Only an admin can read a hidden one, so only an admin gets to choose it (235).
                    ...(jestAdmin ? [{ value: 'ukryty' as const, label: 'Tylko admin' }] : []),
                  ]}
                />
                <p className="mt-1 text-xs text-slate-500">
                  „{jestAdmin ? 'Z linku' : 'Tylko z linku'}”: turnieju nie ma na liście w Bojo, ale każdy, kto dostanie link, go zobaczy.
                  {jestAdmin && ' „Tylko admin”: link też nie zadziała, dopóki tego nie zmienisz.'}
                </p>
              </div>
            </>))}

            {wiersz('dzien', liga ? 'Telewizor, plakat, instrukcja' : 'Dzień turnieju', 'Wyniki na telewizorze, plakat z kodem QR, instrukcja', 'ekranKomunikat' in szkic || 'ekranLink' in szkic || 'ekranLinkOpis' in szkic, (<>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ekran na telewizor albo projektor pokazuje bieżący mecz, wyniki, tabele i terminarz. Ogłoszenie i kod QR zbiórki też się na nim pokażą.
              </p>
              <label htmlFor="ekran-komunikat" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Ogłoszenie na ekranie</label>
              <textarea
                id="ekran-komunikat"
                defaultValue={szkic.ekranKomunikat ?? turniej.ekranKomunikat ?? ''}
                onChange={(e) => ustawWSzkicu('ekranKomunikat', e.target.value, turniej.ekranKomunikat ?? '')}
                rows={2}
                maxLength={280}
                placeholder="np. Gramy dla Marysi! Licytacja koszulki o 13:00 przy stoliku organizatora."
                className={inputCls}
              />
              <label htmlFor="ekran-link" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Link pod kodem QR (zbiórka, fundacja)</label>
              <input
                id="ekran-link"
                type="url"
                inputMode="url"
                defaultValue={szkic.ekranLink ?? turniej.ekranLink ?? ''}
                onChange={(e) => ustawWSzkicu('ekranLink', e.target.value, turniej.ekranLink ?? '')}
                maxLength={500}
                placeholder="np. zrzutka.pl/gramy-dla-marysi"
                className={inputCls}
              />
              <label htmlFor="ekran-link-opis" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Podpis przy kodzie</label>
              <input
                id="ekran-link-opis"
                defaultValue={szkic.ekranLinkOpis ?? turniej.ekranLinkOpis ?? ''}
                onChange={(e) => ustawWSzkicu('ekranLinkOpis', e.target.value, turniej.ekranLinkOpis ?? '')}
                maxLength={60}
                placeholder="np. Wesprzyj leczenie Marysi"
                className={inputCls}
              />
              <div className="border-t border-slate-100 pt-3 dark:border-slate-700">
                <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Otwórz ekran</p>
                <WyborEkranu adresTurnieju={adresTurnieju} sport={turniej.sport} />
              </div>
              {/* PLAKAT DO WYDRUKU (2026-12-02): kartka A4/A3 z kodem QR do
                  wyników na żywo, na drzwi hali i tablicę klubu. */}
              <div className="border-t border-slate-100 pt-3 dark:border-slate-700">
                <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Plakat do wydruku</p>
                <Link prefetch={false}
                  href={adresPlakatu(adresTurnieju)}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-ink hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
                >
                  <Printer className="h-4 w-4" aria-hidden /> Plakat A4/A3 z kodem QR do {turniej.bezWynikow ? 'terminarza' : 'wyników'}
                </Link>
                <Link prefetch={false}
                  href={adresInstrukcji(adresTurnieju)}
                  className="mt-2 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-ink hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
                >
                  <BookOpen className="h-4 w-4" aria-hidden /> Instrukcja dla kapitanów i zawodników
                </Link>
              </div>
              <div className="border-t border-slate-100 pt-3 dark:border-slate-700">
                <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Kto wpisuje wyniki</p>
                <Button variant="outline" onClick={() => naMiejsce('ustawienia', undefined, 'ludzie')} className="min-h-[44px] w-full">Dodaj osobę do stolika</Button>
              </div>
            </>))}

            {wiersz('usun', `Odwołaj albo usuń ${slowo.biernik}`, 'Drużyny dostaną powiadomienie o odwołaniu', false, (<>
              <div className="flex flex-wrap items-center gap-x-6">
                {turniej.status !== 'odwolany' && (
                  <button onClick={odwolaj} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-red-600 dark:text-slate-300">
                    <Ban className="h-4 w-4" /> Odwołaj {slowo.biernik}
                  </button>
                )}
                {uprawnienia?.jestOrganizatorem && (
                  <button onClick={usunTurniej} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-red-600 dark:text-slate-300">
                    <Trash2 className="h-4 w-4" /> Usuń {slowo.biernik}
                  </button>
                )}
              </div>
            </>))}

            </div>)}
          </div>
        )}
        </div>
      </main>
      {/* Przyklejony do dołu, nad dolną nawigacją: widać go niezależnie od
          tego, które pole się zmieniło. */}
      {(zakladka === 'ustawienia' || zakladka === 'wyglad') && maSzkic && (
        <div
          className="fixed inset-x-0 z-[1210] border-t border-slate-200 bg-white/95 backdrop-blur shadow-[0_-2px_16px_rgba(0,0,0,0.08)] dark:border-slate-700 dark:bg-slate-800/95"
          style={{ bottom: 'var(--bottom-nav-h)' }}
        >
          <div className="mx-auto flex max-w-2xl gap-2 px-4 py-3">
            <Button variant="outline" onClick={odrzucSzkic} disabled={zapisujeUstawienia} className="shrink-0">Odrzuć</Button>
            <Button onClick={zapiszSzkic} disabled={zapisujeUstawienia} className="flex-1">
              {zapisujeUstawienia ? 'Zapisuję…' : 'Zapisz zmiany'}
            </Button>
          </div>
        </div>
      )}
      {oknoPotwierdzenia}
      {oknoLinkow && <WyslijLinkiKapitanom turniej={turniej} adres={adresTurnieju} onZamknij={() => { setOknoLinkow(false); void wczytaj(); }} />}
    </div>
  );
}
