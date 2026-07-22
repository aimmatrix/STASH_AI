-- Stash Points: server-authoritative rewards system (2026-07-22 overnight batch).
--
-- *** STAGED — NOT APPLIED. Do not auto-apply; Ammad fires this explicitly. ***
-- The client ships dormant-safe: every read/RPC call degrades silently until
-- this migration is live (same pattern as the hourly pay check-in feature).
--
-- PRE-APPLY CHECKLIST (do these AT apply time):
--   1. Re-pull the LIVE guard_profile_entitlement_columns body
--      (pg_get_functiondef) and reconcile the column list below — the body
--      here is a 2026-07-22 snapshot; a full CREATE OR REPLACE would silently
--      drop any entitlement column added live since then.
--   2. pg_cron on Supabase is normally enabled via the dashboard into the
--      `extensions` schema; if `create extension` errors, enable it there and
--      re-run just the cron block (it is unschedule-guarded).
--
-- Design principles (anti-fraud is the core requirement):
--   * The client can NEVER write points. All awarding happens in SECURITY
--     DEFINER functions/triggers with per-event idempotency (unique dedupe
--     keys) and daily caps. The ledger is append-only.
--   * Earning favours signals that are hard to fake (nightly Money Form score,
--     server-validated referrals) and caps the fakeable ones (logging
--     transactions, goal top-ups) at small daily amounts so grinding fake data
--     is pointless.
--   * Redemptions are atomic (row lock -> balance check -> deduct -> fulfil).
--     Gift cards are fulfilled MANUALLY from point_redemptions (status
--     'pending'), so there is always a human gate before money leaves.
--   * Free Pro week reuses the referral entitlement pattern: a server-only
--     points_pro_until marker + a BEFORE UPDATE protect trigger, so billing
--     webhooks can't erase the reward and clients can't self-grant it.
--
-- Earning table (all UTC-day based):
--   daily_checkin           +5 /day        client RPC, 1/day
--   streak_bonus            +50            every 7th consecutive check-in day
--   transaction_logged      +2, max 5/day  trigger on transactions insert
--   goal_contribution       +25, 1/day     trigger on goals.current_amount increase >= 5
--   money_form_good         +15 /day       trigger when nightly money_form_score >= 70
--   referral                +200           trigger when a referral is granted (referrer)
--   first_statement_import  +50 once       client RPC, server-validated
--   decay                   -10 /day       cron: inactive > 3 days, until balance 0
--
-- Redemptions:
--   pro_week   1000 pts -> 7 days Pro (server-granted window, instant)
--   amazon_5   2500 pts -> $5/£5 Amazon gift card (manual fulfilment, 30-day cooldown)

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.user_points (
    user_id           uuid primary key references public.profiles(id) on delete cascade,
    balance           integer not null default 0 check (balance >= 0),
    lifetime_earned   integer not null default 0,
    current_streak    integer not null default 0,
    last_checkin_date date,
    updated_at        timestamptz not null default now()
);

alter table public.user_points enable row level security;

create policy "user_points_select" on public.user_points
    for select to authenticated using (user_id = auth.uid());
-- No INSERT/UPDATE/DELETE policies: writes happen only inside definer functions.

create table if not exists public.point_events (
    id         uuid primary key default gen_random_uuid(),
    user_id    uuid not null references public.profiles(id) on delete cascade,
    event_type text not null check (event_type in (
        'daily_checkin', 'streak_bonus', 'transaction_logged',
        'goal_contribution', 'money_form_good', 'referral',
        'first_statement_import', 'decay', 'redemption'
    )),
    points     integer not null,
    dedupe_key text not null,
    metadata   jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    constraint point_events_dedupe unique (user_id, event_type, dedupe_key)
);

create index if not exists point_events_user_recent
    on public.point_events (user_id, created_at desc);

alter table public.point_events enable row level security;

create policy "point_events_select" on public.point_events
    for select to authenticated using (user_id = auth.uid());

create table if not exists public.point_redemptions (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid not null references public.profiles(id) on delete cascade,
    reward_type  text not null check (reward_type in ('pro_week', 'amazon_5')),
    points_spent integer not null check (points_spent > 0),
    status       text not null default 'pending'
                 check (status in ('pending', 'fulfilled', 'rejected')),
    fulfilled_at timestamptz,
    note         text,
    created_at   timestamptz not null default now()
);

create index if not exists point_redemptions_user
    on public.point_redemptions (user_id, created_at desc);

alter table public.point_redemptions enable row level security;

create policy "point_redemptions_select" on public.point_redemptions
    for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 2. profiles.points_pro_until (server-only Pro window marker, referral pattern)
-- ---------------------------------------------------------------------------

alter table public.profiles
    add column if not exists points_pro_until timestamptz;

