-- 234_strony_robocze.sql
--
-- Treść stron, które mają działać w aplikacji, zanim zostaną ogłoszone
-- (decyzja właściciela 2026-12-28). Repo i paczka JS są publiczne, więc strona
-- „tylko dla admina" z treścią wpisaną w kodzie byłaby do przeczytania dla
-- każdego. Szablon siedzi w kodzie, a miejsce, daty, kwoty i pytania tutaj.
--
-- KTO WIDZI: każdy admin (inaczej niż `rozgrywki_robocze`, 232, gdzie są
-- kontakty i widzi je tylko autor).
--
-- Wyłącznie dokłada; drugi przebieg nic nie psuje.

CREATE TABLE IF NOT EXISTS strony_robocze (
  klucz      text PRIMARY KEY CHECK (klucz ~ '^[a-z0-9-]{1,40}$'),
  tresc      jsonb NOT NULL CHECK (jsonb_typeof(tresc) = 'object' AND pg_column_size(tresc) < 100000),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE strony_robocze ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON strony_robocze FROM anon;
DROP POLICY IF EXISTS "Tylko admin" ON strony_robocze;
CREATE POLICY "Tylko admin" ON strony_robocze FOR ALL TO authenticated
  USING      ((SELECT public.czy_admin()))
  WITH CHECK ((SELECT public.czy_admin()));

COMMENT ON TABLE strony_robocze IS
  'Treść nieogłoszonych stron, jsonb na stronę. Czyta i zapisuje wyłącznie admin (234).';
