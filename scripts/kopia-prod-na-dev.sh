#!/usr/bin/env bash
# Kopiuje z PRODUKCJI na DEV boiska z Poznania, mecze, które się w Poznaniu
# odbywają, i wszystkie turnieje, z ANONIMIZACJĄ osób (decyzja właściciela 2026-12-04).
#
# ─────────────────────────────────────────────────────────────────────────────
# PO CO
#
# Dev (podgląd Vercela każdego PR-a) miał wyłącznie seedy testowe, więc nowy
# wygląd i nowe funkcje oglądało się na sztucznych danych. Ta kopia daje na
# dev prawdziwy kształt danych: prawdziwe terminy, składy, wyniki, drabinki.
#
# ─────────────────────────────────────────────────────────────────────────────
# CO TRAFIA NA DEV, A CO NIE
#
#   boiska      fields (Poznań + każde boisko, którego używa kopiowany mecz
#               lub turniej), venue_pricing, venue_schedules
#   mecze       events, event_participants, match_results, player_goals,
#               player_match_stats, event_team_setup, event_team_slots,
#               event_delegates
#   turnieje    turnieje, turniej_grupy, turniej_areny, turniej_druzyny,
#               turniej_zawodnicy, turniej_mecze, turniej_zdarzenia,
#               turniej_przerwy, turniej_osoby, turniej_ogloszenia
#
#   NIE kopiujemy: rozmów (event_comments, czaty drużyn, wiadomości prywatne),
#   BLIK-ów (event_blik, turniej_blik), kodów kapitana, próśb, zaproszeń,
#   powiadomień, zdjęć i sponsorów turniejów (pliki leżą na R2 produkcji),
#   ekip (groups) ani profili.
#
# ANONIMIZACJA. Dev jest dostępny pod publicznymi linkami podglądu, a konta
# mogą mieć wspólne hasło. Dlatego:
#   • każde konto z produkcji, które pojawia się w kopii, dostaje na dev konto
#     o TYM SAMYM id (żeby składy, organizatorzy i drabinki się zgadzały), ale
#     z adresem `prod-<8 znaków id>@example.com`, hasłem z `HASLO_KONT_DEV` (bez niego losowym)
#     i zmyślonym imieniem; bez telefonu i bez zdjęcia,
#   • goście bez konta dostają zmyślone imię,
#   • telefony, e-maile gości, tokeny potwierdzeń, kontakty do drużyn
#     turniejowych, notatki taktyczne i okładki turniejów są czyszczone.
#   Prawdziwe hasła i e-maile z `auth.users` produkcji NIE są czytane wcale.
#
# PONOWNE URUCHOMIENIE podmienia poprzednią kopię (te same id), nie dubluje.
# Seedy testowe na dev zostają nietknięte. Boisko, które dev ma już z importu
# pod innym id (to samo `source` + `external_id`), zostaje dev-owe, a kopia
# przepina na nie swoje mecze.
#
# BEZPIECZNIKI: produkcja jest czytana w transakcji TYLKO DO ODCZYTU; dev musi
# mieć inny adres niż produkcja i mniej niż 2000 kont (próg jak w reset-dev.sh,
# podniesiony o konta, które dokłada sama kopia).
#
# Użycie (workflow `kopia-prod-na-dev.yml` robi to samo):
#   POTWIERDZAM_KOPIE=tak DB_URL_PROD=… DB_URL_DEV=… ./scripts/kopia-prod-na-dev.sh
set -euo pipefail

if [ "${POTWIERDZAM_KOPIE:-}" != "tak" ]; then
  echo "✗ Kopia wymaga POTWIERDZAM_KOPIE=tak (nadpisuje poprzednią kopię na dev)." >&2
  exit 1
fi
: "${DB_URL_PROD:?Brak DB_URL_PROD}"
: "${DB_URL_DEV:?Brak DB_URL_DEV}"

if [ "$DB_URL_PROD" = "$DB_URL_DEV" ]; then
  echo "✗ DB_URL_DEV to ten sam adres co produkcja. Przerywam." >&2
  exit 1
fi

prod() { psql "$DB_URL_PROD" -v ON_ERROR_STOP=1 -qtA -c "SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY" "$@"; }
dev()  { psql "$DB_URL_DEV"  -v ON_ERROR_STOP=1 -qtA "$@"; }

