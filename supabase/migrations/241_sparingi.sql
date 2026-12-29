-- 241: sparingi, krok 1: ogłoszenie „szukamy rywala” i zgłoszenia drużyn.
--
-- DLACZEGO OSOBNE TABELE, A NIE `events`. Mecz ma jedną pulę miejsc i zapisy osób;
-- sparing ma dwie drużyny, dwóch kapitanów i zgłoszenia DRUŻYN. Wiersz sparingu
-- w `events` wymagałby wyjątku w każdym zapytaniu o mecze (listy, przypomnienia,
-- alerty, rozliczenia, statystyki). Składy obu drużyn dochodzą w kroku 2.
--
-- KTO WIDZI. Na razie tylko administratorzy: `sparingi_dostepne()`. Otwarcie dla
-- wszystkich = nowa migracja z podmienionym ciałem tej jednej funkcji
-- i `useSparingi()` w `frontend/src/lib/sparingi.ts`.
--
-- DOSTĘP. Zgłoszeń nie da się czytać przez API wcale: niosą numery telefonów
-- i mówią, kto z kim nie zagra. Wszystko idzie przez funkcje, które oddają każdemu
-- jego część. Publiczne ogłoszenia czyta się z tabeli, „tylko z linku” wyłącznie
-- przez `sparing_strona(id)`.
--
-- NUMER TELEFONU (decyzja właściciela 2026-12-28): domyślnie wymagany, potwierdzają
-- OBAJ kapitanowie. Ogłaszający widzi numer przy zgłoszeniu, rywal po akceptacji.
-- Awaria bramki SMS nie zamyka drogi, tak samo jak przy meczach (`236`).
--
-- Migracja tylko DOKŁADA i jest IDEMPOTENTNA.

CREATE OR REPLACE FUNCTION sparingi_dostepne()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT coalesce(czy_admin(), false) $$;

