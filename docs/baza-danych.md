# Baza danych

159 plików migracji w `supabase/migrations/` (numeracja sięga dziś `161` — dwa numery
tuż przed `082` są celowo puste, patrz git blame). Dokładna liczba: `ls supabase/migrations/*.sql | wc -l`,
nie warto jej tu zamrażać. Modele domenowe →
[domena.md](./domena.md).

---


## ⚠️ Migracje uruchamia się RĘCZNIE

Pliki w `supabase/migrations/` trzeba **wkleić do Supabase → SQL Editor**, kolejno wg
numeracji. **Nic nie robi tego automatycznie** — nie ma CI, nie ma `supabase db push`
w pipelinie.

**Dodanie kolumny w pliku migracji ≠ kolumna istnieje w bazie.** Jeśli aplikacja rzuca
błędem o nieznanej kolumnie, pierwsza hipoteza brzmi: migracja nie została puszczona.

**Stanu bazy produkcyjnej nie da się odczytać z repo.** Numer ostatniej migracji w repo
mówi tylko, co zostało napisane — nie co zostało zastosowane.

Da się natomiast zapytać samą bazę: **`supabase/zapytania/stan-migracji.sql`** wypisuje,
których migracji w niej brakuje (po jednym znaczniku na migrację — tabela albo kolumna),
brakujące na górze. Wklej do SQL Editora, gdy aplikacja mówi „Could not find the '…'
column of '…' in the schema cache" — ten komunikat pochodzi od PostgRESTa i znaczy albo
„migracja nie została puszczona", albo „została, ale API nie odświeżyło schematu"
(wtedy: `NOTIFY pgrst, 'reload schema';`).

### ⚠️ Migracja przerwana w połowie zostaje w połowie

Ręczne uruchamianie ma drugi, gorszy tryb awarii niż „nie puszczono migracji":
**puszczono jej kawałek.** Realny przebieg (sierpień 2026): seed wywala się na
`column reserve_claim_minutes does not exist`, ktoś puszcza z ręki samą pierwszą
linijkę `118` (`ALTER TABLE … RENAME COLUMN`), żeby się odblokować — i baza
zostaje ze stanem, którego nie przewiduje ani stara, ani nowa wersja kodu:
kolumna ma nową nazwę, ale **`ALTER TABLE … RENAME COLUMN` nie zmienia nazwy
ograniczenia**, więc wisi na niej dalej `CHECK 1..72` z `058`, wartość domyślna
`3` i wartości liczone w godzinach. Następny komunikat brzmi już
`violates check constraint events_reserve_claim_hours_check` i nie ma w nim ani
słowa o tym, że przyczyną jest niedokończona migracja.

Stąd dwie zasady, obie już wdrożone:

