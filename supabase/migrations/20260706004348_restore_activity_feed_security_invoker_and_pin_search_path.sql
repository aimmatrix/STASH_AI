-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260706004348; name restore_activity_feed_security_invoker_and_pin_search_path; statements array length 1, joined with newlines

-- 20260617000000_add_id_to_user_activity_feed.sql used CREATE OR REPLACE VIEW,
-- which reset the security_invoker option set by 20260307020000_fix_rls_gaps_2.sql.
-- Without it the view runs as owner (postgres) and bypasses RLS on
-- transactions/pots/goals — any authenticated user could read all users' rows.
ALTER VIEW public.user_activity_feed SET (security_invoker = true);

-- Views are read-only surfaces; anon has no business here at all.
REVOKE ALL ON public.user_activity_feed FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_activity_feed FROM authenticated;

-- Pin search_path on advisor-flagged functions (mutable search_path).
-- 'public, pg_temp' keeps unqualified refs to public tables working while
-- preventing temp-schema shadowing.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'set_updated_at_timestamp',
        'generate_split_bill_invite_code',
        'set_pis_payments_updated_at',
        'increment_atlas_count',
        'trg_goals_maintain_completed_at',
        'set_goal_journals_updated_at',
        'touch_auto_save_rules_updated_at',
        'guard_profile_entitlement_columns',
        'enforce_pro_for_shared_goal',
        'touch_complaints_updated_at'
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', r.sig);
  END LOOP;
END $$;
