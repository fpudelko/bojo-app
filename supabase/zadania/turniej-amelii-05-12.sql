-- ============================================================================
-- JEDNORAZOWE ZADANIE: „Dzieci grają dla dzieci – Gramy dla Amelii”, 5.12.2026
-- z PDF-a organizatora („Harmonogram 05.12.2026 Luboń – Mikołajkowy turniej”,
-- WERSJA FINALNA, 22 drużyny), Klub Sportowy MatchUp / Poma-Gramy
-- ============================================================================
--
-- Prośba właściciela z 2026-11-30: zrobić ten turniej w Bojo dokładnie według
-- harmonogramu. Skrypt ZAKŁADA turniej (albo poprawia istniejący o tej nazwie)
-- i ustawia go co do minuty:
--
--   • trzy tury = trzy GRUPY jednego turnieju („Tura 1”, „Tura 2”, „Tura 3”),
--     każda „każdy z każdym”; poziom i przyjazd w komentarzu pod tabelą tury:
--       Tura 1 (rozwojowa)           8 drużyn, 09:00–11:26, 11 min gry / 4 min przerwy
--       Tura 2 (średniozaawansowana) 7 drużyn, 11:56–13:44, 12 min gry / 4 min przerwy
--       Tura 3 (zaawansowana)        7 drużyn, 14:09–15:57, 12 min gry / 4 min przerwy
--     Krótka nazwa, bo stoi na plakietce każdego meczu („T1”) i w nagłówku
--     tabeli; bez słowa „Grupa” przed nią (`podpisGrupy()`, 2026-11-30).
--   • format `liga`: tabela w każdej turze, BEZ drabinki i BEZ podium całego
--     turnieju (tabela tury nie jest klasyfikacją turnieju, `podiumTurnieju()`
--     przy kilku grupach zwraca pusto, a tego tu chcemy);
--   • trzy boiska (Boisko 1–3), 70 meczów w godzinach z PDF-a; w turze 1 Boisko 3
--     stoi wolne o 10:00 i 10:30, więc tych meczów po prostu nie ma;
--   • trzy przerwy z nazwą (dekoracja i reorganizacja, dekoracja i zakończenie)
--     z godziną przyjazdu kolejnej tury w opisie.
--
-- JEDEN czas meczu na turniej: `czas_meczu_min = 12`. Tura 1 gra po 11 min, więc
-- zegar w „Prowadź” pokaże tam 12. Godziny meczów są i tak wpisane wprost.
--
-- NAZWY DRUŻYN jak w PDF-ie, z jednym wyjątkiem: Bojo przyjmuje do 40 znaków,
-- a „LKS Wielkopolska Komorniki 2019 – zespół 1/2” ma 42. Tu: „… 2019 I/II”,
-- tym samym zapisem co „APR Poznań 2020 I/II” z tego samego PDF-a.
--
-- ORGANIZATOR: konto z `v_organizator` (niżej). Konto Poma-Gramy z `v_poma`,
-- jeśli istnieje w Bojo, dostaje pełne prawa (edycja, prowadzenie meczów,
-- drużyny) przez `turniej_osoby`. Nie istnieje → NOTICE, dodasz je później
-- w Panel → Ustawienia → „Ludzie przy turnieju”.
--
-- MIEJSCE: kopiowane z turnieju „Gramy dla Marysi” (ta sama hala LOSiR), jeśli
-- jest w bazie; inaczej sama nazwa „Hala LOSiR”, miasto Luboń.
--
-- POWIADOMIENIA: żadnych. Drużyny wchodzą jako dodane przez organizatora
-- (`przyjeta`, bez kapitana), mecze jako zaplanowane; powiadomienia budzi
-- dopiero zmiana statusu/godziny istniejącego meczu (155/174) albo zgłoszenie.
--
-- KASUJE (tylko w tym turnieju): mecze, zdarzenia i przerwy, żeby drugi
-- przebieg dał ten sam stan. Drużyny dopasowuje po nazwie, więc składy,
-- kapitanowie i linki ZOSTAJĄ.
--
-- RĘCZNIE w Supabase → SQL Editor: najpierw CZĘŚĆ A (podgląd), potem CZĘŚĆ B,
-- na końcu CZĘŚĆ C (sprawdzenie). Część B można puścić drugi raz.
-- Sprawdzone na bazie od zera (`scripts/baza-testowa.sh`) przed oddaniem.
-- ============================================================================


