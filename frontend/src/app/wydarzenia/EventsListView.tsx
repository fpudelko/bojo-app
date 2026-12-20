'use client';

import EkranLadowania from '@/components/ui/EkranLadowania';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { addDays, format } from 'date-fns';
import { pl } from 'date-fns/locale';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import {
  Bell, List, LocateFixed, MailOpen, Map as MapIcon, Navigation, Plus,
  Search, SlidersHorizontal, Users, X,
} from 'lucide-react';
import { getPublicEvents } from '@/lib/events';
import type { EventItem } from '@/types';
import { FOCUS_SPORTS, sportEmoji, sportLabel } from '@/lib/sports';
import { domyslneZFiltrow, logowanieDlaAlertu, zamiarAlertuZAdresu } from '@/lib/alerts';
import {
  filtryZAdresu, filtryDoAdresu, MIEJSCA_DOMYSLNIE, SORT_DOMYSLNY as SORT_Z_ADRESU,
} from '@/lib/filtryListy';
import { SHOW_GAME_ALERTS } from '@/lib/features';
import { EventBrowseCard } from '@/components/EventBrowseCard';
import SportChip from '@/components/ui/SportChip';
import FilterSheet from '@/components/ui/FilterSheet';
import RangeSlider from '@/components/ui/RangeSlider';
import Stepper from '@/components/ui/Stepper';
import WyborKiedy from '@/components/ui/WyborKiedy';
import { PROMIENIE_SUWAK_KM, indeksPromienia, promienZIndeksu } from '@/lib/miejscowosci';
import PrzyciskMojaLokalizacja from '@/components/ui/PrzyciskMojaLokalizacja';
import TytulEkranu from '@/components/layout/TytulEkranu';
import MobileIdentityRow from '@/components/layout/MobileIdentityRow';
import UzupelnijProfilBanner from '@/components/home/dashboard/UzupelnijProfilBanner';
import { useAuth } from '@/lib/auth';
import { getMyGroupIds } from '@/lib/groups';
import { useMyInvites } from '@/lib/useMyInvites';
import { isEventJoinable } from '@/lib/eventDates';
import { foldText, foldedIncludes, podpowiedzLiterowki } from '@/lib/searchText';
import { plural } from '@/lib/plural';
import { distanceKm, getCurrentLocation, geoErrorMessage } from '@/lib/geo';
import {
  etykietaGrupyDnia, filterByMinFreeSpots, filterByRadius, groupByDay,
  matchesDateFilter, multiLabel, sortEvents,
  type DateFilter, type EventRow, type SortBy,
} from '@/lib/eventFilters';

// react-leaflet wymaga window — ładowany tylko po stronie klienta, dopiero
// gdy użytkownik faktycznie przełączy się na widok mapy.
import PrzyciskZwinieciaListy from '@/components/map/PrzyciskZwinieciaListy';
import { useListaObokMapy } from '@/lib/listaObokMapy';

const GamesMapCanvas = dynamic(() => import('@/components/map/GamesMapCanvas'), {
  ssr: false,
  loading: () => <div className="mx-4 mt-3 flex h-[65vh] min-h-[420px] items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-400">Ładowanie mapy…</div>,
});

// Okno alertu otwiera się z jednego przycisku w pustym stanie — do paczki
// listy nie ma po co wchodzić, tym samym wzorcem co mapa wyżej.
const AlertSetupDialog = dynamic(() => import('@/components/home/AlertSetupDialog'), { ssr: false });

const SORT_OPTIONS: { value: SortBy; label: string }[] = [
  { value: 'termin',    label: 'Najbliższy termin' },
  { value: 'odleglosc', label: 'Najbliżej mnie' },
  { value: 'miejsca',   label: 'Najwięcej wolnych miejsc' },
];

/** Domyślne sortowanie. Wydzielone, bo licznik filtrów musi wiedzieć,
 *  czym jest „nic nie zmieniałem", a `useState` to za mało. */
// SORT_DOMYSLNY i MIN_SPOTS_DOMYSLNIE mieszkają teraz w `lib/filtryListy.ts`
// razem z resztą wartości domyślnych — adres i ekran muszą je znać tak samo,
// bo inaczej „domyślne nie ląduje w adresie" rozjechałoby się z tym, co ekran
// uważa za domyślne.
const SORT_DOMYSLNY = SORT_Z_ADRESU;


// Cztery suwaki modala filtrów — zakresy ustalone raz, żeby nie były dowolnością
// przy każdej zmianie. Skrajna prawa pozycja = brak ograniczenia (D2/D3 planu).
// DATE_SLIDER_VALUES/LABELS zniknęły 2026-09-14 — „Kiedy" to dziś cztery
// przyciski w jednej linii (`components/ui/WyborKiedy.tsx`), nie suwak.
// RADIUS_MIN/RADIUS_MAX (1–20 km, liniowo) zniknęły 2026-09-14 — suwak
// odległości chodzi po skali `PROMIENIE_SUWAK_KM` z `lib/miejscowosci.ts`,
// wspólnej dla obu arkuszy filtrów.
// PRICE_MIN/MAX/STEP zniknęły 2026-09-14 razem z filtrem ceny — uzasadnienie
// przy `minFreeSpots` niżej.
// Wolne miejsca: domyślnie 1, w górę do 99. Dawne `14` (skład 7v7) odcinało
// pytanie „szukamy miejsca dla ośmiu" na większych meczach.
const MIN_SPOTS_MIN = 0;
const MIN_SPOTS_MAX = 99;
const MIN_SPOTS_DOMYSLNIE = MIEJSCA_DOMYSLNIE;

const PAGE_SIZE = 20;

/**
 * Lista publicznych meczów — sama treść, bez <Header/> i bez `min-h-screen`.
 *
 * Rozdzielona od EventsListClient, bo ten sam widok służy za tło ekranu
 * logowania (components/auth/LoginBackdrop.tsx). Gdyby renderował własny
 * nagłówek, na /logowanie byłyby dwa.
 */
