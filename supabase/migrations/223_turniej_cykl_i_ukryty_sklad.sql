-- ============================================================================
-- 223_turniej_cykl_i_ukryty_sklad.sql — kilka kategorii pod jednym linkiem
-- i skład drużyny niewidoczny publicznie
-- ----------------------------------------------------------------------------
-- DLACZEGO CYKL. Tur Jaktorów Cup (luty 2027) to jedna impreza na plakacie
-- i osiem turniejów w środku: roczniki 2013/14-2019 i OPEN, w cztery dni.
-- Jeden turniej z ośmioma grupami odpada: konto zgłasza jedną drużynę na
-- turniej (klub z dwoma rocznikami nie zapisałby drugiej), a limit drużyn,
-- status zapisów, godzina startu i zwycięzca są w turnieju jedne. Kategorie
-- zostają więc osobnymi turniejami, a `turniej_cykle` daje im wspólną stronę
-- `/cykl/<slug>`, którą organizator wrzuca na plakat.
--
-- DLACZEGO UKRYTY SKŁAD. Od 209 skład drużyny z imieniem i nazwiskiem czyta
-- każdy, bez konta. W turnieju siedmiolatków to jest publiczna lista dzieci.
-- `turnieje.sklad_ukryty` zawęża odczyt do osób, które go potrzebują: kapitan
-- (trener), organizator, prowadzący mecze i zawodnik przy swoim wpisie.
-- Koledzy z drużyny CELOWO nie: kod dołączenia drużyny czyta każdy, więc
-- dołączenie byłoby drogą do całej listy.
-- Domyślnie wyłączone: istniejące turnieje się nie zmieniają.
--
-- Same dokładające zmiany (tabela, kolumny, funkcje, polityki): automatem.
-- Migrację można puścić drugi raz.
-- ============================================================================

CREATE TABLE IF NOT EXISTS turniej_cykle (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug             text NOT NULL UNIQUE
                     CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 80),
  organizator_id   uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  nazwa            text NOT NULL CHECK (char_length(nazwa) BETWEEN 3 AND 80),
  opis             text CHECK (char_length(opis) <= 4000),
  miejsce_nazwa    text,
  miejsce_adres    text,
  miasto           text,
  -- Numer PUBLICZNY, podany na plakacie do zgłoszeń. Nie mylić z telefonem
  -- kapitana (`turniej_druzyny.kontakt_telefon`), który publiczny nie jest.
  telefon_zgloszen text CHECK (char_length(telefon_zgloszen) <= 30),
  okladka_url      text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE turniej_cykle IS
  'Wspólna strona kilku turniejów jednej imprezy (kategorie wiekowe), /cykl/<slug> (223).';

ALTER TABLE turniej_cykle ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cykl czyta kazdy" ON turniej_cykle;
CREATE POLICY "Cykl czyta kazdy" ON turniej_cykle FOR SELECT USING (true);

CREATE OR REPLACE FUNCTION czy_organizator_cyklu(p_cykl uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM turniej_cykle c
                  WHERE c.id = p_cykl AND c.organizator_id = auth.uid())
      OR EXISTS (SELECT 1 FROM profiles p
                  WHERE p.id = auth.uid() AND p.is_admin)
$$;
GRANT EXECUTE ON FUNCTION czy_organizator_cyklu(uuid) TO anon, authenticated;

-- INSERT pyta o kolumnę, nie o funkcję: wiersza jeszcze nie ma w tabeli.
DROP POLICY IF EXISTS "Cykl zaklada zalogowany" ON turniej_cykle;
CREATE POLICY "Cykl zaklada zalogowany" ON turniej_cykle FOR INSERT
  WITH CHECK (auth.uid() = organizator_id);
DROP POLICY IF EXISTS "Cykl edytuje organizator" ON turniej_cykle;
CREATE POLICY "Cykl edytuje organizator" ON turniej_cykle FOR UPDATE
  USING (czy_organizator_cyklu(id)) WITH CHECK (czy_organizator_cyklu(id));
