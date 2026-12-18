-- ============================================================================
-- turniej_firm_puchar_wojta_suchy_las.sql
-- XXV Turniej Firm o Puchar Wójta Gminy Suchy Las (Red Box).
-- Piątek 9.01.2027, GOS Hala Sportowa (obiekt bojo.pl/boisko/gos-hala-sportowa-c9c27496eb98).
-- 24 drużyny, 4 grupy po 6, start 7:30, finał 21:15, jedno boisko.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej.
-- URUCHOMIENIE: Supabase → SQL Editor (dev albo produkcja), całość naraz.
-- ŹRÓDŁO: terminarz od organizatora wklejony przez właściciela 2026-12-18,
-- data i obiekt od właściciela tego samego dnia.
-- Terminarz przepisany 1:1, NIE generowany: organizator rozesłał tę
-- kolejność drużynom. NIE klikaj w panelu „Wygeneruj od nowa”.
--
--   Grupa A  07:30–10:30  15 meczów
--   Grupa B  10:30–13:30  15 meczów
--   Grupa C  13:30–16:30  15 meczów
--   Grupa D  16:30–19:30  15 meczów
--   Ćwierćfinały 19:30, 19:45, 20:00, 20:15 (1A–2B, 1B–2A, 1C–2D, 1D–2C)
--   Półfinały 20:30 (zw. ĆF1 – zw. ĆF4), 20:45 (zw. ĆF3 – zw. ĆF2)
--   Mecz o 3. miejsce 21:00, finał 21:15
--
-- Poprawki pisowni względem terminarza: „KKS KONIN” (12:30) to KKF Konin,
-- „WÓZKI WWIDŁOWE” to Wózki Widłowe, „INF ELITE – FOBAS” / „INF ELITE FOBAS”
-- to jedna drużyna Infelite-Fobas.
--
-- JAK DZIAŁA FAZA PUCHAROWA. Ćwierćfinały nie mają drużyn, tylko miejsca
-- z grup (175): gdy rozstrzygnie się ostatni mecz grupy, `wypelnij_z_grupy()`
-- sama wpisuje 1. i 2. miejsce. Półfinały biorą zwycięzców ćwierćfinałów,
-- mecz o 3. miejsce przegranych półfinałów (146). Remis w fazie pucharowej:
-- karne (`karne_przy_remisie`).
--
-- ZAŁOŻENIA (terminarz ich nie podaje, do poprawienia w Edytuj):
--   • mecz w grupie co 12 min: 10 min gry + 2 min przerwy (założenie),
--   • gra 4+1 (5 w polu z bramkarzem), skład 5-12 osób,
--   • wpisowe 0 (strona pokaże „Bez wpisowego”); gdy jest, ale bez kwoty
--     publicznie: v_wpisowe_bez_kwoty := true.
--
-- FAZA PUCHAROWA: mecze po 12 min (od właściciela), co 15 min. Zapisane
-- w `turniej_mecze.czas_gry_min` (201), bo turniej ma jeden czas dla grup.
--
-- OKŁADKA: logo Red Box, plik w repo
-- `frontend/public/materialy/turnieje/red-box-suchy-las.jpg`, czyli adres
-- serwowany przez samą aplikację (działa dopiero po deployu z tym plikiem).
-- Podmiana w panelu: Wygląd → Okładka.
--
-- MIEJSCE: obiekt z katalogu (`field_id`), szukany po końcówce sluga, czyli
-- pierwszych 12 znakach UUID (`slugBoiska()`). Nazwa, adres, współrzędne
-- i miasto przepisane z obiektu, tak jak robi to kreator turnieju.
--
-- PONOWNE URUCHOMIENIE: stały identyfikator, więc adres się nie zmienia;
-- drugi przebieg kasuje turniej i stawia od nowa. ODMAWIA, gdy jakiś mecz
-- już się zaczął albo w drużynie jest zawodnik z kontem.
--
-- WYMAGA: migracji 175 (miejsca z grup), 201 (tryb meczów, czas meczu), 204 (wpisowe
-- bez kwoty) i konta organizatora w auth.users (niżej).
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_data               date := '2027-01-09';
  v_obiekt_slug        text := 'c9c27496eb98';  -- końcówka adresu /boisko/…
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'publiczny';     -- albo 'na_link'
  v_czas_meczu         int  := 10;
  v_przerwa            int  := 2;
  v_czas_pucharu       int  := 12;
  v_okladka            text := '/materialy/turnieje/red-box-suchy-las.jpg';
  v_wpisowe_bez_kwoty  boolean := false;
  -- ──────────────────────────────────────────────────────────────────────────
  v_turniej uuid := md5('bojo-turniej-firm-puchar-wojta-suchy-las-xxv')::uuid;
  v_org     uuid;
  v_arena   uuid;
  v_pole    fields%ROWTYPE;
  v_g       jsonb := '{}'::jsonb;   -- nazwa grupy → id
  v_d       jsonb := '{}'::jsonb;   -- skrót → id drużyny
  v_m       jsonb := '{}'::jsonb;   -- skrót meczu pucharowego → id
  v_numer   int := 0;
  v_id      uuid;
  r         record;
  i         int;
