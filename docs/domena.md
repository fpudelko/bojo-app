# Modele domenowe i granice architektury

Rzeczy, które trzeba wiedzieć **przed** zmianą kodu — bo są nieoczywiste i już raz kogoś
ugryzły. Stan funkcji i flagi → [funkcje.md](./funkcje.md). Schemat bazy →
[baza-danych.md](./baza-danych.md).

---

## Granice architektury

Uzasadnienia, których grep nie pokaże. Stack i diagram są w [README.md](../README.md).

**Nie ma własnego backendu.** Frontend rozmawia z Supabase bezpośrednio, autoryzacja
jest w całości w Row Level Security. Konsekwencja: nie da się „dodać endpointu" — nowa
operacja na danych to funkcja w `frontend/src/lib/` plus polityka RLS w migracji. Jeśli
operacja wymaga uprawnień, których użytkownik nie ma, właściwe narzędzie to funkcja
`SECURITY DEFINER` w bazie (RPC), nigdy obejście po stronie klienta.

**Komponenty nie omijają `lib/`.** Zapytanie do Supabase w komponencie to błąd — reguły
domenowe (np. liczenie pojemności meczu) mają istnieć w jednej kopii i być testowalne.

**Jedyny wyjątek: `app/api/geocode/`** — serwerowy proxy do Nominatim, bo przeglądarka
nie może ustawić nagłówka `User-Agent`, a Nominatim go wymaga. To nie jest zalążek
backendu; nie dokładać tam tras.

**Wąski wyjątek nr 3: `app/api/odslona/` (migracja `214`, 2026-12-15)** — licznik wejść
na strony. Przeglądarka nie zna własnego adresu IP ani przybliżonego miasta, a tylko
z IP da się policzyć różne osoby w dniu bez ciasteczek; Vercel podaje oba w nagłówkach.
Endpoint niczego nie autoryzuje: przekazuje token użytkownika dalej do RPC
`zapisz_odslone()`, a o `user_id` decyduje baza przez `auth.uid()`. Samo IP przechodzi
przez funkcję w skrót z solą dnia i nie trafia do tabeli. (Wyjątek nr 2,
`app/api/turniej-media/`, opisany niżej przy mediach turnieju.)

**Wąski wyjątek nr 4: `app/api/asystent/` (migracja `237`, 2026-12-28)** — asystent
AI. Klucz do modelu językowego nie może trafić do przeglądarki. Endpoint
sprawdza token (od 2026-12-29 wystarczy konto), podbija dzienny licznik (`zuzyj_wiadomosc_asystenta()`),
pyta model i oddaje propozycję meczu. Nie czyta danych użytkownika i nic nie zapisuje;
treści rozmów nie loguje. **Model jest źródłem niezaufanym:** każde pole przechodzi przez
`normalizujMecz()`, `normalizujSparing()` albo `normalizujTurniej()` (`lib/asystent/mecz.ts`), a wartość bez sensu (termin w przeszłości,
5000 graczy) wypada, zamiast być przycinana. Linki są z zamkniętej listy, bo wklejony
tekst może próbować podsunąć obcy adres.

