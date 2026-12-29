-- 243: administrator dowiaduje się, że asystent AI stanął, bo skończył się limit.
--
-- DLACZEGO: miesięczny limit wydatków stoi po stronie Anthropic (na start 5 USD,
-- decyzja właściciela 2026-12-29). Gdy się wyczerpie, asystent milknie dla
-- wszystkich, a jedynym śladem byłby log na Vercelu, którego nikt nie czyta.
--
-- NADUŻYCIA: woła to serwer z tokenem użytkownika, więc funkcja jest dostępna dla
-- każdego konta. Dlatego: tylko ktoś, kto dziś naprawdę pisał do asystenta, treść
-- z dwóch gotowych zdań i najwyżej raz na dobę każde. Odrzucenie jest ciche.
-- Raz na dobę, a nie raz na miesiąc: limit można podnieść i wyczerpać ponownie.
--
-- Tylko dokłada, więc jedzie automatem. Można puścić drugi raz.

CREATE OR REPLACE FUNCTION public.zglos_awarie_asystenta(p_powod TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tytul TEXT;
  v_tresc TEXT;
BEGIN
  IF p_powod = 'limit' THEN
    v_tytul := 'Asystent AI: limit wyczerpany';
    v_tresc := 'Skończył się miesięczny limit albo środki na koncie Anthropic i asystent nie odpowiada. '
      || 'Limit podniesiesz na platform.claude.com, w Limits. Formularze działają.';
  ELSIF p_powod = 'blad' THEN
    v_tytul := 'Asystent AI nie działa';
    v_tresc := 'Anthropic odrzuca zapytania asystenta. Sprawdź limit, środki i klucz na platform.claude.com. '
      || 'Formularze działają.';
  ELSE
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM asystent_uzycie
                  WHERE user_id = auth.uid() AND dzien = (now() AT TIME ZONE 'Europe/Warsaw')::date) THEN
    RETURN;
  END IF;

  -- Równoległe żądania wstawiłyby to samo po kilka razy.
  PERFORM pg_advisory_xact_lock(hashtext('bojo-asystent-awaria'));
  IF EXISTS (SELECT 1 FROM notifications WHERE type = 'asystent_awaria' AND title = v_tytul
               AND created_at > now() - interval '24 hours') THEN
    RETURN;
  END IF;

  INSERT INTO notifications (user_id, type, title, body)
  SELECT p.id, 'asystent_awaria', v_tytul, v_tresc FROM profiles p WHERE p.is_admin;
END;
$$;

REVOKE ALL ON FUNCTION public.zglos_awarie_asystenta(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zglos_awarie_asystenta(TEXT) TO authenticated;
