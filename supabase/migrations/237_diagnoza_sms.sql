-- 237 — Powód, dla którego SMS nie wyszedł, widać w /admin/sms
--
-- DLACZEGO. Przy pierwszej próbie na produkcji (2026-12-28) SMS stał na
-- „Wysyłany" i nic nie mówiło dlaczego. Funkcja brzegowa przy złym sekrecie
-- odpowiada 401 i NICZEGO nie zapisuje (słusznie: nie wie, kto pyta), a baza
-- wyrzucała numer żądania zamiast sprawdzić odpowiedź w `net._http_response`.
-- Zły sekret, brak wdrożenia i zły adres wyglądały więc tak samo jak awaria.
--
-- CO SIĘ ZMIENIA.
--   1. `sms_kolejka.http_id` pamięta żądanie, a `rozlicz_sms_http()` zamienia
--      odmowę funkcji w „Błąd" z powodem, także w `/admin/bledy`. Przy okazji
--      gracz nie czeka 40 sekund na kod, który nie przyjdzie.
--   2. `sprawdz_sms()` + `wynik_sprawdzenia_sms()`: przycisk „Sprawdź
--      połączenie". Sprawdza sekret, wdrożenie, token i saldo, bez wysyłania.
--      Udane sprawdzenie kasuje pamięć awarii (`kod_awaria`, 30 minut), żeby
--      następny zapis naprawdę wysłał kod.
--
-- Migracja tylko DOKŁADA i jest IDEMPOTENTNA.

ALTER TABLE sms_kolejka ADD COLUMN IF NOT EXISTS http_id BIGINT;

