-- ============================================================================
-- turniej_game_cup_wroclaw_2027_02_13.sql
-- GAME CUP 2027, Wrocław, 13-14.02.2027: 6 roczników pod jednym linkiem.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWE turnieje.
-- URUCHOMIENIE: Supabase → SQL Editor, całość naraz. WYMAGA migracji 223 i 231.
--
-- ŹRÓDŁA: plakat i post organizatora (2026-12-25): roczniki, godziny, system,
-- wpisowe, 120-126 min gry, 3 albo 5 boisk. Harmonogramy edycji 7-8.11.2026
-- z meinturnierplan.de: długości meczów, liczba boisk, dwie tury. Plakat cyklu
-- zima 2026-2027 (sport-game.pl): maks. 11 osób przy 1+6 i 10 w pozostałych,
-- minuty gry, limity. Godziny są z NOWSZEGO plakatu lutowego. Lista drużyn
-- przepisana z tej samej strony, stan na 2027-01-01.
--
-- ZAŁOŻENIA (zmiana w panelu):
--   • rocznik 2018: 10 drużyn. Plakat cyklu podaje raz 10, raz 20 (przy bloku
--     8:00-13:00); w 8:30-12:00 na 5 boiskach 20 drużyn nie zagra po 120 min,
--   • 2020 i 2021 grają równolegle na tych samych 5 boiskach: 8 drużyn na
--     trzech i 6 drużyn na dwóch. Plakat podaje 10 na rocznik, ale 20 drużyn
--     po 126 min nie zmieści się w 16:00-19:30,
--   • dwie grupy, potem grupa mistrzowska i pocieszenia, jak w listopadzie.
--     Obie grupy drugiej tury założy osobny skrypt po zamknięciu listy drużyn:
--     panel umie ułożyć tylko jedną grupę finałową.
--
-- 2020 i 2021: bez wyników i tabeli. Składy dzieci ukryte (223). Wpisowe
-- 70 zł OD ZAWODNIKA stoi w opisie, bo pole kwoty znaczy „od drużyny”.
--
-- Wszystko „tylko z linku”. PONOWNE URUCHOMIENIE: odmawia, niczego nie kasuje.
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'na_link';  -- na liście turniejów: 'publiczny'
  -- ──────────────────────────────────────────────────────────────────────────
  v_cykl    uuid := md5('bojo-cykl-game-cup-wroclaw-2027-02')::uuid;
  v_adres   text := 'al. Paderewskiego 35, 51-612 Wrocław';
  v_kontakt text := E'Organizator: Game Sport Wrocław.\nZapisy i pytania także: Miłosz Wroński, 604 166 953, turnieje.game@gmail.com.';
  v_turniej uuid;
  v_org     uuid;
  r         record;
