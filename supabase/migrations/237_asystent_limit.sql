-- ============================================================================
-- 237_asystent_limit.sql: dzienny limit wiadomości do asystenta „Zapytaj Bojo”
-- ----------------------------------------------------------------------------
-- DLACZEGO. Każda wiadomość do asystenta kosztuje (zewnętrzny model językowy).
-- Bez licznika po stronie bazy jedno konto albo jeden zapętlony skrypt może
-- wydać dowolnie dużo: funkcja serwerowa na Vercelu nie ma własnej pamięci
-- między wywołaniami.
--
-- Tabela trzyma WYŁĄCZNIE liczbę wiadomości danego dnia. Treści rozmów Bojo
-- nie zapisuje nigdzie.
--
-- Tylko dokłada, więc jedzie automatem. Można puścić drugi raz.
-- ============================================================================

CREATE TABLE IF NOT EXISTS asystent_uzycie (
  user_id uuid    NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dzien   date    NOT NULL,
  ile     integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, dzien)
);

-- Bez polityk: licznik czyta i podbija wyłącznie funkcja niżej. Inaczej konto
-- mogłoby wyzerować własny limit.
ALTER TABLE asystent_uzycie ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON asystent_uzycie FROM anon, authenticated;

-- Podbija licznik i zwraca, ile wiadomości zostało na dziś; -1, gdy limit
-- jest już wyczerpany (wtedy licznik nie rośnie). Doba liczona w Polsce.
CREATE OR REPLACE FUNCTION public.zuzyj_wiadomosc_asystenta()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c_limit CONSTANT integer := 30;
  v_ile   integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby zapytać Bojo.';
  END IF;

  INSERT INTO asystent_uzycie AS u (user_id, dzien, ile)
  VALUES (auth.uid(), (now() AT TIME ZONE 'Europe/Warsaw')::date, 1)
  ON CONFLICT (user_id, dzien) DO UPDATE SET ile = u.ile + 1
    WHERE u.ile < c_limit
  RETURNING u.ile INTO v_ile;

  RETURN CASE WHEN v_ile IS NULL THEN -1 ELSE c_limit - v_ile END;
END $$;

REVOKE ALL ON FUNCTION public.zuzyj_wiadomosc_asystenta() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zuzyj_wiadomosc_asystenta() TO authenticated;
