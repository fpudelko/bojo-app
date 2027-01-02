#!/usr/bin/env bash
# Opens a few screens on an iPhone simulator with a Dynamic Island and saves
# screenshots. Fails when the app does not start or dies on the way.
#   testy/symulator.sh App.app
set -euo pipefail
APP=$1; ID=pl.bojo.app
WYNIK=symulator; mkdir -p "$WYNIK"

URZADZENIE=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
d = [x for r, l in json.load(sys.stdin)["devices"].items() if "iOS" in r for x in l if x["name"].startswith("iPhone 1")]
d = [x for x in d if "Pro" in x["name"]] or d
print(d[-1]["udid"])')
xcrun simctl bootstatus "$URZADZENIE" -b

ekran() { # <address> <name>
  # The start address is the only way in without tapping through the app.
  python3 - "$APP/capacitor.config.json" "$1" <<'P'
import json, sys
k = json.load(open(sys.argv[1]))
k.setdefault("server", {})["appStartPath"] = sys.argv[2]
json.dump(k, open(sys.argv[1], "w"))
P
  # Capacitor quits when the start address has no file behind it.
  mkdir -p "$APP/public$1"
  xcrun simctl install "$URZADZENIE" "$APP"
  xcrun simctl launch --terminate-running-process "$URZADZENIE" "$ID"
  sleep "${3:-25}"
  # Not `| grep -q`: with pipefail an early match reads as a failure.
  [[ "$(xcrun simctl spawn "$URZADZENIE" launchctl list)" == *"$ID"* ]] || { echo "✗ $2: aplikacja padła"; exit 1; }
  xcrun simctl io "$URZADZENIE" screenshot "$WYNIK/$2.png"
  # A small copy in the log, readable where artifacts cannot be downloaded.
  sips -s format jpeg -s formatOptions 45 --resampleWidth 390 "$WYNIK/$2.png" --out "$WYNIK/$2.jpg" >/dev/null
  echo "ZRZUT $2 $(base64 < "$WYNIK/$2.jpg" | tr -d '\n')"
  echo "✓ $2"
}
ekran / start 60
ekran /wydarzenia mecze
ekran /logowanie logowanie
