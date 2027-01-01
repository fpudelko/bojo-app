# Bojo na Androida i iOS: plan

> **Status (2027-01-01): podstawa techniczna zbudowana w [`mobile/`](../mobile/README.md), do sklepów
> nic nie poszło.** Gotowe: ekrany w paczce, projekty Android i iOS, pliki instalacyjne z CI do prób
> na własnym telefonie, szkic pusha. Nie ma: wymagań sklepów z §6 i logowania Apple.
> Decyzje czekające na właściciela: §8.
> Wymagania sklepów sprawdzone tego dnia; źródła i to, czego nie dało się potwierdzić: §9.

## 1. Rekomendacja

**Capacitor, z ekranami zapakowanymi w aplikację. Jeden kod dla strony, Androida i iPhone'a.**

Capacitor to natywna aplikacja, która wyświetla nasze obecne ekrany i daje im dostęp do
funkcji telefonu: powiadomień, logowania Apple i Google, systemowego udostępniania.

| Droga | Plusy | Minusy | Ocena |
|---|---|---|---|
| **A. Capacitor, ekrany w paczce** | jeden kod, oba sklepy, aplikacja wstaje bez sieci | osobny build ekranów; poprawka w aplikacji czeka na wydanie | **wybieramy** |
| B. Capacitor ładujący `bojo.pl` | najmniej pracy, każdy deploy widać od razu | twórcy Capacitora piszą przy tej opcji wprost „not intended for use in production”; najwyższe ryzyko odrzucenia przez Apple (4.2, „repackaged website”); bez sieci biały ekran | tylko do prób na własnych telefonach |
| C. TWA (PWA w Google Play) | bardzo mało pracy | tylko Android, iPhone i tak wymaga innej drogi | nie |
| D. React Native albo Flutter | najbardziej „natywne” odczucie | od nowa 100 tras i druga wersja każdej zmiany na zawsze | nie |

**Dlaczego A jest wykonalne akurat tutaj.** Ekrany aplikacji są komponentami klienckimi, które
rozmawiają z Supabase bezpośrednio. Strony serwerowe (np. `wydarzenia/[id]/page.tsx`) są
cienką owijką na metadane dla Google i podgląd linku, zbędną w aplikacji.

**Stare repozytoria nie pomogą.** `bojo_flutter` (2023) to kilka ekranów z identyfikatorem
`com.example.bojo_flutter`, `bojo-fe` (2022) to niezmieniony szablon React Native.

**Po co w ogóle aplikacja, skoro jest PWA.** Trzy powody: push na iPhonie bez „Dodaj do ekranu
głównego”, obecność w sklepie (ludzie tam szukają) i linki otwierane od razu w aplikacji.
**Aplikacja nie zastępuje strony:** gracz z linku dalej zapisuje się w przeglądarce bez
instalowania czegokolwiek. To główna droga wzrostu i nie wolno jej zasłonić.

## 2. Co już mamy, a czego brakuje

| Obszar | Stan w kodzie | Do zrobienia |
|---|---|---|
| Ekrany mobilne, bezpieczne marginesy, dolna nawigacja | jest | przejrzeć na urządzeniach |
| Push | web-push (`push_subscriptions`, `send-push`) | **nie działa w aplikacji natywnej**, potrzebny drugi kanał (§4.2) |
| Logowanie Google | przekierowanie w przeglądarce | Google blokuje je w oknie aplikacji, potrzebne natywne (§4.3) |
| Logowanie Apple | brak | potrzebne na iOS (§4.3) |
| Usuwanie konta w aplikacji | jest, `delete_account()` | zdjęcie profilowe zostaje w Storage; brak publicznej strony o usuwaniu konta |
| Blokowanie i zgłaszanie ludzi | tylko w rozmowie prywatnej | brak przy komentarzach meczu, tablicy ekipy, profilu i zdjęciach |
| Obsługa zgłoszeń | tabela `user_reports` | **żaden ekran admina jej nie pokazuje**, więc zgłoszeń nikt nie widzi |
| Filtr treści | brak | Apple wymaga metody filtrowania |
| Administrator danych | „zespół Bojo”, adres na Gmailu | potrzebna konkretna osoba albo firma |
| Minimalny wiek | nie ma go w regulaminie | decyzja (§8) |
| Płatności | rozliczenia między graczami za prawdziwy mecz | prowizja sklepów nie dotyczy (§6.4) |

