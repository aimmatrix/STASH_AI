-- ============================================================================
-- Summer Challenge — M1: schema, RLS, storage, config seeds
-- ============================================================================
-- Build contract: docs/SUMMER_CHALLENGE_SPEC.md (read it before editing).
--
-- Naming is `summer_*` everywhere. The repo already has an UNRELATED
-- `challenges` system (social challenges: challenges / challenge_members /
-- challenge_days). Nothing here touches or shares those tables.
--
-- Design notes the SQL cannot show:
--
--   • Clients read; edge functions (service role) write. The only client
--     INSERT anywhere is the solo season join on summer_participants. Squad
--     joins, tasks, days, submissions, ledger rows and week snapshots are all
--     written by the summer-* functions, so scoring can never be forged from
--     a device. RLS "no policy" = no client access, service role bypasses.
--   • summer_points_ledger is APPEND-ONLY. Leaderboards are SUMs over
--     day_key/week_key windows; "resets" are just window boundaries and
--     revocations are negative rows. An UPDATE-blocking trigger enforces the
--     no-rewriting-history half; DELETE is left ungoverned because the
--     profiles ON DELETE CASCADE (account deletion) must still pass — service
--     code never deletes ledger rows.
--   • Date keys are TEXT 'YYYY-MM-DD' computed in Europe/London — never
--     timestamptz (goals.target_date taught us the +offset day-shift lesson).
--     week_key is the Monday of the week, same format.
--   • Every tunable lives in summer_config. OTA is not wired: mid-season
--     changes are `UPDATE summer_config SET value=...` — never a build.
--     Seeds use ON CONFLICT DO NOTHING so re-applying this migration can
--     never clobber live tuning.
--   • Daily budget is spun with a deterministic seed hash(user_id || day_key)
--     inside summer-day, so regeneration is idempotent (no re-spin exploit)
--     and no midnight cron fan-out is needed. summer_days therefore has no
--     uniqueness race worth serializing here beyond its PK.
-- ============================================================================


-- ============================================================================
-- 1. summer_config — key/value tunables
-- ============================================================================

