-- AI telemetry + Atlas quota refund
-- Part of the 2026-09-02 AI response audit fixes.
--
--   ai_calls     one row per model call from any edge function (service role writes)
--   ai_feedback  thumbs up/down on a reply, written by the client (RLS: own rows)
--   refund_atlas_message(uuid)  gives back one free-tier Atlas message when the
--                               reply failed after consume_atlas_message ran.
--
-- STAGED — apply only after explicit go. Then: NOTIFY pgrst, 'reload schema';

create table if not exists public.ai_calls (
    id            bigint generated always as identity primary key,
    created_at    timestamptz not null default now(),
    user_id       uuid null references auth.users(id) on delete set null,
    action        text not null,
    model         text not null,
    provider      text not null default 'gemini',
    latency_ms    integer not null,
    ok            boolean not null,
    error_class   text null,
    fallback_used boolean not null default false,
    parse_ok      boolean null,
    prompt_chars  integer null,
    output_chars  integer null,
    input_tokens  integer null,
    output_tokens integer null,
    meta          jsonb null
);
create index if not exists ai_calls_created_at_idx on public.ai_calls (created_at desc);
create index if not exists ai_calls_action_created_idx on public.ai_calls (action, created_at desc);
create index if not exists ai_calls_errors_idx on public.ai_calls (created_at desc) where ok = false;

alter table public.ai_calls enable row level security;
-- No client policies on purpose: service role writes, dashboards read via SQL.
revoke all on public.ai_calls from anon, authenticated;

comment on table public.ai_calls is 'One row per AI model call (gemini-proxy, analyze-bank-statement, whisper-stt, tts-stream). Service-role only.';

-- Retention: keep 90 days (pg_cron job, mirrors the existing retention crons).
do $$
begin
    if exists (select 1 from pg_extension where extname = 'pg_cron') then
        perform cron.schedule(
            'ai_calls_retention_90d',
            '17 3 * * *',
            $cron$ delete from public.ai_calls where created_at < now() - interval '90 days' $cron$
        );
    end if;
exception when others then
    raise notice 'ai_calls retention cron not scheduled: %', sqlerrm;
end $$;

create table if not exists public.ai_feedback (
    id          bigint generated always as identity primary key,
    created_at  timestamptz not null default now(),
    user_id     uuid not null references auth.users(id) on delete cascade,
    surface     text not null check (surface in ('atlas_chat', 'ai_whisper', 'solon_call', 'tax_chat', 'statement')),
    -- Client-side id of the reply (chat_history.id when available, else a local uuid).
    reply_ref   text null,
    rating      smallint not null check (rating in (-1, 1)),
    reason      text null check (reason is null or length(reason) <= 500),
    -- First 500 chars of the reply so a rating is reviewable without joining chat_history.
    reply_excerpt text null check (reply_excerpt is null or length(reply_excerpt) <= 500)
);
create index if not exists ai_feedback_created_idx on public.ai_feedback (created_at desc);
create unique index if not exists ai_feedback_user_reply_idx on public.ai_feedback (user_id, surface, reply_ref) where reply_ref is not null;

alter table public.ai_feedback enable row level security;
revoke all on public.ai_feedback from anon;
grant select, insert, update on public.ai_feedback to authenticated;

drop policy if exists ai_feedback_own_select on public.ai_feedback;
create policy ai_feedback_own_select on public.ai_feedback for select to authenticated using (user_id = auth.uid());
drop policy if exists ai_feedback_own_insert on public.ai_feedback;
create policy ai_feedback_own_insert on public.ai_feedback for insert to authenticated with check (user_id = auth.uid());
drop policy if exists ai_feedback_own_update on public.ai_feedback;
create policy ai_feedback_own_update on public.ai_feedback for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

comment on table public.ai_feedback is 'Thumbs up/down on AI replies. Users see and write only their own rows.';

-- Refund one Atlas free-tier message. Mirrors consume_atlas_message (live def
-- pulled 2026-09-02): the counter is profiles.atlas_messages_this_month with a
-- rolling 24h window in atlas_messages_reset_at. Only decrements inside a live
-- window and never below zero. Service role only.
create or replace function public.refund_atlas_message(p_user_id uuid)
returns table(refunded boolean, used integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
    v_count integer;
    v_reset timestamptz;
begin
    if p_user_id is null then
        return query select false, 0; return;
    end if;

    select coalesce(atlas_messages_this_month, 0), atlas_messages_reset_at
      into v_count, v_reset
      from profiles where id = p_user_id for update;

    if not found or v_count <= 0 or v_reset is null or now() >= v_reset then
        return query select false, coalesce(v_count, 0); return;
    end if;

    update profiles set atlas_messages_this_month = v_count - 1 where id = p_user_id;
    return query select true, v_count - 1;
end;
$function$;

revoke all on function public.refund_atlas_message(uuid) from public, anon, authenticated;
grant execute on function public.refund_atlas_message(uuid) to service_role;
