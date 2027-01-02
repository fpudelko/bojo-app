-- Atrapy tego, co w Supabase dostajemy z pudełka.
--
-- Migracje w tym repo zakładają istnienie schematu `auth` (tabela `users`,
-- funkcja `auth.uid()`), schematu `extensions` z pgcrypto i roli `authenticated`.
-- Na gołym Postgresie nic tego nie ma, więc tworzymy minimum, które pozwala
-- migracjom przejść i sprawdzić, czy są ze sobą spójne.
--
-- To NIE jest odtworzenie Supabase — służy wyłącznie do sprawdzenia w CI,
-- że migracje aplikują się od zera i że kolejne nie odwołują się do rzeczy,
-- które wcześniejsze usunęły. Dokładnie ta klasa błędu wywróciła produkcję
-- (`get_player_stats` po skasowanej kolumnie `status`).

CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS storage;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

-- Funkcje pgcrypto bywają wołane bez kwalifikacji schematu — w Supabase
-- `extensions` jest w `search_path` bazy, u nas nie. Zamiast bawić się
-- w `search_path` (który migracje same sobie ustawiają w SECURITY DEFINER),
-- wystawiamy cienkie opakowania w `public`.
CREATE OR REPLACE FUNCTION public.gen_random_uuid() RETURNS uuid
  LANGUAGE sql AS $$ SELECT extensions.gen_random_uuid() $$;

CREATE OR REPLACE FUNCTION public.gen_random_bytes(int) RETURNS bytea
  LANGUAGE sql AS $$ SELECT extensions.gen_random_bytes($1) $$;

CREATE OR REPLACE FUNCTION public.crypt(text, text) RETURNS text
  LANGUAGE sql AS $$ SELECT extensions.crypt($1, $2) $$;

CREATE OR REPLACE FUNCTION public.gen_salt(text) RETURNS text
  LANGUAGE sql AS $$ SELECT extensions.gen_salt($1) $$;

CREATE OR REPLACE FUNCTION public.digest(text, text) RETURNS bytea
  LANGUAGE sql AS $$ SELECT extensions.digest($1, $2) $$;

CREATE TABLE IF NOT EXISTS auth.users (
  instance_id uuid,
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  aud varchar(255),
  role varchar(255),
  email varchar(255) UNIQUE,
  encrypted_password varchar(255),
  email_confirmed_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  raw_app_meta_data jsonb,
  raw_user_meta_data jsonb,
  confirmation_token varchar(255),
  recovery_token varchar(255),
  email_change_token_new varchar(255),
  email_change varchar(255),
  banned_until timestamptz
);

CREATE TABLE IF NOT EXISTS auth.identities (
  provider_id text,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  identity_data jsonb,
  provider text,
  last_sign_in_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid()
);

-- Tożsamość „zalogowanego" ustawiamy zmienną sesji, tak jak robi to PostgREST.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
  LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION auth.role() RETURNS text
  LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon')
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;

-- Storage: bucket na awatary. Migracja `006` zakłada polityki na
-- `storage.objects`, więc bez tej tabeli nie da się jej zastosować.
CREATE TABLE IF NOT EXISTS storage.buckets (
  id text PRIMARY KEY,
  name text NOT NULL,
  public boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS storage.objects (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  bucket_id text REFERENCES storage.buckets(id),
  name text,
  owner uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  metadata jsonb
);

-- `storage.foldername(name)` — helper Supabase używany w politykach.
CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[]
  LANGUAGE sql IMMUTABLE AS $$ SELECT string_to_array(name, '/') $$;

-- Supabase włącza RLS na `storage.objects` i daje `anon`/`authenticated`
-- bazowe uprawnienia do schematu i tabeli z automatu, poza migracjami, przy
-- zakładaniu projektu — polityki (z migracji `006`, `046` i dalszych)
-- decydują dopiero POTEM, co wolno. Bez tych linii polityka na
-- `storage.objects` nigdy nie zostanie tu sprawdzona: albo RLS jest
-- wyłączone (każda rola widzi i zmienia wszystko, polityka nieistotna), albo
-- brakuje GRANTu/USAGE (każde zapytanie kończy się „permission denied"
-- niezależnie od polityki) — obie wersje pokazują ten sam fałszywy spokój,
-- przed którym ostrzega uwaga o `ALTER DEFAULT PRIVILEGES` niżej, tylko
-- jeden schemat wcześniej. `GRANT USAGE ON SCHEMA` naprawdę trzeba dopisać
-- osobno — sam `GRANT ... ON storage.objects` bez niego dalej kończy się
-- „permission denied for schema storage", zanim polityka w ogóle wejdzie
-- w grę, a `_oczekuj_odmowe` łapie ten błąd tak samo jak odbicie przez RLS,
-- więc test „obcy nie wgra pliku" przechodził tu z niewłaściwego powodu.
GRANT USAGE ON SCHEMA storage TO anon, authenticated;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated;
GRANT SELECT ON storage.buckets TO anon, authenticated;

-- Publikacja realtime. Migracje dopisują do niej tabele
-- (`ALTER PUBLICATION supabase_realtime ADD TABLE …`), a bez niej padają.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Domyślne uprawnienia do tabel — tak jak w prawdziwym projekcie Supabase.
--
-- DLACZEGO TO TU MUSI BYĆ. Supabase nadaje rolom `anon`/`authenticated` pełne
-- uprawnienia do tabel w schemacie `public` i całą kontrolę dostępu opiera na
-- RLS. Baza testowa bez tego jest BARDZIEJ restrykcyjna niż produkcja: każde
-- zapytanie kończy się „permission denied", więc dziura w polityce chowa się
-- za brakiem grantu i testy RLS pokazują fałszywy spokój.
--
-- `ALTER DEFAULT PRIVILEGES` obejmuje tabele tworzone PÓŹNIEJ przez tę samą
-- rolę, czyli wszystkie z migracji — dlatego stoi w atrapie, przed nimi.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- SCHEMAT `auth` MUSI BYĆ DOSTĘPNY DLA ROL API — na Supabase jest, bo
-- `auth.uid()` woła praktycznie każda polityka RLS. Atrapa tego nie nadawała
-- i przez długi czas nikomu to nie przeszkadzało: `auth.uid()` w wyrażeniu
-- POLITYKI i w funkcji `SECURITY DEFINER` (właściciel `postgres`) działa bez
-- tego grantu.
--
-- Wywróciło się dopiero na pierwszej funkcji, która woła `auth.uid()` jako
-- ZWYKŁA funkcja, z uprawnieniami wołającego: wyzwalacz `pilnuj_wlasnego_wpisu()`
-- z migracji `132` jest celowo BEZ `SECURITY DEFINER`, bo tylko wtedy
-- `current_user` mówi prawdę o tym, kto pisze. Bez tego grantu padał na
-- „permission denied for schema auth”.
--
-- To jest dokładnie ta pułapka, którą opisuje komentarz wyżej, tylko z drugiej
-- strony: atrapa BARDZIEJ restrykcyjna niż produkcja. Gorsze niż samo padanie
-- było to, że trzy asercje „operacja ma zostać odbita” przechodziły —
-- ale z powodu braku grantu, a nie dlatego, że wyzwalacz je odbił. Test
-- zielony z niewłaściwego powodu jest gorszy niż czerwony.
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.role() TO anon, authenticated, service_role;
