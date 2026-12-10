-- ============================================================
-- Bojo — PRZYKŁADOWA LIGA do pokazania (link dla zainteresowanych)
-- ============================================================
-- To NIE jest migracja. Wklej całość w Supabase → SQL Editor i uruchom.
-- Na końcu wypisuje adres strony ligi do wysłania.
--
-- PO CO. Ktoś pyta „robicie też strony pod ligę? Dasz przykładowego linka?”.
-- Ten skrypt stawia ligę halową w połowie sezonu: 8 drużyn, każdy z każdym
-- (7 kolejek, poniedziałki wieczorem), 4 kolejki rozegrane z wynikami
-- i strzelcami, kolejka 5 za kilka dni, reszta w terminarzu. Widać tabelę,
-- klasyfikację strzelców, terminarz po kolejkach i składy drużyn.
--
-- BEZPIECZNE NA PRODUKCJI:
--   • liga jest „Tylko z linku” (`na_link`): nie ma jej na liście turniejów,
--     widzi ją tylko ktoś z linkiem,
--   • żadnych nowych kont; zawodnicy to wpisy bez konta, nazwiska zmyślone,
--   • stały identyfikator md5('bojo-przyklad-liga'), więc ponowne
--     uruchomienie kasuje poprzednią wersję i stawia ją od nowa POD TYM SAMYM
--     ADRESEM (wysłany link dalej działa, daty przesuwają się do „dziś”).
--   • organizator: franekks@gmail.com (widzi panel i może pokazać edycję).
--
-- SPRZĄTANIE: DELETE FROM turnieje WHERE id = md5('bojo-przyklad-liga')::uuid;
-- ============================================================

DELETE FROM turnieje WHERE id = md5('bojo-przyklad-liga')::uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'franekks@gmail.com') THEN
    RAISE EXCEPTION 'Brak konta franekks@gmail.com w auth.users.';
  END IF;
END $$;

DO $$
DECLARE
  t        uuid := md5('bojo-przyklad-liga')::uuid;
    dzis     date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  start    date;
  arena    uuid;
  d        uuid[] := '{}';
  nazwy    text[] := ARRAY['Wilda United', 'Dębiec Rangers', 'Ławica FC', 'Jeżyce Old Boys',
                           'Grunwald Team', 'Rataje Wanderers', 'Sołacz Athletic', 'Winogrady 61'];
  imiona   text[] := ARRAY['Kamil','Mateusz','Tomasz','Paweł','Michał','Bartosz','Jakub','Łukasz',
                           'Piotr','Krzysztof','Adrian','Marcin','Damian','Szymon','Dawid','Patryk',
                           'Rafał','Grzegorz','Wojciech','Sebastian','Hubert','Kacper','Oskar','Filip'];
  nazwiska text[] := ARRAY['Nowicki','Kaczmarek','Zieliński','Wróblewski','Mazur','Krawiec','Sobczak',
                           'Pietrzak','Szulc','Banaś','Walczak','Ratajczak','Kubiak','Michalak',
                           'Jankowski','Wieczorek','Majchrzak','Przybylski','Stachowiak','Kołodziej',
                           'Grzelak','Domański','Lewandowski','Marciniak','Sikorski','Wojtkowiak',
                           'Adamczak','Borowski','Cieślak','Dudek','Frąckowiak','Głowacki',
                           'Hoffmann','Jasiński','Kasprzak','Leśniak','Łuczak','Nawrocki',
                           'Olejnik','Pawlak','Rybarczyk','Szymański','Tomczak','Urbaniak',
                           'Wawrzyniak','Zając','Bielawski','Czerwiński'];
  -- Plan kołowy 8 drużyn: 7 kolejek × 4 mecze (indeksy drużyn).
  pary     int[][] := ARRAY[
    [1,8],[2,7],[3,6],[4,5],
    [8,5],[6,4],[7,3],[1,2],
    [2,8],[3,1],[4,7],[5,6],
    [8,6],[7,5],[1,4],[2,3],
    [3,8],[4,2],[5,1],[6,7],
    [8,7],[1,6],[2,5],[3,4],
    [4,8],[5,3],[6,2],[7,1]];
  -- Wyniki 4 rozegranych kolejek (16 meczów), halówka 5+1, 2×20 min.
  wyniki   int[][] := ARRAY[
    [7,3],[4,4],[2,5],[7,2],
    [3,3],[5,6],[4,1],[8,4],
    [2,6],[3,2],[5,5],[1,4],
    [4,7],[6,2],[5,3],[3,5]];
  -- Kto strzela: numer w składzie, ważony (napastnicy częściej).
  strzelcy int[] := ARRAY[9,7,9,10,8,7,9,11,10,9,7,8];
  godziny  text[] := ARRAY['19:00','19:45','20:30','21:15'];
  dr uuid; m uuid; i int; j int; k int; kol int; ga int; gb int; s int := 0;