**Trzy pozycje (obsługa zgłoszeń, administrator danych, zdjęcie po usunięciu konta) warto
naprawić niezależnie od aplikacji**, bo dotyczą też strony.

## 3. Co trzeba założyć i kupić

| Co | Koszt | Uwagi |
|---|---|---|
| Apple Developer Program | 99 USD rocznie | weryfikacja tożsamości |
| Google Play Console | 25 USD jednorazowo | weryfikacja tożsamości |
| Firebase (powiadomienia) | 0 zł | FCM jest bezpłatne |
| Budowanie iOS bez Maca | 0 zł | repo jest publiczne, więc standardowe maszyny macOS w GitHub Actions są bezpłatne |
| Telefony do testów | własne | **minimum jeden prawdziwy iPhone i jeden Android**; push i logowania nie da się uczciwie sprawdzić na symulatorze |

Mac nie jest konieczny, ale skraca szukanie błędów widocznych tylko na iPhonie.

### Konto prywatne czy firmowe

| | Prywatne | Firmowe |
|---|---|---|
| Wydawca w App Store | **imię i nazwisko właściciela konta** | nazwa firmy |
| Wymagania | dowód tożsamości | podmiot prawny i numer D-U-N-S; Apple nie przyjmuje samej nazwy handlowej |
| Google Play | **zamknięty test: minimum 12 osób przez 14 dni bez przerwy** | wymóg dotyczy kont prywatnych |

Nie ma firmy, więc start z **konta prywatnego**. Aplikację da się później przenieść na konto
firmowe. Jednoosobowa działalność może nie zostać uznana przez Apple za organizację; zapytać
Apple, zanim ktoś założy firmę tylko po to.

W Unii Apple wymaga deklaracji, czy jesteśmy „przedsiębiorcą” (DSA). Jeśli tak, na stronie
aplikacji widać adres, telefon i e-mail. Darmowa aplikacja bez przychodu może nim nie być, ale
ocena należy do nas; przy Premium albo prowizji od rezerwacji odpowiedź się zmieni.

## 4. Praca techniczna

### 4.1 Ekrany w paczce

Katalog `mobile/` (osobny `package.json`, konfiguracja Capacitora, projekty `android/`
i `ios/`) oraz build, który bierze komponenty z `frontend/src`.

- **`output: 'export'` z Next.js nie wystarczy.** Wymaga listy wszystkich adresów przy buildzie,
  a mecze i boiska są nieskończone. Zamiast tego mały build Vite z własnym routerem i podmianą
  `next/link`, `next/navigation` i `next/dynamic` na cienkie odpowiedniki. Komponentów nie
  kopiujemy.
- **W aplikacji:** moje gry, szukanie, mapa, mecz, kreator, ekipy, rozmowy, sparingi, turnieje,
  profil, logowanie, strona obiektu.
- **Poza aplikacją (otwierane w przeglądarce):** landing, strony SEO, FAQ, admin, makiety,
  TV, widget, panel obiektu, plakat i raport do druku.
- Wersje startowe: Capacitor 9, iOS od 16, Android od 8.0 (API 26).

Pułapki, które wyszły z przeglądu kodu:

1. **`window.location.origin`** występuje w 35 miejscach. W aplikacji zwraca adres lokalny, więc
   link wysłany na WhatsAppa byłby martwy. Jedna funkcja `adresPubliczny()` i test pilnujący.
2. **`fetch('/api/…')`** (geokodowanie, asystent, media turnieju, licznik wejść) potrzebuje
   pełnego adresu i zgody CORS dla dwóch originów aplikacji.
3. **Sesja w `localStorage`** może zostać wyczyszczona przez iOS, a wtedy użytkownik wylogowuje
   się „sam”. Klient Supabase dostaje w aplikacji trwały magazyn.
4. **Pobieranie plików przez `a.download` i `window.print()`** nie zadziała: `.ics`, CSV, PDF.
   Zastępuje je systemowe okno udostępniania.
