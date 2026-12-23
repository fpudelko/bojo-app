'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { format, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { maRezerwacje } from '@/lib/rezerwacjaGraczaApi';
import Link from 'next/link';
import { CalendarRange, MapPin, Phone, Globe, ArrowLeft, Mail, Building2, Clock as ClockIcon, Eye, EyeOff, Map as MapIcon, Bell } from 'lucide-react';
import { sportEmoji } from '@/lib/sports';
import Header from '@/components/layout/Header';
import SiteFooter from '@/components/layout/SiteFooter';
import Button from '@/components/ui/Button';
import { useAuth, displayName } from '@/lib/auth';
import { fieldPhotoUrl, surfaceLabel } from '@/lib/labels';
import { externalUrl, zWielkiejLitery, slugBoiska } from '@/lib/utils';
import { etykietaOdleglosci, type PobliskiObiekt } from '@/lib/pobliskieObiekty';
import { track, zrodloWejscia, type ZrodloWejscia } from '@/lib/analytics';
import { getAvailableSlots, createBooking } from '@/lib/bookings';
import { getField } from '@/lib/api';
import { showBookingForField } from '@/config/features';
import { SHOW_GAME_ALERTS } from '@/lib/features';
import { domyslneZObiektu, logowanieDlaAlertu } from '@/lib/alerts';
import { useAdmin } from '@/lib/admin';
import { supabase } from '@/lib/supabase';
import { getOutreach } from '@/lib/outreach';
import type { Outreach } from '@/lib/outreach';
import ZglosBladObiektu from '@/components/venues/ZglosBladObiektu';
import AnkietyObiektu from '@/components/venues/AnkietyObiektu';
import VenueComments from '@/components/venue/VenueComments';
import { odczytajPowrot } from '@/lib/powrot';
import type { Field, TimeSlot } from '@/types';

// Okno alertu jedzie osobną paczką i tylko na kliknięcie. Ta strona jest
// najczęściej otwieranym adresem w serwisie i w ogromnej większości wejść
// nikt tego okna nie otworzy — wliczanie go w pierwszy transfer płaciłoby
// za każde z 17 tysięcy wejść koszt funkcji używanej przez ułamek z nich.
// `ssr: false` tym samym wzorcem co w `app/wydarzenia/EventsListView.tsx`.
const AlertSetupDialog = dynamic(() => import('@/components/home/AlertSetupDialog'), { ssr: false });


