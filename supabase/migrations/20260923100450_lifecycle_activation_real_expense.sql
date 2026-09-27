-- ============================================================================
-- Lifecycle cohort: real-expense activation, has_expense, confirmed email only
-- (UK activation build, W10; STAGED — apply by name through MCP apply_migration,
-- never `supabase db push`)
-- ============================================================================
-- 1. public.is_real_expense(type, category, is_sample): the ONE definition of a
--    real expense (BUILD_SPEC §1). The cohort below, the no-expense backlog RPC
--    (20260923100500) and the week-1 metric all use it. Onboarding's
--    'Initial Setup' row, balance 'Adjustment' / 'Manual Stash' rows, 'Goal'
--    moves and sample data never count.
--    public.is_balance_checkin(merchant, is_sample): the daily balance check-in
--    (lib/balanceCheckIn.ts writes merchant 'Balance check-in', category
--    'Adjustment', type 'transfer'). Added 2026-09-28 (retention plan S2/M2):
--    the check-in is the daily habit now, and people who fix their balance
--    retain like people who type purchases, so wherever the cohort asks "has
--    this person logged?" a check-in counts next to a real expense.
-- 2. public.get_lifecycle_cohort(timestamptz, boolean) is rebuilt from the LIVE
--    body (pulled read-only 2026-09-23, below) with three changes:
--      • has_expense boolean. lifecycleTouches.ts reads it for the
--        no_expense / has_expense requirements (d1_log, email_d3_no_log, ...).
--        True for a real expense OR a balance check-in (see 1).
--      • has_daily_reminder boolean, the LAST column (added 2026-09-28,
--        retention plan D4): profiles.logging_reminder_minutes is set, i.e.
--        the app scheduled a daily reminder. The inactive_2d / inactive_7d
--        pushes skip these users so nobody gets two pushes in a day.
--      • activated = has_expense (so a check-in counts too) OR the user has
--        sent Atlas a message. Before,
--        ANY transaction counted (onboarding writes an 'Initial Setup' row, so
--        almost everyone was "activated" on day 0), as did
--        atlas_messages_this_month, which resets monthly.
--      • email is only returned for a CONFIRMED, non-suppressed address, and
--        the email-only cohort disjunct requires a confirmed address too.
--      • internal accounts (profiles.is_internal, migration 20260923100200:
--        owner, QA, demo) are left out, as that column's comment promises, so
--        they get no lifecycle push or email and never land in
--        lifecycle_messages (the message-effect metric reads it).
--      • has_push is false when profiles.notification_state = 'denied'
--        (migration 20260923100100): the sign-up reminder step registers a
--        token under quiet permission, before the student answers the full
--        ask, and a "Don't Allow" leaves that token behind. A push to it is
--        never shown but would be recorded as sent.
--    Signature, DEFAULT, LANGUAGE sql, STABLE SECURITY DEFINER and
--    SET search_path TO '' are unchanged. RETURNS TABLE changes, so this is a
--    DROP + CREATE (CREATE OR REPLACE cannot change a return type); nothing
--    depends on the function (checked: no views, no SQL-body references, no
--    cron job calls it directly; lifecycle-push calls it over RPC).
--
-- ORDER (BUILD_SPEC §7): apply 20260923100100, 20260923100200 and
-- 20260923100400, and deploy the NEW lifecycle-push, first (the body reads
-- profiles.notification_state and profiles.is_internal, so the CREATE fails
-- without 100100 and 100200). Under the OLD lifecycle-push this stricter
-- `activated` would start firing d2_no_aha and email_d1_setup at almost every
-- new user. This file was numbered 20260923100300 until the cross-review; it
-- now sorts after 100400 so an apply-in-version-order pass at least gets the
-- two migrations the right way round. Nothing orders the deploy for you:
-- never apply this in a bulk pass before the new lifecycle-push is live.
--
-- Read-only sanity check (2026-09-23, 18-day onboarded cohort): 8 users;
-- has_expense 1; old activated 7; new activated 1.
-- After applying:
--   select count(*) filter (where has_expense), count(*)
--   from public.get_lifecycle_cohort(now(), false);
--
-- ─── ROLLBACK: the live definition this replaces (pg_get_functiondef) ──────
-- DROP FUNCTION IF EXISTS public.get_lifecycle_cohort(timestamp with time zone, boolean);
-- CREATE OR REPLACE FUNCTION public.get_lifecycle_cohort(p_now timestamp with time zone, p_include_dormant boolean DEFAULT false)
--  RETURNS TABLE(user_id uuid, email text, language text, full_name text, nickname text, currency_symbol text, is_pro boolean, has_push boolean, activated boolean, account_age_hours double precision, days_inactive double precision)
--  LANGUAGE sql
--  STABLE SECURITY DEFINER
--  SET search_path TO ''
-- AS $function$
--     SELECT
--         p.id AS user_id,
--         CASE WHEN COALESCE(np.notify_lifecycle_email, true)
--              THEN u.email::text
--              ELSE NULL
--         END AS email,
--         p.language,
--         p.full_name,
--         p.nickname,
--         p.currency_symbol,
--         COALESCE(p.is_pro, false) AS is_pro,
--         (
--             COALESCE(np.notify_lifecycle, true)
--             AND EXISTS (SELECT 1 FROM public.push_tokens pt WHERE pt.user_id = p.id)
--         ) AS has_push,
--         (
--             COALESCE(p.atlas_messages_this_month, 0) > 0
--             OR EXISTS (SELECT 1 FROM public.transactions tx WHERE tx.user_id = p.id)
--         ) AS activated,
--         EXTRACT(EPOCH FROM (p_now - p.created_at)) / 3600.0 AS account_age_hours,
--         -- Dormancy ladder only: real last_active_at required. NULL → 0 (not dormant).
--         CASE
--             WHEN p.last_active_at IS NOT NULL
--             THEN EXTRACT(EPOCH FROM (p_now - p.last_active_at)) / 86400.0
--             ELSE 0
--         END AS days_inactive
--     FROM public.profiles p
--     JOIN auth.users u ON u.id = p.id
--     LEFT JOIN public.user_notification_prefs np ON np.user_id = p.id
--     WHERE p.has_completed_onboarding = true
--       AND (
--             -- Onboarding drip cohort (UNCHANGED): first ~18 days since signup.
--             p.created_at > p_now - interval '18 days'
--             -- Dormant win-back cohort: must have a real last_active_at signal.
--             OR (
--                 p_include_dormant
--                 AND p.last_active_at IS NOT NULL
--                 AND p.last_active_at < p_now - interval '2 days'
--                 AND p.last_active_at > p_now - interval '120 days'
--             )
--           )
--       AND (
--             COALESCE(np.notify_lifecycle, true) = true
--             OR (COALESCE(np.notify_lifecycle_email, true) = true AND u.email IS NOT NULL)
--           );
-- $function$;
-- REVOKE ALL ON FUNCTION public.get_lifecycle_cohort(timestamp with time zone, boolean) FROM PUBLIC, anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.get_lifecycle_cohort(timestamp with time zone, boolean) TO service_role;
-- (is_real_expense and is_balance_checkin can stay: nothing else breaks if they
-- outlive a rollback.)
-- ============================================================================

