-- ============================================================================
-- Inactivity win-back push (re-engagement nudges)
-- ============================================================================
-- Adds the missing "last opened the app" signal and an inactivity dimension to
-- the existing server-driven lifecycle drip (see 2026-06-15 lifecycle work),
-- WITHOUT building a second cron/edge fn. The lifecycle-push fn reuses its dedupe
-- table, opt-outs, daytime gate and Expo sender; this migration only:
--   1. adds profiles.last_active_at + the mandatory column grant + a backfill,
--   2. widens get_lifecycle_cohort() to (optionally) also return dormant
--      ESTABLISHED users, plus a per-user days_inactive figure,
--   3. re-arms the win-back ladder per dormancy EPISODE (not once per lifetime)
--      by clearing a user's inactivity claims when they re-open the app.
--
-- SAFE BY DEFAULT: the new dormant cohort branch only activates when the caller
-- passes p_include_dormant => true (the edge fn passes its INACTIVITY_PUSH_ENABLED
-- env, default off). With the flag off, get_lifecycle_cohort() returns EXACTLY
-- the same rows as before — zero behaviour change to the live onboarding drip.
-- ============================================================================

-- ── 1. last_active_at + column grant + backfill ─────────────────────────────
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS last_active_at timestamptz;

-- profiles uses COLUMN-LEVEL update grants (a blanket table grant is NOT in
-- place), so a client write to a new column fails with "permission denied for
-- table profiles" unless the column is granted explicitly. The touchLastActive()
-- writer (lib/lastActive.ts) runs as `authenticated`.
GRANT UPDATE (last_active_at) ON public.profiles TO authenticated;

-- Seed from the best signal we have today so the cohort isn't blind on day one.
-- last_sign_in_at OVERSTATES dormancy (only moves on a real auth event, not every
-- foreground) — that's why the inactivity touches stay gated until the
-- touchLastActive() writer has been live a few days and real opens accumulate.
UPDATE public.profiles p
SET last_active_at = COALESCE(
        (SELECT u.last_sign_in_at FROM auth.users u WHERE u.id = p.id),
        p.created_at
    )
WHERE p.last_active_at IS NULL;

-- Supports the dormant-cohort range filter at scale (cheap; ~hundreds of rows today).
CREATE INDEX IF NOT EXISTS idx_profiles_last_active_at
    ON public.profiles (last_active_at);

-- ── 2. get_lifecycle_cohort: + days_inactive, + optional dormant branch ──────
-- Adding a RETURNS-TABLE column and a parameter both change the function's
-- signature, so CREATE OR REPLACE can't do it — drop then recreate. Atomic
-- inside this migration transaction, so the hourly cron never sees it missing.
DROP FUNCTION IF EXISTS public.get_lifecycle_cohort(timestamp with time zone);

CREATE FUNCTION public.get_lifecycle_cohort(
    p_now timestamp with time zone,
    p_include_dormant boolean DEFAULT false
)
RETURNS TABLE(
    user_id uuid,
    email text,
    language text,
    full_name text,
    nickname text,
    currency_symbol text,
    is_pro boolean,
    has_push boolean,
    activated boolean,
    account_age_hours double precision,
    days_inactive double precision
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT
        p.id AS user_id,
        CASE WHEN COALESCE(np.notify_lifecycle_email, true)
             THEN u.email::text
             ELSE NULL
        END AS email,
        p.language,
        p.full_name,
        p.nickname,
        p.currency_symbol,
        COALESCE(p.is_pro, false) AS is_pro,
        (
            COALESCE(np.notify_lifecycle, true)
            AND EXISTS (SELECT 1 FROM public.push_tokens pt WHERE pt.user_id = p.id)
        ) AS has_push,
        (
            COALESCE(p.atlas_messages_this_month, 0) > 0
            OR EXISTS (SELECT 1 FROM public.transactions tx WHERE tx.user_id = p.id)
        ) AS activated,
        EXTRACT(EPOCH FROM (p_now - p.created_at)) / 3600.0 AS account_age_hours,
        -- Days since the user last opened the app. NULL last_active_at (a brand
        -- new row before its first foreground write) is treated as "active at
        -- signup" so a fresh user never reads as dormant.
        EXTRACT(EPOCH FROM (p_now - COALESCE(p.last_active_at, p.created_at))) / 86400.0
            AS days_inactive
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    LEFT JOIN public.user_notification_prefs np ON np.user_id = p.id
    WHERE p.has_completed_onboarding = true
      AND (
            -- Onboarding drip cohort (UNCHANGED): first ~18 days since signup.
            p.created_at > p_now - interval '18 days'
            -- Dormant win-back cohort (NEW, gated): users who have gone quiet,
            -- bounded at 120 days so long-churned accounts aren't re-scanned
            -- forever. Account-age floor is enforced by the touch windows, not
            -- here, so a still-onboarding user is never double-served.
            OR (
                p_include_dormant
                AND COALESCE(p.last_active_at, p.created_at) < p_now - interval '2 days'
                AND COALESCE(p.last_active_at, p.created_at) > p_now - interval '120 days'
            )
          )
      AND (
            COALESCE(np.notify_lifecycle, true) = true
            OR (COALESCE(np.notify_lifecycle_email, true) = true AND u.email IS NOT NULL)
          );
$function$;

-- Lock down execution to match the original (postgres owner + service_role only;
-- the edge fn calls it with the service-role key). SECURITY DEFINER reads
-- auth.users + every profile, so it must NOT be PUBLIC/authenticated-callable.
REVOKE ALL ON FUNCTION public.get_lifecycle_cohort(timestamp with time zone, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_lifecycle_cohort(timestamp with time zone, boolean) TO service_role;

-- ── 3. Re-arm the ladder per dormancy episode ───────────────────────────────
-- lifecycle_messages dedupe is PERMANENT (UNIQUE(user_id, touch_key, channel),
-- no time component), which is right for one-shot onboarding touches but would
-- make the inactivity ladder fire only ONCE per lifetime. So when a user comes
-- back (last_active_at advances), wipe their spent inactivity rungs — the next
-- dormancy spell re-arms 2d -> 7d -> 21d. Onboarding touches (d0_*, d8_winback,
-- email_*) are deliberately left untouched.
CREATE OR REPLACE FUNCTION public.clear_inactivity_claims_on_active()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
    IF NEW.last_active_at IS DISTINCT FROM OLD.last_active_at THEN
        DELETE FROM public.lifecycle_messages
        WHERE user_id = NEW.id
          AND channel = 'push'
          AND touch_key LIKE 'inactive\_%';
    END IF;
    RETURN NULL; -- AFTER trigger: return value ignored
END;
$function$;

DROP TRIGGER IF EXISTS trg_clear_inactivity_claims ON public.profiles;
CREATE TRIGGER trg_clear_inactivity_claims
    AFTER UPDATE OF last_active_at ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.clear_inactivity_claims_on_active();
