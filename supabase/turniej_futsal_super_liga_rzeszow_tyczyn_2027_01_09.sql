-- ============================================================================
-- turniej_futsal_super_liga_rzeszow_tyczyn_2027_01_09.sql
-- Jubileuszowy X Turniej Futsalu o Puchar Super Liga Rzeszów, kategoria OPEN.
-- Sobota 9.01.2027, Hala Sportowa w Tyczynie, start 8:30.
-- 20 drużyn, 4 grupy po 5; na dzień skryptu 19 potwierdzonych.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej.
-- URUCHOMIENIE: Supabase → SQL Editor (dev albo produkcja), całość naraz.
--
-- ŹRÓDŁO: post organizatora w grupie na Facebooku, wklejony przez
-- właściciela 2026-12-19 (tekst i zrzut ekranu). Facebook nie jest
-- osiągalny ze środowiska agenta.
--
-- LOSOWANIA ANI TERMINARZA JESZCZE NIE MA. Skrypt zakłada WYŁĄCZNIE turniej
-- i 19 przyjętych drużyn, BEZ grup i BEZ meczów (wzorzec: Ruciane-Nida).
-- 20. drużynę („ostatnie wolne miejsce”) dopisuje się w panelu: Drużyny →
-- Dodaj drużynę. Potem „Podział na grupy” → „Losuj grupy” albo „Ustaw
-- ręcznie” i „Wygeneruj terminarz”. Zgłoszenia idą telefonicznie do
-- organizatora, więc zapisy w Bojo są zamknięte (v_status).
--
-- MIEJSCE: hali w Tyczynie nie ma w katalogu obiektów (2026-12-19 w okolicy
-- są wyłącznie boiska plenerowe z OSM), więc bez `field_id`, sama nazwa
-- i miasto, jak w Rucianem-Nidzie. Adres do uzupełnienia w Edytuj.
--
-- ZAŁOŻENIA (post ich nie podaje, do poprawienia w Edytuj):
--   • sport „piłka nożna” (jak pozostałe turnieje halowe; „futsal” nie jest
--     w FOCUS_SPORTS, więc turniej wypadałby z filtrów i list),
--   • gra 4+1 (5 w polu z bramkarzem), skład 5-12 osób,
--   • mecz 12 min, 2 min przerwy: „minimum 48 minut gry dla każdej drużyny”
--     to 4 mecze w grupie po 5 drużyn × 12 min,
--   • z grupy awansują 2 drużyny (ćwierćfinały), mecz o 3. miejsce,
--   • jedno boisko,
--   • wpisowe: brak informacji, więc 0 (strona pokaże „Bez wpisowego”).
--     Gdy jest, ale bez kwoty publicznie: v_wpisowe_bez_kwoty := true.
--
-- PONOWNE URUCHOMIENIE: stały identyfikator, więc adres się nie zmienia;
-- drugi przebieg kasuje turniej i stawia od nowa. ODMAWIA, gdy są już grupy
-- albo mecze (losowanie zrobione w panelu przepadłoby), w drużynie jest
-- zawodnik z kontem albo w panelu dopisano już drużynę spoza listy.
--
-- WYMAGA: migracji 201 (tryb meczów), 204 (wpisowe bez kwoty) i konta
-- organizatora w auth.users (niżej).
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'publiczny';         -- albo 'na_link'
  v_status             text := 'zamkniete_zapisy';  -- 'zapisy' otwiera zgłoszenia w Bojo
  v_czas_meczu         int  := 12;
  v_przerwa            int  := 2;
  v_wpisowe_bez_kwoty  boolean := false;
  -- ──────────────────────────────────────────────────────────────────────────
  v_turniej uuid := md5('bojo-turniej-futsal-super-liga-rzeszow-tyczyn-2027-01-09')::uuid;
  v_org     uuid;
  r         record;
  i         int := 0;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turnieje' AND column_name = 'tryb_meczow') THEN
    RAISE EXCEPTION 'Brak kolumny turnieje.tryb_meczow: uruchom migrację 201.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turnieje' AND column_name = 'wpisowe_bez_kwoty') THEN
    RAISE EXCEPTION 'Brak kolumny turnieje.wpisowe_bez_kwoty: uruchom migrację 204.';
  END IF;

  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users: zaloguj się raz do Bojo i uruchom ponownie.', v_email_organizatora;
  END IF;

  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej)
     OR EXISTS (SELECT 1 FROM turniej_grupy WHERE turniej_id = v_turniej) THEN
    RAISE EXCEPTION 'Grupy albo terminarz są już ułożone w panelu. Skrypt niczego nie skasuje.';
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_zawodnicy WHERE turniej_id = v_turniej AND user_id IS NOT NULL) THEN
    RAISE EXCEPTION 'W drużynach są już zawodnicy z kontami. Zmiany rób w panelu.';
  END IF;
  IF (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = v_turniej) > 19 THEN
    RAISE EXCEPTION 'W panelu dopisano już drużynę spoza listy (20. miejsce). Skrypt niczego nie skasuje.';
  END IF;
  DELETE FROM turnieje WHERE id = v_turniej;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, czas_meczu_min, przerwa_min,
    punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, wpisowe_bez_kwoty, wymaga_akceptacji, tryb_meczow, opis
  ) VALUES (
    v_turniej, v_org,
    'Jubileuszowy X Turniej Futsalu o Puchar Super Liga Rzeszów',
    'piłka nożna', 'grupy_puchar', v_status, v_widocznosc,
    'Hala Sportowa w Tyczynie', 'Tyczyn',
    '2027-01-09', '08:30',
    20, 5, 12, 5,
    4, 2, true, v_czas_meczu, v_przerwa,
    3, 1, true,
    0, v_wpisowe_bez_kwoty, true, 'reczny',
    E'Jubileuszowy X Turniej Futsalu o Puchar Super Liga Rzeszów, kategoria OPEN.\n\n'
    '• 20 drużyn, 4 grupy po 5 zespołów\n'
    '• Minimum 48 minut gry dla każdej drużyny\n'
    '• Puchary, medale i nagrody indywidualne\n'
    '• 4 vouchery Football Trip o łącznej wartości 2000 zł\n'
    '• Voucher na paintball od InterSkills dla każdej drużyny\n'
    '• Ciepły posiłek i woda dla zawodników\n'
    '• Planowana transmisja wideo na żywo i fotorelacja\n\n'
    'W ramach Sportowej Soboty odbędzie się również II Turniej Steel Darta (komplet 40 zawodników).\n\n'
    'Patronat honorowy: Starosta Rzeszowski. Partner medialny: TVP3 Rzeszów.\n\n'
    'Zgłoszenia: 503 954 173.'
  );

  -- ── Drużyny: kolejność z listy organizatora, bez grup (losowanie w panelu) ─
  FOR r IN SELECT * FROM (VALUES
    ('Rycerze Pereza'),
    ('Lekko Chyceni'),
    ('KS Beerlovers'),
    ('21 Brygada Strzelców Podhalańskich'),
    ('HKS Grom Handzlówka'),
    ('MTU'),
    ('Galeria Mebli Alfa'),
    ('Jedność Niechobrz'),
    ('FC Sandukorba'),
    ('Mazi Team'),
    ('Serwis Kop'),
    ('Bimber Boys'),
    ('Secret Club'),
    ('Elsort San Kłyżów'),
    ('Emeryci'),
    ('PKP Rzeźnicy'),
    ('Projekt Wiśnia'),
    ('MPR'),
    ('FC Po Nalewce')
  ) AS t(nazwa)
  LOOP
    i := i + 1;
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
    VALUES (v_turniej, r.nazwa, 'przyjeta', i, true, now());
  END LOOP;

  IF (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = v_turniej AND status = 'przyjeta') <> 19 THEN
    RAISE EXCEPTION 'Oczekiwano 19 przyjętych drużyn.';
  END IF;

  RAISE NOTICE 'Gotowe: turniej %, 19 drużyn bez grup, adres /turnieje/%', v_turniej, v_turniej;
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT d.rozstawienie AS nr, d.nazwa, d.status,
       '/turnieje/' || d.turniej_id AS adres,
       '/turnieje/' || d.turniej_id || '/panel' AS panel
  FROM turniej_druzyny d
 WHERE d.turniej_id = md5('bojo-turniej-futsal-super-liga-rzeszow-tyczyn-2027-01-09')::uuid
 ORDER BY d.rozstawienie;
