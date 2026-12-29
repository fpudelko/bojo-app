-- 244: sparingi: do składu bez konta i przypomnienie dzień przed (decyzje
-- właściciela 2026-12-29).
--
-- BEZ KONTA. Kto ma link dla swoich (`kod` składu), podaje imię i dołącza. Dostaje
-- tajny `token`, którym tylko on może się wypisać albo przenieść wpis na swoje konto.
-- E-mail jest opcjonalny i służy wyłącznie wiadomościom o tym sparingu; nikt go nie
-- widzi, także kapitan. Kto widzi sparingi, dalej mówi `sparingi_dostepne()`: dopóki
-- są tylko dla administratorów, wejście bez konta czeka razem z resztą.
--
-- PRZYPOMNIENIE raz na dany termin (`przypomniano` = data, o której przypomniano),
-- więc przełożony sparing przypomina się jeszcze raz. Zawodnikom tylko, gdy jest
-- rywal; kapitanowi także bez rywala, bo to on ma wtedy coś do zrobienia.
--
-- Migracja tylko DOKŁADA i jest IDEMPOTENTNA.

ALTER TABLE sparing_zawodnicy ADD COLUMN IF NOT EXISTS email TEXT CHECK (char_length(email) <= 200);
ALTER TABLE sparing_zawodnicy ADD COLUMN IF NOT EXISTS token UUID;
ALTER TABLE sparing_zawodnicy ADD COLUMN IF NOT EXISTS przypomniano DATE;
CREATE UNIQUE INDEX IF NOT EXISTS sparing_zawodnicy_token_idx ON sparing_zawodnicy (token) WHERE token IS NOT NULL;
-- Potwierdzenie idzie na adres wpisany przez nieznajomego, więc ma sufit na skład.
ALTER TABLE sparing_sklady ADD COLUMN IF NOT EXISTS potwierdzen SMALLINT NOT NULL DEFAULT 0;

-- ---------------------------------------------------------------------------
-- 1. Poczta do osoby bez konta
-- ---------------------------------------------------------------------------
-- Jak `wyslij_mail_do_goscia()` (133): bez konfiguracji cicho nic nie robi, a awaria
-- poczty nie wywraca odwołania sparingu.
CREATE OR REPLACE FUNCTION sparing_mail(p_zawodnik UUID, p_temat TEXT, p_tresc TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT := (SELECT wartosc FROM konfiguracja_poczty WHERE klucz = 'url');
  v_sekret TEXT := (SELECT wartosc FROM konfiguracja_poczty WHERE klucz = 'sekret');
  v        RECORD;
BEGIN
  IF v_url IS NULL OR v_sekret IS NULL THEN RETURN; END IF;
  SELECT g.email, g.imie, g.token, k.kod, s.id AS sparing_id, sparing_termin(s) AS termin, sparing_nazwa_skladu(k.id) AS druzyna
    INTO v
    FROM sparing_zawodnicy g JOIN sparing_sklady k ON k.id = g.sklad_id JOIN sparingi s ON s.id = g.sparing_id
   WHERE g.id = p_zawodnik AND g.email IS NOT NULL AND g.user_id IS NULL;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object('powod', 'sparing', 'email', v.email, 'imie', v.imie, 'tytul', p_temat, 'tresc', p_tresc,
                 'druzyna', v.druzyna, 'termin', v.termin, 'sparing_id', v.sparing_id, 'kod', v.kod, 'token', v.token));
EXCEPTION WHEN OTHERS THEN
  RETURN;
END;
$$;

-- Jak w `242`, a do tego osoby bez konta mailem.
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
  SELECT sparing_mail(g.id, p_tytul, CASE WHEN p_typ = 'sparing_odwolany' THEN 'Nie przyjeżdżaj na boisko.' END)
    FROM sparing_zawodnicy g
   WHERE g.sparing_id = p_sparing AND g.email IS NOT NULL AND (p_sklad IS NULL OR g.sklad_id = p_sklad);
