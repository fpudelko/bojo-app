-- Testy reguł dostępu (RLS) — uruchamiane przez `scripts/baza-testowa.sh`,
-- a więc też przez zadanie „Migracje od zera" w CI.
--
-- PO CO OSOBNY PLIK. RLS jest w Bojo JEDYNĄ granicą dostępu: nie ma własnego
-- backendu, przeglądarka rozmawia z bazą bezpośrednio, a klucz `anon` siedzi
-- jawnie w paczce JavaScriptu. Bramka w komponencie („zakładkę Rozmowa widzi
-- uczestnik") nie chroni przed nikim, kto pominie interfejs — a pominięcie
-- interfejsu to jedno zapytanie curlem.
--
-- Tego nie złapie żaden inny test w repo: `tsc` i Vitest nie mają bazy,
-- Playwright chodzi przez interfejs (czyli po właściwej stronie bramki),
-- a migracje „od zera" sprawdzały dotąd wyłącznie, czy schemat się zakłada.
-- Dziura w polityce jest cicha: dane po prostu wychodzą.
--
-- JAK TO CZYTAĆ. Każda asercja mówi „ta rola widzi tyle wierszy". Rola jest
-- prawdziwa (`SET ROLE anon` / `authenticated`), tożsamość podstawiana tak
-- samo jak robi to PostgREST (`request.jwt.claim.sub`). Superusera świadomie
-- nie używamy do liczenia — on RLS omija.
--
-- DOPISUJĄC POLITYKĘ, DOPISZ TU ASERCJĘ. Plik ma rosnąć razem z regułami;
-- nowa polityka bez testu wraca do stanu, w którym wyciek widać dopiero
-- u ludzi.

\set ON_ERROR_STOP on

-- Wyniki zapytań idą do kosza — jedyne, co ma się pokazać, to nagłówki sekcji
-- (`\echo`) i komunikaty ✓ z asercji (NOTICE, czyli standardowe wyjście
-- błędów). Bez tego każda asercja drukuje pustą tabelkę i raport jest nieczytelny.
\o /dev/null

-- ---------------------------------------------------------------------------
-- Pomocnik: porównuje i przerywa cały przebieg przy pierwszej rozbieżności.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION _oczekuj(opis TEXT, otrzymane BIGINT, oczekiwane BIGINT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF otrzymane IS DISTINCT FROM oczekiwane THEN
    RAISE EXCEPTION 'RLS: % — oczekiwano % wierszy, jest %', opis, oczekiwane, otrzymane;
  END IF;
  RAISE NOTICE '  ✓ %', opis;
END $$;

GRANT EXECUTE ON FUNCTION _oczekuj(TEXT, BIGINT, BIGINT) TO anon, authenticated;

-- Pomocnik dla zapisów: sprawdza, że operacja ZOSTAŁA odbita przez politykę.
CREATE OR REPLACE FUNCTION _oczekuj_odmowe(opis TEXT, polecenie TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE polecenie;
  EXCEPTION
    WHEN insufficient_privilege OR check_violation THEN
      RAISE NOTICE '  ✓ %', opis;
      RETURN;
  END;
  RAISE EXCEPTION 'RLS: % — operacja PRZESZŁA, a miała zostać odbita', opis;
END $$;

GRANT EXECUTE ON FUNCTION _oczekuj_odmowe(TEXT, TEXT) TO anon, authenticated;

-- Pomocnik dla funkcji, które bronią się WŁASNYM wyjątkiem, a nie polityką
-- (np. `wypisz_wpis_goscia` przy nieznanym tokenie). Osobny od
-- `_oczekuj_odmowe` celowo: tam „odbite" ma znaczyć „odbiła to baza swoimi
-- uprawnieniami", i rozluźnienie tamtego pomocnika do `WHEN OTHERS`
-- przepuszczałoby literówkę w zapytaniu jako zaliczony test.
CREATE OR REPLACE FUNCTION _oczekuj_wyjatek(opis TEXT, polecenie TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE polecenie;
  EXCEPTION
    WHEN OTHERS THEN
      RAISE NOTICE '  ✓ %', opis;
      RETURN;
  END;
  RAISE EXCEPTION 'RLS: % — operacja PRZESZŁA, a miała zostać odbita', opis;
END $$;

GRANT EXECUTE ON FUNCTION _oczekuj_wyjatek(TEXT, TEXT) TO anon, authenticated;

-- Nagłówek sekcji też idzie przez NOTICE, nie przez `\echo`: `\echo` pisze na
-- standardowe wyjście, a asercje na wyjście błędów, więc mieszanie obu
-- rozjeżdża kolejność raportu.
CREATE OR REPLACE FUNCTION _sekcja(opis TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '── %', opis;
END $$;

GRANT EXECUTE ON FUNCTION _sekcja(TEXT) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Dane: jeden mecz prywatny przypięty do ekipy, cztery tożsamości.
-- Stałe UUID-y, żeby asercje niżej dało się czytać bez zaglądania w dane.
-- ---------------------------------------------------------------------------
\set ORGANIZATOR '''aaaaaaaa-0000-4000-8000-000000000001'''
\set UCZESTNIK   '''aaaaaaaa-0000-4000-8000-000000000002'''
\set CZLONEK     '''aaaaaaaa-0000-4000-8000-000000000003'''
\set OBCY        '''aaaaaaaa-0000-4000-8000-000000000004'''
\set MECZ        '''bbbbbbbb-0000-4000-8000-000000000001'''
\set EKIPA       '''cccccccc-0000-4000-8000-000000000001'''

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
  (:ORGANIZATOR::uuid, 'rls-org@example.com',     now(), '{"display_name":"Ola Organizatorka"}'::jsonb),
  (:UCZESTNIK::uuid,   'rls-uczestnik@example.com', now(), '{"display_name":"Ula Uczestniczka"}'::jsonb),
  (:CZLONEK::uuid,     'rls-czlonek@example.com',  now(), '{"display_name":"Czarek Członek"}'::jsonb),
  (:OBCY::uuid,        'rls-obcy@example.com',     now(), '{"display_name":"Obcy Obcy"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO groups (id, name, created_by)
VALUES (:EKIPA::uuid, 'Ekipa do testów RLS', :ORGANIZATOR::uuid);

-- Członek ekipy, który NIE jest zapisany na mecz — to on rozstrzyga, czy
-- polityka rozmowy zna gałąź „mecz przypięty do ekipy".
-- Założyciela dopisuje do ekipy wyzwalacz przy tworzeniu grupy, stąd
-- `ON CONFLICT` — bez niego ten plik pada na duplikacie klucza.
INSERT INTO group_members (group_id, user_id) VALUES
  (:EKIPA::uuid, :ORGANIZATOR::uuid),
  (:EKIPA::uuid, :CZLONEK::uuid)
ON CONFLICT (group_id, user_id) DO NOTHING;

INSERT INTO events (id, organizer_id, organizer_name, sport, field_name,
                    event_date, event_time, max_players, visibility, title, group_id,
                    cost_grosz, accepted_payment_methods)
VALUES (:MECZ::uuid, :ORGANIZATOR::uuid, 'Ola Organizatorka', 'piłka nożna', 'Boisko RLS',
        CURRENT_DATE + 5, '20:00', 10, 'private', 'Mecz do testów RLS', :EKIPA::uuid,
        1500, ARRAY['blik']::text[]);

INSERT INTO event_blik (event_id, blik_phone) VALUES (:MECZ::uuid, '500100200');

INSERT INTO event_participants (event_id, user_id, name) VALUES (:MECZ::uuid, :UCZESTNIK::uuid, 'Ula Uczestniczka');

-- Gość bez konta — jego `claim_token` jest sekretem na okaziciela.
INSERT INTO event_participants (event_id, user_id, name, is_guest)
VALUES (:MECZ::uuid, NULL, 'Gość Bez Konta', true);

-- Token zapamiętujemy TERAZ, jeszcze jako superuser. Od migracji `127` żadna
-- rola API nie przeczyta go z wiersza — a testy niżej muszą nim dysponować,
-- bo sprawdzają dokładnie to, co ma nim zrobić gość z linku.
SELECT claim_token AS token_goscia
  FROM event_participants
 WHERE event_id = :MECZ::uuid AND is_guest \gset

INSERT INTO event_comments (event_id, user_id, user_name, body)
VALUES (:MECZ::uuid, :ORGANIZATOR::uuid, 'Ola Organizatorka', 'Numer do bramy to 1234');

INSERT INTO group_posts (group_id, user_id, user_name, body)
VALUES (:EKIPA::uuid, :ORGANIZATOR::uuid, 'Ola Organizatorka', 'Składka 20 zł od osoby');

-- Rozmowa prywatna (migracja 125). Para kanoniczna `low < high` — liczy ją
-- `LEAST/GREATEST`, żeby fixture nie zakładał kolejności identyfikatorów.
INSERT INTO dm_conversations (low_user_id, high_user_id)
VALUES (LEAST(:ORGANIZATOR::uuid, :UCZESTNIK::uuid), GREATEST(:ORGANIZATOR::uuid, :UCZESTNIK::uuid));

INSERT INTO dm_messages (low_user_id, high_user_id, sender_id, sender_name, content)
VALUES (LEAST(:ORGANIZATOR::uuid, :UCZESTNIK::uuid), GREATEST(:ORGANIZATOR::uuid, :UCZESTNIK::uuid),
        :ORGANIZATOR::uuid, 'Ola Organizatorka', 'Numer mojego konta: 11 2222 3333');

SELECT _sekcja('RLS: rozmowa meczu (event_comments)');

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany nie widzi ROZMOWY tego meczu',
                (SELECT count(*) FROM event_comments WHERE event_id = :MECZ::uuid), 0);
SELECT _oczekuj('niezalogowany nie widzi ŻADNEJ rozmowy w całej bazie',
                (SELECT count(*) FROM event_comments), 0);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy zalogowany nie widzi rozmowy',
                (SELECT count(*) FROM event_comments WHERE event_id = :MECZ::uuid), 0);
SELECT _oczekuj_odmowe('obcy nie dopisze się do cudzej rozmowy', format(
  'INSERT INTO event_comments (event_id, user_id, user_name, body) VALUES (%L, %L, %L, %L)',
  :MECZ, :OBCY, 'Obcy', 'wcinam się'));

SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('uczestnik widzi rozmowę',
                (SELECT count(*) FROM event_comments WHERE event_id = :MECZ::uuid), 1);

SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('organizator widzi rozmowę',
                (SELECT count(*) FROM event_comments WHERE event_id = :MECZ::uuid), 1);

SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('członek ekipy meczu widzi rozmowę, choć nie gra',
                (SELECT count(*) FROM event_comments WHERE event_id = :MECZ::uuid), 1);
RESET ROLE;

-- Plakietka „Rozmowy" liczona w bazie (migracja `206`). Funkcja jest
-- SECURITY INVOKER, więc nie może pokazać więcej niż zwykły SELECT, ale
-- liczy CUDZE i zna „moje" mecze, ekipy i pary — to sprawdzamy tutaj.
SELECT _sekcja('Plakietka rozmów: nieprzeczytane_rozmowy() (migracja 206)');

SET ROLE anon;
SELECT _oczekuj_odmowe('anon nie woła nieprzeczytane_rozmowy()',
  'SELECT * FROM nieprzeczytane_rozmowy(''{}''::jsonb)');
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('uczestnik: nieprzeczytany mecz i rozmowa prywatna (po 1)',
                (SELECT count(*) FROM nieprzeczytane_rozmowy('{}'::jsonb)
                  WHERE (typ = 'mecz' AND id = :MECZ::uuid AND ile = 1)
                     OR (typ = 'dm' AND id = :ORGANIZATOR::uuid AND ile = 1 AND tytul = 'Ola Organizatorka')), 2);
SELECT _oczekuj('uczestnik: znacznik „widziano" po wiadomości gasi mecz',
                (SELECT count(*) FROM nieprzeczytane_rozmowy(jsonb_build_object(
                   'bojo:rozmowa-widziano:' || :MECZ, '2999-01-01T00:00:00.000Z'))), 1);

SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('członek: tablica ekipy tak, mecz ekipy, w którym nie gra, nie',
                (SELECT count(*) FROM nieprzeczytane_rozmowy('{}'::jsonb)
                  WHERE typ = 'grupa' AND id = :EKIPA::uuid AND ile = 1), 1);
SELECT _oczekuj('członek: nic poza tablicą',
                (SELECT count(*) FROM nieprzeczytane_rozmowy('{}'::jsonb)), 1);

SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('organizator: własne wiadomości nie są nieprzeczytane',
                (SELECT count(*) FROM nieprzeczytane_rozmowy('{}'::jsonb)), 0);

SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy: zero rozmów',
                (SELECT count(*) FROM nieprzeczytane_rozmowy('{}'::jsonb)), 0);
RESET ROLE;

SELECT _sekcja('RLS: numer BLIK (event_blik)');

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany nie widzi ŻADNEGO numeru BLIK w bazie',
                (SELECT count(*) FROM event_blik), 0);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy nie widzi numeru BLIK',
                (SELECT count(*) FROM event_blik WHERE event_id = :MECZ::uuid), 0);
SELECT _oczekuj_odmowe('obcy nie podmieni numeru BLIK', format(
  'INSERT INTO event_blik (event_id, blik_phone) VALUES (%L, %L)
     ON CONFLICT (event_id) DO UPDATE SET blik_phone = %L', :MECZ, '999', '999'));

SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('członek ekipy NIE widzi numeru BLIK — nie ma za co płacić',
                (SELECT count(*) FROM event_blik WHERE event_id = :MECZ::uuid), 0);

SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('uczestnik widzi numer BLIK',
                (SELECT count(*) FROM event_blik WHERE event_id = :MECZ::uuid), 1);

SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('organizator widzi numer BLIK',
                (SELECT count(*) FROM event_blik WHERE event_id = :MECZ::uuid), 1);
RESET ROLE;

SELECT _sekcja('RLS: kasowanie własnej wiadomości (pułapka z migracji 100)');

-- Autor wypisuje się z meczu i dopiero potem kasuje swoją wiadomość. Polityka
-- SELECT rządzi widocznością wiersza PO zmianie, a kasowanie jest miękkie —
-- gdyby „swoje widzę zawsze" siedziało wewnątrz warunku widoczności rozmowy,
-- ten UPDATE poleciałby wyjątkiem „new row violates row-level security policy".
INSERT INTO event_comments (event_id, user_id, user_name, body)
VALUES (:MECZ::uuid, :UCZESTNIK::uuid, 'Ula Uczestniczka', 'zaraz się wypiszę');
DELETE FROM event_participants WHERE event_id = :MECZ::uuid AND user_id = :UCZESTNIK::uuid;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('po wypisaniu się autor nadal widzi WŁASNĄ wiadomość',
                (SELECT count(*) FROM event_comments WHERE event_id = :MECZ::uuid AND user_id = :UCZESTNIK::uuid), 1);
SELECT _oczekuj('po wypisaniu się autor nie widzi już CUDZYCH wiadomości',
                (SELECT count(*) FROM event_comments WHERE event_id = :MECZ::uuid AND user_id <> :UCZESTNIK::uuid), 0);
UPDATE event_comments SET deleted_at = now()
 WHERE event_id = :MECZ::uuid AND user_id = :UCZESTNIK::uuid;
SELECT _oczekuj('kasowanie własnej wiadomości po wypisaniu się przechodzi',
                (SELECT count(*) FROM event_comments
                  WHERE event_id = :MECZ::uuid AND user_id = :UCZESTNIK::uuid AND deleted_at IS NOT NULL), 1);
RESET ROLE;

-- Wraca do składu, żeby dalsze asercje opisywały uczestnika.
INSERT INTO event_participants (event_id, user_id, name)
VALUES (:MECZ::uuid, :UCZESTNIK::uuid, 'Ula Uczestniczka');

SELECT _sekcja('RLS: tablica ekipy (group_posts, migracja 093)');

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany nie widzi tablicy ekipy',
                (SELECT count(*) FROM group_posts WHERE group_id = :EKIPA::uuid), 0);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy nie widzi tablicy ekipy',
                (SELECT count(*) FROM group_posts WHERE group_id = :EKIPA::uuid), 0);
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('członek ekipy widzi tablicę',
                (SELECT count(*) FROM group_posts WHERE group_id = :EKIPA::uuid), 1);
RESET ROLE;

SELECT _sekcja('RLS: rozmowy prywatne (dm_messages, migracja 125)');

-- Ta sekcja jest ważniejsza od pozostałych: rozmowa meczu jest półpubliczna
-- z natury, a prywatna korespondencja nie ma ŻADNEJ dopuszczalnej ścieżki
-- wycieku. Anonim nie ma tu nawet grantu; obcy zalogowany widzi zero wierszy.

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany nie widzi żadnej rozmowy prywatnej',
                (SELECT count(*) FROM dm_messages), 0);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy nie widzi CUDZEJ rozmowy prywatnej',
                (SELECT count(*) FROM dm_messages), 0);
SELECT _oczekuj('obcy nie widzi nawet tego, że rozmowa istnieje',
                (SELECT count(*) FROM dm_conversations), 0);

SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('strona rozmowy widzi swoją korespondencję',
                (SELECT count(*) FROM dm_messages), 1);

