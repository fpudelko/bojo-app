-- ============================================================================
-- turniej_kejbi_zimowy_2027_02_21.sql
-- Turniej Zimowy KEJBI 2027: roczniki 2018 i 2016 pod jednym linkiem,
-- niedziela 21.02.2027, hala GOS w Pawłowicach, wpisowe 350 zł.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWE turnieje.
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. WYMAGA migracji 223.
-- Wspólna strona: /cykl/turniej-zimowy-kejbi-2027.
--
-- ŹRÓDŁO: plakat i wiadomości organizatora (KEJBI Pawłowice), 2026-12-23 i 27.
--   • każdy z każdym na jednym boisku, 4+1, do 10 osób w drużynie, wpisowe 350 zł,
--   • 2018: 6 drużyn od 9:00, mecze 12 min, 2 min przerwy: 15 x 14 - 2 = 208 min,
--     koniec 12:28. Drużyn jeszcze nie ma, zapisy otwarte,
--   • 2016: 7 drużyn od 13:15, mecze 11 min, 1 min przerwy: 21 x 12 - 1 = 251 min,
--     koniec 17:26, czyli 34 min na dekorację do 18:00. Komplet drużyn (niżej).
-- ZAŁOŻENIE: długość przerw (organizator jej nie podał).
-- Adres hali: cenniki i regulaminy GOS (gos.pawlowice.pl).
-- Składy dzieci są ukryte (223).
--
-- WIDOCZNOŚĆ: na razie tylko z linku, na listę: v_widocznosc := 'publiczny'.
--
-- PONOWNE URUCHOMIENIE: niczego nie kasuje. Poprawia zasady i opisy, zostawia
-- okładkę, widoczność, organizatora i zgłoszone drużyny, dopisuje brakujące
-- drużyny rocznika 2016 (po nazwie). ODMAWIA, gdy terminarz jest już ułożony.
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'na_link';  -- na liście: 'publiczny'
  v_wpisowe_grosz      int  := 35000;      -- w groszach: 35000 = 350 zł
  -- ──────────────────────────────────────────────────────────────────────────
  v_cykl uuid := md5('bojo-cykl-turniej-zimowy-kejbi-2027')::uuid;
  v_2016 uuid := md5('bojo-turniej-zimowy-kejbi-2027-2016')::uuid;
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
  IF EXISTS (SELECT 1 FROM turniej_mecze m JOIN turnieje t ON t.id = m.turniej_id WHERE t.cykl_id = v_cykl) THEN
    RAISE EXCEPTION 'Terminarz jest już ułożony. Zmiany rób w panelu.';
  END IF;

  INSERT INTO turniej_cykle (id, slug, organizator_id, nazwa, opis, miejsce_nazwa, miejsce_adres, miasto, telefon_zgloszen)
  VALUES (v_cykl, 'turniej-zimowy-kejbi-2027', v_org, 'Turniej Zimowy KEJBI 2027',
    E'Halowy turniej piłki nożnej dla roczników 2018 i 2016. Organizator: KEJBI Pawłowice.\n\n'
    'Wpisowe 350 zł od drużyny. Każdy rocznik ma osobne zapisy.',
    'Hala GOS Pawłowice', 'ul. Sportowa 14, 43-250 Pawłowice', 'Pawłowice', '513 302 315')
  ON CONFLICT (id) DO UPDATE SET opis = EXCLUDED.opis, telefon_zgloszen = EXCLUDED.telefon_zgloszen;

  FOR r IN SELECT * FROM (VALUES
    ('2018', TIME '09:00', 6, 12, 2),
    ('2016', TIME '13:15', 7, 11, 1)
  ) AS k(rocznik, start, druzyn, mecz, przerwa)
  LOOP
    INSERT INTO turnieje (
      id, organizator_id, nazwa, sport, format, status, widocznosc,
      miejsce_nazwa, miejsce_adres, miasto, data_startu, godzina_startu,
      max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
      czas_meczu_min, przerwa_min, wpisowe_grosz, wymaga_akceptacji,
      cykl_id, kategoria, sklad_ukryty, opis
    ) VALUES (
      md5('bojo-turniej-zimowy-kejbi-2027-' || r.rocznik)::uuid, v_org,
      'Turniej Zimowy KEJBI 2027: rocznik ' || r.rocznik, 'piłka nożna',
      'liga', 'zapisy', v_widocznosc,
      'Hala GOS Pawłowice', 'ul. Sportowa 14, 43-250 Pawłowice', 'Pawłowice',
      DATE '2027-02-21', r.start,
      r.druzyn, 1, 10, 5,
      r.mecz, r.przerwa, v_wpisowe_grosz, true,
      v_cykl, 'Rocznik ' || r.rocznik, true,
      'Halowy turniej piłki nożnej dla rocznika ' || r.rocznik || E'. Organizator: KEJBI Pawłowice.\n\n'
      || 'Gra ' || r.druzyn || E' drużyn, każda z każdą, mecze po ' || r.mecz || E' minut.\n\n'
      || E'Na boisku 4 zawodników i bramkarz, w drużynie do 10 osób.\n\n'
      || E'Nagrody:\n'
      || E'• medale dla wszystkich zawodników\n'
      || E'• nagrody dla 3 najlepszych drużyn\n'
      || E'• puchar dla zwycięzcy turnieju\n'
      || E'• puchary dla MVP turnieju i króla strzelców\n'
      || E'• wyróżnienia dla MVP pozostałych drużyn\n\n'
      || E'Wpisowe: 350 zł od drużyny.\n\n'
      || 'Pytania i zgłoszenia także telefonicznie: 513 302 315.'
    )
    ON CONFLICT (id) DO UPDATE SET
      max_zawodnikow = EXCLUDED.max_zawodnikow, graczy_w_polu = EXCLUDED.graczy_w_polu,
      czas_meczu_min = EXCLUDED.czas_meczu_min, przerwa_min = EXCLUDED.przerwa_min,
      opis = EXCLUDED.opis;
  END LOOP;

  -- Rocznik 2016: komplet drużyn od organizatora.
  FOR r IN SELECT * FROM (VALUES
    (1, 'Football Hearts Academy'),
    (2, 'KEJBI Pawłowice 1'),
    (3, 'KEJBI 2'),
    (4, 'GKS Jastrzębie'),
    (5, 'Forteca Świerklany'),
    (6, 'Polonia Niewiadom'),
    (7, 'MRKS Czechowice-Dziedzice')
  ) AS d(nr, nazwa) ORDER BY nr
  LOOP
    IF NOT EXISTS (SELECT 1 FROM turniej_druzyny
                    WHERE turniej_id = v_2016 AND lower(btrim(nazwa)) = lower(r.nazwa)) THEN
      INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
      VALUES (v_2016, r.nazwa, 'przyjeta', r.nr, true, now());
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = v_2016 AND status = 'przyjeta') > 7 THEN
    RAISE EXCEPTION 'Rocznik 2016 miałby ponad 7 drużyn. Nic nie zapisano, sprawdź listę w panelu.';
  END IF;
END $$;

-- Lista kontrolna: 2 wiersze.
SELECT t.kategoria, t.godzina_startu AS start, t.max_druzyn AS miejsc,
       (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id AND d.status = 'przyjeta') AS druzyn, t.czas_meczu_min AS mecz_min,
       t.przerwa_min, t.wpisowe_grosz / 100 AS wpisowe_zl, t.widocznosc,
       (SELECT count(*) FROM turniej_areny a WHERE a.turniej_id = t.id) AS boisk,
       'https://bojo.pl/turnieje/' || t.id || '/panel' AS panel,
       'https://bojo.pl/cykl/' || c.slug AS wspolny_link
  FROM turnieje t JOIN turniej_cykle c ON c.id = t.cykl_id
 WHERE c.slug = 'turniej-zimowy-kejbi-2027'
 ORDER BY t.godzina_startu;
