-- Testy kodu potwierdzającego numer (migracja `236`), uruchamiane przez
-- `scripts/baza-testowa.sh`. Pilnują dwóch rzeczy naraz: że wymogu nie da się
-- obejść i że awaria bramki ani tryb testowy nie zamykają zapisów innym.
-- Całość w transakcji z ROLLBACK: podmienia `net.http_post`.

\set ON_ERROR_STOP on
\o /dev/null
BEGIN;

CREATE OR REPLACE FUNCTION _k(opis TEXT, otrzymane TEXT, oczekiwane TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF otrzymane IS DISTINCT FROM oczekiwane THEN
    RAISE EXCEPTION 'KOD: % — oczekiwano %, jest %', opis, oczekiwane, otrzymane;
  END IF;
  RAISE NOTICE '  ✓ %', opis;
END $$;
CREATE OR REPLACE FUNCTION _k_pada(opis TEXT, zapytanie TEXT, fragment TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE zapytanie;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%' || fragment || '%' THEN RAISE EXCEPTION 'KOD: % — inny błąd: %', opis, SQLERRM; END IF;
    RAISE NOTICE '  ✓ %', opis;
    RETURN;
  END;
  RAISE EXCEPTION 'KOD: % — przeszło, a miało paść', opis;
END $$;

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

-- Ostatni kod, który „przyszedł" na numer. Człowiek czyta go z telefonu.
CREATE FUNCTION _kod(p_numer TEXT) RETURNS TEXT LANGUAGE sql SECURITY DEFINER AS $$
  SELECT body->>'kod' FROM net._wyslane WHERE body->>'numer' = '48' || p_numer ORDER BY id DESC LIMIT 1 $$;
CREATE FUNCTION _ile_kodow() RETURNS TEXT LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*)::text FROM net._wyslane WHERE body->>'powod' = 'kod' $$;
-- Minęło tyle czasu od wszystkich kodów.
CREATE FUNCTION _postarz(p INTERVAL) RETURNS VOID LANGUAGE sql SECURITY DEFINER AS $$
  UPDATE kody_telefonu SET created_at = created_at - p;
  UPDATE sms_kolejka SET created_at = created_at - p, wyslano_at = wyslano_at - p WHERE rodzaj = 'kod' $$;
CREATE FUNCTION _wynik(p_status TEXT) RETURNS VOID LANGUAGE sql SECURITY DEFINER AS $$
  UPDATE sms_kolejka SET status = p_status WHERE rodzaj = 'kod' AND status = 'wysylane' $$;

\set K_ORG '''6e6e6e6e-0000-4000-8000-0000000000c1'''
\set K_G1  '''6e6e6e6e-0000-4000-8000-0000000000c2'''
\set K_G2  '''6e6e6e6e-0000-4000-8000-0000000000c3'''
\set K_M   '''6f6f6f6f-0000-4000-8000-0000000000c1'''
\set K_M2  '''6f6f6f6f-0000-4000-8000-0000000000c2'''
\set K_ZW  '''6f6f6f6f-0000-4000-8000-0000000000c3'''

INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  (:K_ORG::uuid, 'kod-org@example.com', now()), (:K_G1::uuid, 'kod-g1@example.com', now()),
  (:K_G2::uuid, 'kod-g2@example.com', now());
INSERT INTO profiles (id) VALUES (:K_ORG::uuid), (:K_G1::uuid), (:K_G2::uuid) ON CONFLICT (id) DO NOTHING;
UPDATE profiles SET phone = '+48502000001' WHERE id = :K_G1::uuid;
UPDATE profiles SET phone = '+48502000002' WHERE id = :K_G2::uuid;
INSERT INTO events (id, organizer_id, organizer_name, sport, field_name, event_date, event_time,
                    max_players, visibility, title, require_phone) VALUES
  (:K_M::uuid,  :K_ORG::uuid, 'Org', 'piłka nożna', 'Orlik', CURRENT_DATE + 5, '18:00', 20, 'public', 'Z numerem', true),
  (:K_M2::uuid, :K_ORG::uuid, 'Org', 'piłka nożna', 'Orlik', CURRENT_DATE + 6, '18:00', 20, 'public', 'Z numerem 2', true),
  (:K_ZW::uuid, :K_ORG::uuid, 'Org', 'piłka nożna', 'Orlik', CURRENT_DATE + 6, '18:00', 20, 'public', 'Zwykły', false);
DELETE FROM konfiguracja_sms;
INSERT INTO konfiguracja_sms (klucz, wartosc) VALUES
  ('url', 'http://test/wyslij-sms'), ('sekret', 's'), ('limit_miesieczny', '1000');
\o
\echo ''
\echo '  Kod potwierdzający numer (236)'
\o /dev/null

-- ---- Wyłączone i test: nikomu nie przeszkadza -----------------------------
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _k('wyłączone: kod niepotrzebny', wyslij_kod_telefonu(:K_M::uuid, '502000001')->>'stan', 'niepotrzebny');
RESET ROLE;
INSERT INTO konfiguracja_sms VALUES ('kody_tryb', 'test');
SET ROLE anon;
SELECT _k('test: mecz zwykłego organizatora działa jak dotąd', wyslij_kod_telefonu(:K_M::uuid, '502000001')->>'stan', 'niepotrzebny');
SELECT * FROM dolacz_do_meczu_jako_goscie(:K_M::uuid, 'Zwykły Gość', 'kod-zw@example.com', p_telefon => '502000003');
RESET ROLE;
UPDATE profiles SET is_admin = true WHERE id = :K_ORG::uuid;
SET ROLE anon;
SELECT _k_pada('test: w meczu administratora każdy numer musi podać kod, bez listy (239)',
  format('SELECT * FROM dolacz_do_meczu_jako_goscie(%L, %L, %L, p_telefon => %L)', :K_M, 'Gość', 'kod-a@example.com', '502000008'),
  'Potwierdź swój numer');
RESET ROLE;
UPDATE profiles SET is_admin = false WHERE id = :K_ORG::uuid;
UPDATE konfiguracja_sms SET wartosc = 'wlaczony' WHERE klucz = 'kody_tryb';

-- ---- Gracz z kontem --------------------------------------------------------
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :K_G1, false);
SELECT _k('mecz bez wymogu numeru kodu nie chce', wyslij_kod_telefonu(:K_ZW::uuid, '502000001')->>'stan', 'niepotrzebny');
SELECT _k_pada('gracz bez kodu nie wejdzie', format('SELECT * FROM dolacz_do_meczu(%L, %L)', :K_M, 'G1'), 'Potwierdź swój numer');
SELECT _k_pada('ani wstawiając wiersz wprost',
  format('INSERT INTO event_participants (event_id, user_id, name) VALUES (%L, %L, %L)', :K_M, :K_G1, 'G1'), 'Potwierdź swój numer');
