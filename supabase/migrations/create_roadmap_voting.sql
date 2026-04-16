-- ============================================================================
-- Migration: Public Roadmap & Feature Voting System
-- Lets authenticated users upvote roadmap features.
-- toggle_feature_vote() handles atomic cast/retract in one RPC call.
-- roadmap_features_with_my_vote view saves the UI a second round-trip.
--
-- Run this entire script in the Supabase SQL Editor.
-- ============================================================================


-- ============================================================================
-- 1. ROADMAP FEATURES table
-- ============================================================================

CREATE TABLE public.roadmap_features (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    title       TEXT        NOT NULL CHECK (TRIM(title) <> ''),
    description TEXT        NOT NULL DEFAULT '',

    -- Kanban-style pipeline status
    status      TEXT        NOT NULL DEFAULT 'under_review'
                            CHECK (status IN (
                                'under_review',   -- community suggestion, not yet committed
                                'planned',        -- on the roadmap, work not started
                                'in_progress',    -- actively being built
                                'shipped'         -- released
                            )),

    -- Denormalised for O(1) reads — kept in sync by toggle_feature_vote().
    -- NEVER update this column directly; use the RPC instead.
    vote_count  INTEGER     NOT NULL DEFAULT 0 CHECK (vote_count >= 0),

    -- Manual ordering within a status column (lower = higher on screen).
    -- Allows the team to pin important items to the top of each column.
    sort_order  INTEGER     NOT NULL DEFAULT 0,

    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  public.roadmap_features            IS 'Public product roadmap. Admin-managed features; voted on by all authenticated users.';
COMMENT ON COLUMN public.roadmap_features.vote_count IS 'Denormalised count maintained by toggle_feature_vote(). Do not update directly.';
COMMENT ON COLUMN public.roadmap_features.sort_order IS 'Ascending order within a status group. Ties broken by vote_count DESC.';

-- Primary read path: group by status, sort by position then popularity
CREATE INDEX idx_roadmap_features_status_sort
    ON public.roadmap_features (status, sort_order ASC, vote_count DESC);

-- RLS: entire table is publicly readable; writes are service-role only
ALTER TABLE public.roadmap_features ENABLE ROW LEVEL SECURITY;

CREATE POLICY "roadmap_features_public_read"
    ON public.roadmap_features FOR SELECT USING (true);

-- Allow anon (unauthenticated) users to read the roadmap too
GRANT SELECT ON public.roadmap_features TO anon, authenticated;


-- ============================================================================
-- 2. FEATURE VOTES table
-- ============================================================================

CREATE TABLE public.feature_votes (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id     UUID        NOT NULL
                            REFERENCES auth.users(id) ON DELETE CASCADE,

    feature_id  UUID        NOT NULL
                            REFERENCES public.roadmap_features(id) ON DELETE CASCADE,

    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- The core business rule: one vote per user per feature.
    -- The unique index also doubles as the fast lookup used by the toggle function.
    CONSTRAINT uq_feature_votes_user_feature UNIQUE (user_id, feature_id)
);

COMMENT ON TABLE public.feature_votes IS 'Vote ledger. Each row = one user has voted for one feature.';

-- "Has user X voted for feature Y?" — hot path inside toggle_feature_vote()
CREATE INDEX idx_feature_votes_user_feature
    ON public.feature_votes (user_id, feature_id);

-- "All votes for feature Y" — used by admin dashboards / analytics
CREATE INDEX idx_feature_votes_feature_id
    ON public.feature_votes (feature_id);

-- RLS: users can see their own votes (SELECT only).
-- All INSERT / DELETE mutations go through toggle_feature_vote() which is
-- SECURITY DEFINER — no direct-write policies are needed or granted.
ALTER TABLE public.feature_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "feature_votes_owner_read"
    ON public.feature_votes FOR SELECT
    USING (auth.uid() = user_id);

GRANT SELECT ON public.feature_votes TO authenticated;
-- Intentionally no INSERT/UPDATE/DELETE grants — the RPC owns all mutations.


-- ============================================================================
-- 3. toggle_feature_vote(p_user_id, p_feature_id) RPC
--
-- Atomically casts or retracts a vote and returns the updated state so the
-- mobile client can update its UI without an extra SELECT round-trip.
--
-- Return shape:
--   { "voted": true,  "vote_count": 42 }   →  vote was just cast
--   { "voted": false, "vote_count": 41 }   →  vote was just retracted
--
-- Security model:
--   • SECURITY DEFINER: runs as function owner, bypassing RLS on both tables.
--   • p_user_id is accepted as a parameter for ergonomic RPC calls from the
--     mobile SDK, but is immediately overridden with auth.uid() internally.
--     This prevents any client from voting on behalf of another user.
--   • Unauthenticated callers (auth.uid() IS NULL) are hard-rejected.
--
-- Race-condition handling:
--   ON CONFLICT DO NOTHING on the INSERT prevents a double-vote if two
--   simultaneous requests both pass the EXISTS check. The FOUND flag then
--   determines whether the UPDATE increment should fire.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.toggle_feature_vote(
    p_user_id    UUID,   -- overridden by auth.uid(); kept for SDK ergonomics
    p_feature_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller      UUID;
    v_vote_exists BOOLEAN;
    v_new_count   INTEGER;
BEGIN
    -- ── 1. Authentication guard ────────────────────────────────────────────
    v_caller := auth.uid();

    IF v_caller IS NULL THEN
        RAISE EXCEPTION 'toggle_feature_vote: authentication required'
            USING ERRCODE = 'insufficient_privilege';
    END IF;

    -- Override the supplied parameter — the DB, not the client, decides the actor.
    p_user_id := v_caller;

    -- ── 2. Feature existence guard ─────────────────────────────────────────
    -- Gives callers a clear error instead of a silent no-op.
    IF NOT EXISTS (
        SELECT 1 FROM roadmap_features WHERE id = p_feature_id
    ) THEN
        RAISE EXCEPTION 'toggle_feature_vote: feature % does not exist', p_feature_id
            USING ERRCODE = 'no_data_found';
    END IF;

    -- ── 3. Toggle ──────────────────────────────────────────────────────────
    SELECT EXISTS (
        SELECT 1 FROM feature_votes
        WHERE user_id = p_user_id AND feature_id = p_feature_id
    ) INTO v_vote_exists;

    IF v_vote_exists THEN
        -- ── Retract vote ───────────────────────────────────────────────────

        DELETE FROM feature_votes
        WHERE user_id = p_user_id AND feature_id = p_feature_id;

        -- GREATEST(0, ...) is the final guard against count drift from any
        -- future admin corrections or direct DB edits.
        UPDATE roadmap_features
        SET    vote_count = GREATEST(0, vote_count - 1)
        WHERE  id = p_feature_id
        RETURNING vote_count INTO v_new_count;

        RETURN jsonb_build_object(
            'voted',      FALSE,
            'vote_count', v_new_count
        );

    ELSE
        -- ── Cast vote ──────────────────────────────────────────────────────

        -- ON CONFLICT DO NOTHING: if two requests race past the EXISTS check
        -- above, the second INSERT silently loses and FOUND = false, so we
        -- skip the INCREMENT and return the current count instead.
        INSERT INTO feature_votes (user_id, feature_id)
        VALUES (p_user_id, p_feature_id)
        ON CONFLICT (user_id, feature_id) DO NOTHING;

        IF FOUND THEN
            -- This request won the race — increment the count.
            UPDATE roadmap_features
            SET    vote_count = vote_count + 1
            WHERE  id = p_feature_id
            RETURNING vote_count INTO v_new_count;
        ELSE
            -- Concurrent request already inserted — return current count only.
            SELECT vote_count INTO v_new_count
            FROM   roadmap_features
            WHERE  id = p_feature_id;
        END IF;

        RETURN jsonb_build_object(
            'voted',      TRUE,
            'vote_count', v_new_count
        );

    END IF;
END;
$$;

COMMENT ON FUNCTION public.toggle_feature_vote IS
    'Casts or retracts a vote atomically. auth.uid() is enforced; p_user_id is '
    'overridden internally. Returns { voted: bool, vote_count: int }.';

-- Authenticated users may call this via supabase.rpc(); anon users cannot vote.
GRANT EXECUTE ON FUNCTION public.toggle_feature_vote(UUID, UUID) TO authenticated;


-- ============================================================================
-- 4. HELPER VIEW: roadmap_features_with_my_vote
--
-- Joins features with the current session's votes so the UI can render the
-- full roadmap — including voted state — in a single query.
--
-- Usage:  supabase.from('roadmap_features_with_my_vote').select('*')
--
-- Returns all roadmap_features columns plus:
--   has_voted BOOLEAN  — true if auth.uid() has voted for this feature
-- ============================================================================

CREATE OR REPLACE VIEW public.roadmap_features_with_my_vote AS
SELECT
    f.id,
    f.title,
    f.description,
    f.status,
    f.vote_count,
    f.sort_order,
    f.created_at,
    -- Coalesce to false so non-authenticated / no-vote rows return false cleanly
    COALESCE(fv.user_id IS NOT NULL, FALSE) AS has_voted
FROM public.roadmap_features f
LEFT JOIN public.feature_votes fv
    ON  fv.feature_id = f.id
    AND fv.user_id    = auth.uid()
ORDER BY
    f.sort_order  ASC,
    f.vote_count  DESC,
    f.created_at  ASC;

COMMENT ON VIEW public.roadmap_features_with_my_vote IS
    'Roadmap features enriched with has_voted for the current session user. '
    'Safe for anon reads — has_voted will be false for unauthenticated sessions.';

-- Anon users can read the roadmap; authenticated users see their vote state.
GRANT SELECT ON public.roadmap_features_with_my_vote TO anon, authenticated;


-- ============================================================================
-- 5. SEED DATA
--    Six diverse features spread across statuses to demonstrate the full
--    kanban view on first launch.
-- ============================================================================

INSERT INTO public.roadmap_features (title, description, status, sort_order) VALUES

    (
        'Open Banking Auto-Sync',
        'Connect your bank directly via Open Banking (Plaid / TrueLayer for UK users). Transactions appear automatically — no more manual CSV exports.',
        'shipped',
        10
    ),

    (
        'Shared Goals',
        'Create shared savings goals and invite friends to contribute together. Track group progress with invite codes and real-time updates.',
        'shipped',
        10
    ),

    (
        'Receipt Scanner',
        'Snap a photo of any receipt and Atlas AI will automatically extract the merchant, amount, and category — logged in seconds.',
        'under_review',
        20
    ),

    (
        'Weekly AI Budget Coach',
        'Personalised weekly insights from Atlas. Spots your biggest pattern shifts and surfaces one clear, actionable recommendation every Monday.',
        'planned',
        20
    ),

    (
        'Multi-Currency Wallets',
        'Hold and track balances in multiple currencies with live exchange rate conversion. Built for frequent travellers and digital nomads.',
        'in_progress',
        10
    ),

    (
        'Debt Payoff Visualiser',
        'Interactive snowball vs. avalanche chart showing your exact debt-free date. Tap any month to run a what-if scenario.',
        'shipped',
        10
    )

ON CONFLICT DO NOTHING;


-- ============================================================================
-- RECONCILIATION HELPER (run manually if vote_count ever drifts out of sync)
--
-- UPDATE public.roadmap_features f
-- SET    vote_count = (
--     SELECT COUNT(*) FROM public.feature_votes WHERE feature_id = f.id
-- );
-- ============================================================================
