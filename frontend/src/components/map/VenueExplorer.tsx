'use client';

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { clsx } from 'clsx';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import MapAttribution from './MapAttribution';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import {
  Bell, BellRing, Check, CalendarCheck, CalendarPlus, List, Loader2, Map as MapIcon, MapPin,
  Globe, Search, SlidersHorizontal, X,
} from 'lucide-react';
import { TogglePill } from '@/components/ui/FilterPill';
import SegmentedToggle from '@/components/ui/SegmentedToggle';
import FilterSheet from '@/components/ui/FilterSheet';
import Stepper from '@/components/ui/Stepper';
import WyborKiedy from '@/components/ui/WyborKiedy';
import MobileIdentityRow from '@/components/layout/MobileIdentityRow';
import TytulEkranu from '@/components/layout/TytulEkranu';
import { EventBrowseCard } from '@/components/EventBrowseCard';
import { useMyInvites } from '@/lib/useMyInvites';
import KartaSparingu from '@/components/sparingi/KartaSparingu';
import { Pigulka } from '@/components/sparingi/czesci';
import { filtrujSparingi, pobierzSparingi, useSparingi, wplecSparingi, type Sparing } from '@/lib/sparingi';
import { startKey } from '@/lib/eventFilters';
import type { Field, EventItem } from '@/types';
import {
  getExplorerFields, getFieldsByIds, getExplorerClusters, searchExplorerFields,
  kadrWokol, poszerzKadr,
  type Kadr, type Skupisko, type FiltryObiektow,
} from '@/lib/api';
import PustaListaObiektow from './PustaListaObiektow';
import PrzyciskZwinieciaListy from './PrzyciskZwinieciaListy';
import { useListaObokMapy, useMapaDopasowanaDoRozmiaru } from '@/lib/listaObokMapy';
import { getPublicEvents } from '@/lib/events';
import { czytajPamiec, zapiszPamiec, usePrzedMalowaniem } from '@/lib/pamiecEkranu';
import EkranLadowania from '@/components/ui/EkranLadowania';
import { zapiszPowrot } from '@/lib/powrot';
import { isEventJoinable } from '@/lib/eventDates';
import { fieldPhotoUrl, surfaceLabel } from '@/lib/labels';
import { slugBoiska, externalUrl } from '@/lib/utils';
import { plural } from '@/lib/plural';
import { distanceKm, getCurrentLocation, geoErrorMessage, pozycjaBezPytania } from '@/lib/geo';
import { POZNAN, PROMIEN_LISTY_KM } from '@/lib/startowyPunkt';
import { FOCUS_SPORTS, MAP_FILTER_SPORTS, pasujeSport, sportEmoji, sportLabel } from '@/lib/sports';
import SportChip from '@/components/ui/SportChip';
import AlertSetupDialog from '@/components/home/AlertSetupDialog';
import {
  domyslneZFiltrow, getMojeAlerty, maAktywnyAlert, logowanieDlaAlertu, zamiarAlertuZAdresu,
} from '@/lib/alerts';
import { SHOW_GAME_ALERTS, SHOW_TURNIEJE } from '@/lib/features';
import { useAuth } from '@/lib/auth';
import {
  filterByMinFreeSpots, filterByRadius, filtrujGryMapy, matchesDateFilter,
  multiLabel, sortEvents, swipeEventId, toggleInArray, type DateFilter, type EventRow, type SortBy,
} from '@/lib/eventFilters';
import { POLSKA, POLSKA_ZOOM, fieldPin, clusterDivIcon } from './mapIcons';
import { foldText, foldedIncludes } from '@/lib/searchText';
import WyborMiejscowosci from './WyborMiejscowosci';
import { PROMIEN_DOMYSLNY_KM, type Miejscowosc } from '@/lib/miejscowosci';
import KadrObserwator from './KadrObserwator';
import GamesMarkersLayer from './GamesMarkersLayer';
import LocateMeButton from './LocateMeButton';
import ZoomButtons from './ZoomButtons';
import { useSwipe } from '@/lib/useSwipe';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

// Od tego przybliżenia pobieramy konkretne obiekty. Niżej — same liczby
// w siatce. Próg dobrany na oko powiatu: przy 11 widać jedno miasto, więc
// liczba obiektów w kadrze jest już policzalna dla przeglądarki.
const ZOOM_SKUPISK = 11;

/**
 * Rozmiar komórki siatki w stopniach, liczony z przybliżenia.
 *
 * Tabela ze sztywnymi wartościami była zła w obie strony: przy widoku kraju
 * dawała ponad sto komórek, które nachodziły na siebie tak, że nie dało się
 * odczytać żadnej liczby. Wzór trzyma komórkę w stałym rozmiarze NA EKRANIE
 * (~120 px) niezależnie od przybliżenia, więc kółek jest zawsze tyle, ile
 * mieści się wygodnie w kadrze.
 *
 * 256 to rozmiar kafla, 360 to obwód świata w stopniach — czyli tyle stopni
 * przypada na piksel przy danym przybliżeniu.
 */
function krokSiatki(zoom: number): number {
  const PIKSELE_NA_KOMORKE = 120;
  return (PIKSELE_NA_KOMORKE * 360) / (256 * Math.pow(2, zoom));
}

// 'map' — kliknięcie pinezki albo karty na liście; 'init' — stan bez wyboru
// użytkownika, przy którym mapa NIE przesuwa kadru. Źródło 'scroll' zniknęło
// razem z karuzelą, która sama zaznaczała kartę najbliższą środka ekranu.
type SelSource = 'map' | 'init';

// Discovery filtering (map_visibility = 'public', relevant team sports) runs
// server-side in getExplorerFields().

function displayName(name: string): string {
  return name.replace(/^boisko\s*[-\u2013\u2014]\s*/i, '').trim() || name;
}

// Przeplot Mortona — porządkuje karuzelę tak, żeby sąsiednie karty leżały
// blisko siebie na mapie. Punkt zerowy obejmuje CAŁĄ Polskę: przy poprzednim
// (52.0 N, 16.5 E, dobranym pod Poznań) wszystko na południe od 52. równoleżnika
// wpadało w `Math.max(0, …)` i lądowało w jednym punkcie — czyli całe lubelskie
// miało identyczny klucz i traciło porządek przestrzenny.
function mortonKey(lat: number, lng: number): number {
  const x = Math.max(0, Math.round((lng - 14.0) * 1000)) & 0xffff;
  const y = Math.max(0, Math.round((lat - 49.0) * 1000)) & 0xffff;
  let key = 0;
  for (let i = 0; i < 16; i++) {
    key |= ((x >> i) & 1) << (2 * i);
    key |= ((y >> i) & 1) << (2 * i + 1);
  }
  return key;
}

/** „boisko / boiska / boisk" — polska odmiana po liczbie. */
function boiskoSlowo(n: number): string {
  if (n === 1) return 'boisko';
  const m10 = n % 10, m100 = n % 100;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return 'boiska';
  return 'boisk';
}

function gamesWord(n: number): string {
  if (n === 1) return 'mecz';
  const m10 = n % 10, m100 = n % 100;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return 'mecze';
  return 'meczów';
}

/**
 * Etykiety `venue_type` — DO POKAZANIA NA KARCIE, nie do filtrowania.
 *
 * FILTR „TYP OBIEKTU" ZNIKNĄŁ 2026-09-18 (zgłoszone wprost: „niektóre się
 * dublują, np. siatkówka jako sport i jako rodzaj obiektu"). Dwie osobne
 * przyczyny, każda wystarczająca:
 *
 *  • DUBLOWAŁ SPORT. „Siatkówka", „Siatkówka plażowa", „Koszykówka"
 *    i „Koszykówka pełna" stały w jednym arkuszu razem z tymi samymi nazwami
 *    w sekcji Sport, tylko licząc zupełnie inne rzeczy: sport ma 2566 boisk
 *    do siatkówki, `venue_type = 'volleyball_outdoor'` — CZTERY. A „Tenis"
 *    obiecywał sport, którego mapa nie pokazuje wcale (`SPORTY_NA_MAPIE`),
 *    więc dawał zawsze zero wyników.
 *  • NIE MIAŁ DANYCH. `venue_type` jest wypełniony w 539 z 35 952 publicznych
 *    obiektów (1,5%) — import z OSM go nie ustawia. Każdy wybór typu wycinał
 *    więc ~98% katalogu i wyglądał jak zepsuta wyszukiwarka.
 *
 * Kolumna i te etykiety zostają: plakietka na karcie obiektu jest dla tych 539
 * wierszy informacją, a nie obietnicą, że da się po niej szukać. Wielkość
 * boiska jako facet wróci, gdy będzie ją z czego liczyć (`dimensions_m`).
 */
const VENUE_TYPE_LABELS: Record<string, string> = {
  full_size:          'Pełnowymiarowe',
  seven_a_side:       'Siódemka',
  five_a_side:        'Piątka',
  orlik:              'Orlik',
  futsal_hall:        'Hala',
  basketball_full:    'Koszykówka pełna',
  basketball_half:    'Koszykówka',
  volleyball_outdoor: 'Siatkówka',
  volleyball_beach:   'Siatkówka plażowa',
  tennis_outdoor:     'Tenis',
  multi_sport:        'Wielofunkcyjne',
  other:              'Inne',
};

// Sport na mapie czerpie z lib/sports.ts (MAP_FILTER_SPORTS), nie z osobnej
// hardkodowanej listy — inaczej pinezka i filtr mogą się rozjechać (dokładnie
// to była przyczyna „ikonek, które się nie zgadzają": wielofunkcyjne i piłka
// ręczna miały już kolorowe pinezki, ale nie dało się ich wybrać w filtrze).
const SPORT_OPTIONS = MAP_FILTER_SPORTS.map((value) => ({ value, label: sportLabel(value), emoji: sportEmoji(value) }));

// Nawierzchnia ma dziś dane w 37% wierszy (13 457 z 35 952 publicznych; reszta
// katalogu z importu OSM jej nie ma) — po zdjęciu „Typu obiektu" (patrz
// VENUE_TYPE_LABELS wyżej) to JEDYNY facet obiektu obok sportu, i jedyny,
// który realnie coś odsiewa. Tylko wartości faktycznie występujące w bazie
// (sprawdzone zrzutem: grass 5605, hardcourt 2460, sand 1997, concrete 1890,
// artificial 1428, clay 77); etykiety przez surfaceLabel() z lib/labels.ts.
const SURFACE_VALUES = ['grass', 'artificial', 'hardcourt', 'sand', 'concrete', 'clay'];
const SURFACE_OPTIONS = SURFACE_VALUES.map((value) => ({ value, label: surfaceLabel(value) }));

// Sportowy dropdown w trybie gier używa FOCUS_SPORTS (organizowalne sporty),
// nie MAP_FILTER_SPORTS (opisy obiektu) — patrz toggleShowGames niżej.
const GAMES_SPORT_OPTIONS = FOCUS_SPORTS.map((value) => ({ value, label: sportLabel(value), emoji: sportEmoji(value) }));

// Te same zakresy suwaków co na /wydarzenia (D3 planu) — jeden zestaw wartości,
// żeby tryb gier na mapie i lista miały identyczną semantykę filtrów.
// DATE_SLIDER_VALUES/LABELS zniknęły 2026-09-14 — „Kiedy" to dziś cztery
// przyciski w jednej linii (`components/ui/WyborKiedy.tsx`), nie suwak.
// RADIUS_MIN/RADIUS_MAX (1–20 km, liniowo) zniknęły 2026-09-14 — suwak
// odległości chodzi po skali `PROMIENIE_SUWAK_KM` z `lib/miejscowosci.ts`,
// wspólnej dla obu arkuszy filtrów.
// WOLNE MIEJSCA: domyślnie 1, w górę do 99 — 2026-09-14, zgłoszone wprost.
// `1` znaczy „pokaż mecze, do których da się wejść", czyli to, po co ktoś
// otwiera wyszukiwarkę meczów; `0` (dowolna liczba) zostaje o jedno dotknięcie
// „−" niżej i wpuszcza z powrotem komplety. Górna granica stała wcześniej na
// 14 (skład 7v7) i odcinała pytanie „szukamy miejsca dla ośmiu" na większych
// meczach — a nie ma powodu, żeby cokolwiek tu blokować.
const MIN_SPOTS_MIN = 0;
const MIN_SPOTS_MAX = 99;
const MIN_SPOTS_DOMYSLNIE = 1;

// ---------------------------------------------------------------------------
// WarstwaSkupisk — kółka z liczbami dla oddalonych widoków
// ---------------------------------------------------------------------------
function WarstwaSkupisk({ skupiska }: { skupiska: Skupisko[] }) {
  const map = useMap();
  const warstwaRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const grupa = L.layerGroup().addTo(map);
    warstwaRef.current = grupa;
    return () => { map.removeLayer(grupa); warstwaRef.current = null; };
  }, [map]);

  useEffect(() => {
    const grupa = warstwaRef.current;
    if (!grupa) return;
    grupa.clearLayers();
    for (const s of skupiska) {
      const znacznik = L.marker([s.lat, s.lng], { icon: clusterDivIcon(s.ile, s.sporty) });
      // Kliknięcie skupiska przybliża do niego — tak samo, jak zachowuje się
      // klaster liczony po stronie przeglądarki. Użytkownik nie ma powodu
      // wiedzieć, że to dwie różne rzeczy.
      znacznik.on('click', () => map.flyTo([s.lat, s.lng], Math.min(map.getZoom() + 3, 14), { duration: 0.5 }));
      grupa.addLayer(znacznik);
    }
  }, [skupiska, map]);

  return null;
}

// ---------------------------------------------------------------------------
// MapLayer
// ---------------------------------------------------------------------------
function MapLayer({ fields, selectedId, selectedSource, onSelect }: {
  fields: Field[]; selectedId: string | null; selectedSource: SelSource;
  onSelect: (id: string, source: SelSource) => void;
}) {
  const map = useMap();
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const fieldsRef = useRef<Record<string, Field>>({});
  const prevSelectedRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Create the cluster group once. Markers are added/removed incrementally so a
  // filter change never tears down and rebuilds every pin.
  useEffect(() => {
    const cluster = L.markerClusterGroup({
      showCoverageOnHover: false,
      // Bigger radius → fewer, larger clusters → far fewer DOM nodes.
      maxClusterRadius: 60,
      iconCreateFunction: (c) => {
        const ms = c.getAllChildMarkers() as Array<L.Marker & { _sports?: string[] }>;
        return clusterDivIcon(c.getChildCount(), ms.flatMap((m) => m._sports ?? []));
      },
      spiderfyOnMaxZoom: true,
      // Keep clustering active much longer; at 13 every pin in view rendered
      // individually, which is what made dense areas crawl.
      disableClusteringAtZoom: 16,
      animate: true,
      // Add markers in chunks so the UI thread isn't blocked, and drop pins
      // outside the viewport from the DOM entirely.
      chunkedLoading: true,
      removeOutsideVisibleBounds: true,
    });
    clusterRef.current = cluster;
    map.addLayer(cluster);
    return () => {
      map.removeLayer(cluster);
      clusterRef.current = null;
      markersRef.current = {};
      fieldsRef.current = {};
    };
  }, [map]);

  // Sync markers with the current field set — only the difference is touched.
  useEffect(() => {
    const cluster = clusterRef.current;
    if (!cluster) return;

    const next: Record<string, Field> = {};
    for (const f of fields) next[f.id] = f;
    fieldsRef.current = next;

    const existing = markersRef.current;
    const toRemove: L.Marker[] = [];
    for (const id of Object.keys(existing)) {
      if (!next[id]) { toRemove.push(existing[id]); delete existing[id]; }
    }
    const toAdd: L.Marker[] = [];
    for (const f of fields) {
      if (existing[f.id]) continue;
      const m = L.marker([f.lat, f.lng], { icon: fieldPin(f, f.id === selectedId) }) as L.Marker & { _sports?: string[] };
      m._sports = f.sport;
      m.on('click', () => onSelectRef.current(f.id, 'map'));
      existing[f.id] = m;
      toAdd.push(m);
    }
    if (toRemove.length) cluster.removeLayers(toRemove);
    if (toAdd.length) cluster.addLayers(toAdd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fields]);

  // Repaint only the two pins that actually changed state (was O(n²) before).
  useEffect(() => {
    const markers = markersRef.current;
    const prev = prevSelectedRef.current;
    if (prev && prev !== selectedId) {
      const pf = fieldsRef.current[prev];
      if (pf && markers[prev]) markers[prev].setIcon(fieldPin(pf, false));
    }
    if (selectedId) {
      const sf = fieldsRef.current[selectedId];
      if (sf && markers[selectedId]) markers[selectedId].setIcon(fieldPin(sf, true));
    }
    prevSelectedRef.current = selectedId;
  }, [selectedId, fields]);

  // Przelot do zaznaczonego obiektu — DOKŁADNIE RAZ na zaznaczenie.
  //
  // `fields` było wcześniej w zależnościach i to zapętlało mapę: przelot kończy
  // się zdarzeniem `moveend`, obserwator kadru zgłasza nowy prostokąt, przychodzi
  // świeża lista obiektów (nowa tablica, choćby o tej samej treści), efekt rusza
  // ponownie i leci jeszcze raz w to samo miejsce. Z zewnątrz wyglądało to jak
  // drganie całej mapy po kliknięciu pinezki.
  const ostatniPrzelot = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedId) { ostatniPrzelot.current = null; return; }
    // Przy pierwszym wejściu ('init') zostaje szeroki widok — nie przybliżamy.
    if (selectedSource === 'init') return;
    if (ostatniPrzelot.current === selectedId) return;

    const f = fields.find((x) => x.id === selectedId);
    if (!f) return;                      // obiekt jeszcze nie dojechał
    ostatniPrzelot.current = selectedId;
    map.stop();
    map.flyTo([f.lat, f.lng], Math.max(map.getZoom(), 14), { duration: 0.45 });
    // `fields` zostaje w zależnościach, bo przy wejściu z linku `?boisko=`
    // obiekt dociera dopiero po pierwszym pobraniu. Pętli już nie ma —
    // pilnuje jej `ostatniPrzelot`.
  }, [selectedId, selectedSource, fields, map]);

  return null;
}

