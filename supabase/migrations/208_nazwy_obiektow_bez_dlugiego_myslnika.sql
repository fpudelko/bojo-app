-- 208: nazwy obiektów bez długiego myślnika (audyt pierwszej wizyty 2026-12-10, 7.3)
--
-- DLACZEGO. Import z OSM składał nazwę obiektu z dwóch części długim
-- myślnikiem: „Ośrodek Przywodny Rataje — boisko piłkarskie”. Taka nazwa stała
-- na karcie meczu na samej górze strony głównej, a zasada repo (AGENTS.md)
-- zakazuje „—” w treści widocznej dla użytkownika. Właściciel wybrał poprawkę
-- RAZ, w bazie, zamiast zamiany przy każdym wyświetleniu w kilkunastu miejscach.
--
-- Zamiana: „A — b” → „A, b”. Ta sama zamiana w `events.field_name`, bo mecz
-- trzyma kopię nazwy obiektu z chwili założenia i to ona jest na karcie.
--
-- Adresy stron obiektów się nie zmieniają: slug (`slugBoiska()`) kończy się
-- fragmentem identyfikatora, a myślnik i przecinek `slugify()` i tak zjada.
-- `fields.szukaj_norm` jest kolumną generowaną, przelicza się sama.
--
-- DA SIĘ PUŚCIĆ DRUGI RAZ: drugi przebieg nie znajduje już żadnego „—”.

UPDATE fields
SET name = btrim(regexp_replace(name, '\s*—\s*', ', ', 'g'), ', ')
WHERE name LIKE '%—%';

UPDATE events
SET field_name = btrim(regexp_replace(field_name, '\s*—\s*', ', ', 'g'), ', ')
WHERE field_name LIKE '%—%';
