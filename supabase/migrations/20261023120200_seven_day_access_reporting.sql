-- Seven-day access pilot: assigned-cohort readout (23 Oct 2026).
--
-- Service-role only. Implements the analysis plan in
-- docs/implementation/stash-experience/EXPERIMENT.md:
--   * denominator = every assigned member (intention to treat), including
--     non-buyers, members who never started, members whose checkout failed
--     and members whose account was later deleted (user_id null). Members
--     flagged is_test are excluded and counted separately.
--   * horizon measured from assignment; only cohorts whose horizon has fully
--     elapsed at p_as_of are "matured". Immature rows are reported apart. The
--     30-day conversion has its own 30-day-matured denominator.
--   * revenue = PRODUCTION RevenueCat events already deduplicated by event id
--     (revenuecat_webhook_events primary key), in purchased currency, never
--     summed across currencies. Negative prices are reversals (refunds).
--     Gross only: store commission and VAT are applied by the caller's
--     p_takehome assumption and labelled as an estimate.
--   * variable AI cost = ai_calls tokens x p_token_prices (per million
--     tokens, by model); unknown models are counted, not priced.
--   * the app grant is never revenue, never a store trial.
begin;

create or replace function public.access_pilot_report(
  p_as_of timestamptz default now(),
  p_horizon_days integer default 60,
  p_takehome numeric default null,
  p_token_prices jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_out jsonb := '[]'::jsonb;
  r record;
begin
  if p_horizon_days not between 1 and 400 then raise exception 'horizon out of range'; end if;
  for r in
    with members as (
      select m.id as member_id, m.user_id, coalesce(m.arm, 'none') as arm, coalesce(m.experiment_key, 'none') as experiment_key,
             coalesce(m.arm_assigned_at, m.joined_at) as assigned_at, m.is_test,
             g.started_at, g.ends_at,
             coalesce(m.arm_assigned_at, m.joined_at) + make_interval(days => p_horizon_days) <= p_as_of as matured,
             coalesce(m.arm_assigned_at, m.joined_at) + interval '30 days' <= p_as_of as matured_30d
        from public.access_pilot_members m
        left join public.access_grants g on g.member_id = m.id
       where coalesce(m.arm_assigned_at, m.joined_at) <= p_as_of
    ),
    revenue as (
      select mb.member_id, e.currency,
             sum(e.price_in_purchased_currency) filter (where e.price_in_purchased_currency > 0) as gross,
             sum(-e.price_in_purchased_currency) filter (where e.price_in_purchased_currency < 0) as reversed,
             min(e.event_at) filter (where e.event_type in ('INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE')
                                        and e.price_in_purchased_currency > 0) as first_paid_at,
             count(*) filter (where e.event_type = 'RENEWAL' and e.price_in_purchased_currency > 0) as renewals
        from members mb
        join public.revenuecat_webhook_events e on e.user_id = mb.user_id
       where upper(coalesce(e.environment, '')) = 'PRODUCTION'
         and e.event_at >= mb.assigned_at
         and e.event_at < least(p_as_of, mb.assigned_at + make_interval(days => p_horizon_days))
       group by mb.member_id, e.currency
    ),
    sandbox as (
      select count(*) as n
        from members mb join public.revenuecat_webhook_events e on e.user_id = mb.user_id
       where upper(coalesce(e.environment, '')) <> 'PRODUCTION'
    ),
    cost as (
      select mb.member_id,
             sum(coalesce(c.input_tokens, 0)) as input_tokens,
             sum(coalesce(c.output_tokens, 0)) as output_tokens,
             sum(coalesce(c.input_tokens, 0) / 1e6 * ((p_token_prices -> c.model ->> 'input')::numeric)
               + coalesce(c.output_tokens, 0) / 1e6 * ((p_token_prices -> c.model ->> 'output')::numeric)) as priced_cost,
             count(*) filter (where not (p_token_prices ? coalesce(c.model, ''))) as unpriced_calls
        from members mb
        join public.ai_calls c on c.user_id = mb.user_id
       where c.created_at >= mb.assigned_at
         and c.created_at < least(p_as_of, mb.assigned_at + make_interval(days => p_horizon_days))
       group by mb.member_id
    ),
    per_member as (
      select mb.*, rv.first_paid_at, coalesce(rv.renewals, 0) as renewals,
             coalesce(ct.priced_cost, 0) as priced_cost, coalesce(ct.unpriced_calls, 0) as unpriced_calls
        from members mb
        left join (select member_id, min(first_paid_at) as first_paid_at, sum(renewals) as renewals
                     from revenue group by member_id) rv on rv.member_id = mb.member_id
        left join cost ct on ct.member_id = mb.member_id
    )
    select pm.experiment_key, pm.arm,
           count(*) filter (where not pm.is_test) as assigned,
           count(*) filter (where pm.is_test) as excluded_test,
           count(*) filter (where not pm.is_test and pm.matured) as assigned_matured,
           count(*) filter (where not pm.is_test and pm.user_id is null) as deleted_accounts,
           count(*) filter (where not pm.is_test and pm.started_at is not null) as started,
           count(*) filter (where not pm.is_test and pm.matured_30d) as assigned_matured_30d,
           count(*) filter (where not pm.is_test and pm.matured_30d and pm.first_paid_at is not null
                              and pm.first_paid_at < pm.assigned_at + interval '30 days') as paid_within_30d,
           count(*) filter (where not pm.is_test and pm.matured and pm.first_paid_at is not null) as paid_within_horizon_matured,
           sum(pm.renewals) filter (where not pm.is_test and pm.matured) as renewals_matured,
           (select jsonb_object_agg(s.currency, jsonb_build_object('gross', s.g, 'reversed', s.rv))
              from (select coalesce(rv.currency, 'unknown') as currency, sum(coalesce(rv.gross, 0)) g, sum(coalesce(rv.reversed, 0)) rv
                      from revenue rv join members x on x.member_id = rv.member_id
                     where x.experiment_key = pm.experiment_key and x.arm = pm.arm and not x.is_test and x.matured
                     group by 1) s) as revenue_matured_by_currency,
           sum(pm.priced_cost) filter (where not pm.is_test and pm.matured) as ai_cost_matured,
           sum(pm.unpriced_calls) filter (where not pm.is_test and pm.matured) as unpriced_ai_calls_matured,
           (select n from sandbox) as sandbox_events_excluded
      from per_member pm
     group by pm.experiment_key, pm.arm
     order by pm.experiment_key, pm.arm
  loop
    v_out := v_out || jsonb_build_object(
      'experiment_key', r.experiment_key, 'arm', r.arm,
      'assigned', r.assigned, 'assigned_matured', r.assigned_matured,
      'excluded_test', r.excluded_test, 'deleted_accounts', r.deleted_accounts,
      'started', r.started, 'assigned_matured_30d', r.assigned_matured_30d, 'paid_within_30d', r.paid_within_30d,
      'paid_within_horizon_matured', r.paid_within_horizon_matured,
      'renewals_matured', coalesce(r.renewals_matured, 0),
      'revenue_matured_by_currency', coalesce(r.revenue_matured_by_currency, '{}'::jsonb),
      'ai_cost_matured', coalesce(r.ai_cost_matured, 0),
      'unpriced_ai_calls_matured', coalesce(r.unpriced_ai_calls_matured, 0),
      'sandbox_events_excluded', r.sandbox_events_excluded,
      -- GBP only, and only with an explicit take-home assumption.
      'net_contribution_per_matured_account_gbp_estimate', case
        when p_takehome is null or r.assigned_matured = 0 then null
        else round((coalesce((r.revenue_matured_by_currency -> 'GBP' ->> 'gross')::numeric, 0) * p_takehome
                    - coalesce((r.revenue_matured_by_currency -> 'GBP' ->> 'reversed')::numeric, 0) * p_takehome
                    - coalesce(r.ai_cost_matured, 0)) / r.assigned_matured, 4) end,
      'horizon_days', p_horizon_days, 'as_of', p_as_of);
  end loop;
  return jsonb_build_object('rows', v_out,
    'notes', jsonb_build_array(
      'Intention to treat: every assigned member counts, including non-buyers, failures and deleted accounts.',
      'Revenue is gross purchased-currency RevenueCat PRODUCTION events; net figures are estimates using p_takehome.',
      'AI cost covers ai_calls tokens priced by p_token_prices only; voice/STT/TTS and fixed costs are not included.',
      'Immature cohorts are excluded from matured figures; a small sample is inconclusive by design.'));
end $$;
revoke all on function public.access_pilot_report(timestamptz, integer, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.access_pilot_report(timestamptz, integer, numeric, jsonb) to service_role;

commit;
