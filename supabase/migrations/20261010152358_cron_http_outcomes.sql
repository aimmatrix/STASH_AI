-- Cron HTTP outcomes: keep what pg_net forgets after six hours, and tell the owner.
--
-- APPLIED to production 2026-10-10 (feat/ops-visibility). Apply by NAME through the
-- Supabase MCP apply_migration (name: cron_http_outcomes), never `supabase db push`.
--
-- ── Why ──────────────────────────────────────────────────────────────────────
-- For an http_post job, cron.job_run_details says "succeeded" as soon as pg_net
-- QUEUES the request. The real answer (HTTP status, timeout, connection error)
-- lives in net._http_response, which pg_net.ttl empties after 6 hours, and which
-- carries no key linking a response to its job. On 6 Sep every scheduled function
-- answered 401 for days while cron reported success; nothing today would catch a
-- repeat (audit 12.4; plan section 9, "Jobs").
--
-- ── What this does ───────────────────────────────────────────────────────────
-- 1. public.cron_http_post(job, fn, timeout_ms, body): the same net.http_post the
--    jobs already make (same URL, same per-function bearer, same body), plus one
--    row in public.cron_http_calls holding the request id. That row is the missing
--    key: response -> job is now exact, not inferred from the minute and the body.
-- 2. Rewrites the 16 active HTTP cron jobs to call it. Schedules are untouched.
--    personality-engine and lifecycle-push get a 30 s timeout (they ran 5.8 s and
--    up to 7 s against pg_net's 5 s default). Every other job keeps its 5 s.
--    The inactive one-shot tips-announce-email-oneshot is left alone.
-- 3. Hourly job ops-collect-cron-http-outcomes (:50): copies each response into
--    cron_http_calls BEFORE the 6 h TTL, records any failed SQL cron run in
--    cron_sql_failures, and, if anything new failed, sends ONE Expo push to the
--    owner devices in ops_alert_recipients. Expo push needs no credential, so
--    this reuses the existing push channel without a new vendor or a new edge
--    function (and does not depend on the edge runtime being healthy, which is
--    the thing it watches).
-- 4. View cron_http_status_counts: per job, per day, per status. Service role / SQL only.
--
-- Failure design: if recording a request fails, the HTTP call still goes out
-- (the insert is wrapped); if the collector fails, cron.job_run_details shows
-- 'failed' on the next run, and that failure is itself picked up by step 3.
--
-- ── Before applying ─────────────────────────────────────────────────────────
-- Read-only checks (expect the 16 names below to exist and be active):
--   select jobid, jobname, active, schedule from cron.job
--   where command like '%net.http_post%' order by jobid;
-- ── After applying ──────────────────────────────────────────────────────────
--   1. Wait for the next :00 (lifecycle-push) then:
--        select job, fn, timeout_ms, status_code, outcome from public.cron_http_calls order by requested_at desc limit 20;
--      status_code is filled in after the collector's next :50 run (or run
--      `select public.collect_cron_http_outcomes();` by hand).
--   2. Prove the owner is reachable: `select public.send_ops_test_alert();`
--      returns {"sent_to": <n>, ...}; n = 0 means no push token for the owner
--      accounts (open the app on the owner phone once, then retry).
--
-- ── Rollback (prose lives in docs/ops/ops-visibility.md) ─────────────────────
-- Each job's previous command is stored in public.cron_http_job_backup by this
-- migration, so putting the old commands back is one statement per job.

begin;

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ── 1. Tables ────────────────────────────────────────────────────────────────
create table if not exists public.cron_http_calls (
    request_id    bigint primary key,              -- net.http_post's return value = net._http_response.id
    job           text        not null,            -- cron jobname, or '(unattributed)'
    fn            text,                            -- edge function slug
    requested_at  timestamptz not null default now(),
    timeout_ms    integer,
    status_code   integer,
    timed_out     boolean,
    error_msg     text,
    response_head text,                            -- first 160 chars of the body (the functions return small JSON summaries)
    outcome       text check (outcome in ('ok', 'http_error', 'timeout', 'error', 'no_response')),
    collected_at  timestamptz,
    alerted_at    timestamptz
);

comment on table public.cron_http_calls is
    'One row per pg_cron -> edge function HTTP call, written by cron_http_post() and completed hourly by '
    'collect_cron_http_outcomes() before pg_net''s 6 h response TTL. outcome null = response not collected yet. '
    'Service role / SQL only.';

create index if not exists idx_cron_http_calls_job_time on public.cron_http_calls (job, requested_at desc);
create index if not exists idx_cron_http_calls_uncollected on public.cron_http_calls (requested_at) where outcome is null;
create index if not exists idx_cron_http_calls_unalerted on public.cron_http_calls (requested_at) where outcome <> 'ok' and alerted_at is null;

