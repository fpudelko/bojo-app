'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { MessageCircle, Trophy, Plus, CalendarDays, Users as UsersIcon } from 'lucide-react';
import { clsx } from 'clsx';
import { useAuth } from '@/lib/auth';
import { policzNadchodzaceMoje } from '@/lib/events';
import { getMyGroups, getMyGroupsZTerminem } from '@/lib/groups';
import { rozmowyGrupZNieprzeczytanymi } from '@/lib/groupPosts';
import { pobierzNieprzeczytaneRozmowy, policzNieprzeczytane, type NieprzeczytanaRozmowa } from '@/lib/rozmowy';
import { withCount } from '@/lib/plural';
import { SHOW_TURNIEJE } from '@/lib/features';
import { ustawLicznikRozmow } from '@/lib/licznikRozmow';
import { WARSTWA } from '@/lib/warstwy';
import { useDlugieWcisniecie } from '@/lib/useDlugieWcisniecie';
import { groupIdFromPathname } from '@/lib/ekipaZeSciezki';
import { useAdmin } from '@/lib/admin';
import { ustawOknoAsystenta } from '@/lib/asystent/okno';

/**
 * Do ilu plakietka pokazuje dokładną liczbę, zanim przejdzie na "N+".
 *
 * BYŁO 9 i to łamało regułę zapisaną w `lib/rozmowy.ts`: „plakietka z LICZBĄ
 * nie ma prawa pokazywać czegoś innego, niż człowiek zobaczy po jej
 * dotknięciu". Przy 32 nieprzeczytanych pasek mówił „9+", a ekran `/rozmowy`
 * zaraz po dotknięciu — „32 nieprzeczytane wiadomości". Zgłoszone wprost jako
 * rozjechane liczniki. Powód istnienia limitu (plakietka nie ma rozpychać
 * kolumny paska) dotyczy dopiero liczb trzycyfrowych: "32" zajmuje tyle samo
 * miejsca co dawne "9+", więc próg 99 kosztuje zero pikseli w każdym realnym
 * przypadku, a usuwa rozjazd.
 */
const LIMIT_LICZNIKA = 99;
function BallIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6.5 L10 10 L14 10 Z" />
      <path d="M10 10 L7 11.5 M14 10 L17 11.5 M10 10 L9 13.5 M14 10 L15 13.5 M9 13.5 L12 15 L15 13.5" />
    </svg>
  );
}

