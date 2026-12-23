-- Testy SMS-ów do gościa bez konta (migracja `223`) — uruchamiane przez
-- `scripts/baza-testowa.sh`, a więc też w CI.
--
-- PO CO OSOBNY PLIK. Tu decyduje się, KTO dostanie wiadomość, za którą płacimy,
-- i czy nie dostanie nieaktualnej. Nie widzi tego ani `tsc`, ani Vitest, ani
-- Playwright: wszystko dzieje się w wyzwalaczach i w zadaniu `pg_cron`.
--
-- CAŁOŚĆ W TRANSAKCJI Z ROLLBACK. Test podmienia `teraz_pl()`, żeby sprawdzić
-- noc, i `net.http_post`, żeby nic nie wyszło w świat — jedno i drugie nie może
-- przeciec do plików, które lecą po nim.

\set ON_ERROR_STOP on
\o /dev/null
BEGIN;

CREATE OR REPLACE FUNCTION _s_oczekuj(opis TEXT, otrzymane TEXT, oczekiwane TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF otrzymane IS DISTINCT FROM oczekiwane THEN
    RAISE EXCEPTION 'SMS: % — oczekiwano %, jest %', opis, oczekiwane, otrzymane;
  END IF;
  RAISE NOTICE '  ✓ %', opis;
END $$;
GRANT EXECUTE ON FUNCTION _s_oczekuj(TEXT, TEXT, TEXT) TO anon, authenticated;

CREATE SCHEMA IF NOT EXISTS net;
CREATE TABLE IF NOT EXISTS net._wyslane (id BIGSERIAL PRIMARY KEY, url TEXT, body JSONB);
CREATE OR REPLACE FUNCTION net.http_post(url TEXT, body JSONB DEFAULT '{}'::jsonb,
                                         params JSONB DEFAULT '{}'::jsonb,
                                         headers JSONB DEFAULT '{}'::jsonb,
                                         timeout_milliseconds INT DEFAULT 5000)
RETURNS BIGINT LANGUAGE plpgsql AS $net$
BEGIN
  INSERT INTO net._wyslane (url, body) VALUES (url, body);
  RETURN 1;
END $net$;

-- Zegar testu: dziś o 12:00 (środek dnia), przestawiany przez `_zegar`.
CREATE TABLE _zegar (t TIMESTAMP);
INSERT INTO _zegar VALUES (date_trunc('day', now() AT TIME ZONE 'Europe/Warsaw') + interval '12 hours');
GRANT SELECT ON _zegar TO anon, authenticated;
CREATE OR REPLACE FUNCTION teraz_pl() RETURNS timestamp LANGUAGE sql STABLE AS $$ SELECT t FROM public._zegar $$;

-- Ile żądań do `wyslij-sms` z danym powodem poszło na dany numer.
CREATE FUNCTION _ile(p_powod TEXT, p_numer TEXT) RETURNS TEXT LANGUAGE sql AS $$
  SELECT count(*)::text FROM net._wyslane
   WHERE url LIKE '%wyslij-sms' AND body->>'powod' = p_powod AND body->>'numer' = '48' || p_numer $$;
-- Trzy minuty minęły.
CREATE FUNCTION _minelo() RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  UPDATE sms_kolejka SET wyslij_po = now() WHERE status = 'czeka';
  PERFORM obsluz_sms();
END $$;

\set S_ORG  '''5e5e5e5e-0000-4000-8000-0000000000c1'''
\set S_OBCY '''5e5e5e5e-0000-4000-8000-0000000000c2'''
\set S_M    '''5f5f5f5f-0000-4000-8000-0000000000c1'''
\set S_M2   '''5f5f5f5f-0000-4000-8000-0000000000c2'''
\set S_M3   '''5f5f5f5f-0000-4000-8000-0000000000c3'''

INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  (:S_ORG::uuid, 'sms-org@example.com', now()), (:S_OBCY::uuid, 'sms-obcy@example.com', now());
INSERT INTO profiles (id) VALUES (:S_ORG::uuid), (:S_OBCY::uuid) ON CONFLICT (id) DO NOTHING;

INSERT INTO events (id, organizer_id, organizer_name, sport, field_name, event_date, event_time,
                    max_players, visibility, title, reserve_claim_minutes) VALUES
  (:S_M::uuid,  :S_ORG::uuid, 'Org', 'piłka nożna', 'Orlik', (teraz_pl() + interval '5 days')::date, '18:00', 10, 'public', 'Mecz za 5 dni', 180),
  (:S_M2::uuid, :S_ORG::uuid, 'Org', 'piłka nożna', 'Orlik', (teraz_pl() + interval '1 day')::date,  '18:00', 10, 'public', 'Mecz jutro', 180),
  (:S_M3::uuid, :S_ORG::uuid, 'Org', 'piłka nożna', 'Orlik', (teraz_pl() + interval '1 day')::date,  '10:00', 10, 'public', 'Mecz jutro rano', 180);

INSERT INTO event_participants (id, event_id, name, is_guest, guest_email, added_by) VALUES
  ('5a5a5a5a-0000-4000-8000-0000000000c1', :S_M::uuid, 'Sam numer', true, NULL, :S_ORG::uuid),
  ('5a5a5a5a-0000-4000-8000-0000000000c2', :S_M::uuid, 'Numer i mail', true, 'sms-a@example.com', NULL),
  ('5a5a5a5a-0000-4000-8000-0000000000c3', :S_M::uuid, 'Numer bez zgody', true, NULL, NULL),
  ('5a5a5a5a-0000-4000-8000-0000000000c4', :S_M2::uuid, 'Numer i mail jutro', true, 'sms-b@example.com', NULL),
  ('5a5a5a5a-0000-4000-8000-0000000000c5', :S_M3::uuid, 'Rano', true, NULL, NULL);
UPDATE event_participants SET guest_phone = '+48501000003' WHERE id = '5a5a5a5a-0000-4000-8000-0000000000c3';

\o
\echo ''
\echo '── SMS do gościa bez konta (migracja 223)'
\o /dev/null

-- ---- Numery ---------------------------------------------------------------
SELECT _s_oczekuj('numer: polski komórkowy w każdym zapisie daje jedną postać',
  (SELECT string_agg(DISTINCT sms_numer(n), ',') FROM unnest(ARRAY['501 234 567', '+48 501-234-567', '0048501234567', '48501234567']) n), '48501234567');
SELECT _s_oczekuj('numer: stacjonarny, zagraniczny i śmieci odpadają',
  (SELECT count(sms_numer(n))::text FROM unnest(ARRAY['618123456', '+4915112345678', 'abc', '', NULL]) n), '0');

-- ---- Kanał wyłączony = cisza ----------------------------------------------
SELECT _s_oczekuj('kanał wyłączony: zgody nie da się zapisać',
  ustaw_telefon_goscia((SELECT claim_token FROM event_participants WHERE id = '5a5a5a5a-0000-4000-8000-0000000000c1'), '501000001'), 'odmowa');

-- ---- Tryb testowy ---------------------------------------------------------
INSERT INTO konfiguracja_sms VALUES ('url', 'http://atrapa.test/wyslij-sms'), ('sekret', 'atrapa'),
  ('tryb', 'test'), ('numery_testowe', '501 000 001, +48501000099');
SELECT _s_oczekuj('tryb testowy: mecz zwykłego organizatora nie widzi SMS-ów', sms_dla_meczu(:S_M::uuid)::text, 'false');
UPDATE profiles SET is_admin = true WHERE id = :S_ORG::uuid;
SELECT _s_oczekuj('tryb testowy: mecz administratora widzi', sms_dla_meczu(:S_M::uuid)::text, 'true');

-- ---- Zgoda ----------------------------------------------------------------
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :S_OBCY, false);
SELECT _s_oczekuj('obcy nie dopisze numeru do cudzego gościa',
  ustaw_sms_goscia('5a5a5a5a-0000-4000-8000-0000000000c1', '501000001'), 'odmowa');
