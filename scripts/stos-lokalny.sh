#!/usr/bin/env bash
# Pełny lokalny Supabase (Postgres + GoTrue + PostgREST) z migracjami i danymi.
#
# Różnica wobec `scripts/baza-testowa.sh`: tamten stawia goły Postgres i sprawdza
# WYŁĄCZNIE schemat — jest tani i wchodzi do głównej bramki CI. Ten podnosi cały
# stos, więc aplikacja może się realnie zalogować i czytać dane przez API.
# Wymaga Dockera, dlatego stoi w nieblokującym workflow `wizualne.yml`.
#
# Po uruchomieniu wypisuje zmienne środowiskowe do podstawienia buildowi.
set -euo pipefail

KATALOG="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$KATALOG"

echo "→ Podnoszę stos Supabase…"
supabase start >/dev/null

DB_URL="$(supabase status -o json | python3 -c 'import json,sys; print(json.load(sys.stdin)["DB_URL"])')"
API_URL="$(supabase status -o json | python3 -c 'import json,sys; print(json.load(sys.stdin)["API_URL"])')"
ANON="$(supabase status -o json | python3 -c 'import json,sys; print(json.load(sys.stdin)["ANON_KEY"])')"

# Migracje aplikuje SAMO `supabase start` — CLI czyta `supabase/migrations`
# i puszcza pliki w kolejności nazw, czyli dokładnie tak, jak my w SQL Editorze
# (numery porządkowe `001_…`, `078_…` sortują się poprawnie).
#
# Pierwsza wersja tego skryptu aplikowała je jeszcze raz przez psql i wywracała
# się na `007`, która tworzy politykę bez `DROP … IF EXISTS`. To nie był błąd
# migracji, tylko podwójne wykonanie — ale pokazał realną kruchość: te pliki
# nie są odporne na powtórzenie.
echo "→ Sprawdzam, czy migracje weszły…"
CZY_JEST="$(psql "$DB_URL" -tAc "SELECT to_regprocedure('public.czy_na_rezerwe(uuid,boolean)') IS NOT NULL")"
if [[ "$CZY_JEST" != "t" ]]; then
  echo "✗ Migracje nie zostały zastosowane przez supabase start." >&2
  echo "  Brakuje funkcji czy_na_rezerwe() z migracji 078." >&2
  exit 1
fi
echo "  OK — schemat aktualny"

# GRANT-y dla ról API. Bez tego PostgREST odpowiada 401 z kodem 42501
# („permission denied for table events") jeszcze ZANIM dojdzie do RLS — i to
# właśnie zatrzymywało wszystkie scenariusze za logowaniem: aplikacja widziała
# każdy mecz jako „Nie znaleziono wydarzenia".
#
# Skąd to się bierze: `ALTER DEFAULT PRIVILEGES` Supabase jest zapisane DLA
# konkretnej roli, a domyślne uprawnienia działają wyłącznie na obiekty
# stworzone przez tę rolę. Migracje CLI puszcza inną rolą, więc tabele
# powstają bez grantów. Na produkcji problemu nie ma — tam schemat rósł
# w SQL Editorze. RLS zostaje nietknięty, to jest warstwa niżej.
echo "→ Uprawnienia ról API do schematu public…"
psql "$DB_URL" -q -v ON_ERROR_STOP=1 <<'SQL'
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES     IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES  IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL FUNCTIONS  IN SCHEMA public TO anon, authenticated, service_role;
SQL

# …ale NIE dla `event_participants`. Powyższe `GRANT ALL ON ALL TABLES` cofa
# migrację `127`, która celowo zabiera rolom API prawo odczytu e-maila gościa,
# telefonów i tokenów. Bez tego przywrócenia lokalny stos byłby BARDZIEJ
# otwarty niż produkcja, a scenariusze przechodziłyby na uprawnieniach, których
# na żywo nie ma — czyli fałszywy spokój, ta sama klasa pułapki co przy atrapie
# `shim.sql` w `baza-testowa.sh` (tam odwrotnie: baza bardziej restrykcyjna).
#
# LISTA JEST ODWRÓCONA — wymieniamy kolumny UKRYTE, resztę wyliczamy z katalogu.
#
# Dotąd stała tu wyliczanka 22 kolumn WIDOCZNYCH i to była pułapka: skrypt
# najpierw cofa `SELECT` na całej tabeli, więc każda kolumna spoza tej listy
# stawała się nieczytelna przez API — także taka, na którą migracja jawnie
# nadała GRANT. Kosztowało to 44 padające scenariusze i komunikat „Nie udało
# się wczytać meczu" na KAŻDYM meczu: migracje `137` i `138` dołożyły
# `ma_guest_email` i `oferta_wygasla_at`, a ten skrypt po cichu je odbierał.
# Objaw był przy tym mylący — bramka „Migracje od zera" świeciła na zielono,
# bo `baza-testowa.sh` tego skryptu nie uruchamia.
#
# Przy tej wersji dodanie kolumny do tabeli NIE wymaga już tknięcia tego pliku.
# Zmiany wymaga wyłącznie decyzja odwrotna: że coś ma być NIEczytelne.
echo "→ Przywracam kolumnowe ograniczenia z migracji 127…"
psql "$DB_URL" -q -v ON_ERROR_STOP=1 <<'SQL'
DO $$
DECLARE v_kolumny text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO v_kolumny
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'event_participants'
     -- Dokładnie to, co ukrywa migracja `127`: dane osobowe osoby, która podała
     -- je wyłącznie po to, żeby wejść do składu, oraz sekrety na okaziciela.
     AND column_name NOT IN
       ('guest_email', 'guest_phone', 'phone', 'claim_token', 'confirmation_token');

  EXECUTE 'REVOKE SELECT ON event_participants FROM anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON event_participants TO anon, authenticated', v_kolumny);