export default function EventsListView({ widzianoWczesniej, zarzadzaAdresem = false }: {
  /** Znacznik „ostatnio widziano listę" SPRZED nadpisania go przez
   *  `EventsListClient.tsx` — `undefined` (jeszcze nie odczytane) i `null`
   *  (pierwsza wizyta w ogóle) świadomie NIE oznaczają żadnej karty jako
   *  nową: na pierwszej wizycie każde wydarzenie byłoby „nowe", co zalałoby
   *  listę kropkami zamiast wskazać coś konkretnego. Bez propa (tło ekranu
   *  logowania) żadna karta nigdy nie jest nowa. */
  widzianoWczesniej?: string | null;
  /**
   * Czy TEN egzemplarz listy jest właścicielem adresu strony.
   *
   * MUSI BYĆ WYŁĄCZONE DOMYŚLNIE, bo `EventsListView` renderuje się także jako
   * TŁO EKRANU LOGOWANIA (`components/auth/LoginBackdrop.tsx`). Bez tego
   * przełącznika synchronizacja filtrów przepisywała adres `/logowanie`
   * i zjadała jego parametry — `mode=rejestracja` (przycisk „Dołącz" w pasku
   * przestawał otwierać zakładanie konta), a także `next` i `powod`, czyli
   * całą ścieżkę powrotu po zalogowaniu. Złapały to dopiero zrzuty ekranu:
   * `rejestracja-formularz` pokazał formularz LOGOWANIA.
   *
   * To ta sama pułapka, którą `EventsListClient` obchodzi przy znaczniku
   * „widziano listę" — tło ekranu logowania nie jest wizytą na liście i nie
   * jest też jej adresem. Domyślnie WYŁĄCZONE, bo pomyłka w tę stronę kosztuje
   * tylko utratę funkcji na jednym ekranie, a w drugą — psuje logowanie.
   */
  zarzadzaAdresem?: boolean;
} = {}) {
  // Jedno źródło relacji do meczu. Wcześniej strona wołała useMyParticipation()
  // ORAZ useMyInvites(), a oba pobierają getMyParticipationMap — to samo
  // zapytanie leciało dwa razy na każde wejście.
  //
  // Uwaga przy ewentualnej zmianie: useMyParticipation zwracało `undefined`
  // dla wylogowanego, a to `statusFor` zawsze zwraca obiekt ze statusem 'none'.
  // Render wychodzi ten sam, bo STATUS_CHIP w EventBrowseCard nie ma klucza
  // 'none' — gdyby kiedyś doszedł, ta równoważność przestaje działać.
  const { user } = useAuth();
  // Czy ten człowiek ma w ogóle jakąś ekipę. Potrzebne WYŁĄCZNIE do pustego
  // stanu: komuś bez ekipy pusta lista otwartych gier nie mówi nic poza
  // „tu nic nie ma", a najkrótsza droga do pierwszego meczu prowadzi przez
  // kod od kolegów, nie przez zakładanie własnego meczu.
  // `null` = jeszcze nie wiemy; wtedy pusty stan zachowuje się jak dotąd.
  const [mamEkipe, setMamEkipe] = useState<boolean | null>(null);
  useEffect(() => {
    if (!user) { setMamEkipe(null); return; }
    let aktualne = true;
    getMyGroupIds(user.id)
      .then((ids) => { if (aktualne) setMamEkipe(ids.length > 0); })
      .catch(() => { if (aktualne) setMamEkipe(null); });
    return () => { aktualne = false; };
  }, [user]);
  const { statusFor, openCount: inviteCount, loading: relacjeLaduja } = useMyInvites();

  const [allEvents, setAllEvents] = useState<EventItem[]>([]);
  const [ladujeListe, setLoading] = useState(true);
  // The cards wait for the player's own relation ("Grasz ✓", the frame) as
  // well, so they are not redrawn a moment after showing (2026-12-07).
  const loading = ladujeListe || relacjeLaduja;
  const [loadError, setLoadError] = useState(false);

  const [query, setQuery] = useState('');
  const [sports, setSports] = useState<string[]>([]);
  const [dateFilter, setDateFilter] = useState<DateFilter>('wszystkie');
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  // WOLNE MIEJSCA: domyślnie 1 — 2026-09-14, zgłoszone wprost. `1` znaczy
  // „pokaż mecze, do których da się wejść", czyli to, po co ktoś otwiera listę
  // meczów; `0` (dowolna liczba, z kompletami) zostaje o jedno dotknięcie „−"
  // niżej, a pusty stan mówi o tym wprost.
  const [minFreeSpots, setMinFreeSpots] = useState(MIN_SPOTS_DOMYSLNIE);
  // FILTR CENY ZNIKNĄŁ (zgłoszone wprost). Pytał o górny limit w złotych,
  // a mecze w Bojo są albo za darmo, albo za kilkanaście złotych od osoby —
  // suwak 0–100 zł rozstrzygał wybór, którego nikt nie ma. Cena stoi na karcie
  // meczu i to wystarcza. `filterByMaxPrice` odeszło razem z nim
  // z `lib/eventFilters.ts`: helper bez wywołania to martwy kod.
  //
  // `onlyFreeSpots`/`onlyNoCost` odeszły przy tej samej okazji. Były już
  // martwe: żadna kontrolka ich nie ustawiała, więc wisiały na stałe
  // na `false`, a `liczbaFiltrow` i `hasFilters` liczyły je co render.
  const [sortBy, setSortBy] = useState<SortBy>(SORT_DOMYSLNY);

  // FILTRY ŻYJĄ W ADRESIE STRONY — od 2026-09-15, dwa zgłoszenia naraz:
  // „kliknięcie «Powiadom mnie» gubi wszystko" i „filtry nie przeżywają
  // odświeżenia ani powrotu". Oba to ten sam brak: stan filtrów siedział
  // wyłącznie w pamięci komponentu, więc przekierowanie na logowanie kasowało
  // razem z nim powód, dla którego ktoś tam kliknął.
  //
  // `window.location.search`, NIE `useSearchParams()`. `/wydarzenia` jest
  // trasą PRERENDEROWANĄ (`○` w wyniku builda), a ten hook wymusza na takiej
  // trasie bail-out do CSR i wywraca build produkcyjny na
  // `missing-suspense-with-csr-bailout` — pułapka opisana w AGENTS.md. Odczyt
  // po zamontowaniu omija ją w całości i nie wymaga `<Suspense>` wokół całej
  // listy. Ten sam wzorzec co `backHref` w `boisko/[id]/VenueDetailClient`.
  const [odczytanoAdres, setOdczytanoAdres] = useState(false);
  useEffect(() => {
    if (!zarzadzaAdresem) { setOdczytanoAdres(true); return; }
    // Powrót z logowania z `alert=1` otwiera okno od razu — to jest druga
    // połowa naprawy „kliknięcie «Powiadom mnie» gubi wszystko": pierwsza
    // przywraca filtry, ta przywraca ZAMIAR.
    const { otworz, adres } = zamiarAlertuZAdresu(window.location.pathname + window.location.search);
    if (otworz) {
      window.history.replaceState(null, '', adres);
      setOknoAlertu(true);
    }
    const f = filtryZAdresu(window.location.search);
    setSports(f.sports);
    setDateFilter(f.dateFilter);
    setRadiusKm(f.radiusKm);
    setMinFreeSpots(f.minFreeSpots);
    setSortBy(f.sortBy);
    setQuery(f.query);
    setOdczytanoAdres(true);
    // Pusta lista zależności jest tu celem: adres czytamy RAZ, przy montażu.
    // `zarzadzaAdresem` nie zmienia się w trakcie życia egzemplarza — jest
    // stałą miejsca renderowania, a nie stanem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mobile-only przełącznik lista/mapa (D9) — desktop zawsze pokazuje listę,
  // ma już osobny link „Mapa boisk" w nawigacji.
  const [viewMode, setViewMode] = useState<'lista' | 'mapa'>('lista');
  // lg+: list and map side by side, no switch; the list can be collapsed.
  const { szeroki, zwinieta: listaZwinieta, przelacz: przelaczListe } = useListaObokMapy();
  const pokazMape = viewMode === 'mapa' || szeroki;

  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  // Geolokalizacja żądana z osobnej pigułki „Sortuj" ma własny stan zajętości,
  // niezależny od geoBusy modala (promień) — to dwa różne triggery (D5).
  const [sortGeoBusy, setSortGeoBusy] = useState(false);

  // Modal filtrów — wybory są szkicem, aplikują się dopiero na „Pokaż N meczów"
  // (styl Booking: wybierz kilka rzeczy, potem zatwierdź). Zamknięcie przez
  // tło/X/Escape odrzuca szkic bez dotykania prawdziwego stanu. Sortuj już nie
  // jest tu draftowane — ma własną, natychmiast-aplikującą pigułkę (D5).
  const router = useRouter();
  const [sheetOpen, setSheetOpen] = useState(false);

  /**
   * NAJBLIŻSZE, GDY TYLKO WOLNO — bez wyskakującego pytania na wejściu.
   *
   * „Co jest koło mnie" to pytanie, które zadaje ktoś wchodzący na tę listę;
   * sortowanie po terminie odpowiada na inne („co najwcześniej"), więc pierwszą
   * rzeczą bywał mecz przez pół miasta. Ale prośba o lokalizację wyświetlona
   * w sekundzie wejścia, zanim człowiek zobaczył cokolwiek, to najskuteczniejszy
   * sposób na „Nie zezwalaj" — i wtedy odległość przepada na zawsze.
   *
   * Stąd: pytamy TYLKO tych, którzy już kiedyś zgodzili się w tej przeglądarce
   * (`permissions.query` mówi to bez pokazywania okna). Reszta dostaje kolejność
   * po terminie i widoczne zaproszenie „Pokaż najbliższe" — czyli prośbę
   * z kontekstem, w momencie, w którym sama o nią prosi.
   */
  useEffect(() => {
    let aktualne = true;
    (async () => {
      try {
        const zgoda = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
        if (!aktualne || zgoda?.state !== 'granted') return;
        const res = await getCurrentLocation();
        if (!aktualne || !res.ok) return;
        setUserPos({ lat: res.lat, lng: res.lng });
        setSortBy('odleglosc');
      } catch { /* przeglądarka bez `permissions` — zostaje kolejność po terminie */ }
    })();
    return () => { aktualne = false; };
  }, []);

  /** Ile zawężeń jest włączonych — liczba na ikonie filtrów.
   *
   *  Schowanie pigułek za ikoną ma jedną cenę: znika widok tego, co się
   *  ustawiło. Bez tej liczby człowiek, który wczoraj zaznaczył „za darmo",
   *  dziś widzi krótką listę i nie ma jak zgadnąć dlaczego. Liczba jest
   *  zamiennikiem tamtej widoczności, nie ozdobą.
   *
   *  Sortowanie liczy się TYLKO gdy inne niż domyślne: kolejność zawsze
   *  jakaś jest, więc „1 filtr" na czystym ekranie byłoby kłamstwem. */
  const liczbaFiltrow = [
    sports.length > 0,
    dateFilter !== 'wszystkie',
    radiusKm !== null,
    // Od ODCHYLENIA OD DOMYŚLNEJ JEDYNKI, nie od zera: domyślne „co najmniej
    // jedno wolne miejsce" jest stanowiskiem aplikacji („pokazujemy mecze, do
    // których da się wejść"), tak samo jak to, że lista nie pokazuje meczów
    // z przeszłości. Plakietka ma mówić „coś USTAWIŁEŚ".
    minFreeSpots !== MIN_SPOTS_DOMYSLNIE,
    sortBy !== SORT_DOMYSLNY,
  ].filter(Boolean).length;
  const [draftDate, setDraftDate] = useState<DateFilter>(dateFilter);
  const [draftRadius, setDraftRadius] = useState<number | null>(radiusKm);
  const [draftMinFreeSpots, setDraftMinFreeSpots] = useState(minFreeSpots);

  const openSheet = () => {
    setDraftDate(dateFilter);
    setDraftRadius(radiusKm);
    setDraftMinFreeSpots(minFreeSpots);
    setSheetOpen(true);
  };

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setAllEvents(await getPublicEvents());
    } catch {
      // Wcześniej błąd był połykany i wyglądał identycznie jak „brak meczów" —
      // użytkownik nie miał jak odróżnić awarii sieci od pustej listy.
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /** Commit szkicu z modala filtrów. Tylko promień wymaga tu zgody na
   *  lokalizację (sortowanie „Najbliżej mnie" pyta o nią osobno, z własnej
   *  pigułki — patrz onClick w pasku Sortuj). Przy odmowie promień wyłącza
   *  się, żeby lista nie została w niespójnym stanie. */
  const applyDraft = async () => {
    setGeoError(null);
    setDateFilter(draftDate);
    setMinFreeSpots(draftMinFreeSpots);
    const needsGeo = draftRadius != null && !userPos;
    if (!needsGeo) {
      setRadiusKm(draftRadius);
      return;
    }
    setGeoBusy(true);
    const res = await getCurrentLocation();
    setGeoBusy(false);
    if (res.ok) {
      setUserPos({ lat: res.lat, lng: res.lng });
      setRadiusKm(draftRadius);
    } else {
      setGeoError(geoErrorMessage(res.kind));
      setRadiusKm(null);
    }
  };

  const clearDraft = () => {
    setDraftDate('wszystkie');
    setDraftRadius(null);
    setDraftMinFreeSpots(MIN_SPOTS_DOMYSLNIE);
  };

  /** Baza filtrowania wspólna dla wyniku realnego i podglądu w modalu — bez
   *  filtra daty, bo `previewRows` nakłada `draftDate` osobno (patrz niżej). */
  const baseForPreview = useMemo(() => {
    const q = foldText(query);
    let list = allEvents.filter((e) => e.status !== 'cancelled' && isEventJoinable(e));
    if (sports.length > 0) {
      // Futsal to w interfejsie odmiana piłki nożnej — filtr po piłce łapie oba.
      const wanted = sports.includes('piłka nożna') ? [...sports, 'futsal'] : sports;
      list = list.filter((e) => wanted.includes(e.sport));
    }
    if (q) {
      list = list.filter((e) =>
        foldedIncludes(e.title, q) ||
        foldedIncludes(e.sport, q) ||
        foldedIncludes(e.fieldName, q) ||
        foldedIncludes(e.district, q) ||
        // The town too (Lovable audit F5): "Poznań" in the search found only
        // matches with the town in their title.
        foldedIncludes(e.fieldCity, q),
      );
    }
    return list;
  }, [allEvents, sports, query]);

  const filtered = useMemo(() => {
    if (dateFilter === 'wszystkie') return baseForPreview;
    return baseForPreview.filter((e) => matchesDateFilter(e.date, dateFilter));
  }, [baseForPreview, dateFilter]);

  /** Odległość liczona tylko gdy jest po co — mecz bez współrzędnych dostaje
   *  `undefined` i ląduje na końcu listy, zamiast z niej wypaść. */
  const withDistance = useMemo<EventRow[]>(() => {
    if (!userPos) return filtered.map((event) => ({ event }));
    return filtered.map((event) => ({
      event,
      distance: event.lat != null && event.lng != null
        ? distanceKm(userPos.lat, userPos.lng, event.lat, event.lng)
        : undefined,
    }));
  }, [filtered, userPos]);

  const radiusFiltered = useMemo(() => filterByRadius(withDistance, radiusKm), [withDistance, radiusKm]);
  const spotsFiltered = useMemo(() => filterByMinFreeSpots(radiusFiltered, minFreeSpots), [radiusFiltered, minFreeSpots]);
  const sorted = useMemo(() => sortEvents(spotsFiltered, sortBy), [spotsFiltered, sortBy]);
  /** Ile meczów odsiał SAM filtr wolnych miejsc. Domyślna jedynka chowa
   *  komplety, nie podbijając `liczbaFiltrow` ani `hasFilters` (to stan
   *  domyślny, nie wybór człowieka) — więc bez tej liczby pusty stan mówiłby
   *  „nie ma teraz otwartych gier w okolicy" w chwili, gdy są, tylko pełne. */
  const ukryteKomplety = radiusFiltered.length - spotsFiltered.length;

  // Licznik wraca do początku przy każdej zmianie filtrów — inaczej po
  // zawężeniu listy zostawałby "Pokaż więcej" dla wyników, których już nie ma.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [sports, dateFilter, radiusKm, minFreeSpots, query, sortBy]);

  const visible = sorted.slice(0, visibleCount);

  /** Podział na dni ma sens tylko wtedy, gdy lista jest ułożona czasem.
   *  Przy sortowaniu po odległości lub liczbie miejsc dwa porządki naraz
   *  wprowadzałyby w błąd. */
  const grouped = useMemo(
    () => (sortBy === 'termin' ? groupByDay(visible) : null),
    [visible, sortBy],
  );

  // ZAPIS: `history.replaceState`, nie `router.replace`. Filtry zmieniają się
  // przy każdym dotknięciu suwaka; nawigacja Next.js przy każdej takiej zmianie
  // przerenderowałaby trasę i zasypała historię przeglądarki, przez co systemowe
  // „wstecz" cofałoby po jednym kliknięciu filtra zamiast wyjść z listy.
  // `replaceState` podmienia adres bez jednego i bez drugiego.
  //
  // Warunek `odczytanoAdres` jest konieczny, nie ozdobny: bez niego pierwszy
  // przebieg (jeszcze z wartościami domyślnymi) nadpisałby adres przyniesiony
  // z linku, zanim efekt powyżej zdąży go przeczytać.
  useEffect(() => {
    if (!zarzadzaAdresem || !odczytanoAdres) return;
    const adres = filtryDoAdresu({ sports, dateFilter, radiusKm, minFreeSpots, sortBy, query })
      || window.location.pathname;
    const docelowy = adres.startsWith('?') ? window.location.pathname + adres : adres;
    if (docelowy !== window.location.pathname + window.location.search) {
      window.history.replaceState(null, '', docelowy);
    }
  }, [zarzadzaAdresem, odczytanoAdres, sports, dateFilter, radiusKm, minFreeSpots, sortBy, query]);

  const hasFilters = sports.length > 0 || dateFilter !== 'wszystkie' || radiusKm !== null
    || minFreeSpots !== MIN_SPOTS_DOMYSLNIE || !!query;

  // ALERT O NOWYM MECZU. Pusta lista to jedyne miejsce w apce, gdzie człowiek
  // powiedział dokładnie, czego szuka, i dostał „nie ma". Od 2026-09-12 to już
  // NIE jest jedyne wejście: alert da się włączyć także dzwonkiem w pasku i
  // z arkusza filtrów, bo „chcę wiedzieć o nowych meczach" nie jest pytaniem,
  // które przychodzi do głowy wyłącznie po zobaczeniu pustki. Skutek uboczny:
  // stan alertu trzeba znać od razu (dzwonek pokazuje, czy jest włączony), więc
  // nie da się już odkładać tego zapytania do pustego stanu.
  const [oknoAlertu, setOknoAlertu] = useState(false);
  // Filtry SĄ już odpowiedzią na „czego szukasz" — okno alertu otwiera się
  // z nimi, zamiast pytać o to samo drugi raz.
  const domyslneAlertu = useMemo(
    () => domyslneZFiltrow({ sports, radiusKm, pozycja: userPos }),
    [sports, radiusKm, userPos],
  );
  const pustaLista = !loading && !loadError && sorted.length === 0;
  // "Did you mean…" for a search that found nothing (Lovable audit F5).
  // Candidates are the places of matches that are open right now, so the
  // suggestion always leads somewhere.
  const podpowiedzSzukania = useMemo(() => {
    if (!pustaLista || !query.trim()) return null;
    const miejsca = allEvents
      .filter((e) => e.status !== 'cancelled' && isEventJoinable(e))
      .flatMap((e) => [e.fieldCity, e.district, e.fieldName]);
    return podpowiedzLiterowki(query, miejsca);
  }, [pustaLista, query, allEvents]);
  // ZAPYTANIA O ALERTY TU JUŻ NIE MA — 2026-09-15. Robiło się przy każdym
  // wejściu na listę tylko po to, żeby wypełnić dzwonek w pasku; dzwonek
  // odszedł, a oba pozostałe wejścia („Powiadom mnie…") wyglądają tak samo
  // niezależnie od tego, ile alertów ktoś ma.

  /** Jedno wejście do okna alertu dla trzech miejsc (dzwonek w pasku, arkusz
   *  filtrów, pusty stan). Wylogowanego odsyła na logowanie — alert jest
   *  przypisany do konta, więc bez niego nie ma czego zapisać. */
  const otworzAlert = () => {
    if (!user) {
      router.push(logowanieDlaAlertu(window.location.pathname + window.location.search));
      return;
    }
    setOknoAlertu(true);
  };
  const clearFilters = () => {
    setSports([]);
    setDateFilter('wszystkie');
    setRadiusKm(null);
    setMinFreeSpots(MIN_SPOTS_DOMYSLNIE);
    setQuery('');
    setSortBy('termin');
  };

  // Podgląd na żywo w modalu filtrów — liczony od `baseForPreview` (bez
  // dzisiejszego dateFilter), więc rozszerzenie zakresu dat w szkicu nie jest
  // zaniżane przez już-zaaplikowany, węższy filtr realny. Promień/cena/wolne
  // miejsca liczone bez promienia, dopóki `userPos` nie jest znane.
  const previewRows = useMemo(() => {
    let list = baseForPreview;
    if (draftDate !== 'wszystkie') list = list.filter((e) => matchesDateFilter(e.date, draftDate));
    const withDist = userPos
      ? list.map((event) => ({
          event,
          distance: event.lat != null && event.lng != null
            ? distanceKm(userPos.lat, userPos.lng, event.lat, event.lng)
            : undefined,
        }))
      : list.map((event) => ({ event }));
    let rows = filterByRadius(withDist, draftRadius);
    rows = filterByMinFreeSpots(rows, draftMinFreeSpots);
    return rows;
  }, [baseForPreview, draftDate, draftRadius, draftMinFreeSpots, userPos]);


  const jestNowe = (event: EventItem) => (
    widzianoWczesniej != null && new Date(event.createdAt).getTime() > new Date(widzianoWczesniej).getTime()
  );

  const cards = (rows: EventRow[]) => (
    <div className="space-y-3">
      {rows.map(({ event, distance }) => (
        <EventBrowseCard key={event.id} event={event} distance={distance} relation={statusFor(event)} isNew={jestNowe(event)} />
      ))}
    </div>
  );

  const searchInput = (placeholder: string, idSuffix: string) => (
    <div className="relative flex-1">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Szukaj meczu"
        id={`wydarzenia-szukaj-${idSuffix}`}
        placeholder={placeholder}
        className="h-12 w-full rounded-[14px] border border-slate-700 bg-slate-800 pl-10 pr-9 text-[15px] text-white transition-colors placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-600"
      />
      {query && (
        <button
          type="button"
          onClick={() => setQuery('')}
          aria-label="Wyczyść wyszukiwanie"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-600 dark:text-slate-400 dark:hover:text-slate-300"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  // Treść trybu lista — jedna zmienna JSX, wstawiana zarówno do gałęzi
  // "zawsze widoczna na desktopie", jak i do mobilnej gałęzi lista/mapa (D9) —
  // bez duplikowania kodu, tylko referencja do tego samego węzła.
  const listContent = (
    <>
      {/* Ładowanie */}
      {loading && <EkranLadowania className="min-h-[50vh]" />}

      {/* Błąd — osobno od pustego stanu */}
      {!loading && loadError && (
        <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
          <span className="text-4xl">⚠️</span>
          <p className="text-base font-semibold text-ink">Nie udało się wczytać meczów</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">Sprawdź połączenie i spróbuj jeszcze raz.</p>
          <button
            type="button"
            onClick={load}
            className="mt-1 text-sm font-semibold text-primary-700 underline hover:text-primary-800"
          >
            Spróbuj ponownie
          </button>
        </div>
      )}

      {/* Lista */}
      {!loading && !loadError && sorted.length > 0 && (
        <div className="px-4 pb-8 pt-3">
          {grouped ? (
            <div className="space-y-6">
              {grouped.map(({ group, rows }, i) => (
                <section key={group}>
                  <h2 className="mb-2.5 pt-2 text-xs font-bold uppercase tracking-[0.1em] text-slate-400">
                    {etykietaGrupyDnia(group, i === 0)}
                    {(group === 'dzisiaj' || group === 'jutro') && (
                      <> · {format(addDays(new Date(), group === 'jutro' ? 1 : 0), 'EEEE', { locale: pl })}</>
                    )}
                  </h2>
                  {cards(rows)}
                </section>
              ))}
            </div>
          ) : (
            cards(visible)
          )}

          {visibleCount < sorted.length && (
            <button
              type="button"
              onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
              className="mt-5 flex w-full items-center justify-center rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-primary-700 transition-colors hover:border-primary-200 hover:bg-primary-50 dark:border-slate-700 dark:bg-slate-800"
            >
              Pokaż więcej ({sorted.length - visibleCount})
            </button>
          )}

          {/* Wylogowany nie ma dolnej nawigacji (BottomNavGate), a pływające „+"
              żyje tylko na stronie głównej — więc oglądając NIEPUSTĄ listę cudzych
              meczów nie miał stąd żadnego wejścia do kreatora. Pusty stan niżej
              ma swoje CTA od dawna; brakowało go dokładnie w tym przypadku.
              Mobile-first: przycisk pełnej szerokości, w rzędzie dopiero od sm:. */}
          {!user && (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 text-center dark:border-slate-700 dark:bg-slate-800">
              <p className="font-semibold text-ink">Nie ma Twojego meczu?</p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Wystaw własną, kreator ma trzy kroki i zajmuje dwie minuty.
              </p>
              <Link
                href="/wydarzenia/nowe"
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent-500 px-5 py-3 text-sm font-bold text-primary-950 sm:w-auto"
              >
                <Plus className="h-4 w-4" /> Zorganizuj mecz
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Pusto. Direction A (2026-12-04): the mockup's empty scoreboard, a big
          dim "0 / 0", one headline, one amber action and the alert as the
          secondary button. Who goes where is unchanged:
            - with filters → clearing them is the nearest fix (link below);
            - no squad yet → the code from friends comes first, because an
              open game by someone who knows nobody here ends up empty;
            - otherwise → organise your own game. */}
      {pustaLista && (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-5 px-4 pb-16 pt-12 text-center">
          <div aria-hidden="true" className="flex items-baseline gap-2 font-display">
            <span className="text-[96px] font-extrabold leading-[0.8] text-[#4f7a62]">0</span>
            <span className="text-4xl font-semibold text-[#1d4a32]">/ 0</span>
          </div>
          {podpowiedzSzukania ? (
            <div data-podpowiedz-szukania>
              <h2 className="font-display text-[28px] font-extrabold leading-tight text-white">
                Nie znamy miejsca „{query.trim()}”
              </h2>
              <p className="mt-2 text-slate-200">
                Chodziło Ci o <span className="font-semibold text-white">{podpowiedzSzukania}</span>?
              </p>
              <button
                type="button"
                onClick={() => setQuery(podpowiedzSzukania)}
                className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-[12px] border border-primary-400 px-5 text-[15px] font-bold text-primary-200 transition hover:bg-white/5"
              >
                Szukaj „{podpowiedzSzukania}”
              </button>
            </div>
          ) : (<>
          <h2 className="font-display text-[28px] font-extrabold leading-tight text-white">
            {ukryteKomplety > 0
              ? (ukryteKomplety === 1 ? 'Jedyny mecz w okolicy ma komplet.' : 'Wszystkie mecze w okolicy mają komplet.')
              : hasFilters ? 'Nic nie pasuje do filtrów.' : 'Na razie cisza na boiskach w okolicy.'}
          </h2>
          <p className="text-slate-200">
            {ukryteKomplety > 0
              ? 'Możesz je obejrzeć i zapisać się na listę rezerwową.'
              : hasFilters
              ? 'Zmień filtr albo załóż własny mecz.'
              : mamEkipe === false
                ? 'Grasz ze stałą ekipą? Wejdź do niej kodem od kolegów, mecze ekipy zobaczysz w „Ekipach".'
                : 'Załóż mecz jako pierwszy albo włącz powiadomienie: damy znać, gdy ktoś wystawi mecz w okolicy.'}
          </p>
          </>)}

          {!hasFilters && mamEkipe === false ? (
            <Link
              href="/grupy"
              className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[14px] bg-accent-500 px-6 text-[17px] font-bold text-[#1a1205]"
            >
              <Users className="h-5 w-5" /> Dołącz do ekipy
            </Link>
          ) : (
            <Link
              href="/wydarzenia/nowe"
              className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[14px] bg-accent-500 px-6 text-[17px] font-bold text-[#1a1205]"
            >
              Zorganizuj mecz
            </Link>
          )}

          {/* ONE button, not two variants (2026-09-15): it always creates an
              alert from what is on screen now; alerts are managed in the profile. */}
          {SHOW_GAME_ALERTS && (
            <button
              type="button"
              onClick={otworzAlert}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-white/10 px-5 text-[15px] font-semibold text-white transition hover:bg-white/15"
            >
              <Bell className="h-[18px] w-[18px] shrink-0" />
              Powiadom mnie, gdy się pojawi
            </button>
          )}

          {/* Shown only when there really is something to show
              (`ukryteKomplety > 0`), not whenever the filter sits at 1. */}
          {ukryteKomplety > 0 && (
            <button
              type="button"
              onClick={() => { setMinFreeSpots(0); setDraftMinFreeSpots(0); }}
              className="text-sm font-semibold text-primary-300 underline underline-offset-4"
            >
              Zobacz też mecze z kompletem
            </button>
          )}
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-sm font-semibold text-primary-300 underline underline-offset-4"
            >
              Wyczyść filtry
            </button>
          )}
          {!hasFilters && mamEkipe === false && (
            <Link href="/wydarzenia/nowe" className="text-sm font-semibold text-primary-300 underline underline-offset-4">
              albo zorganizuj własny mecz
            </Link>
          )}
        </div>
      )}
    </>
  );

  const inviteBadge = inviteCount > 0 && (
    <Link
      href="/moje-gry"
      aria-label={`Zaproszenia: ${inviteCount}`}
      className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-accent-100 px-3 text-xs font-bold text-primary-900 ring-1 ring-accent-200 transition-colors hover:bg-accent-200"
    >
      <MailOpen className="h-3.5 w-3.5" strokeWidth={2.25} />
      Zaproszenia
      <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary-700 px-1 text-[11px] text-white tabular-nums">
        {inviteCount}
      </span>
    </Link>
  );

  return (
    <div className="mx-auto w-full max-w-2xl lg:max-w-7xl">
      {/* DIRECTION A, 1:1 with the mockup (2026-12-04): big title, the search
          field with the map and filter buttons under it, then quick chips.
          Same state as before (`viewMode`, `query`, `dateFilter`, `sports`),
          the filter sheet still holds everything else. */}
      <div className="px-4">
        <TytulEkranu
          tytul="Znajdź mecz"
          prawo={<>
            {inviteBadge}
            <span className="md:hidden"><MobileIdentityRow /></span>
          </>}
        />
        {/* Map and filter buttons sit next to the search field, not in the
            title row: with the "b" mark, bell and avatar there, "Znajdź mecz"
            wrapped to two lines on a 390 px phone. */}
        <div className="flex items-center gap-2 pt-2">
          <div className="min-w-0 flex-1">{searchInput('Boisko albo dzielnica', 'classic')}</div>
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'lista' ? 'mapa' : 'lista'))}
              aria-label={viewMode === 'lista' ? 'Pokaż na mapie' : 'Pokaż listę'}
              className="flex lg:hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-white"
            >
              {viewMode === 'lista' ? <MapIcon className="h-5 w-5" /> : <List className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={openSheet}
              aria-label={liczbaFiltrow > 0 ? `Filtry: ${liczbaFiltrow} aktywne` : 'Filtry'}
              className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-white"
            >
              <SlidersHorizontal className="h-5 w-5" />
              {liczbaFiltrow > 0 && (
                <span className="absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-extrabold leading-none text-primary-950">
                  {liczbaFiltrow}
                </span>
              )}
            </button>
        </div>
        {/* The quick chips (Dziś, 3 dni, Tydzień, sports, Obiekty) are gone
            since 2026-12-08 (owner): the filter sheet does the same, and the
            Mecze / Turnieje / Obiekty switch sits above. */}
      </div>

      {/* Logowanie kieruje domyślnie tutaj, a nie na pulpit — baner musi więc
          stać i tu, inaczej konto bez imienia (typowo Google) nie zobaczyłoby
          go nigdy. Komponent sam zwraca null, gdy nie ma czego uzupełniać. */}
      <div className="px-4 pt-3 empty:hidden">
        <UzupelnijProfilBanner />
      </div>

      {/* Kolejność powiedziana wprost — i zaproszenie, nie okno systemowe.
          Dwie osoby na tej samej liście widzą różną kolejność (jedna dała
          zgodę na lokalizację, druga nie) i bez tego zdania żadna nie ma jak
          się dowiedzieć dlaczego. */}
      {(viewMode === 'lista' || (szeroki && !listaZwinieta)) && sortBy !== 'odleglosc' && (
        <p className="px-4 pt-2 text-xs text-slate-500 dark:text-slate-400">
          {SORT_OPTIONS.find((o) => o.value === sortBy)?.label}
          {' · '}
          <button
            type="button"
            onClick={async () => {
              if (userPos) { setSortBy('odleglosc'); return; }
              setSortGeoBusy(true);
              const res = await getCurrentLocation();
              setSortGeoBusy(false);
              if (res.ok) { setUserPos({ lat: res.lat, lng: res.lng }); setSortBy('odleglosc'); }
              else setGeoError(geoErrorMessage(res.kind));
            }}
            className="font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-800"
          >
            {sortGeoBusy ? 'Szukam Cię…' : 'Pokaż najbliżej Ciebie'}
          </button>
        </p>
      )}

      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Filtry"
        onApply={applyDraft}
        onClear={clearDraft}
        applyLabel={geoBusy ? 'Szukam Cię…' : `Pokaż ${previewRows.length} ${plural(previewRows.length, 'mecz', 'mecze', 'meczów')}`}
      >
        <div className="space-y-6">
          {/* SORTOWANIE I SPORT NA GÓRZE, suwaki niżej. Te dwa odpowiadają na
              pytanie „czego szukam", suwaki dopiero „jak wąsko" — a arkusz
              czyta się od góry. Działają OD RAZU, bez „Zastosuj": podgląd
              („Pokaż N meczy") liczy się z ich aktualnych wartości, więc
              zmiana od razu widać na przycisku. */}
          <div>
            <p className="mb-2 text-sm font-semibold text-ink">Kolejność</p>
            <div className="flex flex-wrap gap-2">
              {SORT_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={async () => {
                    if (o.value === 'odleglosc' && !userPos) {
                      setSortGeoBusy(true);
                      const res = await getCurrentLocation();
                      setSortGeoBusy(false);
                      if (res.ok) { setUserPos({ lat: res.lat, lng: res.lng }); setSortBy('odleglosc'); }
                      else setGeoError(geoErrorMessage(res.kind));
                      return;
                    }
                    setSortBy(o.value);
                  }}
                  className={clsx(
                    'flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
                    sortBy === o.value
                      ? 'border-primary-700 bg-primary-50 text-primary-800 dark:bg-primary-950'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300',
                  )}
                >
                  {o.value === 'odleglosc' && <Navigation className="h-3.5 w-3.5 shrink-0" />}
                  {sortGeoBusy && o.value === 'odleglosc' ? 'Szukam Cię…' : o.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-ink">Sport</p>
            {/* Bez ikony „Wszystkie" — brak wyboru ZNACZY wszystkie i tak mówi
                podpis pod rzędem. Ten sam układ co w arkuszu na `/mapa`. */}
            <div className="flex flex-wrap gap-2">
              {FOCUS_SPORTS.map((sport) => (
                <SportChip
                  key={sport}
                  emoji={sportEmoji(sport)}
                  label={sportLabel(sport)}
                  selected={sports.includes(sport)}
                  onClick={() => setSports((cur) => (
                    cur.includes(sport) ? cur.filter((s) => s !== sport) : [...cur, sport]
                  ))}
                />
              ))}
            </div>
            <p className="mt-2 text-sm font-medium text-ink">
              {multiLabel(
                sports,
                'Wszystkie sporty',
                FOCUS_SPORTS.map((s) => ({ value: s, label: sportLabel(s) })),
              )}
            </p>
          </div>

          {/* PIGUŁKI „Wolne miejsca" i „Za darmo" ZNIKNĘŁY — 2026-09-14,
              zgłoszone wprost. Pytały o to samo co suwaki tuż niżej, tylko
              zgrubniej: „Wolne miejsca" to suwak „Wolne miejsca" na 1,
              a „Za darmo" to suwak „Cena" na 0. Ten sam zabieg co w arkuszu
              na `/mapa`. */}

          <WyborKiedy wartosc={draftDate} naZmiane={setDraftDate} />
          <div>
            {/* Skala NARASTAJĄCA, wspólna z arkuszem na `/mapa`
                (`PROMIENIE_SUWAK_KM`) — uzasadnienie przy samej tablicy
                w `lib/miejscowosci.ts`. Dotąd suwak chodził liniowo 1–20 km,
                więc „dalej niż 20" znaczyło od razu „bez limitu": między
                sąsiednim osiedlem a całą Polską nie było nic.

                „Bez limitu" zostaje ostatnim przystankiem ZA setką — promień
                `null` to jedyny sposób, żeby zobaczyć wszystko. */}
            <RangeSlider
              label="Odległość"
              min={0}
              max={PROMIENIE_SUWAK_KM.length}
              step={1}
              value={draftRadius == null ? PROMIENIE_SUWAK_KM.length : indeksPromienia(draftRadius)}
              onChange={(i) => setDraftRadius(i >= PROMIENIE_SUWAK_KM.length ? null : promienZIndeksu(i))}
              formatValue={(i) => (i >= PROMIENIE_SUWAK_KM.length ? 'Bez limitu' : `do ${promienZIndeksu(i)} km`)}
              minLabel={`${PROMIENIE_SUWAK_KM[0]} km`}
              maxLabel="Bez limitu"
            />
            {/* Promień jest liczony OD CZEGOŚ, a tym czymś jest pozycja gracza
                — do 2026-09-12 zgoda na nią wyciągała się sama, dopiero przy
                „Pokaż N meczy". Pinezka stawia ją wprost i od razu, więc
                podgląd wyników pod spodem liczy się na prawdziwym punkcie,
                zamiast czekać na zatwierdzenie. */}
            {userPos ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-primary-700 dark:text-primary-300">
                <LocateFixed className="h-3.5 w-3.5 shrink-0" aria-hidden />
                Liczę od Twojej lokalizacji
              </p>
            ) : (
              <PrzyciskMojaLokalizacja
                className="mt-2"
                onPozycja={(lat, lng) => setUserPos({ lat, lng })}
              />
            )}
          </div>
          {/* SUWAKA „Cena" TU NIE MA — 2026-09-14, uzasadnienie przy
              `minFreeSpots` wyżej. */}
          <Stepper
            label="Wolne miejsca"
            min={MIN_SPOTS_MIN}
            max={MIN_SPOTS_MAX}
            value={draftMinFreeSpots}
            onChange={setDraftMinFreeSpots}
            formatValue={(n) => (n === 0 ? 'Dowolna liczba' : `co najmniej ${n}`)}
            hint="Zejdź do zera, żeby zobaczyć też mecze z kompletem."
          />

          {/* Alert na dole arkusza, bo dopiero tu wiadomo, czego ktoś szuka.
              Gdy podgląd mówi „0 meczy", to JEST moment, w którym filtry nic
              nie wyszukały — i dotąd trzeba było zamknąć arkusz, żeby się o tym
              dowiedzieć z pustego stanu. Wtedy wejście robi się pełnym
              przyciskiem; przy niezerowym wyniku zostaje cichym wierszem, żeby
              nie konkurować z „Pokaż N meczy" na dole. */}
          {/* JEDEN CICHY WIERSZ, nie trzy warianty — 2026-09-15, ta sama
              zmiana co w arkuszu na `/mapa`. Trzy wyglądy dla jednej rzeczy
              powstały, gdy alert był jeden i arkusz musiał mówić, w którym
              jest stanie. Dziś stan alertów czyta się w profilu, a tu zostaje
              skrót dla kogoś, kto właśnie ustawił filtry. */}
          {SHOW_GAME_ALERTS && (
            <button
              type="button"
              onClick={() => { setSheetOpen(false); otworzAlert(); }}
              className="flex w-full items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm font-medium text-slate-600 transition-colors hover:border-primary-300 hover:text-primary-700 dark:border-slate-700 dark:text-slate-300"
            >
              <Bell className="h-4 w-4 shrink-0" aria-hidden />
              Powiadom mnie o takich meczach
            </button>
          )}
        </div>
      </FilterSheet>

      {geoError && (
        <p className="mx-4 mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {geoError}
        </p>
      )}

      {/* Licznik meczów usunięty (mylił, gdy filtr Kiedy z modala jeszcze nie
          był zaaplikowany) — zostaje tylko „Wyczyść filtry", gdy jest co czyścić. */}
      {!loading && !loadError && hasFilters && (
        <div className="flex items-center justify-end px-4 pt-3">
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs font-semibold text-primary-700 underline hover:text-primary-800"
          >
            Wyczyść filtry
          </button>
        </div>
      )}

      {/* PRZEŁĄCZNIK LISTA/MAPA DZIAŁA NA KAŻDEJ SZEROKOŚCI.
          Dotąd na desktopie ignorowaliśmy go całkiem: mapa istniała wyłącznie
          na telefonie, a szeroki ekran zawsze dostawał listę — czyli jedyne
          urządzenie, na którym mapa i lista MIESZCZĄ SIĘ RAZEM, nie widziało
          mapy w ogóle.

          Telefon: jeden widok naraz, bo na 360 px podział na dwie kolumny daje
          dwie bezużyteczne kolumny.

          Desktop przy wybranej mapie: mapa nie ZASTĘPUJE listy, tylko staje
          obok niej — lista po lewej, przyklejona mapa po prawej. Kliknięcie
          pinezki nie kosztuje wtedy utraty miejsca na liście (wzorzec znany
          z Booking i Airbnb). Ten sam `listContent` wstawiony jako
          REFERENCJA, nie kopia — inaczej dwa drzewa Reacta rozjeżdżałyby się
          stanem rozwinięcia kart. */}
      {/* From 1024 px (lg) list and map always stand side by side, with no
          switch (owner, 2026-12-18); "Zwiń listę" on the map gives it the full
          width. The grid is CSS, so the first render already has the column;
          only the map itself waits for `szeroki` (no Leaflet on phones). */}
      <div className={clsx(
        viewMode === 'mapa' && 'md:grid md:grid-cols-[minmax(0,26rem)_1fr] md:items-start md:gap-4 md:px-4',
        'lg:grid lg:items-start lg:gap-4 lg:px-4',
        listaZwinieta ? 'lg:grid-cols-1' : 'lg:grid-cols-[minmax(0,26rem)_1fr]',
      )}
      >
        <div className={clsx(viewMode === 'mapa' && 'hidden md:block', listaZwinieta ? 'lg:hidden' : 'lg:block')}>{listContent}</div>
        {pokazMape && (
          <div className="md:sticky md:top-20 md:h-[calc(100vh-6rem)] md:min-h-[420px] md:overflow-hidden md:rounded-2xl md:border md:border-slate-200 md:shadow-sm dark:md:border-slate-700">
            <GamesMapCanvas
              rows={sorted}
              statusFor={statusFor}
              nakladka={<PrzyciskZwinieciaListy zwinieta={listaZwinieta} onClick={przelaczListe} />}
            />
          </div>
        )}
      </div>

      {/* Okno alertu stoi NA WIERZCHU całego widoku, nie w pustym stanie —
          otwierają je dziś trzy różne miejsca (dzwonek w pasku, arkusz
          filtrów, pusty stan), a `listContent` bywa renderowany w gałęzi
          ukrytej przez CSS. */}
      {oknoAlertu && (
        <AlertSetupDialog
          defaultSports={domyslneAlertu.sports}
          defaultRadiusKm={domyslneAlertu.radiusKm}
          defaultLat={domyslneAlertu.lat}
          defaultLng={domyslneAlertu.lng}
          defaultLabel={domyslneAlertu.lat != null ? 'Moja lokalizacja' : undefined}
          onClose={() => setOknoAlertu(false)}
        />
      )}
    </div>
  );
}
