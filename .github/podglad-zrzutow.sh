#!/usr/bin/env bash
# Wystawia raport ze zrzutami DO OBEJRZENIA — jedna strona na PR, na telefonie.
#
# PROBLEM, KTÓRY TO ROZWIĄZUJE: raport Playwrighta jest artefaktem, czyli
# zipem. Na telefonie to znaczy: pobierz, rozpakuj, otwórz plik HTML z dysku —
# w praktyce nie do zrobienia. A oglądanie obrazków jest całym sensem tego
# workflow.
#
# JAK: obrazki i `README.md` lecą na osobną gałąź `podglad-zrzutow` (techniczną,
# nigdzie nie mergowaną). GitHub renderuje README katalogu jako stronę — więc
# wchodzisz w jeden odnośnik i przewijasz obrazki. Bez pobierania, bez
# rozpakowywania, bez logowania się na komputer. Artefakt z raportem HTML
# zostaje jako droga zapasowa.
#
# SPRZĄTANIE: raporty starsze niż 7 dni znikają przy najbliższym przebiegu.
# Gałąź nie ma rosnąć w nieskończoność, a po tygodniu PR jest dawno zmergowany.
#
# Uruchamiany z katalogu `frontend`. Zapisuje `podglad-zrzutow.md` — krótki
# markdown z odnośnikiem do raportu, gotowy do wklejenia w komentarz PR-a.
#
# Argument: nazwa zestawu, używana jako nazwa katalogu i nagłówek.
set -euo pipefail

ZESTAW="${1:-zrzuty}"
PR="${PR:?brak numeru PR w zmiennej PR}"
GALAZ_PODGLADU="podglad-zrzutow"
DNI_WAZNOSCI=7
WYNIK="podglad-zrzutow.md"

: > "$WYNIK"

TMP="$(mktemp -d)"
ZBIOR="$TMP/pliki"
mkdir -p "$ZBIOR"

# Nowe wzorce — pliki, których nie ma jeszcze w repo. Nie mają „przed",
# więc pokazujemy sam obrazek.
NOWE="$(git ls-files --others --exclude-standard e2e/wzorce || true)"
# Zmienione — tu Playwright zostawia w `test-results` trójkę
# `-expected` / `-actual` / `-diff`.
ROZNICE="$(find test-results -name '*-diff.png' 2>/dev/null | sort || true)"

