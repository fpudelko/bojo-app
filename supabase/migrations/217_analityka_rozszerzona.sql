-- 217_analityka_rozszerzona.sql — więcej pomiaru, w tych samych granicach prywatności.
--
-- DLACZEGO. Po raporcie turnieju (216) właściciel poprosił: „zbierajmy co się da,
-- co jest czyste prawnie i nie wpływa na doświadczenie użytkownika; potem będziemy
-- analizować”. Dotąd wiedzieliśmy, ILE osób weszło, ale nie: jak długo zostały, kto
-- jest na stronie TERAZ (dzień turnieju), czy nowe konta wracają, ile kliknięć dostał
-- sponsor, ile wejść przyszło z linku wysłanego przez organizatora. Do tego lejek
-- w `/admin/analityka` ciągnął surowe zdarzenia z limitem 10 000 i pokazywał „9999”.
--
-- GRANICE (bez zmian względem 214). Żadnego identyfikatora w przeglądarce. Czas na
-- stronie przypinamy do wiersza wejścia, a aktualizację przyjmujemy tylko od tej
-- samej osoby w tym samym dniu: serwer liczy jeszcze raz pseudonim dnia z IP
-- i przeglądarki i porównuje. Po północy sól znika, więc wiersza z wczoraj nikt
-- już nie przedłuży. IP dalej nie trafia do żadnej tabeli.
--
-- Same dokładające zmiany (kolumny bez NOT NULL, funkcje). `DROP FUNCTION` niżej
-- usuwa starą wersję `zapisz_odslone` (zwracała void, teraz numer wejścia):
-- Postgres nie zmienia typu wyniku przez CREATE OR REPLACE.

-- ── 1. Nowe kolumny wejścia ─────────────────────────────────────────────────
ALTER TABLE odslony ADD COLUMN IF NOT EXISTS czas_s   integer;     -- widoczny czas na stronie, sekundy
ALTER TABLE odslony ADD COLUMN IF NOT EXISTS ostatnio timestamptz; -- ostatni sygnał „strona otwarta”
ALTER TABLE odslony ADD COLUMN IF NOT EXISTS pwa      boolean;     -- wejście z zainstalowanej aplikacji

-- „Kto jest teraz”: szukamy po ostatnim sygnale z ostatnich godzin.
CREATE INDEX IF NOT EXISTS idx_odslony_ostatnio ON odslony (ostatnio DESC) WHERE ostatnio IS NOT NULL;

