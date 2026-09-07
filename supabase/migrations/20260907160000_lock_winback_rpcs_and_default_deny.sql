-- 2026-09-07 re-audit follow-up.
--
-- 1. Two functions created on 2026-09-07 (winback) inherited authenticated
--    EXECUTE from the default ACL and neither checks the caller:
--      get_winback_cohort(p_now)   -> user_id, EMAIL, full_name, nickname of every
--                                     user inactive 30+ days, to any logged-in user.
--      submit_winback_feedback(p_user_id, ...) -> grants 30 days of Pro to any
--                                     caller-supplied user id.
--    Their only callers are the winback-monthly / winback-feedback edge functions
--    (service_role). Lock both.
--
-- 2. The default ACL set on 2026-09-06 still handed authenticated EXECUTE to every
--    new function, which is how (1) happened within a day. Flip it: new functions
--    are service_role-only. A client-callable RPC must say so in its migration:
--        grant execute on function public.my_rpc(args) to authenticated;
--    Forgetting that fails LOUDLY (42501 in the app). Forgetting a REVOKE under
--    the old default failed silently, as a leak. Loud is the right default.

begin;

revoke execute on function public.get_winback_cohort(timestamp with time zone) from public, anon, authenticated;
grant  execute on function public.get_winback_cohort(timestamp with time zone) to service_role;

revoke execute on function public.submit_winback_feedback(uuid, text, text) from public, anon, authenticated;
grant  execute on function public.submit_winback_feedback(uuid, text, text) to service_role;

alter default privileges for role postgres in schema public
  revoke execute on functions from authenticated;

commit;
