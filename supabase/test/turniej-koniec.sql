-- Testy samoczynnego końca turnieju (migracja `220`) — uruchamiane przez
-- `scripts/baza-testowa.sh`, a więc też w CI.
--
-- PO CO. Lista turniejów czyta samą kolumnę `turnieje.status`, a strona
-- turnieju liczy stan z terminarza (`stanTurnieju()`). Ten plik pilnuje, że
-- ostatni rozegrany mecz przestawia kolumnę, a „grupy → puchar” po samych
-- grupach (drabinka jeszcze nie powstała) zostaje w trakcie.
--
-- Całość w transakcji wycofanej na końcu.

\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  t uuid; a uuid; b uuid; c uuid; m1 uuid; m2 uuid; s text;
  v_org uuid := (SELECT id FROM auth.users ORDER BY created_at LIMIT 1);
BEGIN
  -- Liga: dwa mecze, koniec dopiero po drugim.
  INSERT INTO turnieje (organizator_id, nazwa, sport, format, data_startu, status)
  VALUES (v_org, 'Test końca ligi', 'siatkówka', 'liga', CURRENT_DATE, 'trwa') RETURNING id INTO t;
  INSERT INTO turniej_druzyny (turniej_id, nazwa, status) VALUES (t, 'Alfa', 'przyjeta') RETURNING id INTO a;
  INSERT INTO turniej_druzyny (turniej_id, nazwa, status) VALUES (t, 'Beta', 'przyjeta') RETURNING id INTO b;
  INSERT INTO turniej_druzyny (turniej_id, nazwa, status) VALUES (t, 'Gamma', 'przyjeta') RETURNING id INTO c;
  INSERT INTO turniej_mecze (turniej_id, numer, faza, druzyna_a_id, druzyna_b_id, status)
  VALUES (t, 1, 'liga', a, b, 'trwa') RETURNING id INTO m1;
  INSERT INTO turniej_mecze (turniej_id, numer, faza, druzyna_a_id, druzyna_b_id, status)
  VALUES (t, 2, 'liga', b, c, 'zaplanowany') RETURNING id INTO m2;

  UPDATE turniej_mecze SET status = 'zakonczony' WHERE id = m1;
  SELECT status INTO s FROM turnieje WHERE id = t;
  IF s <> 'trwa' THEN RAISE EXCEPTION 'Liga z niezagranym meczem skończona za wcześnie (status %)', s; END IF;

  UPDATE turniej_mecze SET status = 'walkower' WHERE id = m2;
  SELECT status INTO s FROM turnieje WHERE id = t;
  IF s <> 'zakonczony' THEN RAISE EXCEPTION 'Ostatni mecz nie zakończył ligi (status %)', s; END IF;

  -- Grupy → puchar po samych grupach: drabinki jeszcze nie ma, turniej trwa.
  INSERT INTO turnieje (organizator_id, nazwa, sport, format, data_startu, status)
  VALUES (v_org, 'Test grup przed drabinką', 'piłka nożna', 'grupy_puchar', CURRENT_DATE, 'trwa') RETURNING id INTO t;
  INSERT INTO turniej_druzyny (turniej_id, nazwa, status) VALUES (t, 'Alfa', 'przyjeta') RETURNING id INTO a;
  INSERT INTO turniej_druzyny (turniej_id, nazwa, status) VALUES (t, 'Beta', 'przyjeta') RETURNING id INTO b;
  INSERT INTO turniej_mecze (turniej_id, numer, faza, druzyna_a_id, druzyna_b_id, status)
  VALUES (t, 1, 'grupa', a, b, 'trwa') RETURNING id INTO m1;
  UPDATE turniej_mecze SET status = 'zakonczony' WHERE id = m1;
  SELECT status INTO s FROM turnieje WHERE id = t;
  IF s <> 'trwa' THEN RAISE EXCEPTION 'Grupy przed drabinką uznane za koniec turnieju (status %)', s; END IF;

  -- Finał rozegrany: koniec.
  INSERT INTO turniej_mecze (turniej_id, numer, faza, druzyna_a_id, druzyna_b_id, status)
  VALUES (t, 2, 'final', a, b, 'trwa') RETURNING id INTO m2;
  UPDATE turniej_mecze SET status = 'zakonczony', zwyciezca_id = a WHERE id = m2;
  SELECT status INTO s FROM turnieje WHERE id = t;
  IF s <> 'zakonczony' THEN RAISE EXCEPTION 'Rozegrany finał nie zakończył turnieju (status %)', s; END IF;

  RAISE NOTICE '✓ Turniej kończy się sam z ostatnim meczem; grupy przed drabinką zostają w trakcie.';
END $$;

ROLLBACK;
