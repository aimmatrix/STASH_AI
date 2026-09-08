begin;
create function public.bill_subscription(p_subscription_id uuid, p_expected_due date, p_today date, p_matching_transaction uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_user uuid := auth.uid(); v_sub public.subscriptions%rowtype; v_profile public.profiles%rowtype;
 v_next date; v_month date; v_amount numeric := 0; v_tx uuid; v_merchant text; v_steps int := 0;
begin
 if v_user is null then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_today is null or abs(p_today-current_date)>1 then raise exception 'Invalid billing day'; end if;
 select * into v_profile from public.profiles where id=v_user for update;
 if not found then raise exception 'Profile unavailable'; end if;
 select * into v_sub from public.subscriptions where id=p_subscription_id and user_id=v_user for update;
 if not found then raise exception 'Subscription unavailable'; end if;
 if not coalesce(v_sub.is_active,false) or coalesce(v_sub.is_sample,false) or coalesce(v_sub.is_bnpl,false)
    or v_sub.source_bank_account_id is not null
    or coalesce(v_sub.currency_code,v_profile.currency_code,'GBP') <> coalesce(v_profile.currency_code,'GBP')
    or v_sub.next_billing_date is distinct from p_expected_due or v_sub.next_billing_date>p_today
    or (coalesce(v_sub.is_free_trial,false) and v_sub.trial_end_date>now()) then return null; end if;
 v_merchant := coalesce(nullif(btrim(v_sub.merchant),''),nullif(btrim(v_sub.name),''));
 if v_merchant is null or lower(v_merchant)='stash ai pro' then return null; end if;
 if v_sub.amount is null or v_sub.amount<=0 or v_sub.amount::text in ('NaN','Infinity','-Infinity') then raise exception 'Invalid amount'; end if;
 if coalesce(v_sub.cycle,v_sub.billing_cycle,'monthly') not in ('weekly','biweekly','monthly','yearly') then raise exception 'Invalid cycle'; end if;
 v_next := v_sub.next_billing_date;
 loop
   v_steps := v_steps+1;
   if v_steps>10000 then raise exception 'Invalid billing date'; end if;
   case coalesce(v_sub.cycle,v_sub.billing_cycle,'monthly')
    when 'weekly' then v_next:=v_next+7;
    when 'biweekly' then v_next:=v_next+14;
    else
      v_month := (date_trunc('month',v_next)+case when coalesce(v_sub.cycle,v_sub.billing_cycle)='yearly' then interval '1 year' else interval '1 month' end)::date;
      v_next := v_month + (least(greatest(coalesce(v_sub.billing_day,extract(day from v_sub.next_billing_date)::int),1),extract(day from (v_month+interval '1 month - 1 day'))::int)-1);
   end case;
   exit when v_next>p_today;
 end loop;
 -- A client-proposed match is evidence only after owner, source, amount and date checks.
 if p_matching_transaction is not null then
   select id into v_tx from public.transactions where id=p_matching_transaction and user_id=v_user
      and amount=-v_sub.amount and bank_account_id is null
      and created_at >= (p_today-1)::timestamptz and created_at < (p_today+2)::timestamptz;
   if v_tx is null then raise exception 'Invalid matching charge'; end if;
 end if;
 if v_tx is null then
   insert into public.transactions(user_id,amount,merchant,description,category,is_verified,external_id)
   values(v_user,-v_sub.amount,v_merchant,v_merchant||' – auto-billed subscription',coalesce(v_sub.category,'Subscriptions'),true,
     'subscription:'||v_sub.id::text||':'||p_expected_due::text)
   on conflict (user_id,external_id) where external_id is not null do nothing returning id into v_tx;
   if v_tx is not null then
     v_amount:=v_sub.amount;
     update public.profiles set manual_wallet_balance=coalesce(manual_wallet_balance,wallet_balance,0)-v_amount,
       wallet_balance=coalesce(wallet_balance,manual_wallet_balance,0)-v_amount where id=v_user;
   end if;
 end if;
 update public.subscriptions set next_billing_date=v_next where id=v_sub.id;
 select * into v_profile from public.profiles where id=v_user;
 return jsonb_build_object('amount',v_amount,'next_billing_date',v_next,'new_balance',coalesce(v_profile.manual_wallet_balance,v_profile.wallet_balance,0));
end;
$$;
revoke all on function public.bill_subscription(uuid,date,date,uuid) from public,anon;
grant execute on function public.bill_subscription(uuid,date,date,uuid) to authenticated;
commit;
notify pgrst,'reload schema';
