-- ============================================================
-- Bojo — dane testowe: ZMIANY PO TURNIEJU (marker [TPT], 2026-11-30)
-- ============================================================
-- To NIE jest migracja. Wklej całość w Supabase → SQL Editor i uruchom.
-- Bezpieczne do wielokrotnego uruchamiania: kasuje poprzedni przebieg po
-- markerze "[TPT]" w opisie i tworzy wszystko od nowa.
--
-- PO CO. Do przeklikania zmian po turnieju „Gramy dla Marysi” (PR #499–#514)
-- na prawdziwej aplikacji: prowadzenie meczu (zegar bez połów, gol od
-- pierwszego dotknięcia), pasek „trwa turniej”, „Znajdź swoją drużynę”
-- i „To ja”, link kapitana, prowadzący dopisujący zawodnika, wyróżnienia
-- w podsumowaniu.
--
-- BEZPIECZNE NA PRODUKCJI:
--   • oba turnieje są „Tylko z linku” (`na_link`): nie ma ich na liście
--     turniejów ani w pasku u obcych, widzą je tylko osoby z linkiem
--     i zawodnicy tych drużyn,
--   • skrypt nie zakłada żadnych kont; zawodnicy to wpisy bez konta,
--   • sprząta się sam po markerze (DELETE na początku).
--
-- WYMAGANIA: konta j4n.brz0@gmail.com (organizator, gra w „Drużynie Jacha”)
-- i franekks@gmail.com (współorganizator) w auth.users, migracje do 199.
--
-- CO KLIKNĄĆ — lista adresów wypisuje zapytanie na końcu pliku:
--   TEST 1 (trwa)
--     • strona główna / „Mecze” jako Jachu: pasek z „Drużyną Jacha”
--       i następnym meczem,
--     • Prowadź → Start przy M2 → zegar tyka bez „Koniec połowy”,
--       „+ GOL” od razu podbija wynik, zamknięcie okna strzelca cofa gola,
--     • Edytuj → Drużyny → „Linki dla kapitanów”: link drużyny
--       „Bez Kapitana” do zeskanowania drugim telefonem (Google albo nowe
--       konto) → po logowaniu ekran przejęcia, nie „Mecze”,
--     • `/turnieje/<id>/jestem` z drugiego konta: „Znajdź swoją drużynę”
--       → „To ja” przy wpisie bez konta,
--     • Ustawienia → Ludzie przy turnieju: dodaj kogoś jako „Prowadzący
--       mecze” → u niego pole „Dopisz” na ekranie drużyny,
--     • Ustawienia → Zasady gry: „Mecz w dwóch połowach”,
--     • tablica (Prowadź → ekran): widok „Twoje mecze”, „📺 Na telewizor”.
--   TEST 2 (zakończony)
--     • podsumowanie: król strzelców z drużyną w nawiasie,
--       „Wskaż najlepszego gracza i bramkarza”, „Udostępnij wyniki”.
--   Zwykły mecz z wymaganym telefonem: kreator → „Wymagaj numeru telefonu”.
-- ============================================================

DELETE FROM turnieje WHERE opis LIKE '[TPT]%';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'j4n.brz0@gmail.com') THEN
    RAISE EXCEPTION 'Brak konta j4n.brz0@gmail.com w auth.users — zaloguj się raz do apki i uruchom ponownie.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'franekks@gmail.com') THEN
    RAISE EXCEPTION 'Brak konta franekks@gmail.com w auth.users — zaloguj się raz do apki i uruchom ponownie.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turnieje' AND column_name = 'mecz_w_polowach') THEN
    RAISE EXCEPTION 'Brak kolumny turnieje.mecz_w_polowach — uruchom migrację 197.';
  END IF;
END $$;


-- ── Narzędzia (pg_temp: znikają z sesją SQL Editora) ────────────────────────

CREATE OR REPLACE FUNCTION pg_temp.tpt_turniej(
  p_nazwa text, p_format text, p_status text, p_opis text
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO turnieje (
    organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce,
    czas_meczu_min, przerwa_min, wpisowe_grosz, wymaga_akceptacji, opis
  ) VALUES (
    (SELECT id FROM auth.users WHERE email = 'j4n.brz0@gmail.com'),
    p_nazwa, 'piłka nożna', p_format, p_status, 'na_link',
    'Hala testowa', 'Poznań', (now() AT TIME ZONE 'Europe/Warsaw')::date,
    to_char(now() AT TIME ZONE 'Europe/Warsaw' - interval '12 minutes', 'HH24:MI')::time,
    8, 3, 10, 5,
    NULL, 2, p_format = 'puchar',
    10, 2, 0, false, '[TPT] ' || p_opis
  ) RETURNING id INTO v_id;

  -- Franek jako współorganizator: oba konta mogą wszystko sprawdzić.
  INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami)
  VALUES (v_id, (SELECT id FROM auth.users WHERE email = 'franekks@gmail.com'), true, true, true)
  ON CONFLICT (turniej_id, user_id) DO NOTHING;
  RETURN v_id;
