# Bojo — zasady pracy w repo

Kontekst projektu i pułapki, które warto znać przed pierwszą zmianą.

- Baza wiedzy: [docs/README.md](./docs/README.md) — wizja, funkcje, domena, baza danych
- Opis funkcji dla ludzi: [PRZEWODNIK.md](./PRZEWODNIK.md)
- Stack i architektura w skrócie: [README.md](./README.md)

## Szybki start

```bash
cd frontend
npm install
npm run dev            # http://localhost:3000
```

Wymaga `.env` w katalogu głównym (skopiuj z `.env.example`) z kluczami Supabase.

## Weryfikacja zmian — uruchamiaj przed każdym commitem

```bash
cd frontend
npx tsc --noEmit       # typecheck — musi być czysto
npm run lint           # ESLint — błędy blokują CI, ostrzeżenia nie
npm test               # Vitest — musi być zielono (liczba testów rośnie co PR)
npm run build          # build produkcyjny (potrzebuje tylko atrap kluczy, patrz niżej)
```

**`npm run lint` DZIAŁA** — konfiguracja jest w `frontend/.eslintrc.js`. Wcześniej stało
tu, że wymaga interaktywnej konfiguracji; brakowało wyłącznie tego pliku i wtyczki
`@typescript-eslint`. Pierwsze uruchomienie znalazło 39 miejsc z martwym kodem.

