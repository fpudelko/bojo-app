-- Testy modułu rezerwacji obiektów (migracje 226 i 228), uruchamiane przez
-- `scripts/baza-testowa.sh`. Pilnują dwóch rzeczy: że moduł widzi WYŁĄCZNIE
-- admin, i że jednego terminu nie da się zająć dwa razy. Całość w transakcji
-- wycofywanej na końcu.
\set ON_ERROR_STOP on
\o /dev/null
BEGIN;

CREATE FUNCTION pg_temp.rowne(opis text, jest text, ma_byc text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF jest IS DISTINCT FROM ma_byc THEN RAISE EXCEPTION '%: jest %, miało być %', opis, jest, ma_byc; END IF;
  RAISE NOTICE '  ✓ %', opis;
END $$;
CREATE FUNCTION pg_temp.pada(opis text, zapytanie text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE zapytanie;
  EXCEPTION WHEN OTHERS THEN RAISE NOTICE '  ✓ % (%)', opis, SQLSTATE; RETURN;
  END;
  RAISE EXCEPTION '%: przeszło, a miało zostać odbite', opis;
END $$;

SELECT id AS admin FROM auth.users WHERE email = 'test1@example.com' \gset
SELECT id AS gracz FROM auth.users WHERE email = 'test2@example.com' \gset
UPDATE profiles SET is_admin = (id = :'admin') WHERE id IN (:'admin', :'gracz');
SELECT id AS pole FROM fields ORDER BY id LIMIT 1 \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'admin', true);
SELECT uruchom_rezerwacje_obiektu(:'pole', '[{"nazwa":"Hala","czesci":2},{"nazwa":"Boisko 1"}]',
  '[{"dzien":4,"godz_od":"16:00","godz_do":"18:00","cena_grosze":16000},{"dzien":4,"godz_od":"18:00","godz_do":"24:00","cena_grosze":21000}]',
  true, true, false, false);
SELECT id AS hala FROM obiekt_boiska WHERE nazwa = 'Hala' \gset
SELECT id AS b1 FROM obiekt_boiska WHERE nazwa = 'Boisko 1' \gset

-- 2027-01-14 to czwartek.
SELECT pg_temp.rowne('cena przez granicę dwóch stawek', cena_terminu_obiektu(:'hala', '2027-01-14', '17:00', '18:30')::text, '26500');
SELECT pg_temp.rowne('koniec o północy', cena_terminu_obiektu(:'hala', '2027-01-14', '23:00', '24:00')::text, '21000');
SELECT pg_temp.rowne('poza godzinami nie ma ceny', cena_terminu_obiektu(:'hala', '2027-01-14', '15:30', '16:30')::text, NULL);
SELECT pg_temp.rowne('rezerwacja z telefonu bez konta',
  dodaj_rezerwacje_obiektu(:'b1', '2027-01-14', '20:00', '21:00', 'Pan Tomek', p_telefon => '600555014')->>'dodane', '1');
SELECT pg_temp.rowne('cenę liczy baza', (SELECT cena_grosze::text FROM obiekt_rezerwacje WHERE nazwa = 'Pan Tomek'), '21000');
SELECT pg_temp.rowne('zajęty termin wraca jako lista dat',
  dodaj_rezerwacje_obiektu(:'b1', '2027-01-14', '20:30', '21:30', 'Drugi')->'zajete'->>0, '2027-01-14');
SELECT pg_temp.pada('zajętego terminu nie wstawi się wprost', format(
  'INSERT INTO obiekt_rezerwacje (boisko_id, data, godz_od, godz_do, nazwa) VALUES (%L, ''2027-01-14'', ''20:30'', ''21:30'', ''Wprost'')', :'b1'));
SELECT pg_temp.rowne('termin na styk przechodzi',
  dodaj_rezerwacje_obiektu(:'b1', '2027-01-14', '21:00', '22:00', 'Na styk')->>'dodane', '1');

SELECT pg_temp.rowne('połowa hali', dodaj_rezerwacje_obiektu(:'hala', '2027-01-14', '18:00', '19:00', 'A', p_czesc => 1::smallint)->>'dodane', '1');
SELECT pg_temp.rowne('połowa kosztuje połowę', (SELECT cena_grosze::text FROM obiekt_rezerwacje WHERE nazwa = 'A'), '10500');
SELECT pg_temp.rowne('druga połowa w tym samym czasie', dodaj_rezerwacje_obiektu(:'hala', '2027-01-14', '18:00', '19:00', 'B', p_czesc => 2::smallint)->>'dodane', '1');
SELECT pg_temp.rowne('całej hali już nie', dodaj_rezerwacje_obiektu(:'hala', '2027-01-14', '18:00', '19:00', 'Cała')->>'dodane', '0');
SELECT pg_temp.pada('część, której nie ma', format('SELECT dodaj_rezerwacje_obiektu(%L, ''2027-01-14'', ''10:00'', ''11:00'', ''X'', p_czesc => 2::smallint)', :'b1'));

SELECT pg_temp.rowne('seria z zajętym terminem nie dodaje nic',
  dodaj_rezerwacje_obiektu(:'b1', '2027-01-07', '20:00', '21:00', 'Oldboje', p_co_ile_dni => 7, p_do_dnia => '2027-01-28')->>'dodane', '0');
SELECT pg_temp.rowne('seria z pominięciem dodaje resztę',
  dodaj_rezerwacje_obiektu(:'b1', '2027-01-07', '20:00', '21:00', 'Oldboje', p_co_ile_dni => 7, p_do_dnia => '2027-01-28', p_pomin_zajete => true)->>'dodane', '3');
SELECT pg_temp.pada('seria dłuższa niż rok', format('SELECT dodaj_rezerwacje_obiektu(%L, ''2027-01-01'', ''10:00'', ''11:00'', ''X'', p_co_ile_dni => 7, p_do_dnia => ''2029-01-01'')', :'b1'));
UPDATE obiekt_rezerwacje SET status = 'odwolana' WHERE nazwa = 'Pan Tomek';
SELECT pg_temp.rowne('odwołanie zwalnia termin', dodaj_rezerwacje_obiektu(:'b1', '2027-01-14', '20:00', '21:00', 'Nowy')->>'dodane', '1');
SELECT pg_temp.pada('auto-potwierdzanie wymaga konta', 'UPDATE obiekt_ustawienia SET auto_potwierdzanie = true');

-- Prośby o termin (228). Daty liczone od dziś, bo funkcja odrzuca przeszłość;
-- `czw` to najbliższy czwartek za co najmniej tydzień.
-- Stałe terminy ze stycznia 2027 zwalniamy: od 2026-12-25 `czw` wypada w te same
-- czwartki co seria „Oldboje” i test padał od samego kalendarza.
UPDATE obiekt_rezerwacje SET status = 'odwolana';
SELECT (d + ((4 - extract(isodow FROM d)::int + 7) % 7))::text AS czw
  FROM (SELECT (now() AT TIME ZONE 'Europe/Warsaw')::date + 7 AS d) x \gset
SELECT pg_temp.rowne('prośba czeka na decyzję', popros_o_termin(:'b1', :'czw', '17:30', '19:00', 'Ola', p_telefon => '600100200', p_email => 'Ola@Example.com')->>'status', 'prosba');
SELECT pg_temp.rowne('cenę prośby liczy baza', (SELECT cena_grosze::text FROM obiekt_rezerwacje WHERE nazwa = 'Ola'), '29000');
SELECT pg_temp.rowne('prośba ma termin ważności', (SELECT (wazna_do BETWEEN now() + interval '47 hours' AND now() + interval '49 hours')::text FROM obiekt_rezerwacje WHERE nazwa = 'Ola'), 'true');
SELECT pg_temp.rowne('widać zajęte bez danych osoby', (SELECT (g->'zajete' @> jsonb_build_array(jsonb_build_object('data', :'czw', 'godz_od', '17:30:00')) AND g::text NOT ILIKE '%600100200%' AND g::text NOT ILIKE '%ola@%')::text FROM wolne_terminy_obiektu(:'pole') g), 'true');
SELECT pg_temp.pada('zajętego terminu nie da się poprosić', format('SELECT popros_o_termin(%L, %L, ''18:00'', ''19:00'', ''X'', p_telefon => ''1'', p_email => ''a@b.pl'')', :'b1', :'czw'));
SELECT pg_temp.pada('bez wymaganego telefonu', format('SELECT popros_o_termin(%L, %L, ''20:00'', ''21:00'', ''X'', p_email => ''a@b.pl'')', :'b1', :'czw'));
SELECT pg_temp.pada('bez wymaganego e-maila', format('SELECT popros_o_termin(%L, %L, ''20:00'', ''21:00'', ''X'', p_telefon => ''1'')', :'b1', :'czw'));
SELECT pg_temp.pada('poza godzinami otwarcia', format('SELECT popros_o_termin(%L, %L, ''14:00'', ''15:00'', ''X'', p_telefon => ''1'', p_email => ''a@b.pl'')', :'b1', :'czw'));
SELECT pg_temp.pada('termin z przeszłości', format('SELECT popros_o_termin(%L, %L::date - 14, ''20:00'', ''21:00'', ''X'', p_telefon => ''1'', p_email => ''a@b.pl'')', :'b1', :'czw'));
SELECT pg_temp.pada('ponad 60 dni naprzód', format('SELECT popros_o_termin(%L, %L::date + 70, ''20:00'', ''21:00'', ''X'', p_telefon => ''1'', p_email => ''a@b.pl'')', :'b1', :'czw'));
SELECT pg_temp.rowne('połowa hali na prośbę za połowę', popros_o_termin(:'hala', :'czw', '20:00', '21:00', 'Pół', 2::smallint, '600100201', 'b@b.pl')->>'cena_grosze', '10500');
SELECT pg_temp.rowne('trzecia prośba przechodzi', popros_o_termin(:'b1', :'czw', '20:00', '21:00', 'Trzecia', p_telefon => '3', p_email => 'c@b.pl')->>'status', 'prosba');
SELECT pg_temp.pada('czwarta już nie', format('SELECT popros_o_termin(%L, %L, ''21:00'', ''22:00'', ''X'', p_telefon => ''4'', p_email => ''d@b.pl'')', :'b1', :'czw'));
UPDATE obiekt_rezerwacje SET wazna_do = now() - interval '1 minute' WHERE nazwa = 'Ola';
SELECT pg_temp.rowne('wygasła prośba oddaje termin', popros_o_termin(:'b1', :'czw', '18:00', '19:00', 'Następna', p_telefon => '5', p_email => 'e@b.pl')->>'status', 'prosba');
SELECT pg_temp.rowne('a sama jest zamknięta', (SELECT status FROM obiekt_rezerwacje WHERE nazwa = 'Ola'), 'odmowiona');
UPDATE obiekt_rezerwacje SET status = 'potwierdzona' WHERE nazwa IN ('Następna', 'Pół', 'Trzecia');
UPDATE obiekt_ustawienia SET wymaga_konta = true, auto_potwierdzanie = true;
SELECT pg_temp.rowne('potwierdzanie od razu', popros_o_termin(:'b1', :'czw', '21:00', '22:00', 'Auto', p_telefon => '6', p_email => 'f@b.pl')->>'status', 'potwierdzona');

SELECT set_config('request.jwt.claim.sub', :'gracz', true);
SELECT pg_temp.rowne('gracz nie widzi niczego', (SELECT
  (SELECT count(*) FROM obiekt_ustawienia) + (SELECT count(*) FROM obiekt_boiska)
  + (SELECT count(*) FROM obiekt_cennik) + (SELECT count(*) FROM obiekt_rezerwacje))::text, '0');
SELECT set_config('request.jwt.claim.sub', :'gracz', true);
SELECT pg_temp.rowne('gracz nie widzi terminów', wolne_terminy_obiektu(:'pole')::text, NULL);
SELECT pg_temp.pada('gracz nie poprosi o termin', format('SELECT popros_o_termin(%L, %L, ''22:00'', ''23:00'', ''X'', p_telefon => ''1'', p_email => ''a@b.pl'')', :'b1', :'czw'));
SELECT pg_temp.pada('gracz nie wygasi cudzych próśb', 'SELECT wygas_prosby_obiektow()');
SELECT pg_temp.pada('gracz nie dodaje rezerwacji funkcją', format('SELECT dodaj_rezerwacje_obiektu(%L, ''2027-01-15'', ''20:00'', ''21:00'', ''X'')', :'b1'));
SELECT pg_temp.pada('ani wprost', format('INSERT INTO obiekt_rezerwacje (boisko_id, data, godz_od, godz_do, nazwa) VALUES (%L, ''2027-01-15'', ''20:00'', ''21:00'', ''X'')', :'b1'));
SELECT pg_temp.pada('ani nie włącza modułu', format('INSERT INTO obiekt_ustawienia (field_id) SELECT id FROM fields WHERE id <> %L LIMIT 1', :'pole'));
SELECT pg_temp.pada('stary moduł: gracz nie potwierdzi sobie rezerwacji za 0 zł', format(
  'INSERT INTO bookings (field_id, user_id, user_name, date, start_time, end_time, price_grosz, status) VALUES (%L, %L, ''X'', ''2027-01-14'', ''20:00'', ''21:00'', 0, ''confirmed'')', :'pole', :'gracz'));

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT pg_temp.pada('niezalogowany nie czyta rezerwacji', 'SELECT * FROM obiekt_rezerwacje');
SELECT pg_temp.pada('ani wolnych terminów', format('SELECT wolne_terminy_obiektu(%L)', :'pole'));
SELECT pg_temp.pada('niezalogowany nie czyta cennika', 'SELECT * FROM obiekt_cennik');

ROLLBACK;
