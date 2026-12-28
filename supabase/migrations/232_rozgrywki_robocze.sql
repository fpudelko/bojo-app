-- 232_rozgrywki_robocze.sql
--
-- Robocze rozgrywki wielotygodniowe (decyzja właściciela 2026-12-28): narzędzie
-- jednej osoby do planowania, zanim cokolwiek stanie się publiczne.
--
-- DLACZEGO NIE `turnieje`. Tamte tabele czyta każdy (`USING (true)`, 145, 146),
-- także szkice, więc ukryty turniej byłby ukryty tylko w interfejsie.
--
-- KTO WIDZI: wyłącznie autor wiersza, i tylko dopóki jest adminem. Inny admin
-- też nie. W dokumencie są kontakty do kapitanów i obiektów.
--
-- DLACZEGO JEDEN jsonb, A NIE OSIEM TABEL. Kształt danych będzie się zmieniał
-- z każdą rozmową z kapitanem, a pisze jedna osoba. Właściwe tabele powstaną,
-- gdy drużyny zaczną wchodzić tu same. `wersja` pilnuje, żeby drugie otwarte
-- okno nie nadpisało zmian z pierwszego.
--
-- Wyłącznie dokłada; drugi przebieg nic nie psuje.

CREATE TABLE IF NOT EXISTS rozgrywki_robocze (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  autor      uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  nazwa      text NOT NULL CHECK (char_length(btrim(nazwa)) BETWEEN 1 AND 80),
  dane       jsonb NOT NULL CHECK (jsonb_typeof(dane) = 'object' AND pg_column_size(dane) < 1000000),
  wersja     integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE rozgrywki_robocze ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rozgrywki_robocze FROM anon;
DROP POLICY IF EXISTS "Tylko autor, gdy jest adminem" ON rozgrywki_robocze;
CREATE POLICY "Tylko autor, gdy jest adminem" ON rozgrywki_robocze FOR ALL TO authenticated
  USING      (autor = (SELECT auth.uid()) AND (SELECT public.czy_admin()))
  WITH CHECK (autor = (SELECT auth.uid()) AND (SELECT public.czy_admin()));

CREATE OR REPLACE FUNCTION rozgrywki_robocze_zmiana() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_rozgrywki_robocze_zmiana ON rozgrywki_robocze;
CREATE TRIGGER trg_rozgrywki_robocze_zmiana BEFORE UPDATE ON rozgrywki_robocze
  FOR EACH ROW EXECUTE FUNCTION rozgrywki_robocze_zmiana();

COMMENT ON TABLE rozgrywki_robocze IS
  'Robocze rozgrywki wielotygodniowe, jeden dokument jsonb. Widzi je wyłącznie autor, gdy jest adminem (232).';