-- Odpowiedź na żądanie pg_net albo NULL, gdy jeszcze jej nie ma. Dynamicznie,
-- bo na bazie testowej nie ma `pg_net`; brak dostępu nie może nic wywrócić.
CREATE OR REPLACE FUNCTION odpowiedz_http(p_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v JSONB;
BEGIN
  EXECUTE 'SELECT jsonb_build_object(''kod'', status_code, ''tresc'', content, ''blad'', error_msg)
             FROM net._http_response WHERE id = $1' INTO v USING p_id;
  RETURN v;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

-- NULL = funkcja przyjęła żądanie (wynik zapisze sama) albo nie wiadomo.
CREATE OR REPLACE FUNCTION opis_odmowy_sms(p_odp JSONB)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_odp->>'kod' = '401' AND p_odp->>'tresc' LIKE '%Brak BOJO_SMS_SEKRET%'
      THEN 'W Supabase brakuje sekretu BOJO_SMS_SEKRET (Edge Functions → Secrets)'
    WHEN p_odp->>'kod' = '401'
      THEN 'Zły sekret: BOJO_SMS_SEKRET w Supabase jest inny niż „sekret" w konfiguracja_sms'
    WHEN p_odp->>'kod' = '404'
      THEN 'Funkcja wyslij-sms nie jest wdrożona albo „url" w konfiguracja_sms jest zły'
    WHEN p_odp->>'kod' IS NOT NULL AND p_odp->>'kod' <> '200'
      THEN 'Funkcja wyslij-sms odpowiedziała błędem ' || (p_odp->>'kod')
  END;
$$;

CREATE OR REPLACE FUNCTION rozlicz_sms_http(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_odp  JSONB;
  v_opis TEXT;
BEGIN
  SELECT odpowiedz_http(http_id) INTO v_odp FROM sms_kolejka
   WHERE id = p_id AND status IN ('wysylane', 'niepewne');
  v_opis := opis_odmowy_sms(v_odp);
  IF v_opis IS NULL THEN RETURN; END IF;
  -- 401 i 404 padają przed wysyłką. Przy 5xx nie wiadomo, czy SMS wyszedł.
  UPDATE sms_kolejka
     SET status = CASE WHEN v_odp->>'kod' IN ('401', '404') THEN 'blad' ELSE 'niepewne' END, blad = v_opis
   WHERE id = p_id AND status IN ('wysylane', 'niepewne');
  INSERT INTO zgloszenia_bledow (rodzaj, odcisk, opis, adres)
  VALUES ('awaria', 'sms-odmowa-' || to_char(teraz_pl(), 'YYYY-MM-DD'), 'SMS-y nie wychodzą. ' || v_opis || '.', '/admin/sms')
  ON CONFLICT (odcisk) WHERE odcisk IS NOT NULL DO NOTHING;
END;
$$;

-- ---------------------------------------------------------------------------
-- Sprawdzenie połączenia bez wysyłania SMS-a
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sprawdz_sms()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_http BIGINT;
BEGIN
  IF NOT coalesce(czy_admin(), false) THEN RAISE EXCEPTION 'Tylko dla administratora'; END IF;
  IF sms_ustawienie('url') IS NULL OR sms_ustawienie('sekret') IS NULL THEN
    RAISE EXCEPTION 'Brakuje „url" albo „sekret" w tabeli konfiguracja_sms';
  END IF;
  SELECT net.http_post(
    url     := sms_ustawienie('url'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', sms_ustawienie('sekret')),
    body    := jsonb_build_object('test', true),
    timeout_milliseconds := 20000) INTO v_http;
  RETURN v_http;
END;
$$;

CREATE OR REPLACE FUNCTION wynik_sprawdzenia_sms(p_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_odp JSONB;
  v_t   JSONB;
BEGIN
  IF NOT coalesce(czy_admin(), false) THEN RAISE EXCEPTION 'Tylko dla administratora'; END IF;
  v_odp := odpowiedz_http(p_id);
  IF v_odp IS NULL THEN RETURN jsonb_build_object('stan', 'czeka'); END IF;
  IF v_odp->>'kod' IS DISTINCT FROM '200' THEN
    RETURN jsonb_build_object('stan', 'blad', 'opis',
      coalesce(opis_odmowy_sms(v_odp), 'Baza nie połączyła się z funkcją: ' || coalesce(v_odp->>'blad', 'brak odpowiedzi')));
  END IF;
  BEGIN
    v_t := (v_odp->>'tresc')::jsonb;
  EXCEPTION WHEN OTHERS THEN
    v_t := NULL;
  END;
  -- Poprzednia wersja funkcji nie zna sprawdzenia, ale sekret już przyjęła.
  IF coalesce(v_t->>'test', '') <> 'true' THEN
    RETURN jsonb_build_object('stan', 'blad', 'opis', 'Sekret jest dobry, ale działa stara wersja funkcji. Wdróż wyslij-sms jeszcze raz.');
  END IF;
  IF v_t->>'blad' IS NOT NULL THEN
    RETURN jsonb_build_object('stan', 'blad', 'opis', 'Sekret jest dobry. ' || (v_t->>'blad'));
  END IF;
  DELETE FROM kody_telefonu k
   WHERE k.awaria OR EXISTS (SELECT 1 FROM sms_kolejka s WHERE s.id = k.kolejka_id AND s.status IN ('blad', 'niepewne'));
  RETURN jsonb_build_object('stan', 'ok', 'opis', v_t->>'opis');
END;
$$;

-- ---------------------------------------------------------------------------
-- Ciała z `224` i `236`; zmienione tylko zapamiętanie żądania i rozliczenie.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wyslij_sms_z_kolejki(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_k     RECORD;
  v_p     RECORD;
  v_e     events%ROWTYPE;
  v_teraz JSONB;
  v_powod TEXT;
  v_stop  TEXT;
  v_numer TEXT;
  v_do    TEXT;
  v_http  BIGINT;
BEGIN
  SELECT * INTO v_k FROM sms_kolejka WHERE id = p_id AND status = 'czeka' FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  v_stop := sms_przeszkoda(v_k.uczestnik_id);

  IF v_stop IS NULL THEN
    SELECT * INTO v_p FROM event_participants WHERE id = v_k.uczestnik_id;
    SELECT * INTO v_e FROM events WHERE id = v_p.event_id;
    v_teraz := sms_stan_meczu(v_e);

    IF v_k.rodzaj = 'oferta' THEN
      v_powod := 'oferta';
      v_do := to_char((v_p.claim_offered_at
                + (coalesce(v_e.reserve_claim_minutes, 180) || ' minutes')::interval)
                AT TIME ZONE 'Europe/Warsaw', 'DD.MM HH24:MI');
      IF v_p.claim_offered_at IS NULL OR v_e.status = 'cancelled' THEN v_stop := 'oferta nieaktualna'; END IF;
    ELSIF v_teraz = v_k.stan_przed THEN
      v_stop := 'bez zmian';
    ELSIF (v_teraz->>'odwolany')::boolean THEN
      v_powod := 'odwolanie';
      IF (v_k.stan_przed->>'odwolany')::boolean THEN v_stop := 'nadal odwołany'; END IF;
    ELSIF (v_k.stan_przed->>'odwolany')::boolean THEN
      v_powod := 'przywrocenie';
    ELSE
      v_powod := 'zmiana';
    END IF;

    -- Mecz, który i według starego, i według nowego terminu już się zaczął.
    IF v_stop IS NULL
       AND greatest((v_teraz->>'start')::timestamp,
                    coalesce((v_k.stan_przed->>'start')::timestamp, (v_teraz->>'start')::timestamp)) <= teraz_pl() THEN
      v_stop := 'mecz już się zaczął';
    END IF;
  END IF;

  IF v_stop IS NOT NULL THEN
    UPDATE sms_kolejka SET status = 'pominiete', powod = v_powod, blad = v_stop WHERE id = p_id;
    RETURN;
  END IF;

  v_numer := sms_numer(v_p.guest_phone);
  UPDATE sms_kolejka
     SET status = 'wysylane', powod = v_powod, numer_skrot = sms_skrot(v_numer), wyslano_at = now()
   WHERE id = p_id;

  SELECT net.http_post(
    url     := sms_ustawienie('url'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', sms_ustawienie('sekret')),
    body    := jsonb_build_object(
      'id',      p_id,
      'numer',   v_numer,
      'powod',   v_powod,
      'tytul',   coalesce(v_e.title, v_e.sport),
      'data',    to_char(v_e.event_date, 'DD.MM'),
      'godzina', to_char(v_e.event_time, 'HH24:MI'),
      'miejsce', v_teraz->>'miejsce',
      'oferta_do', v_do,
      -- D-1: pierwszy SMS do osoby dopisanej przez kogoś mówi, skąd numer.
      'od_organizatora', v_p.sms_zgoda_od = 'organizator' AND NOT EXISTS (
        SELECT 1 FROM sms_kolejka k WHERE k.id <> p_id AND k.numer_skrot = sms_skrot(v_numer)
           AND k.status IN ('wysylane', 'wyslane', 'niepewne')),
      'token',   v_p.claim_token
    )
  ) INTO v_http;
  UPDATE sms_kolejka SET http_id = v_http WHERE id = p_id;
EXCEPTION WHEN OTHERS THEN
  -- Zakres wyjątku cofnął zmianę statusu, więc wiersz czekałby bez końca.
  UPDATE sms_kolejka SET status = 'blad', blad = left('baza: ' || SQLERRM, 200) WHERE id = p_id;
END;
$$;

CREATE OR REPLACE FUNCTION wyslij_kod_telefonu(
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
  IF NOT kod_wymagany(p_event_id, v_numer) THEN
    RETURN jsonb_build_object('stan', 'niepotrzebny');
  END IF;
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id
              AND (status = 'cancelled' OR (event_date + event_time) <= teraz_pl())) THEN
    RETURN jsonb_build_object('stan', 'niepotrzebny');
  END IF;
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

CREATE OR REPLACE FUNCTION stan_kodu_telefonu(p_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM rozlicz_sms_http(k.kolejka_id) FROM kody_telefonu k
   WHERE k.id = p_id AND k.user_id IS NOT DISTINCT FROM auth.uid() AND k.kolejka_id IS NOT NULL;
  RETURN (
    SELECT CASE
             WHEN k.awaria OR s.status IN ('blad', 'niepewne')
               OR (s.status = 'wysylane' AND s.wyslano_at < now() - interval '40 seconds') THEN 'awaria'
             WHEN s.status = 'wyslane' THEN 'wyslany'
             ELSE 'w_drodze' END
      FROM kody_telefonu k LEFT JOIN sms_kolejka s ON s.id = k.kolejka_id
     WHERE k.id = p_id AND k.user_id IS NOT DISTINCT FROM auth.uid());
END;
$$;

CREATE OR REPLACE FUNCTION stan_sms()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT coalesce(czy_admin(), false) THEN RAISE EXCEPTION 'Tylko dla administratora'; END IF;
  PERFORM rozlicz_sms_http(id) FROM sms_kolejka
   WHERE status IN ('wysylane', 'niepewne') AND http_id IS NOT NULL AND created_at > now() - interval '1 day';
  RETURN jsonb_build_object(
    'tryb', coalesce(sms_ustawienie('tryb'), 'wylaczony'),
    'kody_tryb', coalesce(sms_ustawienie('kody_tryb'), 'wylaczony'),
    'skonfigurowany', sms_ustawienie('url') IS NOT NULL AND sms_ustawienie('sekret') IS NOT NULL,
    'limit', sms_limit_miesieczny(),
    'zuzyte', sms_zuzyte_w_miesiacu(),
    'wypisani', (SELECT count(*) FROM sms_wypisani),
    'ostatnie', coalesce((SELECT jsonb_agg(to_jsonb(o)) FROM (
      SELECT k.id, k.created_at, k.wyslij_po, k.powod, k.rodzaj, k.status, k.czesci, k.blad,
             coalesce(e.title, e.sport) AS mecz
        FROM sms_kolejka k LEFT JOIN events e ON e.id = k.event_id
       ORDER BY k.created_at DESC LIMIT 50) o), '[]'::jsonb));
END;
$$;

REVOKE ALL ON FUNCTION odpowiedz_http(BIGINT), opis_odmowy_sms(JSONB), rozlicz_sms_http(UUID),
  sprawdz_sms(), wynik_sprawdzenia_sms(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION sprawdz_sms(), wynik_sprawdzenia_sms(BIGINT) TO authenticated;