create table if not exists public.cron_sql_failures (
    runid          bigint primary key,             -- cron.job_run_details.runid
    jobname        text,
    started_at     timestamptz,
    return_message text,
    recorded_at    timestamptz not null default now(),
    alerted_at     timestamptz
);

comment on table public.cron_sql_failures is
    'Failed runs of pg_cron jobs (SQL jobs, or an http job whose queueing itself failed), copied out of '
    'cron.job_run_details before its 7-day prune. Service role / SQL only.';

-- Who gets the alert push. Seeded with the two owner accounts that
-- supabase/functions/adhoc-email already treats as internal "owner" ids.
create table if not exists public.ops_alert_recipients (
    user_id uuid primary key references auth.users (id) on delete cascade,
    note    text
);

comment on table public.ops_alert_recipients is
    'Accounts whose push_tokens receive ops alerts (collect_cron_http_outcomes, send_ops_test_alert). Edit by SQL.';

insert into public.ops_alert_recipients (user_id, note)
select u.id, 'owner'
from auth.users u
where u.id in ('73d332d3-fa1c-4d4a-a58a-245857dde35a', '9dd6c1e2-a756-40f2-9029-095690f49cf9')
on conflict (user_id) do nothing;

-- Every alert attempt, so "did it reach the owner" has an answer after the fact.
create table if not exists public.ops_alert_log (
    id         bigserial primary key,
    sent_at    timestamptz not null default now(),
    kind       text not null,                      -- 'cron_failure' | 'test'
    title      text not null,
    body       text not null,
    recipients integer not null,                   -- push tokens addressed
    request_id bigint                              -- pg_net id of the Expo call (its response is in net._http_response for 6 h)
);

alter table public.cron_http_calls      enable row level security;
alter table public.cron_sql_failures    enable row level security;
alter table public.ops_alert_recipients enable row level security;
alter table public.ops_alert_log        enable row level security;
-- No policies: deny-all for client roles. The service role bypasses RLS; the
-- SECURITY DEFINER functions below run as the migration owner.

revoke all on public.cron_http_calls, public.cron_sql_failures, public.ops_alert_recipients, public.ops_alert_log
    from public, anon, authenticated;
revoke all on sequence public.ops_alert_log_id_seq from public, anon, authenticated;

-- ── 2. The recording wrapper ─────────────────────────────────────────────────
-- Same request the jobs made before: URL, per-function bearer, body. The default
-- body is {job, scheduled_at}, which is what 15 of the 16 jobs sent; summer-week-close
-- sent '{}' and passes it explicitly.
create or replace function public.cron_http_post(
    p_job        text,
    p_fn         text,
    p_timeout_ms integer default 5000,
    p_body       jsonb   default null
) returns bigint
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
    v_id bigint;
begin
    v_id := net.http_post(
        url     := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/' || p_fn,
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', public.cron_bearer(p_fn)
        ),
        body    := coalesce(p_body, jsonb_build_object('job', p_job, 'scheduled_at', now())),
        timeout_milliseconds := p_timeout_ms
    );

    -- Recording must never stop the call that was already queued.
    begin
        insert into public.cron_http_calls (request_id, job, fn, timeout_ms)
        values (v_id, p_job, p_fn, p_timeout_ms)
        on conflict (request_id) do nothing;
    exception when others then
        raise warning 'cron_http_post(%): could not record request %: %', p_job, v_id, sqlerrm;
    end;

    return v_id;
end;
$$;

revoke all on function public.cron_http_post(text, text, integer, jsonb) from public, anon, authenticated;

-- ── 3. Rewrite the active HTTP jobs ──────────────────────────────────────────
-- The previous command of every job we touch is kept so the change can be undone.
create table if not exists public.cron_http_job_backup (
    jobname     text primary key,
    old_command text not null,
    saved_at    timestamptz not null default now()
);

revoke all on public.cron_http_job_backup from public, anon, authenticated;
alter table public.cron_http_job_backup enable row level security;

do $$
declare
    r     record;
    v_id  bigint;
    v_cmd text;
    v_old text;
