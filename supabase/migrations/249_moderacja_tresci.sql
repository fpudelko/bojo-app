-- 249: zgłaszanie treści, filtr słów i zablokowanie konta.
--
-- DLACZEGO: App Store (1.2) i Google Play przyjmują aplikację z treściami
-- użytkowników tylko wtedy, gdy ma filtr treści, zgłaszanie, blokowanie osób
-- i kogoś, kto na zgłoszenia reaguje. Do dziś zgłosić dało się wyłącznie osobę
-- z rozmowy prywatnej (`user_reports`, `125`), a tych zgłoszeń nikt nie widział.
--
--   1. `zgloszenia_tresci`: jedna kolejka na wszystko. Zapisuje ją tylko funkcja
--      `zglos_tresc()`, która sama ustala autora i robi kopię treści, więc autor
--      nie ucieknie przed zgłoszeniem, kasując wpis. Czyta wyłącznie administrator.
--   2. `rozpatrz_zgloszenie_tresci()`: usuń treść, zablokuj konto albo odrzuć.
--   3. Blokada osoby trafia do tej samej kolejki (wymóg Apple), bez dzwonka.
--   4. Filtr słów w wyzwalaczu. DWA POZIOMY: nienawiść i groźby nie przejdą
--      nigdzie, wulgaryzmy tylko tam, gdzie czytają obcy (nazwa meczu, komentarz
--      pod boiskiem). W rozmowie ekipy ludzie przeklinają i filtr by to zepsuł.
--      Sprawdza tylko pole, które się zmieniło: stare wpisy nie blokują edycji.
--
-- Migracja tylko DOKŁADA i jest IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Kolejka
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS zgloszenia_tresci (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  typ             TEXT NOT NULL CHECK (typ IN (
    'komentarz_meczu', 'wpis_ekipy', 'komentarz_obiektu', 'wiadomosc_sparingu', 'wiadomosc_prywatna',
    'profil', 'mecz', 'ekipa', 'sparing', 'turniej', 'zdjecie_turnieju')),
  -- Bez klucza obcego: zgłoszenie ma przeżyć skasowanie treści.
  cel_id          UUID NOT NULL,
  powod           TEXT NOT NULL CHECK (powod IN ('obrazliwe', 'nekanie', 'seksualne', 'spam', 'podszywanie', 'dziecko', 'inne', 'blokada')),
  opis            TEXT CHECK (char_length(opis) <= 500),
  tresc           TEXT,
  adres           TEXT,
  autor_id        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  autor_nazwa     TEXT,
  zglaszajacy_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status          TEXT NOT NULL DEFAULT 'nowe' CHECK (status IN ('nowe', 'zamkniete')),
  decyzja         TEXT CHECK (decyzja IN ('usunieto', 'zablokowano', 'odrzucono')),
  rozpatrzyl      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  rozpatrzone_at  TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS zgloszenia_tresci_kolejka_idx ON zgloszenia_tresci (status, created_at DESC);
CREATE INDEX IF NOT EXISTS zgloszenia_tresci_zglaszajacy_idx ON zgloszenia_tresci (zglaszajacy_id, created_at);
-- Ta sama osoba nie zgłasza dwa razy tego samego, dopóki sprawa jest otwarta.
CREATE UNIQUE INDEX IF NOT EXISTS zgloszenia_tresci_raz ON zgloszenia_tresci (zglaszajacy_id, typ, cel_id) WHERE status = 'nowe';

ALTER TABLE zgloszenia_tresci ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON zgloszenia_tresci FROM anon, authenticated;
GRANT SELECT ON zgloszenia_tresci TO authenticated;
DROP POLICY IF EXISTS "Zgloszenia czyta administrator" ON zgloszenia_tresci;
CREATE POLICY "Zgloszenia czyta administrator" ON zgloszenia_tresci FOR SELECT TO authenticated
  USING ((SELECT public.czy_admin()));

-- ---------------------------------------------------------------------------
-- 2. Zgłoszenie
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION zglos_tresc(p_typ TEXT, p_cel UUID, p_powod TEXT, p_opis TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ja    UUID := auth.uid();
  v_autor UUID;
  v_nazwa TEXT;
  v_tresc TEXT;
  v_adres TEXT;
  v_id    UUID;
BEGIN
  IF v_ja IS NULL THEN RAISE EXCEPTION 'Zaloguj się, żeby zgłosić treść.'; END IF;
  IF p_powod = 'blokada' THEN RAISE EXCEPTION 'Wybierz powód zgłoszenia.'; END IF;
  IF (SELECT count(*) FROM zgloszenia_tresci WHERE zglaszajacy_id = v_ja AND created_at > now() - interval '1 day') >= 30 THEN
    RAISE EXCEPTION 'To już dużo zgłoszeń jak na jeden dzień. Napisz do nas maila, zajmiemy się tym.';
  END IF;

  CASE p_typ
    WHEN 'komentarz_meczu' THEN
      SELECT user_id, user_name, body, '/wydarzenia/' || event_id || '?tab=rozmowa' INTO v_autor, v_nazwa, v_tresc, v_adres
        FROM event_comments WHERE id = p_cel;
    WHEN 'wpis_ekipy' THEN
      SELECT user_id, user_name, body, '/grupy/' || group_id || '?tab=tablica' INTO v_autor, v_nazwa, v_tresc, v_adres
        FROM group_posts WHERE id = p_cel;
    WHEN 'komentarz_obiektu' THEN
      SELECT user_id, user_name, body, '/boisko/' || field_id INTO v_autor, v_nazwa, v_tresc, v_adres
        FROM field_comments WHERE id = p_cel;
    WHEN 'wiadomosc_sparingu' THEN
      SELECT w.user_id, w.user_name, w.body, '/sparingi/' || k.sparing_id INTO v_autor, v_nazwa, v_tresc, v_adres
        FROM sparing_wiadomosci w JOIN sparing_sklady k ON k.id = w.sklad_id WHERE w.id = p_cel;
    WHEN 'wiadomosc_prywatna' THEN
      -- Cudzej rozmowy nie da się zgłosić, więc też nie da się sprawdzić, że istnieje.
      SELECT sender_id, sender_name, content, NULL INTO v_autor, v_nazwa, v_tresc, v_adres
        FROM dm_messages WHERE id = p_cel AND v_ja IN (low_user_id, high_user_id);
    WHEN 'profil' THEN
      SELECT id, display_name, concat_ws(' ', display_name, avatar_url), '/gracz/' || id INTO v_autor, v_nazwa, v_tresc, v_adres
        FROM profiles WHERE id = p_cel;
    WHEN 'mecz' THEN
      SELECT organizer_id, organizer_name, concat_ws(E'\n', coalesce(title, sport), description), '/wydarzenia/' || id
        INTO v_autor, v_nazwa, v_tresc, v_adres FROM events WHERE id = p_cel;
    WHEN 'ekipa' THEN
      SELECT g.created_by, p.display_name, concat_ws(E'\n', g.name, g.description), '/grupy/' || g.id
        INTO v_autor, v_nazwa, v_tresc, v_adres FROM groups g LEFT JOIN profiles p ON p.id = g.created_by WHERE g.id = p_cel;
    WHEN 'sparing' THEN
      SELECT s.organizator_id, p.display_name, concat_ws(E'\n', s.druzyna, s.opis), '/sparingi/' || s.id
        INTO v_autor, v_nazwa, v_tresc, v_adres FROM sparingi s LEFT JOIN profiles p ON p.id = s.organizator_id WHERE s.id = p_cel;
    WHEN 'turniej' THEN
      SELECT t.organizator_id, p.display_name, concat_ws(E'\n', t.nazwa, t.opis), '/turnieje/' || t.id
        INTO v_autor, v_nazwa, v_tresc, v_adres FROM turnieje t LEFT JOIN profiles p ON p.id = t.organizator_id WHERE t.id = p_cel;
    WHEN 'zdjecie_turnieju' THEN
      SELECT z.dodane_przez, p.display_name, z.sciezka, '/turnieje/' || z.turniej_id || '?tab=zdjecia'
        INTO v_autor, v_nazwa, v_tresc, v_adres FROM turniej_zdjecia z LEFT JOIN profiles p ON p.id = z.dodane_przez WHERE z.id = p_cel;
    ELSE RAISE EXCEPTION 'Nieznany rodzaj treści.';
  END CASE;
  IF v_tresc IS NULL THEN RAISE EXCEPTION 'Tej treści już nie ma.'; END IF;
  IF v_autor = v_ja THEN RAISE EXCEPTION 'To Twoja treść. Możesz ją usunąć.'; END IF;

  INSERT INTO zgloszenia_tresci (typ, cel_id, powod, opis, tresc, adres, autor_id, autor_nazwa, zglaszajacy_id)
  VALUES (p_typ, p_cel, p_powod, nullif(left(btrim(coalesce(p_opis, '')), 500), ''), left(v_tresc, 2000), v_adres, v_autor, v_nazwa, v_ja)
  ON CONFLICT (zglaszajacy_id, typ, cel_id) WHERE status = 'nowe' DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, body)
    SELECT p.id, 'admin_zgloszenie_tresci', 'Zgłoszona treść: ' || coalesce(v_nazwa, 'bez nazwy'), left(v_tresc, 140)
      FROM profiles p WHERE p.is_admin;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION zglos_tresc(TEXT, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION zglos_tresc(TEXT, UUID, TEXT, TEXT) TO authenticated;

-- Blokada osoby: wpis do kolejki bez dzwonka. Nie może zatrzymać samej blokady.
CREATE OR REPLACE FUNCTION zapisz_blokade_do_kolejki()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO zgloszenia_tresci (typ, cel_id, powod, tresc, adres, autor_id, autor_nazwa, zglaszajacy_id)
  SELECT 'profil', p.id, 'blokada', p.display_name, '/gracz/' || p.id, p.id, p.display_name, NEW.blocker_id
    FROM profiles p WHERE p.id = NEW.blocked_id
  ON CONFLICT (zglaszajacy_id, typ, cel_id) WHERE status = 'nowe' DO NOTHING;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'zapisz_blokade_do_kolejki: %', SQLERRM;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION zapisz_blokade_do_kolejki() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_blokada_do_kolejki ON user_blocks;
CREATE TRIGGER trg_blokada_do_kolejki AFTER INSERT ON user_blocks
  FOR EACH ROW EXECUTE FUNCTION zapisz_blokade_do_kolejki();

-- Zgłoszenia sprzed tej migracji, których nikt nie widział.
INSERT INTO zgloszenia_tresci (typ, cel_id, powod, opis, tresc, adres, autor_id, autor_nazwa, zglaszajacy_id, created_at)
SELECT 'profil', r.reported_id, 'inne', r.powod, p.display_name, '/gracz/' || r.reported_id, r.reported_id, p.display_name, r.reporter_id, r.created_at
  FROM user_reports r LEFT JOIN profiles p ON p.id = r.reported_id
 WHERE NOT EXISTS (SELECT 1 FROM zgloszenia_tresci z WHERE z.zglaszajacy_id = r.reporter_id AND z.cel_id = r.reported_id AND z.created_at = r.created_at)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. Decyzja administratora
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION rozpatrz_zgloszenie_tresci(p_id UUID, p_decyzja TEXT, p_powod TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v       zgloszenia_tresci%ROWTYPE;
  v_powod TEXT := nullif(left(btrim(coalesce(p_powod, '')), 300), '');
BEGIN
  IF NOT coalesce(czy_admin(), false) THEN RAISE EXCEPTION 'To może zrobić tylko administrator.'; END IF;
  IF p_decyzja NOT IN ('usunieto', 'zablokowano', 'odrzucono') THEN RAISE EXCEPTION 'Nieznana decyzja.'; END IF;
  SELECT * INTO v FROM zgloszenia_tresci WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie ma takiego zgłoszenia.'; END IF;
  IF p_decyzja = 'zablokowano' AND (v.autor_id IS NULL OR EXISTS (SELECT 1 FROM profiles WHERE id = v.autor_id AND is_admin)) THEN
    RAISE EXCEPTION 'Tego konta nie da się zablokować.';
  END IF;

  IF p_decyzja <> 'odrzucono' THEN
    CASE v.typ
      WHEN 'komentarz_meczu'    THEN UPDATE event_comments     SET deleted_at = now() WHERE id = v.cel_id AND deleted_at IS NULL;
      WHEN 'wpis_ekipy'         THEN UPDATE group_posts        SET deleted_at = now() WHERE id = v.cel_id AND deleted_at IS NULL;
      WHEN 'komentarz_obiektu'  THEN UPDATE field_comments     SET deleted_at = now() WHERE id = v.cel_id AND deleted_at IS NULL;
      WHEN 'wiadomosc_sparingu' THEN UPDATE sparing_wiadomosci SET deleted_at = now() WHERE id = v.cel_id AND deleted_at IS NULL;
      WHEN 'wiadomosc_prywatna' THEN UPDATE dm_messages        SET deleted_at = now() WHERE id = v.cel_id AND deleted_at IS NULL;
      -- Zdjęcie znika z konta. Nazwę zmienia już człowiek, bo stoi w składach meczów.
      WHEN 'profil' THEN
        UPDATE profiles SET avatar_url = NULL WHERE id = v.cel_id;
        UPDATE auth.users SET raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'avatar_url' - 'picture' WHERE id = v.cel_id;
      WHEN 'mecz'             THEN DELETE FROM events   WHERE id = v.cel_id;
      WHEN 'ekipa'            THEN DELETE FROM groups   WHERE id = v.cel_id;
      WHEN 'sparing'          THEN DELETE FROM sparingi WHERE id = v.cel_id;
      -- Turniej się chowa (`235`), nie kasuje: wisi na nim praca wielu drużyn.
      WHEN 'turniej'          THEN UPDATE turnieje SET widocznosc = 'ukryty' WHERE id = v.cel_id;
      WHEN 'zdjecie_turnieju' THEN DELETE FROM turniej_zdjecia WHERE id = v.cel_id;
    END CASE;
  END IF;
  -- Sto lat, nie 'infinity': serwer logowania czyta to pole jako zwykłą datę.
  IF p_decyzja = 'zablokowano' THEN
    UPDATE auth.users SET banned_until = now() + interval '100 years' WHERE id = v.autor_id;
  END IF;

  IF p_decyzja = 'usunieto' AND v.autor_id IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, body)
    VALUES (v.autor_id, 'tresc_usunieta', 'Usunęliśmy Twoją treść',
            CASE v.typ WHEN 'profil' THEN 'Zdjęcie profilowe' ELSE '„' || left(v.tresc, 80) || '”' END
              || ' narusza zasady Bojo.' || coalesce(' Powód: ' || v_powod, '') || ' Jeśli się nie zgadzasz, napisz do nas.');
  END IF;

  -- Jedna decyzja zamyka wszystkie zgłoszenia tej samej treści.
  UPDATE zgloszenia_tresci SET status = 'zamkniete', decyzja = p_decyzja, rozpatrzyl = auth.uid(), rozpatrzone_at = now()
   WHERE status = 'nowe' AND (id = p_id OR (typ = v.typ AND cel_id = v.cel_id));

  -- Tyle obiecuje polityka prywatności.
  DELETE FROM zgloszenia_tresci WHERE status = 'zamkniete' AND rozpatrzone_at < now() - interval '2 years';
END;
$$;
REVOKE ALL ON FUNCTION rozpatrz_zgloszenie_tresci(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rozpatrz_zgloszenie_tresci(UUID, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION odblokuj_konto(p_user UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT coalesce(czy_admin(), false) THEN RAISE EXCEPTION 'To może zrobić tylko administrator.'; END IF;
  UPDATE auth.users SET banned_until = NULL WHERE id = p_user;
END;
$$;
REVOKE ALL ON FUNCTION odblokuj_konto(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION odblokuj_konto(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Filtr słów
-- ---------------------------------------------------------------------------
-- `\m` i `\M` to początek i koniec słowa: „zajebisty”, nazwisko Cipiński i „dodać
-- gazu” mają przejść.
CREATE OR REPLACE FUNCTION zakazane_slowa(p_tekst TEXT, p_publiczne BOOLEAN)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT t ~ '\m(czarnuch|nigger|nigga|faggot|ciapat(y|e|ych|ym)\M|heil hitler|sieg heil|zyd\w* do gazu|(jebac|zabic|wybic) (wszystkich )?(zyd|ukrain|cygan|ciapat|pedal|murzyn|arab)|zabij sie|powies sie|zabije (cie|was)\M|zgwalc)'
      OR (p_publiczne AND t ~ '\m(kurw|chuj|huj(e|a|owy|owa|owe|ow)?\M|pierdol|spierdal|wypierdal|opierdal|jeba[clnj]|jebie|jebie?sz|pojeb|wyjeb|rozjeb|zjeb|pizd|cip(a|y|e|ka|ki)\M|kutas(y|a|ow|em)?\M|dziwk|skurwysyn|skurwiel)')
    FROM (SELECT translate(lower(coalesce(p_tekst, '')), 'ąćęłńóśźż@$013', 'acelnoszzasoie') AS t) x;
$$;

-- Argumenty wyzwalacza: 'publiczne' albo 'rozmowa', dalej nazwy kolumn.
CREATE OR REPLACE FUNCTION pilnuj_tresci()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_nowe  JSONB := to_jsonb(NEW);
  v_stare JSONB := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
  i       INT;
BEGIN
  FOR i IN 1 .. TG_NARGS - 1 LOOP
    CONTINUE WHEN v_nowe ->> TG_ARGV[i] IS NULL OR v_nowe ->> TG_ARGV[i] IS NOT DISTINCT FROM v_stare ->> TG_ARGV[i];
    -- Token zablokowanego konta żyje jeszcze do godziny.
    IF EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND banned_until > now()) THEN
      RAISE EXCEPTION 'To konto jest zablokowane.';
    END IF;
    IF zakazane_slowa(v_nowe ->> TG_ARGV[i], TG_ARGV[0] = 'publiczne') THEN
      RAISE EXCEPTION 'Są tu słowa, których nie publikujemy w Bojo. Zmień je i spróbuj jeszcze raz.';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION pilnuj_tresci() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  w RECORD;
BEGIN
  FOR w IN SELECT * FROM (VALUES
    ('events',               'publiczne', ARRAY['title', 'description', 'custom_location_name', 'notatka_odwolania']),
    ('groups',               'publiczne', ARRAY['name', 'description']),
    ('field_comments',       'publiczne', ARRAY['body']),
    ('sparingi',             'publiczne', ARRAY['druzyna', 'miejsce', 'opis']),
    ('sparing_zgloszenia',   'publiczne', ARRAY['druzyna', 'wiadomosc']),
    ('turnieje',             'publiczne', ARRAY['nazwa', 'opis', 'regulamin', 'ekran_komunikat']),
    ('turniej_druzyny',      'publiczne', ARRAY['nazwa']),
    ('turniej_ogloszenia',   'publiczne', ARRAY['tresc']),
    ('event_comments',       'rozmowa',   ARRAY['body']),
    ('event_team_messages',  'rozmowa',   ARRAY['body']),
    ('group_posts',          'rozmowa',   ARRAY['body']),
    ('sparing_wiadomosci',   'rozmowa',   ARRAY['body']),
    ('dm_messages',          'rozmowa',   ARRAY['content'])
  ) AS x(tabela, poziom, kolumny) LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_pilnuj_tresci ON %I', w.tabela);
    EXECUTE format('CREATE TRIGGER trg_pilnuj_tresci BEFORE INSERT OR UPDATE OF %s ON %I FOR EACH ROW EXECUTE FUNCTION pilnuj_tresci(%L, %s)',
      (SELECT string_agg(quote_ident(k), ', ') FROM unnest(w.kolumny) k), w.tabela, w.poziom,
      (SELECT string_agg(quote_literal(k), ', ') FROM unnest(w.kolumny) k));
  END LOOP;
END $$;
-- Nazwa konta tylko przy zmianie: odmowa przy zakładaniu konta wywróciłaby
-- rejestrację komunikatem, którego nikt nie zrozumie.
DROP TRIGGER IF EXISTS trg_pilnuj_tresci ON profiles;
CREATE TRIGGER trg_pilnuj_tresci BEFORE UPDATE OF display_name ON profiles
  FOR EACH ROW EXECUTE FUNCTION pilnuj_tresci('publiczne', 'display_name');
