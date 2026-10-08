-- Atlas plan actions: add_planned_bill, and memory linking
-- 2026-10-08
--
-- STAGED, NOT APPLIED. Apply BY NAME through MCP apply_migration
-- (name: atlas_plan_action_memory) AFTER 20261008150000_atlas_memory.sql
-- (atlas_memory_link_record and atlas_memory_link_state live there), never `supabase db push`.
--
-- The body is the live definition from 20260929123403_atlas_create_goal_priority.sql
-- (itself 20260913162000_atlas_plan_actions.sql plus the priority/kind fix), copied
-- verbatim: update_budget, create_goal and create_pot are untouched. Added:
--   • kind add_planned_bill {label 1..80, amount > 0 <= 1e6, due_date today or later}:
--     one planned_cashflows row (direction expense, source bill, the profile currency,
--     origin_key 'atlas:' || reference). A plan, never a ledger entry: it moves no money.
--   • optional memory_id on create_goal and add_planned_bill: it must be the caller's
--     own active, unlinked memory; the memory is linked to the new record in the same
--     transaction. A memory already linked raises 'Already recorded' and the whole call
--     rolls back, so a second tap creates nothing. A memory that was resolved or forgotten
--     (or is not the caller's) in the meantime does NOT fail the card: the record is created
--     and the result says {"id": ..., "memory_linked": false}.
-- The existing receipt (user_id, reference) still makes a tap or retry with the same
-- reference return the stored result before any mutation.
--
-- Rollback: re-apply 20260929123403_atlas_create_goal_priority.sql (create or replace).

create or replace function public.atlas_apply_plan_action(p_reference text, p_action jsonb, p_currency text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  uid uuid := auth.uid();
  kind text := p_action->>'kind';
  amount numeric;
  label text := trim(p_action->>'name');
  row_id uuid;
  result jsonb;
  existing record;
  category_total numeric;
  rounding_delta numeric;
  currency text;
  profile_tz text;
  goal_date date;
  local_today date;
  goal_priority text;
  memory_id uuid;
  link_state text;
  memory_linked boolean := false;
  bill_label text;
  bill_date date;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_reference is null or length(p_reference) not between 1 and 200 then raise exception 'Invalid reference'; end if;
  -- Serialise actions for this user, including retries after a response is lost.
  select currency_code, timezone into currency, profile_tz from profiles where id = uid for update;
  if not found then raise exception 'Profile not found'; end if;
  select * into existing from atlas_plan_action_receipts where user_id = uid and reference = p_reference;
  if found then
    if existing.action <> p_action then raise exception 'Action already used'; end if;
    return existing.result;
  end if;
  if upper(p_currency) is distinct from upper(currency) then raise exception 'Currency changed. Ask Atlas for a new proposal.'; end if;
  if kind in ('create_goal', 'add_planned_bill') and nullif(p_action->>'memory_id', '') is not null then
    begin
      memory_id := (p_action->>'memory_id')::uuid;
    exception when others then
      raise exception 'Invalid memory';
    end;
    -- A memory already recorded is the one hard stop. One that was resolved or forgotten in
    -- the meantime (or is not this user's) just means the record is created without a link,
    -- so a confirmed card never fails, and a retry of the same reference never fails forever.
    link_state := public.atlas_memory_link_state(memory_id);
    if link_state = 'linked' then raise exception 'Already recorded'; end if;
    if link_state = 'missing' then memory_id := null; end if;
  end if;

  if kind = 'update_budget' then
    amount := (p_action->>'monthly_budget')::numeric;
    if amount is null or not (amount >= 0 and amount <= 1000000) then raise exception 'Invalid budget'; end if;
    amount := round(amount, 2);
    select coalesce(sum(monthly_limit), 0) into category_total from category_budgets
      where user_id = uid and category_name <> 'Savings';
    if category_total > 0 then
      update category_budgets set monthly_limit = round(monthly_limit * amount / category_total, 2)
        where user_id = uid and category_name <> 'Savings';
      select amount - coalesce(sum(monthly_limit), 0) into rounding_delta from category_budgets
        where user_id = uid and category_name <> 'Savings';
      update category_budgets set monthly_limit = monthly_limit + rounding_delta where user_id = uid
        and category_name = (select category_name from category_budgets where user_id = uid and category_name <> 'Savings'
          order by monthly_limit desc, category_name limit 1);
    else
      insert into category_budgets(user_id, category_name, monthly_limit) values(uid, 'Other', amount)
        on conflict (user_id, category_name) do update set monthly_limit = excluded.monthly_limit;
    end if;
    update profiles set monthly_budget = amount where id = uid;
    result := jsonb_build_object('monthly_budget', amount);
  elsif kind in ('create_goal', 'create_pot') then
    if label is null or length(label) not between 1 and 80 then raise exception 'Invalid name'; end if;
    if kind = 'create_goal' then
      amount := (p_action->>'target_amount')::numeric;
      if amount is null or not (amount > 0 and amount <= 1000000) then raise exception 'Invalid target'; end if;
      if (p_action->>'target_date')::date < current_date then raise exception 'Goal deadline has passed'; end if;
      goal_date := (p_action->>'target_date')::date;
      -- The user's local today; a bad or unknown timezone name falls back to the server date.
      begin
        local_today := (now() at time zone coalesce(nullif(profile_tz, ''), 'UTC'))::date;
      exception when others then
        local_today := current_date;
      end;
      -- Same rule as the app's defaultGoalPriority / defaultPriorityForEvent
      -- (lib/goalEvents.ts): HIGH when the date is within EVENT_HIGH_PRIORITY_WEEKS
      -- (8) * 7 = 56 days of the user's local today, else MEDIUM; no date is MEDIUM.
      -- A dated goal is kind = 'event', an undated one 'goal' (mirrors goals/new.tsx).
      goal_priority := case when goal_date is not null and goal_date <= local_today + 56 then 'high' else 'medium' end;
      insert into goals(user_id, name, emoji, target_amount, current_amount, currency_code, is_shared, is_top_goal, target_date, priority, kind)
        values(uid, label, '🎯', amount, 0, currency, false, false, goal_date, goal_priority,
          case when goal_date is not null then 'event' else 'goal' end) returning id into row_id;
      if memory_id is not null then perform public.atlas_memory_link_record(memory_id, 'goal', row_id); memory_linked := true; end if;
    else
      amount := coalesce((p_action->>'initial_amount')::numeric, 0);
      if not (amount >= 0 and amount <= 1000000) then raise exception 'Invalid starting amount'; end if;
      insert into pots(user_id, name, amount_locked) values(uid, label, 0) returning id into row_id;
      if amount > 0 then
        perform public.transfer_to_pot(uid, row_id, amount);
        insert into transactions(user_id, amount, merchant, category, type, is_one_off)
          values(uid, -amount, 'Stashed to ' || label, 'Manual Stash', 'transfer', false);
      end if;
    end if;
    result := jsonb_build_object('id', row_id);
    if kind = 'create_goal' and nullif(p_action->>'memory_id', '') is not null then
      result := result || jsonb_build_object('memory_linked', memory_linked);
    end if;
  elsif kind = 'add_planned_bill' then
    bill_label := trim(p_action->>'label');
    if bill_label is null or length(bill_label) not between 1 and 80 then raise exception 'Invalid name'; end if;
    amount := (p_action->>'amount')::numeric;
    if amount is null or not (amount > 0 and amount <= 1000000) then raise exception 'Invalid amount'; end if;
    bill_date := (p_action->>'due_date')::date;
    if bill_date is null then raise exception 'Invalid date'; end if;
    -- The user's local today (as create_goal), never stricter than the server date.
    begin
      local_today := (now() at time zone coalesce(nullif(profile_tz, ''), 'UTC'))::date;
    exception when others then
      local_today := current_date;
    end;
    if bill_date < least(current_date, local_today) then raise exception 'Bill date has passed'; end if;
    insert into planned_cashflows(user_id, label, direction, source, amount, currency_code, due_date, status, origin_key)
      values(uid, bill_label, 'expense', 'bill', round(amount, 2), upper(currency), bill_date, 'planned', 'atlas:' || p_reference)
      returning id into row_id;
    if memory_id is not null then perform public.atlas_memory_link_record(memory_id, 'planned_cashflow', row_id); memory_linked := true; end if;
    result := jsonb_build_object('id', row_id);
    if nullif(p_action->>'memory_id', '') is not null then
      result := result || jsonb_build_object('memory_linked', memory_linked);
    end if;
  else raise exception 'Unsupported action';
  end if;
  insert into atlas_plan_action_receipts(user_id, reference, action, result) values(uid, p_reference, p_action, result);
  return result;
end;
$$;
revoke all on function public.atlas_apply_plan_action(text,jsonb,text) from public, anon;
grant execute on function public.atlas_apply_plan_action(text,jsonb,text) to authenticated;
