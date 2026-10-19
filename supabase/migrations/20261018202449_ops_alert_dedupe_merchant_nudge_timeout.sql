-- Ops alerts: one push per device, and give notify-merchant-nudge time to finish.
--
-- APPLIED to production 2026-10-18 (version 20261018202449) by NAME through the Supabase MCP apply_migration
-- (name: ops_alert_dedupe_merchant_nudge_timeout), never `supabase db push`.
--
-- ── Why ──────────────────────────────────────────────────────────────────────
-- 1. notify-merchant-nudge (Sundays 18:00 UTC) walks eligible users one at a time
--    and has run past pg_net's 5 s timeout on 11 Oct and 18 Oct. pg_net records
--    that as error_msg "Timeout of 5000 ms reached" with timed_out = false, so the
--    collector labels it "conn error" and pages the owner. Same 30 s budget that
--    personality-engine and lifecycle-push got in 20261010152358.
-- 2. The same Expo push token is registered under both owner accounts in
--    ops_alert_recipients, so every alert arrived twice on one phone. The push
--    payload now uses DISTINCT tokens (collector and test alert).
--
-- Rollback: put the job back to 5000 with the same cron.alter_job statement, and
-- re-run the function bodies from 20261010152358_cron_http_outcomes.sql.

begin;

-- ── 1. notify-merchant-nudge: 5 s -> 30 s ────────────────────────────────────
select cron.alter_job(
    job_id  := j.jobid,
    command := $cmd$select public.cron_http_post('notify-merchant-nudge', 'notify-merchant-nudge', 30000) as request_id;$cmd$
)
from cron.job j
where j.jobname = 'notify-merchant-nudge';

-- ── 2. Collector: one message per distinct token ─────────────────────────────
create or replace function public.collect_cron_http_outcomes()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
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

        -- DISTINCT: one device can be registered under more than one owner account.
        select coalesce(jsonb_agg(jsonb_build_object(
                   'to', t.token, 'sound', 'default', 'title', v_title,
                   'body', left(v_summary, 170),
                   'data', jsonb_build_object('type', 'ops_alert')
               )), '[]'::jsonb),
               count(*)
        into v_tokens, v_n_tokens
        from (
            select distinct pt.token
            from public.push_tokens pt
            join public.ops_alert_recipients a on a.user_id = pt.user_id
        ) t;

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
$function$;

-- ── 3. Test alert: same dedupe ───────────────────────────────────────────────
create or replace function public.send_ops_test_alert()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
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
    from (
        select distinct pt.token
        from public.push_tokens pt
        join public.ops_alert_recipients a on a.user_id = pt.user_id
    ) t;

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
$function$;

commit;
