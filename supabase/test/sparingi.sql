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

SET ROLE anon;
SELECT _s('sparingi są otwarte także bez konta (245)', sparingi_dostepne()::text, 'true');
RESET ROLE;
-- Wyłącznik awaryjny musi dalej działać, więc pierwsza część idzie przy zamkniętych.
CREATE OR REPLACE FUNCTION sparingi_dostepne() RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT coalesce(czy_admin(), false) $$;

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

-- ==== Składy (242) ===========================================================
\o
\echo ''
\echo '  Składy sparingu (242)'
\o /dev/null
\set S_Z1 '''6e6e6e6e-0000-4000-8000-0000000000e1'''
\set S_Z2 '''6e6e6e6e-0000-4000-8000-0000000000e2'''
\set S_Z3 '''6e6e6e6e-0000-4000-8000-0000000000e3'''
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  (:S_Z1::uuid, 's-z1@example.com', now()), (:S_Z2::uuid, 's-z2@example.com', now()), (:S_Z3::uuid, 's-z3@example.com', now());
INSERT INTO profiles (id) VALUES (:S_Z1::uuid), (:S_Z2::uuid), (:S_Z3::uuid) ON CONFLICT (id) DO NOTHING;
UPDATE profiles SET is_admin = true, display_name = 'Zawodnik' WHERE id IN (:S_Z1::uuid, :S_Z2::uuid, :S_Z3::uuid);
CREATE FUNCTION _ilu(p_sparing UUID, p_kod TEXT DEFAULT NULL) RETURNS TEXT LANGUAGE sql AS $$
  SELECT jsonb_array_length(sparing_sklad(p_sparing, p_kod)->'zawodnicy')::text $$;

SET ROLE authenticated;
SELECT _ja(:S_ORG);
SELECT zapisz_sparing(NULL, _dane('{"na_strone": 3, "wymaga_telefonu": false}')) AS s \gset
SELECT _s('kapitan gra od razu, zanim znajdzie się rywal', _ilu(:'s'), '1');
SELECT _s('limit składu bierze się z formatu', sparing_sklad(:'s')->>'miejsc', '3');
SELECT sparing_sklad(:'s')->>'kod' AS kod_org \gset
SELECT _ja(:S_Z1);
SELECT _s('kto zna sam adres sparingu, nie widzi składu', sparing_sklad(:'s')::text, NULL);
SELECT _s('ani ze zmyślonym kodem', sparing_sklad(:'s', 'zmyslony')::text, NULL);
SELECT _s('strona sparingu nie zdradza kodu składu', (sparing_strona(:'s')::text LIKE '%' || :'kod_org' || '%')::text, 'false');
SELECT _s_pada('tabeli składów nie da się czytać', 'SELECT * FROM sparing_sklady', 'permission denied');
SELECT _s_pada('ani zawodników', 'SELECT * FROM sparing_zawodnicy', 'permission denied');
SELECT _s_pada('ani rozmowy', 'SELECT * FROM sparing_wiadomosci', 'permission denied');
SELECT _s_pada('bez kodu nie dołączy', format('SELECT odpowiedz_na_sklad(%L, true)', :'s'), 'nie działa');
SELECT _s('z linkiem dla swoich widzi skład', _ilu(:'s', :'kod_org'), '1');
SELECT odpowiedz_na_sklad(:'s', true, :'kod_org');
SELECT odpowiedz_na_sklad(:'s', true, :'kod_org');
SELECT _s('dołącza raz', _ilu(:'s'), '2');
SELECT _s('i ma sparing w „Moich”', jsonb_array_length(moje_sparingi())::text, '1');
SELECT _s_pada('zawodnik nie dopisuje ludzi', format('SELECT dopisz_do_skladu(%L, %L)', :'s', 'Olek'), 'układa kapitan');
SELECT _s_pada('ani nie zmienia limitu', format('SELECT ustaw_miejsca_skladu(%L, 20)', :'s'), 'układa kapitan');
SELECT _ja(:S_ORG);
SELECT dopisz_do_skladu(:'s', 'Olek');
SELECT _s('kapitan dopisuje osobę bez konta', _ilu(:'s'), '3');
SELECT _s_pada('limitu nie da się przekroczyć', format('SELECT dopisz_do_skladu(%L, %L)', :'s', 'Igor'), 'pełny');
SELECT _s_pada('ani zejść poniżej liczby zapisanych', format('SELECT ustaw_miejsca_skladu(%L, 2)', :'s'), 'więcej osób');
SELECT _ja(:S_Z2);
SELECT _s_pada('na pełny skład się nie wejdzie', format('SELECT odpowiedz_na_sklad(%L, true, %L)', :'s', :'kod_org'), 'pełny');
SELECT odpowiedz_na_sklad(:'s', false, :'kod_org');
SELECT _s('kto odmówił, nie widzi listy odmów', jsonb_array_length(sparing_sklad(:'s', :'kod_org')->'nie_graja')::text, '0');
SELECT _s('i nie dostaje powiadomienia dla kapitana', _dzwonek('sparing_sklad', :S_ORG), '0');
SELECT _ja(:S_ORG);
SELECT _s('kapitan widzi, kto nie może', jsonb_array_length(sparing_sklad(:'s')->'nie_graja')::text, '1');

