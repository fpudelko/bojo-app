-- ============================================================================
-- BOJO — migracje, część 3 z 3
-- ============================================================================
-- Zawiera 172 migracji: 041_join_code.sql → 216_raport_turnieju.sql
-- 
-- Wklej CAŁOŚĆ do Supabase → SQL Editor → Run.
-- Uruchamiaj części PO KOLEI — późniejsze migracje zakładają wcześniejsze.
-- 
-- Plik generowany: node scripts/build-db-bundles.mjs — nie edytuj ręcznie.
-- ============================================================================


-- ─────────────────────────────────────────────────────────────────────────
-- 041_join_code.sql
-- ─────────────────────────────────────────────────────────────────────────
-- Migration 041: Replace invite-only token system with join codes
-- Each event gets a short, shareable join code (e.g. "K7QP4B").
-- Organizer can optionally require approval before participants are confirmed.

-- 1. Helper function: generate a random 6-char code (no O/0/I/1/L to avoid confusion)
CREATE OR REPLACE FUNCTION generate_join_code() RETURNS TEXT AS $$
DECLARE
  chars  TEXT := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  result TEXT := '';
  i      INT;
BEGIN
  FOR i IN 1..6 LOOP
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  END LOOP;
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- 2. Add columns to events
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS join_code       TEXT UNIQUE DEFAULT generate_join_code(),
  ADD COLUMN IF NOT EXISTS require_approval BOOLEAN NOT NULL DEFAULT false;

-- 3. Backfill existing events that have no code yet
UPDATE events SET join_code = generate_join_code() WHERE join_code IS NULL;

-- 4. Make join_code NOT NULL now that all rows have one
ALTER TABLE events ALTER COLUMN join_code SET NOT NULL;

-- Index for fast lookup by code
CREATE INDEX IF NOT EXISTS idx_events_join_code ON events (join_code);

-- 5. Drop old invite system
DROP TABLE IF EXISTS event_invites CASCADE;
ALTER TABLE events DROP COLUMN IF EXISTS invite_only;

-- 6. RLS: anyone can look up an event by join_code (needed for /d/[code] route)
-- The existing "Public events are viewable by everyone" policy already covers public events.
-- Private events need an explicit policy so the redirect route can resolve them.
CREATE POLICY "Join code lookup" ON events
  FOR SELECT USING (join_code IS NOT NULL);


-- ─────────────────────────────────────────────────────────────────────────
-- 042_publish_teams_fn.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 042: RPC helper for toggling teams_published
-- Bypasses direct PATCH issue; runs as the calling user (SECURITY INVOKER)
-- so the organizer_id check enforces ownership server-side.

CREATE OR REPLACE FUNCTION set_event_teams_published(
  p_event_id  UUID,
  p_published BOOLEAN
)
RETURNS VOID
LANGUAGE SQL
SECURITY INVOKER
AS $$
  UPDATE events
  SET    teams_published = p_published
  WHERE  id = p_event_id
    AND  organizer_id = auth.uid();
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 043_player_stats_fn.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 043: Real per-player statistics, aggregated across ALL events
-- (the old /gracz/[id] page read player_stats, which is only populated for
--  recurring-event groups, so goals/attendance showed 0 for most users).
--
-- SECURITY INVOKER + STABLE — every underlying table is already public-readable
-- under RLS, so no elevated privileges are needed.

CREATE OR REPLACE FUNCTION get_player_stats(p_user_id UUID)
RETURNS TABLE (
  events_joined     INT,
  events_organized  INT,
  matches_played    INT,
  goals_total       INT,
  attended          INT,
  no_shows          INT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    -- distinct events the user signed up for (as a real account, not a guest)
    (SELECT count(DISTINCT ep.event_id)::int
       FROM event_participants ep
      WHERE ep.user_id = p_user_id AND ep.is_guest = false),
    -- events organized
    (SELECT count(*)::int
       FROM events e
      WHERE e.organizer_id = p_user_id),
    -- matches actually played: participated (non-reserve) in an event that has a result
    (SELECT count(DISTINCT ep.event_id)::int
       FROM event_participants ep
       JOIN match_results mr ON mr.event_id = ep.event_id
      WHERE ep.user_id = p_user_id AND ep.is_guest = false AND ep.is_reserve = false),
    -- total goals scored across all events
    (SELECT COALESCE(sum(pg.goals), 0)::int
       FROM player_goals pg
       JOIN event_participants ep ON ep.id = pg.participant_id
      WHERE ep.user_id = p_user_id),
    -- confirmed attendances
    (SELECT count(*)::int
       FROM event_participants ep
      WHERE ep.user_id = p_user_id AND ep.is_guest = false AND ep.status = 'potwierdzony'),
    -- no-shows reported against the player
    (SELECT count(*)::int
       FROM player_reports pr
       JOIN event_participants ep ON ep.id = pr.reported_participant_id
      WHERE ep.user_id = p_user_id AND pr.report_type = 'nie_przyszedl')
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 044_groups.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 044: Groups — a recurring crew of players. A group has a shareable join
-- code; events can be attached to a group so members see them in one place.

-- generate_join_code() is also defined in 041; redefine here (idempotent) so
-- this migration stands alone even if 041 hasn't been applied yet.
CREATE OR REPLACE FUNCTION generate_join_code() RETURNS TEXT AS $$
DECLARE
  chars  TEXT := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  result TEXT := '';
  i      INT;
BEGIN
  FOR i IN 1..6 LOOP
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  END LOOP;
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- --- Tables ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS groups (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  description TEXT,
  sport       TEXT,
  city        TEXT,
  created_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  join_code   TEXT UNIQUE NOT NULL DEFAULT generate_join_code(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS group_members (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id  UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role      TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_members_group ON group_members (group_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user  ON group_members (user_id);
CREATE INDEX IF NOT EXISTS idx_groups_join_code     ON groups (join_code);

-- Attach events to a group (nullable — most events stand alone)
ALTER TABLE events ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES groups(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_events_group ON events (group_id);

-- --- Auto-add creator as admin member --------------------------------------
CREATE OR REPLACE FUNCTION add_group_creator_as_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.created_by IS NOT NULL THEN
    INSERT INTO group_members (group_id, user_id, role)
    VALUES (NEW.id, NEW.created_by, 'admin')
    ON CONFLICT (group_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_group_created ON groups;
CREATE TRIGGER on_group_created
  AFTER INSERT ON groups
  FOR EACH ROW EXECUTE FUNCTION add_group_creator_as_member();

-- --- RLS --------------------------------------------------------------------
ALTER TABLE groups        ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;

-- Groups are publicly readable (needed for join-by-code + group pages).
-- Nothing sensitive lives here.
DROP POLICY IF EXISTS "Groups are readable" ON groups;
CREATE POLICY "Groups are readable" ON groups FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users create own groups" ON groups;
CREATE POLICY "Users create own groups" ON groups FOR INSERT
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "Creator updates group" ON groups;
CREATE POLICY "Creator updates group" ON groups FOR UPDATE
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "Creator deletes group" ON groups;
CREATE POLICY "Creator deletes group" ON groups FOR DELETE
  USING (auth.uid() = created_by);

-- Members list is publicly readable (member lists are shown on the group page).
-- Policy references `groups`, never `group_members`, so there's no recursion.
DROP POLICY IF EXISTS "Members are readable" ON group_members;
CREATE POLICY "Members are readable" ON group_members FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users join groups" ON group_members;
CREATE POLICY "Users join groups" ON group_members FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Leave or be removed by creator" ON group_members;
CREATE POLICY "Leave or be removed by creator" ON group_members FOR DELETE
  USING (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM groups g WHERE g.id = group_id AND g.created_by = auth.uid())
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 045_player_stats_fix_matches_played.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 045: Fix matches_played definition
-- Old: events that have a match_result record
-- New: non-cancelled events that have started (event_date + event_time <= now())
--      where the player was a non-reserve, non-guest participant

CREATE OR REPLACE FUNCTION get_player_stats(p_user_id UUID)
RETURNS TABLE (
  events_joined     INT,
  events_organized  INT,
  matches_played    INT,
  goals_total       INT,
  attended          INT,
  no_shows          INT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    -- distinct events the user signed up for (as a real account, not a guest)
    (SELECT count(DISTINCT ep.event_id)::int
       FROM event_participants ep
      WHERE ep.user_id = p_user_id AND ep.is_guest = false),

    -- events organized
    (SELECT count(*)::int
       FROM events e
      WHERE e.organizer_id = p_user_id),

    -- matches actually played: non-reserve participant, event not cancelled, event has started
    (SELECT count(DISTINCT ep.event_id)::int
       FROM event_participants ep
       JOIN events e ON e.id = ep.event_id
      WHERE ep.user_id    = p_user_id
        AND ep.is_guest   = false
        AND ep.is_reserve = false
        AND e.status      != 'cancelled'
        AND (e.event_date + e.event_time)::timestamp <= now()),

    -- total goals scored across all events
    (SELECT COALESCE(sum(pg.goals), 0)::int
       FROM player_goals pg
       JOIN event_participants ep ON ep.id = pg.participant_id
      WHERE ep.user_id = p_user_id),

    -- confirmed attendances
    (SELECT count(*)::int
       FROM event_participants ep
      WHERE ep.user_id = p_user_id AND ep.is_guest = false AND ep.status = 'potwierdzony'),

    -- no-shows reported against the player
    (SELECT count(*)::int
       FROM player_reports pr
       JOIN event_participants ep ON ep.id = pr.reported_participant_id
      WHERE ep.user_id = p_user_id AND pr.report_type = 'nie_przyszedl')
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 046_covers.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 046: Cover images for events and groups
-- Add cover_image_url column to both tables.
-- Storage bucket 'covers' must be created as PUBLIC in the Supabase dashboard,
-- then run this migration to apply RLS policies.

ALTER TABLE events ADD COLUMN IF NOT EXISTS cover_image_url TEXT;
ALTER TABLE groups ADD COLUMN IF NOT EXISTS cover_image_url TEXT;

-- ── Storage RLS for "covers" bucket ─────────────────────────────────────────
-- Anyone can read (public bucket)
DROP POLICY IF EXISTS "Covers are publicly readable" ON storage.objects;
CREATE POLICY "Covers are publicly readable"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'covers');

-- Authenticated users can upload covers
DROP POLICY IF EXISTS "Authenticated users can upload covers" ON storage.objects;
CREATE POLICY "Authenticated users can upload covers"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'covers');

-- Authenticated users can update covers
DROP POLICY IF EXISTS "Authenticated users can update covers" ON storage.objects;
CREATE POLICY "Authenticated users can update covers"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'covers')
  WITH CHECK (bucket_id = 'covers');

-- Authenticated users can delete covers
DROP POLICY IF EXISTS "Authenticated users can delete covers" ON storage.objects;
CREATE POLICY "Authenticated users can delete covers"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'covers');


-- ─────────────────────────────────────────────────────────────────────────
-- 047_analytics.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 047: Analytics — lightweight, app-wide event stream for product analytics.
-- Unlike event_activity_log (which is scoped to a single match and readable by
-- that match's organizer), this table captures cross-app user actions —
-- logins, event/group creation and joins — so admins can measure activation
-- and retention. Append-only; readable by admins only.

CREATE TABLE IF NOT EXISTS analytics_events (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT,
  event_type TEXT NOT NULL,
  path       TEXT,
  metadata   JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_created   ON analytics_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_type      ON analytics_events (event_type);
CREATE INDEX IF NOT EXISTS idx_analytics_user      ON analytics_events (user_id);
-- For "distinct active users per day" style queries
CREATE INDEX IF NOT EXISTS idx_analytics_user_day  ON analytics_events (user_id, created_at);

-- --- RLS --------------------------------------------------------------------
ALTER TABLE analytics_events ENABLE ROW LEVEL SECURITY;

-- Any authenticated user may append their own events. The app sets user_id to
-- the acting user; we don't allow spoofing another user's id.
DROP POLICY IF EXISTS "Users append own analytics" ON analytics_events;
CREATE POLICY "Users append own analytics" ON analytics_events FOR INSERT
  WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

-- Only admins can read the stream.
DROP POLICY IF EXISTS "Admins read analytics" ON analytics_events;
CREATE POLICY "Admins read analytics" ON analytics_events FOR SELECT
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true));


-- ─────────────────────────────────────────────────────────────────────────
-- 048_participant_pending_approval.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 048: Join approval — when an event has require_approval = true (added in 041),
-- new participants land in a "pending" state until the organizer approves them.
-- Pending participants don't count toward capacity and aren't shown in the
-- roster. Approving flips the flag; rejecting deletes the row.
--
-- Organizer approve (UPDATE) and reject (DELETE) are already covered by the
-- existing participant RLS policies (011), so no policy changes are needed.

ALTER TABLE event_participants
  ADD COLUMN IF NOT EXISTS pending_approval BOOLEAN NOT NULL DEFAULT false;

-- Fast lookup of an event's pending requests.
CREATE INDEX IF NOT EXISTS idx_participants_pending
  ON event_participants (event_id)
  WHERE pending_approval = true;


-- ─────────────────────────────────────────────────────────────────────────
-- 049_participant_rsvp.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 049: RSVP status for participants
-- 'yes' = confirmed (default, existing behaviour)
-- 'maybe' = interested but not committed; shows in moje-gry, doesn't take a spot

ALTER TABLE event_participants
  ADD COLUMN IF NOT EXISTS rsvp TEXT NOT NULL DEFAULT 'yes'
  CHECK (rsvp IN ('yes', 'maybe'));

-- "maybe" participants are not counted toward capacity
-- (capacity check in joinEvent already uses is_reserve; maybe also skips the spot)
CREATE INDEX IF NOT EXISTS idx_participants_rsvp
  ON event_participants (event_id, rsvp)
  WHERE rsvp = 'maybe';


-- ─────────────────────────────────────────────────────────────────────────
-- 050_max_goalkeepers.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 050: Goalkeeper cap per event (football). Once this many goalkeepers are in
-- the regular roster, additional goalkeepers overflow to the reserve list.
-- Default 2 (one per team).

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS max_goalkeepers SMALLINT NOT NULL DEFAULT 2;


-- ─────────────────────────────────────────────────────────────────────────
-- 051_group_field.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 051: Optional venue (boisko) attached to a group. field_id links to the
-- fields directory; field_name is denormalized for display so listing a group
-- doesn't require a join.

ALTER TABLE groups
  ADD COLUMN IF NOT EXISTS field_id UUID REFERENCES fields(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS field_name TEXT;


-- ─────────────────────────────────────────────────────────────────────────
-- 052_goalkeepers_enabled.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 052: Optional goalkeeper distinction per event. When false, there is no
-- goalkeeper/field-player split at all (no goalkeeper option on join, no BR
-- badge). When true, players may join as goalkeeper and the max_goalkeepers
-- cap (default 2) applies — extras overflow to the reserve list.

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS goalkeepers_enabled BOOLEAN NOT NULL DEFAULT false;


-- ─────────────────────────────────────────────────────────────────────────
-- 053_own_participation_update.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 053: Let a signed-in user update their OWN participation row.
--
-- Until now the only UPDATE policies on event_participants were for the
-- organizer (004, 011). That silently blocked a participant from changing
-- their own row — RLS turns the UPDATE into a 0-row no-op with no error, so
-- confirming an RSVP ("Może" → "Dołącz") appeared to do nothing at all.
--
-- Scope: only rows the user owns (user_id = auth.uid()). Guest rows have a
-- NULL user_id and stay organizer-only. This matches the trust model already
-- used on INSERT, where joinEvent computes is_reserve client-side.

DROP POLICY IF EXISTS "Own participation update" ON event_participants;
CREATE POLICY "Own participation update"
  ON event_participants FOR UPDATE
  USING      (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────────────────
-- 054_drop_external_count.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 054: Drop external_count.
--
-- "Ilu graczy macie już spoza aplikacji" was removed from the UI — it isn't a
-- case we want to support up front (whoever has an outside crew adds them to
-- the roster after creating the match). Keeping a dead column around would
-- only muddy future capacity logic, and no live events depend on it yet.
--
-- Deploy the app code before running this: the app must stop selecting the
-- column first.

ALTER TABLE events DROP COLUMN IF EXISTS external_count;


-- ─────────────────────────────────────────────────────────────────────────
-- 055_stats_exclude_observing.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 055: Keep "observing" RSVPs (rsvp = 'maybe') out of player stats.
--
-- Observing means "I'm watching this match", not "I took part" — it reserves no
-- spot. Counting it inflated events_joined (and could inflate attended), which
-- made the profile look like the player had games they never signed up for.
--
-- matches_played already excluded them implicitly (observers are stored with
-- is_reserve = true), but the condition is now explicit so the intent survives
-- any future change to how observing rows are stored.

CREATE OR REPLACE FUNCTION get_player_stats(p_user_id UUID)
RETURNS TABLE (
  events_joined     INT,
  events_organized  INT,
  matches_played    INT,
  goals_total       INT,
  attended          INT,
  no_shows          INT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    -- distinct events the user actually signed up for (observing doesn't count)
    (SELECT count(DISTINCT ep.event_id)::int
       FROM event_participants ep
      WHERE ep.user_id = p_user_id
        AND ep.is_guest = false
        AND ep.rsvp <> 'maybe'),

    -- events organized
    (SELECT count(*)::int
       FROM events e
      WHERE e.organizer_id = p_user_id),

    -- matches actually played: non-reserve participant, event not cancelled, event has started
    (SELECT count(DISTINCT ep.event_id)::int
       FROM event_participants ep
       JOIN events e ON e.id = ep.event_id
      WHERE ep.user_id    = p_user_id
        AND ep.is_guest   = false
        AND ep.is_reserve = false
        AND ep.rsvp      <> 'maybe'
        AND e.status      != 'cancelled'
        AND (e.event_date + e.event_time)::timestamp <= now()),

    -- total goals scored across all events
    (SELECT COALESCE(sum(pg.goals), 0)::int
       FROM player_goals pg
       JOIN event_participants ep ON ep.id = pg.participant_id
      WHERE ep.user_id = p_user_id),

    -- confirmed attendances
    (SELECT count(*)::int
       FROM event_participants ep
      WHERE ep.user_id = p_user_id
        AND ep.is_guest = false
        AND ep.rsvp <> 'maybe'
        AND ep.status = 'potwierdzony'),

    -- no-shows reported against the player
    (SELECT count(*)::int
       FROM player_reports pr
       JOIN event_participants ep ON ep.id = pr.reported_participant_id
      WHERE ep.user_id = p_user_id AND pr.report_type = 'nie_przyszedl')
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 056_payment_options.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 056: Payment method + sports-card discount options.
--
-- Event level (organizer sets at creation):
--   accepted_payment_methods — which ways participants may pay (blik/gotowka/inne)
--   blik_phone               — phone number for BLIK transfers, shown when 'blik' accepted
--   accepted_sports_cards    — which sports-benefit cards are honoured (multisport/
--                               fitprofit/medicover/inne)
--   sports_card_discount_grosz — flat discount (grosze) applied when a participant
--                               has any of the accepted cards. One shared amount,
--                               not per-provider — keeps the model and the UI simple.
--                               NULLABLE: real-world discounts vary too much to
--                               force a number (percentage-based, daily-visit
--                               limits, etc). NULL = "there is a discount, ask
--                               the organizer for details"; a value = exact grosze.
--
-- Participant level (player picks when joining a paid match):
--   payment_method     — which of the event's accepted methods they'll use
--   has_sports_card     — whether they hold one of the accepted cards
--   sports_card_provider — which one, when the event accepts more than one

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS accepted_payment_methods TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS blik_phone TEXT,
  ADD COLUMN IF NOT EXISTS accepted_sports_cards TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS sports_card_discount_grosz INT CHECK (sports_card_discount_grosz IS NULL OR sports_card_discount_grosz >= 0);

ALTER TABLE event_participants
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS has_sports_card BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sports_card_provider TEXT;


-- ─────────────────────────────────────────────────────────────────────────
-- 057_sports_card_other_name.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 057: Custom name for the "inne" (other) sports card option.
--
-- When the organizer accepts a card that isn't Multisport/FitProfit/Medicover,
-- "Inna karta" alone doesn't tell participants which one. This lets the
-- organizer name it once (e.g. "OK System") and have that name shown wherever
-- the generic "Inna karta" label would otherwise appear.

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS sports_card_other_name TEXT;


-- ─────────────────────────────────────────────────────────────────────────
-- 058_reserve_claim.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 058: Oferta zwolnionego miejsca dla listy rezerwowej.
--
-- Dotąd po wypisaniu się gracza miejsce wracało do wspólnej puli i brał je
-- pierwszy, kto kliknął „Dołącz" — również ktoś z zewnątrz, z pominięciem
-- rezerwy. Teraz miejsce jest najpierw OFEROWANE pierwszej osobie z rezerwy,
-- która ma ograniczony czas na decyzję („Wchodzę" / „Odpuszczam"). Po upływie
-- okna oferta przechodzi do kolejnej osoby.
--
-- Świadomie NIE ma auto-awansu: rezerwowy musi kliknąć. Nikt nie wskakuje do
-- składu po cichu — patrz docs/domena.md.
--
-- Osoba, która przepuściła ofertę (odrzuciła lub nie zdążyła), NIE jest
-- usuwana z wydarzenia — dostaje `claim_passed = true`, zostaje na liście
-- (organizator wciąż może ją awansować ręcznie), ale nie blokuje kolejki.

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS reserve_claim_hours SMALLINT NOT NULL DEFAULT 3
    CHECK (reserve_claim_hours BETWEEN 1 AND 72);

ALTER TABLE event_participants
  ADD COLUMN IF NOT EXISTS claim_offered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS claim_passed     BOOLEAN NOT NULL DEFAULT false;

-- Szybkie znalezienie aktywnej oferty dla wydarzenia.
CREATE INDEX IF NOT EXISTS idx_participants_claim
  ON event_participants (event_id)
  WHERE claim_offered_at IS NOT NULL;

-- ---------------------------------------------------------------------------
-- sync_reserve_claim — utrzymuje kolejkę ofert w spójnym stanie.
--
-- SECURITY DEFINER, bo musi zmieniać cudze wiersze (przekazać ofertę dalej),
-- a polityki RLS pozwalają uczestnikowi ruszać tylko własny. Nie ma backendu
-- ani crona — funkcję woła klient przy wejściu na stronę meczu, więc musi być
-- idempotentna i bezpieczna przy równoległych wywołaniach.
--
-- Kolejność działań:
--   1. wygasłą ofertę oznacz jako przepuszczoną,
--   2. jeśli jest wolne miejsce i nikt nie ma aktywnej oferty — zaproponuj je
--      pierwszej osobie z rezerwy, która jeszcze nie przepuściła.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max          INT;
  v_hours        SMALLINT;
  v_started      BOOLEAN;
  v_taken        INT;
  v_active_offer INT;
  v_next_id      UUID;
BEGIN
  SELECT max_players,
         reserve_claim_hours,
         (event_date + event_time)::timestamp <= now() OR status = 'cancelled'
    INTO v_max, v_hours, v_started
    FROM events
   WHERE id = p_event_id;

  IF v_max IS NULL OR v_started THEN
    RETURN; -- brak wydarzenia albo już się zaczęło/odwołane — nie ruszamy kolejki
  END IF;

  -- 1. Wygasłe oferty: przepuszczone, miejsce wraca do puli.
  UPDATE event_participants
     SET claim_passed = true,
         claim_offered_at = NULL
   WHERE event_id = p_event_id
     AND claim_offered_at IS NOT NULL
     AND claim_offered_at + (v_hours || ' hours')::interval <= now();

  -- 2. Ile miejsc realnie zajętych (ta sama definicja co w joinEvent).
  SELECT count(*) INTO v_taken
    FROM event_participants
   WHERE event_id = p_event_id
     AND is_reserve = false
     AND pending_approval = false
     AND rsvp <> 'maybe';

  SELECT count(*) INTO v_active_offer
    FROM event_participants
   WHERE event_id = p_event_id
     AND claim_offered_at IS NOT NULL;

  -- Miejsce pod aktywną ofertą jest zarezerwowane — nie oferujemy go drugi raz.
  IF v_taken + v_active_offer >= v_max THEN
    RETURN;
  END IF;

  -- 3. Zaproponuj miejsce pierwszej osobie w kolejce.
  SELECT id INTO v_next_id
    FROM event_participants
   WHERE event_id = p_event_id
     AND is_reserve = true
     AND claim_passed = false
     AND claim_offered_at IS NULL
     AND pending_approval = false
     AND rsvp <> 'maybe'
     AND user_id IS NOT NULL   -- gość bez konta nie kliknie „Wchodzę"
   ORDER BY created_at
   LIMIT 1;

  IF v_next_id IS NOT NULL THEN
    UPDATE event_participants
       SET claim_offered_at = now()
     WHERE id = v_next_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 059_team_proposals.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 059: Propozycje składów od uczestników.
--
-- Dotąd składy ustalał wyłącznie organizator. Teraz każdy uczestnik może
-- zaproponować własny podział, reszta go popiera (👍), a organizator jednym
-- kliknięciem przenosi wybraną propozycję na realne drużyny.
--
-- Rozdział ról jest tu istotny: propozycja NIE zmienia niczego w składzie.
-- Dopóki organizator jej nie zatwierdzi, `event_participants.team` pozostaje
-- nietknięte — propozycja to osobny byt, nie „szkic" prawdziwych drużyn.

CREATE TABLE IF NOT EXISTS team_proposals (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  proposed_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- 'accepted' ustawia organizator przy zatwierdzeniu; historia zostaje.
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'accepted'))
);

-- Jedna aktywna propozycja na osobę i mecz — inaczej ktoś zasypie listę.
CREATE UNIQUE INDEX IF NOT EXISTS idx_proposal_one_per_author
  ON team_proposals (event_id, proposed_by);

CREATE INDEX IF NOT EXISTS idx_proposals_event ON team_proposals (event_id);

-- Przypisania w ramach propozycji. Osobno od event_participants.team.
CREATE TABLE IF NOT EXISTS team_proposal_picks (
  proposal_id    UUID NOT NULL REFERENCES team_proposals(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES event_participants(id) ON DELETE CASCADE,
  team           TEXT NOT NULL CHECK (team IN ('A', 'B')),
  PRIMARY KEY (proposal_id, participant_id)
);

-- Poparcia. Jeden głos na osobę.
CREATE TABLE IF NOT EXISTS team_proposal_votes (
  proposal_id UUID NOT NULL REFERENCES team_proposals(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (proposal_id, user_id)
);

ALTER TABLE team_proposals       ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_proposal_picks  ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_proposal_votes  ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- RLS. Czytać może każdy, kto widzi mecz (spójnie z resztą — mecze prywatne
-- chroni nieodgadywalny link, nie polityka). Pisać — tylko uczestnicy.
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Proposals readable" ON team_proposals;
CREATE POLICY "Proposals readable" ON team_proposals FOR SELECT USING (true);

-- Zaproponować może tylko ktoś, kto realnie gra w tym meczu.
DROP POLICY IF EXISTS "Participant proposes" ON team_proposals;
CREATE POLICY "Participant proposes" ON team_proposals FOR INSERT
  WITH CHECK (
    auth.uid() = proposed_by
    AND EXISTS (
      SELECT 1 FROM event_participants ep
       WHERE ep.event_id = team_proposals.event_id
         AND ep.user_id = auth.uid()
         AND ep.pending_approval = false
    )
  );

-- Autor może swoją propozycję usunąć; organizator — każdą (moderacja).
DROP POLICY IF EXISTS "Author or organizer deletes proposal" ON team_proposals;
CREATE POLICY "Author or organizer deletes proposal" ON team_proposals FOR DELETE
  USING (
    auth.uid() = proposed_by
    OR auth.uid() = (SELECT organizer_id FROM events WHERE id = team_proposals.event_id)
  );

-- Zatwierdzenie (status → 'accepted') to decyzja wyłącznie organizatora.
DROP POLICY IF EXISTS "Organizer accepts proposal" ON team_proposals;
CREATE POLICY "Organizer accepts proposal" ON team_proposals FOR UPDATE
  USING     (auth.uid() = (SELECT organizer_id FROM events WHERE id = team_proposals.event_id))
  WITH CHECK(auth.uid() = (SELECT organizer_id FROM events WHERE id = team_proposals.event_id));

DROP POLICY IF EXISTS "Picks readable" ON team_proposal_picks;
CREATE POLICY "Picks readable" ON team_proposal_picks FOR SELECT USING (true);

DROP POLICY IF EXISTS "Author writes picks" ON team_proposal_picks;
CREATE POLICY "Author writes picks" ON team_proposal_picks FOR INSERT
  WITH CHECK (
    auth.uid() = (SELECT proposed_by FROM team_proposals WHERE id = proposal_id)
  );

DROP POLICY IF EXISTS "Votes readable" ON team_proposal_votes;
CREATE POLICY "Votes readable" ON team_proposal_votes FOR SELECT USING (true);

-- Głosować może uczestnik meczu, w swoim imieniu.
DROP POLICY IF EXISTS "Participant votes" ON team_proposal_votes;
CREATE POLICY "Participant votes" ON team_proposal_votes FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
        FROM team_proposals tp
        JOIN event_participants ep ON ep.event_id = tp.event_id
       WHERE tp.id = proposal_id
         AND ep.user_id = auth.uid()
         AND ep.pending_approval = false
    )
  );

DROP POLICY IF EXISTS "Own vote removable" ON team_proposal_votes;
CREATE POLICY "Own vote removable" ON team_proposal_votes FOR DELETE
  USING (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- accept_team_proposal — przenosi propozycję na realne drużyny.
--
-- SECURITY DEFINER, bo musi zapisać `team` na cudzych wierszach uczestników,
-- a polityki pozwalają na to tylko organizatorowi. Sprawdzenie uprawnień jest
-- w środku: kto nie jest organizatorem, dostaje wyjątek.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION accept_team_proposal(p_proposal_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id UUID;
BEGIN
  SELECT event_id INTO v_event_id FROM team_proposals WHERE id = p_proposal_id;
  IF v_event_id IS NULL THEN
    RAISE EXCEPTION 'Propozycja nie istnieje';
  END IF;

  IF auth.uid() <> (SELECT organizer_id FROM events WHERE id = v_event_id) THEN
    RAISE EXCEPTION 'Tylko organizator może zatwierdzić składy';
  END IF;

  -- Czyścimy poprzedni podział, żeby zatwierdzona propozycja była pełnym
  -- obrazem, a nie nakładką na stare przypisania.
  UPDATE event_participants SET team = NULL WHERE event_id = v_event_id;

  UPDATE event_participants ep
     SET team = pick.team
    FROM team_proposal_picks pick
   WHERE pick.proposal_id = p_proposal_id
     AND pick.participant_id = ep.id;

  UPDATE team_proposals SET status = 'accepted' WHERE id = p_proposal_id;
END;
$$;

GRANT EXECUTE ON FUNCTION accept_team_proposal(UUID) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 060_event_player_invites.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 060_event_player_invites.sql
--
-- Imienne zaproszenia na mecz kierowane do użytkowników Bojo.
--
-- Powód: dotąd jedynym sposobem ściągnięcia ekipy był link zaproszenia wklejony
-- na czacie. Kto go przewinął, nie dowiadywał się o meczu. Zaproszenie ma
-- wylądować w aplikacji zapraszanego, a nie w cudzym wątku na Messengerze.
--
-- Dlaczego nowa tabela, a nie wiersz w event_participants: pojemność meczu liczy
-- się po wierszach uczestników (is_reserve = false AND pending_approval = false).
-- Zaproszony NIE zajmuje miejsca. Wrzucenie zaproszeń tam wymagałoby dopisania
-- wyjątku do trzech niezależnych miejsc liczących pojemność (joinEvent, addGuest,
-- confirmFromMaybe) i było prostą drogą do rozjazdu między nimi.
--
-- Dlaczego nie istniejąca tabela event_invites (migracja 036): tamta trzyma
-- zaproszenia po ADRESIE E-MAIL z tokenem, ma email NOT NULL i nie jest przez
-- aplikację używana (lib/invites.ts nie jest nigdzie importowany). Tu chodzi
-- o zaproszenie konta, które już istnieje — inny klucz, inny cykl życia.

CREATE TABLE IF NOT EXISTS event_player_invites (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id     UUID NOT NULL REFERENCES events     ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  invited_by   UUID          REFERENCES auth.users ON DELETE SET NULL,
  -- Skąd wyszło zaproszenie — pozwala pokazać kontekst „z ekipy Środowa Liga".
  group_id     UUID          REFERENCES groups     ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Zaproszony odrzucił albo schował. Wiersz zostaje, żeby ponowne „zaproś
  -- grupę" nie wskrzeszało zaproszenia, które ktoś świadomie odrzucił.
  dismissed_at TIMESTAMPTZ,

  UNIQUE (event_id, user_id)
);

COMMENT ON TABLE  event_player_invites              IS 'Imienne zaproszenia na mecz. Nie zajmują miejsca w składzie.';
COMMENT ON COLUMN event_player_invites.dismissed_at IS 'Zaproszony odrzucił lub schował zaproszenie. Wiersz zostaje, żeby nie wróciło.';
COMMENT ON COLUMN event_player_invites.group_id     IS 'Grupa, z której poszło zaproszenie — tylko do wyświetlenia kontekstu.';

CREATE INDEX IF NOT EXISTS idx_event_player_invites_user
  ON event_player_invites (user_id) WHERE dismissed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_event_player_invites_event
  ON event_player_invites (event_id);

ALTER TABLE event_player_invites ENABLE ROW LEVEL SECURITY;

-- Widzi: zaproszony, organizator meczu, administrator.
DROP POLICY IF EXISTS "Invitee and organizer read invites" ON event_player_invites;
CREATE POLICY "Invitee and organizer read invites" ON event_player_invites FOR SELECT
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

-- Zaprasza: organizator, administrator albo ktoś już zapisany na ten mecz.
-- Uczestnik i tak może dziś rozesłać link zaproszenia (JoinCodePanel), więc
-- imienne zaproszenie nie daje mu nowej możliwości, tylko wygodę.
DROP POLICY IF EXISTS "Organizer and participants invite" ON event_player_invites;
CREATE POLICY "Organizer and participants invite" ON event_player_invites FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
    OR EXISTS (
      SELECT 1 FROM event_participants ep
      WHERE ep.event_id = event_player_invites.event_id
        AND ep.user_id = auth.uid()
        AND ep.pending_approval = false
    )
  );

-- Odrzucenie/schowanie robi wyłącznie zaproszony.
DROP POLICY IF EXISTS "Invitee dismisses own invite" ON event_player_invites;
CREATE POLICY "Invitee dismisses own invite" ON event_player_invites FOR UPDATE
  USING      (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Wycofać zaproszenie może organizator, administrator albo sam zaproszony.
DROP POLICY IF EXISTS "Organizer or invitee removes invite" ON event_player_invites;
CREATE POLICY "Organizer or invitee removes invite" ON event_player_invites FOR DELETE
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 061_fix_invite_select_policy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 061_fix_invite_select_policy.sql
--
-- Naprawa: „new row violates row-level security policy for table
-- event_player_invites" przy zapraszaniu przez UCZESTNIKA (nie organizatora).
--
-- Co się działo. `invitePlayers()` woła
--     .upsert(rows, …).select('id')
-- czyli w SQL: INSERT … RETURNING id. Postgres stosuje do wierszy zwracanych
-- przez RETURNING politykę SELECT — i gdy wiersz jej nie przejdzie, przerywa
-- całą operację błędem o naruszeniu RLS. Wygląda to na odrzucony zapis, choć
-- warunek INSERT (WITH CHECK) przeszedł bez zarzutu.
--
-- Polityka SELECT z migracji `060` przepuszczała tylko zaproszonego,
-- organizatora i administratora. Uczestnik zapraszający kolegę nie jest żadnym
-- z nich: nowy wiersz ma `user_id` = zapraszany, a nie on. Efekt — zaproszenie
-- powstawało w bazie tylko wtedy, gdy wysyłał je organizator.
--
-- Dlatego INSERT nie wymaga zmian; brakowało prawa do odczytu.
--
-- Przy okazji druga rzecz z tego samego korzenia: dialog „Zaproś z ekipy"
-- podpisuje „już zaproszony" na podstawie `getEventPlayerInvites()`. Uczestnik
-- nie widział cudzych zaproszeń, więc etykieta kłamała i dało się zaprosić
-- kogoś drugi raz. Uczestnicy meczu widzą teraz jego zaproszenia — to mniejsza
-- ekspozycja niż sam skład, który jest czytelny dla wszystkich
-- (`event_participants` ma SELECT USING (true) od migracji `002`).

DROP POLICY IF EXISTS "Invitee and organizer read invites" ON event_player_invites;

CREATE POLICY "Invitee, inviter and participants read invites" ON event_player_invites FOR SELECT
  USING (
    -- zaproszony
    user_id = auth.uid()
    -- kto wysłał (bez tego INSERT … RETURNING wywala się uczestnikowi)
    OR invited_by = auth.uid()
    -- organizator meczu
    OR EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    -- uczestnik tego meczu — żeby „już zaproszony" mówiło prawdę
    OR EXISTS (
      SELECT 1 FROM event_participants ep
      WHERE ep.event_id = event_player_invites.event_id
        AND ep.user_id = auth.uid()
        AND ep.pending_approval = false
    )
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 062_reserve_claim_notification.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 062: Powiadomienie o ofercie zwolnionego miejsca z rezerwy.
--
-- sync_reserve_claim (058) ustawia claim_offered_at, ale dotąd nikt się o tym
-- nie dowiadywał, dopóki rezerwowy sam nie wszedł na stronę meczu — funkcja
-- jest wołana tylko przy ładowaniu strony, nie ma crona ani pusha. Oferta
-- regularnie przepadała niezauważona, co podważa obietnicę „znajdź
-- brakujących graczy i nie odwołuj gry": rezerwowy nie dostawał sygnału.
--
-- Ta migracja dopisuje wpis do notifications (już używanej przez alerty gry,
-- 025_game_alerts.sql) w tym samym momencie, w którym oferta zostaje
-- ustawiona — bez nowego kanału dostawy, tylko istniejąca skrzynka w appce.
-- Wstawiane jest tylko w gałęzi, w której v_next_id był dotąd NULL (patrz
-- WHERE claim_offered_at IS NULL w zapytaniu niżej), więc jedna oferta =
-- jedno powiadomienie, bez duplikatów przy kolejnych wywołaniach.

CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max          INT;
  v_hours        SMALLINT;
  v_started      BOOLEAN;
  v_title        TEXT;
  v_sport        TEXT;
  v_taken        INT;
  v_active_offer INT;
  v_next_id      UUID;
  v_next_user    UUID;
BEGIN
  SELECT max_players,
         reserve_claim_hours,
         (event_date + event_time)::timestamp <= now() OR status = 'cancelled',
         coalesce(title, sport),
         sport
    INTO v_max, v_hours, v_started, v_title, v_sport
    FROM events
   WHERE id = p_event_id;

  IF v_max IS NULL OR v_started THEN
    RETURN; -- brak wydarzenia albo już się zaczęło/odwołane — nie ruszamy kolejki
  END IF;

  -- 1. Wygasłe oferty: przepuszczone, miejsce wraca do puli.
  UPDATE event_participants
     SET claim_passed = true,
         claim_offered_at = NULL
   WHERE event_id = p_event_id
     AND claim_offered_at IS NOT NULL
     AND claim_offered_at + (v_hours || ' hours')::interval <= now();

  -- 2. Ile miejsc realnie zajętych (ta sama definicja co w joinEvent).
  SELECT count(*) INTO v_taken
    FROM event_participants
   WHERE event_id = p_event_id
     AND is_reserve = false
     AND pending_approval = false
     AND rsvp <> 'maybe';

  SELECT count(*) INTO v_active_offer
    FROM event_participants
   WHERE event_id = p_event_id
     AND claim_offered_at IS NOT NULL;

  -- Miejsce pod aktywną ofertą jest zarezerwowane — nie oferujemy go drugi raz.
  IF v_taken + v_active_offer >= v_max THEN
    RETURN;
  END IF;

  -- 3. Zaproponuj miejsce pierwszej osobie w kolejce.
  SELECT id, user_id INTO v_next_id, v_next_user
    FROM event_participants
   WHERE event_id = p_event_id
     AND is_reserve = true
     AND claim_passed = false
     AND claim_offered_at IS NULL
     AND pending_approval = false
     AND rsvp <> 'maybe'
     AND user_id IS NOT NULL   -- gość bez konta nie kliknie „Wchodzę"
   ORDER BY created_at
   LIMIT 1;

  IF v_next_id IS NOT NULL THEN
    UPDATE event_participants
       SET claim_offered_at = now()
     WHERE id = v_next_id;

    INSERT INTO notifications (user_id, type, title, body, event_id)
    VALUES (
      v_next_user,
      'reserve_claim_offered',
      'Zwolniło się miejsce!',
      'Masz ' || v_hours || ' godz. na potwierdzenie udziału w „' || v_title || '” (' || v_sport || ').',
      p_event_id
    );
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 063_field_comments.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 063_field_comments.sql
--
-- Komentarze pod obiektem z katalogu boisk.
--
-- Po co osobna tabela zamiast doklejenia do `event_comments`. Tamte komentarze
-- należą do jednego meczu i znikają razem z nim (`ON DELETE CASCADE`).
-- Komentarz pod boiskiem żyje dłużej niż każdy pojedynczy mecz i mówi
-- o miejscu: „bramki bez siatek", „brama od strony parkingu zamknięta po 20",
-- „nawierzchnia sztuczna, nie trawa". Wspólna tabela z kolumną „na co wskazuje"
-- oznaczałaby, że każde zapytanie o komentarze meczu musi pamiętać o filtrze,
-- a polityki RLS obsłużyć oba przypadki naraz.
--
-- Kształt celowo bliźniaczy do `event_comments` z migracji `026`: ta sama
-- długość, to samo miękkie kasowanie, te same reguły dostępu. Dzięki temu
-- komponent i funkcje w `lib/` czyta się jak kopię tamtych, bo nią są.

CREATE TABLE IF NOT EXISTS field_comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id   uuid NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  user_name  text NOT NULL,
  body       text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Strona boiska pobiera komentarze po `field_id` i sortuje po dacie.
CREATE INDEX IF NOT EXISTS idx_field_comments_field
  ON field_comments (field_id, created_at)
  WHERE deleted_at IS NULL;

ALTER TABLE field_comments ENABLE ROW LEVEL SECURITY;

-- Czyta każdy, także niezalogowany: strony boisk są publiczne i mają sens
-- w wynikach wyszukiwania razem z tym, co ludzie o obiekcie napisali.
DROP POLICY IF EXISTS "field_comments_select" ON field_comments;
CREATE POLICY "field_comments_select" ON field_comments FOR SELECT
  USING (deleted_at IS NULL);

-- Pisze zalogowany, wyłącznie we własnym imieniu.
DROP POLICY IF EXISTS "field_comments_insert" ON field_comments;
CREATE POLICY "field_comments_insert" ON field_comments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Kasuje miękko tylko autor. Administrator ma osobną ścieżkę: `is_admin`
-- w `profiles` — bez tego moderacja obraźliwego wpisu wymagałaby wejścia
-- do SQL Editora.
DROP POLICY IF EXISTS "field_comments_update" ON field_comments;
CREATE POLICY "field_comments_update" ON field_comments FOR UPDATE
  USING (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  )
  WITH CHECK (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 064_usun_statusy_uczestnika.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 064_usun_statusy_uczestnika.sql
--
-- Usuwa oś „status uczestnika" (`zaproszony` / `potwierdzony` / `odrzucony` /
-- `brak_odpowiedzi`) razem ze śledzeniem obecności, które było jej jedynym
-- interfejsem.
--
-- Dlaczego. Bojo opisuje relację gracza do meczu DWOMA polami, które liczymy
-- przy każdym zapisie: `pending_approval` (czy organizator już przepuścił)
-- oraz `rsvp` (`yes` = gram, `maybe` = obserwuję). Kolumna `status` opowiadała
-- tę samą historię trzeci raz, własnym słownikiem, i nikt jej nie utrzymywał
-- w zgodzie z tamtymi dwoma: gracz mógł być `potwierdzony` i jednocześnie
-- czekać na akceptację. Organizator dostawał listę rozwijaną, która niczego
-- nie zmieniała poza samą sobą.
--
-- `events.track_attendance` włączało sekcję „Potwierdzenia" i nic poza tym,
-- więc po usunięciu statusów nie ma czego włączać.
--
-- Kolumny są kasowane, nie ukrywane. Zostawiona kolumna, której nikt nie pisze,
-- po kilku miesiącach wygląda jak dane — a jest śmieciem sprzed decyzji.

ALTER TABLE event_participants DROP COLUMN IF EXISTS status;
ALTER TABLE event_participants DROP COLUMN IF EXISTS confirmed_at;

ALTER TABLE events DROP COLUMN IF EXISTS track_attendance;


-- ─────────────────────────────────────────────────────────────────────────
-- 065_powiadomienia_akceptacja_termin.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 065_powiadomienia_akceptacja_termin.sql
--
-- Powiadomienia dla dwóch zdarzeń, o których gracz dotąd nie miał jak się
-- dowiedzieć: organizator zaakceptował jego zapis oraz mecz zmienił termin.
--
-- Dlaczego wyzwalacze, a nie kod aplikacji. Tabela `notifications` ma politykę
-- INSERT tylko dla własnych wierszy — i słusznie, bo inaczej dowolny użytkownik
-- mógłby wpisać komukolwiek cokolwiek do skrzynki. Powiadomienie zawsze pisze
-- się KOMU INNEMU niż ten, kto wywołał akcję: akceptuje organizator, a wpis
-- dostaje gracz. Wyzwalacz z SECURITY DEFINER jest jedynym miejscem, w którym
-- można to zrobić bez otwierania tabeli na oścież. Przy okazji działa niezależnie
-- od tego, którędy zmiana przyszła — z aplikacji, z panelu Supabase czy ze
-- skryptu.
--
-- Kanał: skrzynka w aplikacji, ta sama co alerty o grach (`025`) i oferta
-- zwolnionego miejsca (`062`). E-mail i SMS to osobna decyzja i osobna migracja;
-- struktura wpisu jest już taka, żeby dało się z niej złożyć wiadomość.

-- ---------------------------------------------------------------------------
-- 1. Organizator zaakceptował zapis
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION powiadom_o_akceptacji()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tytul TEXT;
BEGIN
  -- Tylko przejście „czeka" → „przyjęty". Bez tego warunku każda inna zmiana
  -- w wierszu (drużyna, płatność, przejście na rezerwę) słałaby powiadomienie.
  IF NEW.user_id IS NULL
     OR OLD.pending_approval IS NOT TRUE
     OR NEW.pending_approval IS NOT FALSE THEN
    RETURN NEW;
  END IF;

  SELECT coalesce(title, sport) INTO v_tytul FROM events WHERE id = NEW.event_id;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  VALUES (
    NEW.user_id,
    'zapis_zaakceptowany',
    'Jesteś w składzie',
    'Organizator przyjął Twój zapis na mecz: ' || coalesce(v_tytul, 'mecz') || '.',
    NEW.event_id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_akceptacji ON event_participants;
CREATE TRIGGER trg_powiadom_o_akceptacji
  AFTER UPDATE ON event_participants
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_akceptacji();

-- ---------------------------------------------------------------------------
-- 2. Zmiana terminu meczu
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION powiadom_o_zmianie_terminu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tytul TEXT;
BEGIN
  IF NEW.event_date IS NOT DISTINCT FROM OLD.event_date
     AND NEW.event_time IS NOT DISTINCT FROM OLD.event_time THEN
    RETURN NEW;
  END IF;

  v_tytul := coalesce(NEW.title, NEW.sport);

  -- Dostają wszyscy związani z meczem, także rezerwowi i obserwujący: zmiana
  -- terminu unieważnia ich plany tak samo jak plany grających. Organizator nie,
  -- bo to on ją wprowadził.
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT p.user_id,
         'zmiana_terminu',
         'Zmiana terminu meczu',
         'Nowy termin: ' || to_char(NEW.event_date, 'DD.MM') || ', godz. '
           || to_char(NEW.event_time, 'HH24:MI') || ' — ' || coalesce(v_tytul, 'mecz') || '.',
         NEW.id
    FROM event_participants p
   WHERE p.event_id = NEW.id
     AND p.user_id IS NOT NULL
     AND p.user_id <> NEW.organizer_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_zmianie_terminu ON events;
CREATE TRIGGER trg_powiadom_o_zmianie_terminu
  AFTER UPDATE ON events
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_zmianie_terminu();


-- ─────────────────────────────────────────────────────────────────────────
-- 066_przejecie_wpisu_goscia.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 066_przejecie_wpisu_goscia.sql
--
-- Pozwala osobie dopisanej ręcznie jako gość przejąć swój wpis po założeniu
-- konta — zamiast zaczynać od zera i mieć w składzie dwie pozycje o tym samym
-- imieniu.
--
-- Problem. Organizator dopisuje „Marek" i tyle: wpis nie ma `user_id`, więc
-- nie należy do nikogo. Marek zakłada konto, dołącza — i w składzie jest teraz
-- „Marek" (gość) oraz „Marek Nowak" (konto). Organizator musi ręcznie usunąć
-- jednego, a historia gier Marka zaczyna się od pustej karty.
--
-- Dlaczego token, a nie samo dopasowanie po imieniu. Imię nie jest tożsamością:
-- na osiedlowym meczu bywa trzech Marków, a przejęcie cudzego wpisu oznacza
-- przejęcie cudzego miejsca w składzie i cudzej historii. Token jest losowy,
-- jednorazowy i wędruje kanałem, który wybrał organizator (SMS, czat) — kto go
-- ma, dostał go od osoby, która wie, kogo dopisała.
--
-- Przejęcie robi funkcja z SECURITY DEFINER, bo wpis gościa z definicji nie
-- należy jeszcze do nikogo — żadna polityka RLS oparta na `auth.uid()` nie
-- mogłaby go przepuścić.

ALTER TABLE event_participants
  ADD COLUMN IF NOT EXISTS claim_token uuid,
  ADD COLUMN IF NOT EXISTS claimed_at  timestamptz;

-- Token służy do wyszukania jednego wiersza — bez indeksu byłoby to skanowanie
-- całej tabeli przy każdym kliknięciu w link.
CREATE UNIQUE INDEX IF NOT EXISTS idx_participants_claim_token
  ON event_participants (claim_token)
  WHERE claim_token IS NOT NULL;

-- Token powstaje sam przy dopisywaniu gościa. Gdyby zakładał go frontend,
-- losowość zależałaby od przeglądarki, a starsze wpisy zostałyby bez tokenu.
CREATE OR REPLACE FUNCTION nadaj_token_gosciowi()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.is_guest AND NEW.user_id IS NULL AND NEW.claim_token IS NULL THEN
    NEW.claim_token := gen_random_uuid();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_nadaj_token_gosciowi ON event_participants;
CREATE TRIGGER trg_nadaj_token_gosciowi
  BEFORE INSERT ON event_participants
  FOR EACH ROW
  EXECUTE FUNCTION nadaj_token_gosciowi();

-- Tokeny dla gości dopisanych przed tą migracją.
UPDATE event_participants
   SET claim_token = gen_random_uuid()
 WHERE is_guest AND user_id IS NULL AND claim_token IS NULL;

-- ---------------------------------------------------------------------------
-- Podgląd zaproszenia — co zobaczy klikający, zanim się zaloguje
-- ---------------------------------------------------------------------------
-- Zwraca tylko to, co potrzebne do decyzji „czy to o mnie": imię z wpisu oraz
-- mecz. Nie zwraca składu ani niczego o innych uczestnikach.
CREATE OR REPLACE FUNCTION podejrzyj_wpis_goscia(p_token uuid)
RETURNS TABLE (
  imie        text,
  event_id    uuid,
  tytul       text,
  data_meczu  date,
  godzina     time,
  miejsce     text,
  juz_przejety boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.name,
         e.id,
         coalesce(e.title, e.sport),
         e.event_date,
         e.event_time,
         e.field_name,
         (p.claimed_at IS NOT NULL OR p.user_id IS NOT NULL)
    FROM event_participants p
    JOIN events e ON e.id = p.event_id
   WHERE p.claim_token = p_token;
$$;

-- ---------------------------------------------------------------------------
-- Przejęcie wpisu
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION przejmij_wpis_goscia(p_token uuid, p_nazwa text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id       uuid;
  v_event    uuid;
  v_zajety   boolean;
  v_duplikat boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Musisz być zalogowany, żeby przejąć wpis.';
  END IF;

  SELECT id, event_id, (claimed_at IS NOT NULL OR user_id IS NOT NULL)
    INTO v_id, v_event, v_zajety
    FROM event_participants
   WHERE claim_token = p_token;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Nieznany albo nieaktualny link.';
  END IF;

  -- Token jest jednorazowy. Bez tego drugi kliknięty link przepisywałby wpis
  -- na kolejną osobę, cicho odbierając go pierwszej.
  IF v_zajety THEN
    RAISE EXCEPTION 'Ten wpis został już przejęty.';
  END IF;

  -- Kto jest już w tym meczu na własnym koncie, nie może dobrać sobie drugiego
  -- miejsca przez wpis gościa.
  SELECT EXISTS (
    SELECT 1 FROM event_participants
     WHERE event_id = v_event AND user_id = auth.uid()
  ) INTO v_duplikat;

  IF v_duplikat THEN
    RAISE EXCEPTION 'Jesteś już zapisany na ten mecz na swoim koncie.';
  END IF;

  UPDATE event_participants
     SET user_id    = auth.uid(),
         is_guest   = false,
         name       = coalesce(nullif(trim(p_nazwa), ''), name),
         claimed_at = now(),
         claim_token = NULL
   WHERE id = v_id;

  RETURN v_event;
END;
$$;

REVOKE ALL ON FUNCTION podejrzyj_wpis_goscia(uuid) FROM public;
REVOKE ALL ON FUNCTION przejmij_wpis_goscia(uuid, text) FROM public;
GRANT EXECUTE ON FUNCTION podejrzyj_wpis_goscia(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION przejmij_wpis_goscia(uuid, text) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 067_powiadomienie_o_zaproszeniu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 067_powiadomienie_o_zaproszeniu.sql
--
-- Imienne zaproszenie na mecz nie tworzyło powiadomienia. Zaproszony widział je
-- wyłącznie wchodząc na stronę główną Bojo — czyli dokładnie wtedy, gdy i tak
-- by je zobaczył. Dzwonek pokazywał zero, mimo trzech czekających zaproszeń.
--
-- Powiadomienia (`025`) powstały wcześniej niż zaproszenia (`060`) i nikt ich
-- wtedy nie połączył. Ta migracja to naprawia oraz uzupełnia wpisy dla zaproszeń,
-- które już czekają w bazie — inaczej naprawa działałaby dopiero od następnego
-- zaproszenia, a te dzisiejsze zostałyby niewidoczne na zawsze.

CREATE OR REPLACE FUNCTION powiadom_o_zaproszeniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tytul     TEXT;
  v_data      DATE;
  v_godzina   TIME;
  v_kto       TEXT;
BEGIN
  SELECT coalesce(e.title, e.sport), e.event_date, e.event_time
    INTO v_tytul, v_data, v_godzina
    FROM events e
   WHERE e.id = NEW.event_id;

  SELECT p.display_name INTO v_kto FROM profiles p WHERE p.id = NEW.invited_by;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  VALUES (
    NEW.user_id,
    'zaproszenie_na_mecz',
    coalesce(v_kto || ' zaprasza Cię na mecz', 'Zaproszenie na mecz'),
    coalesce(v_tytul, 'Mecz') || ' — ' || to_char(v_data, 'DD.MM')
      || ', godz. ' || to_char(v_godzina, 'HH24:MI') || '.',
    NEW.event_id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_zaproszeniu ON event_player_invites;
CREATE TRIGGER trg_powiadom_o_zaproszeniu
  AFTER INSERT ON event_player_invites
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_zaproszeniu();

-- ---------------------------------------------------------------------------
-- Uzupełnienie zaległych zaproszeń
-- ---------------------------------------------------------------------------
-- Tylko te, które wciąż na coś czekają: nieodrzucone i dotyczące meczu, który
-- się jeszcze nie odbył. Powiadomienie o zaproszeniu na mecz sprzed tygodnia
-- byłoby hałasem, nie informacją.
--
-- `NOT EXISTS` chroni przed powtórką, gdyby migracja poszła drugi raz.
INSERT INTO notifications (user_id, type, title, body, event_id, created_at)
SELECT i.user_id,
       'zaproszenie_na_mecz',
       coalesce(p.display_name || ' zaprasza Cię na mecz', 'Zaproszenie na mecz'),
       coalesce(e.title, e.sport) || ' — ' || to_char(e.event_date, 'DD.MM')
         || ', godz. ' || to_char(e.event_time, 'HH24:MI') || '.',
       i.event_id,
       i.created_at
  FROM event_player_invites i
  JOIN events e ON e.id = i.event_id
  LEFT JOIN profiles p ON p.id = i.invited_by
 WHERE i.dismissed_at IS NULL
   AND e.status = 'active'
   AND (e.event_date + e.event_time)::timestamp > now()
   AND NOT EXISTS (
     SELECT 1 FROM notifications n
      WHERE n.user_id = i.user_id
        AND n.event_id = i.event_id
        AND n.type = 'zaproszenie_na_mecz'
   );


-- ─────────────────────────────────────────────────────────────────────────
-- 068_osm_tagi_i_otoczenie.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 068_osm_tagi_i_otoczenie.sql
--
-- Surowe tagi OpenStreetMap, metadane wpisu i otoczenie obiektu.
--
-- Dlaczego jedna kolumna JSON zamiast dwudziestu kolumn. Importer czytał
-- kilkanaście tagów i resztę wyrzucał. Każde późniejsze „dorzućmy jeszcze X"
-- oznaczało nową kolumnę, nową migrację i PONOWNY IMPORT CAŁEGO KRAJU: pobranie
-- kilkunastu plików po 100–200 MB i godziny przetwarzania, żeby odzyskać dane,
-- które już raz mieliśmy w pamięci. `osm_tags` zapisuje komplet raz; decyzję,
-- co z tego pokazać, podejmujemy potem zwykłym SQL-em.
--
-- Kolumny osobne dostają tylko te rzeczy, po których chcemy FILTROWAĆ na mapie
-- — filtr po polu JSON nie skorzysta z indeksu tak dobrze jak kolumna, a lista
-- boisk ma być szybka przy dziesiątkach tysięcy wierszy.

ALTER TABLE fields
  -- Komplet tagów obiektu z OSM, bez interpretacji. Źródło prawdy dla wszystkiego,
  -- czego jeszcze nie wyciągnęliśmy do osobnej kolumny.
  ADD COLUMN IF NOT EXISTS osm_tags        JSONB,
  -- Kiedy ktokolwiek edytował ten obiekt w OSM. UWAGA przy interpretacji: brak
  -- edycji nie znaczy „nieaktualne". Boisko zmapowane w 2014 i od tego czasu
  -- nietknięte najczęściej dalej tam jest — po prostu nikt nie miał czego
  -- poprawiać. Ta data mówi o AKTYWNOŚCI MAPERÓW, nie o stanie boiska.
  ADD COLUMN IF NOT EXISTS osm_updated_at  TIMESTAMPTZ,
  -- Ile razy obiekt był edytowany. Wysoka liczba = ktoś go pilnuje.
  ADD COLUMN IF NOT EXISTS osm_version     INT,
  -- `check_date` / `survey:date` — jedyny tag, który znaczy „ktoś to sprawdził
  -- w terenie tego dnia". Rzadki, ale gdy jest, wart więcej niż cała reszta.
  ADD COLUMN IF NOT EXISTS osm_checked_at  DATE,

  -- --- cechy, po których filtrujemy ---
  ADD COLUMN IF NOT EXISTS is_covered      BOOLEAN,   -- zadaszone (covered/indoor)
  ADD COLUMN IF NOT EXISTS reservation     TEXT,      -- required | recommended | no
  ADD COLUMN IF NOT EXISTS operator_kind   TEXT,      -- public | private | government | community…
  ADD COLUMN IF NOT EXISTS hoops           INT,       -- liczba koszy
  ADD COLUMN IF NOT EXISTS seasonal        TEXT,      -- np. winter — lodowiska, plażówki
  ADD COLUMN IF NOT EXISTS surveillance    BOOLEAN,   -- monitoring
  ADD COLUMN IF NOT EXISTS wheelchair      TEXT,      -- yes | limited | no

  -- --- otoczenie: liczone złączeniem przestrzennym przy imporcie ---
  -- Odpowiada na pytania, których gracz nie zada wprost, a które decydują
  -- o wyborze boiska: gdzie zaparkuję, jak dojadę bez auta.
  ADD COLUMN IF NOT EXISTS parking_m       INT,       -- odległość do parkingu w metrach
  ADD COLUMN IF NOT EXISTS transit_m       INT,       -- odległość do przystanku
  ADD COLUMN IF NOT EXISTS toilets_m       INT,       -- odległość do toalety publicznej

  -- Ile boisk leży w tym samym obiekcie nadrzędnym (szkoła, ośrodek). Pozwala
  -- powiedzieć „kompleks 3 boisk" zamiast pokazywać trzy osobne pinezki bez
  -- związku.
  ADD COLUMN IF NOT EXISTS siblings        INT,

  -- Alternatywne nazwy z OSM. Ludzie szukają „Orlik na Górczynie", a nie nazwy
  -- z tabliczki przy wejściu.
  ADD COLUMN IF NOT EXISTS alt_names       TEXT[];

COMMENT ON COLUMN fields.osm_tags       IS 'Surowe tagi OSM. Źródło prawdy dla pól jeszcze nie wyciągniętych do kolumn.';
COMMENT ON COLUMN fields.osm_updated_at IS 'Ostatnia edycja w OSM. Mówi o aktywności maperów, NIE o aktualności boiska.';
COMMENT ON COLUMN fields.osm_checked_at IS 'check_date/survey:date — ktoś zweryfikował obiekt w terenie tego dnia.';
COMMENT ON COLUMN fields.siblings       IS 'Ile boisk w tym samym obiekcie nadrzędnym (kompleks).';

-- Indeksy tylko tam, gdzie filtruje mapa. Częściowe, bo większość obiektów
-- będzie miała NULL i nie ma sensu ich indeksować.
CREATE INDEX IF NOT EXISTS idx_fields_covered   ON fields (is_covered)   WHERE is_covered = true;
CREATE INDEX IF NOT EXISTS idx_fields_operator  ON fields (operator_kind) WHERE operator_kind IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fields_osm_dates ON fields (osm_updated_at) WHERE osm_updated_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fields_osm_tags  ON fields USING GIN (osm_tags);


-- ─────────────────────────────────────────────────────────────────────────
-- 069_skupiska_na_mapie.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 069_skupiska_na_mapie.sql
--
-- Agregacja obiektów dla oddalonych widoków mapy.
--
-- Problem, który to rozwiązuje. Mapa pobiera dziś wszystkie publiczne obiekty
-- naraz. Przy Poznaniu i lubelskiem to ~2 tys. wierszy i da się z tym żyć.
-- Po imporcie całego kraju będzie ich kilkadziesiąt tysięcy, a wtedy bolą dwie
-- rzeczy naraz: transfer oraz to, że Leaflet musi utworzyć w przeglądarce
-- tyleż obiektów markerów, żeby zaraz zwinąć je w klastry.
--
-- Rozwiązanie: przy oddaleniu nie wysyłamy obiektów, tylko LICZBY W SIATCE.
-- Baza grupuje po komórce, zwraca środek ciężkości i liczność. Zamiast
-- 40 tysięcy wierszy przychodzi kilkaset, a przeglądarka rysuje z nich kółka
-- z liczbami — czyli dokładnie to, co i tak zobaczyłby użytkownik.
--
-- Dlaczego siatka na szerokości i długości, a nie PostGIS. Nie mamy rozszerzenia
-- PostGIS, a do zliczania w kwadratach nie jest potrzebne: `floor(lat / krok)`
-- wystarczy. Zniekształcenie przy dużych szerokościach geograficznych nie ma
-- znaczenia — Polska mieści się w wąskim pasie, a to i tak tylko wizualne
-- skupisko, nie pomiar.

CREATE OR REPLACE FUNCTION mapa_skupiska(
  p_lat_min DOUBLE PRECISION,
  p_lat_max DOUBLE PRECISION,
  p_lng_min DOUBLE PRECISION,
  p_lng_max DOUBLE PRECISION,
  p_krok    DOUBLE PRECISION,
  p_sporty  TEXT[] DEFAULT NULL,
  p_typy    TEXT[] DEFAULT NULL
)
RETURNS TABLE (
  lat    DOUBLE PRECISION,
  lng    DOUBLE PRECISION,
  ile    BIGINT,
  sporty TEXT[]
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT avg(f.lat)::DOUBLE PRECISION,
         avg(f.lng)::DOUBLE PRECISION,
         count(*),
         -- Sporty w komórce — kolor kółka bierze się z tego, co w niej jest.
         -- Ograniczone do pięciu, bo ikona i tak pokazuje najwyżej kilka.
         (array_agg(DISTINCT s))[1:5]
    FROM fields f
    CROSS JOIN LATERAL unnest(f.sport) AS s
   WHERE f.map_visibility = 'public'
     AND f.lat IS NOT NULL AND f.lng IS NOT NULL
     AND f.lat BETWEEN p_lat_min AND p_lat_max
     AND f.lng BETWEEN p_lng_min AND p_lng_max
     AND (p_sporty IS NULL OR f.sport && p_sporty)
     AND (p_typy   IS NULL OR f.venue_type = ANY(p_typy))
   GROUP BY floor(f.lat / p_krok), floor(f.lng / p_krok)
$$;

COMMENT ON FUNCTION mapa_skupiska IS
  'Liczby obiektów w komórkach siatki dla oddalonych widoków mapy — zamiast tysięcy wierszy.';

-- Indeks pod zapytanie po prostokącie. Częściowy, bo mapa pyta wyłącznie
-- o obiekty publiczne, a te są mniejszością całego katalogu.
CREATE INDEX IF NOT EXISTS idx_fields_mapa_bbox
  ON fields (lat, lng)
  WHERE map_visibility = 'public';

REVOKE ALL ON FUNCTION mapa_skupiska(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION,
                                     DOUBLE PRECISION, DOUBLE PRECISION, TEXT[], TEXT[]) FROM public;
GRANT EXECUTE ON FUNCTION mapa_skupiska(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION,
                                        DOUBLE PRECISION, DOUBLE PRECISION, TEXT[], TEXT[])
  TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 070_powiadomienia_odwolanie_i_profil.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 070_powiadomienia_odwolanie_i_profil.sql
--
-- Dwa zdarzenia, o których użytkownik dotąd nie miał jak się dowiedzieć.
--
-- 1. ODWOŁANIE MECZU BYŁO CICHE. `cancelEvent()` (lib/events.ts) zmieniało
--    `status` i logowało aktywność — i tyle. Uczestnik dowiadywał się o tym
--    WYŁĄCZNIE wchodząc na stronę meczu i widząc czerwony baner. Kto nie wszedł,
--    przyjeżdżał na boisko. To jedyne miejsce, w którym Bojo było obiektywnie
--    gorsze od zwykłej wiadomości na czacie — i najgorsze możliwe, bo dotyczy
--    zaufania do narzędzia („czy oni w ogóle będą wiedzieć?").
--
-- 2. KONTO BEZ NAZWY publikuje mecz pod nazwą wyprowadzoną z adresu e-mail.
--    Rejestracja e-mailem wymaga już imienia i nazwiska (walidacja w AuthForm),
--    ale konto z Google, którego profil nie niesie `full_name`, wciąż wpada
--    w ten przypadek. Powiadomienie kieruje takiego człowieka do /profil.
--
-- Dlaczego wyzwalacze, a nie kod aplikacji — powód identyczny jak w migracji
-- `065`: tabela `notifications` (migracja `025`) ma politykę SELECT i UPDATE dla
-- własnych wierszy i NIE MA ŻADNEJ polityki INSERT. Przeglądarka nie może więc
-- wpisać powiadomienia nikomu, nawet sobie. Funkcja `SECURITY DEFINER` jest
-- jedynym miejscem, w którym da się to zrobić bez otwierania tabeli na oścież.
-- Przy okazji działa niezależnie od tego, którędy przyszła zmiana — z aplikacji,
-- z panelu Supabase czy ze skryptu.
--
-- Kanał: skrzynka w aplikacji (dzwonek), ta sama co `025`, `062`, `065` i `067`.

-- ---------------------------------------------------------------------------
-- 1. Organizator odwołał mecz
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION powiadom_o_odwolaniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tytul TEXT;
BEGIN
  -- Wyłącznie przejście „cokolwiek innego" → „odwołany". Przywrócenie meczu
  -- (`cancelled` → `active`) nie wysyła nic: to nie jest zła wiadomość, a przy
  -- okazji ratuje przed dublem, gdyby organizator odwołał i przywrócił dwa razy.
  IF NEW.status <> 'cancelled' OR OLD.status IS NOT DISTINCT FROM 'cancelled' THEN
    RETURN NEW;
  END IF;

  v_tytul := coalesce(NEW.title, NEW.sport);

  -- Dostają wszyscy związani z meczem, także rezerwowi i obserwujący —
  -- odwołanie unieważnia ich plany dokładnie tak samo jak plany grających.
  -- Organizator nie, bo to on je wprowadził. Goście bez konta odpadają sami
  -- (`user_id IS NULL`); ich powiadomi ten, kto ich dopisał.
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT p.user_id,
         'mecz_odwolany',
         'Mecz odwołany',
         coalesce(v_tytul, 'Mecz') || ' — ' || to_char(NEW.event_date, 'DD.MM')
           || ', godz. ' || to_char(NEW.event_time, 'HH24:MI')
           || '. Organizator odwołał ten mecz.',
         NEW.id
    FROM event_participants p
   WHERE p.event_id = NEW.id
     AND p.user_id IS NOT NULL
     AND p.user_id <> NEW.organizer_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_odwolaniu ON events;
CREATE TRIGGER trg_powiadom_o_odwolaniu
  AFTER UPDATE ON events
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_odwolaniu();

-- ---------------------------------------------------------------------------
-- 2. Nowe konto bez imienia i nazwiska
-- ---------------------------------------------------------------------------
-- Kolejność względem `on_auth_user_created` (migracja `022`, zakłada wiersz
-- w `profiles`): PostgreSQL odpala wyzwalacze tego samego zdarzenia w kolejności
-- alfabetycznej nazw, a `on_auth_user_created` < `trg_powiadom_o_braku_nazwy`,
-- więc profil powstaje pierwszy. Nie zależymy od tego — piszemy tylko do
-- `notifications` — ale zapisujemy, żeby nikt nie musiał tego wyprowadzać.
--
-- Klucz obcy `notifications.user_id → auth.users` jest spełniony, bo wyzwalacz
-- jest AFTER INSERT na tym samym wierszu.
CREATE OR REPLACE FUNCTION powiadom_o_braku_nazwy()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF btrim(coalesce(
       NEW.raw_user_meta_data ->> 'display_name',
       NEW.raw_user_meta_data ->> 'full_name',
       NEW.raw_user_meta_data ->> 'name',
       '')) <> '' THEN
    RETURN NEW;
  END IF;

  INSERT INTO notifications (user_id, type, title, body)
  VALUES (
    NEW.id,
    'uzupelnij_profil',
    'Uzupełnij swoje imię',
    'Gracze zobaczą Cię pod nazwą wyprowadzoną z adresu e-mail. Wpisz imię i nazwisko w profilu.'
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_braku_nazwy ON auth.users;
CREATE TRIGGER trg_powiadom_o_braku_nazwy
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_braku_nazwy();

-- ŚWIADOMIE BEZ UZUPEŁNIANIA WSTECZ. Konta, które już istnieją, obsługuje baner
-- na pulpicie (`components/home/dashboard/UzupelnijProfilBanner.tsx`) — pokazuje
-- się każdemu bez nazwy, nie tylko nowym. Wysłanie powiadomienia wszystkim
-- zaległym kontom naraz byłoby hałasem w skrzynce, nie informacją.


-- ─────────────────────────────────────────────────────────────────────────
-- 071_wymagaj_pelnej_nazwy_w_powiadomieniu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 071_wymagaj_pelnej_nazwy_w_powiadomieniu.sql
--
-- `powiadom_o_braku_nazwy()` (migracja 070) sprawdzał, czy KTÓREKOLWIEK z pól
-- display_name/full_name/name jest niepuste. Google OAuth zawsze wypełnia
-- full_name/name danymi z profilu Google, więc ten check praktycznie nigdy nie
-- wykrywał braku — powiadomienie „Uzupełnij swoje imię” nie odpalało się dla
-- kont z Google. Front-end ma już dokładnie ten sam problem naprawiony w
-- `profileName.ts` (`isPelneImie()` zamiast usuniętego `brakNazwy()`) — to jest
-- odpowiednik tej naprawy po stronie wyzwalacza, żeby oba mechanizmy (baner na
-- pulpicie i powiadomienie w dzwonku) mierzyły tym samym miernikiem: co
-- najmniej dwa człony nazwy, każdy ≥2 znaki. Bez pełnej parzystości z regexem
-- TS (klasy liter Unicode) — to wystarczające przybliżenie dla jednorazowego
-- powiadomienia przy rejestracji.
CREATE OR REPLACE FUNCTION powiadom_o_braku_nazwy()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nazwa TEXT;
  v_czlony TEXT[];
BEGIN
  v_nazwa := btrim(coalesce(
    NEW.raw_user_meta_data ->> 'display_name',
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'name',
    ''
  ));
  v_czlony := array_remove(regexp_split_to_array(v_nazwa, '\s+'), '');

  IF array_length(v_czlony, 1) >= 2
     AND (SELECT bool_and(char_length(c) >= 2) FROM unnest(v_czlony) c) THEN
    RETURN NEW;
  END IF;

  INSERT INTO notifications (user_id, type, title, body)
  VALUES (
    NEW.id,
    'uzupelnij_profil',
    'Uzupełnij swoje imię',
    'Gracze zobaczą Cię pod nazwą wyprowadzoną z adresu e-mail. Wpisz imię i nazwisko w profilu.'
  );

  RETURN NEW;
END;
$$;

-- Wyzwalacz już istnieje z migracji 070 i wskazuje na tę samą nazwę funkcji —
-- CREATE OR REPLACE wystarczy, nie trzeba go przetwarzać ponownie.


-- ─────────────────────────────────────────────────────────────────────────
-- 072_brakujace_powiadomienia.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 072_brakujace_powiadomienia.sql
--
-- Dwie luki potwierdzone czytaniem kodu, nie tylko zgłoszeniem: zdarzenia,
-- o których zainteresowany dotąd nie miał jak się dowiedzieć bez wejścia na
-- stronę meczu/grupy na chybił trafił.
--
-- 1. ORGANIZATOR NIE WIDZIAŁ, ŻE KTOŚ CZEKA NA AKCEPTACJĘ. Włączenie
--    "Wymagaj akceptacji" (`events.require_approval`) sprawia, że zapis
--    (`event_participants.pending_approval = true`) nie wchodzi do składu
--    automatycznie — ale nic nie mówiło organizatorowi, że w ogóle ktoś
--    czeka. Jedyny sposób, żeby się dowiedzieć: wejść na stronę meczu i
--    sprawdzić panel "Prośby o dołączenie".
--
-- 2. CZŁONKOWIE GRUPY NIE WIDZIELI NOWEGO MECZU W GRUPIE. Dodanie meczu do
--    grupy (`events.group_id`) nie powiadamiało nikogo poza samym faktem,
--    że mecz pojawi się na stronie grupy — trzeba było na nią wejść, żeby
--    się dowiedzieć.
--
-- Wyzwalacze, nie kod aplikacji — ten sam powód co w migracjach `065`/`070`:
-- `notifications` nie ma polityki INSERT dla użytkownika, bo powiadomienie
-- zawsze pisze się KOMU INNEMU niż ten, kto wywołał akcję. Funkcja
-- `SECURITY DEFINER` jest jedynym miejscem, w którym da się to zrobić bez
-- otwierania tabeli na oścież.
--
-- Kanał: skrzynka w aplikacji (dzwonek), ta sama co `025`, `062`, `065`, `067`, `070`.

-- ---------------------------------------------------------------------------
-- 1. Organizator: ktoś prosi o dołączenie
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION powiadom_o_prosbie_o_dolaczenie()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_organizer_id UUID;
  v_tytul        TEXT;
BEGIN
  IF NEW.pending_approval IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  SELECT organizer_id, coalesce(title, sport)
    INTO v_organizer_id, v_tytul
    FROM events
   WHERE id = NEW.event_id;

  -- Organizator prosi sam siebie o dołączenie? Nie zdarza się w praktyce
  -- (własny zapis organizatora nigdy nie ma pending_approval), ale strzeżemy
  -- się dubla ze zdrowym rozsądkiem, jak w `065`/`070`.
  IF v_organizer_id IS NULL OR v_organizer_id = NEW.user_id THEN
    RETURN NEW;
  END IF;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  VALUES (
    v_organizer_id,
    'prosba_o_dolaczenie',
    'Nowa prośba o dołączenie',
    coalesce(NEW.name, 'Gracz') || ' chce dołączyć do meczu: ' || coalesce(v_tytul, 'mecz') || '.',
    NEW.event_id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_prosbie_o_dolaczenie ON event_participants;
CREATE TRIGGER trg_powiadom_o_prosbie_o_dolaczenie
  AFTER INSERT ON event_participants
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_prosbie_o_dolaczenie();

-- ---------------------------------------------------------------------------
-- 2. Członkowie grupy: nowy mecz w grupie
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION powiadom_o_nowym_meczu_w_grupie()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tytul TEXT;
BEGIN
  IF NEW.group_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_tytul := coalesce(NEW.title, NEW.sport);

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT gm.user_id,
         'nowy_mecz_w_grupie',
         'Nowy mecz w grupie',
         coalesce(v_tytul, 'Mecz') || ' — ' || to_char(NEW.event_date, 'DD.MM')
           || ', godz. ' || to_char(NEW.event_time, 'HH24:MI') || '.',
         NEW.id
    FROM group_members gm
   WHERE gm.group_id = NEW.group_id
     AND gm.user_id <> NEW.organizer_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_nowym_meczu_w_grupie ON events;
CREATE TRIGGER trg_powiadom_o_nowym_meczu_w_grupie
  AFTER INSERT ON events
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_nowym_meczu_w_grupie();


-- ─────────────────────────────────────────────────────────────────────────
-- 073_serie_wydarzen_cyklicznych.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 073_serie_wydarzen_cyklicznych.sql
--
-- Wydarzenia cykliczne przestają być zbiorem niepowiązanych kopii i stają się
-- SERIĄ: kolejne terminy tworzą się same, dziedziczą pełne ustawienia i dają
-- się edytować zbiorczo.
--
-- 1. BRAKUJĄCA KOLUMNA, KTÓREJ KOD JUŻ SZUKAŁ. `getNextEventsForRecurring()`
--    (`lib/recurring.ts`) odpytuje `events.recurring_event_id` od dawna, ale
--    kolumna nigdy nie powstała. Zapytanie połyka błąd (`if (error) return {}`),
--    więc `/cykliczne` pokazywało „Brak terminu" ZAWSZE, niezależnie od stanu
--    faktycznego. To nie był brak funkcji, tylko cicha awaria.
--
-- 2. KOLEJNY TERMIN TRZEBA BYŁO KLIKAĆ RĘCZNIE. Szablon istniał, ale nikt nie
--    tworzył z niego wydarzeń — organizator musiał wejść na `/cykliczne/[id]`
--    i nacisnąć „Utwórz nową edycję". Gierka co tydzień oznaczała klikanie co
--    tydzień, czyli dokładnie tę pracę, którą Bojo miało zdjąć z głowy.
--
-- 3. SPAWN GUBIŁ USTAWIENIA. Szablon `recurring_events` niesie tylko sport,
--    miejsce, dzień, godzinę, limit i widoczność. Reszta szła z domyślnych:
--    cena 0, brak metod płatności, bramkarze wyłączeni, brak akceptacji zapisów.
--    PŁATNA GIERKA ODRADZAŁA SIĘ JAKO DARMOWA — realny błąd, nie brak funkcji.
--
-- PODZIAŁ RÓL, żeby nie duplikować schematu `events` w `recurring_events`:
--   szablon             = reguła powtarzania (dzień, godzina, miejsce, limit,
--                         widoczność, wyprzedzenie, aktywność),
--   ostatni termin serii = żywy wzorzec reszty ustawień (cena, płatności,
--                         bramkarze, grupa, akceptacja, czas na decyzję…).
-- Dzięki temu „popraw ten i przyszłe" działa bez osobnego magazynu ustawień:
-- poprawiasz jeden termin, kolejny się tym żywi.
--
-- WYPRZEDZENIE reużywa `notify_days_before` zamiast nowej kolumny — utworzenie
-- terminu JEST momentem powiadomienia (wyzwalacz na końcu tego pliku), więc dwa
-- osobne ustawienia byłyby tym samym pytaniem zadanym dwa razy.

-- ---------------------------------------------------------------------------
-- 1. Tożsamość serii
-- ---------------------------------------------------------------------------
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS recurring_event_id UUID
    REFERENCES recurring_events(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_events_recurring ON events (recurring_event_id);

-- SET NULL, nie CASCADE: skasowanie szablonu nie może zabrać ze sobą rozegranych
-- meczów razem ze składami, wynikami i rozliczeniami. Mecz traci przynależność
-- do serii, ale zostaje.

-- Twarda gwarancja przeciw dublom. Funkcja niżej i tak sprawdza istnienie
-- terminu, ale przy cronie co godzinę dwa przebiegi mogą się nałożyć —
-- wtedy sprawdzenie w jednej transakcji nie widzi wstawki z drugiej.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_events_seria_termin
  ON events (recurring_event_id, event_date)
  WHERE recurring_event_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2a. Jeden termin serii — wspólne źródło prawdy
-- ---------------------------------------------------------------------------
-- Tę samą funkcję wołają OBA wejścia: cron (niżej) i przycisk „Utwórz nową
-- edycję" na `/cykliczne/[id]` (przez `supabase.rpc`). Dzięki temu termin
-- utworzony ręcznie i automatycznie jest identyczny — gdyby logika kopiowania
-- ustawień żyła osobno w TypeScripcie, obie ścieżki rozjechałyby się przy
-- pierwszej zmianie.
--
-- SECURITY DEFINER, bo RLS na `events` przepuszcza INSERT wyłącznie jako
-- `auth.uid() = organizer_id` — cron nie działa w niczyim imieniu. Stąd jawna
-- kontrola uprawnień w środku: wywołanie z przeglądarki (auth.uid() nie-NULL)
-- musi pochodzić od organizatora serii.
--
-- Zwraca id nowego wydarzenia albo NULL, gdy termin już istniał.
CREATE OR REPLACE FUNCTION utworz_termin_serii(p_szablon_id UUID, p_data DATE)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_szablon  recurring_events%ROWTYPE;
  v_wzor     events%ROWTYPE;
  v_wzor_id  UUID;
  v_ma_wzor  BOOLEAN;
  v_nowy_id  UUID;
  v_bramkarz BOOLEAN;
  v_gra      BOOLEAN;
BEGIN
  SELECT * INTO v_szablon FROM recurring_events WHERE id = p_szablon_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiej serii: %', p_szablon_id;
  END IF;

  IF auth.uid() IS NOT NULL AND auth.uid() <> v_szablon.organizer_id THEN
    RAISE EXCEPTION 'Tylko organizator może tworzyć terminy tej serii';
  END IF;

  -- Termin już istnieje (ręcznie albo z poprzedniego przebiegu crona).
  IF EXISTS (
    SELECT 1 FROM events
     WHERE recurring_event_id = p_szablon_id AND event_date = p_data
  ) THEN
    RETURN NULL;
  END IF;

  -- Ostatni termin serii jako wzorzec ustawień.
  SELECT * INTO v_wzor
    FROM events
   WHERE recurring_event_id = p_szablon_id
   ORDER BY event_date DESC
   LIMIT 1;
  v_ma_wzor := FOUND;
  v_wzor_id := v_wzor.id;  -- id POPRZEDNIEGO terminu; niżej v_wzor.id nadpisujemy

  IF v_ma_wzor THEN
    -- Kopia całego wiersza: każda kolumna `events` — także te dodane przyszłymi
    -- migracjami — jedzie automatycznie. Niżej zerujemy tylko to, co jest
    -- własnością POJEDYNCZEGO terminu, nie serii.
    v_wzor.id                 := gen_random_uuid();
    v_wzor.event_date         := p_data;
    v_wzor.created_at         := now();
    v_wzor.status             := 'active';
    v_wzor.join_code          := generate_join_code();  -- kolumna UNIQUE
    v_wzor.teams_published    := false;                 -- składy są per termin
    v_wzor.recurring_event_id := p_szablon_id;

    -- Pola, których właścicielem jest szablon (reguła powtarzania). Nadpisują
    -- wzorzec, żeby edycja szablonu realnie wpływała na kolejne terminy.
    v_wzor.sport        := v_szablon.sport;
    v_wzor.field_id     := v_szablon.field_id;
    v_wzor.field_name   := v_szablon.field_name;
    v_wzor.lat          := v_szablon.lat;
    v_wzor.lng          := v_szablon.lng;
    v_wzor.title        := v_szablon.title;
    v_wzor.description  := v_szablon.description;
    v_wzor.event_time   := v_szablon.event_time;
    v_wzor.end_time     := v_szablon.end_time;
    v_wzor.max_players  := v_szablon.max_players;
    v_wzor.visibility   := v_szablon.visibility;

    INSERT INTO events VALUES (v_wzor.*) RETURNING id INTO v_nowy_id;
  ELSE
    -- Pierwszy termin serii — nie ma z czego dziedziczyć, biorą domyślne bazy.
    INSERT INTO events (
      organizer_id, organizer_name, sport, field_id, field_name, lat, lng,
      title, description, event_date, event_time, end_time, max_players,
      visibility, recurring_event_id
    ) VALUES (
      v_szablon.organizer_id, v_szablon.organizer_name, v_szablon.sport,
      v_szablon.field_id, v_szablon.field_name, v_szablon.lat, v_szablon.lng,
      v_szablon.title, v_szablon.description, p_data, v_szablon.event_time,
      v_szablon.end_time, v_szablon.max_players, v_szablon.visibility,
      p_szablon_id
    ) RETURNING id INTO v_nowy_id;
  END IF;

  -- Czy organizator gra? Idzie za poprzednim terminem — organizator, który
  -- tylko prowadzi gierkę i sam nie wchodzi na boisko, nie ma powodu co
  -- tydzień wypisywać się ze składu. Bez wzorca: gra (domyślne `createEvent`).
  IF v_ma_wzor THEN
    SELECT coalesce(p.is_goalkeeper, false)
      INTO v_bramkarz
      FROM event_participants p
     WHERE p.event_id = v_wzor_id
       AND p.user_id = v_szablon.organizer_id
       AND p.is_guest = false
     LIMIT 1;
    v_gra := FOUND;
  ELSE
    v_gra := true;
    v_bramkarz := false;
  END IF;

  IF v_gra THEN
    INSERT INTO event_participants (event_id, user_id, name, is_guest, is_goalkeeper)
    VALUES (v_nowy_id, v_szablon.organizer_id, v_szablon.organizer_name,
            false, coalesce(v_bramkarz, false));
  END IF;

  RETURN v_nowy_id;
END;
$$;

-- Przeglądarka woła to przez `supabase.rpc('utworz_termin_serii', …)`;
-- kontrola „tylko organizator" siedzi w środku funkcji.
GRANT EXECUTE ON FUNCTION utworz_termin_serii(UUID, DATE) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2b. Które terminy są już należne — pętla dla crona
-- ---------------------------------------------------------------------------
-- Czas liczony w strefie 'Europe/Warsaw', nie w UTC bazy: przy meczu o 20:00
-- i bazie w UTC różnica 1–2 h potrafi przesunąć „dzisiaj" na sąsiedni dzień
-- i wyliczyć zły termin.
CREATE OR REPLACE FUNCTION utworz_nalezne_terminy_serii()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_teraz     TIMESTAMP := now() AT TIME ZONE 'Europe/Warsaw';
  v_dzis      DATE      := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_szablon   RECORD;
  v_termin    DATE;
  v_odstep    INT;
  v_utworzone INTEGER := 0;
BEGIN
  FOR v_szablon IN SELECT * FROM recurring_events WHERE is_active LOOP
    -- Najbliższe wystąpienie dnia tygodnia (1=Pon…7=Niedz, ISO).
    v_odstep := (v_szablon.day_of_week - EXTRACT(ISODOW FROM v_dzis)::INT + 7) % 7;
    v_termin := v_dzis + v_odstep;

    -- Dzisiaj, ale godzina już minęła → termin był, następny za tydzień.
    -- Bez tego cron tworzyłby mecz kilka godzin po jego zakończeniu.
    IF v_odstep = 0 AND v_szablon.event_time <= v_teraz::time THEN
      v_termin := v_termin + 7;
    END IF;

    -- Jeszcze za wcześnie, żeby otwierać zapisy.
    CONTINUE WHEN (v_termin - v_dzis) > v_szablon.notify_days_before;

    IF utworz_termin_serii(v_szablon.id, v_termin) IS NOT NULL THEN
      v_utworzone := v_utworzone + 1;
    END IF;
  END LOOP;

  RETURN v_utworzone;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Harmonogram — co godzinę
-- ---------------------------------------------------------------------------
-- Owinięte w DO, bo `pg_cron` bywa niewłączony, a wtedy samo `cron.schedule`
-- wywróciłoby CAŁĄ migrację — łącznie z kolumną i funkcją wyżej, które są
-- wartościowe niezależnie od harmonogramu. Bez crona funkcja działa z ręki:
--   SELECT utworz_nalezne_terminy_serii();
-- Włączenie: Supabase → Database → Extensions → pg_cron, potem ponownie ten blok.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'bojo-terminy-serii';
    -- Minuta 7, nie 0: pełna godzina to najbardziej zatłoczony moment na
    -- współdzielonej instancji.
    PERFORM cron.schedule(
      'bojo-terminy-serii', '7 * * * *',
      $cron$SELECT utworz_nalezne_terminy_serii()$cron$
    );
  ELSE
    RAISE NOTICE 'pg_cron niewłączony — terminy serii nie będą powstawać automatycznie. Włącz rozszerzenie i uruchom ten blok ponownie.';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Powiadomienie o nowym terminie serii
-- ---------------------------------------------------------------------------
-- Termin, który powstaje po cichu, nie rozwiązuje niczego — gracze i tak muszą
-- wejść i sprawdzić, czyli dokładnie to, co miało zniknąć. Dostają go uczestnicy
-- POPRZEDNIEGO terminu tej serii: to oni grają w tę gierkę.
--
-- Bez organizatora (sam ją prowadzi), bez gości bez konta (`user_id IS NULL`)
-- i bez członków grupy meczu — tym `powiadom_o_nowym_meczu_w_grupie` (migracja
-- `072`) wysyła już własne powiadomienie o tym samym meczu.
CREATE OR REPLACE FUNCTION powiadom_o_nowym_terminie_serii()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tytul     TEXT;
  v_poprzedni UUID;
BEGIN
  IF NEW.recurring_event_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_poprzedni
    FROM events
   WHERE recurring_event_id = NEW.recurring_event_id
     AND event_date < NEW.event_date
   ORDER BY event_date DESC
   LIMIT 1;

  -- Pierwszy termin serii — nie ma jeszcze komu powiedzieć.
  IF v_poprzedni IS NULL THEN
    RETURN NEW;
  END IF;

  v_tytul := coalesce(NEW.title, NEW.sport);

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT p.user_id,
         'nowy_termin_serii',
         'Nowy termin stałej gierki',
         coalesce(v_tytul, 'Mecz') || ' — ' || to_char(NEW.event_date, 'DD.MM')
           || ', godz. ' || to_char(NEW.event_time, 'HH24:MI') || '. Zapisy otwarte.',
         NEW.id
    FROM event_participants p
   WHERE p.event_id = v_poprzedni
     AND p.user_id IS NOT NULL
     AND p.user_id <> NEW.organizer_id
     AND (
       NEW.group_id IS NULL
       OR NOT EXISTS (
         SELECT 1 FROM group_members gm
          WHERE gm.group_id = NEW.group_id AND gm.user_id = p.user_id
       )
     );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_nowym_terminie_serii ON events;
CREATE TRIGGER trg_powiadom_o_nowym_terminie_serii
  AFTER INSERT ON events
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_nowym_terminie_serii();


-- ─────────────────────────────────────────────────────────────────────────
-- 074_statystyki_bez_usunietego_statusu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 074_statystyki_bez_usunietego_statusu.sql
--
-- NAPRAWA REGRESJI. Migracja `064` skasowała `event_participants.status` razem
-- ze śledzeniem obecności, ale nie ruszyła funkcji `get_player_stats()`, która
-- tej kolumny używała (`ep.status = 'potwierdzony'`, migracja `055`).
--
-- Skutek na produkcji: funkcja przestała się wykonywać, a strona gracza łapie
-- każdy wyjątek jednym `catch` i pokazuje „Nie znaleziono gracza". Czyli awaria
-- jednej statystyki udawała nieistniejące konto — także własne, wejściem
-- „Moje statystyki" z profilu.
--
-- Pole `attended` znika z wyniku, a nie dostaje zastępczej definicji. Liczyło
-- potwierdzenia obecności, a obecności w Bojo już nie ma; utrzymywanie kolumny
-- zwracającej zawsze zero to obietnica funkcji, której nie ma. Aplikacja nigdzie
-- tej wartości nie pokazywała — mapowanie w `lib/players.ts` było jedynym
-- miejscem, w którym w ogóle występowała.
--
-- Zmiana kształtu wyniku wymaga DROP przed CREATE: `CREATE OR REPLACE` nie
-- pozwala zmienić listy zwracanych kolumn.

DROP FUNCTION IF EXISTS get_player_stats(UUID);

CREATE FUNCTION get_player_stats(p_user_id UUID)
RETURNS TABLE (
  events_joined     INT,
  events_organized  INT,
  matches_played    INT,
  goals_total       INT,
  no_shows          INT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    -- Mecze, na które gracz się realnie zapisał. „Obserwuję" (rsvp = 'maybe')
    -- nie zajmuje miejsca, więc nie jest udziałem.
    (SELECT count(DISTINCT ep.event_id)::int
       FROM event_participants ep
      WHERE ep.user_id = p_user_id
        AND ep.is_guest = false
        AND ep.rsvp <> 'maybe'),

    (SELECT count(*)::int
       FROM events e
      WHERE e.organizer_id = p_user_id),

    -- Rozegrane: w składzie (nie na rezerwie), mecz się odbył i nie został odwołany.
    (SELECT count(DISTINCT ep.event_id)::int
       FROM event_participants ep
       JOIN events e ON e.id = ep.event_id
      WHERE ep.user_id    = p_user_id
        AND ep.is_guest   = false
        AND ep.is_reserve = false
        AND ep.rsvp      <> 'maybe'
        AND e.status      != 'cancelled'
        AND (e.event_date + e.event_time)::timestamp <= now()),

    (SELECT COALESCE(sum(pg.goals), 0)::int
       FROM player_goals pg
       JOIN event_participants ep ON ep.id = pg.participant_id
      WHERE ep.user_id = p_user_id),

    (SELECT count(*)::int
       FROM player_reports pr
       JOIN event_participants ep ON ep.id = pr.reported_participant_id
      WHERE ep.user_id = p_user_id AND pr.report_type = 'nie_przyszedl')
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 075_rezerwa_per_rola.sql
-- ─────────────────────────────────────────────────────────────────────────
-- Rezerwa: limit pola i bramkarzy osobno
--
-- sync_reserve_claim liczyło jedną, wspólną pulę `taken vs max_players` — to samo
-- uproszczenie, które w TypeScripcie (joinEvent i inne) pozwalało zawodnikom z pola
-- wchodzić do składu mimo wyczerpanego limitu pola. Naprawa jest symetryczna: bramkarze
-- i zawodnicy z pola mają teraz OSOBNE pule i osobne kolejki rezerwy, a funkcja może
-- w jednym przebiegu zaproponować miejsce w obu rolach naraz.
CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max int; v_max_gk int; v_gk_enabled boolean;
  v_hours smallint; v_started boolean; v_title text; v_sport text;
  v_field_confirmed int; v_gk_confirmed int;
  v_field_offered int; v_gk_offered int;
  v_field_cap int; v_gk_cap int;
  v_next_id uuid; v_next_user uuid;
BEGIN
  SELECT max_players, max_goalkeepers, goalkeepers_enabled, reserve_claim_hours,
         (event_date + event_time)::timestamp <= now() OR status = 'cancelled',
         coalesce(title, sport), sport
    INTO v_max, v_max_gk, v_gk_enabled, v_hours, v_started, v_title, v_sport
    FROM events WHERE id = p_event_id;

  IF v_max IS NULL OR v_started THEN RETURN; END IF;

  -- Mark expired claims as passed
  UPDATE event_participants
     SET claim_passed = true, claim_offered_at = NULL
   WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL
     AND claim_offered_at + (v_hours || ' hours')::interval <= now();

  -- Count confirmed (non-reserve, not pending, not maybe) per role
  SELECT count(*) FILTER (WHERE NOT is_goalkeeper), count(*) FILTER (WHERE is_goalkeeper)
    INTO v_field_confirmed, v_gk_confirmed
    FROM event_participants
   WHERE event_id = p_event_id AND is_reserve = false AND pending_approval = false AND rsvp <> 'maybe';

  -- Count offered spots (held by active claims) per role
  SELECT count(*) FILTER (WHERE NOT is_goalkeeper), count(*) FILTER (WHERE is_goalkeeper)
    INTO v_field_offered, v_gk_offered
    FROM event_participants
   WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL;

  -- Capacity per role
  v_gk_cap := CASE WHEN v_gk_enabled THEN v_max_gk ELSE 0 END;
  v_field_cap := CASE WHEN v_gk_enabled THEN GREATEST(0, v_max - v_max_gk) ELSE v_max END;

  -- Field players
  IF v_field_confirmed + v_field_offered < v_field_cap THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = false
     ORDER BY created_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', 'Zwolniło się miejsce!',
        'Masz ' || v_hours || ' godz. na potwierdzenie udziału w „' || v_title || '" (' || v_sport || ').', p_event_id);
    END IF;
  END IF;

  -- Goalkeepers — the same pattern, separate queue
  IF v_gk_enabled AND v_gk_confirmed + v_gk_offered < v_gk_cap THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = true
     ORDER BY created_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', 'Zwolniło się miejsce!',
        'Masz ' || v_hours || ' godz. na potwierdzenie udziału (jako bramkarz) w „' || v_title || '" (' || v_sport || ').', p_event_id);
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 076_pelniejsze_tresci_powiadomien.sql
-- ─────────────────────────────────────────────────────────────────────────
-- Powiadomienia: daty/godziny + odrzucenie prośby
--
-- Powiadomienia `zapis_zaakceptowany` i `prosba_o_dolaczenie` miały treść bez
-- daty/godziny meczu, co zmuszało odbiorce do wejścia do aplikacji, aby znaleźć
-- datę. Dodatkowo brakuje powiadomienia o odrzuceniu prośby.

CREATE OR REPLACE FUNCTION powiadom_o_akceptacji()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tytul TEXT; v_data DATE; v_godz TIME;
BEGIN
  IF NEW.user_id IS NULL OR OLD.pending_approval IS NOT TRUE OR NEW.pending_approval IS NOT FALSE THEN
    RETURN NEW;
  END IF;
  SELECT coalesce(title, sport), event_date, event_time INTO v_tytul, v_data, v_godz
    FROM events WHERE id = NEW.event_id;
  INSERT INTO notifications (user_id, type, title, body, event_id)
  VALUES (NEW.user_id, 'zapis_zaakceptowany', 'Jesteś w składzie',
    'Organizator przyjął Twój zapis na mecz: ' || coalesce(v_tytul,'mecz')
      || ' — ' || to_char(v_data,'DD.MM') || ', godz. ' || to_char(v_godz,'HH24:MI') || '.',
    NEW.event_id);
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION powiadom_o_prosbie_o_dolaczenie()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_organizer_id UUID; v_tytul TEXT; v_data DATE; v_godz TIME;
BEGIN
  IF NEW.pending_approval IS NOT TRUE THEN RETURN NEW; END IF;
  SELECT organizer_id, coalesce(title, sport), event_date, event_time
    INTO v_organizer_id, v_tytul, v_data, v_godz FROM events WHERE id = NEW.event_id;
  IF v_organizer_id IS NULL OR v_organizer_id = NEW.user_id THEN RETURN NEW; END IF;
  INSERT INTO notifications (user_id, type, title, body, event_id)
  VALUES (v_organizer_id, 'prosba_o_dolaczenie', 'Nowa prośba o dołączenie',
    coalesce(NEW.name,'Gracz') || ' chce dołączyć do meczu: ' || coalesce(v_tytul,'mecz')
      || ' — ' || to_char(v_data,'DD.MM') || ', godz. ' || to_char(v_godz,'HH24:MI') || '.',
    NEW.event_id);
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION powiadom_o_odrzuceniu_prosby()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tytul TEXT; v_data DATE; v_godz TIME;
BEGIN
  IF OLD.pending_approval IS NOT TRUE OR OLD.user_id IS NULL THEN RETURN OLD; END IF;
  SELECT coalesce(title, sport), event_date, event_time INTO v_tytul, v_data, v_godz
    FROM events WHERE id = OLD.event_id;
  INSERT INTO notifications (user_id, type, title, body, event_id)
  VALUES (OLD.user_id, 'prosba_odrzucona', 'Prośba o dołączenie odrzucona',
    'Organizator nie przyjął Twojej prośby o dołączenie do meczu: ' || coalesce(v_tytul,'mecz')
      || ' — ' || to_char(v_data,'DD.MM') || ', godz. ' || to_char(v_godz,'HH24:MI') || '.',
    OLD.event_id);
  RETURN OLD;
END; $$;

DROP TRIGGER IF EXISTS trg_powiadom_o_odrzuceniu_prosby ON event_participants;
CREATE TRIGGER trg_powiadom_o_odrzuceniu_prosby
  BEFORE DELETE ON event_participants
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_odrzuceniu_prosby();


-- ─────────────────────────────────────────────────────────────────────────
-- 077_tryb_miejsc_bramkarzy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- Tryb miejsc dla bramkarzy: rezerwacja albo sam limit
--
-- DLACZEGO
-- Przy 14 miejscach i 2 bramkarzach zawodnicy z pola walczyli o 12 miejsc
-- (`max_players - max_goalkeepers`), więc trzynasty chętny lądował na rezerwie,
-- podczas gdy dwa miejsca dla bramkarzy stały puste — także wtedy, gdy żaden
-- bramkarz się nie zapisał i już nie miał zamiaru. Liczba wpisana przez
-- organizatora jako „liczba miejsc" nie była liczbą osób, które mogą dołączyć,
-- a nic o tym nie mówiło.
--
-- Rezerwacja bywa jednak dokładnie tym, czego organizator chce: bez niej można
-- skończyć z kompletem zawodników z pola i zerem bramkarzy. Zamiast wybierać
-- za wszystkich, dajemy wybór.
--
-- SEMANTYKA
--   goalkeeper_slots_reserved = true  (dotychczasowe zachowanie)
--     pole:      max_players - max_goalkeepers
--     bramkarze: max_goalkeepers
--     Miejsca bramkarzy czekają, choćby do końca.
--
--   goalkeeper_slots_reserved = false
--     wspólna pula max_players dla wszystkich,
--     bramkarze dodatkowo ograniczeni do max_goalkeepers.
--     Kto pierwszy, ten w składzie; bramkarza może zabraknąć.
--
-- Domyślnie `true`, bo tak działały wszystkie mecze istniejące w chwili tej
-- migracji — zmiana domyślnej wartości przestawiłaby im zasady w trakcie.

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS goalkeeper_slots_reserved BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN events.goalkeeper_slots_reserved IS
  'true = miejsca dla bramkarzy są zarezerwowane (pole ma max_players - max_goalkeepers); '
  'false = wspólna pula max_players, bramkarze tylko ograniczeni do max_goalkeepers.';

-- ---------------------------------------------------------------------------
-- sync_reserve_claim respektuje tryb
-- ---------------------------------------------------------------------------
-- Bez tego kolejka rezerwowa liczyłaby pojemność inaczej niż aplikacja przy
-- zapisie: gracz wchodziłby do składu, a funkcja i tak trzymałaby go w kolejce
-- (albo odwrotnie — proponowałaby miejsce, którego nie ma).
CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max int; v_max_gk int; v_gk_enabled boolean; v_gk_reserved boolean;
  v_hours smallint; v_started boolean; v_title text; v_sport text;
  v_field_confirmed int; v_gk_confirmed int;
  v_field_offered int; v_gk_offered int;
  v_field_cap int; v_gk_cap int;
  v_zajete int;
  v_next_id uuid; v_next_user uuid;
BEGIN
  SELECT max_players, max_goalkeepers, goalkeepers_enabled, goalkeeper_slots_reserved,
         reserve_claim_hours,
         (event_date + event_time)::timestamp <= now() OR status = 'cancelled',
         coalesce(title, sport), sport
    INTO v_max, v_max_gk, v_gk_enabled, v_gk_reserved, v_hours, v_started, v_title, v_sport
    FROM events WHERE id = p_event_id;

  IF v_max IS NULL OR v_started THEN RETURN; END IF;

  -- Mark expired claims as passed
  UPDATE event_participants
     SET claim_passed = true, claim_offered_at = NULL
   WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL
     AND claim_offered_at + (v_hours || ' hours')::interval <= now();

  -- Count confirmed (non-reserve, not pending, not maybe) per role
  SELECT count(*) FILTER (WHERE NOT is_goalkeeper), count(*) FILTER (WHERE is_goalkeeper)
    INTO v_field_confirmed, v_gk_confirmed
    FROM event_participants
   WHERE event_id = p_event_id AND is_reserve = false AND pending_approval = false AND rsvp <> 'maybe';

  -- Count offered spots (held by active claims) per role
  SELECT count(*) FILTER (WHERE NOT is_goalkeeper), count(*) FILTER (WHERE is_goalkeeper)
    INTO v_field_offered, v_gk_offered
    FROM event_participants
   WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL;

  v_zajete := v_field_confirmed + v_field_offered + v_gk_confirmed + v_gk_offered;

  -- Pojemność per rola.
  IF NOT v_gk_enabled THEN
    v_gk_cap := 0;
    v_field_cap := v_max;
  ELSIF v_gk_reserved THEN
    v_gk_cap := v_max_gk;
    v_field_cap := GREATEST(0, v_max - v_max_gk);
  ELSE
    -- Wspólna pula: limit dla roli to tyle, ile zostało w całości — a dla
    -- bramkarzy dodatkowo nie więcej, niż mówi ich własny limit. Liczone jako
    -- „ile jeszcze wejdzie" i przeliczane na pułap dla tej roli, żeby dalsza
    -- część funkcji mogła zostać bez zmian.
    v_field_cap := v_field_confirmed + v_field_offered + GREATEST(0, v_max - v_zajete);
    v_gk_cap := v_gk_confirmed + v_gk_offered
                + LEAST(GREATEST(0, v_max - v_zajete), GREATEST(0, v_max_gk - v_gk_confirmed - v_gk_offered));
  END IF;

  -- Field players
  IF v_field_confirmed + v_field_offered < v_field_cap THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = false
     ORDER BY created_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', 'Zwolniło się miejsce!',
        'Masz ' || v_hours || ' godz. na potwierdzenie udziału w „' || v_title || '" (' || v_sport || ').', p_event_id);
      -- Zajęliśmy miejsce ze wspólnej puli — bramkarz nie może dostać tego samego.
      IF v_gk_enabled AND NOT v_gk_reserved THEN
        v_gk_cap := v_gk_cap - 1;
      END IF;
    END IF;
  END IF;

  -- Goalkeepers — the same pattern, separate queue
  IF v_gk_enabled AND v_gk_confirmed + v_gk_offered < v_gk_cap THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = true
     ORDER BY created_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', 'Zwolniło się miejsce!',
        'Masz ' || v_hours || ' godz. na potwierdzenie udziału (jako bramkarz) w „' || v_title || '" (' || v_sport || ').', p_event_id);
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 078_dolaczanie_w_bazie.sql
-- ─────────────────────────────────────────────────────────────────────────
-- Jedno źródło prawdy dla reguły „skład czy rezerwa"
--
-- DLACZEGO
-- Ta sama reguła istniała w dwóch implementacjach: `decydujCzyRezerwa()`
-- w TypeScripcie (wołane przy zapisie, akceptacji prośby i dopisaniu gościa)
-- oraz `sync_reserve_claim()` w SQL (wołane, gdy zwolni się miejsce). Rozjazd
-- między nimi NIE daje błędu — daje niespójność: gracz wchodzi do składu,
-- a kolejka i tak trzyma go w rezerwie, albo odwrotnie: kolejka proponuje
-- miejsce, którego zapis nie uzna za wolne.
--
-- Przy każdej zmianie reguł (limit bramkarzy w `075`, tryb rezerwacji w `077`)
-- trzeba było pamiętać o obu miejscach i ręcznie pilnować, żeby liczyły tak
-- samo. To działało dopóki działało.
--
-- Po tej migracji regułę zna wyłącznie `czy_na_rezerwe()`. TypeScript nie
-- decyduje o niczym — pyta albo woła `dolacz_do_meczu()`.

-- ---------------------------------------------------------------------------
-- 1. Reguła: czy zapis w danej roli trafia na rezerwę
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION czy_na_rezerwe(p_event_id UUID, p_bramkarz BOOLEAN)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max int; v_max_gk int; v_gk_enabled boolean; v_gk_reserved boolean;
  v_pole int; v_bramkarze int; v_zajete int;
BEGIN
  SELECT max_players, max_goalkeepers, goalkeepers_enabled, goalkeeper_slots_reserved
    INTO v_max, v_max_gk, v_gk_enabled, v_gk_reserved
    FROM events WHERE id = p_event_id;

  IF v_max IS NULL THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;

  -- Liczymy tak samo jak `sync_reserve_claim`: bez rezerwowych, bez próśb
  -- czekających na akceptację i bez obserwujących. Wpisy z aktywną ofertą
  -- miejsca (`claim_offered_at`) TRZYMAJĄ miejsce, więc liczą się do zajętych —
  -- inaczej dwie osoby dostałyby to samo miejsce.
  SELECT
    count(*) FILTER (WHERE NOT is_goalkeeper),
    count(*) FILTER (WHERE is_goalkeeper)
    INTO v_pole, v_bramkarze
    FROM event_participants
   WHERE event_id = p_event_id
     AND pending_approval = false
     AND rsvp <> 'maybe'
     AND (is_reserve = false OR claim_offered_at IS NOT NULL);

  v_zajete := v_pole + v_bramkarze;

  IF NOT v_gk_enabled THEN
    RETURN v_zajete >= v_max;
  END IF;

  IF v_gk_reserved THEN
    IF p_bramkarz THEN
      RETURN v_bramkarze >= v_max_gk;
    END IF;
    RETURN v_pole >= GREATEST(0, v_max - v_max_gk);
  END IF;

  -- Wspólna pula: o miejsce konkurują wszyscy, bramkarze mają dodatkowo
  -- własny sufit.
  IF v_zajete >= v_max THEN
    RETURN true;
  END IF;
  RETURN p_bramkarz AND v_bramkarze >= v_max_gk;
END;
$$;

GRANT EXECUTE ON FUNCTION czy_na_rezerwe(UUID, BOOLEAN) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Dołączanie do meczu jako jedna operacja
-- ---------------------------------------------------------------------------
-- Wcześniej zapis był sekwencją czterech kroków po stronie przeglądarki:
-- odśwież kolejkę → wczytaj ustawienia meczu → policz pojemność → wstaw wiersz.
-- Między krokiem trzecim a czwartym mogło wejść dwóch graczy naraz i obaj
-- dostawali to samo ostatnie miejsce. Tutaj to jedna transakcja.
--
-- SECURITY DEFINER, bo funkcja czyta ustawienia meczu i cudze wpisy, żeby
-- policzyć pojemność. Tożsamość bierzemy z `auth.uid()` — nie z argumentu —
-- więc nikt nie zapisze na mecz kogoś innego.
CREATE OR REPLACE FUNCTION dolacz_do_meczu(
  p_event_id UUID,
  p_nazwa TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false,
  p_dostawca_karty TEXT DEFAULT NULL
)
RETURNS TABLE (is_reserve BOOLEAN, pending BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_organizator uuid;
  v_wymaga_akceptacji boolean;
  v_odwolany boolean;
  v_rezerwa boolean;
  v_pending boolean;
  v_nazwa text := btrim(p_nazwa);
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Musisz być zalogowany, żeby dołączyć';
  END IF;
  IF v_nazwa = '' OR length(v_nazwa) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  SELECT organizer_id, require_approval, status = 'cancelled'
    INTO v_organizator, v_wymaga_akceptacji, v_odwolany
    FROM events WHERE id = p_event_id;

  IF v_organizator IS NULL THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;
  IF v_odwolany THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;
  IF EXISTS (SELECT 1 FROM event_participants
              WHERE event_id = p_event_id AND user_id = v_user) THEN
    RAISE EXCEPTION 'Jesteś już zapisany na ten mecz';
  END IF;

  -- Wygasłe oferty muszą przepaść ZANIM policzymy pojemność, inaczej martwa
  -- oferta blokowałaby miejsce nowemu chętnemu.
  PERFORM sync_reserve_claim(p_event_id);

  -- Organizator nie akceptuje sam siebie.
  v_pending := v_wymaga_akceptacji AND v_user <> v_organizator;
  v_rezerwa := CASE WHEN v_pending THEN false
                    ELSE czy_na_rezerwe(p_event_id, p_bramkarz) END;

  INSERT INTO event_participants (
    event_id, user_id, name, is_guest, is_reserve, is_goalkeeper,
    pending_approval, payment_method, has_sports_card, sports_card_provider
  ) VALUES (
    p_event_id, v_user, v_nazwa, false, v_rezerwa, p_bramkarz,
    v_pending, p_metoda_platnosci, p_karta_sportowa,
    CASE WHEN p_karta_sportowa THEN p_dostawca_karty ELSE NULL END
  );

  RETURN QUERY SELECT v_rezerwa, v_pending;
END;
$$;

GRANT EXECUTE ON FUNCTION dolacz_do_meczu(UUID, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT)
  TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. sync_reserve_claim korzysta z tej samej reguły
-- ---------------------------------------------------------------------------
-- Funkcja rozdaje zwolnione miejsca, więc pyta odwrotnie niż zapis: „czy jest
-- miejsce dla kogoś w tej roli", czyli `NOT czy_na_rezerwe(...)`. Dzięki temu
-- reguła istnieje fizycznie w jednym miejscu — poprzednia wersja liczyła pułapy
-- własnym kodem, równoległym do TypeScriptu.
CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hours smallint; v_started boolean; v_title text; v_sport text;
  v_gk_enabled boolean;
  v_next_id uuid; v_next_user uuid;
BEGIN
  SELECT reserve_claim_hours, goalkeepers_enabled,
         (event_date + event_time)::timestamp <= now() OR status = 'cancelled',
         coalesce(title, sport), sport
    INTO v_hours, v_gk_enabled, v_started, v_title, v_sport
    FROM events WHERE id = p_event_id;

  IF v_hours IS NULL OR v_started THEN RETURN; END IF;

  -- Wygasłe oferty przepadają — dopiero potem cokolwiek liczymy.
  UPDATE event_participants
     SET claim_passed = true, claim_offered_at = NULL
   WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL
     AND claim_offered_at + (v_hours || ' hours')::interval <= now();

  -- Zawodnicy z pola
  IF NOT czy_na_rezerwe(p_event_id, false) THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = false
     ORDER BY created_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', 'Zwolniło się miejsce!',
        'Masz ' || v_hours || ' godz. na potwierdzenie udziału w „' || v_title || '" (' || v_sport || ').', p_event_id);
    END IF;
  END IF;

  -- Bramkarze — osobna kolejka. Pytanie zadajemy PONOWNIE, bo powyższa oferta
  -- mogła właśnie zająć ostatnie miejsce ze wspólnej puli (tryb `077`).
  IF v_gk_enabled AND NOT czy_na_rezerwe(p_event_id, true) THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = true
     ORDER BY created_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', 'Zwolniło się miejsce!',
        'Masz ' || v_hours || ' godz. na potwierdzenie udziału (jako bramkarz) w „' || v_title || '" (' || v_sport || ').', p_event_id);
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 079_powiadom_o_zmianie_kompletu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 079_powiadom_o_zmianie_kompletu.sql
--
-- Organizator nie dowiadywał się o dwóch zdarzeniach, które są dla niego
-- najważniejsze w całym cyklu życia meczu:
--
--   1. ZEBRAŁ SIĘ KOMPLET — moment, w którym przestaje szukać ludzi.
--   2. KTOŚ SIĘ WYPISAŁ Z KOMPLETNEGO SKŁADU — moment, w którym musi szukać od
--      nowa. Na czacie WhatsApp to widoczna wiadomość; w Bojo była cisza aż do
--      chwili, gdy organizator sam z siebie otworzył stronę meczu. Kto nie
--      wszedł, przyjeżdżał na boisko w dziesiątkę.
--
-- Powiadamiamy o ZMIANIE STANU „komplet / niekomplet", w obie strony — nie
-- o pojedynczym zapisie. Przy domyślnym składzie 14 osób ping przy każdym
-- zapisie dałby kilkanaście wpisów pod dzwonkiem na jeden mecz i zagłuszył te
-- dwa, które naprawdę wymagają reakcji.
--
-- Licznik celowo NIE zna trybu miejsc dla bramkarzy (`077`,
-- goalkeeper_slots_reserved) ani wspólnej reguły rezerwy (`078`,
-- czy_na_rezerwe). Liczy dokładnie to, co liczy interfejs organizatora —
-- `regulars.length` na stronie meczu (potwierdzone i nierezerwowe wpisy) —
-- bo to jest liczba, którą organizator ma na ekranie i z którą porównuje
-- powiadomienie. Osobna, dokładniejsza reguła dla ról dałaby powiadomienie
-- niespójne z tym, co widać na stronie.
--
-- Wyzwalacz, nie kod aplikacji — powód identyczny jak w `065`, `070` i `072`:
-- `notifications` (`025`) nie ma polityki INSERT, bo powiadomienie zawsze pisze
-- się KOMU INNEMU niż ten, kto wywołał akcję. Jeden wyzwalacz na
-- INSERT/UPDATE/DELETE łapie wszystkie drogi do zmiany składu naraz — zwykły
-- zapis (`dolacz_do_meczu`, `078`), akceptację prośby (`approveParticipant`),
-- przyjęcie zwolnionego miejsca (`acceptReserveClaim`), usunięcie gracza
-- i rezygnację — zamiast wołania z każdego miejsca osobno.
--
-- Kanał: skrzynka w aplikacji (dzwonek), ta sama co `025`, `062`, `065`, `067`,
-- `070`, `072`, `076`.

CREATE OR REPLACE FUNCTION powiadom_o_zmianie_kompletu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id     UUID;
  v_organizer_id UUID;
  v_tytul        TEXT;
  v_data         DATE;
  v_godz         TIME;
  v_status       TEXT;
  v_max          INT;
  v_po           INT;
  v_przed        INT;
  v_rezerwa      INT;
  v_imie         TEXT;
BEGIN
  -- W wyzwalaczu DELETE zmienna NEW nie jest przypisana — nie wolno jej dotknąć.
  IF TG_OP = 'DELETE' THEN v_event_id := OLD.event_id; ELSE v_event_id := NEW.event_id; END IF;

  SELECT organizer_id, coalesce(title, sport), event_date, event_time, status, max_players
    INTO v_organizer_id, v_tytul, v_data, v_godz, v_status, v_max
    FROM events WHERE id = v_event_id;

  -- Brak wiersza meczu = kaskada z `DELETE FROM events`; poza tym mecz odwołany
  -- albo miniony — zmiana składu nikogo już nie obchodzi.
  IF v_organizer_id IS NULL OR v_status <> 'active' OR v_data < current_date THEN
    RETURN NULL;
  END IF;

  -- Organizator sam zmienił skład (usunął gracza, przyjął prośbę, dopisał
  -- gościa) — wie o tym, bo właśnie to zrobił.
  IF auth.uid() IS NOT NULL AND auth.uid() = v_organizer_id THEN
    RETURN NULL;
  END IF;

  -- Liczymy dokładnie to, co liczy interfejs (`regulars`): wpisy potwierdzone
  -- i nierezerwowe. „Obserwuję" (`rsvp = 'maybe'`) jest zapisywane jako rezerwa,
  -- więc odpada samo.
  SELECT count(*) INTO v_po
    FROM event_participants
   WHERE event_id = v_event_id
     AND pending_approval IS NOT TRUE
     AND is_reserve IS NOT TRUE;

  -- Stan sprzed operacji: wyzwalacz AFTER widzi już nowy stan tabeli, więc
  -- wystarczy cofnąć wkład tego jednego wiersza, którego operacja dotyczyła.
  v_przed := v_po;
  IF TG_OP <> 'INSERT' AND OLD.pending_approval IS NOT TRUE AND OLD.is_reserve IS NOT TRUE THEN
    v_przed := v_przed + 1;
  END IF;
  IF TG_OP <> 'DELETE' AND NEW.pending_approval IS NOT TRUE AND NEW.is_reserve IS NOT TRUE THEN
    v_przed := v_przed - 1;
  END IF;

  -- ── Niekomplet → komplet ─────────────────────────────────────────────────
  IF v_przed < v_max AND v_po >= v_max THEN
    INSERT INTO notifications (user_id, type, title, body, event_id)
    VALUES (v_organizer_id, 'komplet_skladu', 'Masz komplet',
      coalesce(v_tytul, 'Mecz') || ' — ' || to_char(v_data, 'DD.MM')
        || ', godz. ' || to_char(v_godz, 'HH24:MI') || '. Skład jest pełny: '
        || v_po || ' z ' || v_max || '.',
      v_event_id);
    RETURN NULL;
  END IF;

  -- ── Komplet → niekomplet ─────────────────────────────────────────────────
  IF v_przed >= v_max AND v_po < v_max THEN
    -- Kto realnie czeka w kolejce: bez „obserwuję", bez czekających na
    -- akceptację i bez tych, którzy już raz miejsce przepuścili.
    SELECT count(*) INTO v_rezerwa
      FROM event_participants
     WHERE event_id = v_event_id
       AND is_reserve IS TRUE
       AND pending_approval IS NOT TRUE
       AND rsvp <> 'maybe'
       AND claim_passed IS NOT TRUE;

    v_imie := coalesce(CASE WHEN TG_OP = 'DELETE' THEN OLD.name ELSE NEW.name END, 'Ktoś');

    INSERT INTO notifications (user_id, type, title, body, event_id)
    VALUES (v_organizer_id, 'zwolnilo_sie_miejsce', 'Zwolniło się miejsce',
      v_imie || ' wypisał(a) się z meczu: ' || coalesce(v_tytul, 'Mecz') || ' — '
        || to_char(v_data, 'DD.MM') || ', godz. ' || to_char(v_godz, 'HH24:MI')
        || '. Skład: ' || v_po || ' z ' || v_max || '. '
        || CASE WHEN v_rezerwa > 0
                THEN 'Miejsce trafia do pierwszej osoby z rezerwy (czeka ich ' || v_rezerwa || ').'
                ELSE 'Nie ma nikogo na rezerwie — trzeba znaleźć zmiennika.' END,
      v_event_id);
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_zmianie_kompletu ON event_participants;
CREATE TRIGGER trg_powiadom_o_zmianie_kompletu
  AFTER INSERT OR UPDATE OR DELETE ON event_participants
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_zmianie_kompletu();


-- ─────────────────────────────────────────────────────────────────────────
-- 082_guest_self_signup.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 082: Self-service guest signup without account
--
-- Pozwala niezalogowanemu graczowi zapisać się na mecz bez konta, podając imię
-- i e-mail. Tworzy wpis gościa z `claim_token`, który pozwoli mu później
-- przejąć ten wpis po założeniu konta.
--
-- Model: gość mówi "zapisz mnie jako [imię] pod [email]", system tworzy
-- `event_participants` z `user_id = NULL`, `is_guest = true`, `guest_email`,
-- i losowym `claim_token` generowanym triggerem `nadaj_token_gosciowi()` (066).
--
-- Reguły pojemności są identyczne jak przy normalnym zapisie (`czy_na_rezerwe`).
-- RLS nie pozwala bezpośredniego INSERT-u dla anon — potrzebna funkcja
-- `SECURITY DEFINER`.

-- ============================================================================
-- Dodaj kolumny do `event_participants` dla danych gościa
-- ============================================================================

ALTER TABLE event_participants
  ADD COLUMN IF NOT EXISTS guest_email TEXT,
  ADD COLUMN IF NOT EXISTS guest_phone TEXT;

COMMENT ON COLUMN event_participants.guest_email IS
  'E-mail gościa zapisanego bez konta (self-service signup)';

COMMENT ON COLUMN event_participants.guest_phone IS
  'Numer telefonu gościa (opcjonalnie)';

-- ============================================================================
-- Funkcja: dołączenie do meczu jako gość bez konta
-- ============================================================================
--
-- Przyjmuje: event_id, imię, e-mail, opcjonalnie rolę i płatność.
-- Robi to samo co `dolacz_do_meczu()`, ale dla auth.uid() = NULL.
--
-- Zwraca: `claim_token` (do przejęcia wpisu linkiem) i `event_id` (do powrotu).

CREATE OR REPLACE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false
)
RETURNS TABLE (claim_token UUID, event_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_nowy_token uuid;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
BEGIN
  -- Walidacja imienia
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  -- Walidacja e-maila (prymitywna, bardziej szczegółową weryfikuje Supabase Auth)
  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;

  -- Czy mecz istnieje?
  IF NOT EXISTS (SELECT 1 FROM events WHERE id = p_event_id) THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;

  -- Czy mecz nie został odwołany?
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  -- Odśwież kolejkę rezerwowych (wygasłe oferty przepadają, miejsca przechodzą dalej)
  PERFORM sync_reserve_claim(p_event_id);

  -- Sprawdź pojemność i zdecyduj czy rezerwa
  v_rezerwa := czy_na_rezerwe(p_event_id, p_bramkarz);

  -- Wstaw wiersz gościa
  INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    false
  );

  -- Pobierz `claim_token` z wiersza, który właśnie wstawiliśmy
  -- (został wygenerowany triggerem `nadaj_token_gosciowi`)
  SELECT claim_token INTO v_nowy_token
    FROM event_participants
   WHERE event_id = p_event_id
     AND user_id IS NULL
     AND is_guest = true
     AND name = v_imie_clean
     AND guest_email = v_email_clean
   ORDER BY created_at DESC
   LIMIT 1;

  RETURN QUERY SELECT v_nowy_token, p_event_id;
END;
$$;

-- Zezwol anonimom na wywołanie
GRANT EXECUTE ON FUNCTION dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN)
  TO anon, authenticated;

-- ============================================================================
-- Weryfikacja: trigger `nadaj_token_gosciowi` istnieje (z migracji 066)
-- ============================================================================
-- Trigger generuje `claim_token` dla każdego nowego wiersza gościa.
-- Jeśli go nie ma, funkcja wyżej nie będzie działać — ale to powinno być
-- niemożliwe, bo migracja 066 jest dawna (lipiec 2024+).

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.triggers
     WHERE trigger_name = 'trg_nadaj_token_gosciowi'
  ) THEN
    RAISE WARNING 'Trigger nadaj_token_gosciowi nie istnieje — migracjajest niekompletna?';
  END IF;
END $$;


-- ─────────────────────────────────────────────────────────────────────────
-- 083_fix_guest_signup_claim_token.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 083: Fix ambiguous claim_token in guest signup function
--
-- Migracja 082 ma błąd SQL: SELECT claim_token bez prefiksu tabeli powoduje
-- "column reference 'claim_token' is ambiguous" w niektórych kontekstach.
--
-- Rozwiązanie: zmienić INSERT + SELECT na INSERT...RETURNING z jawnym prefixem.
-- To jest bardziej efektywne (jedna operacja zamiast dwóch) i unika dwuznaczności.

CREATE OR REPLACE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false
)
RETURNS TABLE (claim_token UUID, event_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
BEGIN
  -- Walidacja imienia
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  -- Walidacja e-maila (prymitywna, bardziej szczegółową weryfikuje Supabase Auth)
  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;

  -- Czy mecz istnieje?
  IF NOT EXISTS (SELECT 1 FROM events WHERE id = p_event_id) THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;

  -- Czy mecz nie został odwołany?
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  -- Odśwież kolejkę rezerwowych (wygasłe oferty przepadają, miejsca przechodzą dalej)
  PERFORM sync_reserve_claim(p_event_id);

  -- Sprawdź pojemność i zdecyduj czy rezerwa
  v_rezerwa := czy_na_rezerwe(p_event_id, p_bramkarz);

  -- Wstaw wiersz gościa i zwróć claim_token
  -- (token generuje trigger nadaj_token_gosciowi automatycznie)
  RETURN QUERY INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    false
  )
  RETURNING event_participants.claim_token, p_event_id;
END;
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 084_powiadomienie_o_koncie_z_wpisem_goscia.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 084: Powiadom istniejące/nowe konto o niepotwierdzonym wpisie gościa
--
-- Problem. Ktoś zapisuje się na mecz jako gość (imię + e-mail, bez logowania),
-- a pod tym e-mailem od dawna istnieje konto — albo dopiero za chwilę je
-- założy, osobno, bez związku z tym meczem. W obu przypadkach wpis gościa
-- czeka na przejęcie linkiem (`claim_token`, migracja `066`), ale nikt mu o tym
-- nie mówi — trzeba trafić na link ręcznie.
--
-- Rozwiązanie. Dwa triggery po obu stronach tego samego skojarzenia po
-- e-mailu:
--   A) nowy wpis gościa -> jeśli e-mail pasuje do JUŻ ISTNIEJĄCEGO konta,
--      powiadomienie trafia do tego konta od razu.
--   B) nowe konto -> jeśli e-mail pasuje do JUŻ ISTNIEJĄCYCH nieprzejętych
--      wpisów gościa, powiadomienie(a) trafiają do świeżo założonego konta.
--
-- Świadomie BEZ automatycznego przejęcia. Przejęcie nadal wymaga kliknięcia
-- w link i `auth.uid()` (funkcja `przejmij_wpis_goscia`, migracja `066`) —
-- inaczej ktokolwiek wpisujący cudzy e-mail w formularzu gościa mógłby
-- podpiąć dowolny mecz pod nieswoje konto bez żadnej weryfikacji. To tylko
-- powiadomienie z gotowym linkiem; przejęcie jest osobną, świadomą decyzją
-- właściciela konta.

-- ============================================================================
-- Kolumna z tokenem, żeby powiadomienie mogło zbudować link przejęcia
-- ============================================================================

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS claim_token uuid;

COMMENT ON COLUMN notifications.claim_token IS
  'Dla typu niepotwierdzony_wpis_goscia — token do /gracz/przejmij/[token]';

-- Trigger B (poniżej) przeszukuje po e-mailu wszystkie nieprzejęte wpisy
-- gościa — bez indeksu byłby to skan całej tabeli przy każdej rejestracji.
CREATE INDEX IF NOT EXISTS idx_participants_guest_email_unclaimed
  ON event_participants (lower(guest_email))
  WHERE is_guest = true AND user_id IS NULL AND claim_token IS NOT NULL;

-- ============================================================================
-- A) Nowy wpis gościa -> istniejące konto z tym samym e-mailem
-- ============================================================================

CREATE OR REPLACE FUNCTION powiadom_istniejace_konto_o_wpisie_goscia()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_tytul   text;
BEGIN
  IF NOT (NEW.is_guest AND NEW.guest_email IS NOT NULL AND NEW.claim_token IS NOT NULL) THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_user_id
    FROM auth.users
   WHERE lower(email) = lower(NEW.guest_email)
   LIMIT 1;

  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT coalesce(title, sport) INTO v_tytul FROM events WHERE id = NEW.event_id;

  INSERT INTO notifications (user_id, type, title, body, event_id, claim_token)
  VALUES (
    v_user_id,
    'niepotwierdzony_wpis_goscia',
    'Masz niepotwierdzony zapis na mecz',
    coalesce(v_tytul, 'mecz') || ' — to Ty? Potwierdź, żeby dołączyć do składu na swoim koncie.',
    NEW.event_id,
    NEW.claim_token
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_istniejace_konto ON event_participants;
CREATE TRIGGER trg_powiadom_istniejace_konto
  AFTER INSERT ON event_participants
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_istniejace_konto_o_wpisie_goscia();

-- ============================================================================
-- B) Nowe konto -> istniejące nieprzejęte wpisy gościa z tym samym e-mailem
-- ============================================================================

CREATE OR REPLACE FUNCTION powiadom_o_niepotwierdzonych_wpisach_goscia()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT ep.event_id, ep.claim_token, coalesce(e.title, e.sport) AS tytul
      FROM event_participants ep
      JOIN events e ON e.id = ep.event_id
     WHERE ep.is_guest = true
       AND ep.user_id IS NULL
       AND ep.claim_token IS NOT NULL
       AND ep.guest_email IS NOT NULL
       AND lower(ep.guest_email) = lower(NEW.email)
  LOOP
    INSERT INTO notifications (user_id, type, title, body, event_id, claim_token)
    VALUES (
      NEW.id,
      'niepotwierdzony_wpis_goscia',
      'Masz niepotwierdzony zapis na mecz',
      coalesce(r.tytul, 'mecz') || ' — to Ty? Potwierdź, żeby dołączyć do składu na swoim koncie.',
      r.event_id,
      r.claim_token
    );
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_niepotwierdzonych_wpisach ON auth.users;
CREATE TRIGGER trg_powiadom_o_niepotwierdzonych_wpisach
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_niepotwierdzonych_wpisach_goscia();


-- ─────────────────────────────────────────────────────────────────────────
-- 085_zapobiegaj_duplikatom_wpisu_goscia.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 085: Zapobiegaj duplikatom wpisu gościa na ten sam mecz
--
-- Problem znaleziony na produkcji: `dolacz_do_meczu_jako_goscie()` (082/083) w ogóle
-- nie sprawdzała, czy podany e-mail już jest uczestnikiem TEGO meczu. Ten sam e-mail
-- mógł zapisać się jako gość dwa, trzy razy na jeden mecz — zaburzało to licznik
-- miejsc i skład. Przypadek realny: konto już miało przejęty wpis w meczu X,
-- a self-service zapis z tym samym mailem i tak wstawiał kolejne wiersze-gościa.
--
-- Rozwiązanie: dwa sprawdzenia na starcie funkcji, PRZED sync_reserve_claim()
-- (który ma efekty uboczne w kolejce rezerwowych — nie powinien się uruchamiać
-- dla żądania, które i tak zostanie odrzucone albo obsłużone idempotentnie).
--
-- 1. Ten sam e-mail już ma wpis w tym meczu (dowolny — gość albo przejęty):
--    - nieprzejęty gość -> zwróć jego istniejący claim_token zamiast tworzyć
--      duplikat (idempotentnie; pokrywa też podwójny klik "Zapisz się" przy
--      słabym połączeniu, nie tylko świadomy powtórny zapis),
--    - już przejęty (prawdziwe konto) -> odrzuć.
-- 2. E-mail pasuje do konta, które jest już uczestnikiem tego meczu przez
--    normalne (zalogowane) dołączenie — niezależnie od tego, czy guest_email
--    było kiedykolwiek ustawione na tamtym wierszu.

CREATE OR REPLACE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false
)
RETURNS TABLE (claim_token UUID, event_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
  v_istniejacy_token uuid;
BEGIN
  -- Walidacja imienia
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  -- Walidacja e-maila (prymitywna, bardziej szczegółową weryfikuje Supabase Auth)
  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;

  -- Czy mecz istnieje?
  IF NOT EXISTS (SELECT 1 FROM events WHERE id = p_event_id) THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;

  -- Czy mecz nie został odwołany?
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  -- Ten sam e-mail już ma wpis w tym meczu?
  SELECT ep.claim_token INTO v_istniejacy_token
    FROM event_participants ep
   WHERE ep.event_id = p_event_id
     AND ep.guest_email IS NOT NULL
     AND lower(ep.guest_email) = lower(v_email_clean)
   LIMIT 1;

  IF FOUND THEN
    IF v_istniejacy_token IS NULL THEN
      RAISE EXCEPTION 'Jesteś już zapisany na ten mecz.';
    END IF;
    -- Nieprzejęty gość z tym samym mailem — zwróć istniejący token zamiast
    -- wstawiać duplikat.
    RETURN QUERY SELECT v_istniejacy_token, p_event_id;
    RETURN;
  END IF;

  -- E-mail pasuje do konta, które jest już uczestnikiem tego meczu przez
  -- normalne (zalogowane) dołączenie.
  IF EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN event_participants ep ON ep.user_id = u.id AND ep.event_id = p_event_id
     WHERE lower(u.email) = lower(v_email_clean)
  ) THEN
    RAISE EXCEPTION 'Jesteś już zapisany na ten mecz.';
  END IF;

  -- Odśwież kolejkę rezerwowych (wygasłe oferty przepadają, miejsca przechodzą dalej)
  PERFORM sync_reserve_claim(p_event_id);

  -- Sprawdź pojemność i zdecyduj czy rezerwa
  v_rezerwa := czy_na_rezerwe(p_event_id, p_bramkarz);

  -- Wstaw wiersz gościa i zwróć claim_token
  -- (token generuje trigger nadaj_token_gosciowi automatycznie)
  RETURN QUERY INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    false
  )
  RETURNING event_participants.claim_token, p_event_id;
END;
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 086_rpc_powiadomienie_braku_nazwy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 086_rpc_powiadomienie_braku_nazwy.sql
--
-- Trigger `powiadom_o_braku_nazwy` (070, poprawiony w 071) jest poprawnie
-- zdefiniowany i włączony na `auth.users`, ale w produkcyjnej bazie NIGDY nie
-- wstawił ani jednego powiadomienia `uzupelnij_profil` — mimo dziesiątek kont
-- z niepełną nazwą założonych po migracji 071 (zweryfikowane zapytaniem po
-- danych produkcyjnych, 2026-08-12). Trigger `on_auth_user_created` na tej
-- samej tabeli, z tym samym zdarzeniem (AFTER INSERT), działa niezawodnie
-- (profile powstają) — przyczyna rozjazdu nie jest znana z analizy statycznej
-- ani z ręcznej symulacji przez SQL Editor (który sam nie odtwarza kontekstu
-- wykonania GoTrue, więc dalsza diagnoza stamtąd nie ma sensu).
--
-- Zamiast dalej diagnozować GoTrue z zewnątrz, przenosimy decyzję na
-- front-end: dokładnie ten sam warunek (`isPelneImie` z profileName.ts),
-- który już steruje banerem na pulpicie, steruje teraz też wywołaniem tej
-- funkcji (`lib/auth.tsx`, `onAuthStateChange`). Jedno źródło prawdy zamiast
-- dwóch niezależnych implementacji tego samego testu.
--
-- Trigger z 070/071 ZOSTAJE — jeśli kiedyś zacznie działać, warunek
-- NOT EXISTS niżej zapobiega duplikatowi niezależnie od tego, kto wstawi
-- pierwszy.
CREATE OR REPLACE FUNCTION zglos_brak_pelnej_nazwy()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM notifications
     WHERE user_id = auth.uid() AND type = 'uzupelnij_profil'
  ) THEN
    RETURN;
  END IF;

  INSERT INTO notifications (user_id, type, title, body)
  VALUES (
    auth.uid(),
    'uzupelnij_profil',
    'Uzupełnij swoje imię',
    'Gracze zobaczą Cię pod nazwą wyprowadzoną z adresu e-mail. Wpisz imię i nazwisko w profilu.'
  );
END;
$$;

REVOKE ALL ON FUNCTION zglos_brak_pelnej_nazwy() FROM public;
GRANT EXECUTE ON FUNCTION zglos_brak_pelnej_nazwy() TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 087_juz_dolaczony_flaga.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 087: Dodaj flagę already_joined do dolacz_do_meczu_jako_goscie()
--
-- Problem: `085` poprawnie blokuje duplikat zapisu (rzuca wyjątek, gdy e-mail już ma
-- konto uczestniczące w tym meczu; zwraca istniejący `claim_token` idempotentnie, gdy
-- to nieprzejęty gość), ale frontend nie potrafił odróżnić świeżego zapisu od zwrotu
-- istniejącego tokenu — obie ścieżki zwracały identyczny kształt `{claim_token, event_id}`.
-- Bez tego ekran po zapisie zawsze pokazywał „Zapisano!", nawet gdy to był drugi klik
-- tym samym mailem.
--
-- Rozwiązanie: trzecia kolumna zwracana przez RPC, `already_joined` — true, gdy funkcja
-- zwróciła istniejący token zamiast wstawiać nowy wiersz; false przy świeżym zapisie.
--
-- Zmiana sygnatury zwrotnej (RETURNS TABLE) wymaga DROP + CREATE — CREATE OR REPLACE nie
-- pozwala zmienić typ zwracany istniejącej funkcji. GRANT znika razem z DROP, więc trzeba
-- go nadać ponownie na końcu.

DROP FUNCTION IF EXISTS dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN);

CREATE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false
)
RETURNS TABLE (claim_token UUID, event_id UUID, already_joined BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
  v_istniejacy_token uuid;
BEGIN
  -- Walidacja imienia
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  -- Walidacja e-maila (prymitywna, bardziej szczegółową weryfikuje Supabase Auth)
  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;

  -- Czy mecz istnieje?
  IF NOT EXISTS (SELECT 1 FROM events WHERE id = p_event_id) THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;

  -- Czy mecz nie został odwołany?
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  -- Ten sam e-mail już ma wpis w tym meczu?
  SELECT ep.claim_token INTO v_istniejacy_token
    FROM event_participants ep
   WHERE ep.event_id = p_event_id
     AND ep.guest_email IS NOT NULL
     AND lower(ep.guest_email) = lower(v_email_clean)
   LIMIT 1;

  IF FOUND THEN
    IF v_istniejacy_token IS NULL THEN
      RAISE EXCEPTION 'Jesteś już zapisany na ten mecz.';
    END IF;
    -- Nieprzejęty gość z tym samym mailem — zwróć istniejący token zamiast
    -- wstawiać duplikat, oznaczając already_joined = true.
    RETURN QUERY SELECT v_istniejacy_token, p_event_id, true;
    RETURN;
  END IF;

  -- E-mail pasuje do konta, które jest już uczestnikiem tego meczu przez
  -- normalne (zalogowane) dołączenie.
  IF EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN event_participants ep ON ep.user_id = u.id AND ep.event_id = p_event_id
     WHERE lower(u.email) = lower(v_email_clean)
  ) THEN
    RAISE EXCEPTION 'Jesteś już zapisany na ten mecz.';
  END IF;

  -- Odśwież kolejkę rezerwowych (wygasłe oferty przepadają, miejsca przechodzą dalej)
  PERFORM sync_reserve_claim(p_event_id);

  -- Sprawdź pojemność i zdecyduj czy rezerwa
  v_rezerwa := czy_na_rezerwe(p_event_id, p_bramkarz);

  -- Wstaw wiersz gościa i zwróć claim_token
  -- (token generuje trigger nadaj_token_gosciowi automatycznie)
  RETURN QUERY INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    false
  )
  RETURNING event_participants.claim_token, p_event_id, false;
END;
$$;

-- Zezwol anonimom na wywołanie (grant znika przy DROP FUNCTION, trzeba nadać ponownie)
GRANT EXECUTE ON FUNCTION dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN)
  TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 088_konto_i_zamek_na_duplikaty.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 088: Wykrywanie istniejącego konta przy zapisie gościa + twardy zamek na duplikaty
--
-- Problem 1 — „mam konto, a apka i tak namawia na zakładanie konta". Po zapisie bez
-- logowania ekran zawsze proponował „Utwórz profil gracza", bo nic w bazie nie mówiło
-- frontendowi, czy podany e-mail ma już konto. Użytkownik dowiadywał się o tym dopiero
-- po wpisaniu hasła i nieudanej rejestracji (`signUpWithEmail` → identities.length === 0).
-- Rozwiązanie: czwarta kolumna zwracana przez RPC, `has_account`.
--
-- Problem 2 — wybór wariantu ekranu był losowy. `087` szukało istniejącego wpisu przez
-- `SELECT … LIMIT 1` BEZ `ORDER BY`. Dla e-maili, które zdążyły nazbierać duplikaty przed
-- migracją `085`, Postgres zwracał raz wiersz przejęty (→ wyjątek, ekran logowania), raz
-- nieprzejętego gościa (→ `already_joined`, ekran zachęty do konta). Rozwiązanie: sprzątamy
-- duplikaty, zakładamy UNIQUE INDEX (duplikat nie ma jak powstać nawet przy wyścigu), a
-- zapytanie dostaje deterministyczne `ORDER BY`.
--
-- Problem 3 — „już zapisany" wracało jako wyjątek, więc frontend rozpoznawał tę sytuację
-- po TREŚCI komunikatu (`msg.includes('już zapisany na ten mecz')`). Ten sam tekst rzucają
-- `066` i `078` dla ścieżki zalogowanej, a każda zmiana copy w SQL po cichu psuła UI.
-- Rozwiązanie: to nie jest błąd, tylko wynik — RPC zwraca wiersz z `claim_token = NULL`
-- i `already_joined = true`. Wyjątki zostają wyłącznie dla realnych błędów.
--
-- UWAGA: krok 1 KASUJE DANE (nadmiarowe wpisy gościa). Bez tego UNIQUE INDEX z kroku 2
-- się nie założy. W chwili pisania migracji dotyczy to 4 wierszy na 2 meczach.


-- ──────────────────────────────────────────────────────────────────────────────
-- 1. Deduplikacja istniejących wpisów gościa
-- ──────────────────────────────────────────────────────────────────────────────
-- Zostaje jeden wiersz na parę (mecz, e-mail): najpierw ten przejęty przez konto
-- (`claim_token IS NULL` — ma właściciela, jego usunięcie odcięłoby kogoś od meczu),
-- w drugiej kolejności najstarszy, bo to on trzyma pozycję w kolejce rezerwowych.
--
-- Podgląd tego, co zniknie (odpal przed migracją, jeśli chcesz zobaczyć listę):
--   SELECT ep.id, ep.event_id, ep.name, ep.guest_email, ep.created_at
--     FROM event_participants ep
--     JOIN (SELECT event_id, lower(guest_email) AS email FROM event_participants
--            WHERE guest_email IS NOT NULL
--            GROUP BY 1, 2 HAVING count(*) > 1) d
--       ON d.event_id = ep.event_id AND d.email = lower(ep.guest_email);

WITH ranking AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY event_id, lower(guest_email)
      ORDER BY (claim_token IS NULL) DESC, created_at
    ) AS pozycja
  FROM event_participants
  WHERE guest_email IS NOT NULL
)
DELETE FROM event_participants
 WHERE id IN (SELECT id FROM ranking WHERE pozycja > 1);


-- ──────────────────────────────────────────────────────────────────────────────
-- 2. Zamek: jeden e-mail = jeden wpis w meczu
-- ──────────────────────────────────────────────────────────────────────────────
-- Warunek `guest_email IS NOT NULL` zostawia poza indeksem gości dopisanych ręcznie przez
-- organizatora (`addGuest` nie zbiera e-maila) — ci mogą się powtarzać do woli.
CREATE UNIQUE INDEX IF NOT EXISTS idx_participants_unique_guest_email
  ON event_participants (event_id, lower(guest_email))
  WHERE guest_email IS NOT NULL;


-- ──────────────────────────────────────────────────────────────────────────────
-- 3. RPC z kolumną has_account i wynikiem zamiast wyjątku
-- ──────────────────────────────────────────────────────────────────────────────
-- Zmiana kształtu RETURNS TABLE wymaga DROP + CREATE (CREATE OR REPLACE nie pozwala
-- zmienić typu zwracanego). GRANT znika razem z DROP — jest nadany ponownie na końcu.

DROP FUNCTION IF EXISTS dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN);

CREATE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false
)
RETURNS TABLE (claim_token UUID, event_id UUID, already_joined BOOLEAN, has_account BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
  v_istniejacy_token uuid;
  v_ma_wpis boolean;
  v_ma_konto boolean;
BEGIN
  -- Walidacja imienia
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  -- Walidacja e-maila (prymitywna, bardziej szczegółową weryfikuje Supabase Auth)
  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;

  -- Czy mecz istnieje?
  IF NOT EXISTS (SELECT 1 FROM events WHERE id = p_event_id) THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;

  -- Czy mecz nie został odwołany?
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  -- Czy ten e-mail ma konto w Bojo? Pytanie GLOBALNE (nie „czy jest w tym meczu"), bo
  -- decyduje o tym, czy ekran po zapisie zachęca do REJESTRACJI czy do LOGOWANIA.
  -- auth.users jest niedostępne dla anona — stąd SECURITY DEFINER.
  SELECT EXISTS (
    SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(v_email_clean)
  ) INTO v_ma_konto;

  -- Ten sam e-mail już ma wpis w tym meczu? ORDER BY, bo przy danych sprzed kroku 1
  -- wybór wiersza decydował o wariancie ekranu — wiersz przejęty (z właścicielem)
  -- ma pierwszeństwo nad nieprzejętym gościem.
  SELECT ep.claim_token, true
    INTO v_istniejacy_token, v_ma_wpis
    FROM event_participants ep
   WHERE ep.event_id = p_event_id
     AND ep.guest_email IS NOT NULL
     AND lower(ep.guest_email) = lower(v_email_clean)
   ORDER BY (ep.claim_token IS NULL) DESC, ep.created_at
   LIMIT 1;

  IF v_ma_wpis THEN
    IF v_istniejacy_token IS NULL THEN
      -- Wpis ma już właściciela (konto przejęło zapis). Nie ma czego przejmować —
      -- frontend rozpozna to po pustym tokenie i pokaże ekran „zaloguj się".
      RETURN QUERY SELECT NULL::uuid, p_event_id, true, v_ma_konto;
      RETURN;
    END IF;
    -- Nieprzejęty gość z tym samym mailem — zwróć istniejący token zamiast
    -- wstawiać duplikat, oznaczając already_joined = true.
    RETURN QUERY SELECT v_istniejacy_token, p_event_id, true, v_ma_konto;
    RETURN;
  END IF;

  -- E-mail pasuje do konta, które jest już uczestnikiem tego meczu przez
  -- normalne (zalogowane) dołączenie — też nie ma czego przejmować.
  IF EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN event_participants ep ON ep.user_id = u.id AND ep.event_id = p_event_id
     WHERE lower(u.email) = lower(v_email_clean)
  ) THEN
    RETURN QUERY SELECT NULL::uuid, p_event_id, true, true;
    RETURN;
  END IF;

  -- Odśwież kolejkę rezerwowych (wygasłe oferty przepadają, miejsca przechodzą dalej)
  PERFORM sync_reserve_claim(p_event_id);

  -- Sprawdź pojemność i zdecyduj czy rezerwa
  v_rezerwa := czy_na_rezerwe(p_event_id, p_bramkarz);

  -- Wstaw wiersz gościa i zwróć claim_token
  -- (token generuje trigger nadaj_token_gosciowi automatycznie)
  RETURN QUERY INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    false
  )
  RETURNING event_participants.claim_token, p_event_id, false, v_ma_konto;
END;
$$;

-- Zezwol anonimom na wywołanie (grant znika przy DROP FUNCTION, trzeba nadać ponownie)
GRANT EXECUTE ON FUNCTION dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN)
  TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 089_delegaci_wydarzenia.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 089: Delegowanie uprawnień organizatora — dla meczów, gdzie organizator nie
-- gra albo dzieli się obowiązkami z kimś zaufanym z ekipy.
--
-- Delegatem może zostać wyłącznie osoba już powiązana z meczem: uczestnik
-- (regularny, z kontem) albo — jeśli mecz jest przypięty do grupy — członek
-- tej grupy. Bez nowego mechanizmu zaproszeń: to zawsze ktoś, kogo organizator
-- już zna z kontekstu meczu/grupy (patrz frontend/src/lib/eventDelegates.ts).
--
-- Trzy niezależne przełączniki, bo różni ludzie dostają różny zakres zaufania:
--   can_edit             — jak organizator: termin, miejsce, ustawienia,
--                          odwołanie meczu. Fizyczne USUNIĘCIE zostaje tylko
--                          dla prawdziwego organizatora/admina.
--   can_manage_squad     — dzieli drużyny, wpisuje wynik, dodaje/usuwa
--                          uczestników, akceptuje prośby o dołączenie,
--                          zaprasza gości, oznacza nieobecność.
--   can_manage_payments  — oznacza kto zapłacił, zmienia zaakceptowane metody
--                          płatności i numer BLIK, wysyła rozliczenie.
--
-- Samą listę delegatów zarządza WYŁĄCZNIE prawdziwy organizator (nie inny
-- delegat, nawet z can_edit) — inaczej powstałby łańcuch przekazywania
-- uprawnień, którego nikt by nie kontrolował.

CREATE TABLE IF NOT EXISTS event_delegates (
  event_id             UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id              UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  can_edit             BOOLEAN NOT NULL DEFAULT false,
  can_manage_squad     BOOLEAN NOT NULL DEFAULT false,
  can_manage_payments  BOOLEAN NOT NULL DEFAULT false,
  granted_by           UUID NOT NULL REFERENCES auth.users(id),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id),
  -- Wiersz bez żadnego uprawnienia nie ma sensu — UI usuwa go zamiast
  -- zapisywać same "false", ale to zabezpieczenie na wypadek błędu w kliencie.
  CONSTRAINT at_least_one_permission CHECK (can_edit OR can_manage_squad OR can_manage_payments)
);

CREATE INDEX IF NOT EXISTS idx_event_delegates_user ON event_delegates (user_id);

ALTER TABLE event_delegates ENABLE ROW LEVEL SECURITY;

-- Widzi organizator (żeby zarządzać listą), sam zainteresowany (żeby UI
-- wiedziało, co może) i admin.
DROP POLICY IF EXISTS "Organizer, self and admin read delegates" ON event_delegates;
CREATE POLICY "Organizer, self and admin read delegates"
  ON event_delegates FOR SELECT
  USING (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM events WHERE id = event_id AND organizer_id = auth.uid())
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin)
  );

-- Pisze WYŁĄCZNIE prawdziwy organizator (+ admin, spójnie z resztą admin-owych
-- wyjątków w bazie, np. 040_admin_delete_events.sql).
DROP POLICY IF EXISTS "Only organizer or admin manages delegates" ON event_delegates;
CREATE POLICY "Only organizer or admin manages delegates"
  ON event_delegates FOR ALL
  USING (
    EXISTS (SELECT 1 FROM events WHERE id = event_id AND organizer_id = auth.uid())
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM events WHERE id = event_id AND organizer_id = auth.uid())
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin)
  );

-- ---- Trzy pomocnicze funkcje do użycia w politykach innych tabel ----
-- Osobne funkcje (nie jedna z parametrem tekstowym) celowo: literówka w
-- nazwie kolumny przy tworzeniu polityki da błąd składni SQL od razu, a nie
-- ciche "zawsze false" przy literówce w stringu. SECURITY DEFINER + search_path,
-- bo wywołanie z wnętrza polityki RLS innej tabeli inaczej mogłoby się nie
-- powieść przez brak uprawnień do odczytu event_delegates/events w kontekście
-- wywołującego (wzorzec jak w istniejących funkcjach SECURITY DEFINER, np.
-- zglos_brak_pelnej_nazwy z migracji 086).

CREATE OR REPLACE FUNCTION can_edit_event(p_event_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND organizer_id = auth.uid())
      OR EXISTS (SELECT 1 FROM event_delegates WHERE event_id = p_event_id AND user_id = auth.uid() AND can_edit);
$$;

CREATE OR REPLACE FUNCTION can_manage_squad(p_event_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND organizer_id = auth.uid())
      OR EXISTS (SELECT 1 FROM event_delegates WHERE event_id = p_event_id AND user_id = auth.uid() AND (can_edit OR can_manage_squad));
$$;

CREATE OR REPLACE FUNCTION can_manage_payments(p_event_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND organizer_id = auth.uid())
      OR EXISTS (SELECT 1 FROM event_delegates WHERE event_id = p_event_id AND user_id = auth.uid() AND (can_edit OR can_manage_payments));
$$;

GRANT EXECUTE ON FUNCTION can_edit_event(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION can_manage_squad(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION can_manage_payments(UUID) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 090_rozszerzenie_rls_o_delegatow.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 090: Rozszerzenie istniejących polityk RLS o delegatów z migracji 089.
--
-- `events` UPDATE dostaje can_edit_event() — pełna edycja, włącznie z
-- odwołaniem meczu (UPDATE status='cancelled'). Fizyczne USUNIĘCIE (DELETE)
-- zostaje bez zmian: tylko prawdziwy organizator/admin.
--
-- `event_participants` UPDATE/INSERT/DELETE dostają can_manage_squad() —
-- świadomy kompromis: RLS w Postgresie jest na poziomie wiersza, nie kolumny,
-- więc UPDATE tej tabeli pokrywa zarówno pola składowe (is_reserve, team,
-- pending_approval) jak i has_paid. Rozdzielenie tego czysto między
-- can_manage_squad a can_manage_payments wymagałoby przepisania wszystkich
-- zapisów na dedykowane RPC — nieproporcjonalny refaktor względem ryzyka (to
-- wciąż tylko wiersz uczestnictwa W TYM meczu, nie cała tabela events).
-- Polityka dostaje więc OBA warunki, a precyzyjny podział "kto klika co"
-- pilnuje UI — dokładnie jak dziś robi to MatchResultForm z parametrem
-- organizerId, świadomie nieużywanym poza samym gate'em w komponencie.
--
-- Płatności na `events` (accepted_payment_methods, blik_phone) NIE dostają
-- rozszerzenia ogólnej polityki UPDATE — ta tabela ma ~30 kolumn niezwiązanych
-- z płatnościami, więc delegat od płatności dostałby możliwość zmiany
-- dowolnego pola wydarzenia. Zamiast tego: dedykowana funkcja RPC
-- event_set_payment_settings(), która modyfikuje WYŁĄCZNIE te dwie kolumny.

-- ---- events: pełna edycja + odwołanie ----
DROP POLICY IF EXISTS "Organizer updates own events" ON events;
CREATE POLICY "Organizer or edit-delegate updates events"
  ON events FOR UPDATE
  USING (auth.uid() = organizer_id OR can_edit_event(id))
  WITH CHECK (auth.uid() = organizer_id OR can_edit_event(id));

-- ---- event_participants: skład + płatności (patrz uzasadnienie wyżej) ----
DROP POLICY IF EXISTS "Organizer updates participants" ON event_participants;
DROP POLICY IF EXISTS "Organiser updates participant" ON event_participants;
CREATE POLICY "Organizer or delegate updates participants"
  ON event_participants FOR UPDATE
  USING (
    auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id) OR can_manage_payments(event_id)
  )
  WITH CHECK (
    auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id) OR can_manage_payments(event_id)
  );

DROP POLICY IF EXISTS "Join or organiser adds guest" ON event_participants;
CREATE POLICY "Join or organiser or delegate adds guest"
  ON event_participants FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    OR auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id)
  );

DROP POLICY IF EXISTS "Leave or organiser removes" ON event_participants;
CREATE POLICY "Leave or organiser or delegate removes"
  ON event_participants FOR DELETE
  USING (
    auth.uid() = user_id
    OR auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id)
  );

-- ---- team_proposals: zatwierdzanie i moderacja ----
DROP POLICY IF EXISTS "Author or organizer deletes proposal" ON team_proposals;
CREATE POLICY "Author or organizer or delegate deletes proposal" ON team_proposals FOR DELETE
  USING (
    auth.uid() = proposed_by
    OR auth.uid() = (SELECT organizer_id FROM events WHERE id = team_proposals.event_id)
    OR can_manage_squad(team_proposals.event_id)
  );

DROP POLICY IF EXISTS "Organizer accepts proposal" ON team_proposals;
CREATE POLICY "Organizer or delegate accepts proposal" ON team_proposals FOR UPDATE
  USING     (
    auth.uid() = (SELECT organizer_id FROM events WHERE id = team_proposals.event_id)
    OR can_manage_squad(team_proposals.event_id)
  )
  WITH CHECK(
    auth.uid() = (SELECT organizer_id FROM events WHERE id = team_proposals.event_id)
    OR can_manage_squad(team_proposals.event_id)
  );

-- accept_team_proposal() pisze na cudzych wierszach event_participants (stąd
-- SECURITY DEFINER) — sprawdzenie uprawnień jest wewnątrz funkcji, nie w RLS.
CREATE OR REPLACE FUNCTION accept_team_proposal(p_proposal_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id UUID;
BEGIN
  SELECT event_id INTO v_event_id FROM team_proposals WHERE id = p_proposal_id;
  IF v_event_id IS NULL THEN
    RAISE EXCEPTION 'Propozycja nie istnieje';
  END IF;

  IF auth.uid() <> (SELECT organizer_id FROM events WHERE id = v_event_id)
     AND NOT can_manage_squad(v_event_id) THEN
    RAISE EXCEPTION 'Tylko organizator może zatwierdzić składy';
  END IF;

  UPDATE event_participants SET team = NULL WHERE event_id = v_event_id;

  UPDATE event_participants ep
     SET team = pick.team
    FROM team_proposal_picks pick
   WHERE pick.proposal_id = p_proposal_id
     AND pick.participant_id = ep.id;

  UPDATE team_proposals SET status = 'accepted' WHERE id = p_proposal_id;
END;
$$;

-- set_event_teams_published() był SECURITY INVOKER z warunkiem organizer_id
-- wpisanym wprost w WHERE — zamiana na SECURITY DEFINER + can_manage_squad(),
-- bo ogólna polityka UPDATE na `events` (wyżej) celowo NIE obejmuje
-- can_manage_squad (żeby delegat od składów nie mógł zmieniać dowolnych pól
-- wydarzenia) — bez tej zmiany delegat od składów przechodziłby RLS, ale
-- funkcja i tak filtrowałaby jego update do zera wierszy.
CREATE OR REPLACE FUNCTION set_event_teams_published(
  p_event_id  UUID,
  p_published BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT can_manage_squad(p_event_id) THEN
    RAISE EXCEPTION 'Brak uprawnień do publikowania składów tego wydarzenia';
  END IF;
  UPDATE events SET teams_published = p_published WHERE id = p_event_id;
END;
$$;

-- ---- match_results, player_goals: wynik meczu ----
DROP POLICY IF EXISTS "Organizer manages match results" ON match_results;
CREATE POLICY "Organizer or delegate manages match results"
  ON match_results FOR ALL
  USING  (
    EXISTS (SELECT 1 FROM events WHERE id = event_id AND organizer_id = auth.uid())
    OR can_manage_squad(event_id)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM events WHERE id = event_id AND organizer_id = auth.uid())
    OR can_manage_squad(event_id)
  );

DROP POLICY IF EXISTS "Organizer manages player goals" ON player_goals;
CREATE POLICY "Organizer or delegate manages player goals"
  ON player_goals FOR ALL
  USING  (
    EXISTS (SELECT 1 FROM events WHERE id = event_id AND organizer_id = auth.uid())
    OR can_manage_squad(event_id)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM events WHERE id = event_id AND organizer_id = auth.uid())
    OR can_manage_squad(event_id)
  );

-- ---- event_player_invites: zapraszanie graczy do meczu ----
DROP POLICY IF EXISTS "Invitee and organizer read invites" ON event_player_invites;
CREATE POLICY "Invitee, organizer, delegate and admin read invites" ON event_player_invites FOR SELECT
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    OR can_manage_squad(event_id)
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

DROP POLICY IF EXISTS "Organizer and participants invite" ON event_player_invites;
CREATE POLICY "Organizer, delegate, admin or participant invite" ON event_player_invites FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    OR can_manage_squad(event_id)
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
    OR EXISTS (
      SELECT 1 FROM event_participants ep
      WHERE ep.event_id = event_player_invites.event_id
        AND ep.user_id = auth.uid()
        AND ep.pending_approval = false
    )
  );

DROP POLICY IF EXISTS "Organizer or invitee removes invite" ON event_player_invites;
CREATE POLICY "Organizer, delegate, invitee or admin removes invite" ON event_player_invites FOR DELETE
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    OR can_manage_squad(event_id)
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

-- ---- Płatności: RPC dedykowana, nie rozszerzenie ogólnej polityki `events` ----
CREATE OR REPLACE FUNCTION event_set_payment_settings(
  p_event_id UUID,
  p_accepted_payment_methods TEXT[],
  p_blik_phone TEXT
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT can_manage_payments(p_event_id) THEN
    RAISE EXCEPTION 'Brak uprawnień do zmiany ustawień płatności tego wydarzenia';
  END IF;
  UPDATE events
    SET accepted_payment_methods = p_accepted_payment_methods,
        blik_phone = p_blik_phone
    WHERE id = p_event_id;
END;
$$;

GRANT EXECUTE ON FUNCTION event_set_payment_settings(UUID, TEXT[], TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION set_event_teams_published(UUID, BOOLEAN) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 091_oznaczanie_nieobecnosci.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 091: Oznaczanie nieobecności przez organizatora + zaostrzenie RLS player_reports.
--
-- Infrastruktura istnieje od migracji 011 (tabela player_reports,
-- get_player_stats() z migracji 074 już liczy no_shows z report_type =
-- 'nie_przyszedl'), ale nic w kliencie do niej nie pisało. Polityka INSERT
-- była też za szeroka: DOWOLNY zalogowany użytkownik mógł zgłosić
-- "nie przyszedł" o dowolnym uczestniku dowolnego meczu (auth.uid() IS NOT
-- NULL) — furtka do fałszywych zgłoszeń psujących cudzą odznakę "Niezawodny"
-- na /gracz/[id]. Zawężamy do organizatora i delegatów z uprawnieniem do
-- składu (can_manage_squad, migracja 089/090).

-- Bez unikalności powtórne kliknięcie "nie przyszedł" dokładałoby kolejne
-- wiersze i sztucznie zawyżało licznik no_shows w get_player_stats().
ALTER TABLE player_reports
  ADD CONSTRAINT player_reports_unique_per_event UNIQUE (event_id, reported_participant_id, report_type);

DROP POLICY IF EXISTS "Authenticated can submit reports" ON player_reports;
CREATE POLICY "Organizer or squad delegate submits reports"
  ON player_reports FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM events WHERE id = event_id AND organizer_id = auth.uid())
    OR can_manage_squad(event_id)
  );

-- Brakowało w ogóle możliwości cofnięcia błędnego oznaczenia.
DROP POLICY IF EXISTS "Organizer or squad delegate deletes own event reports" ON player_reports;
CREATE POLICY "Organizer or squad delegate deletes own event reports"
  ON player_reports FOR DELETE
  USING (
    EXISTS (SELECT 1 FROM events WHERE id = event_id AND organizer_id = auth.uid())
    OR can_manage_squad(event_id)
  );

-- SELECT też ma widzieć delegat, nie tylko organizator — inaczej modal
-- "Kto nie przyszedł" nie potrafiłby pokazać aktualnego stanu.
DROP POLICY IF EXISTS "Organizer reads reports for their events" ON player_reports;
CREATE POLICY "Organizer or squad delegate reads reports"
  ON player_reports FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM events WHERE id = event_id AND organizer_id = auth.uid())
    OR can_manage_squad(event_id)
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 092_uprawnienia_w_grupie.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 092: Uprawnienia w grupie — założyciel dzieli się obowiązkami z ekipą.
--
-- Dziś w grupie są dokładnie dwie władze: założyciel (`groups.created_by`)
-- może wszystko, każdy inny nie może nic poza wyjściem z grupy. Kolumna
-- `role` z migracji `044` obiecuje więcej, ale nie ma polityki UPDATE na
-- `group_members`, więc z przeglądarki NIE DA SIĘ jej zmienić — 'admin'
-- dostaje wyłącznie twórca, z wyzwalacza. Efekt: ekipa, w której organizuje
-- trzech ludzi, ma jedno konto z kluczami i dwa proszące o przysługę.
--
-- Trzy niezależne przełączniki, wzorem `event_delegates` z migracji `089` —
-- różni ludzie dostają różny zakres zaufania:
--   can_manage_members — dopisuje i usuwa graczy z grupy,
--   can_create_events  — zakłada mecze przypięte do grupy,
--   can_moderate_wall  — kasuje cudze wpisy z tablicy grupy (migracja `093`).
--
-- DLACZEGO PRZEŁĄCZNIKI, A NIE ROZSZERZENIE `role` O TRZECIĄ WARTOŚĆ.
-- "Kasuje spam z tablicy" i "wyrzuca ludzi z ekipy" to dwa różne poziomy
-- zaufania; jedna wartość enuma skleja je na stałe. Do tego zmiana wartości
-- CHECK-a ('admin'/'member') wywróciłaby żywy kod: `lib/groups.ts` wstawia
-- role='member' przy dołączeniu, `GroupDetailClient` czyta role==='admin',
-- a `seed_test_groups.sql` wstawia obie.
--
-- `role` ZOSTAJE, ale przestaje być źródłem prawdy: wyzwalacz
-- `ustaw_role_czlonka()` wylicza ją z przełączników przy każdym zapisie
-- i nadpisuje to, co przysłał klient. Dzięki temu stary czytelnik (odznaka
-- "admin" na liście członków) działa dalej, a rozjazd między dwoma zapisami
-- tej samej informacji jest fizycznie niemożliwy.
--
-- ZAŁOŻYCIELA NIE DA SIĘ ZDEGRADOWAĆ. Jego moc nie siedzi w przełącznikach,
-- tylko w `groups.created_by` — funkcje pomocnicze pytają najpierw o to.
-- Wyzwalacz dodatkowo wymusza mu wszystkie trzy `true`, więc nawet UPDATE
-- wycelowany w jego wiersz niczego nie odbiera.
--
-- LISTĄ UPRAWNIEŃ ZARZĄDZA WYŁĄCZNIE ZAŁOŻYCIEL — nie współorganizator
-- z can_manage_members. Ten sam powód co w `089`: inaczej powstaje łańcuch
-- przekazywania uprawnień, którego nikt nie kontroluje. can_manage_members
-- pozwala dodać i usunąć CZŁONKA, nie nadać komuś praw.

-- ---------------------------------------------------------------------------
-- 1. Kolumny + backfill
-- ---------------------------------------------------------------------------
ALTER TABLE group_members
  ADD COLUMN IF NOT EXISTS can_manage_members BOOLEAN NOT NULL DEFAULT false,
  -- true, NIE false: dziś KAŻDY członek może założyć mecz i przypiąć go do
  -- grupy (WybierzGrupeDialog). Domyślne false odebrałoby to w dniu wgrania
  -- migracji wszystkim poza założycielem — to nie jest ta zmiana. Flaga
  -- istnieje po to, żeby dało się ją ODEBRAĆ.
  ADD COLUMN IF NOT EXISTS can_create_events  BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_moderate_wall  BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS granted_by         UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Backfill: dotychczasowy 'admin' (tylko twórca, wpisywany triggerem) dostaje komplet.
UPDATE group_members SET can_manage_members = true, can_create_events = true,
                         can_moderate_wall = true
 WHERE role = 'admin';

-- ---------------------------------------------------------------------------
-- 2. `role` jako etykieta wyliczana z przełączników
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION ustaw_role_czlonka()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_zalozyciel UUID;
BEGIN
  SELECT created_by INTO v_zalozyciel FROM groups WHERE id = NEW.group_id;

  IF v_zalozyciel IS NOT NULL AND NEW.user_id = v_zalozyciel THEN
    -- Założyciela nie da się zdegradować nawet celowym UPDATE-em.
    NEW.can_manage_members := true;
    NEW.can_create_events  := true;
    NEW.can_moderate_wall  := true;
    NEW.role := 'admin';
  ELSIF NEW.can_manage_members OR NEW.can_moderate_wall THEN
    NEW.role := 'admin';
  ELSE
    NEW.role := 'member';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ustaw_role_czlonka ON group_members;
CREATE TRIGGER trg_ustaw_role_czlonka
  BEFORE INSERT OR UPDATE ON group_members
  FOR EACH ROW EXECUTE FUNCTION ustaw_role_czlonka();

-- Wyrównanie wierszy, które istniały przed wyzwalaczem.
UPDATE group_members SET role = role;

COMMENT ON COLUMN group_members.role IS
  'Etykieta WYLICZANA z can_* przez trigger ustaw_role_czlonka (092). Zapis wprost jest nadpisywany.';

-- ---------------------------------------------------------------------------
-- 3. Funkcje pomocnicze do polityk RLS INNYCH tabel
-- ---------------------------------------------------------------------------
-- PUŁAPKA, KTÓREJ TE FUNKCJE UNIKAJĄ: polityka na `group_members`, która
-- w warunku robi `EXISTS (SELECT 1 FROM group_members …)`, wywraca się przy
-- pierwszym odczycie — Postgres zgłasza "infinite recursion detected in
-- policy for relation group_members". Nie widać tego przy CREATE POLICY,
-- tylko na produkcji.
--
-- Wyjście: SECURITY DEFINER. Funkcja wykonuje się z prawami właściciela
-- tabeli (roli, która puściła migrację w SQL Editorze), do którego RLS się
-- nie stosuje (nie włączono FORCE ROW LEVEL SECURITY) — wewnętrzny SELECT
-- widzi więc wszystkie wiersze i żadna polityka nie jest wywoływana ponownie.
-- Ten sam manewr, co `can_edit_event()` w `089`.
--
-- Osobne funkcje, nie jedna z parametrem tekstowym — literówka w nazwie
-- kolumny wywali się błędem składni od razu, a nie cichym "zawsze false".
--
-- GRANT dla `anon` I `authenticated` — inaczej niż w `089`, gdzie wystarczył
-- `authenticated`. Strona grupy renderuje się kluczem anonimowym
-- (`app/grupy/[id]/page.tsx`), a wylogowany odwiedzający jest rolą `anon`.
-- Bez grantu dla `anon` polityka SELECT na `group_posts` (`093`) zwróci
-- `permission denied for function`, a nie pustą listę.

CREATE OR REPLACE FUNCTION czy_zalozyciel_grupy(p_group_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM groups g WHERE g.id = p_group_id AND g.created_by = auth.uid());
$$;

CREATE OR REPLACE FUNCTION czy_czlonek_grupy(p_group_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM group_members m
                  WHERE m.group_id = p_group_id AND m.user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION czy_moze_zarzadzac_grupa(p_group_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM groups g WHERE g.id = p_group_id AND g.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM group_members m
                  WHERE m.group_id = p_group_id AND m.user_id = auth.uid()
                    AND m.can_manage_members);
$$;

CREATE OR REPLACE FUNCTION czy_moze_tworzyc_wydarzenia_w_grupie(p_group_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM groups g WHERE g.id = p_group_id AND g.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM group_members m
                  WHERE m.group_id = p_group_id AND m.user_id = auth.uid()
                    AND m.can_create_events);
$$;

CREATE OR REPLACE FUNCTION czy_moze_moderowac_tablice(p_group_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM groups g WHERE g.id = p_group_id AND g.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM group_members m
                  WHERE m.group_id = p_group_id AND m.user_id = auth.uid()
                    AND m.can_moderate_wall);
$$;

GRANT EXECUTE ON FUNCTION czy_zalozyciel_grupy(UUID)                 TO anon, authenticated;
GRANT EXECUTE ON FUNCTION czy_czlonek_grupy(UUID)                    TO anon, authenticated;
GRANT EXECUTE ON FUNCTION czy_moze_zarzadzac_grupa(UUID)             TO anon, authenticated;
GRANT EXECUTE ON FUNCTION czy_moze_tworzyc_wydarzenia_w_grupie(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION czy_moze_moderowac_tablice(UUID)           TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Polityki na group_members i groups
-- ---------------------------------------------------------------------------
-- SELECT na obu tabelach zostaje `USING (true)` z `044` — listy członków są
-- pokazywane na publicznej stronie grupy, a `getDelegateCandidates()` (`089`)
-- czyta je dla meczu przypiętego do grupy.

-- Nowość: uprawnienia da się w ogóle zmienić. Tylko założyciel (+ admin
-- platformy, spójnie z `040`/`063`/`089`).
DROP POLICY IF EXISTS "Zalozyciel zmienia uprawnienia czlonka" ON group_members;
CREATE POLICY "Zalozyciel zmienia uprawnienia czlonka" ON group_members FOR UPDATE
  USING (
    czy_zalozyciel_grupy(group_id)
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin)
  )
  WITH CHECK (
    czy_zalozyciel_grupy(group_id)
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin)
  );

-- Wyrzucić może zarządzający; założyciela nie wyrzuci NIKT poza nim samym.
DROP POLICY IF EXISTS "Leave or be removed by creator" ON group_members;
DROP POLICY IF EXISTS "Wyjscie albo usuniecie przez zarzadzajacego" ON group_members;
CREATE POLICY "Wyjscie albo usuniecie przez zarzadzajacego" ON group_members FOR DELETE
  USING (
    auth.uid() = user_id
    OR (
      czy_moze_zarzadzac_grupa(group_id)
      AND user_id IS DISTINCT FROM (SELECT g.created_by FROM groups g WHERE g.id = group_id)
    )
  );

-- Ustawienia grupy edytuje założyciel albo zarządzający. USUNIĘCIE grupy
-- zostaje wyłącznie przy założycielu (polityka "Creator deletes group" bez zmian).
DROP POLICY IF EXISTS "Creator updates group" ON groups;
CREATE POLICY "Zalozyciel lub zarzadzajacy edytuje grupe" ON groups FOR UPDATE
  USING (czy_moze_zarzadzac_grupa(id)) WITH CHECK (czy_moze_zarzadzac_grupa(id));

-- ---------------------------------------------------------------------------
-- 5. Przypięcie meczu do grupy wymaga can_create_events
-- ---------------------------------------------------------------------------
-- WYZWALACZ, NIE POLITYKA RLS — świadomie. `WITH CHECK` przy UPDATE nie widzi
-- wiersza SPRZED zmiany, więc warunek "group_id musi być dozwolony" blokowałby
-- KAŻDĄ edycję meczu przypiętego do grupy, także zmianę godziny przez
-- organizatora, który tymczasem wyszedł z grupy. Wyzwalacz porównuje OLD
-- z NEW i pilnuje wyłącznie MOMENTU przypięcia. Dodatkowo rzuca czytelny
-- wyjątek zamiast po cichu zaktualizować zero wierszy (patrz AGENTS.md).
CREATE OR REPLACE FUNCTION pilnuj_uprawnien_do_grupy()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.group_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.group_id IS NOT DISTINCT FROM OLD.group_id THEN
    RETURN NEW;  -- grupa się nie zmienia — nie nasza sprawa
  END IF;
  -- auth.uid() IS NULL = wywołanie spoza sesji przeglądarki (seedy z SQL
  -- Editora, admin, przyszłe zadania w tle) — ten sam warunek co w
  -- utworz_termin_serii() (073): „cron nie działa w niczyim imieniu", więc
  -- kontrolę uprawnień egzekwujemy tylko wtedy, gdy REALNIE jest czyjaś
  -- sesja do sprawdzenia. Bez tego seed_test_groups.sql (INSERT jako
  -- właściciel tabeli, auth.uid() = NULL) wywalał się na każdym meczu
  -- przypiętym do grupy — złapane przez ./scripts/baza-testowa.sh.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  -- Termin serii cyklicznej dziedziczy grupę po poprzednim terminie, który był
  -- sprawdzony przy tworzeniu. `utworz_termin_serii()` (073) robi
  -- `INSERT INTO events VALUES (v_wzor.*)`, kopiując group_id, i bywa wołana
  -- w kontekście, w którym auth.uid() nie należy do grupy — bez tego wyjątku
  -- generowanie serii przestałoby działać.
  IF TG_OP = 'INSERT' AND NEW.recurring_event_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF NOT czy_moze_tworzyc_wydarzenia_w_grupie(NEW.group_id) THEN
    RAISE EXCEPTION 'Nie masz uprawnień, żeby dodać mecz do tej grupy';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pilnuj_uprawnien_do_grupy ON events;
CREATE TRIGGER trg_pilnuj_uprawnien_do_grupy
  BEFORE INSERT OR UPDATE OF group_id ON events
  FOR EACH ROW EXECUTE FUNCTION pilnuj_uprawnien_do_grupy();


-- ─────────────────────────────────────────────────────────────────────────
-- 093_tablica_grupy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 093: Tablica grupy — miejsce, gdzie ekipa gada między meczami.
--
-- Dziś jedyne miejsce na słowo pisane w grupie to komentarze POD KONKRETNYM
-- meczem (`event_comments`, migracja `026`). Znikają razem z meczem
-- (ON DELETE CASCADE) i nie mają jak przenieść informacji, która meczu nie
-- dotyczy: "składka na siatki", "Kuba wraca po kontuzji", "w czwartek boisko
-- zajęte". Taka wiadomość albo szła na Messengera, albo nie szła nigdzie.
--
-- Kształt celowo bliźniaczy do `event_comments`/`field_comments`: ta sama
-- długość (1..1000), to samo miękkie kasowanie, to samo `user_name` zapisane
-- na sztywno przy wpisie. Trzecia kopia tego samego kształtu jest tańsza niż
-- wspólna tabela z kolumną "na co wskazuje" — patrz uzasadnienie w `063`.
--
-- PŁASKA LISTA, BEZ ODPOWIEDZI. Wątki wymagają parent_id, rekurencyjnego
-- odczytu, limitu zagnieżdżenia i reguły, co zrobić z odpowiedziami pod
-- skasowanym wpisem. Dwunastoosobowa ekipa tego nie potrzebuje — odpowiedzią
-- jest nowy wpis. Zamiast tego `pinned_at`: jedna rzecz naprawdę ważna
-- zostaje na górze (sortowanie potrzebuje daty, "przypięte 2 dni temu"
-- dostajemy za darmo).
--
-- CZYTAJĄ WYŁĄCZNIE CZŁONKOWIE — inaczej niż `event_comments`, które są
-- czytelne dla świata. Sama grupa (`groups`) zostaje publiczna, bo jej
-- strona jest celem linku zaproszenia i musi wyrenderować nazwę w
-- metadanych. Tablica jest o klasę bardziej prywatna: "składka 20 zł od
-- osoby" i "Kuba znowu nie przyszedł" nie mają być w wynikach Google.
-- Bramkę stawia `czy_czlonek_grupy()` z migracji `092`.
--
-- POWIADOMIENIE TYLKO O PRZYPIĘTYM WPISIE. Powiadamianie o każdym wpisie
-- zamienia dzwonek — dziś noszący prawie wyłącznie rzeczy WYMAGAJĄCE
-- DZIAŁANIA (patrz WYMAGA_AKCJI w lib/notifications.ts) — w kanał czatu.
-- Przypięcie robi świadomie ktoś z can_moderate_wall, więc jest dobrym
-- przybliżeniem "to jest ważne".

CREATE TABLE IF NOT EXISTS group_posts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id    UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_name   TEXT NOT NULL,
  -- Ta sama długość co event_comments i field_comments — trzecia kopia tego
  -- samego kształtu jest tańsza niż wspólna tabela z kolumną "na co wskazuje".
  body        TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  -- pinned_at, nie is_pinned: sortowanie potrzebuje daty za darmo.
  pinned_at   TIMESTAMPTZ,
  -- Zapora przed powtórnym powiadomieniem przy odpięciu i ponownym przypięciu
  -- tego samego wpisu.
  notified_at TIMESTAMPTZ,
  deleted_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_group_posts_group
  ON group_posts (group_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_group_posts_pinned
  ON group_posts (group_id, pinned_at DESC) WHERE deleted_at IS NULL AND pinned_at IS NOT NULL;

ALTER TABLE group_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "group_posts_select" ON group_posts;
CREATE POLICY "group_posts_select" ON group_posts FOR SELECT
  USING (deleted_at IS NULL AND czy_czlonek_grupy(group_id));

DROP POLICY IF EXISTS "group_posts_insert" ON group_posts;
CREATE POLICY "group_posts_insert" ON group_posts FOR INSERT
  WITH CHECK (auth.uid() = user_id AND czy_czlonek_grupy(group_id));

-- UPDATE obsługuje DWIE rzeczy: miękkie kasowanie i przypinanie. RLS w
-- Postgresie działa na WIERSZ, nie na kolumnę, więc autor technicznie może
-- też przypiąć własny wpis. Świadomie na to pozwalamy (to jego ekipa i jego
-- wpis), ale POWIADOMIENIE i tak nie pójdzie — wyzwalacz niżej sprawdza
-- osobno, czy przypinający ma can_moderate_wall. Bez tego przypięcie byłoby
-- przyciskiem "wyślij powiadomienie do całej grupy" dla każdego.
DROP POLICY IF EXISTS "group_posts_update" ON group_posts;
CREATE POLICY "group_posts_update" ON group_posts FOR UPDATE
  USING (
    auth.uid() = user_id
    OR czy_moze_moderowac_tablice(group_id)
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin)
  )
  WITH CHECK (
    auth.uid() = user_id
    OR czy_moze_moderowac_tablice(group_id)
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin)
  );

-- Brak polityki DELETE: kasowanie jest wyłącznie miękkie, tak jak
-- w `event_comments` i `field_comments`.

-- ---------------------------------------------------------------------------
-- notifications.group_id — powiadomienie, które nie dotyczy meczu
-- ---------------------------------------------------------------------------
-- Dzwonek kieruje dziś wyłącznie na `/wydarzenia/{event_id}` albo na trasę
-- zaszytą w mapie TYP_NA_TRASE (`NotificationBell.tsx`). Powiadomienie
-- o ogłoszeniu w grupie nie ma meczu, więc bez tej kolumny renderowałoby się
-- jako martwy, nieklikalny wiersz.
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES groups(id) ON DELETE CASCADE;

COMMENT ON COLUMN notifications.group_id IS
  'Grupa, której dotyczy powiadomienie. Gdy jest też event_id, pierwszeństwo w kierowaniu ma mecz.';

-- Powiadomienie o nowym meczu w grupie (`072`) też niesie odtąd grupę.
-- `event_id` zostaje, więc kierowanie w dzwonku nie zmienia się ani o piksel.
CREATE OR REPLACE FUNCTION powiadom_o_nowym_meczu_w_grupie()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tytul TEXT;
BEGIN
  IF NEW.group_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_tytul := coalesce(NEW.title, NEW.sport);

  INSERT INTO notifications (user_id, type, title, body, event_id, group_id)
  SELECT gm.user_id,
         'nowy_mecz_w_grupie',
         'Nowy mecz w grupie',
         coalesce(v_tytul, 'Mecz') || ' — ' || to_char(NEW.event_date, 'DD.MM')
           || ', godz. ' || to_char(NEW.event_time, 'HH24:MI') || '.',
         NEW.id,
         NEW.group_id
    FROM group_members gm
   WHERE gm.group_id = NEW.group_id
     AND gm.user_id <> NEW.organizer_id;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Powiadomienie o przypiętym ogłoszeniu
-- ---------------------------------------------------------------------------
-- BEFORE, nie AFTER: `notified_at` ustawiamy prosto na NEW, bez UPDATE-u tego
-- samego wiersza z wnętrza wyzwalacza (który odpaliłby wyzwalacz ponownie).
-- SECURITY DEFINER z tego samego powodu co w `072`: `notifications` nie ma
-- polityki INSERT dla użytkownika, bo powiadomienie zawsze pisze się KOMU
-- INNEMU niż ten, kto wywołał akcję.
CREATE OR REPLACE FUNCTION powiadom_o_ogloszeniu_w_grupie()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nazwa TEXT;
BEGIN
  IF NEW.pinned_at IS NULL OR NEW.notified_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.pinned_at IS NOT NULL THEN
    RETURN NEW;  -- było już przypięte, nic nowego się nie stało
  END IF;
  -- Przypiąć własny wpis może autor (RLS jest wierszowe), ale rozesłać
  -- powiadomienie do całej ekipy — tylko ktoś z can_moderate_wall.
  IF NOT czy_moze_moderowac_tablice(NEW.group_id) THEN
    RETURN NEW;
  END IF;

  SELECT g.name INTO v_nazwa FROM groups g WHERE g.id = NEW.group_id;

  INSERT INTO notifications (user_id, type, title, body, group_id)
  SELECT gm.user_id,
         'ogloszenie_w_grupie',
         'Ogłoszenie w grupie ' || coalesce(v_nazwa, ''),
         left(NEW.body, 140),
         NEW.group_id
    FROM group_members gm
   WHERE gm.group_id = NEW.group_id
     AND gm.user_id <> NEW.user_id;

  NEW.notified_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_ogloszeniu_w_grupie ON group_posts;
CREATE TRIGGER trg_powiadom_o_ogloszeniu_w_grupie
  BEFORE INSERT OR UPDATE ON group_posts
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_ogloszeniu_w_grupie();


-- ─────────────────────────────────────────────────────────────────────────
-- 094_zaproszenia_do_grupy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 094: Zaproszenia do grupy — kto kogo przyprowadził i czy w ogóle miał prawo.
--
-- DWIE DZIURY NARAZ.
--
-- 1. KOD DOŁĄCZENIA BYŁ DEKORACJĄ. Polityka INSERT na `group_members`
--    z migracji `044` brzmi `auth.uid() = user_id` — czyli wystarczy ZNAĆ
--    UUID grupy, żeby się do niej dopisać. A UUID nie jest tajny: tabela
--    `groups` jest publicznie czytelna, strona `/grupy/{id}` publiczna,
--    a link do niej ląduje w Messengerze. `join_code` sprawdzał wyłącznie
--    interfejs (`GroupsClient.handleJoin`), więc baza wpuszczała każdego,
--    kto ominął formularz.
--
-- 2. ZAPROSZENIE NIE MIAŁO NADAWCY. Link `/g/{kod}` prowadził na stronę
--    grupy i tyle. Nie dało się powiedzieć "Marek zaprasza Cię do Ekipy
--    Rataje", nie dało się później sprawdzić, kto kogo przyprowadził,
--    i nie dało się kodu unieważnić.
--
-- DLACZEGO BEZ TABELI `group_invites`. Osobna tabela z tokenem, wygaśnięciem
-- i licznikiem użyć daje unieważnianie POJEDYNCZEGO linku — funkcja klubu
-- na dwieście osób, nie ekipy na dwanaście. Kosztuje drugą przestrzeń
-- kodów (którą `/g/[code]` musi odtąd przeszukiwać w dwóch tabelach),
-- odporny na wyścig licznik użyć i sprzątanie wygasłych. To samo (a)+(b)+(c)
-- da się dostać za jedną kolumnę i dwie funkcje:
--   (a) `group_members.invited_by` — zapisywane przez RPC, weryfikowane
--       po stronie bazy (zapraszający musi sam być w grupie),
--   (b) parametr `?od=<uuid>` w linku + publicznie czytelne `profiles`,
--   (c) `odswiez_kod_grupy()` — nowy kod unieważnia wszystkie stare linki.
-- Gdy pojawi się potrzeba wygaszania pojedynczych zaproszeń, `invited_by`
-- zostaje i tak — to jedyna z tych trzech rzeczy, której URL nie zapisze.

ALTER TABLE group_members
  ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE groups
  ADD COLUMN IF NOT EXISTS join_code_rotated_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_group_members_invited_by
  ON group_members (invited_by) WHERE invited_by IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 1. Dołączenie kodem — jedyna droga samodzielnego wejścia do grupy
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER, bo po zdjęciu polityki INSERT (niżej) nikt nie ma prawa
-- pisać do `group_members` z przeglądarki. Tożsamość bierzemy z auth.uid(),
-- nie z argumentu — wzorem `dolacz_do_meczu()` z migracji `078` — więc nikt
-- nie dopisze do grupy kogoś innego.
CREATE OR REPLACE FUNCTION dolacz_do_grupy_kodem(p_code TEXT, p_od UUID DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user  uuid := auth.uid();
  v_group uuid;
  v_od    uuid := NULL;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Musisz być zalogowany, żeby dołączyć do grupy';
  END IF;

  SELECT g.id INTO v_group
    FROM groups g
   WHERE g.join_code = upper(btrim(coalesce(p_code, '')));

  IF v_group IS NULL THEN
    RAISE EXCEPTION 'Nie ma grupy o tym kodzie';
  END IF;

  -- Zapraszający liczy się TYLKO wtedy, gdy sam należy do grupy. Parametr
  -- `od` przychodzi z adresu URL, więc każdy może wpisać tam co chce —
  -- bez tego sprawdzenia obcy człowiek zapisałby się "z polecenia
  -- założyciela".
  IF p_od IS NOT NULL AND EXISTS (
       SELECT 1 FROM group_members m WHERE m.group_id = v_group AND m.user_id = p_od
     ) THEN
    v_od := p_od;
  END IF;

  INSERT INTO group_members (group_id, user_id, role, invited_by)
  VALUES (v_group, v_user, 'member', v_od)
  ON CONFLICT (group_id, user_id) DO NOTHING;   -- „już członek" to wynik, nie błąd

  RETURN v_group;
END;
$$;

GRANT EXECUTE ON FUNCTION dolacz_do_grupy_kodem(TEXT, UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Dopisanie kogoś przez zarządzającego (bez kodu)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION dodaj_czlonka_do_grupy(p_group_id UUID, p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT czy_moze_zarzadzac_grupa(p_group_id) THEN
    RAISE EXCEPTION 'Nie masz uprawnień, żeby dodawać graczy do tej grupy';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p_user_id) THEN
    RAISE EXCEPTION 'Nie ma takiego użytkownika';
  END IF;

  INSERT INTO group_members (group_id, user_id, role, invited_by)
  VALUES (p_group_id, p_user_id, 'member', auth.uid())
  ON CONFLICT (group_id, user_id) DO NOTHING;
END;
$$;

GRANT EXECUTE ON FUNCTION dodaj_czlonka_do_grupy(UUID, UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Unieważnienie linku = nowy kod
-- ---------------------------------------------------------------------------
-- Politykę UPDATE na `groups` ma dziś zarządzający (`092`), więc technicznie
-- dałoby się to zrobić zwykłym UPDATE-em z klienta. Osobna funkcja, bo klient
-- nie zna `generate_join_code()`, a losowanie kodu w JavaScripcie oznaczałoby
-- drugą implementację tego samego alfabetu (bez I, L, O, 0, 1 — patrz `041`).
CREATE OR REPLACE FUNCTION odswiez_kod_grupy(p_group_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kod TEXT;
  i INT;
BEGIN
  IF NOT czy_zalozyciel_grupy(p_group_id) THEN
    RAISE EXCEPTION 'Tylko założyciel może odświeżyć kod grupy';
  END IF;

  -- Pętla na wypadek kolizji z UNIQUE — 31^6 kombinacji, ale kolizja jest
  -- możliwa, a wyjątek w tym miejscu wyglądałby dla użytkownika jak awaria.
  FOR i IN 1..10 LOOP
    BEGIN
      v_kod := generate_join_code();
      UPDATE groups
         SET join_code = v_kod, join_code_rotated_at = now()
       WHERE id = p_group_id;
      RETURN v_kod;
    EXCEPTION WHEN unique_violation THEN
      -- kolejna próba
    END;
  END LOOP;

  RAISE EXCEPTION 'Nie udało się wylosować nowego kodu — spróbuj ponownie';
END;
$$;

GRANT EXECUTE ON FUNCTION odswiez_kod_grupy(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Zamknięcie dziury: koniec samodzielnego INSERT-a
-- ---------------------------------------------------------------------------
-- Po zdjęciu tej polityki `group_members` NIE MA ŻADNEJ polityki INSERT, więc
-- z przeglądarki nie da się dopisać nikogo — także siebie. Wszystkie realne
-- drogi wejścia idą przez SECURITY DEFINER i tam sprawdzają warunek:
--   * dolacz_do_grupy_kodem()      — trzeba znać kod,
--   * dodaj_czlonka_do_grupy()     — trzeba mieć can_manage_members,
--   * add_group_creator_as_member() (`044`) — wyzwalacz przy tworzeniu grupy,
--   * seedy z SQL Editora           — działają jako właściciel tabeli, RLS ich
--                                     nie dotyczy.
DROP POLICY IF EXISTS "Users join groups" ON group_members;


-- ─────────────────────────────────────────────────────────────────────────
-- 095_statystyki_grupy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 095: Statystyki grupy — to, po co ekipa w ogóle trzyma się razem.
--
-- `get_player_stats()` (`043`/`045`/`055`/`074`) liczy wszystko, czego gracz
-- dotknął w całej aplikacji. Nie ma wymiaru grupy, więc strona ekipy nie
-- potrafi odpowiedzieć na jedyne pytanie, które w ekipie pada: "kto strzela,
-- kto przychodzi, ile już rozegraliśmy".
--
-- Dwie funkcje, nie jedna: nagłówek grupy potrzebuje pięciu liczb i jest
-- publiczny, tabela graczy potrzebuje wiersza na osobę i jest wyłącznie dla
-- członków. Skleić się tego nie da, bo różnią się i kształtem, i dostępem.
--
-- UCZCIWOŚĆ CO DO DANYCH — trzy rzeczy, których ta funkcja NIE udaje:
--
--  * ZWYCIĘSTWA liczą się wyłącznie tam, gdzie mecz miał podział na drużyny
--    (`event_participants.team`, migracja `011`) ORAZ zapisany wynik
--    (`match_results.winner`, migracja `014`). Domyślny `team_mode` to 'brak',
--    więc dla większości meczów `team` jest NULL i zwycięstwa nie ma jak
--    przypisać. Dlatego funkcja zwraca też `matches_with_teams` — mianownik.
--    Bez niego "0 zwycięstw" znaczy naraz "przegrywa wszystko" i "nigdy nie
--    dzieliliśmy drużyn", a to są dwie różne informacje.
--
--  * NIEZAWODNOŚĆ to nie frekwencja. Śledzenie obecności zniknęło z Bojo
--    w migracji `064`, a `074` wyrzuciło `attended` z get_player_stats
--    właśnie dlatego, że kolumna zwracająca zawsze zero jest obietnicą
--    funkcji, której nie ma. `niezawodnosc_pct` = ile procent meczów,
--    na które gracz był zapisany do składu, rozegrał BEZ zgłoszenia
--    "nie przyszedł" (`player_reports`, migracja `091`).
--
--  * GOLE istnieją tylko tam, gdzie ktoś je wpisał. Brak wpisu to brak
--    danych, nie zero.
--
-- SECURITY DEFINER w tabeli graczy, bo `player_reports` czyta wyłącznie
-- organizator i delegat od składu (`091`). Zwykły członek grupy dostałby
-- z SECURITY INVOKER same zera w kolumnie nieobecności i nie miałby jak się
-- dowiedzieć, że to nie zera tylko brak dostępu. Zamiast tego funkcja
-- sprawdza członkostwo sama i odmawia wprost, pierwszą instrukcją.
--
-- DROP przed CREATE — `CREATE OR REPLACE` nie pozwala zmienić listy kolumn
-- zwracanych przez funkcję tabelaryczną (lekcja z `074`).

-- ---------------------------------------------------------------------------
-- 1. Nagłówek grupy — publiczny, pięć liczb
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS get_group_stats(UUID);

CREATE FUNCTION get_group_stats(p_group_id UUID)
RETURNS TABLE (
  matches_played    INT,
  matches_upcoming  INT,
  goals_total       INT,
  members_count     INT,
  distinct_players  INT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    -- Rozegrane: mecz się odbył i nie został odwołany. Ten sam warunek co
    -- w get_player_stats (`074`), żeby liczby na stronie gracza i na stronie
    -- grupy nie kłóciły się ze sobą.
    (SELECT count(*)::int
       FROM events e
      WHERE e.group_id = p_group_id
        AND e.status <> 'cancelled'
        AND (e.event_date + e.event_time)::timestamp <= now()),

    (SELECT count(*)::int
       FROM events e
      WHERE e.group_id = p_group_id
        AND e.status <> 'cancelled'
        AND (e.event_date + e.event_time)::timestamp > now()),

    (SELECT coalesce(sum(pg.goals), 0)::int
       FROM player_goals pg
       JOIN events e ON e.id = pg.event_id
      WHERE e.group_id = p_group_id),

    (SELECT count(*)::int
       FROM group_members gm
      WHERE gm.group_id = p_group_id),

    -- Ilu RÓŻNYCH ludzi z kontem grało w meczach tej grupy. To nie to samo co
    -- members_count: w meczu ekipy gra się też z kimś, kto do grupy nie należy.
    (SELECT count(DISTINCT ep.user_id)::int
       FROM event_participants ep
       JOIN events e ON e.id = ep.event_id
      WHERE e.group_id = p_group_id
        AND ep.is_guest = false
        AND ep.user_id IS NOT NULL
        AND ep.rsvp <> 'maybe')
$$;

GRANT EXECUTE ON FUNCTION get_group_stats(UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Tabela graczy — wyłącznie dla członków
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS get_group_leaderboard(UUID);

CREATE FUNCTION get_group_leaderboard(p_group_id UUID)
RETURNS TABLE (
  user_id             UUID,
  matches_played      INT,
  goals               INT,
  wins                INT,
  matches_with_teams  INT,
  no_shows            INT,
  niezawodnosc_pct    INT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT czy_czlonek_grupy(p_group_id) THEN
    RAISE EXCEPTION 'Statystyki grupy widzą wyłącznie jej członkowie';
  END IF;

  RETURN QUERY
  WITH sklad AS (
    -- Wiersz na (gracz, mecz): był w składzie rozegranego meczu tej grupy.
    -- Rezerwa, obserwujący i prośba czekająca na akceptację nie grają.
    SELECT ep.id AS participant_id, ep.user_id, ep.event_id, ep.team
      FROM event_participants ep
      JOIN events e ON e.id = ep.event_id
     WHERE e.group_id          = p_group_id
       AND e.status           <> 'cancelled'
       AND (e.event_date + e.event_time)::timestamp <= now()
       AND ep.is_guest         = false
       AND ep.user_id IS NOT NULL
       AND ep.is_reserve       = false
       AND ep.pending_approval = false
       AND ep.rsvp            <> 'maybe'
  )
  SELECT
    s.user_id,
    count(DISTINCT s.event_id)::int,
    coalesce(sum(pg.goals), 0)::int,
    count(*) FILTER (
      WHERE s.team IS NOT NULL AND mr.winner IS NOT NULL AND mr.winner = s.team
    )::int,
    count(*) FILTER (
      WHERE s.team IS NOT NULL AND mr.winner IS NOT NULL
    )::int,
    count(*) FILTER (WHERE pr.id IS NOT NULL)::int,
    CASE
      WHEN count(DISTINCT s.event_id) = 0 THEN 100
      ELSE round(
        100.0 * (count(DISTINCT s.event_id) - count(*) FILTER (WHERE pr.id IS NOT NULL))
        / count(DISTINCT s.event_id)
      )::int
    END
  FROM sklad s
  LEFT JOIN player_goals pg
         ON pg.participant_id = s.participant_id
  LEFT JOIN match_results mr
         ON mr.event_id = s.event_id
  LEFT JOIN player_reports pr
         ON pr.reported_participant_id = s.participant_id
        AND pr.report_type = 'nie_przyszedl'
  GROUP BY s.user_id
  ORDER BY 3 DESC, 2 DESC;   -- gole, potem rozegrane
END;
$$;

GRANT EXECUTE ON FUNCTION get_group_leaderboard(UUID) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 096_zaproszanie_do_grupy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 096: Czwarty przełącznik uprawnień — kto widzi "Zaproś" i kod dołączenia.
--
-- `can_manage_members` (migracja `092`) miał w opisie "wysyła zaproszenia,
-- zmienia link" razem z dodawaniem/usuwaniem ludzi — dwa różne poziomy
-- zaufania sklejone w jeden. Dziś przycisk "Zaproś" i kod grupy widzi w ogóle
-- KAŻDY członek, bez żadnej bramki (GroupDetailClient renderuje go dla
-- każdego `member`, bez sprawdzania uprawnień). Ta migracja daje founderowi
-- osobną dźwignię: kto może zapraszać nowych, niezależnie od tego, czy może
-- zarządzać składem (dodawać/usuwać ludzi wprost) czy zmieniać link/kod
-- (co zostaje przy `can_manage_members`, patrz `odswiez_kod_grupy` w `094`).
--
-- Świadomie BEZ nowej funkcji SECURITY DEFINER i bez zmiany w RPC
-- `dolacz_do_grupy_kodem` (`094`): ta funkcja nie sprawdza uprawnień osoby,
-- która podała kod — nie sprawdzała ich przed tą migracją i nie zaczyna teraz.
-- `can_invite` jest bramką WIDOCZNOŚCI przycisku w UI (kto w ogóle zobaczy
-- kod, żeby go komuś przekazać), nie nową granicą bezpieczeństwa — każdy, kto
-- zna kod, nadal może dołączyć, dokładnie jak dziś.
ALTER TABLE group_members
  ADD COLUMN IF NOT EXISTS can_invite BOOLEAN NOT NULL DEFAULT true;
  -- true, NIE false: tym samym powodem co can_create_events w 092 — dziś
  -- każdy członek widzi "Zaproś" bez żadnej bramki, default false odebrałby
  -- to wszystkim poza założycielem w dniu wgrania migracji.

UPDATE group_members SET can_invite = true WHERE role = 'admin';

-- Założyciel dostaje can_invite wymuszone na true, tak jak pozostałe trzy
-- przełączniki — trigger z `092` trzeba przedefiniować (ta sama nazwa
-- funkcji, więc wszystkie miejsca, które go wywołują, zostają bez zmian).
CREATE OR REPLACE FUNCTION ustaw_role_czlonka()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_zalozyciel UUID;
BEGIN
  SELECT created_by INTO v_zalozyciel FROM groups WHERE id = NEW.group_id;

  IF v_zalozyciel IS NOT NULL AND NEW.user_id = v_zalozyciel THEN
    -- Założyciela nie da się zdegradować nawet celowym UPDATE-em.
    NEW.can_manage_members := true;
    NEW.can_create_events  := true;
    NEW.can_moderate_wall  := true;
    NEW.can_invite         := true;
    NEW.role := 'admin';
  ELSIF NEW.can_manage_members OR NEW.can_moderate_wall THEN
    NEW.role := 'admin';
  ELSE
    NEW.role := 'member';
  END IF;

  RETURN NEW;
END;
$$;
-- Trigger sam nie wymaga DROP/CREATE — CREATE OR REPLACE FUNCTION wystarcza,
-- bo trg_ustaw_role_czlonka (092) już wskazuje na tę samą funkcję po nazwie.


-- ─────────────────────────────────────────────────────────────────────────
-- 097_czy_gramy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 097: „Czy gramy?" — próg minimum graczy i jawna odmowa.
--
-- Dowód z życia: ekipa „Pilka PLEK niedziela" odtworzyła ręcznie w WhatsAppie
-- dokładnie ten model, który Bojo już ma (bramka/gram/pass + rezerwa), a całą
-- resztą wątku jest praca biurowa organizatora: „Czyli brakuje nam 1go?
-- Dobrze liczę?", „10 to minimum żeby zagrać", „Może jeszcze ktoś się
-- decyduje?". Bojo zna skład i zna odpowiedzi — ta migracja daje mu
-- policzenie tego za organizatora i pokazanie werdyktu wprost.
--
-- DLACZEGO OSOBNA TABELA `event_declines`, A NIE NOWA WARTOŚĆ `rsvp`.
-- Kuszące jest dorzucenie `rsvp = 'out'` do istniejącej kolumny, ale `rsvp`
-- jest wplecione w regułę pojemności zduplikowaną w trzech miejscach
-- (joinEvent/addGuest/confirmFromMaybe) oraz w zapytania statystyk
-- (`lib/players.ts` robi `.neq('rsvp', 'maybe')` — nowa wartość wpadłaby tam
-- jako uczestnik). Osobna tabela nie dotyka niczego istniejącego i „odmowa"
-- nie jest tym samym co „nieobecność" (`player_reports`, `091`) — to dwa
-- różne, świadomie nie mylone ze sobą fakty.

-- ---------------------------------------------------------------------------
-- 1. Minimum graczy
-- ---------------------------------------------------------------------------
ALTER TABLE events ADD COLUMN IF NOT EXISTS min_players INT;
-- NULL = organizator nie ustawił progu — zero zmiany zachowania dla
-- wszystkich istniejących meczów w bazie.
COMMENT ON COLUMN events.min_players IS
  'Ilu graczy musi być, żeby gra się odbyła. NULL = brak progu. Liczone tą
   samą regułą składu co pojemność: pending_approval IS NOT TRUE AND
   is_reserve IS NOT TRUE (ta sama para warunków co w 079).';

-- ---------------------------------------------------------------------------
-- 2. Jawna odmowa — „nie gram"
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS event_declines (
  event_id   UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id)
);
COMMENT ON TABLE event_declines IS
  'Jawne "nie gram" członka ekipy przy meczu. NIE jest nieobecnością —
   player_reports (091) karmi statystykę "Niezawodność" wyłącznie ze zgłoszeń
   nie-przyjścia; wcześniejsza, jawna odmowa jest zachowaniem dobrym i nie ma
   z tamtą tabelą żadnego związku.';

ALTER TABLE event_declines ENABLE ROW LEVEL SECURITY;

-- Widoczne dla siebie, organizatora meczu i całej ekipy (gdy mecz jest
-- przypięty do grupy) — panel "kto milczy" pyta o to samo, o co pyta lista
-- uczestników, więc widoczność musi być tej samej szerokości.
CREATE POLICY "event_declines_select" ON event_declines FOR SELECT
  USING (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM events e
       WHERE e.id = event_id AND e.group_id IS NOT NULL AND czy_czlonek_grupy(e.group_id)
    )
  );

-- Odmawiam wyłącznie za siebie — nikt nie odmawia za kogoś innego.
CREATE POLICY "event_declines_insert" ON event_declines FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "event_declines_delete" ON event_declines FOR DELETE
  USING (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 3. RPC „zapytaj tych, co milczą"
-- ---------------------------------------------------------------------------
-- `notifications` (025) nie ma polityki INSERT — powiadomienie zawsze pisze
-- się KOMU INNEMU niż ten, kto wywołał akcję, więc SECURITY DEFINER jest
-- jedyną drogą, wzorem 065/070/072/079/086. Działa wyłącznie dla meczów
-- przypiętych do grupy — bez znanego składu ekipy pojęcie "kto milczy" nie
-- ma znaczenia (publiczny mecz nie ma zamkniętej listy oczekiwanych osób).
CREATE OR REPLACE FUNCTION zapytaj_milczacych(p_event_id UUID) RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id     UUID;
  v_organizer_id UUID;
  v_tytul        TEXT;
  v_data         DATE;
  v_godz         TIME;
  v_n            INT;
BEGIN
  SELECT group_id, organizer_id, coalesce(title, sport), event_date, event_time
    INTO v_group_id, v_organizer_id, v_tytul, v_data, v_godz
    FROM events WHERE id = p_event_id;

  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'Ta funkcja działa tylko dla meczów przypiętych do ekipy';
  END IF;

  IF auth.uid() IS DISTINCT FROM v_organizer_id
     AND NOT czy_moze_tworzyc_wydarzenia_w_grupie(v_group_id) THEN
    RAISE EXCEPTION 'Nie masz uprawnień, żeby zapytać ekipę o ten mecz';
  END IF;

  INSERT INTO notifications (user_id, type, title, body, event_id, group_id)
  SELECT gm.user_id, 'pytanie_o_udzial',
         'Grasz w ' || coalesce(v_tytul, 'meczu') || '?',
         to_char(v_data, 'DD.MM') || ', godz. ' || to_char(v_godz, 'HH24:MI')
           || ' — daj znać, czy wchodzisz.',
         p_event_id, v_group_id
    FROM group_members gm
   WHERE gm.group_id = v_group_id
     AND NOT EXISTS (
       SELECT 1 FROM event_participants ep WHERE ep.event_id = p_event_id AND ep.user_id = gm.user_id
     )
     AND NOT EXISTS (
       SELECT 1 FROM event_declines ed WHERE ed.event_id = p_event_id AND ed.user_id = gm.user_id
     )
     -- Zapora przed spamem: kto był zaczepiony w ciągu ostatnich 12 h, czeka.
     AND NOT EXISTS (
       SELECT 1 FROM notifications n
        WHERE n.user_id = gm.user_id AND n.event_id = p_event_id AND n.type = 'pytanie_o_udzial'
          AND n.created_at > now() - interval '12 hours'
     );

  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

GRANT EXECUTE ON FUNCTION zapytaj_milczacych(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Powiadomienie o przekroczeniu progu (w obie strony)
-- ---------------------------------------------------------------------------
-- Wzorem `powiadom_o_zmianie_kompletu` (079): reaguje na ZMIANĘ STANU, nie na
-- każdy zapis — inaczej skład rosnący 1 → 14 dałby kilkanaście powiadomień
-- zamiast jednego, w momencie przekroczenia progu.
CREATE OR REPLACE FUNCTION powiadom_o_progu_gry()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id UUID;
  v_actor    UUID;
  v_min      INT;
  v_status   TEXT;
  v_data     DATE;
  v_tytul    TEXT;
  v_po       INT;
  v_przed    INT;
BEGIN
  IF TG_OP = 'DELETE' THEN v_event_id := OLD.event_id; v_actor := OLD.user_id;
  ELSE v_event_id := NEW.event_id; v_actor := NEW.user_id; END IF;

  SELECT min_players, status, event_date, coalesce(title, sport)
    INTO v_min, v_status, v_data, v_tytul
    FROM events WHERE id = v_event_id;

  IF v_min IS NULL OR v_status <> 'active' OR v_data < current_date THEN
    RETURN NULL;
  END IF;

  SELECT count(*) INTO v_po
    FROM event_participants
   WHERE event_id = v_event_id AND pending_approval IS NOT TRUE AND is_reserve IS NOT TRUE;

  v_przed := v_po;
  IF TG_OP <> 'INSERT' AND OLD.pending_approval IS NOT TRUE AND OLD.is_reserve IS NOT TRUE THEN
    v_przed := v_przed + 1;
  END IF;
  IF TG_OP <> 'DELETE' AND NEW.pending_approval IS NOT TRUE AND NEW.is_reserve IS NOT TRUE THEN
    v_przed := v_przed - 1;
  END IF;

  -- ── Poniżej progu → gramy ─────────────────────────────────────────────
  IF v_przed < v_min AND v_po >= v_min THEN
    INSERT INTO notifications (user_id, type, title, body, event_id)
    SELECT ep.user_id, 'gra_potwierdzona', 'Gramy! ✓',
           coalesce(v_tytul, 'Mecz') || ' — skład przekroczył minimum (' || v_po || '/' || v_min || ').',
           v_event_id
      FROM event_participants ep
     WHERE ep.event_id = v_event_id AND ep.pending_approval IS NOT TRUE AND ep.is_reserve IS NOT TRUE
       AND ep.user_id IS NOT NULL AND ep.user_id IS DISTINCT FROM v_actor;
    RETURN NULL;
  END IF;

  -- ── Gramy → poniżej progu ─────────────────────────────────────────────
  IF v_przed >= v_min AND v_po < v_min THEN
    INSERT INTO notifications (user_id, type, title, body, event_id)
    SELECT ep.user_id, 'gra_zagrozona', 'Gra zagrożona',
           coalesce(v_tytul, 'Mecz') || ' — brakuje ' || (v_min - v_po) || ' do minimum (' || v_po || '/' || v_min || ').',
           v_event_id
      FROM event_participants ep
     WHERE ep.event_id = v_event_id AND ep.pending_approval IS NOT TRUE AND ep.is_reserve IS NOT TRUE
       AND ep.user_id IS NOT NULL AND ep.user_id IS DISTINCT FROM v_actor;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_progu_gry ON event_participants;
CREATE TRIGGER trg_powiadom_o_progu_gry
  AFTER INSERT OR UPDATE OR DELETE ON event_participants
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_progu_gry();


-- ─────────────────────────────────────────────────────────────────────────
-- 098_admin_bez_rekurencji.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 098: Nadawanie i odbieranie admina przestaje po cichu nie działać.
--
-- OBJAW: przełącznik admin/użytkownik na `/admin/uzytkownicy` „nic nie robi" —
-- przełącza się na ekranie (optymistyczna aktualizacja), a po odświeżeniu
-- wraca do stanu sprzed kliknięcia.
--
-- PRZYCZYNA: polityka z migracji `022` sprawdza uprawnienie zapytaniem
-- o TĘ SAMĄ tabelę, na której siedzi:
--
--     CREATE POLICY "Admins can update any profile" ON profiles FOR UPDATE
--       USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin));
--
-- Podzapytanie o `profiles` wewnątrz polityki `profiles` samo podlega RLS tej
-- tabeli. Postgres albo zgłasza „infinite recursion detected in policy", albo —
-- gdy rekurencję utnie polityka SELECT — po prostu nie znajduje wiersza
-- i warunek wychodzi FAŁSZ. Wtedy UPDATE aktualizuje ZERO wierszy i zwraca
-- sukces: cisza, żadnego błędu, przycisk „nic nie robi".
--
-- ROZWIĄZANIE: sprawdzenie wyjeżdża do funkcji `SECURITY DEFINER`, która
-- czyta `profiles` z pominięciem RLS. To ten sam wzorzec, którego repo używa
-- już przy powiadomieniach (`065`, `070`) — funkcja działa z uprawnieniami
-- właściciela, więc podzapytanie nie wraca do polityki, z której wyszło.
--
-- `STABLE`, bo wynik nie zmienia się w obrębie jednego zapytania — Postgres
-- może dzięki temu wywołać ją raz na zapytanie, a nie raz na wiersz.

CREATE OR REPLACE FUNCTION public.czy_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
-- Pusty search_path: funkcja SECURITY DEFINER bez tego daje się nabrać na
-- podstawioną tabelę `profiles` w schemacie z wyższym priorytetem.
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid()),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.czy_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.czy_admin() TO authenticated, service_role;

DROP POLICY IF EXISTS "Admins can update any profile" ON profiles;
CREATE POLICY "Admins can update any profile" ON profiles FOR UPDATE
  USING      (public.czy_admin())
  WITH CHECK (public.czy_admin());

-- Ta sama rekurencja siedzi w politykach z `005`. `events` i `fields` to inne
-- tabele niż `profiles`, więc pętli tam nie ma — ale podzapytanie i tak
-- odpytuje `profiles` przez RLS, co przy zaostrzeniu polityk na `profiles`
-- wywróciłoby je po cichu w ten sam sposób. Przepinamy na tę samą funkcję,
-- żeby uprawnienie administratora było liczone w JEDNYM miejscu.
DROP POLICY IF EXISTS "Admins can update any event" ON events;
CREATE POLICY "Admins can update any event"
  ON events FOR UPDATE
  USING      (public.czy_admin())
  WITH CHECK (public.czy_admin());


-- ─────────────────────────────────────────────────────────────────────────
-- 099_zgloszenia_bledow.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 099: Zgłoszenia błędów — od użytkownika i automatyczne z awarii.
--
-- WYMAGA MIGRACJI 098 (funkcja `czy_admin()`).
--
-- Po co: dziś awaria u użytkownika nie zostawia po sobie ŻADNEGO śladu.
-- `app/error.tsx` wypisuje błąd do konsoli przeglądarki, której nikt nie ogląda,
-- a zgłoszenie „coś mi wywaliło" przychodzi zrzutem ekranu na WhatsAppie, bez
-- adresu strony, bez wersji, bez treści błędu. Odtworzenie takiego zgłoszenia
-- kosztuje więcej niż sama naprawa.
--
-- JEDNA TABELA NA OBA RODZAJE, i to jest świadome: administrator ma jedno
-- miejsce, w które patrzy. Kolumna `rodzaj` rozróżnia „napisał człowiek" od
-- „złapało się samo", bo obie rzeczy czyta się inaczej.
--
-- GRUPOWANIE PO `odcisk` (fingerprint) zamiast wiersza na każde wystąpienie.
-- Jeden zepsuty widok potrafi wygenerować setki błędów w minutę — bez
-- grupowania panel administratora tonie w kopiach tego samego, a licznik
-- wystąpień, czyli najważniejsza informacja („dotyczy 200 osób czy jednej"),
-- w ogóle nie istnieje. Zgłoszenia od ludzi grupowaniu NIE podlegają: każde
-- jest osobną historią, nawet gdy opis brzmi tak samo.

CREATE TABLE IF NOT EXISTS zgloszenia_bledow (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Trzy rodzaje, bo trzy różne rzeczy i trzy różne reakcje:
  --   uzytkownik — „coś nie działa", napisane ręką,
  --   awaria     — złapane samo, z komunikatem i stosem,
  --   obiekt     — błąd w DANYCH boiska („tu już nie ma bramek").
  -- Ten trzeci jest osobny, bo dotyczy danych, których NIE jesteśmy
  -- właścicielem (OSM, licencja ODbL) — poprawka wymaga naszej decyzji,
  -- a nie automatu.
  rodzaj        TEXT NOT NULL CHECK (rodzaj IN ('uzytkownik', 'awaria', 'obiekt')),

  -- Skrót „to jest ten sam błąd": komunikat + pierwsza ramka stosu. NULL dla
  -- zgłoszeń od ludzi (patrz wyżej). Indeks częściowy, bo tylko awarie go mają.
  odcisk        TEXT,

  opis          TEXT NOT NULL,
  slad          TEXT,

  -- Kontekst, bez którego zgłoszenie jest nie do odtworzenia.
  adres         TEXT,
  przegladarka  TEXT,
  wersja        TEXT,

  -- Zgłaszać może też niezalogowany — wtedy NULL. `ON DELETE SET NULL`, żeby
  -- usunięcie konta nie kasowało historii błędów.
  user_id       UUID REFERENCES auth.users ON DELETE SET NULL,

  -- Wypełnione wyłącznie dla `rodzaj = 'obiekt'`. `ON DELETE CASCADE`:
  -- zgłoszenie o nieistniejącym już obiekcie nie ma po co zostawać.
  field_id      UUID REFERENCES fields(id) ON DELETE CASCADE,

  status        TEXT NOT NULL DEFAULT 'nowe'
                CHECK (status IN ('nowe', 'w_toku', 'zamkniete')),
  notatka       TEXT,

  liczba        INT NOT NULL DEFAULT 1,
  pierwszy_raz  TIMESTAMPTZ NOT NULL DEFAULT now(),
  ostatni_raz   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS zgloszenia_bledow_odcisk_idx
  ON zgloszenia_bledow (odcisk) WHERE odcisk IS NOT NULL;
CREATE INDEX IF NOT EXISTS zgloszenia_bledow_status_idx
  ON zgloszenia_bledow (status, ostatni_raz DESC);
-- Ile zgłoszeń zebrał jeden obiekt — backlog zakłada, że dopiero kilka
-- niezależnych zgłoszeń uzasadnia zmianę danych bez naszej moderacji.
CREATE INDEX IF NOT EXISTS zgloszenia_bledow_field_idx
  ON zgloszenia_bledow (field_id) WHERE field_id IS NOT NULL;

ALTER TABLE zgloszenia_bledow ENABLE ROW LEVEL SECURITY;

-- CZYTAĆ MOŻE WYŁĄCZNIE ADMIN. To nie jest ostrożność na wyrost: w opisie
-- błędu ląduje adres strony, a ten bywa linkiem do prywatnego meczu. Bez tej
-- polityki dowolny zalogowany user czytałby cudze zgłoszenia razem z nimi.
DROP POLICY IF EXISTS "Admin czyta zgloszenia" ON zgloszenia_bledow;
CREATE POLICY "Admin czyta zgloszenia" ON zgloszenia_bledow
  FOR SELECT USING (public.czy_admin());

DROP POLICY IF EXISTS "Admin zmienia zgloszenia" ON zgloszenia_bledow;
CREATE POLICY "Admin zmienia zgloszenia" ON zgloszenia_bledow
  FOR UPDATE USING (public.czy_admin()) WITH CHECK (public.czy_admin());

-- Zapis idzie WYŁĄCZNIE przez RPC niżej (SECURITY DEFINER), więc bezpośredni
-- INSERT jest zamknięty dla wszystkich. Inaczej dowolny klient mógłby wstawiać
-- wiersze z dowolnym `status`, `liczba` czy cudzym `user_id`.

/**
 * Zapisuje zgłoszenie. Awarie z tym samym odciskiem dokładają się do
 * istniejącego wiersza zamiast tworzyć nowy.
 *
 * SECURITY DEFINER, bo tabela nie ma polityki INSERT — to jedyne wejście.
 * Dzięki temu klient nie decyduje o `status`, `liczba` ani `user_id`:
 * tożsamość bierzemy z `auth.uid()`, nie z tego, co przyszło z przeglądarki.
 */
CREATE OR REPLACE FUNCTION public.zapisz_zgloszenie_bledu(
  p_rodzaj       TEXT,
  p_opis         TEXT,
  p_odcisk       TEXT DEFAULT NULL,
  p_slad         TEXT DEFAULT NULL,
  p_adres        TEXT DEFAULT NULL,
  p_przegladarka TEXT DEFAULT NULL,
  p_wersja       TEXT DEFAULT NULL,
  p_field_id     UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
  -- Ucinamy na wejściu, nie przy wyświetlaniu: stos potrafi mieć kilkadziesiąt
  -- kilobajtów, a do rozpoznania błędu wystarczy jego początek. Bez tego jedna
  -- pętla w kodzie klienta potrafi wpompować megabajty do bazy.
  v_opis TEXT := left(coalesce(p_opis, ''), 2000);
  v_slad TEXT := left(p_slad, 4000);
BEGIN
  IF p_rodzaj NOT IN ('uzytkownik', 'awaria', 'obiekt') THEN
    RAISE EXCEPTION 'Nieznany rodzaj zgłoszenia: %', p_rodzaj;
  END IF;

  IF v_opis = '' THEN
    RAISE EXCEPTION 'Puste zgłoszenie';
  END IF;

  -- Awaria z odciskiem: dokładamy do istniejącego wiersza. `ostatni_raz`
  -- i licznik są tym, po czym administrator poznaje, czy błąd żyje.
  IF p_rodzaj = 'awaria' AND p_odcisk IS NOT NULL THEN
    INSERT INTO zgloszenia_bledow
      (rodzaj, odcisk, opis, slad, adres, przegladarka, wersja, user_id)
    VALUES
      ('awaria', p_odcisk, v_opis, v_slad, p_adres, p_przegladarka, p_wersja, auth.uid())
    ON CONFLICT (odcisk) WHERE odcisk IS NOT NULL DO UPDATE
      SET liczba      = zgloszenia_bledow.liczba + 1,
          ostatni_raz = now(),
          adres       = COALESCE(EXCLUDED.adres, zgloszenia_bledow.adres),
          -- Błąd zamknięty, który wraca, musi znowu trafić na wierzch listy.
          status      = CASE WHEN zgloszenia_bledow.status = 'zamkniete'
                             THEN 'nowe' ELSE zgloszenia_bledow.status END
      RETURNING id INTO v_id;
    RETURN v_id;
  END IF;

  INSERT INTO zgloszenia_bledow
    (rodzaj, opis, slad, adres, przegladarka, wersja, user_id, field_id)
  VALUES
    (p_rodzaj, v_opis, v_slad, p_adres, p_przegladarka, p_wersja, auth.uid(),
     CASE WHEN p_rodzaj = 'obiekt' THEN p_field_id ELSE NULL END)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.zapisz_zgloszenie_bledu(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC;
-- `anon` też: awaria na stronie meczu otwartej z linku, bez logowania, jest
-- dokładnie tym przypadkiem, o którym chcemy wiedzieć.
GRANT EXECUTE ON FUNCTION public.zapisz_zgloszenie_bledu(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID)
  TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 100_kasowanie_wiadomosci.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 100: Kasowanie wiadomości było niemożliwe — polityka SELECT blokowała UPDATE.
--
-- OBJAW: „Usuń" w rozmowie meczu kończyło się czerwoną chmurką
--   new row violates row-level security policy for table "event_comments"
-- Ta sama pułapka siedziała w tablicy ekipy (`group_posts`, migracja `093`)
-- i w komentarzach do obiektu (`field_comments`).
--
-- DLACZEGO, bo z samych polityk nie widać tego gołym okiem. Kasowanie jest
-- MIĘKKIE: to UPDATE ustawiający `deleted_at`. Polityki na `event_comments`
-- (migracja `026`) wyglądały poprawnie —
--   UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)
-- i autor swój własny wiersz przechodzi obiema klauzulami.
--
-- Blokowała trzecia, pozornie niezwiązana:
--   SELECT USING (deleted_at IS NULL)
-- Postgres przy UPDATE sprawdza NOWY wiersz także politykami SELECT — wiersz
-- po zmianie musi zostać widoczny dla tego, kto go zmienił. A miękkie
-- kasowanie robi dokładnie to, czego polityka SELECT zabrania: ustawia
-- `deleted_at`, czyli wypycha wiersz poza własną widoczność. Stąd komunikat
-- o „new row”, mimo że nikt nie wstawiał nowego wiersza.
--
-- Odtworzone na gołym Postgresie ze wszystkimi migracjami
-- (`./scripts/baza-testowa.sh --zostaw`): UPDATE wywala się wyjątkiem,
-- a po samej zmianie polityki SELECT przechodzi. Polityki na produkcji były
-- identyczne z repo — to nie był rozjazd, tylko błąd projektowy w `026`.
--
-- ROZWIĄZANIE: skasowany wiersz widzi ten, kto miał prawo go skasować.
-- Warunek widoczności skasowanych jest LUSTREM polityki UPDATE każdej tabeli
-- — inaczej moderator, który kasuje CUDZY wpis, wpadłby w ten sam wyjątek,
-- co autor przed poprawką.
--
-- Nic nie wycieka do interfejsu: `getComments()`, `getGroupPosts()` i
-- `getFieldComments()` filtrują `deleted_at IS NULL` w samym zapytaniu.
-- Polityka domyka to od strony bazy — skasowanej wiadomości nie odczyta ktoś
-- postronny, nawet omijając aplikację.

-- ---------------------------------------------------------------------------
-- 1. Rozmowa meczu
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "comments_select" ON event_comments;
CREATE POLICY "comments_select" ON event_comments FOR SELECT
  USING (deleted_at IS NULL OR auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 2. Tablica ekipy (093) — kasować może autor, moderator i admin platformy,
--    więc dokładnie ci trzej widzą skasowane.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "group_posts_select" ON group_posts;
CREATE POLICY "group_posts_select" ON group_posts FOR SELECT
  USING (
    czy_czlonek_grupy(group_id)
    AND (
      deleted_at IS NULL
      OR auth.uid() = user_id
      OR czy_moze_moderowac_tablice(group_id)
      OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin)
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Komentarze do obiektu
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "field_comments_select" ON field_comments;
CREATE POLICY "field_comments_select" ON field_comments FOR SELECT
  USING (
    deleted_at IS NULL
    OR auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin)
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 101_kto_sie_wypisal.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 101: „kto się wypisał" widoczne dla uczestników meczu, nie tylko organizatora.
--
-- PO CO: wypisanie się jest jedyną zmianą składu, która nie zostawia po sobie
-- żadnego śladu — wiersz w `event_participants` znika i nikt nie odróżnia
-- „odpadł" od „nigdy się nie zapisał". Ktoś patrzy na listę, widzi jedno
-- miejsce wolne i nie wie, czy właśnie się zwolniło.
--
-- Dziennik (`event_activity_log`, migracja `026`) ma już rodzaje
-- `participant_left` i `participant_removed`, ale polityka SELECT z `026`
-- wpuszcza WYŁĄCZNIE organizatora meczu.
--
-- Poszerzamy WĄSKO: dokładamy DRUGĄ politykę (permissive, więc sumuje się
-- z istniejącą) obejmującą tylko te dwa rodzaje wpisów. Reszta dziennika —
-- płatności, zmiany ustawień, publikacja składów — zostaje przy organizatorze.
-- Poszerzenie starej polityki zamiast dołożenia nowej otworzyłoby wszystko.
--
-- Kto zobaczy: każdy, kto widzi sam mecz. Podzapytanie o `events` wykonuje się
-- z uprawnieniami pytającego, więc RLS tabeli `events` załatwia tu całą robotę
-- — mecz prywatny pozostaje prywatny razem ze swoją listą wypisań i nie ma
-- drugiego miejsca, w którym reguła widoczności mogłaby się rozjechać.

DROP POLICY IF EXISTS "activity_log_wypisania" ON event_activity_log;
CREATE POLICY "activity_log_wypisania" ON event_activity_log FOR SELECT
  USING (
    action IN ('participant_left', 'participant_removed')
    AND EXISTS (SELECT 1 FROM events e WHERE e.id = event_id)
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 102_push.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 102: Powiadomienia push — subskrypcje przeglądarek i wyzwalacz wysyłki.
--
-- PO CO: dziś każde powiadomienie Bojo (`notifications`, migracje `020`, `072`,
-- `079`, `097`) czeka, aż użytkownik SAM otworzy aplikację. Przy stałej ekipie
-- pętla wygląda tak: organizator zakłada mecz w czwartek, a ludzie dowiadują
-- się o tym w piątek na WhatsAppie — czyli Bojo przegrywa z komunikatorem
-- w jedynej rzeczy, która decyduje o zebraniu składu.
--
-- ARCHITEKTURA, w trzech krokach:
--   1. przeglądarka zapisuje subskrypcję w `push_subscriptions`,
--   2. wyzwalacz na `notifications` woła funkcję brzegową `send-push`
--      (przez `pg_net`, bo Postgres sam nie umie w HTTP),
--   3. `send-push` podpisuje wiadomość kluczem VAPID i wysyła do przeglądarki.
--
-- DLACZEGO WYZWALACZ, A NIE WYSYŁKA Z APLIKACJI: powiadomienia powstają
-- w bazie, z wyzwalaczy (nowy mecz w grupie, komplet składu, prośba
-- o dołączenie). Aplikacja często nawet nie wie, że powstały — zakłada mecz
-- jedna osoba, a powiadomienia dostaje dziesięć. Jedyne miejsce, w którym
-- widać KAŻDE powiadomienie, to sama tabela.

-- ---------------------------------------------------------------------------
-- 1. Subskrypcje
-- ---------------------------------------------------------------------------
-- Jeden wiersz = jedna przeglądarka na jednym urządzeniu. Ta sama osoba ma
-- ich kilka (telefon, laptop, apka z ekranu głównego) i każda ma dostać
-- powiadomienie — dlatego kluczem jest `endpoint`, nie `user_id`.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint    TEXT NOT NULL UNIQUE,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  -- Do diagnostyki „czemu mi nie przychodzi": bez tego jedyną odpowiedzią jest
  -- zgadywanie, z jakiej przeglądarki pochodzi martwa subskrypcja.
  przegladarka TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Ostatni raz, gdy wysyłka się UDAŁA. `send-push` kasuje wiersze odrzucone
  -- przez dostawcę (410 Gone), ale zostawia ślad po tych żywych.
  last_ok_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions (user_id);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Każdy zarządza WYŁĄCZNIE swoimi subskrypcjami. Cudzy `endpoint` to adres,
-- pod który da się wysłać powiadomienie w imieniu Bojo — nie może być
-- czytelny dla nikogo poza właścicielem i funkcją brzegową (ta chodzi kluczem
-- serwisowym, więc RLS jej nie dotyczy).
DROP POLICY IF EXISTS "push_wlasne_select" ON push_subscriptions;
CREATE POLICY "push_wlasne_select" ON push_subscriptions FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "push_wlasne_insert" ON push_subscriptions;
CREATE POLICY "push_wlasne_insert" ON push_subscriptions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "push_wlasne_update" ON push_subscriptions;
CREATE POLICY "push_wlasne_update" ON push_subscriptions FOR UPDATE
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "push_wlasne_delete" ON push_subscriptions;
CREATE POLICY "push_wlasne_delete" ON push_subscriptions FOR DELETE
  USING (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 2. Konfiguracja wysyłki
-- ---------------------------------------------------------------------------
-- Adres funkcji brzegowej i sekret, którym wyzwalacz się przy niej
-- przedstawia. RLS WŁĄCZONE I ZERO POLITYK — czyli przez API nie czyta tego
-- nikt, nigdy. Czyta wyłącznie wyzwalacz, bo jest `SECURITY DEFINER`.
--
-- Dlaczego nie `ALTER DATABASE ... SET`: te ustawienia widać w `pg_settings`
-- dla każdego zalogowanego. Dlaczego nie Vault: działa, ale dokłada zależność
-- od rozszerzenia, którego poza tym jednym miejscem tu nie używamy.
CREATE TABLE IF NOT EXISTS konfiguracja_push (
  klucz    TEXT PRIMARY KEY,
  wartosc  TEXT NOT NULL
);

ALTER TABLE konfiguracja_push ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON konfiguracja_push FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Wyzwalacz: nowe powiadomienie → wysyłka
-- ---------------------------------------------------------------------------
-- `pg_net` jest na Supabase, ale NIE ma go na gołym Postgresie, na którym
-- `scripts/baza-testowa.sh` sprawdza, czy migracje aplikują się od zera.
-- Twarde `CREATE EXTENSION` wywracało tam całą migrację — a jej reszta (tabele
-- i polityki) jest przenośna i sprawdzalna. Brak rozszerzenia oznacza tylko
-- tyle, że wyzwalacz nie ma czym zawołać funkcji brzegowej; łapie to jego
-- blok EXCEPTION niżej.
CREATE SCHEMA IF NOT EXISTS extensions;
DO $pgnet$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_net niedostępny (%) — push nie będzie wysyłany z tej bazy', SQLERRM;
END
$pgnet$;

CREATE OR REPLACE FUNCTION wyslij_push_po_powiadomieniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
BEGIN
  SELECT wartosc INTO v_url    FROM konfiguracja_push WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_push WHERE klucz = 'sekret';

  -- Brak konfiguracji = push jeszcze niewłączony. Wychodzimy CICHO: wyjątek
  -- tutaj wywróciłby INSERT do `notifications`, czyli zepsułby powiadomienie
  -- w aplikacji przez to, że nie działa jego wysyłka na telefon. Kanał
  -- dodatkowy nie może psuć podstawowego.
  IF v_url IS NULL OR v_sekret IS NULL THEN
    RETURN NEW;
  END IF;

  -- `net.http_post` jest asynchroniczne — wraca od razu, a żądanie leci
  -- w tle. Dzięki temu czas odpowiedzi dostawcy pusha nie wydłuża zapisu
  -- do bazy ani nie blokuje transakcji, w której powstało powiadomienie.
  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-bojo-sekret', v_sekret
    ),
    body    := jsonb_build_object(
      'user_id', NEW.user_id,
      'tytul',   NEW.title,
      'tresc',   NEW.body,
      'typ',     NEW.type,
      'event_id', NEW.event_id,
      'group_id', NEW.group_id
    )
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Ta sama zasada co wyżej, ale dla awarii samego `pg_net`.
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wyslij_push ON notifications;
CREATE TRIGGER trg_wyslij_push
  AFTER INSERT ON notifications
  FOR EACH ROW EXECUTE FUNCTION wyslij_push_po_powiadomieniu();

COMMENT ON TABLE push_subscriptions IS
  'Subskrypcje web-push: jeden wiersz = jedna przeglądarka. Wysyłką zajmuje się funkcja brzegowa send-push, wołana wyzwalaczem z notifications (migracja 102).';


-- ─────────────────────────────────────────────────────────────────────────
-- 103_taktyka_druzyny.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 103: Taktyka drużyny — ustawienie na boisku, pozycje graczy i czat drużyny.
--
-- PO CO: po opublikowaniu składów mecz ma dwie drużyny, ale każda z nich jest
-- dziś tylko listą nazwisk. Kto gra w obronie, kto na skrzydle i co robimy
-- z piłką — ustala się przed meczem, ustnie, i połowa składu tego nie słyszy.
-- Osobno: rozmowa meczu (`event_comments`) jest wspólna dla obu drużyn, więc
-- nie da się w niej uzgodnić niczego, czego nie ma przeczytać rywal.
--
-- TRZY TABELE, TRZY RÓŻNE RZECZY:
--   `event_team_setup`    — ustawienie i taktyka drużyny (jeden wiersz na drużynę),
--   `event_team_slots`    — kto stoi na której pozycji,
--   `event_team_messages` — czat WEWNĄTRZ drużyny.
--
-- STATUS: funkcja wchodzi WYŁĄCZNIE dla administratora platformy (bramka
-- w interfejsie). Polityki są jednak pisane docelowo — dla uczestników meczu,
-- nie dla admina — bo polityka „tylko admin", którą potem trzeba przepisać,
-- to drugi zestaw reguł do pomylenia. Zdjęcie bramki w interfejsie ma być
-- jedyną zmianą potrzebną do udostępnienia tego wszystkim.

-- ---------------------------------------------------------------------------
-- 0. Kto należy do drużyny
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER z tego samego powodu co `czy_czlonek_grupy()` w `092`:
-- polityka na `event_team_messages`, która sama odpytuje `event_participants`,
-- działa dobrze, ale robi to przy każdym wierszu. Funkcja `STABLE` liczy się
-- raz na zapytanie.
CREATE OR REPLACE FUNCTION czy_w_druzynie(p_event_id UUID, p_team TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM event_participants ep
    WHERE ep.event_id = p_event_id
      AND ep.user_id = auth.uid()
      AND ep.team = p_team
      AND ep.pending_approval = false
  );
$$;

GRANT EXECUTE ON FUNCTION czy_w_druzynie(UUID, TEXT) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Ustawienie i taktyka drużyny
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS event_team_setup (
  event_id   UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  team       TEXT NOT NULL CHECK (team IN ('A', 'B')),
  -- Schemat jako TEKST (`'1-4-4-2'`), nie zestaw kolumn: pozycje wylicza z niego
  -- `pozycjeZeSchematu()` w `lib/taktyka.ts`, więc dodanie nowego ustawienia
  -- nie wymaga ŻADNEJ zmiany w bazie.
  schemat    TEXT,
  -- Cztery decyzje (krycie, wyjście, pressing, tempo) — jsonb, bo to zbiór
  -- wyborów, który będzie rósł, a każdy jako osobna kolumna oznacza migrację
  -- przy każdym nowym pytaniu.
  taktyka    JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Nazwiska: kto bije rożne, kto karne. Lista wyboru by tego nie objęła.
  notatka    TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  PRIMARY KEY (event_id, team)
);

ALTER TABLE event_team_setup ENABLE ROW LEVEL SECURITY;

-- Czyta każdy, kto widzi mecz: ustawienie rywala nie jest tajemnicą (i tak
-- widać je na boisku po pierwszej minucie), a ukrywanie go zmusiłoby do
-- osobnej ścieżki dla „mojej" i „ich" drużyny.
DROP POLICY IF EXISTS "team_setup_select" ON event_team_setup;
CREATE POLICY "team_setup_select" ON event_team_setup FOR SELECT
  USING (EXISTS (SELECT 1 FROM events e WHERE e.id = event_id));

-- Zmienia organizator, delegat (`can_edit_event` z `089`) albo ktoś Z TEJ
-- drużyny. Ostatni warunek jest celowy: ustawienie to rzecz drużyny, a nie
-- własność organizatora, który często gra w tej drugiej.
DROP POLICY IF EXISTS "team_setup_write" ON event_team_setup;
CREATE POLICY "team_setup_write" ON event_team_setup FOR ALL
  USING (can_edit_event(event_id) OR czy_w_druzynie(event_id, team))
  WITH CHECK (can_edit_event(event_id) OR czy_w_druzynie(event_id, team));

-- ---------------------------------------------------------------------------
-- 2. Kto na której pozycji
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS event_team_slots (
  event_id       UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  team           TEXT NOT NULL CHECK (team IN ('A', 'B')),
  slot           INTEGER NOT NULL CHECK (slot >= 0 AND slot < 20),
  participant_id UUID NOT NULL REFERENCES event_participants(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, team, slot)
);

-- Jedna osoba nie może stać na dwóch pozycjach naraz. Bez tego indeksu
-- przypisanie kogoś na drugą pozycję zostawiało go na obu, a widok pokazywał
-- to samo nazwisko dwa razy — wygląda jak błąd renderowania, a jest błędem
-- danych.
CREATE UNIQUE INDEX IF NOT EXISTS idx_team_slots_uczestnik
  ON event_team_slots (event_id, participant_id);

ALTER TABLE event_team_slots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "team_slots_select" ON event_team_slots;
CREATE POLICY "team_slots_select" ON event_team_slots FOR SELECT
  USING (EXISTS (SELECT 1 FROM events e WHERE e.id = event_id));

DROP POLICY IF EXISTS "team_slots_write" ON event_team_slots;
CREATE POLICY "team_slots_write" ON event_team_slots FOR ALL
  USING (can_edit_event(event_id) OR czy_w_druzynie(event_id, team))
  WITH CHECK (can_edit_event(event_id) OR czy_w_druzynie(event_id, team));

-- ---------------------------------------------------------------------------
-- 3. Czat drużyny
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS event_team_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id   UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  team       TEXT NOT NULL CHECK (team IN ('A', 'B')),
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_name  TEXT NOT NULL,
  body       TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_team_messages_event
  ON event_team_messages (event_id, team, created_at);

ALTER TABLE event_team_messages ENABLE ROW LEVEL SECURITY;

-- Czyta WYŁĄCZNIE swoja drużyna (plus organizator/delegat) — na tym polega
-- cała różnica wobec rozmowy meczu, która jest wspólna dla obu stron.
--
-- `deleted_at IS NULL OR auth.uid() = user_id` — od razu, nie po fakcie.
-- Migracja `100` naprawiała dokładnie ten błąd w trzech innych tabelach:
-- kasowanie jest miękkie (UPDATE ustawiający `deleted_at`), a Postgres
-- sprawdza nowy wiersz także politykami SELECT, więc warunek „widać tylko
-- nieskasowane" uniemożliwia autorowi skasowanie własnej wiadomości.
DROP POLICY IF EXISTS "team_messages_select" ON event_team_messages;
CREATE POLICY "team_messages_select" ON event_team_messages FOR SELECT
  USING (
    (czy_w_druzynie(event_id, team) OR can_edit_event(event_id))
    AND (deleted_at IS NULL OR auth.uid() = user_id)
  );

DROP POLICY IF EXISTS "team_messages_insert" ON event_team_messages;
CREATE POLICY "team_messages_insert" ON event_team_messages FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND (czy_w_druzynie(event_id, team) OR can_edit_event(event_id))
  );

-- Zmienia (czyli kasuje miękko) wyłącznie autor. Organizator nie kasuje cudzych
-- wiadomości w czacie drużyny — do której zwykle nawet nie należy.
DROP POLICY IF EXISTS "team_messages_update" ON event_team_messages;
CREATE POLICY "team_messages_update" ON event_team_messages FOR UPDATE
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

COMMENT ON TABLE event_team_setup IS
  'Ustawienie (schemat tekstem, np. 1-4-4-2) i taktyka drużyny. Pozycje wylicza frontend z samego schematu — patrz lib/taktyka.ts (migracja 103).';
COMMENT ON TABLE event_team_messages IS
  'Czat wewnątrz drużyny, osobny od rozmowy meczu (event_comments), która jest wspólna dla obu drużyn (migracja 103).';


-- ─────────────────────────────────────────────────────────────────────────
-- 104_taktyka_admin.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 104: Administrator platformy może zapisywać taktykę.
--
-- OBJAW: wejście w zakładkę „Taktyka" i kliknięcie czegokolwiek kończyło się
--   new row violates row-level security policy for table "event_team_setup"
--
-- PRZYCZYNA — rozjazd między bramką w interfejsie a polityką w bazie.
-- Zakładka jest dziś widoczna WYŁĄCZNIE dla administratora platformy
-- (`isAdmin` w `EventDetailClient.tsx`), a polityki z migracji `103`
-- wpuszczają do zapisu organizatora, delegata (`can_edit_event`, `089`) albo
-- kogoś z tej drużyny. Administratora nie ma na żadnej z tych list — chyba że
-- przypadkiem organizuje ten mecz. Efekt: jedyna osoba, która może tę zakładkę
-- otworzyć, nie może w niej nic zapisać.
--
-- To ta sama klasa błędu co w `098`: uprawnienie egzekwowane w dwóch miejscach
-- według dwóch różnych reguł. Lekcja na przyszłość jest prosta — jeżeli widok
-- jest za bramką `isAdmin`, to `czy_admin()` musi być w polityce od pierwszego
-- dnia, a nie po pierwszym czerwonym komunikacie.
--
-- Administrator dostaje też ODCZYT czatu drużyny: bez tego zakładka otwiera
-- się z pustą rozmową i wygląda, jakby wiadomości nie było. Świadomie NIE
-- dostaje prawa kasowania cudzych wiadomości — to zostaje przy autorze,
-- dokładnie jak w rozmowie meczu.

-- ---------------------------------------------------------------------------
-- 1. Ustawienie i taktyka
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "team_setup_write" ON event_team_setup;
CREATE POLICY "team_setup_write" ON event_team_setup FOR ALL
  USING (can_edit_event(event_id) OR czy_w_druzynie(event_id, team) OR czy_admin())
  WITH CHECK (can_edit_event(event_id) OR czy_w_druzynie(event_id, team) OR czy_admin());

-- ---------------------------------------------------------------------------
-- 2. Pozycje na boisku
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "team_slots_write" ON event_team_slots;
CREATE POLICY "team_slots_write" ON event_team_slots FOR ALL
  USING (can_edit_event(event_id) OR czy_w_druzynie(event_id, team) OR czy_admin())
  WITH CHECK (can_edit_event(event_id) OR czy_w_druzynie(event_id, team) OR czy_admin());

-- ---------------------------------------------------------------------------
-- 3. Czat drużyny — odczyt i pisanie
-- ---------------------------------------------------------------------------
-- Warunek „widać skasowane własne" zostaje bez zmian: to on sprawia, że autor
-- w ogóle może skasować swoją wiadomość (patrz migracja `100`).
DROP POLICY IF EXISTS "team_messages_select" ON event_team_messages;
CREATE POLICY "team_messages_select" ON event_team_messages FOR SELECT
  USING (
    (czy_w_druzynie(event_id, team) OR can_edit_event(event_id) OR czy_admin())
    AND (deleted_at IS NULL OR auth.uid() = user_id)
  );

DROP POLICY IF EXISTS "team_messages_insert" ON event_team_messages;
CREATE POLICY "team_messages_insert" ON event_team_messages FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND (czy_w_druzynie(event_id, team) OR can_edit_event(event_id) OR czy_admin())
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 105_taktyka_kapitan.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 105: Taktykę ustawia KAPITAN drużyny, nie administrator platformy.
--
-- ZMIANA DECYZJI, nie naprawa błędu. Migracja `104` wpuściła do zapisu
-- administratora, bo zakładka „Taktyka" była wtedy schowana za bramką
-- `isAdmin` — czyli tylko on mógł ją otworzyć. To założenie odpadło:
-- zakładkę widzi teraz każdy, kto GRA w meczu, i widzi wyłącznie SWOJĄ
-- drużynę, a ustawienie zmienia jedna osoba — kapitan.
--
-- DLACZEGO KAPITAN, A NIE „KAŻDY Z DRUŻYNY": ustalenie ustawienia to jedna
-- decyzja, a nie głosowanie. Przy dziesięciu osobach z prawem zapisu skład
-- zmieniałby się pod ręką i nikt nie wiedziałby, która wersja obowiązuje.
--
-- DLACZEGO ADMINISTRATOR TRACI DOSTĘP: nie ma już ekranu, z którego mógłby
-- z tego skorzystać, a uprawnienie bez zastosowania to wyłącznie ryzyko —
-- czat drużyny jest z definicji rozmową, której nie czyta nikt z zewnątrz.
-- Kasowanie własnych wiadomości zostaje bez zmian (autor, migracja `103`).

-- ---------------------------------------------------------------------------
-- 0. Kto jest kapitanem tej drużyny
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER wzorem `czy_w_druzynie()` z `103`: funkcja jest wołana
-- z wnętrza polityki, więc musi widzieć `event_participants` niezależnie od
-- tego, co widzi pytający.
CREATE OR REPLACE FUNCTION czy_kapitan_druzyny(p_event_id UUID, p_team TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM event_participants ep
    WHERE ep.event_id = p_event_id
      AND ep.user_id = auth.uid()
      AND ep.team = p_team
      AND ep.is_captain
      AND ep.pending_approval = false
  );
$$;

GRANT EXECUTE ON FUNCTION czy_kapitan_druzyny(UUID, TEXT) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Ustawienie, taktyka i pozycje — wyłącznie kapitan
-- ---------------------------------------------------------------------------
-- Organizator, który nie gra w tej drużynie, też nie zapisuje. Jeśli chce
-- ustawiać, wskazuje siebie kapitanem w zakładce „Skład" — to jedno kliknięcie
-- i zostawia ślad, kto za to ustawienie odpowiada.
DROP POLICY IF EXISTS "team_setup_write" ON event_team_setup;
CREATE POLICY "team_setup_write" ON event_team_setup FOR ALL
  USING (czy_kapitan_druzyny(event_id, team))
  WITH CHECK (czy_kapitan_druzyny(event_id, team));

DROP POLICY IF EXISTS "team_slots_write" ON event_team_slots;
CREATE POLICY "team_slots_write" ON event_team_slots FOR ALL
  USING (czy_kapitan_druzyny(event_id, team))
  WITH CHECK (czy_kapitan_druzyny(event_id, team));

-- ---------------------------------------------------------------------------
-- 2. Czat drużyny — cała drużyna, bez administratora
-- ---------------------------------------------------------------------------
-- Czat NIE jest ograniczony do kapitana: ustawienie ustala jedna osoba, ale
-- rozmawia cała drużyna. Warunek „widać skasowane własne" zostaje — to on
-- pozwala autorowi skasować swoją wiadomość (patrz migracja `100`).
DROP POLICY IF EXISTS "team_messages_select" ON event_team_messages;
CREATE POLICY "team_messages_select" ON event_team_messages FOR SELECT
  USING (
    czy_w_druzynie(event_id, team)
    AND (deleted_at IS NULL OR auth.uid() = user_id)
  );

DROP POLICY IF EXISTS "team_messages_insert" ON event_team_messages;
CREATE POLICY "team_messages_insert" ON event_team_messages FOR INSERT
  WITH CHECK (auth.uid() = user_id AND czy_w_druzynie(event_id, team));


-- ─────────────────────────────────────────────────────────────────────────
-- 106_admin_zarzadza_skladem.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 106: Administrator platformy zarządza składem tak, jak pokazuje to interfejs.
--
-- OBJAW: przeciągnięcie gracza między drużynami kończyło się komunikatem
--   „Nie udało się przypisać gracza do drużyny — baza nie zmieniła żadnego
--    wiersza. Najczęstsza przyczyna: brak uprawnień (RLS)…"
-- Ten komunikat zrobił dokładnie to, do czego powstał (`zaktualizujJedenWiersz`
-- w `lib/zapytania.ts`): zamienił ciche „nic się nie stało" w konkretną
-- informację. Diagnoza była w nim od razu.
--
-- PRZYCZYNA — TRZECI RAZ TEN SAM WZORZEC. `isOwner` w `EventDetailClient.tsx`
-- to `user.id === event.organizerId || isAdmin`, więc administrator OGLĄDA
-- pełen panel organizatora: losowanie składu, przypisywanie drużyn, gwiazdkę
-- kapitana. Polityki na `event_participants` (`090`) znają wyłącznie
-- organizatora i delegata. Efekt: kontrolki są, klikają się i nic nie robią.
--
-- Wcześniej to samo naprawiały `098` (przełącznik admin/użytkownik) i `104`
-- (zapis taktyki). Wniosek jest zawsze ten sam i wart zapisania: jeżeli
-- w interfejsie administrator jest traktowany jak organizator, to `czy_admin()`
-- musi siedzieć w polityce — inaczej różnica wychodzi dopiero pod palcem
-- użytkownika, a nie w kodzie.
--
-- ZAKRES: UPDATE (drużyna, kapitan, płatność), INSERT (dopisanie gościa)
-- i DELETE (usunięcie ze składu) — czyli dokładnie te trzy rzeczy, które
-- panel organizatora pokazuje administratorowi.

-- ---------------------------------------------------------------------------
-- UPDATE — przypisanie drużyny, kapitan, oznaczenie płatności
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Organizer or delegate updates participants" ON event_participants;
CREATE POLICY "Organizer or delegate updates participants"
  ON event_participants FOR UPDATE
  USING (
    auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id) OR can_manage_payments(event_id) OR czy_admin()
  )
  WITH CHECK (
    auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id) OR can_manage_payments(event_id) OR czy_admin()
  );

-- ---------------------------------------------------------------------------
-- INSERT — dopisanie gościa bez konta
-- ---------------------------------------------------------------------------
-- Warunek „zapisuję siebie" (`auth.uid() = user_id`) zostaje pierwszy: to jest
-- zwykłe dołączenie do meczu i dotyczy wszystkich, nie tylko organizatora.
DROP POLICY IF EXISTS "Join or organiser or delegate adds guest" ON event_participants;
CREATE POLICY "Join or organiser or delegate adds guest"
  ON event_participants FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    OR auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id)
    OR czy_admin()
  );

-- ---------------------------------------------------------------------------
-- DELETE — usunięcie ze składu
-- ---------------------------------------------------------------------------
-- Nazwa polityki i jej dotychczasowy warunek pochodzą z `090`; odtwarzamy je
-- w całości, bo `CREATE POLICY` nie umie „dopisać" alternatywy do istniejącej.
DROP POLICY IF EXISTS "Leave or organiser or delegate removes" ON event_participants;
DROP POLICY IF EXISTS "Leave or organiser removes" ON event_participants;
CREATE POLICY "Leave or organiser or delegate removes"
  ON event_participants FOR DELETE
  USING (
    auth.uid() = user_id
    OR auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id)
    OR czy_admin()
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 107_publikacja_taktyki.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 107: Taktykę widać dopiero po opublikowaniu — jak skład.
--
-- PO CO: kapitan układa ustawienie na raty. Przeciąga jednego gracza, zmienia
-- schemat, wraca po godzinie — a drużyna przez cały ten czas widziała każdą
-- pośrednią wersję i nie miała jak odróżnić „tak gramy" od „tak akurat
-- wyszło". Dokładnie ten sam problem rozwiązuje publikacja składu
-- (`events.teams_published`, migracja `031`), więc taktyka dostaje ten sam
-- mechanizm zamiast własnego.
--
-- KAPITAN WIDZI ZAWSZE, także przed publikacją — inaczej nie miałby czego
-- układać. Reszta drużyny widzi dopiero po kliknięciu „Opublikuj taktykę".
--
-- CZAT DRUŻYNY ZOSTAJE NIEZALEŻNY. Rozmowa to nie jest część planu i nie ma
-- powodu, żeby czekała na jego publikację — drużyna gada od razu, także po to,
-- żeby kapitan miał na czym oprzeć decyzję.

ALTER TABLE event_team_setup
  ADD COLUMN IF NOT EXISTS opublikowana BOOLEAN NOT NULL DEFAULT false;

-- Wiersze sprzed tej migracji powstały w świecie, w którym taktykę widzieli
-- wszyscy — zostawiamy to bez zmian, żeby nikomu nie zniknęło coś, co już
-- oglądał.
UPDATE event_team_setup SET opublikowana = true WHERE schemat IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Pomocnicza: czy taktyka tej drużyny jest opublikowana
-- ---------------------------------------------------------------------------
-- Potrzebna przy `event_team_slots`, gdzie flagi nie ma — pozycje i ustawienie
-- to jedna decyzja rozbita na dwie tabele, więc muszą pojawiać się razem.
-- SECURITY DEFINER wzorem `czy_w_druzynie()` (`103`).
CREATE OR REPLACE FUNCTION czy_taktyka_opublikowana(p_event_id UUID, p_team TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT s.opublikowana FROM event_team_setup s
      WHERE s.event_id = p_event_id AND s.team = p_team),
    false);
$$;

GRANT EXECUTE ON FUNCTION czy_taktyka_opublikowana(UUID, TEXT) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Odczyt: kapitan zawsze, drużyna po publikacji
-- ---------------------------------------------------------------------------
-- Zawężenie względem `103`, gdzie ustawienie widział każdy, kto widzi mecz.
-- Ustawienie rywala przestaje być publiczne przy okazji — i dobrze: to jest
-- ekran do uzgodnienia gry ze swoimi, nie podgląd cudzej szatni.
DROP POLICY IF EXISTS "team_setup_select" ON event_team_setup;
CREATE POLICY "team_setup_select" ON event_team_setup FOR SELECT
  USING (
    czy_kapitan_druzyny(event_id, team)
    OR (opublikowana AND czy_w_druzynie(event_id, team))
  );

DROP POLICY IF EXISTS "team_slots_select" ON event_team_slots;
CREATE POLICY "team_slots_select" ON event_team_slots FOR SELECT
  USING (
    czy_kapitan_druzyny(event_id, team)
    OR (czy_taktyka_opublikowana(event_id, team) AND czy_w_druzynie(event_id, team))
  );

COMMENT ON COLUMN event_team_setup.opublikowana IS
  'Czy drużyna widzi taktykę. Kapitan widzi zawsze; reszta dopiero po publikacji — wzorem events.teams_published (migracja 107).';


-- ─────────────────────────────────────────────────────────────────────────
-- 108_koniec_admina_w_meczu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 108: Cofnięcie uprawnień administratora do cudzego składu (odwrócenie `106`).
--
-- DLACZEGO ODWRACAMY COŚ SPRZED GODZINY. `106` dokładała `czy_admin()` do
-- polityk na `event_participants`, żeby panel organizatora — pokazywany
-- administratorowi przez `isOwner = organizer || isAdmin` — w ogóle działał.
-- To była naprawa objawu. Przyczyną było samo `|| isAdmin`: administrator
-- dostawał cudzy mecz do zarządzania, choć nigdy nie było takiej potrzeby.
--
-- Łataliśmy to trzy razy z rzędu (`098`, `104`, `106`) i za każdym razem
-- wychodziło kolejne miejsce: przełącznik ról, zapis taktyki, przypisanie
-- drużyny, głos na propozycję składu. Warunek zniknął z interfejsu
-- (`EventDetailClient.tsx`), więc znika też z bazy — uprawnienie, z którego
-- nic nie korzysta, to wyłącznie ryzyko.
--
-- Polityki wracają DOKŁADNIE do brzmienia z `090`. Administrator ma własne
-- ekrany (`/admin/*`); meczem zarządza organizator i jego delegaci.
--
-- ZOSTAJE BEZ ZMIAN: „Admins can update any event" (`005`) — to jest
-- moderacja samego wydarzenia (odwołanie, ukrycie), a nie zarządzanie cudzym
-- składem, i nie ma z nią problemu opisanego wyżej.

DROP POLICY IF EXISTS "Organizer or delegate updates participants" ON event_participants;
CREATE POLICY "Organizer or delegate updates participants"
  ON event_participants FOR UPDATE
  USING (
    auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id) OR can_manage_payments(event_id)
  )
  WITH CHECK (
    auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id) OR can_manage_payments(event_id)
  );

DROP POLICY IF EXISTS "Join or organiser or delegate adds guest" ON event_participants;
CREATE POLICY "Join or organiser or delegate adds guest"
  ON event_participants FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    OR auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id)
  );

DROP POLICY IF EXISTS "Leave or organiser or delegate removes" ON event_participants;
CREATE POLICY "Leave or organiser or delegate removes"
  ON event_participants FOR DELETE
  USING (
    auth.uid() = user_id
    OR auth.uid() = (SELECT organizer_id FROM events WHERE id = event_id)
    OR can_manage_squad(event_id)
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 109_ustawienia_powiadomien.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 109: Ustawienia powiadomień + powiadomienia o wiadomościach.
--
-- DWIE RZECZY, bo bez drugiej pierwsza byłaby pusta w najważniejszym miejscu:
-- „wiadomości w meczu" i „wiadomości w ekipie" NIE MIAŁY dotąd żadnego
-- powiadomienia. Nieprzeczytane liczyła sama przeglądarka (znacznik „ostatnio
-- widziano" w `localStorage`), więc o nowej wiadomości dowiadywał się tylko
-- ten, kto i tak otworzył aplikację. Nie było czego wyłączać ani włączać.
--
-- ---------------------------------------------------------------------------
-- 1. Ustawienia — czego NIE wysyłać
-- ---------------------------------------------------------------------------
-- Lista WYŁĄCZONYCH rodzajów, nie włączonych. Domyślnie pusta, czyli wszystko
-- działa — nowy rodzaj powiadomienia nie wymaga wtedy migracji danych ani
-- „obudzenia" nikomu ustawień. Odwrotnie (lista włączonych) każdy nowy rodzaj
-- byłby domyślnie wyłączony dla wszystkich, którzy kiedykolwiek dotknęli
-- ustawień — czyli funkcja wchodziłaby martwa.
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS push_wylaczone TEXT[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN profiles.push_wylaczone IS
  'Rodzaje powiadomień, których użytkownik NIE chce dostawać na telefon. Pusta tablica = wszystko włączone. Dotyczy wyłącznie pusha — dzwonek w aplikacji pokazuje wszystko (migracja 109).';

-- Wyzwalacz wysyłki respektuje ustawienia. ŚWIADOMIE tylko push: dzwonek
-- w aplikacji zostaje kompletny, bo to jest historia tego, co się wydarzyło,
-- a nie kanał, który przerywa komuś dzień. Wyłączenie rodzaju ma znaczyć
-- „nie zawracaj mi telefonu", a nie „ukryj to przede mną".
CREATE OR REPLACE FUNCTION wyslij_push_po_powiadomieniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
BEGIN
  -- Ustawienia sprawdzamy PIERWSZE: to najtańszy sposób na niewysłanie.
  IF EXISTS (
    SELECT 1 FROM profiles p
     WHERE p.id = NEW.user_id AND NEW.type = ANY(p.push_wylaczone)
  ) THEN
    RETURN NEW;
  END IF;

  SELECT wartosc INTO v_url    FROM konfiguracja_push WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_push WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-bojo-sekret', v_sekret
    ),
    body    := jsonb_build_object(
      'user_id', NEW.user_id,
      'tytul',   NEW.title,
      'tresc',   NEW.body,
      'typ',     NEW.type,
      'event_id', NEW.event_id,
      'group_id', NEW.group_id
    )
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Kanał dodatkowy nie może wywrócić zapisu powiadomienia w aplikacji.
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Wiadomość w rozmowie meczu → powiadomienie dla składu
-- ---------------------------------------------------------------------------
-- ZAPORA 60 MINUT, per mecz i per odbiorca. Rozmowa przed meczem potrafi mieć
-- trzydzieści wiadomości w kwadrans („będę 10 minut później", „kto bierze
-- piłki"). Bez zapory każdy dostałby trzydzieści powiadomień, czyli wyłączyłby
-- je po drugiej gierce — a razem z nimi te, które naprawdę mają znaczenie.
-- Jedno powiadomienie na godzinę mówi „coś się dzieje, zajrzyj", i to
-- wystarczy: treść i tak jest w aplikacji.
--
-- Ten sam wzorzec co zapora 12 h w `zapytaj_milczacych()` (migracja `097`).
CREATE OR REPLACE FUNCTION powiadom_o_wiadomosci_w_meczu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tytul TEXT;
BEGIN
  SELECT title INTO v_tytul FROM events WHERE id = NEW.event_id;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT ep.user_id,
         'wiadomosc_w_meczu',
         'Nowa wiadomość',
         coalesce(v_tytul, 'Mecz') || ' — ' || NEW.user_name || ' napisał w rozmowie.',
         NEW.event_id
    FROM event_participants ep
   WHERE ep.event_id = NEW.event_id
     AND ep.user_id IS NOT NULL
     AND ep.user_id <> NEW.user_id          -- autor wie, że napisał
     AND ep.pending_approval = false
     AND NOT EXISTS (
       SELECT 1 FROM notifications n
        WHERE n.user_id = ep.user_id
          AND n.event_id = NEW.event_id
          AND n.type = 'wiadomosc_w_meczu'
          AND n.created_at > now() - interval '60 minutes'
     );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Powiadomienie nie może zablokować wysłania samej wiadomości.
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_wiadomosci_w_meczu ON event_comments;
CREATE TRIGGER trg_powiadom_o_wiadomosci_w_meczu
  AFTER INSERT ON event_comments
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_wiadomosci_w_meczu();

-- ---------------------------------------------------------------------------
-- 3. Wpis na tablicy ekipy → powiadomienie dla członków
-- ---------------------------------------------------------------------------
-- Migracja `093` powiadamia WYŁĄCZNIE o wpisie PRZYPIĘTYM przez kogoś
-- z `can_moderate_wall` — czyli o ogłoszeniu. Zwykła rozmowa ekipy nie
-- powiadamiała nikogo. Ta sama zapora 60 minut, ten sam powód.
CREATE OR REPLACE FUNCTION powiadom_o_wiadomosci_w_grupie()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_nazwa TEXT;
BEGIN
  -- Ogłoszenie (wpis przypięty) ma własne powiadomienie z `093` — nie dublujemy.
  IF NEW.pinned_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT name INTO v_nazwa FROM groups WHERE id = NEW.group_id;

  INSERT INTO notifications (user_id, type, title, body, group_id)
  SELECT gm.user_id,
         'wiadomosc_w_grupie',
         'Nowa wiadomość w ekipie',
         coalesce(v_nazwa, 'Ekipa') || ' — ' || NEW.user_name || ' napisał na tablicy.',
         NEW.group_id
    FROM group_members gm
   WHERE gm.group_id = NEW.group_id
     AND gm.user_id <> NEW.user_id
     AND NOT EXISTS (
       SELECT 1 FROM notifications n
        WHERE n.user_id = gm.user_id
          AND n.group_id = NEW.group_id
          AND n.type = 'wiadomosc_w_grupie'
          AND n.created_at > now() - interval '60 minutes'
     );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_wiadomosci_w_grupie ON group_posts;
CREATE TRIGGER trg_powiadom_o_wiadomosci_w_grupie
  AFTER INSERT ON group_posts
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_wiadomosci_w_grupie();

-- ---------------------------------------------------------------------------
-- 4. Publikacja składów → powiadomienie dla grających
-- ---------------------------------------------------------------------------
-- „Pojawiły się składy" to moment, na który czeka cała drużyna, a dotąd
-- trzeba było zgadywać, kiedy nastąpił.
CREATE OR REPLACE FUNCTION powiadom_o_skladach()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Wyłącznie przejście false → true. Bez tego każda edycja meczu
  -- z opublikowanymi składami wysyłałaby powiadomienie od nowa.
  IF NEW.teams_published IS NOT TRUE OR OLD.teams_published IS TRUE THEN
    RETURN NEW;
  END IF;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT ep.user_id,
         'sklady_opublikowane',
         'Są składy',
         coalesce(NEW.title, 'Mecz') || ' — sprawdź, w której drużynie grasz.',
         NEW.id
    FROM event_participants ep
   WHERE ep.event_id = NEW.id
     AND ep.user_id IS NOT NULL
     AND ep.is_reserve = false
     AND ep.pending_approval = false;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_skladach ON events;
CREATE TRIGGER trg_powiadom_o_skladach
  AFTER UPDATE OF teams_published ON events
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_skladach();


-- ─────────────────────────────────────────────────────────────────────────
-- 110_moment_zapisu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 110: `zapisano_at` — moment, od którego liczy się miejsce w kolejce rezerwowej.
--
-- PO CO. `event_participants.created_at` pełnił dotąd dwie role naraz: znacznik
-- „kiedy powstał wiersz" (do etykiety pod nazwiskiem) i klucz sortowania kolejki
-- rezerwowej (`sync_reserve_claim`, migracja `078`, `ORDER BY created_at`).
--
-- „Obserwuję" nie jest osobną tabelą — to ten sam wiersz w `event_participants`
-- z `rsvp = 'maybe'` (migracja `049`). Kliknięcie „Obserwuj" tworzy wiersz od
-- razu. Późniejsze „Dołącz" nie tworzy nowego wiersza (drugi INSERT tego
-- samego użytkownika na ten sam mecz rzuciłby „Jesteś już zapisany") — tylko
-- aktualizuje `rsvp` z 'maybe' na 'yes' (`confirmFromMaybe`). `created_at`
-- zostaje z chwili kliknięcia „Obserwuj", która mogła paść wiele godzin
-- wcześniej.
--
-- Skutek zgłoszony wprost: gracz zaczął obserwować wczoraj o 00:06, dołączył
-- dziś o 6:35 — a lista uczestników pokazywała „wczoraj 00:06". Gorsze niż
-- sama etykieta: w kolejce rezerwowej taka osoba stała PRZED wszystkimi, którzy
-- zapisali się w międzyczasie, i to ona dostawałaby każde zwolnione miejsce.
--
-- ROZWIĄZANIE. Osobna kolumna o jednej, jasnej roli: moment, od którego liczy
-- się miejsce w kolejce. Nie nadpisujemy `created_at` — ono nadal ma znaczyć
-- „kiedy powstał wiersz" (i to jest właściwa informacja dla „obserwuję od").
-- Trigger ustawia `zapisano_at = now()` WYŁĄCZNIE przy przejściu 'maybe' → 'yes'
-- — zegar serwera, nie telefonu, żeby spieszący się zegar klienta nie dawał
-- przewagi w kolejce.
--
-- Backfill: `zapisano_at = created_at` dla istniejących wierszy. Dla kogoś, kto
-- już dziś ma zafałszowany znacznik (obserwował, potem dołączył), backfill
-- NIE odtwarza prawdziwego momentu potwierdzenia — nigdzie nie był zapisany.
-- Kolejka tych osób zostaje z dotychczasową, niesprawiedliwą datą; naprawia się
-- to wyłącznie dla zapisów od tej migracji w przód.

ALTER TABLE event_participants ADD COLUMN IF NOT EXISTS zapisano_at TIMESTAMPTZ;
UPDATE event_participants SET zapisano_at = created_at WHERE zapisano_at IS NULL;
ALTER TABLE event_participants ALTER COLUMN zapisano_at SET DEFAULT now();
ALTER TABLE event_participants ALTER COLUMN zapisano_at SET NOT NULL;

COMMENT ON COLUMN event_participants.zapisano_at IS
  'Moment, od którego liczy się miejsce w kolejce rezerwowej. Przy zwykłym '
  'dołączeniu równy created_at; dla kogoś, kto najpierw obserwował (rsvp maybe) '
  'i potem dołączył, to moment potwierdzenia, nie moment kliknięcia "Obserwuj". '
  'Ustawiany przez trg_moment_zapisu, nigdy z przeglądarki.';

CREATE INDEX IF NOT EXISTS idx_event_participants_kolejka
  ON event_participants (event_id, zapisano_at);

CREATE OR REPLACE FUNCTION ustaw_moment_zapisu()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Obserwujący ma wiersz od chwili kliknięcia "Obserwuj". Prawdziwy zapis to
  -- dopiero przejście na 'yes' — i to on ma ustawiać kolejkę.
  IF OLD.rsvp = 'maybe' AND NEW.rsvp = 'yes' THEN
    NEW.zapisano_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_moment_zapisu ON event_participants;
CREATE TRIGGER trg_moment_zapisu
  BEFORE UPDATE ON event_participants
  FOR EACH ROW EXECUTE FUNCTION ustaw_moment_zapisu();

-- ---------------------------------------------------------------------------
-- sync_reserve_claim: kolejka zwolnionych miejsc sortuje się teraz po
-- zapisano_at, nie po created_at. Ciało skopiowane z migracji `078`
-- (ten sam wzorzec, którym `078` zastąpiło `075`/`077`) — zmienione są
-- WYŁĄCZNIE dwie linie ORDER BY, jedna dla kolejki pola, jedna dla bramkarzy.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hours smallint; v_started boolean; v_title text; v_sport text;
  v_gk_enabled boolean;
  v_next_id uuid; v_next_user uuid;
BEGIN
  SELECT reserve_claim_hours, goalkeepers_enabled,
         (event_date + event_time)::timestamp <= now() OR status = 'cancelled',
         coalesce(title, sport), sport
    INTO v_hours, v_gk_enabled, v_started, v_title, v_sport
    FROM events WHERE id = p_event_id;

  IF v_hours IS NULL OR v_started THEN RETURN; END IF;

  -- Wygasłe oferty przepadają — dopiero potem cokolwiek liczymy.
  UPDATE event_participants
     SET claim_passed = true, claim_offered_at = NULL
   WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL
     AND claim_offered_at + (v_hours || ' hours')::interval <= now();

  -- Zawodnicy z pola
  IF NOT czy_na_rezerwe(p_event_id, false) THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = false
     ORDER BY zapisano_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', 'Zwolniło się miejsce!',
        'Masz ' || v_hours || ' godz. na potwierdzenie udziału w „' || v_title || '" (' || v_sport || ').', p_event_id);
    END IF;
  END IF;

  -- Bramkarze — osobna kolejka. Pytanie zadajemy PONOWNIE, bo powyższa oferta
  -- mogła właśnie zająć ostatnie miejsce ze wspólnej puli (tryb `077`).
  IF v_gk_enabled AND NOT czy_na_rezerwe(p_event_id, true) THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = true
     ORDER BY zapisano_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', 'Zwolniło się miejsce!',
        'Masz ' || v_hours || ' godz. na potwierdzenie udziału (jako bramkarz) w „' || v_title || '" (' || v_sport || ').', p_event_id);
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 111_tresci_powiadomien.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 111: Treści powiadomień — tytuł mówi CZEGO dotyczy, treść mówi CO się stało.
--
-- PO CO: powiadomienie na telefonie widać przez sekundę, na zablokowanym
-- ekranie, w dwóch linijkach. Musi w tym czasie odpowiedzieć na jedno pytanie:
-- „czy mnie to teraz obchodzi". Dotychczasowe treści odpowiadały wolniej, niż
-- trzeba, a przy wiadomościach nie odpowiadały wcale.
--
-- ZASADA, którą to wprowadza i której warto się trzymać przy nowych typach:
--   TYTUŁ  = konkret, którego dotyczy (nazwa meczu, nazwa ekipy),
--   TREŚĆ  = co się wydarzyło, najlepiej cudzymi słowami (treść wiadomości).
--
-- Odwrotnie było przy wiadomościach: tytuł brzmiał „Nowa wiadomość" (czyli to,
-- co i tak widać po ikonie), a treść mówiła „X napisał w rozmowie" — czyli
-- powtarzała tytuł innymi słowami i NIE pokazywała samej wiadomości. Po takim
-- powiadomieniu trzeba było otworzyć aplikację, żeby dowiedzieć się, czy chodzi
-- o „będę 10 minut później", czy o „nie dam rady, szukajcie kogoś".

-- ---------------------------------------------------------------------------
-- 1. Wiadomość w rozmowie meczu
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION powiadom_o_wiadomosci_w_meczu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tytul TEXT;
  v_tresc TEXT;
BEGIN
  SELECT title INTO v_tytul FROM events WHERE id = NEW.event_id;

  -- 140 znaków: tyle mniej więcej mieści się w powiadomieniu na telefonie,
  -- zanim system i tak utnie resztę. Ucinamy sami, żeby dołożyć wielokropek —
  -- inaczej wiadomość kończy się w pół słowa i wygląda jak błąd.
  v_tresc := NEW.user_name || ': ' ||
    CASE WHEN length(NEW.body) > 140 THEN left(NEW.body, 140) || '…' ELSE NEW.body END;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT ep.user_id,
         'wiadomosc_w_meczu',
         coalesce(v_tytul, 'Rozmowa meczu'),
         v_tresc,
         NEW.event_id
    FROM event_participants ep
   WHERE ep.event_id = NEW.event_id
     AND ep.user_id IS NOT NULL
     AND ep.user_id <> NEW.user_id
     AND ep.pending_approval = false
     AND NOT EXISTS (
       SELECT 1 FROM notifications n
        WHERE n.user_id = ep.user_id
          AND n.event_id = NEW.event_id
          AND n.type = 'wiadomosc_w_meczu'
          AND n.created_at > now() - interval '60 minutes'
     );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Wiadomość na tablicy ekipy
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION powiadom_o_wiadomosci_w_grupie()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_nazwa TEXT;
  v_tresc TEXT;
BEGIN
  IF NEW.pinned_at IS NOT NULL THEN
    RETURN NEW;   -- ogłoszenie ma własne powiadomienie (093)
  END IF;

  SELECT name INTO v_nazwa FROM groups WHERE id = NEW.group_id;

  v_tresc := NEW.user_name || ': ' ||
    CASE WHEN length(NEW.body) > 140 THEN left(NEW.body, 140) || '…' ELSE NEW.body END;

  INSERT INTO notifications (user_id, type, title, body, group_id)
  SELECT gm.user_id,
         'wiadomosc_w_grupie',
         coalesce(v_nazwa, 'Twoja ekipa'),
         v_tresc,
         NEW.group_id
    FROM group_members gm
   WHERE gm.group_id = NEW.group_id
     AND gm.user_id <> NEW.user_id
     AND NOT EXISTS (
       SELECT 1 FROM notifications n
        WHERE n.user_id = gm.user_id
          AND n.group_id = NEW.group_id
          AND n.type = 'wiadomosc_w_grupie'
          AND n.created_at > now() - interval '60 minutes'
     );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Publikacja składów
-- ---------------------------------------------------------------------------
-- „Są składy" jako tytuł mówiło CO, ale nie CZEGO dotyczy — przy dwóch meczach
-- w tygodniu trzeba było wejść, żeby sprawdzić który. Teraz tytuł niesie nazwę
-- meczu, a treść dokłada termin, bo to jest następne pytanie po „który mecz".
CREATE OR REPLACE FUNCTION powiadom_o_skladach()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.teams_published IS NOT TRUE OR OLD.teams_published IS TRUE THEN
    RETURN NEW;
  END IF;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT ep.user_id,
         'sklady_opublikowane',
         coalesce(NEW.title, 'Mecz'),
         'Są składy — sprawdź, w której drużynie grasz. '
           || to_char(NEW.event_date, 'DD.MM') || ', godz. '
           || to_char(NEW.event_time, 'HH24:MI') || '.',
         NEW.id
    FROM event_participants ep
   WHERE ep.event_id = NEW.id
     AND ep.user_id IS NOT NULL
     AND ep.is_reserve = false
     AND ep.pending_approval = false;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Nowy mecz w ekipie
-- ---------------------------------------------------------------------------
-- Tytuł „Nowy mecz w grupie" nie mówił W KTÓREJ, a przy kilku ekipach to jest
-- pierwsze pytanie. Treść dostaje miejsce — bo „czwartek 20:00" bez boiska nie
-- wystarcza do decyzji, gdy ekipa gra w dwóch miejscach.
CREATE OR REPLACE FUNCTION powiadom_o_nowym_meczu_w_grupie()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_nazwa_grupy TEXT;
BEGIN
  IF NEW.group_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT name INTO v_nazwa_grupy FROM groups WHERE id = NEW.group_id;

  INSERT INTO notifications (user_id, type, title, body, event_id, group_id)
  SELECT gm.user_id,
         'nowy_mecz_w_grupie',
         coalesce(v_nazwa_grupy, 'Twoja ekipa') || ' — nowy mecz',
         coalesce(NEW.title, 'Mecz') || ', '
           || to_char(NEW.event_date, 'DD.MM') || ' godz. '
           || to_char(NEW.event_time, 'HH24:MI')
           || coalesce(' · ' || NEW.field_name, '') || '.',
         NEW.id,
         NEW.group_id
    FROM group_members gm
   WHERE gm.group_id = NEW.group_id
     AND gm.user_id <> NEW.organizer_id;   -- zakładający wie, że założył

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_nowym_meczu_w_grupie ON events;
CREATE TRIGGER trg_powiadom_o_nowym_meczu_w_grupie
  AFTER INSERT ON events
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_nowym_meczu_w_grupie();


-- ─────────────────────────────────────────────────────────────────────────
-- 112_seo_tier_i_lokalizacja.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 112_seo_tier_i_lokalizacja.sql
--
-- Fundament pod tierowanie indeksacji katalogu boisk w wyszukiwarkach
-- (SEO/GEO). Audyt produkcyjnej bazy (2026-08-20) pokazał, że:
--   - `fields` ma dziś 32 684 wiersze (import całej Polski z OSM już się
--     wydarzył — scraper/import_osm_pbf.py), nie hipotetyczne "35k do
--     zaimportowania". Ryzyko cienkiej treści jest aktualne, nie prewencyjne.
--   - tylko 40 obiektów w całej historii miało kiedykolwiek mecz (events).
--     Kryterium "ma mecz" samo w sobie dałoby Tier 1 rzędu dziesiątek, nie
--     tysięcy rekordów — to sygnał PROMOCJI, nie doboru początkowego.
--   - nie ma kolumn city/voivodeship. Jest tylko district (12% wypełnione),
--     postcode (26%), osm_tags->>'addr:city' (1%). Jedyne pola w 100%:
--     lat/lng i address (wolny tekst, parsowany dziś niespójnie w kilku
--     miejscach frontendu — miejscowoscZAdresu() w boisko/[id]/page.tsx
--     i komentarz w lib/structuredData.ts#eventJsonLd).
--   - baza nie ma PostGIS — dopasowanie punkt→miasto/województwo robi
--     scraper/backfill_lokalizacja.py (Python, Shapely/osmium, reużywa
--     nearest_place() z import_osm_pbf.py), nie SQL w tej migracji.
--
-- Kolejność uruchomienia: ta migracja → scraper/backfill_lokalizacja.py
-- (ręcznie, per województwo) → triggery niżej same przeliczają seo_tier,
-- bo backfill zapisuje city/voivodeship przez UPDATE OF city, co je budzi.

ALTER TABLE fields
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS voivodeship TEXT,
  ADD COLUMN IF NOT EXISTS seo_tier SMALLINT NOT NULL DEFAULT 3;

ALTER TABLE fields
  DROP CONSTRAINT IF EXISTS fields_seo_tier_check;
ALTER TABLE fields
  ADD CONSTRAINT fields_seo_tier_check CHECK (seo_tier IN (1, 2, 3));

COMMENT ON COLUMN fields.city IS
  'Miejscowość, normalizowana w scraper/backfill_lokalizacja.py (nearest_place() z importu OSM). NIE parsować z address w nowym kodzie.';
COMMENT ON COLUMN fields.voivodeship IS
  'Slug województwa jak w scraper/import_osm_pbf.py WOJEWODZTWA (np. "wielkopolskie").';
COMMENT ON COLUMN fields.seo_tier IS
  '1 = pełna indeksacja (index,follow), 2 = index,follow warunkowo (po Fazie 1 — programmatic content), 3 = noindex,follow. Liczone przez oblicz_seo_tier(), patrz triggery niżej — nie ustawiać ręcznie poza backfillem.';

CREATE INDEX IF NOT EXISTS idx_fields_city ON fields (city) WHERE city IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fields_voivodeship ON fields (voivodeship) WHERE voivodeship IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fields_seo_tier ON fields (seo_tier);

-- ---------------------------------------------------------------------------
-- Miasta priorytetowe — "duże i średnie miasto" bez PostGIS i bez tabeli
-- populacji w bazie. Analogiczne do dzisiejszego hardkodowanego MIASTA
-- w frontend/src/content/graj.ts (dziś tylko Poznań), tylko szersze: ~100
-- polskich miast powyżej ok. 15 tys. mieszkańców (dane GUS, publiczne).
-- Rozszerzenie hubów /[sport]/[miasto] poza Poznań to osobna decyzja
-- (Faza 2, BACKLOG.md) — ta tabela służy WYŁĄCZNIE do tieringu indeksacji.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS miasta_priorytetowe (
  nazwa TEXT PRIMARY KEY
);

ALTER TABLE miasta_priorytetowe ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "miasta_priorytetowe_select" ON miasta_priorytetowe;
CREATE POLICY "miasta_priorytetowe_select" ON miasta_priorytetowe FOR SELECT
  USING (true);

INSERT INTO miasta_priorytetowe (nazwa) VALUES
  ('Warszawa'), ('Kraków'), ('Łódź'), ('Wrocław'), ('Poznań'),
  ('Gdańsk'), ('Szczecin'), ('Bydgoszcz'), ('Lublin'), ('Białystok'),
  ('Katowice'), ('Gdynia'), ('Częstochowa'), ('Radom'), ('Sosnowiec'),
  ('Toruń'), ('Kielce'), ('Rzeszów'), ('Gliwice'), ('Zabrze'),
  ('Olsztyn'), ('Bielsko-Biała'), ('Bytom'), ('Zielona Góra'), ('Rybnik'),
  ('Ruda Śląska'), ('Opole'), ('Tychy'), ('Gorzów Wielkopolski'), ('Dąbrowa Górnicza'),
  ('Elbląg'), ('Płock'), ('Wałbrzych'), ('Włocławek'), ('Tarnów'),
  ('Chorzów'), ('Koszalin'), ('Kalisz'), ('Legnica'), ('Grudziądz'),
  ('Słupsk'), ('Jaworzno'), ('Jastrzębie-Zdrój'), ('Nowy Sącz'), ('Jelenia Góra'),
  ('Siedlce'), ('Mysłowice'), ('Konin'), ('Piotrków Trybunalski'), ('Inowrocław'),
  ('Lubin'), ('Ostrowiec Świętokrzyski'), ('Suwałki'), ('Stargard'), ('Gniezno'),
  ('Ostrów Wielkopolski'), ('Siemianowice Śląskie'), ('Głogów'), ('Pabianice'), ('Chełm'),
  ('Zamość'), ('Tomaszów Mazowiecki'), ('Łomża'), ('Tarnowskie Góry'), ('Przemyśl'),
  ('Stalowa Wola'), ('Kędzierzyn-Koźle'), ('Piła'), ('Mielec'), ('Świdnica'),
  ('Ostrołęka'), ('Będzin'), ('Racibórz'), ('Legionowo'), ('Leszno'),
  ('Zgierz'), ('Piekary Śląskie'), ('Skierniewice'), ('Świnoujście'), ('Krosno'),
  ('Ełk'), ('Starachowice'), ('Biała Podlaska'), ('Wejherowo'), ('Puławy'),
  ('Bielawa'), ('Żory'), ('Sopot'), ('Iława'), ('Rumia'),
  ('Nysa'), ('Wodzisław Śląski'), ('Otwock'), ('Kutno'), ('Wołomin'),
  ('Sieradz'), ('Piaseczno'), ('Ciechanów'), ('Skarżysko-Kamienna'), ('Świętochłowice'),
  ('Malbork'), ('Jarosław')
ON CONFLICT (nazwa) DO NOTHING;

-- ---------------------------------------------------------------------------
-- oblicz_seo_tier — czysta funkcja, bez side-effectów. Bierze dane obiektu
-- jako parametry (nie SELECT po id z fields) właśnie po to, żeby działała
-- poprawnie w triggerze BEFORE INSERT — w tym momencie NEW.* jeszcze nie
-- jest widoczne przez SELECT z tej samej tabeli.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION oblicz_seo_tier(
  p_id uuid, p_city text, p_is_verified boolean, p_sport text[], p_name text
) RETURNS smallint
LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN (p_city IS NOT NULL AND p_city IN (SELECT nazwa FROM miasta_priorytetowe))
      OR p_is_verified IS TRUE
      OR EXISTS (SELECT 1 FROM events e WHERE e.field_id = p_id)
      OR EXISTS (SELECT 1 FROM field_comments fc WHERE fc.field_id = p_id AND fc.deleted_at IS NULL)
    THEN 1
    WHEN p_city IS NOT NULL
      AND p_sport IS NOT NULL AND array_length(p_sport, 1) > 0
      AND coalesce(length(trim(p_name)), 0) > 0
    THEN 2
    ELSE 3
  END
$$;

COMMENT ON FUNCTION oblicz_seo_tier IS
  'Tier 1: miasto priorytetowe, LUB is_verified_venue, LUB ma mecz, LUB ma komentarz. Tier 2: ma miejscowość + sport + nazwę. Tier 3: reszta. Historia meczów/komentarzy jest sygnałem promocji (patrz triggery events/field_comments), nie głównym kryterium doboru — przy 40 obiektach z meczem w całej bazie samo to kryterium dałoby Tier 1 rzędu dziesiątek, nie tysięcy.';

CREATE OR REPLACE FUNCTION trg_fields_przelicz_tier() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.seo_tier := oblicz_seo_tier(NEW.id, NEW.city, NEW.is_verified_venue, NEW.sport, NEW.name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS fields_przelicz_tier ON fields;
CREATE TRIGGER fields_przelicz_tier
  BEFORE INSERT OR UPDATE OF city, is_verified_venue, sport, name ON fields
  FOR EACH ROW EXECUTE FUNCTION trg_fields_przelicz_tier();

-- Awans do Tier 1, gdy ktoś zorganizuje mecz na obiekcie — jednokierunkowy
-- (mecz odwołany/usunięty nie degraduje z powrotem, tak jak inne "raz
-- zdobyte" stany w tej aplikacji, np. is_verified_venue).
CREATE OR REPLACE FUNCTION trg_events_promuj_tier() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.field_id IS NOT NULL THEN
    UPDATE fields SET seo_tier = 1 WHERE id = NEW.field_id AND seo_tier <> 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS events_promuj_tier ON events;
CREATE TRIGGER events_promuj_tier
  AFTER INSERT ON events
  FOR EACH ROW EXECUTE FUNCTION trg_events_promuj_tier();

CREATE OR REPLACE FUNCTION trg_field_comments_promuj_tier() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE fields SET seo_tier = 1 WHERE id = NEW.field_id AND seo_tier <> 1;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS field_comments_promuj_tier ON field_comments;
CREATE TRIGGER field_comments_promuj_tier
  AFTER INSERT ON field_comments
  FOR EACH ROW EXECUTE FUNCTION trg_field_comments_promuj_tier();


-- ─────────────────────────────────────────────────────────────────────────
-- 113_powiadomienie_o_usunieciu_uczestnika.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 113: Powiadomienie o usunięciu POTWIERDZONEGO gracza ze składu.
--
-- `076_pelniejsze_tresci_powiadomien.sql#powiadom_o_odrzuceniu_prosby`
-- powiadamia wyłącznie o odrzuceniu PROŚBY (`OLD.pending_approval IS TRUE`).
-- Wyrzucenie gracza, który był już w składzie — bo `removeParticipant()`
-- (`lib/events.ts`) robi identyczny DELETE w obu przypadkach — nie generowało
-- żadnego powiadomienia. Gracz dowiadywał się dopiero wchodząc na stronę
-- meczu, albo na boisku. To ta sama klasa błędu, którą `070` naprawiła dla
-- odwołania meczu, jeden poziom niżej.
--
-- Trigger jest BEFORE DELETE, tak jak `076`, żeby oba triggery na tym samym
-- zdarzeniu działały w tym samym momencie cyklu życia wiersza — dzielą
-- wzajemnie wykluczające się warunki (pending vs nie-pending), nie kolidują.
--
-- Rozróżnienie "sam się wypisał" vs "organizator/delegat usunął": jedyna
-- ścieżka DELETE to `removeParticipant`, a polityka RLS (`108`) pozwala na nią
-- właścicielowi wiersza, organizatorowi albo delegatowi z `can_manage_squad` —
-- `auth.uid() IS NOT DISTINCT FROM OLD.user_id` wystarczy, żeby odróżnić
-- samowypisanie (nie ma o czym powiadamiać) od usunięcia przez kogoś innego.
--
-- Gdy usuwany jest CAŁY mecz, `event_participants` kaskaduje (`ON DELETE
-- CASCADE`) i `SELECT ... FROM events WHERE id = OLD.event_id` nie zwróci
-- nic — trigger wtedy milczy, bo o usunięciu meczu mówi osobne powiadomienie
-- (migracja `116`). Bez tego warunku każdy uczestnik usuniętego meczu
-- dostałby mylące "usunięto Cię ze składu" zamiast "mecz został usunięty".

CREATE OR REPLACE FUNCTION powiadom_o_usunieciu_uczestnika()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tytul  TEXT;
  v_data   DATE;
  v_godz   TIME;
  v_status TEXT;
BEGIN
  IF OLD.user_id IS NULL
     OR OLD.pending_approval IS TRUE               -- pokrywa 076
     OR auth.uid() IS NOT DISTINCT FROM OLD.user_id -- samowypisanie
  THEN
    RETURN OLD;
  END IF;

  SELECT coalesce(title, sport), event_date, event_time, status
    INTO v_tytul, v_data, v_godz, v_status
    FROM events WHERE id = OLD.event_id;

  -- Mecz usunięty (kaskada) → nic do znalezienia; mecz odwołany albo już
  -- rozegrany → nie dorzucamy kolejnego powiadomienia do tego, co już wysłała
  -- `070`, ani nie mieszamy graczowi w głowie datą z przeszłości.
  IF v_status IS NULL OR v_status = 'cancelled' OR v_data < current_date THEN
    RETURN OLD;
  END IF;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  VALUES (
    OLD.user_id, 'usuniety_ze_skladu', 'Usunięto Cię ze składu',
    coalesce(v_tytul, 'Mecz') || ' — ' || to_char(v_data, 'DD.MM') || ', godz. '
      || to_char(v_godz, 'HH24:MI') || '. Organizator usunął Twój zapis.',
    OLD.event_id
  );
  RETURN OLD;
END; $$;

DROP TRIGGER IF EXISTS trg_powiadom_o_usunieciu_uczestnika ON event_participants;
CREATE TRIGGER trg_powiadom_o_usunieciu_uczestnika
  BEFORE DELETE ON event_participants
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_usunieciu_uczestnika();


-- ─────────────────────────────────────────────────────────────────────────
-- 114_powiadomienie_o_zmianie_warunkow.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 114: Powiadomienie o zmianie miejsca lub kosztu meczu.
--
-- Jedyne triggery reagujące na edycję meczu to `065` (zmiana daty/godziny)
-- i `070` (odwołanie). Przeniesienie meczu na inne boisko albo zmiana ceny —
-- dwie rzeczy, które organizator faktycznie zmienia w edycji — nie generowały
-- żadnego powiadomienia. Na czacie grupowym taka informacja by padła; Bojo
-- ma być lepsze od czatu, nie gorsze.
--
-- Jeden trigger na oba przypadki (miejsce + koszt), bo `updateEvent()`
-- (`lib/events.ts`) zapisuje ZAWSZE cały wiersz jedną instrukcją UPDATE —
-- rozdzielenie na dwa triggery dawałoby dwa powiadomienia z jednego kliknięcia
-- "Zapisz zmiany", gdy organizator zmienia oba naraz.

CREATE OR REPLACE FUNCTION powiadom_o_zmianie_warunkow()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tytul           TEXT;
  v_miejsce_zmiana  BOOLEAN;
  v_cena_zmiana     BOOLEAN;
  v_body            TEXT;
BEGIN
  v_miejsce_zmiana := NEW.field_id IS DISTINCT FROM OLD.field_id
    OR NEW.field_name IS DISTINCT FROM OLD.field_name
    OR NEW.custom_location_name IS DISTINCT FROM OLD.custom_location_name
    OR NEW.custom_address IS DISTINCT FROM OLD.custom_address
    OR NEW.lat IS DISTINCT FROM OLD.lat
    OR NEW.lng IS DISTINCT FROM OLD.lng;
  v_cena_zmiana := NEW.cost_grosz IS DISTINCT FROM OLD.cost_grosz;

  IF NOT v_miejsce_zmiana AND NOT v_cena_zmiana THEN RETURN NEW; END IF;
  IF NEW.status = 'cancelled' OR NEW.event_date < current_date THEN RETURN NEW; END IF;

  v_tytul := coalesce(NEW.title, NEW.sport);
  v_body := coalesce(v_tytul, 'Mecz') || ' — ';
  IF v_miejsce_zmiana AND v_cena_zmiana THEN
    v_body := v_body || 'zmieniło się miejsce i koszt.';
  ELSIF v_miejsce_zmiana THEN
    v_body := v_body || 'zmieniło się miejsce: '
      || coalesce(NEW.field_name, NEW.custom_location_name, 'nowa lokalizacja') || '.';
  ELSE
    v_body := v_body || 'zmienił się koszt: '
      || to_char(NEW.cost_grosz / 100.0, 'FM999990.00') || ' zł od osoby.';
  END IF;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT p.user_id, 'zmiana_warunkow_meczu', 'Zmiana w meczu', v_body, NEW.id
    FROM event_participants p
   WHERE p.event_id = NEW.id AND p.user_id IS NOT NULL AND p.user_id <> NEW.organizer_id;

  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_powiadom_o_zmianie_warunkow ON events;
CREATE TRIGGER trg_powiadom_o_zmianie_warunkow
  AFTER UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_zmianie_warunkow();


-- ─────────────────────────────────────────────────────────────────────────
-- 115_gosc_wymaga_akceptacji.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 115: Zapis gościa respektuje "akceptacja zapisów" (require_approval).
--
-- `dolacz_do_meczu_jako_goscie()` (`088`, wcześniej `082`-`087`) wstawiała
-- `pending_approval = false` na sztywno. Na meczu z włączoną akceptacją
-- zapisów gość z linku wchodził prosto do składu, podczas gdy zalogowany
-- gracz w tej samej sytuacji czeka na zgodę organizatora (`dolacz_do_meczu`,
-- `078`). To łamało obietnicę kontroli składu, którą "akceptacja zapisów"
-- daje organizatorowi — furtka bez zamka obok drzwi z zamkiem.
--
-- Naprawa mirroruje `dolacz_do_meczu` z `078`: `v_pending :=
-- coalesce(v_wymaga_akceptacji, false)`, a `v_rezerwa` liczy się TYLKO gdy
-- NIE jest pending (`czy_na_rezerwe()` i tak już filtruje `pending_approval
-- = false` przy liczeniu pojemności, więc wiersz pending nie zajmuje miejsca
-- ani w składzie, ani na rezerwie).
--
-- Sygnatura i kształt `RETURNS TABLE` zostają IDENTYCZNE — zero zmian po
-- stronie wywołania z frontendu. `pending_approval` nowo wstawionego (albo
-- znalezionego) wiersza frontend dociąga tym samym drugim zapytaniem po
-- `claim_token`, którym już dziś dociąga `is_reserve`
-- (`lib/events.ts#joinEventAsGuest`) — nie ma potrzeby poszerzać zwrotki RPC.
--
-- Organizator i tak dostaje powiadomienie o nowej prośbie: trigger
-- `powiadom_o_prosbie_o_dolaczenie` (`076`) reaguje na `NEW.pending_approval
-- IS TRUE` niezależnie od tego, czy `NEW.user_id` jest NULL (gość) czy nie —
-- `approveParticipant`/`rejectParticipant` operują po `participantId`, bez
-- gałęzi na obecność konta.

DROP FUNCTION IF EXISTS dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN);

CREATE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false
)
RETURNS TABLE (claim_token UUID, event_id UUID, already_joined BOOLEAN, has_account BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_pending boolean;
  v_wymaga_akceptacji boolean;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
  v_istniejacy_token uuid;
  v_ma_wpis boolean;
  v_ma_konto boolean;
BEGIN
  -- Walidacja imienia
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  -- Walidacja e-maila (prymitywna, bardziej szczegółową weryfikuje Supabase Auth)
  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;

  -- Czy mecz istnieje i czy nie został odwołany? Przy okazji: czy wymaga akceptacji.
  SELECT require_approval INTO v_wymaga_akceptacji FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  -- Czy ten e-mail ma konto w Bojo? Pytanie GLOBALNE (nie „czy jest w tym meczu"), bo
  -- decyduje o tym, czy ekran po zapisie zachęca do REJESTRACJI czy do LOGOWANIA.
  -- auth.users jest niedostępne dla anona — stąd SECURITY DEFINER.
  SELECT EXISTS (
    SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(v_email_clean)
  ) INTO v_ma_konto;

  -- Ten sam e-mail już ma wpis w tym meczu? ORDER BY, bo przy danych sprzed migracji
  -- `088` wybór wiersza decydował o wariancie ekranu — wiersz przejęty (z właścicielem)
  -- ma pierwszeństwo nad nieprzejętym gościem.
  SELECT ep.claim_token, true
    INTO v_istniejacy_token, v_ma_wpis
    FROM event_participants ep
   WHERE ep.event_id = p_event_id
     AND ep.guest_email IS NOT NULL
     AND lower(ep.guest_email) = lower(v_email_clean)
   ORDER BY (ep.claim_token IS NULL) DESC, ep.created_at
   LIMIT 1;

  IF v_ma_wpis THEN
    IF v_istniejacy_token IS NULL THEN
      -- Wpis ma już właściciela (konto przejęło zapis). Nie ma czego przejmować —
      -- frontend rozpozna to po pustym tokenie i pokaże ekran „zaloguj się".
      RETURN QUERY SELECT NULL::uuid, p_event_id, true, v_ma_konto;
      RETURN;
    END IF;
    -- Nieprzejęty gość z tym samym mailem — zwróć istniejący token zamiast
    -- wstawiać duplikat, oznaczając already_joined = true. Stan pending_approval
    -- tego wiersza dociąga frontend drugim zapytaniem po claim_token.
    RETURN QUERY SELECT v_istniejacy_token, p_event_id, true, v_ma_konto;
    RETURN;
  END IF;

  -- E-mail pasuje do konta, które jest już uczestnikiem tego meczu przez
  -- normalne (zalogowane) dołączenie — też nie ma czego przejmować.
  IF EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN event_participants ep ON ep.user_id = u.id AND ep.event_id = p_event_id
     WHERE lower(u.email) = lower(v_email_clean)
  ) THEN
    RETURN QUERY SELECT NULL::uuid, p_event_id, true, true;
    RETURN;
  END IF;

  -- Odśwież kolejkę rezerwowych (wygasłe oferty przepadają, miejsca przechodzą dalej)
  PERFORM sync_reserve_claim(p_event_id);

  -- Akceptacja zapisów: tak samo jak przy zalogowanym dołączeniu (`078`), wiersz
  -- oczekujący na zgodę NIE zajmuje miejsca ani w składzie, ani na rezerwie —
  -- `czy_na_rezerwe()` liczy pojemność wyłącznie z `pending_approval = false`.
  v_pending := coalesce(v_wymaga_akceptacji, false);
  v_rezerwa := CASE WHEN v_pending THEN false
                    ELSE czy_na_rezerwe(p_event_id, p_bramkarz) END;

  -- Wstaw wiersz gościa i zwróć claim_token
  -- (token generuje trigger nadaj_token_gosciowi automatycznie)
  RETURN QUERY INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    v_pending
  )
  RETURNING event_participants.claim_token, p_event_id, false, v_ma_konto;
END;
$$;

-- Zezwol anonimom na wywołanie (grant znika przy DROP FUNCTION, trzeba nadać ponownie)
GRANT EXECUTE ON FUNCTION dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN)
  TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 116_powiadomienie_o_usunieciu_meczu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 116: Powiadomienie o twardym usunięciu meczu.
--
-- `deleteEvent()` (`lib/events.ts`) to goły `DELETE FROM events`. Modal
-- potwierdzenia mówi wprost „Wszyscy uczestnicy stracą dostęp do meczu"
-- (`EventDetailClient.tsx`) — a mimo to nikt z nich nic nie dostawał. To
-- jedyne miejsce w produkcie, gdzie usunięcie danych jest całkowicie ciche.
--
-- ⚠️ PUŁAPKA ON DELETE CASCADE — PRZECZYTAJ PRZED ZMIANĄ TEGO PLIKU.
-- `notifications.event_id REFERENCES events(id) ON DELETE CASCADE` (`025`).
-- Gdyby ten trigger wstawiał powiadomienie z `event_id = OLD.id`, kaskada
-- Postgresa skasowałaby WŁASNY wiersz tego powiadomienia razem z resztą
-- danych zależnych od usuwanego meczu — insert by się powiódł, ale nic by nie
-- przetrwało, po cichu, bez błędu. Dlatego insert niżej celowo wstawia
-- `event_id = NULL`. `celPowiadomienia()` (`NotificationBell.tsx`) już dziś
-- obsługuje `eventId = null` — renderuje wiersz jako nieklikalny, zamiast
-- linkować do martwej strony 404. NIE zamieniaj `NULL` na `OLD.id`.
--
-- `BEFORE DELETE`: wiersz meczu (`sport`, `title`, `event_date`, `event_time`)
-- musi jeszcze istnieć, żeby zbudować treść powiadomienia.

CREATE OR REPLACE FUNCTION powiadom_o_usunieciu_meczu()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tytul TEXT;
BEGIN
  -- Mecz z przeszłości i tak nikogo nie zaskoczy na boisku — nie mieszamy
  -- graczowi w głowie powiadomieniem o dawno rozegranym/zapomnianym meczu.
  IF OLD.event_date < current_date THEN RETURN OLD; END IF;

  v_tytul := coalesce(OLD.title, OLD.sport);

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT p.user_id, 'mecz_usuniety', 'Mecz usunięty',
    coalesce(v_tytul, 'Mecz') || ' — ' || to_char(OLD.event_date, 'DD.MM') || ', godz. '
      || to_char(OLD.event_time, 'HH24:MI') || '. Organizator usunął ten mecz na stałe.',
    NULL::uuid -- CELOWO NULL, nie OLD.id — patrz komentarz na górze pliku (pułapka CASCADE)
    FROM event_participants p
   WHERE p.event_id = OLD.id AND p.user_id IS NOT NULL AND p.user_id <> OLD.organizer_id;

  RETURN OLD;
END; $$;

DROP TRIGGER IF EXISTS trg_powiadom_o_usunieciu_meczu ON events;
CREATE TRIGGER trg_powiadom_o_usunieciu_meczu
  BEFORE DELETE ON events
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_usunieciu_meczu();

-- ---------------------------------------------------------------------------
-- Naprawa odkryta przy ręcznym teście tej migracji na bazie testowej:
-- `powiadom_o_odrzuceniu_prosby()` (`076`) blokowała twarde usunięcie KAŻDEGO
-- meczu z choćby jedną oczekującą prośbą o dołączenie.
-- ---------------------------------------------------------------------------
-- Sekwencja przy `DELETE FROM events`: `BEFORE DELETE` na `events` (ten
-- trigger, wyżej) → wiersz meczu znika z tabeli → `ON DELETE CASCADE` kasuje
-- powiązane `event_participants` → to odpala ICH `BEFORE DELETE`, czyli też
-- `076`. W tym momencie `events` z tym `id` już nie istnieje, a `076` mimo to
-- próbowała wstawić powiadomienie z `event_id = OLD.event_id` — INSERT łamał
-- FK `notifications_event_id_fkey` i cała transakcja `DELETE FROM events`
-- wywracała się z błędem klucza obcego zamiast po prostu usunąć mecz.
-- Odtworzone ręcznie: mecz z jedną oczekującą prośbą, `DELETE FROM events`
-- kończył się `ERROR: insert or update on table "notifications" violates
-- foreign key constraint "notifications_event_id_fkey"`.
--
-- Naprawa: ten sam wzorzec osłony co w `powiadom_o_usunieciu_uczestnika()`
-- wyżej — gdy mecz już nie istnieje (kaskada), trigger milczy. O usunięciu
-- całego meczu i tak mówi powiadomienie `mecz_usuniety` wyżej.
CREATE OR REPLACE FUNCTION powiadom_o_odrzuceniu_prosby()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tytul TEXT; v_data DATE; v_godz TIME;
BEGIN
  IF OLD.pending_approval IS NOT TRUE OR OLD.user_id IS NULL THEN RETURN OLD; END IF;
  SELECT coalesce(title, sport), event_date, event_time INTO v_tytul, v_data, v_godz
    FROM events WHERE id = OLD.event_id;
  -- Mecz już nie istnieje (kaskadowe usunięcie całego meczu, patrz komentarz
  -- wyżej) — nic do odrzucenia, bo nie było decyzji organizatora, tylko
  -- usunięcie wydarzenia. INSERT z NULLami w treści i tak złamałby FK.
  IF NOT FOUND THEN RETURN OLD; END IF;
  INSERT INTO notifications (user_id, type, title, body, event_id)
  VALUES (OLD.user_id, 'prosba_odrzucona', 'Prośba o dołączenie odrzucona',
    'Organizator nie przyjął Twojej prośby o dołączenie do meczu: ' || coalesce(v_tytul,'mecz')
      || ' — ' || to_char(v_data,'DD.MM') || ', godz. ' || to_char(v_godz,'HH24:MI') || '.',
    OLD.event_id);
  RETURN OLD;
END; $$;


-- ─────────────────────────────────────────────────────────────────────────
-- 117_dopiecie_subskrypcji_push.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 117: Dopięcie subskrypcji push do aktualnego konta przy logowaniu.
--
-- BUG: subskrypcja push jest PER PRZEGLĄDARKA, nie per konto (patrz nagłówek
-- `lib/push.ts`) — jeden wiersz w `push_subscriptions` na urządzenie, kluczowany
-- `endpoint`-em. Wiersz dostaje `user_id` WYŁĄCZNIE w `wlaczPush()`, czyli po
-- kliknięciu „Włącz". Na wspólnym urządzeniu (telefon do testów, kilka kont
-- Bojo) `stanPush()` sprawdza WYŁĄCZNIE, czy przeglądarka ma jakąkolwiek
-- subskrypcję (`pushManager.getSubscription()`) — nie sprawdza, czyja. Gdy
-- konto B loguje się na telefonie, na którym konto A wcześniej włączyło push,
-- `stanPush()` od razu pokazuje „Włączone" — więc konto B nigdy nie klika
-- „Włącz" i wiersz zostaje przypisany do konta A NA ZAWSZE.
--
-- SKUTEK ZGŁOSZONY WPROST: powiadomienie push o CUDZEJ wiadomości (adresowane
-- do konta A) przyszło na telefon, na którym w danej chwili zalogowane jest
-- konto B — wyglądające jak „dostałem powiadomienie o własnej wiadomości",
-- bo to ten sam fizyczny telefon. Wyzwalacz `powiadom_o_wiadomosci_w_meczu`
-- (migracja `109`/`111`) POPRAWNIE wyklucza autora z odbiorców — problem nie
-- jest w regule powiadomień, tylko w tym, do kogo jest przypięty telefon.
--
-- FIX: RPC wołane po cichu przy KAŻDYM logowaniu (`lib/auth.tsx`), gdy
-- przeglądarka ma już subskrypcję — bez pytania o zgodę (już udzielona) i bez
-- klikania „Włącz". Musi być SECURITY DEFINER: zwykły UPSERT z klienta
-- (`push_subscriptions.upsert(..., {onConflict:'endpoint'})`, jak w
-- `wlaczPush()`) trafiłby na ten sam problem, który naprawia — polityka
-- UPDATE `USING (auth.uid() = user_id)` sprawdza WŁAŚCICIELA ISTNIEJĄCEGO
-- wiersza (konto A), nie nowego (konto B), więc RLS po cichu odrzuciłby
-- reassignment (ta sama pułapka co w AGENTS.md „RLS po cichu unieważnia
-- UPDATE" — zero błędu, zero zmiany).
--
-- Bezpieczeństwo: RPC zawsze przypisuje wiersz do `auth.uid()` wołającego —
-- nigdy do cudzego konta. Jedyny nowy wektor to przejęcie CUDZEGO `endpoint`
-- (świadome podanie nie swojego), a `endpoint` to nieprzewidywalny adres
-- wydany przez usługę push przeglądarki — porównywalny poziom zaufania co
-- dzisiejsza polityka INSERT, która i tak przyjmuje `endpoint` bez weryfikacji.
CREATE OR REPLACE FUNCTION dopnij_subskrypcje_push(
  p_endpoint TEXT, p_p256dh TEXT, p_auth TEXT, p_przegladarka TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;

  INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, przegladarka)
  VALUES (auth.uid(), p_endpoint, p_p256dh, p_auth, p_przegladarka)
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id      = excluded.user_id,
        p256dh       = excluded.p256dh,
        auth         = excluded.auth,
        przegladarka = excluded.przegladarka;
END;
$$;

GRANT EXECUTE ON FUNCTION dopnij_subskrypcje_push(TEXT, TEXT, TEXT, TEXT) TO authenticated;

COMMENT ON FUNCTION dopnij_subskrypcje_push IS
  'Przypina istniejącą subskrypcję push (per przeglądarka) do aktualnie zalogowanego konta. Wołane po cichu przy logowaniu (lib/auth.tsx) — naprawia sytuację, w której współdzielone urządzenie zostaje na zawsze przypięte do PIERWSZEGO konta, które kiedykolwiek kliknęło „Włącz" (migracja 117).';


-- ─────────────────────────────────────────────────────────────────────────
-- 118_rezerwa_czas_w_minutach.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 118: Czas na decyzję z rezerwy w minutach, nie w godzinach.
--
-- PO CO: `reserve_claim_hours` (migracja `058`) był SMALLINT liczonym w PEŁNYCH
-- godzinach, `CHECK BETWEEN 1 AND 72` — najkrótszy możliwy czas to godzina.
-- Zgłoszone wprost: wybór jest „mocno ograniczony", potrzeba więcej wartości
-- w przedziale 30 minut – 3 godziny (typowy czas reakcji na telefon), a nie
-- tylko pełne godziny w górę. Godzina jako jednostka fizycznie nie mieści
-- „30 minut" — stąd zmiana jednostki, nie tylko dołożenie opcji do listy.
--
-- PRZENUMEROWANIE: kolumna zmienia NAZWĘ i JEDNOSTKĘ w jednej migracji,
-- zamiast dokładać drugą kolumnę obok — dwie kolumny o tym samym znaczeniu
-- (`reserve_claim_hours` i `reserve_claim_minutes`) to gwarantowany rozjazd,
-- który ktoś prędzej czy później przeczyta z niewłaściwej. Istniejące wartości
-- (pełne godziny) mnożymy razy 60 — zero zmiany faktycznego czasu dla już
-- ustawionych meczów.
--
-- DA SIĘ PUŚCIĆ DRUGI RAZ — i to nie jest higiena na zapas. Pierwsza wersja
-- tej migracji zaczynała się gołym `ALTER TABLE … RENAME COLUMN`, więc
-- każde kolejne uruchomienie wywracało się na pierwszej linijce i NIE dochodziło
-- do reszty. Kosztowało to prawdziwą bazę w stanie połowicznym: ktoś puszcza
-- seed, dostaje „column reserve_claim_minutes does not exist", puszcza z ręki
-- SAMĄ zmianę nazwy żeby się odblokować — i zostaje z kolumną o nowej nazwie,
-- ale ze STARYM ograniczeniem `CHECK 1..72`, starą wartością domyślną `3`
-- i wartościami nadal w godzinach. Następny błąd brzmi już
-- „violates check constraint events_reserve_claim_hours_check".
--
-- Stąd każdy krok niżej jest warunkowy, a całość rozpoznaje trzy stany:
-- przed migracją, po połowicznej migracji i po pełnej.
DO $mig118$
DECLARE
  -- Stan sprzed migracji: kolumna nazywa się jeszcze po staremu.
  stara_kolumna boolean := EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'events'
       AND column_name = 'reserve_claim_hours');
  -- Ograniczenie z `058` PRZEŻYWA zmianę nazwy kolumny — Postgres zmienia
  -- nazwę kolumny, nie nazwę ograniczenia. Dlatego jego obecność jest
  -- jedynym pewnym znakiem, że w kolumnie siedzą jeszcze GODZINY: dopóki
  -- `CHECK 1..72` wisi na tabeli, nic większego niż 72 nie miało prawa wejść.
  stary_check boolean := EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.events'::regclass
       AND conname = 'events_reserve_claim_hours_check');
  przeliczone integer := 0;
BEGIN
  IF stara_kolumna THEN
    ALTER TABLE events RENAME COLUMN reserve_claim_hours TO reserve_claim_minutes;
  END IF;

  -- Stare ograniczenie musi zniknąć PRZED przeliczeniem: 3 godziny to 180
  -- minut, a 180 nie mieści się w `1..72`.
  ALTER TABLE events DROP CONSTRAINT IF EXISTS events_reserve_claim_hours_check;

  -- Mnożenie razy 60 wykonuje się DOKŁADNIE RAZ — drugie zamieniłoby trzy
  -- godziny w sto osiemdziesiąt.
  IF stara_kolumna OR stary_check THEN
    UPDATE events SET reserve_claim_minutes = reserve_claim_minutes * 60;
    GET DIAGNOSTICS przeliczone = ROW_COUNT;
  END IF;

  RAISE NOTICE 'Migracja 118: przeliczono % wierszy z godzin na minuty.', przeliczone;
END
$mig118$;

ALTER TABLE events DROP CONSTRAINT IF EXISTS events_reserve_claim_minutes_check;
ALTER TABLE events ADD CONSTRAINT events_reserve_claim_minutes_check
  CHECK (reserve_claim_minutes BETWEEN 15 AND 4320);  -- 15 min .. 72 h (górna granica bez zmian)
ALTER TABLE events ALTER COLUMN reserve_claim_minutes SET DEFAULT 180;  -- było DEFAULT 3 (godziny)

COMMENT ON COLUMN events.reserve_claim_minutes IS
  'Ile minut ma rezerwowy na przyjęcie zwolnionego miejsca, zanim przejdzie do kolejnej osoby (sync_reserve_claim). Do migracji 118 kolumna nazywała się reserve_claim_hours i liczyła pełne godziny — istniejące wartości przemnożone razy 60 przy przenumerowaniu.';

-- ---------------------------------------------------------------------------
-- sync_reserve_claim: ciało skopiowane z migracji `110` (ostatnia definicja) —
-- zmienione WYŁĄCZNIE odczyt kolumny (`v_hours`→`v_minutes`), budowa interwału
-- (`' hours'`→`' minutes'`) i tekst powiadomienia (dostaje czytelny format,
-- nie gołą liczbę minut przy krótkich oknach — „Masz 30 min." zamiast
-- mylącego „Masz 0 godz.").
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_minutes smallint; v_started boolean; v_title text; v_sport text;
  v_gk_enabled boolean;
  v_czas text;
  v_next_id uuid; v_next_user uuid;
BEGIN
  SELECT reserve_claim_minutes, goalkeepers_enabled,
         (event_date + event_time)::timestamp <= now() OR status = 'cancelled',
         coalesce(title, sport), sport
    INTO v_minutes, v_gk_enabled, v_started, v_title, v_sport
    FROM events WHERE id = p_event_id;

  IF v_minutes IS NULL OR v_started THEN RETURN; END IF;

  v_czas := CASE
    WHEN v_minutes < 60 THEN v_minutes || ' min.'
    WHEN v_minutes % 60 = 0 THEN (v_minutes / 60) || ' godz.'
    ELSE (v_minutes / 60) || ' godz. ' || (v_minutes % 60) || ' min.'
  END;

  -- Wygasłe oferty przepadają — dopiero potem cokolwiek liczymy.
  UPDATE event_participants
     SET claim_passed = true, claim_offered_at = NULL
   WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL
     AND claim_offered_at + (v_minutes || ' minutes')::interval <= now();

  -- Zawodnicy z pola
  IF NOT czy_na_rezerwe(p_event_id, false) THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = false
     ORDER BY zapisano_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', 'Zwolniło się miejsce!',
        'Masz ' || v_czas || ' na potwierdzenie udziału w „' || v_title || '" (' || v_sport || ').', p_event_id);
    END IF;
  END IF;

  -- Bramkarze — osobna kolejka. Pytanie zadajemy PONOWNIE, bo powyższa oferta
  -- mogła właśnie zająć ostatnie miejsce ze wspólnej puli (tryb `077`).
  IF v_gk_enabled AND NOT czy_na_rezerwe(p_event_id, true) THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = true
     ORDER BY zapisano_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', 'Zwolniło się miejsce!',
        'Masz ' || v_czas || ' na potwierdzenie udziału (jako bramkarz) w „' || v_title || '" (' || v_sport || ').', p_event_id);
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 119_id_powiadomienia_w_push.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 119: Identyfikator powiadomienia w payloadzie push.
--
-- PO CO: kliknięcie w powiadomienie push na telefonie nie oznaczało tej samej
-- pozycji jako przeczytanej w dzwonku aplikacji (zgłoszone wprost) — dzwonek
-- oznacza wszystko na raz WYŁĄCZNIE przy otwarciu panelu w aplikacji
-- (`NotificationBell.tsx`), a push to zupełnie inna ścieżka, o której dzwonek
-- nic nie wie.
--
-- Service worker (`public/sw.js`) nie ma dostępu do sesji Supabase — nie może
-- sam wykonać `UPDATE notifications SET read_at = now()`. Zamiast tego
-- dokleja identyfikator do adresu, na który nawiguje po kliknięciu
-- (`?przeczytaj=<id>`), a `NotificationBell.tsx` po stronie klienta czyta ten
-- parametr i woła zwykłe `markRead([id])`. Warunek: identyfikator musi w ogóle
-- dojechać do przeglądarki — stąd ta migracja.
--
-- Ciało funkcji skopiowane z `109` (ostatnia definicja) — zmieniona WYŁĄCZNIE
-- jedna linia `jsonb_build_object`, dokładająca `'id', NEW.id`.
CREATE OR REPLACE FUNCTION wyslij_push_po_powiadomieniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
BEGIN
  -- Ustawienia sprawdzamy PIERWSZE: to najtańszy sposób na niewysłanie.
  IF EXISTS (
    SELECT 1 FROM profiles p
     WHERE p.id = NEW.user_id AND NEW.type = ANY(p.push_wylaczone)
  ) THEN
    RETURN NEW;
  END IF;

  SELECT wartosc INTO v_url    FROM konfiguracja_push WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_push WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-bojo-sekret', v_sekret
    ),
    body    := jsonb_build_object(
      'id',       NEW.id,
      'user_id',  NEW.user_id,
      'tytul',    NEW.title,
      'tresc',    NEW.body,
      'typ',      NEW.type,
      'event_id', NEW.event_id,
      'group_id', NEW.group_id
    )
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Kanał dodatkowy nie może wywrócić zapisu powiadomienia w aplikacji.
  RETURN NEW;
END;
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 120_rozmowa_i_blik_tylko_dla_swoich.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 120: Rozmowa meczu i numer BLIK przestają być czytelne dla całego internetu.
--
-- KONTEKST. Klucz `anon` siedzi w paczce JavaScriptu — musi, bo przeglądarka
-- rozmawia z Supabase bezpośrednio (patrz „Architektura w skrócie" w AGENTS.md).
-- Jedyną granicą jest więc RLS, a `event_comments` miało od `026` politykę
-- SELECT `USING (deleted_at IS NULL)`: BEZ WARUNKU NA OSOBĘ. Każdy, także
-- niezalogowany, mógł jednym zapytaniem do REST-a pobrać treść rozmów
-- WSZYSTKICH meczów w bazie — łącznie z prywatnymi. Interfejs pokazuje
-- zakładkę Rozmowa wyłącznie uczestnikom, organizatorowi i członkom ekipy
-- meczu (`mozeWidziecRozmowe` w EventDetailClient), ale to bramka w UI,
-- nie w bazie.
--
-- Tablica ekipy (`group_posts`, migracja `093`) była domknięta od pierwszego
-- dnia — ta migracja robi rozmowie meczu dokładnie to samo, tym samym
-- wzorcem: funkcja SECURITY DEFINER w warunku polityki.
--
-- DRUGA POŁOWA: NUMER BLIK. `events.blik_phone` to prywatny numer telefonu
-- organizatora. `canSeeBlikPhone()` (lib/payments.ts) chowa go w interfejsie
-- do godziny przed meczem, ale RLS na `events` jest WIERSZOWE, a polityka
-- SELECT na tej tabeli to `USING (true)` — czyli numer leciał w każdej
-- odpowiedzi `select('*')` do kogokolwiek, kto o mecz zapytał. Postgres nie
-- filtruje kolumn politykami, a odebranie uprawnienia do samej kolumny
-- (`REVOKE SELECT (blik_phone)`) wywróciłoby wszystkie `select('*')` w kodzie.
-- Dlatego numer przenosi się do OSOBNEJ TABELI z własną polityką — wiersz
-- widzi ten, kto ma coś do zapłacenia albo komu płacą.
--
-- KOLEJNOŚĆ WDROŻENIA (ważna, bo migracje puszcza się ręcznie):
--   1. ta migracja (`120`) — tworzy tabelę i kopiuje numery, `events.blik_phone`
--      zostaje nietknięte, więc STARY frontend działa dalej bez zmian,
--   2. deploy tego PR-a — frontend czyta i zapisuje już `event_blik`,
--   3. migracja `121` — dopiero ona kasuje kolumnę i zamyka wyciek.
-- Odwrócenie kroków 2 i 3 zostawia numer w świecie albo wywraca zapis meczu.

-- ---------------------------------------------------------------------------
-- 1. Kto widzi rozmowę meczu
-- ---------------------------------------------------------------------------
-- Lustro `mozeWidziecRozmowe` z EventDetailClient.tsx: uczestnik (każdy wpis
-- w `event_participants`, także oczekujący na akceptację i obserwujący — tak
-- samo jak w interfejsie), organizator oraz — gdy mecz jest przypięty do
-- ekipy — każdy jej członek. SECURITY DEFINER, bo funkcja czyta `events`
-- i `group_members` w imieniu polityki, a nie pytającego.
CREATE OR REPLACE FUNCTION czy_widzi_rozmowe_meczu(p_event_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM events e
     WHERE e.id = p_event_id
       AND (
         e.organizer_id = auth.uid()
         OR EXISTS (SELECT 1 FROM event_participants ep
                     WHERE ep.event_id = e.id AND ep.user_id = auth.uid())
         OR (e.group_id IS NOT NULL AND EXISTS (
               SELECT 1 FROM group_members gm
                WHERE gm.group_id = e.group_id AND gm.user_id = auth.uid()))
       )
  );
$$;

GRANT EXECUTE ON FUNCTION czy_widzi_rozmowe_meczu(UUID) TO anon, authenticated;

-- UWAGA na pułapkę z migracji `100`: polityka SELECT rządzi też widocznością
-- wiersza PO zmianie, a kasowanie wiadomości jest miękkie (UPDATE ustawiający
-- `deleted_at`). Dlatego „swoje widzę zawsze" stoi jako osobny człon OR, poza
-- warunkiem widoczności rozmowy — inaczej autor, który zdążył wypisać się
-- z meczu, dostałby przy kasowaniu własnej wiadomości wyjątek
-- „new row violates row-level security policy".
DROP POLICY IF EXISTS "comments_select" ON event_comments;
CREATE POLICY "comments_select" ON event_comments FOR SELECT
  USING (
    (czy_widzi_rozmowe_meczu(event_id) AND deleted_at IS NULL)
    OR auth.uid() = user_id
  );

-- Pisać też tylko swoi. Dotąd wystarczyło być zalogowanym i znać `event_id`,
-- żeby dopisać się do rozmowy dowolnego meczu w bazie.
DROP POLICY IF EXISTS "comments_insert" ON event_comments;
CREATE POLICY "comments_insert" ON event_comments FOR INSERT
  WITH CHECK (auth.uid() = user_id AND czy_widzi_rozmowe_meczu(event_id));

-- ---------------------------------------------------------------------------
-- 2. Numer BLIK w osobnej tabeli
-- ---------------------------------------------------------------------------
-- Jeden wiersz na mecz (PK = FK), więc PostgREST widzi relację jeden-do-jeden
-- i `select('*, event_blik(blik_phone)')` oddaje obiekt albo `null` — bez
-- numeru dla tych, których nie przepuści polityka niżej.
CREATE TABLE IF NOT EXISTS event_blik (
  event_id   UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
  blik_phone TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE event_blik ENABLE ROW LEVEL SECURITY;

-- Uprawnienia WPROST, nie z domyślnych. `anon` MUSI mieć SELECT, choć nigdy
-- nie zobaczy ani jednego wiersza: strona meczu dociąga numer osadzeniem
-- (`select('*, event_blik(blik_phone)')`) i renderuje się także wylogowanemu.
-- Bez tego grantu PostgREST oddaje mu „permission denied" i pada CAŁA strona
-- meczu, zamiast po prostu nie pokazać numeru. Wiersze i tak odsiewa polityka.
GRANT SELECT ON event_blik TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON event_blik TO authenticated;

-- Widzą: organizator, delegaci (`089`) i KAŻDY, kto ma wpis w składzie —
-- rezerwowi i oczekujący na akceptację też, bo płacą tym samym numerem, gdy
-- wejdą. Reguła „dopiero godzinę przed meczem" (`canSeeBlikPhone`) zostaje
-- ŚWIADOMIE w interfejsie: to wygoda, nie ochrona przed uczestnikiem tego
-- samego meczu, a przeniesienie jej tutaj wymagałoby trzymania progu
-- `BLIK_PHONE_REVEAL_MINUTES` w dwóch miejscach naraz.
DROP POLICY IF EXISTS "event_blik_select" ON event_blik;
CREATE POLICY "event_blik_select" ON event_blik FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    OR can_manage_payments(event_id)
    OR can_edit_event(event_id)
    OR EXISTS (SELECT 1 FROM event_participants ep
                WHERE ep.event_id = event_blik.event_id AND ep.user_id = auth.uid())
  );

-- Zapisuje organizator albo delegat od płatności/edycji — ta sama trójka co
-- przy `events`, bez uczestników.
DROP POLICY IF EXISTS "event_blik_write" ON event_blik;
CREATE POLICY "event_blik_write" ON event_blik FOR ALL
  USING (
    EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    OR can_manage_payments(event_id)
    OR can_edit_event(event_id)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM events e WHERE e.id = event_id AND e.organizer_id = auth.uid())
    OR can_manage_payments(event_id)
    OR can_edit_event(event_id)
  );

-- Przeniesienie tego, co już jest w bazie. Idempotentne — migrację można
-- puścić drugi raz bez szkody.
INSERT INTO event_blik (event_id, blik_phone)
SELECT id, blik_phone FROM events
 WHERE blik_phone IS NOT NULL AND btrim(blik_phone) <> ''
ON CONFLICT (event_id) DO UPDATE SET blik_phone = EXCLUDED.blik_phone,
                                     updated_at = now();

-- ---------------------------------------------------------------------------
-- 3. RPC delegata pisze do nowej tabeli
-- ---------------------------------------------------------------------------
-- `event_set_payment_settings` z `090` ustawiała `events.blik_phone`. Po
-- migracji `121` tamtej kolumny nie będzie, więc funkcja zmienia adres zapisu
-- już teraz — działa poprawnie zarówno przed `121`, jak i po niej.
CREATE OR REPLACE FUNCTION event_set_payment_settings(
  p_event_id UUID,
  p_accepted_payment_methods TEXT[],
  p_blik_phone TEXT
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT can_manage_payments(p_event_id) THEN
    RAISE EXCEPTION 'Brak uprawnień do zmiany ustawień płatności tego wydarzenia';
  END IF;

  UPDATE events
     SET accepted_payment_methods = p_accepted_payment_methods
   WHERE id = p_event_id;

  IF p_blik_phone IS NULL OR btrim(p_blik_phone) = '' THEN
    DELETE FROM event_blik WHERE event_id = p_event_id;
  ELSE
    INSERT INTO event_blik (event_id, blik_phone)
    VALUES (p_event_id, btrim(p_blik_phone))
    ON CONFLICT (event_id) DO UPDATE SET blik_phone = EXCLUDED.blik_phone,
                                         updated_at = now();
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION event_set_payment_settings(UUID, TEXT[], TEXT) TO authenticated;

COMMENT ON TABLE event_blik IS
  'Numer BLIK organizatora — osobno od `events`, bo RLS w Postgresie jest wierszowe, a `events` czyta każdy.';


-- ─────────────────────────────────────────────────────────────────────────
-- 121_koniec_blik_phone_w_events.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 121: Kasuje `events.blik_phone` — to ta migracja faktycznie zamyka wyciek.
--
-- URUCHOM DOPIERO PO WDROŻENIU FRONTENDU z tego samego PR-a. Kolejność
-- i uzasadnienie: patrz nagłówek migracji `120`. Skrótowo:
--   `120` → deploy → `121`.
--
-- Do tego momentu numer siedzi w DWÓCH miejscach: w `event_blik` (z polityką)
-- i w starej kolumnie `events.blik_phone`, którą czyta każdy — bo `events` ma
-- politykę SELECT `USING (true)`. Kopia w `event_blik` powstała w `120`,
-- frontend po deployu pisze i czyta wyłącznie ją, więc tutaj zostaje sama
-- czynność kasowania.
--
-- Po `121` `select('*')` na `events` przestaje zwracać `blik_phone`. Nic
-- w kodzie o tę kolumnę nie pyta: `toEvent()` czyta `event_blik`, a jedyny
-- zapis spoza klienta — `event_set_payment_settings()` — przeadresowała
-- migracja `120`.

-- Zabezpieczenie przed puszczeniem tego za wcześnie: gdyby w `events` siedział
-- numer, którego nie ma w `event_blik` (np. ktoś zapisał go starym frontendem
-- między `120` a deployem), dokładamy go, zamiast skasować razem z kolumną.
INSERT INTO event_blik (event_id, blik_phone)
SELECT id, blik_phone FROM events
 WHERE blik_phone IS NOT NULL AND btrim(blik_phone) <> ''
ON CONFLICT (event_id) DO NOTHING;

ALTER TABLE events DROP COLUMN IF EXISTS blik_phone;


-- ─────────────────────────────────────────────────────────────────────────
-- 122_odswiezenie_powiadomienia_o_wiadomosci.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 122: Odświeżenie powiadomienia o wiadomości w oknie ciszy.
--
-- PO CO: zgłoszone wprost — w panelu „Wiadomości" dzwonka (`NotificationBell.tsx`)
-- nie pojawiała się najnowsza wiadomość, mimo że osobny panel „Nieprzeczytane
-- rozmowy" (`PanelRozmow.tsx`, czyta wprost z `event_comments`/`group_posts`,
-- bez throttlingu) pokazywał ją poprawnie i z nowszą godziną.
--
-- Powód: `111` wstawia najwyżej jedno powiadomienie na odbiorcę na rozmowę
-- na godzinę (`NOT EXISTS (... created_at > now() - interval '60 minutes')`)
-- — to CELOWA ochrona przed spamem (rozmowa przed meczem potrafi mieć
-- trzydzieści wiadomości w kwadrans, jedno powiadomienie na godzinę
-- wystarcza jako sygnał). Problem: przy DRUGIEJ i KOLEJNYCH wiadomościach
-- w tej samej godzinie warunek po prostu pomijał wstawienie — istniejący
-- wiersz zostawał z treścią PIERWSZEJ wiadomości z tej godziny, a treść
-- kolejnych ginęła bez śladu, nawet w samej bazie.
--
-- NAPRAWA: zamiast pomijać wstawienie, ISTNIEJĄCY wiersz (ten sam odbiorca,
-- ta sama rozmowa, sprzed mniej niż godziny) dostaje treść NAJNOWSZEJ
-- wiadomości, świeży `created_at` i wraca do stanu nieprzeczytanego. Limit
-- (najwyżej jedno powiadomienie na godzinę) zostaje nietknięty — zmienia się
-- wyłącznie to, że TO JEDNO powiadomienie zawsze pokazuje ostatnią wiadomość,
-- nie zamrożoną pierwszą.
--
-- Push nie dubluje się: `trg_wyslij_push` (102) łapie wyłącznie INSERT, więc
-- UPDATE poniżej nie wysyła nowego powiadomienia na telefon — dokładnie to
-- samo ograniczenie co dotąd, celowo zachowane. `NotificationBell.tsx` w tym
-- samym PR dostaje osobną subskrypcję na UPDATE, żeby odświeżony wiersz
-- pokazał się na żywo, bez przeładowania panelu.

CREATE OR REPLACE FUNCTION powiadom_o_wiadomosci_w_meczu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tytul TEXT;
  v_tresc TEXT;
BEGIN
  SELECT title INTO v_tytul FROM events WHERE id = NEW.event_id;

  -- 140 znaków: tyle mniej więcej mieści się w powiadomieniu na telefonie,
  -- zanim system i tak utnie resztę. Ucinamy sami, żeby dołożyć wielokropek —
  -- inaczej wiadomość kończy się w pół słowa i wygląda jak błąd.
  v_tresc := NEW.user_name || ': ' ||
    CASE WHEN length(NEW.body) > 140 THEN left(NEW.body, 140) || '…' ELSE NEW.body END;

  -- Odbiorcy, którzy już mają powiadomienie o tej rozmowie sprzed mniej niż
  -- godziny: podmieniamy treść na najnowszą i cofamy do nieprzeczytanego,
  -- zamiast dokładać drugi wiersz.
  UPDATE notifications n
     SET body = v_tresc,
         created_at = now(),
         read_at = NULL
    FROM event_participants ep
   WHERE ep.event_id = NEW.event_id
     AND ep.user_id IS NOT NULL
     AND ep.user_id <> NEW.user_id
     AND ep.pending_approval = false
     AND n.user_id = ep.user_id
     AND n.event_id = NEW.event_id
     AND n.type = 'wiadomosc_w_meczu'
     AND n.created_at > now() - interval '60 minutes';

  -- Reszta — nikt jeszcze nie dostał powiadomienia o tej rozmowie w tej
  -- godzinie — dostaje nowy wiersz. UPDATE wyżej już nadpisał `created_at`
  -- na `now()` u objętych odbiorców, więc `NOT EXISTS` poniżej ich pomija
  -- (widzi świeży wiersz) i trafia tylko do tych bez żadnego powiadomienia.
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT ep.user_id,
         'wiadomosc_w_meczu',
         coalesce(v_tytul, 'Rozmowa meczu'),
         v_tresc,
         NEW.event_id
    FROM event_participants ep
   WHERE ep.event_id = NEW.event_id
     AND ep.user_id IS NOT NULL
     AND ep.user_id <> NEW.user_id
     AND ep.pending_approval = false
     AND NOT EXISTS (
       SELECT 1 FROM notifications n
        WHERE n.user_id = ep.user_id
          AND n.event_id = NEW.event_id
          AND n.type = 'wiadomosc_w_meczu'
          AND n.created_at > now() - interval '60 minutes'
     );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION powiadom_o_wiadomosci_w_grupie()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_nazwa TEXT;
  v_tresc TEXT;
BEGIN
  IF NEW.pinned_at IS NOT NULL THEN
    RETURN NEW;   -- ogłoszenie ma własne powiadomienie (093)
  END IF;

  SELECT name INTO v_nazwa FROM groups WHERE id = NEW.group_id;

  v_tresc := NEW.user_name || ': ' ||
    CASE WHEN length(NEW.body) > 140 THEN left(NEW.body, 140) || '…' ELSE NEW.body END;

  UPDATE notifications n
     SET body = v_tresc,
         created_at = now(),
         read_at = NULL
    FROM group_members gm
   WHERE gm.group_id = NEW.group_id
     AND gm.user_id <> NEW.user_id
     AND n.user_id = gm.user_id
     AND n.group_id = NEW.group_id
     AND n.type = 'wiadomosc_w_grupie'
     AND n.created_at > now() - interval '60 minutes';

  INSERT INTO notifications (user_id, type, title, body, group_id)
  SELECT gm.user_id,
         'wiadomosc_w_grupie',
         coalesce(v_nazwa, 'Twoja ekipa'),
         v_tresc,
         NEW.group_id
    FROM group_members gm
   WHERE gm.group_id = NEW.group_id
     AND gm.user_id <> NEW.user_id
     AND NOT EXISTS (
       SELECT 1 FROM notifications n
        WHERE n.user_id = gm.user_id
          AND n.group_id = NEW.group_id
          AND n.type = 'wiadomosc_w_grupie'
          AND n.created_at > now() - interval '60 minutes'
     );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 123_potwierdzenia_obiektu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 123_potwierdzenia_obiektu.sql
--
-- Faza 3 SEO/GEO (BACKLOG.md §7a) — mikro-ankiety UGC: "czy to boisko jest
-- oświetlone?", "jaka tu jest nawierzchnia?". Google traktuje ciągłą zmianę
-- treści przez użytkowników jako sygnał świeżości; dla graczy to po prostu
-- fakt o obiekcie potwierdzony przez kogoś, kto tam realnie był.
--
-- OSOBNA TABELA od `zgloszenia_bledow` (migracja 099) — to inny mechanizm
-- z innym odbiorcą. `zgloszenia_bledow` jest widoczne WYŁĄCZNIE dla admina
-- i trafia do moderacji ("coś tu się nie zgadza, sprawdźcie"); to poniżej
-- jest publiczny, zagregowany głos ("potwierdzam: tak") bez moderacji —
-- świadomie NIC nie nadpisuje w `fields` (kolumny `lit`/`surface` z OSM
-- zostają nietknięte, patrz otwarty punkt "Zgłaszanie błędów: w aplikacji
-- i w danych obiektu" w BACKLOG.md o tym, czy/kiedy przejść na override).
--
-- Kształt bliźniaczy do `field_comments` (migracja 063): ten sam wzorzec
-- RLS (publiczny odczyt, zapis wyłącznie we własnym imieniu), bo to ta sama
-- klasa danych — publiczna, przypisana do zalogowanego autora, bez PII.

CREATE TABLE IF NOT EXISTS potwierdzenia_obiektu (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id    uuid NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,

  -- Dwa fakty na start — dokładnie te z wklejonego przez użytkownika planu
  -- SEO/GEO. Kolejny fakt = kolejna dozwolona wartość `wartosc`, nie nowa
  -- kolumna ani nowa tabela.
  fakt        TEXT NOT NULL CHECK (fakt IN ('oswietlenie', 'nawierzchnia')),

  -- Zestaw wartości zależny od `fakt`. Nawierzchnia używa DOKŁADNIE tych
  -- samych sześciu kluczy co SURFACE_MAP w scraper/import_osm_pbf.py i
  -- SURFACE_LABELS w frontend/src/lib/labels.ts — inaczej głos użytkownika
  -- i dane z OSM pokazywałyby się pod różnymi etykietami tej samej rzeczy.
  wartosc     TEXT NOT NULL,
  CONSTRAINT potwierdzenia_obiektu_wartosc_check CHECK (
    (fakt = 'oswietlenie' AND wartosc IN ('tak', 'nie'))
    OR (fakt = 'nawierzchnia' AND wartosc IN ('grass', 'artificial', 'hardcourt', 'concrete', 'clay', 'sand'))
  ),

  utworzono   TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Jeden głos na fakt na obiekt na osobę. `ON CONFLICT` w zapisie (patrz
  -- lib/potwierdzeniaObiektu.ts) pozwala zmienić zdanie, nie zagłosować
  -- dwa razy pod dwoma wpisami.
  UNIQUE (field_id, user_id, fakt)
);

CREATE INDEX IF NOT EXISTS idx_potwierdzenia_obiektu_field
  ON potwierdzenia_obiektu (field_id);

ALTER TABLE potwierdzenia_obiektu ENABLE ROW LEVEL SECURITY;

-- Czyta każdy, także niezalogowany — strona boiska jest publiczna, a "kto
-- potwierdził oświetlenie" nie jest informacją wrażliwą (ten sam poziom
-- jawności co autor komentarza pod obiektem, field_comments).
DROP POLICY IF EXISTS "potwierdzenia_obiektu_select" ON potwierdzenia_obiektu;
CREATE POLICY "potwierdzenia_obiektu_select" ON potwierdzenia_obiektu FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "potwierdzenia_obiektu_insert" ON potwierdzenia_obiektu;
CREATE POLICY "potwierdzenia_obiektu_insert" ON potwierdzenia_obiektu FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Zmiana zdania nadpisuje własny głos zamiast dokładać kolejny.
DROP POLICY IF EXISTS "potwierdzenia_obiektu_update" ON potwierdzenia_obiektu;
CREATE POLICY "potwierdzenia_obiektu_update" ON potwierdzenia_obiektu FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);


-- ─────────────────────────────────────────────────────────────────────────
-- 124_lista_rezerwowa_opcjonalna.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 124: Lista rezerwowa staje się WYBOREM organizatora, nie stałą regułą.
--
-- PO CO. Kreator mówił pod licznikiem miejsc: „Kolejni chętni trafią na listę
-- rezerwową." — zdanie o zachowaniu, którego nie dało się zmienić. Zaraz pod
-- spodem stało jeszcze ustawienie „Czas na decyzję z rezerwy", czyli reguła
-- rozdawania zwolnionych miejsc. Organizator, który rezerwy nie chce (mecz na
-- zamkniętą ekipę, hala opłacona z góry, ustalona dwunastka), musiał ją mimo
-- wszystko mieć i tłumaczyć ludziom, dlaczego zapisali się „na listę".
--
-- Od tej migracji rezerwa jest przełącznikiem. DEFAULT TRUE, bo dla wszystkich
-- istniejących meczów zachowanie ma zostać dokładnie takie, jakie było —
-- migracja niczego nikomu nie wyłącza.
--
-- CO ZNACZY „WYŁĄCZONA". Przy komplecie nikt nie ląduje na rezerwie: mecz jest
-- po prostu zamknięty, a organizator, który chce więcej ludzi, podnosi liczbę
-- miejsc. Istniejące wpisy `is_reserve = true` NIE są kasowane — wyłączenie
-- rezerwy na meczu, który już ma kolejkę, nie może po cichu usunąć ludziom
-- ich miejsca w niej. Kolejka zostaje widoczna, tylko nikt nowy do niej nie
-- wejdzie.
--
-- Kolumna `reserve_claim_minutes` zostaje bez zmian: przy wyłączonej rezerwie
-- po prostu nie ma czego rozdawać, a przy ponownym włączeniu wraca wcześniej
-- ustawiona wartość zamiast domyślnej.

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS reserve_enabled BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN events.reserve_enabled IS
  'Czy przy komplecie chętni trafiają na listę rezerwową (migracja 124). false = mecz przy komplecie jest zamknięty. Istniejące wpisy is_reserve zostają — wyłączenie nie kasuje kolejki, która już powstała.';

-- ---------------------------------------------------------------------------
-- Bramka po stronie BAZY, nie interfejsu
-- ---------------------------------------------------------------------------
-- Bojo nie ma własnego backendu, a klucz `anon` siedzi jawnie w paczce JS —
-- schowanie przycisku w kreatorze nie jest żadną regułą. Reguła musi stać tu.
--
-- WYZWALACZ, a nie poprawka w `dolacz_do_meczu()`. Na rezerwę wchodzi się
-- kilkoma drogami: `dolacz_do_meczu()` (078, nadpisywane w 087 i 088),
-- akceptacja prośby, dopisanie gościa bez konta, przeniesienie przez
-- organizatora. Przepisywanie każdej z nich znaczyłoby cztery miejsca, w
-- których ta sama reguła może się rozjechać; wyzwalacz na tabeli łapie
-- wszystkie, także te dopisane w przyszłości.
--
-- Obejmuje INSERT i UPDATE: organizator nie powinien móc przenieść kogoś na
-- rezerwę meczu, który rezerwy nie prowadzi. Wpisy, które JUŻ są rezerwowe,
-- nie są ruszane — wyzwalacz patrzy wyłącznie na wiersze, które rezerwowe
-- SIĘ STAJĄ.
--
-- WYJĄTEK NA `rsvp = 'maybe'` NIE JEST DROBIAZGIEM. Obserwujący („Obserwuj"
-- na stronie meczu) siedzi w bazie z `is_reserve = true` — to sztuczka, żeby
-- nie zajmował miejsca w składzie, a nie deklaracja gry. Bez tego wyjątku
-- wyłączenie listy rezerwowej wyłączałoby przy okazji OBSERWOWANIE, czyli
-- funkcję, która z rezerwą nie ma nic wspólnego i istnieje właśnie po to,
-- żeby chcieć śledzić mecz bez blokowania komuś miejsca.

CREATE OR REPLACE FUNCTION pilnuj_wylaczonej_rezerwy()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM events WHERE id = NEW.event_id AND reserve_enabled
  ) THEN
    RAISE EXCEPTION 'Ten mecz nie prowadzi listy rezerwowej — przy komplecie zapisy są zamknięte.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pilnuj_wylaczonej_rezerwy ON event_participants;
CREATE TRIGGER trg_pilnuj_wylaczonej_rezerwy
  BEFORE INSERT OR UPDATE OF is_reserve ON event_participants
  FOR EACH ROW
  WHEN (NEW.is_reserve AND NEW.rsvp <> 'maybe')
  EXECUTE FUNCTION pilnuj_wylaczonej_rezerwy();

COMMENT ON FUNCTION pilnuj_wylaczonej_rezerwy() IS
  'Nie wpuszcza nikogo na listę rezerwową meczu z reserve_enabled = false (migracja 124). Wyzwalacz zamiast poprawki w dolacz_do_meczu(), bo na rezerwę wchodzi się kilkoma drogami.';


-- ─────────────────────────────────────────────────────────────────────────
-- 125_rozmowy_prywatne.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 125: Rozmowy prywatne między graczami (1-na-1) wraz z blokowaniem
--      i zgłaszaniem.
--
-- PO CO. Jedynym pisemnym kanałem w Bojo były dotąd rozmowy POD meczem
-- (`event_comments`, 026) i tablica ekipy (`group_posts`, 093) — obie grupowe
-- i obie zawieszone na czymś większym. Prywatne „Kuba, grasz w czwartek?"
-- albo „daj znać, jak zwolni się miejsce" szło na Messengera — do ludzi,
-- których gracz zna często TYLKO z boiska i nie ma do nich numeru.
--
-- BLOKOWANIE I ZGŁASZANIE SĄ CZĘŚCIĄ TEJ SAMEJ MIGRACJI, nie osobnym etapem.
-- Otwarty kanał do dowolnej osoby bez wyjścia awaryjnego to nie jest wersja
-- „pierwsza, uproszczona" — to jest wersja, której nie wolno wypuścić.
-- Aplikacja, w której organizator podaje numer telefonu do BLIKA, nie może
-- dawać obcemu możliwości pisania bez możliwości ucięcia tego jednym
-- kliknięciem.
--
-- KSZTAŁT WIADOMOŚCI. Bliźniaczy do `event_comments`/`group_posts`: płaska
-- lista (odpowiedzią jest nowa wiadomość), długość 1..1000, miękkie kasowanie
-- (`deleted_at`), nazwa nadawcy zapisana na sztywno przy wpisie. Czwarta kopia
-- tego samego kształtu jest celowa — patrz uzasadnienie w `063`.
--
-- JEDNA ROZMOWA = JEDNA PARA. Para jest KANONICZNA: `low_user_id < high_user_id`
-- (pilnuje CHECK). Rozmowa A↔B to zawsze dokładnie jeden wiersz, niezależnie
-- od tego, kto pisze pierwszy — bez tego porządku trzeba by pilnować dwóch
-- permutacji przy każdym zapisie i każdym odczycie, a pomyłka oznacza dwie
-- równoległe rozmowy tych samych osób. Klucz główny na parze daje unikalność
-- za darmo; tabela nie potrzebuje własnego `id`.
--
-- OSOBNE TABELE, NIE KOLUMNA „typ" W `event_comments`. Komentarz meczowy jest
-- czytelny dla uczestników meczu, rozmowa prywatna — wyłącznie dla dwóch osób.
-- Różnica widoczności o KLASĘ ważniejsza niż oszczędność dwóch tabel: polityki
-- RLS dla DM muszą być czytelne na pierwszy rzut oka, bo ich błąd oznacza cudzą
-- korespondencję na wyciągnięcie ręki.

CREATE TABLE IF NOT EXISTS dm_conversations (
  low_user_id  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  high_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (low_user_id, high_user_id),
  CHECK (low_user_id < high_user_id)
);

COMMENT ON TABLE dm_conversations IS
  'Rozmowy prywatne 1-na-1 (migracja 125). Para kanoniczna low < high: rozmowa A↔B to jeden wiersz bez względu na to, kto pisze pierwszy.';

CREATE TABLE IF NOT EXISTS dm_messages (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  low_user_id  UUID NOT NULL,
  high_user_id UUID NOT NULL,
  sender_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_name  TEXT NOT NULL,
  content      TEXT NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 1000),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  FOREIGN KEY (low_user_id, high_user_id)
    REFERENCES dm_conversations (low_user_id, high_user_id) ON DELETE CASCADE,
  -- Nadawca MUSI być stroną rozmowy — CHECK, nie tylko RLS, żeby reguła
  -- obowiązywała także zapisy omijające polityki (service role, wyzwalacz).
  CHECK (sender_id = low_user_id OR sender_id = high_user_id)
);

COMMENT ON TABLE dm_messages IS
  'Wiadomości prywatne (migracja 125). Miękkie kasowanie przez deleted_at, jak event_comments.';

CREATE INDEX IF NOT EXISTS dm_messages_rozmowa_czas
  ON dm_messages (low_user_id, high_user_id, created_at);

-- ---------------------------------------------------------------------------
-- Blokady
-- ---------------------------------------------------------------------------
-- KIERUNKOWA, nie symetryczna: „ja zablokowałem jego". Blokada działa jednak
-- w OBIE strony przy pisaniu — zablokowany nie napisze do mnie, a ja nie
-- napiszę do niego. To drugie jest celowe: kanał, który po zablokowaniu działa
-- w jedną stronę, jest gorszy niż brak blokady, bo daje złudzenie kontaktu.

CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

COMMENT ON TABLE user_blocks IS
  'Kto kogo zablokował (migracja 125). Wpis kierunkowy, ale przy pisaniu obowiązuje w obie strony — patrz czy_zablokowani().';

CREATE TABLE IF NOT EXISTS user_reports (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  powod       TEXT NOT NULL CHECK (char_length(btrim(powod)) BETWEEN 1 AND 500),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (reporter_id <> reported_id)
);

COMMENT ON TABLE user_reports IS
  'Zgłoszenia użytkowników (migracja 125). Czyta wyłącznie administracja — zgłaszający nie widzi cudzych zgłoszeń, a zgłoszony nie widzi żadnego.';

/**
 * Czy między tą parą stoi blokada — W KTÓRĄKOLWIEK stronę.
 * SECURITY DEFINER, bo polityka `dm_messages_insert` musi móc zajrzeć do
 * `user_blocks` drugiej osoby, których to wierszy zwykły użytkownik nie czyta.
 */
CREATE OR REPLACE FUNCTION czy_zablokowani(a UUID, b UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_blocks
     WHERE (blocker_id = a AND blocked_id = b)
        OR (blocker_id = b AND blocked_id = a)
  );
$$;

GRANT EXECUTE ON FUNCTION czy_zablokowani(UUID, UUID) TO authenticated;

ALTER TABLE dm_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE dm_messages      ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_blocks      ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_reports     ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Polityki: widzi i pisze WYŁĄCZNIE uczestnik pary
-- ---------------------------------------------------------------------------
-- W przeciwieństwie do `event_comments` nie ma tu polityki dla `anon` i nie ma
-- ŻADNEJ ścieżki czytania cudzej rozmowy.

DROP POLICY IF EXISTS "dm_conversations_select" ON dm_conversations;
CREATE POLICY "dm_conversations_select" ON dm_conversations FOR SELECT
  TO authenticated
  USING (auth.uid() = low_user_id OR auth.uid() = high_user_id);

DROP POLICY IF EXISTS "dm_conversations_insert" ON dm_conversations;
CREATE POLICY "dm_conversations_insert" ON dm_conversations FOR INSERT
  TO authenticated
  WITH CHECK (
    (auth.uid() = low_user_id OR auth.uid() = high_user_id)
    AND NOT czy_zablokowani(low_user_id, high_user_id)
  );

DROP POLICY IF EXISTS "dm_messages_select" ON dm_messages;
CREATE POLICY "dm_messages_select" ON dm_messages FOR SELECT
  TO authenticated
  USING (auth.uid() = low_user_id OR auth.uid() = high_user_id);

-- Blokada wchodzi w warunek ZAPISU, nie odczytu: historia sprzed blokady
-- zostaje widoczna obu stronom. Kasowanie cudzych wiadomości przy blokowaniu
-- byłoby przepisywaniem przeszłości — a zgłoszenie ma się do czego odwołać.
DROP POLICY IF EXISTS "dm_messages_insert" ON dm_messages;
CREATE POLICY "dm_messages_insert" ON dm_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND (auth.uid() = low_user_id OR auth.uid() = high_user_id)
    AND NOT czy_zablokowani(low_user_id, high_user_id)
  );

-- Miękkie kasowanie: wyłącznie autor własnej wiadomości (jak w migracji 100
-- dla `event_comments`).
DROP POLICY IF EXISTS "dm_messages_update" ON dm_messages;
CREATE POLICY "dm_messages_update" ON dm_messages FOR UPDATE
  TO authenticated
  USING (auth.uid() = sender_id)
  WITH CHECK (auth.uid() = sender_id);

-- Blokady: widzę i zakładam WYŁĄCZNIE własne. Nikt nie sprawdzi, czy został
-- zablokowany — dowiaduje się o tym tylko tyle, że wiadomość nie przechodzi.
DROP POLICY IF EXISTS "user_blocks_select" ON user_blocks;
CREATE POLICY "user_blocks_select" ON user_blocks FOR SELECT
  TO authenticated USING (auth.uid() = blocker_id);

DROP POLICY IF EXISTS "user_blocks_insert" ON user_blocks;
CREATE POLICY "user_blocks_insert" ON user_blocks FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = blocker_id);

DROP POLICY IF EXISTS "user_blocks_delete" ON user_blocks;
CREATE POLICY "user_blocks_delete" ON user_blocks FOR DELETE
  TO authenticated USING (auth.uid() = blocker_id);

-- Zgłoszenia: wyłącznie zapis. Ani zgłaszający, ani zgłoszony nie czytają
-- niczego — lista zgłoszeń jest sprawą administracji, a możliwość sprawdzenia
-- „czy ktoś mnie zgłosił" zamieniłaby narzędzie ochrony w narzędzie nacisku.
DROP POLICY IF EXISTS "user_reports_insert" ON user_reports;
CREATE POLICY "user_reports_insert" ON user_reports FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = reporter_id);


-- ─────────────────────────────────────────────────────────────────────────
-- 126_szukanie_bez_ogonkow.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 126: Szukanie boisk przestaje wymagać polskich ogonków.
--
-- PO CO. `searchExplorerFields()` robi `ilike '%<fraza>%'` na `name` i `address`.
-- Postgres porównuje przy tym znak po znaku, więc „poznan" NIE jest zgodne
-- z „Poznań" — a nikt nie pisze ogonków w szukajce na telefonie. Efekt:
-- wpisanie miasta zwracało ZERO wyników z katalogu, mapa zostawała bez pinezek,
-- a użytkownik dostawał komunikat „nic nie znaleziono" przy 38 tysiącach
-- obiektów w bazie. Zgłoszone wprost: „po wyszukaniu np. »poznan« w widoku
-- mapy … całość się pierdoli".
--
-- Strona przeglądarki jest już naprawiona (`foldText()` w `lib/searchText.ts`),
-- ale to tylko filtr NA TYM, co przyszło z serwera. Gdy serwer nie zwraca nic,
-- nie ma czego filtrować — dlatego ta migracja.
--
-- DLACZEGO `translate()`, A NIE `unaccent()`. `unaccent()` nie jest IMMUTABLE
-- (zależy od słownika, który da się podmienić), więc nie wolno go użyć
-- w kolumnie generowanej ani zaindeksować bez owijania we własną funkcję.
-- `translate()` jest immutable, nie wymaga żadnego rozszerzenia i pokrywa
-- dokładnie te dziewięć liter, które w polskim istnieją. Mapowanie jest to samo
-- co w `foldText()` po stronie przeglądarki — obie strony MUSZĄ składać tekst
-- tak samo, inaczej filtr lokalny wytnie to, co serwer właśnie znalazł.
--
-- WIELKIE LITERY SĄ W MAPOWANIU CELOWO, mimo `lower()` przed nim. `lower()`
-- jest zależne od locale bazy: w bazie postawionej z locale „C" zna wyłącznie
-- ASCII, więc „Ń" zostaje wielkie i wypadłoby z mapowania. Wymienienie obu
-- wielkości znaczy, że kolumna liczy się tak samo niezależnie od tego, jak
-- postawiono bazę.
--
-- DA SIĘ PUŚCIĆ DRUGI RAZ. Kolumna generowana jest wyliczana przez bazę przy
-- każdym zapisie, więc nie ma czego backfillować ani co mogłoby zostać
-- w połowie (patrz pułapka z migracji 118).

CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE fields
  ADD COLUMN IF NOT EXISTS szukaj_norm TEXT
  GENERATED ALWAYS AS (
    translate(
      lower(coalesce(name, '') || ' ' || coalesce(address, '')),
      'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ',
      'acelnoszzacelnoszz'
    )
  ) STORED;

COMMENT ON COLUMN fields.szukaj_norm IS
  'Nazwa + adres złożone do postaci bez ogonków i małymi literami (migracja 126). Do szukania `ilike` bez polskich znaków. Odpowiednik foldText() z frontend/src/lib/searchText.ts — zmiana po jednej stronie wymaga zmiany po drugiej.';

-- GIN po trigramach: bez niego `ilike '%...%'` na 38 tysiącach wierszy to
-- pełen przegląd tabeli przy każdym naciśnięciu klawisza.
CREATE INDEX IF NOT EXISTS fields_szukaj_norm_trgm
  ON fields USING gin (szukaj_norm gin_trgm_ops);


-- ─────────────────────────────────────────────────────────────────────────
-- 127_prywatne_kolumny_skladu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 127: E-mail gościa, telefon i token przejęcia wpisu przestają być czytelne
--      dla całego internetu.
--
-- KONTEKST. Klucz `anon` siedzi jawnie w paczce JavaScriptu (patrz „Architektura
-- w skrócie" w AGENTS.md), więc jedyną granicą jest baza. Polityka
-- `Participants readable by all` na `event_participants` ma od `004` warunek
-- `USING (true)`, a `getEvent()` czytało skład przez `select('*')`. Razem
-- znaczyło to, że jednym zapytaniem do REST-a — bez logowania, dla DOWOLNEGO
-- meczu, także prywatnego — dało się pobrać:
--
--   • `guest_email`  — adres e-mail osoby, która zapisała się bez konta,
--   • `guest_phone`  — jej numer telefonu,
--   • `phone`        — telefon uczestnika,
--   • `claim_token`  — sekret na okaziciela, którym przejmuje się cudzy wpis,
--   • `confirmation_token` — token potwierdzenia SMS.
--
-- Przy tokenach dało się jeszcze bronić stanowiska „to sekret na okaziciela,
-- model jak `join_code`" (BACKLOG §5). Przy adresach e-mail nie da się: to są
-- dane osobowe ludzi, którzy podali je wyłącznie po to, żeby wejść do składu.
-- Migracja `128` daje dodatkowo temu tokenowi moc WYPISANIA ze składu — czyli
-- bez tej zmiany każdy mógłby wypisywać cudzych graczy. Kolejność nie jest tu
-- przypadkowa.
--
-- DLACZEGO UPRAWNIENIA KOLUMNOWE, A NIE OSOBNA TABELA JAK W `120`.
-- Migracja `120` przeniosła `events.blik_phone` do osobnej tabeli właśnie
-- dlatego, że `REVOKE SELECT (kolumna)` wywróciłby wszystkie `select('*')`
-- w kodzie. Tutaj jest inaczej i to jest cała różnica: `select('*')` na
-- `event_participants` było w całym repo JEDNO (`lib/events.ts`), a żadnej
-- z tych pięciu kolumn nie czyta ani jeden komponent. Przenoszenie ich do
-- tabeli obok kosztowałoby migrację danych i czwarte miejsce, w którym trzeba
-- pamiętać o spójności — przy zerowym zysku.
--
-- KOLEJNOŚĆ WDROŻENIA (ważna, bo migracje puszcza się ręcznie):
--   1. deploy kodu z tego PR-a — `getEvent()` prosi już o jawną listę kolumn,
--      `addGuest()` nie czyta tokenu z wiersza, a `joinEventAsGuest()` nie
--      filtruje po `claim_token`,
--   2. ta migracja.
-- Odwrotna kolejność daje 403 („permission denied for column") na stronie
-- KAŻDEGO meczu, bo `select('*')` prosi o kolumny bez uprawnienia.
--
-- SKUTEK UBOCZNY, KTÓRY JEST ZALETĄ: każde przyszłe `select('*')` na tej
-- tabeli wywali się głośno zamiast po cichu wynieść dane. Nowy kod ma
-- wymieniać kolumny z nazwy.

-- ---------------------------------------------------------------------------
-- 1. Uprawnienia kolumnowe
-- ---------------------------------------------------------------------------
-- Uprawnienia kolumnowe są DODATKOWE do tabelowych: dopóki rola ma SELECT na
-- całej tabeli, `REVOKE SELECT (kolumna)` nie robi nic. Stąd kolejność —
-- najpierw zdejmujemy SELECT z tabeli, potem oddajemy listę kolumn jawnie.
--
-- Puszczalne drugi raz: REVOKE i GRANT są idempotentne z natury.
--
-- `service_role` (funkcje brzegowe) i właściciel schematu zostają nietknięci —
-- `send-event-sms` czyta `phone` i ma działać dalej.
REVOKE SELECT ON event_participants FROM anon, authenticated;

GRANT SELECT (
  id,
  event_id,
  user_id,
  name,
  is_guest,
  created_at,
  has_paid,
  is_reserve,
  team,
  paid_amount,
  is_captain,
  added_by,
  is_goalkeeper,
  pending_approval,
  rsvp,
  payment_method,
  has_sports_card,
  sports_card_provider,
  claim_offered_at,
  claim_passed,
  claimed_at,
  zapisano_at
) ON event_participants TO anon, authenticated;

-- UWAGA przy dokładaniu kolumny do tej tabeli: nowa kolumna NIE jest widoczna
-- dla API, dopóki nie dopiszesz jej do tego GRANT-a. To jest domyślnie
-- bezpieczne i tak ma zostać — ale objawia się jako „pole zawsze puste",
-- więc warto o tym wiedzieć, zanim zacznie się szukać błędu w kodzie.

-- ---------------------------------------------------------------------------
-- 2. Token przejęcia wpisu — przez funkcję, nie przez odczyt wiersza
-- ---------------------------------------------------------------------------
-- Interfejs pokazuje „Zaproś do Bojo" przy wpisie gościa organizatorowi ORAZ
-- osobie, która tego gościa dopisała (`mozeZaprosic()` w EventDetailClient —
-- ustalenie `O-31` z audytu ścieżki organizatora). Ta sama reguła stoi teraz
-- w bazie, więc token wydaje się dokładnie tym dwóm osobom, a nie każdemu,
-- kto otworzy stronę meczu.
--
-- Zwraca NULL zamiast rzucać wyjątkiem: brak uprawnienia i wpis już przejęty
-- to dla wywołującego ta sama sytuacja („nie ma czego wysłać"), a wyjątek
-- w tym miejscu trzeba by łapać w komponencie.
CREATE OR REPLACE FUNCTION token_wpisu_goscia(p_uczestnik uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.claim_token
    FROM event_participants p
    JOIN events e ON e.id = p.event_id
   WHERE p.id = p_uczestnik
     AND p.is_guest
     AND p.claimed_at IS NULL
     AND p.user_id IS NULL
     AND (e.organizer_id = auth.uid() OR p.added_by = auth.uid());
$$;

REVOKE ALL ON FUNCTION token_wpisu_goscia(uuid) FROM public;
GRANT EXECUTE ON FUNCTION token_wpisu_goscia(uuid) TO authenticated;

COMMENT ON FUNCTION token_wpisu_goscia(uuid) IS
  'Token przejęcia wpisu gościa dla organizatora meczu albo osoby, która gościa dopisała. NULL, gdy pytający nie ma prawa albo wpis jest już przejęty. Od migracji 127 to jedyna droga do tokenu — kolumna claim_token nie jest czytelna przez API.';


-- ─────────────────────────────────────────────────────────────────────────
-- 128_gosc_zarzadza_swoim_zapisem.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 128: Gość bez konta przestaje być ulicą jednokierunkową.
--
-- PO CO. „Dołącz bez konta" (migracja `082`) jest argumentem, którym organizator
-- przebija opór graczy przed zakładaniem konta — i jednocześnie jedynym zapisem
-- w Bojo, którego zapisany NIE MOŻE cofnąć. Stan przed tą migracją:
--
--   • nie ma funkcji, która usuwałaby wpis gościa — `removeParticipant` wymaga
--     sesji, więc wypisać go może wyłącznie organizator,
--   • żaden wyzwalacz powiadomień go nie widzi: `070` (odwołanie), `114`
--     (zmiana warunków) i `116` (usunięcie meczu) mają warunek
--     `user_id IS NOT NULL`. Gość bez konta NIE DOWIE SIĘ, że mecz odwołano —
--     przyjedzie na boisko,
--   • po zamknięciu okna „Utwórz profil" traci `claim_token` bezpowrotnie:
--     nic nie ląduje na urządzeniu, żaden e-mail nie wychodzi.
--
-- Skutek dla organizatora jest odwrotny do obietnicy produktu: skład kłamie
-- dokładnie w tej części, którą organizator sam przyprowadził, a odwołanie
-- meczu dociera do połowy ludzi. Na czacie WhatsApp obie te rzeczy działają.
--
-- CO ROBI TA MIGRACJA. Podnosi `claim_token` z „tokenu do założenia konta"
-- do „prywatnego linku do własnego zapisu": tym samym adresem gość widzi stan
-- meczu i tym samym adresem się wypisuje. Zero nowych sekretów, zero nowej
-- tabeli — token już istnieje i już jest generowany wyzwalaczem z `066`.
--
-- WYMAGA MIGRACJI `127`. Token dostaje tu moc zmiany składu, a do `127`
-- kolumna `claim_token` była czytelna przez API dla każdego — czyli bez niej
-- ta funkcja byłaby przyciskiem do wypisywania CUDZYCH graczy.

-- ---------------------------------------------------------------------------
-- 1. Podgląd wpisu — szerszy, bo strona przestaje być samym „przejmij"
-- ---------------------------------------------------------------------------
-- Sygnatura się zmienia (dochodzą kolumny), więc CREATE OR REPLACE nie
-- wystarczy — Postgres nie pozwala zmienić typu zwracanego w miejscu.
DROP FUNCTION IF EXISTS podejrzyj_wpis_goscia(uuid);

CREATE FUNCTION podejrzyj_wpis_goscia(p_token uuid)
RETURNS TABLE (
  imie                text,
  event_id            uuid,
  tytul               text,
  data_meczu          date,
  godzina             time,
  miejsce             text,
  juz_przejety        boolean,
  -- Nowe od `128`. Wszystko dotyczy TEGO wpisu i TEGO meczu — nic o innych
  -- uczestnikach poza dwiema liczbami składu, które i tak widać na stronie
  -- meczu, dostępnej publicznie pod adresem z linku.
  status_meczu        text,
  na_rezerwie         boolean,
  czeka_na_akceptacje boolean,
  koszt_grosze        integer,
  w_skladzie          integer,
  max_graczy          integer,
  mozna_zmieniac      boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.name,
         e.id,
         coalesce(e.title, e.sport),
         e.event_date,
         e.event_time,
         -- Mecz przy pinezce spoza katalogu nie ma `field_name` — dotąd
         -- wychodziło z tego puste miejsce w podglądzie.
         coalesce(e.field_name, e.custom_location_name, e.custom_address, 'Boisko'),
         (p.claimed_at IS NOT NULL OR p.user_id IS NOT NULL),
         e.status,
         coalesce(p.is_reserve, false),
         coalesce(p.pending_approval, false),
         -- `cost_grosz`, nie `cost_grosze` — pułapka nazewnicza opisana
         -- w docs/domena.md; kolumna w bazie jest w liczbie pojedynczej.
         coalesce(e.cost_grosz, 0),
         (SELECT count(*)::int FROM event_participants x
           WHERE x.event_id = e.id AND x.pending_approval IS NOT TRUE
             AND x.rsvp <> 'maybe' AND x.is_reserve IS NOT TRUE),
         e.max_players,
         -- Czy da się jeszcze cokolwiek z tym wpisem zrobić. Ta sama reguła,
         -- którą niżej egzekwuje `wypisz_wpis_goscia` — liczona raz, tutaj,
         -- żeby interfejs nie musiał jej zgadywać drugi raz.
         --
         -- Czas liczony w strefie 'Europe/Warsaw', nie w UTC bazy (wzorem
         -- migracji `073`): baza stoi na UTC, więc gołe `now()` uznawałoby
         -- mecz o 20:00 za rozpoczęty dopiero o 22:00 czasu polskiego.
         (p.claimed_at IS NULL AND p.user_id IS NULL AND p.is_guest
          AND (e.event_date + e.event_time) > (now() AT TIME ZONE 'Europe/Warsaw'))
    FROM event_participants p
    JOIN events e ON e.id = p.event_id
   WHERE p.claim_token = p_token;
$$;

-- ---------------------------------------------------------------------------
-- 2. Wypisanie się przez link
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER, bo wiersz gościa z definicji nie należy do nikogo: żadna
-- polityka oparta o `auth.uid()` nie mogłaby go przepuścić. Uprawnieniem jest
-- sam token — dokładnie tak, jak przy przejęciu wpisu (`066`).
--
-- Świadomie NIE pozwalamy wypisać:
--   • wpisu już przejętego (ma właściciela — ten wypisuje się normalnie,
--     zalogowany, i wtedy powiadomienia działają jak dla każdego),
--   • po rozpoczęciu meczu (skład rozegranego meczu to zapis historii,
--     z niego liczą się statystyki i rozliczenie).
CREATE OR REPLACE FUNCTION wypisz_wpis_goscia(p_token uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id    uuid;
  v_event uuid;
BEGIN
  SELECT p.id, p.event_id
    INTO v_id, v_event
    FROM event_participants p
    JOIN events e ON e.id = p.event_id
   WHERE p.claim_token = p_token
     AND p.is_guest
     AND p.claimed_at IS NULL
     AND p.user_id IS NULL
     AND (e.event_date + e.event_time) > (now() AT TIME ZONE 'Europe/Warsaw');

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Tego zapisu nie da się już zmienić.';
  END IF;

  DELETE FROM event_participants WHERE id = v_id;

  -- Zwolnione miejsce idzie do pierwszej osoby z rezerwy — tą samą drogą,
  -- co przy każdym innym wypisaniu. Organizatora o zmianie stanu kompletu
  -- powiadomi wyzwalacz z `079`, wywołany już przez samo DELETE.
  PERFORM sync_reserve_claim(v_event);

  RETURN v_event;
END;
$$;

REVOKE ALL ON FUNCTION podejrzyj_wpis_goscia(uuid) FROM public;
REVOKE ALL ON FUNCTION wypisz_wpis_goscia(uuid) FROM public;
GRANT EXECUTE ON FUNCTION podejrzyj_wpis_goscia(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION wypisz_wpis_goscia(uuid) TO anon, authenticated;

COMMENT ON FUNCTION wypisz_wpis_goscia(uuid) IS
  'Wypisanie ze składu wpisu gościa bez konta, uprawnieniem jest sam token (model jak join_code). Nie działa na wpisie przejętym ani po rozpoczęciu meczu. Woła sync_reserve_claim, żeby zwolnione miejsce trafiło do rezerwy.';


-- ─────────────────────────────────────────────────────────────────────────
-- 129_przypomnienia_o_meczu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 129: Przypomnienia — pierwsze powiadomienia w Bojo oparte o CZAS, nie o klik.
--
-- PO CO. Do tej migracji w całym Bojo nie było ANI JEDNEGO powiadomienia,
-- które powstaje samo. Wszystkie (`025`, `062`, `065`, `067`, `070`, `072`,
-- `076`, `079`, `113`, `114`, `116`) są reakcją na czyjeś kliknięcie; jedyny
-- `cron.schedule` w repo dotyczy serii (`073`), a te są za wyłączoną flagą.
-- W praktyce znaczyło to:
--
--   • nikt nie dostaje „jutro grasz o 20:00",
--   • organizator nie dostaje „jutro mecz, brakuje 2 osób" — czyli traci
--     ostatni moment, w którym da się jeszcze kogoś dociągnąć,
--   • po meczu nic nie prosi o wynik ani o rozliczenie. Dane produkcyjne
--     z audytu (2026-08-13): 122 rozegrane mecze, 6 zapisanych wyników,
--     45 nierozliczonych płatnych meczów. Bojo umie jedno i drugie — tylko
--     nic o to nie prosiło we właściwej chwili.
--
-- Przypominanie to jest ta czynność, którą organizator wykonuje co tydzień
-- RĘCZNIE na WhatsAppie („przypominam, jutro gramy", „panowie, BLIK").
-- Dopóki Bojo tego nie robi, grupa na WhatsAppie zostaje — a razem z nią cała
-- reszta rozmowy o meczu.
--
-- CZEGO TU NIE MA, BO JUŻ JEST. To nie jest nowy system powiadomień, tylko
-- nowy POWÓD wstawienia wiersza do `notifications`:
--   • push jedzie za darmo — wyzwalacz `trg_wyslij_push` (`102`) łapie każdy
--     INSERT do tej tabeli,
--   • wyłączenie działa za darmo — `109` filtruje po TYPIE, a lista trzyma
--     wyłączone, nie włączone (nowy typ jest domyślnie włączony),
--   • dzwonek i trasy w aplikacji obsługują nieznane typy przez `event_id`.
--
-- IDEMPOTENTNA. `NOT EXISTS` na (użytkownik, mecz, typ) sprawia, że drugie
-- uruchomienie tego samego dnia nie wyśle niczego drugi raz. To nie jest
-- higiena na zapas: zadanie cron potrafi wystartować dwa razy przy restarcie
-- bazy, a duplikat powiadomienia o meczu czyta się jak zmiana w meczu.
--
-- STREFA CZASOWA. Wszystkie daty liczone `AT TIME ZONE 'Europe/Warsaw'`,
-- wzorem `073`. Baza stoi na UTC (sprawdzone na produkcji: `SHOW timezone`
-- zwraca `UTC`), więc gołe `current_date` po 22:00 czasu polskiego wskazuje
-- jeszcze dzień poprzedni — a przy zadaniu, które ma trafić w „jutro",
-- pomyłka o dzień znaczy „przypomnienie o niewłaściwym meczu".

-- ---------------------------------------------------------------------------
-- 1. Funkcja
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wyslij_przypomnienia()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dzis  date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_ile   integer := 0;
  v_teraz integer;
BEGIN
  -- =========================================================================
  -- A. JUTRO GRASZ — do wszystkich, którzy mają miejsce w składzie
  -- =========================================================================
  -- Rezerwowi i oczekujący na akceptację celowo POZA: „jutro grasz" jest dla
  -- nich nieprawdą, a przypomnienie o meczu, w którym się nie gra, to hałas.
  -- Obserwujący (`rsvp = 'maybe'`) odpadają tą samą regułą.
  --
  -- Organizator dostaje TĘ SAMĄ jedną wiadomość, tylko z dopiskiem o brakach —
  -- osobny wiersz dla niego znaczyłby dwa powiadomienia o tym samym meczu dla
  -- kogoś, kto w nim gra.
  WITH sklad AS (
    SELECT e.id AS event_id,
           e.organizer_id,
           coalesce(e.title, e.sport)                                     AS tytul,
           to_char(e.event_time, 'HH24:MI')                               AS godzina,
           coalesce(e.field_name, e.custom_location_name, 'boisko')       AS miejsce,
           e.max_players,
           count(*) FILTER (
             WHERE p.pending_approval IS NOT TRUE
               AND p.rsvp <> 'maybe'
               AND p.is_reserve IS NOT TRUE)                              AS w_skladzie
      FROM events e
      JOIN event_participants p ON p.event_id = e.id
     WHERE e.event_date = v_dzis + 1
       AND e.status = 'active'
     GROUP BY e.id
  )
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT p.user_id,
         'przypomnienie_o_meczu',
         s.tytul,
         -- Organizatorowi dokładamy to, co jest dla niego decyzją: ilu ludzi
         -- brakuje. Reszcie sama informacja — „brakuje 2" nie jest ich sprawą
         -- i zamieniłoby przypomnienie w prośbę o pomoc wysłaną do wszystkich.
         CASE
           WHEN p.user_id = s.organizer_id AND s.w_skladzie < s.max_players
             THEN 'Jutro ' || s.godzina || ' · ' || s.miejsce
                  || ' · brakuje ' || (s.max_players - s.w_skladzie)
                  || ' (' || s.w_skladzie || '/' || s.max_players || ')'
           ELSE 'Jutro ' || s.godzina || ' · ' || s.miejsce
         END,
         s.event_id
    FROM sklad s
    JOIN event_participants p ON p.event_id = s.event_id
   WHERE p.user_id IS NOT NULL
     AND p.pending_approval IS NOT TRUE
     AND p.rsvp <> 'maybe'
     AND p.is_reserve IS NOT TRUE
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = p.user_id
              AND n.event_id = s.event_id
              AND n.type = 'przypomnienie_o_meczu');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  -- =========================================================================
  -- B. ORGANIZATOR, KTÓRY JUTRO GRA, ALE NIE MA SIEBIE W SKŁADZIE
  -- =========================================================================
  -- Organizator nie musi grać w meczu, który organizuje — i wtedy wypada
  -- z zapytania wyżej, mimo że to on odpowiada za skład i za wynajem. Dla
  -- niego „jutro" jest informacją co najmniej tak samo ważną.
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT e.organizer_id,
         'przypomnienie_o_meczu',
         coalesce(e.title, e.sport),
         'Jutro ' || to_char(e.event_time, 'HH24:MI') || ' · '
           || coalesce(e.field_name, e.custom_location_name, 'boisko')
           || ' · ' || (
             SELECT count(*) FROM event_participants x
              WHERE x.event_id = e.id AND x.pending_approval IS NOT TRUE
                AND x.rsvp <> 'maybe' AND x.is_reserve IS NOT TRUE
           ) || '/' || e.max_players || ' w składzie',
         e.id
    FROM events e
   WHERE e.event_date = v_dzis + 1
     AND e.status = 'active'
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = e.organizer_id
              AND n.event_id = e.id
              AND n.type = 'przypomnienie_o_meczu');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  -- =========================================================================
  -- C. PO MECZU — tylko organizator i tylko wtedy, gdy JEST co domknąć
  -- =========================================================================
  -- Warunek „jest co domknąć" jest istotą tego powiadomienia. Przypomnienie
  -- wysyłane po każdym meczu, także w pełni rozliczonym, jest wyłącznie
  -- hałasem — a wyłączony kanał nie dowozi już niczego, łącznie z tym, co
  -- ważne. Stąd sprawdzamy stan: brak wyniku (gdy mecz go w ogóle prowadzi)
  -- albo ktoś nie oddał kasy.
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT e.organizer_id,
         'po_meczu_do_domkniecia',
         coalesce(e.title, e.sport),
         'Mecz rozegrany. ' || array_to_string(
           array_remove(ARRAY[
             CASE WHEN e.track_results
                   AND NOT EXISTS (SELECT 1 FROM match_results r WHERE r.event_id = e.id)
                  THEN 'Wpisz wynik' END,
             CASE WHEN e.cost_grosz > 0 AND (
                    SELECT count(*) FROM event_participants x
                     WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                       AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                       AND x.is_reserve IS NOT TRUE) > 0
                  THEN 'odhacz wpłaty — ' || (
                    SELECT count(*) FROM event_participants x
                     WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                       AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                       AND x.is_reserve IS NOT TRUE)
                    || ' osób jeszcze nie oddało' END
           ], NULL), ', ') || '.',
         e.id
    FROM events e
   WHERE e.event_date = v_dzis - 1
     AND e.status = 'active'
     AND (
       (e.track_results AND NOT EXISTS (SELECT 1 FROM match_results r WHERE r.event_id = e.id))
       OR (e.cost_grosz > 0 AND EXISTS (
             SELECT 1 FROM event_participants x
              WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                AND x.is_reserve IS NOT TRUE))
     )
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = e.organizer_id
              AND n.event_id = e.id
              AND n.type = 'po_meczu_do_domkniecia');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  RETURN v_ile;
END;
$$;

-- Wołana WYŁĄCZNIE przez zadanie w bazie. Z przeglądarki nie ma jej po co
-- ruszać, a dostępna dla `anon` byłaby zaproszeniem do rozsyłania powiadomień
-- cudzym ekipom.
REVOKE ALL ON FUNCTION wyslij_przypomnienia() FROM public;
REVOKE ALL ON FUNCTION wyslij_przypomnienia() FROM anon, authenticated;

COMMENT ON FUNCTION wyslij_przypomnienia() IS
  'Przypomnienia oparte o czas: „jutro grasz" dla składu i organizatora oraz „po meczu" (wynik/rozliczenie) dla organizatora, gdy jest co domknąć. Idempotentna — drugie uruchomienie tego samego dnia nie dubluje wierszy. Cel zadania pg_cron; działa też wywołana ręcznie.';

-- ---------------------------------------------------------------------------
-- 2. Zadanie w bazie
-- ---------------------------------------------------------------------------
-- 16:00 UTC = 18:00 czasu polskiego latem, 17:00 zimą. Godzina wybrana tak,
-- żeby przypomnienie o jutrzejszym meczu trafiało w porę, w której jeszcze da
-- się zareagować (znaleźć kogoś, odwołać, dopłacić), a nie w środku nocy.
--
-- Owinięte w DO wzorem `073`: samo `cron.schedule` na bazie bez `pg_cron`
-- wywraca całą migrację. Na produkcji rozszerzenie JEST włączone (sprawdzone
-- 2026-09-02), ale `baza-testowa.sh` stawia goły Postgres bez niego.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    -- `unschedule` przed `schedule`: bez tego drugie uruchomienie migracji
    -- wywala się na duplikacie nazwy zadania.
    PERFORM cron.unschedule('bojo-przypomnienia')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'bojo-przypomnienia');
    PERFORM cron.schedule(
      'bojo-przypomnienia',
      '0 16 * * *',
      'SELECT wyslij_przypomnienia()'
    );
    RAISE NOTICE 'Zadanie bojo-przypomnienia ustawione na 16:00 UTC (18:00 czasu polskiego latem).';
  ELSE
    RAISE NOTICE 'pg_cron niewłączony — przypomnienia NIE będą wychodzić. Włącz: Database → Extensions → pg_cron, potem uruchom ten blok ponownie.';
  END IF;
END
$$;

-- SPRAWDZENIE PO URUCHOMIENIU (wkleić w SQL Editorze):
--   SELECT jobname, schedule, active FROM cron.job WHERE jobname = 'bojo-przypomnienia';
--   SELECT wyslij_przypomnienia();   -- ręczne wywołanie: zwraca liczbę wysłanych


-- ─────────────────────────────────────────────────────────────────────────
-- 130_czas_lokalny.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 130: Baza liczy czas w UTC, a mecze grane są w czasie polskim.
--
-- PO CO. `SHOW timezone` na produkcji zwraca `UTC` (sprawdzone 2026-09-02).
-- Mecz jest zapisany jako DATA + GODZINA LOKALNA (`event_date`, `event_time`,
-- oba bez strefy), więc porównanie `(event_date + event_time)::timestamp <= now()`
-- każe Postgresowi potraktować „2026-09-02 20:00" jako czas UTC — czyli 22:00
-- czasu polskiego latem, 21:00 zimą. Efekt: mecz o 20:00 jest „rozpoczęty"
-- dopiero dwie godziny po pierwszym gwizdku.
--
-- Skutki są dziś drobne, ale realne i widoczne dla ludzi:
--   • kolejka rezerwowa rozdaje jeszcze oferty miejsc po rozpoczęciu meczu,
--   • powiadomienia o zmianie składu wychodzą dla meczów, które już trwają.
--
-- Ważniejsze jest to, co byłoby dalej: KAŻDE nowe zadanie oparte o czas
-- dziedziczy ten błąd, a przy przypomnieniach (`129`) pomyłka o dzień znaczy
-- „przypomnienie o niewłaściwym meczu". `129` liczy już poprawnie; ta migracja
-- domyka to, co było wcześniej.
--
-- CZEGO TA MIGRACJA NIE RUSZA — świadomie: funkcji statystyk (`045`, `055`,
-- `074`, `095`). Tam ta sama poprawka ZMIENIŁABY LICZBY na profilach graczy
-- (mecz rozegrany dziś wieczorem zacząłby się liczyć od razu, a nie po
-- dwóch godzinach) — to jest zmiana widoczna dla użytkownika i należy jej się
-- osobna decyzja, a nie doklejenie do migracji o czymś innym.
--
-- BEZPIECZNA W OBIE STRONY. Jeśli baza kiedykolwiek stanie na
-- `Europe/Warsaw`, `AT TIME ZONE` daje dokładnie ten sam wynik co dziś
-- domyślne `now()` — zmiana czyni regułę JAWNĄ, nie inną.

-- ---------------------------------------------------------------------------
-- 1. Wspólne „teraz" i „dziś" w czasie polskim
-- ---------------------------------------------------------------------------
-- STABLE, nie IMMUTABLE: wynik zmienia się między transakcjami, więc nie wolno
-- go zaindeksować ani użyć w kolumnie generowanej (ta sama pułapka, przez którą
-- migracja `126` musiała sięgnąć po `translate()` zamiast `unaccent()`).
CREATE OR REPLACE FUNCTION teraz_pl() RETURNS timestamp
LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'Europe/Warsaw') $$;

CREATE OR REPLACE FUNCTION dzis_pl() RETURNS date
LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'Europe/Warsaw')::date $$;

GRANT EXECUTE ON FUNCTION teraz_pl() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION dzis_pl()  TO anon, authenticated;

COMMENT ON FUNCTION teraz_pl() IS
  'Bieżący czas w strefie Europe/Warsaw jako timestamp bez strefy — do porównań z event_date + event_time, które też są czasem lokalnym. Baza stoi na UTC, więc gołe now() przesuwa mecze o 1-2 godziny.';

-- ---------------------------------------------------------------------------
-- 2. sync_reserve_claim — ciało z migracji `118`, zmieniona WYŁĄCZNIE
--    linia rozpoznająca rozpoczęty mecz
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_minutes smallint; v_started boolean; v_title text; v_sport text;
  v_gk_enabled boolean;
  v_czas text;
  v_next_id uuid; v_next_user uuid;
BEGIN
  SELECT reserve_claim_minutes, goalkeepers_enabled,
         -- BYŁO: `(event_date + event_time)::timestamp <= now()` — porównanie
         -- czasu lokalnego z UTC, czyli mecz „trwał" jeszcze dwie godziny po
         -- gwizdku i kolejka rozdawała w tym czasie miejsca.
         (event_date + event_time)::timestamp <= teraz_pl() OR status = 'cancelled',
         coalesce(title, sport), sport
    INTO v_minutes, v_gk_enabled, v_started, v_title, v_sport
    FROM events WHERE id = p_event_id;

  IF v_minutes IS NULL OR v_started THEN RETURN; END IF;

  v_czas := CASE
    WHEN v_minutes < 60 THEN v_minutes || ' min.'
    WHEN v_minutes % 60 = 0 THEN (v_minutes / 60) || ' godz.'
    ELSE (v_minutes / 60) || ' godz. ' || (v_minutes % 60) || ' min.'
  END;

  UPDATE event_participants
     SET claim_passed = true, claim_offered_at = NULL
   WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL
     AND claim_offered_at + (v_minutes || ' minutes')::interval <= now();

  IF NOT czy_na_rezerwe(p_event_id, false) THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = false
     ORDER BY zapisano_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', v_title,
              'Zwolniło się miejsce. Masz ' || v_czas || ' na przyjęcie.', p_event_id);
    END IF;
  END IF;

  IF czy_na_rezerwe(p_event_id, true) IS FALSE THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = true
     ORDER BY zapisano_at LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', v_title,
              'Zwolniło się miejsce dla bramkarza. Masz ' || v_czas || ' na przyjęcie.', p_event_id);
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Wyzwalacze pomijające mecze „z przeszłości"
-- ---------------------------------------------------------------------------
-- Oba używały `current_date`, czyli daty UTC. Między północą a drugą w nocy
-- czasu polskiego UTC pokazuje jeszcze dzień poprzedni, więc wyzwalacz uznawał
-- wczorajszy mecz za dzisiejszy i wysyłał powiadomienia o składzie meczu,
-- który już się odbył.
--
-- Ciała skopiowane z `079` i `097` — zmieniona WYŁĄCZNIE ta jedna linia
-- w każdym z nich, żeby diff dało się przeczytać.
DO $$
DECLARE
  v_zrodlo text;
BEGIN
  -- powiadom_o_zmianie_kompletu (079)
  SELECT pg_get_functiondef(oid) INTO v_zrodlo
    FROM pg_proc WHERE proname = 'powiadom_o_zmianie_kompletu' LIMIT 1;
  IF v_zrodlo IS NOT NULL AND position('v_data < current_date' in v_zrodlo) > 0 THEN
    EXECUTE replace(v_zrodlo, 'v_data < current_date', 'v_data < dzis_pl()');
    RAISE NOTICE 'powiadom_o_zmianie_kompletu: current_date → dzis_pl()';
  END IF;

  -- powiadom_o_progu_gry (097)
  SELECT pg_get_functiondef(oid) INTO v_zrodlo
    FROM pg_proc WHERE proname = 'powiadom_o_progu_gry' LIMIT 1;
  IF v_zrodlo IS NOT NULL AND position('v_data < current_date' in v_zrodlo) > 0 THEN
    EXECUTE replace(v_zrodlo, 'v_data < current_date', 'v_data < dzis_pl()');
    RAISE NOTICE 'powiadom_o_progu_gry: current_date → dzis_pl()';
  END IF;
END
$$;

-- Podmiana przez `pg_get_functiondef` + `replace`, a nie przez przepisanie
-- całych ciał: te dwie funkcje mają po kilkadziesiąt linii logiki, której ta
-- migracja NIE dotyczy, a każda przepisana linia to okazja, żeby coś zgubić
-- (dokładnie tak `074` musiała naprawiać `get_player_stats` po `064`).
-- Warunek `position(...) > 0` sprawia, że drugie uruchomienie nic nie robi.


-- ─────────────────────────────────────────────────────────────────────────
-- 131_odmiana_osob_w_przypomnieniu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 131: „1 osób jeszcze nie oddało" — odmiana w powiadomieniu po meczu.
--
-- CO BYŁO ŹLE. Migracja `129` sklejała liczbę z twardym „osób":
--
--     … || (SELECT count(*) …) || ' osób jeszcze nie oddało'
--
-- Przy jednej osobie dawało to „1 osób jeszcze nie oddało", przy dwóch
-- „2 osób". Zauważone na PRODUKCJI, w powiadomieniu, które już poszło ludziom
-- na telefony — pierwsze uruchomienie `wyslij_przypomnienia()` wysłało trzy
-- takie prośby o domknięcie meczu.
--
-- To jest dokładnie ta pułapka, którą repo ma opisaną po stronie TypeScriptu:
-- `withCount()` w `lib/plural.ts` powstało, bo reguła „n < 5" myli się
-- na 12–14, a `eventShareText` ma o tym osobny komentarz. Po stronie SQL-a
-- takiego pomocnika nie było, więc `129` odtworzyła błąd, przed którym
-- reszta kodu się broni od dawna.
--
-- ODMIENIA SIĘ TEŻ CZASOWNIK, nie tylko rzeczownik: „osoba nie oddała",
-- „osoby nie oddały", „osób nie oddało". Dlatego pomocnik zwraca cały człon,
-- a nie samo słowo — inaczej wołający musiałby pamiętać o drugiej odmianie
-- i połowa wywołań by ją zgubiła.

-- ---------------------------------------------------------------------------
-- 1. Pomocnik odmiany
-- ---------------------------------------------------------------------------
-- Reguła polska: 1 → pojedyncza; końcówki 2-4 POZA 12-14 → mnoga „lekka";
-- reszta (0, 5-21, 25-31…) → dopełniacz. Wyjątek na 12-14 jest tu sednem,
-- nie ozdobnikiem: bez niego „12 osoby", „13 osoby", „14 osoby".
CREATE OR REPLACE FUNCTION odmien_nie_oddalo(n integer)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT n || CASE
    WHEN n = 1 THEN ' osoba jeszcze nie oddała'
    WHEN n % 10 BETWEEN 2 AND 4 AND n % 100 NOT BETWEEN 12 AND 14
      THEN ' osoby jeszcze nie oddały'
    ELSE ' osób jeszcze nie oddało'
  END;
$$;

COMMENT ON FUNCTION odmien_nie_oddalo(integer) IS
  'Odmieniony człon „N osób jeszcze nie oddało" do treści powiadomienia po meczu. Odpowiednik withCount() z frontend/src/lib/plural.ts — razem z czasownikiem, bo ten też się odmienia.';

-- ---------------------------------------------------------------------------
-- 2. wyslij_przypomnienia — ciało z `129`, zmieniony WYŁĄCZNIE ten jeden człon
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wyslij_przypomnienia()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dzis  date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_ile   integer := 0;
  v_teraz integer;
BEGIN
  -- A. JUTRO GRASZ — do wszystkich, którzy mają miejsce w składzie
  WITH sklad AS (
    SELECT e.id AS event_id,
           e.organizer_id,
           coalesce(e.title, e.sport)                                     AS tytul,
           to_char(e.event_time, 'HH24:MI')                               AS godzina,
           coalesce(e.field_name, e.custom_location_name, 'boisko')       AS miejsce,
           e.max_players,
           count(*) FILTER (
             WHERE p.pending_approval IS NOT TRUE
               AND p.rsvp <> 'maybe'
               AND p.is_reserve IS NOT TRUE)                              AS w_skladzie
      FROM events e
      JOIN event_participants p ON p.event_id = e.id
     WHERE e.event_date = v_dzis + 1
       AND e.status = 'active'
     GROUP BY e.id
  )
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT p.user_id,
         'przypomnienie_o_meczu',
         s.tytul,
         CASE
           WHEN p.user_id = s.organizer_id AND s.w_skladzie < s.max_players
             THEN 'Jutro ' || s.godzina || ' · ' || s.miejsce
                  || ' · brakuje ' || (s.max_players - s.w_skladzie)
                  || ' (' || s.w_skladzie || '/' || s.max_players || ')'
           ELSE 'Jutro ' || s.godzina || ' · ' || s.miejsce
         END,
         s.event_id
    FROM sklad s
    JOIN event_participants p ON p.event_id = s.event_id
   WHERE p.user_id IS NOT NULL
     AND p.pending_approval IS NOT TRUE
     AND p.rsvp <> 'maybe'
     AND p.is_reserve IS NOT TRUE
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = p.user_id
              AND n.event_id = s.event_id
              AND n.type = 'przypomnienie_o_meczu');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  -- B. ORGANIZATOR, KTÓRY JUTRO GRA, ALE NIE MA SIEBIE W SKŁADZIE
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT e.organizer_id,
         'przypomnienie_o_meczu',
         coalesce(e.title, e.sport),
         'Jutro ' || to_char(e.event_time, 'HH24:MI') || ' · '
           || coalesce(e.field_name, e.custom_location_name, 'boisko')
           || ' · ' || (
             SELECT count(*) FROM event_participants x
              WHERE x.event_id = e.id AND x.pending_approval IS NOT TRUE
                AND x.rsvp <> 'maybe' AND x.is_reserve IS NOT TRUE
           ) || '/' || e.max_players || ' w składzie',
         e.id
    FROM events e
   WHERE e.event_date = v_dzis + 1
     AND e.status = 'active'
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = e.organizer_id
              AND n.event_id = e.id
              AND n.type = 'przypomnienie_o_meczu');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  -- C. PO MECZU — tylko organizator i tylko wtedy, gdy JEST co domknąć
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT e.organizer_id,
         'po_meczu_do_domkniecia',
         coalesce(e.title, e.sport),
         'Mecz rozegrany. ' || array_to_string(
           array_remove(ARRAY[
             CASE WHEN e.track_results
                   AND NOT EXISTS (SELECT 1 FROM match_results r WHERE r.event_id = e.id)
                  THEN 'Wpisz wynik' END,
             -- TU BYŁA POPRAWKA (`131`): odmiana zamiast twardego „osób".
             CASE WHEN e.cost_grosz > 0 AND (
                    SELECT count(*) FROM event_participants x
                     WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                       AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                       AND x.is_reserve IS NOT TRUE) > 0
                  THEN 'odhacz wpłaty — ' || odmien_nie_oddalo((
                    SELECT count(*)::int FROM event_participants x
                     WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                       AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                       AND x.is_reserve IS NOT TRUE)) END
           ], NULL), ', ') || '.',
         e.id
    FROM events e
   WHERE e.event_date = v_dzis - 1
     AND e.status = 'active'
     AND (
       (e.track_results AND NOT EXISTS (SELECT 1 FROM match_results r WHERE r.event_id = e.id))
       OR (e.cost_grosz > 0 AND EXISTS (
             SELECT 1 FROM event_participants x
              WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                AND x.is_reserve IS NOT TRUE))
     )
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = e.organizer_id
              AND n.event_id = e.id
              AND n.type = 'po_meczu_do_domkniecia');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  RETURN v_ile;
END;
$$;

REVOKE ALL ON FUNCTION wyslij_przypomnienia() FROM public;
REVOKE ALL ON FUNCTION wyslij_przypomnienia() FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Naprawa treści, które już wyszły
-- ---------------------------------------------------------------------------
-- Trzy powiadomienia zdążyły pójść ze złą odmianą, zanim to wyszło na jaw.
-- Push już poleciał i tego się nie cofnie, ale pod dzwonkiem te wiersze wiszą
-- dalej — a tam da się je poprawić. `UPDATE` jest bezpieczny: wyzwalacz
-- `trg_wyslij_push` (`102`) łapie wyłącznie `INSERT`, więc nikomu nie zabrzmi
-- telefon drugi raz (ta sama własność, na której opiera się `122`).
UPDATE notifications
   SET body = replace(body, '— 1 osób jeszcze nie oddało', '— 1 osoba jeszcze nie oddała')
 WHERE type = 'po_meczu_do_domkniecia'
   AND body LIKE '%— 1 osób jeszcze nie oddało%';

UPDATE notifications
   SET body = regexp_replace(body,
        '— ([2-4]) osób jeszcze nie oddało', '— \1 osoby jeszcze nie oddały')
 WHERE type = 'po_meczu_do_domkniecia'
   AND body ~ '— [2-4] osób jeszcze nie oddało'
   -- 12-14 zostają w dopełniaczu i NIE mogą wpaść w regułę wyżej.
   AND body !~ '— 1[2-4] osób jeszcze nie oddało';


-- ─────────────────────────────────────────────────────────────────────────
-- 132_wlasny_wpis_bez_awansu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 132 — uczestnik nie awansuje się sam
--
-- DLACZEGO. Polityka „Own participation update" (migracja `053`) brzmi
-- `auth.uid() = user_id` — „możesz zmieniać swój wiersz" — i nie mówi, KTÓRE
-- kolumny. Postgres nie umie zawęzić RLS do kolumn, więc „swój wiersz" znaczy
-- dziś wszystkie jego pola. Sprawdzone na bazie produkcyjnej, w transakcji
-- zakończonej ROLLBACK-iem: jeden UPDATE ustawia
-- `pending_approval = false, is_reserve = false, has_paid = true`
-- i baza aktualizuje wiersz. Bojo nie ma backendu — przeglądarka rozmawia
-- z PostgREST-em bezpośrednio, a klucz `anon` siedzi jawnie w paczce JS
-- (AGENTS.md), więc do takiego zapytania wystarczy konsola przeglądarki.
--
-- Co to łamie: akceptację zapisów (gracz wyciąga się z poczekalni sam),
-- twardy limit miejsc (rezerwowy przeskakuje kolejkę ponad `max_players`)
-- i rozliczenie (uczestnik odhacza sobie wpłatę).
--
-- Ta sama luka jest na INSERT: polityka „Join or organiser or delegate adds
-- guest" też dopuszcza `auth.uid() = user_id`, więc spreparowany wiersz omija
-- zahartowane `dolacz_do_meczu()` (migracja `078`), które jako jedyne liczy
-- `pending_approval` i `czy_na_rezerwe()` po stronie bazy.
--
-- DRUGA POŁOWA TEJ SAMEJ DZIURY NIE WYMAGA NICZYJEJ ZŁEJ WOLI. Ścieżka
-- „Obserwuję" → „Gram" (`confirmFromMaybe` w `lib/events.ts`) pytała bazę
-- o wolne miejsce i dopiero osobnym zapytaniem zapisywała `is_reserve=false`.
-- To jest dokładnie ten wyścig, który `dolacz_do_meczu()` już raz usunął dla
-- zwykłego „Dołącz" („między liczeniem a wstawianiem mogło wejść dwóch graczy
-- naraz i obaj dostawali to samo ostatnie miejsce"). Dwie osoby obserwujące
-- mecz z jednym wolnym miejscem, klikające w tej samej sekundzie, lądowały
-- obie w składzie. Ta migracja dokłada `potwierdz_udzial()`, czyli lustro
-- `dolacz_do_meczu()` dla tej ścieżki.
--
-- JAK ROZPOZNAJEMY ZAUFANEGO ROZMÓWCĘ. Wyzwalacz jest CELOWO bez
-- `SECURITY DEFINER`, więc `current_user` mówi, kto naprawdę pisze:
--   * zapis prosto z przeglądarki (PostgREST) → `authenticated` albo `anon`,
--   * zapis ze środka funkcji `SECURITY DEFINER` (wszystkie należą do
--     `postgres`) → `postgres`,
--   * funkcje brzegowe → `service_role`.
-- Sprawdzone empirycznie na produkcji: ten sam wyzwalacz widzi `authenticated`
-- przy bezpośrednim UPDATE i `postgres` w środku `sync_reserve_claim()`.
-- Dzięki temu NIE trzeba dotykać ani jednej istniejącej funkcji — nie ma jak
-- rozjechać ich treści przy przepisywaniu.
--
-- Migracja jest IDEMPOTENTNA (wzorzec z `118_rezerwa_czas_w_minutach.sql`):
-- można ją puścić drugi raz i nie zostawia stanu połowicznego.

-- ---------------------------------------------------------------------------
-- 1. Kto zarządza cudzym wpisem
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.czy_zarzadza_wpisem(p_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() = (SELECT organizer_id FROM events WHERE id = p_event_id)
      OR can_manage_squad(p_event_id)
      OR can_manage_payments(p_event_id)
      OR czy_admin();
$$;

-- ---------------------------------------------------------------------------
-- 2. Wyzwalacz
-- ---------------------------------------------------------------------------
-- Świadomie BEZ `SECURITY DEFINER` — patrz nagłówek. Wyjątki lecą z kodem
-- `insufficient_privilege` (42501), bo PostgREST tłumaczy go na HTTP 403,
-- a `supabase/test/rls.sql` łapie go istniejącym pomocnikiem
-- `_oczekuj_odmowe()`. Cisza byłaby tu najgorszą odpowiedzią: pułapka
-- „RLS po cichu unieważnia UPDATE" (AGENTS.md) polega właśnie na tym, że
-- odbity zapis wygląda jak udany.
CREATE OR REPLACE FUNCTION public.pilnuj_wlasnego_wpisu()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_wymaga boolean;
  v_org    uuid;
BEGIN
  -- Zaufani rozmówcy: funkcje SECURITY DEFINER (`postgres`), funkcje brzegowe
  -- (`service_role`), migracje i SQL Editor (superuser). Reguły niżej dotyczą
  -- wyłącznie tego, co przychodzi wprost z przeglądarki.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  -- Organizator, delegat i administrator — bez zmian, pełne uprawnienia.
  IF czy_zarzadza_wpisem(NEW.event_id) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- O tych polach decyduje BAZA, nie przeglądarka. Zamiast blokować surowy
    -- INSERT (co zepsułoby `joinEventMaybe()`), nadpisujemy je tą samą regułą,
    -- którą stosuje `dolacz_do_meczu()` — więc obie drogi dają ten sam wynik.
    SELECT require_approval, organizer_id
      INTO v_wymaga, v_org
      FROM events WHERE id = NEW.event_id;

    NEW.pending_approval := COALESCE(v_wymaga, false) AND auth.uid() IS DISTINCT FROM v_org;
    NEW.is_reserve := CASE
      -- „Obserwuję" nie zajmuje miejsca w składzie (patrz docs/domena.md).
      WHEN NEW.rsvp = 'maybe'   THEN true
      -- Poczekalnia nie jest rezerwą — tak samo liczy `dolacz_do_meczu()`.
      WHEN NEW.pending_approval THEN false
      ELSE czy_na_rezerwe(NEW.event_id, COALESCE(NEW.is_goalkeeper, false))
    END;
    NEW.has_paid        := false;
    NEW.paid_amount     := 0;
    NEW.is_captain      := false;
    NEW.team            := NULL;
    NEW.claim_offered_at := NULL;
    NEW.claim_passed    := false;
    RETURN NEW;
  END IF;

  -- UPDATE cudzego wiersza — takiej ścieżki nie ma.
  IF auth.uid() IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Nie możesz zmieniać cudzego wpisu'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.has_paid IS DISTINCT FROM OLD.has_paid
     OR NEW.paid_amount IS DISTINCT FROM OLD.paid_amount THEN
    RAISE EXCEPTION 'Wpłatę odhacza organizator'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.pending_approval IS DISTINCT FROM OLD.pending_approval THEN
    RAISE EXCEPTION 'Zapis akceptuje organizator'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.team IS DISTINCT FROM OLD.team
     OR NEW.is_captain IS DISTINCT FROM OLD.is_captain THEN
    RAISE EXCEPTION 'Drużyny i kapitanów ustawia organizator'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.event_id IS DISTINCT FROM OLD.event_id
     OR NEW.is_guest IS DISTINCT FROM OLD.is_guest
     OR NEW.added_by IS DISTINCT FROM OLD.added_by THEN
    RAISE EXCEPTION 'Tego pola nie zmienia się z aplikacji'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Rezerwa. Jedyne dozwolone samodzielne wyjście ze stanu „rezerwa" to
  -- PRZYJĘCIE STOJĄCEJ OFERTY zwolnionego miejsca — czyli dokładnie reguła
  -- „oferta, nie auto-awans" z docs/domena.md. Tędy przechodzi
  -- `acceptReserveClaim()`; wejście do składu z pominięciem oferty (dawne
  -- `confirmFromMaybe`) idzie teraz przez `potwierdz_udzial()` niżej.
  IF NEW.is_reserve IS DISTINCT FROM OLD.is_reserve THEN
    IF NOT (OLD.is_reserve
            AND NOT NEW.is_reserve
            AND OLD.claim_offered_at IS NOT NULL
            AND OLD.claim_passed IS NOT TRUE) THEN
      RAISE EXCEPTION 'Miejsce w składzie przydziela organizator albo oferta z rezerwy'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  -- Ofertę wystawia Bojo (`sync_reserve_claim`), nie gracz. Przepuścić wolno
  -- wyłącznie ofertę, która już stoi — to jest `declineReserveClaim()`.
  IF NEW.claim_offered_at IS DISTINCT FROM OLD.claim_offered_at
     AND NEW.claim_offered_at IS NOT NULL THEN
    RAISE EXCEPTION 'Ofertę miejsca wystawia Bojo'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.claim_passed IS DISTINCT FROM OLD.claim_passed
     AND NOT (OLD.claim_offered_at IS NOT NULL AND NEW.claim_passed) THEN
    RAISE EXCEPTION 'Nie ma oferty do przepuszczenia'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pilnuj_wlasnego_wpisu ON event_participants;
CREATE TRIGGER trg_pilnuj_wlasnego_wpisu
  BEFORE INSERT OR UPDATE ON event_participants
  FOR EACH ROW EXECUTE FUNCTION pilnuj_wlasnego_wpisu();

-- ---------------------------------------------------------------------------
-- 3. „Obserwuję" → „Gram" w jednej transakcji
-- ---------------------------------------------------------------------------
-- Lustro `dolacz_do_meczu()` (`078`) dla osoby, która JUŻ ma wiersz z
-- `rsvp = 'maybe'`. Liczenie pojemności i zapis muszą być jedną transakcją —
-- inaczej wraca wyścig opisany w nagłówku.
CREATE OR REPLACE FUNCTION public.potwierdz_udzial(
  p_uczestnik        uuid,
  p_bramkarz         boolean,
  p_metoda_platnosci text,
  p_karta_sportowa   boolean,
  p_dostawca_karty   text
)
RETURNS TABLE (is_reserve boolean, pending boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user     uuid := auth.uid();
  v_event    uuid;
  v_rsvp     text;
  v_odwolany boolean;
  v_rezerwa  boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Musisz być zalogowany, żeby potwierdzić udział';
  END IF;

  SELECT p.event_id, p.rsvp INTO v_event, v_rsvp
    FROM event_participants p
   WHERE p.id = p_uczestnik AND p.user_id = v_user;

  IF v_event IS NULL THEN
    RAISE EXCEPTION 'Nie ma takiego wpisu';
  END IF;
  IF v_rsvp IS DISTINCT FROM 'maybe' THEN
    RAISE EXCEPTION 'Ten wpis nie jest oznaczony jako „Obserwuję"';
  END IF;

  SELECT status = 'cancelled' INTO v_odwolany FROM events WHERE id = v_event;
  IF v_odwolany THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  -- Wygasłe oferty muszą przepaść ZANIM policzymy pojemność — ta sama
  -- kolejność co w `dolacz_do_meczu()`.
  PERFORM sync_reserve_claim(v_event);
  v_rezerwa := czy_na_rezerwe(v_event, COALESCE(p_bramkarz, false));

  UPDATE event_participants
     SET rsvp                 = 'yes',
         is_reserve           = v_rezerwa,
         is_goalkeeper        = COALESCE(p_bramkarz, false),
         payment_method       = p_metoda_platnosci,
         has_sports_card      = COALESCE(p_karta_sportowa, false),
         sports_card_provider = CASE WHEN p_karta_sportowa THEN p_dostawca_karty ELSE NULL END
   WHERE id = p_uczestnik;

  -- `pending` zawsze false: kto obserwował mecz, ma już wiersz w składzie,
  -- więc akceptacja zapisu została rozstrzygnięta przy dołączaniu.
  RETURN QUERY SELECT v_rezerwa, false;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.potwierdz_udzial(uuid, boolean, text, boolean, text) FROM anon;
GRANT  EXECUTE ON FUNCTION public.potwierdz_udzial(uuid, boolean, text, boolean, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. „Uczestnicy mogą dodawać gości" wreszcie działa
-- ---------------------------------------------------------------------------
-- ZNALEZIONE PRZY OKAZJI, sprawdzone na produkcji (transakcja + ROLLBACK):
-- przełącznik `allow_guest_adds` nie działał NIGDY. Polityka INSERT dopuszcza
-- `auth.uid() = user_id`, a wiersz gościa ma `user_id IS NULL`, więc warunek
-- wychodzi NULL; pozostałe gałęzie to organizator, delegat i admin. Uczestnik
-- widział pole „Dopisz osobę bez konta" (`EventDetailClient.tsx`, warunek
-- `!isOrganizer && !canManageSquad && event.allowGuestAdds`), wpisywał imię
-- i dostawał czerwony komunikat o polityce. Organizator włączał przełącznik,
-- aplikacja potwierdzała „Uczestnicy mogą teraz dodawać gości" — i to była
-- nieprawda.
--
-- Dokładamy WĄSKĄ gałąź: wiersz musi być gościem bez konta, dopisanym przez
-- osobę, która sama jest w składzie tego meczu, a mecz musi mieć włączony
-- przełącznik. `pending_approval` i `is_reserve` takiego wiersza i tak
-- przelicza wyzwalacz wyżej, więc tą drogą nie da się wejść do składu ponad
-- limit ani ominąć akceptacji (migracja `115`).
--
-- Warunek siedzi w funkcji `SECURITY DEFINER`, a nie wprost w polityce, bo
-- zagląda do `event_participants` — tej samej tabeli. Tak samo rozwiązane są
-- `can_manage_squad()` i `czy_czlonek_grupy()`.
CREATE OR REPLACE FUNCTION public.czy_moze_dopisac_goscia(p_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM events e
                  WHERE e.id = p_event_id AND e.allow_guest_adds)
     AND EXISTS (SELECT 1 FROM event_participants p
                  WHERE p.event_id = p_event_id
                    AND p.user_id = auth.uid()
                    AND NOT p.pending_approval);
$$;

DROP POLICY IF EXISTS "Join or organiser or delegate adds guest" ON event_participants;
CREATE POLICY "Join or organiser or delegate adds guest" ON event_participants
  FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    OR auth.uid() = (SELECT organizer_id FROM events WHERE id = event_participants.event_id)
    OR can_manage_squad(event_id)
    OR czy_admin()
    OR (is_guest AND user_id IS NULL AND added_by = auth.uid()
        AND czy_moze_dopisac_goscia(event_id))
  );


-- ─────────────────────────────────────────────────────────────────────────
-- 133_poczta_do_goscia.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 133 — poczta do gościa bez konta
--
-- DLACZEGO. Goście bez konta to ćwierć wszystkich wpisów w składach na
-- produkcji, a po odfiltrowaniu meczów testowych zespołu — 28 %. Z tego
-- większość zapisała się SAMA, podając imię i adres e-mail. Bojo nie wysyłało
-- na ten adres NICZEGO: sprawdzone we wszystkich czterech funkcjach brzegowych,
-- żadna nie czyta `guest_email`; w migracjach służył wyłącznie do deduplikacji
-- (`085`, `088`) i do powiadomienia ISTNIEJĄCEGO konta o tym samym adresie
-- (`084`). Adres był więc zbierany i nieużywany.
--
-- Co z tego wynikało dla organizatora: ćwierć jego składu nie dostawała ani
-- przypomnienia „jutro grasz" (`129` ma `p.user_id IS NOT NULL`), ani
-- wiadomości o ODWOŁANIU meczu (`070`, `116`), ani o zmianie terminu i warunków
-- (`065`, `114`) — bo wszystkie te wyzwalacze piszą do `notifications`, a tam
-- trzeba mieć konto. Jedyną kotwicą gościa był `localStorage` na jednym
-- telefonie: wyczyszczona przeglądarka = wpis nie do odzyskania. Skutki brał na
-- siebie organizator, bo skład kłamał w tej części, którą sam przyprowadził.
--
-- CZTERY POWODY WYSYŁKI, w tej kolejności — i kolejność jest tu istotą, nie
-- porządkiem alfabetycznym. Mail „załóż konto" wysłany jako PIERWSZY kontakt od
-- nadawcy, którego skrzynka nie zna, czyta się jak spam niezależnie od treści.
-- Ten sam mail po trzech, które były oczekiwane i przydatne, trafia w zupełnie
-- inny kontekst:
--   1. `zapis`         — potwierdzenie + link do własnego wpisu. To jest ta
--                        rzecz, która UZASADNIA pobieranie adresu.
--   2. `odwolanie` / `zmiana` — żeby nie przyjechał na boisko.
--   3. `jutro_grasz`   — dzień przed, razem z zadaniem cron.
--   4. `zaloz_konto`   — dzień po meczu, TYLKO gdy ten adres nadal nie ma konta.
--
-- WZORZEC: jeden do jednego jak `send-push` z migracji `102`, która działa na
-- produkcji. Konfiguracja w osobnej tabeli bez polityk (przez API nieczytelna),
-- `pg_net` do wywołania funkcji brzegowej, CICHE WYJŚCIE przy braku
-- konfiguracji i cały korpus w `EXCEPTION WHEN OTHERS` — kanał dodatkowy nie
-- może wywrócić operacji podstawowej, a operacją podstawową jest tu między
-- innymi ODWOŁANIE MECZU.
--
-- ISTNIEJĄCYCH FUNKCJI POWIADOMIEŃ NIE DOTYKAMY. Wysyłkę dokłada OSOBNY
-- wyzwalacz obok nich — z tego samego powodu, dla którego `132` nie przepisywała
-- siedmiu funkcji: każda przepisana linia to okazja, żeby coś zgubić (tak `074`
-- musiała naprawiać `get_player_stats` po `064`).
--
-- Migracja jest IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Konfiguracja (bliźniaczo jak `konfiguracja_push` z `102`)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS konfiguracja_poczty (
  klucz   TEXT PRIMARY KEY,
  wartosc TEXT NOT NULL
);
ALTER TABLE konfiguracja_poczty ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON konfiguracja_poczty FROM anon, authenticated;

-- Ślad wysyłek: `notifications` wymaga konta, więc gość nie ma tam czego
-- szukać. Tabela jest jednocześnie kluczem idempotencji — zadanie cron potrafi
-- wystartować dwa razy, a dwa identyczne maile to już nie „zmiana w meczu",
-- tylko spam.
CREATE TABLE IF NOT EXISTS maile_goscia (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uczestnik_id UUID NOT NULL REFERENCES event_participants(id) ON DELETE CASCADE,
  powod       TEXT NOT NULL,
  dzien       DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')::date,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (uczestnik_id, powod, dzien)
);
ALTER TABLE maile_goscia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON maile_goscia FROM anon, authenticated;

-- `pg_net` jest na Supabase, ale NIE ma go na gołym Postgresie, na którym
-- `scripts/baza-testowa.sh` sprawdza migracje od zera. Ten sam blok co w `102`.
CREATE SCHEMA IF NOT EXISTS extensions;
DO $pgnet$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_net niedostępny (%) — poczta do gości nie będzie wysyłana z tej bazy', SQLERRM;
END
$pgnet$;

-- ---------------------------------------------------------------------------
-- 2. Wysyłka
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wyslij_mail_do_goscia(p_uczestnik UUID, p_powod TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
  v_w      RECORD;
BEGIN
  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  -- Brak konfiguracji = kanał jeszcze niewłączony. Wychodzimy CICHO: wyjątek
  -- tutaj wywróciłby operację, przy której jesteśmy wołani.
  IF v_url IS NULL OR v_sekret IS NULL THEN RETURN; END IF;

  SELECT p.id, p.name, p.guest_email, p.claim_token, p.is_reserve, p.pending_approval,
         e.id AS event_id, e.title, e.sport, e.event_date, e.event_time, e.status,
         coalesce(e.field_name, e.custom_location_name) AS miejsce,
         e.cost_grosz
    INTO v_w
    FROM event_participants p
    JOIN events e ON e.id = p.event_id
   WHERE p.id = p_uczestnik
     AND p.is_guest
     AND p.guest_email IS NOT NULL
     AND p.claimed_at IS NULL;   -- wpis przejęty ma już konto, więc ma dzwonek

  IF v_w.id IS NULL THEN RETURN; END IF;

  -- Idempotencja: jeden powód, na jeden wpis, na dobę.
  BEGIN
    INSERT INTO maile_goscia (uczestnik_id, powod) VALUES (p_uczestnik, p_powod);
  EXCEPTION WHEN unique_violation THEN
    RETURN;
  END;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod',      p_powod,
      'email',      v_w.guest_email,
      'imie',       v_w.name,
      'event_id',   v_w.event_id,
      'tytul',      coalesce(v_w.title, v_w.sport),
      'data',       to_char(v_w.event_date, 'DD.MM.YYYY'),
      'godzina',    to_char(v_w.event_time, 'HH24:MI'),
      'miejsce',    v_w.miejsce,
      'koszt_grosz', v_w.cost_grosz,
      'na_rezerwie', v_w.is_reserve,
      'token',      v_w.claim_token
    )
  );
EXCEPTION WHEN OTHERS THEN
  -- Ta sama zasada co przy braku konfiguracji, ale dla awarii `pg_net`.
  RETURN;
END;
$$;

REVOKE EXECUTE ON FUNCTION wyslij_mail_do_goscia(UUID, TEXT) FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Powód 1 — potwierdzenie zaraz po zapisie
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION powiadom_goscia_o_zapisie()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.is_guest AND NEW.guest_email IS NOT NULL AND NEW.claimed_at IS NULL THEN
    PERFORM wyslij_mail_do_goscia(NEW.id, 'zapis');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_goscia_o_zapisie ON event_participants;
CREATE TRIGGER trg_powiadom_goscia_o_zapisie
  AFTER INSERT ON event_participants
  FOR EACH ROW EXECUTE FUNCTION powiadom_goscia_o_zapisie();

-- ---------------------------------------------------------------------------
-- 4. Powód 2 — odwołanie meczu i zmiana warunków
-- ---------------------------------------------------------------------------
-- OSOBNY wyzwalacz obok `trg_powiadom_o_odwolaniu` (`070`),
-- `trg_powiadom_o_zmianie_terminu` (`065`) i `trg_powiadom_o_zmianie_warunkow`
-- (`114`) — te zostają nietknięte.
CREATE OR REPLACE FUNCTION powiadom_gosci_o_zmianie_meczu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_powod TEXT;
  v_g     RECORD;
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
    v_powod := 'odwolanie';
  ELSIF NEW.status <> 'cancelled'
        AND (NEW.event_date IS DISTINCT FROM OLD.event_date
          OR NEW.event_time IS DISTINCT FROM OLD.event_time
          OR NEW.field_name IS DISTINCT FROM OLD.field_name
          OR NEW.custom_location_name IS DISTINCT FROM OLD.custom_location_name
          OR NEW.cost_grosz IS DISTINCT FROM OLD.cost_grosz) THEN
    v_powod := 'zmiana';
  ELSE
    RETURN NEW;
  END IF;

  FOR v_g IN
    SELECT p.id FROM event_participants p
     WHERE p.event_id = NEW.id AND p.is_guest
       AND p.guest_email IS NOT NULL AND p.claimed_at IS NULL
  LOOP
    PERFORM wyslij_mail_do_goscia(v_g.id, v_powod);
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_gosci_o_zmianie_meczu ON events;
CREATE TRIGGER trg_powiadom_gosci_o_zmianie_meczu
  AFTER UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION powiadom_gosci_o_zmianie_meczu();

-- ---------------------------------------------------------------------------
-- 5. Powody 3 i 4 — zadanie cron
-- ---------------------------------------------------------------------------
-- Osobna funkcja obok `wyslij_przypomnienia()` (`129`), a nie dopisek w środku
-- niej: tamta ma ~150 linii logiki, której ta zmiana nie dotyczy.
-- Czas liczony `AT TIME ZONE 'Europe/Warsaw'` — baza stoi na UTC (`130`).
CREATE OR REPLACE FUNCTION wyslij_maile_do_gosci()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_g   RECORD;
  v_ile INTEGER := 0;
BEGIN
  -- 3. „Jutro grasz" — tylko ci z miejscem w składzie: rezerwa i poczekalnia
  --    jeszcze nie wiedzą, czy grają, więc przypomnienie byłoby myląca.
  FOR v_g IN
    SELECT p.id
      FROM event_participants p
      JOIN events e ON e.id = p.event_id
     WHERE p.is_guest AND p.guest_email IS NOT NULL AND p.claimed_at IS NULL
       AND NOT p.is_reserve AND NOT p.pending_approval
       AND e.status = 'active'
       AND e.event_date = (dzis_pl() + 1)
  LOOP
    PERFORM wyslij_mail_do_goscia(v_g.id, 'jutro_grasz');
    v_ile := v_ile + 1;
  END LOOP;

  -- 4. „Załóż konto" — dzień PO meczu i tylko wtedy, gdy ten adres nadal nie ma
  --    konta w Bojo. Ten sam kształt sprawdzenia co w `084`.
  FOR v_g IN
    SELECT p.id
      FROM event_participants p
      JOIN events e ON e.id = p.event_id
     WHERE p.is_guest AND p.guest_email IS NOT NULL AND p.claimed_at IS NULL
       AND NOT p.is_reserve AND NOT p.pending_approval
       AND e.status = 'active'
       AND e.event_date = (dzis_pl() - 1)
       AND NOT EXISTS (
         SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(p.guest_email)
       )
  LOOP
    PERFORM wyslij_mail_do_goscia(v_g.id, 'zaloz_konto');
    v_ile := v_ile + 1;
  END LOOP;

  RETURN v_ile;
END;
$$;

REVOKE EXECUTE ON FUNCTION wyslij_maile_do_gosci() FROM anon, authenticated;

-- Zadanie cron zakładane warunkowo — wzorem `073` i `129`.
DO $cron$
BEGIN
  PERFORM cron.schedule('bojo-maile-gosci', '10 16 * * *', 'SELECT wyslij_maile_do_gosci();');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron niedostępny (%) — wołaj wyslij_maile_do_gosci() ręcznie', SQLERRM;
END
$cron$;


-- ─────────────────────────────────────────────────────────────────────────
-- 134_mail_powitalny.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 134 — mail powitalny po założeniu konta
--
-- DLACZEGO. Bojo nie odzywało się do nowego użytkownika ANI RAZU — i nie jest to
-- przenośnia. W ustawieniach Supabase „Confirm email” jest WYŁĄCZONE, więc
-- nie wychodzi nawet prośba o potwierdzenie adresu; przy Google nie ma jej
-- z definicji. Człowiek zakłada konto, widzi pustą listę swoich meczów i nie ma
-- skąd wiedzieć, że najkrótsza droga do gry prowadzi przez stworzenie własnego
-- meczu i wysłanie jednego linku, a nie przez czekanie, aż ktoś w okolicy
-- otworzy grę.
--
-- KIEDY. Wyzwalacz reaguje na POTWIERDZONY adres: na `INSERT` z wypełnionym
-- `email_confirmed_at` albo na przejście tej kolumny z NULL na wartość.
--
-- Przy DZISIEJSZYCH ustawieniach („Confirm email” wyłączone) adres jest
-- potwierdzony już przy zakładaniu konta — i dla hasła, i dla Google — więc mail
-- idzie natychmiast, obiema drogami. Warunek nie jest przez to zbędny: gdyby
-- „Confirm email” kiedykolwiek zostało włączone, powitanie samo z siebie
-- przesunie się za potwierdzenie, zamiast przychodzić RÓWNOLEGLE z prośbą
-- o nie — dwie wiadomości naraz, z których jedna prosi o działanie, a druga
-- udaje, że wszystko gotowe. Witalibyśmy też kogoś, kto konta może nigdy nie
-- potwierdzić. Jeden warunek obsługuje więc obie konfiguracje i żadna zmiana
-- w panelu Supabase nie wymaga tknięcia tego kodu.
--
-- UBOCZNY SKUTEK WYŁĄCZONEGO POTWIERDZANIA, o którym trzeba wiedzieć: skoro
-- adresu nikt nie weryfikuje, da się założyć konto na CUDZY adres — i powitanie
-- pójdzie do kogoś, kto o nie nie prosił. To jest własność tego ustawienia,
-- nie tego maila; wraz z włączeniem „Confirm email” znika samo.
--
-- LEDGER UOGÓLNIONY. `maile_goscia` (migracja `133`) trzymała ślad wysyłek do
-- gości, kluczem po wpisie w składzie. Powitanie nie ma wpisu w składzie —
-- ma konto. Zamiast drugiej, prawie identycznej tabeli: `maile_wyslane`
-- z DWOMA możliwymi kluczami i warunkiem, że dokładnie jeden jest wypełniony.
-- Rename jest bezpieczny: tabelę czyta wyłącznie `wyslij_mail_do_goscia()`,
-- poprawiana niżej w tej samej migracji, a na produkcji jest pusta (kanał
-- pocztowy nie był jeszcze włączony).
--
-- Migracja jest IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Jeden dziennik wysyłek zamiast dwóch
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
              WHERE table_schema = 'public' AND table_name = 'maile_goscia')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables
              WHERE table_schema = 'public' AND table_name = 'maile_wyslane') THEN
    ALTER TABLE maile_goscia RENAME TO maile_wyslane;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS maile_wyslane (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uczestnik_id UUID REFERENCES event_participants(id) ON DELETE CASCADE,
  powod        TEXT NOT NULL,
  dzien        DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')::date,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE maile_wyslane ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON maile_wyslane FROM anon, authenticated;

ALTER TABLE maile_wyslane ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE maile_wyslane ALTER COLUMN uczestnik_id DROP NOT NULL;

-- Dokładnie jeden klucz — inaczej wiersz nie mówi, czyj jest.
ALTER TABLE maile_wyslane DROP CONSTRAINT IF EXISTS maile_wyslane_jeden_klucz;
ALTER TABLE maile_wyslane ADD CONSTRAINT maile_wyslane_jeden_klucz
  CHECK (num_nonnulls(uczestnik_id, user_id) = 1);

-- Idempotencja osobno dla obu kluczy: `UNIQUE` na kolumnach z NULL-ami nie
-- działa (NULL nie równa się NULL), więc dwa indeksy częściowe.
ALTER TABLE maile_wyslane DROP CONSTRAINT IF EXISTS maile_goscia_uczestnik_id_powod_dzien_key;
CREATE UNIQUE INDEX IF NOT EXISTS maile_wyslane_uczestnik
  ON maile_wyslane (uczestnik_id, powod, dzien) WHERE uczestnik_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS maile_wyslane_konto
  ON maile_wyslane (user_id, powod) WHERE user_id IS NOT NULL;
-- Powitanie bez `dzien` w kluczu: ma pójść RAZ w życiu konta, nie raz dziennie.

-- ---------------------------------------------------------------------------
-- 2. Wysyłka do gościa — ta sama treść, nowa nazwa tabeli
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wyslij_mail_do_goscia(p_uczestnik UUID, p_powod TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
  v_w      RECORD;
BEGIN
  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN RETURN; END IF;

  SELECT p.id, p.name, p.guest_email, p.claim_token, p.is_reserve,
         e.id AS event_id, e.title, e.sport, e.event_date, e.event_time,
         coalesce(e.field_name, e.custom_location_name) AS miejsce, e.cost_grosz
    INTO v_w
    FROM event_participants p
    JOIN events e ON e.id = p.event_id
   WHERE p.id = p_uczestnik AND p.is_guest
     AND p.guest_email IS NOT NULL AND p.claimed_at IS NULL;
  IF v_w.id IS NULL THEN RETURN; END IF;

  BEGIN
    INSERT INTO maile_wyslane (uczestnik_id, powod) VALUES (p_uczestnik, p_powod);
  EXCEPTION WHEN unique_violation THEN
    RETURN;
  END;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod', p_powod, 'email', v_w.guest_email, 'imie', v_w.name,
      'event_id', v_w.event_id, 'tytul', coalesce(v_w.title, v_w.sport),
      'data', to_char(v_w.event_date, 'DD.MM.YYYY'),
      'godzina', to_char(v_w.event_time, 'HH24:MI'),
      'miejsce', v_w.miejsce, 'koszt_grosz', v_w.cost_grosz,
      'na_rezerwie', v_w.is_reserve, 'token', v_w.claim_token
    )
  );
EXCEPTION WHEN OTHERS THEN
  RETURN;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Powitanie
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wyslij_mail_powitalny(p_user UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
  v_email  TEXT;
  v_imie   TEXT;
BEGIN
  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN RETURN; END IF;

  -- Imię tą samą drogą co `handle_new_user()` (`022`) — trzy pola, bo Google
  -- i rejestracja hasłem wpisują je pod różnymi nazwami. Gdy nie ma żadnego,
  -- mail wita bez imienia; „Cześć null!" byłoby gorsze niż samo „Cześć!".
  SELECT u.email,
         nullif(btrim(coalesce(
           u.raw_user_meta_data ->> 'display_name',
           u.raw_user_meta_data ->> 'full_name',
           u.raw_user_meta_data ->> 'name', '')), '')
    INTO v_email, v_imie
    FROM auth.users u WHERE u.id = p_user;

  IF v_email IS NULL THEN RETURN; END IF;

  BEGIN
    INSERT INTO maile_wyslane (user_id, powod) VALUES (p_user, 'powitanie');
  EXCEPTION WHEN unique_violation THEN
    RETURN;   -- raz w życiu konta
  END;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object('powod', 'powitanie', 'email', v_email, 'imie', v_imie)
  );
EXCEPTION WHEN OTHERS THEN
  RETURN;
END;
$$;

REVOKE EXECUTE ON FUNCTION wyslij_mail_powitalny(UUID) FROM anon, authenticated;

-- Wyzwalacz łapie OBA przypadki jednym warunkiem: Google potwierdza adres już
-- przy wstawieniu wiersza, rejestracja hasłem dopiero przy kliknięciu w link.
CREATE OR REPLACE FUNCTION powitaj_nowe_konto()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.email_confirmed_at IS NULL) THEN
    PERFORM wyslij_mail_powitalny(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powitaj_nowe_konto ON auth.users;
CREATE TRIGGER trg_powitaj_nowe_konto
  AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION powitaj_nowe_konto();


-- ─────────────────────────────────────────────────────────────────────────
-- 135_wygasla_oferta_na_koniec_kolejki.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 135 — wygasła oferta wraca na koniec kolejki; odpuszczenie nadal wypada
--
-- DLACZEGO. Bojo obiecywało rezerwowemu coś, czego baza nie dotrzymywała.
-- Okno „Odpuszczasz to miejsce?" mówiło wprost:
--
--     „Zostajesz na rezerwie, ale za nią — kolejna oferta przyjdzie dopiero,
--      gdy zwolni się następne miejsce."
--
-- a `declineReserveClaim()` ustawiało `claim_passed = true`, natomiast
-- `sync_reserve_claim()` szuka kandydata z `claim_passed = false`. Kolejnej
-- oferty NIE BYŁO NIGDY — flagę zerowała wyłącznie ręczna akcja organizatora.
--
-- Gorsza połowa tego samego błędu NIE WYMAGAŁA ŻADNEJ DECYZJI GRACZA:
-- wygaśnięcie oferty (migracja `118`) ustawiało DOKŁADNIE TO SAMO pole. Kto nie
-- zdążył odpowiedzieć w oknie (domyślnie 3 h) — bo spał, pracował albo nie miał
-- zasięgu — wypadał z kolejki na zawsze, bez jednego słowa. Organizator tracił
-- rezerwowego po jednym nieodebranym powiadomieniu i nie miał jak się o tym
-- dowiedzieć.
--
-- DECYZJA WŁAŚCICIELA (2026-09-08): to są DWIE RÓŻNE RZECZY i mają dawać różny
-- skutek.
--   * „Odpuszczam" — świadoma odmowa. Wypada z kolejki. `claim_passed` zostaje
--     dokładnie tym, czym był, i dotyczy odtąd WYŁĄCZNIE tego przypadku.
--   * Wygaśnięcie — brak odpowiedzi, nie odmowa. Ląduje na KOŃCU kolejki, ale
--     zostaje w grze.
--
-- JAK. Nowa kolumna `oferta_wygasla_at` zamiast dociążania `claim_passed`
-- drugim znaczeniem. Kolejność kolejki:
--
--     ORDER BY (oferta_wygasla_at IS NOT NULL), oferta_wygasla_at, zapisano_at
--
-- czyli: najpierw nigdy nieominięci w kolejności zapisu, za nimi ominięci —
-- a wśród nich ten, którego ominięto NAJDAWNIEJ (czeka najdłużej). Ponowne
-- wygaśnięcie odsuwa dalej, więc kolejka nie zapętla się na jednej osobie.
--
-- CISZA PRZY WYGAŚNIĘCIU TEŻ BYŁA BŁĘDEM. Gracz nie dostawał niczego. Nowy typ
-- powiadomienia `oferta_wygasla` mówi, co się stało i że kolejka trwa.
--
-- PRZY OKAZJI, DRUGA NIEPRAWDA (`076`): `powiadom_o_odrzuceniu_prosby()`
-- sprawdzało tylko `OLD.pending_approval` i `OLD.user_id`, a NIE sprawdzało,
-- KTO usuwa wiersz. Przycisk „Anuluj" w banerze „Oczekujesz na akceptację"
-- woła ten sam DELETE co odrzucenie przez organizatora, więc gracz, który sam
-- wycofał prośbę, dostawał do dzwonka i na telefon: „Organizator nie przyjął
-- Twojej prośby". Bojo obciążało organizatora decyzją, której nie podjął.
--
-- MIGRACJA JEST IDEMPOTENTNA (wzorzec `118`). Backfill zbędny: na produkcji jest
-- dziś jeden wiersz z `claim_passed` i zero stojących ofert.

-- ---------------------------------------------------------------------------
-- 1. Kolumna
-- ---------------------------------------------------------------------------
ALTER TABLE event_participants
  ADD COLUMN IF NOT EXISTS oferta_wygasla_at TIMESTAMPTZ;

COMMENT ON COLUMN event_participants.oferta_wygasla_at IS
  'Kiedy ostatnio WYGASŁA oferta zwolnionego miejsca (brak odpowiedzi w czasie z reserve_claim_minutes). Odsuwa na koniec kolejki rezerwowej, ale w niej zostawia. NIE mylić z claim_passed, które znaczy świadome „Odpuszczam" i wypada z kolejki na stałe.';

-- Kolejka czyta te kolumny przy każdym wejściu na stronę meczu.
CREATE INDEX IF NOT EXISTS idx_uczestnicy_kolejka_rezerwy
  ON event_participants (event_id, is_reserve, claim_passed, oferta_wygasla_at, zapisano_at)
  WHERE is_reserve = true;

-- ---------------------------------------------------------------------------
-- 2. sync_reserve_claim — ciało z `130`, zmienione w trzech miejscach:
--    wygaśnięcie, kolejność kolejki, powiadomienie o wygaśnięciu
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_minutes smallint; v_started boolean; v_title text; v_sport text;
  v_gk_enabled boolean;
  v_czas text;
  v_next_id uuid; v_next_user uuid;
BEGIN
  SELECT reserve_claim_minutes, goalkeepers_enabled,
         (event_date + event_time)::timestamp <= teraz_pl() OR status = 'cancelled',
         coalesce(title, sport), sport
    INTO v_minutes, v_gk_enabled, v_started, v_title, v_sport
    FROM events WHERE id = p_event_id;

  IF v_minutes IS NULL OR v_started THEN RETURN; END IF;

  v_czas := CASE
    WHEN v_minutes < 60 THEN v_minutes || ' min.'
    WHEN v_minutes % 60 = 0 THEN (v_minutes / 60) || ' godz.'
    ELSE (v_minutes / 60) || ' godz. ' || (v_minutes % 60) || ' min.'
  END;

  -- WYGAŚNIĘCIE. Było: `claim_passed = true`, czyli to samo co świadome
  -- „Odpuszczam" — i wypadnięcie z kolejki na zawsze za nieodebrany telefon.
  -- Jest: znacznik czasu, który odsuwa na koniec kolejki. I powiadomienie,
  -- bo dotąd znikało się stąd w całkowitej ciszy.
  WITH wygasle AS (
    UPDATE event_participants
       SET oferta_wygasla_at = now(), claim_offered_at = NULL
     WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL
       AND claim_offered_at + (v_minutes || ' minutes')::interval <= now()
    RETURNING user_id
  )
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT user_id, 'oferta_wygasla', v_title,
         'Czas na przyjęcie miejsca minął, więc poszło do kolejnej osoby. '
         || 'Zostajesz na liście rezerwowej, na jej końcu — przy następnym '
         || 'zwolnionym miejscu dostaniesz kolejną ofertę.',
         p_event_id
    FROM wygasle WHERE user_id IS NOT NULL;

  IF NOT czy_na_rezerwe(p_event_id, false) THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = false
     -- Nigdy nieominięci najpierw, w kolejności zapisu. Za nimi ominięci —
     -- najdawniej ominięty pierwszy, bo czeka najdłużej.
     ORDER BY (oferta_wygasla_at IS NOT NULL), oferta_wygasla_at, zapisano_at
     LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', v_title,
              'Zwolniło się miejsce. Masz ' || v_czas || ' na przyjęcie.', p_event_id);
    END IF;
  END IF;

  IF czy_na_rezerwe(p_event_id, true) IS FALSE THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND user_id IS NOT NULL AND is_goalkeeper = true
     ORDER BY (oferta_wygasla_at IS NOT NULL), oferta_wygasla_at, zapisano_at
     LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      INSERT INTO notifications (user_id, type, title, body, event_id)
      VALUES (v_next_user, 'reserve_claim_offered', v_title,
              'Zwolniło się miejsce dla bramkarza. Masz ' || v_czas || ' na przyjęcie.', p_event_id);
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. `oferta_wygasla_at` ustawia Bojo, nie przeglądarka
-- ---------------------------------------------------------------------------
-- Dopisek do wyzwalacza z migracji `132`. Bez tego gracz mógłby wyzerować sobie
-- znacznik jednym UPDATE-em z konsoli i wrócić na początek kolejki — klucz
-- `anon` siedzi jawnie w paczce JS (AGENTS.md), więc to nie jest teoria.
-- Reszta ciała bez zmian względem `132`.
CREATE OR REPLACE FUNCTION public.pilnuj_wlasnego_wpisu()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_wymaga boolean;
  v_org    uuid;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF czy_zarzadza_wpisem(NEW.event_id) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT require_approval, organizer_id
      INTO v_wymaga, v_org
      FROM events WHERE id = NEW.event_id;

    NEW.pending_approval := COALESCE(v_wymaga, false) AND auth.uid() IS DISTINCT FROM v_org;
    NEW.is_reserve := CASE
      WHEN NEW.rsvp = 'maybe'   THEN true
      WHEN NEW.pending_approval THEN false
      ELSE czy_na_rezerwe(NEW.event_id, COALESCE(NEW.is_goalkeeper, false))
    END;
    NEW.has_paid        := false;
    NEW.paid_amount     := 0;
    NEW.is_captain      := false;
    NEW.team            := NULL;
    NEW.claim_offered_at := NULL;
    NEW.claim_passed    := false;
    NEW.oferta_wygasla_at := NULL;
    RETURN NEW;
  END IF;

  IF auth.uid() IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Nie możesz zmieniać cudzego wpisu'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.has_paid IS DISTINCT FROM OLD.has_paid
     OR NEW.paid_amount IS DISTINCT FROM OLD.paid_amount THEN
    RAISE EXCEPTION 'Wpłatę odhacza organizator'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.pending_approval IS DISTINCT FROM OLD.pending_approval THEN
    RAISE EXCEPTION 'Zapis akceptuje organizator'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.team IS DISTINCT FROM OLD.team
     OR NEW.is_captain IS DISTINCT FROM OLD.is_captain THEN
    RAISE EXCEPTION 'Drużyny i kapitanów ustawia organizator'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.event_id IS DISTINCT FROM OLD.event_id
     OR NEW.is_guest IS DISTINCT FROM OLD.is_guest
     OR NEW.added_by IS DISTINCT FROM OLD.added_by THEN
    RAISE EXCEPTION 'Tego pola nie zmienia się z aplikacji'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- NOWE: miejsce w kolejce po wygasłej ofercie. Ustawia je wyłącznie
  -- `sync_reserve_claim()` (`SECURITY DEFINER`, czyli `postgres`), więc każda
  -- zmiana przychodząca wprost z przeglądarki jest próbą przeskoczenia kolejki.
  IF NEW.oferta_wygasla_at IS DISTINCT FROM OLD.oferta_wygasla_at THEN
    RAISE EXCEPTION 'Miejsce w kolejce rezerwowej ustala Bojo'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.is_reserve IS DISTINCT FROM OLD.is_reserve THEN
    IF NOT (OLD.is_reserve
            AND NOT NEW.is_reserve
            AND OLD.claim_offered_at IS NOT NULL
            AND OLD.claim_passed IS NOT TRUE) THEN
      RAISE EXCEPTION 'Miejsce w składzie przydziela organizator albo oferta z rezerwy'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF NEW.claim_offered_at IS DISTINCT FROM OLD.claim_offered_at
     AND NEW.claim_offered_at IS NOT NULL THEN
    RAISE EXCEPTION 'Ofertę miejsca wystawia Bojo'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.claim_passed IS DISTINCT FROM OLD.claim_passed
     AND NOT (OLD.claim_offered_at IS NOT NULL AND NEW.claim_passed) THEN
    RAISE EXCEPTION 'Nie ma oferty do przepuszczenia'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pilnuj_wlasnego_wpisu ON event_participants;
CREATE TRIGGER trg_pilnuj_wlasnego_wpisu
  BEFORE INSERT OR UPDATE ON event_participants
  FOR EACH ROW EXECUTE FUNCTION pilnuj_wlasnego_wpisu();

-- ---------------------------------------------------------------------------
-- 4. Anulowanie WŁASNEJ prośby to nie odrzucenie przez organizatora
-- ---------------------------------------------------------------------------
-- Ciało z `076`, dołożony jeden warunek. `auth.uid()` jest tu wiarygodne:
-- wyzwalacz jest `SECURITY DEFINER`, ale `auth.uid()` czyta ustawienie sesji
-- PostgREST-a, czyli tożsamość TEGO, kto wysłał żądanie.
CREATE OR REPLACE FUNCTION powiadom_o_odrzuceniu_prosby()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tytul TEXT; v_data DATE; v_godz TIME;
BEGIN
  IF OLD.pending_approval IS NOT TRUE OR OLD.user_id IS NULL THEN RETURN OLD; END IF;

  -- Gracz wycofał prośbę sam (przycisk „Anuluj" w banerze „Oczekujesz na
  -- akceptację" woła ten sam DELETE co odrzucenie przez organizatora).
  -- Powiadomienie „Organizator nie przyjął Twojej prośby" byłoby wtedy
  -- nieprawdą — i to nieprawdą obciążającą organizatora.
  IF auth.uid() IS NOT DISTINCT FROM OLD.user_id THEN RETURN OLD; END IF;

  SELECT coalesce(title, sport), event_date, event_time INTO v_tytul, v_data, v_godz
    FROM events WHERE id = OLD.event_id;
  INSERT INTO notifications (user_id, type, title, body, event_id)
  VALUES (OLD.user_id, 'prosba_odrzucona', 'Prośba o dołączenie odrzucona',
    'Organizator nie przyjął Twojej prośby o dołączenie do meczu: ' || coalesce(v_tytul,'mecz')
      || ' — ' || to_char(v_data,'DD.MM') || ', godz. ' || to_char(v_godz,'HH24:MI') || '.',
    OLD.event_id);
  RETURN OLD;
END; $$;

DROP TRIGGER IF EXISTS trg_powiadom_o_odrzuceniu_prosby ON event_participants;
CREATE TRIGGER trg_powiadom_o_odrzuceniu_prosby
  BEFORE DELETE ON event_participants
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_odrzuceniu_prosby();


-- ─────────────────────────────────────────────────────────────────────────
-- 136_push_prowadzi_tam_co_dzwonek.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 136 — push do przejęcia wpisu gościa prowadził w inne miejsce niż dzwonek
--
-- DLACZEGO. Powiadomienie `niepotwierdzony_wpis_goscia` (migracja `084`) mówi
-- „Potwierdź, że to Ty" i ma prowadzić na `/gracz/przejmij/{token}` — jedyną
-- stronę, na której da się to zrobić. Dzwonek tak właśnie robi
-- (`celPowiadomienia()` w `lib/notifications.ts` czyta `notifications.claim_token`).
--
-- PUSH NIE MÓGŁ. Wyzwalacz z migracji `119` wkłada do ładunku siedem pól i NIE
-- MA WŚRÓD NICH `claim_token`, więc `adresPowiadomienia()` w funkcji brzegowej
-- widziała tylko `event_id` i odsyłała na stronę meczu — gdzie żadnego przycisku
-- potwierdzenia nie ma. Komentarz w `send-push/index.ts` deklaruje przy tym
-- wprost: „powiadomienie na telefonie ma otwierać dokładnie to samo miejsce co
-- powiadomienie w aplikacji". Tu tego nie robiło.
--
-- Kogo to dotyczy: osoby, którą organizator dopisał ręcznie i która ma już konto
-- w Bojo na tym adresie. Czyli dokładnie tej, którą próbujemy zamienić z gościa
-- w użytkownika — a więc ruchu, na którym stoi cała faza 1.
--
-- Ładunek rośnie o jedno pole; funkcja brzegowa ignoruje nieznane pola, więc
-- kolejność wdrożenia (migracja przed funkcją czy odwrotnie) nie ma znaczenia.
--
-- Migracja jest IDEMPOTENTNA — `CREATE OR REPLACE` na jednej funkcji.

-- Ciało skopiowane z `119` (ostatnia definicja) — zmieniona WYŁĄCZNIE jedna
-- linia `jsonb_build_object`, dokładająca `'claim_token', NEW.claim_token`.
-- Ten sam wzorzec, którym `119` dokładało `'id'`: przepisywanie funkcji od nowa
-- to okazja, żeby coś zgubić.
CREATE OR REPLACE FUNCTION wyslij_push_po_powiadomieniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
BEGIN
  -- Ustawienia sprawdzamy PIERWSZE: to najtańszy sposób na niewysłanie.
  IF EXISTS (
    SELECT 1 FROM profiles p
     WHERE p.id = NEW.user_id AND NEW.type = ANY(p.push_wylaczone)
  ) THEN
    RETURN NEW;
  END IF;

  SELECT wartosc INTO v_url    FROM konfiguracja_push WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_push WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-bojo-sekret', v_sekret
    ),
    body    := jsonb_build_object(
      'id',       NEW.id,
      'user_id',  NEW.user_id,
      'tytul',    NEW.title,
      'tresc',    NEW.body,
      'typ',      NEW.type,
      'event_id', NEW.event_id,
      'group_id', NEW.group_id,
      -- NOWE. Bez tego pola push „Potwierdź, że to Ty" lądował na stronie
      -- meczu, na której nie ma czego potwierdzić.
      'claim_token', NEW.claim_token
    )
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Kanał dodatkowy nie może wywrócić zapisu powiadomienia w aplikacji.
  RETURN NEW;
END;
$$;

-- Wyzwalacza NIE ruszamy: `CREATE OR REPLACE FUNCTION` podmienia ciało pod
-- istniejącym wyzwalaczem, a `DROP TRIGGER` + `CREATE` byłoby tu jedynie
-- dodatkową okazją do rozjazdu nazwy.


-- ─────────────────────────────────────────────────────────────────────────
-- 137_poczta_dociera_do_goscia.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 137 — poczta do gościa mówi prawdę i dociera tam, gdzie obiecała
--
-- Trzy dziury w kanale z migracji `133`, wszystkie o tym samym: Bojo pisało do
-- gościa bez konta rzeczy, których nie dotrzymywało, albo nie pisało wcale.
--
-- 1. „MASZ MIEJSCE W SKŁADZIE" DO KOGOŚ, KTO GO NIE MA.
--    `dolacz_do_meczu_jako_goscie()` (`115`) ustawia przy meczu z akceptacją
--    `pending_approval = true, is_reserve = false`. `wyslij_mail_do_goscia()`
--    ODCZYTYWAŁO `pending_approval` do rekordu i NIE PRZEKAZYWAŁO go dalej —
--    funkcja brzegowa widziała tylko `na_rezerwie = false` i pisała „Masz
--    miejsce w składzie". Gość w poczekalni dostawał potwierdzenie miejsca,
--    którego mógł nigdy nie dostać.
--
-- 2. O ROZPATRZENIU PROŚBY GOŚĆ NIE DOWIADYWAŁ SIĘ W OGÓLE.
--    `powiadom_o_akceptacji` (`076`) wymaga `NEW.user_id IS NOT NULL`,
--    `powiadom_o_odrzuceniu_prosby` tak samo — a poczta z `133` nie miała
--    takiego powodu. Jedyną drogą było wracanie na `/gracz/przejmij/{token}`
--    i sprawdzanie. Organizator klikał „Akceptuj" i nic się nie działo.
--
-- 3. GOŚĆ NA REZERWIE NIE DOSTAWAŁ OFERTY NIGDY — a mail obiecywał, że dostanie.
--    `sync_reserve_claim()` filtruje `user_id IS NOT NULL`, bo oferta szła
--    wyłącznie przez `notifications`, a ta wymaga konta. Wpis gościa stał
--    w kolejce i był OMIJANY BEZ ŚLADU: kolejka przeskakiwała go i szła do
--    następnej osoby z kontem, a gdy w kolejce byli sami goście — nie robiła
--    nic. Jednocześnie mail `zapis` mówił mu wprost: „Damy znać, gdy zwolni się
--    miejsce".
--
--    Skutki brał na siebie organizator: jego lista rezerwowa nie działała
--    dokładnie w tej części, którą sam przyprowadził, a on nie miał jak się
--    o tym dowiedzieć.
--
--    Kanał pocztowy z `133` usuwa powód istnienia tego filtra — oferta może
--    pójść mailem. Gość BEZ ADRESU jest dalej pomijany (nie ma jak go
--    zawiadomić), ale przestaje blokować kolejkę i jest widoczny dla
--    organizatora w składzie.
--
-- Migracja jest IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Ładunek niesie stan zapisu
-- ---------------------------------------------------------------------------
-- Ciało z `134` (ostatnia definicja) — dołożone jedno pole w `jsonb_build_object`.
CREATE OR REPLACE FUNCTION wyslij_mail_do_goscia(p_uczestnik UUID, p_powod TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
  v_w      RECORD;
BEGIN
  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN RETURN; END IF;

  SELECT p.id, p.name, p.guest_email, p.claim_token, p.is_reserve, p.pending_approval,
         e.id AS event_id, e.title, e.sport, e.event_date, e.event_time,
         coalesce(e.field_name, e.custom_location_name) AS miejsce, e.cost_grosz,
         -- Do której godziny stoi oferta zwolnionego miejsca. Formatowane tutaj,
         -- bo tylko baza zna `reserve_claim_minutes` i strefę meczu.
         CASE WHEN p.claim_offered_at IS NULL THEN NULL
              ELSE to_char(
                (p.claim_offered_at
                 + (coalesce(e.reserve_claim_minutes, 180) || ' minutes')::interval)
                AT TIME ZONE 'Europe/Warsaw', 'DD.MM, godz. HH24:MI')
         END AS oferta_do
    INTO v_w
    FROM event_participants p
    JOIN events e ON e.id = p.event_id
   WHERE p.id = p_uczestnik AND p.is_guest
     AND p.guest_email IS NOT NULL AND p.claimed_at IS NULL;
  IF v_w.id IS NULL THEN RETURN; END IF;

  BEGIN
    INSERT INTO maile_wyslane (uczestnik_id, powod) VALUES (p_uczestnik, p_powod);
  EXCEPTION WHEN unique_violation THEN
    RETURN;
  END;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod', p_powod, 'email', v_w.guest_email, 'imie', v_w.name,
      'event_id', v_w.event_id, 'tytul', coalesce(v_w.title, v_w.sport),
      'data', to_char(v_w.event_date, 'DD.MM.YYYY'),
      'godzina', to_char(v_w.event_time, 'HH24:MI'),
      'miejsce', v_w.miejsce, 'koszt_grosz', v_w.cost_grosz,
      'na_rezerwie', v_w.is_reserve,
      -- NOWE. Bez tego pola gość w poczekalni czytał „Masz miejsce w składzie".
      'czeka_na_akceptacje', v_w.pending_approval,
      'oferta_do', v_w.oferta_do,
      'token', v_w.claim_token
    )
  );
EXCEPTION WHEN OTHERS THEN
  RETURN;
END;
$$;

REVOKE EXECUTE ON FUNCTION wyslij_mail_do_goscia(UUID, TEXT) FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Akceptacja i odrzucenie prośby gościa
-- ---------------------------------------------------------------------------
-- OSOBNE wyzwalacze obok `076`, które zostaje nietknięte — ta sama zasada co
-- w `133`: nie przepisujemy działających funkcji powiadomień.
CREATE OR REPLACE FUNCTION powiadom_goscia_o_akceptacji()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.pending_approval IS TRUE AND NEW.pending_approval IS FALSE
     AND NEW.is_guest AND NEW.guest_email IS NOT NULL AND NEW.claimed_at IS NULL THEN
    PERFORM wyslij_mail_do_goscia(NEW.id, 'zaakceptowano');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_goscia_o_akceptacji ON event_participants;
CREATE TRIGGER trg_powiadom_goscia_o_akceptacji
  AFTER UPDATE OF pending_approval ON event_participants
  FOR EACH ROW EXECUTE FUNCTION powiadom_goscia_o_akceptacji();

-- Odrzucenie to DELETE, więc mail musi wyjść PRZED usunięciem wiersza —
-- `wyslij_mail_do_goscia()` czyta dane z `event_participants`. Stąd `BEFORE`.
--
-- Wpis do `maile_wyslane` ma `ON DELETE CASCADE`, więc zniknie razem z wierszem;
-- idempotencja nic tu nie traci, bo wiersza i tak już nie będzie.
--
-- USUNIĘCIE CAŁEGO MECZU nie wyśle stąd „prośba odrzucona" — i to nie jest
-- przypadek, tylko sprawdzona własność. `event_participants.event_id` ma
-- `ON DELETE CASCADE` (potwierdzone na produkcji: `confdeltype = 'c'`), a kaskada
-- wykonuje się PO usunięciu wiersza rodzica. `wyslij_mail_do_goscia()` robi
-- `JOIN events`, więc nie znajduje meczu i wychodzi cicho. Gdyby kiedyś ten JOIN
-- zniknął, trzeba tu dołożyć jawny warunek — inaczej skasowanie meczu wyśle
-- wszystkim oczekującym gościom nieprawdę o decyzji organizatora.
CREATE OR REPLACE FUNCTION powiadom_goscia_o_odrzuceniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.pending_approval IS TRUE
     AND OLD.is_guest AND OLD.guest_email IS NOT NULL AND OLD.claimed_at IS NULL THEN
    PERFORM wyslij_mail_do_goscia(OLD.id, 'odrzucono');
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_goscia_o_odrzuceniu ON event_participants;
CREATE TRIGGER trg_powiadom_goscia_o_odrzuceniu
  BEFORE DELETE ON event_participants
  FOR EACH ROW EXECUTE FUNCTION powiadom_goscia_o_odrzuceniu();

-- ---------------------------------------------------------------------------
-- 3. Gość z adresem wchodzi do kolejki rezerwowej na równi z kontem
-- ---------------------------------------------------------------------------
-- Ciało z `135`, zmienione w dwóch gałęziach wyboru kandydata:
--   * `user_id IS NOT NULL`  →  `(user_id IS NOT NULL OR guest_email IS NOT NULL)`
--   * oferta trafia do `notifications` (konto) ALBO na maila (gość).
--
-- Wpis gościa BEZ adresu zostaje pominięty — nie ma jak go zawiadomić, a oferta,
-- o której nikt się nie dowie, zablokowałaby kolejkę na cały czas okna.
CREATE OR REPLACE FUNCTION sync_reserve_claim(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_minutes smallint; v_started boolean; v_title text; v_sport text;
  v_gk_enabled boolean;
  v_czas text;
  v_next_id uuid; v_next_user uuid;
BEGIN
  SELECT reserve_claim_minutes, goalkeepers_enabled,
         (event_date + event_time)::timestamp <= teraz_pl() OR status = 'cancelled',
         coalesce(title, sport), sport
    INTO v_minutes, v_gk_enabled, v_started, v_title, v_sport
    FROM events WHERE id = p_event_id;

  IF v_minutes IS NULL OR v_started THEN RETURN; END IF;

  v_czas := CASE
    WHEN v_minutes < 60 THEN v_minutes || ' min.'
    WHEN v_minutes % 60 = 0 THEN (v_minutes / 60) || ' godz.'
    ELSE (v_minutes / 60) || ' godz. ' || (v_minutes % 60) || ' min.'
  END;

  WITH wygasle AS (
    UPDATE event_participants
       SET oferta_wygasla_at = now(), claim_offered_at = NULL
     WHERE event_id = p_event_id AND claim_offered_at IS NOT NULL
       AND claim_offered_at + (v_minutes || ' minutes')::interval <= now()
    RETURNING user_id
  )
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT user_id, 'oferta_wygasla', v_title,
         'Czas na przyjęcie miejsca minął, więc poszło do kolejnej osoby. '
         || 'Zostajesz na liście rezerwowej, na jej końcu — przy następnym '
         || 'zwolnionym miejscu dostaniesz kolejną ofertę.',
         p_event_id
    FROM wygasle WHERE user_id IS NOT NULL;

  IF NOT czy_na_rezerwe(p_event_id, false) THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND (user_id IS NOT NULL OR guest_email IS NOT NULL)
       AND is_goalkeeper = false
     ORDER BY (oferta_wygasla_at IS NOT NULL), oferta_wygasla_at, zapisano_at
     LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      IF v_next_user IS NOT NULL THEN
        INSERT INTO notifications (user_id, type, title, body, event_id)
        VALUES (v_next_user, 'reserve_claim_offered', v_title,
                'Zwolniło się miejsce. Masz ' || v_czas || ' na przyjęcie.', p_event_id);
      ELSE
        PERFORM wyslij_mail_do_goscia(v_next_id, 'oferta');
      END IF;
    END IF;
  END IF;

  IF czy_na_rezerwe(p_event_id, true) IS FALSE THEN
    SELECT id, user_id INTO v_next_id, v_next_user
      FROM event_participants
     WHERE event_id = p_event_id AND is_reserve = true AND claim_passed = false
       AND claim_offered_at IS NULL AND pending_approval = false AND rsvp <> 'maybe'
       AND (user_id IS NOT NULL OR guest_email IS NOT NULL)
       AND is_goalkeeper = true
     ORDER BY (oferta_wygasla_at IS NOT NULL), oferta_wygasla_at, zapisano_at
     LIMIT 1;
    IF v_next_id IS NOT NULL THEN
      UPDATE event_participants SET claim_offered_at = now() WHERE id = v_next_id;
      IF v_next_user IS NOT NULL THEN
        INSERT INTO notifications (user_id, type, title, body, event_id)
        VALUES (v_next_user, 'reserve_claim_offered', v_title,
                'Zwolniło się miejsce dla bramkarza. Masz ' || v_czas || ' na przyjęcie.', p_event_id);
      ELSE
        PERFORM wyslij_mail_do_goscia(v_next_id, 'oferta');
      END IF;
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_reserve_claim(UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Idempotencja oferty: raz na wpis na DOBĘ to za mało
-- ---------------------------------------------------------------------------
-- `maile_wyslane` ma klucz `(uczestnik_id, powod, dzien)`, więc druga oferta
-- tego samego dnia dla tej samej osoby nie wyszłaby mailem — a to realny
-- przebieg: ktoś wchodzi i wychodzi ze składu kilka razy w dniu meczu.
-- Powód `oferta` dostaje więc własny klucz ze znacznikiem czasu oferty.
--
-- Rozwiązane bez zmiany schematu: kasujemy poprzedni wpis `oferta` dla tego
-- uczestnika, zanim funkcja spróbuje wstawić nowy. Ślad w dzienniku i tak
-- służy wyłącznie deduplikacji w obrębie jednego przebiegu.
CREATE OR REPLACE FUNCTION odswiez_slad_oferty()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.claim_offered_at IS NOT NULL
     AND OLD.claim_offered_at IS DISTINCT FROM NEW.claim_offered_at THEN
    DELETE FROM maile_wyslane
     WHERE uczestnik_id = NEW.id AND powod = 'oferta';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_odswiez_slad_oferty ON event_participants;
CREATE TRIGGER trg_odswiez_slad_oferty
  BEFORE UPDATE OF claim_offered_at ON event_participants
  FOR EACH ROW EXECUTE FUNCTION odswiez_slad_oferty();

-- ---------------------------------------------------------------------------
-- 5. Gość musi mieć JAK przyjąć ofertę
-- ---------------------------------------------------------------------------
-- Bez tego punktu cała sekcja 3 byłaby kolejną obietnicą bez pokrycia: mail
-- mówiłby „zwolniło się miejsce, potwierdź", a strona `/gracz/przejmij/{token}`
-- miała dotąd tylko dwie akcje — „To ja, potwierdzam" (przejęcie wpisu na
-- konto) i „Nie mogę grać, wypisz mnie". Przyjęcia oferty nie było, bo do tej
-- pory gość ofert nie dostawał.
--
-- Uprawnieniem jest token, jak w całym `128`. Reguły odbijania są te same co
-- w `pilnuj_wlasnego_wpisu()` dla konta: wejść do składu można WYŁĄCZNIE
-- z przyjęcia stojącej oferty, nigdy z własnej woli.

-- Podgląd musi powiedzieć, że oferta stoi i do kiedy — inaczej strona po
-- kliknięciu w link z maila wygląda dokładnie tak samo jak przed nim.
DROP FUNCTION IF EXISTS podejrzyj_wpis_goscia(uuid);
CREATE FUNCTION podejrzyj_wpis_goscia(p_token uuid)
RETURNS TABLE (
  imie                text,
  event_id            uuid,
  tytul               text,
  data_meczu          date,
  godzina             time,
  miejsce             text,
  juz_przejety        boolean,
  status_meczu        text,
  na_rezerwie         boolean,
  czeka_na_akceptacje boolean,
  koszt_grosze        integer,
  w_skladzie          integer,
  max_graczy          integer,
  mozna_zmieniac      boolean,
  -- Nowe od `137`.
  oferta_do           timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.name,
         e.id,
         coalesce(e.title, e.sport),
         e.event_date,
         e.event_time,
         coalesce(e.field_name, e.custom_location_name, e.custom_address, 'Boisko'),
         (p.claimed_at IS NOT NULL OR p.user_id IS NOT NULL),
         e.status,
         coalesce(p.is_reserve, false),
         coalesce(p.pending_approval, false),
         coalesce(e.cost_grosz, 0),
         (SELECT count(*)::int FROM event_participants x
           WHERE x.event_id = e.id AND x.pending_approval IS NOT TRUE
             AND x.rsvp <> 'maybe' AND x.is_reserve IS NOT TRUE),
         e.max_players,
         (p.claimed_at IS NULL AND p.user_id IS NULL AND p.is_guest
          AND (e.event_date + e.event_time) > (now() AT TIME ZONE 'Europe/Warsaw')),
         CASE WHEN p.claim_offered_at IS NULL THEN NULL
              ELSE p.claim_offered_at
                   + (coalesce(e.reserve_claim_minutes, 180) || ' minutes')::interval
         END
    FROM event_participants p
    JOIN events e ON e.id = p.event_id
   WHERE p.claim_token = p_token;
$$;

REVOKE ALL ON FUNCTION podejrzyj_wpis_goscia(uuid) FROM public;
GRANT EXECUTE ON FUNCTION podejrzyj_wpis_goscia(uuid) TO anon, authenticated;

/** Gość przyjmuje zaproponowane miejsce. Lustro `acceptReserveClaim()` dla
 *  wpisu bez konta. */
CREATE OR REPLACE FUNCTION przyjmij_oferte_goscia(p_token uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id    uuid;
  v_event uuid;
BEGIN
  SELECT p.id, p.event_id
    INTO v_id, v_event
    FROM event_participants p
    JOIN events e ON e.id = p.event_id
   WHERE p.claim_token = p_token
     AND p.is_guest AND p.claimed_at IS NULL AND p.user_id IS NULL
     AND p.is_reserve
     -- Oferta MUSI stać. Bez tego warunku token byłby przepustką do składu
     -- z pominięciem kolejki — a kolejka jest tym, co organizator obiecał
     -- pozostałym rezerwowym.
     AND p.claim_offered_at IS NOT NULL
     AND p.claim_passed IS NOT TRUE
     AND p.claim_offered_at + (coalesce(e.reserve_claim_minutes, 180) || ' minutes')::interval > now()
     AND (e.event_date + e.event_time) > (now() AT TIME ZONE 'Europe/Warsaw')
     AND e.status <> 'cancelled';

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Ta oferta miejsca już nie jest aktualna.';
  END IF;

  UPDATE event_participants
     SET is_reserve = false, claim_offered_at = NULL, oferta_wygasla_at = NULL
   WHERE id = v_id;

  RETURN v_event;
END;
$$;

/** Gość odpuszcza miejsce. Tak jak przy koncie: odmowa jest OSTATECZNA. */
CREATE OR REPLACE FUNCTION odpusc_oferte_goscia(p_token uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id    uuid;
  v_event uuid;
BEGIN
  SELECT p.id, p.event_id
    INTO v_id, v_event
    FROM event_participants p
   WHERE p.claim_token = p_token
     AND p.is_guest AND p.claimed_at IS NULL AND p.user_id IS NULL
     AND p.claim_offered_at IS NOT NULL;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Nie ma oferty do odpuszczenia.';
  END IF;

  UPDATE event_participants
     SET claim_offered_at = NULL, claim_passed = true
   WHERE id = v_id;

  -- Miejsce idzie do następnej osoby od razu, a nie dopiero gdy ktoś otworzy
  -- stronę meczu.
  PERFORM sync_reserve_claim(v_event);
  RETURN v_event;
END;
$$;

REVOKE ALL ON FUNCTION przyjmij_oferte_goscia(uuid) FROM public;
REVOKE ALL ON FUNCTION odpusc_oferte_goscia(uuid) FROM public;
GRANT EXECUTE ON FUNCTION przyjmij_oferte_goscia(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION odpusc_oferte_goscia(uuid) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Organizator musi widzieć, kogo kolejka pominie
-- ---------------------------------------------------------------------------
-- Gość BEZ adresu dalej nie dostanie oferty — nie ma jak go zawiadomić. To jest
-- w porządku, ale musi być WIDOCZNE: inaczej organizator patrzy na listę
-- rezerwową, w której część osób nigdy nie zostanie zaproszona, i nie ma skąd
-- o tym wiedzieć. Cicha reguła po stronie bazy to dokładnie ten rodzaj
-- „wątpliwości", którego w fazie 1 nie chcemy.
--
-- Sam `guest_email` jest od migracji `127` NIECZYTELNY przez API i tak zostaje
-- — to dane osobowe kogoś, kto podał adres wyłącznie po to, żeby wejść do
-- składu. Wystawiamy więc wyłącznie FAKT, nie treść: kolumna pochodna, którą
-- baza liczy sama i której nie da się podrobić z przeglądarki.
ALTER TABLE event_participants
  ADD COLUMN IF NOT EXISTS ma_guest_email BOOLEAN
  GENERATED ALWAYS AS (guest_email IS NOT NULL) STORED;

COMMENT ON COLUMN event_participants.ma_guest_email IS
  'Czy do tego gościa da się w ogóle napisać. Kolumna pochodna — sam adres pozostaje nieczytelny przez API (migracja 127). Bez niej interfejs nie mógł pokazać organizatorowi, kogo kolejka rezerwowa pominie.';

GRANT SELECT (ma_guest_email) ON event_participants TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 138_oferta_wygasla_at_do_odczytu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 138 — brakujący GRANT SELECT na `oferta_wygasla_at`
--
-- BŁĄD W MIGRACJI `135`. Dodała kolumnę `oferta_wygasla_at` i nie nadała na nią
-- uprawnienia do odczytu. Wyszło to na produkcji, po jej uruchomieniu, przy
-- sprawdzaniu uprawnień kolumnowych — zanim kod trafił na produkcję.
--
-- DLACZEGO TO NIE JEST OCZYWISTE. Migracja `127` zamieniła tabelowy
-- `GRANT SELECT` na uprawnienia KOLUMNOWE, żeby ukryć `guest_email`, telefony
-- i `claim_token` przed każdym, kto otworzy stronę meczu. Skutek uboczny:
-- od tamtej pory każda NOWA kolumna dziedziczy tabelowe `INSERT` i `UPDATE`
-- (te są nadal tabelowe), ale **nie dostaje `SELECT`-a** — bo tego na poziomie
-- tabeli już nie ma. Potwierdzone na produkcji: `oferta_wygasla_at` miała
-- `INSERT`, `UPDATE` i `REFERENCES`, a `SELECT` nie.
--
-- CO BY SIĘ STAŁO. `getEvent()` (`lib/events.ts`) wymienia tę kolumnę w swoim
-- `select()`, więc PostgREST odrzuciłby zapytanie i **strona meczu przestałaby
-- się wczytywać dla wszystkich** — zalogowanych i nie. Objaw byłby przy tym
-- mylący: kolumna istnieje, `psql` ją czyta bez problemu, a wywraca się
-- wyłącznie ruch przez API.
--
-- `UPDATE` zostaje nadane i to jest zamierzone: organizator, awansując kogoś
-- z rezerwy albo odsyłając go z powrotem (`awansujZRezerwy`, `cofnijNaRezerwe`
-- w `lib/events.ts`), zeruje ten znacznik z przeglądarki. Przed samowolką broni
-- wyzwalacz `pilnuj_wlasnego_wpisu()` (`135`), nie brak grantu — sprawdza, KTO
-- pisze, a nie tylko czy może.
--
-- Klasę tego błędu pilnuje odtąd `supabase/test/rls.sql`, sekcja „Kolumny,
-- które CZYTA aplikacja, są czytelne": lista kolumn jeden do jednego z zapytaniem
-- `getEvent()`, wykonana jako `authenticated`. Bez tej sekcji przebieg
-- `./scripts/baza-testowa.sh` przechodził na zielono, bo SQL uruchamiany
-- w migracjach i testach idzie jako superuser, dla którego granty nie mają
-- znaczenia.
--
-- Migracja jest IDEMPOTENTNA — samo `GRANT`.

GRANT SELECT (oferta_wygasla_at) ON event_participants TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 139_strazniki_powiadomien_o_zmianie.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 139 — strażniki przy zmianie terminu + powiadomienie o PRZYWRÓCENIU meczu
--
-- DWIE RZECZY, obie o tym samym: co skład wie o meczu, którego stan właśnie
-- zmienił organizator.
--
-- ---------------------------------------------------------------------------
-- 1. `065` nie miało strażników, które mają `114` i `133`
-- ---------------------------------------------------------------------------
-- `powiadom_o_zmianie_terminu()` (`065`) sprawdzało WYŁĄCZNIE to, czy data albo
-- godzina się zmieniły. Nie sprawdzało ani statusu meczu, ani tego, czy mecz
-- jest jeszcze przed nami — a `114` (miejsce i koszt) sprawdza oba warunki
-- od początku swojego istnienia, `133` (poczta do gości) sprawdza status.
-- Trzy wyzwalacze reagujące na tę samą edycję miały więc trzy różne zdania
-- o tym, kiedy w ogóle wypada się odezwać.
--
-- Co z tego wynikało dla organizatora, w kolejności od najgorszego:
--
--   • poprawienie daty w meczu ODWOŁANYM wysyłało całemu składowi
--     „Zmiana terminu meczu — Nowy termin: …". Ten komunikat czyta się jak
--     „mecz wraca", bo w Bojo nie ma innego powodu, dla którego mecz miałby
--     dostać nowy termin. Ludzie odkręcali plany na mecz, który się nie odbywa;
--   • poprawienie daty meczu z PRZESZŁOŚCI (literówka zauważona po fakcie,
--     porządki przed wpisaniem wyniku) budziło skład powiadomieniem o czymś,
--     co już było.
--
-- Nie zmieniamy tu ani odbiorców, ani treści — wyłącznie dokładamy dwa
-- warunki, słowo w słowo te, które stoją w `114`.
--
-- ---------------------------------------------------------------------------
-- 2. Przywrócenie odwołanego meczu było CICHE
-- ---------------------------------------------------------------------------
-- `070` milczy przy przejściu `cancelled` → `active` i mówi wprost dlaczego:
-- „to nie jest zła wiadomość, a przy okazji ratuje przed dublem, gdyby
-- organizator odwołał i przywrócił dwa razy". Pierwsza połowa tego argumentu
-- nie broni się z miejsca, w którym stoi skład: te dziesięć osób dostało
-- wcześniej „Mecz odwołany" i porobiło inne plany. Cisza przy przywróceniu
-- znaczy dla nich dokładnie tyle, co brak meczu — z tą różnicą, że mecz jest,
-- a organizator liczy na komplet.
--
-- Aplikacja tę drogę wprost ZACHĘCA: okno odwołania mówi „Możesz go przywrócić
-- tym samym panelem". Zachęcaliśmy więc do drogi, której druga połowa nie
-- działała.
--
-- Druga połowa argumentu z `070` — ochrona przed dublem — zostaje i jest tu
-- rozwiązana dwoma sposobami naraz:
--
--   a) ODBIORCAMI SĄ DOKŁADNIE CI, KTÓRZY DOSTALI `mecz_odwolany` dla tego
--      meczu. Nie „wszyscy uczestnicy": kto dołączył już po odwołaniu (mecz
--      odwołany wciąż da się otworzyć z linku), nigdy nie widział złej
--      wiadomości i nie ma go po co prostować. To jest jednocześnie naturalny
--      dedup — bez tej listy nie ma komu wysłać;
--   b) `NOT EXISTS` na (użytkownik, mecz, typ) w obrębie doby `dzis_pl()`,
--      wzorem `129`. Seria odwołaj/przywróć w jedno popołudnie daje jedno
--      powiadomienie, nie pięć.
--
-- OSOBNA FUNKCJA I OSOBNY WYZWALACZ, `070` nietknięte — ta sama zasada, dla
-- której `133` nie przepisywało `065`/`070`/`114`, tylko stanęło obok: każda
-- przepisana linia to okazja, żeby coś zgubić.
--
-- ---------------------------------------------------------------------------
-- 3. Poczta do gości też ma znać przywrócenie
-- ---------------------------------------------------------------------------
-- `powiadom_gosci_o_zmianie_meczu()` (`133`) rozpoznaje dziś `odwolanie`
-- i `zmiana`, ale przejście `cancelled` → `active` wypada mu przez sito:
-- pierwsza gałąź wymaga przejścia W odwołanie, druga porównuje datę, miejsce
-- i koszt — a przy samym przywróceniu żadne z tych pól się nie zmienia.
-- Gość bez konta dostawał więc mail „mecz odwołany" i nic więcej, na zawsze.
--
-- Dokładamy przywrócenie jako powód `zmiana` — istniejący szablon w funkcji
-- brzegowej mówi o zmianie w meczu i odsyła do wpisu, więc treść ma pokrycie.
-- Nowego powodu i nowego szablonu świadomie NIE dokładamy: to wymaga wdrożenia
-- funkcji brzegowej, a ta migracja ma dać się puścić samodzielnie.
--
-- MIGRACJA JEST IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Strażniki w `powiadom_o_zmianie_terminu` (ciało z `065`, zmieniony
--    WYŁĄCZNIE warunek wejścia)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION powiadom_o_zmianie_terminu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tytul TEXT;
BEGIN
  IF NEW.event_date IS NOT DISTINCT FROM OLD.event_date
     AND NEW.event_time IS NOT DISTINCT FROM OLD.event_time THEN
    RETURN NEW;
  END IF;

  -- DWA WARUNKI DOŁOŻONE W `139`, słowo w słowo te z `114`.
  -- `dzis_pl()` (migracja `130`), nie gołe `current_date`: baza stoi na UTC,
  -- więc po 22:00 czasu polskiego `current_date` wskazuje jeszcze dzień
  -- poprzedni i mecz „dzisiejszy” wyglądałby na wczorajszy.
  IF NEW.status = 'cancelled' OR NEW.event_date < dzis_pl() THEN
    RETURN NEW;
  END IF;

  v_tytul := coalesce(NEW.title, NEW.sport);

  -- Dostają wszyscy związani z meczem, także rezerwowi i obserwujący: zmiana
  -- terminu unieważnia ich plany tak samo jak plany grających. Organizator nie,
  -- bo to on ją wprowadził.
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT p.user_id,
         'zmiana_terminu',
         'Zmiana terminu meczu',
         'Nowy termin: ' || to_char(NEW.event_date, 'DD.MM') || ', godz. '
           || to_char(NEW.event_time, 'HH24:MI') || ' — ' || coalesce(v_tytul, 'mecz') || '.',
         NEW.id
    FROM event_participants p
   WHERE p.event_id = NEW.id
     AND p.user_id IS NOT NULL
     AND p.user_id <> NEW.organizer_id;

  RETURN NEW;
END;
$$;

-- Wyzwalacz odtworzony, żeby migracja działała także na bazie, na której
-- `065` nigdy nie poszło (`baza-testowa.sh` puszcza wszystko od zera).
DROP TRIGGER IF EXISTS trg_powiadom_o_zmianie_terminu ON events;
CREATE TRIGGER trg_powiadom_o_zmianie_terminu
  AFTER UPDATE ON events
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_zmianie_terminu();

-- ---------------------------------------------------------------------------
-- 2. Przywrócenie odwołanego meczu
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION powiadom_o_przywroceniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tytul TEXT;
BEGIN
  -- Wyłącznie przejście „odwołany” → „cokolwiek innego”.
  IF OLD.status IS DISTINCT FROM 'cancelled' OR NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;

  -- Mecz z przeszłości przywraca się do porządków (wynik, rozliczenie), nie
  -- po to, żeby ktoś na niego przyjechał.
  IF NEW.event_date < dzis_pl() THEN
    RETURN NEW;
  END IF;

  v_tytul := coalesce(NEW.title, NEW.sport);

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT n.user_id,
         'mecz_przywrocony',
         'Mecz jednak się odbędzie',
         coalesce(v_tytul, 'Mecz') || ' — ' || to_char(NEW.event_date, 'DD.MM')
           || ', godz. ' || to_char(NEW.event_time, 'HH24:MI')
           || '. Organizator cofnął odwołanie.',
         NEW.id
    FROM notifications n
   WHERE n.event_id = NEW.id
     AND n.type = 'mecz_odwolany'
     AND n.user_id <> NEW.organizer_id
     -- Jedno powiadomienie o przywróceniu na dobę, wzorem `129`: seria
     -- odwołaj/przywróć w jedno popołudnie nie ma prawa zamienić się w serię
     -- powiadomień.
     AND NOT EXISTS (
           SELECT 1 FROM notifications m
            WHERE m.user_id = n.user_id
              AND m.event_id = NEW.id
              AND m.type = 'mecz_przywrocony'
              AND (m.created_at AT TIME ZONE 'Europe/Warsaw')::date = dzis_pl());

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_o_przywroceniu ON events;
CREATE TRIGGER trg_powiadom_o_przywroceniu
  AFTER UPDATE ON events
  FOR EACH ROW
  EXECUTE FUNCTION powiadom_o_przywroceniu();

-- ---------------------------------------------------------------------------
-- 3. Poczta do gości rozpoznaje przywrócenie (ciało z `133`, dołożona jedna
--    gałąź warunku)
-- ---------------------------------------------------------------------------
-- Ciało w całości z `133`; jedyna różnica to gałąź `cancelled` → aktywny.
-- Wywołanie `wyslij_mail_do_goscia()` rozwiązuje się przy URUCHOMIENIU
-- wyzwalacza, nie przy tworzeniu funkcji, więc ta sekcja nie wymaga strażnika
-- na obecność `133`: migracje idą po kolei, a `baza-testowa.sh` puszcza je
-- wszystkie od zera.
CREATE OR REPLACE FUNCTION powiadom_gosci_o_zmianie_meczu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_powod TEXT;
  v_g     RECORD;
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
    v_powod := 'odwolanie';
  -- GAŁĄŹ DOŁOŻONA W `139`: przywrócenie. Musi stać PRZED porównaniem pól,
  -- bo przy samym cofnięciu odwołania żadne z nich się nie zmienia.
  ELSIF NEW.status <> 'cancelled' AND OLD.status = 'cancelled' THEN
    v_powod := 'zmiana';
  ELSIF NEW.status <> 'cancelled'
        AND (NEW.event_date IS DISTINCT FROM OLD.event_date
          OR NEW.event_time IS DISTINCT FROM OLD.event_time
          OR NEW.field_name IS DISTINCT FROM OLD.field_name
          OR NEW.custom_location_name IS DISTINCT FROM OLD.custom_location_name
          OR NEW.cost_grosz IS DISTINCT FROM OLD.cost_grosz) THEN
    v_powod := 'zmiana';
  ELSE
    RETURN NEW;
  END IF;

  FOR v_g IN
    SELECT p.id FROM event_participants p
     WHERE p.event_id = NEW.id AND p.is_guest
       AND p.guest_email IS NOT NULL AND p.claimed_at IS NULL
  LOOP
    PERFORM wyslij_mail_do_goscia(v_g.id, v_powod);
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_powiadom_gosci_o_zmianie_meczu ON events;
CREATE TRIGGER trg_powiadom_gosci_o_zmianie_meczu
  AFTER UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION powiadom_gosci_o_zmianie_meczu();

COMMENT ON FUNCTION powiadom_o_przywroceniu() IS
  'Powiadamia o cofnięciu odwołania meczu — DOKŁADNIE te osoby, które dostały mecz_odwolany dla tego meczu, najwyżej raz na dobę (migracja 139).';


-- ─────────────────────────────────────────────────────────────────────────
-- 140_poczta_do_kont.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 140 — poczta do uczestników Z KONTEM
--
-- DLACZEGO. Dziś gość BEZ konta bywa lepiej poinformowany niż uczestnik
-- Z kontem, i nie jest to przenośnia — to jest stan faktyczny po `133`:
--
--   • gość, który podał adres, dostaje mail przy zapisie, dzień przed meczem,
--     przy zmianie warunków i przy odwołaniu. Aplikacja obiecuje mu to wprost,
--     w podpisie pod polem e-maila: „Z adresem dostanie potwierdzenie,
--     przypomnienie dzień przed i wiadomość, gdyby mecz się zmienił albo
--     odwołał”;
--   • uczestnik z kontem dostaje wiersz w `notifications` (dzwonek) i push —
--     ale push TYLKO wtedy, gdy sam go włączył w przeglądarce. Kto nie włączył
--     i nie wejdzie do aplikacji, o odwołaniu meczu nie dowie się WCALE.
--
-- Aplikacja mówi to zresztą sama, w oknie odwołania: „Uczestnicy z kontem
-- dostaną powiadomienie w Bojo (i na telefon, jeśli je włączyli)”. To zdanie
-- jest uczciwe i dlatego tak niewygodne — opisuje kanał, który może nie
-- zadziałać, przy decyzji, której koszt ponosi ktoś inny niż decydujący.
--
-- Skutki bierze na siebie organizator: mecz odwołany, a trzy osoby przyjeżdżają
-- na boisko, bo nie miały włączonych powiadomień.
--
-- ---------------------------------------------------------------------------
-- CO TU JEST, A CZEGO ŚWIADOMIE NIE MA
-- ---------------------------------------------------------------------------
-- WĄSKA LISTA POWODÓW, cztery: odwołanie, zmiana terminu, zmiana warunków
-- i przywrócenie meczu (`139`). To jest dokładnie ten zbiór, przy którym
-- niedoręczenie kosztuje CZYJŚ WYJAZD NA BOISKO — i tylko on. Poczta jest
-- kanałem, który przerywa dzień; wysyłana przy byle czym przestaje być czytana,
-- a wtedy przestaje działać także przy rzeczach ważnych.
--
-- ŚWIADOMIE BEZ `przypomnienie_o_meczu`. Dzienny mail do całego składu każdego
-- meczu to inna skala (jeden mecz = kilkanaście maili DZIENNIE) i inna decyzja.
-- Push i dzwonek obsługują przypomnienia od `129` i to zostaje bez zmian.
--
-- ŚWIADOMIE BEZ `komplet_skladu`, `wiadomosc_w_meczu`, `prosba_o_dolaczenie`:
-- żadne z nich nie kończy się czyimś wyjazdem na boisko bez meczu.
--
-- OSOBNA KOLUMNA `mail_wylaczone`, nie współdzielona z `push_wylaczone` (`109`).
-- To są dwa różne kanały o różnej cenie pomyłki: wyłączenie pusha znaczy „nie
-- zawracaj mi telefonu”, wyłączenie poczty — „nie pisz do mnie”. Wspólna lista
-- kazałaby wybierać oba naraz, a to są różne decyzje. Przechowujemy WYŁĄCZONE,
-- nie włączone — ta sama zasada co w `109`: nowy powód wchodzi domyślnie
-- włączony i nie wymaga migracji danych.
--
-- WYZWALACZ STOI OBOK `wyslij_push_po_powiadomieniu` (`109`), nie zamiast niego.
-- Ta sama zasada, dla której `133` nie przepisywało `065`/`070`/`114`: każda
-- przepisana linia to okazja, żeby coś zgubić.
--
-- NIC NIE DORĘCZY, DOPÓKI KANAŁ NIE JEST WŁĄCZONY. `konfiguracja_poczty` jest
-- na produkcji pusta (wymaga weryfikacji domeny `bojo.pl` w Resend — SPF/DKIM,
-- poza repo), więc funkcja wychodzi CICHO. To jest zamierzone: migracja ma
-- dać się puścić dziś i zacząć działać w dniu, w którym domena przejdzie.
--
-- MIGRACJA JEST IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Czego użytkownik nie chce dostawać MAILEM
-- ---------------------------------------------------------------------------
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS mail_wylaczone TEXT[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN profiles.mail_wylaczone IS
  'Rodzaje powiadomień, których użytkownik NIE chce dostawać mailem. Pusta tablica = wszystko włączone. Osobno od push_wylaczone — to inny kanał i inna cena pomyłki (migracja 140).';

-- Idempotencja dla powodów meczowych: klucz musi zawierać MECZ, inaczej dwa
-- różne mecze odwołane tego samego dnia dałyby jeden mail. `maile_wyslane`
-- (`133`/`134`) ma dziś klucz (user_id, powod) bez daty — dobry dla powitania
-- („raz w życiu konta"), bezużyteczny tutaj.
ALTER TABLE maile_wyslane ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES events(id) ON DELETE CASCADE;

-- Stary indeks obejmował (user_id, powod) dla WSZYSTKICH powodów — z nim drugi
-- mail o czymkolwiek nigdy by nie wyszedł. Zawężamy go do powitania, a dla
-- powodów meczowych zakładamy własny, z meczem i dniem w kluczu.
DROP INDEX IF EXISTS maile_wyslane_konto;
CREATE UNIQUE INDEX IF NOT EXISTS maile_wyslane_konto_bez_meczu
  ON maile_wyslane (user_id, powod) WHERE user_id IS NOT NULL AND event_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS maile_wyslane_konto_mecz
  ON maile_wyslane (user_id, powod, event_id, dzien) WHERE user_id IS NOT NULL AND event_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. Wysyłka do konta
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wyslij_mail_do_konta(p_user UUID, p_powod TEXT, p_event UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
  v_email  TEXT;
  v_imie   TEXT;
  v_w      RECORD;
BEGIN
  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  -- Brak konfiguracji = kanał jeszcze niewłączony. Wychodzimy CICHO: wyjątek
  -- tutaj wywróciłby operację, przy której jesteśmy wołani — a jest nią między
  -- innymi ODWOŁANIE MECZU.
  IF v_url IS NULL OR v_sekret IS NULL THEN RETURN; END IF;

  -- Ustawienia sprawdzamy WCZEŚNIE: to najtańszy sposób na niewysłanie.
  IF EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = p_user AND p_powod = ANY(p.mail_wylaczone)
  ) THEN
    RETURN;
  END IF;

  -- Imię tą samą drogą co `wyslij_mail_powitalny()` (`134`) — trzy pola, bo
  -- Google i rejestracja hasłem wpisują je pod różnymi nazwami.
  SELECT u.email,
         nullif(btrim(coalesce(
           u.raw_user_meta_data ->> 'display_name',
           u.raw_user_meta_data ->> 'full_name',
           u.raw_user_meta_data ->> 'name', '')), '')
    INTO v_email, v_imie
    FROM auth.users u WHERE u.id = p_user;

  IF v_email IS NULL THEN RETURN; END IF;

  SELECT e.id, e.title, e.sport, e.event_date, e.event_time,
         coalesce(e.field_name, e.custom_location_name) AS miejsce, e.cost_grosz
    INTO v_w
    FROM events e WHERE e.id = p_event;
  IF v_w.id IS NULL THEN RETURN; END IF;

  BEGIN
    INSERT INTO maile_wyslane (user_id, powod, event_id) VALUES (p_user, p_powod, p_event);
  EXCEPTION WHEN unique_violation THEN
    RETURN;   -- ten sam powód, ten sam mecz, ta sama doba
  END;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod',    p_powod,
      'email',    v_email,
      'imie',     v_imie,
      'event_id', v_w.id,
      'tytul',    coalesce(v_w.title, v_w.sport),
      'data',     to_char(v_w.event_date, 'DD.MM.YYYY'),
      'godzina',  to_char(v_w.event_time, 'HH24:MI'),
      'miejsce',  v_w.miejsce,
      'koszt_grosz', v_w.cost_grosz,
      -- Odbiorca ma KONTO, więc dostaje link do ustawień, nie do wpisu gościa.
      'ma_konto', true
    )
  );
EXCEPTION WHEN OTHERS THEN
  -- Ta sama zasada co przy braku konfiguracji, ale dla awarii `pg_net`.
  RETURN;
END;
$$;

REVOKE EXECUTE ON FUNCTION wyslij_mail_do_konta(UUID, TEXT, UUID) FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Wyzwalacz — OBOK pushowego, nie zamiast
-- ---------------------------------------------------------------------------
-- Cztery powody i ani jednego więcej. Lista jest tu, a nie w konfiguracji,
-- świadomie: dopisanie piątego ma wymagać migracji, czyli decyzji i przeglądu,
-- a nie wpisu w tabeli, który da się zrobić w pięć sekund o 23:00.
CREATE OR REPLACE FUNCTION wyslij_mail_po_powiadomieniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.event_id IS NULL THEN RETURN NEW; END IF;

  IF NEW.type IN ('mecz_odwolany', 'zmiana_terminu', 'zmiana_warunkow_meczu', 'mecz_przywrocony') THEN
    PERFORM wyslij_mail_do_konta(NEW.user_id, NEW.type, NEW.event_id);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wyslij_mail_po_powiadomieniu ON notifications;
CREATE TRIGGER trg_wyslij_mail_po_powiadomieniu
  AFTER INSERT ON notifications
  FOR EACH ROW EXECUTE FUNCTION wyslij_mail_po_powiadomieniu();

COMMENT ON FUNCTION wyslij_mail_do_konta(UUID, TEXT, UUID) IS
  'Poczta do uczestnika Z KONTEM — wyłącznie cztery powody, przy których niedoręczenie kończy się czyimś wyjazdem na boisko (migracja 140). Respektuje profiles.mail_wylaczone. Cicho wychodzi bez konfiguracji poczty.';


-- ─────────────────────────────────────────────────────────────────────────
-- 141_zapisy_zamkniete.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 141 — „Zapisy zamknięte": mecz gra się w tym składzie, ale NIE jest odwołany
--
-- DLACZEGO. Organizator z 10 osobami na 14 miejsc, który o 20:00 mówi „gramy
-- w tym składzie", ma dziś do wyboru dwie rzeczy i obie są złe:
--
--   • ZMNIEJSZYĆ LICZBĘ MIEJSC do 10 — co kłamie o meczu (na boisku jest
--     miejsce dla 14) i nie da się cofnąć bez ponownego liczenia, a przy
--     bramkarzach w trybie osobnej puli rozjeżdża pułapy ról;
--   • ODWOŁAĆ MECZ — co wysyła całemu składowi „mecz odwołany" (`139`, `140`),
--     czyli komunikat dokładnie odwrotny do prawdy.
--
-- Trzeciej możliwości nie było, choć jest to najczęstsza decyzja organizatora
-- w ostatnich godzinach przed meczem.
--
-- ---------------------------------------------------------------------------
-- CO TO ZNACZY, A CZEGO NIE ZNACZY
-- ---------------------------------------------------------------------------
-- Zamknięcie zapisów blokuje WYŁĄCZNIE wejście NOWEJ osoby. Kto jest w środku,
-- zostaje w środku — i to jest cała różnica wobec odwołania.
--
-- BLOKUJE:
--   • `dolacz_do_meczu()` — zapis konta, tak samo do składu jak na rezerwę.
--     Rezerwa też jest zapisem: człowiek, który staje w kolejce do meczu
--     rozstrzygniętego, czeka na coś, co nie nadejdzie;
--   • `dolacz_do_meczu_jako_goscie()` — zapis bez konta, w tym samym miejscu
--     i z tego samego powodu.
--
-- NIE BLOKUJE — i każde z tych „nie" jest decyzją, nie przeoczeniem:
--   • ORGANIZATORA DOPISUJĄCEGO GOŚCIA (`addGuest`). To nie jest zapis, tylko
--     świadome działanie osoby, która zapisy właśnie zamknęła. Zabranianie jej
--     tego znaczyłoby, że zamknięcie trzeba cofnąć, żeby dopisać kolegę, który
--     napisał na WhatsAppie — czyli że funkcja przeszkadza w rzeczy, dla której
--     powstała;
--   • OFERTY ZWOLNIONEGO MIEJSCA (`sync_reserve_claim`). Człowiek z kolejki
--     JEST już w meczu; dostanie miejsce, gdy ktoś się wypisze, to nie jest
--     nowy zapis, tylko dokończenie starego;
--   • WYPISANIA SIĘ. Zamknięte zapisy nie mogą nikogo trzymać siłą;
--   • PONOWNEGO WEJŚCIA GOŚCIA PO SWÓJ TOKEN. `dolacz_do_meczu_jako_goscie`
--     oddaje istniejący `claim_token`, gdy ten sam adres ma już wpis. Strażnik
--     stoi PO tych gałęziach, więc gość, który zapisał się przed zamknięciem
--     i wrócił po swój link, dalej go dostaje. Strażnik przed nimi zamieniłby
--     zamknięcie zapisów w odebranie ludziom dostępu do własnego wpisu.
--
-- ODWOŁANIE MECZU ZOSTAJE OSOBNYM STANEM. `status = 'cancelled'` znaczy „nie
-- gramy" i wysyła powiadomienia; `zapisy_zamkniete` znaczy „gramy, skład
-- zamknięty" i nie wysyła nic. Wspólna kolumna ze stanem („otwarty/zamknięty/
-- odwołany") wyglądałaby schludniej i byłaby błędem: te dwie rzeczy są
-- niezależne (mecz odwołany może mieć zapisy otwarte i to bez znaczenia),
-- a każdy warunek `status = 'cancelled'` w bazie i w kodzie trzeba by
-- przepisać — za każdą przepisaną linią stoi szansa, że coś zgubimy.
--
-- BEZ POWIADOMIEŃ, ŚWIADOMIE. Zamknięcie zapisów nie zmienia nic dla osoby,
-- która JEST w składzie — a tylko takie osoby mają dziś do kogo dostać
-- wiadomość. Mail o tym byłby przerwaniem dnia bez treści (patrz wąska lista
-- powodów w `140`).
--
-- STRAŻNIK JEST W BAZIE, NIE W INTERFEJSIE. Klucz `anon` siedzi jawnie
-- w paczce JS, więc schowany przycisk nie jest granicą. Obie funkcje zapisu są
-- `SECURITY DEFINER` i stanowią jedyne wejście do `event_participants` dla
-- zapisującego się — dlatego warunek wchodzi DO NICH, a nie do polityki RLS.
--
-- MIGRACJA JEST IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Kolumna
-- ---------------------------------------------------------------------------
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS zapisy_zamkniete BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN events.zapisy_zamkniete IS
  'Organizator zamknął zapisy: nikt nowy nie wejdzie (ani do składu, ani na rezerwę), ale mecz się odbywa i skład zostaje. Rozłączne ze status = ''cancelled'' (migracja 141).';

-- `events` ma uprawnienia na poziomie TABELI, nie kolumn — `120` przeniosło
-- `blik_phone` do osobnej tabeli właśnie po to, żeby nie trzeba było odbierać
-- uprawnień kolumnowych i wywracać wszystkich `select('*')`. Nowa kolumna jest
-- więc czytelna od razu i nie wymaga własnego GRANT-a. Gdyby to się kiedyś
-- zmieniło, brak SELECT-a na tej kolumnie objawi się jako przełącznik, który
-- po odświeżeniu strony wraca do „otwarte".

-- ---------------------------------------------------------------------------
-- 2. Zapis konta — strażnik obok warunku o odwołaniu
-- ---------------------------------------------------------------------------
-- Ciało przepisane z `078` z jedną zmianą: `v_zamkniete` w SELECT-cie i warunek
-- niżej. Reszta zostaje znak w znak, łącznie z kolejnością `sync_reserve_claim`
-- przed liczeniem pojemności.
CREATE OR REPLACE FUNCTION dolacz_do_meczu(
  p_event_id UUID,
  p_nazwa TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false,
  p_dostawca_karty TEXT DEFAULT NULL
)
RETURNS TABLE (is_reserve BOOLEAN, pending BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_organizator uuid;
  v_wymaga_akceptacji boolean;
  v_odwolany boolean;
  v_zamkniete boolean;
  v_rezerwa boolean;
  v_pending boolean;
  v_nazwa text := btrim(p_nazwa);
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Musisz być zalogowany, żeby dołączyć';
  END IF;
  IF v_nazwa = '' OR length(v_nazwa) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  SELECT organizer_id, require_approval, status = 'cancelled',
         coalesce(zapisy_zamkniete, false)
    INTO v_organizator, v_wymaga_akceptacji, v_odwolany, v_zamkniete
    FROM events WHERE id = p_event_id;

  IF v_organizator IS NULL THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;
  IF v_odwolany THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;
  IF EXISTS (SELECT 1 FROM event_participants
              WHERE event_id = p_event_id AND user_id = v_user) THEN
    RAISE EXCEPTION 'Jesteś już zapisany na ten mecz';
  END IF;
  -- Strażnik PO teście „jesteś już zapisany": kto jest w środku, ma dostać
  -- swój komunikat, nie ten o zamkniętych zapisach.
  --
  -- Organizator jest wyjątkiem i to nie jest furtka dla wygody: to ta sama
  -- osoba, która zapisy zamknęła, a `addGuest` i tak pozwala jej dopisać kogo
  -- chce. Blokowanie jej własnego wpisu znaczyłoby, że musi odemknąć mecz,
  -- żeby dopisać samą siebie.
  IF v_zamkniete AND v_user <> v_organizator THEN
    RAISE EXCEPTION 'Zapisy na ten mecz są zamknięte';
  END IF;

  -- Wygasłe oferty muszą przepaść ZANIM policzymy pojemność, inaczej martwa
  -- oferta blokowałaby miejsce nowemu chętnemu.
  PERFORM sync_reserve_claim(p_event_id);

  -- Organizator nie akceptuje sam siebie.
  v_pending := v_wymaga_akceptacji AND v_user <> v_organizator;
  v_rezerwa := CASE WHEN v_pending THEN false
                    ELSE czy_na_rezerwe(p_event_id, p_bramkarz) END;

  INSERT INTO event_participants (
    event_id, user_id, name, is_guest, is_reserve, is_goalkeeper,
    pending_approval, payment_method, has_sports_card, sports_card_provider
  ) VALUES (
    p_event_id, v_user, v_nazwa, false, v_rezerwa, p_bramkarz,
    v_pending, p_metoda_platnosci, p_karta_sportowa,
    CASE WHEN p_karta_sportowa THEN p_dostawca_karty ELSE NULL END
  );

  RETURN QUERY SELECT v_rezerwa, v_pending;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Zapis gościa — strażnik PO gałęziach „już masz wpis"
-- ---------------------------------------------------------------------------
-- Ciało przepisane z `115`. Jedyna zmiana to blok oznaczony `141` — stoi tuż
-- przed `sync_reserve_claim`, czyli za wszystkimi wcześniejszymi `RETURN`-ami
-- oddającymi istniejący token. Gość zapisany przed zamknięciem dalej odzyskuje
-- swój wpis; blokujemy wyłącznie wstawienie NOWEGO wiersza.
CREATE OR REPLACE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false
)
RETURNS TABLE (claim_token UUID, event_id UUID, already_joined BOOLEAN, has_account BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_pending boolean;
  v_wymaga_akceptacji boolean;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
  v_istniejacy_token uuid;
  v_ma_wpis boolean;
  v_ma_konto boolean;
BEGIN
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;

  SELECT require_approval INTO v_wymaga_akceptacji FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(v_email_clean)
  ) INTO v_ma_konto;

  SELECT ep.claim_token, true
    INTO v_istniejacy_token, v_ma_wpis
    FROM event_participants ep
   WHERE ep.event_id = p_event_id
     AND ep.guest_email IS NOT NULL
     AND lower(ep.guest_email) = lower(v_email_clean)
   ORDER BY (ep.claim_token IS NULL) DESC, ep.created_at
   LIMIT 1;

  IF v_ma_wpis THEN
    IF v_istniejacy_token IS NULL THEN
      RETURN QUERY SELECT NULL::uuid, p_event_id, true, v_ma_konto;
      RETURN;
    END IF;
    RETURN QUERY SELECT v_istniejacy_token, p_event_id, true, v_ma_konto;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN event_participants ep ON ep.user_id = u.id AND ep.event_id = p_event_id
     WHERE lower(u.email) = lower(v_email_clean)
  ) THEN
    RETURN QUERY SELECT NULL::uuid, p_event_id, true, true;
    RETURN;
  END IF;

  -- `141` — dopiero tutaj wiadomo, że to NOWY wpis.
  IF EXISTS (SELECT 1 FROM events
              WHERE id = p_event_id AND coalesce(zapisy_zamkniete, false)) THEN
    RAISE EXCEPTION 'Zapisy na ten mecz są zamknięte';
  END IF;

  PERFORM sync_reserve_claim(p_event_id);

  v_pending := coalesce(v_wymaga_akceptacji, false);
  v_rezerwa := CASE WHEN v_pending THEN false
                    ELSE czy_na_rezerwe(p_event_id, p_bramkarz) END;

  RETURN QUERY INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    v_pending
  )
  RETURNING event_participants.claim_token, p_event_id, false, v_ma_konto;
END;
$$;

GRANT EXECUTE ON FUNCTION dolacz_do_meczu(UUID, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT)
  TO authenticated;
GRANT EXECUTE ON FUNCTION dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN)
  TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 142_notatka_odwolania.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 142 — notatka organizatora przy odwołaniu meczu
--
-- DLACZEGO. Okno „Odwołać mecz?" mówi dziś DOKŁADNIE co się stanie („Uczestnicy
-- z kontem dostaną powiadomienie…"), ale nie daje organizatorowi miejsca, żeby
-- powiedzieć DLACZEGO albo co dalej — „boisko zalane, szukam zastępczego
-- terminu", „gramy w przyszłą sobotę o tej samej porze". Jedyną drogą, żeby to
-- przekazać, było „Odwołaj i wyślij wiadomość" — czyli osobna wiadomość na
-- czacie meczu, którą widzi tylko ten, kto tam zajrzy. Kto dostał wyłącznie
-- dzwonek, push albo maila, widział gołe „Organizator odwołał ten mecz" bez
-- powodu.
--
-- CO TO ZNACZY. Organizator może przy odwołaniu dopisać notatkę — trafia do
-- WSZYSTKICH kanałów, które i tak już wychodzą przy odwołaniu: dzwonek
-- w aplikacji (`070`), push (czyta `notifications.body`, `102`) i mail — do
-- konta (`140`) i do gościa bez konta (`133`). Nie jest to nowy kanał, tylko
-- dopisek do czterech istniejących.
--
-- CZEGO TO NIE JEST. To nie jest pole w formularzu edycji ani osobny powód
-- powiadomień — notatka żyje wyłącznie w kontekście KONKRETNEGO odwołania.
-- Kolumna jest nadpisywana przy każdym odwołaniu (włącznie z pustą wartością,
-- gdy organizator nic nie wpisał) i czyszczona przy przywróceniu meczu — żeby
-- następne odwołanie nie odziedziczyło notatki sprzed tygodnia.
--
-- MIGRACJA JEST IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Kolumna
-- ---------------------------------------------------------------------------
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS notatka_odwolania TEXT;

COMMENT ON COLUMN events.notatka_odwolania IS
  'Notatka organizatora dołączona do POWIADOMIEŃ o odwołaniu meczu (dzwonek, push, mail — 070/133/140). Nadpisywana przy każdym odwołaniu, czyszczona przy przywróceniu (migracja 142).';

-- ---------------------------------------------------------------------------
-- 2. Dzwonek — dopisek do treści, którą i tak czyta push (`102`)
-- ---------------------------------------------------------------------------
-- Ciało przepisane z `070` z jedną zmianą: notatka na końcu treści, gdy jest.
CREATE OR REPLACE FUNCTION powiadom_o_odwolaniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tytul TEXT;
BEGIN
  IF NEW.status <> 'cancelled' OR OLD.status IS NOT DISTINCT FROM 'cancelled' THEN
    RETURN NEW;
  END IF;

  v_tytul := coalesce(NEW.title, NEW.sport);

  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT DISTINCT p.user_id,
         'mecz_odwolany',
         'Mecz odwołany',
         coalesce(v_tytul, 'Mecz') || ' — ' || to_char(NEW.event_date, 'DD.MM')
           || ', godz. ' || to_char(NEW.event_time, 'HH24:MI')
           || '. Organizator odwołał ten mecz.'
           || CASE WHEN btrim(coalesce(NEW.notatka_odwolania, '')) <> ''
                THEN E'\n\nWiadomość od organizatora: ' || btrim(NEW.notatka_odwolania)
                ELSE '' END,
         NEW.id
    FROM event_participants p
   WHERE p.event_id = NEW.id
     AND p.user_id IS NOT NULL
     AND p.user_id <> NEW.organizer_id;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Mail do konta — dopisek do payloadu wysyłanego do funkcji brzegowej
-- ---------------------------------------------------------------------------
-- Ciało przepisane z `140` z jedną zmianą: `v_w` niesie teraz notatkę i wiersz
-- JSON dostaje pole `notatka`, WYŁĄCZNIE dla powodu `mecz_odwolany` — pozostałe
-- trzy powody (`zmiana_terminu`, `zmiana_warunkow_meczu`, `mecz_przywrocony`)
-- nie mają z odwołaniem nic wspólnego, choćby kolumna akurat coś niosła.
CREATE OR REPLACE FUNCTION wyslij_mail_do_konta(p_user UUID, p_powod TEXT, p_event UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
  v_email  TEXT;
  v_imie   TEXT;
  v_w      RECORD;
BEGIN
  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN RETURN; END IF;

  IF EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = p_user AND p_powod = ANY(p.mail_wylaczone)
  ) THEN
    RETURN;
  END IF;

  SELECT u.email,
         nullif(btrim(coalesce(
           u.raw_user_meta_data ->> 'display_name',
           u.raw_user_meta_data ->> 'full_name',
           u.raw_user_meta_data ->> 'name', '')), '')
    INTO v_email, v_imie
    FROM auth.users u WHERE u.id = p_user;

  IF v_email IS NULL THEN RETURN; END IF;

  SELECT e.id, e.title, e.sport, e.event_date, e.event_time,
         coalesce(e.field_name, e.custom_location_name) AS miejsce, e.cost_grosz,
         e.notatka_odwolania
    INTO v_w
    FROM events e WHERE e.id = p_event;
  IF v_w.id IS NULL THEN RETURN; END IF;

  BEGIN
    INSERT INTO maile_wyslane (user_id, powod, event_id) VALUES (p_user, p_powod, p_event);
  EXCEPTION WHEN unique_violation THEN
    RETURN;
  END;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod',    p_powod,
      'email',    v_email,
      'imie',     v_imie,
      'event_id', v_w.id,
      'tytul',    coalesce(v_w.title, v_w.sport),
      'data',     to_char(v_w.event_date, 'DD.MM.YYYY'),
      'godzina',  to_char(v_w.event_time, 'HH24:MI'),
      'miejsce',  v_w.miejsce,
      'koszt_grosz', v_w.cost_grosz,
      'ma_konto', true,
      'notatka',  CASE WHEN p_powod = 'mecz_odwolany'
                    AND btrim(coalesce(v_w.notatka_odwolania, '')) <> ''
                  THEN v_w.notatka_odwolania ELSE NULL END
    )
  );
EXCEPTION WHEN OTHERS THEN
  RETURN;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Mail do gościa bez konta — dopisek do ciała z `137` (OSTATNIA definicja
--    przed tą migracją), nie z `133`. `133` samo w sobie jest już nieaktualne:
--    `134` przeniosło zapis do `maile_wyslane` (rename z `maile_goscia`),
--    a `137` dołożyło `czeka_na_akceptacje` i `oferta_do`. Kopiowanie ciała
--    z `133` przywróciłoby oba te regresy naraz — INSERT do tabeli, która od
--    `134` nazywa się inaczej, i mail „Masz miejsce w składzie" do gościa
--    w poczekalni.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wyslij_mail_do_goscia(p_uczestnik UUID, p_powod TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
  v_w      RECORD;
BEGIN
  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN RETURN; END IF;

  SELECT p.id, p.name, p.guest_email, p.claim_token, p.is_reserve, p.pending_approval,
         e.id AS event_id, e.title, e.sport, e.event_date, e.event_time,
         coalesce(e.field_name, e.custom_location_name) AS miejsce, e.cost_grosz,
         e.notatka_odwolania,
         CASE WHEN p.claim_offered_at IS NULL THEN NULL
              ELSE to_char(
                (p.claim_offered_at
                 + (coalesce(e.reserve_claim_minutes, 180) || ' minutes')::interval)
                AT TIME ZONE 'Europe/Warsaw', 'DD.MM, godz. HH24:MI')
         END AS oferta_do
    INTO v_w
    FROM event_participants p
    JOIN events e ON e.id = p.event_id
   WHERE p.id = p_uczestnik AND p.is_guest
     AND p.guest_email IS NOT NULL AND p.claimed_at IS NULL;
  IF v_w.id IS NULL THEN RETURN; END IF;

  BEGIN
    INSERT INTO maile_wyslane (uczestnik_id, powod) VALUES (p_uczestnik, p_powod);
  EXCEPTION WHEN unique_violation THEN
    RETURN;
  END;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod', p_powod, 'email', v_w.guest_email, 'imie', v_w.name,
      'event_id', v_w.event_id, 'tytul', coalesce(v_w.title, v_w.sport),
      'data', to_char(v_w.event_date, 'DD.MM.YYYY'),
      'godzina', to_char(v_w.event_time, 'HH24:MI'),
      'miejsce', v_w.miejsce, 'koszt_grosz', v_w.cost_grosz,
      'na_rezerwie', v_w.is_reserve,
      'czeka_na_akceptacje', v_w.pending_approval,
      'oferta_do', v_w.oferta_do,
      'token', v_w.claim_token,
      'notatka', CASE WHEN p_powod = 'odwolanie'
                   AND btrim(coalesce(v_w.notatka_odwolania, '')) <> ''
                 THEN v_w.notatka_odwolania ELSE NULL END
    )
  );
EXCEPTION WHEN OTHERS THEN
  RETURN;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Przywrócenie meczu czyści notatkę
-- ---------------------------------------------------------------------------
-- Bez tego drugie odwołanie tego samego meczu, bez nowej notatki, wysłałoby
-- ludziom wiadomość sprzed tygodnia jako aktualną. `restoreEvent()`
-- (`lib/events.ts`) i tak zeruje kolumnę przy każdym przywróceniu — ten
-- wyzwalacz jest siecią bezpieczeństwa dla ścieżek, które zmieniają `status`
-- z pominięciem aplikacji (panel Supabase, skrypt).
CREATE OR REPLACE FUNCTION wyczysc_notatke_po_przywroceniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status <> 'cancelled' AND OLD.status IS NOT DISTINCT FROM 'cancelled'
     AND NEW.notatka_odwolania IS NOT NULL THEN
    NEW.notatka_odwolania := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wyczysc_notatke_po_przywroceniu ON events;
CREATE TRIGGER trg_wyczysc_notatke_po_przywroceniu
  BEFORE UPDATE ON events
  FOR EACH ROW
  EXECUTE FUNCTION wyczysc_notatke_po_przywroceniu();

COMMENT ON FUNCTION wyslij_mail_do_konta(UUID, TEXT, UUID) IS
  'Poczta do uczestnika Z KONTEM — wyłącznie cztery powody, przy których niedoręczenie kończy się czyimś wyjazdem na boisko (migracja 140). Niesie notatkę organizatora przy odwołaniu (migracja 142). Respektuje profiles.mail_wylaczone. Cicho wychodzi bez konfiguracji poczty.';

COMMENT ON FUNCTION wyslij_mail_do_goscia(UUID, TEXT) IS
  'Poczta do gościa bez konta — cztery powody (migracja 133). Niesie notatkę organizatora przy odwołaniu (migracja 142). Cicho wychodzi bez konfiguracji poczty.';


-- ─────────────────────────────────────────────────────────────────────────
-- 143_zegar_kolejki_rezerwy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 143 — kolejka rezerwowa dostaje zegar
--
-- DLACZEGO. `sync_reserve_claim()` (migracje `118`/`130`/`135`) jest wołane
-- WYŁĄCZNIE czyimś kliknięciem: wejściem na stronę meczu, wypisaniem się kogoś,
-- odpuszczeniem oferty. Gdy oferta zwolnionego miejsca wygasa i NIKT nie
-- otworzy strony meczu, kolejka STAJE: wygasła oferta dalej wisi, następna
-- osoba nie dostaje niczego, a organizator gra w niepełnym składzie mając
-- chętnego na ławce. Sprawdzone zapytaniami na bazie (audyt 2026-09-12,
-- `docs/przeplyw-organizatora.md`, ustalenie `S-1`): 6 h po wygaśnięciu okna
-- (domyślnie 180 min) oferta stała dalej, druga osoba w kolejce miała zero
-- powiadomień, skład 1 z 2.
--
-- GORSZA POŁOWA: po starcie meczu `sync_reserve_claim()` wychodzi natychmiast
-- (`IF v_minutes IS NULL OR v_started THEN RETURN`), więc oferta, która wygasła
-- tuż przed startem i nikt nie wszedł na stronę, nie wygaśnie już NIGDY —
-- zostaje przypisana do gracza, który jej nie przyjął.
--
-- Migracja `079` mówi przy tym organizatorowi WPROST: „Miejsce trafia do
-- pierwszej osoby z rezerwy" — obietnica, której druga połowa działała tylko
-- wtedy, gdy ktoś przypadkiem odświeżył stronę.
--
-- JAK. Zadanie w bazie przegląda aktywne, PRZYSZŁE mecze z niepustą rezerwą
-- i woła ISTNIEJĄCĄ, przetestowaną `sync_reserve_claim()`. Świadomie NIE
-- powtarzamy tu reguły „czy jest wolne miejsce" — rozstrzyga ją `czy_na_rezerwe()`
-- wewnątrz `sync_reserve_claim()`, a druga kopia tej samej reguły rozjechałaby
-- się przy pierwszej zmianie (ta sama lekcja co `KROK_KREATORA` w kreatorze —
-- jedno źródło prawdy, nie trzy niezależne kopie).
--
-- CO 15 MINUT, NIE RZADZIEJ. Okno oferty ma dolny limit 15 minut
-- (`events_reserve_claim_minutes_check`). Zadanie rzadsze niż najkrótsze
-- dopuszczalne okno znaczyłoby, że organizator, który ustawił 15 min, i tak
-- czeka dłużej — czyli kontrolka w kreatorze by kłamała.
--
-- IDEMPOTENTNA i tania: zbiór to aktywne przyszłe mecze z kimkolwiek na
-- rezerwie, czyli w praktyce kilkadziesiąt wierszy. Drugi przebieg pod rząd
-- nie wysyła nic nowego — sprawdzone.

CREATE OR REPLACE FUNCTION porzadkuj_kolejki_rezerwy()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id  uuid;
  v_ile integer := 0;
BEGIN
  FOR v_id IN
    SELECT DISTINCT e.id
      FROM events e
      JOIN event_participants p ON p.event_id = e.id
     WHERE e.status = 'active'
       AND (e.event_date + e.event_time)::timestamp > teraz_pl()
       AND p.is_reserve
       AND p.pending_approval IS NOT TRUE
       AND p.rsvp <> 'maybe'
  LOOP
    PERFORM sync_reserve_claim(v_id);
    v_ile := v_ile + 1;
  END LOOP;

  RETURN v_ile;
END;
$$;

COMMENT ON FUNCTION porzadkuj_kolejki_rezerwy() IS
  'Wołane WYŁĄCZNIE przez zadanie pg_cron (bojo-kolejka-rezerwy). Przegląda aktywne przyszłe mecze z niepustą rezerwą i odświeża każdy przez sync_reserve_claim() — bez tego wygasła oferta stoi, dopóki ktoś przypadkiem nie wejdzie na stronę meczu.';

-- Wołana wyłącznie przez zadanie w bazie — z przeglądarki nie ma po co jej
-- ruszać, a dostępna dla `anon` byłaby zaproszeniem do przymuszania kolejki
-- rezerwowej cudzych meczów.
REVOKE ALL ON FUNCTION porzadkuj_kolejki_rezerwy() FROM public;
REVOKE ALL ON FUNCTION porzadkuj_kolejki_rezerwy() FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- Harmonogram — co 15 minut
-- ---------------------------------------------------------------------------
-- Owinięte w DO wzorem `073`/`129`: samo `cron.schedule` na bazie bez
-- `pg_cron` wywraca całą migrację. Na produkcji rozszerzenie JEST włączone
-- (sprawdzone przy `129`/`133`), ale `baza-testowa.sh` stawia goły Postgres
-- bez niego.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    -- `unschedule` przed `schedule`: bez tego drugie uruchomienie migracji
    -- wywala się na duplikacie nazwy zadania.
    PERFORM cron.unschedule('bojo-kolejka-rezerwy')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'bojo-kolejka-rezerwy');
    PERFORM cron.schedule(
      'bojo-kolejka-rezerwy',
      '*/15 * * * *',
      'SELECT porzadkuj_kolejki_rezerwy()'
    );
    RAISE NOTICE 'Zadanie bojo-kolejka-rezerwy ustawione co 15 minut.';
  ELSE
    RAISE NOTICE 'pg_cron niewłączony — kolejka rezerwowa NIE będzie się porządkować sama, dopóki ktoś nie wejdzie na stronę meczu. Włącz: Database → Extensions → pg_cron, potem uruchom ten blok ponownie.';
  END IF;
END
$$;

-- SPRAWDZENIE PO URUCHOMIENIU (wkleić w SQL Editorze):
--   SELECT jobname, schedule, active FROM cron.job WHERE jobname = 'bojo-kolejka-rezerwy';
--   SELECT porzadkuj_kolejki_rezerwy();   -- ręczne wywołanie: zwraca liczbę przejrzanych meczów


-- ─────────────────────────────────────────────────────────────────────────
-- 144_przypomnienie_zna_zamkniete_zapisy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 144 — przypomnienie dla organizatora zna zamknięte zapisy i widzi rezerwę
--
-- DLACZEGO. `wyslij_przypomnienia()` (`129`) powstała PRZED zamykaniem zapisów
-- (`141`) i nigdy do niej nie wróciła — `zapisy_zamkniete` nie pada w niej ani
-- razu. Sprawdzone zapytaniem na bazie (audyt 2026-09-12, ustalenie `S-3`):
-- mecz jutro, 14 miejsc, organizator ZAMKNĄŁ zapisy przy 3 osobach, a na
-- rezerwie stoją 2 chętne osoby. Przypomnienie mówiło:
--
--     Jutro 20:00 · Orlik Testowy · brakuje 11 (3/14)
--
-- Dwie osobne nieprawdy w jednym zdaniu:
--
--   1. „brakuje 11" na meczu, który organizator SAM zamknął słowami „gramy
--      w tym składzie" — aplikacja kłóci się z jego własną decyzją, i to
--      w chwili, w której jeszcze zdąży zgłupieć (18:00 dnia poprzedniego).
--   2. Rezerwa jest niewidzialna. „Brakuje 11" przy dwóch osobach czekających
--      na ławce to nie jest informacja, tylko zgadywanka — organizator szuka
--      na WhatsAppie ludzi, których ma w aplikacji.
--
-- JAK. Trzy warianty zamiast dwóch, dla obu bloków (organizator gra / nie gra):
--
--   * zapisy zamknięte      → „… · zapisy zamknięte (3/14)", bez „brakuje";
--   * brakuje, ktoś czeka   → „… · brakuje 11 (3/14) · 2 osoby czekają na rezerwie";
--   * brakuje, pusta rezerwa → „… · brakuje 11 (3/14)" (bez zmian);
--   * komplet                → „… " bez dopisku (bez zmian).
--
-- Rezerwa liczona TYM SAMYM filtrem co „kto realnie czeka w kolejce" w `079`
-- (`komplet_skladu`/`zwolnilo_sie_miejsce`): bez obserwujących, bez czekających
-- na akceptację, bez tych, którzy raz już oferty odpuścili.
--
-- Blok C („po meczu") zostaje NIETKNIĘTY.

-- ---------------------------------------------------------------------------
-- 1. Pomocnik odmiany — wzorem `odmien_nie_oddalo()` z migracji `131`
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION odmien_czeka_na_rezerwie(n integer)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT n || CASE
    WHEN n = 1 THEN ' osoba czeka na rezerwie'
    WHEN n % 10 BETWEEN 2 AND 4 AND n % 100 NOT BETWEEN 12 AND 14
      THEN ' osoby czekają na rezerwie'
    ELSE ' osób czeka na rezerwie'
  END;
$$;

COMMENT ON FUNCTION odmien_czeka_na_rezerwie(integer) IS
  'Odmieniony człon „N osób czeka na rezerwie" do treści przypomnienia dzień przed meczem. Odpowiednik odmien_nie_oddalo() z migracji 131 — ta sama reguła (wyjątek 12-14), inny czasownik.';

-- ---------------------------------------------------------------------------
-- 2. wyslij_przypomnienia — ciało z `131`, zmienione w blokach A i B
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wyslij_przypomnienia()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dzis  date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_ile   integer := 0;
  v_teraz integer;
BEGIN
  -- =========================================================================
  -- A. JUTRO GRASZ — do wszystkich, którzy mają miejsce w składzie
  -- =========================================================================
  -- Rezerwowi i oczekujący na akceptację celowo POZA: „jutro grasz" jest dla
  -- nich nieprawdą, a przypomnienie o meczu, w którym się nie gra, to hałas.
  -- Obserwujący (`rsvp = 'maybe'`) odpadają tą samą regułą.
  --
  -- Organizator dostaje TĘ SAMĄ jedną wiadomość, tylko z dopiskiem o brakach —
  -- osobny wiersz dla niego znaczyłby dwa powiadomienia o tym samym meczu dla
  -- kogoś, kto w nim gra.
  WITH sklad AS (
    SELECT e.id AS event_id,
           e.organizer_id,
           coalesce(e.title, e.sport)                                     AS tytul,
           to_char(e.event_time, 'HH24:MI')                               AS godzina,
           coalesce(e.field_name, e.custom_location_name, 'boisko')       AS miejsce,
           e.max_players,
           e.zapisy_zamkniete,
           count(*) FILTER (
             WHERE p.pending_approval IS NOT TRUE
               AND p.rsvp <> 'maybe'
               AND p.is_reserve IS NOT TRUE)                              AS w_skladzie,
           -- Kto realnie czeka w kolejce — ten sam filtr co `079`
           -- (`komplet_skladu`/`zwolnilo_sie_miejsce`): bez obserwujących,
           -- bez czekających na akceptację, bez tych, którzy oferty odpuścili.
           count(*) FILTER (
             WHERE p.is_reserve
               AND p.pending_approval IS NOT TRUE
               AND p.rsvp <> 'maybe'
               AND p.claim_passed IS NOT TRUE)                            AS na_rezerwie
      FROM events e
      JOIN event_participants p ON p.event_id = e.id
     WHERE e.event_date = v_dzis + 1
       AND e.status = 'active'
     GROUP BY e.id
  )
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT p.user_id,
         'przypomnienie_o_meczu',
         s.tytul,
         -- Organizatorowi dokładamy to, co jest dla niego decyzją: zamknięte
         -- zapisy, ilu brakuje i ilu czeka na rezerwie. Reszcie sama
         -- informacja o terminie — braki nie są ich sprawą i zamieniłyby
         -- przypomnienie w prośbę o pomoc wysłaną do wszystkich.
         CASE
           WHEN p.user_id = s.organizer_id AND s.zapisy_zamkniete
             THEN 'Jutro ' || s.godzina || ' · ' || s.miejsce
                  || ' · zapisy zamknięte (' || s.w_skladzie || '/' || s.max_players || ')'
           WHEN p.user_id = s.organizer_id AND s.w_skladzie < s.max_players
             THEN 'Jutro ' || s.godzina || ' · ' || s.miejsce
                  || ' · brakuje ' || (s.max_players - s.w_skladzie)
                  || ' (' || s.w_skladzie || '/' || s.max_players || ')'
                  || CASE WHEN s.na_rezerwie > 0
                          THEN ' · ' || odmien_czeka_na_rezerwie(s.na_rezerwie::int)
                          ELSE '' END
           ELSE 'Jutro ' || s.godzina || ' · ' || s.miejsce
         END,
         s.event_id
    FROM sklad s
    JOIN event_participants p ON p.event_id = s.event_id
   WHERE p.user_id IS NOT NULL
     AND p.pending_approval IS NOT TRUE
     AND p.rsvp <> 'maybe'
     AND p.is_reserve IS NOT TRUE
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = p.user_id
              AND n.event_id = s.event_id
              AND n.type = 'przypomnienie_o_meczu');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  -- =========================================================================
  -- B. ORGANIZATOR, KTÓRY JUTRO GRA, ALE NIE MA SIEBIE W SKŁADZIE
  -- =========================================================================
  -- Organizator nie musi grać w meczu, który organizuje — i wtedy wypada
  -- z zapytania wyżej, mimo że to on odpowiada za skład i za wynajem. Dla
  -- niego „jutro" jest informacją co najmniej tak samo ważną, więc dostaje
  -- TE SAME TRZY WARIANTY co w bloku A.
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT e.organizer_id,
         'przypomnienie_o_meczu',
         coalesce(e.title, e.sport),
         CASE
           WHEN e.zapisy_zamkniete
             THEN 'Jutro ' || to_char(e.event_time, 'HH24:MI') || ' · '
                  || coalesce(e.field_name, e.custom_location_name, 'boisko')
                  || ' · zapisy zamknięte (' || w.w_skladzie || '/' || e.max_players || ')'
           WHEN w.w_skladzie < e.max_players
             THEN 'Jutro ' || to_char(e.event_time, 'HH24:MI') || ' · '
                  || coalesce(e.field_name, e.custom_location_name, 'boisko')
                  || ' · brakuje ' || (e.max_players - w.w_skladzie)
                  || ' (' || w.w_skladzie || '/' || e.max_players || ')'
                  || CASE WHEN w.na_rezerwie > 0
                          THEN ' · ' || odmien_czeka_na_rezerwie(w.na_rezerwie::int)
                          ELSE '' END
           ELSE 'Jutro ' || to_char(e.event_time, 'HH24:MI') || ' · '
                || coalesce(e.field_name, e.custom_location_name, 'boisko')
         END,
         e.id
    FROM events e
    CROSS JOIN LATERAL (
      SELECT
        count(*) FILTER (
          WHERE x.pending_approval IS NOT TRUE
            AND x.rsvp <> 'maybe'
            AND x.is_reserve IS NOT TRUE)                                AS w_skladzie,
        count(*) FILTER (
          WHERE x.is_reserve
            AND x.pending_approval IS NOT TRUE
            AND x.rsvp <> 'maybe'
            AND x.claim_passed IS NOT TRUE)                              AS na_rezerwie
        FROM event_participants x WHERE x.event_id = e.id
    ) w
   WHERE e.event_date = v_dzis + 1
     AND e.status = 'active'
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = e.organizer_id
              AND n.event_id = e.id
              AND n.type = 'przypomnienie_o_meczu');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  -- =========================================================================
  -- C. PO MECZU — tylko organizator i tylko wtedy, gdy JEST co domknąć
  -- =========================================================================
  -- NIETKNIĘTE względem `131` — ta runda dotyczy wyłącznie przypomnienia
  -- PRZED meczem.
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT e.organizer_id,
         'po_meczu_do_domkniecia',
         coalesce(e.title, e.sport),
         'Mecz rozegrany. ' || array_to_string(
           array_remove(ARRAY[
             CASE WHEN e.track_results
                   AND NOT EXISTS (SELECT 1 FROM match_results r WHERE r.event_id = e.id)
                  THEN 'Wpisz wynik' END,
             CASE WHEN e.cost_grosz > 0 AND (
                    SELECT count(*) FROM event_participants x
                     WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                       AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                       AND x.is_reserve IS NOT TRUE) > 0
                  THEN 'odhacz wpłaty — ' || odmien_nie_oddalo((
                    SELECT count(*)::int FROM event_participants x
                     WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                       AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                       AND x.is_reserve IS NOT TRUE)) END
           ], NULL), ', ') || '.',
         e.id
    FROM events e
   WHERE e.event_date = v_dzis - 1
     AND e.status = 'active'
     AND (
       (e.track_results AND NOT EXISTS (SELECT 1 FROM match_results r WHERE r.event_id = e.id))
       OR (e.cost_grosz > 0 AND EXISTS (
             SELECT 1 FROM event_participants x
              WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                AND x.is_reserve IS NOT TRUE))
     )
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = e.organizer_id
              AND n.event_id = e.id
              AND n.type = 'po_meczu_do_domkniecia');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  RETURN v_ile;
END;
$$;

REVOKE ALL ON FUNCTION wyslij_przypomnienia() FROM public;
REVOKE ALL ON FUNCTION wyslij_przypomnienia() FROM anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 145_turnieje_fundament.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 145_turnieje_fundament.sql — moduł turniejowy, część 1: turniej i drużyny
-- ----------------------------------------------------------------------------
-- PO CO. Organizator turnieju amatorskiego prowadzi dziś zgłoszenia w grupie
-- na Facebooku, drużyny w arkuszu, a terminarz na kartce. Ta migracja stawia
-- fundament zamiennika: turniej z parametrami, zgłoszenia drużyn, składy
-- i uprawnienia prowadzących.
--
-- DLACZEGO NOWE TABELE, A NIE `tournament_*` Z `029`. Tamten model to inny
-- produkt: turniej zakłada wyłącznie admin, edycja jest jedna, drużyny umawiają
-- mecze same przez tygodnie, a wynik zgłasza kapitan i potwierdza rywal. Tu
-- turniej zakłada każdy organizator, terminarz powstaje z góry, a wynik wpisuje
-- prowadzący przy boisku. Polskie nazwy pozwalają obu modelom istnieć obok
-- siebie przez czas przenosin; stare tabele kasuje migracja `149`.
--
-- ŚCIANA LOGOWANIA. Skład drużyny i zdarzenia meczu czyta WYŁĄCZNIE zalogowany.
-- To jest decyzja produktowa (konto jako cena za statystyki) i RODO naraz —
-- egzekwowana w RLS, bo klucz `anon` siedzi jawnie w paczce JS.
-- ============================================================================

-- ── 1. Turniej ──────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turnieje (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizator_id     uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  nazwa              text NOT NULL CHECK (char_length(nazwa) BETWEEN 3 AND 80),
  sport              text NOT NULL,
  format             text NOT NULL DEFAULT 'grupy_puchar'
                       CHECK (format IN ('grupy_puchar','puchar','liga')),
  status             text NOT NULL DEFAULT 'szkic'
                       CHECK (status IN ('szkic','zapisy','zamkniete_zapisy',
                                         'trwa','zakonczony','odwolany')),
  widocznosc         text NOT NULL DEFAULT 'publiczny'
                       CHECK (widocznosc IN ('publiczny','na_link')),

  field_id           uuid REFERENCES fields(id) ON DELETE SET NULL,
  miejsce_nazwa      text,
  miejsce_adres      text,
  lat                double precision,
  lng                double precision,
  miasto             text,

  data_startu        date NOT NULL,
  data_konca         date,
  godzina_startu     time NOT NULL DEFAULT '10:00',
  zapisy_do          timestamptz,

  max_druzyn         int NOT NULL DEFAULT 8  CHECK (max_druzyn BETWEEN 2 AND 64),
  min_zawodnikow     int NOT NULL DEFAULT 5  CHECK (min_zawodnikow BETWEEN 1 AND 30),
  max_zawodnikow     int NOT NULL DEFAULT 12 CHECK (max_zawodnikow BETWEEN 1 AND 40),
  graczy_w_polu      int CHECK (graczy_w_polu BETWEEN 1 AND 15),

  liczba_grup        int CHECK (liczba_grup BETWEEN 1 AND 16),
  awansuje_z_grupy   int NOT NULL DEFAULT 2 CHECK (awansuje_z_grupy BETWEEN 1 AND 8),
  mecz_o_3_miejsce   boolean NOT NULL DEFAULT false,
  czas_meczu_min     int NOT NULL DEFAULT 15 CHECK (czas_meczu_min BETWEEN 5 AND 120),
  przerwa_min        int NOT NULL DEFAULT 5  CHECK (przerwa_min BETWEEN 0 AND 60),
  punkty_za_wygrana  int NOT NULL DEFAULT 3  CHECK (punkty_za_wygrana BETWEEN 1 AND 5),
  punkty_za_remis    int NOT NULL DEFAULT 1  CHECK (punkty_za_remis BETWEEN 0 AND 3),
  karne_przy_remisie boolean NOT NULL DEFAULT true,

  wpisowe_grosz      int NOT NULL DEFAULT 0 CHECK (wpisowe_grosz >= 0),
  regulamin          text,
  opis               text,
  okladka_url        text,
  wymaga_akceptacji  boolean NOT NULL DEFAULT true,
  mvp_zawodnik_id    uuid,                      -- FK domknięty w punkcie 4

  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT turnieje_sklad_sensowny CHECK (min_zawodnikow <= max_zawodnikow),
  CONSTRAINT turnieje_koniec_po_starcie
    CHECK (data_konca IS NULL OR data_konca >= data_startu)
);

CREATE INDEX IF NOT EXISTS idx_turnieje_organizator ON turnieje(organizator_id);
CREATE INDEX IF NOT EXISTS idx_turnieje_lista       ON turnieje(status, data_startu);

DROP TRIGGER IF EXISTS trg_turnieje_updated ON turnieje;
CREATE TRIGGER trg_turnieje_updated BEFORE UPDATE ON turnieje
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

COMMENT ON TABLE turnieje IS
  'Turniej amatorski prowadzony w Bojo (migracja 145). Nie mylić z tabelą '
  '`tournaments` (029) — tamta to nieużywany BOJO Community Cup, kasowany w 149.';


-- ── 2. Uprawnienia: współorganizatorzy i prowadzący ─────────────────────────
-- Wzorem `event_delegates` (089) i uprawnień w grupie (092): trzy niezależne
-- przełączniki, `moze_edytowac` jest nadzbiorem pozostałych.

CREATE TABLE IF NOT EXISTS turniej_osoby (
  turniej_id               uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  user_id                  uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  moze_edytowac            boolean NOT NULL DEFAULT false,
  moze_prowadzic           boolean NOT NULL DEFAULT true,
  moze_zarzadzac_druzynami boolean NOT NULL DEFAULT false,
  dodany_przez             uuid REFERENCES auth.users ON DELETE SET NULL,
  created_at               timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (turniej_id, user_id)
);


-- ── 3. Drużyny ──────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turniej_druzyny (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id         uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  nazwa              text NOT NULL CHECK (char_length(nazwa) BETWEEN 2 AND 40),
  kapitan_id         uuid REFERENCES auth.users ON DELETE SET NULL,
  kod_dolaczenia     text NOT NULL UNIQUE DEFAULT generate_join_code(),
  status             text NOT NULL DEFAULT 'zgloszona'
                       CHECK (status IN ('zgloszona','przyjeta','rezerwa',
                                         'odrzucona','wycofana')),
  dodana_recznie     boolean NOT NULL DEFAULT false,
  grupa_id           uuid,                       -- FK dokłada migracja 146
  rozstawienie       int CHECK (rozstawienie BETWEEN 1 AND 64),
  pozycja_recznie    int CHECK (pozycja_recznie BETWEEN 1 AND 64),
  kontakt_imie       text,
  kontakt_telefon    text,
  kontakt_email      text,
  wpisowe_oplacone_at        timestamptz,
  regulamin_zaakceptowany_at timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_druzyna_nazwa_w_turnieju
  ON turniej_druzyny(turniej_id, lower(nazwa));
CREATE INDEX IF NOT EXISTS idx_druzyny_turniej ON turniej_druzyny(turniej_id);
CREATE INDEX IF NOT EXISTS idx_druzyny_kapitan ON turniej_druzyny(kapitan_id);

DROP TRIGGER IF EXISTS trg_druzyny_updated ON turniej_druzyny;
CREATE TRIGGER trg_druzyny_updated BEFORE UPDATE ON turniej_druzyny
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- RODO: numer i mail kapitana NIE są publiczne. To ta sama decyzja co w `030`
-- dla starego modułu: podanie numeru organizatorowi nie jest zgodą na
-- pokazywanie go w internecie. INSERT/UPDATE zostają nietknięte — kapitan
-- dalej je zapisuje, tylko nikt ich nie odczyta przez API.
--
-- UPRAWNIENIA KOLUMNOWE SĄ DODATKOWE DO TABELOWYCH — `REVOKE SELECT (kolumna)`
-- SAMO W SOBIE NIC NIE ROBI, dopóki rola ma SELECT na całej tabeli (domyślne
-- uprawnienia z `ALTER DEFAULT PRIVILEGES` dają dokładnie to). Ta sama pułapka
-- i to samo rozwiązanie co w migracji `127`: najpierw zdejmujemy SELECT
-- z CAŁEJ tabeli, potem oddajemy jawną listę kolumn — wszystkie oprócz
-- `kontakt_telefon`/`kontakt_email`.
--
-- OD TEJ CHWILI `turniej_druzyny` MA GRANTY KOLUMNOWE. Nowa kolumna dostanie
-- INSERT/UPDATE z poziomu tabeli, ale NIE dostanie SELECT-a — dopisz ją do
-- listy niżej (albo, jeśli ma być prywatna jak te dwie, zostaw poza listą).
REVOKE SELECT ON turniej_druzyny FROM anon, authenticated;

GRANT SELECT (
  id,
  turniej_id,
  nazwa,
  kapitan_id,
  kod_dolaczenia,
  status,
  dodana_recznie,
  grupa_id,
  rozstawienie,
  pozycja_recznie,
  kontakt_imie,
  wpisowe_oplacone_at,
  regulamin_zaakceptowany_at,
  created_at,
  updated_at
) ON turniej_druzyny TO anon, authenticated;


-- ── 4. Skład ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turniej_zawodnicy (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  druzyna_id  uuid NOT NULL REFERENCES turniej_druzyny ON DELETE CASCADE,
  turniej_id  uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  user_id     uuid REFERENCES auth.users ON DELETE SET NULL,
  imie        text NOT NULL CHECK (char_length(imie) BETWEEN 1 AND 60),
  numer       int CHECK (numer BETWEEN 0 AND 99),
  kapitan     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Jedna osoba gra w JEDNEJ drużynie danego turnieju. Bez tego indeksu ktoś
-- dopisuje się do dwóch ekip i klasyfikacja strzelców przestaje mieć sens.
CREATE UNIQUE INDEX IF NOT EXISTS idx_zawodnik_raz_w_turnieju
  ON turniej_zawodnicy(turniej_id, user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_numer_w_druzynie
  ON turniej_zawodnicy(druzyna_id, numer) WHERE numer IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_zawodnicy_druzyna ON turniej_zawodnicy(druzyna_id);

-- `turniej_id` jest denormalizacją (wynika z drużyny) i właśnie dlatego NIE
-- ufamy klientowi, że poda ją poprawnie — wyzwalacz ją nadpisuje. Kolumna
-- istnieje po to, żeby indeks unikalny wyżej i polityki RLS nie musiały
-- za każdym razem dołączać `turniej_druzyny`.
CREATE OR REPLACE FUNCTION ustaw_turniej_zawodnika()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT d.turniej_id INTO NEW.turniej_id
  FROM turniej_druzyny d WHERE d.id = NEW.druzyna_id;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_zawodnik_turniej ON turniej_zawodnicy;
CREATE TRIGGER trg_zawodnik_turniej BEFORE INSERT OR UPDATE OF druzyna_id
  ON turniej_zawodnicy FOR EACH ROW EXECUTE FUNCTION ustaw_turniej_zawodnika();

-- Domknięcie FK z punktu 1 (MVP turnieju wskazuje na zawodnika).
ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS fk_turniej_mvp;
ALTER TABLE turnieje ADD CONSTRAINT fk_turniej_mvp
  FOREIGN KEY (mvp_zawodnik_id) REFERENCES turniej_zawodnicy(id) ON DELETE SET NULL;


-- ── 5. Funkcje pomocnicze do polityk ────────────────────────────────────────
-- SECURITY DEFINER, bo polityka na jednej tabeli musi zajrzeć do drugiej,
-- na której pytający może nie mieć prawa odczytu. Wzorem `can_edit_event()`
-- (089) i `czy_czlonek_grupy()` (092). Nie wołane z przeglądarki.

CREATE OR REPLACE FUNCTION czy_organizator_turnieju(p_turniej uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM turnieje t
                 WHERE t.id = p_turniej AND t.organizator_id = auth.uid())
      OR EXISTS (SELECT 1 FROM profiles p
                 WHERE p.id = auth.uid() AND p.is_admin)
$$;

CREATE OR REPLACE FUNCTION czy_zarzadza_turniejem(p_turniej uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT czy_organizator_turnieju(p_turniej)
      OR EXISTS (SELECT 1 FROM turniej_osoby o
                 WHERE o.turniej_id = p_turniej AND o.user_id = auth.uid()
                   AND o.moze_edytowac)
$$;

CREATE OR REPLACE FUNCTION czy_zarzadza_druzynami(p_turniej uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT czy_zarzadza_turniejem(p_turniej)
      OR EXISTS (SELECT 1 FROM turniej_osoby o
                 WHERE o.turniej_id = p_turniej AND o.user_id = auth.uid()
                   AND o.moze_zarzadzac_druzynami)
$$;

CREATE OR REPLACE FUNCTION czy_kapitan_druzyny(p_druzyna uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM turniej_druzyny d
    WHERE d.id = p_druzyna
      AND (d.kapitan_id = auth.uid() OR czy_zarzadza_druzynami(d.turniej_id))
  )
$$;

GRANT EXECUTE ON FUNCTION czy_organizator_turnieju(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION czy_zarzadza_turniejem(uuid)   TO anon, authenticated;
GRANT EXECUTE ON FUNCTION czy_zarzadza_druzynami(uuid)   TO anon, authenticated;
GRANT EXECUTE ON FUNCTION czy_kapitan_druzyny(uuid)      TO anon, authenticated;


-- ── 6. RLS ──────────────────────────────────────────────────────────────────

ALTER TABLE turnieje          ENABLE ROW LEVEL SECURITY;
ALTER TABLE turniej_osoby     ENABLE ROW LEVEL SECURITY;
ALTER TABLE turniej_druzyny   ENABLE ROW LEVEL SECURITY;
ALTER TABLE turniej_zawodnicy ENABLE ROW LEVEL SECURITY;

-- Turniej czyta każdy. `widocznosc = 'na_link'` znaczy „nie ma go na liście",
-- NIE „wiersza nie da się odczytać" — dokładnie ta sama, świadoma słabość co
-- przy `events` (polityka „Events readable by all"). Nie udajemy kontroli
-- dostępu, której tu nie ma; listy filtrują po `widocznosc` w zapytaniu.
DROP POLICY IF EXISTS "Turniej czyta kazdy" ON turnieje;
CREATE POLICY "Turniej czyta kazdy" ON turnieje FOR SELECT USING (true);

DROP POLICY IF EXISTS "Turniej zaklada zalogowany" ON turnieje;
CREATE POLICY "Turniej zaklada zalogowany" ON turnieje FOR INSERT
  WITH CHECK (auth.uid() = organizator_id);

DROP POLICY IF EXISTS "Turniej edytuje zarzadzajacy" ON turnieje;
CREATE POLICY "Turniej edytuje zarzadzajacy" ON turnieje FOR UPDATE
  USING      (czy_zarzadza_turniejem(id))
  WITH CHECK (czy_zarzadza_turniejem(id));

DROP POLICY IF EXISTS "Turniej kasuje organizator" ON turnieje;
CREATE POLICY "Turniej kasuje organizator" ON turnieje FOR DELETE
  USING (czy_organizator_turnieju(id));

-- Uprawnienia widzi zalogowany (plakietka „prowadzący" przy nazwisku),
-- nadaje WYŁĄCZNIE organizator — nie współorganizator z `moze_edytowac`.
-- Inaczej powstaje niekontrolowany łańcuch przekazywania, dokładnie ten sam
-- problem, który zamknięto przy delegatach meczu i uprawnieniach w grupie.
DROP POLICY IF EXISTS "Osoby turnieju czyta zalogowany" ON turniej_osoby;
CREATE POLICY "Osoby turnieju czyta zalogowany" ON turniej_osoby FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Osoby turnieju nadaje organizator" ON turniej_osoby;
CREATE POLICY "Osoby turnieju nadaje organizator" ON turniej_osoby FOR ALL
  USING      (czy_organizator_turnieju(turniej_id))
  WITH CHECK (czy_organizator_turnieju(turniej_id));

-- Lista drużyn jest publiczna (same nazwy — kolumny kontaktowe odebrane grantem).
DROP POLICY IF EXISTS "Druzyny czyta kazdy" ON turniej_druzyny;
CREATE POLICY "Druzyny czyta kazdy" ON turniej_druzyny FOR SELECT USING (true);

-- Zgłosić drużynę można tylko do turnieju, który realnie przyjmuje zgłoszenia,
-- i tylko jako jej kapitan. Sprawdzenie stanu turnieju siedzi TU, a nie w UI:
-- inaczej zgłoszenie wchodzi po zamknięciu zapisów jednym zapytaniem curlem.
DROP POLICY IF EXISTS "Druzyne zglasza zalogowany" ON turniej_druzyny;
CREATE POLICY "Druzyne zglasza zalogowany" ON turniej_druzyny FOR INSERT
  WITH CHECK (
    (auth.uid() = kapitan_id AND EXISTS (
       SELECT 1 FROM turnieje t WHERE t.id = turniej_id AND t.status = 'zapisy'))
    OR czy_zarzadza_druzynami(turniej_id)
  );

DROP POLICY IF EXISTS "Druzyne edytuje kapitan" ON turniej_druzyny;
CREATE POLICY "Druzyne edytuje kapitan" ON turniej_druzyny FOR UPDATE
  USING      (kapitan_id = auth.uid() OR czy_zarzadza_druzynami(turniej_id))
  WITH CHECK (kapitan_id = auth.uid() OR czy_zarzadza_druzynami(turniej_id));

DROP POLICY IF EXISTS "Druzyne kasuje organizator" ON turniej_druzyny;
CREATE POLICY "Druzyne kasuje organizator" ON turniej_druzyny FOR DELETE
  USING (czy_zarzadza_druzynami(turniej_id));

-- ŚCIANA LOGOWANIA. Skład to imiona kilkudziesięciu osób — nie wychodzi do
-- `anon`. To jest jednocześnie główny mechanizm zakładania kont w tym module.
DROP POLICY IF EXISTS "Sklad czyta zalogowany" ON turniej_zawodnicy;
CREATE POLICY "Sklad czyta zalogowany" ON turniej_zawodnicy FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Sklad prowadzi kapitan" ON turniej_zawodnicy;
CREATE POLICY "Sklad prowadzi kapitan" ON turniej_zawodnicy FOR ALL
  USING      (czy_kapitan_druzyny(druzyna_id))
  WITH CHECK (czy_kapitan_druzyny(druzyna_id));

-- Wyjątek do powyższego: zalogowany może przypisać SIEBIE do wolnego wiersza
-- składu — to jest „to ja" na `/t/[kod]`. Bez tej polityki jedyną drogą byłaby
-- funkcja SECURITY DEFINER, a wtedy kapitan nie mógłby przypisania cofnąć.
DROP POLICY IF EXISTS "Przypisz sie do wolnego wpisu" ON turniej_zawodnicy;
CREATE POLICY "Przypisz sie do wolnego wpisu" ON turniej_zawodnicy FOR UPDATE
  USING      (user_id IS NULL AND auth.uid() IS NOT NULL)
  WITH CHECK (user_id = auth.uid());


-- ── 6a. Ochrona przed samodzielnym przyjęciem drużyny ───────────────────────
-- Polityka „Druzyne edytuje kapitan" (punkt 6) pozwala kapitanowi zmienić
-- DOWOLNĄ kolumnę własnej drużyny — w tym `status`, czyli mógłby sam sobie
-- wpisać 'przyjeta'. Ta sama klasa błędu, którą migracja `132` naprawiała
-- w `event_participants`: „uczestnik zmienia własną DEKLARACJĘ, a nie swoje
-- MIEJSCE w składzie". Kapitan zmienia nazwę, kontakt i akceptację regulaminu
-- — status, przydział do grupy, rozstawienie i wpisowe zostają wyłącznie dla
-- zarządzających.

CREATE OR REPLACE FUNCTION pilnuj_wlasnej_druzyny()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF czy_zarzadza_druzynami(NEW.turniej_id) THEN
    RETURN NEW;                      -- zarządzający robi, co chce
  END IF;

  -- Zapis robi sam kapitan — pola zastrzeżone dla organizatora wracają do
  -- poprzednich wartości, niezależnie od tego, co przyszło z klienta.
  NEW.status                     := OLD.status;
  NEW.grupa_id                   := OLD.grupa_id;
  NEW.rozstawienie               := OLD.rozstawienie;
  NEW.pozycja_recznie             := OLD.pozycja_recznie;
  NEW.wpisowe_oplacone_at        := OLD.wpisowe_oplacone_at;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_pilnuj_wlasnej_druzyny ON turniej_druzyny;
CREATE TRIGGER trg_pilnuj_wlasnej_druzyny BEFORE UPDATE ON turniej_druzyny
  FOR EACH ROW EXECUTE FUNCTION pilnuj_wlasnej_druzyny();


-- ── 7. Wejście do drużyny: kod ──────────────────────────────────────────────
-- Jedna droga na trzy sytuacje: przejęcie kapitanatu drużyny dodanej ręcznie,
-- przypisanie się do istniejącego wiersza składu („to ja") i dopisanie nowego.
-- Wszystkie trzy sprawdzają to samo: stan turnieju, limit składu, unikalność
-- osoby w turnieju. Rozbicie na trzy ścieżki po stronie klienta rozjechałoby
-- te reguły — tak jak rozjechała się reguła pojemności zdublowana w trzech
-- funkcjach w `lib/events.ts`.

CREATE OR REPLACE FUNCTION dolacz_do_druzyny_kodem(
  p_kod          text,
  p_jako_kapitan boolean DEFAULT false,
  p_zawodnik_id  uuid    DEFAULT NULL,
  p_imie         text    DEFAULT NULL
)
RETURNS TABLE (druzyna_id uuid, turniej_id uuid,
               zostal_kapitanem boolean, zawodnik_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_druzyna  turniej_druzyny%ROWTYPE;
  v_turniej  turnieje%ROWTYPE;
  v_ile      int;
  v_kapitan  boolean := false;
  v_zawodnik uuid;
  v_imie     text;
  v_inna     text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby dołączyć do drużyny.';
  END IF;

  SELECT * INTO v_druzyna FROM turniej_druzyny
   WHERE upper(kod_dolaczenia) = upper(trim(p_kod));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono drużyny o tym kodzie.';
  END IF;

  SELECT * INTO v_turniej FROM turnieje WHERE id = v_druzyna.turniej_id;
  IF v_turniej.status IN ('zakonczony','odwolany') THEN
    RAISE EXCEPTION 'Ten turniej jest już zamknięty.';
  END IF;
  IF v_druzyna.status IN ('odrzucona','wycofana') THEN
    RAISE EXCEPTION 'Ta drużyna nie bierze udziału w turnieju.';
  END IF;

  -- 1. Kapitanat — pierwszy, kto otworzy link drużyny bez kapitana.
  --    Świadomy kompromis, ten sam co przy kodzie dołączenia do ekipy (094):
  --    kto ma link, ten wchodzi. Organizator dostaje powiadomienie i może
  --    kapitana zmienić, a kod — odświeżyć.
  IF p_jako_kapitan THEN
    IF v_druzyna.kapitan_id IS NOT NULL THEN
      RAISE EXCEPTION 'Ta drużyna ma już kapitana.';
    END IF;
    UPDATE turniej_druzyny SET kapitan_id = auth.uid() WHERE id = v_druzyna.id;
    v_kapitan := true;

    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (v_turniej.organizator_id, 'turniej_kapitan_przejal',
            'Drużyna ma kapitana',
            v_druzyna.nazwa || ' — ktoś przejął zarządzanie drużyną.',
            v_turniej.id);
  END IF;

  -- 2. Ta sama osoba nie gra w dwóch drużynach tego samego turnieju.
  SELECT d.nazwa INTO v_inna
    FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
   WHERE z.turniej_id = v_turniej.id AND z.user_id = auth.uid();
  IF v_inna IS NOT NULL THEN
    IF v_inna = v_druzyna.nazwa THEN
      SELECT id INTO v_zawodnik FROM turniej_zawodnicy
       WHERE druzyna_id = v_druzyna.id AND user_id = auth.uid();
      RETURN QUERY SELECT v_druzyna.id, v_turniej.id, v_kapitan, v_zawodnik;
      RETURN;
    END IF;
    RAISE EXCEPTION 'Grasz już w tym turnieju w drużynie %.', v_inna;
  END IF;

  -- 3a. „To ja" — wolny wiersz składu wpisany wcześniej przez kapitana.
  IF p_zawodnik_id IS NOT NULL THEN
    UPDATE turniej_zawodnicy SET user_id = auth.uid()
     WHERE id = p_zawodnik_id AND druzyna_id = v_druzyna.id AND user_id IS NULL
     RETURNING id INTO v_zawodnik;
    IF v_zawodnik IS NULL THEN
      RAISE EXCEPTION 'To miejsce w składzie jest już zajęte.';
    END IF;
  ELSE
  -- 3b. Nowy wiersz — imię z parametru albo z profilu.
    SELECT count(*) INTO v_ile FROM turniej_zawodnicy WHERE druzyna_id = v_druzyna.id;
    IF v_ile >= v_turniej.max_zawodnikow THEN
      RAISE EXCEPTION 'Skład jest pełny (% osób).', v_turniej.max_zawodnikow;
    END IF;

    v_imie := NULLIF(trim(coalesce(p_imie, '')), '');
    IF v_imie IS NULL THEN
      SELECT coalesce(NULLIF(trim(p.display_name), ''), 'Zawodnik')
        INTO v_imie FROM profiles p WHERE p.id = auth.uid();
    END IF;

    INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, user_id, imie, kapitan)
    VALUES (v_druzyna.id, v_turniej.id, auth.uid(), v_imie, v_kapitan)
    RETURNING id INTO v_zawodnik;
  END IF;

  RETURN QUERY SELECT v_druzyna.id, v_turniej.id, v_kapitan, v_zawodnik;
END $$;

GRANT EXECUTE ON FUNCTION dolacz_do_druzyny_kodem(text, boolean, uuid, text)
  TO authenticated;


-- ── 8. Kontakty kapitanów — wyłącznie dla organizatora ──────────────────────
-- Kolumny są odebrane grantem (punkt 3), więc jedyną drogą do nich jest ta
-- funkcja, która twardo sprawdza uprawnienie w środku.

CREATE OR REPLACE FUNCTION turniej_kontakty(p_turniej uuid)
RETURNS TABLE (druzyna_id uuid, druzyna text, kapitan text,
               telefon text, email text, oplacone boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT d.id, d.nazwa, d.kontakt_imie, d.kontakt_telefon, d.kontakt_email,
         d.wpisowe_oplacone_at IS NOT NULL
    FROM turniej_druzyny d
   WHERE d.turniej_id = p_turniej
     AND czy_zarzadza_druzynami(p_turniej)
     AND d.status <> 'odrzucona'
   ORDER BY d.created_at
$$;

GRANT EXECUTE ON FUNCTION turniej_kontakty(uuid) TO authenticated;


-- ── 9. Powiadomienia ────────────────────────────────────────────────────────
-- Kolumna `turniej_id` jest dokładaniem do istniejącej tabeli — wiersze sprzed
-- tej migracji mają NULL i nic się dla nich nie zmienia. Bez niej powiadomienie
-- turniejowe nie ma dokąd prowadzić: `celPowiadomienia()` rozpoznaje cel po
-- `event_id` albo `group_id`, a wiersz bez żadnego z nich renderuje się jako
-- martwy, nieklikalny akapit.

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS turniej_id uuid REFERENCES turnieje(id) ON DELETE CASCADE;

-- Zgłoszenie drużyny → organizator. Przy `wymaga_akceptacji = false` drużyna
-- wchodzi od razu jako przyjęta, więc treść jest inna: nie ma czego decydować.
--
-- CELOWO DWA PEŁNE INSERT-y, NIE JEDEN Z `CASE` NA KOLUMNIE `type`. Test
-- `typyPowiadomien.test.ts` wyciąga typ statyczną analizą — pierwszy literał
-- snake_case po nagłówku INSERT-u. `CASE WHEN … THEN 'literal'` ma SWÓJ
-- literał (wartość porównania) przed właściwym typem, więc wygrałby wyścig
-- i test złapałby fałszywy typ. Literał musi stać wprost po `user_id`.
CREATE OR REPLACE FUNCTION powiadom_o_zgloszeniu_druzyny()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_t turnieje%ROWTYPE;
BEGIN
  SELECT * INTO v_t FROM turnieje WHERE id = NEW.turniej_id;
  IF NEW.dodana_recznie OR v_t.organizator_id = auth.uid() THEN
    RETURN NEW;               -- organizator sam ją dopisał, nie budzimy go
  END IF;

  IF NEW.status = 'zgloszona' THEN
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (v_t.organizator_id, 'turniej_zgloszenie_druzyny',
            'Nowe zgłoszenie do turnieju', NEW.nazwa || ' — ' || v_t.nazwa, v_t.id);
  ELSE
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (v_t.organizator_id, 'turniej_druzyna_przyjeta',
            'Nowa drużyna w turnieju', NEW.nazwa || ' — ' || v_t.nazwa, v_t.id);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_zgloszenie_druzyny ON turniej_druzyny;
CREATE TRIGGER trg_zgloszenie_druzyny AFTER INSERT ON turniej_druzyny
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_zgloszeniu_druzyny();

-- Decyzja organizatora → kapitan. Tylko przy realnej zmianie statusu.
CREATE OR REPLACE FUNCTION powiadom_o_decyzji_druzyny()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_t turnieje%ROWTYPE;
BEGIN
  IF NEW.status = OLD.status OR NEW.kapitan_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO v_t FROM turnieje WHERE id = NEW.turniej_id;

  IF NEW.status = 'przyjeta' THEN
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (NEW.kapitan_id, 'turniej_druzyna_przyjeta',
            'Jesteście w turnieju',
            NEW.nazwa || ' gra w: ' || v_t.nazwa || '. Uzupełnij skład.', v_t.id);

  ELSIF NEW.status IN ('rezerwa','odrzucona') THEN
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (NEW.kapitan_id, 'turniej_druzyna_odrzucona',
            CASE WHEN NEW.status = 'rezerwa'
                 THEN 'Jesteście na liście rezerwowej'
                 ELSE 'Zgłoszenie nieprzyjęte' END,
            NEW.nazwa || ' — ' || v_t.nazwa, v_t.id);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_decyzja_druzyny ON turniej_druzyny;
CREATE TRIGGER trg_decyzja_druzyny AFTER UPDATE OF status ON turniej_druzyny
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_decyzji_druzyny();


-- ── 10. Push niesie turniej_id — ten sam wzorzec co migracja `136` ──────────
-- `wyslij_push_po_powiadomieniu()` (wyzwalacz z `102`, ostatnio przepisana
-- w `136`) buduje ładunek `net.http_post` z zamkniętej listy pól i NIE MA
-- wśród nich `turniej_id` — bez tego pola `adresPowiadomienia()` w funkcji
-- brzegowej `send-push` widzi tylko `event_id`/`group_id` (oba `NULL` dla
-- powiadomienia turniejowego) i push ląduje na `/`, mimo że dzwonek w apce
-- prowadzi poprawnie (`celPowiadomienia()` w `lib/notifications.ts`).
-- Ten sam błąd, który `136` naprawiało dla `claim_token`, tą samą metodą:
-- ciało skopiowane z ostatniej definicji, dołożona jedna linia.
CREATE OR REPLACE FUNCTION wyslij_push_po_powiadomieniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_url    TEXT;
  v_sekret TEXT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM profiles p
     WHERE p.id = NEW.user_id AND NEW.type = ANY(p.push_wylaczone)
  ) THEN
    RETURN NEW;
  END IF;

  SELECT wartosc INTO v_url    FROM konfiguracja_push WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_push WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-bojo-sekret', v_sekret
    ),
    body    := jsonb_build_object(
      'id',       NEW.id,
      'user_id',  NEW.user_id,
      'tytul',    NEW.title,
      'tresc',    NEW.body,
      'typ',      NEW.type,
      'event_id', NEW.event_id,
      'group_id', NEW.group_id,
      'claim_token', NEW.claim_token,
      -- NOWE (145).
      'turniej_id', NEW.turniej_id
    )
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 146_turniej_terminarz.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 146_turniej_terminarz.sql — moduł turniejowy, część 2: grupy, areny, mecze
-- ----------------------------------------------------------------------------
-- PO CO. Fundament (145) dał turniej, drużyny i skład. Ta migracja dokłada to,
-- co czyni z listy drużyn realny plan dnia: grupy do losowania, areny (boiska
-- turnieju — jeden turniej gra zwykle na 2-3 naraz) i mecze z terminarzem.
-- Generator terminarza (rozlosowanie grup, karuzela „każdy z każdym", drabinka
-- pucharowa, rozkład na areny i godziny) to CZYSTE funkcje w
-- `frontend/src/lib/turniejFormat.ts` — baza wyłącznie PRZYJMUJE gotowy plan
-- (`zapisz_terminarz`) i pilnuje jego integralności.
--
-- DLACZEGO KLIENT GENERUJE UUID-y MECZÓW. Mecze w drabince odwołują się do
-- SIEBIE NAWZAJEM (`zrodlo_a_mecz_id` — „zwycięzca meczu M9") jeszcze zanim
-- którykolwiek z nich istnieje w bazie. Jedno wielorzędowe `INSERT ... SELECT
-- FROM jsonb_array_elements()` z identyfikatorami nadanymi PRZEZ PRZEGLĄDARKĘ
-- (`crypto.randomUUID()`) rozwiązuje to bez dwóch przebiegów: PostgreSQL
-- sprawdza klucze obce dopiero PO zakończeniu całego INSERT-u, więc wzajemne
-- odwołania w jednej partii są poprawne.
--
-- WOLNE LOSY (drabinka niebędąca potęgą dwójki) WCHODZĄ OD RAZU JAKO
-- `walkower` (nie `zakonczony` — mecz nigdy się nie odbył, drużyna awansuje
-- bez gry, do tego służy kolumna `walkower_dla`). Wyzwalacz `propaguj_zwyciezce`
-- słucha UPDATE, nie INSERT, więc
-- nie odpaliłby się dla nich sam — `zapisz_terminarz()` na końcu woła wprost
-- `propaguj_zwyciezce_dla()` (tę samą funkcję, którą w locie wywołuje
-- wyzwalacz) dla każdego świeżo wstawionego meczu o statusie innym niż
-- `zaplanowany`. Wolne losy istnieją WYŁĄCZNIE w pierwszej rundzie drabinki,
-- więc jeden przebieg wystarcza — nie ma kaskady głębszej niż jeden poziom.
-- ============================================================================

-- ── 1. Grupy fazy grupowej ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turniej_grupy (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id    uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  nazwa         text NOT NULL,                 -- 'A', 'B', 'C', …
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (turniej_id, nazwa)
);

ALTER TABLE turniej_druzyny DROP CONSTRAINT IF EXISTS fk_druzyna_grupa;
ALTER TABLE turniej_druzyny ADD CONSTRAINT fk_druzyna_grupa
  FOREIGN KEY (grupa_id) REFERENCES turniej_grupy(id) ON DELETE SET NULL;

ALTER TABLE turniej_grupy ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Grupy turnieju czyta kazdy" ON turniej_grupy;
CREATE POLICY "Grupy turnieju czyta kazdy" ON turniej_grupy FOR SELECT USING (true);
DROP POLICY IF EXISTS "Grupy turnieju zarzadza organizator" ON turniej_grupy;
CREATE POLICY "Grupy turnieju zarzadza organizator" ON turniej_grupy FOR ALL
  USING      (czy_zarzadza_turniejem(turniej_id))
  WITH CHECK (czy_zarzadza_turniejem(turniej_id));


-- ── 2. Areny (boiska turnieju) ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turniej_areny (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id    uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  nazwa         text NOT NULL CHECK (char_length(nazwa) BETWEEN 1 AND 40),
  field_id      uuid REFERENCES fields(id) ON DELETE SET NULL,
  kolejnosc     int NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (turniej_id, nazwa)
);

ALTER TABLE turniej_areny ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Areny turnieju czyta kazdy" ON turniej_areny;
CREATE POLICY "Areny turnieju czyta kazdy" ON turniej_areny FOR SELECT USING (true);
DROP POLICY IF EXISTS "Areny turnieju zarzadza organizator" ON turniej_areny;
CREATE POLICY "Areny turnieju zarzadza organizator" ON turniej_areny FOR ALL
  USING      (czy_zarzadza_turniejem(turniej_id))
  WITH CHECK (czy_zarzadza_turniejem(turniej_id));

-- Turniej bez ani jednej areny nie ma jak dostać terminarza — kreator (Etap 0)
-- o nie pyta, więc każdy nowy turniej dostaje jedną domyślną, którą organizator
-- może potem przemianować albo dołożyć kolejne w panelu.
CREATE OR REPLACE FUNCTION utworz_domyslna_arene()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (NEW.id, 'Boisko 1', 1);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_domyslna_arena ON turnieje;
CREATE TRIGGER trg_domyslna_arena AFTER INSERT ON turnieje
  FOR EACH ROW EXECUTE FUNCTION utworz_domyslna_arene();


-- ── 3. Mecze (faza grupowa, liga, drabinka pucharowa) ───────────────────────

CREATE TABLE IF NOT EXISTS turniej_mecze (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id         uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  numer              int NOT NULL,             -- „M12" na terminarzu, kolejność w turnieju
  faza               text NOT NULL DEFAULT 'grupa'
                       -- `1/32` domyka drabinkę dla górnej granicy `max_druzyn` (64,
                       -- migracja 145) — bez niej 6-rundowa drabinka nie miałaby nazwy
                       -- dla swojej pierwszej rundy.
                       CHECK (faza IN ('grupa','liga','1/32','1/16','1/8','cwierc',
                                       'polfinal','o_3_miejsce','final')),
  grupa_id           uuid REFERENCES turniej_grupy(id) ON DELETE CASCADE,
  kolejka            int,
  pozycja_w_drabince int,

  druzyna_a_id       uuid REFERENCES turniej_druzyny(id) ON DELETE SET NULL,
  druzyna_b_id       uuid REFERENCES turniej_druzyny(id) ON DELETE SET NULL,
  -- W drabince: z którego meczu „spływa" drużyna do tego slotu, i czy to
  -- zwycięzca czy przegrany źródłowego meczu (mecz o 3. miejsce bierze
  -- przegranych z półfinałów).
  zrodlo_a_mecz_id   uuid REFERENCES turniej_mecze(id) ON DELETE SET NULL,
  zrodlo_b_mecz_id   uuid REFERENCES turniej_mecze(id) ON DELETE SET NULL,
  zrodlo_a_typ       text CHECK (zrodlo_a_typ IN ('zwyciezca','przegrany')),
  zrodlo_b_typ       text CHECK (zrodlo_b_typ IN ('zwyciezca','przegrany')),

  arena_id           uuid REFERENCES turniej_areny(id) ON DELETE SET NULL,
  zaplanowany_at     timestamptz,
  prowadzacy_id      uuid REFERENCES auth.users ON DELETE SET NULL,

  status             text NOT NULL DEFAULT 'zaplanowany'
                       CHECK (status IN ('zaplanowany','trwa','zakonczony',
                                         'walkower','odwolany')),
  rozpoczety_at      timestamptz,
  zakonczony_at      timestamptz,
  wynik_a            int NOT NULL DEFAULT 0,
  wynik_b            int NOT NULL DEFAULT 0,
  sety               jsonb,                    -- [{a:21,b:18},…] — siatkówka
  karne_a            int,
  karne_b            int,
  wynik_recznie      boolean NOT NULL DEFAULT false,
  walkower_dla       uuid REFERENCES turniej_druzyny(id) ON DELETE SET NULL,
  zwyciezca_id       uuid REFERENCES turniej_druzyny(id) ON DELETE SET NULL,
  mvp_zawodnik_id    uuid REFERENCES turniej_zawodnicy(id) ON DELETE SET NULL,
  notatka            text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT turniej_mecze_rozne_druzyny
    CHECK (druzyna_a_id IS NULL OR druzyna_b_id IS NULL OR druzyna_a_id <> druzyna_b_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mecz_numer_w_turnieju ON turniej_mecze(turniej_id, numer);
CREATE INDEX IF NOT EXISTS idx_mecze_turniej ON turniej_mecze(turniej_id);
CREATE INDEX IF NOT EXISTS idx_mecze_grupa   ON turniej_mecze(grupa_id);
CREATE INDEX IF NOT EXISTS idx_mecze_druzyna_a ON turniej_mecze(druzyna_a_id);
CREATE INDEX IF NOT EXISTS idx_mecze_druzyna_b ON turniej_mecze(druzyna_b_id);
CREATE INDEX IF NOT EXISTS idx_mecze_zrodlo_a ON turniej_mecze(zrodlo_a_mecz_id);
CREATE INDEX IF NOT EXISTS idx_mecze_zrodlo_b ON turniej_mecze(zrodlo_b_mecz_id);

DROP TRIGGER IF EXISTS trg_mecze_updated ON turniej_mecze;
CREATE TRIGGER trg_mecze_updated BEFORE UPDATE ON turniej_mecze
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();


-- ── 4. Kto prowadzi mecz — funkcja pomocnicza do polityk ────────────────────
-- Trzecia droga (obok organizatora i `moze_prowadzic` ogólnego) jest CELOWO
-- najwęższa: `prowadzacy_id` wpisany wprost na TYM JEDNYM meczu, bez żadnego
-- uprawnienia w `turniej_osoby`. Organizator turnieju na kilku boiskach naraz
-- oddaje telefon koledze na czas jednego meczu, nie na cały turniej.

CREATE OR REPLACE FUNCTION czy_prowadzi_mecz(p_mecz uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM turniej_mecze m
    WHERE m.id = p_mecz
      AND (
        czy_zarzadza_turniejem(m.turniej_id)
        OR m.prowadzacy_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM turniej_osoby o
          WHERE o.turniej_id = m.turniej_id AND o.user_id = auth.uid() AND o.moze_prowadzic
        )
      )
  )
$$;

GRANT EXECUTE ON FUNCTION czy_prowadzi_mecz(uuid) TO anon, authenticated;

ALTER TABLE turniej_mecze ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Mecze turnieju czyta kazdy" ON turniej_mecze;
CREATE POLICY "Mecze turnieju czyta kazdy" ON turniej_mecze FOR SELECT USING (true);
DROP POLICY IF EXISTS "Mecze wstawia i kasuje zarzadzajacy" ON turniej_mecze;
CREATE POLICY "Mecze wstawia i kasuje zarzadzajacy" ON turniej_mecze FOR INSERT
  WITH CHECK (czy_zarzadza_turniejem(turniej_id));
DROP POLICY IF EXISTS "Mecze kasuje zarzadzajacy" ON turniej_mecze;
CREATE POLICY "Mecze kasuje zarzadzajacy" ON turniej_mecze FOR DELETE
  USING (czy_zarzadza_turniejem(turniej_id));
DROP POLICY IF EXISTS "Mecz aktualizuje kto go prowadzi" ON turniej_mecze;
CREATE POLICY "Mecz aktualizuje kto go prowadzi" ON turniej_mecze FOR UPDATE
  USING      (czy_prowadzi_mecz(id))
  WITH CHECK (czy_prowadzi_mecz(id));


-- ── 5. Propagacja zwycięzcy w drabince ───────────────────────────────────────
-- Wyzwalacz, nie kod w przeglądarce: prowadzący kończy mecz na boisku, przy
-- słabym zasięgu, i jeśli drugi zapis (z klienta) nie przejdzie, kolejna runda
-- zostaje bez drużyny — i nikt tego nie zauważy do momentu, w którym trzeba ją
-- rozegrać.
--
-- Sama praca siedzi w osobnej funkcji (nie tylko w treści wyzwalacza), bo
-- potrzebuje jej też `zapisz_terminarz()` dla wolnych losów wstawianych OD RAZU
-- jako `walkower` — tam nie ma żadnej realnej ZMIANY (OLD i NEW byłyby
-- identyczne przy udawanym „dotknięciu"), więc wyzwalacz UPDATE nigdy by się
-- nie odpalił z realną pracą do zrobienia.

CREATE OR REPLACE FUNCTION propaguj_zwyciezce_dla(p_mecz uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_zwyciezca uuid;
  v_druzyna_a uuid;
  v_druzyna_b uuid;
  v_przegrany uuid;
BEGIN
  SELECT zwyciezca_id, druzyna_a_id, druzyna_b_id INTO v_zwyciezca, v_druzyna_a, v_druzyna_b
    FROM turniej_mecze WHERE id = p_mecz;
  IF v_zwyciezca IS NULL THEN RETURN; END IF;   -- remis bez karnych — jeszcze nierozstrzygnięty

  v_przegrany := CASE WHEN v_zwyciezca = v_druzyna_a THEN v_druzyna_b ELSE v_druzyna_a END;

  UPDATE turniej_mecze SET druzyna_a_id = v_zwyciezca
   WHERE zrodlo_a_mecz_id = p_mecz AND zrodlo_a_typ = 'zwyciezca';
  UPDATE turniej_mecze SET druzyna_b_id = v_zwyciezca
   WHERE zrodlo_b_mecz_id = p_mecz AND zrodlo_b_typ = 'zwyciezca';
  IF v_przegrany IS NOT NULL THEN
    UPDATE turniej_mecze SET druzyna_a_id = v_przegrany
     WHERE zrodlo_a_mecz_id = p_mecz AND zrodlo_a_typ = 'przegrany';
    UPDATE turniej_mecze SET druzyna_b_id = v_przegrany
     WHERE zrodlo_b_mecz_id = p_mecz AND zrodlo_b_typ = 'przegrany';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION propaguj_zwyciezce()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status NOT IN ('zakonczony','walkower') THEN RETURN NEW; END IF;
  IF OLD.status = NEW.status AND OLD.zwyciezca_id IS NOT DISTINCT FROM NEW.zwyciezca_id THEN
    RETURN NEW;                        -- „dotknięcie" bez realnej zmiany — nic do zrobienia
  END IF;
  PERFORM propaguj_zwyciezce_dla(NEW.id);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_propaguj_zwyciezce ON turniej_mecze;
CREATE TRIGGER trg_propaguj_zwyciezce AFTER UPDATE ON turniej_mecze
  FOR EACH ROW EXECUTE FUNCTION propaguj_zwyciezce();


-- ── 6. Zapis wygenerowanego terminarza ───────────────────────────────────────
-- Jedna funkcja na cały terminarz, nie mecz po meczu — wielorzędowy INSERT
-- pozwala meczom w tej samej partii odwoływać się do siebie nawzajem
-- (`zrodlo_a_mecz_id`/`zrodlo_b_mecz_id`), patrz nagłówek pliku.

CREATE OR REPLACE FUNCTION zapisz_terminarz(p_turniej uuid, p_mecze jsonb)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_niedokonczone int;
  v_wstawiono int;
BEGIN
  IF NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Brak uprawnień do edycji terminarza tego turnieju.';
  END IF;

  -- Terminarz można wygenerować od nowa TYLKO, gdy żaden mecz jeszcze się nie
  -- zaczął — inaczej „Wygeneruj ponownie" skasowałoby rozegrane wyniki.
  SELECT count(*) INTO v_niedokonczone FROM turniej_mecze
   WHERE turniej_id = p_turniej AND status <> 'zaplanowany';
  IF v_niedokonczone > 0 THEN
    RAISE EXCEPTION 'Terminarz ma % nie w pełni zaplanowanych meczów — nie można go nadpisać.', v_niedokonczone;
  END IF;

  DELETE FROM turniej_mecze WHERE turniej_id = p_turniej;

  INSERT INTO turniej_mecze (
    id, turniej_id, numer, faza, grupa_id, kolejka, pozycja_w_drabince,
    druzyna_a_id, druzyna_b_id, zrodlo_a_mecz_id, zrodlo_b_mecz_id,
    zrodlo_a_typ, zrodlo_b_typ, arena_id, zaplanowany_at, status,
    zwyciezca_id, walkower_dla
  )
  SELECT
    (m->>'id')::uuid, p_turniej, (m->>'numer')::int, m->>'faza',
    NULLIF(m->>'grupaId','')::uuid, (m->>'kolejka')::int, (m->>'pozycjaWDrabince')::int,
    NULLIF(m->>'druzynaAId','')::uuid, NULLIF(m->>'druzynaBId','')::uuid,
    NULLIF(m->>'zrodloAMeczId','')::uuid, NULLIF(m->>'zrodloBMeczId','')::uuid,
    NULLIF(m->>'zrodloATyp',''), NULLIF(m->>'zrodloBTyp',''),
    NULLIF(m->>'arenaId','')::uuid, (m->>'zaplanowanyAt')::timestamptz,
    coalesce(NULLIF(m->>'status',''), 'zaplanowany'),
    NULLIF(m->>'zwyciezcaId','')::uuid, NULLIF(m->>'walkowerDla','')::uuid
  FROM jsonb_array_elements(p_mecze) AS m;
  GET DIAGNOSTICS v_wstawiono = ROW_COUNT;

  -- Wolne losy w pierwszej rundzie wchodzą od razu jako `walkower` — wołamy
  -- propagację wprost (nie przez UPDATE-wyzwalacz: między świeżym INSERT-em
  -- a jakimkolwiek „dotknięciem" nie ma żadnej RÓŻNICY, więc wyzwalacz nigdy
  -- by się nie odpalił z realną pracą), żeby drugi poziom drabinki od razu
  -- poznał swoją drużynę.
  PERFORM propaguj_zwyciezce_dla(id) FROM turniej_mecze
   WHERE turniej_id = p_turniej AND status <> 'zaplanowany';

  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  SELECT DISTINCT z.user_id, 'turniej_terminarz_gotowy', 'Terminarz gotowy',
         'Sprawdź, kiedy gracie — ' || t.nazwa, p_turniej
    FROM turniej_zawodnicy z
    JOIN turnieje t ON t.id = p_turniej
   WHERE z.turniej_id = p_turniej AND z.user_id IS NOT NULL;

  RETURN v_wstawiono;
END $$;

GRANT EXECUTE ON FUNCTION zapisz_terminarz(uuid, jsonb) TO authenticated;


-- ── 7. Przesunięcie terminarza — organizator turniej się opóźnia ────────────

CREATE OR REPLACE FUNCTION przesun_terminarz(p_turniej uuid, p_od_meczu uuid, p_minuty int)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_od timestamptz;
  v_ile int;
BEGIN
  IF NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Brak uprawnień do zmiany terminarza tego turnieju.';
  END IF;

  SELECT zaplanowany_at INTO v_od FROM turniej_mecze
   WHERE id = p_od_meczu AND turniej_id = p_turniej;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono meczu w tym turnieju.';
  END IF;
  -- Osobny komunikat: `v_od IS NULL` przy znalezionym wierszu znaczy co innego
  -- niż brak meczu — mecz istnieje, ale nie ma jeszcze ustalonej godziny,
  -- więc nie ma od czego liczyć przesunięcia.
  IF v_od IS NULL THEN
    RAISE EXCEPTION 'Ten mecz nie ma jeszcze ustalonej godziny — nie da się liczyć przesunięcia od niego.';
  END IF;

  UPDATE turniej_mecze
     SET zaplanowany_at = zaplanowany_at + make_interval(mins => p_minuty)
   WHERE turniej_id = p_turniej AND status = 'zaplanowany' AND zaplanowany_at >= v_od;
  GET DIAGNOSTICS v_ile = ROW_COUNT;

  IF v_ile > 0 THEN
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    SELECT DISTINCT z.user_id, 'turniej_zmiana_terminu', 'Zmiana terminarza',
           format('Terminarz przesunięty o %s min — %s', p_minuty, t.nazwa), p_turniej
      FROM turniej_mecze m
      JOIN turniej_zawodnicy z ON z.druzyna_id IN (m.druzyna_a_id, m.druzyna_b_id)
      JOIN turnieje t ON t.id = p_turniej
     WHERE m.turniej_id = p_turniej AND z.user_id IS NOT NULL
       AND m.zaplanowany_at >= v_od + make_interval(mins => p_minuty);
  END IF;

  RETURN v_ile;
END $$;

GRANT EXECUTE ON FUNCTION przesun_terminarz(uuid, uuid, int) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 147_turniej_rozgrywka.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 147_turniej_rozgrywka.sql — moduł turniejowy, część 3: rozgrywka na żywo
-- ----------------------------------------------------------------------------
-- PO CO. Terminarz (146) dał plan dnia. Ta migracja dokłada to, co prowadzący
-- realnie robi na boisku: zapisuje gole/kartki/punkty w trakcie meczu i kończy
-- go wynikiem. Konsola prowadzącego (przeglądarka) to jedyny klient — logika
-- liczenia wyniku i wyznaczania zwycięzcy siedzi w bazie, nie w komponencie,
-- bo dwie ścieżki (RPC i ewentualny przyszły import wyniku) muszą liczyć
-- identycznie.
--
-- SIATKÓWKA/PLAŻÓWKA NIE UŻYWA TEJ TABELI. Tam liczy się WYGRANY SET, nie
-- pojedynczy punkt — dziesiątki punktów meczu zaśmiecałyby `turniej_zdarzenia`
-- bez żadnej korzyści (i tak nie obiecujemy klasyfikacji strzelców dla tych
-- sportów, patrz `docs/turnieje-plan-srednie-klocki.md` §N). Wynik siatkówki
-- (`turniej_mecze.sety` — JSON punktów w każdym secie, `wynik_a`/`wynik_b` —
-- liczba wygranych setów) zapisuje wprost `updateMecz()` z `wynik_recznie = true`.
-- `przelicz_wynik_meczu()` NIGDY nie rusza meczu bez zdarzeń — te dwie ścieżki
-- się nie mieszają.
--
-- SAMOBÓJCZY DOLICZA SIĘ PRZECIWNIKOWI. `druzyna_id` na zdarzeniu to drużyna
-- pechowego zawodnika (żeby dało się pokazać „samobójczy — Jan Kowalski (Drużyna
-- A)"), ale w liczniku wyniku ten gol dopisuje się DRUGIEJ stronie.
-- ============================================================================

-- ── 1. Zdarzenia meczowe ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turniej_zdarzenia (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mecz_id             uuid NOT NULL REFERENCES turniej_mecze ON DELETE CASCADE,
  turniej_id          uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  druzyna_id          uuid NOT NULL REFERENCES turniej_druzyny ON DELETE CASCADE,
  zawodnik_id         uuid REFERENCES turniej_zawodnicy ON DELETE SET NULL,
  asysta_zawodnik_id  uuid REFERENCES turniej_zawodnicy ON DELETE SET NULL,
  typ                 text NOT NULL CHECK (typ IN ('gol','samobojczy','zolta','czerwona','punkty')),
  wartosc             int NOT NULL DEFAULT 1 CHECK (wartosc BETWEEN 1 AND 3),
  minuta              int CHECK (minuta IS NULL OR minuta BETWEEN 0 AND 200),
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_zdarzenia_mecz ON turniej_zdarzenia(mecz_id);
CREATE INDEX IF NOT EXISTS idx_zdarzenia_zawodnik ON turniej_zdarzenia(zawodnik_id) WHERE zawodnik_id IS NOT NULL;

-- turniej_id ustawia trigger z JEDNEGO źródła prawdy (mecz_id) — ten sam wzorzec
-- co `ustaw_turniej_zawodnika()` (145) dla `turniej_zawodnicy.turniej_id`.
CREATE OR REPLACE FUNCTION ustaw_turniej_zdarzenia()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT m.turniej_id INTO NEW.turniej_id FROM turniej_mecze m WHERE m.id = NEW.mecz_id;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_zdarzenia_turniej ON turniej_zdarzenia;
CREATE TRIGGER trg_zdarzenia_turniej BEFORE INSERT ON turniej_zdarzenia
  FOR EACH ROW EXECUTE FUNCTION ustaw_turniej_zdarzenia();

ALTER TABLE turniej_zdarzenia ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Zdarzenia czyta kazdy" ON turniej_zdarzenia;
CREATE POLICY "Zdarzenia czyta kazdy" ON turniej_zdarzenia FOR SELECT USING (true);

-- Zdarzenie wolno dopisać/cofnąć TYLKO, gdy mecz jeszcze nie jest rozstrzygnięty —
-- inaczej dopisanie gola PO `zakoncz_mecz()` zmieniłoby wynik bez ponownego
-- wyznaczenia zwycięzcy (ten liczy się raz, w momencie kończenia meczu).
DROP POLICY IF EXISTS "Zdarzenia zarzadza prowadzacy" ON turniej_zdarzenia;
CREATE POLICY "Zdarzenia zarzadza prowadzacy" ON turniej_zdarzenia FOR INSERT
  WITH CHECK (
    czy_prowadzi_mecz(mecz_id)
    AND EXISTS (SELECT 1 FROM turniej_mecze m WHERE m.id = mecz_id AND m.status IN ('zaplanowany','trwa'))
  );
DROP POLICY IF EXISTS "Zdarzenia kasuje prowadzacy" ON turniej_zdarzenia;
CREATE POLICY "Zdarzenia kasuje prowadzacy" ON turniej_zdarzenia FOR DELETE
  USING (
    czy_prowadzi_mecz(mecz_id)
    AND EXISTS (SELECT 1 FROM turniej_mecze m WHERE m.id = mecz_id AND m.status IN ('zaplanowany','trwa'))
  );


-- ── 2. Przeliczenie wyniku ze zdarzeń ────────────────────────────────────────

CREATE OR REPLACE FUNCTION przelicz_wynik_meczu(p_mecz uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_a uuid;
  v_b uuid;
  v_wynik_a int;
  v_wynik_b int;
BEGIN
  SELECT druzyna_a_id, druzyna_b_id INTO v_a, v_b FROM turniej_mecze WHERE id = p_mecz;

  SELECT
    coalesce(sum(CASE
      WHEN typ IN ('gol','punkty') AND druzyna_id = v_a THEN wartosc
      WHEN typ = 'samobojczy'      AND druzyna_id = v_b THEN wartosc
      ELSE 0 END), 0),
    coalesce(sum(CASE
      WHEN typ IN ('gol','punkty') AND druzyna_id = v_b THEN wartosc
      WHEN typ = 'samobojczy'      AND druzyna_id = v_a THEN wartosc
      ELSE 0 END), 0)
    INTO v_wynik_a, v_wynik_b
  FROM turniej_zdarzenia WHERE mecz_id = p_mecz;

  UPDATE turniej_mecze SET wynik_a = v_wynik_a, wynik_b = v_wynik_b, wynik_recznie = false
   WHERE id = p_mecz;
END $$;

CREATE OR REPLACE FUNCTION trg_przelicz_wynik_meczu()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM przelicz_wynik_meczu(COALESCE(NEW.mecz_id, OLD.mecz_id));
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_zdarzenia_przelicz ON turniej_zdarzenia;
CREATE TRIGGER trg_zdarzenia_przelicz AFTER INSERT OR DELETE ON turniej_zdarzenia
  FOR EACH ROW EXECUTE FUNCTION trg_przelicz_wynik_meczu();


-- ── 3. Zakończenie meczu ─────────────────────────────────────────────────────
-- Jedna funkcja dla WSZYSTKICH sportów: wynik_a/wynik_b w tym momencie już
-- niesie prawdę (dla piłki/koszykówki — z sumy zdarzeń; dla siatkówki —
-- z liczby wygranych setów, zapisanej wprost przez klienta). Karne mają sens
-- wyłącznie przy remisie w fazie innej niż grupowa/liga — remis w grupie jest
-- normalnym wynikiem, remis w drabince wymaga rozstrzygnięcia, bo inaczej
-- `propaguj_zwyciezce` (146) nie miałby kogo przenieść do kolejnej rundy.

CREATE OR REPLACE FUNCTION zakoncz_mecz(
  p_mecz uuid,
  p_karne_a int DEFAULT NULL,
  p_karne_b int DEFAULT NULL,
  p_mvp_zawodnik_id uuid DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_mecz turniej_mecze%ROWTYPE;
  v_zwyciezca uuid;
BEGIN
  IF NOT czy_prowadzi_mecz(p_mecz) THEN
    RAISE EXCEPTION 'Brak uprawnień do zakończenia tego meczu.';
  END IF;

  SELECT * INTO v_mecz FROM turniej_mecze WHERE id = p_mecz;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono meczu.';
  END IF;
  IF v_mecz.status NOT IN ('zaplanowany','trwa') THEN
    RAISE EXCEPTION 'Ten mecz jest już zakończony.';
  END IF;

  IF v_mecz.wynik_a > v_mecz.wynik_b THEN
    v_zwyciezca := v_mecz.druzyna_a_id;
  ELSIF v_mecz.wynik_b > v_mecz.wynik_a THEN
    v_zwyciezca := v_mecz.druzyna_b_id;
  ELSIF p_karne_a IS NOT NULL AND p_karne_b IS NOT NULL AND p_karne_a <> p_karne_b THEN
    v_zwyciezca := CASE WHEN p_karne_a > p_karne_b THEN v_mecz.druzyna_a_id ELSE v_mecz.druzyna_b_id END;
  ELSE
    v_zwyciezca := NULL;  -- remis — dozwolony wyłącznie w grupie/lidze, patrz niżej
  END IF;

  IF v_mecz.faza NOT IN ('grupa','liga') AND v_zwyciezca IS NULL THEN
    RAISE EXCEPTION 'Remis w fazie pucharowej wymaga wyniku rzutów karnych.';
  END IF;

  UPDATE turniej_mecze SET
    status = 'zakonczony',
    zakonczony_at = now(),
    karne_a = p_karne_a,
    karne_b = p_karne_b,
    zwyciezca_id = v_zwyciezca,
    mvp_zawodnik_id = p_mvp_zawodnik_id
   WHERE id = p_mecz;
END $$;

GRANT EXECUTE ON FUNCTION zakoncz_mecz(uuid, int, int, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 148_kasowanie_meczu_z_prosba.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 148: Mecz z NIEROZPATRZONĄ prośbą o dołączenie znowu da się usunąć.
--
-- OBJAW: organizator klika „Usuń mecz", mecz zostaje. Warunek: ktoś czeka na
-- akceptację zapisu (`pending_approval = true`). W bazie:
--
--   insert or update on table "notifications" violates foreign key constraint
--   "notifications_event_id_fkey"
--
-- PRZYCZYNA: `powiadom_o_odrzuceniu_prosby()` wisi na `BEFORE DELETE ON
-- event_participants`. Przy `DELETE FROM events` sekwencja jest taka: wiersz
-- meczu znika → `ON DELETE CASCADE` kasuje uczestników → odpala ich
-- `BEFORE DELETE`. Wyzwalacz wstawia wtedy powiadomienie wskazujące na mecz,
-- którego już nie ma, i klucz obcy wywraca całe kasowanie.
--
-- TO JEST REGRESJA, NIE NOWY BŁĄD — i to jest w tej migracji najważniejsze.
-- `116` naprawiła dokładnie to samo, osłoną `IF NOT FOUND THEN RETURN OLD`.
-- `135` dokładała do tej funkcji inny warunek (anulowanie własnej prośby to nie
-- odrzucenie przez organizatora) i wzięła ciało z `076` — czyli z wersji SPRZED
-- `116`. Osłona zniknęła po cichu: `CREATE OR REPLACE FUNCTION` nie mówi, co
-- właśnie nadpisał, a żaden test tej ścieżki wtedy nie pilnował.
--
-- Dlatego ta migracja NIE tylko przywraca osłonę: razem z nią wchodzi
-- `supabase/test/kasowanie-meczu.sql` (uruchamiany przez `baza-testowa.sh`,
-- czyli w CI), który sprawdza OBIE strony naraz — że mecz z czekającą prośbą
-- daje się usunąć ORAZ że odrzucenie pojedynczej prośby dalej powiadamia.
-- Bez tej drugiej asercji „naprawą" byłoby wyłączenie powiadomienia.
--
-- Ciało poniżej = wersja z `135` (warunek `auth.uid()`) + osłona z `116`.
-- Migracja jest idempotentna.

CREATE OR REPLACE FUNCTION powiadom_o_odrzuceniu_prosby()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tytul TEXT; v_data DATE; v_godz TIME;
BEGIN
  IF OLD.pending_approval IS NOT TRUE OR OLD.user_id IS NULL THEN RETURN OLD; END IF;

  -- Z `135`: gracz wycofał prośbę sam (przycisk „Anuluj" w banerze „Oczekujesz
  -- na akceptację" woła ten sam DELETE co odrzucenie przez organizatora).
  -- „Organizator nie przyjął Twojej prośby" byłoby wtedy nieprawdą — i to
  -- nieprawdą obciążającą organizatora.
  IF auth.uid() IS NOT DISTINCT FROM OLD.user_id THEN RETURN OLD; END IF;

  SELECT coalesce(title, sport), event_date, event_time INTO v_tytul, v_data, v_godz
    FROM events WHERE id = OLD.event_id;

  -- Z `116`: meczu już nie ma, czyli to kaskada z `DELETE FROM events`. Nikt
  -- niczego nie odrzucił — zniknęło całe wydarzenie, a o tym mówi osobne
  -- powiadomienie `mecz_usuniety` (`powiadom_o_usunieciu_meczu()`, `116`).
  IF NOT FOUND THEN RETURN OLD; END IF;

  INSERT INTO notifications (user_id, type, title, body, event_id)
  VALUES (OLD.user_id, 'prosba_odrzucona', 'Prośba o dołączenie odrzucona',
    'Organizator nie przyjął Twojej prośby o dołączenie do meczu: ' || coalesce(v_tytul,'mecz')
      || ' — ' || to_char(v_data,'DD.MM') || ', godz. ' || to_char(v_godz,'HH24:MI') || '.',
    OLD.event_id);
  RETURN OLD;
END; $$;

DROP TRIGGER IF EXISTS trg_powiadom_o_odrzuceniu_prosby ON event_participants;
CREATE TRIGGER trg_powiadom_o_odrzuceniu_prosby
  BEFORE DELETE ON event_participants
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_odrzuceniu_prosby();


-- ─────────────────────────────────────────────────────────────────────────
-- 149_alert_czas_kanaly_i_wylaczanie.sql
-- ─────────────────────────────────────────────────────────────────────────
-- =============================================================================
-- 149 — Alert o nowych meczach: czas życia, pora dnia, kanały i WYŁĄCZNIK
-- =============================================================================
--
-- DLACZEGO POWSTAŁA
--
-- Alert (`game_alerts`, migracja 025) miał dotąd jeden wymiar czasu: dni
-- tygodnia, na które ma polować. Nie miał ani pory dnia (ktoś pracujący do 17
-- dostawał alerty o meczach o 10:00), ani własnego czasu życia — raz założony
-- działał w nieskończoność.
--
-- Decyzja właściciela (2026-09-14): alert jest domyślnie BEZTERMINOWY. To dobry
-- wybór dla człowieka, który naprawdę czeka na mecz, ale ma jeden warunek bez
-- którego zamienia się w spam: musi dać się wyłączyć Z SAMEJ WIADOMOŚCI, bez
-- logowania. Mail czyta się w skrzynce, często na innym urządzeniu i pół roku
-- po założeniu alertu — „wejdź do aplikacji i znajdź okno alertu" nie jest
-- wtedy żadnym wyjściem. Stąd `wylacz_token` i funkcja niżej.
--
-- MOŻNA PUŚCIĆ DRUGI RAZ. Każdy krok jest `IF NOT EXISTS` / `DROP … IF EXISTS`,
-- bo migracje w tym repo wkleja się ręcznie do SQL Editora i przerwanie
-- w połowie zdarzyło się już wcześniej (patrz `118_rezerwa_czas_w_minutach`).
-- =============================================================================

-- ── 1. Promień do 100 km ─────────────────────────────────────────────────────
-- Suwak odległości w filtrach sięga od 2026-09-14 do 100 km (`PROMIENIE_SUWAK_KM`
-- w `lib/miejscowosci.ts`). Alert bierze promień z tych samych filtrów, więc bez
-- poszerzenia tego ograniczenia zapis alertu z promieniem 65/80/100 km odbijałby
-- się od bazy — i to nie przy zakładaniu, tylko przy próbie zapisu, czyli po
-- wypełnieniu całego okna.
--
-- Ograniczenie z `025` powstało inline, więc nazywa się `game_alerts_radius_km_check`.
-- Zdejmujemy je po nazwie i zakładamy własne, NAZWANE — żeby następna zmiana nie
-- musiała zgadywać, jak nazwał je Postgres.
ALTER TABLE game_alerts DROP CONSTRAINT IF EXISTS game_alerts_radius_km_check;
ALTER TABLE game_alerts DROP CONSTRAINT IF EXISTS alert_promien_w_zakresie;
ALTER TABLE game_alerts
  ADD CONSTRAINT alert_promien_w_zakresie CHECK (radius_km BETWEEN 1 AND 100);

-- ── 2. Czas życia alertu ─────────────────────────────────────────────────────
-- NULL = bezterminowo, i to jest wartość domyślna. Data = alert gaśnie sam.
-- Kolumna jest `timestamptz`, nie „liczba dni": liczba dni wymagałaby liczenia
-- od `created_at` przy każdym dopasowaniu, a zapisany moment czyta się wprost
-- i nie zmienia znaczenia, gdy ktoś alert edytuje.
ALTER TABLE game_alerts ADD COLUMN IF NOT EXISTS expires_at timestamptz;

COMMENT ON COLUMN game_alerts.expires_at IS
  'Kiedy alert gaśnie sam. NULL = bezterminowo (domyślnie). Sprawdzane w funkcji brzegowej notify-game-alert przy dopasowaniu.';

-- ── 3. Pora dnia meczu ───────────────────────────────────────────────────────
-- Drugi, ZUPEŁNIE INNY wymiar czasu niż `expires_at`: tamten mówi, jak długo
-- żyje alert, ten — o jakich meczach ma powiadamiać. Oba trzymamy osobno
-- i osobno nazywamy w interfejsie, bo zlanie ich w jedno „kiedy" jest
-- dokładnie tym nieporozumieniem, przez które nikt nie wie, co ustawia.
--
-- Godzina, nie `time`: mecze zaczynają się o pełnych i połówkach, a do filtra
-- wystarczy godzina startu. `smallint` 0–23, NULL = dowolna pora.
ALTER TABLE game_alerts ADD COLUMN IF NOT EXISTS godzina_od smallint;
ALTER TABLE game_alerts ADD COLUMN IF NOT EXISTS godzina_do smallint;

ALTER TABLE game_alerts DROP CONSTRAINT IF EXISTS alert_godziny_w_dobie;
ALTER TABLE game_alerts ADD CONSTRAINT alert_godziny_w_dobie CHECK (
  (godzina_od IS NULL OR godzina_od BETWEEN 0 AND 23)
  AND (godzina_do IS NULL OR godzina_do BETWEEN 0 AND 23)
);

-- Oba albo żadne. Sama dolna granica bez górnej („od 18:00") dałaby się
-- obronić, ale wtedy dwa pola znaczą trzy różne rzeczy zależnie od tego, które
-- jest puste — a filtr, którego nie da się przeczytać na jeden rzut oka, jest
-- gorszy niż brak filtra.
ALTER TABLE game_alerts DROP CONSTRAINT IF EXISTS alert_godziny_parami;
ALTER TABLE game_alerts ADD CONSTRAINT alert_godziny_parami CHECK (
  (godzina_od IS NULL) = (godzina_do IS NULL)
);

COMMENT ON COLUMN game_alerts.godzina_od IS
  'Najwcześniejsza godzina STARTU meczu, o którym powiadamiamy (0-23). NULL = dowolna pora; wtedy godzina_do też jest NULL.';

-- ── 4. Kanał: mail ───────────────────────────────────────────────────────────
-- Świadomie JEDNA kolumna, nie tablica kanałów. Pozostałe dwa kanały mają już
-- swoje miejsca i dublowanie ich tutaj dałoby dwa przełączniki na jedną rzecz:
--
--   * powiadomienie w aplikacji — jest ZAWSZE. Dzwonek to historia tego, co się
--     wydarzyło, a nie kanał, który przerywa komuś dzień (patrz doktryna
--     w `lib/ustawieniaPowiadomien.ts`).
--   * push — jedzie automatycznie z wiersza w `notifications` (wyzwalacz
--     z migracji `102`), a wyłącza się w ustawieniach powiadomień, per typ.
--     Ta migracja NIE dokłada mu drugiego wyłącznika.
--   * SMS — nie ma bramki (`SHOW_SMS_FEATURES = false`).
ALTER TABLE game_alerts ADD COLUMN IF NOT EXISTS kanal_email boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN game_alerts.kanal_email IS
  'Czy wysyłać maila o dopasowanym meczu. Powiadomienie w aplikacji idzie zawsze, push steruje się ustawieniami powiadomień (typ game_alert).';

-- ── 5. Wyłącznik działający z maila, bez logowania ───────────────────────────
ALTER TABLE game_alerts
  ADD COLUMN IF NOT EXISTS wylacz_token uuid NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX IF NOT EXISTS idx_game_alerts_wylacz_token
  ON game_alerts (wylacz_token);

COMMENT ON COLUMN game_alerts.wylacz_token IS
  'Sekret z linku „nie chcę więcej" w mailu. Jedyne, co nim można zrobić, to wyłączyć TEN alert — patrz wylacz_alert_tokenem().';

-- FUNKCJA, NIE POLITYKA RLS. Kuszące jest dopisanie polityki UPDATE dla `anon`
-- po tokenie, ale polityka otwiera CAŁĄ tabelę na aktualizację — czyli także
-- `lat`, `lng`, `sport` i `user_id` — a my potrzebujemy dokładnie jednej
-- operacji. `SECURITY DEFINER` z ustalonym `search_path` robi jedną rzecz
-- i nic poza nią, więc dziura w niej nie ma jak powstać.
--
-- Zwraca `true`, gdy coś naprawdę wyłączyła. `false` znaczy „nie ma takiego
-- tokenu albo alert był już wyłączony" — strona nie rozróżnia tych dwóch
-- przypadków w komunikacie, bo dla klikającego znaczą to samo.
CREATE OR REPLACE FUNCTION wylacz_alert_tokenem(p_token uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  zmienione int;
BEGIN
  UPDATE game_alerts
     SET is_active = false
   WHERE wylacz_token = p_token
     AND is_active = true;
  GET DIAGNOSTICS zmienione = ROW_COUNT;
  RETURN zmienione > 0;
END;
$$;

COMMENT ON FUNCTION wylacz_alert_tokenem(uuid) IS
  'Wyłącza alert linkiem z maila, bez logowania. Robi wyłącznie is_active=false dla pasującego tokenu.';

-- `anon` celowo obok `authenticated`: link z maila otwiera się w przeglądarce,
-- w której nikt nie musi być zalogowany — i to jest cały sens tego wyłącznika.
REVOKE ALL ON FUNCTION wylacz_alert_tokenem(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wylacz_alert_tokenem(uuid) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 150_turniej_ogloszenia_blik.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 150_turniej_ogloszenia_blik.sql — moduł turniejowy, Etap 4: ogłoszenia,
-- BLIK organizatora i „zamień drużynę w ekipę".
-- ----------------------------------------------------------------------------
-- OGŁOSZENIA. Jedyne miejsce, w którym organizator turnieju mówi coś do
-- wszystkich naraz („Start opóźniony 15 minut", „Boisko 2 zamknięte, gramy na
-- 1 i 3"). Publiczne — decyzja z `docs/turnieje-plan-duze-klocki.md` §5:
-- ogłoszenia organizatora widzi każdy, tak jak wynik meczu i terminarz.
-- Powiadomienie idzie do KAŻDEGO zawodnika z kontem w przyjętej drużynie —
-- to jedyna wiadomość w tym module, więc kolor jest różowy (AGENTS.md:
-- różowy = zawsze i wyłącznie wiadomość).
--
-- BLIK. `turniej_druzyny.wpisowe_oplacone_at` (migracja `145`) daje
-- organizatorowi przełącznik „zapłacone", ale nigdzie nie było WIDAĆ, na jaki
-- numer kapitan miał zapłacić. Ten sam powód co `event_blik` (migracja `120`):
-- osobna tabela, bo RLS jest wierszowe, a `turnieje` czyta każdy.
--
-- ZAMIEŃ DRUŻYNĘ W EKIPĘ. Turniej kończy się dziś pustką — dwunastu ludzi,
-- którzy przez dzień grali razem, nie mają jak umówić się na kolejny mecz
-- bez zakładania grupy ręcznie i zapraszania każdego z osobna. RPC robi to
-- jednym wywołaniem: nowa `groups` z tej samej nazwy (albo własnej), kapitan
-- jako założyciel (trigger `add_group_creator_as_member`, migracja `044`),
-- reszta zawodników z kontem dopisana wprost do `group_members`.
-- ============================================================================

-- ── 1. Ogłoszenia ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turniej_ogloszenia (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  autor_id   uuid REFERENCES auth.users ON DELETE SET NULL,
  tresc      text NOT NULL CHECK (char_length(tresc) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ogloszenia_turniej
  ON turniej_ogloszenia(turniej_id, created_at DESC);

ALTER TABLE turniej_ogloszenia ENABLE ROW LEVEL SECURITY;

-- Publiczne, tak jak sam turniej i terminarz — patrz uzasadnienie w nagłówku.
DROP POLICY IF EXISTS "Ogloszenia czyta kazdy" ON turniej_ogloszenia;
CREATE POLICY "Ogloszenia czyta kazdy" ON turniej_ogloszenia FOR SELECT USING (true);

DROP POLICY IF EXISTS "Ogloszenie pisze zarzadzajacy" ON turniej_ogloszenia;
CREATE POLICY "Ogloszenie pisze zarzadzajacy" ON turniej_ogloszenia FOR INSERT
  WITH CHECK (auth.uid() = autor_id AND czy_zarzadza_turniejem(turniej_id));

-- Bez UPDATE — ogłoszenie się nie edytuje, tylko kasuje i pisze od nowa.
DROP POLICY IF EXISTS "Ogloszenie kasuje zarzadzajacy" ON turniej_ogloszenia;
CREATE POLICY "Ogloszenie kasuje zarzadzajacy" ON turniej_ogloszenia FOR DELETE
  USING (czy_zarzadza_turniejem(turniej_id));

-- Powiadomienie do każdego zawodnika z kontem w PRZYJĘTEJ drużynie, poza
-- autorem. `turniej_zawodnicy` (nie `turniej_druzyny.kapitan_id`) celowo —
-- ekipa turniejowa ma zwykle więcej niż jedno konto, a ogłoszenie ma trafić
-- do wszystkich, tak jak wpis na tablicy grupy (`093`) trafia do każdego
-- `group_members`, nie tylko do założyciela.
CREATE OR REPLACE FUNCTION powiadom_o_ogloszeniu_w_turnieju()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_nazwa text;
BEGIN
  SELECT nazwa INTO v_nazwa FROM turnieje WHERE id = NEW.turniej_id;

  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  SELECT DISTINCT z.user_id,
         'turniej_ogloszenie',
         'Ogłoszenie w turnieju ' || coalesce(v_nazwa, ''),
         left(NEW.tresc, 140),
         NEW.turniej_id
    FROM turniej_zawodnicy z
    JOIN turniej_druzyny d ON d.id = z.druzyna_id
   WHERE z.turniej_id = NEW.turniej_id
     AND d.status = 'przyjeta'
     AND z.user_id IS NOT NULL
     AND z.user_id <> NEW.autor_id;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_ogloszenie_turnieju ON turniej_ogloszenia;
CREATE TRIGGER trg_ogloszenie_turnieju AFTER INSERT ON turniej_ogloszenia
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_ogloszeniu_w_turnieju();


-- ── 2. BLIK organizatora ─────────────────────────────────────────────────────
-- Jeden wiersz na turniej (PK = FK), tak jak `event_blik`: PostgREST widzi
-- relację jeden-do-jeden i `select('*, turniej_blik(blik_telefon)')` oddaje
-- obiekt albo `null`, bez numeru dla tych, których nie przepuści polityka.

CREATE TABLE IF NOT EXISTS turniej_blik (
  turniej_id   uuid PRIMARY KEY REFERENCES turnieje ON DELETE CASCADE,
  blik_telefon text NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE turniej_blik ENABLE ROW LEVEL SECURITY;

-- `anon` dostaje SELECT z tego samego powodu co w `120`: strona turnieju
-- dociąga numer osadzeniem i renderuje się także niezalogowanemu, mimo że
-- nigdy nie zobaczy wiersza — polityka niżej odsiewa treść, nie sam dostęp.
GRANT SELECT ON turniej_blik TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON turniej_blik TO authenticated;

-- Widzi: zarządzający turniejem (ustawił numer) i kapitan KAŻDEJ drużyny w
-- turnieju — nie tylko przyjętej, bo drużyna na liście rezerwowej też może
-- zapłacić wpisowe z góry, żeby nie stracić miejsca, gdy ktoś się wycofa.
DROP POLICY IF EXISTS "Blik turnieju czyta zarzadzajacy i kapitanowie" ON turniej_blik;
CREATE POLICY "Blik turnieju czyta zarzadzajacy i kapitanowie" ON turniej_blik FOR SELECT
  USING (
    czy_zarzadza_turniejem(turniej_id)
    OR EXISTS (
      SELECT 1 FROM turniej_druzyny d
       WHERE d.turniej_id = turniej_blik.turniej_id AND d.kapitan_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Blik turnieju pisze zarzadzajacy" ON turniej_blik;
CREATE POLICY "Blik turnieju pisze zarzadzajacy" ON turniej_blik FOR ALL
  USING      (czy_zarzadza_turniejem(turniej_id))
  WITH CHECK (czy_zarzadza_turniejem(turniej_id));


-- ── 3. Zamień drużynę w ekipę ────────────────────────────────────────────────
-- SECURITY DEFINER, bo funkcja pisze do `groups`/`group_members` w imieniu
-- kapitana, który nie musi mieć żadnego uprawnienia na tych tabelach poza
-- byciem sobą. Kapitanat sprawdzany wprost — to jest JEGO przycisk, nie
-- zarządzającego turniejem (inaczej organizator mógłby zakładać grupy
-- z cudzych drużyn bez pytania kapitana o zgodę).
CREATE OR REPLACE FUNCTION zamien_druzyne_w_ekipe(p_druzyna uuid, p_nazwa text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_druzyna turniej_druzyny%ROWTYPE;
  v_turniej turnieje%ROWTYPE;
  v_grupa   uuid;
BEGIN
  SELECT * INTO v_druzyna FROM turniej_druzyny WHERE id = p_druzyna;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono drużyny.';
  END IF;
  IF v_druzyna.kapitan_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Tylko kapitan może zamienić drużynę w ekipę.';
  END IF;

  SELECT * INTO v_turniej FROM turnieje WHERE id = v_druzyna.turniej_id;

  INSERT INTO groups (name, sport, city, created_by)
  VALUES (
    coalesce(NULLIF(trim(coalesce(p_nazwa, '')), ''), v_druzyna.nazwa),
    v_turniej.sport,
    v_turniej.miasto,
    auth.uid()
  )
  RETURNING id INTO v_grupa;

  -- Kapitan wszedł jako założyciel przez trigger `add_group_creator_as_member`
  -- (migracja `044`). Reszta składu z kontem dołącza wprost — `group_members`
  -- nie ma polityki INSERT dla zwykłego użytkownika od migracji `094`, więc
  -- to jest jedyna droga, którą reszta drużyny w ogóle może wejść tu bez
  -- osobnego klikania kodu zaproszenia.
  INSERT INTO group_members (group_id, user_id, role)
  SELECT v_grupa, z.user_id, 'member'
    FROM turniej_zawodnicy z
   WHERE z.druzyna_id = p_druzyna
     AND z.user_id IS NOT NULL
     AND z.user_id <> auth.uid()
  ON CONFLICT (group_id, user_id) DO NOTHING;

  RETURN v_grupa;
END $$;

GRANT EXECUTE ON FUNCTION zamien_druzyne_w_ekipe(uuid, text) TO authenticated;


-- ── 4. Powiadomienia — nowy typ ─────────────────────────────────────────────
-- `turniej_zgloszenie_druzyny`, `turniej_druzyna_przyjeta`,
-- `turniej_druzyna_odrzucona`, `turniej_kapitan_przejal` (145),
-- `turniej_terminarz_gotowy`, `turniej_zmiana_terminu` (146) już istnieją —
-- `turniej_ogloszenie` dokłada się do tej samej rodziny. Bez osobnego wpisu
-- w bazie (typ to zwykły `text` w `notifications`) — trzy miejsca do
-- dopisania po stronie frontu są w `lib/ikonyPowiadomien.ts` i
-- `lib/ustawieniaPowiadomien.ts`, pilnuje ich `typyPowiadomien.test.ts`.


-- ─────────────────────────────────────────────────────────────────────────
-- 151_zegnaj_stary_turniej.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 151_zegnaj_stary_turniej.sql — kasuje dawny „BOJO Cup" (migracje 029/030).
-- ----------------------------------------------------------------------------
-- Front zniknął w Etapie 0 tego modułu (`git log` — usunięty 2026-09-13 razem
-- z flagą `SHOW_CUP`). Tabele zostały świadomie, dopóki nowy moduł turniejowy
-- (`turnieje`, `turniej_*`, migracje 145–150) nie zastąpił go w całości —
-- ta migracja jest tym zastąpieniem: Etap 4 domyka moduł i odmraża
-- `SHOW_TURNIEJE`, więc dawny model traci rację bytu.
--
-- URUCHOM ŚWIADOMIE. To kasuje dane, nie tylko schemat — jeśli na produkcji
-- ktokolwiek zdążył założyć „BOJO Cup" przez stary interfejs (mało
-- prawdopodobne, front zniknął tydzień temu, ale nie zerowe), te wiersze
-- przepadają bezpowrotnie. `docs/baza-danych.md` oznacza obie tabele jako
-- MARTWE od Etapu 0 — to jest wykonanie tamtej zapowiedzi, nie nowa decyzja.
--
-- KOLEJNOŚĆ: CASCADE, bo `tournament_matches` odwołuje się do samej siebie
-- (`feeds_a_match_id`/`feeds_b_match_id`) i do `tournament_venue_slots`, która
-- odwołuje się z powrotem do `tournament_matches` (`fk_slot_match`, dodany
-- migracją `029` już po utworzeniu obu tabel) — rozplątywanie ręcznej
-- kolejności DROP-ów nie jest tu warte świecy, skoro i tak wszystko znika.
-- ============================================================================

DROP FUNCTION IF EXISTS admin_team_contacts(uuid);
DROP FUNCTION IF EXISTS tournament_team_count(uuid);
DROP FUNCTION IF EXISTS shared_availability_days(uuid, uuid);

DROP TABLE IF EXISTS tournament_matches CASCADE;
DROP TABLE IF EXISTS tournament_venue_slots CASCADE;
DROP TABLE IF EXISTS tournament_venues CASCADE;
DROP TABLE IF EXISTS tournament_team_members CASCADE;
DROP TABLE IF EXISTS tournament_teams CASCADE;
DROP TABLE IF EXISTS tournament_groups CASCADE;
DROP TABLE IF EXISTS tournaments CASCADE;


-- ─────────────────────────────────────────────────────────────────────────
-- 152_alert_wiele_sportow.sql
-- ─────────────────────────────────────────────────────────────────────────
-- Alert łapie WIELE SPORTÓW naraz — zgłoszone wprost przez właściciela
-- (2026-09-15): „powinna być opcja wybrania wielu sportów na raz".
--
-- Do tej pory `game_alerts.sport` (migracja 025) trzymał JEDEN sport albo
-- NULL („dowolny"). Kto gra w piłkę i w siatkówkę, miał dwie drogi i obie złe:
-- założyć dwa alerty (dwa maile o jednym meczu nie groziły, bo mecz ma jeden
-- sport — ale lista alertów rosła z powodu, który nie jest powodem) albo
-- wybrać „dowolny" i dostawać też koszykówkę, której nie szuka.
--
-- Nowa kolumna `sports text[]`: pusta tablica = dowolny sport, czyli dokładnie
-- to samo, co znaczył `sport IS NULL`. Stara kolumna ZOSTAJE wypełniona, gdy
-- sport jest dokładnie jeden — nie dla zgodności „na wszelki wypadek", tylko
-- dlatego, że funkcja brzegowa `notify-game-alert` wdraża się OSOBNO od
-- migracji (patrz AGENTS.md) i przez chwilę może chodzić jej stara wersja,
-- czytająca `sport`. Bez tego alert po edycji przestałby wyłapywać cokolwiek
-- do czasu wdrożenia funkcji — cicho, bo nikt nie dostaje błędu o maila,
-- który nie przyszedł.
--
-- Migracja jest ODPORNA NA POWTÓRZENIE (AGENTS.md: „migracja ma dać się puścić
-- drugi raz"), więc backfill pomija wiersze już wypełnione.

ALTER TABLE game_alerts ADD COLUMN IF NOT EXISTS sports text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN game_alerts.sports IS
  'Sporty, które alert łapie. Pusta tablica = dowolny sport (to samo, co dawne sport IS NULL). '
  'Kolumna sport zostaje wypełniona przy dokładnie jednym sporcie — czyta ją starsza wersja '
  'funkcji notify-game-alert, wdrażana osobno od migracji.';

-- Backfill: jeden sport ze starej kolumny wjeżdża do tablicy. Tylko tam, gdzie
-- tablica jest jeszcze pusta, żeby powtórzenie migracji nie nadpisało wyboru
-- zrobionego już w nowym oknie.
UPDATE game_alerts
   SET sports = ARRAY[sport]
 WHERE sport IS NOT NULL
   AND cardinality(sports) = 0;

-- Spójność w drugą stronę pilnuje aplikacja (lib/alerts.ts), ale niezgodny
-- wiersz wpisany z ręki po cichu psułby dopasowanie w starej funkcji, więc
-- baza mówi to wprost: albo sport stoi w tablicy, albo tablica jest pusta.
ALTER TABLE game_alerts DROP CONSTRAINT IF EXISTS alert_sport_w_tablicy;
ALTER TABLE game_alerts ADD CONSTRAINT alert_sport_w_tablicy CHECK (
  sport IS NULL OR sport = ANY(sports)
);

-- `count_alert_seekers` liczy, ilu ludzi czeka na taki mecz (pokazywane
-- organizatorowi w kreatorze). Musi umieć obie reprezentacje, bo wiersz
-- wstawiony starą wersją aplikacji ma tylko `sport`.
CREATE OR REPLACE FUNCTION count_alert_seekers(
  p_lat   float8,
  p_lng   float8,
  p_sport text,
  p_dow   int    -- ISO: 1=Mon…7=Sun
)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT COUNT(DISTINCT user_id)::int
  FROM game_alerts
  WHERE is_active = true
    AND (
      CASE WHEN cardinality(sports) > 0
           THEN p_sport = ANY(sports)
           ELSE (sport IS NULL OR sport = p_sport)
      END
    )
    AND (days_of_week = '{}' OR p_dow = ANY(days_of_week))
    AND haversine_km(lat, lng, p_lat, p_lng) <= radius_km
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 153_skupiska_licza_obiekty.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 153_skupiska_licza_obiekty.sql
--
-- DLACZEGO POWSTAŁA (zgłoszone wprost: „filtry na mapie się nie zgadzają").
-- Trzy błędy w jednej funkcji, wszystkie widoczne na licznikach nad mapą:
--
--  1. `count(*)` po `CROSS JOIN LATERAL unnest(f.sport)` liczył WIERSZ NA
--     SPORT, nie obiekt. Boisko opisane jako „piłka nożna + koszykówka"
--     wchodziło do liczby dwa razy. Stąd 38 314 (suma par obiekt-sport)
--     w miejscu, gdzie publicznych obiektów jest 35 952 — i stąd liczba
--     w kółku skupiska nie zgadzała się z liczbą pinezek po przybliżeniu.
--     Ta sama zawyżona liczba krążyła w repo jako „katalog ma 38 314
--     obiektów"; to była suma par, nie obiektów.
--
--  2. Brak bramki na sporty, które mapa w ogóle pokazuje. Zapytanie
--     o pinezki zawsze zawężało do siedmiu sportów mapy, a skupiska liczyły
--     wszystko — również tenis, baseball i hokej (151 wierszy), których
--     pinezki nigdy nie przyjdą. Bramka nie jest wpisana w SQL, tylko
--     PRZYCHODZI w `p_sporty`: jedna lista w `lib/sports.ts`
--     (`SPORTY_NA_MAPIE`) zamiast drugiej, zaszytej w treści funkcji.
--
--  3. Brak filtra nawierzchni — jedyny z filtrów obiektu, który przy
--     oddalonej mapie nie robił NIC: kółka i licznik zostawały niezmienione,
--     więc filtr wyglądał na zepsuty dokładnie tam, gdzie zaczyna się
--     korzystanie z mapy.
--
-- `p_typy` odchodzi razem z filtrem „Typ obiektu", zdjętym z mapy w tym samym
-- PR-ze: `venue_type` ma dane w 539 z 35 952 publicznych wierszy (1,5%), więc
-- każdy wybór typu wycinał niemal cały katalog, a trzy jego opcje
-- („Siatkówka", „Siatkówka plażowa", „Koszykówka") dublowały filtr Sport.
--
-- ŚRODEK KÓŁKA (`avg`) jest nadal liczony po wierszach z rozbitym sportem,
-- czyli obiekt wielosportowy przyciąga go mocniej. Zostawione świadomie:
-- poprawienie tego wymaga drugiego przebiegu po całym kadrze (1,2 s przy
-- widoku kraju wobec 0,25 s teraz, przy limicie 3 s dla roli `anon`), a mówimy
-- o kilkuset metrach przesunięcia dekoracyjnego kółka. Liczba w kółku — ta,
-- którą ktoś czyta — jest już policzona po obiektach.
--
-- DA SIĘ PUŚCIĆ DRUGI RAZ. Stara wersja musi odejść jawnie: typy argumentów
-- są te same, a zmienia się NAZWA ostatniego (`p_typy` → `p_nawierzchnie`),
-- czego samo `CREATE OR REPLACE` nie zrobi („cannot change name of input
-- parameter"). Gdyby zmienił się też typ, powstałoby PRZECIĄŻENIE — a wtedy
-- PostgREST nie umie wybrać kandydata i każde RPC kończy się błędem.

DROP FUNCTION IF EXISTS mapa_skupiska(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION,
                                      DOUBLE PRECISION, DOUBLE PRECISION, TEXT[], TEXT[]);

CREATE OR REPLACE FUNCTION mapa_skupiska(
  p_lat_min       DOUBLE PRECISION,
  p_lat_max       DOUBLE PRECISION,
  p_lng_min       DOUBLE PRECISION,
  p_lng_max       DOUBLE PRECISION,
  p_krok          DOUBLE PRECISION,
  p_sporty        TEXT[] DEFAULT NULL,
  p_nawierzchnie  TEXT[] DEFAULT NULL
)
RETURNS TABLE (
  lat    DOUBLE PRECISION,
  lng    DOUBLE PRECISION,
  ile    BIGINT,
  sporty TEXT[]
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT avg(f.lat)::DOUBLE PRECISION,
         avg(f.lng)::DOUBLE PRECISION,
         -- OBIEKTY, nie pary obiekt-sport (patrz nagłówek, punkt 1).
         count(DISTINCT f.id),
         -- Sporty w komórce — kolor kółka bierze się z tego, co w niej jest.
         -- Ograniczone do pięciu, bo ikona i tak pokazuje najwyżej kilka.
         (array_agg(DISTINCT s))[1:5]
    FROM fields f
    CROSS JOIN LATERAL unnest(f.sport) AS s
   WHERE f.map_visibility = 'public'
     AND f.lat IS NOT NULL AND f.lng IS NOT NULL
     AND f.lat BETWEEN p_lat_min AND p_lat_max
     AND f.lng BETWEEN p_lng_min AND p_lng_max
     -- Warunek na POJEDYNCZYM sporcie, nie na całej tablicy (`&&`): tak jedna
     -- linia robi dwie rzeczy naraz — odsiewa obiekty bez pasującego sportu
     -- i pilnuje, żeby kolor kółka nie brał się ze sportu, którego użytkownik
     -- właśnie odfiltrował.
     AND (p_sporty IS NULL OR s = ANY(p_sporty))
     AND (p_nawierzchnie IS NULL OR f.surface = ANY(p_nawierzchnie))
   GROUP BY floor(f.lat / p_krok), floor(f.lng / p_krok)
$$;

COMMENT ON FUNCTION mapa_skupiska IS
  'Liczby obiektów w komórkach siatki dla oddalonych widoków mapy — zamiast tysięcy wierszy.';

REVOKE ALL ON FUNCTION mapa_skupiska(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION,
                                     DOUBLE PRECISION, DOUBLE PRECISION, TEXT[], TEXT[]) FROM public;
GRANT EXECUTE ON FUNCTION mapa_skupiska(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION,
                                        DOUBLE PRECISION, DOUBLE PRECISION, TEXT[], TEXT[])
  TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 154_turniej_zaproszenia.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 154_turniej_zaproszenia.sql — kapitan zaprasza imiennie, drugą drogą
-- obok linku `/t/[kod]`.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Link do drużyny działa dla kolegów spoza Bojo i na WhatsAppie,
-- ale dla kogoś, kto konto JUŻ MA, jest najsłabszą możliwą drogą: turniej ginie
-- w wklejonym odnośniku zamiast pojawić się w aplikacji. Imienne zaproszenie
-- robi dokładnie to samo, co `event_player_invites` przy meczu (migracja `060`)
-- i powtarza jego trzy zasady:
--
--   1. zaproszenie NIE zajmuje miejsca w składzie i niczego nie przesądza —
--      jest wyłącznie sposobem, żeby rzecz pojawiła się u zapraszanego,
--   2. duplikaty pomija baza (`UNIQUE (druzyna_id, user_id)`), więc powtórne
--      „zaproś ekipę" nie wskrzesza zaproszenia, które ktoś świadomie odrzucił,
--   3. odrzucone zostaje w tabeli (`dismissed_at`), żeby nie wróciło.
--
-- KTO ZAPRASZA: wyłącznie KAPITAN drużyny. Nie organizator — decyzja właściciela
-- z 2026-09-20: organizator nie widzi i nie tyka zaproszeń w cudzych drużynach.
-- Dlatego polityki NIE używają `czy_kapitan_druzyny()` (145), która celowo
-- przepuszcza też zarządzających turniejem, tylko nowej, ściślejszej
-- `czy_sam_kapitan_druzyny()`. Dwie funkcje o podobnych nazwach to koszt, który
-- płacimy świadomie — alternatywą jest polityka udająca, że organizator jest
-- kapitanem każdej drużyny.
--
-- KOGO MOŻNA ZAPROSIĆ: interfejs bierze kandydatów wyłącznie z EKIP kapitana
-- (`getMyGroups` → `getGroupMembers`, jak `InviteFromGroupDialog.tsx` przy
-- meczu). Baza tego nie wymusza i nie ma po czym — ale wyszukiwarka po całym
-- Bojo wymagałaby udostępnienia listy wszystkich kont, więc jej nie ma.
--
-- `turniej_id` STOI W TABELI, choć wynika z `druzyna_id`. Ten sam wybór co
-- w `turniej_zawodnicy` (145): powiadomienia niosą `notifications.turniej_id`,
-- a zapytania kapitana i zaproszonego filtrują po turnieju — join w każdej
-- polityce kosztowałby więcej niż jedna kolumna pilnowana wyzwalaczem.
--
-- SPRZĄTANIE PO SOBIE: gdy zaproszony realnie wejdzie do drużyny, zaproszenie
-- gaśnie samo (wyzwalacz na `turniej_zawodnicy`). Bez tego karta „Marek
-- zaprasza Cię do drużyny Dziki" wisiałaby na stronie głównej człowiekowi,
-- który już w tej drużynie gra.
--
-- Migracja jest idempotentna — patrz AGENTS.md, „migracja ma dać się puścić
-- drugi raz".
-- ============================================================================

-- ── 1. Tabela ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turniej_zaproszenia (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id   uuid NOT NULL REFERENCES turnieje        ON DELETE CASCADE,
  druzyna_id   uuid NOT NULL REFERENCES turniej_druzyny ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users      ON DELETE CASCADE,
  zaprosil_id  uuid          REFERENCES auth.users      ON DELETE SET NULL,
  -- Z której ekipy wyszło zaproszenie — pozwala napisać „z ekipy Czwartkowa
  -- gierka", tak samo jak `event_player_invites.group_id` (060).
  group_id     uuid          REFERENCES groups          ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  dismissed_at timestamptz,

  UNIQUE (druzyna_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_turniej_zaproszenia_user
  ON turniej_zaproszenia (user_id) WHERE dismissed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_turniej_zaproszenia_druzyna
  ON turniej_zaproszenia (druzyna_id);

-- ── 2. Kapitan i tylko kapitan ──────────────────────────────────────────────

-- Świadomie WĘŻSZA od `czy_kapitan_druzyny()` (145), która przepuszcza także
-- zarządzających turniejem. Tu chodzi o samego kapitana — patrz nagłówek.
CREATE OR REPLACE FUNCTION czy_sam_kapitan_druzyny(p_druzyna uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM turniej_druzyny d
    WHERE d.id = p_druzyna AND d.kapitan_id = auth.uid()
  )
$$;

GRANT EXECUTE ON FUNCTION czy_sam_kapitan_druzyny(uuid) TO anon, authenticated;

-- ── 3. Spójność `turniej_id` z drużyną ──────────────────────────────────────

-- Kolumna jest zdenormalizowana (patrz nagłówek), więc ktoś musi jej pilnować.
-- Wyzwalacz, nie CHECK: CHECK nie może sięgnąć do innej tabeli.
CREATE OR REPLACE FUNCTION turniej_zaproszenia_dopelnij()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT d.turniej_id INTO NEW.turniej_id
    FROM turniej_druzyny d WHERE d.id = NEW.druzyna_id;
  IF NEW.turniej_id IS NULL THEN
    RAISE EXCEPTION 'Drużyna % nie istnieje', NEW.druzyna_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_turniej_zaproszenia_dopelnij ON turniej_zaproszenia;
CREATE TRIGGER trg_turniej_zaproszenia_dopelnij
  BEFORE INSERT ON turniej_zaproszenia
  FOR EACH ROW EXECUTE FUNCTION turniej_zaproszenia_dopelnij();

-- ── 4. Powiadomienie do zaproszonego ────────────────────────────────────────

-- Neutralne, nie niebieskie: niebieski jest w AGENTS.md zarezerwowany dla
-- „wymaga akceptacji uczestnictwa", czyli dla decyzji, której ktoś OD CIEBIE
-- oczekuje i która kogoś blokuje. Zaproszenie niczego nie blokuje — dokładnie
-- jak `zaproszenie_na_mecz`, którego wzorzec powtarzamy.
CREATE OR REPLACE FUNCTION powiadom_o_zaproszeniu_do_druzyny()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_druzyna text;
  v_turniej text;
BEGIN
  SELECT d.nazwa, t.nazwa INTO v_druzyna, v_turniej
    FROM turniej_druzyny d JOIN turnieje t ON t.id = d.turniej_id
   WHERE d.id = NEW.druzyna_id;

  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  VALUES (NEW.user_id, 'turniej_zaproszenie_do_druzyny',
          'Zaproszenie do drużyny',
          v_druzyna || ' gra w: ' || v_turniej || '. Dołącz do składu.',
          NEW.turniej_id);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_turniej_zaproszenie ON turniej_zaproszenia;
CREATE TRIGGER trg_turniej_zaproszenie AFTER INSERT ON turniej_zaproszenia
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_zaproszeniu_do_druzyny();

-- ── 5. Zaproszenie gaśnie, gdy człowiek wejdzie do drużyny ──────────────────

CREATE OR REPLACE FUNCTION zgas_zaproszenie_po_dolaczeniu()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.user_id IS NOT NULL THEN
    UPDATE turniej_zaproszenia
       SET dismissed_at = now()
     WHERE druzyna_id = NEW.druzyna_id
       AND user_id    = NEW.user_id
       AND dismissed_at IS NULL;
  END IF;
  RETURN NEW;
END $$;

-- INSERT i UPDATE: do drużyny wchodzi się dopisaniem nowego wiersza ALBO
-- przejęciem wpisu dopisanego wcześniej z ręki („to ja"), czyli `UPDATE …
-- SET user_id`. Wyzwalacz tylko na INSERT przegapiłby drugą drogę.
DROP TRIGGER IF EXISTS trg_zgas_zaproszenie ON turniej_zawodnicy;
CREATE TRIGGER trg_zgas_zaproszenie AFTER INSERT OR UPDATE OF user_id ON turniej_zawodnicy
  FOR EACH ROW EXECUTE FUNCTION zgas_zaproszenie_po_dolaczeniu();

-- ── 6. RLS ──────────────────────────────────────────────────────────────────

ALTER TABLE turniej_zaproszenia ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON turniej_zaproszenia TO authenticated;

-- Widzi: zaproszony i kapitan drużyny. NIE organizator turnieju — patrz
-- nagłówek. Administrator jak wszędzie w module.
DROP POLICY IF EXISTS "Zaproszenie czyta zaproszony i kapitan" ON turniej_zaproszenia;
CREATE POLICY "Zaproszenie czyta zaproszony i kapitan" ON turniej_zaproszenia FOR SELECT
  USING (
    user_id = auth.uid()
    OR czy_sam_kapitan_druzyny(druzyna_id)
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

-- Zaprasza wyłącznie kapitan tej drużyny.
DROP POLICY IF EXISTS "Zaprasza kapitan druzyny" ON turniej_zaproszenia;
CREATE POLICY "Zaprasza kapitan druzyny" ON turniej_zaproszenia FOR INSERT
  WITH CHECK (czy_sam_kapitan_druzyny(druzyna_id));

-- Odrzuca/chowa wyłącznie zaproszony.
DROP POLICY IF EXISTS "Zaproszony chowa swoje zaproszenie" ON turniej_zaproszenia;
CREATE POLICY "Zaproszony chowa swoje zaproszenie" ON turniej_zaproszenia FOR UPDATE
  USING      (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Wycofuje kapitan albo sam zaproszony.
DROP POLICY IF EXISTS "Zaproszenie wycofuje kapitan lub zaproszony" ON turniej_zaproszenia;
CREATE POLICY "Zaproszenie wycofuje kapitan lub zaproszony" ON turniej_zaproszenia FOR DELETE
  USING (user_id = auth.uid() OR czy_sam_kapitan_druzyny(druzyna_id));


-- ─────────────────────────────────────────────────────────────────────────
-- 155_turniej_nastepny_mecz.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 155_turniej_nastepny_mecz.sql — „Wasz mecz jest następny" oraz walkower
-- wpisywany przez prowadzącego.
-- ----------------------------------------------------------------------------
-- POWIADOMIENIE. Plan modułu (docs/turnieje-plan-duze-klocki.md §12) nazwał ten
-- typ najlepszym w całym module i jako jedyny z dziewięciu nie powstał. Rzecz
-- polega na tym, że NIE POTRZEBUJE ANI CRONA, ANI ZEGARA: moment, w którym
-- wiadomo, że jakaś drużyna gra za chwilę, to moment zakończenia poprzedniego
-- meczu na tej samej arenie. Czyli zwykły wyzwalacz.
--
-- Trzy warunki, bez których to powiadomienie szkodzi zamiast pomagać:
--   1. tylko gdy turniej NAPRAWDĘ trwa (`turnieje.status = 'trwa'`) — inaczej
--      poprawka wyniku wpisana tydzień później budzi pół listy kontaktów,
--   2. tylko gdy następny mecz jest DZIŚ — turniej weekendowy nie ma budzić
--      w sobotę wieczorem drużyny grającej w niedzielę rano,
--   3. tylko do zawodników Z KONTEM w obu drużynach tego meczu; gdy któraś
--      drużyna jest jeszcze nieznana (slot drabinki czeka na zwycięzcę),
--      powiadamiamy tę, która jest znana — „gracie następni" jest prawdziwe
--      także wtedy, gdy nie wiadomo jeszcze z kim.
--
-- Dlaczego AFTER UPDATE na `turniej_mecze`, a nie w `zakoncz_mecz()`: mecz
-- kończy się TAKŻE walkowerem (poniżej) i ręczną poprawką organizatora
-- w panelu. Wyzwalacz łapie wszystkie trzy drogi, funkcja RPC złapałaby jedną.
--
-- WALKOWER. `turniej_mecze.status = 'walkower'` istnieje od migracji `146`
-- i jest poprawnie liczony przez tabelę, ale wpisywał go wyłącznie generator
-- terminarza przy wolnych losach. Prowadzący na boisku, któremu drużyna nie
-- dojechała — przypadek z KAŻDEGO turnieju amatorskiego — nie miał jak go
-- zapisać. RPC domyka tę drogę tym samym sprawdzeniem uprawnień co
-- `zakoncz_mecz()` i tą samą propagacją zwycięzcy w drabince.
--
-- Migracja jest idempotentna.
-- ============================================================================

-- ── 1. Walkower z konsoli prowadzącego ──────────────────────────────────────

CREATE OR REPLACE FUNCTION walkower_meczu(p_mecz uuid, p_zwyciezca uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_mecz turniej_mecze%ROWTYPE;
BEGIN
  IF NOT czy_prowadzi_mecz(p_mecz) THEN
    RAISE EXCEPTION 'Brak uprawnień do tego meczu.';
  END IF;

  SELECT * INTO v_mecz FROM turniej_mecze WHERE id = p_mecz;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono meczu.';
  END IF;
  IF v_mecz.status NOT IN ('zaplanowany','trwa') THEN
    RAISE EXCEPTION 'Ten mecz jest już rozstrzygnięty.';
  END IF;
  IF p_zwyciezca IS NULL
     OR p_zwyciezca NOT IN (COALESCE(v_mecz.druzyna_a_id, '00000000-0000-0000-0000-000000000000'::uuid),
                            COALESCE(v_mecz.druzyna_b_id, '00000000-0000-0000-0000-000000000000'::uuid)) THEN
    RAISE EXCEPTION 'Walkower musi wskazywać jedną z drużyn tego meczu.';
  END IF;

  -- Wynik zostaje 0:0, a zwycięzcę niesie `zwyciezca_id` — dokładnie tak, jak
  -- robi to generator przy wolnym losie, i tak samo czyta to `obliczTabele()`
  -- (`lib/turniejTabela.ts`: walkower to wygrana bez bramek).
  UPDATE turniej_mecze SET
    status        = 'walkower',
    walkower_dla  = p_zwyciezca,
    zwyciezca_id  = p_zwyciezca,
    zakonczony_at = now()
   WHERE id = p_mecz;
END $$;

GRANT EXECUTE ON FUNCTION walkower_meczu(uuid, uuid) TO authenticated;

-- ── 2. „Wasz mecz jest następny" ────────────────────────────────────────────

CREATE OR REPLACE FUNCTION powiadom_o_nastepnym_meczu()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_turniej  turnieje%ROWTYPE;
  v_nastepny turniej_mecze%ROWTYPE;
  v_arena    text;
  v_kiedy    text;
  v_rywal_a  text;
  v_rywal_b  text;
BEGIN
  -- Tylko realne przejście do stanu rozstrzygniętego. Powtórny zapis tego
  -- samego statusu (poprawka wyniku, dopisanie MVP) nie budzi nikogo.
  IF NEW.status NOT IN ('zakonczony','walkower') OR OLD.status = NEW.status THEN
    RETURN NEW;
  END IF;
  IF NEW.arena_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_turniej FROM turnieje WHERE id = NEW.turniej_id;
  IF v_turniej.status <> 'trwa' THEN
    RETURN NEW;
  END IF;

  -- Następny w kolejce NA TEJ ARENIE. Kolejność jak na terminarzu: najpierw
  -- godzina, a gdy jej nie ma (mecz drabinki bez przypisanego slotu) — numer.
  SELECT * INTO v_nastepny
    FROM turniej_mecze m
   WHERE m.arena_id = NEW.arena_id
     AND m.id <> NEW.id
     AND m.status = 'zaplanowany'
   ORDER BY m.zaplanowany_at NULLS LAST, m.numer
   LIMIT 1;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  -- Turniej weekendowy: nie budzimy w sobotę drużyny grającej w niedzielę.
  IF v_nastepny.zaplanowany_at IS NOT NULL
     AND v_nastepny.zaplanowany_at::date <> CURRENT_DATE THEN
    RETURN NEW;
  END IF;

  SELECT nazwa INTO v_arena FROM turniej_areny WHERE id = NEW.arena_id;
  v_kiedy := CASE
    WHEN v_nastepny.zaplanowany_at IS NULL THEN 'zaraz'
    ELSE 'ok. ' || to_char(v_nastepny.zaplanowany_at, 'HH24:MI')
  END;

  SELECT nazwa INTO v_rywal_a FROM turniej_druzyny WHERE id = v_nastepny.druzyna_a_id;
  SELECT nazwa INTO v_rywal_b FROM turniej_druzyny WHERE id = v_nastepny.druzyna_b_id;

  -- Każdy zawodnik z kontem w którejkolwiek z dwóch drużyn. `DISTINCT`, bo
  -- teoretycznie ta sama osoba mogłaby mieć dwa wpisy — indeks tego pilnuje,
  -- ale powiadomienie nie jest miejscem, w którym warto na to liczyć.
  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  SELECT DISTINCT z.user_id,
         'turniej_nastepny_mecz',
         'Wasz mecz jest następny',
         COALESCE(v_arena, 'Boisko') || ', ' || v_kiedy
           || CASE
                WHEN z.druzyna_id = v_nastepny.druzyna_a_id AND v_rywal_b IS NOT NULL
                  THEN ', z ' || v_rywal_b
                WHEN z.druzyna_id = v_nastepny.druzyna_b_id AND v_rywal_a IS NOT NULL
                  THEN ', z ' || v_rywal_a
                ELSE ''
              END,
         NEW.turniej_id
    FROM turniej_zawodnicy z
   WHERE z.user_id IS NOT NULL
     AND z.druzyna_id IN (v_nastepny.druzyna_a_id, v_nastepny.druzyna_b_id);

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_nastepny_mecz ON turniej_mecze;
CREATE TRIGGER trg_nastepny_mecz AFTER UPDATE OF status ON turniej_mecze
  FOR EACH ROW EXECUTE FUNCTION powiadom_o_nastepnym_meczu();


-- ─────────────────────────────────────────────────────────────────────────
-- 156_statystyki_turniejowe_gracza.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 156_statystyki_turniejowe_gracza.sql — sekcja „Turnieje" na profilu gracza.
-- ----------------------------------------------------------------------------
-- DLACZEGO OSOBNA FUNKCJA, A NIE DOPISANIE DO `get_player_stats()`.
--
-- `get_player_stats()` (`043`, naprawiana w `045`/`055`/`074`) liczy
-- `matches_played`, `goals_total` i `no_shows` z MECZÓW. Te liczby mają dziś
-- konsekwencje widoczne dla ludzi: `matchesPlayed` i `noShows` sterują odznaką
-- rzetelnego gracza i paskiem frekwencji na `/gracz/[id]`. Wrzucenie do nich
-- turniejów po cichu zmieniłoby znaczenie liczb, które ktoś już widział —
-- frekwencja spadłaby każdemu, kto zagrał w turnieju, bo turniej nie ma
-- zapisów, rezerwy ani nieobecności.
--
-- Mecz turniejowy jest też po prostu INNĄ RZECZĄ niż gierka: nie zgłaszasz
-- się na niego, tylko jesteś w składzie drużyny, a rozegrałeś go wtedy, gdy
-- rozegrała go drużyna.
--
-- ŚCIANA LOGOWANIA EGZEKWUJE SIĘ SAMA. Funkcja jest `SECURITY INVOKER`, więc
-- czyta `turniej_zawodnicy` i `turniej_zdarzenia` prawami wołającego — a te
-- tabele od migracji `145` wymagają `auth.uid() IS NOT NULL`. Niezalogowany
-- dostanie zera, czyli dokładnie to, co dostaje wszędzie indziej w module.
-- `SECURITY DEFINER` obszedłby tu politykę, którą cały moduł stoi.
--
-- MIEJSCE W TURNIEJU LICZYMY, NIE ZAPISUJEMY. Kusi kolumna
-- `turniej_druzyny.miejsce` — i byłaby drugą prawdą o tym, kto wygrał, która
-- rozjedzie się z tabelą przy pierwszej korekcie wyniku (`wynik_recznie`
-- istnieje właśnie dlatego). Zwracamy wyłącznie `wygrany` — „ta drużyna jest
-- zwycięzcą finału tego turnieju" — czyli JEDEN fakt z jednego wiersza,
-- ten sam, którym `podiumTurnieju()` (`lib/turniejPodium.ts`) wyznacza
-- pierwsze miejsce. Drugiego i trzeciego miejsca celowo tu nie ma: ich reguła
-- (mecz o 3. miejsce, a gdy go nie było — brak trzeciego) żyje w jednym
-- miejscu, w przeglądarce.
--
-- Migracja jest idempotentna.
-- ============================================================================

DROP FUNCTION IF EXISTS get_player_turniej_stats(uuid);

CREATE FUNCTION get_player_turniej_stats(p_user_id uuid)
RETURNS TABLE (
  turniejow     int,
  meczow        int,
  goli          int,
  asyst         int,
  mvp           int
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH moje AS (
    SELECT z.id, z.turniej_id, z.druzyna_id
      FROM turniej_zawodnicy z
     WHERE z.user_id = p_user_id
  )
  SELECT
    (SELECT count(DISTINCT turniej_id)::int FROM moje),

    -- Rozegrane: mecze MOJEJ drużyny, które się odbyły. Walkower też się
    -- odbył — z punktu widzenia tabeli i klasyfikacji jest meczem.
    (SELECT count(*)::int
       FROM turniej_mecze m
      WHERE m.status IN ('zakonczony','walkower')
        AND EXISTS (SELECT 1 FROM moje
                     WHERE moje.druzyna_id IN (m.druzyna_a_id, m.druzyna_b_id))),

    -- Gole: `wartosc`, nie liczba wierszy — koszykarska trójka to trzy punkty
    -- (ta sama reguła co `przelicz_wynik_meczu()` w `147`). Samobójczy NIE
    -- liczy się strzelcowi jako gol.
    (SELECT COALESCE(sum(zd.wartosc), 0)::int
       FROM turniej_zdarzenia zd
      WHERE zd.typ IN ('gol','punkty')
        AND zd.zawodnik_id IN (SELECT id FROM moje)),

    (SELECT count(*)::int
       FROM turniej_zdarzenia zd
      WHERE zd.asysta_zawodnik_id IN (SELECT id FROM moje)),

    (SELECT count(*)::int
       FROM turniej_mecze m
      WHERE m.mvp_zawodnik_id IN (SELECT id FROM moje))
$$;

GRANT EXECUTE ON FUNCTION get_player_turniej_stats(uuid) TO anon, authenticated;

-- ── Lista turniejów gracza — do sekcji „Turnieje" na profilu ────────────────

DROP FUNCTION IF EXISTS get_player_turnieje(uuid, int);

CREATE FUNCTION get_player_turnieje(p_user_id uuid, p_limit int DEFAULT 5)
RETURNS TABLE (
  turniej_id   uuid,
  nazwa        text,
  sport        text,
  data_startu  date,
  druzyna      text,
  wygrany      boolean,
  meczow       int,
  goli         int
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH moje AS (
    SELECT z.id AS zawodnik_id, z.turniej_id, z.druzyna_id
      FROM turniej_zawodnicy z
     WHERE z.user_id = p_user_id
  )
  SELECT
    t.id,
    t.nazwa,
    t.sport,
    t.data_startu,
    d.nazwa,
    -- Jeden fakt z jednego wiersza: czy moja drużyna wygrała finał tego
    -- turnieju. Reszta podium liczy się w przeglądarce — patrz nagłówek.
    EXISTS (
      SELECT 1 FROM turniej_mecze f
       WHERE f.turniej_id = t.id
         AND f.faza = 'final'
         AND f.status IN ('zakonczony','walkower')
         AND f.zwyciezca_id = m.druzyna_id
    ),
    (SELECT count(*)::int FROM turniej_mecze mm
      WHERE mm.status IN ('zakonczony','walkower')
        AND m.druzyna_id IN (mm.druzyna_a_id, mm.druzyna_b_id)),
    (SELECT COALESCE(sum(zd.wartosc), 0)::int FROM turniej_zdarzenia zd
      WHERE zd.typ IN ('gol','punkty') AND zd.zawodnik_id = m.zawodnik_id)
    FROM moje m
    JOIN turnieje t        ON t.id = m.turniej_id
    JOIN turniej_druzyny d ON d.id = m.druzyna_id
   WHERE t.status <> 'odwolany'
   ORDER BY t.data_startu DESC
   LIMIT GREATEST(1, COALESCE(p_limit, 5))
$$;

GRANT EXECUTE ON FUNCTION get_player_turnieje(uuid, int) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 157_turniej_minimum_druzyn.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 157: opcjonalne MINIMUM drużyn w turnieju.
--
-- DLACZEGO OPCJONALNE, A NIE Z WARTOŚCIĄ DOMYŚLNĄ: minimum jest informacją
-- organizatora dla kapitanów („poniżej czterech drużyn nie ma po co grać"),
-- a nie warunkiem, który aplikacja ma egzekwować. Wartość domyślna zrobiłaby
-- z tego regułę, której nikt nie ustawił, i postawiła Bojo w roli arbitra
-- decydującego, czy turniej się odbędzie. Tę samą decyzję podjęliśmy już raz
-- dla meczów, wyłączając `SHOW_MIN_PLAYERS_THRESHOLD` (2026-08-21): werdykt
-- „gra się odbędzie / brakuje N" mówił organizatorowi, co ma myśleć, zamiast
-- podać mu liczbę. NULL znaczy tu „organizator nie podał", i to jest inny
-- stan niż „podał zero".
--
-- Górna granica pilnowana względem `max_druzyn`, nie liczbą wprost: minimum
-- większe od maksimum jest turniejem, do którego nie da się zapisać.
ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS min_druzyn int;

-- Osobno od ADD COLUMN, żeby migracja dała się puścić drugi raz także wtedy,
-- gdy kolumna powstała, a ograniczenie nie (patrz AGENTS.md: „migracja
-- przerwana w połowie zostaje w połowie").
ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_minimum_sensowne;
ALTER TABLE turnieje
  ADD CONSTRAINT turnieje_minimum_sensowne
  CHECK (min_druzyn IS NULL OR (min_druzyn BETWEEN 2 AND 64 AND min_druzyn <= max_druzyn));

COMMENT ON COLUMN turnieje.min_druzyn IS
  'Opcjonalne minimum drużyn podane przez organizatora. NULL = nie podał. '
  'Informacja dla kapitanów, nie warunek egzekwowany przez aplikację.';


-- ─────────────────────────────────────────────────────────────────────────
-- 158_potwierdzenia_promuja_do_indeksu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 158_potwierdzenia_promuja_do_indeksu.sql
--
-- DOMKNIĘCIE PĘTLI „indeks rośnie wtedy, gdy rośnie produkt"
-- (docs/seo-geo-strategia.md, rozdz. 4c, akapit „Efekt uboczny").
--
-- Migracja `112` zbudowała tę pętlę dla DWÓCH sygnałów i oba mają wyzwalacz:
-- rozegrany mecz (`events_promuj_tier`) i komentarz pod obiektem
-- (`field_comments_promuj_tier`). Trzeci sygnał, potwierdzenia graczy, powstał
-- dopiero w `123` — czyli PO `112` — i nikt go do tej pętli nie podłączył.
-- Skutek: obiekt, na którym dwoje ludzi potwierdziło oświetlenie i nawierzchnię,
-- zostawał w Tier 3, czyli z `noindex` i poza sitemapem, mimo że miał już
-- dokładnie tę treść, której nie ma żaden inny katalog.
--
-- To jest dotkliwe akurat przy tym sygnale, bo rozdz. 4c nazywa go wprost
-- jedyną wartością dodaną Bojo przy obiekcie: „czy tu się gra i czy dane się
-- zgadzają według ludzi, którzy tam byli".
--
-- CO TA MIGRACJA ROBI, A CZEGO NIE:
--
-- Robi: dokłada trzeci wyzwalacz promocji, tym samym wzorcem co dwa istniejące.
-- Indeks przez to ROŚNIE — obiekty wchodzą do niego, gdy zbiorą potwierdzenia.
--
-- NIE robi: nie zmienia `oblicz_seo_tier()` i nie rusza progu indeksacji.
-- Propozycja z rozdz. 4c, żeby UGC było WARUNKIEM obecności w wyszukiwarce
-- (czyli żeby indeks ZMNIEJSZYĆ), została ODRZUCONA przez właściciela
-- 2026-08-25: „obiekty w katalogu są przede wszystkim pinezkami na mapie,
-- dodatkowe dane są plusem, nie warunkiem obecności". Ta migracja jest zgodna
-- z tamtą decyzją i celowo idzie tylko w jedną stronę, w górę.
--
-- PRÓG = KWORUM, NIE POJEDYNCZY GŁOS. Ten sam próg, co w interfejsie:
-- `QUORUM_POTWIERDZEN` w `frontend/src/lib/potwierdzeniaObiektu.ts`. Powód jest
-- ten sam co tam („jeden klik nie jest jeszcze potwierdzeniem, tylko czyjąś
-- opinią") plus drugi, ważniejszy tutaj: przy progu 1 każdy zalogowany mógłby
-- sam jednym kliknięciem wepchnąć dowolny obiekt do indeksu Google.
--
-- Liczymy per PARA (fakt, wartość) — dokładnie tak, jak `najlepszePotwierdzenie()`
-- i strona obiektu: „oświetlenie: tak" od dwóch osób to potwierdzony fakt,
-- a „tak" od jednej i „nie" od drugiej to spór, nie treść. Dzięki temu do
-- indeksu wchodzi wyłącznie obiekt, przy którym CZŁOWIEK NA STRONIE też widzi
-- potwierdzony fakt — ta sama zasada, którą `QUORUM_POTWIERDZEN` trzyma między
-- `AnkietyObiektu.tsx` a `lib/structuredData.ts`: robot nigdy nie wyprzedza
-- tego, co widać.
--
-- Uruchamiana drugi raz nie psuje niczego: sam `CREATE OR REPLACE`,
-- `DROP TRIGGER IF EXISTS` i backfill, który jest idempotentny z definicji
-- (ustawia 1 tam, gdzie jeszcze nie ma 1).

-- ---------------------------------------------------------------------------
-- Wyzwalacz promocji
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION trg_potwierdzenia_promuj_tier() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_ma_kworum boolean;
BEGIN
  -- Czy DOWOLNY fakt tego obiektu osiągnął kworum. `LIMIT 1` w podzapytaniu,
  -- bo interesuje nas istnienie, nie liczba potwierdzonych faktów.
  SELECT EXISTS (
    SELECT 1
    FROM potwierdzenia_obiektu p
    WHERE p.field_id = NEW.field_id
    GROUP BY p.fakt, p.wartosc
    HAVING count(*) >= 2   -- QUORUM_POTWIERDZEN (lib/potwierdzeniaObiektu.ts)
    LIMIT 1
  ) INTO v_ma_kworum;

  -- Jednokierunkowo, tak jak przy meczu i komentarzu w `112`: raz zdobyty
  -- Tier 1 nie spada. Gdyby spadał, wycofany głos wyrzucałby stronę z indeksu,
  -- a wejście i wyjście z indeksu Google kosztuje tygodnie w obie strony.
  IF v_ma_kworum THEN
    UPDATE fields SET seo_tier = 1 WHERE id = NEW.field_id AND seo_tier <> 1;
  END IF;

  RETURN NEW;
END;
$$;

-- INSERT ORAZ UPDATE: `zapiszPotwierdzenie()` robi UPSERT z `onConflict`
-- na (field_id, user_id, fakt), więc zmiana zdania przez drugą osobę przychodzi
-- jako UPDATE i może właśnie tym ruchem dopchnąć parę (fakt, wartość) do kworum.
-- Sam INSERT przegapiłby ten przypadek.
DROP TRIGGER IF EXISTS potwierdzenia_promuj_tier ON potwierdzenia_obiektu;
CREATE TRIGGER potwierdzenia_promuj_tier
  AFTER INSERT OR UPDATE ON potwierdzenia_obiektu
  FOR EACH ROW EXECUTE FUNCTION trg_potwierdzenia_promuj_tier();

-- ---------------------------------------------------------------------------
-- Backfill — obiekty, które kworum MAJĄ już dziś
--
-- Bez tego wyzwalacz działałby wyłącznie na przyszłość, a potwierdzenia zbierane
-- od migracji `123` (sierpień 2026) zostałyby poza indeksem do czasu, aż ktoś
-- zagłosuje jeszcze raz. To jest ta sama klasa błędu, co seed, którego nikt nie
-- uruchamia: mechanizm formalnie istnieje i nic nie robi.
-- ---------------------------------------------------------------------------

UPDATE fields f
SET seo_tier = 1
WHERE f.seo_tier <> 1
  AND EXISTS (
    SELECT 1
    FROM potwierdzenia_obiektu p
    WHERE p.field_id = f.id
    GROUP BY p.fakt, p.wartosc
    HAVING count(*) >= 2
  );

COMMENT ON FUNCTION trg_potwierdzenia_promuj_tier IS
  'Awans obiektu do Tier 1, gdy dowolna para (fakt, wartość) w potwierdzenia_obiektu osiągnie kworum 2 głosów. Trzeci sygnał promocji obok meczu i komentarza (migracja 112); jednokierunkowy. Próg musi zostać równy QUORUM_POTWIERDZEN z frontend/src/lib/potwierdzeniaObiektu.ts — pilnuje tego kworumPotwierdzen.test.ts.';


-- ─────────────────────────────────────────────────────────────────────────
-- 159_turniej_galeria_sponsorzy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 159_turniej_galeria_sponsorzy.sql — galeria zdjęć i sponsorzy turnieju.
-- ============================================================================
-- PO CO. Zgłoszone przy przeglądzie modułu (patrz BACKLOG.md, PR #403): turniej
-- dziś nie ma jak pokazać atmosfery z poprzedniej edycji ani podziękować
-- sponsorom. Obie rzeczy to treść PUBLICZNA (jak terminarz, jak ogłoszenia
-- z migracji `150`) — czyta każdy, dokłada wyłącznie zarządzający turniejem.
-- Pełny plan → docs/turniej-galeria-sponsorzy-plan.md.
--
-- BUCKET 'turniej-media' — załóż ręcznie w Supabase Dashboard → Storage jako
-- PUBLICZNY (ten sam krok co przy 'covers', migracja 046), przed albo po
-- uruchomieniu tej migracji — kolejność nie ma znaczenia, `CREATE POLICY` na
-- `storage.objects` nie wymaga, żeby bucket już istniał.
--
-- ŚCIEŻKA JEST GRANICĄ DOSTĘPU, NIE TYLKO KONWENCJĄ. `covers` (046) ma
-- politykę WYŁĄCZNIE po `bucket_id` — każdy zalogowany może nadpisać albo
-- skasować CUDZE zdjęcie, bo nic w polityce nie sprawdza, czyj to obiekt.
-- Tu ścieżka ma sztywny kształt `turnieje/<turniej_id>/galeria/<uuid>.<ext>`
-- albo `.../sponsorzy/<uuid>.<ext>`, a polityka czyta drugi segment ścieżki
-- (`storage.foldername(name)`) jako `turniej_id` i woła `czy_zarzadza_turniejem()`
-- — dokładnie tę samą funkcję, co polityki na zwykłych tabelach turnieju.
-- Nie da się wgrać pliku pod cudzy turniej, nawet znając jego UUID.
-- ============================================================================

-- ── 1. Zdjęcia ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turniej_zdjecia (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id   uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  sciezka      text NOT NULL,
  kolejnosc    int NOT NULL DEFAULT 0,
  dodane_przez uuid REFERENCES auth.users ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_zdjecia_turniej ON turniej_zdjecia(turniej_id, kolejnosc);

ALTER TABLE turniej_zdjecia ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Zdjecia czyta kazdy" ON turniej_zdjecia;
CREATE POLICY "Zdjecia czyta kazdy" ON turniej_zdjecia FOR SELECT USING (true);

DROP POLICY IF EXISTS "Zdjecia zarzadza organizator" ON turniej_zdjecia;
CREATE POLICY "Zdjecia zarzadza organizator" ON turniej_zdjecia FOR ALL
  USING      (czy_zarzadza_turniejem(turniej_id))
  WITH CHECK (czy_zarzadza_turniejem(turniej_id));

-- ── 2. Sponsorzy ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS turniej_sponsorzy (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id   uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  nazwa        text NOT NULL CHECK (char_length(nazwa) BETWEEN 1 AND 60),
  sciezka_logo text,
  link         text,
  kolejnosc    int NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sponsorzy_turniej ON turniej_sponsorzy(turniej_id, kolejnosc);

ALTER TABLE turniej_sponsorzy ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sponsorzy czyta kazdy" ON turniej_sponsorzy;
CREATE POLICY "Sponsorzy czyta kazdy" ON turniej_sponsorzy FOR SELECT USING (true);

DROP POLICY IF EXISTS "Sponsorzy zarzadza organizator" ON turniej_sponsorzy;
CREATE POLICY "Sponsorzy zarzadza organizator" ON turniej_sponsorzy FOR ALL
  USING      (czy_zarzadza_turniejem(turniej_id))
  WITH CHECK (czy_zarzadza_turniejem(turniej_id));

-- ── 3. Storage: bucket 'turniej-media' ──────────────────────────────────────
-- Ścieżka: turnieje/<turniej_id>/{galeria|sponsorzy}/<uuid>.<ext> — segment
-- [2] (1-indeksowany, jak w polityce awatarów z migracji 006) jest zawsze
-- UUID-em turnieju.

DROP POLICY IF EXISTS "Media turnieju sa publiczne" ON storage.objects;
CREATE POLICY "Media turnieju sa publiczne" ON storage.objects FOR SELECT
  USING (bucket_id = 'turniej-media');

DROP POLICY IF EXISTS "Media turnieju wgrywa zarzadzajacy" ON storage.objects;
CREATE POLICY "Media turnieju wgrywa zarzadzajacy" ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'turniej-media'
    AND czy_zarzadza_turniejem(((storage.foldername(name))[2])::uuid)
  );

DROP POLICY IF EXISTS "Media turnieju kasuje zarzadzajacy" ON storage.objects;
CREATE POLICY "Media turnieju kasuje zarzadzajacy" ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'turniej-media'
    AND czy_zarzadza_turniejem(((storage.foldername(name))[2])::uuid)
  );

-- Bez UPDATE: pliki się nie nadpisuje (nowy upload = nowa ścieżka z nowym
-- UUID-em w nazwie), więc UPDATE na obiekcie nie ma tu zastosowania —
-- inaczej niż w 'covers', gdzie ta sama ścieżka wraca przy każdej zmianie
-- okładki.


-- ─────────────────────────────────────────────────────────────────────────
-- 160_rozliczenie_bez_organizatora.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 160 — organizator nie jest swoim dłużnikiem (F-1, docs/faza1-organizator-plan.md)
--
-- DLACZEGO. Organizator, który gra we własnym meczu, siedzi w
-- `event_participants` jak każdy inny — jego wiersz ma `has_paid = false`,
-- dopóki nikt go nie odhaczy. `wyslij_przypomnienia()` (blok C, „po meczu")
-- liczy zaległości ze WSZYSTKICH nieopłaconych wierszy składu, więc na meczu,
-- w którym zapłacił każdy poza samym organizatorem, przypomnienie i tak
-- mówiło mu „odhacz wpłaty — 1 osoba jeszcze nie oddała". Sprawdzone
-- zapytaniem na lokalnej bazie: mecz płatny z samym organizatorem w składzie
-- (`has_paid = false`) → dokładnie ten tekst.
--
-- Ten sam warunek naprawia jednocześnie panel „Podział kosztów", tekst
-- „Wyślij rozliczenie ekipie" i kartę „Po meczu" po stronie frontendu
-- (`winienWplate()` w `lib/payments.ts`) — migracja jest lustrem tamtej
-- funkcji dla jedynego miejsca w bazie, które liczy to samo.
--
-- CO SIĘ ZMIENIA. Ciało funkcji skopiowane z `144` SŁOWO W SŁOWO. Bloki A
-- (jutro grasz) i B (organizator bez siebie w składzie) NIETKNIĘTE — nie mają
-- nic wspólnego z zaległościami. W bloku C dopisane
-- `AND x.user_id IS DISTINCT FROM e.organizer_id` do wszystkich trzech
-- podzapytań liczących nieopłaconych: dwóch w treści komunikatu (warunek
-- CASE + argument `odmien_nie_oddalo()`) i jednego w WHERE, które decyduje,
-- czy powiadomienie w ogóle powstaje. Pominięcie któregokolwiek z trzech
-- rozjeżdżałoby liczbę w treści z warunkiem wysyłki.
--
-- ODRZUCONE PRZY TEJ OKAZJI: przeliczanie kosztu obiektu na faktyczny skład
-- (dawne „F-2"). `event_participants` jest listą ludzi zapisanych PRZEZ Bojo,
-- nie listą ludzi na boisku — mogą grać osoby, których nikt nie dopisał do
-- żadnego meczu. Ta migracja NIE dokłada żadnej kolumny ani żadnego pola do
-- `events`; jedyna zmiana to ciało jednej funkcji.

CREATE OR REPLACE FUNCTION wyslij_przypomnienia()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dzis  date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_ile   integer := 0;
  v_teraz integer;
BEGIN
  -- =========================================================================
  -- A. JUTRO GRASZ — do wszystkich, którzy mają miejsce w składzie
  -- =========================================================================
  -- Rezerwowi i oczekujący na akceptację celowo POZA: „jutro grasz" jest dla
  -- nich nieprawdą, a przypomnienie o meczu, w którym się nie gra, to hałas.
  -- Obserwujący (`rsvp = 'maybe'`) odpadają tą samą regułą.
  --
  -- Organizator dostaje TĘ SAMĄ jedną wiadomość, tylko z dopiskiem o brakach —
  -- osobny wiersz dla niego znaczyłby dwa powiadomienia o tym samym meczu dla
  -- kogoś, kto w nim gra.
  WITH sklad AS (
    SELECT e.id AS event_id,
           e.organizer_id,
           coalesce(e.title, e.sport)                                     AS tytul,
           to_char(e.event_time, 'HH24:MI')                               AS godzina,
           coalesce(e.field_name, e.custom_location_name, 'boisko')       AS miejsce,
           e.max_players,
           e.zapisy_zamkniete,
           count(*) FILTER (
             WHERE p.pending_approval IS NOT TRUE
               AND p.rsvp <> 'maybe'
               AND p.is_reserve IS NOT TRUE)                              AS w_skladzie,
           -- Kto realnie czeka w kolejce — ten sam filtr co `079`
           -- (`komplet_skladu`/`zwolnilo_sie_miejsce`): bez obserwujących,
           -- bez czekających na akceptację, bez tych, którzy oferty odpuścili.
           count(*) FILTER (
             WHERE p.is_reserve
               AND p.pending_approval IS NOT TRUE
               AND p.rsvp <> 'maybe'
               AND p.claim_passed IS NOT TRUE)                            AS na_rezerwie
      FROM events e
      JOIN event_participants p ON p.event_id = e.id
     WHERE e.event_date = v_dzis + 1
       AND e.status = 'active'
     GROUP BY e.id
  )
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT p.user_id,
         'przypomnienie_o_meczu',
         s.tytul,
         -- Organizatorowi dokładamy to, co jest dla niego decyzją: zamknięte
         -- zapisy, ilu brakuje i ilu czeka na rezerwie. Reszcie sama
         -- informacja o terminie — braki nie są ich sprawą i zamieniłyby
         -- przypomnienie w prośbę o pomoc wysłaną do wszystkich.
         CASE
           WHEN p.user_id = s.organizer_id AND s.zapisy_zamkniete
             THEN 'Jutro ' || s.godzina || ' · ' || s.miejsce
                  || ' · zapisy zamknięte (' || s.w_skladzie || '/' || s.max_players || ')'
           WHEN p.user_id = s.organizer_id AND s.w_skladzie < s.max_players
             THEN 'Jutro ' || s.godzina || ' · ' || s.miejsce
                  || ' · brakuje ' || (s.max_players - s.w_skladzie)
                  || ' (' || s.w_skladzie || '/' || s.max_players || ')'
                  || CASE WHEN s.na_rezerwie > 0
                          THEN ' · ' || odmien_czeka_na_rezerwie(s.na_rezerwie::int)
                          ELSE '' END
           ELSE 'Jutro ' || s.godzina || ' · ' || s.miejsce
         END,
         s.event_id
    FROM sklad s
    JOIN event_participants p ON p.event_id = s.event_id
   WHERE p.user_id IS NOT NULL
     AND p.pending_approval IS NOT TRUE
     AND p.rsvp <> 'maybe'
     AND p.is_reserve IS NOT TRUE
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = p.user_id
              AND n.event_id = s.event_id
              AND n.type = 'przypomnienie_o_meczu');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  -- =========================================================================
  -- B. ORGANIZATOR, KTÓRY JUTRO GRA, ALE NIE MA SIEBIE W SKŁADZIE
  -- =========================================================================
  -- Organizator nie musi grać w meczu, który organizuje — i wtedy wypada
  -- z zapytania wyżej, mimo że to on odpowiada za skład i za wynajem. Dla
  -- niego „jutro" jest informacją co najmniej tak samo ważną, więc dostaje
  -- TE SAME TRZY WARIANTY co w bloku A.
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT e.organizer_id,
         'przypomnienie_o_meczu',
         coalesce(e.title, e.sport),
         CASE
           WHEN e.zapisy_zamkniete
             THEN 'Jutro ' || to_char(e.event_time, 'HH24:MI') || ' · '
                  || coalesce(e.field_name, e.custom_location_name, 'boisko')
                  || ' · zapisy zamknięte (' || w.w_skladzie || '/' || e.max_players || ')'
           WHEN w.w_skladzie < e.max_players
             THEN 'Jutro ' || to_char(e.event_time, 'HH24:MI') || ' · '
                  || coalesce(e.field_name, e.custom_location_name, 'boisko')
                  || ' · brakuje ' || (e.max_players - w.w_skladzie)
                  || ' (' || w.w_skladzie || '/' || e.max_players || ')'
                  || CASE WHEN w.na_rezerwie > 0
                          THEN ' · ' || odmien_czeka_na_rezerwie(w.na_rezerwie::int)
                          ELSE '' END
           ELSE 'Jutro ' || to_char(e.event_time, 'HH24:MI') || ' · '
                || coalesce(e.field_name, e.custom_location_name, 'boisko')
         END,
         e.id
    FROM events e
    CROSS JOIN LATERAL (
      SELECT
        count(*) FILTER (
          WHERE x.pending_approval IS NOT TRUE
            AND x.rsvp <> 'maybe'
            AND x.is_reserve IS NOT TRUE)                                AS w_skladzie,
        count(*) FILTER (
          WHERE x.is_reserve
            AND x.pending_approval IS NOT TRUE
            AND x.rsvp <> 'maybe'
            AND x.claim_passed IS NOT TRUE)                              AS na_rezerwie
        FROM event_participants x WHERE x.event_id = e.id
    ) w
   WHERE e.event_date = v_dzis + 1
     AND e.status = 'active'
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = e.organizer_id
              AND n.event_id = e.id
              AND n.type = 'przypomnienie_o_meczu');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  -- =========================================================================
  -- C. PO MECZU — tylko organizator i tylko wtedy, gdy JEST co domknąć
  -- =========================================================================
  -- Jedyna zmiana względem `144` w całej funkcji: trzy podzapytania liczące
  -- nieopłaconych dostają `AND x.user_id IS DISTINCT FROM e.organizer_id`.
  -- Organizator płaci za obiekt i zbiera od reszty — jego własny wiersz nigdy
  -- nie jest zaległością, choć w bazie wygląda tak samo jak każdy inny
  -- nieopłacony wpis.
  INSERT INTO notifications (user_id, type, title, body, event_id)
  SELECT e.organizer_id,
         'po_meczu_do_domkniecia',
         coalesce(e.title, e.sport),
         'Mecz rozegrany. ' || array_to_string(
           array_remove(ARRAY[
             CASE WHEN e.track_results
                   AND NOT EXISTS (SELECT 1 FROM match_results r WHERE r.event_id = e.id)
                  THEN 'Wpisz wynik' END,
             CASE WHEN e.cost_grosz > 0 AND (
                    SELECT count(*) FROM event_participants x
                     WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                       AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                       AND x.is_reserve IS NOT TRUE
                       AND x.user_id IS DISTINCT FROM e.organizer_id) > 0
                  THEN 'odhacz wpłaty — ' || odmien_nie_oddalo((
                    SELECT count(*)::int FROM event_participants x
                     WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                       AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                       AND x.is_reserve IS NOT TRUE
                       AND x.user_id IS DISTINCT FROM e.organizer_id)) END
           ], NULL), ', ') || '.',
         e.id
    FROM events e
   WHERE e.event_date = v_dzis - 1
     AND e.status = 'active'
     AND (
       (e.track_results AND NOT EXISTS (SELECT 1 FROM match_results r WHERE r.event_id = e.id))
       OR (e.cost_grosz > 0 AND EXISTS (
             SELECT 1 FROM event_participants x
              WHERE x.event_id = e.id AND x.has_paid IS NOT TRUE
                AND x.pending_approval IS NOT TRUE AND x.rsvp <> 'maybe'
                AND x.is_reserve IS NOT TRUE
                AND x.user_id IS DISTINCT FROM e.organizer_id))
     )
     AND NOT EXISTS (
           SELECT 1 FROM notifications n
            WHERE n.user_id = e.organizer_id
              AND n.event_id = e.id
              AND n.type = 'po_meczu_do_domkniecia');

  GET DIAGNOSTICS v_teraz = ROW_COUNT;
  v_ile := v_ile + v_teraz;

  RETURN v_ile;
END;
$$;

REVOKE ALL ON FUNCTION wyslij_przypomnienia() FROM public;
REVOKE ALL ON FUNCTION wyslij_przypomnienia() FROM anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 161_turniej_media_na_r2.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 161_turniej_media_na_r2.sql — galeria i sponsorzy turnieju przenoszą się
-- z bucketu Supabase Storage `turniej-media` (założony w migracji `159`,
-- ale NIGDY realnie nie utworzony w Dashboardzie) na Cloudflare R2.
-- ============================================================================
-- PO CO. Decyzja właściciela z 2026-09-23: R2 zamiast Supabase Storage dla
-- tego jednego bucketu (zero opłat za transfer, osobny limit od reszty
-- Storage). Reszta modułu (`covers`, `avatars`) zostaje na Supabase Storage
-- bez zmian — to dotyczy WYŁĄCZNIE galerii/sponsorów turnieju.
--
-- Tabele `turniej_zdjecia`/`turniej_sponsorzy` i ich RLS (migracja `159`)
-- ZOSTAJĄ bez zmian — kolumny `sciezka`/`sciezka_logo` trzymają teraz klucz
-- obiektu w R2 zamiast ścieżki w Supabase Storage, ale to ten sam tekst,
-- baza nie widzi różnicy.
--
-- Kasujemy wyłącznie polityki `storage.objects`, które i tak nigdy nie miały
-- czego pilnować (bucket nigdy nie powstał) — autoryzację zapisu przejął
-- serwerowy endpoint `/api/turniej-media/*` (Next.js, weryfikuje token
-- Supabase i woła TĘ SAMĄ funkcję `czy_zarzadza_turniejem()`, zanim wyda
-- podpisany URL do R2). Odczyt jest publiczny wprost pod adresem R2, poza
-- bazą — patrz docs/domena.md#turniej-media-cloudflare-r2.
-- ============================================================================

DROP POLICY IF EXISTS "Media turnieju sa publiczne" ON storage.objects;
DROP POLICY IF EXISTS "Media turnieju wgrywa zarzadzajacy" ON storage.objects;
DROP POLICY IF EXISTS "Media turnieju kasuje zarzadzajacy" ON storage.objects;


-- ─────────────────────────────────────────────────────────────────────────
-- 162_zgloszenia_turniej_wyglad.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 162: Organizator może poprosić Bojo o inny wygląd strony turnieju wprost
-- z panelu (kolory, układ, dodatkowy element) — bez wychodzenia na osobny
-- formularz kontaktowy i bez zgadywania, którego turnieju prośba dotyczy.
--
-- `zgloszenia_bledow` (migracja 099) ma już dokładnie ten kształt: jedna
-- tabela, jedno miejsce, w które patrzy administrator, `rodzaj` odróżnia
-- czytanie. Nowy rodzaj 'turniej_wyglad' dokłada się do tego wzorca zamiast
-- zakładać osobną tabelę — ten sam pomysł co `obiekt` (zgłoszenie związane
-- z konkretnym wierszem, tam `fields`, tu `turnieje`).
--
-- Migracja da się puścić drugi raz: DROP CONSTRAINT/DROP FUNCTION IF EXISTS
-- i ADD COLUMN IF NOT EXISTS.

ALTER TABLE zgloszenia_bledow DROP CONSTRAINT IF EXISTS zgloszenia_bledow_rodzaj_check;
ALTER TABLE zgloszenia_bledow ADD CONSTRAINT zgloszenia_bledow_rodzaj_check
  CHECK (rodzaj IN ('uzytkownik', 'awaria', 'obiekt', 'turniej_wyglad'));

-- Wypełnione wyłącznie dla `rodzaj = 'turniej_wyglad'`. `ON DELETE CASCADE`:
-- zgłoszenie o skasowanym turnieju nie ma po co zostawać (ten sam wzorzec
-- co `field_id` wyżej w 099).
ALTER TABLE zgloszenia_bledow ADD COLUMN IF NOT EXISTS turniej_id UUID REFERENCES turnieje(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS zgloszenia_bledow_turniej_idx
  ON zgloszenia_bledow (turniej_id) WHERE turniej_id IS NOT NULL;

-- Stara sygnatura (8 parametrów) znika PRZED utworzeniem nowej — inaczej
-- Postgres trzyma obie jako przeciążone funkcje i wywołanie bez
-- `p_turniej_id` mogłoby trafić w starą wersję zamiast w tę niżej.
DROP FUNCTION IF EXISTS public.zapisz_zgloszenie_bledu(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID);

/**
 * Zapisuje zgłoszenie. Jak w 099, plus `p_turniej_id` dla nowego rodzaju.
 * SECURITY DEFINER, bo tabela nie ma polityki INSERT — to jedyne wejście.
 */
CREATE OR REPLACE FUNCTION public.zapisz_zgloszenie_bledu(
  p_rodzaj       TEXT,
  p_opis         TEXT,
  p_odcisk       TEXT DEFAULT NULL,
  p_slad         TEXT DEFAULT NULL,
  p_adres        TEXT DEFAULT NULL,
  p_przegladarka TEXT DEFAULT NULL,
  p_wersja       TEXT DEFAULT NULL,
  p_field_id     UUID DEFAULT NULL,
  p_turniej_id   UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
  v_opis TEXT := left(coalesce(p_opis, ''), 2000);
  v_slad TEXT := left(p_slad, 4000);
BEGIN
  IF p_rodzaj NOT IN ('uzytkownik', 'awaria', 'obiekt', 'turniej_wyglad') THEN
    RAISE EXCEPTION 'Nieznany rodzaj zgłoszenia: %', p_rodzaj;
  END IF;

  IF v_opis = '' THEN
    RAISE EXCEPTION 'Puste zgłoszenie';
  END IF;

  IF p_rodzaj = 'awaria' AND p_odcisk IS NOT NULL THEN
    INSERT INTO zgloszenia_bledow
      (rodzaj, odcisk, opis, slad, adres, przegladarka, wersja, user_id)
    VALUES
      ('awaria', p_odcisk, v_opis, v_slad, p_adres, p_przegladarka, p_wersja, auth.uid())
    ON CONFLICT (odcisk) WHERE odcisk IS NOT NULL DO UPDATE
      SET liczba      = zgloszenia_bledow.liczba + 1,
          ostatni_raz = now(),
          adres       = COALESCE(EXCLUDED.adres, zgloszenia_bledow.adres),
          status      = CASE WHEN zgloszenia_bledow.status = 'zamkniete'
                             THEN 'nowe' ELSE zgloszenia_bledow.status END
      RETURNING id INTO v_id;
    RETURN v_id;
  END IF;

  INSERT INTO zgloszenia_bledow
    (rodzaj, opis, slad, adres, przegladarka, wersja, user_id, field_id, turniej_id)
  VALUES
    (p_rodzaj, v_opis, v_slad, p_adres, p_przegladarka, p_wersja, auth.uid(),
     CASE WHEN p_rodzaj = 'obiekt' THEN p_field_id ELSE NULL END,
     CASE WHEN p_rodzaj = 'turniej_wyglad' THEN p_turniej_id ELSE NULL END)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.zapisz_zgloszenie_bledu(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID) FROM PUBLIC;
-- `anon` też: tak jak przy awarii, zgłoszenie z niezalogowanej przeglądarki
-- ma trafić do nas, nie zniknąć.
GRANT EXECUTE ON FUNCTION public.zapisz_zgloszenie_bledu(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID)
  TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 163_gosc_widzi_swoja_platnosc.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 163: Gość bez konta widzi swoją płatność: sposób, status i numer BLIK
-- (W-4, docs/faza1-przejscie-e2e-plan.md).
--
-- DLACZEGO. Gracz z kontem ma na stronie meczu kartę „Twoja płatność”: kwotę
-- po zniżce kartowej, wybrany sposób, numer BLIK (godzinę przed meczem) i to,
-- czy organizator odhaczył wpłatę. Gość bez konta, czyli dokładnie ten, kogo
-- organizator przyprowadza linkiem „zapisujesz się bez zakładania konta”,
-- widział na stronie swojego wpisu (`/gracz/przejmij/[token]`) samą kwotę.
-- Numeru BLIK nie miał skąd wziąć: RLS na `event_blik` (120) słusznie nie
-- oddaje go anonimowi, a ta funkcja go nie zwracała. Organizator, który wpisał
-- numer w kreatorze, zakładał, że zobaczą go wszyscy z jego linku.
--
-- UPRAWNIENIEM JEST TOKEN WPISU — ten sam model co przy wypisaniu (128) i przy
-- ofercie zwolnionego miejsca (137). Reguła odsłonięcia numeru jest LUSTREM
-- `canSeeBlikPhone()` i `BLIK_PHONE_REVEAL_MINUTES = 60` z
-- `frontend/src/lib/payments.ts`: numer widzi osoba W SKŁADZIE (nie rezerwa,
-- nie czekający na akceptację, nie obserwujący), meczu nieodwołanego,
-- płatnego i przyjmującego BLIK, od godziny przed startem. Pilnuje tego
-- `frontend/src/__tests__/platnoscGoscia.test.ts`, czytający ten plik.
--
-- KSZTAŁT WYNIKU SIĘ ZMIENIA, więc DROP + CREATE (CREATE OR REPLACE nie pozwala
-- zmienić RETURNS TABLE) — wzorzec z 128 i 137. Pierwsze 15 kolumn jest bez
-- zmian względem 137, więc frontend sprzed tej migracji czyta wynik jak dotąd,
-- a frontend po niej ma wartości zapasowe na czas, zanim migracja dojdzie.
-- Idempotentna: drugie uruchomienie robi dokładnie to samo.

DROP FUNCTION IF EXISTS podejrzyj_wpis_goscia(uuid);
CREATE FUNCTION podejrzyj_wpis_goscia(p_token uuid)
RETURNS TABLE (
  imie                   text,
  event_id               uuid,
  tytul                  text,
  data_meczu             date,
  godzina                time,
  miejsce                text,
  juz_przejety           boolean,
  status_meczu           text,
  na_rezerwie            boolean,
  czeka_na_akceptacje    boolean,
  koszt_grosze           integer,
  w_skladzie             integer,
  max_graczy             integer,
  mozna_zmieniac         boolean,
  oferta_do              timestamptz,
  -- Nowe od 163.
  metody_platnosci       text[],
  metoda_platnosci       text,
  karta_sportowa         boolean,
  znizka_karty_grosze    integer,
  pokaz_status_platnosci boolean,
  oplacone               boolean,
  -- Numer wyłącznie po spełnieniu reguły odsłonięcia; inaczej NULL.
  blik_telefon           text,
  -- „Numer będzie, ale jeszcze nie teraz” — żeby strona mogła powiedzieć,
  -- KIEDY się pojawi, zamiast milczeć.
  blik_pozniej           boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH w AS (
    SELECT p.*, e.id AS e_id, e.title, e.sport, e.event_date, e.event_time,
           e.field_name, e.custom_location_name, e.custom_address, e.status AS e_status,
           e.cost_grosz, e.max_players, e.reserve_claim_minutes,
           e.accepted_payment_methods, e.sports_card_discount_grosz, e.show_payment_status,
           b.blik_phone,
           (NOT coalesce(p.is_reserve, false) AND NOT coalesce(p.pending_approval, false)
             AND coalesce(p.rsvp, 'yes') <> 'maybe'
             AND e.status <> 'cancelled' AND coalesce(e.cost_grosz, 0) > 0
             AND 'blik' = ANY (coalesce(e.accepted_payment_methods, '{}'))
             AND b.blik_phone IS NOT NULL) AS blik_dotyczy,
           ((e.event_date + e.event_time) - interval '60 minutes'
             <= (now() AT TIME ZONE 'Europe/Warsaw')) AS blik_juz
      FROM event_participants p
      JOIN events e ON e.id = p.event_id
      LEFT JOIN event_blik b ON b.event_id = e.id
     WHERE p.claim_token = p_token
  )
  SELECT w.name, w.e_id, coalesce(w.title, w.sport), w.event_date, w.event_time,
         coalesce(w.field_name, w.custom_location_name, w.custom_address, 'Boisko'),
         (w.claimed_at IS NOT NULL OR w.user_id IS NOT NULL),
         w.e_status,
         coalesce(w.is_reserve, false),
         coalesce(w.pending_approval, false),
         coalesce(w.cost_grosz, 0),
         (SELECT count(*)::int FROM event_participants x
           WHERE x.event_id = w.e_id AND x.pending_approval IS NOT TRUE
             AND x.rsvp <> 'maybe' AND x.is_reserve IS NOT TRUE),
         w.max_players,
         (w.claimed_at IS NULL AND w.user_id IS NULL AND w.is_guest
          AND (w.event_date + w.event_time) > (now() AT TIME ZONE 'Europe/Warsaw')),
         CASE WHEN w.claim_offered_at IS NULL THEN NULL
              ELSE w.claim_offered_at
                   + (coalesce(w.reserve_claim_minutes, 180) || ' minutes')::interval
         END,
         coalesce(w.accepted_payment_methods, '{}'),
         w.payment_method,
         coalesce(w.has_sports_card, false),
         w.sports_card_discount_grosz,
         coalesce(w.show_payment_status, false),
         coalesce(w.has_paid, false),
         CASE WHEN w.blik_dotyczy AND w.blik_juz THEN w.blik_phone END,
         (w.blik_dotyczy AND NOT w.blik_juz)
    FROM w;
$$;

REVOKE ALL ON FUNCTION podejrzyj_wpis_goscia(uuid) FROM public;
GRANT EXECUTE ON FUNCTION podejrzyj_wpis_goscia(uuid) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 164_naprawa_rozjazdu_produkcji.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 164: Naprawa rozjazdu między dziennikiem migracji i produkcją.
--
-- CO SIĘ STAŁO. Dziennik `schema_migracje` na produkcji dostał wpisy dla
-- `117`, `126` i `131` przez backfill (`--oznacz-do`, 2026-09-22), ale
-- odpowiadające im OBIEKTY na produkcji nie istniały. Sonda backfillu widzi
-- WYŁĄCZNIE tabele (`supabase/migrations/README.md`, „to jest dolna
-- granica") — migracja, która dokłada samą funkcję albo kolumnę, jest dla
-- niej niewidoczna. Ktoś wcześniej wkleił do SQL Editora nowsze ciało
-- `wyslij_przypomnienia()` (z `144`/`160`) bez pomocnika `odmien_nie_oddalo()`
-- z `131` — CREATE FUNCTION przechodzi mimo brakującej zależności (PL/pgSQL
-- nie sprawdza ciała przy tworzeniu), więc błąd wyszedł dopiero przy
-- WYWOŁANIU. Dokładnie ta pułapka, co „migracja przerwana w połowie"
-- z AGENTS.md, tylko że tym razem połowicznym stanem jest cały BACKFILL,
-- nie jedna migracja.
--
-- SKUTEK NA PRODUKCJI (zmierzone 2026-09-26, same liczby):
--   - `bojo-przypomnienia` (pg_cron, codziennie 16:00 UTC) pada od 2026-09-12,
--     KAŻDY dzień: `ERROR: function odmien_nie_oddalo(integer) does not
--     exist`. Ani „jutro grasz", ani „domknij mecz" nie wychodzą.
--   - Szukanie obiektu w kreatorze bez polskich znaków nie działa: „lodz"
--     znajduje 0 ze 194 publicznych obiektów, „poznan" 6 ze 179 — bo
--     `fields.szukaj_norm` (`126`) nie istnieje i `searchExplorerFields()`
--     spada na zapasowe `ilike` z wymaganymi ogonkami.
--   - Poprawka pushy na współdzielonym telefonie (`117`) nigdy nie weszła —
--     `dopnij_subskrypcje_push()` nie istnieje, RPC pada po cichu
--     (`catch {}` w `frontend/src/lib/push.ts`).
--
-- CO TA MIGRACJA ROBI. Powtarza DOSŁOWNIE idempotentne fragmenty `126`,
-- `131` i `117` — zero nowej logiki, żeby diff dało się zweryfikować przez
-- porównanie z oryginałem. Na bazie postawionej z repo (`baza-testowa.sh`,
-- `stos-bez-dockera.sh`) wszystkie trzy fragmenty są no-op: obiekty już
-- istnieją. Na produkcji dokładają dokładnie to, czego brakuje.
--
-- CZEGO TA MIGRACJA NIE ROBI: nie odtwarza funkcji serii wydarzeń
-- cyklicznych (`utworz_termin_serii`, `utworz_nalezne_terminy_serii`,
-- `powiadom_o_nowym_terminie_serii`, `073`/`092`) — na produkcji ich i tak
-- nie ma (`SHOW_RECURRING` wyłączone od 2026-08-16), a decyzja właściciela
-- (runda 9, D-4) jest jasna: gry cykliczne mają zniknąć całkowicie, nie
-- wrócić. Zamiast tego SEKCJA 4 niżej kasuje je też na bazie z repo, żeby
-- porównanie schematu (`scripts/odcisk-schematu.sh`) nie zgłaszało różnicy,
-- której nikt nie planuje naprawiać. Pełne usunięcie tabel serii
-- (`recurring_events`, `recurring_event_invites`) idzie osobną, RĘCZNĄ
-- migracją w PR-L (`DROP TABLE`).
--
-- DA SIĘ PUŚCIĆ DRUGI RAZ — każda instrukcja niżej jest `IF NOT EXISTS`/
-- `OR REPLACE`/`IF EXISTS`, tak jak w oryginałach.

-- ---------------------------------------------------------------------------
-- 1. Z migracji 126 — szukanie boisk bez polskich ogonków
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE fields
  ADD COLUMN IF NOT EXISTS szukaj_norm TEXT
  GENERATED ALWAYS AS (
    translate(
      lower(coalesce(name, '') || ' ' || coalesce(address, '')),
      'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ',
      'acelnoszzacelnoszz'
    )
  ) STORED;

COMMENT ON COLUMN fields.szukaj_norm IS
  'Nazwa + adres złożone do postaci bez ogonków i małymi literami (migracja 126). Do szukania `ilike` bez polskich znaków. Odpowiednik foldText() z frontend/src/lib/searchText.ts — zmiana po jednej stronie wymaga zmiany po drugiej.';

CREATE INDEX IF NOT EXISTS fields_szukaj_norm_trgm
  ON fields USING gin (szukaj_norm gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 2. Z migracji 131 — pomocnik odmiany, którego brak wywraca przypomnienia
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION odmien_nie_oddalo(n integer)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT n || CASE
    WHEN n = 1 THEN ' osoba jeszcze nie oddała'
    WHEN n % 10 BETWEEN 2 AND 4 AND n % 100 NOT BETWEEN 12 AND 14
      THEN ' osoby jeszcze nie oddały'
    ELSE ' osób jeszcze nie oddało'
  END;
$$;

COMMENT ON FUNCTION odmien_nie_oddalo(integer) IS
  'Odmieniony człon „N osób jeszcze nie oddało" do treści powiadomienia po meczu. Odpowiednik withCount() z frontend/src/lib/plural.ts — razem z czasownikiem, bo ten też się odmienia.';

-- ---------------------------------------------------------------------------
-- 3. Z migracji 117 — dopięcie subskrypcji push do aktualnego konta
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION dopnij_subskrypcje_push(
  p_endpoint TEXT, p_p256dh TEXT, p_auth TEXT, p_przegladarka TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;

  INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, przegladarka)
  VALUES (auth.uid(), p_endpoint, p_p256dh, p_auth, p_przegladarka)
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id      = excluded.user_id,
        p256dh       = excluded.p256dh,
        auth         = excluded.auth,
        przegladarka = excluded.przegladarka;
END;
$$;

GRANT EXECUTE ON FUNCTION dopnij_subskrypcje_push(TEXT, TEXT, TEXT, TEXT) TO authenticated;

COMMENT ON FUNCTION dopnij_subskrypcje_push IS
  'Przypina istniejącą subskrypcję push (per przeglądarka) do aktualnie zalogowanego konta. Wołane po cichu przy logowaniu (lib/auth.tsx) — naprawia sytuację, w której współdzielone urządzenie zostaje na zawsze przypięte do PIERWSZEGO konta, które kiedykolwiek kliknęło „Włącz" (migracja 117).';

-- ---------------------------------------------------------------------------
-- 4. Gry cykliczne: kasujemy to, co produkcja i tak nie ma (decyzja D-4)
-- ---------------------------------------------------------------------------
-- Trójka funkcji serii i wyzwalacz z `073` (tabela `recurring_events`, którą
-- zakłada ten sam plik, na produkcji ISTNIEJE — więc backfill zaliczył `073`
-- po tabeli) na produkcji NIE ISTNIEJE — sprawdzone wprost porównaniem
-- odcisku schematu, 2026-09-26. Backfill (`--oznacz-do`) niczego nie
-- URUCHAMIA, tylko zgaduje po tabelach, jak daleko doszła wcześniejsza ręczna
-- historia — więc mógł zaliczyć plik, którego dolna połowa (funkcje,
-- wyzwalacz) nigdy realnie nie poszła. Nieważne, jak dokładnie do tego
-- doszło: produkcja i repo mają się zgadzać, a właściciel zdecydował (runda 9,
-- D-4), że gry cykliczne znikają, nie wracają.
--
-- Zamiast odtwarzać trójkę na produkcji (byłaby martwa — `SHOW_RECURRING`
-- wyłączone od 2026-08-16), kasujemy ją też na bazie z repo, żeby porównanie
-- schematu (`scripts/odcisk-schematu.sh`) startowało bez różnicy, której nikt
-- nie planuje naprawiać w drugą stronę. Pełne usunięcie modułu (tabele,
-- kolumna `events.recurring_event_id`, front) idzie osobno w PR-L.
--
-- `DROP FUNCTION`/`DROP TRIGGER` są dla skanera ryzyka ODWRACALNE (wzorzec
-- idempotentny), więc migracja zostaje bezpieczna i idzie automatem.
DROP TRIGGER IF EXISTS trg_powiadom_o_nowym_terminie_serii ON events;
DROP FUNCTION IF EXISTS powiadom_o_nowym_terminie_serii();
DROP FUNCTION IF EXISTS utworz_nalezne_terminy_serii();
DROP FUNCTION IF EXISTS utworz_termin_serii(uuid, date);


-- ─────────────────────────────────────────────────────────────────────────
-- 166_gry_cykliczne_odpiecie.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 166_gry_cykliczne_odpiecie.sql
--
-- Gry cykliczne (stałe gierki) znikają z Bojo całkowicie — decyzja właściciela,
-- runda 9 (D-4): nie tylko flaga `SHOW_RECURRING`, cały moduł. Migracja `164`
-- już skasowała trójkę funkcji serii i jej wyzwalacz (`utworz_termin_serii`,
-- `utworz_nalezne_terminy_serii`, `powiadom_o_nowym_terminie_serii`) — ta,
-- BEZPIECZNA połowa, odpina dwie funkcje, które PRZETRWAŁY `164`, bo nie są
-- częścią samego modułu, tylko GO CZYTAJĄ z zewnątrz, i cron, który mógł
-- zostać zaplanowany na produkcji zanim `164` skasowała funkcję, którą woła.
--
-- Bez tej migracji `167` (DROP TABLE/COLUMN, RĘCZNA) wywróciłaby dwie zwykłe
-- operacje na `events` w chwili kliknięcia: przypięcie meczu do grupy i
-- usunięcie konta zaczęłyby rzucać `record "new" has no field
-- "recurring_event_id"` / `relation "recurring_events" does not exist`.
-- Rozdzielenie na dwie migracje jest świadome: to odpięcie idzie automatem
-- przy merge'u (patrz AGENTS.md, „Migracje SQL uruchamia workflow"), więc
-- runtime przestaje zależeć od modułu PRZED tym, jak ktoś ręcznie kliknie
-- destrukcyjny DROP.
--
-- DA SIĘ PUŚCIĆ DRUGI RAZ — `CREATE OR REPLACE` i `cron.unschedule` w bloku
-- `IF EXISTS` są idempotentne.

-- ---------------------------------------------------------------------------
-- 1. Cron „bojo-terminy-serii" (073) — woła funkcję, którą `164` już skasowała
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'bojo-terminy-serii';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Przypięcie meczu do grupy nie ma już gałęzi „to termin serii" (092)
-- ---------------------------------------------------------------------------
-- Gałąź istniała wyłącznie po to, żeby `utworz_termin_serii()` (073) mogła
-- kopiować `group_id` z poprzedniego terminu bez sprawdzania uprawnień —
-- ta funkcja już nie istnieje (`164`), więc INSERT z `recurring_event_id`
-- nigdy się już nie zdarzy. Zostawienie warunku byłoby martwym kodem czekającym
-- na kolumnę, która za chwilę (`167`) zniknie.
CREATE OR REPLACE FUNCTION pilnuj_uprawnien_do_grupy()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.group_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.group_id IS NOT DISTINCT FROM OLD.group_id THEN
    RETURN NEW;  -- grupa się nie zmienia — nie nasza sprawa
  END IF;
  -- auth.uid() IS NULL = wywołanie spoza sesji przeglądarki (seedy z SQL
  -- Editora, admin, przyszłe zadania w tle) — kontrolę uprawnień egzekwujemy
  -- tylko wtedy, gdy REALNIE jest czyjaś sesja do sprawdzenia.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF NOT czy_moze_tworzyc_wydarzenia_w_grupie(NEW.group_id) THEN
    RAISE EXCEPTION 'Nie masz uprawnień, żeby dodać mecz do tej grupy';
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Usunięcie konta nie anonimizuje już organizatora szablonów serii (016)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  -- Anonymise personal data in event_participants (keep event history, lose identity)
  UPDATE public.event_participants
  SET user_id   = NULL,
      name      = 'Usunięty użytkownik',
      phone     = NULL,
      added_by  = NULL
  WHERE user_id = uid;

  -- Anonymise organizer name in events (keep events visible)
  UPDATE public.events
  SET organizer_name = 'Usunięty użytkownik'
  WHERE organizer_id = uid;

  -- Delete profile (avatar stays in storage — purge separately if needed)
  DELETE FROM public.profiles WHERE id = uid;

  -- Delete auth user — Supabase cascades to auth-linked data
  DELETE FROM auth.users WHERE id = uid;
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_account() TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 167_gry_cykliczne_usuniecie.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 167_gry_cykliczne_usuniecie.sql
--
-- Gry cykliczne (stałe gierki) usunięte całkowicie — decyzja właściciela,
-- runda 9 (D-4). Migracja `164` skasowała trójkę funkcji serii i jej
-- wyzwalacz, `166` odpięła dwie funkcje spoza modułu, które go czytały
-- (przypięcie meczu do grupy, usunięcie konta) i cron 'bojo-terminy-serii'.
-- Ta migracja kasuje to, co po tamtych dwóch jeszcze zostaje: SAME DANE —
-- tabele szablonu serii i kolumnę, która do nich wskazywała. RĘCZNA: skaner
-- (`scripts/ryzyko-migracji.mjs`) i tak złapie każdy `DROP TABLE`/`DROP
-- COLUMN` niżej, ten nagłówek tylko to nazywa wprost.
--
-- CO ZOSTAJE W BAZIE PO TEJ MIGRACJI: mecze, które kiedyś były terminami
-- serii, zostają zwykłymi meczami — tracą wyłącznie kolumnę
-- `recurring_event_id`, nie wiersz. Skład, wynik, rozliczenie, historia
-- czatu — nic z tego nie jest powiązane z `recurring_events`, więc nic
-- z tego nie znika.
--
-- `player_stats` (migracja `011`) idzie w tym samym pliku, nie osobno:
-- to tabela wyłącznie dla tego modułu (`recurring_event_id` w jej UNIQUE
-- i w jej jedynej sensownej polityce SELECT), martwa od migracji `043`,
-- która zastąpiła ją funkcją `get_player_stats()` liczącą na żywo z
-- `events`/`event_participants` — bez czytania tej tabeli. Zero wywołań
-- z frontendu poza usuniętym już `lib/eventFeatures.ts`. Rozdzielanie
-- jej usunięcia na osobną migrację nie chroniłoby niczego, co warto
-- chronić osobno.
--
-- KOLEJNOŚĆ MA ZNACZENIE: najpierw kolumna `events.recurring_event_id`
-- (FK DO `recurring_events`), potem tabele, które WSKAZUJĄ na
-- `recurring_events` (`recurring_event_invites`, `player_stats`), na
-- końcu sam szablon. Odwrotna kolejność kończy się błędem klucza obcego.

-- ---------------------------------------------------------------------------
-- 1. Kolumna na `events` — CASCADE zabiera ze sobą oba indeksy z `073`
--    (`idx_events_recurring`, `uniq_events_seria_termin`)
-- ---------------------------------------------------------------------------
ALTER TABLE events DROP COLUMN IF EXISTS recurring_event_id CASCADE;

-- ---------------------------------------------------------------------------
-- 2. Tabele, które wskazują na `recurring_events`
-- ---------------------------------------------------------------------------
DROP TABLE IF EXISTS recurring_event_invites;
DROP TABLE IF EXISTS player_stats;

-- ---------------------------------------------------------------------------
-- 3. Szablon serii
-- ---------------------------------------------------------------------------
DROP TABLE IF EXISTS recurring_events;


-- ─────────────────────────────────────────────────────────────────────────
-- 168_gosc_zostawia_email.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 168: gość dopisany przez organizatora sam podaje e-mail pod linkiem swojego
-- zapisu (Z-5, docs/faza1-runda10-plan.md).
--
-- DLACZEGO. Organizator dopisuje ludzi ręką („Dopisz osobę bez konta") i zwykle
-- nie zna ich adresów: na produkcji 29 z 29 takich wpisów z ostatnich 60 dni
-- nie ma e-maila, więc ci ludzie nie dostają ani potwierdzenia, ani „jutro
-- grasz", ani wiadomości o odwołaniu. Organizator może im wysłać link do
-- zapisu — od tej migracji zostawią tam adres sami, bez zakładania konta.
--
-- TOKEN JEST UPRAWNIENIEM (wzorzec `128`/`137`). Adres ustawia się TYLKO, gdy
-- go jeszcze nie ma: link, który wyciekł, nie może przekierować istniejącego
-- kanału — pomyłkę w adresie poprawia organizator (usuń i dopisz ponownie).
--
-- KSZTAŁT WYNIKU SIĘ ZMIENIA (dokłada `ma_email`), więc DROP + CREATE — ten sam
-- wzorzec co `128`/`137`/`163`. Pierwsze 21 kolumn bez zmian względem `163`.
-- Idempotentna: drugie uruchomienie robi dokładnie to samo.

DROP FUNCTION IF EXISTS podejrzyj_wpis_goscia(uuid);
CREATE FUNCTION podejrzyj_wpis_goscia(p_token uuid)
RETURNS TABLE (
  imie                   text,
  event_id               uuid,
  tytul                  text,
  data_meczu             date,
  godzina                time,
  miejsce                text,
  juz_przejety           boolean,
  status_meczu           text,
  na_rezerwie            boolean,
  czeka_na_akceptacje    boolean,
  koszt_grosze           integer,
  w_skladzie             integer,
  max_graczy             integer,
  mozna_zmieniac         boolean,
  oferta_do              timestamptz,
  metody_platnosci       text[],
  metoda_platnosci       text,
  karta_sportowa         boolean,
  znizka_karty_grosze    integer,
  pokaz_status_platnosci boolean,
  oplacone               boolean,
  blik_telefon           text,
  blik_pozniej           boolean,
  -- Nowe od 168. Sam FAKT, nie treść adresu (`guest_email` od migracji `127`
  -- nie wychodzi przez to API do anon) — strona wie, czy pokazać pole.
  ma_email               boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH w AS (
    SELECT p.*, e.id AS e_id, e.title, e.sport, e.event_date, e.event_time,
           e.field_name, e.custom_location_name, e.custom_address, e.status AS e_status,
           e.cost_grosz, e.max_players, e.reserve_claim_minutes,
           e.accepted_payment_methods, e.sports_card_discount_grosz, e.show_payment_status,
           b.blik_phone,
           (NOT coalesce(p.is_reserve, false) AND NOT coalesce(p.pending_approval, false)
             AND coalesce(p.rsvp, 'yes') <> 'maybe'
             AND e.status <> 'cancelled' AND coalesce(e.cost_grosz, 0) > 0
             AND 'blik' = ANY (coalesce(e.accepted_payment_methods, '{}'))
             AND b.blik_phone IS NOT NULL) AS blik_dotyczy,
           ((e.event_date + e.event_time) - interval '60 minutes'
             <= (now() AT TIME ZONE 'Europe/Warsaw')) AS blik_juz
      FROM event_participants p
      JOIN events e ON e.id = p.event_id
      LEFT JOIN event_blik b ON b.event_id = e.id
     WHERE p.claim_token = p_token
  )
  SELECT w.name, w.e_id, coalesce(w.title, w.sport), w.event_date, w.event_time,
         coalesce(w.field_name, w.custom_location_name, w.custom_address, 'Boisko'),
         (w.claimed_at IS NOT NULL OR w.user_id IS NOT NULL),
         w.e_status,
         coalesce(w.is_reserve, false),
         coalesce(w.pending_approval, false),
         coalesce(w.cost_grosz, 0),
         (SELECT count(*)::int FROM event_participants x
           WHERE x.event_id = w.e_id AND x.pending_approval IS NOT TRUE
             AND x.rsvp <> 'maybe' AND x.is_reserve IS NOT TRUE),
         w.max_players,
         (w.claimed_at IS NULL AND w.user_id IS NULL AND w.is_guest
          AND (w.event_date + w.event_time) > (now() AT TIME ZONE 'Europe/Warsaw')),
         CASE WHEN w.claim_offered_at IS NULL THEN NULL
              ELSE w.claim_offered_at
                   + (coalesce(w.reserve_claim_minutes, 180) || ' minutes')::interval
         END,
         coalesce(w.accepted_payment_methods, '{}'),
         w.payment_method,
         coalesce(w.has_sports_card, false),
         w.sports_card_discount_grosz,
         coalesce(w.show_payment_status, false),
         coalesce(w.has_paid, false),
         CASE WHEN w.blik_dotyczy AND w.blik_juz THEN w.blik_phone END,
         (w.blik_dotyczy AND NOT w.blik_juz),
         (w.guest_email IS NOT NULL)
    FROM w;
$$;

REVOKE ALL ON FUNCTION podejrzyj_wpis_goscia(uuid) FROM public;
GRANT EXECUTE ON FUNCTION podejrzyj_wpis_goscia(uuid) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Gość ustawia adres pod swoim linkiem — TYLKO gdy go jeszcze nie ma.
-- ---------------------------------------------------------------------------
-- Walidacja e-maila lustrem `dolacz_do_meczu_jako_goscie()` (`082`): prymitywna
-- (`LIKE '%@%.%'` + limit 100 znaków), pełną robi Supabase Auth przy zakładaniu
-- konta. `UPDATE ... WHERE guest_email IS NULL` w jednym zapytaniu jest samo
-- w sobie odpornością na wyścig — dwa równoległe wywołania nie mogą obie
-- wygrać, drugie dostanie zero wierszy.
CREATE OR REPLACE FUNCTION ustaw_email_goscia(p_token uuid, p_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id    uuid;
  v_email text := lower(btrim(coalesce(p_email, '')));
BEGIN
  IF v_email = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF length(v_email) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;

  UPDATE event_participants p
     SET guest_email = v_email
    FROM events e
   WHERE p.claim_token = p_token
     AND e.id = p.event_id
     AND p.is_guest AND p.user_id IS NULL AND p.claimed_at IS NULL
     AND p.guest_email IS NULL
     AND e.status <> 'cancelled'
     AND (e.event_date + e.event_time) > (now() AT TIME ZONE 'Europe/Warsaw')
  RETURNING p.id INTO v_id;

  IF v_id IS NULL THEN
    RETURN false;
  END IF;

  -- Potwierdzenie od razu, na tym samym powodzie co pierwszy zapis gościa
  -- (`133`) — trzy warianty treści (skład / rezerwa / poczekalnia) już
  -- istnieją w `powiadom-goscia/tresc.ts`. Wyzwalacz `trg_powiadom_goscia_o_zapisie`
  -- (`133`) reaguje wyłącznie na INSERT, więc przy UPDATE trzeba wywołać wprost.
  PERFORM wyslij_mail_do_goscia(v_id, 'zapis');
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION ustaw_email_goscia(uuid, text) FROM public;
GRANT EXECUTE ON FUNCTION ustaw_email_goscia(uuid, text) TO anon, authenticated;

COMMENT ON FUNCTION ustaw_email_goscia(uuid, text) IS
  'Gość bez konta zostawia e-mail pod swoim linkiem zapisu (Z-5). Adres ustawia '
  'się tylko raz — token jest uprawnieniem, nie hasłem, więc nie wolno mu '
  'pozwolić nadpisać cudzego kanału.';

-- ---------------------------------------------------------------------------
-- Sprawdzone przy pisaniu tej migracji (nie decyzja, weryfikacja z AGENTS.md):
-- żaden wyzwalacz AFTER/BEFORE UPDATE na `event_participants` nie odpala się
-- na samej zmianie `guest_email`. `trg_pilnuj_wlasnego_wpisu` (BEFORE, `135`)
-- wychodzi wcześnie dla `current_user NOT IN ('authenticated','anon')` — funkcja
-- SECURITY DEFINER wywołana tutaj biegnie jako właściciel, nie jako `anon`.
-- `trg_powiadom_o_akceptacji` (`076`) sprawdza konkretne przejście
-- `pending_approval`; `trg_powiadom_o_zmianie_kompletu` (`079`) i
-- `trg_powiadom_o_progu_gry` (`097`) liczą różnicę AFTER/BEFORE z
-- `is_reserve`/`pending_approval` OLD i NEW — przy niezmienionych polach
-- wychodzi zero, więc żadne powiadomienie o składzie nie leci.


-- ─────────────────────────────────────────────────────────────────────────
-- 169_poczta_do_kont_bez_pusha.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 169: poczta do konta jako ZAPAS, gdy konto nie ma pusha (Z-1,
-- docs/faza1-runda10-plan.md).
--
-- DLACZEGO. `140` wysyła mail do konta tylko przy odwołaniu/zmianach,
-- zakładając, że resztę doniesie push. Na produkcji push ma 3 z 33 graczy
-- i 2 z 9 organizatorów (60 dni). Przypomnienie dzień przed czytało 5 z 12
-- osób, mediana po 19,5 h; 7 z 13 zaproszeń nie przeczytano wcale. Gość bez
-- konta z adresem dostaje te same rzeczy mailem (`133`/`137`) — konto
-- pogarszało dostarczalność, odwrotność argumentu, którym organizator ma
-- przekonywać ekipę do zakładania kont.
--
-- CO. Cztery istniejące typy (`przypomnienie_o_meczu`, `reserve_claim_offered`,
-- `zaproszenie_na_mecz`, `po_meczu_do_domkniecia`) dostają mail WYŁĄCZNIE gdy
-- konto nie ma żadnej subskrypcji push. Żadnego nowego typu powiadomień.
-- Cztery powody z `140` bez zmian (zawsze mail, bez limitu).
--
-- BEZPIECZNIK DZIENNY. Resend w darmowym planie przepuszcza 100 maili dziennie
-- ŁĄCZNIE z mailami logowania (SMTP Supabase idzie przez ten sam klucz). Dla
-- czterech nowych powodów funkcja wychodzi cicho, gdy `maile_wyslane` z bieżącej
-- doby ma już `limit_dzienny` wierszy (domyślnie 80, zmienialne wpisem
-- w `konfiguracja_poczty`, bez migracji). Widoczny strażnik zbliżania się do
-- limitu Resend → `zdrowie-produkcji.yml` (Z-1a), osobno od tego bezpiecznika.
--
-- TREŚĆ Z DZWONKA, JEDNO ŹRÓDŁO. `v_tresc` czyta `notifications.body` wiersza,
-- który i tak już istnieje — wyzwalacz jest AFTER INSERT, więc wiersz jest
-- widoczny w tej samej transakcji. Bez tego zdanie „brakuje 2 (12/14)" albo
-- „kto zaprasza" trzeba by utrzymywać w drugim miejscu, w drugim języku SQL.
--
-- FUNKCJA BRZEGOWA MUSI BYĆ WDROŻONA PRZED TĄ MIGRACJĄ (gałąź
-- `claude/funkcje/runda10`, workflow „Wdróż funkcje brzegowe"). Odwrotna
-- kolejność: `tresc()` dostaje nieznany powód, zwraca `null`, a `maile_wyslane`
-- i tak zapisuje „wysłane" — mail przepada po cichu.
--
-- MIGRACJA JEST IDEMPOTENTNA. Skaner ryzyka: podmiana ciała dwóch funkcji,
-- bez DROP/TRUNCATE/DELETE/RENAME/ALTER COLUMN — bezpieczna.

CREATE OR REPLACE FUNCTION wyslij_mail_do_konta(p_user UUID, p_powod TEXT, p_event UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth, pg_temp
AS $$
DECLARE
  v_url        TEXT;
  v_sekret     TEXT;
  v_email      TEXT;
  v_imie       TEXT;
  v_w          RECORD;
  v_limit      INT;
  v_tresc      TEXT;
  v_oferta_do  TEXT;
  v_krytyczny  BOOLEAN := p_powod IN ('mecz_odwolany', 'zmiana_terminu', 'zmiana_warunkow_meczu', 'mecz_przywrocony');
BEGIN
  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  -- Brak konfiguracji = kanał jeszcze niewłączony. Wychodzimy CICHO: wyjątek
  -- tutaj wywróciłby operację, przy której jesteśmy wołani — a jest nią między
  -- innymi ODWOŁANIE MECZU.
  IF v_url IS NULL OR v_sekret IS NULL THEN RETURN; END IF;

  -- Ustawienia sprawdzamy WCZEŚNIE: to najtańszy sposób na niewysłanie.
  IF EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = p_user AND p_powod = ANY(p.mail_wylaczone)
  ) THEN
    RETURN;
  END IF;

  -- Bezpiecznik dzienny — WYŁĄCZNIE dla czterech nowych powodów. Cztery
  -- krytyczne z `140` (odwołanie, zmiany, przywrócenie) limitu nie mają: to
  -- jest dokładnie ten zbiór, przy którym niedoręczenie kończy się czyimś
  -- wyjazdem na boisko.
  IF NOT v_krytyczny THEN
    SELECT CASE WHEN wartosc ~ '^[0-9]+$' THEN wartosc::int END INTO v_limit
      FROM konfiguracja_poczty WHERE klucz = 'limit_dzienny';
    IF (SELECT count(*) FROM maile_wyslane
         WHERE created_at >= date_trunc('day', now())) >= coalesce(v_limit, 80) THEN
      RETURN;
    END IF;
  END IF;

  -- Imię tą samą drogą co `wyslij_mail_powitalny()` (`134`) — trzy pola, bo
  -- Google i rejestracja hasłem wpisują je pod różnymi nazwami.
  SELECT u.email,
         nullif(btrim(coalesce(
           u.raw_user_meta_data ->> 'display_name',
           u.raw_user_meta_data ->> 'full_name',
           u.raw_user_meta_data ->> 'name', '')), '')
    INTO v_email, v_imie
    FROM auth.users u WHERE u.id = p_user;

  IF v_email IS NULL THEN RETURN; END IF;

  SELECT e.id, e.title, e.sport, e.event_date, e.event_time, e.organizer_id,
         coalesce(e.field_name, e.custom_location_name) AS miejsce, e.cost_grosz,
         e.notatka_odwolania, e.reserve_claim_minutes
    INTO v_w
    FROM events e WHERE e.id = p_event;
  IF v_w.id IS NULL THEN RETURN; END IF;

  IF NOT v_krytyczny THEN
    -- Treść z dzwonka — jedno źródło zdania (np. „brakuje 2 (12/14)" dla
    -- organizatora, „kto zaprasza" dla zaproszenia). Wyzwalacz jest AFTER
    -- INSERT, więc wiersz `notifications` już istnieje w tej transakcji.
    SELECT n.body INTO v_tresc FROM notifications n
     WHERE n.user_id = p_user AND n.event_id = p_event AND n.type = p_powod
     ORDER BY n.created_at DESC LIMIT 1;
  END IF;

  IF p_powod = 'reserve_claim_offered' THEN
    SELECT to_char((p.claim_offered_at
             + (coalesce(v_w.reserve_claim_minutes, 180) || ' minutes')::interval)
             AT TIME ZONE 'Europe/Warsaw', 'DD.MM, godz. HH24:MI')
      INTO v_oferta_do
      FROM event_participants p
     WHERE p.event_id = p_event AND p.user_id = p_user AND p.claim_offered_at IS NOT NULL
     LIMIT 1;
  END IF;

  BEGIN
    INSERT INTO maile_wyslane (user_id, powod, event_id) VALUES (p_user, p_powod, p_event);
  EXCEPTION WHEN unique_violation THEN
    RETURN;   -- ten sam powód, ten sam mecz, ta sama doba
  END;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod',    p_powod,
      'email',    v_email,
      'imie',     v_imie,
      'event_id', v_w.id,
      'tytul',    coalesce(v_w.title, v_w.sport),
      'data',     to_char(v_w.event_date, 'DD.MM.YYYY'),
      'godzina',  to_char(v_w.event_time, 'HH24:MI'),
      'miejsce',  v_w.miejsce,
      'koszt_grosz', v_w.cost_grosz,
      -- Odbiorca ma KONTO, więc dostaje link do meczu i do ustawień, nie do
      -- wpisu gościa.
      'ma_konto', true,
      'notatka',  CASE WHEN p_powod = 'mecz_odwolany'
                    AND btrim(coalesce(v_w.notatka_odwolania, '')) <> ''
                  THEN v_w.notatka_odwolania ELSE NULL END,
      'organizator', (v_w.organizer_id = p_user),
      'tresc',       v_tresc,
      'oferta_do',   v_oferta_do
    )
  );
EXCEPTION WHEN OTHERS THEN
  -- Ta sama zasada co przy braku konfiguracji, ale dla awarii `pg_net`.
  RETURN;
END;
$$;

REVOKE EXECUTE ON FUNCTION wyslij_mail_do_konta(UUID, TEXT, UUID) FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- Wyzwalacz — cztery powody krytyczne z `140` bez zmian, cztery nowe WYŁĄCZNIE
-- gdy konto nie ma żadnej subskrypcji push. Martwa subskrypcja (`send-push`
-- kasuje ją po 404/410) sprawia, że pierwsze powiadomienie po jej śmierci nie
-- dojdzie żadnym kanałem — kolejne pójdzie już mailem. Akceptowalne.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wyslij_mail_po_powiadomieniu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.event_id IS NULL THEN RETURN NEW; END IF;

  IF NEW.type IN ('mecz_odwolany', 'zmiana_terminu', 'zmiana_warunkow_meczu', 'mecz_przywrocony') THEN
    PERFORM wyslij_mail_do_konta(NEW.user_id, NEW.type, NEW.event_id);
  ELSIF NEW.type IN ('przypomnienie_o_meczu', 'reserve_claim_offered', 'zaproszenie_na_mecz', 'po_meczu_do_domkniecia')
    AND NOT EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = NEW.user_id) THEN
    PERFORM wyslij_mail_do_konta(NEW.user_id, NEW.type, NEW.event_id);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wyslij_mail_po_powiadomieniu ON notifications;
CREATE TRIGGER trg_wyslij_mail_po_powiadomieniu
  AFTER INSERT ON notifications
  FOR EACH ROW EXECUTE FUNCTION wyslij_mail_po_powiadomieniu();

COMMENT ON FUNCTION wyslij_mail_do_konta(UUID, TEXT, UUID) IS
  'Poczta do uczestnika Z KONTEM. Cztery powody krytyczne z migracji 140 — zawsze. Cztery powody z migracji 169 (przypomnienie, oferta z rezerwy, zaproszenie, po meczu) — wyłącznie bez subskrypcji push, z bezpiecznikiem dziennym limit_dzienny. Respektuje profiles.mail_wylaczone. Cicho wychodzi bez konfiguracji poczty.';


-- ─────────────────────────────────────────────────────────────────────────
-- 170_gosc_karta_sportowa.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 170: gość bez konta deklaruje kartę sportową tak samo jak gracz z kontem.
--
-- DLACZEGO. Mecz akceptujący Multisport pokazywał „Mam kartę sportową" w oknie
-- zapisu dla zalogowanego, a w oknie „Dołącz do meczu bez logowania" nie miał
-- tego pola wcale — gość płacił (i widział) pełną cenę, mimo że organizator
-- świadomie przyjmuje kartę. Zgłoszone wprost z produkcji.
--
-- Funkcja przyjmowała już `p_karta_sportowa` (od `082`), ale NIE przyjmowała
-- dostawcy karty — `dolacz_do_meczu()` (`078`/`141`) ma `p_dostawca_karty`
-- i zapisuje `sports_card_provider`. Przy meczu akceptującym dwie karty
-- organizator nie wiedziałby, którą gość ma. Dokładamy ten sam parametr,
-- zapisywany tą samą regułą (dostawca tylko przy zaznaczonej karcie).
--
-- SYGNATURA SIĘ ZMIENIA (6 → 7 argumentów), więc DROP starej + CREATE nowej.
-- Samo `CREATE OR REPLACE` z dodatkowym argumentem zostawiłoby DWIE przeciążone
-- funkcje, a PostgREST przy wywołaniu z sześcioma nazwanymi argumentami nie
-- umiałby wybrać między nimi. Nowy argument ma DEFAULT, więc wywołania
-- z mniejszą liczbą argumentów (stary frontend, `supabase/test/*.sql`) działają
-- bez zmian. Kształt wyniku bez zmian.
--
-- Ciało przepisane z `141` znak w znak; jedyna zmiana to `p_dostawca_karty`
-- i kolumna `sports_card_provider` w INSERT.
--
-- Idempotentna: drugie uruchomienie usuwa (nieistniejącą już) starą sygnaturę
-- i zastępuje nową.

DROP FUNCTION IF EXISTS dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false,
  p_dostawca_karty TEXT DEFAULT NULL
)
RETURNS TABLE (claim_token UUID, event_id UUID, already_joined BOOLEAN, has_account BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_pending boolean;
  v_wymaga_akceptacji boolean;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
  v_istniejacy_token uuid;
  v_ma_wpis boolean;
  v_ma_konto boolean;
BEGIN
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;

  SELECT require_approval INTO v_wymaga_akceptacji FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(v_email_clean)
  ) INTO v_ma_konto;

  SELECT ep.claim_token, true
    INTO v_istniejacy_token, v_ma_wpis
    FROM event_participants ep
   WHERE ep.event_id = p_event_id
     AND ep.guest_email IS NOT NULL
     AND lower(ep.guest_email) = lower(v_email_clean)
   ORDER BY (ep.claim_token IS NULL) DESC, ep.created_at
   LIMIT 1;

  IF v_ma_wpis THEN
    IF v_istniejacy_token IS NULL THEN
      RETURN QUERY SELECT NULL::uuid, p_event_id, true, v_ma_konto;
      RETURN;
    END IF;
    RETURN QUERY SELECT v_istniejacy_token, p_event_id, true, v_ma_konto;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN event_participants ep ON ep.user_id = u.id AND ep.event_id = p_event_id
     WHERE lower(u.email) = lower(v_email_clean)
  ) THEN
    RETURN QUERY SELECT NULL::uuid, p_event_id, true, true;
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM events
              WHERE id = p_event_id AND coalesce(zapisy_zamkniete, false)) THEN
    RAISE EXCEPTION 'Zapisy na ten mecz są zamknięte';
  END IF;

  PERFORM sync_reserve_claim(p_event_id);

  v_pending := coalesce(v_wymaga_akceptacji, false);
  v_rezerwa := CASE WHEN v_pending THEN false
                    ELSE czy_na_rezerwe(p_event_id, p_bramkarz) END;

  RETURN QUERY INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    sports_card_provider,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    CASE WHEN p_karta_sportowa THEN p_dostawca_karty ELSE NULL END,
    v_pending
  )
  RETURNING event_participants.claim_token, p_event_id, false, v_ma_konto;
END;
$$;

GRANT EXECUTE ON FUNCTION dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT)
  TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 171_turniej_dolaczenie_i_wolne_losy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 171_turniej_dolaczenie_i_wolne_losy.sql — dwa błędy znalezione przy turnieju
-- pokazowym (Luboń, 2026-11-08). Plan: docs/turnieje-poprawki-lubon.md, P0-1
-- i P0-2.
-- ----------------------------------------------------------------------------
-- 1. `dolacz_do_druzyny_kodem()` (145) NIE DZIAŁAŁA NIGDY. Zwraca
--    `RETURNS TABLE (druzyna_id, turniej_id, zostal_kapitanem, zawodnik_id)`,
--    a w PL/pgSQL kolumny wyniku są zmiennymi. Trzy niekwalifikowane
--    `WHERE druzyna_id = …` na `turniej_zawodnicy` kończyły się więc błędem
--    `column reference "druzyna_id" is ambiguous` — na KAŻDEJ drodze, także
--    przy „Zostań kapitanem" (po przejęciu funkcja idzie dalej do dopisania
--    wiersza i cała transakcja się wycofuje). Gracz widział ten komunikat
--    wprost na `/t/[kod]`. Poprawka: aliasy tabel wszędzie, gdzie nazwa
--    kolumny pokrywa się z kolumną wyniku. Treść funkcji poza tym bez zmian.
--
-- 2. WOLNY LOS BLOKOWAŁ TERMINARZ NA ZAWSZE. Generator drabinki zapisuje wolny
--    los jako mecz `walkower` z jedną drużyną (146), a `zapisz_terminarz()`
--    odmawiała nadpisania, gdy jakikolwiek mecz ma status inny niż
--    `zaplanowany`. Przy liczbie drużyn innej niż potęga dwójki pierwsza
--    wygenerowana drabinka była ostateczna, zanim ktokolwiek zagrał: nie dało
--    się dopisać drużyny ani zmienić godzin. Poprawka: `czy_wolny_los()` jako
--    jedna definicja dla bazy, ta sama co `czyWolnyLos()` we froncie.
--
-- Same `CREATE OR REPLACE` — migracja dokłada, nic nie kasuje, daje się
-- puścić drugi raz.
-- ============================================================================

-- ── 1. Wolny los — jedna definicja ──────────────────────────────────────────

-- Walkower z DOKŁADNIE jedną drużyną, bez meczu-źródła po żadnej stronie.
-- Bez warunku na źródła łapałby też prawdziwy walkower wpisany z konsoli
-- (`walkower_meczu`, 155) w meczu drugiej rundy, którego druga strona czeka
-- jeszcze na zwycięzcę — a to jest mecz, który realnie się rozstrzygnął.
CREATE OR REPLACE FUNCTION czy_wolny_los(m turniej_mecze)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT m.status = 'walkower'
     AND (m.druzyna_a_id IS NULL) <> (m.druzyna_b_id IS NULL)
     AND m.zrodlo_a_mecz_id IS NULL
     AND m.zrodlo_b_mecz_id IS NULL
$$;

GRANT EXECUTE ON FUNCTION czy_wolny_los(turniej_mecze) TO anon, authenticated;

-- ── 2. Terminarz z samymi wolnymi losami da się ułożyć od nowa ──────────────

CREATE OR REPLACE FUNCTION zapisz_terminarz(p_turniej uuid, p_mecze jsonb)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_niedokonczone int;
  v_wstawiono int;
BEGIN
  IF NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Brak uprawnień do edycji terminarza tego turnieju.';
  END IF;

  -- Terminarz można wygenerować od nowa TYLKO, gdy żaden mecz jeszcze się nie
  -- zaczął — inaczej „Wygeneruj ponownie" skasowałoby rozegrane wyniki.
  -- Wolny los NIE jest rozegranym meczem (171): to `walkower` z jedną drużyną
  -- i bez źródła po pustej stronie, wstawiany przez sam generator. Ta sama
  -- definicja co `czyWolnyLos()` w `lib/turniejWynik.ts`.
  SELECT count(*) INTO v_niedokonczone FROM turniej_mecze m
   WHERE m.turniej_id = p_turniej AND m.status <> 'zaplanowany'
     AND NOT czy_wolny_los(m);
  IF v_niedokonczone > 0 THEN
    RAISE EXCEPTION 'Terminarz ma % nie w pełni zaplanowanych meczów — nie można go nadpisać.', v_niedokonczone;
  END IF;

  DELETE FROM turniej_mecze WHERE turniej_id = p_turniej;

  INSERT INTO turniej_mecze (
    id, turniej_id, numer, faza, grupa_id, kolejka, pozycja_w_drabince,
    druzyna_a_id, druzyna_b_id, zrodlo_a_mecz_id, zrodlo_b_mecz_id,
    zrodlo_a_typ, zrodlo_b_typ, arena_id, zaplanowany_at, status,
    zwyciezca_id, walkower_dla
  )
  SELECT
    (m->>'id')::uuid, p_turniej, (m->>'numer')::int, m->>'faza',
    NULLIF(m->>'grupaId','')::uuid, (m->>'kolejka')::int, (m->>'pozycjaWDrabince')::int,
    NULLIF(m->>'druzynaAId','')::uuid, NULLIF(m->>'druzynaBId','')::uuid,
    NULLIF(m->>'zrodloAMeczId','')::uuid, NULLIF(m->>'zrodloBMeczId','')::uuid,
    NULLIF(m->>'zrodloATyp',''), NULLIF(m->>'zrodloBTyp',''),
    NULLIF(m->>'arenaId','')::uuid, (m->>'zaplanowanyAt')::timestamptz,
    coalesce(NULLIF(m->>'status',''), 'zaplanowany'),
    NULLIF(m->>'zwyciezcaId','')::uuid, NULLIF(m->>'walkowerDla','')::uuid
  FROM jsonb_array_elements(p_mecze) AS m;
  GET DIAGNOSTICS v_wstawiono = ROW_COUNT;

  -- Wolne losy w pierwszej rundzie wchodzą od razu jako `walkower` — wołamy
  -- propagację wprost (nie przez UPDATE-wyzwalacz: między świeżym INSERT-em
  -- a jakimkolwiek „dotknięciem" nie ma żadnej RÓŻNICY, więc wyzwalacz nigdy
  -- by się nie odpalił z realną pracą), żeby drugi poziom drabinki od razu
  -- poznał swoją drużynę.
  PERFORM propaguj_zwyciezce_dla(id) FROM turniej_mecze
   WHERE turniej_id = p_turniej AND status <> 'zaplanowany';

  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  SELECT DISTINCT z.user_id, 'turniej_terminarz_gotowy', 'Terminarz gotowy',
         'Sprawdź, kiedy gracie — ' || t.nazwa, p_turniej
    FROM turniej_zawodnicy z
    JOIN turnieje t ON t.id = p_turniej
   WHERE z.turniej_id = p_turniej AND z.user_id IS NOT NULL;

  RETURN v_wstawiono;
END $$;

GRANT EXECUTE ON FUNCTION zapisz_terminarz(uuid, jsonb) TO authenticated;


-- ── 3. Dołączenie do drużyny z linku — kwalifikowane kolumny ────────────────

-- Każde odwołanie do `turniej_zawodnicy`/`turniej_druzyny`/`turnieje` idzie
-- przez alias tabeli. Kolumny wyniku (`druzyna_id`, `turniej_id`,
-- `zawodnik_id`) są w ciele funkcji zmiennymi i bez aliasu wygrywają z nimi
-- w niejednoznaczności — patrz nagłówek. Test: `supabase/test/rls.sql`,
-- sekcja „dołączenie do drużyny z linku, wszystkie trzy drogi".
CREATE OR REPLACE FUNCTION dolacz_do_druzyny_kodem(
  p_kod          text,
  p_jako_kapitan boolean DEFAULT false,
  p_zawodnik_id  uuid    DEFAULT NULL,
  p_imie         text    DEFAULT NULL
)
RETURNS TABLE (druzyna_id uuid, turniej_id uuid,
               zostal_kapitanem boolean, zawodnik_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_druzyna  turniej_druzyny%ROWTYPE;
  v_turniej  turnieje%ROWTYPE;
  v_ile      int;
  v_kapitan  boolean := false;
  v_zawodnik uuid;
  v_imie     text;
  v_inna     text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby dołączyć do drużyny.';
  END IF;

  SELECT * INTO v_druzyna FROM turniej_druzyny d
   WHERE upper(d.kod_dolaczenia) = upper(trim(p_kod));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono drużyny o tym kodzie.';
  END IF;

  SELECT * INTO v_turniej FROM turnieje t WHERE t.id = v_druzyna.turniej_id;
  IF v_turniej.status IN ('zakonczony','odwolany') THEN
    RAISE EXCEPTION 'Ten turniej jest już zamknięty.';
  END IF;
  IF v_druzyna.status IN ('odrzucona','wycofana') THEN
    RAISE EXCEPTION 'Ta drużyna nie bierze udziału w turnieju.';
  END IF;

  -- 1. Kapitanat — pierwszy, kto otworzy link drużyny bez kapitana.
  --    Świadomy kompromis, ten sam co przy kodzie dołączenia do ekipy (094):
  --    kto ma link, ten wchodzi. Organizator dostaje powiadomienie i może
  --    kapitana zmienić, a kod — odświeżyć.
  IF p_jako_kapitan THEN
    IF v_druzyna.kapitan_id IS NOT NULL THEN
      RAISE EXCEPTION 'Ta drużyna ma już kapitana.';
    END IF;
    UPDATE turniej_druzyny d SET kapitan_id = auth.uid() WHERE d.id = v_druzyna.id;
    v_kapitan := true;

    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (v_turniej.organizator_id, 'turniej_kapitan_przejal',
            'Drużyna ma kapitana',
            v_druzyna.nazwa || ' — ktoś przejął zarządzanie drużyną.',
            v_turniej.id);
  END IF;

  -- 2. Ta sama osoba nie gra w dwóch drużynach tego samego turnieju.
  SELECT d.nazwa INTO v_inna
    FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
   WHERE z.turniej_id = v_turniej.id AND z.user_id = auth.uid();
  IF v_inna IS NOT NULL THEN
    IF v_inna = v_druzyna.nazwa THEN
      SELECT z.id INTO v_zawodnik FROM turniej_zawodnicy z
       WHERE z.druzyna_id = v_druzyna.id AND z.user_id = auth.uid();
      RETURN QUERY SELECT v_druzyna.id, v_turniej.id, v_kapitan, v_zawodnik;
      RETURN;
    END IF;
    RAISE EXCEPTION 'Grasz już w tym turnieju w drużynie %.', v_inna;
  END IF;

  -- 3a. „To ja" — wolny wiersz składu wpisany wcześniej przez kapitana.
  IF p_zawodnik_id IS NOT NULL THEN
    UPDATE turniej_zawodnicy z SET user_id = auth.uid()
     WHERE z.id = p_zawodnik_id AND z.druzyna_id = v_druzyna.id AND z.user_id IS NULL
     RETURNING z.id INTO v_zawodnik;
    IF v_zawodnik IS NULL THEN
      RAISE EXCEPTION 'To miejsce w składzie jest już zajęte.';
    END IF;
  ELSE
  -- 3b. Nowy wiersz — imię z parametru albo z profilu.
    SELECT count(*) INTO v_ile FROM turniej_zawodnicy z WHERE z.druzyna_id = v_druzyna.id;
    IF v_ile >= v_turniej.max_zawodnikow THEN
      RAISE EXCEPTION 'Skład jest pełny (% osób).', v_turniej.max_zawodnikow;
    END IF;

    v_imie := NULLIF(trim(coalesce(p_imie, '')), '');
    IF v_imie IS NULL THEN
      SELECT coalesce(NULLIF(trim(p.display_name), ''), 'Zawodnik')
        INTO v_imie FROM profiles p WHERE p.id = auth.uid();
    END IF;

    INSERT INTO turniej_zawodnicy AS z (druzyna_id, turniej_id, user_id, imie, kapitan)
    VALUES (v_druzyna.id, v_turniej.id, auth.uid(), v_imie, v_kapitan)
    RETURNING z.id INTO v_zawodnik;
  END IF;

  RETURN QUERY SELECT v_druzyna.id, v_turniej.id, v_kapitan, v_zawodnik;
END $$;

GRANT EXECUTE ON FUNCTION dolacz_do_druzyny_kodem(text, boolean, uuid, text)
  TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 172_turniej_kapitana_wskazuje_organizator.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 172_turniej_kapitana_wskazuje_organizator.sql — link do drużyny tylko
-- dołącza, kapitana wskazuje organizator.
-- ----------------------------------------------------------------------------
-- DLACZEGO. `dolacz_do_druzyny_kodem()` (145, 171) oddawała kapitanat
-- PIERWSZEJ osobie, która otworzyła link drużyny bez kapitana. Przy drużynach
-- dodanych ręcznie przez organizatora (turniej pokazowy w Luboniu,
-- 2026-11-08) kapitanem zostawał więc ktokolwiek, komu link przesłano dalej.
-- Decyzja właściciela: link wyłącznie dołącza („to ja" albo nowy zawodnik),
-- a kapitana wskazuje organizator. Drużyna zgłoszona przez `/zglos` dalej ma
-- kapitana od razu: to osoba, która ją zgłosiła (bez zmian).
--
-- `ustaw_kapitana_druzyny()` robi to w jednym miejscu: kolumna
-- `turniej_druzyny.kapitan_id` i flaga `turniej_zawodnicy.kapitan` muszą się
-- zgadzać, a zwykły UPDATE kapitana nie przejdzie przez politykę
-- „Druzyne edytuje kapitan" (WITH CHECK `kapitan_id = auth.uid()`). Wołać może
-- zarządzający drużynami ALBO obecny kapitan (przekazanie kapitanatu).
--
-- Same `CREATE OR REPLACE`, idempotentna, bez DROP/DELETE: jedzie automatem.
-- ============================================================================

-- ── 1. Dołączenie z linku bez kapitanatu ────────────────────────────────────

CREATE OR REPLACE FUNCTION dolacz_do_druzyny_kodem(
  p_kod          text,
  p_jako_kapitan boolean DEFAULT false,
  p_zawodnik_id  uuid    DEFAULT NULL,
  p_imie         text    DEFAULT NULL
)
RETURNS TABLE (druzyna_id uuid, turniej_id uuid,
               zostal_kapitanem boolean, zawodnik_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_druzyna  turniej_druzyny%ROWTYPE;
  v_turniej  turnieje%ROWTYPE;
  v_ile      int;
  v_kapitan  boolean := false;  -- zawsze false od 172
  v_zawodnik uuid;
  v_imie     text;
  v_inna     text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby dołączyć do drużyny.';
  END IF;

  SELECT * INTO v_druzyna FROM turniej_druzyny d
   WHERE upper(d.kod_dolaczenia) = upper(trim(p_kod));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono drużyny o tym kodzie.';
  END IF;

  SELECT * INTO v_turniej FROM turnieje t WHERE t.id = v_druzyna.turniej_id;
  IF v_turniej.status IN ('zakonczony','odwolany') THEN
    RAISE EXCEPTION 'Ten turniej jest już zamknięty.';
  END IF;
  IF v_druzyna.status IN ('odrzucona','wycofana') THEN
    RAISE EXCEPTION 'Ta drużyna nie bierze udziału w turnieju.';
  END IF;

  -- 1. Link NIE nadaje kapitanatu (172). Do 2026-11-08 pierwsza osoba, która
  --    otworzyła link drużyny bez kapitana, mogła nim zostać jednym kliknięciem,
  --    czyli kapitanem drużyny wpisanej przez organizatora zostawał przypadkowy
  --    kolega, któremu link przesłano dalej. Kapitana wskazuje teraz
  --    organizator (`ustaw_kapitana_druzyny`). Parametr zostaje w sygnaturze,
  --    żeby stary klient dostał zrozumiały komunikat, a nie błąd PostgREST.
  IF p_jako_kapitan THEN
    RAISE EXCEPTION 'Kapitana drużyny wskazuje organizator turnieju. Dołącz jako zawodnik.';
  END IF;

  -- 2. Ta sama osoba nie gra w dwóch drużynach tego samego turnieju.
  SELECT d.nazwa INTO v_inna
    FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
   WHERE z.turniej_id = v_turniej.id AND z.user_id = auth.uid();
  IF v_inna IS NOT NULL THEN
    IF v_inna = v_druzyna.nazwa THEN
      SELECT z.id INTO v_zawodnik FROM turniej_zawodnicy z
       WHERE z.druzyna_id = v_druzyna.id AND z.user_id = auth.uid();
      RETURN QUERY SELECT v_druzyna.id, v_turniej.id, v_kapitan, v_zawodnik;
      RETURN;
    END IF;
    RAISE EXCEPTION 'Grasz już w tym turnieju w drużynie %.', v_inna;
  END IF;

  -- 3a. „To ja" — wolny wiersz składu wpisany wcześniej przez kapitana.
  IF p_zawodnik_id IS NOT NULL THEN
    UPDATE turniej_zawodnicy z SET user_id = auth.uid()
     WHERE z.id = p_zawodnik_id AND z.druzyna_id = v_druzyna.id AND z.user_id IS NULL
     RETURNING z.id INTO v_zawodnik;
    IF v_zawodnik IS NULL THEN
      RAISE EXCEPTION 'To miejsce w składzie jest już zajęte.';
    END IF;
  ELSE
  -- 3b. Nowy wiersz — imię z parametru albo z profilu.
    SELECT count(*) INTO v_ile FROM turniej_zawodnicy z WHERE z.druzyna_id = v_druzyna.id;
    IF v_ile >= v_turniej.max_zawodnikow THEN
      RAISE EXCEPTION 'Skład jest pełny (% osób).', v_turniej.max_zawodnikow;
    END IF;

    v_imie := NULLIF(trim(coalesce(p_imie, '')), '');
    IF v_imie IS NULL THEN
      SELECT coalesce(NULLIF(trim(p.display_name), ''), 'Zawodnik')
        INTO v_imie FROM profiles p WHERE p.id = auth.uid();
    END IF;

    INSERT INTO turniej_zawodnicy AS z (druzyna_id, turniej_id, user_id, imie, kapitan)
    VALUES (v_druzyna.id, v_turniej.id, auth.uid(), v_imie, v_kapitan)
    RETURNING z.id INTO v_zawodnik;
  END IF;

  RETURN QUERY SELECT v_druzyna.id, v_turniej.id, v_kapitan, v_zawodnik;
END $$;

GRANT EXECUTE ON FUNCTION dolacz_do_druzyny_kodem(text, boolean, uuid, text)
  TO authenticated;


-- ── 2. Organizator wskazuje kapitana ────────────────────────────────────────

CREATE OR REPLACE FUNCTION ustaw_kapitana_druzyny(p_druzyna uuid, p_zawodnik uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_druzyna turniej_druzyny%ROWTYPE;
  v_user    uuid;
BEGIN
  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = p_druzyna;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono drużyny.';
  END IF;
  -- `IS DISTINCT FROM`, nie `<>`/`=`: przy drużynie BEZ kapitana
  -- (`kapitan_id IS NULL`) porównanie dawało NULL, `NOT (false OR NULL)` to
  -- NULL, a IF traktuje NULL jak fałsz, więc warunek przepuszczał KAŻDEGO.
  -- Złapane asercją w `supabase/test/rls.sql` przed pierwszym commitem.
  IF NOT czy_zarzadza_druzynami(v_druzyna.turniej_id)
     AND v_druzyna.kapitan_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Kapitana wskazuje organizator turnieju albo obecny kapitan.';
  END IF;

  SELECT z.user_id INTO v_user FROM turniej_zawodnicy z
   WHERE z.id = p_zawodnik AND z.druzyna_id = p_druzyna;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tej osoby nie ma w składzie drużyny.';
  END IF;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Kapitanem może zostać tylko zawodnik z kontem w Bojo. Wyślij mu link do drużyny.';
  END IF;

  UPDATE turniej_zawodnicy z SET kapitan = (z.id = p_zawodnik)
   WHERE z.druzyna_id = p_druzyna AND z.kapitan IS DISTINCT FROM (z.id = p_zawodnik);
  UPDATE turniej_druzyny d SET kapitan_id = v_user WHERE d.id = p_druzyna;
END $$;

GRANT EXECUTE ON FUNCTION ustaw_kapitana_druzyny(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 173_turniej_proba_organizatora.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 173_turniej_proba_organizatora.sql — „Przetestuj" obok „Rozpocznij turniej".
-- ----------------------------------------------------------------------------
-- DLACZEGO. Widok dnia turnieju (pulpit „Turniej trwa", wpisywanie wyników,
-- drabinka rosnąca po każdym meczu) organizator widział dopiero w dniu
-- turnieju, po kliknięciu „Rozpocznij". Decyzja właściciela z 2026-11-08:
-- ma móc przećwiczyć to wcześniej, na kopii, bez skutków dla prawdziwego
-- turnieju i bez powiadomień do graczy.
--
-- `utworz_probe_turnieju()` kopiuje turniej RAZEM Z TERMINARZEM:
--   • status `trwa`, widoczność `na_link` (nie ma go na liście turniejów),
--   • te same boiska, grupy i drużyny (nazwy), składy jako IMIONA BEZ KONT —
--     wyzwalacze 146/155 powiadamiają wyłącznie zawodników z kontem, więc
--     wpisany w próbie wynik nie budzi nikogo z prawdziwego turnieju,
--   • drużyny `dodana_recznie = true` — wyzwalacz zgłoszeń (145) wtedy milczy,
--   • ten sam terminarz z przemapowanymi identyfikatorami (źródła drabinki,
--     wolne losy, grupy, boiska).
-- Opis kopii zaczyna się od `[TURNIEJ-TEST]`: ten sam marker co
-- `supabase/zadania/kopia-turnieju-do-testow.sql`, więc sprząta ją też
-- `supabase/wyczysc-testowe.sql`. Poprzednia próba tego samego turnieju tego
-- samego organizatora jest kasowana, zanim powstanie nowa.
--
-- Same `CREATE OR REPLACE`, idempotentna; DELETE stoi wyłącznie w ciele
-- funkcji, więc skaner ryzyka puszcza migrację automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION utworz_probe_turnieju(p_turniej uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  src      turnieje%ROWTYPE;
  v_id     uuid;
  v_nazwa  text;
  m_areny  jsonb;
  m_grupy  jsonb;
  m_druzyn jsonb;
  m_meczow jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Próbę może zrobić tylko organizator tego turnieju.';
  END IF;

  SELECT * INTO src FROM turnieje t WHERE t.id = p_turniej;
  IF coalesce(src.opis, '') LIKE '[TURNIEJ-TEST]%' THEN
    RAISE EXCEPTION 'To już jest turniej próbny.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM turniej_mecze m WHERE m.turniej_id = p_turniej) THEN
    RAISE EXCEPTION 'Najpierw wygeneruj terminarz, wtedy będzie co przetestować.';
  END IF;

  v_nazwa := left('Próba: ' || src.nazwa, 80);
  DELETE FROM turnieje t
   WHERE t.organizator_id = auth.uid() AND t.nazwa = v_nazwa
     AND coalesce(t.opis, '') LIKE '[TURNIEJ-TEST]%';

  INSERT INTO turnieje (
    organizator_id, nazwa, sport, format, status, widocznosc,
    field_id, miejsce_nazwa, miejsce_adres, lat, lng, miasto,
    data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, czas_meczu_min, przerwa_min,
    punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, opis, wymaga_akceptacji, okladka_url
  ) VALUES (
    auth.uid(), v_nazwa, src.sport, src.format, 'trwa', 'na_link',
    src.field_id, src.miejsce_nazwa, src.miejsce_adres, src.lat, src.lng, src.miasto,
    src.data_startu, src.godzina_startu,
    src.max_druzyn, src.min_zawodnikow, src.max_zawodnikow, src.graczy_w_polu,
    src.liczba_grup, src.awansuje_z_grupy, src.mecz_o_3_miejsce, src.czas_meczu_min, src.przerwa_min,
    src.punkty_za_wygrana, src.punkty_za_remis, src.karne_przy_remisie,
    0,
    '[TURNIEJ-TEST] Próba turnieju „' || src.nazwa || '”. Wyniki wpisane tutaj nie trafiają '
      || 'do prawdziwego turnieju, a zawodnicy nie dostają powiadomień.',
    false, src.okladka_url
  ) RETURNING id INTO v_id;

  -- Boiska: wyzwalacz `utworz_domyslna_arene()` (146) założył już „Boisko 1",
  -- więc zastępujemy je kopią boisk oryginału.
  DELETE FROM turniej_areny a WHERE a.turniej_id = v_id;
  SELECT coalesce(jsonb_object_agg(a.id::text, gen_random_uuid()), '{}') INTO m_areny
    FROM turniej_areny a WHERE a.turniej_id = p_turniej;
  INSERT INTO turniej_areny (id, turniej_id, nazwa, kolejnosc)
  SELECT (m_areny->>a.id::text)::uuid, v_id, a.nazwa, a.kolejnosc
    FROM turniej_areny a WHERE a.turniej_id = p_turniej;

  SELECT coalesce(jsonb_object_agg(g.id::text, gen_random_uuid()), '{}') INTO m_grupy
    FROM turniej_grupy g WHERE g.turniej_id = p_turniej;
  INSERT INTO turniej_grupy (id, turniej_id, nazwa)
  SELECT (m_grupy->>g.id::text)::uuid, v_id, g.nazwa
    FROM turniej_grupy g WHERE g.turniej_id = p_turniej;

  -- Drużyny przyjęte i każda, która stoi w terminarzu (na wszelki wypadek,
  -- gdyby organizator zmienił status już po wygenerowaniu meczów).
  SELECT coalesce(jsonb_object_agg(d.id::text, gen_random_uuid()), '{}') INTO m_druzyn
    FROM turniej_druzyny d
   WHERE d.turniej_id = p_turniej
     AND (d.status = 'przyjeta' OR EXISTS (
       SELECT 1 FROM turniej_mecze m
        WHERE m.turniej_id = p_turniej AND d.id IN (m.druzyna_a_id, m.druzyna_b_id)));
  INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, grupa_id, dodana_recznie, regulamin_zaakceptowany_at)
  SELECT (m_druzyn->>d.id::text)::uuid, v_id, d.nazwa, 'przyjeta',
         (m_grupy->>d.grupa_id::text)::uuid, true, now()
    FROM turniej_druzyny d
   WHERE m_druzyn ? d.id::text;

  -- Składy jako imiona bez kont; drużyna bez nikogo w składzie dostaje dwóch
  -- zawodników zastępczych, żeby w próbie dało się przypisać strzelca.
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie, numer)
  SELECT (m_druzyn->>z.druzyna_id::text)::uuid, v_id, z.imie, z.numer
    FROM turniej_zawodnicy z
   WHERE m_druzyn ? z.druzyna_id::text;
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie, numer)
  SELECT (m_druzyn->>d.id::text)::uuid, v_id, 'Zawodnik ' || n, n
    FROM turniej_druzyny d CROSS JOIN generate_series(1, 2) n
   WHERE m_druzyn ? d.id::text
     AND NOT EXISTS (SELECT 1 FROM turniej_zawodnicy z WHERE z.druzyna_id = d.id);

  -- Terminarz z przemapowanymi odwołaniami. Jeden INSERT: odwołania
  -- `zrodlo_*_mecz_id` do meczów z tej samej partii są poprawne, bo klucze
  -- obce sprawdzają się na końcu polecenia (ten sam wzorzec co
  -- `zapisz_terminarz()`, 146).
  SELECT coalesce(jsonb_object_agg(m.id::text, gen_random_uuid()), '{}') INTO m_meczow
    FROM turniej_mecze m WHERE m.turniej_id = p_turniej;
  INSERT INTO turniej_mecze (
    id, turniej_id, numer, faza, grupa_id, kolejka, pozycja_w_drabince,
    druzyna_a_id, druzyna_b_id, zrodlo_a_mecz_id, zrodlo_b_mecz_id,
    zrodlo_a_typ, zrodlo_b_typ, arena_id, zaplanowany_at, status,
    zwyciezca_id, walkower_dla
  )
  SELECT (m_meczow->>m.id::text)::uuid, v_id, m.numer, m.faza,
         (m_grupy->>m.grupa_id::text)::uuid, m.kolejka, m.pozycja_w_drabince,
         (m_druzyn->>m.druzyna_a_id::text)::uuid, (m_druzyn->>m.druzyna_b_id::text)::uuid,
         (m_meczow->>m.zrodlo_a_mecz_id::text)::uuid, (m_meczow->>m.zrodlo_b_mecz_id::text)::uuid,
         m.zrodlo_a_typ, m.zrodlo_b_typ,
         (m_areny->>m.arena_id::text)::uuid, m.zaplanowany_at,
         -- Próba zaczyna od zera: rozegrane w oryginale wracają do planu,
         -- wolne losy zostają walkowerem (drużyna i tak awansuje bez gry).
         CASE WHEN czy_wolny_los(m) THEN 'walkower' ELSE 'zaplanowany' END,
         CASE WHEN czy_wolny_los(m) THEN (m_druzyn->>m.zwyciezca_id::text)::uuid END,
         CASE WHEN czy_wolny_los(m) THEN (m_druzyn->>m.walkower_dla::text)::uuid END
    FROM turniej_mecze m WHERE m.turniej_id = p_turniej;

  -- Mecze kolejnych rund w kopii nie znają jeszcze nikogo poza wolnymi
  -- losami: drużyny z rozegranych w oryginale meczów zostały przeniesione
  -- razem z ich wynikami, więc czyścimy je tam, gdzie jest źródło.
  UPDATE turniej_mecze m SET
    druzyna_a_id = CASE WHEN m.zrodlo_a_mecz_id IS NOT NULL THEN NULL ELSE m.druzyna_a_id END,
    druzyna_b_id = CASE WHEN m.zrodlo_b_mecz_id IS NOT NULL THEN NULL ELSE m.druzyna_b_id END
   WHERE m.turniej_id = v_id AND (m.zrodlo_a_mecz_id IS NOT NULL OR m.zrodlo_b_mecz_id IS NOT NULL);
  PERFORM propaguj_zwyciezce_dla(m.id) FROM turniej_mecze m
   WHERE m.turniej_id = v_id AND m.status = 'walkower';

  RETURN v_id;
END $$;

GRANT EXECUTE ON FUNCTION utworz_probe_turnieju(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 174_turniej_godzina_w_czasie_polskim.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 174_turniej_godzina_w_czasie_polskim.sql — powiadomienie „Wasz mecz jest
-- następny" podaje godzinę w czasie POLSKIM.
-- ----------------------------------------------------------------------------
-- DLACZEGO. `turniej_mecze.zaplanowany_at` to `timestamptz`, a sesja bazy
-- Supabase stoi na UTC. `to_char(zaplanowany_at, 'HH24:MI')` dawało więc
-- godzinę UTC: zawodnik meczu o 10:20 w Luboniu dostałby „Boisko 1, ok. 09:20"
-- (latem dwie godziny za wcześnie). Ten sam błąd był we froncie: karty meczów
-- wycinały godzinę z zapisu UTC (`slice(11, 16)`), stąd „start 10:00, pierwszy
-- mecz 09:00" na turnieju pokazowym (audyty 6 i 7, 2026-11-11). Front
-- naprawiony w tym samym PR (`chwilaWPolsce()` w `lib/czasPolski.ts`).
--
-- Przy okazji warunek „tylko gdy następny mecz jest DZIŚ" porównuje daty
-- w Polsce, nie w UTC: mecz o 00:30 w nocy był dla bazy „wczoraj".
--
-- Ciało funkcji przepisane z `155` bez innych zmian. Samo `CREATE OR REPLACE`,
-- idempotentna, bezpieczna dla skanera ryzyka (jedzie automatem).
-- ============================================================================

CREATE OR REPLACE FUNCTION powiadom_o_nastepnym_meczu()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_turniej  turnieje%ROWTYPE;
  v_nastepny turniej_mecze%ROWTYPE;
  v_arena    text;
  v_kiedy    text;
  v_rywal_a  text;
  v_rywal_b  text;
BEGIN
  -- Tylko realne przejście do stanu rozstrzygniętego. Powtórny zapis tego
  -- samego statusu (poprawka wyniku, dopisanie MVP) nie budzi nikogo.
  IF NEW.status NOT IN ('zakonczony','walkower') OR OLD.status = NEW.status THEN
    RETURN NEW;
  END IF;
  IF NEW.arena_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_turniej FROM turnieje WHERE id = NEW.turniej_id;
  IF v_turniej.status <> 'trwa' THEN
    RETURN NEW;
  END IF;

  -- Następny w kolejce NA TEJ ARENIE. Kolejność jak na terminarzu: najpierw
  -- godzina, a gdy jej nie ma (mecz drabinki bez przypisanego slotu) — numer.
  SELECT * INTO v_nastepny
    FROM turniej_mecze m
   WHERE m.arena_id = NEW.arena_id
     AND m.id <> NEW.id
     AND m.status = 'zaplanowany'
   ORDER BY m.zaplanowany_at NULLS LAST, m.numer
   LIMIT 1;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  -- Turniej weekendowy: nie budzimy w sobotę drużyny grającej w niedzielę.
  IF v_nastepny.zaplanowany_at IS NOT NULL
     AND (v_nastepny.zaplanowany_at AT TIME ZONE 'Europe/Warsaw')::date
         <> (now() AT TIME ZONE 'Europe/Warsaw')::date THEN
    RETURN NEW;
  END IF;

  SELECT nazwa INTO v_arena FROM turniej_areny WHERE id = NEW.arena_id;
  v_kiedy := CASE
    WHEN v_nastepny.zaplanowany_at IS NULL THEN 'zaraz'
    ELSE 'ok. ' || to_char(v_nastepny.zaplanowany_at AT TIME ZONE 'Europe/Warsaw', 'HH24:MI')
  END;

  SELECT nazwa INTO v_rywal_a FROM turniej_druzyny WHERE id = v_nastepny.druzyna_a_id;
  SELECT nazwa INTO v_rywal_b FROM turniej_druzyny WHERE id = v_nastepny.druzyna_b_id;

  -- Każdy zawodnik z kontem w którejkolwiek z dwóch drużyn. `DISTINCT`, bo
  -- teoretycznie ta sama osoba mogłaby mieć dwa wpisy — indeks tego pilnuje,
  -- ale powiadomienie nie jest miejscem, w którym warto na to liczyć.
  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  SELECT DISTINCT z.user_id,
         'turniej_nastepny_mecz',
         'Wasz mecz jest następny',
         COALESCE(v_arena, 'Boisko') || ', ' || v_kiedy
           || CASE
                WHEN z.druzyna_id = v_nastepny.druzyna_a_id AND v_rywal_b IS NOT NULL
                  THEN ', z ' || v_rywal_b
                WHEN z.druzyna_id = v_nastepny.druzyna_b_id AND v_rywal_a IS NOT NULL
                  THEN ', z ' || v_rywal_a
                ELSE ''
              END,
         NEW.turniej_id
    FROM turniej_zawodnicy z
   WHERE z.user_id IS NOT NULL
     AND z.druzyna_id IN (v_nastepny.druzyna_a_id, v_nastepny.druzyna_b_id);

  RETURN NEW;
END $$;


-- ─────────────────────────────────────────────────────────────────────────
-- 175_turniej_grupa_finalowa_i_poprawa_wyniku.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 175_turniej_grupa_finalowa_i_poprawa_wyniku.sql
-- ----------------------------------------------------------------------------
-- DLACZEGO. Turniej charytatywny w Luboniu (28.11.2026) ma harmonogram, którego
-- Bojo nie umiało odwzorować: trzy grupy po pięć drużyn, a potem GRUPA
-- FINAŁOWA zwycięzców A, B i C (każdy z każdym). Mecze finałowe stoją
-- w harmonogramie od początku jako „Zwycięzca A – Zwycięzca B", a pierwszy
-- z nich gra się, zanim skończy się grupa C. Do tego właściciel zamówił
-- „Popraw wynik" (wszystkie audyty: pomyłka w dniu turnieju nie miała wyjścia).
--
-- 1. Format `grupy_finalowa` obok `grupy_puchar`, `puchar`, `liga`.
-- 2. `turniej_grupy.finalowa`: grupa, do której drużyny trafiają z innych grup,
--    a nie przez `turniej_druzyny.grupa_id` (drużyna gra w A ORAZ w F).
-- 3. Źródło „miejsce w grupie": `zrodlo_{a,b}_grupa_id` + `zrodlo_{a,b}_miejsce`.
--    Gdy ostatni mecz grupy się rozstrzygnie, `wypelnij_z_grupy()` wpisuje
--    drużyny w mecze, które na nią czekają. Ten sam mechanizm daje drabinkę
--    po grupach w `grupy_puchar` (półfinał „1. A – 2. B"), której do dziś nie
--    było (audyt 5, N1: format kończył się na grupach).
--    Kolejność w grupie liczy `kolejnosc_w_grupie()`, TA SAMA reguła co
--    `posortujTabele()` w `lib/turniejTabela.ts`: punkty, różnica, bramki,
--    nazwa, a potem pozycje ustawione ręcznie przez organizatora.
-- 4. `cofnij_wynik_meczu()`: organizator otwiera rozstrzygnięty mecz do
--    poprawy, dopóki żaden mecz zależny od niego jeszcze się nie zaczął.
--    Wynik wpisuje potem zwykłą drogą (szybki wynik / zakończenie meczu),
--    więc propagacja do drabinki i grupy finałowej idzie tymi samymi
--    wyzwalaczami co za pierwszym razem.
-- 5. `zapisz_terminarz()` przyjmuje nowe kolumny i mówi po ludzku, czemu
--    odmawia (audyt 5, N3c).
--
-- Tylko dokłada: ADD COLUMN IF NOT EXISTS, CREATE OR REPLACE, CHECK formatu
-- wymieniony wzorcem DROP/ADD CONSTRAINT (odwracalny). Jedzie automatem.
-- ============================================================================

-- ── 1. Format ───────────────────────────────────────────────────────────────

ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_format_check;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_format_check
  CHECK (format IN ('grupy_puchar','grupy_finalowa','puchar','liga'));

-- ── 2. Grupa finałowa ───────────────────────────────────────────────────────

ALTER TABLE turniej_grupy ADD COLUMN IF NOT EXISTS finalowa boolean NOT NULL DEFAULT false;

-- ── 3. Źródło „miejsce w grupie" ────────────────────────────────────────────

ALTER TABLE turniej_mecze
  ADD COLUMN IF NOT EXISTS zrodlo_a_grupa_id uuid REFERENCES turniej_grupy(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS zrodlo_a_miejsce  int,
  ADD COLUMN IF NOT EXISTS zrodlo_b_grupa_id uuid REFERENCES turniej_grupy(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS zrodlo_b_miejsce  int;

CREATE INDEX IF NOT EXISTS idx_mecze_zrodlo_a_grupa ON turniej_mecze(zrodlo_a_grupa_id) WHERE zrodlo_a_grupa_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_mecze_zrodlo_b_grupa ON turniej_mecze(zrodlo_b_grupa_id) WHERE zrodlo_b_grupa_id IS NOT NULL;

-- Drużyny grupy: przypisane do niej (`grupa_id`) ORAZ te, które grają w jej
-- meczach (grupa finałowa nie ma przypisanych drużyn, ma tylko mecze).
-- Kolejność: punkty, różnica, bramki zdobyte, nazwa; potem ręczne pozycje
-- organizatora (`pozycja_recznie`, tylko w grupie, do której drużyna należy)
-- wstawiane na wskazane miejsce, reszta wokół nich. Lustro `posortujTabele()`.
CREATE OR REPLACE FUNCTION kolejnosc_w_grupie(p_grupa uuid)
RETURNS uuid[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_liczone uuid[];
  v_wynik   uuid[];
  v_reszta  uuid[] := '{}';
  v_n       int;
  v_d       uuid;
  v_poz     int;
  i         int;
  j         int := 1;
BEGIN
  WITH druzyny AS (
    SELECT d.id, d.nazwa, CASE WHEN d.grupa_id = p_grupa THEN d.pozycja_recznie END AS reczna
      FROM turniej_druzyny d
     WHERE d.grupa_id = p_grupa
        OR d.id IN (SELECT m.druzyna_a_id FROM turniej_mecze m WHERE m.grupa_id = p_grupa
                    UNION SELECT m.druzyna_b_id FROM turniej_mecze m WHERE m.grupa_id = p_grupa)
  ), rozegrane AS (
    SELECT m.druzyna_a_id AS dom, m.druzyna_b_id AS gosc, m.wynik_a AS bd, m.wynik_b AS bg, m.zwyciezca_id
      FROM turniej_mecze m
     WHERE m.grupa_id = p_grupa AND m.status IN ('zakonczony','walkower')
       AND m.druzyna_a_id IS NOT NULL AND m.druzyna_b_id IS NOT NULL
  ), strony AS (
    SELECT dom AS druzyna, bd AS zdobyte, bg AS stracone, zwyciezca_id FROM rozegrane
    UNION ALL
    SELECT gosc, bg, bd, zwyciezca_id FROM rozegrane
  ), dorobek AS (
    SELECT dr.id, dr.nazwa,
      coalesce(sum(CASE WHEN s.druzyna IS NULL THEN 0
                        WHEN s.zwyciezca_id = dr.id THEN t.punkty_za_wygrana
                        WHEN s.zwyciezca_id IS NULL THEN t.punkty_za_remis
                        ELSE 0 END), 0) AS punkty,
      coalesce(sum(s.zdobyte), 0) - coalesce(sum(s.stracone), 0) AS roznica,
      coalesce(sum(s.zdobyte), 0) AS zdobyte
    FROM druzyny dr
    JOIN turniej_grupy g ON g.id = p_grupa
    JOIN turnieje t ON t.id = g.turniej_id
    LEFT JOIN strony s ON s.druzyna = dr.id
    GROUP BY dr.id, dr.nazwa
  )
  SELECT array_agg(id ORDER BY punkty DESC, roznica DESC, zdobyte DESC, nazwa)
    INTO v_liczone FROM dorobek;

  v_n := coalesce(array_length(v_liczone, 1), 0);
  IF v_n = 0 THEN RETURN '{}'; END IF;
  v_wynik := array_fill(NULL::uuid, ARRAY[v_n]);

  FOR i IN 1 .. v_n LOOP
    v_d := v_liczone[i];
    SELECT CASE WHEN d.grupa_id = p_grupa THEN d.pozycja_recznie END INTO v_poz
      FROM turniej_druzyny d WHERE d.id = v_d;
    IF v_poz IS NOT NULL AND v_poz BETWEEN 1 AND v_n AND v_wynik[v_poz] IS NULL THEN
      v_wynik[v_poz] := v_d;
    ELSE
      v_reszta := v_reszta || v_d;
    END IF;
  END LOOP;
  FOR i IN 1 .. v_n LOOP
    IF v_wynik[i] IS NULL THEN
      v_wynik[i] := v_reszta[j];
      j := j + 1;
    END IF;
  END LOOP;
  RETURN v_wynik;
END $$;

GRANT EXECUTE ON FUNCTION kolejnosc_w_grupie(uuid) TO anon, authenticated;

-- Wpisuje drużyny w mecze czekające na miejsce z tej grupy, gdy KAŻDY mecz
-- grupy jest rozstrzygnięty. Rusza wyłącznie mecze jeszcze niezaczęte:
-- rozegranego meczu nie przepisuje się po cichu (poprawa idzie przez
-- `cofnij_wynik_meczu()`, która sama pilnuje, czy coś zależnego już ruszyło).
-- Przy grupie niedokończonej czyści sloty, które wcześniej wypełniła, żeby
-- cofnięcie wyniku w grupie nie zostawiło nieaktualnej drużyny w finale.
CREATE OR REPLACE FUNCTION wypelnij_z_grupy(p_grupa uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_kolejnosc uuid[];
  v_komplet   boolean;
BEGIN
  SELECT count(*) > 0 AND bool_and(m.status IN ('zakonczony','walkower')) INTO v_komplet
    FROM turniej_mecze m WHERE m.grupa_id = p_grupa;

  IF v_komplet THEN
    v_kolejnosc := kolejnosc_w_grupie(p_grupa);
  END IF;

  UPDATE turniej_mecze m
     SET druzyna_a_id = CASE WHEN v_komplet THEN v_kolejnosc[m.zrodlo_a_miejsce] END
   WHERE m.zrodlo_a_grupa_id = p_grupa AND m.status = 'zaplanowany'
     AND m.druzyna_a_id IS DISTINCT FROM (CASE WHEN v_komplet THEN v_kolejnosc[m.zrodlo_a_miejsce] END);
  UPDATE turniej_mecze m
     SET druzyna_b_id = CASE WHEN v_komplet THEN v_kolejnosc[m.zrodlo_b_miejsce] END
   WHERE m.zrodlo_b_grupa_id = p_grupa AND m.status = 'zaplanowany'
     AND m.druzyna_b_id IS DISTINCT FROM (CASE WHEN v_komplet THEN v_kolejnosc[m.zrodlo_b_miejsce] END);
END $$;

CREATE OR REPLACE FUNCTION wypelnij_z_grupy_wyzwalacz()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.grupa_id IS NULL THEN RETURN NEW; END IF;
  IF OLD.status IS NOT DISTINCT FROM NEW.status
     AND OLD.wynik_a IS NOT DISTINCT FROM NEW.wynik_a
     AND OLD.wynik_b IS NOT DISTINCT FROM NEW.wynik_b
     AND OLD.zwyciezca_id IS NOT DISTINCT FROM NEW.zwyciezca_id THEN
    RETURN NEW;
  END IF;
  PERFORM wypelnij_z_grupy(NEW.grupa_id);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_wypelnij_z_grupy ON turniej_mecze;
CREATE TRIGGER trg_wypelnij_z_grupy AFTER UPDATE ON turniej_mecze
  FOR EACH ROW EXECUTE FUNCTION wypelnij_z_grupy_wyzwalacz();

-- ── 4. Poprawa wyniku ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION cofnij_wynik_meczu(p_mecz uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_mecz     turniej_mecze%ROWTYPE;
  v_zalezny  int;
BEGIN
  SELECT * INTO v_mecz FROM turniej_mecze m WHERE m.id = p_mecz;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono meczu.';
  END IF;
  IF NOT czy_zarzadza_turniejem(v_mecz.turniej_id) THEN
    RAISE EXCEPTION 'Wynik poprawia organizator turnieju.';
  END IF;
  IF v_mecz.status NOT IN ('zakonczony','walkower') THEN
    RAISE EXCEPTION 'Ten mecz nie ma jeszcze wyniku do poprawienia.';
  END IF;
  IF czy_wolny_los(v_mecz) THEN
    RAISE EXCEPTION 'Wolnego losu nie da się poprawić: nikt w nim nie grał.';
  END IF;

  -- Mecz zależny, który już ruszył, blokuje poprawę: przepięcie drużyny
  -- w rozegranym meczu zmieniłoby historię bez wiedzy grających.
  SELECT min(z.numer) INTO v_zalezny
    FROM turniej_mecze z
   WHERE z.status <> 'zaplanowany'
     AND (z.zrodlo_a_mecz_id = p_mecz OR z.zrodlo_b_mecz_id = p_mecz
          OR (v_mecz.grupa_id IS NOT NULL
              AND (z.zrodlo_a_grupa_id = v_mecz.grupa_id OR z.zrodlo_b_grupa_id = v_mecz.grupa_id)));
  IF v_zalezny IS NOT NULL THEN
    RAISE EXCEPTION 'Mecz M% zależy od tego wyniku i już się zaczął. Najpierw popraw tamten mecz.', v_zalezny;
  END IF;

  DELETE FROM turniej_zdarzenia zd WHERE zd.mecz_id = p_mecz;

  UPDATE turniej_mecze m SET
    status = 'zaplanowany', wynik_a = 0, wynik_b = 0, wynik_recznie = false,
    karne_a = NULL, karne_b = NULL, zwyciezca_id = NULL, walkower_dla = NULL,
    mvp_zawodnik_id = NULL, zakonczony_at = NULL, rozpoczety_at = NULL, sety = NULL
   WHERE m.id = p_mecz;

  -- Zwycięzca/przegrany tego meczu znika z kolejnej rundy. Miejsca z grupy
  -- czyści `wypelnij_z_grupy()` wołane wyzwalaczem po zmianie statusu.
  UPDATE turniej_mecze m SET druzyna_a_id = NULL
   WHERE m.zrodlo_a_mecz_id = p_mecz AND m.status = 'zaplanowany';
  UPDATE turniej_mecze m SET druzyna_b_id = NULL
   WHERE m.zrodlo_b_mecz_id = p_mecz AND m.status = 'zaplanowany';
END $$;

GRANT EXECUTE ON FUNCTION cofnij_wynik_meczu(uuid) TO authenticated;

-- ── 5. Zapis terminarza z nowymi źródłami ───────────────────────────────────

CREATE OR REPLACE FUNCTION zapisz_terminarz(p_turniej uuid, p_mecze jsonb)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_niedokonczone int;
  v_wstawiono int;
BEGIN
  IF NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Brak uprawnień do edycji terminarza tego turnieju.';
  END IF;

  -- Terminarz można wygenerować od nowa TYLKO, gdy żaden mecz jeszcze się nie
  -- zaczął — inaczej „Wygeneruj ponownie" skasowałoby rozegrane wyniki.
  -- Wolny los NIE jest rozegranym meczem (171): to `walkower` z jedną drużyną
  -- i bez źródła po pustej stronie, wstawiany przez sam generator. Ta sama
  -- definicja co `czyWolnyLos()` w `lib/turniejWynik.ts`.
  SELECT count(*) INTO v_niedokonczone FROM turniej_mecze m
   WHERE m.turniej_id = p_turniej AND m.status <> 'zaplanowany'
     AND NOT czy_wolny_los(m);
  IF v_niedokonczone > 0 THEN
    -- Zdanie dla organizatora, bez długiego myślnika i z poprawną odmianą
    -- (audyt 5, N3c). Front i tak wyłącza przycisk, to ostatnia linia obrony.
    RAISE EXCEPTION 'Rozegrano już mecze (%), więc terminarza nie da się ułożyć od nowa. Godziny zmienisz przy każdym meczu.', v_niedokonczone;
  END IF;

  DELETE FROM turniej_mecze WHERE turniej_id = p_turniej;

  INSERT INTO turniej_mecze (
    id, turniej_id, numer, faza, grupa_id, kolejka, pozycja_w_drabince,
    druzyna_a_id, druzyna_b_id, zrodlo_a_mecz_id, zrodlo_b_mecz_id,
    zrodlo_a_typ, zrodlo_b_typ, arena_id, zaplanowany_at, status,
    zwyciezca_id, walkower_dla,
    zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
  )
  SELECT
    (m->>'id')::uuid, p_turniej, (m->>'numer')::int, m->>'faza',
    NULLIF(m->>'grupaId','')::uuid, (m->>'kolejka')::int, (m->>'pozycjaWDrabince')::int,
    NULLIF(m->>'druzynaAId','')::uuid, NULLIF(m->>'druzynaBId','')::uuid,
    NULLIF(m->>'zrodloAMeczId','')::uuid, NULLIF(m->>'zrodloBMeczId','')::uuid,
    NULLIF(m->>'zrodloATyp',''), NULLIF(m->>'zrodloBTyp',''),
    NULLIF(m->>'arenaId','')::uuid, (m->>'zaplanowanyAt')::timestamptz,
    coalesce(NULLIF(m->>'status',''), 'zaplanowany'),
    NULLIF(m->>'zwyciezcaId','')::uuid, NULLIF(m->>'walkowerDla','')::uuid,
    NULLIF(m->>'zrodloAGrupaId','')::uuid, NULLIF(m->>'zrodloAMiejsce','')::int,
    NULLIF(m->>'zrodloBGrupaId','')::uuid, NULLIF(m->>'zrodloBMiejsce','')::int
  FROM jsonb_array_elements(p_mecze) AS m;
  GET DIAGNOSTICS v_wstawiono = ROW_COUNT;

  -- Wolne losy w pierwszej rundzie wchodzą od razu jako `walkower` — wołamy
  -- propagację wprost (nie przez UPDATE-wyzwalacz: między świeżym INSERT-em
  -- a jakimkolwiek „dotknięciem" nie ma żadnej RÓŻNICY, więc wyzwalacz nigdy
  -- by się nie odpalił z realną pracą), żeby drugi poziom drabinki od razu
  -- poznał swoją drużynę.
  PERFORM propaguj_zwyciezce_dla(id) FROM turniej_mecze
   WHERE turniej_id = p_turniej AND status <> 'zaplanowany';

  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  SELECT DISTINCT z.user_id, 'turniej_terminarz_gotowy', 'Terminarz gotowy',
         'Sprawdź, kiedy gracie: ' || t.nazwa, p_turniej
    FROM turniej_zawodnicy z
    JOIN turnieje t ON t.id = p_turniej
   WHERE z.turniej_id = p_turniej AND z.user_id IS NOT NULL;

  RETURN v_wstawiono;
END $$;

GRANT EXECUTE ON FUNCTION zapisz_terminarz(uuid, jsonb) TO authenticated;


-- ── 6. „Przetestuj" (173) kopiuje też grupę finałową i miejsca z grup ──────

CREATE OR REPLACE FUNCTION utworz_probe_turnieju(p_turniej uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  src      turnieje%ROWTYPE;
  v_id     uuid;
  v_nazwa  text;
  m_areny  jsonb;
  m_grupy  jsonb;
  m_druzyn jsonb;
  m_meczow jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Próbę może zrobić tylko organizator tego turnieju.';
  END IF;

  SELECT * INTO src FROM turnieje t WHERE t.id = p_turniej;
  IF coalesce(src.opis, '') LIKE '[TURNIEJ-TEST]%' THEN
    RAISE EXCEPTION 'To już jest turniej próbny.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM turniej_mecze m WHERE m.turniej_id = p_turniej) THEN
    RAISE EXCEPTION 'Najpierw wygeneruj terminarz, wtedy będzie co przetestować.';
  END IF;

  v_nazwa := left('Próba: ' || src.nazwa, 80);
  DELETE FROM turnieje t
   WHERE t.organizator_id = auth.uid() AND t.nazwa = v_nazwa
     AND coalesce(t.opis, '') LIKE '[TURNIEJ-TEST]%';

  INSERT INTO turnieje (
    organizator_id, nazwa, sport, format, status, widocznosc,
    field_id, miejsce_nazwa, miejsce_adres, lat, lng, miasto,
    data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, czas_meczu_min, przerwa_min,
    punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, opis, wymaga_akceptacji, okladka_url
  ) VALUES (
    auth.uid(), v_nazwa, src.sport, src.format, 'trwa', 'na_link',
    src.field_id, src.miejsce_nazwa, src.miejsce_adres, src.lat, src.lng, src.miasto,
    src.data_startu, src.godzina_startu,
    src.max_druzyn, src.min_zawodnikow, src.max_zawodnikow, src.graczy_w_polu,
    src.liczba_grup, src.awansuje_z_grupy, src.mecz_o_3_miejsce, src.czas_meczu_min, src.przerwa_min,
    src.punkty_za_wygrana, src.punkty_za_remis, src.karne_przy_remisie,
    0,
    '[TURNIEJ-TEST] Próba turnieju „' || src.nazwa || '”. Wyniki wpisane tutaj nie trafiają '
      || 'do prawdziwego turnieju, a zawodnicy nie dostają powiadomień.',
    false, src.okladka_url
  ) RETURNING id INTO v_id;

  -- Boiska: wyzwalacz `utworz_domyslna_arene()` (146) założył już „Boisko 1",
  -- więc zastępujemy je kopią boisk oryginału.
  DELETE FROM turniej_areny a WHERE a.turniej_id = v_id;
  SELECT coalesce(jsonb_object_agg(a.id::text, gen_random_uuid()), '{}') INTO m_areny
    FROM turniej_areny a WHERE a.turniej_id = p_turniej;
  INSERT INTO turniej_areny (id, turniej_id, nazwa, kolejnosc)
  SELECT (m_areny->>a.id::text)::uuid, v_id, a.nazwa, a.kolejnosc
    FROM turniej_areny a WHERE a.turniej_id = p_turniej;

  SELECT coalesce(jsonb_object_agg(g.id::text, gen_random_uuid()), '{}') INTO m_grupy
    FROM turniej_grupy g WHERE g.turniej_id = p_turniej;
  INSERT INTO turniej_grupy (id, turniej_id, nazwa, finalowa)
  SELECT (m_grupy->>g.id::text)::uuid, v_id, g.nazwa, g.finalowa
    FROM turniej_grupy g WHERE g.turniej_id = p_turniej;

  -- Drużyny przyjęte i każda, która stoi w terminarzu (na wszelki wypadek,
  -- gdyby organizator zmienił status już po wygenerowaniu meczów).
  SELECT coalesce(jsonb_object_agg(d.id::text, gen_random_uuid()), '{}') INTO m_druzyn
    FROM turniej_druzyny d
   WHERE d.turniej_id = p_turniej
     AND (d.status = 'przyjeta' OR EXISTS (
       SELECT 1 FROM turniej_mecze m
        WHERE m.turniej_id = p_turniej AND d.id IN (m.druzyna_a_id, m.druzyna_b_id)));
  INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, grupa_id, dodana_recznie, regulamin_zaakceptowany_at)
  SELECT (m_druzyn->>d.id::text)::uuid, v_id, d.nazwa, 'przyjeta',
         (m_grupy->>d.grupa_id::text)::uuid, true, now()
    FROM turniej_druzyny d
   WHERE m_druzyn ? d.id::text;

  -- Składy jako imiona bez kont; drużyna bez nikogo w składzie dostaje dwóch
  -- zawodników zastępczych, żeby w próbie dało się przypisać strzelca.
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie, numer)
  SELECT (m_druzyn->>z.druzyna_id::text)::uuid, v_id, z.imie, z.numer
    FROM turniej_zawodnicy z
   WHERE m_druzyn ? z.druzyna_id::text;
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie, numer)
  SELECT (m_druzyn->>d.id::text)::uuid, v_id, 'Zawodnik ' || n, n
    FROM turniej_druzyny d CROSS JOIN generate_series(1, 2) n
   WHERE m_druzyn ? d.id::text
     AND NOT EXISTS (SELECT 1 FROM turniej_zawodnicy z WHERE z.druzyna_id = d.id);

  -- Terminarz z przemapowanymi odwołaniami. Jeden INSERT: odwołania
  -- `zrodlo_*_mecz_id` do meczów z tej samej partii są poprawne, bo klucze
  -- obce sprawdzają się na końcu polecenia (ten sam wzorzec co
  -- `zapisz_terminarz()`, 146).
  SELECT coalesce(jsonb_object_agg(m.id::text, gen_random_uuid()), '{}') INTO m_meczow
    FROM turniej_mecze m WHERE m.turniej_id = p_turniej;
  INSERT INTO turniej_mecze (
    id, turniej_id, numer, faza, grupa_id, kolejka, pozycja_w_drabince,
    druzyna_a_id, druzyna_b_id, zrodlo_a_mecz_id, zrodlo_b_mecz_id,
    zrodlo_a_typ, zrodlo_b_typ, arena_id, zaplanowany_at, status,
    zwyciezca_id, walkower_dla,
    zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
  )
  SELECT (m_meczow->>m.id::text)::uuid, v_id, m.numer, m.faza,
         (m_grupy->>m.grupa_id::text)::uuid, m.kolejka, m.pozycja_w_drabince,
         (m_druzyn->>m.druzyna_a_id::text)::uuid, (m_druzyn->>m.druzyna_b_id::text)::uuid,
         (m_meczow->>m.zrodlo_a_mecz_id::text)::uuid, (m_meczow->>m.zrodlo_b_mecz_id::text)::uuid,
         m.zrodlo_a_typ, m.zrodlo_b_typ,
         (m_areny->>m.arena_id::text)::uuid, m.zaplanowany_at,
         -- Próba zaczyna od zera: rozegrane w oryginale wracają do planu,
         -- wolne losy zostają walkowerem (drużyna i tak awansuje bez gry).
         CASE WHEN czy_wolny_los(m) THEN 'walkower' ELSE 'zaplanowany' END,
         CASE WHEN czy_wolny_los(m) THEN (m_druzyn->>m.zwyciezca_id::text)::uuid END,
         CASE WHEN czy_wolny_los(m) THEN (m_druzyn->>m.walkower_dla::text)::uuid END,
         (m_grupy->>m.zrodlo_a_grupa_id::text)::uuid, m.zrodlo_a_miejsce,
         (m_grupy->>m.zrodlo_b_grupa_id::text)::uuid, m.zrodlo_b_miejsce
    FROM turniej_mecze m WHERE m.turniej_id = p_turniej;

  -- Mecze kolejnych rund w kopii nie znają jeszcze nikogo poza wolnymi
  -- losami: drużyny z rozegranych w oryginale meczów zostały przeniesione
  -- razem z ich wynikami, więc czyścimy je tam, gdzie jest źródło.
  UPDATE turniej_mecze m SET
    druzyna_a_id = CASE WHEN m.zrodlo_a_mecz_id IS NOT NULL THEN NULL ELSE m.druzyna_a_id END,
    druzyna_b_id = CASE WHEN m.zrodlo_b_mecz_id IS NOT NULL THEN NULL ELSE m.druzyna_b_id END
   WHERE m.turniej_id = v_id AND (m.zrodlo_a_mecz_id IS NOT NULL OR m.zrodlo_b_mecz_id IS NOT NULL);
  -- To samo dla miejsc z grup (175): w próbie grupy zaczynają od zera.
  UPDATE turniej_mecze m SET
    druzyna_a_id = CASE WHEN m.zrodlo_a_grupa_id IS NOT NULL THEN NULL ELSE m.druzyna_a_id END,
    druzyna_b_id = CASE WHEN m.zrodlo_b_grupa_id IS NOT NULL THEN NULL ELSE m.druzyna_b_id END
   WHERE m.turniej_id = v_id AND (m.zrodlo_a_grupa_id IS NOT NULL OR m.zrodlo_b_grupa_id IS NOT NULL);
  PERFORM propaguj_zwyciezce_dla(m.id) FROM turniej_mecze m
   WHERE m.turniej_id = v_id AND m.status = 'walkower';

  RETURN v_id;
END $$;

GRANT EXECUTE ON FUNCTION utworz_probe_turnieju(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 176_turniej_przerwy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 176_turniej_przerwy.sql — przerwy w terminarzu z nazwą i opisem.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Harmonogram „Gramy dla Marysi!” (Luboń, 28.11.2026) ma przerwy,
-- które coś znaczą: konkurs obijania poprzeczki 12:40–13:00 (grupa C ma być
-- na hali do 12:25), odpoczynek zwycięzcy grupy C, dekorację. Bojo pokazywało
-- je jako gołe „Przerwa 12:40–13:00”, wyliczone z odstępu między meczami,
-- więc informacja, PO CO jest przerwa i kto ma wtedy być na hali, żyła tylko
-- w opisie turnieju. Decyzja właściciela z 2026-11-18: organizator nadaje
-- przerwie nazwę i opis.
--
-- Przerwa to osobny wiersz z godziną od–do, nie atrybut meczu: przerwa przed
-- pierwszym meczem albo po ostatnim (dekoracja) nie ma meczu, do którego
-- dałoby się ją przypiąć, a zmiana godziny meczu nie powinna po cichu
-- przesuwać konkursu. Przerwy niczego nie uruchamiają, tak jak godziny meczów.
--
-- Same dokładające zmiany (tabela, polityki, CREATE OR REPLACE), automatem.
-- ============================================================================

CREATE TABLE IF NOT EXISTS turniej_przerwy (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id  uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  od_at       timestamptz NOT NULL,
  do_at       timestamptz NOT NULL,
  nazwa       text NOT NULL CHECK (char_length(btrim(nazwa)) BETWEEN 1 AND 60),
  opis        text CHECK (opis IS NULL OR char_length(opis) <= 300),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT turniej_przerwy_koniec_po_starcie CHECK (do_at > od_at)
);

CREATE INDEX IF NOT EXISTS idx_turniej_przerwy_turniej ON turniej_przerwy (turniej_id, od_at);

ALTER TABLE turniej_przerwy ENABLE ROW LEVEL SECURITY;
-- Czyta każdy, jak terminarz i boiska (146): przerwa jest częścią planu dnia.
DROP POLICY IF EXISTS "Przerwy turnieju czyta kazdy" ON turniej_przerwy;
CREATE POLICY "Przerwy turnieju czyta kazdy" ON turniej_przerwy FOR SELECT USING (true);
DROP POLICY IF EXISTS "Przerwy turnieju zarzadza organizator" ON turniej_przerwy;
CREATE POLICY "Przerwy turnieju zarzadza organizator" ON turniej_przerwy FOR ALL
  USING      (czy_zarzadza_turniejem(turniej_id))
  WITH CHECK (czy_zarzadza_turniejem(turniej_id));

GRANT SELECT ON turniej_przerwy TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON turniej_przerwy TO authenticated;


-- ── „Przetestuj” kopiuje także przerwy ──────────────────────────────────────
-- Ciało przepisane z `175` bez innych zmian.

CREATE OR REPLACE FUNCTION utworz_probe_turnieju(p_turniej uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  src      turnieje%ROWTYPE;
  v_id     uuid;
  v_nazwa  text;
  m_areny  jsonb;
  m_grupy  jsonb;
  m_druzyn jsonb;
  m_meczow jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_zarzadza_turniejem(p_turniej) THEN
    RAISE EXCEPTION 'Próbę może zrobić tylko organizator tego turnieju.';
  END IF;

  SELECT * INTO src FROM turnieje t WHERE t.id = p_turniej;
  IF coalesce(src.opis, '') LIKE '[TURNIEJ-TEST]%' THEN
    RAISE EXCEPTION 'To już jest turniej próbny.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM turniej_mecze m WHERE m.turniej_id = p_turniej) THEN
    RAISE EXCEPTION 'Najpierw wygeneruj terminarz, wtedy będzie co przetestować.';
  END IF;

  v_nazwa := left('Próba: ' || src.nazwa, 80);
  DELETE FROM turnieje t
   WHERE t.organizator_id = auth.uid() AND t.nazwa = v_nazwa
     AND coalesce(t.opis, '') LIKE '[TURNIEJ-TEST]%';

  INSERT INTO turnieje (
    organizator_id, nazwa, sport, format, status, widocznosc,
    field_id, miejsce_nazwa, miejsce_adres, lat, lng, miasto,
    data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, czas_meczu_min, przerwa_min,
    punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
    wpisowe_grosz, opis, wymaga_akceptacji, okladka_url
  ) VALUES (
    auth.uid(), v_nazwa, src.sport, src.format, 'trwa', 'na_link',
    src.field_id, src.miejsce_nazwa, src.miejsce_adres, src.lat, src.lng, src.miasto,
    src.data_startu, src.godzina_startu,
    src.max_druzyn, src.min_zawodnikow, src.max_zawodnikow, src.graczy_w_polu,
    src.liczba_grup, src.awansuje_z_grupy, src.mecz_o_3_miejsce, src.czas_meczu_min, src.przerwa_min,
    src.punkty_za_wygrana, src.punkty_za_remis, src.karne_przy_remisie,
    0,
    '[TURNIEJ-TEST] Próba turnieju „' || src.nazwa || '”. Wyniki wpisane tutaj nie trafiają '
      || 'do prawdziwego turnieju, a zawodnicy nie dostają powiadomień.',
    false, src.okladka_url
  ) RETURNING id INTO v_id;

  -- Boiska: wyzwalacz `utworz_domyslna_arene()` (146) założył już „Boisko 1",
  -- więc zastępujemy je kopią boisk oryginału.
  DELETE FROM turniej_areny a WHERE a.turniej_id = v_id;
  SELECT coalesce(jsonb_object_agg(a.id::text, gen_random_uuid()), '{}') INTO m_areny
    FROM turniej_areny a WHERE a.turniej_id = p_turniej;
  INSERT INTO turniej_areny (id, turniej_id, nazwa, kolejnosc)
  SELECT (m_areny->>a.id::text)::uuid, v_id, a.nazwa, a.kolejnosc
    FROM turniej_areny a WHERE a.turniej_id = p_turniej;

  SELECT coalesce(jsonb_object_agg(g.id::text, gen_random_uuid()), '{}') INTO m_grupy
    FROM turniej_grupy g WHERE g.turniej_id = p_turniej;
  INSERT INTO turniej_grupy (id, turniej_id, nazwa, finalowa)
  SELECT (m_grupy->>g.id::text)::uuid, v_id, g.nazwa, g.finalowa
    FROM turniej_grupy g WHERE g.turniej_id = p_turniej;

  -- Drużyny przyjęte i każda, która stoi w terminarzu (na wszelki wypadek,
  -- gdyby organizator zmienił status już po wygenerowaniu meczów).
  SELECT coalesce(jsonb_object_agg(d.id::text, gen_random_uuid()), '{}') INTO m_druzyn
    FROM turniej_druzyny d
   WHERE d.turniej_id = p_turniej
     AND (d.status = 'przyjeta' OR EXISTS (
       SELECT 1 FROM turniej_mecze m
        WHERE m.turniej_id = p_turniej AND d.id IN (m.druzyna_a_id, m.druzyna_b_id)));
  INSERT INTO turniej_druzyny (id, turniej_id, nazwa, status, grupa_id, dodana_recznie, regulamin_zaakceptowany_at)
  SELECT (m_druzyn->>d.id::text)::uuid, v_id, d.nazwa, 'przyjeta',
         (m_grupy->>d.grupa_id::text)::uuid, true, now()
    FROM turniej_druzyny d
   WHERE m_druzyn ? d.id::text;

  -- Składy jako imiona bez kont; drużyna bez nikogo w składzie dostaje dwóch
  -- zawodników zastępczych, żeby w próbie dało się przypisać strzelca.
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie, numer)
  SELECT (m_druzyn->>z.druzyna_id::text)::uuid, v_id, z.imie, z.numer
    FROM turniej_zawodnicy z
   WHERE m_druzyn ? z.druzyna_id::text;
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie, numer)
  SELECT (m_druzyn->>d.id::text)::uuid, v_id, 'Zawodnik ' || n, n
    FROM turniej_druzyny d CROSS JOIN generate_series(1, 2) n
   WHERE m_druzyn ? d.id::text
     AND NOT EXISTS (SELECT 1 FROM turniej_zawodnicy z WHERE z.druzyna_id = d.id);

  -- Terminarz z przemapowanymi odwołaniami. Jeden INSERT: odwołania
  -- `zrodlo_*_mecz_id` do meczów z tej samej partii są poprawne, bo klucze
  -- obce sprawdzają się na końcu polecenia (ten sam wzorzec co
  -- `zapisz_terminarz()`, 146).
  SELECT coalesce(jsonb_object_agg(m.id::text, gen_random_uuid()), '{}') INTO m_meczow
    FROM turniej_mecze m WHERE m.turniej_id = p_turniej;
  INSERT INTO turniej_mecze (
    id, turniej_id, numer, faza, grupa_id, kolejka, pozycja_w_drabince,
    druzyna_a_id, druzyna_b_id, zrodlo_a_mecz_id, zrodlo_b_mecz_id,
    zrodlo_a_typ, zrodlo_b_typ, arena_id, zaplanowany_at, status,
    zwyciezca_id, walkower_dla,
    zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
  )
  SELECT (m_meczow->>m.id::text)::uuid, v_id, m.numer, m.faza,
         (m_grupy->>m.grupa_id::text)::uuid, m.kolejka, m.pozycja_w_drabince,
         (m_druzyn->>m.druzyna_a_id::text)::uuid, (m_druzyn->>m.druzyna_b_id::text)::uuid,
         (m_meczow->>m.zrodlo_a_mecz_id::text)::uuid, (m_meczow->>m.zrodlo_b_mecz_id::text)::uuid,
         m.zrodlo_a_typ, m.zrodlo_b_typ,
         (m_areny->>m.arena_id::text)::uuid, m.zaplanowany_at,
         -- Próba zaczyna od zera: rozegrane w oryginale wracają do planu,
         -- wolne losy zostają walkowerem (drużyna i tak awansuje bez gry).
         CASE WHEN czy_wolny_los(m) THEN 'walkower' ELSE 'zaplanowany' END,
         CASE WHEN czy_wolny_los(m) THEN (m_druzyn->>m.zwyciezca_id::text)::uuid END,
         CASE WHEN czy_wolny_los(m) THEN (m_druzyn->>m.walkower_dla::text)::uuid END,
         (m_grupy->>m.zrodlo_a_grupa_id::text)::uuid, m.zrodlo_a_miejsce,
         (m_grupy->>m.zrodlo_b_grupa_id::text)::uuid, m.zrodlo_b_miejsce
    FROM turniej_mecze m WHERE m.turniej_id = p_turniej;

  -- Mecze kolejnych rund w kopii nie znają jeszcze nikogo poza wolnymi
  -- losami: drużyny z rozegranych w oryginale meczów zostały przeniesione
  -- razem z ich wynikami, więc czyścimy je tam, gdzie jest źródło.
  UPDATE turniej_mecze m SET
    druzyna_a_id = CASE WHEN m.zrodlo_a_mecz_id IS NOT NULL THEN NULL ELSE m.druzyna_a_id END,
    druzyna_b_id = CASE WHEN m.zrodlo_b_mecz_id IS NOT NULL THEN NULL ELSE m.druzyna_b_id END
   WHERE m.turniej_id = v_id AND (m.zrodlo_a_mecz_id IS NOT NULL OR m.zrodlo_b_mecz_id IS NOT NULL);
  -- To samo dla miejsc z grup (175): w próbie grupy zaczynają od zera.
  UPDATE turniej_mecze m SET
    druzyna_a_id = CASE WHEN m.zrodlo_a_grupa_id IS NOT NULL THEN NULL ELSE m.druzyna_a_id END,
    druzyna_b_id = CASE WHEN m.zrodlo_b_grupa_id IS NOT NULL THEN NULL ELSE m.druzyna_b_id END
   WHERE m.turniej_id = v_id AND (m.zrodlo_a_grupa_id IS NOT NULL OR m.zrodlo_b_grupa_id IS NOT NULL);
  PERFORM propaguj_zwyciezce_dla(m.id) FROM turniej_mecze m
   WHERE m.turniej_id = v_id AND m.status = 'walkower';

  -- Przerwy z nazwą (176): próba ma wyglądać jak dzień turnieju.
  INSERT INTO turniej_przerwy (turniej_id, od_at, do_at, nazwa, opis)
  SELECT v_id, p.od_at, p.do_at, p.nazwa, p.opis
    FROM turniej_przerwy p WHERE p.turniej_id = p_turniej;

  RETURN v_id;
END $$;

GRANT EXECUTE ON FUNCTION utworz_probe_turnieju(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 177_adresy_z_nazwa.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 177_adresy_z_nazwa.sql — adresy turniejów i meczów z nazwą zamiast uuid.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Link wysyłany na Messengera wyglądał tak:
--   bojo.pl/turnieje/e9a3763f-7bd9-99e9-76d6-1c852d6b8f47
-- i nie mówił nic, zanim ktoś w niego kliknie. Decyzja właściciela
-- z 2026-11-21: turniej i mecz mają adres z nazwą i datą, np.
--   bojo.pl/turnieje/gramy-dla-marysi-28-11-2026
--   bojo.pl/wydarzenia/czwartkowa-gierka-27-11-2026
-- (organizator z Lubonia sam proponował „link z nazwy i daty”).
--
-- OSOBNA TABELA, NIE KOLUMNA `slug` W `events`. Uzupełnienie adresów dla
-- istniejących meczów kolumną wymagałoby UPDATE na `events`, a na tej tabeli
-- wisi kilkanaście wyzwalaczy AFTER UPDATE (powiadomienia o zmianie terminu,
-- warunków, odwołaniu, poczta do gości). Wstawienie wierszy do osobnej tabeli
-- nie dotyka meczów wcale. Do tego frontend czyta adres osobnym zapytaniem
-- i bez tej migracji (podgląd PR-a na starej bazie) po prostu zostaje przy
-- uuid, zamiast wywrócić stronę meczu nieznaną kolumną.
--
-- ADRES JEST STAŁY. Nadawany raz, przy utworzeniu; zmiana nazwy albo daty go
-- nie przepisuje, bo rozesłane linki muszą działać. Stary adres z uuid działa
-- dalej (middleware tłumaczy adres z nazwą na uuid, nie odwrotnie).
-- Powtórzona nazwa i data dostaje dopisek „-2”, „-3”.
--
-- Same dokładające zmiany (tabela, funkcje, wyzwalacze, INSERT), automatem.
-- ============================================================================

CREATE TABLE IF NOT EXISTS adresy_z_nazwa (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 80),
  turniej_id  uuid REFERENCES turnieje ON DELETE CASCADE,
  event_id    uuid REFERENCES events ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT adres_jednego_obiektu CHECK (num_nonnulls(turniej_id, event_id) = 1)
);

-- Osobne przestrzenie: turniej i mecz mogą mieć ten sam adres, bo żyją pod
-- różnymi ścieżkami (/turnieje/…, /wydarzenia/…).
CREATE UNIQUE INDEX IF NOT EXISTS uniq_adres_turnieju ON adresy_z_nazwa (slug) WHERE turniej_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_adres_meczu    ON adresy_z_nazwa (slug) WHERE event_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_adres_dla_turnieju ON adresy_z_nazwa (turniej_id) WHERE turniej_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_adres_dla_meczu    ON adresy_z_nazwa (event_id) WHERE event_id IS NOT NULL;

ALTER TABLE adresy_z_nazwa ENABLE ROW LEVEL SECURITY;
-- Czyta każdy: adres to część publicznego linku. Mecze czyta dziś każdy
-- (patrz „ZNANE, ŚWIADOMIE OTWARTE” w supabase/test/rls.sql), więc adres nie
-- odsłania niczego, czego nie widać już po uuid. Pisze wyłącznie
-- `nadaj_adres()` (SECURITY DEFINER), żadnej polityki zapisu.
DROP POLICY IF EXISTS "Adresy czyta kazdy" ON adresy_z_nazwa;
CREATE POLICY "Adresy czyta kazdy" ON adresy_z_nazwa FOR SELECT USING (true);
GRANT SELECT ON adresy_z_nazwa TO anon, authenticated;

-- „Gramy dla Marysi!” → „gramy-dla-marysi”. Polskie litery bez ogonków,
-- reszta znaków na myślnik, najwyżej 60 znaków bez myślnika na końcu.
CREATE OR REPLACE FUNCTION slug_z_tekstu(p text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT btrim(left(btrim(regexp_replace(
           translate(lower(coalesce(p, '')), 'ąćęłńóśźżáéíúüöä', 'acelnoszzaeiuuoa'),
           '[^a-z0-9]+', '-', 'g'), '-'), 60), '-')
$$;

-- Nadaje adres obiektowi, który go jeszcze nie ma. Zajęty adres dostaje
-- dopisek „-2”, „-3”… Zwraca nadany adres albo NULL, gdy obiekt już go ma.
CREATE OR REPLACE FUNCTION nadaj_adres(p_baza text, p_turniej uuid, p_event uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_baza text := nullif(btrim(left(coalesce(p_baza, ''), 70), '-'), '');
  v_slug text;
  n      int  := 1;
BEGIN
  IF EXISTS (SELECT 1 FROM adresy_z_nazwa a
              WHERE a.turniej_id = p_turniej OR a.event_id = p_event) THEN
    RETURN NULL;
  END IF;
  v_baza := coalesce(v_baza, CASE WHEN p_turniej IS NOT NULL THEN 'turniej' ELSE 'mecz' END);
  v_slug := v_baza;
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM adresy_z_nazwa a
       WHERE a.slug = v_slug
         AND ((p_turniej IS NOT NULL AND a.turniej_id IS NOT NULL)
           OR (p_event   IS NOT NULL AND a.event_id   IS NOT NULL))
    ) THEN
      BEGIN
        INSERT INTO adresy_z_nazwa (slug, turniej_id, event_id) VALUES (v_slug, p_turniej, p_event);
        RETURN v_slug;
      EXCEPTION WHEN unique_violation THEN
        -- Wyścig z równoległym zapisem: próbujemy następnego numeru.
        NULL;
      END;
    END IF;
    n := n + 1;
    v_slug := v_baza || '-' || n;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION adres_dla_turnieju(t turnieje)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT slug_z_tekstu(t.nazwa) || '-' || to_char(t.data_startu, 'DD-MM-YYYY')
$$;

CREATE OR REPLACE FUNCTION adres_dla_meczu(e events)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(slug_z_tekstu(e.title), ''), slug_z_tekstu(e.sport))
         || '-' || to_char(e.event_date, 'DD-MM-YYYY')
$$;

-- Adres powstaje razem z obiektem. Błąd przy nadawaniu adresu nie może
-- zablokować założenia meczu: wtedy mecz zostaje przy adresie z uuid.
CREATE OR REPLACE FUNCTION nadaj_adres_turniejowi()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  BEGIN
    PERFORM nadaj_adres(adres_dla_turnieju(NEW), NEW.id, NULL);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'nadaj_adres_turniejowi(%): %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION nadaj_adres_meczowi()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  BEGIN
    PERFORM nadaj_adres(adres_dla_meczu(NEW), NULL, NEW.id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'nadaj_adres_meczowi(%): %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_nadaj_adres_turniejowi ON turnieje;
CREATE TRIGGER trg_nadaj_adres_turniejowi AFTER INSERT ON turnieje
  FOR EACH ROW EXECUTE FUNCTION nadaj_adres_turniejowi();

DROP TRIGGER IF EXISTS trg_nadaj_adres_meczowi ON events;
CREATE TRIGGER trg_nadaj_adres_meczowi AFTER INSERT ON events
  FOR EACH ROW EXECUTE FUNCTION nadaj_adres_meczowi();

-- Istniejące obiekty, od najstarszego: pierwszy z danej nazwy i daty dostaje
-- adres bez dopisku. Pętla, nie `SELECT … ORDER BY`: funkcja w liście SELECT
-- liczy się przed sortowaniem, więc kolejność nadawania byłaby przypadkowa.
-- Idempotentne: obiekt z adresem jest pomijany.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT t.* FROM turnieje t
            WHERE NOT EXISTS (SELECT 1 FROM adresy_z_nazwa a WHERE a.turniej_id = t.id)
            ORDER BY t.created_at, t.id LOOP
    PERFORM nadaj_adres(slug_z_tekstu(r.nazwa) || '-' || to_char(r.data_startu, 'DD-MM-YYYY'), r.id, NULL);
  END LOOP;
  FOR r IN SELECT e.id, e.title, e.sport, e.event_date FROM events e
            WHERE NOT EXISTS (SELECT 1 FROM adresy_z_nazwa a WHERE a.event_id = e.id)
            ORDER BY e.created_at, e.id LOOP
    PERFORM nadaj_adres(coalesce(nullif(slug_z_tekstu(r.title), ''), slug_z_tekstu(r.sport))
                        || '-' || to_char(r.event_date, 'DD-MM-YYYY'), NULL, r.id);
  END LOOP;
END $$;


-- ─────────────────────────────────────────────────────────────────────────
-- 178_wspolorganizator_po_emailu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 178_wspolorganizator_po_emailu.sql — organizator dodaje współorganizatora
-- po adresie e-mail.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Turniej w Luboniu (28.11.2026) przygotowuje Bojo, a prowadzić go
-- ma organizator z Lubonia. Uprawnienia współorganizatora (`turniej_osoby`,
-- `moze_edytowac`) istnieją od `145`, ale nie było jak ich nadać: zakładka
-- „Ludzie” jest schowana, a przeglądarka nie może sama szukać kont po e-mailu
-- (`auth.users` jest poza zasięgiem `anon`/`authenticated`). Decyzja
-- właściciela z 2026-11-21: „opcja dodania organizatora po prostu”.
--
-- `dodaj_wspolorganizatora(p_turniej, p_email)`: wołać może organizator
-- turnieju albo admin (`czy_organizator_turnieju()`, 145). Konto szuka się po
-- e-mailu bez rozróżniania wielkości liter. Współorganizator dostaje pełne
-- prawa do prowadzenia (edycja, mecze, drużyny); usunąć turniej i nadawać
-- prawa dalej może tylko organizator (polityki z 145 bez zmian).
--
-- Funkcja zdradza wyłącznie to, czy pod adresem jest konto, i tylko
-- organizatorowi turnieju. Same dokładające zmiany, automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION dodaj_wspolorganizatora(p_turniej uuid, p_email text)
RETURNS TABLE (osoba_id uuid, nazwa text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_organizator_turnieju(p_turniej) THEN
    RAISE EXCEPTION 'Współorganizatora dodaje organizator turnieju.';
  END IF;

  SELECT u.id INTO v_user FROM auth.users u
   WHERE lower(u.email) = lower(btrim(coalesce(p_email, '')))
   LIMIT 1;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Nie ma konta w Bojo z adresem %. Poproś tę osobę, żeby najpierw założyła konto.', btrim(p_email);
  END IF;
  IF EXISTS (SELECT 1 FROM turnieje t WHERE t.id = p_turniej AND t.organizator_id = v_user) THEN
    RAISE EXCEPTION 'Ta osoba już jest organizatorem tego turnieju.';
  END IF;

  INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami, dodany_przez)
  VALUES (p_turniej, v_user, true, true, true, auth.uid())
  ON CONFLICT (turniej_id, user_id) DO UPDATE
    SET moze_edytowac = true, moze_prowadzic = true, moze_zarzadzac_druzynami = true;

  RETURN QUERY
    SELECT v_user, coalesce(nullif(btrim(p.display_name), ''), 'Współorganizator')
      FROM (SELECT 1) x LEFT JOIN profiles p ON p.id = v_user;
END $$;

REVOKE ALL ON FUNCTION dodaj_wspolorganizatora(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dodaj_wspolorganizatora(uuid, text) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 179_turniej_remis_w_tabeli.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 179_turniej_remis_w_tabeli.sql — remis w tabeli: kolejność ustalona przez
-- organizatora i komentarz pod tabelą grupy.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Grupa finałowa „Gramy dla Marysi” (2026-11-21) skończyła się
-- trzema drużynami z identycznym bilansem: 3 pkt, 1:1. Bojo ułożyło je po
-- nazwie i ogłosiło podium 🥇🥈🥉, czyli rozstrzygnięcie, którego nikt nie
-- podjął. Frontend pokazuje dziś takie drużyny ex aequo, a organizator
-- ustala kolejność sam i może dopisać, jak ją rozstrzygnął („karne po
-- meczu”, „losowanie”).
--
-- KOLEJNOŚĆ PRZY GRUPIE, NIE PRZY DRUŻYNIE. `turniej_druzyny.pozycja_recznie`
-- (145) to jedna liczba na drużynę, a drużyna z grupy finałowej ma też swoją
-- pierwotną grupę: 1. miejsce w finałowej przestawiłoby ją w grupie A
-- i mogło zmienić, kto awansował. `turniej_grupy.kolejnosc_reczna` to lista
-- drużyn tej jednej grupy w kolejności wybranej przez organizatora.
--
-- 1. `turniej_grupy.komentarz` (do 300 znaków) i `kolejnosc_reczna uuid[]`.
--    Pisze zarządzający (polityka „Grupy turnieju zarzadza organizator”, 146).
-- 2. `kolejnosc_w_grupie()` (175) uwzględnia `kolejnosc_reczna`, więc drużyny
--    trafiają do grupy finałowej / drabinki w kolejności organizatora.
-- 3. Zmiana `kolejnosc_reczna` od razu przelicza miejsca z grupy
--    (`wypelnij_z_grupy()`); dotąd przeliczała je wyłącznie zmiana meczu.
--
-- Same dokładające zmiany, automatem.
-- ============================================================================

ALTER TABLE turniej_grupy
  ADD COLUMN IF NOT EXISTS komentarz text,
  ADD COLUMN IF NOT EXISTS kolejnosc_reczna uuid[];

ALTER TABLE turniej_grupy DROP CONSTRAINT IF EXISTS turniej_grupy_komentarz_dlugosc;
ALTER TABLE turniej_grupy ADD CONSTRAINT turniej_grupy_komentarz_dlugosc
  CHECK (komentarz IS NULL OR char_length(komentarz) <= 300);

-- Ciało z 175 bez zmian, na końcu kolejność organizatora.
CREATE OR REPLACE FUNCTION kolejnosc_w_grupie(p_grupa uuid)
RETURNS uuid[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_liczone uuid[];
  v_wynik   uuid[];
  v_reszta  uuid[] := '{}';
  v_n       int;
  v_d       uuid;
  v_poz     int;
  i         int;
  j         int := 1;
  v_reczna  uuid[];
BEGIN
  WITH druzyny AS (
    SELECT d.id, d.nazwa, CASE WHEN d.grupa_id = p_grupa THEN d.pozycja_recznie END AS reczna
      FROM turniej_druzyny d
     WHERE d.grupa_id = p_grupa
        OR d.id IN (SELECT m.druzyna_a_id FROM turniej_mecze m WHERE m.grupa_id = p_grupa
                    UNION SELECT m.druzyna_b_id FROM turniej_mecze m WHERE m.grupa_id = p_grupa)
  ), rozegrane AS (
    SELECT m.druzyna_a_id AS dom, m.druzyna_b_id AS gosc, m.wynik_a AS bd, m.wynik_b AS bg, m.zwyciezca_id
      FROM turniej_mecze m
     WHERE m.grupa_id = p_grupa AND m.status IN ('zakonczony','walkower')
       AND m.druzyna_a_id IS NOT NULL AND m.druzyna_b_id IS NOT NULL
  ), strony AS (
    SELECT dom AS druzyna, bd AS zdobyte, bg AS stracone, zwyciezca_id FROM rozegrane
    UNION ALL
    SELECT gosc, bg, bd, zwyciezca_id FROM rozegrane
  ), dorobek AS (
    SELECT dr.id, dr.nazwa,
      coalesce(sum(CASE WHEN s.druzyna IS NULL THEN 0
                        WHEN s.zwyciezca_id = dr.id THEN t.punkty_za_wygrana
                        WHEN s.zwyciezca_id IS NULL THEN t.punkty_za_remis
                        ELSE 0 END), 0) AS punkty,
      coalesce(sum(s.zdobyte), 0) - coalesce(sum(s.stracone), 0) AS roznica,
      coalesce(sum(s.zdobyte), 0) AS zdobyte
    FROM druzyny dr
    JOIN turniej_grupy g ON g.id = p_grupa
    JOIN turnieje t ON t.id = g.turniej_id
    LEFT JOIN strony s ON s.druzyna = dr.id
    GROUP BY dr.id, dr.nazwa
  )
  SELECT array_agg(id ORDER BY punkty DESC, roznica DESC, zdobyte DESC, nazwa)
    INTO v_liczone FROM dorobek;

  v_n := coalesce(array_length(v_liczone, 1), 0);
  IF v_n = 0 THEN RETURN '{}'; END IF;
  v_wynik := array_fill(NULL::uuid, ARRAY[v_n]);

  FOR i IN 1 .. v_n LOOP
    v_d := v_liczone[i];
    SELECT CASE WHEN d.grupa_id = p_grupa THEN d.pozycja_recznie END INTO v_poz
      FROM turniej_druzyny d WHERE d.id = v_d;
    IF v_poz IS NOT NULL AND v_poz BETWEEN 1 AND v_n AND v_wynik[v_poz] IS NULL THEN
      v_wynik[v_poz] := v_d;
    ELSE
      v_reszta := v_reszta || v_d;
    END IF;
  END LOOP;
  FOR i IN 1 .. v_n LOOP
    IF v_wynik[i] IS NULL THEN
      v_wynik[i] := v_reszta[j];
      j := j + 1;
    END IF;
  END LOOP;

  -- 179: kolejność wybrana przez organizatora przy GRUPIE wygrywa z liczoną.
  -- Drużyny z listy (o ile grają w tej grupie) idą pierwsze, w jej
  -- kolejności; reszta za nimi, w kolejności liczonej.
  SELECT g.kolejnosc_reczna INTO v_reczna FROM turniej_grupy g WHERE g.id = p_grupa;
  IF v_reczna IS NOT NULL AND array_length(v_reczna, 1) > 0 THEN
    v_wynik := ARRAY(SELECT x FROM unnest(v_reczna) WITH ORDINALITY u(x, n) WHERE x = ANY(v_wynik) ORDER BY n)
            || ARRAY(SELECT x FROM unnest(v_wynik) WITH ORDINALITY u(x, n) WHERE NOT (x = ANY(v_reczna)) ORDER BY n);
  END IF;
  RETURN v_wynik;
END $$;


GRANT EXECUTE ON FUNCTION kolejnosc_w_grupie(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION przelicz_grupe_po_kolejnosci()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.kolejnosc_reczna IS DISTINCT FROM NEW.kolejnosc_reczna THEN
    PERFORM wypelnij_z_grupy(NEW.id);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_przelicz_grupe_po_kolejnosci ON turniej_grupy;
CREATE TRIGGER trg_przelicz_grupe_po_kolejnosci AFTER UPDATE OF kolejnosc_reczna ON turniej_grupy
  FOR EACH ROW EXECUTE FUNCTION przelicz_grupe_po_kolejnosci();


-- ─────────────────────────────────────────────────────────────────────────
-- 180_turniej_ekran_komunikat.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 180_turniej_ekran_komunikat.sql — ogłoszenie i link (np. zbiórka) na ekranie
-- turnieju na halę.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Ekran na halę (`/turnieje/[id]/ekran`, 2026-11-21) pokazuje
-- wyniki i kod QR do strony turnieju. Turniej charytatywny („Gramy dla
-- Marysi”) ma do powiedzenia jeszcze jedno: na co zbiera i gdzie wpłacić.
-- Organizator wpisuje ogłoszenie i link (zrzutka, strona fundacji) w panelu,
-- a ekran pokazuje tekst i drugi kod QR prowadzący pod ten link.
--
-- W BAZIE, NIE W ADRESIE EKRANU. Ekran wisi na rzutniku podpiętym do
-- laptopa, a organizator chodzi po hali z telefonem: zmiana ogłoszenia
-- („licytacja koszulki o 13:00”) ma dotrzeć na ścianę bez dotykania
-- laptopa. Ekran odświeża dane co 15 s, więc wystarczy zapis w panelu.
--
-- Kolumny w `turnieje`, którą czyta każdy (jak opis i regulamin), a pisze
-- zarządzający turniejem (polityki 145). Link tylko http(s): trafia do kodu
-- QR, który skanuje obcy telefon, więc `javascript:` czy inny schemat nie
-- ma prawa się tam znaleźć.
--
-- Same dokładające zmiany (kolumny i CHECK), automatem.
-- ============================================================================

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS ekran_komunikat text,
  ADD COLUMN IF NOT EXISTS ekran_link text,
  ADD COLUMN IF NOT EXISTS ekran_link_opis text;

ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_ekran_komunikat_dlugosc;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_ekran_komunikat_dlugosc
  CHECK (ekran_komunikat IS NULL OR char_length(ekran_komunikat) <= 280);

ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_ekran_link_http;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_ekran_link_http
  CHECK (ekran_link IS NULL OR (ekran_link ~* '^https?://[^[:space:]]+$' AND char_length(ekran_link) <= 500));

ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_ekran_link_opis_dlugosc;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_ekran_link_opis_dlugosc
  CHECK (ekran_link_opis IS NULL OR char_length(ekran_link_opis) <= 60);


-- ─────────────────────────────────────────────────────────────────────────
-- 181_turniej_link_kapitana.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 181_turniej_link_kapitana.sql — jednorazowy link, przez który kapitan
-- przejmuje drużynę wpisaną przez organizatora.
-- ----------------------------------------------------------------------------
-- DLACZEGO. „Gramy dla Marysi” (2026-11-22): organizator wpisał piętnaście
-- drużyn sam i chce rozesłać kapitanom linki, przez które się zalogują
-- i przejmą drużynę. Link drużyny (`/t/<kod>`) celowo NIE nadaje kapitanatu
-- (172): kapitanem zostawał każdy, komu link przesłano dalej. Dlatego osobny
-- link kapitana z trzema bezpiecznikami:
--   1. Kod w OSOBNEJ tabeli, którą czyta tylko zarządzający drużynami.
--      `turniej_druzyny` czyta każdy (145), więc kolumna tam byłaby jawna
--      tak samo jak kod dołączenia.
--   2. Link działa RAZ: po przejęciu kod znika, więc przesłany dalej nie
--      daje już niczego.
--   3. Drużyny, która ma już kapitana, linkiem nie da się przejąć. Zmiana
--      kapitana zostaje przy organizatorze (`ustaw_kapitana_druzyny`, 172).
--
-- Przejęcie = dołączenie do składu tą samą funkcją co link drużyny
-- (`dolacz_do_druzyny_kodem`, z „to ja” dla wpisu z ręki) + ustawienie
-- `kapitan_id` i flagi `turniej_zawodnicy.kapitan` w jednej transakcji.
--
-- Tabela, polityka i funkcje: same dokładające zmiany, automatem
-- (DELETE siedzi wyłącznie w ciele funkcji).
-- ============================================================================

CREATE TABLE IF NOT EXISTS turniej_kody_kapitana (
  druzyna_id  uuid PRIMARY KEY REFERENCES turniej_druzyny(id) ON DELETE CASCADE,
  turniej_id  uuid NOT NULL REFERENCES turnieje(id) ON DELETE CASCADE,
  kod         text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE turniej_kody_kapitana ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Kody kapitana widzi zarzadzajacy" ON turniej_kody_kapitana;
CREATE POLICY "Kody kapitana widzi zarzadzajacy" ON turniej_kody_kapitana FOR SELECT
  USING (czy_zarzadza_druzynami(turniej_id));
-- Bez polityk INSERT/UPDATE/DELETE: kody nadaje i zużywa wyłącznie funkcja.


-- ── 1. Organizator przygotowuje linki ───────────────────────────────────────
-- Dla każdej drużyny w turnieju BEZ kapitana nadaje kod (albo oddaje już
-- nadany), dla drużyn z kapitanem zwraca NULL i imię kapitana.
CREATE OR REPLACE FUNCTION przygotuj_linki_kapitanow(p_turniej uuid)
RETURNS TABLE (druzyna_id uuid, nazwa text, kod text, kapitan text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  d record;
  v_kod text;
BEGIN
  IF NOT czy_zarzadza_druzynami(p_turniej) THEN
    RAISE EXCEPTION 'Linki dla kapitanów przygotowuje organizator turnieju.';
  END IF;

  FOR d IN
    SELECT td.id, td.kapitan_id FROM turniej_druzyny td
     WHERE td.turniej_id = p_turniej AND td.status IN ('przyjeta', 'rezerwa', 'zgloszona')
  LOOP
    IF d.kapitan_id IS NULL AND NOT EXISTS (SELECT 1 FROM turniej_kody_kapitana k WHERE k.druzyna_id = d.id) THEN
      LOOP
        v_kod := upper(substr(md5(random()::text || clock_timestamp()::text || d.id::text), 1, 8));
        BEGIN
          INSERT INTO turniej_kody_kapitana (druzyna_id, turniej_id, kod) VALUES (d.id, p_turniej, v_kod);
          EXIT;
        EXCEPTION WHEN unique_violation THEN
          -- Powtórzony kod (prawie niemożliwe): losujemy jeszcze raz.
        END;
      END LOOP;
    END IF;
  END LOOP;

  RETURN QUERY
    SELECT td.id, td.nazwa,
           CASE WHEN td.kapitan_id IS NULL THEN k.kod END,
           (SELECT z.imie FROM turniej_zawodnicy z WHERE z.druzyna_id = td.id AND z.kapitan LIMIT 1)
      FROM turniej_druzyny td
      LEFT JOIN turniej_kody_kapitana k ON k.druzyna_id = td.id
     WHERE td.turniej_id = p_turniej AND td.status IN ('przyjeta', 'rezerwa', 'zgloszona')
     ORDER BY td.nazwa;
END $$;

GRANT EXECUTE ON FUNCTION przygotuj_linki_kapitanow(uuid) TO authenticated;


-- ── 2. Strona linku: co to za drużyna (także przed zalogowaniem) ────────────
-- Zwraca kod dołączenia, żeby strona pokazała wolne wpisy składu („to ja”).
-- Kapitan i tak dostaje go razem z drużyną, więc nic tu nie wycieka.
CREATE OR REPLACE FUNCTION druzyna_po_kodzie_kapitana(p_kod text)
RETURNS TABLE (druzyna_id uuid, nazwa text, turniej_id uuid, turniej_nazwa text,
               kod_dolaczenia text, ma_kapitana boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT td.id, td.nazwa, t.id, t.nazwa, td.kod_dolaczenia, td.kapitan_id IS NOT NULL
    FROM turniej_kody_kapitana k
    JOIN turniej_druzyny td ON td.id = k.druzyna_id
    JOIN turnieje t ON t.id = td.turniej_id
   WHERE k.kod = upper(trim(p_kod));
$$;

GRANT EXECUTE ON FUNCTION druzyna_po_kodzie_kapitana(text) TO anon, authenticated;


-- ── 3. Kapitan przejmuje drużynę ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION przejmij_druzyne_kapitanem(
  p_kod         text,
  p_zawodnik_id uuid DEFAULT NULL,
  p_imie        text DEFAULT NULL
)
RETURNS TABLE (druzyna_id uuid, turniej_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_kod      turniej_kody_kapitana%ROWTYPE;
  v_druzyna  turniej_druzyny%ROWTYPE;
  v_zawodnik uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby przejąć drużynę.';
  END IF;

  SELECT * INTO v_kod FROM turniej_kody_kapitana k WHERE k.kod = upper(trim(p_kod)) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ten link kapitana już nie działa. Poproś organizatora o nowy.';
  END IF;

  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = v_kod.druzyna_id FOR UPDATE;
  IF v_druzyna.kapitan_id IS NOT NULL AND v_druzyna.kapitan_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Ta drużyna ma już kapitana. Zmienić go może organizator turnieju.';
  END IF;

  -- Do składu tą samą drogą co link drużyny: „to ja” albo nowy zawodnik,
  -- z jej sprawdzeniami (turniej otwarty, limit składu, jedna drużyna na osobę).
  SELECT j.zawodnik_id INTO v_zawodnik
    FROM dolacz_do_druzyny_kodem(v_druzyna.kod_dolaczenia, false, p_zawodnik_id, p_imie) j;

  UPDATE turniej_zawodnicy z SET kapitan = (z.id = v_zawodnik)
   WHERE z.druzyna_id = v_druzyna.id AND z.kapitan IS DISTINCT FROM (z.id = v_zawodnik);
  UPDATE turniej_druzyny d SET kapitan_id = auth.uid() WHERE d.id = v_druzyna.id;

  -- Link jednorazowy: przesłany dalej nie da już niczego.
  DELETE FROM turniej_kody_kapitana k WHERE k.druzyna_id = v_druzyna.id;

  RETURN QUERY SELECT v_druzyna.id, v_druzyna.turniej_id;
END $$;

GRANT EXECUTE ON FUNCTION przejmij_druzyne_kapitanem(text, uuid, text) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 182_turniej_zegar_meczu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 182_turniej_zegar_meczu.sql — zegar meczu sterowany przez prowadzącego:
-- start, pauza, koniec połowy, koniec meczu.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Zegar meczu turnieju liczył od `rozpoczety_at`, czyli ruszał
-- w chwili kliknięcia „Prowadź mecz na żywo” i nie dał się zatrzymać
-- (zgłoszenie właściciela 2026-11-22). Na hali mecz zaczyna się, gdy sędzia
-- gwiżdże, bywa przerywany (kontuzja, piłka na trybunach) i ma dwie połowy.
--
-- Stan zegara w trzech kolumnach meczu, bo widzą go także ekran na halę
-- i panel organizatora (inne urządzenia):
--   zegar_od      kiedy ruszył bieżący odcinek gry; NULL = zegar stoi,
--   zegar_sekundy sekundy zebrane w bieżącej połowie przed `zegar_od`,
--   polowa        1 albo 2.
-- Czas gry = zegar_sekundy + (now() - zegar_od, gdy biegnie).
-- `rozpoczety_at` zostaje: to chwila wejścia meczu w tryb na żywo (alerty
-- „mecz trwa za długo”, kolejność).
--
-- Pisze ten sam, kto prowadzi mecz (polityka „Mecz aktualizuje kto go
-- prowadzi”, 146). Same dokładające zmiany, automatem.
-- ============================================================================

ALTER TABLE turniej_mecze
  ADD COLUMN IF NOT EXISTS zegar_od      timestamptz,
  ADD COLUMN IF NOT EXISTS zegar_sekundy integer  NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS polowa        smallint NOT NULL DEFAULT 1;

ALTER TABLE turniej_mecze DROP CONSTRAINT IF EXISTS turniej_mecze_zegar_sekundy_nieujemne;
ALTER TABLE turniej_mecze ADD CONSTRAINT turniej_mecze_zegar_sekundy_nieujemne CHECK (zegar_sekundy >= 0);
ALTER TABLE turniej_mecze DROP CONSTRAINT IF EXISTS turniej_mecze_polowa_1_2;
ALTER TABLE turniej_mecze ADD CONSTRAINT turniej_mecze_polowa_1_2 CHECK (polowa IN (1, 2));


-- ─────────────────────────────────────────────────────────────────────────
-- 183_turniej_przekaz_organizacje.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 183_turniej_przekaz_organizacje.sql — organizator przekazuje turniej
-- współorganizatorowi.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Turniej „Gramy dla Marysi” przygotowało Bojo, więc na stronie
-- stoi „Organizuje Franek Pudełko”, a organizuje ktoś inny (prośba właściciela
-- z 2026-11-22). Do tej pory zmiana organizatora szła wyłącznie skryptem
-- w SQL Editorze (`supabase/zadania/turniej-marysi-organizator.sql`).
--
-- `przekaz_organizacje_turnieju(p_turniej, p_user)`: woła organizator albo
-- admin (`czy_organizator_turnieju()`, 145). Nowy organizator musi już być
-- współorganizatorem (178), więc nie da się oddać turnieju przypadkowemu
-- kontu. Zamiana miejsc: nowy organizator wychodzi z `turniej_osoby`,
-- dotychczasowy do niej wchodzi z pełnymi prawami, więc nikt nie traci
-- dostępu w dniu turnieju. Funkcję da się puścić drugi raz bez szkody.
-- Same dokładające zmiany, automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION przekaz_organizacje_turnieju(p_turniej uuid, p_user uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_stary uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_organizator_turnieju(p_turniej) THEN
    RAISE EXCEPTION 'Organizację przekazuje organizator turnieju.';
  END IF;
  SELECT organizator_id INTO v_stary FROM turnieje WHERE id = p_turniej FOR UPDATE;
  IF v_stary IS NULL THEN RAISE EXCEPTION 'Nie ma takiego turnieju.'; END IF;
  IF v_stary = p_user THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM turniej_osoby WHERE turniej_id = p_turniej AND user_id = p_user) THEN
    RAISE EXCEPTION 'Najpierw dodaj tę osobę jako współorganizatora.';
  END IF;

  INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami, dodany_przez)
  VALUES (p_turniej, v_stary, true, true, true, auth.uid())
  ON CONFLICT (turniej_id, user_id) DO UPDATE
    SET moze_edytowac = true, moze_prowadzic = true, moze_zarzadzac_druzynami = true;
  UPDATE turnieje SET organizator_id = p_user WHERE id = p_turniej;
  DELETE FROM turniej_osoby WHERE turniej_id = p_turniej AND user_id = p_user;
END $$;

REVOKE ALL ON FUNCTION przekaz_organizacje_turnieju(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION przekaz_organizacje_turnieju(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 184_turniej_obserwujacy.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 184_turniej_obserwujacy.sql — „Obserwuj turniej”.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Prośba właściciela z 2026-11-22: turniej ma być widoczny na koncie
-- („Moje”) u każdego, kto w nim gra, a kibic, rodzic albo zawodnik bez
-- drużyny ma móc go obserwować, żeby nie szukać linku na WhatsAppie w dniu
-- turnieju. Lista „moich” turniejów bierze się z czterech źródeł:
-- organizator (`turnieje`), współorganizator (`turniej_osoby`), zawodnik
-- (`turniej_zawodnicy`) i obserwujący (ta tabela).
--
-- Obserwowanie to prywatna sprawa użytkownika: każdy widzi i zmienia tylko
-- swoje wiersze. Organizator nie dostaje listy obserwujących (nie było takiej
-- potrzeby, a to dane o tym, kto czego szuka). Same dokładające zmiany,
-- automatem.
-- ============================================================================

CREATE TABLE IF NOT EXISTS turniej_obserwujacy (
  turniej_id uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (turniej_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_turniej_obserwujacy_user ON turniej_obserwujacy (user_id);

ALTER TABLE turniej_obserwujacy ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Obserwowane czyta wlasciciel" ON turniej_obserwujacy;
CREATE POLICY "Obserwowane czyta wlasciciel" ON turniej_obserwujacy FOR SELECT
  TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Obserwuj sam" ON turniej_obserwujacy;
CREATE POLICY "Obserwuj sam" ON turniej_obserwujacy FOR INSERT
  TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Przestan obserwowac sam" ON turniej_obserwujacy;
CREATE POLICY "Przestan obserwowac sam" ON turniej_obserwujacy FOR DELETE
  TO authenticated USING (user_id = auth.uid());

GRANT SELECT, INSERT, DELETE ON turniej_obserwujacy TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 185_turniej_prowadzacy_meczow.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 185_turniej_prowadzacy_meczow.sql — rola „Prowadzący mecze”.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Prośba właściciela z 2026-11-25: osoba przy stoliku na hali
-- startuje mecze i wpisuje wyniki, a organizator nie musi jej dawać swojego
-- konta ani pełnych praw współorganizatora. Uprawnienie `moze_prowadzic`
-- istnieje od 145 i `czy_prowadzi_mecz()` (146) już je honoruje przy meczach,
-- zdarzeniach (147) i następnym meczu (155). Brakowało dwóch rzeczy:
--
-- 1. `dodaj_osobe_turnieju(p_turniej, p_email, p_rola)`: organizator dodaje
--    po e-mailu współorganizatora ('wspolorganizator', jak 178) albo
--    prowadzącego ('prowadzacy': tylko `moze_prowadzic`). Ponowne dodanie tej
--    samej osoby ustawia jej rolę na nowo, także w dół.
-- 2. `cofnij_wynik_meczu()` (175) wpuszcza prowadzącego: poprawka pomyłki przy
--    stoliku nie może czekać na organizatora. Przy okazji zeruje zegar (182),
--    inaczej poprawiany mecz startował z czasem z pierwszego podejścia.
--
-- Prowadzący NIE zmienia ustawień, drużyn, terminarza, przerw ani statusu
-- turnieju: tego pilnują polityki `czy_zarzadza_turniejem()` bez zmian.
-- Same dokładające zmiany, automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION dodaj_osobe_turnieju(p_turniej uuid, p_email text, p_rola text)
RETURNS TABLE (osoba_id uuid, nazwa text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid;
  v_pelne boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_organizator_turnieju(p_turniej) THEN
    RAISE EXCEPTION 'Osoby do turnieju dodaje organizator turnieju.';
  END IF;
  IF p_rola NOT IN ('wspolorganizator', 'prowadzacy') THEN
    RAISE EXCEPTION 'Nieznana rola: %.', p_rola;
  END IF;
  v_pelne := p_rola = 'wspolorganizator';

  SELECT u.id INTO v_user FROM auth.users u
   WHERE lower(u.email) = lower(btrim(coalesce(p_email, '')))
   LIMIT 1;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Nie ma konta w Bojo z adresem %. Poproś tę osobę, żeby najpierw założyła konto.', btrim(p_email);
  END IF;
  IF EXISTS (SELECT 1 FROM turnieje t WHERE t.id = p_turniej AND t.organizator_id = v_user) THEN
    RAISE EXCEPTION 'Ta osoba już jest organizatorem tego turnieju.';
  END IF;

  INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami, dodany_przez)
  VALUES (p_turniej, v_user, v_pelne, true, v_pelne, auth.uid())
  ON CONFLICT (turniej_id, user_id) DO UPDATE
    SET moze_edytowac = v_pelne, moze_prowadzic = true, moze_zarzadzac_druzynami = v_pelne;

  RETURN QUERY
    SELECT v_user, coalesce(nullif(btrim(p.display_name), ''), 'Bez nazwy')
      FROM (SELECT 1) x LEFT JOIN profiles p ON p.id = v_user;
END $$;

REVOKE ALL ON FUNCTION dodaj_osobe_turnieju(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dodaj_osobe_turnieju(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION cofnij_wynik_meczu(p_mecz uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_mecz     turniej_mecze%ROWTYPE;
  v_zalezny  int;
BEGIN
  SELECT * INTO v_mecz FROM turniej_mecze m WHERE m.id = p_mecz;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono meczu.';
  END IF;
  -- 185: poprawia też prowadzący mecze (wcześniej tylko zarządzający).
  IF NOT czy_prowadzi_mecz(p_mecz) THEN
    RAISE EXCEPTION 'Wynik poprawia organizator albo prowadzący mecze.';
  END IF;
  IF v_mecz.status NOT IN ('zakonczony','walkower') THEN
    RAISE EXCEPTION 'Ten mecz nie ma jeszcze wyniku do poprawienia.';
  END IF;
  IF czy_wolny_los(v_mecz) THEN
    RAISE EXCEPTION 'Wolnego losu nie da się poprawić: nikt w nim nie grał.';
  END IF;

  -- Mecz zależny, który już ruszył, blokuje poprawę: przepięcie drużyny
  -- w rozegranym meczu zmieniłoby historię bez wiedzy grających.
  SELECT min(z.numer) INTO v_zalezny
    FROM turniej_mecze z
   WHERE z.status <> 'zaplanowany'
     AND (z.zrodlo_a_mecz_id = p_mecz OR z.zrodlo_b_mecz_id = p_mecz
          OR (v_mecz.grupa_id IS NOT NULL
              AND (z.zrodlo_a_grupa_id = v_mecz.grupa_id OR z.zrodlo_b_grupa_id = v_mecz.grupa_id)));
  IF v_zalezny IS NOT NULL THEN
    RAISE EXCEPTION 'Mecz M% zależy od tego wyniku i już się zaczął. Najpierw popraw tamten mecz.', v_zalezny;
  END IF;

  DELETE FROM turniej_zdarzenia zd WHERE zd.mecz_id = p_mecz;

  UPDATE turniej_mecze m SET
    status = 'zaplanowany', wynik_a = 0, wynik_b = 0, wynik_recznie = false,
    karne_a = NULL, karne_b = NULL, zwyciezca_id = NULL, walkower_dla = NULL,
    mvp_zawodnik_id = NULL, zakonczony_at = NULL, rozpoczety_at = NULL, sety = NULL,
    zegar_od = NULL, zegar_sekundy = 0, polowa = 1
   WHERE m.id = p_mecz;

  -- Zwycięzca/przegrany tego meczu znika z kolejnej rundy. Miejsca z grupy
  -- czyści `wypelnij_z_grupy()` wołane wyzwalaczem po zmianie statusu.
  UPDATE turniej_mecze m SET druzyna_a_id = NULL
   WHERE m.zrodlo_a_mecz_id = p_mecz AND m.status = 'zaplanowany';
  UPDATE turniej_mecze m SET druzyna_b_id = NULL
   WHERE m.zrodlo_b_mecz_id = p_mecz AND m.status = 'zaplanowany';
END $$;

GRANT EXECUTE ON FUNCTION cofnij_wynik_meczu(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 186_turniej_prosby_do_druzyny.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 186_turniej_prosby_do_druzyny.sql — prośby gracza do kapitana drużyny.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Prośba właściciela z 2026-11-25: gracz, który nie ma linku do
-- drużyny (`/t/…`, 171/172), nie miał jak się do niej dostać. Trzy prośby,
-- każda z powiadomieniem i jednym kliknięciem „Przyjmij” albo „Odrzuć”:
--
--   'dolaczenie' — „Poproś o dołączenie”: po przyjęciu nowy wiersz składu
--                  z kontem gracza (imię z prośby albo z profilu),
--   'to_ja'      — „To ja” przy zawodniku dopisanym BEZ konta: po przyjęciu
--                  wiersz dostaje `user_id` gracza (gole i kartki trafiają do
--                  jego profilu),
--   'kapitan'    — „Chcę być kapitanem” drużyny BEZ kapitana: decyduje
--                  organizator; po przyjęciu gracz jest w składzie i kapitanem.
--
-- Kto rozpatruje: 'dolaczenie' i 'to_ja' kapitan drużyny albo zarządzający
-- turniejem (`czy_kapitan_druzyny()` z 145 obejmuje obu); 'kapitan' tylko
-- zarządzający (`czy_zarzadza_druzynami()`). Powiadomienie idzie do kapitana,
-- a gdy drużyna go nie ma, do organizatora.
--
-- Link drużyny `/t/…` zostaje bez zmian: kto go dostał od kapitana, dołącza
-- od razu. Prośba jest drogą dla tych, którzy linku nie mają.
-- Same dokładające zmiany, automatem.
-- ============================================================================

CREATE TABLE IF NOT EXISTS turniej_prosby (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turniej_id     uuid NOT NULL REFERENCES turnieje ON DELETE CASCADE,
  druzyna_id     uuid NOT NULL REFERENCES turniej_druzyny ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  typ            text NOT NULL CHECK (typ IN ('dolaczenie', 'to_ja', 'kapitan')),
  zawodnik_id    uuid REFERENCES turniej_zawodnicy ON DELETE CASCADE,
  imie           text CHECK (imie IS NULL OR char_length(imie) BETWEEN 1 AND 60),
  status         text NOT NULL DEFAULT 'czeka' CHECK (status IN ('czeka', 'przyjeta', 'odrzucona')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  rozpatrzona_at timestamptz,
  rozpatrzyl     uuid REFERENCES auth.users ON DELETE SET NULL,
  CHECK (typ <> 'to_ja' OR zawodnik_id IS NOT NULL)
);

-- Jedna czekająca prośba danego rodzaju od osoby do drużyny.
CREATE UNIQUE INDEX IF NOT EXISTS idx_turniej_prosba_czeka
  ON turniej_prosby (druzyna_id, user_id, typ) WHERE status = 'czeka';
CREATE INDEX IF NOT EXISTS idx_turniej_prosby_turniej ON turniej_prosby (turniej_id) WHERE status = 'czeka';

ALTER TABLE turniej_prosby ENABLE ROW LEVEL SECURITY;

-- Czyta autor prośby, kapitan drużyny i zarządzający turniejem. Zapis
-- WYŁĄCZNIE przez funkcje niżej: bez polityk INSERT/UPDATE/DELETE.
DROP POLICY IF EXISTS "Prosby czyta autor i kapitan" ON turniej_prosby;
CREATE POLICY "Prosby czyta autor i kapitan" ON turniej_prosby FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR czy_kapitan_druzyny(druzyna_id));

GRANT SELECT ON turniej_prosby TO authenticated;


-- ── Złożenie prośby ─────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION zloz_prosbe_do_druzyny(
  p_druzyna uuid, p_typ text, p_zawodnik uuid DEFAULT NULL, p_imie text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_druzyna turniej_druzyny%ROWTYPE;
  v_turniej turnieje%ROWTYPE;
  v_inna    turniej_druzyny%ROWTYPE;
  v_id      uuid;
  v_kto     text;
  v_odbiorca uuid;
  v_tytul   text;
  v_tresc   text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby wysłać prośbę.';
  END IF;
  IF p_typ NOT IN ('dolaczenie', 'to_ja', 'kapitan') THEN
    RAISE EXCEPTION 'Nieznany rodzaj prośby: %.', p_typ;
  END IF;

  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = p_druzyna;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie znaleziono drużyny.'; END IF;
  SELECT * INTO v_turniej FROM turnieje t WHERE t.id = v_druzyna.turniej_id;
  IF v_turniej.status IN ('zakonczony', 'odwolany') THEN
    RAISE EXCEPTION 'Ten turniej jest już zamknięty.';
  END IF;
  IF v_druzyna.status IN ('odrzucona', 'wycofana') THEN
    RAISE EXCEPTION 'Ta drużyna nie bierze udziału w turnieju.';
  END IF;

  -- Jedna drużyna na osobę w turnieju (jak `dolacz_do_druzyny_kodem`, 172).
  SELECT d.* INTO v_inna
    FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
   WHERE z.turniej_id = v_turniej.id AND z.user_id = auth.uid();
  IF FOUND AND (p_typ <> 'kapitan' OR v_inna.id <> v_druzyna.id) THEN
    IF v_inna.id = v_druzyna.id THEN
      RAISE EXCEPTION 'Już grasz w tej drużynie.';
    END IF;
    RAISE EXCEPTION 'Grasz już w tym turnieju w drużynie %.', v_inna.nazwa;
  END IF;

  IF p_typ = 'to_ja' AND NOT EXISTS (
    SELECT 1 FROM turniej_zawodnicy z
     WHERE z.id = p_zawodnik AND z.druzyna_id = v_druzyna.id AND z.user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'To miejsce w składzie jest już przypisane do konta.';
  END IF;
  IF p_typ = 'kapitan' AND v_druzyna.kapitan_id IS NOT NULL THEN
    RAISE EXCEPTION 'Ta drużyna ma już kapitana.';
  END IF;

  IF EXISTS (SELECT 1 FROM turniej_prosby p
              WHERE p.druzyna_id = v_druzyna.id AND p.user_id = auth.uid()
                AND p.typ = p_typ AND p.status = 'czeka') THEN
    RAISE EXCEPTION 'Twoja prośba już czeka na decyzję.';
  END IF;

  INSERT INTO turniej_prosby (turniej_id, druzyna_id, user_id, typ, zawodnik_id, imie)
  VALUES (v_turniej.id, v_druzyna.id, auth.uid(), p_typ,
          CASE WHEN p_typ = 'to_ja' THEN p_zawodnik END,
          NULLIF(left(btrim(coalesce(p_imie, '')), 60), ''))
  RETURNING id INTO v_id;

  -- Powiadomienie: kapitan, a bez kapitana (i zawsze przy 'kapitan')
  -- organizator.
  SELECT coalesce(NULLIF(btrim(p.display_name), ''), 'Gracz') INTO v_kto
    FROM profiles p WHERE p.id = auth.uid();
  v_kto := coalesce(v_kto, 'Gracz');
  v_odbiorca := CASE WHEN p_typ = 'kapitan' OR v_druzyna.kapitan_id IS NULL
                     THEN v_turniej.organizator_id ELSE v_druzyna.kapitan_id END;
  v_tytul := CASE p_typ
    WHEN 'dolaczenie' THEN v_kto || ' chce dołączyć do drużyny'
    WHEN 'to_ja' THEN v_kto || ' mówi, że jest w składzie'
    ELSE v_kto || ' chce być kapitanem' END;
  v_tresc := CASE p_typ
    WHEN 'to_ja' THEN v_druzyna.nazwa || ': „' || (SELECT z.imie FROM turniej_zawodnicy z WHERE z.id = p_zawodnik) || '” to ' || v_kto || '?'
    ELSE v_druzyna.nazwa || ' · ' || v_turniej.nazwa END;
  IF v_odbiorca IS NOT NULL AND v_odbiorca <> auth.uid() THEN
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (v_odbiorca, 'turniej_prosba_do_druzyny', v_tytul, v_tresc, v_turniej.id);
  END IF;

  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION zloz_prosbe_do_druzyny(uuid, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION zloz_prosbe_do_druzyny(uuid, text, uuid, text) TO authenticated;


-- ── Decyzja ─────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION rozpatrz_prosbe_do_druzyny(p_prosba uuid, p_przyjmij boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_p       turniej_prosby%ROWTYPE;
  v_druzyna turniej_druzyny%ROWTYPE;
  v_turniej turnieje%ROWTYPE;
  v_ile     int;
  v_imie    text;
  v_zawodnik uuid;
  v_zmienione int;
BEGIN
  SELECT * INTO v_p FROM turniej_prosby p WHERE p.id = p_prosba FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie znaleziono prośby.'; END IF;
  IF v_p.status <> 'czeka' THEN RAISE EXCEPTION 'Ta prośba jest już rozpatrzona.'; END IF;

  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = v_p.druzyna_id;
  SELECT * INTO v_turniej FROM turnieje t WHERE t.id = v_p.turniej_id;

  IF v_p.typ = 'kapitan' THEN
    IF NOT czy_zarzadza_druzynami(v_p.turniej_id) THEN
      RAISE EXCEPTION 'O kapitanie decyduje organizator turnieju.';
    END IF;
  ELSIF NOT czy_kapitan_druzyny(v_p.druzyna_id) THEN
    RAISE EXCEPTION 'Prośbę rozpatruje kapitan drużyny albo organizator.';
  END IF;

  IF p_przyjmij THEN
    -- Gracz w międzyczasie dołączył gdzie indziej? Wtedy nie dublujemy.
    IF EXISTS (SELECT 1 FROM turniej_zawodnicy z
                WHERE z.turniej_id = v_p.turniej_id AND z.user_id = v_p.user_id
                  AND z.druzyna_id <> v_p.druzyna_id) THEN
      RAISE EXCEPTION 'Ta osoba gra już w innej drużynie tego turnieju.';
    END IF;

    SELECT z.id INTO v_zawodnik FROM turniej_zawodnicy z
     WHERE z.druzyna_id = v_p.druzyna_id AND z.user_id = v_p.user_id;

    IF v_zawodnik IS NULL AND v_p.typ = 'to_ja' THEN
      UPDATE turniej_zawodnicy z SET user_id = v_p.user_id
       WHERE z.id = v_p.zawodnik_id AND z.user_id IS NULL
       RETURNING z.id INTO v_zawodnik;
      IF v_zawodnik IS NULL THEN
        RAISE EXCEPTION 'To miejsce w składzie jest już przypisane do konta.';
      END IF;
    ELSIF v_zawodnik IS NULL THEN
      SELECT count(*) INTO v_ile FROM turniej_zawodnicy z WHERE z.druzyna_id = v_p.druzyna_id;
      IF v_ile >= v_turniej.max_zawodnikow THEN
        RAISE EXCEPTION 'Skład jest pełny (% osób).', v_turniej.max_zawodnikow;
      END IF;
      v_imie := v_p.imie;
      IF v_imie IS NULL THEN
        SELECT coalesce(NULLIF(btrim(p.display_name), ''), 'Zawodnik') INTO v_imie
          FROM profiles p WHERE p.id = v_p.user_id;
      END IF;
      INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, user_id, imie)
      VALUES (v_p.druzyna_id, v_p.turniej_id, v_p.user_id, left(coalesce(v_imie, 'Zawodnik'), 60))
      RETURNING id INTO v_zawodnik;
    END IF;

    IF v_p.typ = 'kapitan' THEN
      IF v_druzyna.kapitan_id IS NOT NULL AND v_druzyna.kapitan_id <> v_p.user_id THEN
        RAISE EXCEPTION 'Ta drużyna ma już kapitana.';
      END IF;
      UPDATE turniej_zawodnicy z SET kapitan = (z.id = v_zawodnik)
       WHERE z.druzyna_id = v_p.druzyna_id AND z.kapitan IS DISTINCT FROM (z.id = v_zawodnik);
      UPDATE turniej_druzyny d SET kapitan_id = v_p.user_id WHERE d.id = v_p.druzyna_id;
    END IF;
  END IF;

  UPDATE turniej_prosby p
     SET status = CASE WHEN p_przyjmij THEN 'przyjeta' ELSE 'odrzucona' END,
         rozpatrzona_at = now(), rozpatrzyl = auth.uid()
   WHERE p.id = p_prosba;
  GET DIAGNOSTICS v_zmienione = ROW_COUNT;

  -- Pozostałe czekające prośby tej osoby w tym turnieju tracą sens po
  -- przyjęciu (jedna drużyna na osobę), poza prośbą o kapitana tej drużyny.
  IF p_przyjmij THEN
    UPDATE turniej_prosby p SET status = 'odrzucona', rozpatrzona_at = now(), rozpatrzyl = auth.uid()
     WHERE p.turniej_id = v_p.turniej_id AND p.user_id = v_p.user_id AND p.status = 'czeka'
       AND p.druzyna_id <> v_p.druzyna_id;
  END IF;

  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  VALUES (v_p.user_id, 'turniej_prosba_rozpatrzona',
          CASE WHEN p_przyjmij THEN
            CASE v_p.typ WHEN 'kapitan' THEN 'Jesteś kapitanem drużyny ' || v_druzyna.nazwa
                         ELSE 'Jesteś w składzie drużyny ' || v_druzyna.nazwa END
          ELSE 'Prośba do drużyny ' || v_druzyna.nazwa || ' nie została przyjęta' END,
          v_turniej.nazwa, v_p.turniej_id);
END $$;

REVOKE ALL ON FUNCTION rozpatrz_prosbe_do_druzyny(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rozpatrz_prosbe_do_druzyny(uuid, boolean) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 187_turniej_wycofanie_i_nazwa_druzyny.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 187_turniej_wycofanie_i_nazwa_druzyny.sql — kapitan nie wycofuje drużyny
-- sam, a nazwę zmienia tylko do momentu ustalonego przez organizatora.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Uwagi właściciela z 2026-11-25: „za łatwo można wycofać drużynę”
-- i „zmiana nazwy drużyny nie powinna być możliwa po jakimś momencie”.
-- Do tego przycisk „Wycofaj drużynę” u kapitana NIC nie robił: kasowanie
-- drużyny przepuszcza tylko `czy_zarzadza_druzynami()` (145), więc DELETE
-- kapitana dotykał zera wierszy, a aplikacja i tak pokazywała „Drużyna
-- wycofana”.
--
-- 1. `turnieje.kapitan_zmienia_nazwe`: 'do_zamkniecia_zapisow' (domyślnie),
--    'zawsze' albo 'nigdy'. Pilnuje tego wyzwalacz, nie interfejs: kapitan,
--    który nie zarządza turniejem, dostaje błąd przy zmianie nazwy po czasie.
-- 2. Prośba 'wycofanie' w `turniej_prosby` (186): kapitan prosi, organizator
--    decyduje; po przyjęciu drużyna dostaje status 'wycofana' (nie znika,
--    zostaje w historii terminarza).
--
-- Same dokładające zmiany (CHECK poszerzony, nie zawężony), automatem.
-- ============================================================================

ALTER TABLE turnieje ADD COLUMN IF NOT EXISTS kapitan_zmienia_nazwe text NOT NULL DEFAULT 'do_zamkniecia_zapisow';
DO $$ BEGIN
  ALTER TABLE turnieje ADD CONSTRAINT turnieje_kapitan_zmienia_nazwe_check
    CHECK (kapitan_zmienia_nazwe IN ('do_zamkniecia_zapisow', 'zawsze', 'nigdy'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION pilnuj_nazwy_druzyny()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_t turnieje%ROWTYPE;
BEGIN
  IF NEW.nazwa IS NOT DISTINCT FROM OLD.nazwa OR auth.uid() IS NULL
     OR czy_zarzadza_druzynami(NEW.turniej_id) THEN
    RETURN NEW;
  END IF;
  SELECT * INTO v_t FROM turnieje t WHERE t.id = NEW.turniej_id;
  IF v_t.kapitan_zmienia_nazwe = 'nigdy'
     OR (v_t.kapitan_zmienia_nazwe = 'do_zamkniecia_zapisow' AND v_t.status NOT IN ('szkic', 'zapisy')) THEN
    RAISE EXCEPTION 'Nazwy drużyny nie da się już zmienić. Napisz do organizatora turnieju.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_pilnuj_nazwy_druzyny ON turniej_druzyny;
CREATE TRIGGER trg_pilnuj_nazwy_druzyny BEFORE UPDATE OF nazwa ON turniej_druzyny
  FOR EACH ROW EXECUTE FUNCTION pilnuj_nazwy_druzyny();

-- Prośba o wycofanie: poszerzenie listy typów z 186.
ALTER TABLE turniej_prosby DROP CONSTRAINT IF EXISTS turniej_prosby_typ_check;
ALTER TABLE turniej_prosby ADD CONSTRAINT turniej_prosby_typ_check
  CHECK (typ IN ('dolaczenie', 'to_ja', 'kapitan', 'wycofanie'));

CREATE OR REPLACE FUNCTION zloz_prosbe_do_druzyny(
  p_druzyna uuid, p_typ text, p_zawodnik uuid DEFAULT NULL, p_imie text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_druzyna turniej_druzyny%ROWTYPE;
  v_turniej turnieje%ROWTYPE;
  v_inna    turniej_druzyny%ROWTYPE;
  v_id      uuid;
  v_kto     text;
  v_odbiorca uuid;
  v_tytul   text;
  v_tresc   text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby wysłać prośbę.';
  END IF;
  IF p_typ NOT IN ('dolaczenie', 'to_ja', 'kapitan', 'wycofanie') THEN
    RAISE EXCEPTION 'Nieznany rodzaj prośby: %.', p_typ;
  END IF;

  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = p_druzyna;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie znaleziono drużyny.'; END IF;
  SELECT * INTO v_turniej FROM turnieje t WHERE t.id = v_druzyna.turniej_id;
  IF v_turniej.status IN ('zakonczony', 'odwolany') THEN
    RAISE EXCEPTION 'Ten turniej jest już zamknięty.';
  END IF;
  IF v_druzyna.status IN ('odrzucona', 'wycofana') THEN
    RAISE EXCEPTION 'Ta drużyna nie bierze udziału w turnieju.';
  END IF;

  -- 187: prośbę o wycofanie składa wyłącznie kapitan tej drużyny, do
  -- organizatora. Kapitan nie wycofuje drużyny sam.
  IF p_typ = 'wycofanie' THEN
    IF v_druzyna.kapitan_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'O wycofanie drużyny prosi jej kapitan.';
    END IF;
  ELSE
  -- Jedna drużyna na osobę w turnieju (jak `dolacz_do_druzyny_kodem`, 172).
  SELECT d.* INTO v_inna
    FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
   WHERE z.turniej_id = v_turniej.id AND z.user_id = auth.uid();
  IF FOUND AND (p_typ <> 'kapitan' OR v_inna.id <> v_druzyna.id) THEN
    IF v_inna.id = v_druzyna.id THEN
      RAISE EXCEPTION 'Już grasz w tej drużynie.';
    END IF;
    RAISE EXCEPTION 'Grasz już w tym turnieju w drużynie %.', v_inna.nazwa;
  END IF;

  IF p_typ = 'to_ja' AND NOT EXISTS (
    SELECT 1 FROM turniej_zawodnicy z
     WHERE z.id = p_zawodnik AND z.druzyna_id = v_druzyna.id AND z.user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'To miejsce w składzie jest już przypisane do konta.';
  END IF;
  IF p_typ = 'kapitan' AND v_druzyna.kapitan_id IS NOT NULL THEN
    RAISE EXCEPTION 'Ta drużyna ma już kapitana.';
  END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM turniej_prosby p
              WHERE p.druzyna_id = v_druzyna.id AND p.user_id = auth.uid()
                AND p.typ = p_typ AND p.status = 'czeka') THEN
    RAISE EXCEPTION 'Twoja prośba już czeka na decyzję.';
  END IF;

  INSERT INTO turniej_prosby (turniej_id, druzyna_id, user_id, typ, zawodnik_id, imie)
  VALUES (v_turniej.id, v_druzyna.id, auth.uid(), p_typ,
          CASE WHEN p_typ = 'to_ja' THEN p_zawodnik END,
          NULLIF(left(btrim(coalesce(p_imie, '')), 60), ''))
  RETURNING id INTO v_id;

  -- Powiadomienie: kapitan, a bez kapitana (i zawsze przy 'kapitan')
  -- organizator.
  SELECT coalesce(NULLIF(btrim(p.display_name), ''), 'Gracz') INTO v_kto
    FROM profiles p WHERE p.id = auth.uid();
  v_kto := coalesce(v_kto, 'Gracz');
  v_odbiorca := CASE WHEN p_typ IN ('kapitan', 'wycofanie') OR v_druzyna.kapitan_id IS NULL
                     THEN v_turniej.organizator_id ELSE v_druzyna.kapitan_id END;
  v_tytul := CASE p_typ
    WHEN 'dolaczenie' THEN v_kto || ' chce dołączyć do drużyny'
    WHEN 'to_ja' THEN v_kto || ' mówi, że jest w składzie'
    WHEN 'wycofanie' THEN 'Kapitan prosi o wycofanie drużyny ' || v_druzyna.nazwa
    ELSE v_kto || ' chce być kapitanem' END;
  v_tresc := CASE p_typ
    WHEN 'to_ja' THEN v_druzyna.nazwa || ': „' || (SELECT z.imie FROM turniej_zawodnicy z WHERE z.id = p_zawodnik) || '” to ' || v_kto || '?'
    ELSE v_druzyna.nazwa || ' · ' || v_turniej.nazwa END;
  IF v_odbiorca IS NOT NULL AND v_odbiorca <> auth.uid() THEN
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (v_odbiorca, 'turniej_prosba_do_druzyny', v_tytul, v_tresc, v_turniej.id);
  END IF;

  RETURN v_id;
END $$;


CREATE OR REPLACE FUNCTION rozpatrz_prosbe_do_druzyny(p_prosba uuid, p_przyjmij boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_p       turniej_prosby%ROWTYPE;
  v_druzyna turniej_druzyny%ROWTYPE;
  v_turniej turnieje%ROWTYPE;
  v_ile     int;
  v_imie    text;
  v_zawodnik uuid;
  v_zmienione int;
BEGIN
  SELECT * INTO v_p FROM turniej_prosby p WHERE p.id = p_prosba FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie znaleziono prośby.'; END IF;
  IF v_p.status <> 'czeka' THEN RAISE EXCEPTION 'Ta prośba jest już rozpatrzona.'; END IF;

  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = v_p.druzyna_id;
  SELECT * INTO v_turniej FROM turnieje t WHERE t.id = v_p.turniej_id;

  IF v_p.typ IN ('kapitan', 'wycofanie') THEN
    IF NOT czy_zarzadza_druzynami(v_p.turniej_id) THEN
      RAISE EXCEPTION 'O kapitanie i wycofaniu drużyny decyduje organizator turnieju.';
    END IF;
  ELSIF NOT czy_kapitan_druzyny(v_p.druzyna_id) THEN
    RAISE EXCEPTION 'Prośbę rozpatruje kapitan drużyny albo organizator.';
  END IF;

  IF p_przyjmij AND v_p.typ = 'wycofanie' THEN
    UPDATE turniej_druzyny d SET status = 'wycofana' WHERE d.id = v_p.druzyna_id;
  ELSIF p_przyjmij THEN
    -- Gracz w międzyczasie dołączył gdzie indziej? Wtedy nie dublujemy.
    IF EXISTS (SELECT 1 FROM turniej_zawodnicy z
                WHERE z.turniej_id = v_p.turniej_id AND z.user_id = v_p.user_id
                  AND z.druzyna_id <> v_p.druzyna_id) THEN
      RAISE EXCEPTION 'Ta osoba gra już w innej drużynie tego turnieju.';
    END IF;

    SELECT z.id INTO v_zawodnik FROM turniej_zawodnicy z
     WHERE z.druzyna_id = v_p.druzyna_id AND z.user_id = v_p.user_id;

    IF v_zawodnik IS NULL AND v_p.typ = 'to_ja' THEN
      UPDATE turniej_zawodnicy z SET user_id = v_p.user_id
       WHERE z.id = v_p.zawodnik_id AND z.user_id IS NULL
       RETURNING z.id INTO v_zawodnik;
      IF v_zawodnik IS NULL THEN
        RAISE EXCEPTION 'To miejsce w składzie jest już przypisane do konta.';
      END IF;
    ELSIF v_zawodnik IS NULL THEN
      SELECT count(*) INTO v_ile FROM turniej_zawodnicy z WHERE z.druzyna_id = v_p.druzyna_id;
      IF v_ile >= v_turniej.max_zawodnikow THEN
        RAISE EXCEPTION 'Skład jest pełny (% osób).', v_turniej.max_zawodnikow;
      END IF;
      v_imie := v_p.imie;
      IF v_imie IS NULL THEN
        SELECT coalesce(NULLIF(btrim(p.display_name), ''), 'Zawodnik') INTO v_imie
          FROM profiles p WHERE p.id = v_p.user_id;
      END IF;
      INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, user_id, imie)
      VALUES (v_p.druzyna_id, v_p.turniej_id, v_p.user_id, left(coalesce(v_imie, 'Zawodnik'), 60))
      RETURNING id INTO v_zawodnik;
    END IF;

    IF v_p.typ = 'kapitan' THEN
      IF v_druzyna.kapitan_id IS NOT NULL AND v_druzyna.kapitan_id <> v_p.user_id THEN
        RAISE EXCEPTION 'Ta drużyna ma już kapitana.';
      END IF;
      UPDATE turniej_zawodnicy z SET kapitan = (z.id = v_zawodnik)
       WHERE z.druzyna_id = v_p.druzyna_id AND z.kapitan IS DISTINCT FROM (z.id = v_zawodnik);
      UPDATE turniej_druzyny d SET kapitan_id = v_p.user_id WHERE d.id = v_p.druzyna_id;
    END IF;
  END IF;

  UPDATE turniej_prosby p
     SET status = CASE WHEN p_przyjmij THEN 'przyjeta' ELSE 'odrzucona' END,
         rozpatrzona_at = now(), rozpatrzyl = auth.uid()
   WHERE p.id = p_prosba;
  GET DIAGNOSTICS v_zmienione = ROW_COUNT;

  -- Pozostałe czekające prośby tej osoby w tym turnieju tracą sens po
  -- przyjęciu (jedna drużyna na osobę), poza prośbą o kapitana tej drużyny.
  IF p_przyjmij AND v_p.typ <> 'wycofanie' THEN
    UPDATE turniej_prosby p SET status = 'odrzucona', rozpatrzona_at = now(), rozpatrzyl = auth.uid()
     WHERE p.turniej_id = v_p.turniej_id AND p.user_id = v_p.user_id AND p.status = 'czeka'
       AND p.druzyna_id <> v_p.druzyna_id;
  END IF;

  INSERT INTO notifications (user_id, type, title, body, turniej_id)
  VALUES (v_p.user_id, 'turniej_prosba_rozpatrzona',
          CASE WHEN p_przyjmij THEN
            CASE v_p.typ WHEN 'kapitan' THEN 'Jesteś kapitanem drużyny ' || v_druzyna.nazwa
                         WHEN 'wycofanie' THEN 'Drużyna ' || v_druzyna.nazwa || ' wycofana z turnieju'
                         ELSE 'Jesteś w składzie drużyny ' || v_druzyna.nazwa END
          ELSE 'Prośba do drużyny ' || v_druzyna.nazwa || ' nie została przyjęta' END,
          v_turniej.nazwa, v_p.turniej_id);
END $$;


-- ─────────────────────────────────────────────────────────────────────────
-- 188_turniej_anuluj_prosbe.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 188_turniej_anuluj_prosbe.sql — autor cofa własną prośbę do drużyny.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Test przed turniejem (2026-11-26): „kliknąłem testowo prośbę
-- o wycofanie z turnieju, prośba się od razu wysłała bez potwierdzenia i nie
-- da się tego cofnąć”. Potwierdzenie dokłada interfejs; tu jest cofnięcie.
-- Autor kasuje WŁASNĄ, jeszcze czekającą prośbę (186/187). Rozpatrzonej się
-- nie cofa: decyzja kapitana albo organizatora już zapadła. Powiadomienie
-- u odbiorcy gaśnie samo, bo prośba przestaje czekać (`WYMAGA_AKCJI`).
-- Same dokładające zmiany, automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION anuluj_prosbe_do_druzyny(p_prosba uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ile int;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby cofnąć prośbę.';
  END IF;
  DELETE FROM turniej_prosby p
   WHERE p.id = p_prosba AND p.user_id = auth.uid() AND p.status = 'czeka';
  GET DIAGNOSTICS v_ile = ROW_COUNT;
  IF v_ile = 0 THEN
    RAISE EXCEPTION 'Tej prośby nie da się już cofnąć: została rozpatrzona albo nie jest Twoja.';
  END IF;
END $$;

REVOKE ALL ON FUNCTION anuluj_prosbe_do_druzyny(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION anuluj_prosbe_do_druzyny(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 189_turniej_zaproszenie_osoby.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 189_turniej_zaproszenie_osoby.sql — zaproszenie do prowadzenia turnieju
-- linkiem, także dla kogoś BEZ konta w Bojo.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Test przed turniejem (2026-11-27): współorganizatora i
-- prowadzącego mecze dało się dodać tylko po e-mailu ISTNIEJĄCEGO konta
-- (178/185), więc organizator, który chciał zaprosić kolegę, musiał najpierw
-- namówić go na założenie konta i dopytać o adres. Decyzja właściciela: bez
-- wysyłania maili z Bojo. Organizator dostaje gotową wiadomość z linkiem
-- `/o/<kod>` do skopiowania (WhatsApp, SMS, mail z własnej skrzynki);
-- zaproszony otwiera link, loguje się albo zakłada konto i przyjmuje rolę.
--
-- Link działa RAZ (jak link kapitana, 181): po przyjęciu kod znika, więc
-- przesłany dalej nic nie da. Kod przypisany do roli: 'wspolorganizator'
-- (pełne prawa, 178) albo 'prowadzacy' (tylko mecze, 185).
-- Same dokładające zmiany, automatem.
-- ============================================================================

CREATE TABLE IF NOT EXISTS turniej_zaproszenia_osob (
  kod         text PRIMARY KEY,
  turniej_id  uuid NOT NULL REFERENCES turnieje(id) ON DELETE CASCADE,
  rola        text NOT NULL CHECK (rola IN ('wspolorganizator', 'prowadzacy')),
  utworzyl    uuid REFERENCES auth.users ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE turniej_zaproszenia_osob ENABLE ROW LEVEL SECURITY;

-- Listę kodów widzi tylko organizator; zaproszony czyta przez funkcję niżej.
DROP POLICY IF EXISTS "Zaproszenia osob widzi organizator" ON turniej_zaproszenia_osob;
CREATE POLICY "Zaproszenia osob widzi organizator" ON turniej_zaproszenia_osob FOR SELECT
  TO authenticated USING (czy_organizator_turnieju(turniej_id));

GRANT SELECT ON turniej_zaproszenia_osob TO authenticated;


CREATE OR REPLACE FUNCTION utworz_zaproszenie_osoby(p_turniej uuid, p_rola text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_kod text;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_organizator_turnieju(p_turniej) THEN
    RAISE EXCEPTION 'Zaproszenie wysyła organizator turnieju.';
  END IF;
  IF p_rola NOT IN ('wspolorganizator', 'prowadzacy') THEN
    RAISE EXCEPTION 'Nieznana rola: %.', p_rola;
  END IF;
  LOOP
    v_kod := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM turniej_zaproszenia_osob z WHERE z.kod = v_kod);
  END LOOP;
  INSERT INTO turniej_zaproszenia_osob (kod, turniej_id, rola, utworzyl)
  VALUES (v_kod, p_turniej, p_rola, auth.uid());
  RETURN v_kod;
END $$;

REVOKE ALL ON FUNCTION utworz_zaproszenie_osoby(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION utworz_zaproszenie_osoby(uuid, text) TO authenticated;


-- Co jest za linkiem: dostępne także przed zalogowaniem, żeby strona mogła
-- powiedzieć, do czego zaprasza, zanim poprosi o konto.
CREATE OR REPLACE FUNCTION zaproszenie_osoby_info(p_kod text)
RETURNS TABLE (turniej_id uuid, turniej_nazwa text, rola text, zapraszajacy text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT z.turniej_id, t.nazwa, z.rola,
         coalesce(nullif(btrim(p.display_name), ''), 'Organizator')
    FROM turniej_zaproszenia_osob z
    JOIN turnieje t ON t.id = z.turniej_id
    LEFT JOIN profiles p ON p.id = z.utworzyl
   WHERE z.kod = upper(btrim(coalesce(p_kod, '')))
$$;

GRANT EXECUTE ON FUNCTION zaproszenie_osoby_info(text) TO anon, authenticated;


CREATE OR REPLACE FUNCTION przyjmij_zaproszenie_osoby(p_kod text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_z     turniej_zaproszenia_osob%ROWTYPE;
  v_pelne boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby przyjąć zaproszenie.';
  END IF;
  SELECT * INTO v_z FROM turniej_zaproszenia_osob z
   WHERE z.kod = upper(btrim(coalesce(p_kod, ''))) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ten link już nie działa: został użyty albo organizator go cofnął.';
  END IF;
  IF EXISTS (SELECT 1 FROM turnieje t WHERE t.id = v_z.turniej_id AND t.organizator_id = auth.uid()) THEN
    RAISE EXCEPTION 'Jesteś organizatorem tego turnieju. Wyślij ten link osobie, którą zapraszasz.';
  END IF;

  v_pelne := v_z.rola = 'wspolorganizator';
  INSERT INTO turniej_osoby (turniej_id, user_id, moze_edytowac, moze_prowadzic, moze_zarzadzac_druzynami, dodany_przez)
  VALUES (v_z.turniej_id, auth.uid(), v_pelne, true, v_pelne, v_z.utworzyl)
  ON CONFLICT (turniej_id, user_id) DO UPDATE
    -- Zaproszenie nigdy nie odbiera praw: prowadzący zaproszony jako
    -- współorganizator awansuje, współorganizator z linkiem prowadzącego nie.
    SET moze_edytowac = turniej_osoby.moze_edytowac OR v_pelne,
        moze_prowadzic = true,
        moze_zarzadzac_druzynami = turniej_osoby.moze_zarzadzac_druzynami OR v_pelne;

  DELETE FROM turniej_zaproszenia_osob z WHERE z.kod = v_z.kod;
  RETURN v_z.turniej_id;
END $$;

REVOKE ALL ON FUNCTION przyjmij_zaproszenie_osoby(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION przyjmij_zaproszenie_osoby(text) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 190_turniej_start_z_meczem.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 190_turniej_start_z_meczem.sql — turniej zaczyna się sam, gdy rusza
-- pierwszy mecz.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Uwaga właściciela (2026-11-27): wyniki dało się wpisywać dopiero
-- po „Rozpocznij turniej” w panelu, a w dniu turnieju nikt o tym przycisku
-- nie pamięta: prowadzący wchodzi w mecz i chce go zacząć. Teraz start meczu
-- (albo wpisanie wyniku) w turnieju na zapisach przestawia turniej na
-- „w trakcie”. Interfejs pyta o to wcześniej oknem „Rozpocząć turniej?”.
--
-- Wyzwalacz, nie kod w przeglądarce: prowadzący mecze (185) nie ma prawa
-- zmieniać wiersza turnieju, a to właśnie on zwykle zaczyna pierwszy mecz.
-- Tylko przejście z 'zaplanowany' na 'trwa' albo 'zakonczony'; walkower nie,
-- bo wolne losy drabinki wpisuje automat. Same dokładające zmiany, automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION turniej_startuje_z_meczem()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE turnieje t SET status = 'trwa'
   WHERE t.id = NEW.turniej_id
     AND t.status IN ('zapisy', 'zamkniete_zapisy');
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION turniej_startuje_z_meczem() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_turniej_startuje_z_meczem ON turniej_mecze;
CREATE TRIGGER trg_turniej_startuje_z_meczem
  AFTER UPDATE OF status ON turniej_mecze
  FOR EACH ROW
  WHEN (OLD.status = 'zaplanowany' AND NEW.status IN ('trwa', 'zakonczony'))
  EXECUTE FUNCTION turniej_startuje_z_meczem();


-- ─────────────────────────────────────────────────────────────────────────
-- 191_turniej_opusc_druzyne.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 191_turniej_opusc_druzyne.sql — zawodnik sam opuszcza drużynę turniejową.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Prośba właściciela (2026-11-27): ze składu usuwał tylko kapitan
-- albo organizator (polityka „Sklad prowadzi kapitan”, 145). Zawodnik, który
-- dołączył przez pomyłkę albo nie zagra, nie miał jak się wypisać.
--
-- `opusc_druzyne(p_druzyna)`: zalogowany kasuje SWÓJ wpis w składzie.
--   • Gdy ma już zdarzenia w meczach (gole, kartki), wpis zostaje jako
--     zawodnik bez konta (user_id = NULL): kasowanie wyzerowałoby strzelców
--     w rozegranych meczach i klasyfikację (ON DELETE SET NULL, 147).
--   • Kapitan też może odejść: drużyna zostaje bez kapitana, a ktoś ze
--     składu może poprosić o kapitanat (186). Interfejs mówi o tym w oknie.
--   • Nie po zakończeniu ani odwołaniu turnieju (jak `mozeEdytowacSklad()`).
-- Same dokładające zmiany, automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION opusc_druzyne(p_druzyna uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_druzyna turniej_druzyny%ROWTYPE;
  v_status  text;
  v_wpis    uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby opuścić drużynę.';
  END IF;
  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = p_druzyna;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiej drużyny.';
  END IF;
  SELECT t.status INTO v_status FROM turnieje t WHERE t.id = v_druzyna.turniej_id;
  IF v_status IN ('zakonczony', 'odwolany') THEN
    RAISE EXCEPTION 'Turniej już się skończył, skład zostaje taki, jaki grał.';
  END IF;
  SELECT z.id INTO v_wpis FROM turniej_zawodnicy z
   WHERE z.druzyna_id = p_druzyna AND z.user_id = auth.uid()
   LIMIT 1;
  IF v_wpis IS NULL THEN
    RAISE EXCEPTION 'Nie ma Cię w składzie tej drużyny.';
  END IF;

  IF EXISTS (SELECT 1 FROM turniej_zdarzenia e
              WHERE e.zawodnik_id = v_wpis OR e.asysta_zawodnik_id = v_wpis) THEN
    UPDATE turniej_zawodnicy SET user_id = NULL, kapitan = false WHERE id = v_wpis;
  ELSE
    DELETE FROM turniej_zawodnicy WHERE id = v_wpis;
  END IF;

  IF v_druzyna.kapitan_id = auth.uid() THEN
    UPDATE turniej_druzyny SET kapitan_id = NULL WHERE id = p_druzyna;
  END IF;
END $$;

REVOKE ALL ON FUNCTION opusc_druzyne(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION opusc_druzyne(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 192_turniej_zaproszenie_mailem.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 192_turniej_zaproszenie_mailem.sql — zaproszenie do współorganizowania albo
-- prowadzenia meczów turnieju wysłane MAILEM (Resend).
-- ----------------------------------------------------------------------------
-- DLACZEGO. Prośba właściciela (2026-11-27): po „Zaproś linkiem” (189),
-- gdzie organizator kopiuje wiadomość, druga droga: wpisuje adres e-mail,
-- a Bojo samo wysyła maila „X zaprasza Cię do …” z jednym przyciskiem
-- „Dołącz jako współorganizator / prowadzący mecze”. Przycisk prowadzi na to
-- samo `/o/<kod>` co link z 189, więc przyjęcie roli działa bez zmian.
--
-- Wysyłka tą samą drogą co reszta poczty Bojo (133/140): `pg_net` →
-- funkcja brzegowa `powiadom-goscia` (powód `zaproszenie_do_turnieju`) →
-- Resend. Funkcja brzegowa MUSI być wdrożona przed tą migracją, inaczej nie
-- zna powodu i nic nie wyśle.
--
-- Limity, bo adres wpisuje człowiek, a Resend ma wspólny limit dzienny:
-- najwyżej 3 zaproszenia na ten sam adres i 20 od jednego organizatora na
-- dobę. Brak konfiguracji poczty to wyjątek z czytelnym komunikatem (tu
-- wysyłka jest celem kliknięcia, nie skutkiem ubocznym, więc cisza by kłamała).
-- Same dokładające zmiany, automatem.
-- ============================================================================

ALTER TABLE turniej_zaproszenia_osob ADD COLUMN IF NOT EXISTS email text;

CREATE OR REPLACE FUNCTION zapros_osobe_mailem(p_turniej uuid, p_rola text, p_email text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_temp AS $$
DECLARE
  v_email  text := lower(btrim(coalesce(p_email, '')));
  v_url    text;
  v_sekret text;
  v_kod    text;
  v_nazwa  text;
  v_kto    text;
BEGIN
  IF auth.uid() IS NULL OR NOT czy_organizator_turnieju(p_turniej) THEN
    RAISE EXCEPTION 'Zaproszenie wysyła organizator turnieju.';
  END IF;
  IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'To nie wygląda na adres e-mail.';
  END IF;
  IF (SELECT count(*) FROM turniej_zaproszenia_osob z
       WHERE z.email = v_email AND z.created_at > now() - interval '1 day') >= 3 THEN
    RAISE EXCEPTION 'Na ten adres poszły już dziś 3 zaproszenia. Wyślij link inną drogą.';
  END IF;
  IF (SELECT count(*) FROM turniej_zaproszenia_osob z
       WHERE z.utworzyl = auth.uid() AND z.email IS NOT NULL
         AND z.created_at > now() - interval '1 day') >= 20 THEN
    RAISE EXCEPTION 'Dzienny limit zaproszeń mailem wyczerpany. Wyślij link inną drogą.';
  END IF;

  SELECT wartosc INTO v_url    FROM konfiguracja_poczty WHERE klucz = 'url';
  SELECT wartosc INTO v_sekret FROM konfiguracja_poczty WHERE klucz = 'sekret';
  IF v_url IS NULL OR v_sekret IS NULL THEN
    RAISE EXCEPTION 'Poczta Bojo nie jest jeszcze skonfigurowana. Użyj „Zaproś linkiem”.';
  END IF;

  v_kod := utworz_zaproszenie_osoby(p_turniej, p_rola);
  UPDATE turniej_zaproszenia_osob SET email = v_email WHERE kod = v_kod;

  SELECT t.nazwa INTO v_nazwa FROM turnieje t WHERE t.id = p_turniej;
  SELECT nullif(btrim(p.display_name), '') INTO v_kto FROM profiles p WHERE p.id = auth.uid();

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-bojo-sekret', v_sekret),
    body    := jsonb_build_object(
      'powod',         'zaproszenie_do_turnieju',
      'email',         v_email,
      'imie',          NULL,
      'turniej_nazwa', v_nazwa,
      'zapraszajacy',  coalesce(v_kto, 'Organizator'),
      'rola',          p_rola,
      'kod',           v_kod
    )
  );
  RETURN v_kod;
END $$;

REVOKE ALL ON FUNCTION zapros_osobe_mailem(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION zapros_osobe_mailem(uuid, text, text) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 193_turniej_resetuj_mecz.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 193_turniej_resetuj_mecz.sql — „Resetuj mecz”: mecz w trakcie albo po
-- wraca do stanu sprzed pierwszego gwizdka i da się go odpalić od nowa.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Dzień turnieju (2026-11-28): prowadzący wystartował zły mecz
-- albo nabił gole nie tej drużynie. „Popraw wynik” (175/185) działa tylko
-- na meczu ZAKOŃCZONYM, a meczu w trakcie nie dało się cofnąć wcale.
-- `resetuj_mecz()` robi to samo co `cofnij_wynik_meczu()`, ale także dla
-- meczu w trakcie: kasuje gole i kartki, zeruje wynik, zegar, karne,
-- zwycięzcę i zawodnika meczu, status wraca na 'zaplanowany', a zwycięzca
-- znika z kolejnej rundy. Ta sama blokada: mecz zależny, który już ruszył,
-- trzeba zresetować najpierw.
-- Same dokładające zmiany, automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION resetuj_mecz(p_mecz uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_mecz     turniej_mecze%ROWTYPE;
  v_zalezny  int;
BEGIN
  SELECT * INTO v_mecz FROM turniej_mecze m WHERE m.id = p_mecz;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono meczu.';
  END IF;
  IF NOT czy_prowadzi_mecz(p_mecz) THEN
    RAISE EXCEPTION 'Mecz resetuje organizator albo prowadzący mecze.';
  END IF;
  IF v_mecz.status = 'zaplanowany' THEN
    RAISE EXCEPTION 'Ten mecz jeszcze się nie zaczął, nie ma czego resetować.';
  END IF;
  IF czy_wolny_los(v_mecz) THEN
    RAISE EXCEPTION 'Wolnego losu nie da się zresetować: nikt w nim nie grał.';
  END IF;

  SELECT min(z.numer) INTO v_zalezny
    FROM turniej_mecze z
   WHERE z.status <> 'zaplanowany' AND z.id <> p_mecz
     AND (z.zrodlo_a_mecz_id = p_mecz OR z.zrodlo_b_mecz_id = p_mecz
          OR (v_mecz.grupa_id IS NOT NULL
              AND (z.zrodlo_a_grupa_id = v_mecz.grupa_id OR z.zrodlo_b_grupa_id = v_mecz.grupa_id)));
  IF v_zalezny IS NOT NULL THEN
    RAISE EXCEPTION 'Mecz M% zależy od tego meczu i już się zaczął. Najpierw zresetuj tamten.', v_zalezny;
  END IF;

  DELETE FROM turniej_zdarzenia zd WHERE zd.mecz_id = p_mecz;

  UPDATE turniej_mecze m SET
    status = 'zaplanowany', wynik_a = 0, wynik_b = 0, wynik_recznie = false,
    karne_a = NULL, karne_b = NULL, zwyciezca_id = NULL, walkower_dla = NULL,
    mvp_zawodnik_id = NULL, zakonczony_at = NULL, rozpoczety_at = NULL, sety = NULL,
    zegar_od = NULL, zegar_sekundy = 0, polowa = 1
   WHERE m.id = p_mecz;

  UPDATE turniej_mecze m SET druzyna_a_id = NULL
   WHERE m.zrodlo_a_mecz_id = p_mecz AND m.status = 'zaplanowany';
  UPDATE turniej_mecze m SET druzyna_b_id = NULL
   WHERE m.zrodlo_b_mecz_id = p_mecz AND m.status = 'zaplanowany';
END $$;

REVOKE ALL ON FUNCTION resetuj_mecz(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resetuj_mecz(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 194_turniej_zmiana_strzelca.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 194_turniej_zmiana_strzelca.sql — strzelec dopisany albo zmieniony po golu
-- i zawodnik dopisany do składu w trakcie meczu.
-- ----------------------------------------------------------------------------
-- DLACZEGO (prośba właściciela z 2026-11-28, dzień turnieju w Luboniu):
-- prowadzący wpisuje gola w biegu, często „bez strzelca”, a kto strzelił,
-- wychodzi minutę później albo po meczu. Do tej pory zdarzenie dało się tylko
-- dopisać albo skasować, i tylko w trwającym meczu (147), więc strzelca
-- nie było jak uzupełnić. Do tego strzelca często nie ma w składzie: drużyna
-- dodana ręcznie przez organizatora przychodzi bez listy zawodników.
--
-- 1. `ustaw_strzelca_zdarzenia(p_zdarzenie, p_zawodnik)`: zmienia WYŁĄCZNIE
--    zawodnika przy zdarzeniu (gol, samobój, kartka, punkty), nigdy drużynę
--    ani wartość, więc nie rusza wyniku. Dlatego działa także w meczu już
--    rozstrzygniętym. Zawodnik musi być z drużyny zdarzenia; NULL = bez
--    strzelca. Wołać może prowadzący mecz (`czy_prowadzi_mecz()`, 146).
-- 2. `dopisz_zawodnika_w_meczu(p_mecz, p_druzyna, p_imie)`: prowadzący
--    dopisuje zawodnika (samo imię, bez konta) do jednej z drużyn tego meczu.
--    Polityka składu (145) przepuszcza tylko kapitana i zarządzającego
--    drużynami; prowadzący meczu nim nie jest. Limit składu (`max_zawodnikow`)
--    świadomie nie obowiązuje: w dniu turnieju liczy się zapis gola.
--
-- Same dokładające zmiany (CREATE OR REPLACE), automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION ustaw_strzelca_zdarzenia(p_zdarzenie uuid, p_zawodnik uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_z turniej_zdarzenia%ROWTYPE;
BEGIN
  SELECT * INTO v_z FROM turniej_zdarzenia z WHERE z.id = p_zdarzenie;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiego zdarzenia.';
  END IF;
  IF NOT czy_prowadzi_mecz(v_z.mecz_id) THEN
    RAISE EXCEPTION 'Strzelca zmienia prowadzący mecz.';
  END IF;
  IF p_zawodnik IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM turniej_zawodnicy zw WHERE zw.id = p_zawodnik AND zw.druzyna_id = v_z.druzyna_id
  ) THEN
    RAISE EXCEPTION 'Ten zawodnik nie gra w drużynie, której dotyczy zdarzenie.';
  END IF;
  UPDATE turniej_zdarzenia z SET zawodnik_id = p_zawodnik WHERE z.id = p_zdarzenie;
END $$;

REVOKE ALL ON FUNCTION ustaw_strzelca_zdarzenia(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ustaw_strzelca_zdarzenia(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION dopisz_zawodnika_w_meczu(p_mecz uuid, p_druzyna uuid, p_imie text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_imie text := btrim(coalesce(p_imie, ''));
  v_turniej uuid;
  v_id uuid;
BEGIN
  IF NOT czy_prowadzi_mecz(p_mecz) THEN
    RAISE EXCEPTION 'Zawodnika w meczu dopisuje prowadzący mecz.';
  END IF;
  SELECT m.turniej_id INTO v_turniej FROM turniej_mecze m
   WHERE m.id = p_mecz AND p_druzyna IN (m.druzyna_a_id, m.druzyna_b_id);
  IF v_turniej IS NULL THEN
    RAISE EXCEPTION 'Ta drużyna nie gra w tym meczu.';
  END IF;
  IF char_length(v_imie) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Podaj imię zawodnika (do 60 znaków).';
  END IF;
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie)
  VALUES (p_druzyna, v_turniej, v_imie)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION dopisz_zawodnika_w_meczu(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dopisz_zawodnika_w_meczu(uuid, uuid, text) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 195_turniej_gol_na_samoboj.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 195_turniej_gol_na_samoboj.sql — wpisany gol zamieniony na samobój (i z
-- powrotem) bez zmiany wyniku.
-- ----------------------------------------------------------------------------
-- DLACZEGO (dzień turnieju w Luboniu, 2026-11-28): prowadzący wpisuje „GOL”
-- w biegu, a po chwili wychodzi, że to był samobój zawodnika rywala. `194`
-- pozwala zmienić tylko strzelca w obrębie drużyny zdarzenia; samobój ma
-- inną drużynę (strzelającego) i inny typ, więc trzeba go było kasować, a po
-- meczu nie dało się wcale (polityki z 147).
--
-- `zamien_gol_samoboj(p_zdarzenie, p_zawodnik)`:
--   • gol drużyny X → samobój zawodnika drużyny Y (druzyna_id := Y),
--   • samobój zawodnika Y → gol drużyny X (druzyna_id := X).
-- Wynik się nie zmienia: wyzwalacz z 147 liczy gol X i samobój Y tak samo,
-- jako bramkę dla X. Zawodnik musi być z nowej drużyny zdarzenia; NULL = bez
-- strzelca. Wołać może prowadzący mecz (`czy_prowadzi_mecz()`), także po
-- meczu. Same dokładające zmiany, automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION zamien_gol_samoboj(p_zdarzenie uuid, p_zawodnik uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_z turniej_zdarzenia%ROWTYPE;
  v_m turniej_mecze%ROWTYPE;
  v_nowa uuid;
  v_typ text;
BEGIN
  SELECT * INTO v_z FROM turniej_zdarzenia z WHERE z.id = p_zdarzenie;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiego zdarzenia.';
  END IF;
  IF NOT czy_prowadzi_mecz(v_z.mecz_id) THEN
    RAISE EXCEPTION 'Gol zmienia prowadzący mecz.';
  END IF;
  IF v_z.typ NOT IN ('gol', 'samobojczy') THEN
    RAISE EXCEPTION 'Na samobój da się zamienić tylko gola.';
  END IF;
  SELECT * INTO v_m FROM turniej_mecze m WHERE m.id = v_z.mecz_id;
  v_nowa := CASE WHEN v_z.druzyna_id = v_m.druzyna_a_id THEN v_m.druzyna_b_id ELSE v_m.druzyna_a_id END;
  v_typ  := CASE WHEN v_z.typ = 'gol' THEN 'samobojczy' ELSE 'gol' END;
  IF v_nowa IS NULL THEN
    RAISE EXCEPTION 'Mecz nie ma jeszcze drugiej drużyny.';
  END IF;
  IF p_zawodnik IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM turniej_zawodnicy zw WHERE zw.id = p_zawodnik AND zw.druzyna_id = v_nowa
  ) THEN
    RAISE EXCEPTION 'Ten zawodnik nie gra w drużynie, która strzeliła.';
  END IF;
  UPDATE turniej_zdarzenia z
     SET typ = v_typ, druzyna_id = v_nowa, zawodnik_id = p_zawodnik, asysta_zawodnik_id = NULL
   WHERE z.id = p_zdarzenie;
END $$;

REVOKE ALL ON FUNCTION zamien_gol_samoboj(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION zamien_gol_samoboj(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 196_adres_turnieju_z_miastem.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 196_adres_turnieju_z_miastem.sql — miasto w adresie turnieju.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Prośba właściciela (2026-11-28): adres z nazwą (177) to dziś
-- „gramy-dla-marysi-28-11-2026”. Od następnego turnieju ma nieść też miasto:
-- „gramy-dla-marysi-lubon-28-11-2026”. Kto dostaje link, od razu widzi, gdzie
-- się gra, a turnieje o tej samej nazwie w różnych miastach nie dostają
-- dopisku „-2”.
--
-- Zmienia się WYŁĄCZNIE wzór dla NOWYCH turniejów (wyzwalacz AFTER INSERT
-- z 177 woła tę funkcję). Istniejące adresy zostają: linki już poszły
-- w świat. Miasta nie dokładamy, gdy już stoi w nazwie („Turniej Luboń”).
-- Całość mieści się w 70 znakach z `nadaj_adres()`: przycina się nazwa,
-- nie miasto ani data.
-- Same dokładające zmiany (podmiana ciała funkcji), automatem.
-- ============================================================================

CREATE OR REPLACE FUNCTION adres_dla_turnieju(t turnieje)
RETURNS text LANGUAGE sql STABLE AS $$
  WITH c AS (
    SELECT slug_z_tekstu(t.nazwa) AS nazwa,
           slug_z_tekstu(t.miasto) AS miasto,
           to_char(t.data_startu, 'DD-MM-YYYY') AS data
  ), m AS (
    SELECT nazwa, data,
           CASE WHEN miasto = '' OR ('-' || nazwa || '-') LIKE ('%-' || miasto || '-%') THEN ''
                ELSE miasto END AS miasto
      FROM c
  )
  SELECT btrim(left(nazwa, 70 - char_length(data) - 1 - CASE WHEN miasto = '' THEN 0 ELSE char_length(miasto) + 1 END), '-')
         || CASE WHEN miasto = '' THEN '' ELSE '-' || miasto END
         || '-' || data
    FROM m
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 197_turniej_polowy_i_wyroznienia.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 197: zegar meczu bez połów (domyślnie) i wyróżnienia całego turnieju.
--
-- DLACZEGO (uwagi z turnieju „Gramy dla Marysi”, 2026-11-28 i 2026-11-30):
--
-- 1. `mecz_w_polowach`: zegar z 182 miał zawsze dwie połowy. Na turnieju
--    halowym mecz trwa 10–15 minut bez przerwy w połowie, a prowadzący musiał
--    pamiętać o „Koniec połowy” i „Start 2. połowy”. Domyślnie zegar liczy
--    cały mecz w jednym ciągu; organizator włącza połowy w ustawieniach.
--    Mecz, który ma już 2. połowę zapisaną w bazie, dalej pokazuje się
--    z połowami (lib/zegarMeczu.ts, `zPolowami()`).
--
-- 2. `bramkarz_zawodnik_id`: organizator wskazuje najlepszego bramkarza do
--    podsumowania turnieju. Najlepszy gracz to istniejąca od 145, dotąd
--    nieużywana kolumna `mvp_zawodnik_id` (MVP pojedynczego meczu żyje
--    w `turniej_mecze.mvp_zawodnik_id` i to coś innego).
--
-- Zapis idzie istniejącą polityką „Turniej edytuje zarzadzajacy” (145).
-- Same ADD COLUMN IF NOT EXISTS: migracja daje się puścić drugi raz.

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS mecz_w_polowach boolean NOT NULL DEFAULT false;

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS bramkarz_zawodnik_id uuid
    REFERENCES turniej_zawodnicy(id) ON DELETE SET NULL;

COMMENT ON COLUMN turnieje.mecz_w_polowach IS
  'Zegar meczu w dwóch połowach (197). Domyślnie jeden ciąg przez cały mecz.';
COMMENT ON COLUMN turnieje.bramkarz_zawodnik_id IS
  'Najlepszy bramkarz turnieju, wskazany przez organizatora (197).';

-- 3. PROWADZĄCY DOPISUJE ZAWODNIKA ZE STRONY DRUŻYNY (uwaga z turnieju
--    2026-11-28: „prowadzący mecze nie może dodać zawodników z poziomu
--    drużyny”). Na hali do stolika przychodzi zawodnik, którego nie ma
--    w składzie, a prowadzący (rola z 185) nie ma `moze_zarzadzac_druzynami`,
--    więc RLS składu go odbijało. Od 194 mógł dopisać zawodnika tylko z ekranu
--    meczu (`dopisz_zawodnika_w_meczu`). Tu ta sama, wąska zgoda dla ekranu
--    drużyny: wyłącznie DOPISANIE. Usuwanie zawodników i zmiana kapitana
--    zostają przy kapitanie i zarządzających.

CREATE OR REPLACE FUNCTION czy_prowadzi_w_turnieju(p_turniej uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT czy_zarzadza_turniejem(p_turniej)
      OR EXISTS (
        SELECT 1 FROM turniej_osoby o
         WHERE o.turniej_id = p_turniej AND o.user_id = auth.uid() AND o.moze_prowadzic
      )
$$;

GRANT EXECUTE ON FUNCTION czy_prowadzi_w_turnieju(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION dopisz_zawodnika_do_druzyny(p_druzyna uuid, p_imie text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_imie text := btrim(coalesce(p_imie, ''));
  v_turniej uuid;
  v_id uuid;
BEGIN
  SELECT d.turniej_id INTO v_turniej FROM turniej_druzyny d WHERE d.id = p_druzyna;
  IF v_turniej IS NULL THEN
    RAISE EXCEPTION 'Nie ma takiej drużyny.';
  END IF;
  IF NOT (czy_kapitan_druzyny(p_druzyna) OR czy_prowadzi_w_turnieju(v_turniej)) THEN
    RAISE EXCEPTION 'Zawodnika dopisuje kapitan, organizator albo prowadzący mecze.';
  END IF;
  IF char_length(v_imie) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Podaj imię zawodnika (do 60 znaków).';
  END IF;
  INSERT INTO turniej_zawodnicy (druzyna_id, turniej_id, imie)
  VALUES (p_druzyna, v_turniej, v_imie)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION dopisz_zawodnika_do_druzyny(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dopisz_zawodnika_do_druzyny(uuid, text) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 198_wymagany_telefon.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 198 — „Wymagaj numeru telefonu": na mecz zapisze się tylko ktoś, kto podał numer
--
-- DLACZEGO. Organizator chce móc ZADZWONIĆ do składu: upewnić się, że ktoś
-- wpadnie, albo dać znać, że zmienia się boisko lub godzina. Powiadomienia
-- i maile dochodzą z opóźnieniem albo wcale (push wyłączony, mail w spamie),
-- a telefon dzień przed meczem jest w amatorskiej piłce zwykłym narzędziem.
-- Do tej pory numer gracza był wyłącznie w jego profilu, opcjonalny, i nikt
-- poza nim samym nie miał po co go oglądać.
--
-- ---------------------------------------------------------------------------
-- CO ROBI
-- ---------------------------------------------------------------------------
-- 1. `events.require_phone` — przełącznik w ustawieniach meczu, domyślnie
--    wyłączony.
-- 2. Strażnik `pilnuj_wymaganego_telefonu()` na `event_participants`:
--    przy meczu z włączonym przełącznikiem zapis BEZ numeru kończy się
--    wyjątkiem. Wyzwalacz, a nie warunek w `dolacz_do_meczu()`, bo do składu
--    prowadzi kilka dróg (zapis konta, „obserwuję → gram" przez
--    `potwierdz_udzial()`, zapis gościa bez konta) i każda nowa droga
--    dostaje strażnika za darmo. Klucz `anon` siedzi jawnie w paczce JS,
--    więc warunek w interfejsie nie jest granicą.
-- 3. `dolacz_do_meczu_jako_goscie()` przyjmuje `p_telefon` i zapisuje go
--    w istniejącej od `082` kolumnie `guest_phone`.
-- 4. `telefony_skladu()` — numery składu dla organizatora i delegatów od
--    składu, TYLKO na meczu z włączonym przełącznikiem.
-- 5. `moj_telefon()` / `zapisz_moj_telefon()` — odczyt i zapis własnego
--    numeru, bo (6) odbiera do niego bezpośredni dostęp.
-- 6. DOMYKA WYCIEK: `profiles` ma politykę SELECT `USING (true)` (`005`)
--    i uprawnienia na całej tabeli, więc `profiles.phone` KAŻDEGO użytkownika
--    dało się pobrać jednym zapytaniem do REST-a, bez logowania. Dopóki numer
--    był rzadki i nic do niego nie zachęcało, był to cichy błąd; funkcja,
--    która prosi ludzi o numer, zamieniłaby go w zbieranie numerów do
--    wycieku. Ten sam zabieg co `127` na `event_participants`: REVOKE na
--    tabeli + GRANT na liście kolumn bez `phone` i `phone_consent`.
--
-- ---------------------------------------------------------------------------
-- CZEGO NIE BLOKUJE (każde „nie" jest decyzją)
-- ---------------------------------------------------------------------------
--   • ORGANIZATORA i delegatów dopisujących gościa (`addGuest`). Organizator
--     zna dopisywaną osobę albo ma jej numer w telefonie; zmuszanie go do
--     przepisywania numeru, żeby dopisać kolegę z WhatsAppa, byłoby tą samą
--     przeszkodą, którą `141` świadomie ominęło przy zamkniętych zapisach.
--     Rozpoznajemy to po tym, że wiersz NIE jest wpisem osoby wywołującej
--     (`user_id <> auth.uid()`).
--   • ORGANIZATORA zapisującego samego siebie.
--   • „OBSERWUJĘ" (`rsvp = 'maybe'`). To nie jest udział; numer jest
--     potrzebny dopiero przy „Gram", a wtedy strażnik działa na UPDATE.
--   • TYCH, KTÓRZY JUŻ SĄ W SKŁADZIE w chwili włączenia przełącznika.
--     Strażnik pilnuje wejścia, nie wyrzuca nikogo wstecz; organizator widzi
--     przy nich po prostu brak numeru.
--   • SKASOWANIA numeru z profilu po zapisie. Gracz ma prawo wycofać numer;
--     organizator zobaczy wtedy brak numeru, a nie znikający wpis.
--
-- KOLEJNOŚĆ WDROŻENIA. Wszystko tu DOKŁADA (kolumna, funkcje, wyzwalacz,
-- GRANT), więc migracja jedzie automatem przy merge'u. Przez minutę między
-- migracją a deployem stary frontend nie przeczyta numeru na `/profil`
-- (403 na kolumnie) — świadomie akceptowane, bo alternatywą jest numer
-- każdego gracza czytelny z internetu o minutę dłużej.
--
-- MIGRACJA JEST IDEMPOTENTNA.

-- ---------------------------------------------------------------------------
-- 1. Kolumna
-- ---------------------------------------------------------------------------
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS require_phone BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN events.require_phone IS
  'Zapis na mecz wymaga numeru telefonu (profil konta albo guest_phone gościa). Pilnuje wyzwalacz pilnuj_wymaganego_telefonu(); organizator widzi numery przez telefony_skladu() (migracja 198).';

-- ---------------------------------------------------------------------------
-- 2. Czy to wygląda na numer telefonu
-- ---------------------------------------------------------------------------
-- Ta sama reguła co `validatePhone()` w `lib/validation.ts`, poluzowana do
-- „9–15 cyfr z opcjonalnym plusem": frontend normalizuje polski numer do
-- `+48XXXXXXXXX`, a baza ma odrzucić śmieci, nie poprawiać format.
CREATE OR REPLACE FUNCTION telefon_poprawny(p_telefon TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_telefon IS NOT NULL
     AND regexp_replace(p_telefon, '[[:space:]()-]', '', 'g') ~ '^\+?[0-9]{9,15}$';
$$;

-- ---------------------------------------------------------------------------
-- 3. Strażnik na wejściu do składu
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION pilnuj_wymaganego_telefonu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ja uuid := auth.uid();
  v_wymaga boolean;
  v_organizator uuid;
BEGIN
  -- „Obserwuję" nie jest udziałem.
  IF coalesce(NEW.rsvp, 'yes') <> 'yes' THEN
    RETURN NEW;
  END IF;
  -- Na UPDATE liczy się wyłącznie przejście „obserwuję → gram". Każda inna
  -- zmiana wiersza (płatność, rola, przejęcie wpisu gościa) nie jest wejściem.
  IF TG_OP = 'UPDATE' AND coalesce(OLD.rsvp, 'yes') = 'yes' THEN
    RETURN NEW;
  END IF;

  SELECT require_phone, organizer_id
    INTO v_wymaga, v_organizator
    FROM events WHERE id = NEW.event_id;
  IF NOT coalesce(v_wymaga, false) THEN
    RETURN NEW;
  END IF;

  IF v_ja IS NOT NULL THEN
    -- Ktoś dopisuje KOGOŚ INNEGO (organizator, delegat, gracz z gościem) albo
    -- organizator zapisuje sam siebie — patrz „czego nie blokuje" w nagłówku.
    IF NEW.user_id IS DISTINCT FROM v_ja OR v_ja = v_organizator THEN
      RETURN NEW;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM profiles
                    WHERE id = v_ja AND telefon_poprawny(phone)) THEN
      RAISE EXCEPTION 'Ten mecz wymaga numeru telefonu. Dodaj go, żeby się zapisać.';
    END IF;
  ELSIF NEW.is_guest AND NEW.user_id IS NULL AND NEW.added_by IS NULL THEN
    -- Gość zapisujący się sam (`dolacz_do_meczu_jako_goscie`, wołane jako anon).
    IF NOT telefon_poprawny(NEW.guest_phone) THEN
      RAISE EXCEPTION 'Ten mecz wymaga numeru telefonu. Dodaj go, żeby się zapisać.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pilnuj_wymaganego_telefonu ON event_participants;
CREATE TRIGGER trg_pilnuj_wymaganego_telefonu
  BEFORE INSERT OR UPDATE OF rsvp ON event_participants
  FOR EACH ROW EXECUTE FUNCTION pilnuj_wymaganego_telefonu();

-- ---------------------------------------------------------------------------
-- 4. Zapis gościa z numerem
-- ---------------------------------------------------------------------------
-- SYGNATURA SIĘ ZMIENIA (7 → 8 argumentów), więc DROP starej + CREATE nowej,
-- z tego samego powodu co w `170`: dwie przeciążone funkcje wywróciłyby
-- PostgREST. Nowy argument ma DEFAULT, więc stary frontend i `supabase/test/*`
-- działają bez zmian. Ciało przepisane z `170` znak w znak; jedyna zmiana to
-- `p_telefon` → `guest_phone` (pusty napis zapisuje się jako NULL).
DROP FUNCTION IF EXISTS dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT);

CREATE OR REPLACE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false,
  p_dostawca_karty TEXT DEFAULT NULL,
  p_telefon TEXT DEFAULT NULL
)
RETURNS TABLE (claim_token UUID, event_id UUID, already_joined BOOLEAN, has_account BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_pending boolean;
  v_wymaga_akceptacji boolean;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
  v_telefon_clean text := nullif(btrim(coalesce(p_telefon, '')), '');
  v_istniejacy_token uuid;
  v_ma_wpis boolean;
  v_ma_konto boolean;
BEGIN
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;
  IF v_telefon_clean IS NOT NULL AND NOT telefon_poprawny(v_telefon_clean) THEN
    RAISE EXCEPTION 'Nieprawidłowy numer telefonu';
  END IF;

  SELECT require_approval INTO v_wymaga_akceptacji FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(v_email_clean)
  ) INTO v_ma_konto;

  SELECT ep.claim_token, true
    INTO v_istniejacy_token, v_ma_wpis
    FROM event_participants ep
   WHERE ep.event_id = p_event_id
     AND ep.guest_email IS NOT NULL
     AND lower(ep.guest_email) = lower(v_email_clean)
   ORDER BY (ep.claim_token IS NULL) DESC, ep.created_at
   LIMIT 1;

  IF v_ma_wpis THEN
    IF v_istniejacy_token IS NULL THEN
      RETURN QUERY SELECT NULL::uuid, p_event_id, true, v_ma_konto;
      RETURN;
    END IF;
    RETURN QUERY SELECT v_istniejacy_token, p_event_id, true, v_ma_konto;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN event_participants ep ON ep.user_id = u.id AND ep.event_id = p_event_id
     WHERE lower(u.email) = lower(v_email_clean)
  ) THEN
    RETURN QUERY SELECT NULL::uuid, p_event_id, true, true;
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM events
              WHERE id = p_event_id AND coalesce(zapisy_zamkniete, false)) THEN
    RAISE EXCEPTION 'Zapisy na ten mecz są zamknięte';
  END IF;

  PERFORM sync_reserve_claim(p_event_id);

  v_pending := coalesce(v_wymaga_akceptacji, false);
  v_rezerwa := CASE WHEN v_pending THEN false
                    ELSE czy_na_rezerwe(p_event_id, p_bramkarz) END;

  RETURN QUERY INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    guest_phone,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    sports_card_provider,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_telefon_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    CASE WHEN p_karta_sportowa THEN p_dostawca_karty ELSE NULL END,
    v_pending
  )
  RETURNING event_participants.claim_token, p_event_id, false, v_ma_konto;
END;
$$;

GRANT EXECUTE ON FUNCTION dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT, TEXT)
  TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Numery składu dla organizatora
-- ---------------------------------------------------------------------------
-- WYŁĄCZNIE przy `require_phone`: gracz podał numer w profilu, ale zgodził się
-- na telefon od organizatora tylko tam, gdzie mecz o niego prosił i powiedział
-- to w oknie zapisu. Zwykły mecz nie ujawnia nikomu niczego.
-- Organizator i delegat od składu (`can_manage_squad`, `089`) — dokładnie ci,
-- którzy mogą dopisać i wypisać gracza, więc też dzwonią w jego sprawie.
CREATE OR REPLACE FUNCTION telefony_skladu(p_event_id UUID)
RETURNS TABLE (uczestnik UUID, telefon TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ep.id,
         coalesce(nullif(btrim(p.phone), ''), nullif(btrim(ep.guest_phone), ''))
    FROM event_participants ep
    JOIN events e ON e.id = ep.event_id
    LEFT JOIN profiles p ON p.id = ep.user_id
   WHERE ep.event_id = p_event_id
     AND e.require_phone
     AND can_manage_squad(p_event_id)
     AND coalesce(nullif(btrim(p.phone), ''), nullif(btrim(ep.guest_phone), '')) IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION telefony_skladu(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION telefony_skladu(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Własny numer: odczyt i zapis
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION moj_telefon()
RETURNS TABLE (phone TEXT, phone_consent BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.phone, p.phone_consent FROM profiles p WHERE p.id = auth.uid();
$$;

-- Zapis przez funkcję, nie `upsert`: `INSERT … ON CONFLICT DO UPDATE` wymaga
-- SELECT-a na kolumnach czytanych z EXCLUDED, a po (7) `phone` nie jest już
-- czytelne przez API. Pusty numer kasuje numer i zgodę razem — ta sama reguła,
-- którą `/profil` stosował po swojej stronie.
CREATE OR REPLACE FUNCTION zapisz_moj_telefon(p_telefon TEXT, p_zgoda BOOLEAN DEFAULT false)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ja uuid := auth.uid();
  v_telefon text := nullif(btrim(coalesce(p_telefon, '')), '');
BEGIN
  IF v_ja IS NULL THEN
    RAISE EXCEPTION 'Musisz być zalogowany';
  END IF;
  IF v_telefon IS NOT NULL AND NOT telefon_poprawny(v_telefon) THEN
    RAISE EXCEPTION 'Nieprawidłowy numer telefonu';
  END IF;

  INSERT INTO profiles (id, phone, phone_consent)
  VALUES (v_ja, v_telefon, v_telefon IS NOT NULL AND coalesce(p_zgoda, false))
  ON CONFLICT (id) DO UPDATE
    SET phone = EXCLUDED.phone,
        phone_consent = EXCLUDED.phone_consent;
END;
$$;

REVOKE ALL ON FUNCTION moj_telefon() FROM PUBLIC;
REVOKE ALL ON FUNCTION zapisz_moj_telefon(TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION moj_telefon() TO authenticated;
GRANT EXECUTE ON FUNCTION zapisz_moj_telefon(TEXT, BOOLEAN) TO authenticated;

-- ---------------------------------------------------------------------------
-- 7. Numer z profilu przestaje być czytelny dla wszystkich
-- ---------------------------------------------------------------------------
-- Lista kolumn liczona z katalogu, nie wpisana na sztywno: `profiles` to
-- tabela, którą na świeżym projekcie Supabase potrafi założyć quickstart
-- (patrz `005`), więc produkcja może mieć kolumny, których repo nie zna —
-- sztywna lista odebrałaby je po cichu. DOKŁADASZ KOLUMNĘ DO `profiles` →
-- dopisz GRANT SELECT na niej, inaczej będzie zawsze pusta (tak jak w `127`).
DO $$
DECLARE
  v_kolumny text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO v_kolumny
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'profiles'
     AND column_name NOT IN ('phone', 'phone_consent');

  REVOKE SELECT ON profiles FROM anon, authenticated;
  EXECUTE format('GRANT SELECT (%s) ON profiles TO anon, authenticated', v_kolumny);
END;
$$;


-- ─────────────────────────────────────────────────────────────────────────
-- 199_turniej_pasek_i_to_ja.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 199_turniej_pasek_i_to_ja.sql — pasek „trwa turniej” i „To ja” bez czekania.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Prośba właściciela (2026-11-28): w dniu turnieju strona główna ma
-- mówić KAŻDEMU, także niezalogowanemu, że turniej trwa, a zawodnik ma jednym
-- wejściem znaleźć swoją drużynę i przypiąć ją do konta. Do tej pory drużynę
-- znajdował tylko ktoś, kto dostał link `/t/…` albo `/k/…`; reszta nie wiedziała
-- nawet, że turniej jest w Bojo.
--
-- 1. `pasek_turniejow()` — turnieje na pasek strony głównej: publiczne w toku
--    (`trwa`) i publiczne, które startują DZIŚ (w Polsce) — ludzie szukają
--    swojej drużyny na rozgrzewce, zanim organizator kliknie start. Zalogowany
--    zawodnik widzi też turniej „na link”, w którym gra. Dla jego drużyny
--    funkcja niesie najbliższy mecz (godzina, boisko, rywal).
--    SECURITY DEFINER, bo `turniej_zawodnicy` czyta wyłącznie zalogowany
--    (145), a funkcja zwraca o składzie tylko jedno: WŁASNĄ drużynę wołającego.
--
-- 2. `przejmij_wpis_zawodnika()` — „To ja” BEZ zatwierdzenia (decyzja
--    właściciela): zawodnik dopisany przez organizatora bez konta zostaje
--    przypięty do konta od razu. Stawką są jego gole i kartki, nie uprawnienia:
--    kapitanem robi WYŁĄCZNIE `turniej_druzyny.kapitan_id`, którego ta funkcja
--    nie dotyka, nawet gdy przejmowany wiersz ma `kapitan = true`. Edycja składu
--    zostaje za zatwierdzeniem (prośba „Chcę być kapitanem”, link `/k/…`).
--    Kapitan albo organizator dostaje powiadomienie `turniej_to_ja` i może
--    przypięcie cofnąć (`odlacz_konto_zawodnika()`), żeby „ktoś nie namieszał”.
--    Ślad zostaje w `turniej_prosby` (typ 'to_ja', od razu 'przyjeta').
--
-- 3. `odlacz_konto_zawodnika()` — cofnięcie przypięcia przez kapitana albo
--    zarządzającego. Wiersz zostaje (z golami), traci tylko konto. Kapitana
--    drużyny odpina wyłącznie zarządzający i wtedy drużyna traci kapitana.
--
-- 4. DOMYKA LUKĘ: polityka „Przypisz sie do wolnego wpisu” (145) pozwalała
--    zalogowanemu zaktualizować DOWOLNE kolumny wolnego wiersza składu, byle
--    ustawił w nim siebie — także `druzyna_id` (przeniesienie wpisu do innej
--    drużyny), `imie` i `kapitan`, z pominięciem zasady „jedna drużyna na osobę
--    w turnieju”. Frontend z niej nie korzysta (wszystkie przypięcia idą przez
--    funkcje SECURITY DEFINER), więc polityka znika, a „To ja” idzie przez (2).
--
-- Pasek wyświetla `BanerTurniejuNaZywo` w nagłówku `/` i `/moje-gry` (zbudowany
-- równolegle na masterze, #512); ta funkcja jest jego źródłem danych.
--
-- Same dokładające zmiany (funkcje, DROP POLICY), automatem. Idempotentna.
-- ============================================================================

-- ── 1. Pasek na stronie głównej ─────────────────────────────────────────────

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
  kandydaci AS (
    SELECT t.*
      FROM turnieje t, dzis
     WHERE t.status = 'trwa'
        OR (t.status IN ('zapisy', 'zamkniete_zapisy') AND t.data_startu = dzis.d)
  ),
  moje AS (
    SELECT z.turniej_id, d.id AS druzyna_id, d.nazwa
      FROM turniej_zawodnicy z
      JOIN turniej_druzyny d ON d.id = z.druzyna_id
     WHERE z.user_id = auth.uid()
       AND auth.uid() IS NOT NULL
       AND d.status NOT IN ('odrzucona', 'wycofana')
  )
  SELECT k.id, k.nazwa, k.miasto, k.status, k.data_startu, k.godzina_startu,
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
   ORDER BY (m.druzyna_id IS NOT NULL) DESC, (k.status = 'trwa') DESC,
            k.data_startu, k.godzina_startu NULLS LAST, k.created_at;
$$;

REVOKE ALL ON FUNCTION pasek_turniejow() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pasek_turniejow() TO anon, authenticated;


-- ── 2. „To ja” bez zatwierdzenia ────────────────────────────────────────────

CREATE OR REPLACE FUNCTION przejmij_wpis_zawodnika(p_zawodnik uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_z       turniej_zawodnicy%ROWTYPE;
  v_druzyna turniej_druzyny%ROWTYPE;
  v_turniej turnieje%ROWTYPE;
  v_inna    turniej_druzyny%ROWTYPE;
  v_kto     text;
  v_odbiorca uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Zaloguj się, żeby przypisać się do drużyny.';
  END IF;

  SELECT * INTO v_z FROM turniej_zawodnicy z WHERE z.id = p_zawodnik FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie znaleziono zawodnika.'; END IF;
  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = v_z.druzyna_id;
  SELECT * INTO v_turniej FROM turnieje t WHERE t.id = v_z.turniej_id;

  IF v_turniej.status IN ('zakonczony', 'odwolany') THEN
    RAISE EXCEPTION 'Ten turniej jest już zamknięty.';
  END IF;
  IF v_druzyna.status IN ('odrzucona', 'wycofana') THEN
    RAISE EXCEPTION 'Ta drużyna nie bierze udziału w turnieju.';
  END IF;

  -- Jedna drużyna na osobę w turnieju (jak 172/186).
  SELECT d.* INTO v_inna
    FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
   WHERE z.turniej_id = v_turniej.id AND z.user_id = auth.uid();
  IF FOUND THEN
    IF v_inna.id = v_druzyna.id THEN
      RAISE EXCEPTION 'Już grasz w tej drużynie.';
    END IF;
    RAISE EXCEPTION 'Grasz już w tym turnieju w drużynie %.', v_inna.nazwa;
  END IF;

  IF v_z.user_id IS NOT NULL THEN
    RAISE EXCEPTION 'To miejsce w składzie jest już przypisane do konta.';
  END IF;

  -- Wyłącznie `user_id`. `kapitan`, `imie`, `numer` zostają, a uprawnienia
  -- kapitana (`kapitan_id` drużyny) się NIE zmieniają.
  UPDATE turniej_zawodnicy z SET user_id = auth.uid() WHERE z.id = v_z.id;

  -- Ślad: kto i kiedy powiedział „to ja”. Od razu przyjęta, przez siebie.
  INSERT INTO turniej_prosby (turniej_id, druzyna_id, user_id, typ, zawodnik_id,
                              status, rozpatrzona_at, rozpatrzyl)
  VALUES (v_turniej.id, v_druzyna.id, auth.uid(), 'to_ja', v_z.id,
          'przyjeta', now(), auth.uid());

  -- Czekające prośby tej osoby w tym turnieju tracą sens: ma już drużynę.
  -- Wyjątek: prośba o kapitana TEJ drużyny (jak w `rozpatrz_prosbe_do_druzyny`).
  UPDATE turniej_prosby p
     SET status = 'odrzucona', rozpatrzona_at = now(), rozpatrzyl = auth.uid()
   WHERE p.turniej_id = v_turniej.id AND p.user_id = auth.uid() AND p.status = 'czeka'
     AND NOT (p.druzyna_id = v_druzyna.id AND p.typ = 'kapitan');

  -- Informacja, nie prośba: kapitan, a bez kapitana organizator.
  SELECT coalesce(NULLIF(btrim(p.display_name), ''), 'Gracz') INTO v_kto
    FROM profiles p WHERE p.id = auth.uid();
  v_odbiorca := coalesce(v_druzyna.kapitan_id, v_turniej.organizator_id);
  IF v_odbiorca IS NOT NULL AND v_odbiorca <> auth.uid() THEN
    INSERT INTO notifications (user_id, type, title, body, turniej_id)
    VALUES (v_odbiorca, 'turniej_to_ja',
            coalesce(v_kto, 'Gracz') || ' przypisał(a) się do składu',
            v_druzyna.nazwa || ': „' || v_z.imie || '” to teraz konto ' || coalesce(v_kto, 'Gracz')
              || '. Jeśli to pomyłka, odepnij konto na ekranie drużyny.',
            v_turniej.id);
  END IF;

  RETURN v_druzyna.id;
END $$;

REVOKE ALL ON FUNCTION przejmij_wpis_zawodnika(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION przejmij_wpis_zawodnika(uuid) TO authenticated;


-- ── 3. Cofnięcie przypięcia ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION odlacz_konto_zawodnika(p_zawodnik uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_z       turniej_zawodnicy%ROWTYPE;
  v_druzyna turniej_druzyny%ROWTYPE;
BEGIN
  SELECT * INTO v_z FROM turniej_zawodnicy z WHERE z.id = p_zawodnik FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie znaleziono zawodnika.'; END IF;
  SELECT * INTO v_druzyna FROM turniej_druzyny d WHERE d.id = v_z.druzyna_id;

  IF NOT czy_kapitan_druzyny(v_druzyna.id) THEN
    RAISE EXCEPTION 'Konto odpina kapitan drużyny albo organizator.';
  END IF;
  IF v_z.user_id IS NULL THEN
    RETURN;
  END IF;
  IF v_z.user_id = v_druzyna.kapitan_id THEN
    IF NOT czy_zarzadza_druzynami(v_druzyna.turniej_id) THEN
      RAISE EXCEPTION 'Kapitana odpina organizator turnieju.';
    END IF;
    UPDATE turniej_druzyny d SET kapitan_id = NULL WHERE d.id = v_druzyna.id;
  END IF;

  UPDATE turniej_zawodnicy z SET user_id = NULL WHERE z.id = v_z.id;
END $$;

REVOKE ALL ON FUNCTION odlacz_konto_zawodnika(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION odlacz_konto_zawodnika(uuid) TO authenticated;


-- ── 4. Luka w polityce samodzielnego przypisania ────────────────────────────

DROP POLICY IF EXISTS "Przypisz sie do wolnego wpisu" ON turniej_zawodnicy;


-- ─────────────────────────────────────────────────────────────────────────
-- 200_turniej_sety_i_male_punkty.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 200: siatkówka w turnieju: zasady setów i małe punkty w tabeli.
--
-- DLACZEGO (III Mikołajkowy Turniej MIX, Lipnica Wielka, 19.12.2026:
-- 10 drużyn, każdy z każdym, „2 sety do 15 z przewagą”, grane zawsze oba):
--
-- 1. ZASADY SETÓW. Turniej nie wiedział, ile setów gra się w meczu ani do
--    ilu punktów. Konsola prowadzącego liczyła punkty, ale nie podpowiadała
--    końca seta ani meczu, a `setOsiagnalProg()` (lib/turniejWynik.ts) nie
--    miał skąd wziąć progu.
--      • `liczba_setow`   — ile setów najwyżej (do wygrania większości) albo
--                           dokładnie (gdy `wszystkie_sety`),
--      • `wszystkie_sety` — grane są zawsze wszystkie sety, więc przy parzystej
--                           liczbie mecz może skończyć się remisem (np. 1:1),
--      • `set_do_punktow` — próg seta, wygrana z przewagą dwóch punktów.
--    Same podpowiedzi w UI: baza niczego tu nie egzekwuje, prowadzący może
--    zakończyć set i mecz wcześniej albo później (tak jak zegar z 182).
--
-- 2. MAŁE PUNKTY. Przy dwóch setach mecz kończy się 2:0, 1:1 albo 0:2, więc
--    „sety zdobyte” niczego nie rozstrzygają i przy równych punktach i równym
--    bilansie setów kolejność wyznaczał ALFABET. Siatkówka rozstrzyga to
--    małymi punktami. `kolejnosc_w_grupie()` dokłada bilans małych punktów
--    (suma z `turniej_mecze.sety`) po bilansie i liczbie zdobytych setów;
--    w sportach bez setów jest zero po obu stronach, więc nic się nie zmienia.
--    Ta sama kolejność co `posortujTabele()` we froncie.
--
-- Same ADD COLUMN IF NOT EXISTS i CREATE OR REPLACE: daje się puścić drugi raz.

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS liczba_setow   int     NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS wszystkie_sety boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS set_do_punktow int     NOT NULL DEFAULT 25;

ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_liczba_setow_check;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_liczba_setow_check
  CHECK (liczba_setow BETWEEN 1 AND 7);
ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_set_do_punktow_check;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_set_do_punktow_check
  CHECK (set_do_punktow BETWEEN 5 AND 50);

COMMENT ON COLUMN turnieje.liczba_setow IS
  'Siatkówka: ile setów najwyżej w meczu (do wygrania większości), albo dokładnie, gdy wszystkie_sety (200).';
COMMENT ON COLUMN turnieje.wszystkie_sety IS
  'Siatkówka: grane zawsze wszystkie sety, remis możliwy przy parzystej liczbie (200).';
COMMENT ON COLUMN turnieje.set_do_punktow IS
  'Siatkówka: do ilu punktów set, z przewagą dwóch (200). Podpowiedź dla prowadzącego.';


-- Małe punkty jednej strony z `sety` (jsonb [{a,b},…]). NULL → 0. Set z
-- `"trwa": true` to set W TOKU (konsola zapisuje go przy każdym punkcie, żeby
-- przetrwał odświeżenie) i nie liczy się, tak jak nie liczy się do wyniku.
CREATE OR REPLACE FUNCTION male_punkty(p_sety jsonb, p_strona text)
RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(sum((s->>p_strona)::int), 0)::int
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_sety) = 'array' THEN p_sety ELSE '[]'::jsonb END) s
   WHERE NOT coalesce((s->>'trwa')::boolean, false)
$$;


-- Ciało z 179, z dołożonym bilansem małych punktów w sortowaniu.
CREATE OR REPLACE FUNCTION kolejnosc_w_grupie(p_grupa uuid)
RETURNS uuid[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_liczone uuid[];
  v_wynik   uuid[];
  v_reszta  uuid[] := '{}';
  v_n       int;
  v_d       uuid;
  v_poz     int;
  i         int;
  j         int := 1;
  v_reczna  uuid[];
BEGIN
  WITH druzyny AS (
    SELECT d.id, d.nazwa, CASE WHEN d.grupa_id = p_grupa THEN d.pozycja_recznie END AS reczna
      FROM turniej_druzyny d
     WHERE d.grupa_id = p_grupa
        OR d.id IN (SELECT m.druzyna_a_id FROM turniej_mecze m WHERE m.grupa_id = p_grupa
                    UNION SELECT m.druzyna_b_id FROM turniej_mecze m WHERE m.grupa_id = p_grupa)
  ), rozegrane AS (
    SELECT m.druzyna_a_id AS dom, m.druzyna_b_id AS gosc, m.wynik_a AS bd, m.wynik_b AS bg, m.zwyciezca_id,
           male_punkty(m.sety, 'a') AS md, male_punkty(m.sety, 'b') AS mg
      FROM turniej_mecze m
     WHERE m.grupa_id = p_grupa AND m.status IN ('zakonczony','walkower')
       AND m.druzyna_a_id IS NOT NULL AND m.druzyna_b_id IS NOT NULL
  ), strony AS (
    SELECT dom AS druzyna, bd AS zdobyte, bg AS stracone, md AS male_z, mg AS male_s, zwyciezca_id FROM rozegrane
    UNION ALL
    SELECT gosc, bg, bd, mg, md, zwyciezca_id FROM rozegrane
  ), dorobek AS (
    SELECT dr.id, dr.nazwa,
      coalesce(sum(CASE WHEN s.druzyna IS NULL THEN 0
                        WHEN s.zwyciezca_id = dr.id THEN t.punkty_za_wygrana
                        WHEN s.zwyciezca_id IS NULL THEN t.punkty_za_remis
                        ELSE 0 END), 0) AS punkty,
      coalesce(sum(s.zdobyte), 0) - coalesce(sum(s.stracone), 0) AS roznica,
      coalesce(sum(s.zdobyte), 0) AS zdobyte,
      coalesce(sum(s.male_z), 0) - coalesce(sum(s.male_s), 0) AS male_roznica
    FROM druzyny dr
    JOIN turniej_grupy g ON g.id = p_grupa
    JOIN turnieje t ON t.id = g.turniej_id
    LEFT JOIN strony s ON s.druzyna = dr.id
    GROUP BY dr.id, dr.nazwa
  )
  SELECT array_agg(id ORDER BY punkty DESC, roznica DESC, zdobyte DESC, male_roznica DESC, nazwa)
    INTO v_liczone FROM dorobek;

  v_n := coalesce(array_length(v_liczone, 1), 0);
  IF v_n = 0 THEN RETURN '{}'; END IF;
  v_wynik := array_fill(NULL::uuid, ARRAY[v_n]);

  FOR i IN 1 .. v_n LOOP
    v_d := v_liczone[i];
    SELECT CASE WHEN d.grupa_id = p_grupa THEN d.pozycja_recznie END INTO v_poz
      FROM turniej_druzyny d WHERE d.id = v_d;
    IF v_poz IS NOT NULL AND v_poz BETWEEN 1 AND v_n AND v_wynik[v_poz] IS NULL THEN
      v_wynik[v_poz] := v_d;
    ELSE
      v_reszta := v_reszta || v_d;
    END IF;
  END LOOP;
  FOR i IN 1 .. v_n LOOP
    IF v_wynik[i] IS NULL THEN
      v_wynik[i] := v_reszta[j];
      j := j + 1;
    END IF;
  END LOOP;

  SELECT g.kolejnosc_reczna INTO v_reczna FROM turniej_grupy g WHERE g.id = p_grupa;
  IF v_reczna IS NOT NULL AND array_length(v_reczna, 1) > 0 THEN
    v_wynik := ARRAY(SELECT x FROM unnest(v_reczna) WITH ORDINALITY u(x, n) WHERE x = ANY(v_wynik) ORDER BY n)
            || ARRAY(SELECT x FROM unnest(v_wynik) WITH ORDINALITY u(x, n) WHERE NOT (x = ANY(v_reczna)) ORDER BY n);
  END IF;
  RETURN v_wynik;
END $$;

GRANT EXECUTE ON FUNCTION kolejnosc_w_grupie(uuid) TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 201_turniej_bez_wynikow_i_automat.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 201_turniej_bez_wynikow_i_automat.sql — turniej bez wyników, mecze
-- zmieniające się same według godzin i czas gry ustawiany na meczu.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Turniej „Dzieci grają dla dzieci – Gramy dla Amelii” (Luboń,
-- 5.12.2026): 22 drużyny dzieci, trzy tury po 7–8 drużyn, trzy boiska,
-- KAŻDY Z KAŻDYM I BEZ WYNIKÓW. Najważniejszy jest terminarz: kto, kiedy,
-- na którym boisku, kto pauzuje. Bojo umiało dotąd wyłącznie turniej
-- z wynikiem, tabelą i podium. Decyzje właściciela z 2026-12-02:
--
-- 1. `turnieje.bez_wynikow` — interfejs chowa wynik, tabele, klasyfikację
--    strzelców, podium i wyróżnienia; konsola prowadzącego zostaje przy
--    starcie i końcu meczu. Baza dalej trzyma `wynik_a/b` (0:0) — kolumny
--    są NOT NULL, a flaga dotyczy POKAZYWANIA, nie modelu.
--
-- 2. `turnieje.tryb_meczow` — organizator WYBIERA:
--      'reczny'        prowadzący klika „Start” i „Koniec” (jak dotąd),
--      'automatyczny'  mecz rusza o `zaplanowany_at` i kończy się po czasie
--                      gry; zadanie `pg_cron` co minutę, bez człowieka.
--    Automat ma sens przy turnieju bez wyników (nikt nie musi stać przy
--    konsoli), ale nie jest do niego przypięty — to dwie osobne decyzje.
--
-- 3. `turniej_mecze.czas_gry_min` — czas gry JEDNEGO meczu, NULL = czas
--    z turnieju. Tura 1 gra po 11 min, tury 2 i 3 po 12 min, a turniej ma
--    jeden `czas_meczu_min`. Na meczu, nie na grupie: skrypt wgrywający
--    terminarz ustawia go wprost, a każdy widok, który ma w ręku mecz, nie
--    musi dociągać grupy.
--
-- Same dokładające zmiany (kolumny, funkcja, zadanie cron), automatem.
-- Daje się puścić drugi raz.
-- ============================================================================

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS bez_wynikow boolean NOT NULL DEFAULT false;

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS tryb_meczow text NOT NULL DEFAULT 'reczny';

ALTER TABLE turnieje DROP CONSTRAINT IF EXISTS turnieje_tryb_meczow_check;
ALTER TABLE turnieje ADD CONSTRAINT turnieje_tryb_meczow_check
  CHECK (tryb_meczow IN ('reczny', 'automatyczny'));

ALTER TABLE turniej_mecze
  ADD COLUMN IF NOT EXISTS czas_gry_min integer;

ALTER TABLE turniej_mecze DROP CONSTRAINT IF EXISTS turniej_mecze_czas_gry_zakres;
ALTER TABLE turniej_mecze ADD CONSTRAINT turniej_mecze_czas_gry_zakres
  CHECK (czas_gry_min IS NULL OR czas_gry_min BETWEEN 1 AND 120);

COMMENT ON COLUMN turnieje.bez_wynikow IS
  'Turniej bez wyników (201): interfejs nie pokazuje wyniku, tabel, strzelców ani podium.';
COMMENT ON COLUMN turnieje.tryb_meczow IS
  'reczny = start/koniec klika prowadzący; automatyczny = pg_cron według zaplanowany_at (201).';
COMMENT ON COLUMN turniej_mecze.czas_gry_min IS
  'Czas gry tego meczu w minutach; NULL = turnieje.czas_meczu_min (201).';


-- ── Automat: start i koniec meczów według godzin ───────────────────────────
-- Koniec liczony od PÓŹNIEJSZEJ z dwóch chwil: planowej i faktycznego startu.
-- Prowadzący może w trybie automatycznym wystartować mecz ręcznie później
-- (dzieci nie zeszły z boiska) — wtedy automat nie ucina mu meczu po czasie
-- liczonym od planu, tylko daje pełny czas gry.
--
-- Mecze bez obu drużyn i bez godziny automat pomija: nie ma czego startować.
-- Kończy wyłącznie 'zaplanowany'/'trwa', więc walkower, mecz odwołany i mecz
-- zakończony ręką zostają nietknięte. Zwycięzcę liczy jak `zakoncz_mecz()`
-- (147), bez karnych; automat dotyczy w praktyce grup i ligi, a w drabince
-- remis zostaje bez zwycięzcy i czeka na prowadzącego (patrz niżej).

CREATE OR REPLACE FUNCTION przestaw_mecze_automatyczne(p_teraz timestamptz DEFAULT now())
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ile_start  integer;
  v_ile_koniec integer;
BEGIN
  -- 1. Koniec: wszystko, czego czas gry minął (także mecz, który automat
  --    przegapił w całości, np. po przerwie w działaniu crona).
  WITH do_konca AS (
    SELECT m.id,
           greatest(m.zaplanowany_at, coalesce(m.rozpoczety_at, m.zaplanowany_at))
             + make_interval(mins => coalesce(m.czas_gry_min, t.czas_meczu_min)) AS koniec_at,
           coalesce(m.czas_gry_min, t.czas_meczu_min) AS minut
      FROM turniej_mecze m
      JOIN turnieje t ON t.id = m.turniej_id
     WHERE t.tryb_meczow = 'automatyczny'
       AND t.status IN ('zapisy', 'zamkniete_zapisy', 'trwa')
       AND m.status IN ('zaplanowany', 'trwa')
       AND m.zaplanowany_at IS NOT NULL
       AND m.druzyna_a_id IS NOT NULL AND m.druzyna_b_id IS NOT NULL
       -- Remis w drabince wymaga karnych, a tych automat nie zna.
       AND (m.faza IN ('grupa', 'liga') OR m.wynik_a <> m.wynik_b)
  )
  UPDATE turniej_mecze m SET
    status        = 'zakonczony',
    rozpoczety_at = coalesce(m.rozpoczety_at, m.zaplanowany_at),
    zakonczony_at = d.koniec_at,
    zegar_od      = NULL,
    zegar_sekundy = d.minut * 60,
    zwyciezca_id  = CASE WHEN m.wynik_a > m.wynik_b THEN m.druzyna_a_id
                         WHEN m.wynik_b > m.wynik_a THEN m.druzyna_b_id END
    FROM do_konca d
   WHERE m.id = d.id AND d.koniec_at <= p_teraz;
  GET DIAGNOSTICS v_ile_koniec = ROW_COUNT;

  -- 2. Start: mecz, którego godzina przyszła. Zegar rusza od planowej
  --    godziny, nie od chwili przebiegu crona — inaczej każdy mecz miałby
  --    do minuty „spóźnienia” na zegarze.
  UPDATE turniej_mecze m SET
    status        = 'trwa',
    rozpoczety_at = m.zaplanowany_at,
    zegar_od      = m.zaplanowany_at,
    zegar_sekundy = 0,
    polowa        = 1
    FROM turnieje t
   WHERE t.id = m.turniej_id
     AND t.tryb_meczow = 'automatyczny'
     AND t.status IN ('zapisy', 'zamkniete_zapisy', 'trwa')
     AND m.status = 'zaplanowany'
     AND m.zaplanowany_at IS NOT NULL
     AND m.zaplanowany_at <= p_teraz
     AND m.druzyna_a_id IS NOT NULL AND m.druzyna_b_id IS NOT NULL;
  GET DIAGNOSTICS v_ile_start = ROW_COUNT;

  RETURN v_ile_start + v_ile_koniec;
END $$;

-- Wyłącznie dla crona i SQL Editora. Dostępna dla `anon` pozwalałaby
-- przyspieszyć cudzy turniej podsuniętym `p_teraz`.
REVOKE ALL ON FUNCTION przestaw_mecze_automatyczne(timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION przestaw_mecze_automatyczne(timestamptz) FROM anon, authenticated;


-- ── Harmonogram — co minutę ────────────────────────────────────────────────
-- Wzorem `143`: bez `pg_cron` (baza testowa) migracja ma przejść.
-- Co minutę, bo mecz trwa 10–15 minut, a przerwa między meczami 4 minuty:
-- rzadszy przebieg pokazywałby na tablicy mecz, który już się skończył.
-- Przy braku turniejów w trybie automatycznym przebieg to dwa puste UPDATE-y.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('bojo-turniej-automat')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'bojo-turniej-automat');
    PERFORM cron.schedule(
      'bojo-turniej-automat',
      '* * * * *',
      'SELECT przestaw_mecze_automatyczne()'
    );
    RAISE NOTICE 'Zadanie bojo-turniej-automat ustawione co minutę.';
  ELSE
    RAISE NOTICE 'pg_cron niewłączony — tryb automatyczny meczów turnieju NIE zadziała. Włącz: Database → Extensions → pg_cron, potem uruchom ten blok ponownie.';
  END IF;
END
$$;

-- SPRAWDZENIE PO URUCHOMIENIU:
--   SELECT jobname, schedule, active FROM cron.job WHERE jobname = 'bojo-turniej-automat';
--   SELECT przestaw_mecze_automatyczne();   -- ile meczów przestawił


-- ─────────────────────────────────────────────────────────────────────────
-- 202_turnieje_organizatorow_publiczne.sql
-- ─────────────────────────────────────────────────────────────────────────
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


-- ─────────────────────────────────────────────────────────────────────────
-- 203_indeksy_moich_list.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 203_indeksy_moich_list.sql — indeksy pod „moje” listy i dzwonek.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Zgłoszenie z 2026-12-04: „mega długo się znowu ładują moje mecze
-- i turnieje”. Pomiar ekranu `/moje-gry` na lokalnym stosie pokazał, że
-- zapytania, na które czeka ten ekran (i dzwonek na KAŻDYM ekranie), filtrują
-- po kolumnie, od której nie zaczyna się żaden indeks. Postgres czyta wtedy
-- całą tabelę, a koszt rośnie razem z bazą: stąd „znowu”, bo nic się nie
-- zepsuło, tylko tabel przybyło (turnieje, powiadomienia o każdym golu).
--
--   * `notifications`: dzwonek bierze 20 najnowszych WŁASNYCH wpisów
--     (RLS `auth.uid() = user_id`, `ORDER BY created_at DESC LIMIT 20`).
--     Bez indeksu to przegląd i sortowanie CAŁEJ tabeli powiadomień, czyli
--     najszybciej rosnącej tabeli w bazie, przy każdym wejściu na ekran.
--   * `event_participants`: „moje mecze” i licznik na dolnej nawigacji
--     (`.eq('user_id', …)`). Unikalny indeks z `002` zaczyna się od
--     `event_id`, więc filtrowi po `user_id` nie pomaga.
--   * `event_comments`: plakietki nieprzeczytanych (`.in('event_id', …)`)
--     i rozmowa meczu (`event_id` + `created_at`); nie było żadnego indeksu.
--   * `turniej_zawodnicy`, `turniej_osoby`: „moje turnieje”. Oba indeksy
--     z `145` zaczynają się od `turniej_id`.
--   * `dm_messages`: lista rozmów prywatnych szuka po obu stronach pary,
--     a `dm_messages_rozmowa_czas` (`125`) pokrywa tylko `low_user_id`.
--
-- Same dokładające zmiany (CREATE INDEX IF NOT EXISTS), idą automatem
-- i dają się puścić drugi raz. Bez CONCURRENTLY, bo migracja idzie
-- w transakcji; tabele są na tyle małe, że blokada zapisu trwa ułamek sekundy.
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_notifications_user_czas
  ON notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_participants_user
  ON event_participants (user_id) WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_event_comments_event_czas
  ON event_comments (event_id, created_at);

CREATE INDEX IF NOT EXISTS idx_zawodnicy_user
  ON turniej_zawodnicy (user_id) WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_turniej_osoby_user
  ON turniej_osoby (user_id);

CREATE INDEX IF NOT EXISTS idx_dm_messages_high_czas
  ON dm_messages (high_user_id, created_at);


-- ─────────────────────────────────────────────────────────────────────────
-- 204_turniej_wpisowe_bez_kwoty.sql
-- ─────────────────────────────────────────────────────────────────────────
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


-- ─────────────────────────────────────────────────────────────────────────
-- 205_indeksy_turnieju_i_naglowka.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 205_indeksy_turnieju_i_naglowka.sql — dwa indeksy pod zapytania, które idą
-- co chwilę, a czytały całą tabelę.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Przegląd z 2026-12-07 („coś zajmuje dużo czasu, może indeksy?”):
-- porównanie każdego filtra z `lib/` z indeksami w bazie. Dwa gorące zapytania
-- nie miały żadnego indeksu zaczynającego się od filtrowanej kolumny:
--
--   * `turniej_zdarzenia.turniej_id` — gole, kartki i asysty CAŁEGO turnieju
--     (`getZdarzeniaTurnieju()`): strona turnieju w trakcie gry pyta o nie
--     co 15 s, u każdego widza. Indeksy z `147` zaczynają się od `mecz_id`
--     i `zawodnik_id`, więc Postgres przeglądał zdarzenia WSZYSTKICH
--     turniejów, rosnące z każdym rozegranym meczem w Bojo.
--   * `fields.manager_id` — „czy zarządzam obiektem” (`hasManagedVenue()`)
--     pyta nagłówek każdego zalogowanego. Bez indeksu to przegląd całego
--     katalogu boisk (dziesiątki tysięcy wierszy po imporcie z OSM).
--     Częściowy: zarządcę ma garstka obiektów.
--
-- Same dokładające zmiany (CREATE INDEX IF NOT EXISTS): idą automatem i dają
-- się puścić drugi raz. Bez CONCURRENTLY, bo migracja idzie w transakcji
-- (wzorzec `203`).
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_zdarzenia_turniej_czas
  ON turniej_zdarzenia (turniej_id, created_at);

CREATE INDEX IF NOT EXISTS idx_fields_manager
  ON fields (manager_id) WHERE manager_id IS NOT NULL;


-- ─────────────────────────────────────────────────────────────────────────
-- 206_nieprzeczytane_rozmowy.sql
-- ─────────────────────────────────────────────────────────────────────────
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


-- ─────────────────────────────────────────────────────────────────────────
-- 207_lipnica_publiczna.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 207: III Mikołajkowy Turniej Siatkówki MIX (Lipnica Wielka, 19.12.2026)
-- widoczny dla wszystkich.
--
-- DLACZEGO: skrypt `supabase/turniej_mikolajkowy_lipnica.sql` zakładał go jako
-- „Tylko z linku” (`na_link`) do czasu zgody organizatora, więc nie było go
-- na liście turniejów. Decyzja właściciela 2026-12-07: domyślnie wszystko
-- jest widoczne, ukrywa się tylko celowo (panel → Ustawienia → Widoczność).
-- Ta sama reguła co kreator (`publiczny`) i domyślna kolumny (145).
--
-- Dotyka WYŁĄCZNIE tego turnieju (stały identyfikator ze skryptu) i tylko
-- wtedy, gdy nadal jest `na_link`: jeśli ktoś w międzyczasie ustawił inną
-- widoczność świadomie (np. `prywatny`), migracja jej nie nadpisze. Gdy
-- turnieju nie ma (świeża baza), nic się nie dzieje. Daje się puścić drugi raz.

UPDATE turnieje
   SET widocznosc = 'publiczny'
 WHERE id = md5('bojo-mikolajkowy-lipnica-2026')::uuid
   AND widocznosc = 'na_link';


-- ─────────────────────────────────────────────────────────────────────────
-- 208_nazwy_obiektow_bez_dlugiego_myslnika.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 208: nazwy obiektów bez długiego myślnika (audyt pierwszej wizyty 2026-12-10, 7.3)
--
-- DLACZEGO. Import z OSM składał nazwę obiektu z dwóch części długim
-- myślnikiem: „Ośrodek Przywodny Rataje — boisko piłkarskie”. Taka nazwa stała
-- na karcie meczu na samej górze strony głównej, a zasada repo (AGENTS.md)
-- zakazuje „—” w treści widocznej dla użytkownika. Właściciel wybrał poprawkę
-- RAZ, w bazie, zamiast zamiany przy każdym wyświetleniu w kilkunastu miejscach.
--
-- Zamiana: „A — b” → „A, b”. Ta sama zamiana w `events.field_name`, bo mecz
-- trzyma kopię nazwy obiektu z chwili założenia i to ona jest na karcie.
--
-- Adresy stron obiektów się nie zmieniają: slug (`slugBoiska()`) kończy się
-- fragmentem identyfikatora, a myślnik i przecinek `slugify()` i tak zjada.
-- `fields.szukaj_norm` jest kolumną generowaną, przelicza się sama.
--
-- DA SIĘ PUŚCIĆ DRUGI RAZ: drugi przebieg nie znajduje już żadnego „—”.

UPDATE fields
SET name = btrim(regexp_replace(name, '\s*—\s*', ', ', 'g'), ', ')
WHERE name LIKE '%—%';

UPDATE events
SET field_name = btrim(regexp_replace(field_name, '\s*—\s*', ', ', 'g'), ', ')
WHERE field_name LIKE '%—%';


-- ─────────────────────────────────────────────────────────────────────────
-- 209_turniej_sklad_publiczny.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 209_turniej_sklad_publiczny.sql — skład drużyny turnieju widzi każdy
-- ----------------------------------------------------------------------------
-- PO CO. Decyzja właściciela z 2026-12-10, po drugim przeglądzie pierwszej
-- wizyty: kafel „Gram w drużynie” na stronie turnieju prowadził zawodnika
-- z linku do kłódki „Zaloguj się, żeby zobaczyć skład”. To dokładnie ta osoba,
-- którą turniej ma wciągnąć do Bojo, a dostawała ścianę. Właściciel: „ma
-- wyświetlać listę graczy”, z imieniem i nazwiskiem.
--
-- CO SIĘ ZMIENIA. Polityka "Sklad czyta zalogowany" z `145` (ściana
-- logowania) ustępuje "Sklad czyta kazdy". Zapis składu bez zmian: dopisuje
-- i kasuje kapitan albo organizator, „to ja” wymaga konta.
--
-- Telefon kapitana zostaje schowany (to kolumna `turniej_druzyny`, odebrana
-- grantem w `145`, ta migracja jej nie dotyka). Zdarzenia meczu (strzelcy)
-- były publiczne już od `147`.
-- ============================================================================

DROP POLICY IF EXISTS "Sklad czyta zalogowany" ON turniej_zawodnicy;
DROP POLICY IF EXISTS "Sklad czyta kazdy" ON turniej_zawodnicy;
CREATE POLICY "Sklad czyta kazdy" ON turniej_zawodnicy FOR SELECT USING (true);


-- ─────────────────────────────────────────────────────────────────────────
-- 211_powtorny_zapis_goscia_bez_tokenu.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 211 — powtórzony zapis gościa nie oddaje cudzego tokenu
--
-- DLACZEGO. `dolacz_do_meczu_jako_goscie()` od `085` przy adresie, który już
-- jest na liście meczu, zwracała ISTNIEJĄCY `claim_token` tego wpisu. Miało to
-- chronić przed duplikatem przy podwójnym dotknięciu „Zapisz się”, ale token
-- jest sekretem na okaziciela (`127`, `128`): kto go ma, ten wypisuje gościa
-- albo przejmuje jego wpis na własne konto. Do zdobycia cudzego tokenu
-- wystarczały więc link do meczu i e-mail kolegi z grupowego czatu, a front
-- zapamiętywał token na urządzeniu i od razu pokazywał „Mój zapis”.
-- Zgłoszone w przeglądzie z 12.12.2026 (A4.13, docs/audyt-lovable-2026-12.md, S1).
--
-- Ta sama odpowiedź mówiła też (`has_account`), czy podany adres ma konto
-- w Bojo, i to bez zakładania żadnego wpisu (S2).
--
-- CO ROBI. Ciało z `198` (ostatnia definicja), zmienione tylko w gałęziach
-- „adres już jest na liście”:
--   • token nie wraca; zamiast niego właściciel adresu dostaje mail „zapis”
--     z linkiem do swojego wpisu (ten sam co po pierwszym zapisie, więc bez
--     zmian w funkcji brzegowej `powiadom-goscia`). Kto zgubił link na nowym
--     telefonie, odzyskuje go ze skrzynki, czyli tam, gdzie dowodem jest
--     dostęp do adresu, a nie jego znajomość;
--   • `has_account` w tych gałęziach jest zawsze `false`.
-- Podwójne dotknięcie dalej nie tworzy duplikatu: drugie wywołanie trafia
-- w tę samą gałąź i niczego nie wstawia.
--
-- CZEGO NIE ZMIENIA (świadomie):
--   • `already_joined = true` nadal mówi, że adres jest na liście TEGO meczu.
--     Bez tego nie da się uczciwie odpowiedzieć osobie, która zapisuje się
--     drugi raz, a skład meczu (imiona) jest i tak publiczny.
--   • `has_account` przy ŚWIEŻYM wpisie zostaje: steruje oknem po zapisie
--     (logowanie zamiast rejestracji). Sprawdzenie adresu tą drogą zostawia
--     wpis widoczny dla organizatora i wysyła mail na sprawdzany adres.
--
-- Kształt wyniku bez zmian, więc CREATE OR REPLACE bez DROP; stary frontend
-- dostaje pusty token i pokazuje okno „Ten zapis już jest na liście”.
-- Migracja jest IDEMPOTENTNA.

CREATE OR REPLACE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false,
  p_dostawca_karty TEXT DEFAULT NULL,
  p_telefon TEXT DEFAULT NULL
)
RETURNS TABLE (claim_token UUID, event_id UUID, already_joined BOOLEAN, has_account BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_pending boolean;
  v_wymaga_akceptacji boolean;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
  v_telefon_clean text := nullif(btrim(coalesce(p_telefon, '')), '');
  v_istniejacy_wpis uuid;
  v_istniejacy_token uuid;
  v_ma_wpis boolean;
  v_ma_konto boolean;
BEGIN
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;
  IF v_telefon_clean IS NOT NULL AND NOT telefon_poprawny(v_telefon_clean) THEN
    RAISE EXCEPTION 'Nieprawidłowy numer telefonu';
  END IF;

  SELECT require_approval INTO v_wymaga_akceptacji FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(v_email_clean)
  ) INTO v_ma_konto;

  SELECT ep.id, ep.claim_token, true
    INTO v_istniejacy_wpis, v_istniejacy_token, v_ma_wpis
    FROM event_participants ep
   WHERE ep.event_id = p_event_id
     AND ep.guest_email IS NOT NULL
     AND lower(ep.guest_email) = lower(v_email_clean)
   ORDER BY (ep.claim_token IS NULL) DESC, ep.created_at
   LIMIT 1;

  -- Powtórzony adres: token NIE wraca do pytającego (patrz nagłówek). Link
  -- dostaje właściciel adresu, mailem; `wyslij_mail_do_goscia()` sama pomija
  -- wpis już przejęty przez konto i pilnuje limitu jednego maila dziennie
  -- (`maile_wyslane`, unikalne po uczestniku, powodzie i dniu).
  IF v_ma_wpis THEN
    IF v_istniejacy_token IS NOT NULL THEN
      PERFORM wyslij_mail_do_goscia(v_istniejacy_wpis, 'zapis');
    END IF;
    RETURN QUERY SELECT NULL::uuid, p_event_id, true, false;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN event_participants ep ON ep.user_id = u.id AND ep.event_id = p_event_id
     WHERE lower(u.email) = lower(v_email_clean)
  ) THEN
    RETURN QUERY SELECT NULL::uuid, p_event_id, true, false;
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM events
              WHERE id = p_event_id AND coalesce(zapisy_zamkniete, false)) THEN
    RAISE EXCEPTION 'Zapisy na ten mecz są zamknięte';
  END IF;

  PERFORM sync_reserve_claim(p_event_id);

  v_pending := coalesce(v_wymaga_akceptacji, false);
  v_rezerwa := CASE WHEN v_pending THEN false
                    ELSE czy_na_rezerwe(p_event_id, p_bramkarz) END;

  RETURN QUERY INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    guest_phone,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    sports_card_provider,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_telefon_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    CASE WHEN p_karta_sportowa THEN p_dostawca_karty ELSE NULL END,
    v_pending
  )
  RETURNING event_participants.claim_token, p_event_id, false, v_ma_konto;
END;
$$;

GRANT EXECUTE ON FUNCTION dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT, TEXT)
  TO anon, authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 212_pasek_turniejow_koniec_dnia.sql
-- ─────────────────────────────────────────────────────────────────────────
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


-- ─────────────────────────────────────────────────────────────────────────
-- 213_krol_strzelcow_przy_remisie.sql
-- ─────────────────────────────────────────────────────────────────────────
-- ============================================================================
-- 213_krol_strzelcow_przy_remisie.sql — organizator rozstrzyga remis króla strzelców.
-- ----------------------------------------------------------------------------
-- DLACZEGO. Uwaga właściciela po XIV Mikołajkowym Turnieju (2026-12-14):
-- przy równej liczbie goli aplikacja sama wybierała króla strzelców (mniej
-- meczów, potem alfabet), a „mniej meczów” jest w Bojo przybliżeniem
-- (lib/turniejStatystyki.ts). Organizator wie, kogo nagradza na dekoracji,
-- więc przy remisie wskazuje go sam, z opcjonalnym dopiskiem „dlaczego on”.
-- Bez wskazania remis zostaje remisem (ex aequo), nie losem z alfabetu.
--
-- Wskazanie liczy się WYŁĄCZNIE, gdy zawodnik nadal jest w remisie na czele
-- klasyfikacji (`krolStrzelcow()` w lib/turniejStatystyki.ts): gol dopisany
-- później nie zostawia na podium kogoś, kto już nie prowadzi.
--
-- Zapis istniejącą polityką „Turniej edytuje zarzadzajacy” (145), tak jak
-- wyróżnienia z 197. Same ADD COLUMN IF NOT EXISTS + ograniczenie zakładane
-- warunkowo: migracja daje się puścić drugi raz. Automatem.
-- ============================================================================

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS krol_strzelcow_zawodnik_id uuid
    REFERENCES turniej_zawodnicy(id) ON DELETE SET NULL;

ALTER TABLE turnieje
  ADD COLUMN IF NOT EXISTS krol_strzelcow_uzasadnienie text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'turnieje_krol_strzelcow_uzasadnienie_dlugosc'
  ) THEN
    ALTER TABLE turnieje
      ADD CONSTRAINT turnieje_krol_strzelcow_uzasadnienie_dlugosc
      CHECK (krol_strzelcow_uzasadnienie IS NULL OR char_length(krol_strzelcow_uzasadnienie) <= 200);
  END IF;
END $$;

COMMENT ON COLUMN turnieje.krol_strzelcow_zawodnik_id IS
  'Król strzelców wskazany przez organizatora przy remisie w klasyfikacji (213).';
COMMENT ON COLUMN turnieje.krol_strzelcow_uzasadnienie IS
  'Opcjonalny dopisek organizatora, dlaczego przy remisie wybrał tego zawodnika (213, do 200 znaków).';


-- ─────────────────────────────────────────────────────────────────────────
-- 214_odslony.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 214_odslony.sql — liczenie wejść na strony: ile osób, na co, skąd, kiedy.
--
-- DLACZEGO. Po XIV Mikołajkowym (2026-12-14) padło pytanie, ile osób zajrzało
-- na stronę turnieju w dniu turnieju, i odpowiedzi nie było: `analytics_events`
-- (`047`) zapisuje wyłącznie AKCJE (utworzył mecz, zgłosił drużynę), a wejście
-- na stronę tylko dla stron obiektu i linku do meczu. Turniej jest dziś głównym
-- źródłem ruchu Bojo, a jego oglądalność była niewidoczna, choć to dokładnie
-- liczba, którą organizator chce usłyszeć („Twój turniej obejrzało 600 osób”).
--
-- BEZ CIASTECZEK I BEZ ADRESU IP W BAZIE. Polityka prywatności (punkt 11)
-- obiecuje, że wizyt niezalogowanego nie da się powiązać między dniami.
-- Dlatego „odwiedzający” to `gosc`: skrót SHA-256 z (sól dnia + IP +
-- przeglądarka), obcięty do 16 znaków. Sól jest losowa, żyje jeden dzień
-- i jest kasowana, więc po północy nikt, także my, nie odtworzy, kto to był,
-- ani nie połączy dwóch dni jednej osoby. Ten sam schemat stosują narzędzia
-- typu Plausible. Samo IP przechodzi przez funkcję i nie trafia do żadnej
-- tabeli. Skutek, który trzeba znać przy czytaniu liczb: „unikalni” są
-- unikalni W DNIU; suma za kilka dni liczy tę samą osobę raz na każdy dzień.
-- Zalogowanych liczymy dokładnie (po `user_id`).
--
-- KTO ZAPISUJE. Przeglądarka nie woła tej funkcji wprost, tylko przez
-- `/api/odslona` (Vercel), bo tylko tam są IP i miasto z nagłówków Vercela.
-- Funkcja jest jednak dostępna dla `anon` (tak samo jak INSERT do
-- `analytics_events`), więc liczby da się sztucznie podbić. To pomiar
-- produktowy, nie rozliczenie; odporność na fałszerstwo nie jest celem.
--
-- KTO CZYTA. Wyłącznie admin (`czy_admin()`), przez funkcje `analityka_*`
-- niżej. Tabela nie ma żadnej polityki SELECT dla zwykłych ról.
--
-- Same dokładające zmiany (tabele, indeksy, funkcje), więc idzie automatem.

-- ── 1. Sól dnia ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS odslony_sol (
  dzien date PRIMARY KEY,
  sol   bytea NOT NULL
);
ALTER TABLE odslony_sol ENABLE ROW LEVEL SECURITY;
-- Bez polityk: nikt poza funkcjami SECURITY DEFINER jej nie czyta.
REVOKE ALL ON odslony_sol FROM anon, authenticated;

-- ── 2. Wejścia ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS odslony (
  id            bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  created_at    timestamptz NOT NULL DEFAULT now(),
  -- Dzień w Polsce, nie w UTC: wejście o 00:30 w nocy po turnieju to już
  -- następny dzień, tak jak widzi to człowiek.
  dzien         date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Warsaw')::date,
  gosc          text NOT NULL,
  user_id       uuid REFERENCES auth.users ON DELETE SET NULL,
  sciezka       text NOT NULL,
  -- `turniej`, `mecz` albo pierwszy człon adresu (`glowna`, `wydarzenia`, `mapa`…).
  rodzaj        text NOT NULL,
  -- Dla turnieju: `info` (strona), `mecz`, `druzyna`, `panel`, `zglos`,
  -- `plakat`, `ekran`, `link_druzyny`, `link_kapitana`, `zaproszenie`…
  podstrona     text,
  -- Zakładka strony turnieju (`?tab=`), puste = Info.
  zakladka      text,
  -- Numer meczu turnieju albo id drużyny, gdy podstrona ich dotyczy.
  szczegol      text,
  turniej_id    uuid REFERENCES turnieje ON DELETE CASCADE,
  event_id      uuid REFERENCES events ON DELETE SET NULL,
  -- `zrodloWejscia()` z lib/analytics.ts: wyszukiwarka, model, zewnetrzne,
  -- bezposrednie, wewnetrzne. Wewnętrzne = przejście w obrębie Bojo.
  zrodlo        text NOT NULL DEFAULT 'bezposrednie',
  ref_host      text,
  -- `?z=` z naszych linków (np. `qr-plakat`) albo `utm_source`.
  kampania      text,
  urzadzenie    text,
  miasto        text,
  region        text,
  kraj          text
);
ALTER TABLE odslony ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON odslony FROM anon, authenticated;
GRANT SELECT ON odslony TO authenticated;

DROP POLICY IF EXISTS "Admin czyta odsłony" ON odslony;
CREATE POLICY "Admin czyta odsłony" ON odslony FOR SELECT
  USING (public.czy_admin());

CREATE INDEX IF NOT EXISTS idx_odslony_czas     ON odslony (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_odslony_dzien    ON odslony (dzien, gosc);
CREATE INDEX IF NOT EXISTS idx_odslony_turniej  ON odslony (turniej_id, created_at) WHERE turniej_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_odslony_mecz     ON odslony (event_id, created_at) WHERE event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_odslony_user     ON odslony (user_id, created_at) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_odslony_powtorka ON odslony (gosc, sciezka, created_at DESC);

-- ── 3. Zapis jednego wejścia ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.zapisz_odslone(
  p_sciezka    text,
  p_zakladka   text DEFAULT NULL,
  p_zrodlo     text DEFAULT NULL,
  p_ref_host   text DEFAULT NULL,
  p_kampania   text DEFAULT NULL,
  p_urzadzenie text DEFAULT NULL,
  p_ip         text DEFAULT NULL,
  p_ua         text DEFAULT NULL,
  p_miasto     text DEFAULT NULL,
  p_region     text DEFAULT NULL,
  p_kraj       text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_dzien     date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_sol       bytea;
  v_gosc      text;
  v_sciezka   text := left(coalesce(p_sciezka, ''), 300);
  v_zakladka  text := nullif(left(lower(btrim(coalesce(p_zakladka, ''))), 30), '');
  v_seg       text[];
  v_s1        text;
  v_s2        text;
  v_s3        text;
  v_s4        text;
  v_rodzaj    text;
  v_podstrona text;
  v_szczegol  text;
  v_turniej   uuid;
  v_mecz      uuid;
  v_zrodlo    text := coalesce(p_zrodlo, 'bezposrednie');
  c_uuid CONSTANT text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
BEGIN
  IF v_sciezka !~ '^/' THEN
    RETURN;
  END IF;
  -- Panel admina nie jest ruchem, który chcemy mierzyć.
  IF v_sciezka ~ '^/admin(/|$)' THEN
    RETURN;
  END IF;
  IF v_zrodlo NOT IN ('wyszukiwarka', 'model', 'zewnetrzne', 'bezposrednie', 'wewnetrzne') THEN
    v_zrodlo := 'bezposrednie';
  END IF;

  -- Sól dnia: pierwsza wizyta po północy ją zakłada, wczorajsze znikają.
  SELECT s.sol INTO v_sol FROM odslony_sol s WHERE s.dzien = v_dzien;
  IF v_sol IS NULL THEN
    INSERT INTO odslony_sol (dzien, sol) VALUES (v_dzien, gen_random_bytes(32))
      ON CONFLICT (dzien) DO NOTHING;
    SELECT s.sol INTO v_sol FROM odslony_sol s WHERE s.dzien = v_dzien;
    DELETE FROM odslony_sol WHERE dzien < v_dzien;
  END IF;
  v_gosc := left(encode(digest(
              v_sol || convert_to(coalesce(p_ip, '') || '|' || coalesce(left(p_ua, 400), ''), 'UTF8'),
              'sha256'), 'hex'), 16);

  v_seg := string_to_array(split_part(v_sciezka, '?', 1), '/');
  v_s1 := coalesce(v_seg[2], '');
  v_s2 := coalesce(v_seg[3], '');
  v_s3 := coalesce(v_seg[4], '');
  v_s4 := coalesce(v_seg[5], '');

  IF v_s1 IN ('turnieje', 'ligi') AND v_s2 NOT IN ('', 'nowe', 'nowy') THEN
    IF lower(v_s2) ~ c_uuid THEN
      SELECT t.id INTO v_turniej FROM turnieje t WHERE t.id = lower(v_s2)::uuid;
    ELSE
      SELECT a.turniej_id INTO v_turniej FROM adresy_z_nazwa a
       WHERE a.slug = lower(v_s2) AND a.turniej_id IS NOT NULL;
    END IF;
    v_podstrona := CASE WHEN v_s3 = '' THEN 'info' ELSE left(v_s3, 30) END;
    IF v_s3 IN ('mecz', 'druzyna') AND v_s4 <> '' THEN
      IF v_s3 = 'mecz' AND lower(v_s4) ~ c_uuid THEN
        SELECT m.numer::text INTO v_szczegol FROM turniej_mecze m WHERE m.id = lower(v_s4)::uuid;
      ELSE
        v_szczegol := left(lower(v_s4), 40);
      END IF;
    END IF;
  ELSIF v_s1 = 't' AND v_s2 <> '' THEN
    SELECT d.turniej_id, d.id::text INTO v_turniej, v_szczegol
      FROM turniej_druzyny d WHERE upper(d.kod_dolaczenia) = upper(v_s2);
    v_podstrona := 'link_druzyny';
  ELSIF v_s1 = 'k' AND v_s2 <> '' THEN
    SELECT k.turniej_id, k.druzyna_id::text INTO v_turniej, v_szczegol
      FROM turniej_kody_kapitana k WHERE k.kod = upper(v_s2);
    v_podstrona := 'link_kapitana';
  ELSIF v_s1 = 'o' AND v_s2 <> '' THEN
    SELECT z.turniej_id INTO v_turniej FROM turniej_zaproszenia_osob z WHERE z.kod = upper(v_s2);
    v_podstrona := 'zaproszenie';
  ELSIF v_s1 = 'wydarzenia' AND v_s2 NOT IN ('', 'nowe') THEN
    IF lower(v_s2) ~ c_uuid THEN
      SELECT e.id INTO v_mecz FROM events e WHERE e.id = lower(v_s2)::uuid;
    ELSE
      SELECT a.event_id INTO v_mecz FROM adresy_z_nazwa a
       WHERE a.slug = lower(v_s2) AND a.event_id IS NOT NULL;
    END IF;
    v_podstrona := CASE WHEN v_s3 = '' THEN 'info' ELSE left(v_s3, 30) END;
  ELSIF v_s1 = 'd' AND v_s2 <> '' THEN
    SELECT e.id INTO v_mecz FROM events e WHERE e.join_code = v_s2;
    v_podstrona := 'link_meczu';
  END IF;

  -- Zakładka ma sens tylko na stronie turnieju.
  IF v_turniej IS NULL THEN
    v_zakladka := NULL;
  END IF;

  -- Ta sama osoba, ta sama strona, ta sama zakładka w ciągu 30 s: podwójne
  -- odpalenie (odświeżenie, powrót „wstecz”), nie nowe wejście. Gdy cel jest
  -- rozpoznany, porównujemy CEL, nie adres: strona meczu zamienia
  -- /mecz/<uuid> na /mecz/<numer> zaraz po wejściu, a mecz towarzyski slug
  -- na adres kanoniczny, więc jedno wejście dawało dwa różne adresy.
  IF EXISTS (
    SELECT 1 FROM odslony o
     WHERE o.gosc = v_gosc
       AND o.created_at > now() - interval '30 seconds'
       AND o.zakladka IS NOT DISTINCT FROM v_zakladka
       AND CASE
             WHEN v_turniej IS NOT NULL THEN
               o.turniej_id = v_turniej
               AND o.podstrona IS NOT DISTINCT FROM v_podstrona
               AND o.szczegol IS NOT DISTINCT FROM v_szczegol
             WHEN v_mecz IS NOT NULL THEN
               o.event_id = v_mecz AND o.turniej_id IS NULL
             ELSE o.sciezka = v_sciezka
           END
  ) THEN
    RETURN;
  END IF;

  v_rodzaj := CASE
    WHEN v_turniej IS NOT NULL THEN 'turniej'
    WHEN v_mecz IS NOT NULL THEN 'mecz'
    WHEN v_s1 = '' THEN 'glowna'
    ELSE left(v_s1, 30)
  END;

  INSERT INTO odslony (
    dzien, gosc, user_id, sciezka, rodzaj, podstrona, zakladka, szczegol,
    turniej_id, event_id, zrodlo, ref_host, kampania, urzadzenie, miasto, region, kraj
  ) VALUES (
    v_dzien, v_gosc, auth.uid(), v_sciezka, v_rodzaj,
    CASE WHEN v_turniej IS NOT NULL OR v_mecz IS NOT NULL THEN v_podstrona END,
    v_zakladka,
    v_szczegol, v_turniej, v_mecz, v_zrodlo,
    nullif(left(lower(btrim(coalesce(p_ref_host, ''))), 100), ''),
    nullif(left(lower(btrim(coalesce(p_kampania, ''))), 60), ''),
    CASE WHEN p_urzadzenie IN ('telefon', 'tablet', 'komputer') THEN p_urzadzenie END,
    nullif(left(btrim(coalesce(p_miasto, '')), 80), ''),
    nullif(left(btrim(coalesce(p_region, '')), 20), ''),
    nullif(left(upper(btrim(coalesce(p_kraj, ''))), 2), '')
  );
END $$;

REVOKE ALL ON FUNCTION public.zapisz_odslone(text, text, text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.zapisz_odslone(text, text, text, text, text, text, text, text, text, text, text)
  TO anon, authenticated, service_role;

-- ── 4. Raporty dla admina ───────────────────────────────────────────────────
-- Liczone w bazie, nie w przeglądarce: turniej potrafi zebrać kilka tysięcy
-- wejść w dzień, a `/admin/analityka` ciągnęło dotąd surowe wiersze (limit
-- 10 000) i liczyło w JS. Każda funkcja zwraca jeden obiekt JSON.

-- Konta ↔ odwiedzający. Pseudonim zmienia się co dzień, więc konto łączymy
-- z wejściami SPRZED zalogowania wyłącznie w obrębie tego samego dnia: kto
-- wszedł na turniej, a pół godziny później założył konto, ma w obu wierszach
-- ten sam `gosc`. To wystarcza na pytanie „skąd przyszło konto”, bo konta
-- zakłada się zwykle przy pierwszej wizycie.
CREATE OR REPLACE FUNCTION public._odslony_konta(p_od timestamptz, p_do timestamptz)
RETURNS TABLE (
  user_id uuid, email text, nazwa text, created_at timestamptz, dostawca text,
  pierwsza_sciezka text, pierwsze_zrodlo text, pierwszy_ref text, pierwsza_kampania text,
  pierwszy_turniej uuid, miasto text, urzadzenie text, odslon bigint, dni_aktywne bigint,
  ostatnio timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH nowe AS (
    SELECT u.id, u.email, u.created_at,
           coalesce(u.raw_app_meta_data->>'provider', 'email') AS dostawca,
           coalesce(p.display_name, u.raw_user_meta_data->>'display_name',
                    u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name') AS nazwa
      FROM auth.users u
      LEFT JOIN profiles p ON p.id = u.id
     WHERE u.created_at >= p_od AND u.created_at < p_do
  ),
  -- Pseudonimy dnia założenia konta, pod którymi to konto już chodziło.
  pseudonimy AS (
    SELECT DISTINCT n.id, o.gosc, o.dzien
      FROM nowe n
      JOIN odslony o ON o.user_id = n.id
                    AND o.dzien = (n.created_at AT TIME ZONE 'Europe/Warsaw')::date
  ),
  pierwsze AS (
    SELECT DISTINCT ON (n.id) n.id, o.sciezka, o.zrodlo, o.ref_host, o.kampania,
           o.turniej_id, o.miasto, o.urzadzenie
      FROM nowe n
      JOIN odslony o ON o.user_id = n.id
                     OR (o.user_id IS NULL AND (o.gosc, o.dzien) IN (
                           SELECT ps.gosc, ps.dzien FROM pseudonimy ps WHERE ps.id = n.id))
     ORDER BY n.id, o.created_at
  ),
  aktywnosc AS (
    SELECT o.user_id, count(*) AS odslon, count(DISTINCT o.dzien) AS dni, max(o.created_at) AS ostatnio
      FROM odslony o WHERE o.user_id IN (SELECT id FROM nowe)
     GROUP BY o.user_id
  )
  SELECT n.id, n.email, n.nazwa, n.created_at, n.dostawca,
         pw.sciezka, pw.zrodlo, pw.ref_host, pw.kampania, pw.turniej_id, pw.miasto, pw.urzadzenie,
         coalesce(a.odslon, 0), coalesce(a.dni, 0), a.ostatnio
    FROM nowe n
    LEFT JOIN pierwsze pw ON pw.id = n.id
    LEFT JOIN aktywnosc a ON a.user_id = n.id
$$;
REVOKE ALL ON FUNCTION public._odslony_konta(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.analityka_przeglad(p_od date, p_do date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_od timestamptz := (p_od::timestamp AT TIME ZONE 'Europe/Warsaw');
  v_do timestamptz := ((p_do + 1)::timestamp AT TIME ZONE 'Europe/Warsaw');
  v    jsonb;
BEGIN
  IF NOT public.czy_admin() THEN
    RAISE EXCEPTION 'Tylko dla administratora' USING ERRCODE = '42501';
  END IF;

  WITH o AS (SELECT * FROM odslony WHERE dzien BETWEEN p_od AND p_do),
  konta AS (SELECT * FROM public._odslony_konta(v_od, v_do))
  SELECT jsonb_build_object(
    'suma', (SELECT jsonb_build_object(
        'odslony', count(*),
        'goscie', count(DISTINCT (o.dzien, o.gosc)),
        'zalogowani', count(DISTINCT o.user_id),
        'z_zewnatrz', count(*) FILTER (WHERE o.zrodlo <> 'wewnetrzne'),
        'nowe_konta', (SELECT count(*) FROM konta)
      ) FROM o),
    'dni', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'dzien', d.dzien::date, 'odslony', coalesce(x.odslony, 0), 'goscie', coalesce(x.goscie, 0),
               'zalogowani', coalesce(x.zalogowani, 0), 'turniej', coalesce(x.turniej, 0),
               'nowe_konta', coalesce(k.ile, 0)) ORDER BY d.dzien)
        FROM generate_series(p_od, p_do, interval '1 day') AS d(dzien)
        LEFT JOIN (SELECT o.dzien, count(*) AS odslony, count(DISTINCT o.gosc) AS goscie,
                          count(DISTINCT o.user_id) AS zalogowani,
                          count(DISTINCT o.gosc) FILTER (WHERE o.turniej_id IS NOT NULL) AS turniej
                     FROM o GROUP BY o.dzien) x ON x.dzien = d.dzien::date
        LEFT JOIN (SELECT (konta.created_at AT TIME ZONE 'Europe/Warsaw')::date AS dzien, count(*) AS ile
                     FROM konta GROUP BY 1) k ON k.dzien = d.dzien::date), '[]'::jsonb),
    'rodzaje', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('rodzaj', o.rodzaj, 'odslony', count(*),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o GROUP BY o.rodzaj) q), '[]'::jsonb),
    'zrodla', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('zrodlo', o.zrodlo, 'odslony', count(*),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.zrodlo <> 'wewnetrzne' GROUP BY o.zrodlo) q), '[]'::jsonb),
    'strony_odsylajace', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('host', o.ref_host, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.ref_host IS NOT NULL AND o.zrodlo <> 'wewnetrzne'
         GROUP BY o.ref_host ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 15) q), '[]'::jsonb),
    'kampanie', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('kampania', o.kampania, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.kampania IS NOT NULL GROUP BY o.kampania) q), '[]'::jsonb),
    'urzadzenia', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('urzadzenie', coalesce(o.urzadzenie, 'nieznane'),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o GROUP BY coalesce(o.urzadzenie, 'nieznane')) q), '[]'::jsonb),
    'miasta', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('miasto', o.miasto, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.miasto IS NOT NULL
         GROUP BY o.miasto ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 20) q), '[]'::jsonb),
    'strony', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('sciezka', o.sciezka, 'odslony', count(*),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.turniej_id IS NULL
         GROUP BY o.sciezka ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 25) q), '[]'::jsonb),
    'turnieje', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object(
                 'id', t.id, 'nazwa', t.nazwa, 'format', t.format, 'status', t.status,
                 'widocznosc', t.widocznosc, 'data_startu', t.data_startu, 'data_konca', t.data_konca,
                 'miasto', t.miasto,
                 'adres', (SELECT a.slug FROM adresy_z_nazwa a WHERE a.turniej_id = t.id),
                 'odslony', x.odslony, 'goscie', x.goscie, 'zalogowani', x.zalogowani,
                 'z_zewnatrz', x.z_zewnatrz, 'najlepszy_dzien', x.najlepszy) AS r
          FROM (SELECT o.turniej_id, count(*) AS odslony, count(DISTINCT (o.dzien, o.gosc)) AS goscie,
                       count(DISTINCT o.user_id) AS zalogowani,
                       count(DISTINCT (o.dzien, o.gosc)) FILTER (WHERE o.zrodlo <> 'wewnetrzne') AS z_zewnatrz,
                       (SELECT o2.dzien FROM o o2 WHERE o2.turniej_id = o.turniej_id
                         GROUP BY o2.dzien ORDER BY count(DISTINCT o2.gosc) DESC LIMIT 1) AS najlepszy
                  FROM o WHERE o.turniej_id IS NOT NULL GROUP BY o.turniej_id) x
          JOIN turnieje t ON t.id = x.turniej_id) q), '[]'::jsonb),
    -- Akcje z `analytics_events` w tym samym oknie: co ludzie ZROBILI.
    'akcje', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'ile')::int DESC) FROM (
        SELECT jsonb_build_object('typ', e.event_type, 'ile', count(*),
                                  'osoby', count(DISTINCT e.user_id)) AS r
          FROM analytics_events e
         WHERE e.created_at >= v_od AND e.created_at < v_do
         GROUP BY e.event_type) q), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_przeglad(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_przeglad(date, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.analityka_turnieju(p_turniej uuid, p_od date, p_do date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v jsonb;
BEGIN
  IF NOT public.czy_admin() THEN
    RAISE EXCEPTION 'Tylko dla administratora' USING ERRCODE = '42501';
  END IF;

  WITH o AS (SELECT * FROM odslony WHERE turniej_id = p_turniej AND dzien BETWEEN p_od AND p_do),
  -- Pierwsze wejście danej osoby (dnia) na ten turniej, do łączenia z kontami.
  wejscia AS (SELECT o.dzien, o.gosc, min(o.created_at) AS pierwsze FROM o GROUP BY o.dzien, o.gosc),
  konta AS (
    SELECT DISTINCT ON (u.id) u.id, u.email, u.created_at,
           coalesce(p.display_name, u.raw_user_meta_data->>'display_name',
                    u.raw_user_meta_data->>'full_name') AS nazwa,
           w.pierwsze
      FROM wejscia w
      JOIN odslony ox ON ox.dzien = w.dzien AND ox.gosc = w.gosc AND ox.user_id IS NOT NULL
      JOIN auth.users u ON u.id = ox.user_id
      LEFT JOIN profiles p ON p.id = u.id
     -- Konto założone PO pierwszym wejściu na turniej, tego samego dnia.
     WHERE u.created_at >= w.pierwsze
       AND (u.created_at AT TIME ZONE 'Europe/Warsaw')::date = w.dzien
     ORDER BY u.id, w.pierwsze
  )
  SELECT jsonb_build_object(
    'turniej', (SELECT jsonb_build_object(
        'id', t.id, 'nazwa', t.nazwa, 'format', t.format, 'status', t.status, 'sport', t.sport,
        'widocznosc', t.widocznosc, 'data_startu', t.data_startu, 'data_konca', t.data_konca,
        'miasto', t.miasto, 'organizator', coalesce(op.display_name, op.email),
        'adres', (SELECT a.slug FROM adresy_z_nazwa a WHERE a.turniej_id = t.id),
        'druzyny', (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id AND d.status = 'przyjeta'),
        'zawodnicy', (SELECT count(*) FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                       WHERE d.turniej_id = t.id AND d.status = 'przyjeta'),
        'zawodnicy_z_kontem', (SELECT count(*) FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                       WHERE d.turniej_id = t.id AND d.status = 'przyjeta' AND z.user_id IS NOT NULL),
        'mecze', (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id),
        'mecze_rozegrane', (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id AND m.status = 'zakonczony'))
      FROM turnieje t LEFT JOIN profiles op ON op.id = t.organizator_id
     WHERE t.id = p_turniej),
    'suma', (SELECT jsonb_build_object(
        'odslony', count(*),
        'goscie', count(DISTINCT (o.dzien, o.gosc)),
        'zalogowani', count(DISTINCT o.user_id),
        'z_zewnatrz', count(DISTINCT (o.dzien, o.gosc)) FILTER (WHERE o.zrodlo <> 'wewnetrzne'),
        'nowe_konta', (SELECT count(*) FROM konta),
        'pierwsze', min(o.created_at), 'ostatnie', max(o.created_at)) FROM o),
    'dni', coalesce((
      SELECT jsonb_agg(jsonb_build_object('dzien', x.dzien, 'odslony', x.odslony, 'goscie', x.goscie,
                                          'zalogowani', x.zalogowani) ORDER BY x.dzien)
        FROM (SELECT o.dzien, count(*) AS odslony, count(DISTINCT o.gosc) AS goscie,
                     count(DISTINCT o.user_id) AS zalogowani FROM o GROUP BY o.dzien) x), '[]'::jsonb),
    -- Godziny w polskim czasie, osobno dla każdego dnia: dzień turnieju
    -- chce się oglądać godzina po godzinie.
    'godziny', coalesce((
      SELECT jsonb_agg(jsonb_build_object('dzien', x.dzien, 'godzina', x.godzina, 'goscie', x.goscie,
                                          'odslony', x.odslony) ORDER BY x.dzien, x.godzina)
        FROM (SELECT o.dzien, extract(hour FROM o.created_at AT TIME ZONE 'Europe/Warsaw')::int AS godzina,
                     count(DISTINCT o.gosc) AS goscie, count(*) AS odslony
                FROM o GROUP BY 1, 2) x), '[]'::jsonb),
    'podstrony', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('podstrona', o.podstrona, 'zakladka', o.zakladka, 'odslony', count(*),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o GROUP BY o.podstrona, o.zakladka) q), '[]'::jsonb),
    'mecze', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object(
                 'numer', o.szczegol, 'odslony', count(*), 'goscie', count(DISTINCT (o.dzien, o.gosc)),
                 'para', (SELECT coalesce(d1.nazwa, '?') || ' – ' || coalesce(d2.nazwa, '?')
                            FROM turniej_mecze m
                            LEFT JOIN turniej_druzyny d1 ON d1.id = m.druzyna_a_id
                            LEFT JOIN turniej_druzyny d2 ON d2.id = m.druzyna_b_id
                           WHERE m.turniej_id = p_turniej AND m.numer::text = o.szczegol)) AS r
          FROM o WHERE o.podstrona = 'mecz' AND o.szczegol IS NOT NULL
         GROUP BY o.szczegol ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 15) q), '[]'::jsonb),
    'druzyny', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('nazwa', d.nazwa, 'odslony', count(*),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o JOIN turniej_druzyny d ON d.id::text = o.szczegol
         WHERE o.podstrona IN ('druzyna', 'link_druzyny', 'link_kapitana')
         GROUP BY d.nazwa ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 20) q), '[]'::jsonb),
    'zrodla', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('zrodlo', o.zrodlo, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.zrodlo <> 'wewnetrzne' GROUP BY o.zrodlo) q), '[]'::jsonb),
    'strony_odsylajace', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('host', o.ref_host, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.ref_host IS NOT NULL AND o.zrodlo <> 'wewnetrzne'
         GROUP BY o.ref_host ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 15) q), '[]'::jsonb),
    'kampanie', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('kampania', o.kampania, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.kampania IS NOT NULL GROUP BY o.kampania) q), '[]'::jsonb),
    'urzadzenia', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('urzadzenie', coalesce(o.urzadzenie, 'nieznane'),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o GROUP BY coalesce(o.urzadzenie, 'nieznane')) q), '[]'::jsonb),
    'miasta', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('miasto', o.miasto, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.miasto IS NOT NULL
         GROUP BY o.miasto ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 15) q), '[]'::jsonb),
    'konta', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', k.id, 'email', k.email, 'nazwa', k.nazwa,
                                          'created_at', k.created_at, 'pierwsze_wejscie', k.pierwsze)
                       ORDER BY k.created_at DESC) FROM konta k), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_turnieju(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_turnieju(uuid, date, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.analityka_konta(p_od date, p_do date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v jsonb;
BEGIN
  IF NOT public.czy_admin() THEN
    RAISE EXCEPTION 'Tylko dla administratora' USING ERRCODE = '42501';
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', k.user_id, 'email', k.email, 'nazwa', k.nazwa, 'created_at', k.created_at,
           'dostawca', k.dostawca, 'pierwsza_sciezka', k.pierwsza_sciezka,
           'pierwsze_zrodlo', k.pierwsze_zrodlo, 'pierwszy_ref', k.pierwszy_ref,
           'pierwsza_kampania', k.pierwsza_kampania, 'turniej_id', k.pierwszy_turniej,
           'turniej_nazwa', t.nazwa, 'miasto', k.miasto, 'urzadzenie', k.urzadzenie,
           'odslon', k.odslon, 'dni_aktywne', k.dni_aktywne, 'ostatnio', k.ostatnio,
           'mecze_zalozone', (SELECT count(*) FROM events e WHERE e.organizer_id = k.user_id),
           'mecze_zagrane', (SELECT count(*) FROM event_participants ep WHERE ep.user_id = k.user_id),
           'turnieje_zalozone', (SELECT count(*) FROM turnieje tt WHERE tt.organizator_id = k.user_id),
           'w_druzynie_turnieju', (SELECT count(*) FROM turniej_zawodnicy z WHERE z.user_id = k.user_id)
         ) ORDER BY k.created_at DESC), '[]'::jsonb)
    INTO v
    FROM public._odslony_konta((p_od::timestamp AT TIME ZONE 'Europe/Warsaw'),
                               ((p_do + 1)::timestamp AT TIME ZONE 'Europe/Warsaw')) k
    LEFT JOIN turnieje t ON t.id = k.pierwszy_turniej;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_konta(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_konta(date, date) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 215_statystyki_dla_organizatora.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 215: widok statystyk turnieju dla organizatora, udostępniany przez nas.
--
-- Raport `analityka_turnieju()` (migracja 214) był wyłącznie dla admina.
-- Organizator ma go zobaczyć w panelu turnieju, ale dopiero gdy admin
-- świadomie go włączy dla tego jednego turnieju (decyzja właściciela
-- 2026-12-15): liczby są świeże, kody QR dopiero wchodzą, więc pokazujemy
-- je tam, gdzie wiemy, że coś znaczą, i możemy je omówić z organizatorem.
--
-- Udostępnienie to wiersz w osobnej tabeli, nie kolumna w `turnieje`:
-- organizator może aktualizować własny turniej, więc kolumnę włączyłby sobie
-- sam. Tu pisać może tylko admin (RLS), a czytać admin i zarządzający turniejem.
--
-- Przy okazji raport przestaje liczyć obsługę turnieju (organizator,
-- współorganizatorzy, prowadzący) i adminów: to oni wchodzą najczęściej,
-- a pytanie brzmi, ile osób z zewnątrz oglądało turniej.
--
-- Organizator NIE dostaje listy nowych kont (imiona, e-maile), tylko liczbę.

CREATE TABLE IF NOT EXISTS public.turniej_statystyki_udostepnione (
  turniej_id  uuid PRIMARY KEY REFERENCES public.turnieje(id) ON DELETE CASCADE,
  udostepnil  uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.turniej_statystyki_udostepnione ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.turniej_statystyki_udostepnione FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.turniej_statystyki_udostepnione TO authenticated;

DROP POLICY IF EXISTS "Statystyki: czyta admin i zarządzający" ON public.turniej_statystyki_udostepnione;
CREATE POLICY "Statystyki: czyta admin i zarządzający" ON public.turniej_statystyki_udostepnione
  FOR SELECT TO authenticated
  USING (public.czy_admin() OR public.czy_zarzadza_turniejem(turniej_id));

DROP POLICY IF EXISTS "Statystyki: udostępnia admin" ON public.turniej_statystyki_udostepnione;
CREATE POLICY "Statystyki: udostępnia admin" ON public.turniej_statystyki_udostepnione
  FOR INSERT TO authenticated
  WITH CHECK (public.czy_admin());

DROP POLICY IF EXISTS "Statystyki: wyłącza admin" ON public.turniej_statystyki_udostepnione;
CREATE POLICY "Statystyki: wyłącza admin" ON public.turniej_statystyki_udostepnione
  FOR DELETE TO authenticated
  USING (public.czy_admin());

CREATE OR REPLACE FUNCTION public.analityka_turnieju(p_turniej uuid, p_od date, p_do date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v jsonb;
  v_admin boolean;
BEGIN
  v_admin := public.czy_admin();
  IF NOT v_admin AND NOT (
    public.czy_zarzadza_turniejem(p_turniej)
    AND EXISTS (SELECT 1 FROM turniej_statystyki_udostepnione s WHERE s.turniej_id = p_turniej)
  ) THEN
    RAISE EXCEPTION 'Statystyki tego turnieju nie są udostępnione' USING ERRCODE = '42501';
  END IF;

  -- Obsługa turnieju (organizator, współorganizatorzy, prowadzący) i admini
  -- wchodzą na turniej dziesiątki razy dziennie; liczymy publiczność, nie ich.
  -- Odpada cały pseudonim danego dnia, więc także ich wejścia przed zalogowaniem.
  WITH obsluga AS (
    SELECT t.organizator_id AS uid FROM turnieje t WHERE t.id = p_turniej
    UNION SELECT os.user_id FROM turniej_osoby os WHERE os.turniej_id = p_turniej
    UNION SELECT p.id FROM profiles p WHERE p.is_admin
  ),
  o AS (
    SELECT x.* FROM odslony x
     WHERE x.turniej_id = p_turniej AND x.dzien BETWEEN p_od AND p_do
       AND NOT EXISTS (SELECT 1 FROM odslony y JOIN obsluga s ON s.uid = y.user_id
                        WHERE y.dzien = x.dzien AND y.gosc = x.gosc)
  ),
  -- Pierwsze wejście danej osoby (dnia) na ten turniej, do łączenia z kontami.
  wejscia AS (SELECT o.dzien, o.gosc, min(o.created_at) AS pierwsze FROM o GROUP BY o.dzien, o.gosc),
  konta AS (
    SELECT DISTINCT ON (u.id) u.id, u.email, u.created_at,
           coalesce(p.display_name, u.raw_user_meta_data->>'display_name',
                    u.raw_user_meta_data->>'full_name') AS nazwa,
           w.pierwsze
      FROM wejscia w
      JOIN odslony ox ON ox.dzien = w.dzien AND ox.gosc = w.gosc AND ox.user_id IS NOT NULL
      JOIN auth.users u ON u.id = ox.user_id
      LEFT JOIN profiles p ON p.id = u.id
     -- Konto założone PO pierwszym wejściu na turniej, tego samego dnia.
     WHERE u.created_at >= w.pierwsze
       AND (u.created_at AT TIME ZONE 'Europe/Warsaw')::date = w.dzien
     ORDER BY u.id, w.pierwsze
  )
  SELECT jsonb_build_object(
    'turniej', (SELECT jsonb_build_object(
        'id', t.id, 'nazwa', t.nazwa, 'format', t.format, 'status', t.status, 'sport', t.sport,
        'widocznosc', t.widocznosc, 'data_startu', t.data_startu, 'data_konca', t.data_konca,
        'miasto', t.miasto, 'organizator', coalesce(op.display_name, op.email),
        'adres', (SELECT a.slug FROM adresy_z_nazwa a WHERE a.turniej_id = t.id),
        'druzyny', (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id AND d.status = 'przyjeta'),
        'zawodnicy', (SELECT count(*) FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                       WHERE d.turniej_id = t.id AND d.status = 'przyjeta'),
        'zawodnicy_z_kontem', (SELECT count(*) FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                       WHERE d.turniej_id = t.id AND d.status = 'przyjeta' AND z.user_id IS NOT NULL),
        'mecze', (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id),
        'mecze_rozegrane', (SELECT count(*) FROM turniej_mecze m WHERE m.turniej_id = t.id AND m.status = 'zakonczony'))
      FROM turnieje t LEFT JOIN profiles op ON op.id = t.organizator_id
     WHERE t.id = p_turniej),
    'suma', (SELECT jsonb_build_object(
        'odslony', count(*),
        'goscie', count(DISTINCT (o.dzien, o.gosc)),
        'zalogowani', count(DISTINCT o.user_id),
        'z_zewnatrz', count(DISTINCT (o.dzien, o.gosc)) FILTER (WHERE o.zrodlo <> 'wewnetrzne'),
        'nowe_konta', (SELECT count(*) FROM konta),
        'pierwsze', min(o.created_at), 'ostatnie', max(o.created_at)) FROM o),
    'dni', coalesce((
      SELECT jsonb_agg(jsonb_build_object('dzien', x.dzien, 'odslony', x.odslony, 'goscie', x.goscie,
                                          'zalogowani', x.zalogowani) ORDER BY x.dzien)
        FROM (SELECT o.dzien, count(*) AS odslony, count(DISTINCT o.gosc) AS goscie,
                     count(DISTINCT o.user_id) AS zalogowani FROM o GROUP BY o.dzien) x), '[]'::jsonb),
    -- Godziny w polskim czasie, osobno dla każdego dnia: dzień turnieju
    -- chce się oglądać godzina po godzinie.
    'godziny', coalesce((
      SELECT jsonb_agg(jsonb_build_object('dzien', x.dzien, 'godzina', x.godzina, 'goscie', x.goscie,
                                          'odslony', x.odslony) ORDER BY x.dzien, x.godzina)
        FROM (SELECT o.dzien, extract(hour FROM o.created_at AT TIME ZONE 'Europe/Warsaw')::int AS godzina,
                     count(DISTINCT o.gosc) AS goscie, count(*) AS odslony
                FROM o GROUP BY 1, 2) x), '[]'::jsonb),
    'podstrony', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('podstrona', o.podstrona, 'zakladka', o.zakladka, 'odslony', count(*),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o GROUP BY o.podstrona, o.zakladka) q), '[]'::jsonb),
    'mecze', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object(
                 'numer', o.szczegol, 'odslony', count(*), 'goscie', count(DISTINCT (o.dzien, o.gosc)),
                 'para', (SELECT coalesce(d1.nazwa, '?') || ' – ' || coalesce(d2.nazwa, '?')
                            FROM turniej_mecze m
                            LEFT JOIN turniej_druzyny d1 ON d1.id = m.druzyna_a_id
                            LEFT JOIN turniej_druzyny d2 ON d2.id = m.druzyna_b_id
                           WHERE m.turniej_id = p_turniej AND m.numer::text = o.szczegol)) AS r
          FROM o WHERE o.podstrona = 'mecz' AND o.szczegol IS NOT NULL
         GROUP BY o.szczegol ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 15) q), '[]'::jsonb),
    'druzyny', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('nazwa', d.nazwa, 'odslony', count(*),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o JOIN turniej_druzyny d ON d.id::text = o.szczegol
         WHERE o.podstrona IN ('druzyna', 'link_druzyny', 'link_kapitana')
         GROUP BY d.nazwa ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 20) q), '[]'::jsonb),
    'zrodla', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('zrodlo', o.zrodlo, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.zrodlo <> 'wewnetrzne' GROUP BY o.zrodlo) q), '[]'::jsonb),
    'strony_odsylajace', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('host', o.ref_host, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.ref_host IS NOT NULL AND o.zrodlo <> 'wewnetrzne'
         GROUP BY o.ref_host ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 15) q), '[]'::jsonb),
    'kampanie', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('kampania', o.kampania, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.kampania IS NOT NULL GROUP BY o.kampania) q), '[]'::jsonb),
    'urzadzenia', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('urzadzenie', coalesce(o.urzadzenie, 'nieznane'),
                                  'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o GROUP BY coalesce(o.urzadzenie, 'nieznane')) q), '[]'::jsonb),
    'miasta', coalesce((
      SELECT jsonb_agg(r ORDER BY (r->>'goscie')::int DESC) FROM (
        SELECT jsonb_build_object('miasto', o.miasto, 'goscie', count(DISTINCT (o.dzien, o.gosc))) AS r
          FROM o WHERE o.miasto IS NOT NULL
         GROUP BY o.miasto ORDER BY count(DISTINCT (o.dzien, o.gosc)) DESC LIMIT 15) q), '[]'::jsonb),
    -- Imiona i e-maile nowych kont widzi tylko admin; organizator dostaje liczbę (w „suma”).
    'pelny', v_admin,
    'konta', CASE WHEN NOT v_admin THEN '[]'::jsonb ELSE coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', k.id, 'email', k.email, 'nazwa', k.nazwa,
                                          'created_at', k.created_at, 'pierwsze_wejscie', k.pierwsze)
                       ORDER BY k.created_at DESC) FROM konta k), '[]'::jsonb) END
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_turnieju(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_turnieju(uuid, date, date) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────
-- 216_raport_turnieju.sql
-- ─────────────────────────────────────────────────────────────────────────
-- 216: raport turnieju z danych samego turnieju + lista wszystkich turniejów.
--
-- Raport wejść (214/215) zaczyna liczyć od dnia wdrożenia, więc dla
-- turniejów, które już się odbyły, był pusty. A to, o co pyta właściciel
-- („ile kont, kapitanów, dopisanych graczy, pokazanych kodów”), siedzi w danych
-- turnieju od zawsze: drużyny, składy, prośby, mecze, zdarzenia, obserwujący,
-- zdarzenia z pomiaru produktowego (`analytics_events`). Tu się to liczy.
--
-- Dostęp jak w 215: admin zawsze, organizator i współorganizatorzy dopiero po
-- udostępnieniu statystyk tego turnieju. Wspólny warunek w jednej funkcji,
-- żeby raporty nie rozjechały się w tym, kto co widzi.
--
-- `analityka_lista_turniejow()`: każdy turniej, także bez ani jednego wejścia
-- (tabela na „Wejścia i turnieje” pokazuje tylko odwiedzane), dla admina.

CREATE OR REPLACE FUNCTION public.moze_widziec_statystyki_turnieju(p_turniej uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.czy_admin()
      OR (public.czy_zarzadza_turniejem(p_turniej)
          AND EXISTS (SELECT 1 FROM turniej_statystyki_udostepnione s WHERE s.turniej_id = p_turniej))
$$;
REVOKE ALL ON FUNCTION public.moze_widziec_statystyki_turnieju(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moze_widziec_statystyki_turnieju(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.analityka_turnieju_aktywnosc(p_turniej uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v jsonb;
  v_utworzony timestamptz;
BEGIN
  IF NOT public.moze_widziec_statystyki_turnieju(p_turniej) THEN
    RAISE EXCEPTION 'Statystyki tego turnieju nie są udostępnione' USING ERRCODE = '42501';
  END IF;
  SELECT t.created_at INTO v_utworzony FROM turnieje t WHERE t.id = p_turniej;
  IF v_utworzony IS NULL THEN
    RETURN NULL;
  END IF;

  WITH d AS (SELECT * FROM turniej_druzyny WHERE turniej_id = p_turniej),
  dp AS (SELECT * FROM d WHERE status = 'przyjeta'),
  z AS (SELECT z.* FROM turniej_zawodnicy z JOIN dp ON dp.id = z.druzyna_id),
  -- Zdarzenia pomiaru produktowego przypięte do tego turnieju: wprost
  -- (`turniejId`) albo przez drużynę (`druzynaId`).
  ev AS (
    SELECT e.* FROM analytics_events e
     WHERE e.created_at >= v_utworzony
       AND (e.metadata->>'turniejId' = p_turniej::text
            OR e.metadata->>'druzynaId' IN (SELECT d.id::text FROM d))
  ),
  -- Każde konto związane z turniejem: zawodnik, kapitan, obserwujący.
  ludzie AS (
    SELECT z.user_id AS uid FROM z WHERE z.user_id IS NOT NULL
    UNION SELECT d.kapitan_id FROM d WHERE d.kapitan_id IS NOT NULL
    UNION SELECT o.user_id FROM turniej_obserwujacy o WHERE o.turniej_id = p_turniej
  ),
  m AS (SELECT * FROM turniej_mecze WHERE turniej_id = p_turniej),
  zd AS (SELECT * FROM turniej_zdarzenia WHERE turniej_id = p_turniej),
  -- Kartki do druku i ekran na hali: wejścia z obsługą włącznie, bo to
  -- obsługa je otwiera.
  ods AS (SELECT * FROM odslony WHERE turniej_id = p_turniej)
  SELECT jsonb_build_object(
    'druzyny', (SELECT jsonb_build_object(
        'zgloszone', count(*) FILTER (WHERE d.status NOT IN ('odrzucona', 'wycofana')),
        'przyjete', count(*) FILTER (WHERE d.status = 'przyjeta'),
        'czekaja', count(*) FILTER (WHERE d.status = 'zgloszona'),
        'rezerwa', count(*) FILTER (WHERE d.status = 'rezerwa'),
        'odrzucone', count(*) FILTER (WHERE d.status = 'odrzucona'),
        'wycofane', count(*) FILTER (WHERE d.status = 'wycofana'),
        'dodane_przez_organizatora', count(*) FILTER (WHERE d.dodana_recznie AND d.status = 'przyjeta'),
        'zgloszone_przez_kapitana', count(*) FILTER (WHERE NOT d.dodana_recznie AND d.status = 'przyjeta'),
        'z_kapitanem', count(*) FILTER (WHERE d.kapitan_id IS NOT NULL AND d.status = 'przyjeta'),
        'regulamin', count(*) FILTER (WHERE d.regulamin_zaakceptowany_at IS NOT NULL AND d.status = 'przyjeta'),
        'wpisowe_oplacone', count(*) FILTER (WHERE d.wpisowe_oplacone_at IS NOT NULL AND d.status = 'przyjeta'),
        'linki_kapitana', (SELECT count(*) FROM turniej_kody_kapitana k WHERE k.turniej_id = p_turniej),
        'kapitan_przejal_linkiem', (SELECT count(DISTINCT ev.metadata->>'druzynaId') FROM ev
                                     WHERE ev.event_type = 'turniej_kapitan_przejal_druzyne'))
      FROM d),
    'zawodnicy', (SELECT jsonb_build_object(
        'na_listach', count(*),
        'z_kontem', count(*) FILTER (WHERE z.user_id IS NOT NULL),
        'bez_konta', count(*) FILTER (WHERE z.user_id IS NULL),
        'kapitanowie', count(*) FILTER (WHERE z.kapitan),
        'dolaczyli_linkiem', (SELECT count(DISTINCT ev.user_id) FROM ev
                               WHERE ev.event_type = 'turniej_dolaczyl_do_druzyny'),
        'to_ja_przyjete', (SELECT count(*) FROM turniej_prosby p
                            WHERE p.turniej_id = p_turniej AND p.typ = 'to_ja' AND p.status = 'przyjeta'))
      FROM z),
    'konta', (SELECT jsonb_build_object(
        'zwiazane', count(*),
        -- Konto założone po ogłoszeniu turnieju: turniej przyprowadził je do Bojo
        -- (albo przynajmniej nie było go wcześniej).
        'nowe', count(*) FILTER (WHERE u.created_at >= v_utworzony),
        'nowe_zawodnicy', count(*) FILTER (WHERE u.created_at >= v_utworzony
                                             AND u.id IN (SELECT z.user_id FROM z)),
        'nowe_google', count(*) FILTER (WHERE u.created_at >= v_utworzony
                                          AND coalesce(u.raw_app_meta_data->>'provider', '') = 'google'))
      FROM ludzie l JOIN auth.users u ON u.id = l.uid),
    'prosby', coalesce((
      SELECT jsonb_object_agg(x.typ, x.r) FROM (
        SELECT p.typ, jsonb_build_object(
                 'wszystkie', count(*),
                 'przyjete', count(*) FILTER (WHERE p.status = 'przyjeta'),
                 'czekaja', count(*) FILTER (WHERE p.status = 'czeka'),
                 'odrzucone', count(*) FILTER (WHERE p.status = 'odrzucona')) AS r
          FROM turniej_prosby p WHERE p.turniej_id = p_turniej GROUP BY p.typ) x), '{}'::jsonb),
    'spolecznosc', jsonb_build_object(
        'obserwujacy', (SELECT count(*) FROM turniej_obserwujacy o WHERE o.turniej_id = p_turniej),
        'zaproszenia_do_druzyn', (SELECT count(*) FROM turniej_zaproszenia zp WHERE zp.turniej_id = p_turniej),
        'obsluga', (SELECT count(*) FROM turniej_osoby os WHERE os.turniej_id = p_turniej),
        'udostepnienia', (SELECT count(*) FROM ev WHERE ev.event_type = 'turniej_udostepniony'),
        'zaproszenia_wyslane', (SELECT coalesce(sum((ev.metadata->>'ile')::int), 0) FROM ev
                                 WHERE ev.event_type = 'turniej_zaproszenia_wyslane')),
    'mecze', (SELECT jsonb_build_object(
        'wszystkie', count(*),
        'rozegrane', count(*) FILTER (WHERE m.status = 'zakonczony'),
        'prowadzone_na_zywo', count(*) FILTER (WHERE m.rozpoczety_at IS NOT NULL),
        'walkowery', count(*) FILTER (WHERE m.walkower_dla IS NOT NULL),
        'prowadzacy', count(DISTINCT m.prowadzacy_id),
        'pierwszy', min(m.rozpoczety_at), 'ostatni', max(m.zakonczony_at))
      FROM m),
    'zdarzenia', (SELECT jsonb_build_object(
        'gole', count(*) FILTER (WHERE zd.typ IN ('gol', 'samobojczy')),
        'punkty', coalesce(sum(zd.wartosc) FILTER (WHERE zd.typ = 'punkty'), 0),
        'zolte', count(*) FILTER (WHERE zd.typ = 'zolta'),
        'czerwone', count(*) FILTER (WHERE zd.typ = 'czerwona'),
        'strzelcy', count(DISTINCT zd.zawodnik_id) FILTER (WHERE zd.typ IN ('gol', 'punkty')))
      FROM zd),
    'tresci', jsonb_build_object(
        'zdjecia', (SELECT count(*) FROM turniej_zdjecia x WHERE x.turniej_id = p_turniej),
        'sponsorzy', (SELECT count(*) FROM turniej_sponsorzy x WHERE x.turniej_id = p_turniej),
        'ogloszenia', (SELECT count(*) FROM turniej_ogloszenia x WHERE x.turniej_id = p_turniej)),
    'kody', jsonb_build_object(
        'plakat', (SELECT count(DISTINCT (ods.dzien, ods.gosc)) FROM ods WHERE ods.podstrona = 'plakat'),
        'ekran', (SELECT count(DISTINCT (ods.dzien, ods.gosc)) FROM ods WHERE ods.podstrona = 'ekran'),
        'ekran_dni', (SELECT count(DISTINCT ods.dzien) FROM ods WHERE ods.podstrona = 'ekran'),
        'instrukcja', (SELECT count(DISTINCT (ods.dzien, ods.gosc)) FROM ods WHERE ods.podstrona = 'instrukcja'),
        'pokazane', coalesce((
          SELECT jsonb_object_agg(x.karta, x.ile) FROM (
            SELECT ev.metadata->>'karta' AS karta, count(*) AS ile FROM ev
             WHERE ev.event_type = 'turniej_kod_pokazany' AND ev.metadata ? 'karta'
             GROUP BY 1) x), '{}'::jsonb),
        'skany', coalesce((
          SELECT jsonb_object_agg(x.kampania, x.ile) FROM (
            SELECT ods.kampania, count(DISTINCT (ods.dzien, ods.gosc)) AS ile FROM ods
             WHERE ods.kampania LIKE 'qr-%' GROUP BY 1) x), '{}'::jsonb),
        'linki_druzyn', (SELECT count(DISTINCT (ods.dzien, ods.gosc)) FROM ods WHERE ods.podstrona = 'link_druzyny'),
        'linki_kapitana', (SELECT count(DISTINCT (ods.dzien, ods.gosc)) FROM ods WHERE ods.podstrona = 'link_kapitana'))
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.analityka_turnieju_aktywnosc(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_turnieju_aktywnosc(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.analityka_lista_turniejow()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.czy_admin() THEN
    RAISE EXCEPTION 'Tylko dla administratora' USING ERRCODE = '42501';
  END IF;
  RETURN coalesce((
    SELECT jsonb_agg(r ORDER BY (r->>'data_startu') DESC, r->>'nazwa') FROM (
      SELECT jsonb_build_object(
               'id', t.id, 'nazwa', t.nazwa, 'format', t.format, 'status', t.status,
               'data_startu', t.data_startu, 'data_konca', t.data_konca, 'miasto', t.miasto,
               'widocznosc', t.widocznosc,
               'organizator', coalesce(p.display_name, u.email),
               'druzyny', (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id AND d.status = 'przyjeta'),
               'zawodnicy', (SELECT count(*) FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                              WHERE d.turniej_id = t.id AND d.status = 'przyjeta'),
               'z_kontem', (SELECT count(*) FROM turniej_zawodnicy z JOIN turniej_druzyny d ON d.id = z.druzyna_id
                             WHERE d.turniej_id = t.id AND d.status = 'przyjeta' AND z.user_id IS NOT NULL),
               'odwiedzajacy', (SELECT count(DISTINCT (o.dzien, o.gosc)) FROM odslony o WHERE o.turniej_id = t.id),
               'udostepnione', EXISTS (SELECT 1 FROM turniej_statystyki_udostepnione s WHERE s.turniej_id = t.id)
             ) AS r
        FROM turnieje t
        LEFT JOIN profiles p ON p.id = t.organizator_id
        LEFT JOIN auth.users u ON u.id = t.organizator_id
    ) q), '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.analityka_lista_turniejow() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analityka_lista_turniejow() TO authenticated;
