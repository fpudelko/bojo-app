-- Usuwanie konta, które działa zawsze, i wylogowanie z Apple przy usuwaniu.
--
-- DLACZEGO
--   1. `delete_account()` kończyło się błędem klucza obcego u każdego, kto
--      wpisał wynik meczu, dopisał kogoś do składu, nadał komuś uprawnienia
--      albo zgłosił nieobecność: te wiersze należą do innych i trzymają jego
--      identyfikator bez ON DELETE. Człowiek widział błąd i konto zostawało.
--      Wymaga tego RODO, App Store (5.1.1) i Google Play.
--   2. Apple wymaga, żeby usunięcie konta cofnęło też „Zaloguj się z Apple”.
--      Do cofnięcia potrzebny jest token, który Apple wydaje tylko raz, przy
--      logowaniu, więc trzeba go przechować. Bez klucza aplikacji (jest tylko
--      na serwerze) token jest bezużyteczny.
--
-- Logowanie przez Apple jest wyłączone (NEXT_PUBLIC_APPLE_LOGOWANIE), tabela
-- czeka pusta. Plik można puścić drugi raz.

CREATE TABLE IF NOT EXISTS apple_tokeny (
  user_id    UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token      TEXT NOT NULL CHECK (char_length(token) BETWEEN 10 AND 4096),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE apple_tokeny IS
  'Token z logowania przez Apple, potrzebny wyłącznie do cofnięcia dostępu przy usuwaniu konta. Dostęp tylko przez funkcje.';
ALTER TABLE apple_tokeny ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON apple_tokeny FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION zapisz_token_apple(p_token TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Zaloguj się.'; END IF;
  INSERT INTO apple_tokeny (user_id, token) VALUES (auth.uid(), p_token)
  ON CONFLICT (user_id) DO UPDATE SET token = EXCLUDED.token, updated_at = now();
END;
$$;
REVOKE EXECUTE ON FUNCTION zapisz_token_apple(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION zapisz_token_apple(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION moj_token_apple()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT token FROM apple_tokeny WHERE user_id = auth.uid() $$;
REVOKE EXECUTE ON FUNCTION moj_token_apple() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION moj_token_apple() TO authenticated;

-- Ciało z `166`, dołożone: odpięcie od wierszy, które należą do innych.
CREATE OR REPLACE FUNCTION public.delete_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  -- Anonymise personal data in event_participants (keep event history, lose identity)
  UPDATE public.event_participants
  SET user_id   = NULL,
      name      = 'Usunięty użytkownik',
      phone     = NULL,
      added_by  = NULL
  WHERE user_id = uid;

  -- Rows that belong to other people but remember who wrote them.
  UPDATE public.event_participants SET added_by = NULL WHERE added_by = uid;
  UPDATE public.match_results SET recorded_by = NULL WHERE recorded_by = uid;
  UPDATE public.player_reports SET reporter_id = NULL WHERE reporter_id = uid;
  UPDATE public.event_delegates d
  SET granted_by = e.organizer_id
  FROM public.events e
  WHERE e.id = d.event_id AND d.granted_by = uid AND e.organizer_id <> uid;
  DELETE FROM public.bookings WHERE user_id = uid;

  -- Anonymise organizer name in events (keep events visible)
  UPDATE public.events
  SET organizer_name = 'Usunięty użytkownik'
  WHERE organizer_id = uid;

  -- The photo is removed by the app before this call: Supabase does not let
  -- SQL delete files from Storage.
  DELETE FROM public.profiles WHERE id = uid;

  -- Delete auth user — Supabase cascades to auth-linked data
  DELETE FROM auth.users WHERE id = uid;
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_account() TO authenticated;
