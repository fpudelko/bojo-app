-- ============================================================================
-- 205_indeksy_turnieju_i_naglowka.sql — dwa indeksy pod zapytania, które idą
-- co chwilę, a czytały całą tabelę.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Przegląd z 2026-12-07 („coś zajmuje dużo czasu, może indeksy?”):
-- porównanie każdego filtra z `lib/` z indeksami w bazie. Dwa gorące zapytania
-- nie miały żadnego indeksu zaczynającego się od filtrowanej kolumny:
--
--   * `turniej_zdarzenia.turniej_id` — gole, kartki i asysty CAŁEGO turnieju
--     (`getZdarzeniaTurnieju()`): strona turnieju w trakcie gry pyta o nie
--     co 15 s, u każdego widza. Indeksy z `147` zaczynają się od `mecz_id`
--     i `zawodnik_id`, więc Postgres przeglądał zdarzenia WSZYSTKICH
--     turniejów, rosnące z każdym rozegranym meczem w Bojo.
--   * `fields.manager_id` — „czy zarządzam obiektem” (`hasManagedVenue()`)
--     pyta nagłówek każdego zalogowanego. Bez indeksu to przegląd całego
--     katalogu boisk (dziesiątki tysięcy wierszy po imporcie z OSM).
--     Częściowy: zarządcę ma garstka obiektów.
--
-- Same dokładające zmiany (CREATE INDEX IF NOT EXISTS): idą automatem i dają
-- się puścić drugi raz. Bez CONCURRENTLY, bo migracja idzie w transakcji
-- (wzorzec `203`).
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_zdarzenia_turniej_czas
  ON turniej_zdarzenia (turniej_id, created_at);

CREATE INDEX IF NOT EXISTS idx_fields_manager
  ON fields (manager_id) WHERE manager_id IS NOT NULL;
