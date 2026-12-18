// Faza 1 SEO/GEO (BACKLOG.md §7a) — "direct answer" pod stroną obiektu:
// gęsty, faktograficzny akapit z danych KATALOGU (nie marketingowa proza),
// wyświetlany na górze `/boisko/[id]` i powielony jako `description` w
// JSON-LD `SportsActivityLocation` — jedno źródło, żeby tekst widoczny
// na stronie i to, co czyta robot, nigdy się nie rozjechały.
//
// Ta sama zasada zakazanych fraz co reszta treści (`content/zakazaneFrazy.ts`,
// patrz test w `tresciStron.test.ts`) — mimo że wejściem są dane katalogu
// (nazwa, miejscowość), nie tylko nasza proza, bo szablon jest jeden i musi
// zostać bezpieczny niezależnie od tego, co akurat wpadnie z importu OSM.

import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { surfaceLabel, SURFACE_LABELS } from '@/lib/labels';
import { plural, withCount } from '@/lib/plural';
import {
  najlepszePotwierdzenie, QUORUM_POTWIERDZEN, type PotwierdzeniaZliczone,
} from '@/lib/potwierdzeniaObiektu';
import type { Field } from '@/types';

export type ObiektDoOpisu = Pick<Field, 'name' | 'sport' | 'city' | 'surface' | 'isIndoor' | 'lit'>;

// „Grać w X" wymaga biernika, a `field.sport` niesie mianownik prosto z importu
// OSM (`scraper/import_osm_pbf.py#OSM_SPORT_MAP`, plus fallback „inne"). Zbiór
// wartości jest tam zamknięty, więc mapa poniżej pokrywa go w całości — nie
// zgaduje odmiany dla dowolnego tekstu. „wielofunkcyjne"/„inne" nie są nazwami
// konkretnej gry (tag `sport=multi` albo dyscyplina nierozpoznana przez import),
// więc nie mają biernika — dostają opisowe zastępstwo zamiast fałszywej odmiany.
const SPORT_BIERNIK: Record<string, string> = {
  'piłka nożna': 'piłkę nożną',
  koszykówka: 'koszykówkę',
  siatkówka: 'siatkówkę',
  'siatkówka plażowa': 'siatkówkę plażową',
  'piłka ręczna': 'piłkę ręczną',
  futsal: 'futsal',
  hokej: 'hokeja',
  'hokej na trawie': 'hokeja na trawie',
  rugby: 'rugby',
  baseball: 'baseball',
  krykiet: 'krykiet',
  'futbol amerykański': 'futbol amerykański',
  wielofunkcyjne: 'różne sporty',
  inne: 'różne sporty',
};

function sportyWBierniku(sporty: readonly string[]): string {
  return sporty.map((s) => SPORT_BIERNIK[s] ?? s).join(', ');
}

/** Powyżej tego wyszukiwarka ucina opis wielokropkiem, więc fakt za granicą jest tym
 *  samym co brak faktu. */
const LIMIT_OPISU = 160;

export function opisObiektu(field: ObiektDoOpisu): string {
  const sporty = sportyWBierniku(field.sport);
  // Miejscowość w NAWIASIE, nie „w miejscowości X” (przegląd 2026-12-18).
  // Import OSM wpisuje do `city` także dzielnice („Ursynów”), więc dawne
  // „obiekt sportowy w miejscowości Ursynów” było nieprawdą; nawias nie
  // twierdzi, czym X jest, i nie wymaga miejscownika. Pomijamy go, gdy
  // nazwa już zawiera tę miejscowość („Orlik Poznań (Poznań)”).
  const miasto = field.city?.trim();
  const gdzie = miasto && !field.name.toLowerCase().includes(miasto.toLowerCase()) ? ` (${miasto})` : '';

  const rodzaj = field.isIndoor ? 'kryty obiekt' : 'obiekt na wolnym powietrzu';
  const cechy: string[] = [];
  const nawierzchnia = surfaceLabel(field.surface);
  if (nawierzchnia) cechy.push(`nawierzchnia: ${nawierzchnia.toLowerCase()}`);
  if (field.lit) cechy.push('z oświetleniem');

  return (
    `${field.name}${gdzie} to ${rodzaj} do gry w ${sporty}${cechy.length ? `, ${cechy.join(', ')}` : ''}. ` +
    'Szukasz graczy? Stwórz otwarty mecz na Bojo i zbierz skład przez jeden link, bez zakładania konta dla dołączających.'
  );
}

