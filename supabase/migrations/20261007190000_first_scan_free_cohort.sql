-- ============================================================================
-- First-scan-free email cohort (adhoc-email campaign `first_scan_free`)
-- ============================================================================
-- Who: accounts that have not logged a real expense, still have their one
-- lifetime free screenshot scan, and are old enough that the new-user drip has
-- already had its go. Modelled on get_no_expense_backlog (20260923100500), and
-- uses the same "has logged" predicate (is_real_expense / is_balance_checkin),
-- so the two campaigns agree on who has not logged.
--
-- Excluded: anonymous or unconfirmed accounts, is_internal, anyone who opted
-- out of lifecycle email or is suppressed, anyone paying or holding Pro right
-- now (stash_pro payers, open-ended comped, or a Pro period still running),
-- and anyone whose free scan is already spent: scan_free_lifetime in
-- free_action_usage at or over free_scan_cap(). The app hides its own "first
-- scans are free" note for those users, so the email must not promise it.
--
-- p_min_age_days is a parameter, not a constant: the lifecycle drip covers
-- days 3, 7 and 14, and the backlog campaign takes accounts from day 18.
--
-- Rollback (only if this function must be removed; the campaign then 400s):
--   drop function if exists public.first_scan_free_cohort(timestamptz, integer);
CREATE OR REPLACE FUNCTION public.first_scan_free_cohort(p_now timestamptz, p_min_age_days integer DEFAULT 3)
RETURNS TABLE(user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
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
      AND u.created_at <= p_now - make_interval(days => greatest(p_min_age_days, 0))
      AND NOT EXISTS (
          SELECT 1 FROM public.transactions t
          WHERE t.user_id = p.id
            AND (public.is_real_expense(t.type, t.category, t.is_sample)
                 OR public.is_balance_checkin(t.merchant, t.is_sample))
      )
      AND NOT EXISTS (
          SELECT 1 FROM public.recurring_payments rp
          WHERE rp.user_id = p.id AND rp.source = 'stash_pro'
      )
      AND NOT (
          coalesce(p.is_pro, false)
          AND (p.subscription_current_period_end IS NULL OR p.subscription_current_period_end > p_now)
      )
      AND coalesce((
          SELECT fau.used FROM public.free_action_usage fau
          WHERE fau.user_id = p.id AND fau.action = 'scan_free_lifetime'
      ), 0) < public.free_scan_cap()
    ORDER BY p.id;
$function$;

REVOKE ALL ON FUNCTION public.first_scan_free_cohort(timestamptz, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.first_scan_free_cohort(timestamptz, integer) TO service_role;
