-- ============================================================================
-- turniej_tur_jaktorow_cup_2027_02.sql
-- Tur Jaktorów Cup: 8 turniejów halowych pod jednym linkiem, 20-28.02.2027
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWE turnieje.
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. WYMAGA migracji 223 i 226.
--
-- ŹRÓDŁO: plakat organizatora i ustalenia z 2026-12-23. Wspólna strona:
-- /cykl/tur-jaktorow-cup.
--
-- UKŁAD (ustalenia organizatora, wszędzie 2 min przerwy):
--   • 2013/14, 2015, 2016, 2017, 2018: do 10 drużyn, 2 grupy po 5, mecze
--     5-5, 4-4, 3-3, półfinały, o 3. miejsce i finał. Grupy 10 min, reszta
--     12 min. Jedno boisko: 20 x 12 + 7 x 14 = 338 min.
--   • OPEN: to samo bez meczów 5-5, 4-4, 3-3, wszystko po 12 min.
--     Jedno boisko: 24 x 14 = 336 min.
--   • 2019: każdy z każdym po 12 min na dwóch boiskach. 9 drużyn to 36 meczów,
--     252 min. Przy 10 generator układa 27 tur po 14 min = 378 min, czyli
--     ponad blok 6 h, dlatego limit 9.
-- Mecze 5-5, 4-4 i 3-3 układa generator (migracja 226, `mecze_o_miejsca`).
--
-- USTALENIA organizatora (2026-12-23):
--   • wpisowe 500 zł od drużyny,
--   • 4+1 na boisku i do 10 osób w drużynie; rocznik 2019: 3+1 i do 8 osób,
--   • zapisy bez terminu, do wyczerpania miejsc; zgłoszenia zatwierdza organizator,
--   • OPEN 20.02 i OPEN 28.02 to dwa osobne turnieje,
--   • rocznik 2019 bez wyników, tabeli i podium dla kibiców.
-- Składy w rocznikach dziecięcych są ukryte (223), w OPEN jawne.
--
-- WIDOCZNOŚĆ: na razie tylko z linku. Pokazanie na liście turniejów:
--   UPDATE turnieje SET widocznosc = 'publiczny' WHERE cykl_id =
--     (SELECT id FROM turniej_cykle WHERE slug = 'tur-jaktorow-cup');
--
-- PONOWNE URUCHOMIENIE: stałe identyfikatory, adresy się nie zmieniają. Skrypt
-- ODMAWIA, gdy w którejś kategorii jest już drużyna: nie skasuje zgłoszeń.
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'na_link';  -- tylko z linku; na liście: 'publiczny'
  v_wpisowe_grosz      int  := 50000;      -- w groszach: 50000 = 500 zł
  -- ──────────────────────────────────────────────────────────────────────────
  v_cykl uuid := md5('bojo-cykl-tur-jaktorow-cup-2027')::uuid;
  v_org  uuid;
  r      record;
