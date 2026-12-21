-- ============================================================================
-- turniej_tyczyn_terminarz_grupami.sql
-- X Turniej Futsalu o Puchar Super Liga Rzeszów (Tyczyn, 9.01.2027):
-- terminarz GRUPAMI, czyli grupa A gra wszystkie swoje mecze pod rząd,
-- potem wchodzi grupa B, potem C, potem D, a na końcu faza pucharowa.
-- ----------------------------------------------------------------------------
-- DLACZEGO: „Wygeneruj terminarz” w panelu (`ulozHarmonogram()`) układa mecze
-- KOLEJKAMI przez wszystkie grupy naraz (A, B, C, D, A, B, …). Przy jednym
-- boisku i czterech grupach to znaczy, że każda drużyna siedzi w hali cały
-- dzień. Organizator (wiadomość z 20.12) gra inaczej: jedna grupa rozgrywa
-- komplet i schodzi, wchodzi następna.
--
-- CO ROBI: przestawia ISTNIEJĄCE mecze w miejscu, niczego nie kasuje i nie
-- zakłada. Zostają drużyny w grupach, pary, identyfikatory meczów i powiązania
-- drabinki (kto z kim w ćwierćfinale, półfinały, mecz o 3. miejsce). Zmienia
-- się wyłącznie godzina, numer meczu („M12”) i boisko (pierwsze z listy).
--
-- KOLEJNOŚĆ W GRUPIE PIĘCIU: harmonogram organizatora (miejsca w grupie):
--   1-2, 3-4, 1-5, 2-3, 4-5, 1-3, 2-4, 3-5, 1-4, 2-5
-- Żadna drużyna nie gra dwóch meczów pod rząd, każda ma co najmniej jeden
-- mecz przerwy. Miejsce w grupie = `rozstawienie`, a przy remisie nazwa.
-- Gospodarz i gość w parze zostają, jak były.
--
-- GODZINY (domyślnie, jak w harmonogramie organizatora):
--   grupa A 08:30-10:45, B 11:00-13:15, C 13:30-15:45, D 16:00-18:15
--   (mecz co 15 min = 12 min gry + 3 min przerwy, z ustawień turnieju)
--   ćwierćfinały od 18:30 co 20 min, półfinały, mecz o 3. miejsce, finał.
--
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. Można puszczać ile razy
-- się chce: wynik jest zawsze ten sam. ODMAWIA, gdy któryś mecz już się
-- zaczął albo gdy meczów w grupach jeszcze nie ma.
--
-- KTÓRY TURNIEJ: w bazie bywają dwa „Super Liga Rzeszów”: założony skryptem
-- #596 (bez losowania, bez meczów) i założony w kreatorze, gdzie organizator
-- losował i generował terminarz. Skrypt bierze turniej ze stycznia 2027
-- z meczami w grupach; nie znajdzie, to wypisze kandydatów. Konkretny
-- turniej: wpisz jego id (z tej listy) w v_turniej.
-- PO URUCHOMIENIU nie klikaj w panelu „Wygeneruj od nowa”: panel ułoży
-- kolejkami jeszcze raz.
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_start_grup     time := NULL;   -- NULL = godzina startu turnieju (08:30)
  v_start_pucharu  time := NULL;   -- NULL = zaraz po ostatnim meczu grup (18:30)
  v_slot_pucharu   int  := 20;     -- minuty między meczami fazy pucharowej
  -- ──────────────────────────────────────────────────────────────────────────
  -- Konkretny turniej (id z listy, którą skrypt wypisuje przy błędzie); NULL = znajdź sam.
  v_turniej   uuid := NULL;
  v_kandydaci text;
  t           record;
  v_arena     uuid;
  v_slot_grup int;
  v_pocz      timestamptz;
  v_puchar    timestamptz;
  v_grupowych int;
