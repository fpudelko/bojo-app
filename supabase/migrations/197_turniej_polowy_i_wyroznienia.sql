-- 197: zegar meczu bez połów (domyślnie) i wyróżnienia całego turnieju.
--
-- DLACZEGO (uwagi z turnieju „Gramy dla Marysi”, 2026-11-28 i 2026-11-30):
--
-- 1. `mecz_w_polowach`: zegar z 182 miał zawsze dwie połowy. Na turnieju
--    halowym mecz trwa 10–15 minut bez przerwy w połowie, a prowadzący musiał
--    pamiętać o „Koniec połowy” i „Start 2. połowy”. Domyślnie zegar liczy
--    cały mecz w jednym ciągu; organizator włącza połowy w ustawieniach.
--    Mecz, który ma już 2. połowę zapisaną w bazie, dalej pokazuje się
--    z połowami (lib/zegarMeczu.ts, `zPolowami()`).
--
-- 2. `bramkarz_zawodnik_id`: organizator wskazuje najlepszego bramkarza do
--    podsumowania turnieju. Najlepszy gracz to istniejąca od 145, dotąd
--    nieużywana kolumna `mvp_zawodnik_id` (MVP pojedynczego meczu żyje
--    w `turniej_mecze.mvp_zawodnik_id` i to coś innego).
--
-- Zapis idzie istniejącą polityką „Turniej edytuje zarzadzajacy” (145).
-- Same ADD COLUMN IF NOT EXISTS: migracja daje się puścić drugi raz.

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS mecz_w_polowach boolean NOT NULL DEFAULT false;

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS bramkarz_zawodnik_id uuid
    REFERENCES turniej_zawodnicy(id) ON DELETE SET NULL;

COMMENT ON COLUMN turnieje.mecz_w_polowach IS
  'Zegar meczu w dwóch połowach (197). Domyślnie jeden ciąg przez cały mecz.';
COMMENT ON COLUMN turnieje.bramkarz_zawodnik_id IS
  'Najlepszy bramkarz turnieju, wskazany przez organizatora (197).';

-- 3. PROWADZĄCY DOPISUJE ZAWODNIKA ZE STRONY DRUŻYNY (uwaga z turnieju
--    2026-11-28: „prowadzący mecze nie może dodać zawodników z poziomu
--    drużyny”). Na hali do stolika przychodzi zawodnik, którego nie ma
--    w składzie, a prowadzący (rola z 185) nie ma `moze_zarzadzac_druzynami`,
--    więc RLS składu go odbijało. Od 194 mógł dopisać zawodnika tylko z ekranu
--    meczu (`dopisz_zawodnika_w_meczu`). Tu ta sama, wąska zgoda dla ekranu
--    drużyny: wyłącznie DOPISANIE. Usuwanie zawodników i zmiana kapitana
--    zostają przy kapitanie i zarządzających.

CREATE OR REPLACE FUNCTION czy_prowadzi_w_turnieju(p_turniej uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT czy_zarzadza_turniejem(p_turniej)
      OR EXISTS (
        SELECT 1 FROM turniej_osoby o
         WHERE o.turniej_id = p_turniej AND o.user_id = auth.uid() AND o.moze_prowadzic
      )
$$;

GRANT EXECUTE ON FUNCTION czy_prowadzi_w_turnieju(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION dopisz_zawodnika_do_druzyny(p_druzyna uuid, p_imie text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_imie text := btrim(coalesce(p_imie, ''));
  v_turniej uuid;
  v_id uuid;
BEGIN
  SELECT d.turniej_id INTO v_turniej FROM turniej_druzyny d WHERE d.id = p_druzyna;
  IF v_turniej IS NULL THEN
    RAISE EXCEPTION 'Nie ma takiej drużyny.';
  END IF;
  IF NOT (czy_kapitan_druzyny(p_druzyna) OR czy_prowadzi_w_turnieju(v_turniej)) THEN
    RAISE EXCEPTION 'Zawodnika dopisuje kapitan, organizator albo prowadzący mecze.';
  END IF;
  IF char_length(v_imie) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Podaj imię zawodnika (do 60 znaków).';
  END IF;
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie)
  VALUES (p_druzyna, v_turniej, v_imie)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION dopisz_zawodnika_do_druzyny(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dopisz_zawodnika_do_druzyny(uuid, text) TO authenticated;
