-- Access matrix 2026-10, part 4: anon-executable RLS helpers, two mutable search_paths, waitlist.
--
-- Workstream S2 (docs/security/access-matrix-2026-10.md). APPLIED to production 2026-10-10. Based on the LIVE state pulled
-- 2026-10-10 (security-definer-functions.tsv, policies.tsv, misc.md).
--
-- 1. Seventeen functions in public were executable with only the anon key. Five are the preview
--    functions handled in part 3. The other twelve:
--      RLS helper predicates   _split_bill_has_participant, _split_bill_is_creator,
--                              can_select_pis_payment, is_goal_member, is_family_chore_participant,
--                              is_summer_squad_member, has_summer_squad_row, is_challenge_member
--      misc                    lifecycle_messages_classify (trigger fn), student_email_key,
--                              student_min_graduation_year, waitlist_feature_count
--    Every caller was checked. All eight helpers are used only in policies granted TO authenticated
--    (challenge_*, goal_journals, goal_plans, pis_payments, split_bill_participants, split_bills,
--    summer_*, and the storage.objects proof/attachment policies), in SECURITY DEFINER functions
--    (which run as the owner), or by challenge_self_report. The exception is eight policies on
--    split_item_claims and split_line_items that were granted TO public and call the two split
--    helpers: they are retargeted to authenticated first, otherwise an anon request evaluating them
--    would fail with "permission denied for function" instead of seeing no rows. The helpers were
--    kept for anon by the 2026-09-06 lockdown ("RLS policy helpers"); the retarget removes the reason.
--    Trigger functions are not EXECUTE-checked when a trigger fires, and the two student functions
--    are only called from service-role code, so none of this changes behaviour for signed-in users.
-- 2. student_email_key and student_min_graduation_year are flagged by the security advisor for a
--    mutable search_path. Both use only pg_catalog functions, so search_path = '' is safe.
-- 3. waitlist: the "Allow public insert" policy (role anon, WITH CHECK true) let a request with no JWT
--    insert any (user_id, feature, email) row; with UNIQUE(user_id, feature) and the FK to profiles it
--    could squat a real user's slot. The table has 0 rows and the app only inserts as a signed-in user
--    (hooks/useWaitlist.ts, policy waitlist_insert_own). The policy goes, and anon loses every table
--    privilege on it. The deny-all "Block public reads" policy is left (harmless).
--
-- Apply by NAME with the Supabase MCP apply_migration after owner approval; never
-- `supabase db push`. Rollback: docs/security/rollback-access-matrix-2026-10.sql (part 4).

begin;

-- 1a. Retarget the policies that were TO public.
alter policy "split_item_claims_creator_delete" on public.split_item_claims to authenticated;
alter policy "split_item_claims_creator_insert" on public.split_item_claims to authenticated;
alter policy "split_item_claims_creator_update" on public.split_item_claims to authenticated;
alter policy "split_item_claims_member_select"  on public.split_item_claims to authenticated;
alter policy "split_line_items_creator_delete"  on public.split_line_items  to authenticated;
alter policy "split_line_items_creator_insert"  on public.split_line_items  to authenticated;
alter policy "split_line_items_creator_update"  on public.split_line_items  to authenticated;
alter policy "split_line_items_member_select"   on public.split_line_items  to authenticated;

-- 1b. anon (and PUBLIC) lose EXECUTE; authenticated and service_role keep it, as today.
revoke execute on function public._split_bill_has_participant(uuid) from public, anon;
revoke execute on function public._split_bill_is_creator(uuid) from public, anon;
revoke execute on function public.can_select_pis_payment(uuid) from public, anon;
revoke execute on function public.is_goal_member(uuid) from public, anon;
revoke execute on function public.is_family_chore_participant(uuid) from public, anon;
revoke execute on function public.is_summer_squad_member(uuid) from public, anon;
revoke execute on function public.has_summer_squad_row(uuid) from public, anon;
revoke execute on function public.is_challenge_member(uuid, uuid) from public, anon;
revoke execute on function public.lifecycle_messages_classify() from public, anon;
revoke execute on function public.student_email_key(text) from public, anon;
revoke execute on function public.student_min_graduation_year() from public, anon;
revoke execute on function public.waitlist_feature_count(text) from public, anon;

grant execute on function public._split_bill_has_participant(uuid) to authenticated, service_role;
grant execute on function public._split_bill_is_creator(uuid) to authenticated, service_role;
grant execute on function public.can_select_pis_payment(uuid) to authenticated, service_role;
grant execute on function public.is_goal_member(uuid) to authenticated, service_role;
grant execute on function public.is_family_chore_participant(uuid) to authenticated, service_role;
grant execute on function public.is_summer_squad_member(uuid) to authenticated, service_role;
grant execute on function public.has_summer_squad_row(uuid) to authenticated, service_role;
grant execute on function public.is_challenge_member(uuid, uuid) to authenticated, service_role;
grant execute on function public.waitlist_feature_count(text) to authenticated, service_role;

-- 2. Pin the two mutable search_paths.
alter function public.student_email_key(text) set search_path = '';
alter function public.student_min_graduation_year() set search_path = '';

-- 3. waitlist: no anonymous insert.
drop policy if exists "Allow public insert" on public.waitlist;
revoke all on table public.waitlist from anon;

commit;