KONTA="$(dev -c "SELECT count(*) FROM auth.users")"
if [ "$KONTA" -gt 2000 ]; then
  echo "✗ Docelowa baza ma $KONTA kont — to nie wygląda na dev. Przerywam." >&2
  exit 1
fi

# ── Co kopiujemy (warunki liczone NA PRODUKCJI) ─────────────────────────────
# Poznań: miasto z importu albo prostokąt wokół miasta (boiska bez `city`).
PROSTOKAT="BETWEEN 52.29 AND 52.51"
PROSTOKAT_LNG="BETWEEN 16.73 AND 17.08"
POZ_POLA="SELECT id FROM public.fields WHERE city = 'Poznań' OR (lat $PROSTOKAT AND lng $PROSTOKAT_LNG)"
MECZE="SELECT id FROM public.events e WHERE e.field_id IN ($POZ_POLA) OR (e.lat $PROSTOKAT AND e.lng $PROSTOKAT_LNG) OR e.custom_address ILIKE '%poznań%'"
# Turnieje: WSZYSTKIE. Na produkcji jest ich kilka, a filtr po mieście
# (boisko, `miasto`, współrzędne) przepuszczał 1 z ~5: reszta nie ma
# przypiętego boiska ani miasta, bo kreator tego nie wymaga.
TURNIEJE="SELECT id FROM public.turnieje"
POLA="SELECT id FROM public.fields WHERE id IN ($POZ_POLA)
  OR id IN (SELECT field_id FROM public.events WHERE id IN ($MECZE))
  OR id IN (SELECT field_id FROM public.turnieje WHERE id IN ($TURNIEJE))
  OR id IN (SELECT field_id FROM public.turniej_areny WHERE turniej_id IN ($TURNIEJE))"

# tabela|warunek — kolejność bez znaczenia (wstawianie idzie bez wyzwalaczy).
TABELE=(
  "fields|id IN ($POLA)"
  "venue_pricing|field_id IN ($POLA)"
  "venue_schedules|field_id IN ($POLA)"
  "events|id IN ($MECZE)"
  "event_participants|event_id IN ($MECZE)"
  "match_results|event_id IN ($MECZE)"
  "player_goals|event_id IN ($MECZE)"
  "player_match_stats|event_id IN ($MECZE)"
  "event_team_setup|event_id IN ($MECZE)"
  "event_team_slots|event_id IN ($MECZE)"
  "event_delegates|event_id IN ($MECZE)"
  "turnieje|id IN ($TURNIEJE)"
  "turniej_grupy|turniej_id IN ($TURNIEJE)"
  "turniej_areny|turniej_id IN ($TURNIEJE)"
  "turniej_druzyny|turniej_id IN ($TURNIEJE)"
  "turniej_zawodnicy|turniej_id IN ($TURNIEJE)"
  "turniej_mecze|turniej_id IN ($TURNIEJE)"
  "turniej_zdarzenia|turniej_id IN ($TURNIEJE)"
  "turniej_przerwy|turniej_id IN ($TURNIEJE)"
  "turniej_osoby|turniej_id IN ($TURNIEJE)"
  "turniej_ogloszenia|turniej_id IN ($TURNIEJE)"
)

# ── 0. Ile jest na produkcji (same liczby: log Actions jest publiczny) ───
echo "→ Produkcja: co jest, co bierzemy"
prod -F ' ' -c "SELECT 'mecze wszystkie:', count(*),
                       '| z Poznania:', count(*) FILTER (WHERE id IN ($MECZE)),
                       '| z markerem testowym w opisie:', count(*) FILTER (WHERE description ~ '\[(TEST|TEST-G|TEST-J|REG|TAK|DWA|PRZED|TUR|TPT)\]')
                FROM public.events" | sed 's/^/  /'
prod -F ' ' -c "SELECT 'turnieje wszystkie:', count(*) FROM public.turnieje" | sed 's/^/  /'

# ── 1. Schemat roboczy na dev ───────────────────────────────────────────────
echo "→ Przygotowuję schemat roboczy „kopia” na dev"
dev -c "SET client_min_messages = warning; DROP SCHEMA IF EXISTS kopia CASCADE; CREATE SCHEMA kopia;" >/dev/null

