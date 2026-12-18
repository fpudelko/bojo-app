import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';


import { supabase } from '@/lib/supabase';
import { cache } from 'react';
import { slugBoiska, slugify, isUuid, zakresIdSluga } from '@/lib/utils';
import { sportLabel } from '@/lib/sports';
import { breadcrumbsJsonLd, venueAmenityFeatures } from '@/lib/structuredData';
import { pobierzPotwierdzenia } from '@/lib/potwierdzeniaObiektu';
import { opisObiektu, zdanieORozegranychMeczach, zdaniePotwierdzen, metaOpisObiektu } from '@/content/opisObiektu';
import { pobliskieObiekty } from '@/lib/pobliskieObiekty';
import { WOJEWODZTWO_LABEL, type Wojewodztwo } from '@/lib/wojewodztwa';
import type { Field } from '@/types';
import VenueDetailClient from './VenueDetailClient';
import { pobierzWszystkie } from '@/lib/zapytania';
import { polskieCudzyslowy } from '@/lib/cudzyslowy';


// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toField(row: any): Field {
  const bookingType = row.booking_type ?? 'none';
  return {
    id: row.id,
    name: polskieCudzyslowy(row.name),
    address: row.address,
    lat: Number(row.lat),
    lng: Number(row.lng),
    sport: row.sport ?? [],
    available: row.available,
    surface: row.surface ?? '',
    isIndoor: row.is_indoor,
    isBookable: bookingType === 'internal',
    bookingType,
    bookingUrl: row.booking_url ?? undefined,
    bookingEnabled: row.booking_enabled ?? false,
    managerId: row.manager_id ?? undefined,
    phone: row.phone ?? undefined,
    website: row.website ?? undefined,
    mapVisibility: row.map_visibility ?? 'organizer_only',
    district: row.district ?? undefined,
    city: row.city ?? undefined,
    voivodeship: row.voivodeship ?? undefined,
    seoTier: row.seo_tier ?? 3,
    lit: row.lit ?? undefined,
  };
}

// Slug nie istnieje w bazie jako kolumna, więc nie da się po nim filtrować
// w SQL — trzeba pobrać nazwy i policzyć slugi po stronie serwera. Wcześniej
// robił to `select('*')` na całej tabeli, wykonywany raz na KAŻDE renderowanie
// strony boiska (a `generateMetadata` i sam komponent to dwa osobne). Przy
// poznańskim katalogu (~1500 obiektów) to bolało; po imporcie z OSM (~4600)
// czas builda wystrzelił w dziesiątki minut. Teraz: dwie kolumny zamiast
// wszystkich i jeden wspólny indeks na proces.
// Godzina, nie pięć minut. Indeks to pełny przemiał kolumn `(id, name)` po
// całym katalogu, a pamięć podręczna żyje w PROCESIE — każda instancja funkcji
// serverless buduje własną. Przy pięciu minutach ten sam katalog jechał przez
// sieć kilkanaście razy na godzinę na każdą żywą instancję, wyłącznie po to,
// żeby rozwiązać slug na identyfikator.
//
// Wydłużenie jest bezpieczne, bo pudło i tak wymusza odświeżenie (patrz
// `idForSlug()` niżej): świeżo zaimportowany obiekt nie czeka na wygaśnięcie
// wpisu, tylko przebudowuje indeks przy pierwszym wejściu na swoją stronę.
const SLUG_INDEX_TTL_MS = 60 * 60 * 1000;
let slugIndexCache: { at: number; index: Promise<Map<string, string>> } | null = null;

