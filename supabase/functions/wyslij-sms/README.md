# wyslij-sms: kody potwierdzające numer i SMS-y do gościa

Wysyła SzybkiSMS (dawniej GSMService). Kto, kiedy i czy w ogóle dostaje SMS, decyduje
baza (`236`: kody, `224`: wiadomości o meczu); ta funkcja składa treść (`tresc.ts`)
i zapisuje wynik w `sms_kolejka`. Zasady: [docs/sms-plan.md](../../../docs/sms-plan.md).

## Uruchomienie (kolejność ma znaczenie)

1. **SzybkiSMS:** konto (prywatne wystarcza), REST API Access Token, małe doładowanie,
   automatyczne doładowanie WYŁĄCZONE, zgłoszona nazwa nadawcy `bojo.pl`.
2. **Sekrety** (Supabase → Edge Functions → Secrets), nigdy w repo ani w czacie:

   | Nazwa | Wartość |
   |---|---|
   | `GSMSERVICE_TOKEN` | token z panelu SzybkiSMS |
   | `BOJO_SMS_SEKRET` | długi losowy ciąg, ten sam co w kroku 4 |
   | `BOJO_SMS_NADAWCA` | opcjonalny, domyślnie `bojo.pl`; `-` wysyła z nazwą domyślną bramki (próby przed zatwierdzeniem nazwy) |
   | `BOJO_SMS_PIASKOWNICA` | opcjonalny; `1` = tryb testowy bramki, SMS nie wychodzi i nic nie kosztuje |

3. **Wdrożenie:** Actions → „Wdróż funkcje brzegowe" → `wyslij-sms`. Funkcja jest na
   liście `BEZ_JWT`; bez tego baza dostaje 401 i nic nie wychodzi.
4. **Próba kodów** (SQL Editor na produkcji):

   ```sql
   INSERT INTO konfiguracja_sms (klucz, wartosc) VALUES
     ('url',                 'https://<projekt>.supabase.co/functions/v1/wyslij-sms'),
     ('sekret',              '<to samo co BOJO_SMS_SEKRET>'),
     ('limit_miesieczny',    '200'),
     ('limit_kodow_dzienny', '40'),
     ('kody_tryb',           'test'),
     ('tryb',                'wylaczony')
   ON CONFLICT (klucz) DO UPDATE SET wartosc = EXCLUDED.wartosc;
   ```

   W trybie `test` kodu wymagają tylko mecze organizatora-administratora, za to na każdy
   numer (`239`). Na pozostałe mecze zapis idzie bez kodu, jak dotąd.
5. **Kody dla wszystkich:** `UPDATE konfiguracja_sms SET wartosc = 'wlaczony' WHERE klucz = 'kody_tryb';`
   Najpierw polityka prywatności i zdania publiczne ([docs/sms-plan.md](../../../docs/sms-plan.md), §5).
6. **SMS-y o meczu do gości** mają osobny stan, klucz `tryb`: `wylaczony`, `test`, `wlaczony`.
   W próbie wychodzą tylko na numery z klucza `numery_testowe` (po przecinku).

**Zatrzymanie od razu, bez wdrożenia:** ta sama linia z `'wylaczony'`.

## Gdy SMS nie przychodzi

**Zacznij od „Sprawdź połączenie" w `/admin/sms`**: sprawdza sekret, wdrożenie, token
i saldo, niczego nie wysyła i mówi, co poprawić. Udane sprawdzenie kasuje też 30-minutową
pamięć awarii, przez którą kolejny zapis przechodziłby bez kodu.

`/admin/sms` pokazuje status i powód. „Wysłany" znaczy, że bramka przyjęła wiadomość;
czy dotarła na telefon, widać w panelu SzybkiSMS. „Wysyłany" przez dłużej niż 10 minut
zmienia się w „Niepewny": funkcja nie odpowiedziała. Zły sekret i brak wdrożenia są opisane wprost (`238`).
Kod bez odpowiedzi po 40 sekundach jest awarią: zapis przechodzi, a numer jest „niepotwierdzony".
