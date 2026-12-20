-- ============================================================================
-- 220_turniej_konczy_sie_z_ostatnim_meczem.sql — turniej kończy się sam, gdy
-- rozegrany zostaje ostatni mecz.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Turniej w Lipnicy (19.12.2026): po ostatnim meczu strona turnieju
-- mówiła „Zakończony” z podium, a lista `/turnieje` dzień później dalej „Trwa”
-- i trzymała go na górze „Nadchodzących”. Strona liczy stan z terminarza
-- (`stanTurnieju()`: komplet rozegranych = koniec), pasek „Moje mecze” też
-- (212), a lista czyta samą kolumnę `turnieje.status`, bo meczów nie pobiera.
-- Kolumnę przestawiał wyłącznie „Zakończ turniej” w panelu, o którym po
-- ostatnim gwizdku nikt nie pamięta, tak jak przed 190 nikt nie pamiętał
-- o „Rozpocznij turniej”.
--
-- Lustro 190: tam pierwszy mecz zaczyna turniej, tu ostatni go kończy.
-- Wyzwalacz, nie kod w przeglądarce: ostatni wynik zwykle wpisuje prowadzący
-- mecze (185), który nie ma prawa zmieniać wiersza turnieju.
--
-- TA SAMA REGUŁA CO `stanTurnieju()` (lib/turniejEtykiety.ts):
--   • rozegrany = 'zakonczony' albo 'walkower' (odwołany NIE jest rozegrany),
--   • „grupy → puchar” bez żadnego meczu fazy pucharowej NIE jest skończony:
--     to moment po grupach, przed drabinką (`maDrabinke()`).
-- Tylko w przód: poprawa wyniku po końcu nie otwiera turnieju z powrotem.
--
-- Na końcu jednorazowe wyrównanie turniejów, które już dziś mają komplet
-- wyników, a kolumna mówi 'trwa' (Lipnica i każdy wcześniejszy). Daje się
-- puścić drugi raz. Same dokładające zmiany + UPDATE statusu, automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION turniej_rozegrany_w_komplecie(p_turniej uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM turniej_mecze m WHERE m.turniej_id = p_turniej)
     AND NOT EXISTS (SELECT 1 FROM turniej_mecze m
                      WHERE m.turniej_id = p_turniej
                        AND m.status NOT IN ('zakonczony', 'walkower'))
     AND NOT EXISTS (SELECT 1 FROM turnieje t
                      WHERE t.id = p_turniej
                        AND t.format = 'grupy_puchar'
                        AND NOT EXISTS (SELECT 1 FROM turniej_mecze m
                                         WHERE m.turniej_id = p_turniej
                                           AND m.faza NOT IN ('grupa', 'liga')));
$$;

REVOKE ALL ON FUNCTION turniej_rozegrany_w_komplecie(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION turniej_konczy_sie_z_meczem()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- 'zapisy'/'zamkniete_zapisy' też: turniej z jednym meczem kończy się tym
  -- samym zapisem, który (wyzwalaczem 190) go zaczyna, a kolejność
  -- wyzwalaczy idzie po nazwie.
  UPDATE turnieje t SET status = 'zakonczony'
   WHERE t.id = NEW.turniej_id
     AND t.status IN ('zapisy', 'zamkniete_zapisy', 'trwa')
     AND turniej_rozegrany_w_komplecie(t.id);
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION turniej_konczy_sie_z_meczem() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_turniej_konczy_sie_z_meczem ON turniej_mecze;
CREATE TRIGGER trg_turniej_konczy_sie_z_meczem
  AFTER UPDATE OF status ON turniej_mecze
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('zakonczony', 'walkower'))
  EXECUTE FUNCTION turniej_konczy_sie_z_meczem();

-- Wyrównanie: turnieje z kompletem wyników, które kolumna trzyma w 'trwa'.
UPDATE turnieje t SET status = 'zakonczony'
 WHERE t.status = 'trwa'
   AND turniej_rozegrany_w_komplecie(t.id);
