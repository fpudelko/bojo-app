-- ============================================================================
-- 210_turniej_wspolorganizator_dodaje_osoby.sql — współorganizator dodaje
-- i usuwa osoby przy turnieju (prowadzących i współorganizatorów).
-- ----------------------------------------------------------------------------
-- DLACZEGO. Prośba właściciela (2026-12-11): współorganizator z panelu nie
-- widział „Ludzi przy turnieju” i nie mógł dodać prowadzącego mecze, mimo że
-- copy mówi „Mogą wszystko co Ty”. Dodawanie osób (185, 189, 192) i polityka
-- `turniej_osoby` (145) sprawdzały `czy_organizator_turnieju()`, czyli tylko
-- założyciela. Teraz sprawdzają `czy_zarzadza_turniejem()`: założyciel, admin
-- oraz każdy z `moze_edytowac`. Prowadzący (`moze_prowadzic` bez
-- `moze_edytowac`) dalej nie dodaje nikogo.
--
-- ŚWIADOMIE NIE ZMIENIA SIĘ: `przekaz_organizacje_turnieju()` (183), kasowanie
-- turnieju (`Turniej kasuje organizator`) i `dodaj_wspolorganizatora()` (178,
-- starsza droga, którą front woła tylko, gdy brak migracji 185).
--
-- RYZYKO, które właściciel zaakceptował: współorganizator może nadać
-- współorganizatora kolejnej osobie, a ta — dalej. Łańcuch przekazywania,
-- przed którym chroniło 145. Odwrotność jest tania: wystarczy usunąć wiersz
-- z `turniej_osoby` (polityka obejmuje też DELETE).
--
-- Same zamiany funkcji i polityk, bez zmiany kształtu danych: automatem.
-- ============================================================================

-- ── 1. Funkcje dodawania osób ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION dodaj_osobe_turnieju(p_turniej uuid, p_email text, p_rola text)
RETURNS TABLE (osoba_id uuid, nazwa text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid;
  v_pelne boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Osoby do turnieju dodaje organizator albo współorganizator.';
  END IF;
  IF p_rola NOT IN ('wspolorganizator', 'prowadzacy') THEN
    RAISE EXCEPTION 'Nieznana rola: %.', p_rola;
  END IF;
  v_pelne := p_rola = 'wspolorganizator';

  SELECT u.id INTO v_user FROM auth.users u
   WHERE lower(u.email) = lower(btrim(coalesce(p_email, '')))
   LIMIT 1;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Nie ma konta w Bojo z adresem %. Poproś tę osobę, żeby najpierw założyła konto.', btrim(p_email);
  END IF;
  IF EXISTS (SELECT 1 FROM turnieje t WHERE t.id = p_turniej AND t.organizator_id = v_user) THEN
    RAISE EXCEPTION 'Ta osoba już jest organizatorem tego turnieju.';
  END IF;

  INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami, dodany_przez)
  VALUES (p_turniej, v_user, v_pelne, true, v_pelne, auth.uid())
  ON CONFLICT (turniej_id, user_id) DO UPDATE
    SET moze_edytowac = v_pelne, moze_prowadzic = true, moze_zarzadzac_druzynami = v_pelne;

  RETURN QUERY
    SELECT v_user, coalesce(nullif(btrim(p.display_name), ''), 'Bez nazwy')
      FROM (SELECT 1) x LEFT JOIN profiles p ON p.id = v_user;
END $$;

CREATE OR REPLACE FUNCTION utworz_zaproszenie_osoby(p_turniej uuid, p_rola text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_kod text;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Zaproszenie wysyła organizator albo współorganizator turnieju.';
  END IF;
  IF p_rola NOT IN ('wspolorganizator', 'prowadzacy') THEN
    RAISE EXCEPTION 'Nieznana rola: %.', p_rola;
  END IF;
  LOOP
    v_kod := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM turniej_zaproszenia_osob z WHERE z.kod = v_kod);
  END LOOP;
  INSERT INTO turniej_zaproszenia_osob (kod, turniej_id, rola, utworzyl)
  VALUES (v_kod, p_turniej, p_rola, auth.uid());
  RETURN v_kod;
END $$;

CREATE OR REPLACE FUNCTION zapros_osobe_mailem(p_turniej uuid, p_rola text, p_email text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_temp AS $$
DECLARE
  v_email  text := lower(btrim(coalesce(p_email, '')));
  v_url    text;
  v_sekret text;
  v_kod    text;
  v_nazwa  text;
  v_kto    text;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Zaproszenie wysyła organizator albo współorganizator turnieju.';
  END IF;
  IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'To nie wygląda na adres e-mail.';
  END IF;
  IF (SELECT count(*) FROM turniej_zaproszenia_osob z
       WHERE z.email = v_email AND z.created_at > now() - interval '1 day') >= 3 THEN
    RAISE EXCEPTION 'Na ten adres poszły już dziś 3 zaproszenia. Wyślij link inną drogą.';
  END IF;
  IF (SELECT count(*) FROM turniej_zaproszenia_osob z
       WHERE z.utworzyl = auth.uid() AND z.email IS NOT NULL
         AND z.created_at > now() - interval '1 day') >= 20 THEN
    RAISE EXCEPTION 'Dzienny limit zaproszeń mailem wyczerpany. Wyślij link inną drogą.';
  END IF;

  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN
    RAISE EXCEPTION 'Poczta Bojo nie jest jeszcze skonfigurowana. Użyj „Zaproś linkiem”.';
  END IF;

  v_kod := utworz_zaproszenie_osoby(p_turniej, p_rola);
  UPDATE turniej_zaproszenia_osob SET email = v_email WHERE kod = v_kod;

  SELECT t.nazwa INTO v_nazwa FROM turnieje t WHERE t.id = p_turniej;
  SELECT nullif(btrim(p.display_name), '') INTO v_kto FROM profiles p WHERE p.id = auth.uid();

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod',         'zaproszenie_do_turnieju',
      'email',         v_email,
      'imie',          NULL,
      'turniej_nazwa', v_nazwa,
      'zapraszajacy',  coalesce(v_kto, 'Organizator'),
      'rola',          p_rola,
      'kod',           v_kod
    )
  );
  RETURN v_kod;
END $$;

-- ── 2. Polityki RLS ─────────────────────────────────────────────────────────

-- Listę kodów zaproszeń widzi każdy, kto może zapraszać (wcześniej tylko organizator).
DROP POLICY IF EXISTS "Zaproszenia osob widzi organizator" ON turniej_zaproszenia_osob;
CREATE POLICY "Zaproszenia osob widzi zarzadzajacy" ON turniej_zaproszenia_osob FOR SELECT
  TO authenticated USING (czy_zarzadza_turniejem(turniej_id));

-- Nadaje i odbiera osoby ten, kto zarządza turniejem (współorganizator z moze_edytowac).
-- Prowadzący (bez moze_edytowac) nie przechodzi tej polityki.
DROP POLICY IF EXISTS "Osoby turnieju nadaje organizator" ON turniej_osoby;
CREATE POLICY "Osoby turnieju nadaje zarzadzajacy" ON turniej_osoby FOR ALL
  USING      (czy_zarzadza_turniejem(turniej_id))
  WITH CHECK (czy_zarzadza_turniejem(turniej_id));
