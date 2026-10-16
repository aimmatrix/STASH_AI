-- NOT APPLIED YET. Apply by NAME through MCP apply_migration (name: stash_pet),
-- never `supabase db push` (221 local migrations have no remote row here).
--
-- Stash, the money pet (spec: docs/design/stash-pet-spec-2026-10-16.md).
-- Additive only: four new tables and five functions. Nothing existing changes.
--
-- Points are SERVER-AUTHORITATIVE. Clients can read their own rows and call the
-- functions below; they have no insert/update/delete on any table. Every
-- change to a balance is a ledger row, and earn rows are unique per
-- (user, reason, ref) so a day, a week or a purchase can only pay out once.
--
--   stash_pet_catalog  item_key -> price + min_stage. Owner tunes prices here
--                      without an app release. item_key = '<kind>:<id>' with
--                      kind in shell, led, face, hat, top, neck, hand, back,
--                      bag, glasses, watch (ids match lib/stashPet/catalog.ts).
--   stash_pets         one row per user: balance (spendable), lifetime (only
--                      goes up; drives growth), look, battery clock, died_at.
--   stash_pet_ledger   every points change.
--   stash_pet_items    what the user owns.
--
-- Functions (granted to authenticated, all SECURITY DEFINER keyed on auth.uid()):
--   stash_pet_sync()            create the pet on first call (+100 welcome),
--                               pay out earned points, run the battery clock,
--                               shut Stash down after 7 days without a log,
--                               return the whole state as jsonb.
--   stash_pet_buy(item_key)     spend points on one item.
--   stash_pet_set_look(look)    save the look; every paid piece must be owned.
--   stash_pet_reboot()          only when shut down: costs ALL points, back to
--                               Baby (lifetime reset), items are kept.
--
-- Earning (first set, owner may tune):
--   daily_log          +10 per local calendar day with a logged transaction
--                      (any user-entered row: manual, statement_scan,
--                      statement_import; sample rows excluded; the day is the
--                      day it was RECORDED, transactions.recorded_at)
--   goal_deposit       +20 per local day with a positive goal contribution
--   week_under_budget  +50 per finished Mon-Sun week where the user logged on
--                      3+ days and expenses stayed within monthly_budget*12/52
--   welcome            +100 once, when the pet is created
-- Payouts look back at most 14 days and never before the pet existed.
-- Days are counted in profiles.timezone (fallback Europe/London), as calendar
-- dates, never by dividing milliseconds (see utils/calendarDays.ts).
--
-- Battery: days since the last log. 0-1 full, 2-3 low, 4-5 glitch, 6 critical,
-- 7 shut down. A gap of 7+ days between two logs kills Stash even if the user
-- logged again later without opening the app (the clock replays every log).
--
-- Rollback: drop function public.stash_pet_reboot(), public.stash_pet_set_look(jsonb),
--   public.stash_pet_buy(text), public.stash_pet_sync(), public.stash_pet_state(uuid),
--   public.stash_pet_stage(integer), public.stash_pet_tz(uuid);
--   drop table public.stash_pet_items, public.stash_pet_ledger, public.stash_pets, public.stash_pet_catalog;

create table if not exists public.stash_pet_catalog (
  item_key text primary key check (item_key ~ '^(shell|led|face|hat|top|neck|hand|back|bag|glasses|watch):[a-z0-9]+$'),
  price integer not null check (price >= 0 and price <= 100000),
  min_stage text not null default 'baby' check (min_stage in ('baby', 'kid', 'teen', 'grown')),
  active boolean not null default true
);

create table if not exists public.stash_pets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  lifetime integer not null default 0 check (lifetime >= 0),
  look jsonb not null default '{}'::jsonb,
  last_charged_at timestamptz not null default now(),
  died_at timestamptz,
  reboots integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stash_pet_ledger (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null,
  reason text not null check (reason in ('welcome', 'daily_log', 'goal_deposit', 'week_under_budget', 'purchase', 'reboot')),
  ref text not null,
  created_at timestamptz not null default now(),
  unique (user_id, reason, ref)
);
create index if not exists stash_pet_ledger_user_created on public.stash_pet_ledger (user_id, created_at desc);

