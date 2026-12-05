-- ============================================================================
-- 203_indeksy_moich_list.sql — indeksy pod „moje” listy i dzwonek.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Zgłoszenie z 2026-12-04: „mega długo się znowu ładują moje mecze
-- i turnieje”. Pomiar ekranu `/moje-gry` na lokalnym stosie pokazał, że
-- zapytania, na które czeka ten ekran (i dzwonek na KAŻDYM ekranie), filtrują
-- po kolumnie, od której nie zaczyna się żaden indeks. Postgres czyta wtedy
-- całą tabelę, a koszt rośnie razem z bazą: stąd „znowu”, bo nic się nie
-- zepsuło, tylko tabel przybyło (turnieje, powiadomienia o każdym golu).
--
--   * `notifications`: dzwonek bierze 20 najnowszych WŁASNYCH wpisów
--     (RLS `auth.uid() = user_id`, `ORDER BY created_at DESC LIMIT 20`).
--     Bez indeksu to przegląd i sortowanie CAŁEJ tabeli powiadomień, czyli
--     najszybciej rosnącej tabeli w bazie, przy każdym wejściu na ekran.
--   * `event_participants`: „moje mecze” i licznik na dolnej nawigacji
--     (`.eq('user_id', …)`). Unikalny indeks z `002` zaczyna się od
--     `event_id`, więc filtrowi po `user_id` nie pomaga.
--   * `event_comments`: plakietki nieprzeczytanych (`.in('event_id', …)`)
--     i rozmowa meczu (`event_id` + `created_at`); nie było żadnego indeksu.
--   * `turniej_zawodnicy`, `turniej_osoby`: „moje turnieje”. Oba indeksy
--     z `145` zaczynają się od `turniej_id`.
--   * `dm_messages`: lista rozmów prywatnych szuka po obu stronach pary,
--     a `dm_messages_rozmowa_czas` (`125`) pokrywa tylko `low_user_id`.
--
-- Same dokładające zmiany (CREATE INDEX IF NOT EXISTS), idą automatem
-- i dają się puścić drugi raz. Bez CONCURRENTLY, bo migracja idzie
-- w transakcji; tabele są na tyle małe, że blokada zapisu trwa ułamek sekundy.
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_notifications_user_czas
  ON notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_participants_user
  ON event_participants (user_id) WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_event_comments_event_czas
  ON event_comments (event_id, created_at);

CREATE INDEX IF NOT EXISTS idx_zawodnicy_user
  ON turniej_zawodnicy (user_id) WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_turniej_osoby_user
  ON turniej_osoby (user_id);

CREATE INDEX IF NOT EXISTS idx_dm_messages_high_czas
  ON dm_messages (high_user_id, created_at);
