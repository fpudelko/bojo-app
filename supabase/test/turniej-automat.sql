-- Testy trybu automatycznego meczów turnieju (migracja `201`) — uruchamiane
-- przez `scripts/baza-testowa.sh`, a więc też w CI.
--
-- PO CO. `przestaw_mecze_automatyczne()` woła wyłącznie `pg_cron`, którego
-- baza testowa nie ma, a interfejs nigdy jej nie wywołuje. Bez tego pliku
-- pierwszym miejscem, w którym zobaczylibyśmy błąd, byłaby hala w dniu
-- turnieju. Funkcja przyjmuje `p_teraz`, więc „przewijamy zegar” bez czekania.

\set ON_ERROR_STOP on
\o /dev/null

CREATE OR REPLACE FUNCTION _a_oczekuj(opis TEXT, otrzymane TEXT, oczekiwane TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF otrzymane IS DISTINCT FROM oczekiwane THEN
    RAISE EXCEPTION 'TURNIEJ AUTOMAT: % — oczekiwano %, jest %', opis, oczekiwane, otrzymane;
  END IF;
  RAISE NOTICE '  ✓ %', opis;
END $$;

\set A_ORG   '''abcdef00-0000-4000-8000-000000000001'''
\set A_AUTO  '''abcdef00-0000-4000-8000-0000000000a1'''
\set A_RECZ  '''abcdef00-0000-4000-8000-0000000000b1'''

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
  (:A_ORG::uuid, 'org.automat@test.local', now(), '{"display_name":"Organizator Automat"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Dwa turnieje, ten sam terminarz: automatyczny i ręczny.
INSERT INTO turnieje (id, organizator_id, nazwa, sport, format, status, widocznosc,
                      data_startu, godzina_startu, max_druzyn, min_zawodnikow, max_zawodnikow,
                      czas_meczu_min, przerwa_min, tryb_meczow, bez_wynikow)
VALUES
  (:A_AUTO::uuid, :A_ORG::uuid, 'Automat', 'piłka nożna', 'liga', 'zamkniete_zapisy', 'na_link',
   '2026-12-05', '09:00', 8, 1, 10, 12, 4, 'automatyczny', true),
  (:A_RECZ::uuid, :A_ORG::uuid, 'Ręczny', 'piłka nożna', 'liga', 'zamkniete_zapisy', 'na_link',
   '2026-12-05', '09:00', 8, 1, 10, 12, 4, 'reczny', true);

DO $$
DECLARE t uuid; a uuid; b uuid; c uuid;
BEGIN
  FOREACH t IN ARRAY ARRAY['abcdef00-0000-4000-8000-0000000000a1'::uuid,
                           'abcdef00-0000-4000-8000-0000000000b1'::uuid] LOOP
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, dodana_recznie) VALUES (t, 'Drużyna A', 'przyjeta', true) RETURNING id INTO a;
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, dodana_recznie) VALUES (t, 'Drużyna B', 'przyjeta', true) RETURNING id INTO b;
    INSERT INTO turniej_druzyny (turniej_id, nazwa, status, dodana_recznie) VALUES (t, 'Drużyna C', 'przyjeta', true) RETURNING id INTO c;
    -- M1 09:00 z czasem gry 11 min (nadpisanie), M2 09:15 z czasem turnieju (12),
    -- M3 bez drugiej drużyny — automat ma go nie ruszać.
    INSERT INTO turniej_mecze (turniej_id, numer, faza, kolejka, druzyna_a_id, druzyna_b_id, zaplanowany_at, czas_gry_min)
    VALUES (t, 1, 'liga', 1, a, b, '2026-12-05 09:00+01', 11),
           (t, 2, 'liga', 2, b, c, '2026-12-05 09:15+01', NULL),
           (t, 3, 'liga', 3, a, NULL, '2026-12-05 09:30+01', NULL);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION _a_status(p_turniej uuid, p_numer int) RETURNS text LANGUAGE sql AS $$
  SELECT status FROM turniej_mecze WHERE turniej_id = p_turniej AND numer = p_numer
$$;

-- Przed godziną: nic się nie dzieje.
SELECT przestaw_mecze_automatyczne('2026-12-05 08:59:30+01');
SELECT _a_oczekuj('przed 09:00 M1 czeka', _a_status(:A_AUTO::uuid, 1), 'zaplanowany');

-- 09:00:20 — M1 rusza, zegar od planowej godziny, nie od przebiegu.
SELECT przestaw_mecze_automatyczne('2026-12-05 09:00:20+01');
SELECT _a_oczekuj('o 09:00 M1 trwa', _a_status(:A_AUTO::uuid, 1), 'trwa');
SELECT _a_oczekuj('zegar M1 liczy od 09:00',
  (SELECT zegar_od::text FROM turniej_mecze WHERE turniej_id = :A_AUTO::uuid AND numer = 1),
  ('2026-12-05 09:00+01'::timestamptz)::text);
SELECT _a_oczekuj('turniej przeszedł w „trwa” (wyzwalacz 190)',
  (SELECT status FROM turnieje WHERE id = :A_AUTO::uuid), 'trwa');
SELECT _a_oczekuj('turniej ręczny: M1 nadal czeka', _a_status(:A_RECZ::uuid, 1), 'zaplanowany');

-- 09:10:59 — 11 min jeszcze nie minęło.
SELECT przestaw_mecze_automatyczne('2026-12-05 09:10:59+01');
SELECT _a_oczekuj('przed 09:11 M1 dalej trwa', _a_status(:A_AUTO::uuid, 1), 'trwa');

