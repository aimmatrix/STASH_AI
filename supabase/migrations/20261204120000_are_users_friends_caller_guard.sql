-- are_users_friends(a, b) answered for ANY pair of user ids to any signed-in caller, so a
-- signed-in account could ask whether two other people are friends. Open since the October
-- access matrix (docs/security/access-matrix-2026-10.md, section "Still open").
--
-- After this migration a signed-in caller only gets an answer for a pair that includes
-- themselves; any other pair is false. Service callers (edge functions with the service key,
-- cron, migrations) are unchanged. The two functions that use it, send_goal_invite and
-- request_family_link, both pass the caller as the first argument, so they behave as before.
--
-- NOT YET APPLIED when written (4 December 2026): production was paused. The check below makes
-- the migration refuse to apply if the live database has a caller this file does not know
-- about, because such a caller might pass two other people's ids and would start getting
-- false. If it refuses, read that caller, then either add it to the list or leave this out.

begin;

do $$
declare
  unknown_functions text;
  unknown_policies text;
begin
  select string_agg(p.proname, ', ' order by p.proname)
    into unknown_functions
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname not in ('pg_catalog', 'information_schema')
     and p.prosrc ilike '%are_users_friends%'
     and p.proname not in ('are_users_friends', 'send_goal_invite', 'request_family_link');

  if unknown_functions is not null then
    raise exception 'are_users_friends has callers this migration does not know: %. Check each passes the caller as one of the two ids before applying.', unknown_functions;
  end if;

  select string_agg(schemaname || '.' || tablename || ':' || policyname, ', ')
    into unknown_policies
    from pg_policies
   where coalesce(qual, '') ilike '%are_users_friends%'
      or coalesce(with_check, '') ilike '%are_users_friends%';

  if unknown_policies is not null then
    raise exception 'are_users_friends is used by row-level security policies: %. Check each passes auth.uid() as one of the two ids before applying.', unknown_policies;
  end if;
end $$;

create or replace function public.are_users_friends(p_user_a uuid, p_user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select case
        when auth.uid() = p_user_a
          or auth.uid() = p_user_b
          or coalesce(auth.role(), '') = 'service_role'
          or (session_user in ('postgres', 'supabase_admin')
              and current_setting('role', true) in ('none', 'postgres', 'supabase_admin'))
        then exists (
            select 1 from friend_requests
             where status = 'accepted'
               and ((sender_id = p_user_a and recipient_id = p_user_b)
                 or (sender_id = p_user_b and recipient_id = p_user_a))
        )
        else false
    end;
$$;

revoke execute on function public.are_users_friends(uuid, uuid) from public, anon;
grant execute on function public.are_users_friends(uuid, uuid) to authenticated, service_role;

commit;
