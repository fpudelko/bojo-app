-- ============================================================================
-- turniej_gramy_dla_wojtusia_miedzyrzecz_2026_12_12.sql
-- Charytatywny turniej piłkarski „Gramy dla Wojtusia!” (Wojtuś Tepper).
-- Sztuczne boisko na stadionie w Międzyrzeczu, sobota 12.12.2026.
-- Dwie kategorie, więc DWA turnieje (osobne tabele, terminarze i podium):
--   • roczniki 2013–2015, start 8:30,
--   • seniorzy, start 12:00.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWE turnieje.
-- URUCHOMIENIE: Supabase → SQL Editor (dev albo produkcja), całość naraz.
--
-- ŹRÓDŁO: post „Ultras Orzeł Międzyrzecz” na Facebooku z 30.11.2026
-- (zrzut ekranu od właściciela, 2026-12-10).
--
-- DRUŻYN JESZCZE NIE MA: dopisuje je organizator w panelu („Dodaj drużynę”),
-- potem grupy i terminarz. Status „zapisy”, więc drużyny mogą też zgłosić
-- się same z linku; każde zgłoszenie czeka na akceptację.
--
-- ZAŁOŻENIA (post ich nie podaje, do poprawienia w Edytuj):
--   • gra 6+1 (7 w polu z bramkarzem), skład 7-14 osób, do 12 drużyn,
--   • 2 grupy, z każdej 2 drużyny do półfinałów (format `grupy_puchar`),
--   • mecz: dzieci 12 min, seniorzy 15 min, 3 min przerwy, jedno boisko,
--   • tryb meczów ręczny (prowadzący startuje mecz z konsoli),
--   • wpisowe 0: post mówi o cegiełce od każdego uczestnika i kibica, a nie
--     o wpisowym od drużyny, więc cegiełka jest opisana w treści. Gdy jednak
--     jest wpisowe bez kwoty publicznie: v_wpisowe_bez_kwoty := true.
--
-- PONOWNE URUCHOMIENIE: stałe identyfikatory, więc adresy się nie zmieniają;
-- drugi przebieg kasuje turniej i stawia od nowa. ODMAWIA dla turnieju,
-- w którym są już drużyny, grupy albo mecze (praca z panelu przepadłaby).
--
-- WYMAGA: migracji 201 (tryb meczów), 204 (wpisowe bez kwoty) i konta
-- organizatora w auth.users (niżej).
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'publiczny';      -- albo 'na_link'
  v_przerwa            int  := 3;
  v_wpisowe_bez_kwoty  boolean := false;
  -- ──────────────────────────────────────────────────────────────────────────
  v_org  uuid;
  v_opis text;
  k      record;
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

  v_opis :=
    E'Zapraszamy na charytatywny turniej piłkarski, podczas którego łączymy sportowe emocje '
    'z pomocą dla Wojtusia Teppera. Każdy uczestnik i kibic dokłada swoją cegiełkę. '
    'Przyjdźmy całymi rodzinami i pokażmy, że razem możemy więcej!\n\n'
    'Sobota 12 grudnia 2026, sztuczne boisko na stadionie w Międzyrzeczu:\n'
    '8:30 roczniki 2013–2015\n'
    '12:00 seniorzy\n\n'
    'Na miejscu czekać będą słodkie przekąski, kiełbasa z grilla, gorące napoje '
    'oraz loteria fantowa z atrakcyjnymi nagrodami.\n\n'
    'Do zobaczenia!';

  FOR k IN SELECT * FROM (VALUES
    ('bojo-turniej-wojtus-miedzyrzecz-2026-12-12-roczniki',
     'Gramy dla Wojtusia! Roczniki 2013–2015', '08:30'::time, 12),
    ('bojo-turniej-wojtus-miedzyrzecz-2026-12-12-seniorzy',
     'Gramy dla Wojtusia! Seniorzy', '12:00'::time, 15)
  ) AS t(klucz, nazwa, godzina, czas_meczu)
  LOOP
    IF EXISTS (SELECT 1 FROM turniej_druzyny WHERE turniej_id = md5(k.klucz)::uuid)
       OR EXISTS (SELECT 1 FROM turniej_grupy WHERE turniej_id = md5(k.klucz)::uuid)
       OR EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = md5(k.klucz)::uuid) THEN
      RAISE EXCEPTION 'Turniej „%” ma już drużyny, grupy albo mecze. Skrypt niczego nie skasuje, zmiany rób w panelu.', k.nazwa;
    END IF;
    DELETE FROM turnieje WHERE id = md5(k.klucz)::uuid;

    INSERT INTO turnieje (
      id, organizator_id, nazwa, sport, format, status, widocznosc,
      miejsce_nazwa, miasto, data_startu, godzina_startu,
      max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
      liczba_grup, awansuje_z_grupy, czas_meczu_min, przerwa_min,
      punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
      wpisowe_grosz, wpisowe_bez_kwoty, wymaga_akceptacji, tryb_meczow, opis
    ) VALUES (
      md5(k.klucz)::uuid, v_org, k.nazwa,
      'piłka nożna', 'grupy_puchar', 'zapisy', v_widocznosc,
      'Sztuczne boisko na stadionie', 'Międzyrzecz',
      '2026-12-12', k.godzina,
      12, 7, 14, 7,
      2, 2, k.czas_meczu, v_przerwa,
      3, 1, true,
      0, v_wpisowe_bez_kwoty, true, 'reczny',
      v_opis
    );
  END LOOP;

  RAISE NOTICE 'Gotowe: dwa turnieje bez drużyn, adresy w liście niżej.';
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT t.nazwa, t.godzina_startu AS start, t.status,
       '/turnieje/' || t.id AS adres,
       '/turnieje/' || t.id || '/panel' AS panel
  FROM turnieje t
 WHERE t.id IN (md5('bojo-turniej-wojtus-miedzyrzecz-2026-12-12-roczniki')::uuid,
                md5('bojo-turniej-wojtus-miedzyrzecz-2026-12-12-seniorzy')::uuid)
 ORDER BY t.godzina_startu;