5. **Klucz Mapbox**: jeśli ma ograniczenie do domeny, mapa w aplikacji będzie pusta. Kafelki
   z `tile.openstreetmap.org` (obecny zapas) nie są przeznaczone do takiego użycia.
6. **Service worker i zachęta instalacji PWA** mają być w aplikacji wyłączone.
7. **Przycisk „wstecz” Androida** podpiąć pod `lib/historia.tsx`, inaczej zamknie aplikację.
8. **Stare wersje żyją miesiącami.** Migracja usuwająca kolumnę zepsuje aplikację sprzed dwóch
   miesięcy. Potrzebna minimalna wersja trzymana w bazie i ekran „Zaktualizuj Bojo”. **To musi być
   w pierwszym wydaniu**, potem jest za późno.

### 4.2 Powiadomienia

Jeden dostawca dla obu systemów: Firebase Cloud Messaging (na iPhonie przekazuje do APNs).

- Nowa tabela `push_urzadzenia` (`user_id`, `token`, `system`, `wersja`, `last_ok_at`), RLS jak
  w `push_subscriptions`. Osobna, bo token FCM nie ma kluczy `p256dh` i `auth`.
- `send-push` wysyła do obu kanałów; adres kliknięcia liczy ta sama `adresPowiadomienia()`.
- **Mail z migracji `169`** idzie, gdy ktoś nie ma `push_subscriptions`. Warunek musi objąć nową
  tabelę, inaczej użytkownik aplikacji dostanie push i maila.
- **Podwójne powiadomienie:** kto ma PWA i aplikację, dostałby dwa. Przy aktywnym urządzeniu
  natywnym pomijamy subskrypcje web z telefonu, zostawiamy te z komputera.
- O zgodę pytamy po zapisaniu się na mecz, nie przy starcie. iPhone pyta tylko raz.
- Aplikacja musi działać bez zgody na push (Apple 4.5.4).
- Wylogowanie usuwa token.

### 4.3 Logowanie

- **Google:** natywne okno, a potem `signInWithIdToken()` w Supabase. Potrzebne osobne
  identyfikatory klienta dla Androida i iOS.
- **Apple:** obowiązkowe w praktyce, bo mamy Google (wytyczna 4.8 wymaga równoważnej opcji
  prywatnej). Dodać też na stronie, inaczej ktoś z iPhone'a nie wejdzie na komputerze.
- **Ukryty e-mail Apple** (`…@privaterelay.appleid.com`): bez zgłoszenia naszej domeny nadawczej
  u Apple maile nie dojdą. Może też powstać drugie konto osoby, która miała już Google.
- **Usunięcie konta** unieważnia również token Apple.
- Link z maila i reset hasła mają wrócić do aplikacji (§4.4).

### 4.4 Linki otwierane w aplikacji

- Pliki `/.well-known/apple-app-site-association` i `/.well-known/assetlinks.json`. **Nie mogą być
  za przekierowaniem, a `bojo.pl` odpowiada dziś 308 na `www.bojo.pl`.** Linki, które Bojo
  rozsyła, są na `bojo.pl`, więc dopóki na Vercelu domeną główną jest `www`, otwierają się
  w przeglądarce. Do zmiany przed premierą: Vercel → Settings → Domains → `bojo.pl` jako główna,
  `www` przekierowuje na nią (zgadza się to też z domeną kanoniczną w kodzie).
- Ścieżki: `/wydarzenia/*`, `/grupy/*`, `/g/*`, `/d/*`, `/k/*`, `/t/*`, `/o/*`, `/sparingi/*`,
  `/turnieje/*`, `/boisko/*`, `/rozmowy/*`, `/gracz/*`, `/auth/*`.
- Link kliknięty w Messengerze może dalej otworzyć się w jego przeglądarce.

### 4.5 Budowanie i wydawanie

- Workflow `aplikacje.yml` uruchamiany ręcznie: buduje, podpisuje, wysyła do TestFlight i do
  testu wewnętrznego Google Play.
- Klucze podpisu wyłącznie w sekretach Actions. **Repo jest publiczne**, więc workflow z sekretami
  nie może ruszać z cudzego PR-a. Kopia kluczy u właściciela.
