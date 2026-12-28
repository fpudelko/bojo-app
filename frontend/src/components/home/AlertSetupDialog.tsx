'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { X, Loader2, Bell, BellOff, Smartphone, Check, MapPin, Pencil, Trash2 } from 'lucide-react';
import {
  getMojeAlerty, saveAlert, zaktualizujAlert, deleteMyAlert, nazwaAlertu, nazwaSportow,
  znajdzPodobnyAlert, PROMIEN_DOMYSLNY,
  type AlertInput,
} from '@/lib/alerts';
import { pozycjaBezPytania } from '@/lib/geo';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/lib/toast';
import { FOCUS_SPORTS, sportEmoji, sportLabel } from '@/lib/sports';
import { stanPush, wlaczPush, type StanPush } from '@/lib/push';
import SportChip from '@/components/ui/SportChip';
import ToggleRow from '@/components/ui/ToggleRow';
import WyborMiejscowosci from '@/components/map/WyborMiejscowosci';
import type { Miejscowosc } from '@/lib/miejscowosci';
import type { GameAlert } from '@/types';
import { WARSTWA } from '@/lib/warstwy';

/** Co powiedzieć o pushu w zależności od tego, co ta przeglądarka w ogóle umie.
 *  Stany biorą się z `stanPush()` — ten sam mechanizm co przełącznik w profilu. */
const OPIS_PUSHA: Record<StanPush, string> = {
  wlaczone:           'Powiadomienia na telefon są włączone.',
  wylaczone:          'Możesz włączyć powiadomienia na telefon.',
  zablokowane:        'Powiadomienia są zablokowane w ustawieniach przeglądarki, odblokuj je tam, wtedy wrócimy do tego pytania.',
  // Krótko, bo to podpis pod nazwą kanału, nie instrukcja obsługi: pełna
  // droga („Udostępnij → Dodaj do ekranu początkowego") zajmowała trzy linijki
  // i przykrywała sobą dwa kanały powyżej. Kto zna iPhone'a, wie, gdzie jest
  // „Dodaj do ekranu głównego"; kto nie zna, i tak nie zrobi tego z okna alertu.
  'wymaga-instalacji': 'Dodaj Bojo do ekranu głównego, wtedy zadziałają.',
  nieobslugiwane:     'Ta przeglądarka nie obsługuje powiadomień. Zostaje mail i dzwonek w aplikacji.',
};

interface Props {
  onClose: () => void;
  /** Fires on save. Do NOT close the dialog here: it switches to the
   *  confirmation screen and stays until the user closes it. */
  onSaved?: (alert: GameAlert) => void;
  /** Fires after the alert is deleted, so the caller can refresh its list. */
  onDeleted?: () => void;
  /** Podany = EDYCJA tego alertu (ten sam wiersz, to samo `id` i token).
   *  Pusty = nowy alert; wtedy pola startują z `default*` niżej. */
  alert?: GameAlert;
  /* BYŁ TU `zFiltrow?: boolean` — jedyny odbiorca tej flagi, linijka
     „Wypełnione Twoimi filtrami", zeszła 2026-09-15. Prop poszedł razem z nią,
     zamiast zostać „na wszelki wypadek": martwy parametr w interfejsie każe
     każdemu kolejnemu czytającemu sprawdzać, co właściwie robi, i prędzej czy
     później ktoś podłączy pod niego drugie znaczenie. */
  /** Sporty, którymi okno ma wystartować. Pusta/brak = dowolny sport. */
  defaultSports?: string[];
  defaultRadiusKm?: number;
  defaultLat?: number;
  defaultLng?: number;
  defaultLabel?: string;
}

