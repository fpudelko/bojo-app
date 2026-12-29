#!/usr/bin/env bash
# Lokalna baza testowa: goły Postgres + atrapy Supabase + wszystkie migracje.
#
# PO CO: sprawdza, że migracje aplikują się OD ZERA i nie odwołują się do
# rzeczy, które wcześniejsze usunęły. Ta klasa błędu dwa razy wywróciła
# produkcję — raz `get_player_stats()` po skasowanej kolumnie `status`
# (migracja `064` usunęła kolumnę, `074` musiała naprawiać funkcję), raz kod
# wołający `dolacz_do_meczu()` wdrożony przed uruchomieniem migracji `078`.
#
# Nie odtwarza Supabase — nie ma tu GoTrue ani PostgREST. Sprawdza schemat
# i dane, nie działanie aplikacji.
#
#   ./scripts/baza-testowa.sh            # postaw, zwaliduj, posprzątaj
#   ./scripts/baza-testowa.sh --zostaw   # zostaw działającą bazę (port 55432)
set -euo pipefail

KATALOG="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Postgres odmawia startu jako root. Gdy skrypt leci z roota (kontenery CI
# i środowiska agenta), przełączamy się na systemowego użytkownika `postgres`
# — katalog danych musi wtedy do niego należeć.
JAKO=""
if [[ "$(id -u)" -eq 0 ]] && id postgres >/dev/null 2>&1; then
  JAKO="postgres"
fi
PORT="${PGPORT_TEST:-55432}"
DANE="$(mktemp -d)"
[[ -n "$JAKO" ]] && chown "$JAKO" "$DANE"
BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
ZOSTAW=0
[[ "${1:-}" == "--zostaw" ]] && ZOSTAW=1

if [[ -z "$BIN" ]]; then
  echo "✗ Brak serwera PostgreSQL (initdb). Zainstaluj postgresql." >&2
  exit 1
fi

sprzataj() {
  [[ $ZOSTAW -eq 1 ]] && { echo "Baza działa dalej: postgresql://postgres@localhost:$PORT/bojo"; return; }
  if [[ -n "${JAKO:-}" ]]; then
    setpriv --reuid="$JAKO" --regid="$JAKO" --clear-groups "$BIN/pg_ctl" -D "$DANE" -m immediate stop >/dev/null 2>&1 || true
  else
    "$BIN/pg_ctl" -D "$DANE" -m immediate stop >/dev/null 2>&1 || true
  fi
  rm -rf "$DANE"
}
trap sprzataj EXIT

echo "→ Stawiam Postgresa (port $PORT)…"
jako() { if [[ -n "$JAKO" ]]; then setpriv --reuid="$JAKO" --regid="$JAKO" --clear-groups "$@"; else "$@"; fi; }

# UTF-8 WPROST, nie z otoczenia. Bez tego `initdb` bierze kodowanie z locale
# roboczej maszyny, a w kontenerze CI to zwykle „C" — czyli baza wstaje jako
# SQL_ASCII. Funkcje tekstowe liczą wtedy BAJTY, nie znaki: `length('ąćęłńóśźż')`
# daje 18 zamiast 9, a `translate()` przestawia ogonki na przypadkowe litery
# („Poznań" → „poznas"). Supabase na produkcji jest UTF8, więc taka baza testowa
# odpowiadałaby co innego niż produkcja — dokładnie ta klasa cichego kłamstwa,
# przed którą ostrzega uwaga o atrapie w `shim.sql`.
LOKALIZACJA=C.UTF-8
locale -a 2>/dev/null | grep -qix "c.utf8\|c.utf-8" || LOKALIZACJA=C
jako "$BIN/initdb" -D "$DANE" -U postgres --auth=trust \
  --encoding=UTF8 --locale="$LOKALIZACJA" >/dev/null
jako "$BIN/pg_ctl" -D "$DANE" -o "-p $PORT -k $DANE -c listen_addresses=localhost" -l "$DANE/log" -w start >/dev/null
export PGHOST=localhost PGPORT="$PORT" PGUSER=postgres
createdb bojo

echo "→ Atrapy Supabase (schemat auth, pgcrypto, role)…"
psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/shim.sql"

