-- ============================================================================
-- 231_organizator_cyklu.sql — admin ustawia organizatora wszystkich turniejów
-- cyklu naraz, jego podpis na stronach i widoczność na liście.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Tur Jaktorów Cup to osiem turniejów założonych z konta Bojo.
-- Oddanie ich organizatorowi wymagało ośmiu przejść przez panel (dodaj
-- współorganizatora 178, przekaż organizację 183), a pominięcie jednego
-- kończyło się powiadomieniami o zgłoszeniach u niewłaściwej osoby.
--
-- `organizator_widoczny` NULL = dotychczasowa reguła ekranu (turniej prowadzony
-- z konta właściciela Bojo nie ma podpisu). true/false = świadomy wybór.
--
-- `ustaw_cykl()` woła TYLKO ADMIN: nowy organizator nie musi być wcześniej
-- współorganizatorem, więc organizator nie może w ten sposób oddać imprezy
-- pierwszemu lepszemu adresowi. NULL w parametrze = bez zmiany. Dotychczasowy
-- organizator zostaje współorganizatorem, jak w 183. Wszystko w jednej
-- transakcji: nie ma stanu „pięć z ośmiu”.
-- Same dokładające zmiany, automatem. Da się puścić drugi raz.
-- Numery 229 i 230 zajęła równoległa gałąź.
-- ============================================================================

ALTER TABLE turniej_cykle ADD COLUMN IF NOT EXISTS organizator_widoczny boolean;
ALTER TABLE turnieje      ADD COLUMN IF NOT EXISTS organizator_widoczny boolean;
COMMENT ON COLUMN turnieje.organizator_widoczny IS
  'Podpis „Organizuje …” na stronie: true/false = wybór, NULL = reguła ekranu (231).';
COMMENT ON COLUMN turniej_cykle.organizator_widoczny IS
  'Jak turnieje.organizator_widoczny, dla strony cyklu (231).';

CREATE OR REPLACE FUNCTION ustaw_cykl(
  p_cykl uuid,
  p_email text DEFAULT NULL,
  p_organizator_widoczny boolean DEFAULT NULL,
  p_widocznosc text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_nowy uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin) THEN
    RAISE EXCEPTION 'Ustawienia wspólnej strony zmienia tylko admin Bojo.';
  END IF;
  PERFORM 1 FROM turniej_cykle c WHERE c.id = p_cykl FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie ma takiej imprezy.'; END IF;
  IF p_widocznosc IS NOT NULL AND p_widocznosc NOT IN ('publiczny', 'na_link') THEN
    RAISE EXCEPTION 'Nieznana widoczność: %.', p_widocznosc;
  END IF;

  IF nullif(btrim(p_email), '') IS NOT NULL THEN
    SELECT u.id INTO v_nowy FROM auth.users u WHERE lower(u.email) = lower(btrim(p_email)) LIMIT 1;
    IF v_nowy IS NULL THEN
      RAISE EXCEPTION 'Nie ma konta w Bojo z adresem %. Poproś tę osobę, żeby najpierw założyła konto.', btrim(p_email);
    END IF;
    PERFORM 1 FROM turnieje t WHERE t.cykl_id = p_cykl ORDER BY t.id FOR UPDATE;
    INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami, dodany_przez)
    SELECT t.id, t.organizator_id, true, true, true, auth.uid()
      FROM turnieje t WHERE t.cykl_id = p_cykl AND t.organizator_id <> v_nowy
    ON CONFLICT (turniej_id, user_id) DO UPDATE
      SET moze_edytowac = true, moze_prowadzic = true, moze_zarzadzac_druzynami = true;
    UPDATE turnieje SET organizator_id = v_nowy WHERE cykl_id = p_cykl AND organizator_id <> v_nowy;
    DELETE FROM turniej_osoby o USING turnieje t
     WHERE t.id = o.turniej_id AND t.cykl_id = p_cykl AND o.user_id = v_nowy;
    UPDATE turniej_cykle SET organizator_id = v_nowy WHERE id = p_cykl;
  END IF;

  IF p_organizator_widoczny IS NOT NULL THEN
    UPDATE turnieje SET organizator_widoczny = p_organizator_widoczny WHERE cykl_id = p_cykl;
    UPDATE turniej_cykle SET organizator_widoczny = p_organizator_widoczny WHERE id = p_cykl;
  END IF;
  IF p_widocznosc IS NOT NULL THEN
    UPDATE turnieje SET widocznosc = p_widocznosc WHERE cykl_id = p_cykl;
  END IF;
END $$;
REVOKE ALL ON FUNCTION ustaw_cykl(uuid, text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ustaw_cykl(uuid, text, boolean, text) TO authenticated;
