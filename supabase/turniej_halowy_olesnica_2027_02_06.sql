-- ============================================================================
-- turniej_halowy_olesnica_2027_02_06.sql
-- Halowy turniej w Oleśnicy, sobota 6.02.2027: Skrzat 2020/21 i Żak 2018/19
-- pod wspólnym linkiem oraz osobno wieczorny turniej 6 drużyn z terminarzem.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWE turnieje.
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. WYMAGA migracji 223 i 227.
--
-- ŹRÓDŁO: post organizatora na Facebooku (2026-12-30) i dwa zdjęcia ekranu
-- meinturnierplan.de z terminarzem.
--
-- DZIECI: post podaje tylko datę, miasto, kategorie, telefon i medal dla
-- każdego. ZAŁOŻENIA do potwierdzenia (zmiana w panelu): start 9:00, każdy
-- z każdym, mecz 10 min i 2 min przerwy, limit 8 drużyn, skład do 10 osób,
-- bez wyników i tabeli. Zapisy otwarte, składy dzieci ukryte (223).
--
-- WIECZÓR: drużyny, grupy, pary i godziny przepisane ze zdjęć. Zdjęcia NIE
-- mają daty: 6.02 to założenie, dlatego turniej stoi poza wspólną stroną.
-- Czas meczu 15 min też jest założeniem (odstępy w terminarzu: 17-20 min).
-- Grupy grają z rewanżem, potem 3-3 o 5. miejsce, 2-2 o 3. miejsce, 1-1 finał.
--
-- Wszystko „tylko z linku”. PONOWNE URUCHOMIENIE: odmawia, niczego nie kasuje.
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'na_link';     -- na liście turniejów: 'publiczny'
  v_data_wieczor       date := '2027-02-06';  -- ZAŁOŻENIE: zdjęcia nie mają daty
  -- ──────────────────────────────────────────────────────────────────────────
  v_cykl    uuid := md5('bojo-cykl-halowy-olesnica-2027-02-06')::uuid;
  v_wieczor uuid := md5('bojo-turniej-halowy-olesnica-wieczor-2027-02-06')::uuid;
  v_org     uuid;
  v_arena   uuid;
  v_ga      uuid;
  v_gb      uuid;
