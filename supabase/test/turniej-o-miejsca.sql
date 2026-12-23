-- Mecze o miejsca (226): drużyny wpisuje baza po ostatnim meczu grup, czas gry
-- jest z pucharu, a turniej czeka na ich wynik.
BEGIN;
DO $$
DECLARE
  v_org uuid; t uuid; ga uuid; gb uuid; m uuid; v_a uuid[]; v_b uuid[]; d uuid; i int; j int; r record;
BEGIN
  SELECT id INTO v_org FROM auth.users LIMIT 1;
  INSERT INTO turnieje (organizator_id, nazwa, sport, format, data_startu, status, mecze_o_miejsca, czas_meczu_min, czas_meczu_puchar_min)
  VALUES (v_org, 'Test o miejsca', 'piłka nożna', 'grupy_puchar', CURRENT_DATE, 'trwa', true, 10, 12) RETURNING id INTO t;
  INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (t, 'A') RETURNING id INTO ga;
  INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (t, 'B') RETURNING id INTO gb;
  FOR i IN 1..3 LOOP
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id) VALUES (t, 'A' || i, 'przyjeta', ga) RETURNING id INTO d; v_a := v_a || d;
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id) VALUES (t, 'B' || i, 'przyjeta', gb) RETURNING id INTO d; v_b := v_b || d;
  END LOOP;
  FOR i IN 1..2 LOOP FOR j IN (i + 1)..3 LOOP
    INSERT INTO turniej_mecze (turniej_id, numer, faza, grupa_id, druzyna_a_id, druzyna_b_id, status)
    VALUES (t, i * 10 + j, 'grupa', ga, v_a[i], v_a[j], 'trwa'), (t, 100 + i * 10 + j, 'grupa', gb, v_b[i], v_b[j], 'trwa');
  END LOOP; END LOOP;
  INSERT INTO turniej_mecze (turniej_id, numer, faza, zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce)
  VALUES (t, 200, 'o_miejsce', ga, 3, gb, 3) RETURNING id INTO m;

  -- A1 i B1 wygrywają wszystko, A3 i B3 przegrywają wszystko.
  UPDATE turniej_mecze SET wynik_a = 2, wynik_b = 0, status = 'zakonczony' WHERE turniej_id = t AND faza = 'grupa';
  SELECT * INTO r FROM turniej_mecze WHERE id = m;
  IF r.druzyna_a_id IS DISTINCT FROM v_a[3] OR r.druzyna_b_id IS DISTINCT FROM v_b[3] THEN
    RAISE EXCEPTION 'Mecz o miejsce nie dostał trzecich drużyn grup';
  END IF;
  IF (SELECT status FROM turnieje WHERE id = t) <> 'trwa' THEN RAISE EXCEPTION 'Turniej skończony przed meczem o miejsce'; END IF;
  IF czas_gry_meczu_min(NULL, 'o_miejsce', 10, 12) <> 12 THEN RAISE EXCEPTION 'Mecz o miejsce nie gra czasem pucharu'; END IF;

  UPDATE turniej_mecze SET status = 'zakonczony', wynik_a = 1, wynik_b = 0, zwyciezca_id = druzyna_a_id WHERE id = m;
  IF (SELECT status FROM turnieje WHERE id = t) <> 'zakonczony' THEN RAISE EXCEPTION 'Ostatni mecz nie skończył turnieju'; END IF;
  RAISE NOTICE '✓ Mecz o miejsce: drużyny z grup, czas pucharu, turniej czeka na jego wynik.';
END $$;
ROLLBACK;
