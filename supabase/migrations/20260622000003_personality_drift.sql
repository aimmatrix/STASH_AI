-- ============================================================================
-- Migration: Habit-drift alerts (Phase 2) — "your spending habits changed"
-- ============================================================================
-- Builds on Phase 1 (financial_personality + spending_baselines). The
-- personality-engine edge fn now ALSO diffs the current calendar month against
-- each stored baseline and records material divergences here. A nightly push +
-- an in-app surface tell the user about it.
--
--   - personality_drift_events : one row per (user, category, month) drift.
--     Server-written. Status moves new -> notified (push sent) -> seen/dismissed
--     (user engaged). The new->notified transition IS the push dedupe.
--   - notify_personality_drift  : per-user opt-out (default on).
--   - get_personality_drift()   : Pro-gated read of the user's active drifts.
--   - set_drift_event_status()  : user marks a drift seen/dismissed.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.personality_drift_events (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    category          text        NOT NULL,
    period_key        text        NOT NULL,                 -- e.g. '2026-06'
    direction         text        NOT NULL,                 -- 'up' | 'down'
    severity          text        NOT NULL DEFAULT 'info',  -- 'info' | 'watch' | 'high'
    baseline_monthly  numeric     NOT NULL DEFAULT 0,
    projected_monthly numeric     NOT NULL DEFAULT 0,
    current_to_date   numeric     NOT NULL DEFAULT 0,
    pct_change        numeric     NOT NULL DEFAULT 0,
    message           text,
    status            text        NOT NULL DEFAULT 'new',   -- 'new' | 'notified' | 'seen' | 'dismissed'
    notified_at       timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, category, period_key)
);

CREATE INDEX IF NOT EXISTS idx_personality_drift_user_period
    ON public.personality_drift_events (user_id, period_key);

COMMENT ON TABLE public.personality_drift_events IS
    'Per-(user, category, month) habit-drift detections (Phase 2). Server-written by personality-engine. Status new->notified->seen/dismissed; the new->notified step dedupes the push.';

ALTER TABLE public.personality_drift_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "personality_drift_events_select_own" ON public.personality_drift_events;
CREATE POLICY "personality_drift_events_select_own"
    ON public.personality_drift_events
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- ─── Per-user opt-out (table-level grants already cover authenticated; no
--     column GRANT needed, unlike public.profiles) ───────────────────────────
ALTER TABLE public.user_notification_prefs
    ADD COLUMN IF NOT EXISTS notify_personality_drift boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.user_notification_prefs.notify_personality_drift IS
    'When false, suppress the proactive "your spending habits changed" push. Default true.';

-- ─── Pro-gated read of the caller's ACTIVE drifts for the current period ──────
CREATE OR REPLACE FUNCTION public.get_personality_drift()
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
        THEN COALESCE((
            SELECT jsonb_agg(to_jsonb(d.*) ORDER BY
                CASE d.severity WHEN 'high' THEN 3 WHEN 'watch' THEN 2 ELSE 1 END DESC,
                abs(d.pct_change) DESC)
            FROM public.personality_drift_events d
            WHERE d.user_id = auth.uid()
              AND d.status <> 'dismissed'
              AND d.created_at > now() - interval '45 days'
        ), '[]'::jsonb)
        ELSE NULL
    END;
$$;

REVOKE ALL ON FUNCTION public.get_personality_drift() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_personality_drift() TO authenticated;

COMMENT ON FUNCTION public.get_personality_drift() IS
    'Pro-gated read of the caller''s active (non-dismissed, recent) habit-drift events. NULL for non-Pro.';

-- ─── User marks a drift seen / dismissed (own rows only) ──────────────────────
CREATE OR REPLACE FUNCTION public.set_drift_event_status(p_event_id uuid, p_status text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_updated integer;
BEGIN
    IF p_status NOT IN ('seen', 'dismissed') THEN
        RAISE EXCEPTION 'invalid status %, expected seen|dismissed', p_status;
    END IF;
    UPDATE public.personality_drift_events
       SET status = p_status, updated_at = now()
     WHERE id = p_event_id
       AND user_id = auth.uid();
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    RETURN v_updated > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.set_drift_event_status(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_drift_event_status(uuid, text) TO authenticated;

COMMENT ON FUNCTION public.set_drift_event_status(uuid, text) IS
    'Let the owning user mark one of their drift events seen|dismissed. Scoped to auth.uid().';
