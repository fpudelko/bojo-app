-- 200: siatkówka w turnieju: zasady setów i małe punkty w tabeli.
--
-- DLACZEGO (III Mikołajkowy Turniej MIX, Lipnica Wielka, 19.12.2026:
-- 10 drużyn, każdy z każdym, „2 sety do 15 z przewagą”, grane zawsze oba):
--
-- 1. ZASADY SETÓW. Turniej nie wiedział, ile setów gra się w meczu ani do
--    ilu punktów. Konsola prowadzącego liczyła punkty, ale nie podpowiadała
--    końca seta ani meczu, a `setOsiagnalProg()` (lib/turniejWynik.ts) nie
--    miał skąd wziąć progu.
--      • `liczba_setow`   — ile setów najwyżej (do wygrania większości) albo
--                           dokładnie (gdy `wszystkie_sety`),
--      • `wszystkie_sety` — grane są zawsze wszystkie sety, więc przy parzystej
--                           liczbie mecz może skończyć się remisem (np. 1:1),
--      • `set_do_punktow` — próg seta, wygrana z przewagą dwóch punktów.
--    Same podpowiedzi w UI: baza niczego tu nie egzekwuje, prowadzący może
--    zakończyć set i mecz wcześniej albo później (tak jak zegar z 182).
--
-- 2. MAŁE PUNKTY. Przy dwóch setach mecz kończy się 2:0, 1:1 albo 0:2, więc
--    „sety zdobyte” niczego nie rozstrzygają i przy równych punktach i równym
--    bilansie setów kolejność wyznaczał ALFABET. Siatkówka rozstrzyga to
--    małymi punktami. `kolejnosc_w_grupie()` dokłada bilans małych punktów
--    (suma z `turniej_mecze.sety`) po bilansie i liczbie zdobytych setów;
--    w sportach bez setów jest zero po obu stronach, więc nic się nie zmienia.
--    Ta sama kolejność co `posortujTabele()` we froncie.
--
-- Same ADD COLUMN IF NOT EXISTS i CREATE OR REPLACE: daje się puścić drugi raz.

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS liczba_setow   int     NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS wszystkie_sety boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS set_do_punktow int     NOT NULL DEFAULT 25;

ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_liczba_setow_check;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_liczba_setow_check
  CHECK (liczba_setow BETWEEN 1 AND 7);
ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_set_do_punktow_check;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_set_do_punktow_check
  CHECK (set_do_punktow BETWEEN 5 AND 50);

COMMENT ON COLUMN turnieje.liczba_setow IS
  'Siatkówka: ile setów najwyżej w meczu (do wygrania większości), albo dokładnie, gdy wszystkie_sety (200).';
COMMENT ON COLUMN turnieje.wszystkie_sety IS
  'Siatkówka: grane zawsze wszystkie sety, remis możliwy przy parzystej liczbie (200).';
COMMENT ON COLUMN turnieje.set_do_punktow IS
  'Siatkówka: do ilu punktów set, z przewagą dwóch (200). Podpowiedź dla prowadzącego.';


-- Małe punkty jednej strony z `sety` (jsonb [{a,b},…]). NULL → 0. Set z
-- `"trwa": true` to set W TOKU (konsola zapisuje go przy każdym punkcie, żeby
-- przetrwał odświeżenie) i nie liczy się, tak jak nie liczy się do wyniku.
CREATE OR REPLACE FUNCTION male_punkty(p_sety jsonb, p_strona text)
RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(sum((s->>p_strona)::int), 0)::int
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_sety) = 'array' THEN p_sety ELSE '[]'::jsonb END) s
   WHERE NOT coalesce((s->>'trwa')::boolean, false)
$$;


