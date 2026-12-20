-- ============================================================================
-- 221: osobny czas meczu w fazie pucharowej — ustawienie turnieju
-- ============================================================================
--
-- DLACZEGO. Turniej „grupy + puchar” często gra drabinkę dłużej niż grupy
-- (Suchy Las 9.01.2027: grupy 11 min, puchar 12 min). Od `201` da się to
-- zapisać na MECZU (`turniej_mecze.czas_gry_min`), ale tylko skryptem albo
-- SQL-em: panel organizatora miał jedno pole „Czas meczu”, a generator
-- terminarza dawał każdemu meczowi ten sam slot. Prośba organizatora
-- 2026-12-20: „podziel czasy meczów na fazy w ustawieniach”.
--
-- CO.
-- 1. `turnieje.czas_meczu_puchar_min` — czas meczu drabinki (ćwierćfinały,
--    półfinały, mecz o 3. miejsce, finał). NULL = jak w grupach, czyli
--    `czas_meczu_min`. Grupa finałowa gra jako `grupa`, więc liczy się do
--    fazy grupowej.
-- 2. `czas_gry_meczu_min()` — JEDNA reguła, ta sama co `czasGryMeczu()`
--    w `frontend/src/lib/zegarMeczu.ts`: własny czas meczu, potem czas
--    pucharu dla meczu drabinki, potem czas turnieju.
-- 3. Automat (`przestaw_mecze_automatyczne()`, 201) liczy koniec meczu tą
--    funkcją. Ciało przepisane z `201` bez innych zmian.
-- 4. Przeniesienie: turniej „grupy + puchar”, w którym WSZYSTKIE mecze
--    drabinki mają ten sam własny czas (tak wgrał je skrypt), dostaje go jako
--    ustawienie, a mecze tracą nadpisanie. Bez tego organizator zmieniłby
--    czas pucharu w panelu i nic by się nie stało, bo czas meczu wygrywa.
--    Wynik dla każdego meczu jest identyczny przed i po.
--
-- Same dokładające zmiany (kolumna, funkcje, UPDATE bez zmiany znaczenia).
-- Daje się puścić drugi raz: po pierwszym przebiegu mecze drabinki nie mają
-- już własnego czasu, więc przeniesienie nie ma czego ruszyć.
-- ============================================================================

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS czas_meczu_puchar_min integer;

ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_czas_meczu_puchar_zakres;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_czas_meczu_puchar_zakres
  CHECK (czas_meczu_puchar_min IS NULL OR czas_meczu_puchar_min BETWEEN 5 AND 120);

COMMENT ON COLUMN turnieje.czas_meczu_puchar_min IS
  'Czas meczu w fazie pucharowej w minutach; NULL = czas_meczu_min (221).';


-- ── Jedna reguła czasu gry meczu ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION czas_gry_meczu_min(
  p_czas_gry_min    integer,
  p_faza            text,
  p_czas_meczu_min  integer,
  p_czas_puchar_min integer
) RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_czas_gry_min > 0 THEN p_czas_gry_min
    WHEN p_faza NOT IN ('grupa', 'liga') AND p_czas_puchar_min > 0 THEN p_czas_puchar_min
    ELSE p_czas_meczu_min
  END
$$;


-- ── Automat: koniec meczu z czasem fazy ────────────────────────────────────

CREATE OR REPLACE FUNCTION przestaw_mecze_automatyczne(p_teraz timestamptz DEFAULT now())
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ile_start  integer;
  v_ile_koniec integer;
