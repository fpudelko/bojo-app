-- 226_rezerwacje_obiektow.sql
--
-- Fundament modułu rezerwacji obiektów (decyzja właściciela 2026-12-23):
-- grafik boisk, cennik, rezerwacje z telefonu, serie i blokady. NA RAZIE
-- WYŁĄCZNIE DLA ADMINA: każda polityka niżej to `czy_admin()`, więc ani gracz,
-- ani niezalogowany nie widzi ani jednego wiersza, nawet pytając API wprost.
--
-- DLACZEGO NOWE TABELE, A NIE `bookings` / `venue_schedules` / `venue_pricing`
-- z migracji `008`. Tamten model nie zna boisk wewnątrz obiektu, wymaga konta
-- rezerwującego (rezerwacji z telefonu nie da się wpisać), a do tego, co
-- sprawdzone na bazie testowej:
--   * dwie osoby mogły wziąć TĘ SAMĄ godzinę: gracz nie widzi cudzych
--     rezerwacji (RLS), więc zajęty termin wyglądał na wolny, a baza niczego
--     nie pilnowała,
--   * gracz mógł wstawić sobie rezerwację od razu `confirmed` i za 0 zł, bo
--     cenę i status przysyłała przeglądarka.
-- Obie dziury zamyka sekcja 6 (stare tabele zostają, zapis tylko dla admina).
--
-- PŁATNOŚCI. Bramki nie ma, ale jest na nią miejsce: sposób płatności
-- w ustawieniach obiektu i przy rezerwacji, stan płatności OSOBNY od stanu
-- rezerwacji, cena zapisana w chwili rezerwacji i `wazna_do` (termin, po
-- którym nieopłacona rezerwacja zwolni godzinę; dziś nikt go nie ustawia).
--
-- CZAS. `data` + godziny ścienne w Polsce, bez strefy, jak `events.event_date`
-- i `event_time`. Koniec o północy to `24:00`, które Postgres w `time` przyjmuje.
--
-- Migracja wyłącznie DOKŁADA (i zawęża uprawnienia); puszczona drugi raz nic
-- nie psuje.

