#!/usr/bin/env bash
# Wgrywa na bazę DEV prawdziwe turnieje, które leżą w repo jako skrypty SQL,
# opcjonalnie po resecie (`--reset`). Uruchamia go workflow `dev-dane.yml`
# (wyłącznie ręcznie: Actions → „Dev — turnieje z repo” → Run workflow).
#
#   POTWIERDZAM_RESET=tak DB_URL=… ./scripts/dev-dane.sh --reset   # reset + migracje + turnieje
#   DB_URL=… ./scripts/dev-dane.sh                                 # migracje + turnieje
#
# PO CO (2026-12-07): reset dev (`reset-dev.sh`) celowo NIE wgrywa seedów,
# a skrypty turniejowe (prawdziwe turnieje) wklejało się ręcznie do SQL Editora, czyli na dev
# w praktyce nie było żadnego turnieju do przeklikania. Agent nie ma sieci do
# Supabase, więc człowiek klika workflow, a agent czyta wynik.
#
# Każdy skrypt idzie osobno: brak konta organizatora w auth.users dev
# (prawdziwe turnieje wymagają kont organizatorów) wywraca TEN skrypt,
# nie całą resztę. Wynik na końcu, kod wyjścia 1 przy jakimkolwiek błędzie.
#
# NIGDY na produkcji: bezpieczniki resetu siedzą w `reset-dev.sh`, a tu
# dodatkowo porównanie z DB_URL_PROD przed pierwszym zapisem.
set -euo pipefail
KATALOG="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ -z "${DB_URL:-}" ]; then
  echo "✗ Brak DB_URL." >&2
  exit 1
fi
if [ -n "${DB_URL_PROD:-}" ] && [ "$DB_URL" = "$DB_URL_PROD" ]; then
  echo "✗ To jest adres PRODUKCJI. Ten skrypt działa wyłącznie na dev." >&2
  exit 1
fi

TRYB="${1:-}"
# Baza po zepsutym resecie (bez domyślnych uprawnień, sprzed poprawki
# reset-dev.sh): aplikacja nie czyta żadnej tabeli. Dogrywanie niczego tu nie
# naprawi, więc reset idzie sam, bez pytania. Brak tabeli `turnieje` (pusta
# baza) to też powód do pełnego przebiegu.
if [ "$TRYB" != "--reset" ]; then
  CZYTA="$(psql "$DB_URL" -qtA -c "SELECT has_table_privilege('anon', 'public.turnieje', 'SELECT')" 2>/dev/null || echo brak)"
  if [ "$CZYTA" != "t" ]; then
    echo "anon nie czyta public.turnieje ($CZYTA): baza jest zepsuta, robię reset."
    TRYB="--reset"
  fi
fi

if [ "$TRYB" = "--reset" ]; then
  "$KATALOG/scripts/reset-dev.sh"
else
  "$KATALOG/scripts/migruj.sh" --wykonaj
fi

# WYŁĄCZNIE prawdziwe turnieje (decyzja właściciela 2026-12-07): seedy
# testowe `[TUR]`/`[TPT]` tu nie wchodzą, do nich jest baza-testowa.sh.
#
# Lista zbiera się SAMA: każdy `supabase/turniej_*.sql` (skrypt zakładający
# prawdziwy turniej). Nowy turniej = nowy plik o tej nazwie, bez dopisywania
# go tutaj. Data w nazwie (`_RRRR_MM_DD`) już minęła → turniej się odbył,
# na dev nie ma czego klikać, więc jest pomijany (tak wypadł Luboń 5.12).
# Skrypty spoza tego wzorca (jednorazowe zadania w `zadania/`) dopisuje się
# w DODATKOWE niżej.
DZIS="$(TZ=Europe/Warsaw date +%Y_%m_%d)"
SKRYPTY=()
for sciezka in "$KATALOG"/supabase/turniej_*.sql; do
  [ -f "$sciezka" ] || continue
  plik="$(basename "$sciezka")"
  data="$(echo "$plik" | grep -oE '[0-9]{4}_[0-9]{2}_[0-9]{2}' | tail -1 || true)"
  if [ -n "$data" ] && [[ "$data" < "$DZIS" ]]; then
    echo "  – $plik: turniej się odbył ($data), pominięty"
    continue
  fi
  SKRYPTY+=("$plik")
done
DODATKOWE=(
  zadania/turniej-gks-cup-6-01.sql
)
SKRYPTY+=("${DODATKOWE[@]}")

echo ""
echo "→ Turnieje"
BLEDY=0
for plik in "${SKRYPTY[@]}"; do
  if [ ! -f "$KATALOG/supabase/$plik" ]; then
    echo "  – $plik: nie ma go jeszcze w repo, pominięty"
    continue
  fi
  if blad="$(psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$KATALOG/supabase/$plik" 2>&1 >/dev/null)"; then
    echo "  ✓ $plik"
  elif echo "$blad" | grep -q "już istnieje"; then
    # Skrypt zadania odmawia duplikatu (GKS Cup): turniej JEST, to nie błąd.
    echo "  = $plik: turniej już jest na dev"
  else
    BLEDY=$((BLEDY + 1))
    echo "  ✗ $plik"
    echo "$blad" | grep -E "ERROR|BŁĄD|EXCEPTION" | sed 's/^/      /' | head -3
  fi
done

echo ""
echo "→ Turnieje na dev:"
psql "$DB_URL" -qtA -F ' · ' -c \
  "SELECT nazwa, status, data_startu FROM turnieje ORDER BY data_startu" | sed 's/^/  /'

if [ "$BLEDY" -gt 0 ]; then
  echo ""
  echo "✗ $BLEDY skrypt(ów) nie przeszło. Brak konta organizatora? Zaloguj się nim raz na podglądzie dev i puść zlecenie ponownie."
  exit 1
fi
echo ""
echo "✓ Wszystkie turnieje z repo są na dev."