BEGIN
  SELECT * INTO v_pole FROM fields
   WHERE id BETWEEN (substr(v_obiekt_slug, 1, 8) || '-' || substr(v_obiekt_slug, 9, 4) || '-0000-0000-000000000000')::uuid
                AND (substr(v_obiekt_slug, 1, 8) || '-' || substr(v_obiekt_slug, 9, 4) || '-ffff-ffff-ffffffffffff')::uuid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brak obiektu o adresie kończącym się na % w tej bazie.', v_obiekt_slug;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turniej_mecze' AND column_name = 'zrodlo_a_grupa_id') THEN
    RAISE EXCEPTION 'Brak kolumny turniej_mecze.zrodlo_a_grupa_id: uruchom migrację 175.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turnieje' AND column_name = 'wpisowe_bez_kwoty') THEN
    RAISE EXCEPTION 'Brak kolumny turnieje.wpisowe_bez_kwoty: uruchom migrację 204.';
  END IF;

  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users: zaloguj się raz do Bojo i uruchom ponownie.', v_email_organizatora;
  END IF;

  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej AND status <> 'zaplanowany') THEN
    RAISE EXCEPTION 'Turniej już się toczy (są rozpoczęte mecze). Skrypt niczego nie skasuje.';
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_zawodnicy WHERE turniej_id = v_turniej AND user_id IS NOT NULL) THEN
    RAISE EXCEPTION 'W drużynach są już zawodnicy z kontami. Zmiany rób w panelu.';
  END IF;
  DELETE FROM turnieje WHERE id = v_turniej;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    field_id, miejsce_nazwa, miejsce_adres, lat, lng, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, czas_meczu_min, przerwa_min,
    punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, wpisowe_bez_kwoty, wymaga_akceptacji, tryb_meczow, okladka_url, opis
  ) VALUES (
    v_turniej, v_org,
    'XXV Turniej Firm o Puchar Wójta Gminy Suchy Las',
    'piłka nożna', 'grupy_puchar', 'zamkniete_zapisy', v_widocznosc,
    v_pole.id, v_pole.name, v_pole.address, v_pole.lat, v_pole.lng,
    coalesce(v_pole.city, 'Suchy Las'), v_data, '07:30',
    24, 5, 12, 5,
    4, 2, v_czas_meczu, v_przerwa,
    3, 1, true,
    0, v_wpisowe_bez_kwoty, true, 'reczny', v_okladka,
    E'Dwudziesta piąta edycja Turnieju Firm o Puchar Wójta Gminy Suchy Las (Red Box). '
    '24 drużyny w czterech grupach po sześć, każdy z każdym:\n'
    '• Grupa A: 7:30-10:30\n'
    '• Grupa B: 10:30-13:30\n'
    '• Grupa C: 13:30-16:30\n'
    '• Grupa D: 16:30-19:30\n\n'
    'Dwie pierwsze drużyny z każdej grupy grają w ćwierćfinałach:\n'
    '• 19:30 zwycięzca A z 2. miejscem B\n'
    '• 19:45 zwycięzca B z 2. miejscem A\n'
    '• 20:00 zwycięzca C z 2. miejscem D\n'
    '• 20:15 zwycięzca D z 2. miejscem C\n\n'
    'Półfinały o 20:30 i 20:45, mecz o 3. miejsce o 21:00, finał o 21:15. '
    'Mecze w fazie pucharowej trwają 12 minut.'
  );

  -- Boisko: jedno, zakłada je wyzwalacz `utworz_domyslna_arene()` (146).
  SELECT id INTO v_arena FROM turniej_areny WHERE turniej_id = v_turniej ORDER BY kolejnosc LIMIT 1;
  IF v_arena IS NULL THEN
    INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (v_turniej, 'Boisko 1', 1) RETURNING id INTO v_arena;
  END IF;

  -- ── Grupy ────────────────────────────────────────────────────────────────
  FOR r IN SELECT * FROM (VALUES ('A'), ('B'), ('C'), ('D')) AS t(nazwa)
  LOOP
    INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (v_turniej, r.nazwa) RETURNING id INTO v_id;
    v_g := v_g || jsonb_build_object(r.nazwa, v_id);
  END LOOP;

  -- ── Drużyny: skrót, grupa, nazwa (kolejność z terminarza) ────────────────
  FOR r IN SELECT * FROM (VALUES
    ('AWO', 'A', 'Hotel AWO'),
    ('POM', 'A', 'POMAX Wózki Widłowe'),
    ('MAR', 'A', 'Marbud Energo'),
    ('CAR', 'A', 'Carpentiers'),
    ('CAN', 'A', 'Canvas Logistics'),
    ('UNI', 'A', 'Unilink Szamotuły'),

    ('HIB', 'B', 'Hibernus'),
    ('RKS', 'B', 'RKS 300 Junikowo'),
    ('KLO', 'B', 'Kłos Budzyń'),
    ('KKF', 'B', 'KKF Konin'),
    ('AGR', 'B', 'Agreen Trading'),
    ('ATE', 'B', 'ATE Wicher Strzyżewo'),

    ('STE', 'C', 'Ster'),
    ('SOK', 'C', 'Sokół Regiment Kościerzyn Wielki'),
    ('SKU', 'C', 'Skup Złomu Cichy'),
    ('SBG', 'C', 'SBG'),
    ('ORL', 'C', 'Orły bez Formy'),
    ('EKO', 'C', 'Eko Logi Szamotuły'),

    ('IMA', 'D', 'IMA Polska'),
    ('INF', 'D', 'Infelite-Fobas'),
    ('APP', 'D', 'AP Parzęczew'),
    ('WWB', 'D', 'Warsztat Wędliniarski Brzeziny'),
    ('KOR', 'D', 'Kormoran Święciechowa'),
    ('REB', 'D', 'Rebis Dom Wydawniczy')
  ) AS t(skrot, grupa, nazwa)
  LOOP
    i := (SELECT count(*) FROM turniej_druzyny WHERE grupa_id = (v_g ->> r.grupa)::uuid) + 1;
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
    VALUES (v_turniej, r.nazwa, 'przyjeta', (v_g ->> r.grupa)::uuid, i, true, now())
    RETURNING id INTO v_id;
    v_d := v_d || jsonb_build_object(r.skrot, v_id);
  END LOOP;

  -- ── Faza grupowa: godzina, grupa, gospodarz, gość ────────────────────────
  FOR r IN SELECT * FROM (VALUES
    ('07:30', 'A', 'AWO', 'UNI'),
    ('07:42', 'A', 'POM', 'CAN'),
    ('07:54', 'A', 'MAR', 'CAR'),
    ('08:06', 'A', 'AWO', 'CAN'),
    ('08:18', 'A', 'UNI', 'CAR'),
    ('08:30', 'A', 'POM', 'MAR'),
    ('08:42', 'A', 'AWO', 'CAR'),
    ('08:54', 'A', 'CAN', 'MAR'),
    ('09:06', 'A', 'UNI', 'POM'),
    ('09:18', 'A', 'AWO', 'MAR'),
    ('09:30', 'A', 'CAR', 'POM'),
    ('09:42', 'A', 'CAN', 'UNI'),
    ('09:54', 'A', 'AWO', 'POM'),
    ('10:06', 'A', 'MAR', 'UNI'),
    ('10:18', 'A', 'CAR', 'CAN'),

    ('10:30', 'B', 'HIB', 'ATE'),
    ('10:42', 'B', 'RKS', 'AGR'),
    ('10:54', 'B', 'KLO', 'KKF'),
    ('11:06', 'B', 'HIB', 'AGR'),
    ('11:18', 'B', 'ATE', 'KKF'),
    ('11:30', 'B', 'RKS', 'KLO'),
    ('11:42', 'B', 'HIB', 'KKF'),
    ('11:54', 'B', 'AGR', 'KLO'),
    ('12:06', 'B', 'ATE', 'RKS'),
    ('12:18', 'B', 'HIB', 'KLO'),
    ('12:30', 'B', 'KKF', 'RKS'),
    ('12:42', 'B', 'AGR', 'ATE'),
    ('12:54', 'B', 'HIB', 'RKS'),
    ('13:06', 'B', 'KLO', 'ATE'),
    ('13:18', 'B', 'KKF', 'AGR'),

    ('13:30', 'C', 'STE', 'EKO'),
    ('13:42', 'C', 'SOK', 'ORL'),
    ('13:54', 'C', 'SKU', 'SBG'),
    ('14:06', 'C', 'STE', 'ORL'),
    ('14:18', 'C', 'EKO', 'SBG'),
    ('14:30', 'C', 'SOK', 'SKU'),
    ('14:42', 'C', 'STE', 'SBG'),
    ('14:54', 'C', 'ORL', 'SKU'),
    ('15:06', 'C', 'EKO', 'SOK'),
    ('15:18', 'C', 'STE', 'SKU'),
    ('15:30', 'C', 'SBG', 'SOK'),
    ('15:42', 'C', 'ORL', 'EKO'),
    ('15:54', 'C', 'STE', 'SOK'),
    ('16:06', 'C', 'SKU', 'EKO'),
    ('16:18', 'C', 'SBG', 'ORL'),

    ('16:30', 'D', 'IMA', 'REB'),
    ('16:42', 'D', 'INF', 'KOR'),
    ('16:54', 'D', 'APP', 'WWB'),
    ('17:06', 'D', 'IMA', 'KOR'),
    ('17:18', 'D', 'REB', 'WWB'),
    ('17:30', 'D', 'INF', 'APP'),
    ('17:42', 'D', 'IMA', 'WWB'),
    ('17:54', 'D', 'KOR', 'APP'),
    ('18:06', 'D', 'REB', 'INF'),
    ('18:18', 'D', 'IMA', 'APP'),
    ('18:30', 'D', 'WWB', 'INF'),
    ('18:42', 'D', 'KOR', 'REB'),
    ('18:54', 'D', 'IMA', 'INF'),
    ('19:06', 'D', 'APP', 'REB'),
    ('19:18', 'D', 'WWB', 'KOR')
  ) AS t(godz, grupa, a, b)
  LOOP
    v_numer := v_numer + 1;
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, grupa_id, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at
    ) VALUES (
      v_turniej, v_numer, 'grupa', (v_g ->> r.grupa)::uuid,
      (v_d ->> r.a)::uuid, (v_d ->> r.b)::uuid, v_arena,
      (v_data + r.godz::time) AT TIME ZONE 'Europe/Warsaw'
    );
  END LOOP;

  -- ── Ćwierćfinały: miejsca z grup ─────────────────────────────────────────
  FOR r IN SELECT * FROM (VALUES
    ('CF1', '19:30', 1, 'A', 1, 'B', 2),
    ('CF2', '19:45', 2, 'B', 1, 'A', 2),
    ('CF3', '20:00', 3, 'C', 1, 'D', 2),
    ('CF4', '20:15', 4, 'D', 1, 'C', 2)
  ) AS t(skrot, godz, poz, ga, ma, gb, mb)
  LOOP
    v_numer := v_numer + 1;
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, pozycja_w_drabince, arena_id, zaplanowany_at, czas_gry_min,
      zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
    ) VALUES (
      v_turniej, v_numer, 'cwierc', r.poz, v_arena,
      (v_data + r.godz::time) AT TIME ZONE 'Europe/Warsaw', v_czas_pucharu,
      (v_g ->> r.ga)::uuid, r.ma, (v_g ->> r.gb)::uuid, r.mb
    ) RETURNING id INTO v_id;
    v_m := v_m || jsonb_build_object(r.skrot, v_id);
  END LOOP;

  -- ── Półfinały, mecz o 3. miejsce, finał: z wyników meczów wcześniej ──────
  FOR r IN SELECT * FROM (VALUES
    ('PF1', '20:30', 'polfinal',    1, 'CF1', 'zwyciezca', 'CF4', 'zwyciezca'),
    ('PF2', '20:45', 'polfinal',    2, 'CF3', 'zwyciezca', 'CF2', 'zwyciezca'),
    ('O3',  '21:00', 'o_3_miejsce', 1, 'PF1', 'przegrany', 'PF2', 'przegrany'),
    ('FIN', '21:15', 'final',       1, 'PF1', 'zwyciezca', 'PF2', 'zwyciezca')
  ) AS t(skrot, godz, faza, poz, za, ta, zb, tb)
  LOOP
    v_numer := v_numer + 1;
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, pozycja_w_drabince, arena_id, zaplanowany_at, czas_gry_min,
      zrodlo_a_mecz_id, zrodlo_a_typ, zrodlo_b_mecz_id, zrodlo_b_typ
    ) VALUES (
      v_turniej, v_numer, r.faza, r.poz, v_arena,
      (v_data + r.godz::time) AT TIME ZONE 'Europe/Warsaw', v_czas_pucharu,
      (v_m ->> r.za)::uuid, r.ta, (v_m ->> r.zb)::uuid, r.tb
    ) RETURNING id INTO v_id;
    v_m := v_m || jsonb_build_object(r.skrot, v_id);
  END LOOP;

  -- ── Kontrola ─────────────────────────────────────────────────────────────
  IF v_numer <> 68 THEN
    RAISE EXCEPTION 'Oczekiwano 68 meczów, jest %.', v_numer;
  END IF;
  -- Każda drużyna gra z każdą ze swojej grupy dokładnie raz (5 meczów).
  IF EXISTS (
    SELECT 1 FROM turniej_druzyny d
     WHERE d.turniej_id = v_turniej
       AND (SELECT count(*) FROM turniej_mecze x
             WHERE x.grupa_id = d.grupa_id AND (x.druzyna_a_id = d.id OR x.druzyna_b_id = d.id)) <> 5
  ) THEN
    RAISE EXCEPTION 'Któraś drużyna nie ma 5 meczów w grupie.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_mecze x
      JOIN turniej_mecze y ON y.turniej_id = x.turniej_id AND y.id < x.id
       AND least(x.druzyna_a_id, x.druzyna_b_id) = least(y.druzyna_a_id, y.druzyna_b_id)
       AND greatest(x.druzyna_a_id, x.druzyna_b_id) = greatest(y.druzyna_a_id, y.druzyna_b_id)
     WHERE x.turniej_id = v_turniej AND x.druzyna_a_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Ta sama para gra dwa razy.';
  END IF;
  IF (SELECT count(DISTINCT zaplanowany_at) FROM turniej_mecze WHERE turniej_id = v_turniej) <> 68 THEN
    RAISE EXCEPTION 'Dwa mecze o tej samej godzinie: godziny nie zgadzają się z terminarzem.';
  END IF;

  RAISE NOTICE 'Gotowe: turniej %, 24 drużyny, 68 meczów, adres /turnieje/%', v_turniej, v_turniej;
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT coalesce('Grupa ' || g.nazwa, m.faza) AS etap,
       count(*) AS mecze,
       to_char(min(m.zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'YYYY-MM-DD HH24:MI') AS pierwszy,
       to_char(max(m.zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS ostatni,
       '/turnieje/' || m.turniej_id AS adres
  FROM turniej_mecze m LEFT JOIN turniej_grupy g ON g.id = m.grupa_id
 WHERE m.turniej_id = md5('bojo-turniej-firm-puchar-wojta-suchy-las-xxv')::uuid
 GROUP BY 1, m.turniej_id
 ORDER BY min(m.zaplanowany_at);
