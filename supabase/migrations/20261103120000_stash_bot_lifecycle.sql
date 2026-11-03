-- NOT APPLIED YET. Apply by NAME through MCP apply_migration (name: stash_bot_lifecycle),
-- after stash_bot_name_and_sleep. Never `supabase db push`.
-- stash_pet_state, stash_pet_sync, stash_pet_sleep and stash_pet_reboot below are the LIVE
-- definitions read from pg_proc on 3 Nov 2026, with only the lines marked "-- lifecycle" added.
--
-- Owner rules, 3 Nov 2026 (docs/design/stash-bot-experience-plan-2026-11-03.md §2, §18):
--   1. Switched off. When the trial or Pro ends, a bot that has been on is SWITCHED OFF
--      (asleep_since, kept as the column name so today's app keeps reading 'asleep').
--      The moment is when the entitlement ended (profiles.access_pro_until /
--      subscription_current_period_end), not when a sync happened to notice, and never
--      before the bot was last seen on (last_on_at). After 14 days off it dies for good
--      (died_reason 'switched_off'). Pro again inside the 14 days switches it back on with
--      a fresh battery clock. A spare battery cannot save a switched-off bot.
--      A bot that has never been on (named at sign-up before any trial) just waits: no clock.
--   2. Spare battery. On day 7 with no expense the bot is DYING, not dead, if its account
--      has a spare: 3 per ACCOUNT, at most one per bot (spares_used survives a reboot,
--      spared_this_life does not). The person has 48 hours from the start of day 7 to
--      tap "Use spare battery" (stash_pet_use_spare). No tap = final death at the end of
--      the window (died_reason 'battery'). No spare left = dies on day 7, as today.
--   3. Retroactive deaths are avoided: every existing bot gets last_on_at = now() at
--      apply time, so nobody's 14-day off clock starts before this migration. The one
--      bot that is asleep at apply time starts its 14 days now.
--
-- Additive: five columns (+ user_notification_prefs.notify_stash_bot), one helper, one RPC, the care-push
-- cohort function, one ledger reason; four functions replaced.
-- Today's app ignores the new state keys. Dying bots read as dead=false, days_since_log=6 (critical, not the gravestone).
--
-- Rollback:
--   re-run stash_pet_state, stash_pet_sync, stash_pet_sleep, stash_pet_reboot from
--   20261027120000_stash_bot_name_and_sleep.sql / pg_proc as of 3 Nov 2026 (bodies below minus
--   the "-- lifecycle" lines); drop function public.stash_pet_use_spare(), public.stash_pet_off_since(uuid, timestamptz);
--   restore the ledger reason check without 'spare_battery' (20261019160000_stash_pet_goals.sql);
--   drop function public.stash_bot_care_cohort(); alter table public.user_notification_prefs drop column notify_stash_bot;
--   alter table public.stash_pets drop column last_on_at, drop column dying_since,
--     drop column spares_used, drop column spared_this_life, drop column died_reason;

begin;

alter table public.stash_pets
  add column if not exists last_on_at timestamptz,
  add column if not exists dying_since timestamptz,
  add column if not exists spares_used integer not null default 0 check (spares_used between 0 and 3),
  add column if not exists spared_this_life boolean not null default false,
  add column if not exists died_reason text check (died_reason is null or died_reason in ('battery', 'switched_off'));

-- Every existing bot has been on (Stash Bot was Pro-only until now). Start any off clock from today.
update public.stash_pets set last_on_at = now() where last_on_at is null;
update public.stash_pets set asleep_since = now() where asleep_since is not null and died_at is null;

alter table public.stash_pet_ledger drop constraint if exists stash_pet_ledger_reason_check;
alter table public.stash_pet_ledger add constraint stash_pet_ledger_reason_check
  check (reason in ('welcome', 'daily_log', 'goal_deposit', 'week_under_budget', 'purchase', 'reboot', 'gym', 'pro_daily', 'daily_goal', 'weekly_goal', 'spare_battery'));

-- ── when did this account stop being Pro? ───────────────────────────────────
-- The latest entitlement end that is not in the future, never earlier than the last
-- time the bot was seen on. Unknown = now.
create or replace function public.stash_pet_off_since(p_user uuid, p_last_on timestamptz)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select greatest(
    least(now(), coalesce((select greatest(p.access_pro_until, p.subscription_current_period_end)
                             from public.profiles p where p.id = p_user), now())),
    coalesce(p_last_on, now()));
$$;

-- ── state: + lifecycle keys ─────────────────────────────────────────────────
create or replace function public.stash_pet_state(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pet public.stash_pets;
  v_tz text := public.stash_pet_tz(p_user);
  v_today date := (now() at time zone v_tz)::date;
  v_days integer;
  v_off boolean;      -- lifecycle
  v_dying boolean;    -- lifecycle
begin
  select * into v_pet from public.stash_pets where user_id = p_user;
  if not found then return null; end if;
  v_days := greatest(0, v_today - (v_pet.last_charged_at at time zone v_tz)::date);
  -- bot name / sleep: asleep, the clock stopped when it fell asleep and never reads as dying
  if v_pet.asleep_since is not null and v_pet.died_at is null then
    v_days := least(6, greatest(0, (v_pet.asleep_since at time zone v_tz)::date - (v_pet.last_charged_at at time zone v_tz)::date));
  end if;
  v_off := v_pet.asleep_since is not null and v_pet.died_at is null and v_pet.last_on_at is not null;                -- lifecycle
  v_dying := v_pet.dying_since is not null and v_pet.died_at is null and v_pet.asleep_since is null
             and now() < v_pet.dying_since + interval '48 hours';                                                     -- lifecycle
  -- lifecycle: a dying bot reads as day 6 ('critical'), never 7: every app before this one draws 7 as the gravestone
  -- and offers a reboot, for a bot that can still be saved. The 'dying' key tells newer apps the truth.
  if v_dying then v_days := 6; end if;                                                                                -- lifecycle
  return jsonb_build_object(
    'balance', v_pet.balance,
    'lifetime', v_pet.lifetime,
    'stage', public.stash_pet_stage(v_pet.lifetime),
    'look', v_pet.look,
    'dead', v_pet.died_at is not null,
    'died_at', v_pet.died_at,
    'days_since_log', case when v_pet.died_at is not null then 7 else least(v_days, 7) end,
    'reboots', v_pet.reboots,
    'owned', coalesce((select jsonb_agg(i.item_key order by i.bought_at) from public.stash_pet_items i where i.user_id = p_user), '[]'::jsonb),
    'logged_today', exists (select 1 from public.stash_pet_ledger l where l.user_id = p_user and l.reason = 'daily_log' and l.ref = v_today::text),
    'goal_today', exists (select 1 from public.stash_pet_ledger l where l.user_id = p_user and l.reason = 'goal_deposit' and l.ref = v_today::text),
    'timezone', v_tz,
    'today', v_today,
    'habits', public.stash_pet_habits(p_user),
    'name', v_pet.name,                                   -- bot name / sleep
    'asleep', v_pet.asleep_since is not null and v_pet.died_at is null,   -- bot name / sleep
    'switched_off', v_off,                                                                                          -- lifecycle
    'off_dies_at', case when v_off then v_pet.asleep_since + interval '14 days' end,                                -- lifecycle
    'dying', v_dying,                                                                                               -- lifecycle
    'rescue_until', case when v_dying then v_pet.dying_since + interval '48 hours' end,                             -- lifecycle
    'spares_left', 3 - v_pet.spares_used,                                                                           -- lifecycle
    'can_use_spare', v_dying and not v_pet.spared_this_life and v_pet.spares_used < 3,                              -- lifecycle
    'spared_this_life', v_pet.spared_this_life,                                                                     -- lifecycle
    'died_reason', v_pet.died_reason                                                                                -- lifecycle
  );
end;
$$;

-- ── sync: switched off → dies after 14 days; day 7 → 48 h rescue window ────
create or replace function public.stash_pet_sync()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_tz text;
  v_today date;
  v_pet public.stash_pets;
  v_created boolean := false;
  v_from date;
  v_charge date;
  v_dead_on date;
  v_day date;
  v_last_ts timestamptz;
  v_earned integer := 0;
  v_rows integer;
  v_weekly numeric;
  v_week date;
  v_events jsonb := '[]'::jsonb;
  v_pro boolean;          -- bot name / sleep
  v_off timestamptz;      -- lifecycle
  v_dying timestamptz;    -- lifecycle
  v_final timestamptz;    -- lifecycle
  v_reason text;          -- lifecycle
  v_notices jsonb := '[]'::jsonb;  -- lifecycle: kept out of events, which today's app reads as payouts
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  v_tz := public.stash_pet_tz(v_user);
  v_today := (now() at time zone v_tz)::date;

  insert into public.stash_pets (user_id) values (v_user) on conflict (user_id) do nothing;
  get diagnostics v_rows = row_count;
  v_created := v_rows > 0;
  select * into v_pet from public.stash_pets where user_id = v_user for update;

  if v_created then
    insert into public.stash_pet_ledger (user_id, delta, reason, ref) values (v_user, 100, 'welcome', 'welcome')
      on conflict do nothing;
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      v_earned := v_earned + 100;
      v_events := v_events || jsonb_build_object('reason', 'welcome', 'points', 100);
    end if;
  end if;

  -- bot name / sleep: not Pro = asleep, and nothing below runs (no clock, no payouts).
  -- Pro again after a sleep = the clock starts from zero today.
  v_pro := public.stash_pet_is_pro(v_user);
  if v_pet.died_at is null and not v_pro then
    -- lifecycle: a bot that has been on is switched off from when Pro ended, and dies 14 days later.
    -- A bot that has never been on only waits.
    if v_pet.last_on_at is not null then
      v_off := coalesce(v_pet.asleep_since, public.stash_pet_off_since(v_user, v_pet.last_on_at));
      if now() >= v_off + interval '14 days' then
        v_final := v_off + interval '14 days';
        v_notices := v_notices || jsonb_build_object('reason', 'died', 'cause', 'switched_off');
      end if;
    else
      v_off := coalesce(v_pet.asleep_since, now());
    end if;
    update public.stash_pets set
      balance = balance + v_earned,
      lifetime = lifetime + v_earned,
      asleep_since = v_off,                                                        -- lifecycle
      died_at = coalesce(v_final, died_at),                                        -- lifecycle
      died_reason = case when v_final is not null then 'switched_off' else died_reason end,  -- lifecycle
      updated_at = now()
    where user_id = v_user;
    return public.stash_pet_state(v_user) || jsonb_build_object('earned', v_earned, 'events', v_events, 'created', v_created, 'lifecycle_events', v_notices);  -- lifecycle
  end if;
  if v_pet.died_at is null and v_pet.asleep_since is not null then
    v_pet.last_charged_at := now();
    v_pet.dying_since := null;                                                     -- lifecycle: back on = a fresh start
    update public.stash_pets set asleep_since = null, dying_since = null, last_charged_at = now(), updated_at = now() where user_id = v_user;
  end if;
  if v_pet.died_at is null then                                                    -- lifecycle
    update public.stash_pets set last_on_at = now() where user_id = v_user;        -- lifecycle
  end if;                                                                          -- lifecycle

  if v_pet.died_at is null then
    v_charge := (v_pet.last_charged_at at time zone v_tz)::date;
    for v_day, v_last_ts in
      select (coalesce(t.recorded_at, t.created_at) at time zone v_tz)::date as d, max(coalesce(t.recorded_at, t.created_at))
      from public.transactions t
      where t.user_id = v_user and coalesce(t.is_sample, false) = false
        and coalesce(t.recorded_at, t.created_at) > v_pet.last_charged_at
      group by 1 order by 1
    loop
      if v_day - v_charge >= 7 then v_dead_on := v_charge + 7; exit; end if;
      v_charge := v_day;
      v_pet.last_charged_at := v_last_ts;
    end loop;
    if v_dead_on is null and v_today - v_charge >= 7 then v_dead_on := v_charge + 7; end if;

    -- lifecycle: day 7 with a spare left = 48 hours to use it; otherwise the death is final.
    if v_dead_on is not null then
      if not v_pet.spared_this_life and v_pet.spares_used < 3 then
        v_dying := coalesce(v_pet.dying_since, v_dead_on::timestamp at time zone v_tz);
        if now() >= v_dying + interval '48 hours' then v_final := v_dying + interval '48 hours'; end if;
      else
        v_final := v_dead_on::timestamp at time zone v_tz;
      end if;
      if v_final is not null then
        v_reason := 'battery';
        v_notices := v_notices || jsonb_build_object('reason', 'died', 'cause', 'battery');
      elsif v_pet.dying_since is null then
        v_notices := v_notices || jsonb_build_object('reason', 'dying', 'rescue_until', v_dying + interval '48 hours');
      end if;
    end if;

    v_from := greatest((v_pet.created_at at time zone v_tz)::date, v_today - 14);
    if v_pet.reboots > 0 then
      v_from := greatest(v_from, coalesce((select (max(l.created_at) at time zone v_tz)::date from public.stash_pet_ledger l where l.user_id = v_user and l.reason = 'reboot'), v_from));
    end if;

    with days as (
      select distinct (coalesce(t.recorded_at, t.created_at) at time zone v_tz)::date as d
      from public.transactions t
      where t.user_id = v_user and coalesce(t.is_sample, false) = false
        and (coalesce(t.recorded_at, t.created_at) at time zone v_tz)::date between v_from and coalesce(v_dead_on - 1, v_today)
    ), ins as (
      insert into public.stash_pet_ledger (user_id, delta, reason, ref)
      select v_user, 10, 'daily_log', d::text from days
      on conflict do nothing returning delta
    )
    select coalesce(sum(delta), 0)::integer into v_rows from ins;
    v_earned := v_earned + v_rows;
    if v_rows > 0 then v_events := v_events || jsonb_build_object('reason', 'daily_log', 'points', v_rows); end if;

    with days as (
      select distinct (c.created_at at time zone v_tz)::date as d
      from public.goal_contributions c
      where c.contributor_id = v_user and c.amount > 0
        and (c.created_at at time zone v_tz)::date between v_from and coalesce(v_dead_on - 1, v_today)
    ), ins as (
      insert into public.stash_pet_ledger (user_id, delta, reason, ref)
      select v_user, 20, 'goal_deposit', d::text from days
      on conflict do nothing returning delta
    )
    select coalesce(sum(delta), 0)::integer into v_rows from ins;
    v_earned := v_earned + v_rows;
    if v_rows > 0 then v_events := v_events || jsonb_build_object('reason', 'goal_deposit', 'points', v_rows); end if;

    select coalesce(p.monthly_budget, 0) * 12 / 52 into v_weekly from public.profiles p where p.id = v_user;
    if coalesce(v_weekly, 0) > 0 then
      v_week := date_trunc('week', v_from::timestamp)::date;
      if v_week < v_from then v_week := v_week + 7; end if;
      while v_week + 6 < v_today and (v_dead_on is null or v_week + 6 < v_dead_on) loop
        if (select count(distinct (coalesce(t.recorded_at, t.created_at) at time zone v_tz)::date)
              from public.transactions t
              where t.user_id = v_user and coalesce(t.is_sample, false) = false
                and (coalesce(t.recorded_at, t.created_at) at time zone v_tz)::date between v_week and v_week + 6) >= 3
           and (select coalesce(sum(abs(t.amount)), 0)
              from public.transactions t
              where t.user_id = v_user and t.type = 'expense' and coalesce(t.is_sample, false) = false
                and coalesce(t.exclude_from_budget, false) = false
                and (t.created_at at time zone v_tz)::date between v_week and v_week + 6) <= v_weekly
        then
          insert into public.stash_pet_ledger (user_id, delta, reason, ref)
            values (v_user, 50, 'week_under_budget', v_week::text) on conflict do nothing;
          get diagnostics v_rows = row_count;
          if v_rows > 0 then
            v_earned := v_earned + 50;
            v_events := v_events || jsonb_build_object('reason', 'week_under_budget', 'points', 50);
          end if;
        end if;
        v_week := v_week + 7;
      end loop;
    end if;
  end if;

  update public.stash_pets set
    balance = balance + v_earned,
    lifetime = lifetime + v_earned,
    last_charged_at = v_pet.last_charged_at,
    died_at = case when v_final is not null and died_at is null then v_final else died_at end,          -- lifecycle
    died_reason = case when v_final is not null and died_at is null then v_reason else died_reason end, -- lifecycle
    dying_since = case when v_final is null then v_dying else null end,                                -- lifecycle
    updated_at = now()
  where user_id = v_user;

  return public.stash_pet_state(v_user) || jsonb_build_object('earned', v_earned, 'events', v_events, 'created', v_created, 'lifecycle_events', v_notices);  -- lifecycle
end;
$$;

-- ── sleep: the same switched-off moment as sync ─────────────────────────────
create or replace function public.stash_pet_sleep()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not public.stash_pet_is_pro(v_user) then
    update public.stash_pets set
      asleep_since = coalesce(asleep_since,                                                         -- lifecycle
        case when last_on_at is not null then public.stash_pet_off_since(v_user, last_on_at) else now() end),
      updated_at = now()
      where user_id = v_user and died_at is null;
  end if;
  return coalesce(public.stash_pet_state(v_user), jsonb_build_object('none', true));
end;
$$;

-- ── use a spare battery (the tap) ───────────────────────────────────────────
-- Safe to call twice: the second call finds the bot already rescued and uses nothing.
create or replace function public.stash_pet_use_spare()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_pet public.stash_pets;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_pet from public.stash_pets where user_id = v_user for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  if v_pet.died_at is not null then return jsonb_build_object('ok', false, 'error', 'shut_down') || public.stash_pet_state(v_user); end if;
  if v_pet.dying_since is null then
    if v_pet.spared_this_life then
      return jsonb_build_object('ok', true, 'already_rescued', true) || public.stash_pet_state(v_user);
    end if;
    return jsonb_build_object('ok', false, 'error', 'not_dying') || public.stash_pet_state(v_user);
  end if;
  if v_pet.asleep_since is not null or not public.stash_pet_is_pro(v_user) then
    return jsonb_build_object('ok', false, 'error', 'pro_required') || public.stash_pet_state(v_user);
  end if;
  if now() >= v_pet.dying_since + interval '48 hours' then
    return jsonb_build_object('ok', false, 'error', 'too_late') || public.stash_pet_state(v_user);
  end if;
  if v_pet.spared_this_life or v_pet.spares_used >= 3 then
    return jsonb_build_object('ok', false, 'error', 'no_spare') || public.stash_pet_state(v_user);
  end if;

  update public.stash_pets set
    spares_used = spares_used + 1,
    spared_this_life = true,
    dying_since = null,
    last_charged_at = now(),
    last_on_at = now(),
    updated_at = now()
  where user_id = v_user;
  insert into public.stash_pet_ledger (user_id, delta, reason, ref)
    values (v_user, 0, 'spare_battery', (v_pet.spares_used + 1)::text) on conflict do nothing;

  return jsonb_build_object('ok', true, 'spares_left', 3 - (v_pet.spares_used + 1)) || public.stash_pet_state(v_user);
end;
$$;

-- ── reboot: a new bot can be saved once again (if the account has spares) ───
create or replace function public.stash_pet_reboot()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_pet public.stash_pets;
  v_items integer;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_pet from public.stash_pets where user_id = v_user for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  if v_pet.died_at is null then return jsonb_build_object('ok', false, 'error', 'not_shut_down') || public.stash_pet_state(v_user); end if;

  perform public.stash_bot_ensure_life(v_user);

  insert into public.stash_pet_ledger (user_id, delta, reason, ref)
    values (v_user, -v_pet.balance, 'reboot', (v_pet.reboots + 1)::text);
  delete from public.stash_pet_items i
   using public.stash_pet_catalog c
   where i.user_id = v_user and c.item_key = i.item_key and c.active;
  get diagnostics v_items = row_count;
  if to_regclass('public.stash_pet_workouts') is not null then
    execute 'delete from public.stash_pet_workouts where user_id = $1' using v_user;
  end if;
  update public.stash_pets set
    balance = 0, lifetime = 0, look = '{}'::jsonb, died_at = null, last_charged_at = now(),
    reboots = reboots + 1, updated_at = now(),
    died_reason = null, dying_since = null, spared_this_life = false, asleep_since = null,  -- lifecycle
    last_on_at = case when public.stash_pet_is_pro(v_user) then now() end                   -- lifecycle: a new bot rebooted off Pro has never been on
  where user_id = v_user;

  insert into public.stash_bot_lives (user_id, life_no)
  values (v_user, coalesce((select max(life_no) from public.stash_bot_lives where user_id = v_user), 0) + 1);

  return jsonb_build_object('ok', true, 'points_lost', v_pet.balance, 'items_lost', v_items) || public.stash_pet_state(v_user);
end;
$$;

revoke all on function public.stash_pet_off_since(uuid, timestamptz), public.stash_pet_use_spare() from public, anon;
grant execute on function public.stash_pet_use_spare() to authenticated;

-- ── care pushes: who is due a warning (supabase/functions/stash-bot-care-push) ──
-- Opt-out on the row-RLS prefs table (default on). The toggle is "Stash Bot" in Profile → Notifications.
alter table public.user_notification_prefs add column if not exists notify_stash_bot boolean not null default true;

-- One row per bot that may need a warning, READ-ONLY: it never runs stash_pet_sync. The battery
-- clock below is the same walk stash_pet_sync does (a 7-day gap between logs = day 7), so a bot
-- nobody has opened is still seen as dying. Only bots with a push token and the pref on. Uses now()
-- (stash_pet_off_since does too), so call it at the real time.
--   state 'alive'  days_idle = local days since the last charge, ref_date = that charge day
--   state 'dying'  day 7 with a spare waiting, inside the 48 hours; ref_date = day 7, rescue_until set
--   state 'off'    switched off (had been on, not Pro); days_idle = local days since it went off,
--                  ref_date = the day it went off, off_dies_at set
-- A dead bot, a bot past its window, a bot that has never been on and an off bot past day 14 are left out.
create or replace function public.stash_bot_care_cohort()
returns table (
  user_id uuid, bot_name text, language text, tz text, local_hour integer, local_today date,
  state text, days_idle integer, ref_date date, rescue_until timestamptz, off_dies_at timestamptz,
  spare_waiting boolean, pushed_today boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r public.stash_pets;
  v_tz text;
  v_today date;
  v_charge date;
  v_dead_on date;
  v_day date;
  v_off timestamptz;
  v_dying timestamptz;
begin
  for r in
    select p.* from public.stash_pets p
    where p.died_at is null
      and exists (select 1 from public.push_tokens t where t.user_id = p.user_id)
      and coalesce((select n.notify_stash_bot from public.user_notification_prefs n where n.user_id = p.user_id), true)
  loop
    v_tz := public.stash_pet_tz(r.user_id);
    v_today := (now() at time zone v_tz)::date;
    user_id := r.user_id;
    bot_name := coalesce(r.name, 'Stash Bot');
    language := (select pr.language from public.profiles pr where pr.id = r.user_id);
    tz := v_tz;
    local_hour := extract(hour from (now() at time zone v_tz))::integer;
    local_today := v_today;
    spare_waiting := not r.spared_this_life and r.spares_used < 3;
    pushed_today := exists (
      select 1 from public.lifecycle_messages m
      where m.user_id = r.user_id and m.channel = 'push' and m.touch_key like 'stash_bot:%'
        and (m.sent_at at time zone v_tz)::date = v_today);
    rescue_until := null;
    off_dies_at := null;

    if not public.stash_pet_is_pro(r.user_id) then
      if r.last_on_at is null then continue; end if;   -- never been on: it only waits
      v_off := coalesce(r.asleep_since, public.stash_pet_off_since(r.user_id, r.last_on_at));
      if now() >= v_off + interval '14 days' then continue; end if;
      state := 'off';
      ref_date := (v_off at time zone v_tz)::date;
      days_idle := v_today - ref_date;
      off_dies_at := v_off + interval '14 days';
      return next;
      continue;
    end if;

    v_charge := (r.last_charged_at at time zone v_tz)::date;
    v_dead_on := null;
    for v_day in
      select distinct (coalesce(t.recorded_at, t.created_at) at time zone v_tz)::date
      from public.transactions t
      where t.user_id = r.user_id and coalesce(t.is_sample, false) = false
        and coalesce(t.recorded_at, t.created_at) > r.last_charged_at
      order by 1
    loop
      if v_day - v_charge >= 7 then v_dead_on := v_charge + 7; exit; end if;
      v_charge := v_day;
    end loop;
    if v_dead_on is null and v_today - v_charge >= 7 then v_dead_on := v_charge + 7; end if;

    if v_dead_on is not null then
      if not spare_waiting then continue; end if;      -- no spare: it died on day 7, nothing to warn about
      v_dying := coalesce(r.dying_since, v_dead_on::timestamp at time zone v_tz);
      if now() >= v_dying + interval '48 hours' then continue; end if;
      state := 'dying';
      days_idle := 7;
      ref_date := v_dead_on;
      rescue_until := v_dying + interval '48 hours';
    else
      state := 'alive';
      days_idle := v_today - v_charge;
      ref_date := v_charge;
    end if;
    return next;
  end loop;
end;
$$;
revoke all on function public.stash_bot_care_cohort() from public, anon, authenticated;
grant execute on function public.stash_bot_care_cohort() to service_role;

commit;