// PIĘĆ MIEJSC, PIĘĆ RÓŻNYCH RZECZY. Poprzedni układ (Znajdź grę · Mapa · +
// · Moje · Grupy) łamał trzy rzeczy naraz:
//
//  • „Znajdź grę" i „Mapa" odpowiadały na to samo pytanie — gdzie coś dla mnie
//    jest — tylko innym widokiem tych samych danych. Widok listy kontra mapy to
//    przełącznik WEWNĄTRZ jednego ekranu, nie dwa miejsca w pasku; zjadały 40%
//    nawigacji. „Szukaj" prowadzi dziś na `/mapa` (Lista/Mapa i Gry/Obiekty
//    w jednym pasku), `/wydarzenia` zostaje żywe, ale przestaje być celem paska.
//  • „Znajdź grę" było czasownikiem wśród samych miejsc.
//  • „Moje" nie miało dopełnienia (moje co?), a „Grupy" kłóciło się z „ekipą",
//    której produkt używa wszędzie indziej.
//
// Zwolnione miejsce dostają ROZMOWY. Pętla powrotu w tej aplikacji to „ktoś
// napisał" — a rozmowy nie miały własnego wejścia: panel wszystkich
// nieprzeczytanych otwierało PRZYTRZYMANIE „Moje", czyli gest, którego nikt
// nie odkryje sam. Wskaźnik nieprzeczytanych wisiał nad ikonami, które
// o wiadomościach nie mówiły nic; dziś siedzi na ikonie podpisanej „Rozmowy",
// jako różowa plakietka z LICZBĄ.
// KOLEJNOŚĆ: Mecze · Szukaj · ＋ · Rozmowy · Ekipy.
//
// OD 2026-12-05 (decyzja właściciela): Mecze · Szukaj · ＋ · TURNIEJE · Ekipy.
// Turnieje robią dziś najwięcej ruchu, a rozmowy prowadzi jedna ekipa.
// Rozmowy wychodzą z paska do chmurki obok dzwonka (`PrzyciskRozmow`),
// z tą samą różową LICZBĄ (`lib/licznikRozmow.ts`, liczona tutaj).
// Przy `SHOW_TURNIEJE = false` Rozmowy wracają na to miejsce.
//
// „Moje mecze" na PIERWSZEJ pozycji, bo to jest dom zalogowanego. Człowiek
// wraca do Bojo, żeby zobaczyć SWOJĄ grę — czy się odbędzie, kto doszedł, o
// której się zbieramy — a nie żeby szukać nowej. Szukanie to czynność
// jednorazowa na ekipę; oglądanie swojego meczu powtarza się co drugi dzień.
//
// „Rozmowy" tuż przy środkowym „＋", bo to drugi najczęstszy powód otwarcia
// aplikacji („ktoś wypadł?", „o której jutro?").
//
// Zastrzeżenie, świadomie przyjęte: świeże konto zobaczy na pierwszej pozycji
// pusty ekran. Pusty stan da się napisać dobrze — złej kolejności nie da się
// nadrobić niczym.
// „Szukaj" prowadzi na `/mapa?gry=1`, czyli od razu do OTWARTYCH MECZÓW, nie do
// katalogu boisk. Pytanie, z którym człowiek tu wchodzi, brzmi „w co mogę dziś
// zagrać", a nie „jakie są w okolicy boiska" — boisko bez meczu to informacja
// dopiero na drugim kroku. Lista gier jest przy tym gotowa od razu:
// `getPublicEvents()` pobiera wszystkie otwarte mecze naraz, niezależnie od
// kadru mapy, więc nie wymaga ani przybliżania, ani zgody na lokalizację.
//
// `href` zostaje CZYSTĄ ŚCIEŻKĄ (`/mapa`) — po nim idzie dopasowanie stanu
// „wybrane", kropki i dymki niżej. Adres z parametrem siedzi osobno, w
// `hrefPelny`, żeby `?gry=1` nie rozsypało tamtych porównań.
const LEFT_ITEMS = [
  { href: '/moje-gry',   label: 'Mecze',  Icon: CalendarDays },
  { href: '/mapa', hrefPelny: '/mapa?gry=1', label: 'Szukaj', Icon: BallIcon },
] as const;

const RIGHT_ITEMS: readonly { href: '/rozmowy' | '/turnieje' | '/grupy'; label: string; Icon: typeof UsersIcon }[] = [
  SHOW_TURNIEJE
    ? { href: '/turnieje', label: 'Turnieje', Icon: Trophy }
    : { href: '/rozmowy', label: 'Rozmowy', Icon: MessageCircle },
  { href: '/grupy',   label: 'Ekipy',   Icon: UsersIcon },
];

const KLASA_NOWEGO = 'flex h-full flex-col items-center justify-center gap-0.5 pb-2 group';

function IkonaNowego() {
  return (
    <>
      <span className="flex h-12 w-12 -mt-4 items-center justify-center rounded-full bg-accent-500 text-[#1a1205] shadow-[0_8px_24px_rgba(245,166,35,0.35)] ring-4 ring-slate-950 group-active:scale-95 transition-transform">
        <Plus className="w-6 h-6" />
      </span>
      <span className="text-[10px] font-semibold text-slate-400 tracking-wide">Nowy</span>
    </>
  );
}