BEGIN
  -- Turniejów „Super Liga Rzeszów” może być kilka: założony skryptem
  -- (stały identyfikator, bez losowania) i założony w kreatorze, gdzie
  -- organizator losował i generował terminarz. Bierzemy ten z meczami.
  IF v_turniej IS NULL THEN
    SELECT tu.id INTO v_turniej
      FROM turnieje tu
     WHERE (tu.id = md5('bojo-turniej-futsal-super-liga-rzeszow-tyczyn-2027-01-09')::uuid
            OR tu.nazwa ILIKE '%super%liga%' OR tu.nazwa ILIKE '%superliga%')
       AND tu.data_startu BETWEEN '2027-01-01' AND '2027-01-31'
       AND EXISTS (SELECT 1 FROM turniej_mecze m WHERE m.turniej_id = tu.id AND m.grupa_id IS NOT NULL)
     ORDER BY (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = tu.id) DESC, tu.created_at DESC
     LIMIT 1;
  END IF;
  IF v_turniej IS NULL THEN
    SELECT string_agg(format('%s | %s | %s | grup: %s, drużyn w grupach: %s, meczów: %s',
             tu.id, tu.nazwa, tu.data_startu,
             (SELECT count(*) FROM turniej_grupy g WHERE g.turniej_id = tu.id),
             (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = tu.id AND d.grupa_id IS NOT NULL),
             (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = tu.id)), E'\n')
      INTO v_kandydaci
      FROM turnieje tu
     WHERE tu.data_startu BETWEEN '2027-01-01' AND '2027-01-31';
    RAISE EXCEPTION E'Żaden turniej ze stycznia 2027 nie ma meczów w grupach. Najpierw losowanie i „Wygeneruj terminarz” w panelu, potem ten skrypt. Turnieje ze stycznia:\n%',
      coalesce(v_kandydaci, '(brak)');
  END IF;
  SELECT * INTO t FROM turnieje WHERE id = v_turniej;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma turnieju o id %.', v_turniej;
  END IF;

  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej AND status <> 'zaplanowany') THEN
    RAISE EXCEPTION 'Turniej już się toczy (są rozpoczęte mecze). Skrypt niczego nie zmieni.';
  END IF;
  SELECT count(*) INTO v_grupowych FROM turniej_mecze WHERE turniej_id = v_turniej AND grupa_id IS NOT NULL;
  IF v_grupowych = 0 THEN
    RAISE EXCEPTION 'Turniej % nie ma jeszcze meczów w grupach: najpierw losowanie i „Wygeneruj terminarz” w panelu.', t.nazwa;
  END IF;

  v_slot_grup := coalesce(t.czas_meczu_min, 12) + coalesce(t.przerwa_min, 3);
  v_pocz := (t.data_startu + coalesce(v_start_grup, t.godzina_startu::time, time '08:30')) AT TIME ZONE 'Europe/Warsaw';
  v_puchar := coalesce(
    (t.data_startu + v_start_pucharu) AT TIME ZONE 'Europe/Warsaw',
    v_pocz + v_grupowych * v_slot_grup * interval '1 minute');

  SELECT id INTO v_arena FROM turniej_areny WHERE turniej_id = v_turniej ORDER BY kolejnosc, created_at LIMIT 1;

  -- Numery najpierw poza zakres, bo (turniej_id, numer) jest unikalne.
  UPDATE turniej_mecze SET numer = numer + 100000 WHERE turniej_id = v_turniej;

  WITH miejsca AS (
    -- Miejsce drużyny w grupie: 1..n wg rozstawienia, potem nazwy.
    SELECT d.id, d.grupa_id,
           row_number() OVER (PARTITION BY d.grupa_id ORDER BY d.rozstawienie NULLS LAST, lower(d.nazwa)) AS poz,
           count(*)     OVER (PARTITION BY d.grupa_id) AS n
      FROM turniej_druzyny d
     WHERE d.turniej_id = v_turniej AND d.grupa_id IS NOT NULL
  ),
  wzor(n, a, b, k) AS (VALUES
    -- 5 drużyn: harmonogram organizatora, nikt nie gra pod rząd
    (5, 1, 2, 1), (5, 3, 4, 2), (5, 1, 5, 3), (5, 2, 3, 4), (5, 4, 5, 5),
    (5, 1, 3, 6), (5, 2, 4, 7), (5, 3, 5, 8), (5, 1, 4, 9), (5, 2, 5, 10),
    -- 4 drużyny (gdyby ktoś odpadł przed turniejem): też bez meczu pod rząd
    (4, 1, 2, 1), (4, 3, 4, 2), (4, 1, 3, 3), (4, 2, 4, 4), (4, 1, 4, 5), (4, 2, 3, 6),
    -- 6 drużyn: koło Bergera, kolejka po kolejce
    (6, 1, 6, 1), (6, 2, 5, 2), (6, 3, 4, 3), (6, 1, 5, 4), (6, 4, 6, 5), (6, 2, 3, 6),
    (6, 1, 4, 7), (6, 3, 5, 8), (6, 2, 6, 9), (6, 1, 3, 10), (6, 2, 4, 11), (6, 5, 6, 12),
    (6, 1, 2, 13), (6, 3, 6, 14), (6, 4, 5, 15)
  ),
  grupowe AS (
    SELECT m.id,
           row_number() OVER (
             ORDER BY g.nazwa,
                      w.k NULLS LAST,          -- wzór, gdy jest
                      m.kolejka NULLS LAST,    -- inaczej kolejność z panelu
                      m.numer
           ) AS lp
      FROM turniej_mecze m
      JOIN turniej_grupy g ON g.id = m.grupa_id
      LEFT JOIN miejsca ma ON ma.id = m.druzyna_a_id
      LEFT JOIN miejsca mb ON mb.id = m.druzyna_b_id
      LEFT JOIN wzor w ON w.n = ma.n
                      AND w.a = least(ma.poz, mb.poz) AND w.b = greatest(ma.poz, mb.poz)
     WHERE m.turniej_id = v_turniej AND m.grupa_id IS NOT NULL
  )
  UPDATE turniej_mecze m
     SET numer = gr.lp,
         zaplanowany_at = v_pocz + (gr.lp - 1) * v_slot_grup * interval '1 minute',
         arena_id = coalesce(v_arena, m.arena_id)
    FROM grupowe gr
   WHERE m.id = gr.id;

  WITH pucharowe AS (
    SELECT m.id,
           row_number() OVER (
             ORDER BY array_position(
                        ARRAY['1/32','1/16','1/8','cwierc','polfinal','o_3_miejsce','final'], m.faza) NULLS LAST,
                      m.pozycja_w_drabince NULLS LAST, m.numer
           ) AS lp
      FROM turniej_mecze m
     WHERE m.turniej_id = v_turniej AND m.grupa_id IS NULL
  )
  UPDATE turniej_mecze m
     SET numer = v_grupowych + p.lp,
         zaplanowany_at = v_puchar + (p.lp - 1) * v_slot_pucharu * interval '1 minute',
         arena_id = coalesce(v_arena, m.arena_id)
    FROM pucharowe p
   WHERE m.id = p.id;

  -- ── Kontrola ─────────────────────────────────────────────────────────────
  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej AND numer > 100000) THEN
    RAISE EXCEPTION 'Któryś mecz nie dostał nowego numeru.';
  END IF;
  IF (SELECT count(*) <> count(DISTINCT zaplanowany_at) FROM turniej_mecze WHERE turniej_id = v_turniej) THEN
    RAISE EXCEPTION 'Dwa mecze o tej samej godzinie.';
  END IF;
  IF EXISTS (
    -- Ta sama drużyna w dwóch kolejnych meczach (po numerze).
    SELECT 1
      FROM turniej_mecze m1
      JOIN turniej_mecze m2 ON m2.turniej_id = m1.turniej_id AND m2.numer = m1.numer + 1
     WHERE m1.turniej_id = v_turniej
       AND (m1.druzyna_a_id IN (m2.druzyna_a_id, m2.druzyna_b_id)
         OR m1.druzyna_b_id IN (m2.druzyna_a_id, m2.druzyna_b_id))
       AND m1.grupa_id IS NOT NULL
       AND (SELECT count(*) FROM turniej_druzyny d WHERE d.grupa_id = m1.grupa_id) BETWEEN 4 AND 6
  ) THEN
    RAISE EXCEPTION 'Wyszedł mecz pod rząd dla tej samej drużyny: sprawdź rozstawienie w grupach.';
  END IF;

  RAISE NOTICE 'Gotowe (% / %): % meczów w grupach od %, faza pucharowa od %.',
    t.nazwa, v_turniej, v_grupowych,
    to_char(v_pocz AT TIME ZONE 'Europe/Warsaw', 'HH24:MI'),
    to_char(v_puchar AT TIME ZONE 'Europe/Warsaw', 'HH24:MI');
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT m.numer AS nr,
       to_char(m.zaplanowany_at AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS godz,
       coalesce('Grupa ' || g.nazwa, m.faza) AS etap,
       coalesce(a.nazwa, '?') || ' – ' || coalesce(b.nazwa, '?') AS mecz
  FROM turniej_mecze m
  JOIN turnieje t ON t.id = m.turniej_id
  LEFT JOIN turniej_grupy g ON g.id = m.grupa_id
  LEFT JOIN turniej_druzyny a ON a.id = m.druzyna_a_id
  LEFT JOIN turniej_druzyny b ON b.id = m.druzyna_b_id
 WHERE (t.nazwa ILIKE '%super%liga%' OR t.nazwa ILIKE '%superliga%')
   AND t.data_startu BETWEEN '2027-01-01' AND '2027-01-31'
 ORDER BY t.id, m.numer;
