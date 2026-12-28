'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MapPin, ChevronDown, X, Users } from 'lucide-react';
import { clsx } from 'clsx';
import Header from '@/components/layout/Header';
import AuthForm from '@/components/auth/AuthForm';
import Link from 'next/link';
import PrzelacznikTworzenia from '@/components/events/PrzelacznikTworzenia';
import { SHOW_TURNIEJE } from '@/lib/features';
import Button from '@/components/ui/Button';
import UnifiedLocationPicker from '@/components/map/UnifiedLocationPicker';
import type { LocationResult } from '@/components/map/UnifiedLocationPicker';
import { useAuth, displayName } from '@/lib/auth';
import { isPelneImie } from '@/lib/profileName';
import { zbudujPodsumowanie } from '@/lib/eventSummary';
import PodsumowanieMeczu from './PodsumowanieMeczu';
import { track } from '@/lib/analytics';
import { createEvent, DOMYSLNE_MINUTY_REZERWY } from '@/lib/events';
import { getField } from '@/lib/api';
import { surfaceLabel, venueThumbnail } from '@/lib/labels';
import { FOCUS_SPORTS, FOCUS_SPORT_BY_SLUG, sportLabel, sportEmoji, GK_SPORTS } from '@/lib/sports';
import { validateStep1, validateStep2, validateStep, validatePayments, isPast, KROK_KREATORA, czyMeczPlatny } from '@/lib/eventWizard';
import { jutroLokalnie } from '@/lib/eventDates';
import { HideBottomNav } from '@/lib/bottomNavVisibility';
import { useWstecz } from '@/lib/historia';
import { WARSTWA } from '@/lib/warstwy';
import { defaultEventTitle } from '@/lib/eventTitle';
import { nazwaZAdresu } from '@/lib/utils';
import {
  loadEventDraft, saveEventDraft, clearEventDraft, draftAgeLabel,
} from '@/lib/eventDraft';
import { wczytajOstatnieBoiska, zapiszOstatnieBoisko, type OstatnieBoisko } from '@/lib/lastVenue';
import WyborMiejscaLista from '@/components/events/WyborMiejscaLista';
import WybierzGrupeDialog from '@/components/events/WybierzGrupeDialog';
import EventPaymentFields from '@/components/events/EventPaymentFields';
import EventVisibilityFields from '@/components/events/EventVisibilityFields';
import EventTitleDescriptionField from '@/components/events/EventTitleDescriptionField';
import { podpowiedzNazwyMeczu } from '@/lib/podpowiedzNazwyMeczu';
import { MiejscaWSkladzie, UstawieniaRezerwy, UstawieniaBramkarzy } from '@/components/events/EventCapacityFields';
import OpcjaMeczu from '@/components/events/OpcjaMeczu';
import KartaOgloszenia from '@/components/asystent/KartaOgloszenia';
import WyborBoiska from '@/components/asystent/WyborBoiska';
import { odebranoWKreatorze, useMeczDoKreatora } from '@/lib/asystent/okno';
import EventDateTimeField, { CZASY_GRY, addMinutes } from '@/components/events/EventDateTimeField';
import type { Group } from '@/types';
import type { Visibility, PaymentMethod, SportsCardProvider } from '@/types';
import { zl } from '@/lib/kwota';

// NAZWY MÓWIĄ, O CO PYTAMY — i to nie jest kosmetyka.
//
// Poprzedni krok trzeci nazywał się „Opcje". To najgorsza możliwa nazwa dla
// ekranu, na którym siedzi najbardziej brzemienna decyzja w całej aplikacji:
// KTO TEN MECZ ZOBACZY. „Opcje" znaczy „możesz pominąć" — więc ludzie pomijali,
// a widoczność zostawała na wartości domyślnej, o której nikt świadomie nie
// zdecydował. Dziś krok nazywa się tym, co rozstrzyga, a widoczność stoi
// w nim PIERWSZA, tuż przy wyborze ekipy, z którym tworzy jedną myśl.
//
// Krok pierwszy pyta o TERMIN, nie o miejsce: data i godzina to dwa dotknięcia
// i jedyne rzeczy, które organizator ma w głowie, otwierając kreator. Wybór
// lokalizacji — mapa, szukanie, katalog — jest najdroższą interakcją w całym
// kreatorze i stał dotąd na samym wejściu, przed jakimkolwiek rozpędem.
const STEP_TITLES = ['Kiedy', 'Gdzie', 'Dla kogo'] as const;
// Big per-step heading (direction A): the question the step answers.
const TYTULY_KROKOW = ['W co i kiedy gracie?', 'Gdzie gracie?', 'Dla kogo jest mecz?'] as const;

// Który krok pokazać, gdy walidacja na submit znajdzie błąd w polu spoza
// bieżącego kroku (np. brak lokalizacji albo zły numer BLIK, gdy organizator
// stoi już na kroku 3). Bez tego steppera scrollIntoView nie miał do czego
// skoczyć — błąd renderował się tylko wewnątrz aktywnego kroku.
//
// Mapa NIE nadążyła za zamianą kroków (termin przed lokalizacją) — wskazywała
// krok 1 dla lokalizacji i krok 2 dla daty, czyli dokładnie odwrotnie, więc
// stepper skakał na ekran BEZ podświetlonego pola.
//
// Numery biorą się z `KROK_KREATORA` (`lib/eventWizard.ts`), nie z literałów:
// ten sam rozjazd wyszedł po raz drugi w `lib/eventSummary.ts`, bo układ kroków
// był zapisany niezależnie w trzech miejscach. Tu mapujemy wyłącznie NAZWĘ POLA
// na grupę pól — sam układ mieszka w jednej stałej.
const STEP_OF_FIELD: Record<string, number> = {
  date: KROK_KREATORA.termin,
  blikPhone: KROK_KREATORA.koszt,
  costPln: KROK_KREATORA.koszt,
  cardDiscount: KROK_KREATORA.koszt,
  goalkeepers: KROK_KREATORA.bramkarze,
  location: KROK_KREATORA.lokalizacja,
};
function stepForErrors(errs: Record<string, string>): number {
  return Math.min(3, ...Object.keys(errs).map((k) => STEP_OF_FIELD[k] ?? 3));
}

/** Tomorrow as YYYY-MM-DD — the default match date; "today" usually means a rush.
 *  `jutroLokalnie()` (F-8, docs/faza1-organizator-plan.md), nie ręczne
 *  `toISOString().slice(0, 10)`: to drugie liczy w UTC, więc między północą
 *  a 1–2 w nocy czasu polskiego cofa się o dzień i pokazuje dzisiejszą datę. */
function tomorrowStr(): string {
  return jutroLokalnie();
}

const SPORTS = FOCUS_SPORTS;

const EMPTY_LOCATION: LocationResult = { venue: null, lat: null, lng: null, address: '' };

/**
 * Formularz logowania osadzony w bramie kreatora.
 *
 * Cel powrotu to BIEŻĄCY adres razem z zapytaniem (`?fieldId=`, `?group=`):
 * wejście „Zorganizuj tu mecz” ze strony boiska i „Stwórz mecz w grupie”
 * muszą po zalogowaniu wrócić do kreatora z boiskiem i grupą, a nie do gołego
 * /wydarzenia/nowe. Liczony po montażu, bo serwer nie zna `window`. Ten sam
 * adres dostaje logowanie Google i link z e-maila, więc każda droga logowania
 * kończy się w kreatorze. Logowanie hasłem zostaje na tej samej stronie:
 * po zmianie sesji brama sama ustępuje formularzowi.
 */
/** Choice screen of the gate (Lovable review 21.12, P5): why an account,
 *  then how. The benefits used to sit under the login form, off the first
 *  screen of a phone. */
const START_KREATORA = {
  tytul: 'Załóż mecz i wyślij link ekipie',
  opis: 'Konto jest po to, żeby mecz był Twój i żebyś mógł go potem zmienić. Zajmie chwilę.',
  korzysci: [
    'Znajomi zapisują się z linku, bez konta',
    'Bojo liczy miejsca, rezerwę i koszt boiska',
    'Za darmo',
  ],
};

function LogowanieWKreatorze() {
  const [cel, setCel] = useState<string | undefined>(undefined);
  useEffect(() => {
    setCel(`${window.location.pathname}${window.location.search}`);
  }, []);
  return (
    <div className="mt-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <AuthForm next={cel} powod="kreator" start={START_KREATORA} />
      </div>
      <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">
        Logując się akceptujesz{' '}
        <Link href="/regulamin" className="underline hover:text-slate-700">Regulamin</Link> i{' '}
        <Link href="/prywatnosc" className="underline hover:text-slate-700">Politykę prywatności</Link>.
      </p>
    </div>
  );
}

