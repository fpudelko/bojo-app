-- 218: III Mikołajkowy Turniej Siatkówki MIX (Lipnica Wielka, 19.12.2026):
-- zasady setów na produkcji i wyczyszczone mecze próbne.
--
-- DLACZEGO: decyzja z 2026-12-06 (zawsze DWA sety do 15 z przewagą dwóch,
-- 1:1 to remis, 3/1/0 pkt) trafiła do skryptu `turniej_mikolajkowy_lipnica.sql`
-- tylko jako zakomentowany blok „POPRAWKA ZASAD” do puszczenia ręką. Nikt go
-- nie puścił: 2026-12-15 próba na produkcji pokazała sety do 25 i trzeci set
-- po 1:1 (konsola liczyła domyślne 3 sety do 25 z migracji 200). Turniej jest
-- następnego dnia po tej migracji, więc poprawka idzie automatem przy merge'u,
-- zamiast czekać na kliknięcie w SQL Editorze.
--
-- Mecze próbne: przy tej samej próbie zakończono mecz 1:1. Siatkówka liczy
-- wynik w kolumnie `sety`, bez zdarzeń, więc wystarczy ten sam UPDATE co
-- w `resetuj_mecz()` (193). Tylko PRZED dniem turnieju (czas polski): po
-- 19.12 wyniki są prawdziwe i ta migracja ich nie tknie, także przy
-- ponownym uruchomieniu albo odtwarzaniu bazy od zera.
--
-- Dotyka WYŁĄCZNIE tego turnieju (stały identyfikator ze skryptu). Gdy
-- turnieju nie ma (świeża baza), nic się nie dzieje. Daje się puścić drugi raz.

UPDATE turnieje SET
  liczba_setow      = 2,
  wszystkie_sety    = true,
  set_do_punktow    = 15,
  punkty_za_wygrana = 3,
  punkty_za_remis   = 1,
  regulamin = 'Mecz to zawsze dwa sety do 15 punktów z przewagą dwóch punktów, bez trzeciego seta. '
    || 'Punktacja: wygrana 2:0 to 3 punkty, remis 1:1 to 1 punkt, porażka 0:2 to 0 punktów. '
    || 'O kolejności przy równych punktach decyduje bilans setów, potem bilans małych punktów. '
    || 'Drużyny grają w składzie mieszanym.'
 WHERE id = md5('bojo-mikolajkowy-lipnica-2026')::uuid;

UPDATE turniej_mecze m SET
  status = 'zaplanowany', wynik_a = 0, wynik_b = 0, wynik_recznie = false,
  karne_a = NULL, karne_b = NULL, zwyciezca_id = NULL, walkower_dla = NULL,
  mvp_zawodnik_id = NULL, zakonczony_at = NULL, rozpoczety_at = NULL, sety = NULL,
  zegar_od = NULL, zegar_sekundy = 0, polowa = 1
 WHERE m.turniej_id = md5('bojo-mikolajkowy-lipnica-2026')::uuid
   AND m.status <> 'zaplanowany'
   AND (now() AT TIME ZONE 'Europe/Warsaw')::date < date '2026-12-19';
