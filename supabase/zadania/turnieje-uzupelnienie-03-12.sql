-- ============================================================================
-- JEDNORAZOWE ZADANIE (2026-12-03): uzupełnienie nadchodzących turniejów
-- ============================================================================
--
-- Przegląd turniejów Luboń 5.12, Lipnica 19.12 i GKS Cup 6.01 pokazał, że
-- terminarze są w porządku, a brakuje otoczki. Ten plik dokłada wyłącznie to,
-- co znamy na pewno, bez czekania na odpowiedzi organizatorów:
--
--   • Luboń: adres hali z wydarzenia na Facebooku (ul. Kołłątaja 2) oraz
--     link do zbiórki Amelki z komunikatem na ekranie na halę (kod QR na
--     tablicy). Turniej charytatywny bez linku do zbiórki na ekranie to
--     zmarnowane miejsce.
--   • Lipnica: komunikat na ekranie o celu turnieju (budowa boiska do
--     siatkówki plażowej, zdanie z opisu turnieju). Bez linku: nie znamy go.
--   • Wszystkie trzy: hala z katalogu obiektów (`fields`), ale TYLKO gdy
--     trafienie jest jednoznaczne (dokładnie 1 wiersz). Daje pinezkę na mapie
--     i dokładny dojazd. Przy 0 albo kilku trafieniach nic się nie dzieje.
--
-- NIE NADPISUJE niczego, co ktoś już ustawił w panelu: każde pole zmienia się
-- tylko wtedy, gdy jest puste. Można więc puścić drugi raz bez szkody.
-- NIE ZMIENIA miasta ani nazwy, więc adresy stron turniejów zostają te same.
--
-- RĘCZNIE w Supabase (PRODUKCJA) → SQL Editor: część A (podgląd), potem B.
-- ============================================================================


-- ============================================================================
-- CZĘŚĆ A: PODGLĄD. Niczego nie zmienia.
-- Kandydaci z katalogu obiektów. Jeśli przy hali wyjdzie dokładnie 1 wiersz
-- i to właściwe miejsce, część B go podepnie. Jeśli wyjdzie zły obiekt,
-- NIE uruchamiaj części B bez poprawienia warunku.
-- ============================================================================
SELECT 'Luboń' AS turniej, id, name, address, city, lat, lng FROM fields
 WHERE city ILIKE 'luboń%' AND (name ILIKE '%losir%' OR address ILIKE '%kołłątaja 2%')
UNION ALL
SELECT 'Lipnica', id, name, address, city, lat, lng FROM fields
 WHERE city ILIKE 'lipnica wielka%' AND (name ILIKE '%szkoł%' OR name ILIKE '%SP%2%')
UNION ALL
SELECT 'Bezledy', id, name, address, city, lat, lng FROM fields
 WHERE name ILIKE '%bezled%' OR address ILIKE '%bezled%' OR city ILIKE 'bezled%';


-- ============================================================================
-- CZĘŚĆ B: ZAPIS.
-- ============================================================================
DO $$
DECLARE
  v_lubon   uuid := '892089b6-46d0-fbe5-795e-9e2280b34916';  -- md5, stały (turniej_lubon_2026_12_05.sql)
  v_lipnica uuid := '2914ae1c-0a28-e7d4-8410-28832be0e16d';  -- md5, stały (turniej_mikolajkowy_lipnica.sql)
  v_gks     uuid;
  v_ile     int;
  v_field   fields%ROWTYPE;