-- 09:11 — M1 kończy się po czasie z meczu (11), nie z turnieju (12).
SELECT przestaw_mecze_automatyczne('2026-12-05 09:11:00+01');
SELECT _a_oczekuj('o 09:11 M1 zakończony', _a_status(:A_AUTO::uuid, 1), 'zakonczony');
SELECT _a_oczekuj('koniec M1 zapisany jako 09:11',
  (SELECT zakonczony_at::text FROM turniej_mecze WHERE turniej_id = :A_AUTO::uuid AND numer = 1),
  ('2026-12-05 09:11+01'::timestamptz)::text);
SELECT _a_oczekuj('zegar M1 zatrzymany na 11:00',
  (SELECT zegar_sekundy::text FROM turniej_mecze WHERE turniej_id = :A_AUTO::uuid AND numer = 1), '660');

-- Przegapiony cały mecz (cron leżał): 09:40 — M2 od razu zakończony,
-- z czasem turnieju (12 min), a M3 bez rywala dalej czeka.
SELECT przestaw_mecze_automatyczne('2026-12-05 09:40:00+01');
SELECT _a_oczekuj('M2 przegapiony: zakończony', _a_status(:A_AUTO::uuid, 2), 'zakonczony');
SELECT _a_oczekuj('M2 koniec 09:27 (12 min z turnieju)',
  (SELECT zakonczony_at::text FROM turniej_mecze WHERE turniej_id = :A_AUTO::uuid AND numer = 2),
  ('2026-12-05 09:27+01'::timestamptz)::text);
SELECT _a_oczekuj('M3 bez rywala nietknięty', _a_status(:A_AUTO::uuid, 3), 'zaplanowany');
SELECT _a_oczekuj('turniej ręczny: nic nie ruszone',
  (SELECT count(*)::text FROM turniej_mecze WHERE turniej_id = :A_RECZ::uuid AND status <> 'zaplanowany'), '0');

-- Ręcznie wystartowany później: koniec liczony od faktycznego startu.
UPDATE turniej_mecze SET status = 'zaplanowany', rozpoczety_at = NULL, zakonczony_at = NULL
 WHERE turniej_id = :A_AUTO::uuid AND numer = 2;
UPDATE turniej_mecze SET status = 'trwa', rozpoczety_at = '2026-12-05 09:20+01'
 WHERE turniej_id = :A_AUTO::uuid AND numer = 2;
SELECT przestaw_mecze_automatyczne('2026-12-05 09:30:00+01');
SELECT _a_oczekuj('M2 wystartowany 09:20: o 09:30 jeszcze trwa', _a_status(:A_AUTO::uuid, 2), 'trwa');
SELECT przestaw_mecze_automatyczne('2026-12-05 09:32:00+01');
SELECT _a_oczekuj('M2 wystartowany 09:20: o 09:32 zakończony', _a_status(:A_AUTO::uuid, 2), 'zakonczony');

-- Czas fazy pucharowej z ustawień turnieju (221): finał bez własnego czasu
-- gra 15 min z `czas_meczu_puchar_min`, nie 12 z `czas_meczu_min`.
UPDATE turnieje SET czas_meczu_puchar_min = 15 WHERE id = :A_AUTO::uuid;
INSERT INTO turniej_mecze (turniej_id, numer, faza, druzyna_a_id, druzyna_b_id, zaplanowany_at, wynik_a, wynik_b)
SELECT :A_AUTO::uuid, 4, 'final', druzyna_a_id, druzyna_b_id, '2026-12-05 10:00+01', 1, 0
  FROM turniej_mecze WHERE turniej_id = :A_AUTO::uuid AND numer = 1;
SELECT przestaw_mecze_automatyczne('2026-12-05 10:12:30+01');
SELECT _a_oczekuj('finał o 10:12 dalej trwa (czas pucharu 15, nie 12)', _a_status(:A_AUTO::uuid, 4), 'trwa');
SELECT przestaw_mecze_automatyczne('2026-12-05 10:15:00+01');
SELECT _a_oczekuj('finał o 10:15 zakończony', _a_status(:A_AUTO::uuid, 4), 'zakonczony');
SELECT _a_oczekuj('zegar finału zatrzymany na 15:00',
  (SELECT zegar_sekundy::text FROM turniej_mecze WHERE turniej_id = :A_AUTO::uuid AND numer = 4), '900');
SELECT _a_oczekuj('czas_gry_meczu_min: własny czas meczu wygrywa z pucharem',
  czas_gry_meczu_min(11, 'final', 12, 15)::text, '11');
SELECT _a_oczekuj('czas_gry_meczu_min: grupa gra czasem turnieju',
  czas_gry_meczu_min(NULL, 'grupa', 12, 15)::text, '12');
SELECT _a_oczekuj('czas_gry_meczu_min: puchar bez ustawienia gra czasem turnieju',
  czas_gry_meczu_min(NULL, 'cwierc', 12, NULL)::text, '12');

-- Funkcja niedostępna z przeglądarki.
SELECT _a_oczekuj('anon nie może wołać automatu',
  has_function_privilege('anon', 'przestaw_mecze_automatyczne(timestamptz)', 'EXECUTE')::text, 'false');
SELECT _a_oczekuj('authenticated nie może wołać automatu',
  has_function_privilege('authenticated', 'przestaw_mecze_automatyczne(timestamptz)', 'EXECUTE')::text, 'false');

-- Sprzątanie
DELETE FROM turnieje WHERE id IN (:A_AUTO::uuid, :A_RECZ::uuid);
DELETE FROM auth.users WHERE id = :A_ORG::uuid;
DROP FUNCTION _a_status(uuid, int);
DROP FUNCTION _a_oczekuj(text, text, text);
