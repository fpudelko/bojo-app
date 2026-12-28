-- 233_kolejnosc_meczow_turnieju.sql
-- Prośba właściciela z 2026-12-28: mecze w terminarzu przestawia się palcem
-- albo myszą (zamiana dwóch meczów, wstawienie między inne, przesunięcie przerwy).
--
-- DLACZEGO FUNKCJA, A NIE POJEDYNCZE UPDATE'Y. Jedno wstawienie zmienia godziny
-- kilkunastu meczów naraz. Zapis mecz po meczu, przerwany w połowie słabym
-- zasięgiem na hali, zostawiałby dwa mecze o tej samej godzinie na jednym
-- boisku. Tu wszystko wchodzi albo nic.
--
-- NUMERY („M5”) idą za godziną, jak w generatorze. Indeks `(turniej_id, numer)`
-- jest unikalny i sprawdzany od razu, więc numery najpierw schodzą na minus,
-- a dopiero potem dostają nowe wartości.
--
-- Mecz, który w międzyczasie się zaczął, odrzuca CAŁY zapis: prowadzący jest już
-- przy boisku i jego godzina to historia.
--
-- Tylko dokłada. Drugi przebieg nic nie psuje.

CREATE OR REPLACE FUNCTION zapisz_kolejnosc_meczow(
  p_turniej   uuid,
  p_mecze     jsonb,
  p_przerwy   jsonb   DEFAULT '[]'::jsonb,
  p_powiadom  boolean DEFAULT false
) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_ile      int := jsonb_array_length(coalesce(p_mecze, '[]'::jsonb));
  v_gotowych int;
  v_zmienione uuid[];
BEGIN
  IF NOT coalesce(czy_zarzadza_turniejem(p_turniej), false) THEN
    RAISE EXCEPTION 'Brak uprawnień do zmiany terminarza tego turnieju.' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM turniej_mecze WHERE turniej_id = p_turniej ORDER BY id FOR UPDATE;

  SELECT count(DISTINCT m.id) INTO v_gotowych
    FROM jsonb_array_elements(p_mecze) AS j
    JOIN turniej_mecze m ON m.id = (j->>'id')::uuid
   WHERE m.turniej_id = p_turniej AND m.status = 'zaplanowany';
  IF v_gotowych <> v_ile THEN
    RAISE EXCEPTION 'Terminarz zmienił się w międzyczasie (mecz już się zaczął albo go nie ma). Odśwież stronę i spróbuj ponownie.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_mecze) AS j
     WHERE (j->>'zaplanowanyAt') IS NULL OR (j->>'numer') IS NULL OR (j->>'numer')::int < 1
        OR (NULLIF(j->>'arenaId','') IS NOT NULL AND NOT EXISTS (
              SELECT 1 FROM turniej_areny a WHERE a.id = (j->>'arenaId')::uuid AND a.turniej_id = p_turniej))
  ) THEN
    RAISE EXCEPTION 'Nieprawidłowe dane terminarza.';
  END IF;

  SELECT array_agg(m.id) INTO v_zmienione
    FROM jsonb_array_elements(p_mecze) AS j
    JOIN turniej_mecze m ON m.id = (j->>'id')::uuid
   WHERE m.zaplanowany_at IS DISTINCT FROM (j->>'zaplanowanyAt')::timestamptz
      OR m.arena_id IS DISTINCT FROM NULLIF(j->>'arenaId','')::uuid;

  UPDATE turniej_mecze m SET numer = -m.numer
    FROM jsonb_array_elements(p_mecze) AS j WHERE m.id = (j->>'id')::uuid;
  UPDATE turniej_mecze m
     SET numer          = (j->>'numer')::int,
         arena_id       = NULLIF(j->>'arenaId','')::uuid,
         zaplanowany_at = (j->>'zaplanowanyAt')::timestamptz
    FROM jsonb_array_elements(p_mecze) AS j WHERE m.id = (j->>'id')::uuid;

  UPDATE turniej_przerwy p
     SET od_at = (j->>'odAt')::timestamptz, do_at = (j->>'doAt')::timestamptz
    FROM jsonb_array_elements(coalesce(p_przerwy, '[]'::jsonb)) AS j
   WHERE p.id = (j->>'id')::uuid AND p.turniej_id = p_turniej;

  -- Tylko zawodnicy drużyn, którym zmieniła się godzina albo boisko.
  IF p_powiadom AND v_zmienione IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    SELECT DISTINCT z.user_id, 'turniej_zmiana_terminu', 'Zmiana terminarza',
           'Sprawdź nowe godziny swoich meczów: ' || t.nazwa, p_turniej
      FROM turniej_mecze m
      JOIN turniej_zawodnicy z ON z.druzyna_id IN (m.druzyna_a_id, m.druzyna_b_id)
      JOIN turnieje t ON t.id = p_turniej
     WHERE m.id = ANY (v_zmienione) AND z.user_id IS NOT NULL;
  END IF;

  RETURN v_ile;
END $$;

REVOKE ALL ON FUNCTION zapisz_kolejnosc_meczow(uuid, jsonb, jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION zapisz_kolejnosc_meczow(uuid, jsonb, jsonb, boolean) TO authenticated;