BEGIN
  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users.', v_email_organizatora;
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_cykle WHERE id = v_cykl)
     OR EXISTS (SELECT 1 FROM turnieje WHERE id = v_wieczor) THEN
    RAISE EXCEPTION 'Te turnieje już istnieją. Zmiany rób w panelu.';
  END IF;
  -- Wyzwalacz z 145 pozwala ustawić grupę tylko organizatorowi.
  PERFORM set_config('request.jwt.claim.sub', v_org::text, true);

  -- ── Dzieci: wspólna strona i dwie kategorie ──────────────────────────────
  INSERT INTO turniej_cykle (id, slug, organizator_id, nazwa, opis, miasto, telefon_zgloszen)
  VALUES (v_cykl, 'halowy-turniej-olesnica', v_org, 'Halowy turniej w Oleśnicy',
    E'Halowy turniej piłki nożnej dla dzieci, sobota 6 lutego 2027.\n\n'
    'Dwie kategorie: Skrzat (2020/21) i Żak (2018/19), każda ma osobne zapisy. '
    'Każdy zawodnik otrzyma medal za sportową rywalizację.\n\n'
    'Godzina startu i adres hali są do potwierdzenia przez organizatora.',
    'Oleśnica', '608 788 907');

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, czas_meczu_min, przerwa_min,
    wpisowe_grosz, wpisowe_bez_kwoty, wymaga_akceptacji, bez_wynikow,
    cykl_id, kategoria, sklad_ukryty, opis
  )
  SELECT md5('bojo-turniej-halowy-olesnica-2027-02-06-' || k.klucz)::uuid, v_org,
         'Halowy turniej w Oleśnicy: ' || k.kategoria, 'piłka nożna', 'liga', 'zapisy', v_widocznosc,
         'Hala sportowa', 'Oleśnica', '2027-02-06', '09:00',
         8, 1, 10, 10, 2,
         0, true, true, true,
         v_cykl, k.kategoria, true,
         'Halowy turniej piłki nożnej, kategoria ' || k.kategoria || E'.\n\n'
         'Każdy zawodnik otrzyma medal za sportową rywalizację.\n\n'
         'Są jeszcze wolne miejsca. Trener może zgłosić drużynę na tej stronie albo telefonicznie, 608 788 907. '
         'Lista drużyn zgłoszonych wcześniej będzie uzupełniona.\n\n'
         'Godzina startu, adres hali i zasady gry są do potwierdzenia przez organizatora.'
    FROM (VALUES ('skrzat', 'Skrzat 2020/21'), ('zak', 'Żak 2018/19')) AS k(klucz, kategoria);

  -- ── Wieczór: 6 drużyn, 15 meczów ─────────────────────────────────────────
  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, mecze_o_miejsca,
    czas_meczu_min, przerwa_min, karne_przy_remisie,
    wpisowe_grosz, wpisowe_bez_kwoty, opis
  ) VALUES (
    v_wieczor, v_org, 'Halowy turniej w Oleśnicy: wieczór', 'piłka nożna',
    'grupy_puchar', 'zamkniete_zapisy', v_widocznosc,
    'Hala sportowa', 'Oleśnica', v_data_wieczor, '17:00',
    6, 1, 12,
    2, 1, true, true,
    15, 3, true,
    0, true,
    E'Halowy turniej piłki nożnej, 6 drużyn w dwóch grupach.\n\n'
    'W grupie każdy gra z każdym dwa razy. Potem trzecie drużyny grają o 5. miejsce, '
    'drugie o 3. miejsce, a zwycięzcy grup w finale o 21:12.'
  );

  INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (v_wieczor, 'A') RETURNING id INTO v_ga;
  INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (v_wieczor, 'B') RETURNING id INTO v_gb;
  SELECT id INTO v_arena FROM turniej_areny WHERE turniej_id = v_wieczor ORDER BY kolejnosc LIMIT 1;

  INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
  SELECT v_wieczor, d.nazwa, 'przyjeta', CASE d.gr WHEN 'A' THEN v_ga ELSE v_gb END, d.nr, true, now()
    FROM (VALUES
      ('A', 1, 'Truussarrdi'), ('A', 2, 'Kazik Team'), ('A', 3, 'Piątkowi Kopacze Dobroszyce'),
      ('B', 1, 'FB Team'),     ('B', 2, 'WKS Kątna'),  ('B', 3, 'Nieznana drużyna')
    ) AS d(gr, nr, nazwa);

  INSERT INTO turniej_mecze (turniej_id, numer, faza, grupa_id, kolejka, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at)
  SELECT v_wieczor, m.nr, 'grupa', a.grupa_id, (m.nr + 1) / 2, a.id, b.id, v_arena,
         (v_data_wieczor + m.godz::time) AT TIME ZONE 'Europe/Warsaw'
    FROM (VALUES
      ( 1, '17:00', 'Kazik Team',                  'Piątkowi Kopacze Dobroszyce'),
      ( 2, '17:18', 'WKS Kątna',                   'Nieznana drużyna'),
      ( 3, '17:36', 'Truussarrdi',                 'Kazik Team'),
      ( 4, '17:54', 'FB Team',                     'WKS Kątna'),
      ( 5, '18:12', 'Piątkowi Kopacze Dobroszyce', 'Truussarrdi'),
      ( 6, '18:30', 'Nieznana drużyna',            'FB Team'),
      ( 7, '18:48', 'Piątkowi Kopacze Dobroszyce', 'Kazik Team'),
      ( 8, '19:06', 'Nieznana drużyna',            'WKS Kątna'),
      ( 9, '19:24', 'Kazik Team',                  'Truussarrdi'),
      (10, '19:42', 'WKS Kątna',                   'FB Team'),
      (11, '20:00', 'Truussarrdi',                 'Piątkowi Kopacze Dobroszyce'),
      (12, '20:18', 'FB Team',                     'Nieznana drużyna')
    ) AS m(nr, godz, a, b)
    JOIN turniej_druzyny a ON a.turniej_id = v_wieczor AND a.nazwa = m.a
    JOIN turniej_druzyny b ON b.turniej_id = v_wieczor AND b.nazwa = m.b;

  INSERT INTO turniej_mecze (
    turniej_id, numer, faza, kolejka, pozycja_w_drabince, arena_id, zaplanowany_at, czas_gry_min,
    zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce)
  SELECT v_wieczor, m.nr, m.faza, m.kolejka, m.poz, v_arena,
         (v_data_wieczor + m.godz::time) AT TIME ZONE 'Europe/Warsaw', 15,
         v_ga, m.miejsce, v_gb, m.miejsce
    FROM (VALUES
      (13, '20:38', 'o_miejsce',   7, NULL::int, 3),
      (14, '20:55', 'o_3_miejsce', 7, 1,         2),
      (15, '21:12', 'final',       8, 1,         1)
    ) AS m(nr, godz, faza, kolejka, poz, miejsce);

  IF (SELECT count(*) FROM turniej_mecze WHERE turniej_id = v_wieczor) <> 15 THEN
    RAISE EXCEPTION 'Oczekiwano 15 meczów.';
  END IF;
END $$;

-- Lista kontrolna: 3 wiersze (Skrzat i Żak po 0 drużyn i meczów, wieczór 6 i 15).
SELECT t.nazwa, t.data_startu, t.godzina_startu, t.status,
       (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id) AS druzyn,
       (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id) AS meczow,
       coalesce('https://bojo.pl/cykl/' || c.slug, 'https://bojo.pl/turnieje/' || t.id) AS link,
       'https://bojo.pl/turnieje/' || t.id || '/panel' AS panel
  FROM turnieje t LEFT JOIN turniej_cykle c ON c.id = t.cykl_id
 WHERE c.slug = 'halowy-turniej-olesnica'
    OR t.id = md5('bojo-turniej-halowy-olesnica-wieczor-2027-02-06')::uuid
 ORDER BY t.godzina_startu, t.nazwa;