-- ---- Rozmowa ----------------------------------------------------------------
SELECT napisz_w_skladzie(:'s', 'Kto bierze piłki?');
SELECT napisz_w_skladzie(:'s', 'I pompkę');
SELECT _s('zawodnik dostaje jedno powiadomienie o rozmowie', _dzwonek('wiadomosc_w_skladzie', :S_Z1), '1');
SELECT _s('ten, kto odmówił, żadnego', _dzwonek('wiadomosc_w_skladzie', :S_Z2), '0');
SELECT _ja(:S_Z1);
SELECT _s('zawodnik czyta rozmowę', jsonb_array_length(rozmowa_skladu(:'s'))::text, '2');
SELECT _s('plakietka liczy nieprzeczytane', (SELECT ile::text FROM nieprzeczytane_rozmowy() WHERE typ = 'sparing'), '2');
SELECT _s_pada('cudzej wiadomości nie skasuje', format('SELECT usun_wiadomosc_skladu(%L)', rozmowa_skladu(:'s')->0->>'id'), 'Nie udało się');

-- ---- Druga drużyna ----------------------------------------------------------
SELECT _ja(:S_R1);
SELECT zglos_druzyne_do_sparingu(:'s', 'Czwartek Rataje');
SELECT _s('czekający rywal nie ma jeszcze składu', sparing_sklad(:'s')::text, NULL);
SELECT _ja(:S_ORG);
SELECT sparing_strona(:'s')->'zgloszenia'->0->>'id' AS z1 \gset
SELECT rozpatrz_zgloszenie_sparingu(:'z1', true);
SELECT _s('zawodnicy wiedzą, że jest rywal', _dzwonek('sparing_zmiana', :S_Z1), '1');
SELECT _ja(:S_R1);
SELECT _s('przyjęty rywal zbiera własny skład', sparing_sklad(:'s')->>'nazwa', 'Czwartek Rataje');
SELECT sparing_sklad(:'s')->>'kod' AS kod_ryw \gset
SELECT _s('i nie dostaje składu przeciwnika nawet z jego kodem', sparing_sklad(:'s', :'kod_org')->>'nazwa', 'Czwartek Rataje');
SELECT _s('ani jego rozmowy', jsonb_array_length(rozmowa_skladu(:'s'))::text, '0');
SELECT _s('strona sparingu nie mówi, ilu ma przeciwnik', (sparing_strona(:'s')::text LIKE '%zawodni%')::text, 'false');
SELECT _ja(:S_Z1);
SELECT odpowiedz_na_sklad(:'s', true, :'kod_ryw');
SELECT _s('zawodnik nie przejdzie do przeciwnika z jego linkiem', sparing_sklad(:'s', :'kod_ryw')->>'nazwa', 'FC Winogrady');
SELECT _ja(:S_Z3);
SELECT odpowiedz_na_sklad(:'s', true, :'kod_ryw');
SELECT _s('swój rywala dołącza do rywala', sparing_sklad(:'s')->>'nazwa', 'Czwartek Rataje');
SELECT _ja(:S_Z1);
SELECT odpowiedz_na_sklad(:'s', false);
SELECT _s('po wypisaniu się rozmowa znika', jsonb_array_length(rozmowa_skladu(:'s'))::text, '0');
SELECT _s('a kapitan wie o ubytku', _dzwonek('sparing_sklad', :S_ORG), '1');
SELECT _ja(:S_Z2);
SELECT odpowiedz_na_sklad(:'s', true, :'kod_org');
SELECT _s('odmowa nie jest na zawsze, a kapitan wie o komplecie', _dzwonek('sparing_sklad', :S_ORG), '2');

