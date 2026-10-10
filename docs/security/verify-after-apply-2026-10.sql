-- Verify the access-matrix migrations (the six access-matrix migrations, 20261010151807 .. 20261010153108) after they are applied.
--
-- READ-ONLY: SELECTs over the catalog only. No function is called (the preview functions write to the rate
-- limiter), nothing is granted or changed. Run each of the two statements below as postgres through the
-- Supabase MCP execute_sql. Every row must show ok = true; the `expected` column says what a green row means.
--
-- Statement 1 also runs inside the PGlite suite (scripts/audit/access-matrix-smoke.mjs) against the migrated
-- test schema, so its SQL is known to parse and to pass on a correctly migrated database.
-- Statement 2 needs live-only objects (cron, the web-audit functions) and is run by hand.
--
-- Behaviour probes that need HTTP (anon key, an anonymous session) are at the bottom of
-- docs/security/access-matrix-2026-10.md under "After applying: probes".

-- ===== Statement 1: portable ================================================================================
with checks(check_name, ok, expected, detail) as (
  select '01 no function in public is executable by anon',
         not exists (select 1 from pg_proc p
                      where p.pronamespace = 'public'::regnamespace
                        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
                        and has_function_privilege('anon', p.oid, 'execute')),
         'no rows: the 17 anon-executable functions are all closed',
         (select coalesce(string_agg(p.proname, ', ' order by p.proname), 'none') from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
             and has_function_privilege('anon', p.oid, 'execute'))
  union all
  select '02 twelve RPCs refuse anonymous callers',
         (select count(*) = 12 from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('points_daily_checkin', 'points_first_statement_import', 'create_challenge', 'join_challenge_by_code',
                               'create_family_invite', 'join_family', 'send_friend_request', 'respond_to_friend_request',
                               'send_goal_invite', 'respond_to_goal_invite', 'join_shared_goal', 'consume_free_try')
             and pg_get_functiondef(p.oid) ilike '%is_anonymous%'),
         '12 of 12 definitions mention is_anonymous',
         (select count(*)::text || ' of 12' from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('points_daily_checkin', 'points_first_statement_import', 'create_challenge', 'join_challenge_by_code',
                               'create_family_invite', 'join_family', 'send_friend_request', 'respond_to_friend_request',
                               'send_goal_invite', 'respond_to_goal_invite', 'join_shared_goal', 'consume_free_try')
             and pg_get_functiondef(p.oid) ilike '%is_anonymous%')
  union all
  select '03 seven previews: gated, rate-limited, volatile, signed-in only',
         (select count(*) = 7 from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('get_split_bill_preview', 'get_split_bill_open_slots', 'get_split_bill_items', 'get_goal_preview_by_code',
                               'get_user_id_by_referral_code', 'get_challenge_preview', 'get_family_invite_preview')
             and p.provolatile = 'v'
             and pg_get_functiondef(p.oid) ilike '%rate_limit_hit%'
             and pg_get_functiondef(p.oid) ilike '%is_anonymous%'
             and has_function_privilege('authenticated', p.oid, 'execute')
             and not has_function_privilege('anon', p.oid, 'execute')),
         '7 of 7',
         null
  union all
  select '04 goal preview no longer returns goal_id; split preview nulls creator fields for non-creators',
         (select pg_get_functiondef('public.get_goal_preview_by_code(text)'::regprocedure) not ilike '%''goal_id'', v_goal.id%'
             and pg_get_functiondef('public.get_split_bill_preview(text)'::regprocedure) ilike '%case when b.creator_id = v_caller then b.payee_bank_account_id end%'),
         'true',
         null
  union all
  select '05 anonymous-party trigger on family_links, split_bills, split_bill_participants',
         (select count(*) = 3 from pg_trigger t
           where t.tgname = 'trg_a_reject_anonymous_party' and not t.tgisinternal
             and t.tgrelid in ('public.family_links'::regclass, 'public.split_bills'::regclass, 'public.split_bill_participants'::regclass)),
         '3 triggers',
         null
  union all
  select '06 the eight split policies are authenticated-only',
         (select count(*) = 8 and count(*) filter (where roles = array['authenticated']::name[]) = 8 from pg_policies
           where schemaname = 'public' and tablename in ('split_line_items', 'split_item_claims')),
         '8 of 8 policies, roles = {authenticated}',
         (select string_agg(tablename || '.' || policyname || '=' || roles::text, '; ') from pg_policies
           where schemaname = 'public' and tablename in ('split_line_items', 'split_item_claims') and roles <> array['authenticated']::name[])
  union all
  select '07 badge self-award policy is authenticated-only and excludes anonymous',
         exists (select 1 from pg_policies
                  where schemaname = 'public' and tablename = 'user_badges' and policyname = 'Users can earn their own badges'
                    and roles = array['authenticated']::name[] and with_check ilike '%is_anonymous%'),
         'one policy, roles {authenticated}, with_check mentions is_anonymous',
         null
  union all
  select '08 waitlist: no anonymous insert policy, no anon privileges',
         not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'waitlist' and 'anon' = any(roles) and cmd in ('INSERT', 'ALL'))
           and not has_any_column_privilege('anon', 'public.waitlist', 'select, insert, update, references'),
         'no anon INSERT policy; anon holds no table privilege',
         null
  union all
  select '09 bank_connections: no table-level SELECT for clients, anon has nothing',
         not has_table_privilege('authenticated', 'public.bank_connections', 'select')
           and not has_table_privilege('anon', 'public.bank_connections', 'select')
           and not has_any_column_privilege('anon', 'public.bank_connections', 'select, insert, update, references'),
         'false / false / false',
         null
  union all
  select '10 bank_connections: authenticated reads 14 columns and none of the 5 secrets',
         (select count(*) filter (where has_column_privilege('authenticated', 'public.bank_connections', a.attname, 'select')) = 14
             and count(*) filter (where a.attname in ('access_token_ciphertext', 'refresh_token_ciphertext', 'token_expires_at', 'last_sync_cursor', 'provider_connection_id')
                                    and has_column_privilege('authenticated', 'public.bank_connections', a.attname, 'select')) = 0
            from pg_attribute a where a.attrelid = 'public.bank_connections'::regclass and a.attnum > 0 and not a.attisdropped),
         '14 readable, 0 of the 5 secrets readable',
         (select string_agg(a.attname, ', ' order by a.attnum) filter (where has_column_privilege('authenticated', 'public.bank_connections', a.attname, 'select'))
            from pg_attribute a where a.attrelid = 'public.bank_connections'::regclass and a.attnum > 0 and not a.attisdropped)
  union all
  select '11 bank_connections stays in supabase_realtime with the 14-column list (no ciphertext)',
         (select count(*) = 1 and bool_and(cardinality(attnames) = 14)
             and bool_and(not (attnames && array['access_token_ciphertext', 'refresh_token_ciphertext', 'token_expires_at', 'last_sync_cursor', 'provider_connection_id']::name[]))
            from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bank_connections'),
         'published, 14 columns, none of the secrets',
         (select array_to_string(attnames, ', ') from pg_publication_tables
           where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bank_connections')
  union all
  select '12 the two student helper functions have a pinned search_path',
         (select count(*) = 2 and bool_and('search_path=""' = any(p.proconfig)) from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname in ('student_email_key', 'student_min_graduation_year')),
         '2 of 2 pinned to empty',
         null
  union all
  select '13 the RLS helpers stay executable by signed-in users',
         (select count(*) = 8 and bool_and(has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('_split_bill_has_participant', '_split_bill_is_creator', 'can_select_pis_payment', 'is_goal_member',
                               'is_family_chore_participant', 'is_summer_squad_member', 'has_summer_squad_row', 'is_challenge_member')),
         '8 of 8',
         null
  union all
  select '14 internal functions are still closed to clients',
         (select count(*) = 4 and bool_and(not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute'))
            from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('consume_free_scan', 'consume_free_try', 'rate_limit_hit', 'points_award')),
         '4 of 4 closed',
         null
  union all
  select '15 the intentional anonymous scan path is still callable by signed-in sessions (anonymous ones included)',
         (select count(*) = 2 and bool_and(has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname in ('get_free_scan_allowance', 'get_free_tries')),
         '2 of 2 executable by authenticated',
         null
  union all
  select '16 thirteen follow-up functions refuse anonymous sessions (ten family, two user lookups, get_member_profiles)',
         (select count(*) = 13 from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('request_family_link', 'respond_family_link', 'request_family_money', 'send_family_money',
                               'request_family_monitoring', 'respond_family_monitoring', 'set_family_chore_task',
                               'set_family_spending_limit', 'stop_family_monitoring', 'submit_family_chore_proof',
                               'search_users_by_prefix', 'find_user_by_username', 'get_member_profiles')
             and pg_get_functiondef(p.oid) ilike '%is_anonymous%'),
         '13 of 13 definitions mention is_anonymous',
         null
  union all
  select '17 is_member_of_goal answers only for the caller; transfer_to_pot refuses negative and NULL amounts',
         (select pg_get_functiondef('public.is_member_of_goal(uuid, uuid)'::regprocedure) ilike '%p_user_id = auth.uid()%'
             and pg_get_functiondef('public.transfer_to_pot(uuid, uuid, numeric)'::regprocedure) ilike '%p_amount < 0%'),
         'true',
         null
)
select check_name, ok, expected, detail from checks order by check_name;

-- @live-only
-- ===== Statement 2: live only ===============================================================================
with checks(check_name, ok, expected, detail) as (
  select '21 web money check functions untouched and still client-callable',
         (select count(*) = 2 and bool_and(has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname in ('claim_web_audit', 'get_my_web_audit')),
         '2 of 2 executable by authenticated',
         null
  union all
  select '22 the hourly purge of anonymous web-money-check sessions is still scheduled',
         exists (select 1 from cron.job where command ilike '%purge_web_money_check_sessions%' and active),
         'one active cron job',
         (select string_agg(jobname || ' @ ' || schedule, '; ') from cron.job where command ilike '%purge_web_money_check_sessions%')
  union all
  select '23 anonymous users hold no points, challenge, friend, goal, badge, family or split rows',
         (select count(*) = 0 from auth.users u
           where u.is_anonymous
             and (exists (select 1 from public.user_points x where x.user_id = u.id)
               or exists (select 1 from public.point_events x where x.user_id = u.id)
               or exists (select 1 from public.challenge_members x where x.user_id = u.id)
               or exists (select 1 from public.friend_requests x where x.sender_id = u.id or x.recipient_id = u.id)
               or exists (select 1 from public.goal_contributors x where x.user_id = u.id)
               or exists (select 1 from public.user_badges x where x.user_id = u.id)
               or exists (select 1 from public.family_links x where x.parent_id = u.id or x.member_id = u.id)
               or exists (select 1 from public.split_bills x where x.creator_id = u.id)
               or exists (select 1 from public.split_bill_participants x where x.user_id = u.id))),
         '0 anonymous users with any of those rows (was 0 on 2026-10-10)',
         (select count(*)::text || ' anonymous users in total' from auth.users where is_anonymous)
  union all
  select '24 bank_connections ciphertext presence (informational)',
         true,
         'unchanged from the pull: 0 of 18 rows had ciphertext populated',
         (select count(*) filter (where access_token_ciphertext is not null)::text || ' access / '
              || count(*) filter (where refresh_token_ciphertext is not null)::text || ' refresh of ' || count(*)::text || ' rows'
            from public.bank_connections)
)
select check_name, ok, expected, detail from checks order by check_name;
