-- ============================================================================
-- turniej_tyczyn_terminarz_grupami.sql
-- Jubileuszowy X Turniej Futsalu o Puchar Super Liga Rzeszów (Tyczyn,
-- 9.01.2027), TYLKO ten turniej (id bfd09582-…, adres
-- /turnieje/jubileuszowy-x-turniej-futsalu-o-puchar-super-liga-r-tyczyn-09-01-2027).
-- Zakłada terminarz GRUPAMI: grupa A gra wszystkie swoje mecze pod rząd,
-- potem wchodzi B, potem C, potem D, na końcu faza pucharowa.
-- ----------------------------------------------------------------------------
-- DLACZEGO: „Wygeneruj terminarz” w panelu (`ulozHarmonogram()`) układa mecze
-- KOLEJKAMI przez wszystkie grupy naraz (A, B, C, D, A, B, …). Przy jednym
-- boisku każda drużyna siedziałaby w hali cały dzień. Organizator (wiadomość
-- z 20.12) gra grupa po grupie.
--
-- STAN WYJŚCIOWY (21.12): grupy A-D wylosowane w panelu, po 5 drużyn,
-- meczów brak. Skrypt bierze grupy, JAK SĄ, niczego nie losuje.
--
-- KOLEJNOŚĆ W GRUPIE: harmonogram organizatora (miejsca w grupie):
--   1-2, 3-4, 1-5, 2-3, 4-5, 1-3, 2-4, 3-5, 1-4, 2-5
-- Nikt nie gra dwóch meczów pod rząd. Miejsce w grupie = `rozstawienie`
-- (puste na końcu), przy remisie nazwa.
--
-- GODZINY (harmonogram organizatora, mecz co 15 min = 12 gry + 3 przerwy):
--   A 08:30-10:45, B 11:00-13:15, C 13:30-15:45, D 16:00-18:15
--   ćwierćfinały 18:30 (1A–2B), 18:50 (1B–2A), 19:10 (1C–2D), 19:30 (1D–2C)
--   półfinały 19:50, 20:10, mecz o 3. miejsce 20:30, finał 20:50
-- Ćwierćfinały biorą miejsca z grup (175): po ostatnim meczu grupy
-- `wypelnij_z_grupy()` sama wpisuje 1. i 2. miejsce.
--
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. Można powtarzać: mecze
-- (jeszcze nierozpoczęte) zakłada od nowa, grup i drużyn nie rusza.
-- ODMAWIA, gdy któryś mecz już się zaczął.
-- PO URUCHOMIENIU nie klikaj w panelu „Wygeneruj od nowa”.
-- ============================================================================

DO $$
DECLARE
  v_turniej uuid := md5('bojo-turniej-futsal-super-liga-rzeszow-tyczyn-2027-01-09')::uuid;
  t         record;
  v_arena   uuid;
  v_g       jsonb := '{}'::jsonb;   -- nazwa grupy → id
  v_d       jsonb := '{}'::jsonb;   -- miejsce (A1) → id drużyny
  v_m       jsonb := '{}'::jsonb;   -- numer meczu pucharowego → id
  v_id      uuid;
  v_slot    int;
  r         record;
