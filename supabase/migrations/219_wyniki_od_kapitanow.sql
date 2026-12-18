-- ============================================================================
-- 219_wyniki_od_kapitanow.sql — kapitan zgłasza wynik meczu, organizator
-- zatwierdza. Do włączenia w Zasadach gry turnieju (domyślnie wyłączone).
-- ----------------------------------------------------------------------------
-- DLACZEGO. Liga Jacha (2026-12-14): drużyny mają czas do środy, żeby
-- przysłać wynik ze strzelcami, a mecze grają w różnych godzinach, czasem
-- przed terminem. Organizator przepisuje wyniki z wiadomości. Propozycja
-- Jana: kapitan wpisuje wynik i strzelców sam, organizator tylko zatwierdza.
-- Decyzja właściciela 2026-12-18: tak, jako ustawienie turnieju.
--
-- JAK. Kapitan NIE zapisuje wyniku w meczu. Zgłoszenie ląduje w osobnej
-- tabeli `turniej_wyniki_zgloszone`; dopiero zatwierdzający (organizator,
-- współorganizator albo prowadzący ten mecz: `czy_prowadzi_mecz()`) wpisuje
-- je do meczu tą samą drogą co własny wynik (front: `wpiszWynikMeczu()` /
-- `wpiszWynikZeStrzelcami()`), a potem oznacza zgłoszenie jako przyjęte.
-- Dzięki temu tabela, drabinka i strzelcy liczą się tymi samymi
-- wyzwalaczami co zawsze, a zgłoszenie nie ma żadnej drogi na skróty.
--
-- Jedno czekające zgłoszenie na mecz: kolejne (od tego samego albo drugiego
-- kapitana) zastępuje poprzednie. Zgłosić można tylko mecz bez wyniku.
--
-- Same dokładające zmiany: automatem.
-- ============================================================================

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS wyniki_od_kapitanow boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN turnieje.wyniki_od_kapitanow IS
  'Kapitanowie zgłaszają wyniki swoich meczów do zatwierdzenia przez organizatora (219).';

