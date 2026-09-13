-- Atomic, replay-safe chat actions; all statements retain the caller's RLS.
create table public.atlas_plan_action_receipts (
  user_id uuid not null references auth.users(id) on delete cascade,
  reference text not null check (length(reference) between 1 and 200),
  action jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, reference)
);
alter table public.atlas_plan_action_receipts enable row level security;
create policy own_receipts on public.atlas_plan_action_receipts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.atlas_plan_action_receipts from anon, authenticated;
grant select, insert on public.atlas_plan_action_receipts to authenticated;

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
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_reference is null or length(p_reference) not between 1 and 200 then raise exception 'Invalid reference'; end if;
  -- Serialise actions for this user, including retries after a response is lost.
  select currency_code into currency from profiles where id = uid for update;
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
      insert into goals(user_id, name, emoji, target_amount, current_amount, currency_code, is_shared, is_top_goal, target_date)
        values(uid, label, '🎯', amount, 0, currency, false, false, (p_action->>'target_date')::date) returning id into row_id;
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