- Identyfikator, np. `pl.bojo.app`. **Po publikacji nie da się go zmienić.**
- Zwykłe CI sprawdza przy każdym PR, czy build ekranów do aplikacji przechodzi. Bez tego pierwsza
  zmiana na stronie po cichu go zepsuje.
- Apple: od kwietnia 2027 wymagane SDK iOS 27, więc od razu budujemy na nim. Google: cel minimum
  Android 16 (API 36), co roku wyżej.

## 5. Kolejność i bramki

| Etap | Co powstaje | Kiedy idziemy dalej |
|---|---|---|
| **0. Formalności** | konta Apple i Google, administrator danych, decyzje z §8 | konta zweryfikowane |
| **1. Próba** | powłoka Capacitor, push, logowanie Google i Apple, jeden ekran w paczce (mecz) | push dochodzi na zablokowany iPhone i Android, logowanie działa, ekran meczu działa z paczki |
| **2. Zgodność** | zgłaszanie i blokowanie wszędzie, kolejka w adminie, filtr, strona usuwania konta, regulamin, polityka | zgłoszenie z telefonu widać w panelu admina |
| **3. Komplet ekranów** | pozostałe ekrany, linki, pliki, „wstecz”, brak sieci, wymuszona aktualizacja | pełne przejście organizatora i gracza na obu telefonach |
| **4. Test zamknięty** | TestFlight i zamknięty test Google, **minimum 12 osób, lepiej 20** | 14 dni bez spadku poniżej 12, brak błędów blokujących |
| **5. Publikacja** | opisy, zrzuty, formularze, wniosek o produkcję | obie aplikacje w sklepach |
| **6. Po premierze** | baner „Otwórz w aplikacji”, pomiar, widżet „Najbliższy mecz” | liczby z §7 |

**Etap 1 rozstrzyga o całości.** Jeśli ekrany w paczce okażą się zbyt kosztowne w utrzymaniu,
wracamy do decyzji z §1, zanim powstanie reszta. Powłoka, push i logowanie przydadzą się tak czy
inaczej.

**Terminu nie wyznacza kod, tylko to, czego nie przyspieszymy:** weryfikacja kont, 14 dni testu
zamkniętego i recenzje w sklepach. **Konta i listę testerów zacząć od razu**, równolegle z etapem 1.
Etap 2 nie zależy od aplikacji i też może iść równolegle.

## 6. Wymagania sklepów

### 6.1 Treści użytkowników (Apple 1.2)

Apple wymaga czterech rzeczy: filtra treści, zgłaszania z reakcją na czas, blokowania
i widocznego kontaktu. U nas: „Zgłoś” i „Zablokuj” przy komentarzu, wpisie na tablicy, zdjęciu,
profilu i meczu; prosta lista zakazanych słów po stronie bazy; kolejka w `/admin/moderacja`
z powiadomieniem dla admina; akceptacja zasad przy rejestracji.

### 6.2 Dane i konto

- Polityka prywatności z nazwanym administratorem, dostępna też wewnątrz aplikacji.
- Usuwanie konta w aplikacji (jest) i publiczna strona opisująca je bez logowania (Google).
- Formularze prywatności w obu sklepach: e-mail, imię, telefon, zdjęcie, lokalizacja,
  wiadomości, statystyki, identyfikator urządzenia. Muszą zgadzać się z kodem.
- **Asystent AI** wysyła treść do Anthropic. Apple (5.1.2) wymaga jasnej informacji o zewnętrznej
  AI i zgody, więc potrzebny jest ekran zgody przed pierwszą wiadomością, nie tylko zapis
  w polityce.
- Uprawnienia: lokalizacja tylko podczas używania, aparat i zdjęcia dopiero przy dodawaniu zdjęcia.

### 6.3 Dzieci i wiek

Google wymaga od aplikacji społecznościowych publicznych zasad ochrony dzieci i osoby
kontaktowej. Kategorię wybieramy „Sport”, ale zasady publikujemy mimo to, bo mamy wiadomości
prywatne między obcymi. Wieku dotyczy decyzja w §8.

### 6.4 Pieniądze

Składka za boisko i rezerwacja obiektu to usługi poza aplikacją, więc zakupy Apple i Google nie
są potrzebne. **Płatne Premium dla organizatorów będzie usługą cyfrową** i co do zasady podlega
prowizji sklepów. Uwzględnić przy cenie.

