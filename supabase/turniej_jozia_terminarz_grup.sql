-- ============================================================================
-- turniej_jozia_terminarz_grup.sql
-- IV Turniej Noworoczny „Gramy dla Józia” (Ruciane-Nida, 9.01.2027), TYLKO ten
-- turniej (id 4675dff2-…). Wpisuje grupy A i B oraz 20 meczów fazy grupowej
-- z plakatu organizatora „Terminarz fazy grupowej” (dostany 2026-12-23).
-- ----------------------------------------------------------------------------
-- DLACZEGO SKRYPT, NIE PANEL: plakat ma własną kolejność (B i A na zmianę,
-- zaczyna B), której „Wygeneruj terminarz” nie odtworzy.
--
-- CO ZMIENIA:
--   • drużyny: na plakacie nie ma „Koja Squad” i „Wolni Strzelcy”, są za to
--     „Gaudynki” i „GKS Miastkowo”. Dwie pierwsze usuwa (tylko gdy nie mają
--     kapitana ani zawodników), dwie nowe dopisuje.
--   • nazwy jak na plakacie: Kdow → KDOW, Galakticos FC → Galakticos,
--   • mecz 12 min, przerwa 3 min (było założone 10 i 2),
--   • zdanie w opisie „Losowanie grup jeszcze przed nami”.
--
-- FAZY PUCHAROWEJ NIE ZAKŁADA: plakat kończy się o 13:57 („Następnie licytacja
-- dla Józia”) i nie mówi, kto z kim i o której. Turniej nie zakończy się sam po
-- grupach (220 czeka na mecz pucharowy). Drabinkę dołoży osobny skrypt.
--
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. Można powtarzać. ODMAWIA,
-- gdy mecz już się zaczął albo jest już faza pucharowa.
-- PO URUCHOMIENIU nie klikaj w panelu „Wygeneruj terminarz od nowa”.
-- ============================================================================

DO $$
DECLARE
  v_turniej uuid := md5('bojo-turniej-noworoczny-jozia-ruciane-nida-2027-01-09')::uuid;
  t         record;
  v_arena   uuid;
  v_ga      uuid;
  v_gb      uuid;
  v_ile     int;
  r         record;
