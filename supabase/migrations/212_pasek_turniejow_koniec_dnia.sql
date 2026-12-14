-- ============================================================================
-- 212_pasek_turniejow_koniec_dnia.sql — rozegrany turniej nie „trwa” w nieskończoność.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Zgłoszenie właściciela (2026-12-14, XIV Mikołajkowy Turniej):
-- karta „Trwa turniej · Dziś · na żywo” na „Moje mecze” wisiała nad turniejem,
-- którego strona pokazywała już „Zakończony”. `pasek_turniejow()` (199) brał
-- wyłącznie kolumnę `turnieje.status`, a ta zostaje 'trwa', dopóki organizator
-- nie kliknie końca turnieju. Strona turnieju (`stanTurnieju()`) liczy koniec
-- z meczów: komplet rozegrany = koniec. Bez tej poprawki karta wisiałaby też
-- przez kolejne dni.
--
-- Decyzja właściciela: rozegrany turniej zostaje na karcie DO KOŃCA DNIA,
-- w którym padł ostatni wynik (ludzie wracają sprawdzić wyniki), a następnego
-- dnia znika. Dotyczy to też turnieju zamkniętego przez organizatora.
-- Na karcie wychodzi wtedy jako 'zakonczony', a nie „na żywo”.
--
-- Sygnatura bez zmian (CREATE OR REPLACE), sama dokładająca zmiana, automatem.
-- Idempotentna.
-- ============================================================================

