-- 223 — SMS do gościa bez konta
--
-- DLACZEGO. Gość bez adresu e-mail nie dostaje od Bojo NICZEGO: ani
-- wiadomości o odwołaniu meczu, ani o zmianie godziny. Tak wygląda praktycznie
-- każdy dopisany ręką przez organizatora (29 z 29 takich wpisów z 60 dni,
-- pomiar przy `168`). To on przyjedzie na odwołany mecz. Plan i decyzje:
-- docs/sms-plan.md.
--
-- CZTERY POWODY, ani jednego więcej: odwołanie, przywrócenie, zmiana daty /
-- godziny / miejsca, zwolnione miejsce z rezerwy. Każda wiadomość kosztuje.
--
-- WZORZEC JAK W `133`: baza decyduje, funkcja brzegowa (`wyslij-sms`) wysyła,
-- brak konfiguracji = cisza, a błąd kanału nigdy nie wywraca operacji, przy
-- której go wołamy (między innymi ODWOŁANIA MECZU).
--
-- RÓŻNICA: KOLEJKA. Poczta blokuje powtórki kluczem (wpis, powód, dzień), więc
-- przy dwóch poprawkach godziny jednego dnia gość dostaje PIERWSZĄ, nieaktualną.
-- Tutaj zmiana czeka trzy minuty, a treść powstaje przy wysyłce: kolejka
-- pamięta stan, o którym gość wie (`stan_przed`), i porównuje go ze stanem
-- bieżącym. Stąd za darmo: seria poprawek = jeden SMS z ostatnią godziną,
-- „odwołaj i zaraz przywróć" = zero SMS-ów.
--
-- STAN KANAŁU siedzi w bazie (`konfiguracja_sms.tryb`), nie we fladze frontu:
--   wylaczony — nic się nie kolejkuje, interfejs nie pokazuje pól,
--   test      — pola widzi tylko administrator i goście jego meczów, a SMS
--               wychodzi wyłącznie na numery z `numery_testowe`,
--   wlaczony  — działa dla wszystkich.
--
-- Migracja tylko DOKŁADA i jest IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Zgoda na SMS
-- ---------------------------------------------------------------------------
-- Osobna od samego numeru: numery zebrane przez „Wymagaj numeru telefonu"
-- (`198`) były podane po to, żeby organizator mógł ZADZWONIĆ, i okno mówiło,
-- że zobaczy je tylko on.
ALTER TABLE event_participants
  ADD COLUMN IF NOT EXISTS sms_zgoda_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sms_zgoda_od TEXT;

ALTER TABLE event_participants DROP CONSTRAINT IF EXISTS event_participants_sms_zgoda_od_check;
ALTER TABLE event_participants ADD CONSTRAINT event_participants_sms_zgoda_od_check
  CHECK (sms_zgoda_od IS NULL OR sms_zgoda_od IN ('gosc', 'organizator'));

COMMENT ON COLUMN event_participants.sms_zgoda_at IS
  'Kiedy wyrażono zgodę na SMS o tym meczu. NULL = nie wysyłamy, nawet gdy numer jest. Ustawia wyłącznie ustaw_telefon_goscia() / ustaw_sms_goscia() (migracja 223). Nieczytelne przez API.';

-- Klient ma na tabeli prawo INSERT/UPDATE (dopisywanie gościa), a uprawnień
-- kolumnowych do zapisu tu nie ma. Bez tego strażnika zgodę dałoby się wpisać
-- wprost z przeglądarki, z pominięciem funkcji. NIE jest SECURITY DEFINER
-- celowo: dopiero wtedy `current_user` mówi, czy pisze klient, czy funkcja.
CREATE OR REPLACE FUNCTION pilnuj_zgody_sms()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.sms_zgoda_at := NULL;
    NEW.sms_zgoda_od := NULL;
  ELSIF NEW.guest_phone IS DISTINCT FROM OLD.guest_phone THEN
    -- Zgoda dotyczyła tamtego numeru, nie nowego.
    NEW.sms_zgoda_at := NULL;
    NEW.sms_zgoda_od := NULL;
  ELSE
    NEW.sms_zgoda_at := OLD.sms_zgoda_at;
    NEW.sms_zgoda_od := OLD.sms_zgoda_od;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pilnuj_zgody_sms ON event_participants;