BEGIN
  SELECT * INTO t FROM turnieje WHERE id = v_turniej;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brak turnieju % (Gramy dla Józia, 9.01.2027).', v_turniej;
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej
              AND (status <> 'zaplanowany' OR faza <> 'grupa')) THEN
    RAISE EXCEPTION 'Są już rozpoczęte mecze albo faza pucharowa. Skrypt niczego nie zmieni.';
  END IF;

  -- `pilnuj_wlasnej_druzyny()` (145) po cichu cofa zmianę grupy każdemu, kto nie
  -- zarządza turniejem, a w SQL Editorze `auth.uid()` jest puste. Na czas tej
  -- transakcji skrypt występuje jako organizator.
  PERFORM set_config('request.jwt.claim.sub', t.organizator_id::text, true);

  -- ── Drużyny ──────────────────────────────────────────────────────────────
  IF EXISTS (
    SELECT 1 FROM turniej_druzyny d
     WHERE d.turniej_id = v_turniej AND lower(d.nazwa) IN ('koja squad', 'wolni strzelcy')
       AND (d.kapitan_id IS NOT NULL OR EXISTS (SELECT 1 FROM turniej_zawodnicy z WHERE z.druzyna_id = d.id))
  ) THEN
    RAISE EXCEPTION 'Koja Squad albo Wolni Strzelcy mają już kapitana lub skład. Skrypt ich nie usunie.';
  END IF;
  DELETE FROM turniej_druzyny
   WHERE turniej_id = v_turniej AND lower(nazwa) IN ('koja squad', 'wolni strzelcy');

  UPDATE turniej_druzyny SET nazwa = 'KDOW'
   WHERE turniej_id = v_turniej AND lower(nazwa) = 'kdow';
  UPDATE turniej_druzyny SET nazwa = 'Galakticos'
   WHERE turniej_id = v_turniej AND lower(nazwa) = 'galakticos fc';

  INSERT INTO turniej_druzyny (turniej_id, nazwa, status, dodana_recznie, regulamin_zaakceptowany_at)
  SELECT v_turniej, n, 'przyjeta', true, now()
    FROM unnest(ARRAY['Gaudynki', 'GKS Miastkowo']) AS n
   WHERE NOT EXISTS (SELECT 1 FROM turniej_druzyny d
                      WHERE d.turniej_id = v_turniej AND lower(d.nazwa) = lower(n));

  -- ── Grupy ────────────────────────────────────────────────────────────────
  DELETE FROM turniej_mecze WHERE turniej_id = v_turniej;
  DELETE FROM turniej_grupy WHERE turniej_id = v_turniej;   -- drużyny: grupa_id → NULL
  INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (v_turniej, 'A') RETURNING id INTO v_ga;
  INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (v_turniej, 'B') RETURNING id INTO v_gb;

  UPDATE turniej_druzyny d
     SET grupa_id = CASE x.grupa WHEN 'A' THEN v_ga ELSE v_gb END,
         rozstawienie = x.poz, status = 'przyjeta'
    FROM (VALUES
      ('A', 1, 'Zakręt'), ('A', 2, 'Copacabana'), ('A', 3, 'GKS Rozogi'),
      ('A', 4, 'GKS Miastkowo'), ('A', 5, 'Los Blancos Myszyniec'),
      ('B', 1, 'Ekipa Wielkich Serc'), ('B', 2, 'KDOW'), ('B', 3, 'Mundurowi'),
      ('B', 4, 'Gaudynki'), ('B', 5, 'Galakticos')
    ) AS x(grupa, poz, nazwa)
   WHERE d.turniej_id = v_turniej AND lower(d.nazwa) = lower(x.nazwa);

  IF (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = v_turniej AND grupa_id = v_ga) <> 5
     OR (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = v_turniej AND grupa_id = v_gb) <> 5
     OR (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = v_turniej AND status = 'przyjeta') <> 10 THEN
    RAISE EXCEPTION 'Lista drużyn nie zgadza się z plakatem. W bazie: %',
      (SELECT string_agg(nazwa, ', ' ORDER BY nazwa) FROM turniej_druzyny WHERE turniej_id = v_turniej);
  END IF;

  -- ── Ustawienia i opis ────────────────────────────────────────────────────
  UPDATE turnieje
     SET czas_meczu_min = 12, przerwa_min = 3, liczba_grup = 2, godzina_startu = '09:00',
         opis = replace(opis, 'Gra 10 drużyn. Losowanie grup jeszcze przed nami.',
           'Gra 10 drużyn w dwóch grupach, każdy z każdym. Mecze trwają 12 minut. '
           'Faza grupowa od 9:00 do 13:57, następnie licytacja dla Józia.')
   WHERE id = v_turniej;

  -- ── Mecze, wiersz po wierszu z plakatu ───────────────────────────────────
  SELECT id INTO v_arena FROM turniej_areny WHERE turniej_id = v_turniej ORDER BY kolejnosc, created_at LIMIT 1;
  IF v_arena IS NULL THEN
    INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (v_turniej, 'Boisko 1', 1) RETURNING id INTO v_arena;
  END IF;

  INSERT INTO turniej_mecze (
    turniej_id, numer, faza, grupa_id, kolejka, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at
  )
  SELECT v_turniej, x.nr, 'grupa', a.grupa_id, (x.nr + 3) / 4, a.id, b.id, v_arena,
         (date '2027-01-09' + x.godz::time) AT TIME ZONE 'Europe/Warsaw'
    FROM (VALUES
      ( 1, '09:00', 'B', 'Ekipa Wielkich Serc', 'KDOW'),
      ( 2, '09:15', 'A', 'Zakręt',              'Copacabana'),
      ( 3, '09:30', 'B', 'Mundurowi',           'Gaudynki'),
      ( 4, '09:45', 'A', 'GKS Rozogi',          'GKS Miastkowo'),
      ( 5, '10:00', 'B', 'Ekipa Wielkich Serc', 'Galakticos'),
      ( 6, '10:15', 'A', 'Zakręt',              'Los Blancos Myszyniec'),
      ( 7, '10:30', 'B', 'KDOW',                'Mundurowi'),
      ( 8, '10:45', 'A', 'Copacabana',          'GKS Rozogi'),
      ( 9, '11:00', 'B', 'Gaudynki',            'Galakticos'),
      (10, '11:15', 'A', 'GKS Miastkowo',       'Los Blancos Myszyniec'),
      (11, '11:30', 'B', 'Ekipa Wielkich Serc', 'Mundurowi'),
      (12, '11:45', 'A', 'Zakręt',              'GKS Rozogi'),
      (13, '12:00', 'B', 'KDOW',                'Galakticos'),
      (14, '12:15', 'A', 'Copacabana',          'Los Blancos Myszyniec'),
      (15, '12:30', 'B', 'Ekipa Wielkich Serc', 'Gaudynki'),
      (16, '12:45', 'A', 'Zakręt',              'GKS Miastkowo'),
      (17, '13:00', 'B', 'Mundurowi',           'Galakticos'),
      (18, '13:15', 'A', 'GKS Rozogi',          'Los Blancos Myszyniec'),
      (19, '13:30', 'B', 'KDOW',                'Gaudynki'),
      (20, '13:45', 'A', 'Copacabana',          'GKS Miastkowo')
    ) AS x(nr, godz, grupa, a, b)
    JOIN turniej_druzyny a ON a.turniej_id = v_turniej AND lower(a.nazwa) = lower(x.a)
     AND a.grupa_id = CASE x.grupa WHEN 'A' THEN v_ga ELSE v_gb END
    JOIN turniej_druzyny b ON b.turniej_id = v_turniej AND lower(b.nazwa) = lower(x.b)
     AND b.grupa_id = a.grupa_id;

  -- ── Kontrola: 20 meczów, w grupie każda para dokładnie raz ───────────────
  SELECT count(*) INTO v_ile FROM turniej_mecze WHERE turniej_id = v_turniej;
  IF v_ile <> 20 THEN
    RAISE EXCEPTION 'Oczekiwano 20 meczów, jest %.', v_ile;
  END IF;
  IF (SELECT count(DISTINCT (least(druzyna_a_id, druzyna_b_id), greatest(druzyna_a_id, druzyna_b_id)))
        FROM turniej_mecze WHERE turniej_id = v_turniej) <> 20 THEN
    RAISE EXCEPTION 'Któraś para gra ze sobą dwa razy.';
  END IF;

  RAISE NOTICE 'Gotowe: grupy A i B, 20 meczów od 9:00 do 13:57.';
END $$;

-- Lista kontrolna po uruchomieniu (porównaj z plakatem):
SELECT m.numer AS nr,
       to_char(m.zaplanowany_at AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS start,
       g.nazwa AS grupa, m.kolejka,
       a.nazwa || ' – ' || b.nazwa AS spotkanie
  FROM turniej_mecze m
  JOIN turniej_grupy g ON g.id = m.grupa_id
  JOIN turniej_druzyny a ON a.id = m.druzyna_a_id
  JOIN turniej_druzyny b ON b.id = m.druzyna_b_id
 WHERE m.turniej_id = md5('bojo-turniej-noworoczny-jozia-ruciane-nida-2027-01-09')::uuid
 ORDER BY m.numer;