CREATE TABLE IF NOT EXISTS turniej_wyniki_zgloszone (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id     uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  mecz_id        uuid NOT NULL REFERENCES turniej_mecze ON DELETE CASCADE,
  druzyna_id     uuid NOT NULL REFERENCES turniej_druzyny ON DELETE CASCADE,  -- drużyna zgłaszającego
  zglosil        uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  wynik_a        int  NOT NULL CHECK (wynik_a BETWEEN 0 AND 99),
  wynik_b        int  NOT NULL CHECK (wynik_b BETWEEN 0 AND 99),
  karne_a        int  CHECK (karne_a BETWEEN 0 AND 99),
  karne_b        int  CHECK (karne_b BETWEEN 0 AND 99),
  sety           jsonb,                                   -- siatkówka: [{a,b},…]
  strzelcy_a     uuid[] NOT NULL DEFAULT '{}',            -- turniej_zawodnicy.id, po jednym na gola
  strzelcy_b     uuid[] NOT NULL DEFAULT '{}',
  status         text NOT NULL DEFAULT 'czeka' CHECK (status IN ('czeka', 'przyjete', 'odrzucone')),
  powod          text CHECK (powod IS NULL OR char_length(powod) <= 200),
  created_at     timestamptz NOT NULL DEFAULT now(),
  rozpatrzone_at timestamptz,
  rozpatrzyl     uuid REFERENCES auth.users ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_wynik_zgloszony_czeka
  ON turniej_wyniki_zgloszone (mecz_id) WHERE status = 'czeka';
CREATE INDEX IF NOT EXISTS idx_wynik_zgloszony_turniej
  ON turniej_wyniki_zgloszone (turniej_id) WHERE status = 'czeka';

ALTER TABLE turniej_wyniki_zgloszone ENABLE ROW LEVEL SECURITY;

-- Czyta: zgłaszający, kapitan każdej z dwóch drużyn meczu i każdy, kto może
-- wpisać wynik tego meczu. Zapis wyłącznie przez funkcje niżej.
DROP POLICY IF EXISTS "Zgloszony wynik czyta zainteresowany" ON turniej_wyniki_zgloszone;
CREATE POLICY "Zgloszony wynik czyta zainteresowany" ON turniej_wyniki_zgloszone FOR SELECT
  TO authenticated USING (
    zglosil = auth.uid()
    OR czy_prowadzi_mecz(mecz_id)
    OR EXISTS (
      SELECT 1 FROM turniej_mecze m
        JOIN turniej_druzyny d ON d.id IN (m.druzyna_a_id, m.druzyna_b_id)
       WHERE m.id = mecz_id AND d.kapitan_id = auth.uid()
    )
  );

GRANT SELECT ON turniej_wyniki_zgloszone TO authenticated;


-- ── Kapitan zgłasza ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION zglos_wynik_meczu(
  p_mecz uuid, p_wynik_a int, p_wynik_b int,
  p_karne_a int DEFAULT NULL, p_karne_b int DEFAULT NULL,
  p_sety jsonb DEFAULT NULL,
  p_strzelcy_a uuid[] DEFAULT '{}', p_strzelcy_b uuid[] DEFAULT '{}'
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_mecz    turniej_mecze%ROWTYPE;
  v_turniej turnieje%ROWTYPE;
  v_druzyna uuid;
  v_id      uuid;
  v_nazwa_a text;
  v_nazwa_b text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby zgłosić wynik.';
  END IF;
  SELECT * INTO v_mecz FROM turniej_mecze m WHERE m.id = p_mecz;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono meczu.';
  END IF;
  SELECT * INTO v_turniej FROM turnieje t WHERE t.id = v_mecz.turniej_id;
  IF NOT v_turniej.wyniki_od_kapitanow THEN
    RAISE EXCEPTION 'W tym turnieju wyniki wpisuje organizator.';
  END IF;
  SELECT d.id INTO v_druzyna FROM turniej_druzyny d
   WHERE d.id IN (v_mecz.druzyna_a_id, v_mecz.druzyna_b_id) AND d.kapitan_id = auth.uid()
   LIMIT 1;
  IF v_druzyna IS NULL THEN
    RAISE EXCEPTION 'Wynik zgłasza kapitan jednej z drużyn tego meczu.';
  END IF;
  IF v_mecz.status IN ('zakonczony', 'walkower') THEN
    RAISE EXCEPTION 'Ten mecz ma już wynik. Poprawkę zgłoś organizatorowi.';
  END IF;
  IF p_wynik_a IS NULL OR p_wynik_b IS NULL OR p_wynik_a < 0 OR p_wynik_b < 0 OR p_wynik_a > 99 OR p_wynik_b > 99 THEN
    RAISE EXCEPTION 'Wynik musi być liczbą od 0 do 99.';
  END IF;
  -- Strzelcy tylko ze składu właściwej drużyny i nie więcej niż goli.
  IF coalesce(array_length(p_strzelcy_a, 1), 0) > p_wynik_a
     OR coalesce(array_length(p_strzelcy_b, 1), 0) > p_wynik_b THEN
    RAISE EXCEPTION 'Strzelców jest więcej niż goli.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(coalesce(p_strzelcy_a, '{}')) s(z)
              WHERE NOT EXISTS (SELECT 1 FROM turniej_zawodnicy tz WHERE tz.id = s.z AND tz.druzyna_id = v_mecz.druzyna_a_id))
     OR EXISTS (SELECT 1 FROM unnest(coalesce(p_strzelcy_b, '{}')) s(z)
              WHERE NOT EXISTS (SELECT 1 FROM turniej_zawodnicy tz WHERE tz.id = s.z AND tz.druzyna_id = v_mecz.druzyna_b_id)) THEN
    RAISE EXCEPTION 'Strzelec spoza składu drużyny.';
  END IF;

  -- Nowe zgłoszenie zastępuje czekające (poprawka albo drugi kapitan).
  UPDATE turniej_wyniki_zgloszone z
     SET status = 'odrzucone', powod = 'Zastąpione nowszym zgłoszeniem', rozpatrzone_at = now()
   WHERE z.mecz_id = p_mecz AND z.status = 'czeka';

  INSERT INTO turniej_wyniki_zgloszone (
    turniej_id, mecz_id, druzyna_id, zglosil, wynik_a, wynik_b, karne_a, karne_b, sety, strzelcy_a, strzelcy_b)
  VALUES (
    v_mecz.turniej_id, p_mecz, v_druzyna, auth.uid(), p_wynik_a, p_wynik_b, p_karne_a, p_karne_b, p_sety,
    coalesce(p_strzelcy_a, '{}'), coalesce(p_strzelcy_b, '{}'))
  RETURNING id INTO v_id;

  -- Powiadomienie dla organizatora i współorganizatorów.
  SELECT nazwa INTO v_nazwa_a FROM turniej_druzyny WHERE id = v_mecz.druzyna_a_id;
  SELECT nazwa INTO v_nazwa_b FROM turniej_druzyny WHERE id = v_mecz.druzyna_b_id;
  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  SELECT DISTINCT o.uid, 'turniej_wynik_zgloszony',
         'Wynik do zatwierdzenia: ' || coalesce(v_nazwa_a, '?') || ' ' || p_wynik_a || ':' || p_wynik_b || ' ' || coalesce(v_nazwa_b, '?'),
         v_turniej.nazwa, v_turniej.id
    FROM (
      SELECT v_turniej.organizator_id AS uid
      UNION SELECT os.user_id FROM turniej_osoby os WHERE os.turniej_id = v_turniej.id AND os.moze_edytowac
    ) o
   WHERE o.uid IS NOT NULL AND o.uid <> auth.uid();

  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION zglos_wynik_meczu(uuid, int, int, int, int, jsonb, uuid[], uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION zglos_wynik_meczu(uuid, int, int, int, int, jsonb, uuid[], uuid[]) TO authenticated;


-- ── Zatwierdzający rozpatruje ───────────────────────────────────────────────
-- Przyjęcie: front NAJPIERW wpisuje wynik do meczu (zwykła droga), potem woła
-- tę funkcję. Funkcja odmawia przyjęcia, gdy mecz nadal nie ma wyniku, żeby
-- „przyjęte” nigdy nie wisiało przy meczu bez wyniku.
CREATE OR REPLACE FUNCTION rozpatrz_wynik_zgloszony(p_zgloszenie uuid, p_przyjmij boolean, p_powod text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_z       turniej_wyniki_zgloszone%ROWTYPE;
  v_status  text;
  v_turniej text;
BEGIN
  SELECT * INTO v_z FROM turniej_wyniki_zgloszone z WHERE z.id = p_zgloszenie FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono zgłoszenia.';
  END IF;
  IF NOT czy_prowadzi_mecz(v_z.mecz_id) THEN
    RAISE EXCEPTION 'Zgłoszony wynik rozpatruje organizator albo prowadzący mecz.';
  END IF;
  IF v_z.status <> 'czeka' THEN
    RAISE EXCEPTION 'To zgłoszenie jest już rozpatrzone.';
  END IF;
  SELECT m.status INTO v_status FROM turniej_mecze m WHERE m.id = v_z.mecz_id;
  IF p_przyjmij AND v_status NOT IN ('zakonczony', 'walkower') THEN
    RAISE EXCEPTION 'Najpierw zapisz wynik w meczu.';
  END IF;

  UPDATE turniej_wyniki_zgloszone z
     SET status = CASE WHEN p_przyjmij THEN 'przyjete' ELSE 'odrzucone' END,
         powod = CASE WHEN p_przyjmij THEN NULL ELSE left(nullif(btrim(coalesce(p_powod, '')), ''), 200) END,
         rozpatrzone_at = now(), rozpatrzyl = auth.uid()
   WHERE z.id = p_zgloszenie;

  SELECT t.nazwa INTO v_turniej FROM turnieje t WHERE t.id = v_z.turniej_id;
  IF v_z.zglosil <> auth.uid() THEN
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (v_z.zglosil, 'turniej_wynik_rozpatrzony',
            CASE WHEN p_przyjmij THEN 'Wynik ' || v_z.wynik_a || ':' || v_z.wynik_b || ' zatwierdzony'
                 ELSE 'Wynik ' || v_z.wynik_a || ':' || v_z.wynik_b || ' nie został przyjęty' END,
            v_turniej || coalesce(': ' || CASE WHEN p_przyjmij THEN NULL ELSE nullif(btrim(coalesce(p_powod, '')), '') END, ''),
            v_z.turniej_id);
  END IF;
END $$;

REVOKE ALL ON FUNCTION rozpatrz_wynik_zgloszony(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rozpatrz_wynik_zgloszony(uuid, boolean, text) TO authenticated;
