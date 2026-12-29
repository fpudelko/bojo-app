-- Testy sparingów (migracja `241`), uruchamiane przez `scripts/baza-testowa.sh`.
-- Pilnują granic: kto widzi numery i zgłoszenia, że wymogu numeru nie da się obejść
-- i że sparing ma najwyżej jednego rywala. Całość w transakcji z ROLLBACK.

\set ON_ERROR_STOP on
\o /dev/null
BEGIN;

CREATE OR REPLACE FUNCTION _s(opis TEXT, otrzymane TEXT, oczekiwane TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF otrzymane IS DISTINCT FROM oczekiwane THEN
    RAISE EXCEPTION 'SPARING: % — oczekiwano %, jest %', opis, oczekiwane, otrzymane;
  END IF;
  RAISE NOTICE '  ✓ %', opis;
END $$;
CREATE OR REPLACE FUNCTION _s_pada(opis TEXT, zapytanie TEXT, fragment TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE zapytanie;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%' || fragment || '%' THEN RAISE EXCEPTION 'SPARING: % — inny błąd: %', opis, SQLERRM; END IF;
    RAISE NOTICE '  ✓ %', opis;
    RETURN;
  END;
  RAISE EXCEPTION 'SPARING: % — przeszło, a miało paść', opis;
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

CREATE FUNCTION _ja(p TEXT) RETURNS VOID LANGUAGE sql AS $$ SELECT set_config('request.jwt.claim.sub', p, false) $$;
CREATE FUNCTION _dane(p JSONB DEFAULT '{}') RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object('druzyna', 'FC Winogrady', 'sport', 'piłka nożna', 'na_strone', 7, 'data', current_date + 5,
    'godzina', '18:00', 'miejsce', 'Orlik', 'lat', 52.4, 'lng', 16.9, 'koszt_grosze', 8000, 'poziom', 'regularnie') || p $$;
CREATE FUNCTION _dzwonek(p_typ TEXT, p_user TEXT) RETURNS TEXT LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*)::text FROM notifications WHERE type = p_typ AND user_id = p_user::uuid $$;

\set S_ORG '''6e6e6e6e-0000-4000-8000-0000000000d1'''
\set S_R1  '''6e6e6e6e-0000-4000-8000-0000000000d2'''
\set S_R2  '''6e6e6e6e-0000-4000-8000-0000000000d3'''
\set S_OBCY '''6e6e6e6e-0000-4000-8000-0000000000d4'''

INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  (:S_ORG::uuid, 's-org@example.com', now()), (:S_R1::uuid, 's-r1@example.com', now()),
  (:S_R2::uuid, 's-r2@example.com', now()), (:S_OBCY::uuid, 's-obcy@example.com', now());
INSERT INTO profiles (id) VALUES (:S_ORG::uuid), (:S_R1::uuid), (:S_R2::uuid), (:S_OBCY::uuid) ON CONFLICT (id) DO NOTHING;
UPDATE profiles SET is_admin = true WHERE id IN (:S_ORG::uuid, :S_R1::uuid, :S_R2::uuid);
UPDATE profiles SET phone = '+48502000012' WHERE id = :S_R1::uuid;
UPDATE profiles SET phone = '+48502000013' WHERE id = :S_R2::uuid;
DELETE FROM konfiguracja_sms;
INSERT INTO konfiguracja_sms (klucz, wartosc) VALUES
  ('url', 'http://test/wyslij-sms'), ('sekret', 's'), ('limit_miesieczny', '1000'), ('kody_tryb', 'wlaczony');
\o
\echo ''
\echo '  Sparingi (241)'
\o /dev/null

-- ---- Numer ogłaszającego ----------------------------------------------------
SET ROLE authenticated;
SELECT _ja(:S_ORG);
SELECT _s_pada('bez numeru nie ma ogłoszenia', 'SELECT zapisz_sparing(NULL, _dane())', 'numeru komórkowego');
SELECT zapisz_moj_telefon('+48502000011', true);
SELECT _s_pada('niepotwierdzony numer nie wystarcza', 'SELECT zapisz_sparing(NULL, _dane())', 'Potwierdź swój numer');
SELECT _s('bez wymogu numeru publikuje się od razu', (zapisz_sparing(NULL, _dane('{"wymaga_telefonu": false}')) IS NOT NULL)::text, 'true');
SELECT wyslij_kod_kapitana('502000011')->>'id' AS kod \gset
SELECT _s('kod przychodzi, choć nie ma jeszcze meczu ani sparingu', (_kod('502000011') ~ '^[0-9]{6}$')::text, 'true');
SELECT _s('dobry kod', potwierdz_kod_telefonu(:'kod'::uuid, _kod('502000011'))->>'stan', 'ok');
SELECT zapisz_sparing(NULL, _dane()) AS s \gset
SELECT _s_pada('termin z przeszłości odpada', $q$SELECT zapisz_sparing(NULL, _dane('{"data": "2020-01-01"}'))$q$, 'już minął');
SELECT _s_pada('sam sobie rywalem nie będzie', format('SELECT zglos_druzyne_do_sparingu(%L, %L)', :'s', 'My'), 'Twój sparing');
SELECT _s('potwierdzony raz numer nie prosi o drugi kod', wyslij_kod_kapitana('502000011')->>'stan', 'potwierdzony');

-- ---- Kto co widzi -----------------------------------------------------------
SELECT zapisz_sparing(NULL, _dane('{"publiczny": false}')) AS link \gset
SELECT _ja(:S_OBCY);
SELECT _s('kto nie jest administratorem, nie widzi listy', (SELECT count(*)::text FROM sparingi), '0');
SELECT _s('ani strony', sparing_strona(:'s')::text, NULL);
SELECT _s_pada('ani nie doda ogłoszenia', 'SELECT zapisz_sparing(NULL, _dane())', 'Zaloguj się');
SELECT _s_pada('ani nie wyda SMS-a', $q$SELECT wyslij_kod_kapitana('502000099')$q$, 'Zaloguj się');
SELECT _ja(:S_R1);
SELECT _s('ogłoszenia „tylko z linku” nie ma w tabeli', (SELECT count(*)::text FROM sparingi WHERE id = :'link'), '0');
SELECT _s('ale otwiera się z linku', sparing_strona(:'link')->'sparing'->>'id', :'link');
SELECT _s_pada('zgłoszeń nie da się czytać przez API', 'SELECT * FROM sparing_zgloszenia', 'permission denied');
SELECT _s_pada('sparingu nie da się zmienić z pominięciem funkcji', 'UPDATE sparingi SET zamkniety = true', 'permission denied');
SELECT _s_pada('cudzego sparingu się nie edytuje', format('SELECT zapisz_sparing(%L, _dane(%L))', :'s', '{"wymaga_telefonu": false}'), 'nie jest Twój');
SELECT _s_pada('ani nie odwoła', format('SELECT odwolaj_sparing(%L)', :'s'), 'nie jest Twój');

-- ---- Zgłoszenia -------------------------------------------------------------
SELECT _s_pada('rywal też potwierdza numer', format('SELECT zglos_druzyne_do_sparingu(%L, %L)', :'s', 'Czwartek Rataje'), 'Potwierdź swój numer');
RESET ROLE;
INSERT INTO telefon_potwierdzenia (user_id, numer_skrot) VALUES
  (:S_R1::uuid, sms_skrot('48502000012')), (:S_R2::uuid, sms_skrot('48502000013'));
SET ROLE authenticated;
SELECT zglos_druzyne_do_sparingu(:'s', 'Czwartek Rataje', 'Pasuje nam');
SELECT zglos_druzyne_do_sparingu(:'s', 'Czwartek Rataje');
SELECT _s('ogłaszający dostaje jedno powiadomienie', _dzwonek('sparing_zgloszenie', :S_ORG), '1');
SELECT _s('rywal nie widzi numeru przed akceptacją', sparing_strona(:'s')->'organizator'->>'telefon', NULL);
SELECT _s('ani cudzych zgłoszeń', jsonb_array_length(sparing_strona(:'s')->'zgloszenia')::text, '0');
SELECT _ja(:S_R2);
SELECT zglos_druzyne_do_sparingu(:'s', 'Orły');
SELECT _ja(:S_ORG);
SELECT _s('ogłaszający widzi numer przy zgłoszeniu', sparing_strona(:'s')->'zgloszenia'->0->>'telefon', '+48502000012');
SELECT _s('i że jest potwierdzony', sparing_strona(:'s')->'zgloszenia'->0->>'potwierdzony', 'true');
SELECT sparing_strona(:'s')->'zgloszenia'->0->>'id' AS z1, sparing_strona(:'s')->'zgloszenia'->1->>'id' AS z2 \gset
SELECT _ja(:S_R2);
SELECT _s_pada('rywal nie zaakceptuje sam siebie', format('SELECT rozpatrz_zgloszenie_sparingu(%L, true)', :'z2'), 'nie jest Twój');
SELECT _ja(:S_ORG);
SELECT rozpatrz_zgloszenie_sparingu(:'z1', true);
SELECT _s_pada('drugiego rywala nie da się przyjąć', format('SELECT rozpatrz_zgloszenie_sparingu(%L, true)', :'z2'), 'nie czeka już');
SELECT _s('dogadany sparing znika z listy', (SELECT count(*)::text FROM sparingi_lista() l WHERE l.id = :'s'), '0');
SELECT _ja(:S_R1);
SELECT _s('przyjęty rywal widzi numer ogłaszającego', sparing_strona(:'s')->'organizator'->>'telefon', '+48502000011');
SELECT _ja(:S_R2);
SELECT _s('nieprzyjęty nadal nie widzi', sparing_strona(:'s')->'organizator'->>'telefon', NULL);
SELECT _s('i wie, że termin zajęty', _dzwonek('sparing_odpowiedz', :S_R2), '1');
SELECT _s_pada('na zajęty termin nie ma nowych zgłoszeń', format('SELECT zglos_druzyne_do_sparingu(%L, %L)', :'s', 'Orły'), 'nie przyjmuje');

-- ---- Zmiany -----------------------------------------------------------------
SELECT _ja(:S_ORG);
SELECT zapisz_sparing(:'s', _dane('{"godzina": "19:00"}'));
SELECT _s('zmiana godziny dociera do rywala', _dzwonek('sparing_zmiana', :S_R1), '1');
SELECT zapisz_sparing(:'s', _dane('{"godzina": "19:00", "opis": "Nowy opis"}'));
SELECT _s('zmiana opisu nie dzwoni', _dzwonek('sparing_zmiana', :S_R1), '1');
SELECT _s_pada('uzgodnionego terminu nie da się skasować',
  format('SELECT zapisz_sparing(%L, _dane(%L))', :'s', '{"data": null, "godzina": null, "kiedy": "weekendy"}'), 'nie usunąć');
SELECT _ja(:S_R1);
SELECT wycofaj_zgloszenie_sparingu(:'s');
SELECT _s('po rezygnacji rywala ogłoszenie wraca', (SELECT count(*)::text FROM sparingi_lista() l WHERE l.id = :'s'), '1');
SELECT _s('a ogłaszający o tym wie', _dzwonek('sparing_zmiana', :S_ORG), '1');
SELECT _ja(:S_R2);
SELECT zglos_druzyne_do_sparingu(:'s', 'Orły');
SELECT _ja(:S_ORG);
SELECT rozpatrz_zgloszenie_sparingu(:'z2', true);
RESET ROLE;
DELETE FROM auth.users WHERE id = :S_R2::uuid;
SET ROLE authenticated;
SELECT _s('usunięte konto rywala zwalnia termin', sparing_strona(:'s')->'sparing'->>'status', 'otwarty');
SELECT _ja(:S_R1);
SELECT zglos_druzyne_do_sparingu(:'s', 'Czwartek Rataje');
SELECT _ja(:S_ORG);
SELECT odwolaj_sparing(:'s');
SELECT _s('odwołanie dociera do zgłoszonych', _dzwonek('sparing_odwolany', :S_R1), '1');
RESET ROLE;

ROLLBACK;