BEGIN;

-- ─── 1. The one definition of a real expense ────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_real_expense(p_type text, p_category text, p_is_sample boolean)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT p_type = 'expense'
       AND coalesce(p_category, '') NOT IN ('Initial Setup', 'Adjustment', 'Manual Stash', 'Goal')
       AND NOT coalesce(p_is_sample, false)
$$;

REVOKE ALL ON FUNCTION public.is_real_expense(text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_real_expense(text, text, boolean) TO authenticated, service_role;

-- The daily balance check-in row (lib/balanceCheckIn.ts CHECK_IN_MERCHANT).
CREATE OR REPLACE FUNCTION public.is_balance_checkin(p_merchant text, p_is_sample boolean)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT coalesce(p_merchant, '') = 'Balance check-in'
       AND NOT coalesce(p_is_sample, false)
$$;

REVOKE ALL ON FUNCTION public.is_balance_checkin(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_balance_checkin(text, boolean) TO authenticated, service_role;

-- ─── 2. The lifecycle cohort, rebuilt from the live body ────────────────────
DROP FUNCTION public.get_lifecycle_cohort(timestamp with time zone, boolean);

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
    days_inactive double precision,
    has_expense boolean,
    has_daily_reminder boolean
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT
        p.id AS user_id,
        -- Only a confirmed, non-suppressed address the user has not opted out
        -- of lifecycle email for. NULL means "no email touch for this user".
        CASE WHEN COALESCE(np.notify_lifecycle_email, true)
                  AND u.email_confirmed_at IS NOT NULL
                  AND NOT EXISTS (
                      SELECT 1 FROM public.email_suppressions s
                      WHERE s.email = lower(u.email::text)
                  )
             THEN u.email::text
        END AS email,
        p.language,
        p.full_name,
        p.nickname,
        p.currency_symbol,
        COALESCE(p.is_pro, false) AS is_pro,
        -- A device that said "Don't Allow" keeps its push token (it was
        -- registered under quiet permission, before the choice), but a push
        -- to it never displays: not a push user (profiles.notification_state,
        -- 20260923100100; NULL = not reported yet, so still counted).
        (
            COALESCE(np.notify_lifecycle, true)
            AND COALESCE(p.notification_state, 'full') <> 'denied'
            AND EXISTS (SELECT 1 FROM public.push_tokens pt WHERE pt.user_id = p.id)
        ) AS has_push,
        -- Activated = logged a real expense or checked in, or asked Atlas something.
        (
            EXISTS (
                SELECT 1 FROM public.transactions tx
                WHERE tx.user_id = p.id
                  AND (public.is_real_expense(tx.type, tx.category, tx.is_sample)
                       OR public.is_balance_checkin(tx.merchant, tx.is_sample))
            )
            OR EXISTS (
                SELECT 1
                FROM public.chat_history ch
                JOIN public.conversations c ON c.id = ch.conversation_id
                WHERE ch.user_id = p.id
                  AND ch.role = 'user'
                  AND c.persona = 'atlas'
            )
        ) AS activated,
        EXTRACT(EPOCH FROM (p_now - p.created_at)) / 3600.0 AS account_age_hours,
        -- Dormancy ladder only: real last_active_at required. NULL → 0 (not dormant).
        CASE
            WHEN p.last_active_at IS NOT NULL
            THEN EXTRACT(EPOCH FROM (p_now - p.last_active_at)) / 86400.0
            ELSE 0
        END AS days_inactive,
        EXISTS (
            SELECT 1 FROM public.transactions tx
            WHERE tx.user_id = p.id
              AND (public.is_real_expense(tx.type, tx.category, tx.is_sample)
                   OR public.is_balance_checkin(tx.merchant, tx.is_sample))
        ) AS has_expense,
        p.logging_reminder_minutes IS NOT NULL AS has_daily_reminder
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    LEFT JOIN public.user_notification_prefs np ON np.user_id = p.id
    WHERE p.has_completed_onboarding = true
      AND NOT p.is_internal
      AND (
            -- Onboarding drip cohort (UNCHANGED): first ~18 days since signup.
            p.created_at > p_now - interval '18 days'
            -- Dormant win-back cohort: must have a real last_active_at signal.
            OR (
                p_include_dormant
                AND p.last_active_at IS NOT NULL
                AND p.last_active_at < p_now - interval '2 days'
                AND p.last_active_at > p_now - interval '120 days'
            )
          )
      AND (
            COALESCE(np.notify_lifecycle, true) = true
            OR (
                COALESCE(np.notify_lifecycle_email, true) = true
                AND u.email IS NOT NULL
                AND u.email_confirmed_at IS NOT NULL
            )
          );
$function$;

REVOKE ALL ON FUNCTION public.get_lifecycle_cohort(timestamp with time zone, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_lifecycle_cohort(timestamp with time zone, boolean) TO service_role;

COMMIT;