### 6.5 Żeby recenzja przeszła

- Konto testowe z ekipą, meczami i wiadomościami, bez kodu SMS po drodze.
- Notatka dla recenzenta: co aplikacja daje ponad stronę (push, logowanie, linki, kalendarz,
  działanie bez sieci).
- W aplikacji na iOS żadnych wzmianek o Androidzie ani zachęt „dodaj do ekranu głównego”.
- Przeglądanie publicznych meczów bez logowania (Apple 5.1.1).
- Odrzucenie za pierwszym razem jest częste i nie przekreśla aplikacji; odpowiada się na nie
  w App Store Connect.

### 6.6 Materiały

Nazwa (do 30 znaków, np. „Bojo: zbierz ekipę na mecz”), krótki i długi opis, ikona 1024 px,
grafika 1024×500 dla Google, zrzuty z telefonu, adres wsparcia. Wcześniej sprawdzić, czy nazwa
„Bojo” jest wolna w obu sklepach i w bazie znaków towarowych.

## 7. Po czym poznamy, że warto

- odsetek kont z działającym pushem, osobno iPhone i Android, przed premierą i po niej,
- ilu organizatorów wraca w ciągu 4 tygodni: aplikacja wobec strony,
- jaki odsetek zapisów z linku dalej kończy się na stronie (**nie może spaść**),
- awarie na wersję, w istniejącym `/admin/bledy` z dopisaną wersją aplikacji.

Linię bazową dla pierwszego punktu zapisać **przed** publikacją.

## 8. Do decyzji właściciela

| # | Pytanie | Rekomendacja |
|---|---|---|
| M-1 | Na kogo konta i kto jest administratorem danych? | jedna osoba z zespołu, konto prywatne; jej nazwisko będzie widoczne w App Store |
| M-2 | Oba systemy naraz czy po kolei? | wspólna budowa; publikacja niezależnie, każdy gdy gotowy |
| M-3 | Minimalny wiek? | **16 lat**: w Polsce od tego wieku można samemu zgodzić się na przetwarzanie danych w usługach online, a mamy wiadomości od obcych |
| M-4 | Identyfikator `pl.bojo.app`? | tak |
| M-5 | Kto jest w dwunastce testerów? | 20 osób z istniejących ekip, z telefonem na Androidzie |
| M-6 | Turnieje w pierwszej wersji? | tak dla gracza i kapitana; panel organizatora może na start otwierać się w przeglądarce |
| M-7 | Czy robić to teraz? | formalności i etap 2 tak; budowa nie może zatrzymać pozyskiwania organizatorów, czyli priorytetu ze `strategia.md` §0 |

## 9. Źródła i niepewności

Przeczytane u źródła:
[wytyczne App Store](https://developer.apple.com/app-store/review/guidelines/),
[zapisy do Apple Developer](https://developer.apple.com/programs/enroll/),
[DSA w App Store Connect](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements),
[docelowy poziom API Androida](https://developer.android.com/google/play/requirements/target-sdk),
deklaracje konfiguracji w paczkach `@capacitor/cli`, `ios` i `android` 9.2.1.

Znane z wyników wyszukiwania, bez otwarcia strony:
[12 testerów i 14 dni](https://support.google.com/googleplay/android-developer/answer/14151465),
[ochrona dzieci](https://support.google.com/googleplay/android-developer/answer/14747720),
[wymagania SDK Apple na 2027](https://developer.apple.com/news/upcoming-requirements/),
[blokada logowania Google w oknie aplikacji](https://developers.googleblog.com/2021/06/upcoming-security-changes-to-googles-oauth-2.0-authorization-endpoint.html).

**Do potwierdzenia przed etapem, którego dotyczą** (z wiedzy ogólnej, nie sprawdzone dziś):
opłata 25 USD w Google Play, publiczna strona usuwania konta, limity nazw i grafik, unieważnianie
tokenu Apple, warunki bezpłatnych maszyn macOS, zasady kafelków OpenStreetMap. Ryzyko odrzucenia
wariantu B opiera się na brzmieniu wytycznej 4.2 i relacjach z forów, nie na stanowisku Apple.
Progi wieku i status przedsiębiorcy warto potwierdzić z prawnikiem.
