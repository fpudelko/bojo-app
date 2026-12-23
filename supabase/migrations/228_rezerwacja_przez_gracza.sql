-- 228_rezerwacja_przez_gracza.sql
--
-- Druga połowa modułu rezerwacji obiektów (226): klient wybiera wolną godzinę
-- na stronie obiektu i wysyła prośbę, która ląduje w grafiku zarządcy.
-- Prośba właściciela z 2026-12-23. NADAL WYŁĄCZNIE DLA ADMINA.
--
-- JEDEN PRZEŁĄCZNIK. Obie funkcje dla klienta pytają `rezerwacje_dla_graczy()`.
-- Otwarcie modułu to podmiana jej treści i nadanie `anon` prawa do wywołania,
-- a nie przepisywanie reguł.
--
-- DLACZEGO FUNKCJE, A NIE POLITYKI NA TABELI. Klient ma widzieć, KIEDY jest
-- zajęte, ale nigdy KTO zajął: w `obiekt_rezerwacje` leżą telefony i adresy.
-- Funkcja oddaje same przedziały. Tak samo przy zapisie: cenę i status
-- wyznacza baza, bo przysłane z przeglądarki dałoby się podmienić.
--
-- WYGASANIE. Prośba trzyma termin, więc nieodpowiedziana blokowałaby godzinę
-- na zawsze. `wazna_do` to 48 godzin albo początek terminu, co wcześniej.
-- Zadanie `pg_cron` zamyka przeterminowane co 15 minut; gdyby nie chodziło,
-- termin i tak zwalnia się w chwili, gdy poprosi o niego ktoś następny.
--
-- Migracja wyłącznie DOKŁADA; puszczona drugi raz nic nie psuje.

-- Mail dostaje tylko ten, kto sam złożył prośbę. Wpis z telefonu, dodany
-- przez obiekt, nie wysyła niczego.
ALTER TABLE obiekt_rezerwacje ADD COLUMN IF NOT EXISTS zrodlo text NOT NULL DEFAULT 'obiekt'
  CHECK (zrodlo IN ('obiekt', 'gracz'));

CREATE OR REPLACE FUNCTION rezerwacje_dla_graczy()
RETURNS boolean LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT coalesce(public.czy_admin(), false) $$;

