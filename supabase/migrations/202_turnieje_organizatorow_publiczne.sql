-- ============================================================================
-- 202_turnieje_organizatorow_publiczne.sql — turnieje prowadzone przez Bojo
-- przestają być „Tylko z linku”.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Decyzja właściciela z 2026-12-04: „wszystkie turnieje publiczne,
-- ewentualnie do zmiany w ustawieniach na prywatny”. Nowe turnieje są
-- publiczne od początku (domyślna `widocznosc` od `145`, kreator też
-- zaczyna od „Publiczny”), ale kilka turniejów założonych ręcznie przed
-- pierwszym prawdziwym turniejem stało na „Tylko z linku”, więc na
-- /turnieje było widać jeden turniej zamiast kilku.
--
-- CZEGO NIE RUSZA, świadomie:
--   * turniejów innych osób: ich organizator sam wybrał widoczność, a lista
--     publiczna to nie miejsce na cudzy turniej „tylko z linku”. Dlatego
--     wyłącznie konta właściciela i Jana, które prowadzą turnieje Bojo;
--   * prób z „Przetestuj” (`[TURNIEJ-TEST]`, `173`) i turniejów z seeda
--     `[TPT]`: to kopie do klikania, nie wydarzenia;
--   * szkiców i odwołanych: i tak nie stoją na liście.
-- Organizator przełączy turniej z powrotem w Ustawienia → Ogólne → Widoczność.
--
-- Zwykły UPDATE, daje się puścić drugi raz (drugi przebieg nic nie zmienia).
-- ============================================================================

UPDATE turnieje t
   SET widocznosc = 'publiczny'
  FROM auth.users u
 WHERE u.id = t.organizator_id
   AND lower(u.email) IN ('franekks@gmail.com', 'j4n.brz0@gmail.com')
   AND t.widocznosc = 'na_link'
   AND t.status NOT IN ('szkic', 'odwolany')
   AND coalesce(t.opis, '') NOT LIKE '[TURNIEJ-TEST]%'
   AND coalesce(t.opis, '') NOT LIKE '[TPT]%';
