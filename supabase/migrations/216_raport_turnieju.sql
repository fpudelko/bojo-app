-- 216: raport turnieju z danych samego turnieju + lista wszystkich turniejów.
--
-- Raport wejść (214/215) zaczyna liczyć od dnia wdrożenia, więc dla
-- turniejów, które już się odbyły, był pusty. A to, o co pyta właściciel
-- („ile kont, kapitanów, dopisanych graczy, pokazanych kodów”), siedzi w danych
-- turnieju od zawsze: drużyny, składy, prośby, mecze, zdarzenia, obserwujący,
-- zdarzenia z pomiaru produktowego (`analytics_events`). Tu się to liczy.
--
-- Dostęp jak w 215: admin zawsze, organizator i współorganizatorzy dopiero po
-- udostępnieniu statystyk tego turnieju. Wspólny warunek w jednej funkcji,
-- żeby raporty nie rozjechały się w tym, kto co widzi.
--
-- `analityka_lista_turniejow()`: każdy turniej, także bez ani jednego wejścia
-- (tabela na „Wejścia i turnieje” pokazuje tylko odwiedzane), dla admina.

CREATE OR REPLACE FUNCTION public.moze_widziec_statystyki_turnieju(p_turniej uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.czy_admin()
      OR (public.czy_zarzadza_turniejem(p_turniej)
          AND EXISTS (SELECT 1 FROM turniej_statystyki_udostepnione s WHERE s.turniej_id = p_turniej))
$$;
REVOKE ALL ON FUNCTION public.moze_widziec_statystyki_turnieju(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moze_widziec_statystyki_turnieju(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.analityka_turnieju_aktywnosc(p_turniej uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v jsonb;
  v_utworzony timestamptz;
BEGIN
  IF NOT public.moze_widziec_statystyki_turnieju(p_turniej) THEN
    RAISE EXCEPTION 'Statystyki tego turnieju nie są udostępnione' USING ERRCODE = '42501';
  END IF;
  SELECT t.created_at INTO v_utworzony FROM turnieje t WHERE t.id = p_turniej;
  IF v_utworzony IS NULL THEN
    RETURN NULL;
  END IF;

  WITH d AS (SELECT * FROM turniej_druzyny WHERE turniej_id = p_turniej),
  dp AS (SELECT * FROM d WHERE status = 'przyjeta'),
  z AS (SELECT z.* FROM turniej_zawodnicy z JOIN dp ON dp.id = z.druzyna_id),
  -- Zdarzenia pomiaru produktowego przypięte do tego turnieju: wprost
  -- (`turniejId`) albo przez drużynę (`druzynaId`).
  ev AS (
    SELECT e.* FROM analytics_events e
     WHERE e.created_at >= v_utworzony
       AND (e.metadata->>'turniejId' = p_turniej::text
            OR e.metadata->>'druzynaId' IN (SELECT d.id::text FROM d))
  ),
  -- Każde konto związane z turniejem: zawodnik, kapitan, obserwujący.
  ludzie AS (
    SELECT z.user_id AS uid FROM z WHERE z.user_id IS NOT NULL
    UNION SELECT d.kapitan_id FROM d WHERE d.kapitan_id IS NOT NULL
    UNION SELECT o.user_id FROM turniej_obserwujacy o WHERE o.turniej_id = p_turniej
  ),
  m AS (SELECT * FROM turniej_mecze WHERE turniej_id = p_turniej),
  zd AS (SELECT * FROM turniej_zdarzenia WHERE turniej_id = p_turniej),
  -- Kartki do druku i ekran na hali: wejścia z obsługą włącznie, bo to
  -- obsługa je otwiera.
  ods AS (SELECT * FROM odslony WHERE turniej_id = p_turniej)
  SELECT jsonb_build_object(
    'druzyny', (SELECT jsonb_build_object(
        'zgloszone', count(*) FILTER (WHERE d.status NOT IN ('odrzucona', 'wycofana')),
        'przyjete', count(*) FILTER (WHERE d.status = 'przyjeta'),
        'czekaja', count(*) FILTER (WHERE d.status = 'zgloszona'),
        'rezerwa', count(*) FILTER (WHERE d.status = 'rezerwa'),
        'odrzucone', count(*) FILTER (WHERE d.status = 'odrzucona'),
        'wycofane', count(*) FILTER (WHERE d.status = 'wycofana'),
        'dodane_przez_organizatora', count(*) FILTER (WHERE d.dodana_recznie AND d.status = 'przyjeta'),
        'zgloszone_przez_kapitana', count(*) FILTER (WHERE NOT d.dodana_recznie AND d.status = 'przyjeta'),
        'z_kapitanem', count(*) FILTER (WHERE d.kapitan_id IS NOT NULL AND d.status = 'przyjeta'),
        'regulamin', count(*) FILTER (WHERE d.regulamin_zaakceptowany_at IS NOT NULL AND d.status = 'przyjeta'),
        'wpisowe_oplacone', count(*) FILTER (WHERE d.wpisowe_oplacone_at IS NOT NULL AND d.status = 'przyjeta'),
        'linki_kapitana', (SELECT count(*) FROM turniej_kody_kapitana k WHERE k.turniej_id = p_turniej),
        'kapitan_przejal_linkiem', (SELECT count(DISTINCT ev.metadata->>'druzynaId') FROM ev
                                     WHERE ev.event_type = 'turniej_kapitan_przejal_druzyne'))
      FROM d),
    'zawodnicy', (SELECT jsonb_build_object(
        'na_listach', count(*),
        'z_kontem', count(*) FILTER (WHERE z.user_id IS NOT NULL),
        'bez_konta', count(*) FILTER (WHERE z.user_id IS NULL),
        'kapitanowie', count(*) FILTER (WHERE z.kapitan),
        'dolaczyli_linkiem', (SELECT count(DISTINCT ev.user_id) FROM ev
                               WHERE ev.event_type = 'turniej_dolaczyl_do_druzyny'),
        'to_ja_przyjete', (SELECT count(*) FROM turniej_prosby p
                            WHERE p.turniej_id = p_turniej AND p.typ = 'to_ja' AND p.status = 'przyjeta'))
      FROM z),
    'konta', (SELECT jsonb_build_object(
        'zwiazane', count(*),
        -- Konto założone po ogłoszeniu turnieju: turniej przyprowadził je do Bojo
        -- (albo przynajmniej nie było go wcześniej).
        'nowe', count(*) FILTER (WHERE u.created_at >= v_utworzony),
        'nowe_zawodnicy', count(*) FILTER (WHERE u.created_at >= v_utworzony
                                             AND u.id IN (SELECT z.user_id FROM z)),
        'nowe_google', count(*) FILTER (WHERE u.created_at >= v_utworzony
                                          AND coalesce(u.raw_app_meta_data->>'provider', '') = 'google'))
      FROM ludzie l JOIN auth.users u ON u.id = l.uid),
    'prosby', coalesce((
      SELECT jsonb_object_agg(x.typ, x.r) FROM (
        SELECT p.typ, jsonb_build_object(
                 'wszystkie', count(*),
                 'przyjete', count(*) FILTER (WHERE p.status = 'przyjeta'),
                 'czekaja', count(*) FILTER (WHERE p.status = 'czeka'),
                 'odrzucone', count(*) FILTER (WHERE p.status = 'odrzucona')) AS r
          FROM turniej_prosby p WHERE p.turniej_id = p_turniej GROUP BY p.typ) x), '{}'::jsonb),
    'spolecznosc', jsonb_build_object(
        'obserwujacy', (SELECT count(*) FROM turniej_obserwujacy o WHERE o.turniej_id = p_turniej),
        'zaproszenia_do_druzyn', (SELECT count(*) FROM turniej_zaproszenia zp WHERE zp.turniej_id = p_turniej),
        'obsluga', (SELECT count(*) FROM turniej_osoby os WHERE os.turniej_id = p_turniej),
        'udostepnienia', (SELECT count(*) FROM ev WHERE ev.event_type = 'turniej_udostepniony'),
        'zaproszenia_wyslane', (SELECT coalesce(sum((ev.metadata->>'ile')::int), 0) FROM ev
                                 WHERE ev.event_type = 'turniej_zaproszenia_wyslane')),
    'mecze', (SELECT jsonb_build_object(
        'wszystkie', count(*),
        'rozegrane', count(*) FILTER (WHERE m.status = 'zakonczony'),
        'prowadzone_na_zywo', count(*) FILTER (WHERE m.rozpoczety_at IS NOT NULL),
        'walkowery', count(*) FILTER (WHERE m.walkower_dla IS NOT NULL),
        'prowadzacy', count(DISTINCT m.prowadzacy_id),
        'pierwszy', min(m.rozpoczety_at), 'ostatni', max(m.zakonczony_at))
      FROM m),
    'zdarzenia', (SELECT jsonb_build_object(
        'gole', count(*) FILTER (WHERE zd.typ IN ('gol', 'samobojczy')),
        'punkty', coalesce(sum(zd.wartosc) FILTER (WHERE zd.typ = 'punkty'), 0),
        'zolte', count(*) FILTER (WHERE zd.typ = 'zolta'),
        'czerwone', count(*) FILTER (WHERE zd.typ = 'czerwona'),
        'strzelcy', count(DISTINCT zd.zawodnik_id) FILTER (WHERE zd.typ IN ('gol', 'punkty')))
      FROM zd),
    'tresci', jsonb_build_object(
        'zdjecia', (SELECT count(*) FROM turniej_zdjecia x WHERE x.turniej_id = p_turniej),
        'sponsorzy', (SELECT count(*) FROM turniej_sponsorzy x WHERE x.turniej_id = p_turniej),
        'ogloszenia', (SELECT count(*) FROM turniej_ogloszenia x WHERE x.turniej_id = p_turniej)),
    'kody', jsonb_build_object(
        'plakat', (SELECT count(DISTINCT (ods.dzien, ods.gosc)) FROM ods WHERE ods.podstrona = 'plakat'),
        'ekran', (SELECT count(DISTINCT (ods.dzien, ods.gosc)) FROM ods WHERE ods.podstrona = 'ekran'),
        'ekran_dni', (SELECT count(DISTINCT ods.dzien) FROM ods WHERE ods.podstrona = 'ekran'),
        'instrukcja', (SELECT count(DISTINCT (ods.dzien, ods.gosc)) FROM ods WHERE ods.podstrona = 'instrukcja'),
        'pokazane', coalesce((
          SELECT jsonb_object_agg(x.karta, x.ile) FROM (
            SELECT ev.metadata->>'karta' AS karta, count(*) AS ile FROM ev
             WHERE ev.event_type = 'turniej_kod_pokazany' AND ev.metadata ? 'karta'
             GROUP BY 1) x), '{}'::jsonb),
        'skany', coalesce((
          SELECT jsonb_object_agg(x.kampania, x.ile) FROM (
            SELECT ods.kampania, count(DISTINCT (ods.dzien, ods.gosc)) AS ile FROM ods
             WHERE ods.kampania LIKE 'qr-%' GROUP BY 1) x), '{}'::jsonb),
        'linki_druzyn', (SELECT count(DISTINCT (ods.dzien, ods.gosc)) FROM ods WHERE ods.podstrona = 'link_druzyny'),
        'linki_kapitana', (SELECT count(DISTINCT (ods.dzien, ods.gosc)) FROM ods WHERE ods.podstrona = 'link_kapitana'))
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_turnieju_aktywnosc(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_turnieju_aktywnosc(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.analityka_lista_turniejow()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.czy_admin() THEN
    RAISE EXCEPTION 'Tylko dla administratora' USING ERRCODE = '42501';
  END IF;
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
               'odwiedzajacy', (SELECT count(DISTINCT (o.dzien, o.gosc)) FROM odslony o WHERE o.turniej_id = t.id),
               'udostepnione', EXISTS (SELECT 1 FROM turniej_statystyki_udostepnione s WHERE s.turniej_id = t.id)
             ) AS r
        FROM turnieje t
        LEFT JOIN profiles p ON p.id = t.organizator_id
        LEFT JOIN auth.users u ON u.id = t.organizator_id
    ) q), '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.analityka_lista_turniejow() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_lista_turniejow() TO authenticated;
