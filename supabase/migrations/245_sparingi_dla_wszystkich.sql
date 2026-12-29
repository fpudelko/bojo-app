-- 245: sparingi dla wszystkich (decyzja właściciela 2026-12-29).
--
-- Do tej pory widzieli je tylko administratorzy. Każda funkcja sparingów i polityka
-- odczytu pyta `sparingi_dostepne()`, więc otwarcie to jedna funkcja. Zostaje jako
-- wyłącznik awaryjny: `SELECT coalesce(czy_admin(), false)` zamyka je z powrotem.
-- Niezalogowany czyta listę i stronę publicznego ogłoszenia oraz dołącza do składu
-- z linkiem; dodanie ogłoszenia i zgłoszenie drużyny dalej wymagają konta.
--
-- Migracja jest IDEMPOTENTNA.

CREATE OR REPLACE FUNCTION sparingi_dostepne()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT true $$;
