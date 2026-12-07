-- 204: wpisowe bez podawania kwoty.
--
-- DLACZEGO (III Mikołajkowy Turniej MIX, Lipnica Wielka, 19.12.2026):
-- organizator pobiera wpisowe, ale nie chce podawać kwoty publicznie (plakat
-- jej nie zawiera). Do tej pory były dwa stany: `wpisowe_grosz > 0` (kwota
-- widoczna wszędzie) albo 0 („Bez wpisowego”), czyli nieprawda w drugą stronę.
--
-- `wpisowe_bez_kwoty = true`: wpisowe JEST (kapitan widzi opłacone/nieopłacone,
-- organizator odhacza, działa BLIK), a strona turnieju, podgląd linku, obrazek
-- i tekst udostępnienia mówią „wpisowe od drużyny” bez liczby. Reguły
-- wyświetlania: `frontend/src/lib/turniejWpisowe.ts`.
--
-- Samo ADD COLUMN IF NOT EXISTS: daje się puścić drugi raz.

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS wpisowe_bez_kwoty boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN turnieje.wpisowe_bez_kwoty IS
  'Wpisowe jest, ale kwota nie jest pokazywana publicznie (204).';
