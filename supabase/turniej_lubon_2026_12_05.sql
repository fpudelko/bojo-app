-- ============================================================================
-- turniej_lubon_2026_12_05.sql — „Dzieci grają dla dzieci – Gramy dla Amelii”
-- Hala LOSiR w Luboniu, sobota 5.12.2026, 22 drużyny, 3 boiska, gra 3+1.
-- ----------------------------------------------------------------------------
-- Terminarz przepisany 1:1 z „Harmonogram 05.12.2026 Luboń Mikołajkowy
-- turniej”, WERSJA FINALNA (organizator: KS MatchUp / Poma-Gramy). NIE
-- generowany: organizator rozesłał tę kolejność klubom, więc Bojo ma pokazać
-- dokładnie ją.
--
--   Tura 1 (T1) rozwojowa          8 drużyn  09:00–11:26  28 meczów po 11 min
--   Tura 2 (T2) średniozaawansowana 7 drużyn 11:56–13:44  21 meczów po 12 min
--   Tura 3 (T3) zaawansowana        7 drużyn 14:09–15:57  21 meczów po 12 min
--
-- Turniej BEZ WYNIKÓW (migracja 200): bez tabel, strzelców i podium.
-- Tryb meczów AUTOMATYCZNY: mecz rusza o swojej godzinie i kończy się po
-- czasie gry (pg_cron co minutę). Organizator przełącza go na ręczny
-- w Edytuj → Zasady gry, jeśli w dniu turnieju harmonogram się przesunie.
--
-- Tury to grupy turnieju o nazwach T1/T2/T3: znacznik w wierszu meczu „T1”,
-- pełna etykieta „Tura 1” (`nazwaGrupyPelna()`). Czas gry jest na KAŻDYM
-- meczu (`czas_gry_min`), bo tura 1 gra krócej niż turniej (12 min).
--
-- WYMAGA: migracji 200 i konta organizatora w auth.users (niżej).
-- URUCHOMIENIE: SQL Editor (dev albo produkcja), całość naraz.
-- PONOWNE URUCHOMIENIE: kasuje i stawia turniej od nowa (stały identyfikator,
-- więc adres się nie zmienia), ALE odmawia, gdy ktoś już dołączył do drużyny
-- albo rozegrano mecz — wtedy dane ludzi zginęłyby razem z turniejem.
--
-- Nazwy dwóch drużyn z Komornik są skrócone: „– zespół 1/2” → „– 1/2”
-- (limit 40 znaków w `turniej_druzyny.nazwa`, migracja 145).
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_tryb_meczow        text := 'automatyczny';   -- albo 'reczny'
  v_widocznosc         text := 'na_link';        -- albo 'publiczny'
  -- ──────────────────────────────────────────────────────────────────────────
  v_turniej uuid := md5('bojo-turniej-lubon-2026-12-05')::uuid;
  v_org     uuid;
  v_areny   uuid[];
  v_grupy   uuid[];
  v_d       jsonb := '{}'::jsonb;   -- skrót → id drużyny
  v_numer   int := 0;
  r         record;
  m         text[];
  i         int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turniej_mecze' AND column_name = 'czas_gry_min') THEN
    RAISE EXCEPTION 'Brak kolumny turniej_mecze.czas_gry_min — uruchom migrację 200.';
  END IF;

  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users — zaloguj się raz do Bojo i uruchom ponownie.', v_email_organizatora;
  END IF;

  -- Ponowne uruchomienie: tylko gdy nikt jeszcze nie dotknął turnieju.
  IF EXISTS (SELECT 1 FROM turniej_zawodnicy WHERE turniej_id = v_turniej) THEN
    RAISE EXCEPTION 'Turniej ma już zawodników — skrypt go nie skasuje. Zmiany wprowadź w panelu.';
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej AND status <> 'zaplanowany') THEN
    RAISE EXCEPTION 'W turnieju rozegrano już mecz — skrypt go nie skasuje.';
  END IF;
  DELETE FROM turnieje WHERE id = v_turniej;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, czas_meczu_min, przerwa_min, wpisowe_grosz, wymaga_akceptacji,
    bez_wynikow, tryb_meczow, mecz_w_polowach, opis
  ) VALUES (
    v_turniej, v_org, 'Dzieci grają dla dzieci – Gramy dla Amelii', 'piłka nożna', 'liga',
    'zamkniete_zapisy', v_widocznosc,
    'Hala LOSiR w Luboniu', 'Luboń', '2026-12-05', '09:00',
    22, 1, 12, 4,
    3, 12, 4, 0, true,
    true, v_tryb_meczow, false,
    E'Mikołajkowy turniej dzieci, gramy dla Amelii. Bez wyników: liczy się zabawa.\n\n'
    'Trzy tury, każda z własnymi drużynami:\n'
    '• Tura 1, rozwojowa: 9:00–11:26, przyjazd do 8:40. Mecze po 11 min.\n'
    '• Tura 2, średniozaawansowana: 11:56–13:44, przyjazd do 11:36. Mecze po 12 min.\n'
    '• Tura 3, zaawansowana: 14:09–15:57, przyjazd do 13:49. Mecze po 12 min.\n\n'
    'Gramy 3+1 na trzech boiskach, 4 minuty przerwy między meczami. Po każdej turze dekoracja.\n\n'
    'Organizator: Klub Sportowy MatchUp / Poma-Gramy, pomagramy@gmail.com, 502 037 796.'
  );

  -- Areny: „Boisko 1” zakłada wyzwalacz `utworz_domyslna_arene()` (146).
  INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES
    (v_turniej, 'Boisko 2', 2), (v_turniej, 'Boisko 3', 3)
  ON CONFLICT (turniej_id, nazwa) DO NOTHING;
  SELECT array_agg(id ORDER BY kolejnosc, nazwa) INTO v_areny FROM turniej_areny WHERE turniej_id = v_turniej;
  IF array_length(v_areny, 1) <> 3 THEN
    RAISE EXCEPTION 'Oczekiwano 3 boisk, jest %.', coalesce(array_length(v_areny, 1), 0);
  END IF;

  INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (v_turniej, 'T1'), (v_turniej, 'T2'), (v_turniej, 'T3');
  SELECT array_agg(id ORDER BY nazwa) INTO v_grupy FROM turniej_grupy WHERE turniej_id = v_turniej;

  -- ── Drużyny: skrót, tura, nazwa (kolejność = rozstawienie w turze) ────────
  FOR r IN SELECT * FROM (VALUES
    ('ANT', 1, 'Akademia Antares Zalasewo 2018/2019'),
    ('FCL', 1, 'FC Luboń'),
    ('A2B', 1, 'APR Poznań 2020 II'),
    ('OLI', 1, 'Olimpia Plewiska 2019'),
    ('LAD', 1, 'APR Ladies'),
    ('LCH', 1, 'Lech Future Luboń'),
    ('A2A', 1, 'APR Poznań 2020 I'),
    ('ORL', 1, 'UKS Orlik Mosina 2019'),

    ('WSR', 2, 'APR Lampart Wilda 2018 – średni'),
    ('WIL', 2, 'Wilki Dąbrówka 2018'),
    ('CH1', 2, 'Champion Rokietnica I 2018'),
    ('KO2', 2, 'LKS Wielkopolska Komorniki 2019 – 2'),
    ('CH2', 2, 'Champion Rokietnica II'),
    ('LID', 2, 'Lider Swarzędz 2018'),
    ('LP2', 2, 'APR Lampart Poznań II 2019'),

    ('WMO', 3, 'APR Lampart Wilda 2018 – mocny'),
    ('WAR', 3, 'Warta Poznań 2018'),
    ('GRO', 3, 'AP Grom Plewiska'),
    ('STA', 3, 'Stal Pleszew 2018'),
    ('ROG', 3, 'KS Rogoźno'),
    ('KO1', 3, 'LKS Wielkopolska Komorniki 2019 – 1'),
    ('LP1', 3, 'APR Lampart Poznań I 2019')
  ) AS t(skrot, tura, nazwa)
  LOOP
    i := (SELECT count(*) FROM turniej_druzyny WHERE grupa_id = v_grupy[r.tura]) + 1;
    WITH nowa AS (
      INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
      VALUES (v_turniej, r.nazwa, 'przyjeta', v_grupy[r.tura], i, true, now())
      RETURNING id
    )
    SELECT v_d || jsonb_build_object(r.skrot, id) INTO v_d FROM nowa;
  END LOOP;

  -- ── Terminarz: godzina, tura, czas gry, Boisko 1, Boisko 2, Boisko 3 ──────
  -- Pusty skrót = wolne boisko w tym slocie (tura 1, 10:00 i 10:30).
  FOR r IN SELECT * FROM (VALUES
    -- Tura 1, 11 min
    ('09:00', 1, 11, 'ANT-FCL', 'A2B-OLI', 'LAD-LCH'),
    ('09:15', 1, 11, 'A2A-ORL', 'LCH-OLI', 'A2B-LAD'),
    ('09:30', 1, 11, 'ANT-A2A', 'A2B-FCL', 'LAD-ORL'),
    ('09:45', 1, 11, 'ANT-ORL', 'OLI-FCL', 'A2A-LCH'),
    ('10:00', 1, 11, 'A2B-LCH', 'LAD-FCL', ''),
    ('10:15', 1, 11, 'ANT-A2B', 'A2A-LAD', 'OLI-ORL'),
    ('10:30', 1, 11, 'LAD-OLI', 'LCH-FCL', ''),
    ('10:45', 1, 11, 'ANT-LCH', 'A2B-ORL', 'A2A-FCL'),
    ('11:00', 1, 11, 'ANT-LAD', 'A2A-OLI', 'ORL-FCL'),
    ('11:15', 1, 11, 'ANT-OLI', 'LCH-ORL', 'A2A-A2B'),
    -- Tura 2, 12 min
    ('11:56', 2, 12, 'WSR-WIL', 'CH1-KO2', 'CH2-LID'),
    ('12:12', 2, 12, 'LP2-WIL', 'WSR-LID', 'CH1-CH2'),
    ('12:28', 2, 12, 'LP2-KO2', 'LID-WIL', 'WSR-CH1'),
    ('12:44', 2, 12, 'LP2-LID', 'CH2-KO2', 'CH1-WIL'),
    ('13:00', 2, 12, 'LP2-CH2', 'CH1-LID', 'WSR-KO2'),
    ('13:16', 2, 12, 'LP2-CH1', 'WSR-CH2', 'KO2-WIL'),
    ('13:32', 2, 12, 'LP2-WSR', 'CH2-WIL', 'LID-KO2'),
    -- Tura 3, 12 min
    ('14:09', 3, 12, 'WMO-WAR', 'GRO-STA', 'ROG-KO1'),
    ('14:25', 3, 12, 'LP1-WAR', 'WMO-KO1', 'GRO-ROG'),
    ('14:41', 3, 12, 'LP1-STA', 'KO1-WAR', 'WMO-GRO'),
    ('14:57', 3, 12, 'LP1-KO1', 'ROG-STA', 'GRO-WAR'),
    ('15:13', 3, 12, 'LP1-ROG', 'GRO-KO1', 'WMO-STA'),
    ('15:29', 3, 12, 'LP1-GRO', 'WMO-ROG', 'STA-WAR'),
    ('15:45', 3, 12, 'LP1-WMO', 'ROG-WAR', 'KO1-STA')
  ) AS t(godz, tura, minut, b1, b2, b3)
  LOOP
    m := ARRAY[r.b1, r.b2, r.b3];
    FOR i IN 1..3 LOOP
      CONTINUE WHEN m[i] = '';
      v_numer := v_numer + 1;
      INSERT INTO turniej_mecze (
        turniej_id, numer, faza, grupa_id, kolejka, druzyna_a_id, druzyna_b_id,
        arena_id, zaplanowany_at, czas_gry_min
      ) VALUES (
        v_turniej, v_numer, 'grupa', v_grupy[r.tura], v_numer,
        (v_d ->> split_part(m[i], '-', 1))::uuid,
        (v_d ->> split_part(m[i], '-', 2))::uuid,
        v_areny[i],
        ('2026-12-05 ' || r.godz)::timestamp AT TIME ZONE 'Europe/Warsaw',
        r.minut
      );
    END LOOP;
  END LOOP;

  -- ── Przerwy (176): przyjazd i dekoracje ───────────────────────────────────
  INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa, opis) VALUES
    (v_turniej, '2026-12-05 08:40'::timestamp AT TIME ZONE 'Europe/Warsaw', '2026-12-05 09:00'::timestamp AT TIME ZONE 'Europe/Warsaw',
     'Przyjazd tury 1', 'Drużyny tury 1 (rozwojowej) są na hali do 8:40.'),
    (v_turniej, '2026-12-05 11:26'::timestamp AT TIME ZONE 'Europe/Warsaw', '2026-12-05 11:56'::timestamp AT TIME ZONE 'Europe/Warsaw',
     'Dekoracja tury 1', 'Dekoracja i reorganizacja. Drużyny tury 2 są na hali do 11:36.'),
    (v_turniej, '2026-12-05 13:44'::timestamp AT TIME ZONE 'Europe/Warsaw', '2026-12-05 14:09'::timestamp AT TIME ZONE 'Europe/Warsaw',
     'Dekoracja tury 2', 'Dekoracja i reorganizacja. Drużyny tury 3 są na hali do 13:49.'),
    (v_turniej, '2026-12-05 15:57'::timestamp AT TIME ZONE 'Europe/Warsaw', '2026-12-05 16:22'::timestamp AT TIME ZONE 'Europe/Warsaw',
     'Dekoracja tury 3', 'Dekoracja i zakończenie wydarzenia.');

  -- ── Kontrola: każda drużyna gra z każdą ze swojej tury dokładnie raz ──────
  IF v_numer <> 70 THEN
    RAISE EXCEPTION 'Oczekiwano 70 meczów, jest %.', v_numer;
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_druzyny d
     WHERE d.turniej_id = v_turniej
       AND (SELECT count(*) FROM turniej_mecze x WHERE x.druzyna_a_id = d.id OR x.druzyna_b_id = d.id)
           <> (SELECT count(*) - 1 FROM turniej_druzyny y WHERE y.grupa_id = d.grupa_id)
  ) THEN
    RAISE EXCEPTION 'Któraś drużyna nie gra z każdą ze swojej tury.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_mecze x
      JOIN turniej_mecze y ON y.turniej_id = x.turniej_id AND y.id < x.id
       AND least(x.druzyna_a_id, x.druzyna_b_id) = least(y.druzyna_a_id, y.druzyna_b_id)
       AND greatest(x.druzyna_a_id, x.druzyna_b_id) = greatest(y.druzyna_a_id, y.druzyna_b_id)
     WHERE x.turniej_id = v_turniej
  ) THEN
    RAISE EXCEPTION 'Ta sama para gra dwa razy.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_mecze x
      JOIN turniej_mecze y ON y.turniej_id = x.turniej_id AND y.id <> x.id AND y.zaplanowany_at = x.zaplanowany_at
       AND (y.druzyna_a_id IN (x.druzyna_a_id, x.druzyna_b_id) OR y.druzyna_b_id IN (x.druzyna_a_id, x.druzyna_b_id))
     WHERE x.turniej_id = v_turniej
  ) THEN
    RAISE EXCEPTION 'Drużyna gra dwa mecze o tej samej godzinie.';
  END IF;

  RAISE NOTICE 'Gotowe: turniej %, 22 drużyny, 70 meczów, adres /turnieje/%', v_turniej, v_turniej;
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT g.nazwa AS tura,
       count(*) AS mecze,
       to_char(min(m.zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS pierwszy,
       to_char(max(m.zaplanowany_at + make_interval(mins => m.czas_gry_min)) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS koniec,
       '/turnieje/' || m.turniej_id AS adres
  FROM turniej_mecze m JOIN turniej_grupy g ON g.id = m.grupa_id
 WHERE m.turniej_id = md5('bojo-turniej-lubon-2026-12-05')::uuid
 GROUP BY g.nazwa, m.turniej_id
 ORDER BY g.nazwa;
