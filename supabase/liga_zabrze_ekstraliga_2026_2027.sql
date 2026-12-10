-- ============================================================================
-- liga_zabrze_ekstraliga_2026_2027.sql — Zabrzańska Liga Szóstek, Ekstraliga
-- sezon 2026/2027, przeniesiona do Bojo jako turniej w formacie LIGA.
-- ----------------------------------------------------------------------------
-- Źródło: zabrze.slaskaligaszostek.pl (SportsPress, API wp-json/sportspress/v2),
-- tabela „Ekstraliga – Sezon 2026/2027” i wszystkie mecze sezonu, pobrane
-- 2026-12-10. 15 drużyn, mecz i rewanż = 30 kolejek, 210 meczów, z tego 103
-- z wynikiem. Tabela policzona z tych wyników zgadza się z tabelą ligi
-- co do meczu, punktu i bramki.
--
-- Co jest przeniesione:
--   • drużyny (nazwy jak w tabeli ligi, rozstawienie = miejsce w tabeli),
--   • terminarz: data, godzina, kolejka, boisko (gdy liga je podała),
--   • wyniki i zwycięzca; walkowery jako 10:0, tak liczy je liga, więc
--     bramki w tabeli Bojo zgadzają się z tabelą ligi,
--   • M52 Waryniol – KS Zaborze 9:5: liga przyznała zwycięstwo KS Zaborze,
--     więc `zwyciezca_id` wskazuje Zaborze (tabela Bojo liczy po zwycięzcy).
-- Czego NIE ma: składów i strzelców. Strzelcy w danych ligi są niekompletni
-- (suma goli zgadza się z wynikiem w 24 ze 103 meczów), a gole wpisane jako
-- zdarzenia przeliczyłyby wynik meczu na zły.
--
-- POPRAWIONE dwa błędy terminarza na stronie ligi (wiosna, mecze bez wyniku):
--   • M161 (23. kolejka): liga wpisała Gunners – Warta po raz trzeci, przez
--     co Warta grała w tej kolejce dwa razy, a Gunners nigdy nie podejmowali
--     Celtiku. Tu: The Gunners Zabrze – Celtik Zabrze.
--   • M209 (30. kolejka): SZ Bulls – FC Młyńska wpisane dwa razy w tej samej
--     kolejce, a Blaugrana nigdy nie podejmowała Drewniaków. Tu: Blaugrana FC
--     – Drewniaki FC.
--   W obu przypadkach po poprawce każda drużyna gra w kolejce raz, jedna
--   pauzuje. Warto potwierdzić u organizatora ligi.
--
-- Godziny są takie jak na stronie ligi. Część to godziny wpisania wyniku albo
-- miejsca zastępcze (np. 01:07 przy walkowerach, 10:36 w kolejkach 2027);
-- liga nie podaje dla nich prawdziwej godziny meczu.
--
-- Tryb meczów RĘCZNY: automat (201) wystartowałby i zakończył mecze bez
-- wyniku o ich godzinie. Wyniki kolejnych kolejek: konsola meczu albo
-- ponowne uruchomienie skryptu z nowymi danymi.
--
-- URUCHOMIENIE: SQL Editor (dev albo produkcja), całość naraz.
-- PONOWNE URUCHOMIENIE: stawia ligę od nowa pod tym samym adresem, ALE
-- odmawia, gdy ktoś dołączył do drużyny albo wpisano zdarzenie meczu.
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'na_link';        -- albo 'publiczny'
  -- ──────────────────────────────────────────────────────────────────────────
  v_turniej uuid := md5('bojo-liga-zabrze-ekstraliga-2026-2027')::uuid;
  v_org     uuid;
  v_d       jsonb := '{}'::jsonb;   -- skrót → id drużyny
  v_a       jsonb := '{}'::jsonb;   -- nazwa boiska → id areny
  v_start   timestamptz;
  v_zwyc    uuid;
  r         record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turnieje' AND column_name = 'tryb_meczow') THEN
    RAISE EXCEPTION 'Brak kolumny turnieje.tryb_meczow — uruchom migrację 201.';
  END IF;

  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users — zaloguj się raz do Bojo i uruchom ponownie.', v_email_organizatora;
  END IF;

  IF EXISTS (SELECT 1 FROM turniej_zawodnicy WHERE turniej_id = v_turniej) THEN
    RAISE EXCEPTION 'Liga ma już zawodników — skrypt jej nie skasuje. Zmiany wprowadź w panelu.';
  END IF;
  IF to_regclass('public.turniej_zdarzenia') IS NOT NULL
     AND EXISTS (SELECT 1 FROM turniej_zdarzenia WHERE turniej_id = v_turniej) THEN
    RAISE EXCEPTION 'W lidze wpisano już zdarzenia meczu — skrypt jej nie skasuje.';
  END IF;
  DELETE FROM turnieje WHERE id = v_turniej;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miasto, data_startu, data_konca, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    czas_meczu_min, przerwa_min, punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, wymaga_akceptacji, bez_wynikow, tryb_meczow, mecz_w_polowach, opis
  ) VALUES (
    v_turniej, v_org, 'Zabrzańska Liga Szóstek: Ekstraliga 2026/2027', 'piłka nożna', 'liga',
    'trwa', v_widocznosc,
    'Orliki w Zabrzu', 'Zabrze', '2026-08-01', '2027-05-29', '18:00',
    15, 6, 40, 6,
    80, 0, 3, 1, false,
    0, true, false, 'reczny', true,
    E'Ekstraliga Zabrzańskiej Ligi Szóstek, sezon 2026/2027. 15 drużyn, mecz i rewanż, 30 kolejek.\n\n'
    'Gramy 5+1 na orlikach, mecz 2 x 40 minut. Walkower to 0:10.\n\n'
    'Terminarz i wyniki przeniesione ze strony ligi: zabrze.slaskaligaszostek.pl.'
  );

  -- ── Boiska: „Boisko 1” z wyzwalacza (146) zostaje Zapolską ──────────────
  UPDATE turniej_areny SET nazwa = 'Zapolska' WHERE turniej_id = v_turniej AND nazwa = 'Boisko 1';
  INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES
    (v_turniej, 'Zapolska', 1), (v_turniej, 'Sparta', 2), (v_turniej, 'Helenka', 3),
    (v_turniej, 'Rokitnica', 4), (v_turniej, 'Sośnica', 5)
  ON CONFLICT (turniej_id, nazwa) DO NOTHING;
  SELECT jsonb_object_agg(nazwa, id) INTO v_a FROM turniej_areny WHERE turniej_id = v_turniej;

  -- ── Drużyny: skrót, miejsce w tabeli ligi (10.12.2026), nazwa ───────────
  FOR r IN SELECT * FROM (VALUES
    ('D01', 1, 'Duma Tartanu'),
    ('D02', 2, 'FC Młyńska'),
    ('D03', 3, 'The Gunners Zabrze'),
    ('D04', 4, 'Bayer House ASY Rokitnica'),
    ('D05', 5, 'SZ Bulls'),
    ('D06', 6, 'Waryniol F.C'),
    ('D07', 7, 'Warta Zabrze'),
    ('D08', 8, 'ProstoDoCelu'),
    ('D09', 9, 'KS Zaborze City'),
    ('D10', 10, 'Blaugrana FC'),
    ('D11', 11, '24 Mikule'),
    ('D12', 12, 'Estra Team'),
    ('D13', 13, 'Drewniaki FC'),
    ('D14', 14, 'Celtik Zabrze'),
    ('D15', 15, 'Black Sheeps')
  ) AS t(skrot, miejsce, nazwa)
  LOOP
    WITH nowa AS (
      INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
      VALUES (v_turniej, r.nazwa, 'przyjeta', r.miejsce, true, now())
      RETURNING id
    )
    SELECT v_d || jsonb_build_object(r.skrot, id) INTO v_d FROM nowa;
  END LOOP;

  -- ── Mecze: numer, kolejka, data i godzina (Warszawa), gospodarz, gość,
  --    boisko ('' = liga nie podała), wynik (NULL = nierozegrany),
  --    zwycięzca ('' = remis albo brak wyniku), notatka ─────────────────────
  FOR r IN SELECT * FROM (VALUES
    (1, 12, '2026-08-01 18:00', 'D01', 'D11', '', 68, 5, 'D01', ''),
    (2, 1, '2026-08-14 18:00', 'D07', 'D01', 'Rokitnica', 12, 35, 'D01', ''),
    (3, 1, '2026-08-14 19:00', 'D03', 'D13', 'Zapolska', 31, 14, 'D03', ''),
    (4, 1, '2026-08-15 10:00', 'D02', 'D06', '', 14, 7, 'D02', ''),
    (5, 1, '2026-08-15 20:00', 'D08', 'D12', '', 10, 0, 'D08', 'Walkower 10:0.'),
    (6, 1, '2026-08-16 11:00', 'D09', 'D15', 'Sośnica', 16, 4, 'D09', ''),
    (7, 1, '2026-08-16 11:00', 'D04', 'D05', 'Helenka', 2, 14, 'D05', ''),
    (8, 1, '2026-08-16 12:00', 'D14', 'D10', 'Rokitnica', 16, 18, 'D10', ''),
    (9, 2, '2026-08-22 00:00', 'D10', 'D05', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (10, 2, '2026-08-22 00:00', 'D01', 'D09', '', 10, 0, 'D01', 'Walkower 10:0.'),
    (11, 2, '2026-08-22 12:00', 'D07', 'D08', 'Zapolska', 18, 10, 'D07', ''),
    (12, 2, '2026-08-22 20:00', 'D06', 'D03', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (13, 2, '2026-08-22 20:00', 'D12', 'D02', 'Helenka', 0, 10, 'D02', 'Walkower 10:0.'),
    (14, 6, '2026-08-23 12:00', 'D10', 'D01', 'Sparta', 11, 21, 'D01', ''),
    (15, 2, '2026-08-23 16:30', 'D11', 'D04', 'Sparta', 5, 11, 'D04', ''),
    (16, 2, '2026-08-23 18:00', 'D13', 'D14', 'Zapolska', 8, 35, 'D14', ''),
    (17, 3, '2026-08-28 18:30', 'D02', 'D07', 'Zapolska', 25, 10, 'D02', ''),
    (18, 3, '2026-08-28 20:00', 'D05', 'D13', 'Zapolska', 11, 8, 'D05', ''),
    (19, 3, '2026-08-28 20:00', 'D09', 'D06', '', 5, 9, 'D06', ''),
    (20, 3, '2026-08-29 00:00', 'D14', 'D01', '', 8, 36, 'D01', ''),
    (21, 3, '2026-08-29 00:00', 'D08', 'D10', '', 9, 12, 'D10', ''),
    (22, 3, '2026-08-29 11:00', 'D03', 'D11', 'Sparta', 14, 3, 'D03', ''),
    (23, 3, '2026-08-29 11:00', 'D04', 'D15', 'Rokitnica', 23, 6, 'D04', ''),
    (24, 4, '2026-09-05 10:00', 'D01', 'D08', '', 22, 11, 'D01', ''),
    (25, 4, '2026-09-05 18:00', 'D07', 'D04', 'Zapolska', 6, 23, 'D04', ''),
    (26, 4, '2026-09-05 20:00', 'D13', 'D09', 'Sparta', 14, 9, 'D13', ''),
    (27, 4, '2026-09-06 10:00', 'D05', 'D14', 'Rokitnica', 17, 6, 'D05', ''),
    (28, 4, '2026-09-06 12:00', 'D12', 'D15', 'Helenka', 12, 3, 'D12', ''),
    (29, 4, '2026-09-06 14:00', 'D10', 'D03', 'Sparta', 5, 18, 'D03', ''),
    (30, 4, '2026-09-06 18:00', 'D11', 'D02', 'Sparta', 7, 13, 'D02', ''),
    (31, 5, '2026-09-11 20:00', 'D03', 'D07', 'Sparta', 19, 15, 'D03', ''),
    (32, 5, '2026-09-12 01:07', 'D04', 'D02', '', 10, 12, 'D02', ''),
    (33, 5, '2026-09-12 01:09', 'D01', 'D05', '', 10, 0, 'D01', 'Walkower 10:0.'),
    (34, 5, '2026-09-12 01:11', 'D09', 'D08', '', 6, 7, 'D08', ''),
    (35, 5, '2026-09-12 01:12', 'D06', 'D14', '', 10, 0, 'D06', 'Walkower 10:0.'),
    (36, 5, '2026-09-13 10:30', 'D15', 'D10', 'Zapolska', 7, 21, 'D10', ''),
    (37, 5, '2026-09-17 18:00', 'D12', 'D11', 'Zapolska', 10, 8, 'D12', ''),
    (38, 16, '2026-09-17 20:00', 'D01', 'D07', 'Zapolska', 28, 10, 'D01', ''),
    (39, 7, '2026-09-18 20:41', 'D06', 'D07', '', 13, 6, 'D06', ''),
    (40, 6, '2026-09-19 01:15', 'D14', 'D04', '', 0, 10, 'D04', 'Walkower 10:0.'),
    (41, 6, '2026-09-19 01:15', 'D13', 'D12', '', 7, 12, 'D12', ''),
    (42, 6, '2026-09-19 01:16', 'D02', 'D09', '', 14, 7, 'D02', ''),
    (43, 6, '2026-09-19 01:22', 'D08', 'D06', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (44, 6, '2026-09-20 11:00', 'D05', 'D03', 'Rokitnica', 7, 12, 'D03', ''),
    (45, 6, '2026-09-20 16:30', 'D11', 'D15', 'Sparta', 14, 6, 'D11', ''),
    (46, 7, '2026-09-25 19:30', 'D11', 'D08', 'Zapolska', 15, 21, 'D08', ''),
    (47, 7, '2026-09-26 10:00', 'D04', 'D10', 'Rokitnica', 16, 11, 'D04', ''),
    (48, 7, '2026-09-26 16:00', 'D15', 'D13', 'Zapolska', 16, 32, 'D13', ''),
    (49, 7, '2026-09-26 20:41', 'D09', 'D14', '', 10, 0, 'D09', 'Walkower 10:0.'),
    (50, 7, '2026-09-26 20:42', 'D03', 'D01', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (51, 7, '2026-09-27 16:00', 'D12', 'D05', 'Helenka', 1, 20, 'D05', ''),
    (52, 18, '2026-09-27 19:00', 'D06', 'D09', 'Helenka', 9, 5, 'D09', 'Zwycięstwo przyznane przez organizatora ligi, mimo wyniku na boisku.'),
    (53, 8, '2026-10-02 18:00', 'D05', 'D06', 'Zapolska', 0, 10, 'D06', 'Walkower 10:0.'),
    (54, 12, '2026-10-03 18:00', 'D03', 'D08', 'Helenka', 8, 4, 'D03', ''),
    (55, 8, '2026-10-03 18:00', 'D13', 'D11', 'Zapolska', 9, 13, 'D11', ''),
    (56, 8, '2026-10-03 20:46', 'D14', 'D03', '', 0, 10, 'D03', 'Walkower 10:0.'),
    (57, 8, '2026-10-03 20:47', 'D01', 'D04', '', 18, 8, 'D01', ''),
    (58, 8, '2026-10-04 10:00', 'D02', 'D15', 'Zapolska', 24, 3, 'D02', ''),
    (59, 8, '2026-10-04 10:00', 'D10', 'D09', 'Sparta', 12, 10, 'D10', ''),
    (60, 8, '2026-10-04 19:00', 'D07', 'D12', 'Helenka', 12, 6, 'D07', ''),
    (61, 9, '2026-10-10 13:45', 'D04', 'D03', '', 8, 7, 'D04', ''),
    (62, 9, '2026-10-10 13:47', 'D12', 'D14', '', 10, 0, 'D12', 'Walkower 10:0.'),
    (63, 9, '2026-10-10 13:49', 'D06', 'D01', '', 0, 10, 'D01', 'Walkower 10:0.'),
    (64, 9, '2026-10-10 15:30', 'D11', 'D07', 'Sparta', 9, 12, 'D07', ''),
    (65, 9, '2026-10-10 18:00', 'D02', 'D13', 'Zapolska', 21, 11, 'D02', ''),
    (66, 9, '2026-10-11 11:30', 'D15', 'D08', 'Zapolska', 2, 34, 'D08', ''),
    (67, 9, '2026-10-11 18:00', 'D09', 'D05', 'Helenka', 6, 7, 'D05', ''),
    (68, 10, '2026-10-17 09:08', 'D01', 'D02', '', 11, 14, 'D02', ''),
    (69, 10, '2026-10-17 09:09', 'D05', 'D11', '', 12, 10, 'D05', ''),
    (70, 10, '2026-10-17 09:48', 'D03', 'D09', '', 10, 8, 'D03', ''),
    (71, 10, '2026-10-17 10:00', 'D08', 'D13', 'Sparta', 16, 13, 'D08', ''),
    (72, 10, '2026-10-17 18:00', 'D10', 'D12', 'Helenka', 12, 6, 'D10', ''),
    (73, 10, '2026-10-18 18:15', 'D07', 'D15', 'Helenka', 27, 0, 'D07', ''),
    (74, 10, '2026-10-18 19:30', 'D04', 'D06', 'Helenka', 7, 5, 'D04', ''),
    (75, 11, '2026-10-24 09:49', 'D11', 'D14', '', 10, 0, 'D11', 'Walkower 10:0.'),
    (76, 11, '2026-10-24 09:51', 'D15', 'D03', '', 6, 33, 'D03', ''),
    (77, 11, '2026-10-24 09:52', 'D13', 'D07', '', 17, 17, '', ''),
    (78, 11, '2026-10-24 09:52', 'D12', 'D01', '', 5, 43, 'D01', ''),
    (79, 11, '2026-10-24 09:54', 'D02', 'D08', '', 17, 3, 'D02', ''),
    (80, 11, '2026-10-24 09:54', 'D09', 'D04', '', 0, 10, 'D04', 'Walkower 10:0.'),
    (81, 11, '2026-10-24 09:55', 'D06', 'D10', '', 5, 13, 'D10', ''),
    (82, 12, '2026-10-31 11:00', 'D05', 'D15', 'Zapolska', 23, 5, 'D05', ''),
    (83, 12, '2026-10-31 11:00', 'D04', 'D13', 'Rokitnica', 18, 8, 'D04', ''),
    (84, 12, '2026-10-31 14:00', 'D10', 'D07', 'Sparta', 12, 15, 'D07', ''),
    (85, 12, '2026-10-31 20:27', 'D14', 'D02', '', 0, 10, 'D02', 'Walkower 10:0.'),
    (86, 12, '2026-11-01 18:00', 'D06', 'D12', 'Zapolska', 12, 6, 'D06', ''),
    (87, 13, '2026-11-07 09:13', 'D11', 'D10', '', 13, 11, 'D11', ''),
    (88, 13, '2026-11-07 09:14', 'D15', 'D01', '', 18, 49, 'D01', ''),
    (89, 13, '2026-11-07 09:14', 'D13', 'D06', '', 14, 22, 'D06', ''),
    (90, 13, '2026-11-07 09:15', 'D12', 'D09', '', 5, 12, 'D09', ''),
    (91, 13, '2026-11-07 09:16', 'D08', 'D05', '', 5, 12, 'D05', ''),
    (92, 13, '2026-11-07 09:17', 'D07', 'D14', '', 10, 0, 'D07', 'Walkower 10:0.'),
    (93, 13, '2026-11-11 14:00', 'D02', 'D03', 'Sparta', 5, 6, 'D03', ''),
    (94, 14, '2026-11-14 09:19', 'D10', 'D02', '', 9, 18, 'D02', ''),
    (95, 14, '2026-11-14 09:20', 'D14', 'D08', '', 0, 10, 'D08', 'Walkower 10:0.'),
    (96, 14, '2026-11-14 09:22', 'D01', 'D13', '', 23, 8, 'D01', ''),
    (97, 14, '2026-11-14 09:22', 'D09', 'D11', '', 9, 7, 'D09', ''),
    (98, 14, '2026-11-14 09:23', 'D06', 'D15', '', 24, 3, 'D06', ''),
    (99, 14, '2026-11-15 10:00', 'D05', 'D07', 'Sparta', 11, 9, 'D05', ''),
    (100, 14, '2026-11-15 19:00', 'D04', 'D12', 'Helenka', 17, 7, 'D04', ''),
    (101, 15, '2026-11-21 09:25', 'D11', 'D06', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (102, 15, '2026-11-21 09:26', 'D15', 'D14', '', 10, 0, 'D15', 'Walkower 10:0.'),
    (103, 15, '2026-11-21 09:27', 'D13', 'D10', '', 22, 9, 'D13', ''),
    (104, 15, '2026-11-21 09:28', 'D12', 'D03', '', 3, 20, 'D03', ''),
    (105, 15, '2026-11-21 09:28', 'D02', 'D05', '', 8, 6, 'D02', ''),
    (106, 15, '2026-11-21 09:29', 'D08', 'D04', '', 5, 6, 'D04', ''),
    (107, 15, '2026-11-21 09:30', 'D07', 'D09', '', 7, 13, 'D09', ''),
    (108, 16, '2026-11-28 10:14', 'D15', 'D09', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (109, 16, '2026-11-28 10:15', 'D10', 'D14', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (110, 16, '2026-11-28 10:20', 'D13', 'D03', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (111, 16, '2026-11-28 10:34', 'D12', 'D08', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (112, 16, '2026-11-28 10:35', 'D06', 'D02', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (113, 16, '2026-11-28 10:36', 'D05', 'D04', '', NULL, NULL, '', 'Brak wyniku na stronie ligi (stan na 10.12.2026).'),
    (114, 17, '2027-02-14 10:36', 'D04', 'D11', '', NULL, NULL, '', ''),
    (115, 17, '2027-02-14 10:38', 'D14', 'D13', '', NULL, NULL, '', ''),
    (116, 17, '2027-02-14 10:40', 'D02', 'D12', '', NULL, NULL, '', ''),
    (117, 17, '2027-02-14 10:41', 'D09', 'D01', '', NULL, NULL, '', ''),
    (118, 17, '2027-02-14 10:42', 'D08', 'D07', '', NULL, NULL, '', ''),
    (119, 17, '2027-02-14 10:47', 'D05', 'D10', '', NULL, NULL, '', ''),
    (120, 17, '2027-02-14 10:47', 'D03', 'D06', '', NULL, NULL, '', ''),
    (121, 18, '2027-02-20 10:48', 'D11', 'D03', '', NULL, NULL, '', ''),
    (122, 18, '2027-02-20 10:50', 'D15', 'D04', '', NULL, NULL, '', ''),
    (123, 18, '2027-02-20 11:07', 'D10', 'D08', '', NULL, NULL, '', ''),
    (124, 18, '2027-02-20 11:08', 'D13', 'D05', '', NULL, NULL, '', ''),
    (125, 18, '2027-02-20 11:09', 'D01', 'D14', '', NULL, NULL, '', ''),
    (126, 18, '2027-02-20 11:11', 'D07', 'D02', '', NULL, NULL, '', ''),
    (127, 19, '2027-02-27 11:15', 'D04', 'D07', '', NULL, NULL, '', ''),
    (128, 19, '2027-02-27 11:17', 'D15', 'D12', '', NULL, NULL, '', ''),
    (129, 19, '2027-02-27 11:17', 'D14', 'D05', '', NULL, NULL, '', ''),
    (130, 19, '2027-02-27 11:19', 'D02', 'D11', '', NULL, NULL, '', ''),
    (131, 19, '2027-02-27 11:20', 'D09', 'D13', '', NULL, NULL, '', ''),
    (132, 19, '2027-02-27 11:20', 'D08', 'D01', '', 10, 33, 'D01', 'Rozegrany przed terminem z terminarza ligi.'),
    (133, 19, '2027-02-27 11:21', 'D03', 'D10', '', NULL, NULL, '', ''),
    (134, 20, '2027-03-06 11:21', 'D11', 'D12', '', NULL, NULL, '', ''),
    (135, 20, '2027-03-06 11:22', 'D10', 'D15', '', NULL, NULL, '', ''),
    (136, 20, '2027-03-06 11:23', 'D14', 'D06', '', NULL, NULL, '', ''),
    (137, 20, '2027-03-06 11:24', 'D02', 'D04', '', NULL, NULL, '', ''),
    (138, 20, '2027-03-06 11:24', 'D08', 'D09', '', NULL, NULL, '', ''),
    (139, 20, '2027-03-06 11:25', 'D05', 'D01', '', NULL, NULL, '', ''),
    (140, 20, '2027-03-06 11:26', 'D07', 'D03', '', NULL, NULL, '', ''),
    (141, 21, '2027-03-13 12:05', 'D04', 'D14', '', NULL, NULL, '', ''),
    (142, 21, '2027-03-13 12:06', 'D15', 'D11', '', NULL, NULL, '', ''),
    (143, 21, '2027-03-13 12:07', 'D01', 'D10', '', NULL, NULL, '', ''),
    (144, 21, '2027-03-13 12:08', 'D12', 'D13', '', NULL, NULL, '', ''),
    (145, 21, '2027-03-13 12:09', 'D09', 'D02', '', NULL, NULL, '', ''),
    (146, 21, '2027-03-13 12:09', 'D06', 'D08', '', NULL, NULL, '', ''),
    (147, 21, '2027-03-13 12:10', 'D03', 'D05', '', NULL, NULL, '', ''),
    (148, 22, '2027-03-20 12:11', 'D10', 'D04', '', NULL, NULL, '', ''),
    (149, 22, '2027-03-20 12:11', 'D14', 'D09', '', NULL, NULL, '', ''),
    (150, 22, '2027-03-20 12:12', 'D13', 'D15', '', NULL, NULL, '', ''),
    (151, 22, '2027-03-20 12:13', 'D01', 'D03', '', NULL, NULL, '', ''),
    (152, 22, '2027-03-20 12:41', 'D08', 'D11', '', NULL, NULL, '', ''),
    (153, 22, '2027-03-20 12:42', 'D05', 'D12', '', NULL, NULL, '', ''),
    (154, 22, '2027-03-20 12:43', 'D07', 'D06', '', NULL, NULL, '', ''),
    (155, 23, '2027-04-03 12:43', 'D11', 'D13', '', NULL, NULL, '', ''),
    (156, 23, '2027-04-03 12:44', 'D04', 'D01', '', NULL, NULL, '', ''),
    (157, 23, '2027-04-03 12:45', 'D15', 'D02', '', NULL, NULL, '', ''),
    (158, 23, '2027-04-03 12:46', 'D12', 'D07', '', NULL, NULL, '', ''),
    (159, 23, '2027-04-03 12:46', 'D09', 'D10', '', NULL, NULL, '', ''),
    (160, 23, '2027-04-03 12:47', 'D06', 'D05', '', NULL, NULL, '', ''),
    (161, 23, '2027-04-03 12:48', 'D03', 'D14', '', NULL, NULL, '', ''),
    (162, 24, '2027-04-10 12:49', 'D14', 'D12', '', NULL, NULL, '', ''),
    (163, 24, '2027-04-10 12:50', 'D13', 'D02', '', NULL, NULL, '', ''),
    (164, 24, '2027-04-10 12:50', 'D01', 'D06', '', NULL, NULL, '', ''),
    (165, 24, '2027-04-10 12:51', 'D08', 'D15', '', NULL, NULL, '', ''),
    (166, 24, '2027-04-10 12:52', 'D05', 'D09', '', NULL, NULL, '', ''),
    (167, 24, '2027-04-10 12:53', 'D03', 'D04', '', NULL, NULL, '', ''),
    (168, 24, '2027-04-10 12:53', 'D07', 'D11', '', NULL, NULL, '', ''),
    (169, 25, '2027-04-17 12:54', 'D11', 'D05', '', NULL, NULL, '', ''),
    (170, 25, '2027-04-17 13:16', 'D15', 'D07', '', NULL, NULL, '', ''),
    (171, 25, '2027-04-17 13:17', 'D13', 'D08', '', NULL, NULL, '', ''),
    (172, 25, '2027-04-17 13:17', 'D12', 'D10', '', NULL, NULL, '', ''),
    (173, 25, '2027-04-17 13:18', 'D02', 'D01', '', NULL, NULL, '', ''),
    (174, 25, '2027-04-17 13:19', 'D09', 'D03', '', NULL, NULL, '', ''),
    (175, 25, '2027-04-17 13:19', 'D06', 'D04', '', NULL, NULL, '', ''),
    (176, 26, '2027-04-24 13:20', 'D04', 'D09', '', NULL, NULL, '', ''),
    (177, 26, '2027-04-24 13:20', 'D10', 'D06', '', NULL, NULL, '', ''),
    (178, 26, '2027-04-24 13:38', 'D14', 'D11', '', NULL, NULL, '', ''),
    (179, 26, '2027-04-24 13:38', 'D01', 'D12', '', NULL, NULL, '', ''),
    (180, 26, '2027-04-24 13:39', 'D08', 'D02', '', NULL, NULL, '', ''),
    (181, 26, '2027-04-24 13:40', 'D03', 'D15', '', NULL, NULL, '', ''),
    (182, 26, '2027-04-24 13:41', 'D07', 'D13', '', NULL, NULL, '', ''),
    (183, 27, '2027-05-08 13:42', 'D11', 'D01', '', NULL, NULL, '', ''),
    (184, 27, '2027-05-08 13:58', 'D15', 'D05', '', NULL, NULL, '', ''),
    (185, 27, '2027-05-08 13:59', 'D13', 'D04', '', NULL, NULL, '', ''),
    (186, 27, '2027-05-08 14:00', 'D12', 'D06', '', NULL, NULL, '', ''),
    (187, 27, '2027-05-08 14:01', 'D02', 'D14', '', NULL, NULL, '', ''),
    (188, 27, '2027-05-08 14:01', 'D08', 'D03', '', NULL, NULL, '', ''),
    (189, 27, '2027-05-08 14:02', 'D07', 'D10', '', NULL, NULL, '', ''),
    (190, 28, '2027-05-15 14:03', 'D10', 'D11', '', NULL, NULL, '', ''),
    (191, 28, '2027-05-15 14:04', 'D14', 'D07', '', NULL, NULL, '', ''),
    (192, 28, '2027-05-15 14:04', 'D01', 'D15', '', NULL, NULL, '', ''),
    (193, 28, '2027-05-15 14:06', 'D09', 'D12', '', NULL, NULL, '', ''),
    (194, 28, '2027-05-15 14:06', 'D06', 'D13', '', NULL, NULL, '', ''),
    (195, 28, '2027-05-15 14:07', 'D05', 'D08', '', NULL, NULL, '', ''),
    (196, 28, '2027-05-15 14:08', 'D03', 'D02', '', NULL, NULL, '', ''),
    (197, 29, '2027-05-22 14:09', 'D11', 'D09', '', NULL, NULL, '', ''),
    (198, 29, '2027-05-22 14:16', 'D15', 'D06', '', NULL, NULL, '', ''),
    (199, 29, '2027-05-22 14:16', 'D13', 'D01', '', NULL, NULL, '', ''),
    (200, 29, '2027-05-22 14:17', 'D12', 'D04', '', NULL, NULL, '', ''),
    (201, 29, '2027-05-22 14:18', 'D02', 'D10', '', NULL, NULL, '', ''),
    (202, 29, '2027-05-22 14:19', 'D08', 'D14', '', NULL, NULL, '', ''),
    (203, 29, '2027-05-22 14:19', 'D07', 'D05', '', NULL, NULL, '', ''),
    (204, 30, '2027-05-29 14:20', 'D04', 'D08', '', NULL, NULL, '', ''),
    (205, 30, '2027-05-29 14:20', 'D05', 'D02', '', NULL, NULL, '', ''),
    (206, 30, '2027-05-29 14:21', 'D14', 'D15', '', NULL, NULL, '', ''),
    (207, 30, '2027-05-29 14:22', 'D09', 'D07', '', NULL, NULL, '', ''),
    (208, 30, '2027-05-29 14:23', 'D06', 'D11', '', NULL, NULL, '', ''),
    (209, 30, '2027-05-29 14:24', 'D10', 'D13', '', NULL, NULL, '', ''),
    (210, 30, '2027-05-29 14:24', 'D03', 'D12', '', NULL, NULL, '', '')
  ) AS t(numer, kolejka, termin, a, b, boisko, wynik_a, wynik_b, zwyciezca, notatka)
  LOOP
    v_start := r.termin::timestamp AT TIME ZONE 'Europe/Warsaw';
    v_zwyc  := NULLIF(v_d ->> r.zwyciezca, '')::uuid;
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, kolejka, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at,
      status, wynik_a, wynik_b, wynik_recznie, zwyciezca_id, rozpoczety_at, zakonczony_at, notatka
    ) VALUES (
      v_turniej, r.numer, 'liga', r.kolejka,
      (v_d ->> r.a)::uuid, (v_d ->> r.b)::uuid,
      NULLIF(v_a ->> r.boisko, '')::uuid, v_start,
      CASE WHEN r.wynik_a IS NULL THEN 'zaplanowany' ELSE 'zakonczony' END,
      coalesce(r.wynik_a, 0), coalesce(r.wynik_b, 0), r.wynik_a IS NOT NULL, v_zwyc,
      CASE WHEN r.wynik_a IS NOT NULL THEN least(v_start, now()) END,
      CASE WHEN r.wynik_a IS NOT NULL THEN least(v_start + interval '80 minutes', now()) END,
      NULLIF(r.notatka, '')
    );
  END LOOP;

  -- ── Kontrola ──────────────────────────────────────────────────────────────
  IF (SELECT count(*) FROM turniej_mecze WHERE turniej_id = v_turniej) <> 210 THEN
    RAISE EXCEPTION 'Oczekiwano 210 meczów.';
  END IF;
  IF (SELECT count(*) FROM turniej_mecze WHERE turniej_id = v_turniej AND status = 'zakonczony') <> 103 THEN
    RAISE EXCEPTION 'Oczekiwano 103 meczów z wynikiem.';
  END IF;
  -- Mecz i rewanż: każda para gra dokładnie dwa razy, raz u siebie, raz na wyjeździe.
  IF EXISTS (
    SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej
     GROUP BY druzyna_a_id, druzyna_b_id HAVING count(*) <> 1
  ) OR (SELECT count(DISTINCT (druzyna_a_id, druzyna_b_id)) FROM turniej_mecze WHERE turniej_id = v_turniej) <> 15 * 14 THEN
    RAISE EXCEPTION 'Terminarz nie jest pełnym „mecz i rewanż”.';
  END IF;
  -- Punkty muszą się zgadzać z tabelą ligi z 10.12.2026 (lider 42, ostatni 3).
  IF (SELECT sum(CASE WHEN zwyciezca_id IS NULL THEN 2 ELSE 3 END) FROM turniej_mecze
       WHERE turniej_id = v_turniej AND status = 'zakonczony') <> 308 THEN
    RAISE EXCEPTION 'Suma punktów nie zgadza się z tabelą ligi (308).';
  END IF;

  RAISE NOTICE 'Gotowe: liga %, 15 drużyn, 210 meczów (103 rozegrane), adres /turnieje/%', v_turniej, v_turniej;
END $$;

-- Tabela po uruchomieniu (ta sama kolejność co w Bojo: punkty, różnica, bramki):
WITH s AS (
  SELECT druzyna_a_id AS d, wynik_a AS z, wynik_b AS s, zwyciezca_id AS w FROM turniej_mecze
   WHERE turniej_id = md5('bojo-liga-zabrze-ekstraliga-2026-2027')::uuid AND status = 'zakonczony'
  UNION ALL
  SELECT druzyna_b_id, wynik_b, wynik_a, zwyciezca_id FROM turniej_mecze
   WHERE turniej_id = md5('bojo-liga-zabrze-ekstraliga-2026-2027')::uuid AND status = 'zakonczony'
)
SELECT t.nazwa AS druzyna, count(*) AS m,
       sum(CASE WHEN w = d THEN 3 WHEN w IS NULL THEN 1 ELSE 0 END) AS pkt,
       sum(z) || ':' || sum(s.s) AS bramki,
       '/turnieje/' || md5('bojo-liga-zabrze-ekstraliga-2026-2027')::uuid AS adres
  FROM s JOIN turniej_druzyny t ON t.id = s.d
 GROUP BY t.nazwa
 ORDER BY pkt DESC, sum(z) - sum(s.s) DESC, sum(z) DESC;