// Strona po strony, nie jednym zapytaniem. PostgREST ma serwerowy limit
// wierszy na odpowiedź (w Supabase to ustawienie „Max rows"), a przekroczenie
// go NIE jest błędem — po prostu przychodzi obcięta lista. Przy katalogu, który
// właśnie przekroczył 4 tysiące obiektów, indeks budowany jednym zapytaniem
// milcząco gubił ogon: świeżo zaimportowane boisko nie miało swojego sluga,
// a jego strona zwracała „Nie znaleziono strony".
async function fetchSlugIndex(): Promise<Map<string, string>> {
  const rows = await pobierzWszystkie<{ id: string; name: string | null }>((od, doIdx) =>
    supabase.from('fields').select('id, name').order('id').range(od, doIdx));

  const map = new Map<string, string>();
  for (const row of rows) {
    if (!row.name) continue;
    // Klucz KANONICZNY — nazwa + końcówka identyfikatora, jeden na obiekt.
    // To on stoi we wszystkich linkach i w `canonical`.
    map.set(slugBoiska(row.name, row.id), row.id);
    // Klucz HISTORYCZNY — sama nazwa. Zostaje wyłącznie po to, żeby adresy
    // wysłane komuś przed tą zmianą nie zaczęły zwracać 404. Nazwy rodzajowe
    // z importu OSM („Boisko piłkarskie") powtarzają się tysiące razy, więc
    // ten klucz z definicji trafia w PRZYPADKOWY obiekt — dlatego strona
    // przekierowuje z niego na adres kanoniczny zamiast go renderować.
    const historyczny = slugify(row.name);
    if (!map.has(historyczny)) map.set(historyczny, row.id);
  }
  return map;
}

async function idForSlug(slug: string): Promise<string | null> {
  const swiezy = async () => {
    const index = fetchSlugIndex();
    // Obietnica zapamiętana DOPIERO po sukcesie. Zapamiętana od razu oznaczała,
    // że jedna nieudana odpowiedź z bazy psuje każdą stronę boiska przez cały
    // czas życia wpisu w pamięci podręcznej.
    const gotowy = await index;
    slugIndexCache = { at: Date.now(), index: Promise.resolve(gotowy) };
    return gotowy;
  };

  const now = Date.now();
  let index: Map<string, string>;
  if (!slugIndexCache || now - slugIndexCache.at > SLUG_INDEX_TTL_MS) {
    index = await swiezy();
  } else {
    index = await slugIndexCache.index;
  }

  const hit = index.get(slug);
  if (hit) return hit;

  // Pudło może znaczyć „obiekt dodany albo przemianowany po zbudowaniu
  // indeksu". Jedno odświeżenie, żeby nowa nazwa nie zwracała 404 do końca
  // życia procesu.
  return (await swiezy()).get(slug) ?? null;
}

/**
 * Miejscowość z adresu — ostatni człon po przecinku, tak jak układa go import
 * z OSM („ul. Szkolna 4, Włodawa").
 *
 * Używana i w tytule strony, i w danych strukturalnych. Wcześniej jedno i drugie
 * miało zaszyty Poznań, więc boisko w Lublinie przedstawiało się wyszukiwarkom
 * jako poznańskie — a to nie jest kwestia stylu, tylko nieprawdziwy adres
 * w `schema.org`.
 */
function miejscowoscZAdresu(address?: string): string | undefined {
  const czesci = (address || '').split(',').map((c) => c.trim()).filter(Boolean);
  if (czesci.length === 0) return undefined;
  if (czesci.length > 1) return czesci[czesci.length - 1];
  // Jeden człon bywa jednym albo drugim: import z OSM zapisuje samą
  // miejscowość, gdy boisko nie ma ulicy („Kozanów"), ale bywa też sam adres
  // („ul. Szkolna 4"). Rozróżnia je przedrostek.
  return /^(ul\.|al\.|pl\.|os\.)/i.test(czesci[0]) ? undefined : czesci[0];
}

// Slug kanoniczny kończy się pierwszymi 12 znakami identyfikatora, więc
// obiekt da się znaleźć JEDNYM zapytaniem po kluczu głównym (zakres `id`).
// Audyt z 2026-12-05: indeks całego katalogu to kilkadziesiąt zapytań po 1000
// wierszy jedno po drugim przy każdym zimnym starcie funkcji, a strony
// obiektów z listy miasta oddawały 404 (zapamiętywane potem przez ISR na
// tydzień). Indeks zostaje WYŁĄCZNIE dla adresów historycznych (sama nazwa).
//
// Gdy końcówka pasuje, a nazwa już nie (obiekt przemianowany), zwracamy
// obiekt mimo to: strona i tak przekierowuje na adres kanoniczny.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function poKoncowce(slug: string): Promise<any | null> {
  const zakres = zakresIdSluga(slug);
  if (!zakres) return null;
  const { data, error } = await supabase
    .from('fields').select('*')
    .gte('id', zakres.od).lte('id', zakres.do)
    // Losowe UUID praktycznie nigdy nie dzielą 48 bitów, ale identyfikatory
    // z seedów (`c0000000-0000-…`) dzielą. Bez trafienia wśród pobranych
    // spadamy do indeksu, więc limit chroni tylko przed dużą odpowiedzią.
    .limit(50);
  if (error) throw new Error(error.message);
  const wiersze = data ?? [];
  return wiersze.find((r) => slugBoiska(r.name ?? '', r.id) === slug)
    ?? (wiersze.length === 1 ? wiersze[0] : null);
}