-- ============================================================================
-- CZĘŚĆ A: PODGLĄD. Niczego nie zmienia.
-- ============================================================================

SELECT 'organizator' AS co, email, id::text AS id FROM auth.users WHERE email = 'franekks@gmail.com'
UNION ALL
SELECT 'Poma-Gramy (współorganizator)', email, id::text FROM auth.users WHERE email = 'pomagramy@gmail.com'
UNION ALL
SELECT 'turniej już jest', t.nazwa, t.id::text FROM turnieje t
 WHERE t.nazwa ILIKE '%amelii%'
UNION ALL
SELECT 'miejsce skopiuję z', t.nazwa || ' · ' || coalesce(t.miejsce_nazwa, '?'), t.id::text FROM turnieje t
 WHERE t.nazwa ILIKE '%marysi%' AND coalesce(t.opis, '') NOT LIKE '[TURNIEJ-TEST]%';


-- ============================================================================
-- CZĘŚĆ B: ZMIANA.
-- ============================================================================

DO $$
DECLARE
  v_organizator text := 'franekks@gmail.com';
  v_poma        text := 'pomagramy@gmail.com';
  v_nazwa       text := 'Dzieci grają dla dzieci – Gramy dla Amelii';
  v_dzien       date := DATE '2026-12-05';
  v_org         uuid;
  v_poma_id     uuid;
  v_id          uuid;
  v_wzor        turnieje%ROWTYPE;
  v_g           uuid[] := ARRAY[NULL, NULL, NULL]::uuid[];
  v_b           uuid[] := ARRAY[NULL, NULL, NULL]::uuid[];
  v_druzyna     uuid;
  v_tmp         uuid;
  v_nazwa_d     text;
  v_brak        text;
  i             int;
  r             record;
  -- Drużyny w kolejności z PDF-a, tura po turze.
  tury text[][] := ARRAY[
    ARRAY['Akademia Antares Zalasewo 2018/2019', 'FC Luboń', 'APR Poznań 2020 I', 'APR Poznań 2020 II',
          'Olimpia Plewiska 2019', 'APR Ladies', 'Lech Future Luboń', 'UKS Orlik Mosina 2019'],
    ARRAY['APR Lampart Wilda 2018 – średni', 'Wilki Dąbrówka 2018', 'Champion Rokietnica I 2018',
          'LKS Wielkopolska Komorniki 2019 II', 'Champion Rokietnica II', 'Lider Swarzędz 2018',
          'APR Lampart Poznań II 2019', NULL],
    ARRAY['APR Lampart Wilda 2018 – mocny', 'Warta Poznań 2018', 'AP Grom Plewiska', 'Stal Pleszew 2018',
          'KS Rogoźno', 'LKS Wielkopolska Komorniki 2019 I', 'APR Lampart Poznań I 2019', NULL]
  ];
  nazwy_grup text[] := ARRAY['Tura 1', 'Tura 2', 'Tura 3'];
  komentarze text[] := ARRAY[
    'Rozwojowa. 8 drużyn, przyjazd do 08:40, gra 09:00–11:26 na trzech boiskach, mecze po 11 min.',
    'Średniozaawansowana. 7 drużyn, przyjazd do 11:36, gra 11:56–13:44 na trzech boiskach, mecze po 12 min.',
    'Zaawansowana. 7 drużyn, przyjazd do 13:49, gra 14:09–15:57 na trzech boiskach, mecze po 12 min.'];