BEGIN
  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users.', v_email_organizatora;
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_cykle WHERE id = v_cykl) THEN
    RAISE EXCEPTION 'Te turnieje już istnieją. Zmiany rób w panelu każdego rocznika.';
  END IF;

  INSERT INTO turniej_cykle (id, slug, organizator_id, nazwa, opis, miejsce_nazwa, miejsce_adres, miasto, telefon_zgloszen, organizator_widoczny)
  VALUES (v_cykl, 'game-cup-wroclaw-2027', v_org, 'GAME CUP 2027 Wrocław',
    E'Turnieje piłkarskie dla roczników 2016-2021 na boiskach pod balonem, 13-14 lutego 2027. Każdy rocznik ma osobne zapisy.\n\n'
    'Każda drużyna gra 120-126 minut. Medale i poczęstunek dla wszystkich zawodników.\n\n'
    || v_kontakt,
    'Stadion Olimpijski, boiska pod balonem', v_adres, 'Wrocław', '604 166 953', false);

  FOR r IN SELECT * FROM (VALUES
    ('2018', 'Rocznik 2018',           DATE '2027-02-13', TIME '08:30', '8:30-12:00',  10, 5, 10, '1+4', 60000, 15, 3, ARRAY[1,2,3,4,5],
      ARRAY['Game Wrocław', 'FA Opole', 'Athletic Ozimek 1', 'Athletic Ozimek 2', 'Parasol Wrocław 1', 'Parasol Wrocław 2']),
    ('2019', 'Rocznik 2019',           DATE '2027-02-13', TIME '12:15', '12:15-16:00', 10, 5, 10, '1+4', 60000, 15, 3, ARRAY[1,2,3,4,5],
      ARRAY['Game Wrocław', 'MKS Siechnice', 'WKS Śląsk G.', 'FA Opole']),
    ('2020', 'Rocznik 2020 i młodsi',  DATE '2027-02-13', TIME '16:00', '16:00-19:30',  8, 4, 10, '0+4', 0,     10, 2, ARRAY[1,2,3],
      ARRAY['Game Wrocław', 'Sparta Marszowice']),
    ('2021', 'Rocznik 2021 i młodsi',  DATE '2027-02-13', TIME '16:00', '16:00-19:30',  6, 4, 10, '0+4', 0,     10, 2, ARRAY[4,5],
      ARRAY[]::text[]),
    ('2016', 'Rocznik 2016',           DATE '2027-02-14', TIME '08:00', '8:00-13:00',  12, 7, 11, '1+6', 65000, 12, 2, ARRAY[1,2,3],
      ARRAY['Game Wrocław', 'UKS Gminy Miękinia', 'FA Opole']),
    ('2017', 'Rocznik 2017',           DATE '2027-02-14', TIME '13:30', '13:30-18:30', 12, 7, 11, '1+6', 65000, 12, 2, ARRAY[1,2,3],
      ARRAY['Game Wrocław', 'Huragan Wrocław 1', 'Huragan Wrocław 2', 'Parasol Wrocław'])
  ) AS k(klucz, kategoria, dzien, start, blok, miejsc, na_boisku, sklad, system, wpisowe, mecz, przerwa, boiska, druzyny)
  LOOP
    v_turniej := md5('bojo-game-cup-wroclaw-2027-02-' || r.klucz)::uuid;
    INSERT INTO turnieje (
      id, organizator_id, nazwa, sport, format, status, widocznosc,
      miejsce_nazwa, miejsce_adres, miasto, data_startu, godzina_startu,
      max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
      liczba_grup, awansuje_z_grupy, czas_meczu_min, przerwa_min,
      wpisowe_grosz, wpisowe_bez_kwoty, wymaga_akceptacji, bez_wynikow,
      cykl_id, kategoria, sklad_ukryty, organizator_widoczny, opis
    ) VALUES (
      v_turniej, v_org, 'GAME CUP 2027: ' || lower(left(r.kategoria, 1)) || substr(r.kategoria, 2), 'piłka nożna',
      CASE WHEN r.wpisowe = 0 THEN 'liga' ELSE 'grupy_finalowa' END, 'zapisy', v_widocznosc,
      'Stadion Olimpijski, boiska pod balonem', v_adres, 'Wrocław', r.dzien, r.start,
      r.miejsc, r.na_boisku, r.sklad, r.na_boisku,
      CASE WHEN r.wpisowe = 0 THEN NULL ELSE 2 END, 3, r.mecz, r.przerwa,
      r.wpisowe, r.wpisowe = 0, true, r.wpisowe = 0,
      v_cykl, r.kategoria, true, false,
      'GAME CUP 2027, ' || lower(left(r.kategoria, 1)) || substr(r.kategoria, 2) || '. Gramy w godzinach ' || r.blok
      || ', system ' || r.system || E'.\n\n'
      || CASE WHEN r.wpisowe = 0
           THEN E'Turniej towarzyski, bez wyników i klasyfikacji. Medal i statuetka dla każdego zawodnika.\n\nWpisowe: 70 zł od zawodnika.'
           ELSE E'Medale dla wszystkich zawodników, puchary dla trzech najlepszych drużyn, statuetki dla wyróżnionych.\n\nWpisowe: '
                || r.wpisowe / 100 || ' zł od drużyny.' END
      || E'\n\nKażda drużyna gra ' || CASE r.system WHEN '1+4' THEN 120 ELSE 126 END || ' minut, w składzie do ' || r.sklad || E' zawodników. Poczęstunek dla uczestników. Długość meczów i podział na grupy są wstępne, '
      || E'organizator potwierdzi je po zamknięciu zapisów.\n\n' || v_kontakt
    );

    -- „Boisko 1” zakłada wyzwalacz (146); 2021 gra na boiskach 4 i 5.
    UPDATE turniej_areny SET nazwa = 'Boisko ' || r.boiska[1] WHERE turniej_id = v_turniej;
    INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc)
    SELECT v_turniej, 'Boisko ' || b.nr, b.lp FROM unnest(r.boiska) WITH ORDINALITY AS b(nr, lp) WHERE b.lp > 1;

    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
    SELECT v_turniej, d.nazwa, 'przyjeta', d.nr, true, now()
      FROM unnest(r.druzyny) WITH ORDINALITY AS d(nazwa, nr);
  END LOOP;
END $$;

-- Lista kontrolna: 6 wierszy, drużyny 6/10, 4/10, 2/8, 0/6, 3/12, 4/12.
SELECT t.data_startu AS dzien, t.godzina_startu AS start, t.kategoria,
       (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id AND d.status = 'przyjeta')
         || '/' || t.max_druzyn AS druzyny,
       (SELECT string_agg(a.nazwa, ', ' ORDER BY a.kolejnosc) FROM turniej_areny a WHERE a.turniej_id = t.id) AS boiska,
       t.wpisowe_grosz / 100 AS wpisowe_zl, t.bez_wynikow, t.widocznosc,
       'https://bojo.pl/turnieje/' || t.id || '/panel' AS panel,
       'https://bojo.pl/cykl/' || c.slug AS wspolny_link
  FROM turnieje t JOIN turniej_cykle c ON c.id = t.cykl_id
 WHERE c.slug = 'game-cup-wroclaw-2027'
 ORDER BY t.data_startu, t.godzina_startu, t.kategoria;