CREATE TRIGGER trg_pilnuj_zgody_sms
  BEFORE INSERT OR UPDATE OF guest_phone, sms_zgoda_at, sms_zgoda_od ON event_participants
  FOR EACH ROW EXECUTE FUNCTION pilnuj_zgody_sms();

-- ---------------------------------------------------------------------------
-- 2. Tabele kanału — wszystkie bez polityk, przez API nieczytelne
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS konfiguracja_sms (
  klucz   TEXT PRIMARY KEY,
  wartosc TEXT NOT NULL
);
ALTER TABLE konfiguracja_sms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON konfiguracja_sms FROM anon, authenticated;

-- Skrót numeru, nie numer. Wypisanie działa dla WSZYSTKICH meczów: kto nie chce
-- SMS-ów z Bojo, nie ma wypisywać się przy każdym organizatorze osobno.
CREATE TABLE IF NOT EXISTS sms_wypisani (
  numer_skrot TEXT PRIMARY KEY,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE sms_wypisani ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sms_wypisani FROM anon, authenticated;

-- `ON DELETE SET NULL`, nie CASCADE: wiersz jest też podstawą limitów
-- i rozliczenia, więc skasowanie meczu nie może zwracać limitu.
CREATE TABLE IF NOT EXISTS sms_kolejka (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uczestnik_id UUID REFERENCES event_participants(id) ON DELETE SET NULL,
  event_id     UUID REFERENCES events(id) ON DELETE SET NULL,
  organizer_id UUID,
  rodzaj       TEXT NOT NULL CHECK (rodzaj IN ('mecz', 'oferta')),
  -- Rozstrzygany dopiero przy wysyłce: odwolanie, przywrocenie, zmiana, oferta.
  powod        TEXT,
  stan_przed   JSONB,
  numer_skrot  TEXT,
  -- `niepewne` = poszło do funkcji, wynik nie wrócił. Liczy się do limitów,
  -- bo mogło zostać wysłane i opłacone.
  status       TEXT NOT NULL DEFAULT 'czeka'
               CHECK (status IN ('czeka', 'wysylane', 'wyslane', 'niepewne', 'blad', 'pominiete')),
  wyslij_po    TIMESTAMPTZ NOT NULL DEFAULT now(),
  wyslano_at   TIMESTAMPTZ,
  czesci       INTEGER NOT NULL DEFAULT 1,
  dostawca_id  TEXT,
  blad         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE sms_kolejka ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sms_kolejka FROM anon, authenticated;

-- Jeden czekający SMS o meczu na osobę — na tym stoi łączenie serii poprawek.
CREATE UNIQUE INDEX IF NOT EXISTS sms_kolejka_jeden_czeka
  ON sms_kolejka (uczestnik_id) WHERE status = 'czeka' AND rodzaj = 'mecz';
CREATE INDEX IF NOT EXISTS sms_kolejka_status_idx ON sms_kolejka (status, wyslij_po);
CREATE INDEX IF NOT EXISTS sms_kolejka_wyslano_idx ON sms_kolejka (wyslano_at) WHERE wyslano_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS sms_kolejka_event_idx ON sms_kolejka (event_id);
CREATE INDEX IF NOT EXISTS sms_kolejka_uczestnik_idx ON sms_kolejka (uczestnik_id);

-- ---------------------------------------------------------------------------
-- 3. Drobne reguły
-- ---------------------------------------------------------------------------
-- Polski numer KOMÓRKOWY w postaci 48XXXXXXXXX albo NULL. Tylko Polska, bo
-- SMS za granicę kosztuje wielokrotnie więcej, a zapis gościa działa bez
-- logowania — czyli obcy numer wpisałby każdy, na nasz koszt.
CREATE OR REPLACE FUNCTION sms_numer(p_telefon TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE WHEN n ~ '^(45|50|51|53|57|60|66|69|72|73|78|79|88)[0-9]{7}$' THEN '48' || n END
    FROM (SELECT regexp_replace(
                   regexp_replace(coalesce(p_telefon, ''), '[[:space:]()+-]', '', 'g'),
                   '^(0048|48)(?=[0-9]{9}$)', '') AS n) s;
$$;

CREATE OR REPLACE FUNCTION sms_skrot(p_numer TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT encode(sha256(convert_to(p_numer, 'UTF8')), 'hex');
$$;

CREATE OR REPLACE FUNCTION sms_ustawienie(p_klucz TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT wartosc FROM konfiguracja_sms WHERE klucz = p_klucz;
$$;

CREATE OR REPLACE FUNCTION sms_limit_miesieczny()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce((SELECT CASE WHEN wartosc ~ '^[0-9]{1,6}$' THEN wartosc::int END
                     FROM konfiguracja_sms WHERE klucz = 'limit_miesieczny'), 200);
$$;

CREATE OR REPLACE FUNCTION sms_zuzyte_w_miesiacu()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(sum(czesci), 0)::int FROM sms_kolejka
   WHERE status IN ('wysylane', 'wyslane', 'niepewne')
     AND wyslano_at >= (date_trunc('month', teraz_pl()) AT TIME ZONE 'Europe/Warsaw');
$$;

-- Kiedy wysłać wiadomość o meczu. Trzy minuty na dokończenie poprawek; nocą
-- (22–7) czeka do 7:00, chyba że mecz jest rano — wtedy obudzić znaczy pomóc.
CREATE OR REPLACE FUNCTION sms_kiedy(p_poczatek TIMESTAMP)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_teraz TIMESTAMP := teraz_pl();
  v_rano  TIMESTAMP;
BEGIN
  IF extract(hour FROM v_teraz) BETWEEN 7 AND 21 THEN
    RETURN now() + interval '3 minutes';
  END IF;
  v_rano := date_trunc('day', v_teraz) + interval '7 hours'
            + CASE WHEN extract(hour FROM v_teraz) >= 22 THEN interval '1 day' ELSE interval '0' END;
  IF p_poczatek < v_rano + interval '5 hours' THEN
    RETURN now() + interval '3 minutes';
  END IF;
  RETURN now() + (v_rano - v_teraz);
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Co stoi na przeszkodzie — JEDNO miejsce z regułami i limitami
-- ---------------------------------------------------------------------------
-- NULL = można wysłać; tekst = powód, który trafia do dziennika.
CREATE OR REPLACE FUNCTION sms_przeszkoda(p_uczestnik UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tryb  TEXT := coalesce(sms_ustawienie('tryb'), 'wylaczony');
  v_w     RECORD;
  v_numer TEXT;
  v_skrot TEXT;
BEGIN
  IF v_tryb NOT IN ('test', 'wlaczony') THEN RETURN 'kanał wyłączony'; END IF;
  IF sms_ustawienie('url') IS NULL OR sms_ustawienie('sekret') IS NULL THEN
    RETURN 'brak konfiguracji';
  END IF;

  SELECT p.guest_phone, p.sms_zgoda_at, p.claimed_at, p.user_id, p.is_guest,
         p.event_id, e.organizer_id
    INTO v_w
    FROM event_participants p JOIN events e ON e.id = p.event_id
   WHERE p.id = p_uczestnik;
  IF NOT FOUND THEN RETURN 'wpis usunięty'; END IF;
  IF NOT v_w.is_guest OR v_w.user_id IS NOT NULL OR v_w.claimed_at IS NOT NULL THEN
    RETURN 'ma konto';
  END IF;
  IF v_w.sms_zgoda_at IS NULL THEN RETURN 'brak zgody'; END IF;

  v_numer := sms_numer(v_w.guest_phone);
  IF v_numer IS NULL THEN RETURN 'brak polskiego numeru komórkowego'; END IF;
  v_skrot := sms_skrot(v_numer);

  IF EXISTS (SELECT 1 FROM sms_wypisani WHERE numer_skrot = v_skrot) THEN
    RETURN 'numer wypisany';
  END IF;

  IF v_tryb = 'test' AND NOT EXISTS (
    SELECT 1 FROM unnest(string_to_array(coalesce(sms_ustawienie('numery_testowe'), ''), ',')) AS t(n)
     WHERE sms_numer(t.n) = v_numer
  ) THEN
    RETURN 'tryb testowy: numer spoza listy';
  END IF;

  IF (SELECT count(*) FROM sms_kolejka
       WHERE numer_skrot = v_skrot AND status IN ('wysylane', 'wyslane', 'niepewne')
         AND wyslano_at > now() - interval '24 hours') >= 3 THEN
    RETURN 'limit: 3 na numer na dobę';
  END IF;
  IF (SELECT count(*) FROM sms_kolejka
       WHERE numer_skrot = v_skrot AND event_id = v_w.event_id
         AND status IN ('wysylane', 'wyslane', 'niepewne')) >= 6 THEN
    RETURN 'limit: 6 na numer w meczu';
  END IF;
  IF (SELECT count(*) FROM sms_kolejka
       WHERE organizer_id = v_w.organizer_id AND status IN ('wysylane', 'wyslane', 'niepewne')
         AND wyslano_at > now() - interval '24 hours') >= 40 THEN
    RETURN 'limit: 40 na organizatora na dobę';
  END IF;
  IF sms_zuzyte_w_miesiacu() >= sms_limit_miesieczny() THEN
    RETURN 'limit miesięczny';
  END IF;

  RETURN NULL;
END;
$$;

-- Czy tej osobie należy się SMS. Gość z e-mailem dostaje go dopiero, gdy do
-- meczu zostało mniej niż 48 h (D-2); wcześniej mail wystarcza.
-- Oferta z rezerwy nie idzie nocą: gość z samym numerem jest wtedy pomijany
-- w kolejce, a zadanie `bojo-kolejka-rezerwy` (`143`) wróci do niego rano.
CREATE OR REPLACE FUNCTION sms_dojdzie(p_uczestnik UUID, p_rodzaj TEXT DEFAULT 'mecz',
                                       p_poczatek TIMESTAMP DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ma_email BOOLEAN;
  v_poczatek TIMESTAMP;
BEGIN
  IF p_rodzaj = 'oferta' AND NOT extract(hour FROM teraz_pl()) BETWEEN 7 AND 21 THEN
    RETURN false;
  END IF;
  SELECT p.guest_email IS NOT NULL, coalesce(p_poczatek, (e.event_date + e.event_time)::timestamp)
    INTO v_ma_email, v_poczatek
    FROM event_participants p JOIN events e ON e.id = p.event_id
   WHERE p.id = p_uczestnik;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_ma_email AND v_poczatek > teraz_pl() + interval '48 hours' THEN RETURN false; END IF;
  RETURN sms_przeszkoda(p_uczestnik) IS NULL;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Wysyłka jednego wiersza kolejki
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sms_stan_meczu(p_e events)
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'odwolany', p_e.status = 'cancelled',
    'start',    to_char((p_e.event_date + p_e.event_time)::timestamp, 'YYYY-MM-DD HH24:MI'),
    'miejsce',  coalesce(p_e.field_name, p_e.custom_location_name, ''));
$$;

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

  PERFORM net.http_post(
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
  );
EXCEPTION WHEN OTHERS THEN
  -- Zakres wyjątku cofnął zmianę statusu, więc wiersz czekałby bez końca.
  UPDATE sms_kolejka SET status = 'blad', blad = left('baza: ' || SQLERRM, 200) WHERE id = p_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Co trafia do kolejki
-- ---------------------------------------------------------------------------
-- Koszt świadomie nie liczy się jako zmiana warta SMS-a (mail o nim mówi).
CREATE OR REPLACE FUNCTION sms_o_zmianie_meczu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_przed JSONB := sms_stan_meczu(OLD);
  v_start TIMESTAMP := least((OLD.event_date + OLD.event_time)::timestamp,
                             (NEW.event_date + NEW.event_time)::timestamp);
BEGIN
  IF v_przed = sms_stan_meczu(NEW) THEN RETURN NEW; END IF;
  -- Poprawki w meczu odwołanym nikogo nie dotyczą. `stan_przed` czekającego
  -- wiersza i tak porówna się ze stanem w chwili wysyłki.
  IF NEW.status = 'cancelled' AND OLD.status = 'cancelled' THEN RETURN NEW; END IF;
  IF greatest((OLD.event_date + OLD.event_time)::timestamp,
              (NEW.event_date + NEW.event_time)::timestamp) <= teraz_pl() THEN RETURN NEW; END IF;

  INSERT INTO sms_kolejka (uczestnik_id, event_id, organizer_id, rodzaj, stan_przed, wyslij_po)
  SELECT p.id, NEW.id, NEW.organizer_id, 'mecz', v_przed, sms_kiedy(v_start)
    FROM event_participants p
   WHERE p.event_id = NEW.id AND p.is_guest AND p.sms_zgoda_at IS NOT NULL
     AND p.claimed_at IS NULL
     AND sms_dojdzie(p.id, 'mecz', v_start)
  ON CONFLICT (uczestnik_id) WHERE status = 'czeka' AND rodzaj = 'mecz'
  -- `stan_przed` ZOSTAJE pierwszy: to jest to, o czym gość wie.
  DO UPDATE SET wyslij_po = EXCLUDED.wyslij_po;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sms_o_zmianie_meczu ON events;
CREATE TRIGGER trg_sms_o_zmianie_meczu
  AFTER UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION sms_o_zmianie_meczu();

-- „Odwołaj" i zaraz „Usuń": po skasowaniu nie ma już ani numeru, ani meczu,
-- więc czekające odwołanie musi wyjść teraz.
CREATE OR REPLACE FUNCTION sms_przed_kasowaniem_meczu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF OLD.status = 'cancelled' THEN
    FOR v_id IN SELECT id FROM sms_kolejka
                 WHERE event_id = OLD.id AND status = 'czeka' AND rodzaj = 'mecz' LOOP
      PERFORM wyslij_sms_z_kolejki(v_id);
    END LOOP;
  END IF;
  RETURN OLD;
EXCEPTION WHEN OTHERS THEN
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_sms_przed_kasowaniem_meczu ON events;
CREATE TRIGGER trg_sms_przed_kasowaniem_meczu
  BEFORE DELETE ON events
  FOR EACH ROW EXECUTE FUNCTION sms_przed_kasowaniem_meczu();

-- Oferta idzie od razu: zegar na jej przyjęcie już biegnie.
CREATE OR REPLACE FUNCTION wyslij_sms_oferty(p_uczestnik UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF NOT sms_dojdzie(p_uczestnik, 'oferta') THEN RETURN; END IF;
  INSERT INTO sms_kolejka (uczestnik_id, event_id, organizer_id, rodzaj)
  SELECT p.id, e.id, e.organizer_id, 'oferta'
    FROM event_participants p JOIN events e ON e.id = p.event_id
   WHERE p.id = p_uczestnik
  RETURNING id INTO v_id;
  PERFORM wyslij_sms_z_kolejki(v_id);
EXCEPTION WHEN OTHERS THEN
  RETURN;
END;
$$;

-- Ciało z `137`. Dwie zmiany: do kolejki rezerwowej wchodzi też gość z samym
-- numerem (tylko gdy SMS NAPRAWDĘ do niego wyjdzie — oferta, o której nikt się
-- nie dowie, zablokowałaby kolejkę), a obok maila idzie SMS.
CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_minutes smallint; v_started boolean; v_title text; v_sport text;
  v_gk_enabled boolean;
  v_czas text;
  v_next_id uuid; v_next_user uuid;
BEGIN
  SELECT reserve_claim_minutes, goalkeepers_enabled,
         (event_date + event_time)::timestamp <= teraz_pl() OR status = 'cancelled',
         coalesce(title, sport), sport
    INTO v_minutes, v_gk_enabled, v_started, v_title, v_sport
    FROM events WHERE id = p_event_id;

  IF v_minutes IS NULL OR v_started THEN RETURN; END IF;

  v_czas := CASE
    WHEN v_minutes < 60 THEN v_minutes || ' min.'
    WHEN v_minutes % 60 = 0 THEN (v_minutes / 60) || ' godz.'
    ELSE (v_minutes / 60) || ' godz. ' || (v_minutes % 60) || ' min.'
  END;

  WITH wygasle AS (
    UPDATE event_participants
       SET oferta_wygasla_at = now(), claim_offered_at = NULL
     WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL
       AND claim_offered_at + (v_minutes || ' minutes')::interval <= now()
    RETURNING user_id
  )
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT user_id, 'oferta_wygasla', v_title,
         'Czas na przyjęcie miejsca minął, więc poszło do kolejnej osoby. '
         || 'Zostajesz na liście rezerwowej, na jej końcu — przy następnym '
         || 'zwolnionym miejscu dostaniesz kolejną ofertę.',
         p_event_id
    FROM wygasle WHERE user_id IS NOT NULL;

  IF NOT czy_na_rezerwe(p_event_id, false) THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND (user_id IS NOT NULL OR guest_email IS NOT NULL
            OR (guest_phone IS NOT NULL AND sms_dojdzie(id, 'oferta')))
       AND is_goalkeeper = false
     ORDER BY (oferta_wygasla_at IS NOT NULL), oferta_wygasla_at, zapisano_at
     LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      IF v_next_user IS NOT NULL THEN
        INSERT INTO notifications (user_id, type, title, body, event_id)
        VALUES (v_next_user, 'reserve_claim_offered', v_title,
                'Zwolniło się miejsce. Masz ' || v_czas || ' na przyjęcie.', p_event_id);
      ELSE
        PERFORM wyslij_mail_do_goscia(v_next_id, 'oferta');
        PERFORM wyslij_sms_oferty(v_next_id);
      END IF;
    END IF;
  END IF;

  IF czy_na_rezerwe(p_event_id, true) IS FALSE THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND (user_id IS NOT NULL OR guest_email IS NOT NULL
            OR (guest_phone IS NOT NULL AND sms_dojdzie(id, 'oferta')))
       AND is_goalkeeper = true
     ORDER BY (oferta_wygasla_at IS NOT NULL), oferta_wygasla_at, zapisano_at
     LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      IF v_next_user IS NOT NULL THEN
        INSERT INTO notifications (user_id, type, title, body, event_id)
        VALUES (v_next_user, 'reserve_claim_offered', v_title,
                'Zwolniło się miejsce dla bramkarza. Masz ' || v_czas || ' na przyjęcie.', p_event_id);
      ELSE
        PERFORM wyslij_mail_do_goscia(v_next_id, 'oferta');
        PERFORM wyslij_sms_oferty(v_next_id);
      END IF;
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Zadanie co minutę
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION obsluz_sms()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id  UUID;
  v_ile INTEGER := 0;
BEGIN
  -- Dwa przebiegi naraz przeszłyby limity obok siebie.
  IF NOT pg_try_advisory_xact_lock(hashtext('bojo-sms')) THEN RETURN 0; END IF;

  UPDATE sms_kolejka SET status = 'niepewne', blad = 'brak odpowiedzi funkcji wyslij-sms'
   WHERE status = 'wysylane' AND wyslano_at < now() - interval '10 minutes';

  FOR v_id IN SELECT id FROM sms_kolejka
               WHERE status = 'czeka' AND wyslij_po <= now()
               ORDER BY wyslij_po LIMIT 50 LOOP
    PERFORM wyslij_sms_z_kolejki(v_id);
    v_ile := v_ile + 1;
  END LOOP;

  -- Ostrzeżenie przy 80% limitu, raz w miesiącu, tam gdzie administrator i tak
  -- zagląda (/admin/bledy).
  IF v_ile > 0 AND sms_zuzyte_w_miesiacu() >= 0.8 * sms_limit_miesieczny() THEN
    INSERT INTO zgloszenia_bledow (rodzaj, odcisk, opis, adres)
    VALUES ('awaria', 'sms-limit-' || to_char(teraz_pl(), 'YYYY-MM'),
            'SMS: zużyte ponad 80% limitu miesięcznego. Po wyczerpaniu goście przestaną dostawać SMS-y.',
            '/admin/sms')
    ON CONFLICT (odcisk) WHERE odcisk IS NOT NULL DO NOTHING;
  END IF;

  RETURN v_ile;
END;
$$;

DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('bojo-sms') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'bojo-sms');
    PERFORM cron.schedule('bojo-sms', '* * * * *', 'SELECT obsluz_sms()');
  ELSE
    RAISE NOTICE 'pg_cron niedostępny — obsluz_sms() trzeba wołać ręcznie';
  END IF;
END
$cron$;

-- ---------------------------------------------------------------------------
-- 8. Wejścia z aplikacji
-- ---------------------------------------------------------------------------
-- Czy pokazać pola SMS. W trybie testowym tylko administratorowi.
CREATE OR REPLACE FUNCTION sms_dostepne()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE coalesce(sms_ustawienie('tryb'), 'wylaczony')
           WHEN 'wlaczony' THEN true
           WHEN 'test' THEN czy_admin()
           ELSE false END;
$$;

-- To samo dla meczu: w trybie testowym działa tylko u organizatora-administratora.
CREATE OR REPLACE FUNCTION sms_dla_meczu(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE coalesce(sms_ustawienie('tryb'), 'wylaczony')
           WHEN 'wlaczony' THEN true
           WHEN 'test' THEN EXISTS (
             SELECT 1 FROM events e JOIN profiles p ON p.id = e.organizer_id
              WHERE e.id = p_event_id AND p.is_admin)
           ELSE false END;
$$;

CREATE OR REPLACE FUNCTION sms_wpisu(p_token UUID)
RETURNS TABLE (dostepne BOOLEAN, ma_numer BOOLEAN, ma_zgode BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT sms_dla_meczu(p.event_id), p.guest_phone IS NOT NULL, p.sms_zgoda_at IS NOT NULL
    FROM event_participants p
   WHERE p.claim_token = p_token AND p.is_guest AND p.user_id IS NULL AND p.claimed_at IS NULL;
$$;

-- Wspólny zapis dla obu dróg. Zwraca 'ok', 'wypisany' albo 'odmowa'.
CREATE OR REPLACE FUNCTION zapisz_zgode_sms(p_uczestnik UUID, p_telefon TEXT, p_od TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_numer TEXT := sms_numer(p_telefon);
  v_id    UUID;
BEGIN
  IF v_numer IS NULL THEN
    RAISE EXCEPTION 'Podaj polski numer komórkowy (9 cyfr)';
  END IF;
  IF EXISTS (SELECT 1 FROM sms_wypisani WHERE numer_skrot = sms_skrot(v_numer)) THEN
    RETURN 'wypisany';
  END IF;

  -- Jak przy adresie (`168`): numer ustawia się raz. Link, który wyciekł, nie
  -- może przekierować istniejącego kanału. Ten sam numer wolno „dopowiedzieć"
  -- zgodą — tak robi mecz z „Wymagaj numeru telefonu".
  UPDATE event_participants p
     SET guest_phone = '+' || v_numer, sms_zgoda_at = now(), sms_zgoda_od = p_od
    FROM events e
   WHERE p.id = p_uczestnik AND e.id = p.event_id
     AND p.is_guest AND p.user_id IS NULL AND p.claimed_at IS NULL
     AND p.sms_zgoda_at IS NULL
     AND (nullif(btrim(p.guest_phone), '') IS NULL OR sms_numer(p.guest_phone) = v_numer)
     AND e.status <> 'cancelled'
     AND (e.event_date + e.event_time) > teraz_pl()
     AND sms_dla_meczu(e.id)
  RETURNING p.id INTO v_id;
  RETURN CASE WHEN v_id IS NULL THEN 'odmowa' ELSE 'ok' END;
END;
$$;

CREATE OR REPLACE FUNCTION ustaw_telefon_goscia(p_token UUID, p_telefon TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
BEGIN
  SELECT id INTO v_id FROM event_participants WHERE claim_token = p_token;
  IF v_id IS NULL THEN RETURN 'odmowa'; END IF;
  RETURN zapisz_zgode_sms(v_id, p_telefon, 'gosc');
END;
$$;

CREATE OR REPLACE FUNCTION ustaw_sms_goscia(p_uczestnik UUID, p_telefon TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM event_participants p JOIN events e ON e.id = p.event_id
     WHERE p.id = p_uczestnik
       AND (e.organizer_id = auth.uid() OR p.added_by = auth.uid() OR can_manage_squad(p.event_id))
  ) THEN
    RETURN 'odmowa';
  END IF;
  RETURN zapisz_zgode_sms(p_uczestnik, p_telefon, 'organizator');
END;
$$;

CREATE OR REPLACE FUNCTION wypisz_z_sms(p_token UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_numer TEXT;
BEGIN
  SELECT sms_numer(guest_phone) INTO v_numer
    FROM event_participants WHERE claim_token = p_token AND sms_zgoda_at IS NOT NULL;
  IF v_numer IS NULL THEN RETURN false; END IF;
  INSERT INTO sms_wypisani (numer_skrot) VALUES (sms_skrot(v_numer)) ON CONFLICT DO NOTHING;
  UPDATE event_participants SET sms_zgoda_at = NULL, sms_zgoda_od = NULL
   WHERE sms_zgoda_at IS NOT NULL AND sms_numer(guest_phone) = v_numer;
  RETURN true;
END;
$$;

-- Którzy goście dostaną SMS o zmianie. Dla okna „Odwołać mecz?".
CREATE OR REPLACE FUNCTION goscie_z_sms(p_event_id UUID)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id FROM event_participants p JOIN events e ON e.id = p.event_id
   WHERE p.event_id = p_event_id AND p.sms_zgoda_at IS NOT NULL
     AND (e.organizer_id = auth.uid() OR can_manage_squad(p_event_id))
     AND sms_dojdzie(p.id);
$$;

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
-- 9. Uprawnienia: domyślnie nic, jawnie tylko wejścia
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION sms_numer(TEXT), sms_skrot(TEXT), sms_ustawienie(TEXT), sms_limit_miesieczny(),
  sms_zuzyte_w_miesiacu(), sms_kiedy(TIMESTAMP), sms_przeszkoda(UUID), sms_dojdzie(UUID, TEXT, TIMESTAMP),
  sms_stan_meczu(events), wyslij_sms_z_kolejki(UUID), wyslij_sms_oferty(UUID), obsluz_sms(),
  sms_dla_meczu(UUID), zapisz_zgode_sms(UUID, TEXT, TEXT), sms_dostepne(), sms_wpisu(UUID),
  ustaw_telefon_goscia(UUID, TEXT), ustaw_sms_goscia(UUID, TEXT), wypisz_z_sms(UUID),
  goscie_z_sms(UUID), stan_sms()
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION sms_dostepne(), sms_dla_meczu(UUID), sms_wpisu(UUID), ustaw_telefon_goscia(UUID, TEXT),
  wypisz_z_sms(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION ustaw_sms_goscia(UUID, TEXT), goscie_z_sms(UUID), stan_sms() TO authenticated;

-- Funkcja brzegowa `wyslij-sms` odpisuje wynik rolą serwisową.
GRANT SELECT, UPDATE ON sms_kolejka TO service_role;
