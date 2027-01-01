-- 248: administrator usuwa cudze ogłoszenie o sparingu.
--
-- DLACZEGO: od `245` ogłoszenie dodaje każdy z kontem, a kapitan był jedyną osobą,
-- która mogła je zdjąć. Obraźliwej treści albo spamu nie miał kto usunąć bez SQL-a.
--
-- Usunięcie jest prawdziwe, nie „odwołany”: odwołany sparing dalej pokazuje pod
-- linkiem nazwę i opis, czyli dokładnie to, co trzeba zdjąć. Zgłoszone drużyny
-- i zawodników (bez konta: mailem) powiadamiają wyzwalacze z `241`, `242` i `244`.
-- Kapitan dowiaduje się tutaj, z powodem, jeśli administrator go podał.
--
-- Migracja tylko DOKŁADA i jest IDEMPOTENTNA.

CREATE OR REPLACE FUNCTION usun_sparing_jako_admin(p_id UUID, p_powod TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v       sparingi%ROWTYPE;
  v_powod TEXT := nullif(left(btrim(coalesce(p_powod, '')), 300), '');
BEGIN
  IF NOT coalesce(czy_admin(), false) THEN RAISE EXCEPTION 'To może zrobić tylko administrator.'; END IF;
  SELECT * INTO v FROM sparingi WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  DELETE FROM sparingi WHERE id = p_id;
  IF v.organizator_id <> auth.uid() THEN
    INSERT INTO notifications (user_id, type, title, body)
    VALUES (v.organizator_id, 'sparing_odwolany', 'Administrator usunął Twoje ogłoszenie',
            v.druzyna || ', ' || sparing_termin(v) || coalesce('. Powód: ' || v_powod, ''));
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION usun_sparing_jako_admin(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION usun_sparing_jako_admin(UUID, TEXT) TO authenticated;