function NewEventForm() {
  const router = useRouter();
  // Krzyżyk w pasku kroków wraca tam, skąd organizator przyszedł (lista
  // meczów, ekipa, obiekt); szkic zostaje w localStorage i wraca przy
  // następnym wejściu do kreatora.
  const zamknijKreator = useWstecz('/mapa?gry=1');
  const searchParams = useSearchParams();
  const { user, loading, updateDisplayName } = useAuth();

  const [step, setStep] = useState(1);

  const [sport, setSport] = useState('piłka nożna');
  const [location, setLocation] = useState<LocationResult>(EMPTY_LOCATION);
  // Wybrane boisko odpadło, bo nie obsługuje nowo wybranego sportu — komunikat
  // znika, gdy organizator wskaże miejsce ponownie.
  const [sportZmienilMiejsce, setSportZmienilMiejsce] = useState(false);
  // Nazwa dla pinezki spoza katalogu. Bez niej mecz brał za nazwę pierwszy
  // segment adresu z Nominatim, a gdy reverse geocoding padł — same
  // współrzędne, czyli mecz „52.40123".
  const [nazwaWlasnaMiejsca, setNazwaWlasnaMiejsca] = useState('');

  const [date, setDate] = useState(tomorrowStr);
  const [time, setTime] = useState('18:00');
  // Match length instead of a free end-time picker — one obvious control,
  // the end time is derived from it.
  const [durationMin, setDurationMin] = useState(90);
  const [czasWlasny, setCzasWlasny] = useState(false);
  const [maxPlayers, setMaxPlayers] = useState(14);  // domyślny sport to piłka nożna
  const [maxPlayersTouched, setMaxPlayersTouched] = useState(false);
  // Próg „gra się odbędzie" (migracja 097). `null` = organizator go nie
  // ustawił — bez tego pola panel „Czy gramy?” nigdy się nie renderuje.
  const [minPlayers, setMinPlayers] = useState<number | null>(null);
  // `null`, nie `true`: patrz komentarz przy `validateGoalkeepers()`. Włączone
  // domyślnie rozbijało pulę miejsc na role bez wiedzy organizatora.
  // `false`, nie `null`. Stan „jeszcze nie zdecydowano” istniał, bo dawniej
  // rozróżnianie bramkarzy było domyślnie WŁĄCZONE po cichu — i organizator,
  // który tego nie zauważył, dostawał mecz z pulą rozbitą na role. Dziś to
  // widoczny przełącznik, domyślnie wyłączony, więc wyłączenie JEST decyzją
  // i nie ma czego wymuszać osobnym błędem.
  const [goalkeepersEnabled, setGoalkeepersEnabled] = useState<boolean | null>(false);
  const [reserveClaimMinutes, setReserveClaimMinutes] = useState(DOMYSLNE_MINUTY_REZERWY);
  // DOMYŚLNIE WŁĄCZONA w kreatorze — decyzja właściciela z 2026-12-20
  // (audyt Lovable C8). Od 2026-12-04 startowała wyłączona i schowana
  // w „Więcej ustawień”, więc przy komplecie zapisy po prostu się zamykały,
  // a organizator dowiadywał się o rezerwie dopiero wtedy, gdy ktoś pytał,
  // czy może się dopisać. Kolumna w bazie, edycja i mapper miały `true`
  // od początku. Włączona rezerwa sama rozwija „Więcej ustawień”, więc
  // widać ją na ostatnim kroku, a pod licznikiem miejsc stoi zdanie o niej.
  const [reserveEnabled, setReserveEnabled] = useState(true);
  // „Więcej ustawień” (reserve list, goalkeepers) folded at the end of step 3.
  const [wiecejUstawien, setWiecejUstawien] = useState(false);
  // Tryb miejsc dla bramkarzy (migracja `077`). Wartość ma znaczenie tylko
  // wtedy, gdy `goalkeepersEnabled` jest włączone.
  const [slotyZarezerwowane, setSlotyZarezerwowane] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [requireApproval, setRequireApproval] = useState(false);
  const [requirePhone, setRequirePhone] = useState(false);
  const [organizerParticipates, setOrganizerParticipates] = useState(true);
  const [organizerRole, setOrganizerRole] = useState<'field' | 'gk'>('field');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Szkic — patrz efekty niżej (po ?group=/?fieldId=). `hydrated` jest stanem,
  // nie refem: dzięki temu odtworzenie i przełączenie na "gotowe do zapisu"
  // trafiają do tego samego renderu (React batchuje setState w efekcie), więc
  // efekt zapisujący nie zdąży nadpisać świeżo wczytanego szkicu domyślnymi
  // wartościami z pierwszego, jeszcze nieodtworzonego renderu.
  const [hydrated, setHydrated] = useState(false);
  const [draftRestoredAt, setDraftRestoredAt] = useState<number | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  // Efekt zapisujący szkic (patrz niżej) odpala się też przy pierwszym
  // renderze po hydratacji — bez tego guarda zapisywał czyste wartości
  // domyślne, zanim użytkownik cokolwiek zmienił, i kolejne wejście na tę
  // stronę pokazywało baner "Wróciliśmy do Twojego szkicu" mimo braku
  // realnej edycji.
  const isFirstSave = useRef(true);

  const [costPln, setCostPln] = useState('');

  // „Mecz płatny" nie jest osobnym polem w bazie — koszt większy od zera JEST

  // tą informacją. Stan przełącznika trzymamy jednak osobno, bo między

  // włączeniem a wpisaniem kwoty jest moment, w którym pole stoi puste,

  // a sekcja ma już być otwarta. Odtworzenie szkicu czyta z kwoty.

  const [platny, setPlatny] = useState(false);

  // Okno „tak zobaczą to gracze" przed publikacją. Mecz jest widoczny
  // natychmiast po utworzeniu i od razu idzie linkiem do ekipy — a formularz
  // pokazuje POLA, nie WYNIK. Ostatni ekran pokazuje wynik.
  const [podgladOtwarty, setPodgladOtwarty] = useState(false);
  // Tryb wpisywania kosztu. W bazie i tak ląduje kwota od osoby — to tylko
  // wybór, którą liczbę organizator ma pod ręką. Domyślnie "za obiekt", bo
  // organizator zwykle najpierw zna cenę wynajmu, nie cenę per os.
  const [kosztZaObiekt, setKosztZaObiekt] = useState(true);
  const [kosztObiektuPln, setKosztObiektuPln] = useState('');
  const [acceptedPaymentMethods, setAcceptedPaymentMethods] = useState<PaymentMethod[]>([]);
  const [blikPhone, setBlikPhone] = useState('');
  const [cardDiscountEnabled, setCardDiscountEnabled] = useState(false);
  const [cardDiscountPln, setCardDiscountPln] = useState('');
  const [acceptedSportsCards, setAcceptedSportsCards] = useState<SportsCardProvider[]>([]);
  const [sportsCardOtherName, setSportsCardOtherName] = useState('');
  // Opis jest za przełącznikiem (domyślnie wyłączony) — pole tekstowe samo
  // w sobie sugerowało, że trzeba je wypełnić.

  // Cena od osoby jest pochodną kosztu obiektu i liczby miejsc. Licząc to
  // tylko w onChange inputu (jak poprzednio) cena zostawała nieaktualna, gdy
  // organizator poprawił skład PO wpisaniu kwoty — a to teraz domyślna
  // ścieżka wpisywania (kosztZaObiekt = true).
  useEffect(() => {
    if (!kosztZaObiekt) return;
    const calosc = parseFloat(kosztObiektuPln || '0');
    setCostPln(calosc > 0 && maxPlayers > 0
      ? (Math.round((calosc / maxPlayers) * 100) / 100).toFixed(2)
      : '');
  }, [kosztZaObiekt, kosztObiektuPln, maxPlayers]);

  // Płatny mecz bez ANI JEDNEJ metody płatności przechodził walidację:
  // `validatePayments` sprawdza tylko numer BLIK i wysokość zniżki, a chipsy
  // startują puste. Gracz widział cenę i nie wiedział, jak ją uregulować.
  // Gotówka jest sensownym domyślnym wyborem — i jednorazowym: `useRef`
  // pilnuje, żeby świadome odznaczenie wszystkiego nie zostało nadpisane.
  const domyslnaMetodaUstawiona = useRef(false);
  useEffect(() => {
    if (domyslnaMetodaUstawiona.current) return;
    if (!(parseFloat(costPln || '0') > 0)) return;
    domyslnaMetodaUstawiona.current = true;
    setAcceptedPaymentMethods((cur) => (cur.length ? cur : ['gotowka']));
  }, [costPln]);

  // Attach the new event to a group when arriving via ?group=
  const groupId = searchParams.get('group') || undefined;
  const preFieldId = searchParams.get('fieldId');
  // Preselect sport when arriving from /[sport]/[miasto] via ?sport=<slug>.
  const preSport = searchParams.get('sport');
  const [groupName, setGroupName] = useState<string | null>(null);
  const [groupMemberCount, setGroupMemberCount] = useState<number | undefined>(undefined);
  // Ekipa meczu — wejście `?group=` tylko ją preselekcjonuje; od kroku 3 da się
  // ją wybrać albo zdjąć ręcznie, więc to musi być stan, nie sam parametr URL.
  const [grupaId, setGrupaId] = useState<string | undefined>(groupId);
  const [wyborGrupyOtwarty, setWyborGrupyOtwarty] = useState(false);
  useEffect(() => {
    if (!groupId) return;
    import('@/lib/groups').then(({ getGroup }) =>
      getGroup(groupId).then((g) => {
        if (!g) return;
        setGroupName(g.name);
        setGroupMemberCount(g.memberCount);
        if (g.sport) setSport(g.sport);
        // Prefill the group's home venue (unless a field was passed explicitly).
        if (g.fieldId && !preFieldId) {
          getField(g.fieldId)
            .then((f) => setLocation((cur) => cur.venue || cur.lat !== null ? cur : { venue: f, lat: f.lat, lng: f.lng, address: f.address }))
            .catch(() => {});
        }
      }).catch(() => {}),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  // Pre-select field from URL ?fieldId=
  useEffect(() => {
    if (!preFieldId || location.venue) return;
    getField(preFieldId)
      .then((f) => setLocation({ venue: f, lat: f.lat, lng: f.lng, address: f.address }))
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preFieldId]);

  // Preselect sport from URL ?sport=<slug> (arriving from /[sport]/[miasto]).
  // `selectSport` is defined further down in this component but the effect
  // callback only runs after render commits, once the closure is populated.
  useEffect(() => {
    if (!preSport) return;
    const db = FOCUS_SPORT_BY_SLUG[preSport];
    if (db) selectSport(db);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preSport]);

  // Nazwa ekipy dla wyboru, który nie przyszedł z `?group=` — czyli po
  // odtworzeniu szkicu albo po wskazaniu ekipy w dialogu, gdy strona zdążyła
  // się przeładować. Bez tego wiersz w kroku 3 pokazywałby sam placeholder.
  useEffect(() => {
    if (!grupaId || groupName) return;
    import('@/lib/groups').then(({ getGroup }) =>
      getGroup(grupaId).then((g) => { if (g) { setGroupName(g.name); setGroupMemberCount(g.memberCount); } }).catch(() => {}),
    );
  }, [grupaId, groupName]);

  // Ostatnio użyte boisko — PROPOZYCJA, nie autowybór. Miejsce meczu wstawione
  // po cichu to najgorsza pomyłka do przeoczenia, więc kosztuje jedno
  // dotknięcie. Nie pokazujemy przy wejściu z `?group=`/`?fieldId=` — te mają
  // własny prefill i konkurowałyby o to samo pole.
  const [ostatnieBoiska, setOstatnieBoiska] = useState<OstatnieBoisko[]>([]);
  useEffect(() => {
    if (groupId || preFieldId) return;
    setOstatnieBoiska(wczytajOstatnieBoiska());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Krok 2 zaczyna od listy (przegląd Lovable 21.12, P4); mapa po
  // „Nie ma na liście? Wskaż na mapie”.
  const [trybMiejsca, setTrybMiejsca] = useState<'lista' | 'mapa'>('lista');

  const uzyjOstatniego = (b: OstatnieBoisko) => {
    // Dociągamy pełny wiersz boiska, żeby karta pod mapą miała komplet danych
    // (tak samo jak prefill z `?fieldId=`). Gdy się nie uda, zostają
    // współrzędne i adres, mecz nadal da się utworzyć.
    setLocation({ venue: null, lat: b.lat, lng: b.lng, address: b.address });
    setFieldErrors((f) => ({ ...f, location: '' }));
    getField(b.id)
      .then((f) => setLocation({ venue: f, lat: f.lat, lng: f.lng, address: f.address }))
      .catch(() => { /* coordinates and address already set */ });
  };

  // Odtwarzanie szkicu — raz, przy montowaniu. Pomijamy całkowicie przy
  // wejściu z ?group= albo ?fieldId=: te parametry mają własne efekty prefill
  // wyżej, a kolizja dwóch źródeł prawdy o lokalizacji byłaby nie do
  // przewidzenia. Wejście z linku obiektu/grupy to świadomy start od nowa.
  useEffect(() => {
    if (!groupId && !preFieldId) {
      const draft = loadEventDraft();
      if (draft) {
        const v = draft.values;
        setSport(v.sport);
        setLocation(v.location);
        setNazwaWlasnaMiejsca(v.nazwaWlasnaMiejsca ?? '');
        // Szkic sprzed 11h nie może wracać z datą, która blokuje krok 2.
        setDate(isPast(v.date, v.time) ? tomorrowStr() : v.date);
        setTime(v.time);
        setDurationMin(v.durationMin);
        setCzasWlasny(v.czasWlasny);
        setMaxPlayers(v.maxPlayers);
        setMaxPlayersTouched(v.maxPlayersTouched);
        setMinPlayers(v.minPlayers ?? null);
        // `?? false`, nie goła wartość ze szkicu. Szkice zapisane ZANIM
        // przełącznik „Bramkarze osobno" stał się widoczny niosą `null`, czyli
        // „jeszcze nie zdecydowano" — a `validateGoalkeepers()` blokuje na tym
        // krok 1. Przy wyłączonym przełączniku `UstawieniaBramkarzy` nie są
        // zamontowane, więc błąd nie miał się gdzie pokazać: „Dalej" po prostu
        // nic nie robiło. Zgłoszone wprost („jak nie włączę toggle
        // z bramkarzami, to wewnątrz jest ukryty błąd").
        setGoalkeepersEnabled(v.goalkeepersEnabled ?? false);
        setSlotyZarezerwowane(v.slotyZarezerwowane ?? true);
        setReserveClaimMinutes(v.reserveClaimMinutes);
        setReserveEnabled(v.reserveEnabled ?? true);
        setTitle(v.title);
        setDescription(v.description);
        setVisibility(v.visibility);
        setRequireApproval(v.requireApproval);
        setRequirePhone(v.requirePhone ?? false);
        setOrganizerParticipates(v.organizerParticipates);
        setOrganizerRole(v.organizerRole);
        setCostPln(v.costPln);
        // Przełącznik „Mecz płatny” wynika z zapisanej kwoty — nie ma własnego
        // pola w szkicu, więc nie może się z nią rozjechać.
        setPlatny(parseFloat(v.costPln || '0') > 0);
        setKosztZaObiekt(v.kosztZaObiekt);
        setKosztObiektuPln(v.kosztObiektuPln);
        setAcceptedPaymentMethods(v.acceptedPaymentMethods);
        // Szkic płatnego meczu niesie już decyzję organizatora o metodach —
        // także tę, żeby nie wybrać żadnej. Domyślna „Gotówka" nie ma prawa
        // jej nadpisać po odtworzeniu.
        if (parseFloat(v.costPln || '0') > 0) domyslnaMetodaUstawiona.current = true;
        setBlikPhone(v.blikPhone);
        setCardDiscountEnabled(v.cardDiscountEnabled);
        setCardDiscountPln(v.cardDiscountPln);
        setAcceptedSportsCards(v.acceptedSportsCards);
        setSportsCardOtherName(v.sportsCardOtherName);
        // Nazwę ekipy dociąga efekt po `grupaId` — w szkicu trzymamy samo id,
        // żeby nie zapisywać danych, które mogły się w międzyczasie zmienić.
        setGrupaId(v.grupaId);
        setStep(draft.step);
        setDraftRestoredAt(draft.ts);
      }
    }
    setHydrated(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Zapis szkicu — dopiero PO próbie odtworzenia (inaczej domyślny stan
  // początkowy nadpisałby zapisany szkic w pierwszym renderze) i nigdy
  // w trakcie wysyłania formularza.
  useEffect(() => {
    if (!hydrated || submitting) return;
    if (isFirstSave.current) { isFirstSave.current = false; return; }
    saveEventDraft(step, {
      sport, location, nazwaWlasnaMiejsca,
      date, time, durationMin, czasWlasny, maxPlayers, maxPlayersTouched, minPlayers,
      goalkeepersEnabled, slotyZarezerwowane, reserveClaimMinutes, reserveEnabled, title, description, visibility,
      requireApproval, requirePhone, organizerParticipates, organizerRole, costPln, kosztZaObiekt, kosztObiektuPln,
      acceptedPaymentMethods, blikPhone, cardDiscountEnabled, cardDiscountPln, acceptedSportsCards,
      sportsCardOtherName, grupaId,
    });
  }, [
    hydrated, submitting, step, sport, location, nazwaWlasnaMiejsca,
    date, time, durationMin, czasWlasny, maxPlayers,
    maxPlayersTouched, minPlayers, goalkeepersEnabled, slotyZarezerwowane, reserveClaimMinutes, reserveEnabled, title, description,
    visibility, requireApproval, requirePhone, organizerParticipates, organizerRole, costPln, kosztZaObiekt,
    kosztObiektuPln, acceptedPaymentMethods, blikPhone, cardDiscountEnabled, cardDiscountPln,
    acceptedSportsCards, sportsCardOtherName, grupaId,
  ]);

  /** "Zacznij od nowa" — czyści szkic i wraca formularz do stanu początkowego. */
  const resetWizard = () => {
    clearEventDraft();
    setStep(1);
    setSport('piłka nożna');
    setLocation(EMPTY_LOCATION);
    setNazwaWlasnaMiejsca('');
    setSportZmienilMiejsce(false);
    setDate(tomorrowStr());
    setTime('18:00');
    setDurationMin(90);
    setCzasWlasny(false);
    setMaxPlayers(14);
    setMaxPlayersTouched(false);
    setMinPlayers(null);
    // `false`, nie `null` — tyle wynosi stan startowy kreatora. `null` znaczy
    // „jeszcze nie zdecydowano" i był resztką po usuniętym `validateGoalkeepers()`;
    // po „Zacznij od nowa" formularz musi wyglądać dokładnie jak świeżo otwarty.
    setGoalkeepersEnabled(false);
    setSlotyZarezerwowane(true);
    // Dwa przełączniki, które „Zacznij od nowa" dotąd POMIJAŁO — a oba widać na
    // kroku 1. `platny` zostawał włączony z wyczyszczoną kwotą, więc „Dalej"
    // natychmiast blokowało się błędem o brakującej kwocie o cenie, której
    // organizator nigdy nie wpisał. `reserveEnabled` zostawał po poprzednim
    // meczu, więc „od nowa" nie znaczyło „od domyślnych".
    setPlatny(false);
    setReserveEnabled(true);
    setReserveClaimMinutes(DOMYSLNE_MINUTY_REZERWY);
    setTitle('');
    setDescription('');
    setVisibility('private');
    setRequireApproval(false);
    setOrganizerParticipates(true);
    setOrganizerRole('field');
    setCostPln('');
    setKosztZaObiekt(true);
    setKosztObiektuPln('');
    setAcceptedPaymentMethods([]);
    setBlikPhone('');
    setCardDiscountEnabled(false);
    setCardDiscountPln('');
    setAcceptedSportsCards([]);
    setSportsCardOtherName('');
    // Regresja O-12: bez resetu tego refa płatny mecz po „Zacznij od nowa"
    // przestawał auto-wybierać „Gotówka" jako domyślną metodę płatności.
    domyslnaMetodaUstawiona.current = false;
    // Wejście z `?group=` zostaje — „Zacznij od nowa" czyści szkic, a nie
    // kontekst, z którego organizator tu przyszedł.
    setGrupaId(groupId);
    if (!groupId) setGroupName(null);
    setFieldErrors({});
    setError(null);
    setDraftRestoredAt(null);
    setZOgloszenia(null);
  };

  // Mecz z „Zapytaj Bojo” (karta ogłoszenia albo rozmowa). Wpisujemy tylko to,
  // co było w tekście; reszta zostaje, jak była. Publikuje zawsze człowiek.
  const zAsystenta = useMeczDoKreatora();
  const [zOgloszenia, setZOgloszenia] = useState<{ miejsce?: string; brakuje: string[] } | null>(null);
  useEffect(() => {
    // Po odtworzeniu szkicu, inaczej szkic nadpisałby świeżo wpisane pola.
    if (!zAsystenta || !hydrated || !user) return;
    const { mecz: m, boisko } = zAsystenta;
    odebranoWKreatorze();

    if (m.sport) setSport(m.sport);
    if (m.gracze) { setMaxPlayers(m.gracze); setMaxPlayersTouched(true); }
    else if (m.sport && !maxPlayersTouched) setMaxPlayers(sportDefaultPlayers(m.sport));
    if (m.data) setDate(m.data);
    if (m.godzina) setTime(m.godzina);
    if (m.czasMin) { setDurationMin(m.czasMin); setCzasWlasny(!CZASY_GRY.includes(m.czasMin)); }

    if (boisko) setLocation({ venue: boisko, lat: boisko.lat, lng: boisko.lng, address: boisko.address });
    // Boisko ze szkicu nie może zostać pod ogłoszeniem o innym miejscu.
    else if (m.miejsce) { setLocation(EMPTY_LOCATION); setTrybMiejsca('lista'); }
    setSportZmienilMiejsce(false);

    if (m.cenaOdOsobyZl || m.kosztObiektuZl) {
      setPlatny(true);
      setKosztZaObiekt(!m.cenaOdOsobyZl);
      setKosztObiektuPln(m.cenaOdOsobyZl ? '' : String(m.kosztObiektuZl));
      if (m.cenaOdOsobyZl) setCostPln(String(m.cenaOdOsobyZl));
      const metody = m.blik && !m.metody?.includes('blik') ? [...(m.metody ?? []), 'blik' as const] : m.metody;
      if (metody) { domyslnaMetodaUstawiona.current = true; setAcceptedPaymentMethods(metody); }
      if (m.blik) setBlikPhone(m.blik);
    }
    if (m.tytul) setTitle(m.tytul);
    if (m.opis) setDescription(m.opis);
    if (m.publiczny !== undefined) setVisibility(m.publiczny ? 'public' : 'private');
    if (m.akceptacja !== undefined) setRequireApproval(m.akceptacja);
    if (m.organizatorGra !== undefined) setOrganizerParticipates(m.organizatorGra);

    setFieldErrors({});
    setBannerDismissed(true);
    setStep(1);
    window.scrollTo(0, 0);
    setZOgloszenia({
      miejsce: boisko ? undefined : m.miejsce,
      brakuje: [!m.data && 'dnia', !m.godzina && 'godziny', !boisko && !m.miejsce && 'miejsca'].filter((x): x is string => !!x),
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zAsystenta, hydrated, user]);

  if (!loading && !user) {
    return (
      <div className="min-h-screen flex flex-col bg-canvas">
        <Header />
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-8">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink">
            Zorganizuj mecz
          </h1>

          {/* Formularz logowania od razu na miejscu (2026-12-07, zgłoszenie
              właściciela po audycie: „po co klikać”). Wcześniej stała tu karta
              z przyciskiem „Zaloguj się i kontynuuj”, który dopiero przenosił
              na /logowanie, czyli jedno dotknięcie i jedno ładowanie strony
              więcej na drodze organizatora do pierwszego meczu. Korzyści idą
              POD formularz: na telefonie lista nad nim spychała pola logowania
              poza pierwszy ekran. */}
          <LogowanieWKreatorze />

          {/* The three benefits moved into the choice screen above
              (`START_KREATORA`, Lovable review 21.12, P5). */}

          {/* Preview kreatora — prawdziwe etykiety i emoji sportów zamiast
              generycznych szarych belek, żeby faktycznie było widać, co jest
              pod blurem. */}
          {/* Nazwy kroków biorą się z tej samej stałej, z której bierze je kreator
              (`STEP_TITLES`) — pilnuje tego `bramaKreatora.test.tsx`, żeby brama
              nie zaczęła znowu obiecywać czegoś innego niż formularz. */}
          <p className="mt-8 text-center text-xs font-medium text-slate-500">
            Trzy kroki: {STEP_TITLES.map((t, i) => (
              <span key={t}>
                {i > 0 && <span className="text-slate-300"> · </span>}
                <span className="font-semibold text-slate-600">{t}</span>
              </span>
            ))}
          </p>
          <div className="relative mt-3 rounded-2xl border border-slate-200 bg-white overflow-hidden select-none pointer-events-none" aria-hidden="true">
            <div className="p-5 space-y-4 blur-[1.5px] opacity-90">
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">Sport</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {FOCUS_SPORTS.map((s, i) => (
                    <div
                      key={s}
                      className={[
                        'flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium',
                        i === 0
                          ? 'border-primary-700 bg-primary-700 text-white'
                          : 'border-slate-200 text-slate-600',
                      ].join(' ')}
                    >
                      <span>{sportEmoji(s)}</span>
                      <span>{sportLabel(s)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Podgląd musi pokazywać KROK PIERWSZY, a nie dowolny zlepek pól.
                  Do 2026-09-03 stała tu Lokalizacja z mapką — czyli krok DRUGI —
                  i nie było ani liczby miejsc, ani przełączników. Brama obiecywała
                  inny kreator, niż organizator dostawał zaraz po zalogowaniu. */}
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">Termin</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-500">Data meczu</div>
                  <div className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-500">18:00</div>
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">Ilu nas gra</p>
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-400">−</div>
                  <div className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-semibold text-slate-700">14</div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-400">+</div>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">Lista rezerwowa</p>
                  <p className="text-xs text-slate-500">Przy komplecie kolejni czekają w kolejce.</p>
                </div>
                <div className="h-5 w-9 shrink-0 rounded-full bg-primary-600" />
              </div>

              <div className="flex h-11 items-center justify-center rounded-xl bg-primary-700 text-sm font-semibold text-white">
                Dalej →
              </div>
            </div>
            <div className="absolute inset-0 bg-gradient-to-b from-white/0 via-white/40 to-white/90" />
            <p className="absolute bottom-3 inset-x-0 text-center text-xs text-slate-500 font-medium">
              ↑ tak wygląda kreator po zalogowaniu
            </p>
          </div>
        </main>
      </div>
    );
  }

  /**
   * Enter w polu tekstowym wysyła formularz — przeglądarka robi to sama, gdy
   * formularz ma przycisk `type="submit"`. Na kroku 3 są pola „Tytuł" i „Opis"
   * ORAZ „Opublikuj mecz", więc Enter po wpisaniu tytułu publikował mecz
   * natychmiast, bez pytania. Z perspektywy organizatora wyglądało to tak,
   * jakby kreator sam przeskoczył dalej.
   *
   * Blokujemy tylko pola jednoliniowe: w `<textarea>` Enter ma robić nową
   * linię, a przyciski muszą działać z klawiatury (dostępność).
   */
  const blokujEnter = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter') return;
    const el = e.target as HTMLElement;
    if (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'submit') {
      e.preventDefault();
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!user) return;
    // Druga linia obrony: publikuje wyłącznie krok 3. Gdyby jakakolwiek inna
    // droga wywołała submit, mecz nie powstanie przypadkiem.
    if (step !== 3) return;

    const errs: Record<string, string> = {
      ...validateStep1(location),
      ...validateStep2(date, time),
      ...validatePayments({ costPln, acceptedPaymentMethods, blikPhone, cardDiscountEnabled, cardDiscountPln, platny }),
    };
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setPodgladOtwarty(false);
      setStep(stepForErrors(errs));
      // scroll to first error
      setTimeout(() => document.querySelector('[data-field-error]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      return;
    }
    const endTime = addMinutes(time, durationMin);

    // Nazwa własna wpisana przez organizatora bije pierwszy sensowny segment
    // adresu z Nominatim. `nazwaZAdresu()` pomija numer domu (bywał nim sam
    // pierwszy segment — mecz miał wtedy „GDZIE: 19C", zgłoszone wprost)
    // i bierze pierwszy segment, który realnie nazywa miejsce — zwykle ulicę.
    const fieldName = location.venue
      ? location.venue.name
      : (nazwaWlasnaMiejsca.trim()
        || nazwaZAdresu(location.address)
        || 'Nieznana lokalizacja');
    // Reguła w `lib/eventWizard.ts` — patrz `czyMeczPlatny()` po uzasadnienie,
    // dlaczego sam dodatni `costPln` tu nie wystarcza.
    const hasCost = czyMeczPlatny(platny, costPln);

    setSubmitting(true);
    setError(null);
    try {
      const id = await createEvent(
        {
          sport,
          fieldId: location.venue?.id,
          fieldName,
          lat: location.lat ?? undefined,
          lng: location.lng ?? undefined,
          customLocationName: location.venue ? undefined : fieldName,
          customAddress: location.venue ? undefined : location.address || undefined,
          title: title || undefined,
          description: description.trim() || undefined,
          date,
          time,
          endTime: endTime ?? undefined,
          maxPlayers,
          minPlayers: minPlayers ?? undefined,
          maxGoalkeepers: 2,
          goalkeepersEnabled: GK_SPORTS.includes(sport) ? (goalkeepersEnabled ?? false) : false,
          goalkeeperSlotsReserved: slotyZarezerwowane,
          reserveClaimMinutes,
          reserveEnabled,
          visibility,
          // No "advanced" section: paid match tracks payments and shows the
          // status to players; attendance is always on. One decision fewer.
          teamMode: 'brak',
          trackPayments: hasCost,
          showPaymentStatus: hasCost,
          trackResults: true,
          // Przez `hasCost`, nie wprost z `costPln`: inaczej mecz z wyłączonym
          // przełącznikiem „Mecz płatny" jechał do bazy z ceną, a bez metod
          // płatności (te już były za `hasCost`). Gracz widział kwotę i nie miał
          // jak jej uregulować — ten sam objaw co `O-12`, innymi drzwiami.
          costGrosze: hasCost ? Math.round(parseFloat(costPln || '0') * 100) : 0,
          acceptedPaymentMethods: hasCost ? acceptedPaymentMethods : [],
          blikPhone: hasCost && acceptedPaymentMethods.includes('blik') ? blikPhone : undefined,
          acceptedSportsCards: hasCost && cardDiscountEnabled ? acceptedSportsCards : [],
          sportsCardDiscountGrosze: hasCost && cardDiscountEnabled && cardDiscountPln
            ? Math.round(parseFloat(cardDiscountPln) * 100)
            : null,
          sportsCardOtherName: hasCost && cardDiscountEnabled && acceptedSportsCards.includes('inne')
            ? sportsCardOtherName
            : undefined,
          requireApproval,
          requirePhone,
          groupId: grupaId,
        },
        user.id,
        displayName(user),
        organizerParticipates,
        organizerParticipates && GK_SPORTS.includes(sport) && !!goalkeepersEnabled && organizerRole === 'gk',
      );
      // Zapis PRZED czyszczeniem szkicu — po `clearEventDraft()` nie ma już
      // czego zapamiętać. Tylko boiska z katalogu: pinezka postawiona ręcznie
      // nie ma `id`, więc nie dałoby się jej później odtworzyć.
      if (location.venue) {
        zapiszOstatnieBoisko({
          id: location.venue.id,
          name: location.venue.name,
          lat: location.venue.lat,
          lng: location.venue.lng,
          address: location.venue.address,
        });
      }

      clearEventDraft();
      // `?utworzono=1` włącza na stronie meczu panel „Mecz gotowy — wyślij link".
      // Strona sama zdejmuje ten parametr z adresu zaraz po odczycie, więc nie
      // trafi do linku, który organizator za chwilę wyśle ekipie.
      router.push(`/wydarzenia/${id}?utworzono=1`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się utworzyć wydarzenia');
      setPodgladOtwarty(false);
      setSubmitting(false);
    }
  };

  // Domyślny skład per sport — tyle, ile realnie schodzi na amatorskim meczu
  // w Polsce, żeby stepper był poprawką, a nie obowiązkowym krokiem.
  // Stosowane tylko dopóki organizator sam nie ruszy licznika.
  const SPORT_PLAYERS: Record<string, number> = {
    'piłka nożna': 14,          // 7v7 — format orlika
    futsal: 10,                 // 5v5
    siatkówka: 12,              // 6v6
    'siatkówka plażowa': 4,     // 2v2
    koszykówka: 10,             // 5v5
    'piłka ręczna': 14,         // 7v7
  };
  const sportDefaultPlayers = (s: string) => SPORT_PLAYERS[s] ?? 10;
  const selectSport = (s: string) => {
    setSport(s);
    if (!maxPlayersTouched) setMaxPlayers(sportDefaultPlayers(s));
    if (location.venue && !location.venue.sport.includes(s)) {
      // Kasowanie wybranego boiska po cichu wyglądało jak zgubienie danych:
      // organizator wracał na krok 1 i zastawał pustą mapę bez wyjaśnienia.
      setLocation(EMPTY_LOCATION);
      setSportZmienilMiejsce(true);
    }
  };

  const inputCls =
    'w-full bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent';

  /**
   * Handles both "Dalej" and clicking a step number directly. Going back is
   * always allowed without validation. Going forward validates every step
   * between the current one and the target, stopping (and showing the same
   * inline error as today) at the first one that blocks — so jumping from
   * step 1 straight to step 3 behaves exactly like clicking "Dalej" twice.
   */
  const attemptGoToStep = (target: number) => {
    if (target === step) return;

    if (target < step) {
      setFieldErrors({});
      setStep(target);
      track('wizard_step', { krok: target, kierunek: 'wstecz' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    for (let s = step; s < target; s++) {
      const errs = validateStep(s, {
        location, date, time, costPln, acceptedPaymentMethods, blikPhone, cardDiscountEnabled, cardDiscountPln, platny,
      });
      if (Object.keys(errs).length > 0) {
        setFieldErrors(errs);
        setStep(s);
        setTimeout(() => document.querySelector('[data-field-error]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
        return;
      }
    }
    setFieldErrors({});
    setStep(target);
    // POMIAR LEJKA, nie telemetria dla samej telemetrii: bez tego nie wiadomo,
    // na którym kroku kończy się obiecane „dwie minuty”, a kolejność
    // kolejnych poprawek zostaje sądem zamiast pomiarem (patrz
    // docs/przeplyw-organizatora.md, „Czego ten audyt nie sprawdził”).
    // `track()` jest fire-and-forget i łyka własne błędy — nie może zatrzymać
    // przejścia na kolejny krok.
    track('wizard_step', { krok: target, kierunek: 'dalej' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <HideBottomNav />
      <Header />

      {/* Step indicator — sticky under the header. Numbers are clickable:
          jumping ahead runs the same validation as "Dalej" and stops on the
          first step that blocks. */}
      {/* top-0 na mobile: od 2026-12-04 zalogowany nie ma tam paska Header
          (kreator wymaga konta), więc wskaźnik kroków przykleja się do góry. */}
      <div className="sticky top-0 z-[900] bg-canvas md:top-16">
        {/* Direction A (2026-12-04): three progress bars and "n z 3", as on
            the mockup. Each bar stays a button with a 44 px tap target. */}
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4">
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => attemptGoToStep(n)}
              aria-current={n === step ? 'step' : undefined}
              aria-label={`Krok ${n}: ${STEP_TITLES[n - 1]}`}
              className="flex h-11 flex-1 items-center rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <span className={clsx('h-1 w-full rounded-full transition-colors', n <= step ? 'bg-accent-500' : 'bg-slate-700')} />
            </button>
          ))}
          <span className="ml-2 shrink-0 text-sm font-semibold tabular-nums text-slate-400">{step} z 3</span>
          {/* Close (from master #533): leaves the wizard the way back. */}
          <button
            type="button"
            onClick={zamknijKreator}
            aria-label="Zamknij tworzenie meczu"
            data-zamknij-kreator
            className="ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* pb-0: pasek akcji jest sticky bottom-0 i sam dodaje swój padding
          (linia niżej z env(safe-area-inset-bottom)) — dawny `py-8` zostawiał
          pod nim dodatkowe 32 px pustego tła. */}
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 pt-5 pb-0">
        {/* Pasek z grupą znika na kroku 3 — tam stoi pełny wybór grupy
            („Mecz w ramach grupy" z przyciskiem Zmień), więc pasek mówił
            dokładnie to samo dwa razy, jeden pod drugim. Na krokach 1–2 zostaje:
            tam nic innego o grupie nie informuje. */}
        {groupName && step < 3 && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-primary-200 bg-primary-50 px-4 py-2.5 text-sm text-primary-800">
            <Users className="w-4 h-4 shrink-0" />
            Mecz w ekipie <span className="font-semibold">{groupName}</span>
          </div>
        )}

        {draftRestoredAt && !bannerDismissed && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
            <div className="flex items-start gap-3">
              <p className="min-w-0 flex-1">
                Wróciliśmy do Twojego szkicu ({draftAgeLabel(draftRestoredAt)}).
              </p>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Zamknij"
                className="shrink-0 rounded-lg p-1 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={resetWizard}
              className="mt-2 inline-flex items-center rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              Zacznij od nowa
            </button>
          </div>
        )}

        {zOgloszenia && (
          <div className="mb-5 space-y-3 rounded-2xl border border-accent-500/50 bg-slate-800 px-4 py-3" data-z-ogloszenia>
            <div className="flex items-start gap-3">
              <p className="min-w-0 flex-1 text-sm text-slate-700">
                Wypełnione z ogłoszenia. Zmień, co chcesz.
                {zOgloszenia.brakuje.length > 0 && (
                  <span className="mt-1 block font-semibold text-white">Nie znalazłem w nim: {zOgloszenia.brakuje.join(', ')}. Sprawdź te pola.</span>
                )}
              </p>
              <button type="button" onClick={() => setZOgloszenia(null)} aria-label="Zamknij informację o ogłoszeniu" className="-mr-2 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center text-slate-500 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            {zOgloszenia.miejsce && !location.venue && location.lat === null && (
              <WyborBoiska
                fraza={zOgloszenia.miejsce}
                sport={sport}
                onWybierz={(f) => {
                  setLocation({ venue: f, lat: f.lat, lng: f.lng, address: f.address });
                  setFieldErrors((fe) => ({ ...fe, location: '' }));
                }}
              />
            )}
            {location.venue && <p className="truncate text-sm font-semibold text-white">Miejsce: {location.venue.name}</p>}
          </div>
        )}

        {/* Mecz | Turniej only on the first step and without a squad picked
            in advance: a squad's match is never a tournament. */}
        {SHOW_TURNIEJE && step === 1 && !groupId && <PrzelacznikTworzenia aktywny="mecz" />}
        <h1 className="mb-6 font-display text-[36px] font-extrabold leading-none tracking-[-0.02em] text-white">
          {TYTULY_KROKOW[step - 1]}
        </h1>

        {step === 1 && !zOgloszenia && <KartaOgloszenia />}

        <form onSubmit={handleSubmit} onKeyDown={blokujEnter} className="space-y-5">

          {/* ── STEP 1 ── */}
          {step === 1 && (
            <>
              {/* Sport — one scrollable row of chips plus a compact dropdown,
                  so "Dalej" stays above the fold on a phone. */}
              <div className="flex items-center gap-2">
                {/* Right edge fades out: a chip cut by a hard edge looked like the end of the
                    list, so nobody scrolled to the rest of the sports. */}
                <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 -mb-1 pr-6 [mask-image:linear-gradient(to_right,#000_calc(100%-32px),transparent)] [-webkit-overflow-scrolling:touch] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {SPORTS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => selectSport(s)}
                      className={[
                        'flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[14px] border-2 px-4 text-[15px] font-semibold transition-colors',
                        sport === s
                          ? 'border-accent-500 bg-slate-800 text-white'
                          : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-[#2c6a49]',
                      ].join(' ')}
                    >
                      <span>{sportEmoji(s)}</span>
                      <span>{sportLabel(s)}</span>
                    </button>
                  ))}
                </div>
                {/* Native select disguised as a small button — opens the system
                    picker, useful when the wanted sport is scrolled out of view. */}
                <div className="relative shrink-0">
                  <div className="flex h-12 w-12 items-center justify-center rounded-[14px] border-2 border-slate-700 bg-slate-800 text-slate-300">
                    <ChevronDown className="h-4 w-4" />
                  </div>
                  <select
                    value={sport}
                    onChange={(e) => selectSport(e.target.value)}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    aria-label="Wybierz sport"
                  >
                    {SPORTS.map((s) => (
                      <option key={s} value={s}>{sportEmoji(s)} {sportLabel(s)}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Date / time */}
              <EventDateTimeField
                date={date}
                setDate={(v) => { setDate(v); setFieldErrors((f) => ({ ...f, date: '' })); }}
                time={time}
                setTime={setTime}
                durationMin={durationMin}
                setDurationMin={setDurationMin}
                czasWlasny={czasWlasny}
                setCzasWlasny={setCzasWlasny}
                dateError={fieldErrors.date}
                inputCls={inputCls}
              />

              {/* LICZBA MIEJSC — przy terminie, nie przy ustawieniach.
                  „Ilu nas gra" to trzecia rzecz, którą organizator ma w głowie
                  otwierając kreator, zaraz po tym co i kiedy. Trzymanie jej
                  krok dalej, wśród reguł rezerwy i metod płatności, kazało
                  przewinąć przez pytania, których większość meczów nie ma. */}
              <MiejscaWSkladzie
                maxPlayers={maxPlayers}
                onMaxPlayersChange={(v) => { setMaxPlayersTouched(true); setMaxPlayers(v); }}
                minPlayers={minPlayers}
                onMinPlayersChange={setMinPlayers}
                reserveEnabled={reserveEnabled}
              />

              {/* PRZEŁĄCZNIKI ZAMIAST ŚCIANY USTAWIEŃ.
                  Krok pierwszy niósł wcześniej kilkanaście kontrolek naraz —
                  czas na decyzję z rezerwy, koszt, metody płatności, tryby
                  miejsc dla bramkarzy — z których typowy mecz nie potrzebuje
                  ani jednej. Teraz każda grupa ustawień pojawia się DOPIERO po
                  włączeniu tego, czego dotyczy, a podpis mówi, co się stanie,
                  zanim ktokolwiek włączy.

                  Wszystkie trzy startują WYŁĄCZONE (rezerwa od 2026-12-04,
                  decyzja właściciela) — każdy dokłada zachowanie, które
                  organizator włącza świadomie. */}
              <div className="space-y-3">
                <OpcjaMeczu
                  tytul="Mecz płatny"
                  podpis="Podziel koszt między graczy."
                  wlaczona={platny}
                  // `platny` jest NIEZALEŻNYM przełącznikiem (`useState`),
                  // nie pochodną `costPln > 0` — da się go włączyć i zostawić
                  // pole ceny puste. Do 2026-08-28 `validatePayments()` o tym
                  // nie wiedziała: sprawdzała tylko `cost > 0`, więc pusta
                  // cena przy włączonym przełączniku wyglądała jak darmowy
                  // mecz i „Dalej" przechodziło bez ostrzeżenia — zgłoszone
                  // wprost. `fieldErrors.costPln` pokrywa dokładnie ten
                  // przypadek; `blikPhone`/`cardDiscount` zostają na wypadek,
                  // gdyby sekcja była zwinięta akurat wtedy, gdy któryś z nich
                  // zawiedzie (ten sam wzorzec co przy bramkarzach).
                  blad={fieldErrors.costPln ?? fieldErrors.blikPhone ?? fieldErrors.cardDiscount}
                  naZmiane={(v) => {
                    setPlatny(v);
                    // Wyłączenie CZYŚCI kwotę, nie tylko ją chowa. Ukryta cena
                    // pojechałaby do bazy razem z meczem oznaczonym jako
                    // darmowy — a to jest dokładnie ten błąd, który wychodzi
                    // dopiero przy rozliczeniu.
                    //
                    // `kosztObiektuPln` MUSI zniknąć razem z `costPln`, bo cena
                    // od osoby jest jego pochodną: efekt przeliczający
                    // (`[kosztZaObiekt, kosztObiektuPln, maxPlayers]`) odtwarzał
                    // wyczyszczoną kwotę przy najbliższej zmianie liczby miejsc
                    // — kontrolki stojącej tuż obok, na tym samym kroku. Mecz
                    // publikował się wtedy jako PŁATNY, z pustą listą metod
                    // płatności, przy przełączniku pokazującym WYŁĄCZONY.
                    if (!v) { setCostPln(''); setKosztObiektuPln(''); setAcceptedPaymentMethods([]); }
                  }}
                >
                  <div className="space-y-4">
                    {/* Koszt. W bazie trzymamy ZAWSZE kwotę od osoby — tak liczy
                        `priceForParticipant()` i tak wygląda rozliczenie na meczu.
                        Ale organizator zna zwykle drugą liczbę: ile kosztuje wynajem
                        obiektu. Przeliczamy więc przy wpisywaniu, zamiast kazać mu
                        dzielić w głowie i zaokrąglać. */}
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label className="text-sm font-medium text-slate-700">
                          {kosztZaObiekt ? 'Koszt wynajmu obiektu (zł)' : 'Koszt od osoby (zł)'}
                        </label>
                        <button
                          type="button"
                          onClick={() => setKosztZaObiekt((v) => !v)}
                          className="shrink-0 text-xs font-medium text-primary-700 underline hover:text-primary-800"
                        >
                          {kosztZaObiekt ? 'wpisz od osoby' : 'wpisz za cały obiekt'}
                        </button>
                      </div>
                      {fieldErrors.costPln && (
                        <p data-field-error className="mb-1 text-xs font-medium text-red-600 flex items-center gap-1">
                          <span aria-hidden>⚠</span> {fieldErrors.costPln}
                        </p>
                      )}
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={kosztZaObiekt ? kosztObiektuPln : costPln}
                        onChange={(e) => (kosztZaObiekt ? setKosztObiektuPln(e.target.value) : setCostPln(e.target.value))}
                        placeholder="0 = za darmo"
                        className={inputCls}
                      />
                      {parseFloat(costPln || '0') > 0 && (
                        <p className="mt-1 text-xs text-slate-500">
                          {kosztZaObiekt
                            ? <>Przy {maxPlayers} miejscach wychodzi <span className="font-semibold">{zl(Math.round(parseFloat(costPln) * 100))} od osoby</span>.</>
                            : <>Przy komplecie ({maxPlayers} os.) to <span className="font-semibold">{zl(Math.round(parseFloat(costPln) * maxPlayers * 100))}</span> za cały obiekt.</>}
                        </p>
                      )}
                    </div>
                    <EventPaymentFields
                      zawszeWidoczne
                      costPln={costPln}
                      acceptedPaymentMethods={acceptedPaymentMethods}
                      setAcceptedPaymentMethods={setAcceptedPaymentMethods}
                      blikPhone={blikPhone}
                      setBlikPhone={setBlikPhone}
                      fieldErrors={fieldErrors}
                      setFieldErrors={setFieldErrors}
                      cardDiscountEnabled={cardDiscountEnabled}
                      setCardDiscountEnabled={setCardDiscountEnabled}
                      cardDiscountPln={cardDiscountPln}
                      setCardDiscountPln={setCardDiscountPln}
                      acceptedSportsCards={acceptedSportsCards}
                      setAcceptedSportsCards={setAcceptedSportsCards}
                      sportsCardOtherName={sportsCardOtherName}
                      setSportsCardOtherName={setSportsCardOtherName}
                      inputCls={inputCls}
                    />
                  </div>
                </OpcjaMeczu>

              </div>

              {/* Organizer participates — w tej samej delikatnej ramce co
                  „Dodaj opis" i przełączniki opcji meczu (zgłoszone wprost
                  2026-09-13). Wiersz z samą kreską pod spodem wyglądał jak
                  urwany koniec listy wyżej, a jest osobną decyzją: czy
                  organizator zajmuje jedno z miejsc w składzie. */}
              <div className="rounded-lg border border-slate-200 px-4 py-2">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-900">Biorę udział</p>
                    <p className="text-xs text-slate-500">Dodaj mnie do składu</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOrganizerParticipates((v) => !v)}
                    className={['relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors', organizerParticipates ? 'bg-primary-600' : 'bg-slate-200'].join(' ')}
                    role="switch"
                    aria-checked={organizerParticipates}
                  >
                    <span className={['pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform', organizerParticipates ? 'translate-x-5' : 'translate-x-0'].join(' ')} />
                  </button>
                </div>
              </div>


            </>
          )}

          {/* ── STEP 2 ── */}
          {step === 2 && (
            <>
              {/* Unified location picker */}
              {/* No "Lokalizacja" label: the step title already says it (2026-12-08). */}
              <div>
                {fieldErrors.location && (
                  <p data-field-error className="mb-2 text-xs font-medium text-red-600 flex items-center gap-1">
                    <span aria-hidden>⚠</span> {fieldErrors.location}
                  </p>
                )}
                {sportZmienilMiejsce && (
                  <p className="mb-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                    Poprzednie boisko nie obsługuje sportu {sportLabel(sport)}, wybierz miejsce ponownie.
                  </p>
                )}
                {trybMiejsca === 'lista' && !location.venue && location.lat === null ? (
                  <WyborMiejscaLista
                    sport={sport}
                    ostatnie={ostatnieBoiska}
                    onWybierz={(f) => {
                      setLocation({ venue: f, lat: f.lat, lng: f.lng, address: f.address });
                      setFieldErrors((fe) => ({ ...fe, location: '' }));
                      setSportZmienilMiejsce(false);
                    }}
                    onWybierzOstatnie={uzyjOstatniego}
                    onMapa={() => setTrybMiejsca('mapa')}
                  />
                ) : (
                  <>
                    <p className="text-xs text-slate-500 mb-2">
                      Wyszukaj adres lub boisko, albo wskaż miejsce na mapie.
                    </p>
                    <div className="h-64 sm:h-80 rounded-xl overflow-hidden border border-slate-200">
                      <UnifiedLocationPicker
                        sport={sport}
                        value={location}
                        onChange={(v) => {
                          setLocation(v);
                          setFieldErrors((f) => ({ ...f, location: '' }));
                          setSportZmienilMiejsce(false);
                        }}
                      />
                    </div>
                    {trybMiejsca === 'mapa' && !location.venue && location.lat === null && (
                      <button
                        type="button"
                        onClick={() => setTrybMiejsca('lista')}
                        className="mt-2 text-sm font-semibold text-primary-700 hover:underline dark:text-primary-400"
                      >
                        ← Wróć do listy boisk
                      </button>
                    )}
                  </>
                )}

                {/* Selected location summary */}
                {location.venue && (
                  <div className="mt-2 flex gap-3 items-center bg-slate-50 rounded-lg p-2">
                    {venueThumbnail(location.venue.lat, location.venue.lng, 160, 100) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={venueThumbnail(location.venue.lat, location.venue.lng, 160, 100)!}
                        alt={location.venue.name}
                        className="w-20 h-14 object-cover rounded-md shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{location.venue.name}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 shrink-0" /> {location.venue.address}
                      </p>
                      {location.venue.surface && (
                        <p className="text-xs text-slate-400">{surfaceLabel(location.venue.surface)}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => { setLocation(EMPTY_LOCATION); setTrybMiejsca('lista'); }}
                      className="ml-auto text-slate-300 hover:text-slate-500"
                      aria-label="Wyczyść lokalizację"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                {!location.venue && location.lat !== null && (
                  <>
                    <p className="mt-2 text-xs text-green-700 flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0" />
                      {location.address || `${location.lat?.toFixed(5)}, ${location.lng?.toFixed(5)}`}
                      <button
                        type="button"
                        onClick={() => setLocation(EMPTY_LOCATION)}
                        className="ml-1 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </p>
                    {/* Pinezka spoza katalogu nie ma nazwy własnej: mecz brał
                        pierwszy segment adresu z Nominatim, a gdy reverse
                        geocoding padł — same współrzędne. Pole pokazuje się
                        wyłącznie na tej ścieżce i jest opcjonalne. */}
                    <div className="mt-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Nazwa miejsca <span className="font-normal text-slate-400">(opcjonalnie)</span>
                      </label>
                      <input
                        type="text"
                        value={nazwaWlasnaMiejsca}
                        onChange={(e) => setNazwaWlasnaMiejsca(e.target.value)}
                        placeholder="np. Boisko przy szkole"
                        maxLength={100}
                        className={inputCls}
                      />
                    </div>
                  </>
                )}
              </div>

            </>
          )}

          {/* ── STEP 3 ── */}
          {step === 3 && (
            <>
              {/* Name first (Lovable audit C5): it used to sit at the bottom
                  of this step, after visibility and the crew, so almost
                  nobody filled it in. The suggestion comes from the day and
                  place chosen on the earlier steps; the description stays
                  below. */}
              <EventTitleDescriptionField
                title={title}
                setTitle={setTitle}
                placeholderTitle={defaultEventTitle(sport, maxPlayers)}
                podpowiedzTytulu={podpowiedzNazwyMeczu(
                  sport,
                  date,
                  location.venue ? location.venue.name : (nazwaWlasnaMiejsca.trim() || nazwaZAdresu(location.address)),
                )}
                description={description}
                setDescription={setDescription}
                inputCls={inputCls}
                bezOpisu
              />

              {/* Visibility — public / private */}
              <EventVisibilityFields
                visibility={visibility}
                setVisibility={setVisibility}
                requireApproval={requireApproval}
                setRequireApproval={setRequireApproval}
                requirePhone={requirePhone}
                setRequirePhone={setRequirePhone}
                grupaNazwa={groupName ?? undefined}
                liczbaCzlonkowGrupy={groupMemberCount}
              />

              {/* Grupa — osobny wiersz, NIE trzecia karta widoczności:
                  przypisanie do grupy jest ortogonalne do public/private
                  (mecz grupy bywa publiczny). Wejście `?group=` ustawia to
                  samo pole, więc oba źródła się nie biją. */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Dodaj do ekipy <span className="font-normal text-slate-400">(opcjonalnie)</span>
                </label>
                {grupaId ? (
                  <div className="flex items-center gap-2 rounded-xl border border-primary-500 bg-primary-50 px-3 py-2.5">
                    <Users className="h-4 w-4 shrink-0 text-primary-700" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                      {groupName ?? 'Wybrana ekipa'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setWyborGrupyOtwarty(true)}
                      className="shrink-0 text-xs font-semibold text-primary-700 hover:text-primary-800"
                    >
                      Zmień
                    </button>
                    <button
                      type="button"
                      onClick={() => { setGrupaId(undefined); setGroupName(null); }}
                      className="shrink-0 text-slate-400 hover:text-slate-600"
                      aria-label="Nie przypisuj do ekipy"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setWyborGrupyOtwarty(true)}
                    className="flex w-full items-center gap-2 rounded-xl border border-slate-300 px-3 py-2.5 text-left text-sm transition-colors hover:border-slate-400"
                  >
                    <Users className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="flex-1 text-slate-500">Wybierz ekipę</span>
                    <span className="shrink-0 text-slate-400" aria-hidden="true">›</span>
                  </button>
                )}
                {/* Bez zdania „kto to zobaczy" — mówi je już `EventVisibilityFields`
                    kilkadziesiąt pikseli wyżej, dokładniej (z nazwą ekipy
                    i liczbą członków) i dla obu ustawień widoczności. */}
              </div>

              {/* Title + description */}
              <EventTitleDescriptionField
                title={title}
                setTitle={setTitle}
                placeholderTitle={defaultEventTitle(sport, maxPlayers)}
                description={description}
                setDescription={setDescription}
                inputCls={inputCls}
                bezTytulu
              />

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
                  {error}
                </div>
              )}


              {/* Reserve list and goalkeepers fold away on the LAST step
                  (owner, 2026-12-08, second round): most matches need neither,
                  so the first step asks only what every match needs. Opens by
                  itself when either is on or the goalkeeper settings have an
                  error; `KROK_KREATORA.bramkarze` sends that error here. */}
              {(() => {
                const otwarte = wiecejUstawien || reserveEnabled || goalkeepersEnabled === true || !!fieldErrors.goalkeepers;
                return (
                  <div className="rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setWiecejUstawien((v) => !v)}
                      aria-expanded={otwarte}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
                    >
                      <span>
                        <span className="block text-sm font-medium text-slate-900">Więcej ustawień</span>
                        <span className="block text-xs text-slate-500">
                          {GK_SPORTS.includes(sport) ? 'Lista rezerwowa, bramkarze' : 'Lista rezerwowa'}
                        </span>
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${otwarte ? 'rotate-180' : ''}`} />
                    </button>
                    {otwarte && (
                      <div className="space-y-3 px-3 pb-3">
                <OpcjaMeczu
                  tytul="Lista rezerwowa"
                  podpis="Przy komplecie chętni czekają w kolejce. Gdy ktoś się wypisze, Bojo proponuje miejsce pierwszej osobie."
                  wlaczona={reserveEnabled}
                  naZmiane={setReserveEnabled}
                >
                  <UstawieniaRezerwy
                    reserveClaimMinutes={reserveClaimMinutes}
                    setReserveClaimMinutes={setReserveClaimMinutes}
                  />
                </OpcjaMeczu>

                {GK_SPORTS.includes(sport) && (
                  <OpcjaMeczu
                    tytul="Bramkarze osobno"
                    // Podpis nie może obiecywać „osobnego limitu": w środku są
                    // DWA tryby (wspólna pula i rezerwacja miejsc), a osobny
                    // limit ma tylko drugi z nich.
                    podpis="Gracze wybierają rolę: bramkarz albo w polu."
                    wlaczona={goalkeepersEnabled === true}
                    naZmiane={(v) => setGoalkeepersEnabled(v)}
                  >
                    <UstawieniaBramkarzy
                      sport={sport}
                      maxPlayers={maxPlayers}
                      goalkeepersEnabled={goalkeepersEnabled}
                      setGoalkeepersEnabled={setGoalkeepersEnabled}
                      slotyZarezerwowane={slotyZarezerwowane}
                      setSlotyZarezerwowane={setSlotyZarezerwowane}
                      wPrzelaczniku
                    />
                {/* Organizer's own role sits with the goalkeeper switch it depends on. */}
                {organizerParticipates && GK_SPORTS.includes(sport) && goalkeepersEnabled && (
                  <div className="mt-2 flex gap-2">
                    {([['field', 'Zawodnik z pola'], ['gk', '🧤 Bramkarz']] as const).map(([role, label]) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setOrganizerRole(role)}
                        className={[
                          'rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
                          organizerRole === role
                            ? 'border-primary-600 bg-primary-50 text-primary-700'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                        ].join(' ')}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                  </OpcjaMeczu>
                )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </>
          )}

          {/* Sticky action bar — replaces the old two-line, per-step button
              pairs. "Wróć" (left) never validates; "Dalej"/"Opublikuj" (right,
              flex-1) run the same attemptGoToStep validation as clicking a
              step number. */}
          <div
            className="sticky bottom-0 z-30 -mx-4 mt-2 border-t border-slate-200 bg-canvas px-4 pt-3 shadow-[0_-2px_12px_rgba(0,0,0,0.06)] dark:border-slate-700"
            style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center gap-3">
              {step > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="shrink-0"
                  onClick={() => attemptGoToStep(step - 1)}
                >
                  ← Wróć
                </Button>
              )}
              {/* Oba przyciski mają `type="button"` i WŁASNY `key`.
                  Powód, dla którego to nie jest kosmetyka:

                  Kliknięcie to zdarzenie dyskretne, więc React renderuje
                  synchronicznie JESZCZE PRZED wykonaniem przez przeglądarkę
                  domyślnej akcji kliknięcia. Gdy oba przyciski stały w tym
                  samym miejscu drzewa, React nie tworzył nowego elementu —
                  podmieniał atrybuty istniejącego, w tym `type` z `button`
                  na `submit`. Przeglądarka wykonywała potem domyślną akcję
                  na tym samym węźle, który w międzyczasie stał się przyciskiem
                  zatwierdzającym, i wysyłała formularz. Efekt: „Dalej" z kroku 2
                  pokazywało krok 3 i natychmiast publikowało mecz.

                  Osobne `key` zmusza React do wymiany węzła, a `type="button"`
                  odbiera przeglądarce powód, żeby cokolwiek wysyłać. Mecz
                  powstaje wyłącznie przez jawne wywołanie `handleSubmit`. */}
              {step < 3 ? (
                <Button
                  key="dalej"
                  type="button"
                  variant="accent"
                  size="lg"
                  // Dimmed, not disabled, on step 2 until a place is picked: a
                  // tap still runs validation and says what is missing.
                  className={`flex-1 ${step === 2 && Object.keys(validateStep1(location)).length > 0 ? 'opacity-50' : ''}`}
                  data-czeka-na-miejsce={step === 2 && Object.keys(validateStep1(location)).length > 0 ? '' : undefined}
                  onClick={() => attemptGoToStep(step + 1)}
                >
                  Dalej →
                </Button>
              ) : (
                <Button
                  key="opublikuj"
                  type="button"
                  variant="accent"
                  size="lg"
                  className="flex-1"
                  onClick={() => { setPodgladOtwarty(true); track('wizard_summary_open'); }}
                >
                  Sprawdź i opublikuj →
                </Button>
              )}
            </div>
            {/* Audit C7: the dimmed "Dalej" did not say why. The line keeps its
                height on step 2 whether or not the hint shows, so the button
                does not jump the moment a place is picked. */}
            {step === 2 && (
              <p className="mt-1.5 h-4 text-center text-xs leading-4 text-slate-500 dark:text-slate-400" aria-live="polite">
                {Object.keys(validateStep1(location)).length > 0 ? 'Wybierz miejsce, żeby przejść dalej' : ''}
              </p>
            )}
          </div>

        </form>

        {/* PODGLĄD PRZED PUBLIKACJĄ — „tak zobaczą to gracze".
            Mecz jest widoczny natychmiast po utworzeniu i od razu idzie linkiem
            do ekipy, więc pomyłka w godzinie albo w widoczności rozchodzi się
            szybciej, niż da się ją poprawić. Formularz pokazuje POLA; ten ekran
            pokazuje WYNIK — to samo podsumowanie, ale w roli ostatniego
            sprawdzenia, nie kolejnej sekcji do przewinięcia.

            Poza <form>: każdy `<button>` wewnątrz formularza bez `type` jest
            przyciskiem wysyłającym, a to jest ta sama pułapka, która kiedyś
            publikowała mecz Enterem po wpisaniu tytułu. */}
        {podgladOtwarty && (
          <div
            className={`fixed inset-0 flex items-end justify-center bg-black/50 sm:items-center ${WARSTWA.modal} p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
            role="dialog"
            aria-modal="true"
            aria-label="Tak zobaczą mecz gracze"
          >
            {/* Kolumna flex + `overflow-hidden` na karcie, `overflow-y-auto`
                tylko na treści: przyciski publikacji stoją w osobnej,
                niescrollowanej stopce, więc są widoczne od razu, nawet gdy
                podsumowanie jest dłuższe niż ekran. Wcześniej cała karta była
                jednym scrollującym blokiem i „Publikuję" chowało się pod
                dołem ekranu, dopóki ktoś nie przewinął w dół. */}
            <div className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-slate-800">
              <div className="overflow-y-auto p-5">
                <h2 className="font-display text-lg font-bold text-ink">Sprawdź mecz przed publikacją</h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  {/* C6 (audyt Lovable): „od razu jest widoczny" przy meczu
                      prywatnym brzmiało jak obietnica listy publicznej. Słowa
                      jak w karcie „Prywatne" (`EventVisibilityFields.tsx`). */}
                  {visibility === 'private'
                    ? 'Mecz nie pojawi się na liście. Wejdzie tylko ktoś z zaproszeniem lub linkiem.'
                    : 'Po opublikowaniu mecz od razu jest widoczny na liście meczów.'}
                </p>

                <div className="mt-4">
                  <PodsumowanieMeczu
                    date={date}
                    wiersze={zbudujPodsumowanie({
                      sport,
                      title,
                      miejsceNazwa: location.venue?.name ?? (nazwaWlasnaMiejsca.trim() || null),
                      miejsceAdres: location.venue?.address ?? location.address ?? null,
                      date,
                      time,
                      durationMin,
                      maxPlayers,
                      minPlayers,
                      goalkeepersEnabled: GK_SPORTS.includes(sport) && !!goalkeepersEnabled,
                      maxGoalkeepers: 2,
                      organizerParticipates,
                      // Ta sama reguła co przy publikacji (`hasCost`): wyłączony
                      // przełącznik znaczy „za darmo", niezależnie od tego, co
                      // zostało w polu. Podsumowanie ma pokazywać mecz, który
                      // zaraz powstanie, a nie stan formularza.
                      costPln: platny ? costPln : '',
                      acceptedPaymentMethods,
                      cardDiscountEnabled,
                      cardDiscountPln,
                      acceptedSportsCards,
                      visibility,
                      requireApproval,
                      requirePhone,
                    })}
                    naKrok={(krok) => { setPodgladOtwarty(false); attemptGoToStep(krok); }}
                    nazwaOrganizatora={displayName(user)}
                    brakujeNazwy={!isPelneImie(displayName(user))}
                    onZmienNazwe={updateDisplayName}
                  />
                </div>
              </div>

              <div className="flex shrink-0 gap-2 border-t border-slate-200 p-5 dark:border-slate-700">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setPodgladOtwarty(false)}
                >
                  Wróć do edycji
                </Button>
                <Button
                  type="button"
                  variant="accent"
                  className="flex-1"
                  isLoading={submitting}
                  onClick={() => handleSubmit()}
                >
                  Opublikuj mecz
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Poza <form>: dialog ma własne przyciski, a każdy `<button>` wewnątrz
          formularza to kolejna okazja do przypadkowej publikacji meczu
          (patrz komentarz przy „Dalej"/„Opublikuj"). */}
      {wyborGrupyOtwarty && user && (
        <WybierzGrupeDialog
          userId={user.id}
          wybranaId={grupaId}
          onClose={() => setWyborGrupyOtwarty(false)}
          onWybierz={(g: Group | null) => {
            setGrupaId(g?.id);
            setGroupName(g?.name ?? null);
            setGroupMemberCount(g?.memberCount);
            setWyborGrupyOtwarty(false);
          }}
        />
      )}
    </div>
  );
}

export default function NewEventPage() {
  return (
    <Suspense>
      <NewEventForm />
    </Suspense>
  );
}
