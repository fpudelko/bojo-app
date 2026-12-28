-- 236 — Potwierdzenie numeru telefonu kodem z SMS-a
--
-- DLACZEGO. „Wymagaj numeru telefonu" (`198`) sprawdza tylko KSZTAŁT numeru:
-- wpisane 500000000 przechodzi, a organizator dowiaduje się, że numer jest
-- zmyślony, gdy próbuje zadzwonić przed meczem. Decyzja właściciela
-- (2026-12-28): na mecz z tym wymogiem wchodzi się z numerem potwierdzonym.
-- Zasady: docs/sms-plan.md, sekcja „Kod potwierdzający numer".
--
-- KOGO DOTYCZY. Dokładnie tych, których pyta `198`: gracza zapisującego
-- siebie i gościa zapisującego się bez konta. Organizator oraz ktoś dopisany
-- przez kogoś innego kodu nie potrzebują.
--
-- ILE RAZY. Jednorazowo. Konto raz na numer (zmiana numeru wymaga nowego kodu).
-- Gość raz na urządzeniu: przeglądarka dostaje potwierdzenie, którego baza zna
-- tylko skrót. Wygasa dopiero po roku bez zapisu, bo numery wracają do obiegu.
--
-- AWARIA BRAMKI NIE ZAMYKA ZAPISÓW. Gdy kodu nie da się wysłać (błąd dostawcy,
-- brak środków, wyczerpany limit), zapis przechodzi, a organizator widzi
-- „niepotwierdzony". Limit na numer i na urządzenie awarią NIE jest, bo
-- inaczej trzy kliknięcia „wyślij kod" omijałyby cały wymóg.
--
-- STAN w `konfiguracja_sms.kody_tryb` (`wylaczony` | `test` | `wlaczony`),
-- niezależnie od `tryb` z `224`: kody ruszają przed SMS-ami o meczu. W trybie
-- `test` kod dotyczy WYŁĄCZNIE numerów z `numery_testowe` i meczów
-- organizatora-administratora; wszyscy inni zapisują się jak dotąd.
--
-- Migracja tylko DOKŁADA i jest IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Tabele — bez polityk, przez API nieczytelne
-- ---------------------------------------------------------------------------
-- Każdy kod to też wiersz `sms_kolejka` (wspólny limit miesięczny, dziennik).
-- `numer_skrot` zostaje TAM pusty: limity „3 SMS-y na numer na dobę" z `224`
-- dotyczą wiadomości o meczu i kod nie może ich zjadać.
ALTER TABLE sms_kolejka DROP CONSTRAINT IF EXISTS sms_kolejka_rodzaj_check;
ALTER TABLE sms_kolejka ADD CONSTRAINT sms_kolejka_rodzaj_check
  CHECK (rodzaj IN ('mecz', 'oferta', 'kod'));

CREATE TABLE IF NOT EXISTS kody_telefonu (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- NULL = kod nie poszedł, bo wyczerpał się limit albo brakuje konfiguracji.
  kolejka_id    UUID REFERENCES sms_kolejka(id) ON DELETE SET NULL,
  user_id       UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  numer_skrot   TEXT NOT NULL,
  kod_skrot     TEXT,
  -- Skrót adresu IP z dzienną solą, tylko do limitu wysyłek.
  nadawca_skrot TEXT,
  awaria        BOOLEAN NOT NULL DEFAULT false,
  proby         INTEGER NOT NULL DEFAULT 0,
  uzyty_at      TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE kody_telefonu ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kody_telefonu FROM anon, authenticated;
CREATE INDEX IF NOT EXISTS kody_telefonu_numer_idx ON kody_telefonu (numer_skrot, created_at);
CREATE INDEX IF NOT EXISTS kody_telefonu_nadawca_idx ON kody_telefonu (nadawca_skrot, created_at);
CREATE INDEX IF NOT EXISTS kody_telefonu_created_idx ON kody_telefonu (created_at);
CREATE INDEX IF NOT EXISTS kody_telefonu_user_idx ON kody_telefonu (user_id);
CREATE INDEX IF NOT EXISTS kody_telefonu_kolejka_idx ON kody_telefonu (kolejka_id);

-- Potwierdzenie trzyma SKRÓT NUMERU, nie znacznik „potwierdzone" przy profilu
-- ani wpisie. Klient może zmienić swój numer dowolną drogą, a potwierdzenie
-- samo przestaje pasować; nie ma też kolumny, którą dałoby się podrobić.
CREATE TABLE IF NOT EXISTS telefon_potwierdzenia (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  uczestnik_id UUID UNIQUE REFERENCES event_participants(id) ON DELETE CASCADE,
  token_skrot  TEXT UNIQUE,
  numer_skrot  TEXT NOT NULL,
  wygasa_at    TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(user_id, uczestnik_id, token_skrot) = 1)
);
ALTER TABLE telefon_potwierdzenia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON telefon_potwierdzenia FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Reguły
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION kody_dla_meczu(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM events e LEFT JOIN profiles p ON p.id = e.organizer_id
     WHERE e.id = p_event_id AND e.require_phone
       AND CASE coalesce(sms_ustawienie('kody_tryb'), 'wylaczony')
             WHEN 'wlaczony' THEN true
             WHEN 'test' THEN coalesce(p.is_admin, false)
             ELSE false END);