-- Ciało z 179, z dołożonym bilansem małych punktów w sortowaniu.
CREATE OR REPLACE FUNCTION kolejnosc_w_grupie(p_grupa uuid)
RETURNS uuid[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_liczone uuid[];
  v_wynik   uuid[];
  v_reszta  uuid[] := '{}';
  v_n       int;
  v_d       uuid;
  v_poz     int;
  i         int;
  j         int := 1;
  v_reczna  uuid[];
BEGIN
  WITH druzyny AS (
    SELECT d.id, d.nazwa, CASE WHEN d.grupa_id = p_grupa THEN d.pozycja_recznie END AS reczna
      FROM turniej_druzyny d
     WHERE d.grupa_id = p_grupa
        OR d.id IN (SELECT m.druzyna_a_id FROM turniej_mecze m WHERE m.grupa_id = p_grupa
                    UNION SELECT m.druzyna_b_id FROM turniej_mecze m WHERE m.grupa_id = p_grupa)
  ), rozegrane AS (
    SELECT m.druzyna_a_id AS dom, m.druzyna_b_id AS gosc, m.wynik_a AS bd, m.wynik_b AS bg, m.zwyciezca_id,
           male_punkty(m.sety, 'a') AS md, male_punkty(m.sety, 'b') AS mg
      FROM turniej_mecze m
     WHERE m.grupa_id = p_grupa AND m.status IN ('zakonczony','walkower')
       AND m.druzyna_a_id IS NOT NULL AND m.druzyna_b_id IS NOT NULL
  ), strony AS (
    SELECT dom AS druzyna, bd AS zdobyte, bg AS stracone, md AS male_z, mg AS male_s, zwyciezca_id FROM rozegrane
    UNION ALL
    SELECT gosc, bg, bd, mg, md, zwyciezca_id FROM rozegrane
  ), dorobek AS (
    SELECT dr.id, dr.nazwa,
      coalesce(sum(CASE WHEN s.druzyna IS NULL THEN 0
                        WHEN s.zwyciezca_id = dr.id THEN t.punkty_za_wygrana
                        WHEN s.zwyciezca_id IS NULL THEN t.punkty_za_remis
                        ELSE 0 END), 0) AS punkty,
      coalesce(sum(s.zdobyte), 0) - coalesce(sum(s.stracone), 0) AS roznica,
      coalesce(sum(s.zdobyte), 0) AS zdobyte,
      coalesce(sum(s.male_z), 0) - coalesce(sum(s.male_s), 0) AS male_roznica
    FROM druzyny dr
    JOIN turniej_grupy g ON g.id = p_grupa
    JOIN turnieje t ON t.id = g.turniej_id
    LEFT JOIN strony s ON s.druzyna = dr.id
    GROUP BY dr.id, dr.nazwa
  )
  SELECT array_agg(id ORDER BY punkty DESC, roznica DESC, zdobyte DESC, male_roznica DESC, nazwa)
    INTO v_liczone FROM dorobek;

  v_n := coalesce(array_length(v_liczone, 1), 0);
  IF v_n = 0 THEN RETURN '{}'; END IF;
  v_wynik := array_fill(NULL::uuid, ARRAY[v_n]);

  FOR i IN 1 .. v_n LOOP
    v_d := v_liczone[i];
    SELECT CASE WHEN d.grupa_id = p_grupa THEN d.pozycja_recznie END INTO v_poz
      FROM turniej_druzyny d WHERE d.id = v_d;
    IF v_poz IS NOT NULL AND v_poz BETWEEN 1 AND v_n AND v_wynik[v_poz] IS NULL THEN
      v_wynik[v_poz] := v_d;
    ELSE
      v_reszta := v_reszta || v_d;
    END IF;
  END LOOP;
  FOR i IN 1 .. v_n LOOP
    IF v_wynik[i] IS NULL THEN
      v_wynik[i] := v_reszta[j];
      j := j + 1;
    END IF;
  END LOOP;

  SELECT g.kolejnosc_reczna INTO v_reczna FROM turniej_grupy g WHERE g.id = p_grupa;
  IF v_reczna IS NOT NULL AND array_length(v_reczna, 1) > 0 THEN
    v_wynik := ARRAY(SELECT x FROM unnest(v_reczna) WITH ORDINALITY u(x, n) WHERE x = ANY(v_wynik) ORDER BY n)
            || ARRAY(SELECT x FROM unnest(v_wynik) WITH ORDINALITY u(x, n) WHERE NOT (x = ANY(v_reczna)) ORDER BY n);
  END IF;
  RETURN v_wynik;
END $$;

GRANT EXECUTE ON FUNCTION kolejnosc_w_grupie(uuid) TO anon, authenticated;
