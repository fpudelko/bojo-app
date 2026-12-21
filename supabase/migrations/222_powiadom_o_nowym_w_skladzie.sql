-- 222_powiadom_o_nowym_w_skladzie.sql
--
-- Organizator dowiaduje się, że skład rośnie (decyzja właściciela 2026-12-21,
-- przegląd Lovable 21.12, punkt 4.2). Dotąd dostawał wyłącznie zmianę stanu
-- „komplet / niekomplet” (`079`); między pierwszym linkiem na czacie
-- a kompletem była cisza, więc nie wiedział, czy ktokolwiek się zapisał,
-- dopóki sam nie otworzył meczu.
--
-- `079` odrzuciło ping przy KAŻDYM zapisie: przy 14 miejscach dawałby
-- kilkanaście wpisów pod dzwonkiem na jeden mecz. Dlatego ten wyzwalacz
-- ZBIERA: dopóki organizator nie przeczytał poprzedniego powiadomienia
-- o nowych osobach w tym meczu, kolejny zapis AKTUALIZUJE ten sam wiersz
-- („3 nowe osoby w składzie”) zamiast dokładać nowy. Push idzie wyłącznie
-- przy INSERT (`102`), więc jedna partia to jeden push, a nie kilkanaście.
-- Typ da się wyłączyć w ustawieniach powiadomień (`lib/ustawieniaPowiadomien.ts`).
--
-- Kiedy NIE powiadamiamy:
--   - zapis domyka skład: wtedy idzie `komplet_skladu` z `079`, dwa wpisy
--     o tym samym zapisie to szum,
--   - zmianę zrobił sam organizator (dopisał gościa, przyjął prośbę),
--   - zapisał się sam organizator,
--   - mecz odwołany albo miniony,
--   - wpis czeka na akceptację (to już `prosba_o_dolaczenie`) albo jest na
--     rezerwie / „Obserwuję”.
--
-- Liczy to samo co `079` i interfejs (`regulars`): wpisy potwierdzone
-- i nierezerwowe.
--
-- Migracja wyłącznie DOKŁADA (kolumna, funkcja, wyzwalacz), więc idzie
-- automatem. Puszczona drugi raz nic nie psuje.

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS ile_zbiorczo int;

COMMENT ON COLUMN notifications.ile_zbiorczo IS
  'Dla typu nowy_w_skladzie: ile osób zebrało się w tym jednym, jeszcze nieprzeczytanym powiadomieniu (migracja 222).';

CREATE OR REPLACE FUNCTION powiadom_o_nowym_w_skladzie()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_organizer_id UUID;
  v_tytul        TEXT;
  v_data         DATE;
  v_godz         TIME;
  v_status       TEXT;
  v_max          INT;
  v_po           INT;
  v_imie         TEXT;
  v_istniejace   UUID;
  v_ile          INT;
  v_naglowek     TEXT;
  v_kto          TEXT;
  v_stan         TEXT;
BEGIN
  -- Interesuje nas wyłącznie wejście do składu właściwego: nowy wpis
  -- potwierdzony i nierezerwowy albo wpis, który właśnie takim się stał
  -- (akceptacja prośby, przyjęcie miejsca z rezerwy).
  IF NEW.pending_approval IS TRUE OR NEW.is_reserve IS TRUE THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.pending_approval IS NOT TRUE AND OLD.is_reserve IS NOT TRUE THEN
    RETURN NULL;
  END IF;

  SELECT organizer_id, coalesce(title, sport), event_date, event_time, status, max_players
    INTO v_organizer_id, v_tytul, v_data, v_godz, v_status, v_max
    FROM events WHERE id = NEW.event_id;

  IF v_organizer_id IS NULL OR v_status <> 'active' OR v_data < current_date THEN
    RETURN NULL;
  END IF;

  IF NEW.user_id IS NOT NULL AND NEW.user_id = v_organizer_id THEN
    RETURN NULL;
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() = v_organizer_id THEN
    RETURN NULL;
  END IF;

  SELECT count(*) INTO v_po
    FROM event_participants
   WHERE event_id = NEW.event_id
     AND pending_approval IS NOT TRUE
     AND is_reserve IS NOT TRUE;

  -- Ten zapis domknął skład: `079` wysyła „Masz komplet”.
  IF v_po >= v_max AND v_po - 1 < v_max THEN
    RETURN NULL;
  END IF;

  v_imie := coalesce(nullif(trim(NEW.name), ''), 'Ktoś');
  v_stan := 'Skład: ' || v_po || ' z ' || v_max
    || CASE WHEN v_po < v_max THEN ', brakuje ' || (v_max - v_po) || '.' ELSE '.' END;

  SELECT id, coalesce(ile_zbiorczo, 1) INTO v_istniejace, v_ile
    FROM notifications
   WHERE user_id = v_organizer_id
     AND event_id = NEW.event_id
     AND type = 'nowy_w_skladzie'
     AND read_at IS NULL
   ORDER BY created_at DESC
   LIMIT 1;

  IF v_istniejace IS NULL THEN
    INSERT INTO notifications (user_id, type, title, body, event_id, ile_zbiorczo)
    VALUES (v_organizer_id, 'nowy_w_skladzie', 'Nowa osoba w składzie',
      v_imie || ' dołącza do meczu: ' || coalesce(v_tytul, 'Mecz') || ', '
        || to_char(v_data, 'DD.MM') || ', godz. ' || to_char(v_godz, 'HH24:MI') || '. '
        || v_stan,
      NEW.event_id, 1);
    RETURN NULL;
  END IF;

  v_ile := v_ile + 1;
  -- Polska odmiana: 2-4 (poza 12-14) „nowe osoby”, reszta „nowych osób”.
  v_naglowek := v_ile || CASE
    WHEN v_ile % 10 BETWEEN 2 AND 4 AND v_ile % 100 NOT BETWEEN 12 AND 14
      THEN ' nowe osoby w składzie'
    ELSE ' nowych osób w składzie' END;
  v_kto := 'Ostatnio ' || v_imie || '. ';

  UPDATE notifications
     SET title = v_naglowek,
         body = v_kto || coalesce(v_tytul, 'Mecz') || ', '
           || to_char(v_data, 'DD.MM') || ', godz. ' || to_char(v_godz, 'HH24:MI') || '. '
           || v_stan,
         ile_zbiorczo = v_ile,
         created_at = now()
   WHERE id = v_istniejace;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION powiadom_o_nowym_w_skladzie() FROM public;

DROP TRIGGER IF EXISTS trg_powiadom_o_nowym_w_skladzie ON event_participants;
CREATE TRIGGER trg_powiadom_o_nowym_w_skladzie
  AFTER INSERT OR UPDATE ON event_participants
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_nowym_w_skladzie();