END $$;

-- Drużyna z zawodnikami BEZ KONT (imiona z tablicy). Gdy `p_email` jest
-- podany, pierwszy zawodnik dostaje to konto i zostaje kapitanem; bez niego
-- drużyna nie ma kapitana, czyli nadaje się do linku kapitana.
CREATE OR REPLACE FUNCTION pg_temp.tpt_druzyna(
  p_turniej uuid, p_nazwa text, p_grupa uuid, p_rozstawienie int, p_imiona text[], p_email text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid; v_user uuid; j int;
BEGIN
  INSERT INTO turniej_druzyny (
    turniej_id, nazwa, status, grupa_id, rozstawienie, dodana_recznie,
    regulamin_zaakceptowany_at
  ) VALUES (p_turniej, p_nazwa, 'przyjeta', p_grupa, p_rozstawienie, true, now())
  RETURNING id INTO v_id;

  IF p_email IS NOT NULL THEN
    SELECT id INTO v_user FROM auth.users WHERE email = p_email;
  END IF;

  FOR j IN 1 .. array_length(p_imiona, 1) LOOP
    INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, user_id, imie, numer, kapitan)
    VALUES (v_id, p_turniej, CASE WHEN j = 1 THEN v_user END, p_imiona[j], j, j = 1 AND v_user IS NOT NULL);
  END LOOP;

  IF v_user IS NOT NULL THEN
    UPDATE turniej_druzyny SET kapitan_id = v_user WHERE id = v_id;
  END IF;
  RETURN v_id;
END $$;

