-- ============================================================================
-- turniej_sportcamp_polska_rocznik2015_paczkow_2027_01_09.sql
-- Turniej Piłkarski SportCamp Polska, rocznik 2015, Paczków,
-- sobota 9.01.2027, 8:00. 8 drużyn: 7 potwierdzonych, jedno wolne miejsce.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej.
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. WYMAGA migracji 227.
--
-- ŹRÓDŁO: plakat i post organizatora na Facebooku (2026-12-28), numer
-- telefonu do zgłoszeń z tego samego posta.
--
-- ZAPISY SĄ OTWARTE: organizator szuka ósmej drużyny, więc trener może ją
-- zgłosić z linku, a zgłoszenie czeka na akceptację w panelu.
--
-- BEZ GRUP I MECZÓW: podziału na grupy plakat nie podaje. Po dojściu ósmej
-- drużyny: panel → grupy → terminarz.
--
-- ZAŁOŻENIA (do potwierdzenia u organizatora, zmiana w panelu):
--   • 2 grupy po 4, półfinały, mecz o 3. miejsce, finał i mecze o 5. i 7.
--     miejsce, mecze po 12 min z 2 min przerwy, jedno boisko,
--   • skład do 12 osób; liczby graczy na boisku nie podajemy,
--   • hala GCSiR przy Wojska Polskiego 45a (plakat mówi tylko „Paczków”,
--     a GCSiR jest wśród partnerów). Nie ma jej w katalogu, więc bez field_id,
--   • wpisowe bez kwoty (204): post o nim nie wspomina.
-- Założeń o zasadach gry NIE MA w opisie. Składy dzieci są ukryte (223).
--
-- PONOWNE URUCHOMIENIE: odmawia, gdy turniej już istnieje. Niczego nie kasuje.
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'na_link';  -- na liście turniejów: 'publiczny'
  -- ──────────────────────────────────────────────────────────────────────────
  v_turniej uuid := md5('bojo-turniej-sportcamp-polska-2015-paczkow-2027-01-09')::uuid;
  v_org     uuid;
BEGIN
  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users.', v_email_organizatora;
  END IF;
  IF EXISTS (SELECT 1 FROM turnieje WHERE id = v_turniej) THEN
    RAISE EXCEPTION 'Ten turniej już istnieje. Zmiany rób w panelu: /turnieje/%/panel', v_turniej;
  END IF;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miejsce_adres, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, mecze_o_miejsca,
    czas_meczu_min, przerwa_min, karne_przy_remisie,
    wpisowe_grosz, wpisowe_bez_kwoty, wymaga_akceptacji, sklad_ukryty, opis
  ) VALUES (
    v_turniej, v_org,
    'Turniej Piłkarski SportCamp Polska, rocznik 2015', 'piłka nożna',
    'grupy_puchar', 'zapisy', v_widocznosc,
    'Hala sportowa GCSiR', 'ul. Wojska Polskiego 45a, 48-370 Paczków', 'Paczków',
    '2027-01-09', '08:00',
    8, 1, 12,
    2, 2, true, true,
    12, 2, true,
    0, true, true, true,
    E'Turniej piłkarski dla rocznika 2015. Organizator: SportCamp Polska.\n\n'
    'Gra 8 drużyn. Zostało jedno wolne miejsce: trener może zgłosić drużynę na tej stronie '
    'albo telefonicznie, 737 971 422.\n\n'
    'Turniej pod patronatem Burmistrza Kamieńca Ząbkowickiego.\n\n'
    'Sponsorzy i partnerzy: Gminne Centrum Sportu i Rekreacji w Paczkowie, Arendarski Transport, '
    'Akademia Piłkarska GOAL, Bram-Serwis, Arko.'
  );

  INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
  SELECT v_turniej, d.nazwa, 'przyjeta', d.nr, true, now()
    FROM (VALUES
      (1, 'GOAL Kamieniec Ząbkowicki'),
      (2, 'Polonia Ząbkowice Śląskie'),
      (3, 'Czarni Otmuchów'),
      (4, 'Nysa Kłodzko'),
      (5, 'Trojan Lądek-Zdrój'),
      (6, 'Dynamo Javornik'),
      (7, 'KS Stary Wielisław')
    ) AS d(nr, nazwa);
END $$;

-- Lista kontrolna: 1 wiersz, 7 drużyn na 8 miejsc.
SELECT t.nazwa, t.status, t.widocznosc, t.max_druzyn AS miejsc,
       (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id AND d.status = 'przyjeta') AS druzyn,
       'https://bojo.pl/turnieje/' || t.id AS link,
       'https://bojo.pl/turnieje/' || t.id || '/panel' AS panel
  FROM turnieje t
 WHERE t.id = md5('bojo-turniej-sportcamp-polska-2015-paczkow-2027-01-09')::uuid;
