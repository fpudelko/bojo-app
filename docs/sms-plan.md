# SMS do gości bez konta: plan

> **Status (2026-12-22): plan, nic nie jest zbudowane. Czeka na decyzje z §2.**
> Bramka: zwykły dostawca przez API (SMSAPI). Telefon z kartą SIM (Brama SMS, SMSGate)
> odrzucony jako kanał produkcyjny: jeden telefon to jeden punkt awarii, a operator może
> zablokować kartę.

---

## 1. Po co i dla kogo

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
- w godzinach 22:00–7:00 czeka do 7:00, chyba że mecz zaczyna się przed 12:00 albo oferta wygasłaby w nocy.

### Schemat (migracja `223`, tylko dokłada)

| Obiekt | Treść |
|---|---|
| `event_participants.sms_zgoda_at` | kiedy wyrażono zgodę; NULL = nie wysyłamy. Numery zebrane przez `require_phone` (`198`) **nie mają zgody**, bo tam obiecaliśmy, że numer zobaczy tylko organizator |
| `event_participants.sms_zgoda_od` | `gosc` albo `organizator` |
| `konfiguracja_sms` | `url`, `sekret`, `limit_miesieczny`, `wlaczone`; RLS bez polityk |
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

## 5. Kolejność prac

Każdy PR można zmergować osobno. Do ostatniego kroku żaden SMS nie wychodzi.

**PR-1. Sprzątanie starego SMS-a.** Kasuje `send-event-sms` (prosi o odpowiedź na nazwę,
na którą nie da się odpisać, i czyta `phone` zamiast `guest_phone`), Twilio,
`sendConfirmationSms`, `sendRemovalSms`, `RemindersSection`, `lib/reminders.ts` i pola
„Potwierdzenie SMS” w edycji meczu. Kolumny i tabela `event_reminders` zostają w bazie:
ich kasowanie wymagałoby ręcznej migracji i zablokowało kolejkę za sobą.
Wdrożoną funkcję trzeba usunąć także w panelu Supabase.

**PR-2. Baza.** Migracja `223`, limity, kolejka, zadanie cron `bojo-sms`. Nowy
`supabase/test/sms.sql` wpięty do `baza-testowa.sh`: kto dostaje, dwie zmiany w 3 minuty
dają jeden SMS z drugą godziną, odwołaj i przywróć daje zero, brak zgody daje zero,
limity, noc, wyłączony kanał nie rusza kolejki rezerwowej.

**PR-3. Funkcja `wyslij-sms`.** SMSAPI, treści, tryb testowy z listą dozwolonych numerów,
dopisanie do `BEZ_JWT` w `wdroz-funkcje.yml`, README z krokami uruchomienia.

**PR-4. Interfejs za flagą `SHOW_SMS_FEATURES`.**
- zapis gościa: opcjonalny numer i osobna zgoda, domyślnie odznaczona,
- „Dopisz osobę bez konta”: numer i oświadczenie organizatora (D-1),
- strona wpisu gościa: „Zostaw numer” oraz „Nie wysyłaj mi SMS-ów”,
- okno odwołania mówi, ile osób dostanie SMS, a kto nie dostanie niczego,
- `/admin`: wysłane, części, błędy i zużycie limitu w miesiącu.

**PR-5. Włączenie.** Flaga, polityka prywatności z nazwą dostawcy, FAQ, `zakazaneFrazy.ts`,
`llms.txt`, `llm-context.md`. Dopiero po próbie z §6.

---

## 6. Co robi właściciel

1. **Teraz, bo może potrwać:** konto SMSAPI na firmę i zgłoszenie nazwy nadawcy „Bojo”.
2. Przy zakładaniu konta sprawdzić: aktualną cenę, umowę powierzenia danych, czy linki
   w treści nie są blokowane i czy jest tryb testowy.
3. Doładować najmniejszą kwotą. **Automatyczne doładowanie wyłączone.**
4. Po PR-3 wpisać token w Supabase → Edge Functions → Secrets (nigdy w repo ani w czacie)
   i uruchomić jeden skrypt SQL z konfiguracją.
5. Próba na dwóch własnych numerach w różnych sieciach: odwołanie, podwójna zmiana
   godziny, oferta z rezerwy, wyłączenie SMS-ów.

**Wycofanie:** `wlaczone = false` w `konfiguracja_sms` zatrzymuje wysyłkę od razu, bez deployu.

---

## 7. Czego nie robimy

- SMS-ów do graczy z kontem. Mają push i maila; wrócić, jeśli dane pokażą, że nie docierają.
- Odpowiedzi TAK/NIE, kodów logowania, SMS-ów turniejowych i ręcznych wiadomości od organizatora.
- Drugiego dostawcy na zapas. Adres dostawcy siedzi w jednej funkcji, więc podmiana jest tania.

**Po miesiącu sprawdzamy:** ile części wyszło, ile nie doszło, ilu gości zostawiło numer
i ilu się wypisało. Od tego zależą D-3 i konta.