SELECT _s_oczekuj('obcy nie dowie się, kto dostanie SMS', (SELECT count(*)::text FROM goscie_z_sms(:S_M::uuid)), '0');
SELECT set_config('request.jwt.claim.sub', :S_ORG, false);
SELECT _s_oczekuj('organizator dopisuje numer gościa',
  ustaw_sms_goscia('5a5a5a5a-0000-4000-8000-0000000000c1', '501000001'), 'ok');
SELECT _s_oczekuj('organizator widzi, kto dostanie SMS', (SELECT count(*)::text FROM goscie_z_sms(:S_M::uuid)), '1');
-- Z pominięciem funkcji, wprost z przeglądarki.
INSERT INTO event_participants (id, event_id, name, is_guest, added_by, guest_phone, sms_zgoda_at, sms_zgoda_od)
VALUES ('5a5a5a5a-0000-4000-8000-0000000000c9', :S_M::uuid, 'Podrobiona zgoda', true, :S_ORG::uuid, '+48501000009', now(), 'gosc');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _s_oczekuj('zgody nie da się wpisać z pominięciem funkcji',
  (SELECT (sms_zgoda_at IS NULL)::text FROM event_participants WHERE id = '5a5a5a5a-0000-4000-8000-0000000000c9'), 'true');

UPDATE konfiguracja_sms SET wartosc = 'wlaczony' WHERE klucz = 'tryb';
SET ROLE anon;
SELECT _s_oczekuj('kanał włączony: pola widzi każdy', sms_dostepne()::text, 'true');
RESET ROLE;
SELECT _s_oczekuj('gość sam zostawia numer pod swoim linkiem',
  ustaw_telefon_goscia((SELECT claim_token FROM event_participants WHERE id = '5a5a5a5a-0000-4000-8000-0000000000c2'), '501000002'), 'ok');
