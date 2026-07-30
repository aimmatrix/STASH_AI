-- Follow-up to 20260728160000_challenges.sql.
--
-- The migration's `revoke all ... from public` was a no-op for `anon`: this
-- project grants EXECUTE on new public-schema functions to anon/authenticated
-- directly (not inherited via PUBLIC), so revoking from PUBLIC never touched
-- anon's own grant. get_advisors flagged all five challenge functions as
-- anon-executable; confirmed live via has_function_privilege('anon', ...).
--
-- Same class of bug as env_supabase_anon_inherits_public_execute — revoke from
-- the actual role that holds the grant, not from PUBLIC.

revoke execute on function public.create_challenge(text, text, text, date, date, numeric, text, uuid) from anon;
revoke execute on function public.get_challenge_preview(text) from anon;
revoke execute on function public.join_challenge_by_code(text, uuid) from anon;
revoke execute on function public.challenge_self_report(uuid, date, boolean) from anon;
revoke execute on function public.is_challenge_member(uuid, uuid) from anon;

notify pgrst, 'reload schema';
