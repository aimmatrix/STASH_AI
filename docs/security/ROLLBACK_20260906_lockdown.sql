-- Rollback for supabase/migrations/20260906120000_lockdown_anon_rpc_grants.sql
-- Restores the Supabase default "everything granted, RLS is the only gate" posture.
-- Only run this if a legitimate flow broke; prefer adding a targeted GRANT instead.
begin;

grant execute on all functions in schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated;

alter default privileges for role postgres in schema public
  grant execute on functions to anon;
alter default privileges for role postgres in schema public
  grant all on tables to anon, authenticated;

-- profiles column grants (anon set was the full column list; authenticated lost 6)
grant update on public.profiles to anon;
grant update (id, created_at, stripe_subscription_id, stripe_fc_account_id,
              bank_connected, bank_connected_at) on public.profiles to authenticated;
grant delete on public.profiles to authenticated, anon;

-- storage caps back to unlimited
update storage.buckets set file_size_limit = null, allowed_mime_types = null
 where id in ('goal-chat-attachments','goal-journal-attachments',
              'family-chore-proofs','split-bill-proofs','summer-proofs');

-- lookup_user_by_username is NOT recreated (dead code).
commit;