SELECT _k('zagraniczny numer: odmowa', wyslij_kod_telefonu(:K_M::uuid, '+4915112345678')->>'stan', 'zly_numer');
SELECT wyslij_kod_telefonu(:K_M::uuid, '502 000 001')->>'id' AS kod1 \gset
SELECT _k('kod ma sześć cyfr', (_kod('502000001') ~ '^[0-9]{6}$')::text, 'true');
SELECT _k('ponowna prośba w ciągu minuty oddaje ten sam kod', wyslij_kod_telefonu(:K_M::uuid, '502000001')->>'id', :'kod1');
SELECT _k('…i nie wysyła drugiego SMS-a', _ile_kodow(), '1');
SELECT _k('zły kod', potwierdz_kod_telefonu(:'kod1'::uuid, 'abc')->>'stan', 'zly');
SELECT set_config('request.jwt.claim.sub', :K_G2, false);
SELECT _k('cudzego kodu nie użyje inne konto', potwierdz_kod_telefonu(:'kod1'::uuid, _kod('502000001'))->>'stan', 'niewazny');
SELECT set_config('request.jwt.claim.sub', :K_G1, false);
SELECT _k('dobry kod', potwierdz_kod_telefonu(:'kod1'::uuid, _kod('502000001'))->>'stan', 'ok');
SELECT _k('kod działa raz', potwierdz_kod_telefonu(:'kod1'::uuid, _kod('502000001'))->>'stan', 'niewazny');
SELECT * FROM dolacz_do_meczu(:K_M::uuid, 'G1');
SELECT _k('na następny mecz kod już niepotrzebny', wyslij_kod_telefonu(:K_M2::uuid, '502000001')->>'stan', 'potwierdzony');
SELECT zapisz_moj_telefon('+48502000008', true);
SELECT _k_pada('po zmianie numeru trzeba potwierdzić nowy', format('SELECT * FROM dolacz_do_meczu(%L, %L)', :K_M2, 'G1'), 'Potwierdź swój numer');
SELECT zapisz_moj_telefon('+48502000001', true);
RESET ROLE;

