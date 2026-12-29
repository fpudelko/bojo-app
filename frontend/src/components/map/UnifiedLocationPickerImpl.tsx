'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import MapAttribution from './MapAttribution';
import ClusteredFieldMarkers from './ClusteredFieldMarkers';
import LocateMeButton from './LocateMeButton';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, Loader2, MapPin } from 'lucide-react';
import type { Field } from '@/types';
import { getExplorerFields, searchExplorerFields, type Kadr } from '@/lib/api';
import { sportEmoji } from '@/lib/sports';
import { skrocAdres } from '@/lib/utils';
import KadrObserwator from './KadrObserwator';
import { POZNAN } from './mapIcons';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

const customIcon = L.divIcon({
  html: `<div style="display:flex;flex-direction:column;align-items:center;width:28px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))">
    <div style="width:26px;height:26px;border-radius:50%;background:#fff;border:2.5px solid #15803d;display:flex;align-items:center;justify-content:center">
      <span style="font-size:13px;line-height:1">📍</span>
    </div>
    <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid #15803d;margin-top:-1px"></div>
  </div>`,
  className: '',
  iconSize: [28, 33],
  iconAnchor: [14, 33],
});

function MapClickHandler({ onCustom }: { onCustom: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onCustom(e.latlng.lat, e.latlng.lng) });
  return null;
}

function CustomPin({ lat, lng }: { lat: number; lng: number }) {
  const map = useMapEvents({});
  const ref = useRef<L.Marker | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.setLatLng([lat, lng]);
    } else {
      ref.current = L.marker([lat, lng], { icon: customIcon }).addTo(map);
    }
    return () => {
      if (ref.current) { map.removeLayer(ref.current); ref.current = null; }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lat, lng]);
  return null;
}

/** Wypuszcza instancję mapy na zewnątrz `<MapContainer>` — `LocateMeButton`
 *  dostaje ją propem, a musi stać poza kontenerem mapy. */
function ChwytMapy({ onMapa }: { onMapa: (m: L.Map) => void }) {
  const map = useMap();
  useEffect(() => { onMapa(map); }, [map, onMapa]);
  return null;
}

/** Dosuwa widok do wyników szukania.
 *
 *  Bez tego wpisanie nazwy boiska spoza kadru wyglądało jak brak reakcji:
 *  zbiór pinezek się podmieniał, ale mapa stała w miejscu, więc na ekranie nic
 *  się nie zmieniało. `/mapa` robi to od dawna, picker nie robił. */
function DopasujDoWynikow({ punkty }: { punkty: Array<[number, number]> }) {
  const map = useMap();
  useEffect(() => {
    if (punkty.length === 0) return;
    map.fitBounds(L.latLngBounds(punkty), { padding: [40, 40], maxZoom: 15 });
  }, [map, punkty]);
  return null;
}