-- ---------------------------------------------------------------------------
-- 1. Co jest wolne: obiekt, cennik i zajęte przedziały, bez danych osób
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wolne_terminy_obiektu(p_field uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH dzis AS (SELECT (now() AT TIME ZONE 'Europe/Warsaw')::date AS d),
  boiska AS (SELECT * FROM obiekt_boiska WHERE field_id = p_field)
  SELECT jsonb_build_object(
    'nazwa', f.name, 'adres', f.address, 'telefon', f.phone,
    'wymaga_telefonu', u.wymaga_telefonu, 'wymaga_email', u.wymaga_email,
    'wymaga_konta', u.wymaga_konta, 'auto_potwierdzanie', u.auto_potwierdzanie,
    'boiska', coalesce((SELECT jsonb_agg(jsonb_build_object('id', b.id, 'nazwa', b.nazwa, 'czesci', b.czesci)
                                         ORDER BY b.kolejnosc, b.nazwa) FROM boiska b), '[]'),
    'cennik', coalesce((SELECT jsonb_agg(jsonb_build_object('boisko_id', c.boisko_id, 'dzien', c.dzien,
                                  'godz_od', c.godz_od, 'godz_do', c.godz_do, 'cena_grosze', c.cena_grosze))
                          FROM obiekt_cennik c JOIN boiska b ON b.id = c.boisko_id), '[]'),
    'zajete', coalesce((SELECT jsonb_agg(jsonb_build_object('boisko_id', r.boisko_id, 'data', r.data,
                                  'godz_od', r.godz_od, 'godz_do', r.godz_do, 'czesc', r.czesc))
                          FROM obiekt_rezerwacje r JOIN boiska b ON b.id = r.boisko_id, dzis
                         WHERE r.data BETWEEN dzis.d AND dzis.d + 60
                           AND (r.status = 'potwierdzona'
                                OR (r.status = 'prosba' AND (r.wazna_do IS NULL OR r.wazna_do > now())))), '[]'))
    FROM obiekt_ustawienia u JOIN fields f ON f.id = u.field_id
   WHERE u.field_id = p_field AND rezerwacje_dla_graczy();
$$;

-- ---------------------------------------------------------------------------
-- 2. Prośba o termin
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION popros_o_termin(
  p_boisko uuid, p_data date, p_od time, p_do time, p_nazwa text,
  p_czesc smallint DEFAULT NULL, p_telefon text DEFAULT NULL,
  p_email text DEFAULT NULL, p_notatka text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_u       obiekt_ustawienia;
  v_czesci  smallint;
  v_teraz   timestamp := now() AT TIME ZONE 'Europe/Warsaw';
  v_minuty  integer := extract(epoch FROM p_do - p_od) / 60;
  v_tel     text := nullif(btrim(p_telefon), '');
  v_email   text := lower(nullif(btrim(p_email), ''));
  v_cena    integer;
  v_status  text;
BEGIN
  IF NOT rezerwacje_dla_graczy() THEN RAISE EXCEPTION 'Rezerwacje nie są jeszcze dostępne.'; END IF;
  SELECT b.czesci INTO v_czesci FROM obiekt_boiska b WHERE b.id = p_boisko;
  IF v_czesci IS NULL THEN RAISE EXCEPTION 'Nie znaleziono boiska.'; END IF;
  SELECT u.* INTO v_u FROM obiekt_ustawienia u JOIN obiekt_boiska b ON b.field_id = u.field_id WHERE b.id = p_boisko;

  IF v_u.wymaga_konta AND auth.uid() IS NULL THEN RAISE EXCEPTION 'Zaloguj się, żeby zarezerwować.'; END IF;
  IF v_u.wymaga_telefonu AND v_tel IS NULL THEN RAISE EXCEPTION 'Podaj numer telefonu.'; END IF;
  IF v_u.wymaga_email AND v_email IS NULL THEN RAISE EXCEPTION 'Podaj adres e-mail.'; END IF;
  IF v_email IS NOT NULL AND v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'To nie wygląda na adres e-mail.';
  END IF;
  IF p_czesc IS NOT NULL AND (v_czesci = 1 OR p_czesc NOT BETWEEN 1 AND v_czesci) THEN
    RAISE EXCEPTION 'To boisko nie ma takiej części.';
  END IF;
  IF v_minuty NOT BETWEEN 60 AND 240 OR v_minuty % 30 <> 0
     OR extract(minute FROM p_od) NOT IN (0, 30) OR extract(second FROM p_od) <> 0 THEN
    RAISE EXCEPTION 'Zarezerwować można od 1 do 4 godzin, zaczynając o pełnej albo o wpół.';
  END IF;
  IF p_data + p_od <= v_teraz THEN RAISE EXCEPTION 'Ten termin już minął.'; END IF;
  IF p_data > v_teraz::date + 60 THEN RAISE EXCEPTION 'Zarezerwować można najwyżej 60 dni naprzód.'; END IF;

  v_cena := round(cena_terminu_obiektu(p_boisko, p_data, p_od, p_do)::numeric
                  / CASE WHEN p_czesc IS NULL THEN 1 ELSE v_czesci END);
  IF v_cena IS NULL THEN RAISE EXCEPTION 'Obiekt jest wtedy zamknięty.'; END IF;

  -- Jedna osoba nie zapcha grafiku prośbami.
  IF (SELECT count(*) FROM obiekt_rezerwacje r JOIN obiekt_boiska b ON b.id = r.boisko_id
       WHERE b.field_id = v_u.field_id AND r.status = 'prosba' AND r.zrodlo = 'gracz'
         AND r.wazna_do > now()
         AND (r.user_id = auth.uid() OR r.telefon = v_tel OR r.email = v_email)) >= 3 THEN
    RAISE EXCEPTION 'Masz już 3 prośby bez odpowiedzi. Poczekaj, aż obiekt je rozpatrzy.';
  END IF;

  -- Przeterminowana prośba nie trzyma terminu, nawet gdy zadanie w bazie stoi.
  UPDATE obiekt_rezerwacje SET status = 'odmowiona'
   WHERE boisko_id = p_boisko AND data = p_data AND status = 'prosba' AND wazna_do <= now();

  v_status := CASE WHEN v_u.auto_potwierdzanie THEN 'potwierdzona' ELSE 'prosba' END;
  BEGIN
    INSERT INTO obiekt_rezerwacje
      (boisko_id, data, godz_od, godz_do, czesc, status, zrodlo, nazwa, telefon, email, notatka,
       user_id, cena_grosze, platnosc_sposob, wazna_do)
    VALUES
      (p_boisko, p_data, p_od, p_do, p_czesc, v_status, 'gracz', btrim(p_nazwa), v_tel, v_email,
       nullif(btrim(p_notatka), ''), auth.uid(), v_cena, v_u.platnosc_sposob,
       CASE WHEN v_status = 'prosba'
            THEN least(now() + interval '48 hours', (p_data + p_od) AT TIME ZONE 'Europe/Warsaw') END);
  EXCEPTION WHEN exclusion_violation THEN
    RAISE EXCEPTION 'Ten termin ktoś właśnie zajął. Wybierz inny.';
  END;
  RETURN jsonb_build_object('status', v_status, 'cena_grosze', v_cena);
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Mail do osoby, która prosiła
-- ---------------------------------------------------------------------------
-- Ta sama droga co reszta poczty (133): `pg_net` → `powiadom-goscia` → Resend.
-- Każda awaria jest połykana: mail nie może wywrócić decyzji zarządcy.
CREATE OR REPLACE FUNCTION mail_o_rezerwacji_obiektu()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_powod  text;
  v_url    text;
  v_sekret text;
  v_email  text;
  v_f      record;
BEGIN
  IF NEW.zrodlo <> 'gracz' OR NEW.rodzaj <> 'rezerwacja'
     OR NEW.data < (now() AT TIME ZONE 'Europe/Warsaw')::date THEN RETURN NULL; END IF;

  IF TG_OP = 'INSERT' THEN
    v_powod := CASE NEW.status WHEN 'prosba' THEN 'rezerwacja_prosba' WHEN 'potwierdzona' THEN 'rezerwacja_potwierdzona' END;
  ELSIF OLD.status <> NEW.status THEN
    v_powod := CASE
      WHEN NEW.status = 'potwierdzona' THEN 'rezerwacja_potwierdzona'
      WHEN NEW.status = 'odmowiona' AND NEW.wazna_do <= now() THEN 'rezerwacja_wygasla'
      WHEN NEW.status = 'odmowiona' THEN 'rezerwacja_odmowa'
      WHEN NEW.status = 'odwolana' THEN 'rezerwacja_odwolana' END;
  ELSIF NEW.status = 'potwierdzona'
        AND (OLD.data, OLD.godz_od, OLD.godz_do, OLD.boisko_id) IS DISTINCT FROM (NEW.data, NEW.godz_od, NEW.godz_do, NEW.boisko_id) THEN
    v_powod := 'rezerwacja_zmieniona';
  END IF;
  IF v_powod IS NULL THEN RETURN NULL; END IF;

  SELECT coalesce(NEW.email, (SELECT u.email FROM auth.users u WHERE u.id = NEW.user_id)) INTO v_email;
  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  IF v_email IS NULL OR v_url IS NULL OR v_sekret IS NULL THEN RETURN NULL; END IF;

  SELECT f.name, f.address, f.phone, b.nazwa AS boisko INTO v_f
    FROM obiekt_boiska b JOIN fields f ON f.id = b.field_id WHERE b.id = NEW.boisko_id;
  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod', v_powod, 'email', v_email, 'imie', NULL,
      'tytul', v_f.name, 'boisko', v_f.boisko, 'miejsce', v_f.address, 'telefon_obiektu', v_f.phone,
      'data', to_char(NEW.data, 'DD.MM.YYYY'),
      'godzina', to_char(NEW.godz_od, 'HH24:MI'), 'godzina_do', left(NEW.godz_do::text, 5),
      'koszt_grosz', NEW.cena_grosze));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'mail_o_rezerwacji_obiektu: %', SQLERRM;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS mail_o_rezerwacji_obiektu ON obiekt_rezerwacje;
