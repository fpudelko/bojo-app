-- 242: sparingi, krok 2: składy obu drużyn.
--
-- KTO MA SKŁAD. Ogłaszający od razu (zbiera ludzi, zanim znajdzie się rywal),
-- rywal od akceptacji. Skład powstaje i znika wyzwalaczem razem ze stanem sparingu
-- i zgłoszenia, więc żadna funkcja z `241` nie musi o nim pamiętać.
--
-- GRANICA (decyzja właściciela): drużyny NIE widzą nawzajem składu ani liczby
-- zapisanych. Dlatego nic z tych tabel nie czyta się przez API, a funkcje oddają
-- wyłącznie SKŁAD PYTAJĄCEGO albo ten, do którego ma tajny link.
--
-- LINK DLA SWOICH to `kod` składu, inny niż adres sparingu: adres dostaje rywal,
-- kod dostają swoi. Kod nie leży w `sparingi`, bo tę tabelę czyta każdy.
--
-- `miejsc` NULL = bez limitu (sparing z formatem „Inny”). Rezerwy nie ma: przy
-- pełnym składzie kapitan podnosi limit.
--
-- Migracja tylko DOKŁADA i jest IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Tabele
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sparing_sklady (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sparing_id    UUID NOT NULL REFERENCES sparingi(id) ON DELETE CASCADE,
  -- NULL = drużyna ogłaszającego, inaczej przyjęty rywal.
  zgloszenie_id UUID UNIQUE REFERENCES sparing_zgloszenia(id) ON DELETE CASCADE,
  kod           TEXT NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 20),
  miejsc        SMALLINT CHECK (miejsc BETWEEN 1 AND 40),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sparing_sklady_sparing_idx ON sparing_sklady (sparing_id);
CREATE UNIQUE INDEX IF NOT EXISTS sparing_sklad_ogloszenia ON sparing_sklady (sparing_id) WHERE zgloszenie_id IS NULL;

CREATE TABLE IF NOT EXISTS sparing_zawodnicy (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sklad_id   UUID NOT NULL REFERENCES sparing_sklady(id) ON DELETE CASCADE,
  sparing_id UUID NOT NULL REFERENCES sparingi(id) ON DELETE CASCADE,
  -- NULL = osoba bez konta, dopisana przez kapitana; wtedy mówi `imie`.
  user_id    UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  imie       TEXT CHECK (char_length(imie) BETWEEN 2 AND 60),
  gra        BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Jedna osoba gra najwyżej w jednej z dwóch drużyn.
  UNIQUE (sparing_id, user_id),
  CHECK ((user_id IS NULL) <> (imie IS NULL))
);
CREATE INDEX IF NOT EXISTS sparing_zawodnicy_sklad_idx ON sparing_zawodnicy (sklad_id);
CREATE INDEX IF NOT EXISTS sparing_zawodnicy_user_idx ON sparing_zawodnicy (user_id);