/**
 * Faza SEO/GEO — F3 (roadmapa poz. 21): ślad rozegranych meczów na obiekcie.
 * Fakt, którego nie ma żaden katalog importujący dane z OpenStreetMap — wymaga
 * zdarzeń, nie tylko punktu na mapie. `null` przy zerze, bo „rozegrano 0
 * meczów" nie jest faktem wartym pokazania — to brak danych, nie dowód.
 *
 * `ostatniaData` (roadmapa runda 2, fosa F4 — „czy tu się w ogóle gra, i kiedy")
 * dokłada świeżość do samego faktu istnienia meczów: katalog importowany z OSM
 * nie potrafi odróżnić obiektu, na którym grano wczoraj, od takiego, na którym
 * grano rok temu i już nie gra się wcale. Opcjonalna i domyślnie pominięta —
 * wywołania bez tego argumentu (istniejące testy, historia wywołań) dają
 * dokładnie to samo zdanie co dotąd.
 */
export function zdanieORozegranychMeczach(liczba: number, ostatniaData?: string | null): string | null {
  if (liczba < 1) return null;
  const czasownik = plural(liczba, 'odbył się', 'odbyły się', 'odbyło się');
  const przymiotnik = plural(liczba, 'zorganizowany', 'zorganizowane', 'zorganizowanych');
  const zdanie = `Na tym obiekcie ${czasownik} już ${withCount(liczba, 'mecz', 'mecze', 'meczów')} ${przymiotnik} przez Bojo`;
  if (!ostatniaData) return `${zdanie}.`;
  const data = format(parseISO(ostatniaData), 'd MMMM yyyy', { locale: pl });
  return `${zdanie}, ostatni ${data}.`;
}

/**
 * Faza 3 SEO/GEO (mikro-ankiety, `potwierdzenia_obiektu` migracja 123) jako ZDANIE,
 * nie tylko jako `amenityFeature` w JSON-LD. `lib/structuredData.ts#venueAmenityFeatures`
 * już wystawia te same fakty maszynom — ale wyłącznie w danych strukturalnych, których
 * część narzędzi GEO nie czyta, tylko widoczny tekst. Bez tego zdania fakt, którego nie
 * ma żaden katalog importujący z OpenStreetMap (bo nie ma ludzi, którzy tam grają),
 * istniał tylko w `<script type="application/ld+json">`, niewidoczny w treści strony.
 *
 * Ten sam próg kworum co `AnkietyObiektu.tsx` i `venueAmenityFeatures()` — fakt
 * pokazany robotowi nigdy nie wyprzedza tego, co widzi człowiek. `null`, gdy nic nie
 * osiągnęło kworum, z tego samego powodu co `zdanieORozegranychMeczach(0)`.
 */
export function zdaniePotwierdzen(zliczone: readonly PotwierdzeniaZliczone[]): string | null {
  const fakty: string[] = [];

  const oswietlenie = najlepszePotwierdzenie(zliczone, 'oswietlenie');
  if (oswietlenie && oswietlenie.liczba >= QUORUM_POTWIERDZEN) {
    fakty.push(oswietlenie.wartosc === 'tak' ? 'jest oświetlenie' : 'nie ma oświetlenia');
  }

  const nawierzchnia = najlepszePotwierdzenie(zliczone, 'nawierzchnia');
  if (nawierzchnia && nawierzchnia.liczba >= QUORUM_POTWIERDZEN) {
    const etykieta = SURFACE_LABELS[nawierzchnia.wartosc] ?? nawierzchnia.wartosc;
    fakty.push(`nawierzchnia to ${etykieta.toLowerCase()}`);
  }

  if (fakty.length === 0) return null;
  return `Gracze potwierdzili na Bojo: ${fakty.join(', ')}.`;
}

