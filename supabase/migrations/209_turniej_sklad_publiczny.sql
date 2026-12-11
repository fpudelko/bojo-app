-- ============================================================================
-- 209_turniej_sklad_publiczny.sql — skład drużyny turnieju widzi każdy
-- ----------------------------------------------------------------------------
-- PO CO. Decyzja właściciela z 2026-12-10, po drugim przeglądzie pierwszej
-- wizyty: kafel „Gram w drużynie” na stronie turnieju prowadził zawodnika
-- z linku do kłódki „Zaloguj się, żeby zobaczyć skład”. To dokładnie ta osoba,
-- którą turniej ma wciągnąć do Bojo, a dostawała ścianę. Właściciel: „ma
-- wyświetlać listę graczy”, z imieniem i nazwiskiem.
--
-- CO SIĘ ZMIENIA. Polityka "Sklad czyta zalogowany" z `145` (ściana
-- logowania) ustępuje "Sklad czyta kazdy". Zapis składu bez zmian: dopisuje
-- i kasuje kapitan albo organizator, „to ja” wymaga konta.
--
-- Telefon kapitana zostaje schowany (to kolumna `turniej_druzyny`, odebrana
-- grantem w `145`, ta migracja jej nie dotyka). Zdarzenia meczu (strzelcy)
-- były publiczne już od `147`.
-- ============================================================================

DROP POLICY IF EXISTS "Sklad czyta zalogowany" ON turniej_zawodnicy;
DROP POLICY IF EXISTS "Sklad czyta kazdy" ON turniej_zawodnicy;
CREATE POLICY "Sklad czyta kazdy" ON turniej_zawodnicy FOR SELECT USING (true);