CREATE TABLE IF NOT EXISTS sparing_wiadomosci (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sklad_id   UUID NOT NULL REFERENCES sparing_sklady(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_name  TEXT NOT NULL,
  body       TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sparing_wiadomosci_sklad_idx ON sparing_wiadomosci (sklad_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sparing_wiadomosci_user_idx ON sparing_wiadomosci (user_id);

ALTER TABLE sparing_sklady ENABLE ROW LEVEL SECURITY;
ALTER TABLE sparing_zawodnicy ENABLE ROW LEVEL SECURITY;
ALTER TABLE sparing_wiadomosci ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON sparing_sklady, sparing_zawodnicy, sparing_wiadomosci FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Czyj to skład
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sparing_kapitan(p_sklad UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE WHEN k.zgloszenie_id IS NULL THEN s.organizator_id ELSE z.user_id END
    FROM sparing_sklady k JOIN sparingi s ON s.id = k.sparing_id
    LEFT JOIN sparing_zgloszenia z ON z.id = k.zgloszenie_id WHERE k.id = p_sklad;
$$;

CREATE OR REPLACE FUNCTION sparing_nazwa_skladu(p_sklad UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(z.druzyna, s.druzyna)
    FROM sparing_sklady k JOIN sparingi s ON s.id = k.sparing_id
    LEFT JOIN sparing_zgloszenia z ON z.id = k.zgloszenie_id WHERE k.id = p_sklad;
$$;

-- Skład, w którym jestem kapitanem albo gram. NULL dla wszystkich innych.
CREATE OR REPLACE FUNCTION moj_sklad_sparingu(p_sparing UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT k.id FROM sparing_sklady k
   WHERE k.sparing_id = p_sparing AND sparingi_dostepne() AND auth.uid() IS NOT NULL
     AND (sparing_kapitan(k.id) = auth.uid()
          OR EXISTS (SELECT 1 FROM sparing_zawodnicy g WHERE g.sklad_id = k.id AND g.user_id = auth.uid() AND g.gra))
   ORDER BY (sparing_kapitan(k.id) = auth.uid()) DESC LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION sparing_imie(p_user UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT coalesce((SELECT nullif(btrim(display_name), '') FROM profiles WHERE id = p_user), 'Gracz') $$;

-- ---------------------------------------------------------------------------
-- 3. Skład powstaje i znika razem ze stanem sparingu
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION zaloz_sklad_sparingu(p_sparing UUID, p_zgloszenie UUID, p_kapitan UUID, p_miejsc SMALLINT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO sparing_sklady (sparing_id, zgloszenie_id, miejsc) VALUES (p_sparing, p_zgloszenie, p_miejsc)
  ON CONFLICT DO NOTHING RETURNING id INTO v_id;
  IF v_id IS NULL THEN RETURN; END IF;
  -- Kapitan domyślnie gra. Kto był w drugiej drużynie, przechodzi do swojej.
  INSERT INTO sparing_zawodnicy (sklad_id, sparing_id, user_id) VALUES (v_id, p_sparing, p_kapitan)
  ON CONFLICT (sparing_id, user_id) DO UPDATE SET sklad_id = EXCLUDED.sklad_id, gra = true, created_at = now();
END;
$$;

-- Gracze składów z kontem, bez kapitanów: ci mają powiadomienia z `241`.
CREATE OR REPLACE FUNCTION powiadom_sklady_sparingu(p_sparing UUID, p_typ TEXT, p_tytul TEXT, p_tresc TEXT,
                                                    p_link UUID, p_sklad UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  INSERT INTO notifications (user_id, type, title, body, sparing_id)
  -- `p_typ`: 'sparing_zmiana' albo 'sparing_odwolany'.
  SELECT g.user_id, p_typ, p_tytul, p_tresc, p_link
    FROM sparing_zawodnicy g
   WHERE g.sparing_id = p_sparing AND g.gra AND g.user_id IS NOT NULL
     AND (p_sklad IS NULL OR g.sklad_id = p_sklad)
     AND g.user_id IS DISTINCT FROM sparing_kapitan(g.sklad_id);
$$;

CREATE OR REPLACE FUNCTION sparing_pilnuj_skladow()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_rywal TEXT;
  v_tytul TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM zaloz_sklad_sparingu(NEW.id, NULL, NEW.organizator_id, NEW.na_strone);
    RETURN NEW;
  END IF;

  SELECT druzyna INTO v_rywal FROM sparing_zgloszenia WHERE sparing_id = OLD.id AND status = 'przyjete';
  v_tytul := OLD.druzyna || coalesce(' kontra ' || v_rywal, '');
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'odwolany' AND NOT sparing_minal(OLD) THEN
      PERFORM powiadom_sklady_sparingu(OLD.id, 'sparing_odwolany', 'Sparing odwołany: ' || v_tytul, sparing_termin(OLD), NULL);
    END IF;
    RETURN OLD;
  END IF;

  -- Zmiana „7 na 7” na „5 na 5” zmienia limit tylko tam, gdzie nikt go nie ruszał.
  IF NEW.na_strone IS DISTINCT FROM OLD.na_strone THEN
    UPDATE sparing_sklady k SET miejsc = CASE WHEN NEW.na_strone IS NULL THEN NULL ELSE
             greatest(NEW.na_strone, (SELECT count(*) FROM sparing_zawodnicy g WHERE g.sklad_id = k.id AND g.gra)) END
     WHERE k.sparing_id = NEW.id AND k.miejsc IS NOT DISTINCT FROM OLD.na_strone;
  END IF;
  IF NEW.status = 'odwolany' AND OLD.status <> 'odwolany' THEN
    PERFORM powiadom_sklady_sparingu(NEW.id, 'sparing_odwolany', 'Sparing odwołany: ' || v_tytul, sparing_termin(NEW), NEW.id);
  ELSIF NEW.status = 'dogadany' AND OLD.status = 'otwarty' THEN
    PERFORM powiadom_sklady_sparingu(NEW.id, 'sparing_zmiana', 'Macie rywala: ' || v_rywal, sparing_termin(NEW), NEW.id,
      (SELECT id FROM sparing_sklady WHERE sparing_id = NEW.id AND zgloszenie_id IS NULL));
  ELSIF (NEW.data, NEW.godzina, NEW.miejsce) IS DISTINCT FROM (OLD.data, OLD.godzina, OLD.miejsce) THEN
    PERFORM powiadom_sklady_sparingu(NEW.id, 'sparing_zmiana', 'Zmiana w sparingu: ' || v_tytul, sparing_termin(NEW), NEW.id);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS sparingi_sklady ON sparingi;
CREATE TRIGGER sparingi_sklady AFTER INSERT OR UPDATE ON sparingi FOR EACH ROW EXECUTE FUNCTION sparing_pilnuj_skladow();
DROP TRIGGER IF EXISTS sparingi_sklady_usuniecie ON sparingi;
CREATE TRIGGER sparingi_sklady_usuniecie BEFORE DELETE ON sparingi FOR EACH ROW EXECUTE FUNCTION sparing_pilnuj_skladow();

CREATE OR REPLACE FUNCTION sparing_sklad_rywala()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status = 'przyjete' AND OLD.status <> 'przyjete' THEN
    PERFORM zaloz_sklad_sparingu(NEW.sparing_id, NEW.id, NEW.user_id, (SELECT na_strone FROM sparingi WHERE id = NEW.sparing_id));
  ELSIF OLD.status = 'przyjete' AND NEW.status <> 'przyjete' THEN
    DELETE FROM sparing_sklady WHERE zgloszenie_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS sparing_zgloszenia_sklad ON sparing_zgloszenia;
CREATE TRIGGER sparing_zgloszenia_sklad AFTER UPDATE OF status ON sparing_zgloszenia FOR EACH ROW EXECUTE FUNCTION sparing_sklad_rywala();

-- Rywal zrezygnował: jego ludzie też muszą wiedzieć. Gdy znika cały sparing,
-- jego wiersza już nie ma, a graczom powiedział o tym wyzwalacz wyżej.
CREATE OR REPLACE FUNCTION sparing_sklad_po_rezygnacji()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v sparingi%ROWTYPE;
BEGIN
  SELECT * INTO v FROM sparingi WHERE id = OLD.sparing_id;
  IF FOUND AND v.status <> 'odwolany' AND NOT sparing_minal(v) THEN
    INSERT INTO notifications (user_id, type, title, body)
    SELECT g.user_id, 'sparing_odwolany', 'Nie gracie sparingu z ' || v.druzyna, sparing_termin(v)
      FROM sparing_zawodnicy g LEFT JOIN sparing_zgloszenia z ON z.id = OLD.zgloszenie_id
     WHERE g.sklad_id = OLD.id AND g.gra AND g.user_id IS NOT NULL AND g.user_id IS DISTINCT FROM z.user_id
       AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = g.user_id);
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS sparing_sklady_usuniecie ON sparing_sklady;
CREATE TRIGGER sparing_sklady_usuniecie BEFORE DELETE ON sparing_sklady FOR EACH ROW EXECUTE FUNCTION sparing_sklad_po_rezygnacji();

-- Sparingi z kroku 1 dostają składy wstecz.
SELECT zaloz_sklad_sparingu(id, NULL, organizator_id, na_strone) FROM sparingi;
SELECT zaloz_sklad_sparingu(z.sparing_id, z.id, z.user_id, s.na_strone)
  FROM sparing_zgloszenia z JOIN sparingi s ON s.id = z.sparing_id WHERE z.status = 'przyjete';

-- ---------------------------------------------------------------------------
-- 4. Skład: odczyt i zapisy
-- ---------------------------------------------------------------------------
-- Mój skład, a dla kogoś z linkiem dla swoich ten, do którego link prowadzi.
CREATE OR REPLACE FUNCTION sparing_sklad(p_sparing UUID, p_kod TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ja  UUID := auth.uid();
  k     sparing_sklady%ROWTYPE;
  v_kap UUID;
BEGIN
  IF NOT sparingi_dostepne() THEN RETURN NULL; END IF;
  SELECT * INTO k FROM sparing_sklady WHERE id = moj_sklad_sparingu(p_sparing);
  IF NOT FOUND THEN
    SELECT * INTO k FROM sparing_sklady WHERE sparing_id = p_sparing AND kod = p_kod;
    IF NOT FOUND THEN RETURN NULL; END IF;
  END IF;
  v_kap := sparing_kapitan(k.id);
  RETURN jsonb_build_object(
    'nazwa', sparing_nazwa_skladu(k.id), 'kod', k.kod, 'miejsc', k.miejsc,
    'rywal', k.zgloszenie_id IS NOT NULL,
    'kapitan', sparing_imie(v_kap),
    'jestem_kapitanem', coalesce(v_kap = v_ja, false),
    'moja_odpowiedz', (SELECT CASE WHEN gra THEN 'gra' ELSE 'nie' END FROM sparing_zawodnicy WHERE sklad_id = k.id AND user_id = v_ja),
    'zawodnicy', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', g.id, 'user_id', g.user_id, 'imie', coalesce(g.imie, sparing_imie(g.user_id)),
               'avatar', p.avatar_url, 'kapitan', coalesce(g.user_id = v_kap, false))
             ORDER BY (g.user_id IS NOT DISTINCT FROM v_kap) DESC, g.created_at)
        FROM sparing_zawodnicy g LEFT JOIN profiles p ON p.id = g.user_id WHERE g.sklad_id = k.id AND g.gra), '[]'::jsonb),
    -- Kto odmówił, wie tylko kapitan.
    'nie_graja', CASE WHEN v_kap = v_ja THEN coalesce((
      SELECT jsonb_agg(sparing_imie(g.user_id) ORDER BY g.created_at)
        FROM sparing_zawodnicy g WHERE g.sklad_id = k.id AND NOT g.gra AND g.user_id IS DISTINCT FROM v_kap), '[]'::jsonb) ELSE '[]'::jsonb END);
END;
$$;

-- Skład, w którym jeszcze można coś zmienić, zablokowany na czas zapisu.
CREATE OR REPLACE FUNCTION sparing_sklad_do_zmiany(p_sklad UUID)
RETURNS sparing_sklady
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  k sparing_sklady%ROWTYPE;
  v sparingi%ROWTYPE;
BEGIN
  SELECT * INTO k FROM sparing_sklady WHERE id = p_sklad FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ten link do składu już nie działa. Poproś kapitana o nowy.'; END IF;
  SELECT * INTO v FROM sparingi WHERE id = k.sparing_id;
  IF v.status = 'odwolany' THEN RAISE EXCEPTION 'Ten sparing jest odwołany.'; END IF;
  IF sparing_minal(v) THEN RAISE EXCEPTION 'Ten sparing już się odbył.'; END IF;
  RETURN k;
END;
$$;

CREATE OR REPLACE FUNCTION sparing_wymagaj_miejsca(k sparing_sklady)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (SELECT count(*) FROM sparing_zawodnicy WHERE sklad_id = k.id AND gra) >= k.miejsc THEN
    RAISE EXCEPTION 'Skład jest już pełny.';
  END IF;
END;
$$;

-- „Dołącz” / „Nie mogę” / „Wypisz się”. Kapitan też może nie grać.
CREATE OR REPLACE FUNCTION odpowiedz_na_sklad(p_sparing UUID, p_gra BOOLEAN, p_kod TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ja   UUID := auth.uid();
  k      sparing_sklady%ROWTYPE;
  v_kap  UUID;
  v_gral BOOLEAN;
  v_tytul TEXT;
BEGIN
  IF v_ja IS NULL OR NOT sparingi_dostepne() THEN RAISE EXCEPTION 'Zaloguj się, żeby dołączyć do składu.'; END IF;
  k := sparing_sklad_do_zmiany(coalesce(moj_sklad_sparingu(p_sparing),
         (SELECT id FROM sparing_sklady WHERE sparing_id = p_sparing AND kod = p_kod)));
  v_kap := sparing_kapitan(k.id);
  IF v_kap <> v_ja AND czy_zablokowani(v_ja, v_kap) THEN RAISE EXCEPTION 'Nie możesz dołączyć do tego składu.'; END IF;
  SELECT gra INTO v_gral FROM sparing_zawodnicy WHERE sklad_id = k.id AND user_id = v_ja;
  IF v_gral IS NOT DISTINCT FROM p_gra THEN RETURN; END IF;
  IF p_gra THEN PERFORM sparing_wymagaj_miejsca(k); END IF;

  -- Odmowa w jednej drużynie nie zamyka drogi do drugiej, stąd zmiana `sklad_id`.
  INSERT INTO sparing_zawodnicy (sklad_id, sparing_id, user_id, gra) VALUES (k.id, p_sparing, v_ja, p_gra)
  ON CONFLICT (sparing_id, user_id) DO UPDATE SET sklad_id = EXCLUDED.sklad_id, gra = EXCLUDED.gra, created_at = now();

  -- Kapitan słyszy o tym, co zmienia jego plan: komplet albo ubytek.
  IF v_kap = v_ja THEN RETURN; END IF;
  IF p_gra AND (SELECT count(*) FROM sparing_zawodnicy WHERE sklad_id = k.id AND gra) = k.miejsc THEN
    v_tytul := 'Macie komplet: ' || sparing_nazwa_skladu(k.id);
  ELSIF NOT p_gra AND v_gral THEN
    v_tytul := sparing_imie(v_ja) || ' jednak nie zagra';
  END IF;
  IF v_tytul IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, body, sparing_id)
    SELECT v_kap, 'sparing_sklad', v_tytul, sparing_termin(s), s.id FROM sparingi s WHERE s.id = p_sparing;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION sparing_moj_jako_kapitan(p_sparing UUID)
RETURNS sparing_sklady
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID := moj_sklad_sparingu(p_sparing);
BEGIN
  IF v_id IS NULL OR sparing_kapitan(v_id) IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Skład układa kapitan.'; END IF;
  RETURN sparing_sklad_do_zmiany(v_id);
END;
$$;

CREATE OR REPLACE FUNCTION dopisz_do_skladu(p_sparing UUID, p_imie TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  k      sparing_sklady%ROWTYPE;
  v_imie TEXT := btrim(coalesce(p_imie, ''));
BEGIN
  k := sparing_moj_jako_kapitan(p_sparing);
  IF char_length(v_imie) NOT BETWEEN 2 AND 60 THEN RAISE EXCEPTION 'Podaj imię.'; END IF;
  PERFORM sparing_wymagaj_miejsca(k);
  IF (SELECT count(*) FROM sparing_zawodnicy WHERE sklad_id = k.id) >= 60 THEN RAISE EXCEPTION 'Za dużo osób w składzie.'; END IF;
  INSERT INTO sparing_zawodnicy (sklad_id, sparing_id, imie) VALUES (k.id, p_sparing, v_imie);
END;
$$;

CREATE OR REPLACE FUNCTION usun_ze_skladu(p_sparing UUID, p_zawodnik UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  k      sparing_sklady%ROWTYPE;
  v_user UUID;
BEGIN
  k := sparing_moj_jako_kapitan(p_sparing);
  DELETE FROM sparing_zawodnicy WHERE id = p_zawodnik AND sklad_id = k.id RETURNING user_id INTO v_user;
  IF v_user IS NOT NULL AND v_user <> auth.uid() THEN
    INSERT INTO notifications (user_id, type, title, body, sparing_id)
    SELECT v_user, 'sparing_zmiana', 'Nie jesteś już w składzie ' || sparing_nazwa_skladu(k.id), sparing_termin(s), s.id
      FROM sparingi s WHERE s.id = p_sparing;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION ustaw_miejsca_skladu(p_sparing UUID, p_miejsc INTEGER)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  k sparing_sklady%ROWTYPE;
BEGIN
  k := sparing_moj_jako_kapitan(p_sparing);
  IF p_miejsc IS NULL OR p_miejsc NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'Podaj liczbę od 1 do 40.'; END IF;
  IF p_miejsc < (SELECT count(*) FROM sparing_zawodnicy WHERE sklad_id = k.id AND gra) THEN
    RAISE EXCEPTION 'W składzie jest już więcej osób.';
  END IF;
  UPDATE sparing_sklady SET miejsc = p_miejsc WHERE id = k.id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Rozmowa składu
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION rozmowa_skladu(p_sparing UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(w) ORDER BY w.created_at), '[]'::jsonb) FROM (
    SELECT id, user_id, user_name, body, created_at FROM sparing_wiadomosci
     WHERE sklad_id = moj_sklad_sparingu(p_sparing) AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200) w;
$$;

CREATE OR REPLACE FUNCTION napisz_w_skladzie(p_sparing UUID, p_tresc TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ja    UUID := auth.uid();
  v_sklad UUID := moj_sklad_sparingu(p_sparing);
  w       sparing_wiadomosci%ROWTYPE;
  v_skrot TEXT;
BEGIN
  IF v_sklad IS NULL THEN RAISE EXCEPTION 'Rozmowa jest dla składu tej drużyny.'; END IF;
  IF btrim(coalesce(p_tresc, '')) = '' THEN RAISE EXCEPTION 'Wiadomość nie może być pusta.'; END IF;
  IF (SELECT count(*) FROM sparing_wiadomosci WHERE user_id = v_ja AND created_at > now() - interval '1 minute') >= 20 THEN
    RAISE EXCEPTION 'Za dużo wiadomości naraz. Odczekaj chwilę.';
  END IF;
  INSERT INTO sparing_wiadomosci (sklad_id, user_id, user_name, body)
  VALUES (v_sklad, v_ja, sparing_imie(v_ja), left(btrim(p_tresc), 1000)) RETURNING * INTO w;

  -- Jedno powiadomienie na godzinę i rozmowę, z najnowszą treścią (jak w `122`).
  v_skrot := w.user_name || ': ' || CASE WHEN length(w.body) > 140 THEN left(w.body, 140) || '…' ELSE w.body END;
  WITH odbiorcy AS (
    SELECT g.user_id FROM sparing_zawodnicy g WHERE g.sklad_id = v_sklad AND g.gra AND g.user_id IS NOT NULL
    UNION SELECT sparing_kapitan(v_sklad)
  ), odswiezone AS (
    UPDATE notifications n SET body = v_skrot, created_at = now(), read_at = NULL FROM odbiorcy o
     WHERE n.user_id = o.user_id AND o.user_id <> v_ja AND n.sparing_id = p_sparing AND n.type = 'wiadomosc_w_skladzie'
       AND n.created_at > now() - interval '60 minutes'
    RETURNING n.user_id)
  INSERT INTO notifications (user_id, type, title, body, sparing_id)
  SELECT o.user_id, 'wiadomosc_w_skladzie', 'Skład ' || sparing_nazwa_skladu(v_sklad), v_skrot, p_sparing
    FROM odbiorcy o WHERE o.user_id <> v_ja AND o.user_id NOT IN (SELECT user_id FROM odswiezone);
  RETURN jsonb_build_object('id', w.id, 'user_id', w.user_id, 'user_name', w.user_name, 'body', w.body, 'created_at', w.created_at);
END;
$$;

CREATE OR REPLACE FUNCTION usun_wiadomosc_skladu(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE sparing_wiadomosci SET deleted_at = now() WHERE id = p_id AND user_id = auth.uid() AND deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie udało się usunąć wiadomości.'; END IF;
END;
$$;

-- Wiadomości ze składów, w których jestem: lista `/rozmowy` i plakietka.
CREATE OR REPLACE FUNCTION rozmowy_skladow()
RETURNS TABLE (sparing_id UUID, tytul TEXT, user_id UUID, user_name TEXT, body TEXT, created_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.id, sparing_nazwa_skladu(m.sklad), w.user_id, w.user_name, w.body, w.created_at
    FROM (SELECT DISTINCT x.sparing_id FROM (
            SELECT g.sparing_id FROM sparing_zawodnicy g WHERE g.user_id = auth.uid() AND g.gra
            UNION SELECT o.id FROM sparingi o WHERE o.organizator_id = auth.uid()
            UNION SELECT z.sparing_id FROM sparing_zgloszenia z WHERE z.user_id = auth.uid() AND z.status = 'przyjete') x) moje
    JOIN sparingi s ON s.id = moje.sparing_id AND s.status <> 'odwolany' AND (s.data IS NULL OR s.data >= teraz_pl()::date)
   CROSS JOIN LATERAL (SELECT moj_sklad_sparingu(s.id) AS sklad) m
    JOIN sparing_wiadomosci w ON w.sklad_id = m.sklad AND w.deleted_at IS NULL
   WHERE auth.uid() IS NOT NULL AND sparingi_dostepne()
   ORDER BY w.created_at DESC;
$$;

-- Ciało z `206`, dołożona gałąź `sklady`.
CREATE OR REPLACE FUNCTION public.nieprzeczytane_rozmowy(widziano jsonb DEFAULT '{}'::jsonb)
RETURNS TABLE (typ text, id uuid, tytul text, ile integer, najnowsza timestamptz)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH ja AS (
    SELECT auth.uid() AS uid
  ),
  moje_mecze AS (
    SELECT e.id,
           coalesce(nullif(btrim(e.title), ''), coalesce(e.sport, 'Mecz') || ' · ' || e.event_date::text) AS tytul
      FROM events e, ja
     WHERE ja.uid IS NOT NULL
       AND e.status <> 'cancelled'
       AND e.event_date >= (now() AT TIME ZONE 'UTC')::date
       AND (
         e.organizer_id = ja.uid
         OR EXISTS (
           SELECT 1 FROM event_participants p
            WHERE p.event_id = e.id
              AND p.user_id = ja.uid
              AND p.pending_approval IS NOT TRUE
              AND p.rsvp IS DISTINCT FROM 'maybe'
         )
       )
  ),
  mecze AS (
    SELECT 'mecz'::text AS typ, m.id, m.tytul,
           count(*) FILTER (
             WHERE c.user_id IS DISTINCT FROM ja.uid
               AND (x.w IS NULL OR date_trunc('milliseconds', c.created_at) > x.w)
           )::int AS ile,
           max(c.created_at) AS najnowsza
      FROM moje_mecze m
      JOIN event_comments c ON c.event_id = m.id AND c.deleted_at IS NULL
     CROSS JOIN ja
     CROSS JOIN LATERAL (
       SELECT (widziano ->> ('bojo:rozmowa-widziano:' || m.id::text))::timestamptz AS w
     ) x
     GROUP BY m.id, m.tytul
  ),
  ekipy AS (
    SELECT 'grupa'::text AS typ, g.id, g.name AS tytul,
           count(*) FILTER (
             WHERE gp.user_id IS DISTINCT FROM ja.uid
               AND (x.w IS NULL OR date_trunc('milliseconds', gp.created_at) > x.w)
           )::int AS ile,
           max(gp.created_at) AS najnowsza
      FROM ja
      JOIN group_members gm ON gm.user_id = ja.uid
      JOIN groups g ON g.id = gm.group_id
      JOIN group_posts gp ON gp.group_id = g.id AND gp.deleted_at IS NULL
     CROSS JOIN LATERAL (
       SELECT (widziano ->> ('bojo:tablica-widziano:' || g.id::text))::timestamptz AS w
     ) x
     GROUP BY g.id, g.name
  ),
  dm AS (
    SELECT d.low_user_id, d.high_user_id,
           CASE WHEN d.low_user_id = ja.uid THEN d.high_user_id ELSE d.low_user_id END AS drugi,
           d.sender_id, d.sender_name, d.created_at
      FROM ja
      JOIN dm_messages d ON (d.low_user_id = ja.uid OR d.high_user_id = ja.uid)
     WHERE d.deleted_at IS NULL
  ),
  prywatne AS (
    SELECT 'dm'::text AS typ, dm.drugi AS id,
           -- Nazwa z profilu, nie z `sender_name` (zapisana w chwili wysyłki);
           -- bez profilu: imię z ostatniej wiadomości — jak `wszystkieRozmowyDm()`.
           CASE WHEN pr.id IS NOT NULL THEN coalesce(pr.display_name, 'Gracz')
                ELSE coalesce((array_agg(dm.sender_name ORDER BY dm.created_at DESC))[1], 'Gracz')
           END AS tytul,
           count(*) FILTER (
             WHERE dm.sender_id IS DISTINCT FROM ja.uid
               AND (x.w IS NULL OR date_trunc('milliseconds', dm.created_at) > x.w)
           )::int AS ile,
           max(dm.created_at) AS najnowsza
      FROM dm
     CROSS JOIN ja
      LEFT JOIN profiles pr ON pr.id = dm.drugi
     CROSS JOIN LATERAL (
       SELECT (widziano ->> ('bojo:rozmowa-widziano:dm:' || dm.low_user_id::text || ':' || dm.high_user_id::text))::timestamptz AS w
     ) x
     GROUP BY dm.drugi, pr.id, pr.display_name
  ),
  sklady AS (
    SELECT 'sparing'::text AS typ, r.sparing_id AS id, r.tytul,
           count(*) FILTER (
             WHERE r.user_id IS DISTINCT FROM ja.uid
               AND (x.w IS NULL OR date_trunc('milliseconds', r.created_at) > x.w)
           )::int AS ile,
           max(r.created_at) AS najnowsza
      FROM rozmowy_skladow() r
     CROSS JOIN ja
     CROSS JOIN LATERAL (
       SELECT (widziano ->> ('bojo:rozmowa-widziano:' || r.sparing_id::text))::timestamptz AS w
     ) x
     GROUP BY r.sparing_id, r.tytul
  )
  SELECT r.typ, r.id, r.tytul, r.ile, r.najnowsza
    FROM (
      SELECT * FROM mecze
      UNION ALL SELECT * FROM ekipy
      UNION ALL SELECT * FROM prywatne
      UNION ALL SELECT * FROM sklady
    ) r
   WHERE r.ile > 0
   ORDER BY r.najnowsza DESC;
$$;

-- ---------------------------------------------------------------------------
-- 6. „Moje sparingi” widzi też zawodnik
-- ---------------------------------------------------------------------------
-- Ciało z `241` plus `gram` i `ile_brakuje` (to drugie tylko dla kapitana).
CREATE OR REPLACE FUNCTION moje_sparingi()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(jsonb_agg(w.j ORDER BY w.data NULLS LAST, w.godzina), '[]'::jsonb) FROM (
    SELECT s.data, s.godzina, to_jsonb(s) || jsonb_build_object(
             'moje_zgloszenie', z.status,
             'gram', coalesce(g.gra, false),
             'rywal', CASE WHEN s.organizator_id = auth.uid() OR z.status = 'przyjete' OR g.gra
                           THEN (SELECT r.druzyna FROM sparing_zgloszenia r WHERE r.sparing_id = s.id AND r.status = 'przyjete') END,
             'ile_brakuje', CASE WHEN s.organizator_id = auth.uid() OR z.status = 'przyjete' THEN (
                SELECT greatest(k.miejsc - (SELECT count(*) FROM sparing_zawodnicy i WHERE i.sklad_id = k.id AND i.gra), 0)
                  FROM sparing_sklady k WHERE k.sparing_id = s.id
                   AND k.zgloszenie_id IS NOT DISTINCT FROM CASE WHEN s.organizator_id = auth.uid() THEN NULL ELSE z.id END) END,
             'ile_czeka', CASE WHEN s.organizator_id = auth.uid() AND s.status = 'otwarty'
                               THEN (SELECT count(*) FROM sparing_zgloszenia c WHERE c.sparing_id = s.id AND c.status = 'czeka') ELSE 0 END) AS j
      FROM sparingi s
      LEFT JOIN sparing_zgloszenia z ON z.sparing_id = s.id AND z.user_id = auth.uid()
      LEFT JOIN sparing_zawodnicy g ON g.sparing_id = s.id AND g.user_id = auth.uid()
     WHERE sparingi_dostepne() AND s.status <> 'odwolany' AND NOT sparing_minal(s)
       AND (s.organizator_id = auth.uid() OR z.status IN ('czeka', 'przyjete') OR g.gra)) w;
$$;

-- ---------------------------------------------------------------------------
-- 7. Uprawnienia: domyślnie nic, jawnie tylko wejścia
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION sparing_kapitan(UUID), sparing_nazwa_skladu(UUID), moj_sklad_sparingu(UUID), sparing_imie(UUID),
  zaloz_sklad_sparingu(UUID, UUID, UUID, SMALLINT), powiadom_sklady_sparingu(UUID, TEXT, TEXT, TEXT, UUID, UUID),
  sparing_pilnuj_skladow(), sparing_sklad_rywala(), sparing_sklad_po_rezygnacji(), sparing_sklad(UUID, TEXT),
  sparing_sklad_do_zmiany(UUID), sparing_wymagaj_miejsca(sparing_sklady), odpowiedz_na_sklad(UUID, BOOLEAN, TEXT),
  sparing_moj_jako_kapitan(UUID), dopisz_do_skladu(UUID, TEXT), usun_ze_skladu(UUID, UUID),
  ustaw_miejsca_skladu(UUID, INTEGER), rozmowa_skladu(UUID), napisz_w_skladzie(UUID, TEXT), usun_wiadomosc_skladu(UUID),
  rozmowy_skladow()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION sparing_sklad(UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION odpowiedz_na_sklad(UUID, BOOLEAN, TEXT), dopisz_do_skladu(UUID, TEXT), usun_ze_skladu(UUID, UUID),
  ustaw_miejsca_skladu(UUID, INTEGER), rozmowa_skladu(UUID), napisz_w_skladzie(UUID, TEXT), usun_wiadomosc_skladu(UUID),
  rozmowy_skladow() TO authenticated;
