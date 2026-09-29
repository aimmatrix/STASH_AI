-- Atlas create_goal sets priority and kind atomically, in the same INSERT.
--
-- Before this, atlas_apply_plan_action inserted goals with the column defaults
-- (priority 'medium', kind 'goal'), so a goal dated next week started Medium and
-- was not an event, unlike every other create path. Only the create_goal INSERT
-- changes; the body is otherwise the live definition from
-- 20260913162000_atlas_plan_actions.sql. The replay path still returns the stored
-- receipt before any mutation, so a replay never touches a goal the user has
-- since changed.
--
-- Applied to prod 2026-09-29 via MCP as version 20260929123403 (owner approved).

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
  else raise exception 'Unsupported action';
  end if;
  insert into atlas_plan_action_receipts(user_id, reference, action, result) values(uid, p_reference, p_action, result);
  return result;
end;
$$;
revoke all on function public.atlas_apply_plan_action(text,jsonb,text) from public, anon;
grant execute on function public.atlas_apply_plan_action(text,jsonb,text) to authenticated;