$$;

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
    PERFORM sparing_mail(g.id, 'Nie gracie sparingu z ' || v.druzyna, 'Nie przyjeżdżaj na boisko.')
      FROM sparing_zawodnicy g WHERE g.sklad_id = OLD.id AND g.email IS NOT NULL;
  END IF;
  RETURN OLD;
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
  PERFORM sparing_mail(id, 'Nie jesteś już w składzie ' || sparing_nazwa_skladu(k.id), 'Kapitan usunął Cię ze składu na ten sparing.')
    FROM sparing_zawodnicy WHERE id = p_zawodnik AND sklad_id = k.id;
  DELETE FROM sparing_zawodnicy WHERE id = p_zawodnik AND sklad_id = k.id RETURNING user_id INTO v_user;
  IF v_user IS NOT NULL AND v_user <> auth.uid() THEN
    INSERT INTO notifications (user_id, type, title, body, sparing_id)
    SELECT v_user, 'sparing_zmiana', 'Nie jesteś już w składzie ' || sparing_nazwa_skladu(k.id), sparing_termin(s), s.id
      FROM sparingi s WHERE s.id = p_sparing;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Dołączenie, wypisanie i przeniesienie na konto
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION dolacz_do_skladu_bez_konta(p_sparing UUID, p_kod TEXT, p_imie TEXT, p_email TEXT DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  k       sparing_sklady%ROWTYPE;
  v_imie  TEXT := btrim(coalesce(p_imie, ''));
  v_email TEXT := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_id    UUID;
  v_token UUID := gen_random_uuid();
BEGIN
  IF NOT sparingi_dostepne() THEN RAISE EXCEPTION 'Ten link do składu już nie działa. Poproś kapitana o nowy.'; END IF;
  k := sparing_sklad_do_zmiany((SELECT id FROM sparing_sklady WHERE sparing_id = p_sparing AND kod = p_kod));
  IF char_length(v_imie) NOT BETWEEN 2 AND 60 THEN RAISE EXCEPTION 'Podaj imię.'; END IF;
  IF v_email IS NOT NULL AND (char_length(v_email) > 200 OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') THEN
    RAISE EXCEPTION 'Sprawdź adres e-mail.';
  END IF;
  IF EXISTS (SELECT 1 FROM sparing_zawodnicy WHERE sparing_id = p_sparing AND email = v_email) THEN
    RAISE EXCEPTION 'Ten adres jest już zapisany na ten sparing.';
  END IF;
  PERFORM sparing_wymagaj_miejsca(k);
  -- Skład bez limitu miejsc i tak ma sufit, bo pisze tu każdy, kto ma link.
  IF (SELECT count(*) FROM sparing_zawodnicy WHERE sklad_id = k.id) >= 60 THEN RAISE EXCEPTION 'Za dużo osób w składzie.'; END IF;
  INSERT INTO sparing_zawodnicy (sklad_id, sparing_id, imie, email, token) VALUES (k.id, p_sparing, v_imie, v_email, v_token)
  RETURNING id INTO v_id;
  IF v_email IS NOT NULL AND k.potwierdzen < 60 THEN
    UPDATE sparing_sklady SET potwierdzen = potwierdzen + 1 WHERE id = k.id;
    PERFORM sparing_mail(v_id, 'Jesteś w składzie ' || sparing_nazwa_skladu(k.id),
                         'Damy Ci znać o zmianach, a dzień przed sparingiem przypomnimy.');
  END IF;
  IF (SELECT count(*) FROM sparing_zawodnicy WHERE sklad_id = k.id AND gra) = k.miejsc THEN
    INSERT INTO notifications (user_id, type, title, body, sparing_id)
    SELECT sparing_kapitan(k.id), 'sparing_sklad', 'Macie komplet: ' || sparing_nazwa_skladu(k.id), sparing_termin(s), s.id
      FROM sparingi s WHERE s.id = p_sparing;
  END IF;
  RETURN v_token;
END;
$$;

-- Wpis, do którego ktoś ma token; NULL, gdy kapitan go usunął. `kod`, bo osoba bez
-- konta widzi skład tylko z nim, a wraca także bez niego w adresie.
CREATE OR REPLACE FUNCTION wpis_w_skladzie(p_sparing UUID, p_token UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object('imie', g.imie, 'ma_email', g.email IS NOT NULL, 'kod', k.kod)
    FROM sparing_zawodnicy g JOIN sparing_sklady k ON k.id = g.sklad_id
   WHERE sparingi_dostepne() AND g.sparing_id = p_sparing AND g.token = p_token AND g.user_id IS NULL;
$$;

CREATE OR REPLACE FUNCTION wypisz_ze_skladu_bez_konta(p_sparing UUID, p_token UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  k      sparing_sklady%ROWTYPE;
  v_imie TEXT;
BEGIN
  k := sparing_sklad_do_zmiany((SELECT sklad_id FROM sparing_zawodnicy
         WHERE sparing_id = p_sparing AND token = p_token AND user_id IS NULL AND sparingi_dostepne()));
  DELETE FROM sparing_zawodnicy WHERE token = p_token AND sklad_id = k.id RETURNING imie INTO v_imie;
  IF v_imie IS NULL THEN RETURN; END IF;
  INSERT INTO notifications (user_id, type, title, body, sparing_id)
  SELECT sparing_kapitan(k.id), 'sparing_sklad', v_imie || ' jednak nie zagra', sparing_termin(s), s.id
    FROM sparingi s WHERE s.id = p_sparing;
END;
$$;

-- Ktoś dołączył bez konta, a potem się zalogował: jedno miejsce, nie dwa.
CREATE OR REPLACE FUNCTION przenies_wpis_na_konto(p_sparing UUID, p_token UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ja  UUID := auth.uid();
  k     sparing_sklady%ROWTYPE;
BEGIN
  IF v_ja IS NULL OR NOT sparingi_dostepne() THEN RAISE EXCEPTION 'Zaloguj się, żeby dołączyć do składu.'; END IF;
  k := sparing_sklad_do_zmiany((SELECT sklad_id FROM sparing_zawodnicy
         WHERE sparing_id = p_sparing AND token = p_token AND user_id IS NULL));
  IF sparing_kapitan(k.id) <> v_ja AND czy_zablokowani(v_ja, sparing_kapitan(k.id)) THEN
    RAISE EXCEPTION 'Nie możesz dołączyć do tego składu.';
  END IF;
  -- Gra już z konta albo jest tu kapitanem: wpis bez konta był powtórką.
  IF EXISTS (SELECT 1 FROM sparing_zawodnicy g WHERE g.sparing_id = p_sparing AND g.user_id = v_ja
               AND (g.gra OR sparing_kapitan(g.sklad_id) = v_ja)) THEN
    DELETE FROM sparing_zawodnicy WHERE token = p_token;
    RETURN;
  END IF;
  DELETE FROM sparing_zawodnicy WHERE sparing_id = p_sparing AND user_id = v_ja;
  UPDATE sparing_zawodnicy SET user_id = v_ja, imie = NULL, email = NULL, token = NULL WHERE token = p_token;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Przypomnienie dzień przed
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION przypomnij_o_sparingach()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r     RECORD;
  v_ile INTEGER := 0;
BEGIN
  FOR r IN
    WITH komu AS (
      UPDATE sparing_zawodnicy g SET przypomniano = s.data
        FROM sparingi s
       WHERE s.id = g.sparing_id AND s.data = dzis_pl() + 1 AND g.przypomniano IS DISTINCT FROM s.data
         AND (g.user_id IS NOT NULL OR g.email IS NOT NULL)
         AND CASE WHEN g.user_id = sparing_kapitan(g.sklad_id) THEN s.status IN ('otwarty', 'dogadany')
                  ELSE g.gra AND s.status = 'dogadany' END
      RETURNING g.id, g.user_id, g.sklad_id, g.sparing_id
    )
    SELECT m.*, s.status, s.druzyna || coalesce(' kontra ' || z.druzyna, '') AS tytul,
           'Jutro ' || to_char(s.godzina, 'HH24:MI') || ' · ' || s.miejsce AS tresc,
           CASE WHEN m.user_id = sparing_kapitan(m.sklad_id) THEN k.miejsc - w.ilu END AS brakuje, w.ilu, k.miejsc
      FROM komu m JOIN sparingi s ON s.id = m.sparing_id JOIN sparing_sklady k ON k.id = m.sklad_id
      LEFT JOIN sparing_zgloszenia z ON z.sparing_id = s.id AND z.status = 'przyjete'
      CROSS JOIN LATERAL (SELECT count(*) AS ilu FROM sparing_zawodnicy x WHERE x.sklad_id = m.sklad_id AND x.gra) w
  LOOP
    IF r.user_id IS NULL THEN
      PERFORM sparing_mail(r.id, 'Jutro gracie: ' || r.tytul, 'Nie dasz rady? Wypisz się, żeby kapitan zdążył kogoś znaleźć.');
    ELSE
      INSERT INTO notifications (user_id, type, title, body, sparing_id)
      VALUES (r.user_id, 'sparing_przypomnienie', r.tytul,
              r.tresc || CASE WHEN r.status = 'otwarty' THEN ' · nadal bez rywala'
                              WHEN r.brakuje > 0 THEN ' · brakuje ' || r.brakuje || ' (' || r.ilu || '/' || r.miejsc || ')'
                              ELSE '' END,
              r.sparing_id);
    END IF;
    v_ile := v_ile + 1;
  END LOOP;
  RETURN v_ile;
END;
$$;

REVOKE ALL ON FUNCTION sparing_mail(UUID, TEXT, TEXT), przypomnij_o_sparingach(),
  dolacz_do_skladu_bez_konta(UUID, TEXT, TEXT, TEXT), wpis_w_skladzie(UUID, UUID),
  wypisz_ze_skladu_bez_konta(UUID, UUID), przenies_wpis_na_konto(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION dolacz_do_skladu_bez_konta(UUID, TEXT, TEXT, TEXT), wpis_w_skladzie(UUID, UUID),
  wypisz_ze_skladu_bez_konta(UUID, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION przenies_wpis_na_konto(UUID, UUID) TO authenticated;

-- Ta sama pora co „jutro grasz” o meczu (16:00 UTC), kilka minut później.
DO $cron$
BEGIN
  PERFORM cron.schedule('bojo-przypomnienia-sparingi', '6 16 * * *', 'SELECT przypomnij_o_sparingach();');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron niedostępny (%), wołaj przypomnij_o_sparingach() ręcznie', SQLERRM;
END
$cron$;
