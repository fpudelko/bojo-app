-- ============================================================================
-- 224_asystent_organizatora_turnieju.sql: to, czego potrzebuje karta
-- „Następny krok” i okno „Wyślij linki kapitanom”, oraz kody drużyn
-- podawane tylko tym, którzy mają je rozsyłać.
-- ----------------------------------------------------------------------------
-- DLACZEGO (przegląd modułu od strony organizatora, 2026-12-22):
--
-- 1. Organizator wpisał 8 drużyn, ułożył terminarz i panel przestał mówić, co
--    dalej, choć żadna drużyna nie miała kapitana ani składu. Aplikacja ma
--    o tym przypomnieć sama, ale nie w nieskończoność: okno wyskakuje przy
--    drugim i trzecim wejściu, da się je odłożyć albo wyłączyć. Ten stan musi
--    być w bazie, bo organizator otwiera turniej raz z telefonu, raz z laptopa.
--
-- 2. „Wysłany czy nie” zapisujemy przy kodzie kapitana: bez tego karta nie
--    odróżni „jeszcze nikomu nie wysłałem” od „czekam, aż klikną”.
--
-- 3. KODY DRUŻYN BYŁY JAWNE. `turniej_druzyny.kod_dolaczenia` ma grant SELECT
--    dla `anon` (145), więc każdy mógł pobrać kody wszystkich drużyn i dopisać
--    się do dowolnego składu. Dwie funkcje niżej zastępują czytanie kolumny:
--    `druzyna_po_kodzie()` (mam kod, pytam o drużynę) i `kody_druzyn()` (jestem
--    kapitanem, organizatorem, zawodnikiem albo zaproszonym, pytam o kod).
--    Sam grant odbiera DOPIERO następna migracja, po wdrożeniu frontu, który
--    już kolumny nie czyta. Zrobione naraz wywróciłoby każdą otwartą stronę
--    turnieju ze starym kodem („permission denied” na całej liście drużyn).
--
-- 4. Zawodnik dołączał z linku bez śladu. Kapitan (a bez kapitana organizator)
--    dostaje powiadomienie `turniej_nowy_w_druzynie`, zbiorczo jak w 222:
--    dopóki poprzednie jest nieprzeczytane, rośnie licznik, nie lista.
--    Organizator dowiaduje się też, że kapitan przejął drużynę.
--
-- Same dokładające zmiany (tabela, kolumna, funkcje), automatem. Idempotentna.
-- DELETE siedzi wyłącznie w ciele funkcji.
-- ============================================================================

-- ── 1. Stan podpowiedzi organizatora ────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turniej_organizator_stan (
  turniej_id              uuid NOT NULL REFERENCES turnieje(id) ON DELETE CASCADE,
  user_id                 uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  wejscia                 int NOT NULL DEFAULT 0,
  ostatnie_wejscie_at     timestamptz,
  linki_odlozone_do       date,
  sklady_samodzielnie_at  timestamptz,
  dzien_gotowy_at         timestamptz,
  PRIMARY KEY (turniej_id, user_id)
);

COMMENT ON COLUMN turniej_organizator_stan.wejscia IS
  'Ile razy organizator wrócił do turnieju. Powrót w ciągu 30 minut to to samo wejście.';

ALTER TABLE turniej_organizator_stan ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Swoj stan podpowiedzi" ON turniej_organizator_stan;
CREATE POLICY "Swoj stan podpowiedzi" ON turniej_organizator_stan FOR SELECT
  USING (user_id = auth.uid());
-- Bez polityk zapisu: zapisują wyłącznie funkcje niżej.

