# wyslij-sms: SMS do gościa bez konta

Wysyła SMSAPI. Kto, kiedy i czy w ogóle dostaje SMS, decyduje baza (migracja `223`);
ta funkcja składa treść (`tresc.ts`) i zapisuje wynik w `sms_kolejka`.
Zasady i decyzje: [docs/sms-plan.md](../../../docs/sms-plan.md).

## Uruchomienie (kolejność ma znaczenie)

1. **SMSAPI:** konto na firmę, nazwa nadawcy „Bojo", token OAuth z prawem do wysyłki SMS,
   małe doładowanie, automatyczne doładowanie WYŁĄCZONE.
2. **Sekrety** (Supabase → Edge Functions → Secrets), nigdy w repo ani w czacie:

   | Nazwa | Wartość |
   |---|---|
   | `SMSAPI_TOKEN` | token z panelu SMSAPI |
   | `BOJO_SMS_SEKRET` | długi losowy ciąg, ten sam co w kroku 4 |
   | `BOJO_SMS_NADAWCA` | opcjonalny, domyślnie `Bojo`; `-` wysyła bez pola nadawcy (próby przed zatwierdzeniem nazwy) |

3. **Wdrożenie:** Actions → „Wdróż funkcje brzegowe" → `wyslij-sms`. Funkcja jest na
   liście `BEZ_JWT`; bez tego baza dostaje 401 i nic nie wychodzi.
4. **Włączenie próby** (SQL Editor na produkcji):

   ```sql
   INSERT INTO konfiguracja_sms (klucz, wartosc) VALUES
     ('url',              'https://<projekt>.supabase.co/functions/v1/wyslij-sms'),
     ('sekret',           '<to samo co BOJO_SMS_SEKRET>'),
     ('numery_testowe',   '501234567, 601234567'),
     ('limit_miesieczny', '200'),
     ('tryb',             'test')
   ON CONFLICT (klucz) DO UPDATE SET wartosc = EXCLUDED.wartosc;
   ```

   W trybie `test` pola SMS widać tylko w meczach organizatora-administratora, a SMS
   wychodzi wyłącznie na numery z listy.
5. **Dla wszystkich:** `UPDATE konfiguracja_sms SET wartosc = 'wlaczony' WHERE klucz = 'tryb';`

**Zatrzymanie od razu, bez wdrożenia:** ta sama linia z `'wylaczony'`.

## Gdy SMS nie przychodzi

`/admin/sms` pokazuje status i powód. „Wysłany" znaczy, że SMSAPI przyjęło wiadomość;
czy dotarła na telefon, widać w panelu SMSAPI. „Wysyłany" przez dłużej niż 10 minut
zmienia się w „Niepewny": funkcja nie odpowiedziała, zwykle brak wdrożenia albo zły sekret.