BEGIN
  SELECT id INTO v_org FROM auth.users WHERE email = v_organizator;
  IF v_org IS NULL THEN RAISE EXCEPTION 'Nie ma konta % w Bojo.', v_organizator; END IF;
  SELECT id INTO v_poma_id FROM auth.users WHERE email = v_poma;

  -- SQL Editor nie ma zalogowanego użytkownika, a `trg_pilnuj_wlasnej_druzyny`
  -- (145) PO CICHU cofa grupę i status drużyny każdemu, kto nie zarządza
  -- turniejem. Na czas tej transakcji działamy jako organizator
  -- (`is_local = true`: ustawienie znika po COMMIT). Ten sam zabieg co
  -- w `turniej-marysi-terminarz-28-11.sql`.
  PERFORM set_config('request.jwt.claim.sub', v_org::text, true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', v_org, 'role', 'authenticated')::text, true);

  -- Miejsce z turnieju „Gramy dla Marysi” (ta sama hala), bez prób.
  SELECT * INTO v_wzor FROM turnieje t
   WHERE t.nazwa ILIKE '%marysi%' AND coalesce(t.opis, '') NOT LIKE '[TURNIEJ-TEST]%'
   ORDER BY t.created_at LIMIT 1;

  -- ── 1. Turniej: istniejący o tej nazwie albo nowy ─────────────────────
  SELECT t.id INTO v_id FROM turnieje t
   WHERE t.nazwa ILIKE '%amelii%' AND t.data_startu = v_dzien
   ORDER BY t.created_at LIMIT 1;
  IF v_id IS NULL THEN
    -- Miasto już przy wstawieniu: adres z nazwą (177/196) liczy wyzwalacz
    -- AFTER INSERT, więc tylko tak trafi do linku („…-lubon-05-12-2026”).
    INSERT INTO turnieje (organizator_id, nazwa, sport, data_startu, miasto)
    VALUES (v_org, v_nazwa, 'piłka nożna', v_dzien, 'Luboń')
    RETURNING id INTO v_id;
    RAISE NOTICE 'Założony turniej %', v_id;
  ELSE
    RAISE NOTICE 'Poprawiam istniejący turniej %', v_id;
  END IF;

  UPDATE turnieje SET
    organizator_id    = v_org,
    nazwa             = v_nazwa,
    sport             = 'piłka nożna',
    format            = 'liga',
    status            = CASE WHEN status IN ('szkic', 'zapisy') THEN 'zamkniete_zapisy' ELSE status END,
    widocznosc        = 'publiczny',
    data_startu       = v_dzien,
    data_konca        = NULL,
    godzina_startu    = TIME '09:00',
    miasto            = 'Luboń',
    miejsce_nazwa     = coalesce(v_wzor.miejsce_nazwa, 'Hala LOSiR'),
    miejsce_adres     = v_wzor.miejsce_adres,
    field_id          = v_wzor.field_id,
    lat               = v_wzor.lat,
    lng               = v_wzor.lng,
    max_druzyn        = 22,
    liczba_grup       = 3,
    czas_meczu_min    = 12,
    przerwa_min       = 4,
    mecz_o_3_miejsce  = false,
    mecz_w_polowach   = false,
    karne_przy_remisie = false,
    opis = 'Mikołajkowy turniej dzieci w hali LOSiR w Luboniu: dzieci grają dla dzieci, gramy dla Amelii. '
        || 'Trzy tury po 7 i 8 drużyn, każdy z każdym na trzech boiskach, 3+1. '
        || 'Tura 1 (rozwojowa): przyjazd do 08:40, gra 09:00–11:26, mecze po 11 min. '
        || 'Tura 2 (średniozaawansowana): przyjazd do 11:36, gra 11:56–13:44, mecze po 12 min. '
        || 'Tura 3 (zaawansowana): przyjazd do 13:49, gra 14:09–15:57, mecze po 12 min. '
        || 'Po każdej turze dekoracja. Organizator: Klub Sportowy MatchUp / Poma-Gramy, '
        || 'pomagramy@gmail.com, 502 037 796.'
  WHERE id = v_id;

  IF NOT czy_zarzadza_druzynami(v_id) THEN
    RAISE EXCEPTION 'Nie udało się działać jako organizator (auth.uid() = %).', auth.uid();
  END IF;

  -- Poma-Gramy: pełne prawa przy turnieju.
  IF v_poma_id IS NOT NULL AND v_poma_id <> v_org THEN
    INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami, dodany_przez)
    VALUES (v_id, v_poma_id, true, true, true, v_org)
    ON CONFLICT (turniej_id, user_id) DO UPDATE
      SET moze_edytowac = true, moze_prowadzic = true, moze_zarzadzac_druzynami = true;
    RAISE NOTICE 'Poma-Gramy (%) ma pełne prawa przy turnieju.', v_poma;
  ELSE
    RAISE NOTICE 'Konta % nie ma w Bojo: dodaj je później w Panel → Ustawienia → Ludzie przy turnieju.', v_poma;
  END IF;

  -- ── 2. Czysty terminarz ────────────────────────────────────────────────
  DELETE FROM turniej_zdarzenia WHERE turniej_id = v_id;
  DELETE FROM turniej_mecze     WHERE turniej_id = v_id;
  DELETE FROM turniej_przerwy   WHERE turniej_id = v_id;

  -- ── 3. Grupy = tury ────────────────────────────────────────────────────
  UPDATE turniej_druzyny SET grupa_id = NULL WHERE turniej_id = v_id;
  FOR i IN 1..3 LOOP
    INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (v_id, nazwy_grup[i])
      ON CONFLICT (turniej_id, nazwa) DO NOTHING;
    SELECT id INTO v_tmp FROM turniej_grupy WHERE turniej_id = v_id AND nazwa = nazwy_grup[i];
    v_g[i] := v_tmp;
    UPDATE turniej_grupy SET finalowa = false, komentarz = komentarze[i] WHERE id = v_g[i];
  END LOOP;
  DELETE FROM turniej_grupy WHERE turniej_id = v_id AND NOT (id = ANY (v_g));

  -- ── 4. Boiska 1–3 ──────────────────────────────────────────────────────
  -- Nowy turniej dostaje jedną arenę z wyzwalacza (`utworz_domyslna_arene`):
  -- pierwsza istniejąca zostaje „Boiskiem 1”, reszta dochodzi.
  SELECT id INTO v_tmp FROM turniej_areny WHERE turniej_id = v_id AND nazwa = 'Boisko 1';
  IF v_tmp IS NULL THEN
    SELECT id INTO v_tmp FROM turniej_areny WHERE turniej_id = v_id ORDER BY kolejnosc, created_at LIMIT 1;
    IF v_tmp IS NULL THEN
      INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (v_id, 'Boisko 1', 1) RETURNING id INTO v_tmp;
    ELSE
      UPDATE turniej_areny SET nazwa = 'Boisko 1', kolejnosc = 1 WHERE id = v_tmp;
    END IF;
  END IF;
  v_b[1] := v_tmp;
  FOR i IN 2..3 LOOP
    INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (v_id, 'Boisko ' || i, i)
      ON CONFLICT (turniej_id, nazwa) DO UPDATE SET kolejnosc = EXCLUDED.kolejnosc;
    SELECT id INTO v_tmp FROM turniej_areny WHERE turniej_id = v_id AND nazwa = 'Boisko ' || i;
    v_b[i] := v_tmp;
  END LOOP;

  -- ── 5. Drużyny ─────────────────────────────────────────────────────────
  FOR i IN 1..3 LOOP
    FOREACH v_nazwa_d IN ARRAY tury[i:i][1:8] LOOP
      CONTINUE WHEN v_nazwa_d IS NULL;
      SELECT d.id INTO v_druzyna FROM turniej_druzyny d
       WHERE d.turniej_id = v_id AND lower(btrim(d.nazwa)) = lower(btrim(v_nazwa_d))
       ORDER BY d.created_at LIMIT 1;
      IF v_druzyna IS NULL THEN
        INSERT INTO turniej_druzyny (turniej_id, nazwa, status, dodana_recznie, regulamin_zaakceptowany_at)
        VALUES (v_id, v_nazwa_d, 'przyjeta', true, now())
        RETURNING id INTO v_druzyna;
      END IF;
      UPDATE turniej_druzyny SET grupa_id = v_g[i], status = 'przyjeta' WHERE id = v_druzyna;
    END LOOP;
  END LOOP;

  -- Drużyny spoza PDF-a (np. z wcześniejszej wersji): wycofane, nie kasowane.
  FOR v_nazwa_d IN
    UPDATE turniej_druzyny d SET status = 'wycofana'
     WHERE d.turniej_id = v_id AND d.grupa_id IS NULL AND d.status <> 'wycofana'
    RETURNING d.nazwa
  LOOP
    RAISE NOTICE 'Wycofana drużyna (nie ma jej w PDF): %', v_nazwa_d;
  END LOOP;

  -- ── 6. Mecze: tura, godzina (czas polski), boisko, gospodarz, gość ─────
  -- Numer M1…M70 po kolei: godzina, potem boisko.
  INSERT INTO turniej_mecze (turniej_id, numer, faza, grupa_id, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at)
  SELECT v_id,
         row_number() OVER (ORDER BY x.godzina, x.boisko),
         'grupa',
         v_g[x.tura],
         (SELECT d.id FROM turniej_druzyny d WHERE d.turniej_id = v_id AND lower(btrim(d.nazwa)) = lower(x.a) ORDER BY d.created_at LIMIT 1),
         (SELECT d.id FROM turniej_druzyny d WHERE d.turniej_id = v_id AND lower(btrim(d.nazwa)) = lower(x.b) ORDER BY d.created_at LIMIT 1),
         v_b[x.boisko],
         (v_dzien + x.godzina::time) AT TIME ZONE 'Europe/Warsaw'
    FROM (VALUES
      -- TURA 1 · rozwojowa (8 drużyn, 11 min gry / 4 min przerwy)
      (1, '09:00', 1, 'Akademia Antares Zalasewo 2018/2019', 'FC Luboń'),
      (1, '09:00', 2, 'APR Poznań 2020 II',                  'Olimpia Plewiska 2019'),
      (1, '09:00', 3, 'APR Ladies',                          'Lech Future Luboń'),
      (1, '09:15', 1, 'APR Poznań 2020 I',                   'UKS Orlik Mosina 2019'),
      (1, '09:15', 2, 'Lech Future Luboń',                   'Olimpia Plewiska 2019'),
      (1, '09:15', 3, 'APR Poznań 2020 II',                  'APR Ladies'),
      (1, '09:30', 1, 'Akademia Antares Zalasewo 2018/2019', 'APR Poznań 2020 I'),
      (1, '09:30', 2, 'APR Poznań 2020 II',                  'FC Luboń'),
      (1, '09:30', 3, 'APR Ladies',                          'UKS Orlik Mosina 2019'),
      (1, '09:45', 1, 'Akademia Antares Zalasewo 2018/2019', 'UKS Orlik Mosina 2019'),
      (1, '09:45', 2, 'Olimpia Plewiska 2019',               'FC Luboń'),
      (1, '09:45', 3, 'APR Poznań 2020 I',                   'Lech Future Luboń'),
      (1, '10:00', 1, 'APR Poznań 2020 II',                  'Lech Future Luboń'),
      (1, '10:00', 2, 'APR Ladies',                          'FC Luboń'),
      (1, '10:15', 1, 'Akademia Antares Zalasewo 2018/2019', 'APR Poznań 2020 II'),
      (1, '10:15', 2, 'APR Poznań 2020 I',                   'APR Ladies'),
      (1, '10:15', 3, 'Olimpia Plewiska 2019',               'UKS Orlik Mosina 2019'),
      (1, '10:30', 1, 'APR Ladies',                          'Olimpia Plewiska 2019'),
      (1, '10:30', 2, 'Lech Future Luboń',                   'FC Luboń'),
      (1, '10:45', 1, 'Akademia Antares Zalasewo 2018/2019', 'Lech Future Luboń'),
      (1, '10:45', 2, 'APR Poznań 2020 II',                  'UKS Orlik Mosina 2019'),
      (1, '10:45', 3, 'APR Poznań 2020 I',                   'FC Luboń'),
      (1, '11:00', 1, 'Akademia Antares Zalasewo 2018/2019', 'APR Ladies'),
      (1, '11:00', 2, 'APR Poznań 2020 I',                   'Olimpia Plewiska 2019'),
      (1, '11:00', 3, 'UKS Orlik Mosina 2019',               'FC Luboń'),
      (1, '11:15', 1, 'Akademia Antares Zalasewo 2018/2019', 'Olimpia Plewiska 2019'),
      (1, '11:15', 2, 'Lech Future Luboń',                   'UKS Orlik Mosina 2019'),
      (1, '11:15', 3, 'APR Poznań 2020 I',                   'APR Poznań 2020 II'),
      -- TURA 2 · średniozaawansowana (7 drużyn, 12 min gry / 4 min przerwy)
      (2, '11:56', 1, 'APR Lampart Wilda 2018 – średni',     'Wilki Dąbrówka 2018'),
      (2, '11:56', 2, 'Champion Rokietnica I 2018',          'LKS Wielkopolska Komorniki 2019 II'),
      (2, '11:56', 3, 'Champion Rokietnica II',              'Lider Swarzędz 2018'),
      (2, '12:12', 1, 'APR Lampart Poznań II 2019',          'Wilki Dąbrówka 2018'),
      (2, '12:12', 2, 'APR Lampart Wilda 2018 – średni',     'Lider Swarzędz 2018'),
      (2, '12:12', 3, 'Champion Rokietnica I 2018',          'Champion Rokietnica II'),
      (2, '12:28', 1, 'APR Lampart Poznań II 2019',          'LKS Wielkopolska Komorniki 2019 II'),
      (2, '12:28', 2, 'Lider Swarzędz 2018',                 'Wilki Dąbrówka 2018'),
      (2, '12:28', 3, 'APR Lampart Wilda 2018 – średni',     'Champion Rokietnica I 2018'),
      (2, '12:44', 1, 'APR Lampart Poznań II 2019',          'Lider Swarzędz 2018'),
      (2, '12:44', 2, 'Champion Rokietnica II',              'LKS Wielkopolska Komorniki 2019 II'),
      (2, '12:44', 3, 'Champion Rokietnica I 2018',          'Wilki Dąbrówka 2018'),
      (2, '13:00', 1, 'APR Lampart Poznań II 2019',          'Champion Rokietnica II'),
      (2, '13:00', 2, 'Champion Rokietnica I 2018',          'Lider Swarzędz 2018'),
      (2, '13:00', 3, 'APR Lampart Wilda 2018 – średni',     'LKS Wielkopolska Komorniki 2019 II'),
      (2, '13:16', 1, 'APR Lampart Poznań II 2019',          'Champion Rokietnica I 2018'),
      (2, '13:16', 2, 'APR Lampart Wilda 2018 – średni',     'Champion Rokietnica II'),
      (2, '13:16', 3, 'LKS Wielkopolska Komorniki 2019 II',  'Wilki Dąbrówka 2018'),
      (2, '13:32', 1, 'APR Lampart Poznań II 2019',          'APR Lampart Wilda 2018 – średni'),
      (2, '13:32', 2, 'Champion Rokietnica II',              'Wilki Dąbrówka 2018'),
      (2, '13:32', 3, 'Lider Swarzędz 2018',                 'LKS Wielkopolska Komorniki 2019 II'),
      -- TURA 3 · zaawansowana (7 drużyn, 12 min gry / 4 min przerwy)
      (3, '14:09', 1, 'APR Lampart Wilda 2018 – mocny',      'Warta Poznań 2018'),
      (3, '14:09', 2, 'AP Grom Plewiska',                    'Stal Pleszew 2018'),
      (3, '14:09', 3, 'KS Rogoźno',                          'LKS Wielkopolska Komorniki 2019 I'),
      (3, '14:25', 1, 'APR Lampart Poznań I 2019',           'Warta Poznań 2018'),
      (3, '14:25', 2, 'APR Lampart Wilda 2018 – mocny',      'LKS Wielkopolska Komorniki 2019 I'),
      (3, '14:25', 3, 'AP Grom Plewiska',                    'KS Rogoźno'),
      (3, '14:41', 1, 'APR Lampart Poznań I 2019',           'Stal Pleszew 2018'),
      (3, '14:41', 2, 'LKS Wielkopolska Komorniki 2019 I',   'Warta Poznań 2018'),
      (3, '14:41', 3, 'APR Lampart Wilda 2018 – mocny',      'AP Grom Plewiska'),
      (3, '14:57', 1, 'APR Lampart Poznań I 2019',           'LKS Wielkopolska Komorniki 2019 I'),
      (3, '14:57', 2, 'KS Rogoźno',                          'Stal Pleszew 2018'),
      (3, '14:57', 3, 'AP Grom Plewiska',                    'Warta Poznań 2018'),
      (3, '15:13', 1, 'APR Lampart Poznań I 2019',           'KS Rogoźno'),
      (3, '15:13', 2, 'AP Grom Plewiska',                    'LKS Wielkopolska Komorniki 2019 I'),
      (3, '15:13', 3, 'APR Lampart Wilda 2018 – mocny',      'Stal Pleszew 2018'),
      (3, '15:29', 1, 'APR Lampart Poznań I 2019',           'AP Grom Plewiska'),
      (3, '15:29', 2, 'APR Lampart Wilda 2018 – mocny',      'KS Rogoźno'),
      (3, '15:29', 3, 'Stal Pleszew 2018',                   'Warta Poznań 2018'),
      (3, '15:45', 1, 'APR Lampart Poznań I 2019',           'APR Lampart Wilda 2018 – mocny'),
      (3, '15:45', 2, 'KS Rogoźno',                          'Warta Poznań 2018'),
      (3, '15:45', 3, 'LKS Wielkopolska Komorniki 2019 I',   'Stal Pleszew 2018')
    ) AS x(tura, godzina, boisko, a, b);

  -- ── 7. Przerwy z nazwą ─────────────────────────────────────────────────
  INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa, opis) VALUES
    (v_id, (v_dzien + TIME '11:26') AT TIME ZONE 'Europe/Warsaw', (v_dzien + TIME '11:56') AT TIME ZONE 'Europe/Warsaw',
     'Dekoracja i reorganizacja', 'Dekoracja tury 1. Tura 2: przyjazd do 11:36'),
    (v_id, (v_dzien + TIME '13:44') AT TIME ZONE 'Europe/Warsaw', (v_dzien + TIME '14:09') AT TIME ZONE 'Europe/Warsaw',
     'Dekoracja i reorganizacja', 'Dekoracja tury 2. Tura 3: przyjazd do 13:49'),
    (v_id, (v_dzien + TIME '15:57') AT TIME ZONE 'Europe/Warsaw', (v_dzien + TIME '16:22') AT TIME ZONE 'Europe/Warsaw',
     'Dekoracja i zakończenie wydarzenia', 'Dekoracja tury 3 i podziękowania');

  -- ── 8. Kontrola: każdy mecz ma obie drużyny z TEJ SAMEJ tury ───────────
  SELECT string_agg('M' || m.numer, ', ') INTO v_brak
    FROM turniej_mecze m
    LEFT JOIN turniej_druzyny a ON a.id = m.druzyna_a_id
    LEFT JOIN turniej_druzyny b ON b.id = m.druzyna_b_id
   WHERE m.turniej_id = v_id
     AND (a.id IS NULL OR b.id IS NULL OR a.grupa_id IS DISTINCT FROM m.grupa_id OR b.grupa_id IS DISTINCT FROM m.grupa_id);
  IF v_brak IS NOT NULL THEN
    RAISE EXCEPTION 'Mecze bez drużyny albo z drużyną z innej tury: %. Sprawdź nazwy.', v_brak;
  END IF;

  RAISE NOTICE 'Gotowe: turniej %, 22 drużyny w 3 turach, % meczów, 3 przerwy.',
    v_id, (SELECT count(*) FROM turniej_mecze WHERE turniej_id = v_id);