- **migracja ma dać się puścić drugi raz** (patrz „Konwencja nowych migracji"),
  i to tak, żeby doprowadziła bazę do stanu docelowego także ze stanu
  połowicznego — `118` rozpoznaje dziś trzy stany i przelicza godziny na minuty
  dokładnie raz,
- **seedy sprawdzają schemat, zanim cokolwiek zapiszą** (patrz „Dane testowe") —
  zamiast błędu Postgresa o nieznanej kolumnie dostajesz nazwę pliku migracji
  do uruchomienia.

### ⚠️ Historia migracji w repo ≠ historia w Supabase (MCP)

Od sesji z dostępem do Supabase przez MCP (`execute_sql`, `list_migrations`,
`apply_migration`) można czytać i pisać do bazy wprost z agenta. **`list_migrations`
na produkcji zwraca pustą listę** — mimo 60 plików w `supabase/migrations/` — bo
wszystkie były wklejane ręcznie do SQL Editora, a nie puszczane przez `apply_migration`.

**Pusta lista nie znaczy „baza jest świeża".** Znaczy tylko, że Supabase nigdy nie
prowadziło własnej księgi migracji dla tego projektu. Pierwsze użycie `apply_migration`
założy **równoległą historię** zaczynającą się od zera — numeracja w repo (`060_…`)
i historia w Supabase nigdy nie będą tożsame, i to jest oczekiwane, nie błąd.

Zasady pracy z `apply_migration` (agent, nie człowiek w SQL Editorze):
- plik w `supabase/migrations/NNN_nazwa.sql` jest źródłem prawdy — `apply_migration`
  go wykonuje, nigdy odwrotnie (żadnego DDL istniejącego wyłącznie w bazie),
- najpierw projekt deweloperski, potem produkcja (patrz „Osobna baza" niżej —
  **projekt `BojoDev` już istnieje**, dziś ze statusem `INACTIVE`),
- nigdy bez wyraźnej zgody użytkownika w danym momencie — zgoda na jedną migrację
  nie jest zgodą na następną,
- po każdym DDL: `get_advisors(type: 'security')` — łapie brakujące polityki RLS.

## ⚠️ RLS po cichu unieważnia UPDATE

Gdy polityka RLS nie pasuje, Postgres **nie zgłasza błędu** — po prostu aktualizuje
0 wierszy i zwraca sukces.

Objaw: „przycisk nic nie robi", zero błędów w konsoli.

Realny przypadek: brakowało polityki pozwalającej użytkownikowi zmienić własny wpis
w `event_participants` — naprawione w `053_own_participation_update.sql`.

**Jeśli zapis „nie działa" bez błędu — najpierw sprawdź polityki, potem kod.**

### Testy reguł dostępu — `supabase/test/rls.sql`

Odczyt psuje się jeszcze ciszej niż zapis: zła polityka SELECT nie zgłasza niczego,
po prostu WYPUSZCZA dane. Dlatego `scripts/baza-testowa.sh` (a więc i zadanie
„Migracje od zera" w CI) uruchamia po migracjach zestaw asercji: zakłada mecz
prywatny przypięty do ekipy i sprawdza, ile wierszy widzi każda rola — niezalogowany,
obcy zalogowany, uczestnik, organizator, członek ekipy. Role są prawdziwe
(`SET ROLE`), tożsamość podstawiana tak jak robi to PostgREST
(`request.jwt.claim.sub`); superusera świadomie nie używamy, bo omija RLS.

**Dopisując politykę, dopisz asercję.** Osobna sekcja „ZNANE, ŚWIADOMIE OTWARTE"
pilnuje stanu faktycznego — dziś `events` i `event_participants` czyta każdy — więc
lista tego, co zostało do domknięcia, jest wykonywalna, a nie pamiętana.

---

## Tabele → migracja tworząca

| Tabela | Powstała w | Rola |
|---|---|---|
| `fields` | `001` | Boiska i obiekty (36 268 wierszy po kolejnym imporcie z OSM, `scraper/import_osm_pbf.py` — dawne „~1400" opisywało wyłącznie katalog poznański). `city`/`voivodeship`/`seo_tier` (`112`) — patrz niżej. Backfill `city`/`voivodeship` realnie przeszedł (`scraper/backfill_lokalizacja.py` przez `.github/workflows/backfill-lokalizacja.yml`): 3 605 Tier 1, 28 491 Tier 2, 4 172 Tier 3 |
| `miasta_priorytetowe` | `112` | Statyczna lista ~100 dużych/średnich miast (dane GUS), wejście do `oblicz_seo_tier()`. WYŁĄCZNIE do tieringu indeksacji — nie mylić z hubami `/[sport]/[miasto]` (`content/miasta.ts`, dziś Poznań/Warszawa/Kraków) |
| `potwierdzenia_obiektu` | `123` | Mikro-ankiety UGC pod obiektem („czy oświetlone?", „jaka nawierzchnia?") — jeden głos na fakt na osobę (`UNIQUE (field_id, user_id, fakt)`), publiczny odczyt, zapis wyłącznie we własnym imieniu. Świadomie NIE nadpisuje `fields.lit`/`fields.surface` — pokazywane obok danych z OSM, nie zamiast nich. Od `158` para (fakt, wartość) z kworum 2 głosów **awansuje obiekt do Tier 1**, czyli wpuszcza jego stronę do indeksu |
| `events` | `002` | Mecze. `recurring_event_id` (`073`) wiązał termin z szablonem serii — kolumna skasowana w `167` razem z całym modułem gier cyklicznych (decyzja właściciela, runda 9). `min_players` (`097`) — próg „gra się odbędzie", `NULL` = brak progu. `reserve_claim_minutes` (`118`, wcześniej `reserve_claim_hours`) — okno na przyjęcie zwolnionego miejsca, w minutach. `reserve_enabled` (`124`) — czy przy komplecie chętni w ogóle trafiają na rezerwę; `false` = mecz przy komplecie zamknięty |
| `event_participants` | `002` | Zapisy na mecz. Kolumny `status` i `confirmed_at` usunięte w `064` — relację gracza do meczu opisują `pending_approval` i `rsvp`. `claim_token` (`066`) pozwala gościowi przejąć wpis po założeniu konta. `zapisano_at` (`110`) — moment liczący się do kolejki rezerwowej, osobny od `created_at` |
| `event_blik` | `120` | Numer BLIK organizatora, jeden wiersz na mecz (PK = FK do `events`). OSOBNA TABELA, bo RLS w Postgresie jest wierszowe, a `events` czyta każdy — dopóki numer siedział w tamtym wierszu, leciał w każdym `select('*')` do kogokolwiek. Widzi go organizator, delegat (`089`) i uczestnik meczu; reguła „dopiero godzinę przed meczem" (`canSeeBlikPhone`) zostaje w UI |
| `dm_conversations` | `125` | Rozmowa prywatna 1-na-1. Para KANONICZNA `low_user_id < high_user_id` (CHECK) — rozmowa A↔B to zawsze jeden wiersz bez względu na to, kto pisze pierwszy; bez tego porządku trzeba by pilnować dwóch permutacji przy każdym zapisie i odczycie. Klucz główny na parze daje unikalność za darmo, więc tabela nie ma własnego `id` |
| `dm_messages` | `125` | Wiadomości prywatne. Kształt bliźniaczy do `event_comments`: płaska lista, 1..1000 znaków, miękkie kasowanie. CHECK pilnuje, że nadawca JEST stroną rozmowy — także dla zapisów omijających RLS. Czyta i pisze wyłącznie uczestnik pary; polityki dla `anon` nie ma w ogóle |
| `user_blocks` | `125` | Kto kogo zablokował. Wpis kierunkowy, ale `czy_zablokowani()` sprawdza OBIE strony przy pisaniu: kanał działający po blokadzie w jedną stronę jest gorszy niż brak blokady, bo daje złudzenie kontaktu. Blokada wchodzi w warunek ZAPISU, nie odczytu — historia sprzed niej zostaje widoczna, żeby zgłoszenie miało się do czego odwołać |
| `user_reports` | `125` | Zgłoszenia użytkowników. WYŁĄCZNIE do zapisu: ani zgłaszający, ani zgłoszony nie czytają niczego. Możliwość sprawdzenia „czy ktoś mnie zgłosił" zamieniłaby narzędzie ochrony w narzędzie nacisku |
| `event_declines` | `097` | Jawne „nie gram" — NIE nieobecność. Klucz główny `(event_id, user_id)`, RLS: widoczna dla siebie/organizatora/członków grupy meczu, zapis wyłącznie za siebie |
| `profiles` | `005` | Użytkownicy (+ flaga `is_admin`) |
| ~~`recurring_events`~~ | `007` | **Skasowana w `167`.** Szablony meczów cyklicznych — reguła powtarzania (dzień, godzina, wyprzedzenie), nie komplet ustawień meczu. Moduł usunięty całkowicie, decyzja właściciela runda 9 |
| ~~`recurring_event_invites`~~ | `007` | **Skasowana w `167`.** Zapraszani do cyklicznych |
| `bookings` | `008` | Rezerwacje terminów, stary moduł. Od `226` zapisuje wyłącznie admin; do usunięcia razem z `/obiekt` (BACKLOG) |
| `obiekt_ustawienia` | `226` | Obiekt z włączonym grafikiem rezerwacji (klucz = `fields.id`) i to, czego wymaga od rezerwującego. CHECK: zawsze zostaje jakiś kontakt, potwierdzanie od razu tylko z kontem. **Tylko admin** |
| `obiekt_boiska` | `226` | Boiska obiektu, `czesci` 1-4 (hala dzielona kotarą). **Tylko admin** |
| `obiekt_cennik` | `226` | Stawka za godzinę: dzień tygodnia × przedział. Brak wiersza = zamknięte, więc godziny otwarcia nie mają osobnej tabeli. **Tylko admin** |
| `obiekt_rezerwacje` | `226` | Rezerwacje i blokady. Nakładania pilnuje EXCLUDE (błąd `23P01`), nie kod. Trzyma telefon i e-mail osób bez konta, stąd **tylko admin**, także do odczytu |
| `venue_schedules` | `008` | Godziny otwarcia obiektu |
| `venue_pricing` | `008` | Cennik obiektu |
| `match_results` | `011` | Wyniki meczów |
| `player_goals` | `011` | Gole i asysty per gracz |
| ~~`player_stats`~~ | `011` | **Skasowana w `167`.** Statystyki gracza per szablon serii — martwa od `043`, gdy `get_player_stats()` zastąpiła ją liczeniem na żywo z `events`/`event_participants`; skasowana razem z modułem gier cyklicznych, którego jedyną kolumną-odniesieniem żyła |
| `player_reports` | `011` | Zgłoszenia graczy |
| `event_reminders` | `013` | Przypomnienia o meczu |
| `player_match_stats` | `014` | Statystyki per mecz |
| `rate_limits` | `016` | Limity (m.in. usuwanie konta) |
| `field_outreach` | `020` | CRM kontaktu z obiektami |
| `game_alerts` | `025`, `149` | Alerty o grach w okolicy. Od `149`: `expires_at` (NULL = bezterminowo, wartość domyślna), `godzina_od`/`godzina_do` (para albo oba NULL, pilnuje `CHECK`), `kanal_email`, `wylacz_token` (sekret z linku „nie chcę więcej”). **Dwa różne czasy w jednej tabeli**: `expires_at` mówi, jak długo żyje ALERT, a godziny — o jakich MECZACH powiadamiać. Interfejs nazywa je osobno, bo zlanie ich w jedno „kiedy” jest najkrótszą drogą do tego, żeby nikt nie wiedział, co ustawia |
| `notifications` | `025` | Powiadomienia in-app. `claim_token` (`084`) — dla typu `niepotwierdzony_wpis_goscia`, link do przejęcia wpisu |
| `event_comments` | `026` | Komentarze pod meczem |
| `field_comments` | `063` | Komentarze pod obiektem z katalogu boisk — osobne od `event_comments`, bo przeżywają pojedynczy mecz |
| `event_activity_log` | `026` | Log zdarzeń meczu |
| `event_invites` | `036` | Zaproszenia na mecz po e-mailu — **martwa**, `lib/invites.ts` nie jest nigdzie importowany |
| `event_player_invites` | `060`, RLS poprawione w `061` | Imienne zaproszenia użytkowników na mecz |
| `groups` | `044` | Stałe ekipy. `cover_image_url` (`046`), `field_id`/`field_name` (`051`), `join_code_rotated_at` (`094`) |
| `group_members` | `044` | Członkowie ekip. `can_manage_members`/`can_create_events`/`can_moderate_wall`/`granted_by` (`092`), `invited_by` (`094`), `can_invite` (`096`) — patrz `092`/`094`/`096` niżej |
| `group_posts` | `093` | Rozmowa grupy (dawniej „Tablica") — płaska lista, `pinned_at` dla ogłoszenia, zamknięta dla nie-członków |
| `analytics_events` | `047` | Log akcji do analityki |
| `odslony` | `214` | Wejścia na strony (ścieżka, turniej/mecz, zakładka, źródło, QR, urządzenie, miasto). „Osoba” to dzienny pseudonim `gosc`, bez IP i bez identyfikatora w przeglądarce. Zapis wyłącznie przez `zapisz_odslone()`, odczyt tylko admin |
| `turniej_statystyki_udostepnione` | `215` | Turnieje, których statystyki wejść admin udostępnił organizatorowi (wiersz = udostępnione). Pisze i kasuje tylko admin, czyta admin i `czy_zarzadza_turniejem()` |
| `odslony_sol` | `214` | Losowa sól bieżącego dnia do pseudonimu w `odslony`; starsze dni kasowane przy pierwszym zapisie po północy. Bez polityk: czytają ją tylko funkcje `SECURITY DEFINER` |
| `team_proposals` | `059` | Propozycje składów od uczestników |
| `team_proposal_picks` | `059` | Przypisania graczy w propozycji |
| `team_proposal_votes` | `059` | Poparcia propozycji |
| ~~`tournaments` i 6 tabel `tournament_*`~~ | `029` | **SKASOWANE migracją `151`** — dawny „BOJO Cup", zastąpiony modułem niżej w całości. Kod usunięty z frontu już w Etapie 0 (2026-09-13) |
| `event_delegates` | `089` | Delegowanie uprawnień organizatora (`can_edit`/`can_manage_squad`/`can_manage_payments`) — patrz `090` niżej |
| `push_subscriptions` | `102` | Subskrypcje web-push, jedna na przeglądarkę. Każdy widzi i kasuje wyłącznie swoje |
| `konfiguracja_push` | `102` | Adres funkcji `send-push` i sekret wyzwalacza. RLS bez polityk — przez API nieczytelna |
| `event_team_setup` | `103` | Ustawienie i taktyka drużyny (jeden wiersz na drużynę meczu) |
| `event_team_slots` | `103` | Przypisanie gracza do pozycji w ustawieniu |
| `event_team_messages` | `103` | Czat drużyny — czyta wyłącznie ta drużyna (+ organizator/delegat) |
| `turnieje` | `145` | Nowy moduł turniejowy (Etap 0) — turniej zakłada każdy organizator, dowolnie wiele naraz. Plan → [turnieje-plan-duze-klocki.md](./turnieje-plan-duze-klocki.md) |
| `turnieje.ekran_komunikat`, `ekran_link`, `ekran_link_opis` | `180` | Ogłoszenie i link (zbiórka, fundacja) na ekranie turnieju na halę. Czyta każdy jak resztę `turnieje`, pisze zarządzający (polityki `145`). CHECK: komunikat do 280 znaków, opis do 60, link wyłącznie `http(s)://` do 500 znaków, bo trafia do kodu QR skanowanego obcym telefonem |
| `turnieje.min_druzyn` | `157` | Opcjonalne minimum drużyn, **NULLowalne z rozmysłem**: NULL znaczy „organizator nie podał" i jest innym stanem niż zero. To informacja dla kapitanów, nie warunek egzekwowany przez aplikację, czyli ta sama decyzja co przy wyłączeniu `SHOW_MIN_PLAYERS_THRESHOLD` dla meczów. `CHECK` wiąże je z `max_druzyn`, bo minimum większe od maksimum daje turniej, do którego nie da się zapisać |
| `turniej_osoby` | `145` | Współorganizatorzy i prowadzący — trzy niezależne przełączniki (`moze_edytowac`/`moze_prowadzic`/`moze_zarzadzac_druzynami`), wzorem `event_delegates` |
| `turniej_druzyny` | `145` | Zgłoszenia drużyn. Kontakt kapitana (`kontakt_telefon`/`kontakt_email`) ma uprawnienia KOLUMNOWE jak `event_participants` od `127` — nowa kolumna wymaga jawnego `GRANT SELECT`. `kod_dolaczenia` nie jest czytelny od `229` |
| `turniej_zawodnicy` | `145`, `209` | Skład. Do `209` **ściana logowania** (`SELECT` tylko dla zalogowanego); od `209` (decyzja właściciela 2026-12-10) czyta każdy. Indeks unikalny `(turniej_id, user_id)` pilnuje, że jedna osoba gra w jednej drużynie turnieju |
| `turniej_grupy` | `146` | Grupy fazy grupowej (Etap 1 — terminarz). `turniej_druzyny.grupa_id` (deklarowany w `145` jako goły `uuid`) dostaje tu domykający FK |
| `turniej_areny` | `146` | Boiska turnieju — jeden turniej gra zwykle na 2-3 naraz. Wyzwalacz `utworz_domyslna_arene()` zakłada „Boisko 1" przy każdym nowym turnieju (kreator o nie nie pyta) |
| `turniej_mecze` | `146` | Terminarz. `zrodlo_a_mecz_id`/`zrodlo_b_mecz_id` + `zrodlo_a_typ`/`zrodlo_b_typ` łączą mecze drabinki w drzewo (wzajemne odwołania w JEDNYM wielorzędowym INSERCIE — UUID-y meczów nadaje przeglądarka). Wyzwalacz `propaguj_zwyciezce()` przenosi zwycięzcę/przegranego do kolejnej rundy po `UPDATE ... SET status IN ('zakonczony','walkower')` |
| `turniej_zdarzenia` | `147` | Gole/kartki/punkty (piłka nożna, koszykówka). Siatkówka/plażówka NIE korzysta z tej tabeli — wynik trzyma się w `turniej_mecze.sety`. Wyzwalacz `trg_zdarzenia_przelicz` (`AFTER INSERT OR DELETE`) przelicza `turniej_mecze.wynik_a`/`wynik_b` przez `przelicz_wynik_meczu()`; samobójczy dolicza się PRZECIWNIKOWI drużyny z `druzyna_id` |
| `turniej_ogloszenia` | `150` | Ogłoszenia organizatora — **publiczne** (`SELECT USING (true)`, jak terminarz), inaczej niż skład. Pisze wyłącznie `czy_zarzadza_turniejem()`. Wyzwalacz notyfikuje każdego zawodnika z kontem w przyjętej drużynie (typ `turniej_ogloszenie`) |
| `turniej_kody_kapitana` | `181` | Jednorazowe kody linku kapitana (`/k/<kod>`) dla drużyn bez kapitana. Osobna tabela, bo `turniej_druzyny` czyta każdy (145): kolumna byłaby jawna jak kod dołączenia. SELECT tylko `czy_zarzadza_druzynami()`, zapis wyłącznie funkcjami. Kod znika przy przejęciu drużyny |
| `turniej_blik` | `150` | Numer BLIK organizatora do wpisowego — osobna tabela z tego samego powodu co `event_blik` (`120`): RLS wierszowe, `turnieje` czyta każdy. Widzi zarządzający i kapitan KAŻDEJ drużyny (także rezerwowej) |
| `turniej_zaproszenia` | `154` | Imienne zaproszenia kapitana do drużyny — bliźniak `event_player_invites` (`060`). Widzi je i wystawia WYŁĄCZNIE kapitan (`czy_sam_kapitan_druzyny()`, świadomie węższa niż `czy_kapitan_druzyny()` z `145`, która przepuszcza też zarządzających turniejem) oraz zaproszony. Wyzwalacze: dopełnienie `turniej_id` z drużyny, powiadomienie do zaproszonego, wygaszenie zaproszenia po realnym wejściu do składu |
| `turniej_zdjecia` | `159` | Galeria — **publiczna** (`SELECT USING (true)`, jak ogłoszenia), pisze wyłącznie `czy_zarzadza_turniejem()`. `sciezka` to klucz obiektu w **Cloudflare R2** (od migracji `161` — wcześniej Supabase Storage, przeniesione zanim bucket zdążył realnie powstać, patrz `docs/domena.md`), nie URL — `lib/turniejGaleria.ts` liczy adres przy odczycie z `NEXT_PUBLIC_R2_PUBLIC_URL`, żeby nie trzymać dwóch źródeł prawdy. Autoryzację zapisu na R2 pilnuje serwerowy endpoint `/api/turniej-media/*`, nie RLS — woła tę samą `czy_zarzadza_turniejem()`. Plan → [turniej-galeria-sponsorzy-plan.md](./turniej-galeria-sponsorzy-plan.md) |
| `turniej_sponsorzy` | `159` | Sponsorzy — ta sama widoczność i to samo R2 co zdjęcia (ścieżka `turnieje/<turniej_id>/sponsorzy/<uuid>.<ext>`). Logo (`sciezka_logo`) opcjonalne — sponsor bez niego wyświetla się jako plakietka z samą nazwą |

**Tabela `games` (`001`) jest martwa** — powstała w pierwszym schemacie i została
zastąpiona przez `events` (`002`). Żaden kod jej nie używa.

---

## Migracje zmieniające zachowanie (nie tylko schemat)

Te warto znać, bo wyjaśniają, dlaczego coś działa tak, a nie inaczej:

| Migracja | Co wprowadziła |
|---|---|
| `011_advanced_event_features` | Drużyny, wyniki, płatności, statystyki |
| `025_game_alerts` | Alerty + tabela `notifications` + RPC `get_nearby_events` |
| `149_alert_czas_kanaly_i_wylaczanie` | Alert dostaje własny czas życia (`expires_at`, NULL = bezterminowo), porę dnia meczu (`godzina_od`/`godzina_do`, parami albo wcale), wybór kanału mailowego (`kanal_email`) i `wylacz_token`. Promień poszerzony do 1–100 km, bo suwak filtrów sięga tyle od `PROMIENIE_SUWAK_KM`. Funkcja `wylacz_alert_tokenem()` (`SECURITY DEFINER`) wyłącza alert linkiem z maila, bez logowania |
| `152_alert_wiele_sportow` | Alert łapie WIELE sportów naraz: `game_alerts.sports text[]`, pusta tablica = dowolny sport (to samo, co znaczyło `sport IS NULL`). Dawne `sport` zostaje wypełnione przy dokładnie jednym sporcie — czyta je starsza wersja `notify-game-alert`, wdrażana osobno od migracji — a `CHECK alert_sport_w_tablicy` pilnuje, żeby obie kolumny nie mówiły dwóch różnych rzeczy. `count_alert_seekers()` rozumie obie reprezentacje |
| `153_skupiska_licza_obiekty` | **Licznik nad mapą liczył co innego niż lista pod nią.** `mapa_skupiska` (`069`) robiła `count(*)` po `CROSS JOIN LATERAL unnest(f.sport)`, czyli liczyła PARĘ obiekt-sport: boisko opisane dwoma sportami wchodziło do liczby dwa razy. Stąd 38 314 w nakładce „N boisk w tym widoku" przy 35 952 publicznych obiektach — i stąd ta sama zawyżona liczba krążyła po repo jako „rozmiar katalogu". Dziś `count(DISTINCT f.id)`. Do tego dwa braki: funkcja nie miała bramki na sporty, które mapa w ogóle pokazuje (liczyła tenis, baseball, hokej — 151 wierszy bez szans na pinezkę), a `p_sporty` przychodzi teraz ZAWSZE, także bez wyboru użytkownika, żeby ta bramka nie istniała drugi raz w treści funkcji obok `SPORTY_NA_MAPIE` w `lib/sports.ts`; oraz nie umiała zawęzić po nawierzchni, więc przy oddalonej mapie filtr nawierzchni nie robił nic (`p_typy` → `p_nawierzchnie`, razem ze zdjęciem filtra „Typ obiektu": `venue_type` ma dane w 539 z 35 952 wierszy, a trzy jego opcje dublowały sekcję Sport). Warunek stoi na POJEDYNCZYM sporcie (`s = ANY(p_sporty)`), nie na tablicy — odsiewa obiekt i przy okazji pilnuje, żeby kolor kółka nie brał się ze sportu, który użytkownik właśnie odfiltrował. Środek kółka (`avg`) jest dalej liczony po wierszach z rozbitym sportem: poprawka wymagałaby drugiego przebiegu po kadrze (1,2 s wobec 0,25 s przy limicie 3 s dla `anon`), a chodzi o kilkaset metrów przesunięcia dekoracji. **Zmienia sygnaturę, więc stara wersja jest jawnie kasowana** (`DROP FUNCTION`, bo `CREATE OR REPLACE` nie zmieni nazwy argumentu) — do czasu ręcznego puszczenia migracji `getExplorerClusters()` wraca na starą sygnaturę po błędzie `PGRST202`. Pilnuje tego `frontend/src/__tests__/filtryMapy.test.ts` |
| `158_potwierdzenia_promuja_do_indeksu` | Domyka pętlę „indeks rośnie, gdy rośnie produkt" z `112`. Tamta migracja dała promocję do Tier 1 dla MECZU i KOMENTARZA, a potwierdzenia graczy powstały dopiero w `123`, czyli po niej, i nikt ich do pętli nie podłączył: obiekt z potwierdzonym oświetleniem i nawierzchnią zostawał w Tier 3, czyli z `noindex` i poza sitemapem. Trzeci wyzwalacz (`potwierdzenia_promuj_tier`) awansuje obiekt, gdy dowolna para (fakt, wartość) osiągnie kworum 2 głosów, plus backfill dla głosów zebranych od `123`. **Nie rusza `oblicz_seo_tier()` ani progu indeksacji** — propozycja z rozdz. 4c strategii SEO, żeby UGC było WARUNKIEM obecności w indeksie (czyli żeby indeks ZMNIEJSZYĆ), została odrzucona przez właściciela 2026-08-25; ta migracja idzie wyłącznie w górę. Łapie `INSERT OR UPDATE`, bo `zapiszPotwierdzenie()` robi upsert i zmiana zdania potrafi dopchnąć parę do kworum. Jednokierunkowa: wycofany głos nie degraduje. Próg w SQL musi zostać równy `QUORUM_POTWIERDZEN` z `lib/potwierdzeniaObiektu.ts` — pilnuje tego `kworumPotwierdzen.test.ts` |
| `033_contact_visibility` | Telefony i e-maile boisk **ukryte domyślnie**, egzekwowane w DB |
| `041_join_code` | Kod dołączenia + `require_approval` |
| `043_player_stats_fn` | RPC `get_player_stats` (poprawki w `045`, `055`) |
| `048_participant_pending_approval` | Oczekiwanie na akceptację nie zajmuje miejsca |
| `049_participant_rsvp` | RSVP „Obserwuję" (`maybe`) |
| `053_own_participation_update` | **Polityka RLS na własny wiersz uczestnika** — patrz ostrzeżenie wyżej |
| `055_stats_exclude_observing` | Obserwujący nie liczą się do statystyk |
| `056_payment_options` | Metody płatności i karty sportowe |
| `062_reserve_claim_notification` | `sync_reserve_claim` dopisuje wpis do `notifications`, gdy oferuje zwolnione miejsce — dotąd oferta była widoczna tylko po ręcznym wejściu na stronę meczu |
| `065_powiadomienia_akceptacja_termin` | Wyzwalacze: akceptacja zapisu i zmiana terminu meczu |
| `067_powiadomienie_o_zaproszeniu` | Wyzwalacz na `event_player_invites` + uzupełnienie zaległych zaproszeń |
| `070_powiadomienia_odwolanie_i_profil` | Wyzwalacze: **odwołanie meczu** (dotąd ciche — uczestnik dowiadywał się wyłącznie wchodząc na stronę) oraz **nowe konto bez imienia** (kieruje do `/profil`) |
| `071_wymagaj_pelnej_nazwy_w_powiadomieniu` | Zaostrza wyzwalacz z `070` na "nowe konto bez imienia" — wymaga co najmniej dwóch członów nazwy (imię i nazwisko), nie tylko dowolnej niepustej wartości. Google OAuth zawsze wypełnia `full_name`, więc słabszy check praktycznie nigdy nie wykrywał braku |
| `072_brakujace_powiadomienia` | Wyzwalacze: **organizator** dostaje powiadomienie o nowej prośbie o dołączenie (`event_participants.pending_approval`), **członkowie grupy** dostają powiadomienie o nowym meczu w grupie (`events.group_id`) |
| `073_serie_wydarzen_cyklicznych` | `events.recurring_event_id` — termin cykliczny staje się prawdziwą **serią**, nie zbiorem niepowiązanych kopii. Funkcja `utworz_termin_serii()` (RPC dla przeglądarki i crona) kopiuje pełne ustawienia z ostatniego terminu, nie z ubogiego szablonu — wcześniej `spawnEventInstance()` gubił cenę, płatności i bramkarzy. Cron co godzinę (`pg_cron`, jeśli włączony) tworzy należne terminy z wyprzedzeniem `notify_days_before`; wyzwalacz powiadamia o nowym terminie uczestników poprzedniego |
| `079_powiadom_o_zmianie_kompletu` | Wyzwalacz na `event_participants` (INSERT/UPDATE/DELETE): powiadamia organizatora, gdy skład **przechodzi** ze stanu niekompletnego w komplet albo z kompletu z powrotem w niekompletny (kogoś zabrakło). Nie powiadamia o każdym pojedynczym zapisie — tylko o zmianie stanu, żeby nie zagłuszyć dwóch naprawdę ważnych momentów kilkunastoma wpisami na jeden mecz |
| `082_guest_self_signup` | RPC `dolacz_do_meczu_jako_goscie()` — zapis na mecz bez konta (imię + e-mail), kolumny `guest_email`/`guest_phone` w `event_participants` |
| `083_fix_guest_signup_claim_token` | Poprawka `082` — `INSERT…RETURNING` z jawnym prefiksem tabeli, naprawia „ambiguous column reference" w `claim_token` |
| `084_powiadomienie_o_koncie_z_wpisem_goscia` | Dwa wyzwalacze po obu stronach skojarzenia po e-mailu: nowy wpis gościa → istniejące konto z tym e-mailem dostaje powiadomienie od razu; nowe konto → dostaje powiadomienie o już istniejących nieprzejętych wpisach gościa z tym e-mailem. Kolumna `notifications.claim_token`, indeks na `event_participants (lower(guest_email))`. Świadomie bez automatycznego przejęcia — tylko powiadomienie z linkiem, przejęcie nadal wymaga `auth.uid()` |
| `085_zapobiegaj_duplikatom_wpisu_goscia` | `dolacz_do_meczu_jako_goscie()` (`082`/`083`) sprawdza na starcie, czy ten sam e-mail już ma wpis w TYM meczu (nieprzejęty gość → zwraca istniejący `claim_token` zamiast duplikatu; przejęty → odrzuca) albo pasuje do konta już uczestniczącego przez normalne dołączenie. Naprawia realny przypadek z produkcji — ten sam e-mail zapisywał się jako gość wielokrotnie na jeden mecz |
| `086_rpc_powiadomienie_braku_nazwy` | Wyzwalacz z `070`/`071` na `auth.users` jest poprawnie zdefiniowany, ale w produkcji **nigdy nie wstawił ani jednego powiadomienia** `uzupelnij_profil` — potwierdzone zapytaniem po danych produkcyjnych (dziesiątki kont z niepełną nazwą, zero wierszy tego typu w `notifications`), przyczyna nieznana. RPC `zglos_brak_pelnej_nazwy()` (`SECURITY DEFINER`, `GRANT EXECUTE TO authenticated`) to niezawodny odpowiednik po stronie klienta — wołany z `lib/auth.tsx` przy `SIGNED_IN` dla świeżych kont (< 10 min), tym samym warunkiem `isPelneImie()` co baner na pulpicie. Wyzwalacz zostaje — `NOT EXISTS` w RPC chroni przed duplikatem, gdyby jednak zadziałał |
| `087_juz_dolaczony_flaga` | `dolacz_do_meczu_jako_goscie()` zwraca dodatkową kolumnę `already_joined` (true przy idempotentnym zwrocie istniejącego `claim_token`, false przy świeżym zapisie) — frontend rozróżnia po niej ekran „Zapisano!" od „Wcześniej dołączyłeś do tej gry.". Zmiana `RETURNS TABLE` wymagała `DROP FUNCTION` + `CREATE` (nie `CREATE OR REPLACE`) i ponownego `GRANT` |
| `088_konto_i_zamek_na_duplikaty` | Czwarta kolumna wyniku `dolacz_do_meczu_jako_goscie()`: `has_account` (`EXISTS` na `auth.users` po `lower(email)` — pytanie globalne, nie „czy w tym meczu"), dzięki czemu ekran po zapisie namawia na LOGOWANIE zamiast na drugie konto. Wyjątek `'Jesteś już zapisany na ten mecz.'` zamieniony na zwykły wiersz z `claim_token = NULL` (frontend rozpoznaje sytuację po kształcie wyniku, nie po treści komunikatu). Wyszukanie istniejącego wpisu dostało `ORDER BY (claim_token IS NULL) DESC, created_at` — samo `LIMIT 1` losowało wariant ekranu przy duplikatach. Unikalny indeks `idx_participants_unique_guest_email` na `(event_id, lower(guest_email)) WHERE guest_email IS NOT NULL` zamyka wyścig dwóch równoległych zapisów; **migracja KASUJE nadmiarowe wpisy** sprzed `085` (zostaje przejęty, a jak nie ma — najstarszy), bo inaczej indeks się nie zakłada |
| `089_delegaci_wydarzenia` | Tabela `event_delegates` (organizator deleguje `can_edit`/`can_manage_squad`/`can_manage_payments` uczestnikowi meczu albo członkowi przypiętej grupy) + trzy funkcje pomocnicze `can_edit_event()`/`can_manage_squad()`/`can_manage_payments()` (`SECURITY DEFINER`) do użycia w politykach RLS innych tabel. Listą delegatów zarządza wyłącznie prawdziwy organizator |
| `090_rozszerzenie_rls_o_delegatow` | Rozszerza polityki RLS na `events`, `event_participants`, `team_proposals`, `team_proposal_picks`, `match_results`, `player_goals`, `event_player_invites` o funkcje z `089`. Nowa RPC `event_set_payment_settings()` — jedyna droga dla delegata z samym `can_manage_payments` (bez `can_edit`) do zmiany metod płatności/BLIK, bo ogólna polityka UPDATE na `events` celowo nie obejmuje `can_manage_payments` (tabela ma ~30 niezwiązanych kolumn). `set_event_teams_published()` (`042`) przechodzi z `SECURITY INVOKER` na `SECURITY DEFINER` + `can_manage_squad()` z tego samego powodu |
| `091_oznaczanie_nieobecnosci` | Unikalny indeks na `player_reports (event_id, reported_participant_id, report_type)` — bez niego powtórne oznaczenie nieobecności zawyżało `no_shows` w `get_player_stats()`. Zaostrza RLS: `player_reports` INSERT był otwarty dla dowolnego zalogowanego użytkownika (`auth.uid() IS NOT NULL`), teraz tylko organizator/delegat z `can_manage_squad`; dodaje brakującą politykę DELETE (cofnięcie błędnego oznaczenia) |
| `092_uprawnienia_w_grupie` | `group_members` dostaje `can_manage_members`/`can_create_events`/`can_moderate_wall` (wzorem `089`) + pięć funkcji `SECURITY DEFINER` (`czy_zalozyciel_grupy`, `czy_czlonek_grupy`, `czy_moze_zarzadzac_grupa`, `czy_moze_tworzyc_wydarzenia_w_grupie`, `czy_moze_moderowac_tablice`, wszystkie z `GRANT` dla `anon` I `authenticated` — strona grupy renderuje się kluczem anonimowym). Trigger `ustaw_role_czlonka()` wylicza `role` z przełączników przy każdym zapisie, nadpisując to, co przyszło z klienta. Wyzwalacz `pilnuj_uprawnien_do_grupy()` na `events.group_id` pilnuje, kto może przypiąć mecz do grupy — pomija kontrolę, gdy `auth.uid() IS NULL` (seedy, admin z SQL Editora, przyszłe zadania w tle — ten sam wzorzec co `073`) oraz gdy termin dziedziczy grupę z serii cyklicznej (`recurring_event_id`) |
| `093_tablica_grupy` | Tabela `group_posts` (płaska lista, `pinned_at`, RLS zamknięte dla nie-członków przez `czy_czlonek_grupy`). `notifications.group_id` — powiadomienie bez meczu. Wyzwalacz `powiadom_o_ogloszeniu_w_grupie()` powiadamia ekipę WYŁĄCZNIE przy przypięciu wpisu przez kogoś z `can_moderate_wall`; `powiadom_o_nowym_meczu_w_grupie()` (`072`) dostaje `group_id` w insercie |
| `094_zaproszenia_do_grupy` | `group_members.invited_by` + `groups.join_code_rotated_at`. RPC `dolacz_do_grupy_kodem(kod, od)` (jedyna droga samodzielnego dołączenia — weryfikuje `od` w bazie, zanim zapisze zapraszającego), `dodaj_czlonka_do_grupy` (dla `can_manage_members`, bez kodu), `odswiez_kod_grupy` (wyłącznie założyciel). **Zdejmuje politykę INSERT na `group_members`** — dotąd wystarczyło znać UUID grupy (publicznie czytelne), żeby się do niej dopisać |
| `095_statystyki_grupy` | RPC `get_group_stats` (publiczne — pięć liczb do nagłówka grupy) i `get_group_leaderboard` (wyłącznie dla członków — `SECURITY DEFINER`, bo `player_reports` czyta tylko organizator/delegat). Zwycięstwa liczone wyłącznie tam, gdzie mecz miał podział na drużyny I zapisany wynik — stąd dodatkowa kolumna `matches_with_teams` jako mianownik |
| `096_zaproszanie_do_grupy` | `group_members.can_invite` (domyślnie `true`, jak `can_create_events` w `092` — dziś każdy widzi „Zaproś" bez bramki) — czwarty niezależny przełącznik, kto widzi przycisk „Zaproś" i kod dołączenia. Bramka wyłącznie UI: `dolacz_do_grupy_kodem` (`094`) nie sprawdzała i nadal nie sprawdza uprawnień zapraszającego. Trigger `ustaw_role_czlonka()` (`092`) przedefiniowany, żeby wymusić `can_invite = true` na founderze |
| `097_czy_gramy` | `events.min_players` (próg „gra się odbędzie", `NULL` domyślnie — zero zmiany dla istniejących meczów) + tabela `event_declines` (jawne „nie gram", osobna od `rsvp` — patrz `docs/domena.md`). RPC `zapytaj_milczacych(event_id)` (`SECURITY DEFINER`, wyłącznie mecze przypięte do grupy) powiadamia członków ekipy bez wpisu w składzie ani odmowy, z zaporą przed spamem (12 h). Wyzwalacz `powiadom_o_progu_gry()` na `event_participants` — wzorem `079`, reaguje na PRZEKROCZENIE progu w obie strony, nie na każdy zapis |
| `098_admin_bez_rekurencji` | Funkcja `czy_admin()` (`SECURITY DEFINER`, `STABLE`) plus przepięcie na nią polityk „Admins can update any profile" (`022`) i „Admins can update any event" (`005`). Poprzednia wersja sprawdzała uprawnienie podzapytaniem o `profiles` WEWNĄTRZ polityki na `profiles` — podzapytanie samo podlegało RLS tej tabeli, więc warunek wychodził fałsz i UPDATE zmieniał ZERO wierszy, zwracając sukces. Objaw: przełącznik admin/użytkownik „nic nie robi", wraca po odświeżeniu |
| `099_zgloszenia_bledow` | Tabela `zgloszenia_bledow` (zgłoszenia od ludzi i automatyczne awarie w jednym miejscu) plus RPC `zapisz_zgloszenie_bledu()` — `SECURITY DEFINER`, JEDYNE wejście do zapisu, bo tabela nie ma polityki INSERT. Awarie grupowane po `odcisk` (`ON CONFLICT` dokłada do licznika zamiast tworzyć kopię). SELECT/UPDATE wyłącznie dla `czy_admin()` — w kolumnie `adres` bywa link do prywatnego meczu. Trzeci rodzaj `obiekt` (`field_id`) to zgłoszenie błędu w danych boiska: NIE zmienia danych, bo katalog pochodzi z OSM |
| `100_kasowanie_wiadomosci` | Naprawa polityk SELECT na `event_comments`, `group_posts` i `field_comments`. Kasowanie wiadomości jest MIĘKKIE (UPDATE ustawiający `deleted_at`), a polityka `SELECT USING (deleted_at IS NULL)` wypychała nowy wiersz poza własną widoczność — Postgres sprawdza nowy wiersz także politykami SELECT, więc UPDATE kończył się wyjątkiem `new row violates row-level security policy`, mimo poprawnych polityk UPDATE. Skasowany wiersz widzi teraz ten, kto miał prawo go skasować (warunek jest lustrem polityki UPDATE danej tabeli); zapytania aplikacji i tak filtrują `deleted_at IS NULL` |
| `101_kto_sie_wypisal` | Druga (permissive) polityka SELECT na `event_activity_log`, obejmująca WYŁĄCZNIE wpisy `participant_left` i `participant_removed` — widzi je każdy, kto widzi mecz (podzapytanie o `events` wykonuje się z uprawnieniami pytającego, więc RLS `events` załatwia widoczność). Reszta dziennika zostaje przy organizatorze (polityka z `026`). Powód: wypisanie się kasuje wiersz z `event_participants` i nie zostawia śladu — nie da się odróżnić „odpadł" od „nigdy się nie zapisał" |
| `102_push` | Tabela `push_subscriptions` (jeden wiersz = jedna przeglądarka; kluczem `endpoint`, nie `user_id`, bo telefon i laptop to dwie subskrypcje jednej osoby) + `konfiguracja_push` (adres funkcji brzegowej i sekret; RLS WŁĄCZONE i ZERO polityk, więc przez API nieczytelna — czyta wyłącznie wyzwalacz jako `SECURITY DEFINER`). Wyzwalacz `trg_wyslij_push` na `notifications` woła funkcję `send-push` przez `pg_net`. Brak konfiguracji albo brak `pg_net` = wyjście CICHE: kanał dodatkowy nie może wywrócić INSERT-a, w którym powstało powiadomienie w aplikacji. Wdrożenie ręczne → `supabase/functions/send-push/README.md` |
| `103_taktyka_druzyny` | Trzy tabele pod zakładkę „Taktyka": `event_team_setup` (schemat jako TEKST, np. `1-4-4-2` — pozycje wylicza `lib/taktyka.ts`, więc nowe ustawienie nie wymaga migracji; taktyka jako `jsonb`), `event_team_slots` (kto na której pozycji; UNIQUE po `(event_id, participant_id)`, żeby jedna osoba nie stała w dwóch miejscach) i `event_team_messages` (czat WEWNĄTRZ drużyny, osobny od wspólnej rozmowy meczu). Funkcja `czy_w_druzynie()` (`SECURITY DEFINER`, `STABLE`). Polityka SELECT czatu ma od razu `deleted_at IS NULL OR auth.uid() = user_id` — bez tego autor nie skasuje własnej wiadomości (błąd naprawiany migracją `100` w trzech innych tabelach) |
| `104_taktyka_admin` | Dopisanie `czy_admin()` do polityk zapisu z `103` (`event_team_setup`, `event_team_slots`) oraz do odczytu i pisania w `event_team_messages`. Zakładka „Taktyka" jest za bramką `isAdmin` w interfejsie, a polityki znały wyłącznie organizatora, delegata i członka drużyny — czyli jedyna osoba, która mogła ją otworzyć, nie mogła nic zapisać (`new row violates row-level security policy`). Ta sama klasa błędu co `098`: jedno uprawnienie egzekwowane w dwóch miejscach według dwóch reguł. Kasowanie cudzych wiadomości zostaje przy autorze |
| `105_taktyka_kapitan` | Zapis ustawienia i pozycji (`event_team_setup`, `event_team_slots`) wyłącznie dla KAPITANA drużyny (`czy_kapitan_druzyny()`); czat drużyny dla całej drużyny (`czy_w_druzynie()`), bez administratora. Zmiana DECYZJI, nie naprawa: `104` wpuszczała admina, bo zakładka była wtedy schowana za `isAdmin` — teraz widzi ją każdy, kto gra, i wyłącznie swoją drużynę. Ustalenie ustawienia to jedna decyzja, nie głosowanie dziesięciu osób z prawem zapisu |
| `106_admin_zarzadza_skladem` | `czy_admin()` w politykach UPDATE/INSERT/DELETE na `event_participants`. `isOwner` w interfejsie to `organizer || isAdmin`, więc administrator widzi pełny panel organizatora (losowanie składu, przypisanie drużyny, gwiazdka kapitana), a polityki z `090` znały wyłącznie organizatora i delegata — kontrolki się klikały i nic nie robiły. Trzeci raz ten sam wzorzec po `098` i `104` |
| `107_publikacja_taktyki` | `event_team_setup.opublikowana` + zawężenie SELECT na `event_team_setup` i `event_team_slots`: kapitan widzi zawsze, reszta drużyny dopiero po publikacji (`czy_taktyka_opublikowana()`). Wzorem `events.teams_published` z `031` — kapitan układa na raty, a drużyna nie ogląda wersji pośrednich. Czat drużyny NIEzależny od publikacji |
| `108_koniec_admina_w_meczu` | Odwrócenie `106`: polityki na `event_participants` wracają do brzmienia z `090`, bez `czy_admin()`. `106` naprawiała objaw — panel organizatora pokazywany administratorowi przez `isOwner = organizer \|\| isAdmin`. Przyczyną było samo `\|\| isAdmin`, które zniknęło z `EventDetailClient.tsx`; uprawnienie, z którego nic nie korzysta, to wyłącznie ryzyko. „Admins can update any event" (`005`) zostaje — to moderacja wydarzenia, nie zarządzanie cudzym składem |
| `109_ustawienia_powiadomien` | `profiles.push_wylaczone` (tablica rodzajów, których użytkownik NIE chce na telefon; pusta = wszystko włączone, więc nowy rodzaj nie wymaga migracji danych) plus filtr w `wyslij_push_po_powiadomieniu()`. Filtr dotyczy WYŁĄCZNIE pusha — dzwonek w aplikacji pokazuje wszystko, bo to historia, a nie kanał przerywający dzień. Trzy nowe wyzwalacze: `powiadom_o_wiadomosci_w_meczu()` (`event_comments`), `powiadom_o_wiadomosci_w_grupie()` (`group_posts`, pomija przypięte — te ma `093`) i `powiadom_o_skladach()` (`events`, tylko przejście `teams_published` false→true). Obie wiadomości mają zaporę 60 min per odbiorca: rozmowa przed meczem potrafi mieć 30 wpisów w kwadrans |
| `110_moment_zapisu` | `event_participants.zapisano_at` (`NOT NULL DEFAULT now()`, backfill `= created_at`) — moment, od którego liczy się miejsce w kolejce rezerwowej, osobny od `created_at`. Trigger `trg_moment_zapisu` (`ustaw_moment_zapisu()`) ustawia go na `now()` WYŁĄCZNIE przy przejściu `rsvp` z `'maybe'` na `'yes'` — bo „Obserwuję" to ten sam wiersz co zwykły zapis (patrz `049`), a wiersz obserwującego powstaje wcześniej niż jego realne dołączenie. `sync_reserve_claim()` (`CREATE OR REPLACE`, ciało jak w `078` poza `ORDER BY zapisano_at` zamiast `created_at` w obu kolejkach — pole i bramkarze) — to ona rozdaje zwolnione miejsca, więc to ona musiała się zmienić, nie tylko etykieta na liście. Bez migracji (klient nie sortuje po `zapisano_at` w SQL) aplikacja zachowuje się jak przed nią |
| `111_tresci_powiadomien` | Treści powiadomień wg zasady: TYTUŁ = konkret, którego dotyczy (nazwa meczu, nazwa ekipy), TREŚĆ = co się wydarzyło. Przy wiadomościach treść niesie teraz samą wiadomość (`autor: tekst`, ucięty do 140 znaków z wielokropkiem) zamiast „X napisał w rozmowie" — bez tego po powiadomieniu trzeba było otworzyć aplikację, żeby dowiedzieć się, czy chodzi o „będę 10 minut później", czy o „nie dam rady". Poprawione też `sklady_opublikowane` i `nowy_mecz_w_grupie` (nazwa ekipy w tytule, termin i miejsce w treści) |
| `112_seo_tier_i_lokalizacja` | `fields.city`/`voivodeship`/`seo_tier` + tabela `miasta_priorytetowe` + funkcja `oblicz_seo_tier()` (patrz „Funkcje w bazie" niżej). Fundament pod tierowanie indeksacji katalogu boisk w wyszukiwarkach — Tier 3 dostaje `noindex,follow` w `generateMetadata` (`boisko/[id]/page.tsx`), sitemap jest partycjonowany per województwo (`sitemap-boiska/[plik]/route.ts`, zebrane w `sitemap-index.xml`). `city`/`voivodeship` wypełnia osobny, ręcznie uruchamiany skrypt `scraper/backfill_lokalizacja.py` (reużywa `nearest_place()` z `import_osm_pbf.py`) — sama migracja zostawia je puste, więc świeżo zaaplikowana baza ma wszystkie boiska w Tier 3, dopóki backfill nie przejdzie |
| `113_powiadomienie_o_usunieciu_uczestnika` | Trigger `BEFORE DELETE ON event_participants` — powiadomienie `usuniety_ze_skladu`, gdy organizator/delegat usuwa POTWIERDZONEGO gracza (nie pending — to pokrywa `076`, nie samowypisanie — `auth.uid() IS NOT DISTINCT FROM OLD.user_id`). Wcześniej wyrzucenie z już zajętego miejsca w składzie było całkowicie ciche |
| `114_powiadomienie_o_zmianie_warunkow` | Trigger `AFTER UPDATE ON events` — powiadomienie `zmiana_warunkow_meczu`, gdy zmieni się miejsce (`field_id`/`field_name`/`custom_location_name`/`custom_address`/`lat`/`lng`) lub koszt (`cost_grosz`). Jeden trigger na oba pola, bo `updateEvent()` zapisuje cały wiersz jedną instrukcją — osobne triggery dawałyby dwa powiadomienia z jednego zapisu formularza |
| `115_gosc_wymaga_akceptacji` | `DROP`/`CREATE` `dolacz_do_meczu_jako_goscie()` (sygnatura i zwrotka bez zmian) — gość respektuje `require_approval` tak samo jak zalogowany zapis (`dolacz_do_meczu`, `078`): `pending_approval = event.require_approval`, wiersz pending nie zajmuje miejsca. Wcześniej wstawiała `pending_approval = false` na sztywno — gość z linku omijał akceptację zapisów, którą organizator świadomie włączył |
| `116_powiadomienie_o_usunieciu_meczu` | Trigger `BEFORE DELETE ON events` — powiadomienie `mecz_usuniety` do uczestników (pending i potwierdzonych) przy twardym `deleteEvent()`. `event_id = NULL` w INSERT-cie — CELOWO, bo `notifications.event_id` ma `ON DELETE CASCADE` na `events(id)`, więc wiersz z `OLD.id` zostałby skasowany momenty po wstawieniu. Ta sama migracja naprawia odkryty przy tej okazji, wcześniej istniejący bug: `powiadom_o_odrzuceniu_prosby()` (`076`) nie sprawdzała, czy mecz nadrzędny wciąż istnieje — przy kaskadowym usuwaniu `event_participants` po `DELETE FROM events` z choćby jedną oczekującą prośbą, INSERT do `notifications` łamał FK i **cała transakcja usuwania meczu wywracała się błędem** |
| `117_dopiecie_subskrypcji_push` | RPC `dopnij_subskrypcje_push()` (`SECURITY DEFINER`) — przypina istniejącą subskrypcję push (kluczowaną `endpoint`) do `auth.uid()` wołającego. Naprawia realny przypadek: subskrypcja dostaje `user_id` wyłącznie przy kliknięciu „Włącz" (`wlaczPush()`); na współdzielonym urządzeniu drugie konto nigdy tego nie klika (bo `stanPush()` widzi cudzą subskrypcję i pokazuje „Włączone"), więc powiadomienia PIERWSZEGO konta lądują na telefonie, na którym jest teraz zalogowane DRUGIE. Zwykły `.upsert()` by tego nie naprawił — polityka RLS UPDATE sprawdza właściciela ISTNIEJĄCEGO wiersza, więc po cichu odrzuciłaby reassignment (`053`-owa pułapka RLS). **Wołane także przy WZNOWIONEJ sesji** (`getSession()` w `lib/auth.tsx`), nie tylko przy `SIGNED_IN` — telefon prawie nigdy nie loguje się od nowa, odtwarza sesję z pamięci, więc samo `SIGNED_IN` zostawiało telefon przypięty do poprzedniego konta bezterminowo i objaw wracał („powiadomienie o wysłaniu wiadomości idzie do autora"). Same wyzwalacze powiadomień o wiadomości wykluczają autora poprawnie (`122`) |
| `118_rezerwa_czas_w_minutach` | `events.reserve_claim_hours` (SMALLINT, pełne godziny, `CHECK 1–72`) przenumerowana na `reserve_claim_minutes` (`CHECK 15–4320`, istniejące wartości × 60; **plik jest odporny na powtórne uruchomienie i naprawia stan połowiczny** — patrz „Migracja przerwana w połowie zostaje w połowie" wyżej) — wybór w UI był „mocno ograniczony", godzina jako jednostka fizycznie nie mieściła 30 minut. `sync_reserve_claim()` (`CREATE OR REPLACE`, ciało jak w `110` poza jednostką i czytelnym formatem czasu w treści powiadomienia — „30 min." zamiast mylącego „0 godz.") |
| `119_id_powiadomienia_w_push` | `wyslij_push_po_powiadomieniu()` (`CREATE OR REPLACE`, ciało jak w `109`) dokłada `'id', NEW.id` do payloadu wysyłanego do funkcji brzegowej `send-push`. Identyfikator jedzie do przeglądarki (`data.id` w `public/sw.js`) i wraca po kliknięciu jako `?przeczytaj=<id>` w adresie — service worker nie ma dostępu do sesji Supabase, więc nie może sam oznaczyć wiersza jako przeczytany; robi to `NotificationBell.tsx` po stronie klienta |
| `120_rozmowa_i_blik_tylko_dla_swoich` | Domyka DWA wycieki widoczne z samego internetu, bez logowania. (1) `event_comments` miało politykę SELECT `USING (deleted_at IS NULL)` — bez warunku na osobę, więc treść rozmów WSZYSTKICH meczów, także prywatnych, dało się pobrać jednym zapytaniem do REST-a. Nowa funkcja `czy_widzi_rozmowe_meczu()` (SECURITY DEFINER, lustro `mozeWidziecRozmowe` z `EventDetailClient`: uczestnik, organizator, członek ekipy meczu) wchodzi do polityk SELECT i INSERT. Człon `OR auth.uid() = user_id` stoi POZA warunkiem widoczności — inaczej autor wpadłby w pułapkę z `100` przy kasowaniu własnej wiadomości. (2) Numer BLIK przenosi się z `events.blik_phone` do nowej tabeli `event_blik` z własną polityką; `event_set_payment_settings()` (`090`) pisze już do niej |
| `121_koniec_blik_phone_w_events` | `ALTER TABLE events DROP COLUMN blik_phone` — dopiero to zamyka wyciek numeru. URUCHAMIAĆ PO WDROŻENIU frontendu z tego samego PR-a: kolejność `120` → deploy → `121`. Przed skasowaniem kolumny dokłada do `event_blik` numery, które zdążyły wejść starym frontendem między `120` a deployem |
| `125_rozmowy_prywatne` | Rozmowy prywatne 1-na-1 WRAZ z blokowaniem i zgłaszaniem — celowo w jednej migracji. Otwarty kanał do dowolnej osoby bez wyjścia awaryjnego to nie jest wersja „pierwsza, uproszczona", tylko wersja, której nie wolno wypuścić. Cztery tabele (`dm_conversations`, `dm_messages`, `user_blocks`, `user_reports`) i `czy_zablokowani()` — SECURITY DEFINER, bo polityka INSERT musi zajrzeć do cudzych blokad. Asercje w `supabase/test/rls.sql` |
| `122_odswiezenie_powiadomienia_o_wiadomosci` | `powiadom_o_wiadomosci_w_meczu()`/`powiadom_o_wiadomosci_w_grupie()` (`CREATE OR REPLACE`, ciało jak w `111`) — druga i kolejna wiadomość w tej samej rozmowie w oknie godziny (limit z `109`/`111`) już nie ginie bez śladu: zamiast pomijanego INSERT-u robi `UPDATE` istniejącego wiersza (nowa treść, świeży `created_at`, `read_at = NULL`) i dopiero `INSERT` dla odbiorców bez żadnego powiadomienia w tej godzinie. Push nie dubluje się — `trg_wyslij_push` (`102`) łapie wyłącznie `INSERT`, `UPDATE` go nie odpala |
| `123_potwierdzenia_obiektu` | Faza 3 SEO/GEO (BACKLOG.md §7a). Tabela `potwierdzenia_obiektu` — mikro-ankiety UGC pod obiektem (oświetlenie, nawierzchnia), bliźniacza RLS do `field_comments` (`063`). Zapis idzie wprost przez klienta (`.upsert()` z `onConflict`), nie przez RPC — nie ma tu nic do ukrycia przed klientem, w przeciwieństwie do `zgloszenia_bledow` (`099`), które trzyma `status`/`liczba` poza jego zasięgiem |
| `124_lista_rezerwowa_opcjonalna` | `events.reserve_enabled` (BOOLEAN NOT NULL DEFAULT `true`) — lista rezerwowa przestaje być stałą regułą i staje się wyborem organizatora. Kreator mówił pod licznikiem miejsc „Kolejni chętni trafią na listę rezerwową", czyli opisywał zachowanie, którego nie dało się zmienić; mecz na zamkniętą ekipę albo halę opłaconą z góry rezerwy nie potrzebuje. `DEFAULT true` znaczy, że migracja nikomu niczego nie wyłącza. Wyłączenie NIE kasuje istniejących wpisów `is_reserve` — kolejka, która już powstała, zostaje widoczna, tylko nikt nowy do niej nie wejdzie. Reguły pilnuje WYZWALACZ `trg_pilnuj_wylaczonej_rezerwy` na `event_participants` (BEFORE INSERT OR UPDATE OF `is_reserve`), nie poprawka w `dolacz_do_meczu()` — na rezerwę wchodzi się kilkoma drogami (RPC, akceptacja prośby, gość bez konta, przeniesienie przez organizatora) i cztery kopie tej samej reguły by się rozjechały. Wyjątek na `rsvp = 'maybe'`: obserwujący siedzi w bazie z `is_reserve = true`, więc bez niego wyłączenie rezerwy wyłączałoby OBSERWOWANIE |
| `127_prywatne_kolumny_skladu` | **Uprawnienia KOLUMNOWE na `event_participants`.** Polityka `Participants readable by all` (`004`) ma `USING (true)`, a `getEvent()` czytało skład przez `select('*')` — więc `guest_email`, `guest_phone`, `phone`, `claim_token` i `confirmation_token` leciały w odpowiedzi do KAŻDEGO, kto otworzył stronę dowolnego meczu, także prywatnego. Przy tokenach dało się jeszcze bronić modelu „sekret na okaziciela" (BACKLOG §5); przy adresach e-mail nie — to dane osobowe ludzi, którzy podali je, żeby wejść do składu. Inaczej niż `120` (tam kolumna przeniosła się do osobnej tabeli, bo `REVOKE` wywróciłby wszystkie `select('*')` na `events`): tutaj `select('*')` był w repo JEDEN, więc tańsze jest `REVOKE SELECT ON event_participants` + `GRANT SELECT (lista kolumn)`. Token wydaje odtąd `token_wpisu_goscia()` — organizatorowi albo osobie, która gościa dopisała. **KOLEJNOŚĆ: deploy frontendu → migracja**; odwrotnie strona meczu dostaje 403 „permission denied for column". Skutek uboczny, który jest zaletą: każde przyszłe `select('*')` na tej tabeli wywali się głośno. Dokładasz kolumnę → dopisz ją do GRANT-a, inaczej pole będzie zawsze puste |
| `128_gosc_zarzadza_swoim_zapisem` | Wpis gościa bez konta przestaje być jednokierunkowy. Był to JEDYNY zapis w Bojo, którego zapisany nie mógł cofnąć (usunąć mógł tylko organizator), a wyzwalacze powiadomień go nie widzą (`user_id IS NOT NULL` w `070`, `114`, `116`) — o odwołaniu meczu nie dowiadywał się w ogóle. `wypisz_wpis_goscia(token)` usuwa wpis i woła `sync_reserve_claim`, `podejrzyj_wpis_goscia()` (przebudowana, bo zmienia się typ zwracany — stąd `DROP FUNCTION` przed `CREATE`) oddaje dodatkowo status meczu, pozycję w składzie, koszt i `mozna_zmieniac`. Uprawnieniem jest sam token, model jak `join_code` — dlatego WYMAGA `127`, bez którego token czytał każdy. Czas liczony `AT TIME ZONE 'Europe/Warsaw'` (wzorem `073`), bo baza stoi na UTC i gołe `now()` uznawałoby mecz o 20:00 za rozpoczęty o 22:00 |
| `129_przypomnienia_o_meczu` | **Pierwsze powiadomienia w Bojo oparte o CZAS, nie o klik.** Do tej migracji wszystkie (`025`…`116`) były reakcją na czyjeś kliknięcie, a jedyny `cron.schedule` w repo dotyczył serii (`073`, za wyłączoną flagą) — więc nikt nie dostawał „jutro grasz", organizator nie dostawał „jutro mecz, brakuje 2 osób", a po meczu nic nie prosiło o wynik ani rozliczenie (dane z audytu: 122 rozegrane mecze, 6 wyników, 45 nierozliczonych). `wyslij_przypomnienia()` wstawia dwa typy: `przypomnienie_o_meczu` (skład + organizator, dzień przed; organizator dostaje dopisek „brakuje N") i `po_meczu_do_domkniecia` (organizator, dzień po, TYLKO gdy brakuje wyniku albo ktoś nie oddał). To nie jest nowy system — push jedzie za darmo wyzwalaczem z `102`, a wyłączanie działa przez `109`. IDEMPOTENTNA (`NOT EXISTS` na użytkownik+mecz+typ): zadanie cron potrafi wystartować dwa razy, a duplikat czyta się jak zmiana w meczu. Zadanie `bojo-przypomnienia` o 16:00 UTC, zakładane warunkowo (wzorem `073`). Testy: `supabase/test/przypomnienia.sql` |
| `130_czas_lokalny` | `teraz_pl()` i `dzis_pl()` — baza stoi na UTC (`SHOW timezone`), a `event_date`/`event_time` to czas LOKALNY, więc `(event_date + event_time)::timestamp <= now()` uznawało mecz o 20:00 za rozpoczęty dopiero o 22:00. Poprawia `sync_reserve_claim` (kolejka rozdawała oferty jeszcze dwie godziny po gwizdku) oraz wyzwalacze `079` i `097` (`current_date` → `dzis_pl()`; między północą a drugą w nocy UTC pokazuje jeszcze dzień poprzedni). Podmiana w wyzwalaczach idzie przez `pg_get_functiondef` + `replace`, nie przez przepisanie ciał — te mają po kilkadziesiąt linii logiki, której ta migracja nie dotyczy, a każda przepisana linia to okazja, żeby coś zgubić (tak `074` musiała naprawiać `get_player_stats` po `064`). **Funkcji statystyk świadomie NIE rusza** — tam ta sama poprawka zmieniłaby liczby na profilach graczy, więc należy jej się osobna decyzja |
| `131_odmiana_osob_w_przypomnieniu` | „**1 osób** jeszcze nie oddało" — `129` sklejała liczbę z twardym „osób", więc przy jednej i przy dwóch osobach powiadomienie po meczu było niepoprawne po polsku. Zauważone na PRODUKCJI, w wiadomości, która już poszła ludziom na telefony. Ta sama pułapka, którą frontend ma rozwiązaną od dawna (`withCount()` w `lib/plural.ts` — reguła „n < 5" myli się na 12–14); po stronie SQL-a pomocnika nie było. `odmien_nie_oddalo(n)` zwraca CAŁY człon razem z czasownikiem („osoba nie oddała" / „osoby nie oddały" / „osób nie oddało"), bo ten też się odmienia, a osobne słowo kazałoby wołającemu pamiętać o drugiej odmianie. Migracja poprawia też trzy wiersze, które zdążyły wyjść: `UPDATE` na `notifications` jest bezpieczny, bo `trg_wyslij_push` (`102`) łapie wyłącznie `INSERT` — nikomu nie zabrzmi telefon drugi raz. Asercje w `supabase/test/przypomnienia.sql` (pełna tabelka 1/2/4/5/12/14/22) — poprzedni test sprawdzał `LIKE '%nie oddało%'` i dlatego błąd przepuścił |
| `132_wlasny_wpis_bez_awansu` | **Uczestnik przestaje móc awansować się sam.** Polityka `Own participation update` (`053`) brzmi `auth.uid() = user_id` i nie mówi, KTÓRE kolumny — a Postgres nie zawęża RLS do kolumn. Sprawdzone na produkcji (transakcja + `ROLLBACK`): jeden `UPDATE` ustawiał `pending_approval = false, is_reserve = false, has_paid = true`, czyli omijał akceptację zapisów, twardy limit miejsc i rozliczenie. Wyzwalacz `pilnuj_wlasnego_wpisu()` (`BEFORE INSERT OR UPDATE`) zostawia organizatorowi, delegatowi i adminowi wszystko, a uczestnikowi wyłącznie własną deklarację (`rsvp`, pozycja, metoda płatności, karta) plus PRZYJĘCIE stojącej oferty z rezerwy — reguła „oferta, nie auto-awans”. Spreparowany `INSERT` nie jest odbijany, tylko NORMALIZOWANY tą samą regułą co `dolacz_do_meczu()` — inaczej padłoby „Obserwuję” (`joinEventMaybe` wstawia wiersz wprost). Zaufanego rozmówcę wyzwalacz poznaje po `current_user`: świadomie NIE jest `SECURITY DEFINER`, więc widzi `authenticated` przy zapisie z przeglądarki i `postgres` w środku funkcji `SECURITY DEFINER` — dzięki temu nie trzeba przepisywać ani jednej istniejącej funkcji. Wyjątki lecą z `insufficient_privilege` (42501 → HTTP 403), nie po cichu. Dokłada `potwierdz_udzial()` i **naprawia `allow_guest_adds`**, który nie działał NIGDY: polityka INSERT dopuszczała `auth.uid() = user_id`, a wiersz gościa ma `user_id IS NULL`, więc warunek wychodził NULL i uczestnik po kliknięciu „Dodaj” dostawał komunikat o polityce. Testy: `supabase/test/rls.sql` |
| `133_poczta_do_goscia` | **Pierwszy kanał, którym Bojo odzywa się do kogoś BEZ KONTA.** Goście bez konta to ćwierć wpisów w składach na produkcji (28 % po odfiltrowaniu meczów testowych), a nie dostawali NICZEGO: przypomnienie (`129`) i powiadomienia o odwołaniu i zmianach (`070`, `065`, `114`, `116`) piszą do `notifications`, a tam trzeba mieć konto. `guest_email` był zbierany przy zapisie i nieużywany — żadna z czterech funkcji brzegowych go nie czytała. Wzorzec jeden do jednego jak `send-push` (`102`): `konfiguracja_poczty` bez polityk, `pg_net` → funkcja brzegowa `powiadom-goscia` → Resend, ciche wyjście przy braku konfiguracji i cały korpus w `EXCEPTION WHEN OTHERS` (kanał dodatkowy nie może wywrócić ODWOŁANIA MECZU). **Cztery powody, w tej kolejności:** `zapis` (potwierdzenie + link do wpisu — to uzasadnia pobieranie adresu), `odwolanie`/`zmiana`, `jutro_grasz`, `zaloz_konto` (dzień po meczu, tylko gdy adres nadal nie ma konta). Kolejność jest istotą: mail „załóż konto” jako PIERWSZY kontakt od nieznanego nadawcy czyta się jak spam. Idempotencja przez `maile_goscia (uczestnik_id, powod, dzien)` — zadanie cron potrafi wystartować dwa razy. Istniejących funkcji powiadomień NIE rusza: wysyłkę dokłada osobny wyzwalacz obok nich. Zadanie `bojo-maile-gosci` o 16:10 UTC. Testy: `supabase/test/poczta-goscia.sql` |
| `134_mail_powitalny` | **Pierwsza wiadomość, jaką Bojo wysyła nowemu użytkownikowi.** Przy rejestracji hasłem GoTrue wysyłał „potwierdź adres” i na tym kontakt się kończył; przy Google nie było nawet tego. KIEDY jest tu decyzją, nie szczegółem: wyzwalacz `powitaj_nowe_konto()` czeka na POTWIERDZENIE adresu (`email_confirmed_at` z NULL na wartość), żeby powitanie nie przyszło równolegle z prośbą o potwierdzenie — i żeby nie witać kogoś, kto konta nigdy nie potwierdzi. Przy Google adres jest potwierdzony już przy INSERT, więc jeden warunek łapie oba przypadki. Uogólnia dziennik: `maile_goscia` → `maile_wyslane` z drugim kluczem (`user_id`) i `CHECK (num_nonnulls(uczestnik_id, user_id) = 1)`; rename bezpieczny, bo tabelę czyta tylko `wyslij_mail_do_goscia()`, poprawiana w tej samej migracji, a na produkcji była pusta. Idempotencja powitania NIE ma daty w kluczu — ma pójść raz w życiu konta, nie raz dziennie |
| `135_wygasla_oferta_na_koniec_kolejki` | **Odpuszczenie i wygaśnięcie oferty to DWIE RÓŻNE RZECZY.** Do `135` obie ustawiały `claim_passed`, więc kto nie odpowiedział na ofertę w oknie (domyślnie 3 h) — bo spał albo nie miał zasięgu — wypadał z kolejki NA ZAWSZE, bez jednego słowa. Okno „Odpuszczasz to miejsce?" obiecywało przy tym wprost: „kolejna oferta przyjdzie, gdy zwolni się następne miejsce". Decyzja właściciela: świadoma odmowa wypada, brak odpowiedzi wraca na KONIEC kolejki. Nowa kolumna `oferta_wygasla_at`; kolejność kolejki `ORDER BY (oferta_wygasla_at IS NOT NULL), oferta_wygasla_at, zapisano_at`. Nowy typ powiadomienia `oferta_wygasla` — wygaśnięcie przestało być ciche. Dokłada `oferta_wygasla_at` do pól, których przeglądarka nie zmienia (`pilnuj_wlasnego_wpisu` z `132`). **Przy okazji:** `powiadom_o_odrzuceniu_prosby()` (`076`) nie sprawdzało, KTO usuwa wiersz, a „Anuluj" w banerze gracza woła ten sam DELETE co odrzucenie — gracz, który sam wycofał prośbę, dostawał „Organizator nie przyjął Twojej prośby". Asercje w `supabase/test/rls.sql` |
| `136_push_prowadzi_tam_co_dzwonek` | Powiadomienie `niepotwierdzony_wpis_goscia` (`084`) mówi „Potwierdź, że to Ty" i ma prowadzić na `/gracz/przejmij/{token}`. Dzwonek tak robił, push NIE MÓGŁ: wyzwalacz z `119` nie wkładał `claim_token` do ładunku, więc funkcja brzegowa widziała tylko `event_id` i odsyłała na stronę meczu, gdzie nie ma czego potwierdzić — mimo że jej własny komentarz deklaruje parytet z dzwonkiem. Ciało skopiowane z `119`, dołożone jedno pole |
| `137_poczta_dociera_do_goscia` | **Trzy obietnice bez pokrycia w kanale z `133`.** (1) Gość w poczekalni dostawał „Masz miejsce w składzie" — `wyslij_mail_do_goscia()` odczytywało `pending_approval` i NIE przekazywało go dalej; ładunek niesie teraz `czeka_na_akceptacje`. (2) O rozpatrzeniu prośby gość nie dowiadywał się w ogóle (wyzwalacze `076` wymagają konta) — nowe powody `zaakceptowano` i `odrzucono`. (3) Gość na rezerwie NIE DOSTAWAŁ OFERTY NIGDY: `sync_reserve_claim()` filtrowało `user_id IS NOT NULL`, bo oferta szła wyłącznie przez `notifications` — wpis stał w kolejce i był omijany bez śladu, a mail „jesteś na rezerwie" obiecywał „damy znać, gdy zwolni się miejsce". Filtr zamieniony na `(user_id IS NOT NULL OR guest_email IS NOT NULL)`, oferta idzie mailem (powód `oferta`, z terminem). Żeby nie była kolejną obietnicą bez pokrycia: `przyjmij_oferte_goscia()` / `odpusc_oferte_goscia()` (uprawnieniem token, ale baza sprawdza, że oferta STOI i nie wygasła) oraz `oferta_do` w `podejrzyj_wpis_goscia()`. Gość BEZ adresu jest dalej pomijany — nowa kolumna pochodna `ma_guest_email` niesie sam FAKT (adres pozostaje nieczytelny przez API od `127`), żeby organizator widział, kogo kolejka nie zaprosi. Testy: `supabase/test/poczta-goscia.sql` |
| `138_oferta_wygasla_at_do_odczytu` | **Poprawka błędu w `135`:** dodała kolumnę `oferta_wygasla_at` i nie nadała na nią `GRANT SELECT`. Migracja `127` zamieniła tabelowy `SELECT` na uprawnienia KOLUMNOWE, więc od tamtej pory **każda nowa kolumna dziedziczy `INSERT`/`UPDATE`, ale nie `SELECT`**. `getEvent()` wymienia tę kolumnę w swoim `select()`, więc PostgREST odrzucałby zapytanie i strona meczu przestałaby się wczytywać — a objaw byłby mylący, bo `psql` czyta kolumnę bez problemu i wywraca się wyłącznie ruch przez API. Klasę błędu pilnuje odtąd sekcja „Kolumny, które CZYTA aplikacja, są czytelne" w `supabase/test/rls.sql`: lista jeden do jednego z zapytaniem `getEvent()`, wykonana jako `authenticated` (migracje i testy idą jako superuser, dla którego granty nie mają znaczenia — dlatego wcześniej przechodziło na zielono) |
| `139_strazniki_powiadomien_o_zmianie` | **Trzy wyzwalacze reagujące na tę samą edycję miały trzy różne zdania o tym, kiedy wypada się odezwać.** `powiadom_o_zmianie_terminu()` (`065`) sprawdzało wyłącznie, czy zmieniła się data albo godzina — bez `status` i bez `event_date >= dzis_pl()`, które `114` ma od początku. Poprawienie daty w meczu ODWOŁANYM wysyłało więc całemu składowi „Nowy termin: …", czyli komunikat czytany jak „mecz wraca". Dołożone dwa warunki, słowo w słowo te z `114`. Druga rzecz: PRZYWRÓCENIE meczu było ciche — `070` milczy świadomie („to nie jest zła wiadomość"), ale skład dostał wcześniej „Mecz odwołany" i porobił inne plany, a okno odwołania wprost tę drogę zachęca. Nowy, OSOBNY wyzwalacz `powiadom_o_przywroceniu()` (`070` nietknięte) pisze do DOKŁADNIE tych, którzy dostali `mecz_odwolany` dla tego meczu — kto dołączył po odwołaniu, nie widział złej wiadomości i nie ma go po co prostować; to jednocześnie naturalny dedup, domknięty warunkiem „raz na dobę" wzorem `129`. Trzecia: `powiadom_gosci_o_zmianie_meczu()` (`133`) nie rozpoznawało przywrócenia, bo przy samym cofnięciu odwołania żadne z porównywanych pól się nie zmienia. Testy: `supabase/test/powiadomienia-o-zmianie.sql` |
| `140_poczta_do_kont` | **Uczestnik Z KONTEM bywał gorzej poinformowany niż gość BEZ konta.** Gość z adresem dostaje maile od `133`; posiadacz konta — dzwonek i push, ten drugi wyłącznie po włączeniu w przeglądarce. Kto nie włączył i nie wszedł do aplikacji, o odwołaniu meczu nie dowiadywał się wcale. `wyslij_mail_do_konta()` obok `wyslij_mail_do_goscia()` (ten sam wzorzec: ciche wyjście bez konfiguracji, całość w `EXCEPTION WHEN OTHERS`, bo kanał dodatkowy nie może wywrócić odwołania meczu) plus wyzwalacz `wyslij_mail_po_powiadomieniu()` na `notifications`, OBOK pushowego z `109`. WĄSKA lista czterech powodów — `mecz_odwolany`, `zmiana_terminu`, `zmiana_warunkow_meczu`, `mecz_przywrocony` — czyli dokładnie te, przy których niedoręczenie kosztuje czyjś wyjazd na boisko; lista siedzi w migracji, nie w konfiguracji, żeby piąty powód wymagał decyzji, a nie wpisu w tabeli. Świadomie BEZ `przypomnienie_o_meczu` (dzienny mail do całego składu to inna skala). Nowa kolumna `profiles.mail_wylaczone`, osobno od `push_wylaczone`: „nie zawracaj mi telefonu" i „nie pisz do mnie" to różne decyzje. **Uwaga na indeks:** `maile_wyslane_konto` obejmował `(user_id, powod)` bez meczu, bo służył powitaniu („raz w życiu konta") — zostawiony tak, sprawiłby, że DRUGI odwołany mecz nie wysłałby nic. Powitanie ma teraz własny indeks częściowy (`event_id IS NULL`), powody meczowe swój, z `event_id` i dobą. Testy: `supabase/test/poczta-do-kont.sql` |
| `141_zapisy_zamkniete` | **Organizator z 10 osobami na 14 miejsc nie miał czym powiedzieć „gramy w tym składzie".** Zostawało zmniejszenie liczby miejsc (kłamie o boisku, nie do cofnięcia bez pamiętania poprzedniej wartości, rozjeżdża pułapy przy osobnej puli bramkarzy) albo odwołanie meczu (wysyła całemu składowi komunikat odwrotny do prawdy — `139`, `140`). Kolumna `events.zapisy_zamkniete` plus strażniki wewnątrz `dolacz_do_meczu()` i `dolacz_do_meczu_jako_goscie()`. **Granica jest w tych funkcjach, nie w polityce RLS ani w interfejsie:** obie są `SECURITY DEFINER` i stanowią jedyne wejście do `event_participants` dla zapisującego się, a klucz `anon` siedzi jawnie w paczce JS, więc schowany przycisk niczego nie broni. **Blokuje** zapis konta i gościa, tak samo do składu jak na rezerwę (kolejka do meczu rozstrzygniętego to czekanie na coś, co nie nadejdzie). **Nie blokuje** — świadomie — organizatora dopisującego gościa ręcznie, oferty zwolnionego miejsca dla osoby JUŻ stojącej w kolejce (`sync_reserve_claim`), wypisania się, ani odzyskania `claim_token` przez gościa zapisanego przed zamknięciem. To ostatnie decyduje o MIEJSCU strażnika w funkcji gościa: stoi PO gałęziach „masz już wpis", bo postawiony przed nimi zamieniłby zamknięcie zapisów w odebranie ludziom dostępu do własnego wpisu. **Rozłączne ze `status = 'cancelled'`** i tak ma zostać: wspólna kolumna ze stanem wyglądałaby schludniej, ale kazałaby przepisać każdy warunek na odwołanie w bazie i w kodzie. Zamknięcie zapisów NIE wysyła żadnego powiadomienia — dla osoby w składzie nic się nie zmienia. Testy: `supabase/test/zapisy-zamkniete.sql` |
| `143_zegar_kolejki_rezerwy` | **Kolejka rezerwowa nie miała zegara.** `sync_reserve_claim()` (`118`/`130`/`135`) jest wołane wyłącznie czyimś kliknięciem — wejściem na stronę meczu, wypisaniem się kogoś, odpuszczeniem oferty. Gdy oferta wygasała i nikt nie otwierał strony, kolejka STAWAŁA: wygasła oferta stała dalej, następna osoba nie dostawała niczego, a po starcie meczu funkcja wychodzi natychmiast, więc taka oferta nie wygasała już NIGDY. Sprawdzone zapytaniami na bazie (audyt 2026-09-12, ustalenie `S-1` w `docs/przeplyw-organizatora.md`). Nowa `porzadkuj_kolejki_rezerwy()` przegląda aktywne, przyszłe mecze z niepustą rezerwą i woła ISTNIEJĄCĄ `sync_reserve_claim()` — reguła „czy jest wolne miejsce" NIE jest tu powtórzona, żeby nie rozjechała się przy pierwszej zmianie. Zadanie `bojo-kolejka-rezerwy` co 15 minut — dolny limit okna oferty (`events_reserve_claim_minutes_check`) to 15 min, więc rzadsze zadanie czyniłoby kontrolkę w kreatorze nieprawdziwą. Testy: `supabase/test/kolejka-zegar.sql` |
| `144_przypomnienie_zna_zamkniete_zapisy` | **Przypomnienie dzień przed meczem nie wiedziało o zamkniętych zapisach ani o rezerwie.** `wyslij_przypomnienia()` (`129`) powstała przed zamykaniem zapisów (`141`) i mówiła organizatorowi „brakuje 11 (3/14)" na meczu, który sam zamknął słowami „gramy w tym składzie" — a dwie osoby czekające na rezerwie były przy tym niewidzialne. Trzy warianty zamiast dwóch, dla obu bloków (organizator gra / nie gra): „zapisy zamknięte (N/M)" bez „brakuje"; „brakuje N (W/M) · K osób czeka na rezerwie" gdy ktoś czeka; „brakuje N (W/M)" bez zmian, gdy rezerwa pusta. Nowy pomocnik odmiany `odmien_czeka_na_rezerwie()`, wzorem `odmien_nie_oddalo()` z `131` (ta sama reguła 12–14). Blok C („po meczu") nietknięty. Testy: rozszerzony `supabase/test/przypomnienia.sql` |
| `160_rozliczenie_bez_organizatora` | **Blok C („po meczu") w `wyslij_przypomnienia()` liczył organizatora jako dłużnika samego siebie.** Organizator grający we własnym meczu ma wiersz `has_paid = false` jak każdy inny, dopóki nikt go nie odhaczy — więc na meczu, gdzie zapłacił każdy poza nim, przypomnienie i tak mówiło „odhacz wpłaty — 1 osoba jeszcze nie oddała". Ciało funkcji skopiowane z `144` słowo w słowo; jedyna zmiana to `AND x.user_id IS DISTINCT FROM e.organizer_id` w trzech podzapytaniach bloku C (bloki A i B nietknięte — nie mają nic wspólnego z zaległościami). Lustro tej samej reguły po stronie frontendu: `winienWplate()` w `lib/payments.ts`. Bez nowej kolumny — rozważane i odrzucone przy tej okazji: przeliczanie kosztu obiektu na faktyczny skład, bo `event_participants` jest listą ludzi zapisanych PRZEZ Bojo, nie listą ludzi na boisku (patrz `docs/faza1-organizator-plan.md`, sekcja F-2). Testy: rozszerzony `supabase/test/przypomnienia.sql` |
| `142_notatka_odwolania` | **Okno „Odwołać mecz?" mówiło, KTO dostanie powiadomienie, ale organizator nie miał gdzie napisać DLACZEGO ani co dalej.** Jedyną drogą było „Odwołaj i wyślij wiadomość" — osobna wiadomość na czacie, którą widzi tylko ten, kto tam zajrzy; kto dostał wyłącznie dzwonek, push albo maila, widział gołe „Organizator odwołał ten mecz". Nowa kolumna `events.notatka_odwolania` — treść dołączona do WSZYSTKICH kanałów, które i tak już wychodzą przy odwołaniu, nie nowy kanał: dzwonek (`powiadom_o_odwolaniu()`, `070`) dopisuje ją do `body`, więc push (czyta ten sam `body`, `102`) dostaje ją za darmo; `wyslij_mail_do_konta()` (`140`) i `wyslij_mail_do_goscia()` (`133`/`137`) dokładają pole `notatka` w ładunku do funkcji brzegowej `powiadom-goscia`, WYŁĄCZNIE dla powodu odwołania (`mecz_odwolany` / `odwolanie`) — pozostałe trzy powody z `140` (zmiana terminu, zmiana warunków, przywrócenie) nie mają z notatką nic wspólnego, nawet gdyby kolumna akurat coś niosła. `cancelEvent()` (`lib/events.ts`) ZAWSZE nadpisuje kolumnę, także na `null` przy pustym polu — inaczej drugie odwołanie tego samego meczu, bez nowej notatki, wysłałoby ludziom treść sprzed tygodnia jako aktualną. `restoreEvent()` zeruje ją jawnie przy przywróceniu, a wyzwalacz `wyczysc_notatke_po_przywroceniu()` robi to samo w bazie jako sieć bezpieczeństwa dla ścieżek z pominięciem aplikacji. Ta sama notatka trafia też na czat przy „Odwołaj i wyślij wiadomość" (`tekstOdwolania()` w `lib/eventShare.ts`) i do czerwonego banera „Mecz odwołany" na stronie meczu — cztery miejsca, jeden tekst. Testy: `supabase/test/notatka-odwolania.sql` |
| `148_kasowanie_meczu_z_prosba` | **Mecz z nierozpatrzoną prośbą o dołączenie nie dawał się usunąć — i to REGRESJA, nie nowy błąd.** `powiadom_o_odrzuceniu_prosby()` wisi na `BEFORE DELETE ON event_participants`; przy `DELETE FROM events` kaskada odpala go już PO zniknięciu wiersza meczu, więc wstawiane powiadomienie łamało `notifications_event_id_fkey` i wywracało całe kasowanie. Osłonę `IF NOT FOUND THEN RETURN OLD` dołożyła `116`, a `135` zdjęła ją po cichu, biorąc ciało funkcji z `076` (wersji sprzed `116`) po to, by dołożyć warunek `auth.uid()`. To jest ta klasa pułapki, której `CREATE OR REPLACE FUNCTION` nie pokazuje w diffie: nadpisujesz całą funkcję, a nie widzisz, co w niej było. `148` łączy oba warunki. Testy: `supabase/test/kasowanie-meczu.sql` sprawdza obie strony naraz — kasowanie meczu przechodzi ORAZ odrzucenie pojedynczej prośby dalej powiadamia; bez tej drugiej asercji „naprawą" byłoby wyłączenie powiadomienia |
| `126_szukanie_bez_ogonkow` | `fields.szukaj_norm` — kolumna GENEROWANA (nazwa + adres, małymi literami, bez polskich ogonków) plus indeks GIN po trigramach (`pg_trgm`). Szukanie boisk robiło `ilike '%<fraza>%'` na `name`/`address`, a Postgres porównuje znak po znaku: „poznan" NIE jest zgodne z „Poznań". Nikt nie pisze ogonków w szukajce na telefonie, więc wpisanie miasta zwracało ZERO wyników przy 38 tysiącach obiektów w katalogu. `translate()`, nie `unaccent()`: `unaccent()` nie jest IMMUTABLE, więc nie wolno go użyć w kolumnie generowanej ani zaindeksować bez własnej funkcji-owijki; `translate()` jest immutable i nie wymaga rozszerzenia. Mapowanie MUSI być identyczne z `foldText()` w `frontend/src/lib/searchText.ts` — filtr lokalny w `VenueExplorer` przepuszcza dalej to, co znajdzie serwer, więc rozjazd którejkolwiek strony wycina wyniki. Wielkie litery są w mapowaniu mimo `lower()` przed nim, bo `lower()` zależy od locale bazy. `searchExplorerFields()` ma wyjście awaryjne na stare `or(...)`, gdy kolumny jeszcze nie ma (migracje puszcza się ręcznie) |
| `162_zgloszenia_turniej_wyglad` | Czwarty `rodzaj` w `zgloszenia_bledow` (`099`): `turniej_wyglad` — organizator prosi Bojo o inny wygląd strony turnieju wprost z panelu (`components/turnieje/PanelProsbaOWyglad.tsx`), bez osobnego formularza kontaktowego. Nowa kolumna `turniej_id` (`ON DELETE CASCADE`, ten sam wzorzec co `field_id` dla rodzaju `obiekt`) i dziewiąty parametr `p_turniej_id` w `zapisz_zgloszenie_bledu()` — stara ośmioparametrowa sygnatura funkcji jest jawnie skasowana PRZED utworzeniem nowej, żeby wywołanie bez tego parametru nie trafiło przez przypadek w starą wersję. Zmiana wyłącznie zbiera TREŚĆ prośby: wygląd i tak zmienia człowiek po stronie Bojo, admin czyta ją w `/admin/bledy` razem z resztą zgłoszeń, z linkiem prosto do panelu tego turnieju |
| `163_gosc_widzi_swoja_platnosc` | Gość bez konta widzi pod linkiem do swojego wpisu (`/gracz/przejmij/[token]`) to samo co gracz z kontem na karcie „Twoja płatność”: sposób płatności, status wpłaty i **numer BLIK**. `podejrzyj_wpis_goscia()` dostaje osiem kolumn (`metody_platnosci`, `metoda_platnosci`, `karta_sportowa`, `znizka_karty_grosze`, `pokaz_status_platnosci`, `oplacone`, `blik_telefon`, `blik_pozniej`); zmiana typu wyniku, więc `DROP FUNCTION` + `CREATE` (wzorzec `128`/`137`), pierwsze 15 kolumn bez zmian. Uprawnieniem jest token wpisu. Numer BLIK wyłącznie dla wpisu w składzie (nie rezerwa, nie poczekalnia, nie obserwujący), meczu nieodwołanego, płatnego i przyjmującego BLIK, od 60 min przed startem — lustro `canSeeBlikPhone()`/`BLIK_PHONE_REVEAL_MINUTES`, pilnowane przez `platnoscGoscia.test.ts`. Asercje: `supabase/test/poczta-goscia.sql`, sekcja 6. Bezpieczna dla skanera ryzyka (jedzie automatem) |
| `164_naprawa_rozjazdu_produkcji` | **Dziennik migracji na produkcji mówił „zastosowana”, a obiektu w bazie nie było** — backfill (`--oznacz-do`, 2026-09-22) widzi wyłącznie tabele, więc `126` (kolumna `fields.szukaj_norm`), `131` (funkcja `odmien_nie_oddalo()`) i `117` (`dopnij_subskrypcje_push()`) zostały zaliczone bez realnego zastosowania. Skutek: `bojo-przypomnienia` padało na produkcji CODZIENNIE od 2026-09-12 do 2026-09-26 (ani „jutro grasz”, ani „domknij mecz”), a szukanie obiektu w kreatorze bez polskich znaków nie działało (194 obiekty z „lodz” w adresie, zero trafień). Migracja powtarza dosłownie idempotentne fragmenty tych trzech plików — zero nowej logiki. Dodatkowo kasuje trójkę funkcji i wyzwalacz gier cyklicznych z `073` (`utworz_termin_serii`, `utworz_nalezne_terminy_serii`, `powiadom_o_nowym_terminie_serii`), które na produkcji też nigdy nie powstały: decyzja właściciela (runda 9, D-4) jest, że ta funkcja znika całkowicie (pełne usunięcie tabel → PR-L), więc migracja nie odtwarza ich, tylko usuwa też z baz budowanych z repo. `DROP FUNCTION`/`DROP TRIGGER` są dla skanera ryzyka odwracalne, więc bezpieczna, jedzie automatem. Nowy strażnik po każdym przebiegu migracji — `scripts/odcisk-schematu.sh` — porównuje bazę z repo i zgłasza braki tej samej klasy na przyszłość; osobny codzienny workflow `zdrowie-produkcji.yml` pilnuje, czy zadania `pg_cron` faktycznie przechodzą, nie tylko czy istnieją. Testy: `supabase/test/przypomnienia.sql` odtwarza dokładnie stan produkcji (drop + `\ir 164`) |
| `166_gry_cykliczne_odpiecie` | **Bezpieczna połowa usunięcia gier cyklicznych (PR-L, runda 9, D-4).** `164` skasowała już trójkę funkcji serii, ale dwie funkcje SPOZA modułu wciąż je CZYTAŁY z zewnątrz: `pilnuj_uprawnien_do_grupy()` (`092`) miała gałąź `NEW.recurring_event_id IS NOT NULL` dla wpisów, które kopiowały `group_id` bez sprawdzania uprawnień — martwa od `164`, bo funkcja, która taki wpis tworzyła, już nie istnieje; `delete_account()` (`016`) anonimizowała organizatora w `recurring_events`. Obie przedefiniowane (`CREATE OR REPLACE`) bez gałęzi/wiersza dotyczącego serii. Do tego `cron.unschedule('bojo-terminy-serii')` (`073`) — zadanie wołało funkcję, którą `164` skasowała. Bez tej migracji `167` (DROP TABLE/COLUMN) wywróciłaby przypięcie meczu do grupy i usunięcie konta w chwili kliknięcia. Bezpieczna dla skanera ryzyka, jedzie automatem |
| `167_gry_cykliczne_usuniecie` | **RĘCZNA.** Kasuje to, co po `164`/`166` zostaje z modułu gier cyklicznych: `ALTER TABLE events DROP COLUMN recurring_event_id CASCADE` (zabiera też indeksy `idx_events_recurring`/`uniq_events_seria_termin` z `073`), `DROP TABLE recurring_event_invites`, `DROP TABLE player_stats` (martwa od `043`, jedyną kolumną-odniesieniem żyła w tym module) i na końcu `DROP TABLE recurring_events`. Kolejność ma znaczenie: kolumna i tabele WSKAZUJĄCE na `recurring_events` najpierw, sam szablon na końcu — inaczej klucz obcy blokuje `DROP`. Mecze, które były terminami serii, zostają zwykłymi meczami: tracą kolumnę, nie wiersz. Zweryfikowane na `baza-testowa.sh` — puszczona dwa razy pod rząd, drugi przebieg tylko `NOTICE: … skipping` |
| `168_gosc_zostawia_email` | **Gość dopisany ręcznie przez organizatora nie miał jak sam zostawić e-maila** (Z-5, `docs/faza1-runda10-plan.md`) — pole „E-mail" istniało wyłącznie w oknie organizatora, a ten zwykle adresu kolegi z WhatsAppa nie zna: na produkcji 29 z 29 takich wpisów w 60 dni było bez adresu, czyli bez potwierdzenia, przypomnienia i informacji o odwołaniu. Nowa `ustaw_email_goscia(p_token, p_email)` — token jest uprawnieniem (wzorzec `128`/`137`), ale `UPDATE ... WHERE guest_email IS NULL` pozwala ustawić adres TYLKO RAZ: link, który wyciekł, nie może przekierować już istniejącego kanału, a wyścig dwóch równoległych wywołań rozstrzyga to samo `WHERE` (drugie dostaje zero wierszy). Walidacja e-maila lustrem `dolacz_do_meczu_jako_goscie()` (`082`) — `LIKE '%@%.%'` + limit 100 znaków. Po ustawieniu adresu funkcja od razu woła ISTNIEJĄCĄ `wyslij_mail_do_goscia(v_id, 'zapis')` (`133`/`137`/`142`) — bez zmian we funkcji brzegowej, bo powód `zapis` już ma trzy warianty treści (skład/rezerwa/poczekalnia). `podejrzyj_wpis_goscia()` dostaje 22. kolumnę `ma_email` (sam FAKT, nie treść — `guest_email` od `127` nie wychodzi do `anon`), więc `DROP FUNCTION` + `CREATE`, wzorcem `163`; pierwsze 21 kolumn bez zmian. Sprawdzone przy pisaniu (nie decyzja, weryfikacja): żaden wyzwalacz `UPDATE` na `event_participants` nie odpala się na samej zmianie `guest_email` — `trg_pilnuj_wlasnego_wpisu` (`135`) wychodzi wcześnie dla wywołań spoza `anon`/`authenticated` (funkcja SECURITY DEFINER biegnie jako właściciel), a `trg_powiadom_o_akceptacji`/`trg_powiadom_o_zmianie_kompletu`/`trg_powiadom_o_progu_gry` liczą różnicę konkretnych pól OLD/NEW, która przy niezmienionym `is_reserve`/`pending_approval` wychodzi zerem. Bezpieczna dla skanera ryzyka (jedzie automatem). Testy: `supabase/test/poczta-goscia.sql` (sekcja „Gość zostawia e-mail"), `supabase/test/rls.sql` (zmyślony token) |
| `169_poczta_do_kont_bez_pusha` | **Poczta do konta jako ZAPAS, gdy konto nie ma pusha** (Z-1, `docs/faza1-runda10-plan.md`) — `140` wysyłała mail tylko przy odwołaniu/zmianach terminu/warunków/przywróceniu, zakładając, że resztę doniesie push; na produkcji push ma 3 z 33 graczy i 2 z 9 organizatorów, przypomnienie dzień przed czytało 5 z 12 osób (mediana po 19,5 h), 7 z 13 zaproszeń nie przeczytano wcale — gość bez konta z adresem był lepiej poinformowany niż gracz z kontem. Cztery istniejące typy (`przypomnienie_o_meczu`, `reserve_claim_offered`, `zaproszenie_na_mecz`, `po_meczu_do_domkniecia`) dostają mail WYŁĄCZNIE gdy `NOT EXISTS` wiersza w `push_subscriptions` dla tego konta — żadnego nowego typu powiadomień. `wyslij_mail_do_konta()` dostaje bezpiecznik dzienny (`v_krytyczny` odróżnia cztery powody z `140`, bez limitu, od czterech nowych): gdy `maile_wyslane` z bieżącej doby ma już `limit_dzienny` wierszy (domyślnie 80, wpis w `konfiguracja_poczty` bez migracji), nowy powód jest po cichu pomijany — limit chroni wspólny z mailami logowania dzienny limit Resend (100/dzień na darmowym planie). Treść czyta `notifications.body` tego samego wiersza (`v_tresc`, wyzwalacz jest AFTER INSERT) — jedno źródło zdania zamiast drugiej kopii w SQL; `reserve_claim_offered` dodatkowo liczy `oferta_do` z `claim_offered_at`/`reserve_claim_minutes`. Payload JSON dostaje `organizator` (`e.organizer_id = p_user`), `tresc`, `oferta_do`. Ciało `wyslij_mail_po_powiadomieniu()` ma teraz `IF`/`ELSIF`: pierwszy warunek (cztery krytyczne) bez zmian, drugi (cztery nowe) dokłada `NOT EXISTS (SELECT 1 FROM push_subscriptions …)`. **Kolejność wdrożenia ma znaczenie**: funkcja brzegowa `powiadom-goscia/tresc.ts` (branch `claude/funkcje/runda10`) musiała pójść PRZED tą migracją — odwrotnie `tresc()` dostałaby nieznany powód, zwróciła `null`, a `maile_wyslane` i tak zapisałaby „wysłane". Podmiana ciała dwóch funkcji, bez DROP/TRUNCATE/DELETE/RENAME — bezpieczna dla skanera ryzyka, jedzie automatem. Testy: `supabase/test/poczta-do-kont.sql` |
| `170_gosc_karta_sportowa` | **Gość bez konta nie mógł zadeklarować karty sportowej** — okno „Dołącz do meczu bez logowania” nie miało pola „Mam kartę sportową”, choć zalogowany przy tym samym meczu je widział (zgłoszone z produkcji, mecz z Multisportem). `dolacz_do_meczu_jako_goscie()` przyjmowała `p_karta_sportowa` od `082`, ale NIE dostawcę karty; dostaje `p_dostawca_karty TEXT DEFAULT NULL` i zapisuje `sports_card_provider` tą samą regułą co `dolacz_do_meczu()` (`078`/`141`): tylko przy zaznaczonej karcie. Sygnatura 6 → 7 argumentów, więc `DROP FUNCTION` starej + `CREATE` — samo `CREATE OR REPLACE` zostawiłoby dwa przeciążenia, między którymi PostgREST nie wybiera. Nowy argument ma DEFAULT, więc wywołania z mniej argumentami (`supabase/test/zapisy-zamkniete.sql`) działają bez zmian; kształt wyniku bez zmian, ciało przepisane z `141`. Frontend wysyła `p_dostawca_karty` tylko przy zaznaczonej karcie, a na `PGRST202` (baza jeszcze bez `170`; na produkcji kolejka stała wtedy przed ręczną `167`) ponawia zapis bez dostawcy (`joinEventAsGuest()`), więc ani zwykły zapis gościa, ani zapis z kartą nie zależy od tego, czy `170` już weszła; do jej wejścia ginie wyłącznie dostawca karty. Idempotentna (sprawdzone na `baza-testowa.sh`, drugi przebieg: `NOTICE … skipping`). Bezpieczna dla skanera ryzyka (jedzie automatem) |
| `171_turniej_dolaczenie_i_wolne_losy` | **Dołączenie do drużyny z linku nie działało nigdy + wolny los blokował terminarz** (turniej pokazowy w Luboniu, `docs/turnieje-poprawki-lubon.md` P0-1/P0-2). `dolacz_do_druzyny_kodem()` (`145`) zwraca `RETURNS TABLE (druzyna_id, turniej_id, …)`, a w PL/pgSQL kolumny wyniku są zmiennymi, więc niekwalifikowane `WHERE druzyna_id = …` na `turniej_zawodnicy` kończyły się `column reference "druzyna_id" is ambiguous` na KAŻDEJ drodze (kapitan, „to ja”, nowy wiersz); ciało przepisane z `145` z aliasami tabel, poza tym bez zmian. Nowa `czy_wolny_los(turniej_mecze)` (walkower z jedną drużyną i bez źródeł, lustro `czyWolnyLos()` we froncie); `zapisz_terminarz()` (`146`) nie liczy wolnych losów jako meczów, które blokują nadpisanie terminarza. Same `CREATE OR REPLACE`, idempotentna, bezpieczna dla skanera ryzyka (jedzie automatem). Testy: `supabase/test/rls.sql` (sekcje „zapisz_terminarz…” i „dołączenie do drużyny z linku, wszystkie trzy drogi”) |
| `172_turniej_kapitana_wskazuje_organizator` | **Link do drużyny tylko dołącza, kapitana wskazuje organizator** (decyzja właściciela 2026-11-08, `docs/turnieje-poprawki-lubon.md`). `dolacz_do_druzyny_kodem()` przy `p_jako_kapitan = true` rzuca „Kapitana drużyny wskazuje organizator turnieju” (parametr zostaje w sygnaturze, żeby stary klient dostał zdanie zamiast błędu PostgREST); dotąd pierwsza osoba z linku drużyny bez kapitana zostawała kapitanem. Nowa `ustaw_kapitana_druzyny(p_druzyna, p_zawodnik)` (SECURITY DEFINER): wołać może zarządzający drużynami albo obecny kapitan, kapitanem zostaje wyłącznie zawodnik z kontem, w jednym miejscu ustawia `turniej_druzyny.kapitan_id` i flagę `turniej_zawodnicy.kapitan`. Warunek uprawnień przez `IS DISTINCT FROM`: z `=` drużyna bez kapitana (`kapitan_id IS NULL`) przepuszczała każdego, złapane asercją przed commitem. Same `CREATE OR REPLACE`, automatem. Testy: `supabase/test/rls.sql`, sekcja „dołączenie do drużyny z linku i kapitan wskazany przez organizatora” |
| `173_turniej_proba_organizatora` | **„Przetestuj” obok „Rozpocznij turniej”**: `utworz_probe_turnieju(p_turniej)` (tylko `czy_zarzadza_turniejem`) kopiuje turniej z terminarzem jako turniej `trwa`, `na_link`, opis z markerem `[TURNIEJ-TEST]` (ten sam co `supabase/zadania/kopia-turnieju-do-testow.sql` i `wyczysc-testowe.sql`). Boiska, grupy, drużyny (`dodana_recznie = true`, więc wyzwalacz zgłoszeń milczy) i składy jako imiona BEZ kont (wyzwalacze `146`/`155` powiadamiają tylko konta), mecze z przemapowanymi identyfikatorami przez mapy `jsonb_object_agg(stare → gen_random_uuid())`, wszystko `zaplanowany` poza wolnymi losami (`czy_wolny_los()`, `171`), drużyny w meczach z mecz-źródłem wyczyszczone, potem `propaguj_zwyciezce_dla()`. Drużyna bez składu dostaje dwóch „Zawodników” zastępczych. Poprzednia próba tego samego organizatora o tej samej nazwie jest kasowana (DELETE wyłącznie w ciele funkcji). Automatem. Testy: `supabase/test/rls.sql`, sekcja „próba organizatora” |
| `174_turniej_godzina_w_czasie_polskim` | **Powiadomienie „Wasz mecz jest następny” z godziną w czasie polskim.** `powiadom_o_nastepnym_meczu()` (`155`) wypisywało `to_char(zaplanowany_at, 'HH24:MI')` w strefie sesji bazy (UTC), czyli godzinę za wcześnie zimą i dwie latem; warunek „mecz jest dziś” porównywał daty w UTC. Teraz oba przez `AT TIME ZONE 'Europe/Warsaw'`. Ten sam błąd był we froncie (karty meczów wycinały godzinę z zapisu UTC), stąd „start 10:00, pierwszy mecz 09:00” na turnieju pokazowym (audyty 6 i 7). Ciało przepisane z `155` bez innych zmian, automatem. Test: `supabase/test/rls.sql` ustawia godziny meczów w czasie polskim i oczekuje „ok. 11:00” |
| `175_turniej_grupa_finalowa_i_poprawa_wyniku` | **Grupa finałowa, miejsca z grup i „Popraw wynik” (turniej w Luboniu, 2026-11-18).** Format `grupy_finalowa` (CHECK na `turnieje.format`), `turniej_grupy.finalowa`, w `turniej_mecze` źródła `zrodlo_a/b_grupa_id` + `zrodlo_a/b_miejsce`. `kolejnosc_w_grupie()` liczy kolejność grupy tak samo jak `posortujTabele()` (punkty, różnica, zdobyte, nazwa, potem `pozycja_recznie`); wyzwalacz `trg_wypelnij_z_grupy` wpisuje drużyny w mecze zależne, gdy grupa rozegra wszystkie mecze, i czyści je, gdy wynik zniknie. `cofnij_wynik_meczu()` (tylko zarządzający) otwiera rozstrzygnięty mecz od nowa, kasuje jego zdarzenia i drużyny w meczach zależnych; odmawia, gdy mecz zależny już się zaczął. `zapisz_terminarz()` i `utworz_probe_turnieju()` przepisane z nowymi kolumnami. Same dokładające zmiany (DROP CONSTRAINT jest odwracalny), automatem. Test: sekcja „Turniej: miejsca z grup, grupa finałowa i poprawa wyniku” w `supabase/test/rls.sql` |
| `176_turniej_przerwy` | **Przerwy w terminarzu z nazwą i opisem (Luboń, 2026-11-18).** Tabela `turniej_przerwy` (`od_at`, `do_at`, `nazwa` 1–60 znaków, `opis` do 300, CHECK `do_at > od_at`). Czyta każdy jak terminarz, pisze `czy_zarzadza_turniejem()`. Osobny wiersz, nie atrybut meczu: przerwa przed pierwszym albo po ostatnim meczu (dekoracja) nie ma meczu do przypięcia, a zmiana godziny meczu nie przesuwa konkursu. `utworz_probe_turnieju()` przepisane z `175` z kopiowaniem przerw. Same dokładające zmiany, automatem. Test: sekcja „Turniej: przerwy z nazwą i opisem” w `supabase/test/rls.sql` |
| `177_adresy_z_nazwa` | **Adresy z nazwą zamiast uuid (decyzja właściciela 2026-11-21).** Tabela `adresy_z_nazwa` (`slug`, `turniej_id` albo `event_id`, CHECK `num_nonnulls = 1`, osobne unikalne indeksy dla turniejów i meczów, jeden adres na obiekt). `slug_z_tekstu()` (bez polskich znaków, myślniki), `nadaj_adres()` (SECURITY DEFINER, dopisek `-2`, `-3` przy powtórce), adres turnieju `nazwa-DD-MM-YYYY`, meczu `tytuł-albo-sport-DD-MM-YYYY`. Wyzwalacze AFTER INSERT na `turnieje` i `events`; błąd nadania adresu nie blokuje założenia obiektu. **Osobna tabela, nie kolumna w `events`**: uzupełnienie kolumny wymagałoby UPDATE na `events`, a tam wisi kilkanaście wyzwalaczy powiadomień; wstawienie do osobnej tabeli meczów nie dotyka. Adres stały: zmiana nazwy ani daty go nie przepisuje. Czyta każdy, pisze tylko `nadaj_adres()`. Na końcu pętla nadaje adresy istniejącym obiektom od najstarszego. Idempotentna, automatem. Frontend: `src/middleware.ts` przepisuje adres z nazwą na trasę z uuid. Test: sekcja „Adresy z nazwą (migracja 177)” w `supabase/test/rls.sql` |
| `178_wspolorganizator_po_emailu` | **Współorganizator turnieju po e-mailu (decyzja właściciela 2026-11-21).** `dodaj_wspolorganizatora(p_turniej, p_email)` (SECURITY DEFINER, tylko `czy_organizator_turnieju()`, czyli organizator albo admin): szuka konta w `auth.users` po e-mailu bez rozróżniania wielkości liter i wstawia `turniej_osoby` z pełnymi prawami (`moze_edytowac`, `moze_prowadzic`, `moze_zarzadzac_druzynami`). Brak konta, obcy wołający i ponowne dodanie organizatora kończą się czytelnym wyjątkiem. Kolumny wyniku `osoba_id`, `nazwa` (nie `user_id`: kolizja z kolumną w `ON CONFLICT`, ta sama pułapka co w `171`). Usuwanie i dalsze nadawanie praw zostaje przy organizatorze (polityki `145`). Automatem. Test: sekcja „Współorganizator po e-mailu (migracja 178)” w `supabase/test/rls.sql` |
| `179_turniej_remis_w_tabeli` | **Remis w tabeli rozstrzyga organizator (2026-11-21).** Grupa finałowa w Luboniu skończyła się trzema drużynami z identycznym bilansem, a podium ułożyło się alfabetem. `turniej_grupy.komentarz` (do 300 znaków, pod tabelą) i `turniej_grupy.kolejnosc_reczna uuid[]` (kolejność wybrana przez organizatora). Przy grupie, nie przy drużynie: `pozycja_recznie` (145) jest jedna na drużynę, a drużyna z grupy finałowej ma też pierwotną grupę. `kolejnosc_w_grupie()` (175) przepisana: ciało bez zmian, na końcu drużyny z `kolejnosc_reczna` idą pierwsze. Wyzwalacz `trg_przelicz_grupe_po_kolejnosci` woła `wypelnij_z_grupy()` po zmianie kolejności, więc drużyna w meczu zależnym (grupa finałowa, drabinka) zmienia się od razu. Automatem. Test: sekcja „Remis w tabeli: kolejność organizatora (migracja 179)” w `supabase/test/rls.sql` |
| `180_turniej_ekran_komunikat` | **Ogłoszenie i zbiórka na ekranie na halę (prośba właściciela 2026-11-21).** `turnieje.ekran_komunikat` (do 280 znaków), `ekran_link` (CHECK `^https?://`, do 500), `ekran_link_opis` (do 60). W bazie, nie w adresie ekranu: organizator zmienia ogłoszenie z telefonu, a ekran na rzutniku odświeża dane co 15 s. Same dokładające zmiany, automatem. Test: sekcja „Ekran na halę: ogłoszenie i link (migracja 180)” w `supabase/test/rls.sql` |
| `181_turniej_link_kapitana` | **Link kapitana: jednorazowe przejęcie drużyny (prośba właściciela 2026-11-22).** Tabela `turniej_kody_kapitana` (RLS: czyta zarządzający drużynami). `przygotuj_linki_kapitanow(p_turniej)` (tylko zarządzający) nadaje kody drużynom bez kapitana i zwraca stan wszystkich. `druzyna_po_kodzie_kapitana(p_kod)` (anon) pokazuje drużynę na stronie linku. `przejmij_druzyne_kapitanem(p_kod, p_zawodnik_id, p_imie)`: dołączenie przez `dolacz_do_druzyny_kodem()` (172, „to ja” albo nowy wpis), potem `kapitan_id` i flaga `turniej_zawodnicy.kapitan`, na końcu kasuje kod (link działa raz). Drużyny z kapitanem nie da się przejąć. Automatem. Test: sekcja „Link kapitana: jednorazowe przejęcie drużyny (migracja 181)” w `supabase/test/rls.sql` |
| `182_turniej_zegar_meczu` | **Zegar meczu sterowany przez prowadzącego (2026-11-22).** `turniej_mecze.zegar_od` (start bieżącego odcinka gry, NULL = zegar stoi), `zegar_sekundy` (zebrane w bieżącej połowie, CHECK ≥ 0), `polowa` (1 albo 2). Czas gry = `zegar_sekundy + (now() − zegar_od)`. Dotąd zegar liczył od `rozpoczety_at`, więc ruszał przy wejściu w tryb na żywo i nie miał pauzy. Pisze prowadzący (polityka 146). Logika: `lib/zegarMeczu.ts`. Same dokładające zmiany, automatem |
| `183_turniej_przekaz_organizacje` | **Przekazanie organizacji turnieju (2026-11-22).** `przekaz_organizacje_turnieju(p_turniej, p_user)` (SECURITY DEFINER): woła organizator albo admin, nowy organizator musi być współorganizatorem (`turniej_osoby`, 178). Zamiana miejsc: `turnieje.organizator_id` = nowy, dotychczasowy wchodzi do `turniej_osoby` z pełnymi prawami, nowy z niej wychodzi. Turniej przygotowany przez Bojo pokazuje prawdziwego organizatora. Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `184_turniej_obserwujacy` | **Obserwowanie turnieju (2026-11-22).** Tabela `turniej_obserwujacy` (`turniej_id`, `user_id`, PK z obu). RLS: każdy czyta, dodaje i usuwa wyłącznie własne wiersze; organizator NIE widzi listy obserwujących. Czwarte źródło „moich” turniejów obok organizatora, `turniej_osoby` i `turniej_zawodnicy` (`getMojeTurniejeZRola()`). Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `185_turniej_prowadzacy_meczow` | **Rola „Prowadzący mecze” (2026-11-25).** `dodaj_osobe_turnieju(p_turniej, p_email, p_rola)` (SECURITY DEFINER, tylko organizator/admin): `'wspolorganizator'` = pełne prawa jak 178, `'prowadzacy'` = tylko `moze_prowadzic` (start, zegar, zdarzenia, wynik przez `czy_prowadzi_mecz()` z 146). Ponowne dodanie ustawia rolę na nowo. `cofnij_wynik_meczu()` (175) wpuszcza prowadzącego (`czy_prowadzi_mecz`) i zeruje zegar (182). Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `186_turniej_prosby_do_druzyny` | **Prośby gracza do drużyny (2026-11-25).** Tabela `turniej_prosby` (`typ`: `dolaczenie` / `to_ja` / `kapitan`, `status`: `czeka` / `przyjeta` / `odrzucona`, jedna czekająca prośba danego typu od osoby do drużyny). RLS: czyta autor i `czy_kapitan_druzyny()` (kapitan + zarządzający); zapis tylko przez `zloz_prosbe_do_druzyny()` i `rozpatrz_prosbe_do_druzyny()` (SECURITY DEFINER). `dolaczenie`/`to_ja` rozpatruje kapitan albo zarządzający, `kapitan` tylko zarządzający. Przyjęcie: nowy wiersz składu, `user_id` na wpisie bez konta albo kapitan; reszta czekających próśb tej osoby w turnieju odrzucona. Powiadomienia `turniej_prosba_do_druzyny` (do kapitana, bez kapitana do organizatora) i `turniej_prosba_rozpatrzona`. Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `187_turniej_wycofanie_i_nazwa_druzyny` | **Wycofanie i nazwa drużyny (2026-11-25).** `turnieje.kapitan_zmienia_nazwe` (`do_zamkniecia_zapisow` domyślnie / `zawsze` / `nigdy`) i wyzwalacz `pilnuj_nazwy_druzyny()` na `turniej_druzyny.nazwa`: kapitan, który nie zarządza turniejem, dostaje błąd po czasie. Prośba `wycofanie` w `turniej_prosby` (CHECK poszerzony; składa tylko kapitan, rozpatruje zarządzający, przyjęcie = `status = 'wycofana'`, drużyna nie znika). Przy okazji: „Wycofaj drużynę” u kapitana dotąd nic nie robiło (DELETE tylko dla zarządzających, 145). Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `188_turniej_anuluj_prosbe` | **Cofnięcie prośby do drużyny (2026-11-27).** `anuluj_prosbe_do_druzyny(p_prosba)` (SECURITY DEFINER): autor kasuje własną, jeszcze czekającą prośbę z `turniej_prosby`; rozpatrzonej i cudzej nie (wyjątek). Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `189_turniej_zaproszenie_osoby` | **Zaproszenie linkiem do prowadzenia turnieju (2026-11-27).** Tabela `turniej_zaproszenia_osob` (`kod`, `turniej_id`, `rola` `wspolorganizator`/`prowadzacy`, `utworzyl`), RLS: listę widzi tylko organizator. `utworz_zaproszenie_osoby(p_turniej, p_rola)` (organizator, 8-znakowy kod), `zaproszenie_osoby_info(p_kod)` (także `anon`: turniej, rola, kto zaprasza), `przyjmij_zaproszenie_osoby(p_kod)` (zalogowany, nie organizator; wpis w `turniej_osoby` bez odbierania praw; kod znika, link działa raz). Bojo nie wysyła maila: organizator kopiuje wiadomość z linkiem `/o/<kod>`. Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `190_turniej_start_z_meczem` | **Turniej zaczyna się sam przy pierwszym meczu (2026-11-27).** Wyzwalacz `trg_turniej_startuje_z_meczem` (AFTER UPDATE OF status ON `turniej_mecze`, SECURITY DEFINER `turniej_startuje_z_meczem()`): przejście meczu z `zaplanowany` na `trwa` albo `zakonczony` przestawia turniej z `zapisy`/`zamkniete_zapisy` na `trwa`. W bazie, nie w przeglądarce, bo prowadzący mecze (185) nie może zmieniać wiersza turnieju. Walkower nie startuje turnieju (wolne losy wpisuje automat). Interfejs pyta wcześniej oknem „Rozpocząć turniej?”. Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `191_turniej_opusc_druzyne` | **Zawodnik sam opuszcza drużynę turniejową (2026-11-27).** `opusc_druzyne(p_druzyna)` (SECURITY DEFINER): zalogowany kasuje swój wpis w `turniej_zawodnicy`; gdy ma zdarzenia w meczach, wpis zostaje jako zawodnik bez konta (`user_id = NULL`), żeby nie zgubić strzelców. Kapitan też może odejść: `turniej_druzyny.kapitan_id` = NULL. Nie po zakończeniu ani odwołaniu turnieju. Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `192_turniej_zaproszenie_mailem` | **Zaproszenie do współorganizowania / prowadzenia meczów turnieju MAILEM (2026-11-27).** Kolumna `turniej_zaproszenia_osob.email`; `zapros_osobe_mailem(p_turniej, p_rola, p_email)` (SECURITY DEFINER, tylko organizator): zakłada kod przez `utworz_zaproszenie_osoby()` (189) i woła `pg_net` → funkcja brzegowa `powiadom-goscia`, powód `zaproszenie_do_turnieju` (nazwa turnieju, kto zaprasza, rola, kod; link `/o/<kod>` składa funkcja z `BOJO_URL`). Limity: 3 zaproszenia na adres i 20 od organizatora na dobę; brak `konfiguracja_poczty` to wyjątek z komunikatem (wysyłka jest celem kliknięcia). **Funkcja brzegowa musi być wdrożona przed migracją.** Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `193_turniej_resetuj_mecz` | **„Resetuj mecz” w trakcie i po (2026-11-28, dzień turnieju).** `resetuj_mecz(p_mecz)` (SECURITY DEFINER, `czy_prowadzi_mecz()`): jak `cofnij_wynik_meczu()` (175/185), ale także dla meczu `trwa`; kasuje `turniej_zdarzenia`, zeruje wynik, karne, zwycięzcę, walkower, MVP, zegar i znaczniki czasu, status `zaplanowany`, zwycięzca znika z kolejnej rundy. Mecz zależny, który już ruszył, blokuje reset. Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `194_turniej_zmiana_strzelca` | **Strzelec po fakcie i zawodnik dopisany w meczu (dzień turnieju w Luboniu, 2026-11-28).** `ustaw_strzelca_zdarzenia(p_zdarzenie, p_zawodnik)` zmienia wyłącznie `turniej_zdarzenia.zawodnik_id` (nigdy drużynę ani wartość, więc wynik zostaje), także w meczu rozstrzygniętym, gdzie polityki z `147` nie pozwalają zdarzeń dopisywać ani kasować; zawodnik musi być z drużyny zdarzenia, NULL = bez strzelca. `dopisz_zawodnika_w_meczu(p_mecz, p_druzyna, p_imie)` wstawia zawodnika (samo imię) do drużyny z tego meczu; polityka składu (`145`) przepuszcza tylko kapitana i zarządzającego drużynami, a nie prowadzącego mecz. Limit `max_zawodnikow` świadomie nie obowiązuje. Obie wołać może `czy_prowadzi_mecz()`. Automatem. Test: sekcja „Strzelec po fakcie i zawodnik dopisany w meczu (migracja 194)” w `supabase/test/rls.sql` |
| `195_turniej_gol_na_samoboj` | **Gol zamieniony na samobój i z powrotem (2026-11-28).** `zamien_gol_samoboj(p_zdarzenie, p_zawodnik)`: gol drużyny X staje się samobójem zawodnika drużyny Y (`typ` i `druzyna_id` zmieniają się razem), samobój wraca do gola X. Wynik się nie zmienia, bo wyzwalacz z `147` liczy oba jako bramkę dla X. Zawodnik musi być z nowej drużyny zdarzenia, NULL = bez strzelca; wołać może `czy_prowadzi_mecz()`, także po meczu. Automatem. Test: sekcja „Strzelec po fakcie…” w `supabase/test/rls.sql` |
| `196_adres_turnieju_z_miastem` | **Miasto w adresie turnieju (2026-11-28).** `adres_dla_turnieju()` (177) składa teraz `nazwa-miasto-DD-MM-YYYY` (np. `gramy-dla-marysi-lubon-28-11-2026`); miasta nie dokłada, gdy już stoi w nazwie, a przy limicie 70 znaków przycina nazwę, nie miasto ani datę. Działa dla NOWYCH turniejów (wyzwalacz AFTER INSERT z 177); istniejące adresy zostają. Asercje w `supabase/test/rls.sql`. Podmiana ciała funkcji, automatem |
| `197_turniej_polowy_i_wyroznienia` | **Mecz bez połów, wyróżnienia turnieju, prowadzący dopisuje zawodnika (2026-11-30, uwagi z turnieju 28.11).** `turnieje.mecz_w_polowach` (domyślnie `false`: zegar liczy cały mecz w jednym ciągu), `turnieje.bramkarz_zawodnik_id` (najlepszy bramkarz; najlepszy gracz to istniejąca od `145` `turnieje.mvp_zawodnik_id`). Zapis istniejącą polityką UPDATE z `145`. `czy_prowadzi_w_turnieju(p_turniej)` i `dopisz_zawodnika_do_druzyny(p_druzyna, p_imie)` (SECURITY DEFINER): prowadzący mecze (185) dopisuje zawodnika ze strony drużyny, bez prawa usuwania. Automatem. Asercje w `supabase/test/rls.sql` |
| `198_wymagany_telefon` | **„Wymagaj numeru telefonu” przy zapisie na mecz (2026-11-28).** Kolumna `events.require_phone` (domyślnie `false`). Wyzwalacz `pilnuj_wymaganego_telefonu()` (BEFORE INSERT OR UPDATE OF rsvp na `event_participants`) odbija zapis bez numeru: dla konta sprawdza `profiles.phone` wywołującego, dla gościa zapisującego się sam (`auth.uid()` NULL, `added_by` NULL) `guest_phone`. Pilnuje każdej drogi do składu naraz (`dolacz_do_meczu`, `potwierdz_udzial`, wstawienie z pominięciem funkcji). Nie pyta: organizatora o siebie, nikogo dopisującego KOGOŚ INNEGO (`user_id <> auth.uid()`, czyli `addGuest`), „obserwuję” (`rsvp = 'maybe'`), ludzi już w składzie. `dolacz_do_meczu_jako_goscie()` dostaje `p_telefon` (sygnatura 7 → 8, DROP + CREATE jak w `170`). `telefony_skladu(p_event_id)` oddaje numery składu organizatorowi i delegatowi od składu (`can_manage_squad`) WYŁĄCZNIE przy `require_phone`. **Domyka wyciek:** `profiles.phone` był czytelny dla każdego, także bez logowania (polityka `USING (true)` z `005`, uprawnienia na całej tabeli). Dziś REVOKE SELECT + GRANT na liście kolumn bez `phone`/`phone_consent` (lista liczona z katalogu); własny numer przez `moj_telefon()` i `zapisz_moj_telefon()`. **Dokładasz kolumnę do `profiles` → dopisz GRANT SELECT na niej.** Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `199_turniej_pasek_i_to_ja` | **Pasek „trwa turniej” i „To ja” bez zatwierdzenia (2026-11-28).** `pasek_turniejow()` (SECURITY DEFINER, `anon` i `authenticated`): publiczne turnieje `trwa` i `zapisy`/`zamkniete_zapisy` startujące dziś (`Europe/Warsaw`) (bez prób `[TURNIEJ-TEST]`) plus turniej, w którym gra wołający; mecz na żywo („A 2:1 B”) i najbliższy mecz WŁASNEJ drużyny (godzina, arena, rywal). O składzie zwraca tylko drużynę wołającego. `przejmij_wpis_zawodnika(p_zawodnik)`: wolny wpis składu dostaje `user_id = auth.uid()` od razu (jedna drużyna na osobę w turnieju, nie po zakończeniu/odwołaniu), ślad w `turniej_prosby` (`to_ja`, `przyjeta`), czekające prośby tej osoby w turnieju odrzucone (poza prośbą o kapitana tej drużyny), powiadomienie `turniej_to_ja` do kapitana albo organizatora. Kapitanat NIE przechodzi (`kapitan_id` bez zmian). `odlacz_konto_zawodnika(p_zawodnik)`: kapitan albo zarządzający zeruje `user_id`; kapitana odpina tylko zarządzający i wtedy `kapitan_id` = NULL. **Usuwa politykę „Przypisz sie do wolnego wpisu” (145)**: UPDATE bez ograniczenia kolumn pozwalał przenieść wolny wpis do innej drużyny i ominąć zasadę jednej drużyny. Wszystkie przypięcia idą przez funkcje SECURITY DEFINER. Asercje w `supabase/test/rls.sql`. Same dokładające zmiany, automatem |
| `200_turniej_sety_i_male_punkty` | **Siatkówka: zasady setów i małe punkty w tabeli (2026-12-02, turniej w Lipnicy Wielkiej 19.12).** Kolumny `turnieje.liczba_setow` (1–7, domyślnie 3), `wszystkie_sety` (domyślnie `false`: gra się do wygrania większości; `true`: zawsze wszystkie sety, remis możliwy) i `set_do_punktow` (5–50, domyślnie 25). Same podpowiedzi dla konsoli prowadzącego, baza ich nie egzekwuje. Funkcja `male_punkty(sety, strona)` (IMMUTABLE) sumuje punkty jednej strony z `turniej_mecze.sety`. `kolejnosc_w_grupie()` (ciało z 179) sortuje po bilansie małych punktów po bramkach/setach zdobytych, przed nazwą; w sportach bez setów bez zmian. Asercja w `supabase/test/turniej-male-punkty.sql`. Same dokładające zmiany, automatem |
| `201_turniej_bez_wynikow_i_automat` | **Turniej bez wyników, mecze zmieniające się same, czas gry na meczu (2026-12-02, turniej dzieci w Luboniu 5.12).** `turnieje.bez_wynikow` (domyślnie `false`: interfejs chowa wynik, tabele, strzelców, podium; baza dalej trzyma `wynik_a/b`), `turnieje.tryb_meczow` (`reczny`/`automatyczny`, CHECK), `turniej_mecze.czas_gry_min` (NULL = `turnieje.czas_meczu_min`, CHECK 1–120). `przestaw_mecze_automatyczne(p_teraz)` (SECURITY DEFINER, bez EXECUTE dla `anon`/`authenticated`): w turniejach automatycznych (`zapisy`/`zamkniete_zapisy`/`trwa`) startuje mecz o `zaplanowany_at` (zegar od planowej godziny) i kończy go po czasie gry liczonym od późniejszej z chwil: plan albo faktyczny start; pomija mecze bez obu drużyn, nie kończy remisu w drabince. Zadanie `pg_cron` `bojo-turniej-automat` co minutę (blok DO wzorem `143`). Asercje w `supabase/test/turniej-automat.sql`. Same dokładające zmiany, automatem |
| `202_turnieje_organizatorow_publiczne` | **Turnieje Bojo publiczne (2026-12-04, decyzja właściciela: „wszystkie turnieje publiczne, ewentualnie do zmiany na prywatny”).** Sam `UPDATE turnieje SET widocznosc = 'publiczny'` dla turniejów kont prowadzących turnieje Bojo (organizator z `auth.users` po e-mailu), które stały na `na_link`; pomija próby (`[TURNIEJ-TEST]`, `173`), seed `[TPT]`, szkice i odwołane, a turniejów innych osób nie rusza. Domyślna widoczność nowych turniejów była publiczna od `145`. Drugi przebieg nic nie zmienia. Automatem |
| `203_indeksy_moich_list` | **Indeksy pod listy „moje” i dzwonek (2026-12-04, „mega długo się znowu ładują moje mecze i turnieje”).** Zapytania ekranu `/moje-gry` i dzwonka filtrowały po kolumnie, od której nie zaczynał się żaden indeks, więc Postgres czytał całe tabele, a koszt rósł z bazą (stąd „znowu”). Dokłada: `notifications (user_id, created_at DESC)` (dzwonek: 20 najnowszych własnych przy każdym ekranie; wcześniej tylko klucz główny), `event_participants (user_id)` (unikalny z `002` zaczyna się od `event_id`), `event_comments (event_id, created_at)` (wcześniej tylko klucz główny), `turniej_zawodnicy (user_id)` i `turniej_osoby (user_id)` (oba z `145` zaczynają się od `turniej_id`), `dm_messages (high_user_id, created_at)` (indeks z `125` pokrywa tylko `low_user_id`). Same `CREATE INDEX IF NOT EXISTS`, automatem, da się puścić drugi raz. Ta sama zmiana po stronie frontu: `stabilnyUzytkownik()` (każdy efekt z `[user]` szedł dwa razy) i równoległe zapytania w `getMyParticipatedEvents()`; 69 → 40 zapytań na wejście w `/moje-gry` |
| `204_turniej_wpisowe_bez_kwoty` | **Wpisowe bez podawania kwoty (2026-12-07, turniej w Lipnicy Wielkiej 19.12).** Kolumna `turnieje.wpisowe_bez_kwoty boolean NOT NULL DEFAULT false`: wpisowe jest, ale strona turnieju, podgląd linku, obrazek i tekst udostępnienia nie pokazują kwoty. Reguły wyświetlania w `lib/turniejWpisowe.ts`. Samo `ADD COLUMN IF NOT EXISTS`, automatem, da się puścić drugi raz |
| `205_indeksy_turnieju_i_naglowka` | **Indeksy pod zapytania idące co chwilę (2026-12-07, przegląd „może indeksy?”).** Porównanie filtrów z `lib/` z indeksami w bazie. `turniej_zdarzenia (turniej_id, created_at)`: gole i kartki całego turnieju (`getZdarzeniaTurnieju()`), o które strona turnieju w trakcie gry pyta co 15 s u każdego widza; indeksy z `147` zaczynały się od `mecz_id` i `zawodnik_id`, więc baza przeglądała zdarzenia wszystkich turniejów. `fields (manager_id) WHERE manager_id IS NOT NULL`: „czy zarządzam obiektem” (`hasManagedVenue()`) z nagłówka każdego zalogowanego, wcześniej przegląd całego katalogu boisk. Same `CREATE INDEX IF NOT EXISTS`, automatem, da się puścić drugi raz |
| `206_nieprzeczytane_rozmowy` | **Plakietka „Rozmowy” liczona w bazie (2026-12-07, przegląd wydajności).** Funkcja `nieprzeczytane_rozmowy(widziano jsonb)`: zwraca wyłącznie rozmowy z nieprzeczytanymi (`typ` mecz/grupa/dm, `id`, `tytul`, `ile`, `najnowsza`), bez treści wiadomości. Wcześniej pasek ściągał całą historię `event_comments`, `group_posts` i `dm_messages` z treścią, żeby wyliczyć jedną liczbę. Znaczniki „widziano” zostają w `localStorage` klienta i przychodzą w argumencie pod tymi samymi kluczami (`bojo:rozmowa-widziano:<id>`, `bojo:tablica-widziano:<id>`, `bojo:rozmowa-widziano:dm:<low>:<high>`). Semantyka jak `lib/rozmowy.ts`: własne się nie liczą, brak znacznika = wszystkie cudze, porównanie `date_trunc('milliseconds', created_at)` (jak w JS), mecze nadchodzące od dziś w UTC, nie odwołane, gram/rezerwa/organizuję. `SECURITY INVOKER`, więc RLS wołającego obowiązuje jak przy zwykłym SELECT; `EXECUTE` tylko `authenticated`. Same dokładające zmiany: jedzie automatem. Testy: sekcja „Plakietka rozmów” w `supabase/test/rls.sql` |
| `207_lipnica_publiczna` | **Turniej w Lipnicy Wielkiej (19.12) widoczny dla wszystkich (2026-12-07).** Skrypt zakładał go jako `na_link` do zgody organizatora; decyzja właściciela: domyślnie wszystko widoczne, ukrywa się celowo w panelu. `UPDATE` jednego wiersza po stałym id, tylko gdy nadal `na_link` (świadomie ustawionej innej widoczności nie nadpisze). Na świeżej bazie nic nie robi, automatem, da się puścić drugi raz |
| `208_nazwy_obiektow_bez_dlugiego_myslnika` | **Nazwy obiektów bez długiego myślnika (audyt pierwszej wizyty, 2026-12-10).** Import z OSM składał nazwę z dwóch części „—” („Ośrodek Przywodny Rataje — boisko piłkarskie”), a ta stała na karcie meczu na stronie głównej. Jedna zamiana w bazie: „A — b” → „A, b” w `fields.name` i w kopii `events.field_name`. Slug obiektu się nie zmienia (końcówka z id), `szukaj_norm` przelicza się sama. Automatem, da się puścić drugi raz |
| `209_turniej_sklad_publiczny` | **Skład drużyny turnieju widzi każdy (decyzja właściciela, 2026-12-10).** Kafel „Gram w drużynie” prowadził zawodnika z linku do kłódki. Polityka `Sklad czyta zalogowany` z `145` ustępuje `Sklad czyta kazdy`; zapis składu bez zmian, telefon kapitana dalej odebrany grantem. Asercje w `supabase/test/rls.sql`. Automatem |
| `210_turniej_wspolorganizator_dodaje_osoby` | **Współorganizator dodaje i usuwa osoby przy turnieju (2026-12-11).** `dodaj_osobe_turnieju()` (185), `utworz_zaproszenie_osoby()` (189) i `zapros_osobe_mailem()` (192) sprawdzają `czy_zarzadza_turniejem()` zamiast `czy_organizator_turnieju()`. Polityki `turniej_osoby` (nadaje i odbiera) oraz listy kodów zaproszeń idą tą samą drogą. Przekazanie organizacji (183), kasowanie turnieju i `dodaj_wspolorganizatora()` (178) zostają przy organizatorze. Asercje w `supabase/test/rls.sql`. Same zamiany funkcji i polityk, automatem |
| `211_powtorny_zapis_goscia_bez_tokenu` | **Powtórzony zapis gościa nie oddaje cudzego tokenu (audyt 2026-12-12, S1).** Od `085` `dolacz_do_meczu_jako_goscie()` przy adresie już obecnym na liście meczu zwracała `claim_token` istniejącego wpisu, czyli link do meczu plus czyjś e-mail dawały wypisanie albo przejęcie jego wpisu. Teraz token nie wraca (pusty, `already_joined = true`), a właściciel adresu dostaje mail „zapis” z linkiem (`wyslij_mail_do_goscia`, limit jeden dziennie z `maile_wyslane`). `has_account` w tych gałęziach zawsze `false`. Kształt wyniku bez zmian. Asercje w `supabase/test/rls.sql`. Automatem |
| `212_pasek_turniejow_koniec_dnia` | **Rozegrany turniej nie „trwa” w nieskończoność (2026-12-14).** `pasek_turniejow()` (199) brała wyłącznie `turnieje.status`, a ten zostaje `trwa`, dopóki organizator nie zamknie turnieju; strona turnieju (`stanTurnieju()`) ogłaszała już „Zakończony” po komplecie wyników. Teraz funkcja liczy koniec tą samą regułą (wszystkie mecze `zakonczony`/`walkower`, a przy `grupy_puchar` istnieje drabinka) i zwraca taki turniej ze statusem `zakonczony`. Rozegrany (albo zamknięty) turniej zostaje na pasku do końca dnia ostatniego wyniku (`Europe/Warsaw`, `max(coalesce(zakonczony_at, zaplanowany_at))`, w braku meczów `data_konca`/`data_startu`), następnego dnia znika. Sygnatura bez zmian. Asercje w `supabase/test/rls.sql`. Automatem |
| `213_krol_strzelcow_przy_remisie` | **Organizator rozstrzyga remis króla strzelców (2026-12-14, uwaga po XIV Mikołajkowym Turnieju).** `turnieje.krol_strzelcow_zawodnik_id` (FK do `turniej_zawodnicy`, `ON DELETE SET NULL`) i `turnieje.krol_strzelcow_uzasadnienie` (`text`, CHECK do 200 znaków). Wskazanie liczy się tylko, gdy zawodnik remisuje na czele klasyfikacji (`krolStrzelcow()` w `lib/turniejStatystyki.ts`); bez niego remis to ex aequo. Zapis istniejącą polityką UPDATE z `145`, jak wyróżnienia z `197`. Idempotentna. Automatem |
| `214_odslony` | **Liczenie wejść na strony i skąd przychodzą konta (2026-12-15, pytanie o oglądalność po XIV Mikołajkowym).** Tabele `odslony` i `odslony_sol`. `zapisz_odslone()` (anon i zalogowani, `SECURITY DEFINER`): rozpoznaje turniej po adresie z nazwą, uuid, `/ligi/…`, `/t/`, `/k/`, `/o/`, mecz po `/wydarzenia/…` i `/d/`; liczy pseudonim `gosc` = 16 znaków SHA-256 z soli dnia, IP i przeglądarki (IP nie jest zapisywane); pomija `/admin` i powtórkę tej samej strony w 30 s; `user_id` bierze z `auth.uid()`. Raporty dla admina (`czy_admin()`, inaczej wyjątek 42501): `analityka_przeglad(od, do)`, `analityka_turnieju(turniej, od, do)`, `analityka_konta(od, do)`; pomocnicza `_odslony_konta()` łączy konto z wejściami sprzed zalogowania tego samego dnia. Zapis z przeglądarki idzie przez `app/api/odslona/` (IP i miasto z nagłówków Vercela). Idempotentna. Automatem. Test: sekcja „Odsłony” w `supabase/test/rls.sql` |
| `215_statystyki_dla_organizatora` | **Widok statystyk turnieju dla organizatora, udostępniany przez admina (2026-12-15).** Tabela `turniej_statystyki_udostepnione` (RLS: INSERT/DELETE `czy_admin()`, SELECT admin albo `czy_zarzadza_turniejem()`; osobna tabela, bo kolumnę w `turnieje` organizator przestawiłby sam). `analityka_turnieju()` wpuszcza admina albo zarządzającego udostępnionym turniejem; organizator dostaje `konta = []` i `pelny = false` (liczba nowych kont zostaje w `suma`). Raport turnieju pomija obsługę: organizatora, `turniej_osoby` i adminów, łącznie z ich pseudonimem z tego dnia. Automatem. Test: sekcja „Odsłony” w `supabase/test/rls.sql` |
| `216_raport_turnieju` | **Raport turnieju z danych samego turnieju i lista wszystkich turniejów (2026-12-15, prośba o raport PDF dla organizatora).** `moze_widziec_statystyki_turnieju()` (admin albo `czy_zarzadza_turniejem()` przy udostępnieniu z `215`). `analityka_turnieju_aktywnosc(turniej)`: drużyny według statusu i pochodzenia, kapitanowie, linki kapitana, zawodnicy z kontem i bez, nowe konta po `turnieje.created_at` (zawodnicy, kapitanowie, obserwujący), prośby według typu, mecze i zdarzenia, treści, kody QR (`odslony.kampania`, podstrony `plakat`/`ekran`/`instrukcja`, zdarzenia `turniej_kod_pokazany` z `analytics_events`). `analityka_lista_turniejow()` (tylko admin): każdy turniej z liczbą drużyn, zawodników, kont i odwiedzających. Same funkcje, bez tabel. Automatem. Test: sekcja „Odsłony” w `supabase/test/rls.sql` |
| `217_analityka_rozszerzona` | **Czas na stronie, „teraz”, lejek w bazie, kohorty, sponsorzy, wysłane linki (2026-12-15, „zbierajmy co się da w granicach prawa”).** Kolumny `odslony.czas_s`, `ostatnio`, `pwa` (+ indeks po `ostatnio`). `zapisz_odslone()` dostaje `p_pwa` i zwraca numer wejścia (stara wersja `void` usunięta `DROP FUNCTION`, bo typu wyniku nie zmienia `CREATE OR REPLACE`). `odslona_trwa(id, sekundy, ip, ua)` (anon i zalogowani) przedłuża wejście tylko tej samej osobie w tym samym dniu i tylko w górę, do 12 h. Pomocnicze bez dostępu z zewnątrz: `_gosc_dnia()`, `_analityka_wolno()`, `_odslony_publicznosci()` (bez obsługi turnieju, jak w 215). Raporty: `analityka_teraz(turniej?)`, `analityka_zaangazowanie(od, do, turniej?)`, `analityka_turnieju_wiecej(turniej)` (admin albo `moze_widziec_statystyki_turnieju()`), `analityka_akcje(dni)`, `analityka_kohorty(tygodnie)` (admin); rozszerzona `analityka_lista_turniejow()`. Idempotentna. Automatem. Test: sekcja „Odsłony” w `supabase/test/rls.sql` (asercje 217) |
| `218_lipnica_zasady_setow` | **Lipnica (19.12): dwa sety do 15, 1:1 remis, mecze próbne wyczyszczone (2026-12-18).** Blok „POPRAWKA ZASAD” ze skryptu turnieju nie został puszczony ręką i próba 15.12 pokazała sety do 25 z trzecim setem. `UPDATE turnieje` po stałym id (zasady, punktacja 3/1/0, regulamin) oraz reset meczów z `status <> 'zaplanowany'` tym samym `UPDATE` co `resetuj_mecz()` (193), **tylko przed 19.12 czasu polskiego**: prawdziwych wyników nie tknie. Na świeżej bazie nic nie robi, automatem, da się puścić drugi raz |
| `219_wyniki_od_kapitanow` | **Kapitan zgłasza wynik, organizator zatwierdza (2026-12-18, liga Jacha: wyniki ze strzelcami „do środy”).** Kolumna `turnieje.wyniki_od_kapitanow` (domyślnie `false`). Tabela `turniej_wyniki_zgloszone` (wynik, karne, `sety`, `strzelcy_a/b uuid[]`, `status` czeka/przyjete/odrzucone, `powod`), jedno czekające na mecz (indeks częściowy). RLS: SELECT dla zgłaszającego, kapitanów obu drużyn meczu i `czy_prowadzi_mecz()`; zapisu wprost brak. `zglos_wynik_meczu()` (tylko kapitan drużyny z meczu, ustawienie włączone, mecz bez wyniku, strzelcy ze składu właściwej drużyny i nie więcej niż goli; zastępuje czekające; powiadomienie `turniej_wynik_zgloszony` dla organizatora i `moze_edytowac`). `rozpatrz_wynik_zgloszony()` (`czy_prowadzi_mecz()`; przyjęcie tylko, gdy mecz ma już wynik, który front wpisuje zwykłą drogą; powiadomienie `turniej_wynik_rozpatrzony`). Asercje w `supabase/test/rls.sql`. Automatem |
| `220_turniej_konczy_sie_z_ostatnim_meczem` | **Turniej kończy się sam z ostatnim meczem (2026-12-20, Lipnica: strona „Zakończony”, lista `/turnieje` dzień później „Trwa”).** Lustro `190`. Funkcja `turniej_rozegrany_w_komplecie(uuid)` (ta sama reguła co `stanTurnieju()`: wszystkie mecze `zakonczony`/`walkower`; `grupy_puchar` bez meczu fazy pucharowej NIE jest skończony). Wyzwalacz `trg_turniej_konczy_sie_z_meczem` (AFTER UPDATE OF status ON `turniej_mecze`, przy przejściu na `zakonczony`/`walkower`) przestawia `turnieje.status` z `zapisy`/`zamkniete_zapisy`/`trwa` na `zakonczony`. Tylko w przód. Na końcu jednorazowe wyrównanie turniejów `trwa` z kompletem wyników. Test: `supabase/test/turniej-koniec.sql`. Automatem |
| `221_turniej_czas_meczu_pucharu` | **Osobny czas meczu w fazie pucharowej (2026-12-20, prośba organizatora Suchego Lasu: grupy 11 min, puchar 12 min).** Kolumna `turnieje.czas_meczu_puchar_min` (NULL = `czas_meczu_min`, CHECK 5–120). Funkcja `czas_gry_meczu_min(czas_gry_min, faza, czas_meczu_min, czas_meczu_puchar_min)`: własny czas meczu → czas pucharu dla fazy innej niż `grupa`/`liga` → czas turnieju; ta sama reguła co `czasGryMeczu()`. `przestaw_mecze_automatyczne()` (201) przepisana na tę funkcję. Przeniesienie: turniej `grupy_puchar`, w którym wszystkie mecze drabinki mają ten sam `czas_gry_min`, dostaje go jako `czas_meczu_puchar_min`, a mecze tracą nadpisanie (wynik bez zmian). `utworz_probe_turnieju()` nie kopiuje nowej kolumny (jak `bez_wynikow` i `tryb_meczow`). Test: `supabase/test/turniej-automat.sql`. Automatem |
| `222_powiadom_o_nowym_w_skladzie` | **Organizator wie, że skład rośnie (2026-12-21, decyzja właściciela po przeglądzie Lovable 21.12).** Kolumna `notifications.ile_zbiorczo` i wyzwalacz `powiadom_o_nowym_w_skladzie()` (`SECURITY DEFINER`) na `event_participants` AFTER INSERT OR UPDATE: typ `nowy_w_skladzie` do organizatora, gdy wpis wchodzi do składu właściwego. Zbiera: nieprzeczytany wpis tego typu dla meczu jest aktualizowany („3 nowe osoby w składzie”) zamiast dokładania nowego, więc push (`102`, tylko INSERT) idzie raz na partię. Pomija zapis domykający skład (`079` wysyła `komplet_skladu`), zmiany organizatora, rezerwę i prośby. Drugi przebieg nic nie psuje. Automatem |
| `223_turniej_cykl_i_ukryty_sklad` | **Kilka kategorii pod jednym linkiem i skład niewidoczny publicznie (2026-12-23, Tur Jaktorów Cup: roczniki dziecięce i OPEN).** Tabela `turniej_cykle` (`slug`, `nazwa`, miejsce, `telefon_zgloszen` publiczny); SELECT każdy, zapis organizator cyklu (`czy_organizator_cyklu()`) i admin. Kolumny `turnieje.cykl_id` (ON DELETE SET NULL), `kategoria`, `sklad_ukryty` (domyślnie `false`). Wyzwalacz `pilnuj_cyklu_turnieju()`: turniej dopina do cyklu tylko organizator cyklu. Polityka „Sklad czyta kazdy” (209) przy `sklad_ukryty` przepuszcza wyłącznie własny wpis i `czy_prowadzi_w_turnieju()`; kapitana i zarządzających przepuszcza „Sklad prowadzi kapitan” (145). `utworz_probe_turnieju()` przenosi `sklad_ukryty`, bo kopiuje imiona. Asercje w `supabase/test/rls.sql`. Automatem |
| `224_sms_do_goscia` | **SMS do gościa bez konta (2026-12-23, plan: [sms-plan.md](./sms-plan.md)).** Kolumny `event_participants.sms_zgoda_at`/`sms_zgoda_od` (bez `GRANT SELECT`; wyzwalacz `pilnuj_zgody_sms` nie pozwala wpisać zgody z przeglądarki i kasuje ją przy zmianie numeru). Tabele bez polityk: `konfiguracja_sms` (`tryb`, `url`, `sekret`, `numery_testowe`, `limit_miesieczny`), `sms_kolejka`, `sms_wypisani` (skróty numerów). Zmiana i odwołanie czekają 3 minuty, a treść powstaje przy wysyłce, więc seria poprawek daje jeden SMS z ostatnią wersją, a odwołanie cofnięte od razu nie daje żadnego. 22–7 czeka do 7:00, chyba że mecz jest przed 12:00. Limity: 3 na numer na dobę, 6 na numer w meczu, 40 na organizatora na dobę, 200 miesięcznie. Zadanie `bojo-sms` (co minutę). `sync_reserve_claim()` (`137`) proponuje miejsce także gościowi z samym numerem, ale tylko gdy SMS naprawdę wyjdzie. RPC: `sms_dla_meczu`, `sms_wpisu`, `ustaw_telefon_goscia`, `ustaw_sms_goscia`, `wypisz_z_sms`, `goscie_z_sms`, `stan_sms` (admin). Bez wpisu w `konfiguracja_sms` kanał milczy. Test: `supabase/test/sms.sql`. Automatem |
| `225_asystent_organizatora_turnieju` | **Bojo prowadzi organizatora turnieju (2026-12-23, prośba właściciela).** Tabela `turniej_organizator_stan` (liczba wejść, odłożone okno linków, „składy wpiszę sam”, odhaczony dzień turnieju) z funkcjami `wejscie_organizatora()` i `ustaw_stan_organizatora()`; `turniej_kody_kapitana.wyslany_at` i `oznacz_linki_kapitanow_wyslane()`. Kody dołączenia drużyn czyta się przez `kody_druzyn()` (tylko prowadzący drużynę) i `druzyna_po_kodzie()`; kolumna `turniej_druzyny.kod_dolaczenia` została wtedy czytelna dla wersji aplikacji sprzed merge'a, zamknęła ją `229`. Powiadomienie `turniej_nowy_w_druzynie` do kapitana, a bez kapitana do organizatora. Drugi przebieg nic nie psuje. Automatem |
| `226_rezerwacje_obiektow` | **Grafik rezerwacji dla zarządcy obiektu (2026-12-23), na razie widoczny tylko dla admina (decyzja właściciela).** Cztery tabele `obiekt_*` (RLS „Tylko admin” przez `czy_admin()`, `anon` bez uprawnień) i `btree_gist`. EXCLUDE na `obiekt_rezerwacje` nie wpuszcza dwóch rezerwacji na ten sam kawałek boiska: całość koliduje z każdą częścią, połowy ze sobą nie. Funkcje SECURITY INVOKER: `cena_terminu_obiektu()`, `dodaj_rezerwacje_obiektu()` (serie; przy kolizji nie zapisuje nic i oddaje daty), `zapisz_cennik_obiektu()`, `uruchom_rezerwacje_obiektu()`. Pod bramkę płatniczą czekają `platnosc_sposob`, `platnosc_stan` i `wazna_do`. Przy okazji zamyka dziurę w `bookings`: gracz mógł sam potwierdzić sobie rezerwację za 0 zł, a dwie osoby zarezerwować tę samą godzinę. Testy: `supabase/test/rezerwacje-obiektow.sql`. Automatem |
| `227_turniej_mecze_o_miejsca` | **Mecze o dalsze miejsca po dwóch grupach (2026-12-23, Tur Jaktorów Cup: po grupach 5-5, 4-4, 3-3).** Kolumna `turnieje.mecze_o_miejsca` (domyślnie `false`) i faza `o_miejsce` w CHECK `turniej_mecze.faza`. Reguły bazy pytają o „nie grupa i nie liga”, więc mecz ma karne przy remisie i czas pucharu bez zmian w funkcjach. Numer miejsca wynika ze źródła (`zrodlo_a_miejsce` = k → o 2k-1), nie ma osobnej kolumny. Włącza ustawienie w pięciu rocznikach cyklu `tur-jaktorow-cup`. `utworz_probe_turnieju()` nie kopiuje tej kolumny, ale kopiuje gotowe mecze. Test: `supabase/test/turniej-o-miejsca.sql`. Automatem |
| `228_rezerwacja_przez_gracza` | **Prośba o termin od klienta obiektu (2026-12-23), nadal tylko dla admina.** O dostępie decyduje jedna funkcja `rezerwacje_dla_graczy()` (dziś `czy_admin()`). `wolne_terminy_obiektu()` oddaje cennik i same zajęte przedziały, bez danych osób; `popros_o_termin()` sprawdza wymagania obiektu, liczy cenę i nadaje status. Obie SECURITY DEFINER. Prośba żyje 48 h albo do początku terminu (`wazna_do`), zamyka ją zadanie `pg_cron` `bojo-prosby-obiektow`; najwyżej 3 otwarte na osobę w obiekcie. Kolumna `obiekt_rezerwacje.zrodlo` (`obiekt`/`gracz`), wyzwalacz `mail_o_rezerwacji_obiektu` pisze tylko do `gracz`. **Maile wymagają ponownego wdrożenia funkcji `powiadom-goscia`.** Automatem |
| `229_kody_druzyn_niejawne` | **Kody dołączenia drużyn przestały być jawne.** `REVOKE SELECT (kod_dolaczenia)` na `turniej_druzyny` dla `anon` i `authenticated`: wcześniej każdy mógł pobrać kody wszystkich drużyn i dopisać się do składu. Kod dają `kody_druzyn()` i `druzyna_po_kodzie()` z `225`. Drugi przebieg nic nie psuje. Automatem |
| `230_niestandardowe_zasady_i_wybor_miejsc` | **Wybór miejsc i niestandardowe zasady turnieju (2026-12-23, prośba właściciela).** `turnieje.miejsca_do_gry integer[]`: o które miejsca gramy przy `mecze_o_miejsca` (`NULL` = o wszystkie). Piąty `rodzaj` w `zgloszenia_bledow`: `turniej_zasady`, plus kolumna `odpowiedz` (treść dla autora; `notatka` zostaje wewnętrzna). `zglos_zasady_turnieju()` (tylko organizator, 5 na dobę) zapisuje prośbę i każdemu administratorowi wysyła powiadomienie `turniej_prosba_o_zasady` i mail; `prosby_o_zasady()` pokazuje organizatorowi jego prośby; `odpowiedz_na_zasady()` (tylko admin) zamyka prośbę i wysyła `turniej_zasady_gotowe`. Mail idzie przez `powiadom-goscia`, więc **wymaga ponownego wdrożenia tej funkcji**; bez niego działają same powiadomienia. Automatem |
| `231_organizator_cyklu` | **Admin ustawia organizatora całego cyklu (2026-12-23).** `turnieje.organizator_widoczny` i `turniej_cykle.organizator_widoczny` (NULL = reguła ekranu) oraz `ustaw_cykl()` (tylko `profiles.is_admin`): organizator po e-mailu, podpis i widoczność wszystkich turniejów cyklu w jednej transakcji. Tabela `turniej_cykle_zaproszenia` (bez polityk, czytają ją tylko funkcje): jednorazowy link `/o/<kod>` z przejęciem cyklu, `utworz_zaproszenie_cyklu()`, `zaproszenie_cyklu_info()`, `przyjmij_zaproszenie_cyklu()` |
| `232_kolejnosc_meczow_turnieju` | **Przestawianie meczów w terminarzu (2026-12-28, prośba właściciela).** `zapisz_kolejnosc_meczow(turniej, mecze, przerwy, powiadom)`: godziny, boiska i numery wielu meczów oraz godziny przerw w jednej transakcji. `czy_zarzadza_turniejem()`, tylko mecze `zaplanowany` i boiska tego turnieju; numery idą przez wartości ujemne, bo indeks `(turniej_id, numer)` jest sprawdzany od razu. Powiadomienie `turniej_zmiana_terminu` tylko na życzenie i tylko do drużyn, którym zmieniła się godzina albo boisko. Bez nowych tabel. |

**Powiadomienia mogą powstawać wyłącznie z wyzwalaczy albo z wąsko uprawnionych
funkcji RPC** (np. `zglos_brak_pelnej_nazwy`, `086`) — nigdy z gołego INSERT-a
z przeglądarki. Tabela `notifications` (`025`) ma polityki SELECT i UPDATE dla
własnych wierszy i **żadnej polityki INSERT** — przeglądarka nie zapisze
powiadomienia nawet sobie bez przejścia przez taką funkcję. Każda z nich to
`SECURITY DEFINER` z `SET search_path = public`, wzorowana na `065`.

---

## Funkcje w bazie (RPC)

| Funkcja | Rola |
|---|---|
| `get_nearby_events` | Mecze w promieniu (używa `haversine_km`) |
| `get_player_stats` | Statystyki gracza |
| `set_event_teams_published` | Publikacja składów. `SECURITY DEFINER` + `can_manage_squad()` od `090` (wcześniej `SECURITY INVOKER` z `organizer_id` wpisanym wprost w `WHERE`) |
| `generate_join_code` | Kod dołączenia do meczu |
| `add_group_creator_as_member` | Trigger — twórca grupy zostaje członkiem |
| ~~`tournament_team_count`, `shared_availability_days`, `admin_team_contacts`~~ | **SKASOWANE migracją `151`** — dawny „BOJO Cup" (`029`), razem z tabelami |
| `czy_organizator_turnieju`, `czy_zarzadza_turniejem`, `czy_zarzadza_druzynami`, `czy_kapitan_druzyny` | Nowy moduł turniejowy (`145`) — funkcje pomocnicze do polityk RLS, wzorem `can_edit_event()`/`czy_czlonek_grupy()` |
| `dolacz_do_druzyny_kodem` | Jedyna droga wejścia do drużyny turniejowej (`/t/[kod]`): kapitanat, przypisanie do wolnego wpisu składu albo dopisanie nowego — jedna transakcja (`SECURITY DEFINER`, `145`) |
| `turniej_kontakty` | Telefon i e-mail kapitanów — wyłącznie dla zarządzających turniejem, bo kolumny są odebrane grantem (`SECURITY DEFINER`, `145`) |
| `czy_prowadzi_mecz` | Trzy niezależne drogi do prowadzenia meczu: zarządzający turniejem, `prowadzacy_id` wpisany na TYM meczu, albo `turniej_osoby.moze_prowadzic` ogólnie (`SECURITY DEFINER`, `146`) |
| `zapisz_terminarz` | Zapisuje cały wygenerowany terminarz naraz (usuwa stary, wielorzędowy INSERT z UUID-ami mecze od klienta). Odmawia, gdy jakikolwiek mecz turnieju jest już poza `zaplanowany` — inaczej „wygeneruj ponownie" kasowałoby wynik (`SECURITY DEFINER`, `146`) |
| `przesun_terminarz` | Przesuwa wskazany mecz i wszystkie kolejne wciąż-zaplanowane o N minut, powiadamia zawodników z kontem (`SECURITY DEFINER`, `146`) |
| `przelicz_wynik_meczu` | Sumuje `turniej_zdarzenia` na `wynik_a`/`wynik_b` meczu — wołana wyzwalaczem po każdym dopisaniu/skasowaniu zdarzenia, nigdy ręcznie z klienta (`SECURITY DEFINER`, `147`) |
| `zakoncz_mecz` | Wyznacza zwycięzcę (albo `NULL` przy remisie w grupie/lidze), zapisuje karne i MVP. Odmawia remisu w fazie pucharowej bez rozstrzygających karnych — inaczej `propaguj_zwyciezce` (146) nie miałby kogo przenieść dalej (`SECURITY DEFINER`, `147`) |
| `zamien_druzyne_w_ekipe` | Zakłada `groups` z nazwy drużyny turniejowej i dopisuje do `group_members` cały skład z `user_id`. Sprawdza wprost `kapitan_id = auth.uid()` — to przycisk kapitana, nie zarządzającego turniejem (`SECURITY DEFINER`, `150`) |
| `czy_sam_kapitan_druzyny` | Tylko `kapitan_id = auth.uid()`, bez zarządzających turniejem — polityki `turniej_zaproszenia`. Organizator turnieju nie widzi i nie tyka zaproszeń w cudzych drużynach (decyzja właściciela 2026-09-20, asercja w `supabase/test/rls.sql`) (`SECURITY DEFINER`, `154`) |
| `walkower_meczu` | Walkower wpisany przez prowadzącego (`155`). Status `walkower` istniał od `146`, ale wpisywał go wyłącznie generator terminarza przy wolnych losach — prowadzący, któremu drużyna nie dojechała, nie miał jak go zapisać. Wynik zostaje 0:0, zwycięzcę niesie `zwyciezca_id` (`SECURITY DEFINER`, `155`) |
| `powiadom_o_nastepnym_meczu` | Wyzwalacz `AFTER UPDATE OF status ON turniej_mecze` (`155`): zakończenie meczu budzi zawodników NASTĘPNEGO meczu na tej samej arenie. Zero crona i zero zegara — moment jest znany z samego zdarzenia. Milczy, gdy turniej nie ma statusu `trwa`, gdy następny mecz jest w innym dniu i przy powtórnym zapisie tego samego statusu |
| `get_player_turniej_stats`, `get_player_turnieje` | Sekcja „Turnieje" na `/gracz/[id]` (`156`). **Świadomie OSOBNE od `get_player_stats()`**: tamta liczy mecze, a jej `matches_played`/`no_shows` sterują odznaką rzetelnego gracza i paskiem frekwencji — dorzucenie turniejów zmieniłoby po cichu znaczenie liczb, które ludzie już widzieli. `SECURITY INVOKER`, więc ściana logowania modułu egzekwuje się sama (niezalogowany dostaje zera, nie błąd — asercja w `supabase/test/rls.sql`). Zwracają tylko `wygrany` (zwycięzca finału), nie całe miejsce na podium: reguła podium żyje w `lib/turniejPodium.ts`, w jednym miejscu |
| `sync_reserve_claim` | Utrzymuje kolejkę ofert zwolnionego miejsca i powiadamia o ofercie (`SECURITY DEFINER`, `062`) |
| `zglos_brak_pelnej_nazwy` | Wołana z przeglądarki (`supabase.rpc()`) przez świeżo zalogowanego użytkownika bez pełnego imienia i nazwiska — wstawia powiadomienie `uzupelnij_profil`, chyba że już istnieje (`SECURITY DEFINER`, `086`) |
| `accept_team_proposal` | Przenosi propozycję składów na realne drużyny (`SECURITY DEFINER`) |
| `can_edit_event`, `can_manage_squad`, `can_manage_payments` | Organizator ORAZ delegat z odpowiednim uprawnieniem (`event_delegates`) — używane wewnątrz polityk RLS innych tabel, nie wołane bezpośrednio z przeglądarki (`SECURITY DEFINER`, `089`) |
| `event_set_payment_settings` | Zmienia `accepted_payment_methods`/`blik_phone` na `events` dla delegata z `can_manage_payments` bez `can_edit` — jedyna droga, bo ogólna polityka UPDATE na `events` go tam nie przepuszcza (`SECURITY DEFINER`, `090`) |
| `token_wpisu_goscia(uczestnik)` | Token przejęcia wpisu gościa — wyłącznie dla organizatora meczu albo osoby, która tego gościa dopisała (lustro `mozeZaprosic()` z UI). `NULL`, gdy pytający nie ma prawa albo wpis jest już przejęty. Od `127` JEDYNA droga do tokenu: kolumny `claim_token` nie czyta już żadna rola API (`SECURITY DEFINER`, `127`) |
| `wypisz_wpis_goscia(token)` | Wypisanie ze składu wpisu gościa bez konta — dla `anon` i `authenticated`, bo uprawnieniem jest sam token. Nie działa na wpisie przejętym ani po rozpoczęciu meczu; po usunięciu woła `sync_reserve_claim`, żeby miejsce trafiło do rezerwy (`SECURITY DEFINER`, `128`) |
| `podejrzyj_wpis_goscia(token)` | Co widzi klikający w link do swojego zapisu: imię, mecz, status meczu, pozycja w składzie (skład/rezerwa/poczekalnia), koszt i `mozna_zmieniac`. Bez logowania (`SECURITY DEFINER`, `066`, rozszerzona w `128`) |
| `wyslij_przypomnienia()` | „Jutro grasz" dla składu i organizatora oraz „po meczu" (wynik/rozliczenie) dla organizatora, gdy jest co domknąć. Organizator dostaje jeden z trzech wariantów: zapisy zamknięte, brakuje (+ ile osób czeka na rezerwie), albo komplet — bez zmian, gdy rezerwa pusta (`144`). Zaległości w bloku „po meczu" liczą się bez samego organizatora — płaci za obiekt i zbiera od reszty, jego wiersz nigdy nie jest zaległością (`160`). Idempotentna. Cel zadania `pg_cron` `bojo-przypomnienia`; działa też wywołana ręcznie — zwraca liczbę wstawionych powiadomień. NIEDOSTĘPNA dla `anon`/`authenticated` (`SECURITY DEFINER`, `129`, `131`, `144`, `160`) |
| `porzadkuj_kolejki_rezerwy()` | Przegląda aktywne, przyszłe mecze z niepustą rezerwą i woła `sync_reserve_claim()` dla każdego — bez tego wygasła oferta zwolnionego miejsca stoi, dopóki ktoś przypadkiem nie wejdzie na stronę meczu. Cel zadania `pg_cron` `bojo-kolejka-rezerwy` (co 15 minut); działa też wywołana ręcznie — zwraca liczbę przejrzanych meczów. NIEDOSTĘPNA dla `anon`/`authenticated` (`SECURITY DEFINER`, `143`) |
| `odmien_czeka_na_rezerwie(n)` | „N osób czeka na rezerwie" z poprawną odmianą (1/2-4 poza 12-14/reszta) — odpowiednik `odmien_nie_oddalo()` z `131`, do treści przypomnienia dla organizatora (`IMMUTABLE`, `144`) |
| `teraz_pl()`, `dzis_pl()` | Bieżący czas i data w strefie `Europe/Warsaw`. Baza stoi na UTC, a mecze są zapisane czasem lokalnym — bez tego porównania przesuwają mecz o 1-2 godziny (`STABLE`, `130`) |
| `potwierdz_udzial(uczestnik, bramkarz, metoda, karta, dostawca)` | „Obserwuję” → „Gram” w JEDNEJ transakcji: sprawdza właściciela wpisu i stan meczu, woła `sync_reserve_claim`, liczy `czy_na_rezerwe()` i zapisuje. Lustro `dolacz_do_meczu()` dla ostatniej ścieżki wejścia do składu, która liczyła pojemność w przeglądarce — dwie osoby klikające „Gram” w tej samej sekundzie lądowały obie w składzie, ponad limit (`SECURITY DEFINER`, `132`) |
| `czy_zarzadza_wpisem(event_id)` | Organizator, delegat od składu lub płatności, albo admin. Używana przez `pilnuj_wlasnego_wpisu()` (`SECURITY DEFINER`, `132`) |
| `czy_moze_dopisac_goscia(event_id)` | Czy ten zalogowany może dopisać gościa: mecz ma `allow_guest_adds`, a on sam jest w składzie i nie czeka na akceptację. W funkcji, nie wprost w polityce, bo zagląda do `event_participants` — tej samej tabeli (`SECURITY DEFINER`, `132`) |
| `wyslij_mail_do_goscia(uczestnik, powod)` | Jedna wysyłka do gościa bez konta. Milczy przy braku konfiguracji, przy wpisie bez adresu i przy wpisie już przejętym; zapisuje ślad w `maile_wyslane`, co jest jednocześnie kluczem idempotencji (`SECURITY DEFINER`, `133`, tabela przemianowana w `134`) |
| `wyslij_maile_do_gosci()` | Powody 3 i 4: `jutro_grasz` (tylko skład — rezerwa jeszcze nie wie, czy gra) i `zaloz_konto` (dzień po meczu, gdy adres nadal nie ma konta). Cel zadania `bojo-maile-gosci`; działa też wywołana ręcznie. NIEDOSTĘPNA dla `anon`/`authenticated` (`SECURITY DEFINER`, `132`) |
| `wyslij_mail_powitalny(user)` | Powitanie po założeniu konta. Imię bierze tą samą drogą co `handle_new_user()` (`022`) — trzy pola, bo Google i rejestracja hasłem wpisują je inaczej; bez nazwy mail wychodzi bez imienia (`SECURITY DEFINER`, `134`) |
| `przyjmij_oferte_goscia(token)` | Gość bez konta przyjmuje zaproponowane miejsce (`137`). Lustro `acceptReserveClaim()`. Sam token NIE wystarcza — baza sprawdza, że oferta stoi, nie wygasła i mecz się nie zaczął; inaczej link byłby przepustką do składu z pominięciem kolejki |
| `odpusc_oferte_goscia(token)` | Gość odpuszcza miejsce (`137`). Odmowa OSTATECZNA, tak jak dla konta; woła `sync_reserve_claim()`, żeby miejsce poszło dalej od razu |
| `haversine_km` | Odległość geograficzna |
| `trigger_set_updated_at`, `trigger_set_expires_at` | Triggery czasowe |
| `czy_zalozyciel_grupy`, `czy_czlonek_grupy`, `czy_moze_zarzadzac_grupa`, `czy_moze_tworzyc_wydarzenia_w_grupie`, `czy_moze_moderowac_tablice` | Pomocnicze do polityk RLS na `group_members`/`groups`/`group_posts` — `SECURITY DEFINER` unika nieskończonej rekurencji polityki, która sama odpytuje `group_members` (`092`) |
| `dolacz_do_grupy_kodem`, `dodaj_czlonka_do_grupy`, `odswiez_kod_grupy` | Jedyne drogi wejścia do `group_members` po zdjęciu polityki INSERT — kolejno: dołączenie kodem, dopisanie przez zarządzającego, rotacja kodu przez założyciela (`SECURITY DEFINER`, `094`) |
| `get_group_stats`, `get_group_leaderboard` | Statystyki grupy — pierwsza publiczna, druga wyłącznie dla członków, sama sprawdza członkostwo i odmawia wyjątkiem (`095`) |
| `zapytaj_milczacych` | Wołana z przeglądarki przez organizatora/delegata z `can_create_events` — wstawia powiadomienie `pytanie_o_udzial` dla członków ekipy bez wpisu w składzie ani odmowy, pomija zaczepionych w ciągu ostatnich 12 h. Wyłącznie dla meczów przypiętych do grupy (`SECURITY DEFINER`, `097`) |
| `oblicz_seo_tier` | Tier indeksacji boiska (1/2/3) dla `sitemap.ts`/`generateMetadata` w `boisko/[id]/page.tsx` — miasto priorytetowe (`miasta_priorytetowe`) LUB `is_verified_venue` LUB ma mecz LUB ma komentarz → 1; ma miejscowość+sport+nazwę → 2; reszta → 3. Wołana z triggerów `fields_przelicz_tier` (BEFORE INSERT/UPDATE OF city, is_verified_venue, sport, name), `events_promuj_tier`, `field_comments_promuj_tier` (`112`) oraz `potwierdzenia_promuj_tier` (`158`, kworum 2 głosów na parę fakt+wartość) — nie ustawiać `seo_tier` ręcznie, triggery to przeliczają same. Uwaga: trzy triggery promujące ustawiają `seo_tier = 1` WPROST, z pominięciem `oblicz_seo_tier()`, i robią to jednokierunkowo. Audyt przy wdrożeniu: tylko 40 boisk w całej bazie miało kiedykolwiek mecz, więc to kryterium samo w sobie nie mogło być głównym sitem |

**`pg_cron` wymaga jednorazowego włączenia** (Supabase → Database → Extensions)
— migracje `129`, `133`, `143` sprawdzają jego obecność każda osobno
i pomijają swój harmonogram, jeśli go nie ma (`RAISE NOTICE`, migracja się nie
wywraca). Zadania na produkcji: `bojo-przypomnienia` (16:00 UTC), `bojo-sms` (co minutę, `224`),
`bojo-maile-gosci` (16:10 UTC), `bojo-kolejka-rezerwy` (co 15 minut). Bez
`pg_cron` odpowiadające im czynności trzeba wykonać ręcznie — kolejkę
rezerwową `SELECT porzadkuj_kolejki_rezerwy();` — z SQL Editora. Czwarte
zadanie, `bojo-terminy-serii` (`073`), odpinięte w `166` razem z resztą
modułu gier cyklicznych.

---

## ⚠️ Nowa kolumna w `event_participants` wymaga jawnego GRANT-u

Od migracji `127` `SELECT` na tej tabeli jest **kolumnowy**, nie tabelowy. Nowa kolumna
dostanie więc `INSERT` i `UPDATE` z poziomu tabeli, ale **nie dostanie `SELECT`-a** —
i zobaczysz to dopiero wtedy, gdy aplikacja spróbuje ją przeczytać przez PostgREST-a.
`psql`, migracje i testy SQL idą jako superuser, dla którego granty nie mają znaczenia,
więc bramki przechodzą na zielono.

```sql
GRANT SELECT (nowa_kolumna) ON event_participants TO anon, authenticated;
```

**Drugie miejsce, o którym łatwo zapomnieć: `scripts/stos-lokalny.sh`.** Lokalny stos
dostaje `GRANT ALL ON ALL TABLES`, więc skrypt musi ODTWORZYĆ ograniczenia z `127` —
i do 2026-09-08 robił to z zaszytej listy kolumn WIDOCZNYCH. Każda nowa kolumna była
przez to po cichu odbierana rolom API: migracje `137` i `138` nadały granty, a skrypt
je cofał. Kosztowało to 44 padające scenariusze i komunikat „Nie udało się wczytać
meczu" na każdym meczu — przy zielonej bramce „Migracje od zera", bo `baza-testowa.sh`
tego skryptu nie uruchamia. Dziś lista jest **odwrócona** (wymienia pięć kolumn
ukrytych, resztę wylicza z katalogu) i skrypt ma własną bramkę sprawdzającą, że rola
API przeczyta wszystko, czego potrzebuje `getEvent()`.

**`scripts/stos-bez-dockera.sh` tej pułapki nie ma** (od 2026-09-25): nie nadaje
`GRANT ALL`, tylko puszcza atrapę z `ALTER DEFAULT PRIVILEGES` (`shim.sql`) PRZED
migracjami. Granty powstają więc tak jak na produkcji, a `127` i `145` odbierają swoje
kolumny w swojej kolejce — bez odtwarzania czegokolwiek w skrypcie. Nowa kolumna
w `event_participants` bez jawnego grantu będzie tam nieczytelna dokładnie tak, jak
na żywo.

Pomijasz to celowo tylko wtedy, gdy kolumna ma być NIECZYTELNA przez API — tak jak
`guest_email`, `guest_phone`, `phone`, `claim_token` i `confirmation_token`.
Od migracji `198` ta sama zasada obowiązuje na `profiles`: `phone` i `phone_consent`
są poza listą czytelną przez API (własny numer: `moj_telefon()`, numery składu:
`telefony_skladu()`), więc nowa kolumna w `profiles` bez jawnego grantu też będzie pusta.
Kosztowało to migrację `138`; asercja w `supabase/test/rls.sql` pilnuje, żeby się nie
powtórzyło.

## ⚠️ Nie ma klucza obcego do `profiles` — PostgREST nie zbuduje joinu

Każda kolumna wskazująca użytkownika w tym repo (`user_id`, `organizator_id`,
`kapitan_id`, `autor_id`…) ma `REFERENCES auth.users`. **Żadna tabela nie odwołuje się
do `profiles`.** Nazwa i awatar leżą w `profiles` (migracja `005`, `022`), ale sklejenie
ich z wierszem to zadanie dla drugiego zapytania, nie dla zagnieżdżenia:

```ts
// ŹLE — PGRST200: „Could not find a relationship between 'turniej_osoby' and 'profiles'"
.from('turniej_osoby').select('*, profiles(display_name, avatar_url)')

// DOBRZE — dwa zapytania, sklejenie po `id` w JS
const { data: osoby } = await supabase.from('turniej_osoby').select('*').eq(…);
const { data: profile } = await supabase.from('profiles')
  .select('id, display_name, avatar_url').in('id', osoby.map((o) => o.user_id));
```

Wzorce w kodzie: `getEventDelegates()` (`lib/eventDelegates.ts`),
`getEventInvitesWithNames()` (`lib/playerInvites.ts`), `getOsobyTurnieju()`
(`lib/turnieje.ts`). `profiles` jest publicznie czytelne, więc drugie zapytanie nie
wymaga żadnego dodatkowego grantu.

Pułapka jest cicha po stronie repo: treść `select()` to zwykły łańcuch, więc `tsc` jej
nie przeczyta, Vitest nie ma bazy, a błąd wychodzi dopiero w przeglądarce na żywej
bazie. Panel turnieju wywracał się tak od migracji `145`. Pilnuje tego dziś
`joinDoProfili.test.ts` (Vitest, skanuje `frontend/src` i migracje) — gdyby kiedyś
powstał prawdziwy klucz obcy do `profiles`, spada asercja w tym teście i to ona się
zmienia, nie zapytanie.

## Konwencja nowych migracji

Kolejny numer + krótka nazwa: `058_nazwa_zmiany.sql`. W nagłówku komentarz mówiący
**dlaczego** migracja powstała — nie co robi (to widać w SQL).

Dodając kolumnę do tabeli, która ma politykę RLS na `UPDATE`, sprawdź, czy polityka
obejmuje nową kolumnę.

**`CREATE TABLE IF NOT EXISTS` nie gwarantuje KOLUMN.** Gdy tabela o tej nazwie już
jest — cudza, z quickstartu, z ręcznego eksperymentu — `CREATE` po cichu nic nie robi
i pierwsze odwołanie do twojej kolumny kończy się `column … does not exist`. Tabelę
tworzoną migracją dopełniaj więc blokiem `ALTER TABLE … ADD COLUMN IF NOT EXISTS`
(wzorzec: `005_profiles.sql`) — na bazie, która ma kolumny od zawsze, to pusty przebieg.

**Migracja ma przeżyć drugie uruchomienie.** Nie dlatego, że ktoś lubi klikać dwa
razy, tylko dlatego, że przerwany przebieg zostawia bazę w połowie drogi i jedynym
narzędziem naprawy jest ten sam plik (patrz „Migracja przerwana w połowie"). W praktyce:
`IF NOT EXISTS` / `IF EXISTS` przy DDL, `DROP … IF EXISTS` przed `ADD CONSTRAINT`,
a przeliczenia danych (`UPDATE … * 60`) w gałęzi warunkowej, po znaczniku, który
mówi, czy przeliczenie już było. Uwaga na `ALTER TABLE … RENAME COLUMN`: zmienia
nazwę kolumny, **nie** nazwę ograniczenia ani wartości domyślnej — sama zmiana nazwy
nie jest migracją, tylko jej pierwszą trzecią.

---

## Osobna baza (dev / preview)

Domyślnie każdy deploy podglądowy z Vercela (`Preview`) i praca lokalna uderzają
w **produkcyjną** bazę — wygodne, ale każde kliknięcie w niesprawdzonej gałęzi zostawia
ślad w prawdziwych danych, a każda migracja testowana „na żywo" jest testowana na
użytkownikach. Rozdzielenie polega na drugim projekcie Supabase, wspólnym dla
**pracy lokalnej i wszystkich preview**; produkcja (`bojo.pl`) zostaje na swoim.

Osobna baza dla KAŻDEGO preview (tzw. branch database) nadal nie jest wpięta, ale
**powód zapisany tu wcześniej już nie obowiązuje**. Stało tu, że nie ma migratora,
który postawiłby schemat na żądanie przy deployu; migrator powstał 2026-09-20
(`scripts/migruj.sh` plus `.github/workflows/migracje.yml`). Dziś przeszkodą jest
wyłącznie koszt i wpięcie integracji Supabase↔Vercel, a nie brak narzędzia. Gdyby
ktoś do tego wracał: to jest właściwa odpowiedź na wspólny stan dev, a nie obejście.

Jedna baza dev dla wszystkich podglądów zostaje świadomym kompromisem: jej stan jest
wspólny, więc scenariusz z jednego PR-a widać w drugim. Od 2026-09-22 dochodzi do tego
schemat: migracje idą na dev już z gałęzi, żeby podgląd PR-a widział to, co PR niesie.
`migruj.sh` zatrzymuje się, gdy ten wspólny stan rozjedzie się z repo, a wyjściem jest
`scripts/reset-dev.sh` (Actions → Migracje → Run workflow → `reset_dev`).

**Prawdziwe turnieje na dev (od 2026-12-07):** Actions → „Dev — turnieje z repo”
(`.github/workflows/dev-dane.yml`) → Run workflow. Domyślnie bez resetu (dogrywa), reset sam, gdy `anon` nie czyta tabel, albo na żądanie (pole „reset”); potem
migracje i skrypty prawdziwych turniejów: każdy `supabase/turniej_*.sql` zbiera się
sam (z datą `_RRRR_MM_DD` w nazwie, która minęła, jest pomijany), plus lista `DODATKOWE`
w `scripts/dev-dane.sh` dla jednorazowych zadań (GKS Cup). Seedy testowe `[TUR]`/`[TPT]` celowo nie wchodzą. Skrypt
bez pliku w repo jest pomijany z adnotacją; brak konta organizatora w `auth.users`
dev wywraca tylko ten jeden turniej. Workflow uruchamia wyłącznie człowiek: reset
kasuje schemat, więc nie ma żadnego automatycznego wyzwalacza. **Nowy prawdziwy turniej →
skrypt `supabase/turniej_<nazwa>_<RRRR_MM_DD>.sql`, akcja weźmie go sama.**

**Reset musi odtworzyć DOMYŚLNE uprawnienia schematu, nie tylko granty na schemat.**
`DROP SCHEMA public CASCADE` kasuje też wpisy `ALTER DEFAULT PRIVILEGES IN SCHEMA public`,
więc tabele z migracji powstawały bez grantów dla `anon`/`authenticated`. Pierwszy reset
(2026-12-07) dał przez to pusty dev: „Nie ma jeszcze żadnego turnieju” przy trzech
turniejach w bazie, bo lista połyka „permission denied”. `reset-dev.sh` ustawia je przed
migracjami i sprawdza po nich, że `anon` czyta `turnieje`. Zbiorczego `GRANT ALL ON ALL
TABLES` po migracjach celowo NIE ma: cofnąłby kolumnowy grant `turniej_druzyny` (bez
`kontakt_telefon`/`kontakt_email`, 145) i inne świadome `REVOKE`.

### Krok po kroku

**1. Projekt Supabase.** W tej samej organizacji stoi już `BojoDev` — ze statusem
`INACTIVE`, czyli trzeba go wybudzić (Dashboard → projekt → *Restore*). Sprawdź to,
zanim założysz nowy: dwa projekty dev to dwa zestawy kluczy do pomylenia. Region ten sam
co produkcja. Hasło do bazy zapisz od razu — panel pokazuje je jeden raz.

**2. Schemat — cztery paczki z `supabase/bundles/`.** SQL Editor → New query → wklej
całość → Run, w kolejności `01` → `02` → `03` → `04`. Paczki generuje
`node scripts/build-db-bundles.mjs` i **są w repo**, więc da się je otworzyć na GitHubie
i skopiować bez klonowania. `03` ma ponad 12 tysięcy linii; jeśli edytor się zakrztusi,
tnij ją na pół po granicy pliku migracji (komentarze `-- 0NN_nazwa.sql`), nigdy w środku
instrukcji.

Rozszerzenia (`pgcrypto`, `postgis`, `pg_trgm`, `pg_net`) zakładają same migracje —
nic nie trzeba klikać w *Database → Extensions*.

> **`column "is_admin" does not exist` przy paczce `01`** znaczy, że w projekcie
> BYŁA JUŻ tabela `profiles` — najczęściej z quickstartu Supabase „User Management
> Starter" (`id`, `username`, `full_name`, `avatar_url`, `website`). `CREATE TABLE
> IF NOT EXISTS` w `005` przechodzi wtedy bez słowa, a pierwsza polityka wywraca się
> na kolumnie, której cudza tabela nie ma. Dziś `005` dokłada swoje kolumny jawnie
> (`ADD COLUMN IF NOT EXISTS`), więc paczka przechodzi także na takim projekcie.
> Na bazie, gdzie starter zostawił WIĘCEJ niż kolumny (własne polityki, wyzwalacz
> `handle_new_user`), czystsze jest `DROP TABLE profiles CASCADE;` i paczka `01`
> od początku — **wyłącznie na świeżej bazie dev**, na produkcji `profiles` trzyma
> konta i awatary.
>
> **Drugi objaw tej samej przyczyny, przy paczce `02`:** `null value in column
> "first_name" of relation "profiles" violates not-null constraint`. To backfill
> z migracji `022` (wiersz w `profiles` dla każdego konta z `auth.users`) trafiający
> na CUDZE kolumny `NOT NULL` bez wartości domyślnej — czyli tabelę po innej,
> starszej aplikacji, nie po quickstarcie. `ADD COLUMN IF NOT EXISTS` tego nie
> ratuje: nasze kolumny dochodzą, ale cudzy `NOT NULL` dalej blokuje wstawienie.
>
> Na projekcie, który ma być kopią produkcji, odpowiedzią jest CZYSTA KARTKA, nie
> łatanie kolumna po kolumnie — kasuje cały schemat `public` (**tylko baza dev!**),
> po czym paczki idą od `01`:
>
> ```sql
> drop schema public cascade;
> create schema public;
> grant usage on schema public to anon, authenticated, service_role;
> grant all   on schema public to postgres, anon, authenticated, service_role;
> ```
>
> Konta w `auth.users` to przeżywają — `auth` jest osobnym schematem. Gdy cudzej
> tabeli trzeba jednak oszczędzić, minimalne wyjście to zdjęcie `NOT NULL` z kolumn,
> których nasze migracje nie znają:
>
> ```sql
> select 'alter table public.profiles alter column ' || quote_ident(column_name)
>        || ' drop not null;'
> from information_schema.columns
> where table_schema = 'public' and table_name = 'profiles'
>   and is_nullable = 'NO' and column_default is null and column_name <> 'id';
> ```
>
> — uruchom wynik, potem paczkę `02` od początku.

**3. Sprawdź, czy schemat jest kompletny.** `supabase/zapytania/stan-migracji.sql`
wypisuje migracje, których w bazie brakuje (brakujące na górze). Pusta lista braków =
schemat zgodny z repo. To jedyny wiarygodny test — „Run" bez czerwonego komunikatu
znaczy tylko tyle, że ostatnia instrukcja przeszła.

**4. Buckety w Storage.** Utwórz ręcznie `covers` i `avatars`, oba **publiczne**.
Polityki dostępu przychodzą z migracji (`006` i `046`), ale samych bucketów nie tworzy
ani migracja, ani kod — bez nich upload okładki meczu i awatara kończy się błędem.
Galeria i sponsorzy turnieju (migracja `159`/`161`) **nie** są w tym schemacie — mieszkają
na Cloudflare R2, konfiguracja jest poza Supabase, patrz `.env.example` (`R2_*`,
`NEXT_PUBLIC_R2_PUBLIC_URL`) i `docs/domena.md`.

**5. Dane.** Paczka `04-seedy.sql` wnosi już boiska (`seed-orliki.sql`), konta testowe
(`test1..test10@example.com`, hasło `test1234`), konta organizatorów zakładane hasłem
oraz wydarzenia (`seed_test_data.sql`, `seed_test_groups.sql`, `seed_test_jan.sql`).
Reszta seedów z „Dane testowe" niżej jest opcjonalna i wkleja się tak samo.

**6. Auth → Providers.** Włącz **Email**. W dev wyłącz *Confirm email* — świeży projekt
nie ma podpiętego SMTP, a wbudowany nadawca ma limit kilku maili na godzinę; bez tego
konta założone przez rejestrację nie potwierdzą się nigdy. Google OAuth jest opcjonalny:
wymaga własnego klienta w Google Cloud albo dopisania adresu
`https://<ref-dev>.supabase.co/auth/v1/callback` do listy *Authorized redirect URIs*
istniejącego. Do klikania wystarczą konta na hasło.

**7. Auth → URL Configuration.** Bez tego logowanie odbija na złą domenę i wygląda jak
zepsute. Site URL: `http://localhost:3000`. Redirect URLs (wildcardy Supabase rozumie):

```
http://localhost:3000/**
https://bojo-app-git-*-franciszek-pudelkos-projects.vercel.app/**
https://bojo-app-*-franciszek-pudelkos-projects.vercel.app/**
```

Dwa wzorce, bo Vercel nadaje podglądowi DWA adresy: jeden od nazwy gałęzi
(`bojo-app-git-claude-dev-env-2c8b68-…` — nazwa bywa skracana i domykana skrótem,
więc gwiazdka jest konieczna) i drugi od skrótu builda. Ogon
`franciszek-pudelkos-projects` to slug zespołu z tego konta Vercela; gdyby projekt
kiedyś przeniósł się do innego, oba wzorce trzeba poprawić — inaczej logowanie
w podglądzie odbija na produkcję.

**8. Vercel → Settings → Environment Variables.** Tu jest jedyna pułapka tej
procedury: zmienna w Vercelu ma JEDNĄ wartość i listę środowisk, więc nie da się
„dopisać wartości dla Preview" do istniejącego wpisu. Kolejność:

1. `NEXT_PUBLIC_SUPABASE_URL` i `NEXT_PUBLIC_SUPABASE_ANON_KEY`, które dziś mają
   zaznaczone wszystkie środowiska, **edytuj tak, żeby zostało samo `Production`**,
2. dopiero potem **dodaj nowe wpisy o tych samych nazwach** z kluczami z `BojoDev`
   i zaznacz `Preview` + `Development`.

Odwrotna kolejność kończy się błędem o duplikacie nazwy albo — gorzej — nadpisaniem
wartości produkcyjnej.

**9. Przebuduj podgląd.** `NEXT_PUBLIC_*` wchodzą do paczki **przy buildzie**, więc
deploye zrobione przed zmianą dalej trzymają stary klucz. Vercel → Deployments →
*Redeploy* na dowolnym PR-owym deployu.

**10. Lokalnie.** `frontend/.env.local` (Next czyta env z katalogu, w którym startuje,
czyli `frontend/`; plik jest w `.gitignore`):

```
NEXT_PUBLIC_SUPABASE_URL=https://<ref-dev>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon z BojoDev>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### Stały adres dev: gałąź `dev`

Podglądy Vercela są per PR, więc adres zmienia się z każdą gałęzią i znika po
merge'u. Do klikania „tego, co jest na produkcji, ale na bazie testowej" potrzeba
JEDNEGO adresu, który się nie zmienia:

```
https://bojo-app-git-dev-franciszek-pudelkos-projects.vercel.app
```

Stoi za tym gałąź `dev`, którą workflow `.github/workflows/srodowisko-dev.yml`
przesuwa na aktualnego mastera po każdym merge'u. Kod jest tam **identyczny** jak
na `bojo.pl` — różni się wyłącznie baza, bo Vercel traktuje `dev` jak każdą inną
gałąź, czyli buduje ją ze zmiennymi środowiska `Preview` (projekt `BojoDev`).

Dwie konsekwencje, o które łatwo się potknąć:

- **Na `dev` się nie commituje.** To etykieta na commicie mastera, nie gałąź
  robocza: następny merge zmiata z niej wszystko `--force`. Własna zmiana idzie
  przez PR, jak każda inna.
- **Adres `dev` jest już objęty wildcardem** z kroku 7 (`bojo-app-git-*-…`), więc
  logowanie działa tam bez dodatkowej konfiguracji.

Workflow pcha tokenem `GITHUB_TOKEN`, a taki push **nie uruchamia workflowów**
(ograniczenie GitHuba przeciw pętlom) — CI nie liczy tego samego commita drugi
raz, a Vercel i tak dostaje własnego webhooka i buduje podgląd.

### Co zostaje na produkcji — świadomie

- **Sekrety w GitHub Actions** (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
  `SUPABASE_DB_URL_RO`) — workflowy `enrich-*`, `import-*` i `sql.yml` pracują na
  KATALOGU BOISK, a ten ma sens tylko produkcyjny. Przestawienie ich na dev nie daje nic,
  a kosztuje: wzbogacanie przestaje trafiać tam, gdzie ludzie patrzą.
- **`wdroz-funkcje.yml`** ma `PROJECT_REF` produkcyjny na sztywno. Na `BojoDev` funkcje
  brzegowe po prostu nie istnieją, a tabele `konfiguracja_push` i `konfiguracja_poczty`
  są puste — push i maile **milczą i nic się przez to nie psuje** (wyzwalacz czyta adres
  z tabeli i przy pustej nie robi nic). Chcąc sprawdzić push na dev, trzeba wdrożyć
  funkcje z podmienionym `--project-ref` i uzupełnić obie tabele.
- **`NEXT_PUBLIC_SITE_URL` na Preview** zostaje nieustawione, czyli kod wraca do
  `https://bojo.pl`. W przeglądarce linki do udostępnienia i tak biorą
  `window.location.origin` (`lib/groupShare.ts`, `lib/guestClaim.ts`), więc dotyczy to
  wyłącznie `sitemap`/`robots`/OG — a podglądy Vercela i tak lecą z nagłówkiem
  `X-Robots-Tag: noindex`.

### Sprawdzenie, że rozdzielenie działa

1. Otwórz podgląd z dowolnego PR-a, DevTools → Network: zapytania mają lecieć na
   `<ref-dev>.supabase.co`, nie na produkcyjny adres.
2. Zaloguj się kontem `test1@example.com` / `test1234` — konto istnieje TYLKO w dev,
   więc udane logowanie samo w sobie jest dowodem.
3. Załóż mecz w podglądzie i sprawdź, że `bojo.pl/wydarzenia` go nie pokazuje.

### Utrzymanie: migracja idzie do DWÓCH baz

**Od 2026-09-20 robi to workflow, nie człowiek** — `.github/workflows/migracje.yml`
przez `scripts/migruj.sh`. Setup i zasady → [supabase/migrations/README.md](../supabase/migrations/README.md).

W skrócie: merge do mastera uruchamia brakujące migracje na `BojoDev`
automatycznie, produkcja czeka na świadome kliknięcie (Actions → Migracje →
Run workflow, środowisko `produkcja` z bramką zatwierdzania). Asymetria jest
celowa: baza dev, która została w tyle, jest gorsza niż jej brak (PR wygląda
na zepsuty, choć zepsuty jest tylko schemat podglądu), a produkcji nie cofniesz
tak jak deployu.

Które pliki już poszły, wie **dziennik `schema_migracje`** — wpis powstaje w tej
samej transakcji co sama migracja. Tabelę tworzy skrypt, nie migracja z katalogu:
musi istnieć, zanim cokolwiek stąd ruszy.

**Dziennik ma włączone RLS i odebrane uprawnienia `anon`/`authenticated`** —
od 2026-11-04, po alercie Supabase `rls_disabled_in_public` (2026-10-31). Leżał
w `public`, który PostgREST wystawia pod jawnym kluczem `anon`, więc każdy mógł
go czytać i kasować wiersze; skasowany wpis znaczy dla `migruj.sh` „ta migracja
jeszcze nie poszła”, czyli ponowne puszczenie jej na produkcji. `migruj.sh`
powtarza `ENABLE ROW LEVEL SECURITY` + `REVOKE` przy każdym przebiegu, więc
istniejąca baza naprawia się sama. Żeby kolejna tabela bez RLS nie przeszła
po cichu, `supabase/test/rls.sql` sprawdza na końcu, że **każda** tabela
w `public` po migracjach ma RLS włączone.

Po dodaniu migracji uruchom też `node scripts/build-db-bundles.mjs` i zacommituj
paczki — inaczej następne stawianie bazy od zera pominie twój plik.

---

## Kopia produkcji na dev (Poznań, anonimizowana)

`scripts/kopia-prod-na-dev.sh`, uruchamiany workflowem `kopia-prod-na-dev.yml`
(Actions → Run workflow albo zmiana pliku `supabase/kopia-prod-na-dev.uruchom`
na gałęzi `claude/**`). Przelewa boiska z Poznania, mecze, które się tam odbywają, i WSZYSTKIE
turnieje (filtr po mieście gubił te bez boiska i miasta), ze składami, wynikami i drabinkami. Decyzja właściciela z 2026-12-04:
**z anonimizacją**, bo dev jest dostępny z publicznych podglądów, a konta testowe
mają wspólne hasło.

- Każda osoba z kopii dostaje na dev konto o tym samym id, adres
  `prod-<8 znaków id>@example.com`, hasło `test1234` i zmyślone imię (stałe dla id).
  Prawdziwe e-maile i hasła z `auth.users` produkcji nie są czytane.
- Czyszczone: telefony, e-maile gości, tokeny, kontakty drużyn turniejowych, notatki
  taktyczne, okładki turniejów. Nie kopiujemy rozmów, BLIK-ów, zaproszeń, próśb,
  powiadomień, ekip, zdjęć i sponsorów turniejów.
- Ponowne uruchomienie podmienia poprzednią kopię (te same id). Seedy dev zostają.
- Produkcja jest czytana w sesji READ ONLY; skrypt odmawia, gdy adres dev jest
  adresem produkcji albo docelowa baza ma ponad 2000 kont.

## Dane testowe

| Plik | Zawartość |
|---|---|
| `supabase/seed_test_data.sql` | 25 wydarzeń pokrywających wszystkie kombinacje ustawień (w tym oferty z rezerwy i propozycje składów). Bezpieczny do wielokrotnego użycia — czyści po markerze `[TEST]` w opisie |
| `supabase/seed-test-users.sql` | Konta `test1..test10@example.com`, hasło `test1234` |

Uruchamiane ręcznie w SQL Editor — albo, w komplecie, paczką `supabase/bundles/04-seedy.sql`.

**Paczka `04` niesie WSZYSTKIE seedy scenariuszowe**, nie trzy podstawowe: boiska
(orliki, siatkówka plażowa, obiekty na wynajem), konta, a potem `[TEST]`, `[TEST-G]`,
`[TEST-J]`, `[REG]`, `[TAK]`, `[DWA]` i `[PRZED]`. Baza dev ma pozwalać przejść
aplikację w całości, a markery trzymają scenariusze rozłącznie — `wyczysc-testowe.sql`
dalej sprząta po każdym z osobna, a niepotrzebną sekcję da się z paczki wyciąć.

**`scripts/baza-testowa.sh` uruchamia dziś każdy z tych seedów** (do 2026-09-14 tylko
`seed_regresja.sql`), więc CI wywraca się, gdy któryś przestanie się aplikować. Powód
jest ten sam, co przy migracjach: seed, którego nikt nie uruchamia, gnije po cichu.
Kosztowało to `seed_test_jan.sql`, który wstawiał `to_char(…)` do kolumny typu `time`
i wywalał się na `column "event_time" is of type time without time zone but expression
is of type text` — wyszło dopiero przy stawianiu bazy dev, miesiące po fakcie. Seedy
boisk dostały przy tej okazji `ON CONFLICT (id) DO NOTHING`: bez tego drugie uruchomienie
paczki `04` (najzwyklejsza rzecz — dołożyć brakujący scenariusz) padało na kluczu głównym
`fields`, zanim doszło do wydarzeń.

**Turnieje mają własny seed: `seed_turnieje.sql` (marker `[TUR]`, `TU1`…`TU6`).**
Sześć turniejów zatrzymanych na RÓŻNYCH etapach — od zakończonego z finałem na karne po
mecz trwający na żywo. Kasowanie idzie po `turnieje.opis`, nie po `events.description`:
turniej nie jest meczem i żaden warunek na `events` go nie ruszy (dlatego
`wyczysc-testowe.sql` ma dla niego osobne zapytanie). Wynik meczu powstaje tak samo jak
przy prowadzeniu z konsoli — seed wstawia GOLE do `turniej_zdarzenia`, a `wynik_a`/
`wynik_b` liczy wyzwalacz `trg_zdarzenia_przelicz` (`147`). Gdy `147` nie jest wgrana,
seed wykrywa to przez `to_regclass` i zapisuje wynik wprost; puste zostają wtedy tylko
klasyfikacje strzelców. Pomocnicze funkcje siedzą w `pg_temp`, czyli znikają razem
z sesją SQL Editora — nic w aplikacji ich nie widzi. Seed zakłada też własną pulę
60 kont zawodników (`gracz01`…`gracz60@example.com`), bo skład bez `user_id` nie
prowadzi do niczyjego profilu; `test1@example.com` gra w każdym z sześciu turniejów.

**Seedy sprawdzają schemat, zanim cokolwiek zapiszą.** `seed_test_data.sql`,
`seed_regresja.sql` i `seed_przedpremiera.sql` zaczynają od sprawdzenia po jednym
znaczniku na wymaganą migrację (kolumna `events.reserve_claim_minutes` dla `118`,
tabela `event_blik` dla `120`) i przerywają komunikatem z **nazwą pliku migracji
do uruchomienia** — zamiast wywrócić się w środku na `column … does not exist`.
Rozpoznają też stan połowiczny `118` (patrz sekcja o migracjach wyżej). Kasowanie
poprzedniego przebiegu siedzi ZA tym sprawdzeniem, więc nieudany seed zostawia bazę
taką, jaką zastał. **Dopisując do seeda kolumnę z nowej migracji, dopisz znacznik.**