# ── 2. Przelanie wierszy prod → dev (kolumny wspólne, bez generowanych) ─────
kolumny() {
  # $1 = funkcja (prod|dev), $2 = tabela, $3 = czy pomijać generowane
  "$1" -c "SELECT column_name FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = '$2'
             AND ($3 = false OR is_generated = 'NEVER')
           ORDER BY ordinal_position"
}

for wpis in "${TABELE[@]}"; do
  T="${wpis%%|*}"
  WARUNEK="${wpis#*|}"
  # Wspólne kolumny w kolejności dev. Kolumna, której dev nie zna (migracja
  # jeszcze nie doszła), odpada; kolumna, której nie zna produkcja, dostaje
  # na dev wartość domyślną.
  WSPOLNE="$(comm -12 <(kolumny prod "$T" false | sort) <(kolumny dev "$T" true | sort))"
  if [ -z "$WSPOLNE" ]; then
    echo "  ! $T: brak tabeli po którejś stronie, pomijam"
    continue
  fi
  LISTA="$(kolumny dev "$T" true | grep -Fxf <(printf '%s\n' "$WSPOLNE") | sed 's/.*/"&"/' | paste -sd, -)"
  dev -c "CREATE TABLE kopia.\"$T\" AS SELECT $LISTA FROM public.\"$T\" WITH NO DATA" >/dev/null
  prod -c "\\copy (SELECT $LISTA FROM public.\"$T\" WHERE $WARUNEK) TO STDOUT" \
    | dev -c "\\copy kopia.\"$T\" ($LISTA) FROM STDIN"
  echo "  $T: $(dev -c "SELECT count(*) FROM kopia.\"$T\"")"
done