-- Zapisuje wejście i oddaje stan. „Składy wpiszę samodzielnie” i „dzień
-- przygotowany” to fakty o turnieju, nie o osobie, więc liczy się wpis
-- któregokolwiek z zarządzających.
CREATE OR REPLACE FUNCTION wejscie_organizatora(p_turniej uuid)
RETURNS TABLE (wejscia int, linki_odlozone_do date, sklady_samodzielnie boolean, dzien_gotowy boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL OR NOT czy_zarzadza_druzynami(p_turniej) THEN
    RAISE EXCEPTION 'To jest dla organizatora turnieju.';
  END IF;

  INSERT INTO turniej_organizator_stan AS s (turniej_id, user_id, wejscia, ostatnie_wejscie_at)
  VALUES (p_turniej, auth.uid(), 1, now())
  ON CONFLICT (turniej_id, user_id) DO UPDATE
    SET wejscia = s.wejscia
          + CASE WHEN s.ostatnie_wejscie_at IS NULL OR s.ostatnie_wejscie_at < now() - interval '30 minutes' THEN 1 ELSE 0 END,
        ostatnie_wejscie_at = now();

  RETURN QUERY
    SELECT s.wejscia, s.linki_odlozone_do,
           EXISTS (SELECT 1 FROM turniej_organizator_stan x WHERE x.turniej_id = p_turniej AND x.sklady_samodzielnie_at IS NOT NULL),
           EXISTS (SELECT 1 FROM turniej_organizator_stan x WHERE x.turniej_id = p_turniej AND x.dzien_gotowy_at IS NOT NULL)
      FROM turniej_organizator_stan s
     WHERE s.turniej_id = p_turniej AND s.user_id = auth.uid();
END $$;

REVOKE ALL ON FUNCTION wejscie_organizatora(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION wejscie_organizatora(uuid) TO authenticated;

-- `p_co`: 'odloz' (do jutra czasu polskiego), 'odloz_koniec' (przypomnienie
-- pokazane), 'samodzielnie', 'samodzielnie_cofnij', 'dzien', 'dzien_cofnij'.
CREATE OR REPLACE FUNCTION ustaw_stan_organizatora(p_turniej uuid, p_co text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT czy_zarzadza_druzynami(p_turniej) THEN
    RAISE EXCEPTION 'To jest dla organizatora turnieju.';
  END IF;

  INSERT INTO turniej_organizator_stan (turniej_id, user_id)
  VALUES (p_turniej, auth.uid()) ON CONFLICT DO NOTHING;

  IF p_co = 'odloz' THEN
    UPDATE turniej_organizator_stan s SET linki_odlozone_do = (now() AT TIME ZONE 'Europe/Warsaw')::date + 1
     WHERE s.turniej_id = p_turniej AND s.user_id = auth.uid();
  ELSIF p_co = 'odloz_koniec' THEN
    UPDATE turniej_organizator_stan s SET linki_odlozone_do = NULL
     WHERE s.turniej_id = p_turniej AND s.user_id = auth.uid();
  ELSIF p_co = 'samodzielnie' THEN
    UPDATE turniej_organizator_stan s SET sklady_samodzielnie_at = now()
     WHERE s.turniej_id = p_turniej AND s.user_id = auth.uid();
  ELSIF p_co = 'samodzielnie_cofnij' THEN
    UPDATE turniej_organizator_stan s SET sklady_samodzielnie_at = NULL WHERE s.turniej_id = p_turniej;
  ELSIF p_co = 'dzien' THEN
    UPDATE turniej_organizator_stan s SET dzien_gotowy_at = now()
     WHERE s.turniej_id = p_turniej AND s.user_id = auth.uid();
  ELSIF p_co = 'dzien_cofnij' THEN
    UPDATE turniej_organizator_stan s SET dzien_gotowy_at = NULL WHERE s.turniej_id = p_turniej;
  ELSE
    RAISE EXCEPTION 'Nieznana zmiana stanu: %', p_co;
  END IF;
END $$;

REVOKE ALL ON FUNCTION ustaw_stan_organizatora(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ustaw_stan_organizatora(uuid, text) TO authenticated;


-- ── 2. Kiedy link kapitana został wysłany ───────────────────────────────────

ALTER TABLE turniej_kody_kapitana ADD COLUMN IF NOT EXISTS wyslany_at timestamptz;

CREATE OR REPLACE FUNCTION oznacz_linki_kapitanow_wyslane(p_druzyny uuid[])
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE turniej_kody_kapitana k SET wyslany_at = now()
   WHERE k.druzyna_id = ANY (p_druzyny) AND czy_zarzadza_druzynami(k.turniej_id);
$$;

REVOKE ALL ON FUNCTION oznacz_linki_kapitanow_wyslane(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION oznacz_linki_kapitanow_wyslane(uuid[]) TO authenticated;


-- ── 3. Kody drużyn bez jawnej kolumny ───────────────────────────────────────

-- Mam kod (z linku `/t/<kod>`), pytam, co to za drużyna. Także bez konta:
-- strona linku mówi, do czego człowiek dołącza, zanim poprosi o logowanie.
CREATE OR REPLACE FUNCTION druzyna_po_kodzie(p_kod text)
RETURNS TABLE (druzyna_id uuid, turniej_id uuid, nazwa text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT d.id, d.turniej_id, d.nazwa FROM turniej_druzyny d
   WHERE upper(d.kod_dolaczenia) = upper(trim(p_kod));
$$;

GRANT EXECUTE ON FUNCTION druzyna_po_kodzie(text) TO anon, authenticated;

-- Pytam o kody konkretnych drużyn. Dostaję tylko te, które wolno mi rozsyłać
-- albo do których jestem już zaproszony; o resztę odpowiedź jest pusta.
CREATE OR REPLACE FUNCTION kody_druzyn(p_druzyny uuid[])
RETURNS TABLE (druzyna_id uuid, kod text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT d.id, d.kod_dolaczenia FROM turniej_druzyny d
   WHERE auth.uid() IS NOT NULL
     AND d.id = ANY (p_druzyny)
     AND (d.kapitan_id = auth.uid()
          OR EXISTS (SELECT 1 FROM turniej_zawodnicy z WHERE z.druzyna_id = d.id AND z.user_id = auth.uid())
          OR EXISTS (SELECT 1 FROM turniej_zaproszenia q WHERE q.druzyna_id = d.id AND q.user_id = auth.uid())
          OR czy_zarzadza_druzynami(d.turniej_id));
$$;

REVOKE ALL ON FUNCTION kody_druzyn(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION kody_druzyn(uuid[]) TO authenticated;


-- ── 4. „Nowy zawodnik w drużynie” i „kapitan przejął drużynę” ───────────────

CREATE OR REPLACE FUNCTION powiadom_o_nowym_w_druzynie()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_druzyna   turniej_druzyny%ROWTYPE;
  v_odbiorca  uuid;
  v_ile_razem int;
  v_wpis      uuid;
  v_ile       int;
BEGIN
  -- Tylko ktoś, kto SAM wszedł ze swojego konta (link drużyny). Dopisanie
  -- z ręki i przyjęta prośba to decyzje kapitana, on już o nich wie.
  -- Przejęcie wpisu przez „To ja” ma własne powiadomienie (199), a przejęcie
  -- drużyny przez kapitana (181) mówi o sobie niżej, w funkcji przejęcia.
  IF NEW.user_id IS NULL OR auth.uid() IS NULL OR NEW.user_id <> auth.uid()
     OR current_setting('bojo.przejecie_druzyny', true) = 'tak' THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = NEW.druzyna_id;
  v_odbiorca := coalesce(v_druzyna.kapitan_id,
                         (SELECT t.organizator_id FROM turnieje t WHERE t.id = NEW.turniej_id));
  -- Własne zgłoszenie drużyny dopisuje kapitana do składu: to nie nowina.
  IF v_odbiorca IS NULL OR v_odbiorca = NEW.user_id THEN
    RETURN NULL;
  END IF;

  SELECT count(*) INTO v_ile_razem FROM turniej_zawodnicy z WHERE z.druzyna_id = NEW.druzyna_id;

  -- Nieprzeczytane o TEJ drużynie zbieramy w jedno. Nazwa stoi na końcu
  -- tytułu, bo `notifications` nie ma kolumny drużyny.
  SELECT n.id, coalesce(n.ile_zbiorczo, 1) INTO v_wpis, v_ile
    FROM notifications n
   WHERE n.user_id = v_odbiorca AND n.turniej_id = NEW.turniej_id
     AND n.type = 'turniej_nowy_w_druzynie' AND n.read_at IS NULL
     AND right(n.title, length(v_druzyna.nazwa) + 2) = ': ' || v_druzyna.nazwa
     AND n.ile_zbiorczo IS NOT NULL
   ORDER BY n.created_at DESC LIMIT 1;

  IF v_wpis IS NULL THEN
    INSERT INTO notifications (user_id, type, title, body, turniej_id, ile_zbiorczo)
    VALUES (v_odbiorca, 'turniej_nowy_w_druzynie', 'Nowy zawodnik: ' || v_druzyna.nazwa,
            NEW.imie || ' dołącza z linku drużyny. W składzie: ' || v_ile_razem
              || '. Jeśli to pomyłka, usuniesz go na ekranie drużyny.',
            NEW.turniej_id, 1);
  ELSE
    v_ile := v_ile + 1;
    UPDATE notifications n
       SET title = v_ile || CASE
             WHEN v_ile % 10 BETWEEN 2 AND 4 AND v_ile % 100 NOT BETWEEN 12 AND 14 THEN ' nowi zawodnicy: '
             ELSE ' nowych zawodników: ' END || v_druzyna.nazwa,
           body = 'Ostatnio ' || NEW.imie || '. W składzie: ' || v_ile_razem
             || '. Pomyłkę usuniesz na ekranie drużyny.',
           ile_zbiorczo = v_ile,
           created_at = now()
     WHERE n.id = v_wpis;
  END IF;
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION powiadom_o_nowym_w_druzynie() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_powiadom_o_nowym_w_druzynie ON turniej_zawodnicy;
CREATE TRIGGER trg_powiadom_o_nowym_w_druzynie
  AFTER INSERT ON turniej_zawodnicy
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_nowym_w_druzynie();

-- Ciało z 181 bez zmian, dołożony znacznik (żeby kapitan nie był ogłoszony
-- jako „nowy zawodnik”) i powiadomienie dla organizatora na końcu.
CREATE OR REPLACE FUNCTION przejmij_druzyne_kapitanem(
  p_kod         text,
  p_zawodnik_id uuid DEFAULT NULL,
  p_imie        text DEFAULT NULL
)
RETURNS TABLE (druzyna_id uuid, turniej_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_kod         turniej_kody_kapitana%ROWTYPE;
  v_druzyna     turniej_druzyny%ROWTYPE;
  v_zawodnik    uuid;
  v_organizator uuid;
  v_kto         text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby przejąć drużynę.';
  END IF;

  SELECT * INTO v_kod FROM turniej_kody_kapitana k WHERE k.kod = upper(trim(p_kod)) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ten link kapitana już nie działa. Poproś organizatora o nowy.';
  END IF;

  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = v_kod.druzyna_id FOR UPDATE;
  IF v_druzyna.kapitan_id IS NOT NULL AND v_druzyna.kapitan_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Ta drużyna ma już kapitana. Zmienić go może organizator turnieju.';
  END IF;

  -- Do składu tą samą drogą co link drużyny: „to ja” albo nowy zawodnik,
  -- z jej sprawdzeniami (turniej otwarty, limit składu, jedna drużyna na osobę).
  PERFORM set_config('bojo.przejecie_druzyny', 'tak', true);
  SELECT j.zawodnik_id INTO v_zawodnik
    FROM dolacz_do_druzyny_kodem(v_druzyna.kod_dolaczenia, false, p_zawodnik_id, p_imie) j;
  PERFORM set_config('bojo.przejecie_druzyny', '', true);

  UPDATE turniej_zawodnicy z SET kapitan = (z.id = v_zawodnik)
   WHERE z.druzyna_id = v_druzyna.id AND z.kapitan IS DISTINCT FROM (z.id = v_zawodnik);
  UPDATE turniej_druzyny d SET kapitan_id = auth.uid() WHERE d.id = v_druzyna.id;

  -- Link jednorazowy: przesłany dalej nie da już niczego.
  DELETE FROM turniej_kody_kapitana k WHERE k.druzyna_id = v_druzyna.id;

  SELECT t.organizator_id INTO v_organizator FROM turnieje t WHERE t.id = v_druzyna.turniej_id;
  IF v_organizator IS NOT NULL AND v_organizator <> auth.uid() THEN
    SELECT z.imie INTO v_kto FROM turniej_zawodnicy z WHERE z.id = v_zawodnik;
    -- Bez `ile_zbiorczo`: to osobna wiadomość, nie zbiera kolejnych zawodników.
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (v_organizator, 'turniej_nowy_w_druzynie', 'Drużyna ma kapitana: ' || v_druzyna.nazwa,
            coalesce(v_kto, 'Kapitan') || ' przejmuje drużynę i dalej sam uzupełnia skład.',
            v_druzyna.turniej_id);
  END IF;

  RETURN QUERY SELECT v_druzyna.id, v_druzyna.turniej_id;
END $$;

GRANT EXECUTE ON FUNCTION przejmij_druzyne_kapitanem(text, uuid, text) TO authenticated;