**Mappery `toEvent` / `toField` to granica typów** (`lib/events.ts`, `lib/api.ts`):
jedyne miejsce, gdzie `snake_case` bazy spotyka `camelCase` aplikacji. Dziś rzutowanie
bez walidacji runtime — Zod jest na liście długu ([strategia.md §5](./strategia.md#5-dług-techniczny)).

**Jedno środowisko (prod).** Każdy merge do master idzie na żywo. Domena kanoniczna:
`bojo.pl` (fallback w `layout.tsx`, `robots.ts`, `sitemap.ts` — nowe miejsca używają tej
samej wartości). Migracje uruchamia się ręcznie → [baza-danych.md](./baza-danych.md).

**Pierwsze zadanie cykliczne w repo: `pg_cron`, migracja `073` (auto-tworzenie terminów
serii gier cyklicznych — moduł usunięty całkowicie w rundzie 9, patrz `docs/funkcje.md`).**
Do tej pory wszystko działo się z klienta albo z wyzwalacza SQL — nic nie odpalało się
samo, bez niczyjej wizyty. `073` musiała działać bez organizatora w pobliżu, bo RLS na
`events` przepuszcza INSERT tylko jako `auth.uid() = organizer_id`. `pg_cron` bywa
niewłączony na danym projekcie Supabase — migracja to sprawdza i pomija harmonogram
zamiast się wywrócić, więc funkcja degraduje się do ręcznego wywołania, nie przestaje
istnieć. Ten wzorzec zostaje dziś w trzech zadaniach: przypomnienia, maile do gości,
kolejka rezerwowa.

**Drobne moduły `lib/` bez własnej sekcji tutaj** — po co służą: `lib/legal.ts` (dane
usługodawcy dla `/prywatnosc` i `/regulamin`, jedno miejsce do uzupełnienia);
`lib/eventWizard.ts` (walidacja kroków kreatora meczu, w tym `validatePayments` —
numer BLIK i zniżka karty sportowej — wydzielona z `app/wydarzenia/nowe/page.tsx`
pod testy); `lib/eventDraft.ts` (szkic kreatora w `localStorage`, TTL 12 h — patrz
[funkcje.md](./funkcje.md#szkic-kreatora-meczu));
`lib/profileName.ts` (nazwa, pod którą użytkownik pokazuje się innym: `displayName`,
`firstName`, `avatarUrl`, `nazwaZEmaila`, `brakNazwy`, `isPelneImie` — mieszkają tu, a nie
w `auth.tsx`, bo Vitest nie transformuje `.tsx` przy `jsx: preserve`, a to właśnie te
funkcje decydują, co zobaczy obcy człowiek na stronie meczu; `auth.tsx` je re-eksportuje,
więc importy `from '@/lib/auth'` działają bez zmian);
`lib/eventShare.ts` (`eventUrl` + `eventShareText` + `shareEvent` — jeden adres i jeden
tekst udostępnienia dla całej aplikacji, patrz
[funkcje.md](./funkcje.md#po-publikacji-mecz-gotowy--wyślij-link); do tego trzy warianty
tej samej czterolinijkowej formy: `tekstOdwolania`, `tekstZmiany` i `tekstPrzywrocenia` —
ekipa rozpoznaje kształt bez czytania, a różnicę niesie pierwsza linia);
`lib/eventSummary.ts` (`zbudujPodsumowanie` — wiersze karty „Tak zobaczą to gracze"
na ostatnim kroku kreatora, patrz
[funkcje.md](./funkcje.md#podsumowanie-przed-publikacją));
`lib/zmianyMeczu.ts` (`policzZmiany` + `komuDojdzie` + `konsekwencjeZapisu` — różnica
formularza edycji wobec wczytanego meczu, przetłumaczona na zdania okna „Zapisać
zmiany?". **Flaga `powiadamia` jest lustrem wyzwalaczy `065` i `114`, nie osobnym
sądem** — patrz [funkcje.md](./funkcje.md#edycja-meczu--okno-zapisać-zmiany));
`lib/inviteStatus.ts` (`inviteStatus`/`compareByInviteStatus` — status imiennego
zaproszenia na mecz: uczestnictwo bije wcześniejszą odmowę, czyli `dismissed_at`
sprawdza się dopiero, gdy zaproszonego nie ma w `event_participants`; wydzielone
z komponentu po tym, jak przegląd kodu złapał tu odwróconą kolejność, patrz
[funkcje.md](./funkcje.md#zaproszenia-na-mecz)); `lib/eventTitle.ts` (jedyne miejsce,
które liczy domyślną nazwę meczu, gdy tytuł jest pusty — `defaultEventTitle` /
`eventDisplayTitle`, zastąpiło pięć niezależnych kopii tej samej logiki);
`lib/adminLinks.ts` (lista tras panelu admina, współdzielona przez `AdminMenu`
w `Header.tsx` i sekcję „Panel administratora” na `/profil`); `lib/api.ts#hasManagedVenue`
(czy użytkownik zarządza obiektem — steruje „Moje obiekty” w headerze i na `/profil`);
`lib/eventFilters.ts` (filtrowanie, grupowanie i sortowanie listy `/wydarzenia` —
zakres dat, sekcje dzienne, kolejność po realnym starcie meczu; wydzielone z komponentu
pod testy, tak jak `eventWizard.ts`); `lib/plural.ts` (polska odmiana przez liczbę —
zastąpiła regułę `n < 5`, która myliła się na 12–14); `lib/searchText.ts` (`foldText`
składa polskie znaki, żeby „pilka" znajdowało „piłka"); `lib/geo.ts#distanceKm`
(odległość haversine, wspólna dla sortowania „najbliżej mnie" i wykrywania duplikatów
w panelu admina); `lib/groups.ts#setGroupCover` (zapis okładki grupy — jedyna mutacja
grupy, która wcześniej szła inline w JSX);
`lib/kadr.ts` (matematyka kadru okładek i adres oryginału);
`lib/bottomNavVisibility.tsx` (kontekst chowający dolny panel nawigacji — patrz
[funkcje.md](./funkcje.md#dolny-panel-nawigacji-mobile)); `lib/useMyInvites.ts`
(zaproszenia na mecz, patrz [funkcje.md](./funkcje.md#zaproszenia-na-mecz));
`lib/eventFilters.ts#filterByRadius` (filtr promienia na `/wydarzenia` — wiersz bez
policzonej odległości wypada, bo promień bez tego nic by nie znaczył);
`lib/eventFilters.ts#filterByMinFreeSpots` (stepper „Wolne miejsca" w modalu filtrów,
`/wydarzenia` i tryb gier na `/mapa`, domyślnie 1 — patrz
[funkcje.md](./funkcje.md#układ-wydarzenia--filtry-sortowanie-sekcje-dzienne));
`filterByMaxPrice` odeszło 2026-09-14 razem z filtrem ceny;
`lib/eventFilters.ts#multiLabel`/`#toggleInArray` (etykieta dropdownu multi-select i
przełącznik wartości w tablicy — współdzielone przez sportowy dropdown na `/wydarzenia`
i `/mapa`); `DateFilter` w tym samym pliku ma dziś `'miesiac'` zamiast `'weekend'`
(`matchesDateFilter` liczy `isSameMonth()` z `date-fns`) — zestaw pozycji suwaka „Kiedy";
`components/ui/RangeSlider.tsx` (jeden generyczny suwak — etykieta wartości nad nim,
opisy skrajów pod spodem — reużywany w czterech filtrach na `/wydarzenia` i w trybie gier
na `/mapa`, wzorowany na suwaku promienia w `AlertSetupDialog`);
`components/map/GamesMarkersLayer.tsx` (klastrowana warstwa pinezek meczów,
`L.markerClusterGroup`, dane wchodzą jako prop — bez własnego fetcha viewport-scoped,
bo zbiór publicznych wydarzeń jest już cały w pamięci; pinezka pojedynczego meczu ma
emoji sportu (`sportEmoji()`) i etykietę „kiedy" (`matchWhenLabel()` z `lib/eventDates.ts`,
bez godziny); ikona klastra reużywa `clusterDivIcon()` z `mapIcons.ts` — ten sam wygląd
co klastry boisk, zamiast domyślnej, nieostylowanej ikony Leafleta; kliknięcie mapy poza
pinezką (`map.on('click', …)`, marker nie propaguje własnego kliknięcia do mapy) zamyka
zaznaczenie — `onSelect` przyjmuje `null`; współdzielona przez widok mapy
w `/wydarzenia` (`components/map/GamesMapCanvas.tsx`, własny `<MapContainer>`) i tryb
„Pokaż gry" w `VenueExplorer.tsx` (ten sam `<MapContainer>` co boiska));
`lib/eventFilters.ts#swipeEventId` (który mecz pokazać po swipe w panelu — ta sama
kolejność co pinezki, zawija się na końcach) razem z `lib/useSwipe.ts` (wykrywanie
poziomego gestu touchstart→touchend, próg 50px, ignoruje ruch bardziej pionowy niż
poziomy, żeby nie kolidować ze scrollem); `components/map/LocateMeButton.tsx` (przycisk
„pokaż moją okolicę", ikona `LocateFixed` — wcześniej `MapPin`, mylące dla tej akcji —
wspólny dla `/mapa` i widoku mapy w `/wydarzenia`, pozycja sterowana propem `className`,
bo kontekst pełnoekranowej mapy i mapy osadzonej w karcie mają różne bezpieczne
odstępy); `lib/sports.ts
#MAP_FILTER_SPORTS` (sporty jako filtr facylitów na mapie, szerszy niż `FOCUS_SPORTS` —
dokłada `wielofunkcyjne`/`piłka ręczna`, które mają pinezki na `/mapa`, ale nie były
wcześniej filtrowalne); `lib/api.ts#EXPLORER_COLS` (okrojone kolumny pobierane dla
pinezek `/mapa` — dołączono `surface`, żeby dało się po niej filtrować, patrz
[funkcje.md](./funkcje.md#układ-mapa--szukanie-filtry-powrót-z-boiska));
`components/ui/FilterSheet.tsx` (modal filtrów w stylu Booking, wspólny dla
`/wydarzenia` i `/mapa` — portal do `<body>`, bottom sheet na mobile);
`components/ui/FilterPill.tsx#PillDropdown` (rozwijana pigułka — Sortuj, Sport na obu
stronach) ma stałą szerokość panelu (`PANEL_WIDTH = 240`), żeby dało się policzyć
bezpieczną pozycję **przed** wyrenderowaniem: przycisk blisko prawej krawędzi ekranu
wcześniej wyrównywał panel do swojej lewej krawędzi, co wypychało kolumnę z ptaszkami
wyboru poza widoczny obszar — teraz panel dosuwa się do prawej krawędzi ekranu
z marginesem zamiast do lewej krawędzi przycisku;
`components/layout/MobileIdentityRow.tsx` (dzwonek + awatar w jednym wierszu, zastępuje
pasek `Header` tam, gdzie strona sama go chowa na mobile dla zalogowanych — patrz
[funkcje.md](./funkcje.md#górny-pasek-nawigacji--inny-dla-zalogowanych-na-mobile)).

---

## Wydarzenie ↔ użytkownik: dwie niezależne osie

Relacja użytkownika do meczu to **dwie osie, nie jedna etykieta** (`lib/events.ts:701`):

```ts
interface MyEventRelation {
  isOrganizer: boolean;   // czyj to mecz — trwała cecha
  status: MyEventStatus;  // jaki mam udział — zmienny
}
```

```ts
type MyEventStatus =
  | 'none'       // brak relacji — domyślne „Dołącz"
  | 'invited'    // ktoś mnie zaprosił imiennie, czeka na odpowiedź
  | 'pending'    // poprosiłem o dołączenie, organizator jeszcze nie zaakceptował
  | 'observing'  // RSVP „maybe" — obserwuję, nie zajmuję miejsca, nie liczę się do statystyk
  | 'reserve'    // zapisany, czekam na zwolnienie miejsca
  | 'playing';   // zapisany i trzymam miejsce
```

**Nie zwijać tego do jednej etykiety.** Można organizować mecz i w nim grać, albo
organizować bez grania — to dwa różne przypadki i UI musi je rozróżniać.

`'invited'` pochodzi z tabeli `event_player_invites` (migracja `060`, `lib/playerInvites.ts`)
— `getMyParticipationMap()` (`lib/events.ts:936-945`) dopisuje ten status, gdy istnieje
nieodrzucone zaproszenie, a użytkownik nie ma jeszcze żadnego wiersza w
`event_participants` dla tego meczu. Odpowiedź na zaproszenie to zwykłe dołączenie /
obserwowanie na stronie meczu — nie ma osobnego „accept" w bazie. Gdzie to widać w UI →
[funkcje.md § Zaproszenia na mecz](./funkcje.md#zaproszenia-na-mecz).
Nie mylić z `event_invites` (migracja `036`, `lib/invites.ts`) — zaproszenia po e-mailu
z tokenem, martwy kod, nic go nie importuje.

### Skąd bierze się status

Prywatna `statusFromRow()` (`lib/events.ts:707`). Kolejność sprawdzeń ma znaczenie:

```ts
if (row.pending_approval) return 'pending';
if (row.rsvp === 'maybe')  return 'observing';
return row.is_reserve ? 'reserve' : 'playing';
```

Czyli: oczekujący na akceptację jest `pending`, **nawet jeśli** ma `rsvp = 'maybe'`.

---

## Delegowanie uprawnień organizatora

`isOrganizer` powyżej to `organizer_id === userId` — **jeden** właściciel na cały cykl
życia meczu, bez wyjątków. Migracja `089`/`090` dokłada obok tego osobną, opcjonalną
warstwę: tabela `event_delegates` (`event_id, user_id, can_edit, can_manage_squad,
can_manage_payments`) pozwala organizatorowi, który sam nie gra albo dzieli się
obowiązkami, nadać zaufanej osobie część swoich praw — **bez zmiany `organizer_id`**.

Kandydatem na delegata może zostać wyłącznie uczestnik meczu z kontem (nie gość) albo,
jeśli mecz jest przypięty do grupy, członek tej grupy — nigdy dowolny użytkownik Bojo.
Listą delegatów zarządza wyłącznie prawdziwy organizator (panel „Zarządzaj
wydarzeniem" → „Uprawnienia"), nie inny delegat, nawet z `can_edit` — inaczej
powstałby niekontrolowany łańcuch przekazywania.

Trzy przełączniki, niezależne, `can_edit` jest nadzbiorem pozostałych dwóch:

| Uprawnienie | Zakres |
|---|---|
| `can_edit` | Jak organizator: termin, miejsce, ustawienia, odwołanie meczu. Fizyczne usunięcie (`DELETE`) zostaje wyłącznie dla prawdziwego organizatora/admina |
| `can_manage_squad` | Dzieli drużyny, wpisuje wynik, dodaje/usuwa uczestników, akceptuje prośby o dołączenie, zaprasza gości, oznacza nieobecność |
| `can_manage_payments` | Oznacza kto zapłacił, zmienia zaakceptowane metody płatności i numer BLIK, wysyła rozliczenie |

**Egzekwowane w RLS, nie tylko w UI** — trzy funkcje `SECURITY DEFINER`
(`can_edit_event()`, `can_manage_squad()`, `can_manage_payments()`, migracja `089`)
rozszerzają polityki na `events`, `event_participants`, `team_proposals`,
`match_results`, `player_goals`, `event_player_invites`, `player_reports` (`090`/`091`).
Wyjątek: metody płatności i BLIK na `events` NIE idą przez rozszerzenie ogólnej
polityki UPDATE (tabela ma ~30 kolumn niezwiązanych z płatnościami — delegat od
płatności dostałby dostęp do wszystkich) — zamiast tego dedykowana RPC
`event_set_payment_settings()`.

**Świadome ograniczenie zakresu**: delegat działa wyłącznie ze strony
`/wydarzenia/[id]` — dashboard, listy „Moje mecze" i etykieta „organizator" w
historii gracza (`/gracz/[id]`) NIE uwzględniają delegacji, poza jednym wyjątkiem:
`getMyParticipatedEvents()` dolicza mecze, gdzie użytkownik jest delegatem z
`can_edit`, żeby taki mecz w ogóle pojawił się na jego dashboardzie, gdy sam nie gra.

---

## Reguły pojemności

Do limitu miejsc liczą się **wyłącznie** wiersze `event_participants` spełniające:

```
is_reserve = false AND pending_approval = false
```

Reguła jest **celowo zdublowana** w trzech funkcjach: `joinEvent`, `addGuest`,
`confirmFromMaybe`. Zmieniając jedną, sprawdź pozostałe — rozjazd między nimi oznacza,
że mecz przepełni się jedną ścieżką, a drugą nie.

Konsekwencje:
- Przy `require_approval = true` dołączenie **nie zajmuje miejsca** do czasu akceptacji.
- „Obserwuję" (`rsvp = 'maybe'`) nie zajmuje miejsca.
- Limit bramkarzy (`max_goalkeepers`, domyślnie 2, tylko gdy `goalkeepers_enabled`)
  spycha nadmiarowych na rezerwę.

### Co uczestnik może zmienić we własnym wpisie (migracja `132`)

Reguła jest krótka: **uczestnik zmienia własną DEKLARACJĘ, a nie swoje MIEJSCE w składzie.**

| Wolno | Nie wolno |
|---|---|
| `rsvp` („gram” / „obserwuję”), pozycja (`is_goalkeeper`), metoda płatności, karta sportowa | `pending_approval` — zapis akceptuje organizator |
| przyjęcie **stojącej** oferty zwolnionego miejsca (`is_reserve` z `true` na `false`, gdy `claim_offered_at` jest ustawione) | awans z rezerwy bez oferty — to jest reguła „oferta, nie auto-awans” niżej, egzekwowana teraz także w bazie |
| przepuszczenie stojącej oferty (`claim_passed`) | `has_paid`, `paid_amount` — wpłatę odhacza organizator |
| | `team`, `is_captain` — drużyny układa organizator |

Dlaczego to siedzi w bazie, a nie w komponencie: Bojo nie ma własnego backendu, klucz `anon`
jest jawny w paczce JS, więc reguła sprawdzana w przeglądarce nie jest regułą. Do migracji
`132` polityka `Own participation update` (`053`) pozwalała zmienić DOWOLNĄ kolumnę własnego
wiersza — sprawdzone na produkcji: jeden `UPDATE` wychodził z poczekalni, awansował ponad
limit i odhaczał wpłatę.

Wejście do składu z poczekalni „Obserwuję” idzie przez `potwierdz_udzial()`, nie przez
`UPDATE` — pojemność musi być liczona i zapisana w jednej transakcji, inaczej dwie osoby
klikające naraz zajmują to samo ostatnie miejsce.

### Zwolnione miejsce: oferta, nie auto-awans

Gdy ktoś się wypisze, rezerwowy **nie wskakuje automatycznie**. Miejsce zostaje
**zaproponowane** pierwszej osobie z rezerwy, która musi sama kliknąć **„Wchodzę"**
albo **„Odpuszczam"**.

**Nikt nigdy nie trafia do składu po cichu** — to świadoma decyzja produktowa.
Nie zamieniać tego na automatyczny awans.

Mechanika (migracja `058`):

| Element | Gdzie |
|---|---|
| Okno na decyzję | `events.reserve_claim_minutes` (15 min – 72 h; nowy mecz zakłada się z 60 min — `DOMYSLNE_MINUTY_REZERWY` w `lib/events.ts`, od 2026-09-13; `DEFAULT` kolumny w bazie i odczyt starych wierszy zostają na 180) |
| Aktywna oferta | `event_participants.claim_offered_at` |
| **Odpuścił świadomie** (kliknął „Odpuszczam") | `event_participants.claim_passed` — **wypada z kolejki na stałe** |
| **Nie zdążył odpowiedzieć** | `event_participants.oferta_wygasla_at` (migracja `135`) — **wraca na koniec kolejki** |
| Utrzymanie kolejki | funkcja `sync_reserve_claim(event_id)`, `SECURITY DEFINER` |
| Kolejność w kolejce | `(oferta_wygasla_at IS NOT NULL), oferta_wygasla_at, zapisano_at` (migracje `110` i `135`) |
| Kto dostaje ofertę | konto → `notifications` (+ push); gość z adresem → mail (migracja `137`); gość bez adresu → **pomijany**, oznaczony w składzie |

**Odpuszczenie i wygaśnięcie to dwie różne rzeczy — migracja `135`.** Do niej obie
ustawiały `claim_passed`, więc kto nie odpowiedział w oknie (bo spał albo nie miał
zasięgu) wypadał z kolejki na zawsze, bez jednego słowa — a okno „Odpuszczasz to
miejsce?" obiecywało mu wprost „kolejna oferta przyjdzie, gdy zwolni się następne
miejsce". Decyzja właściciela: **świadoma odmowa jest ostateczna, brak odpowiedzi
nie jest odmową.** Wygaśnięcie wysyła też powiadomienie `oferta_wygasla` — dotąd
znikało się z kolejki w całkowitej ciszy.

Liczbę „N. w kolejce" pokazywaną graczowi liczy `lib/kolejkaRezerwy.ts` — **lustro
tej samej reguły**. Wcześniej liczyły ją dwa miejsca w `EventDetailClient.tsx` na dwa
sposoby i dawały różne wyniki: baner rezerwowego ignorował rolę, choć baza prowadzi
osobne kolejki dla pola i bramkarzy, więc bramkarz jedyny w swojej kolejce czytał
„Rezerwa · 4.", choć wchodził następny.

**Ten sam błąd wracał w liście „Rezerwa — kolejka do zwolnionego miejsca"
widocznej dla WSZYSTKICH** (skład meczu, nie tylko baner „mój" rezerwowego)
— audyt S-1, druga część (2026-09-13). Numer przy każdym wierszu liczył się
gołym indeksem `.map()`, czyli po kolejności wyświetlania, nie przez
`pozycjaWKolejce()` — więc przy włączonym rozróżnieniu bramkarzy jedyny
bramkarz na rezerwie znów czytał „4." zamiast „1.", a ktoś z wygasłą ofertą
(patrz niżej) trzymał swój stary numer, mimo że realnie stoi na końcu.
Naprawione: numer w tej liście liczy `pozycjaWKolejce()`, tak samo jak
własny baner; `null` (odpuścił na stałe) pokazuje kreskę zamiast zgadywanej
liczby.

**Termin oferty jest dziś widoczny dla każdego, nie tylko dla osoby, której
dotyczy** (ta sama poprawka). Do niej badge „czeka na decyzję" w tej liście
nie niósł ŻADNEGO terminu — reszta rezerwy i organizator nie mieli jak
sprawdzić, ile czasu zostało koledze, mimo że własny baner rezerwowego to
liczy od dawna. `lib/kolejkaRezerwy.ts` eksportuje `terminOferty()` (deadline
z `claim_offered_at` + `reserve_claim_minutes`), sformatowany kompaktowo przez
`krotkiTermin()` z `lib/eventDates.ts` („do 18:30" / „do jutra, 18:30" —
świadomie bez nazwy dnia tygodnia, żeby nie odmieniać przez przypadki jak
`dzienTygodniaWBierniku()`). Ta sama lista dostała też osobny badge
„nie zdążył(a)" dla `oferta_wygasla_at` bez `claim_offered_at`/`claim_passed`
— stan „wrócił na koniec kolejki, ale zostaje w grze" (patrz wyżej) nie miał
dotąd ŻADNEGO odznaczenia w tym widoku, tylko treść powiadomienia, którego
reszta rezerwy i tak nie widzi.

Kolumna nazywała się `reserve_claim_hours` (pełne godziny) do migracji `118` —
przenumerowana na minuty, bo wybór był „mocno ograniczony": godzina jako
jednostka fizycznie nie mieściła „30 minut", typowego czasu reakcji na telefon
(zgłoszone wprost). Kreator/edycja (`EventCapacityFields.tsx`) mają gęstsze
presety w przedziale 30 min – 3 h plus pole „Inny czas…" bez górnego ograniczenia
poza CHECK-iem bazy.

Kolejka rusza się przy **wejściu na stronę meczu** (`syncReserveClaim` w `lib/events.ts`
woła `sync_reserve_claim` z klienta, więc funkcja musi być idempotentna) — a od migracji
`143` (audyt S-1, 2026-09-12) **też sama, co 15 minut**, zadaniem `pg_cron`
`bojo-kolejka-rezerwy` → `porzadkuj_kolejki_rezerwy()`. Bez tego kolejka stała, gdy
oferta wygasła i akurat nikt nie otworzył strony meczu — sprawdzone zapytaniami:
6 h po wygaśnięciu okna oferta dalej wisiała, druga osoba w kolejce miała zero
powiadomień. Gorzej: po starcie meczu funkcja wychodzi natychmiast, więc taka oferta
nie wygasłaby już NIGDY, mimo że migracja `079` mówi organizatorowi wprost „miejsce
trafia do pierwszej osoby z rezerwy". `porzadkuj_kolejki_rezerwy()` przegląda aktywne,
PRZYSZŁE mecze z niepustą rezerwą i woła tę samą, niezduplikowaną `sync_reserve_claim()`
— reguła „czy jest wolne miejsce" żyje w jednym miejscu. Funkcja wygasza przeterminowaną
ofertę i przekazuje miejsce dalej, **sortując rezerwę po `zapisano_at`, nie po
`created_at`** — patrz niżej, dlaczego to dwie różne rzeczy.

**Kolejność liczy się od `zapisano_at`, nie od `created_at` — migracja `110`.**
„Obserwuję" (`rsvp = 'maybe'`, patrz wyżej) to ten sam wiersz w `event_participants` co
zwykły zapis: kliknięcie „Obserwuj" tworzy wiersz od razu, a późniejsze „Dołącz" tylko
przełącza `rsvp` na `'yes'` (`confirmFromMaybe()` w `lib/events.ts`) — nie tworzy nowego
wiersza, bo `dolacz_do_meczu()` rzuciłby „Jesteś już zapisany". Przed `110` jedynym
znacznikiem był `created_at`, więc ktoś, kto zaczął obserwować dużo wcześniej, a dołączył
dopiero po fakcie, wskakiwał w kolejce PRZED każdego, kto zapisał się w międzyczasie —
i to on dostawał każde kolejne zwolnione miejsce. `zapisano_at` to osobny znacznik
o jednej roli: moment, od którego liczy się miejsce w kolejce. Trigger
`trg_moment_zapisu` ustawia go na `now()` (zegar serwera, nie przeglądarki) wyłącznie
przy przejściu `'maybe' → 'yes'`; `created_at` zostaje nietknięte i nadal znaczy „kiedy
powstał wiersz". Klient czyta oba przez `momentZapisu()` (`lib/events.ts`), z fallbackiem
na `created_at`, gdy `zapisano_at` nie istnieje (baza bez tej migracji).

Od migracji `062` funkcja dopisuje też wpis do `notifications` w momencie ustawienia
oferty — bez tego rezerwowy dowiadywał się o zwolnionym miejscu wyłącznie wtedy, gdy
sam odświeżył stronę meczu, co w praktyce marnowało jego okno na decyzję. To wciąż
tylko powiadomienie w skrzynce w appce (`NotificationBell`), nie push/SMS/e-mail.

Miejsce pod aktywną ofertą **liczy się jako zajęte** — ktoś z zewnątrz nie podbierze go
rezerwowemu w trakcie jego okna (`joinEvent` dolicza oferty do zajętości).

Osoba, która przepuściła, **zostaje na liście** (organizator wciąż może ją awansować
ręcznie), ale nie blokuje kolejki. Goście bez konta są pomijani — nie mają jak kliknąć.

---

## Czy gramy — próg minimum i jawna odmowa

Migracja `097`. Odpowiada wprost na to, co organizatorzy ekip dziś liczą ręcznie
w wątku na WhatsAppie: „brakuje nam 1go? Dobrze liczę?", „10 to minimum żeby zagrać".

**Próg minimum jest dziś schowany za `SHOW_MIN_PLAYERS_THRESHOLD`** (wyłączona
2026-08-21, produktowa decyzja: nie chcemy tej funkcji w aplikacji — patrz
`docs/funkcje.md § Czy gramy?`). Mechanika niżej opisuje, jak działa pod spodem;
UI (toggle w kreatorze/edycji, werdykt na stronie meczu) się nie renderuje. „Nie
gram" i „Otwórz dla okolicy" (opisane niżej) nie zależą od progu i działają jak dotąd.

**`events.min_players`** — ile graczy musi być w składzie, żeby gra się odbyła.
`NULL` (domyślnie) = organizator progu nie ustawił, zero zmiany zachowania dla
istniejących meczów. Liczone tą samą regułą co pojemność (`is_reserve = false AND
pending_approval = false`) — patrz „Reguły pojemności" wyżej. Czysta funkcja
`werdyktGry(event, liczbaWSkladzie)` (`lib/events.ts`) zwraca `'gramy'` / `'zagrozona'`
/ `'brak-progu'` + liczbę brakujących — jedno miejsce z regułą, więc panel na stronie
meczu i linijka na stronie grupy nigdy się nie rozjadą.

**`event_declines` — jawne „nie gram", NIE nieobecność.** Osobna tabela, nie nowa
wartość `rsvp`: `rsvp` jest wpleciona w regułę pojemności zdublowaną w trzech funkcjach
(patrz wyżej) i w zapytania statystyk (`lib/players.ts` odfiltrowuje `rsvp <> 'maybe'`)
— nowa wartość wpadłaby tam jako uczestnik. `player_reports` z `report_type =
'nie_przyszedl'` (`091`) karmi statystykę „Niezawodność" wyłącznie ze zgłoszeń
nie-przyjścia na mecz, na który ktoś się zapisał; wcześniejsza, jawna odmowa jest
zachowaniem **dobrym** i nie ma z tamtą tabelą żadnego związku. RLS: widoczna dla
siebie, organizatora meczu i członków grupy (gdy mecz jest przypięty do grupy), zapis
wyłącznie za siebie (`auth.uid() = user_id`).

**„Kto milczy" — usunięte.** Był tu panel dla organizatora meczu ekipy licząc różnicę
między członkami grupy a sumą `event_participants`/`event_declines`, z przyciskami do
zaczepienia milczących (RPC `zapytaj_milczacych()`, powiadomienie `pytanie_o_udzial`, i
gotowy tekst na WhatsAppa). Usunięty na wyraźną prośbę — prostszą odpowiedzią na „brakuje
ludzi" jest „Otwórz dla okolicy" niżej, nie ściganie własnej ekipy. `lib/eventResponses.ts`
i `tekstZaczepki()` skasowane jako martwy kod. RPC i typ powiadomienia **zostają w
bazie** (migracji `097` się nie kasuje po wdrożeniu) — po prostu nic już ich nie wywołuje.

**Wejście „Nie zagram" na stronie meczu ZDJĘTE 2026-09-13** — a powodem nie był
nadmiar kontrolek, tylko to, że **odpowiedzi nikt nie oglądał**. `odmow()` pisała
wiersz do `event_declines`, a `getDeclines()` czytał go WYŁĄCZNIE ten sam przycisk,
żeby wiedzieć, czy sam już kliknął. Po usunięciu panelu „kto milczy" nie został
w aplikacji ani jeden widok organizatora nad tą tabelą: pytaliśmy gracza o deklarację
i chowaliśmy ją przed jedyną osobą, której była potrzebna. Tabela, RLS
i `lib/eventDeclines.ts` **zostają nietknięte** — gdy powstanie widok „kto odpadł",
wejście wraca razem z nim (BACKLOG.md). Dziś jedyne żyjące wejście do
`event_declines` to ✕ przy zaproszeniu (`OdpowiedzJednymKlikiem.tsx`) i ono ma ten
sam problem z odbiorcą.

Osobno, w tym samym miejscu: `event_player_invites.dismissed_at` — kolumna, na której
opiera się plakietka „Nie tym razem" w `EventInvitesStatus.tsx` — **nie jest przez nic
ustawiana**. `dismissInvite()` (`lib/playerInvites.ts`) nie ma ani jednego wywołania,
więc ten status nie może się pokazać. To samo zaniedbanie, druga tabela.

**„Otwórz dla okolicy".** Gdy prywatnemu meczowi brakuje ludzi, organizator (albo
delegat z `can_create_events`) jednym kliknięciem zamienia go w publiczny —
`setVisibility(id, 'public')`, ta sama funkcja co ręczny przełącznik widoczności na
stronie meczu. Nie jest to nowe pojęcie w domenie: `docs/domena.md` już wcześniej
ustaliło, że przypisanie do grupy jest ortogonalne do widoczności (mecz ekipy bywa
publiczny), więc to po prostu istniejący przełącznik za jednym tapnięciem zamiast
w menu ustawień, z podpowiedzią liczby brakujących miejsc.

**Świadomie NIE zbudowane:** automatyczne dopisywanie milczących do składu (łamałoby
„nikt nie trafia do składu po cichu" — patrz wyżej), powiadomienie o każdej odpowiedzi
(tylko organizator dostaje zbiorczy obraz przez panel, nie strumień zdarzeń).

---

## Self-service zapis gościa bez konta

Niezalogowany gracz może zapisać się na mecz bez zakładania konta, podając imię i e-mail.
Tworzy to wpis gościa (`is_guest = true`, `user_id = NULL`, `guest_email = ...`) z losowym
`claim_token` wygenerowanym triggerem `nadaj_token_gosciowi()` (migracja `066`).

**Reguły pojemności** — gość liczy się normalnie do limitu miejsc (`is_reserve = false AND pending_approval = false`),
wyląduje na rezerwie jeśli mecz pełny, identycznie jak zalogowany gracz.

**Akceptacja zapisów (`require_approval`)** — od migracji `115` zapis gościa respektuje
to ustawienie tak samo jak zapis zalogowany (`dolacz_do_meczu`, `078`): wiersz dostaje
`pending_approval = event.require_approval` i w tym stanie NIE zajmuje miejsca — ani
w składzie, ani na rezerwie (`czy_na_rezerwe()` liczy pojemność wyłącznie z wierszy
`pending_approval = false`). Wcześniej `dolacz_do_meczu_jako_goscie()` wstawiała
`pending_approval = false` na sztywno, więc gość z linku omijał kontrolę składu, którą
organizator świadomie włączył. `pendingApproval` nie jest osobną kolumną zwrotki RPC —
frontend (`lib/events.ts#joinEventAsGuest`) dociąga go tym samym drugim zapytaniem po
`claim_token`, którym już dociąga `isReserve`.

**Przejęcie wpisu** — zaraz po zapisie ekran zachęty (`EventDetailClient.tsx`) oferuje
dwie ścieżki, obie bez ponownego wpisywania imienia/maila i bez dodatkowego kliku
potwierdzenia:
- **Hasło** — `handleCreateAccountFromGuest()` woła `signUpWithEmail()` (imię i e-mail
  z formularza zapisu), a gdy sesja jest od razu aktywna (bez wymogu potwierdzenia
  e-maila), od razu też `przejmij_wpis_goscia()` — user ląduje wprost na stronie meczu.
- **Google** — `signInWithGoogle()` z `next=/gracz/przejmij/[token]?auto=1`.

Parametr `?auto=1` na `/gracz/przejmij/[token]` (`PrzejmijClient.tsx`) każe stronie
przejąć wpis automatycznie, gdy user jest już zalogowany — zamiast czekać na klik
„To ja — potwierdzam". Bez `?auto=1` (np. link wysłany SMS-em przez organizatora)
strona zachowuje się jak dotąd — wymaga świadomego potwierdzenia tożsamości.

Gdy Supabase wymaga potwierdzenia e-maila (`needsConfirmation = true`), przejęcie nie
może nastąpić od razu — `auth.uid()` jeszcze nie istnieje. User zostaje na stronie
meczu (wpis gościa już tam jest, widoczny bez konta), a link w mailu potwierdzającym
(niesie ten sam `?auto=1`) dokańcza przejęcie po kliknięciu.

**Gdy podany e-mail ma już konto** — `signUpWithEmail()` rzuca błąd „już istnieje"
(`mapAuthError()` w `lib/auth.tsx`). Rzuca go w dwóch przypadkach: klasyczny błąd
Supabase „already registered", oraz — gdy w projekcie włączona jest ochrona przed
enumeracją e-maili (ustawienie w Dashboardzie, `signUp()` wtedy nie rzuca błędu, tylko
zwraca fałszywy sukces z pustą tablicą `identities`) — wykryte po `data.user.identities
.length === 0` (migracja `085`, ta sama zmiana naprawia to samo w zwykłej rejestracji
przez `/logowanie`). Ekran zachęty przełącza wtedy to samo pole hasła z rejestracji na
logowanie (`handleSignInFromGuest()`): po udanym `signInWithEmail()` przejęcie następuje
od razu, tak samo jak przy rejestracji.

**Ten sam e-mail nie może zapisać się dwa razy na ten sam mecz** — `dolacz_do_meczu_
jako_goscie()` (migracja `085`) sprawdza to na starcie, przed liczeniem pojemności, żeby
odrzucone żądanie nie ruszało kolejki rezerwowych. Od migracji `088` pilnuje tego również
unikalny indeks `idx_participants_unique_guest_email` na `(event_id, lower(guest_email))`
— sprawdzenie w funkcji obsługuje przypadek po ludzku, indeks zamyka wyścig dwóch
równoległych zapisów. Ta sama migracja skasowała duplikaty, które zdążyły powstać przed
`085`, bo bez tego indeks nie miał prawa się założyć.

**Wynik zapisu gościa ma cztery warianty, nie dwa.** Migracja `088` przestawiła RPC
z „wyjątek jako komunikat" na strukturalny wynik: `claim_token`, `already_joined`
(powtórka, nie świeży wiersz) i `has_account` (ten e-mail ma konto w Bojo — pytanie
GLOBALNE, nie „czy jest w tym meczu"). Wyjątki zostały wyłącznie dla realnych błędów
(walidacja, brak meczu, mecz odwołany).

| `claim_token` | `already_joined` | `has_account` | co widzi gość |
|---|---|---|---|
| nowy | `false` | `false` | „Świetnie! Jesteś w składzie." / „Zapisano! Jesteś na liście rezerwowej." + zachęta do konta |
| nowy | `false` | `true` | ten sam nagłówek, ale ekran skrócony do logowania |
| istniejący | `true` | `false` | „Wcześniej dołączyłeś do tej gry." + zachęta do konta |
| istniejący | `true` | `true` | „Wcześniej dołączyłeś do tej gry." + ekran skrócony do logowania |
| `NULL` | `true` | — | osobny ekran: sam przycisk „Zaloguj się" i „Pomiń i zobacz skład bez logowania" |

Pusty `claim_token` to sygnał **„wpis ma już właściciela, nie ma czego przejmować"** —
wiersz przejęty przez konto albo konto uczestniczące w meczu przez zwykłe, zalogowane
dołączenie. `handleJoinAsGuest()` w `EventDetailClient.tsx` wybiera ekran po KSZTAŁCIE
wyniku; wcześniej rozpoznawał tę sytuację po treści wyjątku (`msg.includes('już zapisany
na ten mecz')`), co było kruche — ten sam tekst rzucają `066` i `078` dla ścieżki
zalogowanej, a zmiana copy w SQL po cichu psuła UI. Dopasowanie po treści zostało jako
furtka zgodności na czas, zanim `088` zostanie wgrana ręcznie.

Ekran skrócony do logowania (`has_account = true`) nie pokazuje listy trzech korzyści ani
linku „potwierdź tutaj", a to samo pole hasła startuje od razu w trybie logowania
(`accountEmailTaken` ustawiane z `has_account`, nie dopiero po nieudanej rejestracji).

`has_account` jest oracle'em na istnienie konta dla niezalogowanego — koszt świadomy.
Sygnał wraca dopiero PO zapisie, każda próba zostawia widoczny wiersz uczestnika i odpala
powiadomienie z `084` do właściciela konta. Ten sam sygnał i tak wyciekał wcześniej,
ciszej, przez nieudane `signUpWithEmail()`.

**Gdy gość zamknie ekran bez logowania (albo w ogóle nie doszedł do tego kroku)** —
wpis zostaje jako gość, ale migracja `084` po cichu kojarzy go z kontem po e-mailu
i wysyła powiadomienie (typ `niepotwierdzony_wpis_goscia`, dzwonek w `Header`) z
gotowym linkiem `/gracz/przejmij/[token]`. Dwa wyzwalacze pokrywają obie kolejności:
- `event_participants` → `auth.users`: nowy wpis gościa, e-mail pasuje do JUŻ
  istniejącego konta — powiadomienie trafia od razu.
- `auth.users` → `event_participants`: nowe konto, e-mail pasuje do wcześniej
  zapisanych nieprzejętych wpisów gościa — powiadomienie(a) trafiają po rejestracji.

Świadomie **bez automatycznego przejęcia** — sam SQL nigdy nie ustawia `user_id` bez
`auth.uid()`. Inaczej ktokolwiek wpisujący cudzy e-mail w formularzu gościa mógłby
podpiąć dowolny mecz pod nieswoje konto bez zgody jego właściciela. Powiadomienie
tylko *proponuje* — klik w link i świadome potwierdzenie na `/gracz/przejmij/[token]`
(albo `?auto=1`, patrz wyżej) nadal robią całą pracę.

**Rate limiting** — brak je na MVP. Jeśli spam, dodać captchę (reCAPTCHA v3) do formularza,
albo edge function do pilnowania po e-mailu (wymaga dostępu do IP).

Migracje: `082_guest_self_signup.sql`, `083_fix_guest_signup_claim_token.sql` (naprawia
„ambiguous column reference" w `RETURNING`), `084_powiadomienie_o_koncie_z_wpisem_goscia.sql`,
`085_zapobiegaj_duplikatom_wpisu_goscia.sql`, `087_juz_dolaczony_flaga.sql` (kolumna
`already_joined` w wyniku RPC), `088_konto_i_zamek_na_duplikaty.sql` (kolumna
`has_account`, wynik zamiast wyjątku, unikalny indeks na `(event_id, lower(guest_email))`),
`115_gosc_wymaga_akceptacji.sql` (respektowanie `require_approval`).

---

## Propozycje składów

Uczestnik może zaproponować podział na drużyny, reszta go popiera (👍), a organizator
przenosi wybraną propozycję na realne składy (migracja `059`).

**Propozycja niczego nie zmienia w składzie.** Dopóki organizator jej nie zatwierdzi,
`event_participants.team` pozostaje nietknięte — propozycja żyje w osobnych tabelach
(`team_proposals`, `team_proposal_picks`, `team_proposal_votes`).

Podział ról:

| | Organizator | Uczestnik |
|---|---|---|
| Panel realnych składów (`TeamsPanel`) | ✅ ustawia wprost | ❌ |
| „Zaproponuj składy" | ❌ — nie musi, ustawia sam | ✅ dopóki składy nieopublikowane |
| Poparcie propozycji (👍) | ✅ | ✅ |
| „Zatwierdź" | ✅ wyłącznie on | ❌ |
| Usunięcie propozycji | ✅ każdą (moderacja) | ✅ tylko własną |

Zatwierdzenie idzie przez `accept_team_proposal(proposal_id)` (`SECURITY DEFINER`,
sprawdza organizatora w środku): czyści poprzedni podział i wpisuje przypisania
z propozycji, żeby zatwierdzony układ był pełnym obrazem, a nie nakładką.

Jedna aktywna propozycja na osobę i mecz — kolejna zastępuje poprzednią, żeby lista
nie zapełniła się wariantami tego samego autora.

---

## RSVP „Obserwuję"

W bazie to `rsvp = 'maybe'` (`049_participant_rsvp.sql`). Znaczenie:

- nie zajmuje miejsca w składzie,
- nie liczy się do statystyk gracza (`055_stats_exclude_observing.sql`),
- nie trafia do historii meczów.

Przejście z obserwowania w granie: `confirmFromMaybe()` — i dopiero ono sprawdza
pojemność. Funkcja przyjmuje te same decyzje co zwykłe dołączanie: rolę
(`asGoalkeeper`, z osobnym limitem bramkarzy) i sposób płatności (`payment_method`,
`has_sports_card`, `sports_card_provider`). Bez tego obserwujący, który klikał
„Dołącz", trafiał do składu jako gracz w polu i bez deklaracji płatności —
z pominięciem pytań, które dostaje każdy inny uczestnik.

### Kolumny skasowane migracją `064` — nie wstawiaj ich z powrotem

`064_usun_statusy_uczestnika.sql` usunęła z `event_participants` kolumny `status`
i `confirmed_at`. Kod jeszcze przez chwilę je wstawiał, przez co PostgREST odrzucał
**każdy** insert (`PGRST204`): organizator nie trafiał do własnego składu, „Dołącz"
i „Dopisz osobę bez konta" nie działały. Awaria była cicha, bo insert organizatora
w `createEvent` ignorował `error`.

Strażnikiem jest `__tests__/eventsSchema.test.ts` — czyta źródło `lib/events.ts`
i przewraca się, gdy któryś insert do `event_participants` znów ustawi skasowaną
kolumnę. TypeScript tego nie złapie: obiekt insertu nie jest typowany schematem bazy.

---

## Rezerwacje obiektów (226, 228)

- **Jedno źródło prawdy o zajętości to EXCLUDE w bazie.** Interfejs podpowiada wolne
  godziny, ale kolizję rozstrzyga `23P01`. Termin zajmują statusy `prosba`
  i `potwierdzona`; odmowa i odwołanie go zwalniają. Przedziały są półotwarte: 18-19
  i 19-20 nie kolidują.
- **Część boiska** (`czesc`): `null` = całość i koliduje z każdą częścią. Część kosztuje
  proporcjonalnie, zarządca może wpisać własną kwotę.
- **Cena jest zamrażana przy zapisie** w `cena_grosze`. Liczą ją dwa miejsca z tymi samymi
  przypadkami testowymi: `cena_terminu_obiektu()` (zapisuje) i `cenaTerminu()`
  (podpowiedź w formularzu). Zmieniasz jedno, zmień drugie.
- **Seria to osobne wiersze** ze wspólnym `seria_id`, nie reguła: jeden termin można
  przesunąć albo odwołać bez wyjątków.
- **Klient widzi, kiedy jest zajęte, nigdy kto zajął.** Tabela jest dla niego zamknięta,
  zajętość oddaje funkcja. Cenę i status zawsze ustala baza.
- **Prośba trzyma termin najwyżej 48 godzin** (`wazna_do`). Wygasła przechodzi
  w `odmowiona`; mail odróżnia ją od odmowy po dacie. Limity z `popros_o_termin()`
  powtarza `lib/rezerwacjaGracza.ts` (60 dni, start co pół godziny).
- **Obłożenie** liczy tylko potwierdzone; blokada zdejmuje godziny z mianownika.

## Sparingi (241)

Sparing to osobny byt, nie mecz: ma dwie drużyny i kapitana po każdej stronie, a wspólna
pula miejsc z meczu by tego nie udźwignęła.

- **Wystawia osoba, nie ekipa.** `druzyna` to zwykły tekst; ekipa tylko podpowiada nazwę.
- **Stany ogłoszenia:** `otwarty` → `dogadany` (jest rywal) albo `odwolany`. Rezygnacja
  przyjętego rywala cofa je do `otwarty`. „Minął” nie jest stanem, tylko wynikiem daty
  (`sparing_minal()`): po starcie meczu, a bez terminu po 30 dniach.
- **Stany zgłoszenia:** `czeka`, `przyjete`, `odrzucone`, `wycofane`, `zajety`. Akceptacja
  jednej drużyny zmienia pozostałe na `zajety`. Po rezygnacji rywala mogą zgłosić się znowu;
  `odrzucone` jest ostateczne.
- **Termin albo jest pełny, albo go nie ma.** Z datą: godzina, boisko, koszt od drużyny.
  Bez daty: okolica, promień, pora i koszt na pół. Terminu uzgodnionego z rywalem nie da się
  zmienić na „do ustalenia”.
- **Numery.** Ogłaszający widzi numer przy zgłoszeniu, rywal jego numer dopiero po
  akceptacji. Przy `wymaga_telefonu` potwierdzają obaj kapitanowie; gdy SMS-y nie działają,
  baza przepuszcza, a przy numerze stoi „nr niepotwierdzony”.
- **Składy (242).** Skład ogłaszającego powstaje z ogłoszeniem, skład rywala z akceptacją,
  oba wyzwalaczem; rezygnacja rywala kasuje jego skład. Kapitan wynika z `organizator_id`
  albo zgłoszenia, nie jest zapisany osobno. Limit bierze się z formatu i jedzie za jego
  zmianą, dopóki kapitan go nie ruszył; bez formatu nie ma limitu. Rezerwy nie ma.
- **Do składu wchodzi się tylko tajnym kodem** (`sparing_sklady.kod`), innym niż adres
  sparingu, który dostaje rywal. Jedna osoba gra najwyżej w jednej z dwóch drużyn.
- **Drużyna nie wie nic o składzie przeciwnika**, nawet z jego kodem: `sparing_sklad()` oddaje
  skład pytającego, a cudzy tylko komuś, kto sam jeszcze nigdzie nie gra i ma link.
- **Wpis bez konta (244)** należy do tego, kto ma jego `token`. Adresu e-mail nie oddaje żadna
  funkcja, także kapitanowi; jeden adres wchodzi do sparingu raz. Potwierdzeń mailem wychodzi
  najwyżej 60 na skład, bo adres wpisuje nieznajomy.
- **Przypomnienie dzień przed (244)** raz na dany termin, więc po przełożeniu przychodzi
  ponownie. Zawodnikom tylko, gdy jest rywal; kapitanowi zawsze, z brakami w składzie albo
  „nadal bez rywala”.
- **Zgłoszenia, składy i rozmowy są zamknięte dla przeglądarki**, a ogłoszenia może ona tylko czytać (publiczne
  albo własne). Zapis i dane rywala idą przez funkcje, które przycinają odpowiedź do tego,
  co dana osoba ma widzieć. Testy: `supabase/test/sparingi.sql`.

## Płatności

`lib/payments.ts`. Organizator wybiera akceptowane metody (`blik`, `gotowka`, `inne`)
i akceptowane karty sportowe (`multisport`, `fitprofit`, `medicover`, `inne`).

**Kwota zniżki jest opcjonalna i to jest istotne semantycznie:**

| `sports_card_discount_grosz` | Znaczenie |
|---|---|
| liczba | Zniżka o tę kwotę |
| `null` | „Zniżka jest, ale zapytaj organizatora" — **nie** „brak zniżki" |

Powód: zniżki z kart w realnym świecie są zbyt różne (procent, dzienne limity, zależność
od obiektu), żeby wymuszać jedną liczbę.

Przy pierwszym wpisaniu kosztu większego od zera kreator zaznacza **Gotówkę**, jeśli żadna
metoda nie jest jeszcze wybrana (jednorazowo — świadome odznaczenie wszystkiego zostaje).
Powód: `validatePayments()` nie wymaga ani jednej metody, więc dało się opublikować mecz
z ceną i bez informacji, jak ją uregulować. Pusty zestaw daje ostrzeżenie, nie blokadę —
płatność można ustalić poza aplikacją.

**Gość bez konta widzi swoją płatność na tych samych warunkach co konto — od migracji
`163` (W-4, [faza1-przejscie-e2e-plan.md](./faza1-przejscie-e2e-plan.md)).** Karta
„Twoja płatność” (`components/events/TwojaPlatnosc.tsx`) stoi dziś w dwóch miejscach:
na stronie meczu dla gracza z kontem i na stronie wpisu gościa
(`/gracz/przejmij/[token]`). Uprawnieniem gościa jest token wpisu (ten sam model co
wypisanie w `128` i oferta rezerwy w `137`), a numer BLIK odsłania **baza**
(`podejrzyj_wpis_goscia()`), bo `event_blik` jest za RLS i anonim go nie przeczyta.
Reguła jest jedna, w dwóch kopiach: `canSeeBlikPhone()` dla konta i warunek w SQL dla
gościa — w składzie, mecz płatny z BLIK-iem, od 60 minut przed startem. Rozjazd łapie
`platnoscGoscia.test.ts`. Karta dostaje wynik reguły (`blikTelefon` albo `blikPozniej`),
nie liczy go sama.

**Kwota w interfejsie ma jedną formę: `zl()` z `lib/kwota.ts` („20,00 zł”)** — od
2026-09-25 (W-5). Wcześniej panel „Podział kosztów” mówił „20.00 PLN”, okno zapisu
„20.00 zł”, a wiadomość na czat „20,00 zł”. Plakietka „20 zł / os.” na kartach meczu
zostaje jako skrót; pola formularzy są liczbami.

**Zawsze licz cenę przez `priceForParticipant()`** — nigdy nie odejmuj ręcznie. Funkcja
zwraca trzy pola i wszystkie trzy trzeba obsłużyć w UI:

```ts
{
  priceGrosze: number,           // ile zapłacić
  discountApplied: boolean,      // zniżka policzona
  discountUnspecified: boolean,  // ma kartę, ale kwota nieznana → pokaż „zapytaj organizatora"
}
```

`sportsCardLabel()` podstawia własną nazwę karty organizatora zamiast generycznego
„Inna karta”.

⚠️ **Pułapka nazw:** kolumny to `cost_grosz` i `sports_card_discount_grosz` (bez „e"),
pola TS to `costGrosze` i `sportsCardDiscountGrosze`.

**Numer do BLIKA — kto go widzi.** `canSeeBlikPhone()` (`lib/payments.ts`): organizator
widzi go zawsze, uczestnik ze składu dopiero `BLIK_PHONE_REVEAL_MINUTES` (60) przed
startem meczu — nagłówek strony meczu jest publiczny i indeksowalny, więc numer
prywatnego telefonu nie wystawia się komukolwiek od razu. Reguła jest konsystentna
na całej aplikacji: okno „Dołączam” mówi uczestnikowi, że numer będzie dostępny
godzinę przed meczem w zakładce Rozliczenia (Y-3, decyzja D-9 A). `minutesUntilStart()`
(`lib/eventDates.ts`) liczy dystans czasowy; ujemna wartość (mecz już trwa) też
odsłania numer.

⚠️ **To bramka wyłącznie w interfejsie.** Kolumna `events.blik_phone` przyjeżdża
w całym wierszu `events` (RLS jest wierszowe, `toEvent` robi `select('*')`), więc numer
da się odczytać z ruchu sieciowego, mimo że UI go nie renderuje. Twarde odcięcie
wymaga widoku albo uprawnień kolumnowych — zadanie w [BACKLOG.md](../BACKLOG.md).

Format wpisywania: `formatBlikPhone()` przycina do 9 cyfr polskiego numeru i grupuje
je 3-3-3 w trakcie pisania (obcina też prefiks `+48`/`48`, gdy zostaje sensowna
długość). `validatePayments()` (`lib/eventWizard.ts`) blokuje publikację/zapis meczu,
gdy: wybrano BLIK, a numer ma inną liczbę cyfr niż 9, albo zniżka karty jest wyższa
niż koszt od osoby. Reguły działają tylko dla płatnego meczu (`costPln > 0`) — darmowy
mecz nie ma żadnych ograniczeń płatności do sprawdzenia.

**Agregaty do badge'a rozliczenia na liście i w nagłówku meczu.**
`EventItem.unpaidCount` (liczone w `toEvent()` z już pobranego, zagnieżdżonego
`event_participants(..., has_paid)` — zero nowego zapytania) i
`MyEventRelation.hasPaid` (własny wiersz uczestnictwa w `getMyParticipatedEvents()`)
zasilają badge „Rozliczono"/„X nie zapłaciło" (organizator) i „Zapłacono"/„Zapłać"
(gracz) na `EventBrowseCard` i w nagłówku `EventDetailClient.tsx` — widoczne tylko
dla wydarzeń, które już się rozpoczęły (`eventStarted`); wcześniej w tym samym miejscu
jest cena.

**Organizator nigdy nie jest swoim dłużnikiem (migracja `160`).** Organizator, który
gra we własnym meczu, siedzi w składzie jak każdy inny — jego wiersz ma
`has_paid = false`, dopóki nikt go nie odhaczy. Bez rozróżnienia panel „Podział
kosztów", tekst „Wyślij rozliczenie ekipie" i przypomnienie dzień po meczu
(`wyslij_przypomnienia()`, blok C) liczyły go jako zaległość. `winienWplate()`
w `lib/payments.ts` jest JEDYNYM źródłem tej reguły — filtruje `regulars` do
`placacy` (organizator wyklucza się przez `userId !== organizerId`, obok
standardowych warunków `!isReserve && !pendingApproval && rsvp !== 'maybe'`).
Migracja `160` jest lustrem tej samej reguły w SQL. Organizator płacący widnieje
w panelu OSOBNO, bez przełącznika wpłaty („Ty · płacisz za obiekt") — bez tego
wiersza znikałby z listy bez wyjaśnienia. **Rozważane i odrzucone przy tej samej
okazji:** przeliczanie kosztu obiektu na faktyczny skład („podziel 250 zł na 10
osób zamiast na 14 miejsc"). `event_participants` jest listą ludzi zapisanych
PRZEZ Bojo, nie listą ludzi na boisku — mogą grać osoby, których nikt nie dopisał
do żadnego meczu, więc liczba wierszy w bazie nie mówi, ile osób realnie
przyszło. Pełne uzasadnienie → [faza1-organizator-plan.md](./faza1-organizator-plan.md#f-2-koszt-obiektu-dzielony-przez-faktyczny-skład--odrzucone).

**Edycja liczby miejsc nie zmienia kosztu obiektu (przegląd 2026-12-20).** Koszt
obiektu nie ma kolumny: to `cost_grosz × max_players`. Strona edycji w trybie
„za cały obiekt” trzyma wpisany koszt obiektu i przy zmianie liczby MIEJSC przelicza
opłatę od osoby (280 zł, 14 → 4 miejsca: 20 → 70 zł). Wcześniej koszt obiektu szedł
za opłatą, więc ta sama zmiana dawała po cichu 80 zł. To NIE jest odrzucone wyżej
dzielenie przez faktyczny skład: dzielnikiem zostaje liczba miejsc, jak w kreatorze.
W trybie „od osoby” opłata stoi, a iloczyn jest tylko sumą wpłat przy komplecie.
`policzZmiany()` (`lib/zmianyMeczu.ts`) wypisuje zmianę iloczynu jako „Koszt obiektu”
(klucz `kosztObiektu`, bez powiadomienia: wyzwalacz `114` patrzy wyłącznie na
`cost_grosz`, który ma własny wiersz „Koszt”). Rozliczenie na stronie meczu rozdziela
„Do wpłaty od zapisanych” od „Niepokrytego kosztu wolnych miejsc”.

**Kto dostaje zaproszenie, gdy organizator „Powtórzy mecz" (F-5, migracja żadna).**
`odbiorcyPowtorki()` w `lib/playerInvites.ts` — osoby z kontem z poprzedniego składu,
bez organizatora (dostaje kopię automatycznie), bez rezerwy/obserwujących/oczekujących
na akceptację, bez gości bez konta (nie mają jak dostać zaproszenia w aplikacji). Mecz
przypięty do grupy jest **wyjątkiem rozłącznym** z tą regułą: tam zaproszeń nie ma
wcale, bo wyzwalacz `072` już powiadamia całą grupę przy `INSERT` nowego meczu —
zaproszenie dublowałoby to samo powiadomienie. Pełny opis interfejsu →
[funkcje.md](./funkcje.md#po-publikacji-mecz-gotowy--wyślij-link).

**„Zaproś skład z poprzedniego meczu" (B4, audyt Lovable, 2026-12-20, bez migracji).**
`poprzedniSklad()` w `lib/playerInvites.ts` szuka ostatniego WCZEŚNIEJSZEGO,
nieodwołanego meczu tego samego organizatora w tym samym sporcie (mecz ekipy: tylko
mecze tej ekipy), bierze odbiorców tą samą regułą co powtórka (`odbiorcyPowtorki()`)
i odejmuje osoby już zapisane na bieżący mecz oraz już zaproszone. Zaproszenie idzie
przez `invitePlayers()`, czyli `event_player_invites` (`060`), więc ktoś, kto kiedyś
zaproszenie odrzucił, nie dostaje go drugi raz (`ignoreDuplicates`). W meczu ekipy
zaproszenie imienne nie dubluje powiadomienia `072`: tamto przychodzi przy utworzeniu
meczu, to później, gdy brakuje ludzi, i tylko do osób, które grały ostatnio.

**Krótki adres (C2, 2026-12-20).** `skrocAdres()` w `lib/utils.ts` tnie `display_name`
Nominatima do „nazwa, ulica z numerem, osiedle, miasto” (bez województwa, kodu,
„Polska” i powtórzeń). Działa wyłącznie na napisach, które wyglądają na Nominatima,
więc adres z katalogu zostaje bez zmian. Pickery zapisują już krótką wersję, a
`eventLocation()`/`miastoMeczu()` skracają też stare `custom_address` przy wyświetlaniu;
danych w bazie nie przepisujemy.

---

## Grupy

`lib/groups.ts`. Stała ekipa: sport, miasto, okładka, członkowie, mecze grupy, tablica
(`lib/groupPosts.ts`), statystyki (`lib/groupStats.ts`). Dołączanie wyłącznie przez kod
zaproszenia — `/g/[kod]` albo pole „Masz kod?" na `/grupy` (migracja `094`; znajomość
samego UUID grupy dziś **nie wystarcza**, patrz niżej).

**`events.group_id` steruje listowaniem, i — dla prywatnych meczów grupy — dostępem.**
Przypisanie meczu do grupy sprawia, że pojawia się on na liście meczów grupy
(`getEventsByGroup()`) i, jeśli jest prywatny, na dashboardzie każdego członka
(`getMyGroupEvents()`) — mimo że `events.visibility` samo w sobie mówi tylko
`private`/`public` i nie ma osobnej trzeciej wartości „widoczne dla grupy". To jest
**świadomie ustalone zachowanie**, nie luka: prywatny mecz przypięty do grupy jest
zawsze widoczny dla jej członków, tak samo jak dla organizatora. Mówi to wprost
**kreator meczu**, pod kartą widoczności (`opisWidocznosciWGrupie()` w
`lib/eventFeatures.ts`) — inaczej „Prywatne" wygląda jak obietnica bez pokrycia.
Strona meczu pokazywała to samo zdanie do 2026-09-13 i przestała: tam nad nim stoją
pigułki „Prywatne"/„Publiczne" i nazwa ekipy, więc zdanie powtarzało własnymi słowami
stan, który widać. W kreatorze żadnej pigułki jeszcze nie ma i decyzja dopiero zapada,
więc tam zostaje.
Nadal nie ma **prawdziwego** trzeciego poziomu w `events.visibility` (CHECK zostaje
dwuwartościowy) i nadal nie zaostrzono ogólnej polityki `Events readable by all`
(`USING (true)`) — `getMyGroupEvents()` w dalszym ciągu działa dzięki tej luźnej
polityce, a jej domknięcie bez równoczesnej przebudowy funkcji po cichu urwałoby mecze
grupowe z list. To osobne zadanie, patrz `BACKLOG.md §5`.

---

## Uprawnienia w grupie

Założyciel (`groups.created_by`) ma zawsze pełną władzę i nie da się go zdegradować —
to jedyna rzecz, którą definiuje sama kolumna, nie da się jej odebrać żadnym zapisem.
Migracja `092` (rozszerzona o `096`) dokłada obok tego cztery niezależne przełączniki na
`group_members`, wzorem [Delegowania uprawnień organizatora](#delegowanie-uprawnień-organizatora) wyżej:

| Uprawnienie | Zakres | Domyślnie |
|---|---|---|
| `can_manage_members` | Dodaje i usuwa graczy z grupy, zmienia/odświeża kod zaproszenia | `false` |
| `can_create_events` | Zakłada mecze przypięte do tej grupy | `true` — każdy członek to dziś robi, flaga istnieje po to, żeby dało się to odebrać |
| `can_invite` | Widzi przycisk „Zaproś" i kod dołączenia (`096`) | `true` — z tego samego powodu co `can_create_events`: dziś każdy członek to widzi bez żadnej bramki |
| `can_moderate_wall` | Kasuje cudze wpisy w rozmowie i przypina ważne | `false` |

**`can_invite` a `can_manage_members` — dwa różne poziomy.** `can_invite` steruje
wyłącznie WIDOCZNOŚCIĄ przycisku „Zaproś" i kodu dołączenia w UI — RPC
`dolacz_do_grupy_kodem()` (`094`) nie sprawdzała i nadal nie sprawdza uprawnień osoby,
która podała kod, więc to nie jest nowa granica bezpieczeństwa. Rotacja kodu
(`odswiez_kod_grupy()`, unieważnia stary link) zostaje przy `can_manage_members` — to
cięższa akcja, bo dotyka wszystkich, nie tylko widoczności jednego przycisku.

**Kolumna `role` (`'admin'`/`'member'`) zostaje jako etykieta, ale przestaje być
źródłem prawdy.** Trigger `ustaw_role_czlonka()` wylicza ją z trzech przełączników przy
każdym zapisie i nadpisuje to, co przyszło z klienta — dzięki temu plakietka
„Założyciel"/„Współorganizator" na liście składu działa bez zmian, a rozjazd między
dwoma niezależnymi zapisami tej samej informacji jest fizycznie niemożliwy.

**Uprawnieniami zarządza wyłącznie założyciel** — nie inny współorganizator, nawet
z `can_manage_members`. Ten sam powód co przy delegatach meczu: inaczej powstaje
niekontrolowany łańcuch przekazywania. `can_manage_members` pozwala dodać i usunąć
CZŁONKA, nie nadać komuś praw — dlatego panel „Uprawnienia" w ustawieniach grupy
(`/grupy/[id]/edytuj`) jest widoczny tylko założycielowi, mimo że sama strona ustawień
jest dostępna też dla `can_manage_members`.

Egzekwowane w RLS: pięć funkcji `SECURITY DEFINER` (`czy_zalozyciel_grupy()`,
`czy_czlonek_grupy()`, `czy_moze_zarzadzac_grupa()`,
`czy_moze_tworzyc_wydarzenia_w_grupie()`, `czy_moze_moderowac_tablice()`) rozszerzają
polityki na `group_members`, `groups`, `group_posts` i wyzwalacz na `events.group_id`.
Przypięcie meczu do grupy bez `can_create_events` kończy się wyjątkiem z bazy
(wyzwalacz, nie polityka RLS — `WITH CHECK` przy `UPDATE` nie widzi wiersza sprzed
zmiany, więc zablokowałby też zwykłą edycję terminu przez kogoś, kto międzyczasie
wyszedł z grupy).

**Zaproszenia noszą nadawcę.** `group_members.invited_by` (migracja `094`) zapisuje,
kto kogo przyprowadził — RPC `dolacz_do_grupy_kodem(kod, od)` weryfikuje w bazie, że
`od` naprawdę jest członkiem grupy, zanim to zapisze (parametr z adresu URL da się
podrobić; najgorszy skutek to błędne imię na ekranie zaproszenia, nie fałszywe
uprawnienie). Link zaproszenia da się unieważnić (`odswiez_kod_grupy()`, wyłącznie
założyciel) — stary kod przestaje działać natychmiast, kto już jest w grupie, zostaje.

---

## Rozmowa grupy

`group_posts` (migracja `093`) — płaska lista wpisów, bez wątków i bez załączników,
zamknięta dla nie-członków (w odróżnieniu od `groups`, które jest publicznie
czytelne — strona grupy jest celem linku zaproszenia i musi się wyrenderować bez
konta). W interfejsie ta zakładka nazywa się „Rozmowa" (dawniej „Tablica") i wygląda
jak dymki czatu (`RozmowaGrupy.tsx`) — mechanika bazy danych i nazwy kolumn zostają bez
zmian, zmienił się tylko produkt, nie schemat. Jeden wpis może być przypięty
(`pinned_at`) — to jedyna rzecz w rozmowie, która wysyła powiadomienie do całej ekipy
(typ `ogloszenie_w_grupie`, kolumna `notifications.group_id`), żeby dzwonek nie zamienił
się w kanał czatu. Przypiąć własny wpis może każdy (RLS jest wierszowe), ale
powiadomienie poleci tylko wtedy, gdy przypina ktoś z `can_moderate_wall` — pilnuje tego
wyzwalacz w bazie, nie UI.

---

## Gry cykliczne — usunięte całkowicie (runda 9)

Do 2026-09-27 stał tu opis modelu serii wydarzeń cyklicznych (`events.recurring_event_id
→ recurring_events.id`, migracja `073`): szablon niosący regułę powtarzania, ostatni
termin serii jako żywy wzorzec reszty ustawień, auto-tworzenie przez `pg_cron`, edycja
zbiorcza z pytaniem o zakres. Decyzja właściciela (runda 9, D-4) usunęła moduł
**całkowicie** (migracje `164`/`166`/`167`, szczegóły → `docs/funkcje.md#gry-cykliczne--usunięte-całkowicie-runda-9`),
nie tylko flagę — więc żaden z tych mechanizmów dziś nie istnieje w bazie. Data-matematyka
współdzielona z niezależną funkcją „Powtórz mecz" zostaje w `lib/recurring.ts`.

---

## Wyniki i statystyki

`match_results` + `player_goals` (gole i asysty per gracz) + RPC `get_player_stats`.
`MatchResultData` obsługuje trzy kształty wyniku: bramki, sety siatkarskie, statystyki
koszykarskie.

⚠️ **`player_goals` jest martwym duplikatem** — `EventDetailClient.tsx` z niej czyta
(fallback `initialGoals` dla `MatchResultForm`), ale nic dziś do niej nie zapisuje.
Jedyne aktywnie zapisywane źródło goli/asyst jest `match_results.result_data.scorers`
(`type: 'goals'`) — stamtąd liczy się też gol przy nazwisku w składzie (`golyMap`
w `EventDetailClient.tsx`).

**Suma goli/asyst u strzelców nie może przekroczyć wyniku końcowego.**
`MatchResultForm` (`family === 'goals'`) blokuje zapis, gdy `Σ scorers.goals >
scoreA + scoreB` albo `Σ scorers.assists > scoreA + scoreB` — górna granica asyst to
łączna liczba goli w meczu, bo strzelcy nie mają przypisania do drużyny (walidacja
per-drużyna nie jest możliwa przy obecnym modelu danych).

**Nazwy drużyn: A/B w bazie, „Niebiescy"/„Czerwoni" + N/C w UI** — `lib/teamLabels.ts`
jest jedynym źródłem etykiet, używanym identycznie w składzie (`TeamsPanel`,
`PublishedTeamsCard`) i w wyniku (`MatchResultForm`). Dane w `event_participants.team`
i `match_results.score_a/score_b` zostają literami.

Statystyki **pomijają** uczestników ze statusem `observing`.

### Reputacja — dwa niezależne mechanizmy, nie jeden

**Publiczny profil gracza (`/gracz/[id]`)** — plakietka „Niezawodny" (`eventsJoined >= 5
&& noShows === 0`) i pasek frekwencji liczą się z `get_player_stats()` (RPC), która
agreguje `no_shows` z tabeli `player_reports` (`report_type = 'nie_przyszedl'`,
migracja `011`). Zapis do tej tabeli robi organizator/delegat z `can_manage_squad`
(`089`/`090`) w modalu „Kto nie przyszedł" na stronie meczu, po `resultsAvailable`
(`lib/attendance.ts`, `PoMeczuCard.tsx`) — świadomie osobny, dedykowany modal, nie
kontrolka w głównym widoku składu. Unikalny indeks
`(event_id, reported_participant_id, report_type)` (`091`) chroni przed podwójnym
zawyżeniem licznika przy powtórnym kliknięciu.

**`reliabilityPct()` (`lib/eventFeatures.ts`) to INNY, niezależny mechanizm** — liczy
frekwencję z tabeli `player_stats`, per seria cykliczna (`getGroupPlayerStats`), nie
per profil publiczny. Nie mylić obu — patrzą na różne tabele i różne konteksty
(mecz pojedynczy vs seria).

---

## Turniej: ściana logowania i uprawnienia

Moduł turniejowy (migracje `145`–`150`, `SHOW_TURNIEJE` włączona od 2026-09-16) zastąpił
dawny „BOJO Cup" (`029`/`030`, tabele skasowane migracją `151`) — pełny plan →
[funkcje.md](./funkcje.md#moduł-turniejowy-turnieje) i
[BACKLOG.md §6](../BACKLOG.md#6-turniej--stan-i-co-zostało).

**Od migracji `209` (2026-12-10) skład drużyny jest publiczny**, decyzja właściciela:
kafel „Gram w drużynie” prowadził zawodnika z linku do kłódki, a to on ma wejść do Bojo.
Za kontem zostaje „To ja”, dopisywanie do drużyny i statystyki w interfejsie. Opis niżej
mówi, jak było do `209`.

**Ściana logowania jest głównym mechanizmem zakładania kont w tym module**, nie efektem
ubocznym. Skład drużyny (`turniej_zawodnicy`) czyta wyłącznie zalogowany — polityka RLS
`auth.uid() IS NOT NULL`, egzekwowana w bazie, nie w interfejsie (klucz `anon` jest jawny
w paczce JS, więc bramka w komponencie nie chroniłaby przed nikim). Publiczne: nazwa
turnieju, lista drużyn (same nazwy), terminarz, wynik, tabela. Za ścianą: imiona i numery
w składzie, kto strzelił, kartki, MVP.

**Kontakt kapitana ma uprawnienia kolumnowe, nie tabelowe** — ta sama pułapka i to samo
rozwiązanie co `event_participants` od migracji `127`: `REVOKE SELECT (kolumna)` nic nie
robi, dopóki rola ma `SELECT` na całej tabeli. `145` najpierw zdejmuje `SELECT` z całej
`turniej_druzyny`, potem oddaje jawną listę kolumn — `kontakt_telefon`/`kontakt_email`
zostają poza nią. **Nowa kolumna w tej tabeli wymaga jawnego `GRANT SELECT`**, inaczej
milknie po cichu tak samo jak przy `event_participants`.

**Role — pięć, nie jedna etykieta.** Organizator (`turnieje.organizator_id`, zawsze pełne
uprawnienia, nawet bez wiersza w `turniej_osoby`), współorganizator (`moze_edytowac`),
prowadzący (`moze_prowadzic` — ogólny, LUB `turniej_mecze.prowadzacy_id` — punktowy na
jeden mecz, `146`), kapitan (`turniej_druzyny.kapitan_id`, zarządza WŁASNYM składem),
zawodnik. `mozeEdytowac` jest nadzbiorem pozostałych dwóch przełączników — dokładnie jak
przy delegatach meczu (`089`) i uprawnieniach w grupie (`092`). **Od migracji `210` (2026-12-11)**
dodawanie i usuwanie osób robi każdy z `moze_edytowac`, czyli organizator i współorganizatorzy
(`czy_zarzadza_turniejem()`), bo tak chce właściciel. Przekazanie organizacji i kasowanie turnieju
zostają przy organizatorze. Ceną jest łańcuch przekazywania, przed którym chroniło `145`:
współorganizator może nadać współorganizatora dalej.

**Kapitan zmienia własną DEKLARACJĘ, nie swoje MIEJSCE w turnieju** — ta sama zasada co
przy `event_participants` od migracji `132`. Polityka RLS „Druzyne edytuje kapitan"
pozwala mu zmienić dowolną kolumnę własnej drużyny (bo to jego wiersz), więc bez dodatkowej
ochrony mógłby sam wpisać sobie `status = 'przyjeta'`. Trigger `pilnuj_wlasnej_druzyny`
(`145`) po cichu przywraca `status`/`grupa_id`/`rozstawienie`/`pozycja_recznie`/
`wpisowe_oplacone_at` do poprzednich wartości, gdy zapisuje ktoś bez uprawnień
zarządzającego — zapis przechodzi (żadnego wyjątku), ale te pola zostają nietknięte.

**Jedna droga wejścia do drużyny — RPC `dolacz_do_druzyny_kodem()`.** Kapitanat drużyny
bez kapitana, przypisanie do wolnego wpisu składu („to ja" na `/t/[kod]`) i dopisanie
nowego zawodnika idą przez JEDNĄ funkcję `SECURITY DEFINER`, nie trzy osobne ścieżki po
stronie klienta — inaczej reguły (stan turnieju, limit składu, jedna osoba w jednej
drużynie na turniej) rozjechałyby się między nimi, tak jak omal nie rozjechała się reguła
pojemności zdublowana w trzech funkcjach `lib/events.ts`. Podwójne przypisanie tej samej
osoby do dwóch wolnych wpisów w tym samym turnieju zamyka dodatkowo indeks unikalny
`(turniej_id, user_id)` — działa niezależnie od tego, którą z dwóch dróg (RPC albo surowy
`UPDATE` na tabeli) ktoś spróbuje wejść.

### Dwa kody drużyny i kto je widzi (225)

`turniej_druzyny.kod_dolaczenia` (`/t/[kod]`) dopisuje ZAWODNIKA i działa wielokrotnie;
kod z `turniej_kody_kapitana` (`/k/[kod]`) oddaje KAPITANAT i działa raz. Kod zawodników
dostaje przez `getKodyDruzyn()` wyłącznie ten, kto prowadzi drużynę albo turniej, a wejście
z linku rozwiązuje `getDruzynaPoKodzie()` (RPC, bo gość kodu nie czyta, tylko go podaje).
**Nie czytaj kolumny wprost** ani przez `select('*')`: od `229` nie ma grantu, więc całe
zapytanie kończy się „permission denied”.

Link kapitana jest „wysłany” (`wyslany_at`), gdy organizator go udostępnił albo skopiował.
Bojo nie wie, czy dotarł, więc to steruje wyłącznie przypominaniem, niczym innym.

## Turniej: terminarz i drabinka (146)

Generator terminarza (kto z kim, w jakiej kolejności, na której arenie) to WYŁĄCZNIE
czyste funkcje w `lib/turniejFormat.ts` (`rozlosujGrupy`, `meczeKazdyZKazdym`,
`zbudujDrabinke`, `ulozHarmonogram`, `szacunekCzasu`) — baza (`zapisz_terminarz()`)
tylko PRZYJMUJE gotowy plan i pilnuje jego integralności. Ten sam podział jak przy
generatorze terminarza serii (`073`): logika bez efektów ubocznych jest testowalna bez
mockowania Supabase.

**Mecze drabinki odwołują się do SIEBIE NAWZAJEM, zanim którykolwiek istnieje w bazie.**
Ćwierćfinał M3 niesie `zrodlo_a_mecz_id` wskazujący na półfinał M9, który dopiero
powstanie w tym samym zapisie. Rozwiązanie: identyfikatory meczów nadaje PRZEGLĄDARKA
(`crypto.randomUUID()`, albo wstrzyknięty generator w testach) i `zapisz_terminarz()`
wstawia całą partię JEDNYM wielorzędowym `INSERT ... SELECT FROM jsonb_array_elements()`
— PostgreSQL sprawdza klucze obce dopiero PO zakończeniu całego INSERT-u, więc wzajemne
odwołania w jednej partii są poprawne. `zrodlo_a_mecz_id`/`zrodlo_b_mecz_id` są
samoreferencyjne (`turniej_mecze` wskazuje na `turniej_mecze`) — ten sam wzorzec jak
przy zwykłej relacji jeden-do-jednego w tej samej tabeli, tylko rozciągnięty na WIELE
wierszy naraz, wstawianych jedną partią.

**Wolne losy (drabinka niebędąca potęgą dwójki) wchodzą od razu jako `walkower`, nie
`zaplanowany`** — drużyna awansuje bez gry, stąd też kolumna `walkower_dla`.
**Wolny los nie jest jednak rozegranym meczem** (migracja `171`): rozpoznaje go
`czy_wolny_los()` w bazie i `czyWolnyLos()` w `lib/turniejWynik.ts` (walkower z jedną
drużyną i bez meczu-źródła po żadnej stronie). Nie blokuje `zapisz_terminarz()`, nie
liczy się do „Rozegrano już N meczów" w panelu, nie trafia na listę meczów publicznej
strony, a `KartaMeczu` pokazuje go jako „Wolny los" bez wyniku. Do 2026-11-08 pierwsza
wygenerowana drabinka z wolnym losem była przez to ostateczna.

**Kapitan drużyny (od `172`).** Link `/t/[kod]` wyłącznie dołącza: „to ja” przy wpisie
dopisanym ręcznie albo nowy zawodnik. Kapitanem drużyny zgłoszonej przez `/zglos` jest
zgłaszający; drużynę dodaną ręcznie prowadzi organizator i on wskazuje kapitana
(`ustaw_kapitana_druzyny()`, tylko zawodnik z kontem). Kapitan może przekazać funkcję.

**Szybki wynik ze strzelcami.** Wynik zawsze wynika z goli w historii meczu
(`przelicz_wynik_meczu()`, `147`). Szybki wynik bez strzelców zapisuje same kolumny
(`wpiszWynikMeczu()`, `wynik_recznie`); ze strzelcami kasuje dotychczasowe zdarzenia meczu
i wstawia jednym INSERT-em gole wskazanych strzelców plus gole bez strzelca do wyniku
(`goleZWyniku()` + `wpiszWynikZeStrzelcami()` w `lib/turniejMecze.ts`). Asysty nie są już
zbierane (od 2026-11-08), kolumna zostaje.

**Turniej próbny** (`173`) to zwykły turniej z markerem `[TURNIEJ-TEST]` na początku opisu
(`czyTurniejProbny()` w `lib/turnieje.ts`): bez kont w składach, więc bez powiadomień. Propagacja
zwycięzcy do kolejnej rundy siedzi w `propaguj_zwyciezce_dla()`, WOŁANEJ WPROST przez
`zapisz_terminarz()` dla każdego świeżo wstawionego meczu innego niż `zaplanowany` — nie
przez wyzwalacz `AFTER UPDATE`. Pierwsza wersja tej migracji próbowała odpalić propagację
przez „dotknięcie" (`UPDATE ... SET status = status`) świeżo wstawionych wolnych losów,
żeby zadziałał ten sam wyzwalacz co przy normalnym zakończeniu meczu — złapane RĘCZNYM
testem przed commitem: między świeżym `INSERT`-em a takim „dotknięciem" `OLD` i `NEW` są
identyczne, więc własny warunek wyzwalacza („to tylko powtórne dotknięcie, nic nowego do
zrobienia") blokował propagację przy PIERWSZYM, jedynym wywołaniu. Stąd rozdział: jedna
funkcja robocza (`propaguj_zwyciezce_dla`, wołana wprost i z wyzwalacza), wyzwalacz
`propaguj_zwyciezce()` zostaje cienką otoczką reagującą na PRAWDZIWĄ zmianę statusu przy
zakończeniu meczu na żywo (Etap 2).

**`przesun_terminarz()` odróżnia „nie ma takiego meczu" od „mecz jest, ale bez
godziny".** Obie sytuacje dają `NULL` z `SELECT zaplanowany_at INTO v_od ...`, więc samo
sprawdzenie `v_od IS NULL` myliłoby je w jeden komunikat — organizator widziałby „nie
znaleziono meczu" dla meczu, który realnie istnieje. Rozdzielone przez `FOUND`.

## Turniej: miejsca z grup i grupa finałowa (175)

**Kolejna faza istnieje, zanim wiadomo, kto w niej zagra.** Mecz drabinki albo grupy
finałowej niesie źródło „miejsce N w grupie G” (`zrodlo_a/b_grupa_id`,
`zrodlo_a/b_miejsce`) zamiast drużyny. Drużynę wpisuje baza, nie przeglądarka:
wyzwalacz `trg_wypelnij_z_grupy` po każdej zmianie wyniku meczu grupy woła
`wypelnij_z_grupy()`. Gdy WSZYSTKIE mecze grupy są rozstrzygnięte, wpisuje drużyny według
`kolejnosc_w_grupie()`; gdy któregoś brakuje (np. po „Popraw wynik”), czyści te miejsca.
Rusza wyłącznie mecze `zaplanowany`, więc rozegranego meczu fazy finałowej nie przepisze.

**Kolejność w grupie liczy baza tak samo jak `posortujTabele()`:** punkty, różnica, bramki
zdobyte, nazwa, a na końcu ręczna pozycja (`pozycja_recznie`). Rozjazd tych dwóch dałby
grupę finałową z drużyną, której tabela obok nie stawia na pierwszym miejscu. Zmieniasz
jedno, zmieniasz drugie.

**Grupa finałowa nie ma drużyn w `turniej_druzyny.grupa_id`.** Jej skład to drużyny w jej
meczach; drużyna należy dalej do swojej grupy eliminacyjnej. Dlatego tabela grupy
finałowej we froncie bierze drużyny z meczów, a losowanie i przenoszenie grup jej nie widzi.

**Grup „finałowych” może być kilka, a po nich drabinka.** Mikołajkowy Turniej OSiR
Tarnowo Podgórne (13.12.2026, `supabase/turniej_mikolajkowy_tarnowo_2026_12_13.sql`):
grupy A–C, potem dwie grupy półfinałowe D (1A, 2B, 1C) i E (2A, 1B, 2C) jako
`finalowa = true`, a mecz o 3. miejsce i finał biorą 2./1. miejsce z D i E. Format
`grupy_puchar`, więc podium daje finał (`podiumZDrabinki()`), nie tabela grupy. Sprawdzone
na bazie testowej: wyniki grup wypełniają D/E, wyniki D/E wypełniają finał. Przy DWÓCH
lub więcej grupach finałowych front nazywa je „półfinałowymi” (`rodzajGrupyFinalowej()`
w `lib/turniejEtykiety.ts`), a „Prowadź” i ekran na halę pokazują w „Fazie finałowej”
mecze wszystkich tych grup razem z drabinką (`czyMeczFazyKoncowej()`,
`naglowekFazyKoncowej()`); wcześniej brały tylko PIERWSZĄ grupę finałową.

**Cykl turniejów: jedna impreza, kilka turniejów (223).** Kategorie wiekowe z jednego
plakatu są OSOBNYMI turniejami spiętymi przez `turnieje.cykl_id`, a nie grupami jednego
turnieju: konto zgłasza jedną drużynę na turniej (trener dwóch roczników nie zapisałby
drugiej), a limit drużyn, status zapisów, godzina startu i podium są w turnieju jedne.
Wspólna jest tylko strona `/cykl/<slug>` (`lib/turniejCykle.ts`) i kafel na `/turnieje`
(`zwinCykle()`). Cykl zakłada na razie skrypt SQL, nie panel. Wzór:
`supabase/turniej_tur_jaktorow_cup_2027_02.sql`.
Zdjęcie (`setOkladkaCyklu()`) i dane strony cyklu (`zapiszDaneCyklu()`) zmienia organizator CYKLU albo admin, nie współorganizator
pojedynczej kategorii; okładek kategorii nie nadpisuje.
Organizatora, podpis „Organizuje …” i widoczność wszystkich turniejów cyklu zmienia naraz
`ustaw_cykl()` (231), **tylko admin**: w odróżnieniu od przekazania organizacji (183) nowy
organizator nie musi być wcześniej współorganizatorem. `organizator_widoczny` NULL to
dotychczasowa reguła (`czyUkrycOrganizatora()`), true/false ją nadpisuje. Dla osoby bez konta
admin tworzy link `/o/<kod>` (`utworz_zaproszenie_cyklu()`): po rejestracji i „Przejmij turniej”
ta osoba organizuje cały cykl. Link działa raz, na cykl jest najwyżej jeden; kodu nie da się
odczytać z tabeli, bo oddaje dane wszystkich drużyn.

**Ukryty skład (`turnieje.sklad_ukryty`, 223).** Wyjątek od publicznego składu (209),
dla turniejów dzieci. Granicą jest RLS: obcy dostaje pustą listę, więc ekran nie może
wtedy mówić „Skład jeszcze pusty”. Zawodnik widzi tylko SWÓJ wpis, nie kolegów, bo kod
dołączenia drużyny jest publiczny i dołączenie otwierałoby całą listę. Strzelcy znikają
kibicom razem z nazwiskami.

**Które miejsca (230).** `turnieje.miejsca_do_gry` to lista stawek (5, 7, 9…); `NULL` znaczy
„o wszystkie”, nie „o żadne”. Filtruje ją `meczeOMiejscaZGrup()`.

**Mecze o dalsze miejsca po dwóch grupach (227).** Ustawienie „Mecze o dalsze miejsca”
(`turnieje.mecze_o_miejsca`, tylko „grupy + puchar”). `meczeOMiejscaZGrup()` dokłada mecze
5-5, 4-4, 3-3 (faza `o_miejsce`) w osobnej kolejce PRZED drabinką, żeby półfinaliści mieli
przerwę. Na jednym boisku mecz o 3. miejsce idzie przed finałem. Grają drużyny bez awansu; ostatnia drużyna większej grupy nie ma pary. Przy trzech
i więcej grupach nie powstaje nic, a panel mówi dlaczego. Przy jednym awansującym mecz
drugich drużyn dostaje fazę `o_3_miejsce`, bo z niej podium bierze trzecie miejsce.

**Grupy „o miejsca” zamiast półfinałów.** Świąteczny Turniej Funinio, rocznik 2017
(Ruda Śląska 19.12.2026, `supabase/turniej_swiateczny_funinio_rocznik2017_ruda_slaska_2026_12_19.sql`):
grupy A i B, potem 1. i 2. miejsca każdy z każdym w grupie finałowej „1-4”, a 3. i 4.
w grupie „5-8”. Bez drabinki, format `grupy_finalowa`. Nazwa z zakresem miejsc
(`miejscaGrupy()` w `lib/turniejEtykiety.ts`, ten sam pomysł co „T1” → „Tura 1”)
zmienia podpis na „Grupa o miejsca 1-4” i wyłącza „półfinałową” przy kilku grupach
finałowych. Podium daje tabela grupy o miejsca od 1 (`tabelaPodiumGrupFinalowych()`
w `lib/turniejPodium.ts`), a bez takiej grupy pierwsza finałowa po NAZWIE. Wcześniej
strona brała pierwszą finałową z listy, którą `najpierwMoje()` przestawia pod drużynę
oglądającego, więc przy dwóch grupach finałowych podium zależało od tego, kto patrzy.
Panelowy „Wygeneruj od nowa” zna tylko JEDNĄ grupę finałową, dlatego taki terminarz
zakłada skrypt.

**„Popraw wynik” cofa, nie nadpisuje** (`cofnij_wynik_meczu()`): mecz wraca do
`zaplanowany` z wynikiem 0:0, bez zdarzeń, karnych, MVP i zwycięzcy, a drużyny w meczach
zależnych (źródło „zwycięzca meczu” albo „miejsce w grupie”) znikają. Nowy wynik idzie tą
samą drogą co pierwszy, więc propagacja (146, 175) nie ma osobnego wariantu „korekty”.
Gdy mecz zależny już się zaczął, funkcja odmawia: przepisanie drużyny w trwającym meczu
zostawiłoby jego zdarzenia przy drużynie, która w nim nie gra.

## Turniej: rozgrywka na żywo (147)

Konsola prowadzącego (`/turnieje/[id]/mecz/[meczId]`) zapisuje zdarzenia w
`turniej_zdarzenia`; wynik meczu liczy WYŁĄCZNIE baza (`przelicz_wynik_meczu()`,
wyzwalacz `AFTER INSERT OR DELETE`), nigdy komponent — konsola i ewentualny przyszły
import wyniku muszą liczyć identycznie, więc licząca funkcja jest jedna.

**Samobójczy dolicza się PRZECIWNIKOWI.** `druzyna_id` na zdarzeniu to drużyna
pechowego zawodnika (dzięki temu da się pokazać „samobójczy — Jan Kowalski, Drużyna
A"), ale w liczniku wyniku ten gol dopisuje się DRUGIEJ stronie. Lustro tej reguły
siedzi w `wynikZeZdarzen()` (`lib/turniejWynik.ts`) — do OPTYMISTYCZNEGO odświeżenia
konsoli, zanim odpowie serwer; baza i tak liczy jeszcze raz i to jej wynik wygrywa.

**Siatkówka/plażówka NIE korzysta z `turniej_zdarzenia`.** Tam liczy się WYGRANY SET,
nie pojedynczy punkt — dziesiątki punktów meczu zaśmiecałyby tabelę zdarzeń bez żadnej
korzyści, i tak nie obiecujemy klasyfikacji strzelców dla tych sportów (patrz
`turnieje-plan-srednie-klocki.md` §N). Konsola trzyma wynik seta w LOKALNYM stanie
komponentu i zapisuje go do `turniej_mecze.sety` (z `wynik_recznie = true`) po każdym
punkcie — świadomie NIE jest to odtwarzalne z jednego źródła prawdy: odświeżenie strony
w trakcie trwającego seta gubi tylko licznik BIEŻĄCEGO seta (ukończone sety i wynik
meczu zostają), bo to tanie i wystarczające rozwiązanie wobec realnego ryzyka
(prowadzący odświeża własny telefon w trakcie seta).

**Karne wyłącznie w fazie pucharowej — `zakoncz_mecz()` tego pilnuje, nie UI.**
Remis w `grupa`/`liga` jest normalnym wynikiem (`zwyciezca_id = NULL`). Remis w każdej
innej fazie wymaga karnych, inaczej `propaguj_zwyciezce` (146) nie miałby kogo przenieść
do kolejnej rundy — funkcja odmawia zakończenia meczu (`RAISE EXCEPTION`), gdy wynik
jest równy i karne nie rozstrzygają. UI pyta o karne WCZEŚNIEJ (`wymaganeKarne()` w
`lib/turniejWynik.ts`, ta sama reguła), więc w praktyce wyjątek jest siecią
bezpieczeństwa, nie ścieżką główną.

**Zdarzenie wolno dopisać/cofnąć TYLKO, gdy mecz jeszcze nie jest rozstrzygnięty** —
polityki RLS na `turniej_zdarzenia` sprawdzają dodatkowo `status IN ('zaplanowany',
'trwa')`. Bez tego dopisanie gola PO `zakoncz_mecz()` zmieniłoby wynik bez ponownego
wyznaczenia zwycięzcy, który liczy się raz, w momencie kończenia meczu — zwycięzca już
mógł awansować do kolejnej rundy.

**„Cofnij ostatnie" cofa jedno zdarzenie, nie cofa zakończenia meczu.** Świadomie: raz
zakończony mecz zostaje zakończony w tej iteracji modułu — odtworzenie stanu drabinki
sprzed propagacji zwycięzcy do kolejnej rundy jest ryzykowne (kolejny mecz mógł już
korzystać z tej drużyny) i nie ma go w planie. „Cofnij" dotyczy wyłącznie pomyłki przy
OSTATNIM kliknięciu w trwającym meczu.

**Konsola nie wymusza wskazania strzelca ani asysty.** Wskazanie zawodnika przy
golu/kartce jest OPCJONALNE, żeby zapisanie zdarzenia w trakcie gry dało się zrobić
jednym kliknięciem, gdy prowadzący nie zdążył/nie chce wybierać z listy — dopisany
później (Etap 3) picker asysty przy golu jest równie opcjonalny, z tego samego powodu.

## Liga: ten sam model co turniej, inne słowa i adres (2026-12-11)

Liga to rozgrywki dłuższe niż tydzień (`czyLiga()`: `data_konca - data_startu`), nie system
gry: `format = 'liga'` znaczy tylko „każdy z każdym” i bywa jednodniowym turniejem (zmiana
2026-12-25). Osobnej tabeli nie ma i nie będzie, bo zapisy
drużyn, składy, mecze na żywo i tabela działają tak samo. Różnią się trzy rzeczy:

- **słowo i adres**: `lib/rodzajTurnieju.ts` (`slowoTurnieju`, `sciezkaTurnieju`),
  adres `/ligi/<slug>` przepisywany przez `middleware.ts` na `/turnieje/<slug>`;
- **czas**: sezon trwa miesiącami, więc status to „Sezon trwa” z najbliższą kolejką,
  a mecz z datą w przeszłości bez wyniku jest **zaległy** (`czyZalegly`), nie „bieżący”.
  Bieżącą kolejkę liczy `biezacaKolejka()` i zaległe jej nie przesuwają;
- **termin meczu jest zmienny**: prowadzący przekłada mecz albo zostawia go bez terminu
  (`zaplanowany_at = null`, `czyBezTerminu`). Mecz bez terminu dalej liczy się do tabeli
  dopiero po wyniku, tak jak każdy inny.

## Turniej: tabela i statystyki (bez nowej migracji)

Tabela ligowa/grupowa i klasyfikacje indywidualne (strzelcy, asystenci, MVP) liczą się
WYŁĄCZNIE w przeglądarce (`lib/turniejTabela.ts`, `lib/turniejStatystyki.ts`) z już
pobranych meczów/zdarzeń — zero widoku SQL. Ten sam powód co przy generatorze
terminarza (146): widok czytałby tabele wprost, z pominięciem polityk RLS nałożonych
na `turniej_mecze`/`turniej_zawodnicy` — dwie drogi do tych samych danych to gwarancja,
że kiedyś się rozjadą.

**Tabela liczy się z fazy, nie z formatu turnieju.** Mecze `faza IN ('grupa','liga')`
idą do tabeli, reszta (`1/32`…`final`, `o_3_miejsce`) do drabinki — sprawdzane wprost
na każdym meczu, nie przez `turnieje.format`. Dzięki temu `grupy_puchar` (dziś: tylko
faza grupowa generowana automatycznie, patrz sekcja wyżej) dostanie drabinkę za darmo,
gdy tylko organizator (ręcznie, przyszły etap) doda mecze pucharowe — kod czytający
wynik nie będzie wymagał zmiany.

**Remis w tabeli liczy się z `zwyciezca_id IS NULL`, nie z porównania wyniku.** To samo
pole, które `zakoncz_mecz()` (147) ustawia raz, przy kończeniu meczu — dzięki temu
walkower (0:0, a jednak jest zwycięzca) liczy się poprawnie jako zwycięstwo, nie remis.

**Pozycja ręczna (`turniej_druzyny.pozycja_recznie`) jest zaprojektowana i przetestowana,
ale BEZ INTERFEJSU do jej ustawienia w tej iteracji.** `posortujTabele()` już respektuje
tę kolumnę (wstawia drużynę na wskazane miejsce, resztę sortuje kryteriami wokół niej) —
brakuje wyłącznie panelu, w którym organizator wpisałby wartość. Świadomy, ograniczony
zakres: to jest rozstrzygnięcie rzadkiego przypadku (remis bezpośredni, kartki —
kryteriów, których ta wersja NIE liczy), a nie ścieżka główna.

**Klasyfikacja pokazuje wyłącznie zawodników z choć jednym zdarzeniem.** Bojo nie
śledzi pełnego składu wyjściowego ani zmian — `mecze` w wierszu klasyfikacji to
PRZYBLIŻENIE (liczba różnych meczów, w których zawodnik ma choć jedno zdarzenie), nie
prawdziwa liczba rozegranych minut. Zawodnik bez ani jednego gola/asysty/kartki w całym
turnieju nie pojawia się w klasyfikacji wcale — tabela ma sens tylko dla tych, którzy
w niej COŚ zrobili.

**Statystyki graczy są za ścianą logowania, tabela drużyn nie jest.** Zakładka Wyniki
pokazuje tabelę/drabinkę każdemu (dane na poziomie DRUŻYNY są publiczne), ale sekcję
klasyfikacji indywidualnej — dopiero zalogowanemu, bo imiona zawodników czyta wyłącznie
`auth.uid() IS NOT NULL` (145). Bez tego rozróżnienia klasyfikacja dla niezalogowanego
po prostu wyszłaby PUSTA (brak nazwisk do dopasowania) zamiast wprost poprosić
o zalogowanie — myląca cisza zamiast jasnego komunikatu.

## Turniej: siatkówka, sety i małe punkty (200)

Powód: III Mikołajkowy Turniej MIX (Lipnica Wielka, 19.12.2026): 10 drużyn, każdy
z każdym, „2 sety do 15 z przewagą”, grane ZAWSZE oba sety. Skrypt zakładający ten
turniej: `supabase/turniej_mikolajkowy_lipnica.sql`. Punktacja (2026-12-06): 2:0 = 3 pkt,
1:1 = remis 1 pkt (`punkty_za_remis`), 0:2 = 0 pkt. Remis wychodzi sam: przy
`wszystkie_sety` mecz 1:1 kończy się bez zwycięzcy, a tabela liczy go jak remis.

**Zasady setów to podpowiedź, nie zamek.** `turnieje.liczba_setow`, `wszystkie_sety`,
`set_do_punktow` (domyślnie 3 / `false` / 25, czyli zwykła siatkówka do dwóch wygranych).
Konsola prowadzącego podświetla „Zakończ set”, gdy set osiągnął próg z przewagą dwóch
(`setOsiagnalProg()`), a po secie rozstrzygającym mecz (`meczRozstrzygnietySetami()`)
sama otwiera panel „Zakończ mecz”. Baza niczego nie sprawdza, tak jak przy zegarze (182):
na hali zdarzają się umowy, których żadna reguła nie przewidzi.

**`wszystkie_sety` = remis możliwy.** Przy dwóch setach wynik 1:1 to remis
(`zwyciezca_id IS NULL`, `punkty_za_remis`). `zakoncz_mecz()` (147) przepuszcza remis
w grupie i lidze, a w fazie pucharowej żąda karnych; turniej z parzystą liczbą setów
w drabince to dziś przypadek nieobsłużony (organizator wpisuje wtedy nieparzystą liczbę).

**Trzy drogi do wyniku siatkówki:** punkt po punkcie w konsoli, wynik seta wpisany po
secie (liczby w konsoli da się wpisać, potem „Zakończ set”) albo cały mecz po fakcie.
Przy grze do wygrania większości szybki wpis sam dokłada kolejny set przy 1:1 i nie
zapisze wyniku, który meczu nie rozstrzyga.

**Szybki wpis wyniku w siatkówce to punkty w setach, nie liczba setów.** Dawniej pole
„2:0” zapisywało tylko `wynik_a`/`wynik_b`, więc tabela nie znała małych punktów.
`wynikZSetow()` liczy wygrane sety z wpisanych punktów, odrzuca set zakończony remisem,
a `wpiszWynikMeczu()` zapisuje `sety` razem z wynikiem.

**Set w toku ma w `sety` znacznik `"trwa": true`.** Konsola zapisuje bieżący set przy
każdym punkcie, żeby wynik przetrwał odświeżenie. Bez znacznika (do 2026-12-02) po
przeładowaniu strony, także automatycznym co 10 s, bieżący set wyglądał jak zakończony,
a kolejny punkt dopisywał go drugi raz. `rozdzielSety()` oddziela set w toku od
zakończonych; po wczytaniu strony wraca on do licznika. Set w toku nie wchodzi do małych
punktów (`malePunkty()`, `male_punkty()`), a „Zakończ mecz” w trakcie seta najpierw go
zamyka.

**Kolejność w tabeli: punkty → bilans setów (bramek) → sety (bramki) zdobyte → bilans
małych punktów → nazwa.** Małe punkty to suma z `turniej_mecze.sety`; w sportach bez
setów zero po obu stronach, więc kolejność piłkarska się nie zmienia. Ta sama kolejność
w trzech miejscach: `posortujTabele()` i `miejscaWTabeli()` (front) oraz
`kolejnosc_w_grupie()` (baza, decyduje o awansie z grupy). Asercja bazy:
`supabase/test/turniej-male-punkty.sql`. Tabela pokazuje w siatkówce kolumny „S” (sety)
i „MP” (małe punkty) zamiast „B”.

**Układanie a kolejność (2026-12-28).** `lib/turniejFormat.ts` mówi, KTO z kim gra,
`lib/sposobyUkladania.ts` (`ulozTerminarz()`), KIEDY: mecze ze znanymi drużynami układa
sam (poprawny układ startowy i losowe zamiany z jawnym ziarnem, więc ten sam `wariant`
daje ten sam wynik), a drabinkę i grupę finałową stawia za nimi `ulozHarmonogram()`.
Przerwy z nazwą są omijane. `lib/ukladMeczow.ts` przestawia mecze: **godziny stoją,
mecze się ruszają**, więc zamiana ani wstawienie nie wydłużają dnia, a numery idą po
godzinie. `problemyUkladu()` rozróżnia blokady (nie da się zagrać) od uwag (da się, ale
warto wiedzieć); odrzucamy tylko NOWE blokady, żeby stary błąd dało się naprawić. Zapis:
`zapisz_kolejnosc_meczow()` (`233`), jedna transakcja; mecz, który już ruszył, odrzuca całość.

**Terminarz bez meczów pod rząd.** `ulozHarmonogram()` układa pierwszą falę każdej
kolejki z meczów bez drużyn z poprzedniej fali; przestawione mecze wymieniają się
numerami, żeby „M3” dalej grał przed „M4”. Bez tego na jednym boisku ostatni mecz
kolejki i pierwszy następnej potrafiły mieć wspólną drużynę.

**Numery meczów idą po godzinie (2026-12-20).** Generator numeruje fazę grupową grupa
po grupie (A: M1-M6, B: M7-M12…), a `ulozHarmonogram()` układa godziny kolejkami przez
wszystkie grupy. Na Rzeszowie (5 grup po 4) M7 grał o 9:00, przed M3 o 10:00. Dziś
`ulozHarmonogram()` na końcu przydziela ten sam zestaw numerów na nowo w kolejności
rozegrania (godzina, potem arena). Drabinka i grupa finałowa wiążą mecze po `id`, więc
podpisy „Zwycięzca M…” liczą się z nowych numerów. Terminarz zapisany wcześniej zmieni
numery dopiero po „Wygeneruj terminarz od nowa”.

## Turniej: ogłoszenia, BLIK i „zamień drużynę w ekipę" (150)

**Ogłoszenie jest publiczne, tak jak terminarz i wynik — nie jak skład.** `turniej_ogloszenia`
ma politykę SELECT `USING (true)`. To świadoma różnica wobec `turniej_zawodnicy`: skład
to dziesiątki imion i jest za ścianą logowania z powodów RODO i konwersji (patrz sekcja
wyżej), a ogłoszenie organizatora („Start opóźniony 15 minut") ma dotrzeć do każdego, kto
akurat patrzy na stronę turnieju, także bez konta. Piszą wyłącznie zarządzający
(`czy_zarzadza_turniejem()`) — to jest kanał organizatora do wszystkich, nie tablica
dyskusyjna.

**Powiadomienie o ogłoszeniu idzie do zawodnika, nie do kapitana.** Trigger notyfikuje
każdy wiersz `turniej_zawodnicy` z `user_id IS NOT NULL` w drużynie o statusie `przyjeta`
— nie tylko kapitanów. Ekipa turniejowa ma zwykle więcej niż jedno konto z dostępem do
telefonu; ograniczenie do kapitanów zostawiłoby resztę składu bez informacji, dokładnie
tak samo jak wpis na tablicy grupy (`group_posts`, 093) trafia do każdego
`group_members`, nie tylko do założyciela.

**BLIK organizatora żyje w osobnej tabeli z tego samego powodu co `event_blik` (120):**
RLS jest wierszowe, a `turnieje` ma politykę SELECT `USING (true)` — trzymanie numeru
telefonu bezpośrednio w tej tabeli wypuściłoby go do każdego, kto o turniej zapyta.
`turniej_blik` widzi zarządzający (ustawił numer) i kapitan KAŻDEJ drużyny w turnieju —
**nie tylko przyjętej**. To świadomie szersze niż ogłoszenia: drużyna na liście
rezerwowej może chcieć zapłacić wpisowe z góry, żeby nie stracić miejsca, gdy ktoś się
wycofa, więc widoczność numeru nie czeka na decyzję organizatora.

**Wpisowe bez podawania kwoty (migracja `204`, Lipnica 19.12).** `turnieje.wpisowe_bez_kwoty`
to trzeci stan obok „kwota” (`wpisowe_grosz > 0`) i „bez wpisowego”: wpisowe JEST
(pulpit pilnuje opłat i BLIK-a, kapitan widzi opłacone/nieopłacone), ale żadna publiczna
powierzchnia nie pokazuje liczby. Reguły w jednym miejscu, `lib/turniejWpisowe.ts`:
`maWpisowe()` zamiast `wpisoweGrosze > 0`, `kwotaWpisowego()` (null przy ukrytej kwocie),
`etykietaWpisowego()`. Nowe miejsce wypisujące wpisowe ma iść przez te funkcje, inaczej
kwota wycieknie właśnie tam.

**Wpisowe „opłacone" istniało od Etapu 0 (`wpisowe_oplacone_at`, `setWpisowe()`), ale bez
przycisku.** `turniej_druzyny.wpisowe_oplacone_at` i funkcja zapisująca ją były gotowe od
migracji `145` — czekały wyłącznie na miejsce w interfejsie. Panel dostał je dopiero
teraz (zakładka Drużyny — plakietka „Opłacone ✓ / Nieopłacone" obok każdej przyjętej
drużyny), razem z numerem BLIK, bo dopiero para „gdzie zapłacić" + „kto już zapłacił" ma
sens dla organizatora. Ten sam wzorzec co przy migracji `146`, gdzie `createdAt`/`updatedAt`
czekały w typie na pierwszego konsumenta.

**„Zamień drużynę w ekipę" to przycisk KAPITANA, nie organizatora turnieju.** RPC
`zamien_druzyne_w_ekipe()` sprawdza wprost `d.kapitan_id = auth.uid()` — nie
`czy_zarzadza_turniejem()`/`czy_zarzadza_druzynami()`. Gdyby organizator mógł zrobić to
za kapitana, zakładałby grupy z cudzych drużyn bez pytania nikogo o zgodę; to jest
decyzja kapitana o WŁASNYM zespole, nie administracyjne domknięcie turnieju. Nowa
`groups.sport`/`city` dziedziczy z turnieju, `name` z nazwy drużyny (albo własnej, jeśli
kapitan ją poda) — kapitan wchodzi jako założyciel przez istniejący trigger
`add_group_creator_as_member` (044), reszta składu z `user_id` dopisywana jest wprost do
`group_members`, bo ta tabela nie ma polityki INSERT dla zwykłego użytkownika od
migracji `094` (jedyna droga samodzielnego wejścia to kod zaproszenia). Zawodnicy bez
konta (wpisani samym imieniem) zostają w turnieju — RPC nie ma jak założyć im konta ani
dodać do grupy.

**Domknięcie: stary „BOJO Cup" skasowany fizycznie, nie tylko z frontu.** Migracja `151`
usuwa `tournaments` i sześć tabel `tournament_*` razem z ich funkcjami
(`admin_team_contacts`, `tournament_team_count`, `shared_availability_days`) — front
zniknął już w Etapie 0 (2026-09-13), ale tabele zostały świadomie, dopóki nowy moduł nie
zastąpił go w całości. `SHOW_TURNIEJE` odmraża się w TYM SAMYM PR-ze co ta migracja: nie
ma okresu przejściowego, w którym oba moduły turniejowe byłyby jednocześnie „prawie
gotowe".

## Turniej: galeria zdjęć i sponsorzy (159)

Pełny plan → [turniej-galeria-sponsorzy-plan.md](./turniej-galeria-sponsorzy-plan.md). Ta
migracja to Etapy 1–5 tego planu (schemat, RLS, typy, `lib/`) — okładka (Etap 0) już
zrobiona osobno, wcześniej; komponenty ekranowe (Etapy 6–8) idą osobnym PR-em.

**Nowy bucket `turniej-media`, świadomie NIE `covers`.** `covers` (migracja `046`) ma
politykę `storage.objects` wyłącznie po `bucket_id` — każdy zalogowany użytkownik może
dziś nadpisać albo skasować CUDZE zdjęcie w tym buckecie, bo nic w polityce nie sprawdza,
czyj to obiekt. To znany, nie naprawiony przy okazji dziurawy stan (zbyt duże ryzyko na
poszerzenie tego PR-a). Zamiast go dziedziczyć, `turniej-media` dostaje politykę PO
ŚCIEŻCE: obiekt leży pod `turnieje/<turniej_id>/{galeria|sponsorzy}/<uuid>.<ext>`, a
polityka czyta drugi segment (`storage.foldername(name)[2]`) jako `turniej_id` i woła nim
`czy_zarzadza_turniejem()` — tę samą funkcję, co polityki na zwykłych tabelach turnieju.
Nie da się wgrać pliku pod cudzy turniej, nawet znając jego UUID.

**Baza trzyma ścieżkę, nie URL.** `turniej_zdjecia.sciezka`/`turniej_sponsorzy.sciezka_logo`
trzymają klucz obiektu w Storage; `lib/turniejGaleria.ts` liczy publiczny adres przy
KAŻDYM odczycie (`getPublicUrl()`), zamiast trzymać gotowy URL w kolumnie. Powód: każdy
upload dostaje nową ścieżkę (UUID w nazwie pliku, nie nadpisanie w miejscu jak
`CoverUpload`), więc nie ma tu problemu cache'owania, który `CoverUpload` rozwiązuje
dopiskiem `?t=<timestamp>` — a liczenie adresu przy odczycie eliminuje drugie źródło
prawdy (ścieżka + URL, które mogłyby się rozjechać, gdyby ktoś kiedyś zmienił nazwę
bucketu).

**Pierwszy w repo test RLS na poziomie Storage** (`supabase/test/rls.sql`) ujawnił, że
atrapa Supabase (`supabase/test/shim.sql`) nie miała `ENABLE ROW LEVEL SECURITY` ani
GRANT-ów (łącznie z `GRANT USAGE ON SCHEMA storage`) na `storage.objects` — dokładnie ta
sama pułapka „fałszywego spokoju", przed którą ostrzega uwaga o `ALTER DEFAULT PRIVILEGES`
w `AGENTS.md`, tylko jeden schemat wcześniej. Bez USAGE na schemacie każde zapytanie
kończyło się „permission denied for schema storage" NIEZALEŻNIE od polityki, a
`_oczekuj_odmowe()` łapie ten błąd tak samo jak odbicie przez RLS — czyli test „obcy nie
wgra pliku" przechodził od razu, ale z niewłaściwego powodu. Naprawione w shimie, nie
w migracji: to stan atrapy testowej, nie produkcji (Supabase daje to z automatu).

**Ten bucket i te polityki żyły dwa dni — patrz sekcja niżej.** `turniej-media` w
Supabase Storage nigdy nie został realnie założony w Dashboardzie, zanim właściciel
zdecydował się na Cloudflare R2 zamiast niego (migracja `161`). Powyższy opis zostaje
jako zapis DECYZJI (dlaczego ścieżka-jako-granica-dostępu, nie sam `bucket_id`) — ten
sam wzorzec wrócił w polityce autoryzacji na R2, tylko wykonywanej w Node, nie w RLS.

## Turniej: media (zdjęcia, logotypy sponsorów) na Cloudflare R2 (161)

**Zamiast Supabase Storage — R2.** Decyzja właściciela 2026-09-23, dwa dni po migracji
`159`: koszt transferu i osobny limit magazynu od reszty Supabase Storage. Dotyczy
WYŁĄCZNIE galerii i logotypów sponsorów turnieju — `covers` (okładki meczów/grup/
turniejów) i `avatars` zostają na Supabase Storage bez zmian, to jest decyzja o jednym
buckecie, nie o całej architekturze przechowywania plików.

**To DRUGI w repo endpoint, który naprawdę sprawdza tożsamość po stronie serwera** —
`AGENTS.md` opisuje architekturę jako „brak własnego backendu" z jednym wyjątkiem,
`/api/geocode` (proxy do Nominatim, nikogo nie autoryzuje, tylko dokłada nagłówek,
którego przeglądarka nie może ustawić). `/api/turniej-media/upload-url` i
`/api/turniej-media/delete` są inne z natury: R2 nie ma pojęcia o Supabase, nie ma RLS
ani `auth.uid()` — ktoś musi sprawdzić uprawnienia, ZANIM wyda podpisany URL do zapisu,
bo inaczej każdy z kontem Bojo mógłby wgrywać pliki pod dowolny turniej.

**Jedno źródło prawdy o uprawnieniach, nie druga implementacja.** Endpoint nie
odtwarza reguły „kto zarządza turniejem" w Node — zamiast tego tworzy klienta
Supabase z `Authorization` ustawionym na token UŻYTKOWNIKA (nie `service_role`) i woła
`czy_zarzadza_turniejem()` przez RPC, dokładnie tak, jak zrobiłby to PostgREST wywołany
z przeglądarki. Gdyby reguła kiedyś się zmieniła w bazie, endpoint zmienia się z nią
automatycznie — nie trzeba pamiętać o dwóch miejscach, tak jak ostrzega wzorzec
`kworumPotwierdzen.test.ts`/`ogImageJednoZrodlo.test.ts` dla innych duplikatów logiki
w tym repo.

**Ścieżka jako granica dostępu, teraz w Node zamiast w polityce SQL.**
`turniejIdZeSciezki()` (`app/api/turniej-media/_wspolne.ts`) wyciąga UUID turnieju
z drugiego segmentu ścieżki (`turnieje/<turniej_id>/{galeria|sponsorzy}/<uuid>.<ext>`)
i dopiero ten UUID idzie do `czy_zarzadza_turniejem()` — funkcja zwraca `null` (czyli
„odmowa"), gdy kształt się nie zgadza, zamiast zgadywać. To ta sama ścieżka i ten sam
wzorzec, co miała polityka `storage.objects` z migracji `159`, zanim ją skasowała `161`.

**Sam plik leci z przeglądarki PROSTO do R2, nie przez Vercel.** Endpoint wystawia
WYŁĄCZNIE podpisany URL (`PutObjectCommand` + `getSignedUrl`, ważny 5 minut) —
przeglądarka robi `PUT` bezpośrednio na `*.r2.cloudflarestorage.com`. Powód: request do
funkcji serwerowej na Vercelu ma limit rozmiaru i czasu wykonania, a przepuszczanie
przez nią zdjęć byłoby dodatkowym kosztem bez żadnej korzyści — jedyne, co Node musi
zrobić, to autoryzować i podpisać, nie widzieć bajtów pliku.

**Odczyt jest publiczny i idzie POZA bazą i POZA endpointem**, wprost pod
`NEXT_PUBLIC_R2_PUBLIC_URL` (Public Development URL bucketu w R2) — ten sam model co
publiczny bucket w Supabase Storage (`covers`), tylko inny dostawca. CORS na buckecie
pozwala każdemu originowi (`AllowedOrigins: ["*"]`), bo Vercel generuje inny adres
podglądu dla każdego PR-a i nie da się ich wymienić z ręki — realne bezpieczeństwo
zapisu trzyma podpisany URL (krótki czas życia, wystawiony po autoryzacji), nie CORS.
Odczyt (`GET`) nie jest w ogóle podpisywany ani ograniczony CORS-em z poziomu
przeglądarki (`<img src>` nie podlega CORS) — bucket jest publiczny do czytania z
założenia, jak `covers`.
