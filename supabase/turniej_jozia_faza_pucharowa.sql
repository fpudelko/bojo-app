-- ============================================================================
-- turniej_jozia_faza_pucharowa.sql
-- IV Turniej Noworoczny „Gramy dla Józia” (Ruciane-Nida, 9.01.2027), TYLKO ten
-- turniej (id 4675dff2-…). Dokłada licytację i fazę pucharową. Uruchamiać PO
-- `turniej_jozia_terminarz_grup.sql`; grup i meczów grupowych nie rusza.
-- ----------------------------------------------------------------------------
-- ŹRÓDŁO: ustalenia organizatora z 2026-12-23:
--   14:00-14:40 licytacja (około 40 minut)
--   14:45 półfinał A1 – B2, 15:00 półfinał B1 – A2
--   15:15 mecz o 3. miejsce, 15:30 finał
-- ZAŁOŻENIE: mecz pucharowy trwa 12 min jak w grupach (starty co 15 min).
--
-- Drużyny w półfinałach wpisuje baza po ostatnim meczu grupy (175).
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. Można powtarzać. ODMAWIA,
-- gdy nie ma 20 meczów grupowych albo mecz pucharowy już się zaczął.
-- ============================================================================

DO $$
DECLARE
  v_turniej uuid := md5('bojo-turniej-noworoczny-jozia-ruciane-nida-2027-01-09')::uuid;
  v_dzien   date := '2027-01-09';
  t         record;
  v_arena   uuid;
  v_ga      uuid;
  v_gb      uuid;
  v_p1      uuid;
  v_p2      uuid;
BEGIN
  SELECT * INTO t FROM turnieje WHERE id = v_turniej;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brak turnieju % (Gramy dla Józia, 9.01.2027).', v_turniej;
  END IF;
  IF (SELECT count(*) FROM turniej_mecze WHERE turniej_id = v_turniej AND faza = 'grupa') <> 20 THEN
    RAISE EXCEPTION 'Nie ma 20 meczów grupowych: uruchom najpierw skrypt z terminarzem grup.';
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej
              AND faza <> 'grupa' AND status <> 'zaplanowany') THEN
    RAISE EXCEPTION 'Faza pucharowa już się zaczęła. Skrypt niczego nie zmieni.';
  END IF;
  -- Drużyny wpisują się do półfinałów w chwili zakończenia grupy, więc mecze
  -- założone później zostałyby puste.
  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej AND status <> 'zaplanowany') THEN
    RAISE EXCEPTION 'Turniej już się toczy. Skrypt niczego nie zmieni.';
  END IF;

  SELECT id INTO v_ga FROM turniej_grupy WHERE turniej_id = v_turniej AND nazwa = 'A';
  SELECT id INTO v_gb FROM turniej_grupy WHERE turniej_id = v_turniej AND nazwa = 'B';
  IF v_ga IS NULL OR v_gb IS NULL THEN
    RAISE EXCEPTION 'Brak grupy A albo B.';
  END IF;
  SELECT arena_id INTO v_arena FROM turniej_mecze WHERE turniej_id = v_turniej AND numer = 1;

  UPDATE turnieje
     SET awansuje_z_grupy = 2, mecz_o_3_miejsce = true, czas_meczu_puchar_min = NULL,
         opis = replace(opis, 'Faza grupowa od 9:00 do 13:57, następnie licytacja dla Józia.',
           'Faza grupowa od 9:00 do 13:57, o 14:00 licytacja dla Józia. '
           'Półfinały o 14:45 i 15:00, mecz o 3. miejsce o 15:15, finał o 15:30.')
   WHERE id = v_turniej;

  DELETE FROM turniej_mecze WHERE turniej_id = v_turniej AND faza <> 'grupa';

  INSERT INTO turniej_mecze (
    turniej_id, numer, faza, pozycja_w_drabince, arena_id, zaplanowany_at,
    zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
  ) VALUES (v_turniej, 21, 'polfinal', 1, v_arena, (v_dzien + time '14:45') AT TIME ZONE 'Europe/Warsaw',
            v_ga, 1, v_gb, 2) RETURNING id INTO v_p1;
  INSERT INTO turniej_mecze (
    turniej_id, numer, faza, pozycja_w_drabince, arena_id, zaplanowany_at,
    zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
  ) VALUES (v_turniej, 22, 'polfinal', 2, v_arena, (v_dzien + time '15:00') AT TIME ZONE 'Europe/Warsaw',
            v_gb, 1, v_ga, 2) RETURNING id INTO v_p2;
  INSERT INTO turniej_mecze (
    turniej_id, numer, faza, pozycja_w_drabince, arena_id, zaplanowany_at,
    zrodlo_a_mecz_id, zrodlo_a_typ, zrodlo_b_mecz_id, zrodlo_b_typ
  ) VALUES
    (v_turniej, 23, 'o_3_miejsce', 1, v_arena, (v_dzien + time '15:15') AT TIME ZONE 'Europe/Warsaw',
     v_p1, 'przegrany', v_p2, 'przegrany'),
    (v_turniej, 24, 'final', 1, v_arena, (v_dzien + time '15:30') AT TIME ZONE 'Europe/Warsaw',
     v_p1, 'zwyciezca', v_p2, 'zwyciezca');

  DELETE FROM turniej_przerwy WHERE turniej_id = v_turniej AND nazwa = 'Licytacja dla Józia';
  INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa, opis) VALUES (
    v_turniej,
    (v_dzien + time '14:00') AT TIME ZONE 'Europe/Warsaw',
    (v_dzien + time '14:40') AT TIME ZONE 'Europe/Warsaw',
    'Licytacja dla Józia', 'Potrwa około 40 minut. Po niej półfinały.');

  RAISE NOTICE 'Gotowe: licytacja 14:00, półfinały 14:45 i 15:00, o 3. miejsce 15:15, finał 15:30.';
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT to_char(x.od AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS start, x.co, x.kto
  FROM (
    SELECT m.zaplanowany_at AS od, m.faza AS co,
           coalesce(ga.nazwa || m.zrodlo_a_miejsce || ' – ' || gb.nazwa || m.zrodlo_b_miejsce,
                    m.zrodlo_a_typ || ' ' || pa.numer || ' – ' || m.zrodlo_b_typ || ' ' || pb.numer) AS kto
      FROM turniej_mecze m
      LEFT JOIN turniej_grupy ga ON ga.id = m.zrodlo_a_grupa_id
      LEFT JOIN turniej_grupy gb ON gb.id = m.zrodlo_b_grupa_id
      LEFT JOIN turniej_mecze pa ON pa.id = m.zrodlo_a_mecz_id
      LEFT JOIN turniej_mecze pb ON pb.id = m.zrodlo_b_mecz_id
     WHERE m.turniej_id = md5('bojo-turniej-noworoczny-jozia-ruciane-nida-2027-01-09')::uuid AND m.faza <> 'grupa'
    UNION ALL
    SELECT p.od_at, 'przerwa', p.nazwa FROM turniej_przerwy p
     WHERE p.turniej_id = md5('bojo-turniej-noworoczny-jozia-ruciane-nida-2027-01-09')::uuid
  ) x ORDER BY x.od;