-- ---- Zmiany -----------------------------------------------------------------
SELECT _ja(:S_ORG);
SELECT zapisz_sparing(:'s', _dane('{"na_strone": 5, "wymaga_telefonu": false, "godzina": "20:00"}'));
SELECT _s('zmiana formatu podnosi limit', sparing_sklad(:'s')->>'miejsc', '5');
SELECT _s('zmiana godziny dociera do zawodników obu drużyn', _dzwonek('sparing_zmiana', :S_Z3) || _dzwonek('sparing_zmiana', :S_Z2), '11');
SELECT usun_ze_skladu(:'s', (sparing_sklad(:'s')->'zawodnicy'->2->>'id')::uuid);
SELECT _ja(:S_R1);
SELECT wycofaj_zgloszenie_sparingu(:'s');
SELECT _s('po rezygnacji rywala jego skład znika', sparing_sklad(:'s')::text, NULL);
SELECT _s('a jego ludzie się dowiadują', _dzwonek('sparing_odwolany', :S_Z3), '1');
SELECT _ja(:S_Z3);
SELECT _s_pada('jego link przestaje działać', format('SELECT odpowiedz_na_sklad(%L, true, %L)', :'s', :'kod_ryw'), 'nie działa');
SELECT _ja(:S_Z1);
SELECT odpowiedz_na_sklad(:'s', true, :'kod_org');
SELECT _ja(:S_ORG);
SELECT odwolaj_sparing(:'s');
SELECT _s('odwołanie dociera do zawodników', _dzwonek('sparing_odwolany', :S_Z1), '1');
SELECT _s_pada('w odwołanym sparingu skład stoi', format('SELECT dopisz_do_skladu(%L, %L)', :'s', 'Igor'), 'odwołany');
SELECT zapisz_sparing(NULL, _dane('{"wymaga_telefonu": false}')) AS s2 \gset
SELECT sparing_sklad(:'s2')->>'kod' AS kod2 \gset
SELECT _ja(:S_Z1);
SELECT odpowiedz_na_sklad(:'s2', true, :'kod2');
SELECT _ja(:S_OBCY);
SELECT _s('kto nie ma dostępu do sparingów, nie wejdzie i z kodem', sparing_sklad(:'s2', :'kod2')::text, NULL);
SELECT set_config('request.jwt.claim.sub', '', false);
SET ROLE anon;
SELECT _s_pada('zanim sparingi się otworzą, bez konta też nie', format('SELECT dolacz_do_skladu_bez_konta(%L, %L, %L)', :'s2', :'kod2', 'Olek'), 'nie działa');

-- ---- Bez konta i przypomnienia (244), jak po otwarciu dla wszystkich --------
RESET ROLE;
CREATE OR REPLACE FUNCTION sparingi_dostepne() RETURNS BOOLEAN LANGUAGE sql STABLE AS $$ SELECT true $$;
DELETE FROM konfiguracja_poczty WHERE klucz IN ('url', 'sekret');
INSERT INTO konfiguracja_poczty (klucz, wartosc) VALUES ('url', 'http://test/poczta'), ('sekret', 's');
CREATE FUNCTION _mail(p_email TEXT) RETURNS TEXT LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*) || ' ' || coalesce((SELECT body->>'tytul' FROM net._wyslane WHERE body->>'email' = p_email ORDER BY id DESC LIMIT 1), '')
    FROM net._wyslane WHERE body->>'email' = p_email $$;