BEGIN
  -- Najbliższy poniedziałek (dziś = poniedziałek → za tydzień) to kolejka 5.
  start := dzis + (8 - extract(isodow FROM dzis)::int) - 28;

  INSERT INTO turnieje (
    id, organizator_id, nazwa, sport, format, status, widocznosc,
    miejsce_nazwa, miejsce_adres, miasto, data_startu, data_konca, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, karne_przy_remisie,
    czas_meczu_min, przerwa_min, wpisowe_grosz, wymaga_akceptacji, opis, regulamin
  ) VALUES (
    t, (SELECT id FROM auth.users WHERE email = 'franekks@gmail.com'),
    'Poznańska Liga Halowa: sezon zimowy', 'piłka nożna', 'liga', 'trwa', 'na_link',
    'Hala sportowa', 'ul. Przykładowa 1', 'Poznań', start, start + 42, '19:00',
    8, 6, 12, 5,
    NULL, 2, false, false,
    40, 5, 0, true,
    'Przykładowa liga w Bojo. 8 drużyn, każdy z każdym, mecze w poniedziałki od 19:00. '
      || 'Tabela, strzelcy i terminarz aktualizują się same po każdym meczu.',
    'Mecze 2×20 minut, 5 zawodników w polu + bramkarz. Za wygraną 3 punkty, za remis 1. '
      || 'O kolejności przy równej liczbie punktów decyduje bilans bramek.'
  );

  SELECT id INTO arena FROM turniej_areny WHERE turniej_id = t ORDER BY kolejnosc LIMIT 1;

  -- Drużyny po 11 zawodników (bez kont), numery 1..11, kapitan bez konta.
  FOR i IN 1..8 LOOP
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie,
                                 regulamin_zaakceptowany_at)
    VALUES (t, nazwy[i], 'przyjeta', i, true, now())
    RETURNING id INTO dr;
    d := d || dr;
    FOR j IN 1..11 LOOP
      INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie, numer, kapitan)
      VALUES (dr, t,
              -- n = 0..87, każda para imię+nazwisko inna.
              imiona[1 + ((i - 1) * 11 + j - 1) % 24] || ' '
                || nazwiska[1 + (((i - 1) * 11 + j - 1) * 7 + ((i - 1) * 11 + j - 1) / 48) % 48],
              j, false);
    END LOOP;
  END LOOP;

  -- Terminarz: 7 kolejek, co tydzień, 4 mecze jeden po drugim.
  FOR k IN 1..28 LOOP
    kol := (k - 1) / 4 + 1;
    INSERT INTO turniej_mecze (turniej_id, numer, faza, kolejka, druzyna_a_id, druzyna_b_id,
                               arena_id, zaplanowany_at)
    VALUES (t, k, 'liga', kol, d[pary[k][1]], d[pary[k][2]], arena,
            ((start + (kol - 1) * 7)::text || ' ' || godziny[(k - 1) % 4 + 1])::timestamp
              AT TIME ZONE 'Europe/Warsaw')
    RETURNING id INTO m;

    IF kol <= 4 THEN
      ga := wyniki[k][1]; gb := wyniki[k][2];
      -- Gole jako zdarzenia: wynik przelicza wyzwalacz z migracji 147.
      FOR j IN 1..ga LOOP
        s := s + 1;
        INSERT INTO turniej_zdarzenia (mecz_id, turniej_id, druzyna_id, zawodnik_id, typ, wartosc, minuta)
        VALUES (m, t, d[pary[k][1]],
                (SELECT id FROM turniej_zawodnicy WHERE druzyna_id = d[pary[k][1]]
                   AND numer = strzelcy[1 + (s % 12)]),
                'gol', 1, LEAST(40, j * (38 / GREATEST(ga, 1))));
      END LOOP;
      FOR j IN 1..gb LOOP
        s := s + 1;
        INSERT INTO turniej_zdarzenia (mecz_id, turniej_id, druzyna_id, zawodnik_id, typ, wartosc, minuta)
        VALUES (m, t, d[pary[k][2]],
                (SELECT id FROM turniej_zawodnicy WHERE druzyna_id = d[pary[k][2]]
                   AND numer = strzelcy[1 + ((s * 5) % 12)]),
                'gol', 1, LEAST(40, j * (37 / GREATEST(gb, 1)) + 1));
      END LOOP;
      UPDATE turniej_mecze SET
        status = 'zakonczony',
        zwyciezca_id = CASE WHEN ga > gb THEN d[pary[k][1]] WHEN gb > ga THEN d[pary[k][2]] END,
        rozpoczety_at = zaplanowany_at,
        zakonczony_at = zaplanowany_at + interval '40 minutes'
      WHERE id = m;
    END IF;
  END LOOP;
END $$;

-- Adres do wysłania:
SELECT nazwa, 'https://bojo.pl/turnieje/' || id AS link_do_wyslania
FROM turnieje WHERE id = md5('bojo-przyklad-liga')::uuid;
