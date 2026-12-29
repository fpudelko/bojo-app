# SMS w Bojo: kod potwierdzający numer i wiadomości do gości

> **Status (2026-12-28): kod potwierdzający numer (`236`) WŁĄCZONY dla wszystkich**, po
> udanej próbie na prawdziwym numerze. SMS-y o meczu do gości (`224`) zbudowane, WYŁĄCZONE.
> Bramka: SzybkiSMS (dawniej GSMService) przez API, konto prywatne. SMSAPI odpadło:
> przyjmuje tylko firmy i jest droższe. Telefon z kartą SIM (Brama SMS, SMSGate)
> odrzucony jako kanał produkcyjny: jeden telefon to jeden punkt awarii, a operator może
> zablokować kartę.

---

## 0. Kod potwierdzający numer (`236`)

Decyzja właściciela (2026-12-28): na mecz z wymaganym numerem wchodzi się z numerem
**potwierdzonym kodem z SMS-a, jednorazowo** dla konta albo gościa.

| | |
|---|---|
| Kogo pytamy | gracza, który zapisuje siebie, i gościa zapisującego się bez konta. Nie organizatora i nie osobę dopisaną przez kogoś |
| Ile razy | konto: raz na numer, zmiana numeru wymaga nowego kodu. Gość: raz na urządzeniu; gaśnie po roku bez zapisu |
| Kod | 6 cyfr, 10 minut, 5 prób; nowy najwcześniej po minucie |
| Limity | 3 kody na numer i 5 na konto na dobę, 10 na godzinę z jednego adresu IP, `limit_kodow_dzienny` (40) na całe Bojo, wspólny `limit_miesieczny` |
| Awaria bramki | zapis przechodzi, organizator widzi „niepotwierdzony”. Wyczerpany limit całego Bojo działa tak samo i zgłasza się w `/admin`. Limit na numer NIE otwiera zapisów |
| Numery zagraniczne | odmowa z prośbą, żeby dopisał organizator. Administratorzy dostają powiadomienie z krajem (`240`). Kraje dokładamy, gdy pojawi się taki gracz: Niemcy 0,45 zł, Ukraina 0,70 zł za SMS (2026-12-29); wtedy z osobnym limitem |

**Sparingi (`241`):** kod potwierdzają obaj kapitanowie, także organizator, bo nie ma nikogo,
kto by go dopisał. `wyslij_kod_kapitana()` działa bez meczu i tylko dla konta; rdzeń, limity
i potwierdzenie są wspólne z meczem, więc kto potwierdził numer raz, nie robi tego ponownie.

**Słaby punkt, świadomie:** kto wyczerpie dzienny limit Bojo, ten wyłączy kody wszystkim do
końca doby. Zamknięcie zapisów na wszystkie mecze byłoby gorsze.

---

## 1. SMS do gościa: po co i dla kogo

Gracz z kontem ma dzwonek, push i maila. Gość z adresem ma maila (`133`, `137`).
**Gość bez adresu nie ma nic**, a tak wygląda praktycznie każdy dopisany ręcznie przez
organizatora: 29 z 29 takich wpisów z 60 dni nie miało e-maila (pomiar z migracji `168`).
To on przyjedzie na odwołany mecz.

| SMS wychodzi, gdy | SMS nie wychodzi, gdy |
|---|---|
| mecz odwołany | zapis, akceptacja (mail) |
| zmieniła się data, godzina albo miejsce | zmienił się tylko koszt |
| odwołany mecz wraca | „jutro grasz” (decyzja D-3) |
| zwolniło się miejsce z rezerwy | cokolwiek marketingowego, „załóż konto” |

Odbiorca: `is_guest`, `claimed_at IS NULL`, ma `guest_phone` **i zgodę na SMS**,
mecz jeszcze się nie zaczął. Konta z numerem w profilu są poza zakresem (§7).

---

## 2. Decyzje właściciela

| | Pytanie | Rekomendacja |
|---|---|---|
| **D-1** | Czy organizator może wpisać numer osoby, którą dopisuje? | **Tak, z oświadczeniem „ta osoba wie i zgadza się na SMS o tym meczu”.** Bez tego kanał omija grupę, dla której powstaje. Pierwszy SMS mówi, skąd mamy numer, i ma link do wyłączenia. |
| **D-2** | SMS także do gościa, który ma e-mail? | **Tylko gdy do meczu zostało mniej niż 48 h.** Wcześniej mail wystarcza. Gość bez e-maila dostaje SMS zawsze. |
| **D-3** | „Jutro grasz” SMS-em? | **Na razie nie.** To najliczniejszy powód, czyli główny koszt. Wrócić po miesiącu danych. |
| **D-4** | Kto płaci? | **Bojo, z twardym limitem miesięcznym** (na start 200 części SMS). Płatny dodatek dopiero, gdy organizatorzy o to poproszą. |

---