-- Potrzebne, żeby ograniczenie EXCLUDE umiało porównać uuid i smallint (`=`)
-- obok nakładania się przedziałów (`&&`).
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- 1. Ustawienia obiektu: wiersz tutaj = obiekt ma włączony moduł
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS obiekt_ustawienia (
  field_id           uuid PRIMARY KEY REFERENCES fields(id) ON DELETE CASCADE,
  wymaga_telefonu    boolean NOT NULL DEFAULT true,
  wymaga_email       boolean NOT NULL DEFAULT true,
  wymaga_konta       boolean NOT NULL DEFAULT false,
  auto_potwierdzanie boolean NOT NULL DEFAULT false,
  platnosc_sposob    text NOT NULL DEFAULT 'na_miejscu'
                     CHECK (platnosc_sposob IN ('na_miejscu', 'online')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  -- Obiekt musi mieć jak odpowiedzieć rezerwującemu.
  CONSTRAINT obiekt_ustawienia_jakis_kontakt
    CHECK (wymaga_telefonu OR wymaga_email OR wymaga_konta),
  -- Bez konta każda prośba czeka na zgodę, inaczej grafik da się zapchać
  -- zmyślonymi danymi.
  CONSTRAINT obiekt_ustawienia_auto_z_kontem
    CHECK (NOT auto_potwierdzanie OR wymaga_konta)
);

-- ---------------------------------------------------------------------------
-- 2. Boiska w obiekcie
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS obiekt_boiska (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id   uuid NOT NULL REFERENCES obiekt_ustawienia(field_id) ON DELETE CASCADE,
  nazwa      text NOT NULL CHECK (char_length(btrim(nazwa)) BETWEEN 1 AND 40),
  -- Na ile części da się je podzielić (hala na dwie połowy = 2).
  czesci     smallint NOT NULL DEFAULT 1 CHECK (czesci BETWEEN 1 AND 4),
  kolejnosc  smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_obiekt_boiska_field ON obiekt_boiska (field_id, kolejnosc);

-- ---------------------------------------------------------------------------
-- 3. Cennik = godziny otwarcia. Czego nie ma w cenniku, to jest zamknięte.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS obiekt_cennik (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  boisko_id   uuid NOT NULL REFERENCES obiekt_boiska(id) ON DELETE CASCADE,
  dzien       smallint NOT NULL CHECK (dzien BETWEEN 1 AND 7),  -- 1 = poniedziałek
  godz_od     time NOT NULL,
  godz_do     time NOT NULL,
  cena_grosze integer NOT NULL CHECK (cena_grosze BETWEEN 0 AND 1000000), -- za godzinę
  CHECK (godz_od < godz_do)
);
CREATE INDEX IF NOT EXISTS idx_obiekt_cennik_boisko ON obiekt_cennik (boisko_id, dzien);

-- ---------------------------------------------------------------------------
-- 4. Rezerwacje i blokady
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS obiekt_rezerwacje (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  boisko_id       uuid NOT NULL REFERENCES obiekt_boiska(id) ON DELETE CASCADE,
  data            date NOT NULL,
  godz_od         time NOT NULL,
  godz_do         time NOT NULL,
  -- NULL = całe boisko, 1..n = jedna część.
  czesc           smallint CHECK (czesc BETWEEN 1 AND 4),
  rodzaj          text NOT NULL DEFAULT 'rezerwacja' CHECK (rodzaj IN ('rezerwacja', 'blokada')),
  status          text NOT NULL DEFAULT 'potwierdzona'
                  CHECK (status IN ('prosba', 'potwierdzona', 'odmowiona', 'odwolana')),
  seria_id        uuid,
  nazwa           text NOT NULL CHECK (char_length(btrim(nazwa)) BETWEEN 1 AND 80),
  telefon         text CHECK (char_length(telefon) <= 30),
  email           text CHECK (char_length(email) <= 200),
  notatka         text CHECK (char_length(notatka) <= 500),
  user_id         uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_id        uuid REFERENCES events(id) ON DELETE SET NULL,
  cena_grosze     integer NOT NULL DEFAULT 0 CHECK (cena_grosze BETWEEN 0 AND 10000000),
  platnosc_sposob text NOT NULL DEFAULT 'na_miejscu' CHECK (platnosc_sposob IN ('na_miejscu', 'online')),
  platnosc_stan   text NOT NULL DEFAULT 'nieoplacona'
                  CHECK (platnosc_stan IN ('nieoplacona', 'oplacona', 'zwrocona')),
  wazna_do        timestamptz,
  utworzyl        uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  okres           tsrange GENERATED ALWAYS AS (tsrange(data + godz_od, data + godz_do)) STORED,
  zajmuje         int4range GENERATED ALWAYS AS (
                    CASE WHEN czesc IS NULL THEN int4range(1, NULL)
                         ELSE int4range(czesc::int, czesc::int + 1) END) STORED,
  CHECK (godz_od < godz_do),
  -- SEDNO TEJ TABELI. Dwóch rezerwacji tego samego kawałka boiska w tym samym
  -- czasie nie da się zapisać, także gdy dwie osoby klikną jednocześnie
  -- (sprawdzenie w aplikacji zawsze przegrywa taki wyścig). Prośba też trzyma
  -- termin, bo inaczej obiekt potwierdzałby dwie na tę samą godzinę.
  CONSTRAINT obiekt_rezerwacje_bez_nakladania
    EXCLUDE USING gist (boisko_id WITH =, zajmuje WITH &&, okres WITH &&)
    WHERE (status IN ('prosba', 'potwierdzona'))
);
CREATE INDEX IF NOT EXISTS idx_obiekt_rezerwacje_dzien ON obiekt_rezerwacje (boisko_id, data);
CREATE INDEX IF NOT EXISTS idx_obiekt_rezerwacje_seria ON obiekt_rezerwacje (seria_id) WHERE seria_id IS NOT NULL;

COMMENT ON TABLE obiekt_rezerwacje IS
  'Grafik obiektu: rezerwacje (także z telefonu, bez konta) i blokady. Dane kontaktowe klientów obiektu, więc odczyt wyłącznie dla admina (migracja 226).';

-- ---------------------------------------------------------------------------
-- 5. Uprawnienia: tylko admin
-- ---------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['obiekt_ustawienia', 'obiekt_boiska', 'obiekt_cennik', 'obiekt_rezerwacje'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM anon', t);
    EXECUTE format('DROP POLICY IF EXISTS "Tylko admin" ON %I', t);
    EXECUTE format('CREATE POLICY "Tylko admin" ON %I FOR ALL TO authenticated
                    USING ((SELECT public.czy_admin())) WITH CHECK ((SELECT public.czy_admin()))', t);
  END LOOP;
END $$;

-- Funkcje niżej są SECURITY INVOKER: działają z uprawnieniami wołającego, więc
-- granicą pozostają polityki wyżej, a nie warunek wpisany w każdą funkcję.

-- Cena terminu z cennika. NULL, gdy choć minuta wypada poza godzinami otwarcia.
CREATE OR REPLACE FUNCTION cena_terminu_obiektu(p_boisko uuid, p_data date, p_od time, p_do time)
RETURNS integer
LANGUAGE sql STABLE
SET search_path = public
AS $$
  WITH kawalki AS (
    SELECT extract(epoch FROM least(c.godz_do, p_do) - greatest(c.godz_od, p_od)) / 60 AS minuty,
           c.cena_grosze
      FROM obiekt_cennik c
     WHERE c.boisko_id = p_boisko
       AND c.dzien = extract(isodow FROM p_data)
       AND c.godz_od < p_do AND c.godz_do > p_od
  )
  SELECT CASE WHEN sum(minuty) = extract(epoch FROM p_do - p_od) / 60
              THEN round(sum(minuty * cena_grosze) / 60)::int END
    FROM kawalki;
$$;

-- Dodaje jedną rezerwację albo serię. Zwraca {dodane, zajete: [daty], seria_id}.
-- Gdy któryś termin jest zajęty i `p_pomin_zajete` = false, NIE dodaje nic
-- i oddaje listę dat, żeby zarządca zdecydował.
CREATE OR REPLACE FUNCTION dodaj_rezerwacje_obiektu(
  p_boisko uuid, p_data date, p_od time, p_do time, p_nazwa text,
  p_rodzaj text DEFAULT 'rezerwacja', p_czesc smallint DEFAULT NULL,
  p_telefon text DEFAULT NULL, p_email text DEFAULT NULL, p_notatka text DEFAULT NULL,
  p_cena_grosze integer DEFAULT NULL, p_co_ile_dni integer DEFAULT NULL,
  p_do_dnia date DEFAULT NULL, p_pomin_zajete boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_czesci  smallint;
  v_sposob  text;
  v_daty    date[];
  v_zajete  date[];
  v_seria   uuid;
  v_dodane  integer;
BEGIN
  SELECT b.czesci, u.platnosc_sposob INTO v_czesci, v_sposob
    FROM obiekt_boiska b JOIN obiekt_ustawienia u ON u.field_id = b.field_id
   WHERE b.id = p_boisko;
  IF v_czesci IS NULL THEN RAISE EXCEPTION 'Nie znaleziono boiska.'; END IF;
  IF p_od >= p_do THEN RAISE EXCEPTION 'Koniec musi być później niż początek.'; END IF;
  IF p_czesc IS NOT NULL AND (v_czesci = 1 OR p_czesc > v_czesci) THEN
    RAISE EXCEPTION 'To boisko nie ma takiej części.';
  END IF;

  IF p_co_ile_dni IS NULL THEN
    v_daty := ARRAY[p_data];
  ELSE
    IF p_co_ile_dni NOT IN (1, 7) THEN RAISE EXCEPTION 'Powtarzać można codziennie albo co tydzień.'; END IF;
    IF p_do_dnia IS NULL OR p_do_dnia < p_data THEN RAISE EXCEPTION 'Podaj, do kiedy powtarzać.'; END IF;
    IF p_do_dnia > p_data + 366 THEN RAISE EXCEPTION 'Serię można założyć najwyżej na rok.'; END IF;
    SELECT array_agg(d::date) INTO v_daty
      FROM generate_series(p_data::timestamp, p_do_dnia::timestamp, make_interval(days => p_co_ile_dni)) d;
    v_seria := gen_random_uuid();
  END IF;

  SELECT coalesce(array_agg(d ORDER BY d), '{}') INTO v_zajete
    FROM unnest(v_daty) d
   WHERE EXISTS (
     SELECT 1 FROM obiekt_rezerwacje r
      WHERE r.boisko_id = p_boisko AND r.data = d
        AND r.status IN ('prosba', 'potwierdzona')
        AND r.godz_od < p_do AND r.godz_do > p_od
        AND (r.czesc IS NULL OR p_czesc IS NULL OR r.czesc = p_czesc));

  IF cardinality(v_zajete) > 0 AND NOT p_pomin_zajete THEN
    RETURN jsonb_build_object('dodane', 0, 'zajete', to_jsonb(v_zajete), 'seria_id', NULL);
  END IF;

  INSERT INTO obiekt_rezerwacje
    (boisko_id, data, godz_od, godz_do, czesc, rodzaj, seria_id, nazwa,
     telefon, email, notatka, cena_grosze, platnosc_sposob)
  SELECT p_boisko, d, p_od, p_do, p_czesc, p_rodzaj, v_seria, btrim(p_nazwa),
         nullif(btrim(p_telefon), ''), nullif(btrim(p_email), ''), nullif(btrim(p_notatka), ''),
         CASE WHEN p_rodzaj = 'blokada' THEN 0
              -- Część boiska kosztuje proporcjonalnie (połowa = połowa ceny);
              -- zarządca może wpisać własną kwotę.
              ELSE coalesce(p_cena_grosze,
                            round(cena_terminu_obiektu(p_boisko, d, p_od, p_do)::numeric
                                  / CASE WHEN p_czesc IS NULL THEN 1 ELSE v_czesci END)::int, 0) END,
         v_sposob
    FROM unnest(v_daty) d
   WHERE NOT (d = ANY (v_zajete));
  GET DIAGNOSTICS v_dodane = ROW_COUNT;

  RETURN jsonb_build_object('dodane', v_dodane, 'zajete', to_jsonb(v_zajete), 'seria_id', v_seria);
END;
$$;

-- Podmienia cały cennik wskazanych boisk w jednej transakcji. Osobne DELETE
-- i INSERT z przeglądarki przy zerwanym połączeniu zostawiałyby obiekt bez cen.
CREATE OR REPLACE FUNCTION zapisz_cennik_obiektu(p_boiska uuid[], p_pozycje jsonb)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (SELECT count(*) FROM obiekt_boiska WHERE id = ANY (p_boiska)) <> cardinality(p_boiska) THEN
    RAISE EXCEPTION 'Nie znaleziono boiska.';
  END IF;
  DELETE FROM obiekt_cennik WHERE boisko_id = ANY (p_boiska);
  INSERT INTO obiekt_cennik (boisko_id, dzien, godz_od, godz_do, cena_grosze)
  SELECT b, p.dzien, p.godz_od, p.godz_do, p.cena_grosze
    FROM unnest(p_boiska) b,
         jsonb_to_recordset(p_pozycje) AS p(dzien smallint, godz_od time, godz_do time, cena_grosze integer);
END;
$$;

-- Włącza moduł dla obiektu z katalogu: ustawienia, boiska i cennik naraz.
CREATE OR REPLACE FUNCTION uruchom_rezerwacje_obiektu(
  p_field uuid, p_boiska jsonb, p_pozycje jsonb,
  p_telefon boolean, p_email boolean, p_konto boolean, p_auto boolean
) RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE v_ids uuid[];
BEGIN
  IF jsonb_array_length(p_boiska) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'Podaj od 1 do 20 boisk.';
  END IF;
  INSERT INTO obiekt_ustawienia (field_id, wymaga_telefonu, wymaga_email, wymaga_konta, auto_potwierdzanie)
  VALUES (p_field, p_telefon, p_email, p_konto, p_auto);

  WITH nowe AS (
    INSERT INTO obiekt_boiska (field_id, nazwa, czesci, kolejnosc)
    SELECT p_field, btrim(b.w->>'nazwa'), coalesce((b.w->>'czesci')::smallint, 1), b.nr
      FROM jsonb_array_elements(p_boiska) WITH ORDINALITY AS b(w, nr)
    RETURNING id
  ) SELECT array_agg(id) INTO v_ids FROM nowe;

  PERFORM zapisz_cennik_obiektu(v_ids, p_pozycje);
END;
$$;

REVOKE ALL ON FUNCTION cena_terminu_obiektu(uuid, date, time, time) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION dodaj_rezerwacje_obiektu(uuid, date, time, time, text, text, smallint, text, text, text, integer, integer, date, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION zapisz_cennik_obiektu(uuid[], jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION uruchom_rezerwacje_obiektu(uuid, jsonb, jsonb, boolean, boolean, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION cena_terminu_obiektu(uuid, date, time, time) TO authenticated;
GRANT EXECUTE ON FUNCTION dodaj_rezerwacje_obiektu(uuid, date, time, time, text, text, smallint, text, text, text, integer, integer, date, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION zapisz_cennik_obiektu(uuid[], jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION uruchom_rezerwacje_obiektu(uuid, jsonb, jsonb, boolean, boolean, boolean, boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Stary moduł (`008`): zapis tylko dla admina
-- ---------------------------------------------------------------------------
-- Interfejs był za flagą, ale flaga nie chroni przed nikim: klucz `anon` jest
-- jawny, więc rezerwację „potwierdzoną za 0 zł” dało się wstawić jednym
-- zapytaniem. Odczyt własnych wierszy zostaje, danych nie ruszamy.
DROP POLICY IF EXISTS "Users can create bookings" ON bookings;
DROP POLICY IF EXISTS "Users can cancel own pending bookings" ON bookings;
DROP POLICY IF EXISTS "Managers can update bookings for their fields" ON bookings;
DROP POLICY IF EXISTS "Tylko admin zapisuje" ON bookings;
CREATE POLICY "Tylko admin zapisuje" ON bookings FOR ALL TO authenticated
  USING ((SELECT public.czy_admin())) WITH CHECK ((SELECT public.czy_admin()));
