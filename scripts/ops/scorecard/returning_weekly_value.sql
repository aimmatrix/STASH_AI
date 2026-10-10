-- Scorecard 4a: RETURNING WEEKLY VALUE USERS. READ-ONLY. Needs migration 20261010152821.
-- Save as returning_weekly_value.json.
--
-- A returning weekly value user = a real (non-internal, non-anonymous) account with a deliberate,
-- persisted money action in this local ISO week AND in an earlier week
-- (docs/metrics/definitions.md). Strict counts analytics.money_actions; the lenient column also
-- counts onboarding-batch rows and a setup plan save (sensitivity view). The audit's "22 returning
-- weekly users" counts any activity and is NOT comparable: this is a new, stricter baseline.
--
-- week_complete is false for the current, unfinished week: show it, never read it as a drop.
-- Rows are by market (a label, not a filter) so the UK and Nigeria tests read separately;
-- uncertain_users = accounts labelled uncertain (analytics.account_labels.uncertain_reasons).
with weeks as (
    select gs::date as week_start
    from generate_series(date_trunc('week', now() at time zone 'UTC') - interval '77 days',
                         date_trunc('week', now() at time zone 'UTC'), interval '7 days') as gs
),
strict as (
    select user_id, week_start, market_detail, account_confidence, first_value_week, is_returning
    from analytics.returning_weekly_value_users
),
lenient_weeks as (
    select distinct user_id, week_start, market_detail, account_confidence
    from analytics.money_action_candidates
    where counts_lenient
),
lenient as (
    select l.*, (l.week_start > min(l.week_start) over (partition by l.user_id)) as is_returning,
           min(l.week_start) over (partition by l.user_id) as first_week
    from lenient_weeks l
)
select w.week_start::text                                  as week_start,
       (w.week_start + 6)::text                            as week_end,
       (w.week_start + 7 <= (now() at time zone 'UTC')::date) as week_complete,
       m.market,
       coalesce(count(s.user_id), 0)::int                  as weekly_value_users,
       coalesce(count(s.user_id) filter (where s.is_returning), 0)::int as returning_weekly_value_users,
       coalesce(count(s.user_id) filter (where s.first_value_week = w.week_start), 0)::int as new_value_users,
       coalesce(count(s.user_id) filter (where s.account_confidence = 'uncertain'), 0)::int as uncertain_users,
       coalesce((select count(*) from lenient l where l.week_start = w.week_start and l.market_detail = m.market), 0)::int as weekly_value_users_lenient,
       coalesce((select count(*) from lenient l where l.week_start = w.week_start and l.market_detail = m.market and l.is_returning), 0)::int as returning_weekly_value_users_lenient
from weeks w
cross join (values ('uk'), ('ng'), ('other'), ('unknown')) as m(market)
left join strict s on s.week_start = w.week_start and s.market_detail = m.market
group by w.week_start, m.market
order by w.week_start, m.market;