CREATE TRIGGER mail_o_rezerwacji_obiektu
  AFTER INSERT OR UPDATE OF status, data, godz_od, godz_do, boisko_id ON obiekt_rezerwacje
  FOR EACH ROW EXECUTE FUNCTION mail_o_rezerwacji_obiektu();

-- ---------------------------------------------------------------------------
-- 4. Wygasanie próśb
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wygas_prosby_obiektow()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_ile integer;
BEGIN
  UPDATE obiekt_rezerwacje SET status = 'odmowiona' WHERE status = 'prosba' AND wazna_do <= now();
  GET DIAGNOSTICS v_ile = ROW_COUNT;
  RETURN v_ile;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('bojo-prosby-obiektow')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'bojo-prosby-obiektow');
    PERFORM cron.schedule('bojo-prosby-obiektow', '*/15 * * * *', 'SELECT wygas_prosby_obiektow()');
  ELSE
    RAISE NOTICE 'pg_cron niedostępny: prośby o termin wygasają dopiero przy następnej prośbie.';
  END IF;
END $$;

REVOKE ALL ON FUNCTION rezerwacje_dla_graczy() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION wolne_terminy_obiektu(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION popros_o_termin(uuid, date, time, time, text, smallint, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION mail_o_rezerwacji_obiektu() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION wygas_prosby_obiektow() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rezerwacje_dla_graczy() TO authenticated;
GRANT EXECUTE ON FUNCTION wolne_terminy_obiektu(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION popros_o_termin(uuid, date, time, time, text, smallint, text, text, text) TO authenticated;
