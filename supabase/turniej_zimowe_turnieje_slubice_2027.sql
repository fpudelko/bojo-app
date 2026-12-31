-- ============================================================================
-- turniej_zimowe_turnieje_slubice_2027.sql
-- Zimowe turnieje na sztucznej trawie, Słubice (100-lecie Stadionu
-- Olimpijskiego): 4 kategorie pod jednym linkiem, luty-marzec 2027.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWE turnieje.
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. WYMAGA migracji 223 i 231.
-- Wspólna strona: /cykl/zimowe-turnieje-slubice-2027.
--
-- ŹRÓDŁO: plakat, post na Facebooku i wiadomości organizatora (Global Sport
-- Agency), 2026-12-29:
--   • Junior Młodszy, Trampkarz i Młodzik po 8 drużyn, Orlik do 16,
--   • wolne miejsca: Junior Młodszy (5 z 8) i Orlik (10 z 16),
--   • 400 zł od zespołu; pobyt z noclegiem 400 zł od osoby, trener gratis.
-- Nazwy drużyn odczytane z herbów na plakacie. Hat Trick jest w Orliku dwa
-- razy, więc przyjęte jako dwie drużyny. Nowa Sól i Skwierzyna: herby nie
-- podają miasta, wzięte z listy drużyn poprzedniej edycji (slubice24.pl).
-- Podpis „Organizuje …” ukryty (231): konto zakładające nie jest organizatorem.
--
-- ZAŁOŻENIA (do potwierdzenia u organizatora, zmiana w panelu):
--   • start w piątek o 16:00, jak w poprzedniej edycji (slubice24.pl, 2025),
--   • 2 grupy (Orlik 4), po 2 drużyny do pucharu, mecz o 3. miejsce,
--     mecze po 20 min z 5 min przerwy, skład do 20 osób.
-- Założeń o zasadach gry NIE MA w opisie. Składy dzieci są ukryte (223).
-- Boiska ze sztuczną trawą nie da się wskazać w katalogu, więc bez field_id.
--
-- PONOWNE URUCHOMIENIE: odmawia, gdy strona już istnieje. Niczego nie kasuje.
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'na_link';  -- na liście turniejów: 'publiczny'
  -- ──────────────────────────────────────────────────────────────────────────
  v_cykl    uuid := md5('bojo-cykl-zimowe-turnieje-slubice-2027')::uuid;
  v_koszty  text := E'Koszt:\n'
    '• 400 zł od zespołu\n'
    '• pobyt z noclegiem: 400 zł od osoby, od obiadu w piątek do obiadu w niedzielę, trener gratis\n\n'
    'Pytania i zgłoszenia także: 605 533 391, globalsportagency@wp.pl.';
  v_turniej uuid;
  v_org     uuid;
  r         record;