-- Extend the entitlement guard. IMPORTANT: this body is based on the LIVE
-- pg_get_functiondef pulled 2026-07-22 (includes complaint_free_used columns
-- that are NOT in the local referral_pro_window_protection.sql file) — only
-- the points_pro_until line is new.
create or replace function public.guard_profile_entitlement_columns()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  if current_user in ('authenticated', 'anon') then
    new.is_pro                          := old.is_pro;
    new.subscription_status             := old.subscription_status;
    new.subscription_current_period_end := old.subscription_current_period_end;
    new.subscription_tier               := old.subscription_tier;
    new.subscription_expires_at         := old.subscription_expires_at;
    new.solon_free_call_used            := old.solon_free_call_used;
    new.solon_free_call_used_at         := old.solon_free_call_used_at;
    new.referral_pro_until              := old.referral_pro_until;
    new.referred_by                     := old.referred_by;
    new.referral_reward_granted_at      := old.referral_reward_granted_at;
    new.complaint_free_used             := old.complaint_free_used;
    new.complaint_free_used_at          := old.complaint_free_used_at;
    new.points_pro_until                := old.points_pro_until;
  end if;
  return new;
end;
$function$;

-- Preserve an active points Pro window against later entitlement writes
-- (mirrors protect_referral_pro_window; separate trigger keeps both windows
-- independent and NULL-inert).
create or replace function public.protect_points_pro_window()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.points_pro_until is not null and new.points_pro_until > now() then
    new.is_pro := true;
    new.subscription_current_period_end :=
      greatest(coalesce(new.subscription_current_period_end, new.points_pro_until), new.points_pro_until);
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_points_pro_window on public.profiles;
create trigger trg_protect_points_pro_window
    before update on public.profiles
    for each row execute function public.protect_points_pro_window();

-- ---------------------------------------------------------------------------
-- 3. Core award primitive (internal only — EXECUTE revoked from clients)
-- ---------------------------------------------------------------------------