-- Dopisanie się do cudzej rozmowy — obcy nie jest ani `low`, ani `high`,
-- więc odbija go i CHECK, i polityka INSERT.
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('obcy nie dopisze się do cudzej rozmowy prywatnej',
  'INSERT INTO dm_messages (low_user_id, high_user_id, sender_id, sender_name, content)
     SELECT LEAST(o.id, u.id), GREATEST(o.id, u.id), ' || quote_literal(:OBCY) || '::uuid, ''Obcy'', ''wcinam się''
       FROM (SELECT ' || quote_literal(:ORGANIZATOR) || '::uuid AS id) o,
            (SELECT ' || quote_literal(:UCZESTNIK) || '::uuid AS id) u');
RESET ROLE;

SELECT _sekcja('RLS: blokady i zgłoszenia (migracja 125)');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (:UCZESTNIK::uuid, :ORGANIZATOR::uuid);
SELECT _oczekuj('zakładam własną blokadę i ją widzę',
                (SELECT count(*) FROM user_blocks), 1);

-- Po zablokowaniu ŻADNA ze stron nie napisze — kanał działający w jedną stronę
-- jest gorszy niż brak blokady, bo daje złudzenie kontaktu.
SELECT _oczekuj_odmowe('zablokowany nie napisze do blokującego',
  'INSERT INTO dm_messages (low_user_id, high_user_id, sender_id, sender_name, content)
     VALUES (LEAST(' || quote_literal(:ORGANIZATOR) || '::uuid, ' || quote_literal(:UCZESTNIK) || '::uuid),
             GREATEST(' || quote_literal(:ORGANIZATOR) || '::uuid, ' || quote_literal(:UCZESTNIK) || '::uuid),
             ' || quote_literal(:UCZESTNIK) || '::uuid, ''Ula'', ''jednak napiszę'')');

SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('zablokowany NIE WIDZI, że został zablokowany',
                (SELECT count(*) FROM user_blocks), 0);
SELECT _oczekuj('historia sprzed blokady zostaje widoczna obu stronom',
                (SELECT count(*) FROM dm_messages), 1);

-- Zgłoszenia są tylko do zapisu: możliwość sprawdzenia „czy ktoś mnie zgłosił"
-- zamieniłaby narzędzie ochrony w narzędzie nacisku.
INSERT INTO user_reports (reporter_id, reported_id, powod)
VALUES (:ORGANIZATOR::uuid, :OBCY::uuid, 'spam w rozmowie');
SELECT _oczekuj('nikt nie czyta zgłoszeń — także własnych',
                (SELECT count(*) FROM user_reports), 0);
RESET ROLE;

SELECT _sekcja('Prywatne kolumny składu (migracja 127)');

-- Polityka na `event_participants` nadal ma `USING (true)` — skład meczu jest
-- publiczny i taki ma zostać. Granicą są tu UPRAWNIENIA KOLUMNOWE: e-mail
-- gościa, telefony i tokeny wychodzą z listy czytelnej przez API. Postgres
-- odpowiada na to wyjątkiem `insufficient_privilege`, nie pustym wynikiem,
-- więc sprawdzamy tym samym pomocnikiem co odbite zapisy.
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj_odmowe('anon NIE czyta e-maila gościa',
  format('SELECT guest_email FROM event_participants WHERE event_id = %L', :MECZ));
SELECT _oczekuj_odmowe('anon NIE czyta tokenu przejęcia wpisu',
  format('SELECT claim_token FROM event_participants WHERE event_id = %L', :MECZ));
SELECT _oczekuj_odmowe('anon NIE czyta telefonu uczestnika',
  format('SELECT phone FROM event_participants WHERE event_id = %L', :MECZ));
-- `select('*')` też ma się wywalić: to jest ta zmiana, przez którą kod musi
-- wymieniać kolumny z nazwy (patrz kolejność wdrożenia w migracji 127).
SELECT _oczekuj_odmowe('anon NIE pobierze całego wiersza przez select(*)',
  format('SELECT * FROM event_participants WHERE event_id = %L', :MECZ));
-- ...ale sam skład zostaje publiczny. Bez tej asercji łatwo „naprawić"
-- wyciek, zamykając przy okazji stronę meczu dla zaproszonych.
SELECT _oczekuj('anon NADAL czyta skład (imię, rola, rezerwa)',
                (SELECT count(*) FROM (
                   SELECT name, is_reserve, is_goalkeeper, pending_approval
                     FROM event_participants WHERE event_id = :MECZ::uuid) s), 2);
RESET ROLE;

-- Zalogowany obcy jest w tej samej sytuacji co niezalogowany: token wpisu
-- gościa wydaje wyłącznie funkcja `token_wpisu_goscia()`, sprawdzająca,
-- czy pytający organizuje mecz albo sam tego gościa dopisał.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('obcy zalogowany NIE czyta tokenu z wiersza',
  format('SELECT claim_token FROM event_participants WHERE event_id = %L', :MECZ));
SELECT _oczekuj('obcy nie dostaje tokenu z funkcji',
                (SELECT count(*) FROM (
                   SELECT token_wpisu_goscia(p.id) AS t
                     FROM event_participants p
                    WHERE p.event_id = :MECZ::uuid AND p.is_guest) s
                  WHERE s.t IS NOT NULL), 0);
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('organizator dostaje token swojego gościa',
                (SELECT count(*) FROM (
                   SELECT token_wpisu_goscia(p.id) AS t
                     FROM event_participants p
                    WHERE p.event_id = :MECZ::uuid AND p.is_guest) s
                  WHERE s.t IS NOT NULL), 1);
RESET ROLE;

SELECT _sekcja('Własny wpis w składzie (migracja 132)');

-- PO CO. Polityka „Own participation update" (`053`) brzmi `auth.uid() =
-- user_id` i nie mówi, KTÓRE kolumny — a Postgres nie zawęża RLS do kolumn.
-- Do migracji `132` znaczyło to, że uczestnik jednym UPDATE-em wychodził
-- z poczekalni, awansował się z rezerwy ponad limit i odhaczał sobie wpłatę.
-- Asercje niżej pilnują OBU stron: że tego się nie da, i że zwykła ścieżka
-- (zmiana deklaracji, przyjęcie oferty z rezerwy) dalej działa. Bez tej drugiej
-- połowy łatwo „naprawić" wyzwalacz tak, że zablokuje wszystko.
--
-- Osobny mecz, żeby nie ruszać liczników asercji wyżej.
\set MECZ2 '''bbbbbbbb-0000-4000-8000-000000000002'''

INSERT INTO events (id, organizer_id, organizer_name, sport, field_name,
                    event_date, event_time, max_players, visibility, title, require_approval)
VALUES (:MECZ2::uuid, :ORGANIZATOR::uuid, 'Ola Organizatorka', 'piłka nożna', 'Boisko RLS 2',
        CURRENT_DATE + 5, '20:00', 1, 'public', 'Mecz do testów wpisu', true);

-- Uczestnik czeka na akceptację; obcy stoi na rezerwie ze STOJĄCĄ ofertą.
INSERT INTO event_participants (event_id, user_id, name, pending_approval)
VALUES (:MECZ2::uuid, :UCZESTNIK::uuid, 'Ula Uczestniczka', true);
INSERT INTO event_participants (event_id, user_id, name, is_reserve, claim_offered_at)
VALUES (:MECZ2::uuid, :OBCY::uuid, 'Obcy Obcy', true, now());

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);

SELECT _oczekuj_odmowe('uczestnik NIE wyjdzie sam z poczekalni', format(
  'UPDATE event_participants SET pending_approval = false
     WHERE event_id = %L AND user_id = %L', :MECZ2, :UCZESTNIK));

SELECT _oczekuj_odmowe('uczestnik NIE odhaczy sobie wpłaty', format(
  'UPDATE event_participants SET has_paid = true
     WHERE event_id = %L AND user_id = %L', :MECZ2, :UCZESTNIK));

SELECT _oczekuj_odmowe('uczestnik NIE przypisze się do drużyny', format(
  'UPDATE event_participants SET team = ''A''
     WHERE event_id = %L AND user_id = %L', :MECZ2, :UCZESTNIK));

-- Deklaracja własna ma dalej działać — to jest zwykła ścieżka „zmieniam
-- metodę płatności", nie obejście czegokolwiek.
UPDATE event_participants SET rsvp = 'yes', payment_method = 'blik'
 WHERE event_id = :MECZ2::uuid AND user_id = :UCZESTNIK::uuid;
SELECT _oczekuj('uczestnik ZMIENI swoją deklarację płatności',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ2::uuid AND user_id = :UCZESTNIK::uuid
                    AND payment_method = 'blik'), 1);

SELECT set_config('request.jwt.claim.sub', :OBCY, false);

-- Rezerwowy ZE stojącą ofertą wchodzi do składu — `acceptReserveClaim()`.
UPDATE event_participants SET is_reserve = false, claim_offered_at = NULL
 WHERE event_id = :MECZ2::uuid AND user_id = :OBCY::uuid;
SELECT _oczekuj('rezerwowy PRZYJMIE stojącą ofertę zwolnionego miejsca',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ2::uuid AND user_id = :OBCY::uuid
                    AND NOT is_reserve), 1);

-- …a bez oferty już nie. Cofamy go na rezerwę jako organizator i próbujemy.
RESET ROLE;
UPDATE event_participants SET is_reserve = true, claim_offered_at = NULL, claim_passed = false
 WHERE event_id = :MECZ2::uuid AND user_id = :OBCY::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);

SELECT _oczekuj_odmowe('rezerwowy BEZ oferty NIE awansuje się sam', format(
  'UPDATE event_participants SET is_reserve = false
     WHERE event_id = %L AND user_id = %L', :MECZ2, :OBCY));

SELECT _oczekuj_odmowe('rezerwowy NIE wystawi sobie oferty miejsca', format(
  'UPDATE event_participants SET claim_offered_at = now()
     WHERE event_id = %L AND user_id = %L', :MECZ2, :OBCY));

-- INSERT: spreparowany wiersz ma zostać ZNORMALIZOWANY, nie odbity — inaczej
-- padłoby „Obserwuję" (`joinEventMaybe`), które też wstawia wiersz wprost.
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
INSERT INTO event_participants (event_id, user_id, name, is_reserve, pending_approval, has_paid, is_captain)
VALUES (:MECZ2::uuid, :CZLONEK::uuid, 'Czarek Członek', false, false, true, true);
SELECT _oczekuj('spreparowany INSERT ląduje w poczekalni, bez wpłaty i bez kapitana',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ2::uuid AND user_id = :CZLONEK::uuid
                    AND pending_approval AND NOT has_paid AND NOT is_captain), 1);
RESET ROLE;

SELECT _sekcja('Uczestnik dopisuje gościa, gdy organizator pozwolił (migracja 132)');

-- PO CO. Przełącznik `allow_guest_adds` nie działał NIGDY: polityka INSERT
-- dopuszczała `auth.uid() = user_id`, a wiersz gościa ma `user_id IS NULL`,
-- więc warunek wychodził NULL. Organizator włączał przełącznik, aplikacja
-- mówiła „Uczestnicy mogą teraz dodawać gości", a uczestnik po kliknięciu
-- „Dodaj" dostawał komunikat o polityce.
\set MECZ3 '''bbbbbbbb-0000-4000-8000-000000000003'''

INSERT INTO events (id, organizer_id, organizer_name, sport, field_name,
                    event_date, event_time, max_players, visibility, title, allow_guest_adds)
VALUES (:MECZ3::uuid, :ORGANIZATOR::uuid, 'Ola Organizatorka', 'piłka nożna', 'Boisko RLS 3',
        CURRENT_DATE + 5, '20:00', 10, 'public', 'Mecz z gośćmi od uczestników', true);
INSERT INTO event_participants (event_id, user_id, name)
VALUES (:MECZ3::uuid, :UCZESTNIK::uuid, 'Ula Uczestniczka');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
INSERT INTO event_participants (event_id, user_id, name, is_guest, added_by)
VALUES (:MECZ3::uuid, NULL, 'Kolega z pracy', true, :UCZESTNIK::uuid);
SELECT _oczekuj('uczestnik DOPISZE gościa, gdy przełącznik jest włączony',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ3::uuid AND is_guest), 1);

SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('gościa NIE dopisze ktoś spoza składu', format(
  'INSERT INTO event_participants (event_id, user_id, name, is_guest, added_by)
   VALUES (%L, NULL, ''Obcy gość'', true, %L)', :MECZ3, :OBCY));
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);

SELECT _oczekuj_odmowe('gościa NIE dopisze się na mecz z wyłączonym przełącznikiem', format(
  'INSERT INTO event_participants (event_id, user_id, name, is_guest, added_by)
   VALUES (%L, NULL, ''Kolega'', true, %L)', :MECZ, :UCZESTNIK));
RESET ROLE;

SELECT _sekcja('Kolumny, które CZYTA aplikacja, są czytelne (migracje 127 i dalsze)');

-- TA SEKCJA POWSTAŁA Z BŁĘDU. Migracja `127` zamieniła tabelowy GRANT SELECT na
-- uprawnienia KOLUMNOWE, żeby ukryć `guest_email`, telefony i `claim_token`.
-- Skutek uboczny, o którym łatwo zapomnieć: każda NOWA kolumna dziedziczy
-- tabelowe INSERT i UPDATE, ale NIE dostaje SELECT-a — bo tego już na poziomie
-- tabeli nie ma. Migracja `135` dodała `oferta_wygasla_at` i grantu nie nadała,
-- więc `getEvent()` dostawałoby 403 i STRONA MECZU PRZESTAŁABY SIĘ WCZYTYWAĆ.
-- Objaw byłby przy tym mylący: kolumna istnieje, `psql` ją czyta, a wywraca się
-- wyłącznie ruch przez PostgREST-a.
--
-- Lista niżej to dokładnie to, co wymienia `select()` w `getEvent()`
-- (`lib/events.ts`). Dokładasz kolumnę do tamtego zapytania → dokładasz ją tutaj
-- i nadajesz GRANT w migracji.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('aplikacja czyta wszystkie kolumny składu, których potrzebuje',
  (SELECT count(*) FROM (
     SELECT id, event_id, user_id, name, is_guest, created_at, has_paid, is_reserve,
            team, paid_amount, is_captain, added_by, is_goalkeeper, pending_approval,
            rsvp, payment_method, has_sports_card, sports_card_provider,
            claim_offered_at, claim_passed, oferta_wygasla_at, ma_guest_email,
            claimed_at, zapisano_at
       FROM event_participants WHERE event_id = :MECZ::uuid) s), 2);
RESET ROLE;

-- Druga strona tej samej reguły: to, co `127` ukryło, MA zostać ukryte.
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj_odmowe('nowa kolumna nie otwiera drogi do e-maila gościa',
  format('SELECT guest_email, oferta_wygasla_at FROM event_participants WHERE event_id = %L', :MECZ));
RESET ROLE;

SELECT _sekcja('Kolejka rezerwowa i anulowanie prośby (migracja 135)');

-- ODPUSZCZENIE vs WYGAŚNIĘCIE to dwie różne rzeczy i mają dawać różny skutek:
-- kto odmówił świadomie, wypada z kolejki; kto nie zdążył odpowiedzieć, wraca
-- na jej koniec. Do `135` obie ścieżki ustawiały `claim_passed` i wykluczały
-- z kolejki na zawsze — a okno „Odpuszczasz to miejsce?" obiecywało coś wprost
-- przeciwnego.
--
-- Mecz z jednym wolnym miejscem: dwie osoby w składzie, dwie na rezerwie.
\set MECZ4 '''bbbbbbbb-0000-4000-8000-000000000004'''
INSERT INTO events (id, organizer_id, organizer_name, sport, field_name, event_date,
                    event_time, max_players, visibility, reserve_claim_minutes)
-- 3 miejsca, 2 osoby w składzie: JEDNO wolne, czyli dokładnie stan po czyimś
-- wypisaniu się. Bez wolnego miejsca `sync_reserve_claim()` nie ma czego
-- oferować i cała sekcja sprawdzałaby ciszę.
VALUES (:MECZ4::uuid, :ORGANIZATOR::uuid, 'Ola Organizatorka', 'piłka nożna', 'Boisko RLS 4',
        CURRENT_DATE + 5, '20:00', 3, 'public', 180);

INSERT INTO event_participants (event_id, user_id, name, is_reserve, zapisano_at) VALUES
  (:MECZ4::uuid, :ORGANIZATOR::uuid, 'Ola Organizatorka', false, now() - interval '5 hours'),
  (:MECZ4::uuid, :CZLONEK::uuid,     'Czesiek Członek',   false, now() - interval '4 hours'),
  (:MECZ4::uuid, :UCZESTNIK::uuid,   'Ula Uczestniczka',  true,  now() - interval '3 hours'),
  (:MECZ4::uuid, :OBCY::uuid,        'Obcy Rezerwowy',    true,  now() - interval '2 hours');

-- Wygasła oferta: Ula dostała ofertę cztery godziny temu, okno to 180 minut.
UPDATE event_participants SET claim_offered_at = now() - interval '4 hours'
 WHERE event_id = :MECZ4::uuid AND user_id = :UCZESTNIK::uuid;
SELECT sync_reserve_claim(:MECZ4::uuid);

SELECT _oczekuj('wygaśnięcie NIE ustawia claim_passed — to nie była odmowa',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ4::uuid AND user_id = :UCZESTNIK::uuid
                    AND claim_passed = false), 1);
SELECT _oczekuj('wygaśnięcie ZNACZY wpis czasem, czyli spycha na koniec kolejki',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ4::uuid AND user_id = :UCZESTNIK::uuid
                    AND oferta_wygasla_at IS NOT NULL), 1);
SELECT _oczekuj('gracz dowiaduje się, że czas minął — dotąd znikał z kolejki w ciszy',
                (SELECT count(*) FROM notifications
                  WHERE user_id = :UCZESTNIK::uuid AND type = 'oferta_wygasla'), 1);
SELECT _oczekuj('miejsce poszło do NASTĘPNEJ osoby z kolejki',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ4::uuid AND user_id = :OBCY::uuid
                    AND claim_offered_at IS NOT NULL), 1);

-- Obcy też nie odpowiada. Teraz kolejka ma wybrać Ulę PONOWNIE — bo została
-- w niej, tylko na końcu. To jest cała różnica wprowadzona przez `135`.
UPDATE event_participants SET claim_offered_at = now() - interval '4 hours'
 WHERE event_id = :MECZ4::uuid AND user_id = :OBCY::uuid;
SELECT sync_reserve_claim(:MECZ4::uuid);
SELECT _oczekuj('kto nie zdążył, dostaje KOLEJNĄ ofertę — nie wypadł z kolejki',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ4::uuid AND user_id = :UCZESTNIK::uuid
                    AND claim_offered_at IS NOT NULL), 1);

-- Świadome „Odpuszczam" (frontend: `declineReserveClaim`) — wypada NA STAŁE.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
UPDATE event_participants SET claim_offered_at = NULL, claim_passed = true
 WHERE event_id = :MECZ4::uuid AND user_id = :UCZESTNIK::uuid;
RESET ROLE;
SELECT sync_reserve_claim(:MECZ4::uuid);
SELECT _oczekuj('kto ODPUŚCIŁ, nie dostaje kolejnej oferty',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ4::uuid AND user_id = :UCZESTNIK::uuid
                    AND claim_offered_at IS NOT NULL), 0);

-- `oferta_wygasla_at` ustawia Bojo, nie przeglądarka: bez tej bramki gracz
-- wracałby na początek kolejki jednym UPDATE-em z konsoli.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('gracz NIE wyzeruje sobie miejsca w kolejce', format(
  'UPDATE event_participants SET oferta_wygasla_at = NULL
    WHERE event_id = %L AND user_id = %L', :MECZ4, :OBCY));
RESET ROLE;

-- ANULOWANIE WŁASNEJ PROŚBY to nie odrzucenie przez organizatora (migracja 135).
\set MECZ5 '''bbbbbbbb-0000-4000-8000-000000000005'''
INSERT INTO events (id, organizer_id, organizer_name, sport, field_name, event_date,
                    event_time, max_players, visibility, require_approval)
VALUES (:MECZ5::uuid, :ORGANIZATOR::uuid, 'Ola Organizatorka', 'piłka nożna', 'Boisko RLS 5',
        CURRENT_DATE + 5, '20:00', 10, 'public', true);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
INSERT INTO event_participants (event_id, user_id, name, pending_approval)
VALUES (:MECZ5::uuid, :CZLONEK::uuid, 'Czesiek Członek', true);
DELETE FROM event_participants WHERE event_id = :MECZ5::uuid AND user_id = :CZLONEK::uuid;
RESET ROLE;

SELECT _oczekuj('kto sam wycofał prośbę, NIE dostaje „organizator nie przyjął"',
                (SELECT count(*) FROM notifications
                  WHERE user_id = :CZLONEK::uuid AND type = 'prosba_odrzucona'
                    AND event_id = :MECZ5::uuid), 0);

-- Kontrola w drugą stronę: odrzucenie PRZEZ ORGANIZATORA nadal powiadamia.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
INSERT INTO event_participants (event_id, user_id, name, pending_approval)
VALUES (:MECZ5::uuid, :CZLONEK::uuid, 'Czesiek Członek', true);
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
DELETE FROM event_participants WHERE event_id = :MECZ5::uuid AND user_id = :CZLONEK::uuid;
RESET ROLE;

SELECT _oczekuj('odrzucenie przez organizatora nadal powiadamia gracza',
                (SELECT count(*) FROM notifications
                  WHERE user_id = :CZLONEK::uuid AND type = 'prosba_odrzucona'
                    AND event_id = :MECZ5::uuid), 1);

SELECT _sekcja('ZNANE, ŚWIADOMIE OTWARTE (nie regresje — stan do domknięcia)');

-- Te asercje pilnują STANU FAKTYCZNEGO, nie stanu docelowego. Gdy ktoś domknie
-- którąś z tych polityk, test tutaj spadnie — i to jest sygnał do zmiany
-- oczekiwania w tym pliku, a nie do cofania poprawki. Bez nich rozmowa o tym,
-- co jeszcze jest otwarte, opiera się na pamięci.
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('OTWARTE: mecz prywatny czyta każdy (events USING true)',
                (SELECT count(*) FROM events WHERE id = :MECZ::uuid), 1);
-- Skład (imiona, role, rezerwa) czyta każdy — polityka wierszowa nadal
-- `USING (true)`. Token i e-mail gościa już NIE: to załatwiła migracja `127`
-- uprawnieniami kolumnowymi, asercje wyżej.
SELECT _oczekuj('OTWARTE: skład meczu prywatnego czyta każdy (event_participants USING true)',
                (SELECT count(*) FROM event_participants WHERE event_id = :MECZ::uuid AND is_guest), 1);
RESET ROLE;

SELECT _sekcja('Gość zarządza swoim zapisem (migracja 128)');

-- NA KOŃCU PLIKU ŚWIADOMIE: ta sekcja jako jedyna KASUJE wiersz ze składu,
-- więc postawiona wyżej wywracałaby asercje liczące uczestników.
--
-- Uprawnieniem jest sam token — model jak `join_code`. Dlatego wypisanie ma
-- działać BEZ logowania, ale wyłącznie dla tokenu, który się zna.
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('podgląd wpisu przez token pokazuje stan meczu i składu',
                (SELECT count(*) FROM podejrzyj_wpis_goscia(:'token_goscia'::uuid)
                  WHERE status_meczu = 'active' AND mozna_zmieniac
                    AND w_skladzie = 2 AND max_graczy = 10 AND koszt_grosze = 1500), 1);
SELECT _oczekuj_wyjatek('zmyślony token nie wypisuje nikogo',
  'SELECT wypisz_wpis_goscia(''dddddddd-0000-4000-8000-00000000dead''::uuid)');
-- `ustaw_email_goscia` (migracja 168, Z-5) ma inny kontrakt niż wypisanie:
-- zmyślony token nie jest błędem, tylko zwyczajnym „nie" — tak samo jak dla
-- kogoś, kto próbuje nadpisać już ustawiony adres (poczta-goscia.sql).
SELECT _oczekuj('zmyślony token nie ustawia adresu (ustaw_email_goscia)',
                (SELECT CASE WHEN ustaw_email_goscia(
                   'dddddddd-0000-4000-8000-00000000dead'::uuid, 'x@y.pl') THEN 1 ELSE 0 END), 0);
SELECT _oczekuj('wypisanie przez własny token zwraca mecz',
                (SELECT count(*) FROM (
                   SELECT wypisz_wpis_goscia(:'token_goscia'::uuid)) s), 1);
SELECT _oczekuj('po wypisaniu gościa nie ma już w składzie',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ::uuid AND is_guest), 0);
RESET ROLE;

-- ---------------------------------------------------------------------------
-- Turniej — ściana logowania i uprawnienia (migracja 145)
--
-- PO CO OSOBNE DANE. Sekcje wyżej dzielą jeden mecz i cztery tożsamości;
-- turniej ma inny kształt relacji (organizator/współorganizator/prowadzący/
-- kapitan/zawodnik, nie organizator/uczestnik), więc dostaje własny fixture.
-- `:OBCY` jest reużyty z fixture'u meczowego — rola „ktoś z zewnątrz, zero
-- związku z danymi" jest identyczna w obu kontekstach.
-- ---------------------------------------------------------------------------
\set T_ORGANIZATOR '''eeeeeeee-0000-4000-8000-000000000001'''
\set T_KAPITAN1     '''eeeeeeee-0000-4000-8000-000000000002'''
\set T_KAPITAN2     '''eeeeeeee-0000-4000-8000-000000000003'''
\set T_PROWADZACY   '''eeeeeeee-0000-4000-8000-000000000004'''
\set TURNIEJ           '''ffffffff-0000-4000-8000-000000000001'''
\set TURNIEJ_ZAMKNIETY '''ffffffff-0000-4000-8000-000000000002'''
\set T_DRUZYNA1        '''ffffffff-0000-4000-8000-000000000003'''
\set T_DRUZYNA2        '''ffffffff-0000-4000-8000-000000000004'''

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
  (:T_ORGANIZATOR::uuid, 'rls-turniej-organizator@example.com', now(), '{"display_name":"Tola Turniejowa"}'::jsonb),
  (:T_KAPITAN1::uuid,    'rls-turniej-kapitan1@example.com',    now(), '{"display_name":"Karol Kapitan"}'::jsonb),
  (:T_KAPITAN2::uuid,    'rls-turniej-kapitan2@example.com',    now(), '{"display_name":"Kasia Kapitanka"}'::jsonb),
  (:T_PROWADZACY::uuid,  'rls-turniej-prowadzacy@example.com',  now(), '{"display_name":"Piotr Prowadzący"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu) VALUES
  (:TURNIEJ::uuid, :T_ORGANIZATOR::uuid, 'Turniej do testów RLS', 'piłka nożna', 'zapisy', CURRENT_DATE + 10),
  (:TURNIEJ_ZAMKNIETY::uuid, :T_ORGANIZATOR::uuid, 'Turniej zamknięty do testów RLS', 'piłka nożna', 'trwa', CURRENT_DATE - 1);

INSERT INTO turniej_druzyny (id, turniej_id, nazwa, kapitan_id, status, kontakt_telefon, kontakt_email) VALUES
  (:T_DRUZYNA1::uuid, :TURNIEJ::uuid, 'Drużyna Jeden', :T_KAPITAN1::uuid, 'zgloszona', '500100200', 'kapitan1@example.com'),
  (:T_DRUZYNA2::uuid, :TURNIEJ::uuid, 'Drużyna Dwa',   :T_KAPITAN2::uuid, 'zgloszona', '500300400', 'kapitan2@example.com');

-- Drużyna 1 ma kapitana i DWA wolne wpisy składu bez `user_id` — dopisane
-- przez kapitana z samego imienia, czekające na „to ja" kogoś z linku.
INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, user_id, imie, kapitan) VALUES
  (:T_DRUZYNA1::uuid, :TURNIEJ::uuid, :T_KAPITAN1::uuid, 'Karol Kapitan', true),
  (:T_DRUZYNA1::uuid, :TURNIEJ::uuid, NULL, 'Wolny Wpis Jeden', false),
  (:T_DRUZYNA1::uuid, :TURNIEJ::uuid, NULL, 'Wolny Wpis Dwa', false);
INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, user_id, imie, kapitan) VALUES
  (:T_DRUZYNA2::uuid, :TURNIEJ::uuid, :T_KAPITAN2::uuid, 'Kasia Kapitanka', true);

SELECT id AS wolny_wpis_1 FROM turniej_zawodnicy
 WHERE druzyna_id = :T_DRUZYNA1::uuid AND imie = 'Wolny Wpis Jeden' \gset
SELECT id AS wolny_wpis_2 FROM turniej_zawodnicy
 WHERE druzyna_id = :T_DRUZYNA1::uuid AND imie = 'Wolny Wpis Dwa' \gset

SELECT _sekcja('Turniej: niezalogowany (migracja 145)');

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany czyta turnieje (obie edycje)',
                (SELECT count(*) FROM turnieje WHERE id IN (:TURNIEJ::uuid, :TURNIEJ_ZAMKNIETY::uuid)), 2);
SELECT _oczekuj('niezalogowany czyta listę drużyn (same nazwy)',
                (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = :TURNIEJ::uuid), 2);
-- Od 209 (decyzja właściciela 2026-12-10) skład jest publiczny.
SELECT _oczekuj('niezalogowany widzi skład drużyn (od 209)',
                (SELECT count(*) FROM turniej_zawodnicy WHERE turniej_id = :TURNIEJ::uuid), 4);
SELECT _oczekuj_odmowe('niezalogowany nie dopisze zawodnika', format(
  'INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie) VALUES (%L, %L, %L)',
  :T_DRUZYNA1, :TURNIEJ, 'Gosc Wpis'));
SELECT _oczekuj('niezalogowany nie widzi listy uprawnionych osób',
                (SELECT count(*) FROM turniej_osoby WHERE turniej_id = :TURNIEJ::uuid), 0);
SELECT _oczekuj_odmowe('niezalogowany nie przeczyta telefonu kapitana (kolumna odebrana grantem)',
  format('SELECT kontakt_telefon FROM turniej_druzyny WHERE id = %L', :T_DRUZYNA1));
RESET ROLE;

SELECT _sekcja('Turniej: obcy zalogowany, zero związku z turniejem (migracja 145)');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy zalogowany widzi cały skład',
                (SELECT count(*) FROM turniej_zawodnicy WHERE turniej_id = :TURNIEJ::uuid), 4);
SELECT _oczekuj_odmowe('obcy zalogowany też nie przeczyta telefonu kapitana',
  format('SELECT kontakt_telefon FROM turniej_druzyny WHERE id = %L', :T_DRUZYNA1));
SELECT _oczekuj_odmowe('obcy nie dopisze zawodnika do cudzej drużyny', format(
  'INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie) VALUES (%L, %L, %L)',
  :T_DRUZYNA1, :TURNIEJ, 'Wcinam się'));
SELECT _oczekuj_odmowe('obcy nie zgłosi drużyny do turnieju z zamkniętymi zapisami', format(
  'INSERT INTO turniej_druzyny (turniej_id, nazwa, kapitan_id) VALUES (%L, %L, %L)',
  :TURNIEJ_ZAMKNIETY, 'Spóźnialscy', :OBCY));

-- NIE `_oczekuj_odmowe`: obcy nie jest właścicielem wiersza, więc USING
-- polityki „Druzyne edytuje kapitan" filtruje go do ZERA dopasowanych wierszy
-- — Postgres kończy to jako zwykłe „UPDATE 0", bez wyjątku (to nie jest
-- naruszenie WITH CHECK na nowym wierszu, tylko brak widoczności wiersza
-- istniejącego). Sprawdzamy więc wprost skutek, nie wyjątek.
UPDATE turniej_druzyny SET status = 'przyjeta' WHERE id = :T_DRUZYNA1::uuid;
RESET ROLE;
SELECT _oczekuj('obcy nie przyjął cudzej drużyny — status bez zmian',
                (SELECT count(*) FROM turniej_druzyny
                  WHERE id = :T_DRUZYNA1::uuid AND status = 'zgloszona'), 1);

SELECT _sekcja('Turniej: kapitan drużyny zarządza WŁASNYM składem (migracja 145)');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie) VALUES (:T_DRUZYNA1::uuid, :TURNIEJ::uuid, 'Nowy Zawodnik');
RESET ROLE;
SELECT _oczekuj('kapitan dopisał zawodnika do WŁASNEJ drużyny',
                (SELECT count(*) FROM turniej_zawodnicy
                  WHERE druzyna_id = :T_DRUZYNA1::uuid AND imie = 'Nowy Zawodnik'), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
SELECT _oczekuj_odmowe('kapitan D1 nie dopisze zawodnika do CUDZEJ drużyny (D2)', format(
  'INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie) VALUES (%L, %L, %L)',
  :T_DRUZYNA2, :TURNIEJ, 'Podrzutek'));
RESET ROLE;

-- Zamknięcie dziury: polityka „Druzyne edytuje kapitan" (RLS, wiersz)
-- pozwala kapitanowi zmienić DOWOLNĄ kolumnę własnej drużyny — w tym
-- `status`. Wyzwalacz `pilnuj_wlasnej_druzyny` (145) ma to zablokować:
-- zapis PRZECHODZI (żadnego wyjątku), ale `status` wraca do poprzedniej
-- wartości. Ta sama klasa błędu, którą migracja `132` naprawiała
-- w `event_participants` — „uczestnik zmienia DEKLARACJĘ, nie MIEJSCE".
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
UPDATE turniej_druzyny SET status = 'przyjeta' WHERE id = :T_DRUZYNA1::uuid;
RESET ROLE;
SELECT _oczekuj('ZAMKNIĘTE: kapitan NIE może sam przyjąć swojej drużyny (trigger pilnuj_wlasnej_druzyny)',
                (SELECT count(*) FROM turniej_druzyny
                  WHERE id = :T_DRUZYNA1::uuid AND status = 'zgloszona'), 1);

SELECT _sekcja('Turniej: organizator i prowadzący bez pełnych uprawnień (migracja 145)');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj('organizator czyta kontakty obu drużyn przez turniej_kontakty()',
                (SELECT count(*) FROM turniej_kontakty(:TURNIEJ::uuid)), 2);
INSERT INTO turniej_osoby (turniej_id, user_id) VALUES (:TURNIEJ::uuid, :T_PROWADZACY::uuid);
RESET ROLE;
SELECT _oczekuj('organizator nadał uprawnienie prowadzącemu (domyślnie moze_prowadzic)',
                (SELECT count(*) FROM turniej_osoby
                  WHERE turniej_id = :TURNIEJ::uuid AND user_id = :T_PROWADZACY::uuid
                    AND moze_prowadzic AND NOT moze_edytowac AND NOT moze_zarzadzac_druzynami), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
SELECT _oczekuj('prowadzący BEZ moze_edytowac nie widzi kontaktów kapitanów',
                (SELECT count(*) FROM turniej_kontakty(:TURNIEJ::uuid)), 0);
SELECT _oczekuj_odmowe('prowadzący nie nada uprawnień komuś innemu', format(
  'INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac) VALUES (%L, %L, true)',
  :TURNIEJ, :OBCY));
RESET ROLE;

SELECT _sekcja('Turniej: przestawianie meczów w terminarzu (migracja 233)');

INSERT INTO turniej_mecze (id, turniej_id, numer, faza, druzyna_a_id, druzyna_b_id, zaplanowany_at) VALUES
  ('dddddddd-0233-4000-8000-000000000001', :TURNIEJ::uuid, 901, 'liga', :T_DRUZYNA1::uuid, :T_DRUZYNA2::uuid, '2030-01-01 10:00+00'),
  ('dddddddd-0233-4000-8000-000000000002', :TURNIEJ::uuid, 902, 'liga', :T_DRUZYNA2::uuid, :T_DRUZYNA1::uuid, '2030-01-01 11:00+00');
\set ZAMIANA '''[{"id":"dddddddd-0233-4000-8000-000000000001","numer":902,"zaplanowanyAt":"2030-01-01T11:00:00Z"},{"id":"dddddddd-0233-4000-8000-000000000002","numer":901,"zaplanowanyAt":"2030-01-01T10:00:00Z"}]'''

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('obcy nie przestawi meczów',
  format('SELECT zapisz_kolejnosc_meczow(%L, %L)', :TURNIEJ, :ZAMIANA));
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
SELECT _oczekuj_odmowe('kapitan nie przestawi meczów',
  format('SELECT zapisz_kolejnosc_meczow(%L, %L)', :TURNIEJ, :ZAMIANA));
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj('organizator zamienia dwa mecze jednym zapisem',
  zapisz_kolejnosc_meczow(:TURNIEJ::uuid, :ZAMIANA::jsonb, '[]'::jsonb, true)::bigint, 2);
SELECT _oczekuj('numery i godziny zamienione',
  (SELECT count(*) FROM turniej_mecze WHERE (id, numer, zaplanowany_at) IN (
    ('dddddddd-0233-4000-8000-000000000001'::uuid, 902, '2030-01-01 11:00+00'::timestamptz),
    ('dddddddd-0233-4000-8000-000000000002'::uuid, 901, '2030-01-01 10:00+00'::timestamptz))), 2);
RESET ROLE;
SELECT _oczekuj('kapitan dostaje jedno powiadomienie o zmianie',
  (SELECT count(*) FROM notifications WHERE user_id = :T_KAPITAN1::uuid
     AND type = 'turniej_zmiana_terminu' AND turniej_id = :TURNIEJ::uuid), 1);
-- „odwolany”, nie „trwa”: start meczu uruchamia cały turniej (190) i psuje asercje niżej.
UPDATE turniej_mecze SET status = 'odwolany' WHERE id = 'dddddddd-0233-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
DO $$
BEGIN
  PERFORM zapisz_kolejnosc_meczow('ffffffff-0000-4000-8000-000000000001',
    '[{"id":"dddddddd-0233-4000-8000-000000000001","numer":901,"zaplanowanyAt":"2030-01-01T10:00:00Z"},{"id":"dddddddd-0233-4000-8000-000000000002","numer":902,"zaplanowanyAt":"2030-01-01T11:00:00Z"}]');
EXCEPTION WHEN raise_exception THEN NULL;  -- oczekiwane: „Terminarz zmienił się w międzyczasie”
END $$;
RESET ROLE;
SELECT _oczekuj('mecz, który już nie czeka, odrzuca cały zapis: drugi mecz też stoi',
  (SELECT count(*) FROM turniej_mecze WHERE id = 'dddddddd-0233-4000-8000-000000000002' AND numer = 901), 1);
DELETE FROM turniej_mecze WHERE id IN ('dddddddd-0233-4000-8000-000000000001', 'dddddddd-0233-4000-8000-000000000002');

SELECT _sekcja('Turniej: „To ja” przy wolnym wpisie składu (migracje 145, 199)');

-- NA KOŃCU SEKCJI ŚWIADOMIE: mutuje skład i kończy wyjątkiem, tak samo jak
-- „Gość zarządza swoim zapisem" niżej kończy plik.
--
-- Do `199` przypięcie szło polityką „Przypisz sie do wolnego wpisu”, która
-- przepuszczała zmianę DOWOLNYCH kolumn wolnego wiersza (także `druzyna_id`).
-- Dziś jedyną drogą jest `przejmij_wpis_zawodnika()`: od razu, bez zatwierdzenia,
-- ale WYŁĄCZNIE `user_id` i bez uprawnień kapitana.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
UPDATE turniej_zawodnicy SET user_id = :OBCY::uuid, druzyna_id = :T_DRUZYNA2::uuid
 WHERE id = :'wolny_wpis_1'::uuid AND user_id IS NULL;
RESET ROLE;
SELECT _oczekuj('bezpośredni UPDATE wolnego wpisu NIC nie zmienia (polityka zniknęła)',
                (SELECT count(*) FROM turniej_zawodnicy
                  WHERE id = :'wolny_wpis_1'::uuid AND user_id IS NULL
                    AND druzyna_id = :T_DRUZYNA1::uuid), 1);

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj_odmowe('niezalogowany nie przejmie wpisu',
  format('SELECT przejmij_wpis_zawodnika(%L)', :'wolny_wpis_1'));
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT przejmij_wpis_zawodnika(:'wolny_wpis_1'::uuid);
RESET ROLE;
SELECT _oczekuj('obcy przypisał się do wolnego wpisu od razu, bez prośby',
                (SELECT count(*) FROM turniej_zawodnicy
                  WHERE id = :'wolny_wpis_1'::uuid AND user_id = :OBCY::uuid), 1);
SELECT _oczekuj('przypięcie NIE daje kapitana (kapitan_id bez zmian)',
                (SELECT count(*) FROM turniej_druzyny
                  WHERE id = :T_DRUZYNA1::uuid AND kapitan_id = :T_KAPITAN1::uuid), 1);
SELECT _oczekuj('kapitan dostaje informację, że ktoś się przypiął',
                (SELECT count(*) FROM notifications
                  WHERE user_id = :T_KAPITAN1::uuid AND type = 'turniej_to_ja'), 1);
SELECT _oczekuj('ślad w prośbach: to_ja, od razu przyjęta',
                (SELECT count(*) FROM turniej_prosby
                  WHERE zawodnik_id = :'wolny_wpis_1'::uuid AND typ = 'to_ja' AND status = 'przyjeta'), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('ta sama osoba nie zajmie DRUGIEGO wolnego wpisu w tym samym turnieju',
  format('SELECT przejmij_wpis_zawodnika(%L)', :'wolny_wpis_2'));
-- Odpinanie: nie sam zainteresowany i nie obcy — kapitan albo organizator.
SELECT _oczekuj_wyjatek('zawodnik bez kapitanatu nie odepnie konta',
  format('SELECT odlacz_konto_zawodnika(%L)', :'wolny_wpis_2'));
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN2, false);
SELECT _oczekuj_wyjatek('kapitan INNEJ drużyny nie odepnie konta',
  format('SELECT odlacz_konto_zawodnika(%L)', :'wolny_wpis_1'));
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
SELECT odlacz_konto_zawodnika(:'wolny_wpis_1'::uuid);
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT przejmij_wpis_zawodnika(:'wolny_wpis_1'::uuid);
RESET ROLE;
SELECT _oczekuj('kapitan odpiął, a gracz przypiął się ponownie',
                (SELECT count(*) FROM turniej_zawodnicy
                  WHERE id = :'wolny_wpis_1'::uuid AND user_id = :OBCY::uuid), 1);
SELECT _oczekuj('drugi wolny wpis zostaje faktycznie wolny',
                (SELECT count(*) FROM turniej_zawodnicy
                  WHERE id = :'wolny_wpis_2'::uuid AND user_id IS NULL), 1);

-- Pasek na stronie głównej: turniej „zapisy” startujący za 10 dni się nie
-- pokazuje, „trwa” publiczny tak; zawodnik widzi swoją drużynę.
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('pasek: niezalogowany widzi trwający publiczny turniej, nie przyszły',
                (SELECT count(*) FROM pasek_turniejow()
                  WHERE turniej_id IN (:TURNIEJ::uuid, :TURNIEJ_ZAMKNIETY::uuid)), 1);
SELECT _oczekuj('pasek: niezalogowany nie dostaje żadnej „mojej drużyny”',
                (SELECT count(*) FROM pasek_turniejow() WHERE moja_druzyna_id IS NOT NULL), 0);
RESET ROLE;

-- 212: rozegrany turniej (komplet wyników, kolumna nadal 'trwa') zostaje na
-- pasku do końca dnia ostatniego wyniku jako 'zakonczony', a dzień później
-- znika. Bez tego karta „Trwa turniej · na żywo” wisiała nad turniejem, którego
-- strona ogłaszała już koniec.
INSERT INTO turnieje (id, organizator_id, nazwa, sport, format, status, data_startu) VALUES
  ('ffffffff-0000-4000-8000-0000000002a1', :T_ORGANIZATOR::uuid, 'Rozegrany dziś', 'piłka nożna', 'puchar', 'trwa', CURRENT_DATE),
  ('ffffffff-0000-4000-8000-0000000002a2', :T_ORGANIZATOR::uuid, 'Rozegrany wczoraj', 'piłka nożna', 'puchar', 'trwa', CURRENT_DATE - 1);
INSERT INTO turniej_mecze (turniej_id, numer, faza, status, zaplanowany_at, zakonczony_at) VALUES
  ('ffffffff-0000-4000-8000-0000000002a1', 1, 'final', 'zakonczony', now(), now()),
  ('ffffffff-0000-4000-8000-0000000002a2', 1, 'final', 'zakonczony', now() - interval '1 day', now() - interval '1 day');
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('pasek: rozegrany dziś zostaje, ale jako zakończony, nie „trwa”',
                (SELECT count(*) FROM pasek_turniejow()
                  WHERE turniej_id = 'ffffffff-0000-4000-8000-0000000002a1' AND status = 'zakonczony'), 1);
SELECT _oczekuj('pasek: rozegrany wczoraj znika, choć kolumna dalej mówi „trwa”',
                (SELECT count(*) FROM pasek_turniejow()
                  WHERE turniej_id = 'ffffffff-0000-4000-8000-0000000002a2'), 0);
RESET ROLE;

SELECT _sekcja('Turniej: imienne zaproszenia do drużyny (migracja 154)');

-- Najważniejsza asercja tej sekcji to ta o ORGANIZATORZE. Decyzja właściciela
-- z 2026-09-20 brzmi: organizator turnieju NIE widzi i NIE tyka zaproszeń
-- w cudzych drużynach. Gdyby polityka użyła `czy_kapitan_druzyny()` (145) —
-- czyli funkcji o niemal identycznej nazwie, która celowo przepuszcza także
-- zarządzających turniejem — nic by się nie wywróciło i nikt by tego nie
-- zauważył. Dlatego stoi tu jawny test, a nie tylko komentarz w migracji.

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
INSERT INTO turniej_zaproszenia (druzyna_id, turniej_id, user_id, zaprosil_id)
  VALUES (:T_DRUZYNA1::uuid, :TURNIEJ::uuid, :OBCY::uuid, :T_KAPITAN1::uuid);
RESET ROLE;
SELECT _oczekuj('kapitan zaprosił kogoś do WŁASNEJ drużyny',
                (SELECT count(*) FROM turniej_zaproszenia
                  WHERE druzyna_id = :T_DRUZYNA1::uuid AND user_id = :OBCY::uuid), 1);
SELECT _oczekuj('wyzwalacz dopełnił turniej_id z drużyny, nie z tego, co przysłał klient',
                (SELECT count(*) FROM turniej_zaproszenia
                  WHERE druzyna_id = :T_DRUZYNA1::uuid AND turniej_id = :TURNIEJ::uuid), 1);
SELECT _oczekuj('zaproszony dostał powiadomienie',
                (SELECT count(*) FROM notifications
                  WHERE user_id = :OBCY::uuid AND type = 'turniej_zaproszenie_do_druzyny'), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN2, false);
SELECT _oczekuj_odmowe('kapitan D2 nie zaprosi nikogo do CUDZEJ drużyny (D1)', format(
  'INSERT INTO turniej_zaproszenia (druzyna_id, turniej_id, user_id) VALUES (%L, %L, %L)',
  :T_DRUZYNA1, :TURNIEJ, :T_PROWADZACY));
SELECT _oczekuj('kapitan D2 nie widzi zaproszeń drużyny D1',
                (SELECT count(*) FROM turniej_zaproszenia WHERE druzyna_id = :T_DRUZYNA1::uuid), 0);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj('ORGANIZATOR TURNIEJU NIE WIDZI zaproszeń w cudzej drużynie (decyzja 2026-09-20)',
                (SELECT count(*) FROM turniej_zaproszenia WHERE turniej_id = :TURNIEJ::uuid), 0);
SELECT _oczekuj_odmowe('organizator nie zaprosi nikogo do cudzej drużyny', format(
  'INSERT INTO turniej_zaproszenia (druzyna_id, turniej_id, user_id) VALUES (%L, %L, %L)',
  :T_DRUZYNA1, :TURNIEJ, :T_PROWADZACY));
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('zaproszony widzi SWOJE zaproszenie',
                (SELECT count(*) FROM turniej_zaproszenia WHERE user_id = :OBCY::uuid), 1);
UPDATE turniej_zaproszenia SET dismissed_at = now() WHERE user_id = :OBCY::uuid;
RESET ROLE;
SELECT _oczekuj('zaproszony schował swoje zaproszenie',
                (SELECT count(*) FROM turniej_zaproszenia
                  WHERE user_id = :OBCY::uuid AND dismissed_at IS NOT NULL), 1);

-- Zaproszenie gaśnie samo, gdy człowiek realnie wejdzie do drużyny — inaczej
-- karta „X zaprasza Cię do drużyny" wisiałaby na stronie głównej komuś, kto
-- w tej drużynie już gra.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
INSERT INTO turniej_zaproszenia (druzyna_id, turniej_id, user_id, zaprosil_id)
  VALUES (:T_DRUZYNA1::uuid, :TURNIEJ::uuid, :T_PROWADZACY::uuid, :T_KAPITAN1::uuid);
RESET ROLE;
INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, user_id, imie)
  VALUES (:T_DRUZYNA1::uuid, :TURNIEJ::uuid, :T_PROWADZACY::uuid, 'Piotr Prowadzący');
SELECT _oczekuj('wejście do drużyny zgasiło zaproszenie',
                (SELECT count(*) FROM turniej_zaproszenia
                  WHERE user_id = :T_PROWADZACY::uuid AND dismissed_at IS NULL), 0);

-- ---------------------------------------------------------------------------
-- Fixture: terminarz (grupy, areny, mecze) — migracja 146.
-- Reużywa TURNIEJ/T_DRUZYNA1/T_DRUZYNA2/T_ORGANIZATOR/T_PROWADZACY z sekcji
-- wyżej. Nowa tożsamość T_SEDZIA sprawdza trzecią, najwęższą drogę do
-- prowadzenia meczu: `prowadzacy_id` wpisany na JEDNYM meczu, bez żadnego
-- uprawnienia w `turniej_osoby`.
-- ---------------------------------------------------------------------------
\set T_SEDZIA '''eeeeeeee-0000-4000-8000-000000000005'''
\set T_GRUPA  '''ffffffff-0000-4000-8000-000000000005'''
\set T_MECZ1  '''ffffffff-0000-4000-8000-000000000006'''

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
  (:T_SEDZIA::uuid, 'rls-turniej-sedzia@example.com', now(), '{"display_name":"Sylwia Sędzia"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

SELECT _sekcja('Turniej: grupy i areny — czyta kazdy, zarzadza organizator (migracja 146)');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
INSERT INTO turniej_grupy (id, turniej_id, nazwa) VALUES (:T_GRUPA::uuid, :TURNIEJ::uuid, 'A');
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('obcy nie dopisze grupy do cudzego turnieju', format(
  'INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (%L, %L)', :TURNIEJ, 'B'));
RESET ROLE;

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany czyta grupy turnieju',
                (SELECT count(*) FROM turniej_grupy WHERE turniej_id = :TURNIEJ::uuid), 1);
-- Wyzwalacz `utworz_domyslna_arene` (146) odpalił się przy INSERCIE turnieju
-- w sekcji 145, a więc zanim ta migracja w ogóle istniała jako plik — to
-- migracje „od zera" w jednym przebiegu sprawiają, że fixture wyżej już
-- korzysta z reguł tej migracji.
SELECT _oczekuj('każdy nowy turniej dostał domyślną arenę „Boisko 1"',
                (SELECT count(*) FROM turniej_areny
                  WHERE turniej_id = :TURNIEJ::uuid AND nazwa = 'Boisko 1'), 1);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('obcy nie dopisze areny do cudzego turnieju', format(
  'INSERT INTO turniej_areny (turniej_id, nazwa) VALUES (%L, %L)', :TURNIEJ, 'Boisko 2'));
DELETE FROM turniej_areny WHERE turniej_id = :TURNIEJ::uuid;
RESET ROLE;
SELECT _oczekuj('obcy nie skasował domyślnej areny — USING filtruje do zera wierszy',
                (SELECT count(*) FROM turniej_areny WHERE turniej_id = :TURNIEJ::uuid), 1);

SELECT _sekcja('Turniej: kto prowadzi mecz (migracja 146)');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
INSERT INTO turniej_mecze (id, turniej_id, numer, grupa_id, druzyna_a_id, druzyna_b_id)
VALUES (:T_MECZ1::uuid, :TURNIEJ::uuid, 1, :T_GRUPA::uuid, :T_DRUZYNA1::uuid, :T_DRUZYNA2::uuid);
RESET ROLE;
SELECT _oczekuj('organizator wstawił mecz fazy grupowej',
                (SELECT count(*) FROM turniej_mecze WHERE id = :T_MECZ1::uuid), 1);

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany czyta terminarz',
                (SELECT count(*) FROM turniej_mecze WHERE turniej_id = :TURNIEJ::uuid), 1);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('obcy nie wstawi meczu do cudzego turnieju', format(
  'INSERT INTO turniej_mecze (turniej_id, numer) VALUES (%L, 99)', :TURNIEJ));
UPDATE turniej_mecze SET status = 'trwa' WHERE id = :T_MECZ1::uuid;
DELETE FROM turniej_mecze WHERE id = :T_MECZ1::uuid;
RESET ROLE;
SELECT _oczekuj('obcy nie prowadzi ani nie kasuje cudzego meczu — bez zmian',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :T_MECZ1::uuid AND status = 'zaplanowany'), 1);

-- Prowadzący ogólny (moze_prowadzic z sekcji 145, bez moze_edytowac) prowadzi
-- KAŻDY mecz turnieju — to jest różnica wobec T_SEDZIA niżej.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
UPDATE turniej_mecze SET status = 'trwa', rozpoczety_at = now() WHERE id = :T_MECZ1::uuid;
RESET ROLE;
SELECT _oczekuj('prowadzący ogólny (moze_prowadzic) rozpoczął mecz',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :T_MECZ1::uuid AND status = 'trwa'), 1);

-- Organizator oddaje TEN JEDEN mecz sędziemu bez żadnego uprawnienia w
-- turniej_osoby — najwęższa droga z nagłówka §4 migracji 146.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
UPDATE turniej_mecze SET prowadzacy_id = :T_SEDZIA::uuid WHERE id = :T_MECZ1::uuid;
RESET ROLE;

-- NIE `_oczekuj_odmowe`: to znów USING filtrujące do zera wierszy, nie
-- naruszenie WITH CHECK — ten sam wzorzec, co „obcy nie przyjął cudzej
-- drużyny" w sekcji 145 wyżej.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
UPDATE turniej_mecze SET status = 'zakonczony' WHERE id = :T_MECZ1::uuid;
RESET ROLE;
SELECT _oczekuj('obcy nadal nie prowadzi meczu, mimo że ma już prowadzacy_id — bez zmian',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :T_MECZ1::uuid AND status = 'trwa'), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_SEDZIA, false);
UPDATE turniej_mecze SET status = 'zakonczony', wynik_a = 3, wynik_b = 1,
       zwyciezca_id = :T_DRUZYNA1::uuid, zakonczony_at = now()
 WHERE id = :T_MECZ1::uuid;
RESET ROLE;
SELECT _oczekuj('sędzia przypisany DO TEGO JEDNEGO meczu zakończył go',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :T_MECZ1::uuid AND status = 'zakonczony'
                    AND zwyciezca_id = :T_DRUZYNA1::uuid), 1);

SELECT _sekcja('Turniej: zapisz_terminarz i propagacja zwycięzcy w drabince (migracja 146)');

-- Osobny, samodzielny turniej pucharowy: trzy drużyny, czyli jeden wolny los
-- w pierwszej rundzie. Sprawdza dokładnie ten mechanizm, który dwukrotna
-- ręczna weryfikacja tej migracji złapała jako błąd: wolny los ma dać
-- drużynie miejsce w finale BEZ czyjegokolwiek dodatkowego kliknięcia.
\set TD_TURNIEJ  '''ffffffff-0000-4000-8000-00000000000e'''
\set TD_A        '''ffffffff-0000-4000-8000-00000000000f'''
\set TD_B        '''ffffffff-0000-4000-8000-000000000010'''
\set TD_C        '''ffffffff-0000-4000-8000-000000000011'''
\set TD_POLFINAL '''ffffffff-0000-4000-8000-000000000012'''
\set TD_BYE      '''ffffffff-0000-4000-8000-000000000013'''
\set TD_FINAL    '''ffffffff-0000-4000-8000-000000000014'''

INSERT INTO turnieje (id, organizator_id, nazwa, sport, format, status, data_startu)
VALUES (:TD_TURNIEJ::uuid, :T_ORGANIZATOR::uuid, 'Turniej drabinkowy do testów RLS', 'piłka nożna', 'puchar', 'zapisy', CURRENT_DATE + 10);
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status) VALUES
  (:TD_A::uuid, :TD_TURNIEJ::uuid, 'Drabinka A', 'przyjeta'),
  (:TD_B::uuid, :TD_TURNIEJ::uuid, 'Drabinka B', 'przyjeta'),
  (:TD_C::uuid, :TD_TURNIEJ::uuid, 'Drabinka C', 'przyjeta');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie zapisze terminarza cudzego turnieju', format(
  'SELECT zapisz_terminarz(%L::uuid, %L::jsonb)', :TD_TURNIEJ, '[]'));
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT zapisz_terminarz(:TD_TURNIEJ::uuid, jsonb_build_array(
  jsonb_build_object('id', :TD_POLFINAL, 'numer', 1, 'faza', 'polfinal',
    'druzynaAId', :TD_A, 'druzynaBId', :TD_B, 'status', 'zaplanowany',
    'zaplanowanyAt', (now() + interval '1 hour')::text),
  jsonb_build_object('id', :TD_BYE, 'numer', 2, 'faza', 'polfinal',
    'druzynaAId', :TD_C, 'status', 'walkower',
    'zwyciezcaId', :TD_C, 'walkowerDla', :TD_C,
    'zaplanowanyAt', (now() + interval '1 hour')::text),
  jsonb_build_object('id', :TD_FINAL, 'numer', 3, 'faza', 'final',
    'zrodloAMeczId', :TD_POLFINAL, 'zrodloATyp', 'zwyciezca',
    'zrodloBMeczId', :TD_BYE, 'zrodloBTyp', 'zwyciezca', 'status', 'zaplanowany',
    'zaplanowanyAt', (now() + interval '3 hours')::text)
));
RESET ROLE;
SELECT _oczekuj('WOLNY LOS: finał od razu poznał drużynę z meczu-widmo',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :TD_FINAL::uuid AND druzyna_b_id = :TD_C::uuid), 1);
SELECT _oczekuj('finał jeszcze nie zna zwycięzcy półfinału (ten dopiero się odbędzie)',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :TD_FINAL::uuid AND druzyna_a_id IS NULL), 1);

-- WOLNY LOS NIE JEST ROZEGRANYM MECZEM (migracja 171). Do 2026-11-08 sam
-- wolny los (`walkower` bez drugiej drużyny) blokował „Wygeneruj od nowa":
-- przy 14 drużynach pierwsza drabinka była ostateczna, zanim ktokolwiek zagrał.
-- Ponowny zapis TEGO SAMEGO terminarza ma przejść i odtworzyć propagację.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj('wolny los nie blokuje ponownego zapisu terminarza (3 mecze wstawione)',
  zapisz_terminarz(:TD_TURNIEJ::uuid, jsonb_build_array(
    jsonb_build_object('id', :TD_POLFINAL, 'numer', 1, 'faza', 'polfinal',
      'druzynaAId', :TD_A, 'druzynaBId', :TD_B, 'status', 'zaplanowany',
      'zaplanowanyAt', (now() + interval '1 hour')::text),
    jsonb_build_object('id', :TD_BYE, 'numer', 2, 'faza', 'polfinal',
      'druzynaAId', :TD_C, 'status', 'walkower',
      'zwyciezcaId', :TD_C, 'walkowerDla', :TD_C,
      'zaplanowanyAt', (now() + interval '1 hour')::text),
    jsonb_build_object('id', :TD_FINAL, 'numer', 3, 'faza', 'final',
      'zrodloAMeczId', :TD_POLFINAL, 'zrodloATyp', 'zwyciezca',
      'zrodloBMeczId', :TD_BYE, 'zrodloBTyp', 'zwyciezca', 'status', 'zaplanowany',
      'zaplanowanyAt', (now() + interval '3 hours')::text)
  ))::bigint, 3);
RESET ROLE;
SELECT _oczekuj('po ponownym zapisie finał znowu zna drużynę z wolnego losu',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :TD_FINAL::uuid AND druzyna_b_id = :TD_C::uuid), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
UPDATE turniej_mecze SET status = 'zakonczony', wynik_a = 2, wynik_b = 0, zwyciezca_id = :TD_A::uuid
 WHERE id = :TD_POLFINAL::uuid;
RESET ROLE;
SELECT _oczekuj('PROPAGACJA: zwycięzca półfinału wskoczył do finału przez wyzwalacz',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :TD_FINAL::uuid AND druzyna_a_id = :TD_A::uuid), 1);

-- `zapisz_terminarz` nie wolno nadpisać, gdy jakikolwiek mecz już wyszedł
-- poza `zaplanowany` — inaczej „wygeneruj ponownie" skasowałoby wynik.
-- Sprawdzamy to jako organizator (ma pełne uprawnienia) — inaczej test
-- niczego by nie dowodził o TEJ konkretnej blokadzie, tylko znów o RLS.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('nie da się nadpisać terminarza z rozegranym meczem', format(
  'SELECT zapisz_terminarz(%L::uuid, %L::jsonb)', :TD_TURNIEJ, '[]'));
RESET ROLE;
SELECT _oczekuj('terminarz z rozegranym meczem NIE został nadpisany — 3 mecze zostają',
                (SELECT count(*) FROM turniej_mecze WHERE turniej_id = :TD_TURNIEJ::uuid), 3);

SELECT _sekcja('Turniej: przesun_terminarz (migracja 146)');

SELECT zaplanowany_at AS td_final_przed FROM turniej_mecze WHERE id = :TD_FINAL::uuid \gset

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie przesunie terminarza cudzego turnieju', format(
  'SELECT przesun_terminarz(%L::uuid, %L::uuid, 15)', :TD_TURNIEJ, :TD_FINAL));
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT przesun_terminarz(:TD_TURNIEJ::uuid, :TD_FINAL::uuid, 20);
RESET ROLE;
SELECT _oczekuj('finał (jedyny wciąż zaplanowany mecz) przesunięty dokładnie o 20 minut',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :TD_FINAL::uuid
                    AND zaplanowany_at = :'td_final_przed'::timestamptz + interval '20 minutes'), 1);
SELECT _oczekuj('rozegrany półfinał NIE ruszony przesunięciem — dotyczy tylko `zaplanowany`',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :TD_POLFINAL::uuid AND status = 'zakonczony'
                    AND zaplanowany_at = :'td_final_przed'::timestamptz - interval '2 hours'), 1);

-- Osobno: mecz bez ustalonej godziny nie ma OD CZEGO liczyć przesunięcia —
-- odróżnione (146) od „nie znaleziono meczu", bo oba przypadki dają wcześniej
-- to samo `v_od IS NULL`, a to dwa różne komunikaty dla organizatora.
\set TD_BEZ_GODZINY '''ffffffff-0000-4000-8000-000000000015'''
INSERT INTO turniej_mecze (id, turniej_id, numer, faza)
VALUES (:TD_BEZ_GODZINY::uuid, :TD_TURNIEJ::uuid, 4, 'final');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('mecz bez ustalonej godziny — nie da się liczyć przesunięcia od niego', format(
  'SELECT przesun_terminarz(%L::uuid, %L::uuid, 15)', :TD_TURNIEJ, :TD_BEZ_GODZINY));
RESET ROLE;

-- ---------------------------------------------------------------------------
-- Fixture: rozgrywka na żywo (zdarzenia, zakończenie meczu) — migracja 147.
-- T_MECZ1 z sekcji 146 jest już `zakonczony` — nowy mecz T_MECZ2 w TURNIEJU,
-- faza `final`, żeby przetestować regułę „remis w drabince wymaga karnych".
-- ---------------------------------------------------------------------------
\set T_MECZ2 '''ffffffff-0000-4000-8000-000000000016'''

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
INSERT INTO turniej_mecze (id, turniej_id, numer, faza, druzyna_a_id, druzyna_b_id, status)
VALUES (:T_MECZ2::uuid, :TURNIEJ::uuid, 2, 'final', :T_DRUZYNA1::uuid, :T_DRUZYNA2::uuid, 'trwa');
RESET ROLE;

SELECT _sekcja('Turniej: zdarzenia meczowe (migracja 147)');

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany czyta zdarzenia (na razie zero)',
                (SELECT count(*) FROM turniej_zdarzenia WHERE mecz_id = :T_MECZ2::uuid), 0);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('obcy nie dopisze zdarzenia do cudzego meczu', format(
  'INSERT INTO turniej_zdarzenia (mecz_id, druzyna_id, typ) VALUES (%L, %L, %L)',
  :T_MECZ2, :T_DRUZYNA1, 'gol'));
RESET ROLE;

-- Prowadzący ogólny (moze_prowadzic z sekcji 145) dopisuje gola i samobójczego.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
INSERT INTO turniej_zdarzenia (mecz_id, druzyna_id, typ) VALUES (:T_MECZ2::uuid, :T_DRUZYNA1::uuid, 'gol');
INSERT INTO turniej_zdarzenia (mecz_id, druzyna_id, typ) VALUES (:T_MECZ2::uuid, :T_DRUZYNA1::uuid, 'samobojczy');
RESET ROLE;
SELECT _oczekuj('SAMOBÓJCZY DOLICZA SIĘ PRZECIWNIKOWI: 1:1 po golu i samobójczym drużyny 1',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :T_MECZ2::uuid AND wynik_a = 1 AND wynik_b = 1), 1);

-- T_SEDZIA jest prowadzącym TYLKO meczu T_MECZ1 (146) — na T_MECZ2 nie ma żadnych uprawnień.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_SEDZIA, false);
SELECT _oczekuj_odmowe('sędzia przypisany do INNEGO meczu nie dopisze zdarzenia tutaj', format(
  'INSERT INTO turniej_zdarzenia (mecz_id, druzyna_id, typ) VALUES (%L, %L, %L)',
  :T_MECZ2, :T_DRUZYNA2, 'gol'));
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
DELETE FROM turniej_zdarzenia WHERE mecz_id = :T_MECZ2::uuid AND typ = 'samobojczy';
RESET ROLE;
SELECT _oczekuj('obcy nie cofnął zdarzenia — bez zmian',
                (SELECT count(*) FROM turniej_zdarzenia WHERE mecz_id = :T_MECZ2::uuid AND typ = 'samobojczy'), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
DELETE FROM turniej_zdarzenia WHERE mecz_id = :T_MECZ2::uuid AND typ = 'samobojczy';
RESET ROLE;
SELECT _oczekuj('COFNIJ OSTATNIE: po skasowaniu samobójczego wynik wraca do 1:0',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :T_MECZ2::uuid AND wynik_a = 1 AND wynik_b = 0), 1);

SELECT _sekcja('Turniej: zakoncz_mecz (migracja 147)');

-- Wyrównujemy na 1:1, żeby przetestować regułę „remis w fazie pucharowej
-- wymaga karnych" (T_MECZ2 ma fazę 'final').
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
INSERT INTO turniej_zdarzenia (mecz_id, druzyna_id, typ) VALUES (:T_MECZ2::uuid, :T_DRUZYNA2::uuid, 'gol');
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie zakończy cudzego meczu', format(
  'SELECT zakoncz_mecz(%L::uuid)', :T_MECZ2));
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
SELECT _oczekuj_wyjatek('remis w finale bez karnych nie kończy meczu', format(
  'SELECT zakoncz_mecz(%L::uuid)', :T_MECZ2));
SELECT zakoncz_mecz(:T_MECZ2::uuid, 4, 2);
RESET ROLE;
SELECT _oczekuj('remis w finale rozstrzygnięty karnymi — zwycięzca drużyna 1',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :T_MECZ2::uuid AND status = 'zakonczony'
                    AND zwyciezca_id = :T_DRUZYNA1::uuid AND karne_a = 4 AND karne_b = 2), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
SELECT _oczekuj_odmowe('nie da się dopisać zdarzenia do już zakończonego meczu', format(
  'INSERT INTO turniej_zdarzenia (mecz_id, druzyna_id, typ) VALUES (%L, %L, %L)',
  :T_MECZ2, :T_DRUZYNA1, 'gol'));
DELETE FROM turniej_zdarzenia WHERE mecz_id = :T_MECZ2::uuid;
SELECT _oczekuj_wyjatek('nie da się zakończyć już zakończonego meczu drugi raz', format(
  'SELECT zakoncz_mecz(%L::uuid)', :T_MECZ2));
RESET ROLE;
SELECT _oczekuj('nie da się cofnąć zdarzenia z już zakończonego meczu — bez zmian',
                (SELECT count(*) FROM turniej_zdarzenia WHERE mecz_id = :T_MECZ2::uuid), 2);

-- Remis dozwolony w lidze/grupie — żaden istniejący mecz w tym pliku nie ma
-- jeszcze fazy 'grupa'/'liga', stąd osobny mikro-fixture.
\set T_MECZ_LIGA '''ffffffff-0000-4000-8000-000000000017'''
INSERT INTO turniej_mecze (id, turniej_id, numer, faza, druzyna_a_id, druzyna_b_id, status)
VALUES (:T_MECZ_LIGA::uuid, :TURNIEJ::uuid, 3, 'liga', :T_DRUZYNA1::uuid, :T_DRUZYNA2::uuid, 'trwa');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
INSERT INTO turniej_zdarzenia (mecz_id, druzyna_id, typ) VALUES
  (:T_MECZ_LIGA::uuid, :T_DRUZYNA1::uuid, 'gol'),
  (:T_MECZ_LIGA::uuid, :T_DRUZYNA2::uuid, 'gol');
SELECT zakoncz_mecz(:T_MECZ_LIGA::uuid);
RESET ROLE;
SELECT _oczekuj('remis w lidze dozwolony BEZ karnych — zwycięzca NULL',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :T_MECZ_LIGA::uuid AND status = 'zakonczony' AND zwyciezca_id IS NULL), 1);

SELECT _sekcja('Turniej: walkower i „wasz mecz jest następny" (migracja 155)');

-- Mikro-fixture: jedna arena, dwa mecze pod rząd DZIŚ. Powiadomienie ma
-- pójść dopiero wtedy, gdy pierwszy się skończy — i tylko wtedy, gdy turniej
-- naprawdę trwa.
\set T_ARENA_DZIS '''ffffffff-0000-4000-8000-000000000021'''
\set T_MECZ_A     '''ffffffff-0000-4000-8000-000000000022'''
\set T_MECZ_B     '''ffffffff-0000-4000-8000-000000000023'''

INSERT INTO turniej_areny (id, turniej_id, nazwa, kolejnosc)
VALUES (:T_ARENA_DZIS::uuid, :TURNIEJ::uuid, 'Boisko testowe 155', 9)
ON CONFLICT (turniej_id, nazwa) DO NOTHING;

INSERT INTO turniej_mecze (id, turniej_id, numer, faza, arena_id, druzyna_a_id, druzyna_b_id, status, zaplanowany_at)
VALUES
  -- Godziny w CZASIE POLSKIM (174): 10:00 i 11:00 w Warszawie dziś, niezależnie
  -- od strefy sesji bazy. Powiadomienie ma powiedzieć „ok. 11:00", nie godzinę UTC.
  (:T_MECZ_A::uuid, :TURNIEJ::uuid, 91, 'grupa', :T_ARENA_DZIS::uuid, :T_DRUZYNA1::uuid, :T_DRUZYNA2::uuid, 'trwa',
   (date_trunc('day', now() AT TIME ZONE 'Europe/Warsaw') + interval '10 hours') AT TIME ZONE 'Europe/Warsaw'),
  (:T_MECZ_B::uuid, :TURNIEJ::uuid, 92, 'grupa', :T_ARENA_DZIS::uuid, :T_DRUZYNA2::uuid, :T_DRUZYNA1::uuid, 'zaplanowany',
   (date_trunc('day', now() AT TIME ZONE 'Europe/Warsaw') + interval '11 hours') AT TIME ZONE 'Europe/Warsaw');

-- Turniej w tej sekcji ma status 'zapisy' — wyzwalacz ma wtedy MILCZEĆ.
-- Wcześniejsze sekcje grały mecze, więc od migracji 190 turniej sam przeszedł
-- w 'trwa'. Tu sprawdzamy turniej, który NIE trwa: cofamy go na zapisy.
UPDATE turnieje SET status = 'zapisy' WHERE id = :TURNIEJ::uuid;
DELETE FROM notifications WHERE type = 'turniej_nastepny_mecz';
UPDATE turniej_mecze SET status = 'zakonczony' WHERE id = :T_MECZ_A::uuid;
SELECT _oczekuj('turniej, który nie trwa, nie budzi nikogo „następnym meczem"',
                (SELECT count(*) FROM notifications WHERE type = 'turniej_nastepny_mecz'), 0);

-- Teraz to samo przy turnieju, który NAPRAWDĘ trwa.
UPDATE turnieje SET status = 'trwa' WHERE id = :TURNIEJ::uuid;
UPDATE turniej_mecze SET status = 'trwa' WHERE id = :T_MECZ_A::uuid;
UPDATE turniej_mecze SET status = 'zakonczony' WHERE id = :T_MECZ_A::uuid;
-- Oczekiwaną liczbę LICZYMY z danych, nie wpisujemy z ręki: skład obu drużyn
-- rośnie w kolejnych sekcjach tego pliku, a asercja ma pilnować reguły
-- („każdy zawodnik z kontem w obu drużynach następnego meczu"), nie liczby,
-- która zmieni się przy dopisaniu jednego fixture'a wyżej.
SELECT _oczekuj('po ostatnim gwizdku zawodnicy NASTĘPNEGO meczu na tej arenie dostają powiadomienie',
                (SELECT count(*) FROM notifications WHERE type = 'turniej_nastepny_mecz'),
                (SELECT count(DISTINCT user_id) FROM turniej_zawodnicy
                  WHERE user_id IS NOT NULL
                    AND druzyna_id IN (:T_DRUZYNA1::uuid, :T_DRUZYNA2::uuid)));
SELECT _oczekuj('treść niesie arenę i godzinę',
                (SELECT count(*) FROM notifications
                  WHERE type = 'turniej_nastepny_mecz' AND body LIKE 'Boisko testowe 155, ok. 11:00%'),
                (SELECT count(DISTINCT user_id) FROM turniej_zawodnicy
                  WHERE user_id IS NOT NULL
                    AND druzyna_id IN (:T_DRUZYNA1::uuid, :T_DRUZYNA2::uuid)));

-- Powtórny zapis tego samego statusu (poprawka MVP, korekta wyniku) nie może
-- budzić tych samych ludzi drugi raz.
UPDATE turniej_mecze SET notatka = 'poprawka' WHERE id = :T_MECZ_A::uuid;
SELECT _oczekuj('poprawka na zakończonym meczu nie wysyła powiadomienia drugi raz',
                (SELECT count(*) FROM notifications WHERE type = 'turniej_nastepny_mecz'),
                (SELECT count(DISTINCT user_id) FROM turniej_zawodnicy
                  WHERE user_id IS NOT NULL
                    AND druzyna_id IN (:T_DRUZYNA1::uuid, :T_DRUZYNA2::uuid)));

-- Walkower: prowadzący ma go wpisać, obcy nie.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie wpisze walkoweru', format(
  'SELECT walkower_meczu(%L::uuid, %L::uuid)', :T_MECZ_B, :T_DRUZYNA1));
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
SELECT _oczekuj_wyjatek('walkower musi wskazać drużynę Z TEGO meczu', format(
  'SELECT walkower_meczu(%L::uuid, %L::uuid)', :T_MECZ_B, :TURNIEJ));
SELECT walkower_meczu(:T_MECZ_B::uuid, :T_DRUZYNA1::uuid);
RESET ROLE;
SELECT _oczekuj('walkower zapisany: 0:0, zwycięzca wskazany',
                (SELECT count(*) FROM turniej_mecze
                  WHERE id = :T_MECZ_B::uuid AND status = 'walkower'
                    AND wynik_a = 0 AND wynik_b = 0
                    AND zwyciezca_id = :T_DRUZYNA1::uuid AND walkower_dla = :T_DRUZYNA1::uuid), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
SELECT _oczekuj_wyjatek('walkoweru nie da się wpisać drugi raz', format(
  'SELECT walkower_meczu(%L::uuid, %L::uuid)', :T_MECZ_B, :T_DRUZYNA2));
RESET ROLE;

-- Sprzątanie po fixturze: turniej wraca do 'zapisy', żeby kolejne sekcje
-- zastały go takim, jakim go zostawiła sekcja 145.
UPDATE turnieje SET status = 'zapisy' WHERE id = :TURNIEJ::uuid;

SELECT _sekcja('Turniej: ogłoszenia (migracja 150)');

-- Obie drużyny dostają status 'przyjeta' PRZEZ ORGANIZATORA — sekcja 145
-- sprawdziła już, że kapitan i obcy nie mogą zrobić tego sami (trigger
-- `pilnuj_wlasnej_druzyny`). Ten sam trigger odpala się też na UPDATE-ie
-- wykonanym jako ambientny superuser (bo sprawdza `czy_zarzadza_turniejem`,
-- nie rolę Postgresa), więc bez impersonacji organizatora status wróciłby
-- do 'zgloszona' po cichu — a to potrzebny jest stan „przyjęta", żeby
-- powiadomienie o ogłoszeniu miało kogo trafić.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
UPDATE turniej_druzyny SET status = 'przyjeta' WHERE id IN (:T_DRUZYNA1::uuid, :T_DRUZYNA2::uuid);
RESET ROLE;
SELECT _oczekuj('obie drużyny przyjęte przez organizatora, przygotowanie do sekcji ogłoszeń',
                (SELECT count(*) FROM turniej_druzyny
                  WHERE id IN (:T_DRUZYNA1::uuid, :T_DRUZYNA2::uuid) AND status = 'przyjeta'), 2);

\set T_OGLOSZENIE '''ffffffff-0000-4000-8000-000000000018'''

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
INSERT INTO turniej_ogloszenia (id, turniej_id, autor_id, tresc)
VALUES (:T_OGLOSZENIE::uuid, :TURNIEJ::uuid, :T_ORGANIZATOR::uuid, 'Start opóźniony 15 minut.');
RESET ROLE;

SELECT _oczekuj('powiadomienie o ogłoszeniu trafiło do OBU kapitanów z kontem',
                (SELECT count(*) FROM notifications
                  WHERE turniej_id = :TURNIEJ::uuid AND type = 'turniej_ogloszenie'
                    AND user_id IN (:T_KAPITAN1::uuid, :T_KAPITAN2::uuid)), 2);

SET ROLE anon;
SELECT _oczekuj('ogłoszenie czyta niezalogowany — publiczne, jak terminarz',
                (SELECT count(*) FROM turniej_ogloszenia WHERE turniej_id = :TURNIEJ::uuid), 1);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('obcy nie napisze ogłoszenia w cudzym turnieju', format(
  'INSERT INTO turniej_ogloszenia (turniej_id, autor_id, tresc) VALUES (%L, %L, %L)',
  :TURNIEJ, :OBCY, 'Wcinam się'));
RESET ROLE;

-- Prowadzący ma `moze_prowadzic`, ale NIE `moze_edytowac` — ogłoszenie to
-- narzędzie zarządzającego turniejem, nie każdego z jakimkolwiek uprawnieniem.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
SELECT _oczekuj_odmowe('prowadzący bez moze_edytowac nie napisze ogłoszenia', format(
  'INSERT INTO turniej_ogloszenia (turniej_id, autor_id, tresc) VALUES (%L, %L, %L)',
  :TURNIEJ, :T_PROWADZACY, 'Ja też chcę'));
DELETE FROM turniej_ogloszenia WHERE id = :T_OGLOSZENIE::uuid;
RESET ROLE;
SELECT _oczekuj('prowadzący nie skasował ogłoszenia organizatora — USING filtruje do zera',
                (SELECT count(*) FROM turniej_ogloszenia WHERE id = :T_OGLOSZENIE::uuid), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
DELETE FROM turniej_ogloszenia WHERE id = :T_OGLOSZENIE::uuid;
RESET ROLE;
SELECT _oczekuj('organizator kasuje własne ogłoszenie',
                (SELECT count(*) FROM turniej_ogloszenia WHERE id = :T_OGLOSZENIE::uuid), 0);

SELECT _sekcja('Turniej: BLIK organizatora (migracja 150)');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
INSERT INTO turniej_blik (turniej_id, blik_telefon) VALUES (:TURNIEJ::uuid, '500600700');
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
SELECT _oczekuj('kapitan drużyny w turnieju widzi numer BLIK organizatora',
                (SELECT count(*) FROM turniej_blik
                  WHERE turniej_id = :TURNIEJ::uuid AND blik_telefon = '500600700'), 1);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy nie widzi numeru BLIK — nie jest ani kapitanem, ani organizatorem',
                (SELECT count(*) FROM turniej_blik WHERE turniej_id = :TURNIEJ::uuid), 0);
-- NIE `_oczekuj_odmowe`: obcy nie jest zarządzającym, więc USING polityki
-- „Blik turnieju pisze zarzadzajacy" filtruje go do ZERA dopasowanych
-- wierszy — Postgres kończy to jako zwykłe „UPDATE 0", bez wyjątku (ta sama
-- pułapka co przy „obcy nie przyjął cudzej drużyny" w sekcji 145).
UPDATE turniej_blik SET blik_telefon = '111222333' WHERE turniej_id = :TURNIEJ::uuid;
RESET ROLE;
SELECT _oczekuj('obcy nie nadpisze numeru BLIK — bez zmian',
                (SELECT count(*) FROM turniej_blik
                  WHERE turniej_id = :TURNIEJ::uuid AND blik_telefon = '500600700'), 1);

-- Kapitan CZYTA numer, ale nie może go zmienić — USING filtruje wiersz do
-- zera, ta sama figura co przy „prowadzący nie skasował ogłoszenia" wyżej.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
UPDATE turniej_blik SET blik_telefon = '999888777' WHERE turniej_id = :TURNIEJ::uuid;
RESET ROLE;
SELECT _oczekuj('kapitan nie zmienił numeru BLIK organizatora',
                (SELECT count(*) FROM turniej_blik
                  WHERE turniej_id = :TURNIEJ::uuid AND blik_telefon = '500600700'), 1);

SELECT _sekcja('Turniej: statystyki gracza na profilu (migracja 156)');

-- Funkcje są `SECURITY INVOKER`. Do 209 skład czytał tylko zalogowany, więc
-- niezalogowany dostawał zera; od 209 skład jest publiczny (decyzja
-- właściciela 2026-12-10), więc liczy się tak samo jak u zalogowanego.
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany policzy turnieje gracza (skład publiczny od 209)',
                (SELECT turniejow FROM get_player_turniej_stats(:T_KAPITAN1::uuid)), 1);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('zalogowany widzi, w ilu turniejach gra kapitan D1',
                (SELECT turniejow FROM get_player_turniej_stats(:T_KAPITAN1::uuid)), 1);
SELECT _oczekuj('lista turniejów niesie nazwę drużyny',
                (SELECT count(*) FROM get_player_turnieje(:T_KAPITAN1::uuid, 5)
                  WHERE druzyna = 'Drużyna Jeden'), 1);
SELECT _oczekuj('gole liczą się z WARTOŚCI zdarzenia, nie z liczby wierszy',
                (SELECT goli FROM get_player_turniej_stats(:T_KAPITAN1::uuid)),
                (SELECT COALESCE(sum(zd.wartosc), 0)::bigint FROM turniej_zdarzenia zd
                  JOIN turniej_zawodnicy z ON z.id = zd.zawodnik_id
                 WHERE z.user_id = :T_KAPITAN1::uuid AND zd.typ IN ('gol','punkty')));
SELECT _oczekuj('człowiek bez turniejów ma zero, nie błąd',
                (SELECT turniejow FROM get_player_turniej_stats(:T_SEDZIA::uuid)), 0);
RESET ROLE;

SELECT _sekcja('Turniej: zamień drużynę w ekipę (migracja 150)');

-- Dopisujemy drugiego zawodnika z kontem do D1, żeby sprawdzić, że RPC
-- przenosi CAŁY skład z kontem, nie tylko kapitana.
\set T_CZLONEK '''eeeeeeee-0000-4000-8000-000000000006'''
INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES (:T_CZLONEK::uuid, 'rls-turniej-czlonek@example.com', now(), '{"display_name":"Cyryl Członek"}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, user_id, imie)
VALUES (:T_DRUZYNA1::uuid, :TURNIEJ::uuid, :T_CZLONEK::uuid, 'Cyryl Członek');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy — nie kapitan — nie zamieni cudzej drużyny w ekipę',
  format('SELECT zamien_druzyne_w_ekipe(%L::uuid)', :T_DRUZYNA1));
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
SELECT zamien_druzyne_w_ekipe(:T_DRUZYNA1::uuid) AS nowa_grupa \gset
RESET ROLE;

SELECT _oczekuj('powstała nowa grupa o nazwie drużyny, sport przeniesiony z turnieju',
                (SELECT count(*) FROM groups
                  WHERE id = :'nowa_grupa'::uuid AND name = 'Drużyna Jeden' AND sport = 'piłka nożna'), 1);
SELECT _oczekuj('kapitan i zawodnik z kontem są członkami nowej ekipy (kapitan przez trigger, reszta przez RPC)',
                (SELECT count(*) FROM group_members
                  WHERE group_id = :'nowa_grupa'::uuid
                    AND user_id IN (:T_KAPITAN1::uuid, :T_CZLONEK::uuid)), 2);

SELECT _sekcja('Turniej: galeria zdjęć i sponsorzy (migracja 159)');

-- Drugi turniej, INNY organizator — bez tego „obcy nie zarządza" i „organizator
-- T nie zarządza T2" to ten sam test. `czy_zarzadza_turniejem()` musi odróżnić
-- „nie jest nikim w tym turnieju" od „jest organizatorem, ale innego turnieju".
\set T_ORGANIZATOR2 '''eeeeeeee-0000-4000-8000-000000000007'''
\set TURNIEJ2        '''ffffffff-0000-4000-8000-000000000024'''

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES (:T_ORGANIZATOR2::uuid, 'rls-turniej-organizator2@example.com', now(), '{"display_name":"Oskar Ober"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:TURNIEJ2::uuid, :T_ORGANIZATOR2::uuid, 'Drugi turniej do testów RLS', 'piłka nożna', 'zapisy', CURRENT_DATE + 10);

-- ── Zdjęcia ──────────────────────────────────────────────────────────────────

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
INSERT INTO turniej_zdjecia (turniej_id, sciezka) VALUES (:TURNIEJ::uuid, 'turnieje/t1/galeria/a.png');
RESET ROLE;
SELECT id AS t_zdjecie FROM turniej_zdjecia
 WHERE turniej_id = :TURNIEJ::uuid AND sciezka = 'turnieje/t1/galeria/a.png' \gset

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany czyta zdjęcia turnieju',
                (SELECT count(*) FROM turniej_zdjecia WHERE turniej_id = :TURNIEJ::uuid), 1);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('obcy nie dopisze zdjęcia do cudzego turnieju', format(
  'INSERT INTO turniej_zdjecia (turniej_id, sciezka) VALUES (%L, %L)', :TURNIEJ, 'turnieje/t1/galeria/x.png'));
DELETE FROM turniej_zdjecia WHERE id = :'t_zdjecie'::uuid;
RESET ROLE;
SELECT _oczekuj('obcy nie skasował zdjęcia T — USING filtruje do zera wierszy',
                (SELECT count(*) FROM turniej_zdjecia WHERE id = :'t_zdjecie'::uuid), 1);

-- Realny organizator, ale INNEGO turnieju — `czy_zarzadza_turniejem()` musi
-- odróżnić „zarządza CZYMŚ" od „zarządza TYM konkretnym turniejem", inaczej
-- każdy organizator turnieju w Bojo dokładałby zdjęcia komukolwiek.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR2, false);
SELECT _oczekuj_odmowe('organizator INNEGO turnieju (T2) nie dopisze zdjęcia do T', format(
  'INSERT INTO turniej_zdjecia (turniej_id, sciezka) VALUES (%L, %L)', :TURNIEJ, 'turnieje/t1/galeria/y.png'));
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
DELETE FROM turniej_zdjecia WHERE id = :'t_zdjecie'::uuid;
RESET ROLE;
SELECT _oczekuj('organizator T kasuje własne zdjęcie', (SELECT count(*) FROM turniej_zdjecia WHERE id = :'t_zdjecie'::uuid), 0);

-- ── Sponsorzy ────────────────────────────────────────────────────────────────

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
INSERT INTO turniej_sponsorzy (turniej_id, nazwa) VALUES (:TURNIEJ::uuid, 'Sponsor Testowy');
RESET ROLE;
SELECT id AS t_sponsor FROM turniej_sponsorzy
 WHERE turniej_id = :TURNIEJ::uuid AND nazwa = 'Sponsor Testowy' \gset

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany czyta sponsorów turnieju',
                (SELECT count(*) FROM turniej_sponsorzy WHERE turniej_id = :TURNIEJ::uuid), 1);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('obcy nie dopisze sponsora do cudzego turnieju', format(
  'INSERT INTO turniej_sponsorzy (turniej_id, nazwa) VALUES (%L, %L)', :TURNIEJ, 'Sponsor Obcego'));
UPDATE turniej_sponsorzy SET nazwa = 'Podmieniony' WHERE id = :'t_sponsor'::uuid;
DELETE FROM turniej_sponsorzy WHERE id = :'t_sponsor'::uuid;
RESET ROLE;
SELECT _oczekuj('obcy nie zmienił ani nie skasował sponsora T — USING filtruje do zera wierszy',
                (SELECT count(*) FROM turniej_sponsorzy WHERE id = :'t_sponsor'::uuid AND nazwa = 'Sponsor Testowy'), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
DELETE FROM turniej_sponsorzy WHERE id = :'t_sponsor'::uuid;
RESET ROLE;
SELECT _oczekuj('organizator T kasuje własnego sponsora', (SELECT count(*) FROM turniej_sponsorzy WHERE id = :'t_sponsor'::uuid), 0);

-- ── Storage: media turnieju na Cloudflare R2 (migracja 161) ─────────────────
-- Do 161 tu stały testy polityk `storage.objects` dla bucketu 'turniej-media'
-- (pierwszy w repo test RLS na poziomie Storage). Bucket nigdy realnie nie
-- powstał w Dashboardzie, a 161 skasowała te polityki na dobre: zdjęcia
-- i logotypy sponsorów lądują dziś na R2, nie w Supabase Storage. Uprawnienia
-- pilnuje serwerowy endpoint `/api/turniej-media/*` (Next.js), nie RLS —
-- test na czystej funkcji `turniejIdZeSciezki()` siedzi w
-- `frontend/src/__tests__/turniejMediaWspolne.test.ts`, a sama autoryzacja
-- woła TĘ SAMĄ `czy_zarzadza_turniejem()` co polityki dwóch tabel wyżej.
-- Patrz docs/domena.md#turniej-media-cloudflare-r2.

-- ── ALERT: wyłącznik z maila (migracja 149) ──────────────────────────────────
-- Nowa ścieżka dostępu dla `anon`: funkcja `wylacz_alert_tokenem()`. Jest
-- SECURITY DEFINER, czyli omija RLS z definicji — więc jedyne, co stoi między
-- cudzym alertem a wyłączeniem go, to nieodgadywalność tokenu ORAZ to, że
-- funkcja nie umie zrobić nic poza `is_active = false`. Oba te warunki są tu
-- sprawdzone, bo błąd w którymkolwiek jest cichy.

\set ALERT_WLASC '''ffffffff-0000-4000-8000-000000000021'''
INSERT INTO auth.users (id, email) VALUES (:ALERT_WLASC::uuid, 'alert@example.com')
  ON CONFLICT DO NOTHING;

\set ALERT_ID '''ffffffff-0000-4000-8000-000000000022'''
\set ALERT_TOKEN '''ffffffff-0000-4000-8000-000000000023'''
INSERT INTO game_alerts (id, user_id, lat, lng, radius_km, wylacz_token)
VALUES (:ALERT_ID::uuid, :ALERT_WLASC::uuid, 52.4, 16.9, 10, :ALERT_TOKEN::uuid);

-- Sam wiersz alertu zostaje prywatny: token daje prawo do JEDNEJ operacji,
-- nie do czytania, gdzie ktoś gra i kiedy go nie ma w domu.
SET ROLE anon;
SELECT _oczekuj('anon NIE czyta cudzego alertu',
                (SELECT count(*) FROM game_alerts WHERE id = :ALERT_ID::uuid), 0);

-- Zły token nie rusza niczego — inaczej zgadywanie miałoby sens.
SELECT _oczekuj('zły token nie wyłącza nic',
                (SELECT CASE WHEN wylacz_alert_tokenem(
                   'ffffffff-0000-4000-8000-0000000000ff'::uuid) THEN 1 ELSE 0 END), 0);
RESET ROLE;
SELECT _oczekuj('alert po złym tokenie dalej aktywny',
                (SELECT count(*) FROM game_alerts
                  WHERE id = :ALERT_ID::uuid AND is_active), 1);

-- Właściwy token wyłącza, bez logowania.
SET ROLE anon;
SELECT _oczekuj('właściwy token wyłącza alert',
                (SELECT CASE WHEN wylacz_alert_tokenem(:ALERT_TOKEN::uuid) THEN 1 ELSE 0 END), 1);
RESET ROLE;
SELECT _oczekuj('alert jest wyłączony',
                (SELECT count(*) FROM game_alerts
                  WHERE id = :ALERT_ID::uuid AND NOT is_active), 1);

-- Drugie kliknięcie w ten sam link (mail zostaje w skrzynce na zawsze) ma być
-- nieszkodliwe i ma powiedzieć „nie było czego wyłączać", a nie wywalić się.
SET ROLE anon;
SELECT _oczekuj('powtórne użycie tokenu nic nie psuje',
                (SELECT CASE WHEN wylacz_alert_tokenem(:ALERT_TOKEN::uuid) THEN 1 ELSE 0 END), 0);
RESET ROLE;

-- Token NIE jest kluczem do reszty wiersza: anon nie może nim nic nadpisać.
SET ROLE anon;
DO $$
BEGIN
  BEGIN
    UPDATE game_alerts SET lat = 0 WHERE wylacz_token = 'ffffffff-0000-4000-8000-000000000023'::uuid;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SELECT _oczekuj('anon nie przestawia współrzędnych cudzego alertu',
                (SELECT count(*) FROM game_alerts
                  WHERE id = :ALERT_ID::uuid AND lat = 52.4), 1);

SELECT _sekcja('Turniej: dołączenie do drużyny z linku i kapitan wskazany przez organizatora (migracje 145, 171, 172)');

-- Do 2026-11-08 KAŻDE wywołanie `dolacz_do_druzyny_kodem()` kończyło się
-- `column reference "druzyna_id" is ambiguous`: kolumny wyniku z `RETURNS
-- TABLE (druzyna_id, …)` są w PL/pgSQL zmiennymi i kolidowały z kolumnami
-- `turniej_zawodnicy` w niekwalifikowanych WHERE. Nikt tej funkcji nie wołał
-- w testach, więc pętla „kapitan wysyła link na WhatsAppie" nie działała od
-- pierwszego dnia modułu. Tu wołamy ją tak jak `/t/[kod]`: jako zalogowany.
\set TJ_TURNIEJ '''ffffffff-0000-4000-8000-0000000000e1'''
\set TJ_DRUZYNA '''ffffffff-0000-4000-8000-0000000000e2'''
\set TJ_WOLNY   '''ffffffff-0000-4000-8000-0000000000e3'''

INSERT INTO turnieje (id, organizator_id, nazwa, sport, format, status, data_startu)
VALUES (:TJ_TURNIEJ::uuid, :T_ORGANIZATOR::uuid, 'Turniej do testu dołączania', 'piłka nożna', 'puchar', 'zapisy', CURRENT_DATE + 10);
-- Drużyna dodana przez organizatora: bez kapitana, z jednym wpisem z ręki.
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, kod_dolaczenia)
VALUES (:TJ_DRUZYNA::uuid, :TJ_TURNIEJ::uuid, 'Drużyna z linku', 'przyjeta', 'TJKOD1');
INSERT INTO turniej_zawodnicy (id, druzyna_id, turniej_id, imie)
VALUES (:TJ_WOLNY::uuid, :TJ_DRUZYNA::uuid, :TJ_TURNIEJ::uuid, 'Maciej');

-- Od 172 link NIE nadaje kapitanatu: pierwsza osoba z linku nie zostaje
-- kapitanem drużyny wpisanej przez organizatora. Kapitana wskazuje
-- organizator przez `ustaw_kapitana_druzyny()`.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_PROWADZACY, false);
SELECT _oczekuj_wyjatek('link drużyny nie nadaje kapitanatu (172)',
  'SELECT * FROM dolacz_do_druzyny_kodem(''tjkod1'', true)');
SELECT _oczekuj('dołączenie z linku jako zawodnik: jeden wiersz',
  (SELECT count(*) FROM dolacz_do_druzyny_kodem('tjkod1', false) WHERE NOT zostal_kapitanem), 1);
RESET ROLE;
SELECT _oczekuj('po dołączeniu z linku drużyna dalej NIE ma kapitana',
                (SELECT count(*) FROM turniej_druzyny WHERE id = :TJ_DRUZYNA::uuid AND kapitan_id IS NULL), 1);

-- Droga 2: „to ja" — przejęcie wolnego wpisu wpisanego wcześniej z ręki.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('„to ja": funkcja zwraca przejęty wpis',
  (SELECT count(*) FROM dolacz_do_druzyny_kodem('TJKOD1', false, :TJ_WOLNY::uuid)
    WHERE zawodnik_id = :TJ_WOLNY::uuid), 1);
RESET ROLE;
SELECT _oczekuj('„to ja": wolny wpis ma teraz konto',
                (SELECT count(*) FROM turniej_zawodnicy
                  WHERE id = :TJ_WOLNY::uuid AND user_id = :CZLONEK::uuid), 1);

-- Droga 3: „Nie ma mnie na liście" — nowy wiersz z podanym imieniem.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('nowy zawodnik: funkcja zwraca jeden wiersz',
  (SELECT count(*) FROM dolacz_do_druzyny_kodem('TJKOD1', false, NULL, 'Bartek')), 1);
-- Ponowne otwarcie linku przez kogoś, kto już jest w składzie, nie dubluje wpisu.
SELECT _oczekuj('ponowne dołączenie tej samej osoby zwraca jej istniejący wpis',
  (SELECT count(*) FROM dolacz_do_druzyny_kodem('TJKOD1', false, NULL, 'Bartek')), 1);
RESET ROLE;
SELECT _oczekuj('nowy zawodnik: dokładnie jeden wiersz „Bartek" z kontem',
                (SELECT count(*) FROM turniej_zawodnicy
                  WHERE druzyna_id = :TJ_DRUZYNA::uuid AND user_id = :UCZESTNIK::uuid AND imie = 'Bartek'), 1);
SELECT _oczekuj('skład drużyny z linku: 3 osoby',
                (SELECT count(*) FROM turniej_zawodnicy WHERE druzyna_id = :TJ_DRUZYNA::uuid), 3);

-- Kapitana wskazuje organizator (172). Obcy ani zwykły zawodnik tego nie zrobi,
-- a wpis bez konta nie może zostać kapitanem.
SELECT id AS tj_wpis_bartka FROM turniej_zawodnicy
 WHERE druzyna_id = :TJ_DRUZYNA::uuid AND user_id = :UCZESTNIK::uuid \gset
INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie)
VALUES (:TJ_DRUZYNA::uuid, :TJ_TURNIEJ::uuid, 'Bez konta') RETURNING id AS tj_wpis_bez_konta \gset

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj_wyjatek('zawodnik nie mianuje się kapitanem', format(
  'SELECT ustaw_kapitana_druzyny(%L, %L)', :TJ_DRUZYNA, :'tj_wpis_bartka'));
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('wpis bez konta nie zostaje kapitanem', format(
  'SELECT ustaw_kapitana_druzyny(%L, %L)', :TJ_DRUZYNA, :'tj_wpis_bez_konta'));
SELECT ustaw_kapitana_druzyny(:TJ_DRUZYNA::uuid, :'tj_wpis_bartka'::uuid);
RESET ROLE;
SELECT _oczekuj('organizator wskazał kapitana: kolumna i flaga zgodne',
                (SELECT count(*) FROM turniej_druzyny d JOIN turniej_zawodnicy z ON z.druzyna_id = d.id
                  WHERE d.id = :TJ_DRUZYNA::uuid AND d.kapitan_id = :UCZESTNIK::uuid
                    AND z.id = :'tj_wpis_bartka'::uuid AND z.kapitan), 1);

-- Kapitan przekazuje kapitanat komuś ze składu.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT ustaw_kapitana_druzyny(:TJ_DRUZYNA::uuid, :TJ_WOLNY::uuid);
RESET ROLE;
SELECT _oczekuj('kapitan przekazał kapitanat: dokładnie jeden kapitan w składzie',
                (SELECT count(*) FROM turniej_zawodnicy WHERE druzyna_id = :TJ_DRUZYNA::uuid AND kapitan), 1);
SELECT _oczekuj('nowy kapitan w kolumnie drużyny',
                (SELECT count(*) FROM turniej_druzyny WHERE id = :TJ_DRUZYNA::uuid AND kapitan_id = :CZLONEK::uuid), 1);

SELECT _sekcja('Turniej: próba organizatora, kopia z terminarzem (migracja 173)');

-- Turniej drabinkowy TD ma już rozegrany półfinał i wolny los. Próba ma
-- zacząć od zera: wszystko zaplanowane poza wolnym losem, finał zna tylko
-- drużynę z wolnego losu, składy bez kont, nic w zwykłej liście turniejów.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie zrobi próby cudzego turnieju', format(
  'SELECT utworz_probe_turnieju(%L)', :TD_TURNIEJ));
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT utworz_probe_turnieju(:TD_TURNIEJ::uuid) AS proba_1 \gset
SELECT utworz_probe_turnieju(:TD_TURNIEJ::uuid) AS proba_id \gset
RESET ROLE;
SELECT _oczekuj('druga próba zastępuje pierwszą (jedna kopia na organizatora)',
                (SELECT count(*) FROM turnieje WHERE opis LIKE '[TURNIEJ-TEST]%' AND organizator_id = :T_ORGANIZATOR::uuid), 1);
SELECT _oczekuj('próba trwa i jest tylko z linku',
                (SELECT count(*) FROM turnieje WHERE id = :'proba_id'::uuid AND status = 'trwa' AND widocznosc = 'na_link'), 1);
SELECT _oczekuj('próba ma ten sam terminarz co oryginał',
                (SELECT count(*) FROM turniej_mecze WHERE turniej_id = :'proba_id'::uuid),
                (SELECT count(*) FROM turniej_mecze WHERE turniej_id = :TD_TURNIEJ::uuid));
SELECT _oczekuj('w próbie nic nie jest rozegrane poza wolnym losem',
                (SELECT count(*) FROM turniej_mecze WHERE turniej_id = :'proba_id'::uuid AND status NOT IN ('zaplanowany','walkower')), 0);
SELECT _oczekuj('finał próby zna drużynę z wolnego losu, ale nie zwycięzcę półfinału',
                (SELECT count(*) FROM turniej_mecze m JOIN turniej_druzyny d ON d.id = m.druzyna_b_id
                  WHERE m.turniej_id = :'proba_id'::uuid AND m.faza = 'final'
                    AND m.druzyna_a_id IS NULL AND d.nazwa = 'Drabinka C'), 1);
SELECT _oczekuj('składy próby nie mają kont (nikt nie dostanie powiadomienia)',
                (SELECT count(*) FROM turniej_zawodnicy WHERE turniej_id = :'proba_id'::uuid AND user_id IS NOT NULL), 0);
SELECT _oczekuj('każda drużyna próby ma kogo wskazać jako strzelca',
                (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = :'proba_id'::uuid
                  AND NOT EXISTS (SELECT 1 FROM turniej_zawodnicy z WHERE z.druzyna_id = d.id)), 0);
SELECT _oczekuj('oryginał nietknięty: półfinał dalej rozegrany',
                (SELECT count(*) FROM turniej_mecze WHERE id = :TD_POLFINAL::uuid AND status = 'zakonczony'), 1);
DELETE FROM turnieje WHERE id = :'proba_id'::uuid;

SELECT _sekcja('Turniej: miejsca z grup, grupa finałowa i poprawa wyniku (migracja 175)');

-- Układ jak w Luboniu w miniaturze: grupy A i B (po dwie drużyny, po jednym
-- meczu), grupa finałowa F z meczem „Zwycięzca A – Zwycięzca B" i mecz
-- pucharowy „2. A – 2. B". Sloty wypełniają się dopiero, gdy grupa jest
-- rozstrzygnięta, a cofnięcie wyniku je czyści.
\set GF_T  '''ffffffff-0000-4000-8000-0000000000f1'''
\set GF_GA '''ffffffff-0000-4000-8000-0000000000f2'''
\set GF_GB '''ffffffff-0000-4000-8000-0000000000f3'''
\set GF_GF '''ffffffff-0000-4000-8000-0000000000f4'''
\set GF_A1 '''ffffffff-0000-4000-8000-0000000000f5'''
\set GF_A2 '''ffffffff-0000-4000-8000-0000000000f6'''
\set GF_B1 '''ffffffff-0000-4000-8000-0000000000f7'''
\set GF_B2 '''ffffffff-0000-4000-8000-0000000000f8'''
\set GF_MA '''ffffffff-0000-4000-8000-0000000000f9'''
\set GF_MB '''ffffffff-0000-4000-8000-0000000000fa'''
\set GF_MF '''ffffffff-0000-4000-8000-0000000000fb'''
\set GF_MP '''ffffffff-0000-4000-8000-0000000000fc'''

INSERT INTO turnieje (id, organizator_id, nazwa, sport, format, status, data_startu)
VALUES (:GF_T::uuid, :T_ORGANIZATOR::uuid, 'Grupa finałowa do testów', 'piłka nożna', 'grupy_finalowa', 'trwa', CURRENT_DATE);
INSERT INTO turniej_grupy (id, turniej_id, nazwa, finalowa) VALUES
  (:GF_GA::uuid, :GF_T::uuid, 'A', false), (:GF_GB::uuid, :GF_T::uuid, 'B', false),
  (:GF_GF::uuid, :GF_T::uuid, 'F', true);
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, grupa_id, dodana_recznie) VALUES
  (:GF_A1::uuid, :GF_T::uuid, 'GF Aaa', 'przyjeta', :GF_GA::uuid, true),
  (:GF_A2::uuid, :GF_T::uuid, 'GF Abb', 'przyjeta', :GF_GA::uuid, true),
  (:GF_B1::uuid, :GF_T::uuid, 'GF Baa', 'przyjeta', :GF_GB::uuid, true),
  (:GF_B2::uuid, :GF_T::uuid, 'GF Bbb', 'przyjeta', :GF_GB::uuid, true);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT zapisz_terminarz(:GF_T::uuid, jsonb_build_array(
  jsonb_build_object('id', :GF_MA, 'numer', 1, 'faza', 'grupa', 'grupaId', :GF_GA, 'kolejka', 1,
    'druzynaAId', :GF_A1, 'druzynaBId', :GF_A2),
  jsonb_build_object('id', :GF_MB, 'numer', 2, 'faza', 'grupa', 'grupaId', :GF_GB, 'kolejka', 1,
    'druzynaAId', :GF_B1, 'druzynaBId', :GF_B2),
  jsonb_build_object('id', :GF_MF, 'numer', 3, 'faza', 'grupa', 'grupaId', :GF_GF, 'kolejka', 2,
    'zrodloAGrupaId', :GF_GA, 'zrodloAMiejsce', 1, 'zrodloBGrupaId', :GF_GB, 'zrodloBMiejsce', 1),
  jsonb_build_object('id', :GF_MP, 'numer', 4, 'faza', 'final', 'kolejka', 2,
    'zrodloAGrupaId', :GF_GA, 'zrodloAMiejsce', 2, 'zrodloBGrupaId', :GF_GB, 'zrodloBMiejsce', 2)
));
-- A: przegrywa pierwsza alfabetycznie, żeby nie wygrała przez kolejność nazw.
UPDATE turniej_mecze SET wynik_a = 0, wynik_b = 2 WHERE id = :GF_MA::uuid;
SELECT zakoncz_mecz(:GF_MA::uuid);
RESET ROLE;
SELECT _oczekuj('po grupie A finał zna zwycięzcę A (GF Abb), a slot B dalej czeka',
                (SELECT count(*) FROM turniej_mecze WHERE id = :GF_MF::uuid
                  AND druzyna_a_id = :GF_A2::uuid AND druzyna_b_id IS NULL), 1);
SELECT _oczekuj('mecz „2. A – 2. B" zna drugie miejsce A',
                (SELECT count(*) FROM turniej_mecze WHERE id = :GF_MP::uuid AND druzyna_a_id = :GF_A1::uuid), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
UPDATE turniej_mecze SET wynik_a = 1, wynik_b = 0 WHERE id = :GF_MB::uuid;
SELECT zakoncz_mecz(:GF_MB::uuid);
RESET ROLE;
SELECT _oczekuj('po grupie B finał ma komplet: zwycięzca A kontra zwycięzca B',
                (SELECT count(*) FROM turniej_mecze WHERE id = :GF_MF::uuid
                  AND druzyna_a_id = :GF_A2::uuid AND druzyna_b_id = :GF_B1::uuid), 1);

-- Poprawa wyniku: obcy nie, organizator tak; slot w finale wraca do „czeka".
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie cofnie wyniku', format('SELECT cofnij_wynik_meczu(%L)', :GF_MA));
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT cofnij_wynik_meczu(:GF_MA::uuid);
RESET ROLE;
SELECT _oczekuj('po cofnięciu mecz grupy A jest znów zaplanowany i bez wyniku',
                (SELECT count(*) FROM turniej_mecze WHERE id = :GF_MA::uuid
                  AND status = 'zaplanowany' AND zwyciezca_id IS NULL AND wynik_a = 0 AND wynik_b = 0), 1);
SELECT _oczekuj('po cofnięciu finał nie zna już zwycięzcy A (B zostaje)',
                (SELECT count(*) FROM turniej_mecze WHERE id = :GF_MF::uuid
                  AND druzyna_a_id IS NULL AND druzyna_b_id = :GF_B1::uuid), 1);

-- Ponowny, inny wynik: zwycięzcą A zostaje teraz GF Aaa.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
UPDATE turniej_mecze SET wynik_a = 3, wynik_b = 1 WHERE id = :GF_MA::uuid;
SELECT zakoncz_mecz(:GF_MA::uuid);
RESET ROLE;
SELECT _oczekuj('poprawiony wynik daje finałowi nowego zwycięzcę A',
                (SELECT count(*) FROM turniej_mecze WHERE id = :GF_MF::uuid AND druzyna_a_id = :GF_A1::uuid), 1);

-- Gdy mecz zależny już ruszył, poprawa jest zablokowana.
UPDATE turniej_mecze SET status = 'trwa' WHERE id = :GF_MF::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('poprawa zablokowana, gdy finał już trwa', format('SELECT cofnij_wynik_meczu(%L)', :GF_MA));
RESET ROLE;
SELECT _oczekuj('format grupy_finalowa przechodzi CHECK',
                (SELECT count(*) FROM turnieje WHERE id = :GF_T::uuid AND format = 'grupy_finalowa'), 1);
DELETE FROM turnieje WHERE id = :GF_T::uuid;

-- ── Każda tabela w `public` ma włączone RLS ─────────────────────────────────
-- Schemat `public` wystawia PostgREST pod jawnym kluczem `anon`, więc tabela
-- bez RLS jest do czytania, zmiany i kasowania przez każdego. Supabase zgłosił
-- to 2026-10-31 (`rls_disabled_in_public`) dla dziennika `schema_migracje`,
-- który zakłada `scripts/migruj.sh` poza migracjami (poprawione tam). Ta
-- asercja pilnuje, żeby żadna przyszła migracja nie dołożyła drugiej takiej.
SELECT _sekcja('Turniej: przerwy z nazwą i opisem (migracja 176)');

\set PR_T '''ffffffff-0000-4000-8000-0000000001a1'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:PR_T::uuid, :T_ORGANIZATOR::uuid, 'Przerwy do testów', 'piłka nożna', 'zapisy', CURRENT_DATE);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie doda przerwy',
  format('INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa) VALUES (%L, now(), now() + interval ''20 min'', ''Konkurs'')', :PR_T));
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa, opis)
VALUES (:PR_T::uuid, now(), now() + interval '20 min', 'Konkurs obijania poprzeczki', 'Grupa C do 12:25');
SELECT _oczekuj_wyjatek('przerwa nie kończy się przed startem',
  format('INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa) VALUES (%L, now(), now() - interval ''1 min'', ''Zła'')', :PR_T));
SELECT _oczekuj_wyjatek('przerwa musi mieć nazwę',
  format('INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa) VALUES (%L, now(), now() + interval ''5 min'', ''  '')', :PR_T));
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
UPDATE turniej_przerwy SET nazwa = 'Przejęta' WHERE turniej_id = :PR_T::uuid;
RESET ROLE;
SELECT _oczekuj('obcy nie zmieni nazwy przerwy (0 wierszy)',
                (SELECT count(*) FROM turniej_przerwy WHERE turniej_id = :PR_T::uuid AND nazwa = 'Przejęta'), 0);
SET ROLE anon;
SELECT _oczekuj('przerwę widzi każdy, także bez konta',
                (SELECT count(*) FROM turniej_przerwy WHERE turniej_id = :PR_T::uuid), 1);
RESET ROLE;
DELETE FROM turnieje WHERE id = :PR_T::uuid;

SELECT _sekcja('Adresy z nazwą (migracja 177)');
\set AD_T1 '''ffffffff-0000-4000-8000-0000000001b1'''
\set AD_T2 '''ffffffff-0000-4000-8000-0000000001b2'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:AD_T1::uuid, :T_ORGANIZATOR::uuid, 'Gramy dla Marysi!', 'piłka nożna', 'zapisy', DATE '2026-11-28'),
       (:AD_T2::uuid, :T_ORGANIZATOR::uuid, 'Gramy dla Marysi!', 'piłka nożna', 'zapisy', DATE '2026-11-28');
SELECT _oczekuj('turniej dostaje adres z nazwą i datą przy utworzeniu',
                (SELECT count(*) FROM adresy_z_nazwa WHERE turniej_id = :AD_T1::uuid AND slug = 'gramy-dla-marysi-28-11-2026'), 1);
SELECT _oczekuj('ta sama nazwa i data dostaje dopisek -2',
                (SELECT count(*) FROM adresy_z_nazwa WHERE turniej_id = :AD_T2::uuid AND slug = 'gramy-dla-marysi-28-11-2026-2'), 1);
SET ROLE anon;
SELECT _oczekuj('adres czyta każdy, także bez konta',
                (SELECT count(*) FROM adresy_z_nazwa WHERE turniej_id = :AD_T1::uuid), 1);
SELECT _oczekuj_odmowe('bez konta nie dopisze adresu',
  format('INSERT INTO adresy_z_nazwa (slug, turniej_id) VALUES (''przejety'', %L)', :AD_T1));
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
UPDATE adresy_z_nazwa SET slug = 'przejety' WHERE turniej_id = :AD_T1::uuid;
RESET ROLE;
SELECT _oczekuj('nikt nie przepisze adresu (0 wierszy)',
                (SELECT count(*) FROM adresy_z_nazwa WHERE slug = 'przejety'), 0);
DELETE FROM turnieje WHERE id IN (:AD_T1::uuid, :AD_T2::uuid);
\set AD_T3 '''ffffffff-0000-4000-8000-0000000001b3'''
\set AD_T4 '''ffffffff-0000-4000-8000-0000000001b4'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu, miasto)
VALUES (:AD_T3::uuid, :T_ORGANIZATOR::uuid, 'Gramy dla Marysi!', 'piłka nożna', 'zapisy', DATE '2026-11-28', 'Luboń'),
       (:AD_T4::uuid, :T_ORGANIZATOR::uuid, 'Turniej Luboń', 'piłka nożna', 'zapisy', DATE '2026-11-28', 'Luboń');
SELECT _oczekuj('196: miasto w adresie nowego turnieju',
                (SELECT count(*) FROM adresy_z_nazwa WHERE turniej_id = :AD_T3::uuid AND slug = 'gramy-dla-marysi-lubon-28-11-2026'), 1);
SELECT _oczekuj('196: miasto już w nazwie nie powtarza się',
                (SELECT count(*) FROM adresy_z_nazwa WHERE turniej_id = :AD_T4::uuid AND slug = 'turniej-lubon-28-11-2026'), 1);
DELETE FROM turnieje WHERE id IN (:AD_T3::uuid, :AD_T4::uuid);
SELECT _oczekuj('adres znika razem z turniejem',
                (SELECT count(*) FROM adresy_z_nazwa WHERE turniej_id IN (:AD_T1::uuid, :AD_T2::uuid)), 0);

SELECT _sekcja('Współorganizator po e-mailu (migracja 178)');
\set WO_T '''ffffffff-0000-4000-8000-0000000001c1'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:WO_T::uuid, :ORGANIZATOR::uuid, 'Współorganizator do testów', 'piłka nożna', 'zapisy', CURRENT_DATE);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie doda współorganizatora',
  format('SELECT dodaj_wspolorganizatora(%L, ''rls-obcy@example.com'')', :WO_T));
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('nieznany e-mail daje błąd, nie cichy brak',
  format('SELECT dodaj_wspolorganizatora(%L, ''nie-ma-takiego@example.com'')', :WO_T));
SELECT dodaj_wspolorganizatora(:WO_T::uuid, ' RLS-Czlonek@Example.com ');
RESET ROLE;
SELECT _oczekuj('organizator dodał współorganizatora po e-mailu (wielkość liter bez znaczenia)',
                (SELECT count(*) FROM turniej_osoby WHERE turniej_id = :WO_T::uuid AND user_id = :CZLONEK::uuid AND moze_edytowac), 1);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
UPDATE turnieje SET nazwa = 'Zmienione przez współorganizatora' WHERE id = :WO_T::uuid;
SELECT _oczekuj_wyjatek('współorganizator nie nada praw dalej',
  format('SELECT dodaj_wspolorganizatora(%L, ''rls-obcy@example.com'')', :WO_T));
RESET ROLE;
SELECT _oczekuj('współorganizator zmienia ustawienia turnieju',
                (SELECT count(*) FROM turnieje WHERE id = :WO_T::uuid AND nazwa = 'Zmienione przez współorganizatora'), 1);

-- Przekazanie organizacji (183): tylko organizator, tylko współorganizatorowi,
-- a dotychczasowy organizator zostaje z pełnymi prawami.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj_wyjatek('współorganizator nie przejmie turnieju sam',
  format('SELECT przekaz_organizacje_turnieju(%L, %L)', :WO_T, :CZLONEK));
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('organizacji nie da się oddać komuś spoza współorganizatorów',
  format('SELECT przekaz_organizacje_turnieju(%L, %L)', :WO_T, :OBCY));
SELECT przekaz_organizacje_turnieju(:WO_T::uuid, :CZLONEK::uuid);
RESET ROLE;
SELECT _oczekuj('po przekazaniu organizuje współorganizator',
                (SELECT count(*) FROM turnieje WHERE id = :WO_T::uuid AND organizator_id = :CZLONEK::uuid), 1);
SELECT _oczekuj('dotychczasowy organizator zostaje współorganizatorem, nowy wychodzi z listy',
                (SELECT count(*) FROM turniej_osoby WHERE turniej_id = :WO_T::uuid
                   AND ((user_id = :ORGANIZATOR::uuid AND moze_edytowac) OR user_id = :CZLONEK::uuid)), 1);
DELETE FROM turnieje WHERE id = :WO_T::uuid;

SELECT _sekcja('Prowadzący mecze (migracja 185)');
\set PM_T '''ffffffff-0000-4000-8000-0000000001f1'''
\set PM_M '''ffffffff-0000-4000-8000-0000000001f2'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:PM_T::uuid, :ORGANIZATOR::uuid, 'Z prowadzącym', 'piłka nożna', 'trwa', CURRENT_DATE);
INSERT INTO turniej_mecze (id, turniej_id, numer, faza, status)
VALUES (:PM_M::uuid, :PM_T::uuid, 1, 'grupa', 'zaplanowany');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie doda prowadzącego',
  format('SELECT dodaj_osobe_turnieju(%L, ''rls-czlonek@example.com'', ''prowadzacy'')', :PM_T));
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('nieznana rola daje błąd',
  format('SELECT dodaj_osobe_turnieju(%L, ''rls-czlonek@example.com'', ''sedzia'')', :PM_T));
SELECT dodaj_osobe_turnieju(:PM_T::uuid, 'rls-czlonek@example.com', 'prowadzacy');
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
UPDATE turniej_mecze SET status = 'trwa' WHERE id = :PM_M::uuid;
UPDATE turnieje SET nazwa = 'Zmienione przez prowadzącego' WHERE id = :PM_T::uuid;
RESET ROLE;
SELECT _oczekuj('prowadzący ma tylko moze_prowadzic',
                (SELECT count(*) FROM turniej_osoby WHERE turniej_id = :PM_T::uuid AND user_id = :CZLONEK::uuid
                   AND moze_prowadzic AND NOT moze_edytowac AND NOT moze_zarzadzac_druzynami), 1);
SELECT _oczekuj('prowadzący startuje mecz',
                (SELECT count(*) FROM turniej_mecze WHERE id = :PM_M::uuid AND status = 'trwa'), 1);
SELECT _oczekuj('prowadzący NIE zmienia ustawień turnieju (0 wierszy po cichu)',
                (SELECT count(*) FROM turnieje WHERE id = :PM_T::uuid AND nazwa = 'Z prowadzącym'), 1);
UPDATE turniej_mecze SET status = 'zakonczony' WHERE id = :PM_M::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT cofnij_wynik_meczu(:PM_M::uuid);
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT dodaj_osobe_turnieju(:PM_T::uuid, 'rls-czlonek@example.com', 'wspolorganizator');
RESET ROLE;
SELECT _oczekuj('prowadzący poprawia wynik (cofnij_wynik_meczu)',
                (SELECT count(*) FROM turniej_mecze WHERE id = :PM_M::uuid AND status = 'zaplanowany'), 1);
SELECT _oczekuj('ponowne dodanie zmienia rolę na współorganizatora',
                (SELECT count(*) FROM turniej_osoby WHERE turniej_id = :PM_T::uuid AND user_id = :CZLONEK::uuid AND moze_edytowac), 1);

-- Współorganizator dodaje i usuwa osoby (migracja 210). Prowadzący nie.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT dodaj_osobe_turnieju(:PM_T::uuid, 'rls-obcy@example.com', 'prowadzacy');
RESET ROLE;
SELECT _oczekuj('współorganizator dodał prowadzącego',
                (SELECT count(*) FROM turniej_osoby WHERE turniej_id = :PM_T::uuid AND user_id = :OBCY::uuid
                   AND moze_prowadzic AND NOT moze_edytowac), 1);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('prowadzący nie doda nikogo',
  format('SELECT dodaj_osobe_turnieju(%L, ''rls-czlonek@example.com'', ''prowadzacy'')', :PM_T));
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
DELETE FROM turniej_osoby WHERE turniej_id = :PM_T::uuid AND user_id = :OBCY::uuid;
RESET ROLE;
SELECT _oczekuj('współorganizator odebrał prowadzącego',
                (SELECT count(*) FROM turniej_osoby WHERE turniej_id = :PM_T::uuid AND user_id = :OBCY::uuid), 0);
DELETE FROM turnieje WHERE id = :PM_T::uuid;

SELECT _sekcja('Reset meczu w trakcie i po (migracja 197)');
\set RM_T '''ffffffff-0000-4000-8000-000000000801'''
\set RM_M '''ffffffff-0000-4000-8000-000000000802'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:RM_T::uuid, :ORGANIZATOR::uuid, 'Reset meczu', 'piłka nożna', 'trwa', CURRENT_DATE);
INSERT INTO turniej_mecze (id, turniej_id, numer, faza, status, wynik_a, wynik_b, rozpoczety_at, zegar_sekundy)
VALUES (:RM_M::uuid, :RM_T::uuid, 1, 'grupa', 'trwa', 2, 1, now(), 120);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie zresetuje meczu', format('SELECT resetuj_mecz(%L)', :RM_M));
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT resetuj_mecz(:RM_M::uuid);
SELECT _oczekuj_wyjatek('meczu, który się nie zaczął, nie ma czego resetować', format('SELECT resetuj_mecz(%L)', :RM_M));
RESET ROLE;
SELECT _oczekuj('mecz w trakcie po resecie: zaplanowany, 0:0, zegar od zera',
                (SELECT count(*) FROM turniej_mecze WHERE id = :RM_M::uuid AND status = 'zaplanowany'
                   AND wynik_a = 0 AND wynik_b = 0 AND rozpoczety_at IS NULL AND zegar_sekundy = 0), 1);
UPDATE turniej_mecze SET status = 'zakonczony', wynik_a = 3, wynik_b = 0 WHERE id = :RM_M::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT resetuj_mecz(:RM_M::uuid);
RESET ROLE;
SELECT _oczekuj('mecz zakończony po resecie: zaplanowany, 0:0',
                (SELECT count(*) FROM turniej_mecze WHERE id = :RM_M::uuid AND status = 'zaplanowany' AND wynik_a = 0), 1);
DELETE FROM turnieje WHERE id = :RM_T::uuid;

SELECT _sekcja('Zawodnik sam opuszcza drużynę (migracja 191)');
\set OD_T '''ffffffff-0000-4000-8000-000000000601'''
\set OD_D '''ffffffff-0000-4000-8000-000000000602'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:OD_T::uuid, :ORGANIZATOR::uuid, 'Opuszczanie', 'piłka nożna', 'zapisy', CURRENT_DATE + 3);
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, kapitan_id)
VALUES (:OD_D::uuid, :OD_T::uuid, 'Do opuszczenia', 'przyjeta', :CZLONEK::uuid);
INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, user_id, imie, kapitan) VALUES
  (:OD_D::uuid, :OD_T::uuid, :CZLONEK::uuid, 'Kapitan', true),
  (:OD_D::uuid, :OD_T::uuid, NULL, 'Kolega bez konta', false);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie opuści drużyny, w której nie gra',
  format('SELECT opusc_druzyne(%L)', :OD_D));
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT opusc_druzyne(:OD_D::uuid);
RESET ROLE;
SELECT _oczekuj('zawodnik zniknął ze składu, kolega został',
                (SELECT count(*) FROM turniej_zawodnicy WHERE druzyna_id = :OD_D::uuid), 1);
SELECT _oczekuj('drużyna kapitana, który odszedł, jest bez kapitana',
                (SELECT count(*) FROM turniej_druzyny WHERE id = :OD_D::uuid AND kapitan_id IS NULL), 1);
DELETE FROM turnieje WHERE id = :OD_T::uuid;

SELECT _sekcja('Turniej zaczyna się sam przy pierwszym meczu (migracja 190)');
\set TS_T '''ffffffff-0000-4000-8000-000000000501'''
\set TS_M '''ffffffff-0000-4000-8000-000000000502'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:TS_T::uuid, :ORGANIZATOR::uuid, 'Start z meczem', 'piłka nożna', 'zamkniete_zapisy', CURRENT_DATE);
INSERT INTO turniej_mecze (id, turniej_id, numer, faza, status)
VALUES (:TS_M::uuid, :TS_T::uuid, 1, 'grupa', 'zaplanowany');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT dodaj_osobe_turnieju(:TS_T::uuid, 'rls-czlonek@example.com', 'prowadzacy');
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
UPDATE turniej_mecze SET status = 'trwa' WHERE id = :TS_M::uuid;
RESET ROLE;
SELECT _oczekuj('prowadzący startuje mecz, turniej przechodzi w „trwa”',
                (SELECT count(*) FROM turnieje WHERE id = :TS_T::uuid AND status = 'trwa'), 1);
UPDATE turnieje SET status = 'zakonczony' WHERE id = :TS_T::uuid;
UPDATE turniej_mecze SET status = 'zaplanowany' WHERE id = :TS_M::uuid;
UPDATE turniej_mecze SET status = 'zakonczony' WHERE id = :TS_M::uuid;
SELECT _oczekuj('zakończony turniej nie wraca do „trwa”',
                (SELECT count(*) FROM turnieje WHERE id = :TS_T::uuid AND status = 'zakonczony'), 1);
DELETE FROM turnieje WHERE id = :TS_T::uuid;

SELECT _sekcja('Prośby gracza do drużyny (migracja 186)');
\set PR_T '''ffffffff-0000-4000-8000-000000000201'''
\set PR_D '''ffffffff-0000-4000-8000-000000000202'''
\set PR_Z '''ffffffff-0000-4000-8000-000000000203'''
\set PR_D2 '''ffffffff-0000-4000-8000-000000000204'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu, max_zawodnikow)
VALUES (:PR_T::uuid, :ORGANIZATOR::uuid, 'Z prośbami', 'piłka nożna', 'zapisy', CURRENT_DATE + 3, 10);
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, kapitan_id) VALUES
  (:PR_D::uuid, :PR_T::uuid, 'Z kapitanem', 'przyjeta', :CZLONEK::uuid),
  (:PR_D2::uuid, :PR_T::uuid, 'Bez kapitana', 'przyjeta', NULL);
INSERT INTO turniej_zawodnicy (id, druzyna_id, turniej_id, user_id, imie, kapitan) VALUES
  (:PR_Z::uuid, :PR_D::uuid, :PR_T::uuid, NULL, 'Wpis bez konta', false);
INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, user_id, imie, kapitan) VALUES
  (:PR_D::uuid, :PR_T::uuid, :CZLONEK::uuid, 'Kapitan', true);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT zloz_prosbe_do_druzyny(:PR_D::uuid, 'to_ja', :PR_Z::uuid, NULL);
SELECT _oczekuj_wyjatek('druga taka sama prośba daje błąd',
  format('SELECT zloz_prosbe_do_druzyny(%L, ''to_ja'', %L, NULL)', :PR_D, :PR_Z));
SELECT _oczekuj_wyjatek('o kapitana nie prosi się drużyny, która go ma',
  format('SELECT zloz_prosbe_do_druzyny(%L, ''kapitan'', NULL, NULL)', :PR_D));
SELECT zloz_prosbe_do_druzyny(:PR_D2::uuid, 'kapitan', NULL, NULL);
SELECT _oczekuj_wyjatek('autor nie przyjmie własnej prośby',
  format('SELECT rozpatrz_prosbe_do_druzyny((SELECT id FROM turniej_prosby WHERE druzyna_id = %L AND typ = ''to_ja''), true)', :PR_D));
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('postronny nie widzi cudzych próśb',
                (SELECT count(*) FROM turniej_prosby WHERE turniej_id = :PR_T::uuid), 0);
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('kapitan widzi prośbę do swojej drużyny (i nie do cudzej)',
                (SELECT count(*) FROM turniej_prosby WHERE turniej_id = :PR_T::uuid), 1);
SELECT _oczekuj_wyjatek('kapitan innej drużyny nie da kapitana drużynie bez kapitana',
  format('SELECT rozpatrz_prosbe_do_druzyny((SELECT id FROM turniej_prosby WHERE druzyna_id = %L), true)', :PR_D2));
SELECT rozpatrz_prosbe_do_druzyny((SELECT id FROM turniej_prosby WHERE druzyna_id = :PR_D::uuid AND typ = 'to_ja'), true);
RESET ROLE;
SELECT _oczekuj('„to ja” po przyjęciu łączy wpis z kontem',
                (SELECT count(*) FROM turniej_zawodnicy WHERE id = :PR_Z::uuid AND user_id = :OBCY::uuid), 1);
SELECT _oczekuj('przyjęcie zamyka prośbę o kapitana innej drużyny (jedna drużyna na osobę)',
                (SELECT count(*) FROM turniej_prosby WHERE druzyna_id = :PR_D2::uuid AND status = 'odrzucona'), 1);
SELECT _oczekuj('autor dostał powiadomienie o decyzji',
                (SELECT count(*) FROM notifications WHERE user_id = :OBCY::uuid AND type = 'turniej_prosba_rozpatrzona' AND turniej_id = :PR_T::uuid), 1);
SELECT _oczekuj('kapitan dostał powiadomienie o prośbie',
                (SELECT count(*) FROM notifications WHERE user_id = :CZLONEK::uuid AND type = 'turniej_prosba_do_druzyny' AND turniej_id = :PR_T::uuid), 1);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT zloz_prosbe_do_druzyny(:PR_D2::uuid, 'kapitan', NULL, NULL);
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT rozpatrz_prosbe_do_druzyny((SELECT id FROM turniej_prosby WHERE druzyna_id = :PR_D2::uuid AND status = 'czeka'), true);
RESET ROLE;
SELECT _oczekuj('organizator mianował kapitana z prośby: jest w składzie i kapitanem',
                (SELECT count(*) FROM turniej_druzyny d JOIN turniej_zawodnicy z ON z.druzyna_id = d.id
                  WHERE d.id = :PR_D2::uuid AND d.kapitan_id = :UCZESTNIK::uuid AND z.user_id = :UCZESTNIK::uuid AND z.kapitan), 1);
DELETE FROM notifications WHERE turniej_id = :PR_T::uuid;
DELETE FROM turnieje WHERE id = :PR_T::uuid;

SELECT _sekcja('Wycofanie i nazwa drużyny (migracja 187)');
\set WN_T '''ffffffff-0000-4000-8000-000000000301'''
\set WN_D '''ffffffff-0000-4000-8000-000000000302'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:WN_T::uuid, :ORGANIZATOR::uuid, 'Nazwy i wycofanie', 'piłka nożna', 'zapisy', CURRENT_DATE + 3);
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, kapitan_id)
VALUES (:WN_D::uuid, :WN_T::uuid, 'Stara nazwa', 'przyjeta', :CZLONEK::uuid);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
UPDATE turniej_druzyny SET nazwa = 'Nazwa w trakcie zapisów' WHERE id = :WN_D::uuid;
RESET ROLE;
SELECT _oczekuj('kapitan zmienia nazwę w trakcie zapisów',
                (SELECT count(*) FROM turniej_druzyny WHERE id = :WN_D::uuid AND nazwa = 'Nazwa w trakcie zapisów'), 1);
UPDATE turnieje SET status = 'zamkniete_zapisy' WHERE id = :WN_T::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj_wyjatek('kapitan nie zmieni nazwy po zamknięciu zapisów',
  format('UPDATE turniej_druzyny SET nazwa = ''Po czasie'' WHERE id = %L', :WN_D));
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
UPDATE turniej_druzyny SET nazwa = 'Nazwa od organizatora' WHERE id = :WN_D::uuid;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
DELETE FROM turniej_druzyny WHERE id = :WN_D::uuid;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('nie-kapitan nie prosi o wycofanie',
  format('SELECT zloz_prosbe_do_druzyny(%L, ''wycofanie'', NULL, NULL)', :WN_D));
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT zloz_prosbe_do_druzyny(:WN_D::uuid, 'wycofanie', NULL, NULL);
SELECT _oczekuj_wyjatek('kapitan nie przyjmie własnej prośby o wycofanie',
  format('SELECT rozpatrz_prosbe_do_druzyny((SELECT id FROM turniej_prosby WHERE druzyna_id = %L AND typ = ''wycofanie''), true)', :WN_D));
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT rozpatrz_prosbe_do_druzyny((SELECT id FROM turniej_prosby WHERE druzyna_id = :WN_D::uuid AND typ = 'wycofanie'), true);
RESET ROLE;
SELECT _oczekuj('organizator zmienia nazwę zawsze',
                (SELECT count(*) FROM turniej_druzyny WHERE id = :WN_D::uuid AND nazwa = 'Nazwa od organizatora'), 1);
SELECT _oczekuj('kapitan nie skasował drużyny (DELETE tylko organizator)',
                (SELECT count(*) FROM turniej_druzyny WHERE id = :WN_D::uuid), 1);
SELECT _oczekuj('po przyjęciu prośby drużyna jest wycofana, nie skasowana',
                (SELECT count(*) FROM turniej_druzyny WHERE id = :WN_D::uuid AND status = 'wycofana'), 1);
-- 188: autor cofa własną czekającą prośbę, cudzej ani rozpatrzonej nie.
UPDATE turniej_druzyny SET status = 'przyjeta' WHERE id = :WN_D::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT zloz_prosbe_do_druzyny(:WN_D::uuid, 'wycofanie', NULL, NULL);
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie cofnie cudzej prośby',
  format('SELECT anuluj_prosbe_do_druzyny((SELECT id FROM turniej_prosby WHERE druzyna_id = %L AND status = ''czeka'' LIMIT 1))', :WN_D));
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT anuluj_prosbe_do_druzyny((SELECT id FROM turniej_prosby WHERE druzyna_id = :WN_D::uuid AND status = 'czeka'));
SELECT _oczekuj_wyjatek('rozpatrzonej prośby nie da się cofnąć',
  format('SELECT anuluj_prosbe_do_druzyny((SELECT id FROM turniej_prosby WHERE druzyna_id = %L AND status = ''przyjeta''))', :WN_D));
RESET ROLE;
SELECT _oczekuj('autor cofnął czekającą prośbę',
                (SELECT count(*) FROM turniej_prosby WHERE druzyna_id = :WN_D::uuid AND status = 'czeka'), 0);
DELETE FROM notifications WHERE turniej_id = :WN_T::uuid;
DELETE FROM turnieje WHERE id = :WN_T::uuid;

SELECT _sekcja('Zaproszenie linkiem do prowadzenia turnieju (migracja 189)');
\set ZO_T '''ffffffff-0000-4000-8000-000000000401'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:ZO_T::uuid, :ORGANIZATOR::uuid, 'Z zaproszeniem', 'piłka nożna', 'zapisy', CURRENT_DATE + 3);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie utworzy zaproszenia',
  format('SELECT utworz_zaproszenie_osoby(%L, ''prowadzacy'')', :ZO_T));
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
CREATE TEMP TABLE _zo AS SELECT utworz_zaproszenie_osoby(:ZO_T::uuid, 'prowadzacy') AS kod;
GRANT SELECT ON _zo TO authenticated, anon;
SELECT _oczekuj_wyjatek('organizator nie przyjmie własnego zaproszenia',
  'SELECT przyjmij_zaproszenie_osoby((SELECT kod FROM _zo))');
RESET ROLE;
SET ROLE anon;
SELECT _oczekuj('niezalogowany widzi, do czego zaprasza link',
                (SELECT count(*) FROM zaproszenie_osoby_info((SELECT kod FROM _zo)) WHERE rola = 'prowadzacy'), 1);
SELECT _oczekuj('niezalogowany nie widzi listy kodów',
                (SELECT count(*) FROM turniej_zaproszenia_osob), 0);
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT przyjmij_zaproszenie_osoby((SELECT kod FROM _zo));
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('link działa tylko raz',
  'SELECT przyjmij_zaproszenie_osoby((SELECT kod FROM _zo))');
RESET ROLE;
SELECT _oczekuj('przyjęte zaproszenie daje rolę prowadzącego',
                (SELECT count(*) FROM turniej_osoby WHERE turniej_id = :ZO_T::uuid AND user_id = :CZLONEK::uuid
                   AND moze_prowadzic AND NOT moze_edytowac), 1);
-- Współorganizator tworzy zaproszenie linkiem (migracja 210); prowadzący nie.
UPDATE turniej_osoby SET moze_edytowac = true WHERE turniej_id = :ZO_T::uuid AND user_id = :CZLONEK::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT utworz_zaproszenie_osoby(:ZO_T::uuid, 'wspolorganizator');
RESET ROLE;
SELECT _oczekuj('współorganizator utworzył zaproszenie linkiem',
                (SELECT count(*) FROM turniej_zaproszenia_osob WHERE turniej_id = :ZO_T::uuid AND utworzyl = :CZLONEK::uuid), 1);
UPDATE turniej_osoby SET moze_edytowac = false WHERE turniej_id = :ZO_T::uuid AND user_id = :CZLONEK::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj_wyjatek('prowadzący nie utworzy zaproszenia',
  format('SELECT utworz_zaproszenie_osoby(%L, ''prowadzacy'')', :ZO_T));
RESET ROLE;
DROP TABLE _zo;
DELETE FROM turnieje WHERE id = :ZO_T::uuid;

SELECT _sekcja('Zaproszenie do prowadzenia turnieju mailem (migracja 192)');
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
INSERT INTO konfiguracja_poczty (klucz, wartosc)
VALUES ('url', 'http://atrapa.test/powiadom-goscia'), ('sekret', 'atrapa')
ON CONFLICT (klucz) DO NOTHING;
DELETE FROM net._wyslane;
\set ZM_T '''ffffffff-0000-4000-8000-000000000701'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:ZM_T::uuid, :ORGANIZATOR::uuid, 'Z zaproszeniem mailem', 'piłka nożna', 'zapisy', CURRENT_DATE + 3);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie wyśle zaproszenia mailem',
  format('SELECT zapros_osobe_mailem(%L, ''prowadzacy'', ''ktos@example.com'')', :ZM_T));
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('zły adres e-mail daje błąd',
  format('SELECT zapros_osobe_mailem(%L, ''prowadzacy'', ''to-nie-mail'')', :ZM_T));
SELECT zapros_osobe_mailem(:ZM_T::uuid, 'wspolorganizator', ' Ktos@Example.com ');
SELECT zapros_osobe_mailem(:ZM_T::uuid, 'prowadzacy', 'ktos@example.com');
SELECT zapros_osobe_mailem(:ZM_T::uuid, 'prowadzacy', 'ktos@example.com');
SELECT _oczekuj_wyjatek('czwarte zaproszenie na ten sam adres w ciągu doby daje błąd',
  format('SELECT zapros_osobe_mailem(%L, ''prowadzacy'', ''ktos@example.com'')', :ZM_T));
RESET ROLE;
SELECT _oczekuj('mail poszedł z powodem, rolą i kodem zaproszenia',
                (SELECT count(*) FROM net._wyslane w
                  WHERE w.body ->> 'powod' = 'zaproszenie_do_turnieju'
                    AND w.body ->> 'email' = 'ktos@example.com'
                    AND EXISTS (SELECT 1 FROM turniej_zaproszenia_osob z
                                 WHERE z.kod = w.body ->> 'kod' AND z.email = 'ktos@example.com'
                                   AND z.rola = w.body ->> 'rola')), 3);
-- Współorganizator wysyła zaproszenie mailem (migracja 210).
INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami, dodany_przez)
VALUES (:ZM_T::uuid, :CZLONEK::uuid, true, true, true, :ORGANIZATOR::uuid);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT zapros_osobe_mailem(:ZM_T::uuid, 'prowadzacy', 'ktos-z-zespolu@example.com');
RESET ROLE;
SELECT _oczekuj('współorganizator wysłał zaproszenie mailem',
                (SELECT count(*) FROM net._wyslane w WHERE w.body ->> 'email' = 'ktos-z-zespolu@example.com'), 1);
DELETE FROM net._wyslane;
DELETE FROM turnieje WHERE id = :ZM_T::uuid;
-- Atrapa poczty tylko na czas tej sekcji: włączona zostawiłaby wysyłkę
-- reszcie pliku, a `poczta-goscia.sql` liczy maile od zera.
DELETE FROM konfiguracja_poczty WHERE klucz IN ('url', 'sekret') AND wartosc IN ('http://atrapa.test/powiadom-goscia', 'atrapa');

SELECT _sekcja('Obserwowanie turnieju (migracja 184)');
\set OB_T '''ffffffff-0000-4000-8000-0000000001e1'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:OB_T::uuid, :ORGANIZATOR::uuid, 'Obserwowany', 'piłka nożna', 'zapisy', CURRENT_DATE);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
INSERT INTO turniej_obserwujacy (turniej_id, user_id) VALUES (:OB_T::uuid, :CZLONEK::uuid);
SELECT _oczekuj_wyjatek('nie da się zapisać do obserwowania kogoś innego',
  format('INSERT INTO turniej_obserwujacy (turniej_id, user_id) VALUES (%L, %L)', :OB_T, :OBCY));
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy nie widzi, kto obserwuje',
                (SELECT count(*) FROM turniej_obserwujacy WHERE turniej_id = :OB_T::uuid), 0);
DELETE FROM turniej_obserwujacy WHERE turniej_id = :OB_T::uuid;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('organizator też nie dostaje listy obserwujących',
                (SELECT count(*) FROM turniej_obserwujacy WHERE turniej_id = :OB_T::uuid), 0);
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('obserwujący widzi swój wpis (obcy nie skasował cudzego)',
                (SELECT count(*) FROM turniej_obserwujacy WHERE turniej_id = :OB_T::uuid), 1);
DELETE FROM turniej_obserwujacy WHERE turniej_id = :OB_T::uuid;
RESET ROLE;
SELECT _oczekuj('obserwujący przestał obserwować',
                (SELECT count(*) FROM turniej_obserwujacy WHERE turniej_id = :OB_T::uuid), 0);
DELETE FROM turnieje WHERE id = :OB_T::uuid;

SELECT _sekcja('Remis w tabeli: kolejność organizatora (migracja 179)');
\set RT_T '''ffffffff-0000-4000-8000-0000000001d1'''
\set RT_G '''ffffffff-0000-4000-8000-0000000001d2'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:RT_T::uuid, :ORGANIZATOR::uuid, 'Remis do testów', 'piłka nożna', 'trwa', CURRENT_DATE);
INSERT INTO turniej_grupy (id, turniej_id, nazwa) VALUES (:RT_G::uuid, :RT_T::uuid, 'A');
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, dodana_recznie, grupa_id) VALUES
  ('ffffffff-0000-4000-8000-0000000001e1', :RT_T::uuid, 'Alfa', 'przyjeta', true, :RT_G::uuid),
  ('ffffffff-0000-4000-8000-0000000001e2', :RT_T::uuid, 'Beta', 'przyjeta', true, :RT_G::uuid);
-- Remis 1:1, czyli identyczny bilans; zwycięzca grupy idzie do meczu zależnego.
INSERT INTO turniej_mecze (turniej_id, numer, faza, grupa_id, kolejka, druzyna_a_id, druzyna_b_id, status, wynik_a, wynik_b)
VALUES (:RT_T::uuid, 1, 'grupa', :RT_G::uuid, 1, 'ffffffff-0000-4000-8000-0000000001e1', 'ffffffff-0000-4000-8000-0000000001e2', 'zaplanowany', 0, 0);
INSERT INTO turniej_mecze (turniej_id, numer, faza, kolejka, zrodlo_a_grupa_id, zrodlo_a_miejsce)
VALUES (:RT_T::uuid, 2, 'final', 2, :RT_G::uuid, 1);
UPDATE turniej_mecze SET status = 'zakonczony', wynik_a = 1, wynik_b = 1 WHERE turniej_id = :RT_T::uuid AND numer = 1;
SELECT _oczekuj('przy remisie liczona kolejność daje 1. miejsce Alfie (po nazwie)',
  (SELECT count(*) FROM turniej_mecze WHERE turniej_id = :RT_T::uuid AND numer = 2 AND druzyna_a_id = 'ffffffff-0000-4000-8000-0000000001e1'), 1);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
UPDATE turniej_grupy SET kolejnosc_reczna = ARRAY['ffffffff-0000-4000-8000-0000000001e2','ffffffff-0000-4000-8000-0000000001e1']::uuid[],
       komentarz = 'Karne po meczu' WHERE id = :RT_G::uuid;
RESET ROLE;
SELECT _oczekuj('kolejność organizatora od razu przestawia drużynę w meczu zależnym',
  (SELECT count(*) FROM turniej_mecze WHERE turniej_id = :RT_T::uuid AND numer = 2 AND druzyna_a_id = 'ffffffff-0000-4000-8000-0000000001e2'), 1);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
UPDATE turniej_grupy SET komentarz = 'Przejęte' WHERE id = :RT_G::uuid;
RESET ROLE;
SELECT _oczekuj('obcy nie zmieni komentarza grupy (0 wierszy)',
  (SELECT count(*) FROM turniej_grupy WHERE id = :RT_G::uuid AND komentarz = 'Przejęte'), 0);
DELETE FROM turnieje WHERE id = :RT_T::uuid;

SELECT _sekcja('Ekran na halę: ogłoszenie i link (migracja 180)');
\set EK_T '''ffffffff-0000-4000-8000-0000000001f1'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:EK_T::uuid, :ORGANIZATOR::uuid, 'Ekran do testów', 'piłka nożna', 'trwa', CURRENT_DATE);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
UPDATE turnieje SET ekran_komunikat = 'Zbieramy na rehabilitację Marysi', ekran_link = 'https://zrzutka.pl/marysia',
       ekran_link_opis = 'Wesprzyj Marysię' WHERE id = :EK_T::uuid;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
UPDATE turnieje SET ekran_komunikat = 'Przejęte' WHERE id = :EK_T::uuid;
RESET ROLE;
SELECT _oczekuj('organizator zapisuje ogłoszenie i link ekranu, obcy nie (0 wierszy)',
  (SELECT count(*) FROM turnieje WHERE id = :EK_T::uuid AND ekran_komunikat = 'Zbieramy na rehabilitację Marysi'
     AND ekran_link = 'https://zrzutka.pl/marysia'), 1);
SET ROLE anon;
SELECT _oczekuj('ogłoszenie ekranu czyta każdy (ekran jest publiczny)',
  (SELECT count(*) FROM turnieje WHERE id = :EK_T::uuid AND ekran_link_opis = 'Wesprzyj Marysię'), 1);
RESET ROLE;
DO $$
BEGIN
  BEGIN
    UPDATE turnieje SET ekran_link = 'javascript:alert(1)' WHERE id = 'ffffffff-0000-4000-8000-0000000001f1';
    RAISE EXCEPTION 'RLS: link ekranu przyjął schemat inny niż http(s)';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE '  ✓ link ekranu tylko http(s) (CHECK)';
  END;
END $$;
DELETE FROM turnieje WHERE id = :EK_T::uuid;

SELECT _sekcja('Link kapitana: jednorazowe przejęcie drużyny (migracja 181)');
\set LK_T '''ffffffff-0000-4000-8000-000000000201'''
\set LK_D '''ffffffff-0000-4000-8000-000000000202'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:LK_T::uuid, :ORGANIZATOR::uuid, 'Kapitanowie do testów', 'piłka nożna', 'zamkniete_zapisy', CURRENT_DATE);
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, dodana_recznie)
VALUES (:LK_D::uuid, :LK_T::uuid, 'Bez kapitana', 'przyjeta', true);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
DO $$ BEGIN
  PERFORM przygotuj_linki_kapitanow('ffffffff-0000-4000-8000-000000000201');
  RAISE EXCEPTION 'RLS: obcy przygotował linki kapitanów';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM LIKE 'RLS:%' THEN RAISE; END IF;
  RAISE NOTICE '  ✓ linki kapitanów przygotowuje tylko organizator';
END $$;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT kod AS lk_kod FROM przygotuj_linki_kapitanow(:LK_T::uuid) WHERE druzyna_id = :LK_D::uuid \gset
SELECT _oczekuj('organizator dostaje kod dla drużyny bez kapitana', (SELECT count(*) FROM turniej_kody_kapitana WHERE druzyna_id = :LK_D::uuid), 1);
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy nie czyta kodów kapitana (0 wierszy)', (SELECT count(*) FROM turniej_kody_kapitana), 0);
SET ROLE anon;
SELECT _oczekuj('strona linku pokazuje drużynę także przed zalogowaniem',
  (SELECT count(*) FROM druzyna_po_kodzie_kapitana(:'lk_kod') WHERE nazwa = 'Bez kapitana'), 1);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT count(*) FROM przejmij_druzyne_kapitanem(:'lk_kod', NULL, 'Kapitan Testowy');
RESET ROLE;
SELECT _oczekuj('kapitan przejął drużynę: kapitan_id i flaga w składzie',
  (SELECT count(*) FROM turniej_druzyny d JOIN turniej_zawodnicy z ON z.druzyna_id = d.id
    WHERE d.id = :LK_D::uuid AND d.kapitan_id = :UCZESTNIK::uuid AND z.user_id = :UCZESTNIK::uuid AND z.kapitan), 1);
SELECT _oczekuj('link kapitana jest jednorazowy (kod zniknął)', (SELECT count(*) FROM turniej_kody_kapitana WHERE druzyna_id = :LK_D::uuid), 0);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
DO $$ BEGIN
  PERFORM przejmij_druzyne_kapitanem((SELECT 'NIEMA' || 'KOD'), NULL, 'Ktoś');
  RAISE EXCEPTION 'RLS: zużyty link kapitana zadziałał';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM LIKE 'RLS:%' THEN RAISE; END IF;
  RAISE NOTICE '  ✓ zużyty albo zły link kapitana nie działa';
END $$;
RESET ROLE;
DELETE FROM turnieje WHERE id = :LK_T::uuid;

SELECT _sekcja('Strzelec po fakcie i zawodnik dopisany w meczu (migracja 194)');
\set ZS_T '''ffffffff-0000-4000-8000-0000000001f1'''
\set ZS_A '''ffffffff-0000-4000-8000-0000000001f2'''
\set ZS_B '''ffffffff-0000-4000-8000-0000000001f3'''
\set ZS_M '''ffffffff-0000-4000-8000-0000000001f4'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:ZS_T::uuid, :ORGANIZATOR::uuid, 'Strzelcy do testów', 'piłka nożna', 'trwa', CURRENT_DATE);
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, dodana_recznie) VALUES
  (:ZS_A::uuid, :ZS_T::uuid, 'Alfa', 'przyjeta', true), (:ZS_B::uuid, :ZS_T::uuid, 'Beta', 'przyjeta', true);
INSERT INTO turniej_zawodnicy (id, druzyna_id, turniej_id, imie) VALUES
  ('ffffffff-0000-4000-8000-0000000001f5', :ZS_A::uuid, :ZS_T::uuid, 'Adam z Alfy'),
  ('ffffffff-0000-4000-8000-0000000001f6', :ZS_B::uuid, :ZS_T::uuid, 'Bartek z Bety');
INSERT INTO turniej_mecze (id, turniej_id, numer, faza, kolejka, druzyna_a_id, druzyna_b_id)
VALUES (:ZS_M::uuid, :ZS_T::uuid, 1, 'liga', 1, :ZS_A::uuid, :ZS_B::uuid);
INSERT INTO turniej_zdarzenia (id, mecz_id, turniej_id, druzyna_id, typ)
VALUES ('ffffffff-0000-4000-8000-0000000001f7', :ZS_M::uuid, :ZS_T::uuid, :ZS_A::uuid, 'gol');
UPDATE turniej_mecze SET status = 'zakonczony' WHERE id = :ZS_M::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie zmieni strzelca',
  'SELECT ustaw_strzelca_zdarzenia(''ffffffff-0000-4000-8000-0000000001f7'', ''ffffffff-0000-4000-8000-0000000001f5'')');
SELECT _oczekuj_wyjatek('obcy nie dopisze zawodnika do meczu',
  format('SELECT dopisz_zawodnika_w_meczu(%L, %L, ''Ktoś'')', :ZS_M, :ZS_A));
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('strzelec musi być z drużyny zdarzenia',
  'SELECT ustaw_strzelca_zdarzenia(''ffffffff-0000-4000-8000-0000000001f7'', ''ffffffff-0000-4000-8000-0000000001f6'')');
SELECT ustaw_strzelca_zdarzenia('ffffffff-0000-4000-8000-0000000001f7', 'ffffffff-0000-4000-8000-0000000001f5');
SELECT dopisz_zawodnika_w_meczu(:ZS_M::uuid, :ZS_A::uuid, 'Czarek dopisany') AS zs_nowy \gset
SELECT _oczekuj_wyjatek('dopisany tylko do drużyny z tego meczu',
  format('SELECT dopisz_zawodnika_w_meczu(%L, %L, ''Obcy'')', :ZS_M, 'ffffffff-0000-4000-8000-0000000001e1'));
RESET ROLE;
SELECT _oczekuj('strzelec dopisany w meczu już rozegranym, wynik bez zmian',
  (SELECT count(*) FROM turniej_zdarzenia WHERE id = 'ffffffff-0000-4000-8000-0000000001f7'
     AND zawodnik_id = 'ffffffff-0000-4000-8000-0000000001f5'), 1);
SELECT _oczekuj('wynik meczu został 1:0',
  (SELECT count(*) FROM turniej_mecze WHERE id = :ZS_M::uuid AND wynik_a = 1 AND wynik_b = 0), 1);
SELECT _oczekuj('prowadzący dopisał zawodnika do składu',
  (SELECT count(*) FROM turniej_zawodnicy WHERE id = :'zs_nowy'::uuid AND druzyna_id = :ZS_A::uuid AND imie = 'Czarek dopisany'), 1);
-- 195: gol Alfy zamieniony na samobój zawodnika Bety, wynik zostaje 1:0.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie zamieni gola na samobój',
  'SELECT zamien_gol_samoboj(''ffffffff-0000-4000-8000-0000000001f7'', NULL)');
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('samobój musi strzelić zawodnik drużyny przeciwnej',
  'SELECT zamien_gol_samoboj(''ffffffff-0000-4000-8000-0000000001f7'', ''ffffffff-0000-4000-8000-0000000001f5'')');
SELECT zamien_gol_samoboj('ffffffff-0000-4000-8000-0000000001f7', 'ffffffff-0000-4000-8000-0000000001f6');
RESET ROLE;
SELECT _oczekuj('gol zamieniony na samobój zawodnika rywala',
  (SELECT count(*) FROM turniej_zdarzenia WHERE id = 'ffffffff-0000-4000-8000-0000000001f7'
     AND typ = 'samobojczy' AND druzyna_id = :ZS_B::uuid AND zawodnik_id = 'ffffffff-0000-4000-8000-0000000001f6'), 1);
SELECT _oczekuj('po zamianie na samobój wynik dalej 1:0',
  (SELECT count(*) FROM turniej_mecze WHERE id = :ZS_M::uuid AND wynik_a = 1 AND wynik_b = 0), 1);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT zamien_gol_samoboj('ffffffff-0000-4000-8000-0000000001f7', NULL);
RESET ROLE;
SELECT _oczekuj('„To nie samobój” wraca do gola drużyny, która dostała bramkę',
  (SELECT count(*) FROM turniej_zdarzenia WHERE id = 'ffffffff-0000-4000-8000-0000000001f7'
     AND typ = 'gol' AND druzyna_id = :ZS_A::uuid AND zawodnik_id IS NULL), 1);
-- 197: prowadzący mecze (bez prawa do składów) dopisuje zawodnika ze strony
-- drużyny. Obcy nie. Dopisanie, nie usuwanie: DELETE dalej odbija RLS.
INSERT INTO turniej_osoby (turniej_id, user_id) VALUES (:ZS_T::uuid, :UCZESTNIK::uuid);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy nie prowadzi w turnieju',
  (SELECT count(*) FROM (SELECT 1 WHERE czy_prowadzi_w_turnieju(:ZS_T::uuid)) x), 0);
SELECT _oczekuj_wyjatek('obcy nie dopisze zawodnika do drużyny',
  format('SELECT dopisz_zawodnika_do_druzyny(%L, ''Ktoś'')', :ZS_A));
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('prowadzący mecze prowadzi w turnieju',
  (SELECT count(*) FROM (SELECT 1 WHERE czy_prowadzi_w_turnieju(:ZS_T::uuid)) x), 1);
SELECT dopisz_zawodnika_do_druzyny(:ZS_A::uuid, 'Dopisany przez prowadzącego') AS zs_prow \gset
DELETE FROM turniej_zawodnicy WHERE id = :'zs_prow'::uuid;
RESET ROLE;
SELECT _oczekuj('prowadzący dopisał zawodnika, ale nie usunął (RLS)',
  (SELECT count(*) FROM turniej_zawodnicy WHERE id = :'zs_prow'::uuid AND druzyna_id = :ZS_A::uuid), 1);
DELETE FROM turnieje WHERE id = :ZS_T::uuid;
SELECT _sekcja('Wymagany numer telefonu (migracja 198)');

-- Numer z profilu był do `198` czytelny dla KAŻDEGO (polityka `USING (true)`
-- bez ograniczenia kolumn). Ta asercja pilnuje, żeby nie wrócił — także przez
-- `select('*')`, który ma się wywalić głośno, nie oddać numer po cichu.
UPDATE profiles SET phone = '+48500600700', phone_consent = true
 WHERE id = :UCZESTNIK::uuid;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj_odmowe('anon NIE czyta numeru z profilu',
  format('SELECT phone FROM profiles WHERE id = %L', :UCZESTNIK));
SELECT _oczekuj_odmowe('anon NIE pobierze profilu przez select(*)',
  format('SELECT * FROM profiles WHERE id = %L', :UCZESTNIK));
SELECT _oczekuj('anon NADAL czyta imię i awatar z profilu',
                (SELECT count(*) FROM (SELECT display_name, avatar_url FROM profiles
                                        WHERE id = :UCZESTNIK::uuid) s), 1);
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_odmowe('zalogowany NIE czyta cudzego numeru z profilu',
  format('SELECT phone FROM profiles WHERE id = %L', :UCZESTNIK));
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('własny numer czyta się przez moj_telefon()',
                (SELECT count(*) FROM moj_telefon() WHERE phone = '+48500600700'), 1);
RESET ROLE;

\set MECZ_TEL '''bbbbbbbb-0000-4000-8000-000000000193'''
INSERT INTO events (id, organizer_id, organizer_name, sport, field_name, event_date,
                    event_time, max_players, visibility, require_phone)
VALUES (:MECZ_TEL::uuid, :ORGANIZATOR::uuid, 'Ola Organizatorka', 'piłka nożna', 'Boisko RLS tel.',
        CURRENT_DATE + 5, '20:00', 10, 'public', true);
UPDATE profiles SET phone = NULL, phone_consent = false WHERE id = :OBCY::uuid;

SET ROLE authenticated;
-- Bez numeru — odbity, i to przez KAŻDĄ drogę do składu, nie tylko „Dołącz".
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('gracz BEZ numeru nie zapisze się (dolacz_do_meczu)',
  format('SELECT * FROM dolacz_do_meczu(%L, %L)', :MECZ_TEL, 'Obcy'));
SELECT _oczekuj_wyjatek('gracz BEZ numeru nie wstawi wiersza z pominięciem funkcji',
  format('INSERT INTO event_participants (event_id, user_id, name) VALUES (%L, %L, %L)',
         :MECZ_TEL, :OBCY, 'Obcy'));
-- „Obserwuję" to nie udział — przechodzi. Przejście na „gram" już nie.
INSERT INTO event_participants (event_id, user_id, name, is_reserve, rsvp)
VALUES (:MECZ_TEL::uuid, :OBCY::uuid, 'Obcy', true, 'maybe');
SELECT _oczekuj_wyjatek('obserwujący BEZ numeru nie przejdzie na „gram"',
  format('UPDATE event_participants SET rsvp = %L WHERE event_id = %L AND user_id = %L',
         'yes', :MECZ_TEL, :OBCY));
-- Z numerem — wchodzi.
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT * FROM dolacz_do_meczu(:MECZ_TEL::uuid, 'Ula Uczestniczka');
-- Organizator dopisuje gościa bez numeru — wolno, to nie jest zapis.
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
INSERT INTO event_participants (event_id, user_id, name, is_guest, added_by)
VALUES (:MECZ_TEL::uuid, NULL, 'Kolega z WhatsAppa', true, :ORGANIZATOR::uuid);
RESET ROLE;
SELECT _oczekuj('w składzie: gracz z numerem + gość dopisany przez organizatora',
                (SELECT count(*) FROM event_participants
                  WHERE event_id = :MECZ_TEL::uuid AND rsvp = 'yes'), 2);

-- Gość bez konta: bez numeru odbity, z numerem wchodzi.
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj_wyjatek('gość BEZ numeru nie zapisze się',
  format('SELECT * FROM dolacz_do_meczu_jako_goscie(%L, %L, %L)',
         :MECZ_TEL, 'Gosia Gość', 'gosia-tel@example.com'));
SELECT _oczekuj_wyjatek('gość ze śmieciem zamiast numeru nie zapisze się',
  format('SELECT * FROM dolacz_do_meczu_jako_goscie(%L, %L, %L, p_telefon => %L)',
         :MECZ_TEL, 'Gosia Gość', 'gosia-tel@example.com', 'abc'));
SELECT * FROM dolacz_do_meczu_jako_goscie(:MECZ_TEL::uuid, 'Gosia Gość',
                                          'gosia-tel@example.com', p_telefon => '600 700 800');
RESET ROLE;

-- Numery widzi organizator, i tylko on.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('organizator widzi numery: gracza z profilu i gościa',
                (SELECT count(*) FROM telefony_skladu(:MECZ_TEL::uuid)), 2);
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('uczestnik NIE widzi numerów reszty składu',
                (SELECT count(*) FROM telefony_skladu(:MECZ_TEL::uuid)), 0);
-- Zwykły mecz nie ujawnia nikomu niczego, nawet organizatorowi.
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('na meczu BEZ wymogu organizator nie dostaje numerów',
                (SELECT count(*) FROM telefony_skladu(:MECZ::uuid)), 0);
RESET ROLE;
SET ROLE anon;
SELECT _oczekuj_odmowe('anon nie woła telefony_skladu()',
  format('SELECT * FROM telefony_skladu(%L)', :MECZ_TEL));
RESET ROLE;
DELETE FROM events WHERE id = :MECZ_TEL::uuid;
UPDATE profiles SET phone = NULL, phone_consent = false WHERE id = :UCZESTNIK::uuid;

SELECT _sekcja('Powtórzony zapis gościa nie oddaje cudzego tokenu (migracja 211)');
-- Token wpisu gościa to sekret na okaziciela: wypisanie, przejęcie wpisu.
-- Do 211 dostawał go każdy, kto zapisał się na ten mecz tym samym adresem,
-- czyli wystarczało znać e-mail kolegi i mieć link do meczu.
\set MECZ_POWT '''bbbbbbbb-0000-4000-8000-000000000211'''
INSERT INTO events (id, organizer_id, organizer_name, sport, field_name, event_date,
                    event_time, max_players, visibility)
VALUES (:MECZ_POWT::uuid, :ORGANIZATOR::uuid, 'Ola Organizatorka', 'piłka nożna', 'Boisko RLS powt.',
        CURRENT_DATE + 5, '20:00', 10, 'public');

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('pierwszy zapis gościa dostaje swój token',
                (SELECT count(*) FROM dolacz_do_meczu_jako_goscie(
                   :MECZ_POWT::uuid, 'Pierwszy Gość', 'powt-gosc@example.com')
                  WHERE claim_token IS NOT NULL AND NOT already_joined), 1);
SELECT _oczekuj('drugi zapis tym samym adresem NIE dostaje tokenu',
                (SELECT count(*) FROM dolacz_do_meczu_jako_goscie(
                   :MECZ_POWT::uuid, 'Ktoś Inny', 'POWT-gosc@example.com ')
                  WHERE claim_token IS NULL AND already_joined), 1);
SELECT _oczekuj('drugi zapis nie mówi, czy adres ma konto',
                (SELECT count(*) FROM dolacz_do_meczu_jako_goscie(
                   :MECZ_POWT::uuid, 'Ktoś Inny', 'powt-gosc@example.com')
                  WHERE NOT has_account), 1);
RESET ROLE;
SELECT _oczekuj('powtórzony zapis nie dokłada wiersza',
                (SELECT count(*) FROM event_participants WHERE event_id = :MECZ_POWT::uuid), 1);

-- Adres należący do konta, które jest już w składzie: bez tokenu i bez
-- zdradzania, że to konto.
INSERT INTO event_participants (event_id, user_id, name)
VALUES (:MECZ_POWT::uuid, :UCZESTNIK::uuid, 'Ula Uczestniczka');
SELECT email AS email_uczestnika FROM auth.users WHERE id = :UCZESTNIK::uuid \gset
SET ROLE anon;
SELECT _oczekuj('adres konta ze składu: bez tokenu i bez has_account',
                (SELECT count(*) FROM dolacz_do_meczu_jako_goscie(
                   :MECZ_POWT::uuid, 'Ktoś Inny', :'email_uczestnika')
                  WHERE claim_token IS NULL AND already_joined AND NOT has_account), 1);
RESET ROLE;
DELETE FROM events WHERE id = :MECZ_POWT::uuid;

SELECT _sekcja('Odsłony: zapis dla każdego, odczyt admin, organizator po udostępnieniu (214-216)');

\set OD_ADMIN   '''abababab-0000-4000-8000-000000000214'''
\set OD_TURNIEJ '''abababab-0000-4000-8000-0000000002a4'''
INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
  (:OD_ADMIN::uuid, 'rls-odslony-admin@example.com', now(), '{"display_name":"Ada Analityk"}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO profiles (id, is_admin) VALUES (:OD_ADMIN::uuid, true)
ON CONFLICT (id) DO UPDATE SET is_admin = true;
INSERT INTO turnieje (id, organizator_id, nazwa, sport, status, data_startu)
VALUES (:OD_TURNIEJ::uuid, :T_ORGANIZATOR::uuid, 'Odsłony do testów', 'piłka nożna', 'trwa', CURRENT_DATE);
-- Adres z nazwą nadaje wyzwalacz przy zakładaniu turnieju (migracja 177).
SELECT slug AS od_slug FROM adresy_z_nazwa WHERE turniej_id = :OD_TURNIEJ::uuid \gset
DELETE FROM odslony;

SET ROLE anon;
SELECT zapisz_odslone('/turnieje/' || :'od_slug', 'tabela', 'zewnetrzne', 'l.facebook.com', 'qr-plakat',
                      'telefon', '203.0.113.7', 'Mozilla/5.0 test', 'Poznań', 'WP', 'pl');
-- Ten sam człowiek, ta sama strona i zakładka w ciągu 30 s: nie liczymy drugi raz.
SELECT zapisz_odslone('/turnieje/' || :'od_slug', 'tabela', 'zewnetrzne', NULL, NULL,
                      'telefon', '203.0.113.7', 'Mozilla/5.0 test', NULL, NULL, NULL);
SELECT zapisz_odslone('/turnieje/' || :OD_TURNIEJ || '/mecz/12', NULL, 'wewnetrzne', NULL, NULL,
                      'telefon', '203.0.113.7', 'Mozilla/5.0 test', NULL, NULL, NULL);
SELECT zapisz_odslone('/admin/analityka', NULL, NULL, NULL, NULL, NULL, '203.0.113.7', 'x', NULL, NULL, NULL);
SELECT _oczekuj_odmowe('anon NIE czyta odsłon (brak uprawnień, nie tylko 0 wierszy)', 'SELECT count(*) FROM odslony');
SELECT _oczekuj_odmowe('anon nie dopisze odsłony z pominięciem funkcji',
  'INSERT INTO odslony (gosc, sciezka, rodzaj) VALUES (''x'', ''/'', ''glowna'')');
SELECT _oczekuj_wyjatek('anon nie wywoła raportu turnieju',
  format('SELECT analityka_turnieju(%L, CURRENT_DATE, CURRENT_DATE)', :OD_TURNIEJ));
RESET ROLE;

SELECT _oczekuj('powtórka w 30 s i panel admina nie są liczone (2 wiersze)',
                (SELECT count(*) FROM odslony), 2);
SELECT _oczekuj('adres z nazwą trafia w turniej, zakładka i miasto zapisane',
                (SELECT count(*) FROM odslony WHERE turniej_id = :OD_TURNIEJ::uuid AND podstrona = 'info'
                   AND zakladka = 'tabela' AND miasto = 'Poznań' AND kampania = 'qr-plakat' AND kraj = 'PL'), 1);
SELECT _oczekuj('podstrona meczu turnieju z numerem',
                (SELECT count(*) FROM odslony WHERE turniej_id = :OD_TURNIEJ::uuid AND podstrona = 'mecz'
                   AND szczegol = '12'), 1);
SELECT _oczekuj('jeden pseudonim na tę samą osobę w dniu',
                (SELECT count(DISTINCT gosc) FROM odslony), 1);
SELECT _oczekuj('adres IP nie trafia do żadnej kolumny',
                (SELECT count(*) FROM odslony o WHERE o::text LIKE '%203.0.113.7%'), 0);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('zalogowany bez admina NIE czyta odsłon', (SELECT count(*) FROM odslony), 0);
SELECT _oczekuj_wyjatek('zalogowany bez admina nie wywoła przeglądu',
  'SELECT analityka_przeglad(CURRENT_DATE, CURRENT_DATE)');
SELECT _oczekuj_wyjatek('zalogowany bez admina nie zobaczy nowych kont',
  'SELECT analityka_konta(CURRENT_DATE, CURRENT_DATE)');
SELECT _oczekuj_odmowe('nikt nie czyta soli dnia', 'SELECT * FROM odslony_sol');
-- Zalogowany: wejście niesie jego konto, a nie to, co poda przeglądarka.
SELECT zapisz_odslone('/ligi/' || :'od_slug', NULL, 'wewnetrzne', NULL, NULL,
                      'komputer', '198.51.100.1', 'Inna przeglądarka', NULL, NULL, NULL);
SELECT set_config('request.jwt.claim.sub', :OD_ADMIN, false);
SELECT _oczekuj('admin czyta odsłony', (SELECT count(*) FROM odslony), 3);
SELECT _oczekuj('odsłona zalogowanego ma jego konto',
                (SELECT count(*) FROM odslony WHERE user_id = :OBCY::uuid), 1);
SELECT _oczekuj('admin: raport turnieju liczy 2 osoby',
                (SELECT (analityka_turnieju(:OD_TURNIEJ::uuid, CURRENT_DATE, CURRENT_DATE)->'suma'->>'goscie')::bigint), 2);
SELECT _oczekuj('admin: przegląd ma turniej na liście',
                (SELECT jsonb_array_length(analityka_przeglad(CURRENT_DATE - 6, CURRENT_DATE)->'turnieje')::bigint), 1);
SELECT _oczekuj('admin: lista nowych kont się liczy',
                (SELECT CASE WHEN jsonb_typeof(analityka_konta(CURRENT_DATE - 6, CURRENT_DATE)) = 'array' THEN 1 ELSE 0 END)::bigint, 1);

-- 215: statystyki turnieju dla organizatora, dopiero gdy admin je udostępni.
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
-- Organizator sam ogląda swój turniej: to obsługa, nie publiczność.
SELECT zapisz_odslone('/turnieje/' || :'od_slug', NULL, 'wewnetrzne', NULL, NULL,
                      'telefon', '192.0.2.50', 'Telefon organizatora', NULL, NULL, NULL);
SELECT _oczekuj_wyjatek('organizator bez udostępnienia nie widzi statystyk',
  format('SELECT analityka_turnieju(%L, CURRENT_DATE, CURRENT_DATE)', :OD_TURNIEJ));
SELECT _oczekuj_wyjatek('organizator bez udostępnienia nie widzi aktywności turnieju (216)',
  format('SELECT analityka_turnieju_aktywnosc(%L)', :OD_TURNIEJ));
SELECT _oczekuj_wyjatek('organizator nie dostanie listy wszystkich turniejów (216)',
  'SELECT analityka_lista_turniejow()');
SELECT _oczekuj_odmowe('organizator nie udostępni statystyk sam sobie',
  format('INSERT INTO turniej_statystyki_udostepnione (turniej_id) VALUES (%L)', :OD_TURNIEJ));
SELECT set_config('request.jwt.claim.sub', :OD_ADMIN, false);
INSERT INTO turniej_statystyki_udostepnione (turniej_id) VALUES (:OD_TURNIEJ::uuid);
SELECT _oczekuj('admin: lista wszystkich turniejów zawiera turniej bez drużyn (216)',
                (SELECT count(*) FROM jsonb_array_elements(analityka_lista_turniejow()) e
                  WHERE e->>'id' = :OD_TURNIEJ), 1);
SELECT _oczekuj('admin: obsługa turnieju nie wlicza się do odwiedzających',
                (SELECT (analityka_turnieju(:OD_TURNIEJ::uuid, CURRENT_DATE, CURRENT_DATE)->'suma'->>'goscie')::bigint), 2);
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj('organizator po udostępnieniu widzi statystyki',
                (SELECT (analityka_turnieju(:OD_TURNIEJ::uuid, CURRENT_DATE, CURRENT_DATE)->'suma'->>'goscie')::bigint), 2);
SELECT _oczekuj('organizator po udostępnieniu widzi aktywność turnieju (216)',
                (SELECT (analityka_turnieju_aktywnosc(:OD_TURNIEJ::uuid)->'mecze'->>'wszystkie')::bigint), 0);
SELECT _oczekuj('organizator nie dostaje imion i e-maili nowych kont',
                (SELECT jsonb_array_length(analityka_turnieju(:OD_TURNIEJ::uuid, CURRENT_DATE, CURRENT_DATE)->'konta')::bigint), 0);
SELECT _oczekuj('organizator widzi, że statystyki są udostępnione',
                (SELECT count(*) FROM turniej_statystyki_udostepnione WHERE turniej_id = :OD_TURNIEJ::uuid), 1);
-- Wyłączyć też może tylko admin; polityka DELETE po cichu kasuje 0 wierszy.
DELETE FROM turniej_statystyki_udostepnione WHERE turniej_id = :OD_TURNIEJ::uuid;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy nie widzi udostępnień',
                (SELECT count(*) FROM turniej_statystyki_udostepnione), 0);
SELECT _oczekuj_wyjatek('obcy nie zobaczy aktywności udostępnionego turnieju (216)',
  format('SELECT analityka_turnieju_aktywnosc(%L)', :OD_TURNIEJ));
SELECT _oczekuj_wyjatek('obcy nie zobaczy statystyk udostępnionego turnieju',
  format('SELECT analityka_turnieju(%L, CURRENT_DATE, CURRENT_DATE)', :OD_TURNIEJ));
RESET ROLE;
SELECT _oczekuj('organizator nie wyłączył udostępnienia',
                (SELECT count(*) FROM turniej_statystyki_udostepnione WHERE turniej_id = :OD_TURNIEJ::uuid), 1);

-- 217: czas na stronie, „teraz”, lejek w bazie, kohorty, dodatki turnieju.
SET ROLE anon;
SELECT zapisz_odslone('/turnieje/' || :'od_slug' || '/ekran', NULL, 'bezposrednie', NULL, 'link',
                      'komputer', '203.0.113.9', 'Ekran 217', NULL, NULL, NULL, true) AS od_id \gset
SELECT _oczekuj('powtórka w 30 s oddaje numer tamtego wejścia (217)',
                (SELECT CASE WHEN zapisz_odslone('/turnieje/' || :'od_slug' || '/ekran', NULL, 'bezposrednie', NULL, NULL,
                                                 'komputer', '203.0.113.9', 'Ekran 217', NULL, NULL, NULL, true) = :od_id
                             THEN 1 ELSE 0 END)::bigint, 1);
-- Ktoś inny (inna przeglądarka) nie przedłuży cudzego wejścia; czas idzie tylko w górę.
SELECT odslona_trwa(:od_id, 95, '203.0.113.9', 'Inna przeglądarka');
SELECT odslona_trwa(:od_id, 125, '203.0.113.9', 'Ekran 217');
SELECT odslona_trwa(:od_id, 60, '203.0.113.9', 'Ekran 217');
SELECT _oczekuj_wyjatek('anon nie zobaczy, kto jest teraz (217)', 'SELECT analityka_teraz()');
SELECT _oczekuj_wyjatek('anon nie zobaczy lejka (217)', 'SELECT analityka_akcje(30)');
SELECT _oczekuj_wyjatek('anon nie zobaczy zaangażowania (217)',
  'SELECT analityka_zaangazowanie(CURRENT_DATE, CURRENT_DATE)');
RESET ROLE;
SELECT _oczekuj('czas na stronie: tylko ta sama osoba i tylko w górę (217)',
                (SELECT czas_s FROM odslony WHERE id = :od_id)::bigint, 125);
SELECT _oczekuj('wejście z aplikacji i z wysłanego linku zapisane (217)',
                (SELECT count(*) FROM odslony WHERE id = :od_id AND pwa AND kampania = 'link'), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('zalogowany bez admina nie zobaczy kohort (217)', 'SELECT analityka_kohorty(12)');
SELECT _oczekuj_wyjatek('zalogowany bez admina nie zobaczy lejka (217)', 'SELECT analityka_akcje(30)');
SELECT _oczekuj_wyjatek('obcy nie zobaczy dodatków turnieju (217)',
  format('SELECT analityka_turnieju_wiecej(%L)', :OD_TURNIEJ));
SELECT _oczekuj_wyjatek('obcy nie zobaczy, kto jest teraz na turnieju (217)',
  format('SELECT analityka_teraz(%L)', :OD_TURNIEJ));
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj('organizator po udostępnieniu: ekran turnieju włączony teraz (217)',
                (SELECT (analityka_teraz(:OD_TURNIEJ::uuid)->>'ekrany')::bigint), 1);
SELECT _oczekuj('organizator: wejścia z wysłanego linku (217)',
                (SELECT (analityka_turnieju_wiecej(:OD_TURNIEJ::uuid)->>'linki_wyslane')::bigint), 1);
SELECT _oczekuj('organizator: mediana czasu na swoim turnieju (217)',
                (SELECT (analityka_zaangazowanie(CURRENT_DATE, CURRENT_DATE, :OD_TURNIEJ::uuid)->>'mediana_s')::bigint), 125);
SELECT _oczekuj_wyjatek('organizator nie zobaczy, kto jest teraz w całym serwisie (217)', 'SELECT analityka_teraz()');
SELECT _oczekuj_wyjatek('organizator nie zobaczy zaangażowania całego serwisu (217)',
  'SELECT analityka_zaangazowanie(CURRENT_DATE, CURRENT_DATE)');
SELECT set_config('request.jwt.claim.sub', :OD_ADMIN, false);
SELECT _oczekuj('admin: lejek liczony w bazie (217)',
                (SELECT CASE WHEN jsonb_typeof(analityka_akcje(30)->'typy') = 'array' THEN 1 ELSE 0 END)::bigint, 1);
SELECT _oczekuj('admin: kohorty kont (217)',
                (SELECT CASE WHEN jsonb_typeof(analityka_kohorty(12)->'tygodnie') = 'array' THEN 1 ELSE 0 END)::bigint, 1);
SELECT _oczekuj('admin: teraz w całym serwisie (217)',
                (SELECT CASE WHEN (analityka_teraz()->>'teraz')::int >= 1 THEN 1 ELSE 0 END)::bigint, 1);
RESET ROLE;
DELETE FROM odslony;
DELETE FROM turnieje WHERE id = :OD_TURNIEJ::uuid;
DELETE FROM profiles WHERE id = :OD_ADMIN::uuid;
DELETE FROM auth.users WHERE id = :OD_ADMIN::uuid;

SELECT _sekcja('Wyniki zgłaszane przez kapitanów (migracja 219)');
\set WK_T '''ffffffff-0000-4000-8000-000000000501'''
\set WK_A '''ffffffff-0000-4000-8000-000000000502'''
\set WK_B '''ffffffff-0000-4000-8000-000000000503'''
\set WK_M '''ffffffff-0000-4000-8000-000000000504'''
\set WK_ZA '''ffffffff-0000-4000-8000-000000000505'''
\set WK_ZB '''ffffffff-0000-4000-8000-000000000506'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, format, status, data_startu)
VALUES (:WK_T::uuid, :ORGANIZATOR::uuid, 'Liga z wynikami od kapitanów', 'piłka nożna', 'liga', 'trwa', CURRENT_DATE);
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, kapitan_id) VALUES
  (:WK_A::uuid, :WK_T::uuid, 'Gospodarze', 'przyjeta', :CZLONEK::uuid),
  (:WK_B::uuid, :WK_T::uuid, 'Goście', 'przyjeta', NULL);
INSERT INTO turniej_zawodnicy (id, druzyna_id, turniej_id, imie) VALUES
  (:WK_ZA::uuid, :WK_A::uuid, :WK_T::uuid, 'Strzelec gospodarzy'),
  (:WK_ZB::uuid, :WK_B::uuid, :WK_T::uuid, 'Strzelec gości');
INSERT INTO turniej_mecze (id, turniej_id, numer, faza, druzyna_a_id, druzyna_b_id)
VALUES (:WK_M::uuid, :WK_T::uuid, 1, 'liga', :WK_A::uuid, :WK_B::uuid);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj_wyjatek('bez włączonego ustawienia kapitan nie zgłasza wyniku',
  format('SELECT zglos_wynik_meczu(%L, 2, 1)', :WK_M));
RESET ROLE;
UPDATE turnieje SET wyniki_od_kapitanow = true WHERE id = :WK_T::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('postronny nie zgłasza wyniku',
  format('SELECT zglos_wynik_meczu(%L, 2, 1)', :WK_M));
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj_wyjatek('strzelec spoza składu drużyny odbity',
  format('SELECT zglos_wynik_meczu(%L, 1, 0, NULL, NULL, NULL, ARRAY[%L]::uuid[], ''{}''::uuid[])', :WK_M, :WK_ZB));
SELECT _oczekuj_wyjatek('więcej strzelców niż goli odbite',
  format('SELECT zglos_wynik_meczu(%L, 0, 1, NULL, NULL, NULL, ARRAY[%L]::uuid[], ''{}''::uuid[])', :WK_M, :WK_ZA));
SELECT zglos_wynik_meczu(:WK_M::uuid, 1, 0, NULL, NULL, NULL, ARRAY[:WK_ZA::uuid], '{}'::uuid[]);
SELECT zglos_wynik_meczu(:WK_M::uuid, 2, 1, NULL, NULL, NULL, ARRAY[:WK_ZA::uuid], ARRAY[:WK_ZB::uuid]);
SELECT _oczekuj('kapitan widzi swoje zgłoszenia, czeka tylko najnowsze',
                (SELECT count(*) FROM turniej_wyniki_zgloszone WHERE mecz_id = :WK_M::uuid AND status = 'czeka' AND wynik_a = 2), 1);
SELECT _oczekuj_odmowe('kapitan nie pisze do tabeli zgłoszeń wprost',
  format('INSERT INTO turniej_wyniki_zgloszone (turniej_id, mecz_id, druzyna_id, zglosil, wynik_a, wynik_b) VALUES (%L, %L, %L, %L, 9, 0)', :WK_T, :WK_M, :WK_A, :CZLONEK));
SELECT _oczekuj_wyjatek('kapitan nie zatwierdza własnego wyniku',
  format('SELECT rozpatrz_wynik_zgloszony((SELECT id FROM turniej_wyniki_zgloszone WHERE mecz_id = %L AND status = ''czeka''), true)', :WK_M));
RESET ROLE;
SELECT _oczekuj('kapitan nie zmienił meczu',
                (SELECT count(*) FROM turniej_mecze WHERE id = :WK_M::uuid AND status = 'zaplanowany' AND wynik_a = 0), 1);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('postronny nie widzi zgłoszonych wyników',
                (SELECT count(*) FROM turniej_wyniki_zgloszone WHERE turniej_id = :WK_T::uuid), 0);
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('organizator widzi czekające zgłoszenie',
                (SELECT count(*) FROM turniej_wyniki_zgloszone WHERE turniej_id = :WK_T::uuid AND status = 'czeka'), 1);
SELECT _oczekuj_wyjatek('przyjęcie bez wyniku w meczu odbite',
  format('SELECT rozpatrz_wynik_zgloszony((SELECT id FROM turniej_wyniki_zgloszone WHERE mecz_id = %L AND status = ''czeka''), true)', :WK_M));
RESET ROLE;
UPDATE turniej_mecze SET wynik_a = 2, wynik_b = 1, status = 'zakonczony', zakonczony_at = now() WHERE id = :WK_M::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT rozpatrz_wynik_zgloszony((SELECT id FROM turniej_wyniki_zgloszone WHERE mecz_id = :WK_M::uuid AND status = 'czeka'), true);
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj_wyjatek('meczu z wynikiem kapitan już nie zgłasza',
  format('SELECT zglos_wynik_meczu(%L, 3, 1)', :WK_M));
RESET ROLE;
SELECT _oczekuj('zgłoszenie przyjęte',
                (SELECT count(*) FROM turniej_wyniki_zgloszone WHERE mecz_id = :WK_M::uuid AND status = 'przyjete'), 1);
SELECT _oczekuj('organizator dostał powiadomienie o zgłoszeniach',
                (SELECT count(*) FROM notifications WHERE user_id = :ORGANIZATOR::uuid AND type = 'turniej_wynik_zgloszony' AND turniej_id = :WK_T::uuid), 2);
SELECT _oczekuj('kapitan dostał powiadomienie o decyzji',
                (SELECT count(*) FROM notifications WHERE user_id = :CZLONEK::uuid AND type = 'turniej_wynik_rozpatrzony' AND turniej_id = :WK_T::uuid), 1);
DELETE FROM notifications WHERE turniej_id = :WK_T::uuid;
DELETE FROM turnieje WHERE id = :WK_T::uuid;

SELECT _sekcja('SMS-y do gości (224): zgoda i kolejka poza zasięgiem przeglądarki');
SET ROLE anon;
SELECT _oczekuj_wyjatek('anon nie czyta zgody na SMS', 'SELECT sms_zgoda_at FROM event_participants LIMIT 1');
SELECT _oczekuj_wyjatek('anon nie czyta kolejki SMS', 'SELECT 1 FROM sms_kolejka LIMIT 1');
SELECT _oczekuj_wyjatek('anon nie czyta konfiguracji SMS (sekret)', 'SELECT 1 FROM konfiguracja_sms LIMIT 1');
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj_wyjatek('gracz nie czyta zgody na SMS', 'SELECT sms_zgoda_at FROM event_participants LIMIT 1');
SELECT _oczekuj_wyjatek('gracz nie czyta wypisanych numerów', 'SELECT 1 FROM sms_wypisani LIMIT 1');
SELECT _oczekuj_wyjatek('gracz nie ogląda panelu SMS', 'SELECT stan_sms()');
RESET ROLE;

-- ── Cykl turniejów i ukryty skład (223) ──────────────────────────────────────
SELECT _sekcja('Turniej: ukryty skład i cykl (223)');
UPDATE turnieje SET sklad_ukryty = true WHERE id = :TURNIEJ::uuid;
SELECT count(*) AS us_wszyscy FROM turniej_zawodnicy WHERE turniej_id = :TURNIEJ::uuid \gset
SELECT count(*) AS us_druzyna1 FROM turniej_zawodnicy WHERE druzyna_id = :T_DRUZYNA1::uuid \gset
SELECT gen_random_uuid() AS us_cykl \gset
INSERT INTO turniej_cykle (id, slug, organizator_id, nazwa)
VALUES (:'us_cykl'::uuid, 'cykl-rls', :T_ORGANIZATOR::uuid, 'Cykl do testów RLS');

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany nie widzi ukrytego składu',
                (SELECT count(*) FROM turniej_zawodnicy WHERE turniej_id = :TURNIEJ::uuid), 0);
SELECT _oczekuj('nazwy drużyn zostają publiczne',
                (SELECT least(count(*), 1) FROM turniej_druzyny WHERE turniej_id = :TURNIEJ::uuid), 1);
SELECT _oczekuj('cykl czyta każdy', (SELECT count(*) FROM turniej_cykle WHERE id = :'us_cykl'::uuid), 1);
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
SELECT _oczekuj('kapitan widzi swój skład w całości',
                (SELECT count(*) FROM turniej_zawodnicy WHERE druzyna_id = :T_DRUZYNA1::uuid), :us_druzyna1);
SELECT _oczekuj('kapitan nie widzi cudzego ukrytego składu',
                (SELECT count(*) FROM turniej_zawodnicy WHERE turniej_id = :TURNIEJ::uuid AND druzyna_id <> :T_DRUZYNA1::uuid
                   AND user_id IS DISTINCT FROM :T_KAPITAN1::uuid), 0);
SELECT _oczekuj_wyjatek('obcy nie dopnie turnieju do cudzego cyklu', format(
  'INSERT INTO turnieje (organizator_id, nazwa, sport, data_startu, cykl_id) VALUES (%L, %L, %L, CURRENT_DATE, %L)',
  :T_KAPITAN1, 'Wcinam się', 'piłka nożna', :'us_cykl'));
UPDATE turniej_cykle SET nazwa = 'Przejęty', okladka_url = 'https://example.com/obca.jpg' WHERE id = :'us_cykl'::uuid;
SELECT _oczekuj('obcy nie zmienia nazwy ani zdjęcia cyklu',
                (SELECT count(*) FROM turniej_cykle WHERE id = :'us_cykl'::uuid AND nazwa <> 'Przejęty' AND okladka_url IS NULL), 1);
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj('organizator widzi ukryte składy wszystkich drużyn',
                (SELECT count(*) FROM turniej_zawodnicy WHERE turniej_id = :TURNIEJ::uuid), :us_wszyscy);
UPDATE turnieje SET cykl_id = :'us_cykl'::uuid WHERE id = :TURNIEJ::uuid;
UPDATE turniej_cykle SET okladka_url = 'https://example.com/cykl.jpg' WHERE id = :'us_cykl'::uuid;
SELECT _oczekuj('organizator ustawia zdjęcie cyklu',
                (SELECT count(*) FROM turniej_cykle WHERE id = :'us_cykl'::uuid AND okladka_url = 'https://example.com/cykl.jpg'), 1);
SELECT _oczekuj_wyjatek('organizator bez admina nie używa ustaw_cykl (231)',
  format('SELECT ustaw_cykl(%L, NULL, true)', :'us_cykl'));
RESET ROLE;
\set CY_ADMIN '''abababab-0000-4000-8000-000000000231'''
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  (:CY_ADMIN::uuid, 'rls-cykl-admin@example.com', now()) ON CONFLICT (id) DO NOTHING;
INSERT INTO profiles (id, is_admin) VALUES (:CY_ADMIN::uuid, true) ON CONFLICT (id) DO UPDATE SET is_admin = true;
SELECT email AS cy_kapitan_mail FROM auth.users WHERE id = :T_KAPITAN1::uuid \gset
SELECT email AS cy_org_mail FROM auth.users WHERE id = :T_ORGANIZATOR::uuid \gset
SELECT widocznosc AS cy_widocznosc FROM turnieje WHERE id = :TURNIEJ::uuid \gset
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj_wyjatek('niezalogowany nie woła ustaw_cykl', format('SELECT ustaw_cykl(%L, NULL, true)', :'us_cykl'));
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CY_ADMIN, false);
SELECT _oczekuj_wyjatek('ustaw_cykl: adres bez konta', format('SELECT ustaw_cykl(%L, %L)', :'us_cykl', 'nikt@example.com'));
SELECT ustaw_cykl(:'us_cykl'::uuid, upper(:'cy_kapitan_mail'), true, 'na_link');
RESET ROLE;
SELECT _oczekuj('admin ustawił organizatora, podpis i widoczność turnieju',
                (SELECT count(*) FROM turnieje WHERE id = :TURNIEJ::uuid AND organizator_id = :T_KAPITAN1::uuid
                    AND organizator_widoczny AND widocznosc = 'na_link'), 1);
SELECT _oczekuj('admin ustawił organizatora cyklu',
                (SELECT count(*) FROM turniej_cykle WHERE id = :'us_cykl'::uuid AND organizator_id = :T_KAPITAN1::uuid AND organizator_widoczny), 1);
SELECT _oczekuj('poprzedni organizator jest współorganizatorem, nowy nie ma dwóch ról',
                (SELECT count(*) FILTER (WHERE user_id = :T_ORGANIZATOR::uuid AND moze_edytowac)
                      - count(*) FILTER (WHERE user_id = :T_KAPITAN1::uuid) FROM turniej_osoby WHERE turniej_id = :TURNIEJ::uuid), 1);
SET ROLE authenticated;
SELECT ustaw_cykl(:'us_cykl'::uuid, :'cy_org_mail', NULL, :'cy_widocznosc');
RESET ROLE;
SELECT _oczekuj('NULL nie zmienia podpisu, organizator wrócił',
                (SELECT count(*) FROM turnieje WHERE id = :TURNIEJ::uuid AND organizator_id = :T_ORGANIZATOR::uuid AND organizator_widoczny), 1);
UPDATE turnieje SET organizator_widoczny = NULL WHERE id = :TURNIEJ::uuid;
-- Link z przejęciem cyklu (231).
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('organizator bez admina nie tworzy linku z przejęciem',
  format('SELECT utworz_zaproszenie_cyklu(%L)', :'us_cykl'));
SELECT _oczekuj_wyjatek('nikt nie woła przejmij_cykl wprost',
  format('SELECT przejmij_cykl(%L, %L, NULL)', :'us_cykl', :T_ORGANIZATOR));
SELECT _oczekuj_wyjatek('kodów przejęcia nie da się odczytać z tabeli', 'SELECT * FROM turniej_cykle_zaproszenia');
SELECT set_config('request.jwt.claim.sub', :CY_ADMIN, false);
SELECT utworz_zaproszenie_cyklu(:'us_cykl'::uuid) AS cy_stary \gset
SELECT utworz_zaproszenie_cyklu(:'us_cykl'::uuid) AS cy_kod \gset
SELECT _oczekuj_wyjatek('admin nie zużyje własnego linku', format('SELECT przyjmij_zaproszenie_cyklu(%L)', :'cy_kod'));
RESET ROLE;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('przed zalogowaniem widać, co jest za linkiem', (SELECT count(*) FROM zaproszenie_cyklu_info(:'cy_kod')), 1);
SELECT _oczekuj_wyjatek('niezalogowany nie przejmie cyklu', format('SELECT przyjmij_zaproszenie_cyklu(%L)', :'cy_kod'));
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :T_KAPITAN1, false);
SELECT _oczekuj_wyjatek('nowy link unieważnił poprzedni', format('SELECT przyjmij_zaproszenie_cyklu(%L)', :'cy_stary'));
SELECT przyjmij_zaproszenie_cyklu(lower(:'cy_kod'));
SELECT _oczekuj_wyjatek('link z przejęciem działa raz', format('SELECT przyjmij_zaproszenie_cyklu(%L)', :'cy_kod'));
RESET ROLE;
SELECT _oczekuj('osoba z linku organizuje turniej i cykl',
                (SELECT count(*) FROM turnieje t JOIN turniej_cykle c ON c.id = t.cykl_id
                  WHERE t.id = :TURNIEJ::uuid AND t.organizator_id = :T_KAPITAN1::uuid AND c.organizator_id = :T_KAPITAN1::uuid), 1);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CY_ADMIN, false);
SELECT utworz_zaproszenie_cyklu(:'us_cykl'::uuid) AS cy_kod \gset
SELECT ustaw_cykl(:'us_cykl'::uuid, :'cy_org_mail');
RESET ROLE;
SELECT _oczekuj('ustawienie po e-mailu unieważnia link', (SELECT count(*) FROM zaproszenie_cyklu_info(:'cy_kod')), 0);
DELETE FROM turniej_osoby WHERE turniej_id = :TURNIEJ::uuid AND user_id = :T_KAPITAN1::uuid;
DELETE FROM profiles WHERE id = :CY_ADMIN::uuid;
DELETE FROM auth.users WHERE id = :CY_ADMIN::uuid;
SELECT _oczekuj('obcy nie zmienił nazwy cyklu',
                (SELECT count(*) FROM turniej_cykle WHERE id = :'us_cykl'::uuid AND nazwa = 'Cykl do testów RLS'), 1);
SELECT _oczekuj('organizator dopiął swój turniej do cyklu',
                (SELECT count(*) FROM turnieje WHERE cykl_id = :'us_cykl'::uuid), 1);
DELETE FROM turniej_cykle WHERE id = :'us_cykl'::uuid;
SELECT _oczekuj('skasowanie cyklu nie kasuje turnieju',
                (SELECT count(*) FROM turnieje WHERE id = :TURNIEJ::uuid AND cykl_id IS NULL), 1);
UPDATE turnieje SET sklad_ukryty = false WHERE id = :TURNIEJ::uuid;

SELECT _sekcja('Asystent organizatora i kody drużyn (225)');
\set AO_T '''cccccccc-0000-4000-8000-0000000223a1'''
\set AO_D '''cccccccc-0000-4000-8000-0000000223a2'''
INSERT INTO turnieje (id, organizator_id, nazwa, sport, format, status, data_startu)
VALUES (:AO_T::uuid, :ORGANIZATOR::uuid, 'Turniej asystenta', 'piłka nożna', 'liga', 'zapisy', CURRENT_DATE + 20);
INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, dodana_recznie, kod_dolaczenia)
VALUES (:AO_D::uuid, :AO_T::uuid, 'Asy', 'przyjeta', true, 'AOKOD1');
DELETE FROM notifications WHERE turniej_id = :AO_T::uuid;

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('kto ma kod, widzi, co to za drużyna (też gość)',
  (SELECT count(*) FROM druzyna_po_kodzie('aokod1') WHERE nazwa = 'Asy'), 1);
SELECT _oczekuj_wyjatek('gość nie czyta kodów z tabeli (229)', 'SELECT kod_dolaczenia FROM turniej_druzyny');
SELECT _oczekuj('gość dalej widzi listę drużyn (229)', (SELECT count(id) FROM turniej_druzyny WHERE id = :AO_D::uuid AND nazwa = 'Asy'), 1);
SELECT _oczekuj_wyjatek('gość nie pyta o kody drużyn', format('SELECT * FROM kody_druzyn(ARRAY[%L]::uuid[])', :AO_D));
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('zalogowany nie czyta kodów z tabeli (229)', 'SELECT kod_dolaczenia FROM turniej_druzyny');
SELECT _oczekuj('postronny nie dostaje kodu drużyny', (SELECT count(*) FROM kody_druzyn(ARRAY[:AO_D]::uuid[])), 0);
SELECT _oczekuj_wyjatek('postronny nie ma stanu organizatora', format('SELECT * FROM wejscie_organizatora(%L)', :AO_T));
SELECT _oczekuj_wyjatek('postronny nie zmienia stanu organizatora', format('SELECT ustaw_stan_organizatora(%L, ''samodzielnie'')', :AO_T));

SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('organizator dostaje kod drużyny', (SELECT count(*) FROM kody_druzyn(ARRAY[:AO_D]::uuid[]) WHERE kod = 'AOKOD1'), 1);
SELECT _oczekuj('pierwsze wejście liczy się jako 1', (SELECT wejscia FROM wejscie_organizatora(:AO_T::uuid))::bigint, 1);
SELECT _oczekuj('powrót po chwili to to samo wejście', (SELECT wejscia FROM wejscie_organizatora(:AO_T::uuid))::bigint, 1);
SELECT count(*) FROM przygotuj_linki_kapitanow(:AO_T::uuid);
SELECT oznacz_linki_kapitanow_wyslane(ARRAY[:AO_D]::uuid[]);
SELECT _oczekuj('wysłany link ma datę',
  (SELECT count(*) FROM turniej_kody_kapitana WHERE druzyna_id = :AO_D::uuid AND wyslany_at IS NOT NULL), 1);
SELECT ustaw_stan_organizatora(:AO_T::uuid, 'odloz');
SELECT ustaw_stan_organizatora(:AO_T::uuid, 'samodzielnie');
RESET ROLE;
UPDATE turniej_organizator_stan SET ostatnie_wejscie_at = now() - interval '2 hours' WHERE turniej_id = :AO_T::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('po dwóch godzinach wejście 2, odłożone i „samodzielnie” zapamiętane',
  (SELECT count(*) FROM wejscie_organizatora(:AO_T::uuid) WHERE wejscia = 2 AND linki_odlozone_do IS NOT NULL AND sklady_samodzielnie), 1);

-- Zawodnik z linku: drużyna bez kapitana, więc dowiaduje się organizator.
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT count(*) FROM dolacz_do_druzyny_kodem('AOKOD1', false, NULL, 'Bartek');
SELECT _oczekuj('zawodnik zna kod swojej drużyny', (SELECT count(*) FROM kody_druzyn(ARRAY[:AO_D]::uuid[])), 1);
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT count(*) FROM dolacz_do_druzyny_kodem('AOKOD1', false, NULL, 'Czarek');
RESET ROLE;
SELECT _oczekuj('dwóch nowych zawodników to jedno powiadomienie',
  (SELECT count(*) FROM notifications WHERE turniej_id = :AO_T::uuid AND user_id = :ORGANIZATOR::uuid
    AND type = 'turniej_nowy_w_druzynie' AND ile_zbiorczo = 2 AND title = '2 nowi zawodnicy: Asy'), 1);

-- Kapitan przejmuje: organizator widzi „ma kapitana”, a nie „nowy zawodnik”.
SELECT kod AS ao_kod FROM turniej_kody_kapitana WHERE druzyna_id = :AO_D::uuid \gset
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT count(*) FROM przejmij_druzyne_kapitanem(:'ao_kod', NULL, 'Kapitan Olek');
RESET ROLE;
SELECT _oczekuj('przejęcie drużyny: jedno powiadomienie „ma kapitana”, licznik zawodników bez zmian',
  (SELECT count(*) FROM notifications WHERE turniej_id = :AO_T::uuid AND user_id = :ORGANIZATOR::uuid
    AND (title = 'Drużyna ma kapitana: Asy' OR ile_zbiorczo = 2)), 2);
DELETE FROM notifications WHERE turniej_id = :AO_T::uuid;
DELETE FROM turnieje WHERE id = :AO_T::uuid;

SELECT _sekcja('Niestandardowe zasady turnieju (230)');
\set NZ_T '''cccccccc-0230-4000-8000-000000000001'''
INSERT INTO turnieje (id, nazwa, sport, organizator_id, format, data_startu, max_druzyn, widocznosc)
VALUES (:NZ_T::uuid, 'RLS zasady', 'football', :ORGANIZATOR::uuid, 'grupy_puchar', CURRENT_DATE + 30, 8, 'publiczny');
UPDATE profiles SET is_admin = true WHERE id = :CZLONEK::uuid;

SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj_wyjatek('gość nie wysyła prośby o zasady', format('SELECT zglos_zasady_turnieju(%L, ''x'')', :NZ_T));
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('obcy nie wysyła prośby o zasady', format('SELECT zglos_zasady_turnieju(%L, ''x'')', :NZ_T));
SELECT _oczekuj_wyjatek('nikt nie woła maila wprost', format('SELECT wyslij_mail_o_zasadach(%L, ''turniej_zasady_gotowe'', %L, NULL, ''x'')', :OBCY, :NZ_T));
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('pusta prośba nie przechodzi', format('SELECT zglos_zasady_turnieju(%L, ''  '')', :NZ_T));
SELECT zglos_zasady_turnieju(:NZ_T::uuid, 'Po karnych 2 punkty') AS nz_id \gset
SELECT _oczekuj('organizator widzi swoją prośbę', (SELECT count(*) FROM prosby_o_zasady(:NZ_T::uuid) WHERE status = 'nowe'), 1);
SELECT _oczekuj_wyjatek('organizator nie odpowiada sam sobie', format('SELECT odpowiedz_na_zasady(%L, ''ok'')', :'nz_id'));
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('obcy nie widzi cudzych próśb', (SELECT count(*) FROM prosby_o_zasady(:NZ_T::uuid)), 0);
RESET ROLE;
SELECT _oczekuj('każdy administrator dostaje powiadomienie',
  (SELECT count(*) FROM notifications WHERE turniej_id = :NZ_T::uuid AND type = 'turniej_prosba_o_zasady'),
  (SELECT count(*) FROM profiles WHERE is_admin));
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT odpowiedz_na_zasady(:'nz_id'::uuid, 'Gotowe, włączysz w Zasadach gry');
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('organizator czyta odpowiedź',
  (SELECT count(*) FROM prosby_o_zasady(:NZ_T::uuid) WHERE status = 'zamkniete' AND odpowiedz LIKE 'Gotowe%'), 1);
SELECT _oczekuj('i dostaje o niej powiadomienie',
  (SELECT count(*) FROM notifications WHERE turniej_id = :NZ_T::uuid AND type = 'turniej_zasady_gotowe'), 1);
RESET ROLE;
DELETE FROM notifications WHERE turniej_id = :NZ_T::uuid;
DELETE FROM turnieje WHERE id = :NZ_T::uuid;
UPDATE profiles SET is_admin = false WHERE id = :CZLONEK::uuid;

SELECT _sekcja('Rozgrywki robocze: tylko autor, gdy jest adminem (232)');
UPDATE profiles SET is_admin = true WHERE id IN (:ORGANIZATOR::uuid, :CZLONEK::uuid);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
INSERT INTO rozgrywki_robocze (nazwa, dane) VALUES ('RLS robocze', '{}');
SELECT _oczekuj('autor widzi swoje', (SELECT count(*) FROM rozgrywki_robocze), 1);
SELECT _oczekuj_wyjatek('autor nie zapisze wiersza na kogoś innego', format('INSERT INTO rozgrywki_robocze (autor, nazwa, dane) VALUES (%L, ''x'', ''{}'')', :CZLONEK));
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('inny admin nie widzi cudzych', (SELECT count(*) FROM rozgrywki_robocze), 0);
UPDATE rozgrywki_robocze SET nazwa = 'przejęte';
DELETE FROM rozgrywki_robocze;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('gracz nie widzi nic', (SELECT count(*) FROM rozgrywki_robocze), 0);
SELECT _oczekuj_wyjatek('gracz nie założy', 'INSERT INTO rozgrywki_robocze (nazwa, dane) VALUES (''x'', ''{}'')');
RESET ROLE;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj_wyjatek('niezalogowany nie ma dostępu do tabeli', 'SELECT count(*) FROM rozgrywki_robocze');
RESET ROLE;
SELECT _oczekuj('inny admin niczego nie zmienił ani nie skasował', (SELECT count(*) FROM rozgrywki_robocze WHERE nazwa = 'RLS robocze'), 1);
UPDATE profiles SET is_admin = false WHERE id IN (:ORGANIZATOR::uuid, :CZLONEK::uuid);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj('autor bez roli admina traci dostęp', (SELECT count(*) FROM rozgrywki_robocze), 0);
RESET ROLE;
DELETE FROM rozgrywki_robocze;

SELECT _sekcja('Strony robocze: każdy admin, nikt inny (234)');
INSERT INTO strony_robocze (klucz, tresc) VALUES ('rls-proba', '{}');
UPDATE profiles SET is_admin = true WHERE id = :CZLONEK::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('admin czyta', (SELECT count(*) FROM strony_robocze), 1);
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('gracz nie czyta', (SELECT count(*) FROM strony_robocze), 0);
SELECT _oczekuj_wyjatek('gracz nie zapisze', 'INSERT INTO strony_robocze (klucz, tresc) VALUES (''x'', ''{}'')');
RESET ROLE;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj_wyjatek('niezalogowany nie ma dostępu do tabeli', 'SELECT count(*) FROM strony_robocze');
RESET ROLE;
UPDATE profiles SET is_admin = false WHERE id = :CZLONEK::uuid;
DELETE FROM strony_robocze;

SELECT _sekcja('Ukryty turniej: tylko admin (235)');
INSERT INTO turnieje (id, organizator_id, nazwa, sport, format, status, widocznosc, data_startu)
VALUES ('00000000-0000-0000-0235-000000000001', :ORGANIZATOR::uuid, 'Ukryty RLS', 'piłka nożna', 'grupy_puchar', 'zapisy', 'ukryty', CURRENT_DATE);
\set UT '''00000000-0000-0000-0235-000000000001'''
INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (:UT::uuid, 'A');
INSERT INTO turniej_druzyny (turniej_id, nazwa, status) VALUES (:UT::uuid, 'Ukryta', 'przyjeta');
INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie) SELECT id, turniej_id, 'Ktoś' FROM turniej_druzyny WHERE turniej_id = :UT::uuid;
INSERT INTO turniej_mecze (turniej_id, numer) VALUES (:UT::uuid, 1);
INSERT INTO turniej_ogloszenia (turniej_id, tresc) VALUES (:UT::uuid, 'x');
CREATE FUNCTION _ile_ukrytego(p uuid) RETURNS bigint LANGUAGE sql SECURITY INVOKER AS $$
  SELECT (SELECT count(*) FROM turnieje WHERE id = p)
       + (SELECT count(*) FROM turniej_grupy WHERE turniej_id = p)
       + (SELECT count(*) FROM turniej_areny WHERE turniej_id = p)
       + (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = p)
       + (SELECT count(*) FROM turniej_zawodnicy WHERE turniej_id = p)
       + (SELECT count(*) FROM turniej_mecze WHERE turniej_id = p)
       + (SELECT count(*) FROM turniej_ogloszenia WHERE turniej_id = p) $$;
GRANT EXECUTE ON FUNCTION _ile_ukrytego(uuid) TO anon, authenticated;
UPDATE profiles SET is_admin = true WHERE id = :CZLONEK::uuid;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('niezalogowany nie widzi nic', _ile_ukrytego(:UT::uuid), 0);
SELECT _oczekuj('ani adresu z nazwą', (SELECT count(*) FROM adresy_z_nazwa WHERE turniej_id = :UT::uuid), 0);
SELECT _oczekuj('ani w pasku turniejów', (SELECT count(*) FROM pasek_turniejow() WHERE turniej_id = :UT::uuid), 0);
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('gracz nie widzi nic', _ile_ukrytego(:UT::uuid), 0);
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('admin widzi wszystko', _ile_ukrytego(:UT::uuid), 7);
UPDATE turnieje SET widocznosc = 'na_link' WHERE id = :UT::uuid;
RESET ROLE;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj('po odkryciu widzi każdy', _ile_ukrytego(:UT::uuid), 7);
SELECT _oczekuj('razem z adresem', (SELECT count(*) FROM adresy_z_nazwa WHERE turniej_id = :UT::uuid), 1);
RESET ROLE;
UPDATE profiles SET is_admin = false WHERE id = :CZLONEK::uuid;
DELETE FROM turnieje WHERE id = :UT::uuid;
DROP FUNCTION _ile_ukrytego(uuid);

SELECT _sekcja('Asystent: dzienny limit wiadomości (237)');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj('pierwsza wiadomość zostawia 29', zuzyj_wiadomosc_asystenta()::bigint, 29);
SELECT _oczekuj('trzydziesta jeszcze przechodzi', (SELECT min(zuzyj_wiadomosc_asystenta())::bigint FROM generate_series(1, 29)), 0);
SELECT _oczekuj('trzydziesta pierwsza już nie', zuzyj_wiadomosc_asystenta()::bigint, -1);
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('limit jest osobny dla każdego konta', zuzyj_wiadomosc_asystenta()::bigint, 29);
RESET ROLE;
SELECT _oczekuj('po limicie licznik nie rośnie', (SELECT ile::bigint FROM asystent_uzycie WHERE user_id = :OBCY::uuid), 30);
SELECT _oczekuj('konto nie sięga do licznika wprost',
  (has_table_privilege('authenticated', 'asystent_uzycie', 'SELECT, INSERT, UPDATE, DELETE')
   OR has_table_privilege('anon', 'asystent_uzycie', 'SELECT, INSERT, UPDATE, DELETE'))::int::bigint, 0);
SELECT _oczekuj('niezalogowany nie wywoła funkcji',
  has_function_privilege('anon', 'zuzyj_wiadomosc_asystenta()', 'EXECUTE')::int::bigint, 0);
DELETE FROM asystent_uzycie;

SELECT _sekcja('Asystent: powiadomienie o wyczerpanym limicie (243)');
UPDATE profiles SET is_admin = true WHERE id = :CZLONEK::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT zglos_awarie_asystenta('limit');
RESET ROLE;
SELECT _oczekuj('kto dziś nie pisał, niczego nie wywoła', (SELECT count(*) FROM notifications WHERE type = 'asystent_awaria'), 0);
SET ROLE authenticated;
SELECT zuzyj_wiadomosc_asystenta();
SELECT zglos_awarie_asystenta('limit'), zglos_awarie_asystenta('limit'), zglos_awarie_asystenta('wymyślony');
RESET ROLE;
SELECT _oczekuj('admin dostaje jedno na dobę', (SELECT count(*) FROM notifications WHERE type = 'asystent_awaria' AND user_id = :CZLONEK::uuid), 1);
SELECT _oczekuj('zwykłe konto nie dostaje nic', (SELECT count(*) FROM notifications WHERE type = 'asystent_awaria' AND user_id = :OBCY::uuid), 0);
SELECT _oczekuj('niezalogowany nie wywoła zgłoszenia',
  has_function_privilege('anon', 'zglos_awarie_asystenta(text)', 'EXECUTE')::int::bigint, 0);
DELETE FROM notifications WHERE type = 'asystent_awaria';
DELETE FROM asystent_uzycie;
UPDATE profiles SET is_admin = false WHERE id = :CZLONEK::uuid;

SELECT _sekcja('Administrator wie o nowych grach spoza zespołu (246)');
\set NOWY_MECZ '''24600000-0000-4000-8000-000000000001'''
\set NOWY_TURNIEJ '''24600000-0000-4000-8000-000000000002'''
\set NOWY_SPARING '''24600000-0000-4000-8000-000000000003'''
CREATE FUNCTION _zaloz_gry() RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO events (id, organizer_id, organizer_name, sport, field_name, event_date, event_time, max_players)
  VALUES ('24600000-0000-4000-8000-000000000001', coalesce(auth.uid(), (SELECT min(id::text)::uuid FROM profiles)),
          'Ktoś Nowy', 'piłka nożna', 'Boisko 246', CURRENT_DATE + 5, '20:00', 10);
  INSERT INTO turnieje (id, organizator_id, nazwa, sport, data_startu)
  VALUES ('24600000-0000-4000-8000-000000000002', coalesce(auth.uid(), (SELECT min(id::text)::uuid FROM profiles)),
          'Turniej 246', 'piłka nożna', CURRENT_DATE + 5);
  INSERT INTO sparingi (id, organizator_id, druzyna, sport, kiedy, miejsce, lat, lng, poziom)
  VALUES ('24600000-0000-4000-8000-000000000003', coalesce(auth.uid(), (SELECT min(id::text)::uuid FROM profiles)),
          'Drużyna 246', 'piłka nożna', 'weekendy', 'Poznań', 52.4, 16.9, 'zabawa');
$$;
CREATE FUNCTION _usun_gry() RETURNS VOID LANGUAGE sql AS $$
  DELETE FROM events WHERE id = '24600000-0000-4000-8000-000000000001';
  DELETE FROM turnieje WHERE id = '24600000-0000-4000-8000-000000000002';
  DELETE FROM sparingi WHERE id = '24600000-0000-4000-8000-000000000003';
$$;
UPDATE profiles SET is_admin = true WHERE id = :CZLONEK::uuid;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _zaloz_gry();
SELECT _oczekuj('mecz: powiadomienie z linkiem do meczu', (SELECT count(*) FROM notifications
  WHERE user_id = :CZLONEK::uuid AND type = 'admin_nowy_mecz' AND event_id = :NOWY_MECZ::uuid AND body LIKE 'Organizator: %Boisko 246'), 1);
SELECT _oczekuj('turniej: osobny typ, z linkiem do turnieju', (SELECT count(*) FROM notifications
  WHERE user_id = :CZLONEK::uuid AND type = 'admin_nowy_turniej' AND turniej_id = :NOWY_TURNIEJ::uuid), 1);
SELECT _oczekuj('sparing: jak mecz, z linkiem do sparingu', (SELECT count(*) FROM notifications
  WHERE user_id = :CZLONEK::uuid AND type = 'admin_nowy_mecz' AND sparing_id = :NOWY_SPARING::uuid), 1);
SELECT _oczekuj('zwykłe konto nie dostaje nic', (SELECT count(*) FROM notifications
  WHERE type LIKE 'admin_nowy_%' AND user_id NOT IN (SELECT id FROM profiles WHERE is_admin)), 0);
SELECT _usun_gry();
INSERT INTO turnieje (id, organizator_id, nazwa, sport, data_startu, opis)
VALUES (:NOWY_TURNIEJ::uuid, :OBCY::uuid, 'Próba: 246', 'piłka nożna', CURRENT_DATE + 5, '[TURNIEJ-TEST] Próba');
SELECT _oczekuj('próba turnieju milczy', (SELECT count(*) FROM notifications WHERE type LIKE 'admin_nowy_%'), 0);
SELECT _usun_gry();
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _zaloz_gry();
SELECT _oczekuj('gra administratora milczy', (SELECT count(*) FROM notifications WHERE type LIKE 'admin_nowy_%'), 0);
SELECT _usun_gry();
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _zaloz_gry();
SELECT _oczekuj('seed i SQL Editor milczą', (SELECT count(*) FROM notifications WHERE type LIKE 'admin_nowy_%'), 0);
SELECT _usun_gry();
DROP FUNCTION _zaloz_gry();
DROP FUNCTION _usun_gry();
UPDATE profiles SET is_admin = false WHERE id = :CZLONEK::uuid;

SELECT _sekcja('Uprawnienia administratora nadaje tylko administrator (247)');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('konto nie nada sobie admina',
  format('UPDATE profiles SET is_admin = true WHERE id = %L', :OBCY));
UPDATE profiles SET display_name = display_name WHERE id = :OBCY::uuid;
RESET ROLE;
SELECT _oczekuj('i dalej nim nie jest', (SELECT count(*) FROM profiles WHERE id = :OBCY::uuid AND is_admin), 0);
UPDATE profiles SET is_admin = true WHERE id = :CZLONEK::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
UPDATE profiles SET is_admin = true WHERE id = :OBCY::uuid;
RESET ROLE;
SELECT _oczekuj('administrator nadaje', (SELECT count(*) FROM profiles WHERE id = :OBCY::uuid AND is_admin), 1);
UPDATE profiles SET is_admin = false WHERE id IN (:CZLONEK::uuid, :OBCY::uuid);

SELECT _sekcja('Moderacja: zgłoszenie, decyzja, blokada konta, filtr słów (249)');
SELECT id AS komentarz FROM event_comments WHERE event_id = :MECZ::uuid AND user_id = :ORGANIZATOR::uuid LIMIT 1 \gset
SELECT id AS prywatna FROM dm_messages WHERE sender_id = :ORGANIZATOR::uuid LIMIT 1 \gset
UPDATE profiles SET is_admin = true WHERE id = :CZLONEK::uuid;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT _oczekuj_odmowe('niezalogowany nie zgłasza', format('SELECT zglos_tresc(%L, %L, %L)', 'mecz', :MECZ, 'spam'));
SELECT _oczekuj_odmowe('niezalogowany nie czyta kolejki', 'SELECT count(*) FROM zgloszenia_tresci');
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT zglos_tresc('komentarz_meczu', :'komentarz'::uuid, 'obrazliwe', 'próba');
SELECT zglos_tresc('komentarz_meczu', :'komentarz'::uuid, 'obrazliwe', 'drugi raz to samo');
SELECT _oczekuj('zgłaszający nie widzi kolejki', (SELECT count(*) FROM zgloszenia_tresci), 0);
SELECT _oczekuj_odmowe('nikt nie pisze do kolejki wprost', format(
  'INSERT INTO zgloszenia_tresci (typ, cel_id, powod, zglaszajacy_id) VALUES (%L, %L, %L, %L)', 'mecz', :MECZ, 'spam', :UCZESTNIK));
SELECT _oczekuj_wyjatek('zwykłe konto nie rozpatruje', format('SELECT rozpatrz_zgloszenie_tresci(%L, %L)', :MECZ, 'usunieto'));
SELECT _oczekuj_wyjatek('zwykłe konto nikogo nie odblokuje', format('SELECT odblokuj_konto(%L)', :OBCY));
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('cudzej rozmowy prywatnej nie da się zgłosić',
  format('SELECT zglos_tresc(%L, %L, %L)', 'wiadomosc_prywatna', :'prywatna', 'spam'));
SELECT _oczekuj_wyjatek('siebie nie da się zgłosić', format('SELECT zglos_tresc(%L, %L, %L)', 'profil', :OBCY, 'spam'));
INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (:OBCY::uuid, :UCZESTNIK::uuid);

SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj('jedno zgłoszenie z kopią treści', (SELECT count(*) FROM zgloszenia_tresci
  WHERE typ = 'komentarz_meczu' AND autor_id = :ORGANIZATOR::uuid AND tresc = 'Numer do bramy to 1234' AND status = 'nowe'), 1);
SELECT _oczekuj('blokada osoby też jest w kolejce', (SELECT count(*) FROM zgloszenia_tresci
  WHERE powod = 'blokada' AND autor_id = :UCZESTNIK::uuid), 1);
SELECT _oczekuj('administrator dostał powiadomienie', (SELECT count(*) FROM notifications WHERE type = 'admin_zgloszenie_tresci'), 1);
SELECT rozpatrz_zgloszenie_tresci((SELECT id FROM zgloszenia_tresci WHERE typ = 'komentarz_meczu'), 'usunieto', 'próba');
SELECT _oczekuj('sprawa zamknięta', (SELECT count(*) FROM zgloszenia_tresci WHERE typ = 'komentarz_meczu' AND status = 'zamkniete' AND decyzja = 'usunieto'), 1);
RESET ROLE;
SELECT _oczekuj('komentarz zdjęty', (SELECT count(*) FROM event_comments WHERE id = :'komentarz'::uuid AND deleted_at IS NOT NULL), 1);
SELECT _oczekuj('autor wie dlaczego', (SELECT count(*) FROM notifications
  WHERE user_id = :ORGANIZATOR::uuid AND type = 'tresc_usunieta' AND body LIKE '%Powód: próba%'), 1);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT zglos_tresc('profil', :OBCY::uuid, 'spam');
SELECT zglos_tresc('profil', :CZLONEK::uuid, 'spam');
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT _oczekuj_wyjatek('administratora nie da się zablokować', format('SELECT rozpatrz_zgloszenie_tresci(%L, %L)',
  (SELECT id FROM zgloszenia_tresci WHERE autor_id = :CZLONEK::uuid), 'zablokowano'));
SELECT rozpatrz_zgloszenie_tresci((SELECT id FROM zgloszenia_tresci WHERE autor_id = :OBCY::uuid), 'zablokowano');
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT _oczekuj_wyjatek('zablokowane konto już nie pisze', format(
  'INSERT INTO groups (name, created_by) VALUES (%L, %L)', 'Ekipa', :OBCY));
SELECT set_config('request.jwt.claim.sub', :CZLONEK, false);
SELECT odblokuj_konto(:OBCY::uuid);
SELECT set_config('request.jwt.claim.sub', :ORGANIZATOR, false);
SELECT _oczekuj_wyjatek('wulgarna nazwa meczu odpada', format('UPDATE events SET title = %L WHERE id = %L', 'Kurwa gramy', :MECZ));
UPDATE events SET title = 'Zajebisty mecz' WHERE id = :MECZ::uuid;
INSERT INTO event_comments (event_id, user_id, user_name, body) VALUES (:MECZ::uuid, :ORGANIZATOR::uuid, 'Ola', 'kurwa, zapomniałam piłki');
SELECT _oczekuj_wyjatek('groźba odpada także w rozmowie', format(
  'INSERT INTO event_comments (event_id, user_id, user_name, body) VALUES (%L, %L, %L, %L)', :MECZ, :ORGANIZATOR, 'Ola', 'Zabiję cię'));
RESET ROLE;
SELECT _oczekuj('odblokowane konto jest wolne', (SELECT count(*) FROM auth.users WHERE id = :OBCY::uuid AND banned_until IS NULL), 1);
UPDATE profiles SET is_admin = false WHERE id = :CZLONEK::uuid;

SELECT _sekcja('Usuwanie konta, token Apple i telefony z aplikacją (250, 251)');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT zapisz_token_apple('token-od-apple-1');
SELECT zapisz_token_apple('token-od-apple-2');
SELECT _oczekuj('własny token Apple, ostatni', (SELECT count(*) FROM (SELECT moj_token_apple() t) x WHERE t = 'token-od-apple-2'), 1);
SELECT _oczekuj_wyjatek('tabeli tokenów nie czyta nikt', 'SELECT * FROM apple_tokeny');
SELECT zapisz_urzadzenie_push(repeat('a', 64), 'ios', '1.0');
SELECT set_config('request.jwt.claim.sub', :UCZESTNIK, false);
SELECT _oczekuj('cudzego tokenu Apple nie ma', (SELECT count(*) FROM (SELECT moj_token_apple() t) x WHERE t IS NOT NULL), 0);
SELECT _oczekuj('cudzego telefonu nie widać', (SELECT count(*) FROM push_urzadzenia), 0);
RESET ROLE;
-- Ślady w cudzych wierszach: bez 250 każdy z nich blokował usunięcie konta.
BEGIN;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO event_participants (event_id, name, added_by) VALUES (:MECZ::uuid, 'Gość Obcego', :OBCY::uuid);
INSERT INTO match_results (event_id, recorded_by) VALUES (:MECZ::uuid, :OBCY::uuid);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :OBCY, false);
SELECT delete_account();
RESET ROLE;
SELECT _oczekuj('konto zniknęło mimo śladów u innych', (SELECT count(*) FROM auth.users WHERE id = :OBCY::uuid), 0);
SELECT _oczekuj('dopisany gość zostaje w składzie', (SELECT count(*) FROM event_participants WHERE name = 'Gość Obcego' AND added_by IS NULL), 1);
SELECT _oczekuj('token Apple zniknął z kontem', (SELECT count(*) FROM apple_tokeny), 0);
ROLLBACK;

SELECT _sekcja('Każda tabela w public ma włączone RLS');
DO $$
DECLARE
  bez_rls TEXT;
BEGIN
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO bez_rls
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity;
  IF bez_rls IS NOT NULL THEN
    RAISE EXCEPTION 'RLS: tabele w public bez RLS (dostępne dla anon): %', bez_rls;
  END IF;
  RAISE NOTICE '  ✓ żadna tabela w public nie ma wyłączonego RLS';
END $$;

DO $$ BEGIN RAISE NOTICE ''; RAISE NOTICE '✓ RLS: wszystkie asercje przeszły.'; END $$;