// ---------------------------------------------------------------------------
// VenueCard
// ---------------------------------------------------------------------------
function VenueCard({ field, games, hasGameToday, selected, backTo }: {
  field: Field; games: number; hasGameToday: boolean; selected?: boolean;
  /** Dokąd ma wrócić strzałka „wstecz" na stronie boiska.
   *
   *  FUNKCJA, NIE GOTOWY NAPIS: adres powrotu niesie bieżący środek i
   *  przybliżenie mapy, a te zmieniają się przy każdym przesunięciu. Napis
   *  policzony przy renderze byłby kadrem sprzed przewijania — czytamy go
   *  dopiero w chwili kliknięcia. */
  backTo?: () => string;
}) {
  const thumb = fieldPhotoUrl(field, 320, 320);
  // Nazwa + końcówka id: nazwy rodzajowe z OSM powtarzają się tysiące razy,
  // więc sam slug otwierał zawsze to samo boisko. Patrz `slugBoiska`.
  const slug = slugBoiska(field.name, field.id);
  const name = displayName(field.name);
  const surface = field.surface ? surfaceLabel(field.surface) : null;
  const typeLabel = field.venueType ? VENUE_TYPE_LABELS[field.venueType] ?? field.venueType : null;
  const fullAddress = field.address?.trim() || null;

  return (
    // `items-stretch` zamiast `h-full`: karta bierze wysokość z treści, a
    // miniatura dociąga się do niej sama. Sztywna wysokość znaczyła, że karta
    // z dwuliniową nazwą wylewała się poza swój kontener i wchodziła pod dolną
    // nawigację — dopełnienie liczy się od kontenera, nie od tego, co z niego
    // wystaje.
    <div className={[
      'flex w-full items-stretch gap-3.5 rounded-3xl bg-white p-3.5 shadow-[0_8px_30px_-8px_rgba(15,23,42,0.25)] transition-shadow',
      selected ? 'ring-2 ring-primary-700' : '',
    ].join(' ')}>
      <div className="relative w-[100px] shrink-0 overflow-hidden rounded-2xl bg-slate-100">
        {thumb && <img src={thumb} alt="" className="h-full w-full object-cover" />}
        {field.isIndoor && (
          <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            Hala
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-display text-[14px] font-bold leading-tight text-primary-700 line-clamp-2">
          {name}
        </p>
        {/* Sporty — pierwsza rzecz, o którą się pyta („da się tu zagrać w to,
            w co gram?"), a kafelek jej dotąd nie mówił wcale. Pinezki
            przychodzą okrojone; pełne dane dociąga `szczegoly` dla widocznych
            kart, więc tu po prostu może ich jeszcze nie być. */}
        {field.sport?.length > 0 && (
          <p className="text-[11px] font-medium text-slate-600 truncate">
            {field.sport.join(' · ')}
          </p>
        )}
        {(typeLabel || surface) && (
          <p className="text-[11px] text-slate-500 truncate">
            {typeLabel && <span>{typeLabel}</span>}
            {typeLabel && surface && <span className="mx-1">·</span>}
            {surface && <span>{surface}</span>}
          </p>
        )}
        {/* Adres w dwóch linijkach zamiast przyciętego do dwóch członów:
            „Swarzędz, ul. Pawia" bez numeru nie prowadzi pod właściwy budynek,
            a to jedyne miejsce na mapie, w którym adres w ogóle widać. */}
        {fullAddress && (
          <p className="text-[11px] text-slate-400 line-clamp-2 flex items-start gap-0.5">
            <MapPin className="w-2.5 h-2.5 shrink-0 mt-[3px]" />{fullAddress}
          </p>
        )}
        {games > 0 && (
          <p className="text-[11px] text-slate-400">
            👥 {games} {gamesWord(games)} / tydzień
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1">
          {hasGameToday && (
            <span className="text-[10px] font-semibold text-green-700 bg-green-50 border border-green-100 rounded-full px-1.5 py-0.5">
              📅 Dziś
            </span>
          )}
          {field.bookingEnabled && (
            <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 border border-blue-100 rounded-full px-1.5 py-0.5">
              Rezerwacja
            </span>
          )}
          {field.website && (
            <a
              href={externalUrl(field.website)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-500 bg-slate-50 border border-slate-200 rounded-full px-1.5 py-0.5 hover:text-primary-700 hover:border-primary-200"
            >
              <Globe className="w-2.5 h-2.5" /> www
            </a>
          )}
        </div>
        {/* DWIE DROGI Z KAFELKA, nie jedna. Dotąd jedyne wyjście prowadziło do
            opisu obiektu, skąd drogi do kreatora trzeba było szukać na własną
            rękę — mimo że mapa odpowiada na pytanie „gdzie zagrać".

            KOLEJNOŚĆ: „Zobacz boisko" zostaje główne, „Zorganizuj tutaj" jest
            skrótem obok. Nie z ostrożności przed nadmiarem meczów — te i tak
            rodzą się w wieloetapowym kreatorze, nie na kafelku — tylko dlatego,
            że mecz umawiany na obiekcie, którego się nie sprawdziło, to
            dokładnie ten mecz, który się nie odbędzie. Oświetlenie, nawierzchnia,
            to czy obiekt wymaga rezerwacji i czy ktoś już tam gra o tej porze
            — wszystko to stoi na stronie obiektu, a strona obiektu ma własne,
            szerokie „Zorganizuj tutaj". Domyślna droga prowadzi więc przez
            informację, skrót zostaje dla tych, którzy to boisko znają.

            Jeden pod drugim, nie obok siebie: przy 100-pikselowej miniaturze
            na wąskim telefonie na guziki zostaje ~185 px, w które dwa napisy
            tej długości się nie mieszczą — a skracanie ich do „Zorganizuj"
            i „Szczegóły" gubi to, co mówią. */}
        <div className="mt-auto flex flex-col gap-1.5 pt-1">
          <Link
            href={`/boisko/${slug}`}
            className="flex items-center justify-between gap-2 rounded-2xl bg-primary-700 px-3 py-2 text-sm font-bold text-white transition-colors hover:bg-primary-800"
            onClick={(e) => {
              e.stopPropagation();
              // Cel „wstecz" jedzie w sessionStorage, nie w URL-u — patrz
              // lib/powrot.ts. Link do boiska zostaje czystym, kanonicznym
              // adresem zamiast wariantu z ?wroc=.
              if (backTo) zapiszPowrot(backTo());
            }}
          >
            Zobacz boisko <span aria-hidden="true">›</span>
          </Link>
          <Link
            href={`/wydarzenia/nowe?fieldId=${field.id}`}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            onClick={(e) => e.stopPropagation()}
          >
            <CalendarPlus className="h-3.5 w-3.5" strokeWidth={2.5} /> Zorganizuj tutaj
          </Link>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pasek wyszukiwarki — JEDEN wiersz, rendered zarówno w sidebarze desktopu,
// jak i w nakładce mobile.
// ---------------------------------------------------------------------------
// Trzy kontrolki, bo odpowiadają na trzy różne pytania — ten sam podział co
// na dawnym /wydarzenia (poz. 8 przeglądu), teraz wspólny dla gier i obiektów:
//  • `Gry | Obiekty` — NA CO patrzę. Zmienia dane, dostaje pełny przełącznik.
//  • `Lista | Mapa` — JAK patrzę. Świadomie ODRĘBNY, WIDOCZNY przełącznik
//    (ten sam komponent co powyżej), nie mały guzik z ikoną — guzik nie mówi,
//    w jakim stanie jest teraz, przełącznik mówi to od razu, pokazując OBA
//    stany naraz. Od 2026-09-14 segmenty niosą IKONY zamiast napisów
//    (zgłoszone wprost): pasek łamał się na telefonie na dwa wiersze, a
//    kształt przełącznika — czyli to, co odróżnia go od guzika — zostaje.
//  • Ikona filtrów — CZEGO SZUKAM. Reszta (sport, cena, odległość, typ
//    obiektu…) zjeżdża do arkusza; ikona niesie LICZBĘ aktywnych, żeby
//    schowanie ich nie znaczyło „zapomnij, co ustawiłeś".
// Sport, „Wolne miejsca", „Za darmo", „Gry dziś" i Typ/Nawierzchnia siedzą
// dziś WYŁĄCZNIE w arkuszu filtrów (patrz `filtersModal` niżej) — nie w tym
// pasku. Przełączenie Gry↔Obiekty nie przestawia już kontrolek miejscami.
function SearchToolbar({
  showGames, onToggleShowGames,
  widok, setWidok,
  wrap,
}: {
  showGames: boolean;
  onToggleShowGames: () => void;
  widok: 'lista' | 'mapa';
  setWidok: (v: 'lista' | 'mapa') => void;
  wrap?: boolean;
}) {
  return (
    <div className={wrap ? 'flex flex-wrap items-center gap-2' : 'flex items-center gap-2'}>
      {/* Dwa tryby mapy są równorzędne — przełącznik pokazuje oba naraz zamiast
          chować „obiekty" za wyłączonym pillem „Pokaż gry". Semantyka i URL
          (`?gry=1`) bez zmian: „Gry" to dotychczasowe `showGames === true`. */}
      <SegmentedToggle
        ariaLabel="Co pokazać"
        value={showGames ? 'gry' : 'obiekty'}
        onChange={(v) => { if ((v === 'gry') !== showGames) onToggleShowGames(); }}
        options={[{ value: 'gry', label: 'Mecze' }, { value: 'obiekty', label: 'Obiekty' }] as const}
      />

      <div className="ml-auto flex items-center gap-2">
        {/* From 1024 px list and map stand side by side, so the switch is
            phone and tablet only (owner, 2026-12-18). */}
        <div className="lg:hidden">
        <SegmentedToggle
          ariaLabel="Jak pokazać"
          podpisy
          value={widok}
          onChange={setWidok}
          options={[
            { value: 'lista', label: 'Lista', icon: <List className="h-4 w-4" aria-hidden /> },
            { value: 'mapa',  label: 'Mapa',  icon: <MapIcon className="h-4 w-4" aria-hidden /> },
          ] as const}
        />
        </div>

        {/* DZWONKA ALERTU TU JUŻ NIE MA — 2026-09-14, zgłoszone wprost („a
            dzwonek nie ma tak być"). Sama ikona dzwonka w rzędzie guzików nie
            mówiła, co się stanie po dotknięciu, a stała obok drugiego dzwonka
            (powiadomienia, w wierszu tożsamości wyżej), który znaczy coś zupełnie
            innego. Wejście do alertu jest teraz PODPISANYM przyciskiem nad listą
            meczów — patrz `przyciskAlertu` niżej. */}

      </div>
    </div>
  );
}

/** Filters button. Since 2026-12-05 it sits next to the search field, under
 *  the toggles (owner: title like on the other tabs, search below). */
function PrzyciskFiltrow({ liczbaFiltrow, onOpenFilters }: { liczbaFiltrow: number; onOpenFilters: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpenFilters}
      aria-haspopup="dialog"
      aria-label={liczbaFiltrow > 0 ? `Filtry: ${liczbaFiltrow} aktywne` : 'Filtry'}
      className={clsx(
        // 44×44, nie 36×36: minimalny rozmiar celu dotyku (WCAG 2.5.5).
        // Ten sam rozmiar co `LocateMeButton` obok na mapie.
        'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border bg-white shadow-md transition-colors',
        liczbaFiltrow > 0 ? 'border-primary-700 bg-primary-50 text-primary-700' : 'border-slate-200 text-ink',
      )}
    >
      <SlidersHorizontal className="h-4 w-4" />
      {liczbaFiltrow > 0 && (
        <span className="absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-extrabold leading-none text-primary-950 ring-2 ring-white">
          {liczbaFiltrow}
        </span>
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Main explorer
// ---------------------------------------------------------------------------
export default function VenueExplorer({
  initialFields, initialEvents, widzianoWczesniej,
}: {
  initialFields?: Field[]; initialEvents?: EventItem[];
  /** Ostatnia wizyta na tej trasie (`KLUCZ_WYDARZENIA_WIDZIANO`) — mecz
   *  powstały PO tym znaczniku dostaje plakietkę „Nowość" w trybie gier.
   *  Ta sama reguła co dawniej na /wydarzenia (`EventsListView`), teraz
   *  tutaj, bo to ta trasa gasi pomarańczową kropkę „Szukaj" na dole. */
  widzianoWczesniej?: string | null;
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { statusFor, loading: relacjeLaduja } = useMyInvites();

  const [allFields, setAllFields] = useState<Field[]>(initialFields ?? []);
  const [events,    setEvents]    = useState<EventItem[]>(initialEvents ?? []);
  // Until the first answer the games list shows the loading screen, not the
  // "0 / 0" empty state (owner's recording 2026-12-07). The last answer is
  // kept in `lib/pamiecEkranu.ts`, so coming back to "Szukaj" does not wait.
  const [meczeWczytane, setMeczeWczytane] = useState(!!initialEvents);
  usePrzedMalowaniem(() => {
    if (initialEvents) return;
    const zapis = czytajPamiec<EventItem[]>('mecze-publiczne');
    if (zapis) { setEvents(zapis); setMeczeWczytane(true); }
  }, []);
  const [search,    setSearch]    = useState('');
  // Render only a window of cards to keep the list/carousel snappy (katalog: ponad 30 000 obiektów w całej Polsce).
  const PAGE = 60;
  const [visibleCount, setVisibleCount] = useState(PAGE);

  // Filters live in the URL so they survive back-navigation
  const sports         = useMemo(() => searchParams.getAll('sport'), [searchParams]);
  // `?type=` już nie istnieje — filtr „Typ obiektu" zdjęty 2026-09-18, patrz
  // komentarz przy `VENUE_TYPE_LABELS`. Stary link z tym parametrem otwiera
  // się dziś po prostu bez niego, zamiast pokazywać 1,5% katalogu.
  const surfaces       = useMemo(() => searchParams.getAll('surface'), [searchParams]);
  const onlyGamesToday = searchParams.get('today') === '1';

  /** Filtry, które umie policzyć SERWER — jedno źródło dla zapytania o pinezki
   *  i dla zapytania o skupiska, żeby liczba w kółku i liczba pinezek po
   *  przybliżeniu nigdy nie odpowiadały na dwa różne pytania. */
  const filtrySerwera = useMemo<FiltryObiektow>(
    () => ({ sporty: sports, nawierzchnie: surfaces }),
    [sports, surfaces],
  );

  // MIEJSCOWOŚĆ + PROMIEŃ siedzą w adresie tak samo jak reszta filtrów, więc
  // wracają z „wstecz" i dają się wysłać komuś linkiem. Punkt trzymamy jako
  // współrzędne, nie jako nazwę: `fields.city` jest wypełnione w dwóch
  // procentach, a `lat`/`lng` ma każdy obiekt i każdy mecz.
  const miejscowosc = useMemo<Miejscowosc | null>(() => {
    const nazwa = searchParams.get('m');
    const lat = Number(searchParams.get('mlat'));
    const lng = Number(searchParams.get('mlng'));
    if (!nazwa || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { nazwa, kontekst: searchParams.get('mopis') ?? '', lat, lng };
  }, [searchParams]);
  const promienKm = Number(searchParams.get('km')) || PROMIEN_DOMYSLNY_KM;
  // Tryb gier albo obiektów — jedyny stan tego przełącznika trzymany w URL, tak
  // jak `today`. Reszta filtrów trybu gier zostaje lokalnym stanem, spójnie
  // z tym, że /wydarzenia też nie trzyma swoich filtrów w URL.
  //
  // GRY SĄ DOMYŚLNE, obiekty wymagają jawnego `?gry=0` — odwrotnie niż do
  // 2026-08-26. Człowiek wchodzący tu z pytaniem „w co mogę dziś zagrać"
  // dostawał katalog boisk i musiał znaleźć przełącznik, o którym trzeba było
  // wiedzieć. Dolna nawigacja obchodziła to własnym `?gry=1`, ale każde inne
  // wejście na `/mapa` — kropka „Nowa gra w promieniu 5 km", udostępniony
  // link, wynik z wyszukiwarki — lądowało na obiektach. Katalog ~33 tys.
  // obiektów z OSM jest podstawą pod SEO i „zorganizuj tutaj"; pierwszym
  // ekranem dla gracza są OTWARTE MECZE (zgłoszone wprost).
  //
  // Wejścia, które naprawdę chcą katalogu („Mapa boisk" w nagłówku i stopce,
  // landing, /dlaczego-bojo, panel obiektu), mówią to teraz wprost adresem.
  const showGames = searchParams.get('gry') !== '0';
  // Wejście z konkretnym obiektem: `/mapa?boisko=<id>`. Używa go przycisk
  // „Zobacz na mapie" na stronie boiska — mapa ma wtedy otworzyć się na tym
  // obiekcie z jego kartą, zamiast na widoku całego kraju.
  const boiskoZLinku = searchParams.get('boisko');
  // Kadr zapamiętany przy wyjściu na stronę obiektu: `lat`, `lng`, `z`.
  // Bez tego powrót lądował na widoku całego kraju z samą zaznaczoną kartą —
  // filtry (sport, typ, nawierzchnia, tryb gier) też przepadały, bo adres
  // powrotu składał się z jednego parametru `boisko`, a reszta stanu mapy
  // siedzi właśnie w adresie.
  const widokZLinku = useMemo(() => {
    const lat = Number(searchParams.get('lat'));
    const lng = Number(searchParams.get('lng'));
    const z = Number(searchParams.get('z'));
    const komplet = searchParams.has('lat') && searchParams.has('lng') && searchParams.has('z');
    return komplet && Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(z)
      ? { lat, lng, z }
      : null;
  }, [searchParams]);

  function updateParams(patch: {
    sport?: string[]; surface?: string[]; today?: boolean; gry?: boolean;
    miejscowosc?: Miejscowosc | null; promienKm?: number;
  }) {
    const p = new URLSearchParams(searchParams.toString());
    // Zdjęty filtr zostawiłby w adresie własny ślad na zawsze — a ten adres
    // wraca z „wstecz" i idzie do ludzi linkiem.
    p.delete('type');
    if (patch.sport !== undefined) {
      p.delete('sport');
      patch.sport.forEach((s) => p.append('sport', s));
    }
    if (patch.surface !== undefined) {
      p.delete('surface');
      patch.surface.forEach((s) => p.append('surface', s));
    }
    if (patch.today !== undefined) {
      if (patch.today) p.set('today', '1'); else p.delete('today');
    }
    if (patch.gry !== undefined) {
      // Gry są domyślne, więc w adresie zostaje ślad tylko po WYJŚCIU z nich.
      if (patch.gry) p.delete('gry'); else p.set('gry', '0');
    }
    if (patch.miejscowosc !== undefined) {
      if (patch.miejscowosc) {
        p.set('m', patch.miejscowosc.nazwa);
        p.set('mlat', patch.miejscowosc.lat.toFixed(5));
        p.set('mlng', patch.miejscowosc.lng.toFixed(5));
        if (patch.miejscowosc.kontekst) p.set('mopis', patch.miejscowosc.kontekst);
        else p.delete('mopis');
      } else {
        ['m', 'mlat', 'mlng', 'mopis', 'km'].forEach((k) => p.delete(k));
      }
    }
    if (patch.promienKm !== undefined && patch.miejscowosc !== null) {
      p.set('km', String(patch.promienKm));
    }
    router.replace(`/mapa?${p.toString()}`, { scroll: false });
  }

  // Filtry NIE mają osobnych setterów per pole. Każdy z nich robiłby
  // `updateParams`, a ten buduje adres z `searchParams`, które nie odświeża
  // się synchronicznie — kilka wywołań z rzędu czytało ten sam stan sprzed
  // kliknięcia i nadpisywało się nawzajem. Zatwierdzenie arkusza idzie więc
  // JEDNYM wywołaniem ze wszystkimi polami naraz.

  // Przełącznik trybu — jeśli w sportach jest wartość spoza FOCUS_SPORTS
  // (np. „wielofunkcyjne"), włączenie trybu gier czyści ją: żaden mecz nigdy
  // nie ma takiego sportu, więc bez tego guarda filtr po cichu zerowałby wyniki.
  function toggleShowGames() {
    const next = !showGames;
    if (next && sports.some((s) => !(FOCUS_SPORTS as readonly string[]).includes(s))) {
      updateParams({ sport: [], gry: true });
      return;
    }
    updateParams({ gry: next });
  }

  // JAK patrzę — lista czy mapa. Wyłącznie lokalny stan (bez zmiany trybu
  // nie ma nawigacji między trasami, więc nie ma czego synchronizować z URL).
  //
  // DOMYŚLNY WIDOK IDZIE ZA RODZAJEM DANYCH, nie jest jeden dla całej trasy:
  //
  // • GRY → lista. Mecz to przede wszystkim TERMIN i wolne miejsca, a tego
  //   pinezka nie mówi — trzeba w nią kliknąć, żeby się dowiedzieć, czy w ogóle
  //   jest o czym rozmawiać. Lista odpowiada na „w co mogę zagrać" od razu,
  //   bez przybliżania i bez zgody na lokalizację: `getPublicEvents()` pobiera
  //   wszystkie otwarte mecze naraz, niezależnie od kadru mapy. Otwartych
  //   meczów są dziesiątki, więc lista się nie zapycha.
  // • OBIEKTY → mapa. „Gdzie jest boisko" to pytanie z gruntu przestrzenne,
  //   a katalog liczy dziesiątki tysięcy pozycji — lista jest tu narzędziem
  //   drugiego wyboru, nie pierwszego.
  //
  // Wejście z dolnej nawigacji („Szukaj" → `/mapa?gry=1`) trafia więc od razu
  // na listę otwartych meczów.
  const [widok, setWidok] = useState<'lista' | 'mapa'>(showGames ? 'lista' : 'mapa');

  // Modal Sport/Nawierzchnia — szkic w tym samym stylu co na
  // dawnym /wydarzenia: wybory aplikują się dopiero na „Pokaż N obiektów".
  // Sport dołączył tu z paska (D-scalenie): przełączenie Gry↔Obiekty
  // przestawiało dawniej pigułkę sportu razem z resztą paska, a teraz pasek
  // ma stały kształt niezależnie od trybu.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draftSurfaces, setDraftSurfaces] = useState<string[]>(surfaces);
  const [draftSports, setDraftSports] = useState<string[]>(sports);
  const [draftMiejscowosc, setDraftMiejscowosc] = useState<Miejscowosc | null>(miejscowosc);
  const [draftPromienKm, setDraftPromienKm] = useState<number>(promienKm);

  // Tryb gier (D11/D12) — lokalny stan filtrów, ten sam kształt co na
  // /wydarzenia, minus Sortuj: /mapa jest zawsze mapą, więc kolejność
  // pinezek/listy sidebara zostaje chronologiczna na stałe, bez UI do zmiany.
  const gamesSort: SortBy = 'termin';
  const [gamesDate, setGamesDate] = useState<DateFilter>('wszystkie');
  const [gamesRadius, setGamesRadius] = useState<number | null>(null);
  const [gamesMinFreeSpots, setGamesMinFreeSpots] = useState(MIN_SPOTS_DOMYSLNIE);
  // `gamesOnlyFreeSpots`/`gamesOnlyNoCost` zniknęły 2026-09-14 razem
  // z pigułkami, które je ustawiały. Zostawienie ich byłoby gorsze niż
  // usunięcie: nie dawały się już zmienić, więc filtr wisiałby na stałe
  // na `false` i nikt by nie wiedział, że w ogóle istnieje.
  //
  // FILTR CENY ZNIKNĄŁ TEGO SAMEGO DNIA (zgłoszone wprost). Pytał o górny
  // limit w złotych, a mecze w Bojo są albo za darmo, albo za kilkanaście
  // złotych od osoby — czyli suwak 0–100 zł rozstrzygał wybór, którego nikt
  // nie ma. Cena jest na karcie meczu i to wystarcza. `filterByMaxPrice`
  // odeszło razem z nim z `lib/eventFilters.ts`: helper bez wywołania to
  // martwy kod, który następna osoba weźmie za działający filtr.
  const [gamesUserPos, setGamesUserPos] = useState<{ lat: number; lng: number } | null>(null);

  // ALERT O NOWYM MECZU — to samo wejście co w arkuszu filtrów na
  // `/wydarzenia`. Tryb gier na mapie zadaje dokładnie to samo pytanie („gdzie
  // i w co chcę zagrać"), więc odpowiedź „nie ma, ale damy znać" należy się
  // tak samo tutaj. Zgłoszone wprost: na mapie alertu nie było.
  const { user: zalogowany } = useAuth();
  // Alertów może być WIELE (2026-09-15), więc pasek pyta tylko o to, czy jest
  // CHOĆ JEDEN działający — zarządza się nimi w profilu, nie tutaj.
  const [maAlert, setMaAlert] = useState(false);
  const [oknoAlertu, setOknoAlertu] = useState(false);
  useEffect(() => {
    if (!SHOW_GAME_ALERTS || !zalogowany) return;
    let zywe = true;
    getMojeAlerty().then((a) => { if (zywe) setMaAlert(maAktywnyAlert(a)); }).catch(() => {});
    return () => { zywe = false; };
  }, [zalogowany]);
  const otworzAlert = () => {
    if (!zalogowany) {
      // Pełny adres z filtrami, nie gołe `/mapa`: sport, miejscowość i promień
      // siedzą tu w parametrach od dawna, a stare przekierowanie i tak je
      // wyrzucało. Znacznik `alert=1` przywraca sam zamiar.
      router.push(logowanieDlaAlertu(window.location.pathname + window.location.search));
      return;
    }
    setSheetOpen(false);
    setOknoAlertu(true);
  };
  // Powrót z logowania z `alert=1` — okno otwiera się samo, a znacznik znika
  // z adresu, żeby odświeżenie nie wywoływało go w kółko.
  useEffect(() => {
    const { otworz, adres } = zamiarAlertuZAdresu(window.location.pathname + window.location.search);
    if (!otworz || !zalogowany) return;
    window.history.replaceState(null, '', adres);
    setOknoAlertu(true);
  }, [zalogowany]);
  const [gamesGeoBusy, setGamesGeoBusy] = useState(false);
  const [gamesGeoError, setGamesGeoError] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const [draftGamesDate, setDraftGamesDate] = useState<DateFilter>(gamesDate);
  const [draftGamesRadius, setDraftGamesRadius] = useState<number | null>(gamesRadius);
  const [draftGamesMinFreeSpots, setDraftGamesMinFreeSpots] = useState(gamesMinFreeSpots);
  const [draftOnlyGamesToday, setDraftOnlyGamesToday] = useState(onlyGamesToday);

  const openSheet = () => {
    setDraftSurfaces(surfaces);
    setDraftSports(sports);
    setDraftMiejscowosc(miejscowosc);
    setDraftPromienKm(promienKm);
    setDraftOnlyGamesToday(onlyGamesToday);
    setDraftGamesDate(gamesDate);
    setDraftGamesRadius(gamesRadius);
    setDraftGamesMinFreeSpots(gamesMinFreeSpots);
    setSheetOpen(true);
  };

  const applyGamesDraft = async () => {
    setGamesGeoError(null);
    updateParams({ sport: draftSports, miejscowosc: draftMiejscowosc, promienKm: draftPromienKm });
    setGamesDate(draftGamesDate);
    setGamesMinFreeSpots(draftGamesMinFreeSpots);
    // Wybrana miejscowość jest już punktem — pytanie o zgodę na lokalizację
    // byłoby wtedy pytaniem o coś, czego nie użyjemy.
    const needsGeo = !draftMiejscowosc && draftGamesRadius != null && !gamesUserPos;
    if (!needsGeo) { setGamesRadius(draftGamesRadius); return; }
    setGamesGeoBusy(true);
    const res = await getCurrentLocation();
    setGamesGeoBusy(false);
    if (res.ok) {
      setGamesUserPos({ lat: res.lat, lng: res.lng });
      setGamesRadius(draftGamesRadius);
    } else {
      setGamesGeoError(geoErrorMessage(res.kind));
      setGamesRadius(null);
    }
  };

  const clearGamesDraft = () => {
    setDraftSports([]);
    setDraftMiejscowosc(null);
    setDraftPromienKm(PROMIEN_DOMYSLNY_KM);
    setDraftGamesDate('wszystkie');
    setDraftGamesRadius(null);
    setDraftGamesMinFreeSpots(MIN_SPOTS_DOMYSLNIE);
  };

  // Instancja Leafleta wyciągnięta z MapContainera — potrzebna
  // LocateMeButton, który stoi poza mapą i nie ma useMap().
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);

  // Powrót z widoku „Lista": kontener mapy miał przez chwilę `display: none`
  // (zerowy rozmiar), a Leaflet mierzy go raz przy montowaniu i potem ufa
  // własnemu cache'owi. Bez `invalidateSize()` mapa zostawała ucięta do
  // rozmiaru sprzed schowania — kafelki renderowały się tylko w lewym górnym
  // rogu. `setTimeout(0)`: przełącznik musi najpierw zdjąć klasę `hidden`
  // (przeglądarka przeliczyć layout), zanim Leaflet zmierzy nowy rozmiar.
  // Desktop (lg+): list and map side by side, list collapsible.
  const { zwinieta: listaZwinieta, przelacz: przelaczListe } = useListaObokMapy();
  useMapaDopasowanaDoRozmiaru(mapInstance);

  useEffect(() => {
    if (widok !== 'mapa' || !mapInstance) return;
    const id = setTimeout(() => mapInstance.invalidateSize(), 0);
    return () => clearTimeout(id);
  }, [widok, mapInstance]);

  // Kadr i przybliżenie mapy. Od nich zależy, CO w ogóle pobieramy: przy
  // oddaleniu same liczby w siatce, przy przybliżeniu konkretne obiekty.
  const [kadr, setKadr] = useState<Kadr | null>(null);
  const [zoom, setZoom] = useState(POLSKA_ZOOM);
  const [skupiska, setSkupiska] = useState<Skupisko[]>([]);
  const [ladujeKadr, setLadujeKadr] = useState(false);

  const [selected, setSelected] = useState<{ id: string | null; source: SelSource }>({ id: null, source: 'init' });
  const selectedId     = selected.id;
  const selectedSource = selected.source;

  // Desktop sidebar
  const sidebarRef      = useRef<HTMLDivElement>(null);
  const sidebarCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  const onSelect = useCallback((id: string, source: SelSource) => {
    setSelected({ id, source });
  }, []);

  const onKadrZmiana = useCallback((k: Kadr, z: number) => {
    setKadr(k);
    setZoom(z);
    // Kadr ląduje też w ADRESIE, przez `replaceState`.
    //
    // Po co, skoro „wstecz" w aplikacji dostaje gotowy cel z `budujPowrot`:
    // bo na telefonie ludzie cofają się gestem i systemowym przyciskiem, a te
    // wracają do adresu, który stał w historii — czyli do mapy bez kadru.
    // `replaceState` nadpisuje BIEŻĄCY wpis historii zamiast dokładać nowy,
    // więc przesuwanie mapy nie zapycha „wstecz" dziesiątkami kroków, a powrót
    // trafia w kadr sprzed wyjścia. Przy okazji adres mapy staje się
    // udostępnialny — dotąd wysłanie mapy komuś znaczyło wysłanie widoku
    // całego kraju.
    //
    // Poza Reactem (`router.replace` przeładowałby dane przy każdym drgnięciu
    // mapy), więc `searchParams` tego nie zobaczy — i nie musi: czytamy to
    // wyłącznie przy wejściu na stronę.
    if (typeof window === 'undefined') return;
    try {
      const p = new URLSearchParams(window.location.search);
      p.set('lat', ((k.latMin + k.latMax) / 2).toFixed(5));
      p.set('lng', ((k.lngMin + k.lngMax) / 2).toFixed(5));
      p.set('z', String(z));
      window.history.replaceState(null, '', `${window.location.pathname}?${p.toString()}`);
    } catch { /* stary przeglądarkowy wyjątek — kadr po prostu się nie zapisze */ }
  }, []);

  // Przywrócenie kadru z adresu — RAZ, przy pierwszym dostępnym Leaflecie.
  // Później mapą rządzi już użytkownik; powtórzenie tego przy każdej zmianie
  // adresu (a ten zmienia się przy każdym kliknięciu filtra) odrzucałoby go
  // z powrotem tam, skąd wrócił.
  const kadrPrzywrocony = useRef(false);
  useEffect(() => {
    if (!mapInstance || !widokZLinku || kadrPrzywrocony.current) return;
    kadrPrzywrocony.current = true;
    mapInstance.setView([widokZLinku.lat, widokZLinku.lng], widokZLinku.z);
  }, [mapInstance, widokZLinku]);

  /**
   * Adres powrotu ze strony obiektu: CAŁY bieżący stan mapy, nie sam obiekt.
   *
   * Filtry siedzą w adresie (`sport`, `type`, `surface`, `today`, `gry`), więc
   * przepisujemy je w komplecie; kadr i przybliżenie w adresie nie siedzą, więc
   * dokładamy je ze świeżej instancji Leafleta. Pięć miejsc po przecinku to
   * około metra — więcej nie ma sensu, a adres robi się nieczytelny.
   */
  const budujPowrot = useCallback((fieldId: string) => {
    const p = new URLSearchParams(searchParams.toString());
    p.set('boisko', fieldId);
    const srodek = mapInstance?.getCenter();
    if (srodek) {
      p.set('lat', srodek.lat.toFixed(5));
      p.set('lng', srodek.lng.toFixed(5));
      p.set('z', String(mapInstance!.getZoom()));
    }
    return `/mapa?${p.toString()}`;
  }, [searchParams, mapInstance]);

  useEffect(() => {
    if (initialFields || initialEvents) return;
    let cancelled = false;
    getPublicEvents()
      .then((evs) => {
        if (cancelled) return;
        const aktywne = evs.filter((e) => e.status !== 'cancelled');
        setEvents(aktywne);
        zapiszPamiec('mecze-publiczne', aktywne);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setMeczeWczytane(true); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Szukanie po tekście — poza bieżącym kadrem, w całym katalogu.
  //
  // Dawniej pole szukania filtrowało wyłącznie `allFields`, czyli to, co i
  // tak było już wczytane dla bieżącego kadru: przy oddaleniu (tryb skupisk)
  // ta lista jest pusta, więc szukanie nic nie znajdowało; przy przybliżeniu
  // ograniczało się do tego, co widać, więc wpisanie miasta spoza widoku też
  // nic nie dawało. `searchExplorerFields()` już istniała (używają jej
  // pickery lokalizacji), tylko nigdy nie była tu wpięta.
  const [searchResults, setSearchResults] = useState<Field[] | null>(null);
  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) { setSearchResults(null); return; }
    let cancelled = false;
    const t = setTimeout(() => {
      searchExplorerFields(q, 60)
        .then((r) => { if (!cancelled) setSearchResults(r); })
        .catch(() => { if (!cancelled) setSearchResults([]); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [search]);

  // Mapa dopasowuje się do wyników wyszukiwania — inaczej wynik potrafiłby
  // leżeć całkowicie poza aktualnie widocznym kadrem.
  useEffect(() => {
    if (!mapInstance || !searchResults || searchResults.length === 0) return;
    const bounds = L.latLngBounds(searchResults.map((f) => [f.lat, f.lng] as [number, number]));
    mapInstance.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  }, [mapInstance, searchResults]);

  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);

  const fieldStats = useMemo(() => {
    const weekEnd = new Date(today); weekEnd.setDate(today.getDate() + 7);
    const stats: Record<string, { count: number; today: boolean }> = {};
    for (const e of events) {
      if (!e.fieldId) continue;
      const d = new Date(e.date); d.setHours(0, 0, 0, 0);
      if (d < today || d > weekEnd) continue;
      if (!stats[e.fieldId]) stats[e.fieldId] = { count: 0, today: false };
      stats[e.fieldId].count++;
      if (d.getTime() === today.getTime()) stats[e.fieldId].today = true;
    }
    return stats;
  }, [events, today]);

  /** Obiekty, na których ktoś dziś gra. Garstka w skali kraju, a wiemy o nich
   *  z `events` — czyli bez żadnego nowego zapytania o listę. */
  const idsZGraDzis = useMemo(
    () => Object.keys(fieldStats).filter((id) => fieldStats[id].today),
    [fieldStats],
  );

  /**
   * „GRY DZIŚ" PRZY ODDALONEJ MAPIE POKAZUJE OBIEKTY, NIE KÓŁKA — 2026-09-18.
   *
   * Skupiska liczy baza i umie zawęzić je sportem oraz nawierzchnią, ale nie
   * wie nic o meczach. Do dziś znaczyło to, że włączenie „Gry dziś" na widoku
   * kraju nie zmieniało ANI kółek, ANI liczby nad mapą — filtr wyglądał na
   * zepsuty dokładnie tam, gdzie mapa się otwiera. Obiektów z grą dziś są
   * w skali kraju dziesiątki, więc zamiast liczyć je w siatce po prostu
   * pokazujemy je wprost, niezależnie od kadru.
   */
  const graDzisWszedzie = onlyGamesToday && zoom < ZOOM_SKUPISK && search.trim().length < 2;

  // Obiekty albo skupiska — zależnie od przybliżenia i zawsze dla widocznego
  // kadru. Poniżej progu pobieranie pojedynczych obiektów nie ma sensu: przy
  // widoku kraju byłoby ich kilkadziesiąt tysięcy, a i tak zobaczyłbyś z nich
  // kilkanaście kółek z liczbami.
  //
  // FILTRY IDĄ DO BAZY (`filtrySerwera`), nie tylko do `zastosujFiltry` niżej.
  // Odpowiedź PostgREST jest przycięta do stronicy, więc filtrowanie wyłącznie
  // po stronie przeglądarki znaczyło „pokaż te siatkówki, które zmieściły się
  // w pierwszym tysiącu wierszy kadru" — patrz `getExplorerFields` w lib/api.ts.
  // Obiekty z grą dziś nie zależą od kadru, więc mają własny efekt — inaczej
  // każde drgnięcie mapy powtarzałoby to samo zapytanie o te same identyfikatory.
  useEffect(() => {
    if (initialFields || !graDzisWszedzie) return;
    let anulowane = false;
    setLadujeKadr(true);
    getFieldsByIds(idsZGraDzis)
      .then((f) => {
        if (anulowane) return;
        // Ta sama bramka co w zapytaniu o kadr: mecz bywa na obiekcie, który
        // nie jest na mapie publiczny, a pinezka nie ma prawa go tu wystawić.
        setAllFields(f.filter((v) => v.mapVisibility === 'public'));
        setSkupiska([]);
      })
      .catch(() => {})
      .finally(() => { if (!anulowane) setLadujeKadr(false); });
    return () => { anulowane = true; };
  }, [initialFields, graDzisWszedzie, idsZGraDzis]);

  useEffect(() => {
    if (initialFields || !kadr || graDzisWszedzie) return;
    // Aktywne szukanie ma własne źródło danych (searchExplorerFields) —
    // pobieranie po kadrze byłoby tu tylko zmarnowanym zapytaniem w tle.
    if (search.trim().length >= 2) return;
    let cancelled = false;

    if (zoom < ZOOM_SKUPISK) {
      // Krok siatki maleje z przybliżeniem: przy widoku kraju grube kwadraty,
      // przy widoku województwa drobniejsze.
      const krok = krokSiatki(zoom);
      getExplorerClusters(kadr, krok, filtrySerwera)
        .then((s) => { if (!cancelled) { setSkupiska(s); setAllFields([]); } })
        .catch(() => {});
    } else {
      // `ladujeKadr` odróżnia „jeszcze nie wiem" od „wiem, że pusto". Bez tego
      // przejście przez próg ZOOM_SKUPISK migało komunikatem o pustym kadrze:
      // gałąź skupisk zeruje `allFields`, więc przez te ~300 ms zapytania
      // wyglądało to identycznie jak realnie pusty kadr.
      setLadujeKadr(true);
      getExplorerFields(poszerzKadr(kadr), filtrySerwera)
        .then((f) => { if (!cancelled) { setAllFields(f); setSkupiska([]); } })
        .catch(() => {})
        .finally(() => { if (!cancelled) setLadujeKadr(false); });
    }
    return () => { cancelled = true; };
  }, [kadr, zoom, filtrySerwera, initialFields, search, graDzisWszedzie]);

  // ── Pusta lista dobiera się SAMA, po współrzędnych ───────────────────
  //
  // DLACZEGO NIE PO MIASTACH. Do 2026-08-27 stały tu kafelki miast z liczbami,
  // liczone z `fields.city`. Zrzut z produkcji pokazał, ile ta kolumna jest
  // warta: katalog ma 38 314 obiektów, a wszystkie miasta razem ~900 (Poznań
  // 54). Backfill lokalizacji przeszedł po jakichś dwóch procentach, więc
  // kafelek kłamał liczbą I dowoził do garstki zamiast do wszystkiego, co
  // w mieście jest. `lat`/`lng` ma NATOMIAST każdy obiekt — i po nich dobieramy.
  //
  // Lista nie czeka też na kliknięcie: ma się wypełnić sama.
  //   • znamy położenie (zgoda już udzielona) → okolica gracza,
  //   • nie znamy → okolica Poznania (decyzja właściciela: to jest miasto,
  //     w którym Bojo startuje, więc puste Bojo pokazuje żywe Bojo).
  // Zgody NIE WYPRASZAMY przy wejściu — pytanie z zaskoczenia przy starcie
  // strony ludzie odruchowo odrzucają, a odrzuconej zgody nie da się cofnąć
  // bez wchodzenia w ustawienia przeglądarki. Pyta dopiero przycisk.
  // LISTA STARTOWA MA WŁASNY STAN, NIE `searchResults`. Wpisywanie jej do
  // `searchResults` było błędem: z tego samego pola żyją PINEZKI NA MAPIE
  // (`searchResults ?? allFields`). Po wejściu do katalogu lista startowa
  // dobierała okolicę Poznania i od tej chwili mapa pokazywała Poznań
  // NIEZALEŻNIE od tego, gdzie użytkownik przewinął — nad Krakowem pinezki
  // po prostu znikały, bo te jedyne, które istniały, leżały 400 km dalej.
  // `searchResults` znaczy dziś wyłącznie „wynik szukania po tekście".
  const [listaStartowa, setListaStartowa] = useState<Field[] | null>(null);
  const [ladujeBlisko, setLadujeBlisko] = useState(false);
  const [bladGeoListy, setBladGeoListy] = useState<string | null>(null);
  const [dobranoStart, setDobranoStart] = useState(false);

  /** Pobiera obiekty wokół punktu i podaje je liście, posortowane po
   *  odległości. `kadrWokol` daje KWADRAT (baza nie ma PostGIS), więc dopiero
   *  sortowanie po `distanceKm` robi z tego użyteczną kolejność. */
  const pokazWokol = useCallback(async (lat: number, lng: number) => {
    const znalezione = await getExplorerFields(kadrWokol(lat, lng, PROMIEN_LISTY_KM));
    znalezione.sort((a, b) =>
      distanceKm(lat, lng, a.lat, a.lng) - distanceKm(lat, lng, b.lat, b.lng));
    setListaStartowa(znalezione);
    return znalezione.length;
  }, []);

  const trybSkupiskTeraz = zoom < ZOOM_SKUPISK;
  useEffect(() => {
    // Raz na wejście i tylko wtedy, gdy lista naprawdę jest pusta z powodu
    // oddalenia — po ręcznym szukaniu nie ma czego dobierać.
    if (dobranoStart || !trybSkupiskTeraz || listaStartowa !== null) return;
    setDobranoStart(true);
    let anulowane = false;

    (async () => {
      // NAJPIERW POZNAŃ, DOPIERO POTEM GRACZ — i to nie jest kwestia gustu.
      // Sprawdzenie zgody na lokalizację (Permissions API + `getCurrentPosition`)
      // potrafi nie odpowiedzieć wcale; przy `await` na wejściu lista zostawała
      // wtedy pusta w nieskończoność, bo do zapytania o kadr nigdy nie dochodziło.
      // Tak lista ma treść od razu, a położenie gracza tylko ją podmienia.
      try {
        await pokazWokol(POZNAN.lat, POZNAN.lng);
      } catch { /* lista zostaje pusta, przycisk niżej wciąż działa */ }
      if (anulowane) return;

      const pozycja = await pozycjaBezPytania();
      if (anulowane || !pozycja) return;
      try {
        // Pusto wokół gracza nie jest odpowiedzią — wtedy zostaje Poznań.
        const ile = await pokazWokol(pozycja.lat, pozycja.lng);
        if (!anulowane && ile === 0) await pokazWokol(POZNAN.lat, POZNAN.lng);
      } catch { /* zostaje to, co już jest na liście */ }
    })();

    return () => { anulowane = true; };
  }, [dobranoStart, trybSkupiskTeraz, listaStartowa, pokazWokol]);

  // Wybrana miejscowość: dociągamy obiekty wokół niej i lecimy tam mapą.
  //
  // Osobne pobranie, a nie filtrowanie `allFields`: przy oddalonej mapie
  // `allFields` jest PUSTE z założenia (z bazy lecą wtedy same liczby
  // w siatce), więc filtr po odległości nie miałby czego zawężać i wybór
  // miejscowości dawałby pustą listę.
  const [listaWokolMiejscowosci, setListaWokolMiejscowosci] = useState<Field[] | null>(null);
  useEffect(() => {
    if (!miejscowosc) { setListaWokolMiejscowosci(null); return; }
    let anulowane = false;
    getExplorerFields(kadrWokol(miejscowosc.lat, miejscowosc.lng, promienKm))
      .then((f) => { if (!anulowane) setListaWokolMiejscowosci(f); })
      .catch(() => { if (!anulowane) setListaWokolMiejscowosci([]); });
    return () => { anulowane = true; };
  }, [miejscowosc, promienKm]);

  // Mapa idzie za wyborem — inaczej filtr zawężałby listę do miejsca, którego
  // na mapie nie widać. Przybliżenie z promienia: 5 km ≈ 13, 50 km ≈ 9.
  useEffect(() => {
    if (!mapInstance || !miejscowosc) return;
    const z = promienKm <= 5 ? 13 : promienKm <= 10 ? 12 : promienKm <= 25 ? 11 : 10;
    mapInstance.setView([miejscowosc.lat, miejscowosc.lng], z);
  }, [mapInstance, miejscowosc, promienKm]);

  // Podgląd dla WERSJI ROBOCZEJ miejscowości w arkuszu filtrów — osobne
  // zapytanie, bo bez niego nie ma skąd wziąć liczby dla miejsca, którego
  // jeszcze nie zatwierdzono. Bez tego CTA arkusza liczyło z `wKadrze`
  // (skupiska kadru mapy — 0, gdy user nigdy nie ruszył mapą) i pokazywało
  // „Pokaż 0 boisk", mimo że po kliknięciu wchodziły dziesiątki wyników.
  // Zgłoszone wprost. Tylko przy otwartym arkuszu — zapytanie o każdą
  // podpowiedź w polu tekstowym byłoby zmarnowane.
  const [listaDlaPodgladu, setListaDlaPodgladu] = useState<Field[] | null>(null);
  useEffect(() => {
    if (!sheetOpen || !draftMiejscowosc) { setListaDlaPodgladu(null); return; }
    let anulowane = false;
    getExplorerFields(kadrWokol(draftMiejscowosc.lat, draftMiejscowosc.lng, draftPromienKm))
      .then((f) => { if (!anulowane) setListaDlaPodgladu(f); })
      .catch(() => { if (!anulowane) setListaDlaPodgladu([]); });
    return () => { anulowane = true; };
  }, [sheetOpen, draftMiejscowosc, draftPromienKm]);

  const pokazBliskoMnie = async () => {
    setBladGeoListy(null);
    setLadujeBlisko(true);
    const res = await getCurrentLocation();
    if (!res.ok) {
      setLadujeBlisko(false);
      setBladGeoListy(geoErrorMessage(res.kind));
      return;
    }
    try {
      const ile = await pokazWokol(res.lat, res.lng);
      if (ile === 0) {
        setBladGeoListy(`W promieniu ${PROMIEN_LISTY_KM} km nie ma jeszcze żadnego obiektu w katalogu.`);
      }
    } catch {
      setBladGeoListy('Nie udało się pobrać obiektów. Spróbuj jeszcze raz.');
    }
    setLadujeBlisko(false);
  };

  /** Filtry z paska i arkusza — te same dla listy i dla mapy. Wspólna funkcja,
   *  bo rozjazd między nimi znaczy „widzę na mapie pinezkę, której nie ma na
   *  liście", czyli dokładnie to, czego nie da się wytłumaczyć. */
  const zastosujFiltry = useCallback((wejscie: Field[]) => {
    let list = wejscie;
    // `pasujeSport`, nie gołe `includes`: „Piłka nożna" ma łapać też obiekty
    // opisane wyłącznie jako `futsal` (patrz `rozwinSporty` w lib/sports.ts).
    // Ta sama funkcja zawęża zapytanie po stronie bazy, więc lista i pinezki
    // nie mogą się tu rozjechać.
    if (sports.length > 0)   list = list.filter((f) => pasujeSport(f.sport, sports));
    if (surfaces.length > 0) list = list.filter((f) => surfaces.includes(f.surface ?? ''));
    if (onlyGamesToday) list = list.filter((f) => fieldStats[f.id]?.today);
    // Lokalny filtr tekstowy zostaje jako dodatkowe zawężenie w obrębie
    // wyników z searchExplorerFields — bez efektu, gdy szukanie nieaktywne
    // (wtedy `q` filtruje to, co i tak jest w bieżącym kadrze, jak dawniej).
    //
    // OGONKI: `foldText` jest tu konieczne, nie kosmetyczne. Samo `toLowerCase`
    // znaczyło, że „poznan" nie zawiera się w „Orlik Poznań", więc ten filtr
    // wyrzucał WSZYSTKO, co przyszło z serwera — mapa zostawała bez pinezek,
    // z samymi kółkami skupisk sprzed szukania. Helper istnieje od czasu tego
    // samego błędu na /wydarzenia („pilka" nie znajdowało „piłka nożna"),
    // tylko nigdy nie był wpięty w mapę.
    const q = foldText(search);
    if (q) list = list.filter((f) => foldedIncludes(f.name, q) || foldedIncludes(f.address, q));
    // Miejscowość zawęża po ODLEGŁOŚCI od punktu, nie po nazwie w bazie —
    // i wtedy sortujemy po niej, bo „najbliżej" jest jedyną kolejnością, która
    // przy wybranym punkcie coś znaczy.
    if (miejscowosc) {
      list = list
        .filter((f) => distanceKm(miejscowosc.lat, miejscowosc.lng, f.lat, f.lng) <= promienKm);
      return [...list].sort((a, b) =>
        distanceKm(miejscowosc.lat, miejscowosc.lng, a.lat, a.lng)
        - distanceKm(miejscowosc.lat, miejscowosc.lng, b.lat, b.lng));
    }
    return [...list].sort((a, b) => mortonKey(a.lat, a.lng) - mortonKey(b.lat, b.lng));
  }, [sports, surfaces, onlyGamesToday, fieldStats, search, miejscowosc, promienKm]);

  /**
   * CO WIDAĆ NA MAPIE. Wyłącznie to, co leży w bieżącym kadrze (`allFields`) —
   * albo wyniki szukania po tekście, bo wtedy mapa świadomie do nich leci.
   * LISTA STARTOWA TU NIE WCHODZI: to podpowiedź dla pustej listy przy
   * oddalonej mapie, a nie odpowiedź na pytanie „co jest w tym miejscu".
   */
  const fieldsNaMapie = useMemo(
    () => zastosujFiltry(searchResults ?? allFields),
    [zastosujFiltry, searchResults, allFields],
  );

  /**
   * CO WIDAĆ NA LIŚCIE. To samo co na mapie, z jednym wyjątkiem: przy
   * oddalonej mapie (tryb skupisk) `allFields` jest pusty Z ZAŁOŻENIA — z bazy
   * lecą wtedy same liczby w siatce — więc lista bierze wtedy okolicę dobraną
   * na starcie, zamiast pokazywać pustkę.
   */
  const fields = useMemo(() => {
    if (searchResults) return zastosujFiltry(searchResults);
    if (trybSkupiskTeraz && allFields.length === 0) return zastosujFiltry(listaWokolMiejscowosci ?? listaStartowa ?? []);
    return zastosujFiltry(allFields);
  }, [zastosujFiltry, searchResults, allFields, trybSkupiskTeraz, listaStartowa, listaWokolMiejscowosci]);

  /**
   * ŚRODEK, od którego liczymy odległość do meczu.
   *
   * Wybrana miejscowość bije położenie gracza: jeśli ktoś świadomie wpisał
   * „Wrocław", to pyta o Wrocław, choćby stał w Poznaniu. Bez wyboru zostaje
   * geolokalizacja — czyli zachowanie sprzed tego filtra.
   */
  const srodekGier = miejscowosc ?? gamesUserPos;

  // Promień z filtra miejscowości działa też na mecze. Bez tego wybór
  // „Wrocław, 10 km" przestawiałby tylko listę obiektów, a mecze zostawały
  // z całej Polski — jeden filtr, dwa różne znaczenia.
  const promienGier = miejscowosc ? promienKm : gamesRadius;

  // Tryb gier (D11) — reużywa `events`, już pobierane wyżej dla fieldStats,
  // zero nowego zapytania. Ten sam pipeline co /wydarzenia (matchesDateFilter,
  // filterByRadius/MaxPrice/MinFreeSpots, sortEvents), z lokalnym stanem gamesX.
  /** Sport, przełączniki i szukanie — sparametryzowane, bo liczą to samo dla
   *  DWÓCH różnych zestawów wartości: zastosowanych (wynik na mapie i liście)
   *  oraz szkicu z otwartego arkusza (podgląd „Pokaż N meczy").
   *
   *  Wcześniej podgląd brał tę listę gotową, czyli po wartościach
   *  ZASTOSOWANYCH — więc klikanie sportu, „Wolnych miejsc" i „Za darmo"
   *  w arkuszu nie ruszało licznika ani o jeden mecz. Zgłoszone wprost.
   *  Podgląd obiektów miał to poprawione (patrz `previewFieldsCount`), tryb
   *  gier został z błędem, bo liczył z innego miejsca. */
  // `tylkoWolne`/`tylkoZaDarmo` na sztywno `false`: pigułki, które je
  // ustawiały, zniknęły 2026-09-14 jako powtórzenie suwaków „Cena"
  // i „Wolne miejsca". Argumenty zostają w `filtrujGryMapy`, bo to wspólna
  // funkcja `lib/eventFilters.ts` — tu po prostu nie mamy ich czym ustawić.
  const filtrujGry = useCallback((sporty: string[]) => filtrujGryMapy(
    events.filter((e) => e.status !== 'cancelled' && isEventJoinable(e)),
    { sporty, tylkoWolne: false, tylkoZaDarmo: false, szukaj: search },
  ), [events, search]);

  const gamesBaseFiltered = useMemo(
    () => filtrujGry(sports),
    [filtrujGry, sports],
  );

  const gamesDateFiltered = useMemo(() => {
    if (gamesDate === 'wszystkie') return gamesBaseFiltered;
    return gamesBaseFiltered.filter((e) => matchesDateFilter(e.date, gamesDate));
  }, [gamesBaseFiltered, gamesDate]);

  const gamesWithDistance = useMemo<EventRow[]>(() => {
    if (!srodekGier) return gamesDateFiltered.map((event) => ({ event }));
    return gamesDateFiltered.map((event) => ({
      event,
      distance: event.lat != null && event.lng != null
        ? distanceKm(srodekGier.lat, srodekGier.lng, event.lat, event.lng)
        : undefined,
    }));
  }, [gamesDateFiltered, srodekGier]);

  const gamesRadiusFiltered = useMemo(() => filterByRadius(gamesWithDistance, promienGier), [gamesWithDistance, promienGier]);
  const gamesSpotsFiltered = useMemo(() => filterByMinFreeSpots(gamesRadiusFiltered, gamesMinFreeSpots), [gamesRadiusFiltered, gamesMinFreeSpots]);
  const gamesRows = useMemo(() => sortEvents(gamesSpotsFiltered, gamesSort), [gamesSpotsFiltered, gamesSort]);
  /** Ile meczów odsiał SAM filtr wolnych miejsc. Domyślna jedynka chowa
   *  komplety, nie podbijając plakietki filtrów (to stan domyślny, nie wybór
   *  człowieka) — więc bez tej liczby pusta lista nie umiałaby powiedzieć,
   *  czy coś tam w ogóle jest. Liczymy RÓŻNICĘ, a nie „czy filtr > 0":
   *  odsyłacz „Zobacz też mecze z kompletem" ma się pokazywać tylko wtedy,
   *  gdy naprawdę jest co pokazać. */
  const ukryteKomplety = gamesRadiusFiltered.length - gamesSpotsFiltered.length;

  // Sparingi (241) stand between the matches, under the same filters. Matches
  // render without waiting for them; no pins on the map yet.
  const widziSparingi = useSparingi() === true;
  const [sparingi, setSparingi] = useState<Sparing[]>([]);
  const [rodzajGier, setRodzajGier] = useState<'wszystko' | 'mecze' | 'sparingi'>('wszystko');
  useEffect(() => {
    if (!widziSparingi || !showGames) return;
    let aktualne = true;
    pobierzSparingi().then((l) => { if (aktualne) setSparingi(l); }).catch(() => undefined);
    return () => { aktualne = false; };
  }, [widziSparingi, showGames]);
  const pokazMecze = !widziSparingi || rodzajGier !== 'sparingi';
  const sparingiWidoczne = useMemo(
    () => (!widziSparingi || rodzajGier === 'mecze' ? []
      : filtrujSparingi(sparingi, { sporty: sports, kiedy: gamesDate, szukaj: search, srodek: srodekGier, promienKm: promienGier })),
    [widziSparingi, rodzajGier, sparingi, sports, gamesDate, search, srodekGier, promienGier],
  );
  const listaGier = useMemo(
    () => wplecSparingi(pokazMecze ? gamesRows : [], sparingiWidoczne, (w) => startKey(w.event)),
    [pokazMecze, gamesRows, sparingiWidoczne],
  );
  const naLiscie = (pokazMecze ? gamesRows.length : 0) + sparingiWidoczne.length;

  const jestNowe = (event: EventItem) => (
    widzianoWczesniej != null && new Date(event.createdAt).getTime() > new Date(widzianoWczesniej).getTime()
  );

  /** Okno alertu otwiera się wypełnione tym, co widać na mapie: wybranym
   *  sportem oraz punktem odniesienia (miejscowość albo pozycja gracza). */
  const domyslneAlertu = useMemo(
    () => domyslneZFiltrow({ sports, radiusKm: promienGier, pozycja: srodekGier }),
    [sports, promienGier, srodekGier],
  );

  const gamesPreviewCount = useMemo(() => {
    let list = filtrujGry(draftSports);
    if (draftGamesDate !== 'wszystkie') list = list.filter((e) => matchesDateFilter(e.date, draftGamesDate));
    const withDist = srodekGier
      ? list.map((event) => ({
          event,
          distance: event.lat != null && event.lng != null
            ? distanceKm(srodekGier.lat, srodekGier.lng, event.lat, event.lng)
            : undefined,
        }))
      : list.map((event) => ({ event }));
    let rows = filterByRadius(withDist, draftMiejscowosc ? draftPromienKm : draftGamesRadius);
    rows = filterByMinFreeSpots(rows, draftGamesMinFreeSpots);
    return rows.length;
  }, [filtrujGry, draftSports,
      draftGamesDate, draftGamesRadius, draftGamesMinFreeSpots,
      srodekGier, draftMiejscowosc, draftPromienKm]);

  const selectedEventRow = selectedEventId ? gamesRows.find((r) => r.event.id === selectedEventId) ?? null : null;

  // Zaznaczone wydarzenie znika, gdy filtr wyrzuci je z wyników (jak przy
  // boiskach — patrz efekt niżej dla `selectedId`).
  useEffect(() => {
    if (selectedEventId && !gamesRows.some((r) => r.event.id === selectedEventId)) setSelectedEventId(null);
  }, [gamesRows, selectedEventId]);

  // Swipe w panelu meczu przełącza na kolejny/poprzedni w tej samej
  // kolejności co pinezki (gamesRows) — ten sam wzorzec co GamesMapCanvas.
  const gamesCardSwipe = useSwipe(
    () => selectedEventRow && setSelectedEventId(swipeEventId(gamesRows, selectedEventRow.event.id, 1)),
    () => selectedEventRow && setSelectedEventId(swipeEventId(gamesRows, selectedEventRow.event.id, -1)),
  );

  // Reset the render window whenever the result set changes (new search/filter).
  useEffect(() => { setVisibleCount(PAGE); }, [sports, surfaces, onlyGamesToday, search]);

  // The map plots every field, but the list/carousel render only a window. A pin
  // outside that window would select a venue whose card doesn't exist — the click
  // looked like it did nothing. Grow the window to include the selection.
  useEffect(() => {
    if (!selectedId) return;
    const idx = fields.findIndex((f) => f.id === selectedId);
    if (idx >= visibleCount) setVisibleCount(Math.ceil((idx + 1) / PAGE) * PAGE);
  }, [selectedId, fields, visibleCount]);

  const visibleFields = fields.slice(0, visibleCount);
  const hasMore = fields.length > visibleFields.length;
  // Szczegóły kart, które są na ekranie: zdjęcie, nawierzchnia, strona.
  // Pinezki przychodzą okrojone (siedem kolumn zamiast dziewiętnastu), więc
  // resztę dociągamy dla garstki widocznych obiektów, nie dla całego kraju.
  const [szczegoly, setSzczegoly] = useState<Record<string, Field>>({});
  const idsWidoczne = useMemo(() => {
    const lista = fields.slice(0, visibleCount).map((f) => f.id);
    if (selectedId && !lista.includes(selectedId)) lista.push(selectedId);
    return lista;
  }, [fields, visibleCount, selectedId]);

  // Identyfikatory, o które pytanie już leci. Bez tego każda nowa tożsamość
  // `fields` (a mapa zmienia ją kilka razy przy starcie) anulowała odpowiedź
  // i wysyłała TO SAMO zapytanie jeszcze raz: audyt 2026-12-05 złapał po trzy
  // identyczne `fields?id=in.(…)` na `/boiska`. Szczegóły obiektu nie zależą
  // od kadru, więc odpowiedź spóźniona po zmianie listy też jest poprawna
  // i nie trzeba jej odrzucać.
  const wTrakcie = useRef<Set<string>>(new Set());
  useEffect(() => {
    const brakujace = idsWidoczne.filter((id) => !szczegoly[id] && !wTrakcie.current.has(id));
    if (brakujace.length === 0) return;
    for (const id of brakujace) wTrakcie.current.add(id);
    getFieldsByIds(brakujace)
      .then((pelne) => {
        setSzczegoly((prev) => {
          const next = { ...prev };
          for (const f of pelne) next[f.id] = f;
          return next;
        });
      })
      .catch(() => {})
      .finally(() => { for (const id of brakujace) wTrakcie.current.delete(id); });
    // `szczegoly` celowo poza zależnościami: efekt sam je uzupełnia i
    // dopisanie ich tutaj zapętliłoby go na każdej odpowiedzi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsWidoczne]);

  /** Pinezka wzbogacona o szczegóły, jeśli już przyszły. */
  const zKarta = useCallback(
    (f: Field): Field => (szczegoly[f.id] ? { ...f, ...szczegoly[f.id] } : f),
    [szczegoly],
  );

  // Przy oddaleniu mapa pokazuje skupiska, nie obiekty — pusta lista nie
  // znaczy wtedy „nic nie znaleziono", tylko „przybliż".
  // Aktywne szukanie zawsze pokazuje konkretne pinezki, niezależnie od
  // przybliżenia — kółka ze skupiskami nie odpowiadają na pytanie „gdzie jest
  // to, czego szukam".
  // „Gry dziś" wyłącza skupiska tak samo jak szukanie i z tego samego powodu:
  // ma własne źródło pinezek (patrz `graDzisWszedzie`), a kółko z liczbą
  // wszystkich boisk w komórce odpowiadałoby wtedy na inne pytanie niż to,
  // które użytkownik właśnie zadał.
  const trybSkupisk = search.trim().length < 2 && zoom < ZOOM_SKUPISK && !graDzisWszedzie;

  // Ile obiektów widać w tym kadrze. Przy oddaleniu to jedyna liczba, jaką
  // użytkownik może dostać — sumowanie kilkunastu kółek wzrokiem nie jest
  // odpowiedzią na pytanie „ile ich w ogóle jest".
  const wKadrze = useMemo(
    () => (trybSkupisk ? skupiska.reduce((suma, s) => suma + s.ile, 0) : fields.length),
    [trybSkupisk, skupiska, fields.length],
  );

  /**
   * DLACZEGO NIC NIE WIDAĆ — jedna odpowiedź dla listy i dla nakładki nad mapą.
   *
   * Do 2026-08-30 istniała dziura, przez którą przy przybliżeniu (z ≳ 17) apka
   * milkła całkowicie: znikały pinezki (kadr faktycznie pusty), znikał pasek
   * z licznikiem (jego warunek brzmiał `fields.length > 0 || trybSkupisk`,
   * a tu oba są fałszem) i NIE pokazywał się żaden komunikat — bo jedyny, jaki
   * był („Brak boisk dla tych filtrów"), wymagał `allFields.length > 0`, czyli
   * sytuacji, w której serwer coś zwrócił, a wycięły to filtry. Kadr pusty po
   * stronie serwera nie miał ani jednej gałęzi. Zgłoszone wprost: „mapa
   * pustoszeje przy z≥17".
   *
   * Trzy powody pustki to trzy różne rady dla użytkownika, więc muszą być
   * rozróżnione, a nie zwinięte w jeden tekst:
   *   `filtry`   — serwer coś dał, filtry to wycięły → poluzuj filtry,
   *   `szukanie` — szukanie po tekście nic nie znalazło → zmień frazę,
   *   `kadr`     — w tym wycinku mapy naprawdę nic nie ma → oddal albo przesuń.
   */
  const powodPustki = useMemo<null | 'filtry' | 'szukanie' | 'kadr'>(() => {
    if (fields.length > 0 || trybSkupisk) return null;
    const surowe = searchResults ?? allFields;
    if (surowe.length > 0) return 'filtry';
    if (searchResults) return 'szukanie';
    // Zapytanie o kadr jeszcze leci — „nie wiem" to nie to samo co „pusto".
    if (ladujeKadr) return null;
    // Odkąd sport i nawierzchnia zawężają zapytanie PO STRONIE BAZY, pusta
    // odpowiedź nie znaczy już „w tym wycinku mapy nic nie ma": znaczy „nic
    // TAKIEGO". Bez tej gałęzi filtr odsiewający wszystko dostawał radę
    // „oddal mapę", po której wynik nadal był pusty.
    if (sports.length > 0 || surfaces.length > 0 || onlyGamesToday) return 'filtry';
    return 'kadr';
  }, [fields.length, trybSkupisk, searchResults, allFields, ladujeKadr,
      sports.length, surfaces.length, onlyGamesToday]);

  /**
   * ZAKRES LICZNIKA NAD LISTĄ — dopisek, bez którego trzy liczby na jednym
   * ekranie wyglądają jak trzy odpowiedzi na to samo pytanie.
   *
   * Na `/mapa` widać naraz do trzech liczb boisk i wszystkie trzy są
   * poprawne, tylko liczą CO INNEGO: licznik nad listą (to, co na liście pod
   * spodem), nakładka nad mapą („N w tym widoku" — suma skupisk z kadru)
   * i liczba na samym kółku skupiska (jedna komórka siatki). Do 2026-08-30
   * pierwsza z nich mówiła gołe „884 boiska", więc obok „36 939 boisk w tym
   * widoku" i kółka z „89" czytało się to jak trzy sprzeczne liczniki.
   * Zgłoszone wprost. Sama liczba się nie zmienia — zmienia się to, czy widać,
   * na jakie pytanie odpowiada.
   */
  const zakresListy = useMemo(() => {
    if (searchResults) return `dla „${search.trim()}"`;
    if (miejscowosc) return `w promieniu ${promienKm} km od: ${miejscowosc.nazwa}`;
    // Obiekty z grą dziś zbierają się z całego kraju, nie z kadru — dopisek
    // musi to powiedzieć, inaczej licznik wygląda na zawartość widoku.
    if (graDzisWszedzie) return 'z meczem dziś w całej Polsce';
    // Ta sama gałąź co w `fields` — przy oddalonej mapie lista pokazuje
    // okolicę dobraną na starcie, nie zawartość kadru.
    if (trybSkupiskTeraz && allFields.length === 0) return `w Twojej okolicy (${PROMIEN_LISTY_KM} km)`;
    return 'w tym kadrze mapy';
  }, [searchResults, search, miejscowosc, promienKm, graDzisWszedzie, trybSkupiskTeraz, allFields.length]);

  /** Powrót do trybu skupisk — jedyny ruch, który z pustego kadru ZAWSZE
   *  prowadzi do czegoś widocznego. Ten sam cel co przycisk „Przybliż"
   *  w `PustaListaObiektow`, tylko w drugą stronę. */
  const oddalDoSkupisk = useCallback(() => {
    mapInstance?.setZoom(ZOOM_SKUPISK - 1);
  }, [mapInstance]);

  const selectedField = selectedId ? fields.find((f) => f.id === selectedId) ?? null : null;

  // Clean up stale card refs
  useEffect(() => {
    const ids = new Set(fields.map((f) => f.id));
    for (const id of Object.keys(sidebarCardRefs.current)) { if (!ids.has(id)) delete sidebarCardRefs.current[id]; }
  }, [fields]);

  // Zaznaczenie znika, gdy filtr wyrzuci wybrany obiekt z wyników. Nic nie
  // zaznacza się samo: na mapie ogólnopolskiej „pierwszy z listy" to obiekt
  // przypadkowy, oddalony o pół kraju od tego, na co użytkownik patrzy.
  useEffect(() => {
    const id = selectedIdRef.current;
    if (id && !fields.some((f) => f.id === id)) setSelected({ id: null, source: 'init' });
  }, [fields]);

  // Obiekt wskazany w adresie — zaznaczany raz, gdy tylko pojawi się w danych.
  // Źródło 'map' jest tu celowe: to jedyny przypadek, w którym mapa MA przejechać
  // do obiektu bez kliknięcia, bo użytkownik sam o to poprosił linkiem.
  const linkObsluzony = useRef(false);
  useEffect(() => {
    if (linkObsluzony.current || !boiskoZLinku) return;
    if (!fields.some((f) => f.id === boiskoZLinku)) return;
    linkObsluzony.current = true;
    setSelected({ id: boiskoZLinku, source: 'map' });
  }, [boiskoZLinku, fields]);

  // Scroll desktop sidebar to selected (same reasoning for `visibleCount`).
  useEffect(() => {
    if (!selectedId) return;
    const el = sidebarCardRefs.current[selectedId];
    const c  = sidebarRef.current;
    if (!el || !c) return;
    const targetTop = el.offsetTop - (c.clientHeight - el.offsetHeight) / 2;
    c.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, [selectedId, visibleCount]);

  // Liczba aktywnych filtrów — steruje plakietką na ikonie „Filtry" w
  // `SearchToolbar` (ten sam wzorzec co dawne /wydarzenia). Sport dołączył
  // tu razem z przenosinami do arkusza (patrz komentarz przy `draftSports`).
  const liczbaFiltrow = showGames
    // Bez `gamesOnlyFreeSpots`/`gamesOnlyNoCost` (pigułki zdjęte 2026-09-14)
    // i bez `gamesRadius` — promień nie jest już osobnym filtrem, tylko
    // częścią wyboru miejsca, więc liczenie go drugi raz podbijałoby plakietkę
    // o jeden za samo wskazanie, gdzie szukać.
    // `gamesMinFreeSpots` liczy się od ODCHYLENIA OD DOMYŚLNEJ JEDYNKI, nie
    // od zera. Domyślne „co najmniej 1 wolne miejsce" jest stanowiskiem
    // aplikacji („pokazujemy mecze, do których da się wejść"), tak samo jak
    // to, że lista w ogóle nie pokazuje meczów z przeszłości — a stanowiska
    // nie liczymy jako filtru nałożonego przez człowieka. Plakietka ma mówić
    // „coś USTAWIŁEŚ", nie „aplikacja ma domyślne ustawienia".
    ? [sports.length > 0, gamesDate !== 'wszystkie',
        gamesMinFreeSpots !== MIN_SPOTS_DOMYSLNIE,
        miejscowosc !== null].filter(Boolean).length
    : [sports.length > 0, surfaces.length > 0, onlyGamesToday,
       miejscowosc !== null].filter(Boolean).length;
  /**
   * PODGLĄD W TRYBIE SKUPISK, BEZ WYBRANEJ MIEJSCOWOŚCI — suma skupisk KADRU
   * MAPY z filtrami szkicu, ta sama liczba co nakładka „N boisk w tym
   * widoku" (`wKadrze`). Osobne zapytanie, bo skupiska liczy baza (RPC),
   * a szkic filtrów jeszcze nie jest zastosowany.
   *
   * DOTĄD BYŁO INACZEJ, ŚWIADOMIE: podgląd liczył z 15-kilometrowej listy
   * startowej (`listaWokolMiejscowosci`/`listaStartowa`), bo to ta lista
   * realnie wypełnia się pod mapą w tym trybie — komentarz niżej przy
   * `zakresPodgladu` wprost ostrzegał przed liczeniem z `wKadrze`. Zgłoszone
   * wprost jako wciąż zbyt małe liczby (884/380/71 przy katalogu 36 tys.):
   * przy widoku całego kraju każda z tych liczb naprawdę BYŁA tylko okolicą
   * Poznania, nie tym, co widać na mapie pod arkuszem. Rozjazd z listą pod
   * spodem (ta zostaje przy 15 km, bo dociągnięcie kart dla całego kraju
   * zniweczyłoby sens skupisk) jest świadomy i nazwany w `zakresPodgladu` —
   * to ten sam wzorzec co „trzy liczniki, trzy różne pytania" opisany przy
   * `zakresListy`.
   *
   * „Gry dziś" NIE ma tu efektu — skupiska nie wiedzą nic o meczach — więc
   * w tej gałęzi pomijamy zapytanie i podgląd wraca do starego, lokalnego
   * liczenia (patrz `previewFieldsCount` niżej).
   */
  const [previewSkupiskCount, setPreviewSkupiskCount] = useState<number | null>(null);
  useEffect(() => {
    if (!sheetOpen || !trybSkupisk || draftMiejscowosc || draftOnlyGamesToday || !kadr) {
      setPreviewSkupiskCount(null);
      return;
    }
    let anulowane = false;
    getExplorerClusters(kadr, krokSiatki(zoom), { sporty: draftSports, nawierzchnie: draftSurfaces })
      .then((s) => { if (!anulowane) setPreviewSkupiskCount(s.reduce((suma, c) => suma + c.ile, 0)); })
      .catch(() => { if (!anulowane) setPreviewSkupiskCount(null); });
    return () => { anulowane = true; };
  }, [sheetOpen, trybSkupisk, draftMiejscowosc, draftOnlyGamesToday, kadr, zoom, draftSports, draftSurfaces]);

  // Podgląd „Pokaż N boisk" w arkuszu filtrów.
  //
  // Cztery źródła, w kolejności pierwszeństwa:
  //   1. `draftMiejscowosc` ustawiona w arkuszu → świeże zapytanie o TĘ
  //      okolicę (`listaDlaPodgladu` wyżej) — nie o okolicę, która jeszcze
  //      obowiązuje.
  //   2. Bez miejscowości, w trybie skupisk, bez „Gry dziś" → suma skupisk
  //      kadru mapy (`previewSkupiskCount` wyżej) — to, co realnie widać na
  //      mapie pod arkuszem, nie 15-kilometrowa okolica.
  //   3. Bez miejscowości, w trybie skupisk, Z „Gry dziś" (skupiska go nie
  //      liczą) → to samo źródło co `fields`: 15-kilometrowa okolica.
  //   4. Bez żadnego z powyższych → klasyczne przybliżenie/szukanie.
  //
  // `draftSports`, nie `sports`: sport jest teraz częścią tego samego arkusza
  // co Nawierzchnia, więc podgląd „Pokaż N" ma liczyć to, co user WŁAŚNIE
  // wybiera w arkuszu, nie to, co było zastosowane przed jego otwarciem.
  const previewFieldsCount = useMemo(() => {
    if (draftMiejscowosc) {
      let list = listaDlaPodgladu ?? [];
      if (draftSports.length > 0) list = list.filter((f) => pasujeSport(f.sport, draftSports));
      if (draftSurfaces.length > 0) list = list.filter((f) => draftSurfaces.includes(f.surface ?? ''));
      if (draftOnlyGamesToday) list = list.filter((f) => fieldStats[f.id]?.today);
      return list.length;
    }
    if (trybSkupisk && !draftOnlyGamesToday && previewSkupiskCount != null) return previewSkupiskCount;

    let list = trybSkupisk ? (listaWokolMiejscowosci ?? listaStartowa ?? []) : (searchResults ?? allFields);
    if (draftSports.length > 0) list = list.filter((f) => pasujeSport(f.sport, draftSports));
    if (draftSurfaces.length > 0) list = list.filter((f) => draftSurfaces.includes(f.surface ?? ''));
    // „Gry dziś" liczyło się dotąd dopiero PO zatwierdzeniu: przełącznik
    // w arkuszu nie ruszał liczby na przycisku ani o jeden, choć po kliknięciu
    // „Pokaż" lista potrafiła zejść z kilkuset do trzech.
    if (draftOnlyGamesToday) list = list.filter((f) => fieldStats[f.id]?.today);
    return list.length;
  }, [draftMiejscowosc, listaDlaPodgladu, trybSkupisk, previewSkupiskCount, listaWokolMiejscowosci,
      listaStartowa, allFields, searchResults, draftSports, draftSurfaces, draftOnlyGamesToday, fieldStats]);

  /**
   * CZEGO DOTYCZY LICZBA NA PRZYCISKU — jedno zdanie pod „Pokaż N boisk".
   *
   * Zgłoszone wprost 18.09: „jak nie ma filtrów, pokazuje 884 boiska, podczas
   * gdy jest ponad 32 tys." — i drugi raz, TEGO SAMEGO dnia, po pierwszej
   * poprawce (dopisek bez zmiany liczby): liczby wciąż wyglądały za małe
   * (884/380/71 dla „Wszystkie sporty"/„Piłka nożna"/„Siatkówka plażowa").
   * Pierwsza poprawka nazwała liczbę, nie zmieniła jej źródła — a źródłem
   * była okolica 15 km, gdy użytkownik patrzył na całą Polskę. Stąd
   * `previewSkupiskCount` wyżej: przy oddalonej mapie i bez wybranej
   * miejscowości podgląd liczy DOKŁADNIE to, co widać na mapie pod arkuszem.
   */
  const zakresPodgladu = useMemo(() => {
    if (draftMiejscowosc) return `w promieniu ${draftPromienKm} km od: ${draftMiejscowosc.nazwa}`;
    if (searchResults) return `dla „${search.trim()}"`;
    if (trybSkupisk) {
      // „Gry dziś" wyłącza zapytanie o skupiska (patrz `previewSkupiskCount`
      // wyżej) — podgląd wraca wtedy do lokalnej okolicy i musi to powiedzieć,
      // inaczej dopisek obiecywałby „widok mapy" liczbie, która go nie liczy.
      if (draftOnlyGamesToday) return `w Twojej okolicy (${PROMIEN_LISTY_KM} km), nie w całym katalogu`;
      return previewSkupiskCount != null ? 'w tym widoku mapy' : `w Twojej okolicy (${PROMIEN_LISTY_KM} km), nie w całym katalogu`;
    }
    if (graDzisWszedzie) return 'z meczem dziś w całej Polsce';
    return 'w tym kadrze mapy';
  }, [draftMiejscowosc, draftPromienKm, searchResults, search, trybSkupisk, draftOnlyGamesToday,
      previewSkupiskCount, graDzisWszedzie]);

  /**
   * PODPISANY PRZYCISK ALERTU NAD LISTĄ, zamiast dzwonka w pasku — 2026-09-14,
   * zgłoszone wprost („dzwonek nie ma tak być, tylko niech będzie nakładający
   * się na gołe listy przycisk z napisem").
   *
   * Sama ikona dzwonka nie mówiła, co się stanie po dotknięciu — a stała
   * w rzędzie z DRUGIM dzwonkiem (powiadomienia), który znaczy zupełnie co
   * innego. Napis rozwiązuje oba problemy naraz i przy okazji zdejmuje
   * z paska 52 px, przez które łamał się on na telefonie na dwa wiersze.
   *
   * Treść napisu idzie za filtrami, bo alert naprawdę je przejmuje
   * (`domyslneZFiltrow`): przy ustawionych filtrach „o TAKICH meczach" jest
   * prawdą, przy pustych — „o nowych meczach".
   *
   * `pointer-events-none` na kontenerze, `auto` na samym przycisku: nakładka
   * ciągnie się przez całą szerokość listy i bez tego zjadałaby przewijanie
   * kciukiem tuż nad paskiem nawigacji.
   */
  // Few games, no filters, no search: the "Bojo dopiero startuje" tile shows,
  // carrying the alert itself (Lovable 21.12, 1.3).
  const prawiePusto = sparingiWidoczne.length === 0 && pokazMecze && gamesRows.length > 0 && gamesRows.length <= 3 && liczbaFiltrow === 0 && !search.trim();
  const przyciskAlertu = SHOW_GAME_ALERTS && showGames ? (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-3"
      // Ta sama miara co inne nakładki na tej trasie: `--bottom-nav-h` zeruje
      // się tam, gdzie paska nawigacji nie ma (desktop, wylogowany), więc
      // w sidebarze przycisk siada po prostu przy dolnej krawędzi.
      style={{ paddingBottom: 'calc(var(--bottom-nav-h) + 0.75rem)' }}
    >
      <button
        type="button"
        onClick={otworzAlert}
        className={clsx(
          'pointer-events-auto flex max-w-full items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold shadow-xl transition-transform active:scale-[0.98]',
          maAlert
            ? 'border border-primary-200 bg-white text-primary-800'
            : 'bg-accent-500 text-[#1a1205]',
        )}
      >
        {maAlert
          ? <BellRing className="h-4 w-4 shrink-0" aria-hidden />
          : <Bell className="h-4 w-4 shrink-0" aria-hidden />}
        {/* NAPIS NIE ZMIENIA SIĘ NA „masz już alert", choć ikona tak.
            Odkąd alertów może być wiele, „mam alert" nie znaczy już „mam alert
            NA TAKIE mecze" — a przycisk zawsze robi to samo: zakłada alert
            z tego, co widać na ekranie. Wypełniona ikona mówi, że jakieś
            alerty są; o bliźniaka pyta dopiero okno przy zapisie, bo dopiero
            ono zna komplet wypełnionych pól. */}
        <span className="truncate">
          {liczbaFiltrow > 0 ? 'Powiadom o takich meczach' : 'Powiadom o nowych meczach'}
        </span>
      </button>
    </div>
  ) : null;

  const filtersModal = showGames ? (
    <FilterSheet
      open={sheetOpen}
      onClose={() => setSheetOpen(false)}
      title="Filtry"
      onApply={applyGamesDraft}
      onClear={clearGamesDraft}
      applyLabel={gamesGeoBusy ? 'Szukam Cię…' : `Pokaż ${gamesPreviewCount} ${plural(gamesPreviewCount, 'mecz', 'mecze', 'meczów')}`}
    >
      <div className="space-y-6">
        <section>
          {/* BEZ NAGŁÓWKA „GDZIE SZUKAM" I BEZ AKAPITU POD NIM — 2026-09-14,
              zgłoszone wprost. Akapit tłumaczył słowami dokładnie to, co robi
              kontrolka pod nim: pole mówi „Miejscowość albo kod pocztowy"
              swoim placeholderem, a pinezka niesie `title`/`aria-label`.
              Sam nagłówek też nie niósł nic ponad to, co widać — a razem
              zajmowały dwa rzędy nad pierwszą rzeczą do dotknięcia,
              na samej górze arkusza. */}
          <WyborMiejscowosci
            wybrana={draftMiejscowosc}
            promienKm={draftPromienKm}
            naZmiane={(m, km) => { setDraftMiejscowosc(m); setDraftPromienKm(km); }}
          />
        </section>

        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Sport</h3>
          {/* Ikony zamiast listy z podpisami — ten sam `SportChip` co w arkuszu
              filtrów na `/wydarzenia`. Cztery sporty w pionie zjadały pół
              ekranu telefonu, przez co suwaki pod spodem były poza kadrem.
              Podpis wraca przy wybranym, więc widać, co się wybrało.

              Tylko tryb gier: `GAMES_SPORT_OPTIONS` to `FOCUS_SPORTS`, gdzie
              każda ikona jest inna. Lista obiektów (`SPORT_OPTIONS`,
              `MAP_FILTER_SPORTS`) ma „wielofunkcyjne" z tym samym 🏟️ co
              „Wszystkie sporty" — same ikony byłyby tam nie do rozróżnienia,
              więc zostaje listą. */}
          <div className="flex flex-wrap gap-2">
            {GAMES_SPORT_OPTIONS.map((o) => (
              <SportChip
                key={o.value}
                emoji={o.emoji}
                label={o.label}
                selected={draftSports.includes(o.value)}
                onClick={() => setDraftSports(toggleInArray(draftSports, o.value))}
              />
            ))}
          </div>
          {/* Podpis pod rzędem — jedyne miejsce, w którym widać NAZWĘ
              wybranego sportu. Przy pustym wyborze mówi „Wszystkie sporty",
              czyli nazywa stan domyślny, który wcześniej trzeba było
              ustawiać piątą ikoną. */}
          <p className="mt-2 text-sm font-medium text-ink">
            {multiLabel(draftSports, 'Wszystkie sporty', GAMES_SPORT_OPTIONS)}
          </p>
        </section>

        {/* PIGUŁKI „Wolne miejsca" i „Za darmo" ZNIKNĘŁY — 2026-09-14,
            zgłoszone wprost. Pytały o to samo, co suwaki niżej, tylko zgrubniej:
            „Wolne miejsca" to suwak „Wolne miejsca" ustawiony na 1, a „Za darmo"
            to suwak „Cena" ustawiony na 0. Dwie kontrolki na jedno pytanie
            zawsze kończą się tym, że któraś przestaje odpowiadać za wynik —
            a tu w dodatku stały nad tymi, które dublowały. */}

        <WyborKiedy wartosc={draftGamesDate} naZmiane={setDraftGamesDate} />
        {/* SUWAKA ODLEGŁOŚCI TU NIE MA — 2026-09-14, zgłoszone wprost.
            Promień mieszka wyłącznie POD WYBRANYM MIEJSCEM (`WyborMiejscowosci`),
            bo tylko tam ma od czego liczyć. Osobny suwak „od Ciebie" pytał
            o kilometry, zanim ktokolwiek powiedział, skąd je mierzyć —
            a przy wybranej miejscowości i tak przestawał cokolwiek robić
            (`filterByRadius` niżej bierze wtedy `draftPromienKm`).

            Pinezka w polu miejsca ustawia „Moją lokalizację" jednym
            dotknięciem, więc droga „licz od mojej pozycji" nie zginęła —
            zaczyna się tylko od powiedzenia, gdzie to jest. */}
        {/* SUWAKA „Cena" TU NIE MA — 2026-09-14, zgłoszone wprost. Powód przy
            `gamesMinFreeSpots` wyżej. */}
        <Stepper
          label="Wolne miejsca"
          min={MIN_SPOTS_MIN} max={MIN_SPOTS_MAX}
          value={draftGamesMinFreeSpots}
          onChange={setDraftGamesMinFreeSpots}
          formatValue={(n) => (n === 0 ? 'Dowolna liczba' : `co najmniej ${n}`)}
          hint="Zejdź do zera, żeby zobaczyć też mecze z kompletem."
        />

        {/* JEDEN CICHY WIERSZ, nie trzy warianty — 2026-09-15. Arkusz miał
            osobny wygląd dla „mam alert", dla „0 wyników" i dla reszty, czyli
            trzy kopie jednej rzeczy w miejscu, gdzie i tak stoi pigułka nad
            listą i pusty stan. Ten wiersz jest skrótem dla kogoś, kto właśnie
            ustawił filtry; miejscem, w którym alertami się ZARZĄDZA, jest
            profil (`components/profil/MojeAlerty.tsx`). */}
        {SHOW_GAME_ALERTS && (
          <button
            type="button"
            onClick={otworzAlert}
            className="flex w-full items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm font-medium text-slate-600 transition-colors hover:border-primary-300 hover:text-primary-700 dark:border-slate-700 dark:text-slate-300"
          >
            <Bell className="h-4 w-4 shrink-0" aria-hidden />
            Powiadom mnie o takich meczach
          </button>
        )}
      </div>
    </FilterSheet>
  ) : (
    <FilterSheet
      open={sheetOpen}
      onClose={() => setSheetOpen(false)}
      title="Filtry"
      // JEDNO wywołanie, nie cztery pod rząd — i to nie jest kosmetyka.
      // Każdy z setterów robi `updateParams`, a ten buduje nowy adres
      // z `searchParams`, które NIE odświeża się synchronicznie. Cztery
      // wywołania z rzędu czytały więc ten sam, sprzed kliknięcia stan
      // i nadpisywały się nawzajem: wygrywało ostatnie (`today`), a Sport,
      // Typ i Nawierzchnia znikały z adresu w tej samej chwili, w której
      // użytkownik je zatwierdzał. Z zewnątrz: „filtry się resetują".
      onApply={() => updateParams({
        surface: draftSurfaces,
        sport: draftSports,
        today: draftOnlyGamesToday,
        miejscowosc: draftMiejscowosc,
        promienKm: draftPromienKm,
      })}
      onClear={() => {
        setDraftSurfaces([]); setDraftSports([]); setDraftOnlyGamesToday(false);
        setDraftMiejscowosc(null); setDraftPromienKm(PROMIEN_DOMYSLNY_KM);
      }}
      applyLabel={`Pokaż ${previewFieldsCount} ${boiskoSlowo(previewFieldsCount)}`}
      applyHint={zakresPodgladu}
    >
      <div className="space-y-6">
        <section>
          {/* BEZ NAGŁÓWKA „GDZIE SZUKAM" I BEZ AKAPITU POD NIM — 2026-09-14,
              zgłoszone wprost. Akapit tłumaczył słowami dokładnie to, co robi
              kontrolka pod nim: pole mówi „Miejscowość albo kod pocztowy"
              swoim placeholderem, a pinezka niesie `title`/`aria-label`.
              Sam nagłówek też nie niósł nic ponad to, co widać — a razem
              zajmowały dwa rzędy nad pierwszą rzeczą do dotknięcia,
              na samej górze arkusza. */}
          <WyborMiejscowosci
            wybrana={draftMiejscowosc}
            promienKm={draftPromienKm}
            naZmiane={(m, km) => { setDraftMiejscowosc(m); setDraftPromienKm(km); }}
          />
        </section>

        <section>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Sport</h3>
          <button
            type="button"
            onClick={() => setDraftSports([])}
            aria-pressed={draftSports.length === 0}
            className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2.5 text-sm text-ink hover:bg-slate-50"
          >
            <span className="text-base">🏟️</span>
            <span className="flex-1 text-left">Wszystkie sporty</span>
            {draftSports.length === 0 && <Check className="h-4 w-4 shrink-0 text-primary-700" />}
          </button>
          {SPORT_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setDraftSports(toggleInArray(draftSports, o.value))}
              aria-pressed={draftSports.includes(o.value)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2.5 text-sm text-ink hover:bg-slate-50"
            >
              <span className="text-base">{o.emoji}</span>
              <span className="flex-1 text-left">{o.label}</span>
              {draftSports.includes(o.value) && <Check className="h-4 w-4 shrink-0 text-primary-700" />}
            </button>
          ))}
        </section>

        <section>
          <TogglePill label="Mecze dziś" icon={<CalendarCheck className="h-3.5 w-3.5 shrink-0" />}
            active={draftOnlyGamesToday} onClick={() => setDraftOnlyGamesToday((v) => !v)} />
        </section>

        {/* SEKCJI „TYP OBIEKTU" TU JUŻ NIE MA — 2026-09-18, zgłoszone wprost
            („niektóre się dublują, np. siatkówka jako sport i rodzaj
            obiektu"). Pełne uzasadnienie przy `VENUE_TYPE_LABELS` na górze
            pliku: cztery z dwunastu pozycji powtarzały nazwy z sekcji Sport
            stojącej wyżej w TYM SAMYM arkuszu, licząc przy tym zupełnie co
            innego (siatkówka: 2566 boisk jako sport, 4 jako typ), a cała
            kolumna ma dane w 1,5% katalogu. */}

        <section>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Nawierzchnia</h3>
          {SURFACE_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setDraftSurfaces(toggleInArray(draftSurfaces, o.value))}
              aria-pressed={draftSurfaces.includes(o.value)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2.5 text-sm text-ink hover:bg-slate-50"
            >
              <span className="flex-1 text-left">{o.label}</span>
              {draftSurfaces.includes(o.value) && <Check className="h-4 w-4 shrink-0 text-primary-700" />}
            </button>
          ))}
        </section>
      </div>
    </FilterSheet>
  );

  /* Geometria pola (zaokrąglenie, wcięcia, pozycja lupki) CELOWO taka sama
     jak w `EventsListView` — komponent, który do 2026-08-23 stał pod „Szukaj"
     na dolnej nawigacji, zanim scaliła się z tą trasą (patrz komentarz przy
     `MapaPage`/`BottomNav`). Różni się tylko tło: tutaj białe z cieniem, bo
     pole leży NA mapie i musi się od niej odciąć.

     Tekst podpowiedzi jest krótki, bo długi się ucinał w połowie słowa
     („Szukaj boiska po nazwie lub a…") — czyli mówił mniej niż krótszy, który
     się mieści. */
  const searchBox = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-label={showGames ? 'Szukaj meczu' : 'Szukaj boiska'}
        placeholder="Nazwa, miasto, adres…"
        className="h-11 w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-9 text-sm text-slate-800 shadow-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-600"
      />
      {search && (
        <button
          onClick={() => setSearch('')}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          aria-label="Wyczyść"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  const street = MAPBOX_TOKEN ? (
    <TileLayer
      attribution='&copy; Mapbox &copy; OpenStreetMap'
      url={`https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/512/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`}
      tileSize={512} zoomOffset={-1}
    />
  ) : (
    <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
  );

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden">

      {/* ── Sidebar / lista ──────────────────────────────────────────
          Na desktopie widoczna zawsze (mapa dokłada się obok niej, wzorem
          Booking/Airbnb). Na mobile widoczna WYŁĄCZNIE w widoku „Lista" —
          w widoku „Mapa" mobile dostaje mapę na cały ekran plus jedną kartę
          wybranego obiektu (patrz niżej), bo przewijana lista NIE mieści się
          obok mapy na 360 px. */}
      <aside className={clsx(
        'flex-col overflow-hidden bg-canvas',
        widok === 'lista'
          ? 'flex w-full'
          : 'hidden md:flex md:w-[380px] md:shrink-0 md:border-r md:border-slate-100',
        // lg+: always next to the map, whatever `widok` says, unless collapsed.
        'lg:w-[380px] lg:shrink-0 lg:border-r lg:border-slate-100',
        listaZwinieta ? 'lg:hidden' : 'lg:flex',
      )}>
        {/* Search + Filters. Wiersz tożsamości (dzwonek+awatar) dokłada się
            WYŁĄCZNIE na mobile: na desktopie ten sam zestaw pokazuje już
            Header, a tu byłby zdublowany. Na mobile ten pasek jest teraz
            jedynym miejscem, gdzie widok „Lista" pokazuje tożsamość — mapa ma
            swoją WŁASNĄ kopię niżej (nakładka nad canvasem), bo canvas nie
            może być rodzicem elementów DOM w tym samym miejscu co lista. */}
        {/* Top row = the same 64 px row at 12 px from the top as `TytulEkranu`
            on the other tabs (2026-12-05: the avatar sat 11 px higher here and
            jumped when switching tabs). */}
        <div className="px-4 pt-2 pb-3 md:pt-3 border-b border-slate-100 space-y-3">
          <TytulEkranu tytul="Szukaj" prawo={<MobileIdentityRow />} className="md:hidden" />
          <SearchToolbar
            showGames={showGames} onToggleShowGames={toggleShowGames}
            widok={widok} setWidok={setWidok}
            wrap
          />
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">{searchBox}</div>
            <PrzyciskFiltrow liczbaFiltrow={liczbaFiltrow} onOpenFilters={openSheet} />
          </div>
          {showGames && gamesGeoError && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">{gamesGeoError}</p>
          )}
        </div>

        {/* Licznik nad listą = `fields.length`, ZAWSZE — licznik odpowiada na
            pytanie „ile jest na liście pod spodem", nie „ile jest w kadrze
            mapy". To dwa różne pytania od 2026-08-27: lista dostała fallback
            na okolicę gracza/miejscowości (`listaStartowa`/
            `listaWokolMiejscowosci`), więc bywa NIEPUSTA nawet w trybie
            skupisk, gdzie kiedyś zawsze była pusta. Licznik dalej liczył
            wtedy z `wKadrze` (suma skupisk z kadru mapy) — inne źródło niż
            lista — więc pokazywał „0 boisk" nad w pełni załadowaną listą
            kilkuset kart. Zgłoszone wprost.

            `wKadrze` zostaje — używa go WYŁĄCZNIE nakładka nad samą mapą
            („N boisk w tym widoku"), gdzie „w tym widoku" naprawdę znaczy
            kadr Leafleta, nie listę obok. */}
        {/* Hidden at zero (owner, 2026-12-08): "0 meczów" over the empty
            state says nothing the empty state does not say louder. The line
            under it was `border-slate-50`, a bright white rule on the dark
            theme; it now matches the header's hairline. */}
        {(showGames ? (meczeWczytane && !relacjeLaduja ? naLiscie : 0) : fields.length) > 0 && (
          <div className="border-b border-white/[0.07] px-4 py-2 text-xs text-slate-400">
            {showGames
              ? [
                  pokazMecze && gamesRows.length > 0 && `${gamesRows.length} ${plural(gamesRows.length, 'mecz', 'mecze', 'meczów')}`,
                  sparingiWidoczne.length > 0 && `${sparingiWidoczne.length} ${plural(sparingiWidoczne.length, 'sparing', 'sparingi', 'sparingów')}`,
                ].filter(Boolean).join(', ')
              : `${fields.length.toLocaleString('pl-PL')} ${boiskoSlowo(fields.length)} ${zakresListy}`}
          </div>
        )}

        {/* Scrollable list */}
        {showGames ? (
          // `relative` + własny kontener przewijania: przycisk alertu jest
          // NAKŁADKĄ nad listą (`absolute bottom-0`), więc musi mieć od czego
          // mierzyć dół. Dopełnienie pod spodem zostawia mu miejsce, żeby
          // ostatnia karta dała się doczytać spod niego.
          <div className="relative min-h-0 flex-1">
            <div
              className="h-full overflow-y-auto p-3 space-y-2.5"
              style={{ paddingBottom: 'calc(var(--bottom-nav-h) + 4.5rem)' }}
            >
            {/* Cards wait for the player's own relation too ("Grasz ✓",
                the frame): drawn without it they redrew a moment later. */}
            {(!meczeWczytane || relacjeLaduja) ? <EkranLadowania className="min-h-[50vh]" /> : <>
            {widziSparingi && (
              <div className="flex gap-2 pb-1" role="group" aria-label="Co pokazać">
                <Pigulka zaznaczona={rodzajGier === 'wszystko'} onClick={() => setRodzajGier('wszystko')}>Wszystko</Pigulka>
                <Pigulka zaznaczona={rodzajGier === 'mecze'} onClick={() => setRodzajGier('mecze')}>Mecze</Pigulka>
                <Pigulka zaznaczona={rodzajGier === 'sparingi'} onClick={() => setRodzajGier('sparingi')}>Sparingi</Pigulka>
              </div>
            )}
            {rodzajGier === 'sparingi' && widziSparingi && (
              <>
                {sparingiWidoczne.length === 0 && (
                  <p className="px-2 py-6 text-center text-[15px] text-slate-300">{liczbaFiltrow > 0 || search.trim() ? 'Żaden sparing nie pasuje do filtrów.' : 'Nikt jeszcze nie szuka rywala.'}</p>
                )}
                <Link href="/sparingi/nowy" className="flex min-h-[48px] items-center justify-center rounded-[12px] bg-white/10 px-4 text-center text-[15px] font-semibold text-white transition hover:bg-white/15">Szukasz rywala? Dodaj ogłoszenie</Link>
              </>
            )}
            {listaGier.lista.map((w) => ('sparing' in w ? (
              <KartaSparingu key={w.sparing.id} s={w.sparing} href={`/sparingi/${w.sparing.id}`} />
            ) : (
              <div key={w.mecz.event.id} onClick={() => setSelectedEventId(w.mecz.event.id)} className="cursor-pointer">
                <EventBrowseCard event={w.mecz.event} distance={w.mecz.distance} relation={statusFor(w.mecz.event)} isNew={jestNowe(w.mecz.event)} />
              </div>
            )))}
            {listaGier.bezTerminu.length > 0 && (
              <>
                <p className="pt-3 text-xs font-bold uppercase tracking-[0.1em] text-slate-400">Termin do ustalenia</p>
                {listaGier.bezTerminu.map((x) => <KartaSparingu key={x.id} s={x} href={`/sparingi/${x.id}`} />)}
              </>
            )}
            {/* PRAWIE PUSTO (audyt Lovable, F3): jeden mecz za cztery tygodnie
                w innym mieście i pusty ekran pod nim. Osoba z Krakowa widziała
                mecz w Poznaniu i wychodziła, bo nic nie mówiło, że to WSZYSTKO,
                co jest, ani co może zrobić dalej. Tylko bez filtrów i bez
                szukania: wtedy mała liczba jest informacją o Bojo, nie
                o zawężeniu. Alert jest w pływającym przycisku pod listą. */}
            {prawiePusto && (
              <div data-prawie-pusto className="rounded-2xl border border-white/[0.07] bg-white/[0.04] p-4 text-center">
                <p className="font-semibold text-white">
                  {`To ${gamesRows.length === 1 ? 'jedyny mecz' : 'wszystkie mecze'} do zapisania ${promienGier == null ? 'w Bojo' : 'w tej okolicy'}.`}
                </p>
                <p className="mt-1 text-sm text-slate-300">
                  Bojo dopiero startuje, więc meczów jest na razie mało. Nie ma nic blisko Ciebie?
                  Zorganizuj własny, gracze zapiszą się z linku bez zakładania konta.
                </p>
                {/* Lovable review 21.12 (1.3): two amber buttons at once here
                    ("Zorganizuj mecz" in the tile, the floating alert pill),
                    and the alert, the one that matters to someone searching,
                    sat under the cookie bar. Now the alert is the one amber
                    action INSIDE the tile, "Zorganizuj mecz" is a plain button,
                    and the floating pill steps aside while the tile shows. */}
                {SHOW_GAME_ALERTS && (
                  <button
                    type="button"
                    onClick={otworzAlert}
                    className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-accent-500 px-5 text-[15px] font-bold text-[#1a1205]"
                    data-alert-w-kaflu
                  >
                    <Bell className="h-[18px] w-[18px] shrink-0" aria-hidden />
                    Powiadom o nowych meczach
                  </button>
                )}
                <Link
                  href="/wydarzenia/nowe"
                  className={clsx(
                    'mt-2 flex min-h-[48px] w-full items-center justify-center rounded-[12px] px-5 text-[15px] font-semibold',
                    SHOW_GAME_ALERTS ? 'bg-white/10 text-white transition hover:bg-white/15' : 'bg-accent-500 font-bold text-[#1a1205]',
                  )}
                >
                  Zorganizuj mecz
                </Link>
                {SHOW_TURNIEJE && (
                  <Link href="/turnieje" className="mt-3 inline-block text-sm font-semibold text-primary-300 underline underline-offset-4">
                    Zobacz turnieje
                  </Link>
                )}
              </div>
            )}
            {/* PUSTA LISTA GIER JEST TERAZ EKRANEM POWITALNYM, nie skrajnym
                przypadkiem: „Szukaj" wchodzi wprost tutaj, więc ktoś bez
                otwartych meczów w okolicy zobaczy to jako PIERWSZĄ rzecz
                w aplikacji. Samo „Brak meczów" byłoby wtedy ślepym końcem
                dokładnie w chwili największej ciekawości.
                Rozdzielamy dwie różne przyczyny pustki — własne filtry (do
                zdjęcia) kontra brak meczów w ogóle (nie ma czego zdejmować) —
                i w obu wypadkach dajemy wyjście dalej. */}
            {naLiscie === 0 && pokazMecze && (
              // Direction A empty scoreboard, as on the mockup: "0 / 0", one
              // headline, amber "Zorganizuj mecz" and the alert as a full-width
              // secondary button IN the screen (the floating pill is hidden
              // while the list is empty, see below).
              // Sized to fit a phone screen without scrolling (owner, 2026-12-05:
              // "po co scroll, skoro można zmieścić całość").
              <div className="mx-auto flex max-w-sm flex-col items-center gap-4 px-5 pb-4 pt-6 text-center">
{/* Review 2026-12-20: the big "0 / 0" read like a score or an empty
              squad and meant nothing; the headline and the ways out stay. */}
                <h2 className="font-display text-[24px] font-extrabold leading-tight text-white">
                  {ukryteKomplety > 0
                    ? `${ukryteKomplety === 1 ? 'Jedyny mecz w okolicy ma' : 'Wszystkie mecze w okolicy mają'} komplet.`
                    : liczbaFiltrow > 0 ? 'Nic nie pasuje do filtrów.' : 'Na razie cisza na boiskach w okolicy.'}
                </h2>
                <p className="text-[15px] leading-snug text-slate-200">
                  {ukryteKomplety > 0
                    ? 'Możesz je obejrzeć i zapisać się na listę rezerwową.'
                    : liczbaFiltrow > 0
                      ? 'Poluzuj filtry albo zorganizuj własny mecz.'
                      : SHOW_GAME_ALERTS
                        ? 'Załóż mecz jako pierwszy albo włącz powiadomienie: damy znać, gdy ktoś wystawi mecz w okolicy.'
                        : 'Załóż mecz jako pierwszy, zajmie minutę.'}
                </p>
                <Link
                  href="/wydarzenia/nowe"
                  className="flex min-h-[52px] w-full items-center justify-center rounded-[14px] bg-accent-500 px-6 text-[17px] font-bold text-[#1a1205]"
                >
                  Zorganizuj mecz
                </Link>
                {SHOW_GAME_ALERTS && (
                  <button
                    type="button"
                    onClick={otworzAlert}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-white/10 px-5 text-[15px] font-semibold text-white transition hover:bg-white/15"
                  >
                    <Bell className="h-[18px] w-[18px] shrink-0" aria-hidden />
                    {liczbaFiltrow > 0 ? 'Powiadom o takich meczach' : 'Powiadom mnie, gdy się pojawi'}
                  </button>
                )}
                {/* The default "at least 1 free spot" can hide the whole list
                    (full games) without any filter badge showing it, so the
                    empty list says so and offers one tap to undo it. */}
                {ukryteKomplety > 0 && (
                  <button
                    type="button"
                    onClick={() => { setGamesMinFreeSpots(0); setDraftGamesMinFreeSpots(0); }}
                    className="text-sm font-semibold text-primary-300 underline underline-offset-4"
                  >
                    Zobacz też mecze z kompletem
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleShowGames}
                  className="text-sm font-semibold text-primary-300 underline underline-offset-4"
                >
                  Zobacz boiska w okolicy
                </button>
              </div>
            )}
            </>}
            </div>
            {meczeWczytane && !relacjeLaduja && pokazMecze && naLiscie > 0 && !prawiePusto && przyciskAlertu}
          </div>
        ) : (
          <div ref={sidebarRef} className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {visibleFields.map((f) => (
              <div
                key={f.id}
                ref={(el) => { sidebarCardRefs.current[f.id] = el; }}
                onClick={() => onSelect(f.id, 'map')}
                className="cursor-pointer"
              >
                <VenueCard
                  field={zKarta(f)}
                  games={fieldStats[f.id]?.count ?? 0}
                  hasGameToday={fieldStats[f.id]?.today ?? false}
                  selected={f.id === selectedId}
                  backTo={() => budujPowrot(f.id)}
                />
              </div>
            ))}
            {hasMore && (
              <button
                onClick={() => setVisibleCount((c) => c + PAGE)}
                className="w-full rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Pokaż więcej ({fields.length - visibleFields.length})
              </button>
            )}
            {/* W TRYBIE SKUPISK LISTA JEST PUSTA Z ZAŁOŻENIA, nie z braku
                wyników. Warunek `(searchResults ?? allFields).length > 0`
                wykluczał dokładnie ten przypadek — `allFields` jest wtedy
                celowo puste — więc gałąź `trybSkupisk` poniżej nigdy się nie
                renderowała i zostawała goła lista pod napisem „0 boisk".

                „Przybliż" jest przyciskiem, nie zdaniem: w widoku „Lista" mapa
                jest schowana (`display: none`), więc rada „przybliż mapę" nie
                ma czego dotyczyć — nie ma czego chwycić palcem. Przycisk
                przybliża instancję Leafleta do progu, przy którym pobierają
                się pojedyncze obiekty, i lista wypełnia się bez wychodzenia
                z listy. */}
            {/* ŁADOWANIE OKOLICY WYBRANEJ MIEJSCOWOŚCI — osobna gałąź, PRZED
                pustym stanem niżej. Zgłoszone wprost z sesji QA: „po
                zastosowaniu filtrów lista jest pusta, dopóki nie przełączysz
                Mapa→Lista". Lista NIE była trwale pusta — `listaWokolMiejscowosci`
                dociąga się własnym zapytaniem i samo się aktualizuje, bez
                dotykania przełącznika widoku. Prawdziwym błędem był ekran
                w trakcie tego zapytania: `fields` w tym oknie spada na
                `listaStartowa` (STARĄ okolicę — Poznania albo gracza), która po
                przefiltrowaniu do nowo wybranego sportu/nawierzchni często
                wychodzi na zero — i wtedy renderował się pusty stan Z
                PRZYCISKAMI „Pokaż blisko mnie" / „Przybliż", zupełnie nie na
                temat tuż po wybraniu konkretnej miejscowości. Wyglądało to na
                trwałą usterkę, a było tylko chwilą bez informacji zwrotnej. */}
            {fields.length === 0 && miejscowosc && listaWokolMiejscowosci === null && (
              <div className="flex flex-col items-center gap-2 pt-8 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                <p className="text-sm">Szukam w okolicy: {miejscowosc.nazwa}…</p>
              </div>
            )}
            {fields.length === 0 && trybSkupisk && !(miejscowosc && listaWokolMiejscowosci === null) && (
              <PustaListaObiektow
                ladujeBlisko={ladujeBlisko}
                bladGeo={bladGeoListy}
                naBliskoMnie={pokazBliskoMnie}
                naPrzyblizenie={() => {
                  if (!mapInstance) return;
                  // Celujemy w NAJWIĘKSZE skupisko, nie w środek kadru.
                  // Samo `setZoom` trzyma środek, a środek widoku całej Polski
                  // to pole pod Łodzią — przybliżenie kończyłoby się wtedy
                  // listą „0 boisk", czyli dokładnie tym, co ma naprawić.
                  const najwieksze = skupiska.reduce<Skupisko | null>(
                    (naj, s) => (naj && naj.ile >= s.ile ? naj : s), null);
                  if (najwieksze) mapInstance.setView([najwieksze.lat, najwieksze.lng], ZOOM_SKUPISK);
                  else mapInstance.setZoom(ZOOM_SKUPISK);
                }}
              />
            )}
            {powodPustki === 'filtry' && (
              <p className="text-sm text-slate-400 text-center pt-8">Brak boisk dla tych filtrów</p>
            )}
            {powodPustki === 'szukanie' && (
              <p className="text-sm text-slate-400 text-center pt-8">
                Nic nie pasuje do „{search.trim()}"
              </p>
            )}
            {/* Kadr pusty — patrz `powodPustki`. Sam komunikat nie wystarcza:
                z przybliżenia, na którym nic nie ma, nie widać, w którą stronę
                przesunąć mapę, więc dokładamy jedyny ruch, który zawsze
                prowadzi do czegoś widocznego. */}
            {powodPustki === 'kadr' && (
              <div className="flex flex-col items-center gap-3 pt-8 text-center">
                <p className="text-sm text-slate-400">W tym wycinku mapy nie ma żadnego boiska.</p>
                <button
                  type="button"
                  onClick={oddalDoSkupisk}
                  className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Oddal mapę
                </button>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Modal filtrów — jeden na komponent, nie po jednym na FilterPills
          (sidebar desktopu i overlay mobile), żeby oba przyciski „Filtry"
          otwierały ten sam, współdzielony stan szkicu. */}
      {filtersModal}

      {oknoAlertu && (
        <AlertSetupDialog
          defaultSports={domyslneAlertu.sports}
          defaultRadiusKm={domyslneAlertu.radiusKm}
          defaultLat={domyslneAlertu.lat}
          defaultLng={domyslneAlertu.lng}
          defaultLabel={domyslneAlertu.lat != null ? (miejscowosc?.nazwa ?? 'Moja lokalizacja') : undefined}
          onClose={() => setOknoAlertu(false)}
          onSaved={() => setMaAlert(true)}
          onDeleted={() => { getMojeAlerty().then((a) => setMaAlert(maAktywnyAlert(a))).catch(() => {}); }}
        />
      )}

      {/* ── Map area ─────────────────────────────────────────────────── */}
      {/* `hidden`, nie unmount: Leaflet trzyma tu kadr i przybliżenie w swojej
          WŁASNEJ instancji (nie w React state), więc odmontowanie zerowałoby
          widok do `POLSKA`/`POLSKA_ZOOM` przy każdym powrocie z listy.
          `invalidateSize()` niżej doprowadza canvas do stanu po powrocie z
          `display: none`, gdzie miał zerowy rozmiar. */}
      <div className={clsx('relative flex-1 min-w-0 min-h-0', widok === 'lista' && 'hidden lg:block')}>
        <MapContainer
          center={POLSKA}
          zoom={POLSKA_ZOOM}
          style={{ height: '100%', width: '100%' }}
          zoomControl={false}
          // Domyślne 60 px/poziom — na trackpadzie, który wysyła duże `deltaY`
          // na gest, jeden ruch potrafił przeskoczyć 3-4 poziomy naraz.
          // Zgłoszone wprost z sesji QA. Wyższa wartość = trzeba przewinąć
          // więcej, żeby zmienić poziom o jeden.
          wheelPxPerZoomLevel={240}
          ref={setMapInstance}
        >
          <MapAttribution />
          {street}
          {showGames ? (
            <GamesMarkersLayer rows={gamesRows} selectedId={selectedEventId} onSelect={setSelectedEventId} pozycjaGracza={srodekGier} />
          ) : (
            <>
              <KadrObserwator onZmiana={onKadrZmiana} />
              {/* Kółka ze skupiskami TYLKO w trybie skupisk — ta gałąź jest
                  częścią poprawki, nie kosmetyką. Efekt pobierający dane dla
                  kadru wychodzi wcześniej, gdy trwa szukanie („aktywne
                  szukanie ma własne źródło"), więc `skupiska` zostawało
                  z ostatniego widoku kraju. Po wpisaniu np. „poznan" mapa
                  doleciała do wyników, ale NA NICH leżały jeszcze kółka
                  z liczbami sprzed szukania. Kliknięcie takiego kółka nie
                  rozbija pinezek — robi `flyTo(zoom + 3, max 14)`, czyli
                  z przybliżenia 15 po wynikach szukania ODDALA mapę. */}
              {trybSkupisk && <WarstwaSkupisk skupiska={skupiska} />}
              <MapLayer fields={fieldsNaMapie} selectedId={selectedId} selectedSource={selectedSource} onSelect={onSelect} />
            </>
          )}
        </MapContainer>

        {/* Skok do okolicy użytkownika. Świadomie na kliknięcie, nie przy
            wejściu: pytanie o lokalizację od razu po otwarciu mapy odbija się
            od ludzi, a mapa Polski działa i bez zgody. */}
        <PrzyciskZwinieciaListy zwinieta={listaZwinieta} onClick={przelaczListe} className="absolute right-3 top-3 z-[600]" />
        <LocateMeButton map={mapInstance} className="absolute right-3 bottom-28 md:bottom-6 z-[600]" />
        <ZoomButtons map={mapInstance} className="absolute left-3 bottom-28 md:bottom-6 z-[600]" />

        {/* Mobile: search + filter overlay. Zalogowany dostaje tu też
            dzwonek+awatar — Header chowa dla niego swój pasek na tej trasie
            (patrz Header.tsx#hideMobileBarForUser), więc tożsamość musi mieć
            gdzie się pokazać. MobileIdentityRow sam zwraca null dla
            wylogowanego, więc wiersz wygląda dziś tak samo jak wcześniej. */}
        {/* `px-4 pt-5` — identycznie jak wiersz szukania w „Znajdź grę"
            (`EventsListView`). Wcześniej było `px-3 pt-3`, czyli pole skakało
            o 8 px w pionie i 4 px w bok przy każdym przejściu między
            zakładkami. */}
        {/* Same header as the list (title, toggles, search + filters) on a
            solid background, so switching list ↔ map moves nothing. */}
        <div className="md:hidden pointer-events-none absolute inset-x-0 top-0 z-[600] space-y-3">
          <div className="pointer-events-auto space-y-3 border-b border-slate-700 bg-canvas px-4 pt-2 pb-3">
            <TytulEkranu tytul="Szukaj" prawo={<MobileIdentityRow />} />
            <SearchToolbar
              showGames={showGames} onToggleShowGames={toggleShowGames}
              widok={widok} setWidok={setWidok}
              wrap
            />
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">{searchBox}</div>
              <PrzyciskFiltrow liczbaFiltrow={liczbaFiltrow} onOpenFilters={openSheet} />
            </div>
          </div>
          {showGames && gamesGeoError && (
            <p className="pointer-events-auto mx-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 shadow-md">
              {gamesGeoError}
            </p>
          )}
        </div>

        {/* Mobile: jedna karta — ta, której pinezkę kliknięto.
            Wcześniej stała tu przewijana karuzela wszystkich wyników i to ona
            mieliła. Każde przesunięcie palcem liczyło odległość każdej karty od
            środka kadru, żeby zgadnąć, którą właśnie oglądasz, a taki wybór
            przewijał listę z powrotem — ruch palcem walczył z automatycznym
            przewijaniem.

            Karta jednego obiektu odpowiada na pytanie, które człowiek ma
            NA MAPIE naprawdę: „co to za boisko?" — dotyczy wyłącznie widoku
            „Mapa" (`widok === 'mapa'`). Przeglądanie listą ma dziś WŁASNY,
            pełnoekranowy widok na telefonie (przełącznik „Lista | Mapa" w
            pasku wyżej), nie jest już wyłącznością desktopu.

            Dolne dopełnienie liczy się od krawędzi EKRANU, nie kontenera mapy:
            karta jest `fixed`, tak jak dolna nawigacja, więc obie mierzą od tego
            samego punktu nawet gdy przeglądarka zwija swój pasek adresu.
            Wysokość paska daje --bottom-nav-h (globals.css), która sama zeruje
            się tam, gdzie paska nie ma. */}
        {selectedField && !showGames && (
          <div
            // `fixed`, nie `absolute`: dolna nawigacja też jest `fixed`, więc
            // tylko tak obie rzeczy mierzą od tej samej krawędzi. Przy
            // `absolute` karta trzymała się dołu kontenera mapy, który po
            // zwinięciu paska przeglądarki nie pokrywa się z dołem ekranu.
            className="md:hidden fixed inset-x-0 bottom-0 z-[1001] px-3"
            // Wysokość paska bierzemy ze zmiennej --bottom-nav-h (globals.css),
            // a nie z zaszytego 4rem: zmienna zeruje się, gdy paska nie ma
            // (wylogowany, `md:` i wyżej), więc karta nie zostawia wtedy pustego
            // odstępu pod sobą. Zawiera już env(safe-area-inset-bottom).
            style={{ paddingBottom: 'calc(var(--bottom-nav-h) + 1.25rem)' }}
          >
            <div className="relative">
              <button
                type="button"
                onClick={() => setSelected({ id: null, source: 'map' })}
                aria-label="Zamknij kartę boiska"
                className="absolute -top-2 right-0 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-400 shadow-md transition-colors hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
              <VenueCard
                field={zKarta(selectedField)}
                games={fieldStats[selectedField.id]?.count ?? 0}
                hasGameToday={fieldStats[selectedField.id]?.today ?? false}
                backTo={() => budujPowrot(selectedField.id)}
              />
            </div>
          </div>
        )}

        {/* Tryb gier: ta sama dolna karta, treść EventBrowseCard zamiast VenueCard. */}
        {selectedEventRow && showGames && (
          <div
            className="md:hidden fixed inset-x-0 bottom-0 z-[1001] px-3"
            style={{ paddingBottom: 'calc(var(--bottom-nav-h) + 1.25rem)' }}
            {...gamesCardSwipe}
          >
            <div className="relative">
              <button
                type="button"
                onClick={() => setSelectedEventId(null)}
                aria-label="Zamknij kartę meczu"
                className="absolute -top-2 right-0 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-400 shadow-md transition-colors hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
              <EventBrowseCard
                event={selectedEventRow.event}
                distance={selectedEventRow.distance}
                relation={statusFor(selectedEventRow.event)}
              />
            </div>
          </div>
        )}

        {/* Podpowiedź, dopóki nic nie wybrano — bez niej dolna część mapy jest
            pusta i nie wiadomo, że pinezki są klikalne. */}
        {!showGames && !selectedField && (fields.length > 0 || trybSkupisk) && (
          <div
            className="md:hidden pointer-events-none fixed inset-x-0 bottom-0 z-[1001] flex justify-center px-3"
            // Jak wyżej: `fixed` mierzy od tej samej krawędzi co pasek, a wysokość
            // paska bierzemy ze zmiennej zamiast z zaszytego 4rem.
            style={{ paddingBottom: 'calc(var(--bottom-nav-h) + 1.25rem)' }}
          >
            <p className="rounded-full bg-white/90 px-4 py-2 text-xs font-medium text-slate-500 shadow-md">
              {trybSkupisk
                ? `${wKadrze.toLocaleString('pl-PL')} ${boiskoSlowo(wKadrze)} w tym widoku · przybliż, żeby zobaczyć pojedyncze`
                : `${fields.length.toLocaleString('pl-PL')} ${boiskoSlowo(fields.length)} w tym kadrze · dotknij pinezki`}
            </p>
          </div>
        )}

        {/* Pusty kadr przy przybliżeniu — dziura opisana przy `powodPustki`.
            Do 2026-08-30 nie było tu NICZEGO: ani pinezek, ani licznika, ani
            komunikatu. */}
        {!showGames && !selectedField && powodPustki === 'kadr' && (
          <div
            className="md:hidden fixed inset-x-0 bottom-0 z-[1001] flex justify-center px-3"
            style={{ paddingBottom: 'calc(var(--bottom-nav-h) + 1.25rem)' }}
          >
            <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-2.5 shadow-xl">
              <p className="text-sm text-slate-500">Tu nie ma boisk</p>
              {/* „Oddal mapę", nie samo „Oddal" — obok, w tym samym rogu, stoi
                  przycisk minusa z `ZoomButtons` o etykiecie „Oddal". Dwa
                  jednakowo nazwane przyciski na ekranie to zagadka dla
                  czytnika ekranu i dla testu. */}
              <button
                type="button"
                onClick={oddalDoSkupisk}
                className="shrink-0 rounded-lg bg-primary-700 px-3 py-1.5 text-xs font-bold text-white transition active:scale-95"
              >
                Oddal mapę
              </button>
            </div>
          </div>
        )}

        {showGames && !selectedEventRow && gamesRows.length > 0 && (
          <div
            className="md:hidden pointer-events-none fixed inset-x-0 bottom-0 z-[1001] flex justify-center px-3"
            style={{ paddingBottom: 'calc(var(--bottom-nav-h) + 1.25rem)' }}
          >
            <p className="rounded-full bg-white/90 px-4 py-2 text-xs font-medium text-slate-500 shadow-md">
              Dotknij pinezki, żeby zobaczyć mecz
            </p>
          </div>
        )}

        {!showGames && (powodPustki === 'filtry' || powodPustki === 'szukanie') && (
          <div
            className="md:hidden pointer-events-none fixed inset-x-0 bottom-0 z-[1001] flex justify-center px-3"
            // Nad paskiem nawigacji, nie pod nim: `absolute bottom-6` mierzyło
            // od dołu kontenera mapy (`h-[100dvh]`), czyli od dołu ekranu —
            // dokładnie tam, gdzie stoi pasek `z-[1200]`, który to przykrywał.
            style={{ paddingBottom: 'calc(var(--bottom-nav-h) + 1.25rem)' }}
          >
            <div className="rounded-2xl bg-white px-5 py-3 shadow-xl text-sm text-slate-500">
              {powodPustki === 'filtry'
                ? 'Brak boisk dla tych filtrów'
                : `Nic nie pasuje do „${search.trim()}"`}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