-- ---------------------------------------------------------------------------
-- 1. Tabele
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sparingi (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizator_id  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  druzyna         TEXT NOT NULL CHECK (char_length(druzyna) BETWEEN 2 AND 60),
  sport           TEXT NOT NULL CHECK (char_length(sport) BETWEEN 2 AND 40),
  -- 7 = „7 na 7”; NULL = „Inny”.
  na_strone       SMALLINT CHECK (na_strone BETWEEN 1 AND 15),
  -- Bez daty = „do ustalenia z rywalem”, wtedy mówi `kiedy` i okolica.
  data            DATE,
  godzina         TIME,
  czas_min        SMALLINT NOT NULL DEFAULT 90 CHECK (czas_min BETWEEN 15 AND 480),
  kiedy           TEXT CHECK (kiedy IN ('weekendy', 'wieczory', 'obojetnie')),
  field_id        UUID REFERENCES fields(id) ON DELETE SET NULL,
  miejsce         TEXT NOT NULL CHECK (char_length(miejsce) BETWEEN 1 AND 200),
  adres           TEXT CHECK (char_length(adres) <= 300),
  miasto          TEXT CHECK (char_length(miasto) <= 100),
  promien_km      SMALLINT CHECK (promien_km BETWEEN 1 AND 100),
  lat             DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng             DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  -- Ile płaci JEDNA drużyna.
  koszt_grosze    INTEGER NOT NULL DEFAULT 0 CHECK (koszt_grosze BETWEEN 0 AND 1000000),
  poziom          TEXT NOT NULL CHECK (poziom IN ('zabawa', 'regularnie', 'liga')),
  opis            TEXT CHECK (char_length(opis) <= 1000),
  publiczny       BOOLEAN NOT NULL DEFAULT true,
  wymaga_telefonu BOOLEAN NOT NULL DEFAULT true,
  zamkniety       BOOLEAN NOT NULL DEFAULT false,
  status          TEXT NOT NULL DEFAULT 'otwarty' CHECK (status IN ('otwarty', 'dogadany', 'odwolany')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((data IS NULL) = (godzina IS NULL)),
  CHECK (data IS NOT NULL OR kiedy IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS sparingi_lista_idx ON sparingi (data) WHERE status = 'otwarty';
CREATE INDEX IF NOT EXISTS sparingi_organizator_idx ON sparingi (organizator_id);
CREATE INDEX IF NOT EXISTS sparingi_field_idx ON sparingi (field_id);

CREATE TABLE IF NOT EXISTS sparing_zgloszenia (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sparing_id     UUID NOT NULL REFERENCES sparingi(id) ON DELETE CASCADE,
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  druzyna        TEXT NOT NULL CHECK (char_length(druzyna) BETWEEN 2 AND 60),
  wiadomosc      TEXT CHECK (char_length(wiadomosc) <= 500),
  -- Numer pokazujemy tylko wtedy, gdy zgłaszający wiedział, że go pokazuje.
  -- Wymóg włączony później nie odsłania numerów wstecz.
  pokazuje_numer BOOLEAN NOT NULL DEFAULT false,
  -- `zajety` = termin wzięła inna drużyna.
  status         TEXT NOT NULL DEFAULT 'czeka'
                 CHECK (status IN ('czeka', 'przyjete', 'odrzucone', 'wycofane', 'zajety')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sparing_id, user_id)
);
CREATE INDEX IF NOT EXISTS sparing_zgloszenia_user_idx ON sparing_zgloszenia (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS sparing_jeden_rywal ON sparing_zgloszenia (sparing_id) WHERE status = 'przyjete';

ALTER TABLE sparingi ENABLE ROW LEVEL SECURITY;
ALTER TABLE sparing_zgloszenia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sparingi, sparing_zgloszenia FROM anon, authenticated;
GRANT SELECT ON sparingi TO anon, authenticated;

DROP POLICY IF EXISTS "sparingi_select" ON sparingi;
CREATE POLICY "sparingi_select" ON sparingi FOR SELECT
  USING (sparingi_dostepne() AND (publiczny OR organizator_id = auth.uid()));

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS sparing_id UUID REFERENCES sparingi(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS notifications_sparing_idx ON notifications (sparing_id) WHERE sparing_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. Kod SMS bez meczu
-- ---------------------------------------------------------------------------
-- Ogłaszający potwierdza numer, zanim ogłoszenie powstanie, więc nie ma czego podać
-- jako `p_event_id`. Ciało z `238` bez dwóch pierwszych warunków (o meczu) jest
-- teraz rdzeniem, a `wyslij_kod_telefonu()` i sparing są jego dwoma wejściami:
-- limity i dziennik zostają wspólne.
CREATE OR REPLACE FUNCTION wyslij_kod_rdzen(
  p_event_id UUID, p_telefon TEXT, p_potwierdzenie UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_ja      UUID := auth.uid();
  v_numer   TEXT := sms_numer(p_telefon);
  v_skrot   TEXT;
  v_naglowki JSONB;
  v_ip      TEXT;
  v_nadawca TEXT;
  v_ost     RECORD;
  v_kod     TEXT;
  v_id      UUID := gen_random_uuid();
  v_kolejka UUID;
  v_http    BIGINT;
BEGIN
  IF v_numer IS NULL THEN RETURN jsonb_build_object('stan', 'zly_numer'); END IF;
  v_skrot := sms_skrot(v_numer);

  IF EXISTS (SELECT 1 FROM telefon_potwierdzenia
              WHERE numer_skrot = v_skrot
                AND ((v_ja IS NOT NULL AND user_id = v_ja)
                  OR (v_ja IS NULL AND p_potwierdzenie IS NOT NULL
                      AND token_skrot = sms_skrot(p_potwierdzenie::text) AND wygasa_at > now()))) THEN
    RETURN jsonb_build_object('stan', 'potwierdzony');
  END IF;

  -- Równoległe żądania przeszłyby limity obok siebie.
  PERFORM pg_advisory_xact_lock(hashtext('bojo-kody'));
  DELETE FROM kody_telefonu WHERE created_at < now() - interval '2 days';
  DELETE FROM telefon_potwierdzenia WHERE wygasa_at < now();

  v_naglowki := nullif(current_setting('request.headers', true), '')::jsonb;
  v_ip := coalesce(v_naglowki->>'cf-connecting-ip', split_part(v_naglowki->>'x-forwarded-for', ',', 1));
  v_nadawca := CASE WHEN nullif(btrim(v_ip), '') IS NOT NULL
    THEN sms_skrot(btrim(v_ip) || coalesce(sms_ustawienie('sekret'), '') || current_date::text) END;

  -- Kod sprzed chwili: oddajemy ten sam zamiast płacić za drugi.
  SELECT id, created_at INTO v_ost FROM kody_telefonu
   WHERE numer_skrot = v_skrot AND NOT awaria AND uzyty_at IS NULL AND proby < 5
     AND user_id IS NOT DISTINCT FROM v_ja AND nadawca_skrot IS NOT DISTINCT FROM v_nadawca
     AND created_at > now() - interval '60 seconds'
   ORDER BY created_at DESC LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('stan', 'wyslany', 'id', v_ost.id,
      'za', greatest(1, ceil(60 - extract(epoch FROM now() - v_ost.created_at)))::int);
  END IF;

  IF kod_awaria(v_skrot) THEN RETURN jsonb_build_object('stan', 'awaria'); END IF;

  IF (SELECT count(*) FROM kody_telefonu WHERE numer_skrot = v_skrot
        AND created_at > now() - interval '24 hours') >= 3
     OR (v_ja IS NOT NULL AND (SELECT count(*) FROM kody_telefonu WHERE user_id = v_ja
        AND created_at > now() - interval '24 hours') >= 5)
     OR (v_nadawca IS NOT NULL AND (SELECT count(*) FROM kody_telefonu WHERE nadawca_skrot = v_nadawca
        AND created_at > now() - interval '1 hour') >= 10) THEN
    RETURN jsonb_build_object('stan', 'limit');
  END IF;

  IF sms_ustawienie('url') IS NULL OR sms_ustawienie('sekret') IS NULL
     OR sms_zuzyte_w_miesiacu() >= sms_limit_miesieczny()
     OR (SELECT count(*) FROM sms_kolejka WHERE rodzaj = 'kod'
          AND created_at > now() - interval '24 hours') >= limit_kodow_dzienny() THEN
    INSERT INTO kody_telefonu (user_id, numer_skrot, nadawca_skrot, awaria)
    VALUES (v_ja, v_skrot, v_nadawca, true);
    INSERT INTO zgloszenia_bledow (rodzaj, odcisk, opis, adres)
    VALUES ('awaria', 'sms-kody-' || to_char(teraz_pl(), 'YYYY-MM-DD'),
            'Kody SMS: wyczerpany limit albo brak konfiguracji. Gracze zapisują się bez potwierdzania numeru.',
            '/admin/sms')
    ON CONFLICT (odcisk) WHERE odcisk IS NOT NULL DO NOTHING;
    RETURN jsonb_build_object('stan', 'awaria');
  END IF;

  v_kod := lpad((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  INSERT INTO sms_kolejka (event_id, rodzaj, powod, status, wyslano_at)
  VALUES (p_event_id, 'kod', 'kod', 'wysylane', now()) RETURNING id INTO v_kolejka;
  INSERT INTO kody_telefonu (id, kolejka_id, user_id, numer_skrot, kod_skrot, nadawca_skrot)
  VALUES (v_id, v_kolejka, v_ja, v_skrot, sms_skrot(v_id::text || v_kod), v_nadawca);

  SELECT net.http_post(
    url     := sms_ustawienie('url'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', sms_ustawienie('sekret')),
    body    := jsonb_build_object('id', v_kolejka, 'numer', v_numer, 'powod', 'kod', 'kod', v_kod),
    timeout_milliseconds := 20000) INTO v_http;
  UPDATE sms_kolejka SET http_id = v_http WHERE id = v_kolejka;

  RETURN jsonb_build_object('stan', 'wyslany', 'id', v_id, 'za', 60);
END;
$$;

CREATE OR REPLACE FUNCTION wyslij_kod_telefonu(
  p_event_id UUID, p_telefon TEXT, p_potwierdzenie UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF NOT kod_wymagany(p_event_id, sms_numer(p_telefon))
     OR EXISTS (SELECT 1 FROM events WHERE id = p_event_id
                 AND (status = 'cancelled' OR (event_date + event_time) <= teraz_pl())) THEN
    RETURN jsonb_build_object('stan', 'niepotrzebny');
  END IF;
  RETURN wyslij_kod_rdzen(p_event_id, p_telefon, p_potwierdzenie);
END;
$$;

CREATE OR REPLACE FUNCTION wyslij_kod_kapitana(p_telefon TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT sparingi_dostepne() THEN RAISE EXCEPTION 'Zaloguj się, żeby potwierdzić numer.'; END IF;
  IF NOT coalesce(kody_dostepne(), false) THEN RETURN jsonb_build_object('stan', 'niepotrzebny'); END IF;
  RETURN wyslij_kod_rdzen(NULL, p_telefon, NULL);
END;
$$;

CREATE OR REPLACE FUNCTION numer_potwierdzony(p_user UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM telefon_potwierdzenia t JOIN profiles p ON p.id = t.user_id
                  WHERE t.user_id = p_user AND t.numer_skrot = sms_skrot(sms_numer(p.phone)));
$$;

CREATE OR REPLACE FUNCTION wymagaj_numeru_kapitana(p_user UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_numer TEXT;
BEGIN
  SELECT sms_numer(phone) INTO v_numer FROM profiles WHERE id = p_user;
  IF v_numer IS NULL THEN RAISE EXCEPTION 'Ten sparing wymaga polskiego numeru komórkowego.'; END IF;
  IF coalesce(kody_dostepne(), false) AND NOT numer_potwierdzony(p_user)
     AND NOT coalesce(kod_awaria(sms_skrot(v_numer)), false) THEN
    RAISE EXCEPTION 'Potwierdź swój numer kodem z SMS-a.';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Ogłoszenie
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sparing_minal(s sparingi)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE WHEN s.data IS NOT NULL THEN (s.data + s.godzina) <= teraz_pl()
              ELSE s.status = 'otwarty' AND s.created_at < now() - interval '30 days' END;
$$;

CREATE OR REPLACE FUNCTION sparing_termin(s sparingi)
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(to_char(s.data, 'DD.MM') || ' o ' || to_char(s.godzina, 'HH24:MI'), 'Termin do ustalenia')
         || ', ' || s.miejsce;
$$;

CREATE OR REPLACE FUNCTION zapisz_sparing(p_id UUID, p JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ja    UUID := auth.uid();
  v_stary sparingi%ROWTYPE;
  v       sparingi%ROWTYPE;
  v_id    UUID;
BEGIN
  IF v_ja IS NULL OR NOT sparingi_dostepne() THEN RAISE EXCEPTION 'Zaloguj się, żeby dodać sparing.'; END IF;
  v := jsonb_populate_record(NULL::sparingi, p);
  v.druzyna := btrim(coalesce(v.druzyna, ''));
  v.opis := nullif(btrim(coalesce(v.opis, '')), '');
  v.wymaga_telefonu := coalesce(v.wymaga_telefonu, true);
  v.publiczny := coalesce(v.publiczny, true);
  IF v.data IS NOT NULL THEN v.kiedy := NULL; v.promien_km := NULL; ELSE v.field_id := NULL; v.koszt_grosze := 0; END IF;
  IF char_length(v.druzyna) < 2 THEN RAISE EXCEPTION 'Podaj nazwę drużyny.'; END IF;
  IF v.data IS NOT NULL AND (v.data + v.godzina) <= teraz_pl() THEN RAISE EXCEPTION 'Ten termin już minął.'; END IF;
  IF v.wymaga_telefonu THEN PERFORM wymagaj_numeru_kapitana(v_ja); END IF;

  IF p_id IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('bojo-sparing-' || v_ja::text));
    IF (SELECT count(*) FROM sparingi s WHERE s.organizator_id = v_ja AND s.status = 'otwarty' AND NOT sparing_minal(s)) >= 5 THEN
      RAISE EXCEPTION 'Masz już 5 otwartych ogłoszeń. Odwołaj któreś, żeby dodać nowe.';
    END IF;
    INSERT INTO sparingi (organizator_id, druzyna, sport, na_strone, data, godzina, czas_min, kiedy, field_id,
                          miejsce, adres, miasto, promien_km, lat, lng, koszt_grosze, poziom, opis, publiczny, wymaga_telefonu)
    VALUES (v_ja, v.druzyna, v.sport, v.na_strone, v.data, v.godzina, coalesce(v.czas_min, 90), v.kiedy, v.field_id,
            v.miejsce, v.adres, v.miasto, v.promien_km, v.lat, v.lng, coalesce(v.koszt_grosze, 0), v.poziom, v.opis,
            v.publiczny, v.wymaga_telefonu)
    RETURNING id INTO v_id;
    RETURN v_id;
  END IF;

  SELECT * INTO v_stary FROM sparingi WHERE id = p_id AND organizator_id = v_ja FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'To nie jest Twój sparing.'; END IF;
  IF v_stary.status = 'odwolany' OR sparing_minal(v_stary) THEN RAISE EXCEPTION 'Tego sparingu nie da się już zmienić.'; END IF;
  -- Rywal przyjął konkretny termin, więc można go zmienić, ale nie skasować.
  IF v_stary.status = 'dogadany' AND v_stary.data IS NOT NULL AND v.data IS NULL THEN
    RAISE EXCEPTION 'Rywal zna już termin. Możesz go zmienić, ale nie usunąć.';
  END IF;
  UPDATE sparingi SET druzyna = v.druzyna, sport = v.sport, na_strone = v.na_strone, data = v.data, godzina = v.godzina,
         czas_min = coalesce(v.czas_min, 90), kiedy = v.kiedy, field_id = v.field_id, miejsce = v.miejsce, adres = v.adres,
         miasto = v.miasto, promien_km = v.promien_km, lat = v.lat, lng = v.lng, koszt_grosze = coalesce(v.koszt_grosze, 0),
         poziom = v.poziom, opis = v.opis, publiczny = v.publiczny, wymaga_telefonu = v.wymaga_telefonu
   WHERE id = p_id RETURNING * INTO v;
  IF (v.data, v.godzina, v.miejsce, v.koszt_grosze, v.sport, v.na_strone)
     IS DISTINCT FROM (v_stary.data, v_stary.godzina, v_stary.miejsce, v_stary.koszt_grosze, v_stary.sport, v_stary.na_strone) THEN
    INSERT INTO notifications (user_id, type, title, body, sparing_id)
    SELECT z.user_id, 'sparing_zmiana', 'Zmiana w sparingu z ' || v.druzyna, sparing_termin(v), p_id
      FROM sparing_zgloszenia z WHERE z.sparing_id = p_id AND z.status IN ('czeka', 'przyjete');
  END IF;
  RETURN p_id;
END;
$$;

-- Przełączniki spod zębatki. NULL = bez zmian.
CREATE OR REPLACE FUNCTION ustaw_sparing(
  p_id UUID, p_publiczny BOOLEAN DEFAULT NULL, p_wymaga_telefonu BOOLEAN DEFAULT NULL, p_zamkniety BOOLEAN DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_wymaga_telefonu THEN PERFORM wymagaj_numeru_kapitana(auth.uid()); END IF;
  UPDATE sparingi SET publiczny = coalesce(p_publiczny, publiczny),
         wymaga_telefonu = coalesce(p_wymaga_telefonu, wymaga_telefonu), zamkniety = coalesce(p_zamkniety, zamkniety)
   WHERE id = p_id AND organizator_id = auth.uid() AND status <> 'odwolany' AND sparingi_dostepne();
  IF NOT FOUND THEN RAISE EXCEPTION 'To nie jest Twój sparing.'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION odwolaj_sparing(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v sparingi%ROWTYPE;
BEGIN
  SELECT * INTO v FROM sparingi WHERE id = p_id AND organizator_id = auth.uid() AND sparingi_dostepne() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'To nie jest Twój sparing.'; END IF;
  IF v.status = 'odwolany' THEN RETURN; END IF;
  UPDATE sparingi SET status = 'odwolany' WHERE id = p_id;
  INSERT INTO notifications (user_id, type, title, body, sparing_id)
  SELECT z.user_id, 'sparing_odwolany', 'Sparing z ' || v.druzyna || ' odwołany', sparing_termin(v), p_id
    FROM sparing_zgloszenia z WHERE z.sparing_id = p_id AND z.status IN ('czeka', 'przyjete');
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Zgłoszenia drużyn
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION zglos_druzyne_do_sparingu(p_id UUID, p_druzyna TEXT, p_wiadomosc TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ja      UUID := auth.uid();
  v         sparingi%ROWTYPE;
  v_druzyna TEXT := btrim(coalesce(p_druzyna, ''));
  v_status  TEXT;
BEGIN
  IF v_ja IS NULL OR NOT sparingi_dostepne() THEN RAISE EXCEPTION 'Zaloguj się, żeby zgłosić drużynę.'; END IF;
  SELECT * INTO v FROM sparingi WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR v.status <> 'otwarty' OR v.zamkniety OR sparing_minal(v) THEN
    RAISE EXCEPTION 'Ten sparing nie przyjmuje już zgłoszeń.';
  END IF;
  IF v.organizator_id = v_ja THEN RAISE EXCEPTION 'To Twój sparing.'; END IF;
  IF char_length(v_druzyna) < 2 THEN RAISE EXCEPTION 'Podaj nazwę drużyny.'; END IF;
  IF czy_zablokowani(v_ja, v.organizator_id) THEN RAISE EXCEPTION 'Nie możesz zgłosić się do tego sparingu.'; END IF;
  SELECT status INTO v_status FROM sparing_zgloszenia WHERE sparing_id = p_id AND user_id = v_ja;
  IF v_status = 'czeka' THEN RETURN; END IF;
  IF v_status = 'odrzucone' THEN RAISE EXCEPTION 'Kapitan nie przyjął tego zgłoszenia.'; END IF;
  IF (SELECT count(*) FROM sparing_zgloszenia WHERE user_id = v_ja AND created_at > now() - interval '24 hours') >= 20 THEN
    RAISE EXCEPTION 'Za dużo zgłoszeń jednego dnia. Spróbuj jutro.';
  END IF;
  IF v.wymaga_telefonu THEN PERFORM wymagaj_numeru_kapitana(v_ja); END IF;

  INSERT INTO sparing_zgloszenia (sparing_id, user_id, druzyna, wiadomosc, pokazuje_numer)
  VALUES (p_id, v_ja, v_druzyna, nullif(btrim(coalesce(p_wiadomosc, '')), ''), v.wymaga_telefonu)
  ON CONFLICT (sparing_id, user_id) DO UPDATE
    SET druzyna = EXCLUDED.druzyna, wiadomosc = EXCLUDED.wiadomosc, pokazuje_numer = EXCLUDED.pokazuje_numer,
        status = 'czeka', created_at = now();
  -- Wycofanie i ponowne zgłoszenie nie ma dzwonić drugi raz.
  IF v_status IS NULL OR v_status = 'zajety' THEN
    INSERT INTO notifications (user_id, type, title, body, sparing_id)
    VALUES (v.organizator_id, 'sparing_zgloszenie', v_druzyna || ' chce z wami zagrać', sparing_termin(v), p_id);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION rozpatrz_zgloszenie_sparingu(p_zgloszenie UUID, p_przyjmij BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
  v    sparingi%ROWTYPE;
  z    sparing_zgloszenia%ROWTYPE;
BEGIN
  SELECT sparing_id INTO v_id FROM sparing_zgloszenia WHERE id = p_zgloszenie;
  SELECT * INTO v FROM sparingi WHERE id = v_id AND organizator_id = auth.uid() AND sparingi_dostepne() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'To nie jest Twój sparing.'; END IF;
  SELECT * INTO z FROM sparing_zgloszenia WHERE id = p_zgloszenie FOR UPDATE;
  IF v.status <> 'otwarty' OR sparing_minal(v) THEN RAISE EXCEPTION 'Ten sparing nie czeka już na rywala.'; END IF;
  IF z.status <> 'czeka' THEN RAISE EXCEPTION 'To zgłoszenie zostało już wycofane albo rozpatrzone.'; END IF;

  UPDATE sparing_zgloszenia SET status = CASE WHEN p_przyjmij THEN 'przyjete' ELSE 'odrzucone' END WHERE id = p_zgloszenie;
  INSERT INTO notifications (user_id, type, title, body, sparing_id)
  VALUES (z.user_id, 'sparing_odpowiedz',
          CASE WHEN p_przyjmij THEN 'Gracie z ' || v.druzyna ELSE 'Zgłoszenie nieprzyjęte: ' || v.druzyna END,
          sparing_termin(v), v.id);
  IF NOT p_przyjmij THEN RETURN; END IF;

  UPDATE sparingi SET status = 'dogadany' WHERE id = v.id;
  WITH zajete AS (
    UPDATE sparing_zgloszenia SET status = 'zajety' WHERE sparing_id = v.id AND status = 'czeka' RETURNING user_id)
  INSERT INTO notifications (user_id, type, title, body, sparing_id)
  SELECT user_id, 'sparing_odpowiedz', v.druzyna || ' ma już rywala', sparing_termin(v), v.id FROM zajete;
END;
$$;

CREATE OR REPLACE FUNCTION wycofaj_zgloszenie_sparingu(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v sparingi%ROWTYPE;
  z sparing_zgloszenia%ROWTYPE;
BEGIN
  SELECT * INTO v FROM sparingi WHERE id = p_id FOR UPDATE;
  SELECT * INTO z FROM sparing_zgloszenia WHERE sparing_id = p_id AND user_id = auth.uid() AND status IN ('czeka', 'przyjete') FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE sparing_zgloszenia SET status = 'wycofane' WHERE id = z.id;
  IF z.status = 'przyjete' AND v.status = 'dogadany' THEN
    UPDATE sparingi SET status = 'otwarty' WHERE id = p_id;
    INSERT INTO notifications (user_id, type, title, body, sparing_id)
    VALUES (v.organizator_id, 'sparing_zmiana', z.druzyna || ' jednak nie zagra', 'Znowu szukacie rywala. ' || sparing_termin(v), p_id);
  END IF;
END;
$$;

-- Usunięte konto nie może zostawić drugiej drużyny w przekonaniu, że gra.
CREATE OR REPLACE FUNCTION sparing_po_usunieciu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v sparingi%ROWTYPE;
BEGIN
  IF TG_TABLE_NAME = 'sparingi' THEN
    IF OLD.status <> 'odwolany' AND NOT sparing_minal(OLD) THEN
      INSERT INTO notifications (user_id, type, title, body)
      SELECT z.user_id, 'sparing_odwolany', 'Sparing z ' || OLD.druzyna || ' odwołany', sparing_termin(OLD)
        FROM sparing_zgloszenia z WHERE z.sparing_id = OLD.id AND z.status IN ('czeka', 'przyjete');
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.status = 'przyjete' THEN
    UPDATE sparingi SET status = 'otwarty' WHERE id = OLD.sparing_id AND status = 'dogadany' RETURNING * INTO v;
    IF FOUND THEN
      INSERT INTO notifications (user_id, type, title, body, sparing_id)
      VALUES (v.organizator_id, 'sparing_zmiana', OLD.druzyna || ' jednak nie zagra', 'Znowu szukacie rywala. ' || sparing_termin(v), v.id);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS sparingi_przed_usunieciem ON sparingi;
CREATE TRIGGER sparingi_przed_usunieciem BEFORE DELETE ON sparingi FOR EACH ROW EXECUTE FUNCTION sparing_po_usunieciu();
DROP TRIGGER IF EXISTS sparing_zgloszenia_po_usunieciu ON sparing_zgloszenia;
CREATE TRIGGER sparing_zgloszenia_po_usunieciu AFTER DELETE ON sparing_zgloszenia FOR EACH ROW EXECUTE FUNCTION sparing_po_usunieciu();

-- ---------------------------------------------------------------------------
-- 5. Odczyt
-- ---------------------------------------------------------------------------
-- SECURITY INVOKER: o tym, co widać, decyduje polityka tabeli.
CREATE OR REPLACE FUNCTION sparingi_lista()
RETURNS SETOF sparingi
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT s.* FROM sparingi s
   WHERE s.publiczny AND s.status = 'otwarty' AND NOT s.zamkniety AND NOT sparing_minal(s)
   ORDER BY s.data NULLS LAST, s.godzina, s.created_at DESC LIMIT 500;
$$;

-- Moje: organizuję albo się zgłosiłem. `ile_czeka` tylko dla organizatora.
CREATE OR REPLACE FUNCTION moje_sparingi()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(jsonb_agg(w.j ORDER BY w.data NULLS LAST, w.godzina), '[]'::jsonb) FROM (
    SELECT s.data, s.godzina, to_jsonb(s) || jsonb_build_object(
             'moje_zgloszenie', z.status,
             'rywal', CASE WHEN s.organizator_id = auth.uid() OR z.status = 'przyjete'
                           THEN (SELECT r.druzyna FROM sparing_zgloszenia r WHERE r.sparing_id = s.id AND r.status = 'przyjete') END,
             'ile_czeka', CASE WHEN s.organizator_id = auth.uid() AND s.status = 'otwarty'
                               THEN (SELECT count(*) FROM sparing_zgloszenia c WHERE c.sparing_id = s.id AND c.status = 'czeka') ELSE 0 END) AS j
      FROM sparingi s
      LEFT JOIN sparing_zgloszenia z ON z.sparing_id = s.id AND z.user_id = auth.uid()
     WHERE sparingi_dostepne() AND s.status <> 'odwolany' AND NOT sparing_minal(s)
       AND (s.organizator_id = auth.uid() OR z.status IN ('czeka', 'przyjete'))) w;
$$;

-- Cała strona sparingu jednym pytaniem, przycięta do tego, kto pyta. Działa też
-- dla „tylko z linku”: kto zna identyfikator, dostał link.
CREATE OR REPLACE FUNCTION sparing_strona(p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ja UUID := auth.uid();
  v    sparingi%ROWTYPE;
  v_z  sparing_zgloszenia%ROWTYPE;
  v_org BOOLEAN;
BEGIN
  IF NOT sparingi_dostepne() THEN RETURN NULL; END IF;
  SELECT * INTO v FROM sparingi WHERE id = p_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_org := coalesce(v.organizator_id = v_ja, false);
  SELECT * INTO v_z FROM sparing_zgloszenia WHERE sparing_id = p_id AND user_id = v_ja;
  RETURN jsonb_build_object(
    'sparing', to_jsonb(v),
    'minal', sparing_minal(v),
    'rywal', (SELECT druzyna FROM sparing_zgloszenia WHERE sparing_id = p_id AND status = 'przyjete'),
    'organizator', (SELECT jsonb_build_object('id', p.id, 'nazwa', coalesce(nullif(btrim(p.display_name), ''), 'Kapitan'),
        'avatar', p.avatar_url,
        'telefon', CASE WHEN v_z.status = 'przyjete' AND v.wymaga_telefonu THEN p.phone END,
        'potwierdzony', numer_potwierdzony(p.id)) FROM profiles p WHERE p.id = v.organizator_id),
    'moje', CASE WHEN v_z.id IS NOT NULL THEN jsonb_build_object('status', v_z.status, 'druzyna', v_z.druzyna) END,
    'zgloszenia', CASE WHEN v_org THEN coalesce((
        SELECT jsonb_agg(jsonb_build_object('id', z.id, 'user_id', z.user_id, 'druzyna', z.druzyna, 'wiadomosc', z.wiadomosc,
                 'status', z.status, 'kapitan', coalesce(nullif(btrim(p.display_name), ''), 'Kapitan'),
                 'telefon', CASE WHEN z.pokazuje_numer THEN p.phone END,
                 'potwierdzony', numer_potwierdzony(z.user_id)) ORDER BY z.created_at)
          FROM sparing_zgloszenia z LEFT JOIN profiles p ON p.id = z.user_id
         WHERE z.sparing_id = p_id AND z.status IN ('czeka', 'przyjete')), '[]'::jsonb) ELSE '[]'::jsonb END);
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Push prowadzi na sparing
-- ---------------------------------------------------------------------------
-- Ciało z `145`, dołożona jedna linia (`sparing_id`).
CREATE OR REPLACE FUNCTION wyslij_push_po_powiadomieniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM profiles p
     WHERE p.id = NEW.user_id AND NEW.type = ANY(p.push_wylaczone)
  ) THEN
    RETURN NEW;
  END IF;

  SELECT wartosc INTO v_url    FROM konfiguracja_push WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_push WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-bojo-sekret', v_sekret
    ),
    body    := jsonb_build_object(
      'id',       NEW.id,
      'user_id',  NEW.user_id,
      'tytul',    NEW.title,
      'tresc',    NEW.body,
      'typ',      NEW.type,
      'event_id', NEW.event_id,
      'group_id', NEW.group_id,
      'claim_token', NEW.claim_token,
      'turniej_id', NEW.turniej_id,
      'sparing_id', NEW.sparing_id
    )
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Uprawnienia: domyślnie nic, jawnie tylko wejścia
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION sparingi_dostepne(), wyslij_kod_rdzen(UUID, TEXT, UUID), wyslij_kod_kapitana(TEXT),
  numer_potwierdzony(UUID), wymagaj_numeru_kapitana(UUID), sparing_minal(sparingi), sparing_termin(sparingi),
  zapisz_sparing(UUID, JSONB), ustaw_sparing(UUID, BOOLEAN, BOOLEAN, BOOLEAN), odwolaj_sparing(UUID),
  zglos_druzyne_do_sparingu(UUID, TEXT, TEXT), rozpatrz_zgloszenie_sparingu(UUID, BOOLEAN),
  wycofaj_zgloszenie_sparingu(UUID), sparing_po_usunieciu(), sparingi_lista(), moje_sparingi(), sparing_strona(UUID)
  FROM PUBLIC, anon, authenticated;
-- Polityka i lista wołają je w imieniu pytającego.
GRANT EXECUTE ON FUNCTION sparingi_dostepne(), sparing_minal(sparingi), sparingi_lista(), sparing_strona(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION wyslij_kod_kapitana(TEXT), zapisz_sparing(UUID, JSONB),
  ustaw_sparing(UUID, BOOLEAN, BOOLEAN, BOOLEAN), odwolaj_sparing(UUID), zglos_druzyne_do_sparingu(UUID, TEXT, TEXT),
  rozpatrz_zgloszenie_sparingu(UUID, BOOLEAN), wycofaj_zgloszenie_sparingu(UUID), moje_sparingi() TO authenticated;
