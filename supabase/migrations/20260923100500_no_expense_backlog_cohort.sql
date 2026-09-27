-- ============================================================================
-- No-expense backlog cohort (UK activation build, W10; STAGED — apply by name
-- through MCP apply_migration, never `supabase db push`)
-- ============================================================================
-- Accounts at least 18 days old (past the onboarding drip) that never logged a
-- real expense or a balance check-in (public.is_balance_checkin, 2026-09-28),
-- with a confirmed address that may receive marketing. Used ONLY
-- by scripts/lifecycle/no-expense-backlog.sql, which calls it inside the same
-- SQL statement that invokes adhoc-email's `no_expense_backlog` campaign, so
-- the ids are re-checked at send time by construction.
--
-- Needs 20260923100200 (profiles.is_internal, W8) and 20260923100450
-- (public.is_real_expense, public.is_balance_checkin) applied first; creating
-- it without them fails.
--
-- Nothing to roll back to (new function). ROLLBACK:
--   drop function if exists public.get_no_expense_backlog(timestamptz);
--
-- Read-only estimate 2026-09-23 with the same rule minus is_internal: 222
-- (175 of them completed onboarding). is_internal removes about 17, so expect
-- about 205 now, fewer as people log. Check after applying:
--   select count(*) from public.get_no_expense_backlog(now());
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_no_expense_backlog(p_now timestamptz)
RETURNS TABLE(user_id uuid)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT p.id AS user_id
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    LEFT JOIN public.user_notification_prefs np ON np.user_id = p.id
    WHERE NOT coalesce(u.is_anonymous, false)
      AND u.email IS NOT NULL
      AND u.email_confirmed_at IS NOT NULL
      AND NOT p.is_internal
      AND coalesce(np.notify_lifecycle_email, true)
      AND NOT EXISTS (
          SELECT 1 FROM public.email_suppressions s
          WHERE s.email = lower(u.email::text)
      )
      AND u.created_at <= p_now - interval '18 days'
      AND NOT EXISTS (
          SELECT 1 FROM public.transactions t
          WHERE t.user_id = p.id
            AND (public.is_real_expense(t.type, t.category, t.is_sample)
                 OR public.is_balance_checkin(t.merchant, t.is_sample))
      )
    ORDER BY p.id;
$function$;

REVOKE ALL ON FUNCTION public.get_no_expense_backlog(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_no_expense_backlog(timestamptz) TO service_role;