DROP POLICY IF EXISTS "Cykl kasuje organizator" ON turniej_cykle;
CREATE POLICY "Cykl kasuje organizator" ON turniej_cykle FOR DELETE
  USING (czy_organizator_cyklu(id));

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS cykl_id      uuid REFERENCES turniej_cykle ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kategoria    text CHECK (char_length(kategoria) BETWEEN 1 AND 40),
  ADD COLUMN IF NOT EXISTS sklad_ukryty boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN turnieje.kategoria IS 'Nazwa kategorii na stronie cyklu, np. „Rocznik 2017” (223).';
COMMENT ON COLUMN turnieje.sklad_ukryty IS
  'Skład drużyn widzi tylko kapitan, organizator, prowadzący i zawodnik przy swoim wpisie (223).';
CREATE INDEX IF NOT EXISTS idx_turnieje_cykl ON turnieje (cykl_id) WHERE cykl_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_turnieje_sklad_ukryty ON turnieje (id) WHERE sklad_ukryty;

-- Turniej dopina do cyklu tylko organizator CYKLU. Bez tego każdy, kto założy
-- własny turniej, wystawiłby go na cudzej stronie, tej z plakatu.
-- `auth.uid() IS NULL` = SQL Editor albo migracja, nie przeglądarka (anon nie
-- ma polityki zapisu na `turnieje`).
CREATE OR REPLACE FUNCTION pilnuj_cyklu_turnieju()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.cykl_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.cykl_id IS DISTINCT FROM OLD.cykl_id)
     AND auth.uid() IS NOT NULL AND NOT czy_organizator_cyklu(NEW.cykl_id) THEN
    RAISE EXCEPTION 'Turniej do tego cyklu może dodać tylko organizator cyklu.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_pilnuj_cyklu_turnieju ON turnieje;
CREATE TRIGGER trg_pilnuj_cyklu_turnieju BEFORE INSERT OR UPDATE OF cykl_id ON turnieje
  FOR EACH ROW EXECUTE FUNCTION pilnuj_cyklu_turnieju();

-- ── Kto czyta skład ─────────────────────────────────────────────────────────
-- Podzapytanie nieskorelowane: liczy się raz na zapytanie, nie raz na wiersz.
-- Kapitana i zarządzających przepuszcza osobna polityka „Sklad prowadzi
-- kapitan” (FOR ALL, 145); polityki łączą się przez OR.
DROP POLICY IF EXISTS "Sklad czyta kazdy" ON turniej_zawodnicy;
CREATE POLICY "Sklad czyta kazdy" ON turniej_zawodnicy FOR SELECT USING (
  turniej_id NOT IN (SELECT t.id FROM turnieje t WHERE t.sklad_ukryty)
  OR user_id = auth.uid()
  OR czy_prowadzi_w_turnieju(turniej_id)
);

