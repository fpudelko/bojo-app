-- ============================================================================
-- turniej_mikolajkowy_tarnowo_2026_12_13.sql
-- XIV Mikołajkowy Turniej w Piłkę Nożną Halową o Puchar Dyrektora OSiR
-- Tarnowo Podgórne. Niedziela 13.12.2026, start 9:00, 15 drużyn, jedno boisko.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej.
-- URUCHOMIENIE: Supabase → SQL Editor (dev albo produkcja), całość naraz.
--
-- ŹRÓDŁO: wydarzenie na Facebooku (organizatorzy Bartosz Marianowski
-- i Damian Skwierzyński), plakat OSiR, przypięty post „LISTA DRUŻYN”
-- i arkusz z harmonogramem. Terminarz przepisany 1:1 z arkusza, NIE
-- generowany: organizator rozesłał tę kolejność drużynom. NIE klikaj
-- w panelu „Wygeneruj od nowa”.
--
--   Grupa A  5 drużyn  09:00–11:10  10 meczów
--   Grupa B  5 drużyn  11:15–13:25  10 meczów
--   Grupa C  5 drużyn  13:30–15:40  10 meczów
--   Grupa D półfinałowa (1A, 2B, 1C)  15:50, 16:16, 16:42
--   Grupa E półfinałowa (2A, 1B, 2C)  16:03, 16:29, 16:55
--   Mecz o 3. miejsce (2D – 2E) 17:10, finał (1D – 1E) 17:23
--   Wręczenie nagród drużynowych i indywidualnych 17:45
--
-- Mecze co 13 min na jednym boisku. Czas gry i przerwa między meczami
-- (12 + 1) to ZAŁOŻENIE: arkusz podaje tylko godziny startu.
--
-- JAK DZIAŁAJĄ GRUPY D, E I FINAŁ. Grupy D i E są „finałowe” (175): nie
-- mają przypisanych drużyn, tylko mecze z miejscami („1. A”, „2. B”).
-- Gdy rozstrzygnie się ostatni mecz grupy, `wypelnij_z_grupy()` sama wpisuje
-- drużyny w mecze, które na nią czekają. Tak samo mecz o 3. miejsce i finał
-- czekają na 2./1. miejsce z grup D i E. Format `grupy_puchar`, więc podium
-- daje finał i mecz o 3. miejsce (`podiumZDrabinki()`), nie tabela.
-- Remis w meczu o 3. miejsce i w finale: karne (`karne_przy_remisie`).
--
-- PARTNERZY (tabela `turniej_sponsorzy`, bez logo: logo wgrywa się
-- w panelu): Thai World Spa (najlepszy zawodnik), Dash Auto Spa
-- (najlepszy bramkarz), PowspominajMy (najlepszy strzelec), Stolarnia A&N
-- (woda dla zawodników).
--
-- PONOWNE URUCHOMIENIE: stały identyfikator, więc adres się nie zmienia;
-- drugi przebieg kasuje turniej i stawia od nowa. ODMAWIA, gdy jakiś mecz
-- już się zaczął albo w drużynie jest zawodnik z kontem.
--
-- WYMAGA: migracji 175 (grupy finałowe), 176 (przerwy), 201 (tryb meczów)
-- i konta organizatora w auth.users (niżej).
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'publiczny'; -- widoczny dla wszystkich (decyzja 2026-12-07)
  v_czas_meczu         int  := 12;          -- slot w arkuszu: 13 min
  v_przerwa            int  := 1;
  -- ──────────────────────────────────────────────────────────────────────────
  v_turniej uuid := md5('bojo-turniej-mikolajkowy-tarnowo-2026-12-13')::uuid;
  v_org     uuid;
  v_arena   uuid;
  v_g       jsonb := '{}'::jsonb;   -- nazwa grupy → id
  v_d       jsonb := '{}'::jsonb;   -- skrót → id drużyny
  v_mecz    jsonb := '{}'::jsonb;
  v_numer   int := 0;
  r         record;
  i         int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turniej_mecze' AND column_name = 'zrodlo_a_grupa_id') THEN
    RAISE EXCEPTION 'Brak kolumny turniej_mecze.zrodlo_a_grupa_id: uruchom migrację 175.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turnieje' AND column_name = 'tryb_meczow') THEN
    RAISE EXCEPTION 'Brak kolumny turnieje.tryb_meczow: uruchom migrację 201.';
  END IF;

  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users: zaloguj się raz do Bojo i uruchom ponownie.', v_email_organizatora;
  END IF;

  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej AND status <> 'zaplanowany') THEN
    RAISE EXCEPTION 'Turniej już się toczy (są rozpoczęte mecze). Skrypt niczego nie skasuje.';
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_zawodnicy WHERE turniej_id = v_turniej AND user_id IS NOT NULL) THEN
    RAISE EXCEPTION 'W drużynach są już zawodnicy z kontami. Zmiany rób w panelu.';
  END IF;
  DELETE FROM turnieje WHERE id = v_turniej;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miejsce_adres, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, czas_meczu_min, przerwa_min,
    punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, wymaga_akceptacji, tryb_meczow, opis
  ) VALUES (
    v_turniej, v_org,
    'XIV Mikołajkowy Turniej o Puchar Dyrektora OSiR Tarnowo Podgórne',
    'piłka nożna', 'grupy_puchar', 'zamkniete_zapisy', v_widocznosc,
    'Hala sportowa Zespołu Szkół Technicznych', 'ul. Nowa 60', 'Tarnowo Podgórne',
    '2026-12-13', '09:00',
    15, 5, 12, 5,
    3, 2, v_czas_meczu, v_przerwa,
    3, 1, true,
    50000, true, 'reczny',
    E'Czternasta edycja Mikołajkowego Turnieju w Piłkę Nożną Halową o Puchar Dyrektora OSiR Tarnowo Podgórne. '
    'W tym roku gramy w hali Zespołu Szkół Technicznych przy ul. Nowej 60, bo obiekt w Przeźmierowie jest w remoncie.\n\n'
    '15 drużyn w trzech grupach po pięć, każdy z każdym:\n'
    '• Grupa A: 9:00-11:10\n'
    '• Grupa B: 11:15-13:25\n'
    '• Grupa C: 13:30-15:40\n\n'
    'Dwie pierwsze drużyny z każdej grupy grają w grupach półfinałowych (15:50-17:08):\n'
    '• Grupa D: 1. A, 2. B, 1. C\n'
    '• Grupa E: 2. A, 1. B, 2. C\n\n'
    'Mecz o 3. miejsce (2. D z 2. E) o 17:10, finał (1. D z 1. E) o 17:23. '
    'Wręczenie nagród drużynowych i indywidualnych o 17:45.\n\n'
    'Nagrody indywidualne: najlepszy zawodnik (voucher Thai World Spa), najlepszy bramkarz '
    '(voucher Dash Auto Spa), najlepszy strzelec (sesja zdjęciowa PowspominajMy). '
    'O nawodnienie dba Stolarnia A&N.\n\n'
    'Wpisowe 500 zł od drużyny. Turniej dla zawodników od 16. roku życia (niepełnoletni za zgodą rodziców).\n\n'
    'Organizatorzy: Bartosz Marianowski (bartosz.marianowski@op.pl) i Damian Skwierzyński (Damianelfikskwierzynski@wp.pl).'
  );

  -- Boisko: jedno, zakłada je wyzwalacz `utworz_domyslna_arene()` (146).
  SELECT id INTO v_arena FROM turniej_areny WHERE turniej_id = v_turniej ORDER BY kolejnosc LIMIT 1;
  IF v_arena IS NULL THEN
    INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (v_turniej, 'Boisko 1', 1) RETURNING id INTO v_arena;
  END IF;

  -- ── Grupy: A, B, C zwykłe; D, E półfinałowe (finałowe w sensie 175) ───────
  FOR r IN SELECT * FROM (VALUES ('A', false), ('B', false), ('C', false), ('D', true), ('E', true)) AS t(nazwa, finalowa)
  LOOP
    WITH nowa AS (
      INSERT INTO turniej_grupy (turniej_id, nazwa, finalowa) VALUES (v_turniej, r.nazwa, r.finalowa) RETURNING id
    )
    SELECT v_g || jsonb_build_object(r.nazwa, id) INTO v_g FROM nowa;
  END LOOP;

  -- ── Drużyny: skrót, grupa, nazwa (pisownia z listy drużyn na FB) ─────────
  FOR r IN SELECT * FROM (VALUES
    ('WTO', 'A', 'Wtorkowi Amatorzy'),
    ('PZB', 'A', 'Przyjaciele z Boiska'),
    ('LBA', 'A', 'Les Bagietes'),
    ('FWR', 'A', 'Faceci w rajtuzach'),
    ('RHI', 'A', 'Rhizoma FC'),

    ('PLL', 'B', 'Port Lotniczy Ławica'),
    ('ROZ', 'B', 'Rozpierdalaki 67'),
    ('PLE', 'B', 'Plewiska'),
    ('ASY', 'B', 'Asy'),
    ('GAL', 'B', 'Galacticos Przeźmierowo'),

    ('PAV', 'C', 'Pavilon'),
    ('POZ', 'C', 'Poznaniak Poznań Oldboys'),
    ('PPO', 'C', 'Przyszliśmy Popatrzeć'),
    ('DHL', 'C', 'DHL Robakowo'),
    ('ZRO', 'C', 'Z rok my nie grali')
  ) AS t(skrot, grupa, nazwa)
  LOOP
    i := (SELECT count(*) FROM turniej_druzyny WHERE grupa_id = (v_g ->> r.grupa)::uuid) + 1;
    WITH nowa AS (
      INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
      VALUES (v_turniej, r.nazwa, 'przyjeta', (v_g ->> r.grupa)::uuid, i, true, now())
      RETURNING id
    )
    SELECT v_d || jsonb_build_object(r.skrot, id) INTO v_d FROM nowa;
  END LOOP;

  -- ── Faza grupowa: godzina, grupa, gospodarz, gość (arkusz organizatora) ──
  FOR r IN SELECT * FROM (VALUES
    ('09:00', 'A', 'WTO', 'PZB'),
    ('09:13', 'A', 'LBA', 'FWR'),
    ('09:26', 'A', 'WTO', 'RHI'),
    ('09:39', 'A', 'PZB', 'LBA'),
    ('09:52', 'A', 'FWR', 'RHI'),
    ('10:05', 'A', 'WTO', 'LBA'),
    ('10:18', 'A', 'PZB', 'RHI'),
    ('10:31', 'A', 'WTO', 'FWR'),
    ('10:44', 'A', 'LBA', 'RHI'),
    ('10:57', 'A', 'PZB', 'FWR'),

    ('11:15', 'B', 'PLL', 'ROZ'),
    ('11:28', 'B', 'PLE', 'ASY'),
    ('11:41', 'B', 'PLL', 'GAL'),
    ('11:54', 'B', 'ROZ', 'PLE'),
    ('12:07', 'B', 'ASY', 'GAL'),
    ('12:20', 'B', 'PLL', 'PLE'),
    ('12:33', 'B', 'ROZ', 'GAL'),
    ('12:46', 'B', 'PLL', 'ASY'),
    ('12:59', 'B', 'PLE', 'GAL'),
    ('13:12', 'B', 'ROZ', 'ASY'),

    ('13:30', 'C', 'PAV', 'POZ'),
    ('13:43', 'C', 'PPO', 'DHL'),
    ('13:56', 'C', 'PAV', 'ZRO'),
    ('14:09', 'C', 'POZ', 'PPO'),
    ('14:22', 'C', 'DHL', 'ZRO'),
    ('14:35', 'C', 'PAV', 'PPO'),
    ('14:48', 'C', 'POZ', 'ZRO'),
    ('15:01', 'C', 'PAV', 'DHL'),
    ('15:14', 'C', 'PPO', 'ZRO'),
    ('15:27', 'C', 'POZ', 'DHL')
  ) AS t(godz, grupa, a, b)
  LOOP
    v_numer := v_numer + 1;
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, grupa_id, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at
    ) VALUES (
      v_turniej, v_numer, 'grupa', (v_g ->> r.grupa)::uuid,
      (v_d ->> r.a)::uuid, (v_d ->> r.b)::uuid, v_arena,
      ('2026-12-13 ' || r.godz)::timestamp AT TIME ZONE 'Europe/Warsaw'
    );
  END LOOP;

  -- ── Grupy półfinałowe D i E: drużyny z miejsc w grupach A, B, C ──────────
  FOR r IN SELECT * FROM (VALUES
    ('15:50', 'D', 'A', 1, 'B', 2),
    ('16:03', 'E', 'A', 2, 'B', 1),
    ('16:16', 'D', 'A', 1, 'C', 1),
    ('16:29', 'E', 'A', 2, 'C', 2),
    ('16:42', 'D', 'B', 2, 'C', 1),
    ('16:55', 'E', 'B', 1, 'C', 2)
  ) AS t(godz, grupa, ga, ma, gb, mb)
  LOOP
    v_numer := v_numer + 1;
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, grupa_id, arena_id, zaplanowany_at,
      zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
    ) VALUES (
      v_turniej, v_numer, 'grupa', (v_g ->> r.grupa)::uuid, v_arena,
      ('2026-12-13 ' || r.godz)::timestamp AT TIME ZONE 'Europe/Warsaw',
      (v_g ->> r.ga)::uuid, r.ma, (v_g ->> r.gb)::uuid, r.mb
    );
  END LOOP;

  -- ── Mecz o 3. miejsce i finał: z miejsc w grupach D i E ──────────────────
  FOR r IN SELECT * FROM (VALUES
    ('17:10', 'o_3_miejsce', 2),
    ('17:23', 'final',       1)
  ) AS t(godz, faza, miejsce)
  LOOP
    v_numer := v_numer + 1;
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, arena_id, zaplanowany_at,
      zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
    ) VALUES (
      v_turniej, v_numer, r.faza, v_arena,
      ('2026-12-13 ' || r.godz)::timestamp AT TIME ZONE 'Europe/Warsaw',
      (v_g ->> 'D')::uuid, r.miejsce, (v_g ->> 'E')::uuid, r.miejsce
    );
  END LOOP;

  -- ── Przerwa z nazwą (176): wręczenie nagród ──────────────────────────────
  INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa, opis) VALUES
    (v_turniej, '2026-12-13 17:45'::timestamp AT TIME ZONE 'Europe/Warsaw', '2026-12-13 18:00'::timestamp AT TIME ZONE 'Europe/Warsaw',
     'Wręczenie nagród', 'Nagrody drużynowe oraz indywidualne: najlepszy zawodnik, najlepszy bramkarz, najlepszy strzelec.');

  -- ── Partnerzy (bez logo: wgrywa się je w panelu) ─────────────────────────
  INSERT INTO turniej_sponsorzy (turniej_id, nazwa, kolejnosc) VALUES
    (v_turniej, 'Thai World Spa', 1),
    (v_turniej, 'Dash Auto Spa', 2),
    (v_turniej, 'PowspominajMy', 3),
    (v_turniej, 'Stolarnia A&N', 4);

  -- ── Kontrola ─────────────────────────────────────────────────────────────
  IF v_numer <> 38 THEN
    RAISE EXCEPTION 'Oczekiwano 38 meczów, jest %.', v_numer;
  END IF;
  -- Każda drużyna gra z każdą ze swojej grupy dokładnie raz (4 mecze).
  IF EXISTS (
    SELECT 1 FROM turniej_druzyny d
     WHERE d.turniej_id = v_turniej
       AND (SELECT count(*) FROM turniej_mecze x WHERE x.druzyna_a_id = d.id OR x.druzyna_b_id = d.id) <> 4
  ) THEN
    RAISE EXCEPTION 'Któraś drużyna nie ma 4 meczów w grupie.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_mecze x
      JOIN turniej_mecze y ON y.turniej_id = x.turniej_id AND y.id < x.id
       AND least(x.druzyna_a_id, x.druzyna_b_id) = least(y.druzyna_a_id, y.druzyna_b_id)
       AND greatest(x.druzyna_a_id, x.druzyna_b_id) = greatest(y.druzyna_a_id, y.druzyna_b_id)
     WHERE x.turniej_id = v_turniej AND x.druzyna_a_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Ta sama para gra dwa razy.';
  END IF;
  -- Każde z sześciu miejsc (1. i 2. z A, B, C) gra w swojej grupie półfinałowej dwa razy.
  IF EXISTS (
    SELECT 1 FROM (
      SELECT zrodlo_a_grupa_id AS g, zrodlo_a_miejsce AS m FROM turniej_mecze WHERE turniej_id = v_turniej AND faza = 'grupa' AND zrodlo_a_grupa_id IS NOT NULL
      UNION ALL
      SELECT zrodlo_b_grupa_id, zrodlo_b_miejsce FROM turniej_mecze WHERE turniej_id = v_turniej AND faza = 'grupa' AND zrodlo_b_grupa_id IS NOT NULL
    ) s GROUP BY g, m HAVING count(*) <> 2
  ) OR (SELECT count(DISTINCT zaplanowany_at) FROM turniej_mecze WHERE turniej_id = v_turniej) <> 38 THEN
    RAISE EXCEPTION 'Grupy półfinałowe albo godziny nie zgadzają się z arkuszem.';
  END IF;

  RAISE NOTICE 'Gotowe: turniej %, 15 drużyn, 38 meczów, adres /turnieje/%', v_turniej, v_turniej;
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT coalesce(g.nazwa, m.faza) AS etap,
       count(*) AS mecze,
       to_char(min(m.zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS pierwszy,
       to_char(max(m.zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS ostatni,
       '/turnieje/' || m.turniej_id AS adres
  FROM turniej_mecze m LEFT JOIN turniej_grupy g ON g.id = m.grupa_id
 WHERE m.turniej_id = md5('bojo-turniej-mikolajkowy-tarnowo-2026-12-13')::uuid
 GROUP BY 1, m.turniej_id
 ORDER BY min(m.zaplanowany_at);
