-- NOT APPLIED YET. Apply by NAME through MCP apply_migration (name: stash_bot_soul),
-- AFTER stash_pet, stash_pet_habits, stash_pet_founder and stash_pet_workout_progress.
-- Never `supabase db push`.
--
-- Stash Bot's soul, and death that is final.
--
-- Every bot is one row in stash_bot_lives. It is born with a random soul_seed;
-- supabase/functions/_shared/stashBotMind.ts turns the seed into its voice, quirk,
-- catchphrase and how sassy, moody, cute and dramatic it is, so no two bots are
-- the same. `feelings` and `memories` are written only by the stash-bot-mind edge
-- function (service role): how the bot has been treated, and what it remembers.
--
-- Death is now for good. When the battery runs out (stash_pet_sync sets died_at),
-- the living row is closed with the bot's final stats, the edge function writes its
-- epitaph and last words, and the app shows its gravestone. Starting over
-- (stash_pet_reboot, same name so older app builds keep working) now loses
-- EVERYTHING: points, growth, every item bought, workout progress and the look.
-- A brand-new bot with a new soul and no memories takes its place. The only things
-- kept are items nobody can buy (inactive catalogue rows: the founder's set), which
-- were granted, not earned.
--
-- Clients can only SELECT their own rows; every write goes through these functions
-- (SECURITY DEFINER, keyed on auth.uid()) or the edge function.
--
--   stash_bot_soul()     the living bot (created if missing) and, while the pet is
--                        dead, the gravestone of the bot that just died.
--   stash_pet_reboot()   replaced: start again from scratch with a new bot.
--
-- Rollback: re-run the stash_pet_reboot definition from 20261016120000_stash_pet.sql;
--   drop function public.stash_bot_soul(), public.stash_bot_close_life(uuid), public.stash_bot_ensure_life(uuid);
--   drop table public.stash_bot_lives;

create table if not exists public.stash_bot_lives (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  life_no integer not null check (life_no >= 1),
  soul_seed bigint not null default floor(random() * 2147483647)::bigint,
  born_at timestamptz not null default now(),
  died_at timestamptz,
  feelings jsonb not null default '{}'::jsonb,
  memories jsonb not null default '[]'::jsonb,
  last_line text,
  last_line_at timestamptz,
  epitaph text,
  last_words text,
  final_stats jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, life_no)
);
-- At most one living bot per user.
create unique index if not exists stash_bot_lives_one_alive on public.stash_bot_lives (user_id) where died_at is null;

alter table public.stash_bot_lives enable row level security;
revoke all on public.stash_bot_lives from anon, authenticated;
grant select on public.stash_bot_lives to authenticated;
revoke all on sequence public.stash_bot_lives_id_seq from anon, authenticated;
drop policy if exists stash_bot_lives_own on public.stash_bot_lives;
create policy stash_bot_lives_own on public.stash_bot_lives for select to authenticated using (user_id = (select auth.uid()));