-- ---- Zgadywanie i wygasanie -------------------------------------------------
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :K_G2, false);
SELECT wyslij_kod_telefonu(:K_M::uuid, '502000002')->>'id' AS kod2 \gset
SELECT potwierdz_kod_telefonu(:'kod2'::uuid, 'x') FROM generate_series(1, 5);
SELECT _k('po pięciu próbach nawet dobry kod nie działa', potwierdz_kod_telefonu(:'kod2'::uuid, _kod('502000002'))->>'stan', 'niewazny');
SELECT _k('próby nie są awarią, zapis dalej zamknięty', stan_kodu_telefonu(:'kod2'::uuid), 'w_drodze');
RESET ROLE;
SELECT _wynik('wyslane');
SELECT _postarz('11 minutes');
SET ROLE authenticated;
SELECT wyslij_kod_telefonu(:K_M::uuid, '502000002')->>'id' AS kod3 \gset
RESET ROLE;
SELECT _wynik('wyslane');
SELECT _postarz('11 minutes');
SET ROLE authenticated;
SELECT _k('kod wygasa po 10 minutach', potwierdz_kod_telefonu(:'kod3'::uuid, _kod('502000002'))->>'stan', 'niewazny');
SELECT wyslij_kod_telefonu(:K_M::uuid, '502000002');
RESET ROLE;
SELECT _wynik('wyslane');
SELECT _postarz('2 minutes');
SET ROLE authenticated;
SELECT _k('czwarty kod na numer w dobie: limit', wyslij_kod_telefonu(:K_M::uuid, '502000002')->>'stan', 'limit');
SELECT _k_pada('limit nie otwiera zapisów', format('SELECT * FROM dolacz_do_meczu(%L, %L)', :K_M, 'G2'), 'Potwierdź swój numer');

-- ---- Gość bez konta ---------------------------------------------------------
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT set_config('request.headers', '{"x-forwarded-for":"10.0.0.1"}', false);
SELECT wyslij_kod_telefonu(:K_M::uuid, '502000004')->>'id' AS kod4 \gset
SELECT potwierdz_kod_telefonu(:'kod4'::uuid, _kod('502000004'))->>'potwierdzenie' AS pot \gset
SELECT _k_pada('potwierdzenie jednego numeru nie pasuje do innego',
  format('SELECT * FROM dolacz_do_meczu_z_kodem(%L, %L, %L, %L, %L)', :'pot', :K_M, 'Gość', 'kod-b@example.com', '502000005'), 'Potwierdź swój numer');
SELECT _k_pada('zmyślone potwierdzenie nie działa',
  format('SELECT * FROM dolacz_do_meczu_z_kodem(%L, %L, %L, %L, %L)', gen_random_uuid(), :K_M, 'Gość', 'kod-b@example.com', '502000004'), 'Potwierdź swój numer');
SELECT _k('gość z kodem wchodzi', (SELECT (claim_token IS NOT NULL)::text FROM dolacz_do_meczu_z_kodem(
  :'pot'::uuid, :K_M::uuid, 'Gość Potwierdzony', 'kod-b@example.com', '502 000 004')), 'true');
SELECT _k_pada('potwierdzenie nie zostaje na kolejny zapis w tej samej transakcji',
  format('SELECT * FROM dolacz_do_meczu_jako_goscie(%L, %L, %L, p_telefon => %L)', :K_M2, 'Gość', 'kod-b@example.com', '502000004'), 'Potwierdź swój numer');
SELECT _k('to samo urządzenie nie dostaje drugiego kodu', wyslij_kod_telefonu(:K_M2::uuid, '502000004', :'pot'::uuid)->>'stan', 'potwierdzony');
SELECT _k('inne urządzenie dostaje', wyslij_kod_telefonu(:K_M2::uuid, '502000004', gen_random_uuid())->>'stan', 'wyslany');
SELECT wyslij_kod_telefonu(:K_M::uuid, '50300000' || i) FROM generate_series(1, 9) i;
SELECT _k('jedno urządzenie nie wyśle kodów na dowolnie wiele numerów', wyslij_kod_telefonu(:K_M::uuid, '503000010')->>'stan', 'limit');
SELECT set_config('request.headers', '', false);
RESET ROLE;
SELECT _wynik('wyslane');