/**
 * Okno alertu o nowych meczach.
 *
 * FILTRY SĄ W OKNIE — WRÓCIŁY PO JEDNEJ PRÓBIE BEZ NICH (2026-09-14).
 *
 * Przez pół dnia okno ich nie miało. Rozumowanie brzmiało: wejście prowadzi
 * wprost z wyników filtrów (`domyslneZFiltrow`), więc odpowiedź już jest,
 * a pytanie o nią drugi raz to praca do wykonania ponownie. Zostały dwa
 * pytania (jak długo, czym) i wiersz podsumowania do przeczytania.
 *
 * ROZUMOWANIE BYŁO BŁĘDNE, bo pomijało jeden przypadek: alert da się otworzyć,
 * ZANIM cokolwiek zostało ustawione w filtrach. Wtedy nie ma skąd wziąć
 * punktu, a jedyną drogą zostawała lokalizacja urządzenia — która w
 * przeglądarce wbudowanej w inną aplikację (zgłoszone ze zrzutu z GitHuba)
 * bywa po prostu zablokowana. Okno kończyło się wtedy ślepo: „nie wiemy,
 * gdzie szukać", przycisk, który nic nie daje, i wyszarzony zapis.
 *
 * Wniosek jest ogólniejszy niż ten jeden ekran: **wartość z innego ekranu może
 * być WYPEŁNIENIEM pola, ale nie może być jedynym sposobem jego ustawienia.**
 * Pole miejscowości przyjmuje nazwę albo kod pocztowy z klawiatury i działa
 * wszędzie; pinezka jest skrótem, nie jedyną drogą.
 *
 * Okno pyta dziś o TRZY rzeczy, a dwie pierwsze przychodzą już wypełnione
 * z filtrów, gdy tamte były ustawione:
 *
 *   1. **Sport** — `SportChip`, ten sam co w arkuszu filtrów, wielokrotny,
 *   2. **Gdzie** — `WyborMiejscowosci`: pole z pinezką plus suwak promienia,
 *   3. **Czym dać znać** — mail i push.
 *
 * ŻADNEGO WYMIARU CZASU. Okno nie pyta ani o dni tygodnia, ani o porę dnia
 * meczu (`days_of_week`, `godzina_od`/`godzina_do` — wyjęte 2026-09-14), ani
 * o to, jak długo alert ma żyć (`expires_at` — wyjęte 2026-09-15). Wszystkie
 * trzy pytania miały tę samą wadę: zadawały o termin drugi raz, obok „Kiedy"
 * w filtrach, i nikt nie wiedział, które z nich czyta. Kolumny zostają w bazie
 * i w funkcji brzegowej nietknięte; okno zapisuje `[]`, `NULL` i `NULL`.
 *
 * ALERT JEST ZAWSZE BEZTERMINOWY. Warunek, bez którego byłoby to nieuczciwe,
 * jest jeden i spełniony: musi dać się wyłączyć z samej wiadomości, bez
 * logowania — stąd `wylacz_token` i trasa `/alert/wylacz/[token]`. Drugie
 * wyjście to przełącznik przy wierszu w profilu.
 */
