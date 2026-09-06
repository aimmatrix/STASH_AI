-- Security lock-down 2026-09-06 (live-DB audit).
--
-- Principle: the anon key is on every phone and in every network log. Anything
-- reachable with it must be a deliberate public surface. Everything else is
-- authenticated-only (RLS + auth.uid() guards) or service_role-only.
--
-- 1. Cron / edge-only RPCs were callable by anon via PostgREST. get_lifecycle_cohort
--    returned user_id + EMAIL + full_name for every recently-onboarded user.
-- 2. Every SECURITY DEFINER function was anon-executable (Supabase default ACL).
--    Anon keeps only the pre-login invite/preview surface + RLS policy helpers.
-- 3. Default privileges: new functions/tables are no longer auto-granted to anon.
-- 4. profiles: columns the client must never write (id, created_at, stripe ids,
--    bank_connected*) revoked from authenticated; every anon column grant removed;
--    row DELETE removed (deletion goes through delete_user_account / delete-user).
-- 5. anon loses INSERT/UPDATE/DELETE/TRUNCATE on all tables (waitlist INSERT kept
--    for its explicit policy); TRUNCATE (bypasses RLS) revoked from authenticated.
-- 6. Storage buckets get the same size/MIME caps the client already enforces.
-- 7. lookup_user_by_username (unused, leaked full_name to anon) dropped.
-- 8. search_path pinned on the two linter-flagged functions.
--
-- Rollback: docs/security/ROLLBACK_20260906_lockdown.sql

begin;

-- ---------------------------------------------------------------------------
-- 1. service_role-only RPCs (called by pg_cron as postgres, or by edge fns
--    through the service client). Never from a client.
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'get_lifecycle_cohort(timestamp with time zone, boolean)',
    'solon_run_reactive_velocity_scan_sql()',
    'sweep_completed_goals()',
    'chat_notification_trailing_summary()',
    'has_active_solon_grant(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Dead + leaky: no client or edge caller (grep 2026-09-06), returned
--    id/username/full_name to anon.
-- ---------------------------------------------------------------------------
drop function if exists public.lookup_user_by_username(text);

-- ---------------------------------------------------------------------------
-- 2. Revoke anon EXECUTE on every postgres-owned function in public, except the
--    deliberate pre-login surface and the boolean RLS-policy helpers (which take
--    auth.uid() and leak nothing). authenticated + service_role are granted
--    explicitly so removing PUBLIC never drops them.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  anon_allow constant text[] := array[
    -- pre-login invite / preview / referral surface (client calls these
    -- before a session exists)
    'get_split_bill_preview', 'get_split_bill_open_slots', 'get_split_bill_items',
    'get_goal_preview_by_code', 'waitlist_feature_count', 'get_user_id_by_referral_code',
    -- RLS policy helpers (boolean, keyed on auth.uid())
    '_split_bill_is_creator', '_split_bill_has_participant', 'is_goal_member',
    'is_challenge_member', 'is_family_chore_participant', 'can_select_pis_payment',
    'is_summer_squad_member', 'has_summer_squad_row'
  ];
  svc_only constant text[] := array[
    'get_lifecycle_cohort', 'solon_run_reactive_velocity_scan_sql', 'sweep_completed_goals',
    'chat_notification_trailing_summary', 'has_active_solon_grant'
  ];
begin
  for r in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proowner = 'postgres'::regrole
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    if r.proname = any(svc_only) then
      continue; -- handled above
    end if;
    execute format('revoke execute on function %s from public', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
    if r.proname = any(anon_allow) then
      execute format('grant execute on function %s to anon', r.sig);
    else
      execute format('revoke execute on function %s from anon', r.sig);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Default privileges for future objects created by postgres (migrations).
--    New functions: authenticated + service_role only. New tables: anon SELECT
--    only (RLS-gated); nobody but service_role gets TRUNCATE/REFERENCES/TRIGGER.
-- ---------------------------------------------------------------------------
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon;
alter default privileges for role postgres in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from authenticated;

-- ---------------------------------------------------------------------------
-- 5. Existing tables: anon becomes read-only (RLS still gates every read);
--    waitlist keeps INSERT for its explicit "Allow public insert" policy.
--    TRUNCATE is not subject to RLS -> nobody client-side may hold it.
-- ---------------------------------------------------------------------------
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
grant insert on public.waitlist to anon;

-- ---------------------------------------------------------------------------
-- 4. profiles: server-owned columns are read-only for the client.
-- ---------------------------------------------------------------------------
do $$
declare r record;
begin
  -- every anon column-level UPDATE grant goes (anon can never satisfy the
  -- auth.uid() = id policy anyway; these were pure attack surface)
  for r in
    select distinct column_name
    from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'profiles'
      and grantee = 'anon' and privilege_type = 'UPDATE'
  loop
    execute format('revoke update (%I) on public.profiles from anon', r.column_name);
  end loop;
end $$;

revoke update (id, created_at, stripe_subscription_id, stripe_fc_account_id,
               bank_connected, bank_connected_at)
  on public.profiles from authenticated, anon;
revoke delete on public.profiles from authenticated, anon;

-- ---------------------------------------------------------------------------
-- 6. Storage: mirror the client caps (lib/chatAttachments 10MB, journal 15MB,
--    choreProofs 10MB, split proofs / summer proofs images). Non-image,
--    non-PDF chat/journal files upload as application/octet-stream, so that
--    type stays allowed (served as a download, never rendered).
-- ---------------------------------------------------------------------------
update storage.buckets set
  file_size_limit = 10 * 1024 * 1024,
  allowed_mime_types = array['image/jpeg','image/jpg','image/png','image/webp','image/heic','image/heif','image/gif','application/pdf','application/octet-stream']
where id = 'goal-chat-attachments';
update storage.buckets set
  file_size_limit = 15 * 1024 * 1024,
  allowed_mime_types = array['image/jpeg','image/jpg','image/png','image/webp','image/heic','image/heif','image/gif','application/pdf','application/octet-stream']
where id = 'goal-journal-attachments';
update storage.buckets set
  file_size_limit = 10 * 1024 * 1024,
  allowed_mime_types = array['image/jpeg','image/jpg','image/png','image/webp','image/heic','image/heif','image/gif']
where id in ('family-chore-proofs', 'split-bill-proofs', 'summer-proofs');

-- ---------------------------------------------------------------------------
-- 8. Linter: function_search_path_mutable
-- ---------------------------------------------------------------------------
alter function public.gen_challenge_code() set search_path = public;
alter function public.summer_ledger_block_update() set search_path = public;

commit;
