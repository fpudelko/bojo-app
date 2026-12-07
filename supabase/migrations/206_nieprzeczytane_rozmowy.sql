-- ============================================================================
-- 206_nieprzeczytane_rozmowy.sql — plakietka „Rozmowy" liczona w bazie.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Plakietka z liczbą nieprzeczytanych na dolnym pasku
-- (`BottomNav.tsx`) liczyła się z PEŁNEJ listy rozmów: każda wiadomość z każdego
-- nadchodzącego meczu, z każdej tablicy ekipy i z każdej rozmowy prywatnej,
-- razem z treścią, szła do telefonu przy przejściach między ekranami, tylko po
-- to, żeby na końcu wyszła jedna liczba. Rośnie to z historią rozmów, a nie
-- z tym, co plakietka pokazuje (przegląd wydajności 2026-12-07).
--
-- Funkcja zwraca WYŁĄCZNIE rozmowy z nieprzeczytanymi: typ, id, tytuł, ile
-- i chwilę ostatniej wiadomości (do kolejności dymków). Bez treści.
--
-- TA SAMA SEMANTYKA co `lib/rozmowy.ts` (lista na `/rozmowy` dalej idzie starą
-- drogą, a plakietka nie ma prawa pokazać czego innego niż lista):
--   * własne wiadomości nigdy nie są nieprzeczytane,
--   * brak znacznika „widziano" = nieprzeczytane wszystkie cudze,
--   * znacznik porównany z dokładnością do MILISEKUND (`date_trunc`), bo tak
--     porównuje JavaScript, a `created_at` ma mikrosekundy,
--   * mecze: nadchodzące (od dziś w UTC, jak `toISOString()` w kliencie), nie
--     odwołane, w których gram/czekam na rezerwie (nie „czeka na akceptację",
--     nie „może") albo które organizuję (`getMyActiveEventIds()`),
--   * ekipy: moje członkostwa; rozmowy prywatne: pary, w których jestem.
--
-- ZNACZNIKI ZOSTAJĄ W PRZEGLĄDARCE (`localStorage`). Klient przesyła je jako
-- jsonb pod TYMI SAMYMI kluczami (`bojo:rozmowa-widziano:<id>`,
-- `bojo:tablica-widziano:<id>`, `bojo:rozmowa-widziano:dm:<low>:<high>`), więc
-- schemat kluczy ma jedną definicję po stronie klienta, a funkcja tylko po nich
-- sięga. Wartości są wcześniej znormalizowane do ISO (`znacznikiWidziano()`).
--
-- SECURITY INVOKER: czyta z prawami wołającego, więc RLS na `event_comments`,
-- `group_posts` i `dm_messages` obowiązuje dokładnie jak przy zwykłym SELECT.
-- Funkcja nie otwiera niczego, czego wołający nie przeczyta wprost; anonim
-- (`auth.uid()` puste) dostaje pustą odpowiedź.
--
-- Same dokładające zmiany: idzie automatem i daje się puścić drugi raz.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.nieprzeczytane_rozmowy(widziano jsonb DEFAULT '{}'::jsonb)
RETURNS TABLE (typ text, id uuid, tytul text, ile integer, najnowsza timestamptz)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH ja AS (
    SELECT auth.uid() AS uid
  ),
  moje_mecze AS (
    SELECT e.id,
           coalesce(nullif(btrim(e.title), ''), coalesce(e.sport, 'Mecz') || ' · ' || e.event_date::text) AS tytul
      FROM events e, ja
     WHERE ja.uid IS NOT NULL
       AND e.status <> 'cancelled'
       AND e.event_date >= (now() AT TIME ZONE 'UTC')::date
       AND (
         e.organizer_id = ja.uid
         OR EXISTS (
           SELECT 1 FROM event_participants p
            WHERE p.event_id = e.id
              AND p.user_id = ja.uid
              AND p.pending_approval IS NOT TRUE
              AND p.rsvp IS DISTINCT FROM 'maybe'
         )
       )
  ),
  mecze AS (
    SELECT 'mecz'::text AS typ, m.id, m.tytul,
           count(*) FILTER (
             WHERE c.user_id IS DISTINCT FROM ja.uid
               AND (x.w IS NULL OR date_trunc('milliseconds', c.created_at) > x.w)
           )::int AS ile,
           max(c.created_at) AS najnowsza
      FROM moje_mecze m
      JOIN event_comments c ON c.event_id = m.id AND c.deleted_at IS NULL
     CROSS JOIN ja
     CROSS JOIN LATERAL (
       SELECT (widziano ->> ('bojo:rozmowa-widziano:' || m.id::text))::timestamptz AS w
     ) x
     GROUP BY m.id, m.tytul
  ),
  ekipy AS (
    SELECT 'grupa'::text AS typ, g.id, g.name AS tytul,
           count(*) FILTER (
             WHERE gp.user_id IS DISTINCT FROM ja.uid
               AND (x.w IS NULL OR date_trunc('milliseconds', gp.created_at) > x.w)
           )::int AS ile,
           max(gp.created_at) AS najnowsza
      FROM ja
      JOIN group_members gm ON gm.user_id = ja.uid
      JOIN groups g ON g.id = gm.group_id
      JOIN group_posts gp ON gp.group_id = g.id AND gp.deleted_at IS NULL
     CROSS JOIN LATERAL (
       SELECT (widziano ->> ('bojo:tablica-widziano:' || g.id::text))::timestamptz AS w
     ) x
     GROUP BY g.id, g.name
  ),
  dm AS (
    SELECT d.low_user_id, d.high_user_id,
           CASE WHEN d.low_user_id = ja.uid THEN d.high_user_id ELSE d.low_user_id END AS drugi,
           d.sender_id, d.sender_name, d.created_at
      FROM ja
      JOIN dm_messages d ON (d.low_user_id = ja.uid OR d.high_user_id = ja.uid)
     WHERE d.deleted_at IS NULL
  ),
  prywatne AS (
    SELECT 'dm'::text AS typ, dm.drugi AS id,
           -- Nazwa z profilu, nie z `sender_name` (zapisana w chwili wysyłki);
           -- bez profilu: imię z ostatniej wiadomości — jak `wszystkieRozmowyDm()`.
           CASE WHEN pr.id IS NOT NULL THEN coalesce(pr.display_name, 'Gracz')
                ELSE coalesce((array_agg(dm.sender_name ORDER BY dm.created_at DESC))[1], 'Gracz')
           END AS tytul,
           count(*) FILTER (
             WHERE dm.sender_id IS DISTINCT FROM ja.uid
               AND (x.w IS NULL OR date_trunc('milliseconds', dm.created_at) > x.w)
           )::int AS ile,
           max(dm.created_at) AS najnowsza
      FROM dm
     CROSS JOIN ja
      LEFT JOIN profiles pr ON pr.id = dm.drugi
     CROSS JOIN LATERAL (
       SELECT (widziano ->> ('bojo:rozmowa-widziano:dm:' || dm.low_user_id::text || ':' || dm.high_user_id::text))::timestamptz AS w
     ) x
     GROUP BY dm.drugi, pr.id, pr.display_name
  )
  SELECT r.typ, r.id, r.tytul, r.ile, r.najnowsza
    FROM (
      SELECT * FROM mecze
      UNION ALL SELECT * FROM ekipy
      UNION ALL SELECT * FROM prywatne
    ) r
   WHERE r.ile > 0
   ORDER BY r.najnowsza DESC;
$$;

COMMENT ON FUNCTION public.nieprzeczytane_rozmowy(jsonb) IS
  'Rozmowy z nieprzeczytanymi (mecze, ekipy, prywatne) dla plakietki na dolnym pasku, bez treści wiadomości (migracja 206). Znaczniki „widziano" przychodzą z localStorage klienta. SECURITY INVOKER: obowiązuje RLS wołającego.';

REVOKE ALL ON FUNCTION public.nieprzeczytane_rozmowy(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nieprzeczytane_rozmowy(jsonb) TO authenticated;
