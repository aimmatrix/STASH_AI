-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260722062817; name points_lockdown_trigger_fn_execute; statements array length 1, joined with newlines

-- Trigger-only functions must never be directly callable via PostgREST RPC —
-- calling them outside trigger context is meaningless (NEW/OLD unbound) but
-- there's no reason to leave the surface open. Advisor: "Public/Signed-In
-- Users Can Execute SECURITY DEFINER Function" on all four.
revoke all on function public.points_on_transaction_insert() from public, anon, authenticated;
revoke all on function public.points_on_goal_progress() from public, anon, authenticated;
revoke all on function public.points_on_money_form_update() from public, anon, authenticated;
revoke all on function public.points_on_referral_granted() from public, anon, authenticated;

-- Client RPCs are meant for `authenticated` only; anon gains nothing (they
-- check auth.uid() internally) but shouldn't be listed as callable at all.
revoke all on function public.points_daily_checkin() from anon;
revoke all on function public.points_first_statement_import() from anon;
revoke all on function public.points_redeem(text) from anon;