create or replace function public.points_award(
    p_user_id uuid,
    p_event_type text,
    p_points integer,
    p_dedupe_key text,
    p_metadata jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
    v_inserted boolean := false;
begin
    if p_user_id is null or p_points = 0 then
        return false;
    end if;

    insert into public.point_events (user_id, event_type, points, dedupe_key, metadata)
    values (p_user_id, p_event_type, p_points, p_dedupe_key, coalesce(p_metadata, '{}'::jsonb))
    on conflict (user_id, event_type, dedupe_key) do nothing;
    v_inserted := found;

    if not v_inserted then
        return false;
    end if;

    insert into public.user_points (user_id, balance, lifetime_earned)
    values (p_user_id, greatest(p_points, 0), greatest(p_points, 0))
    on conflict (user_id) do update
        set balance = greatest(public.user_points.balance + p_points, 0),
            lifetime_earned = public.user_points.lifetime_earned + greatest(p_points, 0),
            updated_at = now();

    return true;
end;
$$;

revoke all on function public.points_award(uuid, text, integer, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Client RPC: daily check-in (+5, streak bonus +50 every 7th day)
-- ---------------------------------------------------------------------------

create or replace function public.points_daily_checkin()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
    v_user uuid := auth.uid();
    v_today date := (now() at time zone 'utc')::date;
    v_row public.user_points;
    v_streak integer := 1;
    v_bonus boolean := false;
begin
    if v_user is null then
        return jsonb_build_object('ok', false, 'status', 'unauthenticated');
    end if;

    insert into public.user_points (user_id) values (v_user)
    on conflict (user_id) do nothing;

    select * into v_row from public.user_points where user_id = v_user for update;

    if v_row.last_checkin_date = v_today then
        return jsonb_build_object('ok', true, 'status', 'already_checked_in',
            'balance', v_row.balance, 'streak', v_row.current_streak);
    end if;

    if v_row.last_checkin_date = v_today - 1 then
        v_streak := v_row.current_streak + 1;
    end if;

    perform public.points_award(v_user, 'daily_checkin', 5, v_today::text,
        jsonb_build_object('streak', v_streak));

    if v_streak % 7 = 0 then
        v_bonus := public.points_award(v_user, 'streak_bonus', 50, v_today::text,
            jsonb_build_object('streak', v_streak));
    end if;

    update public.user_points
       set current_streak = v_streak,
           last_checkin_date = v_today,
           updated_at = now()
     where user_id = v_user;

    select * into v_row from public.user_points where user_id = v_user;
    return jsonb_build_object('ok', true, 'status', 'awarded',
        'points', 5 + case when v_bonus then 50 else 0 end,
        'streak', v_streak, 'streak_bonus', v_bonus, 'balance', v_row.balance);
end;
$$;

grant execute on function public.points_daily_checkin() to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Trigger: transaction logged (+2, max 5 awards/day, goal mirrors excluded)
-- ---------------------------------------------------------------------------

create or replace function public.points_on_transaction_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
    v_actor uuid := auth.uid();
    v_today_count integer;
begin
    -- Only reward real, user-initiated logs: the audit mirror rows written by
    -- goal top-ups (category 'Goal') would double-dip with goal_contribution.
    if v_actor is null or v_actor <> new.user_id then
        return new;
    end if;
    if coalesce(new.category, '') = 'Goal' or coalesce(new.amount, 0) = 0 then
        return new;
    end if;

    select count(*) into v_today_count
      from public.point_events
     where user_id = new.user_id
       and event_type = 'transaction_logged'
       and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';

    if v_today_count < 5 then
        perform public.points_award(new.user_id, 'transaction_logged', 2, 'txn:' || new.id::text);
    end if;

    return new;
exception when others then
    -- Points are cosmetic; they must NEVER abort the user's real
    -- transaction insert (timeout, deadlock, future schema drift...).
    return new;
end;
$$;

drop trigger if exists trg_points_on_transaction_insert on public.transactions;
create trigger trg_points_on_transaction_insert
    after insert on public.transactions
    for each row execute function public.points_on_transaction_insert();

-- ---------------------------------------------------------------------------
-- 6. Trigger: goal top-up (+25 when current_amount rises by >= 5, once/day)
-- ---------------------------------------------------------------------------

create or replace function public.points_on_goal_progress()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
    v_actor uuid := auth.uid();
begin
    -- v_actor (not goal owner): on shared goals the CONTRIBUTOR earns the
    -- points. Service-role/cron updates (auth.uid() null) never award.
    if v_actor is null then
        return new;
    end if;
    if new.current_amount - old.current_amount >= 5 then
        perform public.points_award(v_actor, 'goal_contribution', 25,
            ((now() at time zone 'utc')::date)::text,
            jsonb_build_object('goal_id', new.id));
    end if;
    return new;
exception when others then
    -- Never abort a real goal top-up over a points hiccup.
    return new;
end;
$$;

drop trigger if exists trg_points_on_goal_progress on public.goals;
create trigger trg_points_on_goal_progress
    after update of current_amount on public.goals
    for each row
    when (new.current_amount > old.current_amount)
    execute function public.points_on_goal_progress();

-- ---------------------------------------------------------------------------
-- 7. Trigger: Money Form score >= 70 on the nightly refresh (+15/day)
--    Hard to fake: the score is computed server-side from learned baselines.
--    If the score drops below 70, no award that day — exactly the asked-for
--    "at a certain level to achieve points and if it drops they don't".
-- ---------------------------------------------------------------------------

create or replace function public.points_on_money_form_update()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
    if new.money_form_score is not null and new.money_form_score >= 70 then
        perform public.points_award(new.user_id, 'money_form_good', 15,
            ((now() at time zone 'utc')::date)::text,
            jsonb_build_object('score', new.money_form_score));
    end if;
    return new;
exception when others then
    -- Never abort the personality engine's write over a points hiccup.
    return new;
end;
$$;

drop trigger if exists trg_points_on_money_form on public.financial_personality;
create trigger trg_points_on_money_form
    after insert or update of money_form_score on public.financial_personality
    for each row execute function public.points_on_money_form_update();

-- ---------------------------------------------------------------------------
-- 8. Trigger: referral granted (+200 to the referrer; rides on the existing
--    server-validated redeem_referral flow — no edit to that live function)
-- ---------------------------------------------------------------------------

create or replace function public.points_on_referral_granted()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
    if new.referred_by is not null and old.referred_by is null then
        perform public.points_award(new.referred_by, 'referral', 200,
            'referral:' || new.id::text,
            jsonb_build_object('referred_user', new.id));
    end if;
    return new;
exception when others then
    -- Never abort redeem_referral's entitlement write over a points hiccup.
    return new;
end;
$$;

drop trigger if exists trg_points_on_referral_granted on public.profiles;
create trigger trg_points_on_referral_granted
    after update of referred_by on public.profiles
    for each row execute function public.points_on_referral_granted();

-- ---------------------------------------------------------------------------
-- 9. Client RPC: first statement import (+50 once, server-validated)
-- ---------------------------------------------------------------------------

create or replace function public.points_first_statement_import()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
    v_user uuid := auth.uid();
    v_valid boolean;
    v_awarded boolean;
begin
    if v_user is null then
        return jsonb_build_object('ok', false, 'status', 'unauthenticated');
    end if;

    -- Server-side proof an AI import actually happened for this user.
    select exists (
        select 1 from public.recurring_payments
         where user_id = v_user and source = 'ai_detected'
    ) or exists (
        select 1 from public.profiles
         where id = v_user and budget_limits is not null
    ) into v_valid;

    if not v_valid then
        return jsonb_build_object('ok', false, 'status', 'not_validated');
    end if;

    v_awarded := public.points_award(v_user, 'first_statement_import', 50, 'first_import');
    return jsonb_build_object('ok', true,
        'status', case when v_awarded then 'awarded' else 'already_awarded' end);
end;
$$;

grant execute on function public.points_first_statement_import() to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Decay: inactive > 3 days loses 10/day until 0 (cron, set-based)
-- ---------------------------------------------------------------------------

create or replace function public.points_decay_inactive()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
    v_count integer := 0;
    r record;
begin
    for r in
        select up.user_id, up.balance
          from public.user_points up
          join public.profiles p on p.id = up.user_id
         where up.balance > 0
           and p.last_active_at is not null
           and p.last_active_at < now() - interval '3 days'
    loop
        if public.points_award(r.user_id, 'decay', -least(10, r.balance),
            ((now() at time zone 'utc')::date)::text) then
            v_count := v_count + 1;
        end if;
    end loop;
    return v_count;
end;
$$;

revoke all on function public.points_decay_inactive() from public, anon, authenticated;

-- Daily at 03:20 UTC (after the nightly personality engine).
create extension if not exists pg_cron;
do $do$
begin
    perform cron.unschedule('points-decay');
exception when others then
    null; -- job didn't exist yet — fine
end
$do$;
select cron.schedule('points-decay', '20 3 * * *', $$select public.points_decay_inactive();$$);

-- ---------------------------------------------------------------------------
-- 11. Client RPC: redeem (atomic; pro_week instant, amazon_5 manual + cooldown)
-- ---------------------------------------------------------------------------

create or replace function public.points_redeem(p_reward text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
    v_user uuid := auth.uid();
    v_cost integer;
    v_row public.user_points;
    v_is_pro boolean;
    v_pro_until timestamptz;
    v_redemption_id uuid;
begin
    if v_user is null then
        return jsonb_build_object('ok', false, 'status', 'unauthenticated');
    end if;

    v_cost := case p_reward
        when 'pro_week' then 1000
        when 'amazon_5' then 2500
        else null
    end;
    if v_cost is null then
        return jsonb_build_object('ok', false, 'status', 'invalid_reward');
    end if;

    select * into v_row from public.user_points where user_id = v_user for update;
    if v_row.user_id is null or v_row.balance < v_cost then
        return jsonb_build_object('ok', false, 'status', 'insufficient_points',
            'balance', coalesce(v_row.balance, 0), 'cost', v_cost);
    end if;

    if p_reward = 'pro_week' then
        -- Only block when the user is in a genuinely ACTIVE Pro window —
        -- a stale is_pro=true with an expired period must not eat the reward.
        select coalesce(is_pro, false)
               and coalesce(subscription_current_period_end, now() - interval '1 second') > now()
          into v_is_pro
          from public.profiles where id = v_user;
        if coalesce(v_is_pro, false) then
            return jsonb_build_object('ok', false, 'status', 'already_pro');
        end if;
    end if;

    if p_reward = 'amazon_5' then
        if exists (
            select 1 from public.point_redemptions
             where user_id = v_user and reward_type = 'amazon_5'
               and created_at > now() - interval '30 days'
        ) then
            return jsonb_build_object('ok', false, 'status', 'cooldown');
        end if;
    end if;

    -- Deduct (ledger + balance) — dedupe key is unique per redemption row.
    v_redemption_id := gen_random_uuid();
    perform public.points_award(v_user, 'redemption', -v_cost,
        'redemption:' || v_redemption_id::text,
        jsonb_build_object('reward', p_reward));

    insert into public.point_redemptions (id, user_id, reward_type, points_spent, status, fulfilled_at)
    values (
        v_redemption_id, v_user, p_reward, v_cost,
        case when p_reward = 'pro_week' then 'fulfilled' else 'pending' end,
        case when p_reward = 'pro_week' then now() else null end
    );

    if p_reward = 'pro_week' then
        v_pro_until := now() + interval '7 days';
        update public.profiles
           set is_pro = true,
               subscription_status = 'active',
               subscription_tier = 'pro',
               points_pro_until = greatest(coalesce(points_pro_until, now()), v_pro_until),
               subscription_current_period_end =
                   greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
         where id = v_user;
        return jsonb_build_object('ok', true, 'status', 'granted',
            'reward', p_reward, 'pro_until', v_pro_until,
            'balance', v_row.balance - v_cost);
    end if;

    return jsonb_build_object('ok', true, 'status', 'pending_fulfilment',
        'reward', p_reward, 'redemption_id', v_redemption_id,
        'balance', v_row.balance - v_cost);
end;
$$;

grant execute on function public.points_redeem(text) to authenticated;
