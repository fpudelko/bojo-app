-- 230_niestandardowe_zasady_i_wybor_miejsc.sql
-- Dwie prośby właściciela z 2026-12-23 po przeklikaniu panelu organizatora.
--
-- 1. O KTÓRE MIEJSCA GRAMY. `227` dało przełącznik „mecze o dalsze miejsca”:
--    wszystkie albo żaden. Organizator z godziną hali do końca chce czasem
--    tylko mecz o 5. miejsce. `miejsca_do_gry` trzyma wybrane stawki
--    (5, 7, 9…); NULL = wszystkie, czyli dotychczasowe zachowanie.
--
-- 2. NIESTANDARDOWE ZASADY. Organizator, którego zasad Bojo nie umie, opisuje
--    je w polu i dostaje obietnicę „ogarniemy i damy znać”. Żeby obietnica
--    była prawdziwa, prośba nie może czekać, aż ktoś zajrzy do /admin/bledy:
--    każdy administrator dostaje powiadomienie w Bojo i maila, a odpowiedź
--    z panelu administratora wraca do organizatora tą samą drogą.
--    Prośba leży w `zgloszenia_bledow` (099/162): jedno miejsce, w które
--    patrzy administrator.
--
-- MAIL idzie przez `powiadom-goscia` (powody `turniej_prosba_o_zasady`
-- i `turniej_zasady_gotowe`). Dopóki funkcja brzegowa nie jest wdrożona po tej
-- zmianie, nie zna powodów i maila nie wysyła; powiadomienia w Bojo działają.
--
-- Tylko dokłada. Drugi przebieg nic nie psuje.

ALTER TABLE turnieje ADD COLUMN IF NOT EXISTS miejsca_do_gry integer[];
COMMENT ON COLUMN turnieje.miejsca_do_gry IS
  'Przy mecze_o_miejsca: o które miejsca gramy (5, 7, 9…). NULL = o wszystkie (230).';

ALTER TABLE zgloszenia_bledow DROP CONSTRAINT IF EXISTS zgloszenia_bledow_rodzaj_check;
ALTER TABLE zgloszenia_bledow ADD CONSTRAINT zgloszenia_bledow_rodzaj_check
  CHECK (rodzaj IN ('uzytkownik', 'awaria', 'obiekt', 'turniej_wyglad', 'turniej_zasady'));
ALTER TABLE zgloszenia_bledow ADD COLUMN IF NOT EXISTS odpowiedz text;
COMMENT ON COLUMN zgloszenia_bledow.odpowiedz IS
  'Odpowiedź wysłana autorowi (230). `notatka` zostaje wewnętrzna.';

-- Mail o prośbie albo odpowiedzi. Nigdy nie wywraca wołającego: prośba ma się
-- zapisać także wtedy, gdy poczta nie działa.
CREATE OR REPLACE FUNCTION wyslij_mail_o_zasadach(p_user uuid, p_powod text, p_turniej uuid, p_kto text, p_tresc text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, auth, pg_temp AS $$
DECLARE
  v_url    text;
  v_sekret text;
  v_email  text;
  v_imie   text;
BEGIN
  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN RETURN; END IF;

  SELECT u.email, nullif(btrim(p.display_name), '') INTO v_email, v_imie
    FROM auth.users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = p_user;
  IF v_email IS NULL THEN RETURN; END IF;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod',         p_powod,
      'email',         v_email,
      'imie',          v_imie,
      'turniej_id',    p_turniej,
      'turniej_nazwa', (SELECT t.nazwa FROM turnieje t WHERE t.id = p_turniej),
      'zapraszajacy',  p_kto,
      'tresc',         p_tresc,
      'ma_konto',      true
    )
  );
EXCEPTION WHEN OTHERS THEN
  RETURN;
END $$;
REVOKE ALL ON FUNCTION wyslij_mail_o_zasadach(uuid, text, uuid, text, text) FROM PUBLIC, anon, authenticated;