create table if not exists public.stash_pet_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_key text not null references public.stash_pet_catalog (item_key),
  price_paid integer not null,
  bought_at timestamptz not null default now(),
  primary key (user_id, item_key)
);

alter table public.stash_pet_catalog enable row level security;
alter table public.stash_pets enable row level security;
alter table public.stash_pet_ledger enable row level security;
alter table public.stash_pet_items enable row level security;

revoke all on public.stash_pet_catalog, public.stash_pets, public.stash_pet_ledger, public.stash_pet_items from anon, authenticated;
grant select on public.stash_pet_catalog, public.stash_pets, public.stash_pet_ledger, public.stash_pet_items to authenticated;
revoke all on sequence public.stash_pet_ledger_id_seq from anon, authenticated;

drop policy if exists stash_pet_catalog_read on public.stash_pet_catalog;
create policy stash_pet_catalog_read on public.stash_pet_catalog for select to authenticated using (true);
drop policy if exists stash_pets_own on public.stash_pets;
create policy stash_pets_own on public.stash_pets for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists stash_pet_ledger_own on public.stash_pet_ledger;
create policy stash_pet_ledger_own on public.stash_pet_ledger for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists stash_pet_items_own on public.stash_pet_items;
create policy stash_pet_items_own on public.stash_pet_items for select to authenticated using (user_id = (select auth.uid()));

-- ── catalogue (prices from the spec; first pass, balance against earning) ──
insert into public.stash_pet_catalog (item_key, price, min_stage) values
  ('shell:cloud', 0, 'baby'), ('shell:mint', 0, 'baby'), ('shell:peach', 0, 'baby'), ('shell:blush', 0, 'baby'),
  ('shell:lilac', 0, 'baby'), ('shell:sky', 0, 'baby'), ('shell:lemon', 0, 'baby'), ('shell:coral', 0, 'baby'),
  ('shell:black', 150, 'baby'), ('shell:graphite', 120, 'baby'), ('shell:cherry', 150, 'baby'), ('shell:ocean', 150, 'baby'), ('shell:gold', 250, 'baby'),
  ('led:green', 0, 'baby'), ('led:blue', 0, 'baby'), ('led:pink', 0, 'baby'), ('led:white', 0, 'baby'),
  ('led:teal', 60, 'baby'), ('led:cyan', 60, 'baby'), ('led:purple', 60, 'baby'), ('led:lime', 60, 'baby'),
  ('face:dots', 0, 'baby'), ('face:big', 0, 'baby'), ('face:cat', 0, 'baby'), ('face:sunny', 0, 'baby'),
  ('face:robot', 0, 'baby'), ('face:calm', 0, 'baby'),
  ('face:wink', 80, 'baby'), ('face:smirk', 80, 'baby'), ('face:tongue', 80, 'baby'), ('face:kawaii', 90, 'baby'),
  ('face:shy', 90, 'baby'), ('face:heart', 100, 'baby'), ('face:star', 100, 'baby'), ('face:sparkle', 120, 'baby'),
  ('face:pixel', 120, 'baby'), ('face:money', 150, 'baby'),
  ('hat:bow', 60, 'baby'), ('hat:beanie', 80, 'baby'), ('hat:cap', 100, 'baby'), ('hat:bucket', 120, 'baby'),
  ('hat:headphones', 150, 'baby'), ('hat:crown', 600, 'grown'),
  ('top:tee', 60, 'kid'), ('top:stripes', 90, 'kid'), ('top:hawaiian', 120, 'kid'), ('top:hoodie', 150, 'kid'),
  ('top:varsity', 200, 'kid'), ('top:suit', 250, 'kid'),
  ('neck:bowtie', 50, 'kid'), ('neck:scarf', 100, 'kid'), ('neck:chain', 180, 'kid'), ('neck:chain67', 67, 'kid'),
  ('hand:coin', 50, 'kid'), ('hand:balloon', 70, 'kid'), ('hand:matcha', 90, 'kid'), ('hand:boba', 90, 'kid'),
  ('back:backpack', 150, 'kid'), ('back:wings', 350, 'teen'), ('back:cape', 300, 'grown'), ('back:jetpack', 400, 'grown'),
  ('bag:bumbag', 90, 'kid'), ('bag:crossbody', 120, 'kid'), ('bag:moneysack', 200, 'kid'),
  ('glasses:round', 90, 'baby'), ('glasses:star', 120, 'baby'), ('glasses:shades', 150, 'baby'), ('glasses:visor', 200, 'baby'),
  ('watch:sport', 80, 'kid'), ('watch:classic', 120, 'kid'), ('watch:smart', 150, 'kid'), ('watch:diamond', 500, 'kid'),
  -- second wave (2026-10-16): more hats, tops, neck things, props to hold, bags, glasses and wristwear
  ('hat:party', 70, 'baby'), ('hat:beret', 90, 'baby'), ('hat:chef', 110, 'baby'), ('hat:tophat', 140, 'baby'), ('hat:flowercrown', 160, 'baby'),
  ('top:tiedye', 110, 'kid'), ('top:football', 140, 'kid'), ('top:denim', 180, 'kid'), ('top:puffer', 220, 'kid'),
  ('neck:bandana', 70, 'kid'), ('neck:medal', 120, 'kid'), ('neck:pearls', 160, 'kid'),
  ('hand:receipt', 40, 'kid'), ('hand:icecream', 60, 'kid'), ('hand:coffee', 80, 'kid'), ('hand:piggy', 100, 'kid'), ('hand:phone', 130, 'kid'),
  ('back:skateboard', 220, 'kid'), ('back:guitar', 280, 'teen'),
  ('bag:tote', 100, 'kid'),
  ('glasses:hearts', 110, 'baby'), ('glasses:goggles', 170, 'baby'),
  ('watch:beads', 60, 'kid'), ('watch:fitband', 160, 'kid')
