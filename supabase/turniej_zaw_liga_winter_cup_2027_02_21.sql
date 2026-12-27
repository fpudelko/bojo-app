-- ============================================================================
-- turniej_zaw_liga_winter_cup_2027_02_21.sql
-- ZAW.LIGA Winter Cup (Zawierciańska Liga Szóstek), Orlik w Zawierciu,
-- niedziela 21.02.2027, 16 drużyn, wpisowe 350 zł.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej.
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz.
--
-- ŹRÓDŁO: plakat i post organizatora na Instagramie (2026-12-27).
-- Zapisy dopiero ruszyły, więc turniej startuje z OTWARTYMI zapisami i BEZ
-- drużyn. Losowanie i terminarz organizator robi potem w panelu.
--
-- ZAŁOŻENIA (plakat ich nie podaje, do poprawienia w panelu):
--   • start 9:00 (kolumna wymaga godziny; opis mówi, że to do potwierdzenia),
--   • gra 5+1, bo to liga szóstek; skład 6-12 osób,
--   • 4 grupy po 4, dwie najlepsze do ćwierćfinałów, mecz o 3. miejsce,
--   • mecz 10 min, 2 min przerwy, jedno boisko: 24 + 8 = 32 mecze,
--     32 x 12 = 384 min, czyli koniec około 15:25.
-- Post nie mówi, KTÓRY to Orlik, dlatego bez adresu i bez obiektu z katalogu.
--
-- WIDOCZNOŚĆ: na razie tylko z linku, do potwierdzenia przez organizatora.
-- Na listę turniejów: przełącznik w panelu albo v_widocznosc := 'publiczny'.
--
-- PONOWNE URUCHOMIENIE: stały identyfikator, adres się nie zmienia. Skrypt
-- ODMAWIA, gdy jest już jakakolwiek drużyna: nie skasuje zgłoszeń.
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
BEGIN
  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users: zaloguj się raz do Bojo i uruchom ponownie.', v_email_organizatora;
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_druzyny WHERE turniej_id = v_turniej) THEN
    RAISE EXCEPTION 'Są już zgłoszone drużyny. Skrypt niczego nie skasuje, zmiany rób w panelu.';
  END IF;
  DELETE FROM turnieje WHERE id = v_turniej;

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
    'Godzina startu i format rozgrywek są wstępne, organizator jeszcze je potwierdzi.\n\n'
    'Pytania i zgłoszenia także SMS-em: 798 362 039.'
  );
END $$;

-- Lista kontrolna: 1 wiersz.
SELECT nazwa, status, widocznosc, data_startu, godzina_startu, max_druzyn,
       wpisowe_grosz / 100 AS wpisowe_zl,
       'https://bojo.pl/turnieje/' || id AS adres,
       'https://bojo.pl/turnieje/' || id || '/panel' AS panel
  FROM turnieje
 WHERE id = md5('bojo-turniej-zaw-liga-winter-cup-2027-02-21')::uuid;
