-- ============================================================================
-- 229_kody_druzyn_niejawne.sql: kod dołączenia do drużyny turniejowej
-- przestaje być czytelny dla każdego.
-- ----------------------------------------------------------------------------
-- DLACZEGO: `turniej_druzyny.kod_dolaczenia` miał od 145 grant SELECT dla
-- `anon` i `authenticated`. Kto odpytał bazę wprost, dostawał kody wszystkich
-- drużyn i mógł dopisać się do dowolnego składu. Migracja 225 dała w zamian
-- `kody_druzyn()` (dla prowadzących drużynę) i `druzyna_po_kodzie()` (dla
-- kogoś, kto kod już ma), a front przestał czytać kolumnę. Ten plik zabiera
-- grant dopiero teraz, bo zrobiony razem z 225 wywróciłby listę drużyn
-- każdemu, kto miał otwartą starszą wersję strony.
--
-- Tabela ma granty KOLUMNOWE (145), więc wystarczy zabrać tę jedną kolumnę.
-- Funkcje SECURITY DEFINER czytają ją dalej. Drugi przebieg nic nie psuje.
-- ============================================================================

REVOKE SELECT (kod_dolaczenia) ON turniej_druzyny FROM anon, authenticated;