CREATE TABLE IF NOT EXISTS summer_config (
    key        TEXT PRIMARY KEY,
    value      JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE summer_config IS
    'Summer Challenge tunables. Writes are service-role/SQL only; every number '
    'the mechanics use lives here so mid-season tuning never needs a build.';

ALTER TABLE summer_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "summer_config_select" ON summer_config;
CREATE POLICY "summer_config_select"
    ON summer_config FOR SELECT
    TO authenticated
    USING (true);
-- No write policies: service role / SQL only.

INSERT INTO summer_config (key, value) VALUES
    -- Season window (Europe/London day keys). Placeholders: start Mon
    -- 2026-09-07, end Sun 2026-10-11 (5 weeks). User sets the real dates by
    -- SQL once a store build is live; `active` is the kill switch and ships
    -- OFF.
    ('active',                  'false'),
    ('season_start',            '"2026-09-07"'),
    ('season_end',              '"2026-10-11"'),
    ('daily_max_solo',          '200'),
    ('daily_max_squad_member',  '100'),
    ('daily_max_squad',         '400'),
    ('tasks_per_day',           '5'),
    ('redo_pool',               '3'),
    ('referral_points',         '8'),
    ('referral_week_cap',       '40'),
    ('budget_band',             '{"min_pct": 30, "max_pct": 80, "floor_minor": 300}'),
    ('confidence_floor',        '50'),
    ('ai_suspicion_threshold',  '60'),
    ('capture_window_minutes',  '10'),
    ('gps_radius_meters',       '150'),
    ('squad_min_members',       '2'),
    ('squad_max_members',       '4'),
    ('squad_special_points',    '120'),
    ('prizes_minor',            '{"weekly_solo": 2500, "weekly_squad": 5000, "grand_solo": 10000, "grand_squad": 10000}')
ON CONFLICT (key) DO NOTHING;


-- ============================================================================
-- 2. Squads (created before participants for the FK)
-- ============================================================================

CREATE TABLE IF NOT EXISTS summer_squads (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 30),
    created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS summer_squad_members (
    squad_id     UUID NOT NULL REFERENCES summer_squads(id) ON DELETE CASCADE,
    user_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    status       TEXT NOT NULL DEFAULT 'invited'
                 CHECK (status IN ('invited', 'accepted')),
    invited_by   UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    responded_at TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (squad_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_summer_squad_members_user
    ON summer_squad_members (user_id, status);

-- Membership helpers, SECURITY DEFINER so policy expressions stay readable and
-- are not themselves subject to summer_squad_members RLS (which would recurse).
-- REVOKE FROM PUBLIC before granting: anon inherits PUBLIC execute otherwise.

CREATE OR REPLACE FUNCTION public.is_summer_squad_member(p_squad_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM summer_squad_members
        WHERE squad_id = p_squad_id
          AND user_id = auth.uid()
          AND status = 'accepted'
    );
$$;

-- Invited-or-accepted: an invitee must be able to render the squad card
-- (name, members) before accepting.
CREATE OR REPLACE FUNCTION public.has_summer_squad_row(p_squad_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM summer_squad_members
        WHERE squad_id = p_squad_id
          AND user_id = auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.is_summer_squad_member(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_summer_squad_row(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_summer_squad_member(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_summer_squad_row(UUID) TO authenticated, service_role;

ALTER TABLE summer_squads ENABLE ROW LEVEL SECURITY;
ALTER TABLE summer_squad_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "summer_squads_select" ON summer_squads;
CREATE POLICY "summer_squads_select"
    ON summer_squads FOR SELECT
    TO authenticated
    USING (public.has_summer_squad_row(id));

DROP POLICY IF EXISTS "summer_squad_members_select" ON summer_squad_members;
CREATE POLICY "summer_squad_members_select"
    ON summer_squad_members FOR SELECT
    TO authenticated
    USING (user_id = auth.uid() OR public.is_summer_squad_member(squad_id));
-- No write policies: summer-squad fn (service role) owns all mutations.

-- Defense in depth behind the summer-squad fn: even service-role writes cannot
-- exceed capacity or invite a stranger.
--   • Cap: accepted members per squad ≤ summer_config.squad_max_members.
--   • Friendship: an invite requires an ACCEPTED friend_requests row between
--     inviter and invitee (accepted rows ARE the friendship — no friends
--     table). The squad creator's own seed row (invited_by = user_id) is
--     exempt.
CREATE OR REPLACE FUNCTION public.summer_squad_member_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cap      INT;
    v_accepted INT;
BEGIN
    IF TG_OP = 'INSERT' AND NEW.user_id <> NEW.invited_by THEN
        IF NOT EXISTS (
            SELECT 1 FROM friend_requests
            WHERE status = 'accepted'
              AND ((sender_id = NEW.invited_by AND recipient_id = NEW.user_id)
                OR (sender_id = NEW.user_id AND recipient_id = NEW.invited_by))
        ) THEN
            RAISE EXCEPTION 'summer squad invites require an accepted friendship'
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    IF NEW.status = 'accepted' THEN
        SELECT COALESCE((value)::int, 4) INTO v_cap
        FROM summer_config WHERE key = 'squad_max_members';

        -- Serialize concurrent accepts against the squad row.
        PERFORM 1 FROM summer_squads WHERE id = NEW.squad_id FOR UPDATE;

        SELECT count(*) INTO v_accepted
        FROM summer_squad_members
        WHERE squad_id = NEW.squad_id
          AND status = 'accepted'
          AND user_id <> NEW.user_id;

        IF v_accepted >= COALESCE(v_cap, 4) THEN
            RAISE EXCEPTION 'summer squad is full'
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_summer_squad_member_guard ON summer_squad_members;
CREATE TRIGGER trg_summer_squad_member_guard
    BEFORE INSERT OR UPDATE ON summer_squad_members
    FOR EACH ROW EXECUTE FUNCTION public.summer_squad_member_guard();


-- ============================================================================
-- 3. summer_participants — season entries
-- ============================================================================

CREATE TABLE IF NOT EXISTS summer_participants (
    user_id         UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    mode            TEXT NOT NULL CHECK (mode IN ('solo', 'squad')),
    squad_id        UUID REFERENCES summer_squads(id) ON DELETE SET NULL,
    tos_accepted_at TIMESTAMPTZ NOT NULL,
    banned_until    TIMESTAMPTZ,
    joined_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Solo entries carry no squad. (squad mode + NULL squad_id is legal
    -- transiently: the summer-squad fn links the squad it creates.)
    CONSTRAINT summer_participants_solo_no_squad
        CHECK (mode = 'squad' OR squad_id IS NULL)
);

ALTER TABLE summer_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "summer_participants_select_own" ON summer_participants;
CREATE POLICY "summer_participants_select_own"
    ON summer_participants FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

-- The one client write in the whole feature: joining the season solo (T&Cs
-- accepted). Squad entries + mode switches go through the summer-squad fn.
DROP POLICY IF EXISTS "summer_participants_insert_own_solo" ON summer_participants;
CREATE POLICY "summer_participants_insert_own_solo"
    ON summer_participants FOR INSERT
    TO authenticated
    WITH CHECK (
        user_id = auth.uid()
        AND mode = 'solo'
        AND squad_id IS NULL
        AND banned_until IS NULL
        AND tos_accepted_at IS NOT NULL
    );


-- ============================================================================
-- 4. summer_days — per-user day state (budget, redos)
-- ============================================================================

CREATE TABLE IF NOT EXISTS summer_days (
    user_id            UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    day_key            TEXT NOT NULL CHECK (day_key ~ '^\d{4}-\d{2}-\d{2}$'),
    budget_minor       INT  NOT NULL CHECK (budget_minor >= 0),
    spent_logged_minor INT  NOT NULL DEFAULT 0 CHECK (spent_logged_minor >= 0),
    redos_used         INT  NOT NULL DEFAULT 0 CHECK (redos_used >= 0),
    generated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, day_key)
);

COMMENT ON COLUMN summer_days.budget_minor IS
    'Daily challenge budget in minor units. budget_minor = 0 is a free-day '
    '(no/zero safe-to-spend: free tasks only). PRIVATE financial data — '
    'owner-only SELECT, squadmates see points, never budgets.';

ALTER TABLE summer_days ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "summer_days_select_own" ON summer_days;
CREATE POLICY "summer_days_select_own"
    ON summer_days FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());
-- No write policies: summer-day fn only.


-- ============================================================================
-- 5. summer_tasks — generated tasks (solo XOR squad)
-- ============================================================================

CREATE TABLE IF NOT EXISTS summer_tasks (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    day_key           TEXT NOT NULL CHECK (day_key ~ '^\d{4}-\d{2}-\d{2}$'),
    owner_user_id     UUID REFERENCES profiles(id) ON DELETE CASCADE,
    squad_id          UUID REFERENCES summer_squads(id) ON DELETE CASCADE,
    title             TEXT NOT NULL,
    emoji             TEXT NOT NULL DEFAULT '☀️',
    kind              TEXT NOT NULL
                      CHECK (kind IN ('photo', 'selfie', 'action', 'squad_special')),
    difficulty        SMALLINT NOT NULL DEFAULT 1 CHECK (difficulty BETWEEN 1 AND 3),
    max_points        INT NOT NULL CHECK (max_points > 0),
    area_hint         TEXT,
    budget_band_minor INT4RANGE,
    generated_by      TEXT NOT NULL DEFAULT 'static',

    CONSTRAINT summer_tasks_owner_xor_squad
        CHECK ((owner_user_id IS NULL) <> (squad_id IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_summer_tasks_owner_day
    ON summer_tasks (owner_user_id, day_key);
CREATE INDEX IF NOT EXISTS idx_summer_tasks_squad_day
    ON summer_tasks (squad_id, day_key);

ALTER TABLE summer_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "summer_tasks_select" ON summer_tasks;
CREATE POLICY "summer_tasks_select"
    ON summer_tasks FOR SELECT
    TO authenticated
    USING (
        owner_user_id = auth.uid()
        OR (squad_id IS NOT NULL AND public.is_summer_squad_member(squad_id))
    );
-- No write policies: summer-day fn generates, summer-submit reads.


-- ============================================================================
-- 6. summer_submissions — verification attempts + verdicts
-- ============================================================================

CREATE TABLE IF NOT EXISTS summer_submissions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id     UUID NOT NULL REFERENCES summer_tasks(id) ON DELETE CASCADE,
    user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    attempt_no  INT  NOT NULL DEFAULT 1 CHECK (attempt_no >= 1),
    photo_path  TEXT,             -- NULL for 'action' tasks (verified from app data)
    lat         NUMERIC,
    lng         NUMERIC,
    captured_at TIMESTAMPTZ,
    confidence  INT CHECK (confidence BETWEEN 0 AND 100),
    checks      JSONB NOT NULL DEFAULT '{}',
    points      INT  NOT NULL DEFAULT 0,
    status      TEXT NOT NULL
                CHECK (status IN ('approved', 'rejected', 'flagged', 'revoked')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT summer_submissions_one_per_attempt
        UNIQUE (task_id, user_id, attempt_no)
);

CREATE INDEX IF NOT EXISTS idx_summer_submissions_user_created
    ON summer_submissions (user_id, created_at DESC);
-- The founder review queue scans flagged rows.
CREATE INDEX IF NOT EXISTS idx_summer_submissions_flagged
    ON summer_submissions (created_at DESC) WHERE status = 'flagged';

ALTER TABLE summer_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "summer_submissions_select_own" ON summer_submissions;
CREATE POLICY "summer_submissions_select_own"
    ON summer_submissions FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());
-- No write policies: summer-submit fn only — clients never write scores.


-- ============================================================================
-- 7. summer_points_ledger — append-only scoring truth
-- ============================================================================

CREATE TABLE IF NOT EXISTS summer_points_ledger (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    squad_id   UUID REFERENCES summer_squads(id) ON DELETE SET NULL,
    day_key    TEXT NOT NULL CHECK (day_key ~ '^\d{4}-\d{2}-\d{2}$'),
    week_key   TEXT NOT NULL CHECK (week_key ~ '^\d{4}-\d{2}-\d{2}$'),
    source     TEXT NOT NULL
               CHECK (source IN ('task', 'referral', 'budget_bonus',
                                 'squad_special', 'adjustment')),
    ref_id     UUID,
    points     INT NOT NULL,   -- negative rows are revocations/adjustments
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON COLUMN summer_points_ledger.week_key IS
    'Monday of the Europe/London week the points score into. Weekly '
    'leaderboards/caps are SUM ... WHERE week_key = $1.';

CREATE INDEX IF NOT EXISTS idx_summer_ledger_user_week
    ON summer_points_ledger (user_id, week_key);
CREATE INDEX IF NOT EXISTS idx_summer_ledger_user_day
    ON summer_points_ledger (user_id, day_key);
CREATE INDEX IF NOT EXISTS idx_summer_ledger_squad_week
    ON summer_points_ledger (squad_id, week_key) WHERE squad_id IS NOT NULL;

ALTER TABLE summer_points_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "summer_ledger_select" ON summer_points_ledger;
CREATE POLICY "summer_ledger_select"
    ON summer_points_ledger FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid()
        OR (squad_id IS NOT NULL AND public.is_summer_squad_member(squad_id))
    );
-- Global leaderboard reads go through summer-leaderboard (service role) so
-- this stays tight. No write policies: awarding fns only.

-- History is never rewritten — corrections are new (negative) rows. UPDATE is
-- blocked for every role including service. DELETE stays open ONLY because
-- the profiles cascade (account deletion) must pass through; service code
-- never deletes ledger rows.
CREATE OR REPLACE FUNCTION public.summer_ledger_block_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'summer_points_ledger is append-only; insert an adjustment row instead'
        USING ERRCODE = 'check_violation';
END;
$$;

DROP TRIGGER IF EXISTS trg_summer_ledger_block_update ON summer_points_ledger;
CREATE TRIGGER trg_summer_ledger_block_update
    BEFORE UPDATE ON summer_points_ledger
    FOR EACH ROW EXECUTE FUNCTION public.summer_ledger_block_update();


-- ============================================================================
-- 8. summer_weeks — weekly winner snapshots (written by summer-week-close)
-- ============================================================================

CREATE TABLE IF NOT EXISTS summer_weeks (
    week_key        TEXT PRIMARY KEY CHECK (week_key ~ '^\d{4}-\d{2}-\d{2}$'),
    winner_user_id  UUID REFERENCES profiles(id) ON DELETE SET NULL,
    winner_squad_id UUID REFERENCES summer_squads(id) ON DELETE SET NULL,
    points          JSONB NOT NULL DEFAULT '{}',  -- snapshot: winner totals at close
    audit_status    TEXT NOT NULL DEFAULT 'pending'
                    CHECK (audit_status IN ('pending', 'cleared', 'overturned')),
    paid_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE summer_weeks ENABLE ROW LEVEL SECURITY;

-- Winners are celebrated in-app, so any signed-in user may read.
DROP POLICY IF EXISTS "summer_weeks_select" ON summer_weeks;
CREATE POLICY "summer_weeks_select"
    ON summer_weeks FOR SELECT
    TO authenticated
    USING (true);
-- No write policies: summer-week-close cron only.


-- ============================================================================
-- 9. Storage: private summer-proofs bucket
-- ============================================================================
-- Objects are namespaced <user_id>/<task_id>/<attempt>.jpg — the first path
-- segment gates RLS, mirroring family-chore-proofs (20260806150000). Owner
-- needs INSERT **and** SELECT (uploads are INSERT..RETURNING; an INSERT-only
-- bucket violates RLS). No DELETE policy: proofs are evidence and immutable —
-- a redo is a new attempt path. Reads happen via createSignedUrl.

INSERT INTO storage.buckets (id, name, public)
VALUES ('summer-proofs', 'summer-proofs', false)
ON CONFLICT (id) DO NOTHING;

-- The regex guard avoids a uuid-cast error on any malformed object name.
DROP POLICY IF EXISTS "summer_proof_select" ON storage.objects;
CREATE POLICY "summer_proof_select"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'summer-proofs'
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND ((storage.foldername(name))[1])::uuid = auth.uid()
    );

DROP POLICY IF EXISTS "summer_proof_insert" ON storage.objects;
CREATE POLICY "summer_proof_insert"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'summer-proofs'
        AND owner = auth.uid()
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND ((storage.foldername(name))[1])::uuid = auth.uid()
    );
