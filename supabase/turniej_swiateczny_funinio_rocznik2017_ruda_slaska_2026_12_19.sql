-- ============================================================================
-- turniej_swiateczny_funinio_rocznik2017_ruda_slaska_2026_12_19.sql
-- Świąteczny Turniej Funinio 3x3, ROCZNIK 2017
-- Szkoła Mistrzostwa Sportowego Ruda Śląska. Sobota 19.12.2026, start 8:15,
-- Hala „Zgoda” Bielszowice, 8 drużyn, 2 boiska.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej.
-- URUCHOMIENIE: Supabase → SQL Editor (dev albo produkcja), całość naraz.
--
-- ŹRÓDŁO: plakat SMS Ruda Śląska (rocznik 2017: 8:15-11:15, wpisowe 350 zł,
-- gramy 3x3 na cztery małe bramki, 90 minut gry dla każdej drużyny) oraz
-- ustalenia organizatora z 2026-12-08: dwie grupy po cztery, mecz 15 min,
-- 2 min przerwy, dwa boiska, najpierw dwa mecze grupy A, potem dwa mecze
-- grupy B i tak na zmianę.
--
--   Grupa A: SMS Ruda Śląska, Gwiazda Ruda Śląska II, Burza Borowa Wieś I,
--            GKS Urania Ruda Śląska
--   Grupa B: AKS Mikołów, Gwiazda Ruda Śląska I, Burza Borowa Wieś II,
--            MKS Pogoń Nowy Bytom
--
-- FAZA FINAŁOWA. 1. i 2. miejsca z obu grup grają każdy z każdym w grupie
-- „1-4” (o miejsca 1-4), 3. i 4. miejsca w grupie „5-8”. Obie są grupami
-- finałowymi (175) bez przypisanych drużyn: mecze mają miejsca („1. A”,
-- „2. B”), a `wypelnij_z_grupy()` wpisuje drużyny, gdy grupa A/B się
-- rozstrzygnie. Nazwa „1-4” to dla Bojo grupa „o miejsca” (`miejscaGrupy()`
-- w lib/turniejEtykiety.ts): podpis „Grupa o miejsca 1-4”, a jej tabela daje
-- podium (format `grupy_finalowa`). Każda drużyna gra 3 + 3 = 6 meczów
-- po 15 min, czyli 90 minut, jak obiecuje plakat.
--
-- TERMINARZ (dwa mecze naraz, 17 min na turę):
--   tura  1  08:15  grupa A, kolejka 1      tura  7  09:57  o miejsca 5-8, kolejka 1
--   tura  2  08:32  grupa B, kolejka 1      tura  8  10:14  o miejsca 1-4, kolejka 1
--   tura  3  08:49  grupa A, kolejka 2      tura  9  10:31  o miejsca 5-8, kolejka 2
--   tura  4  09:06  grupa B, kolejka 2      tura 10  10:48  o miejsca 1-4, kolejka 2
--   tura  5  09:23  grupa A, kolejka 3      tura 11  11:05  o miejsca 5-8, kolejka 3
--   tura  6  09:40  grupa B, kolejka 3      tura 12  11:22  o miejsca 1-4, kolejka 3
-- Ostatni mecz kończy się o 11:37, czyli 22 min PO godzinie z plakatu
-- (11:15). 12 tur po 15 + 2 min nie mieści się w trzech godzinach; żeby
-- zmieścić się do 11:15, ustaw niżej v_czas_meczu := 13 (koniec 11:13).
-- Godziny liczą się same z tych dwóch zmiennych.
--
-- Faza finałowa zaczyna się od grupy 5-8, a kończy na 1-4, żeby ostatni
-- mecz dnia rozstrzygał o pierwszym miejscu. W grupie 1-4/5-8 drużyny
-- z tej samej grupy grają w ostatniej kolejce (to rewanż za mecz z grupy).
-- Dwie drużyny z grupy B grają tury 6 i 7 pod rząd: w turze 7 każdy mecz
-- ma po dwie drużyny z B, więc tego nie da się uniknąć.
--
-- PONOWNE URUCHOMIENIE: stały identyfikator, więc adres się nie zmienia;
-- drugi przebieg kasuje turniej i stawia od nowa. ODMAWIA, gdy jakiś mecz
-- już się zaczął albo w drużynie jest zawodnik z kontem.
-- NIE klikaj w panelu „Wygeneruj od nowa”: generator zrobiłby jedną grupę
-- finałową zamiast dwóch grup o miejsca.
--
-- WYMAGA: migracji 175 (grupy finałowe), 201 (tryb meczów) i konta
-- organizatora w auth.users (niżej).
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'publiczny';
  v_czas_meczu         int  := 15;
  v_przerwa            int  := 2;
  v_start              timestamp := '2026-12-19 08:15';
  -- ──────────────────────────────────────────────────────────────────────────
  v_turniej uuid := md5('bojo-turniej-swiateczny-funinio-2017-ruda-2026-12-19')::uuid;
  v_org     uuid;
  v_areny   uuid[];
  v_g       jsonb := '{}'::jsonb;   -- nazwa grupy → id
  v_d       jsonb := '{}'::jsonb;   -- skrót → id drużyny
  v_numer   int := 0;
  r         record;
  i         int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turniej_mecze' AND column_name = 'zrodlo_a_grupa_id') THEN
    RAISE EXCEPTION 'Brak kolumny turniej_mecze.zrodlo_a_grupa_id: uruchom migrację 175.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turnieje' AND column_name = 'tryb_meczow') THEN
    RAISE EXCEPTION 'Brak kolumny turnieje.tryb_meczow: uruchom migrację 201.';
  END IF;

  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users: zaloguj się raz do Bojo i uruchom ponownie.', v_email_organizatora;
  END IF;

  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej AND status <> 'zaplanowany') THEN
    RAISE EXCEPTION 'Turniej już się toczy (są rozpoczęte mecze). Skrypt niczego nie skasuje.';
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_zawodnicy WHERE turniej_id = v_turniej AND user_id IS NOT NULL) THEN
    RAISE EXCEPTION 'W drużynach są już zawodnicy z kontami. Zmiany rób w panelu.';
  END IF;
  DELETE FROM turnieje WHERE id = v_turniej;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miejsce_adres, miasto, data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, czas_meczu_min, przerwa_min,
    punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, wymaga_akceptacji, tryb_meczow, opis
  ) VALUES (
    v_turniej, v_org,
    'Świąteczny Turniej Funinio 3x3, rocznik 2017',
    'piłka nożna', 'grupy_finalowa', 'zamkniete_zapisy', v_widocznosc,
    'Hala „Zgoda” Bielszowice', 'ul. Sportowców 10', 'Ruda Śląska',
    v_start::date, v_start::time,
    8, 3, 10, 3,
    2, 2, v_czas_meczu, v_przerwa,
    3, 1, false,
    35000, true, 'reczny',
    E'Świąteczny Turniej Funinio Szkoły Mistrzostwa Sportowego Ruda Śląska, rocznik 2017. '
    'Gramy 3x3 na cztery małe bramki, na dwóch boiskach naraz. Mecz trwa 15 minut, między meczami 2 minuty przerwy.\n\n'
    'Dwie grupy po cztery drużyny, każdy z każdym:\n'
    '• Grupa A: SMS Ruda Śląska, Gwiazda Ruda Śląska II, Burza Borowa Wieś I, GKS Urania Ruda Śląska\n'
    '• Grupa B: AKS Mikołów, Gwiazda Ruda Śląska I, Burza Borowa Wieś II, MKS Pogoń Nowy Bytom\n\n'
    'Po grupach: 1. i 2. miejsca z obu grup grają każdy z każdym o miejsca 1-4, '
    'a 3. i 4. miejsca o miejsca 5-8. Każda drużyna gra 6 meczów, czyli 90 minut.\n\n'
    'Atrakcyjne nagrody. Wpisowe 350 zł od drużyny.\n\n'
    'Organizator: Szkoła Mistrzostwa Sportowego Ruda Śląska.'
  );

  -- Boiska: „Boisko 1” zakłada wyzwalacz `utworz_domyslna_arene()` (146).
  INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (v_turniej, 'Boisko 2', 2)
  ON CONFLICT (turniej_id, nazwa) DO NOTHING;
  SELECT array_agg(id ORDER BY kolejnosc, nazwa) INTO v_areny FROM turniej_areny WHERE turniej_id = v_turniej;
  IF array_length(v_areny, 1) <> 2 THEN
    RAISE EXCEPTION 'Oczekiwano 2 boisk, jest %.', coalesce(array_length(v_areny, 1), 0);
  END IF;

  -- ── Grupy: A, B zwykłe; „1-4” i „5-8” finałowe (o miejsca) ───────────────
  FOR r IN SELECT * FROM (VALUES ('A', false), ('B', false), ('1-4', true), ('5-8', true)) AS t(nazwa, finalowa)
  LOOP
    WITH nowa AS (
      INSERT INTO turniej_grupy (turniej_id, nazwa, finalowa) VALUES (v_turniej, r.nazwa, r.finalowa) RETURNING id
    )
    SELECT v_g || jsonb_build_object(r.nazwa, id) INTO v_g FROM nowa;
  END LOOP;

  -- ── Drużyny: skrót, grupa, nazwa (kolejność = rozstawienie w grupie) ─────
  FOR r IN SELECT * FROM (VALUES
    ('SMS', 'A', 'SMS Ruda Śląska'),
    ('GW2', 'A', 'Gwiazda Ruda Śląska II'),
    ('BU1', 'A', 'Burza Borowa Wieś I'),
    ('URA', 'A', 'GKS Urania Ruda Śląska'),

    ('MIK', 'B', 'AKS Mikołów'),
    ('GW1', 'B', 'Gwiazda Ruda Śląska I'),
    ('BU2', 'B', 'Burza Borowa Wieś II'),
    ('POG', 'B', 'MKS Pogoń Nowy Bytom')
  ) AS t(skrot, grupa, nazwa)
  LOOP
    i := (SELECT count(*) FROM turniej_druzyny WHERE grupa_id = (v_g ->> r.grupa)::uuid) + 1;
    WITH nowa AS (
      INSERT INTO turniej_druzyny (turniej_id, nazwa, status, grupa_id, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
      VALUES (v_turniej, r.nazwa, 'przyjeta', (v_g ->> r.grupa)::uuid, i, true, now())
      RETURNING id
    )
    SELECT v_d || jsonb_build_object(r.skrot, id) INTO v_d FROM nowa;
  END LOOP;

  -- ── Faza grupowa: tura, grupa, boisko 1 (a–b), boisko 2 (a–b) ────────────
  -- Każda drużyna gra co drugą turę: A w turach nieparzystych, B w parzystych.
  FOR r IN SELECT * FROM (VALUES
    (1, 'A', 'SMS', 'URA', 'GW2', 'BU1'),
    (2, 'B', 'MIK', 'POG', 'GW1', 'BU2'),
    (3, 'A', 'SMS', 'BU1', 'URA', 'GW2'),
    (4, 'B', 'MIK', 'BU2', 'POG', 'GW1'),
    (5, 'A', 'SMS', 'GW2', 'BU1', 'URA'),
    (6, 'B', 'MIK', 'GW1', 'BU2', 'POG')
  ) AS t(tura, grupa, a1, b1, a2, b2)
  LOOP
    FOR i IN 1..2 LOOP
      v_numer := v_numer + 1;
      INSERT INTO turniej_mecze (
        turniej_id, numer, faza, grupa_id, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at
      ) VALUES (
        v_turniej, v_numer, 'grupa', (v_g ->> r.grupa)::uuid,
        (v_d ->> CASE i WHEN 1 THEN r.a1 ELSE r.a2 END)::uuid,
        (v_d ->> CASE i WHEN 1 THEN r.b1 ELSE r.b2 END)::uuid,
        v_areny[i],
        (v_start + make_interval(mins => (r.tura - 1) * (v_czas_meczu + v_przerwa))) AT TIME ZONE 'Europe/Warsaw'
      );
    END LOOP;
  END LOOP;

  -- ── Grupy o miejsca: tura, grupa, boisko 1 (miejsce w A/B – miejsce w A/B), boisko 2 ──
  -- Grupa 1-4: 1. i 2. miejsca, grupa 5-8: 3. i 4. Kolejka 1: krzyżowo,
  -- kolejka 2: równe miejsca, kolejka 3: rewanż drużyn z tej samej grupy.
  FOR r IN SELECT * FROM (VALUES
    ( 7, '5-8', 'A', 3, 'B', 4,   'B', 3, 'A', 4),
    ( 8, '1-4', 'A', 1, 'B', 2,   'B', 1, 'A', 2),
    ( 9, '5-8', 'A', 3, 'B', 3,   'A', 4, 'B', 4),
    (10, '1-4', 'A', 1, 'B', 1,   'A', 2, 'B', 2),
    (11, '5-8', 'A', 3, 'A', 4,   'B', 3, 'B', 4),
    (12, '1-4', 'A', 1, 'A', 2,   'B', 1, 'B', 2)
  ) AS t(tura, grupa, ga1, ma1, gb1, mb1, ga2, ma2, gb2, mb2)
  LOOP
    FOR i IN 1..2 LOOP
      v_numer := v_numer + 1;
      INSERT INTO turniej_mecze (
        turniej_id, numer, faza, grupa_id, arena_id, zaplanowany_at,
        zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
      ) VALUES (
        v_turniej, v_numer, 'grupa', (v_g ->> r.grupa)::uuid, v_areny[i],
        (v_start + make_interval(mins => (r.tura - 1) * (v_czas_meczu + v_przerwa))) AT TIME ZONE 'Europe/Warsaw',
        (v_g ->> CASE i WHEN 1 THEN r.ga1 ELSE r.ga2 END)::uuid, CASE i WHEN 1 THEN r.ma1 ELSE r.ma2 END,
        (v_g ->> CASE i WHEN 1 THEN r.gb1 ELSE r.gb2 END)::uuid, CASE i WHEN 1 THEN r.mb1 ELSE r.mb2 END
      );
    END LOOP;
  END LOOP;

  -- ── Kontrola ─────────────────────────────────────────────────────────────
  IF v_numer <> 24 THEN
    RAISE EXCEPTION 'Oczekiwano 24 meczów, jest %.', v_numer;
  END IF;
  -- Każda drużyna gra z każdą ze swojej grupy dokładnie raz (3 mecze).
  IF EXISTS (
    SELECT 1 FROM turniej_druzyny d
     WHERE d.turniej_id = v_turniej
       AND (SELECT count(*) FROM turniej_mecze x WHERE x.druzyna_a_id = d.id OR x.druzyna_b_id = d.id) <> 3
  ) THEN
    RAISE EXCEPTION 'Któraś drużyna nie ma 3 meczów w grupie.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_mecze x
      JOIN turniej_mecze y ON y.turniej_id = x.turniej_id AND y.id < x.id
       AND least(x.druzyna_a_id, x.druzyna_b_id) = least(y.druzyna_a_id, y.druzyna_b_id)
       AND greatest(x.druzyna_a_id, x.druzyna_b_id) = greatest(y.druzyna_a_id, y.druzyna_b_id)
     WHERE x.turniej_id = v_turniej AND x.druzyna_a_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Ta sama para gra dwa razy w grupie.';
  END IF;
  -- Każde z ośmiu miejsc (1.-4. z A i B) gra w swojej grupie o miejsca trzy razy,
  -- i to w tej właściwej: 1.-2. w „1-4”, 3.-4. w „5-8”.
  IF EXISTS (
    SELECT 1 FROM (
      SELECT grupa_id, zrodlo_a_grupa_id AS g, zrodlo_a_miejsce AS m FROM turniej_mecze WHERE turniej_id = v_turniej AND zrodlo_a_grupa_id IS NOT NULL
      UNION ALL
      SELECT grupa_id, zrodlo_b_grupa_id, zrodlo_b_miejsce FROM turniej_mecze WHERE turniej_id = v_turniej AND zrodlo_b_grupa_id IS NOT NULL
    ) s
    GROUP BY g, m
    HAVING count(*) <> 3
        OR count(DISTINCT grupa_id) <> 1
        OR min(grupa_id::text) <> (v_g ->> CASE WHEN m <= 2 THEN '1-4' ELSE '5-8' END)
  ) THEN
    RAISE EXCEPTION 'Grupy o miejsca nie zgadzają się z planem.';
  END IF;
  -- Dwa mecze w każdej turze, na dwóch różnych boiskach.
  IF EXISTS (
    SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej
     GROUP BY zaplanowany_at HAVING count(*) <> 2 OR count(DISTINCT arena_id) <> 2
  ) OR (SELECT count(DISTINCT zaplanowany_at) FROM turniej_mecze WHERE turniej_id = v_turniej) <> 12 THEN
    RAISE EXCEPTION 'Tury nie zgadzają się z planem (12 tur po 2 mecze).';
  END IF;

  RAISE NOTICE 'Gotowe: turniej %, 8 drużyn, 24 mecze, adres /turnieje/%', v_turniej, v_turniej;
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT coalesce(g.nazwa, m.faza) AS grupa,
       count(*) AS mecze,
       to_char(min(m.zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS pierwszy,
       to_char(max(m.zaplanowany_at) AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS ostatni,
       '/turnieje/' || m.turniej_id AS adres
  FROM turniej_mecze m LEFT JOIN turniej_grupy g ON g.id = m.grupa_id
 WHERE m.turniej_id = md5('bojo-turniej-swiateczny-funinio-2017-ruda-2026-12-19')::uuid
 GROUP BY 1, m.turniej_id
 ORDER BY min(m.zaplanowany_at);
