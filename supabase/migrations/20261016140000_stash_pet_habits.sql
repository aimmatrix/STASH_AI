-- NOT APPLIED YET. Apply by NAME through MCP apply_migration (name: stash_pet_habits),
-- AFTER stash_pet (20261016120000). Never `supabase db push`.
--
-- Stash wears your spending habits. The pet's body and surroundings follow the
-- last 14 local days of the user's own logged spending (rolling, so a habit
-- shows up while it lasts and fades when it stops). The server only COUNTS;
-- lib/stashPet/habits.ts turns the counts into what Stash looks like, so the
-- look can be tuned without a migration.
--
--   meals_out   eating out and takeaways: Food spend that isn't a supermarket
--               (under 30, or a takeaway/restaurant name in any category)
--   coffees     coffee shop runs (coffee names, under 10)
--   shopping    Shopping category
--   going_out   Entertainment category
--   subs        distinct subscriptions in the last 35 days
--   saves       days with a goal deposit, plus Savings rows
--   gym_week    gym sessions in the last 7 days (each one works off a meal out)
--   week_spent / week_budget / week_days   this Mon-Sun week against
--               monthly_budget * 12 / 52, for Stash's mood about the budget
--
-- New: stash_pet_gym() spends 25 points, once per local day, from Kid up.
-- Changed: stash_pet_state() also returns 'habits'; the ledger allows 'gym'.
-- Nothing else changes. Clients still cannot write any table.
--
-- Rollback: drop function public.stash_pet_gym(), public.stash_pet_habits(uuid),
--   public.stash_pet_spend_kind(text, text, text, numeric); re-run the stash_pet
--   definition of stash_pet_state(uuid); restore the ledger reason check without 'gym'.

alter table public.stash_pet_ledger drop constraint if exists stash_pet_ledger_reason_check;
alter table public.stash_pet_ledger add constraint stash_pet_ledger_reason_check
  check (reason in ('welcome', 'daily_log', 'goal_deposit', 'week_under_budget', 'purchase', 'reboot', 'gym'));

-- What kind of spend a row is, for Stash. Keep in step with spendKind() in lib/stashPet/habits.ts.
create or replace function public.stash_pet_spend_kind(p_category text, p_merchant text, p_description text, p_amount numeric)
returns text language sql immutable set search_path = public as $$
  with x as (
    select lower(coalesce(p_merchant, '') || ' ' || coalesce(p_description, '')) as t,
           coalesce(p_category, '') as c, abs(coalesce(p_amount, 0)) as a
  )
  select case
    when x.t ~ '(starbucks|costa|caff[eè] nero|cafe nero|black sheep|coffee|espresso|latte|cappuccino|flat white)' and x.a < 10 then 'coffee'
    when x.t ~ '(deliveroo|uber ?eats|just ?eat|mcdonald|kfc|burger|nando|greggs|pret|subway|domino|pizza|papa john|five guys|wagamama|wingstop|chipotle|taco|kebab|restaurant|takeaway|take ?away|dining|diner|bistro|sushi|noodle|wetherspoon|chippy|fish (and|&) chips)' then 'meal_out'
    when x.c = 'Food' and x.t ~ '(tesco|sainsbury|asda|aldi|lidl|morrisons|waitrose|co-?op|iceland|ocado|m ?& ?s|marks|spar|budgens|whole ?foods|grocer|supermarket|farmfoods|costco|booths|big shop|weekly shop|groceries)' then 'groceries'
    when x.c = 'Food' and x.a < 30 then 'meal_out'
    when x.c = 'Food' then 'groceries'
    when x.c = 'Shopping' then 'shopping'
    when x.c = 'Entertainment' then 'going_out'
    when x.c = 'Subscriptions' then 'subscription'
    when x.c = 'Savings' then 'saving'
    else null end
  from x;
$$;

-- Counts for one user. Internal: not granted to clients.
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
  );
end;
$$;

-- The whole state, now with habits. Same as stash_pet plus the 'habits' key.
create or replace function public.stash_pet_state(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_pet public.stash_pets;
  v_tz text := public.stash_pet_tz(p_user);
  v_today date := (now() at time zone v_tz)::date;
  v_days integer;
begin
  select * into v_pet from public.stash_pets where user_id = p_user;
  if not found then return null; end if;
  v_days := greatest(0, v_today - (v_pet.last_charged_at at time zone v_tz)::date);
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
    'habits', public.stash_pet_habits(p_user)
  );
end;
$$;

-- ── the gym: 25 points, once a day, from Kid up ───────────────────────────
create or replace function public.stash_pet_gym()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_pet public.stash_pets;
  v_today date;
  v_rows integer;
  c_cost constant integer := 25;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_pet from public.stash_pets where user_id = v_user for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  if v_pet.died_at is not null then return jsonb_build_object('ok', false, 'error', 'shut_down'); end if;
  if public.stash_pet_stage(v_pet.lifetime) = 'baby' then return jsonb_build_object('ok', false, 'error', 'too_young', 'needs', 'kid'); end if;
  v_today := (now() at time zone public.stash_pet_tz(v_user))::date;
  if exists (select 1 from public.stash_pet_ledger l where l.user_id = v_user and l.reason = 'gym' and l.ref = v_today::text) then
    return jsonb_build_object('ok', false, 'error', 'already_today') || public.stash_pet_state(v_user);
  end if;
  if v_pet.balance < c_cost then return jsonb_build_object('ok', false, 'error', 'not_enough_points', 'short_by', c_cost - v_pet.balance); end if;
  insert into public.stash_pet_ledger (user_id, delta, reason, ref) values (v_user, -c_cost, 'gym', v_today::text)
    on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return jsonb_build_object('ok', false, 'error', 'already_today') || public.stash_pet_state(v_user); end if;
  update public.stash_pets set balance = balance - c_cost, updated_at = now() where user_id = v_user;
  return jsonb_build_object('ok', true, 'price', c_cost) || public.stash_pet_state(v_user);
end;
$$;

revoke all on function public.stash_pet_spend_kind(text, text, text, numeric), public.stash_pet_habits(uuid),
  public.stash_pet_state(uuid), public.stash_pet_gym() from public, anon;
grant execute on function public.stash_pet_gym() to authenticated;
grant execute on function public.stash_pet_habits(uuid), public.stash_pet_state(uuid) to service_role;
