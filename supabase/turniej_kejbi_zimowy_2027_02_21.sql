-- ============================================================================
-- turniej_kejbi_zimowy_2027_02_21.sql
-- Turniej Zimowy KEJBI 2027: roczniki 2018 i 2016 pod jednym linkiem,
-- niedziela 21.02.2027, hala GOS w Pawłowicach, wpisowe 350 zł.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWE turnieje.
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. WYMAGA migracji 223.
-- Wspólna strona: /cykl/turniej-zimowy-kejbi-2027.
--
-- ŹRÓDŁO: plakat i wiadomość organizatora (KEJBI Pawłowice), 2026-12-23.
-- Od organizatora: 6 drużyn od 9:00, 7 drużyn od 13:15, mecze po 12 minut,
-- wpisowe 350 zł, medale dla wszystkich, nagrody.
--
-- ZAŁOŻENIA (organizator ich nie podał, do poprawienia w panelu):
--   • każdy z każdym na jednym boisku,
--   • 2018: 15 meczów, 2 min przerwy: 15 x 14 - 2 = 208 min, koniec 12:28,
--   • 2016: 21 meczów, 1 min przerwy: 21 x 13 - 1 = 272 min, koniec 17:47.
--     Mieści się do 18:00 z wiadomości, NIE do 17:00 z plakatu,
--   • skład do 12 osób (kolumna wymaga liczby); ilu gra na boisku: puste.
-- Adres hali: cenniki i regulaminy GOS (gos.pawlowice.pl).
-- Składy dzieci są ukryte (223).
--
-- WIDOCZNOŚĆ: na razie tylko z linku, na listę: v_widocznosc := 'publiczny'.
--
-- PONOWNE URUCHOMIENIE: stałe identyfikatory, adresy się nie zmieniają. Skrypt
-- ODMAWIA, gdy w którejś kategorii jest już drużyna: nie skasuje zgłoszeń.
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'na_link';  -- na liście: 'publiczny'
  v_wpisowe_grosz      int  := 35000;      -- w groszach: 35000 = 350 zł
  -- ──────────────────────────────────────────────────────────────────────────
  v_cykl uuid := md5('bojo-cykl-turniej-zimowy-kejbi-2027')::uuid;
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

  INSERT INTO turniej_cykle (id, slug, organizator_id, nazwa, opis, miejsce_nazwa, miejsce_adres, miasto)
  VALUES (v_cykl, 'turniej-zimowy-kejbi-2027', v_org, 'Turniej Zimowy KEJBI 2027',
    E'Halowy turniej piłki nożnej dla roczników 2018 i 2016. Organizator: KEJBI Pawłowice.\n\n'
    'Wpisowe 350 zł od drużyny. Każdy rocznik ma osobne zapisy.',
    'Hala GOS Pawłowice', 'ul. Sportowa 14, 43-250 Pawłowice', 'Pawłowice');

  FOR r IN SELECT * FROM (VALUES
    ('2018', TIME '09:00', 6, 2),
    ('2016', TIME '13:15', 7, 1)
  ) AS k(rocznik, start, druzyn, przerwa)
  LOOP
    INSERT INTO turnieje (
      id, organizator_id, nazwa, sport, format, status, widocznosc,
      miejsce_nazwa, miejsce_adres, miasto, data_startu, godzina_startu,
      max_druzyn, min_zawodnikow, max_zawodnikow,
      czas_meczu_min, przerwa_min, wpisowe_grosz, wymaga_akceptacji,
      cykl_id, kategoria, sklad_ukryty, opis
    ) VALUES (
      md5('bojo-turniej-zimowy-kejbi-2027-' || r.rocznik)::uuid, v_org,
      'Turniej Zimowy KEJBI 2027: rocznik ' || r.rocznik, 'piłka nożna',
      'liga', 'zapisy', v_widocznosc,
      'Hala GOS Pawłowice', 'ul. Sportowa 14, 43-250 Pawłowice', 'Pawłowice',
      DATE '2027-02-21', r.start,
      r.druzyn, 1, 12,
      12, r.przerwa, v_wpisowe_grosz, true,
      v_cykl, 'Rocznik ' || r.rocznik, true,
      'Halowy turniej piłki nożnej dla rocznika ' || r.rocznik || E'. Organizator: KEJBI Pawłowice.\n\n'
      || 'Gra ' || r.druzyn || E' drużyn, każda z każdą, mecze po 12 minut.\n\n'
      || E'Nagrody:\n'
      || E'• medale dla wszystkich zawodników\n'
      || E'• nagrody dla 3 najlepszych drużyn\n'
      || E'• puchar dla zwycięzcy turnieju\n'
      || E'• puchary dla MVP turnieju i króla strzelców\n'
      || E'• wyróżnienia dla MVP pozostałych drużyn\n\n'
      || 'Wpisowe: 350 zł od drużyny.'
    );
  END LOOP;
END $$;

-- Lista kontrolna: 2 wiersze.
SELECT t.kategoria, t.godzina_startu AS start, t.max_druzyn AS druzyn, t.czas_meczu_min AS mecz_min,
       t.przerwa_min, t.wpisowe_grosz / 100 AS wpisowe_zl, t.widocznosc,
       (SELECT count(*) FROM turniej_areny a WHERE a.turniej_id = t.id) AS boisk,
       'https://bojo.pl/turnieje/' || t.id || '/panel' AS panel,
       'https://bojo.pl/cykl/' || c.slug AS wspolny_link
  FROM turnieje t JOIN turniej_cykle c ON c.id = t.cykl_id
 WHERE c.slug = 'turniej-zimowy-kejbi-2027'
 ORDER BY t.godzina_startu;
