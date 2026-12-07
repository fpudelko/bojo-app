-- ============================================================
-- Bojo — III Mikołajkowy Turniej Siatkówki MIX, Lipnica Wielka, 19.12.2026
-- ============================================================
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej na
-- produkcji. Wklej całość w Supabase → SQL Editor i uruchom.
--
-- ŹRÓDŁO: wydarzenie na Facebooku (organizator Paweł Kaleta)
--   https://www.facebook.com/events/1155531493492675/
--   plakat: 10 drużyn, 45 meczów, start 8:30, SP nr 2 w Lipnicy Wielkiej;
--   FB: sobota 19.12.2026, system każdy z każdym. Rozkład kolejek od Pawła:
--   pierwszy mecz 8:45, ostatnia kolejka 16:30–17:00, 3 boiska.
--   Zasady meczu: zawsze DWA sety do 15 z przewagą, bez trzeciego seta;
--   1:1 to remis. Decyzja 2026-12-06 (wcześniej, od 2026-12-02: do 2
--   wygranych setów z trzecim setem przy 1:1).
--   Turniej już założony na produkcji? Nie puszczaj całego skryptu od nowa,
--   tylko blok „POPRAWKA ZASAD” na samym dole pliku.
--
-- CO POWSTAJE
--   • turniej `liga` (każdy z każdym), siatkówka, PUBLICZNY (na liście
--     turniejów; do 2026-12-07 „Tylko z linku”, przestawiła go migracja 207),
--   • 10 drużyn z plakatu, przyjęte, BEZ zawodników: składy dopisują
--     kapitanowie z linku kapitana (Edytuj → Drużyny → „Linki dla kapitanów”),
--   • 45 meczów DOKŁADNIE wg rozkładu od Pawła (Messenger, 2026-12-03):
--     15 kolejek po 3 mecze na 3 boiskach, kolejka co 30 min od 8:45,
--     przerwy 9:15–9:30 i 12:30–13:00 (wiersze w `turniej_przerwy`, 176).
--     Rozkład sprawdzony: 45 różnych par, każda drużyna 9 meczów, nikt dwa
--     razy w jednej kolejce. NIE klikaj w panelu „Wygeneruj od nowa”:
--     nadpisze rozkład Pawła terminarzem z generatora.
--   • organizator: j4n.brz0@gmail.com, współorganizator: franekks@gmail.com.
--     Po założeniu konta przez Pawła: Ustawienia → „Przekaż organizację”
--     (migracja 183) albo dopisanie go jako współorganizatora po e-mailu (178).
--
-- PUNKTACJA (decyzja 2026-12-06, ustaw w `mik_ustawienia` niżej):
--   wygrana 2:0 = 3 pkt, remis 1:1 = 1 pkt, porażka 0:2 = 0 pkt.
--   Przy równych punktach decydują sety, potem małe punkty.
--   Czas: 30 min na kolejkę z zapasem mieści dwa sety; gdyby hala się spóźniała,
--   „Przesuń terminarz” w panelu przesuwa wszystkie mecze od wskazanego.
--
-- PONOWNE URUCHOMIENIE: turniej ma STAŁY identyfikator
-- (md5('bojo-mikolajkowy-lipnica-2026')), więc drugi przebieg kasuje pierwszy
-- i zakłada od nowa. ODMAWIA, gdy jakikolwiek mecz już się zaczął albo
-- w drużynie jest zawodnik z kontem (czyli ktoś już dołączył z linku).
--
-- WYMAGANIA: migracje do 200 (zasady setów, małe punkty w tabeli), konta j4n.brz0@gmail.com i franekks@gmail.com.
-- ============================================================