BEGIN
  SELECT id INTO v_gks FROM turnieje
   WHERE data_startu = DATE '2027-01-06' AND nazwa ILIKE '%GKS Cup%';

  IF NOT EXISTS (SELECT 1 FROM turnieje WHERE id = v_lubon) THEN
    RAISE EXCEPTION 'Nie ma turnieju Luboń (%). Zła baza?', v_lubon;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM turnieje WHERE id = v_lipnica) THEN
    RAISE EXCEPTION 'Nie ma turnieju Lipnica (%). Zła baza?', v_lipnica;
  END IF;

  -- ── Luboń: adres i zbiórka na ekranie ──────────────────────────────────────
  UPDATE turnieje SET
    miejsce_adres   = coalesce(miejsce_adres, 'ul. Kołłątaja 2, 62-030 Luboń'),
    ekran_komunikat = coalesce(ekran_komunikat,
      'Gramy dla Amelki! Amelka choruje na zespół Retta. Zbieramy na windę '
      || 'i dostosowanie domu do jej potrzeb. Każda wpłata ma znaczenie.'),
    ekran_link      = coalesce(ekran_link, 'https://www.siepomaga.pl/amelka-losiak'),
    ekran_link_opis = coalesce(ekran_link_opis, 'Wesprzyj zbiórkę dla Amelki')
  WHERE id = v_lubon;

  SELECT count(*) INTO v_ile FROM fields
   WHERE city ILIKE 'luboń%' AND (name ILIKE '%losir%' OR address ILIKE '%kołłątaja 2%');
  IF v_ile = 1 THEN
    SELECT * INTO v_field FROM fields
     WHERE city ILIKE 'luboń%' AND (name ILIKE '%losir%' OR address ILIKE '%kołłątaja 2%');
    UPDATE turnieje SET field_id = coalesce(field_id, v_field.id),
                        lat = coalesce(lat, v_field.lat), lng = coalesce(lng, v_field.lng)
     WHERE id = v_lubon;
    RAISE NOTICE 'Luboń: podpięta hala z katalogu: %', v_field.name;
  ELSE
    RAISE NOTICE 'Luboń: w katalogu % trafień, hala NIE podpięta (dojazd pójdzie po adresie).', v_ile;
  END IF;

  -- ── Lipnica: komunikat na ekranie ─────────────────────────────────────────
  UPDATE turnieje SET
    ekran_komunikat = coalesce(ekran_komunikat,
      'Gramy i pomagamy! Wspieramy budowę nowego boiska do siatkówki plażowej.')
  WHERE id = v_lipnica;

  SELECT count(*) INTO v_ile FROM fields
   WHERE city ILIKE 'lipnica wielka%' AND (name ILIKE '%szkoł%' OR name ILIKE '%SP%2%');
  IF v_ile = 1 THEN
    SELECT * INTO v_field FROM fields
     WHERE city ILIKE 'lipnica wielka%' AND (name ILIKE '%szkoł%' OR name ILIKE '%SP%2%');
    UPDATE turnieje SET field_id = coalesce(field_id, v_field.id),
                        miejsce_adres = coalesce(miejsce_adres, v_field.address),
                        lat = coalesce(lat, v_field.lat), lng = coalesce(lng, v_field.lng)
     WHERE id = v_lipnica;
    RAISE NOTICE 'Lipnica: podpięta hala z katalogu: %', v_field.name;
  ELSE
    RAISE NOTICE 'Lipnica: w katalogu % trafień, adres do dopytania u Pawła.', v_ile;
  END IF;

  -- ── GKS Cup: hala z katalogu ──────────────────────────────────────────────
  IF v_gks IS NOT NULL THEN
    SELECT count(*) INTO v_ile FROM fields
     WHERE name ILIKE '%bezled%' OR address ILIKE '%bezled%' OR city ILIKE 'bezled%';
    IF v_ile = 1 THEN
      SELECT * INTO v_field FROM fields
       WHERE name ILIKE '%bezled%' OR address ILIKE '%bezled%' OR city ILIKE 'bezled%';
      UPDATE turnieje SET field_id = coalesce(field_id, v_field.id),
                          miejsce_adres = coalesce(miejsce_adres, v_field.address),
                          lat = coalesce(lat, v_field.lat), lng = coalesce(lng, v_field.lng)
       WHERE id = v_gks;
      RAISE NOTICE 'GKS: podpięta hala z katalogu: %', v_field.name;
    ELSE
      RAISE NOTICE 'GKS: w katalogu % trafień, adres do dopytania u Dominika.', v_ile;
    END IF;
  END IF;
END
$$;

-- Kontrola: tak to teraz wygląda.
SELECT nazwa, miejsce_nazwa, miejsce_adres, field_id IS NOT NULL AS hala_z_katalogu,
       lat IS NOT NULL AS pinezka, ekran_komunikat, ekran_link, ekran_link_opis
  FROM turnieje
 WHERE id IN ('892089b6-46d0-fbe5-795e-9e2280b34916', '2914ae1c-0a28-e7d4-8410-28832be0e16d')
    OR (data_startu = DATE '2027-01-06' AND nazwa ILIKE '%GKS Cup%')
 ORDER BY data_startu;
