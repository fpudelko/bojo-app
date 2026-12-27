-- ============================================================================
-- turniej_zaw_liga_winter_cup_2027_02_21.sql
-- ZAW.LIGA Winter Cup (Zawierciańska Liga Szóstek), Orlik w Zawierciu,
-- niedziela 21.02.2027, 16 drużyn, wpisowe 350 zł.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej.
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz.
--
-- ŹRÓDŁO: plakat i post organizatora na Instagramie (2026-12-27).
-- Lista 13 drużyn i format (mecz 10 min, 4 grupy po 4, każdy z każdym, dwie
-- z grupy do pucharu) od organizatora z 2026-12-27. Brakuje 3 drużyn, więc
-- zapisy zostają OTWARTE. Losowanie i terminarz organizator robi w panelu.
--
-- ZAŁOŻENIA (plakat ich nie podaje, do poprawienia w panelu):
--   • start 9:00 (kolumna wymaga godziny; opis mówi, że to do potwierdzenia),
--   • gra 5+1, bo to liga szóstek; skład 6-12 osób,
--   • mecz o 3. miejsce, 2 min przerwy, jedno boisko: 24 + 8 = 32 mecze,
--     32 x 12 = 384 min, czyli koniec około 15:25.
-- Post nie mówi, KTÓRY to Orlik, dlatego bez adresu i bez obiektu z katalogu.
--
-- WIDOCZNOŚĆ: na razie tylko z linku, do potwierdzenia przez organizatora.
-- Na listę turniejów: przełącznik w panelu albo v_widocznosc := 'publiczny'.
--
-- PONOWNE URUCHOMIENIE: niczego nie kasuje. Istniejący turniej zostaje,
-- a dopisują się tylko drużyny z listy, których jeszcze nie ma (po nazwie).
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'na_link';   -- na liście: 'publiczny'
  v_start              time := '09:00';     -- ZAŁOŻENIE, brak na plakacie
  v_czas_meczu         int  := 10;
  v_przerwa            int  := 2;
  -- ──────────────────────────────────────────────────────────────────────────
  v_turniej uuid := md5('bojo-turniej-zaw-liga-winter-cup-2027-02-21')::uuid;
  v_org     uuid;
  r         record;
BEGIN
  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users: zaloguj się raz do Bojo i uruchom ponownie.', v_email_organizatora;
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej)
     OR EXISTS (SELECT 1 FROM turniej_grupy WHERE turniej_id = v_turniej) THEN
    RAISE EXCEPTION 'Grupy albo terminarz są już ułożone. Drużyny dopisuj w panelu.';
  END IF;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, czas_meczu_min, przerwa_min,
    punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, wymaga_akceptacji, tryb_meczow, opis
  ) VALUES (
    v_turniej, v_org,
    'ZAW.LIGA Winter Cup', 'piłka nożna', 'grupy_puchar', 'zapisy', v_widocznosc,
    'Orlik w Zawierciu', 'Zawiercie', '2027-02-21', v_start,
    16, 6, 12, 6,
    4, 2, true, v_czas_meczu, v_przerwa,
    3, 1, true,
    35000, true, 'reczny',
    E'Zimowy turniej Zawierciańskiej Ligi Szóstek na Orliku w Zawierciu.\n\n'
    '• Miejsca dla 16 drużyn\n'
    '• Wpisowe: 350 zł od drużyny\n'
    '• Przepustka na Puchar Polski Socca\n'
    '• Nagrody indywidualne dla zawodników\n\n'
    'O udziale decyduje kolejność zgłoszeń i potwierdzenie wpłaty.\n\n'
    'Cztery grupy po 4 drużyny, każdy z każdym, mecze po 10 minut. Dwie najlepsze drużyny z grupy wychodzą do fazy pucharowej.\n\n'
    'Godzina startu jest wstępna, organizator jeszcze ją potwierdzi.\n\n'
    'Pytania i zgłoszenia także SMS-em: 798 362 039.'
  )
  ON CONFLICT (id) DO NOTHING;

  -- Turniej założony pierwszą wersją skryptu: format przestał być wstępny.
  UPDATE turnieje SET opis = replace(opis,
    'Godzina startu i format rozgrywek są wstępne, organizator jeszcze je potwierdzi.',
    E'Cztery grupy po 4 drużyny, każdy z każdym, mecze po 10 minut. Dwie najlepsze drużyny z grupy wychodzą do fazy pucharowej.\n\n'
    'Godzina startu jest wstępna, organizator jeszcze ją potwierdzi.')
   WHERE id = v_turniej;

  FOR r IN SELECT * FROM (VALUES
    (1,  'MKS Poręba'),
    (2,  'Aldach'),
    (3,  'Shadows Myszków'),
    (4,  'Wiadro Pilica'),
    (5,  'Goat Junajted'),
    (6,  'Gambler Siewierz'),
    (7,  'SC Bielszowice'),
    (8,  'FC Kochicka'),
    (9,  'BKS Jurek'),
    (10, 'GKT x NFC'),
    (11, 'Electrico-Work'),
    (12, 'Playmakerzy Socca Wrocław'),
    (13, 'Rozkład Jazdy Częstochowa')
  ) AS t(nr, nazwa) ORDER BY nr
  LOOP
    IF NOT EXISTS (SELECT 1 FROM turniej_druzyny
                    WHERE turniej_id = v_turniej AND lower(btrim(nazwa)) = lower(r.nazwa)) THEN
      INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
      VALUES (v_turniej, r.nazwa, 'przyjeta', r.nr, true, now());
    END IF;
  END LOOP;

  IF (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = v_turniej AND status = 'przyjeta') > 16 THEN
    RAISE EXCEPTION 'Wyszłoby ponad 16 przyjętych drużyn. Nic nie zapisano, sprawdź listę w panelu.';
  END IF;
END $$;

-- Lista kontrolna: 13 wierszy (więcej, jeśli ktoś zgłosił się sam).
SELECT d.rozstawienie AS nr, d.nazwa, d.status,
       'https://bojo.pl/turnieje/' || d.turniej_id AS adres,
       'https://bojo.pl/turnieje/' || d.turniej_id || '/panel' AS panel
  FROM turniej_druzyny d
 WHERE d.turniej_id = md5('bojo-turniej-zaw-liga-winter-cup-2027-02-21')::uuid
 ORDER BY d.rozstawienie NULLS LAST;
