-- Testy powiadomienia „Nowe osoby w składzie” (migracja `222`), uruchamiane
-- przez `scripts/baza-testowa.sh`, a więc też w CI.
--
-- Pilnuje trzech rzeczy, o które chodziło w decyzji: pierwszy zapis daje
-- jeden wpis pod dzwonkiem, kolejne przed przeczytaniem go AKTUALIZUJĄ
-- (zamiast dokładać), a zapis domykający skład zostawia głos `komplet_skladu`.
--
-- Całość w transakcji wycofanej na końcu.

\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  u uuid[] := ARRAY(SELECT id FROM auth.users ORDER BY created_at LIMIT 6);
  e uuid;
  n int;
  t text;
  b text;
BEGIN
  INSERT INTO events (organizer_id, organizer_name, sport, field_name, event_date, event_time,
                      max_players, visibility, title, status)
  VALUES (u[1], 'Ola', 'piłka nożna', 'Orlik Testowy', CURRENT_DATE + 3, '18:00',
          4, 'private', 'Test nowych w składzie', 'active')
  RETURNING id INTO e;

  -- Organizator zapisuje sam siebie: cisza.
  INSERT INTO event_participants (event_id, user_id, name) VALUES (e, u[1], 'Ola');
  SELECT count(*) INTO n FROM notifications WHERE event_id = e AND type = 'nowy_w_skladzie';
  IF n <> 0 THEN RAISE EXCEPTION 'Własny zapis organizatora dał powiadomienie (%)', n; END IF;

  -- Pierwsza osoba: jeden wpis.
  INSERT INTO event_participants (event_id, user_id, name) VALUES (e, u[2], 'Grzegorz');
  SELECT count(*), max(title), max(body) INTO n, t, b
    FROM notifications WHERE event_id = e AND type = 'nowy_w_skladzie' AND user_id = u[1];
  IF n <> 1 OR t <> 'Nowa osoba w składzie' OR b NOT LIKE 'Grzegorz dołącza%brakuje 2.' THEN
    RAISE EXCEPTION 'Pierwszy zapis: % wpisów, tytuł %, treść %', n, t, b;
  END IF;

  -- Rezerwa: cisza.
  INSERT INTO event_participants (event_id, user_id, name, is_reserve) VALUES (e, u[5], 'Rezerwowy', true);

  -- Druga osoba przed przeczytaniem: ten sam wpis, licznik 2.
  INSERT INTO event_participants (event_id, user_id, name) VALUES (e, u[3], 'Grażyna');
  SELECT count(*), max(title), max(ile_zbiorczo) INTO n, t, b
    FROM notifications WHERE event_id = e AND type = 'nowy_w_skladzie';
  IF n <> 1 OR t <> '2 nowe osoby w składzie' THEN
    RAISE EXCEPTION 'Drugi zapis nie zebrał się w jeden wpis: % wpisów, tytuł %', n, t;
  END IF;

  -- Czwarta osoba domyka skład (4 z 4): tylko „Masz komplet”.
  INSERT INTO event_participants (event_id, user_id, name) VALUES (e, u[4], 'Czwarty');
  SELECT max(title) INTO t FROM notifications WHERE event_id = e AND type = 'nowy_w_skladzie';
  IF t <> '2 nowe osoby w składzie' THEN
    RAISE EXCEPTION 'Zapis domykający skład zmienił wpis o nowych osobach: %', t;
  END IF;
  SELECT count(*) INTO n FROM notifications WHERE event_id = e AND type = 'komplet_skladu';
  IF n <> 1 THEN RAISE EXCEPTION 'Brak „Masz komplet” po domknięciu składu (%)', n; END IF;

  -- Po przeczytaniu kolejna osoba zaczyna nowy wpis.
  UPDATE notifications SET read_at = now() WHERE event_id = e AND type = 'nowy_w_skladzie';
  DELETE FROM event_participants WHERE event_id = e AND user_id = u[4];
  INSERT INTO event_participants (event_id, user_id, name) VALUES (e, u[6], 'Szósty');
  -- Ten zapis znów domyka skład, więc nowego wpisu ma nie być; zwolnijmy dwa miejsca.
  DELETE FROM event_participants WHERE event_id = e AND user_id IN (u[6], u[3]);
  INSERT INTO event_participants (event_id, user_id, name) VALUES (e, u[3], 'Grażyna');
  SELECT count(*) INTO n FROM notifications
   WHERE event_id = e AND type = 'nowy_w_skladzie' AND read_at IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'Po przeczytaniu nowy zapis nie dał nowego wpisu (%)', n; END IF;

  RAISE NOTICE '✓ Nowe osoby w składzie: jeden wpis, zbieranie, komplet osobno, nowy wpis po przeczytaniu.';
END;
$$;

ROLLBACK;