SET ROLE authenticated;
SELECT _ja(:S_ORG);
CREATE TEMP TABLE _prywatny AS SELECT zapisz_sparing(NULL, _dane('{"publiczny": false, "wymaga_telefonu": false}')) AS id;
GRANT SELECT ON _prywatny TO anon;
SELECT _ja('');
SET ROLE anon;
SELECT id AS prywatny FROM _prywatny \gset
SELECT _s('niezalogowany widzi publiczne ogłoszenie', (SELECT count(*)::text FROM sparingi WHERE id = :'s2'), '1');
SELECT _s('a ogłoszenia tylko z linku nie ma na liście', (sparingi_lista()::text LIKE '%' || :'prywatny' || '%')::text || (SELECT count(*) FROM sparingi WHERE id = :'prywatny'), 'false0');
SELECT _s('strona nie zdradza numeru kapitana', (sparing_strona(:'s2')::text LIKE '%502000011%')::text, 'false');
SELECT _s_pada('bez konta nie doda ogłoszenia', 'SELECT zapisz_sparing(NULL, _dane())', 'permission denied');
SELECT _s_pada('zły link', format('SELECT dolacz_do_skladu_bez_konta(%L, %L, %L)', :'s2', 'zly', 'Olek'), 'nie działa');
SELECT _s_pada('zły adres', format('SELECT dolacz_do_skladu_bez_konta(%L, %L, %L, %L)', :'s2', :'kod2', 'Olek', 'olek'), 'e-mail');
SELECT dolacz_do_skladu_bez_konta(:'s2', :'kod2', 'Olek', ' Olek@Example.com ') AS tok \gset
SELECT _s('potwierdzenie przychodzi mailem', _mail('olek@example.com'), '1 Jesteś w składzie FC Winogrady');
SELECT _s_pada('ten sam adres drugi raz nie wejdzie', format('SELECT dolacz_do_skladu_bez_konta(%L, %L, %L, %L)', :'s2', :'kod2', 'Olek', 'olek@example.com'), 'już zapisany');
SELECT _s('wraca do swojego wpisu', wpis_w_skladzie(:'s2', :'tok')->>'imie', 'Olek');
SELECT _s('adres nie wychodzi nikomu', (sparing_sklad(:'s2', :'kod2')::text LIKE '%example.com%')::text, 'false');
SELECT _s_pada('cudzym tokenem nikogo nie wypisze', format('SELECT wypisz_ze_skladu_bez_konta(%L, %L)', :'s2', gen_random_uuid()), 'nie działa');
SELECT _s_pada('tabeli nie przeczyta wprost', 'SELECT * FROM sparing_zawodnicy', 'permission denied');
SELECT _s_pada('przypomnień nie wyśle nikt przez API', 'SELECT przypomnij_o_sparingach()', 'permission denied');
SELECT _s_pada('ani maila', format('SELECT sparing_mail(%L, %L, %L)', gen_random_uuid(), 'x', 'x'), 'permission denied');
SELECT dolacz_do_skladu_bez_konta(:'s2', :'kod2', 'Igor') AS tok2 \gset
SELECT wypisz_ze_skladu_bez_konta(:'s2', :'tok2');
SELECT _s('po wypisaniu wpisu nie ma', wpis_w_skladzie(:'s2', :'tok2')::text, NULL);
SET ROLE authenticated;
SELECT _ja(:S_Z3);
SELECT dolacz_do_skladu_bez_konta(:'s2', :'kod2', 'Zenek', 'zenek@example.com') AS tok3 \gset
SELECT przenies_wpis_na_konto(:'s2', :'tok3');
SELECT _s('wpis przechodzi na konto, miejsce zostaje jedno', sparing_sklad(:'s2')->>'moja_odpowiedz' || ' ' || jsonb_array_length(sparing_sklad(:'s2')->'zawodnicy'), 'gra 4');