export default function BottomNav({ hidden = false }: { hidden?: boolean }) {
  const pathname = usePathname();
  // Badge queries follow route changes, but at most once per 30 s
  // (2026-12-05, "na dev wszystko potwornie długo się ładuje"): every tab
  // switch re-sent ~10 queries here, several of them chained. Returning to
  // the tab (`visibilitychange`) still refreshes at once, see `odswiezenie`.
  const kluczTrasy = useKluczOdswiezania(pathname, 30_000);
  const router = useRouter();
  const { user } = useAuth();
  const admin = useAdmin();
  const groupId = groupIdFromPathname(pathname);
  const nowyHref = groupId ? `/wydarzenia/nowe?group=${groupId}` : '/wydarzenia/nowe';

  // DOTS REMOVED (2026-12-05, owner's call): the bar no longer carries
  // blue/orange dots or the hints that explained them. Counts live on the
  // bell and the chat bubble in the header; the bar keeps only the green
  // number of upcoming matches. `aktualne` in each effect drops a response
  // that came back after the route changed again.
  // Liczba nadchodzących meczów na „Moje". Kropka mówi tylko „coś tu jest";
  // liczba mówi, ile masz zaklepanych gier — i to jest informacja, po którą
  // ktoś sięga codziennie, a nie raz przy zapaleniu wskaźnika.
  const [ileMoich, setIleMoich] = useState(0);
  useEffect(() => {
    if (!user) { setIleMoich(0); return; }
    let aktualne = true;
    policzNadchodzaceMoje(user.id)
      .then((v) => { if (aktualne) setIleMoich(v); })
      .catch(() => { if (aktualne) setIleMoich(0); });
    return () => { aktualne = false; };
  }, [user, kluczTrasy]);

  // Rozmowy z nieprzeczytanymi — mecze, ekipy I rozmowy prywatne — z jednej
  // funkcji w bazie (`pobierzNieprzeczytaneRozmowy`, migracja `206`), liczonej
  // tak samo jak lista na `/rozmowy`. Wcześniej pasek ściągał w tym miejscu
  // CAŁĄ historię rozmów z treścią, żeby wyliczyć jedną liczbę. Plakietka
  // z LICZBĄ nie może pokazywać czegoś innego, niż człowiek zobaczy po jej
  // dotknięciu.
  const [rozmowy, setRozmowy] = useState<NieprzeczytanaRozmowa[]>([]);
  // Licznik odświeżeń — pozwala przeliczyć pasek bez zmiany trasy (patrz
  // `visibilitychange` niżej).
  const [odswiezenie, setOdswiezenie] = useState(0);
  useEffect(() => {
    if (!user) { setRozmowy([]); return; }
    let aktualne = true;
    // Ekipy bierze tylko droga zapasowa (baza bez `206`), więc dopiero wtedy.
    pobierzNieprzeczytaneRozmowy(user.id, () => getMyGroups(user.id))
      .then((v) => { if (aktualne) setRozmowy(v); })
      .catch(() => { if (aktualne) setRozmowy([]); });
    return () => { aktualne = false; };
  }, [user, kluczTrasy, odswiezenie]);

  // POWRÓT NA KARTĘ PRZELICZA PASEK — dokładnie ten sam mechanizm, co na
  // ekranie `/rozmowy` (`RozmowyClient`, „Powrót na tę kartę odświeża listę").
  // Bez tego oba miejsca liczą to samo z DWÓCH niezależnych pobrań w różnych
  // chwilach: `/rozmowy` odświeżało się po powrocie z rozmowy, pasek nie —
  // i pokazywał liczbę sprzed przeczytania. Znacznik „widziano" siedzi
  // w `localStorage`, więc React sam się o nim nie dowie.
  useEffect(() => {
    const odswiez = () => {
      if (document.visibilityState === 'visible') setOdswiezenie((n) => n + 1);
    };
    document.addEventListener('visibilitychange', odswiez);
    return () => document.removeEventListener('visibilitychange', odswiez);
  }, []);

  // Wyliczane z jednej listy, żeby plakietka i dymki nie mogły się rozjechać.
  const nieprzeczytaneWiadomosci = policzNieprzeczytane(rozmowy);
  // Feeds the "Rozmowy" bubble next to the bell (`PrzyciskRozmow`).
  useEffect(() => { ustawLicznikRozmow(nieprzeczytaneWiadomosci); }, [nieprzeczytaneWiadomosci]);
  const idacDoGrupy = useRef(false);
  const otworzNajlepszaGrupe = async () => {
    if (!user || idacDoGrupy.current) return;
    idacDoGrupy.current = true;
    try {
      const grupy = await getMyGroupsZTerminem(user.id);
      const zNajblizszym = grupy.find((g) => g.nextEvent);
      if (zNajblizszym) { router.push(`/grupy/${zNajblizszym.id}`); return; }
      const nieprzeczytane = await rozmowyGrupZNieprzeczytanymi(user.id, grupy);
      router.push(nieprzeczytane[0] ? `/grupy/${nieprzeczytane[0].id}` : '/grupy');
    } catch {
      router.push('/grupy');
    } finally {
      idacDoGrupy.current = false;
    }
  };
  const gestGrupy = useDlugieWcisniecie(otworzNajlepszaGrupe);

  function NavLink({
    href, hrefPelny, label, Icon, licznik = 0, licznikKolor = 'bg-primary-700', licznikOpis, gest,
  }: {
    href: string;
    /** Adres do przejścia, gdy różni się od `href` — bo `href` służy tu także
        za tożsamość pozycji (stan „wybrane") i musi zostać
        czystą ścieżką. Dziś tylko „Szukaj": `/mapa` kontra `/mapa?gry=1`. */
    hrefPelny?: string;
    label: string; Icon: React.ComponentType<{ className?: string }>;
    /** Liczba na plakietce w prawym górnym rogu ikony. 0 nie renderuje nic
        (pusty pasek to nie jest informacja warta piksela), powyżej
        `LIMIT_LICZNIKA` pokazuje "99+", żeby plakietka nie rozpychała kolumny.
        Dziś dwie: nadchodzące mecze na "Mecze" i nieprzeczytane wiadomości
        na "Rozmowy". */
    licznik?: number;
    /** Tło plakietki. TEN SAM KSZTAŁT, INNY KOLOR — kształt mówi "policzalna
        rzecz", kolor mówi JAKA (AGENTS.md, Konwencje): zielony = stan (ile
        masz zaklepanych gier), bursztyn = wiadomości. Dwie różne geometrie dla
        dwóch liczb kazałyby uczyć się obu osobno. */
    licznikKolor?: string;
    /** Co ta liczba znaczy, dla czytnika ekranu — bez tego "3" przy Rozmowach
        czyta się tak samo jak "3" przy Meczach. */
    licznikOpis?: (n: number) => string;
    /** Handlery przytrzymania (`useDlugieWcisniecie`) — dziś tylko na „Ekipy"
        (skok do najbliższej ekipy, patrz `gestGrupy`), stąd opcjonalne.
        Rozłożone wprost na `<Link>`. */
    gest?: Record<string, unknown>;
  }) {
    const active = pathname === href || (href !== '/mapa' && pathname.startsWith(href + '/'));
    const opisy = licznik > 0 ? [licznikOpis ? licznikOpis(licznik) : withCount(licznik, 'nadchodzący mecz', 'nadchodzące mecze', 'nadchodzących meczów')] : [];
    const ariaSuffix = opisy.length > 0 ? `: ${opisy.join(', ')}` : '';
    return (
      <Link
        href={hrefPelny ?? href}
        aria-label={ariaSuffix ? `${label}${ariaSuffix}` : undefined}
        className={clsx(
          'flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold tracking-wide transition-colors',
          active ? 'text-accent-500 font-bold' : 'text-slate-400 hover:text-slate-200',
          gest && 'select-none [-webkit-touch-callout:none]',
        )}
        {...gest}
      >
        <span className="relative">
          <Icon className={clsx('w-5 h-5 transition-transform', active && 'scale-110')} />
          {licznik > 0 && (
            <span
              className={clsx(
                'absolute -right-2.5 -top-2 flex h-[15px] min-w-[15px] items-center justify-center rounded-full px-1 text-[9px] font-extrabold leading-none text-white ring-2 ring-slate-950',
                licznikKolor,
              )}
              aria-hidden="true"
            >
              {licznik > LIMIT_LICZNIKA ? `${LIMIT_LICZNIKA}+` : licznik}
            </span>
          )}
        </span>
        <span className="whitespace-nowrap">{label}</span>
      </Link>
    );
  }

  return (
    // Bez elementu-dystansu. Wcześniej stał tu <div className="h-16 md:hidden" />,
    // ale BottomNavGate montuje się w app/layout.tsx PO {children}, czyli poza
    // kontenerem `min-h-screen` strony — dystans nie odsuwał treści, tylko
    // wydłużał dokument o 64 px na każdej stronie. Miejsce dla paska robi teraz
    // zmienna --bottom-nav-h w globals.css; jej wartość musi się zgadzać
    // z `h-14` niżej.
    <nav
      // `data-pasek-dolny` ma dziś dwóch odbiorców. Pierwszy: regresja
      // wizualna — `scenariusze.spec.ts` chowa tym selektorem wszystko, co
      // przykleja się do dołu ekranu, zanim zrobi zrzut kafelka (powód
      // w `ukryjPaskiDolne()` tamże: pływający pasek wchodzi w zrzut elementu
      // i zasłania go za każdym razem inaczej). Drugi: `globals.css` chowa tym
      // samym selektorem pasek na czas otwartej klawiatury ekranowej — na iOS
      // Safari podnosi elementy `fixed` NAD klawiaturę, więc pasek lądował na
      // środku ekranu, na polu do pisania.
      data-pasek-dolny
      className={clsx(
        'fixed bottom-0 inset-x-0 bg-slate-950/95 backdrop-blur-sm border-t border-slate-700',
        WARSTWA.nawigacjaDolna,
        // `hidden`, nie odmontowanie — patrz komentarz w BottomNavGate.tsx.
        // `md:hidden` zostaje osobno: pasek i tak jest tylko na telefonie.
        hidden ? 'hidden' : 'md:hidden',
      )}
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Nawigacja dolna"
    >
      <div className="grid h-14 grid-cols-5 items-end">
        {LEFT_ITEMS.map((item) => {
          return (
            <NavLink
              key={item.href}
              {...item}
              licznik={item.href === '/moje-gry' ? ileMoich : 0}
            />
          );
        })}


        {/* Centre FAB — always accessible, can't be deselected. Na stronie
            konkretnej ekipy prowadzi do kreatora z już wybraną grupą — to jest
            "przycisk nowy tworzy mecz od razu przypisany do tej grupy". */}
        {admin ? (
          // Admins first (2026-12-28): the same plus opens the assistant, which
          // creates a match or a tournament; the forms are one tap further.
          <button
            type="button"
            onClick={() => ustawOknoAsystenta(true, 'nowy')}
            aria-label="Nowy mecz albo turniej"
            data-nowy-z-asystentem
            className={KLASA_NOWEGO}
          >
            <IkonaNowego />
          </button>
        ) : (
          <Link href={nowyHref} aria-label="Stwórz nowy mecz" className={KLASA_NOWEGO}>
            <IkonaNowego />
          </Link>
        )}

        {RIGHT_ITEMS.map((item) => {
          // ROZMOWY: LICZBA, NIE CHMURKA. Chmurka mówiła „ktoś napisał" i na
          // tym kończyła — nad ikoną podpisaną „Rozmowy" powtarzała słowo,
          // które i tak stoi obok. Liczba odpowiada na pytanie, które człowiek
          // faktycznie zadaje przed dotknięciem: ILE tego jest, czyli czy to
          // moment na przeczytanie, czy na później. Różowy zostaje — kolor
          // dalej niesie „wiadomości" w całej apce, więc związek z plakietkami
          // na kartach meczów i ekip jest zachowany.
          const licznik = item.href === '/rozmowy' ? nieprzeczytaneWiadomosci : 0;
          return (
            <NavLink
              key={item.href}
              {...item}
              licznik={licznik}
              licznikKolor="bg-accent-500 !text-[#1a1205]"
              licznikOpis={(n) => withCount(n, 'nieprzeczytana wiadomość', 'nieprzeczytane wiadomości', 'nieprzeczytanych wiadomości')}
              gest={item.href === '/grupy' ? gestGrupy : undefined}
            />
          );
        })}
      </div>
    </nav>
  );
}

