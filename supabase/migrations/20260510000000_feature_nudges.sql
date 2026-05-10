-- Feature-nudge seen-state tracking.
-- Implements the persistence layer for the feature-discovery infra described
-- in docs/superpowers/specs/2026-05-03-feature-discovery-design.md.
--
-- Why a table (not AsyncStorage)
--   The spec originally sketched AsyncStorage (`@stashai:nudge_seen:...`). We
--   promoted it to the DB for two reasons:
--     1. Cross-device "show once" — a user who dismisses a tip on their iPhone
--        shouldn't see it again after a reinstall or on a second device.
--     2. QA / support can audit dismissals by querying a single canonical
--        table rather than scraping device storage.
--
-- Composite primary key on (user_id, nudge_key) gives us natural idempotent
-- upserts and prevents duplicate rows — no surrogate id column needed.
--
-- RLS follows the goals/pots/transactions/subscriptions pattern: the owning
-- user has full CRUD over their own rows; nothing else is accessible. The
-- service role bypasses RLS if we ever need server-side admin operations.

CREATE TABLE IF NOT EXISTS public.user_nudge_state (
    user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    nudge_key  TEXT        NOT NULL,
    seen_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reason     TEXT        NOT NULL CHECK (reason IN ('dismissed', 'acted')),
    PRIMARY KEY (user_id, nudge_key)
);

COMMENT ON TABLE public.user_nudge_state IS
    'Per-user record of feature-discovery nudge dismissals. One row per (user, nudge_key). Written by the client via lib/featureNudges.ts::markNudgeSeen; read via hasSeenNudge.';

COMMENT ON COLUMN public.user_nudge_state.nudge_key IS
    'String key from lib/featureNudges.ts NUDGE_KEYS (e.g. ''importSubsToFindThem''). Free-form to avoid schema churn when new nudges ship.';

COMMENT ON COLUMN public.user_nudge_state.reason IS
    'Why the row was written — ''dismissed'' (user tapped ✕) or ''acted'' (user tapped the CTA). Feeds PostHog analytics downstream.';

-- Index on user_id covers both the common read (latest dismissals for a user)
-- and the DELETE-by-user path used by resetAllNudges. The PK already covers
-- (user_id, nudge_key), so this extra index is just insurance for plain
-- user-scoped scans.
CREATE INDEX IF NOT EXISTS idx_user_nudge_state_user_id
    ON public.user_nudge_state (user_id);

-- ─── RLS ─────────────────────────────────────────────────────────────────────
ALTER TABLE public.user_nudge_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_nudge_state_select_own" ON public.user_nudge_state;
CREATE POLICY "user_nudge_state_select_own"
    ON public.user_nudge_state
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_nudge_state_insert_own" ON public.user_nudge_state;
CREATE POLICY "user_nudge_state_insert_own"
    ON public.user_nudge_state
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_nudge_state_update_own" ON public.user_nudge_state;
CREATE POLICY "user_nudge_state_update_own"
    ON public.user_nudge_state
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_nudge_state_delete_own" ON public.user_nudge_state;
CREATE POLICY "user_nudge_state_delete_own"
    ON public.user_nudge_state
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);