begin
    for r in
        select * from (values
            -- jobname,                          function slug,                  timeout ms, body override
            ('truelayer-sync-all',               'truelayer-cron-sync',           5000, null::text),
            ('notify-large-transaction',         'notify-large-transaction',      5000, null),
            ('notify-card-payments',             'notify-card-payments',          5000, null),
            ('notify-card-alerts',               'notify-card-alerts',            5000, null),
            ('lifecycle-push',                   'lifecycle-push',               30000, null),
            ('notify-merchant-nudge',            'notify-merchant-nudge',         5000, null),
            ('personality-engine',               'personality-engine',           30000, null),
            ('payday-autosave',                  'payday-autosave',               5000, null),
            ('notify-runway-daily',              'notify-runway-daily',           5000, null),
            ('challenge-daily-eval',             'challenge-daily-eval',          5000, null),
            ('summer-week-close',                'summer-week-close',            30000, '{}'),
            ('notify-family-limits',             'notify-family-limits',          5000, null),
            ('winback-monthly',                  'winback-monthly',               5000, null),
            ('notify-split-reminder',            'notify-split-reminder',         5000, null),
            ('notify-app-update',                'notify-app-update',             5000, null),
            ('notify-friend-request-reminder',   'notify-friend-request-reminder', 5000, null)
        ) as t(jobname, fn, timeout_ms, body)
    loop
        select jobid, command into v_id, v_old from cron.job where jobname = r.jobname;
        -- Only rewrite a job that still posts to this function straight through
        -- net.http_post: skips a job missing in this environment, and makes a re-run a no-op.
        if v_id is null or v_old not like '%net.http_post%' or v_old not like '%/functions/v1/' || r.fn || '%' then
            continue;
        end if;

        insert into public.cron_http_job_backup (jobname, old_command)
        values (r.jobname, v_old)
        on conflict (jobname) do nothing;

        v_cmd := format(
            'select public.cron_http_post(%L, %L, %s%s) as request_id;',
            r.jobname, r.fn, r.timeout_ms,
            case when r.body is null then '' else format(', %L::jsonb', r.body) end
        );
        perform cron.alter_job(job_id := v_id, command := v_cmd);
    end loop;
end $$;

-- ── 4. The collector ─────────────────────────────────────────────────────────
create or replace function public.collect_cron_http_outcomes()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
    v_collected  integer := 0;
    v_lost       integer := 0;
    v_unattrib   integer := 0;
    v_sql_fail   integer := 0;
    v_bad_http   integer := 0;
    v_bad_sql    integer := 0;
    v_summary    text;
    v_title      text;
    v_tokens     jsonb;
    v_n_tokens   integer := 0;
    v_req        bigint;
begin
    -- a. Responses for calls we recorded.
    update public.cron_http_calls c
    set status_code   = r.status_code,
        timed_out     = coalesce(r.timed_out, false),
        error_msg     = left(r.error_msg, 300),
        response_head = left(r.content, 160),
        outcome       = case
                            when coalesce(r.timed_out, false) then 'timeout'
                            when r.error_msg is not null      then 'error'
                            when r.status_code between 200 and 299 then 'ok'
                            else 'http_error'
                        end,
        collected_at  = now()
    from net._http_response r
    where r.id = c.request_id and c.outcome is null;
    get diagnostics v_collected = row_count;

    -- b. A request whose response is gone: pg_net's TTL is 6 h, so after 5 h
    --    we will not see it any more (collector was down, or pg_net lost it).
    update public.cron_http_calls
    set outcome = 'no_response', collected_at = now()
    where outcome is null and requested_at < now() - interval '5 hours';
    get diagnostics v_lost = row_count;

    -- c. Failed HTTP responses nobody recorded (a job not yet rewritten, or a
    --    trigger using pg_net). Only failures are kept: successes carry no news.
    insert into public.cron_http_calls
        (request_id, job, fn, requested_at, status_code, timed_out, error_msg, response_head, outcome, collected_at)
    select r.id, '(unattributed)', null, r.created, r.status_code, coalesce(r.timed_out, false),
           left(r.error_msg, 300), left(r.content, 160),
           case when coalesce(r.timed_out, false) then 'timeout'
                when r.error_msg is not null then 'error'
                else 'http_error' end,
           now()
    from net._http_response r
    where not (coalesce(r.status_code between 200 and 299, false)
               and not coalesce(r.timed_out, false) and r.error_msg is null)
      and not exists (select 1 from public.cron_http_calls c where c.request_id = r.id)
    on conflict (request_id) do nothing;
    get diagnostics v_unattrib = row_count;

    -- d. Failed pg_cron runs (SQL jobs, or an http job whose queueing failed).
    insert into public.cron_sql_failures (runid, jobname, started_at, return_message)
    select d.runid, j.jobname, d.start_time, left(d.return_message, 300)
    from cron.job_run_details d
    left join cron.job j on j.jobid = d.jobid
    where d.status = 'failed'
      and d.start_time > now() - interval '7 days'
    on conflict (runid) do nothing;
    get diagnostics v_sql_fail = row_count;

    -- e. One push, for everything not yet announced.
    select count(*) into v_bad_http
    from public.cron_http_calls where outcome <> 'ok' and alerted_at is null;
    select count(*) into v_bad_sql
    from public.cron_sql_failures where alerted_at is null;

    if v_bad_http + v_bad_sql > 0 then
        select string_agg(x.label, ', ' order by x.n desc, x.label)
        into v_summary
        from (
            select job || ' ' ||
                   case when outcome = 'timeout' then 'timeout'
                        when outcome = 'no_response' then 'no response'
                        when outcome = 'error' then 'conn error'
                        else coalesce(status_code::text, outcome) end
                   || ' x' || count(*) as label,
                   count(*) as n
            from public.cron_http_calls
            where outcome <> 'ok' and alerted_at is null
            group by job, outcome, status_code
            union all
            select coalesce(jobname, 'cron job') || ' SQL failed x' || count(*), count(*)
            from public.cron_sql_failures
            where alerted_at is null
            group by jobname
        ) x;

        v_title := 'Stash ops: ' || (v_bad_http + v_bad_sql) || ' background job failure'
                   || case when v_bad_http + v_bad_sql = 1 then '' else 's' end;

        select coalesce(jsonb_agg(jsonb_build_object(
                   'to', t.token, 'sound', 'default', 'title', v_title,
                   'body', left(v_summary, 170),
                   'data', jsonb_build_object('type', 'ops_alert')
               )), '[]'::jsonb),
               count(*)
        into v_tokens, v_n_tokens
        from public.push_tokens t
        join public.ops_alert_recipients a on a.user_id = t.user_id;

        if v_n_tokens > 0 then
            v_req := net.http_post(
                url     := 'https://exp.host/--/api/v2/push/send',
                headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json'),
                body    := v_tokens
            );
        end if;

        insert into public.ops_alert_log (kind, title, body, recipients, request_id)
        values ('cron_failure', v_title, left(v_summary, 500), v_n_tokens, v_req);

        -- Mark as announced even when there was nobody to tell (v_n_tokens = 0):
        -- the ops_alert_log row says so, and an unreachable owner must not turn
        -- into the same alert every hour forever.
        update public.cron_http_calls   set alerted_at = now() where outcome <> 'ok' and alerted_at is null;
        update public.cron_sql_failures set alerted_at = now() where alerted_at is null;
    end if;

    -- f. Housekeeping: half a year of history is plenty.
    delete from public.cron_http_calls   where requested_at < now() - interval '180 days';
    delete from public.cron_sql_failures where recorded_at  < now() - interval '180 days';
    delete from public.ops_alert_log     where sent_at      < now() - interval '180 days';

    return jsonb_build_object(
        'collected', v_collected, 'no_response', v_lost, 'unattributed_failures', v_unattrib,
        'sql_failures_recorded', v_sql_fail, 'alerted', v_bad_http + v_bad_sql, 'tokens', v_n_tokens
    );