on conflict (item_key) do nothing;

-- ── helpers ─────────────────────────────────────────────────────────────────
create or replace function public.stash_pet_stage(p_lifetime integer)
returns text language sql immutable set search_path = public as $$
  select case when p_lifetime >= 2500 then 'grown' when p_lifetime >= 1000 then 'teen'
              when p_lifetime >= 300 then 'kid' else 'baby' end;
$$;

create or replace function public.stash_pet_tz(p_user uuid)
returns text language sql stable set search_path = public as $$
  select coalesce(
    (select p.timezone from public.profiles p where p.id = p_user
       and p.timezone is not null and exists (select 1 from pg_timezone_names n where n.name = p.timezone)),
    'Europe/London');
$$;

-- The whole state the app needs, for one user. Internal: not granted to clients.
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
    'today', v_today
  );
end;
$$;

-- ── sync: create, pay out, run the battery clock ───────────────────────────
create or replace function public.stash_pet_sync()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_tz text;
  v_today date;
  v_pet public.stash_pets;
  v_created boolean := false;
  v_from date;          -- earliest day that can pay out
  v_charge date;        -- local day of the last charge
  v_dead_on date;       -- local day Stash shut down, when it did
  v_day date;
  v_last_ts timestamptz;
  v_earned integer := 0;
  v_rows integer;
  v_weekly numeric;
  v_week date;
  v_events jsonb := '[]'::jsonb;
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

  if v_pet.died_at is null then
    -- Replay every log day since the last charge. A gap of 7+ days = shut down.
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

    -- Pay out days while alive, never before the pet existed, max 14 days back.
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

    -- Finished weeks (Mon-Sun) inside the payout window.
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