CREATE OR REPLACE FUNCTION pasek_turniejow()
RETURNS TABLE (
  turniej_id            uuid,
  nazwa                 text,
  miasto                text,
  status                text,
  data_startu           date,
  godzina_startu        time,
  moja_druzyna_id       uuid,
  moja_druzyna_nazwa    text,
  na_zywo               text,
  nastepny_at           timestamptz,
  nastepny_boisko       text,
  nastepny_rywal        text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH dzis AS (SELECT (now() AT TIME ZONE 'Europe/Warsaw')::date AS d),
  stan AS (
    -- Ta sama reguła końca co `stanTurnieju()` w `lib/turniejEtykiety.ts`:
    -- komplet rozegrany = koniec, chyba że „grupy → puchar” czeka jeszcze
    -- na drabinkę. Chwila końca: ostatni rozstrzygnięty mecz (walkower nie
    -- zawsze ma `zakonczony_at`, więc wtedy jego planowana godzina).
    SELECT t.*,
           (t.status = 'zakonczony'
             OR (EXISTS (SELECT 1 FROM turniej_mecze mm WHERE mm.turniej_id = t.id)
                 AND NOT EXISTS (SELECT 1 FROM turniej_mecze mm
                                  WHERE mm.turniej_id = t.id
                                    AND mm.status NOT IN ('zakonczony', 'walkower'))
                 AND NOT (t.format = 'grupy_puchar'
                          AND NOT EXISTS (SELECT 1 FROM turniej_mecze mm
                                           WHERE mm.turniej_id = t.id
                                             AND mm.faza NOT IN ('grupa', 'liga')))))
             AS rozstrzygniety,
           coalesce(
             (SELECT (max(coalesce(mm.zakonczony_at, mm.zaplanowany_at)) AT TIME ZONE 'Europe/Warsaw')::date
                FROM turniej_mecze mm
               WHERE mm.turniej_id = t.id AND mm.status IN ('zakonczony', 'walkower')),
             t.data_konca, t.data_startu) AS dzien_konca
      FROM turnieje t
     WHERE t.status IN ('trwa', 'zakonczony', 'zapisy', 'zamkniete_zapisy')
  ),
  kandydaci AS (
    SELECT s.*
      FROM stan s, dzis
     WHERE (s.status = 'trwa' AND NOT s.rozstrzygniety)
        -- Rozegrany (albo zamknięty przez organizatora) zostaje do końca
        -- dnia, w którym padł ostatni wynik: ludzie wracają sprawdzić tabelę
        -- i podium. Następnego dnia znika (prośba właściciela 2026-12-14).
        OR (s.status IN ('trwa', 'zakonczony') AND s.rozstrzygniety AND s.dzien_konca >= dzis.d)
        OR (s.status IN ('zapisy', 'zamkniete_zapisy') AND s.data_startu = dzis.d)
  ),
  moje AS (
    SELECT z.turniej_id, d.id AS druzyna_id, d.nazwa
      FROM turniej_zawodnicy z
      JOIN turniej_druzyny d ON d.id = z.druzyna_id
     WHERE z.user_id = auth.uid()
       AND auth.uid() IS NOT NULL
       AND d.status NOT IN ('odrzucona', 'wycofana')
  )
  SELECT k.id, k.nazwa, k.miasto,
         -- Rozegrany turniej wychodzi jako 'zakonczony', nawet gdy kolumna
         -- jeszcze mówi 'trwa': karta nie może pisać „na żywo” nad turniejem,
         -- którego strona ogłasza koniec.
         CASE WHEN k.rozstrzygniety THEN 'zakonczony' ELSE k.status END,
         k.data_startu, k.godzina_startu,
         m.druzyna_id, m.nazwa,
         -- Mecz w toku: pierwszy rozpoczęty, w zapisie „A 2:1 B”.
         (SELECT da.nazwa || ' ' || coalesce(mm.wynik_a, 0) || ':' || coalesce(mm.wynik_b, 0) || ' ' || db.nazwa
            FROM turniej_mecze mm
            JOIN turniej_druzyny da ON da.id = mm.druzyna_a_id
            JOIN turniej_druzyny db ON db.id = mm.druzyna_b_id
           WHERE mm.turniej_id = k.id AND mm.status = 'trwa'
           ORDER BY mm.rozpoczety_at NULLS LAST, mm.numer
           LIMIT 1),
         n.zaplanowany_at, n.boisko, n.rywal
    FROM kandydaci k
    LEFT JOIN moje m ON m.turniej_id = k.id
    LEFT JOIN LATERAL (
      SELECT mm.zaplanowany_at,
             a.nazwa AS boisko,
             r.nazwa AS rywal
        FROM turniej_mecze mm
        LEFT JOIN turniej_areny a ON a.id = mm.arena_id
        LEFT JOIN turniej_druzyny r
               ON r.id = CASE WHEN mm.druzyna_a_id = m.druzyna_id THEN mm.druzyna_b_id ELSE mm.druzyna_a_id END
       WHERE m.druzyna_id IS NOT NULL
         AND mm.turniej_id = k.id
         AND m.druzyna_id IN (mm.druzyna_a_id, mm.druzyna_b_id)
         AND mm.status IN ('zaplanowany', 'trwa')
       ORDER BY (mm.status = 'trwa') DESC, mm.zaplanowany_at NULLS LAST, mm.numer
       LIMIT 1
    ) n ON true
   -- Turniej próbny (`[TURNIEJ-TEST]` w opisie, 173) to kopia do ćwiczeń:
   -- obcym go nie pokazujemy (ta sama reguła co `czyTurniejProbny()`),
   -- grającemu w nim tak, bo właśnie na nim ćwiczy.
   WHERE (k.widocznosc = 'publiczny' AND coalesce(k.opis, '') NOT LIKE '[TURNIEJ-TEST]%')
      OR m.druzyna_id IS NOT NULL
   -- Mój turniej pierwszy, potem trwające przed dzisiejszymi, a wśród
   -- trwających ten, który trwa najdłużej (najwcześniejszy start).
   ORDER BY (m.druzyna_id IS NOT NULL) DESC, (k.status = 'trwa' AND NOT k.rozstrzygniety) DESC,
            k.rozstrzygniety,
            k.data_startu, k.godzina_startu NULLS LAST, k.created_at;
$$;

REVOKE ALL ON FUNCTION pasek_turniejow() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pasek_turniejow() TO anon, authenticated;
