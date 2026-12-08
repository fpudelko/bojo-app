-- ============================================================================
-- turniej_noworoczny_gramy_dla_jozia_ruciane_nida_2027_01_09.sql
-- IV Turniej Noworoczny Piłki Nożnej Halowej „Gramy dla Józia”
-- Hala Sportowa SP nr 1 im. Agnieszki Osieckiej w Rucianem-Nidzie.
-- Sobota 9.01.2027, start 9:00, 10 drużyn, turniej charytatywny.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej.
-- URUCHOMIENIE: Supabase → SQL Editor (dev albo produkcja), całość naraz.
--
-- ŹRÓDŁO: wydarzenie na Facebooku (opis zbiórki, data, hala) i lista
-- drużyn od organizatora z 2026-12-08. Facebook nie był osiągalny ze
-- środowiska agenta, więc opis przepisany ze zrzutów ekranu wydarzenia.
--
-- LOSOWANIA JESZCZE NIE BYŁO i organizator zrobi je sam. Dlatego skrypt
-- zakłada WYŁĄCZNIE turniej i 10 przyjętych drużyn, BEZ grup i BEZ meczów.
-- Organizator w panelu: „Podział na grupy” → „Losuj grupy” (albo „Ustaw
-- ręcznie” i przestawia drużyny po losowaniu na żywo), potem generuje
-- terminarz. Domyślnie 2 grupy po 5, z każdej wychodzą 2 drużyny do
-- półfinałów (format `grupy_puchar`): obie liczby zmienia się w panelu.
--
-- ZAŁOŻENIA (plakat ich nie podaje, do poprawienia w Edytuj):
--   • gra 4+1 (5 w polu z bramkarzem), skład 5-12 osób,
--   • mecz 10 min, 2 min przerwy, jedno boisko,
--   • wpisowe: brak informacji, więc 0 (strona pokaże „Bez wpisowego”).
--     Gdy wpisowe jest, ale bez kwoty publicznie: v_wpisowe_bez_kwoty := true.
--
-- PONOWNE URUCHOMIENIE: stały identyfikator, więc adres się nie zmienia;
-- drugi przebieg kasuje turniej i stawia od nowa. ODMAWIA, gdy są już grupy
-- albo mecze (losowanie zrobione w panelu przepadłoby) albo w drużynie jest
-- zawodnik z kontem.
--
-- WYMAGA: migracji 201 (tryb meczów), 204 (wpisowe bez kwoty) i konta
-- organizatora w auth.users (niżej).
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'publiczny';
  v_czas_meczu         int  := 10;
  v_przerwa            int  := 2;
  v_wpisowe_bez_kwoty  boolean := false;
  -- ──────────────────────────────────────────────────────────────────────────
  v_turniej uuid := md5('bojo-turniej-noworoczny-jozia-ruciane-nida-2027-01-09')::uuid;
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
  DELETE FROM turnieje WHERE id = v_turniej;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, czas_meczu_min, przerwa_min,
    punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, wpisowe_bez_kwoty, wymaga_akceptacji, tryb_meczow, opis
  ) VALUES (
    v_turniej, v_org,
    'IV Turniej Noworoczny Piłki Nożnej Halowej „Gramy dla Józia”',
    'piłka nożna', 'grupy_puchar', 'zamkniete_zapisy', v_widocznosc,
    'Hala Sportowa SP nr 1 im. Agnieszki Osieckiej', 'Ruciane-Nida',
    '2027-01-09', '09:00',
    10, 5, 12, 5,
    2, 2, v_czas_meczu, v_przerwa,
    3, 1, true,
    0, v_wpisowe_bez_kwoty, true, 'reczny',
    E'Tym razem łączymy siły, by pomóc Józiowi!\n\n'
    'Józio Druzgała urodził się 23 lutego 2025 r. z zespołem Downa i wadą serca. '
    'Zmaga się również z obniżonym napięciem mięśniowym i wiotkością krtani. '
    'Wymaga stałej rehabilitacji oraz opieki specjalistów. Chcemy wesprzeć Józia '
    'i jego rodzinę w codziennej walce o zdrowie i lepszą przyszłość!\n\n'
    'Szukamy ludzi o dobrych sercach: osób, firm i instytucji, które chciałyby włączyć się '
    'w organizację turnieju i wesprzeć naszą inicjatywę. Każda pomoc, rzeczowa i organizacyjna, '
    'będzie dla nas ogromnie cenna. Kontakt przez wydarzenie na Facebooku.\n\n'
    'Gra 10 drużyn. Losowanie grup jeszcze przed nami.\n\n'
    'Zapraszamy zawodników, kibiców i wszystkich ludzi o wielkich sercach! '
    'Tym razem gramy o coś więcej niż zwycięstwo. Gramy dla Józia!'
  );

  -- ── Drużyny: kolejność z listy organizatora, bez grup (losowanie w panelu) ─
  FOR r IN SELECT * FROM (VALUES
    ('Zakręt'),
    ('Ekipa Wielkich Serc'),
    ('Copacabana'),
    ('Kdow'),
    ('Los Blancos Myszyniec'),
    ('Koja Squad'),
    ('Wolni Strzelcy'),
    ('GKS Rozogi'),
    ('Galakticos FC'),
    ('Mundurowi')
  ) AS t(nazwa)
  LOOP
    i := i + 1;
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
    VALUES (v_turniej, r.nazwa, 'przyjeta', i, true, now());
  END LOOP;

  IF (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = v_turniej AND status = 'przyjeta') <> 10 THEN
    RAISE EXCEPTION 'Oczekiwano 10 przyjętych drużyn.';
  END IF;

  RAISE NOTICE 'Gotowe: turniej %, 10 drużyn bez grup, adres /turnieje/%', v_turniej, v_turniej;
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT d.rozstawienie AS nr, d.nazwa, d.status,
       '/turnieje/' || d.turniej_id AS adres,
       '/turnieje/' || d.turniej_id || '/panel' AS panel
  FROM turniej_druzyny d
 WHERE d.turniej_id = md5('bojo-turniej-noworoczny-jozia-ruciane-nida-2027-01-09')::uuid
 ORDER BY d.rozstawienie;
