-- ============================================================================
-- 200_turniej_bez_wynikow_i_automat.sql — turniej bez wyników, mecze
-- zmieniające się same według godzin i czas gry ustawiany na meczu.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Turniej „Dzieci grają dla dzieci – Gramy dla Amelii” (Luboń,
-- 5.12.2026): 22 drużyny dzieci, trzy tury po 7–8 drużyn, trzy boiska,
-- KAŻDY Z KAŻDYM I BEZ WYNIKÓW. Najważniejszy jest terminarz: kto, kiedy,
-- na którym boisku, kto pauzuje. Bojo umiało dotąd wyłącznie turniej
-- z wynikiem, tabelą i podium. Decyzje właściciela z 2026-12-02:
--
-- 1. `turnieje.bez_wynikow` — interfejs chowa wynik, tabele, klasyfikację
--    strzelców, podium i wyróżnienia; konsola prowadzącego zostaje przy
--    starcie i końcu meczu. Baza dalej trzyma `wynik_a/b` (0:0) — kolumny
--    są NOT NULL, a flaga dotyczy POKAZYWANIA, nie modelu.
--
-- 2. `turnieje.tryb_meczow` — organizator WYBIERA:
--      'reczny'        prowadzący klika „Start” i „Koniec” (jak dotąd),
--      'automatyczny'  mecz rusza o `zaplanowany_at` i kończy się po czasie
--                      gry; zadanie `pg_cron` co minutę, bez człowieka.
--    Automat ma sens przy turnieju bez wyników (nikt nie musi stać przy
--    konsoli), ale nie jest do niego przypięty — to dwie osobne decyzje.
--
-- 3. `turniej_mecze.czas_gry_min` — czas gry JEDNEGO meczu, NULL = czas
--    z turnieju. Tura 1 gra po 11 min, tury 2 i 3 po 12 min, a turniej ma
--    jeden `czas_meczu_min`. Na meczu, nie na grupie: skrypt wgrywający
--    terminarz ustawia go wprost, a każdy widok, który ma w ręku mecz, nie
--    musi dociągać grupy.
--
-- Same dokładające zmiany (kolumny, funkcja, zadanie cron), automatem.
-- Daje się puścić drugi raz.
-- ============================================================================

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS bez_wynikow boolean NOT NULL DEFAULT false;

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS tryb_meczow text NOT NULL DEFAULT 'reczny';

ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_tryb_meczow_check;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_tryb_meczow_check
  CHECK (tryb_meczow IN ('reczny', 'automatyczny'));

ALTER TABLE turniej_mecze
  ADD COLUMN IF NOT EXISTS czas_gry_min integer;

ALTER TABLE turniej_mecze DROP CONSTRAINT IF EXISTS turniej_mecze_czas_gry_zakres;
ALTER TABLE turniej_mecze ADD CONSTRAINT turniej_mecze_czas_gry_zakres
  CHECK (czas_gry_min IS NULL OR czas_gry_min BETWEEN 1 AND 120);

COMMENT ON COLUMN turnieje.bez_wynikow IS
  'Turniej bez wyników (200): interfejs nie pokazuje wyniku, tabel, strzelców ani podium.';
COMMENT ON COLUMN turnieje.tryb_meczow IS
  'reczny = start/koniec klika prowadzący; automatyczny = pg_cron według zaplanowany_at (200).';
COMMENT ON COLUMN turniej_mecze.czas_gry_min IS
  'Czas gry tego meczu w minutach; NULL = turnieje.czas_meczu_min (200).';


-- ── Automat: start i koniec meczów według godzin ───────────────────────────
-- Koniec liczony od PÓŹNIEJSZEJ z dwóch chwil: planowej i faktycznego startu.
-- Prowadzący może w trybie automatycznym wystartować mecz ręcznie później
-- (dzieci nie zeszły z boiska) — wtedy automat nie ucina mu meczu po czasie
-- liczonym od planu, tylko daje pełny czas gry.
--
-- Mecze bez obu drużyn i bez godziny automat pomija: nie ma czego startować.
-- Kończy wyłącznie 'zaplanowany'/'trwa', więc walkower, mecz odwołany i mecz
-- zakończony ręką zostają nietknięte. Zwycięzcę liczy jak `zakoncz_mecz()`
-- (147), bez karnych; automat dotyczy w praktyce grup i ligi, a w drabince
-- remis zostaje bez zwycięzcy i czeka na prowadzącego (patrz niżej).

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
             + make_interval(mins => coalesce(m.czas_gry_min, t.czas_meczu_min)) AS koniec_at,
           coalesce(m.czas_gry_min, t.czas_meczu_min) AS minut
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

-- Wyłącznie dla crona i SQL Editora. Dostępna dla `anon` pozwalałaby
-- przyspieszyć cudzy turniej podsuniętym `p_teraz`.
REVOKE ALL ON FUNCTION przestaw_mecze_automatyczne(timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION przestaw_mecze_automatyczne(timestamptz) FROM anon, authenticated;


-- ── Harmonogram — co minutę ────────────────────────────────────────────────
-- Wzorem `143`: bez `pg_cron` (baza testowa) migracja ma przejść.
-- Co minutę, bo mecz trwa 10–15 minut, a przerwa między meczami 4 minuty:
-- rzadszy przebieg pokazywałby na tablicy mecz, który już się skończył.
-- Przy braku turniejów w trybie automatycznym przebieg to dwa puste UPDATE-y.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('bojo-turniej-automat')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'bojo-turniej-automat');
    PERFORM cron.schedule(
      'bojo-turniej-automat',
      '* * * * *',
      'SELECT przestaw_mecze_automatyczne()'
    );
    RAISE NOTICE 'Zadanie bojo-turniej-automat ustawione co minutę.';
  ELSE
    RAISE NOTICE 'pg_cron niewłączony — tryb automatyczny meczów turnieju NIE zadziała. Włącz: Database → Extensions → pg_cron, potem uruchom ten blok ponownie.';
  END IF;
END
$$;

-- SPRAWDZENIE PO URUCHOMIENIU:
--   SELECT jobname, schedule, active FROM cron.job WHERE jobname = 'bojo-turniej-automat';
--   SELECT przestaw_mecze_automatyczne();   -- ile meczów przestawił
