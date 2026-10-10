-- Dedupe log for notify-runway-daily: one push per user per local calendar day.
--
-- APPLIED to production 2026-10-10 (feat/ops-visibility). Apply by NAME through the
-- Supabase MCP apply_migration (name: runway_daily_push_log), never `supabase db push`.
--
-- Companion to supabase/functions/notify-runway-daily/index.ts. The function is
-- cron'd hourly (10 * * * *) and is switched off by RUNWAY_DAILY_PUSH_ENABLED, so
-- today it sends nothing. This table + the function's local-hour window are what
-- make flipping that flag safe: without them every user with an active runway
-- would be pushed 24 times a day (audit 12.4).
--
-- ORDER: apply this BEFORE deploying the new function. A deployed function that
-- cannot find this table sends nothing (fail closed), so the wrong order is safe
-- but pointless.
--
-- Service-role only (RLS on, no policies), like split_reminder_log and
-- app_update_nudge_log.

create table if not exists public.runway_daily_push_log (
    id         uuid primary key default gen_random_uuid(),
    user_id    uuid not null references auth.users (id) on delete cascade,
    local_date date not null,                       -- the user's own calendar day (profiles.timezone)
    sent_at    timestamptz not null default now(),
    unique (user_id, local_date)
);

comment on table public.runway_daily_push_log is
    'One row per (user, local day) the daily runway push was claimed for. The unique key is the dedupe: '
    'notify-runway-daily inserts before sending and skips on 23505. A claim is deleted only when Expo '
    'rejected every message. Service role only.';

alter table public.runway_daily_push_log enable row level security;
-- No client policies: only the service role (which bypasses RLS) reads/writes.

revoke all on public.runway_daily_push_log from public, anon, authenticated;

-- 60 days of history is plenty to answer "did this user get it?"; a daily SQL job keeps the table tiny.
select cron.unschedule('prune-runway-daily-push-log')
where exists (select 1 from cron.job where jobname = 'prune-runway-daily-push-log');

select cron.schedule(
    'prune-runway-daily-push-log',
    '35 3 * * *',
    $cron$ delete from public.runway_daily_push_log where sent_at < now() - interval '60 days'; $cron$
);