-- ---- Awaria: zapis przechodzi, organizator to widzi -------------------------
SET ROLE anon;
SELECT wyslij_kod_telefonu(:K_M::uuid, '502000006')->>'id' AS kod6 \gset
SELECT _k_pada('kod w drodze to jeszcze nie awaria',
  format('SELECT * FROM dolacz_do_meczu_jako_goscie(%L, %L, %L, p_telefon => %L)', :K_M, 'Gość', 'kod-c@example.com', '502000006'), 'Potwierdź swój numer');
RESET ROLE;
SELECT _wynik('blad');
SET ROLE anon;
SELECT _k('okno dowiaduje się o awarii', stan_kodu_telefonu(:'kod6'::uuid), 'awaria');
SELECT * FROM dolacz_do_meczu_jako_goscie(:K_M::uuid, 'Gość w awarii', 'kod-c@example.com', p_telefon => '502000006');
RESET ROLE;
UPDATE konfiguracja_sms SET wartosc = '1' WHERE klucz = 'limit_miesieczny';
SET ROLE anon;
SELECT _k('wyczerpany limit miesięczny to awaria, nie blokada', wyslij_kod_telefonu(:K_M::uuid, '502000007')->>'stan', 'awaria');
SELECT * FROM dolacz_do_meczu_jako_goscie(:K_M::uuid, 'Gość po limicie', 'kod-d@example.com', p_telefon => '502000007');
RESET ROLE;
UPDATE konfiguracja_sms SET wartosc = '1000' WHERE klucz = 'limit_miesieczny';
INSERT INTO konfiguracja_sms VALUES ('limit_kodow_dzienny', '2');
SET ROLE anon;
SELECT _k('limit dzienny też', wyslij_kod_telefonu(:K_M::uuid, '502000010')->>'stan', 'awaria');

-- ---- Diagnoza (`238`): odmowa funkcji ma powód, a nie wieczne „Wysyłany" ------
RESET ROLE;
DELETE FROM konfiguracja_sms WHERE klucz = 'limit_kodow_dzienny';
CREATE TABLE IF NOT EXISTS net._http_response (id BIGINT, status_code INT, content TEXT, error_msg TEXT);
SET ROLE anon;
SELECT wyslij_kod_telefonu(:K_M::uuid, '502000011')->>'id' AS kod11 \gset
SELECT _k('bez odpowiedzi kod jest w drodze', stan_kodu_telefonu(:'kod11'::uuid), 'w_drodze');
RESET ROLE;
INSERT INTO net._http_response SELECT s.http_id, 401, 'Zły sekret' FROM kody_telefonu k JOIN sms_kolejka s ON s.id = k.kolejka_id WHERE k.id = :'kod11'::uuid;
SET ROLE anon;
SELECT _k('zły sekret od razu jest awarią, bez czekania 40 s', stan_kodu_telefonu(:'kod11'::uuid), 'awaria');
SELECT _k_pada('gość nie sprawdzi połączenia', 'SELECT sprawdz_sms()', 'permission denied');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :K_G1, false);
SELECT _k_pada('zwykły gracz też nie', 'SELECT sprawdz_sms()', 'Tylko dla administratora');
RESET ROLE;
SELECT _k('powód jest w dzienniku', (SELECT (blad LIKE 'Zły sekret%')::text FROM sms_kolejka s JOIN kody_telefonu k ON k.kolejka_id = s.id WHERE k.id = :'kod11'::uuid), 'true');
SELECT _k('i w zgłoszeniach', (SELECT count(*)::text FROM zgloszenia_bledow WHERE odcisk LIKE 'sms-odmowa-%'), '1');
UPDATE profiles SET is_admin = true WHERE id = :K_G2::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :K_G2, false);
SELECT sprawdz_sms() AS spr \gset
RESET ROLE;
DELETE FROM net._http_response;
SET ROLE authenticated;
SELECT _k('sprawdzenie czeka na odpowiedź', wynik_sprawdzenia_sms(:spr)->>'stan', 'czeka');
RESET ROLE;
INSERT INTO net._http_response VALUES (:spr, 200, '{"test":true,"blad":"SzybkiSMS odrzuca token"}');
SET ROLE authenticated;
SELECT _k('zły token to błąd z powodem', wynik_sprawdzenia_sms(:spr)->>'opis', 'Sekret jest dobry. SzybkiSMS odrzuca token');
RESET ROLE;
UPDATE net._http_response SET content = '{"test":true,"opis":"Połączenie działa."}';
SET ROLE authenticated;
SELECT _k('działa', wynik_sprawdzenia_sms(:spr)->>'stan', 'ok');
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _k('po udanym sprawdzeniu numer znów dostaje kod', wyslij_kod_telefonu(:K_M::uuid, '502000011')->>'stan', 'wyslany');

