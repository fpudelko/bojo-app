-- ============================================================
-- Bojo — III Mikołajkowy Turniej Siatkówki MIX, Lipnica Wielka, 19.12.2026
-- ============================================================
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej na
-- produkcji. Wklej całość w Supabase → SQL Editor i uruchom.
--
-- ŹRÓDŁO: wydarzenie na Facebooku (organizator Paweł Kaleta)
--   https://www.facebook.com/events/1155531493492675/
--   plakat: 10 drużyn, 45 meczów, start 8:30, SP nr 2 w Lipnicy Wielkiej;
--   FB: sobota 19.12.2026, 9:00, system każdy z każdym, „9h emocji”.
--   Zasady meczu: do 2 wygranych setów, set do 15 z przewagą (bez remisów;
--   przy 1:1 trzeci set). Decyzja 2026-12-02.
--
-- CO POWSTAJE
--   • turniej `liga` (każdy z każdym), siatkówka, „Tylko z linku” (`na_link`)
--     dopóki Paweł nie potwierdzi; potem Ustawienia → Widoczność → Publiczny,
--   • 10 drużyn z plakatu, przyjęte, BEZ zawodników: składy dopisują
--     kapitanowie z linku kapitana (Edytuj → Drużyny → „Linki dla kapitanów”),
--   • 45 meczów z godzinami. Kolejność: karuzela jak `meczeKazdyZKazdym()`
--     (9 kolejek po 5 meczów), potem ułożenie tak, żeby żadna drużyna nie grała
--     dwóch meczów pod rząd (to samo robi od 2026-12-02 `ulozHarmonogram()`,
--     więc „Wygeneruj od nowa” w panelu da równie dobry terminarz). Raport na
--     końcu pokazuje najkrótszą przerwę każdej drużyny.
--   • organizator: j4n.brz0@gmail.com, współorganizator: franekks@gmail.com.
--     Po założeniu konta przez Pawła: Ustawienia → „Przekaż organizację”
--     (migracja 183) albo dopisanie go jako współorganizatora po e-mailu (178).
--
-- PUNKTACJA (do potwierdzenia z Pawłem, ustaw w `mik_ustawienia` niżej):
--   wygrana 3 pkt, porażka 0, remisów nie ma. Bojo nie rozróżnia dziś 2:0
--   od 2:1 w punktach; przy równych punktach decydują sety, potem małe punkty.
--   Czas: 45 meczów × 12 min = 9 h na jednym boisku zakłada krótkie mecze;
--   trzecie sety wydłużą dzień, w razie czego „Przesuń terminarz” w panelu.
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
  time '09:00'                                       AS pierwszy_mecz,   -- plakat: 8:30 (otwarcie?), FB: 9:00
  1                                                  AS liczba_boisk,    -- 45 × 12 min = 9 h na jednym boisku
  10                                                 AS czas_meczu_min,  -- 2 sety do 15
  2                                                  AS przerwa_min,
  3                                                  AS liczba_setow,    -- najwyżej 3…
  false                                              AS wszystkie_sety,  -- …do 2 wygranych, bez remisu
  15                                                 AS set_do_punktow,
  3                                                  AS pkt_za_wygrana,
  1                                                  AS pkt_za_remis,    -- remisu nie ma; wartość domyślna
  'na_link'::text                                    AS widocznosc;      -- 'publiczny' po zgodzie Pawła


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
  n         int;
  kar       int[];
  k         int; i int; a int; b int;
  start_at  timestamptz;
  slot      interval;
  ostatnie  uuid[] := '{}';
  wybrany   record;
  nr        int := 0;