SELECT _s_oczekuj('numeru nie da się podmienić linkiem, który wyciekł',
  ustaw_telefon_goscia((SELECT claim_token FROM event_participants WHERE id = '5a5a5a5a-0000-4000-8000-0000000000c2'), '501000077'), 'odmowa');
SELECT ustaw_telefon_goscia((SELECT claim_token FROM event_participants WHERE id = '5a5a5a5a-0000-4000-8000-0000000000c4'), '501000004');
SELECT ustaw_telefon_goscia((SELECT claim_token FROM event_participants WHERE id = '5a5a5a5a-0000-4000-8000-0000000000c5'), '501000005');

-- ---- Zmiana: seria poprawek = jeden SMS z ostatnią godziną ----------------
UPDATE events SET event_time = '19:00' WHERE id = :S_M::uuid;
SELECT obsluz_sms();
SELECT _s_oczekuj('przed upływem 3 minut nic nie wychodzi', _ile('zmiana', '501000001'), '0');
UPDATE events SET event_time = '20:30' WHERE id = :S_M::uuid;
SELECT _minelo();
SELECT _s_oczekuj('dwie zmiany godziny dają JEDEN SMS', _ile('zmiana', '501000001'), '1');
SELECT _s_oczekuj('…z ostatnią godziną',
  (SELECT body->>'godzina' FROM net._wyslane WHERE body->>'numer' = '48501000001' ORDER BY id DESC LIMIT 1), '20:30');
SELECT _s_oczekuj('pierwszy SMS do dopisanego mówi, że numer podał organizator',
  (SELECT body->>'od_organizatora' FROM net._wyslane WHERE body->>'numer' = '48501000001' ORDER BY id DESC LIMIT 1), 'true');
SELECT _s_oczekuj('gość z mailem, mecz za 5 dni: wystarcza mail', _ile('zmiana', '501000002'), '0');
SELECT _s_oczekuj('numer bez zgody na SMS milczy', _ile('zmiana', '501000003'), '0');

UPDATE events SET cost_grosz = 1500, description = 'x' WHERE id = :S_M::uuid;
SELECT _s_oczekuj('zmiana samego kosztu nie wysyła SMS-a',
  (SELECT count(*)::text FROM sms_kolejka WHERE status = 'czeka'), '0');

UPDATE events SET field_name = 'Hala' WHERE id = :S_M2::uuid;
SELECT _minelo();
SELECT _s_oczekuj('gość z mailem, mecz jutro: SMS też', _ile('zmiana', '501000004'), '1');