// `cache()`: `generateMetadata` i sam komponent pytają o ten sam obiekt
// w jednym renderze; bez tego szły dwa komplety zapytań.
const resolveField = cache(async (idOrSlug: string): Promise<Field | null> => {
  if (!isUuid(idOrSlug)) {
    const wiersz = await poKoncowce(idOrSlug);
    if (wiersz) return toField(wiersz);
  }
  const id = isUuid(idOrSlug) ? idOrSlug : await idForSlug(idOrSlug);
  if (!id) return null;
  const { data } = await supabase.from('fields').select('*').eq('id', id).maybeSingle();
  return data ? toField(data) : null;
});

// ---------------------------------------------------------------------------
// Renderowanie na żądanie zamiast prerenderu całego katalogu
// ---------------------------------------------------------------------------
// Do niedawna `generateStaticParams()` zwracało slug KAŻDEGO obiektu, więc
// build generował tyle stron, ile boisk jest w bazie. Przy Poznaniu (~1500)
// dawało się to znieść. Po imporcie z OpenStreetMap katalog urósł do ~4600
// i build przestał się kończyć w rozsądnym czasie — a docelowo mówimy
// o dziesiątkach tysięcy obiektów z całej Polski. Prerender całości nie
// skaluje się z założenia.
//
// Pusta lista + domyślne `dynamicParams` znaczy: strona boiska powstaje przy
// pierwszym wejściu i zostaje w cache'u na dobę. Czas builda przestaje zależeć
// od wielkości katalogu. Adresy i mapa strony (`sitemap.ts`) się nie zmieniają,
// więc dla wyszukiwarek nic nie znika — pierwsze wejście robota jest tylko
// odrobinę wolniejsze.
//
// Efekt uboczny: znika pułapka `useSearchParams()` w prerenderze — ta trasa
// nie jest już generowana przy buildzie.
//
// TYDZIEŃ, NIE DOBA — od 2026-09-19. Sitemapy wystawiają robotom kilkadziesiąt
// tysięcy adresów boisk, a przy dobowym cache'u każdy z nich renderował się
// od nowa przy pierwszym wejściu KAŻDEGO dnia. To była główna pozycja
// w rachunku czasu procesora funkcji na Vercelu (plan darmowy: 4 godziny
// „Fluid Active CPU" miesięcznie — wyczerpane w całości), a rendery szły
// niemal wyłącznie na roboty.
//
// Wydłużenie nie odbiera niczego CZŁOWIEKOWI: `VenueDetailClient` dociąga
// po zamontowaniu i sam obiekt (`getField`), i nadchodzące mecze
// (`liveUpcoming ?? upcomingEvents`), więc na ekranie zawsze jest stan
// z bazy, nie z cache'u. Dłuższy cache widzi wyłącznie crawler w surowym
// HTML-u, a ten czyta stąd rzeczy wolnozmienne: nazwę, adres, sport,
// nawierzchnię, JSON-LD. Lista najbliższych meczów bywa w nim nieświeża —
// świadomie, bo to nie jest treść, pod którą ta strona rankuje.
export const revalidate = 604800;

export async function generateStaticParams() {
  return [];
}

