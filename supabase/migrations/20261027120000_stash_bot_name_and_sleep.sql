-- NOT APPLIED YET. Apply by NAME through MCP apply_migration (name: stash_bot_name_and_sleep),
-- AFTER stash_pet and stash_pet_pro_perks (it reads stash_pet_is_pro). Never `supabase db push`.
-- stash_pet_state and stash_pet_sync below are the LIVE definitions read on 27 Oct 2026
-- (pg_proc), with only the marked additions.
--
-- Stash Bot leads sign-up (owner, 26 Oct 2026; canvas "Stash Bot leads sign-up"):
--   1. A name. The person names the bot on the first onboarding screen ("Bix").
--      stash_pets.name holds it; stash_pet_set_name(text) saves it (1–16 characters,
--      trimmed; blank clears it back to "Stash Bot"). Saving a name never creates a pet
--      on its own: the app calls stash_pet_sync first.
--   2. Asleep after Pro ends. When the account is not Pro (stash_pet_is_pro false), the
--      bot is asleep: the 7-day battery clock stops, so nobody loses their bot just for
--      not paying (owner decision). asleep_since records when it was first seen asleep.
--      When Pro comes back, the clock starts again from zero (last_charged_at = now())
--      and asleep_since clears. While asleep, days_since_log stays where it was when it
--      fell asleep, at most 6, so the app never draws a sleeping bot as dying.
--      Known edge: an account that lapses and resubscribes without any sync in between is
--      never seen asleep, so the clock runs through the gap as it does today.
--
-- Additive: two nullable columns and two new functions (set_name, sleep); stash_pet_state gains 'name' and
-- 'asleep'; stash_pet_sync only changes for accounts that are not Pro, which today's app
-- never syncs (Stash Bot is Pro-only on the client), so nothing changes for anyone until
-- an app with the botOnboarding flag on starts syncing a lapsed account's bot.
--
-- Rollback:
--   re-run the stash_pet_state and stash_pet_sync definitions from pg_proc as of 27 Oct 2026
--   (the bodies below minus the "-- bot name / sleep" lines);
--   drop function public.stash_pet_set_name(text), public.stash_pet_sleep();
--   alter table public.stash_pets drop column asleep_since, drop column name;

begin;

alter table public.stash_pets
  add column if not exists name text check (name is null or char_length(name) between 1 and 16),
  add column if not exists asleep_since timestamptz;

-- ── state: + name, asleep ───────────────────────────────────────────────────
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
begin
  select * into v_pet from public.stash_pets where user_id = p_user;
  if not found then return null; end if;
  v_days := greatest(0, v_today - (v_pet.last_charged_at at time zone v_tz)::date);
  -- bot name / sleep: asleep, the clock stopped when it fell asleep and never reads as dying
  if v_pet.asleep_since is not null and v_pet.died_at is null then
    v_days := least(6, greatest(0, (v_pet.asleep_since at time zone v_tz)::date - (v_pet.last_charged_at at time zone v_tz)::date));
  end if;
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
    'asleep', v_pet.asleep_since is not null and v_pet.died_at is null   -- bot name / sleep
  );
end;
$$;

-- ── sync: the battery clock stops while asleep ──────────────────────────────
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
    update public.stash_pets set
      balance = balance + v_earned,
      lifetime = lifetime + v_earned,
      asleep_since = coalesce(asleep_since, now()),
      updated_at = now()
    where user_id = v_user;
    return public.stash_pet_state(v_user) || jsonb_build_object('earned', v_earned, 'events', v_events, 'created', v_created);
  end if;
  if v_pet.died_at is null and v_pet.asleep_since is not null then
    v_pet.last_charged_at := now();
    update public.stash_pets set asleep_since = null, last_charged_at = now(), updated_at = now() where user_id = v_user;
  end if;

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
    died_at = case when v_dead_on is not null and died_at is null then (v_dead_on::timestamp at time zone v_tz) else died_at end,
    updated_at = now()
  where user_id = v_user;

  return public.stash_pet_state(v_user) || jsonb_build_object('earned', v_earned, 'events', v_events, 'created', v_created);
end;
$$;

-- ── name ────────────────────────────────────────────────────────────────────
create or replace function public.stash_pet_set_name(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_name text := nullif(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '');
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if v_name is not null and char_length(v_name) > 16 then return jsonb_build_object('ok', false, 'error', 'too_long'); end if;
  -- letters (any script), digits, spaces and a little punctuation; no control characters or markup
  if v_name is not null and v_name !~ '^[[:alnum:] .''’-]+$' then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  update public.stash_pets set name = v_name, updated_at = now() where user_id = v_user;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  return jsonb_build_object('ok', true) || public.stash_pet_state(v_user);
end;
$$;

-- ── asleep: what Today's asleep card calls ──────────────────────────────────
-- Marks a not-Pro account's living bot asleep and returns its state, without running the
-- battery clock or paying anything. Today's card calls this, never stash_pet_sync, so an
-- app that reaches a server without this migration gets "function missing" and simply
-- shows nothing: it can never run the old clock against a lapsed account.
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
    update public.stash_pets set asleep_since = coalesce(asleep_since, now()), updated_at = now()
      where user_id = v_user and died_at is null;
  end if;
  return coalesce(public.stash_pet_state(v_user), jsonb_build_object('none', true));
end;
$$;

revoke all on function public.stash_pet_set_name(text), public.stash_pet_sleep() from public, anon;
grant execute on function public.stash_pet_set_name(text), public.stash_pet_sleep() to authenticated;

commit;