-- ── Ustawienia: jedyne miejsce do zmiany przed uruchomieniem ────────────────
DROP TABLE IF EXISTS mik_ustawienia;
CREATE TEMP TABLE mik_ustawienia AS SELECT
  'III Mikołajkowy Turniej Siatkówki MIX'::text      AS nazwa,
  'Szkoła Podstawowa nr 2'::text                     AS miejsce_nazwa,
  'Lipnica Wielka'::text                             AS miasto,
  date '2026-12-19'                                  AS dzien,
  time '08:45'                                       AS pierwszy_mecz,   -- kolejka 1 wg Pawła
  30                                                 AS czas_meczu_min,  -- kolejka 30 min, bez przerwy między
  0                                                  AS przerwa_min,
  2                                                  AS liczba_setow,    -- dokładnie 2…
  true                                               AS wszystkie_sety,  -- …grane zawsze oba, 1:1 = remis
  15                                                 AS set_do_punktow,
  3                                                  AS pkt_za_wygrana,
  1                                                  AS pkt_za_remis,    -- remis 1:1
  'publiczny'::text                                  AS widocznosc;      -- widoczny dla wszystkich (decyzja 2026-12-07, migracja 207)


-- ── Sprawdzenia przed jakimkolwiek zapisem ──────────────────────────────────
DO $$
DECLARE v_id uuid := md5('bojo-mikolajkowy-lipnica-2026')::uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'j4n.brz0@gmail.com') THEN
    RAISE EXCEPTION 'Brak konta j4n.brz0@gmail.com w auth.users.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turnieje' AND column_name = 'set_do_punktow') THEN
    RAISE EXCEPTION 'Brak kolumny turnieje.set_do_punktow: uruchom migrację 200.';
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_id AND status <> 'zaplanowany') THEN
    RAISE EXCEPTION 'Turniej już się toczy (są rozpoczęte mecze). Skrypt niczego nie skasuje.';
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_zawodnicy WHERE turniej_id = v_id AND user_id IS NOT NULL) THEN
    RAISE EXCEPTION 'W drużynach są już zawodnicy z kontami. Ponowne uruchomienie skasowałoby ich zapisy; zmiany rób w panelu.';
  END IF;
END $$;

DELETE FROM turnieje WHERE id = md5('bojo-mikolajkowy-lipnica-2026')::uuid;


-- ── Turniej, drużyny, mecze ─────────────────────────────────────────────────
DO $$
DECLARE
  u         mik_ustawienia%ROWTYPE;
  t         uuid := md5('bojo-mikolajkowy-lipnica-2026')::uuid;
  v_org     uuid := (SELECT id FROM auth.users WHERE email = 'j4n.brz0@gmail.com');
  v_wspolorg uuid := (SELECT id FROM auth.users WHERE email = 'franekks@gmail.com');
  nazwy     text[] := ARRAY[
    'Orawa Team', 'BBTS Bielsko-Biała Kibice', 'Orawiacy i Górale', 'Torpeda',
    'Srebrne Mikołaje', 'Holni', 'Furioso', 'Jacy Tacy', 'Devils Volley',
    'Premet Zelina Jurków'];
  d         uuid[] := '{}';
  v_druzyna uuid;
  areny     uuid[];
  i         int;
  r         record;
  nr        int := 0;
  dzien     date;
