-- NOT APPLIED YET. Apply by NAME through MCP apply_migration (name: stash_pet_goals),
-- AFTER every earlier stash_pet / stash_bot migration. Never `supabase db push`.
--
-- Stash Bot goals (owner request 2026-10-19): "it's not every day that people spend
-- money", so the only daily way to earn should not be logging a purchase. Two new
-- ways to earn Stash Bucks (the points, renamed on screen only):
--
--   Today's goal   one goal a day, a different one each day, +15. Most of them need
--                  no spending at all. The goals go round in a fixed order of five, so
--                  the same goal never comes up two days running:
--                    pat    give Stash Bot a pat (stroke its head in the app)
--                    log    log something you spent
--                    dress  change what Stash Bot is wearing
--                    gym    take Stash Bot to the gym (a Baby has no arms yet: pat)
--                    goal   put money into a savings goal
--   This week      two goals for the Mon-Sun week, paid the moment they are done:
--                    daily4  finish 4 of this week's daily goals          +40
--                  and one that changes each week:
--                    log3    log spending on 3 different days             +30
--                    gym3    go to the gym on 3 days (a Baby: log3)       +30
--                    goal1   add money to a savings goal                  +30
--                  (staying under budget for the week, +50 on Monday, is unchanged.)
--
-- The existing +10 a day for logging and +20 for a goal deposit still pay as before.
-- Points stay SERVER-AUTHORITATIVE. log, goal and gym are read from the user's own rows.
-- pat and dress happen only on the phone, so the app claims them through this
-- function; a claim only counts on the day that goal is today's goal, at most once,
-- and pays 15. Every payout is a ledger row unique per (user, reason, ref):
--   daily_goal   ref = the local day        (2026-10-19)
--   weekly_goal  ref = week start ':' goal  (2026-10-19:daily4)
-- A shut-down bot earns nothing. After a reboot only daily goals finished by the new
-- bot count toward daily4.
--
-- stash_pet_goals(p_claim text default null) → {
--   ok, earned, events: [{ reason, points, goal }],
--   today: { day, goal, points, done },
--   week:  { start, goals: [{ goal, progress, target, points, done }] }
-- }
--
-- Rollback:
--   drop function public.stash_pet_goals(text), public.stash_pet_week_goals(date, text),
--     public.stash_pet_daily_goal(date, text), public.stash_pet_goal_progress(uuid, text, date, date, text);
--   drop table public.stash_pet_goal_claims;
--   delete from public.stash_pet_ledger where reason in ('daily_goal', 'weekly_goal');  -- only if the points should go too
--   restore the ledger reason check without them (see 20261019120000_stash_pet_pro_perks.sql).

alter table public.stash_pet_ledger drop constraint if exists stash_pet_ledger_reason_check;
alter table public.stash_pet_ledger add constraint stash_pet_ledger_reason_check
  check (reason in ('welcome', 'daily_log', 'goal_deposit', 'week_under_budget', 'purchase', 'reboot', 'gym', 'pro_daily', 'daily_goal', 'weekly_goal'));

-- What the phone saw happen (a pat, a new outfit) on the day it was the goal. No client access.
create table if not exists public.stash_pet_goal_claims (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  goal text not null check (goal in ('pat', 'dress')),
  created_at timestamptz not null default now(),
  primary key (user_id, day, goal)
);
alter table public.stash_pet_goal_claims enable row level security;
revoke all on table public.stash_pet_goal_claims from public, anon, authenticated;

-- Today's goal for a local day. Day 0 is Monday 5 January 2026; the five go round in order.
create or replace function public.stash_pet_daily_goal(p_day date, p_stage text)
returns text language sql immutable set search_path = public as $$
  select case when g = 'gym' and p_stage = 'baby' then 'pat' else g end
  from (select (array['pat', 'log', 'dress', 'gym', 'goal'])[1 + (((p_day - date '2026-01-05') % 5) + 5) % 5] as g) s;
$$;

-- This week's goals for the Monday the week starts on: daily4, then one that changes each week.
create or replace function public.stash_pet_week_goals(p_week date, p_stage text)
returns text[] language sql immutable set search_path = public as $$
  select array['daily4', case when g = 'gym3' and p_stage = 'baby' then 'log3' else g end]
  from (select (array['log3', 'gym3', 'goal1'])[1 + ((((p_week - date '2026-01-05') / 7) % 3) + 3) % 3] as g) s;
$$;

-- How far along a goal is between two local days (inclusive). Internal.
create or replace function public.stash_pet_goal_progress(p_user uuid, p_goal text, p_from date, p_to date, p_tz text)
returns integer language plpgsql stable security definer set search_path = public as $$
declare
  v_since timestamptz;
