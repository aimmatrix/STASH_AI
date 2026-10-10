-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20261005101042; name web_money_check_session_purge; statements array length 1, joined with newlines

-- web_money_check_session_purge: hourly purge of the website money check's anonymous
-- sessions older than 30 days (privacy notice §13). Full rationale, cascade audit and
-- rollback in supabase/migrations/<version>_web_money_check_session_purge.sql.

-- ── 0. Gate: apply as a role that can really delete from auth.users ────────

do $$
begin
    if not exists (
           select 1 from pg_roles r
            where r.rolname = current_user
              and (r.rolsuper or r.rolbypassrls))
       or not has_table_privilege(current_user, 'auth.users', 'SELECT')
       or not has_table_privilege(current_user, 'auth.users', 'UPDATE')
       or not has_table_privilege(current_user, 'auth.users', 'DELETE') then
        raise exception 'web_money_check_session_purge: apply as postgres (got %). The function and its cron job run as the applying role, and auth.users has RLS: without BYPASSRLS (or superuser) plus SELECT, UPDATE and DELETE on auth.users the purge would silently match 0 rows.', current_user;
    end if;
end;
$$;

-- ── 1. The purge function ──────────────────────────────────────────────────

create or replace function public.purge_web_money_check_sessions(p_limit integer default 500)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    -- N. Must stay above the 7-day web_audits lifetime: until its audit
    -- expires, a visitor's session can still recover it (get_my_web_audit).
    v_min_age    constant interval := interval '30 days';
    v_limit      integer := least(greatest(coalesce(p_limit, 500), 1), 5000);
    v_live       uuid[] := array[]::uuid[];
    v_batch      uuid[];
    v_protected  uuid[] := array[]::uuid[];
    v_deleted    integer;
begin
    -- 0. public.web_audits (20260930150000) may not be applied yet. Once it is,
    --    sessions that created (or, defensively, claimed) a still-live audit are
    --    left out of the batch, so they never take a batch slot (otherwise 500
    --    old protected sessions could starve newer eligible ones until they
    --    expire).
    if to_regclass('public.web_audits') is not null then
        select coalesce(array_agg(distinct s.uid), array[]::uuid[])
          into v_live
          from (
              select wa.created_by as uid
                from public.web_audits wa
               where wa.expires_at > now()
                 and wa.created_by is not null
              union all
              select wa.claimed_by
                from public.web_audits wa
               where wa.expires_at > now()
                 and wa.claimed_by is not null
          ) s;
    end if;

    -- 1. Pick and lock this run's batch, oldest first. A web_audits insert for a
    --    user holds FOR KEY SHARE on that auth.users row (its FK check) until it
    --    commits, which conflicts with FOR UPDATE, so SKIP LOCKED leaves that
    --    user for a later run; an audit committed before the lock is visible to
    --    the next statement (READ COMMITTED takes a fresh snapshot per statement).
    --    Two overlapping runs split the batch instead of failing on locked rows.
    select coalesce(array_agg(b.id), array[]::uuid[])
      into v_batch
      from (
          select c.id
            from auth.users c
           where c.is_anonymous is true
             and c.raw_user_meta_data ->> 'source' = 'web_money_check'
             and c.created_at < now() - v_min_age
             and not (c.id = any (v_live))
           order by c.created_at
           limit v_limit
             for update of c skip locked
      ) b;

    if cardinality(v_batch) = 0 then
        return 0;
    end if;

    -- 2. Re-check after the lock (the step-0 read can be stale): this is the
    --    post-lock re-check that closes the race with an audit committed after
    --    step 0. A locked session that created (or, defensively, claimed) a
    --    still-live audit is kept.
    if to_regclass('public.web_audits') is not null then
        select coalesce(array_agg(distinct s.uid), array[]::uuid[])
          into v_protected
          from (
              select wa.created_by as uid
                from public.web_audits wa
               where wa.expires_at > now()
                 and wa.created_by = any (v_batch)
              union all
              select wa.claimed_by
                from public.web_audits wa
               where wa.expires_at > now()
                 and wa.claimed_by = any (v_batch)
          ) s;
    end if;

    -- 3. Every leg is repeated on the deleted row itself, so no edit to the batch
    --    query can widen what is deleted.
    delete from auth.users u
     where u.id = any (v_batch)
       and u.is_anonymous is true
       and u.raw_user_meta_data ->> 'source' = 'web_money_check'
       and u.created_at < now() - v_min_age
       and not (u.id = any (v_protected));

    get diagnostics v_deleted = row_count;
    -- cron.job_run_details only shows the statement tag, not this number.
    raise log 'purge_web_money_check_sessions: deleted % of % locked', v_deleted, cardinality(v_batch);
    return v_deleted;
end;
$$;

-- ── 2. Privileges ──────────────────────────────────────────────────────────
-- Nobody is granted EXECUTE: only postgres (the owner) runs it, through cron.

revoke all on function public.purge_web_money_check_sessions(integer) from public, anon, authenticated, service_role;

-- ── 3. Schedule: hourly at :43 (web-audits-purge runs at :17) ──────────────

create extension if not exists pg_cron;

select cron.unschedule('web-money-check-sessions-purge')
where exists (select 1 from cron.job where jobname = 'web-money-check-sessions-purge');

select cron.schedule(
    'web-money-check-sessions-purge',
    '43 * * * *',
    $$select public.purge_web_money_check_sessions(500)$$
);