BEGIN
  SELECT * INTO u FROM mik_ustawienia;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    czas_meczu_min, przerwa_min, punkty_za_wygrana, punkty_za_remis,
    karne_przy_remisie, mecz_w_polowach, wpisowe_grosz, wymaga_akceptacji,
    wpisowe_bez_kwoty,  -- 204: wpisowe jest, kwoty nie pokazujemy
    liczba_setow, wszystkie_sety, set_do_punktow,
    opis, regulamin
  ) VALUES (
    t, v_org, u.nazwa, 'siatkówka', 'liga', 'zamkniete_zapisy', u.widocznosc,
    u.miejsce_nazwa, u.miasto, u.dzien, u.pierwszy_mecz,
    10, 6, 14, 6,
    u.czas_meczu_min, u.przerwa_min, u.pkt_za_wygrana, u.pkt_za_remis,
    false, false, 0, true,
    true,
    u.liczba_setow, u.wszystkie_sety, u.set_do_punktow,
    'Trzecia edycja mikołajkowego turnieju siatkówki mieszanej w Lipnicy Wielkiej. '
      || '10 drużyn z Orawy, Podhala, powiatu suskiego, brzeskiego i z Podbeskidzia, '
      || 'system każdy z każdym, 45 meczów. Gramy i pomagamy: wspieramy budowę nowego '
      || 'boiska do siatkówki plażowej. Puchary i piłki dla miejsc 1-3, dyplomy dla każdej drużyny.',
    'Mecz to zawsze dwa sety do 15 punktów z przewagą dwóch punktów, bez trzeciego seta. '
      || 'Punktacja: wygrana 2:0 to 3 punkty, remis 1:1 to 1 punkt, porażka 0:2 to 0 punktów. '
      || 'O kolejności przy równych punktach decyduje bilans setów, potem bilans małych punktów. '
      || 'Drużyny grają w składzie mieszanym.'
  );

  INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami)
  SELECT t, v_wspolorg, true, true, true WHERE v_wspolorg IS NOT NULL
  ON CONFLICT (turniej_id, user_id) DO NOTHING;

  -- Boiska: jedno zakłada wyzwalacz (146), dwa dokładamy.
  FOR i IN 2 .. 3 LOOP
    INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (t, 'Boisko ' || i, i);
  END LOOP;
  SELECT array_agg(id ORDER BY kolejnosc) INTO areny FROM turniej_areny WHERE turniej_id = t;

  FOR i IN 1 .. array_length(nazwy, 1) LOOP
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
    VALUES (t, nazwy[i], 'przyjeta', i, true, now())
    RETURNING id INTO v_druzyna;
    d := d || v_druzyna;
  END LOOP;

  -- Rozkład Pawła: (kolejka, godzina, boisko, drużyna A, drużyna B).
  dzien := u.dzien;
  FOR r IN
    SELECT * FROM (VALUES
      ( 1, '08:45', 1, 'Torpeda', 'Devils Volley'),
      ( 1, '08:45', 2, 'Orawa Team', 'Jacy Tacy'),
      ( 1, '08:45', 3, 'Srebrne Mikołaje', 'Holni'),
      ( 2, '09:30', 1, 'Orawiacy i Górale', 'Furioso'),
      ( 2, '09:30', 2, 'Jacy Tacy', 'Premet Zelina Jurków'),
      ( 2, '09:30', 3, 'BBTS Bielsko-Biała Kibice', 'Torpeda'),
      ( 3, '10:00', 1, 'Srebrne Mikołaje', 'Premet Zelina Jurków'),
      ( 3, '10:00', 2, 'Orawa Team', 'Holni'),
      ( 3, '10:00', 3, 'Orawiacy i Górale', 'Devils Volley'),
      ( 4, '10:30', 1, 'Torpeda', 'Srebrne Mikołaje'),
      ( 4, '10:30', 2, 'BBTS Bielsko-Biała Kibice', 'Holni'),
      ( 4, '10:30', 3, 'Furioso', 'Jacy Tacy'),
      ( 5, '11:00', 1, 'Devils Volley', 'Premet Zelina Jurków'),
      ( 5, '11:00', 2, 'Orawa Team', 'Torpeda'),
      ( 5, '11:00', 3, 'BBTS Bielsko-Biała Kibice', 'Orawiacy i Górale'),
      ( 6, '11:30', 1, 'Furioso', 'Devils Volley'),
      ( 6, '11:30', 2, 'Orawiacy i Górale', 'Srebrne Mikołaje'),
      ( 6, '11:30', 3, 'Holni', 'Jacy Tacy'),
      ( 7, '12:00', 1, 'Furioso', 'Premet Zelina Jurków'),
      ( 7, '12:00', 2, 'Orawa Team', 'BBTS Bielsko-Biała Kibice'),
      ( 7, '12:00', 3, 'Torpeda', 'Jacy Tacy'),
      ( 8, '13:00', 1, 'Holni', 'Premet Zelina Jurków'),
      ( 8, '13:00', 2, 'Orawa Team', 'Orawiacy i Górale'),
      ( 8, '13:00', 3, 'BBTS Bielsko-Biała Kibice', 'Devils Volley'),
      ( 9, '13:30', 1, 'Torpeda', 'Holni'),
      ( 9, '13:30', 2, 'Srebrne Mikołaje', 'Furioso'),
      ( 9, '13:30', 3, 'Jacy Tacy', 'Devils Volley'),
      (10, '14:00', 1, 'Orawiacy i Górale', 'Torpeda'),
      (10, '14:00', 2, 'Orawa Team', 'Srebrne Mikołaje'),
      (10, '14:00', 3, 'BBTS Bielsko-Biała Kibice', 'Furioso'),
      (11, '14:30', 1, 'BBTS Bielsko-Biała Kibice', 'Jacy Tacy'),
      (11, '14:30', 2, 'Orawiacy i Górale', 'Premet Zelina Jurków'),
      (11, '14:30', 3, 'Holni', 'Devils Volley'),
      (12, '15:00', 1, 'Torpeda', 'Premet Zelina Jurków'),
      (12, '15:00', 2, 'Orawa Team', 'Furioso'),
      (12, '15:00', 3, 'Srebrne Mikołaje', 'Devils Volley'),
      (13, '15:30', 1, 'Orawiacy i Górale', 'Jacy Tacy'),
      (13, '15:30', 2, 'Torpeda', 'Furioso'),
      (13, '15:30', 3, 'BBTS Bielsko-Biała Kibice', 'Srebrne Mikołaje'),
      (14, '16:00', 1, 'BBTS Bielsko-Biała Kibice', 'Premet Zelina Jurków'),
      (14, '16:00', 2, 'Orawa Team', 'Devils Volley'),
      (14, '16:00', 3, 'Orawiacy i Górale', 'Holni'),
      (15, '16:30', 1, 'Srebrne Mikołaje', 'Jacy Tacy'),
      (15, '16:30', 2, 'Orawa Team', 'Premet Zelina Jurków'),
      (15, '16:30', 3, 'Holni', 'Furioso')
    ) AS x(kolejka, godzina, boisko, a, b)
    ORDER BY kolejka, boisko
  LOOP
    nr := nr + 1;
    INSERT INTO turniej_mecze (turniej_id, numer, faza, kolejka, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at)
    VALUES (t, nr, 'liga', r.kolejka,
            (SELECT id FROM turniej_druzyny WHERE turniej_id = t AND nazwa = r.a),
            (SELECT id FROM turniej_druzyny WHERE turniej_id = t AND nazwa = r.b),
            areny[r.boisko],
            (dzien + r.godzina::time) AT TIME ZONE 'Europe/Warsaw');
  END LOOP;

  -- Literówka w nazwie drużyny dałaby mecz z pustą stroną: lepiej przerwać.
  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = t AND (druzyna_a_id IS NULL OR druzyna_b_id IS NULL)) THEN
    RAISE EXCEPTION 'Rozkład ma nazwę drużyny spoza listy: sprawdź pisownię w VALUES.';
  END IF;

  -- Każdy z każdym dokładnie raz: 45 różnych par, 9 meczów na drużynę.
  IF (SELECT count(DISTINCT LEAST(druzyna_a_id::text, druzyna_b_id::text) || GREATEST(druzyna_a_id::text, druzyna_b_id::text))
        FROM turniej_mecze WHERE turniej_id = t) <> 45 THEN
    RAISE EXCEPTION 'Rozkład nie jest „każdy z każdym”: para powtórzona albo brakująca.';
  END IF;

  INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa) VALUES
    (t, (dzien + time '09:15') AT TIME ZONE 'Europe/Warsaw', (dzien + time '09:30') AT TIME ZONE 'Europe/Warsaw', 'Przerwa'),
    (t, (dzien + time '12:30') AT TIME ZONE 'Europe/Warsaw', (dzien + time '13:00') AT TIME ZONE 'Europe/Warsaw', 'Przerwa');
