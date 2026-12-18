-- Lejek turniejowy: co zostaje w Bojo po turnieju (zawodnicy, konta, powrót,
-- mecze, drużyny zamienione w ekipę). Tylko odczyt. Opis i pierwszy wynik:
-- BACKLOG.md §6, „Po pierwszych turniejach”.
WITH t AS (
  SELECT id, nazwa, data_startu,
         coalesce(data_konca, data_startu) AS koniec,
         status
    FROM turnieje
   WHERE status NOT IN ('szkic', 'odwolany')
     AND nazwa NOT ILIKE '%test%'
     AND nazwa NOT ILIKE '%audyt%'
     AND nazwa !~ '^TU[0-9] '            -- seed z ekranami turniejów
),
-- Zawodnicy z przyjętych drużyn (wpisy z kontem i bez).
z AS (
  SELECT t.id AS turniej_id, z.user_id
    FROM t
    JOIN turniej_druzyny d ON d.turniej_id = t.id AND d.status = 'przyjeta'
    JOIN turniej_zawodnicy z ON z.druzyna_id = d.id
),
-- Konta zawodników z datą założenia konta.
k AS (
  SELECT DISTINCT z.turniej_id, z.user_id, u.created_at AS konto_od
    FROM z JOIN auth.users u ON u.id = z.user_id
   WHERE u.email NOT LIKE '%@example.com'     -- konta z seedów
),
-- Cokolwiek zrobione w Bojo PO turnieju, poza samym turniejem:
-- logowanie, mecz (zapis albo założenie), ekipa.
po AS (
  SELECT k.turniej_id, k.user_id,
         min(a.kiedy) AS pierwsza_akcja,
         bool_or(a.co = 'mecz_zalozony') AS zalozyl_mecz,
         bool_or(a.co = 'mecz_zapis')    AS zapisal_sie
    FROM k
    JOIN t ON t.id = k.turniej_id
    JOIN LATERAL (
      SELECT created_at AS kiedy, 'zdarzenie'::text AS co
        FROM analytics_events
       WHERE user_id = k.user_id AND event_type NOT LIKE 'turniej_%'
      UNION ALL
      SELECT created_at, 'mecz_zalozony' FROM events WHERE organizer_id = k.user_id
      UNION ALL
      SELECT created_at, 'mecz_zapis' FROM event_participants WHERE user_id = k.user_id
    ) a ON a.kiedy >= (t.koniec + 1)::timestamptz
   GROUP BY k.turniej_id, k.user_id
),
-- Drużyny zamienione w ekipę i czy ta ekipa zagrała potem mecz.
ekipy AS (
  SELECT d.turniej_id,
         count(*) AS zamienione,
         count(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM events e WHERE e.group_id = (a.metadata->>'grupaId')::uuid
         )) AS z_meczem
    FROM analytics_events a
    JOIN turniej_druzyny d ON d.id = (a.metadata->>'druzynaId')::uuid
   WHERE a.event_type = 'turniej_zamieniony_w_ekipe'
   GROUP BY d.turniej_id
)
SELECT
  t.nazwa,
  t.data_startu                                              AS dzien,
  t.status,
  (SELECT count(*) FROM z WHERE z.turniej_id = t.id)         AS zawodnikow,
  (SELECT count(*) FROM k WHERE k.turniej_id = t.id)         AS z_kontem,
  (SELECT count(*) FROM k WHERE k.turniej_id = t.id
      AND k.konto_od >= t.data_startu - 30)                  AS nowe_konta_30dni_przed,
  (SELECT count(*) FROM po WHERE po.turniej_id = t.id
      AND po.pierwsza_akcja < (t.koniec + 8)::timestamptz)   AS wrocilo_w_7dni,
  (SELECT count(*) FROM po WHERE po.turniej_id = t.id)       AS wrocilo_kiedykolwiek,
  (SELECT count(*) FROM po WHERE po.turniej_id = t.id
      AND po.zapisal_sie)                                    AS zapisalo_sie_na_mecz,
  (SELECT count(*) FROM po WHERE po.turniej_id = t.id
      AND po.zalozyl_mecz)                                   AS zalozylo_mecz,
  coalesce(e.zamienione, 0)                                  AS druzyn_w_ekipe,
  coalesce(e.z_meczem, 0)                                    AS ekip_z_meczem
FROM t
LEFT JOIN ekipy e ON e.turniej_id = t.id
ORDER BY t.data_startu;