# ── 3. Konta zastępcze (osobno: wyzwalacz handle_new_user ma zadziałać) ─────
echo "→ Zakładam konta zastępcze dla osób z kopii"
dev -v haslo="${HASLO_KONT_DEV:-}" <<'SQL'
-- Zmyślone imię, stałe dla danego id: ten sam gracz ma to samo imię
-- w składzie meczu, w drużynie turniejowej i w profilu.
CREATE FUNCTION kopia.imie(u uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT (ARRAY['Adam','Bartek','Kuba','Tomek','Marcin','Paweł','Piotr','Michał',
                'Krzysiek','Łukasz','Kamil','Szymon','Wojtek','Filip','Igor','Oskar',
                'Antek','Mateusz','Daniel','Patryk','Ola','Kasia','Zosia','Ania',
                'Natalia','Marta','Julia','Ewa'])
         [1 + (('x' || substr(md5(u::text), 1, 8))::bit(32)::int & 2147483647) % 28]
      || ' ' ||
         (ARRAY['Nowak','Wójcik','Kowalczyk','Woźniak','Mazur','Krawczyk','Kaczmarek',
                'Zając','Król','Wieczorek','Wróbel','Pawlak','Walczak','Stępień','Dudek',
                'Adamczyk','Sikora','Baran','Duda','Szewczyk','Pietrzak','Marciniak'])
         [1 + (('x' || substr(md5(u::text), 9, 8))::bit(32)::int & 2147483647) % 22]
$$;

CREATE TABLE kopia.osoby AS
  SELECT DISTINCT u FROM (
    SELECT organizer_id FROM kopia.events
    UNION SELECT user_id FROM kopia.event_participants
    UNION SELECT added_by FROM kopia.event_participants
    UNION SELECT recorded_by FROM kopia.match_results
    UNION SELECT updated_by FROM kopia.event_team_setup
    UNION SELECT user_id FROM kopia.event_delegates
    UNION SELECT granted_by FROM kopia.event_delegates
    UNION SELECT organizator_id FROM kopia.turnieje
    UNION SELECT kapitan_id FROM kopia.turniej_druzyny
    UNION SELECT user_id FROM kopia.turniej_zawodnicy
    UNION SELECT prowadzacy_id FROM kopia.turniej_mecze
    UNION SELECT user_id FROM kopia.turniej_osoby
    UNION SELECT dodany_przez FROM kopia.turniej_osoby
    UNION SELECT autor_id FROM kopia.turniej_ogloszenia
  ) x(u) WHERE u IS NOT NULL;

CREATE TABLE kopia.nowe_konta AS
  SELECT u, 'prod-' || substr(u::text, 1, 8) || '@example.com' AS email
  FROM kopia.osoby o WHERE NOT EXISTS (SELECT 1 FROM auth.users a WHERE a.id = o.u);

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
SELECT '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated',
       email, extensions.crypt(coalesce(nullif(:'haslo', ''), gen_random_uuid()::text), extensions.gen_salt('bf')),
       now(), now(), now(),
       '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('display_name', kopia.imie(u)),
       '', '', '', ''
FROM kopia.nowe_konta;

INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
SELECT u::text, u, jsonb_build_object('sub', u::text, 'email', email, 'email_verified', true),
       'email', now(), now(), now()
FROM kopia.nowe_konta;

UPDATE public.profiles p
   SET display_name = kopia.imie(p.id), email = n.email, avatar_url = NULL, phone = NULL
  FROM kopia.nowe_konta n WHERE n.u = p.id;
SQL
echo "  nowych kont: $(dev -c "SELECT count(*) FROM kopia.nowe_konta") (z $(dev -c "SELECT count(*) FROM kopia.osoby") osób w kopii)"

# ── 4. Anonimizacja i podmiana w jednej transakcji ──────────────────────────
echo "→ Anonimizuję i podmieniam dane na dev"
dev <<'SQL'
BEGIN;

-- Boiska, które dev zna już pod innym id: zostaje wersja dev, kopia się przepina.
CREATE TEMP TABLE mapa_pol AS
  SELECT k.id AS stary, p.id AS nowy
  FROM kopia.fields k
  JOIN public.fields p ON p.source IS NOT DISTINCT FROM k.source
                      AND p.external_id = k.external_id AND p.id <> k.id
  WHERE k.external_id IS NOT NULL;
DELETE FROM kopia.venue_pricing   WHERE field_id IN (SELECT stary FROM mapa_pol);
DELETE FROM kopia.venue_schedules WHERE field_id IN (SELECT stary FROM mapa_pol);
UPDATE kopia.events        k SET field_id = m.nowy FROM mapa_pol m WHERE k.field_id = m.stary;
UPDATE kopia.turnieje      k SET field_id = m.nowy FROM mapa_pol m WHERE k.field_id = m.stary;
UPDATE kopia.turniej_areny k SET field_id = m.nowy FROM mapa_pol m WHERE k.field_id = m.stary;
DELETE FROM kopia.fields WHERE id IN (SELECT stary FROM mapa_pol);
UPDATE kopia.fields SET manager_id = NULL;

-- Osoby.
UPDATE kopia.events SET organizer_name = kopia.imie(organizer_id) WHERE organizer_id IS NOT NULL;
UPDATE kopia.events SET group_id = NULL;
UPDATE kopia.event_participants
   SET name = kopia.imie(coalesce(user_id, id)),
       phone = NULL, guest_email = NULL, guest_phone = NULL,
       confirmation_token = CASE WHEN confirmation_token IS NOT NULL THEN md5(random()::text) END,
       claim_token = CASE WHEN claim_token IS NOT NULL THEN gen_random_uuid() END;
UPDATE kopia.turniej_zawodnicy SET imie = kopia.imie(coalesce(user_id, id));
UPDATE kopia.turniej_druzyny SET kontakt_imie = NULL, kontakt_telefon = NULL, kontakt_email = NULL;
UPDATE kopia.event_team_setup SET notatka = NULL;
UPDATE kopia.turnieje SET okladka_url = NULL;
-- Cykle (223) nie są kopiowane, a klucz obcy odrzuciłby wtedy cały turniej.
ALTER TABLE kopia.turnieje DROP COLUMN IF EXISTS cykl_id;

-- Kody unikalne w całej tabeli: kolizja z seedem dev dostaje nowy kod.
UPDATE kopia.events k SET join_code = NULL
 WHERE EXISTS (SELECT 1 FROM public.events p WHERE p.join_code = k.join_code AND p.id <> k.id);
UPDATE kopia.turniej_druzyny k SET kod_dolaczenia = upper(substr(md5(random()::text), 1, 8))
 WHERE EXISTS (SELECT 1 FROM public.turniej_druzyny p WHERE p.kod_dolaczenia = k.kod_dolaczenia AND p.id <> k.id);

-- Podmiana. Bez wyzwalaczy: dane przychodzą już policzone (wyniki, liczniki),
-- a wyzwalacze zapisów wysłałyby powiadomienia i pilnowały pojemności
-- meczów, które dawno się odbyły. To wyłącza też klucze obce, więc kolejność
-- i kasowanie dzieci są jawne.
SET LOCAL session_replication_role = replica;

DELETE FROM public.event_participants WHERE event_id IN (SELECT id FROM kopia.events);
DELETE FROM public.match_results      WHERE event_id IN (SELECT id FROM kopia.events);
DELETE FROM public.player_goals       WHERE event_id IN (SELECT id FROM kopia.events);
DELETE FROM public.player_match_stats WHERE event_id IN (SELECT id FROM kopia.events);
DELETE FROM public.event_team_setup   WHERE event_id IN (SELECT id FROM kopia.events);
DELETE FROM public.event_team_slots   WHERE event_id IN (SELECT id FROM kopia.events);
DELETE FROM public.event_delegates    WHERE event_id IN (SELECT id FROM kopia.events);
DELETE FROM public.events             WHERE id       IN (SELECT id FROM kopia.events);
DELETE FROM public.turniej_zdarzenia  WHERE turniej_id IN (SELECT id FROM kopia.turnieje);
DELETE FROM public.turniej_mecze      WHERE turniej_id IN (SELECT id FROM kopia.turnieje);
DELETE FROM public.turniej_zawodnicy  WHERE turniej_id IN (SELECT id FROM kopia.turnieje);
DELETE FROM public.turniej_druzyny    WHERE turniej_id IN (SELECT id FROM kopia.turnieje);
DELETE FROM public.turniej_grupy      WHERE turniej_id IN (SELECT id FROM kopia.turnieje);
DELETE FROM public.turniej_areny      WHERE turniej_id IN (SELECT id FROM kopia.turnieje);
DELETE FROM public.turniej_przerwy    WHERE turniej_id IN (SELECT id FROM kopia.turnieje);
DELETE FROM public.turniej_osoby      WHERE turniej_id IN (SELECT id FROM kopia.turnieje);
DELETE FROM public.turniej_ogloszenia WHERE turniej_id IN (SELECT id FROM kopia.turnieje);
DELETE FROM public.turnieje           WHERE id IN (SELECT id FROM kopia.turnieje);
DELETE FROM public.venue_pricing      WHERE field_id IN (SELECT id FROM kopia.fields);
DELETE FROM public.venue_schedules    WHERE field_id IN (SELECT id FROM kopia.fields);
DELETE FROM public.fields             WHERE id IN (SELECT id FROM kopia.fields);

-- Wstawienie: kolumny wprost z tabel roboczych (te same, co przelane).
DO $$
DECLARE t text; lista text;
BEGIN
  FOREACH t IN ARRAY ARRAY['fields','venue_pricing','venue_schedules','events',
    'event_participants','match_results','player_goals','player_match_stats',
    'event_team_setup','event_team_slots','event_delegates','turnieje',
    'turniej_grupy','turniej_areny','turniej_druzyny','turniej_zawodnicy',
    'turniej_mecze','turniej_zdarzenia','turniej_przerwy','turniej_osoby',
    'turniej_ogloszenia']
  LOOP
    IF to_regclass('kopia.' || quote_ident(t)) IS NULL THEN CONTINUE; END IF;
    SELECT string_agg(quote_ident(column_name), ',' ORDER BY ordinal_position) INTO lista
      FROM information_schema.columns WHERE table_schema = 'kopia' AND table_name = t;
    EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM kopia.%I', t, lista, lista, t);
  END LOOP;
END $$;

COMMIT;
SQL

dev -c "SET client_min_messages = warning; DROP SCHEMA kopia CASCADE" >/dev/null
echo ""
echo "✓ Gotowe. Logowanie na dev jako dowolna osoba z kopii: prod-<8 znaków id>@example.com, hasło z sekretu HASLO_KONT_DEV"