-- ── „Przetestuj” ────────────────────────────────────────────────────────────
-- Próba kopiuje imiona ze składów do nowego turnieju. Bez przeniesienia
-- `sklad_ukryty` kopia byłaby publiczną listą tych samych dzieci. Ciało
-- z `176`, jedyna zmiana to ta kolumna.
CREATE OR REPLACE FUNCTION utworz_probe_turnieju(p_turniej uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  src      turnieje%ROWTYPE;
  v_id     uuid;
  v_nazwa  text;
  m_areny  jsonb;
  m_grupy  jsonb;
  m_druzyn jsonb;
  m_meczow jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Próbę może zrobić tylko organizator tego turnieju.';
  END IF;

  SELECT * INTO src FROM turnieje t WHERE t.id = p_turniej;
  IF coalesce(src.opis, '') LIKE '[TURNIEJ-TEST]%' THEN
    RAISE EXCEPTION 'To już jest turniej próbny.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM turniej_mecze m WHERE m.turniej_id = p_turniej) THEN
    RAISE EXCEPTION 'Najpierw wygeneruj terminarz, wtedy będzie co przetestować.';
  END IF;

  v_nazwa := left('Próba: ' || src.nazwa, 80);
  DELETE FROM turnieje t
   WHERE t.organizator_id = auth.uid() AND t.nazwa = v_nazwa
     AND coalesce(t.opis, '') LIKE '[TURNIEJ-TEST]%';

  INSERT INTO turnieje (
    organizator_id, nazwa, sport, format, status, widocznosc,
    field_id, miejsce_nazwa, miejsce_adres, lat, lng, miasto,
    data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, czas_meczu_min, przerwa_min,
    punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, opis, wymaga_akceptacji, okladka_url, sklad_ukryty
  ) VALUES (
    auth.uid(), v_nazwa, src.sport, src.format, 'trwa', 'na_link',
    src.field_id, src.miejsce_nazwa, src.miejsce_adres, src.lat, src.lng, src.miasto,
    src.data_startu, src.godzina_startu,
    src.max_druzyn, src.min_zawodnikow, src.max_zawodnikow, src.graczy_w_polu,
    src.liczba_grup, src.awansuje_z_grupy, src.mecz_o_3_miejsce, src.czas_meczu_min, src.przerwa_min,
    src.punkty_za_wygrana, src.punkty_za_remis, src.karne_przy_remisie,
    0,
    '[TURNIEJ-TEST] Próba turnieju „' || src.nazwa || '”. Wyniki wpisane tutaj nie trafiają '
      || 'do prawdziwego turnieju, a zawodnicy nie dostają powiadomień.',
    false, src.okladka_url, src.sklad_ukryty
  ) RETURNING id INTO v_id;

  -- Boiska: wyzwalacz `utworz_domyslna_arene()` (146) założył już „Boisko 1",
  -- więc zastępujemy je kopią boisk oryginału.
  DELETE FROM turniej_areny a WHERE a.turniej_id = v_id;
  SELECT coalesce(jsonb_object_agg(a.id::text, gen_random_uuid()), '{}') INTO m_areny
    FROM turniej_areny a WHERE a.turniej_id = p_turniej;
  INSERT INTO turniej_areny (id, turniej_id, nazwa, kolejnosc)
  SELECT (m_areny->>a.id::text)::uuid, v_id, a.nazwa, a.kolejnosc
    FROM turniej_areny a WHERE a.turniej_id = p_turniej;

  SELECT coalesce(jsonb_object_agg(g.id::text, gen_random_uuid()), '{}') INTO m_grupy
    FROM turniej_grupy g WHERE g.turniej_id = p_turniej;
  INSERT INTO turniej_grupy (id, turniej_id, nazwa, finalowa)
  SELECT (m_grupy->>g.id::text)::uuid, v_id, g.nazwa, g.finalowa
    FROM turniej_grupy g WHERE g.turniej_id = p_turniej;

  -- Drużyny przyjęte i każda, która stoi w terminarzu (na wszelki wypadek,
  -- gdyby organizator zmienił status już po wygenerowaniu meczów).
  SELECT coalesce(jsonb_object_agg(d.id::text, gen_random_uuid()), '{}') INTO m_druzyn
    FROM turniej_druzyny d
   WHERE d.turniej_id = p_turniej
     AND (d.status = 'przyjeta' OR EXISTS (
       SELECT 1 FROM turniej_mecze m
        WHERE m.turniej_id = p_turniej AND d.id IN (m.druzyna_a_id, m.druzyna_b_id)));
  INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, grupa_id, dodana_recznie, regulamin_zaakceptowany_at)
  SELECT (m_druzyn->>d.id::text)::uuid, v_id, d.nazwa, 'przyjeta',
         (m_grupy->>d.grupa_id::text)::uuid, true, now()
    FROM turniej_druzyny d
   WHERE m_druzyn ? d.id::text;

  -- Składy jako imiona bez kont; drużyna bez nikogo w składzie dostaje dwóch
  -- zawodników zastępczych, żeby w próbie dało się przypisać strzelca.
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie, numer)
  SELECT (m_druzyn->>z.druzyna_id::text)::uuid, v_id, z.imie, z.numer
    FROM turniej_zawodnicy z
   WHERE m_druzyn ? z.druzyna_id::text;
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie, numer)
  SELECT (m_druzyn->>d.id::text)::uuid, v_id, 'Zawodnik ' || n, n
    FROM turniej_druzyny d CROSS JOIN generate_series(1, 2) n
   WHERE m_druzyn ? d.id::text
     AND NOT EXISTS (SELECT 1 FROM turniej_zawodnicy z WHERE z.druzyna_id = d.id);

  -- Terminarz z przemapowanymi odwołaniami. Jeden INSERT: odwołania
  -- `zrodlo_*_mecz_id` do meczów z tej samej partii są poprawne, bo klucze
  -- obce sprawdzają się na końcu polecenia (ten sam wzorzec co
  -- `zapisz_terminarz()`, 146).
  SELECT coalesce(jsonb_object_agg(m.id::text, gen_random_uuid()), '{}') INTO m_meczow
    FROM turniej_mecze m WHERE m.turniej_id = p_turniej;
  INSERT INTO turniej_mecze (
    id, turniej_id, numer, faza, grupa_id, kolejka, pozycja_w_drabince,
    druzyna_a_id, druzyna_b_id, zrodlo_a_mecz_id, zrodlo_b_mecz_id,
    zrodlo_a_typ, zrodlo_b_typ, arena_id, zaplanowany_at, status,
    zwyciezca_id, walkower_dla,
    zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
  )
  SELECT (m_meczow->>m.id::text)::uuid, v_id, m.numer, m.faza,
         (m_grupy->>m.grupa_id::text)::uuid, m.kolejka, m.pozycja_w_drabince,
         (m_druzyn->>m.druzyna_a_id::text)::uuid, (m_druzyn->>m.druzyna_b_id::text)::uuid,
         (m_meczow->>m.zrodlo_a_mecz_id::text)::uuid, (m_meczow->>m.zrodlo_b_mecz_id::text)::uuid,
         m.zrodlo_a_typ, m.zrodlo_b_typ,
         (m_areny->>m.arena_id::text)::uuid, m.zaplanowany_at,
         -- Próba zaczyna od zera: rozegrane w oryginale wracają do planu,
         -- wolne losy zostają walkowerem (drużyna i tak awansuje bez gry).
         CASE WHEN czy_wolny_los(m) THEN 'walkower' ELSE 'zaplanowany' END,
         CASE WHEN czy_wolny_los(m) THEN (m_druzyn->>m.zwyciezca_id::text)::uuid END,
         CASE WHEN czy_wolny_los(m) THEN (m_druzyn->>m.walkower_dla::text)::uuid END,
         (m_grupy->>m.zrodlo_a_grupa_id::text)::uuid, m.zrodlo_a_miejsce,
         (m_grupy->>m.zrodlo_b_grupa_id::text)::uuid, m.zrodlo_b_miejsce
    FROM turniej_mecze m WHERE m.turniej_id = p_turniej;

  -- Mecze kolejnych rund w kopii nie znają jeszcze nikogo poza wolnymi
  -- losami: drużyny z rozegranych w oryginale meczów zostały przeniesione
  -- razem z ich wynikami, więc czyścimy je tam, gdzie jest źródło.
  UPDATE turniej_mecze m SET
    druzyna_a_id = CASE WHEN m.zrodlo_a_mecz_id IS NOT NULL THEN NULL ELSE m.druzyna_a_id END,
    druzyna_b_id = CASE WHEN m.zrodlo_b_mecz_id IS NOT NULL THEN NULL ELSE m.druzyna_b_id END
   WHERE m.turniej_id = v_id AND (m.zrodlo_a_mecz_id IS NOT NULL OR m.zrodlo_b_mecz_id IS NOT NULL);
  -- To samo dla miejsc z grup (175): w próbie grupy zaczynają od zera.
  UPDATE turniej_mecze m SET
    druzyna_a_id = CASE WHEN m.zrodlo_a_grupa_id IS NOT NULL THEN NULL ELSE m.druzyna_a_id END,
    druzyna_b_id = CASE WHEN m.zrodlo_b_grupa_id IS NOT NULL THEN NULL ELSE m.druzyna_b_id END
   WHERE m.turniej_id = v_id AND (m.zrodlo_a_grupa_id IS NOT NULL OR m.zrodlo_b_grupa_id IS NOT NULL);
  PERFORM propaguj_zwyciezce_dla(m.id) FROM turniej_mecze m
   WHERE m.turniej_id = v_id AND m.status = 'walkower';

  -- Przerwy z nazwą (176): próba ma wyglądać jak dzień turnieju.
  INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa, opis)
  SELECT v_id, p.od_at, p.do_at, p.nazwa, p.opis
    FROM turniej_przerwy p WHERE p.turniej_id = p_turniej;

  RETURN v_id;
END $$;
GRANT EXECUTE ON FUNCTION utworz_probe_turnieju(uuid) TO authenticated;