BEGIN
  SELECT * INTO u FROM mik_ustawienia;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    czas_meczu_min, przerwa_min, punkty_za_wygrana, punkty_za_remis,
    karne_przy_remisie, mecz_w_polowach, wpisowe_grosz, wymaga_akceptacji,
    liczba_setow, wszystkie_sety, set_do_punktow,
    opis, regulamin
  ) VALUES (
    t, v_org, u.nazwa, 'siatkówka', 'liga', 'zamkniete_zapisy', u.widocznosc,
    u.miejsce_nazwa, u.miasto, u.dzien, u.pierwszy_mecz,
    10, 6, 14, 6,
    u.czas_meczu_min, u.przerwa_min, u.pkt_za_wygrana, u.pkt_za_remis,
    false, false, 0, true,
    u.liczba_setow, u.wszystkie_sety, u.set_do_punktow,
    'Trzecia edycja mikołajkowego turnieju siatkówki mieszanej w Lipnicy Wielkiej. '
      || '10 drużyn z Orawy, Podhala, powiatu suskiego, brzeskiego i z Podbeskidzia, '
      || 'system każdy z każdym, 45 meczów. Gramy i pomagamy: wspieramy budowę nowego '
      || 'boiska do siatkówki plażowej. Puchary i piłki dla miejsc 1-3, dyplomy dla każdej drużyny.',
    'Mecz gra się do 2 wygranych setów, set do 15 punktów z przewagą dwóch punktów. '
      || 'Przy stanie 1:1 decyduje trzeci set. '
      || 'Punktacja: 3 punkty za wygraną, 0 za porażkę. '
      || 'O kolejności przy równych punktach decyduje bilans setów, potem bilans małych punktów. '
      || 'Drużyny grają w składzie mieszanym.'
  );

  INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami)
  SELECT t, v_wspolorg, true, true, true WHERE v_wspolorg IS NOT NULL
  ON CONFLICT (turniej_id, user_id) DO NOTHING;

  -- Boiska: jedno zakłada wyzwalacz (146), resztę dokładamy.
  FOR i IN 2 .. u.liczba_boisk LOOP
    INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (t, 'Boisko ' || i, i);
  END LOOP;
  SELECT array_agg(id ORDER BY kolejnosc) INTO areny FROM turniej_areny WHERE turniej_id = t;

  FOR i IN 1 .. array_length(nazwy, 1) LOOP
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
    VALUES (t, nazwy[i], 'przyjeta', i, true, now())
    RETURNING id INTO v_druzyna;
    d := d || v_druzyna;
  END LOOP;

  -- 1) Pary: karuzela, ta sama co `meczeKazdyZKazdym()` (lib/turniejFormat.ts).
  CREATE TEMP TABLE IF NOT EXISTS mik_pary (kolejka int, poz int, a uuid, b uuid, uzyta boolean DEFAULT false);
  TRUNCATE mik_pary;
  n := array_length(d, 1);                       -- 10, parzyste: bez pauzy
  kar := ARRAY(SELECT generate_series(1, n));
  FOR k IN 1 .. n - 1 LOOP
    FOR i IN 1 .. n / 2 LOOP
      a := kar[i]; b := kar[n + 1 - i];
      INSERT INTO mik_pary (kolejka, poz, a, b)
      VALUES (k, i, CASE WHEN k % 2 = 1 THEN d[a] ELSE d[b] END,
                    CASE WHEN k % 2 = 1 THEN d[b] ELSE d[a] END);
    END LOOP;
    kar := ARRAY[kar[1], kar[n]] || kar[2 : n - 1];
  END LOOP;

  -- 2) Kolejność: zawsze najwcześniejsza kolejka, ale bez drużyny, która grała
  --    w ostatnich `liczba_boisk` meczach (czyli ani równolegle, ani pod rząd).
  --    Gdy się nie da, bierzemy pierwszy wolny (raport niżej to pokaże).
  start_at := (u.dzien + u.pierwszy_mecz) AT TIME ZONE 'Europe/Warsaw';
  slot := make_interval(mins => u.czas_meczu_min + u.przerwa_min);
  WHILE EXISTS (SELECT 1 FROM mik_pary WHERE NOT uzyta) LOOP
    SELECT * INTO wybrany FROM mik_pary p
     WHERE NOT p.uzyta
     ORDER BY (p.a = ANY (ostatnie) OR p.b = ANY (ostatnie)), p.kolejka, p.poz
     LIMIT 1;
    UPDATE mik_pary SET uzyta = true WHERE kolejka = wybrany.kolejka AND poz = wybrany.poz;

    INSERT INTO turniej_mecze (turniej_id, numer, faza, kolejka, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at)
    VALUES (t, nr + 1, 'liga', wybrany.kolejka, wybrany.a, wybrany.b,
            areny[(nr % u.liczba_boisk) + 1],
            start_at + slot * (nr / u.liczba_boisk));

    ostatnie := (ARRAY[wybrany.a, wybrany.b] || ostatnie)[1 : 2 * u.liczba_boisk];
    nr := nr + 1;
  END LOOP;
END $$;


-- ── Raport: terminarz i przerwy drużyn ──────────────────────────────────────
SELECT 'https://bojo.pl/turnieje/' || id AS strona,
       'https://bojo.pl/turnieje/' || id || '/panel' AS panel,
       'https://bojo.pl/turnieje/' || id || '/ekran' AS tablica_na_hale,
       (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id) AS meczow,
       (SELECT to_char(max(zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI')
          FROM turniej_mecze m WHERE m.turniej_id = t.id) AS ostatni_mecz_o
  FROM turnieje t WHERE id = md5('bojo-mikolajkowy-lipnica-2026')::uuid;

-- Najkrótsza przerwa między meczami każdej drużyny (w minutach od startu do
-- startu; równa długości slotu = grała pod rząd) i ile ma meczów.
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
