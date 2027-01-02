# Wydanie Bojo w App Store i Google Play

Wszystko, co wpisuje się w formularze sklepów, i kolejność kroków. Kod jest gotowy; czego nie da
się zrobić bez kont w sklepach, jest oznaczone. Jak działa sama aplikacja:
[mobile/README.md](../mobile/README.md). Dlaczego tak: [aplikacje-mobilne-plan.md](./aplikacje-mobilne-plan.md).

> Repo jest publiczne. Kluczy, haseł i hasła konta dla recenzenta nie wpisuje się tu ani na czacie.

## 1. Zanim zaczniesz: cztery decyzje

1. **Na kogo konta.** Konto prywatne jest szybsze, ale w App Store widać wtedy imię i nazwisko.
   Firmowe w obu sklepach wymaga numeru D-U-N-S.
2. **Administrator danych** w `frontend/src/lib/legal.ts`: konkretna osoba albo firma zamiast
   „zespół Bojo”. Sklepy sprawdzają, czy zgadza się z kontem.
3. **Wiek 16+.** Tak jest już w regulaminie i przy rejestracji (`LEGAL.minWiek`).
4. **Regulamin od 20 stycznia 2027.** Obecnych użytkowników trzeba uprzedzić co najmniej 14 dni
   wcześniej. Kto nie zdąży, przesuwa `LEGAL.zmianyOdDla`.

## 2. Kolejność

| # | Co | Gdzie | Koszt |
|---|---|---|---|
| 1 | Konto Apple Developer | developer.apple.com/programs | 99 USD rocznie |
| 2 | Konto Google Play Console | play.google.com/console | 25 USD raz |
| 3 | `bojo.pl` jako główna domena, `www` przekierowuje | Vercel → Settings → Domains | 0 |
| 4 | Logowanie Apple (§3) | Apple, Supabase, Vercel | 0 |
| 5 | Powiadomienia (§4) | Apple, Firebase, Supabase | 0 |
| 6 | Klucze do wydania (§5), potem Actions → „Aplikacja: wydanie do sklepów” | GitHub | 0 |
| 7 | Opisy, grafiki i ankiety (§6 i §7) | oba sklepy | 0 |
| 8 | **Google: test zamknięty**, 12 osób przez 14 dni bez przerwy (nowe konta prywatne) | Play Console | 0 |
| 9 | Wysłanie do recenzji | oba sklepy | 0 |

Weryfikacja tożsamości przy zakładaniu kont trwa zwykle kilka dni. Apple recenzuje
najczęściej w 1-3 dni, Google przy nowym koncie do 7 dni albo dłużej.

## 3. Logowanie przez Apple

Apple wymaga go na iPhonie, skoro jest logowanie Google. Przycisk jest w kodzie, ukryty flagą.

1. developer.apple.com → Identifiers → App ID `pl.bojo.app`: włącz *Sign in with Apple*,
   *Push Notifications* i *Associated Domains*.
2. Identifiers → Services ID, np. `pl.bojo.web`. Return URL:
   `https://<adres projektu Supabase>/auth/v1/callback`.
3. Keys → nowy klucz z *Sign in with Apple*. Plik `.p8` pobiera się **tylko raz**.
4. Supabase → Authentication → Providers → Apple: Services ID i sekret. Sekret robi się z pliku
   `.p8` generatorem z dokumentacji Supabase i **wygasa po 6 miesiącach**: wpisz termin w kalendarz,
   po nim logowanie Apple przestaje działać.
5. Vercel: `APPLE_CLIENT_ID` (Services ID), `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`
   (treść `.p8`). Dzięki nim usunięcie konta odpina też Apple, czego Apple wymaga.
6. Na końcu `NEXT_PUBLIC_APPLE_LOGOWANIE=true` na Vercelu **i** jako *variable* w GitHubie
   (Settings → Secrets and variables → Actions → Variables), potem nowy deploy strony.

Dla obu logowań: Supabase → Authentication → URL Configuration → Redirect URLs →
`pl.bojo.app://auth/callback` (i `pl.bojo.test://auth/callback` dla Bojo Test).

## 4. Powiadomienia

Kod jest wdrożony i milczy, dopóki nie ma kluczy.

1. Apple → Keys → klucz z *Apple Push Notifications service*.
2. Firebase → nowy projekt → aplikacja Android `pl.bojo.app` → `google-services.json`, oraz
   Ustawienia projektu → Konta usługi → nowy klucz prywatny (JSON).
3. Supabase → Edge Functions → Secrets: `APNS_KLUCZ` (treść `.p8`), `APNS_KEY_ID`, `APNS_TEAM_ID`,
   `FCM_KONTO_JSON`.