END $$;

-- Bramka, nie wydruk: gdyby kiedykolwiek zabrakło kolumny, którą czyta
-- `getEvent()`, scenariusze padłyby dopiero cztery minuty później, komunikatem
-- o niewczytanym meczu — czyli w miejscu, które o przyczynie nie mówi nic.
DO $$
DECLARE v_brak text;
BEGIN
  SELECT string_agg(k, ', ') INTO v_brak
    FROM unnest(ARRAY['id','event_id','user_id','name','is_guest','created_at',
      'has_paid','is_reserve','team','paid_amount','is_captain','added_by',
      'is_goalkeeper','pending_approval','rsvp','payment_method','has_sports_card',
      'sports_card_provider','claim_offered_at','claim_passed','oferta_wygasla_at',
      'ma_guest_email','claimed_at','zapisano_at']) AS k
   WHERE NOT EXISTS (
     SELECT 1 FROM information_schema.column_privileges p
      WHERE p.table_name = 'event_participants' AND p.column_name = k
        AND p.grantee = 'authenticated' AND p.privilege_type = 'SELECT');

  IF v_brak IS NOT NULL THEN
    RAISE EXCEPTION 'Rola API nie przeczyta kolumn wymaganych przez getEvent(): %', v_brak;
  END IF;
END $$;
SQL

# Ta sama pułapka, ten sam skrypt: `GRANT ALL ON ALL TABLES` wyżej cofa też
# ograniczenia kolumnowe z migracji `145` na `turniej_druzyny` (kontakt
# kapitana). Lista znowu odwrócona — wymieniamy UKRYTE, resztę wyliczamy.
echo "→ Przywracam kolumnowe ograniczenia z migracji 145 (kontakt kapitana turnieju)…"
psql "$DB_URL" -q -v ON_ERROR_STOP=1 <<'SQL'
DO $$
DECLARE v_kolumny text;
BEGIN
  IF to_regclass('public.turniej_druzyny') IS NULL THEN
    RETURN; -- moduł turniejowy jeszcze nie wdrożony na tym stosie
  END IF;

  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO v_kolumny
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'turniej_druzyny'
     -- Dokładnie to, co ukrywa migracja `145`: telefon i e-mail kapitana,
     -- podane wyłącznie po to, żeby zgłosić drużynę, nie do publikacji.
     AND column_name NOT IN ('kontakt_telefon', 'kontakt_email');

  EXECUTE 'REVOKE SELECT ON turniej_druzyny FROM anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON turniej_druzyny TO anon, authenticated', v_kolumny);
END $$;
SQL

echo "→ Konta testowe…"
# The password is drawn per run and handed to Playwright through the environment.
HASLO_TESTOWE="${HASLO_TESTOWE:-$(openssl rand -hex 12)}"
PGOPTIONS="-c bojo.haslo_testowe=$HASLO_TESTOWE" psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f supabase/seed-test-users.sql

echo "→ Dane do zrzutów (daty na sztywno)…"
psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f supabase/seed_wizualne.sql

# Diagnostyka. Poprzedni przebieg padał na „nie ma przycisku Dołącz" i nie
# dawało się odróżnić dwóch zupełnie innych przyczyn: brak danych w bazie
# kontra aplikacja, która ich nie widzi. Te trzy liczby rozstrzygają to
# w logu, bez zgadywania.
echo "→ Co jest w bazie:"
psql "$DB_URL" -c "SELECT
  (SELECT count(*) FROM auth.users)                        AS konta,
  (SELECT count(*) FROM events WHERE description LIKE '[WIZ]%') AS mecze_wiz,
  (SELECT count(*) FROM event_participants)                AS uczestnicy;"

# Czy PostgREST oddaje mecz anonimowi (czyli czy RLS przepuszcza odczyt).
# To jest BRAMKA, nie wydruk: dopóki było tu samo `curl | head`, stos wstawał
# „poprawnie", a o tym, że API nie oddaje niczego, dowiadywaliśmy się dopiero
# z padających zrzutów — cztery minuty i jeden przebieg CI później.
echo "→ Czy API oddaje mecz publiczny:"
ODPOWIEDZ="$(curl -s "$API_URL/rest/v1/events?id=eq.11111111-1111-4111-8111-111111111111&select=id,title" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON")"
echo "$ODPOWIEDZ" | head -c 300
echo
if [[ "$ODPOWIEDZ" != \[\{* ]]; then
  echo "✗ API nie oddało meczu — scenariusze i tak by padły." >&2
  echo "  Pusta tablica: brak danych z seed_wizualne.sql." >&2
  echo "  Błąd 42501: brak GRANT-ów dla ról anon/authenticated." >&2
  exit 1
fi

# Zmienne dla builda i testów.
{
  echo "NEXT_PUBLIC_SUPABASE_URL=$API_URL"
  echo "NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON"
  echo "HASLO_TESTOWE=$HASLO_TESTOWE"
} >> "${GITHUB_ENV:-/dev/stdout}"

echo "✓ Stos gotowy: $API_URL"
