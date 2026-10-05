-- 20261005150000_statement_analysis_cache.sql
-- 2026-10-05
--
-- STAGED, NOT APPLIED. Apply BY NAME through MCP apply_migration
-- (name: statement_analysis_cache), never `supabase db push` (221 local
-- migrations have no remote row). The analyze-bank-statement function treats a
-- MISSING TABLE as a cache miss (every read/write is try/catch'd and logged
-- content-free), so deploy order does not matter.
--
-- Why: a scanned-PDF statement analysis is a sampled model read, so uploading
-- the same files twice gave two different budgets. The first successful result
-- is stored per (user, content hash) and replayed on the same upload — no
-- second Gemini call, no free scan spent. cache_key is a sha256 over the
-- pipeline version, region, language, the sorted hashes of every file's raw
-- payload and the include_itemized flag (see statementCache.ts).
--
-- Privacy / access: `response` holds the analysis JSON (merchant names,
-- amounts), so the table is SERVICE ROLE ONLY. RLS is on with NO policies and
-- anon/authenticated have no grants; only the edge function (service role,
-- which bypasses RLS) reads or writes it. Rows are deleted with the user
-- (on delete cascade), ignored once expires_at passes (30 days) and PHYSICALLY
-- deleted by a daily pg_cron job (purge_statement_analysis_cache, 03:40 UTC,
-- at the bottom of this file). The website money check (anonymous callers)
-- never touches it.

create table if not exists public.statement_analysis_cache (
    user_id    uuid        not null references auth.users(id) on delete cascade,
    cache_key  text        not null,
    response   jsonb       not null,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null default now() + interval '30 days',
    primary key (user_id, cache_key)
);

alter table public.statement_analysis_cache enable row level security;
-- Deliberately NO policies: with RLS enabled and no policy, every non-service
-- role is denied.

revoke all on public.statement_analysis_cache from anon, authenticated;

-- Lets the purge job below delete expired rows cheaply.
create index if not exists statement_analysis_cache_expires_at_idx
    on public.statement_analysis_cache (expires_at);

comment on table public.statement_analysis_cache is
    'analyze-bank-statement result cache: same user + same files = same answer. Service role only; rows expire after 30 days.';

-- ----------------------------------------------------------------------------
-- Physical expiry: daily pg_cron purge of rows past expires_at (idempotent).
-- Same pattern as 20260516000009_goal_retention.sql. The function is SECURITY
-- DEFINER with an empty search_path and callable by nobody but the cron
-- superuser/owner.
-- ----------------------------------------------------------------------------
create or replace function public.purge_statement_analysis_cache()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_deleted integer := 0;
begin
    with del as (
        delete from public.statement_analysis_cache
        where expires_at < now()
        returning 1
    )
    select count(*) into v_deleted from del;
    return v_deleted;
end;
$$;

revoke all on function public.purge_statement_analysis_cache() from public, anon, authenticated;

comment on function public.purge_statement_analysis_cache() is
    'Deletes statement_analysis_cache rows whose 30-day expires_at has passed. Run daily by pg_cron.';

create extension if not exists pg_cron;

select cron.unschedule('purge_statement_analysis_cache')
where exists (select 1 from cron.job where jobname = 'purge_statement_analysis_cache');

-- 03:40 UTC daily, a quiet minute away from the 03:15 goal sweep.
select cron.schedule(
    'purge_statement_analysis_cache',
    '40 3 * * *',
    $cron$ select public.purge_statement_analysis_cache(); $cron$
);
