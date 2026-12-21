export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Adres strony obiektu: czytelna nazwa + KOŃCÓWKA IDENTYFIKATORA.
 *
 * PO CO KOŃCÓWKA. Katalog boisk pochodzi z OpenStreetMap, a boisko bez nazwy
 * własnej dostaje przy imporcie nazwę rodzajową („Boisko piłkarskie",
 * `SPORT_NOUN` w `scraper/import_osm_pbf.py`). Takich obiektów są tysiące
 * i wszystkie dawały ten sam slug `boisko-pilkarskie`, więc `/boisko/<slug>`
 * otwierało ZAWSZE TO SAMO boisko — pierwsze z brzegu, zwykle w innym mieście.
 * Zgłoszone wprost: kafelek na mapie pokazywał obiekt na Piotrowie w Poznaniu,
 * a „Zobacz boisko" prowadziło na Mokotów w Warszawie.
 *
 * Indeks slug→id znał ten problem od początku („Pierwszy wygrywa"), ale przy
 * katalogu poznańskim dotyczył 169 duplikatów nazw własnych. Po imporcie z OSM
 * przestał być drobiazgiem: to już nie kolizja, tylko reguła.
 *
 * DWANAŚCIE ZNAKÓW, nie osiem. Przy docelowych dziesiątkach tysięcy obiektów
 * ośmioznakowa końcówka (32 bity) daje ok. 25% szans, że gdzieś w katalogu
 * trafią się dwa te same skróty — czyli „prawie na pewno jedno boisko będzie
 * złe". Dwanaście znaków (48 bitów) sprowadza to do jednej szansy na ćwierć
 * miliona przebiegów. Adres jest o cztery znaki dłuższy i o to całe ryzyko
 * krótszy.
 */
export function slugBoiska(name: string, id: string): string {
  const nazwa = slugify(name);
  const koncowka = id.replace(/-/g, '').slice(0, 12);
  return nazwa ? `${nazwa}-${koncowka}` : koncowka;
}

/**
 * Zakres identyfikatorów, w którym musi leżeć obiekt o danym slugu
 * kanonicznym: końcówka sluga to pierwsze 12 znaków UUID, czyli pierwsze dwa
 * jego człony. Pozwala rozwiązać slug JEDNYM zapytaniem po kluczu głównym
 * (`id >= od AND id <= do`) zamiast ściągania indeksu całego katalogu.
 *
 * Zwraca `null`, gdy slug nie kończy się 12 znakami szesnastkowymi (adres
 * historyczny z samej nazwy).
 */
export function zakresIdSluga(slug: string): { od: string; do: string } | null {
  const m = /(?:^|-)([0-9a-f]{12})$/.exec(slug.toLowerCase());
  if (!m) return null;
  const h = m[1];
  const glowa = `${h.slice(0, 8)}-${h.slice(8, 12)}`;
  return { od: `${glowa}-0000-0000-000000000000`, do: `${glowa}-ffff-ffff-ffffffffffff` };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(s: string): boolean {
  return UUID_RE.test(s);
}

/**
 * Ensures an external URL has a protocol so it opens as an absolute link.
 * Scraped values (e.g. "www.example.com") would otherwise be treated as a
 * relative path and navigate inside the app instead of opening externally.
 */
export function externalUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

/** A value like "7" or "12a" — a bare house number, useless as a place label. */
function isBareNumber(s?: string | null): boolean {
  return !s || /^\d+[a-z]?$/i.test(s.trim());
}

/**
 * Krótka nazwa miejsca z pełnego adresu zwróconego przez Nominatim.
 *
 * `display_name` porządkuje segmenty od najbardziej szczegółowego: dla pinezki
 * wskazanej ręcznie na mapie to zwykle „19C, Stanisława Zwierzchowskiego,
 * Żegrze, Poznań, …" — NUMER DOMU, nie ulica. Branie wprost pierwszego
 * segmentu (`address.split(',')[0]`) dawało więc mecz z „GDZIE: 19C" —
 * zgłoszone wprost z sesji QA. Ta funkcja pomija bare-number segmenty
 * (`isBareNumber`, ten sam test co w `eventLocation()` niżej — jeden wzorzec,
 * nie dwa niezależne) i bierze pierwszy, który realnie coś nazywa.
 */
export function nazwaZAdresu(address?: string | null): string {
  const segmenty = (address ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return segmenty.find((s) => !isBareNumber(s)) ?? segmenty[0] ?? '';
}

/**
 * Krótki adres z `display_name` Nominatima: „nazwa, ulica, osiedle, miasto".
 *
 * Nominatim oddaje adres od najbardziej szczegółowego do kraju, z dzielnicą
 * i miastem powtórzonymi dwa razy oraz województwem, kodem i „Polska" na
 * końcu, np. „Orlik, 12, Jana Pawła II, Rataje, Poznań, Rataje, Poznań,
 * województwo wielkopolskie, 61-131, Polska". Taki napis lądował w nagłówku
 * meczu, w sekcji „Gdzie" i w tekście zaproszenia (audyt Lovable, C2).
 *
 * Działa wyłącznie na napisach, które WYGLĄDAJĄ na Nominatima (kończą się na
 * „Polska" albo mają województwo/kod): adres z katalogu („ul. Szkolna 4,
 * Włodawa") zostaje nietknięty. Numer domu stojący osobno przed ulicą wraca
 * na miejsce za nią („Jana Pawła II 12").
 */
export function skrocAdres(adres?: string | null): string {
  const surowy = (adres ?? '').trim();
  const czesci = surowy.split(',').map((s) => s.trim()).filter(Boolean);
  const zNominatima = czesci.length > 2 && czesci.some((c) =>
    /^polska$/i.test(c) || /^(województwo|powiat|gmina|metropolia)\b/i.test(c));
  if (!zNominatima) return surowy;

  const widziane = new Set<string>();
  const bezAdministracji = czesci.filter((c) => {
    if (/^polska$/i.test(c) || /^\d{2}-\d{3}$/.test(c)) return false;
    if (/^(województwo|powiat|gmina|metropolia)\b/i.test(c)) return false;
    const klucz = c.toLowerCase();
    if (widziane.has(klucz)) return false;
    widziane.add(klucz);
    return true;
  });

  const zNumerami: string[] = [];
  for (let i = 0; i < bezAdministracji.length; i++) {
    const c = bezAdministracji[i];
    const nastepny = bezAdministracji[i + 1];
    if (isBareNumber(c) && nastepny && !isBareNumber(nastepny)) {
      zNumerami.push(`${nastepny} ${c}`);
      i++;
    } else {
      zNumerami.push(c);
    }
  }

  // Ponad cztery człony to już „osiedle, dzielnica, część miasta": zostają
  // trzy pierwsze (nazwa, ulica, osiedle) i ostatni, czyli miasto.
  const krotki = zNumerami.length > 4
    ? [...zNumerami.slice(0, 3), zNumerami[zNumerami.length - 1]]
    : zNumerami;
  return krotki.join(', ') || surowy;
}

/**
 * Pierwsza litera wielka, RESZTA BEZ ZMIAN.
 *
 * Zastępuje tailwindowe `capitalize` na etykietach dat. `capitalize` to
 * `text-transform: capitalize`, czyli wielka litera KAŻDEGO słowa — a polska
 * data ma jedno słowo do podniesienia (dzień tygodnia na początku zdania)
 * i resztę, która ma zostać mała. `format(d, 'EEE d MMM', { locale: pl })`
 * daje „niedz. 30 sie", więc `capitalize` robiło z tego „Niedz. 30 Sie";
 * `'EEEE, d MMMM'` dawało „Niedziela, 30 Sierpnia". Zgłoszone wprost z sesji
 * QA. Nazwy miesięcy i dni piszemy po polsku małą literą — wielka jest tu
 * wyłącznie funkcją pozycji w zdaniu, nie własnością słowa.
 *
 * NIE DA SIĘ TEGO ZAŁATWIĆ CSS-em w tych miejscach: `first-letter:uppercase`
 * działa przez pseudoelement `::first-letter`, który dotyczy wyłącznie
 * kontenerów blokowych — a wszystkie te etykiety siedzą w `<span>`.
 */
export function zWielkiejLitery(tekst: string): string {
  if (!tekst) return tekst;
  return tekst.charAt(0).toUpperCase() + tekst.slice(1);
}

/**
 * Odnośnik „prowadź mnie tam" do Map Google.
 *
 * Współrzędne mają pierwszeństwo przed adresem: pinezka postawiona ręcznie na
 * mapie ma dokładny punkt, a jej adres z Nominatima bywa przybliżony do
 * najbliższego budynku. Gdy współrzędnych nie ma (starsze wpisy z samym
 * adresem tekstowym), lecimy zapytaniem tekstowym — gorzej, ale wciąż wiezie
 * na miejsce. Bez jednego i drugiego nie ma czego otwierać: `null`, a nie link
 * prowadzący donikąd.
 */
export function linkDojazdu(m: { lat?: number | null; lng?: number | null; adres?: string | null }): string | null {
  if (m.lat != null && m.lng != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}`;
  }
  const adres = m.adres?.trim();
  if (adres) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adres)}`;
  }
  return null;
}

interface LocationFields {
  fieldName?: string | null;
  fieldAddress?: string | null;
  customLocationName?: string | null;
  customAddress?: string | null;
  district?: string | null;
}

/**
 * Builds a readable two-line location from an event's mixed location fields.
 * Avoids showing a bare street number as the place name — falls back to the
 * address, district, or a generic Poznań label instead.
 */
export function eventLocation(e: LocationFields): { primary: string; secondary: string | null } {
  const name    = !isBareNumber(e.fieldName) ? e.fieldName?.trim() : null;
  const custom  = e.customLocationName?.trim() || null;
  const addr    = skrocAdres(e.fieldAddress || e.customAddress) || null;
  const cleanAddr = addr && !isBareNumber(addr) ? addr : null;
  // `district` bywa wypełniona tylko dla starszych, poznańskich wpisów —
  // doklejanie miasta zaszytego w kodzie dawało „Grunwald, Poznań" przy
  // obiekcie spod Lublina. Sama dzielnica jest prawdziwa zawsze.
  const district = e.district || null;

  const primary = name || custom || cleanAddr || district || 'Lokalizacja na mapie';

  let secondary: string | null = null;
  if (cleanAddr && cleanAddr !== primary) {
    // Adres z importu OSM/Nominatim zwykle zaczyna się od tej samej nazwy,
    // którą już pokazuje `primary` (np. „Park Nad Wartą, Rataje, Poznań…") —
    // pokazanie go w całości pod pogrubioną nazwą powtarzało ją raz jeszcze,
    // bez żadnej nowej informacji. Zgłoszone wprost: „nazwa obiektu bez sensu
    // powtórzona". Ucinamy wyłącznie DOSŁOWNY powtórzony prefiks (z przecinkiem
    // po nim), nie każdą częściową zbieżność.
    const prefiks = `${primary}, `;
    secondary = cleanAddr.toLowerCase().startsWith(prefiks.toLowerCase())
      ? cleanAddr.slice(prefiks.length).trim() || null
      : cleanAddr;
  } else if (district && district !== primary) secondary = district;

  return { primary, secondary };
}

/**
 * Town of a match for one-line lists: `fields.city` first, otherwise the last
 * comma-separated part of the address (OSM import writes "ul. Szkolna 4,
 * Włodawa"), with a postcode stripped. A lone street part is not a town.
 */
export function miastoMeczu(e: { fieldCity?: string | null; fieldAddress?: string | null; customAddress?: string | null }): string | null {
  const zBazy = e.fieldCity?.trim();
  if (zBazy) return zBazy;
  const czesci = skrocAdres(e.fieldAddress || e.customAddress).split(',').map((c) => c.trim()).filter(Boolean);
  if (czesci.length === 0) return null;
  const ostatni = czesci[czesci.length - 1].replace(/\b\d{2}-\d{3}\b/, '').trim();
  if (!ostatni || /\d/.test(ostatni) || /^(ul\.|al\.|pl\.|os\.)/i.test(ostatni)) return null;
  if (/^polska$/i.test(ostatni) && czesci.length > 1) return miastoMeczu({ fieldAddress: czesci.slice(0, -1).join(', ') });
  return ostatni;
}

/**
 * "Boisko przy Termach Maltańskich, Poznań": the place and its town, for text
 * sent to a chat (Lovable review 21.12, P6). The full geocoder address
 * ("…, Termy Maltańskie, Termalna 1, Komandoria-Pomet, Poznań") read like raw
 * data in an invitation; the link carries the exact spot and navigation.
 * Without a name the shortened address stays, so a pin outside the catalogue
 * still says where it is.
 */
export function miejsceKrotko(e: LocationFields & { fieldCity?: string | null }): string {
  const { primary, secondary } = eventLocation(e);
  const miasto = miastoMeczu(e);
  const maNazwe = !!((!isBareNumber(e.fieldName) && e.fieldName?.trim()) || e.customLocationName?.trim());
  // No name, or no town we can tell apart from a street: keep the shortened
  // address, so "Orlik Sołacz, ul. Niestachowska 8" keeps its street.
  if (!maNazwe || !miasto) return secondary ? `${primary}, ${secondary}` : primary;
  if (primary.toLowerCase().includes(miasto.toLowerCase())) return primary;
  return `${primary}, ${miasto}`;
}

/**
 * Address line on the match page with the town FIRST: "Gniezno, ul. Pawia"
 * (owner, 2026-12-21). A catalogue address often ends with the town
 * ("ul. Szkolna 4, Włodawa"), so a trailing town (with a postcode, if any) is
 * moved to the front instead of being repeated. Without a town the address
 * stays as it is.
 */
export function adresZMiastemNaPoczatku(adres: string, miasto: string | null | undefined): string {
  const m = miasto?.trim();
  if (!m) return adres;
  const czesci = adres.split(',').map((c) => c.trim()).filter(Boolean);
  const tenSam = (c: string) => c.replace(/\b\d{2}-\d{3}\b/, '').trim().toLowerCase() === m.toLowerCase();
  if (czesci.length > 0 && tenSam(czesci[0])) return adres;
  const bezMiasta = czesci.length > 1 && tenSam(czesci[czesci.length - 1]) ? czesci.slice(0, -1) : czesci;
  return [m, ...bezMiasta].join(', ');
}

/** "Poznań · Ośrodek Golęcin": town first, then the place, without repeating it. */
export function miejsceZMiastem(e: LocationFields & { fieldCity?: string | null }): string {
  const { primary } = eventLocation(e);
  const miasto = miastoMeczu(e);
  if (!miasto || primary.toLowerCase().includes(miasto.toLowerCase())) return primary;
  return `${miasto} · ${primary}`;
}