4. GitHub: *variable* `APLIKACJA_PUSH` = `1` (iPhone) i sekret `ANDROID_GOOGLE_SERVICES_JSON`.
5. Actions → „Wdróż funkcje brzegowe” → Run workflow.

## 5. Klucze do wydania

GitHub → Settings → Environments → nowe środowisko **`wydanie`**, a w nim sekrety:

| Sekret | Skąd |
|---|---|
| `APPLE_TEAM_ID` | developer.apple.com → Membership |
| `APPSTORE_KEY_ID`, `APPSTORE_ISSUER_ID`, `APPSTORE_KEY_P8` | App Store Connect → Users and Access → Integrations → klucz z rolą Admin |
| `ANDROID_KLUCZ_BASE64`, `ANDROID_KLUCZ_HASLO` | poniżej, robi się raz na komputerze |
| `ANDROID_GOOGLE_SERVICES_JSON` | §4, można dodać później |

```bash
keytool -genkeypair -v -keystore bojo.jks -alias bojo -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 bojo.jks   # wynik wklej do ANDROID_KLUCZ_BASE64
```

Plik `bojo.jks` i hasło zapisz w menedżerze haseł. Przy pierwszym wgraniu zostaw włączone
*Play App Signing*: zgubiony klucz da się wtedy wymienić.

**Wydanie:** Actions → „Aplikacja: wydanie do sklepów” → Run workflow (gałąź `master`).
iPhone sam trafia do TestFlight, plik dla Androida (`bojo-google-play`) wgrywa się w Play Console.
Najpierw trzeba założyć w App Store Connect aplikację z identyfikatorem `pl.bojo.app`.

**Po pierwszym wydaniu:** na Vercelu `APLIKACJA_APPLE_TEAM_ID` i `APLIKACJA_ANDROID_SHA256`
(odcisk z Play Console → App integrity), żeby linki bojo.pl otwierały aplikację. W
`frontend/public/aplikacja.json` wpisz adresy sklepów. To samo miejsce wymusza aktualizację,
gdy stara wersja przestanie pasować do bazy. Numer wersji zmienia się w
`mobile/android/app/build.gradle` i `mobile/ios/App/App.xcodeproj/project.pbxproj`.

**Nie sprawdzone do końca:** podpis i wysyłka, bo bez kont nie ma kluczy. Sama paczka sklepowa
dla Androida i wersja na iPhone'a budują się bez podpisu w CI.

## 6. Teksty i grafiki

| Pole | Treść |
|---|---|
| Nazwa (30 znaków) | `Bojo: zbierz ekipę na mecz` |
| Podtytuł Apple (30) | `Skład, terminy i rozliczenia` |
| Krótki opis Google (80) | `Zbierz skład na mecz, podziel drużyny i rozlicz boisko. Za darmo.` |
| Słowa kluczowe Apple (100) | `piłka,orlik,gierka,siatkówka,koszykówka,boisko,turniej,skład,drużyna,liga,hala` |
| Kategoria | Sport |
| Adres pomocy | `https://bojo.pl/faq` |
| Polityka prywatności | `https://bojo.pl/prywatnosc` |
| Usuwanie konta (Google) | `https://bojo.pl/usun-konto` |
| Zasady bezpieczeństwa i ochrony dzieci (Google) | `https://bojo.pl/bezpieczenstwo` |
| Cena | bezpłatna, bez zakupów w aplikacji, bez reklam |

Opis do obu sklepów:

```text
Wrzucasz termin i link na grupę, a ekipa dopisuje się sama. Widzisz, kto gra, kogo brakuje i kto jeszcze nie zapłacił.

Dla organizatora
• Mecz zakładasz w dwie minuty: sport, termin, boisko, liczba miejsc.
• Znajomi zapisują się z linku, także bez zakładania konta.
• Przy komplecie działa lista rezerwowa.
• Drużyny dzielisz w kilka sekund.
• Zaznaczasz, kto oddał za boisko.

Dla gracza
• Mapa boisk w całej Polsce i otwarte mecze w okolicy.
• Powiadomienie, gdy pojawi się mecz w Twoim sporcie.
• Rozmowa z ekipą przy meczu, zamiast szukania w wątku.

Dla ekip i turniejów
• Stała ekipa z terminami, rozmową i statystykami.
• Turnieje i ligi: grupy, drabinka, wyniki na żywo.
• Sparingi: znajdź drużynę do meczu.

Piłka nożna, siatkówka, koszykówka i inne sporty. Bojo jest bezpłatne.
```