$$;

-- Czy przełącznik w kreatorze ma obiecywać potwierdzony numer, czy sam numer.
CREATE OR REPLACE FUNCTION kody_dostepne()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE coalesce(sms_ustawienie('kody_tryb'), 'wylaczony')
           WHEN 'wlaczony' THEN true
           WHEN 'test' THEN coalesce(czy_admin(), false)
           ELSE false END;
$$;

-- Czy TEN numer w TYM meczu trzeba potwierdzić.
CREATE OR REPLACE FUNCTION kod_wymagany(p_event_id UUID, p_numer TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT kody_dla_meczu(p_event_id)
     AND (sms_ustawienie('kody_tryb') = 'wlaczony' OR EXISTS (
       SELECT 1 FROM unnest(string_to_array(coalesce(sms_ustawienie('numery_testowe'), ''), ',')) AS t(n)
        WHERE sms_numer(t.n) = p_numer));
$$;

-- Bramka zawiodła przy tym numerze w ostatniej pół godzinie. Czterdzieści
-- sekund bez odpowiedzi funkcji brzegowej to też awaria.
CREATE OR REPLACE FUNCTION kod_awaria(p_numer_skrot TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM kody_telefonu k LEFT JOIN sms_kolejka s ON s.id = k.kolejka_id
     WHERE k.numer_skrot = p_numer_skrot AND k.created_at > now() - interval '30 minutes'
       AND (k.awaria OR s.status IN ('blad', 'niepewne')
            OR (s.status = 'wysylane' AND s.wyslano_at < now() - interval '40 seconds')));
$$;

CREATE OR REPLACE FUNCTION limit_kodow_dzienny()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce((SELECT CASE WHEN wartosc ~ '^[0-9]{1,6}$' THEN wartosc::int END
                     FROM konfiguracja_sms WHERE klucz = 'limit_kodow_dzienny'), 40);
$$;

-- ---------------------------------------------------------------------------
-- 3. Wysłanie kodu
-- ---------------------------------------------------------------------------
-- stan: 'niepotrzebny' | 'potwierdzony' | 'wyslany' (id, za) | 'awaria'
--       | 'zly_numer' | 'limit'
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

  PERFORM net.http_post(
    url     := sms_ustawienie('url'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', sms_ustawienie('sekret')),
    body    := jsonb_build_object('id', v_kolejka, 'numer', v_numer, 'powod', 'kod', 'kod', v_kod));

  RETURN jsonb_build_object('stan', 'wyslany', 'id', v_id, 'za', 60);
END;
$$;

-- Czy kod wyszedł. Okno pyta co kilka sekund, żeby przy awarii nie kazać
-- człowiekowi czekać na SMS, który nie przyjdzie.
CREATE OR REPLACE FUNCTION stan_kodu_telefonu(p_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
           WHEN k.awaria OR s.status IN ('blad', 'niepewne')
             OR (s.status = 'wysylane' AND s.wyslano_at < now() - interval '40 seconds') THEN 'awaria'
           WHEN s.status = 'wyslane' THEN 'wyslany'
           ELSE 'w_drodze' END
    FROM kody_telefonu k LEFT JOIN sms_kolejka s ON s.id = k.kolejka_id
   WHERE k.id = p_id AND k.user_id IS NOT DISTINCT FROM auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- 4. Sprawdzenie kodu
-- ---------------------------------------------------------------------------
-- stan: 'ok' (gość dostaje też `potwierdzenie`) | 'zly' (zostalo) | 'niewazny'
CREATE OR REPLACE FUNCTION potwierdz_kod_telefonu(p_id UUID, p_kod TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_k     kody_telefonu%ROWTYPE;
  v_token UUID;
BEGIN
  SELECT * INTO v_k FROM kody_telefonu
   WHERE id = p_id AND user_id IS NOT DISTINCT FROM auth.uid() FOR UPDATE;
  IF NOT FOUND OR v_k.kod_skrot IS NULL OR v_k.uzyty_at IS NOT NULL OR v_k.proby >= 5
     OR v_k.created_at < now() - interval '10 minutes' THEN
    RETURN jsonb_build_object('stan', 'niewazny');
  END IF;

  IF v_k.kod_skrot <> sms_skrot(p_id::text || regexp_replace(coalesce(p_kod, ''), '[^0-9]', '', 'g')) THEN
    UPDATE kody_telefonu SET proby = proby + 1 WHERE id = p_id;
    RETURN jsonb_build_object('stan', CASE WHEN v_k.proby + 1 >= 5 THEN 'niewazny' ELSE 'zly' END,
                              'zostalo', 4 - v_k.proby);
  END IF;

  UPDATE kody_telefonu SET uzyty_at = now() WHERE id = p_id;
  IF v_k.user_id IS NOT NULL THEN
    INSERT INTO telefon_potwierdzenia (user_id, numer_skrot) VALUES (v_k.user_id, v_k.numer_skrot)
    ON CONFLICT (user_id) DO UPDATE SET numer_skrot = EXCLUDED.numer_skrot, created_at = now();
    RETURN jsonb_build_object('stan', 'ok');
  END IF;
  v_token := gen_random_uuid();
  INSERT INTO telefon_potwierdzenia (token_skrot, numer_skrot, wygasa_at)
  VALUES (sms_skrot(v_token::text), v_k.numer_skrot, now() + interval '1 year');
  RETURN jsonb_build_object('stan', 'ok', 'potwierdzenie', v_token);
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Strażnik na wejściu do składu
-- ---------------------------------------------------------------------------
-- Ciało z `198`; dopisane są oba bloki `kod_wymagany`.
CREATE OR REPLACE FUNCTION pilnuj_wymaganego_telefonu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ja uuid := auth.uid();
  v_wymaga boolean;
  v_organizator uuid;
  v_numer text;
BEGIN
  -- „Obserwuję" nie jest udziałem.
  IF coalesce(NEW.rsvp, 'yes') <> 'yes' THEN
    RETURN NEW;
  END IF;
  -- Na UPDATE liczy się wyłącznie przejście „obserwuję → gram". Każda inna
  -- zmiana wiersza (płatność, rola, przejęcie wpisu gościa) nie jest wejściem.
  IF TG_OP = 'UPDATE' AND coalesce(OLD.rsvp, 'yes') = 'yes' THEN
    RETURN NEW;
  END IF;

  SELECT require_phone, organizer_id
    INTO v_wymaga, v_organizator
    FROM events WHERE id = NEW.event_id;
  IF NOT coalesce(v_wymaga, false) THEN
    RETURN NEW;
  END IF;

  IF v_ja IS NOT NULL THEN
    -- Ktoś dopisuje KOGOŚ INNEGO (organizator, delegat, gracz z gościem) albo
    -- organizator zapisuje sam siebie — patrz „czego nie blokuje" w `198`.
    IF NEW.user_id IS DISTINCT FROM v_ja OR v_ja = v_organizator THEN
      RETURN NEW;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM profiles
                    WHERE id = v_ja AND telefon_poprawny(phone)) THEN
      RAISE EXCEPTION 'Ten mecz wymaga numeru telefonu. Dodaj go, żeby się zapisać.';
    END IF;
    SELECT sms_numer(phone) INTO v_numer FROM profiles WHERE id = v_ja;
    IF kod_wymagany(NEW.event_id, v_numer)
       AND NOT EXISTS (SELECT 1 FROM telefon_potwierdzenia
                        WHERE user_id = v_ja AND numer_skrot = sms_skrot(v_numer))
       AND NOT coalesce(kod_awaria(sms_skrot(v_numer)), false) THEN
      RAISE EXCEPTION 'Potwierdź swój numer kodem z SMS-a. Otwórz stronę meczu i dołącz stamtąd.';
    END IF;
  ELSIF NEW.is_guest AND NEW.user_id IS NULL AND NEW.added_by IS NULL THEN
    -- Gość zapisujący się sam (`dolacz_do_meczu_jako_goscie`, wołane jako anon).
    IF NOT telefon_poprawny(NEW.guest_phone) THEN
      RAISE EXCEPTION 'Ten mecz wymaga numeru telefonu. Dodaj go, żeby się zapisać.';
    END IF;
    v_numer := sms_numer(NEW.guest_phone);
    IF kod_wymagany(NEW.event_id, v_numer)
       -- Ustawia wyłącznie `dolacz_do_meczu_z_kodem()`, w tej samej transakcji.
       AND current_setting('bojo.telefon_potwierdzony', true) IS DISTINCT FROM sms_skrot(v_numer)
       AND NOT coalesce(kod_awaria(sms_skrot(v_numer)), false) THEN
      RAISE EXCEPTION 'Potwierdź swój numer kodem z SMS-a. Otwórz stronę meczu i dołącz stamtąd.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Zapis gościa z potwierdzeniem. Osobna funkcja zamiast dziewiątego argumentu
-- w `dolacz_do_meczu_jako_goscie`: tamtej nie trzeba przepisywać znak w znak.
CREATE OR REPLACE FUNCTION dolacz_do_meczu_z_kodem(
  p_potwierdzenie UUID,
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_telefon TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false,
  p_dostawca_karty TEXT DEFAULT NULL
)
RETURNS TABLE (claim_token UUID, event_id UUID, already_joined BOOLEAN, has_account BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_skrot TEXT := sms_skrot(sms_numer(p_telefon));
  v_wynik RECORD;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM telefon_potwierdzenia t
                  WHERE t.token_skrot = sms_skrot(p_potwierdzenie::text)
                    AND t.numer_skrot = v_skrot AND t.wygasa_at > now()) THEN
    v_skrot := NULL;
  ELSE
    UPDATE telefon_potwierdzenia t SET wygasa_at = now() + interval '1 year'
     WHERE t.token_skrot = sms_skrot(p_potwierdzenie::text);
  END IF;
  PERFORM set_config('bojo.telefon_potwierdzony', coalesce(v_skrot, ''), true);
  SELECT * INTO v_wynik FROM dolacz_do_meczu_jako_goscie(
    p_event_id, p_imie, p_email, p_bramkarz, p_metoda_platnosci, p_karta_sportowa, p_dostawca_karty, p_telefon);
  PERFORM set_config('bojo.telefon_potwierdzony', '', true);

  IF v_skrot IS NOT NULL AND v_wynik.claim_token IS NOT NULL AND NOT v_wynik.already_joined THEN
    INSERT INTO telefon_potwierdzenia (uczestnik_id, numer_skrot)
    SELECT ep.id, v_skrot FROM event_participants ep WHERE ep.claim_token = v_wynik.claim_token
    ON CONFLICT (uczestnik_id) DO NOTHING;
  END IF;
  RETURN QUERY SELECT v_wynik.claim_token, v_wynik.event_id, v_wynik.already_joined, v_wynik.has_account;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Co widzi organizator i administrator
-- ---------------------------------------------------------------------------
-- Pusto, gdy mecz kodów nie używa: wtedy „niepotwierdzony" nic by nie znaczyło.
CREATE OR REPLACE FUNCTION telefony_potwierdzone(p_event_id UUID)
RETURNS TABLE (uczestnik UUID, potwierdzony BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT ep.id, EXISTS (
           SELECT 1 FROM telefon_potwierdzenia t
            WHERE (t.user_id = ep.user_id OR t.uczestnik_id = ep.id)
              AND t.numer_skrot = sms_skrot(sms_numer(
                    coalesce(nullif(btrim(p.phone), ''), nullif(btrim(ep.guest_phone), '')))))
    FROM event_participants ep
    LEFT JOIN profiles p ON p.id = ep.user_id
   WHERE ep.event_id = p_event_id
     AND can_manage_squad(p_event_id)
     AND kody_dla_meczu(p_event_id);
$$;

-- Ciało z `224`, dopisane `kody_tryb`.
CREATE OR REPLACE FUNCTION stan_sms()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT coalesce(czy_admin(), false) THEN RAISE EXCEPTION 'Tylko dla administratora'; END IF;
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

-- ---------------------------------------------------------------------------
-- 7. Uprawnienia: domyślnie nic, jawnie tylko wejścia
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION kody_dla_meczu(UUID), kod_wymagany(UUID, TEXT), kod_awaria(TEXT), limit_kodow_dzienny(),
  kody_dostepne(),
  wyslij_kod_telefonu(UUID, TEXT, UUID), stan_kodu_telefonu(UUID), potwierdz_kod_telefonu(UUID, TEXT),
  dolacz_do_meczu_z_kodem(UUID, UUID, TEXT, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT),
  telefony_potwierdzone(UUID)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION wyslij_kod_telefonu(UUID, TEXT, UUID), stan_kodu_telefonu(UUID),
  potwierdz_kod_telefonu(UUID, TEXT),
  dolacz_do_meczu_z_kodem(UUID, UUID, TEXT, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT)
  TO anon, authenticated;
GRANT EXECUTE ON FUNCTION telefony_potwierdzone(UUID), kody_dostepne() TO authenticated;