RESET ROLE;
UPDATE sparingi SET data = dzis_pl() + 1 WHERE id = :'s2';
CREATE TEMP TABLE _przed AS SELECT _mail('olek@example.com') AS m;
SELECT przypomnij_o_sparingach();
SELECT _s('bez rywala przypomnienie dostaje tylko kapitan', _dzwonek('sparing_przypomnienie', :S_ORG) || _dzwonek('sparing_przypomnienie', :S_Z1), '10');
SELECT _s('i wie, że nie ma z kim grać', (SELECT (body LIKE '%nadal bez rywala')::text FROM notifications WHERE type = 'sparing_przypomnienie' AND user_id = :S_ORG::uuid), 'true');
SELECT _s('zawodnik bez konta też nie dostaje', _mail('olek@example.com'), (SELECT m FROM _przed));
SET ROLE authenticated;
SELECT _ja(:S_R1);
SELECT zglos_druzyne_do_sparingu(:'s2', 'Czwartek Rataje');
SELECT _ja(:S_ORG);
SELECT rozpatrz_zgloszenie_sparingu((sparing_strona(:'s2')->'zgloszenia'->0->>'id')::uuid, true);
RESET ROLE;
SELECT przypomnij_o_sparingach();
SELECT _s('z rywalem: zawodnik i kapitan rywali, a kapitan nie drugi raz',
  _dzwonek('sparing_przypomnienie', :S_Z1) || _dzwonek('sparing_przypomnienie', :S_R1) || _dzwonek('sparing_przypomnienie', :S_ORG), '111');
SELECT _s('kapitan wie, ilu brakuje', (SELECT (body LIKE '%brakuje 6 (1/7)')::text FROM notifications WHERE type = 'sparing_przypomnienie' AND user_id = :S_R1::uuid), 'true');
SELECT _s('bez konta: mailem', substr(_mail('olek@example.com'), 3), 'Jutro gracie: FC Winogrady kontra Czwartek Rataje');
CREATE TEMP TABLE _ile AS SELECT count(*) AS n FROM net._wyslane;
SELECT przypomnij_o_sparingach();
SELECT _s('drugi przebieg nic nie wysyła', (SELECT count(*) FROM net._wyslane)::text, (SELECT n FROM _ile)::text);

-- ---- Administrator usuwa cudze ogłoszenie (247) ------------------------------
SET ROLE authenticated;
SELECT _ja(:S_OBCY);
SELECT zapisz_sparing(NULL, _dane('{"druzyna": "Spamerzy", "wymaga_telefonu": false}')) AS s3 \gset
SELECT sparing_sklad(:'s3')->>'kod' AS kod3 \gset
SELECT dolacz_do_skladu_bez_konta(:'s3', :'kod3', 'Ola', 'ola@example.com');
SELECT _s_pada('zwykły gracz nie usunie nawet własnego tą drogą', format('SELECT usun_sparing_jako_admin(%L)', :'s3'), 'tylko administrator');
SELECT _ja(:S_Z3);
SELECT zglos_druzyne_do_sparingu(:'s3', 'Zainteresowani');
SELECT _ja(:S_R1);
SELECT usun_sparing_jako_admin(:'s3', ' spam ');
SELECT _s('po ogłoszeniu nie ma śladu pod linkiem', sparing_strona(:'s3')::text, NULL);
SELECT usun_sparing_jako_admin(:'s3');
RESET ROLE;
SELECT _s('kapitan zna powód', (SELECT (body LIKE 'Spamerzy, %. Powód: spam')::text FROM notifications WHERE user_id = :S_OBCY::uuid AND title LIKE 'Administrator usunął%'), 'true');
SELECT _s('zgłoszona drużyna wie', (SELECT count(*)::text FROM notifications WHERE user_id = :S_Z3::uuid AND title = 'Sparing z Spamerzy odwołany'), '1');
SELECT _s('a osoba bez konta dostaje mail', substr(_mail('ola@example.com'), 3), 'Sparing odwołany: Spamerzy');
SET ROLE anon;
SELECT _s_pada('bez konta nikt nie usuwa', format('SELECT usun_sparing_jako_admin(%L)', :'s2'), 'permission denied');

RESET ROLE;
DELETE FROM auth.users WHERE id = :S_ORG::uuid;
SELECT _s('bez konta też wie, że nie gra', substr(_mail('olek@example.com'), 3), 'Sparing odwołany: FC Winogrady kontra Czwartek Rataje');
-- Jedno, bo powiadomienie o wcześniejszym odwołaniu znika razem z tamtym sparingiem.
SELECT _s('usunięte konto kapitana odwołuje sparing zawodnikom', _dzwonek('sparing_odwolany', :S_Z1), '1');

ROLLBACK;
