-- ============================================================================
-- 213_krol_strzelcow_przy_remisie.sql — organizator rozstrzyga remis króla strzelców.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Uwaga właściciela po XIV Mikołajkowym Turnieju (2026-12-14):
-- przy równej liczbie goli aplikacja sama wybierała króla strzelców (mniej
-- meczów, potem alfabet), a „mniej meczów” jest w Bojo przybliżeniem
-- (lib/turniejStatystyki.ts). Organizator wie, kogo nagradza na dekoracji,
-- więc przy remisie wskazuje go sam, z opcjonalnym dopiskiem „dlaczego on”.
-- Bez wskazania remis zostaje remisem (ex aequo), nie losem z alfabetu.
--
-- Wskazanie liczy się WYŁĄCZNIE, gdy zawodnik nadal jest w remisie na czele
-- klasyfikacji (`krolStrzelcow()` w lib/turniejStatystyki.ts): gol dopisany
-- później nie zostawia na podium kogoś, kto już nie prowadzi.
--
-- Zapis istniejącą polityką „Turniej edytuje zarzadzajacy” (145), tak jak
-- wyróżnienia z 197. Same ADD COLUMN IF NOT EXISTS + ograniczenie zakładane
-- warunkowo: migracja daje się puścić drugi raz. Automatem.
-- ============================================================================

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS krol_strzelcow_zawodnik_id uuid
    REFERENCES turniej_zawodnicy(id) ON DELETE SET NULL;

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS krol_strzelcow_uzasadnienie text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'turnieje_krol_strzelcow_uzasadnienie_dlugosc'
  ) THEN
    ALTER TABLE turnieje
      ADD CONSTRAINT turnieje_krol_strzelcow_uzasadnienie_dlugosc
      CHECK (krol_strzelcow_uzasadnienie IS NULL OR char_length(krol_strzelcow_uzasadnienie) <= 200);
  END IF;
END $$;

COMMENT ON COLUMN turnieje.krol_strzelcow_zawodnik_id IS
  'Król strzelców wskazany przez organizatora przy remisie w klasyfikacji (213).';
COMMENT ON COLUMN turnieje.krol_strzelcow_uzasadnienie IS
  'Opcjonalny dopisek organizatora, dlaczego przy remisie wybrał tego zawodnika (213, do 200 znaków).';