## 3. Koszt

Według serwisów porównawczych SMSAPI na przedpłatę kosztuje **0,17 zł netto** za część
przy doładowaniu od 49 zł, bez abonamentu. Oficjalnego cennika nie udało się
potwierdzić, więc stawkę trzeba sprawdzić przy zakładaniu konta. Wcześniejsze
0,06–0,09 zł w [strategia.md](./strategia.md) było zaniżone.

| Części SMS miesięcznie | Koszt netto |
|---|---|
| 50 | 8,50 zł |
| 200 (limit startowy) | 34 zł |
| 1000 | 170 zł |

Treść bez polskich znaków mieści 160 znaków w jednej części; jedna litera „ł” zmniejsza
to do 70. Dlatego treść jest zawsze przepisywana na ASCII i cięta do jednej części.

---

## 4. Jak to działa

Wzorzec ten sam co przy poczcie (`133`): baza decyduje,
funkcja brzegowa wysyła, brak konfiguracji znaczy cisza, a błąd kanału nigdy nie wywraca
odwołania meczu. **Różnica: między bazą a wysyłką stoi kolejka.**

```
UPDATE events / oferta z rezerwy
  → wyzwalacz dopisuje wiersz do `sms_kolejka`
  → pg_cron co minutę: zamknij nieaktualne, sprawdź limity, wyślij
  → funkcja brzegowa `wyslij-sms` → SMSAPI
  → wynik i liczba części wracają do `sms_kolejka`
```

**Po co kolejka.** Poczta blokuje powtórkę kluczem (wpis, powód, dzień). Gdy organizator
poprawi godzinę dwa razy jednego dnia, gość dostaje tylko PIERWSZĄ, nieaktualną wersję.
W SMS-ie to byłby wyjazd na złą godzinę. Dlatego:

- zmiana i odwołanie czekają **3 minuty**, a kolejna zmiana w tym czasie nadpisuje poprzednią,
- treść powstaje przy wysyłce, ze stanu aktualnego,
- odwołanie cofnięte przed wysyłką po prostu znika; cofnięte po wysyłce daje SMS „mecz jednak się odbędzie”,
- oferta z rezerwy idzie od razu, bo zegar oferty już biegnie,
- w godzinach 22:00–7:00 czeka do 7:00, chyba że mecz zaczyna się przed 12:00.

### Schemat (migracja `224`, tylko dokłada)

| Obiekt | Treść |
|---|---|
| `event_participants.sms_zgoda_at` | kiedy wyrażono zgodę; NULL = nie wysyłamy. Numery zebrane przez `require_phone` (`198`) **nie mają zgody**, bo tam obiecaliśmy, że numer zobaczy tylko organizator |
| `event_participants.sms_zgoda_od` | `gosc` albo `organizator` |
| `konfiguracja_sms` | `tryb`, `url`, `sekret`, `numery_testowe`, `limit_miesieczny`; RLS bez polityk |
| `sms_kolejka` | wpis, mecz, powód, `wyslij_po`, status, części, id u dostawcy, błąd; RLS bez polityk |
| `sms_wypisani` | skrót numeru, na który nie wolno wysyłać; działa dla wszystkich meczów |
| `ustaw_telefon_goscia(token, numer)` | bliźniak `ustaw_email_goscia()` (`168`): tylko gdy numeru jeszcze nie ma |
| `wypisz_z_sms(token)` | przycisk na stronie wpisu |

Nowe kolumny nie dostają `GRANT SELECT` (wzorzec `127`), a `rls.sql` dostaje asercję,
że `anon` ani obcy gracz ich nie przeczyta.

`sync_reserve_claim()` wybiera dziś tylko konto albo gościa z e-mailem. Dochodzi trzeci
wariant: gość z numerem i zgodą, **pod warunkiem, że kanał SMS jest włączony**. Inaczej
oferta trafiłaby do kogoś, kto się o niej nie dowie, i zablokowała kolejkę.

### Nadużycia

Zapis gościa działa bez logowania, więc formularz z numerem to gotowe narzędzie do
wysyłania SMS-ów obcym na nasz koszt. Ograniczenia, wszystkie w bazie:

- tylko polskie numery komórkowe (`+48`),
- najwyżej 3 SMS-y na numer na dobę i 6 na numer w jednym meczu,
- najwyżej 40 na organizatora na dobę,
- limit miesięczny dla całego Bojo; przy 80% wiadomość do administratora,
- przedpłata bez automatycznego doładowania, czyli strata nigdy nie przekroczy salda,
- w treści nie ma tekstu od użytkownika poza tytułem meczu, a z tytułu wycinamy adresy
  i skracamy go do 30 znaków. Notatka organizatora z odwołania (`142`) zostaje w mailu.

### Treści

