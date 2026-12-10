-- ============================================================================
-- 209_turniej_organizator_tekstem.sql — kto organizuje turniej, wpisane ręką
-- ----------------------------------------------------------------------------
-- PO CO. Drugi przegląd pierwszej wizyty (2026-12-10): strona turnieju nie
-- mówiła, kto go organizuje, a XIV Mikołajkowy miał kontakty wklejone w długi
-- opis. Nazwy z konta (`organizator_id`) pokazać się nie da: turnieje często
-- zakłada właściciel Bojo w imieniu klubu, więc wiersz pokazywałby jego,
-- a nie organizatora (stąd ukrywanie w `lib/organizatorTurnieju.ts`).
--
-- Dwie kolumny tekstowe, obie opcjonalne. Pusta nazwa = wiersz
-- „Organizuje: …” zostaje taki jak dotąd (z konta albo ukryty). Kontakt
-- pokazuje się tylko wtedy, gdy organizator sam go wpisze.
--
-- RLS bez zmian: kolumny dziedziczą polityki `turnieje` (czyta każdy, kto
-- widzi turniej; zmienia ten, kto może edytować turniej).
-- ============================================================================

ALTER TABLE turnieje ADD COLUMN IF NOT EXISTS organizator_nazwa text
  CHECK (organizator_nazwa IS NULL OR char_length(organizator_nazwa) <= 80);
ALTER TABLE turnieje ADD COLUMN IF NOT EXISTS organizator_kontakt text
  CHECK (organizator_kontakt IS NULL OR char_length(organizator_kontakt) <= 120);
