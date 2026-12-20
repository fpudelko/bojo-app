import { supabase } from './supabase';
import { foldText } from './searchText';
import { SPORTY_NA_MAPIE, rozwinSporty } from './sports';
import type { Field, FieldFilters, FieldsResponse, BookingType, MapVisibility } from '@/types';
import { polskieCudzyslowy } from './cudzyslowy';

// ---------------------------------------------------------------------------
// Row mappers  (DB snake_case → TS camelCase)
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toField(row: any): Field {
  const bookingType: BookingType = row.booking_type ?? 'none';
  return {
    id: row.id,
    name: polskieCudzyslowy(row.name),
    address: row.address,
    lat: Number(row.lat),
    lng: Number(row.lng),
    sport: row.sport ?? [],
    // `?? true` nie jest kosmetyką: zapytanie mapy pobiera okrojony zestaw
    // kolumn i `available` go NIE zawiera. Bez wartości domyślnej każda pinezka
    // wychodziła jako niedostępna — szara, z ikoną stadionu zamiast piłki,
    // niezależnie od sportu. Kolumna pobrana wprost nadal decyduje.
    available: row.available ?? true,
    surface: row.surface ?? '',
    isIndoor: row.is_indoor,
    isBookable: bookingType === 'internal',
    bookingType,
    bookingUrl: row.booking_url ?? undefined,
    bookingEnabled: row.booking_enabled ?? false,
    managerId: row.manager_id ?? undefined,
    phone: row.contact_visible ? (row.phone ?? undefined) : undefined,
    website: row.website ?? undefined,
    email: row.contact_visible ? (row.email ?? undefined) : undefined,
    contactVisible: row.contact_visible ?? false,
    operator: row.operator ?? undefined,
    operatorType: row.operator_type ?? undefined,
    description: row.description ?? undefined,
    imageUrl: row.image_url ?? undefined,
    photoUrl: row.photo_url ?? undefined,
    photoReference: row.photo_reference ?? undefined,
    photoSource: row.photo_source ?? undefined,
    openingHours: row.opening_hours ?? undefined,
    postcode: row.postcode ?? undefined,
    lit: row.lit ?? undefined,
    access: row.access ?? undefined,
    fee: row.fee ?? undefined,
    hasChangingRooms: row.has_changing_rooms ?? undefined,
    hasShower: row.has_shower ?? undefined,
    hasToilets: row.has_toilets ?? undefined,
    capacity: row.capacity ?? undefined,
    mapVisibility: (row.map_visibility ?? 'organizer_only') as MapVisibility,
    district: row.district ?? undefined,
    venueType: row.venue_type ?? undefined,
    dimensionsM: row.dimensions_m ?? undefined,
    accessType: row.access_type ?? undefined,
    isVerifiedVenue: row.is_verified_venue ?? undefined,
    condition: row.condition ?? undefined,
    aiTypedAt: row.ai_typed_at ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

// Lean column set + server-side filtering for the map/list explorer. Cuts
// egress hard: only venues that actually show up are transferred, and the
// heavy columns (description, contact, opening hours, amenities…) are dropped.
// Kolumny potrzebne PINEZCE i filtrom, nic więcej. Wcześniej było ich
// dziewiętnaście — łącznie z `photo_reference` (często 200+ znaków), adresami
// zdjęć, stroną i danymi rezerwacji. Pobieraliśmy pełną kartę dla każdego
// obiektu w kraju, żeby wyrenderować jedną: tę klikniętą.
//
// `name` i `address` zostają, bo po nich filtruje wyszukiwarka; `venue_type`
// i `surface`, bo po nich filtruje modal filtrów mapy. Reszta dociągana jest
// dla widocznych kart przez `getFieldsByIds()`.
const EXPLORER_COLS = 'id, name, address, lat, lng, sport, venue_type, surface';
// Sporty mapy liczy `lib/sports.ts` z listy filtra (`MAP_FILTER_SPORTS`
// + `futsal` przez `rozwinSporty`). Do 2026-09-18 ta sama siódemka stała tu
// wypisana ręcznie — trzecia kopia jednej listy, w miejscu, które decyduje,
// czego filtr w ogóle ma prawo znaleźć.
const EXPLORER_SPORTS = SPORTY_NA_MAPIE;

/**
 * Filtry obiektu, które liczy SERWER — te same dla pinezek i dla skupisk.
 *
 * Dlaczego na serwerze, skoro lista i tak filtruje się w przeglądarce: bo
 * odpowiedź PostgREST jest przycięta (patrz `STRONA` niżej). Filtrowanie
 * dopiero po stronie klienta znaczyło „wybierz siatkówkę i zobacz te z niej,
 * które zmieściły się w pierwszym tysiącu wierszy kadru" — czyli garść pinezek
 * przy liczniku mówiącym o wszystkich.
 */
export interface FiltryObiektow {
  /** Wartości z `MAP_FILTER_SPORTS`; pusto = wszystkie sporty mapy. */
  sporty?: string[];
  /** Kody z kolumny `surface`; pusto = dowolna nawierzchnia. */
  nawierzchnie?: string[];
}

// PostgREST oddaje najwyżej `max-rows` wierszy w jednej odpowiedzi (domyślnie
// 1000) i robi to BEZ BŁĘDU — po prostu urywa. Zapytanie o kadr nie miało
// dotąd ani limitu, ani stronicowania, więc gęsty kadr (Warszawa przy progu
// skupisk: 2660 obiektów) przychodził ucięty do tysiąca LOSOWYCH wierszy:
// pinezki niekompletne, licznik nad listą pokazywał podejrzanie równe „1000",
// a filtr w przeglądarce przeszukiwał tylko ten ogryzek. Zakres jest jawny
// (`range`) i uporządkowany (`order`), więc strony się nie nachodzą i nie gubią
// wierszy niezależnie od tego, jak serwer jest ustawiony.
const STRONA = 1000;
// Przy progu skupisk (z11) najgęstszy kadr w kraju to ~2700 obiektów, więc pięć
// stron jest zapasem, nie granicą. Gdyby katalog kiedyś ją przebił, ogranicza
// nas i tak Leaflet, nie sieć.
const MAX_STRON = 5;

/** Prostokąt widoku mapy. */
export interface Kadr {
  latMin: number;
  latMax: number;
  lngMin: number;
  lngMax: number;
}

/**
 * Kwadrat o boku ~2 × `promienKm` wokół punktu — do zapytań „co jest blisko".
 *
 * Stopień szerokości to ~111 km wszędzie; stopień DŁUGOŚCI kurczy się wraz
 * z cosinusem szerokości, więc bez tej poprawki kadr nad Polską byłby o jakąś
 * trzecią za wąski w poziomie. Ta sama matematyka siedziała dotąd wpisana
 * w `policzBoiskaWOkolicy()` — teraz jest jedna i przetestowana.
 *
 * To KWADRAT, nie koło: baza nie ma PostGIS (patrz nagłówek migracji `112`),
 * więc filtrujemy po `lat`/`lng` z indeksów, a odległość liczy się dopiero
 * po stronie klienta (`distanceKm`). W rogach kwadratu wpadają więc obiekty
 * nieco dalsze niż promień — wywołujący, który tego nie chce, sortuje albo
 * przycina po `distanceKm`.
 */
export function kadrWokol(lat: number, lng: number, promienKm: number): Kadr {
  const dLat = promienKm / 111;
  const dLng = promienKm / (111 * Math.cos((lat * Math.PI) / 180));
  return {
    latMin: lat - dLat, latMax: lat + dLat,
    lngMin: lng - dLng, lngMax: lng + dLng,
  };
}

/**
 * Kadr powiększony na wszystkie strony — zapytanie o obiekty pyta o WIĘCEJ,
 * niż faktycznie widać.
 *
 * PO CO. Przy dużym przybliżeniu (z16+) kadr bywa węższy niż niepewność
 * położenia punktu: `fields.lat/lng` to środek obiektu z importu OSM, a jego
 * realna granica (boisko szkolne bywa 40-80 m w poprzek) i ewentualny błąd
 * geokodowania potrafią wypchnąć punkt tuż poza ciasny prostokąt, mimo że na
 * satelitarnej podkładce obiekt jest widoczny w kadrze. Zgłoszone wprost
 * z sesji QA: „w kadrze widać boisko szkolne, a mapa jest pusta" — przy tym
 * samym środku z11 dawało 45 pinezek, z16 już 0. Współczynnik 1,6× (30%
 * marginesu z każdej strony) zostaje bezpieczny dla renderowania: markercluster
 * i tak nie pokaże niczego poza swoimi WŁASNYMI, wyliczonymi granicami
 * widoczności (`removeOutsideVisibleBounds`), więc szersze zapytanie tylko
 * ŁAPIE więcej kandydatów, nie WYSTAWIA pinezek poza ekran.
 */
export function poszerzKadr(k: Kadr, wspolczynnik = 1.6): Kadr {
  const latSrodek = (k.latMin + k.latMax) / 2;
  const lngSrodek = (k.lngMin + k.lngMax) / 2;
  const polLat = ((k.latMax - k.latMin) / 2) * wspolczynnik;
  const polLng = ((k.lngMax - k.lngMin) / 2) * wspolczynnik;
  return {
    latMin: latSrodek - polLat, latMax: latSrodek + polLat,
    lngMin: lngSrodek - polLng, lngMax: lngSrodek + polLng,
  };
}

/** Skupisko obiektów w komórce siatki — dla oddalonych widoków. */
export interface Skupisko {
  lat: number;
  lng: number;
  ile: number;
  sporty: string[];
}

/**
 * Liczby obiektów w siatce zamiast samych obiektów (migracja `069`).
 *
 * Przy widoku całego kraju pobranie kilkudziesięciu tysięcy wierszy tylko po
 * to, żeby przeglądarka zwinęła je w kilkanaście kółek, jest pracą wykonaną
 * dwa razy — raz w sieci, raz w Leaflecie. Baza grupuje po komórce i oddaje
 * gotowe liczby.
 */
// PAMIĘĆ ZAPYTAŃ O SKUPISKA (audyt 2026-12-05). Mapa zgłasza ten sam kadr
// kilka razy, zanim się ustabilizuje (start, dopasowanie rozmiaru, powrót do
// zapamiętanego widoku), a każdy efekt w `VenueExplorer` anulował poprzednią
// odpowiedź i pytał od nowa: na `/boiska` szły po trzy identyczne RPC.
// Ta sama obietnica dla tych samych parametrów przez 30 s; błąd nie zostaje
// w pamięci, żeby następna próba poszła do bazy.
const SKUPISKA_TTL_MS = 30_000;
const skupiskaPamiec = new Map<string, { at: number; wynik: Promise<Skupisko[]> }>();

export function getExplorerClusters(
  kadr: Kadr,
  krok: number,
  filtry?: FiltryObiektow,
): Promise<Skupisko[]> {
  const klucz = JSON.stringify([
    kadr.latMin, kadr.latMax, kadr.lngMin, kadr.lngMax, krok,
    filtry?.sporty ?? null, filtry?.nawierzchnie ?? null,
  ]);
  const teraz = Date.now();
  const wpis = skupiskaPamiec.get(klucz);
  if (wpis && teraz - wpis.at < SKUPISKA_TTL_MS) return wpis.wynik;
  const wynik = pobierzSkupiska(kadr, krok, filtry);
  skupiskaPamiec.set(klucz, { at: teraz, wynik });
  wynik.catch(() => { if (skupiskaPamiec.get(klucz)?.wynik === wynik) skupiskaPamiec.delete(klucz); });
  // Mapa przesuwana palcem daje dziesiątki kadrów: pamięć nie rośnie bez końca.
  if (skupiskaPamiec.size > 60) {
    const najstarszy = skupiskaPamiec.keys().next().value;
    if (najstarszy !== undefined) skupiskaPamiec.delete(najstarszy);
  }
  return wynik;
}

async function pobierzSkupiska(
  kadr: Kadr,
  krok: number,
  filtry?: FiltryObiektow,
): Promise<Skupisko[]> {
  // Sporty lecą do bazy ZAWSZE, także bez wyboru użytkownika (wtedy cała
  // lista sportów mapy). Dzięki temu bramka „co mapa pokazuje" jest jedna,
  // w `lib/sports.ts`, a nie druga, wpisana w treść funkcji SQL — inaczej
  // skupiska liczyły tenis i baseball, których pinezek zapytanie o kadr nigdy
  // nie pobierało, i licznik nad mapą nie zgadzał się z listą po przybliżeniu.
  const wspolne = {
    p_lat_min: kadr.latMin,
    p_lat_max: kadr.latMax,
    p_lng_min: kadr.lngMin,
    p_lng_max: kadr.lngMax,
    p_krok: krok,
    p_sporty: filtry?.sporty?.length ? rozwinSporty(filtry.sporty) : EXPLORER_SPORTS,
  };
  const nawierzchnie = filtry?.nawierzchnie?.length ? filtry.nawierzchnie : null;

  let { data, error } = await supabase.rpc('mapa_skupiska', { ...wspolne, p_nawierzchnie: nawierzchnie });
  // Migracje puszcza się w Bojo RĘCZNIE, więc funkcji w nowym kształcie
  // (migracja `153`) może jeszcze nie być. Wtedy pytamy tak jak dotąd —
  // filtr nawierzchni nie zadziała na kółka, ale mapa ma je czym narysować.
  // Bez tego między deployem a wklejeniem SQL-a oddalona mapa byłaby pusta.
  if (error && brakFunkcji(error)) ({ data, error } = await supabase.rpc('mapa_skupiska', wspolne));
  if (error) throw new Error(error.message);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((r: any) => ({
    lat: Number(r.lat),
    lng: Number(r.lng),
    ile: Number(r.ile),
    sporty: r.sporty ?? [],
  }));
}

/**
 * Obiekty w zadanym wycinku mapy.
 *
 * `kadr` jest WYMAGANY i to jest zabezpieczenie zamiast dawnego limitu 5000
 * wierszy. Limit liczbowy był arbitralny — przy katalogu poznańskim za wysoki,
 * żeby cokolwiek chronić, a przy ogólnopolskim za niski, żeby pokazać miasto.
 * Prostokąt widoku ogranicza zapytanie tym, co użytkownik faktycznie ogląda,
 * więc rozmiar odpowiedzi zależy od gęstości okolicy, a nie od wielkości bazy.
 */
export async function getExplorerFields(kadr: Kadr, filtry?: FiltryObiektow): Promise<Field[]> {
  const sporty = filtry?.sporty?.length ? rozwinSporty(filtry.sporty) : EXPLORER_SPORTS;
  const wynik: Field[] = [];

  for (let strona = 0; strona < MAX_STRON; strona++) {
    let zapytanie = supabase
      .from('fields')
      .select(EXPLORER_COLS)
      // Jedna reguła zamiast dwóch zachodzących na siebie. Wcześniej mapa brała
      // wszystko poza `hidden`, a potem odsiewała to filtrem „ma telefon albo
      // stronę albo opis" — proxy jakości z czasów, gdy `map_visibility` ustawiała
      // analiza satelitarna i nie dało się jej ufać. Import z OSM ustawia je
      // świadomie (bramka publikacji), więc kolumna wystarcza za całe kryterium.
      // Bez tej zmiany świeżo zaimportowane boisko nigdy nie trafiłoby na mapę:
      // z OSM nie przychodzi ani telefon, ani strona, ani opis.
      .eq('map_visibility', 'public')
      .overlaps('sport', sporty)
      .gte('lat', kadr.latMin).lte('lat', kadr.latMax)
      .gte('lng', kadr.lngMin).lte('lng', kadr.lngMax);

    if (filtry?.nawierzchnie?.length) zapytanie = zapytanie.in('surface', filtry.nawierzchnie);

    const { data, error } = await zapytanie
      .order('id')
      .range(strona * STRONA, strona * STRONA + STRONA - 1);
    if (error) throw new Error(error.message);

    const paczka = data ?? [];
    wynik.push(...paczka.map(toField));
    if (paczka.length < STRONA) break;
  }

  return wynik;
}

/**
 * Wyszukiwanie obiektu po nazwie lub adresie — po stronie bazy.
 *
 * Pickery lokalizacji filtrowały wcześniej listę pobraną w całości, co działało
 * dopóki „w całości" znaczyło Poznań. Przy katalogu ogólnopolskim wpisanie
 * nazwy musi być zapytaniem, a nie przeszukiwaniem tablicy w przeglądarce.
 */
export async function searchExplorerFields(term: string, limit = 30): Promise<Field[]> {
  const szukane = term.trim();
  if (szukane.length < 2) return [];

  const podstawa = () => supabase
    .from('fields')
    .select(EXPLORER_COLS)
    .eq('map_visibility', 'public')
    .overlaps('sport', EXPLORER_SPORTS)
    .limit(limit);

  // OGONKI. `ilike '%poznan%'` na `name`/`address` NIE jest zgodne z „Poznań" —
  // Postgres porównuje znak po znaku. Nikt nie pisze ogonków w szukajce na
  // telefonie, więc wpisanie miasta zwracało zero wyników przy 38 tysiącach
  // obiektów w katalogu. Migracja 126 dokłada kolumnę `szukaj_norm` (nazwa
  // + adres, małymi literami, bez ogonków) — składaną tak samo jak `foldText()`
  // po tej stronie. Obie strony MUSZĄ składać tekst identycznie, bo filtr
  // lokalny w `VenueExplorer` przepuszcza dalej to, co znajdzie serwer.
  //
  // SŁOWO PO SŁOWIE, nie cała fraza naraz. „Orlik Poznań" jako jeden ciąg
  // szuka napisu „orlik poznan" w środku nazwy+adresu, a takiego nie ma:
  // „poznan" stoi w adresie, „orlik" w nazwie (audyt Lovable, C1). Każde
  // słowo musi wystąpić gdziekolwiek, kolejność nie gra roli.
  // Jednoznakowe człony („5" z „Kwiatowa 5") pomijamy: pasują do prawie
  // każdego adresu i nic nie zawężają.
  const slowa = foldText(szukane).split(/\s+/).filter((s) => s.length > 1);
  let zapytanie = podstawa();
  for (const slowo of slowa.length > 0 ? slowa : [foldText(szukane)]) {
    zapytanie = zapytanie.ilike('szukaj_norm', `%${slowo}%`);
  }
  const { data, error } = await zapytanie;
  if (!error) return (data ?? []).map(toField);

  // Migracje puszcza się w Bojo RĘCZNIE, więc kolumny może jeszcze nie być.
  // Wtedy lepiej szukać po staremu (bez ogonków nie znajdzie miasta, ale
  // nazwę wpisaną dokładnie już tak) niż wywalić szukajkę na czerwono.
  if (!brakKolumny(error)) throw new Error(error.message);
  const zapasowe = await podstawa()
    .or(`name.ilike.%${szukane}%,address.ilike.%${szukane}%`);
  if (zapasowe.error) throw new Error(zapasowe.error.message);
  return (zapasowe.data ?? []).map(toField);
}

/** Czy błąd znaczy „takiej kolumny tu nie ma" — czyli „migracja jeszcze nie
 *  poszła". PostgREST oddaje `42703` z Postgresa albo własne `PGRST204`,
 *  gdy kolumny nie ma w jego pamięci podręcznej schematu. */
function brakKolumny(error: { code?: string; message?: string }): boolean {
  return error.code === '42703' || error.code === 'PGRST204'
    || (error.message ?? '').includes('szukaj_norm');
}

/** Czy błąd znaczy „funkcji o TAKICH argumentach tu nie ma" — czyli, przy
 *  ręcznie puszczanych migracjach, „ta migracja jeszcze nie poszła".
 *  PostgREST oddaje `PGRST202`, gdy nie umie dopasować sygnatury. */
function brakFunkcji(error: { code?: string; message?: string }): boolean {
  return error.code === 'PGRST202' || error.code === '42883';
}

export async function getFields(filters?: FieldFilters): Promise<FieldsResponse> {
  const policz = filters?.policz !== false;
  let query = supabase.from('fields').select('*', policz ? { count: 'exact' } : undefined);

  if (filters?.sport) {
    query = query.contains('sport', [filters.sport]);
  }
  if (filters?.available) {
    query = query.eq('available', true);
  }
  if (filters?.managerId) {
    query = query.eq('manager_id', filters.managerId);
  }
  if (filters?.bookable !== undefined) {
    query = query.eq('is_bookable', filters.bookable);
  }
  if (filters?.bookingType !== undefined) {
    query = query.eq('booking_type', filters.bookingType);
  }
  if (filters?.mapVisibility !== undefined) {
    query = query.eq('map_visibility', filters.mapVisibility);
  }
  if (filters?.search?.trim()) {
    // Match by venue name or address (case-insensitive).
    const term = filters.search.trim();
    query = query.or(`name.ilike.%${term}%,address.ilike.%${term}%`);
  }
  if (filters?.limit !== undefined) {
    const from = filters.offset ?? 0;
    query = query.range(from, from + filters.limit - 1);
  } else {
    query = query.limit(10000);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return { fields: (data ?? []).map(toField), total: policz ? count ?? 0 : (data ?? []).length };
}

export async function createManagedField(
  data: Pick<Field, 'name' | 'address' | 'lat' | 'lng' | 'sport' | 'surface' | 'isIndoor' | 'bookingType' | 'bookingUrl' | 'available' | 'phone' | 'website'>,
  managerId: string,
): Promise<string> {
  const bookingType = data.bookingType ?? 'internal';
  const { data: row, error } = await supabase
    .from('fields')
    .insert({
      name: data.name,
      address: data.address,
      lat: data.lat,
      lng: data.lng,
      sport: data.sport,
      surface: data.surface,
      is_indoor: data.isIndoor,
      is_bookable: bookingType === 'internal',
      booking_type: bookingType,
      booking_url: data.bookingUrl ?? null,
      available: data.available ?? true,
      manager_id: managerId,
      phone: data.phone ?? null,
      website: data.website ?? null,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return row.id as string;
}

export async function updateFieldBookingSettings(
  fieldId: string,
  bookingType: BookingType,
  bookingUrl?: string,
  bookingEnabled?: boolean,
): Promise<void> {
  const { error } = await supabase
    .from('fields')
    .update({
      booking_type: bookingType,
      booking_url: bookingUrl ?? null,
      is_bookable: bookingType === 'internal',
      ...(bookingEnabled !== undefined ? { booking_enabled: bookingEnabled } : {}),
    })
    .eq('id', fieldId);
  if (error) throw new Error(error.message);
}

/**
 * Pełne dane kilku obiektów naraz — dla kart, które właśnie są na ekranie.
 *
 * Mapa pobiera pinezki w okrojonej postaci (`EXPLORER_COLS`), więc karta
 * potrzebuje reszty: zdjęcia, nawierzchni, strony. Zapytanie idzie partiami
 * po `id`, bo widoczna jest zawsze garstka kart — jedna na telefonie, jedna
 * strona listy na komputerze.
 */
export async function getFieldsByIds(ids: string[]): Promise<Field[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('fields')
    .select('*')
    .in('id', ids);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toField);
}

export async function getField(fieldId: string): Promise<Field> {
  const { data, error } = await supabase
    .from('fields')
    .select('*')
    .eq('id', fieldId)
    .single();

  if (error) throw new Error(error.message);
  return toField(data);
}

/** True when the user manages at least one venue — drives "Moje obiekty" in
 *  the header (desktop) and on /profil (mobile). Was a Supabase query inline
 *  in Header.tsx, in violation of "components don't bypass lib/". */
export async function hasManagedVenue(userId: string): Promise<boolean> {
  const { count } = await supabase
    .from('fields')
    .select('id', { count: 'exact', head: true })
    .eq('manager_id', userId);
  return (count ?? 0) > 0;
}

// Były tu `getFieldBySlug()` i `getAllFieldSlugs()` — obie bez ani jednego
// wywołania w całym repo. Pierwsza robiła `select('*')` na CAŁEJ tabeli
// `fields` i wyszukiwała jeden wiersz w JavaScripcie; po migracji `068`
// dochodzą do tego tagi OSM w jsonb, więc byłby to najcięższy możliwy sposób
// rozwiązania jednego sluga. Druga ciągnęła całą tabelę bez stronicowania,
// czyli po cichu gubiłaby ogon (PostgREST obcina długą odpowiedź BEZ błędu).
//
// Rozwiązywaniem slug → id zajmuje się `idForSlug()` w `app/boisko/[id]/page.tsx`:
// stronicowany indeks trzymany w pamięci procesu. Martwy kod tej klasy zostaje
// usunięty, a nie „poprawiony", bo jedyne, co robił, to czekał, aż ktoś go
// zawoła i wyśle katalog przez sieć.

export async function updateField(
  fieldId: string,
  data: Pick<Field, 'name' | 'address' | 'sport' | 'available' | 'surface' | 'isIndoor' | 'phone' | 'website'> & { contactVisible?: boolean },
): Promise<void> {
  const { error } = await supabase
    .from('fields')
    .update({
      name: data.name,
      address: data.address,
      sport: data.sport,
      available: data.available,
      surface: data.surface,
      is_indoor: data.isIndoor,
      phone: data.phone ?? null,
      website: data.website ?? null,
      ...(data.contactVisible !== undefined ? { contact_visible: data.contactVisible } : {}),
    })
    .eq('id', fieldId);
  if (error) throw new Error(error.message);
}

/**
 * Liczba publicznych obiektów w kadrze wokół punktu — dla landingów lokalnych
 * /[sport]/[miasto].
 *
 * Kadr jest PROSTOKĄTEM, nie kołem: PostgREST nie policzy odległości haversine,
 * a RPC do tego nie ma. Stąd treść na stronie mówi "w okolicy", nie "w promieniu
 * N km" — to nie jest ta sama liczba i nie wolno jej tak nazwać.
 *
 * Zwraca 0 przy błędzie, a strona pomija wtedy całą sekcję: brak liczby jest
 * uczciwszy niż zero udające pustą okolicę.
 */
export async function policzBoiskaWOkolicy(
  lat: number,
  lng: number,
  promienKm: number,
): Promise<number> {
  const kadr = kadrWokol(lat, lng, promienKm);

  const { count, error } = await supabase
    .from('fields')
    .select('id', { count: 'exact', head: true })
    .eq('map_visibility', 'public')
    .gte('lat', kadr.latMin)
    .lte('lat', kadr.latMax)
    .gte('lng', kadr.lngMin)
    .lte('lng', kadr.lngMax);

  if (error) return 0;
  return count ?? 0;
}
