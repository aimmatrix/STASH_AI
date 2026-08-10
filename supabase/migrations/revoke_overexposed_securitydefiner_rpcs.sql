-- Lock down three SECURITY DEFINER RPCs that were reachable directly via
-- /rest/v1/rpc with the shipped anon/authenticated key. Each takes a caller-
-- supplied user_id and performs a side effect WITHOUT checking it against
-- auth.uid(), and being SECURITY DEFINER they bypass RLS. Their only legitimate
-- callers are server-side (service-role edge functions / cron), so client roles
-- have no business invoking them.
--
--   apply_pot_stash(p_user_id,...)     -> moves wallet money into a pot + writes
--                                         a transaction row for an arbitrary user.
--                                         Real caller: payday-autosave (service role).
--   consume_complaint_draft(p_user_id) -> burns a user's one free complaint draft.
--                                         Real caller: gemini-proxy (verified JWT).
--   increment_atlas_count(user_id)     -> bumps any user's monthly Atlas counter.
--                                         Dead code; live quota uses consume_atlas_message.
--
-- Revoking from PUBLIC too, because anon/authenticated inherit the PUBLIC grant
-- (a plain "revoke from anon" is a no-op otherwise — see the audit notes).
-- service_role keeps EXECUTE, so the real callers are unaffected.

revoke execute on function public.apply_pot_stash(uuid, uuid, numeric, text) from public, anon, authenticated;
revoke execute on function public.consume_complaint_draft(uuid) from public, anon, authenticated;
revoke execute on function public.increment_atlas_count(uuid) from public, anon, authenticated;