BEGIN
  IF to_regclass('public.turniej_cykle') IS NULL THEN
    RAISE EXCEPTION 'Brak tabeli turniej_cykle: uruchom migrację 223.';
  END IF;
  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users.', v_email_organizatora;
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_druzyny d JOIN turnieje t ON t.id = d.turniej_id WHERE t.cykl_id = v_cykl) THEN
    RAISE EXCEPTION 'Są już zgłoszone drużyny. Skrypt niczego nie skasuje, zmiany rób w panelu.';
  END IF;
  DELETE FROM turnieje WHERE cykl_id = v_cykl;
  DELETE FROM turniej_cykle WHERE id = v_cykl;

  INSERT INTO turniej_cykle (id, slug, organizator_id, nazwa, opis, miejsce_nazwa, miejsce_adres, miasto, telefon_zgloszen)
  VALUES (v_cykl, 'tur-jaktorow-cup', v_org, 'Tur Jaktorów Cup',
    E'Halowy turniej piłki nożnej dla roczników 2013/14, 2015, 2016, 2017, 2018, 2019 i w kategorii OPEN.\n\n'
    'Wpisowe 500 zł od drużyny. Każda kategoria ma osobne zapisy, do wyczerpania miejsc. Zasady gry są na stronie kategorii.',
    'Hala sportowa', 'ul. Warszawska 88, Chylice-Kolonia', 'Jaktorów', '882 063 757');

  FOR r IN SELECT * FROM (VALUES
    ('2017',   'Rocznik 2017',    'rocznik 2017',        DATE '2027-02-20', TIME '08:00', '8:00-14:00',  true, 'miejsca'),
    ('open-1', 'OPEN',            'OPEN, 20 lutego',     DATE '2027-02-20', TIME '14:00', '14:00-20:00', false, 'open'),
    ('2016',   'Rocznik 2016',    'rocznik 2016',        DATE '2027-02-21', TIME '08:00', '8:00-14:00',  true, 'miejsca'),
    ('2013',   'Rocznik 2013/14', 'rocznik 2013/14',     DATE '2027-02-21', TIME '14:00', '14:00-20:00', true, 'miejsca'),
    ('2015',   'Rocznik 2015',    'rocznik 2015',        DATE '2027-02-27', TIME '08:00', '8:00-14:00',  true, 'miejsca'),
    ('2018',   'Rocznik 2018',    'rocznik 2018',        DATE '2027-02-27', TIME '14:00', '14:00-20:00', true, 'miejsca'),
    ('2019',   'Rocznik 2019',    'rocznik 2019',        DATE '2027-02-28', TIME '08:00', '8:00-14:00',  true, 'kazdy'),
    ('open-2', 'OPEN',            'OPEN, 28 lutego',     DATE '2027-02-28', TIME '14:00', '14:00-20:00', false, 'open')
  ) AS k(klucz, kategoria, nazwa, dzien, start, blok, dzieci, uklad)
  LOOP
    INSERT INTO turnieje (
      id, organizator_id, nazwa, sport, format, status, widocznosc,
      miejsce_nazwa, miejsce_adres, miasto, data_startu, godzina_startu,
      max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
      liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, mecze_o_miejsca,
      czas_meczu_min, czas_meczu_puchar_min, przerwa_min,
      wpisowe_grosz, wymaga_akceptacji, bez_wynikow,
      cykl_id, kategoria, sklad_ukryty, opis
    ) VALUES (
      md5('bojo-tur-jaktorow-cup-2027-' || r.klucz)::uuid, v_org,
      'Tur Jaktorów Cup: ' || r.nazwa, 'piłka nożna',
      CASE r.uklad WHEN 'kazdy' THEN 'liga' ELSE 'grupy_puchar' END, 'zapisy', v_widocznosc,
      'Hala sportowa', 'ul. Warszawska 88, Chylice-Kolonia', 'Jaktorów', r.dzien, r.start,
      CASE r.uklad WHEN 'kazdy' THEN 9 ELSE 10 END,
      CASE r.uklad WHEN 'kazdy' THEN 4 ELSE 5 END,
      CASE r.uklad WHEN 'kazdy' THEN 8 ELSE 10 END,
      CASE r.uklad WHEN 'kazdy' THEN 4 ELSE 5 END,
      CASE r.uklad WHEN 'kazdy' THEN NULL ELSE 2 END, 2, r.uklad <> 'kazdy', r.uklad = 'miejsca',
      CASE r.uklad WHEN 'miejsca' THEN 10 ELSE 12 END,
      CASE r.uklad WHEN 'miejsca' THEN 12 END, 2,
      v_wpisowe_grosz, true, r.uklad = 'kazdy',
      v_cykl, r.kategoria, r.dzieci,
      'Halowy turniej Tur Jaktorów Cup, ' || r.nazwa || E'. Gramy w godzinach ' || r.blok || E'.\n\n'
      || CASE r.uklad
           WHEN 'miejsca' THEN 'Dwie grupy, mecze grupowe po 10 minut. Potem mecze o miejsca, półfinały, mecz o 3. miejsce i finał po 12 minut.'
           WHEN 'open'    THEN 'Dwie grupy, potem półfinały, mecz o 3. miejsce i finał. Wszystkie mecze po 12 minut.'
           ELSE 'Każdy gra z każdym, mecze po 12 minut, na dwóch mniejszych boiskach. Bez tabeli i klasyfikacji.' END
      || CASE r.uklad WHEN 'kazdy' THEN E'\n\nNa boisku 3 zawodników i bramkarz, w drużynie do 8 osób.'
           ELSE E'\n\nNa boisku 4 zawodników i bramkarz, w drużynie do 10 osób.' END
      || E'\n\nPytania i zgłoszenia także telefonicznie: 882 063 757.'
    );
    -- „Boisko 1” zakłada wyzwalacz (146), rocznik 2019 gra na dwóch.
    IF r.uklad = 'kazdy' THEN
      INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc)
      VALUES (md5('bojo-tur-jaktorow-cup-2027-' || r.klucz)::uuid, 'Boisko 2', 2);
    END IF;
  END LOOP;
END $$;

-- Lista kontrolna: 8 wierszy.
SELECT t.data_startu AS dzien, t.godzina_startu AS start, t.kategoria, t.format, t.max_druzyn,
       t.czas_meczu_min AS mecz_min, t.czas_meczu_puchar_min AS puchar_min,
       (SELECT count(*) FROM turniej_areny a WHERE a.turniej_id = t.id) AS boisk, t.graczy_w_polu AS na_boisku, t.max_zawodnikow AS sklad_do,
       t.wpisowe_grosz / 100 AS wpisowe_zl, t.bez_wynikow, t.sklad_ukryty, t.widocznosc,
       'https://bojo.pl/turnieje/' || t.id || '/panel' AS panel,
       'https://bojo.pl/cykl/' || c.slug AS wspolny_link
  FROM turnieje t JOIN turniej_cykle c ON c.id = t.cykl_id
 WHERE c.slug = 'tur-jaktorow-cup'
 ORDER BY t.data_startu, t.godzina_startu;