**Grafiki są w [`mobile/sklep/`](../mobile/sklep/)**: `iphone-*` (1320×2868), `android-*`
(1080×2160), `google-ikona` i `google-baner`. Zmyślone osoby na lokalnej bazie. Ponownie:

```bash
./scripts/stos-bez-dockera.sh od-nowa --wszystkie-seedy
set -a && . /tmp/bojo-stos/env && set +a
psql -h 127.0.0.1 -p 54322 -U postgres -d bojo -f supabase/seed_nagranie_organizator.sql
cd mobile && npm run build
KONTO=<organizator z seeda> EKIPA=<id ekipy> TURNIEJ=<id turnieju> \
  Y_DRUZYNY=620 Y_ROZLICZENIE=560 Y_TURNIEJ=250 node scripts/materialy-sklep.mjs
```

## 7. Ankiety

### Prywatność: Apple „App Privacy” i Google „Data safety”

Śledzenie między aplikacjami: **nie**. Sprzedaż danych: **nie**. Przesyłanie szyfrowane: **tak**.
Można poprosić o usunięcie: **tak**. Wszystko poniżej jest powiązane z kontem; te same odpowiedzi
ma `mobile/ios/App/App/PrivacyInfo.xcprivacy` (pozycja z trzeciej kolumny).

| Dane | Po co | Apple | Wymagane? |
|---|---|---|---|
| E-mail | konto | Email Address | tak |
| Imię lub pseudonim | skład | Name | tak |
| Telefon | zapis, kontakt z kapitanem | Phone Number | nie |
| Identyfikator konta | konto | User ID | tak |
| Zdjęcia | profil, ekipa, galeria turnieju | Photos or Videos | nie |
| Komentarze, opisy, wyniki | działanie aplikacji | Other User Content | nie |
| Wiadomości prywatne | rozmowy | Emails or Text Messages | nie |
| Lokalizacja przybliżona | mecze w pobliżu | Coarse Location | nie |
| Identyfikator do powiadomień | powiadomienia | Device ID | nie |
| Wejścia na ekrany | statystyka | Product Interaction | tak |
| Błędy aplikacji | naprawa | Crash Data | tak |

Google pyta też o udostępnianie: treść wpisana do asystenta AI trafia do Anthropic, po osobnej
zgodzie w aplikacji. Dokładna lokalizacja: aplikacja o nią prosi, ale na telefonie służy tylko do
ustawienia mapy, więc w Google zaznacz obie (przybliżoną i dokładną), cel „działanie aplikacji”.

### Wiek

Treści użytkowników: **tak**. Wiadomości między użytkownikami: **tak**. Moderacja, zgłaszanie
i blokowanie: **tak**. Przemoc, seks, hazard, używki: **nie**. Dostęp do całego internetu:
**nie**. Asystent AI: **tak**. Google → grupa docelowa: **16-17 i 18+**, nie „dla dzieci”.

### Recenzent (App Review Information)

Załóż zwykłe konto, np. `recenzent@…`, zapisz je do jednej ekipy i dwóch meczów, napisz parę
wiadomości. Hasło wpisz tylko w formularzu sklepu. Nie może wymagać kodu SMS.

```text
Bojo helps amateur players organise real-life football, volleyball and basketball games in Poland. The interface is in Polish.

Without an account: tap "Zobacz mecze bez konta" to browse public games and venues.
With the test account: tap "Mam już konto" and sign in with e-mail and password.

User-generated content (Guideline 1.2)
- Report: flag icon or "Zgłoś" next to every comment, message, photo, profile, team and game.
- Block: "Zgłoś albo zablokuj" on a player's profile, the report window, or the private chat menu. Blocked people: Profile.
- Offensive words are rejected on the server. Reports go to a moderation queue and are handled within 24 hours.
- Rules are accepted at sign-up: https://bojo.pl/bezpieczenstwo

Account deletion (5.1.1): Profile > "Usuń konto".
AI assistant (5.1.2): asks for consent before the first message is sent to Anthropic.
Payments: the app only records who paid for the real-world pitch. Nothing is sold in the app.

Native features: push notifications, system share sheet, calendar, location, links opening in the app, offline start.
```

Przed wysłaniem sprawdź, czy powiadomienia naprawdę działają na telefonie: bez nich skreśl je
z notatki. „Within 24 hours” to obietnica: ktoś z zespołu musi zaglądać do `/admin/zgloszenia`.

## 8. Gdy odrzucą

Częste i do poprawienia; odpowiada się w App Store Connect. Najbardziej prawdopodobny powód to
4.2 („strona w opakowaniu”): w odpowiedzi wymień funkcje natywne z notatki. Drugi to brak konta
testowego albo konto, które prosi o kod SMS.
