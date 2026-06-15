-- ============================================================================
-- Migration: Lifecycle push/email infrastructure (growth plan §6)
-- ============================================================================
-- Server-driven D0–D14 onboarding + win-back drip, layered on the EXISTING
-- Expo-Push + pg_cron stack (no new vendor, no native rebuild). This migration
-- is purely additive and SECRET-FREE — the cron schedule (which carries the
-- shared cron secret) is applied out-of-band at deploy time so no secret lands
-- in git. The `lifecycle-push` edge function and its cron are deployed
-- separately, coupled with the client that routes the taps.
--
-- Pieces:
--   1. Per-channel opt-out columns on user_notification_prefs (default ON;
--      transactional onboarding — but honoured by the cohort function).
--   2. lifecycle_messages — the send-dedupe / claim log (service-role only).
--   3. get_lifecycle_cohort(p_now) — computes the cohort + per-user facts the
--      edge function targets on (age, activation, locale, email, push presence),
--      with opt-outs folded into has_push / email so the edge function respects
--      them automatically.
-- ============================================================================

-- 1. Opt-out preferences ------------------------------------------------------
-- user_notification_prefs is a per-user, row-RLS table (NOT the column-grant
-- `profiles` table), so these are safely user-writable preferences.
ALTER TABLE public.user_notification_prefs
    ADD COLUMN IF NOT EXISTS notify_lifecycle       boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_lifecycle_email boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.user_notification_prefs.notify_lifecycle IS
    'Lifecycle PUSH drip opt-in (growth plan §6). Default true (onboarding).';
COMMENT ON COLUMN public.user_notification_prefs.notify_lifecycle_email IS
    'Lifecycle EMAIL drip opt-in. Flipped false by the lifecycle-unsubscribe fn.';

-- 2. Send-dedupe / claim log --------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lifecycle_messages (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    touch_key  text NOT NULL,
    channel    text NOT NULL CHECK (channel IN ('push', 'email')),
    sent_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, touch_key, channel)
);

CREATE INDEX IF NOT EXISTS idx_lifecycle_messages_user
    ON public.lifecycle_messages (user_id);

-- Service-role only: the edge function (service key) bypasses RLS; no client
-- ever needs to read or write this table. Enable RLS with NO policies so the
-- anon/authenticated roles are denied by default.
ALTER TABLE public.lifecycle_messages ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.lifecycle_messages IS
    'Per-(user,touch,channel) send log for the lifecycle drip. Unique constraint = the claim/dedupe key. Service-role only.';

-- 3. Cohort function ----------------------------------------------------------
-- SECURITY DEFINER so it can read auth.users (email). Locked search_path +
-- fully schema-qualified identifiers (advisor requirement). Execute restricted
-- to service_role.
CREATE OR REPLACE FUNCTION public.get_lifecycle_cohort(p_now timestamptz)
RETURNS TABLE (
    user_id            uuid,
    email              text,
    language           text,
    full_name          text,
    nickname           text,
    currency_symbol    text,
    is_pro             boolean,
    has_push           boolean,
    activated          boolean,
    account_age_hours  double precision
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        p.id AS user_id,
        -- Email only when not unsubscribed from the email drip.
        CASE WHEN COALESCE(np.notify_lifecycle_email, true)
             THEN u.email::text
             ELSE NULL
        END AS email,
        p.language,
        p.full_name,
        p.nickname,
        p.currency_symbol,
        COALESCE(p.is_pro, false) AS is_pro,
        -- Push only when a token exists AND not unsubscribed from the push drip.
        (
            COALESCE(np.notify_lifecycle, true)
            AND EXISTS (SELECT 1 FROM public.push_tokens pt WHERE pt.user_id = p.id)
        ) AS has_push,
        -- Activation = reached a genuine value moment server-side: sent an Atlas
        -- message this (their first) month OR logged any transaction.
        (
            COALESCE(p.atlas_messages_this_month, 0) > 0
            OR EXISTS (SELECT 1 FROM public.transactions tx WHERE tx.user_id = p.id)
        ) AS activated,
        EXTRACT(EPOCH FROM (p_now - p.created_at)) / 3600.0 AS account_age_hours
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    LEFT JOIN public.user_notification_prefs np ON np.user_id = p.id
    WHERE p.has_completed_onboarding = true
      AND p.created_at > p_now - interval '18 days'   -- covers the longest (D14 email) window
      AND (
            -- something is sendable on at least one channel
            COALESCE(np.notify_lifecycle, true) = true
            OR (COALESCE(np.notify_lifecycle_email, true) = true AND u.email IS NOT NULL)
          );
$$;

REVOKE ALL ON FUNCTION public.get_lifecycle_cohort(timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_lifecycle_cohort(timestamptz) TO service_role;

COMMENT ON FUNCTION public.get_lifecycle_cohort(timestamptz) IS
    'Lifecycle drip cohort + per-user targeting facts (growth plan §6). Opt-outs folded into has_push/email. Service-role only.';
