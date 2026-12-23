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
-- LINK Z PRZEJĘCIEM: organizator zwykle nie ma jeszcze konta w Bojo, więc sam
-- e-mail nie wystarcza. Admin wysyła `/o/<kod>` (ta sama strona co w 189);
-- kto założy konto i potwierdzi, zostaje organizatorem całego cyklu. Link
-- działa RAZ, aktywny jest najwyżej jeden na cykl (nowy unieważnia poprzedni,
-- ustawienie organizatora po e-mailu też). Kod ma 16 znaków z generatora
-- kryptograficznego, dłuższy niż w 189, bo oddaje całą imprezę z danymi drużyn.
-- Same dokładające zmiany, automatem. Da się puścić drugi raz.
-- Numery 229 i 230 zajęła równoległa gałąź.
-- ============================================================================

ALTER TABLE turniej_cykle ADD COLUMN IF NOT EXISTS organizator_widoczny boolean;
ALTER TABLE turnieje      ADD COLUMN IF NOT EXISTS organizator_widoczny boolean;
COMMENT ON COLUMN turnieje.organizator_widoczny IS
  'Podpis „Organizuje …” na stronie: true/false = wybór, NULL = reguła ekranu (231).';
COMMENT ON COLUMN turniej_cykle.organizator_widoczny IS
  'Jak turnieje.organizator_widoczny, dla strony cyklu (231).';

CREATE TABLE IF NOT EXISTS turniej_cykle_zaproszenia (
  cykl_id     uuid PRIMARY KEY REFERENCES turniej_cykle(id) ON DELETE CASCADE,
  kod         text NOT NULL UNIQUE,
  utworzyl    uuid REFERENCES auth.users ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
-- Bez polityk: kod oddaje imprezę, więc tabelę czytają wyłącznie funkcje niżej.
ALTER TABLE turniej_cykle_zaproszenia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON turniej_cykle_zaproszenia FROM PUBLIC, anon, authenticated;

-- Wewnętrzna: wołają ją ustaw_cykl() i przyjmij_zaproszenie_cyklu().
CREATE OR REPLACE FUNCTION przejmij_cykl(p_cykl uuid, p_nowy uuid, p_kto uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM 1 FROM turnieje t WHERE t.cykl_id = p_cykl ORDER BY t.id FOR UPDATE;
  INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami, dodany_przez)
  SELECT t.id, t.organizator_id, true, true, true, p_kto
    FROM turnieje t WHERE t.cykl_id = p_cykl AND t.organizator_id <> p_nowy
  ON CONFLICT (turniej_id, user_id) DO UPDATE
    SET moze_edytowac = true, moze_prowadzic = true, moze_zarzadzac_druzynami = true;
  UPDATE turnieje SET organizator_id = p_nowy WHERE cykl_id = p_cykl AND organizator_id <> p_nowy;
  DELETE FROM turniej_osoby o USING turnieje t
   WHERE t.id = o.turniej_id AND t.cykl_id = p_cykl AND o.user_id = p_nowy;
  UPDATE turniej_cykle SET organizator_id = p_nowy WHERE id = p_cykl;
  DELETE FROM turniej_cykle_zaproszenia z WHERE z.cykl_id = p_cykl;
END $$;
REVOKE ALL ON FUNCTION przejmij_cykl(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;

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
    PERFORM przejmij_cykl(p_cykl, v_nowy, auth.uid());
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


CREATE OR REPLACE FUNCTION utworz_zaproszenie_cyklu(p_cykl uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_kod text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin) THEN
    RAISE EXCEPTION 'Link dla organizatora tworzy tylko admin Bojo.';
  END IF;
  INSERT INTO turniej_cykle_zaproszenia (cykl_id, kod, utworzyl) VALUES (p_cykl, v_kod, auth.uid())
  ON CONFLICT (cykl_id) DO UPDATE SET kod = excluded.kod, utworzyl = excluded.utworzyl, created_at = now();
  RETURN v_kod;
END $$;
REVOKE ALL ON FUNCTION utworz_zaproszenie_cyklu(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION utworz_zaproszenie_cyklu(uuid) TO authenticated;

-- Także przed zalogowaniem: strona mówi, co jest za linkiem, zanim poprosi o konto.
CREATE OR REPLACE FUNCTION zaproszenie_cyklu_info(p_kod text)
RETURNS TABLE (slug text, nazwa text, zapraszajacy text, liczba_turniejow int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.slug, c.nazwa, coalesce(nullif(btrim(p.display_name), ''), 'Bojo'),
         (SELECT count(*)::int FROM turnieje t WHERE t.cykl_id = c.id)
    FROM turniej_cykle_zaproszenia z
    JOIN turniej_cykle c ON c.id = z.cykl_id
    LEFT JOIN profiles p ON p.id = z.utworzyl
   WHERE z.kod = upper(btrim(coalesce(p_kod, '')))
$$;
GRANT EXECUTE ON FUNCTION zaproszenie_cyklu_info(text) TO anon, authenticated;

-- Zwraca slug cyklu, żeby strona wiedziała, dokąd wejść po przejęciu.
CREATE OR REPLACE FUNCTION przyjmij_zaproszenie_cyklu(p_kod text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_z    turniej_cykle_zaproszenia%ROWTYPE;
  v_slug text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Zaloguj się, żeby przejąć turniej.'; END IF;
  SELECT * INTO v_z FROM turniej_cykle_zaproszenia z
   WHERE z.kod = upper(btrim(coalesce(p_kod, ''))) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ten link już nie działa: został użyty albo zastąpiony nowym.'; END IF;
  -- Admin sprawdzający własny link nie może go przy okazji zużyć.
  IF v_z.utworzyl = auth.uid() THEN
    RAISE EXCEPTION 'To Twój link. Wyślij go osobie, która ma być organizatorem.';
  END IF;
  PERFORM przejmij_cykl(v_z.cykl_id, auth.uid(), v_z.utworzyl);
  SELECT c.slug INTO v_slug FROM turniej_cykle c WHERE c.id = v_z.cykl_id;
  RETURN v_slug;
END $$;
REVOKE ALL ON FUNCTION przyjmij_zaproszenie_cyklu(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION przyjmij_zaproszenie_cyklu(text) TO authenticated;