-- ---- Odwołanie i przywrócenie ---------------------------------------------
UPDATE events SET status = 'cancelled' WHERE id = :S_M::uuid;
UPDATE events SET status = 'active' WHERE id = :S_M::uuid;
SELECT _minelo();
SELECT _s_oczekuj('odwołaj i zaraz przywróć: zero SMS-ów',
  _ile('odwolanie', '501000001') || _ile('przywrocenie', '501000001'), '00');
UPDATE events SET status = 'cancelled' WHERE id = :S_M::uuid;
SELECT _minelo();
SELECT _s_oczekuj('odwołanie dochodzi', _ile('odwolanie', '501000001'), '1');
SELECT _s_oczekuj('drugi SMS nie powtarza, skąd mamy numer',
  (SELECT body->>'od_organizatora' FROM net._wyslane WHERE body->>'numer' = '48501000001' ORDER BY id DESC LIMIT 1), 'false');
UPDATE events SET status = 'active' WHERE id = :S_M::uuid;
SELECT _minelo();
SELECT _s_oczekuj('przywrócenie po wysłanym odwołaniu dochodzi', _ile('przywrocenie', '501000001'), '1');

-- ---- Limit na numer: to był trzeci SMS w dobie ----------------------------
UPDATE events SET status = 'cancelled' WHERE id = :S_M::uuid;
SELECT _minelo();
SELECT _s_oczekuj('czwarty SMS na ten sam numer w dobie nie wychodzi', _ile('odwolanie', '501000001'), '1');

-- ---- Odwołaj i usuń -------------------------------------------------------
UPDATE sms_kolejka SET wyslano_at = now() - interval '3 days';
UPDATE events SET status = 'cancelled' WHERE id = :S_M2::uuid;
DELETE FROM events WHERE id = :S_M2::uuid;
SELECT _s_oczekuj('odwołany i od razu usunięty mecz zdąży wysłać SMS', _ile('odwolanie', '501000004'), '1');
SELECT _s_oczekuj('ślad zostaje po skasowaniu meczu (podstawa limitu)',
  (SELECT count(*)::text FROM sms_kolejka WHERE event_id IS NULL AND status = 'wysylane'), '2');

-- ---- Noc ------------------------------------------------------------------
UPDATE _zegar SET t = date_trunc('day', t) + interval '23 hours';
SELECT _s_oczekuj('noc, mecz po południu: czekamy do 7:00',
  (sms_kiedy((date_trunc('day', teraz_pl()) + interval '42 hours')) - now())::text, '08:00:00');
SELECT _s_oczekuj('noc, mecz rano: wysyłamy od razu',
  (sms_kiedy((date_trunc('day', teraz_pl()) + interval '34 hours')) - now())::text, '00:03:00');
UPDATE events SET status = 'cancelled' WHERE id = :S_M3::uuid;
SELECT _minelo();
SELECT _s_oczekuj('odwołanie porannego meczu dochodzi nocą', _ile('odwolanie', '501000005'), '1');

-- ---- Oferta z rezerwy -----------------------------------------------------
UPDATE _zegar SET t = date_trunc('day', t) + interval '12 hours';
\set S_M4 '''5f5f5f5f-0000-4000-8000-0000000000c4'''
INSERT INTO events (id, organizer_id, organizer_name, sport, field_name, event_date, event_time,
                    max_players, visibility, title, reserve_claim_minutes)
VALUES (:S_M4::uuid, :S_ORG::uuid, 'Org', 'piłka nożna', 'Orlik', (teraz_pl() + interval '4 days')::date, '18:00', 2, 'public', 'Mecz z rezerwą', 180);
INSERT INTO event_participants (id, event_id, name, is_guest, is_reserve, zapisano_at) VALUES
  ('5a5a5a5a-0000-4000-8000-0000000000d1', :S_M4::uuid, 'Rezerwowy bez niczego', true, true, now() - interval '3 hours'),
  ('5a5a5a5a-0000-4000-8000-0000000000d2', :S_M4::uuid, 'Rezerwowy z numerem', true, true, now() - interval '2 hours');
SELECT ustaw_telefon_goscia((SELECT claim_token FROM event_participants WHERE id = '5a5a5a5a-0000-4000-8000-0000000000d2'), '501000006');