-- Mecz zaplanowany względem TERAZ (minuty), żeby „następny mecz” w pasku
-- i kolejność w „Prowadź” wyglądały jak w dniu turnieju.
CREATE OR REPLACE FUNCTION pg_temp.tpt_mecz(
  p_turniej uuid, p_numer int, p_faza text, p_grupa uuid, p_kolejka int,
  p_a uuid, p_b uuid, p_za_minut int
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO turniej_mecze (
    turniej_id, numer, faza, grupa_id, kolejka, druzyna_a_id, druzyna_b_id,
    arena_id, zaplanowany_at
  ) VALUES (
    p_turniej, p_numer, p_faza, p_grupa, p_kolejka, p_a, p_b,
    (SELECT id FROM turniej_areny WHERE turniej_id = p_turniej ORDER BY created_at LIMIT 1),
    date_trunc('minute', now()) + (p_za_minut || ' minutes')::interval
  ) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- Rozegranie: gole jako zdarzenia (wynik przelicza wyzwalacz z 147),
-- strzelcy po kolei ze składu. Zwycięzca jak w `zakoncz_mecz()`.
CREATE OR REPLACE FUNCTION pg_temp.tpt_zagraj(p_mecz uuid, p_a int, p_b int)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v turniej_mecze%ROWTYPE; i int;
BEGIN
  SELECT * INTO v FROM turniej_mecze WHERE id = p_mecz;
  FOR i IN 1 .. p_a LOOP
    INSERT INTO turniej_zdarzenia (mecz_id, turniej_id, druzyna_id, zawodnik_id, typ, wartosc, minuta)
    VALUES (p_mecz, v.turniej_id, v.druzyna_a_id,
            (SELECT id FROM turniej_zawodnicy WHERE druzyna_id = v.druzyna_a_id AND numer = ((i - 1) % 3) + 1),
            'gol', 1, i * 2);
  END LOOP;
  FOR i IN 1 .. p_b LOOP
    INSERT INTO turniej_zdarzenia (mecz_id, turniej_id, druzyna_id, zawodnik_id, typ, wartosc, minuta)
    VALUES (p_mecz, v.turniej_id, v.druzyna_b_id,
            (SELECT id FROM turniej_zawodnicy WHERE druzyna_id = v.druzyna_b_id AND numer = ((i) % 3) + 1),
            'gol', 1, i * 3);
  END LOOP;
  UPDATE turniej_mecze SET
    status = 'zakonczony',
    zwyciezca_id = CASE WHEN p_a > p_b THEN v.druzyna_a_id WHEN p_b > p_a THEN v.druzyna_b_id END,
    rozpoczety_at = zaplanowany_at,
    zakonczony_at = zaplanowany_at + interval '10 minutes'
  WHERE id = p_mecz;
END $$;


-- ── TEST 1 — turniej w trakcie ──────────────────────────────────────────────
DO $$
DECLARE t uuid; g uuid; d uuid[]; m1 uuid;
BEGIN
  t := pg_temp.tpt_turniej('TEST 1: turniej w trakcie', 'liga', 'trwa',
       'Prowadzenie meczu, pasek „trwa turniej”, link kapitana, „Znajdź swoją drużynę”.');
  g := NULL;
  d := ARRAY[
    pg_temp.tpt_druzyna(t, 'Drużyna Jacha', g, 1,
      ARRAY['Jan Brzostek', 'Adam Kowal', 'Bartek Nowy', 'Czarek Lis', 'Darek Wilk'], 'j4n.brz0@gmail.com'),
    pg_temp.tpt_druzyna(t, 'Bez Kapitana', g, 2,
      ARRAY['Edek Sowa', 'Filip Kruk', 'Grzesiek Dąb', 'Henryk Buk', 'Igor Jodła']),
    pg_temp.tpt_druzyna(t, 'Lotne Orły', g, 3,
      ARRAY['Janek Mak', 'Kuba Len', 'Leszek Owies', 'Marek Żyto', 'Norbert Proso']),
    pg_temp.tpt_druzyna(t, 'Szybkie Lisy', g, 4,
      ARRAY['Olek Rak', 'Paweł Sum', 'Robert Szczupak', 'Szymon Okoń', 'Tomek Lin'])];

  -- Kolejka 1: M1 rozegrany, M2 do wystartowania TERAZ (w „Prowadź”).
  m1 := pg_temp.tpt_mecz(t, 1, 'liga', g, 1, d[1], d[4], -12);
  PERFORM pg_temp.tpt_zagraj(m1, 2, 1);
  PERFORM pg_temp.tpt_mecz(t, 2, 'liga', g, 1, d[2], d[3], 0);
  -- Co 12 minut (mecz 10 + przerwa 2), bez dziur, które terminarz pokazałby
  -- jako przerwy. „Drużyna Jacha” gra za 12 minut (pasek: następny mecz).
  PERFORM pg_temp.tpt_mecz(t, 3, 'liga', g, 2, d[1], d[2], 12);
  PERFORM pg_temp.tpt_mecz(t, 4, 'liga', g, 2, d[3], d[4], 24);
  PERFORM pg_temp.tpt_mecz(t, 5, 'liga', g, 3, d[1], d[3], 36);
  PERFORM pg_temp.tpt_mecz(t, 6, 'liga', g, 3, d[2], d[4], 48);
END $$;


-- ── TEST 2 — turniej zakończony (podsumowanie, wyróżnienia) ─────────────────
DO $$
DECLARE t uuid; d uuid[]; sf1 uuid; sf2 uuid; o3 uuid; fin uuid;
BEGIN
  t := pg_temp.tpt_turniej('TEST 2: turniej zakończony', 'puchar', 'zakonczony',
       'Podium, król strzelców z drużyną, najlepszy gracz i bramkarz do wskazania.');
  d := ARRAY[
    pg_temp.tpt_druzyna(t, 'Drużyna Jacha', NULL, 1,
      ARRAY['Jan Brzostek', 'Adam Kowal', 'Bartek Nowy', 'Czarek Lis', 'Darek Wilk'], 'j4n.brz0@gmail.com'),
    pg_temp.tpt_druzyna(t, 'Złote Buty', NULL, 2,
      ARRAY['Wojtek Złoty', 'Zbyszek Srebrny', 'Antek Brąz', 'Bolek Miedź', 'Cezary Cyna']),
    pg_temp.tpt_druzyna(t, 'Nocne Sowy', NULL, 3,
      ARRAY['Daniel Puchacz', 'Emil Płomykówka', 'Franek Pójdźka', 'Gustaw Uszatka', 'Hubert Sóweczka']),
    pg_temp.tpt_druzyna(t, 'Poranne Ptaki', NULL, 4,
      ARRAY['Ignacy Skowronek', 'Jacek Szpak', 'Karol Kos', 'Lucjan Sikora', 'Maciek Wróbel'])];

  sf1 := pg_temp.tpt_mecz(t, 1, 'polfinal', NULL, 1, d[1], d[4], -48);
  sf2 := pg_temp.tpt_mecz(t, 2, 'polfinal', NULL, 1, d[2], d[3], -36);
  PERFORM pg_temp.tpt_zagraj(sf1, 3, 1);
  PERFORM pg_temp.tpt_zagraj(sf2, 2, 0);
  o3  := pg_temp.tpt_mecz(t, 3, 'o_3_miejsce', NULL, 2, d[4], d[3], -24);
  fin := pg_temp.tpt_mecz(t, 4, 'final', NULL, 2, d[1], d[2], -12);
  PERFORM pg_temp.tpt_zagraj(o3, 1, 2);
  PERFORM pg_temp.tpt_zagraj(fin, 4, 2);
END $$;


-- ── Lista adresów ───────────────────────────────────────────────────────────
SELECT
  t.nazwa,
  t.status,
  'https://bojo.pl/turnieje/' || t.id                 AS strona,
  'https://bojo.pl/turnieje/' || t.id || '/panel'     AS panel,
  'https://bojo.pl/turnieje/' || t.id || '/jestem'    AS znajdz_druzyne,
  'https://bojo.pl/turnieje/' || t.id || '/ekran'     AS tablica
FROM turnieje t
WHERE t.opis LIKE '[TPT]%'
ORDER BY t.nazwa;
