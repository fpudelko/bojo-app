-- 215: widok statystyk turnieju dla organizatora, udostępniany przez nas.
--
-- Raport `analityka_turnieju()` (migracja 214) był wyłącznie dla admina.
-- Organizator ma go zobaczyć w panelu turnieju, ale dopiero gdy admin
-- świadomie go włączy dla tego jednego turnieju (decyzja właściciela
-- 2026-12-15): liczby są świeże, kody QR dopiero wchodzą, więc pokazujemy
-- je tam, gdzie wiemy, że coś znaczą, i możemy je omówić z organizatorem.
--
-- Udostępnienie to wiersz w osobnej tabeli, nie kolumna w `turnieje`:
-- organizator może aktualizować własny turniej, więc kolumnę włączyłby sobie
-- sam. Tu pisać może tylko admin (RLS), a czytać admin i zarządzający turniejem.
--
-- Przy okazji raport przestaje liczyć obsługę turnieju (organizator,
-- współorganizatorzy, prowadzący) i adminów: to oni wchodzą najczęściej,
-- a pytanie brzmi, ile osób z zewnątrz oglądało turniej.
--
-- Organizator NIE dostaje listy nowych kont (imiona, e-maile), tylko liczbę.

CREATE TABLE IF NOT EXISTS public.turniej_statystyki_udostepnione (
  turniej_id  uuid PRIMARY KEY REFERENCES public.turnieje(id) ON DELETE CASCADE,
  udostepnil  uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.turniej_statystyki_udostepnione ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.turniej_statystyki_udostepnione FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.turniej_statystyki_udostepnione TO authenticated;

DROP POLICY IF EXISTS "Statystyki: czyta admin i zarządzający" ON public.turniej_statystyki_udostepnione;
CREATE POLICY "Statystyki: czyta admin i zarządzający" ON public.turniej_statystyki_udostepnione
  FOR SELECT TO authenticated
  USING (public.czy_admin() OR public.czy_zarzadza_turniejem(turniej_id));

DROP POLICY IF EXISTS "Statystyki: udostępnia admin" ON public.turniej_statystyki_udostepnione;
CREATE POLICY "Statystyki: udostępnia admin" ON public.turniej_statystyki_udostepnione
  FOR INSERT TO authenticated
  WITH CHECK (public.czy_admin());

DROP POLICY IF EXISTS "Statystyki: wyłącza admin" ON public.turniej_statystyki_udostepnione;
CREATE POLICY "Statystyki: wyłącza admin" ON public.turniej_statystyki_udostepnione
  FOR DELETE TO authenticated
  USING (public.czy_admin());

CREATE OR REPLACE FUNCTION public.analityka_turnieju(p_turniej uuid, p_od date, p_do date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v jsonb;
  v_admin boolean;
BEGIN
  v_admin := public.czy_admin();
  IF NOT v_admin AND NOT (
    public.czy_zarzadza_turniejem(p_turniej)
    AND EXISTS (SELECT 1 FROM turniej_statystyki_udostepnione s WHERE s.turniej_id = p_turniej)
  ) THEN
    RAISE EXCEPTION 'Statystyki tego turnieju nie są udostępnione' USING ERRCODE = '42501';
  END IF;

  -- Obsługa turnieju (organizator, współorganizatorzy, prowadzący) i admini
  -- wchodzą na turniej dziesiątki razy dziennie; liczymy publiczność, nie ich.
  -- Odpada cały pseudonim danego dnia, więc także ich wejścia przed zalogowaniem.
  WITH obsluga AS (
    SELECT t.organizator_id AS uid FROM turnieje t WHERE t.id = p_turniej
    UNION SELECT os.user_id FROM turniej_osoby os WHERE os.turniej_id = p_turniej
    UNION SELECT p.id FROM profiles p WHERE p.is_admin
  ),
  o AS (
    SELECT x.* FROM odslony x
     WHERE x.turniej_id = p_turniej AND x.dzien BETWEEN p_od AND p_do
       AND NOT EXISTS (SELECT 1 FROM odslony y JOIN obsluga s ON s.uid = y.user_id
                        WHERE y.dzien = x.dzien AND y.gosc = x.gosc)
  ),
  -- Pierwsze wejście danej osoby (dnia) na ten turniej, do łączenia z kontami.
  wejscia AS (SELECT o.dzien, o.gosc, min(o.created_at) AS pierwsze FROM o GROUP BY o.dzien, o.gosc),
  konta AS (
    SELECT DISTINCT ON (u.id) u.id, u.email, u.created_at,
           coalesce(p.display_name, u.raw_user_meta_data->>'display_name',
                    u.raw_user_meta_data->>'full_name') AS nazwa,
           w.pierwsze
      FROM wejscia w
      JOIN odslony ox ON ox.dzien = w.dzien AND ox.gosc = w.gosc AND ox.user_id IS NOT NULL
      JOIN auth.users u ON u.id = ox.user_id
      LEFT JOIN profiles p ON p.id = u.id
     -- Konto założone PO pierwszym wejściu na turniej, tego samego dnia.
     WHERE u.created_at >= w.pierwsze
       AND (u.created_at AT TIME ZONE 'Europe/Warsaw')::date = w.dzien
     ORDER BY u.id, w.pierwsze
  )
  SELECT jsonb_build_object(
    'turniej', (SELECT jsonb_build_object(
        'id', t.id, 'nazwa', t.nazwa, 'format', t.format, 'status', t.status, 'sport', t.sport,
        'widocznosc', t.widocznosc, 'data_startu', t.data_startu, 'data_konca', t.data_konca,
        'miasto', t.miasto, 'organizator', coalesce(op.display_name, op.email),
        'adres', (SELECT a.slug FROM adresy_z_nazwa a WHERE a.turniej_id = t.id),
        'druzyny', (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id AND d.status = 'przyjeta'),
        'zawodnicy', (SELECT count(*) FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                       WHERE d.turniej_id = t.id AND d.status = 'przyjeta'),
        'zawodnicy_z_kontem', (SELECT count(*) FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                       WHERE d.turniej_id = t.id AND d.status = 'przyjeta' AND z.user_id IS NOT NULL),
        'mecze', (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id),
        'mecze_rozegrane', (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id AND m.status = 'zakonczony'))
      FROM turnieje t LEFT JOIN profiles op ON op.id = t.organizator_id
     WHERE t.id = p_turniej),
    'suma', (SELECT jsonb_build_object(
        'odslony', count(*),
        'goscie', count(DISTINCT (o.dzien, o.gosc)),
        'zalogowani', count(DISTINCT o.user_id),
        'z_zewnatrz', count(DISTINCT (o.dzien, o.gosc)) FILTER (WHERE o.zrodlo <> 'wewnetrzne'),
        'nowe_konta', (SELECT count(*) FROM konta),
        'pierwsze', min(o.created_at), 'ostatnie', max(o.created_at)) FROM o),
    'dni', coalesce((
      SELECT jsonb_agg(jsonb_build_object('dzien', x.dzien, 'odslony', x.odslony, 'goscie', x.goscie,
                                          'zalogowani', x.zalogowani) ORDER BY x.dzien)
        FROM (SELECT o.dzien, count(*) AS odslony, count(DISTINCT o.gosc) AS goscie,
                     count(DISTINCT o.user_id) AS zalogowani FROM o GROUP BY o.dzien) x), '[]'::jsonb),
    -- Godziny w polskim czasie, osobno dla każdego dnia: dzień turnieju
    -- chce się oglądać godzina po godzinie.
    'godziny', coalesce((
      SELECT jsonb_agg(jsonb_build_object('dzien', x.dzien, 'godzina', x.godzina, 'goscie', x.goscie,
                                          'odslony', x.odslony) ORDER BY x.dzien, x.godzina)
        FROM (SELECT o.dzien, extract(hour FROM o.created_at AT TIME ZONE 'Europe/Warsaw')::int AS godzina,
                     count(DISTINCT o.gosc) AS goscie, count(*) AS odslony
                FROM o GROUP BY 1, 2) x), '[]'::jsonb),
    'podstrony', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('podstrona', o.podstrona, 'zakladka', o.zakladka, 'odslony', count(*),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o GROUP BY o.podstrona, o.zakladka) q), '[]'::jsonb),
    'mecze', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object(
                 'numer', o.szczegol, 'odslony', count(*), 'goscie', count(DISTINCT (o.dzien, o.gosc)),
                 'para', (SELECT coalesce(d1.nazwa, '?') || ' – ' || coalesce(d2.nazwa, '?')
                            FROM turniej_mecze m
                            LEFT JOIN turniej_druzyny d1 ON d1.id = m.druzyna_a_id
                            LEFT JOIN turniej_druzyny d2 ON d2.id = m.druzyna_b_id
                           WHERE m.turniej_id = p_turniej AND m.numer::text = o.szczegol)) AS r
          FROM o WHERE o.podstrona = 'mecz' AND o.szczegol IS NOT NULL
         GROUP BY o.szczegol ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 15) q), '[]'::jsonb),
    'druzyny', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('nazwa', d.nazwa, 'odslony', count(*),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o JOIN turniej_druzyny d ON d.id::text = o.szczegol
         WHERE o.podstrona IN ('druzyna', 'link_druzyny', 'link_kapitana')
         GROUP BY d.nazwa ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 20) q), '[]'::jsonb),
    'zrodla', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('zrodlo', o.zrodlo, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.zrodlo <> 'wewnetrzne' GROUP BY o.zrodlo) q), '[]'::jsonb),
    'strony_odsylajace', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('host', o.ref_host, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.ref_host IS NOT NULL AND o.zrodlo <> 'wewnetrzne'
         GROUP BY o.ref_host ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 15) q), '[]'::jsonb),
    'kampanie', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('kampania', o.kampania, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.kampania IS NOT NULL GROUP BY o.kampania) q), '[]'::jsonb),
    'urzadzenia', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('urzadzenie', coalesce(o.urzadzenie, 'nieznane'),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o GROUP BY coalesce(o.urzadzenie, 'nieznane')) q), '[]'::jsonb),
    'miasta', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('miasto', o.miasto, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.miasto IS NOT NULL
         GROUP BY o.miasto ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 15) q), '[]'::jsonb),
    -- Imiona i e-maile nowych kont widzi tylko admin; organizator dostaje liczbę (w „suma”).
    'pelny', v_admin,
    'konta', CASE WHEN NOT v_admin THEN '[]'::jsonb ELSE coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', k.id, 'email', k.email, 'nazwa', k.nazwa,
                                          'created_at', k.created_at, 'pierwsze_wejscie', k.pierwsze)
                       ORDER BY k.created_at DESC) FROM konta k), '[]'::jsonb) END
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_turnieju(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_turnieju(uuid, date, date) TO authenticated;