/**
 * `<meta name="description">` strony obiektu — czyli zdanie, które człowiek widzi
 * w wynikach wyszukiwania, zanim zdecyduje, czy kliknąć.
 *
 * PO CO OSOBNA FUNKCJA, SKORO JEST `opisObiektu()`. Tamta pisze do CZYTELNIKA, który
 * już wszedł, i kończy zachętą do zorganizowania meczu. Ta pisze do kogoś, kto jeszcze
 * nie wszedł i porównuje kilka wyników naraz — ma odpowiedzieć na pytanie „czy to jest
 * to miejsce, o które pytałem", a nie sprzedawać.
 *
 * SKĄD TA ZMIANA (Search Console, eksport z 2026-09-16, 7 dni do 14.09):
 * po zaindeksowaniu katalogu strony obiektów zebrały 5 844 wyświetlenia i 114 kliknięć.
 * Pozycje są DOBRE — dziesiątki zapytań w pierwszej piątce, sporo w pierwszej trójce
 * („boisko robakowo osiedle" poz. 2,6 · „gminny stadion sportowy w latowiczu" poz. 2,0)
 * — ale **58 zapytań stojących w TOP5 nie dostało ANI JEDNEGO kliknięcia**, co daje
 * 20% wszystkich wyświetleń zmarnowanych na pozycji, o którą inni walczą miesiącami.
 * Przy dobrej pozycji i zerowym CTR problem nie jest w rankingu, tylko w tym, co widać
 * w wyniku.
 *
 * A widać było: „«nazwa», «adres». Sporty: «sport». Zobacz nadchodzące mecze i zbierz
 * skład na Bojo." Dwie wady naraz. Po pierwsze zdanie o nadchodzących meczach jest
 * **obietnicą bez pokrycia na 99,9% obiektów** — mecz rozegrano na ~40 z 36 268, więc
 * klikający trafiał na pustą listę (dokładnie ryzyko R2 z rozdziału 9 strategii:
 * „treść obiecuje więcej, niż produkt daje"). Po drugie marnowała połowę miejsca na
 * powtórzenie nazwy i adresu, które i tak stoją w tytule wyniku tuż nad nią.
 *
 * Dziś w to miejsce idą wyłącznie FAKTY, których NIE MA w tytule wyniku — nawierzchnia,
 * oświetlenie, kryte czy otwarte. Sport i miejscowość wypadły świadomie: tytuł
 * (`${field.name} — ${sportsStr}, ${miejscowosc}`) niesie je tuż nad opisem, a do tego
 * „w «miejscowość»" wymagałoby miejscownika, którego nie da się wyprowadzić regułą —
 * `content/miasta.ts` trzyma odmiany jako DANE dokładnie z tego powodu i obejmuje trzy
 * miasta, nie dziesiątki tysięcy z katalogu (ta sama pułapka, którą opisuje komentarz
 * przy tytule w `app/boisko/[id]/page.tsx`).
 * To nie jest nowa treść: te same pola napędzają już `opisObiektu()` i `amenityFeature`
 * w danych strukturalnych. Nowe jest to, że trafiają tam, gdzie decyduje się kliknięcie.
 *
 * Limit 160 znaków — dłuższy opis wyszukiwarka ucina wielokropkiem, więc fakt za granicą
 * jest tym samym co brak faktu.
 */
export function metaOpisObiektu(field: ObiektDoOpisu & { address?: string }): string {
  // Fakty w kolejności malejącej przydatności przy wyborze boiska. Nawierzchnia
  // pierwsza, bo to ona rozstrzyga, czy w ogóle da się grać w danych butach.
  const fakty: string[] = [];
  const nawierzchnia = surfaceLabel(field.surface);
  if (nawierzchnia) fakty.push(nawierzchnia);
  fakty.push(field.isIndoor ? 'obiekt kryty' : 'obiekt otwarty');
  if (field.lit) fakty.push('oświetlenie');
  fakty[0] = zWielkiej(fakty[0]);

  const zdanieFaktow = `${fakty.join(', ')}.`;
  // Bez obietnicy meczów, których na tym obiekcie może nie być. „Szczegóły" odnoszą
  // się do strony, która na pewno istnieje, nie do listy, która bywa pusta.
  const zdanieBojo = 'Szczegóły obiektu i organizacja meczu na Bojo.';
  const adres = field.address?.trim();

  // Adres wchodzi tylko wtedy, gdy się mieści — dwie osoby wybierające między
  // boiskami w tej samej miejscowości rozstrzygają po ulicy, ale fakt o nawierzchni
  // jest ważniejszy i nie może przez adres wypaść za wielokropek.
  const zAdresem = adres ? `${zdanieFaktow} ${adres}. ${zdanieBojo}` : null;
  if (zAdresem && zAdresem.length <= LIMIT_OPISU) return zAdresem;

  const bezAdresu = `${zdanieFaktow} ${zdanieBojo}`;
  return bezAdresu.length <= LIMIT_OPISU ? bezAdresu : zdanieFaktow;
}

function zWielkiej(tekst: string): string {
  return tekst.charAt(0).toUpperCase() + tekst.slice(1);
}