BEGIN
  SELECT * INTO t FROM turnieje WHERE id = v_turniej;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brak turnieju % (Tyczyn 9.01.2027).', v_turniej;
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej AND status <> 'zaplanowany') THEN
    RAISE EXCEPTION 'Turniej już się toczy (są rozpoczęte mecze). Skrypt niczego nie zmieni.';
  END IF;

  -- Grupy A-D po 5 drużyn, tak jak je wylosowano.
  SELECT jsonb_object_agg(nazwa, id) INTO v_g FROM turniej_grupy WHERE turniej_id = v_turniej;
  IF v_g IS NULL OR NOT (v_g ?& ARRAY['A','B','C','D']) OR (SELECT count(*) FROM jsonb_object_keys(v_g)) <> 4 THEN
    RAISE EXCEPTION 'Turniej musi mieć dokładnie grupy A, B, C, D (jest: %).', coalesce(v_g::text, 'brak');
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_grupy g
     WHERE g.turniej_id = v_turniej
       AND (SELECT count(*) FROM turniej_druzyny d WHERE d.grupa_id = g.id) <> 5
  ) THEN
    RAISE EXCEPTION 'Każda grupa musi mieć 5 drużyn: %',
      (SELECT string_agg(g.nazwa || '=' || (SELECT count(*) FROM turniej_druzyny d WHERE d.grupa_id = g.id), ', ' ORDER BY g.nazwa)
         FROM turniej_grupy g WHERE g.turniej_id = v_turniej);
  END IF;

  SELECT jsonb_object_agg(g.nazwa || x.poz, x.id) INTO v_d
    FROM (SELECT d.id, d.grupa_id,
                 row_number() OVER (PARTITION BY d.grupa_id ORDER BY d.rozstawienie NULLS LAST, lower(d.nazwa)) AS poz
            FROM turniej_druzyny d WHERE d.turniej_id = v_turniej AND d.grupa_id IS NOT NULL) x
    JOIN turniej_grupy g ON g.id = x.grupa_id;

  SELECT id INTO v_arena FROM turniej_areny WHERE turniej_id = v_turniej ORDER BY kolejnosc, created_at LIMIT 1;
  IF v_arena IS NULL THEN
    INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (v_turniej, 'Boisko 1', 1) RETURNING id INTO v_arena;
  END IF;

  v_slot := coalesce(t.czas_meczu_min, 12) + coalesce(t.przerwa_min, 3);

  -- Mecze od nowa (żaden się nie zaczął, sprawdzone wyżej).
  DELETE FROM turniej_mecze WHERE turniej_id = v_turniej;

  -- Faza grupowa: grupa po grupie, kolejność z harmonogramu organizatora.
  FOR r IN
    SELECT (g.n - 1) * 10 + m.nr AS numer, m.nr AS kolejka,
           g.nazwa AS grupa, g.nazwa || m.a AS a, g.nazwa || m.b AS b
      FROM (VALUES (1, 'A'), (2, 'B'), (3, 'C'), (4, 'D')) AS g(n, nazwa)
     CROSS JOIN (VALUES
       (1, 1, 2), (2, 3, 4), (3, 1, 5), (4, 2, 3), (5, 4, 5),
       (6, 1, 3), (7, 2, 4), (8, 3, 5), (9, 1, 4), (10, 2, 5)
     ) AS m(nr, a, b)
     ORDER BY 1
  LOOP
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, grupa_id, kolejka, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at
    ) VALUES (
      v_turniej, r.numer, 'grupa', (v_g ->> r.grupa)::uuid, r.kolejka,
      (v_d ->> r.a)::uuid, (v_d ->> r.b)::uuid, v_arena,
      (t.data_startu + coalesce(t.godzina_startu::time, time '08:30')) AT TIME ZONE 'Europe/Warsaw'
        + (r.numer - 1) * v_slot * interval '1 minute'
    );
  END LOOP;

  -- Ćwierćfinały: miejsca z grup.
  FOR r IN SELECT * FROM (VALUES
    (41, '18:30', 1, 'A', 1, 'B', 2),
    (42, '18:50', 2, 'B', 1, 'A', 2),
    (43, '19:10', 3, 'C', 1, 'D', 2),
    (44, '19:30', 4, 'D', 1, 'C', 2)
  ) AS x(numer, godz, poz, ga, ma, gb, mb)
  LOOP
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, pozycja_w_drabince, arena_id, zaplanowany_at, czas_gry_min,
      zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
    ) VALUES (
      v_turniej, r.numer, 'cwierc', r.poz, v_arena,
      (t.data_startu + r.godz::time) AT TIME ZONE 'Europe/Warsaw', t.czas_meczu_min,
      (v_g ->> r.ga)::uuid, r.ma, (v_g ->> r.gb)::uuid, r.mb
    ) RETURNING id INTO v_id;
    v_m := v_m || jsonb_build_object(r.numer::text, v_id);
  END LOOP;

  -- Półfinały, mecz o 3. miejsce, finał.
  FOR r IN SELECT * FROM (VALUES
    (45, '19:50', 'polfinal',    1, 41, 'zwyciezca', 42, 'zwyciezca'),
    (46, '20:10', 'polfinal',    2, 43, 'zwyciezca', 44, 'zwyciezca'),
    (47, '20:30', 'o_3_miejsce', 1, 45, 'przegrany', 46, 'przegrany'),
    (48, '20:50', 'final',       1, 45, 'zwyciezca', 46, 'zwyciezca')
  ) AS x(numer, godz, faza, poz, za, ta, zb, tb)
  LOOP
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, pozycja_w_drabince, arena_id, zaplanowany_at, czas_gry_min,
      zrodlo_a_mecz_id, zrodlo_a_typ, zrodlo_b_mecz_id, zrodlo_b_typ
    ) VALUES (
      v_turniej, r.numer, r.faza, r.poz, v_arena,
      (t.data_startu + r.godz::time) AT TIME ZONE 'Europe/Warsaw', t.czas_meczu_min,
      (v_m ->> r.za::text)::uuid, r.ta, (v_m ->> r.zb::text)::uuid, r.tb
    ) RETURNING id INTO v_id;
    v_m := v_m || jsonb_build_object(r.numer::text, v_id);
  END LOOP;

  -- ── Kontrola ─────────────────────────────────────────────────────────────
  IF (SELECT count(*) FROM turniej_mecze WHERE turniej_id = v_turniej) <> 48 THEN
    RAISE EXCEPTION 'Oczekiwano 48 meczów.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_druzyny d
     WHERE d.turniej_id = v_turniej AND d.grupa_id IS NOT NULL
       AND (SELECT count(*) FROM turniej_mecze x
             WHERE x.grupa_id = d.grupa_id AND (x.druzyna_a_id = d.id OR x.druzyna_b_id = d.id)) <> 4
  ) THEN
    RAISE EXCEPTION 'Któraś drużyna nie ma 4 meczów w grupie.';
  END IF;
  IF (SELECT count(DISTINCT zaplanowany_at) FROM turniej_mecze WHERE turniej_id = v_turniej) <> 48 THEN
    RAISE EXCEPTION 'Dwa mecze o tej samej godzinie.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_mecze m1
      JOIN turniej_mecze m2 ON m2.turniej_id = m1.turniej_id AND m2.numer = m1.numer + 1
     WHERE m1.turniej_id = v_turniej AND m1.grupa_id IS NOT NULL
       AND (m1.druzyna_a_id IN (m2.druzyna_a_id, m2.druzyna_b_id)
         OR m1.druzyna_b_id IN (m2.druzyna_a_id, m2.druzyna_b_id))
  ) THEN
    RAISE EXCEPTION 'Wyszedł mecz pod rząd dla tej samej drużyny.';
  END IF;

  RAISE NOTICE 'Gotowe: 40 meczów w grupach (A, potem B, C, D) i 8 w fazie pucharowej.';
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT m.numer AS nr,
       to_char(m.zaplanowany_at AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS godz,
       coalesce('Grupa ' || g.nazwa, m.faza) AS etap,
       coalesce(a.nazwa, '?') || ' – ' || coalesce(b.nazwa, '?') AS mecz
  FROM turniej_mecze m
  LEFT JOIN turniej_grupy g ON g.id = m.grupa_id
  LEFT JOIN turniej_druzyny a ON a.id = m.druzyna_a_id
  LEFT JOIN turniej_druzyny b ON b.id = m.druzyna_b_id
 WHERE m.turniej_id = md5('bojo-turniej-futsal-super-liga-rzeszow-tyczyn-2027-01-09')::uuid
 ORDER BY m.numer;