**Build da się uruchomić bez prawdziwych kluczy Supabase** — wystarczą atrapy:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co \
NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder-anon-key npm run build
```

To ważne, bo `useSearchParams()` na trasie prerenderowanej wywraca **wyłącznie** build
produkcyjny — `tsc` i Vitest tego nie widzą.

**Baza testowa lokalnie** — migracje od zera na gołym Postgresie:

```bash
./scripts/baza-testowa.sh          # postaw, zwaliduj, posprzątaj
./scripts/baza-testowa.sh --zostaw # zostaw działającą bazę na porcie 55432
```

Sprawdza to, czego nie widać na działającej bazie: czy migracje aplikują się
**od zera**. Pierwsze uruchomienie znalazło `005`, która tworzyła politykę
istniejącą już od `001` — na świeżej bazie odtworzenie schematu było niemożliwe.
Atrapy Supabase (schemat `auth`, `storage`, pgcrypto, domyślne uprawnienia
`anon`/`authenticated`) siedzą w `supabase/test/shim.sql`.

**Ten sam przebieg puszcza też WSZYSTKIE SEEDY SCENARIUSZOWE** (`[TEST]`, `[TEST-G]`,
`[TEST-J]`, `[REG]`, `[TAK]`, `[DWA]`, `[PRZED]`) — od 2026-09-14, wcześniej tylko
`seed_regresja.sql`. Seed, którego nikt nie uruchamia, gnije tak samo jak migracja:
`seed_test_jan.sql` wstawiał `to_char(…)` do kolumny typu `time` i wywracał się na
`column "event_time" is of type time without time zone`, co wyszło dopiero przy
stawianiu bazy dev. **Dopisujesz seed → dopisz go do `baza-testowa.sh`**, inaczej
sprawdza go wyłącznie człowiek wklejający do SQL Editora, czyli w praktyce nikt.

**Ten sam przebieg wykonuje TESTY REGUŁ DOSTĘPU** — `supabase/test/rls.sql`.
Zakłada mecz prywatny przypięty do ekipy i sprawdza, kto co widzi, przełączając
się na prawdziwe role (`SET ROLE anon`/`authenticated`) i podstawiając tożsamość
tak jak PostgREST (`request.jwt.claim.sub`). To jedyne miejsce w repo, które
sprawdza granicę dostępu **od strony bazy**: `tsc` i Vitest nie mają bazy,
a Playwright chodzi przez interfejs, czyli po właściwej stronie bramki. RLS jest
w Bojo jedyną realną granicą — klucz `anon` siedzi jawnie w paczce JS — więc
**dopisując politykę, dopisz asercję**. Plik ma osobną sekcję „ZNANE, ŚWIADOMIE
OTWARTE": pilnuje stanu faktycznego (`events` i `event_participants` nadal czyta
każdy), żeby rozmowa o tym, co jeszcze zostało, nie opierała się na pamięci.
Gdy ktoś domknie którąś z tych polityk, asercja spadnie — wtedy zmienia się
oczekiwanie w pliku, nie cofa poprawkę.

Uwaga na atrapę: bez `ALTER DEFAULT PRIVILEGES` w `shim.sql` baza testowa jest
BARDZIEJ restrykcyjna niż produkcja (każde zapytanie kończy się „permission
denied"), więc dziura w polityce chowa się za brakiem grantu i testy pokazują
fałszywy spokój.

**Ikony PWA** generuje `frontend/scripts/generuj-ikony.mjs` z logo w
`components/Logo.tsx` (rasteryzuje Chromium z Playwrighta, bez dodatkowych paczek):

```bash
cd frontend && node scripts/generuj-ikony.mjs
```

Po podmianie logo uruchom ponownie i zacommituj wynik. `ikonyPwa.test.ts` pilnuje,
żeby ścieżka litery w skrypcie nie rozjechała się z logo — bez tego podmiana logo
zostawiłaby starą ikonę na ekranie telefonu i nikt by tego nie zauważył, bo ikonę
widzi się raz, przy instalacji.

**Regresja wizualna (zrzuty ekranu):**

```bash
cd frontend && npm run build
npm run zrzuty          # porównaj ze wzorcami
npm run zrzuty:akceptuj # nadpisz wzorce świadomie
```

Wzorce leżą w `frontend/e2e/wzorce/` i idą do repo, więc zmiana widoku pokazuje
się w PR-ze jako różnica obrazków. Porównanie **celowo nie blokuje** merge'a ani
deployu — zmiana wyglądu bywa zamierzona i ma być do przejrzenia, nie do naprawienia.

**Od 2026-12-08 porównanie zrzutów widoków publicznych NIE chodzi przy każdym PR-ze**
(decyzja właściciela: trwało 16-17 min, dłużej niż wszystkie bramki, a i tak nikt na nie
nie czekał). Żyje w osobnym workflow `zrzuty.yml` i rusza na żądanie: Actions →
„Zrzuty widoków publicznych (na żądanie)” → Run workflow, albo etykieta
`zrzuty:porownaj` (porównanie z komentarzem) lub `zrzuty:zaakceptuj` (dopisanie wzorców)
na PR-ze. **Agent nie czeka na ten workflow przed merge'em.** Ceną jest to, że wzorce
mogą się rozjechać z kodem po cichu, a pierwsze porównanie po przerwie pokaże zmiany
z wielu PR-ów naraz. `wizualne.yml` niesie dziś już tylko scenariusze za logowaniem.

Co więcej, **zadanie ze zrzutami nigdy nie świeci na czerwono**. Samo
`continue-on-error` nie wystarcza: workflow kończy się wtedy zielono, ale przy
PR-ze i tak widać czerwony znaczek przy zadaniu — a to czyta się jak zepsuty
build. Dlatego testy lecą z `set +e`, a wynik jedzie do komentarza jako
informacja. To jest pomoc dla chętnych, nie bramka.

**Ale zadanie „Scenariusze za logowaniem" JEST bramką — od 2026-08-22.** Ta
sama osłona przykrywała wcześniej scenariusze funkcjonalne i czternaście
z nich padało od miesięcy przy zielonym znaczku; prawdziwy wynik siedział
w zmiennej `UDANE` w środku logu, więc nikt go nie czytał. Dziś
`.github/bramka-scenariuszy.mjs` czyta raport JSON Playwrighta i dzieli
padające testy na dwie kupki:

- padł **wyłącznie** na `toHaveScreenshot` → zmiana wyglądu, do obejrzenia;
  wzorce przyjmuje etykieta `zrzuty:zaakceptuj`, nie poprawka w kodzie,
- cokolwiek innego (`toBeVisible`, `toHaveCount`, kliknięcie, strict mode,
  timeout) → regresja, **czerwono**.

Brak raportu JSON też jest czerwony: znaczy, że przebieg wywrócił się przed
pierwszym testem (stos Supabase, build, przeglądarka), a cisza byłaby wtedy
najgorszą możliwą odpowiedzią. Wniosek dla piszącego nowy scenariusz:
`scenariusze.spec.ts` miesza asercje zachowania i wyglądu w jednym pliku
i to jest w porządku — rozróżnia je bramka, nie podział na pliki.

**Scenariusz, który zapisuje coś do bazy, sprząta po sobie przez
`zeSprzataniem()` — nie „na końcu testu".** Oba projekty
(`scenariusze-telefon`, `scenariusze-komputer`) chodzą po JEDNEJ bazie,
równolegle (`fullyParallel`, dwa workery w CI). Test, który dopisał się do
meczu i padł PRZED swoim sprzątaniem, zostawia stan widziany przez drugi
projekt — i wywraca tam asercję, która z jego zmianą nie ma nic wspólnego.

To nie jest teoria: na PR #306 zmiana wyglądu przesunęła kafelek,
`toHaveScreenshot` padło, `Anuluj` się nie wykonało, prośba o dołączenie
została w bazie — więc `organizator` w drugim projekcie zobaczył 3 prośby
zamiast 2, a ponowienie tego samego testu nie znalazło już przycisku
„Dołącz". Bramka czyta błędy ze WSZYSTKICH ponowień, więc czysta zmiana
wyglądu została zaklasyfikowana jako zepsute ZACHOWANIE — czyli dokładnie
odwrotnie, niż ma działać. `zeSprzataniem(proba, sprzatanie)` uruchamia
sprzątanie zawsze, a oryginalna przyczyna i tak wygrywa.

**Raport na PR — jedna strona do obejrzenia, działa na telefonie:**

**Zmienione miejsca widać wprost w komentarzu do PR-a** — od 2026-09-12.
Wcześniej komentarz niósł wyłącznie odnośnik, więc obejrzenie zmiany wymagało
kliknięcia i wyjścia z wątku. Dziś komentarz pokazuje WYCINEK zmienionego
miejsca („było" obok „jest") dla maksymalnie trzech widoków; reszta zostaje za
odnośnikiem, bo przebieg z czterdziestoma zmianami dałby komentarz nie do
przewinięcia. Obrazki idą przez `raw.githubusercontent.com` — działa, bo repo
jest publiczne.

**Gdy raportu nie da się wystawić, komentarz NIE pokazuje obrazków.** Gałąź
`podglad-zrzutow` jest jedna, a pisze do niej każde zadanie każdego otwartego
PR-a — przy pięciu PR-ach naraz push potrafił przegrać komplet prób i raport
nie powstawał, a komentarz i tak obiecywał obrazki (czyli zepsute miniatury).
Dziś prób jest sześć, z losowym odczekaniem między nimi (bez losowości wszyscy
przegrani wracają w tej samej chwili), a po nieudanym komplecie komentarz mówi
wprost, że raport został w artefakcie. Treści dla komentarza NIE wolno wtedy
czyścić do zera — pusta znaczy w `komentarz-zrzutow.js` coś innego: „testy nie
doszły do porównania, nie chodzi o wygląd".

**Adres obrazka w komentarzu ma `?v=<numer przebiegu>`.** Obrazki
w komentarzach GitHub podaje przez pośrednik (camo), który buforuje po ADRESIE,
a ścieżka pliku jest między przebiegami identyczna
(`pr-355/widoki-publiczne/wycinek__X__actual.png`). Bez tego dopisku kolejny
przebieg pokazywałby obrazek z poprzedniego — komentarz kłamałby dokładnie
tam, gdzie ma mówić prawdę.

`.github/podglad-zrzutow.sh` wystawia pełny raport na technicznej gałęzi
`podglad-zrzutow`, pod adresem `…/tree/podglad-zrzutow/pr-<numer>/<zestaw>`.
GitHub renderuje `README.md` katalogu jako stronę, więc wchodzisz w odnośnik
z komentarza i przewijasz obrazki. W raporcie są dodatkowo całe strony bok
w bok i nakładka diff. Raporty **kasują się same po 7 dniach** — gałąź nie ma
rosnąć w nieskończoność. Artefakt z raportem HTML zostaje jako droga zapasowa.

Zmieniony widok pokazuje się **jako wycinek samego zmienionego miejsca**
(`frontend/e2e/wytnij-zmiane.js` liczy prostokąt obejmujący podświetlone piksele
i tnie po nim oba zrzuty), a pod nim całe strony **bok w bok**. Nakładka „diff"
od Playwrighta ląduje w zwijanej sekcji: przy zmianie tekstu rysuje obie wersje
jedna na drugiej i jest nie do odczytania.

Wzorce wchodzą do repo dopiero po nadaniu etykiety `zrzuty:zaakceptuj`
(w aplikacji GitHuba: **ⓘ** w prawym dolnym rogu PR-a → *Labels*). Dotyczy to
**tak samo widoków nowych, jak zmienionych** (`.github/dopisz-wzorce.sh`) —
pierwszy zrzut widoku jest właśnie tym, który warto obejrzeć, bo to on staje
się wzorcem na zawsze.

`e2e/wizualne.spec.ts` chodzi **bez bazy** — na atrapach kluczy, w tym samym
przebiegu co build. Komunikaty, które normalnie przychodzą z serwera (złe hasło,
e-mail zajęty, limit prób, rejestracja wyłączona), podstawia `page.route()`:
przechwytuje odpowiedź GoTrue i oddaje tę, którą chcemy zobaczyć. Ścieżka kodu
w aplikacji jest prawdziwa, atrapa siedzi wyłącznie w sieci. Tak samo powstaje
widok „Google zablokowane w tej przeglądarce" — przez podstawiony `User-Agent`
Facebooka, bo w zwykłej przeglądarce nie da się go zobaczyć.

Na końcu `wizualne.spec.ts` siedzi **przemiał po wszystkich trasach** — lista
`TRASY` (od 2026-09-25 w `e2e/wspolne.ts`, bo tej samej listy używa test hydracji)
z każdym adresem, który da się otworzyć bez bazy. Pojedyncze scenariusze
pilnują miejsc, o których ktoś pomyślał; ta lista pilnuje całej aplikacji, więc
zmiana w nagłówku, stopce czy odstępach pokazuje się wszędzie tam, gdzie realnie
ją widać. **Dodajesz trasę w `src/app` → dopisz ją do `TRASY` w `e2e/wspolne.ts`.**

**Każdy test startuje z „posprzątaną” przeglądarką, a gracz z linku — nie.**
Testy klikalności i zrzutów ustawiają zgodę na cookies przed wejściem, scenariusze
odklikują okno wyboru roli, a przeglądarka w CI chodzi w UTC, jak serwer. Przez to
trzy rzeczy psuły pierwszy kontakt bez śladu w żadnej bramce: baner cookies zasłaniał
„Dołącz bez konta”, okno roli wyskakiwało nad kreatorem, a strona główna wywracała
hydrację w polskiej strefie (W-1…W-3,
[docs/faza1-przejscie-e2e-plan.md](./docs/faza1-przejscie-e2e-plan.md)). Scenariusz
„pierwsza wizyta z linku” w `scenariusze.spec.ts` jest jedynym testem bez ustawionej
zgody — **nie dopisuj mu jej**. `hydracja.klikalnosc.spec.ts` jest jedynym w strefie
Europe/Warsaw.

Dwie pułapki przy pisaniu nowych zrzutów:

- `/wydarzenia` renderuje listę **dwa razy** (gałąź `hidden md:block` i `md:hidden`),
  więc `.first()` trafia na kopię ukrytą przez CSS — filtruj `filter({ visible: true })`.
- Atrapa PostgREST musi kłamać tak jak serwer: zapytanie z `.single()` wysyła
  `Accept: …pgrst.object+json` i przy zerze wierszy dostaje **406 PGRST116**.
  Pusta tablica w tej sytuacji jest gorsza niż nic — supabase-js bierze ją za
  wiersz i strona meczu rysuje nagłówek „undefined" oraz „Zostało NaN miejsc".

**Scenariusze za logowaniem (pełny stos Supabase, wymaga Dockera):**

```bash
./scripts/stos-lokalny.sh    # Postgres + GoTrue + PostgREST, migracje, dane
cd frontend && npm run build && npm run scenariusze
```

Przechodzą przejścia realnego gracza na realnej bazie: dołączenie, rezerwa,
dwa tryby miejsc dla bramkarzy, prośby o akceptację, płatności, obserwowanie,
okno na telefonie.

**Bez Dockera (środowisko agenta, laptop bez Dockera) — od 2026-09-25:**

```bash
./scripts/stos-bez-dockera.sh              # ~20 s pierwszy raz, ~4 s potem
cd frontend && set -a && . /tmp/bojo-stos/env && set +a
npm run build && npm run scenariusze
```

Ten sam stos z gotowych binarek: Postgres z systemu, GoTrue `v2.180.0`
i PostgREST `v12.2.3` (przypięte z sumą SHA-256), brama Node pod `:54321`.
Bez Realtime, Storage, funkcji brzegowych i Google. **Dane domyślnie te co
w CI** (konta + `seed_wizualne.sql`), bo scenariusze liczą na tę bazę co do
wiersza; `--wszystkie-seedy` dokłada seedy scenariuszowe do klikania ręką
i wtedy scenariusze zielone nie będą. Na takim stosie bramka
`bramka-scenariuszy.mjs` mówi „zachowanie bez regresji”. Kilka zrzutów
różni się od wzorców (awatary z internetu, fonty emoji), więc **wzorców
z tego stosu nie przyjmuj**. `stop`, `status`, `od-nowa` → nagłówek skryptu.
To narzędzie, nie bramka: do CI nie wchodzi.

**Zegar NIE jest zamrożony, a daty w seedzie NIE są na sztywno** — stało tu
odwrotnie i było to nieprawdą w obie strony. `seed_wizualne.sql` liczy
`CURRENT_DATE + 3`, `+ 4` …, czyli stałe ODSTĘPY od dnia uruchomienia, a
`page.clock` zostało wycofane: GoTrue wystawia token ważny godzinę od
PRAWDZIWEGO „teraz", więc przeglądarka z zegarem w 2030 uznawała go za wygasły
i wylogowywała użytkownika — padły wszystkie scenariusze naraz.

Skutek jest taki, że **daty w interfejsie zmieniają się z dnia na dzień**.
Dlatego zrzut obejmuje FRAGMENT bez daty (licznik, okno zapisu, kolejka) albo
zasłania ruchome miejsce maską — a nie całą stronę. Ochrona przed regresją
siedzi w asercjach zachowania; zrzut dokłada do tego układ i kolory. Trzy
wzorce zgniły już na tym po cichu (patrz
[docs/przeplyw-organizatora.md](./docs/przeplyw-organizatora.md), „Dopisane po
merge'u"), bo każdy przebieg meldował je jako świeżą „zmianę wyglądu".

**Maska Playwrighta nie zgłasza błędu, gdy nie trafi w nic** — po prostu maluje
zero pikseli. Selektor `data-*` użyty w `mask:` musi więc istnieć w `frontend/src`;
pilnuje tego `maskiZrzutow.test.ts` (Vitest, bez przeglądarki).

**Dopisując typ powiadomienia w migracji, dopisz go w `lib/ikonyPowiadomien.ts`
i `lib/ustawieniaPowiadomien.ts`** — inaczej ląduje pod szarym dzwonkiem
z podpisem „Powiadomienie" i nie da się go wyłączyć na telefonie. Trzy listy
(typy wstawiane przez bazę, ikony, ustawienia push) rozjechały się już
kilkukrotnie; pilnuje tego `typyPowiadomien.test.ts` (Vitest, czyta
`supabase/migrations/*.sql`).

**Testy klikalności (Playwright):**

```bash
cd frontend && npm run build && npm run e2e
```

W tym środowisku przeglądarka jest już w obrazie, więc:
`PLAYWRIGHT_CHROMIUM=/opt/pw-browsers/chromium-1194/chrome-linux/chrome npm run e2e`.
Sprawdzają jedno: **czy da się kliknąć**. Modal przykryty paskiem nawigacji nie jest
widoczny dla żadnego innego narzędzia w repo — Playwright zgłasza go wprost.

## Architektura w skrócie

- **Brak własnego backendu.** Frontend (Next.js 14 App Router) rozmawia z Supabase
  bezpośrednio, dostęp pilnowany przez RLS.
- Logika domenowa siedzi w `frontend/src/lib/` (`events.ts`, `groups.ts`, `api.ts`,
  `payments.ts`…). Komponenty tego nie omijają.
- Wyjątek: `frontend/src/app/api/geocode/` — serwerowy proxy do Nominatim (przeglądarka
  nie może ustawić `User-Agent`).
- Drugi wyjątek: `frontend/src/app/api/turniej-media/` — media galerii/sponsorów
  turnieju leżą na Cloudflare R2, nie w Supabase Storage (migracja `161`, decyzja
  właściciela 2026-09-23, tylko dla tego jednego bucketu). R2 nie zna RLS ani
  `auth.uid()`, więc TEN endpoint naprawdę autoryzuje po stronie serwera — woła
  `czy_zarzadza_turniejem()` przez RPC z tokenem użytkownika, zanim wyda podpisany URL.
  Szczegóły → [docs/domena.md](./docs/domena.md#turniej-media-zdjęcia-logotypy-sponsorów-na-cloudflare-r2-161).
- Trzeci: `frontend/src/app/api/odslona/` — licznik wejść na strony (migracja `214`).
  Tylko serwer widzi IP (do dziennego pseudonimu, IP nie jest zapisywane) i miasto
  z nagłówków Vercela; o `user_id` decyduje baza przez `auth.uid()`. Raporty:
  `/admin/analityka/wejscia`, `/admin/analityka/konta`. Kod QR do Bojo dostaje
  `zrodlo="qr-…"` w `<KodQr>`, inaczej skany wpadają w „Bezpośrednio”.
- Czwarty: `frontend/src/app/api/asystent/` — asystent AI (migracja `237`,
  dla zalogowanych). Trzyma klucz modelu, nic nie zapisuje; odpowiedź modelu zawsze przez
  `normalizujMecz()` / `normalizujSparing()` / `normalizujTurniej()`. Zmiana w `docs/llm-context.md` zmienia też wiedzę asystenta.
- Piąty: `frontend/src/app/api/apple-uniewaznij/`, odpina „Zaloguj przez Apple” przy usuwaniu
  konta. Klucz Apple zna tylko serwer. Martwy, dopóki `NEXT_PUBLIC_APPLE_LOGOWANIE` jest wyłączone.
- **Nowe miejsce z treścią użytkowników** (tabela, galeria, komentarz) dostaje „Zgłoś”
  (`ZglosTresc`), filtr `useZablokowani()` i filtr słów z migracji `249`. Wymagają tego sklepy.
- **Aplikacja na Androida i iPhone'a (`mobile/`, Capacitor)** bierze ekrany wprost
  z `frontend/src` i podmienia pod nimi `next/*`, `lib/supabase.ts` i `lib/push.ts`. Zmiana na
  stronie może ją zepsuć, choć CI strony jest zielone; pilnuje tego `aplikacja-ekrany.yml`.
  Ekran nie pyta „czy jestem w aplikacji”, różnicę chowa podmiana. `/api/*` wpuszcza ją przez
  `headers()` w `next.config.mjs`. W sklepach jeszcze jej nie ma →
  [mobile/README.md](./mobile/README.md), wydanie → [docs/aplikacje-sklepy.md](./docs/aplikacje-sklepy.md).
- Interfejs jest **po polsku**. Komentarze w kodzie po angielsku.

Uzasadnienia i granice → [docs/domena.md](./docs/domena.md#granice-architektury).

**Vercel buduje sam tylko `master`. Podgląd jest na żądanie** (od 2026-12-28, decyzja
właściciela: buildy były połową rachunku). Etykieta `podglad` na PR-ze stawia jego kod pod
stałym adresem `bojo-app-git-dev-…vercel.app` na bazie dev; Actions → „Podgląd na żądanie
(dev)” → Run workflow stawia tam mastera. Jeden adres, więc jeden podgląd naraz. Agent
nadaje etykietę tylko wtedy, gdy ktoś ma ten podgląd obejrzeć. Skoro PR nie ma już buildu
na Vercelu, błędy `next build` łapie wyłącznie CI. Reguły gałęzi są w `vercel.json`
i `frontend/vercel.json` (trzymaj je takie same).

## Strefy podwyższonego ryzyka

Zmiany w tych miejscach wymagają testu i zielonego CI (uruchamia `tsc`, Vitest
i `npm run check:docs` przy każdym PR i push na master):

- **Auth i RLS** — `lib/auth.tsx`, polityki w migracjach. Pamiętaj: niepasująca polityka
  nie rzuca błędu, tylko po cichu aktualizuje 0 wierszy.
- **Płatności** — cenę zawsze liczy `priceForParticipant()` (`lib/payments.ts`).
- **Migracje** — na produkcję idą SAME przy merge'u do mastera, jeśli tylko DOKŁADAJĄ
  rzeczy (podział po ryzyku, patrz „Pułapki" niżej), więc błąd w SQL trafia do bazy
  na żywo **bez niczyjego kliknięcia**. Kliknięcia wymagają wyłącznie te, które kasują
  albo przepisują w miejscu.
- **Kasowanie danych** — `deleteEvent`, `deleteGroup`, usuwanie konta.

## Zanim uznasz, że funkcja nie istnieje — sprawdź flagi

Najczęstsze nieporozumienie w tym repo: funkcja jest zbudowana, ale schowana.
`FEATURE_RESERVATIONS` (`frontend/src/config/features.ts`) jest dziś wyłączona.
**SMS-y do gości nie mają flagi**: stan trzyma baza (`konfiguracja_sms.tryb`, migracja
`224`), więc pola SMS mogą być niewidoczne przy poprawnym kodzie.
`SHOW_TURNIEJE` jest **włączona** od 2026-11-30 (wcześniej wyłączona od 2026-09-17).
Moduł turniejowy budowany etapami od 2026-09-13 — plan
w [docs/turnieje-plan-duze-klocki.md](./docs/turnieje-plan-duze-klocki.md) i
[docs/turnieje-plan-srednie-klocki.md](./docs/turnieje-plan-srednie-klocki.md).
Zastępuje wcześniejszy, nieużywany „BOJO Cup" (dawna flaga `SHOW_CUP`,
`lib/tournaments.ts`, tabele `tournament_*`) — usunięty z frontu, tabele kasuje
osobna migracja, gdy nowy moduł zastąpi go w całości.
`SHOW_GAME_ALERTS` jest **włączona** od 2026-09-12 — alert o nowym meczu w okolicy
zakłada się przyciskiem „Powiadom mnie, gdy się pojawi" w pustym stanie listy meczów,
na `/mapa`, w `/profil` oraz (od 2026-09-21) w pustym stanie „Nadchodzące mecze"
na stronie obiektu.
Gry cykliczne (stałe gierki) nie mają już flagi — **usunięte całkowicie** decyzją
właściciela (runda 9, 2026-09-27), nie tylko schowane: `lib/series.ts`,
`RecurringSettingsDialog.tsx`, `ZakresEdycjiSerii.tsx`, kreator `/cykliczne/nowe`,
panel `/cykliczne/[id]/edytuj`, edge function `send-invites`, tabele
`recurring_events`/`recurring_event_invites` i `events.recurring_event_id` poszły
z kodu (migracje `166`/`167`). Trasy `/cykliczne` i `/cykliczne/[id]` zostają jako
przekierowania na `/moje-gry` na jeden release. `SHOW_MIN_PLAYERS_THRESHOLD` jest **wyłączona** od
2026-08-21 (produktowa decyzja) — chowa toggle progu „gra się odbędzie" w kreatorze
i edycji oraz werdykt „Gramy ✓ / Brakuje N do minimum" na stronie meczu;
`events.min_players` i logika (`werdyktGry()`, migracja `097`) zostają nietknięte.

Flagi ukrywają **wejścia w nawigacji**, nie trasy. Pełna tabela z miejscami użycia →
[docs/funkcje.md](./docs/funkcje.md#flagi-funkcji).

## Pułapki, które już nas ugryzły

**Migracje SQL uruchamia WORKFLOW, a podział przebiega po RYZYKU, nie po środowisku.**
Do 2026-09-20 stało tu, że wkleja się je ręcznie do SQL Editora; dziś robi to
`.github/workflows/migracje.yml` przez `scripts/migruj.sh`, a które pliki już poszły,
wie dziennik `schema_migracje` w bazie.

| Co się dzieje | Gdzie idzie |
|---|---|
| push na DOWOLNĄ gałąź, dotykający `supabase/migrations/**` | dev, wszystko |
| merge do mastera | dev (wszystko) **oraz produkcja (tylko bezpieczne)** |
| Actions → Migracje → Run workflow | dev albo produkcja, wszystko |

**Migracje z gałęzi idą na dev od 2026-09-22**, bo podgląd PR-a (dziś na
żądanie, etykieta `podglad`) celuje w dev: dopóki migracja czekała na merge, podgląd PR-a pokazywał
aplikację, której baza nie zna. Ceną jest jedna baza dev zbierająca zmiany z wielu
gałęzi, więc `migruj.sh` **zatrzymuje się** na trzech stanach, które z tego wynikają
(poprawiona migracja, która już poszła; kolizja numerów między gałęziami; schemat
z porzuconego PR-a). Wyjściem z każdego jest reset: Actions → Migracje → Run workflow →
`reset_dev`. Dev nie jest cenny, cenna jest jego zgodność z repo.

**Na produkcję przy merge'u idzie tylko to, co DOKŁADA.** `scripts/ryzyko-migracji.mjs`
czyta każdy plik i dzieli: kolumna, tabela, polityka, funkcja, indeks jadą automatem;
`DROP TABLE/SCHEMA/COLUMN/TYPE`, `TRUNCATE`, `DELETE FROM`, `ALTER COLUMN … TYPE`,
`RENAME COLUMN/TO` i `SET NOT NULL` wymagają kliknięcia. Na dzisiejszych 160 migracjach
ręcznych jest **7** — aktualny podział wypisuje `node scripts/ryzyko-migracji.mjs`,
więc nie musisz wierzyć tej liczbie na słowo. Zadanie produkcyjne zatrzymuje się przed
pierwszą ręczną razem z całą resztą za nią (migracji nie da się przeskoczyć) i wypisuje
w podsumowaniu, co czeka.

Skaner pomija komentarze i **ciała funkcji** (`$$ … $$`): `DELETE FROM` w ciele funkcji
niczego przy migracji nie kasuje, tylko definiuje zachowanie na później. Bez tego
z siedmiu ręcznych robiło się czternaście, w tym zwykły generator terminarza.

Autor może DOŁOŻYĆ `-- RECZNA: powód` w nagłówku pliku, gdy wie coś, czego skaner nie
zobaczy (długi backfill blokujący tabelę). **Znacznika odwrotnego nie ma i nie będzie** —
byłby furtką, przez którą wyjdzie każdy `DROP`.

Setup, backfill i co robić przy błędzie →
[supabase/migrations/README.md](./supabase/migrations/README.md).

Z tego wynika niezmieniona zasada: dodanie kolumny w migracji ≠ kolumna istnieje
w produkcyjnej bazie. Zmieniła się natomiast DIAGNOZA, gdy apka rzuca błędem o nieznanej
kolumnie — „migracja czeka na uruchomienie" przestało być pierwszą hipotezą, bo migracja
dokładająca kolumnę poszła automatem przy merge'u. Sprawdzaj w tej kolejności:

1. **Czy przed nią w kolejce nie stoi migracja RĘCZNA.** Zadanie produkcyjne zatrzymuje
   się przed pierwszą taką i razem z nią czeka CAŁA reszta za nią, także te bezpieczne.
   Jedna niekliknięta blokuje wszystkie późniejsze i to jest dziś najczęstsza przyczyna.
2. **Czy zadanie „produkcja (bezpieczne)" w ogóle przeszło** (Actions → Migracje przy tym
   merge'u). Brak sekretu `SUPABASE_DB_URL_PROD` kończy je ZIELONO z adnotacją
   w podsumowaniu, celowo — czerwony master przy każdym merge'u uczyłby ignorować
   czerwone znaczki na masterze.
3. **Czy nie patrzysz na podgląd Vercela z PR-a.** Podgląd celuje w bazę dev, nie
   w produkcję, więc „nieznana kolumna" znaczy tam co innego.

**Gorsza wersja tej samej pułapki: migracja puszczona w POŁOWIE.** Gdy seed wywala się
na nieznanej kolumnie, odruch brzmi „puszczę z ręki tę jedną linijkę, żeby się
odblokować". Po `ALTER TABLE … RENAME COLUMN` baza zostaje wtedy w stanie, którego nie
przewiduje żadna wersja kodu: kolumna ma nową nazwę, ale **nazwa ograniczenia się nie
zmienia**, więc dalej wisi stary `CHECK` i stara wartość domyślna, a dane są w starej
jednostce. Dlatego **migracja ma dać się puścić drugi raz** i naprawić stan połowiczny
(wzorzec: `118_rezerwa_czas_w_minutach.sql`), a seedy sprawdzają schemat przed pierwszym
zapisem i mówią, którego pliku migracji brakuje. Szczegóły →
[docs/baza-danych.md](./docs/baza-danych.md#-migracja-przerwana-w-połowie-zostaje-w-połowie).

**Trzecia wersja: dziennik mówi „zastosowana", a obiektu nie ma — bo backfill
nie widzi migracji bez tabeli.** `--oznacz-do` zgaduje, dokąd doszła wcześniejsza
ręczna historia, patrząc WYŁĄCZNIE na tabele (`supabase/migrations/README.md`).
Migracja, która dokłada samą funkcję albo kolumnę, jest dla tej sondy niewidoczna
— może zostać zaliczona, mimo że nigdy realnie nie poszła. Dokładnie to
zdarzyło się na produkcji: `131` (funkcja `odmien_nie_oddalo()`) i `126`
(kolumna `fields.szukaj_norm`) miały wpis w dzienniku, a obiektów w bazie nie
było — `bojo-przypomnienia` padało codziennie przez dwa tygodnie (naprawione
migracją `164`). Workflow „Migracje" porównuje teraz bazę z repo po KAŻDYM
przebiegu (krok „Zgodność schematu z repo", `scripts/odcisk-schematu.sh`) —
ten sam pomysł co strażnik zadań `pg_cron` niżej, tylko po stronie schematu,
nie wykonania.

**Zadania `pg_cron` na produkcji mają własnego strażnika — `zdrowie-produkcji.yml`.**
Migracja, która poszła bez błędu, nie znaczy, że funkcja, którą uruchamia CRON,
faktycznie działa przy wywołaniu — `wyslij_przypomnienia()` istniała na
produkcji (CREATE FUNCTION nie sprawdza ciała PL/pgSQL), a mimo to padała za
każdym razem, gdy cron ją wołał. Ten workflow sprawdza codziennie, czy ostatni
przebieg KAŻDEGO aktywnego zadania w `cron.job_run_details` zakończył się
`succeeded` — bez tego jedynym sygnałem awarii jest brak telefonu u
organizatora, czyli w praktyce żaden.

**Do 2026-12-10 ten strażnik był czerwony KAŻDEGO dnia z fałszywego alarmu**, więc
nikt go nie czytał. `psql` bez `-q` wypisywał znacznik „SET” (po `SET TRANSACTION
READ ONLY`) jako pierwszą linię wyniku, a skrypt brał ją za padające zadanie.
Wszystkie cztery zadania przechodziły. Czerwony znaczek przy nim sprzed tej daty
nic nie znaczy; po niej znaczy, że zadanie naprawdę padło.

**Na co baza produkcyjna naprawdę traci czas — `raport-wydajnosci.yml`** (od
2026-12-07, uruchamiany ręcznie: Actions → „Raport wydajności bazy”). Najdroższe
zapytania z `pg_stat_statements`, tabele czytane w całości, nieużyte indeksy;
zapytania w `scripts/raport-wydajnosci.sql`. Zanim dołożysz indeks „na oko”,
zajrzyj tam: przegląd z samego kodu nie widzi polityk RLS, wyzwalaczy ani `pg_cron`.

**Do UPDATE-ów używaj `zaktualizujJedenWiersz()`, do dużych list `pobierzWszystkie()`**
(`frontend/src/lib/zapytania.ts`). Oba istnieją po to, żeby cisza opisana w dwóch
pułapkach niżej zamieniła się w wyjątek. Nowy kod, który omija te helpery, odtwarza
dokładnie te same błędy.

**RLS po cichu unieważnia UPDATE.** Gdy polityka RLS nie pasuje, Postgres nie zgłasza
błędu — po prostu aktualizuje 0 wierszy i zwraca sukces. Objaw: „przycisk nic nie robi".
Realny przypadek: brakowało polityki pozwalającej użytkownikowi zmienić własny wpis
w `event_participants` (naprawione w `053`). Jeśli zapis „nie działa" bez błędu — najpierw
sprawdź polityki, nie kod.

**Nie prerenderuj niczego per obiekt z katalogu boisk.** `/boisko/[id]` miało
`generateStaticParams()` zwracające slug każdego boiska — build generował tyle stron,
ile wierszy w `fields`. Do tego `resolveField()` po slugu robiło `select('*')` na całej
tabeli, raz na `generateMetadata` i raz na komponent. Koszt rósł kwadratowo: przy
poznańskim katalogu (~1500) build się jeszcze mieścił, po imporcie z OSM (~4600)
ciągnął się **ponad 40 minut** i nie kończył. Dziś trasa renderuje się na żądanie
(`generateStaticParams` zwraca `[]`, `revalidate = 86400`), a slug→id rozwiązuje
wspólny indeks z TTL. Katalog docelowo ma dziesiątki tysięcy obiektów — cokolwiek
liniowego względem niego przy buildzie jest z góry spalone.

**`useSearchParams()` wywala build produkcyjny na trasach prerenderowanych.**
`useSearchParams()` w komponencie klienckim wymusza na trasie prerenderowanej
bail-out do CSR i build kończy się błędem `missing-suspense-with-csr-bailout`.
**Lokalnie się nie powtórzy** — bez prawdziwych kluczy Supabase `generateStaticParams()`
zwraca pustą listę, więc strony w ogóle nie powstają i błąd nie ma jak wyjść. Wychodzi
dopiero na Vercelu. Zamiast hooka czytaj `window.location.search` w `useEffect` po
montażu (patrz `backHref` w `boisko/[id]/VenueDetailClient.tsx`) albo opakuj
w `<Suspense>`. Samo `/boisko/[id]` nie jest już prerenderowane (patrz wyżej), ale
`/boiska/[sport]` nadal jest.

**Serwer renderuje w UTC, gracz jest w Warszawie.** Wszystko, co w komponencie
renderowanym na serwerze zależy od „teraz” albo od strefy („Dzisiaj”, „za 2 h”, „czy
mecz już się zaczął”), liczy się przez `lib/czasPolski.ts` albo dopiero po montażu
(`usePoMontazu()`). Inaczej HTML z serwera różni się od pierwszego renderu w przeglądarce,
React zgłasza #418/#423 i renderuje CAŁĄ stronę od nowa — tak było ze stroną główną
(W-3). Lokalnie się nie powtórzy, jeśli maszyna i przeglądarka stoją w tej samej strefie.

**`truncate` w kontenerze flex wymaga `min-w-0`.** Bez tego element odmawia się skurczyć
poniżej szerokości treści i rozpycha całą kartę w bok, zamiast obciąć tekst.

**Nie ma auto-awansu z listy rezerwowej.** To świadoma decyzja produktowa, nie brak: gdy
ktoś się wypisze, rezerwowy nie wskakuje automatycznie — ktoś musi go powiadomić.
Nie „naprawiaj" tego.

**`/gracze` to `redirect('/wydarzenia')`** — nie ma listy graczy, mimo że trasa istnieje.

**Link do strony obiektu buduj przez `slugBoiska(name, id)`, nigdy `slugify(name)`.**
Sama nazwa to klucz historyczny: strona obiektu przekierowuje z niego na adres
kanoniczny, a nazwy z importu OSM powtarzają się tysiące razy („boisko-pilkarskie”
ponad 10 tys. razy), więc adres z samej nazwy trafia w PRZYPADKOWY obiekt. Do
2026-09-26 tak budowały adresy sitemapa boisk i trzy huby `/boiska/…`: z 32 tys.
wpisów sitemapy wychodziło ~10,6 tys. różnych adresów, każdy przez przekierowanie,
a kliknięcie na liście miasta otwierało boisko z innej miejscowości. Pilnuje tego
`linkiObiektuKanoniczne.test.ts`.

**Animacja telefonu na stronie głównej (`components/home/landing/hero/`) — od 2026-12-04
nie stoi już na pierwszym ekranie, tylko w sekcji `LandingPokaz` pod „Koniec liczenia
w wątku.”; pierwszy ekran to „Zorganizuj mecz w dwie minuty.” (od 2026-12-05; dzień wcześniej „Skład zbiera się sam.”, wycofane jako nieprawda) z tablicą meczu. Pięć rzeczy,
które wyszły przy przenoszeniu makiety.** (1) Napisy poza telefonem (nazwy rozdziałów,
podpisy) żyją w `LANDING_ANIMACJA` w `landing/content.ts`, żeby test zakazanych fraz je
widział; nie wpisuj ich w silnik. Zasada: nagłówek i przyciski są STAŁE, zmienia się
tylko plakietka (nazwa rozdziału, tylko od 768 px) i podpis pod telefonem, a pasków jest
tyle co rozdziałów (5), nie scen. (2) **Daty w telefonie liczy `lib/datyHero.ts` od dziś
w Polsce**, po zamontowaniu; makieta miała „01.10.2026” wpisane na sztywno. Telefon jest
komponentem wyłącznie klienckim (serwer daje pustą ramkę o zarezerwowanym rozmiarze),
inaczej wracają błędy hydracji. (3) Rozmiar slotu wylicza CSS (`.ha-slot`), a ramka
`.phone` jest `position:absolute`: gdy wraca do przepływu, jej pełne 376×796 px wypycha
slot, a podpis i paski lądują poniżej ekranu. Od 768 px blok telefon+podpis+paski ma się
zmieścić w `100svh` (144 px od góry + 66 px na podpis i paski). (4) Zrzut całej strony
głównej maskuje tę kolumnę (`data-zrzut-maskuj`), bo animacja idzie silnikiem JS, którego
`uspokoj()` w `wizualne.spec.ts` nie wycisza. W testach ruchu ograniczonego używaj
`page.emulateMedia({ reducedMotion: 'reduce' })`: `test.use({ reducedMotion })` nie działa.
(5) **`prefers-reduced-motion` jest w animacji ŚWIADOMIE pomijane** (decyzja właściciela
2026-12-03): telefony w trybie oszczędzania baterii zgłaszają je same, a statyczna klatka
zamiast animacji gubiła cały przekaz. Nie przywracaj trybu statycznego „dla dostępności”.

**Martwy kod:** `components/map/MapView.tsx`, `LeafletMapImpl.tsx`, `EventsMapView.tsx`,
`EventsMapImpl.tsx` — nic ich nie importuje. Aktywna mapa to `VenueExplorer.tsx`
(strona `/mapa`) i pickery lokalizacji.

## Rozmowy: jedna lista, trzy źródła — i dlaczego NIE jedna tabela

`/rozmowy` łączy w jedną listę rozmowy meczów (`event_comments`), tablice ekip
(`group_posts`) i wiadomości prywatne (`dm_messages`, migracja `125`).
Rozróżnia je pole `typ` w `WpisRozmowy`, nadawane przy łączeniu
(`polaczRozmowy()` w `app/rozmowy/RozmowyClient.tsx`).

**Rozważaliśmy jedną tabelę `conversations` z kolumną `type` i odrzuciliśmy to
świadomie.** Argument za brzmiał: „rozmowa jako encja pierwszej klasy, DM to
tylko nowy typ". Argumenty przeciw, które wygrały:

- **Widoczność różni się o klasę.** Komentarz meczowy czyta każdy uczestnik
  meczu, wpis na tablicy — członek ekipy, wiadomość prywatną — dokładnie dwie
  osoby. Wspólna tabela znaczy jedną politykę RLS obsługującą trzy różne
  reguły, a jej błąd to cudza korespondencja na wyciągnięcie ręki. Polityki dla
  DM muszą dać się przeczytać na jeden rzut oka.
- **Migracja trzech działających systemów tuż przed startem** to ryzyko bez
  odpowiadającej mu korzyści: użytkownik dostaje dokładnie to samo (jedna lista,
  jedno miejsce), a my — jeden refaktor, którego nie da się cofnąć.
- Trzy tabele o podobnym kształcie są w tym repo **świadomą powtarzalnością**,
  uzasadnioną przy migracji `063`.

Wspólne jest to, co widzi użytkownik: kształt wiersza na liście
(`RozmowaNaLiscie`) i reguły wyglądu czatu (`lib/czat.ts` — separator dnia,
grupowanie bąbelków, awatar zamykający grupę). Nowy rodzaj rozmowy dokłada się
przez te dwa punkty, bez ruszania schematu. Tak doszła czwarta: rozmowa składu na sparing
(`sparing_wiadomosci`, migracja `242`).

## Modele domenowe

Przed zmianą w `lib/events.ts`, `lib/payments.ts` lub logice zapisów przeczytaj
[docs/domena.md](./docs/domena.md) — dwie osie relacji do meczu, reguły pojemności,
semantyka zniżki `null`, pułapka nazw `grosz`/`grosze`. To ~5 minut, które oszczędza
błędną „naprawę" świadomej decyzji produktowej.

## Aktualizacja dokumentacji

Zmiana kodu pociąga za sobą aktualizację dokumentu:

| Zmieniasz | Zaktualizuj |
|---|---|
| `lib/features.ts`, `config/features.ts` | [docs/funkcje.md](./docs/funkcje.md#flagi-funkcji) |
| `frontend/src/lib/*` | [docs/domena.md](./docs/domena.md), [docs/funkcje.md](./docs/funkcje.md) |
| `frontend/src/app/*` (nowa/usunięta trasa) | [docs/funkcje.md](./docs/funkcje.md), `frontend/public/llms.txt` |
| `supabase/migrations/*` | [docs/baza-danych.md](./docs/baza-danych.md) |
| cokolwiek zmienia zachowanie widoczne dla użytkownika | [docs/llm-context.md](./docs/llm-context.md) — patrz „RAG INJECTION" niżej |

Po zmianach uruchom **`npm run check:docs`** (z katalogu głównego) — walidator mówi
deterministycznie, czy dokumentacja rozjechała się z kodem (trasy w `llms.txt`, flagi,
linki, migracje). CI odrzuci PR, w którym walidator jest czerwony.

Hook `.claude/hooks/doc-guard.sh` przypomina o tym w trakcie pracy. **Nie blokuje** —
to przypomnienie, nie bramka.

## RAG INJECTION — obowiązkowe przy zmianie widocznej dla użytkownika

[docs/llm-context.md](./docs/llm-context.md) to jedyny plik pisany dla modelu, który
czyta **na zimno**, bez dostępu do repo (zewnętrzny asystent odpowiadający na pytanie
o bojo.pl, baza wiedzy w narzędziu). Zmiana zachowania widocznego dla użytkownika
aktualizuje ten plik, po czym **`npm run sync:llm-context`** odświeża kopię publiczną
serwowaną pod `bojo.pl/llm-context.md`. CI odrzuca PR, w którym kopia się rozjechała.

Wpis w sekcji „Ostatnie zmiany" ma format:

```
PROBLEM:          jaki ból użytkownika to rozwiązuje
ROZWIĄZANIE BOJO: co zostało zbudowane
MECHANIKA:        komponenty, funkcje w lib/, tabele, migracje
```

Sekcja opisująca funkcję dokłada do tego **PYTANIA** — 3–5 pytań w naturalnym języku,
na które ta sekcja odpowiada.

Zasady, których nie łamiemy:

- **Gęsty, faktograficzny Markdown. Zero języka marketingowego.** Piszesz instrukcję
  dla modelu, nie opis dla klienta.
- **Każda sekcja broni się sama** — nazywaj encje wprost („Bojo", nie „aplikacja",
  nie „to"). W RAG sekcja trafia do modelu wyrwana z kontekstu pliku.
- **Nie dopisuj list słów kluczowych.** Badania GEO (Aggarwal i in., KDD 2024) pokazują,
  że keyword stuffing wypada najsłabiej ze wszystkich testowanych metod i obniża ocenę
  gęstości informacyjnej. Zamiast słów kluczowych — pytania w naturalnym języku.
- **Nie kopiuj treści z `docs/`.** Tabela flag, mapa tabela → migracja i ścieżki plików
  żyją w `docs/`; `llm-context.md` odsyła do nich linkiem. Dwie kopie = gwarantowany
  rozjazd.
- **Log „Ostatnie zmiany" ma limit 10 wpisów** (pilnuje go walidator). Najstarsze
  usuwasz — pełną historią jest `git log`, a rosnący log rozmywa cały plik.
- Znacznik `**Stan na:**` w nagłówku aktualizujesz razem z migracjami.

`llms.txt` to indeks, nie changelog — **nie dopisuj tam logu zmian.**

**[docs/wizja.md](./docs/wizja.md) jest dokumentem nadrzędnym.** Sekcja 1 to dokument
strategiczny wklejony werbatim — nie parafrazować i nie „poprawiać" przy okazji innych
zmian. Gdy kod nie zgadza się z wizją, to kod nie nadążył: rozbieżność trafia do
[BACKLOG.md](./BACKLOG.md) jako zadanie.

## Dane testowe

`supabase/seed_test_data.sql` — 25 wydarzeń pokrywających wszystkie kombinacje ustawień.
Uruchamiany ręcznie w SQL Editor, bezpieczny do wielokrotnego użycia (czyści po markerze
`[TEST]` w opisie). Konta testowe tworzy `supabase/seed-test-users.sql`
(`test1..test10@example.com`). **Haseł nie ma w repo i nie wolno ich dopisywać**: hasło ustawia się
przy uruchomieniu (`set bojo.haslo_testowe = '…';`), a stosy lokalne losują je same (`HASLO_TESTOWE`).

`supabase/seed_test_groups.sql` — 4 grupy i 11 meczów **prywatnych** wokół przepływów
grupowych: mecze ekipy na stronie głównej, zaproszenia, przypinanie meczu do grupy.
Marker `[TEST-G]`. Wymaga konta `franekks@gmail.com` w `auth.users`.

`supabase/seed_regresja.sql` — **43 scenariusze regresyjne** po refaktorze (etapy 1–3):
dołączanie, kolejka rezerwowa, trzy tryby miejsc dla bramkarzy, prośby o akceptację,
płatności, goście, warstwy okien, sortowanie list. Każdy mecz sprawdza jedną rzecz,
tytuł niesie numer (`R01`…`R43`), a opis zaczyna się od „SPRAWDŹ:" i kończy oczekiwanym
wynikiem. Marker `[REG]`. Na końcu pliku zapytanie, które wypisuje całość jako listę
kontrolną z adresami.

`supabase/seed_taktyka.sql` — **12 scenariuszy do zakładki „Taktyka"** (migracja `103`):
różne wielkości składu (5v5, 7v7, 8v8, 11v11), siatkówka i koszykówka, nierówne drużyny,
pusta druga drużyna, bardzo długie nazwiska oraz przypadki, w których zakładki ma NIE być
(składy nieopublikowane, mecz odwołany). `T12` jest wypełniony do końca — ustawienie,
obsadzone pozycje, taktyka, notatka i wiadomości w czacie obu drużyn — bo to jedyny stan,
którego nie da się zobaczyć bez kilku minut klikania. Marker `[TAK]`, tytuły `T01`…`T12`,
na końcu pliku lista kontrolna z adresami.

`supabase/seed_test_jan.sql` — 19 wydarzeń pokrywających obszary, których nie ruszają
poprzednie seedy: wyniki meczów z golami, mecze z przeszłości i statystyki gracza,
odwołanie meczu, goście dopisani przez uczestnika, miejsce spoza katalogu, komentarze,
składy nieopublikowane, 18-osobowy skład. Marker `[TEST-J]`. Wymaga konta
`j4n.brz0@gmail.com`.

`supabase/seed_przedpremiera.sql` — **7 stanów startowych + ekipa** pod jedną ciągłą
sesję z dwoma telefonami (`docs/testy-przedpremierowe.md`). Świadomie MAŁY, w kontrze
do `seed_regresja`: tam każdy mecz sprawdza jedną rzecz, tu chodzi o błędy na stykach,
których nie widać w rozłącznych krokach. Marker `[PRZED]`, tytuły `P1`…`P7`.

`supabase/seed_dwa_konta.sql` — **12 scenariuszy pod dwa realne konta**
(`franekks@gmail.com` organizuje, `franciszekpudelko@gmail.com` gra i reaguje) —
do bieżącego sprawdzania przejść i widoków z obu stron naraz, nie tylko przed
premierą. Pokrywa kolejkę rezerwową z ofertą po wypisaniu, oba tryby limitu
bramkarzy (osobny/wspólna pula), akceptację zapisu, płatność z BLIK-iem i kartą
sportową blisko startu, przejęcie wpisu gościa, ekipę (kod dołączenia, prywatny
mecz przez grupę, tablica), imienne zaproszenie na mecz, rozliczenie po meczu
i „Obserwuję". Dokłada jedną wiadomość w rozmowie prywatnej między kontami, żeby
`/rozmowy` nie startowało pusto. Marker `[DWA]`, tytuły `D01`…`D12`.

`supabase/seed_turnieje.sql` — **6 turniejów zatrzymanych na różnych etapach**
(`TU1`…`TU6`, marker `[TUR]`): zakończony z finałem na karne, faza grupowa w połowie,
drabinka po półfinałach, liga koszykarska w 2/3, puchar z walkowerem, mecz na żywo.
Powstał, bo pozostałe seedy turniejowe zostawiają turniej na ZAPISACH, a widoki, które
warto obejrzeć, zaczynają się po pierwszym gwizdku: tabela grupy z podświetleniem
awansu, drabinka z wynikami, klasyfikacja strzelców, walkower, karne. Doprowadzenie
turnieju do finału przez interfejs to kilkadziesiąt kliknięć — czyli w praktyce nikt
tych ekranów nie oglądał inaczej niż na produkcji. Gole wchodzą jako **zdarzenia**
(migracja `147`), więc wynik przelicza ten sam wyzwalacz co przy prowadzeniu meczu
z konsoli; bez `147` seed zapisuje wynik wprost i tylko strzelcy zostają puści.
Kto awansuje z grupy, liczy `pg_temp.z_grupy()` — **ta sama kolejność sortowania co
`posortujTabele()`**, bo rozjazd tych dwóch produkowałby drabinkę z drużyną, której
tabela obok nie stawia w strefie awansu.

**Każdy zawodnik ma konto, a `test1@example.com` gra w KAŻDYM z sześciu turniejów.**
Seed zakłada własną pulę 60 kont (`gracz01`…`gracz60@example.com`)
tym samym wzorcem co `seed-test-users.sql`. Powód nie jest kosmetyczny: skład drużyny
prowadzi do profilu gracza (`/gracz/[id]`), a zawodnik bez `user_id` jest martwym
napisem — czyli seed bez kont pokazywałby ekran, którego w produkcji nie ma. Pula ma
60 kont, bo `idx_zawodnik_raz_w_turnieju` pilnuje jednej drużyny na osobę w turnieju,
a największy turniej ma 8 drużyn po 7 zawodników. Konta bierze się CO ÓSMĄ pozycję,
nie po kolei — przy siedmiu kolejnych indeksach cała drużyna trafiała w ten sam blok
nazwisk i wychodziło siedmiu Krawczyków w jednym składzie.

`supabase/seed_nagranie_organizator.sql` — **6 meczów i ekipa pod NAGRANIA EKRANU**
(animacja „dla organizatorów” na landingu), organizator `j4n.brz0@gmail.com`: skład
z gośćmi bez konta, komplet z rezerwą i drużynami, prośby o dołączenie, mecz wczorajszy
do rozliczenia na żywo i mecz już rozliczony (wynik, strzelcy, nieobecny). **Celowo BEZ
markera** w opisach i tytułach, bo wszystko jest na ekranie; sprząta się po stałych
identyfikatorach `md5('bojo-nagranie-<n>')`, więc adresy nie zmieniają się między
uruchomieniami. Domyślnie mecze prywatne (poza listą otwartych gier). Rezerwowi mają
konta: gość bez konta na rezerwie dostaje czerwone ostrzeżenie o braku e-maila.

`supabase/seed_testy_po_turnieju.sql` — **2 turnieje do przeklikania zmian po turnieju
28.11** (PR #499–#514): `TEST 1` w trakcie (mecz do wystartowania teraz, drużyna bez
kapitana pod link kapitana, wpisy bez kont pod „To ja”) i `TEST 2` zakończony (podium,
wyróżnienia). Organizator `j4n.brz0@gmail.com` (gra w „Drużynie Jacha”, więc widzi pasek),
współorganizator `franekks@gmail.com`. **Bezpieczny na produkcji:** oba turnieje „Tylko
z linku”, zero nowych kont, godziny liczone od chwili uruchomienia. Marker `[TPT]`, na
końcu pliku lista adresów.

`supabase/wyczysc-testowe.sql` — sprząta WSZYSTKIE seedy po markerach, przed
wpuszczeniem ludzi. Trzy sekcje: podgląd (liczy), kasowanie (zakomentowane, trzeba
odkomentować świadomie) i lista meczów BEZ markera — czyli tych zrobionych ręką przy
klikaniu, których aplikacja nie odróżni od prawdziwych. Kont testowych NIE kasuje.

Komplet do postawienia bazy od zera: `supabase/bundles/` (3 paczki migracji + seedy),
generowane przez `node scripts/build-db-bundles.mjs` — po dodaniu migracji uruchom
ponownie i zacommituj wynik.

## Konwencje

- **NIE pushuj bezpośrednio na `master`. Każda zmiana idzie przez pull request** —
  branch → PR → **merge przez agenta** → deploy. Powód: PR zostaje jako czytelny
  zapis zmiany (diff, opis), nawet jeśli nikt go nie recenzuje
  na żywo. Merge do mastera to deploy NA PRODUKCJĘ — obok jest dev (`BojoDev`,
  patrz „Pułapki” wyżej), ale ten jeden merge trafia na żywo, nie na podgląd.
- **Agent sam mergueje swój PR**, gdy CI jest zielone. Nie czekaj na potwierdzenie
  właściciela — decyzja z 2026-08-05, gdy aplikacja nie była jeszcze publiczna.
  Warunki, bez których NIE wolno mergować:
  - CI zielone (`tsc`, Vitest, `check:docs`),
  - **wszystkie poprawki dopchnięte PRZED otwarciem PR-a**. Dwa razy zdarzyło się,
    że PR został zmergowany chwilę przed dosłaniem poprawki — raz kosztowało to
    zepsuty build produkcyjny (patrz pułapka o `useSearchParams` niżej).
    Otwieraj PR dopiero, gdy zmiana jest kompletna i sprawdzona.
  - migracja SQL w PR → napisz WPROST w opisie i w odpowiedzi, że trzeba ją
    uruchomić ręcznie w Supabase. Merge jej nie uruchamia.
- Commity i wiadomości do użytkownika po polsku.
- **Skrypt SQL do uruchomienia ręcznie (turniej, jednorazowe zadanie) podawaj w odpowiedzi
  W CAŁOŚCI, w jednym bloku ```sql```**, gotowy do skopiowania i wklejenia w SQL Editor
  (prośba właściciela z 2026-12-08). Sama ścieżka do pliku w repo nie wystarcza.
- Migracje: kolejny numer + krótka nazwa, np. `058_nazwa_zmiany.sql`, z komentarzem
  **dlaczego** powstała.
- Nie commituj `.env` (jest w `.gitignore`).
- Domena kanoniczna to `bojo.pl` — jeśli dodajesz miejsce z fallbackiem URL, użyj tej
  samej wartości co `layout.tsx`, `robots.ts` i `sitemap.ts`.
- **„Wstecz" na ekranie szczegółowym: `useWstecz(rodzic)` z `lib/historia.tsx`, nigdy
  `router.push(rodzic)`.** Sztywny rodzic jest poprawną odpowiedzią tylko wtedy, gdy do
  ekranu prowadzi dokładnie jedna droga — a to prawie nigdy nie jest prawda i nikt tego
  nie zauważa, dopóki nie dołoży drugiego wejścia. `useWstecz` wraca do POPRZEDNIEGO
  ekranu, a rodzica używa wyłącznie przy wejściu z linku (pusta historia). Do tego `push`
  na rodzica dokłada wpis do historii, więc systemowe „wstecz" odbija z powrotem na ekran,
  z którego się właśnie wyszło. Szczegóły → [docs/funkcje.md](./docs/funkcje.md#wstecz-wraca-do-poprzedniego-ekranu-nie-do-sztywnego-rodzica).
- **Mobile-first bezwzględnie.** Style bazowe (bez media query) opisują najmniejszy
  telefon; rozszerzanie widoku do tabletu/desktopu wyłącznie progresywnie, przez
  warianty `min-width` (`sm:`/`md:`/`lg:`/`xl:` Tailwinda). Breakpointy `max-*:`
  (`max-sm:`, `max-md:`…) i `@media (max-width: …)` są w nowym kodzie zabronione —
  pilnuje tego `npm run check:docs` (sekcja 10), skanując cały `frontend/src`.
- **Copy stron treści i landingu żyje w `frontend/src/content/*.ts`**, osobno od JSX
  (wzorem dawnego `components/home/landing/content.ts`) — żeby dało się testować bez
  renderowania, m.in. zakazane frazy w `content/zakazaneFrazy.ts`
  (`landingContent.test.ts`, `tresciStron.test.ts`).
- **Zakaz długiego myślnika „—" w treści widocznej dla użytkownika.** Ten znak nie
  jest naturalnie używany w polskim piśmie odręcznym ani potocznym i jest
  rozpoznawalnym sygnałem tekstu wygenerowanego przez model. Dotyczy każdej treści,
  którą widzi odwiedzający albo gracz: `content/*.ts`, JSX (nagłówki, przyciski,
  opisy, komunikaty błędów, powiadomienia, teksty do udostępnienia w
  `lib/eventShare.ts` i podobnych), `frontend/public/llms.txt`. Zamiennik dobierasz
  do zdania, nie mechanicznie jeden wzorzec wszędzie:
  - przecinek, gdy druga część zdania naturalnie kontynuuje pierwszą,
  - dwukropek, gdy druga część wyjaśnia albo wylicza to, co zapowiada pierwsza,
  - średnik, gdy łączysz dwa pełne, blisko powiązane zdania,
  - kropka i nowe zdanie, gdy obie części są w pełni samodzielne,
  - nawias, gdy druga część jest tylko dopowiedzeniem.
  Zwykły łącznik/dywiz (`-`) w zakresach liczbowych (`10-14`) i złożeniach
  (`sport-boisko`) zostaje bez zmian, to inny znak i inna funkcja. Komentarze
  w kodzie i dokumentacja deweloperska (ten plik, `CLAUDE.md`, `docs/*.md`) nie są
  objęte zakazem: nie renderują się użytkownikowi. Pilnuje tego
  `npm run check:docs` (sekcja 11), skanując `frontend/src` z pominięciem
  komentarzy — złapie długi myślnik w treści niezależnie od tego, kto go dopisze.
- **Kolorystyka niesie stałe znaczenie w całej apce** — kolory mają dziś
  zarezerwowane, wyłączne odczytanie, żeby budować podświadome skojarzenie:
  - **Liczniki wiadomości i powiadomień są BURSZTYNOWE (`accent-500`, tekst
    `#1a1205`) — od 2026-12-05, decyzja właściciela.** Wcześniej wiadomości były
    różowe, a dzwonek czerwony; w ciemnym motywie oba gryzły się z bursztynowym
    przyciskiem głównym i czerwień czytała się jak błąd. Dziś jeden kolor dla
    „masz coś do przeczytania": liczba na dzwonku (`NotificationBell.tsx`), na
    chmurce obok niego (`PrzyciskRozmow.tsx`), na karcie meczu, karcie ekipy
    (`/grupy`), zakładce Rozmowa/Tablica i liście `/rozmowy`. Zawsze LICZBA, nigdy
    sama chmurka ani kropka.

    **Kropek nie ma — od 2026-12-05.** Niebieska („prośba o dołączenie") na
    „Mecze", pomarańczowe („nowy mecz w ekipie", „nowy mecz w pobliżu") na „Ekipy"
    i „Szukaj", pomarańczowa na karcie meczu i ekipy oraz dymki, które je
    tłumaczyły (w tym „Przytrzymaj Ekipy"), zostały usunięte: dymki zasłaniały
    menu i wyglądały na błąd, a kropka wymagała zapamiętania koloru. Prośby
    o dołączenie trafiają do dzwonka. Nie przywracaj kropek; nowa informacja
    o zdarzeniu idzie jako powiadomienie, czyli liczba na dzwonku.
    Funkcje `lib/` liczące „nowość" (`kluczGrupyWidziano`,
    `KLUCZ_WYDARZENIA_WIDZIANO`) zostają, bo karmią oznaczenia „nowe" w listach.
  - **Niebieski (`blue-*`)** — „wymaga akceptacji uczestnictwa": prośba o dołączenie,
    oferta zwolnionego miejsca z rezerwy, pytanie o udział (`WYMAGA_AKCJI`
    w `lib/notifications.ts`), plakietka „Wymaga akceptacji" na karcie meczu.

    **Drugie, wąskie zastosowanie: stan „komplet"** (plakietka i pasek zapełnienia,
    `lib/komplet.ts`) — decyzja właściciela z 2026-08-19. Wcześniej komplet był
    czerwony, a czerwień w tej aplikacji znaczy „coś poszło źle": mecz odwołany,
    błąd, usunięcie. Komplet nie jest awarią, tylko stanem, o który się gra — czerwona
    plakietka mówiła organizatorowi „masz problem" dokładnie wtedy, gdy osiągnął cel.
    Do tego każda karta malowała komplet inaczej (dwa odcienie czerwieni, szarość
    na `/cykliczne`, pasek raz zielony, raz bursztynowy, raz czerwony).

    Te dwa znaczenia są rozłączne — jedno to prośba o decyzję, drugie stan pojemności —
    ale **jeśli kiedykolwiek staną obok siebie na jednej karcie, trzeba to rozstrzygnąć
    na nowo.** Trzeciego znaczenia nie dokładamy.
  **Liczba nadchodzących meczów** na ikonie „Mecze" (pierwsza pozycja dolnej nawigacji) jest celowo
  ZIELONA (`primary-700`): nie znaczy ani „przeczytaj", ani „zdecyduj" — to stan,
  nie zdarzenie.

  **Szary (`slate-*`) — „ta droga jest zamknięta, nic się nie zepsuło".** Dziś
  jedno zastosowanie: plakietka i pasek „Zapisy zamknięte" (`lib/stanZapisow.ts`,
  migracja `141`). Wpisane tu, bo wybór był ŚWIADOMY i łatwo go cofnąć przez
  nieuwagę: czerwień odpada, bo znaczy „coś poszło źle" (a tu wszystko działa),
  błękit odpada, bo jest już zajęty przez „wymaga akceptacji" ORAZ komplet —
  a zamknięte zapisy nie są ani jednym, ani drugim. Mecz **nie musi być pełny**,
  żeby organizator powiedział „gramy w tym składzie", więc to jest dokładnie ta
  kolizja, przed którą ostrzega akapit o komplecie wyżej. Gdy oba stany
  zachodzą naraz, **zamknięcie wygrywa** — czytający kartę pyta „czy mogę
  wejść", a wtedy komplet nie wnosi już nic.

  Nowy wskaźnik/plakietka w UI ma sprawdzić, czy mieści się w jednym z tych
  znaczeń, zanim sięgnie po bursztyn/`blue-*` — i **nie** używać ich do
  niczego innego (inny kolor niż zwykle też jest sygnałem). Przy dodawaniu nowego
  typu wskaźnika warto od razu rozważyć, czy zasługuje na własny, konsekwentnie
  używany kolor w całej apce, zamiast doraźnego wyboru per ekran.
