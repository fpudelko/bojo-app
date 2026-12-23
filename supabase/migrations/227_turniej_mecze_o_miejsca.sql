-- 227_turniej_mecze_o_miejsca.sql
-- Mecze o dalsze miejsca po dwóch grupach (Tur Jaktorów Cup, 2026-12-23).
--
-- DLACZEGO: organizatorzy turniejów dzieci chcą, żeby po grupach grała KAŻDA
-- drużyna, nie tylko półfinaliści: 3. z A z 3. z B o 5. miejsce, 4. z 4. o 7.,
-- 5. z 5. o 9. Generator znał tylko drabinkę. Ułożenie tego grupami „5-6”
-- dawało remisy i czas meczu z fazy grupowej, a to są mecze jak w pucharze:
-- z rozstrzygnięciem i czasem pucharu.
--
-- Nowa faza `o_miejsce`. Wszystkie reguły bazy pytają „czy to nie grupa ani
-- liga” (karne przy remisie w 147, czas w 221, koniec turnieju w 220), więc
-- faza działa bez ich zmiany. Drużyny wpisuje źródło „miejsce w grupie” (175),
-- a numer miejsca wynika z niego: k-te miejsca dwóch grup grają o 2k-1.
--
-- Tylko dokłada. Drugi przebieg nic nie psuje.

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS mecze_o_miejsca boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN turnieje.mecze_o_miejsca IS
  'Grupy + puchar, dwie grupy: drużyny bez awansu grają o dalsze miejsca (227).';

ALTER TABLE turniej_mecze DROP CONSTRAINT IF EXISTS turniej_mecze_faza_check;
ALTER TABLE turniej_mecze ADD CONSTRAINT turniej_mecze_faza_check
  CHECK (faza IN ('grupa','liga','1/32','1/16','1/8','cwierc',
                  'polfinal','o_miejsce','o_3_miejsce','final'));

-- Tur Jaktorów Cup: roczniki z meczami 5-5, 4-4, 3-3 (OPEN i 2019 bez nich).
-- Na bazie bez tego cyklu zmienia 0 wierszy.
UPDATE turnieje t SET mecze_o_miejsca = true
  FROM turniej_cykle c
 WHERE c.id = t.cykl_id
   AND c.slug = 'tur-jaktorow-cup'
   AND t.kategoria IN ('Rocznik 2013/14', 'Rocznik 2015', 'Rocznik 2016', 'Rocznik 2017', 'Rocznik 2018');
