# Bojo na Androida i iPhone'a

Aplikacja ma te same ekrany co bojo.pl: bierze je prosto z `frontend/src`, więc zmiana na stronie
trafia do aplikacji przy następnym wydaniu, bez pisania jej drugi raz. Plan i koszty:
[docs/aplikacje-mobilne-plan.md](../docs/aplikacje-mobilne-plan.md).

**Do sklepów nic nie poszło.** To gotowa podstawa na dzień, w którym zapadnie decyzja.

## Wgranie na własny telefon (bez kont w sklepach)

Pliki robi GitHub: Actions → **„Aplikacja (Android)”** albo **„Aplikacja (iPhone)”** → ostatni
zielony przebieg → *Artifacts* na dole strony. Trzeba być zalogowanym na GitHubie. Pobiera się ZIP, w środku jest plik.

> Ta wersja łączy się z **prawdziwą bazą bojo.pl**. Mecz założony w aplikacji zobaczą inni.

**Android:** otwórz `bojo-android.apk` na telefonie i zgódź się na instalację z tego źródła.

**iPhone bez Maca:** na komputerze z Windows zainstaluj Sideloadly (program spoza Apple), podłącz
iPhone'a kablem, przeciągnij `bojo-iphone.ipa` i podaj Apple ID. Lepiej założyć do tego osobne,
bo hasło wpisujesz w cudzy program. Potem na iPhonie:
Ustawienia → Ogólne → VPN i zarządzanie urządzeniem → zaufaj, oraz
Ustawienia → Prywatność i ochrona → Tryb dewelopera → włącz.

**iPhone z Makiem:** `npm ci` w `frontend/` i w `mobile/`, potem w `mobile/`:
`node scripts/wartosci-publiczne.mjs && npm run sync && npx cap open ios`. W Xcode: App → Signing →
wybierz swoje Apple ID (Team), podłącz telefon, ▶.

Na darmowym Apple ID aplikacja działa **7 dni**, potem wgrywasz ją jeszcze raz.

### Czego w tej wersji nie sprawdzisz

| Co | Dlaczego | Co odblokowuje |
|---|---|---|
| Powiadomienia | wymagają kluczy Apple i Google | konta w sklepach, niżej |
| Link z WhatsAppa otwiera aplikację | wymaga kont i zmiany domeny | konta w sklepach, niżej |
| Logowanie Google | Supabase nie zna adresu powrotu | jedno kliknięcie, niżej |
| Asystent, szukanie adresu, licznik wejść | strona musi wpuszczać aplikację | merge tej gałęzi do mastera |

**Logowanie Google:** Supabase → Authentication → URL Configuration → Redirect URLs → dodaj
`pl.bojo.app://auth/callback`. Logowanie mailem i hasłem działa bez tego.

## Co zrobić, gdy zapadnie decyzja

1. **Konta:** Apple Developer (99 USD rocznie) i Google Play (25 USD raz). Identyfikator aplikacji to
   `pl.bojo.app` i po pierwszym wydaniu nie da się go zmienić.
2. **Domena:** Vercel → Settings → Domains → `bojo.pl` jako główna, `www` ma na nią przekierowywać.
   Dziś jest odwrotnie, a telefon nie sprawdza linków przez przekierowanie.
3. **Linki:** na Vercelu zmienne `APLIKACJA_APPLE_TEAM_ID` i `APLIKACJA_ANDROID_SHA256` (odciski
   z Play Console, po przecinku). Strona sama zacznie wystawiać oba pliki `/.well-known/`.
4. **Push:**
   - `do-wdrozenia/push_urzadzenia.sql` → nowa migracja z kolejnym numerem,
   - `do-wdrozenia/pushNatywny.ts` → do `supabase/functions/send-push/` i wywołanie
     `wyslijNaTelefony()` obok wysyłki do przeglądarek. Uwaga: dzisiejsza funkcja kończy się
     wcześniej, gdy konto nie ma żadnej przeglądarki, więc telefony trzeba odczytać przed tym miejscem,
   - klucz APNs (Apple) i konto serwisowe Firebase (Google) jako sekrety funkcji w Supabase,
   - `google-services.json` do `android/app/` i budowanie z `NEXT_PUBLIC_PUSH_NATYWNY=1`.
     Bez tego pliku włączony push wywraca aplikację na Androidzie.
5. **Wymagania sklepów**, których jeszcze NIE MA: logowanie przez Apple, zgłaszanie i blokowanie
   w każdym miejscu z treścią użytkowników, kolejka zgłoszeń w adminie, zgoda na AI, publiczna strona
   usuwania konta (plan, rozdział o wymaganiach). Bez nich Apple odrzuci pierwszą recenzję.

Repo jest publiczne: kluczy, haseł i plików do podpisywania nie wolno tu commitować.

## Praca nad aplikacją

Node 24 (wymaga go Capacitor) i zależności w `frontend/` oraz `mobile/` (`npm ci` w obu).

```bash
npm run dev          # w przeglądarce
npm run typecheck && npm test && npm run build
npm run sync         # przebuduj ekrany i włóż do projektów natywnych
../scripts/stos-bez-dockera.sh && node testy/przejscie.mjs   # przejście po ekranach (baza lokalna)
node scripts/ikony.mjs && npx capacitor-assets generate --ios --android   # po zmianie logo
```

| Gdzie | Co |
|---|---|
| `vite.config.ts` | podmienia moduły strony na natywne i `window.location.origin` na bojo.pl |
| `src/trasy.ts` | które ekrany są w aplikacji; reszta otwiera się w przeglądarce |
| `src/next/` | zamienniki `next/link`, `next/navigation` i reszty |
| `src/podmiany/` | logowanie przez przeglądarkę systemową, push, brak service workera |
| `src/natywne.ts` | udostępnianie, schowek, lokalizacja, pliki, przycisk wstecz, linki |
| `android/`, `ios/` | projekty natywne, edytowane ręcznie (uprawnienia, linki, podpis) |

Ekran w `frontend/src` nie powinien pytać „czy jestem w aplikacji”. Różnicę chowaj w podmianie.
Lista adresów otwieranych w aplikacji żyje w dwóch miejscach (`frontend/src/lib/linkiAplikacji.ts`
i `AndroidManifest.xml`), zgodności pilnuje `linkiAplikacji.test.ts`.
