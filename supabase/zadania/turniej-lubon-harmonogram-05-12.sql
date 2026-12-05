-- ============================================================================
-- turniej-lubon-harmonogram-05-12.sql — „Gramy dla Amelii”, WERSJA ZAKTUALIZOWANA
-- ----------------------------------------------------------------------------
-- Organizator rozesłał w dniu turnieju (5.12.2026) nowy harmonogram:
--   - FC Luboń przechodzi z tury 1 do tury 2,
--   - Tura 1: 7 drużyn, 09:00–10:48, mecze po 12 min (było 8 drużyn po 11 min),
--   - Tura 2: 8 drużyn, 11:18–13:44, mecze po 11 min, dwa wolne boiska,
--   - Tura 3: te same pary, 14:14–16:02 (przesunięcie o 5 min),
--   - przerwy/dekoracje: 10:48–11:18, 13:44–14:14, 16:02–16:27.
--
-- Skrypt `supabase/turniej_lubon_2026_12_05.sql` stawia turniej OD NOWA i odmawia,
-- gdy turniej już się toczy. Ten poprawia go W MIEJSCU:
--   - drużyny zostają (te same id, zawodnicy i konta zostają przypięci),
--   - mecz tej samej pary zostaje tym samym wierszem (zdarzenia zostają przy nim),
--     zmienia się godzina, boisko, tura, czas gry i numer,
--   - 7 par „FC Luboń – drużyna tury 1” znika (już nie grają ze sobą),
--     dochodzi 7 par „FC Luboń – drużyna tury 2”,
--   - w trybie automatycznym: mecz, którego nowa godzina jest jeszcze przed
--     nami, wraca do „zaplanowany”; resztę ustawia od razu
--     `przestaw_mecze_automatyczne()` (to samo, co robi cron co minutę).
--
-- URUCHOMIENIE: SQL Editor produkcji, całość naraz. Wszystko albo nic:
-- przy dowolnym błędzie nic się nie zmienia. Można puścić drugi raz.
-- ============================================================================

DO $$
DECLARE
  v_turniej uuid := md5('bojo-turniej-lubon-2026-12-05')::uuid;
  v_teraz   timestamptz := now();
  v_org     uuid;
  v_tryb    text;
  v_grupy   uuid[];
  v_areny   uuid[];
  v_d       jsonb := '{}'::jsonb;
  v_id      uuid;
  v_numer   int := 0;
  v_ile     int;
  r         record;
  m         text[];
  i         int;
