-- 240: administrator dowiaduje się, że ktoś chciał się zapisać z zagranicznym numerem.
--
-- DLACZEGO: Bojo przyjmuje tylko polskie numery (`validatePhone()`, `sms_numer()`).
-- Właściciel (2026-12-29) nie dokłada krajów na zapas, tylko chce wiedzieć, kiedy
-- pojawi się pierwsza taka osoba. Próba kończy się w przeglądarce, zanim cokolwiek
-- trafi do bazy, więc bez tej funkcji nie zostawia śladu.
--
-- PRYWATNOŚĆ: przychodzą trzy pierwsze cyfry (kraj), nigdy cały numer.
-- NADUŻYCIA: funkcję może wołać każdy, także bez konta, więc: tylko nadchodzący mecz
-- z wymaganym numerem, raz na dobę na mecz i kraj, najwyżej 5 na dobę w całym Bojo.
-- Odrzucenie jest ciche: gracza to nie dotyczy.

CREATE OR REPLACE FUNCTION zglos_zagraniczny_numer(p_event_id UUID, p_prefiks TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_mecz  TEXT;
  v_kraj  TEXT;
  v_tresc TEXT;
BEGIN
  IF p_prefiks IS NULL OR p_prefiks !~ '^[1-9][0-9]{2}$' OR p_prefiks LIKE '48%' THEN RETURN; END IF;
  SELECT coalesce(nullif(btrim(title), ''), nullif(btrim(field_name), ''), 'mecz') INTO v_mecz
    FROM events
   WHERE id = p_event_id AND require_phone AND status IS DISTINCT FROM 'cancelled'
     AND (event_date + event_time) > teraz_pl();
  IF NOT FOUND THEN RETURN; END IF;

  v_kraj := CASE
    WHEN p_prefiks = '380' THEN 'Ukraina (+380)'
    WHEN p_prefiks = '375' THEN 'Białoruś (+375)'
    WHEN p_prefiks = '370' THEN 'Litwa (+370)'
    WHEN p_prefiks = '420' THEN 'Czechy (+420)'
    WHEN p_prefiks = '421' THEN 'Słowacja (+421)'
    WHEN p_prefiks = '995' THEN 'Gruzja (+995)'
    WHEN p_prefiks LIKE '49%' THEN 'Niemcy (+49)'
    WHEN p_prefiks LIKE '44%' THEN 'Wielka Brytania (+44)'
    WHEN p_prefiks LIKE '33%' THEN 'Francja (+33)'
    WHEN p_prefiks LIKE '34%' THEN 'Hiszpania (+34)'
    WHEN p_prefiks LIKE '39%' THEN 'Włochy (+39)'
    ELSE 'początek numeru +' || p_prefiks END;
  v_tresc := 'Ktoś chciał się zapisać na „' || left(v_mecz, 80) || '”. Kraj: ' || v_kraj
    || '. Bojo przyjmuje tylko polskie numery.';

  -- Równoległe żądania przeszłyby limit obok siebie.
  PERFORM pg_advisory_xact_lock(hashtext('bojo-zagraniczny-numer'));
  IF EXISTS (SELECT 1 FROM notifications WHERE type = 'zagraniczny_numer' AND event_id = p_event_id
               AND body = v_tresc AND created_at > now() - interval '24 hours')
     OR (SELECT count(DISTINCT (event_id, body)) FROM notifications WHERE type = 'zagraniczny_numer'
           AND created_at > now() - interval '24 hours') >= 5 THEN
    RETURN;
  END IF;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT p.id, 'zagraniczny_numer', 'Zagraniczny numer przy zapisie', v_tresc, p_event_id
    FROM profiles p WHERE p.is_admin;
END;
$$;

REVOKE ALL ON FUNCTION zglos_zagraniczny_numer(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION zglos_zagraniczny_numer(UUID, TEXT) TO anon, authenticated;