```
Bojo: mecz ODWOLANY. Gierka czwartkowa, 14.01 18:00. bojo.pl/gracz/przejmij/<token>
Bojo: ZMIANA. Gierka czwartkowa: teraz 15.01 19:30, Orlik Winogrady. bojo.pl/gracz/przejmij/<token>
Bojo: mecz jednak SIE ODBEDZIE. Gierka czwartkowa, 14.01 18:00. bojo.pl/gracz/przejmij/<token>
Bojo: zwolnilo sie miejsce, 14.01 18:00. Potwierdz do 16:40: bojo.pl/gracz/przejmij/<token>
```

Na nazwę „Bojo” nie da się odpisać, więc zawsze jest link. Strona pod nim już istnieje
i pozwala przyjąć ofertę albo się wypisać. Treści żyją w `wyslij-sms/tresc.ts`, jak przy
poczcie, żeby Vitest pilnował długości i znaków.

---

## 5. Co zbudowano i co wyszło inaczej niż w planie

Migracja `224` z testem `supabase/test/sms.sql`, funkcja `wyslij-sms` z testem
`trescSms.test.ts`, pola w interfejsie, `/admin/sms`; stary kod SMS (`send-event-sms`,
Twilio, przypomnienia, „Potwierdzenie SMS”) usunięty. Kolumny i tabela `event_reminders`
zostały w bazie, bo ich kasowanie wymagałoby ręcznej migracji.

| Plan | Jest | Powód |
|---|---|---|
| flaga `SHOW_SMS_FEATURES` | `konfiguracja_sms.tryb` w bazie | próba na własnych numerach i zatrzymanie kanału bez wdrożenia; jedno źródło prawdy dla interfejsu i wysyłki |
| `wlaczone` tak/nie | `wylaczony` / `test` / `wlaczony` | w próbie SMS o meczu wychodzi tylko na `numery_testowe`; kod (`kody_tryb`) na każdy numer, ale tylko w meczach administratora (`239`) |
| oferta wygasająca nocą idzie w nocy | gość z samym numerem nie dostaje oferty 22–7 | kolejka proponuje miejsce następnej osobie, która ma inny kanał; rano wraca do niego |
| raport doręczenia | tylko przyjęcie przez bramkę | doręczenie widać w panelu SzybkiSMS; własny odbiór raportów to dodatkowy publiczny adres |

**Zdania publiczne mówią dziś o samym kodzie** (2026-12-28). Przy włączeniu SMS-ów o meczu
do zmiany: `content/faq.ts`, `content/jakDziala.ts`, `content/oBojo.ts`, `public/llms.txt`,
`docs/llm-context.md` i testy w `tresciStron.test.ts`.

**Polityka prywatności też czeka (właściciel, 2026-12-23: do konfiguracji bramki wszystko
ukryte).** Przed włączeniem w `app/prywatnosc/page.tsx`: §2 opisać osobną zgodę na SMS,
numer podany przez dopisującego i wyłączenie linkiem; §7 wpisać nazwę dostawcy z umowy
(dziś SzybkiSMS, dawniej GSMService). Musi to wejść przed `tryb = wlaczony`.
**Część o kodach już jest** (2026-12-28, z `239`): §2, §4 i §7 mówią, że numer trafia do
SzybkiSMS.

---

## 6. Co robi właściciel

1. Konto SzybkiSMS, doładowanie i token: zrobione (2026-12-28). Nazwa nadawcy `bojo.pl`: zgłoszona, czeka na zatwierdzenie.
2. Przy zakładaniu konta sprawdzić: aktualną cenę, umowę powierzenia danych, czy linki
   w treści nie są blokowane i czy jest tryb testowy.
3. Doładować najmniejszą kwotą. **Automatyczne doładowanie wyłączone.**
4. Sekrety, wdrożenie funkcji i skrypt SQL z konfiguracją: krok po kroku w
   `supabase/functions/wyslij-sms/README.md`.
5. Próba na dwóch własnych numerach w różnych sieciach: odwołanie, podwójna zmiana
   godziny, oferta z rezerwy, wyłączenie SMS-ów.

6. W panelu Supabase usunąć starą funkcję `send-event-sms`.
7. `tryb = 'wlaczony'` i zmiana zdań publicznych z §5.

**Wycofanie:** `tryb = 'wylaczony'` w `konfiguracja_sms` zatrzymuje wysyłkę od razu, bez deployu.

---

## 7. Czego nie robimy

- SMS-ów do graczy z kontem. Mają push i maila; wrócić, jeśli dane pokażą, że nie docierają.
- Odpowiedzi TAK/NIE, logowania kodem, SMS-ów turniejowych i ręcznych wiadomości od organizatora.
- Drugiego dostawcy na zapas. Adres dostawcy siedzi w jednej funkcji, więc podmiana jest tania.

**Po miesiącu sprawdzamy:** ile części wyszło, ile nie doszło, ilu gości zostawiło numer
i ilu się wypisało. Od tego zależą D-3 i konta.