// ---------------------------------------------------------------------------
// Metadata
// ---------------------------------------------------------------------------
export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const field = await resolveField(params.id);
  if (!field) return { title: 'Boisko nie znalezione' };

  const sportsStr = field.sport.join(', ');
  // Miejscowość z kolumny `city` (migracja 112, patrz scraper/backfill_lokalizacja.py)
  // zamiast zaszytego „w Poznaniu" — i zamiast parsowania z `address`, które
  // przy 169 duplikatach nazw i niejednoznacznym formacie bywało zgadywaniem.
  // Katalog obejmuje dziś całą Polskę, więc tytuł boiska w Lublinie mówiący
  // „w Poznaniu" był po prostu nieprawdziwy — i tak samo trafiał do wyszukiwarek.
  const miejscowosc = field.city ?? miejscowoscZAdresu(field.address);
  // Przecinek, nie „w ${miasto}": miejscownik wymaga odmiany („w Poznaniu",
  // nie „w Poznań"), a tej nie da się wyprowadzić regułą — content/miasta.ts
  // trzyma ją jako DANE dokładnie z tego powodu. Katalog ma dziesiątki tysięcy
  // miejscowości, więc słownika odmian tu nie będzie; przecinek jest poprawny
  // przy każdej nazwie. (Opis obiektu omija to inaczej: miejscowość w nawiasie.)
  const gdzie = miejscowosc ? `, ${miejscowosc}` : '';
  return {
    // BEZ ręcznego „| Bojo” — dokłada go `title.template` z layout.tsx.
    title: `${field.name}: ${sportsStr}${gdzie}`,
    // Opis pod WYNIK WYSZUKIWANIA — fakty o obiekcie, nie obietnica meczów.
    // Pełne uzasadnienie przy `metaOpisObiektu()` w content/opisObiektu.ts; w skrócie:
    // poprzednia wersja powtarzała nazwę i adres stojące w tytule tuż nad nią, a potem
    // obiecywała „nadchodzące mecze", których na 99,9% obiektów nie ma. Eksport Search
    // Console z 2026-09-16 pokazał 58 zapytań stojących w TOP5 z ZEREM kliknięć — przy
    // dobrej pozycji problemem nie jest ranking, tylko to, co widać w wyniku.
    // (Wcześniej padło tu też „zarezerwuj termin" — rezerwacje siedzą za wyłączoną
    // flagą FEATURE_RESERVATIONS; tamta obietnica zniknęła 2026-08-23, ta teraz.)
    description: metaOpisObiektu(field),
    // Canonical points at the slug URL — the page also resolves by raw id,
    // and both must collapse into one address for crawlers.
    alternates: { canonical: `/boisko/${slugBoiska(field.name, field.id)}` },
    // Tier 3 (dane skąpe/niepotwierdzone, patrz migracja 112) zostaje w serwisie
    // dla użytkowników (mapa, wyszukiwanie), ale nie marnuje budżetu skanowania —
    // `follow: true`, żeby boty dalej szły po linkach wewnętrznych do hubów.
    robots: { index: field.seoTier !== 3, follow: true },
    openGraph: {
      title: `${field.name} | Bojo`,
      description: `Boisko${gdzie}: ${field.address}. ${sportsStr}.`,
      type: 'website',
    },
  };
}

// ---------------------------------------------------------------------------
// Upcoming events for this field (server-fetched)
// ---------------------------------------------------------------------------
interface UpcomingEvent {
  id: string;
  sport: string;
  date: string;
  time: string;
  maxPlayers: number;
  currentCount: number;
}

async function getUpcomingEvents(fieldId: string): Promise<UpcomingEvent[]> {
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabase
    .from('events')
    .select('id, sport, event_date, event_time, max_players')
    .eq('field_id', fieldId)
    .eq('visibility', 'public')
    // Odwołany mecz nie jest już "nadchodzącym meczem" — bez tego warunku
    // strona obiektu reklamowała termin, na który nie da się dołączyć.
    .neq('status', 'cancelled')
    .gte('event_date', today)
    .order('event_date', { ascending: true })
    .limit(5);

  if (!data) return [];

  const eventIds = data.map((e) => e.id);
  const { data: counts } = await supabase
    .from('event_participants')
    .select('event_id')
    .in('event_id', eventIds)
    .eq('is_reserve', false);

  const countMap: Record<string, number> = {};
  for (const c of counts ?? []) {
    countMap[c.event_id] = (countMap[c.event_id] ?? 0) + 1;
  }

  return data.map((e) => ({
    id: e.id,
    sport: e.sport,
    date: e.event_date,
    time: e.event_time?.slice(0, 5) ?? '',
    maxPlayers: e.max_players,
    currentCount: countMap[e.id] ?? 0,
  }));
}

