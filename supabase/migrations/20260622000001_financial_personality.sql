-- ============================================================================
-- Migration: Financial Personality engine — Phase 1 ("understanding")
-- ============================================================================
-- Companion to:
--   - supabase/functions/_shared/personality.ts  (pure math)
--   - supabase/functions/personality-engine/index.ts  (nightly + on-demand compute)
--
-- Adds a persistent, evolving MEMORY of how each user spends:
--   - financial_personality : one row per user — archetype, savings posture,
--     overspend triggers, a human summary, and confidence.
--   - spending_baselines    : per-(user, category) rolling baseline + trend.
--
-- Both are SERVER-WRITTEN ONLY. The edge function (service role) computes and
-- upserts them; clients may only SELECT their own rows. A Pro-gated read RPC
-- (get_financial_personality) is the authoritative client entry point — it
-- returns nothing for non-Pro accounts so the "understanding" surface stays a
-- Pro feature (matches ai_insights / cashflow / net-worth gating).
-- ============================================================================

-- ─── financial_personality ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.financial_personality (
    user_id              uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    archetype            text        NOT NULL DEFAULT 'getting_started',
    archetype_confidence numeric     NOT NULL DEFAULT 0,
    summary              text,
    top_category         text,
    top_category_monthly numeric     NOT NULL DEFAULT 0,
    savings_rate         numeric     NOT NULL DEFAULT 0,
    savings_discipline   text        NOT NULL DEFAULT 'unknown',
    income_volatility    text        NOT NULL DEFAULT 'unknown',
    overspend_triggers   jsonb       NOT NULL DEFAULT '[]'::jsonb,
    traits               jsonb       NOT NULL DEFAULT '{}'::jsonb,
    data_points          integer     NOT NULL DEFAULT 0,
    months_observed      integer     NOT NULL DEFAULT 0,
    currency_symbol      text,
    computed_at          timestamptz NOT NULL DEFAULT now(),
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.financial_personality IS
    'Per-user learned financial personality (Phase 1: understanding). Server-written only (personality-engine edge fn, service role); clients read their own row via get_financial_personality (Pro-gated).';

-- ─── spending_baselines ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.spending_baselines (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    category          text        NOT NULL,
    mean_monthly      numeric     NOT NULL DEFAULT 0,
    stddev_monthly    numeric     NOT NULL DEFAULT 0,
    last_month_amount numeric     NOT NULL DEFAULT 0,
    sample_count      integer     NOT NULL DEFAULT 0,
    trend             text        NOT NULL DEFAULT 'flat',
    trend_pct         numeric     NOT NULL DEFAULT 0,
    computed_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, category)
);

CREATE INDEX IF NOT EXISTS idx_spending_baselines_user
    ON public.spending_baselines (user_id);

COMMENT ON TABLE public.spending_baselines IS
    'Per-(user, category) rolling monthly spend baseline + trend. Server-written only; clients read their own rows.';

-- ─── RLS: users may SELECT their own rows; no client writes (service role
--     bypasses RLS to compute + upsert). ───────────────────────────────────────
ALTER TABLE public.financial_personality ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "financial_personality_select_own" ON public.financial_personality;
CREATE POLICY "financial_personality_select_own"
    ON public.financial_personality
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

ALTER TABLE public.spending_baselines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "spending_baselines_select_own" ON public.spending_baselines;
CREATE POLICY "spending_baselines_select_own"
    ON public.spending_baselines
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- ─── Pro-gated read RPC ───────────────────────────────────────────────────────
-- Returns { personality, baselines } as jsonb for the calling user, but ONLY
-- when they hold an active Pro entitlement (is_pro + status + period not lapsed
-- — same triplet the shared-goals gate uses to avoid the stale-Pro hole).
-- Returns NULL otherwise, so the client treats it as "locked".
CREATE OR REPLACE FUNCTION public.get_financial_personality()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT CASE
        WHEN EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND COALESCE(p.is_pro, false) = true
              AND (p.subscription_status IS NULL
                   OR p.subscription_status IN ('active', 'trialing', 'past_due'))
              AND (p.subscription_current_period_end IS NULL
                   OR p.subscription_current_period_end > now())
        )
        THEN jsonb_build_object(
            'personality', (
                SELECT to_jsonb(fp.*)
                FROM public.financial_personality fp
                WHERE fp.user_id = auth.uid()
            ),
            'baselines', COALESCE((
                SELECT jsonb_agg(to_jsonb(sb.*) ORDER BY sb.mean_monthly DESC)
                FROM public.spending_baselines sb
                WHERE sb.user_id = auth.uid()
            ), '[]'::jsonb)
        )
        ELSE NULL
    END;
$$;

REVOKE ALL ON FUNCTION public.get_financial_personality() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_financial_personality() TO authenticated;

COMMENT ON FUNCTION public.get_financial_personality() IS
    'Pro-gated read of the caller''s financial personality + spending baselines. NULL for non-Pro. SECURITY DEFINER so it can join profiles for the entitlement check.';