function FlyTo({ lat, lng }: { lat: number; lng: number }) {
  const map = useMapEvents({});
  useEffect(() => {
    map.flyTo([lat, lng], Math.max(map.getZoom(), 14), { duration: 0.5 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lat, lng]);
  return null;
}

export interface LocationResult {
  venue: Field | null;
  lat: number | null;
  lng: number | null;
  address: string;
}

/** Podpowiedź adresu z Nominatima, już skrócona do „nazwa, ulica, miasto". */
interface PodpowiedzAdresu {
  klucz: string;
  nazwa: string;
  reszta: string;
  adres: string;
  lat: number;
  lng: number;
}

function naPodpowiedz(w: { lat: string; lon: string; display_name?: string; place_id?: number }): PodpowiedzAdresu | null {
  const adres = skrocAdres(w.display_name);
  const lat = parseFloat(w.lat);
  const lng = parseFloat(w.lon);
  if (!adres || Number.isNaN(lat) || Number.isNaN(lng)) return null;
  const [nazwa, ...reszta] = adres.split(',').map((c) => c.trim());
  return { klucz: String(w.place_id ?? `${lat},${lng}`), nazwa, reszta: reszta.join(', '), adres, lat, lng };
}

/** Odległość w stopniach „na oko" (wystarcza do sortowania w obrębie kraju). */
function odleglosc2(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = a.lat - b.lat;
  const dLng = (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180);
  return dLat * dLat + dLng * dLng;
}

interface Props {
  sport?: string;
  value: LocationResult;
  onChange: (v: LocationResult) => void;
}

export default function UnifiedLocationPickerImpl({ sport, value, onChange }: Props) {
  const [fields, setFields] = useState<Field[]>([]);
  const [search, setSearch] = useState('');
  const [geocoding, setGeocoding] = useState(false);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number } | null>(null);

  const [kadr, setKadr] = useState<Kadr | null>(null);
  const [znalezione, setZnalezione] = useState<Field[] | null>(null);
  const [szukanieWToku, setSzukanieWToku] = useState(false);
  const [mapa, setMapa] = useState<L.Map | null>(null);
  const [adresy, setAdresy] = useState<PodpowiedzAdresu[] | null>(null);
  const [adresyWToku, setAdresyWToku] = useState(false);

  // Obiekty z widocznego wycinka mapy.
  useEffect(() => {
    if (!kadr) return;
    let cancelled = false;
    getExplorerFields(kadr).then((fs) => { if (!cancelled) setFields(fs); }).catch(() => {});
    return () => { cancelled = true; };
  }, [kadr]);

  const onKadr = useCallback((k: Kadr) => setKadr(k), []);

  // Szukanie po nazwie idzie do bazy, nie po pobranej liście: obiekt, którego
  // szukasz, najczęściej leży POZA aktualnym kadrem — i o to właśnie chodzi,
  // gdy ktoś wpisuje nazwę zamiast przesuwać mapę.
  //
  // `szukanieWToku` istnieje wyłącznie po to, żeby komunikat „nie znaleziono"
  // NIE mrugał w trakcie pisania. Zgłoszone wprost z audytu UX: czerwone
  // „Nie znaleziono takiego miejsca" wyskakiwało po drugim wciśniętym klawiszu,
  // zanim ktokolwiek skończył wpisywać nazwę — czytało się jak wyrok („tego
  // boiska nie ma w bazie"), a było tylko stanem przejściowym. Wyniki dalej
  // pojawiają się od 2 znaków (to jest pomocne), milknie wyłącznie werdykt
  // o ICH BRAKU.
  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) { setZnalezione(null); setSzukanieWToku(false); return; }
    let cancelled = false;
    setSzukanieWToku(true);
    const timer = setTimeout(() => {
      searchExplorerFields(q)
        .then((fs) => { if (!cancelled) { setZnalezione(fs); setSzukanieWToku(false); } })
        .catch(() => { if (!cancelled) setSzukanieWToku(false); });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [search]);

  // JEDNO POLE, DWA ŹRÓDŁA (audyt Lovable, C1). Wcześniej wpisanie adresu
  // szukało tylko w katalogu obiektów, a adres z mapy (Nominatim) wymagał
  // naciśnięcia lupy, o której nic nie mówiło: „Orlik Poznań" dawało „nie
  // znaleziono" i trzeba było wiedzieć, co dalej. Dziś, gdy katalog zwraca
  // mniej niż trzy obiekty, ta sama lista dociąga podpowiedzi adresów.
  // Zapytanie do Nominatima idzie dopiero po wyniku z katalogu, więc pisanie
  // nie generuje zapytania na każdy klawisz.
  useEffect(() => {
    const q = search.trim();
    if (q.length < 3 || znalezione === null || znalezione.length >= 3) {
      setAdresy(null); setAdresyWToku(false); return;
    }
    let cancelled = false;
    setAdresyWToku(true);
    const timer = setTimeout(() => {
      fetch(`/api/geocode?q=${encodeURIComponent(q)}&limit=5`)
        .then((r) => r.json())
        .then((data) => {
          if (cancelled) return;
          const lista = Array.isArray(data)
            ? data.map(naPodpowiedz).filter((p): p is PodpowiedzAdresu => p !== null)
            : [];
          setAdresy(lista); setAdresyWToku(false);
        })
        .catch(() => { if (!cancelled) { setAdresy([]); setAdresyWToku(false); } });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [search, znalezione]);

  // ZERO WYNIKÓW WRACA DO `fields` (kadr), NIE DO PUSTKI. `znalezione ?? fields`
  // wcześniej podmieniało `zrodlo` na `[]`, gdy szukanie po katalogu trafiło
  // w nic — mapa traciła WSZYSTKIE pinezki z kadru w tej samej chwili, w
  // której pokazywał się komunikat „nie znaleziono". Zgłoszone wprost:
  // „wpisz «Orlik Poznań» → znikają wszystkie pinezki z mapy".
  const zrodlo = znalezione && znalezione.length > 0 ? znalezione : fields;

  // Kolejność: najpierw obiekty z wybranym sportem, w każdej grupie od
  // najbliższego środka mapy. Wcześniej filtr sportu potrafił wyciąć wszystkie
  // trafienia i dokładał komunikat „żadne ze znalezionych miejsc nie ma
  // w opisie sportu…, pokazujemy wszystkie", który zasłaniał listę. Teraz nic
  // nie znika: pasujące stoją wyżej, reszta niżej.
  const visible = useMemo(() => {
    if (znalezione === null) return sport ? zrodlo.filter((f) => f.sport.includes(sport)) : zrodlo;
    const srodek = mapa ? mapa.getCenter() : null;
    return [...zrodlo].sort((a, b) => {
      const sa = sport && a.sport.includes(sport) ? 0 : 1;
      const sb = sport && b.sport.includes(sport) ? 0 : 1;
      if (sa !== sb) return sa - sb;
      if (!srodek) return 0;
      return odleglosc2(a, srodek) - odleglosc2(b, srodek);
    });
  }, [zrodlo, sport, znalezione, mapa]);

  // Werdykt „nie znaleziono" dopiero wtedy, gdy jest o czym wyrokować: oba
  // źródła odpowiedziały i jest dość znaków, żeby brak trafień coś znaczył.
  const brakWynikow = znalezione !== null && znalezione.length === 0
    && !szukanieWToku && !adresyWToku && adresy !== null && adresy.length === 0
    && search.trim().length >= 3;
  // Lista pod polem to WYŁĄCZNIE trafienia szukania. Przy zerze trafień
  // `visible` wraca do obiektów z kadru (żeby pinezki nie znikały), ale na
  // liście wyglądałyby jak wyniki dla wpisanej frazy.
  const obiektyNaLiscie = znalezione !== null && znalezione.length > 0 ? visible.slice(0, 8) : [];
  const adresyNaLiscie = adresy ?? [];

  // fitBounds tylko dla wyników szukania: liczenie go z `fields` kazałoby mapie
  // skakać przy każdym przesunięciu kadru.
  const punktyWynikow = useMemo<Array<[number, number]>>(
    () => (znalezione === null ? [] : znalezione.map((f) => [f.lat, f.lng] as [number, number])),
    [znalezione],
  );

  function wybierzAdres(p: PodpowiedzAdresu) {
    onChange({ venue: null, lat: p.lat, lng: p.lng, address: p.adres });
    setFlyTarget({ lat: p.lat, lng: p.lng });
    setSearch('');
  }

  function wybierzObiekt(field: Field) {
    onChange({ venue: field, lat: field.lat, lng: field.lng, address: field.address });
    setFlyTarget({ lat: field.lat, lng: field.lng });
    setSearch('');
  }

  // Lupa i Enter: pierwsza pozycja z listy, a gdy lista jeszcze pusta,
  // bezpośrednie zapytanie o adres.
  async function handleGeocode() {
    const q = search.trim();
    if (!q) return;
    if (obiektyNaLiscie.length > 0) { wybierzObiekt(obiektyNaLiscie[0]); return; }
    if (adresyNaLiscie.length > 0) { wybierzAdres(adresyNaLiscie[0]); return; }
    setGeocoding(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      const p = Array.isArray(data) && data.length ? naPodpowiedz(data[0]) : null;
      if (p) wybierzAdres(p);
    } catch { /* ignore */ }
    setGeocoding(false);
  }

  async function handleMapClick(lat: number, lng: number) {
    let address = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    try {
      const res = await fetch(`/api/geocode?lat=${lat}&lon=${lng}`);
      const data = await res.json();
      if (data.display_name) address = skrocAdres(data.display_name);
    } catch { /* keep coords */ }
    onChange({ venue: null, lat, lng, address });
  }

  const showFly = flyTarget;

  return (
    // `min-h` niższe niż najniższy kontener, który tego pickera używa (kreator
    // daje `h-64`, czyli 256 px). Przy 300 px dziecko przerastało rodzica
    // o 44 px, a `overflow-hidden` ucinało dokładnie ten pas — razem
    // z przyciskiem „pokaż moją okolicę", sterowaniem zoomu i atrybucją.
    <div className="relative w-full h-full min-h-[240px]">
      {/* Address search overlay */}
      <div className="absolute top-2 left-2 right-2 z-[1001] flex gap-1.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleGeocode(); } }}
          placeholder="Szukaj adresu lub nazwy miejsca…"
          className="min-w-0 flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white/95 backdrop-blur-sm shadow focus:outline-none focus:ring-2 focus:ring-primary-500"
        />
        <button
          type="button"
          onClick={handleGeocode}
          disabled={geocoding}
          aria-label="Szukaj adresu"
          title="Szukaj adresu"
          className="px-3 py-2 rounded-lg bg-white/95 backdrop-blur-sm border border-slate-200 shadow text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition-colors flex items-center"
        >
          {geocoding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
        </button>
      </div>

      {/* Jedna lista: obiekty z katalogu, pod nimi adresy. `z-[1002]`, nie
          1001 jak pole: lista sięga dołu mapy, a przycisk „pokaż moją okolicę"
          (też 1001, później w DOM) przykrywał wtedy podpowiedzi adresów. */}
      {(obiektyNaLiscie.length > 0 || adresyNaLiscie.length > 0) && (
        <div data-podpowiedzi-miejsca className="absolute top-14 left-2 right-2 z-[1002] rounded-lg bg-white/95 shadow backdrop-blur-sm border border-slate-200 max-h-64 overflow-y-auto">
          {obiektyNaLiscie.map((field) => (
            <button
              key={field.id}
              type="button"
              onClick={() => wybierzObiekt(field)}
              className="w-full text-left px-3 py-2 hover:bg-slate-100 border-b border-slate-100 last:border-b-0 transition-colors"
            >
              <div className="flex items-start gap-2">
                <span className="text-lg flex-shrink-0 mt-0.5">{sportEmoji(field.sport[0])}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm text-ink truncate">{field.name}</div>
                  <div className="text-xs text-slate-600 truncate">{field.address}</div>
                </div>
              </div>
            </button>
          ))}
          {adresyNaLiscie.length > 0 && (
            <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Adresy
            </div>
          )}
          {adresyNaLiscie.map((p) => (
            <button
              key={p.klucz}
              type="button"
              onClick={() => wybierzAdres(p)}
              className="w-full text-left px-3 py-2 hover:bg-slate-100 border-b border-slate-100 last:border-b-0 transition-colors"
            >
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 flex-shrink-0 mt-0.5 text-slate-500" />
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm text-ink truncate">{p.nazwa}</div>
                  {p.reszta && <div className="text-xs text-slate-600 truncate">{p.reszta}</div>}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {brakWynikow && (
        <div className="absolute top-14 left-2 right-2 z-[1001] rounded-lg bg-white/95 px-3 py-2 text-xs text-slate-600 shadow backdrop-blur-sm">
          Nie znaleźliśmy takiego miejsca ani adresu. Dotknij mapy w wybranym punkcie, żeby je zaznaczyć.
        </div>
      )}

      <MapContainer
        center={POZNAN}
        zoom={11}
        style={{ height: '100%', width: '100%', minHeight: '240px' }}
        zoomControl={false}
      >
        <MapAttribution />
        <KadrObserwator onZmiana={onKadr} />
        <ChwytMapy onMapa={setMapa} />
        <DopasujDoWynikow punkty={punktyWynikow} />
        {MAPBOX_TOKEN ? (
          <TileLayer
            attribution='&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url={`https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/512/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`}
            tileSize={512}
            zoomOffset={-1}
          />
        ) : (
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
        )}
        <ZoomControl position="bottomright" />
        <MapClickHandler onCustom={handleMapClick} />
        {showFly && <FlyTo lat={showFly.lat} lng={showFly.lng} />}

        {/* Venue pins — clustered so dense areas stay readable and fast */}
        <ClusteredFieldMarkers
          fields={visible}
          selectedId={value.venue?.id}
          onSelect={(f) => {
            onChange({ venue: f, lat: f.lat, lng: f.lng, address: f.address });
            setFlyTarget({ lat: f.lat, lng: f.lng });
          }}
        />

        {/* Custom location pin */}
        {!value.venue && value.lat !== null && value.lng !== null && (
          <CustomPin lat={value.lat} lng={value.lng} />
        )}
      </MapContainer>

      {/* „Pokaż moją okolicę". Mapa startuje na sztywno w Poznaniu, mimo że
          mecz da się stworzyć gdziekolwiek w Polsce — organizator z innego
          miasta zaczynał od przewijania cudzego. Lewy dolny róg, bo prawy
          zajmuje ZoomControl. */}
      <LocateMeButton map={mapa} className="absolute bottom-3 left-3 z-[1001]" />
    </div>
  );
}