end;
$$;

revoke all on function public.collect_cron_http_outcomes() from public, anon, authenticated;

-- The owner-reachability proof. Run by hand once after applying.
create or replace function public.send_ops_test_alert()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
    v_tokens   jsonb;
    v_n_tokens integer;
    v_req      bigint;
begin
    select coalesce(jsonb_agg(jsonb_build_object(
               'to', t.token, 'sound', 'default',
               'title', 'Stash ops: test alert',
               'body', 'If you can read this, cron failure alerts reach this device.',
               'data', jsonb_build_object('type', 'ops_alert'))), '[]'::jsonb),
           count(*)
    into v_tokens, v_n_tokens
    from public.push_tokens t
    join public.ops_alert_recipients a on a.user_id = t.user_id;

    if v_n_tokens > 0 then
        v_req := net.http_post(
            url     := 'https://exp.host/--/api/v2/push/send',
            headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json'),
            body    := v_tokens
        );
    end if;

    insert into public.ops_alert_log (kind, title, body, recipients, request_id)
    values ('test', 'Stash ops: test alert', 'manual test', v_n_tokens, v_req);

    return jsonb_build_object('sent_to', v_n_tokens, 'request_id', v_req);
end;
$$;

revoke all on function public.send_ops_test_alert() from public, anon, authenticated;

-- ── 5. Schedule the collector (:50 hourly: well inside the 6 h TTL) ──────────
select cron.unschedule('ops-collect-cron-http-outcomes')
where exists (select 1 from cron.job where jobname = 'ops-collect-cron-http-outcomes');

select cron.schedule(
    'ops-collect-cron-http-outcomes',
    '50 * * * *',
    $cron$ select public.collect_cron_http_outcomes(); $cron$
);

-- ── 6. Reporting view ────────────────────────────────────────────────────────
create or replace view public.cron_http_status_counts as
select job,
       (requested_at at time zone 'UTC')::date as day_utc,
       coalesce(status_code::text, outcome)    as status,
       outcome,
       count(*)                                as calls,
       max(requested_at)                       as last_seen
from public.cron_http_calls
where outcome is not null
group by 1, 2, 3, 4;

revoke all on public.cron_http_status_counts from public, anon, authenticated;

commit;
