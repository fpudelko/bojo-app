-- 246: administratorzy dowiadują się, że ktoś spoza zespołu założył mecz, sparing
-- albo turniej.
--
-- DLACZEGO: prośba właściciela 2026-12-31. Nowy organizator to najcenniejsze, co się
-- w Bojo dzieje, a dziś widać go dopiero w raportach. Powiadomienie daje czas, żeby
-- się odezwać albo pomóc, zanim gra się odbędzie.
--
-- KIEDY MILCZY:
--   * grę założył administrator (to nie jest „ktoś inny”),
--   * nie ma zalogowanego użytkownika, czyli seed albo SQL Editor: inaczej jedno
--     uruchomienie seeda dałoby dziesiątki powiadomień,
--   * to próba turnieju z przycisku „Przetestuj” (`[TURNIEJ-TEST]`).
--
-- DWA TYPY, nie jeden, żeby push o meczach dało się wyłączyć osobno od turniejów.
-- Sparing idzie jako mecz.
--
-- Błąd powiadomienia nie może zablokować komuś założenia meczu, stąd łapanie wyjątków.
--
-- Tylko dokłada, więc jedzie automatem. Można puścić drugi raz.

CREATE OR REPLACE FUNCTION public.powiadom_adminow_o_nowej_grze()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tytul   TEXT;
  v_tresc   TEXT;
  v_kto     TEXT;
  v_event   UUID;
  v_sparing UUID;
BEGIN
  IF auth.uid() IS NULL
     OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin) THEN
    RETURN NULL;
  END IF;

  SELECT nullif(btrim(p.display_name), '') INTO v_kto FROM profiles p WHERE p.id = auth.uid();

  IF TG_TABLE_NAME = 'events' THEN
    v_event := NEW.id;
    v_kto   := coalesce(v_kto, nullif(btrim(NEW.organizer_name), ''));
    v_tytul := 'Nowy mecz: ' || coalesce(nullif(btrim(NEW.title), ''), NEW.sport);
    v_tresc := concat_ws(', ', to_char(NEW.event_date, 'DD.MM') || ' o ' || to_char(NEW.event_time, 'HH24:MI'),
                         nullif(btrim(coalesce(NEW.field_name, NEW.custom_location_name)), ''));
  ELSIF TG_TABLE_NAME = 'turnieje' THEN
    IF coalesce(NEW.opis, '') LIKE '[TURNIEJ-TEST]%' THEN RETURN NULL; END IF;
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    SELECT p.id, 'admin_nowy_turniej', 'Nowy turniej: ' || NEW.nazwa,
           'Organizator: ' || coalesce(v_kto, 'bez nazwy') || '. '
             || concat_ws(', ', to_char(NEW.data_startu, 'DD.MM'), nullif(btrim(coalesce(NEW.miejsce_nazwa, NEW.miasto)), '')),
           NEW.id
      FROM profiles p WHERE p.is_admin;
    RETURN NULL;
  ELSE
    v_sparing := NEW.id;
    v_tytul   := 'Nowy sparing: ' || NEW.druzyna;
    v_tresc   := sparing_termin(NEW);
  END IF;

  INSERT INTO notifications (user_id, type, title, body, event_id, sparing_id)
  SELECT p.id, 'admin_nowy_mecz', v_tytul, 'Organizator: ' || coalesce(v_kto, 'bez nazwy') || '. ' || v_tresc,
         v_event, v_sparing
    FROM profiles p WHERE p.is_admin;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'powiadom_adminow_o_nowej_grze: %', SQLERRM;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.powiadom_adminow_o_nowej_grze() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_admin_nowy_mecz ON events;
CREATE TRIGGER trg_admin_nowy_mecz AFTER INSERT ON events
  FOR EACH ROW EXECUTE FUNCTION public.powiadom_adminow_o_nowej_grze();
DROP TRIGGER IF EXISTS trg_admin_nowy_turniej ON turnieje;
CREATE TRIGGER trg_admin_nowy_turniej AFTER INSERT ON turnieje
  FOR EACH ROW EXECUTE FUNCTION public.powiadom_adminow_o_nowej_grze();
DROP TRIGGER IF EXISTS trg_admin_nowy_sparing ON sparingi;
CREATE TRIGGER trg_admin_nowy_sparing AFTER INSERT ON sparingi
  FOR EACH ROW EXECUTE FUNCTION public.powiadom_adminow_o_nowej_grze();
