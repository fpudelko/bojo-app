#!/usr/bin/env bash
# Runs the APK on an Android emulator: does it start, draw the first screen,
# open the match list from the real database, survive "back", and not crash.
#   testy/emulator.sh bojo-android.apk
set -uo pipefail
ID=pl.bojo.app
WYNIK=emulator; mkdir -p "$WYNIK"

ekran() { adb exec-out uiautomator dump /dev/tty 2>/dev/null; }
czekaj() { # <text> <name>
  for _ in $(seq 1 30); do
    if ekran | grep -q 'responding"'; then stuknij 'Wait'; fi
    if ekran | grep -q "$1"; then echo "✓ $2"; adb exec-out screencap -p > "$WYNIK/$2.png"; return 0; fi
    sleep 2
  done
  echo "✗ $2: nie widać „$1”"
  adb exec-out screencap -p > "$WYNIK/blad-$2.png"
  ekran | grep -oE '(text|content-desc)="[^"]+"' | head -40
  adb logcat -d | grep -E " E AndroidRuntime|Capacitor|chromium" | grep -v "uiautomator" | tail -60
  exit 1
}
stuknij() { # <text>
  local p
  p=$(ekran | grep -oE "(text|content-desc)=\"[^\"]*$1[^\"]*\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" | head -1 \
    | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr '[],' '   ')
  set -- $p
  adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2))
}

# A slow CI emulator reports its own home screen as hung, and that window covers the app.
adb shell settings put global hide_error_dialogs 1
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1
adb install -r "$1"
adb logcat -c
adb shell am start -W -n "$ID/.MainActivity"
czekaj 'Mam już konto' start
stuknij 'Zobacz mecze bez konta'
czekaj 'Szukaj' mecze
adb shell input keyevent KEYCODE_BACK
czekaj 'Mam już konto' wstecz
adb shell am start -W -a android.intent.action.VIEW -d 'https://bojo.pl/turnieje/' "$ID" >/dev/null
czekaj 'urniej' link-do-aplikacji

# Only crashes and our page's errors: Android's own services log "Uncaught" too.
if adb logcat -d | grep -E "FATAL EXCEPTION|(Capacitor|chromium).*Uncaught" ; then echo '✗ błędy w logu'; exit 1; fi
adb shell pidof "$ID" >/dev/null && echo '✓ aplikacja działa do końca'