-- ---- Zagraniczny numer: znak dla administratora (240) -------------------------
RESET ROLE;
UPDATE profiles SET is_admin = true WHERE id = :K_G2::uuid;
SET ROLE anon;
SELECT zglos_zagraniczny_numer(:K_M::uuid, '380'), zglos_zagraniczny_numer(:K_M::uuid, '380'),
       zglos_zagraniczny_numer(:K_M::uuid, '485'), zglos_zagraniczny_numer(:K_M::uuid, '380501234567'),
       zglos_zagraniczny_numer(:K_ZW::uuid, '380'), zglos_zagraniczny_numer(NULL, '380');
RESET ROLE;
SELECT _k('zagraniczny numer: administrator dostaje jedno powiadomienie z krajem',
  (SELECT string_agg(body, ' | ') FROM notifications WHERE type = 'zagraniczny_numer' AND user_id = :K_G2::uuid),
  'Ktoś chciał się zapisać na „Z numerem”. Kraj: Ukraina (+380). Bojo przyjmuje tylko polskie numery.');
SELECT _k('…a zwykły gracz żadnego',
  (SELECT count(*)::text FROM notifications WHERE type = 'zagraniczny_numer' AND user_id = :K_G1::uuid), '0');
SET ROLE anon;
SELECT zglos_zagraniczny_numer(:K_M::uuid, p) FROM unnest(ARRAY['491','441','331','341','391','420','421']) p;
RESET ROLE;
SELECT _k('…i najwyżej pięć na dobę',
  (SELECT count(*)::text FROM notifications WHERE type = 'zagraniczny_numer' AND user_id = :K_G2::uuid), '5');
UPDATE profiles SET is_admin = false WHERE id = :K_G2::uuid;

-- ---- Kto co widzi ------------------------------------------------------------
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :K_ORG, false);
INSERT INTO event_participants (event_id, name, is_guest, added_by) VALUES (:K_M::uuid, 'Dopisany', true, :K_ORG::uuid);
SELECT _k('organizator widzi potwierdzonych: gracza i gościa',
  (SELECT string_agg(p.name, ', ' ORDER BY p.name) FROM telefony_potwierdzone(:K_M::uuid) t
     JOIN event_participants p ON p.id = t.uczestnik WHERE t.potwierdzony), 'G1, Gość Potwierdzony');
SELECT set_config('request.jwt.claim.sub', :K_G1, false);
SELECT _k('gracz nie widzi, kto potwierdził', (SELECT count(*)::text FROM telefony_potwierdzone(:K_M::uuid)), '0');
RESET ROLE;
SELECT _k('kod nie zjada limitu SMS-ów o meczu',
  (SELECT count(*)::text FROM sms_kolejka WHERE rodzaj = 'kod' AND numer_skrot IS NOT NULL), '0');
SELECT _k('tabele kodów nie są dostępne przez API',
  (SELECT count(*)::text FROM information_schema.role_table_grants
    WHERE table_name IN ('kody_telefonu', 'telefon_potwierdzenia') AND grantee IN ('anon', 'authenticated')), '0');
SELECT _k('funkcje wewnętrzne nie są do wywołania z przeglądarki',
  (SELECT count(*)::text FROM pg_proc WHERE proname IN ('kod_wymagany', 'kod_awaria', 'kody_dla_meczu')
     AND has_function_privilege('anon', oid, 'EXECUTE')), '0');

ROLLBACK;
\o
