-- Push w aplikacji mobilnej: telefony z Bojo ze sklepu.
--
-- DLACZEGO OSOBNA TABELA, a nie `push_subscriptions`: tamta trzyma subskrypcje
-- przeglądarek (`endpoint`, `p256dh`, `auth`), a aplikacja dostaje od systemu
-- jeden token i wysyłka idzie innym kanałem (Apple, Google).
--
-- To jest SZKIC, nie migracja: nadaj kolejny numer i przenieś do
-- `supabase/migrations/` dopiero przy wdrażaniu (mobile/README.md). Samo dokłada,
-- więc pójdzie na produkcję automatem.

CREATE TABLE IF NOT EXISTS push_urzadzenia (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token      TEXT NOT NULL UNIQUE CHECK (char_length(token) BETWEEN 32 AND 4096),
  system     TEXT NOT NULL CHECK (system IN ('ios', 'android')),
  wersja     TEXT CHECK (char_length(wersja) <= 40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_ok_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_push_urzadzenia_user ON push_urzadzenia (user_id);

COMMENT ON TABLE push_urzadzenia IS
  'Telefony z aplikacją Bojo, na które idzie push (APNs dla ios, FCM dla android). Zapis wyłącznie przez zapisz_urzadzenie_push().';

ALTER TABLE push_urzadzenia ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "push_urzadzenia_wlasne_select" ON push_urzadzenia;
CREATE POLICY "push_urzadzenia_wlasne_select" ON push_urzadzenia FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "push_urzadzenia_wlasne_delete" ON push_urzadzenia;
CREATE POLICY "push_urzadzenia_wlasne_delete" ON push_urzadzenia FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- SECURITY DEFINER z tego samego powodu co `dopnij_subskrypcje_push()` (117):
-- telefon, na którym zalogowało się inne konto, ma się przepiąć, a polityka
-- UPDATE widziałaby wiersz poprzedniego właściciela i po cichu nic nie zmieniła.
CREATE OR REPLACE FUNCTION zapisz_urzadzenie_push(p_token TEXT, p_system TEXT, p_wersja TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  INSERT INTO push_urzadzenia (user_id, token, system, wersja)
  VALUES (auth.uid(), p_token, p_system, p_wersja)
  ON CONFLICT (token) DO UPDATE
    SET user_id = excluded.user_id, system = excluded.system, wersja = excluded.wersja;
END;
$$;
REVOKE EXECUTE ON FUNCTION zapisz_urzadzenie_push(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION zapisz_urzadzenie_push(TEXT, TEXT, TEXT) TO authenticated;

-- Ciało z `169`, jedyna zmiana: telefon z aplikacją też znaczy „ma push”.
-- Bez niej użytkownik aplikacji dostawałby to samo pushem i mailem.
-- PRZED WDROŻENIEM sprawdź, czy funkcji nie zmieniła migracja nowsza niż 169.
CREATE OR REPLACE FUNCTION wyslij_mail_po_powiadomieniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.event_id IS NULL THEN RETURN NEW; END IF;

  IF NEW.type IN ('mecz_odwolany', 'zmiana_terminu', 'zmiana_warunkow_meczu', 'mecz_przywrocony') THEN
    PERFORM wyslij_mail_do_konta(NEW.user_id, NEW.type, NEW.event_id);
  ELSIF NEW.type IN ('przypomnienie_o_meczu', 'reserve_claim_offered', 'zaproszenie_na_mecz', 'po_meczu_do_domkniecia')
    AND NOT EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = NEW.user_id)
    AND NOT EXISTS (SELECT 1 FROM push_urzadzenia u WHERE u.user_id = NEW.user_id) THEN
    PERFORM wyslij_mail_do_konta(NEW.user_id, NEW.type, NEW.event_id);
  END IF;

  RETURN NEW;
END;
$$;