while IFS= read -r plik; do
  [[ -z "$plik" ]] && continue
  # e2e/wzorce/zrzuty-telefon/logowanie.png → nowy__zrzuty-telefon__logowanie.png
  # `sed`, nie `tr`: `tr` podmienia znak na znak, więc ukośnik zamieniłby się
  # w POJEDYNCZY podkreślnik — a podpis pod obrazkiem rozcina nazwę właśnie
  # po podwójnym.
  cp "$plik" "$ZBIOR/nowy__$(echo "${plik#e2e/wzorce/}" | sed 's#/#__#g')"
done <<< "$NOWE"

while IFS= read -r plik; do
  [[ -z "$plik" ]] && continue
  BAZA="${plik%-diff.png}"
  KLUCZ="$(basename "$BAZA")"
  for RODZAJ in expected actual diff; do
    [[ -f "${BAZA}-${RODZAJ}.png" ]] || continue
    cp "${BAZA}-${RODZAJ}.png" "$ZBIOR/roznica__${KLUCZ}__${RODZAJ}.png"
  done
done <<< "$ROZNICE"

# --- Osobny katalog roboczy -----------------------------------------------
# Bieżący ma wypożyczony kod PR-a i nie chcemy go tknąć.
ADRES="https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
KOPIA="$TMP/repo"

if git clone --depth 1 --branch "$GALAZ_PODGLADU" "$ADRES" "$KOPIA" 2>/dev/null; then
  echo "Gałąź podglądu istnieje."
else
  mkdir -p "$KOPIA"
  git -C "$KOPIA" init -q
  git -C "$KOPIA" remote add origin "$ADRES"
  git -C "$KOPIA" checkout -q --orphan "$GALAZ_PODGLADU"
  cat > "$KOPIA/README.md" <<'EOF'
# Podgląd zrzutów

Gałąź techniczna — **nie mergować**. Leżą tu raporty z regresji wizualnej,
po jednym katalogu na pull request. Raporty starsze niż 7 dni kasuje sam
workflow przy najbliższym przebiegu.
EOF
fi

# --- Sprzątanie starych raportów ------------------------------------------
DZIS="$(date -u +%s)"
for STEMPEL in "$KOPIA"/pr-*/*/stempel.txt; do
  [[ -f "$STEMPEL" ]] || continue
  KIEDY="$(cat "$STEMPEL" 2>/dev/null || echo 0)"
  WIEK=$(( (DZIS - KIEDY) / 86400 ))
  if [[ "$WIEK" -gt "$DNI_WAZNOSCI" ]]; then
    echo "Kasuję raport starszy niż ${DNI_WAZNOSCI} dni: $(dirname "$STEMPEL")"
    rm -rf "$(dirname "$STEMPEL")"
  fi
done
# Katalogi PR-ów, z których nic nie zostało.
find "$KOPIA" -mindepth 1 -maxdepth 1 -type d -name 'pr-*' -empty -delete

KATALOG="pr-${PR}/${ZESTAW}"
rm -rf "${KOPIA:?}/$KATALOG"

# Wycinki zmienionych fragmentów — liczone PRZED zbudowaniem strony, bo raport
# najpierw pyta, czy istnieją.
ls "$ZBIOR" 2>/dev/null | { grep '^roznica__.*__diff\.png$' || true; } \
  | sed 's/^roznica__//; s/__diff\.png$//' \
  | while IFS= read -r KLUCZ; do
      [[ -z "$KLUCZ" ]] && continue
      # Skrypt siedzi w `frontend/e2e`, a nie obok tego pliku, bo potrzebuje
      # `pngjs` z `frontend/node_modules` — Node szuka pakietów od położenia
      # MODUŁU, nie od katalogu roboczego.
      node e2e/wytnij-zmiane.js "$ZBIOR" "$KLUCZ" || true
    done

if [[ -z "$(ls -A "$ZBIOR")" ]]; then
  # Nic się nie zmieniło — kasujemy poprzedni raport tego zestawu, żeby nie
  # wisiał nieaktualny, i kończymy.
  echo "Brak obrazków do pokazania."
else
  mkdir -p "$KOPIA/$KATALOG"
  cp "$ZBIOR"/* "$KOPIA/$KATALOG/"
  echo "$DZIS" > "$KOPIA/$KATALOG/stempel.txt"

  # --- Strona raportu ------------------------------------------------------
  # `|| true` przy KAŻDYM `grep`: przy `set -e` z `pipefail` grep bez trafienia
  # zwraca 1 i ubija cały skrypt. Zdarzyło się dokładnie to — przebieg miał
  # 40 nowych widoków i zero różnic, `grep '^roznica__'` nie znalazł nic
  # i raport nigdy nie powstał, a krok zakończył się po cichu.
  LICZBA_NOWYCH="$(ls "$ZBIOR" | grep -c '^nowy__' || true)"
  LICZBA_ROZNIC="$(ls "$ZBIOR" | { grep '^roznica__' || true; } | sed 's/__[a-z]*\.png$//' | sort -u | wc -l)"

  {
    echo "# Zrzuty — PR #${PR} · ${ZESTAW}"
    echo ""
    echo "Przebieg [\`${GITHUB_RUN_ID:-?}\`](https://github.com/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID:-0})"
    echo " · [wróć do PR-a](https://github.com/${GITHUB_REPOSITORY}/pull/${PR})"
    echo ""
    echo "Zmienione widoki: **${LICZBA_ROZNIC}** · nowe widoki: **${LICZBA_NOWYCH}**"
    echo ""
    echo "Raport kasuje się sam po ${DNI_WAZNOSCI} dniach."
    echo ""

    if [[ "$LICZBA_ROZNIC" -gt 0 ]]; then
      echo "## Zmienione widoki"
      echo ""
      echo "Dla każdego widoku: najpierw **wycinek** samego zmienionego miejsca"
      echo "w czytelnej skali, potem całe strony obok siebie."
      echo ""
      ls "$ZBIOR" | { grep '^roznica__' || true; } | sed 's/^roznica__//; s/__[a-z]*\.png$//' | sort -u \
      | while IFS= read -r KLUCZ; do
          echo "### ${KLUCZ}"
          echo ""

          # Wycinek zmienionego fragmentu — najczytelniejsza rzecz w całym
          # raporcie. Nakładka „diff" pokazuje obie wersje tekstu jedna na
          # drugiej i przy zmianie napisu jest nie do odczytania.
          if [[ -f "$ZBIOR/wycinek__${KLUCZ}__expected.png" ]]; then
            echo "<table><tr>"
            echo "<td width=\"50%\" align=\"center\"><b>było</b><br>"
            echo "<img src=\"wycinek__${KLUCZ}__expected.png\" width=\"100%\"></td>"
            echo "<td width=\"50%\" align=\"center\"><b>jest</b><br>"
            echo "<img src=\"wycinek__${KLUCZ}__actual.png\" width=\"100%\"></td>"
            echo "</tr></table>"
            echo ""
          fi

          # Całe strony bok w bok — do sprawdzenia, czy zmiana czegoś nie
          # rozjechała poza samym miejscem edycji.
          echo "<table><tr>"
          echo "<td width=\"50%\" align=\"center\"><b>cała strona — było</b><br>"
          echo "<img src=\"roznica__${KLUCZ}__expected.png\" width=\"100%\"></td>"
          echo "<td width=\"50%\" align=\"center\"><b>cała strona — jest</b><br>"
          echo "<img src=\"roznica__${KLUCZ}__actual.png\" width=\"100%\"></td>"
          echo "</tr></table>"
          echo ""

          if [[ -f "$ZBIOR/roznica__${KLUCZ}__diff.png" ]]; then
            echo "<details><summary>nakładka z podświetlonymi pikselami</summary>"
            echo ""
            echo "<img src=\"roznica__${KLUCZ}__diff.png\" width=\"100%\">"
            echo ""
            echo "</details>"
            echo ""
          fi
        done
    fi

    if [[ "$LICZBA_NOWYCH" -gt 0 ]]; then
      echo "## Nowe widoki"
      echo ""
      echo "Nie było ich wcześniej, więc nie ma z czym porównywać —"
      echo "to jest po prostu to, co widzi użytkownik."
      echo ""
      ls "$ZBIOR" | { grep '^nowy__' || true; } | sort | while IFS= read -r PLIK; do
        PODPIS="$(echo "${PLIK#nowy__}" | sed 's/\.png$//; s/__/ · /g')"
        echo "### ${PODPIS}"
        echo ""
        echo "![${PODPIS}](${PLIK})"
        echo ""
      done
    fi
  } > "$KOPIA/$KATALOG/README.md"

  ADRES_RAPORTU="https://github.com/${GITHUB_REPOSITORY}/tree/${GALAZ_PODGLADU}/${KATALOG}"
  # Adres surowego pliku — GitHub renderuje `<img>` z `raw.githubusercontent`
  # wprost w komentarzu, więc zmienione miejsce widać BEZ wchodzenia w raport.
  #
  # `?v=` nie jest ozdobnikiem: obrazki w komentarzach idą przez pośrednik
  # (camo), który buforuje po ADRESIE. Ścieżka pliku jest stała między
  # przebiegami (`pr-355/widoki-publiczne/wycinek__X__actual.png`), więc bez
  # tego kolejny przebieg pokazywałby obrazek z poprzedniego — czyli komentarz
  # kłamałby dokładnie tam, gdzie ma mówić prawdę.
  ADRES_SUROWY="https://raw.githubusercontent.com/${GITHUB_REPOSITORY}/${GALAZ_PODGLADU}/${KATALOG}"
  WERSJA="${GITHUB_RUN_ID:-0}"

  # Ile widoków pokazać w samym komentarzu. Reszta zostaje za odnośnikiem:
  # przy przebiegu z czterdziestoma zmianami komentarz z osiemdziesięcioma
  # obrazkami jest nie do przewinięcia i nikt go nie czyta.
  LIMIT_W_KOMENTARZU=3

  {
    echo ""
    echo "**[📖 Otwórz raport](${ADRES_RAPORTU})** — zmienione: ${LICZBA_ROZNIC}, nowe: ${LICZBA_NOWYCH}."
    echo ""

    POKAZANE=0

    # Listy do plików, a pętle czytają je PRZEKIEROWANIEM, nie z potoku.
    # `cmd | while` uruchamia pętlę w podpowłoce, więc licznik pokazanych
    # widoków nie przeżyłby ani jednej iteracji poza nią — limit działałby
    # osobno w każdej pętli zamiast wspólnie.
    ls "$ZBIOR" | { grep '^roznica__' || true; } | sed 's/^roznica__//; s/__[a-z]*\.png$//' | sort -u > "$TMP/klucze.txt"
    ls "$ZBIOR" | { grep '^nowy__' || true; } | sort > "$TMP/nowe.txt"

    # Zmienione widoki — sam wycinek zmienionego miejsca, „było" obok „jest".
    # Całe strony i nakładka diff zostają w raporcie: na telefonie dwie pełne
    # strony obok siebie to dwa paski po kilka milimetrów.
    while IFS= read -r KLUCZ; do
        [[ -z "$KLUCZ" ]] && continue
        POKAZANE=$((POKAZANE + 1))
        [[ "$POKAZANE" -gt "$LIMIT_W_KOMENTARZU" ]] && continue

        if [[ -f "$ZBIOR/wycinek__${KLUCZ}__expected.png" ]]; then
          PRZED="wycinek__${KLUCZ}__expected.png"
          PO="wycinek__${KLUCZ}__actual.png"
        else
          # Bez wycinka (nie dało się policzyć prostokąta zmiany) zostają całe
          # strony — gorzej czytelne, ale lepsze niż sam odnośnik.
          PRZED="roznica__${KLUCZ}__expected.png"
          PO="roznica__${KLUCZ}__actual.png"
        fi

        echo "**${KLUCZ}**"
        echo ""
        echo "<table><tr>"
        echo "<td width=\"50%\" align=\"center\"><b>było</b><br>"
        echo "<img src=\"${ADRES_SUROWY}/${PRZED}?v=${WERSJA}\" width=\"100%\"></td>"
        echo "<td width=\"50%\" align=\"center\"><b>jest</b><br>"
        echo "<img src=\"${ADRES_SUROWY}/${PO}?v=${WERSJA}\" width=\"100%\"></td>"
        echo "</tr></table>"
        echo ""
      done < "$TMP/klucze.txt"

    # Nowe widoki nie mają „przed" — pokazujemy sam obrazek.
    while IFS= read -r PLIK; do
      [[ -z "$PLIK" ]] && continue
      POKAZANE=$((POKAZANE + 1))
      [[ "$POKAZANE" -gt "$LIMIT_W_KOMENTARZU" ]] && continue
      PODPIS="$(echo "${PLIK#nowy__}" | sed 's/\.png$//; s/__/ · /g')"
      echo "**${PODPIS}** — nowy widok"
      echo ""
      echo "<img src=\"${ADRES_SUROWY}/${PLIK}?v=${WERSJA}\" width=\"48%\">"
      echo ""
    done < "$TMP/nowe.txt"

    RAZEM=$((LICZBA_ROZNIC + LICZBA_NOWYCH))
    if [[ "$RAZEM" -gt "$LIMIT_W_KOMENTARZU" ]]; then
      echo "…i jeszcze $((RAZEM - LIMIT_W_KOMENTARZU)) — [w raporcie](${ADRES_RAPORTU})."
      echo ""
    fi

    echo "W raporcie dodatkowo całe strony bok w bok i nakładka z podświetlonymi"
    echo "pikselami. Otwiera się na telefonie."
  } > "$WYNIK"
fi

# --- Wypchnięcie ----------------------------------------------------------
# Vercel czyta konfigurację z gałęzi, którą dostał. Tu nie ma aplikacji, więc bez
# tego pliku każdy raport kończył się nieudanym wdrożeniem (2026-12-28: 23 na 100).
mkdir -p "$KOPIA/frontend"
echo '{"git":{"deploymentEnabled":false}}' | tee "$KOPIA/vercel.json" > "$KOPIA/frontend/vercel.json"

git -C "$KOPIA" config user.name  "github-actions[bot]"
git -C "$KOPIA" config user.email "github-actions[bot]@users.noreply.github.com"
git -C "$KOPIA" add -A

if git -C "$KOPIA" diff --cached --quiet; then
  echo "Gałąź podglądu bez zmian."
  exit 0
fi

git -C "$KOPIA" commit -q -m "podgląd zrzutów: PR #${PR} (${ZESTAW})"

# Wyścig o jedną gałąź — i to nie jest wyścig dwóch zadań, tylko wszystkich
# otwartych PR-ów naraz. Każdy przebieg wizualny ma DWA zadania (widoki
# publiczne i scenariusze), a przebiegów jest tyle, ile świeżych PR-ów.
# Przy pięciu otwartych PR-ach trzy próby bez odczekania przegrywały komplet:
# `Push podglądu odrzucony (próba 1/2/3)` i raport nie powstawał.
#
# Stąd więcej prób i losowe odczekanie między nimi — bez losowości wszyscy
# przegrani wracają w tej samej chwili i zderzają się ponownie.
for PROBA in 1 2 3 4 5 6; do
  if git -C "$KOPIA" push -q origin "HEAD:$GALAZ_PODGLADU" 2>/dev/null; then
    echo "✓ Raport wystawiony."
    exit 0
  fi
  echo "Push podglądu odrzucony (próba $PROBA) — pobieram i próbuję ponownie."
  sleep "$(( (RANDOM % 5) + PROBA ))"
  git -C "$KOPIA" pull -q --rebase origin "$GALAZ_PODGLADU" || true
done

# NIE WYSZŁO — podmieniamy treść dla komentarza. Zostawiona obiecywałaby
# raport i obrazki, których pod tymi adresami NIE MA: odnośnik prowadziłby
# w pustkę, a `<img>` pokazałby zepsute miniatury.
#
# Ale czyścić jej do zera też nie wolno: pusta treść przy nieudanym przebiegu
# znaczy w `komentarz-zrzutow.js` coś zupełnie innego — „testy nie doszły do
# porównania, nie chodzi o wygląd". Tu wygląd zmienił się jak najbardziej,
# tylko raportu nie udało się wystawić. Mówimy więc dokładnie to.
{
  echo ""
  echo "Raportu nie udało się wystawić — gałąź podglądu była zajęta przez inne"
  echo "przebiegi i push przegrał komplet prób. Obrazki są w artefakcie"
  echo "z raportem, załączonym do tego przebiegu."
} > "$WYNIK"
echo "Nie udało się wypchnąć podglądu — raport został w artefakcie." >&2
exit 0
