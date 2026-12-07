-- 207: III Mikołajkowy Turniej Siatkówki MIX (Lipnica Wielka, 19.12.2026)
-- widoczny dla wszystkich.
--
-- DLACZEGO: skrypt `supabase/turniej_mikolajkowy_lipnica.sql` zakładał go jako
-- „Tylko z linku” (`na_link`) do czasu zgody organizatora, więc nie było go
-- na liście turniejów. Decyzja właściciela 2026-12-07: domyślnie wszystko
-- jest widoczne, ukrywa się tylko celowo (panel → Ustawienia → Widoczność).
-- Ta sama reguła co kreator (`publiczny`) i domyślna kolumny (145).
--
-- Dotyka WYŁĄCZNIE tego turnieju (stały identyfikator ze skryptu) i tylko
-- wtedy, gdy nadal jest `na_link`: jeśli ktoś w międzyczasie ustawił inną
-- widoczność świadomie (np. `prywatny`), migracja jej nie nadpisze. Gdy
-- turnieju nie ma (świeża baza), nic się nie dzieje. Daje się puścić drugi raz.

UPDATE turnieje
   SET widocznosc = 'publiczny'
 WHERE id = md5('bojo-mikolajkowy-lipnica-2026')::uuid
   AND widocznosc = 'na_link';