UPDATE konfiguracja_sms SET wartosc = 'wylaczony' WHERE klucz = 'tryb';
SELECT sync_reserve_claim(:S_M4::uuid);
SELECT _s_oczekuj('kanał wyłączony: oferta nie grzęźnie na gościu z samym numerem',
  (SELECT count(claim_offered_at)::text FROM event_participants WHERE event_id = :S_M4::uuid), '0');
UPDATE konfiguracja_sms SET wartosc = 'wlaczony' WHERE klucz = 'tryb';
UPDATE _zegar SET t = date_trunc('day', t) + interval '23 hours';
SELECT sync_reserve_claim(:S_M4::uuid);
SELECT _s_oczekuj('nocą oferta nie idzie do gościa z samym numerem',
  (SELECT count(claim_offered_at)::text FROM event_participants WHERE event_id = :S_M4::uuid), '0');
UPDATE _zegar SET t = date_trunc('day', t) + interval '12 hours';
SELECT sync_reserve_claim(:S_M4::uuid);
SELECT _s_oczekuj('w dzień oferta dochodzi SMS-em, od razu', _ile('oferta', '501000006'), '1');
SELECT _s_oczekuj('oferta niesie termin odpowiedzi',
  (SELECT (body->>'oferta_do' IS NOT NULL)::text FROM net._wyslane WHERE body->>'powod' = 'oferta' AND body->>'numer' = '48501000006'), 'true');

-- ---- Wypisanie ------------------------------------------------------------
SELECT _s_oczekuj('gość wyłącza SMS-y',
  wypisz_z_sms((SELECT claim_token FROM event_participants WHERE id = '5a5a5a5a-0000-4000-8000-0000000000d2'))::text, 'true');
SELECT _s_oczekuj('wypisanego numeru nie włączy ponownie organizator',
  zapisz_zgode_sms('5a5a5a5a-0000-4000-8000-0000000000d1', '501000006', 'organizator'), 'wypisany');

-- ---- Limit miesięczny ------------------------------------------------------
SELECT zapisz_zgode_sms('5a5a5a5a-0000-4000-8000-0000000000d1', '501000008', 'gosc');
INSERT INTO konfiguracja_sms VALUES ('limit_miesieczny', '1');
UPDATE sms_kolejka SET wyslano_at = now() WHERE wyslano_at IS NOT NULL;
UPDATE events SET event_time = '17:00' WHERE id = :S_M4::uuid;
SELECT _minelo();
SELECT _s_oczekuj('po wyczerpaniu limitu miesięcznego nic nie wychodzi', _ile('zmiana', '501000008'), '0');
UPDATE konfiguracja_sms SET wartosc = '500' WHERE klucz = 'limit_miesieczny';
UPDATE events SET event_time = '16:00' WHERE id = :S_M4::uuid;
SELECT _minelo();
SELECT _s_oczekuj('po podniesieniu limitu wychodzi', _ile('zmiana', '501000008'), '1');

-- ---- Granica dostępu ------------------------------------------------------
SELECT _s_oczekuj('żadna tabela SMS nie jest dostępna przez API',
  (SELECT count(*)::text FROM unnest(ARRAY['konfiguracja_sms', 'sms_kolejka', 'sms_wypisani']) t,
          unnest(ARRAY['anon', 'authenticated']) r, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) u
    WHERE has_table_privilege(r, t, u)), '0');
SELECT _s_oczekuj('zgody na SMS nie da się odczytać przez API',
  (has_column_privilege('anon', 'event_participants', 'sms_zgoda_at', 'SELECT')
   OR has_column_privilege('authenticated', 'event_participants', 'sms_zgoda_at', 'SELECT'))::text, 'false');
SELECT _s_oczekuj('funkcje wewnętrzne nie są do wywołania z przeglądarki',
  (SELECT count(*)::text FROM pg_proc p, unnest(ARRAY['anon', 'authenticated']) r
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('obsluz_sms', 'wyslij_sms_z_kolejki', 'wyslij_sms_oferty', 'zapisz_zgode_sms', 'sms_ustawienie', 'sms_przeszkoda')
      AND has_function_privilege(r, p.oid, 'EXECUTE')), '0');

ROLLBACK;
\o
