-- NOT APPLIED. Additive workout progression; apply after stash_pet_habits.
-- No production deployment is authorized by a code/UX change.
-- Keep stash_pet_gym() unchanged for older clients. New clients use the idempotent
-- completion RPC below. Existing first-session ledger entries remain the source
-- of paid daily visits. Extras are free, capped at nine total sessions per day.
create table public.stash_pet_workouts (
  user_id uuid not null references public.stash_pets(user_id) on delete cascade,
  request_id uuid not null,
  workout_day date not null,
  extra boolean not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);
create index stash_pet_workouts_day on public.stash_pet_workouts(user_id, workout_day);
alter table public.stash_pet_workouts enable row level security;
revoke all on public.stash_pet_workouts from public, anon, authenticated;

create or replace function public.stash_pet_fitness(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := (now() at time zone public.stash_pet_tz(p_user))::date;
  v_effort integer; v_sessions integer; v_streak integer := 0; v_day date;
begin
  with days as (
    select l.ref::date as d from public.stash_pet_ledger l
    where l.user_id = p_user and l.reason = 'gym' and l.ref::date >= v_today - 14 and l.ref::date <= v_today
  ), sessions as (
    select d, 1 + (select count(*) from public.stash_pet_workouts w
      where w.user_id = p_user and w.workout_day = d and w.extra) as n from days
  ) select coalesce(sum(least(12, 4 + case when exists(select 1 from days p where p.d = s.d - 1) then 2 else 0 end + least(8, n - 1))) filter(where d > v_today - 14), 0),
    coalesce(max(n) filter(where d = v_today), 0)
    into v_effort, v_sessions from sessions s;
  -- Yesterday's streak remains visible until today's chance to continue it ends.
  v_day := case when v_sessions > 0 then v_today else v_today - 1 end;
  select count(*) into v_streak from (
    select l.ref::date as d, row_number() over(order by l.ref::date desc) as rn
    from public.stash_pet_ledger l where l.user_id = p_user and l.reason = 'gym' and l.ref::date <= v_day
  ) visits where d = v_day - (rn - 1)::integer;
  return jsonb_build_object('gym_effort', v_effort, 'gym_sessions_today', v_sessions, 'gym_streak', v_streak);
end;
$$;
revoke all on function public.stash_pet_fitness(uuid) from public, anon, authenticated;

create or replace function public.stash_pet_habits(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_tz text := public.stash_pet_tz(p_user);
  v_today date := (now() at time zone v_tz)::date;
  v_week date := date_trunc('week', ((now() at time zone v_tz)::date)::timestamp)::date;
  r record;
begin
  select
    count(*) filter (where k = 'meal_out' and d > v_today - 14) as meals_out,
    count(*) filter (where k = 'coffee' and d > v_today - 14) as coffees,
    count(*) filter (where k = 'shopping' and d > v_today - 14) as shopping,
    count(*) filter (where k = 'going_out' and d > v_today - 14) as going_out,
    count(*) filter (where k = 'saving' and d > v_today - 14) as saving_rows,
    count(distinct coalesce(nullif(lower(trim(merchant)), ''), lower(trim(description)))) filter (where k = 'subscription') as subs,
    coalesce(sum(abs(amount)) filter (where d >= v_week and not excl), 0) as week_spent
  into r
  from (
    select t.amount, t.merchant, t.description, coalesce(t.exclude_from_budget, false) as excl,
           (t.created_at at time zone v_tz)::date as d,
           public.stash_pet_spend_kind(t.category, t.merchant, t.description, t.amount) as k
    from public.transactions t
    where t.user_id = p_user and t.type = 'expense' and coalesce(t.is_sample, false) = false
      and t.created_at > now() - interval '36 days'
  ) s;
  return jsonb_build_object(
    'meals_out', r.meals_out, 'coffees', r.coffees, 'shopping', r.shopping, 'going_out', r.going_out, 'subs', r.subs,
    'saves', r.saving_rows + (select count(distinct (c.created_at at time zone v_tz)::date) from public.goal_contributions c
                              where c.contributor_id = p_user and c.amount > 0 and (c.created_at at time zone v_tz)::date > v_today - 14),
    'gym_week', (select count(*) from public.stash_pet_ledger l where l.user_id = p_user and l.reason = 'gym' and l.ref::date > v_today - 7),
    'gym_today', exists (select 1 from public.stash_pet_ledger l where l.user_id = p_user and l.reason = 'gym' and l.ref = v_today::text),
    'week_spent', round(r.week_spent, 2),
    'week_budget', round(coalesce((select p.monthly_budget from public.profiles p where p.id = p_user), 0) * 12 / 52, 2),
    'week_days', v_today - v_week + 1
  ) || public.stash_pet_fitness(p_user);
end;
$$;


create or replace function public.stash_pet_workout(p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid(); v_pet public.stash_pets; v_today date;
  v_first boolean; v_count integer; v_last timestamptz; v_cost integer;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_request_id is null then return jsonb_build_object('ok', false, 'error', 'invalid_request'); end if;
  -- Serialize every completion/charge for this pet, including requests from other devices.
  select * into v_pet from public.stash_pets where user_id = v_user for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  if exists(select 1 from public.stash_pet_workouts where user_id = v_user and request_id = p_request_id) then
    return jsonb_build_object('ok', true, 'price', 0) || public.stash_pet_state(v_user);
  end if;
  if v_pet.died_at is not null then return jsonb_build_object('ok', false, 'error', 'shut_down'); end if;
  if public.stash_pet_stage(v_pet.lifetime) = 'baby' then return jsonb_build_object('ok', false, 'error', 'too_young'); end if;
  v_today := (now() at time zone public.stash_pet_tz(v_user))::date;
  v_first := not exists(select 1 from public.stash_pet_ledger where user_id = v_user and reason = 'gym' and ref = v_today::text);
  select count(*) filter(where extra), max(created_at) into v_count, v_last
    from public.stash_pet_workouts where user_id = v_user and workout_day = v_today;
  if not v_first and v_count >= 8 then return jsonb_build_object('ok', false, 'error', 'daily_limit'); end if;
  if v_last > now() - interval '6 seconds' then return jsonb_build_object('ok', false, 'error', 'rest'); end if;
  v_cost := case when v_first then 25 else 0 end;
  if v_pet.balance < v_cost then return jsonb_build_object('ok', false, 'error', 'not_enough_points', 'short_by', v_cost - v_pet.balance); end if;
  if v_first then
    insert into public.stash_pet_ledger(user_id, delta, reason, ref) values(v_user, -v_cost, 'gym', v_today::text);
    update public.stash_pets set balance = balance - v_cost, updated_at = now() where user_id = v_user;
  end if;
  insert into public.stash_pet_workouts(user_id, request_id, workout_day, extra) values(v_user, p_request_id, v_today, not v_first);
  return jsonb_build_object('ok', true, 'price', v_cost) || public.stash_pet_state(v_user);
end;
$$;
revoke all on function public.stash_pet_workout(uuid) from public, anon;
grant execute on function public.stash_pet_workout(uuid) to authenticated;
-- Rollback: restore stash_pet_habits from 20261016140000, then drop
-- stash_pet_workout(uuid), stash_pet_fitness(uuid), stash_pet_workouts.
