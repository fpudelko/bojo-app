-- 239: próba kodów SMS działa na KAŻDY numer, nadal tylko w meczach administratora.
--
-- DLACZEGO: w trybie `test` (`konfiguracja_sms.kody_tryb`, migracja `236`) kodu
-- wymagały wyłącznie numery z `numery_testowe`, więc każdego znajomego trzeba było
-- najpierw dopisać w SQL Editorze. Granicą próby jest sam mecz: musi go założyć
-- administrator (`kody_dla_meczu()`), a koszt trzymają limity z `236`.
-- `numery_testowe` zostaje dla SMS-ów o meczu do gości (`tryb`, migracja `224`).
--
-- Parametr `p_numer` jest nieużywany, ale zostaje: funkcję wołają wyzwalacz zapisu
-- i `wyslij_kod_telefonu()`. `CREATE OR REPLACE` zachowuje odebrane uprawnienia.

CREATE OR REPLACE FUNCTION kod_wymagany(p_event_id UUID, p_numer TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT kody_dla_meczu(p_event_id);
$$;