-- Prośba organizatora. Limit, bo każda prośba wysyła maile do ludzi.
CREATE OR REPLACE FUNCTION zglos_zasady_turnieju(p_turniej uuid, p_opis text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_opis  text := left(btrim(coalesce(p_opis, '')), 2000);
  v_nazwa text;
  v_kto   text;
  v_id    uuid;
  v_admin uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_organizator_turnieju(p_turniej) THEN
    RAISE EXCEPTION 'Prośbę wysyła organizator turnieju.';
  END IF;
  IF v_opis = '' THEN RAISE EXCEPTION 'Opisz zasady, których brakuje.'; END IF;
  IF (SELECT count(*) FROM zgloszenia_bledow z
       WHERE z.rodzaj = 'turniej_zasady' AND z.user_id = auth.uid()
         AND z.pierwszy_raz > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'Mamy już dziś 5 Twoich próśb. Odpowiemy na nie, zanim przyjmiemy kolejną.';
  END IF;

  SELECT t.nazwa INTO v_nazwa FROM turnieje t WHERE t.id = p_turniej;
  SELECT nullif(btrim(p.display_name), '') INTO v_kto FROM profiles p WHERE p.id = auth.uid();

  INSERT INTO zgloszenia_bledow (rodzaj, opis, user_id, turniej_id)
  VALUES ('turniej_zasady', v_opis, auth.uid(), p_turniej)
  RETURNING id INTO v_id;

  FOR v_admin IN SELECT p.id FROM profiles p WHERE p.is_admin LOOP
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (v_admin, 'turniej_prosba_o_zasady', 'Prośba o zasady: ' || v_nazwa,
            coalesce(v_kto, 'Organizator') || ': ' || left(v_opis, 300), p_turniej);
    PERFORM wyslij_mail_o_zasadach(v_admin, 'turniej_prosba_o_zasady', p_turniej, v_kto, v_opis);
  END LOOP;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION zglos_zasady_turnieju(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION zglos_zasady_turnieju(uuid, text) TO authenticated;

-- Co organizator już wysłał i co odpisaliśmy. Tabela zostaje tylko dla admina.
CREATE OR REPLACE FUNCTION prosby_o_zasady(p_turniej uuid)
RETURNS TABLE (id uuid, opis text, status text, odpowiedz text, wyslana_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT z.id, z.opis, z.status, z.odpowiedz, z.pierwszy_raz
    FROM zgloszenia_bledow z
   WHERE z.turniej_id = p_turniej AND z.rodzaj = 'turniej_zasady'
     AND auth.uid() IS NOT NULL AND czy_organizator_turnieju(p_turniej)
   ORDER BY z.pierwszy_raz DESC
   LIMIT 20;
$$;
REVOKE ALL ON FUNCTION prosby_o_zasady(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION prosby_o_zasady(uuid) TO authenticated;

-- Odpowiedź administratora: zamyka zgłoszenie i daje znać organizatorowi.
CREATE OR REPLACE FUNCTION odpowiedz_na_zasady(p_id uuid, p_odpowiedz text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_odp text := left(btrim(coalesce(p_odpowiedz, '')), 2000);
  v_z   record;
BEGIN
  IF NOT coalesce(czy_admin(), false) THEN RAISE EXCEPTION 'Tylko dla administratora'; END IF;
  IF v_odp = '' THEN RAISE EXCEPTION 'Napisz, co organizator ma wiedzieć.'; END IF;

  UPDATE zgloszenia_bledow z SET status = 'zamkniete', odpowiedz = v_odp
   WHERE z.id = p_id AND z.rodzaj = 'turniej_zasady'
  RETURNING z.user_id, z.turniej_id INTO v_z;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie ma takiej prośby.'; END IF;
  IF v_z.user_id IS NULL THEN RETURN; END IF;

  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  VALUES (v_z.user_id, 'turniej_zasady_gotowe',
          'Odpowiedź w sprawie zasad: ' || (SELECT t.nazwa FROM turnieje t WHERE t.id = v_z.turniej_id),
          left(v_odp, 400), v_z.turniej_id);
  PERFORM wyslij_mail_o_zasadach(v_z.user_id, 'turniej_zasady_gotowe', v_z.turniej_id, NULL, v_odp);
END $$;
REVOKE ALL ON FUNCTION odpowiedz_na_zasady(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION odpowiedz_na_zasady(uuid, text) TO authenticated;