interface UpcomingEvent {
  id: string;
  sport: string;
  date: string;
  time: string;
  maxPlayers: number;
  currentCount: number;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function formatDatePl(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('pl-PL', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

/**
 * Nagłówek obiektu: <h1> i strzałka wstecz — jedyne, co MUSI stać na samej górze.
 *
 * Renderowany w OBU stanach — podczas ładowania i po nim. Dane obiektu dociągają
 * się w `useEffect`, więc stan ładowania jest DOKŁADNIE tym, co dostaje crawler:
 * do 2026-08-23 był szarym szkieletem, przez co ponad 30 tysięcy stron katalogu
 * oddawało robotowi stronę bez <h1>. Nazwa przychodzi z page.tsx (server-side),
 * więc szkielet ma czym wypełnić nagłówek, zanim przeglądarka cokolwiek pobierze.
 */
function NaglowekTop({ nazwa, backHref }: { nazwa: string; backHref: string }) {
  return (
    <div className="space-y-1">
      {/* Back goes where the visitor came from (lib/powrot.ts). Without it,
          arriving from a match page dumped people on /mapa, losing the
          match they were looking at. Only relative paths are honoured,
          so the stashed value can't be used to bounce anyone off-site. */}
      <Link
        href={backHref}
        aria-label="Wróć"
        className="-ml-2 -mt-4 flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors hover:bg-white/5"
      >
        <ArrowLeft className="h-6 w-6" />
      </Link>
      {/* Direction A (2026-12-04): the venue name as a big display title. */}
      <h1 className="font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.02em] text-white">{nazwa}</h1>
    </div>
  );
}

/**
 * Direct answer — fact-dense akapit pod SEO/GEO (Faza 1, BACKLOG.md §7a), ten sam
 * tekst co w `description` JSON-LD (page.tsx). Renderowany na DOLE strony (od
 * 2026-08-29 — wcześniej stał tuż pod <h1>, nad zdjęciem obiektu; przeniesiony,
 * bo dla człowieka zdjęcie i karta z danymi są tym, po co tu przyszedł, a akapit
 * czyta się jak wstawka dla wyszukiwarki).
 *
 * Pozycja na stronie jest wyłącznie kwestią UKŁADU (CSS/kolejność w drzewie),
 * NIE tego, czy crawler go dostanie — to zależy od tego, w KTÓRYM stanie
 * komponentu (ładowanie vs załadowany) blok się renderuje, a on jest
 * renderowany w obu, bezwarunkowo, więc SSR (to, co dostaje crawler bez
 * wykonania JS) i stan po hydratacji zawsze go zawierają — patrz oba wywołania
 * niżej w pliku.
 */
function OpisIPowiazane({
  opis, zdanieMeczow, zdanieUgc, adres, wojewodztwoSlug, wojewodztwoLabel, sportSlug, sportEtykieta,
  pobliskie, onPobliskieClick,
}: {
  opis?: string;
  /** F3 SEO/GEO (roadmapa poz. 21): ślad rozegranych meczów, `null` przy zerze. */
  zdanieMeczow?: string | null;
  /** F1/5b SEO/GEO: potwierdzenia graczy (oświetlenie, nawierzchnia) jako zdanie,
   *  nie tylko jako `amenityFeature` w JSON-LD. `null` bez kworum. */
  zdanieUgc?: string | null;
  /** Podawany tylko w stanie ładowania — po załadowaniu adres pokazuje karta obiektu wyżej. */
  adres?: string;
  wojewodztwoSlug?: string;
  wojewodztwoLabel?: string;
  sportSlug?: string;
  sportEtykieta?: string;
  /** Pobliskie obiekty tego samego sportu — jedyna treść na tej stronie unikalna
   *  dla NIEJ, dostępna bez ani jednego rozegranego meczu (lib/pobliskieObiekty.ts). */
  pobliskie?: readonly PobliskiObiekt[];
  onPobliskieClick?: (celId: string, pozycja: number) => void;
}) {
  return (
    <div className="space-y-1.5 rounded-2xl border border-slate-100 bg-white p-4">
      {opis && <p className="text-sm text-slate-600 dark:text-slate-400">{opis}</p>}
      {zdanieMeczow && <p className="text-sm text-slate-600 dark:text-slate-400">{zdanieMeczow}</p>}
      {zdanieUgc && <p className="text-sm text-slate-600 dark:text-slate-400">{zdanieUgc}</p>}
      {adres && <p className="text-sm text-slate-500">{adres}</p>}

      {/* Pobliskie obiekty — treść UNIKALNA dla tej strony, dostępna bez ani jednego
          rozegranego meczu (docs/seo-geo-strategia.md, rozdz. 8, runda 4). Do dziś
          jedyne zdanie własne Bojo na obiekcie bez meczów było identyczne na
          wszystkich 36 268 stronach, a wszystkie linki wychodzące prowadziły do
          hubów — żaden do innego obiektu.
          „w okolicy", nie „w promieniu 8 km": kadr jest kwadratem, nie kołem, więc
          druga nazwa byłaby liczbą, której nie liczymy. Sekcja znika przy pustej
          liście — brak sekcji jest uczciwszy niż nagłówek nad niczym. */}
      {pobliskie && pobliskie.length > 0 && (
        <section className="pt-1.5">
          <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Inne boiska w okolicy
          </h2>
          <ul className="mt-1 flex flex-col items-start gap-1">
            {pobliskie.map((o, i) => (
              <li key={o.id} className="text-xs">
                <Link
                  href={`/boisko/${slugBoiska(o.name, o.id)}`}
                  className="text-primary-600 hover:underline"
                  onClick={() => onPobliskieClick?.(o.id, i)}
                >
                  {o.name}
                </Link>
                <span className="text-slate-500"> · {etykietaOdleglosci(o.odlegloscKm)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Linki widoczne, nie tylko w okruszkach JSON-LD (page.tsx): okruszek
          w danych strukturalnych nie jest ścieżką, którą crawler może przejść. */}
      <nav aria-label="Powiązane strony" className="flex flex-col items-start gap-1.5 pt-1 text-xs">
        {wojewodztwoSlug && wojewodztwoLabel && (
          <Link href={`/boiska/woj/${wojewodztwoSlug}`} className="text-primary-600 hover:underline">
            Więcej boisk w województwie {wojewodztwoLabel} →
          </Link>
        )}
        {sportSlug && sportEtykieta && (
          <Link href={`/boiska/${sportSlug}`} className="text-primary-600 hover:underline">
            Wszystkie boiska: {sportEtykieta} →
          </Link>
        )}
        <Link href="/jak-dziala-bojo" className="text-primary-600 hover:underline">
          Jak zebrać skład na ten obiekt →
        </Link>
      </nav>
    </div>
  );
}

export default function VenueDetailClient({
  fieldId,
  nazwa,
  adres,
  upcomingEvents = [],
  opis,
  zdanieMeczow,
  zdanieUgc,
  wojewodztwoSlug,
  wojewodztwoLabel,
  sportSlug,
  sportEtykieta,
  pobliskie,
}: {
  fieldId: string;
  /** Nazwa i adres z page.tsx (server-side). Bez nich stan ładowania — czyli
   *  HTML, który widzi crawler — nie miałby czego wyrenderować. */
  nazwa: string;
  adres: string;
  upcomingEvents?: UpcomingEvent[];
  /** Akapit z content/opisObiektu.ts, liczony server-side w page.tsx — ten
   *  sam tekst, co w JSON-LD description. */
  opis?: string;
  /** F3 SEO/GEO (roadmapa poz. 21), liczone server-side w page.tsx. */
  zdanieMeczow?: string | null;
  /** F1/5b SEO/GEO: potwierdzenia graczy jako zdanie, liczone server-side w page.tsx. */
  zdanieUgc?: string | null;
  /** Faza 2b SEO/GEO: link do huba /boiska/woj/[wojewodztwo], gdy backfill
   *  lokalizacji (migracja 112) już wypełnił tę kolumnę dla tego obiektu. */
  wojewodztwoSlug?: string;
  wojewodztwoLabel?: string;
  /** Hub sportu, pierwszy sport obiektu — tylko dla sportów mających stronę
   *  /boiska/[sport] (page.tsx pilnuje, żeby nie linkować w 404). */
  sportSlug?: string;
  sportEtykieta?: string;
  pobliskie?: readonly PobliskiObiekt[];
}) {
  const id = fieldId;

  // POMIAR RUCHU Z KATALOGU (2026-09-16). Strona obiektu zbiera dziś cały ruch
  // organiczny Bojo — 980 z 1000 stron z wyświetleniami w Search Console to
  // `/boisko/*` — i do tej pory nie emitowała ani jednego zdarzenia. Bez tego
  // nie da się odpowiedzieć na pytanie, od którego zależy sens całej warstwy SEO:
  // czy ci ludzie robią cokolwiek poza obejrzeniem adresu.
  //
  // `useRef` zamiast samego `useEffect([])`, bo `reactStrictMode` w next.config.mjs
  // montuje komponent DWA razy w trybie deweloperskim — bez tej blokady każde
  // wejście liczyłoby się podwójnie i to lokalnie, czyli tam, gdzie najłatwiej
  // uznać liczbę za prawdziwą.
  const zrodloRef = useRef<ZrodloWejscia | null>(null);
  const wyslanoWejscie = useRef(false);
  useEffect(() => {
    if (wyslanoWejscie.current) return;
    wyslanoWejscie.current = true;
    const zrodlo = zrodloWejscia(document.referrer, window.location.hostname);
    zrodloRef.current = zrodlo;
    void track('boisko_otwarte', { fieldId, zrodlo });
  }, [fieldId]);

  // `zrodlo` jedzie też przy konwersji, żeby dało się policzyć ją OSOBNO dla ruchu
  // z wyszukiwarki — bez tego wejścia wewnętrzne (mapa, wyszukiwarka w aplikacji)
  // rozmyłyby jedyną liczbę, dla której ten pomiar powstał.
  const zorganizujTutaj = useCallback(() => {
    void track('boisko_zorganizuj', { fieldId, zrodlo: zrodloRef.current });
  }, [fieldId]);

  const pobliskieClick = useCallback((celId: string, pozycja: number) => {
    void track('boisko_pobliskie', { fieldId, celId, pozycja });
  }, [fieldId]);
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  // ALERT ZE STRONY OBIEKTU (2026-09-21). Czwarte wejście do `SHOW_GAME_ALERTS`
  // i jedyne stojące tam, gdzie realnie ląduje ruch z wyszukiwarki: trzy
  // poprzednie (`/wydarzenia`, `/mapa`, `/profil`) są za wyszukiwarką albo za
  // logowaniem, a 980 z 1000 stron ze wyświetleniami to `/boisko/*`.
  //
  // Pokazujemy je przy BRAKU meczów, czyli w stanie, w którym strona kończyła
  // się dotąd zdaniem bez wyjścia („Brak nadchodzących meczów"). Dla człowieka
  // z Google to jedyna akcja, która pasuje do jego intencji: przyszedł po
  // informację o tym boisku, a nie po to, żeby wziąć na siebie organizację.
  const [oknoAlertu, setOknoAlertu] = useState(false);
  const otworzAlert = useCallback(() => {
    // Alert wisi na koncie, więc bez konta nie ma czego zapisać. Ta sama droga
    // co z listy meczów: zamiar przeżywa logowanie (`zamiarAlertuZAdresu`),
    // więc człowiek wraca tutaj z otwartym oknem, a nie na stronę główną.
    if (!user) {
      router.push(logowanieDlaAlertu(window.location.pathname + window.location.search));
      return;
    }
    setOknoAlertu(true);
  }, [user, router]);
  const isAdmin = useAdmin();

  // Where the back arrow goes. Read from sessionStorage AFTER mount, not from
  // a `?wroc=` query param (patrz lib/powrot.ts — usuwa warianty URL-a boiska
  // z linków wewnętrznych, canonical i tak jest bez parametrów) and not via
  // useSearchParams(): this route is prerendered for every venue
  // (generateStaticParams), and that hook forces a client-side bail-out which
  // fails the production build unless the whole page sits in <Suspense>.
  // The link only has to be right by the time somebody clicks it.
  // `gry=0`: powrót ze strony BOISKA wraca do katalogu obiektów, a `/mapa`
  // bez parametru pokazuje dziś gry.
  const [backHref, setBackHref] = useState('/mapa?gry=0');
  useEffect(() => {
    const wroc = odczytajPowrot();
    if (wroc) setBackHref(wroc);
  }, []);

  const [field, setField] = useState<Field | null>(null);
  const [fieldLoading, setFieldLoading] = useState(true);
  // New venue bookings (migration 228): admin only for now, so nobody else
  // even asks.
  const [rezerwacjeBojo, setRezerwacjeBojo] = useState(false);
  const idObiektu = field?.id;
  useEffect(() => {
    if (!isAdmin || !idObiektu) return;
    maRezerwacje(idObiektu).then(setRezerwacjeBojo).catch(() => {});
  }, [isAdmin, idObiektu]);
  // The photo comes from Mapbox or a player upload; when it fails the browser
  // drew a broken-image icon with the venue name next to it (review
  // 2026-12-18). Better no photo than a broken one: the page reads fine without.
  const [zdjecieBlad, setZdjecieBlad] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [outreach, setOutreach] = useState<Outreach | null>(null);

  const [date, setDate] = useState(tomorrowIso());
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsLoaded, setSlotsLoaded] = useState(false);

  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [notes, setNotes] = useState('');
  const [phone, setPhone] = useState('');
  const [playersCount, setPlayersCount] = useState(1);
  const [booking, setBooking] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [mapVisibility, setMapVisibility] = useState<'public' | 'hidden' | 'organizer_only'>('organizer_only');
  const [visibilityBusy, setVisibilityBusy] = useState(false);

  // Liczba wolnych miejsc na „Nadchodzące mecze" — z page.tsx (server-side)
  // dziedziczy tylko PIERWSZY render: strona obiektu ma `revalidate = 86400`
  // (patrz nagłówek pliku page.tsx), więc do 24h stara. Skład meczu zmienia
  // się w minutach, nie w dobach — plakietka „+13 miejsc" obok meczu, który
  // w rzeczywistości ma już 11/14, wygląda jak losowa liczba. Zgłoszone wprost.
  // Dociągamy świeże dane po zamontowaniu, tym samym zapytaniem co server —
  // strona sama w sobie zostaje statyczna (SEO/koszt buildu bez zmian),
  // ożywa tylko ten jeden panel.
  const [liveUpcoming, setLiveUpcoming] = useState<UpcomingEvent[] | null>(null);

  useEffect(() => {
    getField(id)
      .then((f) => {
        setField(f);
        setMapVisibility(f.mapVisibility ?? 'organizer_only');
        getOutreach(f.id).then(setOutreach).catch(() => {});
      })
      .catch(() => setNotFound(true))
      .finally(() => setFieldLoading(false));

    (async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data } = await supabase
        .from('events')
        .select('id, sport, event_date, event_time, max_players')
        .eq('field_id', id)
        .eq('visibility', 'public')
        .neq('status', 'cancelled')
        .gte('event_date', today)
        .order('event_date', { ascending: true })
        .limit(5);
      if (!data) return;
      const eventIds = data.map((e) => e.id);
      const { data: counts } = eventIds.length > 0
        ? await supabase.from('event_participants').select('event_id').in('event_id', eventIds).eq('is_reserve', false)
        : { data: [] as { event_id: string }[] };
      const countMap: Record<string, number> = {};
      for (const c of counts ?? []) countMap[c.event_id] = (countMap[c.event_id] ?? 0) + 1;
      setLiveUpcoming(data.map((e) => ({
        id: e.id, sport: e.sport, date: e.event_date, time: e.event_time?.slice(0, 5) ?? '',
        maxPlayers: e.max_players, currentCount: countMap[e.id] ?? 0,
      })));
    })().catch(() => {});
  }, [id]);

  const upcomingEventsAktualne = liveUpcoming ?? upcomingEvents;

  const loadSlots = useCallback(async (targetDate: string) => {
    setSlotsLoaded(false);
    setSlotsLoading(true);
    setSelectedSlot(null);
    setBookingSuccess(false);
    setBookingError(null);
    try {
      const result = await getAvailableSlots(id, targetDate);
      setSlots(result);
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
      setSlotsLoaded(true);
    }
  }, [id]);

  useEffect(() => {
    // Booking through Bojo is admin-only for now (see TylkoAdmin).
    if (isAdmin && field && showBookingForField(field) && field.bookingType === 'internal' && user) {
      loadSlots(date);
    }
  }, [isAdmin, field, user, date, loadSlots]);

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDate(e.target.value);
  };

  const handleBooking = async () => {
    if (!selectedSlot || !user || !field) return;
    setBooking(true);
    setBookingError(null);
    try {
      await createBooking(
        field.id,
        user.id,
        displayName(user),
        date,
        selectedSlot.startTime,
        selectedSlot.endTime,
        selectedSlot.priceGrosze,
        {
          notes: notes.trim() || undefined,
          phone: phone.trim() || undefined,
          playersCount: playersCount > 0 ? playersCount : 1,
        },
      );
      setBookingSuccess(true);
      setSelectedSlot(null);
      setNotes('');
      setPhone('');
      setPlayersCount(1);
      await loadSlots(date);
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Nie udało się złożyć rezerwacji.');
    } finally {
      setBooking(false);
    }
  };

  const handleToggleVisibility = async () => {
    if (!isAdmin || !field) return;
    const next = mapVisibility === 'public' ? 'hidden' : 'public';
    setVisibilityBusy(true);
    try {
      await supabase.from('fields').update({
        map_visibility: next,
        moderation_status: next === 'public' ? 'approved' : 'hidden',
      }).eq('id', field.id);
      setMapVisibility(next);
    } finally { setVisibilityBusy(false); }
  };

  if (fieldLoading || authLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-8 space-y-4">
          <NaglowekTop nazwa={nazwa} backHref={backHref} />
          <div className="h-60 bg-slate-100 rounded-2xl animate-pulse" />
          <div className="h-40 bg-slate-100 rounded-2xl animate-pulse" />
          {/* Opis na dole, tak jak w stanie załadowanym niżej w pliku — patrz
              komentarz przy `OpisIPowiazane`. To jest gałąź, którą dostaje
              crawler bez wykonania JS, więc blok MUSI się tu renderować
              bezwarunkowo, niezależnie od tego, gdzie stoi wizualnie. */}
          <OpisIPowiazane
            opis={opis}
            zdanieMeczow={zdanieMeczow}
            zdanieUgc={zdanieUgc}
            adres={adres}
            wojewodztwoSlug={wojewodztwoSlug}
            wojewodztwoLabel={wojewodztwoLabel}
            sportSlug={sportSlug}
            sportEtykieta={sportEtykieta}
            pobliskie={pobliskie}
            onPobliskieClick={pobliskieClick}
          />
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (notFound || !field) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 text-center text-slate-500">
          <div>
            <MapPin className="w-10 h-10 mx-auto mb-3 text-slate-300" />
            <p className="font-medium text-slate-700">Nie znaleziono boiska</p>
            <Link href="/mapa?gry=0" className="text-primary-600 text-sm underline mt-4 inline-block">
              Wróć do mapy
            </Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const thumbnail = fieldPhotoUrl(field, 600, 240);
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${field.lat},${field.lng}`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Header />
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-8 space-y-4">

        <NaglowekTop nazwa={field.name} backHref={backHref} />

        {/* Field info: flat under the title (direction A), photo first. */}
        <div className="overflow-hidden">
          {thumbnail && !zdjecieBlad && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumbnail}
              alt={field.name}
              onError={() => setZdjecieBlad(true)}
              className="mb-4 h-48 w-full rounded-[20px] object-cover"
            />
          )}

          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {field.district && (
                  <p className="text-xs font-bold uppercase tracking-[0.1em] text-accent-500">{field.district}</p>
                )}
                <p className="mt-0.5 flex items-center gap-1.5 text-[15px] text-slate-300">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  {field.address}
                </p>
                {isAdmin && showBookingForField(field) && field.bookingType === 'internal' && (
                  <span className="inline-block mt-1.5 text-xs px-2.5 py-1 rounded-full bg-blue-100 text-blue-700 font-medium">
                    📅 Rezerwacja online
                  </span>
                )}
                {showBookingForField(field) && field.bookingType === 'external' && (
                  <span className="inline-block mt-1.5 text-xs px-2.5 py-1 rounded-full bg-orange-100 text-orange-700 font-medium">
                    🔗 Rezerwuj zewnętrznie
                  </span>
                )}
              </div>
              {field.isIndoor && (
                <span className="shrink-0 text-xs px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-medium">
                  Hala
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {field.sport.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 px-3 py-1.5 text-sm text-slate-200"
                  >
                    <span role="img" aria-hidden>{sportEmoji(s)}</span>
                    {s}
                  </span>
              ))}
              {field.surface && (
                <span className="rounded-full border border-slate-700 px-3 py-1.5 text-sm text-slate-200">
                  {surfaceLabel(field.surface)}
                </span>
              )}
            </div>

            {showBookingForField(field) && field.bookingType === 'none' && (
              <p className="text-sm text-slate-500 bg-slate-50 rounded-xl px-4 py-3">
                Ten obiekt nie przyjmuje rezerwacji online.
              </p>
            )}

            {/* Operator / manager info */}
            {(field.operator || field.operatorType || field.description || field.openingHours) && (
              <div className="border-t border-slate-100 pt-4 space-y-2">
                {field.operator && (
                  <p className="flex items-center gap-2 text-sm text-slate-700">
                    <Building2 className="w-4 h-4 shrink-0 text-slate-400" />
                    <span className="font-medium">{field.operator}</span>
                    {field.operatorType && (
                      <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">{field.operatorType}</span>
                    )}
                  </p>
                )}
                {field.openingHours && (
                  <p className="flex items-center gap-2 text-sm text-slate-600">
                    <ClockIcon className="w-4 h-4 shrink-0 text-slate-400" />
                    {field.openingHours}
                  </p>
                )}
                {field.description && (
                  <p className="text-sm text-slate-500 leading-relaxed">{field.description}</p>
                )}
              </div>
            )}

            {/* Facilities chips */}
            {(field.lit !== undefined || field.fee !== undefined || field.hasChangingRooms || field.hasShower || field.hasToilets || field.capacity) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {field.lit === true && <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-50 text-yellow-700 border border-yellow-200">💡 Oświetlenie</span>}
                {field.fee === false && <span className="text-xs px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200">✓ Bezpłatne</span>}
                {field.fee === true && <span className="text-xs px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200">💳 Płatne</span>}
                {field.hasChangingRooms && <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">👕 Szatnia</span>}
                {field.hasShower && <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">🚿 Prysznic</span>}
                {field.hasToilets && <span className="text-xs px-2 py-0.5 rounded-full bg-slate-50 text-slate-600 border border-slate-200">🚻 Toaleta</span>}
                {field.capacity && <span className="text-xs px-2 py-0.5 rounded-full bg-slate-50 text-slate-600 border border-slate-200">👥 maks. {field.capacity} os.</span>}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {field.phone && (
                <a
                  href={`tel:${field.phone}`}
                  className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-primary-600 transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  {field.phone}
                </a>
              )}
              {field.email && (
                <a
                  href={`mailto:${field.email}`}
                  className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-primary-600 transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  {field.email}
                </a>
              )}
              {field.website && (
                <a
                  href={externalUrl(field.website)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-primary-600 transition-colors"
                >
                  <Globe className="w-4 h-4" />
                  Strona www
                </a>
              )}
            </div>
          </div>
        </div>

        {isAdmin && rezerwacjeBojo && (
          <Link href={`/boisko/${field.id}/rezerwuj`} className="flex items-center justify-between gap-4 rounded-2xl bg-primary-700 px-5 py-4 text-white transition-colors hover:bg-primary-800">
            <span><span className="block text-lg font-bold">Zarezerwuj termin</span><span className="block text-sm text-primary-100">Wolne godziny i ceny. Widzą to tylko administratorzy.</span></span>
            <CalendarRange className="h-6 w-6 shrink-0" aria-hidden="true" />
          </Link>
        )}

        {/* Booking section — internal */}
        {isAdmin && showBookingForField(field) && field.bookingType === 'internal' && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-900">Zarezerwuj termin</h2>

            {!user && !authLoading && (
              <div className="text-center py-4">
                <p className="text-sm text-slate-500 mb-4">Zaloguj się, aby zarezerwować slot.</p>
                <Button variant="outline" onClick={() => { window.location.href = `/logowanie?next=${encodeURIComponent(window.location.pathname)}`; }}>
                  Zaloguj się, aby zarezerwować
                </Button>
              </div>
            )}

            {user && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Wybierz datę
                  </label>
                  <input
                    type="date"
                    value={date}
                    min={todayIso()}
                    onChange={handleDateChange}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <p className="text-sm font-medium text-slate-700 mb-2">Dostępne sloty</p>

                  {slotsLoading && (
                    <div className="flex flex-wrap gap-2">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="h-9 w-36 rounded-full bg-slate-100 animate-pulse" />
                      ))}
                    </div>
                  )}

                  {!slotsLoading && slotsLoaded && slots.length === 0 && (
                    <p className="text-sm text-slate-500 py-2">
                      Brak slotów dla wybranego dnia, obiekt może być nieczynny.
                    </p>
                  )}

                  {!slotsLoading && slots.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {slots.map((slot) => {
                        const isSelected =
                          selectedSlot?.startTime === slot.startTime &&
                          selectedSlot?.endTime === slot.endTime;

                        if (!slot.available) {
                          return (
                            <button
                              key={slot.startTime}
                              disabled
                              className="px-3 py-1.5 rounded-full text-sm font-medium bg-slate-100 text-slate-400 cursor-not-allowed"
                            >
                              {slot.startTime.slice(0, 5)}–{slot.endTime.slice(0, 5)}&nbsp;&nbsp;ZAJĘTE
                            </button>
                          );
                        }

                        return (
                          <button
                            key={slot.startTime}
                            onClick={() => setSelectedSlot(isSelected ? null : slot)}
                            className={[
                              'px-3 py-1.5 rounded-full text-sm font-medium transition-colors',
                              isSelected
                                ? 'bg-primary-700 text-white ring-2 ring-primary-700 ring-offset-1'
                                : 'bg-primary-600 text-white hover:bg-primary-700',
                            ].join(' ')}
                          >
                            {slot.startTime.slice(0, 5)}–{slot.endTime.slice(0, 5)}&nbsp;&nbsp;{(slot.priceGrosze / 100).toFixed(0)} zł
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {bookingSuccess && (
                  <div className="bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl px-4 py-3 font-medium">
                    ✓ Rezerwacja złożona! Zarządca potwierdzi wkrótce.
                  </div>
                )}

                {selectedSlot && (
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
                    <p className="text-sm font-semibold text-slate-900">Potwierdzenie rezerwacji</p>
                    <div className="text-sm text-slate-700 space-y-1">
                      <p>
                        <span className="text-slate-500">Data:</span>{' '}
                        <span>{zWielkiejLitery(formatDatePl(date))}</span>
                      </p>
                      <p>
                        <span className="text-slate-500">Godzina:</span>{' '}
                        {selectedSlot.startTime.slice(0, 5)}–{selectedSlot.endTime.slice(0, 5)}
                      </p>
                      <p>
                        <span className="text-slate-500">Cena:</span>{' '}
                        {(selectedSlot.priceGrosze / 100).toFixed(0)} zł
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Liczba osób
                      </label>
                      <input
                        type="number"
                        value={playersCount}
                        min={1}
                        max={20}
                        onChange={(e) => setPlayersCount(Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1)))}
                        className="w-24 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Twój telefon <span className="text-slate-400 font-normal">(opcjonalnie)</span>
                      </label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+48 500 000 000"
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Uwagi <span className="text-slate-400 font-normal">(opcjonalnie)</span>
                      </label>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Uwagi dla zarządcy…"
                        rows={2}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
                      />
                    </div>

                    {bookingError && (
                      <p className="text-sm text-red-600">{bookingError}</p>
                    )}

                    <Button
                      onClick={handleBooking}
                      isLoading={booking}
                      className="w-full"
                    >
                      Zarezerwuj
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Booking section — external */}
        {showBookingForField(field) && field.bookingType === 'external' && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Rezerwacja zewnętrzna</h2>
            {(field.bookingUrl || outreach?.bookingUrl) ? (
              <>
                {outreach?.bookingProvider && !field.bookingUrl && (
                  <p className="text-sm text-slate-500">
                    Przez: <span className="font-medium text-slate-700">{outreach.bookingProvider}</span>
                  </p>
                )}
                <a
                  href={field.bookingUrl || outreach!.bookingUrl!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl px-6 py-3 text-sm transition-colors"
                >
                  Przejdź do rezerwacji →
                </a>
              </>
            ) : (
              <p className="text-sm text-slate-500 bg-slate-50 rounded-xl px-4 py-3">
                📞 Kontakt telefoniczny
              </p>
            )}
          </div>
        )}

        {/* Booking section — none */}
        {showBookingForField(field) && field.bookingType === 'none' && !outreach?.bookingUrl && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <p className="text-sm text-slate-500 bg-slate-50 rounded-xl px-4 py-3">
              Brak rezerwacji online dla tego obiektu.
            </p>
          </div>
        )}

        {/* AI-found booking URL — shown when outreach has a booking URL and we're not already showing internal booking */}
        {outreach?.bookingUrl && field.bookingType !== 'internal' && !(showBookingForField(field) && field.bookingType === 'external' && field.bookingUrl) && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Rezerwacja online</h2>
            {outreach.bookingProvider && (
              <p className="text-sm text-slate-500">
                Przez: <span className="font-medium text-slate-700">{outreach.bookingProvider}</span>
              </p>
            )}
            <a
              href={outreach.bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl px-6 py-3 text-sm transition-colors"
            >
              Zarezerwuj →
            </a>
          </div>
        )}

        {/* AI summary — subtle info, only when meaningful */}
        {outreach?.aiSummary && outreach.aiSummary.length > 40 && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4">
            <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-1.5">Opis AI</p>
            <p className="text-sm text-slate-600 leading-relaxed">{outreach.aiSummary}</p>
          </div>
        )}

        {/* Upcoming events, direction A: scoreboard rows with the counter,
            then the two actions (organise here / directions). */}
        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-slate-400">Nadchodzące mecze tutaj</h2>
          {upcomingEventsAktualne.length > 0 ? (
            <ul className="space-y-2.5">
              {upcomingEventsAktualne.map((ev) => {
                let dateStr = ev.date;
                try { dateStr = format(parseISO(ev.date), 'EEE d MMM', { locale: pl }).replace('.', ''); } catch {}
                const pelny = ev.currentCount >= ev.maxPlayers;
                return (
                  <li key={ev.id}>
                    <Link href={`/wydarzenia/${ev.id}`} className="flex items-center gap-3 rounded-[18px] border border-slate-700 bg-slate-800 px-4 py-3.5 transition-colors hover:border-[#2c6a49]">
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-bold uppercase tracking-[0.1em] text-accent-500">{dateStr} · {ev.time?.slice(0, 5)}</span>
                        <span className="mt-0.5 block truncate font-semibold capitalize text-white">{ev.sport}</span>
                      </span>
                      <span className="flex shrink-0 items-baseline gap-1 font-display tabular-nums">
                        <span className={`text-[32px] font-extrabold leading-none ${pelny ? 'text-blue-300' : 'text-white'}`}>{ev.currentCount}</span>
                        <span className="text-lg font-semibold text-[#4f7a62]">/ {ev.maxPlayers}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-400">Nikt jeszcze nie wystawił tu meczu.</p>
              {SHOW_GAME_ALERTS && (
                <Button variant="outline" className="w-full" onClick={otworzAlert}>
                  <Bell className="h-4 w-4" />
                  Powiadom mnie, gdy ktoś tu zagra
                </Button>
              )}
            </div>
          )}

          <div className="mt-5 space-y-2">
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href={`/wydarzenia/nowe?fieldId=${field.id}`}
                onClick={zorganizujTutaj}
                className="flex min-h-[56px] items-center justify-center rounded-[14px] bg-accent-500 px-3 text-[17px] font-bold text-[#1a1205] transition-colors hover:bg-accent-400"
              >
                Zorganizuj tutaj
              </Link>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[56px] items-center justify-center gap-2 rounded-[14px] bg-slate-800 px-3 text-[15px] font-bold text-white transition-colors hover:bg-slate-700"
              >
                <MapPin className="h-4 w-4" /> Dojazd
              </a>
            </div>
            {/* Zdanie pod przyciskiem, nie w nagłówku: człowiek z wyszukiwarki
                trafia tu z zapytania o NAZWĘ BOISKA i nie wie, czym jest Bojo
                ani co się stanie po kliknięciu. „Zorganizuj tutaj" samo w sobie
                brzmi jak zobowiązanie do wynajęcia obiektu. Obie obietnice mają
                pokrycie w kodzie: mecz zakłada `createEvent`, a zapis bez konta
                RPC `dolacz_do_meczu_jako_goscie()` (migracje 082-088). */}
            <p className="text-xs text-slate-400">
              Zakładasz mecz na tym boisku i wysyłasz ekipie jeden link. Gracze
              zapisują się bez zakładania konta.
            </p>
            {/* Powrót na mapę wycelowaną w TEN obiekt. Parametr `boisko`
                obsługuje VenueExplorer. */}
            <Link href={`/mapa?boisko=${field.id}`} className="flex min-h-[44px] items-center justify-center gap-2 text-sm font-semibold text-slate-200 hover:text-white">
              <MapIcon className="h-4 w-4" />
              Zobacz na mapie
            </Link>
          </div>
        </div>

        {oknoAlertu && (() => {
          const d = domyslneZObiektu(field);
          return (
            <AlertSetupDialog
              defaultSports={d.sports}
              defaultRadiusKm={d.radiusKm}
              defaultLat={d.lat}
              defaultLng={d.lng}
              defaultLabel={d.label}
              onClose={() => setOknoAlertu(false)}
            />
          );
        })()}

        <AnkietyObiektu fieldId={field.id} />

        <VenueComments fieldId={field.id} />

        {/* Opis na dole strony — patrz komentarz przy `OpisIPowiazane`. Ta sama
            treść stoi też w gałęzi ładowania wyżej w pliku (SSR bez JS), więc
            crawler i tak ją dostaje, niezależnie od pozycji tutaj. */}
        <OpisIPowiazane
          opis={opis}
          zdanieMeczow={zdanieMeczow}
          zdanieUgc={zdanieUgc}
          wojewodztwoSlug={wojewodztwoSlug}
          wojewodztwoLabel={wojewodztwoLabel}
          sportSlug={sportSlug}
          sportEtykieta={sportEtykieta}
          pobliskie={pobliskie}
          onPobliskieClick={pobliskieClick}
        />

        {/* Atrybucja OpenStreetMap. Nie ozdoba — ODbL wymaga uznania autorstwa
            wszędzie, gdzie pokazujemy te dane, a nie tylko pod mapą. Ta strona
            pokazuje nazwę, nawierzchnię, wymiary i udogodnienia pochodzące
            wprost z OSM. */}
        <p className="px-1 text-center text-[11px] text-slate-400">
          Dane o obiekcie pochodzą z{' '}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-slate-600"
          >
            OpenStreetMap
          </a>{' '}
         : © autorzy OpenStreetMap, licencja ODbL. Coś się nie zgadza?{' '}
          <a
            href={`https://www.openstreetmap.org/note/new#map=19/${field.lat}/${field.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-slate-600"
          >
            Zgłoś poprawkę
          </a>
          .
        </p>

        {/* Dwie różne drogi, obie potrzebne: odnośnik wyżej naprawia dane
            U ŹRÓDŁA (notatka w OSM, z pożytkiem dla wszystkich), a ten przycisk
            zgłasza rzecz DO NAS — bo tylko my możemy ukryć obiekt, którego
            w rzeczywistości nie ma. */}
        <div className="px-1 text-center">
          <ZglosBladObiektu fieldId={field.id} />
        </div>
        {/* Admin: map visibility toggle */}
        {isAdmin && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">Panel admina</p>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2.5">
                {mapVisibility === 'public'
                  ? <Eye className="h-5 w-5 text-primary-600" />
                  : <EyeOff className="h-5 w-5 text-slate-400" />}
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {mapVisibility === 'public' ? 'Widoczny na mapie' : 'Ukryty z mapy'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {mapVisibility === 'public'
                      ? 'Obiekt pojawia się dla wszystkich użytkowników'
                      : 'Obiekt nie jest widoczny na mapie'}
                  </p>
                </div>
              </div>
              <button
                onClick={handleToggleVisibility}
                disabled={visibilityBusy}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                  mapVisibility === 'public'
                    ? 'bg-slate-200 text-slate-600 hover:bg-red-100 hover:text-red-700'
                    : 'bg-primary-50 text-primary-700 hover:bg-primary-100'
                }`}
              >
                {visibilityBusy ? '…' : mapVisibility === 'public' ? 'Ukryj' : 'Upublicznij'}
              </button>
            </div>
          </div>
        )}

      </main>
      <SiteFooter />
    </div>
  );
}