END $$;


-- ============================================================================
-- CZĘŚĆ C: SPRAWDZENIE. Niczego nie zmienia.
-- ============================================================================

-- Adres turnieju do wysłania organizatorowi.
SELECT t.id, t.nazwa, t.status, t.widocznosc,
       'https://bojo.pl/turnieje/' || coalesce((SELECT a.slug FROM adresy_z_nazwa a WHERE a.turniej_id = t.id), t.id::text) AS link
  FROM turnieje t WHERE t.nazwa ILIKE '%amelii%' AND t.data_startu = DATE '2026-12-05';

-- Terminarz dnia (porównaj z PDF-em): tura, godzina, boisko, mecz.
SELECT m.numer,
       g.nazwa AS tura,
       to_char(m.zaplanowany_at AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS godzina,
       ar.nazwa AS boisko,
       a.nazwa || ' – ' || b.nazwa AS mecz
  FROM turniej_mecze m
  JOIN turnieje t ON t.id = m.turniej_id AND t.nazwa ILIKE '%amelii%' AND t.data_startu = DATE '2026-12-05'
  JOIN turniej_grupy g ON g.id = m.grupa_id
  JOIN turniej_areny ar ON ar.id = m.arena_id
  JOIN turniej_druzyny a ON a.id = m.druzyna_a_id
  JOIN turniej_druzyny b ON b.id = m.druzyna_b_id
 ORDER BY m.zaplanowany_at, ar.kolejnosc;

-- Tura 1: każda drużyna 7 meczów; tury 2 i 3: po 6 (jak w PDF-ie).
SELECT g.nazwa AS tura, d.nazwa AS druzyna,
       (SELECT count(*) FROM turniej_mecze m
         WHERE m.druzyna_a_id = d.id OR m.druzyna_b_id = d.id) AS meczow
  FROM turniej_druzyny d
  JOIN turniej_grupy g ON g.id = d.grupa_id
  JOIN turnieje t ON t.id = d.turniej_id AND t.nazwa ILIKE '%amelii%' AND t.data_startu = DATE '2026-12-05'
 ORDER BY g.nazwa, d.nazwa;