END $$;


-- ── Raport: terminarz i przerwy drużyn ──────────────────────────────────────
SELECT 'https://bojo.pl/turnieje/' || id AS strona,
       'https://bojo.pl/turnieje/' || id || '/panel' AS panel,
       'https://bojo.pl/turnieje/' || id || '/ekran' AS tablica_na_hale,
       (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id) AS meczow,
       (SELECT to_char(max(zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI')
          FROM turniej_mecze m WHERE m.turniej_id = t.id) AS ostatni_mecz_o
  FROM turnieje t WHERE id = md5('bojo-mikolajkowy-lipnica-2026')::uuid;

-- Kontrola rozkładu: każda drużyna 9 meczów, odstępy między jej meczami
-- (w minutach od startu do startu; 30 = grała w dwóch kolejkach z rzędu).
WITH m AS (
  SELECT mm.zaplanowany_at, x.druzyna
    FROM turniej_mecze mm
    CROSS JOIN LATERAL (VALUES (mm.druzyna_a_id), (mm.druzyna_b_id)) x(druzyna)
   WHERE mm.turniej_id = md5('bojo-mikolajkowy-lipnica-2026')::uuid
), r AS (
  SELECT druzyna, zaplanowany_at,
         zaplanowany_at - lag(zaplanowany_at) OVER (PARTITION BY druzyna ORDER BY zaplanowany_at) AS odstep
    FROM m
)
SELECT dr.nazwa,
       count(*)                                                          AS meczow,
       to_char(min(r.zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS pierwszy,
       to_char(max(r.zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS ostatni,
       extract(epoch FROM min(r.odstep)) / 60                            AS min_odstep_min,
       extract(epoch FROM max(r.odstep)) / 60                            AS max_odstep_min
  FROM r JOIN turniej_druzyny dr ON dr.id = r.druzyna
 GROUP BY dr.nazwa, dr.rozstawienie
 ORDER BY dr.rozstawienie;


-- ============================================================
-- POPRAWKA ZASAD (2026-12-06) dla turnieju JUŻ założonego na produkcji.
-- Uruchom SAM ten blok (zaznacz go w SQL Editorze), nie cały plik: zmienia
-- wyłącznie zasady i regulamin, drużyny, zawodnicy i terminarz zostają.
-- To samo da się wyklikać: Panel → Zasady gry (liczba setów 2, „Grane
-- wszystkie sety”, 3/1 pkt); regulamin wtedy trzeba poprawić osobno.
-- ============================================================
-- UPDATE turnieje SET
--   liczba_setow      = 2,
--   wszystkie_sety    = true,
--   set_do_punktow    = 15,
--   punkty_za_wygrana = 3,
--   punkty_za_remis   = 1,
--   wpisowe_bez_kwoty = true,   -- migracja 204: „Wpisowe od drużyny” bez ceny
--   regulamin = 'Mecz to zawsze dwa sety do 15 punktów z przewagą dwóch punktów, bez trzeciego seta. '
--     || 'Punktacja: wygrana 2:0 to 3 punkty, remis 1:1 to 1 punkt, porażka 0:2 to 0 punktów. '
--     || 'O kolejności przy równych punktach decyduje bilans setów, potem bilans małych punktów. '
--     || 'Drużyny grają w składzie mieszanym.'
-- WHERE id = md5('bojo-mikolajkowy-lipnica-2026')::uuid
-- RETURNING nazwa, liczba_setow, wszystkie_sety, punkty_za_wygrana, punkty_za_remis, wpisowe_bez_kwoty;
