-- Testy kolejności w grupie turnieju siatkówki (migracja `200`) — uruchamiane
-- przez `scripts/baza-testowa.sh`, a więc też w CI.
--
-- PO CO. `kolejnosc_w_grupie()` decyduje, kto wychodzi z grupy do drabinki
-- i grupy finałowej (175). Front liczy tę samą kolejność w
-- `posortujTabele()` (Vitest). Gdy te dwie się rozjadą, tabela obok drabinki
-- pokaże w strefie awansu inną drużynę niż ta, która awansowała. Ten plik
-- pilnuje strony bazy: przy równych punktach i setach rozstrzygają MAŁE
-- PUNKTY (suma z `turniej_mecze.sety`), nie alfabet.
--
-- Całość w transakcji wycofanej na końcu: baza zostaje taka jak przed testem.

\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  t uuid; g uuid; a uuid; b uuid; c uuid; d uuid; wynik uuid[];
  v_org uuid := (SELECT id FROM auth.users ORDER BY created_at LIMIT 1);
BEGIN
  INSERT INTO turnieje (organizator_id, nazwa, sport, format, data_startu, liczba_setow, wszystkie_sety, set_do_punktow,
                        punkty_za_wygrana, punkty_za_remis)
  VALUES (v_org, 'Test małych punktów', 'siatkówka', 'grupy_puchar', CURRENT_DATE, 2, true, 15, 2, 1)
  RETURNING id INTO t;
  INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (t, 'A') RETURNING id INTO g;
  -- Nazwy dobrane tak, żeby alfabet dawał ODWROTNĄ kolejność niż małe punkty.
  INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id) VALUES (t, 'Alfa', 'przyjeta', g) RETURNING id INTO a;
  INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id) VALUES (t, 'Zeta', 'przyjeta', g) RETURNING id INTO b;
  INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id) VALUES (t, 'Beta', 'przyjeta', g) RETURNING id INTO c;
  INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id) VALUES (t, 'Gamma', 'przyjeta', g) RETURNING id INTO d;

  -- Alfa 1:1 z Beta (małe 28:28), Zeta 1:1 z Gamma (małe 25:20).
  INSERT INTO turniej_mecze (turniej_id, numer, faza, grupa_id, druzyna_a_id, druzyna_b_id, status, wynik_a, wynik_b, sety)
  VALUES (t, 1, 'grupa', g, a, c, 'zakonczony', 1, 1, '[{"a":15,"b":13},{"a":13,"b":15}]'),
         (t, 2, 'grupa', g, b, d, 'zakonczony', 1, 1, '[{"a":15,"b":5},{"a":10,"b":15}]');

  wynik := kolejnosc_w_grupie(g);
  IF wynik[1] <> b THEN
    RAISE EXCEPTION 'Małe punkty: na 1. miejscu powinna być Zeta (+5), jest %',
      (SELECT nazwa FROM turniej_druzyny WHERE id = wynik[1]);
  END IF;
  IF wynik[4] <> d THEN
    RAISE EXCEPTION 'Małe punkty: na 4. miejscu powinna być Gamma (-5), jest %',
      (SELECT nazwa FROM turniej_druzyny WHERE id = wynik[4]);
  END IF;
  IF male_punkty(NULL, 'a') <> 0 OR male_punkty('[{"a":15,"b":12},{"a":14,"b":16}]', 'a') <> 29
     OR male_punkty('[{"a":15,"b":12},{"a":7,"b":3,"trwa":true}]', 'a') <> 15 THEN
    RAISE EXCEPTION 'male_punkty() liczy źle';
  END IF;
  RAISE NOTICE '✓ Turniej siatkówki: kolejność w grupie rozstrzygają małe punkty, nie alfabet.';
END $$;

ROLLBACK;
