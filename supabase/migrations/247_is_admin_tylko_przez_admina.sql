-- 247: `is_admin` zmienia tylko administrator.
--
-- DLACZEGO: polityka „Users can update own profile” (`005`/`006`) pilnuje wiersza,
-- nie kolumn, więc konto mogło zapisać `is_admin = true` we własnym profilu.
-- Wyzwalacz, a nie cofnięcie GRANT-u na kolumnę, bo panel admina nadaje
-- uprawnienia tą samą rolą `authenticated`. Migracje i SQL Editor (inna rola) przechodzą.
-- Plik daje się puścić drugi raz; na produkcji wklejony ręcznie przed merge'em.

CREATE OR REPLACE FUNCTION public.pilnuj_is_admin() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated')
     AND NEW.is_admin IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN OLD.is_admin ELSE false END)
     AND NOT coalesce(public.czy_admin(), false) THEN
    RAISE EXCEPTION 'Uprawnienia administratora może zmienić tylko administrator.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS pilnuj_is_admin ON public.profiles;
CREATE TRIGGER pilnuj_is_admin BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.pilnuj_is_admin();