BEGIN
  -- 1. Koniec: wszystko, czego czas gry minął (także mecz, który automat
  --    przegapił w całości, np. po przerwie w działaniu crona).
  WITH do_konca AS (
    SELECT m.id,
           greatest(m.zaplanowany_at, coalesce(m.rozpoczety_at, m.zaplanowany_at))
             + make_interval(mins => czas_gry_meczu_min(m.czas_gry_min, m.faza, t.czas_meczu_min, t.czas_meczu_puchar_min)) AS koniec_at,
           czas_gry_meczu_min(m.czas_gry_min, m.faza, t.czas_meczu_min, t.czas_meczu_puchar_min) AS minut
      FROM turniej_mecze m
      JOIN turnieje t ON t.id = m.turniej_id
     WHERE t.tryb_meczow = 'automatyczny'
       AND t.status IN ('zapisy', 'zamkniete_zapisy', 'trwa')
       AND m.status IN ('zaplanowany', 'trwa')
       AND m.zaplanowany_at IS NOT NULL
       AND m.druzyna_a_id IS NOT NULL AND m.druzyna_b_id IS NOT NULL
       -- Remis w drabince wymaga karnych, a tych automat nie zna.
       AND (m.faza IN ('grupa', 'liga') OR m.wynik_a <> m.wynik_b)
  )
  UPDATE turniej_mecze m SET
    status        = 'zakonczony',
    rozpoczety_at = coalesce(m.rozpoczety_at, m.zaplanowany_at),
    zakonczony_at = d.koniec_at,
    zegar_od      = NULL,
    zegar_sekundy = d.minut * 60,
    zwyciezca_id  = CASE WHEN m.wynik_a > m.wynik_b THEN m.druzyna_a_id
                         WHEN m.wynik_b > m.wynik_a THEN m.druzyna_b_id END
    FROM do_konca d
   WHERE m.id = d.id AND d.koniec_at <= p_teraz;
  GET DIAGNOSTICS v_ile_koniec = ROW_COUNT;

  -- 2. Start: mecz, którego godzina przyszła. Zegar rusza od planowej
  --    godziny, nie od chwili przebiegu crona — inaczej każdy mecz miałby
  --    do minuty „spóźnienia” na zegarze.
  UPDATE turniej_mecze m SET
    status        = 'trwa',
    rozpoczety_at = m.zaplanowany_at,
    zegar_od      = m.zaplanowany_at,
    zegar_sekundy = 0,
    polowa        = 1
    FROM turnieje t
   WHERE t.id = m.turniej_id
     AND t.tryb_meczow = 'automatyczny'
     AND t.status IN ('zapisy', 'zamkniete_zapisy', 'trwa')
     AND m.status = 'zaplanowany'
     AND m.zaplanowany_at IS NOT NULL
     AND m.zaplanowany_at <= p_teraz
     AND m.druzyna_a_id IS NOT NULL AND m.druzyna_b_id IS NOT NULL;
  GET DIAGNOSTICS v_ile_start = ROW_COUNT;

  RETURN v_ile_start + v_ile_koniec;
END $$;

REVOKE ALL ON FUNCTION przestaw_mecze_automatyczne(timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION przestaw_mecze_automatyczne(timestamptz) FROM anon, authenticated;


-- ── Przeniesienie czasu drabinki z meczów do ustawienia ────────────────────

WITH jednolity AS (
  SELECT m.turniej_id, min(m.czas_gry_min) AS czas
    FROM turniej_mecze m
    JOIN turnieje t ON t.id = m.turniej_id
   WHERE t.format = 'grupy_puchar'
     AND t.czas_meczu_puchar_min IS NULL
     AND m.faza NOT IN ('grupa', 'liga')
   GROUP BY m.turniej_id
  HAVING count(*) = count(m.czas_gry_min)              -- każdy mecz drabinki ma własny czas
     AND min(m.czas_gry_min) = max(m.czas_gry_min)     -- i jest to ten sam czas
     AND min(m.czas_gry_min) BETWEEN 5 AND 120         -- mieści się w CHECK-u turnieju
),
ustawione AS (
  UPDATE turnieje t SET czas_meczu_puchar_min = j.czas
    FROM jednolity j
   WHERE t.id = j.turniej_id
  RETURNING t.id
)
UPDATE turniej_mecze m SET czas_gry_min = NULL
  FROM ustawione u
 WHERE m.turniej_id = u.id
   AND m.faza NOT IN ('grupa', 'liga');