// Faza SEO/GEO — F3 (roadmapa poz. 21): ile publicznych, nieodwołanych meczów
// odbyło się kiedykolwiek na tym obiekcie, i F4 (fosa, runda 2): kiedy ostatni —
// sama liczba nie mówi, czy na obiekcie GRA SIĘ dziś, czy grało się rok temu.
// Miniony mecz przestaje być indeksowalną stroną (eventMeta.ts#metadataDlaMeczu),
// więc jego ślad musi zasilić coś, co ZOSTAJE w indeksie. `event_date < dzisiaj`
// liczy z zapasem jednego dnia (dzień bieżący dolicza się dopiero jutro) — dla
// licznika to bezpieczne niedoszacowanie, precyzyjny próg co do godziny ma tylko
// strona samego meczu.
//
// Jedno zapytanie na oba fakty: `count: 'exact'` liczy WSZYSTKIE pasujące wiersze
// niezależnie od `.limit(1)` (ten sam mechanizm co w `lib/hubKatalogu.ts` —
// PostgREST zwraca dokładny count w nagłówku, `limit` tnie tylko zwracane dane),
// więc nie trzeba dwóch zapytań, żeby dostać liczbę i najświeższą datę naraz.
async function getOstatnieMecze(fieldId: string): Promise<{ liczba: number; ostatniaData: string | null }> {
  const today = new Date().toISOString().slice(0, 10);
  const { data, count } = await supabase
    .from('events')
    .select('event_date', { count: 'exact' })
    .eq('field_id', fieldId)
    .eq('visibility', 'public')
    .neq('status', 'cancelled')
    .lt('event_date', today)
    .order('event_date', { ascending: false })
    .limit(1);
  return { liczba: count ?? 0, ostatniaData: data?.[0]?.event_date ?? null };
}

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------
export default async function VenuePage({ params }: { params: { id: string } }) {
  const field = await resolveField(params.id);
  if (!field) notFound();

  // Wejście starym adresem (sama nazwa) prowadzi do PRZYPADKOWEGO obiektu
  // spośród tysięcy o tej samej nazwie rodzajowej z OSM — nie renderujemy go,
  // tylko przekierowujemy na adres kanoniczny. Dzięki temu ktoś, kto trafił tu
  // ze starego linku, widzi w pasku adres, który da się wysłać dalej, a nie
  // taki, który jutro otworzy inne boisko.
  const kanoniczny = slugBoiska(field.name, field.id);
  if (params.id !== kanoniczny && !isUuid(params.id)) redirect(`/boisko/${kanoniczny}`);

  const upcomingEvents = await getUpcomingEvents(field.id);
  const { liczba: rozegraneMecze, ostatniaData: ostatniMeczData } = await getOstatnieMecze(field.id);
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bojo.pl';
  const slug = kanoniczny;

  const miasto = field.city ?? miejscowoscZAdresu(field.address);
  // Faza 1 SEO/GEO: ten sam akapit widoczny na stronie (VenueDetailClient,
  // prop `opis`) i tutaj, w danych strukturalnych — jedno źródło, żeby oba
  // nigdy się nie rozjechały.
  const opis = opisObiektu(field);
  // Fosa F4 (runda 2): to samo zdanie w opisie widocznym (prop `zdanieMeczow`
  // niżej) i w `description` JSON-LD — ten sam powód co przy `opis` wyżej.
  // Bez tego robot czytający wyłącznie dane strukturalne (część narzędzi GEO
  // tak robi) nie widzi jedynego faktu, którego nie ma żaden katalog
  // importujący z OpenStreetMap: że ktoś tu realnie grał, i kiedy.
  const zdanieMeczow = zdanieORozegranychMeczach(rozegraneMecze, ostatniMeczData);
  // Faza 3 SEO/GEO: potwierdzenia graczy (oświetlenie, nawierzchnia) jako
  // amenityFeature — TYLKO po quorum, tym samym progu co widoczna treść
  // na stronie (VenueDetailClient → AnkietyObiektu.tsx). Odczyt jest
  // publiczny (RLS migracji 123), więc bezpieczny server-side bez sesji.
  // Runda 4 SEO/GEO (rozdz. 8): pobliskie obiekty tego samego sportu — jedyna
  // treść unikalna dla TEJ strony, która nie wymaga ani jednego rozegranego
  // meczu. Na 99,9% obiektów (~40 z meczem na 36 268) F1/F3/F4 nie mają czego
  // pokazać, więc bez tego strona oddaje robotowi wyłącznie import z OSM plus
  // jedno zdanie identyczne na wszystkich 36 268 adresach. Zapytanie idzie
  // server-side, a trasa ma `revalidate = 86400`, więc najwyżej raz na dobę
  // na adres — nic liniowego przy buildzie.
  const pobliskie = await pobliskieObiekty(field).catch(() => []);
  const potwierdzenia = await pobierzPotwierdzenia(field.id).catch(() => []);
  const amenityFeature = venueAmenityFeatures(potwierdzenia);
  // Fosa F1/5b: te same potwierdzenia jako ZDANIE, nie tylko jako amenityFeature
  // niżej — część narzędzi GEO czyta widoczny tekst, nie dane strukturalne.
  const zdanieUgc = zdaniePotwierdzen(potwierdzenia);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SportsActivityLocation',
    name: field.name,
    description: [opis, zdanieMeczow, zdanieUgc].filter(Boolean).join(' '),
    address: {
      '@type': 'PostalAddress',
      streetAddress: field.address,
      // Miejscowość z adresu obiektu, nie zaszyta. Katalog obejmuje całą Polskę.
      ...(miasto ? { addressLocality: miasto } : {}),
      addressCountry: 'PL',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: field.lat,
      longitude: field.lng,
    },
    url: `${base}/boisko/${slug}`,
    ...(amenityFeature.length > 0 ? { amenityFeature } : {}),
  };

  // Middle crumb only for sports that actually have a /boiska/[sport] page
  // (mirror of SPORT_MAP keys in app/boiska/[sport]/page.tsx) — legacy sports
  // like "gokarty" would otherwise link to a 404.
  const SPORT_PAGE_SLUGS = ['pilka-nozna', 'koszykowka', 'siatkowka', 'siatkowka-plazowa', 'futsal', 'pilka-reczna', 'inne'];
  const sportSlug = field.sport.length ? slugify(field.sport[0]) : null;
  // Faza 2b SEO/GEO: okruszek województwa, gdy backfill (scraper/backfill_lokalizacja.py)
  // już wypełnił tę kolumnę — dowiązanie do huba /boiska/woj/[wojewodztwo].
  const wojewodztwoLabel = field.voivodeship
    ? WOJEWODZTWO_LABEL[field.voivodeship as Wojewodztwo]
    : undefined;
  const breadcrumbs = breadcrumbsJsonLd([
    { name: 'Strona główna', path: '/' },
    ...(wojewodztwoLabel
      ? [{ name: `Województwo ${wojewodztwoLabel}`, path: `/boiska/woj/${field.voivodeship}` }]
      : []),
    ...(sportSlug && SPORT_PAGE_SLUGS.includes(sportSlug)
      ? [{ name: `Boiska: ${sportLabel(field.sport[0])}`, path: `/boiska/${sportSlug}` }]
      : []),
    { name: field.name },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />

      {/* Ukryty blok z `itemProp` (nazwa, adres, sporty) USUNIĘTY 2026-08-23.
          Był obejściem tego, że strona nie renderowała treści serwerowo —
          i to obejściem słabym: treść schowana przed człowiekiem, a podana
          robotowi, jest sygnałem spamu, nie pomocą. Dziś nazwa, opis i adres
          idą do `VenueDetailClient` propsami i renderują się NORMALNIE, także
          w stanie ładowania, czyli w HTML, który dostaje crawler. */}
      <VenueDetailClient
        fieldId={field.id}
        nazwa={field.name}
        adres={field.address}
        upcomingEvents={upcomingEvents}
        opis={opis}
        zdanieMeczow={zdanieMeczow}
        zdanieUgc={zdanieUgc}
        wojewodztwoSlug={field.voivodeship}
        wojewodztwoLabel={wojewodztwoLabel}
        sportSlug={sportSlug && SPORT_PAGE_SLUGS.includes(sportSlug) ? sportSlug : undefined}
        sportEtykieta={field.sport.length ? sportLabel(field.sport[0]) : undefined}
        pobliskie={pobliskie}
      />
    </>
  );
}
