-- Post-apply hardening for the points system (2026-07-22, applied same day).
--
-- Two follow-up fixes made directly against the live DB after
-- 20260722100000_points_rewards_system.sql was applied, now backfilled here
-- as the source of record:
--
-- 1. The trigger-only functions (points_on_transaction_insert,
--    points_on_goal_progress, points_on_money_form_update,
--    points_on_referral_granted) were reachable via PostgREST RPC by any
--    role — Supabase advisor flagged this. They must only ever run as
--    triggers.
-- 2. The three client RPCs (points_daily_checkin, points_first_statement_import,
--    points_redeem) were still executable by `anon` after a `revoke ... from
--    anon` — because anon never had a DIRECT grant, it inherits EXECUTE via
--    the implicit PUBLIC grant every CREATE FUNCTION applies. Revoking "from
--    anon" was therefore a no-op (confirmed live via has_function_privilege).
--    The fix is revoking from PUBLIC itself; the explicit
--    `grant ... to authenticated` from the original migration is a separate
--    direct grant that survives this and keeps the client RPCs working.

revoke all on function public.points_on_transaction_insert() from public, anon, authenticated;
revoke all on function public.points_on_goal_progress() from public, anon, authenticated;
revoke all on function public.points_on_money_form_update() from public, anon, authenticated;
revoke all on function public.points_on_referral_granted() from public, anon, authenticated;

revoke execute on function public.points_daily_checkin() from public;
revoke execute on function public.points_first_statement_import() from public;
revoke execute on function public.points_redeem(text) from public;