/** A counter that moves with the route, but not more often than every `ms`.
 *  Leaving a place where things get read or decided (a chat, a match, a
 *  team) always counts: the badge must drop right after reading. */
const CZYTANIE = /^\/(rozmowy|wydarzenia\/|grupy\/|powiadomienia)/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Czy druga ścieżka to ta sama strona z uuid podmienionym na adres z nazwą
 *  albo numer meczu (`useAdresWPasku`, migracja 177). Wejście na mecz turnieju
 *  to trzy takie „zmiany trasy” w pół sekundy (2026-12-07): bez tego każda
 *  przeliczała liczniki od nowa. */
export function tenSamEkran(a: string, b: string): boolean {
  if (a === b) return true;
  const x = a.split('/');
  const y = b.split('/');
  // Różnica wolno tylko tam, gdzie po JEDNEJ stronie stoi uuid: dwa różne
  // uuid to dwa różne mecze, nie podmiana.
  return x.length === y.length && x.every((seg, i) => seg === y[i] || UUID.test(seg) !== UUID.test(y[i]));
}

function useKluczOdswiezania(sciezka: string, ms: number): number {
  const [klucz, setKlucz] = useState(0);
  const ostatnio = useRef<number | null>(null);
  const poprzednia = useRef(sciezka);
  useEffect(() => {
    const teraz = Date.now();
    const zMiejscaCzytania = CZYTANIE.test(poprzednia.current);
    const tenSam = tenSamEkran(poprzednia.current, sciezka);
    poprzednia.current = sciezka;
    if (tenSam && ostatnio.current !== null) return;
    if (ostatnio.current === null) { ostatnio.current = teraz; return; }
    if (!zMiejscaCzytania && teraz - ostatnio.current < ms) return;
    ostatnio.current = teraz;
    setKlucz((k) => k + 1);
  }, [sciezka, ms]);
  return klucz;
}