echo "→ Migracje…"
LICZBA=0
for plik in "$KATALOG"/supabase/migrations/*.sql; do
  nazwa="$(basename "$plik")"
  if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$plik" 2>"$DANE/blad"; then
    echo "✗ MIGRACJA PADŁA: $nazwa" >&2
    sed 's/^/    /' "$DANE/blad" >&2
    exit 1
  fi
  LICZBA=$((LICZBA + 1))
done
echo "  $LICZBA migracji zastosowanych bez błędu"

echo "→ Konta testowe…"
psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/seed-test-users.sql"

# Konta osobowe, których seedy oczekują w auth.users.
psql -q -v ON_ERROR_STOP=1 -d bojo <<'SQL'
INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES (extensions.gen_random_uuid(), 'franekks@gmail.com',          now(), '{"display_name":"Franek P."}'::jsonb),
       (extensions.gen_random_uuid(), 'franciszekpudelko@gmail.com', now(), '{"display_name":"Franciszek P."}'::jsonb),
       (extensions.gen_random_uuid(), 'j4n.brz0@gmail.com',          now(), '{"display_name":"Jan Brzos"}'::jsonb)
ON CONFLICT (email) DO NOTHING;
SQL

# Boiska — seedy scenariuszowe przypinają mecze do obiektów po nazwie, a część
# widoków (mapa, pickery) bez katalogu jest pusta.
for seed in seed-orliki.sql seed-beach-volleyball.sql seed-rental-venues.sql; do
  echo "→ Boiska: $seed"
  if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/$seed" 2>"$DANE/blad"; then
    echo "✗ SEED BOISK PADŁ: $seed" >&2
    sed 's/^/    /' "$DANE/blad" >&2
    exit 1
  fi
done

# WSZYSTKIE seedy scenariuszowe, nie tylko `seed_regresja`.
#
# Do 2026-09-14 przebieg puszczał jeden seed, a pozostałe sprawdzał wyłącznie
# człowiek wklejający je do SQL Editora — czyli w praktyce nikt, dopóki czegoś
# nie potrzebował. `seed_test_jan.sql` wywracał się przez to na
# `to_char(...)` wstawianym do kolumny `time` i wyszło to dopiero przy
# stawianiu bazy dev. Seed, którego nikt nie uruchamia, gnije tak samo jak
# migracja — a kosztuje dokładnie tyle, co te kilka sekund niżej.
#
# Kolejność ma znaczenie: `seed_test_data` zakłada konta (wyżej), reszta
# dokłada się niezależnie, każdy pod swoim markerem.
for seed in seed_test_data.sql seed_test_groups.sql seed_test_jan.sql \
            seed_regresja.sql seed_taktyka.sql seed_dwa_konta.sql \
            seed_przedpremiera.sql seed_turnieje.sql seed_nagranie_organizator.sql \
            seed_testy_po_turnieju.sql; do
  echo "→ Seed: $seed"
  if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/$seed" 2>"$DANE/blad"; then
    echo "✗ SEED PADŁ: $seed" >&2
    sed 's/^/    /' "$DANE/blad" >&2
    exit 1
  fi
done

echo "→ Testy reguł dostępu (RLS)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/rls.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY RLS PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy przypomnień (migracje 129/131/144)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/przypomnienia.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY PRZYPOMNIEŃ PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy poczty do gościa (migracja 133)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/poczta-goscia.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY POCZTY GOŚCIA PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy powiadomień o zmianie meczu (migracja 139)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/powiadomienia-o-zmianie.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY POWIADOMIEŃ O ZMIANIE PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy poczty do kont (migracja 140)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/poczta-do-kont.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY POCZTY DO KONT PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy zamykania zapisów (migracja 141)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/zapisy-zamkniete.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY ZAMYKANIA ZAPISÓW PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy notatki organizatora przy odwołaniu (migracja 142)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/notatka-odwolania.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY NOTATKI ODWOŁANIA PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy kasowania meczu (migracja 148)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/kasowanie-meczu.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY KASOWANIA MECZU PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy zegara kolejki rezerwowej (migracja 143)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/kolejka-zegar.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY ZEGARA KOLEJKI PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy powiadomienia o nowych osobach w składzie (migracja 222)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/nowy-w-skladzie.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY NOWYCH W SKŁADZIE PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy SMS-ów do gościa bez konta (migracja 224)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/sms.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY SMS PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy kodu potwierdzającego numer telefonu (migracja 236)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/kod-telefonu.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY KODU PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy kolejności w grupie turnieju siatkówki (migracja 200)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/turniej-male-punkty.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY MAŁYCH PUNKTÓW PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy trybu automatycznego meczów turnieju (migracja 201)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/turniej-automat.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY AUTOMATU TURNIEJU PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy samoczynnego końca turnieju (migracja 220)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/turniej-koniec.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY KOŃCA TURNIEJU PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy rezerwacji obiektów (migracje 226 i 228)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/rezerwacje-obiektow.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY REZERWACJI OBIEKTÓW PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy meczów o miejsca w turnieju (migracja 227)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/turniej-o-miejsca.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY MECZÓW O MIEJSCA PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Testy sparingów (migracja 241)…"
if ! psql -q -v ON_ERROR_STOP=1 -d bojo -f "$KATALOG/supabase/test/sparingi.sql" 2>"$DANE/blad"; then
  echo "✗ TESTY SPARINGÓW PADŁY" >&2
  sed 's/^/    /' "$DANE/blad" >&2
  exit 1
fi
sed -n 's/^psql:[^ ]* NOTICE:  //p' "$DANE/blad" || true

echo "→ Sanity: liczby wierszy"
psql -q -d bojo -c "SELECT
  (SELECT count(*) FROM auth.users)          AS konta,
  (SELECT count(*) FROM events)              AS mecze,
  (SELECT count(*) FROM event_participants)  AS uczestnicy;"

echo "✓ Schemat i dane spójne."
