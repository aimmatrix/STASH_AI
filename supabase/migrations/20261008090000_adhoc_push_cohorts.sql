-- ============================================================================
-- Cohorts for the one-off adhoc-push campaigns (8 Oct 2026). STAGED: apply by
-- name through MCP apply_migration, never `supabase db push`.
-- ============================================================================
-- get_push_no_log_cohort(now)            finished onboarding, never logged
-- get_push_stuck_onboarding_cohort(now)  never finished onboarding
--
-- Shared rules (the push twin of get_no_expense_backlog):
--   * not internal; has at least one push token
--   * has not opted out of lifecycle messages (user_notification_prefs.notify_lifecycle)
--   * has not denied notifications (profiles.notification_state)
--   * no lifecycle push in the last 72 hours, so this never stacks on the drip
-- no_log also needs: onboarding finished, account at least 2 days old, no real
-- expense and no balance check-in (public.is_real_expense / is_balance_checkin,
-- migration 20260923100450), and no daily reminder set (that user already gets
-- a nightly push, and a second "log something" push the same day is noise).
-- stuck_onboarding also needs: onboarding not finished, account at least 1 day
-- old, so nobody is pushed mid-flow.
--
-- Called only by the adhoc-push edge function, inside the same request that
-- sends, so the ids are re-checked at send time.
--
-- ROLLBACK (new functions, nothing else touched):
--   drop function if exists public.get_push_no_log_cohort(timestamptz);
--   drop function if exists public.get_push_stuck_onboarding_cohort(timestamptz);
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_push_no_log_cohort(p_now timestamptz)
RETURNS TABLE(user_id uuid)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT p.id AS user_id
    FROM public.profiles p
    LEFT JOIN public.user_notification_prefs np ON np.user_id = p.id
    WHERE NOT p.is_internal
      AND coalesce(p.has_completed_onboarding, false)
      AND p.created_at <= p_now - interval '2 days'
      AND p.logging_reminder_minutes IS NULL
      AND coalesce(p.notification_state, '') <> 'denied'
      AND coalesce(np.notify_lifecycle, true)
      AND EXISTS (SELECT 1 FROM public.push_tokens pt WHERE pt.user_id = p.id)
      AND NOT EXISTS (
          SELECT 1 FROM public.transactions t
          WHERE t.user_id = p.id
            AND (public.is_real_expense(t.type, t.category, t.is_sample)
                 OR public.is_balance_checkin(t.merchant, t.is_sample))
      )
      AND NOT EXISTS (
          SELECT 1 FROM public.lifecycle_messages lm
          WHERE lm.user_id = p.id
            AND lm.channel = 'push'
            AND lm.sent_at > p_now - interval '72 hours'
      )
    ORDER BY p.id;
$function$;

CREATE OR REPLACE FUNCTION public.get_push_stuck_onboarding_cohort(p_now timestamptz)
RETURNS TABLE(user_id uuid)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT p.id AS user_id
    FROM public.profiles p
    LEFT JOIN public.user_notification_prefs np ON np.user_id = p.id
    WHERE NOT p.is_internal
      AND NOT coalesce(p.has_completed_onboarding, false)
      AND p.created_at <= p_now - interval '1 day'
      AND coalesce(p.notification_state, '') <> 'denied'
      AND coalesce(np.notify_lifecycle, true)
      AND EXISTS (SELECT 1 FROM public.push_tokens pt WHERE pt.user_id = p.id)
      AND NOT EXISTS (
          SELECT 1 FROM public.lifecycle_messages lm
          WHERE lm.user_id = p.id
            AND lm.channel = 'push'
            AND lm.sent_at > p_now - interval '72 hours'
      )
    ORDER BY p.id;
$function$;

REVOKE ALL ON FUNCTION public.get_push_no_log_cohort(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_push_no_log_cohort(timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.get_push_stuck_onboarding_cohort(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_push_stuck_onboarding_cohort(timestamptz) TO service_role;