-- ── 2. Pseudonim dnia w jednym miejscu ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public._gosc_dnia(p_ip text, p_ua text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_dzien date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_sol   bytea;
BEGIN
  SELECT s.sol INTO v_sol FROM odslony_sol s WHERE s.dzien = v_dzien;
  IF v_sol IS NULL THEN
    INSERT INTO odslony_sol (dzien, sol) VALUES (v_dzien, gen_random_bytes(32))
      ON CONFLICT (dzien) DO NOTHING;
    SELECT s.sol INTO v_sol FROM odslony_sol s WHERE s.dzien = v_dzien;
    DELETE FROM odslony_sol WHERE dzien < v_dzien;
  END IF;
  RETURN left(encode(digest(
           v_sol || convert_to(coalesce(p_ip, '') || '|' || coalesce(left(p_ua, 400), ''), 'UTF8'),
           'sha256'), 'hex'), 16);
END $$;
REVOKE ALL ON FUNCTION public._gosc_dnia(text, text) FROM PUBLIC, anon, authenticated;

-- ── 3. Zapis wejścia: teraz zwraca jego numer ───────────────────────────────
DROP FUNCTION IF EXISTS public.zapisz_odslone(text, text, text, text, text, text, text, text, text, text, text);

CREATE OR REPLACE FUNCTION public.zapisz_odslone(
  p_sciezka    text,
  p_zakladka   text DEFAULT NULL,
  p_zrodlo     text DEFAULT NULL,
  p_ref_host   text DEFAULT NULL,
  p_kampania   text DEFAULT NULL,
  p_urzadzenie text DEFAULT NULL,
  p_ip         text DEFAULT NULL,
  p_ua         text DEFAULT NULL,
  p_miasto     text DEFAULT NULL,
  p_region     text DEFAULT NULL,
  p_kraj       text DEFAULT NULL,
  p_pwa        boolean DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_dzien     date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_gosc      text;
  v_id        bigint;
  v_sciezka   text := left(coalesce(p_sciezka, ''), 300);
  v_zakladka  text := nullif(left(lower(btrim(coalesce(p_zakladka, ''))), 30), '');
  v_seg       text[];
  v_s1        text;
  v_s2        text;
  v_s3        text;
  v_s4        text;
  v_rodzaj    text;
  v_podstrona text;
  v_szczegol  text;
  v_turniej   uuid;
  v_mecz      uuid;
  v_zrodlo    text := coalesce(p_zrodlo, 'bezposrednie');
  c_uuid CONSTANT text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
BEGIN
  IF v_sciezka !~ '^/' THEN
    RETURN NULL;
  END IF;
  IF v_sciezka ~ '^/admin(/|$)' THEN
    RETURN NULL;
  END IF;
  IF v_zrodlo NOT IN ('wyszukiwarka', 'model', 'zewnetrzne', 'bezposrednie', 'wewnetrzne') THEN
    v_zrodlo := 'bezposrednie';
  END IF;

  v_gosc := public._gosc_dnia(p_ip, p_ua);

  v_seg := string_to_array(split_part(v_sciezka, '?', 1), '/');
  v_s1 := coalesce(v_seg[2], '');
  v_s2 := coalesce(v_seg[3], '');
  v_s3 := coalesce(v_seg[4], '');
  v_s4 := coalesce(v_seg[5], '');

  IF v_s1 IN ('turnieje', 'ligi') AND v_s2 NOT IN ('', 'nowe', 'nowy') THEN
    IF lower(v_s2) ~ c_uuid THEN
      SELECT t.id INTO v_turniej FROM turnieje t WHERE t.id = lower(v_s2)::uuid;
    ELSE
      SELECT a.turniej_id INTO v_turniej FROM adresy_z_nazwa a
       WHERE a.slug = lower(v_s2) AND a.turniej_id IS NOT NULL;
    END IF;
    v_podstrona := CASE WHEN v_s3 = '' THEN 'info' ELSE left(v_s3, 30) END;
    IF v_s3 IN ('mecz', 'druzyna') AND v_s4 <> '' THEN
      IF v_s3 = 'mecz' AND lower(v_s4) ~ c_uuid THEN
        SELECT m.numer::text INTO v_szczegol FROM turniej_mecze m WHERE m.id = lower(v_s4)::uuid;
      ELSE
        v_szczegol := left(lower(v_s4), 40);
      END IF;
    END IF;
  ELSIF v_s1 = 't' AND v_s2 <> '' THEN
    SELECT d.turniej_id, d.id::text INTO v_turniej, v_szczegol
      FROM turniej_druzyny d WHERE upper(d.kod_dolaczenia) = upper(v_s2);
    v_podstrona := 'link_druzyny';
  ELSIF v_s1 = 'k' AND v_s2 <> '' THEN
    SELECT k.turniej_id, k.druzyna_id::text INTO v_turniej, v_szczegol
      FROM turniej_kody_kapitana k WHERE k.kod = upper(v_s2);
    v_podstrona := 'link_kapitana';
  ELSIF v_s1 = 'o' AND v_s2 <> '' THEN
    SELECT z.turniej_id INTO v_turniej FROM turniej_zaproszenia_osob z WHERE z.kod = upper(v_s2);
    v_podstrona := 'zaproszenie';
  ELSIF v_s1 = 'wydarzenia' AND v_s2 NOT IN ('', 'nowe') THEN
    IF lower(v_s2) ~ c_uuid THEN
      SELECT e.id INTO v_mecz FROM events e WHERE e.id = lower(v_s2)::uuid;
    ELSE
      SELECT a.event_id INTO v_mecz FROM adresy_z_nazwa a
       WHERE a.slug = lower(v_s2) AND a.event_id IS NOT NULL;
    END IF;
    v_podstrona := CASE WHEN v_s3 = '' THEN 'info' ELSE left(v_s3, 30) END;
  ELSIF v_s1 = 'd' AND v_s2 <> '' THEN
    SELECT e.id INTO v_mecz FROM events e WHERE e.join_code = v_s2;
    v_podstrona := 'link_meczu';
  END IF;

  IF v_turniej IS NULL THEN
    v_zakladka := NULL;
  END IF;

  -- Powtórka w 30 s (jak w 214). Zwracamy numer TAMTEGO wejścia: czas na stronie
  -- dopisze się do niego, zamiast przepaść.
  SELECT o.id INTO v_id FROM odslony o
   WHERE o.gosc = v_gosc
     AND o.created_at > now() - interval '30 seconds'
     AND o.zakladka IS NOT DISTINCT FROM v_zakladka
     AND CASE
           WHEN v_turniej IS NOT NULL THEN
             o.turniej_id = v_turniej
             AND o.podstrona IS NOT DISTINCT FROM v_podstrona
             AND o.szczegol IS NOT DISTINCT FROM v_szczegol
           WHEN v_mecz IS NOT NULL THEN
             o.event_id = v_mecz AND o.turniej_id IS NULL
           ELSE o.sciezka = v_sciezka
         END
   ORDER BY o.created_at DESC
   LIMIT 1;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  v_rodzaj := CASE
    WHEN v_turniej IS NOT NULL THEN 'turniej'
    WHEN v_mecz IS NOT NULL THEN 'mecz'
    WHEN v_s1 = '' THEN 'glowna'
    ELSE left(v_s1, 30)
  END;

  INSERT INTO odslony (
    dzien, gosc, user_id, sciezka, rodzaj, podstrona, zakladka, szczegol,
    turniej_id, event_id, zrodlo, ref_host, kampania, urzadzenie, miasto, region, kraj, pwa
  ) VALUES (
    v_dzien, v_gosc, auth.uid(), v_sciezka, v_rodzaj,
    CASE WHEN v_turniej IS NOT NULL OR v_mecz IS NOT NULL THEN v_podstrona END,
    v_zakladka,
    v_szczegol, v_turniej, v_mecz, v_zrodlo,
    nullif(left(lower(btrim(coalesce(p_ref_host, ''))), 100), ''),
    nullif(left(lower(btrim(coalesce(p_kampania, ''))), 60), ''),
    CASE WHEN p_urzadzenie IN ('telefon', 'tablet', 'komputer') THEN p_urzadzenie END,
    nullif(left(btrim(coalesce(p_miasto, '')), 80), ''),
    nullif(left(btrim(coalesce(p_region, '')), 20), ''),
    nullif(left(upper(btrim(coalesce(p_kraj, ''))), 2), ''),
    p_pwa
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.zapisz_odslone(text, text, text, text, text, text, text, text, text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.zapisz_odslone(text, text, text, text, text, text, text, text, text, text, text, boolean)
  TO anon, authenticated, service_role;

-- ── 4. Czas na stronie ──────────────────────────────────────────────────────
-- Przeglądarka co minutę (i przy zamknięciu karty) mówi: „wejście N trwa już S
-- sekund widocznego czasu”. Przyjmujemy tylko od tej samej osoby w tym samym dniu
-- (pseudonim liczony jeszcze raz z IP i przeglądarki) i tylko w górę, do 12 h
-- (ekran turniejowy na telewizorze potrafi wisieć cały dzień).
CREATE OR REPLACE FUNCTION public.odslona_trwa(
  p_id      bigint,
  p_sekundy integer,
  p_ip      text DEFAULT NULL,
  p_ua      text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF p_id IS NULL OR p_sekundy IS NULL OR p_sekundy < 0 THEN
    RETURN;
  END IF;
  UPDATE odslony o
     SET czas_s   = greatest(coalesce(o.czas_s, 0), least(p_sekundy, 43200)),
         ostatnio = now()
   WHERE o.id = p_id
     AND o.dzien = (now() AT TIME ZONE 'Europe/Warsaw')::date
     AND o.gosc = public._gosc_dnia(p_ip, p_ua);
END $$;
REVOKE ALL ON FUNCTION public.odslona_trwa(bigint, integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.odslona_trwa(bigint, integer, text, text) TO anon, authenticated, service_role;

-- Kto może czytać raport: cały serwis tylko admin, jeden turniej także organizator
-- po udostępnieniu (215/216).
CREATE OR REPLACE FUNCTION public._analityka_wolno(p_turniej uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_turniej IS NULL THEN
    IF NOT public.czy_admin() THEN
      RAISE EXCEPTION 'Tylko dla administratora' USING ERRCODE = '42501';
    END IF;
  ELSIF NOT public.moze_widziec_statystyki_turnieju(p_turniej) THEN
    RAISE EXCEPTION 'Statystyki tego turnieju nie są udostępnione' USING ERRCODE = '42501';
  END IF;
END $$;
REVOKE ALL ON FUNCTION public._analityka_wolno(uuid) FROM PUBLIC, anon, authenticated;

-- Obsługa (organizator, osoby turnieju, admini) liczona w dniu po pseudonimie,
-- tak jak w 215: jej wejścia nie są publicznością.
CREATE OR REPLACE FUNCTION public._odslony_publicznosci(p_turniej uuid, p_od date, p_do date)
RETURNS SETOF odslony
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH obsluga AS (
    SELECT t.organizator_id AS uid FROM turnieje t WHERE t.id = p_turniej
    UNION SELECT os.user_id FROM turniej_osoby os WHERE os.turniej_id = p_turniej
    UNION SELECT p.id FROM profiles p WHERE p.is_admin
  )
  SELECT x.* FROM odslony x
   WHERE x.dzien BETWEEN p_od AND p_do
     AND (p_turniej IS NULL OR x.turniej_id = p_turniej)
     AND NOT EXISTS (SELECT 1 FROM odslony y JOIN obsluga s ON s.uid = y.user_id
                      WHERE y.dzien = x.dzien AND y.gosc = x.gosc)
$$;
REVOKE ALL ON FUNCTION public._odslony_publicznosci(uuid, date, date) FROM PUBLIC, anon, authenticated;

-- ── 5. Teraz na stronie ─────────────────────────────────────────────────────
-- „Teraz” = ostatni sygnał z otwartej karty w ciągu 3 minut (sygnał idzie co
-- minutę, gdy karta jest widoczna). Każdą osobę liczymy raz, w miejscu, w którym
-- była ostatnio.
CREATE OR REPLACE FUNCTION public.analityka_teraz(p_turniej uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dzis date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v jsonb;
BEGIN
  PERFORM public._analityka_wolno(p_turniej);

  WITH o AS (
    SELECT * FROM public._odslony_publicznosci(p_turniej, v_dzis - 1, v_dzis)
  ),
  ostatnie AS (
    SELECT DISTINCT ON (o.dzien, o.gosc) o.*, coalesce(o.ostatnio, o.created_at) AS sygnal
      FROM o
     ORDER BY o.dzien, o.gosc, coalesce(o.ostatnio, o.created_at) DESC
  ),
  teraz AS (SELECT * FROM ostatnie WHERE sygnal > now() - interval '3 minutes')
  SELECT jsonb_build_object(
    'teraz', (SELECT count(*) FROM teraz),
    'ostatnia_godzina', (SELECT count(*) FROM ostatnie WHERE sygnal > now() - interval '1 hour'),
    'dzis', (SELECT count(DISTINCT o.gosc) FROM o WHERE o.dzien = v_dzis),
    'ekrany', (SELECT count(*) FROM teraz WHERE teraz.podstrona = 'ekran'),
    'turnieje', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'teraz')::int DESC) FROM (
        SELECT jsonb_build_object('id', t.id, 'nazwa', t.nazwa, 'teraz', count(*)) AS r
          FROM teraz JOIN turnieje t ON t.id = teraz.turniej_id
         GROUP BY t.id, t.nazwa) q), '[]'::jsonb),
    'strony', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'teraz')::int DESC) FROM (
        SELECT jsonb_build_object('strona', x.strona, 'teraz', count(*)) AS r
          FROM (SELECT CASE WHEN p_turniej IS NOT NULL
                            THEN coalesce(teraz.podstrona, 'info') || coalesce(' · ' || teraz.zakladka, '')
                            ELSE teraz.sciezka END AS strona
                  FROM teraz) x
         GROUP BY x.strona ORDER BY count(*) DESC LIMIT 15) q), '[]'::jsonb),
    'urzadzenia', coalesce((
      SELECT jsonb_object_agg(x.u, x.ile) FROM (
        SELECT coalesce(teraz.urzadzenie, 'nieznane') AS u, count(*) AS ile FROM teraz GROUP BY 1) x), '{}'::jsonb),
    'minuty', coalesce((
      -- Ostatnia godzina minuta po minucie: ile osób dało znak życia.
      SELECT jsonb_agg(jsonb_build_object('minuta', m.minuta, 'osoby', coalesce(x.ile, 0)) ORDER BY m.minuta)
        FROM generate_series(date_trunc('minute', now()) - interval '59 minutes',
                             date_trunc('minute', now()), interval '1 minute') AS m(minuta)
        LEFT JOIN (
          SELECT date_trunc('minute', coalesce(o.ostatnio, o.created_at)) AS minuta, count(DISTINCT o.gosc) AS ile
            FROM o WHERE coalesce(o.ostatnio, o.created_at) > now() - interval '1 hour'
           GROUP BY 1) x ON x.minuta = m.minuta), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_teraz(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_teraz(uuid) TO authenticated;

-- ── 6. Zaangażowanie: jak długo i ile stron ─────────────────────────────────
CREATE OR REPLACE FUNCTION public.analityka_zaangazowanie(p_od date, p_do date, p_turniej uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v jsonb;
BEGIN
  PERFORM public._analityka_wolno(p_turniej);

  WITH o AS (
    SELECT * FROM public._odslony_publicznosci(p_turniej, p_od, p_do)
  ),
  wizyty AS (
    SELECT o.dzien, o.gosc, count(*) AS stron, sum(coalesce(o.czas_s, 0)) AS czas,
           bool_or(coalesce(o.pwa, false)) AS pwa
      FROM o GROUP BY o.dzien, o.gosc
  )
  SELECT jsonb_build_object(
    'wizyty', (SELECT count(*) FROM wizyty),
    'z_pomiarem', (SELECT count(*) FROM o WHERE o.czas_s IS NOT NULL),
    'mediana_s', (SELECT round(percentile_cont(0.5) WITHIN GROUP (ORDER BY o.czas_s)::numeric)
                    FROM o WHERE o.czas_s IS NOT NULL),
    'mediana_wizyty_s', (SELECT round(percentile_cont(0.5) WITHIN GROUP (ORDER BY w.czas)::numeric)
                           FROM wizyty w WHERE w.czas > 0),
    'czas_laczny_s', (SELECT coalesce(sum(w.czas), 0) FROM wizyty w),
    'srednio_stron', (SELECT round(avg(w.stron), 1) FROM wizyty w),
    'jedna_strona', (SELECT count(*) FROM wizyty w WHERE w.stron = 1),
    'ponad_minute', (SELECT count(*) FROM wizyty w WHERE w.czas >= 60),
    'pwa', (SELECT count(*) FROM wizyty w WHERE w.pwa),
    'strony', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        -- Dla turnieju: podstrona i zakładka (podpisy robi `nazwaPodstrony()`);
        -- dla całego serwisu: rodzaj strony.
        SELECT jsonb_build_object(
                 'strona', x.strona, 'podstrona', x.ps, 'zakladka', x.zk,
                 'goscie', count(DISTINCT (x.dzien, x.gosc)),
                 'mediana_s', round(percentile_cont(0.5) WITHIN GROUP (ORDER BY x.czas_s)::numeric),
                 'czas_laczny_s', coalesce(sum(x.czas_s), 0)) AS r
          FROM (SELECT o.dzien, o.gosc, o.czas_s,
                       CASE WHEN p_turniej IS NOT NULL THEN NULL ELSE o.rodzaj END AS strona,
                       CASE WHEN p_turniej IS NOT NULL THEN o.podstrona END AS ps,
                       CASE WHEN p_turniej IS NOT NULL THEN o.zakladka END AS zk
                  FROM o) x
         GROUP BY x.strona, x.ps, x.zk ORDER BY count(DISTINCT (x.dzien, x.gosc)) DESC LIMIT 15) q), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_zaangazowanie(date, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_zaangazowanie(date, date, uuid) TO authenticated;

-- ── 7. Akcje (lejek) liczone w bazie ────────────────────────────────────────
-- Zastępuje pobieranie surowych zdarzeń do przeglądarki (limit 10 000, który
-- panel pokazywał jako „9999 zdarzeń”). Reguły jak w `lib/analytics.ts`
-- (`powtarzalnoscOrganizatora`, `konwersjaGoscia`, `zrodloZdarzenia`).
CREATE OR REPLACE FUNCTION public.analityka_akcje(p_dni integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dni integer := least(greatest(coalesce(p_dni, 30), 1), 366);
  v_od  timestamptz := now() - make_interval(days => least(greatest(coalesce(p_dni, 30), 1), 366));
  v     jsonb;
BEGIN
  PERFORM public._analityka_wolno(NULL);

  WITH e AS (
    SELECT a.*, (a.created_at AT TIME ZONE 'Europe/Warsaw')::date AS dzien
      FROM analytics_events a WHERE a.created_at >= v_od
  ),
  dni_osob AS (
    SELECT e.user_id, count(DISTINCT e.dzien) AS dni FROM e WHERE e.user_id IS NOT NULL GROUP BY 1
  ),
  org AS (
    SELECT e.user_id, array_agg(e.created_at ORDER BY e.created_at) AS czasy
      FROM e WHERE e.event_type = 'event_created' AND e.user_id IS NOT NULL GROUP BY 1
  )
  SELECT jsonb_build_object(
    'dni_okna', v_dni,
    'zdarzenia', (SELECT count(*) FROM e),
    'aktywni_dzis', (SELECT count(DISTINCT e.user_id) FROM e WHERE e.created_at >= now() - interval '1 day'),
    'aktywni_7', (SELECT count(DISTINCT e.user_id) FROM e WHERE e.created_at >= now() - interval '7 days'),
    'aktywni_okno', (SELECT count(*) FROM dni_osob),
    'powracajacy', (SELECT count(*) FROM dni_osob WHERE dni >= 2),
    'typy', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'okno')::int DESC) FROM (
        SELECT jsonb_build_object(
                 'typ', e.event_type,
                 'dzis', count(*) FILTER (WHERE e.created_at >= now() - interval '1 day'),
                 'd7', count(*) FILTER (WHERE e.created_at >= now() - interval '7 days'),
                 'okno', count(*),
                 'osoby', count(DISTINCT e.user_id)) AS r
          FROM e GROUP BY e.event_type) q), '[]'::jsonb),
    'dni', coalesce((
      SELECT jsonb_agg(jsonb_build_object('dzien', d.dzien::date, 'zdarzenia', coalesce(x.ile, 0),
                                          'osoby', coalesce(x.osoby, 0)) ORDER BY d.dzien)
        FROM generate_series((now() AT TIME ZONE 'Europe/Warsaw')::date - 13,
                             (now() AT TIME ZONE 'Europe/Warsaw')::date, interval '1 day') AS d(dzien)
        LEFT JOIN (SELECT e.dzien, count(*) AS ile, count(DISTINCT e.user_id) AS osoby
                     FROM e GROUP BY e.dzien) x ON x.dzien = d.dzien::date), '[]'::jsonb),
    'organizatorzy', (SELECT jsonb_build_object(
        'organizatorzy', count(*),
        'z_drugim', count(*) FILTER (WHERE array_length(org.czasy, 1) >= 2),
        'mediana_dni', (SELECT round(percentile_cont(0.5) WITHIN GROUP (
                                 ORDER BY round(extract(epoch FROM o2.czasy[2] - o2.czasy[1]) / 86400))::numeric)
                          FROM org o2 WHERE array_length(o2.czasy, 1) >= 2))
      FROM org),
    'goscie', jsonb_build_object(
        'zapisy', (SELECT count(*) FROM e WHERE e.event_type = 'guest_joined'),
        'przejecia', (SELECT count(*) FROM e WHERE e.event_type = 'guest_claimed')),
    'boisko_zrodla_7', coalesce((
      SELECT jsonb_agg(jsonb_build_object('zrodlo', x.zrodlo, 'ile', x.ile) ORDER BY x.ile DESC, x.zrodlo)
        FROM (SELECT CASE WHEN e.metadata->>'zrodlo' IN ('wyszukiwarka', 'model', 'zewnetrzne', 'bezposrednie', 'wewnetrzne')
                          THEN e.metadata->>'zrodlo' ELSE 'nieznane' END AS zrodlo, count(*) AS ile
                FROM e WHERE e.event_type = 'boisko_otwarte' AND e.created_at >= now() - interval '7 days'
               GROUP BY 1) x), '[]'::jsonb),
    'ostatnie', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', x.id, 'typ', x.event_type, 'email', x.user_email,
                                          'sciezka', x.path, 'metadata', x.metadata, 'created_at', x.created_at)
                       ORDER BY x.created_at DESC)
        FROM (SELECT * FROM e ORDER BY e.created_at DESC LIMIT 100) x), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_akcje(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_akcje(integer) TO authenticated;

-- ── 8. Kohorty kont: czy nowe konta wracają ─────────────────────────────────
-- Tydzień założenia konta → ilu wróciło w dniach 1–7 i 8–30, ilu założyło mecz,
-- zagrało, weszło do ekipy. „Wrócił” = jakikolwiek ślad zalogowanego (wejście
-- z 214 albo akcja z 047) w innym dniu niż założenie. Mianownik każdej stopy to
-- konta dość stare, żeby okno się domknęło; młodsze nie ciągną procentu w dół.
CREATE OR REPLACE FUNCTION public.analityka_kohorty(p_tygodni integer DEFAULT 12)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dzis date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_od   date := date_trunc('week', (now() AT TIME ZONE 'Europe/Warsaw'))::date
                 - 7 * (least(greatest(coalesce(p_tygodni, 12), 1), 104) - 1);
  v      jsonb;
BEGIN
  PERFORM public._analityka_wolno(NULL);

  WITH u AS (
    SELECT u.id, u.created_at, (u.created_at AT TIME ZONE 'Europe/Warsaw')::date AS dz,
           coalesce(u.raw_app_meta_data->>'provider', 'email') AS dostawca
      FROM auth.users u
     WHERE (u.created_at AT TIME ZONE 'Europe/Warsaw')::date >= v_od
  ),
  akt AS (
    SELECT a.user_id, (a.created_at AT TIME ZONE 'Europe/Warsaw')::date AS d
      FROM analytics_events a WHERE a.user_id IN (SELECT id FROM u)
    UNION
    SELECT o.user_id, o.dzien FROM odslony o WHERE o.user_id IN (SELECT id FROM u)
  ),
  k AS (
    SELECT u.id, date_trunc('week', u.dz)::date AS tydzien, u.dz, u.dostawca,
           EXISTS (SELECT 1 FROM akt WHERE akt.user_id = u.id AND akt.d BETWEEN u.dz + 1 AND u.dz + 7) AS w7,
           EXISTS (SELECT 1 FROM akt WHERE akt.user_id = u.id AND akt.d BETWEEN u.dz + 8 AND u.dz + 30) AS w30,
           EXISTS (SELECT 1 FROM events e WHERE e.organizer_id = u.id) AS mecz_zalozyl,
           EXISTS (SELECT 1 FROM event_participants ep WHERE ep.user_id = u.id) AS zagral,
           EXISTS (SELECT 1 FROM group_members gm WHERE gm.user_id = u.id) AS ekipa,
           EXISTS (SELECT 1 FROM turnieje t WHERE t.organizator_id = u.id) AS turniej_zalozyl,
           (EXISTS (SELECT 1 FROM turniej_zawodnicy z WHERE z.user_id = u.id)
            OR EXISTS (SELECT 1 FROM turniej_druzyny d WHERE d.kapitan_id = u.id)
            OR EXISTS (SELECT 1 FROM turniej_obserwujacy ob WHERE ob.user_id = u.id)) AS z_turniejem
      FROM u
  ),
  podsumuj AS (
    SELECT k.tydzien AS grupa, k.*,
           (k.dz <= v_dzis - 7) AS dojrzale7, (k.dz <= v_dzis - 30) AS dojrzale30
      FROM k
  )
  SELECT jsonb_build_object(
    'od', v_od,
    'tygodnie', coalesce((
      SELECT jsonb_agg(r ORDER BY r->>'tydzien' DESC) FROM (
        SELECT jsonb_build_object(
                 'tydzien', p.grupa,
                 'nowe', count(*),
                 'google', count(*) FILTER (WHERE p.dostawca = 'google'),
                 'z_turniejem', count(*) FILTER (WHERE p.z_turniejem),
                 'dojrzale7', count(*) FILTER (WHERE p.dojrzale7),
                 'wrocili7', count(*) FILTER (WHERE p.dojrzale7 AND p.w7),
                 'dojrzale30', count(*) FILTER (WHERE p.dojrzale30),
                 'wrocili30', count(*) FILTER (WHERE p.dojrzale30 AND p.w30),
                 'mecz_zalozyl', count(*) FILTER (WHERE p.mecz_zalozyl),
                 'zagral', count(*) FILTER (WHERE p.zagral),
                 'ekipa', count(*) FILTER (WHERE p.ekipa),
                 'turniej_zalozyl', count(*) FILTER (WHERE p.turniej_zalozyl)) AS r
          FROM podsumuj p GROUP BY p.grupa) q), '[]'::jsonb),
    -- To samo w dwóch kupkach: konto związane z turniejem i reszta. Odpowiada na
    -- pytanie, czy turnieje przyprowadzają ludzi, którzy zostają.
    'wg_zrodla', coalesce((
      SELECT jsonb_agg(r ORDER BY r->>'zrodlo') FROM (
        SELECT jsonb_build_object(
                 'zrodlo', CASE WHEN p.z_turniejem THEN 'turniej' ELSE 'inne' END,
                 'nowe', count(*),
                 'dojrzale7', count(*) FILTER (WHERE p.dojrzale7),
                 'wrocili7', count(*) FILTER (WHERE p.dojrzale7 AND p.w7),
                 'dojrzale30', count(*) FILTER (WHERE p.dojrzale30),
                 'wrocili30', count(*) FILTER (WHERE p.dojrzale30 AND p.w30),
                 'mecz_zalozyl', count(*) FILTER (WHERE p.mecz_zalozyl),
                 'zagral', count(*) FILTER (WHERE p.zagral),
                 'ekipa', count(*) FILTER (WHERE p.ekipa)) AS r
          FROM podsumuj p GROUP BY p.z_turniejem) q), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_kohorty(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_kohorty(integer) TO authenticated;

-- ── 9. Turniej: sponsorzy, wysłane linki, lejek, co po turnieju ──────────────
CREATE OR REPLACE FUNCTION public.analityka_turnieju_wiecej(p_turniej uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_utworzony timestamptz;
  v_koniec    date;
  v_po        timestamptz;
  v           jsonb;
BEGIN
  PERFORM public._analityka_wolno(p_turniej);
  SELECT t.created_at, coalesce(t.data_konca, t.data_startu)
    INTO v_utworzony, v_koniec
    FROM turnieje t WHERE t.id = p_turniej;
  IF v_utworzony IS NULL THEN
    RETURN NULL;
  END IF;
  -- „Po turnieju” zaczyna się o północy po ostatnim dniu (czas polski).
  v_po := ((v_koniec + 1)::timestamp AT TIME ZONE 'Europe/Warsaw');

  WITH d AS (SELECT * FROM turniej_druzyny WHERE turniej_id = p_turniej),
  ev AS (
    SELECT e.* FROM analytics_events e
     WHERE e.created_at >= v_utworzony
       AND (e.metadata->>'turniejId' = p_turniej::text
            OR e.metadata->>'druzynaId' IN (SELECT d.id::text FROM d))
  ),
  o AS (SELECT * FROM public._odslony_publicznosci(p_turniej, (v_utworzony AT TIME ZONE 'Europe/Warsaw')::date,
                                                   (now() AT TIME ZONE 'Europe/Warsaw')::date)),
  ludzie AS (
    SELECT z.user_id AS uid FROM turniej_zawodnicy z JOIN d ON d.id = z.druzyna_id
     WHERE d.status = 'przyjeta' AND z.user_id IS NOT NULL
    UNION SELECT d.kapitan_id FROM d WHERE d.kapitan_id IS NOT NULL
    UNION SELECT ob.user_id FROM turniej_obserwujacy ob WHERE ob.turniej_id = p_turniej
  ),
  nowe AS (
    SELECT u.id FROM ludzie l JOIN auth.users u ON u.id = l.uid WHERE u.created_at >= v_utworzony
  ),
  po AS (
    SELECT l.uid,
           (l.uid IN (SELECT id FROM nowe)) AS nowy,
           (EXISTS (SELECT 1 FROM odslony x WHERE x.user_id = l.uid AND x.created_at >= v_po)
            OR EXISTS (SELECT 1 FROM analytics_events a WHERE a.user_id = l.uid AND a.created_at >= v_po)) AS wrocil,
           EXISTS (SELECT 1 FROM events e WHERE e.organizer_id = l.uid AND e.created_at >= v_po) AS mecz_zalozyl,
           EXISTS (SELECT 1 FROM event_participants ep WHERE ep.user_id = l.uid AND ep.created_at >= v_po) AS zagral,
           EXISTS (SELECT 1 FROM group_members gm WHERE gm.user_id = l.uid AND gm.joined_at >= v_po) AS ekipa,
           EXISTS (SELECT 1 FROM turniej_zawodnicy z2 JOIN turniej_druzyny d2 ON d2.id = z2.druzyna_id
                    JOIN turnieje t2 ON t2.id = d2.turniej_id
                    WHERE z2.user_id = l.uid AND t2.id <> p_turniej AND t2.data_startu > v_koniec) AS inny_turniej
      FROM ludzie l
  )
  SELECT jsonb_build_object(
    'sponsorzy', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', s.id, 'nazwa', s.nazwa, 'link', s.link IS NOT NULL,
                                          'klikniecia', (SELECT count(*) FROM ev
                                                          WHERE ev.event_type = 'turniej_sponsor_klik'
                                                            AND ev.metadata->>'sponsorId' = s.id::text))
                       ORDER BY s.kolejnosc, s.created_at)
        FROM turniej_sponsorzy s WHERE s.turniej_id = p_turniej), '[]'::jsonb),
    -- Sponsorzy stoją na zakładce Info: to jest ich realna widownia.
    'info_goscie', (SELECT count(DISTINCT (o.dzien, o.gosc)) FROM o WHERE o.podstrona = 'info' AND o.zakladka IS NULL),
    'linki_wyslane', (SELECT count(DISTINCT (o.dzien, o.gosc)) FROM o WHERE o.kampania = 'link'),
    'pwa', (SELECT count(DISTINCT (o.dzien, o.gosc)) FROM o WHERE o.pwa),
    'lejek', jsonb_build_object(
        'zglos_goscie', (SELECT count(DISTINCT (o.dzien, o.gosc)) FROM o WHERE o.podstrona = 'zglos'),
        'zgloszone_przez_kapitana', (SELECT count(*) FROM d WHERE NOT d.dodana_recznie),
        'link_druzyny_goscie', (SELECT count(DISTINCT (o.dzien, o.gosc)) FROM o WHERE o.podstrona = 'link_druzyny'),
        'dolaczyli_linkiem', (SELECT count(DISTINCT ev.user_id) FROM ev WHERE ev.event_type = 'turniej_dolaczyl_do_druzyny'),
        'link_kapitana_goscie', (SELECT count(DISTINCT (o.dzien, o.gosc)) FROM o WHERE o.podstrona = 'link_kapitana'),
        'kapitan_przejal', (SELECT count(DISTINCT ev.metadata->>'druzynaId') FROM ev
                             WHERE ev.event_type = 'turniej_kapitan_przejal_druzyne')),
    'po_turnieju', jsonb_build_object(
        'od', v_koniec + 1,
        'trwa', now() < v_po,
        'ludzie', (SELECT count(*) FROM po),
        'nowe', (SELECT count(*) FROM po WHERE po.nowy),
        'wrocili', (SELECT count(*) FROM po WHERE po.wrocil),
        'nowe_wrocili', (SELECT count(*) FROM po WHERE po.nowy AND po.wrocil),
        'mecz_zalozyl', (SELECT count(*) FROM po WHERE po.mecz_zalozyl),
        'zagral', (SELECT count(*) FROM po WHERE po.zagral),
        'ekipa', (SELECT count(*) FROM po WHERE po.ekipa),
        'inny_turniej', (SELECT count(*) FROM po WHERE po.inny_turniej))
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_turnieju_wiecej(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_turnieju_wiecej(uuid) TO authenticated;

-- ── 10. Lista turniejów do porównania ───────────────────────────────────────
-- Te same kolumny co w 216 plus to, po czym porównuje się turnieje: szczyt dnia,
-- ruch spoza Bojo, wysłane linki, nowe konta, kliknięcia sponsorów, mediana czasu.
CREATE OR REPLACE FUNCTION public.analityka_lista_turniejow()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public._analityka_wolno(NULL);
  RETURN coalesce((
    SELECT jsonb_agg(r ORDER BY (r->>'data_startu') DESC, r->>'nazwa') FROM (
      SELECT jsonb_build_object(
               'id', t.id, 'nazwa', t.nazwa, 'format', t.format, 'status', t.status,
               'data_startu', t.data_startu, 'data_konca', t.data_konca, 'miasto', t.miasto,
               'widocznosc', t.widocznosc,
               'organizator', coalesce(p.display_name, u.email),
               'druzyny', (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id AND d.status = 'przyjeta'),
               'zawodnicy', (SELECT count(*) FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                              WHERE d.turniej_id = t.id AND d.status = 'przyjeta'),
               'z_kontem', (SELECT count(*) FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                             WHERE d.turniej_id = t.id AND d.status = 'przyjeta' AND z.user_id IS NOT NULL),
               'nowe_konta', (SELECT count(DISTINCT au.id)
                                FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                                JOIN auth.users au ON au.id = z.user_id
                               WHERE d.turniej_id = t.id AND d.status = 'przyjeta' AND au.created_at >= t.created_at),
               'mecze', (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id),
               'rozegrane', (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id AND m.status = 'zakonczony'),
               'odwiedzajacy', ods.goscie,
               'odslony', ods.odslony,
               'z_zewnatrz', ods.z_zewnatrz,
               'linki_wyslane', ods.linki,
               'mediana_czasu_s', ods.mediana_s,
               'szczyt_dnia', (SELECT max(x.ile) FROM (SELECT count(DISTINCT o.gosc) AS ile FROM odslony o
                                                         WHERE o.turniej_id = t.id GROUP BY o.dzien) x),
               'sponsor_klik', (SELECT count(*) FROM analytics_events e
                                 WHERE e.event_type = 'turniej_sponsor_klik' AND e.metadata->>'turniejId' = t.id::text),
               'udostepnienia', (SELECT count(*) FROM analytics_events e
                                  WHERE e.event_type = 'turniej_udostepniony' AND e.metadata->>'turniejId' = t.id::text),
               'udostepnione', EXISTS (SELECT 1 FROM turniej_statystyki_udostepnione s WHERE s.turniej_id = t.id)
             ) AS r
        FROM turnieje t
        LEFT JOIN profiles p ON p.id = t.organizator_id
        LEFT JOIN auth.users u ON u.id = t.organizator_id
        LEFT JOIN LATERAL (
          SELECT count(DISTINCT (o.dzien, o.gosc)) AS goscie, count(*) AS odslony,
                 count(DISTINCT (o.dzien, o.gosc)) FILTER (WHERE o.zrodlo <> 'wewnetrzne') AS z_zewnatrz,
                 count(DISTINCT (o.dzien, o.gosc)) FILTER (WHERE o.kampania = 'link') AS linki,
                 round(percentile_cont(0.5) WITHIN GROUP (ORDER BY o.czas_s)::numeric) AS mediana_s
            FROM odslony o WHERE o.turniej_id = t.id
        ) ods ON true
    ) q), '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.analityka_lista_turniejow() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_lista_turniejow() TO authenticated;