-- Close the living bot when the pet has died, with what it had at the end. Internal.
create or replace function public.stash_bot_close_life(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_pet public.stash_pets;
begin
  select * into v_pet from public.stash_pets where user_id = p_user;
  if not found or v_pet.died_at is null then return; end if;
  update public.stash_bot_lives l set
    died_at = v_pet.died_at,
    final_stats = jsonb_build_object(
      'points', v_pet.balance,
      'lifetime', v_pet.lifetime,
      'stage', public.stash_pet_stage(v_pet.lifetime),
      'items', (select count(*) from public.stash_pet_items i
                  join public.stash_pet_catalog c on c.item_key = i.item_key
                 where i.user_id = p_user and c.active and c.price > 0),
      'days', greatest(1, (v_pet.died_at::date - l.born_at::date))
    ),
    updated_at = now()
  where l.user_id = p_user and l.died_at is null;
end;
$$;

-- Make sure the user has a bot: a living one, or (while the pet is dead) a closed one. Internal.
create or replace function public.stash_bot_ensure_life(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_pet public.stash_pets;
begin
  select * into v_pet from public.stash_pets where user_id = p_user;
  if not found then return; end if;
  if v_pet.died_at is not null then
    -- A pet that died before this migration may have no bot yet: give it one to bury.
    if not exists (select 1 from public.stash_bot_lives where user_id = p_user) then
      insert into public.stash_bot_lives (user_id, life_no, born_at) values (p_user, v_pet.reboots + 1, v_pet.created_at);
    end if;
    perform public.stash_bot_close_life(p_user);
    return;
  end if;
  if not exists (select 1 from public.stash_bot_lives where user_id = p_user and died_at is null) then
    insert into public.stash_bot_lives (user_id, life_no, born_at)
    values (p_user, coalesce((select max(life_no) from public.stash_bot_lives where user_id = p_user), v_pet.reboots) + 1,
            case when exists (select 1 from public.stash_bot_lives where user_id = p_user) then now() else v_pet.created_at end)
    on conflict do nothing;
  end if;
end;
$$;

create or replace function public.stash_bot_soul()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_alive public.stash_bot_lives;
  v_grave public.stash_bot_lives;
  v_dead boolean;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select died_at is not null into v_dead from public.stash_pets where user_id = v_user;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  perform public.stash_bot_ensure_life(v_user);
  select * into v_alive from public.stash_bot_lives where user_id = v_user and died_at is null;
  if v_dead then
    select * into v_grave from public.stash_bot_lives where user_id = v_user and died_at is not null order by life_no desc limit 1;
  end if;
  return jsonb_build_object(
    'ok', true,
    'life', case when v_alive.id is null then null else jsonb_build_object(
      'life_no', v_alive.life_no, 'seed', v_alive.soul_seed, 'born_at', v_alive.born_at,
      'feelings', v_alive.feelings, 'memories', v_alive.memories,
      'last_line', v_alive.last_line, 'last_line_at', v_alive.last_line_at) end,
    'grave', case when v_grave.id is null then null else jsonb_build_object(
      'life_no', v_grave.life_no, 'seed', v_grave.soul_seed, 'born_at', v_grave.born_at, 'died_at', v_grave.died_at,
      'feelings', v_grave.feelings, 'memories', v_grave.memories,
      'epitaph', v_grave.epitaph, 'last_words', v_grave.last_words, 'final_stats', v_grave.final_stats) end
  );
end;
$$;

-- ── starting over: everything goes ───────────────────────────────────────────
create or replace function public.stash_pet_reboot()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_pet public.stash_pets;
  v_items integer;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_pet from public.stash_pets where user_id = v_user for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  if v_pet.died_at is null then return jsonb_build_object('ok', false, 'error', 'not_shut_down') || public.stash_pet_state(v_user); end if;

  -- Bury the old bot first, with what it had.
  perform public.stash_bot_ensure_life(v_user);

  insert into public.stash_pet_ledger (user_id, delta, reason, ref)
    values (v_user, -v_pet.balance, 'reboot', (v_pet.reboots + 1)::text);
  -- Every bought thing goes. Granted pieces nobody can buy (inactive rows) stay.
  delete from public.stash_pet_items i
   using public.stash_pet_catalog c
   where i.user_id = v_user and c.item_key = i.item_key and c.active;
  get diagnostics v_items = row_count;
  if to_regclass('public.stash_pet_workouts') is not null then
    execute 'delete from public.stash_pet_workouts where user_id = $1' using v_user;
  end if;
  update public.stash_pets set
    balance = 0, lifetime = 0, look = '{}'::jsonb, died_at = null, last_charged_at = now(),
    reboots = reboots + 1, updated_at = now()
  where user_id = v_user;

  -- A brand-new bot: new soul, no feelings, no memories.
  insert into public.stash_bot_lives (user_id, life_no)
  values (v_user, coalesce((select max(life_no) from public.stash_bot_lives where user_id = v_user), 0) + 1);

  return jsonb_build_object('ok', true, 'points_lost', v_pet.balance, 'items_lost', v_items) || public.stash_pet_state(v_user);
end;
$$;

revoke all on function public.stash_bot_close_life(uuid), public.stash_bot_ensure_life(uuid), public.stash_bot_soul(), public.stash_pet_reboot() from public, anon;
grant execute on function public.stash_bot_soul(), public.stash_pet_reboot() to authenticated;
grant execute on function public.stash_bot_close_life(uuid), public.stash_bot_ensure_life(uuid) to service_role;