BEGIN
  SELECT organizator_id, tryb_meczow INTO v_org, v_tryb FROM turnieje WHERE id = v_turniej;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Nie ma turnieju % (Luboń 5.12).', v_turniej;
  END IF;

  -- SQL Editor nie ma zalogowanego użytkownika, a `trg_pilnuj_wlasnej_druzyny`
  -- (145) po cichu cofnąłby przeniesienie FC Luboń do tury 2. Działamy jako
  -- organizator do końca tej transakcji.
  PERFORM set_config('request.jwt.claim.sub', v_org::text, true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_org, 'role', 'authenticated')::text, true);
  IF NOT czy_zarzadza_druzynami(v_turniej) THEN
    RAISE EXCEPTION 'Nie udało się działać jako organizator (auth.uid() = %).', auth.uid();
  END IF;

  SELECT array_agg(id ORDER BY nazwa) INTO v_grupy
    FROM turniej_grupy WHERE turniej_id = v_turniej AND nazwa IN ('T1', 'T2', 'T3');
  IF coalesce(array_length(v_grupy, 1), 0) <> 3 THEN
    RAISE EXCEPTION 'Oczekiwano tur T1, T2, T3.';
  END IF;
  SELECT array_agg(id ORDER BY nazwa) INTO v_areny
    FROM turniej_areny WHERE turniej_id = v_turniej AND nazwa IN ('Boisko 1', 'Boisko 2', 'Boisko 3');
  IF coalesce(array_length(v_areny, 1), 0) <> 3 THEN
    RAISE EXCEPTION 'Oczekiwano boisk 1, 2, 3.';
  END IF;

  -- ── Drużyny po nazwie (tak, jak założył je skrypt startowy) ───────────────
  FOR r IN SELECT * FROM (VALUES
    ('ANT', 'Akademia Antares Zalasewo 2018/2019'),
    ('A2B', 'APR Poznań 2020 II'),
    ('OLI', 'Olimpia Plewiska 2019'),
    ('LAD', 'APR Ladies'),
    ('LCH', 'Lech Future Luboń'),
    ('A2A', 'APR Poznań 2020 I'),
    ('ORL', 'UKS Orlik Mosina 2019'),
    ('FCL', 'FC Luboń'),
    ('WSR', 'APR Lampart Wilda 2018 – średni'),
    ('WIL', 'Wilki Dąbrówka 2018'),
    ('CH1', 'Champion Rokietnica I 2018'),
    ('KO2', 'LKS Wielkopolska Komorniki 2019 – 2'),
    ('CH2', 'Champion Rokietnica II'),
    ('LID', 'Lider Swarzędz 2018'),
    ('LP2', 'APR Lampart Poznań II 2019'),
    ('WMO', 'APR Lampart Wilda 2018 – mocny'),
    ('WAR', 'Warta Poznań 2018'),
    ('GRO', 'AP Grom Plewiska'),
    ('STA', 'Stal Pleszew 2018'),
    ('ROG', 'KS Rogoźno'),
    ('KO1', 'LKS Wielkopolska Komorniki 2019 – 1'),
    ('LP1', 'APR Lampart Poznań I 2019')
  ) AS t(skrot, nazwa)
  LOOP
    SELECT id INTO v_id FROM turniej_druzyny WHERE turniej_id = v_turniej AND nazwa = r.nazwa;
    IF v_id IS NULL THEN
      RAISE EXCEPTION 'Nie znalazłem drużyny „%” (zmieniona nazwa?). Popraw nazwę w skrypcie.', r.nazwa;
    END IF;
    v_d := v_d || jsonb_build_object(r.skrot, v_id);
  END LOOP;

  -- ── FC Luboń: z tury 1 do tury 2 ───────────────────────────────────────────
  UPDATE turniej_druzyny SET grupa_id = v_grupy[2], rozstawienie = 8
   WHERE id = (v_d ->> 'FCL')::uuid;

  -- ── Nowy terminarz: godzina, tura, czas gry, Boisko 1, 2, 3 ───────────────
  CREATE TEMP TABLE nowy_terminarz (
    nr int, tura int, minut int, arena int, a uuid, b uuid, o timestamptz
  ) ON COMMIT DROP;

  FOR r IN SELECT * FROM (VALUES
    -- Tura 1, 12 min gry / 4 min przerwy
    ('09:00', 1, 12, 'ANT-A2A', 'A2B-OLI', 'LAD-LCH'),
    ('09:16', 1, 12, 'ANT-ORL', 'A2A-LCH', 'A2B-LAD'),
    ('09:32', 1, 12, 'ANT-OLI', 'LCH-ORL', 'A2A-A2B'),
    ('09:48', 1, 12, 'ANT-LCH', 'LAD-OLI', 'A2B-ORL'),
    ('10:04', 1, 12, 'LAD-ORL', 'A2B-LCH', 'A2A-OLI'),
    ('10:20', 1, 12, 'ANT-A2B', 'A2A-LAD', 'OLI-ORL'),
    ('10:36', 1, 12, 'ANT-LAD', 'A2A-ORL', 'LCH-OLI'),
    -- Tura 2, 11 min gry / 4 min przerwy; pusty = wolne boisko
    ('11:18', 2, 11, 'LP2-FCL', 'CH1-KO2', 'CH2-LID'),
    ('11:33', 2, 11, 'WSR-WIL', 'LID-KO2', 'CH1-CH2'),
    ('11:48', 2, 11, 'LP2-WSR', 'CH1-FCL', 'CH2-WIL'),
    ('12:03', 2, 11, 'LP2-WIL', 'KO2-FCL', 'WSR-LID'),
    ('12:18', 2, 11, 'CH1-LID', 'CH2-FCL', ''),
    ('12:33', 2, 11, 'LP2-CH1', 'WSR-CH2', 'KO2-WIL'),
    ('12:48', 2, 11, 'CH2-KO2', 'LID-FCL', ''),
    ('13:03', 2, 11, 'LP2-LID', 'CH1-WIL', 'WSR-FCL'),
    ('13:18', 2, 11, 'LP2-CH2', 'WSR-KO2', 'WIL-FCL'),
    ('13:33', 2, 11, 'LP2-KO2', 'LID-WIL', 'WSR-CH1'),
    -- Tura 3, 12 min gry / 4 min przerwy
    ('14:14', 3, 12, 'WMO-WAR', 'GRO-STA', 'ROG-KO1'),
    ('14:30', 3, 12, 'LP1-WAR', 'WMO-KO1', 'GRO-ROG'),
    ('14:46', 3, 12, 'LP1-STA', 'KO1-WAR', 'WMO-GRO'),
    ('15:02', 3, 12, 'LP1-KO1', 'ROG-STA', 'GRO-WAR'),
    ('15:18', 3, 12, 'LP1-ROG', 'GRO-KO1', 'WMO-STA'),
    ('15:34', 3, 12, 'LP1-GRO', 'WMO-ROG', 'STA-WAR'),
    ('15:50', 3, 12, 'LP1-WMO', 'ROG-WAR', 'KO1-STA')
  ) AS t(godz, tura, minut, b1, b2, b3)
  LOOP
    m := ARRAY[r.b1, r.b2, r.b3];
    FOR i IN 1..3 LOOP
      CONTINUE WHEN m[i] = '';
      v_numer := v_numer + 1;
      INSERT INTO nowy_terminarz VALUES (
        v_numer, r.tura, r.minut, i,
        (v_d ->> split_part(m[i], '-', 1))::uuid,
        (v_d ->> split_part(m[i], '-', 2))::uuid,
        ('2026-12-05 ' || r.godz)::timestamp AT TIME ZONE 'Europe/Warsaw'
      );
    END LOOP;
  END LOOP;

  -- ── Pary, które znikają (FC Luboń z drużynami tury 1) ─────────────────────
  SELECT count(*) INTO v_ile
    FROM turniej_zdarzenia z
    JOIN turniej_mecze x ON x.id = z.mecz_id
   WHERE x.turniej_id = v_turniej
     AND NOT EXISTS (SELECT 1 FROM nowy_terminarz n
                      WHERE least(n.a, n.b) = least(x.druzyna_a_id, x.druzyna_b_id)
                        AND greatest(n.a, n.b) = greatest(x.druzyna_a_id, x.druzyna_b_id));
  IF v_ile > 0 THEN
    RAISE NOTICE 'Uwaga: kasuję % zdarzeń (gole/kartki) z meczów FC Luboń z turą 1.', v_ile;
  END IF;
  DELETE FROM turniej_mecze x
   WHERE x.turniej_id = v_turniej
     AND NOT EXISTS (SELECT 1 FROM nowy_terminarz n
                      WHERE least(n.a, n.b) = least(x.druzyna_a_id, x.druzyna_b_id)
                        AND greatest(n.a, n.b) = greatest(x.druzyna_a_id, x.druzyna_b_id));
  GET DIAGNOSTICS v_ile = ROW_COUNT;
  RAISE NOTICE 'Usunięte mecze: %', v_ile;

  -- ── Pary, które zostają: nowa godzina, boisko, tura, czas, numer ──────────
  -- Numer jest unikalny w turnieju, więc najpierw odsuwamy stare z drogi.
  UPDATE turniej_mecze SET numer = numer + 10000 WHERE turniej_id = v_turniej;
  UPDATE turniej_mecze x SET
    numer          = n.nr,
    kolejka        = n.nr,
    grupa_id       = v_grupy[n.tura],
    arena_id       = v_areny[n.arena],
    zaplanowany_at = n.o,
    czas_gry_min   = n.minut
    FROM nowy_terminarz n
   WHERE x.turniej_id = v_turniej
     AND least(n.a, n.b) = least(x.druzyna_a_id, x.druzyna_b_id)
     AND greatest(n.a, n.b) = greatest(x.druzyna_a_id, x.druzyna_b_id);
  GET DIAGNOSTICS v_ile = ROW_COUNT;
  RAISE NOTICE 'Przestawione mecze: %', v_ile;

  -- ── Nowe pary (FC Luboń z drużynami tury 2) ───────────────────────────────
  INSERT INTO turniej_mecze (
    turniej_id, numer, faza, grupa_id, kolejka, druzyna_a_id, druzyna_b_id,
    arena_id, zaplanowany_at, czas_gry_min
  )
  SELECT v_turniej, n.nr, 'grupa', v_grupy[n.tura], n.nr, n.a, n.b,
         v_areny[n.arena], n.o, n.minut
    FROM nowy_terminarz n
   WHERE NOT EXISTS (SELECT 1 FROM turniej_mecze x
                      WHERE x.turniej_id = v_turniej
                        AND least(n.a, n.b) = least(x.druzyna_a_id, x.druzyna_b_id)
                        AND greatest(n.a, n.b) = greatest(x.druzyna_a_id, x.druzyna_b_id));
  GET DIAGNOSTICS v_ile = ROW_COUNT;
  RAISE NOTICE 'Nowe mecze: %', v_ile;

  -- ── Statusy w trybie automatycznym ────────────────────────────────────────
  -- Mecz, który po zmianie jeszcze się nie skończył, i każdy „trwa” według
  -- starej godziny wracają do „zaplanowany”. Zakończone wcześniej
  -- zostają, jak są. Resztę (start bieżącego, koniec minionych) robi ta sama
  -- funkcja co cron, od razu, żeby tablica nie czekała minuty.
  IF v_tryb = 'automatyczny' THEN
    UPDATE turniej_mecze SET
      status = 'zaplanowany', rozpoczety_at = NULL, zakonczony_at = NULL,
      zegar_od = NULL, zegar_sekundy = 0, polowa = 1, zwyciezca_id = NULL
     WHERE turniej_id = v_turniej
       AND (status = 'trwa'
            OR (status = 'zakonczony'
                AND zaplanowany_at + make_interval(mins => czas_gry_min) > v_teraz));
    GET DIAGNOSTICS v_ile = ROW_COUNT;
    RAISE NOTICE 'Mecze cofnięte do „zaplanowany” (nowa godzina przed nami): %', v_ile;
    PERFORM przestaw_mecze_automatyczne(v_teraz);
  ELSE
    RAISE NOTICE 'Tryb ręczny: statusów meczów nie ruszam.';
  END IF;

  -- ── Przerwy i opis ────────────────────────────────────────────────────────
  DELETE FROM turniej_przerwy WHERE turniej_id = v_turniej;
  INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa, opis) VALUES
    (v_turniej, '2026-12-05 08:40'::timestamp AT TIME ZONE 'Europe/Warsaw', '2026-12-05 09:00'::timestamp AT TIME ZONE 'Europe/Warsaw',
     'Przyjazd tury 1', 'Drużyny tury 1 (rozwojowej) są na hali od 8:40.'),
    (v_turniej, '2026-12-05 10:48'::timestamp AT TIME ZONE 'Europe/Warsaw', '2026-12-05 11:18'::timestamp AT TIME ZONE 'Europe/Warsaw',
     'Dekoracja tury 1', 'Dekoracja i reorganizacja. Drużyny tury 2 są na hali od 10:58.'),
    (v_turniej, '2026-12-05 13:44'::timestamp AT TIME ZONE 'Europe/Warsaw', '2026-12-05 14:14'::timestamp AT TIME ZONE 'Europe/Warsaw',
     'Dekoracja tury 2', 'Dekoracja i reorganizacja. Drużyny tury 3 są na hali od 13:54.'),
    (v_turniej, '2026-12-05 16:02'::timestamp AT TIME ZONE 'Europe/Warsaw', '2026-12-05 16:27'::timestamp AT TIME ZONE 'Europe/Warsaw',
     'Dekoracja tury 3', 'Dekoracja i zakończenie wydarzenia.');

  UPDATE turnieje SET opis =
    E'Mikołajkowy turniej dzieci, gramy dla Amelii. Bez wyników: liczy się zabawa.\n\n'
    'Trzy tury, każda z własnymi drużynami:\n'
    '• Tura 1, rozwojowa: 9:00–10:48, przyjazd od 8:40. Mecze po 12 min.\n'
    '• Tura 2, średniozaawansowana: 11:18–13:44, przyjazd od 10:58. Mecze po 11 min.\n'
    '• Tura 3, zaawansowana: 14:14–16:02, przyjazd od 13:54. Mecze po 12 min.\n\n'
    'Gramy 3+1 na trzech boiskach, 4 minuty przerwy między meczami. Po każdej turze dekoracja.\n\n'
    'Organizator: Klub Sportowy MatchUp / Poma-Gramy, pomagramy@gmail.com, 502 037 796.'
   WHERE id = v_turniej;

  -- ── Kontrola (błąd = nic się nie zmienia) ─────────────────────────────────
  SELECT count(*) INTO v_ile FROM turniej_mecze WHERE turniej_id = v_turniej;
  IF v_ile <> 70 THEN
    RAISE EXCEPTION 'Oczekiwano 70 meczów, jest %.', v_ile;
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_druzyny d
     WHERE d.turniej_id = v_turniej
       AND (SELECT count(*) FROM turniej_mecze x
             WHERE (x.druzyna_a_id = d.id OR x.druzyna_b_id = d.id) AND x.grupa_id = d.grupa_id)
           <> (SELECT count(*) - 1 FROM turniej_druzyny y WHERE y.grupa_id = d.grupa_id)
  ) THEN
    RAISE EXCEPTION 'Któraś drużyna nie gra z każdą ze swojej tury.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_mecze x
      JOIN turniej_mecze y ON y.turniej_id = x.turniej_id AND y.id <> x.id AND y.zaplanowany_at = x.zaplanowany_at
       AND (y.druzyna_a_id IN (x.druzyna_a_id, x.druzyna_b_id) OR y.druzyna_b_id IN (x.druzyna_a_id, x.druzyna_b_id)
            OR y.arena_id = x.arena_id)
     WHERE x.turniej_id = v_turniej
  ) THEN
    RAISE EXCEPTION 'Drużyna albo boisko ma dwa mecze o tej samej godzinie.';
  END IF;

  RAISE NOTICE 'Gotowe: nowy harmonogram, adres /turnieje/%', v_turniej;
END $$;

-- Lista kontrolna po uruchomieniu: tury i stan meczów.
SELECT g.nazwa AS tura,
       (SELECT count(*) FROM turniej_druzyny d WHERE d.grupa_id = g.id) AS druzyny,
       count(*) AS mecze,
       to_char(min(m.zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS pierwszy,
       to_char(max(m.zaplanowany_at + make_interval(mins => m.czas_gry_min)) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS koniec,
       count(*) FILTER (WHERE m.status = 'zakonczony') AS zakonczone,
       count(*) FILTER (WHERE m.status = 'trwa') AS trwa,
       count(*) FILTER (WHERE m.status = 'zaplanowany') AS zaplanowane
  FROM turniej_mecze m
  JOIN turniej_grupy g ON g.id = m.grupa_id
 WHERE m.turniej_id = md5('bojo-turniej-lubon-2026-12-05')::uuid
 GROUP BY g.id, g.nazwa
 ORDER BY g.nazwa;