BEGIN
  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users.', v_email_organizatora;
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_cykle WHERE id = v_cykl) THEN
    RAISE EXCEPTION 'Te turnieje już istnieją. Zmiany rób w panelu każdej kategorii.';
  END IF;

  INSERT INTO turniej_cykle (id, slug, organizator_id, nazwa, opis, miejsce_nazwa, miejsce_adres, miasto, telefon_zgloszen, organizator_widoczny)
  VALUES (v_cykl, 'zimowe-turnieje-slubice-2027', v_org, 'Zimowe turnieje na sztucznej trawie, Słubice 2027',
    E'Turnieje piłki nożnej w ramach obchodów 100-lecia Stadionu Olimpijskiego w Słubicach. Organizator: Global Sport Agency.\n\n'
    || E'Wolne miejsca są w kategoriach Junior Młodszy i Orlik. Każda kategoria ma osobne zapisy.\n\n' || v_koszty,
    'SOSiR Słubice', 'ul. Sportowa 1, 69-100 Słubice', 'Słubice', '605 533 391', false);

  FOR r IN SELECT * FROM (VALUES
    ('junior-mlodszy', 'Junior Młodszy', '2010-2011', DATE '2027-02-12', 8, 2, ARRAY[
      'Berliner Sport-Club', 'MKS Ilanka Rzepin', 'ARS Football',
      'KS Karkonosze Jelenia Góra', 'TS Przylep Zielona Góra']),
    ('trampkarz', 'Trampkarz', '2012-2013', DATE '2027-03-05', 8, 2, ARRAY[
      'Hat Trick Nowa Sól', 'Pogoń Skwierzyna', 'AS Orlik Kaźmierz', 'MKS Ilanka Rzepin',
      'MKS Polonia Słubice', 'MKP Carina Gubin', 'UKS Czwórka Kostrzyn nad Odrą', 'Szamotulski KS']),
    ('mlodzik', 'Młodzik', '2014-2015', DATE '2027-03-12', 8, 2, ARRAY[
      'KS Promień Żary', 'Hat Trick Nowa Sól', 'UKS Polonia Słubice', 'MKS Ilanka Rzepin',
      'Lubuska Akademia Piłkarska', 'AS Orlik Kaźmierz', 'KP Progres Gorzów Wlkp.', 'MLUKS Dwójka MOS Gubin']),
    ('orlik', 'Orlik', '2015-2016', DATE '2027-03-19', 16, 4, ARRAY[
      'Hat Trick Nowa Sól I', 'Łomnica', 'Hat Trick Nowa Sól II', 'UKS Polonia Słubice',
      'MKS Ilanka Rzepin', 'KS Promień Żary', 'MLUKS Dwójka MOS Gubin', 'Lubuska Akademia Piłkarska',
      'UKS Celuloza Kostrzyn nad Odrą', 'KP Warta Gorzów Wlkp.'])
  ) AS k(klucz, nazwa, roczniki, piatek, miejsc, grup, druzyny)
  LOOP
    v_turniej := md5('bojo-zimowe-turnieje-slubice-2027-' || r.klucz)::uuid;
    INSERT INTO turnieje (
      id, organizator_id, nazwa, sport, format, status, widocznosc,
      miejsce_nazwa, miejsce_adres, miasto, data_startu, data_konca, godzina_startu,
      max_druzyn, min_zawodnikow, max_zawodnikow,
      liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, czas_meczu_min, przerwa_min,
      wpisowe_grosz, wymaga_akceptacji, cykl_id, kategoria, sklad_ukryty, organizator_widoczny, opis
    ) VALUES (
      v_turniej, v_org,
      'Zimowy turniej Słubice 2027: ' || r.nazwa, 'piłka nożna',
      'grupy_puchar', 'zapisy', v_widocznosc,
      'SOSiR Słubice', 'ul. Sportowa 1, 69-100 Słubice', 'Słubice', r.piatek, r.piatek + 2, '16:00',
      r.miejsc, 1, 20,
      r.grup, 2, true, 20, 5,
      40000, true, v_cykl, r.nazwa || ' (' || r.roczniki || ')', true, false,
      'Turniej na sztucznej trawie dla roczników ' || r.roczniki
      || E', w ramach obchodów 100-lecia Stadionu Olimpijskiego w Słubicach. Organizator: Global Sport Agency.\n\n'
      || E'Godziny meczów i zasady gry są wstępne, organizator jeszcze je potwierdzi.\n\n' || v_koszty
    );

    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
    SELECT v_turniej, d.nazwa, 'przyjeta', d.nr, true, now()
      FROM unnest(r.druzyny) WITH ORDINALITY AS d(nazwa, nr);
  END LOOP;
END $$;

-- Lista kontrolna: 4 wiersze, drużyny 5/8, 8/8, 8/8, 10/16.
SELECT t.kategoria, t.data_startu AS od, t.data_konca AS "do",
       (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id AND d.status = 'przyjeta')
         || '/' || t.max_druzyn AS druzyny, t.widocznosc,
       'https://bojo.pl/turnieje/' || t.id || '/panel' AS panel,
       'https://bojo.pl/cykl/' || c.slug AS wspolny_link
  FROM turnieje t JOIN turniej_cykle c ON c.id = t.cykl_id
 WHERE c.slug = 'zimowe-turnieje-slubice-2027'
 ORDER BY t.data_startu;
