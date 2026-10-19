-- NOT APPLIED YET. Apply by NAME through MCP apply_migration (name: stash_pet_pro_perks),
-- AFTER stash_pet, stash_pet_habits, stash_pet_founder, stash_pet_workout_progress and
-- stash_bot_soul. Never `supabase db push`.
--
-- What Pro gets on Stash Bot (owner request 2026-10-19):
--   1. A Pro wardrobe: something in every slot that only Pro can wear, free for Pro.
--      The hats, glasses and shell fit a Baby, so a new Pro user can dress Stash Bot
--      up on day one while a free user is still saving for a 60-point bow:
--        hat:halo, hat:wizard, hat:viking, hat:cowboy, glasses:aviators, shell:holo
--      and the body pieces come at Kid (a Baby has no body to wear them on):
--        top:galaxy, top:tracksuit, neck:icechain, hand:trophy, back:goldpack,
--        bag:designer, watch:goldwatch
--      They are catalogue rows with price 0 and pro_only = true. Nothing is bought, so
--      they are never in stash_pet_items: they come and go with Pro, and starting a
--      new bot doesn't take them away.
--   2. A daily +5. The first time a Pro user opens the app on a day (their local
--      calendar day), stash_pet_pro_daily() pays 5 points. Missed days are not paid
--      back: opening the app is the point. It counts toward growth like any payout.
--
-- Pro here is the profile entitlement every SQL gate reads (is_pro + status + period
-- end, as in create_challenge). The edge functions' RevenueCat fallback backfills
-- these columns, so a brand-new subscriber may see a Pro piece refused for a moment.
--
-- Rollback:
--   drop function public.stash_pet_pro_daily(), public.stash_pet_is_pro(uuid);
--   re-run the stash_pet definitions of stash_pet_buy(text) and stash_pet_set_look(jsonb);
--   delete from public.stash_pet_ledger where reason = 'pro_daily';  -- only if the points should go too
--   restore the ledger reason check without 'pro_daily' (see 20261016140000_stash_pet_habits.sql);
--   delete from public.stash_pet_catalog where pro_only;
--   alter table public.stash_pet_catalog drop column pro_only;

alter table public.stash_pet_catalog add column if not exists pro_only boolean not null default false;

insert into public.stash_pet_catalog (item_key, price, min_stage, pro_only) values
  ('hat:halo', 0, 'baby', true),
  ('hat:wizard', 0, 'baby', true),
  ('hat:viking', 0, 'baby', true),
  ('hat:cowboy', 0, 'baby', true),
  ('glasses:aviators', 0, 'baby', true),
  ('shell:holo', 0, 'baby', true),
  ('top:galaxy', 0, 'kid', true),
  ('top:tracksuit', 0, 'kid', true),
  ('neck:icechain', 0, 'kid', true),
  ('hand:trophy', 0, 'kid', true),
  ('back:goldpack', 0, 'kid', true),
  ('bag:designer', 0, 'kid', true),
  ('watch:goldwatch', 0, 'kid', true)
on conflict (item_key) do update set price = excluded.price, min_stage = excluded.min_stage, pro_only = true, active = true;

alter table public.stash_pet_ledger drop constraint if exists stash_pet_ledger_reason_check;
alter table public.stash_pet_ledger add constraint stash_pet_ledger_reason_check
  check (reason in ('welcome', 'daily_log', 'goal_deposit', 'week_under_budget', 'purchase', 'reboot', 'gym', 'pro_daily'));

-- Internal: the same Pro test the other SQL gates use.
create or replace function public.stash_pet_is_pro(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select coalesce(p.is_pro, false)
       and (p.subscription_status is null or p.subscription_status in ('active', 'trialing', 'past_due'))
       and (p.subscription_current_period_end is null or p.subscription_current_period_end > now())
    from public.profiles p where p.id = p_user), false);
$$;

-- ── buy one item (stash_pet's version, plus: Pro pieces need Pro) ──────────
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
  if v_item.pro_only and not public.stash_pet_is_pro(v_user) then return jsonb_build_object('ok', false, 'error', 'pro_required'); end if;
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

-- ── save the look (stash_pet's version, plus: Pro pieces only while Pro) ───
create or replace function public.stash_pet_set_look(p_look jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_pro boolean;
  v_clean jsonb := '{}'::jsonb;
  v_wear jsonb := '{}'::jsonb;
  v_kind text;
  v_val text;
  v_key text;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_look is null or jsonb_typeof(p_look) <> 'object' then return jsonb_build_object('ok', false, 'error', 'bad_look'); end if;
  if not exists (select 1 from public.stash_pets where user_id = v_user) then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  v_pro := public.stash_pet_is_pro(v_user);

  foreach v_kind in array array['shell', 'led', 'face'] loop
    v_val := p_look ->> v_kind;
    if v_val is null then continue; end if;
    v_key := v_kind || ':' || v_val;
    if not exists (select 1 from public.stash_pet_catalog c where c.item_key = v_key
                   and (not c.pro_only or v_pro)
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
                   and (not c.pro_only or v_pro)
                   and (c.price = 0 or exists (select 1 from public.stash_pet_items i where i.user_id = v_user and i.item_key = v_key))) then
      return jsonb_build_object('ok', false, 'error', 'not_owned', 'item', v_key);
    end if;
    v_wear := v_wear || jsonb_build_object(v_kind, v_val);
  end loop;

  update public.stash_pets set look = v_clean || jsonb_build_object('wear', v_wear), updated_at = now() where user_id = v_user;
  return jsonb_build_object('ok', true) || public.stash_pet_state(v_user);
end;
$$;

-- ── Pro: +5 the first time the app is opened each day ─────────────────────
-- Returns { ok, claimed, points, pro_today } plus the state. claimed = paid on this call;
-- pro_today = today's bonus is in (now or earlier). Safe to call on every app open.
create or replace function public.stash_pet_pro_daily()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_pet public.stash_pets;
  v_today date;
  v_rows integer;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not public.stash_pet_is_pro(v_user) then return jsonb_build_object('ok', false, 'error', 'pro_required'); end if;
  select * into v_pet from public.stash_pets where user_id = v_user for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_pet'); end if;
  -- A shut-down bot earns nothing; it pays out again once there is a new one.
  if v_pet.died_at is not null then return jsonb_build_object('ok', false, 'error', 'shut_down'); end if;
  v_today := (now() at time zone public.stash_pet_tz(v_user))::date;

  insert into public.stash_pet_ledger (user_id, delta, reason, ref) values (v_user, 5, 'pro_daily', v_today::text)
    on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows > 0 then
    update public.stash_pets set balance = balance + 5, lifetime = lifetime + 5, updated_at = now() where user_id = v_user;
  end if;
  return jsonb_build_object('ok', true, 'claimed', v_rows > 0, 'points', case when v_rows > 0 then 5 else 0 end, 'pro_today', true)
    || public.stash_pet_state(v_user);
end;
$$;

revoke all on function public.stash_pet_is_pro(uuid), public.stash_pet_buy(text), public.stash_pet_set_look(jsonb), public.stash_pet_pro_daily() from public, anon;
grant execute on function public.stash_pet_buy(text), public.stash_pet_set_look(jsonb), public.stash_pet_pro_daily() to authenticated;
grant execute on function public.stash_pet_is_pro(uuid) to service_role;