-- ── buy one item ───────────────────────────────────────────────────────────
create or replace function public.stash_pet_buy(p_item_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_pet public.stash_pets;
  v_item public.stash_pet_catalog;
  v_rank_have integer;
  v_rank_need integer;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_pet from public.stash_pets where user_id = v_user for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  if v_pet.died_at is not null then return jsonb_build_object('ok', false, 'error', 'shut_down'); end if;
  select * into v_item from public.stash_pet_catalog where item_key = p_item_key and active;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_item'); end if;
  if exists (select 1 from public.stash_pet_items where user_id = v_user and item_key = p_item_key) then
    return jsonb_build_object('ok', true, 'already_owned', true) || public.stash_pet_state(v_user);
  end if;
  v_rank_have := array_position(array['baby', 'kid', 'teen', 'grown'], public.stash_pet_stage(v_pet.lifetime));
  v_rank_need := array_position(array['baby', 'kid', 'teen', 'grown'], v_item.min_stage);
  if v_rank_have < v_rank_need then return jsonb_build_object('ok', false, 'error', 'too_young', 'needs', v_item.min_stage); end if;
  if v_pet.balance < v_item.price then return jsonb_build_object('ok', false, 'error', 'not_enough_points', 'short_by', v_item.price - v_pet.balance); end if;

  insert into public.stash_pet_items (user_id, item_key, price_paid) values (v_user, p_item_key, v_item.price);
  if v_item.price > 0 then
    insert into public.stash_pet_ledger (user_id, delta, reason, ref) values (v_user, -v_item.price, 'purchase', p_item_key);
  end if;
  update public.stash_pets set balance = balance - v_item.price, updated_at = now() where user_id = v_user;
  return jsonb_build_object('ok', true, 'price', v_item.price) || public.stash_pet_state(v_user);
end;
$$;

-- ── save the look (only owned paid pieces) ────────────────────────────────
create or replace function public.stash_pet_set_look(p_look jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_clean jsonb := '{}'::jsonb;
  v_wear jsonb := '{}'::jsonb;
  v_kind text;
  v_val text;
  v_key text;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_look is null or jsonb_typeof(p_look) <> 'object' then return jsonb_build_object('ok', false, 'error', 'bad_look'); end if;
  if not exists (select 1 from public.stash_pets where user_id = v_user) then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;

  foreach v_kind in array array['shell', 'led', 'face'] loop
    v_val := p_look ->> v_kind;
    if v_val is null then continue; end if;
    v_key := v_kind || ':' || v_val;
    if not exists (select 1 from public.stash_pet_catalog c where c.item_key = v_key
                   and (c.price = 0 or exists (select 1 from public.stash_pet_items i where i.user_id = v_user and i.item_key = v_key))) then
      return jsonb_build_object('ok', false, 'error', 'not_owned', 'item', v_key);
    end if;
    v_clean := v_clean || jsonb_build_object(v_kind, v_val);
  end loop;

  foreach v_kind in array array['hat', 'top', 'neck', 'hand', 'back', 'bag', 'glasses', 'watch'] loop
    v_val := p_look -> 'wear' ->> v_kind;
    if v_val is null or v_val = '' then continue; end if;
    v_key := v_kind || ':' || v_val;
    if not exists (select 1 from public.stash_pet_catalog c where c.item_key = v_key
                   and (c.price = 0 or exists (select 1 from public.stash_pet_items i where i.user_id = v_user and i.item_key = v_key))) then
      return jsonb_build_object('ok', false, 'error', 'not_owned', 'item', v_key);
    end if;
    v_wear := v_wear || jsonb_build_object(v_kind, v_val);
  end loop;

  update public.stash_pets set look = v_clean || jsonb_build_object('wear', v_wear), updated_at = now() where user_id = v_user;
  return jsonb_build_object('ok', true) || public.stash_pet_state(v_user);
end;
$$;

-- ── reboot after a shut-down ──────────────────────────────────────────────
create or replace function public.stash_pet_reboot()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_pet public.stash_pets;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_pet from public.stash_pets where user_id = v_user for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  if v_pet.died_at is null then return jsonb_build_object('ok', false, 'error', 'not_shut_down') || public.stash_pet_state(v_user); end if;
  insert into public.stash_pet_ledger (user_id, delta, reason, ref)
    values (v_user, -v_pet.balance, 'reboot', (v_pet.reboots + 1)::text);
  update public.stash_pets set
    balance = 0, lifetime = 0, died_at = null, last_charged_at = now(),
    reboots = reboots + 1, updated_at = now()
  where user_id = v_user;
  return jsonb_build_object('ok', true, 'points_lost', v_pet.balance) || public.stash_pet_state(v_user);
end;
$$;

revoke all on function public.stash_pet_stage(integer), public.stash_pet_tz(uuid), public.stash_pet_state(uuid),
  public.stash_pet_sync(), public.stash_pet_buy(text), public.stash_pet_set_look(jsonb), public.stash_pet_reboot() from public, anon;
grant execute on function public.stash_pet_sync(), public.stash_pet_buy(text), public.stash_pet_set_look(jsonb), public.stash_pet_reboot() to authenticated;
grant execute on function public.stash_pet_stage(integer), public.stash_pet_tz(uuid), public.stash_pet_state(uuid) to service_role;