export default function AlertSetupDialog({
  onClose, onSaved, onDeleted, alert: alertZProps,
  defaultSports, defaultRadiusKm, defaultLat, defaultLng, defaultLabel,
}: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  // Local, not just the prop: „Edytuj" on the confirmation screen must update
  // the alert that was created a moment ago instead of inserting a second one.
  const [alert, setAlert] = useState<GameAlert | undefined>(alertZProps);
  const edycja = alert != null;

  // WIELE SPORTÓW NA JEDEN ALERT — zgłoszone wprost (2026-09-15), migracja
  // `152`. Pusta tablica = dowolny sport, czyli to samo, co znaczył dawny
  // brak wyboru; dzięki temu okno nie potrzebuje piątej ikony „Wszystkie".
  const [sporty, setSporty] = useState<string[]>(
    alert?.sports ?? defaultSports ?? []);
  const [miejsce,  setMiejsce]  = useState<Miejscowosc | null>(() => {
    if (alert) return { nazwa: alert.cityLabel || 'Wybrane miejsce', kontekst: '', lat: alert.lat, lng: alert.lng };
    if (defaultLat != null && defaultLng != null) {
      return { nazwa: defaultLabel || 'Moja lokalizacja', kontekst: '', lat: defaultLat, lng: defaultLng };
    }
    return null;
  });
  const [promienKm, setPromienKm] = useState(alert?.radiusKm ?? defaultRadiusKm ?? PROMIEN_DOMYSLNY);

  const [kanalEmail, setKanalEmail] = useState(alert?.kanalEmail ?? true);
  /** Pozostałe alerty — wyłącznie do ostrzeżenia o bliźniaku przy zapisie. */
  const [inneAlerty, setInneAlerty] = useState<GameAlert[]>([]);
  const [bliźniak, setBliźniak] = useState<GameAlert | null>(null);
  const [push, setPush] = useState<StanPush | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  const [saving,   setSaving]   = useState(false);
  const [deleting, setDeleting] = useState(false);
  /** What the confirmation screen says; null = the form is showing. */
  const [potwierdzenie, setPotwierdzenie] = useState<'nowy' | 'zmiana' | null>(null);

  useEffect(() => { stanPush().then(setPush).catch(() => setPush('nieobslugiwane')); }, []);

  // Okno NIE SZUKA JUŻ SAMO, który alert edytować — dostaje go propsem.
  // Wcześniej wołało `getMyAlert()` i nadpisywało nim wszystko, bo alert był
  // jeden; przy wielu to samo zachowanie znaczyłoby „edytuj losowy", cokolwiek
  // by człowiek kliknął. Pobieramy tu wyłącznie POZOSTAŁE alerty, żeby przy
  // zapisie ostrzec przed bliźniakiem.
  //
  // Gdy nikt nie podał miejsca (nowy alert spoza filtrów), bierzemy pozycję,
  // ale WYŁĄCZNIE przy już udzielonej zgodzie (`pozycjaBezPytania`): samo
  // otwarcie okna nie jest powodem, żeby przeglądarka wyskoczyła z systemową
  // prośbą o lokalizację.
  useEffect(() => {
    let zywe = true;
    (async () => {
      if (user) {
        const wszystkie = await getMojeAlerty().catch(() => []);
        if (zywe) setInneAlerty(wszystkie);
      }
      if (!zywe || alert || defaultLat != null) return;
      const poz = await pozycjaBezPytania();
      if (!zywe || !poz) return;
      setMiejsce({ nazwa: 'Moja lokalizacja', kontekst: '', lat: poz.lat, lng: poz.lng });
    })();
    return () => { zywe = false; };
    // `alert`/`defaultLat` czytane raz, przy otwarciu — okno nie przestawia
    // się w locie pod palcem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSave = async (mimoBliźniaka = false) => {
    if (!user || !miejsce) return;

    // OSTRZEŻENIE O BLIŹNIAKU — odkąd alertów może być wiele (2026-09-15).
    // `notify-game-alert` filtruje wszystkie aktywne alerty i NIE deduplikuje
    // po użytkowniku, więc dwa bliźniacze alerty to dwa maile o jednym meczu.
    // Przy jednym slocie problem nie istniał; teraz powstaje przy trzecim
    // nieuważnym dotknięciu „Powiadom o takich meczach".
    if (!mimoBliźniaka) {
      const podobny = znajdzPodobnyAlert(
        inneAlerty.filter((a) => a.isActive),
        { sports: sporty, lat: miejsce.lat, lng: miejsce.lng, radiusKm: promienKm },
        alert?.id,
      );
      if (podobny) { setBliźniak(podobny); return; }
    }

    setSaving(true);
    try {
      const input: AlertInput = {
        sports:     sporty,
        // Dni tygodnia i pora dnia zostały wyjęte z okna (patrz nagłówek
        // komponentu). Pusta tablica znaczy w `notify-game-alert` „dowolny
        // dzień", a `null`/`null` — „dowolna pora"; edycja starego alertu
        // z ustawionymi godzinami wyzeruje je świadomie, bo inaczej okno
        // pokazywałoby jedno, a baza trzymała drugie.
        daysOfWeek: [],
        lat:        miejsce.lat,
        lng:        miejsce.lng,
        radiusKm:   promienKm,
        cityLabel:  miejsce.nazwa || undefined,
        // Zawsze bezterminowo — patrz nagłówek komponentu. Edycja starego
        // alertu z ustawioną datą wyzeruje ją ŚWIADOMIE: data, której nie
        // widać i nie da się zmienić, jest gorsza niż jej brak.
        expiresAt:  null,
        godzinaOd:  null,
        godzinaDo:  null,
        kanalEmail,
      };
      // Edycja idzie `zaktualizujAlert`, nie „skasuj i wstaw": `id` wskazuje
      // `notifications.alert_id`, a `wylacz_token` siedzi w już wysłanych
      // mailach i musi dalej działać.
      const zapisany = alert
        ? await zaktualizujAlert(alert.id, input)
        : await saveAlert(user.id, input);
      setPotwierdzenie(alert ? 'zmiana' : 'nowy');
      setAlert(zapisany);
      onSaved?.(zapisany);
    } catch {
      toast('Nie udało się zapisać alertu', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!alert) return;
    setDeleting(true);
    try {
      await deleteMyAlert(alert.id);
      toast('Alert usunięty');
      onDeleted?.();
      onClose();
    } catch {
      toast('Nie udało się usunąć alertu', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const naglowekSekcji = 'text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2';

  // BEZ MIEJSCA NIE DA SIĘ ZAPISAĆ — I TO MUSI BYĆ NAPISANE, 2026-09-14,
  // zgłoszone wprost („użytkownik nie wie, dlaczego nie może dodać alertu, jak
  // nie wybierze miasta"). Powód jest prawdziwy, nie formalny: alert dopasowuje
  // mecze po ODLEGŁOŚCI od punktu (`lat`/`lng` + `radius_km`), więc bez punktu
  // nie ma od czego liczyć promienia.
  //
  // Odkąd okno nie ma własnego pola miejscowości, brak punktu znaczy, że nie
  // było go też w filtrach — więc jedyne wyjście dostępne STĄD to lokalizacja
  // urządzenia. Reszta dzieje się w filtrach i okno mówi to wprost, zamiast
  // wyszarzyć przycisk bez słowa wyjaśnienia.
  const brakMiejsca = !miejsce;

  // CONFIRMATION SCREEN (owner's pick, 2026-12-28). It used to be a strip in
  // the footer that vanished after 2.2 s, and from the profile it never showed
  // at all. It stays until closed and shows the values that were SAVED.
  if (potwierdzenie && alert) {
    const wiersz = 'flex items-center gap-3 text-[15px] text-ink';
    const przyciskPoboczny = 'flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-300 text-[15px] font-semibold disabled:opacity-60 dark:border-slate-600';
    return (
      <div className={`fixed inset-0 ${WARSTWA.modal} flex items-end sm:items-center justify-center p-0 sm:p-4`}>
        <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="alert-potwierdzenie"
          className="relative z-10 max-h-[90vh] w-full overflow-y-auto rounded-t-3xl bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-10 text-center shadow-2xl sm:max-w-md sm:rounded-2xl dark:bg-slate-800"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
          <div className="mx-auto flex h-[76px] w-[76px] items-center justify-center rounded-full bg-primary-700">
            <Bell className="h-9 w-9 text-white" aria-hidden />
          </div>
          <h2 id="alert-potwierdzenie" className="mt-4 font-display text-[26px] font-bold leading-tight text-ink">
            {potwierdzenie === 'nowy' ? 'Alert uruchomiony' : 'Zmiany zapisane'}
          </h2>
          <p className="mx-auto mt-2 max-w-[300px] text-[15px] leading-snug text-slate-600 dark:text-slate-300">
            Damy Ci znać, gdy ktoś doda mecz w tej okolicy.
          </p>

          <div className="mt-5 space-y-3 rounded-2xl bg-primary-50 p-4 text-left">
            <p className={wiersz}>
              <span aria-hidden className="w-5 shrink-0 text-center text-lg leading-none">
                {alert.sports.length === 1 ? sportEmoji(alert.sports[0]) : '🏟️'}
              </span>
              <span className="min-w-0">{alert.sports.length ? alert.sports.map(sportLabel).join(', ') : nazwaSportow([])}</span>
            </p>
            <p className={wiersz}>
              <MapPin className="h-5 w-5 shrink-0 text-primary-700" aria-hidden />
              <span className="min-w-0 break-words">{alert.cityLabel || 'Moja okolica'}, do {alert.radiusKm} km</span>
            </p>
            <p className={wiersz}>
              <Bell className="h-5 w-5 shrink-0 text-primary-700" aria-hidden />
              <span>{alert.kanalEmail ? 'Dzwonek w aplikacji i mail' : 'Dzwonek w aplikacji'}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-5 h-12 w-full rounded-2xl bg-primary-700 text-[15px] font-semibold text-white transition-transform active:scale-[0.98]"
          >
            Gotowe
          </button>
          <div className="mt-2.5 flex gap-2.5">
            <button type="button" onClick={() => setPotwierdzenie(null)} disabled={deleting} className={`${przyciskPoboczny} text-ink`}>
              <Pencil className="h-4 w-4" aria-hidden /> Edytuj
            </button>
            <button type="button" onClick={handleDelete} disabled={deleting} className={`${przyciskPoboczny} text-red-700 dark:text-red-300`}>
              <Trash2 className="h-4 w-4" aria-hidden /> {deleting ? 'Usuwam…' : 'Usuń'}
            </button>
          </div>
          <p className="mt-4 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
            Później zmienisz lub usuniesz go w profilu:
            <br />
            <Link href="/profil#alerty" onClick={onClose} className="inline-block py-1 font-semibold text-primary-700 underline underline-offset-2">
              Alerty o nowych meczach
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`fixed inset-0 ${WARSTWA.modal} flex items-end sm:items-center justify-center p-0 sm:p-4`}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden dark:bg-slate-800">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-700">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary-700" />
            {/* Nagłówek mówi, CO się zaraz stanie. „Twój alert na gierki"
                znaczyło jedno i drugie naraz i przy wielu alertach byłoby
                już wprost mylące. */}
            <h2 className="text-base font-bold text-ink">
              {edycja ? 'Zmieniasz alert' : 'Nowy alert'}
            </h2>
          </div>
          <button onClick={onClose} aria-label="Zamknij" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 dark:hover:bg-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-5 space-y-5 overflow-y-auto max-h-[70vh]">
          {/* BYŁA TU LINIJKA „Wypełnione Twoimi filtrami — możesz tu wszystko
              zmienić, nie ruszy to listy meczów". Zdjęta 2026-09-15 na wprost
              zgłoszony zarzut „te napisy zbędne".

              Powód, dla którego powstała, broni się słabiej niż koszt: pola
              i tak są WIDOCZNE i edytowalne, a nagłówek okna mówi „Nowy
              alert", więc nikt nie bierze ich za ustawienia listy. Zdanie
              tłumaczyło mechanikę, której człowiek nie zdążył jeszcze uznać
              za problem, i robiło to nad wszystkimi polami — czyli w miejscu
              o najwyższej cenie. Gdyby wróciło pytanie „czy to zmieni moją
              listę", odpowiedź należy do miejsca, w którym powstaje, nie do
              pierwszego akapitu okna. */}
          {/* ── SPORT ── ten sam `SportChip` co w arkuszu filtrów, i tak samo
              WIELOKROTNY: dotknięcie dokłada sport albo go zdejmuje. Do
              2026-09-15 alert trzymał dokładnie jeden, więc kto gra w piłkę
              i w siatkówkę, musiał wybrać „dowolny" i dostawać także
              koszykówkę, której nie szuka. Pusty wybór dalej znaczy „dowolny",
              dzięki czemu nie trzeba piątej ikony „Wszystkie". */}
          <div>
            <p className={naglowekSekcji}>Sport</p>
            <div className="flex flex-wrap gap-2">
              {FOCUS_SPORTS.map((s) => (
                <SportChip
                  key={s}
                  emoji={sportEmoji(s)}
                  label={sportLabel(s)}
                  selected={sporty.includes(s)}
                  onClick={() => setSporty((cur) => (
                    cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]
                  ))}
                />
              ))}
            </div>
            <p className="mt-2 text-sm font-medium text-ink">
              {nazwaSportow(sporty)}
            </p>
          </div>

          {/* ── GDZIE ── POLE, nie sam przycisk lokalizacji. Zgłoszone wprost:
              „nie da się lokalizacji wskazać". Przez pół dnia stał tu wyłącznie
              przycisk „Użyj mojej lokalizacji", bo zakładaliśmy, że punkt
              przyjdzie z filtrów — a w przeglądarce wbudowanej w inną aplikację
              geolokalizacja bywa po prostu zablokowana i okno kończyło się
              ślepo. Pole przyjmuje nazwę albo kod pocztowy z klawiatury
              i działa wszędzie; pinezka w nim jest skrótem, nie jedyną drogą.

              Ten sam komponent co w arkuszu filtrów, więc promień chodzi po tej
              samej skali (`PROMIENIE_SUWAK_KM`) i te same kilometry znaczą
              w obu miejscach to samo. */}
          <div>
            <p className={naglowekSekcji}>
              Gdzie{' '}
              <span className="normal-case font-normal text-slate-400">(wymagane)</span>
            </p>
            <WyborMiejscowosci
              wybrana={miejsce}
              promienKm={promienKm}
              popularneMiasta
              naZmiane={(m, km) => { setMiejsce(m); setPromienKm(km); }}
            />
            {/* BYŁ TU trzyzdaniowy akapit tłumaczący, po co alertowi punkt na
                mapie. Zdjęty 2026-09-15 („te napisy zbędne"). Sama informacja
                nie zniknęła — niesie ją nagłówek sekcji („Gdzie (wymagane)")
                i pomarańczowy wskaźnik „Wybierz najpierw miejsce ↑" tuż nad
                zablokowanym przyciskiem, czyli DOKŁADNIE tam, gdzie człowiek
                natrafia na przeszkodę. Akapit powtarzał to trzeci raz, zanim
                ktokolwiek zdążył się zablokować. */}
          </div>

          {/* BYŁA TU SEKCJA „JAK DŁUGO POWIADAMIAĆ" — cztery przyciski
              Dzisiaj / 3 dni / Tydzień / Termin plus kalendarz. Zdjęta
              2026-09-15: „większa prostota plus słabe do zrozumienia".

              Ten sam rząd przycisków stoi w filtrach listy i znaczy tam
              „mecze w tym oknie", a tutaj znaczył „tak długo powiadamiaj".
              Ten sam kształt dla dwóch różnych pytań okazał się kosztem, nie
              oszczędnością: żeby przeczytać go poprawnie, trzeba było
              pamiętać, w którym oknie się stoi — a okno alertu otwiera się
              wprost z arkusza filtrów, czyli oba są w głowie naraz.

              Alert jest dziś zawsze bezterminowy i gaśnie na żądanie: linkiem
              z każdej wiadomości albo przełącznikiem w profilu. To prostsza
              odpowiedź na to samo pytanie — zamiast zgadywać z góry, jak długo
              będzie się chciało dostawać wiadomości, przestaje się je dostawać
              wtedy, gdy przestają być potrzebne. Kolumna `expires_at` zostaje
              w bazie nietknięta (patrz `lib/alerts.ts`). */}

          {/* ── CZYM DAĆ ZNAĆ ── */}
          <div>
            <p className={naglowekSekcji}>Czym dać znać</p>

            {/* Wszystkie trzy kanały w JEDNYM kształcie — ramka, ikona, nazwa,
                podpis pod spodem. Do 2026-09-15 dzwonek był płaskim szarym
                paskiem bez ikony i bez podpisu, więc czytał się jak komunikat
                systemu, a nie jak pozycja tej samej listy co Mail i telefon
                („dzwonek powinien być spójny z resztą powiadomień"). Brak
                przełącznika zostaje: dzwonek to historia, nie kanał
                przerywający dzień — ta sama doktryna co
                w `lib/ustawieniaPowiadomien.ts`. Mówi to podpis, nie brak
                ramki. */}
            <div className="flex items-start gap-2 rounded-xl border border-slate-200 px-3 py-2.5 dark:border-slate-700">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Dzwonek w aplikacji</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Zawsze włączony, to historia alertu, nie zaczepka
                </p>
              </div>
            </div>

            <div className="mt-2 rounded-xl border border-slate-200 px-4 dark:border-slate-700">
              <ToggleRow
                label="Mail"
                desc="Na adres, którym się logujesz"
                checked={kanalEmail}
                onChange={setKanalEmail}
              />
            </div>

            {/* PUSH NIE MA TU WŁASNEGO PRZEŁĄCZNIKA. Jedzie automatycznie
                z wiersza w `notifications` (wyzwalacz z migracji `102`),
                a wyłącza się w ustawieniach powiadomień — per typ, dla całej
                aplikacji. Drugi przełącznik w tym oknie znaczyłby dwa miejsca
                na jedną rzecz i pierwszy rozjazd byłby kwestią czasu. Zostaje
                stan i, gdy się da, jedno kliknięcie włączenia. */}
            <div className="mt-2 flex items-start gap-2 rounded-xl border border-slate-200 px-3 py-2.5 dark:border-slate-700">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Powiadomienie na telefon</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {push ? OPIS_PUSHA[push] : 'Sprawdzam…'}
                </p>
                {push === 'wylaczone' && user && (
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={async () => {
                      setPushBusy(true);
                      try { await wlaczPush(user.id); setPush(await stanPush()); }
                      catch { setPush(await stanPush()); }
                      finally { setPushBusy(false); }
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-800 disabled:opacity-60 dark:border-primary-800 dark:bg-primary-950"
                  >
                    {pushBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bell className="h-3.5 w-3.5" />}
                    Włącz powiadomienia
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-2 dark:border-slate-700">
          {bliźniak ? (
            /* BLIŹNIAK — pytanie zamiast przycisku, w tym samym miejscu ekranu.
               Drugie okno nad oknem byłoby tu gorsze: człowiek jest w połowie
               formularza i musi zobaczyć, że wybór dotyczy TEGO zapisu. */
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                Masz już prawie taki alert
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                „{nazwaAlertu(bliźniak)}" łapie te same mecze. Dwa takie alerty
                znaczą dwa maile o jednym meczu.
              </p>
              <div className="mt-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-primary-700 py-2.5 text-sm font-semibold text-white"
                >
                  Zostaw ten, który mam
                </button>
                <button
                  type="button"
                  onClick={() => { setBliźniak(null); handleSave(true); }}
                  className="py-1.5 text-xs font-semibold text-amber-800 underline underline-offset-2 dark:text-amber-300"
                >
                  Mimo to dodaj drugi
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Wskaźnik, nie powtórzenie: pełne wyjaśnienie stoi przy samym
                  polu, tutaj zostaje jedno zdanie mówiące, gdzie go szukać —
                  bo to TUTAJ ktoś odkrywa, że przycisk nie działa. Sam `title`
                  nie wystarcza: na telefonie nie ma czym najechać. */}
              {brakMiejsca && (
                <p className="text-center text-xs font-medium text-amber-700 dark:text-amber-400">
                  Wybierz najpierw miejsce ↑
                </p>
              )}
              <button
                onClick={() => handleSave()}
                disabled={saving || brakMiejsca}
                title={brakMiejsca ? 'Najpierw wskaż miejsce, alert szuka meczów w promieniu od niego' : undefined}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-700 py-3.5 text-sm font-semibold text-white disabled:opacity-50 active:scale-[0.98] transition-all"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
                {edycja ? 'Zapisz zmiany' : 'Zapisz alert'}
              </button>
            </>
          )}

          {edycja && (
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="flex w-full items-center justify-center gap-2 py-2.5 text-sm font-medium text-slate-400 hover:text-red-500 transition-colors"
            >
              <BellOff className="w-4 h-4" />
              {deleting ? 'Usuwam…' : 'Usuń alert'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