begin
  case p_goal
    when 'log', 'log3' then
      return (select count(distinct (coalesce(t.recorded_at, t.created_at) at time zone p_tz)::date)
        from public.transactions t
        where t.user_id = p_user and coalesce(t.is_sample, false) = false
          and (coalesce(t.recorded_at, t.created_at) at time zone p_tz)::date between p_from and p_to);
    when 'goal', 'goal1' then
      return (select count(distinct (c.created_at at time zone p_tz)::date)
        from public.goal_contributions c
        where c.contributor_id = p_user and c.amount > 0
          and (c.created_at at time zone p_tz)::date between p_from and p_to);
    when 'gym', 'gym3' then
      return (select count(*) from public.stash_pet_ledger l
        where l.user_id = p_user and l.reason = 'gym' and l.ref ~ '^\d{4}-\d{2}-\d{2}$' and l.ref::date between p_from and p_to);
    when 'pat', 'dress' then
      return (select count(*) from public.stash_pet_goal_claims g
        where g.user_id = p_user and g.goal = p_goal and g.day between p_from and p_to);
    when 'daily4' then
      -- only what this bot did: daily goals from before a reboot don't count
      select max(l.created_at) into v_since from public.stash_pet_ledger l where l.user_id = p_user and l.reason = 'reboot';
      return (select count(*) from public.stash_pet_ledger l
        where l.user_id = p_user and l.reason = 'daily_goal' and l.ref ~ '^\d{4}-\d{2}-\d{2}$'
          and l.ref::date between p_from and p_to and l.created_at > coalesce(v_since, '-infinity'::timestamptz));
    else return 0;
  end case;
end;
$$;

create or replace function public.stash_pet_goals(p_claim text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_pet public.stash_pets;
  v_tz text;
  v_today date;
  v_week date;
  v_stage text;
  v_goal text;
  v_done boolean;
  v_rows integer;
  v_earned integer := 0;
  v_events jsonb := '[]'::jsonb;
  v_week_out jsonb := '[]'::jsonb;
  v_wgoal text;
  v_target integer;
  v_points integer;
  v_progress integer;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_pet from public.stash_pets where user_id = v_user for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  v_tz := public.stash_pet_tz(v_user);
  v_today := (now() at time zone v_tz)::date;
  v_week := date_trunc('week', v_today::timestamp)::date;
  v_stage := public.stash_pet_stage(v_pet.lifetime);
  v_goal := public.stash_pet_daily_goal(v_today, v_stage);
  -- A shut-down bot earns nothing (the screen shows the gravestone, not goals).
  if v_pet.died_at is not null then return jsonb_build_object('ok', false, 'error', 'shut_down'); end if;

  -- The phone saw today's goal happen: remember it (any other claim is ignored).
  if p_claim is not null and p_claim = v_goal and p_claim in ('pat', 'dress') then
    insert into public.stash_pet_goal_claims (user_id, day, goal) values (v_user, v_today, p_claim) on conflict do nothing;
  end if;

  -- Today's goal: +15 once it's done.
  v_done := public.stash_pet_goal_progress(v_user, v_goal, v_today, v_today, v_tz) > 0;
  if v_done then
    insert into public.stash_pet_ledger (user_id, delta, reason, ref) values (v_user, 15, 'daily_goal', v_today::text)
      on conflict do nothing;
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      v_earned := v_earned + 15;
      v_events := v_events || jsonb_build_object('reason', 'daily_goal', 'points', 15, 'goal', v_goal);
    end if;
  end if;

  -- This week's goals, paid the moment each is done.
  foreach v_wgoal in array public.stash_pet_week_goals(v_week, v_stage) loop
    v_target := case v_wgoal when 'daily4' then 4 when 'goal1' then 1 else 3 end;
    v_points := case v_wgoal when 'daily4' then 40 else 30 end;
    v_progress := least(v_target, public.stash_pet_goal_progress(v_user, v_wgoal, v_week, v_today, v_tz));
    if v_progress >= v_target then
      insert into public.stash_pet_ledger (user_id, delta, reason, ref) values (v_user, v_points, 'weekly_goal', v_week::text || ':' || v_wgoal)
        on conflict do nothing;
      get diagnostics v_rows = row_count;
      if v_rows > 0 then
        v_earned := v_earned + v_points;
        v_events := v_events || jsonb_build_object('reason', 'weekly_goal', 'points', v_points, 'goal', v_wgoal);
      end if;
    end if;
    v_week_out := v_week_out || jsonb_build_object('goal', v_wgoal, 'progress', v_progress, 'target', v_target, 'points', v_points, 'done', v_progress >= v_target);
  end loop;

  if v_earned > 0 then
    update public.stash_pets set balance = balance + v_earned, lifetime = lifetime + v_earned, updated_at = now() where user_id = v_user;
  end if;

  return jsonb_build_object(
    'ok', true,
    'earned', v_earned,
    'events', v_events,
    'today', jsonb_build_object('day', v_today, 'goal', v_goal, 'points', 15, 'done', v_done),
    'week', jsonb_build_object('start', v_week, 'goals', v_week_out)
  );
end;
$$;

revoke all on function public.stash_pet_daily_goal(date, text), public.stash_pet_week_goals(date, text),
  public.stash_pet_goal_progress(uuid, text, date, date, text), public.stash_pet_goals(text) from public, anon;
grant execute on function public.stash_pet_goals(text) to authenticated;
grant execute on function public.stash_pet_goal_progress(uuid, text, date, date, text) to service_role;
