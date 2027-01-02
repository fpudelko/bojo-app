# Inwentarz funkcji

Co aplikacja potrafi, gdzie to leży i **czy użytkownik to widzi**. Status wobec wizji →
[wizja.md](./wizja.md#2-status-implementacji).

---

## Flagi funkcji

**Najczęstsze źródło pomyłki w tym repo: „funkcja nie działa" — a ona działa, tylko jest
schowana.** Zanim uznasz coś za niezbudowane, sprawdź tę tabelę.

| Flaga | Wartość | Co chowa | Gdzie warunkuje |
|---|---|---|---|
| `SHOW_TURNIEJE` | `true` | Moduł turniejowy — **włączona ponownie 2026-11-30** (decyzja właściciela po turnieju „Gramy dla Marysi” 28.11, przed serią turniejów mikołajkowych; wcześniej wyłączona 2026-09-17). Trasa `/turnieje` **odpowiada normalnie** — znikają wyłącznie wejścia w nawigacji. Plan → [turnieje-plan-duze-klocki.md](./turnieje-plan-duze-klocki.md) | `app/moje-gry/page.tsx` (link „🏆 Turnieje”), `app/profil/page.tsx` (wiersz „Turnieje”). **Od 2026-11-21** oba wejścia widzi mimo flagi każdy, kto organizuje, współorganizuje albo gra w turnieju, oraz admin (`lib/useMamTurnieje.ts`) |
| `SHOW_GAME_ALERTS` | `true` | nic — **włączona 2026-09-12** (powód wyłączenia, brak kanału dostarczania, zniknął: poczta i web-push działają) | `app/wydarzenia/EventsListView.tsx` (pusty stan listy), `components/map/VenueExplorer.tsx` (`/mapa`), `components/profil/MojeAlerty.tsx` (`/profil`), `app/boisko/[id]/VenueDetailClient.tsx` (**od 2026-09-21**, pusty stan „Nadchodzące mecze") |
| `SHOW_TURNIEJ_OGLOSZENIA` | `false` | Ogłoszenia organizatora na stronie turnieju (lista na Info, pasek „Ogłoszenia (N)” na innych zakładkach). **Wyłączona 2026-11-21** przed przekazaniem turnieju w Luboniu; dane i wyzwalacz powiadomień zostają | `app/turnieje/[id]/TurniejClient.tsx` |
| `SHOW_MIN_PLAYERS_THRESHOLD` | `false` | Toggle progu „gra się odbędzie" i werdykt „Gramy ✓ / Brakuje N do minimum" (wyłączona 2026-08-21, produktowa decyzja — `events.min_players` i logika zostają) | `EventCapacityFields.tsx` (kreator + edycja), `CzyGramyPanel.tsx` |
| `FEATURE_RESERVATIONS` | z env `NEXT_PUBLIC_FEATURE_RESERVATIONS` | Rezerwacje obiektów | `LeafletMapImpl.tsx`, `app/admin/[fieldId]/page.tsx` |

`FEATURE_RESERVATIONS`: `frontend/src/config/features.ts` (zmienna środowiskowa).
Pozostałe: `frontend/src/lib/features.ts` (stałe w kodzie).

Do 2026-12-23 była tu jeszcze flaga `SHOW_SMS_FEATURES`. **Usunięta:** stan SMS-ów trzyma baza (`konfiguracja_sms.tryb`, migracja `224`), patrz [SMS do gościa bez konta](#sms-do-gościa-bez-konta-224).

**Gry cykliczne (stałe gierki) nie mają już flagi — usunięte całkowicie (decyzja
właściciela, runda 9, 2026-09-27).** Nie chowamy modułu, tylko go nie ma: tabele
`recurring_events`/`recurring_event_invites`, cały panel `/cykliczne/[id]`, kreator
`/cykliczne/nowe`, edge function `send-invites` i kafelek „Wydarzenie cykliczne" w
kreatorze meczu poszły z kodu (migracje `166`/`167`). Trasa `/cykliczne` i
`/cykliczne/[id]` zostają jako gołe przekierowania na `/moje-gry` na jeden release,
żeby stare linki (zakładki, powiadomienia) nie kończyły się błędem 404 — nic więcej
tam nie ma. Data-matematyka współdzielona z niezależną funkcją „Powtórz mecz"
(`nastepnyTermin()`, `domyslnyTerminPowtorki()`, `dniDo()`) zostaje w
`lib/recurring.ts`.

**Rezerwacje mają drugą furtkę per obiekt:** `showBookingForField()` zwraca `true`, jeśli
flaga globalna jest włączona **albo** dany obiekt ma `fields.booking_enabled = true`.
Czyli rezerwacje można włączyć pojedynczemu boisku bez odmrażania całej funkcji.
**Od 2026-12-23 żadna z tych furtek nie pokazuje rezerwacji graczom:** cały stary moduł
(`/obiekt/*`, `/rezerwacje`, `/admin/[fieldId]`, „Zarezerwuj termin” na stronie obiektu)
widzi tylko admin, niezależnie od flagi (`TylkoAdmin`, `rezerwacjeTylkoAdmin.test.ts`).

**Flagi ukrywają wejścia, nie trasy.** `robots.ts` blokuje skanowanie trasy za wyłączoną
flagą, a trasy za flagami nie trafiają do `llms.txt` ani do `sitemap.ts`: reklamowanie ich
wyszukiwarce obiecuje coś, czego użytkownik nie znajdzie w interfejsie. `/turnieje` zeszło
z tej listy 2026-09-16 razem z odmrożeniem `SHOW_TURNIEJE`, a **wróciło na nią
2026-09-17**, gdy flaga została wyłączona ponownie — wpis zniknął z `llms.txt`, a
`/turnieje` dołączyło do `DISALLOW` w `robots.ts`. **Od 2026-11-30** flaga jest znowu
włączona: `/turnieje` wróciło do `llms.txt` i zeszło z `DISALLOW` (kreator, panel i zgłoszenie
zostają zablokowane). Pilnuje tego `npm run check:docs`
(sekcja 2). `/cykliczne` też siedzi w `DISALLOW`, ale z innego powodu, patrz wyżej:
moduł nie jest schowany, jest usunięty, a trasa tylko przekierowuje.

---

## Rezerwacje obiektów: grafik dla zarządcy (tylko admin, od 2026-12-23)

Panel, który Bojo pokazuje obiektom sportowym, żeby sprawdzić, czy chcą prowadzić w nim
rezerwacje. **Widzi go wyłącznie admin** (decyzja właściciela): bramka `TylkoAdmin`
w `layout.tsx`, w bazie RLS. Inni dostają „Nie ma takiej strony”.

| Trasa | Co robi |
|---|---|
| `/admin/rezerwacje` | Lista obiektów z włączonym grafikiem |
| `/admin/rezerwacje/nowy` | Obiekt z katalogu → boiska, cennik, wymagania wobec rezerwującego |
| `/admin/rezerwacje/[id]` | Panel obiektu: Grafik, Cennik i godziny, Boiska i ustawienia |
| `/boisko/[id]/rezerwuj` | Klient: dzień, długość, wolna godzina, kontakt → prośba (`id` = UUID) |
| `/admin/rezerwacje/pokaz/rezerwuj` | To samo na obiekcie pokazowym; prośba wpada do pokazowego grafiku |
| `/admin/rezerwacje/pokaz` | Ten sam panel na zmyślonych danych w pamięci, na rozmowy z obiektami. Nic nie zapisuje |

- **Projektowany pod komputer w recepcji.** Od `lg` wypełnia okno bez paska Bojo: menu
  i kalendarz po lewej, grafik w środku, prośby i szczegóły po prawej. Przewija się
  sam grafik. Na telefonie te same funkcje, szczegóły w arkuszu od dołu.
- **Grafik:** dzień (kolumny = boiska) albo tydzień (jedno boisko). Rezerwację wpisuje się,
  przeciągając myszą po wolnych godzinach; na telefonie stuknięcie bierze godzinę.
  Powtarzanie co tydzień albo codziennie; zajęte terminy serii można pominąć.
- **Cennik** maluje się stawką po siatce tygodnia. Niepomalowana godzina = zamknięte.
  Zmiana cennika nie rusza przyjętych rezerwacji.
- **Zarządca nie podlega wymaganiom kontaktu** wpisując rezerwację z telefonu. Telefon,
  e-mail, konto i „potwierdzaj od razu” dotyczą próśb od klientów.
- **Klient** widzi wolne godziny z ceną na 60 dni i wysyła prośbę. Obiekt ma 48 godzin,
  potem prośba wygasa. O decyzji, zmianie i odwołaniu klient dostaje mail. Wejście:
  przycisk na stronie obiektu i „Zobacz jako klient” w panelu, oba tylko dla admina.
- Panel sam odświeża grafik co minutę.
- **Czego nie ma:** otwarcia dla graczy, powiadomień dla obiektu, odwołania przez
  klienta, płatności online i kont zarządców. Rozmowy z obiektami → [outreach-obiekty.md](./outreach-obiekty.md). Kolejność prac → [BACKLOG.md](../BACKLOG.md).

Kod: `components/rezerwacje/`, `lib/rezerwacjeObiektu.ts` (czysta logika),
`rezerwacjaGracza.ts` i `rezerwacjaGraczaApi.ts` (strona klienta), `rezerwacjeObiektuApi.ts` (Supabase), `rezerwacjeObiektuPokaz.ts` (pokaz). Oba źródła
spełniają ten sam interfejs `ZrodloGrafiku`, więc ekran nie wie, na czym działa.

## Rozgrywki robocze (tylko autor, od 2026-12-28)

`/admin/rozgrywki` to narzędzie jednej osoby do prowadzenia turnieju na kilka tygodni,
w którym drużyny wybierają termin z puli godzin. **Graczy tu nie ma:** autor wpisuje
wszystko sam, a kapitanom wkleja gotową wiadomość z wolnymi godzinami.

- **Widzi je tylko autor**, i tylko jako admin. Inny admin nie widzi ani wiersza (RLS, `232`),
  dlatego trasy celowo nie ma w `lib/adminLinks.ts`; pilnuje tego `rozgrywki.test.ts`.
- **Format:** 16 albo 32 drużyny, grupy po 4, po dwa tygodnie na rundę, od półfinałów jeden
  dzień. Rywale z grupy mogą spotkać się ponownie dopiero w finale albo w meczu o 3. miejsce.
- **Drabinka liczy się z wyników przy każdym odczycie** (`policz()` w `lib/rozgrywki.ts`), nie
  jest zapisana. Dlatego wyniku, od którego zależy rozegrany już mecz, nie da się zmienić
  (`blokadaZmiany()`).
- **Remis o awans** we wszystkich kryteriach czeka na decyzję, nie rozstrzyga go alfabet.
- **Wycofana drużyna** przegrywa resztę meczów 0:3; przed pierwszym wynikiem można ją zastąpić
  rezerwową.
- `/admin/rozgrywki/pokaz`: przykład w pamięci, nic nie zapisuje.

## Propozycja turnieju (tylko admin, od 2026-12-28)

`/admin/turniej` pokazuje adminom proponowany format: grupy po 3 drużyny w jeden wieczór,
pierwsza do 1/8, druga do baraży, trzecia odpada. Strona ma symulator wieczoru, zmyślony sezon
i grafiki rysowane z linii boiska i litery B z logo.

- **Miejsce, daty, kwoty i pytania są w bazie** (`strony_robocze`, klucz `turniej`, `234`), nie
  w kodzie: repo jest publiczne. Bez wiersza strona pokazuje sam format. Nie dopisuj tych danych
  do `content/` ani do komponentu.
- Liczenie: `lib/turniejTrojki.ts`. To osobny format od `lib/rozgrywki.ts` (grupy po 4).

## Ukryty turniej i baraże (od 2026-12-28)

- **„Tylko admin”** to trzecia opcja w Ustawienia → Kto widzi turniej, widoczna tylko dla admina
  (`widocznosc = 'ukryty'`, `235`). Granicę trzyma RLS: turniej, drużyny i mecze czyta wyłącznie
  admin. Organizator bez roli admina też go nie zobaczy. Działa tylko link z identyfikatorem.
- **Baraże:** grupa `finalowa` o nazwie „Baraż 1” (`czyBaraz()`). Drugie miejsca wchodzą do niej
  jako „miejsce w grupie”, a jej zwycięzca do drabinki; awans liczą te same wyzwalacze co przy
  grupie finałowej (`175`). **Generator ich nie układa**, więc panel odmawia losowania grup
  i układania terminarza od nowa, zamiast po cichu skasować baraże.

## Sparingi: drużyna szuka rywala (od 2026-12-29)

Kroki 1 i 2 z trzech: ogłoszenia, zgłoszenia i składy obu drużyn. Otwarte dla wszystkich od
migracji `245`. W interfejsie nie ma flagi; wyłącznikiem awaryjnym jest funkcja w bazie,
`sparingi_dostepne()`: zwróci `false`, a listy będą puste i zapisy odrzucone.

- **Trasy:** `/sparingi/nowy`, `/sparingi/[id]`, `/sparingi/[id]/edytuj`; wszystkie `noindex`.
  W `robots.txt` zamknięte są tylko kreator i edycja, bo roboty podglądu linku słuchają tego pliku. Zły albo stary adres pokazuje „Nie ma tu żadnego sparingu”.
- **Bez konta** można oglądać ogłoszenia i dołączyć do składu z linku; „Nowy sparing” i „Zagramy” prowadzą do logowania.
- **Wejścia:** „Sparing” w przełączniku kreatora (`PrzelacznikTworzenia`), „Szukaj”
  (`VenueExplorer`: karty między meczami według godziny, filtr Wszystko / Mecze / Sparingi,
  bez terminu na końcu listy) i „Twoje sparingi” w `/moje-gry`.
- **Własny format i czas:** „Inny” przy „Ilu na ilu” otwiera pole (1 do 15), przy „Ile gramy” też (15 do 480 minut).
- **Sparingów nie ma na mapie jako pinezek** ani w alertach o nowych meczach.
- **Filtry meczów działają też na sparingi.** Przy promieniu do kilometrów szukającego
  dochodzą kilometry, które drużyna sama chce przejechać (`filtrujSparingi()`).
- **Strona sparingu** pokazuje jedną kartę stanu naraz (`Stan` w `SparingClient.tsx`).
  Rywal nigdy nie widzi liczby zapisanych ani składu. Teksty: „wymaga akceptacji”,
  nie „kapitan wybiera”.
- **Skład drużyny** (`SkladDruzyny.tsx`, migracja `242`): licznik, lista, zakładka Rozmowa.
  Kapitan wysyła swoim link `/sparingi/[id]?sklad=<kod>`, dopisuje osoby bez konta, usuwa,
  zmienia limit i może sam nie grać. Zawodnik z linku widzi „Dołącz” i „Nie mogę”, nigdy
  „Zagramy”. Kod w adresie przeżywa logowanie (`BrakSparingu`). Gdy jest rywal, a brakuje
  ludzi, dużą kartą jest „Brakuje N” z „Wyślij swoim”, a udostępnianie u góry też daje link
  dla swoich.
- **Do składu bez konta** (`244`, `OknoDolaczenia`): imię i opcjonalny e-mail. Token wpisu leży
  w `localStorage` (`bojo:sparing-wpis:<id>`) i w linku z maila (`&wpis=`), więc ta sama osoba
  wraca, wypisuje się, a po zalogowaniu przenosi wpis na konto. Rozmowy składu bez konta nie ma.
- **Podgląd linku** (`sparingMeta.ts`, `opengraph-image.tsx`): drużyna, termin, miejsce, koszt
  i stan. Link dla swoich ma tytuł „Dołącz do składu …”; obrazek jest wspólny, bo nie zna
  parametrów adresu.
- **Administrator usuwa ogłoszenie** na dole strony sparingu, z opcjonalnym powodem
  (`usun_sparing_jako_admin()`, `248`). Kasuje na dobre, bo odwołany sparing dalej
  pokazuje swoją treść pod linkiem.
- **Rozmowa składu** używa `RozmowaWydarzenia` z propem `zrodlo`; pełny ekran:
  `/rozmowy/sparing/[id]`, wpis na liście `/rozmowy` i w plakietce (typ `sparing`).
- **Numer kapitana** (domyślnie wymagany) potwierdza to samo okno co przy meczu:
  `usePotwierdzenieNumeru()` z `null` zamiast meczu.
- **Powiadomienia** `sparing_zgloszenie`, `sparing_odpowiedz`, `sparing_zmiana`,
  `sparing_odwolany`, `sparing_sklad` (kapitan: komplet albo ubytek), `wiadomosc_w_skladzie`
  (najwyżej raz na godzinę), `sparing_przypomnienie` (dzień przed).
  Osoby bez konta z adresem dostają to samo mailem (powód `sparing` w `powiadom-goscia`).

Reguły → [domena.md](./domena.md#sparingi-241). Makieta i ustalenia → [makiety.md](./makiety.md).

## Asystent AI (dla zalogowanych od 2026-12-29)

Tworzy mecz, sparing albo turniej z rozmowy i odpowiada na pytania o Bojo. **Dopytuje o to, co
konieczne, a powstaje to dopiero po kliknięciu „Utwórz mecz” / „Opublikuj sparing” / „Utwórz turniej”** na
podsumowaniu. Opcje (cena, bramkarze, zasady) ustawia się po utworzeniu.

- **Zlecenia, nie pogawędka** (decyzja właściciela po uwagach z testów, 2026-12-28).
  Pierwszy ekran (`PoczatekAsystenta.tsx`) mówi, co napisać i kto zatwierdza, a pod
  spodem pokazuje pomniejszony przykład: obawa „automat coś namiesza” ma zniknąć, zanim
  ktoś cokolwiek napisze. Przyciski z zadaniami były tu przez jeden dzień i właściciel
  zamienił je na wyjaśnienie. Nie wracaj do nich, do „Zapytaj Bojo” ani do powitania.
- **Klawiatura na telefonie.** Tło okna sięga poza dół ekranu, a do widocznego obszaru
  przycięta jest tylko treść. Okno przycięte w całości odsłaniało stronę między polem
  a klawiaturą, bo Safari nie wlicza tam pływającego paska adresu.

- **Wejścia.** Plus „Nowy” na środku dolnego paska (na komputerze przycisk „Nowy”) dla
  kogoś, kto chce coś utworzyć, znak zapytania obok dzwonka (`PrzyciskAsystenta.tsx`) dla
  kogoś, kto nie wie, jak coś zrobić, i wiersz „Opisz mecz, a ja go utworzę” nad
  formularzami (`WejscieAsystenta.tsx`). Okno jest jedno, różni się
  ekran startowy: plus pokazuje przykład tworzenia, znak zapytania gotowe pytania o Bojo
  (`PoczatekPytan.tsx`). W obu można i pytać, i tworzyć. Kto nie ma
  konta, ma pod plusem dawny formularz meczu i nie widzi znaku zapytania. Formularze zostają w oknie pod „Wolisz
  formularz?”. Karta do wklejania („Masz już ogłoszenie?”) została usunięta decyzją
  właściciela. Celowo nie dymek czatu: dymek znaczy rozmowy z ludźmi.
- **Ekipa.** Okno otwarte na stronie ekipy tworzy mecz tej ekipy i podpowiada jej sport
  oraz boisko.
- **Okno** (`OknoAsystenta.tsx`): na telefonie prawie cały ekran, od 768 px panel po
  prawej; od 1024 px strona robi mu miejsce (`html[data-asystent]` w `globals.css`).
  Zamknięcie nie kasuje rozmowy, odświeżenie strony tak.
- **Kto pyta.** Model o sport, dzień, godzinę, liczbę osób albo drużyn, miejsce i nazwę
  turnieju. Aplikacja o boisko z katalogu (`lib/asystent/szukajBoiska.ts`, także gdy
  trafienie jest jedno) i **zawsze** o prywatny czy publiczny (`WyborWidocznosci.tsx`),
  chyba że użytkownik sam to napisał. Pytanie nie zależy od modelu, żeby nie dało się go
  pominąć ani zgadnąć.
- **Sparing** (od 2026-12-29). Model pyta o sport, ilu na ilu, termin, miejsce i nazwę
  drużyny; nazwy ekip użytkownika podpowiada aplikacja. „Do ustalenia z rywalem” zamiast
  terminu zamienia pytanie o boisko w pytanie o miejscowość (`WyborOkolicy.tsx`). Numer
  kapitana i kod SMS są na karcie (`GotowySparing.tsx`), tą samą drogą co w formularzu.
  Poziom, koszt i opis są opcjonalne: bez nich „regularnie” i bez kosztu.
- **Zapis** (`lib/asystent/utworz.ts`) idzie przez `createEvent()`, `zapiszSparing()` i `createTurniej()`
  z domyślnymi wartościami formularza. Miejsce spoza katalogu wskazuje się na mapie nałożonej na
  rozmowę (`MapaAsystenta.tsx`), po czym rozmowa toczy się dalej; formularz się nie
  otwiera. Turniej może też zostać przy samej nazwie miejsca. Nazwy drużyn wkleja się
  w panelu, gdy turniej już istnieje.
- **Skąd wie.** `public/llm-context.md` bez części technicznych plus `content/faq.ts`
  (`app/api/asystent/_polecenie.ts`). Aktualizacja `docs/llm-context.md` uczy więc też asystenta.
- **Granice.** Zalogowanie sprawdza serwer, nie tylko przycisk. 30 wiadomości na konto
  dziennie (migracja `237`). Limit miesięczny dla wszystkich razem (na start
  5 USD) stoi w panelu Anthropic; gdy się wyczerpie, użytkownik widzi „Asystent ma teraz
  przerwę”, a administratorzy dostają powiadomienie `asystent_awaria` (migracja `243`),
  najwyżej raz na dobę. Nie czyta meczów ani turniejów użytkownika. Wymaga
  `ANTHROPIC_API_KEY` w Vercelu; bez niego albo przy awarii zostaje zwykły formularz.
- **Prywatność.** Treść wiadomości trafia do Anthropic (`/prywatnosc#asystent`, link pod polem
  w oknie). Bojo jej nie zapisuje. Przed pierwszą wiadomością okno prosi o zgodę na wysyłanie
  treści do Anthropic (`ZgodaAsystenta.tsx`, od 2027-01-02); zapamiętuje ją na urządzeniu.
- **Dalej:** zmiany w istniejących meczach i turniejach za potwierdzeniem.

## Zgłaszanie, blokowanie i usuwanie konta (od 2027-01-02)

Wymóg App Store i Google Play, ale działa tak samo na stronie.

- **Zgłoś** (`components/moderacja/ZglosTresc.tsx`) jest przy komentarzu meczu, wpisie na
  tablicy ekipy, komentarzu obiektu, wiadomości, zdjęciu w galerii, profilu, meczu, ekipie,
  sparingu i turnieju.
- **Zablokuj** w tym samym oknie (na profilu „Zgłoś albo zablokuj”) i w menu rozmowy prywatnej. Treści zablokowanej osoby znikają
  blokującemu (`useZablokowani()`, `lib/zablokowani.ts`); listę cofa się w `/profil`.
- **Filtr słów** jest w bazie, nie w przeglądarce: wulgarna treść nie zapisuje się, a autor
  dostaje komunikat.
- **`/admin/zgloszenia`**: kolejka. Administrator odrzuca, usuwa treść albo blokuje konto;
  zablokowany dowiaduje się o tym przy logowaniu. Każde zgłoszenie daje administratorom powiadomienie.
- **`/bezpieczenstwo`**: zasady, ochrona dzieci, kontakt. **`/usun-konto`**: jak usunąć konto,
  bez logowania. Treść obu w `content/bezpieczenstwo.ts`.
- **Wiek 16+** w regulaminie i przy rejestracji (`LEGAL.minWiek`).
- **Znane ograniczenie:** usunięcie zdjęcia z galerii przez administratora chowa je w Bojo, ale
  plik zostaje na Cloudflare R2.
- **Logowanie przez Apple** jest zbudowane i ukryte (`NEXT_PUBLIC_APPLE_LOGOWANIE`), do założenia
  konta Apple. Włączenie → [aplikacje-sklepy.md](./aplikacje-sklepy.md#3-logowanie-przez-apple).

## Gdzie jest spis tras

Celowo nie utrzymujemy tu inwentarza tras i komponentów — agent znajdzie je szybciej
przez `frontend/src/app/**` niż w tabeli, która by się zestarzała. Ludzki opis funkcji
z trasami: [PRZEWODNIK.md](../PRZEWODNIK.md). Admin = `profiles.is_admin = true`,
panel pod `/admin/*` (CRM kontaktu z obiektami: `/admin/outreach`, logika `lib/outreach.ts`).

`/makiety` to **nie funkcja**, tylko statyczne makiety nowego wyglądu (kierunek A,
„tablica wyników”), oglądane na podglądzie Vercela. Na produkcji 404, poza indeksem.
Szczegóły → [makiety.md](./makiety.md).

---

## Funkcje meczu (opcje zaawansowane)

Włączane per mecz przy tworzeniu lub edycji, obsługiwane przez `lib/eventFeatures.ts`:

| Opcja | Kolumna | Efekt |
|---|---|---|
| Drużyny | `team_mode`, `teams_published` | Podział składu, kapitanowie, losowanie, publikacja |
| Wyniki | `track_results` | Wynik meczu + gole i asysty |
| Płatności | `track_payments`, `show_payment_status` | Podział kosztów (organizator), karta „Twoja płatność" (uczestnik) |
| Bramkarze | `goalkeepers_enabled`, `max_goalkeepers` | Osobny limit; nadmiarowi na rezerwę |
| Akceptacja zapisów | `require_approval` | Zapis nie zajmuje miejsca do akceptacji |
| Wymagany numer telefonu | `require_phone` (migracja `198`) | Przełącznik „Wymagaj numeru telefonu” pod „Wymagaj akceptacji” (`EventVisibilityFields.tsx`, kreator i edycja; przenosi go też `repeatEvent`). Zapis bez numeru odbija baza (`pilnuj_wymaganego_telefonu()`), więc warunek w interfejsie jest tylko wygodą. Okno zapisu zalogowanego pokazuje pole numeru, gdy profil go nie ma, i zapisuje numer w profilu (`zapiszMojTelefon()`, `lib/telefon.ts`) PRZED zapisem na mecz; okno gościa bez konta ma pole obowiązkowe (`guest_phone`). „Gram” jednym kliknięciem (`OdpowiedzJednymKlikiem.tsx`) przy braku numeru przenosi na mecz z otwartym oknem zapisu (`?dolacz=1`). Organizator i delegat od składu widzą numer pod nazwiskiem w składzie, na rezerwie i przy prośbach o dołączenie (`TelefonUczestnika.tsx`, `telefony_skladu()`), dotknięcie dzwoni; „bez numeru” znaczy: gracz był w składzie przed włączeniem wymogu albo został dopisany ręcznie. Numer z profilu jest od `198` niewidoczny dla kogokolwiek poza właścicielem i tym organizatorem |
| Numer potwierdzony kodem SMS | `konfiguracja_sms.kody_tryb` (migracje `236`, `239`), WŁĄCZONE dla wszystkich od 2026-12-28 | Nie jest osobnym przełącznikiem: gdy kody działają, „Wymagaj numeru telefonu” nazywa się „Tylko z potwierdzonym numerem telefonu” (`kodyDostepne()`), a zapis na taki mecz otwiera okno z kodem (`usePotwierdzenieNumeru()`, `PotwierdzNumer.tsx`, `lib/kodTelefonu.ts`). Jednorazowo dla konta (raz na numer) i gościa (raz na urządzeniu). Zapis bez kodu odbija baza. Awaria bramki przepuszcza zapis; organizator widzi przy numerze „nr potwierdzony” albo „nr niepotwierdzony”. Zagraniczny numer: odmowa w formularzu i powiadomienie `zagraniczny_numer` dla administratorów (`240`, `przygotujTelefon()`). Zasady i limity: [sms-plan.md](./sms-plan.md) §0 |
| Goście bez konta | `allow_guest_adds` | Uczestnicy mogą dopisywać gości — formularz „Dopisz osobę bez konta" widoczny dla każdego potwierdzonego uczestnika (także rezerwowego) do startu meczu, nie tylko organizatora. **Ustawiane wyłącznie w edycji meczu** (`/wydarzenia/[id]/edytuj`, przełącznik w `EventDetailClient.tsx`) — kreator (`/wydarzenia/nowe`) nie ma tej kontrolki i `createEvent()` jej nie wysyła, więc każdy nowy mecz startuje z domyślnym `false`. **Do migracji `132` ten przełącznik nie działał** — polityka zapisu do składu dopuszczała `auth.uid() = user_id`, a wiersz gościa ma `user_id IS NULL`, więc warunek wychodził NULL i uczestnik po kliknięciu „Dodaj” dostawał komunikat o braku uprawnień. Dziś przepuszcza go osobna, wąska gałąź (`czy_moze_dopisac_goscia()`): wiersz musi być gościem bez konta z `added_by = auth.uid()`, mecz musi mieć włączony przełącznik, a dopisujący musi sam być w składzie i nie czekać na akceptację |
| Kod dołączenia | `join_code` | Wejście przez `/d/[code]` |
| Przejęcie wpisu gościa | `claim_token` (wydawany funkcją `token_wpisu_goscia()`, nie czytany z wiersza — migracja `127`) | Osoba dopisana ręcznie ma swój zapis pod `/gracz/przejmij/[token]` — sprawdza tam skład, koszt i numer BLIK, wypisuje się i (od Z-5, migracja `168`) sama zostawia e-mail pod przypomnienia, bez zakładania konta; wiązanie z kontem jest jedną z opcji na tej samej stronie, nie jej jedynym celem. Przed startem meczu przycisk przy imieniu w składzie mówi „Wyślij link do zapisu" (treść z `tekstZaproszeniaGoscia()`, wariant skład/rezerwa — Z-4); po starcie, na karcie „Po meczu", zostaje „Zaproś do Bojo" i prosi o konto (wariant `poMeczu`). Wysłać może też ten, kto gościa dopisał (`allowGuestAdds`), nie tylko organizator — `mozeZaprosic()` w `EventDetailClient.tsx`. Przycisk jest identyczny w składzie i na rezerwie — gość-rezerwowy też ma `claim_token`. Zaraz po dodaniu gościa (`handleAddGuest()`) otwiera się modal `GuestInviteNudge.tsx` z tą samą argumentacją, proaktywnie — raz na wydarzenie (`localStorage`, klucz `bojo:goscie-cta-widziano:<eventId>`), żeby organizator dopisujący kilkanaście osób pod rząd nie dostał tylu samo modali. Toast „Gość dodany"/„Komplet — gość dodany na rezerwę" pokazuje się tylko wtedy, gdy modal NIE wyskakuje (już widziany dla tego meczu) — inaczej dwa komunikaty niosące tę samą informację pokazywały się naraz. Gdy modal wyskakuje, informację o rezerwie przejmuje jego podtytuł (`naRezerwie`), a przycisk „Dodaj kolejnego" wraca do formularza bez dodatkowego resetowania (pole jest już czyszczone po udanym dodaniu). **E-mail gościa** (`ustaw_email_goscia()`, migracja `168`) ustawia się przez formularz na stronie zapisu TYLKO RAZ — token jest uprawnieniem do pierwszego adresu, nie hasłem, więc nie pozwala nadpisać już ustawionego; po sukcesie leci potwierdzenie istniejącym powodem `zapis` (`133`) |

**Organizator nie jest swoim dłużnikiem (migracja `160`).** Gdy organizator gra we
własnym meczu, jego wiersz w składzie ma `has_paid = false` jak każdy inny, dopóki
nikt go nie odhaczy. Panel „Podział kosztów", „Wszyscy oddali", „Wyślij rozliczenie
ekipie", badge „Rozliczono"/„N nie zapłaciło" w nagłówku strony i karta „Po meczu"
liczą przez `winienWplate()` (`lib/payments.ts`) — organizator jest z tego liczenia
zawsze wyłączony, a w panelu widnieje osobnym wierszem bez przełącznika wpłaty
(„Ty · płacisz za obiekt"). Pełne uzasadnienie i szczegóły wdrożenia →
[domena.md § Płatności](./domena.md#płatności).

**„Twoja płatność" — uczestnik widzi, ile ma zapłacić.** Do niedawna kwotę po
uwzględnieniu zniżki kartowej i status opłacone/nieopłacone widział wyłącznie
organizator w panelu „Podział kosztów". Karta na stronie meczu
(`EventDetailClient.tsx`, `costGrosze > 0 && !isOwner && event.showPaymentStatus &&
myConfirmed && !myConfirmed.isReserve`) liczy cenę przez `priceForParticipant()` —
ten sam wzorzec co panel organizatora, jedno źródło prawdy. Rezerwowy nie widzi tej
karty: jeszcze nie ma za co płacić, dopóki nie wejdzie do składu.

**„Wyślij rozliczenie ekipie" — rozliczenie da się wysłać, nie tylko obejrzeć.**
Przycisk w panelu „Podział kosztów" (`lib/settlementShare.ts`, `tekstRozliczenia()`)
otwiera systemowy arkusz udostępniania z gotową wiadomością: kwota od osoby, ile
zebrano z ile oczekiwanych, lista zaległości z kwotami (uwzględniają zniżkę kartową)
i numer BLIK, gdy organizator akceptuje tę metodę płatności. Bez tego organizator
przepisywał to ręcznie na czat — goście bez konta w ogóle nie mają jak zobaczyć
swojej kwoty w Bojo, więc wiadomość na czacie jest dla nich jedynym kanałem.

**Numer BLIK mieszka w osobnej tabeli `event_blik`, nie w `events`** (migracje `120`/`121`).
RLS w Postgresie jest WIERSZOWE, a `events` ma politykę SELECT `USING (true)` — dopóki numer
siedział w tym wierszu, `canSeeBlikPhone()` chowało go w interfejsie, a baza i tak oddawała go
w każdej odpowiedzi `select('*')`, każdemu, także niezalogowanemu. Odebranie uprawnienia do
samej kolumny (`REVOKE SELECT (blik_phone)`) wywróciłoby wszystkie `select('*')` w repo, więc
numer przeniósł się tam, gdzie da się go zamknąć polityką. Wiersz `event_blik` widzi
organizator, delegat od płatności/edycji (`089`) i uczestnik meczu. Klient dociąga numer
osadzeniem w `getEvent()` (`select('*, fields(address), event_blik(blik_phone)')`), zapisuje
przez `zapiszNumerBlik()` (`lib/blik.ts`).
**`anon` MUSI mieć GRANT SELECT** na tej tabeli, choć nie zobaczy ani jednego wiersza: bez
tego PostgREST oddaje wylogowanemu „permission denied" i pada cała strona meczu.
Reguła „numer dopiero na godzinę przed meczem" zostaje ŚWIADOMIE w UI — to wygoda dla
uczestnika, nie ochrona przed nim. Kto nie jest w składzie, widzi zdanie „numer do BLIKA
zobaczysz, jeśli dołączysz do składu" (nagłówek meczu) albo „Numer do BLIKA zobaczysz po
zapisaniu się" (okno dołączania) — wcześniej okno pokazywało numer każdemu.

**„Wszyscy oddali" — masowe oznaczenie płatności, nie klikanie po jednej osobie.**
Przycisk w panelu „Podział kosztów" (`EventDetailClient.tsx`, `handleWszyscyOddali`) stoi
**na górze panelu**, zaraz pod podsumowaniem „Zebrano" — nad listą uczestników z
przełącznikami, nie pod nią: to najczęstsza akcja na tej zakładce po meczu, więc nie ma
czekać za przewijaniem całego składu (zgłoszone wprost: pierwsza wersja stała na dole,
obok „Wyślij rozliczenie ekipie"). Ta sama akcja dostępna jest też jako trzeci przycisk
(skrócona etykieta „Zapłacili"/„Cofnij" — pełna „Wszyscy oddali" nie mieściła się obok
dwóch innych przycisków w jednej linii, patrz niżej) w rzędzie karty „Po meczu" — patrz
[„Karta »Po meczu«"](#karta-po-meczu) niżej. Oznacza jako opłaconych wszystkich w składzie
(`regulars` — bez rezerwy, bez oczekujących na akceptację; goście bez konta się liczą,
bo też są w składzie i też płacą), którzy jeszcze nie oddali. Gdy już wszyscy oddali,
ten sam przycisk zmienia się w „Cofnij — nikt nie oddał" i odwraca oznaczenie
jednym kliknięciem. Kwota per osoba liczona jak wszędzie przez `priceForParticipant()`
— zniżka z karty sportowej jest respektowana, więc masowe oznaczenie robi tyle UPDATE-ów,
ile jest różnych kwot w składzie (`ustawPlatnoscWszystkim()`, `lib/eventFeatures.ts`),
nie jeden. Dostępne dla organizatora i delegata z `can_manage_payments`, potwierdzane
`confirm()` jak reszta masowych/nieodwracalnych akcji na tej stronie. Helper
`zaktualizujWiersze()` (`lib/zapytania.ts`) sprawdza, że baza zmieniła dokładnie tyle
wierszy, ile podano — ta sama pułapka cichej porażki RLS co przy pojedynczym zapisie,
tylko na skalę całego składu.

**Po starcie meczu cena ustępuje miejsca rozliczeniu.** Chip ceny w nagłówku strony
meczu i badge na karcie `EventBrowseCard` (zakładka „Historia") pokazują przed
meczem cenę i „Wymaga akceptacji"; po starcie meczu (`eventStarted`) — organizator
widzi „Rozliczono" albo „X osób nie zapłaciło" (`event.unpaidCount`, liczone z już
pobranego `event_participants` w `getMyParticipatedEvents()`), gracz widzi „Zapłacono"
albo „Zapłać" (`relation.hasPaid`). „Wymaga akceptacji" znika po starcie — bez
znaczenia po fakcie. Sekcje „Podział kosztów"/„Twoja płatność" na stronie meczu
renderują się nad „Składy"/„Wynik meczu" po starcie meczu (przed startem — odwrotnie);
treść sekcji się nie zmienia, tylko kolejność (`skladWynikSection`/`platnosciSection`
w `EventDetailClient.tsx`).

**Nazwy drużyn są jednym słownikiem.** `lib/teamLabels.ts` (`TEAM_LABELS`,
`TEAM_LETTERS`, `TEAM_COLOR_CLASSES`) — „Niebiescy"/„Czerwoni" + litery N/C wszędzie,
w składzie (`TeamsPanel`, `PublishedTeamsCard`) i w wyniku (`MatchResultForm`). Dane
w bazie zostają literami A/B, zmieniła się wyłącznie warstwa etykiet.

**Strzelcy nie mogą przebić wyniku końcowego.** `MatchResultForm` blokuje zapis
(i disabluje przycisk), gdy suma goli albo asyst u strzelców przekracza
`scoreA + scoreB` — dotyczy wyłącznie `family === 'goals'` (piłka nożna/futsal/piłka
ręczna), bo tylko tam jest sekcja „Strzelcy".

---

## Zapis na mecz bez logowania

**Problem.** Nieznajomi obawiają się założenia konta w obcej aplikacji. Organizator chce
dać im możliwość szybkiego dołączenia, bez wymuszania logowania — wystarczy imię i e-mail.

**Rozwiązanie w Bojo.** Osoba bez konta może dołączyć do meczu, podając imię i e-mail
(dokładnie tak samo jak uczestnik zalogowany). Zanim kliknie „Zapisz się", widzi tę
samą zapowiedź rezerwy co zalogowany („Mecz ma już komplet — zapiszesz się na listę
rezerwową jako 2. w kolejce"). Zapisuje się na główny skład lub rezerwę zgodnie
z tymi samymi regułami pojemności; ekran po zapisie pokazuje faktyczny status
(„Jesteś w składzie" albo „Jesteś na liście rezerwowej") nad już zaktualizowaną listą
uczestników. Może dokończyć profil bez ponownego wpisywania imienia/maila — hasłem
albo przez Google — i od razu ląduje na stronie meczu, bez dodatkowego ekranu
potwierdzenia „to ja". Gdy podany e-mail ma już konto w Bojo, to samo pole hasła
przełącza się z rejestracji na logowanie — po zalogowaniu wpis przejmowany jest
tak samo od razu. Nawet jeśli gość zamknie ten ekran bez logowania (albo w ogóle
go nie zobaczy — np. wpis dodał organizator ręcznie), a e-mail pasuje do istniejącego
lub przyszłego konta, właściciel tego konta dostanie **powiadomienie** z gotowym
linkiem do przejęcia przy najbliższej okazji (patrz niżej) — nic nie ginie w milczeniu.
Anonimowy zapis **nie wymaga logowania ani wymyślania po stronie organizatora** —
link do dołączenia to ten sam link, co do każdego innego meczu. Ten sam e-mail nie
zapisze się dwa razy na ten sam mecz. Gdy to wciąż e-mail bez konta (nieprzejęty
wpis-gość), druga próba pokazuje ten sam ekran zachęty, tylko z nagłówkiem
„Wcześniej dołączyłeś do tej gry." zamiast „Zapisano!". Gdy e-mail **ma już konto
w Bojo**, ekran skraca się do logowania — bez listy korzyści i bez namawiania na
drugie konto, z podlinią „Zaloguj się, żeby zobaczyć więcej szczegółów" i małym
„Pomiń i zobacz skład bez logowania"; nagłówek nadal mówi, czy to świeży zapis, czy
powrót do zapisu sprzed chwili. Gdy wpis ma już właściciela (konto przejęło zapis
albo dołączyło normalnie, po zalogowaniu), pokazuje się ten sam skrócony ekran bez
pola hasła — nie ma czego przejmować, więc zostaje samo logowanie. W żadnym z tych
przypadków nie powstaje drugi wiersz w składzie i nie leci czerwony błąd.

**Baner cookies nie staje na drodze do zapisu — od 2026-09-25 (W-1,
[faza1-przejscie-e2e-plan.md](./faza1-przejscie-e2e-plan.md)).** `CookieBanner`
(`fixed bottom-0 z-50`) pojawia się po 1,5 s (do 2026-12-05: 6 s, co robiło z banera element LCP na większości stron) albo po przewinięciu o 300 px. Nad paskiem
„Dołącz bez konta →” (`z-30`) przykrywał go w całości — gracz z linku widział wtedy
wyłącznie „OK, rozumiem”. Dziś `useCookieBannerVisible()` (`lib/cookieConsent.ts`)
nie pokazuje banera na ekranach, które montują `<HideBottomNav/>`, czyli mają własny
dolny pasek akcji: kreator, pasek „Dołącz” i pasek gościa „Mój zapis”. Czas liczy się
dalej, więc baner pokazuje się na pierwszym ekranie bez takiego paska. Baner tylko
informuje (cookies są wyłącznie niezbędne), więc opóźnienie niczego prawnie nie zmienia.
Pilnują tego `__tests__/banerCookies.test.tsx` i scenariusz „pierwsza wizyta z linku”
w `e2e/scenariusze.spec.ts` — jedyny test w repo bez ustawionej zgody na cookies.

**Gość wie, ile, jak i komu zapłacić — od 2026-09-25 (W-4, migracja `163`).** Okno
zapisu gościa przy meczu płatnym pokazuje kwotę („Koszt · 20,00 zł”, jak okno dla
zalogowanego), a przy wybranym BLIK-u mówi, gdzie pojawi się numer: „godzinę przed
meczem pod linkiem do swojego zapisu (przyjdzie też mailem)”. Wcześniej stała tam linia
„BLIK na numer:”, która nie renderowała się nigdy, bo niezalogowanemu RLS numeru nie
oddaje. Strona wpisu `/gracz/przejmij/[token]` (tu prowadzi „Mój zapis →” i przycisk
„Sprawdź skład” z każdego maila) ma kartę „Twoja płatność” — tę samą co gracz z kontem
na stronie meczu: kwota po zniżce, sposób, numer BLIK od godziny przed startem, status
wpłaty (gdy organizator go pokazuje). Rezerwa i poczekalnia karty nie widzą.

**Ekran po zapisie gościa mówi, że zapis jest gotowy — od 2026-09-25 (W-6).** Podlinia
okna „Świetnie! Jesteś w składzie.” brzmiała „Ostatni krok, 15 sekund, żeby nie stracić
powiadomień o kolejnych meczach”, czyli sugerowała, że zapis nie jest skończony. Dziś:
„Zapis gotowy, organizator Cię widzi. Konto nie jest potrzebne, a jeśli chcesz, zajmie
15 sekund i daje:” (przy prośbie o akceptację: „Prośba dotarła do organizatora…”),
a przycisk odrzucenia to „Nie teraz, zostaję bez konta”. Po udanym zapisie gościa nie
wyskakuje już dymek (toast) z tym samym statusem, bo zasłaniał dolny przycisk okna.

**Mechanika.** Funkcja RPC `dolacz_do_meczu_jako_goscie()` (migracja `082`, poprawiona
migracją `083` — INSERT…RETURNING z jawnym prefiksem tabeli) w Supabase, wołana z
`frontend/src/lib/events.ts` (`joinEventAsGuest()`, zwraca `claimToken` i `isReserve`;
stan wpisu dociąga `podejrzyj_wpis_goscia()`, bo filtrowania po `claim_token` nie da się
już zrobić z przeglądarki — patrz migracja `127`).
Wpis gościa to wiersz `event_participants` z kolumnami `user_id = NULL`, `is_guest = true`,
`guest_email`, `is_reserve` (liczony przez tę samą logikę co zalogowani). Trigger
`nadaj_token_gosciowi` (migracja `066`) generuje unikalny `claim_token` (UUID). Dialog
gościa w `EventDetailClient.tsx` liczy zapowiedź rezerwy z `wolneMiejscaWgRol()`
(bez zapytania do bazy); `handleJoinAsGuest()` woła `load()` po udanym zapisie, żeby
lista uczestników była aktualna, zanim pokaże się ekran zachęty. Tam
`handleCreateAccountFromGuest()` woła `signUpWithEmail()` i — gdy sesja jest aktywna
od razu — `przejmij_wpis_goscia()` wprost, bez przejścia przez `/logowanie`. Gdy
`signUpWithEmail()` rzuci błąd „już istnieje", `handleSignInFromGuest()` woła
`signInWithEmail()` na tym samym polu hasła i przejmuje wpis po udanym logowaniu.
Przycisk Google woła `signInWithGoogle()` z `next=/gracz/przejmij/[token]?auto=1` —
parametr `auto=1` na tej stronie (`PrzejmijClient.tsx`) każe przejąć wpis automatycznie,
gdy user jest już zalogowany, zamiast czekać na klik „To ja — potwierdzam".

Migracja `084` dodaje dwa wyzwalacze SQL, które kojarzą wpis gościa z kontem po
e-mailu w tle, niezależnie od tego, czy gość w ogóle przeszedł przez ekran zachęty:
`event_participants` → `auth.users` (nowy wpis, e-mail pasuje do istniejącego konta)
i `auth.users` → `event_participants` (nowe konto, e-mail pasuje do wcześniejszych
nieprzejętych wpisów). Oba wstawiają powiadomienie typu `niepotwierdzony_wpis_goscia`
z kolumną `notifications.claim_token`; `NotificationBell.tsx` kieruje kliknięcie na
`/gracz/przejmij/[token]` zamiast na stronę meczu. **Żaden z wyzwalaczy nie ustawia
`user_id` sam** — samo powiadomienie niczego nie przejmuje, to nadal wymaga
świadomego kliknięcia i `auth.uid()` po stronie `przejmij_wpis_goscia()` (migracja `066`).

Migracja `085` dodaje na starcie `dolacz_do_meczu_jako_goscie()` sprawdzenie
duplikatu: wpis z tym e-mailem już w tym meczu (nieprzejęty gość → zwraca istniejący
`claim_token` zamiast tworzyć drugi wiersz; przejęty → wyjątek) albo e-mail pasuje do
konta już będącego uczestnikiem przez normalne, zalogowane dołączenie (JOIN
`auth.users`→`event_participants.user_id`) → wyjątek. Sprawdzenie idzie przed
`sync_reserve_claim()`/`czy_na_rezerwe()`, żeby odrzucone żądanie nie ruszało kolejki
rezerwowych. `signUpWithEmail()` w `lib/auth.tsx` dostała drugi sposób wykrycia
„e-mail już ma konto" — `data.user.identities.length === 0` — bo gdy w projekcie
włączona jest ochrona przed enumeracją e-maili, Supabase dla istniejącego adresu nie
rzuca błędu, tylko zwraca fałszywy sukces bez sesji; bez tej dodatkowej detekcji
`handleCreateAccountFromGuest()` nigdy by nie przełączył się na logowanie w tym
trybie. Naprawia to też tę samą lukę w zwykłej rejestracji przez `/logowanie`.

Migracja `087` dodaje do wyniku `dolacz_do_meczu_jako_goscie()` kolumnę
`already_joined` (zmiana `RETURNS TABLE` — wymagała `DROP FUNCTION` + `CREATE`,
`CREATE OR REPLACE` nie pozwala zmienić typu zwracanego, i ponownego `GRANT EXECUTE`).
`joinEventAsGuest()` w `lib/events.ts` przekazuje ją dalej jako `alreadyJoined`,
a `handleJoinAsGuest()` w `EventDetailClient.tsx` używa jej do nagłówka ekranu zachęty
(„Wcześniej dołączyłeś" zamiast „Zapisano!").

Migracja `088` dokłada czwartą kolumnę `has_account` (`EXISTS` na `auth.users` po
zlowercase'owanym e-mailu — pytanie globalne, nie „czy jest w tym meczu"), zamienia
wyjątek `'Jesteś już zapisany na ten mecz.'` na zwykły wiersz z `claim_token = NULL`
i zakłada unikalny indeks `idx_participants_unique_guest_email` na
`(event_id, lower(guest_email))`, wcześniej kasując duplikaty sprzed `085` (bez tego
indeks się nie zakłada). Wyszukanie istniejącego wpisu dostało `ORDER BY (claim_token
IS NULL) DESC, created_at` — przy danych z duplikatami samo `LIMIT 1` losowało wariant
ekranu. `handleJoinAsGuest()` wybiera ekran po kształcie wyniku: pusty `claimToken` →
`showAlreadyJoinedPrompt`, w przeciwnym razie `showAccountPrompt` z `newUserHasAccount`
i `accountEmailTaken` ustawionymi z `has_account` (pole hasła startuje w trybie
logowania). Dopasowanie po treści wyjątku zostało tylko jako furtka zgodności na czas,
zanim `088` zostanie wgrana ręcznie w Supabase — `joinEventAsGuest()` czyta
`has_account` przez `?? false`, więc stary, trzykolumnowy kształt RPC nadal działa.

**Pytania, na które odpowiada ta sekcja:** Czy mogę dołączyć do meczu bez konta w Bojo?
Jak niezalogowany gracz może się zapisać na mecz? Czy gość bez konta zajmuje miejsce
w składzie? Jak przejąć wpis gościa po założeniu konta? Co się stanie, jeśli zapiszę
się jako gość na e-mail, który ma już konto w Bojo?

---

## Zaproszenia na mecz

Imienne zaproszenie (`event_player_invites`, migracja `060`, `lib/playerInvites.ts`) —
organizator albo dowolny potwierdzony uczestnik zaprasza konkretne osoby z grupy
(`components/events/InviteFromGroupDialog.tsx`, przycisk „Zaproś z grupy" na stronie
meczu). Zaproszenie nie zajmuje miejsca w składzie; odpowiedź to zwykłe „Dołącz" /
„Obserwuj" na stronie meczu albo „Nie tym razem" (odrzucenie, zapisywane trwale, żeby
ponowne „zaproś grupę" nie wskrzeszało odrzuconego zaproszenia).

Gdzie widać otwarte zaproszenia:

| Miejsce | Co pokazuje |
|---|---|
| Strona główna (dashboard) | Sekcja „Zaproszenia" — max 3, znika przy zerze |
| `/moje-gry?tab=nadchodzace` | Ten sam teaser co na dashboardzie — max 3, link „Wszystkie" prowadzi do zakładki niżej |
| `/moje-gry?tab=zaproszenia` | Pełna lista, bez limitu, z pustym stanem |
| `/wydarzenia` | Plakietka „Zaproszenia N" obok pola wyszukiwania — **widoczna tylko gdy N > 0**, prowadzi do zakładki wyżej |

Wspólny hook `lib/useMyInvites.ts` (pobiera zaproszenia + mapę uczestnictwa, filtruje do
statusu `'invited'`) i wspólny komponent listy `components/events/InviteList.tsx` — cztery
powyższe miejsca renderują ten sam kod, żeby nie rozjeżdżały się przy zmianie.
`InvitesSection` (`components/home/dashboard/DashboardSections.tsx`) przyjmuje opcjonalne
`href`/`dismissedIds`/`onDismiss` właśnie po to, żeby dashboard i `/moje-gry` mogły dzielić
jeden komponent zamiast dwóch kopii — patrz sekcja „Układ `/moje-gry`" niżej.

Nie mylić z `lib/invites.ts` (tabela `event_invites`, migracja `036`) — zaproszenia po
e-mailu z tokenem, martwy kod, nic go nie importuje.

**„Gram" / ✕ przy zaproszeniu — `components/events/OdpowiedzJednymKlikiem.tsx`.**
Powstał, bo „tak" kosztowało więcej kliknięć niż „nie" (nie robisz nic) w produkcie,
którego całym sensem jest zebranie składu. **Od 2026-09-13 „Gram" nie wszędzie zapisuje
od razu** (`gramOtwieraMecz`, zgłoszone wprost):

| Gdzie | Co robi „Gram" |
|---|---|
| Panel powiadomień (`NotificationBell.tsx`) | przenosi na `/wydarzenia/<id>?dolacz=1` — mecz z OTWARTYM oknem zapisu; decyzja zapada tam |
| Lista zaproszeń (`InviteList.tsx`, cztery miejsca z tabeli wyżej) | zapisuje natychmiast, jak dotąd |

Różnica bierze się z tego, ile widać w chwili kliknięcia. Panel pokazuje jedno zdanie,
a zapis niesie cenę, godzinę, rolę i to, czy wchodzi się do składu, czy na rezerwę —
jeden tap na ślepo w coś, co kosztuje pieniądze i blokuje cudze miejsce, to za mało.
Na liście kafelek meczu z datą, miejscem i ceną stoi tuż obok przycisku, więc warunek
„wiem, na co się piszę" jest już spełniony, a wyrzucanie stamtąd na stronę meczu
kosztowałoby powrót. `?dolacz=1` to ta sama ścieżka, którą wraca się z logowania — **nie
zapisuje nikogo sam**, tylko otwiera okno (reguła „nikt nie trafia do składu po cichu",
patrz [domena.md](./domena.md)). ✕ („nie gram") zostaje natychmiastowe w obu miejscach:
odmowa niczego nie kosztuje i nie ma czego oglądać. Przycisk siedzi WEWNĄTRZ klikalnej
pozycji panelu, więc zatrzymuje zdarzenie — panel zamyka `naPrzejscie`, bo `onClick`
odnośnika wokół nigdy nie dojdzie.

**Jeden przycisk „Zaproś z grupy" na stronie, nie dwa.** Do niedawna były dwa — przy
liczniku wolnych miejsc i osobno w sekcji „Zaproś" — z różnymi ikonami i różnymi
warunkami widoczności. Zostaje wyłącznie ten przy liczniku (`!isFull`, ikona `Users`);
sekcja niżej na stronie ma dziś tylko udostępnianie linku.

**Nagłówek panelu brzmi „Zaproś", nie „Zaproś znajomych" — od 2026-09-13**, zgłoszone
wprost. Słowo zawężało do kumpli, a z tej karty wychodzą dziś cztery różne drogi: link,
kopiowanie, zaproszenie z ekipy i „Otwórz dla okolicy" — czyli głównie do ludzi, których
organizator nie zna. Zaczep `data-zapros-znajomych` (i nazwa pliku) zostają bez zmian:
to identyfikator dla testów, nie tekst dla człowieka.

**Kto zaprosił, kto odpowiedział — widok organizatora.**
`components/events/EventInvitesStatus.tsx`, tylko `isOwner` (RLS na
`event_player_invites` i tak nie przepuści reszty — SELECT widzi zaproszony, organizator
i admin). Lista imion z awatarami i statusem: Czeka / Dołączył(a) / Nie tym razem. Nazwy
dociąga `getEventInvitesWithNames()` (`lib/playerInvites.ts`) drugim zapytaniem do
`profiles` — `event_player_invites` ma klucz obcy do `auth.users`, nie do `profiles`, więc
PostgREST nie potrafi tego wbudować jednym joinem. Reguła „uczestnictwo bije wcześniejszą
odmowę" (`lib/inviteStatus.ts`, pod testem) — ktoś mógł kliknąć „Nie tym razem" i mimo to
dołączyć innym kanałem; `dismissed_at` sprawdza się dopiero, gdy w składzie go nie ma.

---

## Dolny panel nawigacji (mobile)

`components/layout/BottomNav.tsx`, montowany globalnie przez `BottomNavGate.tsx`
(`app/layout.tsx`) dla zalogowanych na mobile. Panel chowa się na dwóch ścieżkach, gdzie
zasłaniałby ważniejsze CTA:

- **Kreator meczu** (`/wydarzenia/nowe`) — cały czas, żeby nie rozpraszać organizatora
  i nie zasłaniać przycisku „Dalej".
- **Strona meczu**, dopóki widoczny jest pasek „Dołącz →" / „Obserwuj" (czyli dopóki
  użytkownik nie ma potwierdzonego miejsca ani oczekującej prośby). Po dołączeniu panel
  wraca — to zachęta do kolejnej akcji.

**Ekrany rozmów panelu NIE chowają — od 2026-09-12.** Wcześniej chowały (cztery miejsca:
`/rozmowy/mecz/[id]`, `/rozmowy/grupa/[id]`, zakładka Rozmowa na meczu, Tablica na
ekipie), bo `fixed bottom-0` nie rezerwuje miejsca w dokumencie i pasek zasłaniał
composer. Dziś miejsce rezerwuje wysokość ekranu czatu (`calc(<widoczne okno> -
var(--bottom-nav-h))`), więc composer siada NAD paskiem, a pasek zostaje tam, gdzie
człowiek go szuka. **Znika go wyłącznie na czas otwartej klawiatury.** Decyzja
właściciela: „nie chowaj tego paska, ale klawiatura niech go zakryje, a nie podnosi".

**Ten sam efekt, dwie różne drogi — bo systemy zachowują się inaczej.** Na Androidzie
pasek zakrywa sama klawiatura: `interactiveWidget: 'resizes-visual'` nie rusza layoutu,
więc `fixed bottom-0` zostaje przy dole ekranu, czyli pod klawiaturą. **iOS tak nie
umie** — Safari PODNOSI elementy `fixed` nad klawiaturę, więc pasek wjeżdżał na środek
ekranu i przykrywał sobą pole do pisania (zgłoszone ze zrzutem z iPhone'a). Żadne
ustawienie viewportu tego nie zmienia, bo to zachowanie systemu, nie strony. Dlatego
`globals.css` chowa pasek (`html[data-klawiatura='1'] [data-pasek-dolny]`) na czas
pisania: na Androidzie to no-op, bo i tak go nie widać, na iOS załatwia sprawę.
Pilnuje tego `klawiaturaAndroid.test.ts`.

Znacznik `data-klawiatura` stawia `useZnacznikKlawiatury()` w `BottomNavGate` — czyli
tam, gdzie i tak zapada decyzja o istnieniu paska. **Globalnie, nie tylko na ekranach
czatu**: szukajka na liście rozmów też otwiera klawiaturę i też podnosiła pasek.

**Otwartą klawiaturę poznajemy po SKUPIENIU W POLU TEKSTOWYM** (`wPoluTekstowym()`),
nie po ubytku wysokości okna. Stało tu porównanie `window.innerHeight -
visualViewport.height > 160` i **na iOS nigdy nie wychodziło prawdą** — tam przy
otwartej klawiaturze kurczą się OBIE wartości, więc różnica zostaje bliska zeru. Skutek
był widać na zrzucie: pasek się nie chował i nie zwalniał swojego miejsca, więc composer
siadał o jego wysokość za wysoko, a w powstałej luce pływał pasek adresu Safari. Pytanie
„czy człowiek pisze" jest zresztą tym, o co naprawdę chodzi — nie zależy od tego, czy
przeglądarka kurczy layout, widoczne okno, czy jedno i drugie.

Mechanizm: `lib/bottomNavVisibility.tsx` — kontekst z licznikiem (nie boolean), żeby dwa
niezależne powody ukrycia nie odsłaniały panelu przedwcześnie. Komponent `<HideBottomNav/>`
montowany warunkowo chowa panel, dopóki jest zamontowany.

**Pigułki z cechami meczu stoją POD kartą „Kiedy i gdzie" — od 2026-09-13**, zgłoszone
wprost. Rząd („7 zł / os.", „Prywatne", nazwa ekipy, „Wymaga akceptacji")
wchodził na ekran PRZED terminem i adresem, czyli przed odpowiedzią na dwa pierwsze
pytania, jakie się zadaje przy meczu. Dziś kolejność to: opis → karta „Kiedy i gdzie"
(data, adres, „Nawiguj") → pigułki → licznik miejsc → skład. Cena zostaje **nad**
licznikiem, a nie pod nim: „ile to kosztuje" jest trzecim z tych pytań i nie ma schodzić
pod zgięcie ekranu.

**Zapisany gracz ma własny pasek stanu — od 2026-09-09.** Do tej pory pasek na dole
strony meczu obsługiwał wyłącznie NIEzapisanego (`joinBarVisible`): gasł w chwili
dołączenia, więc status („gram" / „rezerwa, 2. w kolejce" / „czekam na akceptację")
zostawał wyłącznie w treści, a jedyne wyjście — „Wypisz się z meczu" — leżało na końcu
sekcji składu, poniżej zgięcia ekranu. Gość bez konta miał taki pasek od dawna
(`mojTokenGoscia`, „Jesteś zapisany(a) / Mój zapis →"), więc była to **niespójność, nie
decyzja** — zgłoszone wprost z sesji QA na telefonie.

`statusBarVisible` jest dokładnym dopełnieniem `joinBarVisible` i renderuje pasek ze
statusem plus ściszonym „Wypisz się". Trzy rzeczy, które go odróżniają od tamtych dwóch:

- **Siada NAD dolną nawigacją** (`marginBottom: var(--dol-bezpieczny)`, ten sam wzorzec
  co `CookieBanner`), zamiast wołać `<HideBottomNav/>`. Pasek „Dołącz" i pasek gościa
  dotyczą krótkiej chwili przed zapisem; mecz, w którym się gra, otwiera się wielokrotnie
  i przez wiele dni — zabranie na nim nawigacji byłoby gorsze niż problem, który to
  naprawia.
- **Nie powtarza wyjaśnień z treści** (czym jest rezerwa, na co czeka prośba). Odpowiada
  na dwa pytania, które wcześniej wymagały przewijania: jaki mam status i jak z tego wyjść.
- **Napis brzmi „Wypisz się", nie „Wypisz się z meczu"** — ten drugi niesie przycisk
  w treści i pod niego napisany jest selektor w `e2e/scenariusze.spec.ts`. Dwa elementy
  o tej samej nazwie dostępnej wywracają strict mode Playwrighta.

**Podpis paska tylko tam, gdzie dokłada fakt — od 2026-09-13.** Dla gracza w składzie
stało pod „Jesteś w składzie" drugie zdanie: „Masz miejsce w składzie" — ten sam
komunikat innymi słowami. Do tego „miejsce" czyta się w Bojo także jako BOISKO
(karta „Kiedy i gdzie" mówi „Miejsce: Szkoła Podstawowa nr 61"), więc podpis nie tylko
powtarzał, ale i mylił; zgłoszone wprost. Podpis renderuje się dziś wyłącznie dla
rezerwy („Wejdziesz, gdy ktoś się wypisze") i prośby („Organizator jeszcze nie
potwierdził"), gdzie niesie informację, której w wierszu nad nim nie ma.

Obserwujący („Obserwuję") **nie** dostaje tego paska i to jest zamierzone: `myParticipation`
to `myConfirmed`, czyli wiersz z miejscem w składzie albo w kolejce, a `rsvp = 'maybe'`
do niego nie należy — obserwujący dalej widzi „Dołącz", którego naprawdę potrzebuje.
Pilnuje tego asercja w scenariuszu dołączenia (`e2e/scenariusze.spec.ts`) — po zniknięciu
podpisu łapie pasek po `data-pasek-dolny`, nie po tekście.

**„Ukryty" chowa przez CSS, nie odmontowuje — od 2026-08-30.** `BottomNavGate.tsx`
renderuje `<BottomNav hidden={hidden}/>` zawsze (poza „nie zalogowany"/„widget"), a
`BottomNav.tsx` dokłada klasę `hidden` zamiast `return null`. Wcześniej `BottomNavGate`
zwracało `null` na ukrytych ekranach — `BottomNav` się odmontowywał, a razem z nim
znikały refy pilnujące kolejki dymków z podpowiedziami (`poprzednieAktywne`, limit
`LIMIT_DYMKA = 5` pokazań na typ w `localStorage`). Przy każdym powrocie z kreatora
(`<HideBottomNav/>`) komponent montował się od nowa, `poprzednieAktywne` wracał do `{}`
i przejście „nieaktywny → aktywny" wyglądało jak nowe — dymek „Przytrzymaj «Grupy»”
odpalał się ponownie, aż wyczerpał limit w kilka wejść i wyjść z kreatora. Zgłoszone
wprost: dymek „wisi na każdym ekranie".

**Miejsce pod paskiem — zmienna `--bottom-nav-h`.** Pasek jest `fixed`, więc sam z siebie
nie rezerwuje miejsca w dokumencie. `BottomNavGate.tsx` ustawia `document.documentElement
.dataset.bottomNav = '1'`, dopóki pasek faktycznie jest widoczny (zalogowany, mobile, nie
schowany); `app/globals.css` reaguje na `html[data-bottom-nav='1']` i:
- dokłada `padding-bottom: var(--bottom-nav-h)` do `<body>`,
- odejmuje `--bottom-nav-h` od `.min-h-screen` / `.h-screen` (kolejność `vh` → `svh`, jak
  w `.hero-first-screen` — `svh` ignoruje chowający się pasek adresu).

Od `md:` (768px) `--bottom-nav-h` wraca do `0px` — pasek i tak jest `md:hidden`. Zastąpiło
to element-dystans (`<div className="h-16" />`), który **nie działał**: `BottomNavGate`
montuje się w layoucie po `{children}`, więc dystans lądował poza kontenerem strony i tylko
wydłużał dokument o 64 px — po dojechaniu do dołu każda strona dla zalogowanego na mobile
kończyła się pustym pasem tła. Wartość `--bottom-nav-h` (`3.5rem` + `env(safe-area-inset-bottom)`)
musi się zgadzać z rzeczywistą wysokością paska (`h-14` w `BottomNav.tsx`).

**Profil i `/turnieje` po przeglądzie 2026-12-05.** Na profilu „Edytuj” jest przyciskiem
z obramowaniem (wcześniej sam bursztynowy napis, mylony z nagłówkiem), a sekcja linków
nazywa się „Aktywność” (było „Twoje miejsca”). Na `/turnieje` ktoś, kto organizuje,
współorganizuje albo prowadzi turniej, widzi zamiast animacji jeden wiersz „Tak wygląda
turniej w Bojo · Zobacz →” do `/organizuj-turniej`; gość i zawodnik dalej widzą telefon.

**Komputer mówi tymi samymi słowami co telefon — od 2026-12-05.** Górny pasek na
komputerze: znak „b” zamiast napisu „bojo” (`LogoIcon`, ten sam co w tytułach ekranów
na telefonie), „Mecze”, „Turnieje” (gdy `SHOW_TURNIEJE`), „Ekipy” (było „Grupy”)
i bursztynowy „+ Nowy mecz” (było zielone „+ Wydarzenie”). Nowa osoba nie musi się
uczyć dwóch nazw tej samej rzeczy.

**Bez kropek i dymków — od 2026-12-05 (decyzja właściciela).** Dolna nawigacja nie ma
już żadnych kropek ani dymków; zniknęły też pomarańczowa kropka „nowe” na karcie meczu
(`EventBrowseCard`) i na karcie ekipy (`/grupy`) oraz dymek „Przytrzymaj Ekipy” (gest
przytrzymania zostaje). Powody: dymki zasłaniały menu i wyglądały na błąd, a kropka mówiła
tylko „coś tu jest” i wymagała zapamiętania koloru. Zostały liczby: zielona liczba
nadchodzących meczów na „Mecze” oraz **bursztynowe** liczniki na dzwonku i chmurce
rozmów w nagłówku (wcześniej czerwony i różowy). Bursztynowe są też liczby
nieprzeczytanych na karcie meczu, karcie ekipy, zakładce Rozmowa/Tablica i liście
`/rozmowy`. Prośby o dołączenie widać w dzwonku. Akapity niżej o kropkach i dymkach
opisują stan sprzed tej zmiany i zostają jako historia decyzji.

**Kropki na „Mecze", „Ekipy" i „Szukaj".** *(historia, usunięte 2026-12-05)* Niebieska na „Mecze" (dolny róg, pod
zieloną plakietką) — oczekujące prośby o dołączenie (`hasPendingApprovalRequests()`,
`lib/events.ts`). Pomarańczowa na „Ekipy" (prawy górny róg) — nowy mecz w którejkolwiek
mojej ekipie od ostatniej wizyty na jej stronie (`hasNewGroupEvents()` w `lib/groups.ts`,
ten sam znacznik `kluczGrupyWidziano()` co kropka na karcie ekipy niżej). Pomarańczowa na
„Szukaj" (prawy górny róg) — nowe wydarzenie w promieniu 5 km od ostatniej wizyty
(`maNoweWydarzeniaWPobolizu()` w `lib/events.ts`, znacznik `KLUCZ_WYDARZENIA_WIDZIANO`).
Kolor ma stałe znaczenie w całej apce, patrz `AGENTS.md` → Konwencje.

**Nieprzeczytane wiadomości to LICZBA na „Rozmowy", nie kropka ani chmurka —
od 2026-08-23.** Wcześniej wisiała tam różowa chmurka: bez liczby i tylko dla meczów
i ekip. Trzy rzeczy były z tym nie tak. Po pierwsze, nad ikoną podpisaną „Rozmowy"
chmurka powtarzała słowo stojące tuż obok, zamiast dokładać cokolwiek nowego. Po drugie,
człowiek przed dotknięciem pyta ILE tego jest — czy to moment na przeczytanie, czy na
później — a chmurka na to nie odpowiadała. Po trzecie, **rozmowy prywatne nie były
liczone w ogóle**, więc DM (jedyna wiadomość skierowana wprost do jednej osoby) nie
zapalał wskaźnika. Dziś stoi tam różowa plakietka z sumą nieprzeczytanych wiadomości ze
WSZYSTKICH trzech źródeł, o tej samej geometrii co zielona plakietka z liczbą meczów na
„Mecze" (`h-[15px]`, „99+" powyżej `LIMIT_LICZNIKA`): kształt mówi „policzalna rzecz", kolor
mówi jaka.

Liczbę daje `policzNieprzeczytane()` z **`lib/rozmowy.ts`** — tej samej funkcji używa
nagłówek ekranu `/rozmowy`, więc plakietka nie może pokazać czegoś innego, niż człowiek
zobaczy po jej dotknięciu. Wcześniej były na to trzy różne odpowiedzi w dwóch miejscach
interfejsu: `nieprzeczytaneWMeczach()` liczyło MECZE z nieprzeczytanymi (nie wiadomości),
`hasUnreadGroupMessages()` zwracało samo `true/false`, a ekran rozmów sumował wiadomości.
`pobierzRozmowy()` zastąpiło w `BottomNav.tsx` trzy zapytania jednym.

**Od 2026-12-07 plakietkę liczy baza** (`pobierzNieprzeczytaneRozmowy()` →
`nieprzeczytane_rozmowy()`, migracja `206`). Pasek nie pobiera już treści wiadomości:
dostaje same rozmowy z nieprzeczytanymi (typ, id, tytuł, ile, chwila ostatniej
wiadomości). Znaczniki „widziano" zostają w `localStorage`; klient wysyła je pod tymi
samymi kluczami (`znacznikiWidziano()`), a funkcja liczy tak samo jak lista na
`/rozmowy` (własne nie liczą się, porównanie z dokładnością do milisekund jak w JS).
Baza bez `206` nie gasi plakietki: wraca stara droga przez `pobierzRozmowy()`. Ekran
`/rozmowy` dalej używa pełnej listy, bo pokazuje ostatnią wiadomość.

**Limit plakietki podniesiony z 9 do 99 — od 2026-08-30.** Reguła wyżej („plakietka nie
może pokazać czegoś innego, niż człowiek zobaczy po jej dotknięciu") była łamana przez
własny limit: przy 32 nieprzeczytanych pasek mówił „9+", a ekran `/rozmowy` zaraz po
dotknięciu — „32 nieprzeczytane wiadomości". Zgłoszone wprost jako rozjechane liczniki.
Powód istnienia limitu (plakietka nie ma rozpychać kolumny paska) dotyczy dopiero liczb
trzycyfrowych — „32" zajmuje tyle samo miejsca co dawne „9+", więc próg `LIMIT_LICZNIKA
= 99` kosztuje zero pikseli w każdym realnym przypadku i usuwa rozjazd.

**Powrót na kartę przelicza pasek.** `BottomNav` odświeżał się wyłącznie przy zmianie
trasy, a `/rozmowy` dodatkowo na `visibilitychange` — więc te same nieprzeczytane były
liczone z DWÓCH niezależnych pobrań w różnych chwilach i po powrocie z przeczytanej
rozmowy pasek pokazywał liczbę sprzed przeczytania. Dziś oba miejsca mają ten sam
mechanizm; znacznik „widziano" siedzi w `localStorage`, więc React sam się o nim nie
dowie.

**Dzwonek w nagłówku liczy CO INNEGO i to jest celowe** — `unreadReszta`, czyli rzeczy
wymagające działania (`WYMAGA_AKCJI` w `lib/notifications.ts`: prośby o dołączenie,
oferty miejsca z rezerwy, rozliczenia), nie wiadomości. Czerwona „2" obok różowej „32"
nie jest więc rozjazdem tego samego licznika, tylko dwiema różnymi rzeczami — patrz
komentarz w `NotificationBell.tsx` i AGENTS.md → Konwencje (kolor niesie znaczenie).

**Każde zapytanie ignoruje odpowiedź, która wróciła po zmianie trasy.** Wszystkie cztery
efekty w `BottomNav.tsx` (prośby, wiadomości „Moje", wiadomości+nowość „Grupy", pobliskie
nowe) trzymają lokalną flagę `aktualne`, zerowaną w funkcji sprzątającej efektu — bez tego
wolniejsza odpowiedź z POPRZEDNIEJ trasy mogła wrócić PO szybszej odpowiedzi ze świeżo
odpalonego zapytania i nadpisać poprawny stan starym, zostawiając kropkę zapaloną bez
żadnego realnego powodu. Zgłoszone wprost jako różowa kropka na „Moje" mimo zera
nieprzeczytanych wiadomości widocznych na samej stronie.

**Błąd zapytania gasi kropkę, nie zostawia poprzedniej wartości.** Powyższa poprawka nie
wystarczyła — kropka na „Moje" wracała mimo przeczytania wiadomości. Każdy `.then()` w tych
efektach kończył się gołym `.catch(() => {})`: przy błędzie (chwilowy problem sieci,
odświeżenie tokenu Supabase w trakcie) stan po prostu zostawał taki, jaki był PRZED
nieudanym zapytaniem — jeśli ostatnia udana odpowiedź brzmiała „są nieprzeczytane", kropka
świeciła dalej w nieskończoność, aż trafi się kolejne udane zapytanie. `catch` w każdym z
czterech efektów ustawia teraz jawnie `false` (`null` dla nazwy grupy) zamiast nic nie
robić — brak pewności o stanie ma zawsze wygrywać z fałszywie zapaloną kropką.

Pomarańczowa kropka **wymaga zgody na lokalizację JUŻ udzielonej** — sprawdzana cicho przez
`hasGeolocationPermission()` (`lib/geo.ts`, Permissions API), bez pytania o nią. Gdyby zamiast
tego kropka wołała `getCurrentLocation()` wprost, każda zmiana trasy wywoływałaby systemowe
okno o zgodę na lokalizację bez żadnego kontekstu — dla kogoś, kto jej nigdy nie udzielił.
Brak zgody = brak kropki, nie prośba w tle.

**Liczba nadchodzących meczów na „Moje".** W prawym górnym rogu ikony „Moje" stoi
zielona plakietka z liczbą meczów, w których gram, czekam na rezerwie albo organizuję —
od dzisiaj w przód, bez odwołanych (`policzNadchodzaceMoje()` w `lib/events.ts`, ten sam
zbiór co `getMyActiveEventIds()`, więc kliknięcie pokazuje dokładnie tyle pozycji, ile
mówi plakietka). Zero nie renderuje nic, powyżej `LIMIT_LICZNIKA` pokazuje „99+". Kolor zielony,
nie różowy/niebieski/pomarańczowy — to stan, nie zdarzenie (patrz AGENTS.md, Konwencje).
Niebieska kropka „prośba o dołączenie" schodzi przez to do dolnego rogu ikony.

**Chmurka wiadomości to własny kształt, nie ikona z biblioteki.** `MessageCircle` z lucide
w rozmiarze 12 px zlewał się w plamę (okrąg z detalami w środku; wypełniony traci wszystko
poza obrysem). dawny `IkonaWiadomosci.tsx` (usunięty 2026-12-05) rysował prostokąt z zaokrąglonymi
rogami i ogonkiem, bez detali w środku, z białą obwódką wpisaną w kształt
(`paint-order: stroke` — ring z Tailwinda rysowałby prostokąt wokół pola ikony).

**Dymki przy pierwszym zapaleniu kropki.** Gdy kropka na dolnej nawigacji przechodzi z
wyłączonej na włączoną (nie przy każdej zmianie trasy, dopóki świeci — `poprzednieAktywne`
w `BottomNav.tsx` łapie wyłącznie to przejście), nad ikoną na 4 s pojawia się mała czarna
etykieta z krótkim wyjaśnieniem: „Nowa prośba o dołączenie" (niebieska, „Mecze"), „Nowa
wiadomość w meczu {tytuł}" i „Nowa wiadomość w grupie {nazwa}" (obie kierowane na
„Rozmowy" — tytuł i nazwa z `najswiezszaNieprzeczytana()` w `lib/rozmowy.ts`, czyli
z tej samej listy, która karmi plakietkę; osobne typy/liczniki, żeby dymek jednoznacznie
wiedział, przy której ikonie stanąć), „Nowa gra w grupie {nazwa}" (pomarańczowa na „Ekipy"
— `getNewGroupEventGroup()` w `lib/groups.ts`, ekipa z najświeższym nowym meczem, gdy
nowych jest kilka naraz), „Nowa gra w promieniu 5 km" (pomarańczowa na „Szukaj").
Licznik pokazań w `localStorage` (`bojo:dymek-pokazania:<typ>`) jest per typ — po 5
pokazaniach danego typu dymek przestaje się pojawiać, zakładamy że użytkownik już wie,
co ten wskaźnik znaczy.

**Pomarańczowy wskaźnik gaśnie razem ze swoim dymkiem, różowy nie.** Gdy dymek znika,
`wygasWskaznik()` zapisuje „widziano" pod tym samym kluczem, co odwiedzenie strony
(`kluczGrupyWidziano(id)` dla nowego meczu w ekipie, `KLUCZ_WYDARZENIA_WIDZIANO` dla gier
w pobliżu) — więc gaśnie też kropka na karcie ekipy na `/grupy`. Uzasadnienie wprost
z konwencji kolorów: pomarańczowy znaczy „nowość, o której jeszcze nie wiesz", a dymek
wymieniający ekipę z nazwy tę wiadomość właśnie dostarczył. Różowa plakietka NIE gaśnie —
ona nie mówi „jest nowość", tylko „jest coś do przeczytania", co znika dopiero po
przeczytaniu; dymek trwa 4 s i można na niego nie patrzeć, a zgubiona w ten sposób
wiadomość nie ma jak się upomnieć.

**Najwyżej jeden dymek na ekranie naraz.** Gdy kilka kropek zapala się w tym samym
przeliczeniu (typowo przy pierwszym załadowaniu), dymki nie renderują się równolegle —
zasłaniałyby się nawzajem na wąskim pasku pięciu ikon. `BottomNav.tsx` trzyma pojedynczy
stan `dymekWidoczny` (typ + tekst + `href` ikony, do której należy) i kolejkę
`kolejkaDymkow`: pierwszy trafiony typ pokazuje się od razu, reszta czeka w kolejce
i pokazuje się po kolei, jeden po drugim, każdy na swoje 4 sekundy. Dymek jest zawsze
przypięty do konkretnej ikony przez `href` — komponent `NavLink` dostaje gotowy tekst
tylko wtedy, gdy `dymekWidoczny.href` zgadza się z jego własnym `href`.

Dymek nad skrajną ikoną (pierwszą — „Znajdź grę", ostatnią — „Grupy") wystawał poza ekran:
wyśrodkowany nad wąską kolumną blisko krawędzi, ciągnął się poza jej brzeg (zgłoszone wprost,
ze zrzutem). `NavLink` dostaje prop `dymekAlign` (`'left' | 'center' | 'right'`) — skrajne
kolumny w `BottomNav.tsx` przypinają dymek do swojej wewnętrznej krawędzi zamiast centrować
go nad ikoną, środkowe trzy kolumny zostają wyśrodkowane jak dotąd.

**Zakładka Info turnieju w układzie „bilet” (2026-12-05, wybór właściciela z trzech makiet).**
Na górze karta z plakietką stanu, sportem i „Udostępnij”, pod nią DUŻA data i godzina
(bursztynowa), niżej miejsce z „Nawiguj” (albo „Miejsce jeszcze nieustalone…”). Cały blok miejsca
jest linkiem do Map Google (`dojazdTurnieju()`): pinezka, potem adres, a gdy organizator wpisał
tylko nazwę obiektu, nazwa z miastem. W zapisach
druga karta: „Zostały N miejsca” obok licznika „7/10 drużyn” nad paskiem, wpisowe, skład,
termin zapisów i bursztynowy „Zgłoś drużynę” w środku karty (na pozostałych zakładkach
przycisk zostaje osobno). Dalej karta „Jak gramy” (format, skład, czas meczu, wpisowe
poza zapisami), „O turnieju” (opis organizatora), przerwy, regulamin, organizator,
galeria i sponsorzy. Data i liczba drużyn nie powtarzają się już w dwóch miejscach.
„Obserwuj turniej” jest schowane (`POKAZ_OBSERWUJ = false` w `TurniejClient.tsx`);
`obserwujTurniej()` i tabela zostają.

**„Lista | Mapa” w Szukaj poniżej 380 px to same ikony (2026-12-28).** Z podpisami przełącznik
spadał pod „Mecze | Obiekty”; nazwa zostaje dla czytnika (`SegmentedToggle`, `podpisy`).

**Karta meczu: dzień pod godziną, miejsce od miejscowości (2026-12-05).** Lewa kolumna
`EventBrowseCard` to „kiedy”: godzina, pod nią dzień („Dzisiaj”, „czw. 7 sty”)
i odliczanie, od 2026-12-28 na tle boiska danego sportu zamiast napisu ze sportem (`ui/KolumnaBoiska.tsx`). Środkowy wiersz zostaje dla miejsca w dwóch liniach i zaczyna się od
miejscowości: `miejsceZMiastem()` (`lib/utils.ts`) skleja „Poznań · Ośrodek…”, miasto
bierze z `fields.city` (dociągane w `getPublicEvents()`, `getMyGroupEvents()`,
`getMyParticipatedEvents()`, `getEventsByGroup()` i `getMyInvites()`; `toEvent()` czyta
zagnieżdżone `fields(...)` sam), a bez niego z ostatniego członu adresu (`miastoMeczu()`).
Uwaga: `fields.city` wypełnia `scraper/backfill_lokalizacja.py` najbliższym miejscem z OSM,
więc w dużym mieście bywa tam osiedle („Łęgi Dębińskie” zamiast „Poznań”). Miasta zawartego w nazwie nie powtarza.
Na `/turnieje` nadtytuł karty ma krótki termin („27 wrz, 10:00”, `etykietaTerminuKrotka()`),
a pigułki filtrów mieszczą się w jednym wierszu na 390 px. Górny wiersz Szukaj ma ten sam
układ co na innych zakładkach: tytuł „Szukaj” (`TytulEkranu`) z dzwonkiem, chmurką
i awatarem, pod nim przełączniki Mecze | Obiekty i Lista | Mapa, a niżej pole
„Nazwa, miasto, adres…” z przyciskiem filtrów obok (`PrzyciskFiltrow`). Na mapie ten
sam nagłówek stoi na pełnym tle, więc przełączenie lista ↔ mapa niczego nie przesuwa.
Szukanie meczów (`filtrujGryMapy()`) bierze tytuł, obiekt, dzielnicę, miasto i adres,
bez ogonków. W wierszu tożsamości kolejność to dzwonek, chmurka rozmów, awatar.

**Pasek i dzwonek nie pobierają wszystkiego przy każdej zmianie trasy (2026-12-05).**
Każde przejście między zakładkami wysyłało 26–52 zapytań, z czego ~16 to liczniki
`BottomNav` i dwa razy 50 powiadomień (dzwonek montuje się z każdą stroną, często
w dwóch kopiach). Dziś `useKluczOdswiezania()` w `BottomNav.tsx` przelicza liczniki
najwyżej co 30 s, z wyjątkiem wyjścia z rozmowy, meczu, ekipy albo powiadomień (licznik
ma spaść od razu po przeczytaniu) i powrotu na kartę. Dzwonek trzyma listę we wspólnej
pamięci modułu przez 60 s (`powiadomieniaZPamieci()`), a zmiany na żywo dalej przychodzą
kanałem realtime. Zmierzone lokalnie: przejście na Turnieje 28 → 12 zapytań.

**„Moje mecze” nie pobierają całej historii (2026-12-05).** `getMyParticipatedEvents()`
ściągało KAŻDY mecz, w którym człowiek kiedykolwiek był (pełne wiersze ze składami), żeby
pokazać kilka nadchodzących; plakietki nieprzeczytanych czytały do tego komentarze
wszystkich minionych meczów. Dziś funkcja przyjmuje okno dat (`{ od, doDnia }`):
`/moje-gry` bierze od `OKNO_ROZLICZEN_DNI` (60) dni wstecz, bo tyle obejmuje „Do
rozliczenia”, a `/profil/historia` tylko do dziś. Plakietki liczą się z już
pobranych meczów, bez `getMyActiveEventIds()`. Starsze nierozliczone mecze są w historii.
Przełącznik Lista | Mapa w Szukaj ma podpisy obok ikon (`SegmentedToggle` z `podpisy`).

**Od 1024 px (`lg`) lista i mapa stoją obok siebie, bez przełącznika** (decyzja
właściciela 2026-12-18), w „Szukaj” (`VenueExplorer.tsx`) i w „Znajdź mecz”
(`EventsListView.tsx`). Przełącznik „Lista | Mapa” (i guzik mapy w „Znajdź mecz”)
renderuje się tylko poniżej 1024 px; tablet 768–1023 px zostaje przy przełączniku,
bo w dwóch kolumnach obie byłyby za wąskie. Na mapie stoi „Zwiń listę” / „Pokaż listę”
(`PrzyciskZwinieciaListy.tsx`); stan trzyma `useListaObokMapy()` w `lib/listaObokMapy.ts`
(wspólny dla obu ekranów, `localStorage`). Leaflet sam nie zauważa zmiany szerokości
kontenera bez zmiany okna, więc mapy obserwuje `useMapaDopasowanaDoRozmiaru()`
(`ResizeObserver` → `invalidateSize()`). W „Znajdź mecz” karty idą w jednej kolumnie
(kolumna listy ma 26rem), a mapa montuje się tylko na szerokim ekranie albo po
wybraniu „Mapa”, żeby telefon nie ładował Leafleta. Testy klikalności przełączają widok
przez `wybierzWidok()` z `e2e/wspolne.ts`, który od 1024 px nic nie klika.

**Plakietka „💬 N" na karcie meczu prowadzi prosto do Rozmowy, nie do zakładki Mecz.**
Cała karta (`EventBrowseCard.tsx`) to jeden `<Link>` na `/wydarzenia/[id]`; plakietka
z liczbą nieprzeczytanych wewnątrz niej przejmuje kliknięcie (`stopPropagation` +
`router.push`) i nawiguje na `/wydarzenia/[id]?tab=rozmowa` — adres, który
`EventDetailClient.tsx` już umiał czytać (`?tab=`), tylko nic go dotąd nie generowało.
`role="link"` + `onKeyDown` (Enter/Spacja), żeby plakietka została osiągalna
z klawiatury mimo że nie jest osobnym `<a>`.

**Panel rozmów pod przytrzymaniem „Moje" już nie istnieje — zastąpił go ekran
`/rozmowy`.** Wysuwany arkusz (`components/layout/PanelRozmow.tsx`) miał dwa
ograniczenia nie do naprawienia bez zmiany formy: otwierał go GEST, którego nikt nie
odkryje sam, i jako warstwa nad inną stroną nie miał własnego adresu — nie dało się
do niego wrócić „wstecz" ani wysłać linku. Rozmowy mają dziś własne miejsce w dolnej
nawigacji, własną trasę i plakietkę z liczbą nieprzeczytanych (wyżej).

**Pomarańczowa kropka na konkretnej karcie, nie tylko na ikonie/liście.** Zbiorcza kropka
(„Grupy", „Znajdź grę", karta ekipy na `/grupy`) mówi „coś jest nowe", ale nie wskazuje
CO — zgłoszone wprost. `EventBrowseCard` dostał prop `isNew`: pomarańczowa kropka w rogu
ikony sportu na konkretnym wpisie. Na `/wydarzenia` — `EventsListClient.tsx` odczytuje
`KLUCZ_WYDARZENIA_WIDZIANO` PRZED nadpisaniem go na „teraz" (inaczej porównanie zawsze
wypadałoby „nic nie jest nowe") i przekazuje starą wartość do `EventsListView` jako
`widzianoWczesniej`; `null`/`undefined` (pierwsza wizyta) świadomie nie oznacza niczego —
na pierwszej wizycie KAŻDE wydarzenie byłoby „nowe", co zalałoby listę kropkami. Na
`/grupy/[id]` (zakładka Mecze, też „Najbliższy mecz" nad zakładkami) — ten sam wzorzec ze
starą wartością `kluczGrupyWidziano()`, zmienna `grupaWidzianaWczesniej` w
`GroupDetailClient.tsx`.

„Nieprzeczytane" liczy się z `localStorage` („ostatnio widziano" per mecz/ekipa,
`kluczRozmowyWidziano()`/`kluczTablicaWidziano()`), nie z tabeli w bazie — własne
wiadomości nigdy się nie liczą, bo nadawca widział je w momencie wysyłania.

**Znacznik zapisuje KAŻDA droga do rozmowy — od 2026-09-10.** Do tej pory robiły to
wyłącznie zakładki na stronie meczu (`EventDetailClient`) i na stronie ekipy
(`GroupDetailClient`). Trasy `/rozmowy/mecz/[id]` i `/rozmowy/grupa/[id]` — czyli te,
którymi wchodzi się z listy rozmów, a więc po powiadomieniu — nie zapisywały go **wcale**,
więc rozmowa przeczytana tą drogą zostawała nieprzeczytana na zawsze. Zgłoszone wprost:
„ciągle dostaję info, że mam 2 niewyświetlone wiadomości, mimo że je wyświetliłem, a nawet
na nie odpisałem". Objaw był tym bardziej mylący, że `RozmowyClient` od początku odświeżał
listę przy powrocie na kartę — machineria działała, tylko nie miała czego odczytać.

Oba kliencki zapisują znacznik przy WEJŚCIU i przy WYJŚCIU (sprzątanie efektu), żeby
wiadomość, która przyszła w trakcie czytania, była przeczytana tak samo jak te sprzed
wejścia. Sprzątanie łapie nawigację WEWNĄTRZ aplikacji; twarde zamknięcie karty jej nie
uruchamia i to jest w porządku — wejście i tak już zapisało znacznik. Rozmowa prywatna
(`/rozmowy/[id]`) rozwiązuje to samo inaczej i działała od początku: przepisuje znacznik
przy każdej zmianie liczby wiadomości. Pilnuje tego `e2e/rozmowy-oznacz-przeczytane.klikalnosc.spec.ts`.
`getMyActiveEventIds()` (gram/rezerwa/organizuję) **nie filtruje po dacie** — mecz
z historii z nową wiadomością też zapala różową kropkę na „Moje"; `/moje-gry` (zakładka
Historia) i mecze ekipy (`/grupy/[id]`, sekcja Historia) przekazują `unreadMessages` do
`EventBrowseCard` również tam, nie tylko w Nadchodzących. To jednak nie wystarczyło samo
w sobie — **`EventBrowseCard` w ogóle nie renderował plakietki w gałęzi JSX dla
rozegranych meczów** (osobny branch od meczów nadchodzących, bez badge'a niezależnie od
propa `unreadMessages`), więc kropka na „Moje" świeciła się bez żadnego widocznego śladu,
gdzie szukać wiadomości — zgłoszone wprost, dwa razy, zanim znaleziono właściwe miejsce.
Plakietka (razem ze `statusChip`) teraz stoi też w gałęzi „rozegrany/anulowany", owinięta
wspólnym `ml-auto`, żeby oba elementy trzymały się prawej krawędzi niezależnie od tego,
czy któryś z nich akurat istnieje. Ten sam mechanizm zasila plakietkę z liczbą przy
zakładce Rozmowa/Tablica (patrz zakładki `/wydarzenia/[id]` i `/grupy/[id]` niżej) oraz
ikonę z liczbą obok chipu „N wolnych miejsc"/„Rozegrany" na karcie meczu (tylko gdy
gram/organizuję/jestem na rezerwie w tym meczu).

**Kropki na karcie ekipy (`/grupy`).** Na ikonie każdej ekipy: różowa w lewym górnym rogu —
nieprzeczytana wiadomość na tablicy (ten sam `nieprzeczytane()` co wyżej) — pomarańczowa
w prawym górnym rogu — nowy mecz w ekipie od ostatniej wizyty na `/grupy/[id]`
(`maNoweMecze()`/`getGroupEventsForNew()` w `lib/groups.ts`, znacznik `kluczGrupyWidziano()`,
ustawiany przy KAŻDYM wejściu na stronę ekipy, niezależnie od zakładki — osobny od
`kluczTablicaWidziano()`, bo odpowiada na inne pytanie). Sama kropka, bez licznika — karta
listy grup ma być czytelna na pierwszy rzut oka, nie kolejnym miejscem do liczenia.

**Filtra na `/moje-gry` NIE MA** (usunięty 2026-08-28, zgłoszone wprost: „tam
z założenia nie będzie za dużo meczów więc filtr niepotrzebny"). Chip „Brakuje graczy"
zawężał listę, ale przy niewielkiej liczbie meczów na tej zakładce sam był rozwiązaniem
problemu, którego praktycznie nie ma — plakietka „N wolne miejsca" na karcie już mówi to
samo. `needsPlayers()` (`DashboardSections.tsx`) i cała logika `przechodziFiltry` zostały
usunięte razem z nim.

**Filtra „nieprzeczytane" tu NIE MA** (decyzja z 2026-08-24). Nieprzeczytane wiadomości
mają własne, mocniejsze wejście — zakładkę „Rozmowy" w dolnej nawigacji z chmurką —
a różowa plakietka na karcie i tak mówi, w którym meczu ktoś pisał.

---

## Rozmowa otwarta z listy rozmów zostaje rozmową

`/rozmowy/grupa/[id]` (`RozmowaGrupyClient.tsx`) i `/rozmowy/mecz/[id]`
(`RozmowaMeczuClient.tsx`) — od 2026-08-23. Wcześniej lista rozmów prowadziła na
`/grupy/[id]?tab=tablica` i `/wydarzenia/[id]?tab=rozmowa`, czyli **dotknięcie rozmowy
wyrzucało z komunikatora na stronę ekipy albo meczu** — z paskiem zakładek, składem,
statystykami i zarządzaniem. Człowiek dotykał wiadomości, a dostawał panel administracyjny;
„wstecz" wracało stamtąd na `/grupy`, nie do listy rozmów, więc z komunikatora nie dało się
wyjść tam, skąd się weszło (zgłoszone wprost).

Obie trasy to pełny ekran o układzie 1:1 z rozmową prywatną `/rozmowy/[id]`: własny
nagłówek zamiast paska serwisu na mobile (`hideMobileBarForUser`), dolna nawigacja
zostaje na miejscu (chowa ją wyłącznie klawiatura), wysokość liczona z widocznego okna
(`useOknoCzatu` — inaczej composer ucieka nad klawiaturę na iOS). Treść rozmowy to te same komponenty co w zakładkach
(`RozmowaGrupy`, `RozmowaWydarzenia`) i te same tabele — nic się nie duplikuje.

**Kontekst jest ODNOŚNIKIEM, nie paskiem zakładek.** `components/rozmowy/NaglowekRozmowy.tsx`
daje jeden wiersz: strzałka wstecz, awatar (okładka ekipy albo emoji sportu), nazwa,
podpis mówiący dokąd prowadzi („Otwórz ekipę", „Otwórz mecz · jutro · 18:00") i strzałka
w prawo. Cały wiersz jest celem dotknięcia (44 px) — na telefonie sama nazwa to za mały
cel. Wyjście do ekipy/meczu jest więc na żądanie, a nie nad każdą wiadomością.

Rozmowy pozostają dostępne **także** jako zakładka na stronie ekipy i meczu — kto przyszedł
zarządzać, ma je tam, gdzie były. Nowe trasy obsługują drugą drogę wejścia.

**Kto widzi.** Ekipa: członkowie (`getMyGroupPermissions()` zwraca `null` dla nieczłonka).
Mecz: uczestnicy — gram / rezerwa / organizuję (`getMyActiveEventIds()`, ten sam zbiór,
z którego bierze się lista rozmów). Prawdziwą bramką jest RLS (`group_posts`,
`event_comments`, migracja `120`); warunek w komponencie istnieje po to, żeby ktoś
z linku dostał zdanie wyjaśnienia i przycisk do ekipy/meczu zamiast pustego czatu z polem
do pisania, które i tak odbije baza. Obie trasy są `noindex`.

---

## „Wstecz" wraca do poprzedniego ekranu, nie do sztywnego rodzica

`lib/historia.tsx` — od 2026-08-23. Ekrany szczegółowe miały wstecz zapisane na sztywno
do JEDNEGO rodzica, mimo że wchodzi się na nie z wielu miejsc. Do `/grupy/[id]` prowadzi
siedem dróg (kafelek na stronie głównej, `/moje-gry`, lista rozmów, strona meczu,
przytrzymanie „Ekipy", kod zaproszenia, przełącznik ekip), a wstecz zawsze szło na
`/grupy`; do `/rozmowy/[id]` wchodzi się też z profilu gracza, a wstecz zawsze szło na
`/rozmowy`. Opisane przez użytkownika jako „wstecz prowadzi w losowe miejsca" — nie było
losowe, było stałe i przez to prawie zawsze złe.

Druga połowa problemu: te ekrany robiły `router.push()`, nie `back()`. Push **dokłada**
wpis do historii, więc systemowe „wstecz" tuż po naszym „wstecz" wracało na ekran, z
którego się właśnie wyszło — pętla.

**Mechanika.** `SledzenieHistorii` (montowane w `app/layout.tsx`) liczy przejścia między
ekranami w tej karcie przeglądarki. `useWstecz(zapasowyCel)` woła `router.back()`, gdy
jest dokąd wracać w aplikacji, a `router.replace(zapasowyCel)`, gdy nie ma — czyli po
wejściu z powiadomienia push, z linku od kolegi albo z ikony PWA, gdzie kontekst JS jest
świeży, a historia pusta albo cudza. `replace`, nie `push`, właśnie po to: po wejściu
z linku systemowe „wstecz" ma wyprowadzić z aplikacji, a nie odbić z powrotem.

Powrót ZDEJMUJE poziom licznika zamiast go dokładać (`oznaczPowrot()` przed `router.back()`)
— bez tego licznik tylko by rósł, bo `back()` też zmienia trasę, i po dojściu do korzenia
aplikacja dalej twierdziłaby, że jest gdzie cofać.

**Ograniczenie, świadome:** licznik żyje w pamięci modułu, więc twarde przeładowanie (F5)
zeruje go i wstecz użyje rodzica zamiast prawdziwej historii. To bezpieczna strona pomyłki
— rodzic zawsze istnieje i jest sensowny, a `router.back()` na cudzy wpis w historii
wyprowadziłby z aplikacji bez ostrzeżenia.

**Gdzie działa:** `/grupy/[id]`, `/grupy/[id]/edytuj`, `/grupy/nowe`, `/wydarzenia/[id]`
(z zachowanym wyjątkiem „prosto z kreatora" → `replace('/moje-gry')`, żeby wstecz nie
wracało do wypełnionego formularza), `/rozmowy/[id]`, obie nowe trasy rozmów oraz
`/gracz/[id]` — ten ostatni **nie miał wcześniej ŻADNEGO wyjścia**, mimo że otwiera się
ze składu meczu, z awatara w rozmowie i z listy ekipy.

`/boisko/[id]` zostaje przy własnym mechanizmie (`lib/powrot.ts`, `sessionStorage`):
trasa jest prerenderowana i cel powrotu niesie tam pełny stan mapy, którego sama historia
nie odda.

**Pisząc nowy ekran szczegółowy: `useWstecz(rodzic)`, nie `router.push(rodzic)`.**

---

## Górny pasek nawigacji — inny dla zalogowanych na mobile

Poniżej `md` (768px) zalogowany użytkownik dostaje w `Header.tsx` **inny pasek** niż
wylogowany i niż desktop: bez logo, `h-12` zamiast `h-16`, po prawej dzwonek powiadomień
(`NotificationBell`) i awatar linkujący do `/profil` — zamiast logo + hamburgera. Powód:
wszystko, co było w arkuszu hamburgera dla zalogowanego (Moje mecze, Grupy, Moje obiekty,
panel admina, profil, motyw, Wyloguj), już jest dostępne w dolnym panelu nawigacji albo na
`/profil` — drugi zestaw tych samych skrótów tylko zjadał pierwszy ekran.

Skutek uboczny: dzwonek powiadomień, wcześniej wyłącznie w bloku `hidden md:flex`, jest
teraz dostępny na telefonie.

### Kierunek A 1:1 z makietami, tylko ciemny motyw (od 2026-12-04)

**Stan dzisiejszy, ważniejszy niż opis historyczny poniżej.** Decyzja właściciela
przy przejściu na kierunek wizualny A („tablica wyników”, makiety pod `/makiety`,
[makiety.md](./makiety.md)), doprecyzowana tego samego dnia: „ma być 1:1 jak na
makietach”. Makiety (`components/makiety/`) są wzorcem; ekrany aplikacji odtwarzają
ich układ, nie tylko kolory.

- **Zalogowany na telefonie NIE ma paska z logo.** Każdy ekran główny ma duży tytuł
  (`components/layout/TytulEkranu.tsx`: „Znajdź mecz”, „Moje mecze”, „Rozmowy”,
  „Turnieje”, „Profil”) z dzwonkiem i awatarem po prawej (`MobileIdentityRow`).
  `Header` ukrywa się na telefonie dla każdego zalogowanego (`suppressMobileBar`);
  logo zostaje na stronie głównej, przy logowaniu i na komputerze. Od 2026-12-04
  (wieczór) zalogowany widzi na telefonie sam znak „b” (`LogoIcon`, 44 px, link do `/`)
  po lewej od tytułu ekranu, w `TytulEkranu`; niezalogowany go nie dostaje, bo ma
  pasek z pełnym logo. Pierwsza wersja
  tego dnia (logo na każdym ekranie) została wycofana, bo odbiegała od makiet.
- **Aplikacja jest wyłącznie ciemna.** `layout.tsx` wymusza `forcedTheme="dark"`,
  przełączniki motywu zniknęły z nagłówka i z `/profil` (sekcja „Wygląd”).
- **Skala `slate` w `tailwind.config.ts` jest zielona** (tła `#061d12`/`#0b2a1a`,
  ramki `#1d4a32`), więc istniejące klasy `dark:bg-slate-800` dają zielone karty bez
  przepisywania komponentów. Neutralna szarość (stan „Zapisy zamknięte”) to od tej
  pory `zinc-*` (`lib/stanZapisow.ts`), nie `slate-*`. `globals.css` podmienia
  `bg-white` na kolor karty, więc element, który MUSI być biały (przycisk Google,
  kod QR turnieju), używa `bg-[#ffffff]`.
- **Znajdź mecz** (`EventsListView`): tytuł ze znakiem „b”, pod nim pole szukania z kwadratowymi przyciskami mapy i filtrów obok (w wierszu tytułu tytuł zawijał się na 390 px),
  nagłówki dni (rząd szybkich chipów Dziś / 3 dni / Tydzień / sporty usunięty
  2026-12-08 na prośbę właściciela; te same zakresy są w oknie filtrów), „Dziś · środa”. Karta meczu
  (`EventBrowseCard`): godzina i dzień na tle boiska po lewej, pod nimi odliczanie „za 43 min”
  (bursztyn, tylko w ciągu doby), licznik `X/Y` jak tablica wyników po prawej
  (od 2026-12-28 bez słowa „graczy” i plakietki „Wolne N”, zostaje „Brakuje N” przy 1-2 miejscach)
  w kolorze stanu: biały wolne, bursztyn 1-2 miejsca, błękit komplet, szarość
  zamknięte. Pusta lista to „0 / 0” i „Na razie cisza na boiskach w okolicy.”
  z bursztynowym „Zorganizuj mecz” i „Powiadom mnie, gdy się pojawi” pod nim, na
  `/wydarzenia` i na liście meczów w `/mapa` (`VenueExplorer`) tak samo. Przy pustej
  liście alert jest przyciskiem W TREŚCI (szary, pełna szerokość, jak na makiecie);
  pływająca pastylka „Powiadom o nowych meczach” i dymek „Brak meczów dla tych
  filtrów” pokazują się tylko nad niepustą listą. Zdanie z makiety „daj znać, że
  czekasz” NIE weszło, bo takiej funkcji nie ma (pomysł w BACKLOG.md, §8).
- **Górny pasek gościa: Mecze · Turnieje · Boiska, na telefonie i na komputerze**
  (`MENU_GOSCIA` w `components/layout/Header.tsx`, decyzja właściciela 2026-12-18).
  Wcześniej komputer pokazywał gościowi „Szukaj · Turnieje” i nie miał wejścia do
  katalogu boisk. Zalogowany na komputerze ma dalej `NAV_LINKS` (Mecze, Szukaj,
  Turnieje, Ekipy), jak w dolnej nawigacji.
- **Dolna nawigacja: Mecze · Szukaj · ＋ · Turnieje · Ekipy** (decyzja właściciela
  2026-12-05, po rozmowie z Jachem). Turnieje robią dziś najwięcej ruchu, a rozmów
  używa jedna ekipa, więc zakładka Rozmowy oddała miejsce Turniejom. Pływający
  „+ Nowy mecz” i zakładka Turnieje z „wariantu 3” (2026-12-04) przeżyły jeden dzień;
  środkowy „+” wrócił.
  - **Rozmowy to chmurka obok dzwonka** (`components/layout/PrzyciskRozmow.tsx`),
    w wierszu tytułu ekranu (`MobileIdentityRow`) i w nagłówku (`Header`, także na
    komputerze). Rozmiar, odstęp i geometria plakietki jak w dzwonku, plakietka
    RÓŻOWA z liczbą nieprzeczytanych. Liczbę liczy dalej `BottomNav` (te same
    `pobierzRozmowy()`/`policzNieprzeczytane()`) i podaje przez `lib/licznikRozmow.ts`,
    więc nie ma drugiego zapytania na każdym ekranie. Przy `SHOW_TURNIEJE = false`
    chmurki nie ma, a Rozmowy wracają do paska.
  - **Szukaj ma dwa tryby: Mecze · Obiekty.** Tryb „Turnieje” w Szukaj
    (`?gry=turnieje`, 2026-12-05 rano) wycofany razem z samoczynnym przełączaniem,
    kiedy Turnieje dostały własną zakładkę. `SegmentedToggle` przyjmuje dalej N opcji.
  - **Karta turnieju na górze „Moich meczów”** (`components/turnieje/KartaTurniejuNaZywo.tsx`):
    w dniu turnieju albo w trakcie stoi nad najbliższym meczem. Te same dane i słowa co
    baner w nagłówku (`pasek_turniejow()`, migracja `199`): drużyna gracza i jej następny
    mecz albo wynik na żywo, „Grasz? Znajdź swoją drużynę”, „+N inne turnieje” (prowadzi
    do `/turnieje`). Na tym ekranie zastępuje baner: na telefonie zalogowany nie widzi
    nagłówka, więc baner się tam nigdy nie pokazywał.
    Rozegrany turniej (komplet wyników, nawet bez kliknięcia „Zakończ”) zostaje do końca
    dnia ostatniego wyniku jako „Turniej zakończony · wyniki i podium” z przyciskiem
    „Zobacz wyniki”, następnego dnia znika (migracja `212`, 2026-12-14).
  - **Przełącznik „Mecz | Turniej” na początku kreatora**
    (`components/events/PrzelacznikTworzenia.tsx`): w kroku 1 `/wydarzenia/nowe`
    (domyślnie Mecz; nie przy kreatorze z przypiętą ekipą) i nad `/turnieje/nowe`.
    Od 2026-12-29 trzy kreatory (mecz, sparing, turniej) mają wspólną ramę
    `components/events/RamaKreatora.tsx`: ta sama szerokość, wiersz z krzyżykiem, tytuł
    „Nowy …” w jednej linii, sport jako pierwsze pole i pasek akcji na dole, więc przy
    przełączaniu nic nad formularzem nie skacze. Wiersz asystenta stoi pod sportem, bo sparing go nie ma.
  - **„Tak zobaczą to inni”** w każdym kreatorze: prawdziwa karta z listy (`EventBrowseCard`
    na kroku 3, `KartaTurnieju`, `KartaSparingu`) na danych z formularza (`lib/podgladKreatora.ts`).
  - **Ekipy**: tytuł „Ekipy” (było „Twoje ekipy”, nie mieściło się obok czterech
    ikon). Nowa ekipa to pływający przycisk „+ Nowa ekipa” (niżej).
- **„Mecz”, nie „gra”** (decyzja właściciela 2026-12-04, „mamy pomieszane pojęcia”):
  rzeczownik w treści widocznej dla gracza to zawsze mecz („Znajdź mecz”, „Moje
  mecze”, „Mecze dziś”, przełącznik „Mecze / Obiekty”, „Nowy mecz w promieniu 5 km”).
  Czasownik zostaje („kto gra”, „grasz”), tak samo terminy turniejowe („czas gry”,
  „zasady gry”, „awans bez gry”). Adresy bez zmian: `/moje-gry`, `?gry=0`. Reguła
  zakazanych fraz (`ZAKAZANE_W_TSX`) łapie też „otwarte mecze … w okolicy”.
- **Nagłówek dla niezalogowanego**: jeden przycisk „Zaloguj się”, na telefonie „Zaloguj” (od 2026-12-28, bo
  przy 320 px wychodził za ekran) (wcześniej
  „Dołącz” i ikona konta); zakładanie konta jest na ekranie logowania („Załóż je”).
  Tło strony głównej i logowania to linie boiska z kołem środkowym i łukami przed
  polami karnymi (`components/home/landing/LinieBoiska.tsx`).
- **Strona meczu**: nadtytuł z datą, tytuł 32 px, licznik 96 px z ceną i rzędem
  slotów, zielony pasek „Grasz. Masz miejsce nr N.”, zakładki **Skład / Rozmowa /
  Info** (termin, miejsce, cechy meczu i organizator przeszły do zakładki „Info”),
  ponumerowany skład, ciemny pasek zapisu z ceną po lewej (cena tylko dla
  zalogowanego; niezalogowany ma w pasku same przyciski). **Przyklejonego paska
  „Jesteś w składzie / Wypisz się” już nie ma**: status mówi karta „Grasz” na
  górze, a „Wypisz się z meczu/rezerwy” to obrysowany czerwony przycisk na samym
  dole zakładki Skład. „Zaproś”, „Udostępnij” i „Kopiuj” stoją w jednym wierszu.
- **Moje mecze**: od 2026-12-05 ta sama karta co w Szukaj (`EventBrowseCard`) dla
  każdego meczu, z rolą na karcie (Grasz ✓, Organizujesz, Rezerwa, Obserwujesz,
  Zaproszenie); duża karta „najbliższego meczu” i wiersze „Dalej w kalendarzu” zniknęły.
  Zaproszenie ma bursztynową ramkę i nadtytuł „Zaproszenie”, żeby nie czytało się jak
  „biorę udział”. Turnieje pod meczami.
- **Rozmowy**: kafelek z inicjałami (mecz bursztynowe na ciemnym, ekipa zielony,
  prywatna okrągły awatar), dopisek rodzaju „MECZ · / EKIPA · / PRYWATNA ·” przed
  zajawką, różowa plakietka z liczbą.
- **Profil**: awatar, nazwa i „Edytuj” w jednym wierszu, trzy kafelki (mecze, gole,
  obecność), „Zobacz, jak widzą Cię inni →”, ustawienia jako rozwijane wiersze
  (Powiadomienia, Alerty o nowych meczach, Numer telefonu, Zgłoś błąd, Wyloguj się).
  Kotwica `/profil#powiadomienia` sama rozwija wiersz powiadomień.
- **Profil gracza** (`/gracz/[id]`): nagłówek bez karty, plakietki „Organizator · N”
  i „Niezawodny”, te same trzy kafelki, płaska lista „Ostatnie mecze”.
- **Obiekt** (`/boisko/[id]`): duży tytuł, chipy obrysowane, „Nadchodzące mecze tutaj”
  jako wiersze z licznikiem, para przycisków „Zorganizuj tutaj” (bursztyn) i „Dojazd”.
- **Turnieje**: tytuł bez przycisków (poza dzwonkiem i awatarem), nowy turniej przez
  pływający przycisk „+ Nowy turniej” (niżej), filtry jako chipy jak na liście meczów.
- **Pływający przycisk z napisem na Turniejach i Ekipach** (opcja 3 z propozycji,
  decyzja właściciela 2026-12-05): bursztynowa pigułka „+ Nowy turniej” / „+ Nowa ekipa”
  w prawym dolnym rogu, nad dolną nawigacją (`components/ui/PrzyciskNowego.tsx`,
  odstęp z `--dol-bezpieczny`, warstwa `WARSTWA.przyciskPlywajacy`). Przy przewijaniu
  w dół zwija się do kółka z plusem, przy przewijaniu w górę wraca napis. Zastąpił
  kwadratowy „+” w nagłówku ekranu (daleko od kciuka, nie mówił, co tworzy). Mecze
  zostają przy środkowym „+” w dolnej nawigacji. Niezalogowanego na Turniejach
  przycisk prowadzi przez logowanie. Przy pustym stanie (zero turniejów, zero ekip)
  przycisku NIE ma (decyzja właściciela 2026-12-08): „Utwórz turniej” / „Załóż ekipę”
  stoją w samym pustym stanie, drugi bursztynowy przycisk tylko je dublował; pusty stan
  turniejów ma ten przycisk także dla niezalogowanego (przez logowanie). Tak samo
  „Szukaj” nie pokazuje paska „0 meczów” / „0 boisk” nad pustym stanem.
  Strona turnieju: nazwa 26 px, zakładki-pigułki.
- **Kreator meczu**: trzy paski postępu z „n z 3”, duży tytuł kroku („W co i kiedy
  gracie?”, „Gdzie gracie?”, „Dla kogo jest mecz?”), sporty jako duże kafelki,
  liczba miejsc jako licznik 56 px między przyciskami, „Dalej” bursztynowe.
- **Logowanie** (`/logowanie`): osobny ekran na tle linii boiska, bez listy meczów
  pod spodem (znak „b” zamiast pełnego logo, „Wbijaj na bojo!”, biały przycisk Google, „albo e-mailem”, hasło
  i link bez hasła jak dotąd). `LoginBackdrop` usunięty.
- **Strona główna**: pierwszy ekran „Zorganizuj mecz w dwie minuty.” z tablicą meczu
  (`TablicaHero`; od 2026-12-05, przez dzień stało tu „Skład zbiera się sam.”, wycofane
  decyzją właściciela, bo skład zbiera organizator linkiem, a Bojo tylko liczy), pod nim
  sekcja „Tak wygląda mecz w Bojo” z animacją telefonu
  (`LandingPokaz`), a dopiero potem „Koniec liczenia w wątku.” (wątek z komunikatora obok
  karty Bojo, `LandingWatek`); kolejność od 2026-12-05, wcześniej wątek stał wyżej.
  **Tablica jest klikalna od 2026-12-05**: gdy istnieje otwarty mecz publiczny, pokazuje
  najpełniejszy z nich (`meczNaTablice()` w `landing/otwarteMecze.ts`, sloty bez inicjałów)
  i prowadzi do niego; bez otwartych meczów zostaje przykład „Orlik przy Szkolnej”
  z odnośnikiem do `/wydarzenia`. Tablica i „Możesz dołączyć już dziś” czytają jedną
  listę (`pobierzOtwarteMecze()`, `cache` Reacta: jedno zapytanie na stronę). „Trzy kroki do składu” z dużymi bursztynowymi
  numerami. Copy w `landing/content.ts` (`LANDING_HERO`, `LANDING_TABLICA`,
  `LANDING_WATEK`, `LANDING_POKAZ`).
  **Jedna całość od 2026-12-05** (zgłoszone przez właściciela: „na kompie boisko się
  rozciąga, kolory sekcji niespójne”). Cała strona stoi na jednym tle (`bg-slate-950`);
  sekcje różnią się odstępem, cienkimi liniami i kartami, nie pasami innej zieleni
  (zniknęły `bg-[#0a2418]`, pasy koszenia `.hero-surface-deep`, jasne sekcje
  `bg-white`/`bg-canvas` i zielony pas `bg-primary-700` na końcu). Każda sekcja pod
  pierwszym ekranem ma ten sam nagłówek (`NaglowekSekcji`: nadtytuł + tytuł 40/56 px,
  do lewej) i tę samą kartę (`KARTA`, jak tablica w hero). Zaproszenie na końcu to
  karta NA BOISKU: strona zaczyna się i kończy liniami boiska.
  Linie boiska (`LinieBoiska`) mają **prawdziwe proporcje 105 × 68 m**: na telefonie
  boisko stoi pionowo i wypełnia sekcję (`slice`), od `md` leży poziomo, całe
  i wyśrodkowane (`meet`). Wcześniej jeden pionowy rysunek z
  `preserveAspectRatio="none"` rozjeżdżał się na szerokim ekranie w płaski pas
  z owalnym kołem środkowym. **Hero i zaproszenie biorą wariant `szeroko`**
  (2026-12-21): `meet` mierzyło boisko WYSOKOŚCIĄ sekcji, więc na komputerze było
  węższe od kolumny treści i linie bramkowe przecinały tekst. `szeroko` mierzy je
  szerokością sekcji (`slice`, najwyżej 1440 px), linie boczne mogą wyjść poza
  górę i dół. Ekran ładowania i logowanie zostają przy całym boisku (`meet`).

### Pasek znika całkiem na `/`, `/wydarzenia`, `/mapa` (historyczne, do 2026-12-04)

Na tych trzech trasach zalogowany na mobile **w ogóle nie widzi paska Header** — dzwonek
i awatar wędrują do własnego wiersza strony, wzorem tego, jak od dawna robi to pulpit
(`GreetingBar`: powitanie + awatar w jednym wierszu). Mechanizm: `Header` dostaje prop
`hideMobileBarForUser` — gdy jest `true` **i** ktoś jest zalogowany, cały `<header>`
dostaje `hidden md:block` (znika na mobile, wraca od `md:`), a jego własny mobilny
dzwonek/awatar w ogóle się nie montuje (żeby nie było trzeciego, niewidocznego kanału
realtime obok tego w treści strony).

Zastępczy wiersz to nowy, współdzielony komponent `components/layout/MobileIdentityRow.tsx`
(dzwonek + awatar, markup 1:1 z mobilnego klastra `Header`) — sam sprawdza `useAuth()`
i zwraca `null` dla wylogowanego, więc wywołujący wstawia go bezwarunkowo:

| Trasa | Gdzie wiersz siedzi |
|---|---|
| `/` | `GreetingBar` — dzwonek obok istniejącego awatara `h-10 w-10` |
| `/wydarzenia` | `EventsListView` — jeden wiersz z polem szukania (`flex-1`) + `MobileIdentityRow` |
| `/mapa` | `VenueExplorer` — ten sam wiersz obok pływającego pola szukania nad mapą |

`/moje-gry` i `/grupy` **zachowują pełny pasek Header bez zmian** — `hideMobileBarForUser`
się tam nie przekazuje. Wylogowanych i desktop `hideMobileBarForUser` nie dotyczy nigdy:
wylogowany na tych trasach nadal widzi marketingowy pasek (mapa/Dołącz/awatar) opisany
niżej, a desktop ma pełny pasek jak zawsze.

**Kompaktowy wordmark „bojo" na mobile — `/moje-gry`, `/grupy`, `/grupy/[id]`, widok
wydarzenia.** Te trasy zostawiają pasek Header (nie mają `MobileIdentityRow` we własnej
treści), a zalogowany na mobile ma tam dziś pusty lewy slot — logo (`LogoPill`) jest
`hidden md:block`. Nowy prop `Header({ showMobileWordmark })` wypełnia ten slot
tekstowym linkiem „bojo" (`font-display font-bold text-primary-700`) do `/`, bez zmiany
wysokości paska (`h-12` na mobile zostaje). Przekazywany na `app/moje-gry/page.tsx`,
`app/grupy/GroupsClient.tsx`, `app/grupy/[id]/GroupDetailClient.tsx` i
`app/wydarzenia/[id]/EventDetailClient.tsx` — nigdzie indziej.

**Hamburgera nie ma już w ogóle** — ani dla zalogowanych, ani dla wylogowanych. Arkusz
pełnoekranowy, pułapka focusa i blokada przewijania zostały usunięte z `Header.tsx`.

Wylogowany na mobile dostaje po prawej trzy elementy: **ikonę mapy** (`/mapa`), zielony
przycisk **„Dołącz"** i **ikonę awatara** (logowanie). „Dołącz" prowadzi na
`/logowanie?mode=rejestracja` i otwiera formularz od razu na zakładaniu konta —
`AuthForm` przyjmuje prop `initialMode`, domyślnie `'signin'`, więc pozostałe ~20 wejść
na `/logowanie` zachowuje się bez zmian.

Konsekwencja świadoma: **pasek przestał być nawigacją dla wylogowanego.** Do
`/wydarzenia` i `/wydarzenia/nowe` prowadzą CTA w hero landingu, klikalny krok
„Stwórz mecz" w sekcji „Jak to działa", kafelek w „Co dostajesz", pływający przycisk `+`
(`StickyCta`) oraz linki w stopce.

Desktop (`md:` i wyżej) ma na to miejsce, więc pokazuje oba wejścia z nazwami:
tekstowe „Zaloguj się" i zielone „Dołącz".

### `/profil` — nowy dom opcji z dawnego hamburgera

Zalogowany na mobile, chcąc przełączyć motyw, wejść do panelu admina albo zobaczyć swoje
obiekty, robi to na `/profil` (`app/profil/page.tsx`), nie w nagłówku:

| Sekcja | Warunek | Źródło |
|---|---|---|
| Moje statystyki | zawsze | link do `/gracz/[id]` |
| Moje obiekty | `hasManagedVenue(userId)` (`lib/api.ts`) | zarządza ≥1 obiektem |
| Panel administratora | `useAdmin()` | lista z `lib/adminLinks.ts` — ta sama, co w `AdminMenu` na desktopie |
| Wyloguj się | zawsze | istniało już wcześniej |

`lib/adminLinks.ts` i `lib/api.ts#hasManagedVenue` to wspólne źródła prawdy między
`Header.tsx` (desktop) a `/profil` (mobile) — jedna lista tras, jedno zapytanie.

---

## Szkic kreatora meczu

Kreator (`app/wydarzenia/nowe/page.tsx`) zapamiętuje wypełniany formularz w
`localStorage` przez **12 godzin** (`lib/eventDraft.ts`, `EVENT_DRAFT_TTL_MS`) — jeśli
organizator wyjdzie w trakcie (np. sprawdzić godzinę wynajmu) i wróci, formularz stoi tam,
gdzie go zostawił, zamiast zerować się do stanu początkowego.

- **Odtwarzanie**: raz, przy montowaniu. **Pomijane całkowicie** przy wejściu z `?group=`
  albo `?fieldId=` — te parametry mają własne efekty prefill i kolidowałyby z odtworzonym
  szkicem; wejście z linku obiektu/grupy to świadomy start od nowa.
- **Data w przeszłości**: jeśli odtworzona data blokowałaby krok 2 (`isPast()`), podmieniana
  jest na jutro — reszta szkicu zostaje.
- **Zapis dopiero, gdy ktoś dotknął formularza** (od 2026-12-29): kliknięcie albo wpisanie
  czegoś w `<form>` ustawia `dotkniety`. Wcześniej wystarczało, że wartość zmieniła się sama
  po montażu, więc Mecz → Turniej → Mecz witało banerem o szkicu, którego nikt nie pisał.
- **Kiedy pasek w ogóle się pokazuje** (`czyPokazacBanerSzkicu()`): gdy formularz otwiera się
  od kroku 2 lub 3 albo gdy przy pierwszym wejściu szkic ma ponad 10 minut. Przy samym
  przełączaniu zakładek wartości wracają po cichu.
- **Pasek informacyjny**: jedna linia „Wróciliśmy do Twojego szkicu (N minut/godzin temu).
  Zacznij od nowa" + osobny krzyżyk. „Zacznij od nowa" czyści `localStorage` i resetuje
  formularz do stanu początkowego; krzyżyk tylko chowa baner na czas tej wizyty
  (lokalny `useState`, nie dotyka `localStorage` ani TTL) — pojawi się znów po odświeżeniu,
  jeśli szkic wciąż jest ważny.
- **Kasowanie**: po udanej publikacji meczu, automatycznie.

Pole `nazwaWlasnaMiejsca` (nazwa dla pinezki spoza katalogu) jest w `EventDraftValues`
**opcjonalne**, a wersja schematu została na `v: 1`. To celowe: `loadEventDraft` odrzuca
szkic przy `parsed.v !== 1`, więc podbicie wersji unieważniłoby każdy formularz wypełniany
w chwili wdrożenia. Odczyt robi `?? ''`. Pokryte testem w `eventDraft.test.ts`. Tak samo
opcjonalne — i z tego samego powodu — jest `grupaId` (grupa wybrana w kroku 3).

---

## Kreator meczu — co widać na którym kroku

**Wordmark „bojo" w pasku.** Kreator montuje `<HideBottomNav />`, więc bez wordmarku
zalogowany na telefonie nie miał stamtąd żadnego wyjścia „do domu". Oba `<Header />`
w `app/wydarzenia/nowe/page.tsx` (brama logowania i właściwy kreator) dostają
`showMobileWordmark` — ten sam prop co `/moje-gry`, `/grupy`, `/wydarzenia/[id]`.
Wysokość paska bez zmian (`h-12`, sticky stepper na `top-12`).

**Brama dla wylogowanego ma formularz logowania na miejscu — od 2026-12-07.**
Wcześniej karta „Zaloguj się, żeby opublikować mecz” niosła tylko przycisk
„Zaloguj się i kontynuuj”, który przenosił na `/logowanie?next=…&powod=kreator`
(zgłoszone po audycie: „po co klikać”). Dziś `LogowanieWKreatorze` w
`app/wydarzenia/nowe/page.tsx` osadza `AuthForm` z `powod="kreator"` zaraz pod
nagłówkiem, a trzy korzyści i rozmytą makietę przesuwa pod formularz. `next` to
bieżący adres z zapytaniem (`?fieldId=`, `?group=`), liczony po montażu, więc
Google i link z e-maila wracają do kreatora z boiskiem i grupą; logowanie hasłem
zostaje na stronie i brama sama ustępuje formularzowi.

**Krok 1 „Kiedy" — termin, liczba miejsc, trzy przełączniki.** Ekran niesie datę,
godzinę, czas trwania i liczbę miejsc, a pod nimi trzy przełączniki
(`components/events/OpcjaMeczu.tsx`): „Lista rezerwowa", „Mecz płatny",
„Bramkarze osobno" (ostatni tylko dla sportów z `GK_SPORTS`). Szczegóły każdego —
czas na decyzję z rezerwy, kwota i metody płatności, tryb miejsc dla bramkarzy —
**montują się dopiero po włączeniu**, nie są chowane CSS-em: ukryte pole nadal
wysyła wartość i nadal się waliduje. Wyłączenie „Mecz płatny" CZYŚCI kwotę i metody.
Na dole kroku stoi „Biorę udział" (z wyborem bramkarz/z pola, gdy podział jest
włączony) — pod przełącznikiem, który tę kontrolkę włącza, nie nad nim.

**„Lista rezerwowa" w kreatorze startuje WŁĄCZONA — od 2026-12-20, decyzja właściciela**
(audyt Lovable C8; od 2026-12-04 do 2026-12-20 startowała wyłączona, wcześniej od
2026-08-27 włączona). Wyłączona i schowana w „Więcej ustawień” sprawiała, że przy
komplecie zapisy po prostu się zamykały. Włączona sama rozwija „Więcej ustawień” na
ostatnim kroku, a pod licznikiem miejsc stoi „Kolejni chętni trafią na listę
rezerwową.”. Szkic bez tego pola też wchodzi jako włączony. Kolumna ma `DEFAULT true`
(migracja `124`), strona edycji i mapper `lib/events.ts` czytają `?? true`.
Pilnuje tego `src/__tests__/listaRezerwowa.test.ts`.

**Krzyżyk w pasku kroków kreatora** (od 2026-12-04) zamyka tworzenie meczu przez
`useWstecz('/wydarzenia')`; szkic w localStorage zostaje.

**Włączony przełącznik „Bramkarze osobno" nie pokazuje już „Bez podziału na role"**
(ta sama data). `UstawieniaBramkarzy` ma trzy tryby, z których pierwszy (`gk: false`)
jest DOKŁADNIE stanem wyłączonego przełącznika. Wystawienie go w środku włączonego
dawało dwie kontrolki na jedno pytanie, umiejące się ze sobą nie zgadzać: przełącznik
mówił „dziel skład", a wybrany tryb „nie dziel". W kreatorze zostają więc dwa tryby,
które naprawdę dzielą skład — „Rozróżniaj, ale nie rezerwuj miejsc" i „Rezerwuj miejsca
dla bramkarzy" — a nagłówek „Bramkarze" znika, bo powtarzał tytuł przełącznika. Robi to
prop `wPrzelaczniku`; **strona edycji go nie podaje** i widzi wszystkie trzy tryby, bo
tam nie ma przełącznika i wszystkie ustawienia są równorzędne.

Pilnuje tego `e2e/kreator-bramkarze-i-rezerwa.klikalnosc.spec.ts` — sprawdzone w obie
strony: bez którejkolwiek z tych dwóch zmian testy padają.

`STEP_OF_FIELD` w `app/wydarzenia/nowe/page.tsx` mapuje pole → krok dla skoku steppera
przy błędzie: termin, BLIK, zniżka i bramkarze to krok 1, lokalizacja krok 2. To samo
rozbicie ma `validateStep()` w `lib/eventWizard.ts`.

**Błąd blokujący nie ma prawa być niewidoczny.** Zgłoszone wprost: „jak nie włączę
toggle z bramkarzami, to wewnątrz jest ukryty błąd" — „Dalej" na kroku 1 przestawało
reagować bez słowa wyjaśnienia. Mechanizm składał się z dwóch rzeczy:

1. **Reguła żądała decyzji, która stoi na ekranie — usunięta.** `validateGoalkeepers()`
   blokowała krok 1, gdy `goalkeepersEnabled` był `null`. Miało to sens, dopóki
   rozróżnianie bramkarzy było domyślnie WŁĄCZONE po cichu. Dziś to widoczny
   przełącznik, domyślnie wyłączony, a wyłączony przełącznik JEST decyzją — więc
   „Dalej" odmawiało, a obok świeciło „Zdecyduj, czy mecz rozróżnia bramkarzy" przy
   przełączniku ustawionym na NIE (zgłoszone wprost: „to też bez sensu błąd").
   Walidator jest skasowany razem z parametrami `sportMaBramkarza`/`goalkeepersEnabled`
   w `validateStep()`: nic tej decyzji nie potrzebowało — publikacja zapisuje
   `goalkeepersEnabled ?? false`, a strona edycji trzyma zwykły `boolean`. Przywracanie
   szkicu normalizuje `null` → `false` niezależnie od tego.
2. **Komunikat renderował się w niezamontowanej sekcji.** `OpcjaMeczu` montuje treść
   dopiero po włączeniu, więc błąd z `UstawieniaBramkarzy` nie istniał, dopóki ktoś
   nie włączył przełącznika — a „Dalej" i tak go respektowało. Dziś `OpcjaMeczu`
   przyjmuje `blad` i przy ZWINIĘTEJ sekcji pokazuje go w nagłówku, z
   `data-field-error` (czyli stepper do niego przewija). Reguła jest komponentu,
   nie tej jednej strony: dotyczy każdego przyszłego przełącznika.

Pilnuje tego `e2e/kreator-ukryty-blad.klikalnosc.spec.ts` — sprawdzone, że bez
poprawki (1) test pada, zatrzymując się na kroku 1.

**„Mecz płatny" bez podanej kwoty też jest błędem blokującym — od 2026-08-30.**
`platny` (`useState`) jest NIEZALEŻNY od `costPln > 0` — da się włączyć przełącznik
i zostawić pole ceny puste. `validatePayments()` (`lib/eventWizard.ts`) sprawdzała
do tej pory wyłącznie samą kwotę: przy `platny === true` i pustym `costPln` „Dalej"
przechodziło bez ostrzeżenia, a mecz zapisywał się jako darmowy mimo zaznaczonego
przełącznika. Funkcja przyjmuje dziś dodatkowy parametr `platny`; komunikat
`fieldErrors.costPln` renderuje się zarówno nad samym polem ceny, jak i w nagłówku
zwiniętej sekcji (ten sam wzorzec `blad` co przy bramkarzach wyżej). Pilnuje tego
`e2e/kreator-mecz-platny-bez-ceny.klikalnosc.spec.ts`.

**Górna granica kosztu: 500 zł od osoby — od 2026-09-09.** Pole ceny miało wyłącznie
`min={0}`, więc kwota w rodzaju „99999999" jechała prosto do bazy, a `cost_grosz`
jest `integer`: 9 999 999 900 groszy przekracza jego zakres i organizator dostawał
surowy błąd Postgresa zamiast zdania po polsku. `validatePayments()` zwraca dziś
`fieldErrors.costPln` z wyliczoną kwotą OD OSOBY — bo przy trybie „za cały obiekt"
w polu stoi koszt wynajmu, a `costPln` jest już wynikiem dzielenia, więc komunikat
o „wpisanej" liczbie wskazywałby liczbę, której nikt nie wpisał. Przy tym błędzie
funkcja **nie dokłada** uwagi o zniżce liczonej od tej samej pomyłki. 500 zł to
łapacz literówek, nie reguła biznesowa (wynajem 200–400 zł na 10–20 osób to
kilkanaście–kilkadziesiąt złotych od gracza) — jedna stała `MAX_KOSZT_OD_OSOBY_PLN`.
Strona edycji dostała przy okazji **wyświetlanie** `fieldErrors.costPln` i przewijanie
do `[data-field-error]`: bez tego `handleSubmit` po prostu wychodził, więc „Zapisz"
wyglądał jak przycisk, który nic nie robi.

**Limity znaków są widoczne, nie tylko wymuszane — od 2026-09-09.**
`EventTitleDescriptionField` trzyma je w dwóch stałych równych temu, co przy zapisie
wymusza `sanityzujPolaMeczu()` (`lib/events.ts`): tytuł 80, opis 1000. Opis nie miał
dotąd `maxLength` w ogóle — `sanitizeDescription()` obcinał go po cichu, więc dłuższy
akapit ginął bez słowa. Licznik „63/80" pojawia się dopiero po 70% limitu (wcześniej
odpowiada na pytanie, którego nikt nie zadaje) i stoi w tym samym wierszu co
podpowiedź pod polem, żeby jego pojawienie się nie przesuwało układu. Pola „Imię
znajomego"/„Imię i nazwisko" przy dopisywaniu gościa dostały `maxLength={80}` zgodne
z `validateName(…, 80)` — wcześniej przyjmowały dowolnie długi tekst, a odmowa
przychodziła dopiero z serwera, po kliknięciu.

**Sposoby zapłaty pokazują się razem z przełącznikiem „Mecz płatny", nie po wpisaniu
kwoty — od 2026-09-13.** `EventPaymentFields` chował się dotąd pod warunkiem
`costPln > 0`, przez co blok „Jak można zapłacić?" (+ BLIK, + zniżka z kartą sportową)
**wskakiwał w trakcie wpisywania kwoty** i przesuwał układ pod kciukiem — przy otwartej
klawiaturze numerycznej to skok w połowie ruchu. Skoro przełącznik już powiedział
„płatny", pytanie „czym?" nie ma na co czekać: kreator podaje `zawszeWidoczne`, bo cała
sekcja siedzi u niego wewnątrz `OpcjaMeczu`. **Strona edycji zachowuje bramkę na kwocie**
— nie ma tam przełącznika „Mecz płatny", pole kosztu stoi zawsze, a „0" znaczy mecz
darmowy, więc bez bramki darmowy mecz pytałby o numer BLIK-a.

**Nazwa etykiety pola ceny ujednolicona między kreatorem a edycją.** Kreator mówił
„Koszt od osoby (zł)", strona edycji „Koszt uczestnictwa (PLN)" — ta sama liczba,
dwie różne nazwy w dwóch miejscach tego samego przepływu. Edycja przyjęła etykietę
i podpowiedź „Przy komplecie (N os.) to X zł za cały obiekt" po kreatorze.

**Nazwa miejsca z pinezki własnej nie pokazuje już numeru domu — od 2026-08-30.**
`display_name` z Nominatim porządkuje segmenty od najbardziej szczegółowego —
pierwszy bywał numerem domu („19C, Stanisława Zwierzchowskiego, …”), nie nazwą
miejsca. Branie wprost pierwszego segmentu (`address.split(',')[0]`) dawało więc
mecz z „GDZIE: 19C" — zgłoszone wprost z sesji QA. `nazwaZAdresu()` (`lib/utils.ts`)
pomija bare-number segmenty (`isBareNumber`, ten sam test co w `eventLocation()`)
i bierze pierwszy, który realnie coś nazywa; używa go zarówno kreator, jak i strona
edycji.

**Krok 2 „Gdzie" — propozycja ostatniego boiska.** `lib/lastVenue.ts` zapamiętuje ostatnio
wybrany obiekt z katalogu (`localStorage`, klucz `bojo_ostatnie_boisko_v1`, TTL 60 dni,
guardowany `try/catch` jak `eventDraft.ts`). Zapis następuje po udanej publikacji,
**przed** `clearEventDraft()`, i tylko gdy miejsce pochodziło z katalogu — pinezka własna
nie ma `id`. Odczyt pokazuje chip „Ostatnio: «nazwa» — Użyj", widoczny wyłącznie gdy
miejsce nie jest jeszcze wybrane. To **propozycja, nie autowybór**: ciche ustawienie
miejsca meczu jest najgorszą możliwą pomyłką do przeoczenia.

**„Czas na decyzję z rezerwy" (krok 1, pod przełącznikiem rezerwy).** Pole stoi tuż pod
przełącznikiem „Lista rezerwowa" (presety 30 min – 24 h, gęściej w przedziale 30 min – 3 h, plus „Inny czas…"
z polem liczbowym w minutach, 15 min – 72 h; nowy mecz zakłada się z **60 min**
— `DOMYSLNE_MINUTY_REZERWY` w `lib/events.ts`, decyzja właściciela 2026-09-13; było 180.
Koszt jest świadomy: awansu automatycznego z rezerwy nie ma, więc oferta wysłana
wieczorem przy oknie godzinnym wygasa, zanim ktokolwiek spojrzy w telefon — w zamian mecz
nazajutrz w południe nie trzyma miejsca zablokowanego przez pół dnia. Istniejące mecze
zachowują swoją wartość, `DEFAULT 180` w bazie (migracja `118`) zostaje: aplikacja i tak
wysyła tę kolumnę przy każdym zapisie). Wcześniej
siedziało pod rozwijanym „Więcej opcji" — sekcja została w kodzie, ale nie ma dziś czego
pokazać i się nie renderuje. Od 2026-08-23 całość jest za przełącznikiem: mecz bez
rezerwy nie pokazuje ani tego pola, ani zdania o kolejce. Odwrócenie ustalenia O-11 audytu, patrz
[przeplyw-organizatora.md](./przeplyw-organizatora.md). Kolumna `events.reserve_claim_minutes`
(do migracji `118` — `reserve_claim_hours`, wyłącznie pełne godziny) opisana w
[domena.md](./domena.md#zwolnione-miejsce-oferta-nie-auto-awans). Obok steppera liczby miejsc stoi podpowiedź,
że graczy dopisuje się po utworzeniu meczu, na jego stronie, także bez konta.

**Krok 1 nie ma już kafelka „Wydarzenie cykliczne" — gry cykliczne usunięte całkowicie
(decyzja właściciela, runda 9, patrz „Flagi funkcji" wyżej).**

**Krok 3 „Dla kogo" — widoczność, akceptacja, ekipa, tytuł, opis.** Sam ekran nie ma pól
wymaganych (`validateStep3` zwraca `{}`).

**Opis nie ma przełącznika — od 2026-09-13.** Stał za `ToggleRow` „Dodaj opis"
(z podpisem „Poziom, zasady, co zabrać"), postawionym przeciwko pustej textarei, która
czytała się jak pole do wypełnienia. Zgłoszone wprost — i rozstrzyga o tym pole tuż
wyżej: „Tytuł" jest tak samo opcjonalny i stoi gołe, z dopiskiem „(opcjonalnie)".
Dwa opcjonalne pola obok siebie, jedno za przełącznikiem, drugie nie, to nie była zasada.
Dziś opis to zwykła textarea z etykietą „Opis (opcjonalnie)". Stan `descriptionEnabled`
zniknął z kreatora, edycji i ze szkicu (`lib/eventDraft.ts`) — o wysłaniu opisu decyduje
wyłącznie to, czy pole jest niepuste. Szkice zapisane wcześniej wczytują się bez zmian
(nadmiarowy klucz jest ignorowany, `v` zostaje na `1`).

**Podpisy kart widoczności — co wolno w nich skrócić.** „Prywatne" mówi „Nie pojawia się
na liście — wejdzie tylko ktoś z zaproszeniem lub linkiem". Padła prośba o skrót do
„widoczne tylko dla zaproszonych" i został **odrzucony jako nieprawdziwy**: do meczu
prywatnego wchodzi też każdy, kto dostanie link (`/d/<kod>`), a link jest w Bojo głównym
sposobem zapraszania. Podpis, który przemilcza link, obiecuje szczelność, której nie ma —
w jedynym miejscu, gdzie organizator tę decyzję podejmuje. Ekipy nie wymieniamy tu
drugi raz, bo stoi w zdaniu pod kartami (`opisWidocznosciWGrupie()`). „Publiczne":
„Widoczne dla wszystkich — dołączy każdy chętny".

**„Biorę udział" siedzi w tej samej delikatnej ramce** co „Wymagaj akceptacji" i opcje
meczu (2026-09-13). Wiersz z samą kreską pod spodem czytał się jak urwany koniec listy
wyżej, a jest osobną decyzją: czy organizator zajmuje jedno z miejsc w składzie.

**Krok 3 — mecz w ramach grupy.** Wiersz pod kartami widoczności otwiera
`components/events/WybierzGrupeDialog.tsx` (bottom sheet od najmniejszych ekranów,
wyśrodkowana karta od `sm:`) z listą `getMyGroups()`. Wybór trafia do `createEvent`
jako `groupId`. Wiersz jest **osobny od widoczności**, bo przypisanie do grupy jest
wobec niej ortogonalne: mecz grupy bywa publiczny. Wejście `?group=` preselekcjonuje
ten sam stan. Ten sam dialog reużyty jest na stronie meczu (badge grupy w pasku u góry,
tylko dla organizatora) — patrz sekcja „Strona meczu" niżej.

„Załóż grupę"/„Załóż nową grupę" **nie prowadzi na `/grupy/nowe`** — otwiera drugi tryb
tego samego dialogu, okrojony formularz (nazwa + sport) w tym samym oknie. Nawigacja na
osobną trasę wyrzucała organizatora z kreatora w połowie wypełniania; po `createGroup()`
+ `getGroup()` dialog wywołuje ten sam `onWybierz(grupa)` co wybór z listy — zamyka się
i wraca dokładnie na krok 3, z nowo założoną grupą już wybraną.

**Powrót po publikacji.** „← Wróć" na stronie świeżo utworzonego meczu (`?utworzono=1`)
prowadzi na `/moje-gry`, nie `router.back()` — cofanie wracało do wypełnionego kreatora.
Wejścia z listy, mapy czy linku zachowują zwykłe „wstecz".

---

## Podsumowanie przed publikacją

„Sprawdź i opublikuj →" na kroku 3 **nie publikuje** — otwiera okno
**„Sprawdź mecz przed publikacją"** z kartą podsumowania „Tak zobaczą to gracze"
w środku (`app/wydarzenia/nowe/PodsumowanieMeczu.tsx`, logika w `lib/eventSummary.ts`)
i dwoma przyciskami: „Wróć do edycji" i „Opublikuj mecz" — dopiero ten
drugi naprawdę publikuje. Powód: data, miejsce, skład i cena są ustawiane na krokach 1–2
i w chwili publikacji nie są widoczne, a mecz jest widoczny natychmiast po utworzeniu
i od razu idzie linkiem do ekipy — pomyłka w godzinie rozchodzi się szybciej, niż da się
ją poprawić. Nazwa przycisku na kroku 3 zmieniła się 2026-08-29: „Opublikuj mecz →" mylił,
bo klik nie publikował — otwierał to okno. Nagłówek samego okna i lewy przycisk zmieniły
się 2026-09-13: nagłówek powtarzał co do znaku tytuł karty stojącej pod nim, a „Popraw"
nie mówiło, dokąd wraca.

Do 2026-08-23 to samo podsumowanie stało jako karta NA kroku 3, nad przyciskiem. Karta
zniknęła razem z wejściem okna: dwie kopie tej samej treści na jednej ścieżce znaczą,
że jedną z nich się przewija bez czytania. Okno stoi POZA `<form>` — każdy `<button>`
w formularzu bez `type` jest przyciskiem wysyłającym. Błąd walidacji i błąd zapisu
zamykają okno, żeby komunikat nie renderował się pod nim; kręciołek na „Opublikuj mecz"
zostaje widoczny na czas zapisu.

Karta ze stopką przycisków to od 2026-08-29 kolumna flex (`overflow-hidden` na całości,
`overflow-y-auto` tylko na treści podsumowania) — stopka z „Wróć do edycji"/„Opublikuj mecz" stoi
poza scrollowanym blokiem, więc jest widoczna od razu. Wcześniej cała karta (nagłówek,
podsumowanie, przyciski) była jednym scrollującym blokiem: przy dłuższym podsumowaniu
przycisk publikacji chował się pod dołem ekranu, dopóki ktoś nie przewinął w dół —
łatwo przeoczyć na telefonie, gdzie okno i tak zajmuje prawie cały ekran.

Sześć wierszy — Co / Kiedy / Gdzie / Skład / Koszt / Kto widzi — każdy z przyciskiem
„Zmień" wołającym `attemptGoToStep`. Cofanie nigdy nie waliduje, więc skok jest bezpieczny
z każdego wiersza. Siódmy wiersz to **organizator**: „Wyświetlasz się jako X" z edycją
inline przez `updateDisplayName`; gdy konto nie ma **pełnej** nazwy własnej (imię
i nazwisko — `lib/profileName.ts#isPelneImie`, nie tylko dowolnie niepuste pole), pole
startuje rozwinięte.

Trzy ostrzeżenia, które **nie blokują** publikacji (krok 3 celowo nie ma pól wymaganych —
`validateStep3` zwraca `{}`): mecz jest dzisiaj, miejsce zostało bez nazwy (same
współrzędne po nieudanym reverse geocodingu), cena bez wybranej metody płatności.

Pod tabelą stoi jedno zdanie o tym, **co Bojo zrobi samo** — przypomni składowi dzień
przed meczem (migracja `129`) i powiadomi wszystkich przy zmianie terminu, miejsca albo
odwołaniu (`065`, `114`, `070`). Powód: przypominanie to jest ta czynność, którą
organizator wykonuje co tydzień ręcznie na czacie, a mówiły o niej wyłącznie FAQ
i `docs/llm-context.md`, czyli miejsca, których nie czyta się przy zakładaniu meczu.
Druga połowa tego zdania stoi w panelu „Mecz gotowy", w drugiej osobie. Na LANDINGU
świadomie nie — `content/zakazaneFrazy.ts` zakazuje tam wymieniania kanałów w ogóle.

---

## Po publikacji: „Mecz gotowy — wyślij link"

Kreator przekierowuje na `/wydarzenia/{id}?utworzono=1`, a strona meczu pokazuje
organizatorowi odrzucalny panel: „Wyślij link znajomym" (pełna szerokość, systemowy
share sheet — nie ogranicza się do członków żadnej grupy), pod nim „Kopiuj link" i „Zaproś
z grupy" (to już konkretnie funkcja Grupy — `InviteFromGroupDialog`), na dole jedno zdanie
o konsekwencji wybranej widoczności.

Parametr czytany jest z `window.location.search` w `useEffect`, **nie** przez
`useSearchParams()` — ten hak wymusza na trasie prerenderowanej bail-out do CSR i wywala
produkcyjny build (pułapka opisana w `AGENTS.md`). Zaraz po odczycie parametr znika
z adresu przez `history.replaceState`, więc odświeżenie nie pokazuje panelu drugi raz.

**Zdanie o przypomnieniu jest dziś policzone, nie stałe (F-3, docs/faza1-organizator-plan.md).**
Do 2026-09-23 panel mówił zawsze „Przypomnienie wyśle się samo, Ty wyślij tylko link" —
nieprawda dla meczu założonego po 18:00 dzień przed terminem albo w dniu meczu, bo
`wyslij_przypomnienia()` łapie wyłącznie `event_date = jutro`. Zdanie liczy dziś
`harmonogramMeczu()` (`lib/harmonogramMeczu.ts`, patrz sekcja „Co Bojo zrobi za Ciebie"
niżej) i pokazuje jeden z dwóch wariantów: godzinę realnego przypomnienia albo „Mecz jest
za wcześnie na automatyczne przypomnienie: wyślij link teraz." Ta sama funkcja liczy
identyczne zdanie w podsumowaniu przed publikacją (`PodsumowanieMeczu.tsx`, kreator).

**Jeden link i jeden tekst dla całej aplikacji** — `lib/eventShare.ts`. `eventUrl()` zwraca
adres kanoniczny `/wydarzenia/{id}`, a nie krótki `/d/{kod}`: `robots.ts` trzyma `/d/` poza
indeksowaniem, więc crawlery Facebooka i WhatsAppa nie pobiorą Open Graph i taki link leci
na czat bez podglądu. `eventShareText()` składa cztery linie (sport i tytuł / dzień, data,
zakres godzin / miejsce z adresem / liczba miejsc i cena), a `shareEvent()` przekazuje je
do arkusza systemowego razem z adresem — osobno od tekstu, żeby podgląd linku działał.

**Czwarta linia zna stan zapisów, od 2026-09-12 (audyt, ustalenie `S-5`).** Wcześniej
mówiła zawsze „14 miejsc" — tyle samo dla meczu świeżo utworzonego, co dla takiego, w
którym brakuje dwóch osób, choć „ile brakuje" jest dokładnie tym, po co organizator
wkleja link na grupę. Opcjonalny drugi argument `eventShareText(e, stan)` (typ
`StanUdostepnienia`: `wolneMiejsca`, `reserveEnabled`, `zapisyZamkniete`) zamienia linię
na „Zostały 2 miejsca" / „Komplet — wejdź na rezerwę" / „Komplet" / „Zapisy zamknięte" —
w tej kolejności pierwszeństwa, zapisy zamknięte wygrywają nad kompletem tak samo jak w
`lib/stanZapisow.ts`. Piąta linia, „Zapisujesz się bez zakładania konta.", pada tylko
wtedy, gdy da się to uczciwie powiedzieć — ta sama bramka co „Dołącz bez konta" na pasku
dolnym strony meczu (`P-7`): to jest dosłownie argument, którym organizator przebija opór
graczy przed zakładaniem konta. Bez `stan` (wywołania z listy, gdzie składu nie ma pod
ręką) zachowanie jest identyczne jak dotąd — bezpiecznik wsteczny. Wołający: panel
„Mecz gotowy", `ZaprosZnajomychPanel` (dostaje `stan` jako opcjonalny prop).

**Płatność i akceptacja w zaproszeniu (D3, 2026-12-20).** Przy płatnym meczu czwarta
linia dostaje w nawiasie sposoby płatności z `acceptedPaymentMethods` („(BLIK lub
gotówka)”), a mecz z akceptacją dokłada na końcu „Organizator zatwierdza każdy zapis.”
Gracz pytał o to zaraz po „ile” i „kiedy”, a dowiadywał się dopiero na stronie meczu.

**Karta „Zaproś” (B5, 2026-12-20):** „Wyślij link” (bursztynowy), „Kopiuj link” (po
kliknięciu „Skopiowano”, wcześniej „OK”) i „Kod QR” (`OknoKoduQr`, ten sam co przy
turniejach). Od 2026-12-20 napis „Zaproś” stoi w osobnej linii, a trzy przyciski pod nim
w jednym rzędzie równej szerokości (środkowa kolumna trochę szersza na „Skopiowano”);
wcześniej dzieliły wiersz z napisem i „Kod QR” spadał sam do drugiej linii.
**Od 2026-12-21 „Kod QR” zniknął z karty meczu, a napis i dwa przyciski stoją w jednej
linii** (decyzja właściciela): kodu meczu nikt nie pokazywał na boisku, a trzeci przycisk
wypychał napis do osobnego wiersza. Kod QR turnieju zostaje (`OknoKoduQr`). Ikona w pasku i przycisk w karcie „Brakuje do kompletu” też mówią
„Wyślij link”, więc jedna czynność ma na stronie meczu jedną nazwę. „Wyślij skład”
zostaje osobno przy liście, bo wysyła inny tekst.

**Karta „Brakuje N” (przegląd Lovable 21.12, P3, 2026-12-21).** Organizator widzi ją
w zakładce Skład zawsze, gdy są wolne miejsca, mecz się nie zaczął, nie jest odwołany
i zapisy są otwarte (wcześniej dopiero 72 h przed meczem, czyli w praktyce za późno, żeby
zebrać skład). Duże „Brakuje N”, „X z Y” i pasek zapełnienia, a pod nimi gotowa wiadomość
(`tekstBrakujacych()` w `lib/eventShare.ts`, `data-tekst-brakujacych`): kiedy i gdzie
w jednej linii (krótkie miejsce z `miejsceKrotko()` w `lib/utils.ts`: nazwa i miasto
zamiast pełnego adresu z geokodera), ilu brakuje z ceną i sposobem płatności, „Wpisujcie
się z linku, bez zakładania konta.”. Jedna bursztynowa akcja „Wyślij na grupę”
(udostępnianie z tym tekstem, `skad: 'brakuje'`), obok „Kopiuj tekst” i „Zaproś
z ekipy”/„Zaproś imiennie”, pod spodem „Pokaż kod QR na boisku”. Przy meczu prywatnym
na dole „Znajomi nie wystarczą?” z „Zmień na publiczny” (to samo potwierdzenie co
wcześniej). Gdy karta jest widoczna, panel `ZaprosZnajomychPanel` w zakładce Skład się
chowa, bo robiłby to samo drugi raz.

**Przegląd Lovable 21.12, runda 2 (2026-12-21).** Reszta propozycji z tego przeglądu,
po karcie „Brakuje N” wyżej:

- **Okno po zapisie (P2).** Gość bez konta: podsumowanie (tytuł, termin, krótkie miejsce
  z `miejsceKrotko()`, wiersz `data-kwota-po-zapisie` „Płacisz organizatorowi 20 zł ·
  gotówka”, przy rezerwie i prośbie „Koszt, gdy wejdziesz do składu”), „Do kalendarza”,
  „Zaproś kolegę”, zdanie o mailu, jedna bursztynowa akcja „Gotowe, pokaż mecz”, pod nią
  zachęta „Grasz częściej? Załóż konto ›” (`data-zacheta-konta`). Korzyści, Google
  i hasło pokazują się dopiero po jej dotknięciu (`kontoPoZapisieOtwarte`). Jedna
  nazwa: „konto” („Załóż konto przez Google”, „Załóż konto”), wszędzie „30 sekund”.
  Link „Lub potwierdź tutaj” usunięty (nie mówił, co potwierdza); „Zapisz sobie link
  do swojego zapisu” został jako cichy link. Wariant dla e-maila z kontem bez zmian.
  Osoba z kontem po zapisie do składu dostaje okno `data-okno-po-zapisie` (te same
  dane, bez konta) zamiast dymka „Dołączyłeś do meczu!”; rezerwa i prośba dalej dymkiem.
- **Krok „Gdzie gracie?” od listy (P4).** `components/events/WyborMiejscaLista.tsx`:
  pole szukania (katalog, obiekty z wybranym sportem wyżej), „Ostatnio” (do trzech
  boisk, `wczytajOstatnieBoiska()` w `lib/lastVenue.ts`, klucz `bojo_ostatnie_boiska_v2`,
  stary jednoelementowy v1 czytany dalej), „Boiska w pobliżu” (`lib/boiskaWPoblizu.ts`,
  kadr 6 km). Środek listy: pozycja, gdy zgoda na lokalizację już jest; inaczej okolica
  ostatniego boiska („W pobliżu ostatniego boiska”); inaczej przycisk „Pokaż boiska koło
  mnie”, który dopiero pyta o zgodę. Mapa (`UnifiedLocationPicker`) po „Nie ma na
  liście? Wskaż na mapie”, z powrotem „← Wróć do listy boisk”. Wyczyszczenie wybranego
  boiska wraca do listy.
- **Jeden ekran szukania (1.2, 1.3).** `/wydarzenia` przekierowuje (307) na
  `/mapa?gry=1`, przenosząc `sport` i `alert=1` (`adresSzukajZListy()`
  w `lib/filtryListy.ts`); z mapy strony zniknął. `EventsListView` zostaje, bo rysuje
  tło ekranu logowania. `/gracze`, „Wstecz” z kreatora i profilu gracza, reset hasła
  i usunięcie meczu prowadzą wprost na `/mapa?gry=1`. Na „Szukaj” przy 1–3 meczach kafel
  „Bojo dopiero startuje” ma bursztynowe „Powiadom o nowych meczach”, a „Zorganizuj mecz”
  jest zwykłym przyciskiem; pływająca pigułka alertu chowa się, gdy kafel jest na
  ekranie. Menu gościa: „Szukaj / Turnieje / Boiska” (wcześniej „Mecze”, a u
  zalogowanego „Mecze” to `/moje-gry`).
- **Wejście do kreatora bez konta (P5).** `AuthForm` z propem `start` otwiera ekran
  wyboru (`data-ekran-startowy`): „Załóż mecz i wyślij link ekipie”, trzy korzyści,
  Google, „Załóż konto e-mailem”, „Mam już konto. Zaloguj się”.
- **Nagłówek i skład (P6).** Pigułka ceny bez sposobu płatności: dopisek „· gotówka”
  był tu jeden dzień i wycofany (właściciel: rozjeżdżał wiersz pigułek, a sposób jest
  w Rozliczeniach). W Rozliczeniach gracz ze składu i gość mają jedną kartę „Twoja
  płatność” (kwota, sposób, numer BLIK, karty sportowe przez prop `kartySportowe`);
  osobna karta „Jak zapłacić” zostaje tylko organizatorowi i osobom bez własnej
  karty płatności (`maKarteSwojejPlatnosci`). W składzie bez godziny zapisu (na rezerwie zostaje, bo
  ustawia kolejkę); zaproszenie, „Wyślij skład” i „Brakuje N” podają nazwę miejsca
  z miastem (`miejsceKrotko()`), pełny adres tylko bez rozpoznanego miasta.
- **„Mecz gotowy”.** Pole z zaproszeniem rośnie do wysokości tekstu (wcześniej 5 linii
  i ucięta linia z ceną). Pasek o cookies nie pokazuje się zalogowanym i po
  zalogowaniu zapisuje zgodę na urządzeniu (`CookieBanner.tsx`).
- **„Moje mecze”.** Tytuł karty w dwóch liniach (`line-clamp-2`), przy własnym
  nadchodzącym meczu z wolnymi miejscami wiersz `data-wyslij-brakujacym` „Brakuje N ·
  Wyślij link” (ten sam tekst co karta „Brakuje N”).
- **Komputer.** Przycisk „Zorganizuj mecz” i link „Znajdź mecz” na stronie głównej się
  nie łamią (`whitespace-nowrap`).
- **Tablet (dopisane 21.12 wieczorem).** Strona główna ma dwie kolumny dopiero od `lg`
  (1024 px), nie od `md`: przy 768 px tablica meczu (480 px) zostawiała nagłówkowi
  ~130 px i wchodziła na tekst. To samo „Koniec liczenia w wątku.” i stopka. Pilnuje
  `e2e/landing-szerokosci.klikalnosc.spec.ts`: 13 szerokości od 360 do 1440 px,
  nagłówek ma min. 280 px, tablica (`data-tablica-hero`) nie nachodzi na tekst, brak
  przewijania w bok. Linie boiska w hero (`LinieBoiska szeroko`) od `md` rysuje CSS:
  boisko wypełnia sekcję ze wszystkimi czterema liniami.

**Kolor przycisku zapisu (E2, 2026-12-20).** „Zapisz mnie” i „Zapisz się” (gość) w oknie
potwierdzenia są bursztynowe jak każde główne działanie; przy meczu z akceptacją,
gdy jest miejsce, niebieskie (wariant `akceptacja` w `Button.tsx`), w kolorze paska
„Organizator musi zaakceptować”. Wariant zamiast `className`, bo `Button` skleja
klasy bez rozstrzygania konfliktów i `bg-…` z zewnątrz nie wygrywa z wariantem.

Trasa `/d/[code]` zostaje żywa dla linków już rozesłanych; zniknęła tylko jako drugi,
konkurencyjny przycisk „Udostępnij" na tej samej stronie.

---

## Co Bojo zrobi za Ciebie

**Problem (F-3, docs/faza1-organizator-plan.md).** Bojo ma trzy zegary — przypomnienie
dzień przed meczem, zegar kolejki rezerwowej, domknięcie „po meczu" — a organizator nie
widział żadnego z nich. Zdanie w panelu „Mecz gotowy" obiecywało coś, co bywało
nieprawdą (patrz wyżej); poza tym organizator nie wiedział, że goście dopisani ręcznie
bez adresu e-mail nie dostaną ŻADNEJ wiadomości, ile czasu ma rezerwowy na decyzję, ani
że Bojo przypomni mu samo o rozliczeniu.

**Rozwiązanie.** Karta `components/events/HarmonogramMeczu.tsx`, na zakładce Skład, pod
kartą „Kiedy i gdzie", widoczna dla `isOwner || canManageEvent`, tylko przed startem
meczu i tylko gdy mecz nie jest odwołany. Czysta funkcja `harmonogramMeczu()`
(`lib/harmonogramMeczu.ts`) zwraca listę 2–4 pozycji, zero zapytań do bazy:

| Pozycja | Kiedy się pokazuje |
|---|---|
| Przypomnienie dzień przed meczem, z godziną | zawsze, chyba że już za późno |
| „Za późno na automatyczne przypomnienie" + „Wyślij link teraz" | mecz na dziś/jutro po 16:00 UTC |
| Ile czasu ma rezerwowy na decyzję | `event.reserveEnabled` |
| N osób bez żadnej wiadomości (gość bez konta i bez e-maila) + „Pokaż kogo" | `N > 0` |
| „Dzień po meczu przypomnimy o wyniku i rozliczeniu" | `costGrosze > 0 \|\| trackResults` |

**Godzina jest LUSTREM crona, nie liczbą wpisaną na sztywno.** `PRZYPOMNIENIA_UTC`
(`{ godzina: 16, minuta: 0 }`) musi się zgadzać z `cron.schedule('bojo-przypomnienia', '0
16 * * *')` z migracji `129` — `harmonogramMeczu.test.ts` czyta OSTATNIĄ definicję zadania
i ostatnie ciało `wyslij_przypomnienia()` ze wszystkich plików migracji i porównuje
z tą stałą; zmiana godziny w SQL bez zmiany w TS wywraca Vitest. Wzorzec:
`typyPowiadomien.test.ts`. Moment przypomnienia liczy się jako `Date.UTC(rok, miesiąc,
dzień - 1, 16, 0)` — ten sam instant co cron; wyświetlana godzina polska (`godzinaPolska()`,
`Intl.DateTimeFormat` z `timeZone: 'Europe/Warsaw'`) sama przesuwa się między 17:00 zimą
a 18:00 latem.

**Wiersz „Za późno" prowadzi do `handleShare` (istniejący przycisk „Wyślij link
znajomym"), wiersz „bez wiadomości" przewija do składu** (`setRosterOpen(true)` +
`scrollIntoView('#sklad')`, ten sam wzorzec co `handleZaprosGosciaPoMeczu`).

**Rozważane i odrzucone:** poranne przypomnienie „dziś grasz" dla meczów, które ominęły
wieczorny przebieg crona — wymagałoby nowego typu powiadomienia (trzy listy do
zsynchronizowania), nowego zadania `pg_cron` i nowego szablonu maila. F-3 usuwa
nieprawdę; brakującą funkcję organizator obsłuży jednym kliknięciem „Wyślij link teraz".

## „Wyślij skład na czat"

**Problem (F-4, docs/faza1-organizator-plan.md).** Najczęstszy post organizatora na
WhatsAppie to nie zaproszenie, tylko LISTA: „1. Marek 2. Kuba … 12. ___ 13. ___ —
brakuje dwóch". Bojo prowadzi tę listę lepiej (twardy limit, rezerwa, kolejność), ale
nie umiało jej wysłać.

**Rozwiązanie.** `tekstSkladu()` w `lib/eventShare.ts` — ponumerowany skład, wolne
miejsca jako zakres („11–14: wolne"), 🧤 przy bramkarzach, linia „Rezerwa: …" (kolejność
z `kolejkaRezerwy()` — przy `goalkeepersEnabled` dwie kolejki, pole przed bramkarzami —
pomija odpuszczone oferty i obserwujących), a na końcu **te same dwie linie co
`eventShareText()`**: opis miejsc i cena (`liniaMiejscICeny()`), „Zapisujesz się bez
zakładania konta." (`zdanieBezKonta()`) — obie funkcje wydzielone z `eventShareText()`,
żeby dwa teksty pokazujące ten sam stan meczu nie mogły podać dwóch różnych liczb.
Przycisk „Wyślij skład" (ikona `ListOrdered`) w nagłówku rozwiniętego składu na zakładce
Skład, dla `isOwner || canManageSquad`, do startu meczu. `navigator.share` idzie z `url`
(adres w tekście dopiero na ścieżce schowka, przez `textDoKopiowania`-podobny wzorzec) —
podgląd linku ma działać tak samo jak przy „Wyślij link znajomym". Zdarzenie analityczne
`squad_shared` mierzy, czy organizatorzy tego w ogóle używają.

---

## Edycja meczu — okno „Zapisać zmiany?"

`/wydarzenia/[id]/edytuj` nie zapisuje od razu. Po walidacji (i po pytaniu o zakres, gdy
mecz należy do serii) pokazuje okno z listą **„było → jest"** i z konsekwencjami:

- ile osób **z kontem** dostanie powiadomienie i o czym,
- ilu **gości z adresem** dostanie e-mail,
- ilu gości **bez adresu** trzeba powiadomić samemu,
- ostrzeżenie, gdy nowy limit miejsc jest niższy niż obsadzony skład (nikt nie zostaje
  usunięty — licznik po prostu pokazuje np. 12/10).

Przy zmianie, która **nikogo nie powiadamia**, okno mówi to wprost. To jest połowa
wartości tego okna: bez tego zdania organizator zakłada, że skoro coś zmienił, ekipa
o tym wie.

Druga droga — **„Zapisz i wyślij wiadomość"** — pojawia się wyłącznie przy zmianie
powiadamiającej i po udanym zapisie otwiera arkusz udostępniania z gotowym tekstem
(`tekstZmiany()` w `lib/eventShare.ts`, ten sam czterolinijkowy kształt co zaproszenie
i odwołanie).

**Brak zmian = brak zapisu.** Pusty zapis szedł dotąd UPDATE-em do bazy i dopisywał
„Edytowano mecz" do dziennika aktywności meczu, w którym nikt niczego nie zmienił.

Logika siedzi w `lib/zmianyMeczu.ts` (`policzZmiany()`, `komuDojdzie()`,
`konsekwencjeZapisu()`), nie w komponencie — strona edycji jest regresyjnie wrażliwa
i dostaje jedno wywołanie zamiast dziesięciu nowych warunków.

⚠️ **Flaga `powiadamia` jest LUSTREM wyzwalaczy, nie osobnym sądem.** Powiadomienia
wysyła baza: `065` przy zmianie daty lub godziny, `114` przy zmianie miejsca albo kosztu.
Nic innego nie wysyła nic. Test `zmianyMeczu.test.ts` sprawdza dokładny zbiór kluczy
`{termin, miejsce, koszt}` i padnie, gdy dojdzie trzeci wyzwalacz — bo okno mówiące
„12 osób dostanie powiadomienie" tam, gdzie nikt go nie dostaje, jest gorsze niż brak
okna: raz nauczony organizator przestaje pisać na czacie.

Pole daty (wspólne z kreatorem — `EventDateTimeField`) pokazuje pod spodem **dzień
tygodnia i odległość w czasie** („sobota, 30 sierpnia · za 3 dni", `opisDaty()`
w `lib/eventDates.ts`). Natywne `<input type="date">` nie mówi, jaki to dzień, a
organizator rezerwuje boisko „na czwartek", nie „na 13.08".

**Pole daty zawsze po polsku — od 2026-12-05.** Natywne `<input type="date">` pisze datę
w formacie języka telefonu, więc przy angielskim systemie organizator widział „12/06/2026”.
`components/ui/PoleDaty.tsx` zostawia natywne pole (systemowy kalendarz), ale
przezroczyste, nad ramką, która pisze „niedz., 6 grudnia 2026” (`formatujDatePolsko()`
w `lib/eventDates.ts`). Używane w kreatorze i edycji meczu, „Zmień termin”, „Powtórz mecz”,
kreatorze turnieju i panelu turnieju. W kreatorze lista sportów wygasa przy prawej krawędzi,
żeby było widać, że przewija się dalej.

**`min={...}` tych pól liczy „dziś" i „jutro" LOKALNIE, nie w UTC (F-8).**
`new Date().toISOString().slice(0, 10)` liczy datę w UTC — między północą a 1–2 w nocy
czasu polskiego cofa się o dzień, więc pole potrafiło odmówić wybrania dzisiejszej daty
tuż po północy. `lib/eventDates.ts` ma dziś `dzisLokalnie()` / `jutroLokalnie()`, budowane
z lokalnych metod `Date` (`getFullYear`/`getMonth`/`getDate`), nigdy przez `toISOString()`.
Używają ich: `min` w `EventDateTimeField.tsx`, domyślna data kreatora (`tomorrowStr()`
w `app/wydarzenia/nowe/page.tsx`), `min` w oknach „Zmień termin" i „Powtórz mecz"
(`EventDetailClient.tsx`) oraz `dzis` w `lib/groups.ts`. Nowy kod liczący dzisiejszą albo
jutrzejszą datę do porównania z inputem `type="date"` ma sięgać po te dwie funkcje, nie
po własny `toISOString()`.

---

## Gry cykliczne — usunięte całkowicie (runda 9)

Do 2026-09-27 istniał tu moduł serii wydarzeń cyklicznych (migracja `073`: szablon
`recurring_events`, auto-tworzenie terminów przez `pg_cron`, edycja z pytaniem o zakres
`ten`/`ten-i-przyszłe`/`cała seria`). Decyzją właściciela runda 9 usunęła go **całkowicie**,
nie tylko schowała flagą: `lib/series.ts`, `lib/recurring.ts` (część CRUD-owa),
`components/events/ZakresEdycjiSerii.tsx`, `RecurringSettingsDialog.tsx`, kreator
`/cykliczne/nowe`, panel `/cykliczne/[id]/edytuj`, edge function `send-invites`, tabele
`recurring_events`/`recurring_event_invites` i kolumna `events.recurring_event_id` (migracje
`166`/`167`). Trasy `/cykliczne` i `/cykliczne/[id]` zostają jako gołe przekierowania na
`/moje-gry` na jeden release. Data-matematyka współdzielona z „Powtórz mecz"
(`nastepnyTermin()`, `domyslnyTerminPowtorki()`, `dniDo()`) zostaje w `lib/recurring.ts`.
Historyczny typ powiadomienia `nowy_termin_serii` (migracja `073`) zostaje w
`lib/ikonyPowiadomien.ts`/`lib/ustawieniaPowiadomien.ts` na zawsze — `typyPowiadomien.test.ts`
skanuje WSZYSTKIE migracje, także tę, i wymaga tam wiersza, mimo że baza nigdy już tego
typu nie wstawi.

---

## Układ `/moje-gry`

**Bez zakładek od 2026-12-05** (decyzja właściciela: „będzie czyściej”). Jedna lista,
każda sekcja tylko wtedy, gdy ma treść, w tej kolejności: karta trwającego turnieju
(`KartaTurniejuNaZywo`), wszystkie zaproszenia na mecz (`InvitesSection`, `limit={0}` = bez
limitu) i do drużyny turniejowej, „Do rozliczenia” (zaległe wpłaty organizatora: to zadanie,
nie historia), najbliższy mecz i „Dalej w kalendarzu”, **„Obserwujesz”** (mecze obserwowane,
osobno, bo obok zapisów czytałyby się jak „gram”), mecze ekipy bez mnie, moje turnieje
(same karty, bez odnośnika „🏆 Turnieje”: w dolnym pasku jest zakładka Turnieje).
**Historia meczów jest w profilu**: wiersz „Historia meczów” w „Twoje miejsca” na `/profil`
prowadzi do `/profil/historia` (rozegrane i odwołane, od najnowszego, `splitMyEvents()`).
Stare adresy działają: `/moje-gry?tab=historia` przekierowuje do `/profil/historia`,
pozostałe `?tab=` na samo `/moje-gry`. Wcześniej cztery zakładki
(Najbliższe / Historia / Zaproszenia / Obserwuję) z przesuwaniem palcem.

### Zamknięcie zapisów — trzecia możliwość obok zmniejszania miejsc i odwołania

**Organizator z 10 osobami na 14 miejsc mówi „gramy w tym składzie" jednym
kliknięciem** (`Zamknij zapisy` w panelu „Zarządzaj wydarzeniem", migracja `141`).
Od tej chwili nikt nowy nie wejdzie — ani do składu, ani na rezerwę — a mecz odbywa
się normalnie.

Dotąd były dwie drogi i obie kłamały. **Zmniejszenie liczby miejsc** zapisuje
w meczu nieprawdę o boisku, nie da się go cofnąć bez pamiętania poprzedniej
wartości, a przy osobnej puli dla bramkarzy rozjeżdża pułapy ról.
**Odwołanie meczu** wysyła całemu składowi „mecz odwołany" (`139`, `140`) —
komunikat dokładnie odwrotny do prawdy.

**Co blokuje, a czego nie** — każde „nie" jest decyzją, nie przeoczeniem:

| | |
|---|---|
| Zapis konta i gościa, do składu **i na rezerwę** | blokuje |
| Organizator dopisujący gościa ręcznie | **nie** blokuje — to nie zapis, tylko działanie osoby, która zapisy zamknęła |
| Oferta zwolnionego miejsca dla osoby z kolejki | **nie** blokuje — ona już jest w meczu, to dokończenie starego zapisu, nie nowy |
| Wypisanie się | **nie** blokuje — zamknięte zapisy nie trzymają nikogo siłą |
| Gość wracający po swój `claim_token` | **nie** blokuje — zapisał się przed zamknięciem, to jego wpis |

Rezerwa jest blokowana celowo: człowiek stojący w kolejce do meczu
rozstrzygniętego czeka na coś, co nie nadejdzie.

**Granica siedzi w bazie, nie w interfejsie.** Warunek jest wewnątrz
`dolacz_do_meczu()` i `dolacz_do_meczu_jako_goscie()` — obie są `SECURITY DEFINER`
i stanowią jedyne wejście do `event_participants` dla zapisującego się. Klucz
`anon` jest jawny, więc schowany przycisk niczego nie broni. Dokładając trzecią
drogę zapisu, warunek dopisz TAM.

**Stan rozłączny z odwołaniem meczu.** `status = 'cancelled'` znaczy „nie gramy"
i wysyła powiadomienia; `zapisy_zamkniete` znaczy „gramy w tym składzie" i nie
wysyła nic — dla osoby, która JEST w składzie, nic się nie zmienia, więc mail
byłby przerwaniem dnia bez treści. Wspólna kolumna ze stanem („otwarty /
zamknięty / odwołany") wyglądałaby schludniej i kazałaby przepisać każdy warunek
na odwołanie w bazie i w kodzie.

**Pasek na stronie meczu jest SZARY** — nie czerwony (czerwień w tej aplikacji
znaczy „coś poszło źle", a tu nic się nie zepsuło) i nie niebieski (zajęty przez
„wymaga akceptacji" i „komplet", patrz `lib/komplet.ts`). Zamknięte zapisy to ani
jedno, ani drugie: mecz nie musi być pełny, żeby organizator powiedział „gramy
w tym składzie". Przycisk „Dołącz" wtedy znika — przycisk prowadzący do odmowy
z bazy czyta się jak zepsuta aplikacja, nie jak decyzja organizatora.

**Stan widać też na listach i na mapie** (dopisane 2026-09-11). Plakietka
„Zapisy zamknięte" wchodzi na wszystkie trzy karty meczu (`EventListCard`,
`EventBrowseCard`, `GameFeedCard`), a na `GameFeedCard` przycisk „Dołącz"
zmienia się w nieaktywne „Zapisy zamknięte" — przycisk prowadzący do odmowy
czyta się jak zepsuta aplikacja. Pinezka na mapie niesie to samym kolorem
pigułki składu, bez napisu: ma na niego jakieś 90 pikseli.

Wygląd tego stanu siedzi w JEDNYM miejscu — `lib/stanZapisow.ts` — i to nie
jest ozdobnik architektoniczny. Ten sam błąd popełniono już raz przy komplecie:
cztery karty malowały go same, wyszły dwa odcienie czerwieni, szarość
i trzy różne paski, i dopiero wtedy powstało `lib/komplet.ts`. Piąty stan
wchodzi więc od razu przez jeden punkt.

**Zamknięcie wygrywa z kompletem**, gdy oba są prawdziwe. Czytający kartę
zadaje jedno pytanie — „czy mogę wejść" — a przy zamkniętych zapisach
odpowiedź brzmi „nie" niezależnie od liczby wolnych miejsc. Dwie plakietki
obok siebie mówiłyby to samo dwa razy, w dwóch kolorach. Regułę pilnuje
`stanZapisow.test.ts`; AGENTS.md ostrzega osobno, żeby nie dokładać trzeciego
znaczenia do błękitu — i właśnie dlatego ta plakietka jest szara.

**Swipe w bok przełącza zakładki** — tu i na `/grupy/[id]` oraz `/wydarzenia/[id]`
(patrz te sekcje niżej), ten sam hak `useSwipeZakladek()` (`lib/useSwipeZakladek.ts`).
Tylko dotyk, mysz na desktopie bez zmian (kolidowałaby z zaznaczaniem tekstu i z
przeciąganiem graczy między drużynami). Bez zawijania — swipe w prawo na pierwszej
zakładce i w lewo na ostatniej nic nie robi, kraniec jest krańcem. Próg 60 px, limit
czasu 800 ms (wolne przeciąganie to przewijanie strony, nie gest) i wymóg wyraźnej
przewagi poziomej nad pionową — te same reguły wszędzie, bo logika (`nastepnaZakladka()`)
jest jedna, czysta funkcja. Gest wyłącza się sam nad elementem przewijanym w poziomie
(pasek zakładek, żeby nie odbierać mu własnego przewijania) i jawnie, przez atrybut
`data-bez-swipe`, tam gdzie już jest inny gest dotykowy: podział na drużyny (własny
swipe „przypisz do drużyny" plus `@dnd-kit`) i pole tekstowe rozmowy.

**`/moje-gry` JEST pulpitem zalogowanego — drugiego nie ma** (2026-08-23). Wcześniej
`/` renderowało dla zalogowanego osobny pulpit (`AppHome.tsx`) z tymi samymi sekcjami
(`InvitesSection`, `NextMatchCard`, `MyMatchesSection`), co ta zakładka. Dwa ekrany na
to samo pytanie rozjeżdżały się same z siebie, a ten na `/` był w dodatku poza dolną
nawigacją — pasek prowadzi na `/moje-gry`, `/mapa`, `/rozmowy`, `/grupy` i do kreatora,
więc na `/` wchodziło się wyłącznie przez logo. Wygrał ten z paska: `AppHome.tsx`
i `useDashboardData.ts` **nie istnieją**, a `HomeSwitch` przekierowuje zalogowanego na
`/moje-gry`. Landing na `/` zostaje bez zmian dla wylogowanych i dla robotów (nie mają
ciasteczka sesji), więc SEO strony głównej się nie rusza.

### Zakładka „Nadchodzące" to JEDNA lista moich meczów, od najbliższego

Do 2026-08-23 stało tu **siedem sekcji**, z czego **trzy kroiły tę samą listę**
`upcoming`: „Czekają na Twoją decyzję", „Brakuje graczy" i właściwa lista meczów. Mecz
organizowany, bez kompletu i z prośbą o dołączenie pokazywał się przez to na jednym
ekranie **trzy razy**, a zanim dojechało się do własnych meczów, trzeba było minąć trzy
nagłówki.

Reguła, która to porządkuje:

- **fakt o meczu** (prośby o dołączenie, brakujący skład, nieprzeczytane) → **plakietka
  na karcie**, mecz występuje raz;
- **osobną sekcję** dostaje wyłącznie to, czego na tej liście NIE MA — zaproszenie
  (jeszcze nie mój mecz) i mecz ekipy, do którego nie dołączyłem.

**Kolejność i podział wg RELACJI do meczu** (2026-08-24, zgłoszone wprost:
„najbardziej intuicyjny podział"): `InvitesSection` (limit 3, link do zakładki
„Zaproszenia") → **Grasz** → **Organizujesz** → **Rezerwa
i oczekujące** → `GroupGamesSection` („Możesz dołączyć").

Trzy środkowe sekcje to ten sam `MyMatchesSection` z podmienianym `title`, karmiony
rozłącznymi kubełkami liczonymi z `playing` (czyli `upcoming` bez obserwowanych — te
mają własną zakładkę):

| Sekcja | Warunek | Po co osobno |
|---|---|---|
| **Grasz** | `status === 'playing'` | to, o co pyta się najczęściej; obejmuje też mecze, które organizuję I gram |
| **Organizujesz** | `isOrganizer && status !== 'playing'` | mój mecz, w którym sam nie gram — inna rola, inne pytania |
| **Rezerwa i oczekujące** | reszta (`!isOrganizer`, status ≠ `playing`) | rezerwa i czekanie na akceptację na CUDZYM meczu; „Grasz" byłoby nieprawdą. Renderuje się tylko, gdy jest co pokazać — u większości nie pojawi się nigdy |

Kubełki są rozłączne i razem pokrywają całe `playing`, więc żaden mecz nie może wypaść
z listy przy zmianie statusu.

Organizator nigdy nie trafia do zakładki „Obserwuję" na własnym meczu: `splitMyEvents()`
(`lib/myEvents.ts`) wlicza wiersz z `isOrganizer` do `playing` nawet przy
`status === 'observing'` (organizator wypisał się ze składu), więc mecz zostaje w
„Najbliższe", w sekcji „Organizujesz".

Na stronie meczu organizator (i delegat z pełną edycją) ma w górnym pasku stałą ikonę
udostępnienia (`handleShare`), widoczną na każdej zakładce do startu meczu. Panel „Mecz
gotowy" nadal pokazuje się tylko tuż po publikacji (`?utworzono=1`).

**„Grasz" jest jedyną z trzech sekcją, która NIE znika przy pustej liście** (2026-08-28,
zgłoszone wprost: „niech będzie na stałe «grasz»"). `MyMatchesSection` dostał opcjonalny
prop `emptyState` — gdy podany, nagłówek zostaje widoczny, a zamiast kart renderuje się
przekazana treść zamiast `null`. Na `/moje-gry` to `PustyStanMeczow` (patrz niżej):
„Organizujesz" i „Rezerwa i oczekujące" propa nie dostają, więc nadal chowają się same,
gdy nie mają czego pokazać.

**Karty-hero „NAJBLIŻSZY MECZ" nie ma** (zgłoszone wprost: „bez sensu jest ten jeden
osobny najbliższy mecz"). Przy podziale na „Grasz"/„Organizujesz" pierwszy element
pierwszej sekcji I TAK jest meczem najbliższym w czasie — `splitMyEvents` sortuje
rosnąco po terminie — więc osobny nagłówek nad nim powtarzał to, co lista mówi sama.
Z dawnego `NextMatchCard` został wyłącznie pusty stan, jako `PustyStanMeczow` — dziś
renderowany jako `emptyState` sekcji „Grasz" (patrz wyżej), gdy `graszWidoczne` jest puste.

`PendingRequestsSection` i `NeedsPlayersSection` **nie istnieją**. Ich rolę przejęła
plakietka `odznakiOrganizatora` na `EventBrowseCard` — „N próśb" (niebieska, bo
AGENTS.md rezerwuje niebieski dla „wymaga akceptacji uczestnictwa"; wypiera ogólne
„Wymaga akceptacji", więc rząd tytułu niesie tyle samo plakietek co zawsze). Opt-in
propem, bo poza `/moje-gry` ta liczba nie ma komu służyć.

Plakietki „brakuje N" **nie ma i nie było jej sensu dokładać**: karta mówi to samo już
trzy razy — paskiem postępu, licznikiem „7/10 graczy" i bursztynową plakietką
„3 wolne miejsca" (zgłoszone wprost jako zbędny szary duplikat).

**Tytuł karty ma `line-clamp-2`, nie `truncate`.** Plakietki obok są `shrink-0`, więc
na 390 px tytułowi zostawało ~150 px i „Czwartkowa gierka" wychodziło jako
„Czwartkowa …". Dwie linie mieszczą normalną nazwę w całości, a bardzo długą ucinają
dopiero wtedy, gdy naprawdę nie ma jej gdzie zmieścić.

**Cała karta zieleni się, gdy naprawdę gram** (`bg-primary-50/60` + `ring-primary-200`)
— sama plakietka w rogu wymagała szukania wzrokiem, a tło i obwódka odpowiadają „to jest
moje" z odległości ręki. Wyłącznie `status === 'playing'`: nie rezerwa, nie oczekiwanie
i nie „organizuję, ale nie gram". Zieleń ma znaczyć DOKŁADNIE jedno — jesteś w składzie;
rozmyta na „prawie gram" przestałaby cokolwiek znaczyć. Lewa krawędź zostaje w kolorze
SPORTU, bo to inna informacja.

**„Grasz ✓" jest WYPEŁNIONE** (`bg-primary-700 text-white`), a pozostałe stany
(`Rezerwa`, `Obserwujesz`, `Czeka na akceptację`) zostają bladymi obwódkami — celowa
nierówność. Na liście własnych meczów pytanie brzmi „w których naprawdę gram", a blada
plakietka w prawym dolnym rogu odpowiadała na nie dopiero po wpatrzeniu się (zgłoszone
wprost). Zieleń, nie różowy/niebieski/pomarańczowy: udział w składzie to **stan**, tak
samo jak zielony licznik nadchodzących meczów na ikonie „Mecze".

Filtr nieprzeczytanych miał wcześniej **trzy miejsca postoju** (nagłówek „Brakuje
graczy" → „Najbliższy mecz" → pusty wiersz jako ostateczność), bo doczepiał się do
sekcji, która bywała pusta. Zniknęły razem z tamtą sekcją: filtry mają jeden, stały
rząd.

**`GroupGamesSection` nosi nagłówek „Możesz dołączyć"** z podtytułem „Mecze Twojej
ekipy, w których jeszcze Cię nie ma". Dawne „Mecze Twoich grup" brzmiało jak kolejna
lista własnych gier i zlewało się z sekcją wyżej — a to jedyne miejsce na tej stronie,
gdzie mecz jest CUDZY i można do niego dołączyć (zgłoszone wprost).

**Przyszła tu z kasowanego pulpitu jako JEDYNA sekcja stamtąd** —
bo jako jedyna niosła treść, której nie ma nigdzie indziej: mecze mojej ekipy, do
których **jeszcze nie dołączyłem** (`rel.status === 'none' && !rel.isOrganizer`).
Pozostałe listy na tej stronie pokazują mecze, w których już jestem, więc bez tego
przeniesienia „moja ekipa gra, a mnie nie ma" nie miałoby ani jednego miejsca w apce.
Reszta sekcji dawnego pulpitu miała już swoje miejsca i została skasowana: otwarte
mecze to zakładka „Szukaj" (`/mapa?gry=1`), obserwowane i historia to zakładki obok,
ekipy to `/grupy`, a „Jak to działa" i FAQ mają własne strony (`/jak-dziala-bojo`,
`/faq`). Relacja do meczu ekipy liczy się z `items` (czyli z `getMyParticipatedEvents`,
które bierze wszystkie moje wiersze `event_participants` plus mecze, które organizuję)
— bez osobnego zapytania o mapę uczestnictwa.

**Zakładka „Obserwowane"** to osobna lista `EventBrowseCard` (wzorem „Historii").
Obserwowane mecze mają **jedno** miejsce, nie dwa: wcześniej `ObservingSection`
renderowała się też inline pod „Nadchodzące", co dublowało tę samą informację na tej
samej stronie. Sam komponent `ObservingSection` zniknął razem z pulpitem na `/`.

`MyMatchesSection` dostaje tu `limit={null} href={null}` — pełna lista bez obcięcia do
2 pozycji i bez linku „Wszystkie", który wracałby na tę samą stronę. (Te parametry są
pozostałością po skróconym wariancie z dawnego pulpitu na `/`; zostają, bo `/grupy/[id]`
nadal korzysta ze skracania.)

Pusty stan „Nadchodzące" to `PustyStanMeczow` („Nie masz zaplanowanych meczów" +
„Stwórz mecz" / „Znajdź mecz"), renderowany, gdy `playing` jest puste. Odpowiada na inne
pytanie niż lista — „nie mam nic, co teraz?" — i daje dwie drogi wyjścia zamiast pustki.

Nagłówek „Twoje mecze" i przycisk „+ Nowy mecz" zniknęły ze strony — mecz tworzy się
środkowym `+` w dolnej nawigacji (2026-12-04 przez jeden dzień był to pływający przycisk
nad paskiem; wycofany 2026-12-05). Na górze stoi karta turnieju (`KartaTurniejuNaZywo`),
gdy jakiś turniej trwa albo zaczyna się dziś.

**Zakładka „Historia" ma na górze sekcję „Do rozliczenia"** (`DoRozliczeniaSection`,
`components/home/dashboard/DashboardSections.tsx`) — rozegrane, płatne mecze organizatora,
w których ktoś ze składu nie oddał pieniędzy. Selektor `doRozliczenia()`
(`lib/myEvents.ts`) filtruje i sortuje od najświeższego dane, które `getMyParticipatedEvents()`
już zwraca (`unpaidCount` liczony przez `toEvent()`) — zero nowego zapytania. Bez tej
sekcji zakładka Historia nie odróżniała meczu w pełni rozliczonego od meczu z zaległością —
oba wyglądały identycznie na płaskiej liście.

**Dzień tygodnia w bierniku, nie w mianowniku — od 2026-08-30.** `matchWhenLabel()`
(`lib/eventDates.ts`, karty na `/moje-gry` i wszędzie, gdzie termin mieści się
w najbliższym tygodniu) i zapowiedź kolejnego terminu na `/grupy/[id]`
(`NajblizszyMeczGrupy.tsx`) składały „w ${format(date, 'EEEE')}" wprost —
`format()` zwraca mianownik („niedziela", „środa", „sobota"), a po polsku
poprawny jest biernik („w niedzielę", „w środę", „w sobotę"; pozostałe cztery
dni mają tę samą formę w obu przypadkach). Zgłoszone wprost jako „w niedziela".
Nowa `dzienTygodniaWBierniku()` w `lib/eventDates.ts` odmienia te trzy dni
przez słownik, reszta zostaje bez zmian.

**Liczba graczy na karcie rozegranego meczu odmienia się poprawnie.**
`EventBrowseCard.tsx` pokazywał zawsze „graczy" niezależnie od liczby — przy
jednym graczu wychodziło „1 graczy". Zgłoszone wprost. Dziś idzie przez
`withCount()` (`lib/plural.ts`), tak jak reszta liczników na tej samej karcie
(„wolne miejsce"/„wolne miejsca"/„wolnych miejsc" niżej).

**Data z wielkiej litery — ale tylko pierwszej, od 2026-08-30.** Etykiety dat
w sześciu miejscach nosiły tailwindowe `capitalize`, czyli
`text-transform: capitalize` — wielką literę KAŻDEGO słowa. Polska data ma
podniesioną wyłącznie pierwszą, bo wielka litera jest tu funkcją pozycji
w zdaniu, nie własnością słowa: `'EEE d MMM'` dawało „Niedz. 30 **S**ie", a
`'EEEE, d MMMM'` — „Niedziela, 30 **S**ierpnia". Zgłoszone wprost („Niedz. 30 Sie").
Zastąpione przez `zWielkiejLitery()` (`lib/utils.ts`) w `EventDetailClient.tsx`
(×2), `GroupsClient.tsx`, `ZaproszenieClient.tsx`, `rezerwacje/page.tsx`,
`boisko/[id]/VenueDetailClient.tsx` i `gracz/przejmij/[token]/PrzejmijClient.tsx`.

**CSS-em się tego nie da** w tych miejscach: `first-letter:uppercase` działa przez
pseudoelement `::first-letter`, który dotyczy wyłącznie kontenerów blokowych —
a wszystkie te etykiety siedzą w `<span>`. Pozostałe `capitalize` w repo zostają:
stoją na JEDNOSŁOWNYCH wartościach (nazwa sportu), gdzie różnicy nie ma.

---

## Karta „Po meczu"

**Problem.** Po starcie meczu + 30 minut (`resultsAvailable`) strona meczu pokazywała
organizatorowi wyłącznie jedną bursztynową linijkę „wpisz wynik". Nic nie przypominało
o rozliczeniu ani o zaproszeniu gości bez konta do Bojo — organizator musiał sam
wywnioskować, co jeszcze zostało. Skutek widoczny w danych: większość rozegranych meczów
nie ma wpisanego wyniku, sporo nie ma domkniętego rozliczenia, a wpisy gości prawie nigdy
nie są przejmowane.

**Rozwiązanie.** `components/events/PoMeczuCard.tsx`, renderowana w `EventDetailClient.tsx`
pod warunkiem `tab === 'sklad' && (isOwner || canManageSquad || canManagePayments) &&
resultsAvailable && !isCancelled` (drugi i trzeci człon warunku uprawnień: delegaci, patrz
[„Uprawnienia (delegowanie)"](#uprawnienia-delegowanie) niżej). Zbiera do trzech zadań —
każde renderowane tylko, gdy dotyczy tego meczu:

| Zadanie | Warunek renderowania | „Zrobione" |
|---|---|---|
| Rozlicz ekipę | `event.costGrosze > 0` | nikt nie ma `hasPaid === false` wśród `placacy` (`regulars` bez organizatora — `winienWplate()`, migracja `160`, patrz [domena.md § Płatności](./domena.md#płatności)) |
| Wpisz wynik | `event.trackResults` | `matchResult != null` |
| Zaproś gości do Bojo | są nieprzejęci goście w składzie | znika, gdy `0` |

Karta żyje **wyłącznie w zakładce Skład** — świadomie NIE jest uniwersalna, bo dubluje się
z jej własną treścią (roster, zarządzanie graczami); na pozostałych zakładkach znika razem
ze zmianą zakładki (patrz „Zakładki na `/wydarzenia/[id]`" niżej). Zadania, które kiedyś
przewijały do sekcji na tej samej stronie, dziś żyją na osobnych zakładkach — samo
`scrollIntoView`/`href="#..."` by nie trafiło. Klik na „Wpisz wynik" woła `onWpiszWynik` →
`goToTab('wynik')`. Klik na
„Rozlicz ekipę" nadal woła `handleWyslijRozliczenie()` (generuje tekst i otwiera arkusz
udostępniania — nie przełącza zakładki, bo nie musi). Zadanie „Zaproś do Bojo" łączy oba:
`handleZaprosGosciaPoMeczu()` najpierw `goToTab('sklad')` i `setRosterOpen(true)` (skład po
meczu jest domyślnie zwinięty do awatarów), dopiero potem `scrollIntoView` po re-renderze
(`requestAnimationFrame`) — bez przełączenia zakładki scroll trafiał w pustkę, gdy karta
była widoczna z innej zakładki niż Skład.

**Wiersz zadania pokazuje status i samą strzałkę, nie powtarza etykiety akcji.** Pierwsza
wersja renderowała obok statusu jeszcze pełną etykietę akcji („Wyślij rozliczenie ›",
„Wpisz wynik ›") — na wąskim telefonie to zabierało większość szerokości wiersza i status
(np. „4 osoby jeszcze nie oddały") zawijał się do dwóch linii, mimo widocznego luzu wokół
(zgłoszone wprost, ze zrzutem). Cały wiersz jest już jednym przyciskiem (`onClick={z.onClick}`
na całej szerokości), więc etykieta akcji jest zbędna wizualnie — została wyłącznie
w `aria-label` przycisku (`"{etykieta}. {akcjaLabel}"`), dla czytników ekranu.

Pod zadaniami stoi zawsze wiersz do trzech przycisków: **„Nieobecni"** (widoczny
tylko dla `isOwner || canManageSquad` — otwiera modal „Kto nie przyszedł", patrz
[„Oznaczanie nieobecności"](#oznaczanie-nieobecnosci) niżej), **„Zapłacili"**/„Cofnij"
(widoczny tylko gdy `event.costGrosze > 0` i skład nie jest pusty — ta sama akcja
`handleWszyscyOddali` co przycisk „Wszyscy oddali" w panelu „Podział kosztów" wyżej,
sekcja „Funkcje meczu") i **„Powtórz"** (zawsze). Trzy przyciski w jednej linii na
360 px wymagają węższego wariantu niż domyślny przycisk apki I krótszych etykiet niż
pełne wersje gdzie indziej w apce — samo zmniejszenie czcionki nie wystarczało (zgłoszone
wprost, ze zrzutem: nawet przy najmniejszej czytelnej czcionce „Kto nie przyszedł" ucinało
się do „Kto nie p..."). `PRZYCISK_CLS` w `PoMeczuCard.tsx`: czcionka 10 px, wąski padding,
te same ikony co pełne wersje przycisku gdzie indziej. Gdy wszystkie zadania są zrobione
(albo mecz żadnego nie śledzi), karta zwija się do jednej linii tekstu nad tym samym
wierszem przycisków — łącznie z „Zapłacili", który wtedy pokazuje „Cofnij".

„Powtórz" pojawia się teraz w dwóch miejscach (tu, skrócone z powodu ciasnoty, i pełne
„Powtórz mecz (skopiuj)" w „Zarządzaj wydarzeniem"), ale to ta sama akcja pod tą samą
ikoną (`handleOpenRepeat`) — nie dwie różne rzeczy pod wspólną nazwą jak w `O-20` z audytu
przepływu organizatora.

**Okno „Powtórz mecz" ma domyślną datę i zachowuje długość meczu.** Otwierało się dotąd
z pustym polem i zablokowanym przyciskiem. `domyslnyTerminPowtorki()` (`lib/recurring.ts`)
liczy najbliższy przyszły termin tego samego dnia tygodnia co pierwowzór — ta sama
matematyka, którą `nastepnyTermin()` już robi dla serii cyklicznych. Pole zostaje
edytowalne.

Modal ma teraz też pole „Koniec" obok „Godziny" — wcześniej zmiana samej godziny startu
(np. z 18:00 na 10:00) kopiowała `end_time` źródłowego meczu dosłownie, co potrafiło dać
kopię „trwającą" 690 minut. Zmiana startu przesuwa koniec o tę samą deltę (zachowuje
długość), zmiana końca nigdy nie rusza startu — dokładnie ten sam wzorzec co w modalu
„Zmień termin" (`toMinutes`/`fromMinutes`, wydzielone do `lib/time.ts`).

**Trzy wejścia do `repeatEvent()`, jedna gwarancja na poziomie typów.** Poza tym oknem
i skróconą wersją w karcie „Po meczu", trzecie wejście żyje na `NajblizszyMeczGrupy.tsx`
(„Powtórz na {dzień} {data}"). Czwarte wejście istniało na `/moje-gry → Historia`
(`PowtorzZHistorii.tsx`) — usunięte 2026-09-13 (zgłoszone wprost: link pod KAŻDĄ kartą
w historii się powtarzał, a te same dwie akcje żyją już na stronie meczu). Pozostałe
trzy wołają tę samą funkcję, która do 2026-09-12 gubiła po cichu `requireApproval`,
`reserveEnabled` i `goalkeeperSlotsReserved` — mecz z wymaganą akceptacją zapisów wracał
po powtórce jako OTWARTY (audyt, ustalenie `S-2`; wcześniej z tego samego powodu ginęły
`groupId`, `minPlayers`, `endTime`, `recurringEventId` — każde naprawiane osobno). Typ
`ZrodloPowtorki` w `lib/events.ts` wymusza dziś wymienienie KAŻDEGO pola `EventCreate`
w ciele `repeatEvent()` — pominięcie nowo dodanej kolumny przestaje się kompilować,
zamiast po cichu zostawiać domyślną wartość. Wszystkie trzy wejścia trafiają też do
`?utworzono=1` (panel „Mecz gotowy — wyślij link"), niezależnie skąd organizator go
powtórzył (ustalenie `S-6`).

**„Powtórz mecz" zaprasza poprzedni skład (F-5, migracja żadna).** Do 2026-09-23 kopia
powstawała pusta — organizator znowu wklejał link i czekał, aż każdy wejdzie sam, mimo
że imienne zaproszenie (`event_player_invites`, migracja `060`) już istnieje. Okno
w `EventDetailClient.tsx` (obie wejścia współdzielące ten modal: pełne i skrócone
z karty „Po meczu") ma dziś przełącznik „Zaproś skład z tego meczu", **domyślnie
włączony** (decyzja właściciela 2026-09-23) — z podpisem liczącym na żywo, ile osób
z kontem dostanie zaproszenie i ile bez konta trzeba będzie zaprosić linkiem.
`odbiorcyPowtorki()` w `lib/playerInvites.ts` filtruje `regulars`: osoby z kontem, bez
organizatora (dostaje mecz automatycznie), bez rezerwy/obserwujących/oczekujących na
akceptację i bez gości bez konta (nie mają jak dostać zaproszenia w aplikacji). Mecz
przypięty do grupy (`event.groupId`) **nie ma tej kontrolki** — pod oknem stoi zamiast
niej zdanie „Członkowie ekipy dostaną powiadomienie o nowym meczu", bo wyzwalacz `072`
już powiadamia całą grupę przy `INSERT` nowego meczu; drugie zaproszenie dublowałoby to
samo powiadomienie. Błąd wysyłki zaproszeń **nie cofa** utworzonego meczu — kopia jest
w pełni użyteczna, organizator dostaje toast i wysyła link ręcznie. Panel „Mecz gotowy"
dokłada linię „Zaproszono N osób z poprzedniego składu" (`?zaproszono=N`, zdejmowane
z adresu tym samym kodem co `?utworzono=1`). `NajblizszyMeczGrupy.tsx` (trzecie wejście,
zawsze w kontekście grupy) świadomie pominięte — tam zaproszenie i tak byłoby dublem.

---

## Oznaczanie nieobecności

**Problem.** Organizator nie miał jak oznaczyć, że ktoś zapisany na mecz się nie pojawił —
jedyną drogą było ręczne zapamiętanie i unikanie tej osoby przy kolejnym zapraszaniu.
Infrastruktura istniała od migracji `011` (tabela `player_reports`, `get_player_stats()`
już liczyła `no_shows`), ale nic w aplikacji do niej nie zapisywało.

**Rozwiązanie.** Przycisk „Nieobecni" w karcie „Po meczu" (widoczny dla
`isOwner || canManageSquad`) otwiera dedykowany modal „Kto nie przyszedł" z listą
`regulars` i przełącznikiem
przy każdej osobie (`lib/attendance.ts`: `getNieobecni`/`oznaczNieobecnosc`/
`cofnijNieobecnosc`). **Świadomie osobny modal, nie kontrolka w głównym widoku składu** —
oznaczenia nie mają wpływać na to, co widzi reszta uczestników na stronie meczu.

Zapis idzie do `player_reports` (`report_type = 'nie_przyszedl'`) i od razu wpływa na
publiczny profil gracza (`/gracz/[id]`) — pasek frekwencji i plakietka „Niezawodny", patrz
[docs/domena.md § Reputacja](./domena.md#reputacja--dwa-niezależne-mechanizmy-nie-jeden).
Migracja `091` dodaje unikalny indeks (chroni przed podwójnym zawyżeniem licznika) i
zaostrza RLS — INSERT/DELETE/SELECT na `player_reports` wymaga teraz organizatora albo
delegata z `can_manage_squad` (wcześniej: dowolny zalogowany użytkownik).

Wiadomość rozliczeniowa (`tekstRozliczenia()`, `lib/settlementShare.ts`) dopisuje przy
zalegającym oznaczonym jako nieobecny adnotację „(nie przyszedł/-a)" — ekipa widzi kontekst
długu, nie samą kwotę.

---

## Czy gramy? — próg minimum, otwarcie dla okolicy

**Problem.** Ekipy grające co tydzień odtwarzały ręcznie w wątku na WhatsAppie
dokładnie ten model, który Bojo już ma — a całą resztą wątku była praca biurowa
organizatora: „Brakuje nam 1go? Dobrze liczę?", „10 to minimum żeby zagrać", „Może
jeszcze ktoś się decyduje?".

**Rozwiązanie.** `CzyGramyPanel.tsx` (`components/events/`), widoczny na stronie meczu
wyłącznie dla organizatora/delegata z `canManageSquad`, przed startem meczu. Panel miał
dwa bloki; **od 2026-09-13 został mu jeden** — „Otwórz dla okolicy" przeniosło się do
`ZaprosZnajomychPanel.tsx` (patrz niżej). Przy wyłączonej `SHOW_MIN_PLAYERS_THRESHOLD`
panel nie renderuje dziś nic i zostaje na miejscu wyłącznie na wypadek powrotu flagi:

1. **Werdykt progu** — **ukryte za `SHOW_MIN_PLAYERS_THRESHOLD`** (wyłączona 2026-08-21,
   produktowa decyzja: nie chcemy tej funkcji w aplikacji). Gdy odkryta, działa tak: gdy
   organizator ustawił `min_players` (kompaktowy toggle „+ Ustaw minimum, żeby gra się
   odbyła" w `EventCapacityFields.tsx`, obok stepperu liczby miejsc, wspólny dla kreatora
   i edycji): „Gramy ✓ 11 z 10 minimum" albo „Brakuje 2 do minimum — 8/10". Liczy to jedna
   czysta funkcja, `werdyktGry()` (`lib/events.ts`) — ten sam werdykt na stronie meczu
   i w linijce pod „Najbliższym meczem" na `/grupy/[id]`. Flaga chowa wyłącznie toggle
   i werdykt; `events.min_players`, `werdyktGry()`, RPC `zapytaj_milczacych()` i wyzwalacz
   `powiadom_o_progu_gry()` (migracja `097`) zostają w bazie i w kodzie nietknięte —
   istniejące mecze z ustawionym progiem po prostu przestają go pokazywać.
2. **„Otwórz dla okolicy"** — dla prywatnego meczu z wolnymi miejscami, niezależnie od
   tego, czy jest przypięty do grupy. Woła istniejący `handleSetVisibility('public')`
   (ten sam kod co ręczny przełącznik widoczności), z potwierdzeniem tłumaczącym, co się
   stanie. Zamienia prywatny brak ludzi w publiczną podaż na `/wydarzenia`.

   **Mieszka od 2026-09-13 w `ZaprosZnajomychPanel.tsx`, nie tutaj.** Jako osobna karta
   wisiał nad licznikiem miejsc i podawał tę samą liczbę odwrotnie niż on — licznik
   „Zostało 13 wolnych miejsc", karta obok „Brakuje 13 — otwórz dla okolicy" — więc jeden
   stan czytał się jak dwie różne informacje (zgłoszone wprost z sesji UX). Dziś liczba
   pada RAZ, w liczniku, a otwarcie dla okolicy stoi jako czwarty przycisk obok
   „Udostępnij", „Kopiuj" i „Zaproś z grupy": wszystkie cztery odpowiadają na to samo
   pytanie „jak zapełnić skład". Warunek pokazania się nie zmienił (`canManageSquad`,
   mecz prywatny, są wolne miejsca), `handleOtworzDlaOkolicy` też nie — zmienił się
   wyłącznie przycisk, który go woła.

**„Nie zagram" — USUNIĘTE ze strony meczu 2026-09-13.** Karta pytała członka ekipy,
który jeszcze nie dołączył do meczu przypiętego do jego grupy („Twoja ekipa tu gra.
Nie dasz rady?" + „Nie zagram"), i zapisywała wiersz w `event_declines` (migracja `097`).
Zgłoszone wprost jako zbędne — a sprawdzenie pokazało powód mocniejszy niż estetyka:
**tej odpowiedzi nie oglądał nikt.** `getDeclines()` czytał wyłącznie ten sam przycisk,
żeby wiedzieć, czy sam już kliknął; po usunięciu panelu „kto milczy" (wyżej) nie został
ani jeden widok organizatora nad tą tabelą. `NieGramButton.tsx` skasowany;
`lib/eventDeclines.ts`, tabela i RLS **zostają** — wejście wraca, gdy powstanie widok
„kto odpadł" (szczegóły i druga, bliźniacza dziura wokół
`event_player_invites.dismissed_at` → [domena.md](./domena.md)).

**Panel miał wcześniej trzeci blok, „Nie odpowiedziało: N"** (kto z ekipy jeszcze nie
zareagował na mecz, z przyciskami „Zapytaj w Bojo"/„Tekst na WhatsAppa") — usunięty na
wyraźną prośbę: zamiast ścigać milczących, prostszą odpowiedzią na „brakuje ludzi" jest
„Otwórz dla okolicy" powyżej. `lib/eventResponses.ts` (`ktoMilczy()`, `zapytajMilczacych()`)
i `tekstZaczepki()` z `lib/eventShare.ts` usunięte jako martwy kod — nic już ich nie
importuje. RPC `zapytaj_milczacych()` i typ powiadomienia `pytanie_o_udzial` (migracja
`097`) **zostają w bazie** nietknięte (migracji się nie kasuje po wdrożeniu), po prostu
nic już ich nie wywołuje — `lib/notifications.ts` nadal umie wyświetlić taki wpis, gdyby
kiedyś powstał, ale od tej zmiany żaden nie powstanie.

**Świadomie NIE zbudowane** (patrz `docs/domena.md § Czy gramy`): automatyczny zapis
milczących do składu, powiadomienie o każdej pojedynczej odpowiedzi.

---

## Uprawnienia (delegowanie)

**Problem.** Organizator, który sam nie gra albo dzieli się obowiązkami prowadzenia meczu
z kimś z ekipy, nie miał jak przekazać części swoich praw — jedyną opcją było dawanie
komuś danych logowania do własnego konta.

**Rozwiązanie.** Panel „Zarządzaj wydarzeniem" → „Uprawnienia" (wyłącznie dla prawdziwego
organizatora) otwiera modal z listą kandydatów — uczestnicy meczu z kontem plus, jeśli
mecz jest przypięty do grupy, jej członkowie (`lib/eventDelegates.ts`:
`getDelegateCandidates`). Dla każdego trzy niezależne przełączniki: „Może edytować jak
organizator", „Dzieli składy i wpisuje wyniki", „Oznacza rozliczenia i BLIK" — zapisywane
per-osoba od razu przy zmianie, bez zbiorczego „Zapisz".

Pełny model uprawnień, w tym dlaczego to trzy osobne przełączniki i jak są egzekwowane w
RLS (nie tylko w UI) → [docs/domena.md § Delegowanie uprawnień organizatora](./domena.md#delegowanie-uprawnień-organizatora).

Delegat z `can_manage_payments` bez `can_edit` nie ma dostępu do pełnego formularza
edycji (RLS go tam nie przepuszcza) — dostaje lekki, samodzielny panel „Sposoby
płatności" obok karty „Podział kosztów" na stronie meczu, zapisujący przez RPC
`event_set_payment_settings()`.

**Świadome ograniczenie zakresu**: delegat zarządza meczem wyłącznie ze strony
`/wydarzenia/[id]`. Dashboard, listy „Moje mecze" (poza jednym wyjątkiem dla delegatów
z `can_edit`, żeby mecz w ogóle im się pokazał, gdy sami nie grają) i etykieta
„organizator" w historii gracza nie uwzględniają delegacji w tej fazie.

---

## Strony treści — `/jak-dziala-bojo`, `/dlaczego-bojo`, `/o-bojo`, `/faq`

Cztery statyczne strony serwerowe pod SEO/GEO/AEO, dodane pod strategię „pozyskiwanie
organizatorów" ([strategia.md §0](./strategia.md)). Wspólna powłoka
`components/tresc/StronaTresci.tsx` (+ `SekcjaTresci.tsx`, `SpisTresci.tsx` jako
`<details>`), treść jako dane w `frontend/src/content/*.ts` — testowalna bez renderowania,
wzorem `components/home/landing/content.ts`.

| Trasa | Co zawiera | Źródło treści |
|---|---|---|
| `/jak-dziala-bojo` | cała ścieżka od kreatora po rozliczenie, w tym co dokładnie widzi zaproszony gracz, że dołączenie nie wymaga konta i co zrobić, gdy brakuje 1-2 graczy do składu | `content/jakDziala.ts` |
| `/dlaczego-bojo` | tabela porównawcza z grupą FB/WhatsApp, argument na „moi gracze nie założą konta", sekcja „Co napisać ekipie" z gotowymi tekstami do skopiowania (`PrzyciskKopiuj.tsx`) | `content/dlaczego.ts` |
| `/o-bojo` | misja, dlaczego Bojo zaczyna od organizatorów, dwie listy wprost — co działa dziś i czego jeszcze nie ma, kontakt (`content/kontakt.ts`) | `content/oBojo.ts` |
| `/faq` | 36 pytań w sześciu kategoriach | `content/faq.ts` |

**FAQ ma jedno źródło.** `content/faq.ts` eksportuje `FAQ` (wszystko, renderowane na
`/faq`) i `FAQ_LANDING` (osiem pozycji oznaczonych `naLandingu: true`, pokazywane na
stronie głównej). `components/home/landing/content.ts` re-eksportuje
`FAQ_LANDING as LANDING_FAQ` zamiast trzymać kopię — `LandingFaq.tsx` i
`landingContent.test.ts` nie wiedzą, że coś się zmieniło. Cztery miejsca renderują
`faqJsonLd()` (`lib/structuredData.ts`) nad dokładnie tą treścią, którą pokazują —
widoczny tekst i schema nie mają jak się rozjechać: landing (`LANDING_FAQ`), `/faq`
(`FAQ` w całości, pogrupowane po kategorii), `/jak-dziala-bojo` i `/dlaczego-bojo`
(każda strona swój tematyczny podzbiór — organizator/pieniądze na jednej, podstawy/konto
na drugiej, dobrany ręcznie po treści pytania, żeby się nie dublował między stronami).
Accordion `<details>`/`ChevronDown` żyje w jednym miejscu — `components/tresc/MiniFaq.tsx`
— zamiast być kopiowany na każdej stronie z osobna.

`/jak-dziala-bojo` emituje dodatkowo `HowTo` (`lib/structuredData.ts#howToJsonLd`) nad
trzema krokami sekcji „zakładasz-mecz” — treść kroków to te same akapity, które widać na
stronie, nie osobno pisany tekst. `siteJsonLd()` (renderowany raz, w `layout.tsx`) niesie
od teraz też węzeł `SoftwareApplication` z `featureList` — lista funkcji musi zostać
zsynchronizowana z tabelą flag niżej, jeśli któraś z wymienionych funkcji trafi za flagę.

`eventJsonLd()` (`lib/structuredData.ts`, wywoływane z `app/wydarzenia/[id]/page.tsx`)
dodaje `location.geo` (`GeoCoordinates`), gdy mecz ma zapisane `lat`/`lng` — kolumny
istnieją na `events` od `002_events_and_auth.sql` i są wypełniane przy każdym insertcie,
niezależnie od tego, czy lokalizacja to boisko z katalogu czy przypięta pinezka, więc nie
trzeba joina do `fields`. `/jak-dziala-bojo` i `/dlaczego-bojo` linkują teraz w swoich
CTA-boxach do `/mapa`, a `/boiska/[sport]` linkuje z powrotem do `/jak-dziala-bojo` —
wcześniej strona treści i katalog boisk nie odsyłały do siebie nawzajem.

**Uczciwość treści pilnowana testem.** `content/zakazaneFrazy.ts` trzyma dwie listy fraz:
`ZAKAZANE_NA_LANDINGU` (landing nie wspomina ich w ogóle — nawet przecząco, bo samo
przeczenie na czysto sprzedażowej stronie brzmi jak reklama) i `ZAKAZANE_WSZEDZIE` (strony
treści mogą o nich pisać wyłącznie w zdaniu, które je zaprzecza). `landingContent.test.ts`
i `tresciStron.test.ts` sprawdzają odpowiednio każdą z nich, plus dwa testy pozytywne: każda
wzmianka o powiadomieniach mówi „w aplikacji"/„pod dzwonkiem", każda wzmianka o SMS-ie mówi
o kodzie potwierdzającym numer (`236`), bo wiadomości o meczu (`224`) są wyłączone.

**Nawigacja do stron treści:** link „Zobacz krok po kroku…" pod „Trzy kroki do składu"
(`LandingHowItWorks.tsx`) do `/jak-dziala-bojo`; link „Wszystkie pytania i odpowiedzi"
pod FAQ landingu (`LandingFaq.tsx`) do `/faq`; `SiteFooter.tsx` ma teraz dwie grupy
linków („Produkt", „Bojo") zamiast jednej płaskiej listy, z czterema nowymi stronami
w grupie „Bojo". Główna nawigacja (`Header.tsx`) zostaje bez zmian — dwie pozycje
(„Znajdź grę", „Mapa boisk") to świadomy wybór, dokładanie stron treści by je rozmyło.

---

## Strona `/[sport]/[miasto]` — Poznań, Warszawa, Kraków

Landing pod SEO/GEO ([strategia.md](./strategia.md)), osobny wzorzec od katalogu boisk:
`/boiska/[sport]` odpowiada „gdzie jest boisko", `/[sport]/[miasto]` — „dołącz do
meczu albo znajdź brakujących graczy" w konkretnym mieście. Cztery sporty (`FOCUS_SPORTS`
z `lib/sports.ts`, te same co w kreatorze meczu) × trzy miasta = dwanaście stron, generowane
statycznie (`generateStaticParams`) z `revalidate = 3600` — bo zbiór jest z góry
ograniczony, w przeciwieństwie do `/boiska/[sport]`, który celowo renderuje się na żądanie
(katalog rośnie z każdym importem, patrz AGENTS.md).

**Trasa siedzi na PIERWSZYM segmencie ścieżki, więc ma `dynamicParams = false`.** Bez tego
`/[sport]/[miasto]` łapałby każdy nieznany adres dwuczłonowy i renderował go na żądanie;
z tym istnieją wyłącznie kombinacje z `generateStaticParams`, a reszta dostaje 404.
Istniejące trasy są bezpieczne, bo w App Routerze segment statyczny ma pierwszeństwo nad
dynamicznym — `/boiska/…`, `/wydarzenia/…`, `/grupy/…` wygrywają z `[sport]`. W `src/app`
nie ma żadnej innej trasy z dynamicznym pierwszym segmentem i **nie wolno takiej dodać**
bez rozstrzygnięcia kolizji.

Strony mieszkały wcześniej pod `/graj/[sport]/[miasto]`; `next.config.mjs` trzyma trwałe
przekierowanie 301 ze starych adresów, bo były w sitemapie od 2026-08-19.

**Miasta w `content/miasta.ts`** — slug, mianownik, miejscownik z przyimkiem (bo „we
Wrocławiu" łamie regułę „w " + forma) i współrzędne centrum. Dodanie miasta to jeden wpis
w tej tablicy; `sitemap.ts`, `generateStaticParams` i walidator `check-docs.mjs` czytają
z niej, więc nie mają jak się rozjechać. Blokada nazw miast w `content/zakazaneFrazy.ts`
**zostaje** i nie stała temu na przeszkodzie: dotyczy `ZAKAZANE_NA_LANDINGU`, czyli
wyłącznie `components/home/landing/content.ts` — landing ma pozostać ogólnopolski, a
strony miejskie żyją w `content/miasta.ts` i podlegają `ZAKAZANE_WSZEDZIE`.

**Liczba obiektów w okolicy** — `lib/api.ts#policzBoiskaWOkolicy()`, kadr **prostokątny**
wokół centrum (PostgREST nie policzy haversine, a RPC do tego nie ma), stąd treść mówi
„w okolicy", nie „w promieniu N km". Przy błędzie zapytania funkcja zwraca 0, a strona
pomija całą sekcję — brak liczby jest uczciwszy niż zero udające pustą okolicę.
Sekcja **nie** opiera się na `fields.city`: ta kolumna jest pusta we wszystkich wierszach,
dopóki nie przejdzie `scraper/backfill_lokalizacja.py`.

**Dane na żywo, nie zaszyte.** Strona woła `getNearbyEvents()` (`lib/events.ts`, RPC
`get_nearby_events` z `025_game_alerts.sql`) z promieniem 15 km od centrum danego miasta, filtruje wynik po sporcie
i pokazuje do 5 najbliższych meczów jako listę z linkami do `/wydarzenia/[id]`. Licznik
u góry pokazuje pełną liczbę dopasowań, nie tylko wyświetloną piątkę. Gdy lista jest pusta,
strona pokazuje uczciwe zastrzeżenie (`content/graj.ts#GRAJ_BRAK_MECZY`) zamiast chować
pusty stan — ten sam ton co `content/dlaczego.ts#wczesny-etap`.

**Treść bez nowych faktów.** Kroki zakładania meczu i zdanie o tym, czego Bojo nie robi
(brak rezerwacji boiska) są importowane z `content/jakDziala.ts`, nie przepisywane —
`tresciStron.test.ts` pilnuje ich raz, w jednym miejscu. Copy unikalne dla tej strony
(`content/graj.ts`) jest dopisane do tego samego testu i podlega tym samym zakazanym
frazom co `/jak-dziala-bojo` i `/dlaczego-bojo`, mimo że AGENTS.md nie wymusza tego
automatycznie dla nowych tras.

**CTA prefill.** „Stwórz mecz publiczny” prowadzi do `/wydarzenia/nowe?sport=<slug>` —
kreator czyta ten parametr (`FOCUS_SPORT_BY_SLUG` z `lib/sports.ts`) i ustawia sport przez
istniejący `selectSport()`, tym samym mechanizmem co ręczny wybór w UI (więc domyślna
liczba miejsc też się dostraja). Wcześniej `?sport=` było ignorowane.

**Cross-linki (dopełnienie roadmapy #9):** `/boiska/[sport]` linkuje do
`/[sport]/poznan` dla czterech sportów, które tę stronę mają; `sitemap.ts` ma osobny,
bounded blok `grajPages` z iloczynu `FOCUS_SPORT_BY_SLUG` × `MIASTA`, więc nie może się
rozjechać z `generateStaticParams`. Sama strona linkuje w dół do `/mapa`,
`/boiska/[sport]`, do pozostałych sportów w tym mieście i do tego samego sportu
w pozostałych miastach.

**Treść pod odpowiedzi generatywne.** Pod H1 stoi Direct Answer
(`content/miasta.ts#odpowiedzMiasta()`, 40–50 słów), niżej blok „Czym Bojo nie jest"
(`CZYM_BOJO_NIE_JEST`) odróżniający Bojo od systemów rezerwacji obiektów, a na dole
`MiniFaq` z czterema pytaniami z `content/faq.ts` — te same pytania idą do `FAQPage`
JSON-LD, bo schema bez pokrycia w widocznym tekście to sygnał spamu, nie boost
(`lib/structuredData.ts#faqJsonLd`). Cały tekst, łącznie z szablonami składanymi per
sport i miasto, jest dopisany do `tresciStron.test.ts`.

---

## Tierowanie indeksacji katalogu boisk (SEO/GEO, migracja `112`)

Katalog ma dziś **36 268 wierszy** (import całej Polski z OSM, `scraper/import_osm_pbf.py`)
i rośnie z każdym kolejnym importem. Indeksowanie wszystkich naraz ryzykuje karę Google za
cienką treść (thin content) — większość obiektów ma tylko nazwę, adres i sport, bez
żadnego realnego ruchu: audyt produkcyjnej bazy przy wdrożeniu pokazał, że **tylko 40
obiektów w całej historii miało kiedykolwiek mecz**.

**Trzy poziomy, kolumna `fields.seo_tier`:**
- **Tier 1** (`index,follow`) — miasto z listy `miasta_priorytetowe` (~100 dużych/średnich
  miast, dane GUS) LUB `is_verified_venue` LUB ma mecz LUB ma komentarz pod obiektem.
- **Tier 2** (`index,follow`) — ma miejscowość, sport i nazwę, ale nie spełnia kryteriów
  Tier 1.
- **Tier 3** (`noindex,follow`) — reszta: brak miejscowości, ubogie dane. Strona dalej
  działa dla użytkowników (mapa, wyszukiwanie) i przekazuje linki dalej (`follow`), tylko
  nie trafia do indeksu Google.

Tier liczy funkcja `oblicz_seo_tier()` w bazie, wołana automatycznie z trzech triggerów
(`fields_przelicz_tier`, `events_promuj_tier`, `field_comments_promuj_tier`) — **nie
ustawiać `seo_tier` ręcznie z kodu aplikacji**. Awans do Tier 1 po pierwszym meczu albo
komentarzu jest jednokierunkowy (odwołanie meczu nie degraduje z powrotem), dokładnie tak
jak wklejony przez użytkownika plan proponował: „gdy ktoś zorganizuje mecz — obiekt
automatycznie awansuje".

**`city`/`voivodeship` nie parsować z `address`.** Kolumny wypełnia osobny, ręcznie
uruchamiany skrypt `scraper/backfill_lokalizacja.py` (reużywa `nearest_place()` z
`import_osm_pbf.py` — ten sam plik `.osm.pbf`, ten sam najbliższy węzeł `place=`), nie
funkcja `miejscowoscZAdresu()` w `boisko/[id]/page.tsx` (ta zostaje jako fallback dla
wierszy sprzed backfillu — 169 duplikatów nazw i niejednoznaczny format adresu robią
z parsowania tekstu zgadywankę). Backfill przeszedł realnie przez
`.github/workflows/backfill-lokalizacja.yml` (sesja agenta nie ma dostępu do
`download.geofabrik.de` — polityka sieciowa środowiska — więc backfill uruchamia się z
GitHub Actions, tym samym mechanizmem co import). Rozkład na produkcji: **3 605 w Tier 1,
28 491 w Tier 2, 4 172 w Tier 3**.

**Sitemap partycjonowany per województwo**, nie jeden rosnący bez końca plik:
`sitemap.ts` (strony statyczne, huby sportów, `/[sport]/[miasto]`, 16 hubów wojewódzkich
`/boiska/woj/[wojewodztwo]`) + 16× `sitemap-boiska/[plik]/route.ts` (po jednym na
województwo, tylko boiska — Tier 3 ma `noindex`, więc wpis w sitemapie byłby sprzeczną
instrukcją dla Googlebota), zebrane w `sitemap-index.xml/route.ts`. Każdy wpis to adres
KANONICZNY obiektu (`slugBoiska(name, id)`: nazwa + końcówka identyfikatora), ten sam co
`canonical` strony i linki w hubach; adres z samej nazwy jest wyłącznie kluczem
historycznym dla starych linków i przekierowuje (patrz `linkiObiektuKanoniczne.test.ts`). `robots.ts` wskazuje
na ten indeks, nie na goły `sitemap.xml`.

**Strona obiektu rozwiązuje adres kanoniczny jednym zapytaniem po kluczu głównym**
(od 2026-12-05). Końcówka sluga to pierwsze 12 znaków identyfikatora, więc
`zakresIdSluga()` (`lib/utils.ts`) daje zakres `id`, w którym obiekt musi leżeć.
Wcześniej każdy zimny start funkcji ściągał indeks slug→id CAŁEGO katalogu
(kilkadziesiąt zapytań po 1000 wierszy, jedno po drugim), a audyt z 2026-12-05
znalazł 404 na obiektach klikniętych z listy miasta; ISR zapamiętuje taki 404 na
tydzień (`revalidate`). Indeks całego katalogu zostaje wyłącznie dla adresów
historycznych (sama nazwa). Obiekt przemianowany (końcówka pasuje, nazwa nie)
przekierowuje na nowy adres kanoniczny zamiast dawać 404. `resolveField` jest
opakowane w `cache()` Reacta: `generateMetadata` i komponent nie pytają dwa razy.

**Mecze, Turnieje i Ekipy rysują ostatnią listę od razu — „Moje mecze” od 2026-12-05,
pozostałe dwie od 2026-12-07.** Wspólny pomocnik `lib/pamiecEkranu.ts` trzyma ostatnią
odpowiedź w pamięci i w `sessionStorage` (`bojo:ekran:<ekran>:<id użytkownika>`), a ekran
wczytuje ją PRZED pierwszym malowaniem (efekt układu, nie `useState`: czytanie w
`useState` rozjechałoby HTML z serwera i wywołało błąd hydracji). Zapytanie i tak idzie
i podmienia listę w tle. Ekran ładowania widać tylko przy pierwszym wejściu w danej karcie
przeglądarki. Trzy szczegóły, które robią różnicę:

- **Nie czekamy na `getSession()`.** Póki logowanie się ustala, id użytkownika bierze
  `uidZSesji()` z zapisu supabase-js w `localStorage`. Bez tego przeładowanie strony
  czekało na sesję, zanim w ogóle ruszyło zapytanie, a `/turnieje` pytało DWA razy
  (najpierw jako gość, potem jako zalogowany).
- **Efekty zależą od id (napisu), nie od obiektu `user`.** Odświeżenie tokenu podmienia
  obiekt i wcześniej ponawiało wszystkie zapytania ekranu.
- **Rzeczy poboczne czekają na główną listę.** Mecze ekip na „Moje mecze” ruszają
  dopiero, gdy lista meczów jest na ekranie; liczniki nieprzeczytanych idą po liście.

**Jeden ekran ładowania, ekran pokazuje się W CAŁOŚCI — od 2026-12-07** (właściciel:
„nie wyświetlaj, że 0, a potem że jednak jest”). Wcześniej każdy ekran miał własne
czekanie (szare prostokąty, napis „Ładuję…”, kropki zamiast liczb), a po pokazaniu
dociągał kolejne kawałki i przesuwał układ: karta turnieju wskakiwała nad gotową listę
meczów, statystyki profilu zmieniały się z „·” w liczby, wiersz organizatora i król
strzelców spychały stronę turnieju w dół, plakietki nieprzeczytanych dochodziły na
karty ekip. Dziś wszędzie stoi `components/ui/EkranLadowania.tsx` (linie boiska
i kółko, jak po zalogowaniu na `/logowanie`), dopóki ekran nie ma kompletu:

| Ekran | Na co czeka pod ekranem ładowania |
|---|---|
| Moje mecze | lista meczów, zaproszenia, turnieje do karty (`useTurniejeNaPasek()` w `KartaTurniejuNaZywo.tsx`) |
| Profil | statystyki i „czy zarządzam obiektem” (wiersz „Moje obiekty”) |
| Ekipy | lista ekip i wpisy do plakietek nieprzeczytanych |
| Strona turnieju | etap 1 + organizator (nazwa, twarz, liczba turniejów); przy zakończonym także składy i gole (król strzelców, wyróżnienia na podium) |
| Szukaj (`/mapa`, tryb gier) i `/wydarzenia` | lista otwartych meczów i MOJA relacja do nich (`useMyInvites().loading`): bez niej karta wychodziła z „Wolne 13”, a chwilę później zmieniała się w „Grasz ✓” z obwódką i łamała adres inaczej; wcześniej przed odpowiedzią stało „0 / 0, cisza na boiskach” |
| Lista turniejów | dla admina także rola (`useAdminStan()`, `undefined` = jeszcze nie wiadomo) i lista „Wszystkie”: przychodziły po pokazaniu ekranu, dokładały kartę i przestawiały wybraną z „Nadchodzące” na „Wszystkie” |
| Panel, drużyna, mecz, zgłoszenie, `/t/…`, `/k/…`, moduł mapy | to, co czekały dotąd; zmienił się tylko wygląd (moduł mapy miał jasnoszary blok „Ładowanie mapy…”) |

Każda z tych rzeczy trafia do `lib/pamiecEkranu.ts` (organizator turnieju do
`lib/turniejPamiec.ts`), więc powrót na zakładkę nie czeka wcale. Błąd zapytania
pobocznego NIGDY nie trzyma ekranu: kończy się „brakiem” (bez karty, bez plakietek,
„·” w statystykach). Bez zmian zostają: zakładki panelu organizatora, ekran
telewizora i plakietki dolnego paska (pasek stoi na każdym ekranie, więc dochodzi
raz, przy pierwszym wejściu).

Wylogowanie (`signOut` w `lib/auth.tsx`) czyści te zapisy, żeby na wspólnym telefonie
nie została cudza lista.

### Faza 1 — fact-dense opis obiektu

`content/opisObiektu.ts#opisObiektu()` buduje jeden akapit z danych katalogu (sport,
miejscowość, kryty/odkryty, nawierzchnia, oświetlenie) — ten sam tekst widoczny na górze
`/boisko/[id]` (`VenueDetailClient.tsx`, tuż pod nagłówkiem) i jako `description` w JSON-LD
`SportsActivityLocation` (`boisko/[id]/page.tsx`), jedno źródło. Podlega
`content/zakazaneFrazy.ts` tak samo jak `/faq`/`/jak-dziala-bojo`/`/dlaczego-bojo` —
próbka reprezentatywnych obiektów (różne miasto/nawierzchnia/kryte-odkryte/oświetlenie)
jest dopisana do wspólnej listy jednostek treści w `tresciStron.test.ts`, bo to czysty
szablon: jeśli zakazana fraza nie wchodzi w kilka kombinacji, nie wejdzie w żadną inną
(interpolowane są dane katalogu, nie nasza proza).

### Faza 2b — huby wojewódzkie

`/boiska/woj/[wojewodztwo]` — 16 stron, wzorem `/boiska/[sport]`: `force-dynamic`,
paginacja `?strona=` po 60 obiektów (katalog per województwo bywa duży, np. mazowieckie
ma ponad 8 tysięcy boisk w samym pliku PBF), bez prerenderu z tych samych powodów co
`/boisko/[id]`. Adres celowo NIE jest `/boiska/[wojewodztwo]` — Next.js nie pozwala dwóm
dynamicznym segmentom na tym samym poziomie katalogu mieć różne nazwy (`[sport]` już
zajmuje `/boiska/[cokolwiek]`), więc `woj` jest literalnym segmentem pośrednim. Nazwy do
wyświetlenia w `lib/wojewodztwa.ts#WOJEWODZTWO_LABEL` — mianownik z wielkiej litery,
świadomie bez odmiany przez przypadki (nagłówek składa się jako „Województwo {Nazwa} —
…", więc fleksja przymiotnika nigdy nie wchodzi w grę). `/boisko/[id]` linkuje do swojego
huba wojewódzkiego (widoczny link pod „direct answer" i okruszek w JSON-LD breadcrumbs),
gdy `field.voivodeship` jest wypełnione.

### Faza 3 — mikro-ankiety UGC

`AnkietyObiektu.tsx` na `/boisko/[id]` (nad `VenueComments`) — dwa pytania: „czy
oświetlone?" (tak/nie) i „jaka nawierzchnia?" (te same sześć wartości co `SURFACE_MAP` w
`import_osm_pbf.py`). Tabela `potwierdzenia_obiektu` (migracja `123`), jeden głos na fakt
na osobę (`UNIQUE (field_id, user_id, fakt)`, `.upsert()` pozwala zmienić zdanie). Wynik
pokazuje się jako „potwierdzone przez N graczy" dopiero od **quorum = 2** — jeden klik to
czyjaś opinia, nie potwierdzony fakt. Świadomie **nic nie nadpisuje** w `fields` (`lit`,
`surface` z OSM zostają nietknięte) — głos graczy pokazuje się OBOK danych z katalogu, nie
zamiast nich; decyzja o ewentualnym nadpisywaniu kolumn zostaje otwartym punktem (patrz
„Zgłaszanie błędów: w aplikacji i w danych obiektu" w BACKLOG.md).

---

## Układ `/wydarzenia` — filtry, sortowanie, sekcje dzienne

Widok jest rozdzielony na dwie warstwy: **`EventsListView.tsx`** (sama treść) i
**`EventsListClient.tsx`** (`<Header/>` + widok). Podział jest po to, żeby ten sam widok
mógł posłużyć za tło ekranu logowania — patrz niżej.

**Nagłówek zależy od tego, kto patrzy.** Zalogowany na mobile (Header ma tu schowany
pasek, patrz wyżej) dostaje jeden wiersz: pole szukania (placeholder **„Znajdź grę"**,
bez osobnego `<h1>`) + `MobileIdentityRow` (dzwonek, awatar); plakietka „Zaproszenia N"
schodzi pod spód, bo na 360px szerokości cała czwórka nie mieści się bezpiecznie w
jednej linii. Wylogowany (dowolna szerokość) i zalogowany na desktopie widzą klasyczny
układ: `<h1>Znajdź grę</h1>` + plakietka, potem osobny wiersz szukania z placeholderem
„Nazwa, boisko albo dzielnica…". Oba warianty pola szukania są osobnymi blokami JSX
(nie jednym elementem sterowanym media query) — dokładnie ten sam wzorzec, co mobile/
desktop gałęzie w `Header.tsx`.

**Jeden pasek kafelków**, w tej kolejności, scrolluje się w bok gdy nie mieści się w
jednej linii (`overflow-x-auto` z ukrytym scrollbarem):

| Element | Zachowanie |
|---|---|
| **„Sortuj"** *(dropdown)* | `PillDropdown` (`components/ui/FilterPill.tsx`), single-select, aplikuje się **natychmiast** po kliknięciu opcji (nie przez szkic modala): Najbliższy termin *(domyślnie)* / **Najbliżej mnie** (pyta o lokalizację od razu, pokazuje „Szukam Cię…" w trakcie) / Najwięcej wolnych miejsc |
| **„Filtry"** *(przycisk → modal)* | otwiera `FilterSheet`: suwaki Kiedy / Odległość + stepper Wolne miejsca. Filtr **Cena zdjęty 2026-09-14** (zgłoszone wprost) — pytał o górny limit w złotych, a mecze w Bojo są albo za darmo, albo za kilkanaście złotych od osoby; suwak 0–100 zł rozstrzygał wybór, którego nikt nie ma. `filterByMaxPrice()` usunięte z `lib/eventFilters.ts` razem z nim, żeby nie zostało martwym helperem |
| **Sport** | mieszka w arkuszu filtrów (nie w pasku), multi-select, źródło `FOCUS_SPORTS` (4 opcje); „piłka nożna" łapie też `futsal`. Pigułką jest `components/ui/SportChip.tsx`: **sama ikona, kwadrat 44×44 px, podpis POD rzędem** (`multiLabel()`). Od 2026-09-14 nie ma piątej ikony „Wszystkie" — brak wyboru znaczy wszystkie i tak mówi podpis. Ten sam komponent stoi w arkuszu na `/mapa` i w oknie alertu, patrz niżej |
Toggle'i „Wolne miejsca" i „Za darmo" w pasku **nie ma** — `onlyFreeSpots`/`onlyNoCost`
były martwym stanem (żadna kontrolka ich nie ustawiała, wisiały na `false`) i odeszły
2026-09-14 razem z filtrem ceny.

**Kontrolki w modalu** (`components/ui/RangeSlider.tsx` — jeden generyczny suwak,
etykieta wartości nad nim, opisy skrajów pod spodem; reużywany też w trybie gier na
`/mapa`). Przy suwakach skrajna prawa pozycja = brak ograniczenia:

| Kontrolka | Zakres | Domyślnie |
|---|---|---|
| Kiedy *(cztery przyciski w jednej linii)* | Dzisiaj / 3 dni / Tydzień / Termin *(kalendarz „do kiedy")* | brak wyboru = Wszystkie terminy |
| Odległość *(suwak)* | skala `PROMIENIE_SUWAK_KM`, 1–100 km | Bez limitu |
| Wolne miejsca *(stepper)* | 0–99, krok 1 | **1** |

**„Wolne miejsca" to stepper − / +, nie suwak — od 2026-09-14, zgłoszone wprost.**
Suwak jest dobry, gdy człowiek szuka progu i widzi cały zakres naraz (odległość, data).
Tu pytanie brzmi „ilu nas idzie" — odpowiedź to zwykle 1, 2 albo 4, a trafienie palcem
w konkretną liczbę na suwaku przez cały ekran jest trudniejsze niż dwa dotknięcia „+".
Górna granica poszła z 14 (skład 7v7) na 99: nie ma powodu odcinać pytania „szukamy
miejsca dla ośmiu" na większych meczach. Komponent: `components/ui/Stepper.tsx`.

**Domyślna wartość to 1, nie 0 — i to ZMIENIA, co widać bez ruszania filtrów.**
`filterByMinFreeSpots(rows, 1)` odsiewa komplety, więc wyszukiwarka domyślnie pokazuje
mecze, do których da się wejść. To jest stanowisko aplikacji, nie filtr nałożony przez
człowieka — dlatego `liczbaFiltrow` liczy tę pozycję dopiero przy ODCHYLENIU od jedynki
(plakietka ma mówić „coś ustawiłeś", nie „aplikacja ma domyślne ustawienia"), a pusta
lista meczów mówi o tym wprost i daje odsyłacz **„Zobacz też mecze z kompletem"**
(`setGamesMinFreeSpots(0)`). Bez tego odsyłacza byłby to filtr, który działa, a którego
nie widać — czyli ta sama cisza co przy filtrze, który nie działa, tylko odwrócona.
Pilnuje tego `szukaj-domyslnie-mecze.klikalnosc.spec.ts`: mecz 10/10 ma NIE wejść na listę.

**„Kiedy" to cztery przyciski w JEDNEJ linii, nie suwak — od 2026-09-14, zgłoszone
wprost.** Suwak miał pięć pozycji i kazał szukać wartości ruchem, zamiast pokazać
wszystkie naraz. Dawne „Jutro" było przy tym najwęższą możliwą odpowiedzią — wykluczało
DZISIAJ, czyli mecz za dwie godziny — a „Ten miesiąc" pod koniec miesiąca znaczyło co
innego niż na jego początku. Zastąpiły je: **Dzisiaj**, **3 dni** (licząc z dzisiejszym:
„w ciągu trzech dni" znaczy dziś, jutro i pojutrze), **Tydzień** (`isSameWeek`,
`weekStartsOn: 1`) i **Termin** — ten odsłania `<input type="date">` z `min` na jutrze
i filtruje „do tego dnia WŁĄCZNIE".

Piątego przycisku „Wszystko" nie ma: **brak wyboru znaczy wszystkie terminy**, a
dotknięcie wybranego odznacza go i wraca do tego stanu — ta sama zasada co przy ikonach
sportów, z tym samym podpisem pod rzędem (`etykietaKiedy()`), bo skróty „3 dni"
i „Termin" muszą się gdzieś rozwinąć w zdanie. Bez tego odznaczania brak „Wszystko" byłby
pułapką: dałoby się zawęzić, ale nie cofnąć.

Wartość jest **jednym stringiem**, także dla własnego terminu (`do:2026-09-30`) —
wchodzi do adresu, porównuje się przez `===` i nie wymaga drugiego pola, które mogłoby
się z nim rozjechać. Zepsuta data w tej wartości zachowuje się jak „wszystkie terminy",
nie jak „nic nie pasuje": filtr siedzi w adresie, więc kiedyś trafi tam śmieć, a pusta
lista bez powodu jest gorsza niż filtr, który w takiej chwili nic nie zawęża.
Komponent: `components/ui/WyborKiedy.tsx`, ten sam w obu arkuszach **i w oknie alertu**
(patrz niżej).

**Modal filtrów działa na szkicu, nie na żywym stanie** (styl Booking: wybierz kilka
rzeczy, potem zatwierdź). Otwarcie kopiuje bieżące `dateFilter`/`radiusKm`/
`minFreeSpots` do stanu szkicu; dotykanie kontrolek zmienia wyłącznie szkic. Przycisk zatwierdzenia pokazuje na żywo `Pokaż N meczów` i dopiero jego kliknięcie
commituje szkic do prawdziwego stanu — jeśli suwak Odległości jest ustawiony i pozycja
użytkownika jeszcze nie jest znana, pyta wtedy raz o zgodę na lokalizację (przy odmowie
promień wraca do wyłączonego). „Sortuj" ma **własny**, niezależny geo-trigger (patrz
tabela wyżej) — nie czeka na zatwierdzenie modala. „Wyczyść" resetuje szkic bez
zamykania modala (i przy okazji resetuje `sortBy` do „Najbliższy termin" — wcześniej
zostawał); zamknięcie przez tło/X/Escape odrzuca szkic bez dotykania prawdziwych filtrów.

**Licznik wyników nad listą usunięty** — zostaje tylko link „Wyczyść filtry", widoczny
wyłącznie gdy jest co czyścić.

| Element | Zachowanie |
|---|---|
| Szukanie | po tytule, sporcie, boisku i **dzielnicy**, przez `foldText` — „pilka" znajduje „piłka" |
| Sekcje dzienne | Dzisiaj / Jutro / W tym tygodniu / Później — **tylko** przy sortowaniu po terminie |
| Stronicowanie | 20 pozycji + „Pokaż więcej"; licznik resetuje się przy zmianie filtrów |

Sekcje dzienne wyłączają się przy sortowaniu po odległości i po liczbie miejsc: dwa
porządki naraz („po czasie" w nagłówkach, „po dystansie" w treści) wprowadzałyby w błąd.

Logika filtrowania, grupowania, sortowania, promienia i minimalnych wolnych miejsc
(`filterByRadius`, `filterByMinFreeSpots`) żyje w
`lib/eventFilters.ts` — w komponencie nie dałoby się jej przetestować. Ten sam plik
eksportuje `multiLabel`/`toggleInArray` (etykieta dropdownu multi-select, przełącznik
wartości w tablicy) — reużywane przez sportowy dropdown na `/wydarzenia` **i** na
`/mapa` w trybie gier.

**Modal filtrów** (`components/ui/FilterSheet.tsx`) jest wspólny z mapą boisk
(`VenueExplorer.tsx`) — jedna powłoka (portal do `<body>`, bottom sheet na mobile,
wyśrodkowana karta od `md:`), różna wyłącznie treść sekcji. **Pigułki filtrów**
(`components/ui/FilterPill.tsx`: `PillDropdown`, `TogglePill`) też są wspólne z mapą.

### Filtry listy meczów w adresie strony — od 2026-09-15

Przegląd powiadomień zgłosił dwa błędy, które okazały się JEDNYM brakiem: stan
filtrów na `/wydarzenia` żył wyłącznie w pamięci komponentu.

| Zgłoszenie | Objaw |
|---|---|
| „Kliknięcie «Powiadom mnie» gubi wszystko" *(krytyczny)* | wylogowany szedł na `/logowanie?next=%2Fwydarzenia` i wracał na GOŁĄ listę — bez filtrów i bez powodu, dla którego tam kliknął |
| „Filtry nie przeżywają odświeżenia ani powrotu" *(wysoki)* | nie dało się wysłać komuś linku do „piłka, dzisiaj, do 5 km" |

`lib/filtryListy.ts` (`filtryZAdresu()` / `filtryDoAdresu()`) tłumaczy filtry na
parametry i z powrotem. **Nazwy są CELOWO te same co na `/mapa`** (`sport`
powtarzalny, `km`) — jeden adres nie ma prawa opisywać dwóch różnych rzeczy.
Dochodzą `kiedy`, `miejsca`, `sort`, `q`.

Dwie zasady, obie z asercjami w `filtryListy.test.ts`:

- **Zapisujemy tylko odchylenia od domyślnych.** Adres z kompletem parametrów
  przy nietkniętych filtrach byłby nie do wysłania komukolwiek, a przy okazji
  zamrażałby wartości domyślne w linkach na zawsze.
- **Śmieć w parametrze wraca do wartości domyślnej, nigdy do pustej listy.**
  Adres trafia do ludzi i do wyszukiwarek; obcięty link nie ma prawa pokazać
  „brak meczów" zamiast listy. Dotyczy to zwłaszcza `miejsca`: zero znaczy
  „pokaż też komplety" i nie może wziąć się z literówki.

**`window.location.search`, NIE `useSearchParams()`.** `/wydarzenia` jest trasą
prerenderowaną (`○` w wyniku builda), a ten hook wymusza na takiej trasie
bail-out do CSR i wywraca build produkcyjny — pułapka opisana w AGENTS.md.
Odczyt po zamontowaniu omija ją w całości i nie wymaga `<Suspense>` wokół całej
listy. Zapis idzie przez `history.replaceState`, nie `router.replace`: filtry
zmieniają się przy każdym dotknięciu suwaka, a nawigacja Next.js zasypałaby
historię, przez co systemowe „wstecz" cofałoby po jednym kliknięciu filtra.

**Zamiar założenia alertu przeżywa logowanie** (`logowanieDlaAlertu()` /
`zamiarAlertuZAdresu()` w `lib/alerts.ts`). `next` niesie pełny adres z filtrami
plus znacznik `alert=1`, a ekran po powrocie otwiera okno sam i **zdejmuje
znacznik z adresu** — bez tego odświeżenie albo „wstecz" otwierałyby okno
w kółko. Dotyczy obu ekranów: `/mapa` trzymało filtry w adresie od dawna, ale
stare przekierowanie na `/logowanie?next=%2Fmapa` i tak je wyrzucało.

### Czwarte wejście: strona obiektu — od 2026-09-21

`/boisko/[id]`, w pustym stanie sekcji „Nadchodzące mecze". Powód jest liczbowy, nie
estetyczny: **980 z 1000 stron zbierających wyświetlenia w Search Console to
`/boisko/*`**, a trzy dotychczasowe wejścia stoją za wyszukiwarką w aplikacji
(`/wydarzenia`, `/mapa`) albo za logowaniem (`/profil`) — czyli nie tam, gdzie ląduje
ruch z Google.

Stan pusty brzmiał wcześniej „Brak nadchodzących meczów na tym boisku." i był ślepym
zaułkiem. Dziś mówi „Nikt jeszcze nie wystawił tu meczu." i daje akcję pasującą do
intencji, z jaką ten człowiek przyszedł: pytał o **to boisko**, a nie o to, żeby wziąć
na siebie organizację meczu.

**Sporty przechodzą przez filtr `FOCUS_SPORTS`** (`domyslneZObiektu()` w `lib/alerts.ts`,
test `src/__tests__/alertZObiektu.test.ts`). `field.sport` przychodzi z importu OSM
i niesie też `wielofunkcyjne`, `inne` i `piłka ręczna` — wartości, których okno alertu
nie ma na żadnym chipie. Podane jako `defaultSports` dałyby zaznaczenie niewidoczne
i niemożliwe do odznaczenia, a zapisany alert łapałby co innego, niż człowiek widzi.
Pusta tablica znaczy „dowolny sport" i jest tu poprawnym wynikiem.

Promień startuje z 5 km, nie z domyślnych 15: człowiek na stronie konkretnego boiska
pyta o jego okolicę, nie o swoje miasto. Podpis alertu niesie nazwę obiektu, żeby dało
się go rozpoznać na liście w profilu.

Przy okazji pod „Zorganizuj tutaj" stanęło zdanie mówiące, co ten przycisk robi
(„zakładasz mecz i wysyłasz ekipie jeden link, gracze zapisują się bez zakładania
konta"). Przycisk sam w sobie czytał się jak zobowiązanie do wynajęcia obiektu, a odbiorcą
jest ktoś, kto wszedł z zapytania o nazwę boiska i nie wie, czym Bojo jest.

**Ekran logowania mówi, po co ktoś tu trafił** — `?powod=alert` wybiera zdanie
z `POWODY` w `AuthForm`. Wcześniej witał ogólnym „wejdź na swoje konto, żeby
grać i organizować mecze", czyli odpowiedzią na pytanie, którego nie zadał.
Świadomie jedno pole, nie słownik wszystkich możliwych powodów: nieznana wartość
wraca do zdania ogólnego, więc literówka w adresie niczego nie psuje.

Pilnuje tego `filtry-w-adresie.klikalnosc.spec.ts` — trzy scenariusze: adres
zmienia się pod palcem i przeżywa odświeżenie, adres przyniesiony z zewnątrz
ustawia filtry, a wylogowany klikający „Powiadom mnie" niesie na logowanie
i filtry, i powód.

**Właścicielem adresu jest JEDEN egzemplarz listy — `zarzadzaAdresem`.**
`EventsListView` renderuje się także jako **tło ekranu logowania**
(`components/auth/LoginBackdrop.tsx`), więc efekt synchronizujący filtry
przepisywał adres `/logowanie` i zjadał jego własne parametry: `mode=rejestracja`
(przycisk „Dołącz" w pasku przestawał otwierać zakładanie konta), a także `next`
i `powod` — czyli całą drogę powrotną po zalogowaniu, w tym świeżo dodany zamiar
alertu. Prop `zarzadzaAdresem` bramkuje oba efekty (odczyt i zapis) i jest
**domyślnie WYŁĄCZONY**: pomyłka w tę stronę kosztuje utratę funkcji na jednym
ekranie, a w drugą — psuje logowanie. Włącza go wyłącznie `EventsListClient`.
To ta sama granica, którą ten komponent rysuje już przy znaczniku „widziano
listę": tło ekranu logowania nie jest wizytą na liście i nie jest jej adresem.

Warte zapamiętania, bo mówi coś o narzędziach: **złapały to zrzuty ekranu, nie
scenariusz zachowania.** `rejestracja-formularz` pokazał formularz LOGOWANIA —
a zadanie ze zrzutami z założenia „nigdy nie świeci na czerwono" i czyta się
jak informacja o wyglądzie. Własny scenariusz alertu przechodził, bo czytał
adres ZANIM efekt tła zdążył go przepisać; wyścig, na którym nie wolno opierać
asercji. Stałą bramką jest dziś `logowanie-adres-nietkniety.klikalnosc.spec.ts`:
sprawdza `?mode=rejestracja` oraz parę `next`+`powod`, każdorazowo po odczekaniu
na zamontowanie tła.

**Dopełniacz „meczów", nie „meczy".** Obie formy są w słownikach, „meczów" jest
dominująca — a mieszanie ich w jednej aplikacji czyta się jak literówka.
Ujednolicone we wszystkich czterech miejscach wołających `plural()`.

### Jeden alert łapie WIELE SPORTÓW — od 2026-09-15 (migracja `152`)

Zgłoszone wprost: „powinna być opcja wybrania wielu sportów na raz". Alert trzymał
dokładnie jeden sport (`game_alerts.sport`) albo żaden, więc kto gra w piłkę
i w siatkówkę, miał dwie drogi i obie złe: **„dowolny sport"** — i dostawał też
koszykówkę oraz tenisa, których nie szuka, albo **dwa osobne alerty** — i listę, która
rośnie z powodu niebędącego powodem. To drugie jest gorsze, niż wygląda: alerty nie
deduplikują się po użytkowniku, więc dwa wpisy to dwa maile, gdy oba trafią.

Migracja `152` dokłada `sports text[]`; **pusta tablica znaczy dokładnie to, co dawniej
`sport IS NULL`** — dowolny sport. Dzięki temu okno nadal nie potrzebuje piątej ikony
„Wszystkie": brak wyboru JEST wyborem, a podpis pod ikonami nazywa go po imieniu.

**Stara kolumna `sport` zostaje wypełniona, gdy sport jest dokładnie jeden** — i nie jest
to zgodność „na wszelki wypadek". Funkcja brzegowa `notify-game-alert` **wdraża się
osobno od migracji** (AGENTS.md: jedno i drugie uruchamia człowiek, w dowolnej
kolejności), więc przez chwilę baza może być nowa, a funkcja stara. Bez tego zapisu alert
po edycji przestałby wyłapywać cokolwiek do czasu wdrożenia funkcji — **cicho**, bo nikt
nie dostaje błędu o mailu, który nie przyszedł. Przy wielu sportach nie ma czego tam
wpisać, więc stara funkcja potraktuje taki alert jak „dowolny": za szeroko, ale nie za
wąsko. To jest właściwa strona pomyłki. Pilnuje tego `CHECK alert_sport_w_tablicy`.

Porównanie sportów to **ZBIÓR, nie lista** (`znajdzPodobnyAlert`): „piłka, siatkówka"
i „siatkówka, piłka" to ten sam alert, bo kolejność bierze się wyłącznie z tego, co ktoś
dotknął pierwsze. Nadzbiór to już inny alert — łapie więcej. `nazwaSportow()` wymienia
dwa sporty po imieniu, a przy trzech i więcej urywa się liczbą („Piłka nożna i 2 inne"):
pełna lista rozpycha wiersz na telefonie, a przy czterech z pięciu przestaje cokolwiek
znaczyć. Testy: `wieleAlertow.test.ts`, `alertZFiltrow.test.tsx`.

**Pole daty wystawało poza kartę na iOS.** Safari nadaje `input[type=date]` własną
szerokość wewnętrzną z `-webkit-appearance` i traktuje ją jak minimalną, więc `w-full`
jej nie przycina. Naprawia `appearance-none` + `min-w-0` w `WyborKiedy.tsx`. Poprawka
zostaje mimo że sekcja „Jak długo powiadamiać" zeszła z okna alertu tego samego dnia:
`WyborKiedy` stoi dalej w arkuszach filtrów listy i mapy, a wada dotyczy każdego
natywnego pola daty w tej apce, nie tylko tamtego jednego.

### Wiele alertów na konto i ich dom w profilu — od 2026-09-15

**Konto miało JEDEN alert, a każde wejście mówiło „dodaj".** `saveAlert()`
zaczynało od `update({ is_active: false })` na wszystkich alertach użytkownika
i dopiero potem wstawiało nowy. Kto miał alert na piłkę we Wrocławiu i założył
drugi na siatkówkę w Poznaniu, tracił pierwszy — po cichu, bez ostrzeżenia
i bez cofnięcia.

**Schemat umiał wiele alertów od zawsze.** `game_alerts` nie ma unikalności na
`user_id`, `notifications.alert_id` (migracja `025`) wskazuje KONKRETNY alert,
a `notify-game-alert` filtruje wszystkie aktywne wiersze i nie deduplikuje po
użytkowniku. Limit siedział w jednej linijce klienta — jego zdjęcie **nie
wymagało migracji**.

| Funkcja w `lib/alerts.ts` | Co robi |
|---|---|
| `getMojeAlerty()` | wszystkie alerty, TAKŻE wyłączone — lista w profilu ma je pokazać, żeby dało się je włączyć z powrotem |
| `maAktywnyAlert(alerty)` | czy jest choć jeden działający — do ikony w pasku `/mapa` |
| `saveAlert()` | **już nie gasi poprzednich**; pilnuje tego `wieleAlertow.test.ts` |
| `zaktualizujAlert(id, …)` | edycja TEGO SAMEGO wiersza — `id` wskazuje `notifications.alert_id`, a `wylacz_token` siedzi w już wysłanych mailach i musi dalej działać |
| `ustawAktywnoscAlertu(id, …)` | włącz/wyłącz bez kasowania, przez `zaktualizujJedenWiersz()` |
| `nazwaAlertu()` / `opisAlertu()` | podpis wiersza składany z treści |
| `znajdzPodobnyAlert()` | wykrycie bliźniaka, patrz niżej |

**ALERTY MAJĄ DOM: `/profil#alerty`** (`components/profil/MojeAlerty.tsx`),
trzecia karta obok pusha i poczty. Do tej pory alert nie istniał w żadnych
ustawieniach — żeby go wyłączyć, trzeba było wejść do WYSZUKIWARKI MECZÓW
i natknąć się na jedno z wejść. Odkąd alert jest domyślnie bezterminowy
(migracja `149`), to przestało być niedogodnością, a zaczęło być tą samą drogą
do „Zgłoś spam", przed którą broni się `UstawieniaMaili` obok.

Karta jest **rozwinięta od razu**, w kontrze do `UstawieniaMaili`: tamta chowa
listę dwudziestu kilku rodzajów, których nikt nie przegląda bez powodu, a tu
wierszy jest tyle, ile ktoś sam założył — i sama ich liczba jest odpowiedzią na
pytanie, z którym się tu przychodzi. Wiersz niesie emoji sportu, nazwę
(`nazwaAlertu()`), opis (`opisAlertu()`), kosz i przełącznik. **Wyłączenie
zostawia wiersz** — to samo, co robi link „nie chcę więcej" z maila, tylko
z drugiej strony.

**BLIŹNIAK — pytanie przy zapisie, nie cicha zgoda.** `notify-game-alert` nie
deduplikuje po użytkowniku, więc dwa bliźniacze alerty to dwa maile o jednym
meczu. Przy jednym slocie problem nie istniał; przy wielu powstaje przy trzecim
nieuważnym dotknięciu „Powiadom o takich meczach". `znajdzPodobnyAlert()`
uznaje za bliźniaka ten sam sport w punkcie odległym o mniej niż **połowę
mniejszego z dwóch promieni** — przy 25 km trzy kilometry to to samo miejsce,
przy 2 km już nie. Okno pyta wtedy w miejscu przycisku zapisu („Zostaw ten,
który mam" / „Mimo to dodaj drugi"), a nie drugim oknem nad oknem.

**Wejścia: dwa na ekran, nie trzy-cztery w kilku wyglądach.**

| Gdzie | Co |
|---|---|
| pusty stan listy meczów (`/mapa`, `/wydarzenia`) | moment odkrycia — „Powiadom mnie, gdy się pojawi" |
| arkusz filtrów (oba ekrany) | JEDEN cichy wiersz „Powiadom mnie o takich meczach" |
| pigułka nad listą (`/mapa`) | skrót dla kogoś, kto już wie, czego szuka |

Trzy warianty wyglądu w arkuszu (osobny dla „mam alert", dla „0 wyników" i dla
reszty) odeszły: powstały, gdy alert był jeden i arkusz musiał mówić, w którym
jest stanie. **Goły dzwonek z paska `/wydarzenia` też odszedł** — sama ikona nie
mówi, co zrobi dotknięcie, a stała w jednym rzędzie z DRUGIM dzwonkiem
(powiadomienia w `MobileIdentityRow`). `/wydarzenia` świadomie **nie** dostaje
w zamian pigułki: na `/mapa` lista siedzi w kontenerze o ustalonej wysokości,
więc nakładka ma od czego mierzyć dół, a tu strona przewija się w całości
i pigułka musiałaby być `fixed` przez cały czas przewijania kilkudziesięciu
kart. Zapytanie o alerty na tym ekranie zniknęło razem z dzwonkiem.

Napis na pigułce **nie** zmienia się na „masz już alert", choć ikona tak: odkąd
alertów może być wiele, „mam alert" nie znaczy już „mam alert NA TAKIE mecze",
a przycisk zawsze robi to samo. O bliźniaka pyta dopiero okno przy zapisie, bo
dopiero ono zna komplet wypełnionych pól.

**`components/home/NearbyGames.tsx` USUNIĘTY** — martwy od miesięcy (nic go nie
importowało), a niósł dwa kolejne wejścia i trzeci wariant copy, który ktoś
kiedyś wziąłby za żywy.

### Alert o nowym meczu w okolicy — od 2026-09-12

Pusta lista meczów (`sorted.length === 0`) pokazuje duży przycisk **„Powiadom mnie, gdy
się pojawi"**. Filtry są w tym momencie gotową odpowiedzią na pytanie „czego szukasz",
a człowiek właśnie usłyszał „nie ma".

**Od 2026-09-12 to NIE jest już jedyne wejście** (decyzja właściciela). Poprzednia wersja
tej sekcji uzasadniała, że jedyne wejście w pustym stanie jest „świadomie jedyne" —
argument się nie obronił: chęć dowiedzenia się o nowych meczach nie przychodzi do głowy
wyłącznie po zobaczeniu pustki. Wejścia są dziś trzy:

| Gdzie | Jak wygląda |
|---|---|
| **Dzwonek w pasku** nad listą, obok ikon mapy i filtrów | wypełniony `primary-700` = alert włączony, obrys = wyłączony. Ta sama geometria co plakietka aktywnych filtrów obok, więc kształt mówi „stan", nie „nowe zdarzenie" |
| **Dół arkusza filtrów** | przy niezerowym podglądzie cichy wiersz „Powiadom mnie o nowych takich meczach"; **przy `Pokaż 0 meczy` pełny przycisk** z nagłówkiem „Nic nie pasuje do tych filtrów" |
| **Pusty stan listy** | duży przycisk, jak dotąd |
| **Arkusz filtrów `/mapa` w trybie gier** | to samo co w arkuszu `/wydarzenia` (od 2026-09-13) — tryb gier zadaje dokładnie to samo pytanie „gdzie i w co chcę zagrać" |
| **Podpisany przycisk nad listą meczów na `/mapa`** | od 2026-09-14 — do tej pory na mapie wejście siedziało WYŁĄCZNIE w środku arkusza filtrów, więc żeby dowiedzieć się, że Bojo w ogóle umie dać znać o nowym meczu, trzeba było najpierw otworzyć filtry. Szczegóły niżej |

**Na `/mapa` to NIE jest dzwonek, tylko podpisany przycisk nakładający się na listę** —
zmiana z tego samego dnia, zgłoszona wprost („dzwonek nie ma tak być"). Dzwonek w pasku
przegrał z trzech powodów naraz: sama ikona nie mówi, co się stanie po dotknięciu; stał
w jednym rzędzie z DRUGIM dzwonkiem (powiadomienia, wiersz tożsamości wyżej), który
znaczy coś zupełnie innego; i zjadał 52 px w pasku, przez który ten łamał się na
telefonie na dwa wiersze. Dziś jest to pigułka `absolute bottom-0` nad listą (kontener
`pointer-events-none`, przycisk `pointer-events-auto`, odstęp od dołu liczony
`calc(var(--bottom-nav-h) + 0.75rem)`, więc w sidebarze desktopu siada przy dolnej
krawędzi). Napis idzie za filtrami, bo alert naprawdę je przejmuje (`domyslneZFiltrow`):
**„Powiadom o takich meczach"** przy ustawionych filtrach, **„Powiadom o nowych meczach"**
przy pustych, **„Damy znać o nowym meczu"** (biała, z `BellRing`), gdy alert już jest.

### Alert: dwa czasy, kanały i wyłącznik z maila — od 2026-09-14 (migracja `149`)

**ALERT JEST DOMYŚLNIE BEZTERMINOWY** (decyzja właściciela). Ma to jeden warunek, bez
którego zamienia się w spam: musi dać się wyłączyć **z samej wiadomości, bez
logowania**. Mail czyta się w skrzynce, często na innym urządzeniu i długo po założeniu
alertu — „wejdź do aplikacji i znajdź okno alertu" nie jest wtedy żadnym wyjściem, tylko
wyjaśnieniem, dlaczego ktoś oznaczy wiadomość jako spam. Kosztuje to wtedy cały kanał,
nie jeden alert.

Stąd `game_alerts.wylacz_token` i publiczna trasa **`/alert/wylacz/[token]`**. Strona
wyłącza alert OD RAZU po wejściu, bez pytania „na pewno?" — kto kliknął „nie chcę więcej
takich wiadomości", już odpowiedział, a operacja jest odwracalna jednym kliknięciem
w aplikacji. Wyłączenie leci przez `wylacz_alert_tokenem()` (`SECURITY DEFINER`), nie
przez politykę RLS dla `anon`: polityka otworzyłaby całą tabelę na `UPDATE`, a potrzebna
jest dokładnie jedna operacja. Asercje w `supabase/test/rls.sql` pilnują, że tokenem nie
da się ani przeczytać cudzego alertu, ani nic w nim nadpisać, i że drugie kliknięcie
w ten sam link jest nieszkodliwe.

**DWA RÓŻNE „KIEDY" — dziś w oknie został JEDEN.** Migracja `149` dołożyła alertowi
porę dnia meczu (`godzina_od`/`godzina_do`) obok dni tygodnia, czyli drugi wymiar
„kiedy ma być MECZ", osobny od „jak długo ma żyć ALERT" (`expires_at`). Rozdzielenie ich
nazwą sekcji było słuszne, ale samo pytanie wypadło z okna tego samego dnia — patrz
sekcję niżej. W bazie i w funkcji brzegowej obie kolumny zostają nietknięte.

### Okno alertu — co z niego wypadło i co MUSIAŁO wrócić (2026-09-14)

Zgłoszone wprost: *„jak klikam «powiadom mnie o takich meczach», to filtry już są,
zostaje tylko kwestia czy mailowo, czy SMS, czy notyfikacja i w jakim czasie. Resztę
wywal, w sensie filtry."* Okno pytało wtedy o sport, miejsce, promień, dni tygodnia
i porę dnia — czyli w dużej mierze o to samo, co człowiek przed chwilą ustawił
w filtrach, tyle że drugi raz i w innych kontrolkach.

Wycięte zostało wszystko. **Pół dnia później wróciły sport, miejsce i promień** —
zgłoszenie brzmiało: *„nie da się lokalizacji wskazać. Popraw całe to okno, bo w nim
brakuje filtrów akurat."*

**Dlaczego pierwsza wersja była błędna.** Rozumowanie „wejście prowadzi z wyników
filtrów, więc punkt już jest" pomija jeden przypadek: alert da się otworzyć, ZANIM
cokolwiek zostało w filtrach ustawione. Zostawała wtedy lokalizacja urządzenia — a ta
w przeglądarce wbudowanej w inną aplikację (zgłoszone ze zrzutu z GitHuba) bywa po
prostu zablokowana. Okno kończyło się ślepo: „nie wiemy, gdzie szukać", przycisk, który
nic nie daje, i wyszarzony zapis.

Wniosek jest ogólniejszy niż ten jeden ekran i wart zapamiętania:
**wartość z innego ekranu może być WYPEŁNIENIEM pola, ale nie może być jedynym sposobem
jego ustawienia.** Pole miejscowości przyjmuje nazwę albo kod pocztowy z klawiatury
i działa wszędzie; pinezka w nim jest skrótem, nie jedyną drogą.

| Sekcja | Co robi |
|---|---|
| **Sport** | `SportChip`, ten sam co w arkuszu filtrów i tak samo WIELOKROTNY (migracja `152`) — dotknięcie dokłada sport albo go zdejmuje. Pusty wybór = dowolny sport, dzięki czemu nie trzeba piątej ikony „Wszystkie" |
| **Gdzie** *(wymagane)* | `WyborMiejscowosci` — pole na nazwę/kod pocztowy z pinezką obok, a po wybraniu suwak promienia po wspólnej skali `PROMIENIE_SUWAK_KM`. Pod pustym polem sześć przycisków `POPULARNE_MIASTA` (tylko tu, prop `popularneMiasta`; w filtrach ich nie ma) |
| **Czym dać znać** | dzwonek (zawsze) / mail (`kanal_email`) / push (stan + włącznik) / SMS do gościa bez konta (`224`, domyślnie wyłączony w bazie) |

Wartości z filtrów (`domyslneZFiltrow`) nadal **wypełniają** trzy pierwsze pola przy
otwarciu — więc kto przyszedł z ustawionych filtrów, sprawdza je wzrokiem zamiast
wpisywać od nowa. Pilnuje tego `alertZFiltrow.test.tsx`: osobna asercja sprawdza, że
okno w ogóle MA `WyborMiejscowosci`, a nie sam przycisk lokalizacji.

#### Po zapisie: ekran „Alert uruchomiony” — od 2026-12-28

Okno zamienia się w ekran potwierdzenia z zapisanymi wartościami (sport, miejsce
z promieniem, kanały) i zostaje, dopóki człowiek go nie zamknie. Wcześniej był to pasek
w stopce znikający po 2,2 s, a przy zakładaniu alertu z profilu nie pokazywał się wcale,
bo `onSaved` zamykał okno. **`onSaved` nie może zamykać okna**; do odświeżenia listy po
usunięciu służy `onDeleted`. „Edytuj” wraca do formularza i aktualizuje TEN SAM wiersz,
„Usuń” kasuje alert, a link prowadzi do `/profil#alerty`, gdzie wiersz ustawień rozwija
się sam. Po edycji nagłówek brzmi „Zmiany zapisane”. Test: `alertPotwierdzenie.test.tsx`.

#### Okno alertu nie ma ŻADNEGO wymiaru czasu — domknięte 2026-09-15

Wymiary czasu odpadały z tego okna w dwóch ruchach i z tego samego powodu.

**14 września: dni tygodnia i pora dnia.** Te dwa były pytaniem o termin zadanym drugi
raz, obok „Kiedy" w filtrach, i nikt nie wiedział, które z nich czyta.

**15 września: czas życia alertu** („Jak długo powiadamiać": Dzisiaj / 3 dni / Tydzień /
Termin). Zgłoszone wprost — *„usuń ograniczenie czasowe w alercie, większa prostota plus
słabe do zrozumienia"*. Ten sam rząd przycisków stoi piętro wyżej, w filtrach, i znaczy
tam **„mecze w tym oknie"**, a w oknie alertu znaczył **„tak długo powiadamiaj"**. Ten
sam kształt dla dwóch różnych pytań okazał się kosztem, nie oszczędnością: żeby
przeczytać go poprawnie, trzeba było pamiętać, w którym oknie się stoi — a okno alertu
otwiera się wprost z arkusza filtrów, czyli oba są w głowie naraz.

**Alert jest dziś zawsze bezterminowy i gaśnie na żądanie**: linkiem z każdej wiadomości
(`wylacz_token`, bez logowania) albo przełącznikiem przy wierszu w profilu. To prostsza
odpowiedź na to samo pytanie — zamiast zgadywać z góry, jak długo będzie się chciało
dostawać wiadomości, przestaje się je dostawać wtedy, gdy przestają być potrzebne.

Kolumny `days_of_week`, `godzina_od`/`godzina_do` i `expires_at` (migracja `149`) zostają
w bazie i w funkcji brzegowej **nietknięte** — okno zapisuje odpowiednio `[]`, `NULL`
i `NULL`. Stary wiersz z ustawioną datą dalej wygasa, a `opisAlertu()` dalej mówi o tym
prawdę; dopiero jego EDYCJA zeruje datę, bo termin, którego nie widać i nie da się
zmienić, jest gorszy niż brak terminu. Razem z sekcją poszły cztery przeliczniki
z `lib/alerts.ts` (`koniecDnia`, `najwczesniejszyKoniec`, `wygasaZKiedy`,
`kiedyZWygasniecia`) — `alertKoniec.test.ts` skanuje dziś ŹRÓDŁO okna i pilnuje, żeby
żaden z nich nie wrócił bocznymi drzwiami.

Gdyby wymiar czasu kiedyś wrócił, wróci jako część FILTRÓW, wspólna dla listy i alertu,
a nie jako druga, osobna kopia pytania o termin.

**Bez wskazanego miejsca alertu nie da się zapisać — i jest to NAPISANE.** Zgłoszone
wprost: „użytkownik nie wie, dlaczego nie może dodać alertu, jak nie wybierze miasta".
Przycisk był po prostu wyszarzony, a wyszarzony przycisk bez powodu czyta się jak
zepsuta aplikacja, nie jak brakujące pole — zwłaszcza że brakujące pole jest wtedy o pół
ekranu wyżej. Powód jest prawdziwy, nie formalny: alert dopasowuje mecze po ODLEGŁOŚCI
od punktu (`lat`/`lng` + `radius_km`), więc bez punktu nie ma od czego liczyć promienia.
Dziś nagłówek sekcji mówi „Gdzie *(wymagane)*", a nad wyszarzonym przyciskiem stoi
pomarańczowe „Wybierz najpierw miejsce ↑", czyli wskazówka dokładnie tam, gdzie człowiek
natrafia na przeszkodę. Sam atrybut `title` nie wystarcza — na telefonie nie ma czym
najechać.

**Trzyzdaniowy akapit pod pustym polem („alert wyłapuje mecze po odległości…") ZNIKNĄŁ
2026-09-15** na zgłoszenie „te napisy zbędne". Wyjaśniał mechanikę, zanim ktokolwiek
zdążył się o nią potknąć, i był trzecim miejscem mówiącym to samo co nagłówek sekcji
i wskaźnik nad przyciskiem. Wniosek ogólniejszy niż ten jeden akapit: **wyjaśnienie
należy do miejsca, w którym powstaje pytanie, i tylko do jednego takiego miejsca.**
Tą samą decyzją zeszła linijka „Wypełnione Twoimi filtrami — możesz tu wszystko zmienić,
nie ruszy to listy meczów": pola są widoczne i edytowalne, a nagłówek okna mówi „Nowy
alert", więc zdanie broniło przed pytaniem, którego nikt nie zadawał — za cenę miejsca
nad wszystkimi polami naraz.

Godziny idą **parami albo wcale** — pilnuje tego `CHECK` w migracji. Sama dolna granica
dałaby się obronić, ale wtedy dwa pola znaczą trzy różne rzeczy zależnie od tego, które
jest puste, a filtr, którego nie da się przeczytać na jeden rzut oka, jest gorszy niż
brak filtra.

**KANAŁY: JEDEN PRZEŁĄCZNIK, NIE TRZY.** Okno pokazuje trzy kanały, ale zapisuje wybór
tylko dla jednego — i to jest celowe:

- **dzwonek w aplikacji** — zawsze, bez przełącznika. To historia tego, co się wydarzyło,
  a nie kanał przerywający dzień (doktryna z `lib/ustawieniaPowiadomien.ts`). Od
  2026-09-15 ma **ten sam kształt co pozostałe kanały** (ramka, ikona, nazwa, podpis):
  wcześniej był płaskim szarym paskiem i czytał się jak komunikat systemu, a nie jak
  pozycja tej samej listy. Brak przełącznika mówi dziś podpis („zawsze włączony"),
  nie brak ramki — zgłoszone wprost jako „dzwonek powinien być spójny z resztą
  powiadomień",
- **push** — jedzie automatycznie z wiersza w `notifications` (wyzwalacz z migracji
  `102`), a wyłącza się w ustawieniach powiadomień, per typ. Okno alertu pokazuje tylko
  STAN (`stanPush()`) i, gdy się da, jedno kliknięcie włączenia; **drugiego przełącznika
  tu nie ma**, bo dwa miejsca na jedną rzecz rozjeżdżają się przy pierwszej zmianie,
- **mail** — jedyny realny wybór, kolumna `kanal_email`,
- **SMS** — tylko do gościa bez konta (`224`); do kont nie wysyłamy.

**ZNALEZIONE PRZY OKAZJI: `game_alert` nie był w żadnej z trzech list powiadomień.**
Typ wstawia funkcja brzegowa `notify-game-alert`, a `typyPowiadomien.test.ts` skanował
wyłącznie `supabase/migrations/*.sql` — więc przez rok alert lądował pod szarym dzwonkiem
z podpisem „Powiadomienie" i **nie dało się go wyłączyć na telefonie**. Dokładnie ta
klasa błędu, przed którą ostrzega komentarz w tym teście („ochrona, która wygląda jak
ochrona"), tylko w nowej postaci. Strażnik czyta teraz także `supabase/functions/**`,
a osobna asercja pilnuje, żeby ktoś nie zawęził go z powrotem do samych migracji.

**Okno alertu używa tych samych kontrolek co arkusz filtrów** (`WyborMiejscowosci`,
`SportChip`) — miało dotąd własny przycisk GPS, własne pole miasta i własny suwak
promienia, czyli trzy kopie rzeczy pytających o to samo. Promień chodzi po wspólnej
skali `PROMIENIE_SUWAK_KM`, a nie po dawnym, węższym zakresie 3–30 km: kto szukał
w promieniu 1 km, dostawał wcześniej alert na 3 km, czyli o czymś innym, niż prosił.

Wariant zerowy w arkuszu istnieje, bo **podgląd „Pokaż 0 meczy" JEST momentem, w którym
filtry nic nie wyszukały** — a dotąd trzeba było zamknąć arkusz i zobaczyć pusty stan, żeby
się o tym dowiedzieć. Blok stoi tuż nad stopką arkusza, czyli tam, gdzie i tak wędruje
wzrok sięgający po przycisk zatwierdzenia.

Przez trzy dni `/wydarzenia` pobierało stan alertu przy KAŻDYM wejściu zalogowanego, bo
dzwonek w pasku musiał wiedzieć, czy jest włączony. **Zapytanie odeszło razem z dzwonkiem
(2026-09-15)** — oba pozostałe wejścia wyglądają tak samo niezależnie od tego, ile alertów
ktoś ma. Wylogowany klika to samo i trafia na `/logowanie?next=/wydarzenia`
(`otworzAlert()` — jedno miejsce dla obu wejść). Okno alertu renderuje się
na poziomie całego widoku, nie w pustym stanie: `listContent` bywa w gałęzi ukrytej przez
CSS, a modal w takiej gałęzi nie miałby jak się pokazać. Wejście na stronie głównej
odeszło razem z `NearbyGames.tsx` (2026-09-15, martwy kod).

**Stan alertów nie zmienia już wyglądu tego przycisku** — od 2026-09-15 alertów może być
wiele, a „mam alert" nie znaczy „mam alert NA TO"; zarządza się nimi w profilu.

| Stan | Co widać |
|---|---|
| zalogowany | przycisk „Powiadom mnie, gdy się pojawi" → `AlertSetupDialog` |
| wylogowany | ten sam przycisk, prowadzi na `/logowanie?next=/wydarzenia` |

**Okno alertu otwiera się wypełnione filtrami** — `domyslneZFiltrow()` w `lib/alerts.ts`:
jeden wybrany sport przechodzi wprost, dwa i więcej dają „dowolny" (alert trzyma dokładnie
jeden sport, więc wybór za kogoś byłby zmyśleniem), promień siada na najbliższym
przystanku WSPÓLNEJ skali `PROMIENIE_SUWAK_KM` (dawny, węższy zakres 3–30 km odszedł
2026-09-14 — kto szukał w promieniu 1 km, dostawał alert na 3 km), a pozycja gracza
przechodzi, gdy lista już ją zna.

**Nad polami stoi wtedy jedna linijka: „Wypełnione Twoimi filtrami — możesz tu wszystko
zmienić, nie ruszy to listy meczów."** Bez niej człowiek widzi wypełniony formularz i nie
wie, czy to pamięć po poprzednim alercie, czy podpowiedź, ani czy zmiana pola ruszy też
listę pod spodem. Oba fakty mówimy wprost, w miejscu, w którym powstaje pytanie — to jest
odpowiedź na zarzut „wymieszanie z filtrami jest średnie" (2026-09-15).

**Lokalizacja podstawia się sama, ale nigdy nie prosi o zgodę.** Okno woła
`pozycjaBezPytania()` (`lib/geo.ts`) — pozycję dostaje wyłącznie przy zgodzie JUŻ
udzielonej. O zgodę prosi dopiero przycisk „Użyj mojej lokalizacji GPS", czyli coś, co
człowiek nacisnął sam. Istniejący alert wygrywa z wartościami z filtrów: to jego edycja,
nie zakładanie nowego.

**Odległość jest w oknie alertu w JEDNYM miejscu** — wspólny `RangeSlider` bezpośrednio
pod wybranym miejscem, bo promień jest dopowiedzeniem do niego („ile kilometrów OD
CZEGO"). Drugie pytanie o kilometry gdzie indziej w tym samym oknie czytałoby się jak dwie
różne odległości.

Stanu alertów ten ekran **w ogóle nie pobiera** (patrz wyżej) — wygląd wejść od niego nie
zależy, a listę alertów czyta profil. Wysyłka jest niezmieniona:
funkcja brzegowa `notify-game-alert` (Resend), wołana z `lib/events.ts` przy tworzeniu
meczu. Bez migracji — tabela `game_alerts` stoi w `025` od początku.

### „Ustaw pinezkę na mojej lokalizacji" — od 2026-09-12

`components/ui/PrzyciskMojaLokalizacja.tsx`, jeden komponent w obu arkuszach filtrów.

Powstał, bo zgoda na lokalizację była wyciągana **ubocznie**: na `/wydarzenia` systemowe
okno przeglądarki wyskakiwało dopiero przy zatwierdzaniu filtrów z ustawionym promieniem
(`applyDraft`, `needsGeo`), czyli w chwili, w której człowiek myślał, że już wybiera wyniki.
Prośba o zgodę ma wychodzić z przycisku naciśniętego właśnie po to.

| Gdzie | Co ustawia |
|---|---|
| `/wydarzenia` → arkusz filtrów, pod suwakiem „Odległość" | `userPos`. Gdy pozycja jest już znana, zamiast przycisku stoi „Liczę od Twojej lokalizacji" |
| `/mapa` → arkusz filtrów, **obok pola miejscowości** (`WyborMiejscowosci.tsx`, oba tryby: obiekty i gry) | `Miejscowosc` o nazwie „Moja lokalizacja" — dalej działa dokładnie jak wpisana miejscowość, bo filtr i tak liczy po ODLEGŁOŚCI od punktu |

**Dwa warianty, jeden komponent** (`wariant`). `pelny` to przycisk na całą szerokość
z podpisem — tak stoi na `/wydarzenia`, pod suwakiem odległości, gdzie nie ma obok pola
adresu i musi sam powiedzieć, co robi. `ikona` to kwadrat 44×44 px z samą pinezką,
sklejony w jeden wiersz z polem adresu podanym jako `children` — tak stoi na `/mapa`
od 2026-09-14 (patrz „Gdzie szukam" niżej).

Ustawienie pozycji w arkuszu `/wydarzenia` zmienia też podgląd „Pokaż N meczy" od razu —
wcześniej liczył się bez promienia, dopóki pozycja nie była znana.

**Błąd geolokalizacji renderuje się w samym przycisku**, pod nim, a nie u wywołującego:
odmowa zgody to normalny stan tej kontrolki, nie awaria ekranu. Pilnuje tego
`__tests__/przyciskLokalizacji.test.tsx` — tej połowy nie da się zobaczyć w przeglądarce
bez uprzedniej odmowy zgody i odgrzebywania jej potem w ustawieniach.

Osobno i bez zmian zostaje `pozycjaBezPytania()` (`lib/geo.ts`): pozycja BEZ pytania, przy
zgodzie już udzielonej — używa jej okno alertu i kropka „nowe w pobliżu" na dolnej nawigacji.

### Odmowa lokalizacji ma trzy przyczyny i trzy różne wyjścia — od 2026-09-13

`PERMISSION_DENIED` z `getCurrentPosition()` jest jednym kodem błędu na trzy zupełnie różne
sytuacje. Do 2026-09-13 wszystkie trzy dostawały ten sam komunikat: „Zezwól w ustawieniach
przeglądarki (ikona kłódki przy adresie)". Zgłoszone z telefonu: człowiek **chce**
udostępnić lokalizację, naciska „Użyj mojej lokalizacji GPS" i dostaje instrukcję
prowadzącą w miejsce, w którym albo nic takiego nie ma, albo wszystko jest już ustawione
na „tak" — czyli pętlę bez wyjścia.

`rodzajOdmowy()` w `lib/geo.ts` pyta Permissions API **po** odmowie i zestawia stan
uprawnienia dla strony z faktem, że pozycja nie przyszła:

| Stan uprawnienia po odmowie | `GeoErrorKind` | Co mówi komunikat |
|---|---|---|
| `denied` | `denied` | blokada zapamiętana przez przeglądarkę → ustawienia strony |
| `granted` | `denied-system` | strona MA zgodę, więc blokuje telefon → uprawnienie aplikacji przeglądarki w ustawieniach systemu |
| `prompt` | `denied-dismissed` | pytanie zamknięto bez odpowiedzi, blokady nie ma → **wystarczy nacisnąć drugi raz** |
| brak API / wyjątek | `denied-nieznane` | wymienia oba miejsca, zamiast zgadywać jedno |

Przypadek `denied-system` jest tym z oryginalnego zgłoszenia i jedynym, którego stara rada
nie mogła naprawić: w ustawieniach strony wszystko jest na „zezwól", a blokada siedzi
piętro niżej (Android: Ustawienia → Aplikacje → przeglądarka → Uprawnienia; iPhone:
Ustawienia → Prywatność → Usługi lokalizacji).

Pilnuje tego `__tests__/odmowaLokalizacji.test.ts`: każdy rodzaj ma własny komunikat, każdy
zostawia drogę ręczną („wpisz miasto"), a komunikat systemowy **nie** odsyła do kłódki.
Rozpoznanie dotyczy wszystkich wywołań `getCurrentLocation()` naraz — okna alertu, obu
arkuszy filtrów i sortowania „Najbliżej mnie" — bo siedzi w helperze, nie w komponencie.

### Sport na `/mapa`: ikony w trybie gier, lista przy obiektach — od 2026-09-13

Arkusz filtrów w **trybie gier** używa tego samego `SportChip` co `/wydarzenia`: sama
ikona, podpis pod rzędem. Cztery sporty w pionie zjadały pół ekranu telefonu, przez co
suwaki pod spodem wypadały poza kadr.

**Podpis zszedł POD rząd ikon, a ikona „Wszystkie sporty" zniknęła — 2026-09-14,
zgłoszone wprost.** Pigułka pokazywała dotąd nazwę po wybraniu, więc wybrana rosła
w poziomie i przestawiała cały rząd: ikony skakały pod palcem przy każdym dotknięciu,
a przy dwóch wybranych rząd łamał się na dwa wiersze. Dziś każda ikona ma stały kwadrat
44×44 px (WCAG 2.5.5), a co jest wybrane — mówi jedna linijka pod spodem. Piąta ikona
„Wszystkie sporty" odpadła, bo brak wyboru już to znaczy: była dodatkowym celem dotyku
na powrót do stanu domyślnego i jedyną pozycją w rzędzie, która nie jest sportem.

Podpis składa `multiLabel()` (`lib/eventFilters.ts`), które **wymienia nazwy po
przecinku zamiast liczyć wybrane**. Funkcja zwracała wcześniej „2 wybrane" i nie miała
ani jednego wywołania w interfejsie — a licznik odsyła z powrotem do liczenia
podświetlonych ikon, czyli do pytania, na które podpis ma odpowiadać. Kolejność bierze
się z listy opcji, nie z kolejności klikania, więc ten sam wybór zawsze daje ten sam
napis.

**Okno alertu dostało przy okazji przełączanie wyboru.** Ma wybór POJEDYNCZY, więc po
zniknięciu ikony „Dowolny sport" nie dałoby się wrócić do „dowolnego" — dotknięcie już
wybranego sportu go odznacza.

Arkusz **obiektów zostaje listą z podpisami** i nie jest to przeoczenie: jego źródłem jest
`MAP_FILTER_SPORTS`, gdzie „wielofunkcyjne" ma to samo 🏟️ co pozycja „Wszystkie sporty" —
same ikony byłyby tam nie do rozróżnienia. Tryb gier bierze `FOCUS_SPORTS`, gdzie każda
ikona jest inna.

### Podgląd „Pokaż N meczy" liczy ze SZKICU, nie z zastosowanych filtrów

Błąd zgłoszony wprost z telefonu: w arkuszu na `/mapa` klikanie sportu (a także „Wolnych
miejsc" i „Za darmo") nie ruszało licznika ani o jeden mecz. `gamesPreviewCount` liczył
z `gamesBaseFiltered`, czyli po wartościach **zastosowanych** — podgląd obiektów miał to
poprawione (`previewFieldsCount` bierze `draftSports`), tryb gier został z błędem, bo
liczył z innego miejsca.

Dziś oba wywołują `filtrujGryMapy()` (`lib/eventFilters.ts`) — raz dla wyniku
(wartości zastosowane), raz dla podglądu (szkic). Funkcja jest w `lib/`, a nie
w komponencie, bo w komponencie nie dałoby się jej przetestować bez renderowania mapy
z Leafletem; asercje w `__tests__/filtrGryMapy.test.ts`.

### Widok mapy w `/wydarzenia` (mobile-only)

**Od 2026-08-23 `/wydarzenia` nie jest już celem „Szukaj" na dolnej nawigacji —
zastąpił ją `/mapa`, patrz „Scalona wyszukiwarka" niżej.** Trasa i `EventsListView`
zostają żywe (linki z `/gracz`, głębokie linki, tło ekranu logowania —
`LoginBackdrop.tsx`), ale to już nie jest ekran, na który trafia dotknięcie „Szukaj".

Przycisk obok dzwonka powiadomień (mobile, zalogowany) przełącza treść strony między
listą a mapą — **to nie jest nawigacja na `/mapa`**, tylko stan komponentu
(`viewMode: 'lista' | 'mapa'`) w tym samym `EventsListView`. Desktop zawsze pokazuje
listę (ma już osobny link „Mapa boisk" w nawigacji) — przełącznik jest `md:hidden`.

Pigułka „Sortuj" **nie pokazuje się** w tym widoku — na mapie nie ma listy do
sortowania, chowa się razem z przełączeniem na `viewMode === 'mapa'` (`sortBy` samo
w sobie zostaje bez zmian, po prostu nie jest tu eksponowane w UI).

Mapa (`components/map/GamesMapCanvas.tsx`, ładowany przez `next/dynamic({ ssr: false })`)
renderuje pinezki dla **całego już przefiltrowanego zbioru** (`sorted` z pipeline'u
strony) — bez własnego zapytania ograniczonego do widocznego kadru: zbiór publicznych
wydarzeń jest już w całości w pamięci (`getPublicEvents()`, bez limitu). Klastrowanie
przez `L.markerClusterGroup` (`leaflet.markercluster`) w nowym, współdzielonym
`components/map/GamesMarkersLayer.tsx` — ten sam komponent montowany też wewnątrz
`VenueExplorer.tsx` w trybie „Gry", patrz „Układ `/mapa`" niżej. Mapa robi
`fitBounds` na cały zbiór przy każdej zmianie filtrów.

**Mecz bez współrzędnych nie trafia na mapę — i mapa musi to POWIEDZIEĆ.** Pinezka
potrzebuje `lat`/`lng`; wiersz bez nich `GamesMarkersLayer` pomija. Zgłoszone wprost:
„na liście są, na mapie pusto". Złożyły się na to trzy rzeczy i każda jest naprawiona
osobno:

1. **Współrzędne z obiektu jako zapasowe źródło** (`wspolrzedna()` w `toEvent()`,
   `lib/events.ts`). Mecz przypięty do obiektu z katalogu ma znane położenie — tylko
   w tabeli `fields`, nie w swoim wierszu. Zapytania listowe ciągną więc
   `fields(district, lat, lng)`, a mapper sięga po nie, gdy mecz nie ma własnych.
   Pinezka postawiona ręcznie (bez `field_id`) fallbacku nie ma i mieć nie może.
2. **Licznik liczy PINEZKI, nie wiersze** (`GamesMapCanvas`). Brał `rows.length`, więc
   nad pustą mapą stało „12 meczy na mapie" — brak danych czytał się jak zepsuta mapa.
   Dziś liczy zlokalizowane i dopisuje „· N bez lokalizacji", gdy któreś wypadły.
3. **Pusta mapa tłumaczy się sama** — gdy ani jeden mecz nie ma lokalizacji, na
   kafelkach stoi zdanie, że to brak danych, a nie awaria, i że na liście są wszystkie.

Pilnował tego `e2e/mapa-bez-wspolrzednych.klikalnosc.spec.ts`; usunięty 2026-12-21 razem z listą `/wydarzenia` (przekierowuje na „Szukaj”, które ma własną mapę), więc ta mapa listy nie jest już osiągalna dla gracza.

**Seedy ustawiają współrzędne** — do 2026-08-23 nie robił tego żaden, więc KAŻDY widok
mapy na danych testowych był pusty (111 ze 112 zaseedowanych meczów bez `lat`). Każdy
seed kończy się jednym `UPDATE` rozrzucającym mecze wokół centrum Poznania,
deterministycznie z tytułu (ten sam mecz zawsze w tym samym punkcie, więc zrzuty ekranu
się nie ruszają; różne mecze w różnych, więc pinezki nie siedzą jedna na drugiej).

**Pinezka pojedynczego meczu** to kółko w kolorze sportu (`sportColor()`) z emoji
sportu w środku — odpowiada wprost na „jaki sport", bez potrzeby legendy — etykietą
„kiedy + godzina" pod spodem (`matchWhenLabel(date, time)`: dziś · 18:00 / jutro · 18:00
/ w piątek · 20:30 / 12 wrz · 18:00, ten sam format co gdzie indziej w apce, np. na
kartach `/moje-gry`). Cena i reszta szczegółów zostają
/ w piątek · 20:30 / 12 wrz · 18:00, ten sam format co gdzie indziej w apce, np.
`NextMatchCard`), a pod nią **skład w formacie „8/14"** (`etykietaSkladu()`
w `lib/eventFilters.ts`). Pytanie, które decyduje o dotknięciu pinezki, brzmi „czy jest
tam jeszcze miejsce" — bez tej liczby trzeba było otwierać każdą po kolei, żeby się
dowiedzieć, że wszystkie są pełne. Komplet malowany niebiesko (`lib/komplet.ts`, ta sama
reguła co na kartach: komplet nie jest awarią). Druga linijka, nie doklejenie do
pierwszej — „jutro · 18:00 · 8/14" nie mieści się w szerokości pinezki. Gdy
`participantsCount` nie jest znane (zapytania bez joinu do `event_participants`),
pigułki nie ma wcale: lepiej nic niż „undefined/14". Cena i reszta szczegółów zostają
w panelu po dotknięciu — na samej pinezce więcej tekstu byłoby nieczytelne. Klaster
(kilka meczów blisko siebie) pokazuje kolorowe kółko z liczbą, tym samym
`clusterDivIcon()` co klastry boisk na `/mapa`.

Dotknięcie pinezki otwiera dolną kartę `EventBrowseCard` (ten sam komponent co lista),
bez natywnych popupów Leaflet:
- **Swipe w lewo/prawo** na karcie przełącza na kolejny/poprzedni mecz w tej samej
  kolejności co pinezki (`swipeEventId()` w `lib/eventFilters.ts` — indeks w `rows`,
  zawija się na końcach listy). Wykrywanie gestu: `lib/useSwipe.ts` (próg 50px, wymaga
  wyraźnej przewagi ruchu poziomego nad pionowym, żeby nie kolidować ze scrollem).
- **Dotknięcie mapy poza pinezką zamyka kartę** — `GamesMarkersLayer` nasłuchuje
  `map.on('click', …)` i czyści zaznaczenie; kliknięcie samej pinezki nie dociera do
  tego listenera, bo Leaflet nie propaguje kliknięcia markera do mapy.
- **Przycisk „Zlokalizuj mnie"** (prawy dolny róg) — `components/map/LocateMeButton.tsx`,
  wspólny z `/mapa` (patrz niżej), ikona `LocateFixed` (celownik), nie pinezka.

### `/logowanie` na tle listy meczów

`app/logowanie/page.tsx` renderuje pod kartą formularza **prawdziwy** `EventsListView`
(`components/auth/LoginBackdrop.tsx`), przykryty mgiełką `bg-black/20` + delikatnym
rozmyciem. `/logowanie` **zostaje zwykłą trasą**, nie modalem przechwytującym: większość
wejść na ten ekran to twarde `window.location.href`, których intercepting route i tak by
nie złapał, a trasa musi działać po odświeżeniu i z linku w mailu.

Tło jest dekoracją i jest całkowicie bierne: `pointer-events-none`, `overflow-hidden`,
`aria-hidden` **oraz `inert`**. Samo `aria-hidden` nad kontenerem pełnym odnośników
byłoby błędem dostępności — czytnik ekranu ich nie widzi, ale Tab dalej w nie wchodzi.
React 18 nie zna propa `inert` (doszedł w 19), więc atrybut ustawiany jest przez `ref`.

**Zdanie pod nagłówkiem zależy od tego, skąd ktoś przyszedł** (`?powod=`, słownik
`POWODY` w `AuthForm.tsx`): `alert` (zakładanie alertu), od 2026-09-25 także `kreator`
(formularz w bramie `/wydarzenia/nowe`: „Pierwszy raz? Najszybciej przez Google. E-mailem: «Załóż je»
pod formularzem. Po zalogowaniu od razu zakładasz mecz.”) i `dolacz` (pasek „Zaloguj się” na stronie meczu: „Po zalogowaniu
wrócisz do meczu z otwartym oknem zapisu.”). Nieznany `powod` daje zdanie domyślne.

**Złe dane przy logowaniu podpowiadają rejestrację — od 2026-09-25 (W-7,
[faza1-przejscie-e2e-plan.md](./faza1-przejscie-e2e-plan.md)).** Nowy organizator
z bramy kreatora trafiał na tryb logowania, wpisywał e-mail i NOWE hasło i dostawał samo
„Nieprawidłowy e-mail lub hasło.”. Dziś pod tym komunikatem stoi przycisk „Pierwszy raz
tutaj? Załóż konto na ten adres”, który przełącza formularz na rejestrację z tym samym
adresem. Rozpoznanie po stałej `BLAD_ZLE_DANE` z `lib/auth.tsx`; test:
`__tests__/authForm.test.tsx`.

### Gdzie ląduje zalogowany

Domyślny cel po zalogowaniu/rejestracji to **`/moje-gry`** — zakładka „Mecze"
z dolnej nawigacji, nie strona główna. `?next=` (brama kreatora, strona boiska, grupa,
dołączanie do meczu, przejęcie wpisu gościa) ma pierwszeństwo i zawsze wygrywa z
domyślnym celem. `AuthForm.tsx` i `app/auth/callback/page.tsx` (Google, magic link)
deklarują ten sam domyślny cel — wcześniej się rozjeżdżały (`/wydarzenia` kontra `/`),
co przy braku `?next=` dawało niedeterministyczny wynik zależny od kolejności async
między ręcznym `router.push` w `AuthForm` a efektem w `app/logowanie/page.tsx`
reagującym na zmianę stanu zalogowania. `/moje-gry` jest jednocześnie na allowliście
neutralnych celów modala wyboru roli (niżej), więc świeże konto dalej go widzi.

Konsekwencja: baner „Gracze zobaczą Cię jako…" (`UzupelnijProfilBanner`) renderuje się
**także na `/wydarzenia`**, nie tylko na pulpicie. Bez tego konto bez imienia — typowo
Google bez `full_name` — nie zobaczyłoby go nigdy. Powiadomienie z migracji `070`/`071`
tej luki nie zamykało (wyzwalacz w praktyce nigdy nie wstawiał wiersza — patrz sekcja
„Powiadomienia — co realnie istnieje" niżej); od migracji `086` RPC wołane z
`lib/auth.tsx` robi to niezawodnie dla świeżych kont.

**Modal wyboru roli po rejestracji** (`components/onboarding/PostSignupRoleModal.tsx`,
montowany globalnie w `layout.tsx`) pokazuje się raz, tylko po organicznej rejestracji.
Regułę liczy czysta funkcja `czyPokazacWyborRoli()` (test: `__tests__/wyborRoli.test.ts`):
konto młodsze niż 10 minut, **cel logowania** (`ostatniZamierzonyCel()` w
`lib/powrotPoLogowaniu.ts`) pusty albo jeden z `/`, `/wydarzenia`, `/moje-gry`, `/mapa`
**oraz strona, na której człowiek właśnie stoi, też z tej listy**. Proponuje „Jestem
organizatorem" (`/wydarzenia/nowe`, wizualnie pierwsze; „Załóż grupę” drobnym tekstem
pod spodem) albo „Jestem graczem" (`/grupy` albo `/wydarzenia`). Zamknięcie krzyżykiem
też oznacza wpis jako widziany (`localStorage`, klucz `bojo:onboarding-rola:<uid>`) — nie
wraca przy kolejnym logowaniu.

**Dlaczego także bieżąca strona — od 2026-09-25 (W-2,
[faza1-przejscie-e2e-plan.md](./faza1-przejscie-e2e-plan.md)).** Cel logowania siedzi
w `sessionStorage`, a ten jest osobny dla każdej karty. Gdy logowanie kończyło się
w INNEJ karcie (link logowania z maila, aplikacja pocztowa otwierająca przeglądarkę),
cel był pusty, czyli „neutralny”, i okno wyskakiwało nad kreatorem u organizatora,
który przyszedł z „Zorganizuj mecz”, oraz nad otwartym oknem zapisu u gracza
(`?dolacz=1`). `pathname` jest w zależnościach efektu celowo: organiczna rejestracja
zaczyna się na `/logowanie` (nieneutralne), a kończy przejściem na `/moje-gry`.

---

## Układ `/grupy` — lista ekip

Karta ekipy pokazuje od razu to, po co się tu wchodzi: **kiedy gramy**, nie tylko nazwę.
`getMyGroupsZTerminem()` (`lib/groups.ts`) dociąga do listy grup najbliższy nadchodzący
mecz każdej z nich — dwa zapytania na cały ekran. Karta ma termin, miejsce i pasek
zapełnienia składu; gdy grupa nie ma terminu, pokazuje „Brak terminu" z odnośnikiem do
kreatora. **Lista jest posortowana po najbliższym terminie** (rosnąco: grupa z meczem
jutro przed grupą z meczem za miesiąc), nie po dacie założenia ekipy; grupy bez terminu
lądują na końcu, w kolejności `created_at` malejąco. Kod zaproszenia (jedyna droga
samodzielnego dołączenia, patrz niżej) żyje w dyskretnym wierszu na dole, nie w karcie
na pół ekranu jak wcześniej — otwiera bottom sheet (`KodGrupySheet.tsx`).

**Formularz `/grupy/nowe`** dorównuje dziś zakładce Ogólne w ustawieniach — dochodzi
wgrywanie okładki (`CoverUpload`, ścieżka w storage generowana lokalnie przed
utworzeniem grupy, bo prawdziwe `id` powstaje dopiero po zapisie) i zdanie „Wszystko
zmienisz później w ustawieniach ekipy". Po utworzeniu formularz przekierowuje na
`/grupy/{id}?zapros=1` zamiast na goły `/grupy/{id}` — `GroupDetailClient` widząc ten
parametr od razu otwiera `ZaprosDoGrupySheet` i czyści adres (ten sam wzorzec, co
obsługa `?dolacz=`). Powód: ekipa z jedną osobą jest martwa, a chwila tuż po utworzeniu
to jedyny moment, w którym organizator na pewno chce zapraszać.

## Układ `/grupy/[id]`

Trasa jest rozdzielona na serwerowy `page.tsx` (z `generateMetadata`) i
`GroupDetailClient.tsx`, który składa cztery komponenty z `components/groups/`:
`NajblizszyMeczGrupy`, `RozmowaGrupy`, `SkladGrupy`, `StatystykiGrupy`. Metadane są tu
istotne, bo **strona grupy jest jednym z celów linku zaproszenia** `/g/[kod]` — bez nich
każde udostępnienie pokazywało generyczny tytuł całej aplikacji.

Układ od góry: **niska belka** łącząca powrót, tożsamość ekipy i akcje w jednym rzędzie —
strzałka powrotu, mały kafelek 32×32 (okładka albo emoji sportu), nazwa, przycisk
„Zaproś" (otwiera `ZaprosDoGrupySheet.tsx`, widoczny tylko z `can_invite`) i na mobile
dzwonek (`NotificationBell`) na końcu. **Kod dołączenia i zębatka ustawień zniknęły
z belki** — miała za dużo elementów. Kod dołączenia żyje wyłącznie w arkuszu „Zaproś"
(`ZaprosDoGrupySheet`); ustawienia dostały własny wpis w pasku zakładek (Link do
`/grupy/[id]/edytuj`, stylowany identycznie jak reszta zakładek, widoczny dla
założyciela/`can_manage_members`) zamiast osobnej ikony. Awatar też zniknął — sam dzwonek
wystarczy, profil jest w dolnej nawigacji. Osobny wiersz pod belką niesie meta
(sport/miasto/boisko/liczba członków) — dawniej to wszystko zajmowało osobny wiersz
„← Ekipy" plus kartę nagłówka z okładką na pół ekranu, co zgłoszono wprost jako
zajmujące za dużo miejsca.

**Nazwa ekipy w belce jest przełącznikiem, nie tylko tytułem** — kliknięcie rozwija
listę pozostałych ekip użytkownika (`getMyGroups()`) pod belką, z ikoną, nazwą i
strzałką ChevronDown, która się obraca po otwarciu; wybór innej ekipy nawiguje do jej
`/grupy/[id]`. Widoczne (nazwa klikalna, strzałka) tylko gdy jest co przełączać — dla
kogoś w jednej ekipie nazwa zostaje zwykłym `<h1>`. Zamyka się automatycznie po wyborze
i przy każdej zmianie `id` w URL-u; tło na cały ekran (`fixed inset-0`) łapie kliknięcie
poza listą, tak jak każdy inny dropdown w apce.

Zaraz pod belką stoją **zakładki** — nawigacja ma być
najwyżej, nad treścią którą przełącza, nie pod pierwszą kartą. **Belka i zakładki dzielą
jeden `sticky top-0` kontener** (poza zakładką Rozmowa, patrz niżej) — dwa osobne sticky
elementy na tej samej wysokości nakładałyby się na siebie zamiast układać w stos, więc
to jest jedna sticky całość, nie dwie. Poziome przewijanie zakładek na wąskim telefonie
nie pokazuje paska przewijania (`.scrollbar-hide` w `globals.css`).

**Swipe w bok przełącza zakładki** — mechanika opisana przy `/moje-gry` wyżej
(`useSwipeZakladek()`), tu z jedną pułapką: „Ustawienia" na końcu paska WYGLĄDA jak
zakładka, ale jest `<Link>` do `/grupy/[id]/edytuj`, nie przełącznikiem stanu `tab` —
nie wchodzi do listy, po której porusza się gest.

**„Najbliższy mecz" (`NajblizszyMeczGrupy.tsx`) jest widoczny wyłącznie w zakładce
Mecze** — to jest jej treść (skrót najbliższego terminu), nie uniwersalny nagłówek
strony; wcześniej wyświetlał się na każdej zakładce oprócz Rozmowy, co pod Statystykami
czy Składem po prostu zajmowało miejsce. **Tu żyje cotygodniowa pętla**: gdy grupa ma
nadchodzący mecz, ten sam komponent karty co na `/wydarzenia` (`EventBrowseCard`, z moim
statusem uczestnictwa) — **bez karty „Zaproś" pod spodem, zdjęta 2026-09-13**; gdy nie ma, ale
ma historię, przycisk „Powtórz na {dzień} {data}" tworzy nowy termin jednym kliknięciem
(`repeatEvent()` + `domyslnyTerminPowtorki()`, ta sama data i godzina co poprzednio —
całą ekipę powiadamia trigger `powiadom_o_nowym_meczu_w_grupie`, migracja `072`/`093`);
gdy grupa nie miała jeszcze żadnego meczu, link prosto do kreatora. Środkowy `+`
w dolnej nawigacji na trasie `/grupy/<id>` sam prowadzi do `/wydarzenia/nowe?group=<id>`
(`nowyHref` w `BottomNav.tsx`) — to samo działanie na desktopie robi tekstowy „+ Nowy termin"
w zakładce Mecze.

**Karta „Zaproś" pod najbliższym meczem — usunięta 2026-09-13, zgłoszone wprost.**
Na jednym ekranie ekipy stały trzy wejścia do zapraszania: „Zaproś" w nagłówku, belka
„Zaproś do ekipy" nad Składem i ten panel. Dwa pierwsze wołają do EKIPY, trzeci
udostępniał LINK DO MECZU — różnica, której z układu nie dało się odczytać, więc karta
czytała się jak trzecia kopia tego samego. Świadoma strata: link do najbliższego meczu
bierze się teraz przez wejście w mecz (panel „Zaproś" stoi tam nietknięty) — jeden tap
więcej za ekran, na którym widać, co się właściwie udostępnia.

Cztery zakładki plus link „Ustawienia" na końcu paska (nawiguje do `/grupy/[id]/edytuj`,
nie przełącza stanu `tab` — ta strona ma już własne zakładki Ogólne/Zaproszenia/
Uprawnienia, więc nie duplikujemy ich treści tutaj — **zakładka Zaproszenia sama jest
widoczna tylko dla founder/`can_invite`**, Uprawnienia jak dawniej wyłącznie dla
foundera; kogo dana zakładka nie dotyczy, ten jej w ogóle nie widzi).

**Link „Ustawienia" migał widoczny osobie bez żadnej roli w nowej ekipie** — `/grupy/[id]`
jest trasą dynamiczną: przejście z ekipy, gdzie ktoś jest założycielem, do ekipy, gdzie nie
ma żadnej roli, nie odmontowuje `GroupDetailClient`, tylko zmienia `id`. `load()` woła teraz
`setMember(false)`/`setPermissions(null)` na SAMYM POCZĄTKU, przed pobraniem danych nowej
ekipy — inaczej `permissions` z poprzedniej ekipy zostawało w stanie, dopóki nowe zapytanie
nie wróciło, i link „Ustawienia" (gated `perms.isFounder || perms.canManageMembers`) świecił
się przez chwilę komuś, kogo nie dotyczy. Ten sam wzorzec błędu naprawiono na
`/wydarzenia/[id]` — tam zakładka „Ustawienia" w ogóle nie była gated na poziomie przycisku,
tylko treści (patrz „Zakładki na `/wydarzenia/[id]`" niżej).

**Mecze**
(nadchodzące/historia, jak dawniej — sekcja „Najbliższy mecz" nad zakładkami pokazuje
najbliższy termin raz; „Nadchodzące" niżej filtruje go z listy, żeby nie dublować tego
samego meczu na jednym ekranie) / **Rozmowa** (dawniej
„Tablica" — patrz niżej, różowa plakietka z liczbą nieprzeczytanych; własne wpisy nigdy
się nie liczą — wysyłający już je widział w momencie wysyłania) / **Skład** (mała belka
„Zaproś do ekipy" + kod dołączenia + ikona udostępnienia nad rzędem awatarów — ten sam
kod/link co w `ZaprosDoGrupySheet`, tylko bez otwierania arkusza; widoczna z tych samych
warunków co dawny przycisk „Zaproś" w belce, `member && can_invite` — **powyżej niej,
wyłącznie dla założyciela i wyłącznie gdy `memberCount > 30`, informacja „Nie musisz
dodawać do ekipy jak najwięcej osób. Jeśli zrobisz mecz publicznym, trafi na listę
otwartych gier w Bojo, poza samą ekipą."** (do 2026-09-23 tekst obiecywał, że publiczny
mecz „widzą gracze z okolicy" — nieprawda: trafienie na listę nie gwarantuje, że ktoś
w danej okolicy akurat szuka gry, patrz F-7 niżej):
duża prywatna ekipa zwykle znaczy, że organizator rozrasta grupę zamiast po prostu
otworzyć mecz publicznie (patrz „Otwórz dla okolicy" niżej) — potem rząd awatarów
+ lista, plakietka „Założyciel"/„Współorganizator", zębatka „Uprawnienia" rozwijająca
panel z czterema przełącznikami inline — dla założyciela — i kebab „Usuń z ekipy" dla
`can_manage_members`) / **Statystyki** (patrz „Wyniki i statystyki" w `docs/domena.md`;
kafelki liczbowe mają wspólną minimalną wysokość i wyśrodkowaną treść — „nadchodzące"
jest dłuższe niż sąsiednie etykiety i na wąskim telefonie łamie się do dwóch linii, bez
tego kafelek wyglądał na rozjechany względem reszty rzędu).
Zmiana uprawnień innego członka jest dostępna w dwóch miejscach o identycznej treści
panelu (`UprawnieniaCzlonkaPanel.tsx`): tu, w Składzie, i w Ustawieniach — obie ścieżki
działają tylko dla założyciela, bo politykę UPDATE na `group_members` ma wyłącznie on.

**Rozmowa wygląda i przewija się jak WhatsApp**, nie jak lista wpisów odgórnie na
najnowszy. `RozmowaGrupy.tsx` wypełnia wysokością cały dostępny ekran (`h-full` w
elastycznym kontenerze rodzica — na tej zakładce `GroupDetailClient` ustawia stronę na
`h-[100dvh] overflow-hidden`, żeby po ukryciu `BottomNav` rozmowa sięgała do samego dołu
ekranu, zamiast zostawiać pod sobą pustą przestrzeń — a niska belka na tej jednej
zakładce traci `position: sticky` (zostaje zwykłym, statycznie pozycjonowanym elementem):
`sticky` wewnątrz `overflow-hidden`, nieprzewijalnego kontenera liczy punkt zaczepienia
inaczej niż przy zwykłym scrollu i belka lądowała niżej niż na pozostałych zakładkach —
zgłoszone wprost), chronologię
rosnącą (najstarsza u góry, najnowsza na dole) i composer pod listą, nie nad nią —
auto-scroll na dół po wejściu i po wysłaniu wiadomości, przycisk powrotu (strzałka w
kółku, `sticky` wewnątrz kontenera, nie `fixed` względem ekranu — dzięki temu nigdy nie
wchodzi w konflikt z dolną nawigacją) pojawia się dopiero, gdy ktoś odjedzie od dołu.
Wiadomości tej samej osoby pod rząd grupują się bez powtarzania nazwy, dni rozdzielają
wyśrodkowane pigułki („Dzisiaj"/„Wczoraj"/data), godzina siedzi w rogu dymka zamiast
w osobnym wierszu pod spodem. Przypięty wpis (`can_moderate_wall`) nie wskakuje na górę
listy — wisi jako osobny pasek nad kontenerem przewijania, tapnięcie przewija do niego.
Akcje (przypnij/usuń) chowają się pod małym „⋮" przy dymku, nie stoją stale widoczne.
`getGroupPosts()` (`lib/groupPosts.ts`) nie zmienił kontraktu — nadal zwraca
przypięty-pierwszy/malejąco (tego wciąż potrzebuje licznik nieprzeczytanych); kolejność
chronologiczną liczy sam komponent, do wyświetlenia.

**„Opuść ekipę" mieszka pod listą w Składzie**, nie na dole strony grupy jak wcześniej —
`/grupy/[id]/edytuj` jest dostępne wyłącznie dla założyciela i `can_manage_members`, więc
zwykły członek bez żadnych uprawnień nigdy tam nie trafi; Skład jest jego jedyną drogą
wyjścia z ekipy. **„Usuń ekipę"** (wyłącznie założyciel) mieszka tylko w Ustawieniach →
Ogólne — nie duplikuje się już na stronie grupy.

Zakładka trzyma stan w URL (`?tab=tablica` — nazwa parametru zostaje bez zmian mimo
etykiety „Rozmowa", żeby nie psuć zapisanych linków), ale przez
`window.history.replaceState`, **nie** `router.replace` jak na `/moje-gry`. Powód:
`/moje-gry` jest trasą statyczną i nawigacja nic nie kosztuje, a `/grupy/[id]` jest
dynamiczna — każde `router.replace` byłoby round-tripem po dane z serwera (łącznie
z `generateMetadata`), przez co adres w praktyce w ogóle się nie zmieniał.

**Pierwsze zejście z zakładki domyślnej dokłada JEDEN wpis do historii — od
2026-08-28.** Zgłoszone wprost, z sesji QA, dla `/wydarzenia/[id]`: „wejdź na
mecz → zakładka Rozmowa → systemowe wstecz. Jest: pusta strona (about:blank).
Powinno: powrót do zakładki Mecz." `replaceState` NIGDY nie dokłada wpisu do
historii — nadpisuje bieżący — więc kliknięcie zakładki nie zostawiało śladu
„byłem na domyślnej" i systemowe „wstecz" szło o wpis DALEJ, niż użytkownik
naprawdę wszedł. Ten sam kod (`goToTab`/`replaceState`) siedzi w obu miejscach,
więc ten sam błąd dotyczył też `/grupy/[id]`.

Naprawa: `goToTab()` sprawdza, czy WŁAŚNIE opuszcza zakładkę domyślną
(„Mecz"/„Mecze") — jeśli tak i jeszcze nie zrobił tego w tej wizycie, robi
JEDNORAZOWY `pushState` (znacznik w `useRef`, resetowany dopiero powrotem na
domyślną). Wszystkie kolejne przełączenia — w tym swipe między zakładkami —
dalej idą przez `replaceState`, żeby szybkie przewijanie nie zasypało historii
dziesiątkami wpisów. Osobny słuchacz `popstate` synchronizuje widoczną
zakładkę z adresem, gdy ten jeden wpis zostanie użyty — bez niego adres
wracał do zakładki domyślnej, a widoczna treść zostawała bez zmian aż do
odświeżenia.

Pilnuje tego `e2e/rozmowa-wstecz.klikalnosc.spec.ts` (`/wydarzenia/[id]`;
`/grupy/[id]` ma identyczny mechanizm, bez osobnego testu — ten sam kod,
ta sama naprawa).

Członkostwo pochodzi z **osobnego** zapytania `isGroupMember()`, nie z listy członków:
gdy dogrywka danych padnie, członek grupy nie zobaczy przycisku „Dołącz do grupy".

## Zarządzanie graczami mieszka w liście składu, nie w osobnej karcie

**Karta „Zarządzanie graczami" zniknęła — 2026-09-13, zgłoszone wprost.** Wypisywała
skład DRUGI RAZ, na dole zakładki Skład, tylko po to, żeby doczepić do nazwisk „Usuń"
i „Na rezerwę". Organizator widział więc każdego gracza dwukrotnie na jednym ekranie
i musiał przewinąć z listy składu do jej kopii, żeby cokolwiek zrobić — a wracając nie
wiedział, czy patrzy na skład, czy na jego duplikat.

Oba przyciski stoją teraz przy graczu **w liście składu**, w gałęzi renderowanej dla
organizatora (`isOwner || canManageSquad`, przed startem meczu). Wiersz ma
`flex-wrap` + `sm:flex-nowrap`, więc na wąskim telefonie przyciski schodzą do drugiej
linii zamiast rozpychać kartę i ucinać imię.

Organizatora nie ma na tej liście akcji (`p.userId !== event.organizerId`) — ten sam
warunek miała karta. Sam siebie wypisuje przyciskiem w dolnym pasku, a „Usuń" na
własnym wpisie zostawiłoby mecz bez gospodarza.

Dawne uzasadnienie osobnej karty brzmiało „żeby nic nie zniknęło przez przypadkowe
kliknięcie w gęstej liście". Nie broni się: przed przypadkiem chroni okno
potwierdzenia przy usuwaniu (`handleRemovePlayer`), a nie odległość od listy.
**„Na rezerwę" (`handleCofnijNaRezerwe`) potwierdzenia nie ma i mieć nie musi** — gracz
zostaje w meczu, tylko bez miejsca w składzie, więc cofnięcie kosztuje jedno
dotknięcie. Usunięcie jest końcem: gracz musiałby zapisać się od nowa, wylądować na
końcu kolejki i stracić deklarację płatności.

## Zakładki na `/wydarzenia/[id]`

`EventDetailClient.tsx` ma od tej zmiany pięć zakładek nad treścią, analogicznie do
`/grupy/[id]`, ale dostosowane do pojedynczego meczu: **Skład** (domyślna — dawne „Info":
prośby o dołączenie, panel „Czy gramy?", licznik miejsc, awatary i lista uczestników,
podział na drużyny jako zwinięty panel — patrz niżej, „Wypisz się"/„Nie gram" i inne
banery statusu uczestnictwa, karta „Po meczu", panel „Zaproś
znajomych", status zaproszeń), **Rozmowa** (`RozmowaWydarzenia.tsx`, zastępuje dawny
komponent `EventComments` — usunięty, nic innego go nie importowało; **wyłącznie okno
czatu**, żadnych innych elementów), **Wynik** (drużyny i formularz wyniku — dawna
`skladWynikSection`), **Rozliczenia** (podział kosztów per uczestnik — dawna
`platnosciSection`) i **Ustawienia** (panel „Zarządzaj wydarzeniem", **domyślnie
rozwinięty** — dawniej zwinięty, bo był jedną z wielu kart na długiej stronie; teraz to
cała treść osobnej zakładki, więc zwijanie na wejściu nie miało już sensu: widoczność,
goście, edycja, powtórka, uprawnienia, **zamknięcie/otwarcie zapisów**,
odwołanie/przywrócenie, usunięcie). Stan zakładki
w `?tab=`, odczytany ręcznie z `window.location.search` przez `useEffect`, **nie** przez
`useSearchParams()` — ta trasa jest prerenderowana i ten hak wywala produkcyjny build
(`missing-suspense-with-csr-bailout`, patrz pułapka w `AGENTS.md`); dokładnie ten sam
powód, dla którego `?utworzono=`/`?dolacz=` na tej stronie też są czytane ręcznie.

**Swipe w bok przełącza zakładki** — mechanika opisana przy `/moje-gry` wyżej
(`useSwipeZakladek()`). Lista zakładek, po której porusza się gest, jest liczona
`useMemo`-em umieszczonym PRZED `if (loading)`/`if (notFound)` wyżej w komponencie —
musi się wywołać bezwarunkowo na każdym renderze (to hook), więc duplikuje cztery reguły
widoczności zakładek (patrz niżej) w bezpiecznej dla `event === null` wersji zamiast
czekać na konsty liczone dopiero po tych early returnach; komentarz w kodzie łączy oba
miejsca. Podział na drużyny (własny swipe + `@dnd-kit`) i pole tekstowe rozmowy
wyłączają gest przez `data-bez-swipe`.

**Uwagi właściciela z telefonu — 2026-12-13.** Zastępuje część ustaleń niżej:
- **Zakładka „Info” wróciła do Składu.** Strona meczu ma zakładki Skład, (Taktyka),
  Rozmowa, (Wynik, Rozliczenia); kartę „Kiedy i gdzie”, „Co Bojo zrobi za Ciebie”, cechy
  meczu, opis i organizatora widać na Składzie pod listą graczy. `?tab=info` otwiera Skład.
  Nagłówek ZAWSZE pokazuje bursztynową datę i miejsce (wcześniej znikały na Info i układ
  przeskakiwał między zakładkami). Nie ma już zakładki startowej dla obcych
  (`zakladkaUstalona`/`infoZDomyslu` usunięte).
- **Licznik miejsc mniejszy:** cyfry 60 px zamiast 96 px, kółka 24 px w wyrównanych
  rzędach (`kolumnySlotow()` w `lib/slotyMeczu.ts`, najwyżej 10 w rzędzie: 14 miejsc to
  7 + 7, nie 10 + 4).
- **„Otwórz dla okolicy” to osobny kafelek** (od 2026-12-20 przycisk brzmi „Zmień na publiczny”,
  a wszystkie miejsca mówią „publiczny/prywatny”, audyt Lovable B6) z jednym zdaniem opisu
  (`data-otworz-dla-okolicy`) pod kartą „Zaproś”; z panelu `ZaprosZnajomychPanel` przycisk
  zniknął. **Od 2026-12-21 (przegląd Lovable 21.12, P3) kafelka nie ma**: sekcja „Znajomi
  nie wystarczą?” z przyciskiem „Zmień na publiczny” siedzi na dole karty „Brakuje N”
  (`data-brakuje-do-kompletu`, tylko mecz prywatny). Komponent `KafelekOtworzDlaOkolicy.tsx`
  usunięty.
- **Przełącznik „Mecz publiczny” w Ustawieniach pyta jak przycisk** (od 2026-12-21,
  przegląd Lovable 21.12). Wcześniej jedno dotknięcie przełącznika wystawiało prywatny mecz
  na publiczną listę, choć przycisk „Zmień na publiczny” o tym samym skutku pytał. Dziś
  przejście na publiczny idzie przez to samo okno (`handleOtworzDlaOkolicy`); przejście
  na prywatny zawęża dostęp, więc pytania nie ma.
- **Karta „Prośby o dołączenie” tylko przy oczekujących prośbach** (wcześniej stała pusta
  z „Na razie nikt nie czeka”).
- **Kafelek turnieju** (`KartaTurnieju`): bursztynowa data i godzina w górnej linii, nigdy
  nie ucinane; stan (Trwają zapisy, Zapisy zamknięte, Trwa…) jako plakietka obok liczby
  drużyn; przy pełnej liście (10/10) w zapisach niebieskie „Komplet” zamiast „Trwają
  zapisy” (od 2026-12-25, także na stronie turnieju; gdy drużyna się wycofa, zapisy
  wracają same); „Komplet” wygrywa też z „Zapisy zamknięte” (24/24 zamknięte ręcznie albo
  terminem), które zostają tylko przy wolnych miejscach; tak samo kafel imprezy z kategoriami
  (`stanCyklu()`). W meczach odwrotnie, bo tam jest lista rezerwowa. Miejsce w osobnej linii.
  Turniej niepubliczny ma szarą plakietkę z kłódką „Ukryty, tylko z linku” albo „Ukryty, widzi
  tylko admin” (`PlakietkaWidocznosci`, od 2027-01-02); kafel imprezy tylko wtedy, gdy żadna
  kategoria nie jest publiczna, a kopia próbna wcale, bo ma własny opis.
- **Dolne menu znikało po powiększeniu strony:** `klawiaturaZaslania()` brała
  `visualViewport.height` bez skali, więc powiększenie (szczypnięcie, samo-zoom iOS)
  wyglądało jak otwarta klawiatura. Dziś liczy `height × scale` i przelicza też po
  `resize` okna i `visibilitychange`.

**Kolejność zakładek meczu i panelu Ustawienia — od 2026-12-07 (właściciel).**
Zakładki: Skład, (Taktyka), **Info, Rozmowa**, Wynik, Rozliczenia, Ustawienia; Info przed
Rozmową, bo „kiedy i gdzie” jest ważniejsze od czatu dla wchodzącego z linku. Ustawienia nie
mają już zwijanego nagłówka „Zarządzaj wydarzeniem” (w osobnej zakładce chował to, po co
się do niej weszło), a kolejność idzie od najczęstszych: Edytuj szczegóły, Zamknij zapisy,
Uprawnienia, przełączniki (widoczność, goście), Powtórz mecz, Odwołaj, Usuń na stałe.
Na meczu odwołanym znikają akcje przy graczach, „Dopisz osobę bez konta” i podział na
drużyny. Rząd kółek pod licznikiem ma zawsze 10 kolumn (przy 3 miejscach rysował trzy
wielkie koła). Ciemny motyw mapuje też odcienie statusów (`bg-red-50`, `bg-blue-50`…)
i półprzezroczyste jasne tła (`bg-slate-50/60`, `bg-white/90`) w `app/globals.css`;
wcześniej malowały pastelowe, „prześwietlone” prostokąty.

**Strona meczu po audycie Lovable — 2026-12-07.** Ustawienia nie są już zakładką: otwiera
je zębatka obok „Udostępnij” w górnym pasku (`data-ustawienia-meczu`, tylko
`canManageEvent`); pasek zakładek i gest przesunięcia korzystają z `zakladkiPaska`, czyli
listy bez Ustawień. Duża zielona karta „Grasz. Masz miejsce nr N” ustąpiła jednej linii
statusu nad licznikiem (`data-status-meczu`): „Organizujesz i grasz: miejsce nr N z M”,
„Grasz. Miejsce nr N z M” (od 2026-12-08 bez numeru, patrz niżej), „Rezerwa: jesteś N. w kolejce”, „Czekasz na akceptację
organizatora”, „Organizujesz, nie grasz w składzie”. Pod tytułem kto nie organizuje widzi
„Organizuje X”. Baner „Mecz odwołany” i panel „Mecz gotowy” (z bursztynowym „Wyślij na
grupę”) stoją w nagłówku nad licznikiem, nie pod zakładkami. Linia „Zostało N wolnych
miejsc” pojawia się tylko, gdy mówi coś ponad kółka: komplet, najwyżej 2 miejsca albo
kolejka rezerwowa; gdy wolne są wyłącznie miejsca bramkarzy, zamiast niej stoi bursztynowe
„Wolne tylko N miejsca dla bramkarzy” (`tylkoBramkarze`). Rząd „Do kalendarza / Nawiguj”
pod licznikiem zniknął (te same akcje są ikonami na karcie w Info). „Co Bojo zrobi za
Ciebie” przeszło ze Składu do Info. Rozliczenia widzi tylko ktoś w meczu (organizator,
delegat, uczestnik). Przycisk podziału składu to „Podziel na drużyny”. W Ustawieniach
„Odwołaj mecz” (czerwone) i „Usuń na stałe” są oddzielone kreską od zwykłych ustawień.
Świadomie NIE wdrożone: „Wypisz się z meczu” zostaje wyraźnym przyciskiem (decyzja
właściciela 2026-12-04). Akcje przy graczu zostawały wtedy widoczne (D-6); zmienione
dzień później, patrz niżej.

**Przegląd ekranów przez właściciela — 2026-12-08.** Uwagi spisane ekran po ekranie:
- **Zakładka startowa:** ktoś spoza meczu (bez wpisu, bez tokenu gościa, nie organizator
  ani delegat z edycją, bez `?tab=`) ląduje na **Info**: po zaproszeniu pierwsze pytanie
  to kiedy i gdzie. Po dołączeniu strona raz przechodzi na Skład (`zakladkaUstalona`,
  `infoZDomyslu`). Scenariusze, które sprawdzają skład z konta obcego, otwierają
  `?tab=sklad`.
- **Linia statusu bez numeru miejsca:** „Organizujesz i grasz” / „Grasz w tym meczu”.
- **Akcje przy graczu za czerwonym krzyżykiem** (zastępuje D-6): `akcjeGracza` trzyma
  otwarty wiersz, w nim „Usuń z meczu” i „Na rezerwę” (`data-akcje-gracza`).
- **Prośba o dołączenie u gracza** to karta w nagłówku (`border-blue-400/40
  bg-blue-500/10`) z „Anuluj”; stare pole na dole Składu usunięte. Karta próśb
  u organizatora jest ciemna z niebieską ramką, nie jasna. Tekst kończy się na „dostaniesz
  powiadomienie” (bez „pod dzwonkiem”, druga runda).
- **Rękawice w rzędzie kółek:** wolne miejsca bramkarzy (przy podziale miejsc) mają ikonę
  jednej rękawicy (`components/ui/IkonaRekawicy.tsx`), zajęte przez bramkarza dostają ją
  w rogu. Nie emoji 🧤: to para rękawic, na Androidzie rysowana jako dwie osobne.
- **Karta Info:** podpisane przyciski „Do kalendarza” / „Nawiguj” cofnięte w drugiej
  rundzie, wróciły ikony przy wierszach. Termin w jednym wierszu („Piątek, 11 grudnia ·
  18:00–19:30”), bez czasu trwania; godziny są `nowrap`, więc nie rozjeżdżają się.
- **Drużyny:** na Składzie sam przycisk „Podziel na drużyny”, bez napisu „Niebiescy vs
  Czerwoni” (druga runda; w pierwszej przeniesiony do Ustawień, stamtąd zdjęty).
  „Zaproś z grupy” zdjęte z panelu zapraszania.
- **„Wypisali się”** tylko dla `canManageEvent`.
- **Wynik:** wpisanie wyniku także bez `trackResults`, gdy w składzie są co najmniej 2 osoby.
- **Lista meczów:** bez rzędu chipów, „Pokaż najbliżej Ciebie”.
- **Kreator meczu:** „Lista rezerwowa” i „Bramkarze osobno” (z wyborem roli organizatora)
  w zwijanej sekcji „Więcej ustawień” na końcu OSTATNIEGO kroku (druga runda; w pierwszej
  był to koniec kroku 1). `KROK_KREATORA.bramkarze = 3`. Stan `wiecejUstawien`; sekcja
  rozwija się sama, gdy któraś opcja jest włączona albo pole bramkarzy ma błąd.
- **Kreator turnieju:** wpisowe przed „Zasadami gry”; formuła „Inna” z opisem słownym
  zapisuje turniej jako `grupy_puchar` i wysyła opis przez `zglosZyczenieWygladu()`
  (rodzaj `turniej_wyglad`, trafia do `/admin/bledy`). Mail i SMS do zespołu: jeszcze nie.
- **Kafelki turniejów** (`KartaTurnieju`): stała szerokość (`w-full min-w-0`), jedna
  czcionka (22 px) dla każdej nazwy, nazwa zawsze zajmuje wysokość dwóch linii
  (`min-h-[2.5em] line-clamp-2`), linia z miejscem `truncate`, więc kafelki mają równą
  wysokość.
- **Profil:** „Usuń konto” małym szarym tekstem na samym dole, bez czerwieni i ikony.

**Trzecia runda tego samego przeglądu (2026-12-08):**
- **Nagłówek meczu na Info bez terminu i miejsca:** stoją w karcie Info pod spodem, więc
  w nagłówku były drugi raz. Na Składzie i Rozmowie nagłówek dalej je pokazuje, bo tam
  nie ma ich nigdzie indziej. Oba „Zaloguj się” (u góry i w karcie) zostają.
- **Rezerwa:** niebieska plakietka mówi pod spodem „Dostaniesz powiadomienie, gdy
  zwolni się miejsce.” Auto-awansu dalej nie ma (oferta miejsca, patrz domena).
- **Zgłoszenie drużyny do turnieju** (`/turnieje/[id]/zglos`): imię kontaktu wypełnia się
  z profilu (`imieZProfilu()` w `lib/turniejDruzyny.ts`), pola e-mail nie ma, bo
  zgłasza zalogowany, a jego konto ma adres.
- **Kreator, krok 1:** pod polem daty nie ma już drugiej linijki z dniem tygodnia; samo
  pole pokazuje „niedz., 30 sierpnia”. Błąd daty dalej stoi pod polem.
- **Kreator, krok 2:** bez etykiety „Lokalizacja” (tytuł kroku to „Gdzie gracie?”).
  „Dalej” jest przygaszone (`opacity-50`, `data-czeka-na-miejsce`), dopóki nie ma
  miejsca, ale klikalne: kliknięcie pokazuje, czego brakuje.
- **Górny pasek na komputerze = dolny pasek telefonu:** jedno menu Mecze · Szukaj ·
  Turnieje · Ekipy (`NAV_LINKS` w `Header.tsx`). Zniknął podział na „Znajdź mecz /
  Mapa boisk” po lewej i „Mecze / Turnieje / Ekipy” po prawej. Niezalogowany widzi
  Szukaj i Turnieje. „Szukaj” prowadzi na `/mapa?gry=1` i świeci się też na `/wydarzenia`.
- **Edycja meczu chowa dolny pasek** (`<HideBottomNav />`, jak kreator). Przegląd Lovable
  zgłosił, że „Zapisz zmiany” nic nie robi, a pasek zasłania „Anuluj” i „Zapisz”;
  lokalnie zapis przechodzi (okno potwierdzenia, PATCH, powrót na mecz), więc
  podejrzanym jest dotknięcie trafiające w pasek. Do potwierdzenia na telefonie.
- **Panel drużyn:** „Wyłącz skład” to krzyżyk w prawym górnym rogu karty „Składy” (`TeamsPanel`), z oknem
  potwierdzenia, bo podział znika bezpowrotnie. Karta „Propozycje składów” (`TeamProposals`) nie
  pokazuje się, gdy propozycji nie ma; gracz, który może zaproponować, widzi wtedy sam link
  „Zaproponuj podział na drużyny”.
- **Gość bez konta podaje dalej e-mail** (świadomie bez zmian): „e-mail albo telefon”
  wymaga migracji (`dolacz_do_meczu_jako_goscie` żąda e-maila i po nim wykrywa
  duplikaty), a SMS-ów wtedy nie było (od `224` są, za osobną zgodą), więc gość z samym telefonem
  nie dostałby żadnego powiadomienia.

**Zakładka „Ustawienia" znika z paska dla kogokolwiek bez `canManageEvent`** — treść
panelu zawsze była gated (`tab === 'ustawienia' && canManageEvent`), ale sam **przycisk
zakładki** renderował się dla każdego (`EVENT_TAB_LABELS.map(...)` bez filtra), więc ktoś
bez żadnej roli w meczu widział w pasku zakładkę, która po kliknięciu okazywała się pusta.
Pokrewny błąd co „Ustawienia" na `/grupy/[id]` (patrz „Układ `/grupy/[id]`" wyżej) — inny
mechanizm (tam stan nie zerował się między ekipami, tu przycisk zakładki w ogóle nie był
gated), ten sam efekt: widoczny, ale martwy element UI dla kogoś bez odpowiedniej roli.

**Nazwa meczu przeniosła się nad zakładki** — pasek na samej górze to teraz `[Wróć]`
(bez etykiety, sama strzałka) + nazwa (`<h1>` obcinany wielokropkiem), tak jak belka na
`/grupy/[id]`. „Udostępnij"/„Kopiuj", które wcześniej tam stały, przeniosły się **pod
zakładki** — w miejsce, które kiedyś zajmował `<h1>`. To jest świadoma zamiana miejscami,
nie usunięcie: obie pary elementów zostały, zmieniła się tylko ich kolejność w pionie.
Ten pasek nazwy i zakładki dzielą jeden `sticky top-0` kontener (poza zakładką Rozmowa,
z tego samego powodu co na `/grupy/[id]`), a poziome przewijanie zakładek chowa pasek
przewijania (`.scrollbar-hide`).

**Kilka elementów zostaje uniwersalnych** — renderują się niezależnie od aktywnej
zakładki (poza Rozmową, patrz niżej), bo dotyczą całego meczu, nie treści jednej
podstrony: baner odwołania meczu, panel „Mecz gotowy" tuż po publikacji, blok
„Udostępnij"/„Kopiuj" + chipy meczu (data/miejsce/cena/widoczność/grupa), sticky pasek
„Dołącz"/„Obserwuj" na dole ekranu oraz modale (zaproszenie z grupy, wybór grupy, zakres
edycji terminu serii). Bez tego np. osoba przeglądająca zakładkę Rozliczenia nie
widziałaby przycisku dołączenia do meczu. **Karta „Po meczu" (`PoMeczuCard`) NIE jest
uniwersalna** — żyje wyłącznie w zakładce Skład, żeby nie duplikować się z jej własną
treścią (roster, zarządzanie graczami) na każdej innej zakładce.

**Nagłówek meczu od 2026-12-21 (warianty „B2”, „R1”, „O1”, „L1” wybrane przez
właściciela z makiet).** Zastępuje opisy niżej w tym, co dotyczy nagłówka:
- **Karta „Kiedy i gdzie” przeszła do nagłówka**, zaraz pod tytuł (`data-kiedy-gdzie`),
  widoczna na każdej zakładce. Stara karta na zakładce Skład zniknęła, tak samo
  bursztynowa linijka z datą nad tytułem i szary wiersz „sport · miejsce, adres”.
  Wiersz 1: data (`'EEEE, d MMMM'`) i godziny (`data-termin-meczu`), „za 3 h”,
  przycisk kalendarza; organizator i delegat z edycją dotykają daty, żeby otworzyć
  zmianę terminu (`openEditWhen`). Wiersz 2 (`data-miejsce-meczu`): u góry
  `eventLoc.secondary` (miasto, ulica; miasto z przodu składa `adresZMiastemNaPoczatku()`
  z `miastoMeczu()`, a `getEvent()` od 2026-12-21 pobiera do tego `fields.city`), pod nim `eventLoc.primary` (nazwa obiektu)
  ucięta do jednej linii; bez adresu sama nazwa. Obiekt z katalogu prowadzi do
  `/boisko/[id]`, przycisk nawigacji składa `linkDojazdu()`.
- **Linia statusu stała się pigułkami** (`data-pigulki-meczu`): „✓ Grasz” (zielona),
  „Rezerwa · N.” (niebieska, bez zdania o powiadomieniu: rezerwa ma własną sekcję
  w składzie), „Publiczny”/„Prywatny”, cena „X zł / os.” albo „Za darmo” (cena
  zniknęła z rogu licznika). Karty z decyzją (oferta miejsca, prośba czekająca,
  „Wymaga akceptacji”, zniknięty wpis gościa) zostają kartami pod pigułkami.
- **Organizator:** bursztynowe „★ Organizujesz” nad tytułem (`data-organizujesz`)
  zamiast „Organizujesz i grasz” / „Organizujesz, nie grasz w składzie”. Linijka
  „Organizuje X” zniknęła z nagłówka; to samo mówi karta „Organizator” na dole Składu.
- **Licznik:** kółka miejsc stoją OBOK ułamka (siatka `minmax(0, 1.375rem)`, ta sama
  `kolumnySlotow()`), cyfra 48 px zamiast 60 px. Karta jest mniej więcej o połowę niższa.

**Dopisane tego samego dnia (2026-12-21, druga runda):**
- **Rozmowa w stronie.** Zakładka Rozmowa nie przechodzi już od razu na pełny ekran:
  pod nagłówkiem stoi okno czatu o stałej wysokości (`h-[60svh] min-h-[340px]`,
  `data-czat-w-stronie`) z przyciskiem „Pełny ekran”. Dopiero on włącza dawny układ
  (`czatPelny` → `rozmowaPelnoekranowa`, pomiar `useOknoCzatu` tylko wtedy). Na pełnym
  ekranie ikona zwijania (`data-czat-pelny-zamknij`) i strzałka wstecz wracają do
  widoku w stronie; zejście z zakładki zeruje tryb.
- **Wszystkie pigułki w jednym rzędzie w nagłówku** (`data-pigulki-meczu`), drugi
  rząd pod składem zniknął. Kolejność: status („Grasz”, „Rezerwa · N.”, bursztynowe
  „Obserwujesz”), „Publiczny/Prywatny” (organizator i delegat z edycją: otwiera
  `visOpen`), pieniądze (przed meczem cena albo „Za darmo”; po starcie płatnego meczu
  „Rozliczono” / „N osób nie zapłaciło” dla `isOwner || canManagePayments`, „Zapłacono” /
  „Zapłać” dla gracza ze składu), niebieskie „Wymaga akceptacji” (nie dla obcego, który
  widzi kartę z wyjaśnieniem tuż pod spodem), ekipa (`canManageEvent`: otwiera
  `WybierzGrupeDialog`, „Dodaj do ekipy”; pozostali: link do `/grupy/[id]`).
- **Termin zawsze w jednej linii** (`components/events/TerminJednaLinia.tsx`,
  `data-termin-meczu`). Na wąskim telefonie data z godziną i odliczaniem łamała się na
  dwie linie. Komponent mierzy po renderze (`scrollWidth > clientWidth`) i schodzi
  o krok, póki się nie mieści: krótki dzień tygodnia („Śr., 23 grudnia”, pełny miesiąc
  czyta się lepiej niż „gru”), krótki miesiąc („Śr., 23 gru”), bez godziny końca, bez
  pigułki „za N h” (ucięta wygląda jak błąd); dopiero potem wielokropek. Zmiana
  szerokości (obrót, okno) zaczyna od pełnej formy.

**Karta „Kiedy i gdzie" — na górze zakładki Skład, od 2026-08-30 (od 2026-12-21
w nagłówku, patrz wyżej).** Termin
i miejsce były wprawdzie w pasku nagłówka, ale w jednej linijce chipów, gdzie adres
jest `truncate` (urywa się w połowie ulicy), a **dojazdu nie było wcale**: link
„Nawiguj" siedział wyłącznie w okienku otwieranym po dotknięciu miejsca SPOZA
katalogu, więc dla meczu na boisku z katalogu nie istniał w ogóle. Zgłoszone wprost
z sesji QA („brak karty «Kiedy i gdzie» z dojazdem i ucięty adres"). Karta niesie
pełną datę (`'EEEE, d MMMM'` — „Niedziela, 30 sierpnia", nie skrót „Niedz. 30 sie"
z paska), godzinę z czasem trwania, nazwę obiektu i **cały adres bez ucinania**, a do
tego dwie akcje: dojazd (Mapy Google) i dodanie terminu do kalendarza.

Powtórzenie terminu i miejsca względem paska nagłówka jest świadome: pasek jest
identyfikacją meczu widoczną na KAŻDEJ zakładce, a karta odpowiada na pytanie zadawane
przed wyjściem z domu — i musi dać się z niej jednym dotknięciem pojechać na miejsce.
Odnośnik składa `linkDojazdu()` (`lib/utils.ts`): współrzędne mają pierwszeństwo przed
adresem (pinezka postawiona ręcznie ma dokładny punkt, a jej adres z Nominatima bywa
przybliżony do najbliższego budynku), bez jednego i drugiego zwraca `null` zamiast
linku prowadzącego donikąd.

**Akcja stoi przy swoim wierszu, jako ikona — od 2026-09-13.** Pod kartą stał przez
pół dnia rząd trzech przycisków z podpisami: „Nawiguj", „O boisku" i „Do kalendarza".
Na telefonie nie mieściły się w jednej linii, więc łamały się na dwa rzędy, a układ
2+1 sugerował hierarchię, której nie ma. Do tego wszystkie trzy stały POD SPODEM obu
wierszy, choć każdy dotyczy tylko jednego z nich. Zgłoszone wprost („te trzy przyciski
źle wyglądają").

Dziś przy DACIE stoi ikona kalendarza, przy MIEJSCU ikona nawigacji, a **„O boisku"
zniknęło jako osobny przycisk — jego rolę przejęła sama nazwa obiektu**: podkreślona,
w kolorze odnośnika, ze strzałką, i prowadzi na `/boisko/[id]`. Rzecz, w którą i tak
chce się kliknąć, ma być klikalna; osobny przycisk obok niej był obejściem tego, że
nie była. Miejsce SPOZA katalogu nie ma strony, więc nie udaje odnośnika — zostaje
zwykłym tekstem, a ikona dojazdu i tak przy nim stoi.

Ikony bez podpisów niosą `aria-label` i `title`, a ich pole dotyku to pełne 44 px
(WCAG 2.5.5) mimo 20-pikselowej ikony. Znikł przy okazji problem, który poprzednia
wersja rozwiązywała warunkiem na `joinBarVisible`: wypełniony na zielono „Nawiguj"
konkurował wagą z „Dołącz do meczu" w dolnym pasku. Ikona nie konkuruje z niczym,
więc warunek przestał być potrzebny.

**Kalendarz pobiera termin jako plik `.ics`** (`lib/kalendarz.ts`, składany
w przeglądarce, bez backendu i bez paczek); iOS i Android otwierają `text/calendar`
natywnym kalendarzem. **Od 2026-12-21 przycisk otwiera menu** (`PrzyciskKalendarza.tsx`):
„Kalendarz Google” (`linkGoogleKalendarz()`, formularz `calendar.google.com` z czasem
ściennym i `ctz=Europe/Warsaw`) albo „Apple, Outlook (plik .ics)”. Powód: iPhone
otwiera `.ics` zawsze w Kalendarzu Apple, a właściciel trzyma wszystko w Google. Link
Google nie ma `UID`, więc drugie dotknięcie dokłada drugi wpis; aktualizację w miejscu
daje tylko plik. Ten sam wybór (wariant z podpisem `podpis="Do kalendarza"`) stoi na ekranie po zapisie gościa i na stronie „Twój zapis” (`/gracz/przejmij/[token]`). Przycisk jest wypełniony na zielono jak „Nawiguj”: ciemny kafelek
z szarą ikoną wyglądał na wyłączony. Widoczny dla każdego, także niezapisanego — kalendarz bywa tym,
co rozstrzyga, czy da się dołączyć; znika po starcie meczu i przy odwołanym.

Cztery rzeczy w tym pliku są nieoczywiste i mają testy (`__tests__/kalendarz.test.ts`):
`UID` bierze się z `events.id`, więc pobranie po zmianie terminu AKTUALIZUJE wpis
zamiast dokładać duplikat; termin idzie jako czas ścienny z `TZID=Europe/Warsaw`
i pełnym blokiem `VTIMEZONE` (przeliczenie na UTC wymagałoby znajomości przesunięcia
w dniu meczu, a to zmienia się dwa razy w roku); tekst jest escapowany wg RFC 5545
(nieuciekniety przecinek w adresie dzieli wartość na dwie i część klientów odrzuca
cały plik); linie są zawijane po 75 OKTETACH, nie znakach — polskie diakrytyki zajmują
w UTF-8 po dwa bajty. `VALARM` celowo nie ma: przypomnienie wysyła Bojo
(`lib/reminders.ts`), a alarmu wstawionego do telefonu nie dałoby się wyłączyć
w ustawieniach powiadomień.

**Opis meczu zszedł z góry zakładki pod skład — od 2026-09-13.** `event.description`
renderował się jako pierwsza rzecz w zakładce Skład: nad pigułkami, nad kartą „Kiedy
i gdzie" i nad licznikiem miejsc. Opis ma do 1000 znaków (`LIMIT_OPISU`), więc
organizator, który opisał zasady akapitem, spychał termin, adres i „ile zostało miejsc"
pod zgięcie ekranu — czyli te trzy fakty, po które wchodzi się na tę stronę. Ten sam
argument zdjął stąd wcześniej „Udostępnij"/„Kopiuj". Dziś opis stoi jako karta
**„O meczu"** pod składem i pod blokami stanu (wypisanie się, rezerwa, oferta miejsca):
dla niezapisanego te bloki nie renderują nic, więc opis wypada tuż pod licznikiem,
a zapisany dostaje najpierw swoje wyjścia.

**Nad kartą stoi jednak „Prośby o dołączenie" — od 2026-09-11.** Karta z prośbami
(organizator/delegat, mecz z `requireApproval`) była wcześniej POD „Kiedy i gdzie",
więc na telefonie trzeba było przewinąć całą kartę z datą, adresem i przyciskami
„Nawiguj"/„O boisku", żeby w ogóle zobaczyć, że ktoś czeka na akceptację. Zgłoszone
wprost. Kolejność wynika z tego, co te dwie karty robią: prośba czeka na DECYZJĘ
organizatora, a termin i adres są informacją, którą on zna na pamięć (potrzebuje jej
gracz przed wyjściem z domu, i wciąż ma ją nad składem). To ta sama zasada, co przy
plakietce z liczbą meczów na ikonie „Mecze" w dolnej nawigacji — akcja do wykonania
nie może zniknąć pod informacją.

**Zakładka Rozmowa nie pokazuje nic poza oknem czatu** — baner odwołania, „Mecz gotowy",
blok „Udostępnij"/chipy i sticky pasek dołączenia mają jawny warunek `tab !== 'rozmowa'`.
Bez niego uniwersalne elementy zaśmiecały jedyny ekran, który ma wyglądać jak zwykły czat.
Zakładka nosi różową plakietkę z liczbą nieprzeczytanych, tym samym mechanizmem co
Rozmowa/Tablica w `/grupy/[id]` (patrz „Kropki na »Moje« i »Grupy«" wyżej) —
`kluczRozmowyWidziano()`, własne komentarze wyłączone z liczenia.

**Zakładka Wynik pokazuje treść uczestnikowi, nie tylko organizatorowi, zanim mecz się
zacznie.** Przed poprawką pusty ekran widział każdy, kto nie jest organizatorem/`can
ManageSquad` — trzy warunkowe bloki w `wynikFormSection` wymagały tej roli albo
`resultsAvailable`, a zwykły uczestnik przed startem meczu nie spełniał żadnego. Dziś
uczestnik widzi ten sam komunikat „Wynik pojawi się po zakończeniu meczu", co organizator
(z inną treścią — organizator widzi „Wynik można wpisać po rozpoczęciu…").

Karta „Po meczu" wskazuje zadania na innych zakładkach, więc jej przyciski **przełączają
zakładkę zamiast (albo obok) przewijania** — `onWpiszWynik` woła `goToTab('wynik')`,
`handleZaprosGosciaPoMeczu()` woła `goToTab('sklad')` przed `setRosterOpen(true)` i
`scrollIntoView`. Bez tego klik z innej zakładki niż cel trafiał w treść, która nie była
jeszcze zamontowana w DOM. Pełny opis → sekcja „Karta »Po meczu«" wyżej.

**Podział na drużyny renderuje się w dwóch zakładkach naraz** — Skład (jako domyślnie
zwinięty panel z przyciskiem „Podział na drużyny" ▾, stan `druzynyOtwarteWSkladzie`) i
Wynik (zawsze rozwinięty, bo to jej główna treść). To nie są dwie kopie: obie zakładki
renderują dokładnie ten sam JSX (`druzynySection`, wydzielony ze `skladWynikSection`) na
tym samym stanie z rodzica (`teamA`/`teamB`/handlery `TeamsPanel`), więc zmiana w jednym
miejscu — przypisanie gracza, losowanie, publikacja — jest natychmiast widoczna w drugim
bez żadnej synchronizacji: to dosłownie ten sam stan React, wyświetlony dwa razy.

**Rozmowa meczu jest domknięta REGUŁĄ W BAZIE, nie tylko warunkiem w komponencie**
(migracja `120`). Do tej pory polityka SELECT na `event_comments` brzmiała
`USING (deleted_at IS NULL)` — bez warunku na osobę, więc treść rozmowy dowolnego meczu,
także prywatnego, dało się pobrać jednym zapytaniem do REST-a bez zakładania konta.
`czy_widzi_rozmowe_meczu()` jest lustrem `mozeWidziecRozmowe` z `EventDetailClient`
(uczestnik — każdy wpis w `event_participants`, także oczekujący i obserwujący —
organizator, członek ekipy meczu) i stoi teraz w politykach SELECT oraz INSERT: pisać
w rozmowie może tylko ten, kto ma prawo ją czytać. Człon `OR auth.uid() = user_id`
w polityce SELECT stoi POZA tym warunkiem — inaczej autor, który zdążył wypisać się
z meczu, wpadłby przy kasowaniu własnej wiadomości w pułapkę opisaną w `100`
(polityka SELECT rządzi też widocznością wiersza PO zmianie, a kasowanie jest miękkie).

`RozmowaWydarzenia.tsx` to ten sam mechanizm i wygląd co `RozmowaGrupy.tsx` (chronologia
rosnąca, grupowanie wiadomości tej samej osoby, separatory dni, własny scroll z
auto-przewijaniem i przyciskiem powrotu, composer pod listą), ale **bez przypinania i bez
moderacji** — dane to płaskie `event_comments` (`lib/comments.ts`), bez kolumny na
przypięcie i bez odpowiednika `can_moderate_wall` na poziomie meczu. Każdy usuwa
wyłącznie swoją wiadomość, tak jak w dawnym `EventComments`. **Widoczna dla uczestników,
organizatora (bez względu na to, czy sam gra) i — gdy mecz jest przypięty do ekipy — dla
całej ekipy** (`myParticipation || isOwner || czlonekGrupyMeczu`, ten ostatni z osobnego
`isGroupMember()` doładowanego razem z `groupInfo`) — dawne komentarze widzieli wyłącznie
zapisani uczestnicy, co odcinało organizatora niegrającego i resztę ekipy od rozmowy
o własnym meczu. Na tej zakładce strona zachowuje się jak `/grupy/[id]` na Rozmowie:
dostaje stałą wysokość widocznego okna minus pasek nawigacji i `overflow-hidden`, żeby
czat sięgał dokładnie nad pasek. **`BottomNav` NIE znika** — patrz niżej.

**Wysokość ekranu czatu bierze się z `visualViewport`, nie z `100dvh`**
(`lib/oknoCzatu.ts`, hak `useOknoCzatu()` w `EventDetailClient` i `GroupDetailClient`).
Na iOS-ie `dvh` zostaje takie samo, a przeglądarka tylko przesuwa widoczne okno w górę,
żeby odsłonić pole tekstowe — i przesuwa je z zapasem, przez co composer zatrzymywał się
kilkadziesiąt pikseli NAD klawiaturą, a pod nim świeciło tło strony (zgłoszone na
iPhonie 15 Pro). `visualViewport.height` kurczy się razem z klawiaturą na obu systemach,
więc korzeń strony dostaje tę wysokość w pikselach i nie ma już czego przewijać.
Od wyniku odejmuje się `var(--bottom-nav-h)` — pasek nawigacji zostaje na ekranie czatu,
więc composer ma usiąść nad nim. Bez pomiaru (SSR, brak API) styl jest `undefined`
i zostaje `WYSOKOSC_CZATU_BEZ_POMIARU`, czyli ta sama arytmetyka na `dvh`.

**Jedyny odstęp pod composerem to `odstepNadPaskiem()`** — dokładnie tyle, ile guzik
„Nowy" WYSTAJE ponad pasek nawigacji (`-mt-4` plus `ring-4` w `BottomNav.tsx`, ~20 px).
`--bottom-nav-h` opisuje sam pasek, więc bez tej poprawki pole do pisania wchodziło pod
guzik i wyglądało na wciśnięte za nisko (zgłoszone ze zrzutem). Przy otwartej klawiaturze
odstęp znika: paska wtedy nie widać, a pusty pas nad klawiaturą to błąd z rundy
wcześniej. Wcięcia na kreskę gestów kontenery rozmów nie mają wcale — niesie je pasek.

**Pomiar powtarza się z opóźnieniem** (`MS_NA_USTABILIZOWANIE`, 400 ms) po każdym
zdarzeniu widocznego okna, a nasłuch obejmuje też `focusin`/`focusout`. Powód: iOS
potrafi zmienić wysokość widocznego okna JUŻ PO ostatnim zdarzeniu, które o tym
zawiadamia — pływający pasek adresu Safari zwija się chwilę po wjeździe klawiatury.
Bez powtórki pomiar zostawał za mały na stałe.

**`viewport.interactiveWidget` w `app/layout.tsx` MA BYĆ `resizes-visual`** — pilnuje tego
`klawiaturaAndroid.test.ts`. Stało tam `resizes-content`, czyli odwrotność, i kosztowało
dwie rzeczy naraz:

- **możliwość PISANIA W CAŁEJ APLIKACJI**: klawiatura mrugała i zamykała się natychmiast
  po dotknięciu pola (zgłoszone wprost — „nie wyświetla klawiatury ani przy pisaniu, ani
  przy wyszukiwaniu w wiadomościach"). `resizes-content` kurczy layout, więc otwarcie
  klawiatury przelicza `svh`/`dvh` i przestawia stronę pod palcem: pole ze skupieniem
  wyjeżdża z widoku, przeglądarka chowa klawiaturę, layout wraca i cykl startuje od nowa;
- **dolna nawigacja jechała NAD klawiaturę** zamiast schować się za nią (zgłoszone ze
  zrzutem) — `fixed bottom-0` trzyma się dołu layoutu, a ten właśnie się skurczył.

Wartość jest podana JAWNIE, bo samo usunięcie klucza nie wystarczyło: Chrome na Androidzie
nadal domyślnie kurczy layout. iOS zachowuje się jak `resizes-visual` bez względu na ten
klucz, więc jawna wartość stawia oba systemy na jednej ścieżce.

**`useOknoCzatu` cofa przewinięcie strony (`scrollTo(0, 0)`) TAKŻE w trakcie pisania.**
Przez jedną wersję ten reset był pomijany, gdy skupienie siedziało w polu — hipoteza, że
to programowe przewinięcie każe Androidowi chować klawiaturę. Winne było
`resizes-content`, a pominięcie kosztowało iOS: przeglądarka przewija stronę, żeby
odsłonić pole, i bez cofnięcia tego nad klawiaturą świecił pusty kawał tła, a nagłówek
rozmowy i composer wyjeżdżały za ekran (zgłoszone ze zrzutem). Strona ma dokładnie
wysokość widocznego okna, więc nie ma tam czego przewijać — reset jest przywróceniem
stanu, nie ruchem.

Zepsutej klawiatury nie widać poza telefonem: ani `tsc`, ani Vitest, ani Playwright nie
mają klawiatury ekranowej. Objaw, który `resizes-content` „naprawiało" (pusty pas pod
composerem), widać natychmiast — dlatego decyzja siedzi w teście, nie w komentarzu.

**Klawiatura zeruje `--bottom-nav-h`.** `useZnacznikKlawiatury()` (w `BottomNavGate`)
stawia `data-klawiatura="1"` na `<html>`, a `globals.css` zbija na ten czas zmienną do
zera i chowa sam pasek. Powód: paska wtedy nie widać, więc rezerwowanie mu miejsca
zrobiłoby pusty pas między composerem a klawiaturą — dokładnie to, czego ta cała
mechanika unika. Jedno wyrażenie
(`calc(<widoczne okno> - var(--bottom-nav-h))`) obsługuje przez to oba stany, a kontenery
rozmów nie mają już własnych wcięć na pasek gestów: niesie je pasek nawigacji.

**Guzik „Wyślij" nie zabiera skupienia polu** (`bezZabieraniaSkupienia` w `lib/czat.ts`,
`preventDefault()` na `mousedown`, wszystkie trzy composery). Bez tego dotknięcie guzika
blurowało pole: klawiatura się chowała, ekran czatu natychmiast rósł do pełnej wysokości
i guzik uciekał spod palca, ZANIM zdążył dojść `click` — z zewnątrz wyglądało to tak, że
pierwsze dotknięcie tylko chowa klawiaturę, a wysłać da się dopiero za drugim razem
(zgłoszone wprost). Przy okazji klawiatura zostaje otwarta po wysłaniu, jak w każdym
komunikatorze. Pilnuje tego `guzikWyslij.test.ts`.

Otwarcie klawiatury dociąga też listę na dół
(`RozmowaWydarzenia`/`RozmowaGrupy`/`DmRozmowaClient`, prop `klawiatura`) — lista
kurczy się od dołu przy niezmienionym `scrollTop`, więc najnowsza wiadomość uciekała pod
krawędź dokładnie w chwili, gdy ktoś zaczynał na nią odpowiadać. Kto czytał starsze
wiadomości (`atBottom === false`), zostaje przy nich.

## Uprawnienia w grupie i lądowanie zaproszenia `/g/[kod]`

**Cztery niezależne przełączniki** (`can_manage_members`, `can_create_events`,
`can_invite`, `can_moderate_wall`, migracje `092`/`096`) — panel „Uprawnienia", dostępny
z dwóch miejsc: rozwijany przy członku w zakładce Skład i w osobnej zakładce
„Uprawnienia" na `/grupy/[id]/edytuj` (akordeon, rozwijany po imieniu). Obie ścieżki
widoczne wyłącznie założycielowi (RLS pozwala zmieniać te kolumny tylko jemu). Pełny
model → [docs/domena.md § Uprawnienia w grupie](./domena.md#uprawnienia-w-grupie).

Strona ustawień grupy (`/grupy/[id]/edytuj`) ma od tej zmiany zakładki: **Ogólne**
(nazwa, sport, miasto, boisko, opis, okładka, strefa niebezpieczna), **Zaproszenia**
(link, kod, rotacja kodu) i, wyłącznie dla założyciela, **Uprawnienia**.

**`/g/[kod]` to dziś lądowanie, nie sam redirect.** Serwerowy `page.tsx` czyta grupę,
najbliższy mecz i (gdy w adresie jest `?od=<uuid>`, zweryfikowane w bazie) imię
zapraszającego kluczem anonimowym — `groups` i `group_members` są publicznie czytelne,
więc to działa bez konta. `ZaproszenieClient.tsx` renderuje to wszystko i, dla
wylogowanego, formularz rejestracji (`AuthForm` w trybie `signup`, `next` wskazuje
z powrotem na `/grupy/[id]?dolacz=<kod>&od=<uuid>`) — dokładnie ta sama miękka ścieżka,
co przejęcie wpisu gościa (`/gracz/przejmij/[token]?auto=1`). Zalogowany odwiedzający
jest przekierowany od razu, bez migania tego widoku; `GroupDetailClient` widząc
`?dolacz=` dołącza go kodem automatycznie (`dolacz_do_grupy_kodem()`, migracja `094`)
i czyści adres.

**Najbliższy mecz ekipy da się wziąć bez konta — od 2026-09-25 (W-8, decyzja
właściciela D-1, [faza1-przejscie-e2e-plan.md](./faza1-przejscie-e2e-plan.md)).** Karta
„Najbliższy mecz” na `/g/[kod]` ma przycisk „Zapisz się na ten mecz bez konta →”
prowadzący na `/wydarzenia/{id}` (kanoniczny link meczu, działa też dla meczu
prywatnego), gdzie działa zwykły zapis gościa. Wcześniej zaproszenie do ekipy wymagało
konta, zanim ktokolwiek dowiedział się, jak zagrać w czwartek, choć sam mecz przyjmuje
zapis bez niego. Formularz konta zostaje pod spodem i nadal jest głównym wezwaniem
strony (konto = członkostwo w ekipie). Licznik „N/M miejsc” na tej karcie liczy przez
`liczZajeteMiejsca()` (`lib/zajeteMiejsca.ts`): bez rezerwy, bez czekających i **bez
obserwujących** (do tej zmiany ich doliczał); „dziś” to dzień w Polsce
(`terazWPolsce()`), nie w UTC. Test: `__tests__/zaproszenieDoEkipy.test.tsx`.

Stare linki `/grupy/[id]?join=1` (bez kodu) nadal się otwierają, ale
pokazują komunikat, że trzeba poprosić o nowy — bez kodu dołączenie od tej migracji nie
jest już możliwe (patrz niżej).

**Dołączenie do grupy wymaga kodu — zawsze.** Migracja `094` zdjęła politykę INSERT na
`group_members`, którą wcześniej wystarczało obejść, znając samo UUID grupy (publicznie
czytelne). Jedyne drogi wejścia: `dolacz_do_grupy_kodem()` (trzeba znać kod),
`dodaj_czlonka_do_grupy()` (trzeba mieć `can_manage_members`) i trigger przy założeniu
grupy. `joinGroup()` (surowy INSERT) zostało usunięte z `lib/groups.ts` —
zastępuje je `joinGroupByCode()`.

---

## Scalona wyszukiwarka: `/mapa` jest dziś celem „Szukaj"

Od 2026-08-23 dolna nawigacja prowadzi „Szukaj" na `/mapa` (dawniej `/wydarzenia`) —
`BottomNav.tsx` zmienia href, `MapaClient.tsx` przejmuje po `EventsListClient.tsx`
gaszenie pomarańczowej kropki „nowe wydarzenia w pobliżu" (`KLUCZ_WYDARZENIA_WIDZIANO`)
i plakietkę „Nowość" na kartach meczów (`isNew`/`widzianoWczesniej`, ten sam wzorzec).
Powód: dawne `/wydarzenia` i `/mapa` były dwoma osobnymi implementacjami tego samego
pytania („co jest grane / gdzie się gra") — Gry↔Obiekty na `/wydarzenia` NAWIGOWAŁO na
`/mapa`, więc przełączenie kosztowało przeskok strony i gubiło ustawienia.

**Pasek ma dziś JEDEN, stały kształt niezależnie od trybu** (`SearchToolbar` w
`VenueExplorer.tsx`) — trzy kontrolki, bo odpowiadają na trzy różne pytania:

| Kontrolka | Pytanie | Uwaga |
|---|---|---|
| `Gry \| Obiekty` (`SegmentedToggle`) | NA CO patrzę | pełny przełącznik, zmienia dane |
| `Lista \| Mapa` (`SegmentedToggle` z `icon`) | JAK patrzę | świadomie WIDOCZNY przełącznik, nie mały guzik z ikoną (guzik nie mówi, w jakim stanie jest teraz — przełącznik pokazuje oba naraz). Od 2026-09-14 segmenty niosą IKONY (`List`/`Map`, kwadraty 36×36) zamiast napisów, bo pasek łamał się na telefonie na dwa wiersze; kształt przełącznika, czyli to, co odróżnia go od guzika, zostaje. Nazwa dostępna dalej brzmi „Lista"/„Mapa" (`aria-label`) — scenariusze klikalności celują w `getByRole('radio', { name: 'Lista' })` |
| Ikona filtrów, z plakietką liczby aktywnych | CZEGO SZUKAM | reszta (miejscowość + promień, sport, nawierzchnia, „Gry dziś", wolne miejsca) zjeżdża do arkusza |

**Dzwonka alertu w tym pasku NIE MA** — stał tu przez jeden dzień (2026-09-14) i wypadł
tego samego dnia na rzecz podpisanego przycisku nad listą; uzasadnienie w sekcji „Alert
o nowym meczu w okolicy".

Sport, „Wolne miejsca"/„Za darmo" (tryb gier) i „Gry dziś" (tryb obiektów) **przeniosły
się z paska do arkusza filtrów** — wcześniej stały jako osobne pigułki i przełączenie
Gry↔Obiekty przestawiało je miejscami (zgłoszone wprost). Sport aplikuje się teraz na
szkicu, razem z resztą arkusza (`draftSports`), zamiast natychmiast po kliknięciu —
jedna reguła „Pokaż N" dla całej zawartości modala, nie dwie różne.

### Widok listy (mobile) — nowość

**Kadr startowy mapy meczów pokazuje WSZYSTKIE mecze, a przy znanej lokalizacji —
okolicę gracza** (`dopasujKadr()` w `GamesMarkersLayer`). Zgłoszone wprost: mapa
otwierała się „w miejscu, które jest pomiędzy meczami, z mocnym przybliżeniem".

Przyczyna nie była w matematyce kadru, tylko w MOMENCIE jego liczenia. `VenueExplorer`
trzyma mapę zamontowaną, ale z `display: none`, gdy wybrany jest widok „Lista" — żeby
Leaflet nie gubił kadru przy każdym przełączeniu. Kontener ma wtedy 0×0, a `fitBounds`
na zerowym kontenerze liczy MAKSYMALNE przybliżenie i środek prostokąta, czyli dokładnie
punkt pomiędzy meczami. `invalidateSize()` po przełączeniu na mapę naprawiało rozmiar,
ale nikt nie powtarzał dopasowania.

Dziś `dopasujKadr()` odmawia pracy przy kontenerze mniejszym niż 80 px (próg, nie `> 0`
— kontener w trakcie pokazywania potrafi mieć kilka pikseli) i dopisuje się na zdarzenie
`resize` Leafleta, które emituje `invalidateSize()`. Kadr liczy się więc dokładnie wtedy,
gdy jest co mierzyć. `maxZoom` zszedł z 14 na 13: przy jednym meczu `fitBounds` dobijał
do sufitu, a widok ulicy nie mówi nic o tym, gdzie ten mecz jest w mieście.

**Z lokalizacją gracza** (`gamesUserPos`) kadr obejmuje jego pozycję i mecze w promieniu
25 km. Gdy w tym promieniu nie ma nic, pokazujemy wszystko — „pusto w promieniu 25 km"
jest gorszą odpowiedzią niż „najbliższy mecz jest tutaj".

Pilnuje tego `e2e/mapa-kadr-startowy.klikalnosc.spec.ts` (dwa mecze po przeciwnych
stronach Polski; przy dopasowaniu do zerowego kontenera żadna pinezka nie jest w kadrze).

**`/mapa` otwiera się na OTWARTYCH MECZACH w liście, nie na katalogu boisk** (od
2026-08-26). Wcześniej domyślny był katalog, a gry wymagały `?gry=1`. Dolna nawigacja
obchodziła to własnym adresem (`hrefPelny: '/mapa?gry=1'`), ale każde INNE wejście —
kropka „Nowa gra w promieniu 5 km", udostępniony link, wynik z wyszukiwarki — lądowało
na obiektach, czyli na odpowiedzi na inne pytanie niż „w co mogę dziś zagrać". Katalog
~33 tys. obiektów z OSM jest podstawą pod SEO i „zorganizuj tutaj"; pierwszym ekranem dla
gracza są mecze (zgłoszone wprost).

Semantyka parametru odwrócona: `showGames = searchParams.get('gry') !== '0'`, a przy
wyjściu z gier w adresie ląduje `gry=0` (wcześniej gry zostawiały `gry=1`). Widok idzie za
trybem — `useState(showGames ? 'lista' : 'mapa')` — więc gołe `/mapa` to lista kart
z liczbą graczy, nie oddalona mapa ze skupiskami.

**Druga połowa tej zmiany jest równie ważna:** wszystkie wejścia, które naprawdę chcą
katalogu, mówią to teraz wprost adresem `?gry=0` — „Mapa boisk" w nagłówku i stopce,
landing, `/jak-dziala-bojo`, `/dlaczego-bojo`, strony `/boiska/*` i `/[sport]/[miasto]`,
powrót ze strony boiska (`backHref`), panele obiektu w `/admin` oraz **przełącznik
„Obiekty" na `/wydarzenia`** — ten ostatni bez `gry=0` odsyłałby z powrotem do gier.
Pilnuje tego `e2e/szukaj-domyslnie-mecze.klikalnosc.spec.ts`, sprawdzając obie strony
zamiany.

**Pusta lista obiektów nie jest ślepym zaułkiem — dobiera się SAMA, po współrzędnych**
(`components/map/PustaListaObiektow.tsx` + `pokazWokol()` w `VenueExplorer`).

Przy oddalonej mapie lista jest pusta Z ZAŁOŻENIA: w trybie skupisk z bazy lecą same
liczby w siatce, nie obiekty. Ten ekran przeszedł trzy wcielenia i warto znać powód
każdego kroku:

1. **Jeden przycisk „Przybliż tam, gdzie jest ich najwięcej"** — odpowiadał na pytanie,
   którego nikt nie zadaje (gracz nie szuka największego skupiska pinezek w Polsce), i
   kazał naprawić stan mapy, której w widoku „Lista" nawet nie widać. Został jako cichy
   odnośnik na końcu.
2. **Kafelki miast z liczbami z `fields.city`** — i tu skończyły się domysły. Zrzut
   z produkcji (2026-08-27) pokazał, ile ta kolumna jest warta: katalog ma **38 314
   obiektów**, a wszystkie największe miasta razem **~900** (Warszawa 303, Łódź 164,
   Poznań 54). Backfill lokalizacji (`scraper/backfill_lokalizacja.py`) przeszedł po
   jakichś **dwóch procentach**, więc kafelek kłamał liczbą I dowoził do garstki zamiast
   do wszystkiego, co w mieście jest. Kafelki, podpowiedzi miast w szukajce,
   `policzBoiskaWMiastach()`, `getFieldsWMiescie()` i `lib/miasta.ts` — wszystko usunięte.
3. **Dziś lista wypełnia się sama**, po `lat`/`lng`, które ma KAŻDY obiekt:
   - zgoda na lokalizację już udzielona → okolica gracza (`pozycjaBezPytania()`),
   - bez zgody → okolica Poznania (`POZNAN` w `lib/startowyPunkt.ts` — miasto, w którym
     Bojo startuje; środek geograficzny Polski to pole pod Łodzią, gdzie katalog nie ma
     nic ciekawego),
   - pusto wokół gracza → i tak pokazujemy Poznań, bo „pusto" nie jest odpowiedzią.

   Promień 15 km (`PROMIEN_LISTY_KM`), sortowanie po `distanceKm` — `kadrWokol()` daje
   KWADRAT (baza nie ma PostGIS), więc dopiero sortowanie robi z tego użyteczną kolejność.

**O zgodę na lokalizację NIE prosimy przy wejściu.** `pozycjaBezPytania()` (`lib/geo.ts`)
pyta Permissions API i pobiera pozycję tylko wtedy, gdy zgoda już jest; w przeciwnym razie
zwraca `null` i lista idzie na Poznań. Prośba z zaskoczenia przy starcie strony jest
odruchowo odrzucana, a odrzuconej zgody nie da się cofnąć inaczej niż w ustawieniach
przeglądarki — jedno niepotrzebne pytanie psuje tę drogę na trwałe. Pyta dopiero przycisk,
który człowiek nacisnął sam.

Pilnuje tego `e2e/pusta-lista-obiektow.klikalnosc.spec.ts`.

Do 2026-08-23 `/mapa` na telefonie było wyłącznie mapą: przewijana lista obiektów/meczów
istniała tylko na desktopie (`<aside>`, `hidden md:flex`), bo tam jest miejsce na pasek
boczny obok mapy. Telefon dostawał jedną kartę — tę, której pinezkę dotknięto — i żadnego
sposobu przejrzenia wyników jak listy.

`widok: 'lista' | 'mapa'` (lokalny stan, bez synchronizacji z URL — nie ma tu nawigacji
do zachowania) rządzi tym samym `<aside>`, który wcześniej był desktop-only:
`widok === 'lista'` pokazuje go na PEŁNĄ szerokość na obu breakpointach (bez mapy obok);
`widok === 'mapa'` wraca do dotychczasowego układu (mobile: mapa + jedna karta; desktop:
lista + mapa obok siebie, bez zmian). Mapa **nie jest odmontowywana** przy przełączeniu
na listę (`hidden`, nie unmount) — Leaflet trzyma kadr/zoom we własnej instancji, a nie
w stanie Reacta, więc odmontowanie zerowałoby widok do całej Polski przy każdym powrocie.
`mapInstance.invalidateSize()` (w `useEffect` po `widok`) doprowadza canvas do właściwego
rozmiaru po powrocie z `display: none`, gdzie miał zerowy rozmiar.

## Układ `/mapa` — szukanie, filtry, powrót z boiska

**Szukanie po tekście działa poza bieżącym kadrem.** Wcześniej pole szukania filtrowało
wyłącznie `allFields` — to, co i tak było już wczytane dla widocznego fragmentu mapy: przy
oddaleniu (tryb skupisk) ta lista jest pusta, więc szukanie nic nie znajdowało; przy
przybliżeniu ograniczało się do tego, co widać, więc wpisanie miasta spoza kadru też nic
nie dawało. Od dwóch znaków zapytania (debounce 300 ms) `VenueExplorer` woła
`searchExplorerFields()` z `lib/api.ts` — funkcję, która już istniała (używają jej
pickery lokalizacji), tylko nigdy nie była tu wpięta — i mapa robi `fitBounds` do
wyników. Tryb skupisk wyłącza się na czas aktywnego szukania niezależnie od przybliżenia.

**Własne przyciski +/- przybliżenia — `components/map/ZoomButtons.tsx`, od
2026-08-30.** `MapContainer` ma `zoomControl={false}`: domyślna kontrolka
Leaflet trzyma się na stałe górnego lewego rogu, który na mobile zajmuje
nakładka szukania/filtrów. Efekt: na mapie nie było ŻADNEGO sposobu
przybliżenia poza kółkiem myszy/gestem szczypania — zgłoszone wprost jako
„brak kontrolek +/- na /mapa". `ZoomButtons` to ten sam wzorzec co
`LocateMeButton` (`map`+`className` z pozycją zależną od kontekstu): stoi
w lewym dolnym rogu, symetrycznie do `LocateMeButton` po prawej, z tym samym
odstępem od dolnej nawigacji na mobile (`bottom-28 md:bottom-6`). Ten sam
komponent dołożony też do `GamesMapCanvas.tsx` (osadzona mapa w
`/wydarzenia`).

**Kółko myszy/trackpada nie przeskakuje już kilku poziomów naraz.** Domyślne
`wheelPxPerZoomLevel` Leafleta (60) oznacza, że jeden gest na trackpadzie —
który potrafi wysłać duże `deltaY` na raz — przeskakiwał 3-4 poziomy
przybliżenia jednym ruchem. Zgłoszone wprost. `wheelPxPerZoomLevel={240}` na
`MapContainer` (w obu miejscach, `VenueExplorer.tsx` i `GamesMapCanvas.tsx`)
wymaga więcej przewinięcia na jeden poziom.

**Dwie poprawki z 2026-08-27, obie na to samo zgłoszenie** („po wyszukaniu np. »poznan«
w widoku mapy nie działa rozbijanie zgrupowanych pinesek i wgl całość się pierdoli"):

- **Kółka skupisk znikają na czas szukania.** `trybSkupisk` był liczony poprawnie
  (`search.trim().length < 2 && zoom < ZOOM_SKUPISK`), ale `WarstwaSkupisk` renderowała
  się bezwarunkowo, a efekt pobierający dane dla kadru wychodzi wcześniej, gdy trwa
  szukanie („aktywne szukanie ma własne źródło"), więc `skupiska` nigdy nie było
  czyszczone. Po wpisaniu miasta mapa doleciała do wyników — i NA wynikach leżały kółka
  z liczbami sprzed szukania. To wyglądało jak zepsute rozbijanie grup, bo mapa ma dwa
  różne grupowania, których użytkownik nie odróżnia: kółko ze skupiska tylko przybliża
  (`flyTo(zoom + 3, max 14)`, czyli po `fitBounds` do wyników na przybliżeniu 15
  ODDALA), a grupę z `L.markerClusterGroup` klik naprawdę rozbija.
- **Szukanie przestało gubić ogonki.** Lokalny filtr tekstowy robił
  `name.toLowerCase().includes(q)`, więc „poznan" nie zawierało się w „Orlik Poznań"
  i filtr wyrzucał WSZYSTKO, co przyszło z serwera. Dziś idzie przez `foldText()`
  /`foldedIncludes()` z `lib/searchText.ts` — helper istnieje od tego samego błędu na
  `/wydarzenia` („pilka" nie znajdowało „piłka nożna"), tylko nigdy nie był wpięty
  w mapę.

**Strona serwera domknięta migracją `126`.** Sam filtr lokalny nie wystarczał: to filtr
NA TYM, co przyszło z serwera, a serwer nie zwracał nic. `searchExplorerFields()` robił
`ilike '%poznan%'` na `name`/`address`, a Postgres porównuje znak po znaku — „poznan" nie
jest zgodne z „Poznań". Wpisanie miasta zwracało ZERO wyników przy 38 tysiącach obiektów
w katalogu. Dziś `fields` ma kolumnę generowaną `szukaj_norm` (nazwa + adres, małymi
literami, bez ogonków) z indeksem GIN po trigramach, a zapytanie idzie po niej, z frazą
przepuszczoną przez ten sam `foldText()`.

**Obie strony MUSZĄ składać tekst identycznie** — `translate()` w migracji i `foldText()`
w przeglądarce. Filtr lokalny przepuszcza dalej to, co znajdzie serwer, więc rozjazd
którejkolwiek strony wycina wyniki po cichu.

`searchExplorerFields()` ma wyjście awaryjne na stare `or(...)`, gdy kolumny jeszcze nie
ma — migracje puszcza się w Bojo ręcznie, a szukajka nie może wywalać się na czerwono
tylko dlatego, że migracja czeka w kolejce. Rozpoznaje po kodzie `42703` (Postgres) albo
`PGRST204` (pamięć podręczna schematu PostgREST).

Pilnuje tego `e2e/szukanie-skupiska.klikalnosc.spec.ts` (kółka skupisk i filtr lokalny)
oraz `src/__tests__/szukanieBezOgonkow.test.ts` (zapytanie do bazy i wyjście awaryjne).

**Pinezki na mapie i lista mają OSOBNE źródła — od 2026-08-27.** Zgłoszone wprost:
„pinezki znikają". Lista startowa (okolica gracza albo Poznania, dobierana przy wejściu)
wpisywała się w `searchResults`, a z tego samego pola żyły pinezki
(`searchResults ?? allFields`). Po wejściu do katalogu mapa pokazywała więc Poznań
NIEZALEŻNIE od tego, dokąd użytkownik przewinął — nad Krakowem pinezki po prostu znikały,
bo te jedyne, które istniały, leżały 400 km dalej. Dziś:

- `searchResults` znaczy WYŁĄCZNIE „wynik szukania po tekście",
- `listaStartowa` to osobny stan, widziany tylko przez LISTĘ i tylko w trybie skupisk
  (gdy `allFields` jest puste z założenia),
- `fieldsNaMapie` (mapa) = kadr albo wyniki szukania; `fields` (lista) = to samo plus
  wspomniany wyjątek. Wspólna funkcja `zastosujFiltry()` trzyma oba w zgodzie — rozjazd
  znaczy „widzę pinezkę, której nie ma na liście".

**Filtry katalogu zatwierdzają się JEDNYM `updateParams`.** Zgłoszone wprost: „filtry się
resetują". `onApply` wołał cztery settery pod rząd (`setVenueTypes`, `setSurfaces`,
`setSports`, `setOnlyGamesToday`), a każdy budował nowy adres z `searchParams`, które
**nie odświeża się synchronicznie**. Cztery wywołania czytały więc ten sam stan sprzed
kliknięcia i nadpisywały się nawzajem: wygrywało ostatnie (`today`), a Sport, Typ
i Nawierzchnia znikały dokładnie w chwili zatwierdzania. Dlatego filtry NIE mają dziś
setterów per pole — arkusz oddaje wszystkie pola naraz.

Obie poprawki pilnuje `e2e/mapa-pinezki-i-filtry.klikalnosc.spec.ts`.

**Przycisk „Filtry" ma dziś 44×44 px, chipy filtrów niosą `aria-pressed` — od
2026-08-30.** Przycisk był `h-9 w-9` (36 px) — poniżej progu WCAG 2.5.5 i mniejszy
niż sąsiedni `LocateMeButton`, z którym stoi w jednym rzędzie. Grupy
przełączalnych przycisków w `VenueExplorer.tsx` (sport w trybie gier, sport w
trybie katalogu, nawierzchnia) dostały `aria-pressed`, żeby czytnik
ekranu mówił, który wybór jest aktywny — `TogglePill` (`components/ui/FilterPill.tsx`)
już to miał, tylko nie te przyciski w arkuszu filtrów.

**Pinezki z kadru nie znikają już po szukaniu, które trafiło w zero wyników —
`UnifiedLocationPickerImpl.tsx` (piker w kreatorze), od 2026-08-30.** Zgłoszone
wprost: „wpisz «Orlik Poznań» → znikają wszystkie pinezki z mapy". `znalezione ?? fields`
podmieniało źródło pinezek na pustą tablicę w tej samej chwili, w której pojawiał się
komunikat „nie znaleziono" — mapa traciła WSZYSTKIE pinezki z kadru zamiast pokazać
pustkę tylko tam, gdzie realnie jej szukano. Dziś zero wyników wraca do `fields`
(kadr): `znalezione && znalezione.length > 0 ? znalezione : fields`.

### Pusty kadr przy przybliżeniu ma swój komunikat — od 2026-08-30

Zgłoszone wprost: „mapa pustoszeje przy z≥17". Przy dużym przybliżeniu
`getExplorerFields()` dostaje ciasny prostokąt i słusznie wraca pusty — a efekt
w `VenueExplorer.tsx` nadpisywał tym `allFields`. Reszta interfejsu miała wtedy
dziurę i apka **milkła całkowicie**:

- pinezki znikały (poprawnie — w tym wycinku faktycznie nic nie ma),
- pasek z licznikiem nad mapą znikał, bo jego warunek brzmiał
  `fields.length > 0 || trybSkupisk`, a przy przybliżeniu oba są fałszem,
- nie pokazywał się ŻADEN komunikat: jedyny istniejący („Brak boisk dla tych
  filtrów") wymagał `allFields.length > 0`, czyli sytuacji, w której serwer coś
  zwrócił, a wycięły to filtry. **Pusty kadr po stronie serwera nie miał ani
  jednej gałęzi** — ani na liście, ani nad mapą.

Dziś jedno `powodPustki` (`null | 'filtry' | 'szukanie' | 'kadr'`) obsługuje
listę i nakładkę nad mapą, bo trzy powody pustki to trzy różne rady:
poluzuj filtry / zmień frazę / oddal albo przesuń mapę. Ostatni przypadek dostał
też wyjście — przycisk „Oddal mapę" wraca do trybu skupisk (`ZOOM_SKUPISK - 1`),
czyli jedynego miejsca, z którego zawsze coś widać. Nazwa przycisku jest dłuższa
niż potrzeba świadomie: `ZoomButtons` stawia w tym samym rogu minus o etykiecie
„Oddal", a dwa jednakowo nazwane przyciski to zagadka dla czytnika ekranu.

Stan `ladujeKadr` odróżnia „jeszcze nie wiem" od „wiem, że pusto" — bez niego
przejście przez próg `ZOOM_SKUPISK` migało komunikatem o pustym kadrze, bo
gałąź skupisk zeruje `allFields` i przez ~300 ms zapytania wygląda to identycznie
jak realnie pusty kadr.

Pilnuje tego `e2e/mapa-pusty-kadr.klikalnosc.spec.ts` (atrapa PostgREST filtruje
po `lat=gte.`/`lat=lte.` z adresu, tak jak serwer — bez tego mapa dostawałaby
boiska niezależnie od przybliżenia i pusty kadr nigdy by nie powstał).

### Trzy liczniki boisk to trzy różne pytania — i dziś to widać

Na `/mapa` widać naraz do trzech liczb boisk i **wszystkie trzy są poprawne**,
tylko liczą co innego:

| Gdzie | Co liczy | Źródło |
|---|---|---|
| licznik nad listą | to, co na liście pod spodem | `fields.length` |
| przycisk w arkuszu filtrów | to, co lista pokaże po zatwierdzeniu — **z jednym wyjątkiem**: przy oddalonej mapie bez wybranej miejscowości liczy to, co widać NA MAPIE (`wKadrze`), nie 15 km listy kart pod nią, patrz „Filtry" niżej | `previewFieldsCount` |
| nakładka nad mapą | suma skupisk z kadru Leafleta | `wKadrze` |
| liczba na kółku skupiska | jedna komórka siatki | `skupisko.ile` |

Do 2026-08-30 pierwszy z nich mówił gołe „884 boiska", więc obok „36 939 boisk
w tym widoku" i kółka z „89" czytało się to jak trzy sprzeczne liczniki
(zgłoszone wprost). Sama liczba się nie zmieniła — doszedł dopisek `zakresListy`,
który mówi, na jakie pytanie ta liczba odpowiada: `dla „<fraza>"` /
`w promieniu N km od: <miejscowość>` / `w Twojej okolicy` (lista startowa przy
oddalonej mapie) / `w tym kadrze mapy`. Nakładka nad mapą przy przybliżeniu
mówi dziś tak samo wprost „N boisk w tym kadrze", zamiast samego „Dotknij
pinezki".

**Ta sama pułapka wróciła przyciskiem** („Pokaż 884 boiska" przy katalogu na
36 tysięcy — zgłoszone 18.09.2026), więc dopisek dostał też on
(`applyHint`/`zakresPodgladu`, patrz „Filtry" niżej). Wniosek na przyszłość:
KAŻDA liczba boisk w tym interfejsie musi nieść zakres, bo wszystkie wyglądają
jak odpowiedź na jedno pytanie — „ile jest boisk".

**Jedna z tych liczb liczyła się inaczej niż reszta i to był błąd, nie kwestia
pytania.** `mapa_skupiska` liczyła `count(*)` po `unnest(f.sport)`, czyli parę
obiekt-sport zamiast obiektu, i nie miała bramki na sporty mapy — nakładka nad
mapą przy widoku kraju pokazywała 38 314 (stąd ta liczba w całym repo jako
„rozmiar katalogu"), gdy publicznych obiektów mapy jest 35 801. Migracja `153`
zrównuje ją z tym, co realnie pobiera zapytanie o kadr.

## Filtr „miejscowość + ile km"

Arkusz filtrów — w OBU trybach, gier i katalogu — otwiera **wiersz wyboru miejsca**:
pole na nazwę miejscowości albo **kod pocztowy**, a po jego prawej ikona pinezki
„Ustaw pinezkę na mojej lokalizacji". Po wyborze dochodzi **suwak promienia**
(domyślnie 10 km).

**Suwak zamiast czterech pigułek, ze skalą NARASTAJĄCĄ — 2026-09-14, zgłoszone
wprost.** Promień wybierało się dotąd z czterech wartości (5/10/25/50 km), więc między
10 a 25 km nie było nic. Dziś to suwak, ale chodzi po INDEKSIE tablicy
`PROMIENIE_SUWAK_KM` (`lib/miejscowosci.ts`), nie po kilometrach:
`1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40, 50, 65, 80, 100`.

Powodem jest to, że kilometry nie są równo ważne. Różnica między 2 a 3 km decyduje,
czy idzie się pieszo; między 80 a 90 km nie znaczy nic. Liniowy suwak 1–100 oddawał
pierwszej dziesiątce — czyli całemu realnemu zakresowi decyzji — jedną dziesiątą
długości. Na tej skali 50 km wypada na jedenastej z piętnastu pozycji, czyli wyraźnie
po prawej, a środek suwaka to 20 km. Pilnuje tego `promienSuwaka.test.ts`, łącznie
z regułą remisu: 6 km leży między 5 a 7 i wygrywa **niższy** przystanek, żeby filtr
nie poszerzał się sam.

**Jedna kontrolka odległości, nie dwie.** Arkusz gier na `/mapa` pokazywał suwak
„Odległość" RAZEM z promieniem pod wybraną miejscowością, a `filterByRadius(withDist,
draftMiejscowosc ? draftPromienKm : draftGamesRadius)` mówi wprost, że przy wybranej
miejscowości ten pierwszy przestaje cokolwiek robić. Stał na ekranie i dawał się
przesuwać, czyli kłamał. Dziś pokazuje się wyłącznie przy braku miejscowości, pod
nazwą „Odległość od Ciebie" — wtedy liczy od pozycji gracza i działa. Skala jest
wspólna dla obu, więc przełączenie między nimi nie zmienia znaczenia tych samych
kilometrów. Ta sama skala stoi w arkuszu na `/wydarzenia`, gdzie zastąpiła liniowe
1–20 km.

**Bez nagłówka „Gdzie szukam" i bez akapitu pod nim — 2026-09-14, zgłoszone wprost.**
Akapit („Postaw pinezkę na swojej lokalizacji albo wpisz miejscowość lub kod pocztowy —
pokażemy to, co jest w promieniu") tłumaczył słowami dokładnie to, co robi kontrolka pod
nim: pole mówi „Miejscowość albo kod pocztowy" swoim placeholderem, a pinezka niesie
`title`/`aria-label`. Sam nagłówek też nie niósł nic ponad to, co widać — a razem
zajmowały dwa rzędy nad pierwszą rzeczą do dotknięcia, na samej górze arkusza.

**Pinezka stoi OBOK pola, nie nad nim** (`wariant="ikona"`
w `PrzyciskMojaLokalizacja.tsx`). Wcześniej była osobnym przyciskiem na całą szerokość
z podpisem, więc arkusz otwierał się trzema rzędami poświęconymi wyłącznie temu, GDZIE
szukać. A to są dwie drogi do jednej rzeczy — obok siebie czytają się jako jeden wybór
(„wpisz albo dotknij pinezki") i zajmują jeden wiersz zamiast dwóch. Wiersz składa sam
`PrzyciskMojaLokalizacja`, bo to on trzyma stan szukania i komunikat o odmowie zgody,
a ten musi wypaść POD wierszem, nie obok pola.

**Znowu miasta, a przecież `fields.city` odpadło?** To jest inny mechanizm i dlatego
działa. Kolumna `fields.city` jest wypełniona w jakichś dwóch procentach, więc filtr po
NAZWIE mówiłby „w Poznaniu 54 boiska" przy kilkuset. Tu miejscowość służy wyłącznie do
wyznaczenia PUNKTU (`lat`/`lng`), a dobór idzie po odległości — a współrzędne ma każdy
obiekt w katalogu i każdy mecz. Wynik nie zależy od backfillu lokalizacji.

**Gotowym modułem jest Nominatim przez własne proxy** `/api/geocode` — to samo, którego
używają pickery lokalizacji, więc nic nowego do utrzymania. Tryb `?miejscowosc=` zwraca
LISTĘ (`limit=6`) z `featuretype=settlement`, żeby podpowiadać miejsca, a nie dowolne
adresy („Kwiatowa 3" nie jest odpowiedzią na „gdzie szukam boisk"). **Kod pocztowy jest
wyjątkiem od `featuretype`**: kod nie jest osadą, więc z tym ograniczeniem Nominatim nie
zwróciłby nic — rozpoznajemy polski format (`61-001`, też bez myślnika) i wtedy pytamy
bez niego. Podpowiedzi mają debounce 350 ms (polityka użycia Nominatima) i **nigdy nie
rzucają wyjątkiem**: pole podpowiedzi, które wywala ekran, jest gorsze niż pole bez
podpowiedzi.

Stan siedzi w adresie (`m`, `mlat`, `mlng`, `mopis`, `km`), więc wraca z „wstecz" i daje
się wysłać linkiem. Konsekwencje wyboru:

- **katalog** — osobne zapytanie o kadr wokół punktu (nie filtrowanie `allFields`: przy
  oddalonej mapie `allFields` jest puste, więc filtr nie miałby czego zawężać), lista
  sortowana po odległości, mapa leci w to miejsce z przybliżeniem dobranym do promienia,
- **mecze** — wybrana miejscowość BIJE położenie gracza (kto wpisał „Wrocław", pyta
  o Wrocław, choćby stał w Poznaniu) i staje się środkiem istniejącego filtra promienia.
  O zgodę na lokalizację wtedy nie pytamy — byłoby to pytanie o coś, czego nie użyjemy.

Pilnuje tego `e2e/filtr-miejscowosci.klikalnosc.spec.ts` (geokoder podstawiony
`page.route()`, żeby scenariusz nie zależał od cudzego serwera).

**Enter w polu wybiera pierwszą podpowiedź — od 2026-08-30.** Pole tekstowe
(`WyborMiejscowosci.tsx`) nie miało żadnego `onKeyDown` — jedynym sposobem
wyboru było kliknięcie podpowiedzi myszą albo palcem. Zgłoszone wprost z sesji
QA. Pilnuje tego `e2e/mapa-miejscowosc-enter.klikalnosc.spec.ts`.

**Podpowiedzi bez duplikatów.** Nominatim potrafi zwrócić tę samą miejscowość
dwa razy — różne obiekty OSM (węzeł administracyjny i punkt osady) trafiające
w tę samą nazwę i okolicę, nierozróżnialne po odrzuceniu adresu. Podpowiedzi
pokazywały dwa identyczne wiersze pod sobą. `odsiejDuplikatyMiejscowosci()`
(`lib/miejscowosci.ts`) filtruje po nazwie+kontekście (nie po współrzędnych —
to samo miejsce z dwóch węzłów OSM bywa przesunięte o kilkadziesiąt metrów),
wołane z `/api/geocode` (nie z samego `route.ts` — handler tras Next.js nie
może eksportować nic poza uznanymi nazwami HTTP, stąd funkcja w osobnym
module).

**Trzy poprawki z sesji QA (2026-08-28), wszystkie w widoku „Lista" po
`/mapa` → „Obiekty" → „Lista"** — czyli mapa NIGDY nie dostaje realnego
rozmiaru (montuje się od razu z `display:none`, bo `widok` startuje jako
'lista' w trybie gier i przełącznik „Obiekty" tego nie zmienia):

- **Licznik nad listą pokazywał „0 boisk" nad pełną listą.** Liczył z
  `wKadrze` — sumą skupisk z KADRU MAPY — a lista renderowała się z zupełnie
  innego źródła (`listaStartowa`/`listaWokolMiejscowosci`, patrz sekcja
  „Pusta lista" niżej). Skoro mapa nigdy nie dostaje kadru, skupiska nigdy
  się nie liczą, a lista i tak ma treść. Dziś licznik nad listą i podgląd
  „Pokaż N boisk" w arkuszu liczą z `fields.length` — z tego samego źródła,
  co karty pod spodem. `wKadrze` zostaje wyłącznie dla nakładki NAD SAMĄ
  MAPĄ („N boisk w tym widoku"), gdzie „w tym widoku" naprawdę znaczy kadr
  Leafleta.
- **Po wybraniu miejscowości lista bywała (pozornie) pusta, dopóki ktoś nie
  przełączył Mapa→Lista.** Sprawdzone: mapa ukryta nie aktualizuje kadru
  wcale (Leaflet nie odpala `moveend`/`zoomend` na niezaładowanym
  kontenerze), więc `listaWokolMiejscowosci` i tak dociąga się poprawnie,
  własnym zapytaniem, bez udziału mapy. Prawdziwa przyczyna: W TRAKCIE tego
  zapytania `fields` spada na `listaStartowa` (STARĄ okolicę), która po
  przefiltrowaniu do nowo wybranego sportu/typu często wychodzi na zero —
  i wtedy renderował się pusty stan z przyciskami „Pokaż blisko mnie"/
  „Przybliż", nie na temat tuż po wybraniu konkretnego miejsca. Dziś ten
  ułamek sekundy ma własny stan — „Szukam w okolicy: «nazwa»…” — zamiast
  pustego stanu, który sugerował trwałą usterkę.
- `KadrObserwator` dostał przy okazji osłonę na kontener mniejszy niż 80×80
  (ten sam wzorzec co `GamesMarkersLayer.dopasujKadr`) — defensywne
  dociągnięcie do reszty kodu, nie mechanizm naprawiający punkt wyżej.

Pilnuje tego `e2e/mapa-licznik-i-miejscowosc-lista.klikalnosc.spec.ts`
(druga naprawa sprawdzona z celowo OPÓŹNIONĄ odpowiedzią sieciową — inaczej
zapytanie zawsze się kiedyś kończy i test przechodziłby również z regresją,
zanim ktokolwiek zobaczyłby mylący pusty stan).

**Powrót ze strony boiska wraca na ten sam obiekt.** Karta „Zobacz boisko" (`VenueCard`)
linkuje do czystego `/boisko/<slug>` (bez parametrów) i przy kliknięciu zapamiętuje cel
powrotu (`/mapa?boisko=<id>`) w `sessionStorage` przez `lib/powrot.ts` — dawniej jechał
w `?wroc=` w samym URL-u, ale to znaczyło dwa różne, niekanoniczne adresy tej samej
strony boiska do zeskanowania przez wyszukiwarki (jeden z mapy, jeden ze strony meczu),
mimo że `canonical` i tak zwijał je w jeden przy indeksowaniu (migracja `112`, SEO/GEO).
Strona boiska (`VenueDetailClient.tsx`) odczytuje ten cel z `sessionStorage` po
zamontowaniu, `VenueExplorer` już umiał obsłużyć `?boisko=<id>` po wejściu z linku
(`boiskoZLinku`) — brakowało tylko połączenia obu gotowych mechanizmów. Link ze strony
meczu (`EventDetailClient.tsx`) do boiska działa tak samo.

**Filtry — ikona „Filtry" + modal, jak na `/wydarzenia`.** Od 2026-08-23 WSZYSTKO
(Sport, „Gry dziś", Nawierzchnia) siedzi w `FilterSheet` — patrz „Scalona
wyszukiwarka" wyżej. Nic z tego nie stoi już w pasku jako osobna, zawsze-widoczna
pigułka:

| Filtr | Gdzie | Uwaga |
|---|---|---|
| Miejscowość + promień | w modalu, `WyborMiejscowosci` | zawęża po ODLEGŁOŚCI od punktu, nie po nazwie w bazie (`fields.city` jest wypełnione w ~2%) |
| Sport | w modalu, sekcja „Sport" | źródło `MAP_FILTER_SPORTS` (`lib/sports.ts`) — **6** opcji, nie 4: dołożone `wielofunkcyjne` (4410 obiektów) i `piłka ręczna` (961), które miały już kolorową pinezkę na mapie, ale nie dało się ich wybrać w filtrze |
| „Gry dziś" | w modalu, `TogglePill` | jedyny filtr liczony z `events`, nie z kolumny obiektu |
| Nawierzchnia | w modalu | checklist: Trawa naturalna / Sztuczna trawa / Nawierzchnia twarda / Piasek / Beton / Mączka ceglana; etykiety przez `surfaceLabel()` z `lib/labels.ts` |

„Otwarte gry" (obiekt ma co najmniej jeden mecz, na który da się jeszcze dołączyć) było
tu przez chwilę jako osobny przełącznik — usunięte jako zbędne obok „Gry dziś" i trybu
„Gry | Obiekty" (patrz niżej), którego tryb „Gry" pokazuje realnie otwarte mecze wprost jako pinezki.

**FILTR „TYP OBIEKTU" ZNIKNĄŁ 2026-09-18** — zgłoszone wprost („niektóre się dublują,
np. siatkówka jako sport i rodzaj obiektu"). Dwie przyczyny, każda wystarczająca:

- **Dublował sekcję Sport stojącą wyżej w tym samym arkuszu.** „Siatkówka",
  „Siatkówka plażowa", „Koszykówka" i „Koszykówka pełna" powtarzały nazwy z listy
  sportów, licząc przy tym zupełnie co innego: sport `siatkówka` ma 2566 publicznych
  boisk, `venue_type = 'volleyball_outdoor'` — **cztery**. A pozycja „Tenis" obiecywała
  sport, którego mapa nie pokazuje wcale (`SPORTY_NA_MAPIE`), więc dawała zawsze zero.
- **Nie miał danych.** `venue_type` jest wypełniony w **539 z 35 952** publicznych
  obiektów (1,5%; zrzut z 18.09.2026) — import z OSM go nie ustawia. Każdy wybór typu
  wycinał ~98% katalogu, czyli wyglądał jak zepsuta wyszukiwarka.

Kolumna i `VENUE_TYPE_LABELS` zostają — plakietka na karcie obiektu jest dla tych 539
wierszy informacją, a nie obietnicą, że da się po niej szukać. Parametr `?type=` jest
przy każdej zmianie filtrów usuwany z adresu, żeby stary link nie utrwalał zdjętego
filtra. Wielkość boiska jako facet wróci, gdy będzie ją z czego liczyć (`dimensions_m`).
`surface` ma dane w **37%** wierszy (13 457) z realnym zróżnicowaniem — to jedyny facet
obiektu obok sportu, który realnie coś odsiewa.

Modal ma tę samą mechanikę szkicu co na `/wydarzenia`: wybory aplikują się dopiero po
„Pokaż N boisk", „Wyczyść" resetuje szkic bez zamykania. Renderowany **raz** na komponent
(nie raz na sidebar desktopu i raz na mobilny overlay) — oba przyciski „Filtry" otwierają
ten sam, współdzielony stan.

**Pod przyciskiem „Pokaż N boisk" stoi ZAKRES tej liczby** (`applyHint` w `FilterSheet`,
`zakresPodgladu` w `VenueExplorer`) — 2026-09-18, zgłoszone wprost: „jak nie ma filtrów,
pokazuje 884 boiska, podczas gdy jest ponad 32 tys.". Liczba była prawdziwa (884 to
dokładnie tyle, ile katalog ma w promieniu 15 km od punktu startowego listy), ale nic jej
nie opisywało, więc czytało się ją jako rozmiar całego katalogu — czyli jako błąd
filtrowania. Licznik nad listą dostał taki dopisek już w sierpniu (`zakresListy`);
przycisk, czyli jedyne miejsce, gdzie ta liczba widnieje przy OTWARTYCH filtrach, został
bez niego.

**Ten sam dzień, drugie zgłoszenie: liczby wciąż wyglądały za małe** (884/380/71 dla
„Wszystkie sporty"/„Piłka nożna"/„Siatkówka plażowa"), mimo dopisku wyżej. Powód: dopisek
NAZWAŁ liczbę, nie zmienił jej źródła — a źródłem była 15-kilometrowa okolica, dokładnie
w chwili, gdy użytkownik patrzył na mapę całej Polski. Przy oddalonej mapie i BEZ wybranej
miejscowości podgląd liczy dziś sumę skupisk KADRU MAPY z filtrami szkicu
(`previewSkupiskCount`, osobne zapytanie RPC, bo szkic filtrów nie jest jeszcze
zastosowany) — tę samą liczbę, co nakładka „N boisk w tym widoku" (`wKadrze`). Zakres
mówi wtedy „w tym widoku mapy", nie „w Twojej okolicy".

To ROZWIĄZUJE zgłoszenie, ale świadomie ROZJEŻDŻA przycisk arkusza z listą kart pod mapą:
ta ostatnia zostaje przy 15 km (dociągnięcie kart dla całego kraju zniweczyłoby sens
skupisk — patrz „Pusta lista dobiera się SAMA" wyżej), więc po zatwierdzeniu filtra lista
kart pod mapą pokaże mniejszą liczbę niż ta, którą obiecał przycisk. To NIE jest powrót do
pierwszego błędu: nakładka nad samą mapą („N boisk w tym widoku") od razu potwierdza dużą
liczbę, a lista kart ma WŁASNY, uczciwy dopisek („w Twojej okolicy (15 km)") — to ten sam
wzorzec co „trzy liczniki, trzy różne pytania" opisany przy `zakresListy` niżej, teraz
czterema licznikami.

**„Gry dziś" wyłącza to zapytanie o skupiska** (`draftOnlyGamesToday` w warunku efektu) —
skupiska nie wiedzą nic o meczach, więc przy włączonym przełączniku podgląd wraca do
starego, lokalnego liczenia (15 km) i zakres mówi to wprost. Podgląd liczy „Gry dziś" od
2026-09-18: przełącznik wcześniej nie ruszał liczby na przycisku ani o jeden, choć po
zatwierdzeniu lista potrafiła zejść z kilkuset pozycji do trzech.

**Filtry zawężają zapytanie PO STRONIE BAZY** (`FiltryObiektow` w `lib/api.ts` — jedno
źródło dla `getExplorerFields()` i `getExplorerClusters()`), nie dopiero w przeglądarce.
Powód jest twardy: odpowiedź PostgREST jest przycięta do stronicy (patrz „Stronicowanie"
niżej), więc filtrowanie wyłącznie po stronie klienta znaczyło „pokaż te siatkówki, które
zmieściły się w pierwszym tysiącu wierszy kadru". `zastosujFiltry()` w komponencie
zostaje — działa na źródłach, które nie idą przez kadr (wyniki szukania, lista startowa,
okolica miejscowości) — i używa TYCH SAMYCH funkcji z `lib/sports.ts`, żeby lista i
pinezki nie mogły się rozjechać.

**Sport i nawierzchnia działają w OBU trybach** (pinezki i skupiska) — RPC
`mapa_skupiska` dostało `p_nawierzchnie` w migracji `153`. Wcześniej nawierzchnia nie
zmieniała przy oddalonej mapie ani kółek, ani liczby nad mapą, czyli filtr wyglądał na
zepsuty dokładnie tam, gdzie mapa się otwiera. **„Gry dziś" wyłącza tryb skupisk**
(`graDzisWszedzie`) i pokazuje obiekty z grą wprost, z całego kraju: baza nie wie nic
o meczach, a obiektów z grą dziś są w skali kraju dziesiątki, więc zamiast liczyć je
w siatce wystarczy pobrać je po identyfikatorach z już wczytanych `events`.

**Bramka „co mapa pokazuje" jest JEDNA** — `SPORTY_NA_MAPIE` w `lib/sports.ts`, liczone
z `MAP_FILTER_SPORTS`. Do 2026-09-18 ta sama siódemka stała wypisana ręcznie jako
`EXPLORER_SPORTS` w `lib/api.ts`, a `mapa_skupiska` nie miała jej wcale — więc skupiska
liczyły tenis, baseball i hokej (151 wierszy), których pinezki nigdy nie przychodziły.
Lista sportów leci dziś do RPC zawsze, także bez wyboru użytkownika, właśnie po to, żeby
bramka nie musiała istnieć drugi raz w treści funkcji SQL.

**„Piłka nożna" łapie też obiekty opisane wyłącznie jako `futsal`** (95 publicznych
wierszy) — `rozwinSporty()`/`pasujeSport()` w `lib/sports.ts`. `FOCUS_SPORTS` celowo nie
ma futsalu („w interfejsie to ta sama piłka nożna"), ale w katalogu to osobna wartość
kolumny `sport`: te boiska miały na mapie pinezkę z piłką, a wybranie piłki nożnej
w filtrze im ją zdejmowało. Pilnuje tego `filtryMapy.test.ts`.

**Stronicowanie zapytania o kadr.** `getExplorerFields()` nie miało limitu ani zakresu,
a PostgREST urywa odpowiedź na `max-rows` (domyślnie 1000) **bez błędu**. Gęsty kadr przy
progu skupisk (Warszawa: 2660 obiektów) przychodził więc ucięty do tysiąca wierszy:
pinezki niekompletne, licznik nad listą pokazywał podejrzanie równe „1000", a filtr
w przeglądarce przeszukiwał tylko ten ogryzek. Dziś strony są jawne (`order('id')` +
`range()`), do pięciu po tysiąc.

**Zalogowany na mobile** dostaje w tym samym pływającym wierszu co pole szukania również
`MobileIdentityRow` (dzwonek + awatar) — Header na tej trasie chowa swój pasek, patrz
„Górny pasek nawigacji" wyżej.

**Przycisk „Zlokalizuj mnie"** (prawy dolny róg) ma ikonę `LocateFixed` (celownik) —
wcześniej był tu `MapPin` (pinezka), myląca ikona dla akcji „pokaż moją okolicę".
Wspólny komponent `components/map/LocateMeButton.tsx`, patrz niżej.

### Tryb gier — przełącznik „Gry | Obiekty"

Segmentowany przełącznik (`components/ui/SegmentedToggle.tsx`) na początku paska
przełącza **cały** pasek i **cały** `<MapContainer>` między dwoma trybami, bez
remontowania mapy (zoom/pan usera zostaje, tylko podmieniają się warstwy pinezek).

Wcześniej był to `TogglePill` „Pokaż gry" — wyłączony pill nie mówił, w jakim trybie
mapa jest teraz, tylko czego brakuje. Oba tryby są równorzędne, więc widać oba naraz;
semantyka i URL bez zmian („Gry" = dotychczasowe `?gry=1`).

`SegmentedToggle` jest generyczny (dwie opcje `{ value, label, icon? }`,
`role="radiogroup"`), z kontenerem `grid grid-cols-2` — wskaźnik ma stałą szerokość
połowy kontenera, więc przy `flex` szerszy tekst przesunąłby podświetlenie obok
przycisku, który podświetla. `icon` musi być w OBU opcjach albo w żadnej: jedna ikona
i jeden napis rozjechałyby szerokości segmentów, czyli dokładnie to, przed czym broni
`grid-cols-2`.

| | „Obiekty" (domyślnie) | „Gry" |
|---|---|---|
| Pasek | `Gry\|Obiekty` / `Lista\|Mapa` / Filtry (patrz „Scalona wyszukiwarka" wyżej — identyczny kształt w obu trybach) | jw. |
| Modal „Filtry" | Miejscowość + promień / Sport(6) / „Gry dziś" / Nawierzchnia | Miejscowość + promień / Sport(4) / Kiedy / Wolne miejsca (stepper, domyślnie 1) |
| Pinezki (widok „Mapa") | boiska, `MapLayer`/`WarstwaSkupisk` (bez zmian) | mecze, `GamesMarkersLayer` (emoji sportu + etykieta „kiedy", swipe w panelu, zamykanie kliknięciem w puste miejsce mapy) |
| Źródło danych | `getExplorerFields`/`getExplorerClusters` (viewport-scoped) | `events` — **to samo**, co już pobierane wyżej dla `fieldStats`; zero nowego zapytania |
| Karta wyniku (lista/sidebar/karta wybranej pinezki) | `VenueCard` | `EventBrowseCard`, z plakietką „Nowość" (`isNew`) na liście — patrz „Scalona wyszukiwarka" |

**Sortuj nie ma tu UI** — kolejność pinezek/karty listy zostaje na stałe chronologiczna
(`gamesSort` to dziś stała `'termin'`), niezależnie od tego, czy widok jest listą czy
mapą: to jedyna kolejność, która ma sens w OBU. Nie mylić z widokiem „Lista" (2026-08-23,
wyżej) — ten pokazuje wyniki jako przewijaną listę zamiast pinezek, ale nie dokłada
wyboru KOLEJNOŚCI.

Stan trybu gier (`gamesSort`, `gamesDate`, `gamesRadius`, `gamesMaxPriceGrosze`,
`gamesMinFreeSpots`, `gamesOnlyFreeSpots`, `gamesOnlyNoCost`) jest **lokalny**, nie w URL
— spójnie z tym, że `/wydarzenia` też nie trzyma swoich filtrów w adresie. Jedyny stan
trybu w URL to sam przełącznik: `?gry=1`, ten sam wzorzec co `today`/`open`.

Filtr `sports` jest **współdzielony** między oboma trybami (ten sam parametr URL
`?sport=`). Przełączenie na „Gry" ma guard: jeśli w `sports` jest wartość spoza
`FOCUS_SPORTS` (np. `wielofunkcyjne` — sensowna tylko jako opis obiektu, żaden mecz nigdy
nie ma takiego sportu), filtr się czyści zamiast po cichu zerować wyniki.

---

## Powiadomienia — trzy listy typów, jedna prawda (od 2026-09-12)

**Typy wstawiane przez bazę, ikony na dzwonku i ustawienia „co nie ma iść na
telefon" to trzy osobne listy w kodzie, i rozjeżdżały się już trzykrotnie**
(audyt, ustalenie `S-7`) — piąta runda dopisała sześć brakujących ikon naraz,
szósta znalazła kolejnych siedem bez ikony i jedenaście bez wiersza
w ustawieniach: `komplet_skladu`, `zwolnilo_sie_miejsce`, `zapis_zaakceptowany`,
`prosba_odrzucona`, `usuniety_ze_skladu`, `mecz_usuniety`,
`niepotwierdzony_wpis_goscia`, `uzupelnij_profil`, `nowy_termin_serii`,
`gra_potwierdzona`, `gra_zagrozona`. Bez wiersza w ustawieniach nie da się
wyłączyć pusha dla tego typu; bez ikony powiadomienie ląduje pod szarym
dzwonkiem z podpisem „Powiadomienie", czyli dokładnie tam, gdzie ikona
przestaje cokolwiek nieść.

Mapa ikon wyjechała z `NotificationBell.tsx` do osobnego pliku
`lib/ikonyPowiadomien.ts` (eksportuje `IKONY`/`IKONA_DOMYSLNA`) — dzięki temu
`__tests__/typyPowiadomien.test.ts` sprawdza ją bez renderowania komponentu
klienckiego. Test czyta `supabase/migrations/*.sql`, wyciąga wartość `type`
z każdego `INSERT INTO notifications (user_id, type, …)` (kolejność tych
dwóch kolumn jest niezmienna w całym repo) i porównuje trzy zbiory: typy
z bazy, klucze `IKONY`, typy `RODZAJE_POWIADOMIEN` — w obie strony, więc
łapie też **martwy klucz** (`event_cancelled` był typem dziennika aktywności,
nigdy powiadomieniem — usunięty). **Dopisując typ powiadomienia w migracji,
dopisz go w obu plikach `lib/`** — inaczej ten test wskaże dokładnie ten
brak, tak jak `maskiZrzutow.test.ts` dla masek zrzutów.

Dwa nowe typy dostały przy okazji kolor: `gra_zagrozona` (próg „gra się
odbędzie", `SHOW_MIN_PLAYERS_THRESHOLD` — flaga wyłączona, ale mecze założone
wcześniej wciąż mogą mieć próg ustawiony) jest bursztynowa — ostrzeżenie,
o które jeszcze można zadbać, nie awaria — tym samym odcieniem co baner
„Obserwujesz" na stronie meczu; `gra_potwierdzona` jest zielona, jak reszta
dobrych wiadomości o stanie składu.

## Powiadomienia — co realnie istnieje

Wbrew starszym notatkom kanał powiadomień **jest zbudowany**:

| Element | Gdzie |
|---|---|
| Tabela `notifications` | migracja `025` |
| Logika | `lib/notifications.ts` |
| UI (dzwonek) | `components/layout/NotificationBell.tsx`, renderowany w `Header.tsx` |
| E-mail | Edge function `notify-game-alert` → Resend |

**Treść alertu poprawiona 2026-09-12 — zgłoszone wprost przez właściciela.** Mail
niósł wyłącznie datę i godzinę: `label` liczył się jako `${sport} — ${field_name}`,
a `field_name` bywa ogólną nazwą typu boiska („Boisko piłkarskie”), nie adresem
konkretnego obiektu. Nie było ceny ani liczby miejsc — dokładnie tego, co człowiek
sprawdza, zanim zdecyduje, czy kliknąć. Treść dociągnięta do wzorca `eventShareText()`
(`lib/eventShare.ts`): nazwa + adres, liczba miejsc, cena, sformatowana data. Wygląd
HTML-a dociągnięty do stylu z `powiadom-goscia/tresc.ts` (nagłówek, karta meczu,
przycisk na pełną szerokość) — te dwie funkcje wysyłają z tej samej domeny i miały do
tej pory różny styl, mimo że obie są „mailem od Bojo”. Dołożony `reply_to` — funkcja
nie miała go od początku, mimo że `powiadom-goscia` ma go od `2026-09-08` z tego samego
powodu (patrz niżej, „`reply_to` ma tylko NASZA poczta").

Treść i renderery są w `notify-game-alert/tresc.ts` (czysty TS, bez `Deno`), testowane
w `frontend/src/__tests__/alertGry.test.ts` — tym samym wzorcem co `powiadom-goscia`.
| SMS do gościa bez konta | Migracja `224` — `sms_kolejka`, `pg_cron` → edge function `wyslij-sms` → SzybkiSMS. **Wyłączony, dopóki `konfiguracja_sms.tryb` nie jest `wlaczony`** |

Wpisy do `notifications` powstają wyłącznie z wyzwalaczy w bazie albo z wąsko
uprawnionych funkcji RPC (`SECURITY DEFINER`) — tabela ma polityki SELECT i UPDATE dla
własnych wierszy i **żadnej polityki INSERT**, więc przeglądarka nie może wpisać
powiadomienia nawet sobie bez przejścia przez taką funkcję. Dziś jest ich pięć: oferta
zwolnionego miejsca (`062`), akceptacja zapisu i zmiana terminu (`065`), imienne
zaproszenie (`067`) oraz **odwołanie meczu i konto bez nazwy** (`070`).

**Konto bez nazwy — wyzwalacz z `070`/`071` w praktyce nigdy nie zadziałał.**
Potwierdzone zapytaniem po danych produkcyjnych: zero wierszy typu `uzupelnij_profil`
mimo dziesiątek kont bez pełnej nazwy, przyczyna nieznana. Migracja `086` dodaje RPC
`zglos_brak_pelnej_nazwy()`, wołaną z `lib/auth.tsx` przy `SIGNED_IN` dla świeżych kont
(< 10 min), tym samym warunkiem `isPelneImie()` co baner na pulpicie
(`UzupelnijProfilBanner.tsx`) — niezawodny odpowiednik po stronie klienta. Wyzwalacz
zostaje jako potencjalny drugi nadawca; `NOT EXISTS` w RPC chroni przed duplikatem.

`celPowiadomienia()` (`lib/notifications.ts`, użyta przez `NotificationBell`) linkuje
powiadomienie do meczu przez `event_id`; te bez `event_id`, ale z `group_id` (ogłoszenie
na tablicy grupy, migracja `093`) — na `/grupy/{group_id}`; resztę bez żadnego z nich —
przez mapę `TYP_NA_TRASE` (dziś: `uzupelnij_profil` → `/profil`). Bez tego routingu
renderowały się jako martwy, nieklikalny wiersz. **Wiadomość prowadzi wprost na
zakładkę** (`wiadomosc_w_meczu` → `?tab=rozmowa`, `wiadomosc_w_grupie`/`ogloszenie_w_grupie`
→ `?tab=tablica`, migracja `119`) — kliknięcie w powiadomienie o wiadomości ma otwierać
rozmowę, nie domyślną zakładkę meczu/grupy. Ta sama reguła (typ → tab) jest
zduplikowana w `adresPowiadomienia()` w `supabase/functions/send-push/index.ts` (Deno,
osobny runtime — nie da się dzielić importu), żeby push prowadził dokładnie tam, gdzie
dzwonek.

**Dzwonek jest DWA — powiadomienia i wiadomości osobno** (zgłoszone wprost: „ktoś
napisał" ginęło w tej samej liście co „nowy mecz w grupie"). `TYPY_WIADOMOSCI`
(`lib/notifications.ts`: `wiadomosc_w_meczu`, `wiadomosc_w_grupie`, `ogloszenie_w_grupie`)
dzieli listę na dwa niezależne panele w `NotificationBell.tsx` — chmurka (`MessageCircle`,
plakietka różowa zgodnie z konwencją kolorów z AGENTS.md) obok dzwonka. Każdy panel ma
własne „otwarcie oznacza jako przeczytane" — otwarcie chmurki nie gasi nieprzeczytanej
prośby o dołączenie w dzwonku, i odwrotnie.

**Wiadomość w oknie ciszy odświeża powiadomienie, nie ginie** (migracja `122`).
`powiadom_o_wiadomosci_w_meczu()`/`powiadom_o_wiadomosci_w_grupie()` (`109`/`111`) wstawiają
najwyżej jedno powiadomienie na odbiorcę na rozmowę na godzinę — celowa ochrona przed
spamem, rozmowa przed meczem potrafi mieć trzydzieści wiadomości w kwadrans. Do `122`
druga i kolejna wiadomość w tej samej godzinie po prostu nie zostawiała śladu: istniejący
wiersz zostawał z treścią PIERWSZEJ wiadomości z godziny (zgłoszone wprost — panel
„Wiadomości" pokazywał starszą godzinę niż osobny, nieprzepustowany panel „Nieprzeczytane
rozmowy"). Teraz kolejna wiadomość w oknie godziny podmienia treść istniejącego wiersza na
najnowszą, przesuwa `created_at` na `now()` i cofa `read_at` do `NULL`. Limit (najwyżej
jedno powiadomienie na godzinę) zostaje; push nie dubluje się, bo `trg_wyslij_push` (`102`)
łapie wyłącznie `INSERT`, nie `UPDATE`. `NotificationBell.tsx` dostaje drugą subskrypcję
real-time na `UPDATE` obok istniejącej na `INSERT`, żeby odświeżony wiersz pokazał się na
żywo bez przeładowania panelu.

**Kliknięcie w powiadomienie push oznacza je jako przeczytane w dzwonku** (migracja
`119`). Service worker (`public/sw.js`) nie ma dostępu do sesji Supabase, więc nie może
sam wykonać `UPDATE notifications`; wyzwalacz `wyslij_push_po_powiadomieniu()` dokłada
`id` wiersza do payloadu wysyłanego przez `send-push`, `sw.js` doczepia go do adresu jako
`?przeczytaj=<id>` po kliknięciu, a `NotificationBell.tsx` czyta ten parametr przy
montażu i woła `markRead([id])`. Wcześniej dzwonek oznaczał wszystko na raz WYŁĄCZNIE przy
otwarciu panelu w aplikacji — push to inna ścieżka, o której dzwonek nic nie wiedział.

**Liczba nieprzeczytanych na IKONIE APLIKACJI** (Badging API, `lib/plakietkaAplikacji.ts`).
Chmurka i dzwonek w nagłówku mówią o nieprzeczytanych dopiero temu, kto już otworzył Bojo;
push jest sygnałem jednorazowym i po zniknięciu z ekranu blokady nie zostawia śladu.
Plakietka z liczbą zostaje na ikonie, dopóki jest co przeczytać. Liczba to **suma obu
paneli** (wiadomości + reszta) — na ikonie jest miejsce na jedną, a rozróżnienie niesie
w aplikacji kolor (patrz konwencja w AGENTS.md), czego ikona systemowa i tak nie odda.

Ustawiana w DWÓCH miejscach, bo żadne nie wystarcza samo:

| Kiedy | Kto | Skąd liczba |
|---|---|---|
| aplikacja otwarta | `NotificationBell.tsx` (efekt na `unreadWiadomosci + unreadReszta`) | zna stan wprost, także po oznaczeniu jako przeczytane |
| aplikacja zamknięta | `public/sw.js` przy zdarzeniu `push` | pole `nieprzeczytane` doklejone do payloadu przez `send-push` |

Service worker nie ma dostępu do sesji Supabase, więc sam liczby nie policzy — funkcja
brzegowa robi `count` na `notifications` (`read_at IS NULL`) tuż przed wysyłką; wyzwalacz
`trg_wyslij_push` odpala się PO wstawieniu wiersza, więc świeże powiadomienie już się
liczy. Gdy licznik padnie, pole jedzie jako `null` i worker **plakietki nie dotyka** —
zdjęcie jej w chwili, gdy przychodzi powiadomienie, byłoby gorsze niż liczba nieaktualna
o jeden; aplikacja wyrówna ją przy najbliższym otwarciu.

Plakietka działa **wyłącznie w zainstalowanej aplikacji** (Android/Chromium po instalacji
PWA; iOS 16.4+ po dodaniu do ekranu początkowego **i** zgodzie na powiadomienia). W karcie
przeglądarki `setAppBadge()` odrzuca obietnicę albo metody w ogóle nie ma, dlatego każde
wywołanie jest wykrywane i łykane po cichu — brak plakietki jest brakiem wygody, nie
błędem, a wyjątek leciałby z efektu Reacta przy każdym powiadomieniu
(`plakietkaAplikacji.test.ts` pilnuje, że żaden wariant nie rzuca).

**Zmiana w `send-push` wymaga wdrożenia funkcji brzegowej** (Actions → „Wdróż funkcje
brzegowe"). Sam merge jej nie wdraża — do tego czasu plakietka stawia się wyłącznie przy
otwartej aplikacji.

**Nowy mecz w grupie ma wyzwalacz** — `powiadom_o_nowym_meczu_w_grupie()`, migracja
`072`: każdy `INSERT` do `events` z ustawionym `group_id` wstawia powiadomienie
wszystkim członkom grupy poza organizatorem. Osobno od tego stoi `game_alerts` (promień
+ sport, oparte o lokalizację, nie o członkostwo) — [luka 2 wobec wizji](./wizja.md#3-luki),
domknięta 2026-09-12 włączeniem `SHOW_GAME_ALERTS`: alert zakłada się w pustym stanie listy
meczów (patrz „Alert o nowym meczu w okolicy" niżej), a wysyła go funkcja brzegowa
`notify-game-alert` wołana przy tworzeniu meczu.

**Trzy nowe typy z migracji `097`** (patrz „Czy gramy?" wyżej): `pytanie_o_udzial` —
RPC `zapytaj_milczacych()`, wołana ręcznie przez organizatora, nie wyzwalacz; jedyny typ
w `WYMAGA_AKCJI` z zamknięciem po DWÓCH stronach (dołączenie **albo** jawna odmowa w
`event_declines` zamykają sprawę jednakowo). `gra_potwierdzona`/`gra_zagrozona` —
wyzwalacz `powiadom_o_progu_gry()` na `event_participants`, wzorem `079`: reaguje na
PRZEKROCZENIE `min_players` w obie strony, nie na każdy zapis, i pomija osobę, której
własny zapis/wypis spowodował zmianę (ona już wie). Wszystkie trzy typy są dziś martwe
w praktyce: `pytanie_o_udzial` bo nic już nie woła RPC (usunięte 2026-08-16), a
`gra_potwierdzona`/`gra_zagrozona` bo UI do ustawienia `min_players` jest schowane za
`SHOW_MIN_PLAYERS_THRESHOLD` (wyłączona 2026-08-21) — trigger i typy zostają w bazie,
`lib/notifications.ts` nadal umie je wyświetlić, gdyby kiedyś powstał wpis.

**Przypięty wpis na tablicy grupy też powiadamia** (`ogloszenie_w_grupie`, migracja
`093`) — jedyny typ wpisu na tablicy, który to robi; zwykły wpis nikogo nie powiadamia,
żeby dzwonek nie zamienił się w kanał czatu.

**Komplet i zwolnione miejsce (migracja `079`).** Organizator nie dowiadywał się
o zmianie stanu składu — jedyny wyzwalacz na `DELETE` z `event_participants`
powiadamiał odrzuconego gracza, nie jego. Nowy wyzwalacz na `event_participants`
(INSERT/UPDATE/DELETE) wysyła `komplet_skladu`, gdy skład przechodzi z niekompletnego
w pełny, i `zwolnilo_sie_miejsce`, gdy komplet się rozpada — w obie strony wyłącznie
przy zmianie STANU, nie przy każdym zapisie z osobna.

**Nowe osoby w składzie (migracja `222`, od 2026-12-21).** Decyzja właściciela po
przeglądzie Lovable 21.12: organizator ma wiedzieć, że skład rośnie, a nie tylko o
komplecie. Wyzwalacz `powiadom_o_nowym_w_skladzie()` na `event_participants` (INSERT
i UPDATE: nowy wpis w składzie właściwym albo akceptacja prośby / przyjęcie miejsca
z rezerwy) wysyła `nowy_w_skladzie` z imieniem i stanem („Skład: 5 z 14, brakuje 9”).
Argument z `079` przeciw pingowi przy każdym zapisie zostaje uszanowany przez
ZBIERANIE: dopóki poprzedni wpis tego typu dla meczu jest nieprzeczytany, kolejny zapis
aktualizuje go („3 nowe osoby w składzie”, licznik w `notifications.ile_zbiorczo`).
Push wychodzi tylko przy INSERT (`102`), więc partia to jeden push. Pomija zapis, który
domyka skład (wtedy `komplet_skladu`), zmiany zrobione przez organizatora, jego własny
zapis, rezerwę, „Obserwuję” i prośby czekające na akceptację.

**Podgląd linku do prywatnego meczu (od 2026-12-21).** `metadataDlaMeczu()` i
`opengraph-image.tsx` pokazują dla prywatnego meczu to samo co dla publicznego (nazwa,
termin, miejsce, stan miejsc). Do wyszukiwarki nadal nie wchodzi: `noindex, nofollow`,
bez canonical, JSON-LD za progiem w `structuredData.ts`. Neutralne „Zaproszenie na mecz
w Bojo” zostaje tylko dla meczu, którego nie ma.

---

## Poczta do gościa bez konta (migracja `133`)

Do 2026-09-03 Bojo nie odzywało się do nikogo bez konta. Wszystkie powiadomienia idą przez
`notifications`, a ta tabela wymaga `user_id` — więc gość bez konta nie dostawał ani
„jutro grasz” (`129` ma `p.user_id IS NOT NULL`), ani wiadomości o ODWOŁANIU meczu
(`070`, `116`), ani o zmianie terminu i warunków (`065`, `114`). Jego jedyną kotwicą był
`localStorage` na jednym telefonie.

To nie jest przypadek brzegowy: **goście bez konta to ćwierć wszystkich wpisów w składach**
na produkcji, a po odfiltrowaniu meczów testowych zespołu — 28 %. Do tego `guest_email` był
zbierany przy zapisie i **nigdy do niczego nie wysyłany**: sprawdzone we wszystkich czterech
funkcjach brzegowych. Skutki brał na siebie organizator, bo skład kłamał w tej części,
którą sam przyprowadził.

**Cztery powody wysyłki — i kolejność jest tu istotą, nie porządkiem:**

| # | Powód | Kiedy | Po co |
|---|---|---|---|
| 1 | `zapis` | zaraz po zapisie | potwierdzenie + link do własnego wpisu. To jest ta rzecz, która UZASADNIA pobieranie adresu. **Trzy warianty** (skład / rezerwa / poczekalnia) — do migracji `137` były dwa, więc gość czekający na akceptację czytał „Masz miejsce w składzie" |
| 2 | `zaakceptowano` / `odrzucono` | organizator rozpatrzył prośbę (`137`) | do `137` gość nie dowiadywał się o tym W OGÓLE — wyzwalacze `076` wymagają konta |
| 3 | `oferta` | zwolniło się miejsce, a w kolejce stoi gość z adresem (`137`) | do `137` `sync_reserve_claim()` filtrowało `user_id IS NOT NULL` i omijało gościa PO CICHU — a mail `zapis` obiecywał mu „damy znać, gdy zwolni się miejsce" |
| 4 | `odwolanie` / `zmiana` | przy zmianie stanu meczu | żeby nie przyjechał na boisko |
| 5 | `jutro_grasz` | dzień przed, zadanie `bojo-maile-gosci` | tylko SKŁAD — rezerwa jeszcze nie wie, czy gra |
| 6 | `zaloz_konto` | dzień po meczu, tylko gdy adres nadal nie ma konta | zachęta do konta |

**Oferta miejsca dla gościa musi mieć gdzie zostać przyjęta.** Mail bez tego byłby kolejną
obietnicą bez pokrycia, więc `137` dokłada `przyjmij_oferte_goscia()` /
`odpusc_oferte_goscia()` i panel oferty na stronie „Twój zapis". Uprawnieniem jest token,
ale sam token NIE wystarcza: baza sprawdza, że oferta faktycznie stoi i nie wygasła —
inaczej link byłby przepustką do składu z pominięciem kolejki.

**Gość BEZ adresu jest dalej pomijany** (nie ma jak go zawiadomić) i to jest WIDOCZNE:
kolumna pochodna `ma_guest_email` niesie sam fakt, nie adres (ten pozostaje nieczytelny
przez API od `127`), a lista rezerwowa mówi organizatorowi, kogo kolejka nie zaprosi.

Mail „załóż konto” jest CZWARTY świadomie. Wysłany jako pierwszy kontakt od nadawcy,
którego skrzynka nie zna, czyta się jak spam niezależnie od treści; po trzech, które były
oczekiwane i przydatne, trafia w zupełnie inny kontekst. Odwołuje się też do tego, co się
właśnie wydarzyło („wczoraj grałeś w meczu…”), zamiast zachwalać aplikację.

**Kogo to NIE obejmuje:** gościa bez zapisanego adresu. Kto zapisuje się sam, podaje adres
przy zapisie; kogo dopisuje organizator albo kolega z drużyny — ten ma adres tylko wtedy,
gdy dopisujący wypełnił nowe, opcjonalne pole obok imienia. Dlatego okno odwołania meczu
mówi „dostanie e-mail, jeśli podała adres”, a nie „dostanie”, a baner nad
składem dopowiada, czym grozi brak jednego i drugiego. Obietnica bez pokrycia byłaby tu
gorsza niż jej brak.

**Wzorzec techniczny jeden do jednego jak push (`102`):** `konfiguracja_poczty` bez polityk,
`pg_net` → funkcja brzegowa `powiadom-goscia` → Resend, **ciche wyjście przy braku
konfiguracji** i cały korpus w `EXCEPTION WHEN OTHERS`. Kanał dodatkowy nie może wywrócić
operacji podstawowej — a operacją podstawową jest tu między innymi odwołanie meczu.
Idempotencja: `maile_wyslane (uczestnik_id, powod, dzien)` — tabela nazywała się
`maile_goscia` do migracji `134`, która uogólniła ją na maile do KONT (powitanie).

✅ **Kanał jest WŁĄCZONY od 2026-09-10.** Domena `bojo.pl` zweryfikowana w Resend
(SPF + DKIM, `Domain verified` 2026-09-09), funkcja `powiadom-goscia` wdrożona
z `--no-verify-jwt`, sekrety ustawione, `konfiguracja_poczty` wypełniona. Wszystkie sześć
szablonów sprawdzone realną wysyłką na jeden adres — Resend przyjął komplet
(`200 {"wyslane":true}`), a wyzwalacze (zapis gościa, odwołanie meczu, nowe konto)
sprawdzone osobno na produkcji w transakcji zakończonej `ROLLBACK`.

Do włączenia potrzeba było CZTERECH rzeczy naraz i **sam `RESEND_API_KEY` nie wystarcza** —
sprawdzone na produkcji 2026-09-08: klucz był ustawiony, a `konfiguracja_poczty` pusta
i funkcja w ogóle niewdrożona, więc kanał milczał. Komplet to: zweryfikowana domena,
wdrożona funkcja, sekrety (`RESEND_API_KEY`, `BOJO_POCZTA_SEKRET`, `BOJO_NADAWCA`)
i wpis w `konfiguracja_poczty`.

⚠️ **`konfiguracja_poczty` musi być OSTATNIA.** `wyslij_mail_do_goscia()` zapisuje ślad
w dzienniku PRZED wysyłką, a `net.http_post` jest asynchroniczne — więc gdyby sekret się
nie zgadzał, funkcja brzegowa odpowiedziałaby `401`, baza by tego nie zobaczyła, a mail
zostałby oznaczony jako wysłany i **nigdy nieponowiony**. Dlatego sekret sprawdza się
wywołaniem BEZPOŚREDNIM (nie dotyka dziennika), a wpis do konfiguracji robi się dopiero
po `200`.

### Po co pole e-mail przy zapisie jako gość (F-6)

Pole było i jest WYMAGANE (od migracji `133`, patrz wyżej — bez adresu gość nie dostaje
żadnego z sześciu maili), ale samo w sobie, bez wyjaśnienia, wygląda jak rejestracja
i newsletter: dokładnie ten mur, który organizator próbuje ominąć linkiem „dołącz bez
logowania". Okno „Dołącz do meczu bez logowania" (`EventDetailClient.tsx`, formularz gościa)
ma dziś pod polem e-mail jedno zdanie: „Tylko do wiadomości o tym meczu: zmiana, odwołanie,
zwolnione miejsce. Bez hasła i bez zakładania konta." Nic w wymaganiu pola się nie zmieniło,
zmienia się wyłącznie to, co gość widzi, zanim je wypełni.

Ekran „Świetnie! Jesteś w składzie" (ten sam plik, po zapisie) i `/gracz/przejmij/[token]`
(zaproszenie do założenia konta wysyłane dzień po meczu) miały dotąd DWIE różne listy
korzyści z konta — obie z obietnicami bez pokrycia („dołączysz do ekipy”, „przejrzysz
otwarte gry w okolicy”, patrz F-7 niżej). Dziś jest jedna, `KORZYSCI_KONTA`
(`content/kontoGoscia.ts`), renderowana w obu miejscach przez `.map()`. Treść mailowa
`zaloz_konto` (`supabase/functions/powiadom-goscia/tresc.ts`) trzyma tę samą listę ręcznie —
pilnuje zgodności `kontoGoscia.test.ts`, czytając `tresc.ts` jako tekst.

Od 2026-09-08 wszystkie funkcje wysyłają z **domeny kanonicznej** przez `BOJO_NADAWCA`
(domyślnie `Bojo <noreply@bojo.pl>`); `send-invites` i `notify-game-alert` używały wcześniej
`noreply@bojo.app`, czyli domeny innej niż strona — co samo w sobie kieruje maile do spamu
i psuje reputację nadawcy dla pozostałych kanałów. Maile niosą też `reply_to`
(`LEGAL.contactEmail`), więc odpowiedź realnie dociera: nadawcą jest `noreply@`, a w fazie
zbierania pierwszych organizatorów odpowiedź na maila jest najtańszym kanałem opinii.

⚠️ **`reply_to` ma tylko NASZA poczta — GoTrue nie wysyła tego nagłówka i nie ma
w panelu pola, żeby go dodać.** Dlatego zdanie „Odpisz na tę wiadomość" wolno postawić
wyłącznie w mailach z `powiadom-goscia`. W szablonach Auth (reset hasła, magic link,
potwierdzenie i zmiana adresu) ta sama stopka była obietnicą bez pokrycia: odpowiedź szła
na `noreply@bojo.pl`, czyli donikąd, i nikt by się o tym nie dowiedział — ani piszący, ani
my. Szablony Auth podają więc adres kontaktowy wprost i mówią otwarcie, że odpowiedź na
samą wiadomość nie dotrze. Zgłoszone przez właściciela, który kliknął „Odpowiedz"
i zobaczył `noreply@` w polu odbiorcy.

**Maile logowania (reset hasła, magic link) też idą przez Resend — od 2026-09-11.**
To DRUGI, niezależny kanał: nasza poczta wychodzi z bazy przez `pg_net`, a te wysyła
GoTrue. Szły wbudowaną usługą Supabase, przy której panel sam ostrzega, że ma ostre limity
i nie jest przeznaczona do produkcji — a link do logowania, który nie doszedł, kosztuje
dokładnie tyle co brak konta. Dziś Authentication → Emails → SMTP Settings wskazuje
`smtp.resend.com:465` (użytkownik `resend`, nadawca `noreply@bojo.pl`), więc obie drogi
wychodzą z tej samej zweryfikowanej domeny i budują jedną reputację nadawcy.

Konfiguracja jest w panelu, nie w repo — i ma jedną pułapkę wartą zapisania: pole hasła
przyjmuje **wartość** klucza Resend, a nie nazwę sekretu `RESEND_API_KEY`. Sekrety funkcji
brzegowych nie podstawiają się w ustawieniach Auth. Po zapisaniu hasła nie da się odczytać,
więc pomyłki nie widać po wyglądzie pola.

Sprawdzać trzeba wysyłką, ale **`200` z `/auth/v1/recover` niczego nie dowodzi** — usługa
wbudowana odpowiada identycznie, a GoTrue przy złym haśle nie robi odwrotu do niej, tylko
oddaje `500`. Rozstrzyga `auth_logs`, przez BRAK wpisu `{"event":"mail.send",
"mail_from":"noreply@mail.app.supabase.io"}`: ten wiersz emituje wyłącznie mailer
wbudowany, więc jego nieobecność przy udanym `/recover` znaczy „poszło relayem
zewnętrznym". Drugi ślad to przeładowanie konfiguracji — `GOTRUE_RATE_LIMIT_EMAIL_SENT`
skacze z `2/1h` na `30` dokładnie w chwili zapisania własnego SMTP-a, więc limitu nie
trzeba podnosić ręcznie. Sprawdzone tą drogą 2026-09-11.

### Mail powitalny (migracja `134`)

Tym samym kanałem idzie **powitanie po założeniu konta** — pierwsza wiadomość, jaką Bojo
w ogóle wysyła nowemu użytkownikowi. Przy rejestracji hasłem GoTrue wysyłał
„potwierdź adres” i na tym kontakt się kończył; przy Google nie było nawet tego.

**Wyzwalacz reaguje na POTWIERDZONY adres** — na `INSERT` z wypełnionym
`email_confirmed_at` albo na przejście tej kolumny z pustej na wypełnioną.

Przy dzisiejszych ustawieniach Supabase (**„Confirm email” jest WYŁĄCZONE**) adres jest
potwierdzony już przy zakładaniu konta — i dla hasła, i dla Google — więc mail idzie
natychmiast obiema drogami. Warunek nie jest przez to zbędny: gdyby „Confirm email”
kiedykolwiek włączono, powitanie samo przesunie się za potwierdzenie, zamiast przychodzić
równolegle z prośbą o nie. Jeden warunek obsługuje obie konfiguracje.

⚠️ Skoro adresu dziś nikt nie weryfikuje, **da się założyć konto na cudzy adres** i powitanie
pójdzie do kogoś, kto o nie nie prosił. To własność ustawienia, nie tego maila — znika wraz
z włączeniem „Confirm email”.

Treść (`supabase/functions/powiadom-goscia/tresc.ts`, przypadek `powitanie`) prowadzi
**najpierw do stworzenia meczu** — to jedyna droga, która działa w dniu zero, bez żadnego
innego użytkownika po drugiej stronie. Grupa jest druga (wciąga więcej ludzi naraz, ale
trzeba już mieć ekipę), szukanie gry trzecie i uczciwie opisane jako to, na co przy tej
liczbie otwartych meczów nie ma co liczyć. Dwie rzeczy, których tam świadomie NIE ma:
zachwalania i obietnicy pełnej półki otwartych gier. Prośba o odpowiedź na maila JEST —
od 2026-09-08 wychodzi nagłówek `reply_to` z adresem z regulaminu, więc odpowiedź realnie
dociera; niesie ją stopka każdego maila.

### Maile mają wersję graficzną — od 2026-09-11

Do tej daty funkcja wysyłała wyłącznie `text:`. Wyglądało to jak notatka z notatnika:
gołe adresy URL, brak nagłówka, a Gmail podkreślał na niebiesko przypadkowe fragmenty
(nazwę ulicy z pola „miejsce"!), bo sam zgadywał, co jest odnośnikiem. Pierwsza
wiadomość, jaką Bojo wysyła człowiekowi, jest jednocześnie pierwszym dowodem, że to
działające narzędzie, a nie skrypt — a w fazie zbierania organizatorów ten dowód idzie
do kilkunastu osób z każdego meczu.

**Obie wersje powstają z JEDNEGO opisu treści** (`powiadom-goscia/tresc.ts`): `tresc()`
mówi, CO jest w mailu — jako lista bloków (`akapit`, `mecz`, `lista`, `przycisk`, `link`,
`drobne`) — a `doTekstu()` i `doHtml()` decydują JAK to pokazać. Dwa szablony obok siebie
rozjechałyby się przy pierwszej poprawce: ktoś zmieniłby zdanie w HTML-u i zapomniał
o tekście. Tutaj rozjazd jest niemożliwy, bo źródło jest jedno.

**Wersja tekstowa zostaje i nie jest zapasem na wszelki wypadek** — mail bez `text:`
filtry antyspamowe traktują gorzej, a dla czytnika ekranu i klienta z wyłączonymi
obrazkami bywa jedyną czytelną wersją.

Trzy rzeczy, które wymusza sam format:

- **Style wyłącznie w atrybucie `style`.** Klienty pocztowe wycinają `<style>` i arkusze
  zewnętrzne, więc nie ma tu Tailwinda ani zmiennych CSS — kolory marki są wpisane
  liczbowo i muszą zgadzać się z `tailwind.config.ts` oraz `globals.css`.
- **Escapowanie treści od użytkownika.** Tytuł meczu i nazwę miejsca pisze człowiek,
  więc do HTML-a nigdy nie trafiają surowe — inaczej cudzy tytuł rozbiłby układ maila,
  a w skrajnym przypadku wstrzyknął do niego cudzy odnośnik.
- **Przycisk na pełną szerokość.** Mail czyta się prawie wyłącznie na telefonie,
  a przycisk węższy niż kciuk jest przyciskiem tylko z nazwy.

Stopka niesie **domenę kanoniczną i bieżący rok** — oba liczone, nie wpisane na sztywno.
Pilnuje tego `frontend/src/__tests__/mailePowiadomien.test.ts`: sprawdza, że każdy powód
ma obie wersje, że HTML niesie każde zdanie z tekstu, że tytuł z `<script>` wychodzi
zescapowany i że w mailu nie ma adresu `vercel.app`.

Idempotencja powitania nie ma daty w kluczu: ma pójść **raz w życiu konta**, nie raz
dziennie. Dziennik jest wspólny dla całej poczty (`maile_wyslane`, dwa możliwe klucze —
wpis w składzie albo konto).

Testy: `supabase/test/poczta-goscia.sql` — kto dostaje, kto NIE, idempotencja przy drugim
uruchomieniu i to, że zmiana samego opisu meczu nie generuje poczty.

### Poczta do konta z KONTEM — zawsze cztery powody, zapasowo cztery kolejne (migracje `140`/`169`)

Gość bez konta z podanym adresem był do 2026-09-27 lepiej poinformowany niż gracz
Z KONTEM: dostawał mail przy zapisie, dzień przed meczem, przy zmianie warunków
i przy odwołaniu (`133`/`137`), podczas gdy konto miało wyłącznie dzwonek w aplikacji
i push — TYLKO wtedy, gdy sam go włączył w przeglądarce. Kto push wyłączył (albo nigdy
nie włączył — **3 z 33 graczy i 2 z 9 organizatorów na produkcji**) i nie wchodził do
aplikacji, o odwołaniu meczu nie dowiadywał się WCALE. Skutki brał na siebie organizator.

**Dwie grupy powodów, jeden wyzwalacz (`wyslij_mail_po_powiadomieniu`), dwie zasady:**

| Grupa | Powody | Kiedy mail |
|---|---|---|
| **Zawsze** (`140`) | `mecz_odwolany`, `zmiana_terminu`, `zmiana_warunkow_meczu`, `mecz_przywrocony` | zawsze, niezależnie od pusha — niedoręczenie kończy się czyimś wyjazdem na boisko |
| **Zapas bez pusha** (`169`, Z-1) | `przypomnienie_o_meczu`, `reserve_claim_offered`, `zaproszenie_na_mecz`, `po_meczu_do_domkniecia` | wyłącznie, gdy konto **nie ma żadnej** subskrypcji w `push_subscriptions` |

Świadomie POZA obiema listami: `prosba_o_dolaczenie` (organizatorzy czytają w 2 minuty),
`komplet_skladu`, `wiadomosc_w_*`, `nowy_mecz_w_grupie`, `sklady_opublikowane` — żadne
z nich nie kończy się czyimś wyjazdem na boisko bez meczu, a poczta wysyłana przy byle
czym przestaje być czytana także przy rzeczach ważnych.

**Treść z dzwonka, jedno źródło.** `wyslij_mail_do_konta()` czyta `notifications.body`
tego samego wiersza, który wyzwolił wysyłkę (`v_tresc`; wyzwalacz jest `AFTER INSERT`,
więc wiersz jest widoczny w tej samej transakcji) — zamiast utrzymywać to samo zdanie
(„brakuje 2 (12/14)” u organizatora, kto zaprasza) w SQL po raz drugi. `reserve_claim_offered`
dodatkowo liczy `oferta_do` z `claim_offered_at` uczestnika i `reserve_claim_minutes`
meczu. `przypomnienie_o_meczu` niesie znacznik `organizator` (`e.organizer_id = p_user`):
funkcja brzegowa (`powiadom-goscia/tresc.ts`) pokazuje organizatorowi inny temat i dokłada
akapit ze stanem składu, gdy jest.

**Bezpiecznik dzienny — WYŁĄCZNIE dla czterech powodów z `169`.** Resend na darmowym
planie przepuszcza 100 maili dziennie **łącznie z mailami logowania** (SMTP Supabase
idzie przez ten sam klucz). `wyslij_mail_do_konta()` wychodzi cicho, gdy `maile_wyslane`
z bieżącej doby ma już `limit_dzienny` wierszy (domyślnie **80**, wpis w `konfiguracja_poczty`
bez migracji). Cztery powody krytyczne z `140` limitu nie mają. Osobny, WIDOCZNY strażnik
zbliżania się do limitu Resend (próg 70/100) → `zdrowie-produkcji.yml`, „Sprawdź dzienny
limit poczty” (Z-1a) — bez niego organizator dowiaduje się o dobitym limicie dopiero, gdy
ktoś zapyta „czemu nie przyszedł mail”.

**Ustawienia w profilu** (`UstawieniaMaili.tsx`) pokazują obie grupy osobno, pod nagłówkami
„Zawsze” i „Gdy nie masz powiadomień na telefonie” — `lib/ustawieniaPowiadomien.ts` trzyma
je jako `RODZAJE_MAILOWE_ZAWSZE`/`RODZAJE_MAILOWE_BEZ_PUSHA` (`RODZAJE_MAILOWE` zostaje jako
suma, dla wywołań, którym rozróżnienie jest niepotrzebne). Obie listy MUSZĄ zgadzać się
z ostatnią definicją wyzwalacza w migracjach — pilnuje tego `ustawieniaPowiadomien.test.ts`,
czytając wszystkie `supabase/migrations/*.sql` tym samym wzorcem co `harmonogramMeczu.test.ts`.

**Propozycja pusha dla organizatora (Z-2).** `zaproponujPowiadomienia()` wołał dotąd
wyłącznie zapis gracza (`handleJoin`) — organizator, który założył mecz, nigdy nie widział
tej zachęty, mimo że traci najwięcej (prośby o dołączenie, komplet składu, rozliczenie po
meczu). `EventDetailClient.tsx` woła ją dziś też po `handleShare` (wysłanie/skopiowanie
linku do świeżo utworzonego meczu), a `ZachetaPush` dostaje `organizator={isOwner}` —
nagłówek i opis paska zamieniają się na treść o prośbach o dołączenie i rozliczeniu.

**Kolejność wdrożenia migracji `169` miała znaczenie: funkcja brzegowa PRZED migracją.**
Odwrotna kolejność: `tresc()` dostaje nieznany powód, zwraca `null`, a `maile_wyslane`
i tak zapisuje „wysłane” — mail przepada po cichu (ta sama pułapka co krok 4 w README
funkcji brzegowej).

Testy: `supabase/test/poczta-do-kont.sql` (osiem powodów, bezpiecznik dzienny, `oferta_do`),
`frontend/src/__tests__/ustawieniaPowiadomien.test.ts`, `frontend/src/__tests__/mailePowiadomien.test.ts`,
`frontend/src/__tests__/zachetaPush.test.tsx`.

---

## Przypomnienia — jedyne powiadomienia, które powstają same (migracja `129`)

Do 2026-09-02 w całym Bojo nie było ANI JEDNEGO powiadomienia opartego o czas: wszystkie
(`025`, `062`, `065`, `067`, `070`, `072`, `076`, `079`, `113`, `114`, `116`) są reakcją na
czyjeś kliknięcie. W praktyce znaczyło to, że nikt nie dostawał „jutro grasz o 20:00",
organizator nie dostawał „jutro mecz, brakuje 2 osób" — czyli tracił ostatni moment, w którym
da się jeszcze kogoś dociągnąć — a po meczu nic nie prosiło o wynik ani rozliczenie.
**Przypominanie to jest ta czynność, którą organizator wykonuje ręcznie co tydzień
na WhatsAppie.**

| Kiedy | Kto dostaje | Treść |
|---|---|---|
| Dzień przed, ok. 18:00 | wszyscy z miejscem w składzie (bez rezerwy, bez poczekalni, bez obserwujących) | „Jutro 20:00 · Orlik Sołacz" |
| Dzień przed, ok. 18:00 | organizator — jedno powiadomienie, także gdy sam gra | to samo plus „· brakuje 2 (12/14)", gdy skład niepełny |
| Dzień po meczu | organizator, **tylko gdy jest co domknąć** | „Mecz rozegrany. Wpisz wynik, odhacz wpłaty — 3 osób jeszcze nie oddało." |

Trzy rzeczy, które wynikają z tego wprost: **push jedzie za darmo** (wyzwalacz z `102` łapie
każdy INSERT do `notifications`), **wyłączenie działa za darmo** (`109` filtruje po typie —
oba nowe typy są w `RODZAJE_POWIADOMIEN`), a **podwójne uruchomienie nic nie psuje**
(`NOT EXISTS` na użytkownik+mecz+typ; zadanie cron potrafi wystartować dwa razy, a duplikat
powiadomienia o meczu czyta się jak zmiana w meczu).

Warunek „jest co domknąć" przy powiadomieniu po meczu jest istotą, nie optymalizacją:
przypomnienie wysyłane po KAŻDYM meczu, także w pełni rozliczonym, jest hałasem — a wyłączony
kanał nie dowozi już niczego, łącznie z tym, co ważne.

Zegar to zadanie `pg_cron` `bojo-przypomnienia` (16:00 UTC = 18:00 czasu polskiego latem).
Sprawdzenie: `SELECT jobname, schedule, active FROM cron.job WHERE jobname = 'bojo-przypomnienia';`.
Testy: `supabase/test/przypomnienia.sql` (kto dostaje, z jaką treścią, idempotencja) —
funkcji nie widzi ani `tsc`, ani Vitest, ani Playwright, bo nie ma dla niej interfejsu.

## „Powtórz ten mecz" na `/moje-gry → Historia` — usunięte

Krótko istniał tu przycisk pod KAŻDĄ kartą w Historii (`PowtorzZHistorii.tsx`, ustalenie
`O-40`). Usunięty 2026-09-13, zgłoszone wprost: link powtarzał się na każdej karcie
listy, a te same dwie akcje już istnieją na stronie meczu — „Powtórz mecz (skopiuj)"
w zakładce Ustawienia (`EventDetailClient.tsx`) i przycisk „Powtórz" w karcie „Po meczu"
(`PoMeczuCard.tsx`). Kto chce powtórzyć mecz, otwiera go i używa jednej z tych dwóch —
nie potrzeba trzeciego wejścia rozsianego po liście.

## Awaria wczytania meczu to nie jest brak meczu

Strona meczu (`app/wydarzenia/[id]/EventDetailClient.tsx`) miała do 2026-09-03 jeden `try`
wokół całego wczytywania, którego `catch` ustawiał `notFound` — czyli KAŻDY błąd renderował
„Nie znaleziono wydarzenia”. Do tego pierwszą instrukcją w tym bloku było
`await syncReserveClaim(id)`: **porządkowanie kolejki rezerwowej**, czynność pomocnicza,
której awaria gasiła całą stronę.

Dlaczego to ważniejsze, niż wygląda: strona meczu to jedyny artefakt, który organizator
wysyła 10–14 osobom. Gracz na słabym zasięgu czytał komunikat znaczący „twój kolega
wysłał ci link do czegoś, czego nie ma” — i odbijało się to na organizatorze, nie na Bojo.

Dziś:

- `syncReserveClaim()` leci PO `getEvent()`, bez `await` w łańcuchu danych i z `.catch(() => {})`
  — tym samym wzorcem co `getWypisania()` obok. To samo dotyczy wyniku meczu (`loadMatchData`).
- `getEvent()` rzuca `BladWczytania` z **kodem PostgREST-a** (`lib/events.ts`). Jedyny kod,
  który znaczy „nie ma takiego wiersza”, to `PGRST116` (`.single()` przy zerze wierszy)
  — rozpoznaje go `toBrakWiersza()`.
- `PGRST116` → „Nie znaleziono wydarzenia” (bez zmian). Cokolwiek innego → nowy ekran
  „Nie udało się wczytać meczu” z przyciskiem „Spróbuj ponownie” (woła `load()`)
  i zdaniem **„link jest w porządku”** — to zdanie jest tu właściwą treścią, bo chroni
  organizatora przed zarzutem, że wysłał zły adres.

Pilnuje tego `e2e/mecz-blad-wczytania.klikalnosc.spec.ts`: 500 daje ekran ponowienia,
`PGRST116` daje „nie znaleziono”, a przycisk da się realnie kliknąć. Sprawdzone, że bez
poprawki dwa z trzech testów padają.

## Okna potwierdzeń zamiast `confirm()` przeglądarki

Najcięższe decyzje organizatora potwierdzało do 2026-09-02 systemowe okno przeglądarki.
Trzy rzeczy naraz były z tym nie tak: na telefonie (a zwłaszcza w PWA na ekranie głównym)
szare pudełko z „OK / Anuluj" czyta się jak błąd strony, a nie jak pytanie zadane przez
aplikację, która ma już własne, porządne okna; `confirm()` mieści JEDNO ZDANIE, więc
„Odwołać mecz? Uczestnicy zobaczą że mecz jest odwołany." nie mówiło ani o powiadomieniach,
ani o gościach bez konta, ani o tym, że odwołanie da się cofnąć; i nie da się w nim pokazać,
że akcja trwa — przy wolnej sieci kończyło się to drugim kliknięciem w to samo.

`components/ui/OknoPotwierdzenia.tsx` + hak `lib/usePotwierdzenie.tsx`. Hak zachowuje kształt
wywołania jeden do jednego (`if (await potwierdz({…}) !== 'tak') return;`), więc zamiana nie
wymagała osobnego stanu na każdą akcję — to było istotne w `EventDetailClient.tsx`, który
audyt oznacza jako regresyjny hot spot. Okno mieści **listę konsekwencji** i opcjonalną
DRUGĄ DROGĘ (`akcjaDodatkowaLabel`). Układ mobile-first: bazowo arkusz przy dolnej krawędzi,
od `sm:` wyśrodkowany; główna akcja pierwsza i pełnej szerokości.

Gdzie działa (strona meczu): odwołanie meczu, usunięcie ze składu, przeniesienie do rezerwy,
dopisanie ponad limit, zatwierdzenie i usunięcie propozycji składów, masowe oznaczenie
wpłat — oraz „Nie mogę grać" na stronie wpisu gościa. Treści mówią, KTO dostanie
powiadomienie, a przycisk **„Odwołaj i wyślij wiadomość"** otwiera arkusz udostępniania
z gotowym tekstem (`tekstOdwolania()` w `lib/eventShare.ts`) — dla gości bez konta czat
jest jedynym kanałem, jaki mają.

**Konsekwencje odwołania liczy `konsekwencjeOdwolania()`, nie okno samo (od 2026-09-12,
ustalenie `S-4`).** Wcześniej `handleCancel()` liczyło odbiorców po swojemu —
`[...regulars, ...reserves]`, czyli węziej niż faktycznie powiadamia wyzwalacz `070`
(ten obejmuje też obserwujących i czekających na akceptację) — i mówiło „dostanie
e-mail, JEŚLI podała adres", choć kolumna pochodna `ma_guest_email` (migracja `137`)
niesie dokładną odpowiedź. Dziś `komuDojdzie(participants, event.organizerId)` +
`konsekwencjeOdwolania()` z `lib/zmianyMeczu.ts` — ta sama para funkcji, którą okno
edycji już używa przez `konsekwencjeZapisu()` — liczy WSZYSTKICH związanych z meczem
i dzieli ich dokładnie na trzy zdania: ilu z kontem dostanie powiadomienie w Bojo, ilu
gości dostanie e-mail, ilu gości bez adresu trzeba powiadomić samemu.

**Notatka organizatora przy odwołaniu, od 2026-09-12.** Okno mówiło dotąd wyłącznie KTO
dostanie powiadomienie, nie dawało miejsca na DLACZEGO ani co dalej — jedyną drogą było
„Odwołaj i wyślij wiadomość", czyli osobna wiadomość na czacie, którą widzi tylko ten, kto
tam zajrzy. Opcja `notatka` w `OpcjePotwierdzenia` (etykieta + placeholder) dokłada pole
tekstowe pod konsekwencjami; wartość czyta się PO rozstrzygnięciu przez `pobierzNotatke()`,
nie przez wynik `potwierdz()` — zmiana typu wyniku dotknęłaby wszystkie siedem plików, które
porównują go z gołym stringiem (`wybor === 'nie'`). Pole jest niekontrolowane (`ref`, nie
`useState`), żeby każde naciśnięcie klawisza nie renderowało całego drzewa wołającego. Dziś
jedyne użycie to okno odwołania meczu: notatka trafia do dzwonka, push, maila (do konta
i do gościa — migracja `142`) oraz do tekstu na czacie i do czerwonego banera „Mecz
odwołany" na stronie meczu, czyli do wszystkich miejsc, które i tak już mówią o odwołaniu.

**Domknięte 2026-09-03.** Zostały wtedy jeszcze SZEŚĆ wywołań `confirm()`, wszystkie na
ścieżce organizatora — poprzednia runda zatrzymała się na samej stronie meczu:

| Gdzie | Co |
|---|---|
| `components/events/ZaprosZnajomychPanel.tsx` (do 2026-09-13 `CzyGramyPanel.tsx`) | „Otwórz dla okolicy” — zmiana meczu prywatnego na publiczny. Przeoczone, bo przycisk jest w komponencie POTOMNYM strony meczu; potwierdzenie stoi dziś w `EventDetailClient` (`handleOtworzDlaOkolicy`), razem z resztą okien tej strony |
| `app/grupy/[id]/GroupDetailClient.tsx` | opuszczenie ekipy, usunięcie gracza z ekipy |
| `app/grupy/[id]/edytuj/page.tsx` | nowy link zaproszenia, opuszczenie ekipy, **usunięcie ekipy** |

Usunięcie ekipy jest z nich najcięższe i było najgorzej opisane: jedno zdanie w oknie, które
wygląda jak komunikat przeglądarki. Dziś ma cztery konsekwencje jedna pod drugą — co znika
(rozmowa, tablica, skład, statystyki), co ZOSTAJE (mecze, tylko bez przypisania do ekipy),
co tracą członkowie i że nie da się tego cofnąć.

Przy „Otwórz dla okolicy” najważniejsza jest trzecia linijka: **że decyzję da się
cofnąć**. `confirm()` nie miał gdzie tego zmieścić, więc czytała się jak nieodwracalna.

Pilnuje tego `__tests__/oknaZamiastConfirm.test.ts` — skanuje `app/wydarzenia`, `app/grupy`,
`app/moje-gry`, `components/events` i `components/groups` i pada, gdy `confirm()` tam wróci.
Panel administratora i `/rezerwacje` (za wyłączoną flagą) są świadomie poza zakresem: tam
pyta się kogoś innego i w innym kontekście.

## Plakietka „Wczesny etap" na landingu

**Usunięta 2026-12-05 (decyzja właściciela, przegląd „gość z linku”).** Plakietka,
wyciszone karty i zdanie „Bojo dopiero się rozkręca” w pustym stanie meczów mówiły
nowej osobie „nie ufaj nam”, zanim zobaczyła cokolwiek. Uczciwość zostaje w treści
kart (np. „Szczegóły uzupełniamy obiekt po obiekcie”), bez osobnego znacznika.
Komponent `WczesnyEtapBadge` usunięty. Opis niżej to historia decyzji.

Pozycje w `components/home/landing/content.ts` mogą mieć opcjonalne pole
`wczesnyEtap: true`. Karta renderuje się wtedy wyciszona (`opacity-80`, ikona
`bg-slate-100 text-slate-400`) i dostaje plakietkę `WczesnyEtapBadge` pod tytułem.
To **nie jest** `disabled` ani wyszarzenie do nieczytelności — funkcja działa, tylko nie
w pełnej skali, a karta ma dalej sprzedawać.

Dziś oznaczone są dwie:

| Pozycja | Dlaczego |
|---|---|
| `LANDING_STEPS[2]` „Brakuje ludzi? Otwórz mecz" | otwartych gier bywa mało — obietnica „społeczność dobierze skład" nie ma jeszcze pokrycia |
| `LANDING_VALUES[4]` „Boiska w jednym miejscu" | lokalizacje są kompletne, ale nawierzchnia i typ obiektu wypełnione w mniejszości wierszy |

`LANDING_STEPS` renderuje dziś **wyłącznie** `LandingHowItWorks.tsx` (landing dla
wylogowanego). Druga kopia — `OnboardingSection` na pulpicie zalogowanego — zniknęła
razem z `AppHome.tsx` (2026-08-23): ta treść odpowiada na pytanie osoby BEZ konta,
a stała na ekranie kogoś, kto ma już mecze i ekipy. Kto szuka jej z konta, ma
`/jak-dziala-bojo` i `/faq`. Plakietka `WczesnyEtapBadge` zostaje osobnym komponentem,
bo dzieli ją jeszcze nagłówek i `PustyStanMeczow`.

Pusty stan `PustyStanMeczow` uprzedza tym samym tonem, że otwartych gier bywa mało
i szybszą drogą jest własny mecz plus link do znajomych.

### „Możesz dołączyć już dziś” liczy czas polski, karta nie zależy od „teraz” w HTML

Od 2026-09-25 (W-3, [faza1-przejscie-e2e-plan.md](./faza1-przejscie-e2e-plan.md)).
`LandingOpenGames.tsx` jest komponentem serwerowym, a serwer (Vercel) stoi na UTC.
Filtr „mecz jeszcze się nie zaczął” idzie przez `czyPrzedStartemWPolsce()`
(`lib/czasPolski.ts`), nie przez `isEventJoinable()` — to drugie liczyło w strefie
procesu i latem pokazywało mecz przez dwie godziny po starcie.

`EventBrowseCard` renderuje się tu na serwerze. Etykiety względne („Dzisiaj”, „Jutro”,
„za 2 h”) liczy dopiero po montażu (`usePoMontazu()`), wcześniej pokazuje datę
bezwzględną. Bez tego tekst z serwera (UTC) różnił się od pierwszego renderu
w Warszawie, React zgłaszał błąd hydracji i renderował całą stronę główną od nowa.
Pilnują: `__tests__/kartaMeczuSsr.test.tsx` (HTML karty nie zależy od godziny)
i `e2e/hydracja.klikalnosc.spec.ts` (wszystkie `TRASY` w strefie Europe/Warsaw).

---

## Moduł turniejowy (`/turnieje/*`)

Flaga `SHOW_TURNIEJE` — **włączona od 2026-09-16** (Etap 4, migracja `150`), po pięciu
etapach budowanych w osobnych PR-ach. Pełny plan produktowy i techniczny →
[docs/turnieje-plan-duze-klocki.md](./turnieje-plan-duze-klocki.md) i
[docs/turnieje-plan-srednie-klocki.md](./turnieje-plan-srednie-klocki.md); stan wdrożenia
etapów → [BACKLOG.md §6](../BACKLOG.md#6-turniej--stan-i-co-zostało).

**Etap 0 (migracja `145`) — zbudowane:** turniej z parametrami (`lib/turnieje.ts`),
zgłoszenia i skład drużyn (`lib/turniejDruzyny.ts`), etykiety i odmiana
(`lib/turniejEtykiety.ts`). Trasy: `/turnieje` (lista), `/turnieje/nowe` (kreator —
jeden ekran, nie wielokrokowy wizard jak `/wydarzenia/nowe`), `/turnieje/[id]`
(zakładki Info/Drużyny), `/turnieje/[id]/zglos`, `/turnieje/[id]/panel` (zakładki
Drużyny/Ludzie/Ustawienia), `/t/[kod]` (lądowanie z linku drużyny — kapitanat,
„to ja" do wolnego wpisu składu, albo nowy zawodnik; ten sam wzorzec co `/d/[code]`
i `/g/[code]`).

**Ściana logowania jest głównym mechanizmem zakładania kont w tym module** — skład
drużyny (`turniej_zawodnicy`) czyta wyłącznie zalogowany, egzekwowane w RLS, nie w UI
(patrz [domena.md](./domena.md#turniej-ściana-logowania-i-uprawnienia)).

**Etap 1 (migracja `146`) — zbudowane:** generator terminarza, czyste funkcje w
`lib/turniejFormat.ts` (losowanie grup, „każdy z każdym", drabinka pucharowa z wolnymi
losami, rozstawienie na arenach i w czasie, szacunek czasu trwania — patrz
[domena.md](./domena.md#turniej-terminarz-i-drabinka-146)); funkcje sięgające do bazy
w `lib/turniejMecze.ts`. Na `/turnieje/[id]` doszła zakładka **Terminarz** (lista meczów,
komponent `components/turnieje/KartaMeczu.tsx` — reużywany dalej przy drabince i stronie
drużyny). W panelu doszła zakładka **Terminarz**, łącząca w JEDNYM ekranie zarządzanie
arenami, losowanie grup (dla formatu „Grupy → puchar") i generowanie/podgląd/zapis
terminarza oraz jego przesuwanie o N minut — świadome odejście od trzech osobnych
zakładek (Losowanie/Terminarz/Areny) z pierwotnego rozpisania w
[turnieje-plan-srednie-klocki.md](./turnieje-plan-srednie-klocki.md), żeby nie mnożyć
zakładek w pasku, który już ma cztery pozycje.

**Etap 2 (migracja `147`) — zbudowane:** rozgrywka na żywo. Nowa trasa
`/turnieje/[id]/mecz/[meczId]` — publiczny podgląd (wynik, przebieg meczu) dla każdego,
konsola prowadzącego (start meczu, zapis goli/kartek/punktów albo setów siatkówki,
„Cofnij ostatnie", zakończenie z karnymi i MVP) dla tego, kto ma prawo prowadzić ten
mecz (`czyProwadziMecz()` w `lib/turniejMecze.ts` — ta sama funkcja `czy_prowadzi_mecz()`,
którą sprawdza RLS, wołana wprost, żeby UI i baza nigdy się nie rozjechały). Czyste
funkcje liczenia wyniku w `lib/turniejWynik.ts` (samobójczy dolicza się przeciwnikowi,
remis w fazie pucharowej wymaga karnych, sety siatkówki) — patrz
[domena.md](./domena.md#turniej-rozgrywka-na-żywo-147). Karty meczu na Terminarzu
(`/turnieje/[id]` i panel) prowadzą teraz do tej strony.

**Siatkówka (migracja `200`, 2026-12-02) — zbudowane:** w „Zasadach gry” (kreator
i panel, tylko siatkówka i plażówka) pola „Najwięcej setów”/„Liczba setów”, „Set do … pkt”
i „Grane zawsze wszystkie sety” zamiast „Mecz w dwóch połowach”. Konsola meczu pokazuje
„Set N z M, do X pkt” (punkty klikane albo wpisane po secie), podświetla „Zakończ set” po osiągnięciu progu i po secie
rozstrzygającym sama otwiera „Zakończ mecz”. Szybki wpis wyniku przyjmuje punkty każdego
seta („+ Kolejny set”), tabela ma kolumny „S” i „MP”, a przy równych punktach i setach
rozstrzygają małe punkty. Strona turnieju opisuje mecz zasadami setów („2 sety do 15,
grane oba”). Generator terminarza nie stawia drużynie dwóch meczów pod rząd na styku
kolejek. Reguły → [domena.md](./domena.md#turniej-siatkówka-sety-i-małe-punkty-200).

**Małe punkty i punkty za mecz (2026-12-19, prośba z turnieju w Lipnicy):** przy
drużynach w meczu grupy albo ligi to, co mecz dał im w tabeli („3 pkt”, „1 pkt”,
„0 pkt”) i wyniki setów („15:12, 13:15”, set w toku w nawiasie) stoją WYŁĄCZNIE
na stronie meczu, w nagłówku pod wynikiem. Z listy meczów (`WierszMeczu`) i karty
meczu (`KartaMeczu`: panel, strona drużyny) zniknęły tego samego dnia decyzją
właściciela: zaśmiecały wiersz (sety w #594, „pkt” zaraz po nim). Punkty liczy
`punktyTabeliZaMecz()` (`lib/turniejWynik.ts`) tą samą regułą co `obliczTabele()`,
pilnuje tego `malePunktyIPunktyZaMecz.test.tsx`.

**Etap 3 (bez nowej migracji) — zbudowane:** tabela i statystyki, liczone w
przeglądarce (`lib/turniejTabela.ts`, `lib/turniejStatystyki.ts`) — patrz
[domena.md](./domena.md#turniej-tabela-i-statystyki-bez-nowej-migracji). Nowa
zakładka **Wyniki** na `/turnieje/[id]`: tabela grupy/ligi (`TabelaGrupy.tsx`, publiczna),
drabinka pucharowa (`Drabinka.tsx` — od 2026-12-23 narysowane drzewko z liniami,
niżej „Drabinka jako drzewko”) i klasyfikacja strzelców/
asystentów/MVP (`Klasyfikacja.tsx`, za ścianą logowania, jak skład drużyny). Konsola
prowadzącego (`/turnieje/[id]/mecz/[meczId]`) dostała przy okazji picker asysty przy
golu — bez tego klasyfikacja asystentów byłaby zawsze pusta.

**Przebudowa po przeglądzie na żywo (2026-09-17, bez migracji).** Dzień po scaleniu
sześciu zakładek przegląd modułu na telefonie (niezalogowany, 390×844) pokazał, że sześć
to wciąż za dużo: pasek nie mieścił się w szerokości ekranu, więc „Drabinka" była UCIĘTA
i istniała tylko dla kogoś, kto pomyślał, żeby przewinąć w bok. Dziś są **trzy**:

| Zakładka | Zawiera |
|---|---|
| Mecze | przełącznik Terminarz / Rozegrane + klasyfikacje pod spodem |
| Tabela i drabinka | tabele grup ze zwijanymi wynikami, pod nimi drabinka |
| Drużyny | drużyny pogrupowane po grupach |

**Info przestało być zakładką** — to nagłówek turnieju, nie jedna z rzeczy do porównania,
więc stoi na górze KAŻDEJ zakładki. Dostało stały szablon: Kiedy · Gdzie (+ Nawiguj) ·
Format (z opisem) · Zasady (czas meczu, przerwa, punktacja, karne) · Koszt **od drużyny** ·
Organizator (link do profilu). Wcześniej była tam data, boisko i licznik drużyn — czytający
nie wiedział, czy 50 zł to od drużyny czy od gracza, ani kto turniej organizuje.

**Pasek „co dotyczy mnie"** pod Info dla kogoś, kto gra: nazwa drużyny, następny mecz jako
odnośnik, stan wpisowego dla kapitana. Bez niego turniej był zestawem tabelek dla widza,
a wchodzi w niego przede wszystkim uczestnik.

**Stare adresy prowadzą tam, gdzie ich treść dziś mieszka** — `?tab=terminarz` otwiera
Mecze w widoku Najbliższe, `?tab=wyniki` w widoku Rozegrane, `?tab=drabinka` → Tabela.
Link wysłany komuś tydzień temu nie może lądować na czymś innym.

**Termin ma jeden zapis w całym module** (`etykietaTerminu()` w `lib/turniejEtykiety.ts`):
„Dziś, 18:00" / „Jutro, 10:00" / „niedz. 20 września, 10:00". Wcześniej ten sam dzień
pokazywał się w trzech wersjach naraz, a `godzina_startu` (kolumna `time`) szła na ekran
wprost, z sekundami: „10:00:00".

**Stan turnieju liczy się z TERMINARZA, nie z kolumny** (`stanTurnieju()`). `turnieje.status`
przestawia organizator ręcznie i nikt nie robi tego za niego, więc cztery turnieje na liście
miały identyczną plakietkę „Trwa" — w tym jeden sprzed tygodnia i jeden, w którym został sam
finał. Kolumna dalej rządzi tam, gdzie niesie DECYZJĘ (szkic, odwołany, zamknięte zapisy);
terminarz dokłada „Na żywo", „Ostatnie mecze", „Zakończony" i drugi wiersz „Finał dziś, 19:00".
Testy: `turniejTermin.test.ts`.

**Przebudowa zakładek (2026-09-16, bez migracji).** Cztery zakładki
(Info/Drużyny/Terminarz/Wyniki) odpowiadały na sześć różnych pytań. Dziś:

| Zakładka | Zawiera | Pokazuje się, gdy |
|---|---|---|
| Info | parametry, ogłoszenia, wpisowe | zawsze |
| Drużyny | drużyny **pogrupowane po grupach** + „Bez grupy" | zawsze |
| Terminarz | mecze NIEROZEGRANE, trwający na górze | jest co najmniej jeden |
| Wyniki | mecze rozegrane (od najnowszego) + klasyfikacje | jest co najmniej jeden |
| Tabela | tabele grup, pod każdą zwijane wyniki tej grupy | są grupy albo liga |
| Drabinka | faza pucharowa | są mecze poza grupą/ligą |

Zakładka bez treści **nie pokazuje się wcale**, a wejście z linku na nieistniejącą
(`?tab=drabinka` przed wygenerowaniem drabinki) ląduje na Info. Podpis „ile awansuje"
stoi RAZ pod kompletem tabel (`opisAwansu()` w `lib/turniejTabela.ts`), nie pod każdą
grupą — reguła jest wspólna dla turnieju, a powtórzona brzmiała jak informacja o tej
jednej grupie. `KartaDruzyny.tsx` i `SciankaLogowania.tsx` wyszły przy okazji
z `TurniejClient.tsx` do `components/turnieje/`: skład jest za ścianą logowania, więc
nie widzi go żaden zrzut i regułę „zawodnik z kontem prowadzi do `/gracz/[id]`,
dopisany z ręki nie prowadzi nigdzie" pilnuje dopiero `kartaDruzyny.test.tsx`.

**Lista `/turnieje` to karty, nie sekcje jedna pod drugą (2026-09-16).** Kolejność
kart jest kolejnością pytań, z którymi się tam wchodzi: **Biorę udział** (tylko
zalogowany) → **Zapisy** → **Trwają** → **Zakończone**. Domyślnie otwiera się pierwsza
NIEPUSTA — bez tego każdy, kto w niczym nie gra, dostawał pustą stronę na start.
„Zamknięte zapisy" liczą się do **Trwają**, nie do **Zapisów**: do takiego turnieju nie
da się już dopisać drużyny, a karta „Zapisy" ma zawierać wyłącznie to, co realnie
przyjmuje zgłoszenia. Wybór karty siedzi w stanie komponentu, NIE w adresie —
`useSearchParams()` na tej trasie wywróciłby build produkcyjny (patrz AGENTS.md).

**Miejsce turnieju: zawsze najpierw miasto, potem obiekt (2026-12-07, decyzja
właściciela).** „Tarnowo Podgórne, Hala sportowa ZST” na karcie listy, na stronie
turnieju (Info), w zaproszeniach, w widoku z linku `/t/[kod]`, na `/tv`, na plakacie,
w instrukcji i w tekście do udostępnienia. Liczy to jedna funkcja,
`miejsceTurnieju()` w `lib/turniejEtykiety.ts`; `miejsceNaPlakacie()` tylko ją woła.
Wcześniej plakat chował miasto, gdy nazwa obiektu już je zawierała („Hala sportowa
w Bezledach”), a reszta widoków pokazywała samą nazwę obiektu, bez miasta.

**Od 2026-12-07 „Zapisy” i „Trwające” są jedną kartą „Nadchodzące”** (decyzja
właściciela: dziś karty to **Moje** → **Nadchodzące** → **Zakończone**). Powód: turniej
z zamkniętymi zapisami, który zacznie się za tydzień, stał w „Trwających”, a dwie karty
rozdzielały to, co dla wchodzącego jest jednym pytaniem: „co przede mną”. Kolejność
liczy `turniejeNadchodzace()` (`lib/turnieje.ts`): **od 2026-12-18 trwający na górze,
potem ściśle od najbliższego terminu** (data i godzina startu). Do tej daty na górze
stały otwarte zapisy, przez co turniej ze styczniowymi zapisami wisiał nad jutrzejszym
(uwaga właściciela 2026-12-15, „kolejność wyświetlania turniejów”). „Zakończone”
sortuje `turniejeZakonczone()`: najnowszy na górze (wcześniej kolejność z bazy, rosnąco).
**Od 2026-12-20 zakończony turniej nie wisi w „Moje”, tylko w „Zakończonych”**
(`turniejeMojeIZakonczone()`, decyzja właściciela po Lipnicy). Moje zakończone
niepubliczne też tam trafiają (z plakietką roli), żeby po końcu nie znikały ze strony;
próby nie. Turniej kończy się sam z ostatnim meczem (migracja `220`).
**Od 2026-12-25 turnieje i ligi są znów na jednej liście** (właściciel: podział „był głupi”).
Przez dwa dni stały osobno, z przełącznikiem na telefonie, a do lig trafiały jednodniowe
turnieje „każdy z każdym”. Dziś rozróżnia je karta: `KartaTurnieju` dla ligi (`czyLiga()`)
pokazuje miesiące sezonu („sie - maj”, „2026/27”, `terminNaKafel()`), plakietkę „Liga”,
„Kolejka 12 z 22”, pasek rozegranych meczów i „Następny: pon. 28 grudnia”. Dane sezonu
dokłada `dolaczSezony()` (`lib/turnieje.ts`), jedno dodatkowe zapytanie tylko wtedy, gdy na
liście jest liga w toku. W „Nadchodzących” liga w toku stoi przy dniu najbliższego meczu, nie
na górze przez cały sezon; w „Zakończonych” liczy się dzień końca. Na komputerze najwyżej dwa
kafle w rzędzie. Strona ma do
1536 px szerokości, a organizator dostaje całą szerokość na listę (wiersz „Tak wygląda
turniej w Bojo” schodzi pod nią).

**Tabela i drabinka otwiera się także bez terminarza (2026-12-23).** Wcześniej strona po cichu
wracała na „Mecze”. Pusty stan (`PUSTA_TABELA`) mówi, co tu będzie, a organizator ma przycisk
„Dodaj drużyny” albo „Ułóż terminarz”. Przy ukrytych wynikach zakładki dalej nie ma.

**Od 2026-12-21 na komputerze (od 1024 px) `/turnieje` ma dwie kolumny** (wariant B,
decyzja właściciela): po lewej zakładki i karty turniejów (od 1280 px w dwóch
kolumnach), po prawej panel „Tak wygląda turniej w Bojo” albo wiersz dla organizatora.
Panel przykleja się przy przewijaniu tylko na ekranie wysokim na co najmniej 960 px,
bo z telefonem ma ~840 px i na niższym zasłaniałby własny dół. Wcześniej wszystko stało
w jednej kolumnie 672 px, a telefon na samym dole. Na telefonie układ bez zmian.
Niezalogowany i każdy, kto nie organizuje, ma w sekcji „Tak wygląda turniej w Bojo”
przycisk „Zorganizuj turniej” do `/organizuj-turniej` (2026-12-18). Opis „karta Zapisy zawiera wyłącznie to, co przyjmuje
zgłoszenia” wyżej jest historyczny: rozróżnienie niesie dziś kolejność i plakietka
„Zapisy otwarte / zamknięte” na karcie.

**Etap 4 (migracja `150`, kasowanie `151`) — zbudowane, moduł domknięty:** ogłoszenia
organizatora — publiczne (jak terminarz), widoczne na zakładce **Info**
(`components/turnieje/Ogloszenia.tsx`), z powiadomieniem do każdego zawodnika z kontem
w przyjętej drużynie (typ `turniej_ogloszenie`, jedyny różowy w tym module — patrz
[domena.md](./domena.md#turniej-ogłoszenia-blik-i-zamień-drużynę-w-ekipę-150)). Numer
BLIK do wpisowego — organizator ustawia go w panelu (zakładka Ustawienia), widzą go on
sam i kapitanowie zgłoszonych drużyn; przełącznik „opłacone" per drużyna (zakładka
Drużyny panelu) używa pola `wpisowe_oplacone_at` z Etapu 0, dotąd niepodpiętego do
żadnego przycisku. **„Zamień drużynę w ekipę"** — przycisk przy własnej drużynie
(zakładka Drużyny na `/turnieje/[id]`, wyłącznie dla kapitana): RPC
`zamien_druzyne_w_ekipe()` zakłada `groups` i przenosi cały zapisany skład z kontem.
Karta udostępnienia turnieju (`lib/turniejShare.ts`, `Web Share API` z fallbackiem do
schowka) i obraz OG per turniej (`/turnieje/[id]/opengraph-image.tsx`, wzorem
`/wydarzenia/[id]`). Stary moduł „BOJO Cup" (`tournaments` i sześć tabel
`tournament_*`) skasowany migracją `151` — front zniknął już w Etapie 0.

**Okładka turnieju (2026-09-22) — Etap 0 planu galerii i sponsorów.** Kolumna
`turnieje.okladka_url` i `setOkladkaTurnieju()` istniały od Etapu 0 modułu,
ale bez miejsca w interfejsie, żeby je ustawić. Dziś organizator wgrywa
zdjęcie w panelu (zakładka Ustawienia, `<CoverUpload>`, bucket `covers`,
wzorem okładki ekipy) — widoczne jako miniatura karty na `/turnieje`
(`KartaTurnieju`, zastępuje domyślne emoji sportu). Pełny plan galerii zdjęć
i sponsorów → [turniej-galeria-sponsorzy-plan.md](./turniej-galeria-sponsorzy-plan.md).

**Kadrowanie i powiększanie okładek (2026-12-25).** `<CoverUpload>` po wyborze pliku
otwiera okno `KadrowanieZdjecia` (przesuwanie, szczypanie, suwak). Turniej (`wariant="baner"`)
ma kształty „Całe zdjęcie” (domyślny), „Pasek”, „Poziome”, „Kwadrat”; ekipa (`kwadrat`) tylko
kwadrat, bo jej okładka jest wszędzie małym kafelkiem. „Popraw kadr” działa na dodanym już
zdjęciu, także sprzed tej zmiany. W buckecie `covers` leżą dwa pliki: kadr pod dotychczasową
ścieżką i całe zdjęcie z dopiskiem `-oryginal`; proporcja siedzi w parametrze `kadr` adresu
(`lib/kadr.ts`), więc bez migracji. `<Okladka>` (turniej Info, cykl, ekipa, zaproszenie do
ekipy) pokazuje kadr i po dotknięciu otwiera całe zdjęcie.

**Boisko na kaflu, plakat obok daty (2026-12-28, decyzja właściciela).** Kafle na listach
nie pokazują grafiki organizatora: termin stoi w lewej kolumnie na rysunku boiska swojego sportu
(`ui/KolumnaBoiska.tsx`, ta sama na karcie meczu; murawa dla piłki, pomarańczowe pole
z niebieskim wybiegiem dla siatkówki halowej, piasek z niebieskimi liniami i żółtą siatką dla
plażowej, ceglasta hala dla reszty,
„inne” bez linii), skrót daty liczy `terminNaKafel()`, a nazwa ma do pięciu linii.
Na plaży siatka rozdziela termin: godzina nad nią, data pod; przy zakresie początek nad, koniec pod
(`podzielTermin()`: „lis” / „gru 2026”). Inne sporty piszą zakres w jednym wierszu.
Plakat z boku kafla był na produkcji kilka godzin i został wycofany; nie przywracaj miniatur.
`components/turnieje/GrafikaTurnieju.tsx`: grafika turnieju, ligi i cyklu nigdy nie jest
przycinana, puste boki wypełnia jej rozmyta kopia (`GrafikaCala`). Na stronie turnieju i cyklu (`BiletZGrafika`) plakat stoi obok daty
(na stronie cyklu obok nazwy), więc termin jest na pierwszym ekranie; grafika o proporcji od
1,5 (logo, baner) idzie nad datę na całą szerokość karty, bo obok byłaby nieczytelnym paskiem.
Okładki sprzed kadrowania (bez `kadr`) mają ramkę 4:5.

**Galeria zdjęć i sponsorzy (2026-09-22, migracja `159`).** Zakładka **Info** na
`/turnieje/[id]` ma pod kartą szczegółów dwie sekcje: **Galeria** (`components/turnieje/Galeria.tsx`,
siatka 3 kolumn, dotknięcie otwiera pełnoekranowy podgląd `Lightbox.tsx` ze strzałkami,
Escape i dotknięciem tła) oraz **Sponsorzy** (`Sponsorzy.tsx`, logo 64×64 z nazwą pod spodem (od 2026-11-27,
wcześniej samo logo) albo plakietka z samą nazwą, link z `rel="sponsored"`). Obie znikają, gdy są puste — poza galerią dla
zarządzającego, który widzi „+ Ustaw wygląd strony" prowadzące do panelu (etykieta mówi
wprost, że otwiera się cała zakładka Ustawienia, nie tylko dodawanie zdjęć — zmiana
2026-09-24 po zgłoszeniu, że „+ Dodaj zdjęcia" mylnie zapowiadało węższy ekran). Zarządzanie mieszka
w panelu, zakładka **Wygląd strony** (od 2026-11-27; `PanelGaleria.tsx` — kolejność strzałkami, usuwanie;
`PanelSponsorzy.tsx` — nazwa i link zapisywane przy wyjściu z pola, logo opcjonalne
i od 2026-11-27 do wybrania już w formularzu nowego sponsora, z podglądem; wgrywa się zaraz po
dodaniu, a błąd wgrania nie cofa dodania),
**nie** jako szósta zakładka panelu. Widzi je także współorganizator z `moze_edytowac`
(reszty Ustawień nie), bo tyle wpuszcza RLS. Link sponsora przechodzi przez
`normalizujLinkSponsora()` przy zapisie i `bezpiecznyLinkSponsora()` przy wyświetlaniu —
tylko `http`/`https`, bo wpisuje go organizator, a widzi każdy odwiedzający. Klikalność
podglądu i odcięcie `javascript:` pilnuje `e2e/turniej-galeria.klikalnosc.spec.ts`.

**Magazyn plików: Cloudflare R2, nie Supabase Storage (2026-09-23, migracja `161`).**
Dwa dni po `159` właściciel zdecydował się na R2 zamiast bucketu Supabase Storage,
który i tak nigdy nie zdążył realnie powstać. `frontend/src/app/api/turniej-media/`
(`upload-url`, `delete`) to drugi w repo endpoint, który sam autoryzuje żądanie —
weryfikuje token Supabase i woła `czy_zarzadza_turniejem()`, zanim wyda podpisany URL
do zapisu. Odczyt jest publiczny wprost pod `NEXT_PUBLIC_R2_PUBLIC_URL`. Szczegóły
i uzasadnienie → [docs/domena.md](./domena.md#turniej-media-zdjęcia-logotypy-sponsorów-na-cloudflare-r2-161).

**Prośba o inny wygląd strony turnieju (2026-09-24, migracja `162`).** W zakładce
Ustawienia panelu, pod Galerią i Sponsorami, karta `PanelProsbaOWyglad.tsx` — organizator
opisuje, czego chce (kolory, układ, dodatkowy element), a zespół Bojo wprowadza zmianę
ręcznie. Świadomie nieautomatyczne: pole zbiera TREŚĆ prośby, nie wykonuje jej. Zapis
idzie przez `zglosZyczenieWygladu()` (`lib/bledy.ts`) do tej samej tabeli co zgłoszenia
błędów (`zgloszenia_bledow`, tabela z `099`, nowy rodzaj `turniej_wyglad` dokłada `162`)
— admin czyta ją
w `/admin/bledy` z linkiem prosto do panelu tego turnieju, bez zakładania osobnej tabeli
na kolejny rodzaj zgłoszenia od człowieka.

### Etap A przebudowy UX (migracja `154`) — kapitan i pierwsze wrażenie

Projekt → [turnieje-ux-ekrany.md](./turnieje-ux-ekrany.md), diagnoza →
[turnieje-scenariusze-ux.md](./turnieje-scenariusze-ux.md) (ustalenia `S-11`…`S-18`).

**Ekran drużyny — nowa trasa `/turnieje/[id]/druzyna/[druzynaId]`.** Do 2026-09-20 kapitan
widział link do swojej drużyny DOKŁADNIE RAZ, na ekranie potwierdzenia zgłoszenia; kto
zamknął kartę, nie odzyskiwał go nigdzie poza panelem organizatora, do którego nie ma
wstępu. A ten link jest w module turniejowym całą drogą powstawania kont: turniej na
12 drużyn to ~90 zawodników, z których każdy zakłada konto, bo kapitan wysłał mu
odnośnik. Ekran jest publiczny (skład za ścianą logowania), a kapitanowi daje stały link,
licznik składu „5 z 8" z paskiem, dopisywanie zawodników bez konta, usuwanie ze składu,
wpisowe z numerem BLIK, listę własnych meczów, zmianę nazwy, wycofanie drużyny oraz
„Zamień drużynę w ekipę" po zakończeniu turnieju. Wejścia: pasek „Twoja drużyna" na
`/turnieje/[id]` (był ślepy), karta drużyny na zakładce Drużyny, ekran po zgłoszeniu.

**Imienne zaproszenia (`turniej_zaproszenia`).** Druga droga obok linku, dla tych, którzy
konto już mają. Bliźniak `event_player_invites` (`060`) co do trzech zasad: zaproszenie
nie zajmuje miejsca w składzie, duplikaty pomija baza, odrzucone zostaje w tabeli.
Kandydaci pochodzą **wyłącznie z ekip kapitana** (`ZaprosZEkipyDialog.tsx`, wzorem
`InviteFromGroupDialog.tsx`) — wyszukiwarka po całym Bojo wymagałaby udostępnienia listy
wszystkich kont. Zaproszony widzi kartę „Dołączam / Nie mogę"
(`ZaproszeniaTurniejowe.tsx`) na `/moje-gry`, tam gdzie widzi zaproszenia na mecz;
świadomie POZA flagą `SHOW_TURNIEJE`, bo to nie jest wejście w nawigacji, tylko konkretna
osoba czekająca na odpowiedź. **Organizator turnieju ich nie widzi i nie wystawia** —
decyzja właściciela z 2026-09-20, pilnowana funkcją `czy_sam_kapitan_druzyny()` (węższą
niż `czy_kapitan_druzyny()` z `145`) i jawną asercją w `supabase/test/rls.sql`.

**Domyślna zakładka: zawsze Info (od 2026-12-04, decyzja właściciela).** Wejście na
turniej bez `?tab=` otwiera Info w każdym stanie turnieju. Wcześniej (od 2026-09) zakładkę
wybierała `domyslnaZakladka()` ze stanu: zapisy → Info, trakt → Mecze, zakończony →
Tabela. Funkcję usunięto razem z testami: kto wchodzi, najpierw widzi, co to za turniej,
a Mecze i Tabela są jedno dotknięcie dalej. Adres (`?tab=mecze` itd.) nadal bije
domyślną, więc „wstecz” z meczu turniejowego wraca na Mecze.

**Zakładka „Więcej” dla gościa i gracza (2026-12-03, decyzja właściciela; animacja
turnieju od 2026-12-05).** Ostatnia zakładka w `RamkaTurnieju` (`?tab=wiecej`), widoczna
tylko dla kogoś, kto NIE zarządza turniejem (zarządzający mają w tym miejscu
„Prowadź”/„Ustawienia”). Treść to `components/turnieje/TurniejWiecej.tsx`: karta
z nagłówkiem „Ten turniej działa na Bojo. Twój też może.” (do 2026-12-10 „organizuje Bojo”,
czytane tak, jakby organizatorem było Bojo; zakładka nazywa się od tego dnia „O Bojo”), zdaniem o zapisach,
terminarzu i wynikach, przyciskami „Zorganizuj turniej” (bursztynowy) i „Zorganizuj mecz”
oraz animacją turnieju (`TurniejTelefon`, niżej). Do 2026-12-05 stała tu animacja
tworzenia meczu ze strony głównej (`HeroTelefon jasny`). Tekst żyje
w `content/turniejWiecej.ts`. Telefon stoi poza `.ha-kolumna` strony głównej, więc
`--ha-h` ustawia komponent sam; bez tego `.ha-slot` od 768 px nie ma szerokości.
Pilnuje `e2e/turniej-wiecej.klikalnosc.spec.ts` (także przełącznik perspektywy).

**Animacja turnieju z trzech perspektyw (2026-12-05).** `components/turnieje/animacja/`:
ten sam telefon i te same style co animacja meczu (`hero.css`), plus
`turniej-animacja.css` (tabela grupy, terminarz, wynik na żywo). Przełącznik
„Organizator | Kapitan | Zawodnik” nad telefonem, pod nim nazwa rozdziału, podpis i trzy
paski rozdziałów bieżącej perspektywy. Pętla idzie przez wszystkie 9 rozdziałów po kolei
(organizator: zakładasz turniej, drużyny się zgłaszają, terminarz i wyniki; kapitan:
zgłaszasz drużynę, zbierasz skład, dzień turnieju; zawodnik: dołączasz z linku, twój
terminarz, wyniki na żywo); klik w perspektywę albo pasek przeskakuje na początek. Silnik
(`turniejSilnik.ts`) powtarza wzorzec `heroSilnik.ts` ze świadomie skopiowanymi
pomocnikami (animacji meczu nie ruszamy), startuje przy 50% widoczności i pauzuje na
ukrytej karcie; `prefers-reduced-motion` świadomie pomijane jak w animacji meczu. Napisy
poza telefonem w `content/turniejAnimacja.ts` (`turniejAnimacja.test.ts`: podpisy do 40
znaków, bez długiego myślnika i zakazanych fraz, każdy podpis użyty w silniku). Stoi
w zakładce „Więcej” i na dole listy `/turnieje` (sekcja „Tak wygląda turniej w Bojo”,
pod listą, żeby nie spychała turniejów, z odnośnikiem „Co Bojo robi za organizatora →”).
W rozdziale „Terminarz i wyniki” organizatora po każdym golu wysuwa się okno „Gol
zapisany. Kto strzelił?” ze składem drużyny w dwóch kolumnach i „Zapisz bez strzelca”,
czyli ten sam krok co `ArkuszSkladu` w konsoli meczu.

**Strona `/organizuj-turniej` (2026-12-05, prośba właściciela).** Adres do wysyłania
organizatorom turniejów (`app/organizuj-turniej/page.tsx`, treść
w `content/organizujTurniej.ts`). Nadtytuł „Dla organizatorów turniejów”, H1 „Turniej
w jednym linku.”, przyciski „Zorganizuj turniej” (do `/turnieje/nowe`, kreator sam odsyła
niezalogowanego do logowania) i „Zobacz turnieje”, animacja turnieju i cztery kafelki
„Co Bojo robi za organizatora”. Na telefonie kolejność: tekst z przyciskami, animacja,
kafelki; od 768 px animacja jest kolumną po prawej. W `sitemap.ts`, `llms.txt`
i w `TRASY` (`e2e/wspolne.ts`).

**Animacja tworzenia meczu ignoruje `prefers-reduced-motion` (2026-12-03, decyzja
właściciela).** Wcześniej przy tym ustawieniu silnik (`heroSilnik.ts`) pokazywał stałą
klatkę, a paski przełączały tylko stałe klatki. Telefony w trybie oszczędzania baterii
(Huawei i inne Androidy) zgłaszają je same, więc na telefonie właściciela animacja nigdy
nie ruszała. Tryb statyczny (`renderStatic`, klasa `.instant`) i stała plakietka
(`LANDING_HERO.badge`) zostały usunięte.

**Kod QR przy nazwie turnieju (2026-12-03, prośba właściciela).** `RamkaTurnieju` pokazuje
obok nazwy miniaturę kodu QR z linkiem do strony turnieju (`linkDoTurnieju(adres)`),
widoczną dla KAŻDEGO (gość, gracz, organizator) i na każdym ekranie z ramką (strona
turnieju, panel, mecz, drużyna). Dotknięcie otwiera `OknoKoduQr` z dużym kodem. Okno idzie
przez `createPortal` do `body`: `backdrop-blur` ramki tworzy blok zawierający dla `fixed`,
więc bez portalu okno przykleiłoby się do nagłówka. Miniatura powstaje po montażu
(`usePoMontazu`), bo link liczy origin przeglądarki.

**Kody QR w jednym oknie, zależnie od roli (2026-12-07, prośba właściciela).** Dotknięcie
miniatury otwiera dziś `OknoKodowTurnieju` (`components/turnieje/`) z kartami przesuwanymi
w bok (`scroll-snap`, przyciski u góry tylko przewijają). Karty liczy `kartyKodow()`:
„Turniej” każdy; „Kapitan” (link `/k/<kod>` po wybraniu drużyny, kody nadaje
`przygotujLinkiKapitanow()` przy pierwszym wejściu na kartę) i „Gracze” (link
`/t/<kodDolaczenia>` po wybraniu drużyny) dla `mozeZarzadzacDruzynami`; „Gracze” także dla
zawodnika drużyny, od razu z jego drużyną; „Zbiórka”, gdy turniej ma link na ekranie
(`zbiorkaTurnieju()`, 180). `OknoKoduQr` zostaje dla pojedynczych kodów w panelu.

**Logo Bojo w środku kodu QR, tylko przy linkach Bojo (2026-12-07).** `KodQr` rysuje
logo, gdy `czyLinkBojo(tekst)` (bojo.pl, podgląd Vercela, lokalny serwer); kod do zbiórki
czy fundacji zostaje bez logo (decyzja właściciela: „tylko nasze linki”). `kodQrZLogo()` w `lib/kodQr.ts` podnosi korekcję do H (30%)
i czyści środkowy kwadrat o boku ~22% kodu (~5% powierzchni), nieparzysty, żeby stał na
środku. Odczyt sprawdzony dekoderem jsQR przy rozmyciu i obrocie; jedyne porażki to adres
140+ znaków w kodzie 200 px, i te same bez logo (gęstość, nie logo).

**„Zorganizuj kolejny turniej” po ostatnim meczu (2026-12-07).** W „Prowadź” karta „Teraz
nic nie trwa” przy `liczbaDoRozegrania === 0 && liczbaRozegranych > 0` dokłada przycisk
do `/turnieje/nowe` (`CentrumTurnieju.tsx`).

**Termin graniczny zapisów.** Kolumna `turnieje.zapisy_do` istniała od `145` i była
ignorowana przez `przyjmujeZgloszenia()`, która patrzyła wyłącznie na status i limit
drużyn — organizator wypełniał pole, które nic nie robiło. Dziś pole jest w kreatorze
i w panelu (Ustawienia), a w zapisach nad zakładkami stoi plakat: pasek zapełnienia,
„Zostały 2 miejsca", „Zapisy do czwartku 16 października" i warunki wpisowego
(`stanZapisowTurnieju()` w `lib/turniejEtykiety.ts`).

**Termin minął (2026-12-05, przegląd właściciela).** Turniej z dniem startu w przeszłości,
którego status dalej brzmi `zapisy` (organizator go nie przesunął ani nie odwołał), wisiał
na liście jako „Trwają zapisy” i przyjmował zgłoszenia. Dziś `terminMinal()`
(`lib/turniejEtykiety.ts`, dzień liczony w Polsce) daje plakietkę „Termin minął” w szarym
kolorze zamkniętej drogi, `przyjmujeZgloszenia()` odmawia, lista `/turnieje` przenosi
taki turniej z filtra „Zapisy” do „Zakończone”, a strona turnieju zamiast plakatu zapisów
pokazuje „Termin turnieju minął”: organizatorowi z podpowiedzią i przyciskiem „Otwórz
ustawienia” (przesunięcie albo odwołanie), reszcie zdanie, że turniej nie przyjmuje już
drużyn. Wyjątek: gdy w terminarzu jest choć jeden mecz rozegrany albo w toku, turniej się
odbył i stan liczy się z terminarza.

**Gość z linku do turnieju (2026-12-06, ocena wariantów 1B, 2A, 3A, 4B, 5A).** Pięć
zmian z raportu „gość z linku do turnieju”, wybranych z makiet po ocenie:

- **Podpis przy logo (1B).** Niezalogowany gość ma w nagłówku (`Header.tsx`) znak „b”,
  nazwę „bojo” i podpis „turnieje i mecze ze znajomymi”, poza stroną główną
  (`transparentOverHero`), która mówi to w całości. Na telefonie poniżej `sm` znika
  wtedy ikona mapy, bo podpis zajmuje jej miejsce.
- **Organizator z twarzą (2A).** Wiersz „Organizuje …” z awatarem albo inicjałami
  prowadzi do `/gracz/[id]`. Od 2026-12-10 stoi MAŁY na samym dole zakładki „Info”
  (pod galerią i sponsorami), bez licznika „N turniejów w Bojo”: na górze zajmował
  pierwszy ekran, a licznik prawie każdemu pokazywałby 0 albo 1.
  Wiersza nie ma wcale, gdy turniej założył właściciel Bojo w imieniu organizatora,
  którego jeszcze nie ma w Bojo (`czyUkrycOrganizatora()` w `lib/organizatorTurnieju.ts`,
  po nazwisku): jego nazwisko jako organizatora byłoby nieprawdą.
- **Uczciwy ekran po zgłoszeniu (3A).** `zglos/page.tsx` po wysłaniu formularza
  pobiera drużyny jeszcze raz i czyta prawdziwy `status`: niebieska ikona zegara
  i „czeka na akceptację organizatora” (`zgloszona`), „jest na liście rezerwowej”
  (`rezerwa`) albo zielony ptaszek i „Jesteście w turnieju” (`przyjeta`). Główny
  przycisk to „Wyślij link drużynie” (systemowe udostępnianie, na komputerze schowek),
  „Uzupełnij skład ręcznie” i „Kopiuj link drużyny” są drugie. Wcześniej lista drużyn
  nie miała świeżo zgłoszonej, więc „Kopiuj link drużyny” po cichu nic nie robił.
  „Dodaj do kalendarza” (od 2026-12-07) pobiera plik `.ics` z `turniejDoKalendarza()`
  (`lib/turniejKalendarz.ts`): koniec wpisu to koniec ostatniego meczu (start + czas
  gry z `czasGryMeczu()`) albo ostatniej przerwy, w czasie polskim, także na drugi
  dzień turnieju. Bez terminarza albo bez godziny startu wpis jest CAŁODNIOWY: turniej
  nie ma własnej godziny końca, a wymyślona długość byłaby nieprawdą. UID
  `bojo-turniej-<id>` jest stały, więc pobranie po ogłoszeniu terminarza aktualizuje
  wpis zamiast go dublować. Mecze i przerwy ładują się razem z formularzem, bo
  pobranie pliku po `await` traci na iOS gest użytkownika.
- **Po turnieju (4B).** Pod podium i „Udostępnij wyniki” osoba, która turnieju nie
  prowadzi, widzi spokojną kartę „Podobało się? Zagraj znowu.” z dwoma równymi
  przyciskami „Zwykły mecz” (`/wydarzenia/nowe`) i „Własny turniej” (`/turnieje/nowe`).
  Zastąpiła link „Organizujesz podobny? Zrób go w Bojo”. Pływający pasek „Twój mecz
  też w Bojo?” (`PasekZorganizujMecz`) chowa się po zakończeniu turnieju (status
  `zakonczony` albo podium), decyzja właściciela z 2026-12-07: gość nie dostaje trzech
  zaproszeń naraz. Grafika z podium (4A) czeka.
- **Podgląd zaproszenia (5A).** Panel „Mecz gotowy” (`?utworzono=1`) pokazuje treść
  z `eventShareText()` w polu do poprawienia, kartę linku i przyciski „Wyślij na
  grupę” oraz „Kopiuj”. Poprawiony tekst idzie przez `shareEvent(…, tekstWlasny)`;
  pusty wraca do wygenerowanego.

**„Nasze mecze".** Na zakładce Mecze gracz z drużyny dostaje filtr Nasze/Wszystkie,
domyślnie „Nasze" — uczestnik szuka trzech swoich meczów, nie czterdziestu dwóch
turniejowych. Filtr jest prostopadły do przełącznika Najbliższe/Rozegrane.

**`/t/[kod]` sprzedaje, zanim poprosi o konto.** Dla większości zawodników to PIERWSZY
kontakt z Bojo — dotąd widzieli kłódkę, nazwę drużyny i prośbę o zalogowanie. Dziś
najpierw: nazwa turnieju, data, miejsce i kto już jest w składzie, potem „Dołącz do
drużyny". Ta sama zasada co brama logowania przed kreatorem
([przeplyw-organizatora.md](./przeplyw-organizatora.md)) — ekran-brama sprzedaje,
nie przekierowuje.

### Etap B przebudowy UX (migracja `155`) — dzień turnieju

**Konsola prowadzącego bez natywnych list rozwijanych.** Wybór strzelca i asysty był
dwoma `<select>`-ami pod rząd, a dopiero po nich szedł przycisk „Gol" — trzy interakcje
i dwa menu systemowe zasłaniające ekran, u człowieka stojącego w słońcu z jedną wolną
ręką. Dziś: dwa wielkie przyciski „GOL" obok siebie (po jednym na drużynę), a po
dotknięciu wjeżdża arkusz ze składem (`components/turnieje/ArkuszSkladu.tsx`, kafle
64 px z numerem i imieniem) i — przy piłce — drugi arkusz na asystę. Pominięcie jest
zawsze dostępne: w turnieju amatorskim połowa goli pada bez ustalenia strzelca.
Zamknięcie arkusza STRZELCA anuluje zdarzenie, zamknięcie arkusza ASYSTY zapisuje gol bez
niej — bo gol już padł.

**Poprawka: koszykarskie `+1/+2/+3` liczyły po jednym punkcie.** Wszystkie trzy przyciski
wołały `dodajZdarzenieAkcja()` bez wartości, a `dodajZdarzenie()` domyślała `wartosc: 1`.
Kolumna `turniej_zdarzenia.wartosc` i wyzwalacz `przelicz_wynik_meczu()` (`147`) liczyły
poprawnie — nikt im nie mówił ile. Turniej koszykarski prowadzony tą konsolą kończył się
fałszywym wynikiem.

**Zegar meczu.** `czasGry()`/`poCzasie()` w `lib/turniejWynik.ts`, liczone
z `turniej_mecze.rozpoczety_at`, żeby odświeżenie strony w 34. minucie nie zaczynało
odliczania od zera. **Bez pauzy** — świadomie: przerwa wymagałaby zapisania jej długości
w bazie, a zegar kłamiący po odświeżeniu byłby gorszy niż zegar bez pauzy. Po
regulaminowym czasie robi się bursztynowy, nie czerwony (czerwień w tej aplikacji znaczy
„coś poszło źle", a koniec czasu jest informacją).

**Walkower z konsoli** (`walkower_meczu()`, RPC): pod „⋯" w nagłówku meczu, bo to wyjście
awaryjne, nie codzienna akcja. Wynik 0:0 ze wskazanym zwycięzcą — tak samo, jak zapisuje
to generator przy wolnym losie, więc `obliczTabele()` czyta to bez zmian.

**„Następny na tej arenie".** Po ostatnim gwizdku prowadzący wracał na listę meczów
i szukał kolejnego wzrokiem. Dziś dostaje kartę z nazwami drużyn i godziną.

**Powiadomienie `turniej_nastepny_mecz`.** Plan modułu nazwał je najlepszym typem
w module i jako jedyne z dziewięciu nie powstało. Wyzwalacz przy zakończeniu meczu budzi
zawodników następnego meczu na tej samej arenie — zero crona, zero zegara. Trzy warunki,
bez których szkodzi: tylko gdy turniej ma status `trwa`, tylko gdy następny mecz jest
DZIŚ (turniej weekendowy nie budzi w sobotę drużyny grającej w niedzielę) i tylko przy
realnej zmianie statusu (poprawka MVP nie wysyła go drugi raz).

**Tablica na żywo i odświeżanie co 20 s.** Plan zakładał je od początku, świadomie zamiast
Supabase Realtime (wymaga ręcznego włączenia replikacji — klasa „działa u mnie, milczy na
produkcji"). W kodzie nie było ani jednego `setInterval`, więc wynik „na żywo" wymagał
pociągnięcia strony w dół. Odświeżają się WYŁĄCZNIE mecze i zdarzenia; drużyny, grupy
i areny stoją w miejscu. Nad zakładkami dochodzi blok „Na żywo" z wynikiem każdego
trwającego meczu i jego areną.

**Pulpit organizatora — nowa, domyślna zakładka panelu.** Panel wyglądał identycznie trzy
tygodnie przed turniejem i w sobotę o 11:40. Przed turniejem pulpit jest listą blokad
(drużyny, czekające zgłoszenia, terminarz, wpisowe, BLIK — `pulpitPrzedTurniejem()`),
w dniu turnieju wieżą kontrolną. Wszystko w
`lib/turniejPulpit.ts` jako czyste funkcje, bo dzień turnieju to
jedyny stan, którego nie da się obejrzeć bez czekania na sobotę.


**Dopisane 2026-11-08: sterowanie klikaniem, nie zegarem.** Decyzja właściciela.
(1) Panel nie miał przycisku startu turnieju: status `trwa` dało się ustawić wyłącznie
z bazy, więc warunek „turniej trwa" z migracji `155` (powiadomienie „Wasz mecz jest
następny") w praktyce nigdy nie był spełniony. Dziś pulpit ma „Rozpocznij turniej"
(`mozeRozpoczacTurniej()`: stan `zapisy`/`zamkniete_zapisy` i gotowy terminarz; data
i godzina startu NIE są sprawdzane) oraz „Zakończ turniej" w trakcie. (2) Wpisywanie
wyników (szybkie i na żywo) jest dostępne dopiero w turnieju o statusie `trwa`; wcześniej
strona meczu mówi, gdzie turniej rozpocząć. (3) Główna droga do wyniku to „Wpisz wynik
końcowy" na stronie meczu (`wpiszWynikMeczu()`: `wynik_a`/`wynik_b` z `wynik_recznie`,
potem `zakoncz_mecz()`); prowadzenie na żywo z golami i strzelcami zostało pod
przyciskiem „Prowadź mecz na żywo". (4) Pulpit w trakcie turnieju pokazuje postęp
(`postepTurnieju()`) i listę meczów do wpisania (`meczeDoWpisania()`, kolejność po numerze,
nie po godzinie). Wypadły `opoznienieWMinutach()`, `arenyTeraz()` i przycisk „Przesuń
resztę o N min": godziny terminarza na amatorskim turnieju rozjeżdżają się od pierwszego
meczu, więc komunikat o spóźnieniu był szumem. Ręczne „Przesuń od meczu" zostaje
w zakładce Terminarz. Do testów ręcznych: `supabase/zadania/kopia-turnieju-do-testow.sql`
(kopia istniejącego turnieju z kompletem drużyn, terminarzem i statusem `trwa`).

### Etap C przebudowy UX (migracja `156`) — początek i koniec łuku

**Wyliczenie czasu trwania turnieju w kreatorze** (`lib/turniejKreator.ts`,
`szacunekZParametrow()` + `zdanieOCzasie()`). Jedyna rzecz, której organizator nie policzy
w głowie, a od której zależy, czy o 17:00 nie będzie grał finału po ciemku. **Nie liczy
tego własnym wzorem** — odpala PRAWDZIWE generatory (`rozlosujGrupy` →
`meczeKazdyZKazdym` → `zbudujDrabinke`) na atrapach drużyn i podaje wynik do
`szacunekCzasu()`, więc kreator nie może rozjechać się z tym, co pokaże panel przed
wygenerowaniem terminarza.

**Kreator kończy się plakatem, nie panelem.** Po utworzeniu turnieju organizator lądował
w panelu — ekranie zarządzania — czyli wychodził z narzędzia bez rzeczy, po którą
przyszedł. Dziś dostaje ekran „Turniej jest ogłoszony": przycisk „Wyślij kapitanom" (Web
Share z fallbackiem do schowka), link do skopiowania i GOTOWY TEKST na grupę widoczny
wprost, nie tylko w arkuszu systemowym.

**Podium na zakończonym turnieju** (`lib/turniejPodium.ts`). Turniej nie miał końca, tylko
wygasanie: status zmieniał się na `zakonczony` i strona pokazywała tabelę. A to jest moment
o największym zasięgu w module — wszyscy uczestnicy patrzą w telefon w tej samej minucie.
Nad zakładkami stoi podium, król strzelców, MVP i „Udostępnij wyniki". **Miejsce jest
liczone, nie zapisywane**: kolumna `turniej_druzyny.miejsce` byłaby drugą prawdą o tym, kto
wygrał, i rozjechałaby się z tabelą przy pierwszej korekcie wyniku. Drabinka bije tabelę
(mistrz bywa drugi w swojej grupie), a gdy meczu o 3. miejsce nie było, **trzeciego miejsca
nie wymyślamy** — dwaj przegrani półfinaliści są formalnie równi.

**Dwa wyjścia z podium.** „Zamień drużynę w ekipę" wychodzi tu na wierzch dla kapitana
(dotąd siedziało trzy kliknięcia głębiej, w rozwiniętej karcie drużyny na zakładce
Drużyny) i „Organizujesz podobny? Zrób go w Bojo" — zaczepka dla obcego organizatora,
który właśnie obejrzał cudzy turniej. To najtańszy kanał pozyskania organizatora, jaki ten
moduł produkuje, i nie miał dotąd żadnego przycisku.

**Sekcja „Turnieje" na profilu gracza** (`components/turnieje/SekcjaTurniejeProfilu.tsx`,
funkcje `get_player_turniej_stats()`/`get_player_turnieje()`). Jedyny powód, dla którego
zawodnik wraca do Bojo w tygodniu po turnieju — bez niej konto założone pod jeden turniej
jest kontem założonym na jeden dzień. Cztery liczby (turnieje, mecze, gole, MVP) i trzy
ostatnie turnieje z nazwą drużyny, ze złotym medalem przy tych, w których drużyna wygrała
finał. Sekcja **znika przy zerze turniejów** — pusty kafelek na profilu 90% graczy to szum.
Ścieżka zamyka się w obie strony: skład drużyny prowadził do profilu już wcześniej
(`KartaDruzyny.tsx`), teraz profil prowadzi z powrotem do turnieju.

### Naprawy po teście na żywo (2026-09-20)

Dwa przejścia testowe na telefonie (bez konta i na kontach `test1`–`test4`) znalazły
awarię przewracającą całą sekcję oraz kilka rzeczy, które psuły wrażenie.

**AWARIA: strona turnieju nie otwierała się NIKOMU.** `TurniejClient` ładował osiem
zapytań przez `Promise.all`, a jego `.catch()` ustawiał „Nie znaleziono turnieju".
`Promise.all` odrzuca się w całości, gdy padnie JEDNO z nich — więc baza bez migracji
`150` (brak `turniej_ogloszenia`, PostgREST oddaje 404) wywracała stronę dla kapitanów
z rozesłanego linku i dla samego organizatora. Dziś `Promise.allSettled`: każda sekcja
ma własny wynik i własny stan pusty, a „nie znaleziono" znaczy wyłącznie brak samego
turnieju. Doszło też rozróżnienie „nie ma turnieju" od „nie udało się wczytać"
(to drugie z przyciskiem „Spróbuj ponownie"), a ogłoszenia, których nie dało się
pobrać, mówią to wprost zamiast udawać, że ich nie ma.

**Jedna definicja liczby drużyn** (`liczDruzynyWTurnieju()` w `lib/turniejEtykiety.ts`).
Trzy miejsca liczyły to na trzy sposoby: kafelek listy brał wszystkie wiersze (drużyna
odrzucona blokowała slot), pulpit organizatora wyłącznie `przyjeta` (pokazywał „0 z 8"
przy jednej czekającej), a `przyjmujeZgloszenia()` znów wszystkie. Miejsce zajmuje
drużyna przyjęta ORAZ czekająca na decyzję; odrzucona i wycofana nie zajmują nic.

**Duplikat nazwy drużyny** pokazywał kapitanowi treść z Postgresa (`duplicate key value
violates unique constraint "idx_druzyna_nazwa_w_turnieju"`). `czytelnyBladDruzyny()`
zamienia to na „Taka nazwa jest już zajęta w tym turnieju. Wybierz inną." (i analogicznie
dla `idx_zawodnik_raz_w_turnieju`).

**`/turnieje/[id]/zglos` pokazuje istniejące zgłoszenie.** Powrót na ten adres dawał
czysty formularz, więc ta sama osoba zakładała drugą drużynę. Dziś widzi nazwę, status
i przycisk „Uzupełnij skład".

**Organizator DODAJE drużynę, nie zgłasza jej (2026-12-13).** „Zgłoś drużynę” robi
z wypełniającego kapitana, więc organizator wpisujący drużyny, które zgłosiły się
telefonicznie, zostawał kapitanem pierwszej i dostawał „Masz już drużynę” przy drugiej.
Formularz `dodajDruzyneRecznie()` (bez kapitana, `status = 'przyjeta'`, bez limitu
drużyn) stał na dole zakładki panelu, pod listami. Dziś stoi na jej górze
(`#dodaj-druzyne`, kursor w polu nazwy po wejściu z tą kotwicą), zakładka „Drużyny”
na stronie turnieju daje zarządzającemu drużynami „+ Dodaj drużynę” zamiast „+ Zgłoś
drużynę”, a `/turnieje/[id]/zglos` pokazuje mu odnośnik „Dodaj drużynę jako
organizator” (formularz, ekran „Masz już drużynę”, zapisy zamknięte). Uprawnienie liczy
`uprawnieniaTurnieju()`, czyli współorganizator z `mozeZarzadzacDruzynami` też go widzi.
Link do składu nowej drużyny NIE kopiuje się sam po dodaniu (do 2026-12-13 tak było):
schowek wołany po kilku zapytaniach traci gest użytkownika i iOS Safari go odrzuca, więc
organizator dostawał czerwone „Nie udało się skopiować” przy każdej drużynie. Dziś pod
polem pojawia się „Dodano X” z przyciskiem „Wyślij link drużynie” (`navigator.share`,
a bez niego schowek).

**`/cykl/[slug]`: wspólna strona kategorii jednej imprezy (2026-12-23, migracja `223`).**
Jeden link na plakat: kategorie po dniach, stan zapisów i „Zgłoś drużynę” przy każdej,
kod QR, udostępnianie, telefon do zgłoszeń. Na `/turnieje` (każda karta listy, także „Moje” i admina
„Wszystkie”) i na stronie głównej kategorie jednego cyklu to jeden kafel (`KartaCyklu`); kto ma
na liście jedną kategorię, widzi jej zwykły kafel.
„Udostępnij”, kody QR i plakat kategorii prowadzą na stronę cyklu (`useLinkPubliczny()`,
2026-12-24); link do jednej kategorii to osobna pozycja menu. Przy kategorii zostają: tablica
na telewizor, instrukcja „znajdź swoją drużynę”, wyniki i linki kapitanów oraz drużyn. Na stronie turnieju i po zgłoszeniu
drużyny stoi przejście do pozostałych (`LinkDoCyklu`). Cykl zakłada skrypt SQL.
Gdy wszystkie kategorie są „tylko z linku”, strona cyklu ma `noindex`.
**Dwie karty dla organizatora (2026-12-28).** Organizator cyklu i admin widzą na górze „Info i kategorie”
(domyślna, to samo co goście) oraz „Ustawienia” (`?tab=ustawienia`): ustawienia strony, a u admina
także karta admina. Gość nie widzi kart.
**Ustawienia strony (2026-12-28).** Organizator cyklu i admin zmieniają w „Ustawieniach” nazwę, miasto,
miejsce, adres, telefon do zgłoszeń i opis (`EdycjaCyklu.tsx`, `zapiszDaneCyklu()`); slug, czyli
link z plakatu, zostaje, a dane kategorii się nie zmieniają. W tej samej karcie jest zdjęcie:
dodanie z wyborem kształtu i kadru, „Popraw kadr”, zmiana i usunięcie (`<CoverUpload>`, bucket
`covers`, `cykle/<id>/cover`, `setOkladkaCyklu()`). Zdjęcie stoi na górze strony;
kategorie mają własne okładki w swoich panelach.
**Karta admina** (`PanelCyklu.tsx`, 2026-12-23, migracja `231`): „Skopiuj link dla organizatora”
(`/o/<kod>`, rejestracja i „Przejmij turniej” w jednym przejściu), organizator po e-mailu dla
wszystkich kategorii naraz (dotychczasowy zostaje współorganizatorem), „Pokaż organizatora na
stronie” i „Pokaż na liście turniejów”. Podpis rysuje `WierszOrganizatora`. Organizator
kategorii ma na jej karcie „Panel” zamiast „Szczegóły”.
 Ustawienie „Ukryj składy drużyn” (Zasady gry) chowa imiona zawodników przed kibicami;
po zgłoszeniu do takiego turnieju nie ma zachęty do wysyłania linku zawodnikom.

**Które miejsca i niestandardowe zasady (2026-12-23, migracja `230`).** Pod włączonym
„Mecze o dalsze miejsca” zaznacza się stawki („o 5.”, „o 7.”, „o 9.”), liczone przez
`mozliweMiejsca()` z liczby drużyn i awansu; odznaczenie ostatniej wyłącza całe ustawienie.
Niżej pole „Gracie według innych zasad?” (`NiestandardoweZasady.tsx`, także w kreatorze
i zamiast dawnej drogi opisu formuły „Inna”). Prośba trafia do `/admin/bledy`,
a administratorzy dostają powiadomienie i mail. Odpowiedź wysłana stamtąd zamyka prośbę
i wraca do organizatora powiadomieniem, mailem i pod polem.

**„Mecze o dalsze miejsca” (2026-12-23, migracja `227`).** Pole w Zasadach gry przy
„grupy + puchar”: po dwóch grupach 5-5, 4-4 i 3-3 grają o 9., 7. i 5. miejsce, potem
półfinały. Na stronie turnieju stoją pod drabinką jako „Mecze o miejsca”.

**Zakładki panelu mają etykiety, nie surowe klucze.** Renderowały `{z}` z CSS-owym
`capitalize`, przez co wychodziło „Druzyny" bez ogonka: klucz jest bez polskich znaków,
bo idzie do adresu jako `?tab=`.

**`/turnieje/nowy` przekierowuje na `/turnieje/nowe`.** Literówka wpadała w trasę
dynamiczną jako identyfikator i kończyła się „Nie znaleziono turnieju", czyli zdaniem
sugerującym, że turniej istniał i przepadł.

**Zakładka „Trwają" to dziś „Trwające"** — obok stoi plakietka o trwających zapisach
i dwa czasowniki czytały się jak jedno zdanie. **Plakietka zapisów z terminem
granicznym mówi datę** („Zapisy do czwartku") zamiast samego czasownika.

**Ekran po utworzeniu turnieju nie pokazuje już surowego tekstu zaproszenia** z gołym
adresem w środku. Arkusz systemowy pod „Wyślij kapitanom" niesie tę samą treść,
sformatowaną przez system; zostaje wysyłka i link do skopiowania.

---

### Turniej bez wyników i mecze według godzin (2026-12-02, migracja `201`)

Powód: turniej dzieci „Dzieci grają dla dzieci – Gramy dla Amelii” (Luboń, 5.12.2026,
22 drużyny, trzy tury po 7–8 drużyn, trzy boiska, każdy z każdym, bez wyników). Gotowy
terminarz od organizatora wgrywa skrypt `supabase/turniej_lubon_2026_12_05.sql` (stały
identyfikator turnieju, odmawia ponownego uruchomienia, gdy są już zawodnicy albo rozegrany
mecz; na końcu sprawdza 70 meczów, każdy z każdym w turze, brak kolizji o tej samej godzinie).

**Dwie niezależne opcje w „Zasadach gry”** (`ZasadyGry.tsx`, kreator i panel → Edytuj):

| Opcja | Kolumna | Co robi |
|---|---|---|
| „Ukryj wyniki przed kibicami” (do 2026-12-03 „Turniej bez wyników”) | `turnieje.bez_wynikow` | **Organizator wpisuje wynik i strzelców normalnie** (decyzja właściciela 2026-12-03): konsola meczu dla prowadzącego (`MeczClient` z `prowadzi`), `CentrumTurnieju` i listy w panelu pokazują wynik jak zawsze, a tabela liczy się w tle. Flaga chowa wynik wyłącznie w widokach publicznych: `WierszMeczu`/`KartaMeczu` z `bezWyniku` → „vs”, zakładka „Tabele” (`RamkaTurnieju`), podium, statystyki graczy, sekcja „Wyniki” w `KartaDruzyny`, strona meczu dla kibica, tablica (`EkranClient`: bez widoków „Tabele”, „Wyniki”, „Strzelcy”, „Faza końcowa”, w miejscu wyniku „–”/„vs”) i plakat. Wyłączenie flagi od razu pokazuje wszystko, co wpisano. |
| „Kapitanowie zgłaszają wyniki” (od 2026-12-18) | `turnieje.wyniki_od_kapitanow`, migracja `219` | Domyślnie wyłączone. Kapitan jednej z drużyn meczu (`turniej_druzyny.kapitan_id`) widzi na stronie meczu (`MeczClient`) ten sam formularz szybkiego wyniku co prowadzący, z nagłówkiem „Zgłoś wynik meczu”: wynik, sety (siatkówka), karne, strzelcy obu drużyn. Wysłanie woła `zglos_wynik_meczu()` i zapisuje wiersz w `turniej_wyniki_zgloszone`, nie w meczu. Nowe zgłoszenie zastępuje czekające (jedno na mecz). Organizator i współorganizatorzy dostają powiadomienie `turniej_wynik_zgloszony`; na górze strony turnieju (`WynikiDoZatwierdzenia`) i na stronie meczu (niebieska karta) widzą zgłoszenie z „Zatwierdź”/„Odrzuć”. Zatwierdzenie (`przyjmijZgloszonyWynik()` w `lib/turniejWynikiZgloszone.ts`) wpisuje wynik zwykłą drogą (`wpiszWynikMeczu()`/`wpiszWynikZeStrzelcami()`), potem `rozpatrz_wynik_zgloszony()` zamyka zgłoszenie; kapitan dostaje `turniej_wynik_rozpatrzony`. Meczu z wynikiem kapitan nie zgłasza: poprawki tylko przez organizatora. |
| „Start i koniec meczów” | `turnieje.tryb_meczow` | `reczny` (domyślnie): jak dotąd. `automatyczny`: `przestaw_mecze_automatyczne()` co minutę (`pg_cron`, `bojo-turniej-automat`) startuje mecz o `zaplanowany_at` i kończy po czasie gry. Przyciski zegara zostają jako awaryjne; mecz wystartowany ręcznie później dostaje pełny czas od faktycznego startu. Ekran meczu mówi prowadzącemu, o której mecz zacznie się i skończy sam. |

**Czas gry na meczu:** `turniej_mecze.czas_gry_min` (NULL = czas turnieju). Każde miejsce,
które ma w ręku mecz (zegar, „minęło N min”, „trwa za długo” w `centrumTurnieju()`, minuta
zdarzenia, kalendarz, wyliczone przerwy, kolizja z przerwą), czyta go przez `czasGryMeczu()`
z `lib/zegarMeczu.ts`, nie z turnieju wprost. Interfejs nie ma pola do ustawienia go na
pojedynczym meczu: ustawia go skrypt.

**Czas meczu w fazie pucharowej (od 2026-12-20, migracja `221`):** turniej „grupy +
puchar” ma w „Zasadach gry” dwa pola: „Czas meczu w grupach” (`czas_meczu_min`) i „Czas
meczu w pucharze” (`turnieje.czas_meczu_puchar_min`, NULL = jak grupy; pole pokazuje wtedy
czas grup). Puchar to każdy mecz o fazie innej niż `grupa`/`liga`; grupa finałowa gra czasem
grup. Pozostałe formaty mają jedno pole „Czas meczu”, a panel zdejmuje czas pucharu przy
zmianie formatu na inny niż „grupy + puchar”. Kolejność w `czasGryMeczu()` (i w SQL
`czas_gry_meczu_min()`, której używa automat): własny czas meczu → czas pucharu dla meczu
drabinki → czas turnieju. Generator (`ulozHarmonogram()`) i szacunek (`szacunekCzasu()`,
także w kreatorze) dają kolejce drabinki slot „czas pucharu + przerwa”. Zmiana w ustawieniach
nie przesuwa godzin w gotowym terminarzu; zegar i automat liczą nowy czas od razu. Strona
turnieju i opis generowania mówią „mecz w grupach 11 min, w pucharze 12 min”
(`opisCzasuMeczu()`).

**Tury:** grupa nazwana `T1`, `T2`… ma krótki znacznik w wierszu meczu („T1”) i pełną
etykietę „Tura 1” (`nazwaGrupyPelna()` w `lib/turniejEtykiety.ts`, używana na stronie
meczu, w zakładce Drużyny i w panelu).

**Mecze o tej samej godzinie są na tablicy równorzędne (2026-12-03).** Przy kilku boiskach
`EkranClient` pokazuje wszystkie mecze w toku w równych kolumnach (do trzech, w kolejności
boisk), a gdy nic nie trwa, całą następną „rundę” (`meczeTejSamejGodziny()`
w `lib/turniejPulpit.ts`) jako karty „Następne mecze · 09:15” zamiast jednego „Następnego
meczu” i reszty na liście, jakby grała później. W wąskiej karcie drużyny stoją jedna pod
drugą (długie nazwy łamały się w środku słowa), a nagłówek to sama nazwa boiska. Lista
„Kolejne mecze” zaczyna się od następnej godziny, a przerwa sprzed pokazanej rundy
(„Przyjazd tury 1”) nie trafia pod nią.

**Plakat turnieju bez wyników** (`PLAKAT_BEZ_WYNIKOW`, `trescPlakatu()` w
`lib/plakatTurnieju.ts`) mówi o terminarzu („Terminarz na żywo”, „Kto, kiedy i na którym
boisku”), nie o wynikach, golach i tabelach, których strona turnieju nie pokaże.

Testy: `turniejBezWynikow.test.tsx` (Vitest), `supabase/test/turniej-automat.sql`
(start, koniec, czas z meczu, przegapiony mecz, ręczny start później, brak uprawnień
dla `anon`/`authenticated`).

### Drabinka jako drzewko i opis obok szczegółów (2026-12-23)

Uwagi właściciela po obejrzeniu turnieju na komputerze.

- **Drabinka.** `ulozDrabinke()` (`lib/ukladDrabinki.ts`) bierze kolumnę z FAZY meczu, nie
  z `kolejka` (terminarz wpisany ręcznie miał ten sam numer dla półfinałów, meczu
  o 3. miejsce i finału, więc wszystko stało w jednej kolumnie), a wiersz z powiązań
  „zwycięzca meczu X”. Mecz bez powiązań dostaje miejsce, ale **bez linii**: rysunek nie
  zgaduje, kto z kim zagra. Mecze przegranych stoją pod finałem. Na telefonie kolumny mają
  min. 152 px: półfinały z finałem mieszczą się na ekranie, dłuższa drabinka przewija się w bok.
- **Info od `lg`.** Dwie równe kolumny: bilet, „Jak gramy”, galeria po lewej; zapisy i opis
  z regulaminem po prawej. Bez opisu „Jak gramy” przechodzi na prawo. Kolejność na telefonie
  ustawia `order` (bilet, zapisy, „Jak gramy”, opis, galeria).

### Bojo prowadzi organizatora turnieju (2026-12-23, migracja `225`)

Powód: przejście organizatora od pustego turnieju do pierwszego gwizdka
(prośba właściciela). Ustawienia były kompletne, ale nic nie mówiło, co jest następne.

- **Kroki rozwijają się w opis** (2026-12-23): dotknięcie kroku na liście „Wszystkie kroki”
  tłumaczy, o co chodzi, a na ekrany prowadzą dopiero odnośniki w środku (`OPISY_KROKOW`).
- **Karta „Następny krok”** (`AsystentOrganizatora.tsx`) na górze Info i w „Prowadź”, tylko
  dla `mozeEdytowac` i tylko przed startem. Sześć kroków liczy `krokiOrganizatora()`
  (`lib/nastepnyKrok.ts`): drużyny, kapitanowie, terminarz, składy, dzień turnieju, start.
  Organizator nie ma już bursztynowego „Zgłoś drużynę” (zostałby kapitanem), tylko mały
  odnośnik „Też gram, zgłaszam swoją drużynę”.
- **Zgłoszenia do decyzji** (2027-01-01): gdy drużyna czeka na akceptację, karta ma liczbę
  w tytule i na przycisku („Zobacz zgłoszenia (1)”), a przycisk jest niebieski (`Krok.decyzja`).
  Prowadzi do `#zgloszenia` na górze „Drużyn” (`ZgloszeniaDruzyn.tsx`): pełna nazwa, czas
  zgłoszenia, kapitan, telefon z `turniej_kontakty()`, skład, a pod spodem „Przyjmij”,
  „Na rezerwę” i „Odrzuć”. Wcześniej przyciski obcinały nazwę do trzech liter.
- **Okno „Wyślij linki kapitanom”** (`WyslijLinkiKapitanom.tsx`): „Wyślij” przy każdej
  drużynie, komplet niżej, bo na wspólnej grupie link przejmuje pierwszy lepszy. Samo
  otwiera się przy 2. i 3. wejściu (`czySamoOtworzycLinki()`; wejście to przerwa dłuższa niż
  30 minut, liczy ją `wejscie_organizatora()`), gdy jest drużyna bez wysłanego linku.
- **„Co chcesz zrobić?”** (`CoChceszZrobic.tsx`): dopasowanie po słowach, bez modelu
  językowego. Nowa funkcja w panelu = nowy wpis w `content/akcjeTurnieju.ts`; test
  `akcjeTurnieju.test.ts` pilnuje, że każda kotwica istnieje.
- **Ustawienia → Ogólne** to zwinięte wiersze z bieżącą wartością (`WierszUstawien.tsx`),
  adres `?tab=ustawienia&sekcja=<klucz>` (`lib/sekcjeUstawien.ts`) otwiera konkretny.
  Od 2026-12-28 w trzech grupach (Rozgrywki, Drużyny, Dostęp), pod nazwą **jedna linia**:
  co jest ustawione, bez wyjaśnień. „Odwołaj / usuń” to ciche linki na dole, nie wiersz.
  Osoby: „Współorganizatorzy” z liczbą (`podpisWspolorganizatorow()`), po rozwinięciu
  listy „Współorganizatorzy” i „Tylko wyniki” (w bazie dalej rola `prowadzacy`).
- **Ustawienia → Ekran i plakat** (`?tab=ekran`, dawny wiersz „Dzień turnieju”): układ na
  telewizor, ogłoszenie i kod QR zbiórki, plakat, instrukcja. Z telefonu także link
  „Telewizor i plakat” na górze „Prowadź”. Stary adres `sekcja=dzien` otwiera tę zakładkę.
- **Wklejanie list** drużyn i zawodników (`WklejListe.tsx`, `rozbijListe()`): numery z przodu
  znikają, powtórki i nadmiar są wypisane przed zapisem.
- **Jedna zakładka „Drużyny”**: kto zarządza, dostaje narzędzia z panelu; stary adres
  `?tab=druzyny` przekierowuje, a widok gości to `?tab=druzyny&widok=gosc`.
- **Start**: wcześniejszy niż termin pyta „Turniej jest za N dni. Zacząć dziś?”; „Cofnij
  start” działa, dopóki żaden mecz nie ruszył. Zajęte boisko: `pytanieOZajeteBoisko()`
  w `lib/turniejPulpit.ts`, wspólne dla „Prowadź” i strony meczu. Koniec meczu ma jeden
  przycisk naraz.
- **Dolne menu nie wraca pod palec** (`useZnacznikKlawiatury()` w `lib/oknoCzatu.ts`):
  dotknięcie przycisku zabierało fokus z pola, menu wracało między wciśnięciem
  a puszczeniem i łapało kliknięcie. Dotyczyło każdego formularza na telefonie.

### Turniej na kilka dni i liga co tydzień (2026-12-10)

Moduł turniejowy zakładał jeden dzień gry. Liga (format `liga`, `turnieje.data_konca`
po `data_startu`, mecze co tydzień) wyglądała przez to jak zepsuta.

- **Nagłówki dni w terminarzu.** `terminarzZPrzerwami()` (`lib/turniejEtykiety.ts`),
  gdy mecze na liście są z więcej niż jednego dnia (w Polsce), wstawia wiersz
  `{ typ: 'dzien', data }` przed pierwszym meczem każdego dnia, a odstępu między dniami
  NIE liczy jako przerwy (dawniej „Przerwa 21:55–19:00” przez cały tydzień). Lista
  jednodniowa wygląda jak dotąd. Działa w obie strony, więc „Rozegrane” (od najnowszych)
  też są podzielone na dni. `zawezDoMeczow()` zostawia tylko dni z naszym meczem.
- **Kolejka w nagłówku.** `kolejkaDnia()`: dzień, w którym wszystkie mecze ligi są
  z jednej kolejki, dostaje „Kolejka N · ”; dzień z zaległym meczem innej kolejki
  zostaje z samą datą. Komponent `components/turnieje/WierszDnia.tsx` (strona turnieju
  i terminarz w panelu).
- **Ekran w hali i „Centrum”** odcinają nagłówki (`bezNaglowkowDni()`): pokazują jeden
  dzień gry, nagłówek zabierałby wiersz.
- **Zakres dat** w nagłówku strony (`etykietaTerminuTurnieju()`), na obrazku OG
  i w opisie linku (`opisTurnieju()`), bez godziny startu.
- **Liga: zakładka „Tabela”** (jedna tabela), mecz ligi bez plakietki fazy
  (`znacznikFazy()` zwraca pusty napis, `WierszMeczu` chowa plakietkę).

Przykładowa liga do pokazania zainteresowanym: `supabase/przyklad_liga.sql`
(„Tylko z linku”, stały adres, daty liczone od dnia uruchomienia).

### Liga to nie turniej: słowa, adres `/ligi`, status sezonu, kolejki, przełożenia (2026-12-11)

Bez migracji: liga dalej jest wierszem `turnieje`.

**Co jest ligą, decyduje czas trwania (od 2026-12-25)**: `czyLiga({ dataStartu, dataKonca })`
w `lib/rodzajTurnieju.ts`, dłużej niż tydzień (`LIGA_POWYZEJ_DNI`). Wcześniej było to
`format = 'liga'`, czyli system „każdy z każdym”, więc jednodniowa Lipnica i Luboń nazywały się
ligami. `format` mówi dziś wyłącznie o systemie gry i na ekranie nazywa się „Każdy z każdym”.
Datę końca organizator ustawia w panelu: Ustawienia → Termin i miejsce → „Ostatni dzień”.
Kreator o nią nie pyta (decyzja z 2026-11-08), więc nowa liga jest turniejem do czasu jej wpisania.

- **Słowa.** `lib/rodzajTurnieju.ts`: `slowoTurnieju(turniej)` daje formy rzeczownika
  (liga/ligi/ligę/lidze, „Ta liga”), `sekcjaTurnieju()` i `sciezkaTurnieju()` dają
  `/ligi/<adres>` albo `/turnieje/<adres>`. Używają tego: tytuł i canonical strony
  (`turniejMeta.ts`), tekst i link udostępnienia (`lib/turniejShare.ts`, QR, plakat,
  ekran w hali), karta na liście, okna w panelu (odwołaj, usuń, zakończ), strona meczu
  i drużyny, zakładka „O Bojo” (`naglowekTurniejWiecej()`).
- **Adres `/ligi/...`** nie jest osobną trasą: `middleware.ts` przepisuje `/ligi/...`
  na `/turnieje/...`, a `useAdresTurniejuWPasku()` (`lib/useAdres.ts`) po poznaniu
  dat podmienia sekcję w pasku adresu (`/turnieje` → `/ligi` w lidze i odwrotnie).
  Linki wewnętrzne budowane z `/turnieje/<uuid>` działają dalej. Daty zna
  `pobierzOkresTurnieju()` (`lib/adresy.ts`, z pamięcią podręczną).
- **Status sezonu.** `stanTurnieju()` dla ligi w trakcie zwraca „Sezon trwa”
  ze szczegółem „Kolejka N <najbliższy dzień>”, liczonym tylko z meczów od dziś.
  Wcześniej „Trwa” wskazywało datę najstarszego niezagranego, czyli przełożonego meczu.
- **Kolejki.** `components/turnieje/TerminarzLigi.tsx` w zakładce „Mecze” ligi (bez
  filtra „Nasze”), **tylko gdy mecze ligi stoją w więcej niż jednym dniu**
  (`ligaWieleDni()`, od 2026-12-16). Jednodniowy „każdy z każdym” (Lipnica, 15 kolejek
  w jedno popołudnie) dostaje zwykły przełącznik „Terminarz / Rozegrane”: przełącznik kolejek (‹ wybór ›), zakres dat kolejki
  (`zakresKolejki()`), „Pauzuje: …”, mecze bez daty pod „Termin do ustalenia”.
  Na start otwiera `biezacaKolejka()`: mecz na żywo, potem najbliższy mecz od dziś,
  potem ostatnia kolejka z wynikiem. Zaległe mecze NIE decydują o kolejce.
- **Zaległe.** `czyZalegly()` (niezagrany, dzień w Polsce już minął) i `czyBezTerminu()`.
  Gdy są, obok „Kolejki” stoi widok „Zaległe (N)” pogrupowany po kolejkach.
  `WierszMeczu` pokazuje w lidze „zaległy” (szary) albo „bez terminu” zamiast godziny.
- **Przełożenie meczu.** Na stronie meczu prowadzący widzi „Zmień termin”
  (`components/turnieje/ZmianaTerminuMeczu.tsx`): nowa data i godzina (czas polski,
  `instantZCzasuPolskiego()`), arena, albo „Termin do ustalenia” (`zaplanowany_at = null`).
  Zapis przez `updateMecz()`. Panel nie przesuwa godzin meczów bez daty.
- **Wynik wpisuje organizator.** Wpisywanie wyników przez kapitanów to opcja na później.

### Generowanie terminarza i podział na grupy: uwagi z GKS Cup (2026-12-19)

Cztery uwagi organizatora przy zakładaniu GKS Cup (10 drużyn, grupy → puchar):

- **„Wygeneruj terminarz” na pustej liście meczów.** Zakładka „Mecze” u organizatora
  (`mozeEdytowac`) przy zerze meczów ma przycisk prowadzący do `panel?tab=terminarz`
  (`data-wygeneruj-terminarz`). Generuje dalej panel, bo tam jest podgląd przed zapisem.
- **Opis nad przyciskiem generowania** — `opisGenerowaniaTerminarza()`
  (`lib/turniejEtykiety.ts`): co powstanie według formatu, godzina startu, liczba aren,
  czas meczu i przerwa z ustawień, oraz że najpierw jest podgląd, a drużyny widzą
  terminarz dopiero po „Zapisz terminarz”. Przy formacie z grupami bez podziału zdanie
  odsyła do zakładki Drużyny. Tylko przy PIERWSZYM układaniu: gdy terminarz już jest,
  opisu nie ma, na górze stoją „Przesuń terminarz”, „Dodaj przerwę”, „Zmień godziny”,
  „Wygeneruj od nowa” i mecze (od 2026-12-24). Skutki ponownego układania (godziny
  zmienione ręcznie przepadają, przerwy zostają) mówi okno po kliknięciu, nie opis. Po
  pierwszym rozegranym meczu przycisk znika, zostaje zdanie, dlaczego.
- **Domyślna liczba grup woli grupy równe.** `domyslnaLiczbaGrup()` liczy koszt każdej
  liczby grup: odległość średniej wielkości od 4 plus kara 0,75 za grupy nierówne.
  10 drużyn → 2 × 5 (było 3: 4, 3, 3), 12 → 3 × 4, 9 → 3 × 3, 11 → 4, 4, 3. Ta sama
  funkcja podpowiada kreatorowi. Przy polu „Ile grup” `opisPodzialuNaGrupy()` pisze
  „2 grupy po 5 drużyn”.
- **Panel losuje tyle grup, ile ustawiono w turnieju (2026-12-20).**
  `liczbaGrupDoLosowania()` bierze `turnieje.liczba_grup` (kreator, skrypt), a wzór
  `domyslnaLiczbaGrup()` dopiero bez niego. Wcześniej panel brał sam wzór: turniej
  „4 grupy po 5” w Tyczynie losował się w 5 grup po 4. Pole „Ile grup” i „Ustaw ręcznie
  od nowa” stoją też obok „Losuj ponownie”, bo po pierwszym podziale pole znikało i liczby
  grup nie dało się już zmienić.
- **Karta drużyny bez numeru rozstawienia.** `turniej_druzyny.rozstawienie` ustawiały
  wyłącznie skrypty SQL zakładające turniej (np. `supabase/zadania/turniej-gks-cup-6-01.sql`);
  aplikacja go nie ustawia i nie używa przy losowaniu ani drabince. Drużyny dopisane
  w panelu były bez numeru, więc lista wyglądała na zepsutą. `KartaDruzyny` go nie
  pokazuje; kolumna zostaje.

### Harmonogram turnieju w Luboniu (2026-11-18, migracja `175`)

Turniej „Gramy dla Marysi” (28.11.2026): 15 drużyn w grupach A, B, C po pięć, jedno
boisko, mecze 12 min + 2 min zmiany, 33 mecze. Zwycięzcy grup grają każdy z każdym
w grupie finałowej F, która ustala podium; mecz finałowy A–B (M24) jest wpleciony między
mecze grupy C, a w harmonogramie są przerwy (konkurs obijania poprzeczki, dekoracja).

- **Format „Grupy → grupa finałowa” (`grupy_finalowa`).** W kreatorze i w Ustawieniach.
  Pole „Ile drużyn z grupy gra w grupie finałowej” (`awansuje_z_grupy`). Grupa finałowa
  (`turniej_grupy.finalowa`, nazwa „F”) powstaje sama przy „Wygeneruj terminarz”; nie ma
  przypisanych drużyn i nie pokazuje się w losowaniu grup.
- **Kolejna faza od razu w terminarzu** — także w „Grupy → puchar” (audyt 5, N1).
  `drabinkaZGrup()` rozstawia najpierw pierwsze miejsca, potem drugie, unikając rewanżu
  z grupy w pierwszej rundzie; wolny los nie jest meczem, miejsce z grupy wchodzi wprost
  do drugiej rundy. `grupaFinalowaZGrup()` układa „każdy z każdym” awansujących. Mecze
  niosą źródło „miejsce w grupie”, karta pokazuje „Zwycięzca A” / „2. miejsce B”
  (`nazwaMiejscaWGrupie()`), a baza wpisuje drużyny, gdy grupa rozegra ostatni mecz
  (`wypelnij_z_grupy()`, [domena.md](./domena.md#turniej-miejsca-z-grup-i-grupa-finałowa-175)).
- **Układanie i przestawianie terminarza (2026-12-28, migracja `233`).** Panel → Terminarz.
  *Przed wygenerowaniem* (`UstawieniaUkladania.tsx`): sposób („Równe przerwy”, „Grupa po
  grupie”, „Kolejka po kolejce”, „Najkrócej w hali”), czas meczu i odstęp, „Skończyć do”
  z propozycjami krótszych meczów, a pod „Życzenia drużyn i mecz otwarcia”: grupa, która
  zaczyna, mecz otwarcia, godziny drużyny. Sposobów nie
  ma przy samym pucharze (kolejność wynika z drabinki), a „Grupa po grupie” wymaga dwóch grup.
  *Podgląd i zapisany terminarz* to ten sam `EdytorTerminarza.tsx`: godziny po lewej, od `lg`
  boiska w kolumnach. Uchwyt meczu upuszczony NA mecz zamienia oba, MIĘDZY mecze wstawia
  i przesuwa resztę; podpis mówi, co się stanie i o której. Dotknięcie dwóch meczów po kolei
  robi to samo bez przeciągania. Przerwy z nazwą też się przeciąga. Zmiany czekają na
  „Zapisz”, jest „Cofnij”, a powiadomienie drużyn jest opcją (domyślnie nie wychodzi).
  Mecze rozegrane i w toku stoją. Bojo ostrzega o dwóch meczach pod rząd, a odmawia, gdy
  drużyna grałaby naraz w dwóch meczach albo mecz pucharowy przed swoim półfinałem lub końcem grup.
  „Ułóż inaczej” daje następny układ, poprzedni zostaje pod „Cofnij”.
- **Ręczne godziny.** Panel → Terminarz → „Zmień godziny”: pole godziny przy każdym
  zaplanowanym meczu, zapis jednym przyciskiem z potwierdzeniem „Zapisano godziny (N meczów)”.
  Dzień zostaje dotychczasowy. Listy meczów (panel, Mecze na stronie turnieju, grupa
  finałowa) idą po godzinie (`porownajTermin()`), a odstęp dłuższy niż slot + 2 min
  pokazuje się jako „Przerwa 12:38–13:00” (`przerwaPrzedMeczem()`). Slot i koniec
  poprzedniego meczu liczą się z JEGO czasu gry (`czas_gry_min`, 201), a dopiero bez
  niego z czasu meczu turnieju: inaczej puchar grany dłużej niż grupy (Suchy Las
  9.01.2027: 10 i 12 min) dostawał fałszywą przerwę po każdym meczu (od 2026-12-18).
- **Tabela grupy finałowej** liczy się z drużyn, które stoją w jej meczach; pod nią
  karty jej meczów. Podium formatu `grupy_finalowa` bierze jej tabelę.
- **„Popraw wynik”** na stronie rozegranego meczu (także walkowera, nie wolnego losu)
  dla zarządzającego: potwierdzenie, `cofnij_wynik_meczu()`, formularz wyniku z poprzednim
  wynikiem do poprawy. Działa także w turnieju zakończonym. Odmawia, gdy mecz zależny
  (kolejna runda, grupa finałowa) już się zaczął. Zdania „Wyniku nie da się później
  cofnąć” zastąpiło „Pomyłkę poprawisz później przyciskiem „Popraw wynik””.

**Przerwy z nazwą (2026-11-18, migracja `176`).** Panel → Terminarz → „Dodaj przerwę”
albo „Nazwij” przy przerwie wyliczonej z odstępu: nazwa (np. „Konkurs obijania
poprzeczki”), od–do i opcjonalny opis („Grupa C: przyjazd do 12:25”). „Edytuj” / „Usuń
przerwę” przy przerwie z nazwą. Przerwa stoi w terminarzu przed pierwszym meczem, który
zaczyna się nie wcześniej niż ona (`terminarzZPrzerwami()` w `lib/turniejEtykiety.ts`),
odstęp z nazwaną przerwą nie dostaje już gołego „Przerwa”, a przerwa po ostatnim meczu
(dekoracja) stoi na końcu. Strona turnieju: w terminarzu „Najbliższe” (przy „tylko
nasze” same nazwane) oraz lista „Przerwy w programie” na zakładce Info
(`components/turnieje/WierszPrzerwy.tsx`). „Przetestuj” kopiuje przerwy.

**Audyt wyglądu (2026-11-19, bez migracji).** Tekst pomocniczy kart meczów, tabel
i Info `slate-500` / dark `slate-300` (było `slate-400`, ok. 2,6:1); nazwy drużyn na karcie
16 px, godzina 14 px semibold; tytuł turnieju 20/24 px; zakładki, „Wróć”, „Udostępnij”,
„Nawiguj” i strzałka składu mają cel dotyku 44 px; opis turnieju 16/24 px, do ~65 znaków;
nazwy w „Drużyny” w dwóch liniach, bez plakietki „W turnieju” przy przyjętych; przerwa
wyliczona jako szary pas z ikoną; legenda awansu nad tabelami; nagłówek strony meczu
20/24 px. Usunięte powtórzenia: opis formatu w zasadach i licznik drużyn na zakładce Drużyny.

**Uwagi właściciela do turnieju pokazowego (2026-11-20, bez migracji).**
- Kafelek ze stanem turnieju („Zapisy zamknięte”, termin, licznik drużyn, „Udostępnij”)
  stoi wyłącznie na zakładce Info; na Mecze, Tabele i Drużyny powtarzał się nad każdą listą.
- Kafelek meczu (`KartaMeczu.tsx`) wygląda jak zwykła karta meczu (`EventBrowseCard`):
  zielona krawędź po lewej, godzina na zielonej plakietce z zegarem, dzień skrótem
  („sob. 28 lis”, „Dziś”, „Jutro”, `terminMeczuNaKarcie()`), boisko z pinezką. Plakietka
  „Zaplanowany” zniknęła (stan domyślny); po meczu krawędź i godzina szarzeją.
- Info nie pisze „zwycięstwo 3 pkt, remis 1” (tylko gdy punktacja odbiega od 3/1) ani nic
  o karnych. „Organizuje …” przeniesione na dół karty, pod regulamin.
- **Panel organizatora bez „Pulpitu”.** Zakładki: Terminarz (domyślna), Drużyny, Ustawienia;
  stary adres `?tab=pulpit` prowadzi do terminarza, `?tab=grupy` do Drużyn. Nad terminarzem:
  „Rozegrane X z Y meczów” z paskiem, próba, „Rozpocznij turniej / Przetestuj”, braki przed
  startem (tylko niespełnione pozycje `pulpitPrzedTurniejem()`), rozjazd startu z pierwszym
  meczem. Lista „Wpisz wynik” wypadła: terminarz jest tą listą. „Zakończ turniej” pod
  terminarzem.
- **Podział na grupy w Drużynach:** osobna karta „Podział na grupy” (losowanie, ustawienie
  ręczne, „Losuj ponownie”) z grupami jedna pod drugą. **Od 2026-12-28 karta i lista są
  domyślnie tylko do oglądania** (`GrupyDruzyn.tsx`, `ListaDruzynPanelu.tsx`): organizator
  bał się dotknąć ekranu z 20 rozwijanymi listami i 20 krzyżykami. Przełącznik grupy,
  „Losuj ponownie” i „Ustaw ręcznie od nowa” pojawiają się po „Zmień podział” (po pierwszym
  rozegranym meczu nie ma go wcale), a ostatnie przeniesienie cofa „Cofnij”. Wyjątek:
  drużyna bez grupy ma wybór od razu, bo czeka na decyzję. Wpisowe i usuwanie drużyny są
  po „Wpisowe i usuwanie” nad listą; poza tym trybem wiersz tylko otwiera drużynę.
  Pod nią zwykła lista „W turnieju”:
  nazwa w dwóch liniach, skład, kapitan, wpisowe, usunięcie. „Link do drużyny” wypadł
  z wiersza (2026-11-21, rozpychał go na telefonie); link wysyła się z ekranu drużyny.
- **Areny w Ustawieniach** (nazwa, dodanie, usunięcie przy dwóch i więcej). Arena to boisko,
  hala albo kort; kreator pyta o „Areny (boiska, hale, korty)”. Przy dwóch i więcej arenach
  „Zmień godziny i areny” w terminarzu ustawia arenę każdego meczu (`updateMecz({ arenaId })`).
- **Ustawienia bez autozapisu:** pola zbierają się w szkicu, przyklejony do dołu pasek
  „Odrzuć / Zapisz zmiany” zapisuje wszystko naraz (`updateTurniej()` + nazwy aren);
  wyjście ze strony z niezapisanym szkicem pyta przeglądarka. Okładka, BLIK, galeria,
  sponsorzy, zamknięcie zapisów i usunięcie zostają osobnymi akcjami.
- **Przerwy (2026-11-21):** „Nazwij” i „Edytuj” otwierają formularz w miejscu przerwy
  w terminarzu, nie nad nim. Przerwa nachodząca na zaplanowane mecze nie jest blokowana:
  okno pyta „Przesuń mecze” (pierwszy kolidujący mecz i wszystkie po nim startują po
  przerwie, odstępy zostają, `przesuniecieZaPrzerwe()`), „Zapisz bez przesuwania” albo
  „Popraw godziny” (`meczeNachodzaceNaPrzerwe()` w `lib/turniejEtykiety.ts`). Pola godzin
  mieszczą się w karcie na iPhonie; pola „Zasad gry” stoją w jednej linii przy
  dwulinijkowym podpisie. Strona meczu: „Następny na tym boisku”.
- **Dolne menu w połowie ekranu (iPhone, 2026-11-21):** pasek chowa się także wtedy, gdy
  widoczny obszar jest o ponad 120 px niższy niż okno (`klawiaturaZaslania()` w
  `lib/oknoCzatu.ts`), nie tylko przy kursorze w polu. Safari po zamknięciu klawiatury
  albo kółka godzin trzymał okno skurczone i menu wisiało nad terminarzem.
- Udostępnienie turnieju: sam link, bez dopisku „Zgłoś drużynę” (`doUdostepnieniaTurnieju()`).
  Od 2026-12-19 także bez tekstu z nazwą, terminem, miejscem i wpisowym: karta podglądu
  linku (`turniejMeta.ts`, `opengraph-image.tsx`) pokazuje to samo, więc nazwa turnieju
  stała w wiadomości trzy razy. Arkusz dostaje `title` i `url`, schowek sam link.
- **Poprawki z 2026-11-22, druga runda (migracja `182`):**
  - **Strona turnieju bez strzałki na Info**: Info to strona główna turnieju (zawodnik wchodzi
    z linku), więc strzałka jest tylko na Mecze/Tabela/Drużyny i wraca do Info
    (`router.replace`, nie historia). Konsola meczu: „+ GOL”, „+ 🟨”, „+ 🟥”.
  - **Tekst linków kapitanów** (`tekstLinkowKapitanow()`): pogrubiony nagłówek (`*…*` dla
    WhatsAppa/Messengera), instrukcja, potem numerowane bloki „nazwa” + link w nowej linii,
    pusta linia między drużynami; adres kanoniczny `bojo.pl` (bez `www.`).
  - **Strona meczu**: karta „Prowadź mecz na żywo” z opisem hasłami (zegar, gol jednym
    dotknięciem, strzelcy i kartki, kibice widzą wynik) i przyciskiem „Zacznij mecz teraz”
    stoi NAD formularzem wyniku; pod nią „albo, gdy mecz już się skończył” i „Wpisz wynik
    końcowy”.
  - **Zegar meczu** (`lib/zegarMeczu.ts`, kolumny z `182`): po wejściu w tryb na żywo stoi na
    0:00. „Start”, „Pauza”/„Wznów”, w 1. połowie „Koniec połowy”, potem „Start 2. połowy”,
    w 2. „Koniec meczu” (otwiera panel zakończenia); „Przejdź do końca meczu” zawsze. Połowa
    = czas meczu / 2, po niej zegar bursztynowy. Minuta zdarzenia liczona z zegara (w 2.
    połowie z doliczoną 1.). Centrum dowodzenia: pigułka „1. poł. 03:12” z „Start/Pauza”
    i „Koniec połowy”; ekran na halę: „1. poł. 03:12”, „Pauza”, „Przerwa”.
    **Od 2026-11-30 (migracja `197`) domyślnie BEZ POŁÓW:** ustawienie „Mecz w dwóch połowach”
    (`turnieje.mecz_w_polowach`, `ZasadyGry`) jest domyślnie wyłączone i zegar liczy cały mecz
    w jednym ciągu (Start, Pauza/Wznów, Koniec meczu; „po czasie” po całym czasie meczu).
    Mecz z 2. połową już w bazie dalej pokazuje połowy (`zPolowami()`). Na stronie meczu zegar
    stoi NAD wynikiem i jest duży (`text-5xl`). W centrum dowodzenia jest ten sam zegar co na
    stronie meczu (konsola osadzona, patrz niżej), tyka co sekundę.
  - **Gol od pierwszego dotknięcia (2026-11-30):** „+ GOL” na stronie meczu zapisuje gola od
    razu (`golOdRazu()` w `MeczClient.tsx`), a arkusz „Gol zapisany. Kto strzelił?” tylko
    dopisuje strzelca (`ustawStrzelca()`); „Samobój” zamienia zapisany gol (`zamienGolSamoboj()`),
    zamknięcie arkusza kasuje gola (`usunZdarzenie()` w `lib/turniejMecze.ts`). Kartki i punkty
    koszykówki dalej pytają najpierw o zawodnika.
  - **„Prowadź” = konsola strony meczu (2026-12-04, decyzja właściciela).** Karta meczu w toku
    w `CentrumTurnieju` renderuje `MeczClient` z propem `osadzony` (prop `konsolaMeczu` podaje
    `PanelClient.tsx`), więc w panelu jest wszystko, co na stronie meczu: gol od pierwszego
    dotknięcia, strzelec z pola „Dopisz”, kartki, „Przebieg meczu” z poprawą strzelca, karne
    i zawodnik meczu przy zakończeniu, punkty koszykówki, sety, walkower pod „⋯”, reset.
    Osadzona konsola nie ma nagłówka, ramki, listy kolejnych meczów ani kafla „Następny na
    tym boisku” i nie zmienia adresu w pasku; przy zmianie statusu meczu woła
    `onZmianaStatusu`, a panel od razu wczytuje mecze. Wcześniej panel miał własną, uboższą
    kartę (sam „+ GOL”, zegar `ZegarNaZywo`, usunięty), a gol zapisywał się dopiero po wyborze
    strzelca, bez pola „Dopisz” (zgłoszenie z turnieju dzieci).
  - Przełącznik „Organizator / Uczestnik” (2026-11-22) **usunięty 2026-11-25** decyzją
    właściciela: ukrywał tylko „Panel”, galerię, ogłoszenia i przyciski prowadzenia meczu,
    czyli niewiele, a mylił. Widok kibica sprawdza się w oknie prywatnym.
  - **Ekran na halę: kody QR po dwóch stronach** — kod zbiórki duży (`kartaGlowna`), kod Bojo
    mały po przeciwnej stronie (`kartaBoczna`); bez zbiórki kod Bojo średni.
  - **Ustawienia i kreator**: „Maks. drużyn”, „Maks. zawodników w drużynie”, siatki
    `items-end`, pola daty i godziny `min-w-0 appearance-none` (wychodziły poza kartę w Safari).
- **Poprawki z 2026-11-22 (sugestie Jana, migracja `181`):**
  - **Link kapitana** (`/k/[kod]`, `app/k/[kod]/page.tsx`): Panel → Drużyny → „Linki dla
    kapitanów” → „Przygotuj linki” (`przygotujLinkiKapitanow()`), „Kopiuj link” przy drużynie
    albo „Kopiuj wszystkie linki” (`tekstLinkowKapitanow()`, jedna drużyna na linię, do
    WhatsAppa). Kapitan bez konta widzi drużynę i „Zaloguj się i przejmij drużynę”; po
    zalogowaniu widzi „Jesteś zalogowany jako …” i „Przejmij drużynę jako {imię}” (imię
    z konta, `displayName()`), może wybrać siebie z wolnych wpisów, wpisać inne imię albo
    „Zaloguj się innym kontem” (wylogowanie i powrót na link). Organizator/admin dostaje
    ostrzeżenie, że link jest dla kapitana i po użyciu przestanie działać. Link działa raz,
    drużyny z kapitanem nie przejmie. Link drużyny `/t/[kod]` dalej tylko dołącza (172).
  - **Karta drużyny** (`KartaDruzyny.tsx`): strzałka rozwija najbliższy mecz i wyniki z
    perspektywy drużyny (Z/R/P, własne gole pierwsze, `meczeDruzyny()`), skład tylko na ekranie
    drużyny; przycisk „Zobacz mecze i skład” (kapitan: „Zarządzaj drużyną”). Bez ściany
    logowania: wyniki są publiczne.
  - **Przerwy**: `terminarzZPrzerwami({ poprzedni })` liczy odstęp przed pierwszym meczem listy
    od meczu przed nim w całym terminarzu (`meczPrzed()`), więc przerwa po meczu w toku nie
    znika z „Najbliższych” (strona, centrum dowodzenia, ekran). „Nasze mecze” biorą przerwy
    całego turnieju (`zawezDoMeczow()`), a po ostatnim naszym meczu tylko te z nazwą.
  - **Ekran na halę**: scena zawsze 16:9 mieszcząca się w oknie (pismo liczone z szerokości
    sceny), więc telefon pokazuje ten sam widok co komputer. Układy nazwane opisowo (Pełny
    widok, Tablica wyników, Tabele grup, Mecze i wyniki, Terminarz dnia, Ogłoszenie i zbiórka,
    Pokaz na zmianę); w `WyborEkranu.tsx` po rozwinięciu miniatura z `public/ekran-podglad/`
    (generuje `frontend/scripts/podglady-ekranu.mjs`, zrzut przykładowego turnieju pod
    adresem bojo.pl) i „Otwórz ten ekran”.
  - **Usunięcie i odwołanie turnieju** wymagają wpisania nazwy turnieju (`wpiszAby` w
    `OknoPotwierdzenia` i `usePotwierdzenie`).
  - **Admin**: zakładka „Wszystkie” na `/turnieje` (`getWszystkieTurnieje()`, także szkice,
    prywatne, odwołane, próby).
  - **Podgląd linku**: `turniejMeta.ts` ustawia pełny `openGraph` (`url`, `type`, `locale`,
    `siteName`) i `twitter:card` `summary_large_image`; obiekt z metadanych strony zastępował
    ten z layoutu w całości.
- **Turniej na komputerze (2026-11-21, bez migracji).** Na telefonie bez zmian. Od `lg`
  (1024 px) panel i zakładka Mecze przestają być kolumną 640 px na środku ekranu:
  - **Centrum dowodzenia** (`components/turnieje/CentrumTurnieju.tsx`, zakładka Terminarz,
    stan `trwa`, `hidden lg:grid`): Teraz (mecz w toku, duży wynik, „+ Gol [drużyna]”,
    „Zakończ mecz” z potwierdzeniem; przy remisie w fazie pucharowej „Karne” prowadzi na
    stronę meczu; bez meczu w toku następny z „Rozpocznij”), Najbliższe (4, z przerwami),
    Wymaga decyzji (niebieskie: mecz, który według planu już powinien grać, gdy nic nie
    trwa; czekające zgłoszenia), Ostatnie wyniki (6, od najświeżej zakończonego,
    „Popraw” → strona meczu), Grupy (tabele `kompakt`: M, B, Pkt) i Grupa finałowa albo
    Faza pucharowa. Układ: 2 kolumny od `lg`, 3 od `2xl`. Pod spodem „Cały terminarz”.
    „+ Gol” zapisuje zdarzenie `gol` bez strzelca (strzelca dopisuje się na stronie meczu);
    sporty setowe i koszykówka dostają „Prowadź mecz”. Dane: `centrumTurnieju()`
    w `lib/turniejPulpit.ts`, tabele `tabeleTurnieju()` w `lib/turniejTabela.ts` (wspólne
    ze stroną turnieju).
  - **Pasek stanu** w przyklejonym nagłówku panelu (od `lg`, stan `trwa`, każda zakładka):
    „Turniej trwa”, „X z Y meczów”, „Zmień godziny”, „Strona publiczna” i główny przycisk
    „Wpisz wynik M…” (mecz w toku) albo „Rozpocznij M…”. **Bez opóźnienia względem planu**:
    decyzja właściciela z 2026-11-08 (`postepTurnieju()`) obowiązuje także tu.
  - Drużyny i Ustawienia zostają w kolumnie `max-w-3xl`: formularze na 1100 px czyta się gorzej.
  - **Bezpieczeństwo i świeżość (2026-11-21):** „Cofnij ostatnie” pod golami kasuje najnowsze
    zdarzenie meczu (`cofnijOstatnieZdarzenie()`), komunikat mówi, co cofnięto. Panel w stanie
    `trwa` co 15 s odświeża mecze i drużyny (odpytywanie, nie Realtime: tabele turnieju nie są
    w publikacji `supabase_realtime`); pauza, gdy karta jest w tle albo trwa edycja godzin lub
    podgląd terminarza. Zegar meczu „8:46 / 12:00”, bursztynowy po czasie gry (`poCzasie()`).
  - **Alerty zamiast karty „Wymaga decyzji”:** niebieski pasek nad siatką, znika, gdy pusty.
    Sygnały: mecz w toku dłużej niż dwa razy czas gry (`przeciagniete`), mecz, który według
    planu już powinien grać (`zaleglyStart`), czekające zgłoszenia.
  - **„Rozpocznij” tylko na wolnej arenie** (`doRozpoczecia` w `centrumTurnieju()`): przy jednej
    hali i meczu w toku przycisku nie ma ani w Najbliższych, ani w pasku stanu.
  - **„Tablica wyników”** (do 2026-11-25 „Ekran na halę”, chwilę „Wyniki na telewizor”;
    `/turnieje/[id]/ekran`, opis: gotowa na telewizor, telebim albo projektor;
    `EkranClient.tsx`): publiczny, `noindex`,
    otwierany z paska stanu panelu w nowej karcie. Ciemny zawsze, rozmiary w `em` od
    `font-size` liczonego z szerokości okna (ten sam układ na 1366 px i 4K), odświeżanie co
    15 s. Lewa kolumna: Na żywo (wynik, zegar) albo Następny mecz, Kolejne mecze z przerwami;
    prawa: tabele grup (#, drużyna, bramki, punkty, pasek awansu) i ostatnie wyniki. Po
    końcu turnieju podium na cały ekran. **Prawa kolumna zmienia widok co 12 s**: Grupy,
    Wyniki (10 ostatnich), Najwięcej goli/punktów (tylko gdy ekran otwiera zalogowany: składy
    widzi zalogowany, tak jak na stronie turnieju), Grupa finałowa albo Faza pucharowa; pasek
    nad nią mówi, który widok jest teraz. Kliknięcie nazwy widoku zatrzymuje ekran na nim
    (dopisek „stałe”), ponowne wraca do rotacji; wybór idzie do adresu
    (`?widok=tabele|wyniki|strzelcy|final`), więc przetrwa odświeżenie i da się go ustawić z góry. **Kod QR** do strony turnieju (`lib/kodQr.ts` na
    `qrcode-generator`, rysowany jako SVG `components/ui/KodQr.tsx`, bez zewnętrznego
    serwisu) z dużym „bojo.pl” i adresem: na dole lewej kolumny i pod podium.
    **Układ ekranu** (`?uklad=`): Wszystko (domyślny, opisany wyżej), Wynik na żywo (mecz
    w toku albo następny na pół ekranu, pod nim 3 kolejne mecze i kod QR), Tabele (wszystkie
    grupy duże, do 3 kolumn, mecz w toku jednym paskiem nad nimi), Mecze i wyniki (jak
    Wszystko, ale prawa kolumna tylko z wynikami i fazą końcową, bez tabel i strzelców).
    Do tego (2026-11-21, druga runda): Terminarz (wszystkie mecze do rozegrania w 1–3
    kolumnach z przerwami, mecz w toku jako „teraz”), Ogłoszenie (tekst organizatora i duży kod
    QR zbiórki na cały ekran, mecz w toku paskiem na dole) i Na zmianę (co 20 s kolejny z
    układów, które mają treść: `ukladyNaZmiane()`). Lista układów, ich opisy i adres
    (`adresEkranu()`) żyją w `lib/ekranTurnieju.ts`, wspólnie dla ekranu i panelu.
    **Motyw** (`?motyw=jasny`): ciemny domyślnie, jasny na telewizor w jasnej sali; kolory
    jako zmienne CSS (`PALETY` w `EkranClient.tsx`), klasy ekranu czytają je przez
    `text-[color:var(--e-…)]`. Kod QR zawsze ciemne moduły na białym tle.
    **Ogłoszenie i zbiórka** (migracja `180`, kolumny `turnieje.ekran_komunikat`,
    `ekran_link`, `ekran_link_opis`): organizator wpisuje je w Panel → Ustawienia → Ekran na
    halę (zapis paskiem „Zapisz zmiany”, z telefonu też), ekran podchwytuje zmianę przy
    odświeżeniu co 15 s. Ogłoszenie: zielony pasek pod nagłówkiem na każdym układzie; link:
    drugi kod QR „Zeskanuj i wesprzyj” obok kodu Bojo (zbiórka pierwsza). Link bez schematu
    dostaje `https://` (`normalizujLinkEkranu()`), inny schemat niż http(s) odrzuca panel
    i CHECK w bazie. **Przerwa w toku** (176, `przerwaTeraz()`): gdy nic nie trwa, ekran
    pokazuje nazwę i opis przerwy z godziną końca zamiast „Następny mecz”.
    Układ **„Bieżący mecz”** (`mecz`, 2026-11-25): jeden mecz na cały ekran (wynik 11em,
    zegar, strzelcy z minutą, „Potem o …” na tym boisku); przy kilku boiskach przyciski boisk
    w przełączniku u dołu, wybór w adresie `?boisko=<id>`. Bez meczu w toku: następny na boisku.
    Organizator wybiera układ i motyw z menu „Tablica wyników” w panelu (komputer) i w
    Ustawieniach (`WyborEkranu.tsx`) albo na samym ekranie: przełącznik u dołu pokazuje się
    na 3 s po ruchu myszy lub dotknięciu. Bez ramki aplikacji:
    `jestSciezkaWidgetu()` w `lib/widget.ts` obejmuje też tę trasę (bez banera cookies,
    dolnego paska i okna roli).
  - **Plakat do wydruku** (2026-12-02, turniej GKS Cup w Bezledach; `/turnieje/[id]/plakat`,
    `PlakatClient.tsx`, treść i formaty w `lib/plakatTurnieju.ts`): publiczny, `noindex`, bez
    ramki aplikacji (`jestSciezkaWidgetu()`). Kartka w zielonej ramce: nazwa, termin
    (`terminNaPlakacie()`), miejsce bez powtórzonego miasta (`miejsceNaPlakacie()`), hasło,
    `ekran_komunikat` (180) pod hasłem, duży kod QR do strony turnieju (adres z nazwą, 177)
    z podpisem, trzy kafelki „co śledzić”, logo Bojo. **Treść zależy od sportu** (2026-12-05,
    III Mikołajkowy Turniej Siatkówki MIX: plakat obiecywał „każdy gol”): `trescPlakatu()`
    wybiera `PLAKAT_SIATKOWKA` („Każdy punkt…”, trzeci kafelek to terminarz, bo siatkówka nie
    ma strzelców) albo `PLAKAT_KOSZYKOWKA` („Każdy punkt…”, klasyfikacja punktujących) po
    `rodzajWyniku()` z `lib/turniejEtykiety.ts`. Ten sam helper steruje resztą słów zależnych
    od sportu: `maBramkarza()` (wyróżnienie „Najlepszy bramkarz” tylko w piłce),
    `coTrafiDoProfilu()` (potwierdzenie „To ja”), `opisRoliProwadzacego()` (panel,
    „Współorganizatorzy”) i `opisUkladu()` w `lib/ekranTurnieju.ts` (opisy w „Wyniki na TV”). **A4 i A3 mają ten sam układ** (proporcje
    1 : √2): rozmiary w `em` od `font-size: 2.1cqw` arkusza, format zmienia wyłącznie
    `@page size` (`?format=A3` w adresie, `adresPlakatu()`). Na wydruku widać tylko arkusz
    (`visibility` w `@media print`), marginesy 0, `print-color-adjust: exact`, jedna strona.
    Wejścia: link „Plakat z kodem QR” w pasku panelu (od `lg`) i „Plakat do wydruku”
    w Edytuj → Ustawienia, pod wyborem ekranu.
    **„Pobierz PDF”** (2026-12-04): `lib/pobierzPdf.ts` robi zdjęcie arkusza paczką
    `html-to-image` (JPEG, ~8 px na mm, czcionki strony), a `lib/pdfZObrazu.ts` składa z niego
    jednostronicowy PDF w wybranym formacie (JPEG wchodzi bez przekodowania, filtr
    `DCTDecode`, bez biblioteki PDF). Paczka ładuje się dynamicznie, dopiero po kliknięciu.
    „Drukuj” zostaje obok jako druga droga.
  - **Instrukcja dla drużyn** (2026-12-04; `/turnieje/[id]/instrukcja`, `InstrukcjaClient.tsx`,
    treść w `lib/instrukcjaTurnieju.ts`): kartka A4 o tym samym szkielecie co plakat (bez ramki
    aplikacji, `noindex`, „Pobierz PDF” i „Drukuj”). Kroki kapitana (link od organizatora,
    konto, „Przejmij drużynę”, „Dopisz”/„Udostępnij”) i zawodnika („To ja”, „Poproś
    o dołączenie”), kod QR do „Znajdź swoją drużynę” (`/turnieje/[id]/jestem`, 199), zdanie dla
    kibiców (wariant dla „Ukryj wyniki przed kibicami”). Wejścia: Ustawienia, pod plakatem,
    oraz link w karcie „Linki dla kapitanów”. `tekstLinkuKapitana()` i `tekstLinkowKapitanow()`
    z adresem turnieju dopisują na końcu wiadomości „Instrukcja krok po kroku: …”.
  - **Strona turnieju na całą szerokość ramki (od 2026-12-21).** Tabele obok listy meczów
    wypadły 2026-11-27 (dublowanie). Dziś zakładki nie siedzą już w kolumnie 672 px na
    środku ramki 1104 px (`TurniejClient.tsx`, wszystko od `lg`, telefon bez zmian):
    **Info** w dwóch kolumnach (lewa: bilet, „Jak gramy”, galeria, organizator; prawa:
    podium, na żywo, zapisy, kafelki gościa, Twoja drużyna, ogłoszenia). Trzy opakowania
    w jednej siatce zamiast przestawiania bloków, więc kolejność na telefonie zostaje.
    **Mecze:** mecze o tej samej godzinie w jednym rzędzie (`rzedyPoGodzinie()`), kolumn
    tyle, ile meczów gra się naraz (najwyżej 3); jedno boisko i liga (`TerminarzLigi`)
    zostają jedną kolumną 768 px. **Tabela:** grupy etapu po dwie obok siebie, drabinka
    na całą szerokość. **Drużyny:** grupy w kolumnach, bez grup karty w dwóch kolumnach.
    Wąsko (672 px) zostaje tylko „O Bojo”.
- **Adresy z nazwą (2026-11-21, migracja `177`):** `/turnieje/gramy-dla-marysi-28-11-2026`,
  `/turnieje/<adres>/mecz/5` (numer meczu), `/wydarzenia/czwartkowa-gierka-27-11-2026`.
  `src/middleware.ts` przepisuje (nie przekierowuje) adres z nazwą na trasę z uuid, więc
  ekrany dalej dostają uuid w `[id]`; nieznany adres kończy się tym samym „nie znaleziono”
  co zły uuid. `useAdresWPasku()` (`lib/useAdres.ts`) podmienia uuid na adres w pasku
  przeglądarki po każdej nawigacji (`history.replaceState`); `useAdres()` daje adres do
  linków udostępniania (turniej, podium, mecz, zaproszenie, zmiana, odwołanie); adres
  kanoniczny i JSON-LD meczu też idą z adresu (`pobierzAdres()` w `lib/adresy.ts`). Bez
  migracji `177` wszystko zostaje przy uuid. Powiadomienia i listy dalej linkują po uuid:
  pasek i tak pokaże nazwę.
- **Współorganizatorzy i admin (2026-11-21, migracja `178`):** Ustawienia → „Współorganizatorzy”:
  organizator (albo admin) dodaje konto po e-mailu (`dodajWspolorganizatora()`), odbiera prawa
  krzyżykiem (`usunOsobeTurnieju()`). „Przekaż organizację” przy współorganizatorze (`przekazOrganizacje()`, migracja
  `183`) robi z niego organizatora widocznego na stronie, a dotychczasowy zostaje współorganizatorem. Współorganizator widzi cały panel z Ustawieniami, bez
  „Usuń turniej” i bez „Przekaż organizację”. Od migracji `210` (2026-12-11) dodaje i usuwa osoby przy turnieju (prowadzących i współorganizatorów) tak jak organizator. Admin Bojo jest w interfejsie organizatorem
  każdego turnieju (`uprawnieniaTurnieju(…, jestAdmin)`, tak jak `czy_organizator_turnieju()`
  w bazie). „Przetestuj” widzi wyłącznie admin. Kopia „Próba: …” (marker `[TURNIEJ-TEST]`,
  widoczność `na_link`, składy bez kont) ma na liście „Wszystkie” dopisek „Kopia do ćwiczeń”
  z tym, skąd się wzięła i jak ją usunąć; panel próby wypisuje w hasłach, co w niej przećwiczyć.
- **Poprawki przed turniejem 28.11 (2026-11-27, migracja `188`):** „Prowadź”
  (`CentrumTurnieju.tsx`) także na telefonie, w kolejności: alerty, mecz w trakcie (tło
  i obwódka marki, „W trakcie · M…”), „Następne do rozegrania” z „Start” przy każdym meczu
  z obiema drużynami, „Rozegrane” z plakietką „Zakończony”; bez tabel grup. Cały terminarz
  w „Prowadź” zwinięty (`pokazCalyTerminarz`). „+ GOL” w „Prowadź” otwiera `ArkuszSkladu`
  (strzelec, „Samobój”, „Zapisz bez strzelca”). Mecz otwarty przez prowadzącego ma w ramce
  aktywne „Prowadź” i „‹ Prowadź”, ramka na meczu nie jest przyklejona
  (`przyklejona={false}`), „+ GOL” niższy; menu „⋯” (walkower) nad zakładkami (`z-30`).
  „Popraw wynik” (`poprawia` w `MeczClient.tsx`): formularz z obecnym wynikiem i strzelcami,
  `cofnij_wynik_meczu()` dopiero przy zapisie, „Anuluj, zostaw X:Y”. Odświeżanie wyniku:
  strona meczu co 10 s (mecz i zdarzenia), strona turnieju co 15 s, obie po powrocie do
  karty. Upload zdjęć i logotypów: najpierw podpisany PUT do R2, przy zablokowanym (CORS)
  zapasowo `/api/turniej-media/upload` po zmniejszeniu zdjęcia > 3,5 MB do 2000 px.
  Zakładka Mecze bez tabeli obok na komputerze; Info bez linku do zarządzania galerią.
  Prośba o wycofanie i o kapitana z potwierdzeniem; „Cofnij prośbę” przy każdej czekającej
  (`anulujProsbe()`, 188). W ramce panelu „Prowadź M… (w trakcie)” zamiast „Wpisz wynik M…”.
- **Wycofanie, nazwa drużyny i link kapitana z ekranu drużyny (2026-11-25, migracja `187`):**
  „Ustawienia drużyny” na ekranie drużyny widzi kapitan i organizator (od 2026-12-03 także
  współorganizator z prawem zarządzania drużynami, tak jak przepuszcza go baza:
  `czy_zarzadza_druzynami()`). Nazwa: organizator zawsze, kapitan według Ustawienia turnieju „Kapitan może zmienić nazwę drużyny” (do
  zamknięcia zapisów / zawsze / nigdy; `turnieje.kapitan_zmienia_nazwe`, wyzwalacz w bazie).
  Wycofanie: organizator po wpisaniu nazwy drużyny (`wpiszAby`), kapitan tylko „Poproś
  organizatora o wycofanie drużyny” (prośba `wycofanie`, karta `ProsbyDoRozpatrzenia`,
  przyjęcie = status `wycofana`). Organizator na drużynie bez kapitana: „Wyślij link dla
  kapitana” (`przygotujLinkiKapitanow()` + `tekstLinkuKapitana()`, ta sama treść co przy
  komplecie; pojedynczy „Kopiuj link” w Edytuj → Drużyny też ją kopiuje). Link drużyny
  `/t/…` z adresem kanonicznym (`kanonicznyOrigin()`, bez `www.`).
- **Nazwy i układ po uwagach z 2026-12-04 (prośby właściciela):** zakładka zarządzania
  w ramce nazywa się **„Ustawienia”** (do 2026-12-04 „Edytuj”, klucz `edytuj` bez zmian),
  a jej podzakładka dawniej „Ustawienia” to dziś **„Ogólne”** (`?tab=ustawienia` bez zmian),
  żeby dwie „Ustawienia” nie stały jedna pod drugą. Przycisk i sekcja „Tablica wyników”
  w panelu to **„Wyniki na TV”**. **Zbiórka na Info:** link z „Wyniki na TV”
  (`turnieje.ekran_link`, `ekran_link_opis`, migracja `180`) pokazuje się na zakładce Info
  jako karta z podpisem i adresem; adres sprawdza `zbiorkaTurnieju()` w
  `lib/ekranTurnieju.ts` (tylko http(s), ta sama funkcja co na tablicy na hali).
  **Ekran prowadzenia meczu:** Start / Pauza / Wznów stoją po prawej od zegara;
  pod wynikiem zostają wyłącznie „Koniec połowy” / „Koniec meczu” i „Start 2. połowy”.
- **„Prowadź” na kilku boiskach (2026-12-04, uwagi z próby Lubonia, 3 boiska):**
  - **Mecze w toku obok siebie.** Od dwóch meczów w toku każdy ma własną kartę
    (`kilkaNaZywo` w `CentrumTurnieju.tsx`): 2 kolumny od `lg`, 3 od `xl` przy trzech
    meczach. „Następne do rozegrania” schodzi pod nie na całą szerokość i układa się
    w kolumnach (`lg:grid-cols-2 xl:grid-cols-3`, przerwy przez całą szerokość), więc
    przy trzech boiskach rząd = kolejka. Przy jednym meczu w toku układ jak dotąd:
    mecz po lewej, następne po prawej.
  - **Dłuższa lista następnych:** `NAJBLIZSZE_LG` = 16 meczów od `lg`, przewijanych
    w okienku karty (`lg:overflow-y-auto`, karta rozciąga się do wysokości meczu w toku);
    na telefonie `NAJBLIZSZE_TELEFON` = 4 (reszta `hidden lg:flex`).
  - **Boisko w wierszu meczu:** mała linijka z pinezką pod godziną w `WierszMeczu`
    (także w „Teraz nic nie trwa · następny o…” i w fazie końcowej), tylko przy więcej
    niż jednej arenie.
  - **Start zegara wypełniony** (`bg-primary-600`), Pauza obrysem, oba po prawej od
    zegara, `min-h-[44px]`. Zielony, nie czerwony (prośba Jacha): czerwień w Bojo znaczy
    „coś poszło źle” (AGENTS.md, kolorystyka). „Start” z listy dalej tylko wprowadza mecz
    na boisko; zegar rusza osobno.
  - **Gole pod drużynami, „Zakończ mecz” osobno** (2026-12-04, uwaga właściciela): nazwy,
    wynik i dwa „+ GOL” leżą w jednej siatce `1fr auto 1fr`, więc przycisk gola stoi pod
    nazwą swojej drużyny i nie potrzebuje podpisu (nazwa jest w `aria-label`). „+ GOL” to
    zielony obrys, `min-h-[48px]`. „Zakończ mecz” wyjechał z rzędu goli do stopki karty
    (obok „Strzelcy i kartki” i „Cofnij ostatnie”, na telefonie samo „Cofnij”): mniejszy,
    grafitowy (`bg-slate-800`), z ikoną flagi. Nie zielony, bo zielone jest „Start”, i nie
    czerwony, bo koniec meczu to nie błąd. „Karne” przy remisie w pucharze zostaje zielone
    w tym samym miejscu.
  - **Szerzej od `xl`:** `SZEROKOSC_PROWADZENIA` (`xl:max-w-[100rem]`) w `RamkaTurnieju`
    (prop `szeroka`) i w `<main>` panelu, tylko na zakładce `prowadz`.
  - **„Przesuń terminarz”** (`components/turnieje/PrzesunTerminarz.tsx`, ikona zegara,
    podpis od `sm` w „Prowadź”; pełny przycisk w Ustawienia → Terminarz obok „Dodaj
    przerwę” i nad listą w zakładce Mecze strony turnieju dla `mozeProwadzic`/`mozeEdytowac`,
    gdy jest choć jeden zaplanowany mecz z godziną). Zapis: `zapiszPrzesuniecieTerminarza()`
    w `lib/turniejMecze.ts`, wspólny dla panelu i zakładki Mecze. Okno: Opóźnij/Przyśpiesz, „Od meczu” (zaplanowane z godziną, po godzinie),
    5/10/15/20/30 albo własna liczba minut (do 240), podgląd „M12: 10:30 → 10:40, przesunie
    się N meczów i M przerw”. Liczy `przesuniecieTerminarza()` w
    `lib/przesuniecieTerminarza.ts`: wszystkie ZAPLANOWANE mecze z godziną nie wcześniejszą
    niż wskazany (także inne mecze o tej samej godzinie) i przerwy zaczynające się nie
    wcześniej; mecze w toku i rozegrane stoją. Zapis po 8 równolegle (`updateMecz()`,
    `zmienPrzerwe()`). Przerwy przesuwa tylko `mozeEdytowac` (prowadzący mecze przesuwa
    same mecze). **Cofnij:** ostatnie przesunięcie leży w `localStorage`
    (`kluczPrzesuniecia()`, ważne 12 h), więc przeżywa odświeżenie; `cofniecieTerminarza()`
    cofa TE SAME mecze i przerwy, pomijając mecze, które w międzyczasie się zaczęły.
    To nie jest „opóźnienie względem planu” z decyzji z 2026-11-08: pulpit dalej go nie
    liczy, terminarz przesuwa człowiek.
  - **Turnieje Bojo publiczne (migracja `202`):** turnieje kont prowadzących turnieje Bojo
    stojące na „Tylko z linku” przechodzą na „Publiczny” (bez prób, `[TPT]`, szkiców
    i odwołanych; cudzych turniejów nie rusza). Nowe są publiczne domyślnie od `145`;
    zmiana na prywatny: Ustawienia → Ogólne → Widoczność.
  - **Szybsze wejście w panel:** `wczytaj()` pobiera przerwy i numer BLIK w tym samym
    `Promise.all` co resztę (wcześniej dwie kolejne rundy do bazy po reszcie danych, przy
    każdym wejściu i po każdej akcji).
- **Stała ramka turnieju i panel „Prowadź” / „Edytuj” (2026-11-25):**
  `components/turnieje/RamkaTurnieju.tsx` to jeden nagłówek na stronie turnieju, w panelu,
  na meczu i na drużynie: nazwa turnieju (link do Info; `<h1>` tylko na stronie turnieju
  i w panelu, `naglowek`), rząd zakładek Info / Mecze / Tabela / Drużyny, a za kreską
  „Prowadź” (`mozeProwadzic`, `/panel?tab=prowadz`) i „Edytuj” (`mozeEdytowac`,
  `/panel?tab=ustawienia`). Uprawnienia ramka liczy sama (`getMojaOsobe()` +
  `uprawnieniaTurnieju()`). Szerokość ramki i `<main>` wszędzie `SZEROKOSC_TURNIEJU`
  (`max-w-2xl lg:max-w-6xl`), wąskie treści w kolumnie `lg:max-w-2xl` na środku, więc
  nagłówek i zakładki nie skaczą między ekranami. Na telefonie pasek przewija się do aktywnej
  zakładki, cień przy prawej krawędzi. Mecz i drużyna dostają `powrot` („‹ Mecze”).
  Panel (`PanelClient.tsx`): `prowadz` (domyślny) = centrum dowodzenia, stan turnieju
  (rozpocznij, próba, postęp), lista meczów do kliknięcia, „Zakończ turniej”; „Edytuj” ma
  podzakładki Terminarz (generowanie, godziny, przerwy), Drużyny, Ustawienia.
  `?tab=terminarz` (stare powiadomienia) otwiera „Edytuj → Terminarz”. Prowadzący mecze
  widzi samo „Prowadź”. „Tablica wyników” i „Wpisz wynik / Rozpocznij M…” stoją w ramce
  panelu od `lg`.
- **„Wygląd strony” osobno od „Ustawień” i zaproszenie linkiem (2026-11-27, migracja `189`):**
  „Edytuj” w panelu ma podzakładki Terminarz, Drużyny, Wygląd strony (`?tab=wyglad`: okładka,
  nazwa, opis, regulamin, galeria, sponsorzy, prośba o wygląd) i Ustawienia (`?tab=ustawienia`:
  ludzie przy turnieju, tablica wyników, termin, areny, zasady, zapisy); pasek zapisu wspólny.
  Link „Zarządzaj galerią” na stronie turnieju prowadzi do Wyglądu. W „Współorganizatorzy”
  obok dodawania po e-mailu jest „Zaproś linkiem (tylko wyniki | współorganizator)”:
  `utworzZaproszenieOsoby()` daje kod, `tekstZaproszeniaOsoby()` składa wiadomość z linkiem
  `/o/<kod>`, która ląduje w schowku i w polu do skopiowania. Bojo nie wysyła maila.
  `/o/[kod]` pokazuje, kto i do czego zaprasza; niezalogowany idzie przez
  `/logowanie?next=/o/<kod>`, zalogowany „Przyjmij zaproszenie” → panel turnieju. Link działa
  raz, organizator nie przyjmie własnego, zaproszenie nie odbiera praw. `/o/` jest w
  `robots.ts` wykluczone.
- **Prowadzenie meczu na jednym ekranie i start turnieju z meczem (2026-11-27, migracja `190`):**
  ekran meczu dla prowadzącego (`MeczClient.tsx`) nie ma już linii „‹ Prowadź” (zakładka
  „Prowadź” jest zaznaczona w ramce) ani „Przejdź do końca meczu” (dublowało „Zakończ mecz”);
  numer i faza meczu stoją w karcie wyniku, zegar w dwóch liniach, mniejsze odstępy, więc
  wynik, zegar, gole, kartki i „Zakończ mecz” mieszczą się na 360×740. Nazwy drużyn prowadzą
  do kart drużyn. W turnieju na zapisach prowadzący może od razu zacząć mecz albo wpisać
  wynik: okno „Rozpocząć turniej?” (`zgodaNaStartTurnieju()`), a turniej przestawia wyzwalacz
  `190`. „Prowadź” → Rozegrane: mecz w dwóch liniach (`WierszRozegranego` w
  `CentrumTurnieju.tsx`), drużyny jedna pod drugą z własnym wynikiem, zwycięzca pogrubiony,
  „M3 · zakończony” jako podpis zamiast plakietki, która zjadała nazwę drugiej drużyny.
- **Przebieg meczu po stronie drużyny (2026-11-27):** w `MeczClient.tsx` każde zdarzenie stoi
  w siatce lewo / minuta / prawo: gol i samobój po stronie drużyny, która dostała bramkę,
  kartka po stronie ukaranej. Po lewej ikona, potem strzelec; po prawej strzelec, a ikona na
  końcu. Bez strzelca: sama nazwa zdarzenia („Gol”). Nazwy drużyny w wierszu nie ma.
- **Wiersz meczu do rozegrania w „Prowadź” (2026-11-27):** `WierszMeczu` w
  `CentrumTurnieju.tsx`: „M15 · Gr. A” małym drukiem nad godziną, nazwy drużyn mniejszą
  czcionką w dwóch równych połówkach (siatka `1fr auto 1fr`), każda ucinana osobno, więc
  zawsze widać początek obu drużyn (wcześniej druga ginęła jako „Mł…”).
- **Opuszczenie drużyny turniejowej (2026-11-27, migracja `191`):** ekran drużyny
  (`DruzynaClient.tsx`) pod listą zawodników ma „Opuść drużynę” dla zalogowanego, który jest
  w składzie (do zakończenia turnieju). Okno potwierdzenia mówi, że wróci się tylko linkiem
  albo prośbą, a kapitanowi dodatkowo, że drużyna zostanie bez kapitana. `opuscDruzyne()`
  w `lib/turniejDruzyny.ts` woła `opusc_druzyne()`.
- **Pasek układu na ekranie turnieju na telefonie (2026-11-27):** sterowanie układem
  w `EkranClient.tsx` ma pismo co najmniej 12 px i łamie się w kilka rzędów; wcześniej
  dziedziczyło skalę sceny 16:9 i na telefonie przyciski miały ok. 45×11 px, więc wybór
  „Pokaz na zmianę” trafiał obok.
- **Kody QR zamiast linków (2026-11-27):** `components/turnieje/OknoKoduQr.tsx` pokazuje duży
  kod QR tego samego adresu co wiadomość. Organizator: „Kod QR” przy „Wyślij link dla
  kapitana” na ekranie drużyny bez kapitana i „QR” przy każdej drużynie w Edytuj → Drużyny →
  Linki dla kapitanów (`/k/<kod>`, kapitan skanuje i przejmuje drużynę, działa raz). Kapitan
  i organizator: „Kod QR” obok „Udostępnij” i „Kopiuj” na ekranie drużyny (`/t/<kod>`, zawodnik
  skanuje i dołącza do składu).
- **Ekran drużyny: lista zawodników nad zapraszaniem (2026-11-27):** w `DruzynaClient.tsx` karta
  „Zawodnicy” ma na dole zapraszanie: trzy przyciski Udostępnij / Kopiuj / Kod QR zamiast
  widocznego adresu, „Zaproś z ekipy” na razie schowane, a pod nimi link kapitana. Licznik
  „Skład: X z Y” z paskiem usunięty: nie dążymy do wypełnienia składu, limit to tylko granica.
- **Szybsze przejścia po turnieju (2026-11-27):** linki na listach turnieju (drużyny, mecze,
  terminarz, panel) mają `prefetch={false}`. Wcześniej każde wejście w zakładkę pobierało
  z wyprzedzeniem stronę każdej widocznej drużyny i meczu (np. 12 żądań do serwera przy
  „Prowadź”), a kliknięcie czekało w kolejce za nimi. Zakładki w `RamkaTurnieju` pobierają
  z wyprzedzeniem dalej. W `WierszMeczu` (Prowadź) dwukropek między drużynami stoi pośrodku
  (pierwsza drużyna wyrównana do prawej), a „Start” ma też pierwszy mecz z listy.
- **Podgląd linków drużyny, kapitana i zaproszenia (2026-11-27):** `/t/[kod]`, `/k/[kod]`
  i `/o/[kod]` mają serwerowe `page.tsx` z `generateMetadata` (`metadataLinkuTurnieju()`
  w `turnieje/[id]/turniejMeta.ts`): tytuł „Dołącz do drużyny X · turniej”, opis i obrazek
  turnieju (`/turnieje/[id]/opengraph-image`), `noindex`. Wcześniej WhatsApp i poczta
  pokazywały ogólną kartę Bojo. Strona to `LinkClient.tsx` obok.
- **Okno potwierdzenia na iOS (2026-11-27):** pole „Wpisz …, żeby potwierdzić” w
  `OknoPotwierdzenia.tsx` ma 16 px (bez przybliżania strony przez Safari) i po zejściu z pola
  wraca widokiem na miejsce, bo przy `<body>` na `position: fixed` klawiatura zostawiała
  przesunięty widok i dotknięcia trafiały obok przycisków („nie da się wyjść”). Esc zamyka okno.
  Prośba kapitana o wycofanie drużyny (`DruzynaClient.tsx`) też wymaga wpisania nazwy drużyny,
  jak wycofanie przez organizatora.
- **Ekran turnieju: „Kolejne przerwy” osobno (2026-11-28):** w `EkranClient.tsx` przerwy, które
  wypadają po ostatnim pokazanym meczu w „Kolejne mecze”, stoją pod osobnym nagłówkiem „Kolejne
  przerwy” (wcześniej doklejone pod meczami czytały się jak „zaraz po nich”); lista meczów skraca
  się o tyle, żeby sekcja się zmieściła (co najmniej dwa mecze). Przerwa między pokazanymi meczami
  zostaje na swoim miejscu.
- **Moja drużyna i grupa pierwsze (2026-11-28):** na stronie turnieju zalogowany, który gra
  w drużynie, widzi w zakładce Drużyny swoją grupę jako pierwszą i swoją drużynę na górze tej
  grupy; w tabelach jego grupa stoi pierwsza (wiersze tabeli zostają po miejscach).
  `najpierwMoje()` w `lib/turniejTabela.ts`, użyte w `TurniejClient.tsx`.
- **Resetuj mecz (2026-11-28, migracja `197`):** na stronie meczu dla prowadzącego, w trakcie
  i po meczu (także walkower), „Resetuj mecz (od nowa, 0:0)” pod „Popraw wynik”. Okno
  potwierdzenia, potem `resetujMecz()` (`lib/turniejMecze.ts`): gole, kartki, wynik i zegar
  znikają, mecz wraca do „do rozegrania” i odpala się od nowa.
- **Zaproszenie mailem do prowadzenia turnieju (2026-11-27, migracja `192`):** w Ustawienia →
  „Współorganizatorzy” jedno pole e-mail i dwa przyciski: „Wyślij zaproszenie” (`zaprosOsobeMailem()`
  w `lib/turnieje.ts`, Bojo wysyła przez Resend maila z przyciskiem „Dołącz jako współorganizator” albo
  „Dołącz do wpisywania wyników” prowadzącym na `/o/<kod>`, także do kogoś bez konta) i „Dodaj od razu” (gdy
  adres ma już konto, jak wcześniej). „Zaproś linkiem” zostaje dla kogoś, czyjego e-maila nie
  znamy. Treść maila: powód `zaproszenie_do_turnieju` w `supabase/functions/powiadom-goscia/tresc.ts`.
- **Terminarz z PDF wgrany skryptem (2026-11-27):** `supabase/zadania/turniej-marysi-terminarz-28-11.sql`
  (SQL Editor: część A podgląd, B zapis, C kontrola) ustawia turniej „Gramy dla Marysi!” na
  2 grupy, 36 meczów grupowych, mecz o 3. miejsce, finał i dwie przerwy; podstawia tożsamość
  organizatora, bo `trg_pilnuj_wlasnej_druzyny` po cichu cofa zmiany grup i statusów.
- **Pływający pasek „Twój mecz też w Bojo?” na stronie turnieju (2026-12-05):**
  `PasekZorganizujMecz.tsx`, treść w `TURNIEJ_PASEK` (`content/turniejWiecej.ts`). Gość
  i gracz widzą na dole każdej zakładki turnieju poza „Więcej” ciemny pasek z przyciskiem
  „Zorganizuj” (`/wydarzenia/nowe`); zarządzający (`uprawnienia.mozeEdytowac`) go nie widzą.
  Stoi nad dolną nawigacją (`--dol-bezpieczny`), nie pokazuje się, dopóki na dole jest
  baner cookies, i dokłada pod treścią odstęp swojej wysokości. Krzyżyk chowa go do końca
  dnia, wspólnie dla wszystkich turniejów (`localStorage`). Test:
  `turniej-pasek-zorganizuj.klikalnosc.spec.ts`.
- **Pasek „trwa turniej” i „Znajdź swoją drużynę” (2026-11-28, migracja `199`):**
  wyświetla go `BanerTurniejuNaZywo.tsx` na „/” i `/moje-gry` (zalogowany trafia na
  `/moje-gry` z `/`). **Od 2026-12-05 stoi NAD nagłówkiem, w przepływie strony**, nie
  w przyklejonym nagłówku: po przewinięciu odjeżdża, przykleja się sam nagłówek. Nagłówek
  `fixed` nad hero landingu odsuwa się o widoczną część banera (`onWysokosc` → `top`
  w `Header.tsx`). Układ w trzech rzędach: górny (12 px) z kropką i stanem („Dziś · na
  żywo”, „Na żywo · Orły 2:1 Sokoły”, „Twój mecz 14:20 · Boisko 2”, „Dziś · start 10:00”,
  przy kilku turniejach „Dziś · 1 z 3”), linkiem „Wszystkie turnieje →” (`/turnieje`,
  przy kilku „Wszystkie →”) i krzyżykiem; pełna nazwa na dwie linie (`line-clamp-2`);
  przyciski 50/50 „Wyniki i tabela” i „Twoja drużyna”, zamienione miejscami u zawodnika
  z drużyną. Od 768 px nazwa i przyciski stoją w jednym wierszu (przyciski po prawej,
  stała szerokość). Kilka turniejów: przewijanie poziome (`scroll-snap`) i klikalne kropki.
  Treść kart: `kartyPaska()` w `lib/pasekTurnieju.ts`. Krzyżyk chowa cały baner na dziś
  (wszystkie pokazane turnieje); nowy turniej pokaże go znowu. Opis sprzed 2026-12-05
  (jeden turniej i „+N inne”) poniżej jest historyczny. Dwa równolegle zbudowane paski
  (ten i baner z #512) scalone w jeden 2026-11-30. Pokazywany WSZYSTKIM, niezależnie
  od flagi `SHOW_TURNIEJE` (decyzja właściciela). Dane z `pasek_turniejow()`:
  publiczne turnieje (bez prób `[TURNIEJ-TEST]`) `trwa` oraz `zapisy`/`zamkniete_zapisy` z `data_startu` = dziś
  w Polsce, do tego turniej „na link”, w którym wołający gra; kolejność: mój, trwające,
  dzisiejsze. Pasek pokazuje pierwszy i „+N inne” (`trescPaska()`, `lib/pasekTurnieju.ts`),
  krzyżyk ukrywa turniej na dziś (`localStorage`). Zawodnik widzi swoją drużynę i najbliższy
  mecz (godzina w czasie polskim, boisko, rywal) i link do ekranu drużyny; reszta widzi
  wynik na żywo i „Grasz w turnieju? Znajdź swoją drużynę” → `/turnieje/[id]/jestem`
  (`JestemClient.tsx`): lista drużyn (publiczna), logowanie z powrotem na `?druzyna=`,
  wolne wpisy składu z „To ja”, „Nie ma mnie na liście” (prośba `dolaczenie`) i przy
  drużynie bez kapitana „Jestem kapitanem” (prośba `kapitan`). Kto już gra, dostaje
  „Przejdź do drużyny”.
  **„To ja” bez zatwierdzenia:** `przejmij_wpis_zawodnika()` przypina wolny wpis od razu
  (także na ekranie drużyny, `DruzynaClient.tsx`, z oknem potwierdzenia), zmienia WYŁĄCZNIE
  `user_id`, nie daje kapitanatu (ten wynika tylko z `turniej_druzyny.kapitan_id`), zostawia
  ślad w `turniej_prosby` (`to_ja`, od razu `przyjeta`) i wysyła kapitanowi (bez kapitana
  organizatorowi) informację `turniej_to_ja`. Bezpiecznik: „Odepnij konto” przy zawodniku
  z kontem dla kapitana i organizatora (`odlacz_konto_zawodnika()`; kapitana odpina tylko
  organizator). Polityka „Przypisz sie do wolnego wpisu” (`145`) usunięta: pozwalała
  zmienić dowolną kolumnę wolnego wpisu, także `druzyna_id`.
- **Prośby gracza do drużyny (2026-11-25, migracja `186`):** ekran drużyny
  (`DruzynaClient.tsx`) dla zalogowanego, który nie gra w żadnej drużynie turnieju i nie
  prowadzi składu: „To ja” przy wpisie bez konta, „Poproś o dołączenie” (wyłączone przy
  pełnym składzie), a przy drużynie bez kapitana „Chcę być kapitanem” (też dla grającego
  w tej drużynie). Czekająca prośba pokazuje się jako „czeka” / zdanie zamiast przycisku
  (`getMojeProsby()`). Kapitan i organizator: karta `ProsbyDoRozpatrzenia` na górze każdej
  zakładki strony turnieju i na ekranie drużyny, „Przyjmij” / „Odrzuć”
  (`rozpatrzProsbe()`). Powiadomienie `turniej_prosba_do_druzyny` (niebieskie,
  `WYMAGA_AKCJI`, gaśnie, gdy prośba rozpatrzona) prowadzi na `/turnieje/[id]?tab=info`;
  `turniej_prosba_rozpatrzona` dla gracza.
- **Link drużyny i wyróżnienie mojej drużyny (2026-11-25):** `/t/[kod]` po zalogowaniu
  pokazuje „Jesteś zalogowany jako …”, „Kapitan już Cię wpisał? Wybierz siebie” („To ja: …”),
  przycisk „Dołącz jako {imię}”, „Dołącz pod innym imieniem” i „Zaloguj się innym kontem”.
  Cel powrotu po logowaniu (`lib/powrotPoLogowaniu.ts`) leży w `localStorage`, nie
  `sessionStorage`: link z maila i Google z przeglądarki WhatsAppa otwierają nową kartę;
  `/auth/callback` bez `?next=` bierze zapamiętany cel zamiast `/moje-gry`.
  **Od 2026-11-28** link `/k/…` i `/t/…` jest zapamiętany od wejścia na stronę
  (`pilnujPowrotu()`), nie od kliknięcia „Zaloguj się”, a zalogowany, który do niego doszedł,
  zdejmuje wpis. Zapamiętany cel odbierają: `/auth/callback`, `/logowanie` (gdy brak
  `?next=`) i `HomeSwitch` na „/” przed skokiem na `/moje-gry`. Dawna siatka w `lib/auth.tsx`
  (SIGNED_IN na „/”) przegrywała wyścig z `HomeSwitch` i kapitan z kodu QR lądował na Moich
  meczach. Przycisk logowania na `/k/…` i `/t/…` (`adresRejestracjiZLinku()`) otwiera tryb
  zakładania konta (`mode=rejestracja`, `powod=kapitan|druzyna`); rejestracja na zajęty
  adres podpowiada „Masz już konto? Zaloguj się na ten adres” (`BLAD_KONTO_ISTNIEJE`). Drużyna
  zalogowanego jest wyróżniona bez napisu: wiersz meczu (`WierszMeczu`, `mojaDruzynaId`) tło
  i obwódka w kolorze marki, karta drużyny (`wMojejDruzynie`) obwódka i tło, wiersz tabeli
  (`TabelaGrupy`) obwódka; nazwa pogrubiona w kolorze marki. Karta w „Twoich turniejach”
  podaje „Grasz w: {drużyna}”; próbę widzi tam zawodnik, który dołączył do jej drużyny.
- **Tablica na telewizor, link kapitana, zdjęcie gracza (2026-11-30, bez migracji):** na
  tablicy (`/turnieje/[id]/ekran`) przycisk „📺 Na telewizor” w pasku sterowania otwiera
  `OknoNaTelewizor`: w Chrome „Znajdź telewizor i przesyłaj” (`PresentationRequest`, systemowe
  okno przesyłania na Chromecast/Android TV w tej samej sieci WiFi; w innych przeglądarkach
  przycisku nie ma, bo strona nie umie sama przeszukać sieci), krótki adres `bojo.pl/tv`
  do wpisania pilotem i HDMI z laptopa. Trasa `/tv` (`app/tv/TvClient.tsx`, poza indeksem
  i w `DISALLOW`) listuje publiczne turnieje trwające albo grane dziś, dużymi polami do
  wyboru pilotem. Link kapitana (`/k/[kod]`): jedno zdanie „Zostajesz kapitanem tej
  drużyny.”, obowiązki pod „Co robi kapitan?”, przycisk 56 px; gdy organizator wpisał skład,
  najpierw „Jesteś na liście? Dotknij swojego imienia”, a „Nie ma mnie: przejmij jako …”
  niżej (inaczej kapitan lądował w składzie dwa razy). Profil gracza (`/gracz/[id]`):
  dotknięcie zdjęcia otwiera je na cały ekran (`PodgladZdjecia`, awatar Google w wersji
  800 px przez `duzaWersjaZdjecia()`).
- **Wyróżnienia i baner turnieju (2026-11-30, migracja `197`):** w podsumowaniu zakończonego
  turnieju (karta podium w `TurniejClient.tsx`) król strzelców ma drużynę w nawiasie
  (`imieZDruzyna()` w `lib/turniejPodium.ts`), a organizator wskazuje „Najlepszego gracza”
  (`turnieje.mvp_zawodnik_id`, kolumna z `145`, dotąd nieużywana) i „Najlepszego bramkarza”
  (`turnieje.bramkarz_zawodnik_id`) z listy zawodników (`ustawWyroznieniaTurnieju()`). Oba
  trafiają do „Udostępnij wyniki” (`tekstPodium()`). Imiona widzi zalogowany (składów
  niezalogowany nie czyta). Pasek turnieju w nagłówku (`BanerTurniejuNaZywo`, prop
  `banerTurnieju` w `Header`) stoi na „/” i `/moje-gry`; od migracji `199` bierze dane
  i treść z `pasek_turniejow()` (patrz „Pasek »trwa turniej« i »Znajdź swoją drużynę«”
  wyżej), a „Grasz? Twoja drużyna” prowadzi na `/turnieje/[id]/jestem`. Tablica „Pełny widok” ma
  w rotacji widok „Twoje mecze”: kod QR, trzy kroki logowania podświetlane po kolei
  i `BOJO_W_JEDNYM_ZDANIU` (`content/oBojo.ts`), to samo zdanie stoi w stopce strony.
- **Bieżący etap na górze, strzelcy na górze, remis króla strzelców (2026-12-14, migracja
  `213`, uwagi po XIV Mikołajkowym Turnieju):** zakładka tabel (`TurniejClient.tsx`) układa
  etapy kolejnością z `kolejnoscEtapow()` (`lib/turniejTabela.ts`): dopóki trwają grupy,
  naturalnie; po komplecie wyników w grupach na górę idzie grupa półfinałowa/finałowa albo
  drabinka, a rozegrane grupy spadają na koniec (od najświeższego etapu). Ta sama kolejność
  w bocznej kolumnie tabel na zakładce Mecze (od `lg`). Klasyfikacja strzelców stoi na górze
  zakładki tabel i w bocznej kolumnie (`components/turnieje/LiderzyStrzelcow.tsx`: pierwsza
  trójka, „Pokaż wszystkich”); pełna lista pod terminarzem zostaje. Król strzelców liczy
  `krolStrzelcow()` (`lib/turniejStatystyki.ts`): przy remisie goli na czele organizator
  wskazuje jednego zawodnika z opcjonalnym dopiskiem „dlaczego on”
  (`RozstrzygnijKrolaStrzelcow.tsx` w „Zmień wyróżnienia”, kolumny
  `turnieje.krol_strzelcow_zawodnik_id` i `krol_strzelcow_uzasadnienie`); bez wskazania
  podium i „Udostępnij wyniki” pokazują „Królowie strzelców (ex aequo)”. Wskazanie przestaje
  działać, gdy zawodnik już nie prowadzi. Wcześniej remis rozstrzygała liczba meczów i alfabet.
- **Prowadzący mecze (2026-11-25, migracja `185`):** Ustawienia → „Współorganizatorzy”:
  organizator albo współorganizator dodaje po e-mailu współorganizatora albo prowadzącego mecze (od `210`)
  (`dodajOsobeTurnieju()`, przełącznik roli, domyślnie prowadzący). Prowadzący wchodzi
  przyciskiem „Prowadź mecze” na stronie turnieju i widzi w panelu tylko Terminarz
  (`tylkoProwadzi` w `PanelClient.tsx`): centrum dowodzenia, listę meczów, start, zegar,
  gole, kartki, wynik i poprawkę wyniku. Bez stanu turnieju (start/próba/koniec),
  generowania, zmiany godzin, przerw, Drużyn i Ustawień. Na „Moje mecze” rola „Prowadzisz mecze”.
  **Od 2026-11-30 (migracja `197`)** prowadzący DOPISUJE zawodnika na ekranie drużyny
  (`czy_prowadzi_w_turnieju()`, `dopisz_zawodnika_do_druzyny()`, `dopiszZawodnikaDoDruzyny()`
  w `lib/turniejDruzyny.ts`). Tylko dopisanie: usuwanie, kapitan i zaproszenia zostają przy
  kapitanie i zarządzających. Pole „Dopisz” wszyscy wywołują tą samą funkcją.
- **Turnieje na koncie i obserwowanie (2026-11-22, migracja `184`):** `/moje-gry` ma sekcję
  „Twoje turnieje” (`MojeTurniejeSekcja.tsx`): karty turniejów, w których użytkownik gra,
  organizuje, współorganizuje albo obserwuje (`getMojeTurniejeZRola()`), z podpisem roli; bez
  prób, odwołanych i zakończonych ponad 3 dni temu (`turniejeNaMojeMecze()`), szkic tylko dla
  organizatora. Od 2026-11-28 same karty, bez nagłówka „Twoje turnieje” (rola stoi na karcie),
  a „🏆 Wszystkie turnieje” pod nimi tylko wtedy, gdy jest jakiś inny publiczny turniej
  (`getTurniejePubliczne()`); bez moich turniejów zostaje wejście „🏆 Turnieje”. **Od
  2026-12-05 sekcja stoi POD meczami i pokazuje JEDNĄ kartę** (`turniejNaMojeMecze()`:
  najbliższy od dziś, a gdy wszystkie już były, najświeższy zakończony). Powód: organizator
  trzech turniejów miał trzy duże karty nad meczami. Tego samego dnia zniknęły odnośnik
  „🏆 Więcej turniejów” i zakładki (pozostałe turnieje są pod „Turnieje” w dolnej nawigacji,
  patrz „Układ `/moje-gry`”). Na zakładce Info turnieju „Obserwuj turniej”
  / „Obserwujesz turniej” (`obserwujTurniej()`) dla każdego, kto nie gra i nie prowadzi;
  niezalogowany idzie przez `/logowanie?next=`. Karta `/turnieje` „Biorę udział” nazywa się
  teraz „Moje” i obejmuje obserwowane. Wspólna karta: `components/turnieje/KartaTurnieju.tsx`.
- Widoki turniejowe (`/turnieje/**`, `/t/[kod]`, `/k/[kod]`) mają `Header showMobileWordmark`:
  zalogowany na telefonie widzi napis „bojo” w pasku (wcześniej pusty slot bez logo).
- Zadania przed przekazaniem turnieju: `supabase/zadania/turnieje-usun-poza-marysia.sql`
  (usuwa wszystkie turnieje poza `e9a3763f…`) i `supabase/zadania/turniej-marysi-wyzeruj-wyniki.sql`
  (mecze z powrotem „zaplanowane”, bez zdarzeń; drużyny, terminarz i przerwy zostają).
- **Samobój pod golem (2026-11-21):** w konsoli meczu „GOL” drużyny X otwiera skład X,
  a na dole arkusza obok „Zapisz bez strzelca” jest „Samobój”: otwiera skład rywala („Kto
  strzelił samobója?”), zdarzenie `samobojczy` dostaje drużynę strzelającego, wynik liczy
  się drużynie X (wyzwalacz z `147`). Osobny przycisk „Samobójczy” przy kartkach zniknął.
  Pominięcie strzelca: „Zapisz bez strzelca” (kartki: „Zapisz bez nazwiska”), bez „Nie wiem kto”.
  Przycisk „Samobój” jest delikatnie czerwony (`akcjaDodatkowa.czerwona`, 2026-11-28).
  Ten sam „Samobój” jest przy zmianie już wpisanego gola (dotknięcie w „Przebiegu”, migracja `195`,
  `zamienGolSamoboj()`), a przy samobóju „To nie samobój”; wynik się nie zmienia.
- **Bez „bez goli” i „Jeszcze nikt nie strzelił” (2026-11-21):** rozwinięty wiersz wyniku
  pokazuje wyłącznie wpisanych strzelców (gol bez strzelca jest pomijany), a sekcja
  „Statystyki graczy” na zakładce Mecze pojawia się dopiero, gdy ktoś wpisał strzelca albo
  zawodnika meczu.
- **Remis w tabeli (2026-11-21, migracja `179`):** drużyny z tymi samymi punktami, różnicą
  i bramkami zdobytymi mają w tabeli ten sam numer miejsca (`miejscaWTabeli()`) z dopiskiem pod
  tabelą, a podium z tabeli (liga, grupa finałowa) daje im ten sam medal z „ex aequo”
  (`podiumZTabeli()`, też w tekście udostępnienia). Panel → Drużyny → „Remis w tabeli”: karta
  przy grupie z remisem; organizator przestawia drużyny strzałkami i dopisuje komentarz
  pokazywany pod tabelą (`ustawKolejnoscGrupy()`, `ustawKomentarzGrupy()`). Kolejność bije
  liczoną także w bazie, więc grupa finałowa i drabinka dostają drużyny w tej kolejności.
  Wspólne liczenie tabel: `tabeleGrupTurnieju()` w `lib/turniejTabela.ts`. Liga bez grup nie ma
  gdzie zapisać kolejności (brak wiersza w `turniej_grupy`).
- **Tabele: „Wyniki i terminarz” pod tabelą grupy (2026-11-21):** rozwijana lista pod każdą
  tabelą grupy (poza grupą finałową) ma dziś rozegrane I najbliższe mecze grupy, po godzinie
  (`porownajTermin`); wcześniej „Pokaż wyniki (N)” pokazywało tylko rozegrane.
- **Karta meczu w dwóch wierszach (2026-11-21):** górny wiersz `KartaMeczu`: po lewej numer,
  grupa albo faza i boisko z pinezką, po prawej dzień i godzina na zielonej plakietce; pod
  spodem tylko drużyny. Osobny wiersz z terminem i boiskiem pod drużynami zniknął. „Na żywo”,
  „Walkower”, „Odwołany” i „Wolny los” zastępują godzinę w prawym rogu.
- **Kolejne mecze obok meczu (2026-11-28):** na stronie meczu przed meczem i w trakcie od `lg`
  stoi po prawej wąska lista „Kolejne mecze” (do 8: najpierw inne mecze na żywo, potem
  zaplanowane po godzinie), odświeżana co 20 s. Na telefonie jej nie ma; główna kolumna meczu
  ma tę samą szerokość co wcześniej (`MeczClient.tsx`).
- **Szybsze wczytywanie strony turnieju (2026-11-28):** `TurniejClient` pobiera w dwóch etapach.
  Razem z turniejem (równolegle): drużyny bez składów, mecze, grupy, moje uprawnienia i moja
  drużyna; strona rysuje się od razu. W tle: składy (podmieniają lekką listę drużyn), zdarzenia
  (strzelcy), boiska, przerwy, ogłoszenia, galeria, sponsorzy, BLIK i nazwa organizatora.
  Wcześniej strona czekała na jedenaście zapytań naraz, po osobnym zapytaniu o turniej.
- **Klikalne drużyny w tabeli (2026-11-28):** na stronie turnieju nazwa drużyny w tabeli grupy
  (`TabelaGrupy.tsx`, prop `hrefDruzyny`) prowadzi na ekran drużyny; ekran na halę zostaje bez
  odnośników.
- **„Prowadź”: kolejne mecze obok meczu w toku (2026-11-28):** od `lg` `CentrumTurnieju.tsx`
  stawia kartę „Teraz” po lewej i „Następne do rozegrania” po prawej; rozegrane i faza końcowa
  pod spodem na całą szerokość. Na telefonie kolejność bez zmian.
- **Strzelec po fakcie i dopisanie zawodnika (2026-11-28, migracja `194`):** prowadzący dotyka
  gola albo kartki w „Przebiegu meczu” (trwający i rozegrany mecz) i wybiera zawodnika albo „Bez
  strzelca” (`ustawStrzelca()`); wynik się nie zmienia. W arkuszu składu (nowy gol i zmiana) jest
  pole „Nie ma na liście? Wpisz imię” + „Dopisz”: zawodnik trafia do składu i od razu jest
  wybrany (`dopiszZawodnikaWMeczu()`, `ArkuszSkladu` prop `onDopisz`).
- **Ekran na halę z marginesem (2026-11-28):** scena 16:9 w `ekran/EkranClient.tsx` zajmuje
  94% okna (`SZEROKOSC_SCENY`), nie 100%: telewizory i rzutniki obcinają krawędzie obrazu
  (overscan), a treść przy samej krawędzi znikała. Pismo skaluje się razem ze sceną.
- **Bez „0 zawodników” (2026-11-28):** karta drużyny na stronie turnieju (`KartaDruzyny.tsx`)
  pokazuje liczbę zawodników pod nazwą tylko, gdy skład nie jest pusty; po rozwinięciu jest
  wiersz „Skład” z liczbą albo „Nikt jeszcze nie został dodany.” W panelu (Drużyny) przy pustym
  składzie zostaje samo „bez kapitana”.
- **Każdy mecz jednym wierszem (2026-11-21):** na zakładkach Mecze i Tabele mecz przyszły,
  trwający i rozegrany ma ten sam wiersz `components/turnieje/WierszMeczu.tsx`: znacznik grupy
  albo fazy (`znacznikFazy()`), mała data („28.11”, „Dziś”) nad większą godziną, drużyny
  (ucinane wielokropkiem), wynik albo „vs”, boisko tylko przy kilku boiskach. Trwający mecz
  zamiast godziny ma „● żywo”. Cały wiersz prowadzi na stronę meczu; strzelcy i przebieg są
  tam. Zastąpił rozwijany `WierszWyniku` i trzywierszową kartę na stronie turnieju
  (`KartaMeczu` zostaje w panelu i drabince).
- **Strona meczu i ekran drużyny: wstecz na turniej (2026-11-21).** „‹ Mecze” / „‹ Drużyny”
  w ramce turnieju prowadzi zawsze na stronę turnieju (`?tab=mecze` / `?tab=druzyny`);
  od 2026-11-25 pasek zakładek to wspólna `RamkaTurnieju` (niżej), podpisy z
  `etykietaZakladkiTurnieju()`.
  Świadomy wyjątek od zasady `useWstecz()` z AGENTS.md: decyzja właściciela, bo z panelu
  albo z powiadomienia „wstecz” prowadziło nie tam, gdzie czytający chciał wrócić.
- Jednorazowe zadanie `supabase/zadania/turniej-marysi-organizator.sql`: organizator,
  kapitan z drugiego konta i regulamin turnieju pokazowego do testu wpisywania wyników.

**Poprawki po audycie kopii (2026-11-18, bez migracji):**
- F1: przerwa pokazuje się, gdy odstęp przekracza slot o więcej niż 2 min (było 5),
  więc widać też odpoczynek 16:22–16:27.
- F2/F3: Info przy `grupy_finalowa` mówi o grupie finałowej, nie o karnych w fazie
  pucharowej; legenda tabel „awansuje do grupy finałowej” (`opisAwansu(…, 'grupa_finalowa')`);
  karta i nagłówek meczu „Grupa A” / „Grupa finałowa F” (`etykietaFazyMeczu()`); zakładka
  „Tabele” zamiast „Tabela i drabinka” przy lidze i grupie finałowej.
- F4: nazwy drużyn na kartach meczów i w tabelach w dwóch liniach zamiast wielokropka.
- F5: pulpit przy komplecie wyników mówi „Wszystkie mecze rozegrane” z linkiem do podium;
  zakończony turniej ma własną kartę zamiast listy przygotowań.
- F6: „Następny na tej arenie” (dziś „Następny na tym boisku”) to pierwszy mecz PO bieżącym w terminarzu; gdy takiego
  nie ma, karta mówi „Najwcześniejszy mecz bez wyniku”.
- F7: mecz z jedną znaną drużyną mówi, na kogo czeka („Czekamy na: Zwycięzca B”).
- F8: „Popraw wynik” sprawdza mecze zależne przed oknem potwierdzenia i od razu mówi,
  który mecz blokuje poprawkę.

### Poprawki po audycie 7 (2026-11-11, migracja `174`)

Raport → [turnieje-plan-po-audycie-5.md](./turnieje-plan-po-audycie-5.md), sekcja 5a.

- **Godziny meczów w czasie polskim.** `zaplanowany_at` jest chwilą w UTC; karty meczów,
  strona meczu, pulpit i nagłówek turnieju wycinały z niej godzinę wprost, więc mecz o 10:00
  w Warszawie pokazywał się jako 09:00. Dziś jedna droga: `chwilaWPolsce()` /
  `etykietaTerminuMeczu()`. Generator terminarza liczy start przez
  `instantZCzasuPolskiego()`, niezależnie od strefy urządzenia. Powiadomienie o następnym
  meczu też w czasie polskim (`174`).
- **Start a pierwszy mecz.** Gdy godzina startu w ustawieniach nie zgadza się z pierwszym
  meczem terminarza, pulpit pokazuje ostrzeżenie z akcjami „Ustaw start na …” i „Ułóż
  terminarz od …”.
- **Zapisy po terminie** mówią wszędzie „Zapisy zamknięte” (szary), plakat pokazuje
  „14 drużyn z 15” zamiast „Zostało 1 miejsce”.
- **Baner cookies rezerwuje miejsce** (`--cookie-h`, `CookieBanner.tsx`, `globals.css`):
  ostatni przycisk formularza nie leży pod banerem i dolnym menu. Pilnuje
  `e2e/kreator-turnieju-nad-cookies.klikalnosc.spec.ts`.
- **Powrót z linku drużyny**: kto już jest w składzie, widzi „Jesteś w drużynie …”
  i „Przejdź do swojej drużyny”, bez listy imion.
- **Ekran drużyny zaczyna się od „Następny mecz”** (albo „Gracie teraz”); pełna lista pod
  nazwą „Wszystkie nasze mecze”.
- **Strona turnieju**: nazwa w nagłówku w dwóch liniach zamiast ucięcia; okładka i pełne
  ogłoszenia tylko na Info, na pozostałych zakładkach jeden wiersz „Ogłoszenia (N)”.
- **Jeden komunikat sukcesu naraz** (`lib/toast.tsx`): kolejny zastępuje poprzedni, błędy
  zostają dłużej.
- **Konsola meczu**: przed startem „vs” zamiast „0:0” i termin obok boiska; „Samobójczy”
  zamiast „sam.”, kafelek czerwonej kartki na neutralnym tle, przyciski setów 44 px.
- **Próba** na neutralnym szarym tle (nie bursztyn). „Losuj ponownie” znika po pierwszym
  rozegranym meczu.

### Uproszczenie modułu przed turniejem w Luboniu (2026-11-08, migracje `171`–`173`)

Decyzje właściciela po turnieju pokazowym („Gramy dla Marysi”), plan →
[turnieje-poprawki-lubon.md](./turnieje-poprawki-lubon.md).

**Wycięte z kreatora i strony:** data końca, minimum drużyn, minimalny skład (kolumny
zostają w bazie; kreator wysyła `min_zawodnikow = 1`, żeby CHECK `min <= max` nie odrzucał
małego składu). Licznik składu na ekranie drużyny liczy do maksimum („5 z 12”, „Wolne
miejsca: 7”). Szacunek czasu w kreatorze to jedna linijka pod formularzem.

**Zasady gry** (`components/turnieje/ZasadyGry.tsx`), w kreatorze i w panelu → Ustawienia:
czas meczu (w „grupy + puchar” osobno dla grup i pucharu, `221`), przerwa, punkty za wygraną i remis (liga, grupy), ile drużyn wychodzi z grupy
(grupy → puchar), mecz o 3. miejsce (puchar). Kreator pyta też o liczbę boisk i zakłada je
od razu. Wcześniej kreator wpisywał 15 + 5 min na sztywno, a reszta szła z wartości
domyślnych bazy bez żadnego pola.

**Panel: jedna rola, organizator.** Zakładka „Ludzie” zniknęła (uprawnienia w
`turniej_osoby` zostają w bazie). Zniknęły też „Zobacz turniej oczami kapitana” i „Przesuń
od meczu”: godziny w terminarzu są orientacyjne i niczego nie uruchamiają. Ustawienia
edytują teraz datę i godzinę startu, miejsce, liczbę drużyn i zawodników, wpisowe, format
(przed pierwszym terminarzem) i widoczność. **Każdy zapis kończy się komunikatem
„Zapisano” albo błędem** (`zapiszUstawienie()`), wcześniej pola zapisywały się po cichu.
Okładka stoi też na górze strony turnieju, nie tylko jako miniatura na `/turnieje`.

**Kapitan: link tylko dołącza** (migracja `172`). `/t/[kod]` nie ma już „Zostań kapitanem”:
gracz wybiera swoje imię z listy (przejmuje wpis dopisany ręcznie) albo dopisuje się sam.
Kapitana wskazuje organizator przyciskiem „Ustaw kapitanem” przy zawodniku z kontem na
ekranie drużyny (RPC `ustaw_kapitana_druzyny()`; obecny kapitan może tak samo przekazać
funkcję). Gdy drużyna ma kapitana (od 2026-11-28), „Ustaw kapitanem” przy pozostałych jest
schowane za „zmień” przy obecnym kapitanie, a przekazanie pyta o potwierdzenie: zielony
przycisk przy każdym z kontem wyglądał na zadanie do zrobienia. Organizator prowadzi skład każdej drużyny jak kapitan: dopisuje, usuwa, wysyła
link („Wyślij link do drużyny”). W panelu → Drużyny nazwa prowadzi na ekran drużyny,
pod nią „ma kapitana / bez kapitana”, a link kopiuje podpisany przycisk zamiast ikonki
obok krzyżyka usuwania. Błędy techniczne z bazy nie trafiają na ekran
(`czytelnyBladDruzyny()`).

**Grupy i pary.** Po losowaniu każda drużyna ma wybór grupy (przeniesienie bez losowania
od nowa), „Ustaw ręcznie” zakłada grupy bez losowania; po pierwszym rozegranym meczu wybór
jest zablokowany. W podglądzie terminarza pucharu dotknięcie dwóch drużyn pierwszej rundy
zamienia je miejscami (`zamienDruzynyWDrabince()` w `lib/turniejFormat.ts`, wolny los
dostaje nowego zwycięzcę).

**Wynik meczu.** Szybki wynik (PR #462) przyjmuje liczbę wpisaną z klawiatury, nie tylko
`−/+`. **Strzelcy są opcjonalni**: pod wynikiem „Strzelcy (opcjonalnie)” z wyborem
zawodnika na każdego gola; przy zapisie, gdy część goli nie ma strzelca, pada jedno pytanie
„Zapisać wynik bez wszystkich strzelców?”. Ze strzelcami wynik zapisuje się jako gole
w historii meczu (`wpiszWynikZeStrzelcami()`, reszta jako gole bez strzelca), więc tabela
i klasyfikacja zawsze się zgadzają. **Asysty wypadły całkowicie** (konsola nie pyta,
strona nie pokazuje klasyfikacji; kolumna `asysta_zawodnik_id` zostaje w bazie).
**Zawodnik meczu** jest zwiniętą opcją przy zakończeniu meczu, a jego lista na stronie
turnieju pokazuje się dopiero, gdy ktoś go wskazał.

**„Przetestuj” obok „Rozpocznij turniej”** (migracja `173`). RPC
`utworz_probe_turnieju()` robi kopię z tym samym terminarzem, od razu w stanie „trwa”,
tylko z linku, ze składami bez kont (nikt nie dostaje powiadomień). Panel i strona kopii
mają baner „To jest próba”, a „Zakończ próbę i usuń kopię” ją kasuje. Opis kopii zaczyna
się od `[TURNIEJ-TEST]` (`czyTurniejProbny()`), więc sprząta ją też
`supabase/wyczysc-testowe.sql`.

## Pomiar produktowy — co mierzymy i gdzie to czytać

Tabela `analytics_events` (migracja `047`), zapis przez `track()` w
`frontend/src/lib/analytics.ts`, odczyt w `/admin/analityka`. Bez plików cookie
i bez zewnętrznych narzędzi; polityka INSERT dopuszcza `user_id IS NULL`, więc
zdarzenie powstaje też dla niezalogowanych — i wtedy **nie niesie żadnego
identyfikatora**, co opisuje punkt 11 polityki prywatności.

**Ruch z katalogu (od 2026-09-16).** Trzy zdarzenia na stronie obiektu, dołożone po
odczycie Search Console, który pokazał, że 980 z 1000 stron zbierających wyświetlenia
to `/boisko/*` — cały ruch organiczny Bojo wchodzi dziś przez katalog, a strona
obiektu nie emitowała dotąd niczego:

| Zdarzenie | Kiedy | Metadane |
|---|---|---|
| `boisko_otwarte` | wejście na `/boisko/[id]` | `fieldId`, `zrodlo` |
| `boisko_zorganizuj` | kliknięcie „Zorganizuj tutaj" | `fieldId`, `zrodlo` |
| `boisko_pobliskie` | kliknięcie pobliskiego obiektu | `fieldId`, `celId`, `pozycja` |

`zrodlo` liczy `zrodloWejscia()` z `document.referrer`: `wyszukiwarka`, **`model`**,
`wewnetrzne`, `bezposrednie`, `zewnetrzne`. Kategoria `model` (ChatGPT, Perplexity,
Claude, Gemini, Copilot) jest osobno celowo — to jedyny sposób, żeby zmierzyć SKUTEK
warstwy GEO, podczas gdy Załącznik A strategii mierzy ręcznie samą obecność w
odpowiedziach. **Liczba jest dolnym oszacowaniem**: część klientów nie przekazuje
referrera wcale i wpada wtedy w `bezposrednie`.

Kolejność sprawdzania ma znaczenie i jest przypięta testem: `gemini.google.com`
musi wyjść jako `model`, mimo że lista wyszukiwarek zawiera `google.`
(`src/__tests__/zrodloWejscia.test.ts`).

**Odczyt w panelu (od 2026-09-17).** `/admin/analityka` ma sekcję „Ruch na stronach
boisk (7 dni)" z rozbiciem wejść po źródle, licznikami kliknięć i konwersją, a każdy
wiersz logu pokazuje ścieżkę i źródło. Powstało, bo przez pierwszą dobę panel pokazywał
wyłącznie typ zdarzenia — `zrodlo`, jedyny powód istnienia tego pomiaru, dało się
odczytać tylko zapytaniem SQL, a z samego logu nie szło nawet rozstrzygnąć, czy dziewięć
wejść pod rząd to dziewięć odsłon, czy jedna licząca się dziewięć razy.

**Konwersję liczymy WYŁĄCZNIE na ruchu spoza Bojo** (`konwersjaZKatalogu()`): przejście
z mapy Bojo na stronę boiska nie jest pozyskaniem i rozmyłoby jedyną liczbę, dla której
ten pomiar powstał. Przy zerze wejść z zewnątrz funkcja zwraca `null`, nie `0%` — zero
procent czyta się jak zmierzona porażka, a to jest brak danych. Reguły są czystymi
funkcjami w `lib/analytics.ts` (`zrodloZdarzenia`, `rozbicieWgZrodla`,
`konwersjaZKatalogu`), testowanymi w `src/__tests__/odczytPomiaru.test.ts` — w `.tsx`
Vitest ich nie zaimportuje.

**Aktywacja (od 2026-09-21).** Dwie liczby w panelu, nad retencją, liczone na pełnym
oknie 30 dni. Nie wymagały nowych zdarzeń — wymagały zadania pytania:

| Liczba | Funkcja | Co rozstrzyga |
|---|---|---|
| Organizator wrócił po drugi mecz | `powtarzalnoscOrganizatora()` | tezę „organizator przyprowadza 10–14 osób". Kto zrobił jeden mecz i nie wrócił, przyprowadził jednorazową grupę |
| Zapis bez konta → przejęcie wpisu | `konwersjaGoscia()` | czy Bojo rośnie liniowo (narzędzie) czy składanie (sieć) — teza [rewizji](./rewizja-2026-08.md) §2 |

Powstały, bo licznik wolumenu („Mecze utworzone / 7 dni") pokazuje **identyczną
wartość** w dwóch stanach, które są przeciwieństwami: dziesięciu organizatorów po
jednym meczu i jeden z dziesięcioma. Przypina to test
`src/__tests__/aktywacja.test.ts`, porównując oba przypadki o tym samym wolumenie.

Dwa zastrzeżenia stoją **przy liczbach w panelu**, nie w stopce, bo procent bez nich
czyta się jak pomiar całości:

- **Powtarzalność jest zaniżona** — panel podaje funkcji okno 30 dni, więc organizator
  z pierwszym meczem sprzed 40 dni i drugim wczoraj liczy się jako „jeden mecz".
- **Konwersja gościa liczy ZDARZENIA, nie ludzi**, i nie da się tego naprawić w kodzie
  odczytu: `guest_joined` powstaje, gdy nikt nie jest zalogowany, więc wiersz ma
  `user_id = NULL`. Jedna osoba na trzech meczach to trzy zapisy. Iloraz jest trendem
  i rzędem wielkości, nie odsetkiem osób.

`event_type` to zwykły `TEXT` bez ograniczenia, więc nowe zdarzenie nie wymaga
migracji — wymaga za to dopisania etykiety do `TYPE_LABELS` w
`app/admin/analityka/page.tsx`, inaczej panel pokaże surową nazwę.

## Wejścia na strony, turnieje i nowe konta (migracja `214`, 2026-12-15)

Pomiar produktowy wyżej zapisuje AKCJE; ten zapisuje WEJŚCIA na strony, bo po
XIV Mikołajkowym padło pytanie „ile osób oglądało turniej” i odpowiedzi nie było.

**Zapis.** `components/LicznikOdslon.tsx` (w `app/layout.tsx`, w `<Suspense>`) wysyła
jedno wejście na zmianę ścieżki albo `?tab=` do `app/api/odslona/`, a ten woła RPC
`zapisz_odslone()` z IP, przeglądarką i miastem z nagłówków Vercela. Pierwsze wejście
wizyty niesie źródło (`zrodloWejscia()` z `lib/analytics.ts`), host strony odsyłającej
i `?z=` / `utm_source` (`kampaniaZAdresu()`); kolejne przejścia są „wewnętrzne”.
`?z=` jest po odczycie usuwane z paska adresu, żeby skopiowany link nie liczył się
jako skan. Pomijane: `navigator.webdriver` (Playwright), automaty po nagłówku
(`czyAutomat()`), `/admin`, ta sama strona i zakładka u tej samej osoby w ciągu 30 s.

**„Ta sama osoba”.** Bez ciasteczek: baza liczy `gosc` ze skrótu soli dnia, IP
i przeglądarki; sól ginie po dniu. Skutki do pamiętania przy czytaniu liczb:
„Odwiedzający” za kilka dni to suma osób z każdego dnia (jedna osoba w dwa dni liczy
się dwa razy); dwie osoby na jednym Wi-Fi z identyczną przeglądarką mogą zlać się
w jedną; zalogowanych liczymy dokładnie. Konto łączy się z wejściami sprzed
zalogowania tylko w dniu jego założenia (ten sam pseudonim).

**Kody QR.** `<KodQr zrodlo="qr-plakat|qr-ekran|qr-instrukcja|qr-telefon">` dopisuje
`?z=` do linku Bojo (cudzych linków, np. zbiórki, nie rusza). Plakaty wydrukowane przed
2026-12-15 znacznika nie mają i ich skany wpadają w „Bezpośrednio”.

**Odczyt (tylko admin).**
- `/admin/analityka/wejscia` — odwiedzający dzień po dniu, tabela turniejów (osoby,
  spoza Bojo, zalogowani, najlepszy dzień), źródła, strony odsyłające (Facebook
  zbity w jedną pozycję), QR i kampanie, urządzenia, miasta, części Bojo,
  najczęściej oglądane strony, akcje z `analytics_events`. Zakres: dziś/7/30/90 dni.
- `/admin/analityka/turnieje` (od `216`) — lista WSZYSTKICH turniejów i lig z wyszukiwarką,
  także tych bez ani jednego wejścia (tabela na „Wejściach” pokazuje tylko odwiedzane).
- `/admin/analityka/turnieje/[id]` — okno „cały turniej” (14 dni przed startem do dziś;
  do 2026-12-15 kończyło się tydzień po turnieju i dla turniejów sprzed pomiaru dawało zera)
  albo 30/90 dni; dzień po dniu i godziny wybranego dnia, podstrony
  i zakładki, mecze, drużyny, źródła, QR, urządzenia, miasta, drużyny/zawodnicy z kontem
  oraz konta założone po wejściu na turniej.
- **Powiadomienie o nowej grze** (migracja `246`): gdy ktoś spoza zespołu założy mecz, sparing
  albo turniej, każdy administrator dostaje dzwonek i push z linkiem (`admin_nowy_mecz`,
  `admin_nowy_turniej`; push wyłącza się osobno w ustawieniach). Gry administratorów, seedy
  i próby turniejów milczą.
- `/admin/analityka/konta` — każde nowe konto: kiedy, Google czy e-mail, pierwsze
  wejście (turniej, QR, strona odsyłająca, miasto), co zrobiło potem (mecze, turnieje,
  drużyna) i ile dni było aktywne.

Liczy baza (`analityka_przeglad()`, `analityka_turnieju()`, `analityka_konta()`),
etykiety i zakresy dat są w `lib/analitykaRaporty.ts`.

**Turniej w liczbach i raport PDF (migracja `216`, 2026-12-15).** Nad oglądalnością
raport turnieju pokazuje to, co siedzi w danych samego turnieju, więc działa też dla
turniejów sprzed pomiaru wejść (`analityka_turnieju_aktywnosc()`): drużyny (zgłoszone
przez kapitanów / dodane przez organizatora, z kapitanem, regulamin, wpisowe, linki
kapitana, przejęcia z linku), zawodnicy (z kontem, dopisani bez konta, dołączyli z linku,
„To ja”), nowe konta po ogłoszeniu turnieju (zawodnicy, kapitanowie, obserwujący), prośby,
kody QR (skany z plakatu/ekranu/instrukcji/telefonu, kody pokazane w oknie kodów, plakat
i ekran otwarte), mecze (prowadzone na żywo, gole, strzelcy, kartki), obserwujący,
udostępnienia, galeria, sponsorzy. Sekcje opisuje `lib/raportTurnieju.ts`, wspólnie dla
ekranu i PDF. „Kod pokazany” to nowe zdarzenie `turniej_kod_pokazany` (`OknoKodowTurnieju`,
`OknoKoduQr`), a `turniej_udostepniony` niesie od teraz `turniejId`; oba liczą się od
2026-12-15.

Przycisk „Raport PDF” prowadzi na `/turnieje/[id]/raport`: arkusze A4 bez ramki aplikacji
(`jestSciezkaWidgetu()`), sekcje rozkładane na strony przez `rozlozNaStrony()` (dwie
kolumny, długa sekcja dzieli się na „ciąg dalszy”), „Wyślij PDF” podaje plik do arkusza
systemowego telefonu (WhatsApp, poczta; na komputerze pobiera), „Pobierz”, „Drukuj”.
PDF składa `pdfZJpegow()` (`lib/pdfZObrazu.ts`, wielostronicowy, bez biblioteki) ze zdjęć
arkuszy (`pdfZArkuszy()` w `lib/pobierzPdf.ts`). Kolory arkusza są wpisane w hex, bo ciemny
motyw przemalowuje `bg-white`/`text-slate-*`. Dostęp jak do statystyk:
`moze_widziec_statystyki_turnieju()` (admin albo zarządzający udostępnionym turniejem).

**Organizator: dopiero po udostępnieniu (migracja `215`, 2026-12-15).** Decyzja
właściciela: widok statystyk dla organizatora jest opcjonalny i włącza go admin,
dla jednego turnieju naraz, przyciskiem „Udostępnij organizatorowi” na
`/admin/analityka/turnieje/[id]` (`lib/udostepnienieStatystyk.ts`, tabela
`turniej_statystyki_udostepnione`, pisze tylko admin). Wtedy w panelu turnieju
(`?tab=statystyki`, podzakładka „Statystyki” obok „Ogólne”) organizator
i współorganizatorzy z prawem edycji widzą ten sam raport
(`components/analityka/StatystykiTurnieju.tsx`, wspólny ze stroną admina), ale bez
analityki kont i bez imion i e-maili (od 2026-12-19, akapit niżej). Prowadzący mecze zakładki nie mają.
Admin widzi zakładkę w panelu zawsze.

**Organizator widzi statystyki turnieju, analitykę Bojo widzimy my (2026-12-19).**
Decyzja właściciela: organizatorowi zostaje to, co mówi o jego turnieju (drużyny,
zawodnicy na listach, regulamin, wpisowe, skany QR z plakatu/ekranu/instrukcji, mecze,
gole, kartki, obserwujący, galeria, sponsorzy, oglądalność). Bez `pelny` (admin) znikają:
sekcje „Zawodnicy i konta”, „Prośby”, „Droga do drużyny”, „Po turnieju”, a w pozostałych
wiersze o kapitanach w Bojo i linkach kapitana, kodach pokazanych, linkach drużyn,
plakacie/instrukcji otwartych, ekranie, meczach prowadzonych na żywo, zaproszeniach do
drużyn, zalogowanych i nowych kontach. Znacznik `wewnetrzne` na wierszu albo sekcji
w `lib/raportTurnieju.ts`; zakładka i PDF (`pelny` z `analityka_turnieju()`) filtrują tak
samo. Liczby u góry PDF organizatora: drużyny, zawodnicy, mecze, gole (albo punkty),
odwiedzający (bez pomiaru: obserwujący). **To podział widoku, nie granica dostępu**:
`analityka_turnieju_aktywnosc()` i `_wiecej()` nadal zwracają organizatorowi komplet.

**Admin wybiera wersję PDF przed wysłaniem (2026-12-20).** Admin na `/turnieje/[id]/raport`
domyślnie dostaje pełny raport, czyli z analityką Bojo. Pobrany i przesłany dalej
wyniósłby ją do organizatora, więc nad arkuszami (tylko dla admina) stoi przełącznik
„Pełny (Bojo)” / „Dla organizatora”. Druga pozycja liczy `pelny = false`, czyli daje
dokładnie ten raport, który organizator pobiera sam. Plik pełnej wersji ma końcówkę
`-raport-bojo.pdf`, organizatorskiej `-raport.pdf`, żeby dało się je odróżnić w Pobranych.

**Zakładka „Statystyki” w panelu turnieju pokazuje wersję organizatora także adminowi
(2026-12-20).** Wcześniej `pelny` zależało od tego, KTO patrzy, więc admin w panelu widział
konta z e-mailami, zalogowanych i drogę do drużyny i brał to za widok organizatora. Dziś
panel przekazuje `dlaOrganizatora` do `StatystykiTurnieju`, a adminowi pokazuje nad liczbami
odnośnik do `/admin/analityka/turnieje/[id]`, gdzie jest komplet. „Raport PDF” z panelu
otwiera raport z `?dla=organizatora`, czyli z przełącznikiem ustawionym na organizatora.
Do analityki Bojo doszły też „Typowa wizyta” (mediana czasu, w zakładce i w PDF) oraz
„Zostali dłużej niż minutę”; organizatorowi zostaje „Łączny czas oglądania”.

Raport turnieju od `215` **nie liczy obsługi**: organizatora, osób z
`turniej_osoby` i adminów, łącznie z ich wejściami sprzed zalogowania tego dnia
(cały pseudonim). Przegląd `/admin/analityka/wejscia` liczy wszystkich, więc
liczby turnieju w tabeli przeglądu mogą być wyższe niż na stronie turnieju.

**Więcej pomiaru w tych samych granicach (migracja `217`, 2026-12-15).** Prośba
właściciela: „zbierajmy, co się da, co jest czyste prawnie i nie wpływa na
doświadczenie użytkownika”. Nadal bez ciasteczek i bez identyfikatora w przeglądarce.

- **Czas na stronie.** `/api/odslona` oddaje numer wejścia (`zapisz_odslone()` zwraca
  `bigint`; przy powtórce w 30 s numer tamtego wejścia). `LicznikOdslon` liczy tylko
  czas WIDOCZNEJ karty i wysyła `{ id, s }` do `app/api/odslona/czas/` co minutę
  (`CO_ILE_ZNAK_MS`), przy schowaniu karty, zamknięciu (`sendBeacon`) i zmianie adresu.
  Znak co minutę idzie przez pierwsze 30 minut, na `/ekran` do 12 h (`czyDalejZnak()`).
  Baza (`odslona_trwa()`) przyjmuje tylko od tej samej osoby w tym samym dniu
  (pseudonim liczony od nowa z IP i przeglądarki, `_gosc_dnia()`) i tylko w górę.
  Kolumny `odslony.czas_s` i `ostatnio`.
- **Aplikacja na telefonie.** `odslony.pwa` (tryb `display-mode: standalone`) i zdarzenie
  `pwa_zainstalowana` (`appinstalled`).
- **Sponsorzy.** `<Sponsorzy turniejId>` zapisuje `turniej_sponsor_klik`
  `{ turniejId, sponsorId }`. Widownia sponsorów = osoby na zakładce Info.
- **Wysłane linki.** `udostepnijTurniej()`, `shareEvent()` i „Wyślij” na stronie drużyny
  dopisują `?z=link` (`zDopiskiemZrodla(link, 'link')`); WhatsApp nie podaje referrera,
  więc bez dopisku takie wejścia wpadały w „Bezpośrednio”. Dopisek znika z paska po wejściu.

Odczyt:
- `/admin/analityka/teraz` — kto ma Bojo otwarte (znak w ostatnich 3 min), turnieje
  i strony teraz, włączone ekrany, ostatnia godzina minuta po minucie; odświeża się co
  20 s, gdy karta jest widoczna (`analityka_teraz()`, z `p_turniej` także dla
  organizatora udostępnionego turnieju).
- `/admin/analityka/kohorty` („Czy wracają”) — konta po tygodniu założenia: powrót
  w 1-7 i 8-30 dni (mianownik: konta dość stare, żeby okno się domknęło), mecz
  założony, zagrany, ekipa; konta z turnieju obok pozostałych (`analityka_kohorty()`).
  Wejścia zbieramy od 2026-12-15, więc starsze tygodnie widzą tylko akcje i są zaniżone.
- `/admin/analityka` („Akcje (lejek)”) liczy w bazie (`analityka_akcje(dni)`), bez limitu
  10 000 zdarzeń, z tabelą wszystkich akcji i oknem 7/30/90/365 dni. Podpisy akcji:
  `ETYKIETY_AKCJI` w `lib/analitykaRaporty.ts`.
- `/admin/analityka/wejscia` ma kartę „Jak długo zostają” (`analityka_zaangazowanie()`):
  typowa wizyta, stron na wizytę, wizyty jednej strony, wejścia z aplikacji, czas na
  części Bojo.
- `/admin/analityka/turnieje` sortuje i porównuje (szczyt dnia, nowe konta zawodników,
  spoza Bojo, z wysłanego linku, mediana czasu, kliknięcia sponsorów, udostępnienia).
- Raport turnieju (ekran i PDF) dostaje sekcje z `analityka_turnieju_wiecej()`
  (`sekcjeWiecej()` w `lib/raportTurnieju.ts`): „Sponsorzy”, „Droga do drużyny”,
  „Po turnieju” (od północy po ostatnim dniu: ilu uczestników z kontem wróciło, założyło
  mecz, zagrało, weszło do ekipy, zagrało w innym turnieju) oraz czas w „Oglądalności”.
- **CSV** (`lib/csv.ts`, przycisk `PrzyciskCsv`): akcje, lista turniejów, nowe konta,
  kohorty. Średnik i BOM pod polski Excel, ochrona przed formułami. CSV nowych kont
  celowo bez e-maila i imienia.

## Czego NIE ma

Zapora przed zmyślaniem. Poniższe **nie istnieje** w kodzie — jeśli piszesz dokumentację
albo odpowiadasz na pytanie o aplikację, nie zakładaj, że to działa:

- **Auto-awans z listy rezerwowej.** Zwolnione miejsce jest **oferowane** pierwszej
  osobie z rezerwy, która musi je sama przyjąć — nikt nie trafia do składu po cichu
  ([domena.md](./domena.md#zwolnione-miejsce-oferta-nie-auto-awans)). Nie „naprawiać".
- **Osobna wartość „widoczne dla grupy" w `events.visibility`.** Kolumna to nadal
  wyłącznie `private` / `public` — ale prywatny mecz przypięty do grupy JEST widoczny
  dla jej członków (`getMyGroupEvents()`), patrz [domena.md § Grupy](./domena.md#grupy).
- **Rankingi publiczne.**
- **Ocena umiejętności, poziom zaawansowania, dopasowywanie gier do poziomu.**
- **Odznaki** — poza znaczkiem „rzetelny gracz".
- **Realny przepływ pieniędzy** (BLIK/Stripe). Aplikacja rejestruje, kto zapłacił —
  nie przelewa.
- **Wynajem sędziego.**
- **Lista graczy pod `/gracze`** — to redirect.
- **Strona pod gołym `/boiska`** — trasa istnieje tylko jako `/boiska/[sport]`;
  `/boiska` samo to redirect na `/mapa?gry=0`, tym samym wzorcem co `/gracze`.
- **Osobny backend, API, kontrolery.** Frontend rozmawia z Supabase bezpośrednio.

### Martwy kod

| Plik | Uwaga |
|---|---|
| `components/map/MapView.tsx` | nic nie importuje |
| `components/map/LeafletMapImpl.tsx` | nic nie importuje |
| `components/map/EventsMapView.tsx` | nic nie importuje |
| `components/map/EventsMapImpl.tsx` | nic nie importuje |
| tabela `games` | zastąpiona przez `events` w `002` |

**Aktywna mapa to `VenueExplorer.tsx`** (strona `/mapa`) oraz pickery lokalizacji.

**Picker miejsca meczu: jedno pole, dwa źródła (C1, 2026-12-20).**
`UnifiedLocationPickerImpl.tsx` szuka w katalogu (`searchExplorerFields()`, każde słowo
osobno, więc „Orlik Poznań” trafia w obiekt z „orlik” w nazwie i „poznan” w adresie),
a gdy obiektów jest mniej niż trzy, po odpowiedzi katalogu pyta Nominatima
(`/api/geocode?q=…&limit=5`) i dokłada sekcję „Adresy” w tej samej liście. Lupa i Enter
biorą pierwszą pozycję. Komunikat „żadne ze znalezionych miejsc nie ma w opisie sportu”
zniknął: obiekty z wybranym sportem i bliżej środka mapy stoją wyżej, reszta niżej.
„Nie znaleźliśmy…” pada dopiero, gdy oba źródła odpowiedziały pusto.

## Wydajność: poprawki po audycie z 2026-12-05

Audyt z zewnętrznego narzędzia (pomiary gościa, telefon i komputer) i co z niego
poszło do kodu:

- **Strona główna nie czeka na bazę.** `LandingOpenGames` i `LandingVenues` stoją
  w `<Suspense fallback={null}>` (`components/home/landing/Landing.tsx`). Wcześniej
  serwer wysyłał nagłówki po 0,13 s, a HTML (razem z hero) dopiero po zapytaniach
  o mecze i boiska, ok. 1,6 s. Obie sekcje są pod pierwszym ekranem i dopływają
  w tej samej odpowiedzi, więc robot dalej dostaje je w HTML-u. Sekcja boisk woła
  `getFields({ …, policz: false })`: bez `count: 'exact'` po całym katalogu.
- **Zakładki turnieju bez rundy do serwera.** Na samej stronie turnieju kliknięcie
  zakładki zmienia tylko adres (`history.pushState`, który Next od 14.1 przekłada na
  `useSearchParams`), zamiast miękkiej nawigacji czekającej na render i
  `generateMetadata` (0,5–1 s na kliknięcie). Ekran meczu, drużyny i panel dalej
  prowadzą zwykłym linkiem (`RamkaTurnieju.tsx`, `naZakladke()` w `TurniejClient`).
- **Zalogowany nie widzi strony turnieju dwa razy.** Odtworzenie sesji po pierwszym
  renderze ponawia wczytanie, ale nie zasłania już gotowej strony ekranem „Ładuję…”.
- **Mapa bez powtórzonych zapytań.** `getExplorerClusters` trzyma tę samą obietnicę
  dla tych samych parametrów przez 30 s, a szczegóły kart (`getFieldsByIds`) nie są
  wysyłane drugi raz, gdy pytanie o te same obiekty już leci. Audyt złapał po trzy
  identyczne zapytania na `/boiska`.
- **Baner cookies po 1,5 s, nie po 6 s** (patrz wyżej, „Zapis na mecz bez logowania”).
- **Strona obiektu po kluczu głównym** (patrz „Tierowanie indeksacji katalogu boisk”).

Świadomie bez zmian: licznik „Drużyny (N)” liczy drużyny w turnieju, bez zgłoszeń
czekających na decyzję (`liczDruzynyWTurnieju()`, ta sama liczba co pulpit
organizatora); lista pod mapą przy widoku kraju to okolica 15 km i tak jest podpisana
(`zakresListy` w `VenueExplorer.tsx`); pasek zakładek turnieju na telefonie przewija
się w bok i ma cień przy prawej krawędzi.


## Wydajność: ekrany turnieju i stałe elementy aplikacji (2026-12-07)

Zgłoszenie po poprzedniej rundzie: „ciągle wolno, przy przechodzeniu po zakładkach za
każdym razem zaciąga od nowa”. Pomiar na lokalnym stosie (`stos-bez-dockera.sh`,
turniej `TU2`, 12 meczów, +150 ms na każde zapytanie do bazy, jak do prawdziwego
Supabase) pokazał dwie przyczyny niezwiązane z ilością danych:

| Przejście | Przed: zapytania / czas / „Ładuję…” | Po |
|---|---|---|
| lista meczów → mecz | 65 / 726 ms / tak | 9 / 81 ms / nie |
| mecz → wstecz na turniej | 41 / 215 ms / tak | 18 / 57 ms / nie |
| turniej → drużyna | 54 / 895 ms / tak | 26 / 84 ms / nie |
| turniej → „Prowadź” (panel) | 50 / 713 ms / tak | 10 / 79 ms / nie |
| „Prowadź” → „Ustawienia” → podzakładka | po 34 / – / nie | 0 / – / nie |
| panel → „Mecze” | 41 / 239 ms / tak | 18 / 72 ms / nie |

1. **Każdy ekran turnieju zaczynał od zera.** Strona turnieju, panel, mecz i drużyna
   to osobne trasy; każda przy wejściu wyrzucała dane i pobierała od nowa te same
   rzeczy, które poprzedni ekran miał w pamięci. Dziś odczyty w `lib/turnieje.ts`,
   `lib/turniejDruzyny.ts`, `lib/turniejMecze.ts` i `lib/turniejGaleria.ts` odkładają
   wynik do `lib/turniejPamiec.ts`, a ekrany startują z tego, co karta już widziała,
   i odświeżają się w tle (zasłona „Ładuję…” tylko, gdy w pamięci czegoś brakuje).
   Pamięć jest wyłącznie w przeglądarce (na serwerze pusta, więc bez błędów hydracji)
   i czyści się przy wylogowaniu. Mecz i drużyna pobierają wszystko w jednej rundzie
   (były dwie i trzy po kolei). Konsola meczu w „Prowadź” ma `key={m.id}`, żeby
   przy kolejnym meczu na tym samym boisku nie pokazać na chwilę poprzedniego.
2. **Stałe elementy aplikacji liczyły wszystko przy każdej zmianie adresu.** Dolny
   pasek (`BottomNav.tsx`) przeliczał liczniki (mecze, prośby, rozmowy, ekipy,
   okolica) przy każdym `usePathname()`, a ten zmienia się też, gdy ekran sam
   podmienia uuid na adres z nazwą (`useAdresWPasku`): wejście na mecz turnieju to
   trzy takie zmiany w pół sekundy. Dziś pasek pomija podmianę (`tenSamEkran()`),
   przelicza zawsze po wejściu na rozmowy, mecze, ekipy, „Moje”, mapę i profil
   albo po wyjściu z nich, a poza tym najwyżej raz na 20 s (plus powrót na kartę,
   jak dotąd). Dzwonek (`NotificationBell.tsx`, montowany dwa razy w nagłówku) bierze
   listę ze wspólnej pamięci młodszej niż 30 s; `useAdmin()` i „czy zarządzam
   obiektem” pytają raz na konto. Okno wyboru roli (`PostSignupRoleModal.tsx`)
   sprawdza najpierw regułę świeżego konta, a dopiero potem bazę: odwrotnie dawało
   trzy zapytania przy każdej zmianie adresu u prawie każdego konta, w tym jedno
   zawsze błędne (`events.user_id` nie istnieje; dziś `organizer_id`).
3. **Trasy turnieju były dynamiczne (`ƒ`).** Każde wejście na stronę turnieju, panel,
   mecz i drużynę czekało na wywołanie funkcji na Vercelu, choć serwer liczy tam
   najwyżej tytuł do podglądu linku. Dziś `generateStaticParams()` zwraca `[]`
   (wzorzec `/boisko/[id]`): strona powstaje przy pierwszym wejściu i dalej idzie
   z pamięci podręcznej; strona turnieju z `revalidate = 300`, więc nowa nazwa
   turnieju trafia do podglądu linku najpóźniej po 5 minutach. Zasłona do czasu
   startu klienta: `components/turnieje/LadowanieTurnieju.tsx`. Przełączanie
   „Prowadź”/„Ustawienia” i podzakładek panelu to samo `history.pushState`.

**Druga runda tego samego dnia (przegląd liczników i indeksów):**

- Pierwsze wejście na stronę turnieju po przeładowaniu: 63 → 33 zapytania.
  `TurniejClient` czeka na odtworzenie sesji (u gościa odczyt z pamięci
  przeglądarki, bez sieci) i pobiera turniej raz; wcześniej przebieg „jako gość”
  szedł do kosza, gdy w jego trakcie doszła sesja, i wszystko leciało drugi raz.
  Gdy sesja dojdzie po narysowaniu strony (logowanie na niej), drugi przebieg pyta
  już tylko o rzeczy zależne od konta.
- `lib/wspolneZapytanie.ts`: `getMyActiveEventIds()` (licznik „Mecze” i rozmowy
  meczów) i `getGroupEventsForNew()` (kropka i dymek „nowa gra w ekipie”) pytały
  bazę o to samo dwa razy w jednym przeliczeniu paska. Wynik żyje przez czas
  zapytania i 1 s po nim; to nie pamięć podręczna.
- `wszystkieRozmowyDm()` filtruje po zalogowanym (`.or(low_user_id…, high_user_id…)`,
  dwa warunki, stała długość adresu). Bez filtra wynik był ten sam (RLS), ale baza
  przeglądała wiadomości wszystkich użytkowników.
- Migracja `205`: indeksy `turniej_zdarzenia (turniej_id, created_at)` i
  `fields (manager_id)` ([baza-danych.md](./baza-danych.md)).

**Trzecia runda (zrobione z listy „na później”):**

- Plakietka „Rozmowy” liczona w bazie: `nieprzeczytane_rozmowy()`, migracja `206`
  (opis wyżej, w sekcji o plakietce). Pasek przestał pobierać treść wszystkich
  wiadomości tablic ekip, rozmów prywatnych i rozmów nadchodzących meczów.
- Raport z produkcji zamiast zgadywania z kodu: workflow
  `.github/workflows/raport-wydajnosci.yml` (Actions → „Raport wydajności bazy” →
  Run workflow), zapytania w `scripts/raport-wydajnosci.sql`. Pokazuje najdroższe
  zapytania z `pg_stat_statements` (łącznie i pojedynczo), tabele czytane w całości,
  nieużyte indeksy, największe tabele i trafienia w pamięć podręczną. Tylko odczyt;
  opcjonalnie zeruje same liczniki, żeby zmierzyć „po zmianie” od czysta.

Świadomie na później: z gołym `auth.uid()` (`dm_messages`, `notifications`, część `group_posts`)
liczą je dla każdego wiersza; przy dzisiejszych filtrach po indeksie to drobny
koszt, a przepisanie polityk to strefa podwyższonego ryzyka.

## Pierwsza wizyta: poprawki po przeglądzie z 2026-12-10

Przegląd bojo.pl oczami kogoś, kto wchodzi pierwszy raz (gość, telefon 390 px).
Poprawione od razu, bo nie wymagały decyzji produktowej:

- **Profil gracza (`/gracz/[id]`) bierze imię z `profiles.display_name`**, dopiero bez
  niego z ostatniego zapisu na mecz (`getPublicPlayer()` w `lib/players.ts`). Organizator,
  który sam nie zapisał się na mecz, był „Graczem”, choć strona meczu podpisywała go imieniem.
  Gdy gracz nie ma żadnego meczu ani historii, zamiast trzech zer stoi jedno zdanie, a sekcja
  „Ostatnie mecze” znika (od 2026-12-20 dwie listy: „Nadchodzące mecze” od najbliższego
  i „Rozegrane mecze”, audyt Lovable L3). Podpisy kafli odmieniają się („0 goli”, „1 gol”).
- **„Zgłoś drużynę” dla gościa** prowadzi wprost do zakładania konta
  (`adresZgloszeniaGoscia()` w `lib/zgloszenieDruzyny.ts`: `mode=rejestracja`,
  `powod=zgloszenie`, powrót do `/turnieje/[id]/zglos`). Pod przyciskiem na karcie zapisów
  gość czyta „Drużynę zgłasza kapitan. Potrzebne będzie konto.”. `zglos/page.tsx` przekierowuje
  przez `location.replace`, żeby „Wróć” nie odbijało z powrotem w przekierowanie.
- **Ekran logowania ma „Wróć”**, gdy przyszło się z konkretnym celem (`?next=`); bez historii
  w aplikacji wraca do turnieju z celu albo na stronę główną. Z powodem (`?powod=`) nagłówek
  to „Zaloguj się”, nie „Wbijaj na bojo!”.
- **Karta meczu na stronie głównej** pokazuje pełną datę (`TablicaHero.tsx`), sekcja
  `LandingOpenGames` nazywa się „Najbliższy otwarty mecz” / „Najbliższe otwarte mecze”.
- **Stopka** ma „Turnieje” i „Zorganizuj turniej” (za flagą `SHOW_TURNIEJE`).
- **Zakładka turnieju „Więcej” to „O Bojo”**, nagłówek „Ten turniej działa na Bojo. Twój też może.”.
- **Pasek zakładek turnieju jest nieprzezroczysty** (`RamkaTurnieju.tsx`): przez rozmycie
  przeświecał bursztynowy przycisk „Zgłoś drużynę” jako smuga.
- **Zakładka „Rozmowa” meczu**: kto nie widzi rozmowy, ma dolny pasek „Dołącz” i zdanie
  „Dołącz, żeby pisać z ekipą.”.
- Drobne: przykładowy e-mail wszędzie „twoj@email.pl”, nagłówek katalogu boisk bez
  Wielkich Liter W Każdym Słowie, „Jak działa” bez znaków z notatek w adresie meczu.

### Druga tura: decyzje właściciela po przeglądzie (2026-12-10)

Właściciel przeszedł propozycje audytu jedna po drugiej (strona decyzji z kartami
„OK / później / komentarz”). Zrobione:

- **Nagłówek gościa na telefonie**: zamiast podpisu „turnieje i mecze ze znajomymi” (dwie
  linie) trzy słowa: Mecze (`/mapa?gry=1`), Turnieje, Boiska (`/mapa?gry=0`),
  `MENU_GOSCIA` w `components/layout/Header.tsx`. Ikona mapy zniknęła.
- **Kafle z liczbami na pierwszym ekranie strony głównej: zbudowane, wstrzymane, potem WŁĄCZONE
  w innej wersji** (patrz „Trzecia tura” niżej). Pierwotnie (decyzja właściciela 2026-12-10, „muszę
  to przemyśleć”): `KafleBojo.tsx` i `LANDING_KAFLE` nie są
  renderowane; pierwszy ekran jest bez zmian. Kafle pokazywały turnieje (ile z wolnymi
  miejscami), otwarte mecze (tylko zwykłe) i wszystkie mecze w Bojo (z turniejowymi, podpis
  „w Bojo”). Włączenie: `<KafleBojo liczby={await pobierzLiczbyBojo()} />` w `LandingHero.tsx`.
  `liczbyBojo.ts` jest używany już dziś przez sekcję otwartych meczów (lista turniejów).
- **Sekcja otwartych meczów**: przy mniej niż trzech meczach dokłada turnieje, które przyjmują
  zgłoszenia (`LandingOpenGames.tsx`), z tytułem „Gdzie można dołączyć”.
- **Strona turnieju**: tytuł do trzech linii, mniejszy na telefonie; kod QR przy nazwie widzą
  tylko prowadzący turniej, gość ma go w „Udostępnij” (`UdostepnijTurniej.tsx`: „Wyślij link”
  i „Pokaż kod QR”). Pod kartą zapisów dwa kafle dla gościa: „Gram w drużynie: znajdź swój
  skład” (zakładka Drużyny) i „Kibicuję: terminarz i wyniki” (Mecze); szczegóły zostają niżej.
  Od 2026-12-23 kafle są tylko na telefonie: na komputerze powtarzały widoczne zakładki.
  Organizatora nie ruszaliśmy (decyzja: wstrzymane).
- **Pasek „Twój mecz też w Bojo?”** stoi tylko na zakładkach Mecze i Tabela, nie na Info:
  gość z linku dostawał zaproszenie, zanim zobaczył turniej.
- **Tabela grupy przed pierwszym wynikiem** to sama lista drużyn z dopiskiem „Tabela pojawi się
  po pierwszym wyniku.” (`TabelaGrupy.tsx`), zamiast siatki zer.
- **Ekran konta po „Zgłoś drużynę”** pokazuje kartę „Zgłaszasz drużynę na” z nazwą i datą
  turnieju (`components/auth/TurniejZgloszenia.tsx`, id z `next`).
- **Profil organizatora otwarty ze strony meczu** (`/gracz/[id]?z=<id meczu>`) ma przy
  strzałce „wstecz” napis „Wróć do meczu” (od 2026-12-21; wcześniej tytuł meczu, który
  zwykle jest nazwą obiektu, więc strzałka wyglądała jak link do obiektu). Tytuł meczu
  (`getMeczPowrotu()` w `lib/players.ts`) zostaje w `aria-label`. Osobny kafel „Wróć do
  meczu” był w pierwszej wersji i wypadł: mówił to samo co strzałka.
- **Zakładanie konta ma „Masz już konto? Zaloguj się” zaraz pod opisem**, nie tylko pod
  formularzem: kapitan z kontem nie musi przewijać całej rejestracji.
- **`/grupy` dla gościa** mówi, czym jest ekipa (trzy punkty), zanim poprosi o logowanie.
- **Strona turnieju ma `pb-28` na telefonie**: okrągły „Nowy” z dolnego menu zasłaniał koniec opisu.
- **Formularz „Nowy turniej”**: na wierzchu podstawy (nazwa, sport, data, godzina, miejsce,
  format, liczba drużyn), reszta w zwiniętym „Zasady, opcjonalnie” (zapisy do, skład, wpisowe,
  zasady gry, widoczność, akceptacja, regulamin, opis).
- **Nazwy obiektów bez „ — ”**: migracja `208` zamienia je raz w bazie na przecinek.
- **Jeden „Jak działa”**: `/jak-dziala-bojo` zaczyna się od trzech kroków ze zrzutami
  (`JAK_DZIALA_KROKI`, obrazy w `public/jak-dziala/`), sekcje tekstu są rozwijanymi pytaniami.
  Stopka linkuje tylko „Jak działa”; `/dlaczego-bojo` i `/faq` zostają pod swoimi adresami
  (wyszukiwarka, stare linki).
- **Jedno „Szukaj”**: menu gościa, stopka i „Wszystkie” przy otwartych
  meczach prowadzą do `/mapa`. **`/wydarzenia` jeszcze istnieje** jako osobna lista (adres
  z Google i z udostępnień); przekierowanie jej na `/mapa?gry=1` to osobny krok.

### Trzecia tura: wybrane poprawki po drugim przeglądzie (2026-12-10)

Drugi przegląd (Lovable) zaproponował kilkanaście zmian; właściciel wybrał te:

- **Skład drużyny turnieju jest publiczny** (migracja `209`): imię i nazwisko widzi każdy,
  kłódka na stronie drużyny zniknęła. Za kontem zostaje „To ja” i dołączanie.
- **Terminarz**: obie drużyny meczu w dwóch wierszach, pełnymi nazwami, wynik przy każdej
  (`WierszMeczu.tsx`). Karta meczu (`KartaMeczu.tsx`) i nagłówek strony meczu mieszczą nazwę
  w trzech liniach.
- **Strona meczu turnieju**: tytuł „Grupa A, mecz 1” w osobnym wierszu, termin i boisko pod nim
  (było „M1 · Grupa A” obok terminu, ucięte do „M.”).
- **Strona główna**: pod „Zorganizuj mecz” dwa kafle (`KafleBojo.tsx`): Turnieje (liczba, ile
  z wolnymi miejscami) i Otwarte mecze (liczba, najbliższy). Przy zerze otwartych meczów
  drugi kafel liczy mecze już rozegrane w Bojo, z turniejowymi, ale bez słowa o turniejach
  (`liczbyBojo.ts`, `rozegrane`). Pod kaflami najbliższy turniej przyjmujący zgłoszenia.
  Zastąpiły link „albo przejrzyj otwarte mecze”.
  Od 2026-12-11 na telefonie tablica otwartego meczu (`TablicaHero`, kółka na miejsca) stoi
  między kaflami a najbliższym turniejem; na komputerze obie stoją w prawej kolumnie obok
  nagłówka, turniej pod tablicą. Kafel turnieju ma kolory tablicy (`NajblizszyTurniej`).
- **Pasek „Twój mecz też w Bojo?” na stronie turnieju** mówi „Utwórz mecz i zbierz skład”
  (było „Zbierz ekipę w 2 minuty”: dwie minuty trwa założenie meczu, nie zebranie składu).
- **„Udostępnij” na stronie turnieju** ma trzy pozycje: Wyślij link, Kopiuj link, Pokaż kod QR.
- **Lista turniejów bez pływającego „Nowy turniej”**: turniej zakłada się plusem w dolnym
  menu. „Nowa ekipa” na `/grupy` zostaje, ale pod listą jest odstęp na jego wysokość.

---

## SMS do gościa bez konta (`224`)

Gość bez adresu e-mail nie dowiadywał się o niczym, a tak wygląda większość osób
dopisanych ręcznie. SMS dostaje gość **z numerem i osobną zgodą**, gdy: mecz odwołano,
odwołany mecz wrócił, zmienił się termin albo miejsce, zwolniło się miejsce z rezerwy.
Gość, który ma e-mail, dostaje SMS dopiero poniżej 48 h do meczu.

| Gdzie | Co |
|---|---|
| Zapis bez konta (strona meczu) | zgoda domyślnie odznaczona, numer pojawia się po zaznaczeniu (`ZgodaSms.tsx`) |
| „Dopisz osobę bez konta" | numer z oświadczeniem, że osoba wie i się zgadza (`DopiszGoscia.tsx`) |
| `/gracz/przejmij/[token]` | zostawienie numeru i „Nie wysyłajcie mi SMS-ów", także po odwołaniu (`SmsGoscia.tsx`) |
| Okna odwołania i zmiany terminu | „N gości bez konta dostanie SMS" (`komuDojdzie()`) |
| `/admin/sms` | „Sprawdź połączenie” (sekret, wdrożenie, token, saldo; `238`), stan, zużycie limitu, 50 ostatnich z powodem błędu; bez numerów |

**Pola pokazują się tylko przy włączonym kanale.** Stan siedzi w bazie
(`konfiguracja_sms.tryb`: `wylaczony`, `test`, `wlaczony`), nie we fladze: próbę na
własnych numerach robi się bez wdrożenia, a wyłączenie działa od razu. W trybie `test`
pola widać tylko w meczach organizatora-administratora.

Numer zebrany przez „Wymagaj numeru telefonu" (`198`) **nie jest zgodą na SMS**.
Reguły wysyłki i limity → [baza-danych.md](./baza-danych.md), decyzje →
[sms-plan.md](./sms-plan.md), uruchomienie → `supabase/functions/wyslij-sms/README.md`.
