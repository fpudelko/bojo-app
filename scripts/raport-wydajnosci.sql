-- Raport wydajności bazy — uruchamia `.github/workflows/raport-wydajnosci.yml`
-- (Actions → Raport wydajności bazy → Run workflow). Tylko odczyt: psql
-- otwiera transakcję READ ONLY przed tym plikiem.
--
-- PO CO. Przegląd z 2026-12-07 („coś zajmuje dużo czasu, może indeksy?")
-- szedł z kodu: każdy filtr w `lib/` porównany z indeksami w migracjach. To
-- znajduje zapytania, o których się wie. Baza wie więcej: `pg_stat_statements`
-- liczy KAŻDE zapytanie, które naprawdę przyszło, łącznie z politykami RLS
-- i wyzwalaczami, których w `lib/` nie widać. Ten raport odpowiada na pytanie
-- „na co baza produkcyjna faktycznie traci czas" liczbami, nie domysłem.
--
-- Teksty zapytań są znormalizowane przez Postgresa (stałe zamienione na $1,
-- $2…), więc raport nie niesie danych użytkowników, tylko kształt zapytań.
-- Obcięte do 160 znaków, żeby tabela dała się czytać na telefonie.

\pset pager off
\pset footer off

\echo '## Od kiedy liczone'
SELECT stats_reset AS "statystyki od",
       dealloc AS "wyparte wpisy"
  FROM extensions.pg_stat_statements_info;

\echo ''
\echo '## 20 zapytań, które zabierają bazie najwięcej czasu ŁĄCZNIE'
SELECT calls AS "wywołań",
       round(total_exec_time)::bigint AS "łącznie ms",
       round((100 * total_exec_time / nullif(sum(total_exec_time) OVER (), 0))::numeric, 1) AS "% czasu",
       round(mean_exec_time::numeric, 2) AS "średnio ms",
       rows / nullif(calls, 0) AS "wierszy/wyw.",
       -- anon/authenticated = aplikacja przez PostgREST; reszta to Supabase
       -- (Realtime, Auth, panel) albo zadania `pg_cron`.
       r.rolname AS "rola",
       left(regexp_replace(query, '\s+', ' ', 'g'), 160) AS "zapytanie"
  FROM extensions.pg_stat_statements s
  LEFT JOIN pg_roles r ON r.oid = s.userid
 WHERE query NOT ILIKE '%pg_stat_statements%'
 ORDER BY total_exec_time DESC
 LIMIT 20;

\echo ''
\echo '## 15 najwolniejszych POJEDYNCZO (co najmniej 20 wywołań)'
SELECT calls AS "wywołań",
       round(mean_exec_time::numeric, 2) AS "średnio ms",
       round(max_exec_time::numeric, 2) AS "najdłużej ms",
       left(regexp_replace(query, '\s+', ' ', 'g'), 160) AS "zapytanie"
  FROM extensions.pg_stat_statements
 WHERE calls >= 20
   AND query NOT ILIKE '%pg_stat_statements%'
 ORDER BY mean_exec_time DESC
 LIMIT 15;

\echo ''
\echo '## Tabele czytane w całości (seq scan), od największej liczby przeczytanych wierszy'
-- Dużo `seq_tup_read` przy dużej tabeli = brakuje indeksu pod jakiś filtr.
-- Mała tabela czytana w całości jest w porządku (Postgres wybiera to sam).
SELECT relname AS "tabela",
       n_live_tup AS "wierszy",
       seq_scan AS "przeglądów całości",
       seq_tup_read AS "przeczytanych wierszy",
       coalesce(idx_scan, 0) AS "użyć indeksu"
  FROM pg_stat_user_tables
 WHERE schemaname = 'public'
 ORDER BY seq_tup_read DESC
 LIMIT 15;

\echo ''
\echo '## Indeksy nieużyte ani razu (bez kluczy głównych i unikalnych)'
-- Kandydaci do skasowania, ale NIE automatem: licznik zeruje się razem ze
-- statystykami, a indeks pod rzadki raport też ma prawo istnieć.
SELECT s.relname AS "tabela",
       s.indexrelname AS "indeks",
       pg_size_pretty(pg_relation_size(s.indexrelid)) AS "rozmiar"
  FROM pg_stat_user_indexes s
  JOIN pg_index i ON i.indexrelid = s.indexrelid
 WHERE s.schemaname = 'public'
   AND s.idx_scan = 0
   AND NOT i.indisunique
   AND NOT i.indisprimary
 ORDER BY pg_relation_size(s.indexrelid) DESC
 LIMIT 20;

\echo ''
\echo '## Największe tabele'
SELECT c.relname AS "tabela",
       pg_size_pretty(pg_total_relation_size(c.oid)) AS "razem z indeksami",
       c.reltuples::bigint AS "wierszy (szac.)"
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public' AND c.relkind = 'r'
 ORDER BY pg_total_relation_size(c.oid) DESC
 LIMIT 10;

\echo ''
\echo '## Trafienia w pamięć podręczną (poniżej ~99% baza czyta z dysku)'
SELECT round(100 * sum(heap_blks_hit) / nullif(sum(heap_blks_hit) + sum(heap_blks_read), 0), 2) AS "tabele %",
       round(100 * sum(idx_blks_hit) / nullif(sum(idx_blks_hit) + sum(idx_blks_read), 0), 2) AS "indeksy %"
  FROM pg_statio_user_tables;
