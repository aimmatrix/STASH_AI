-- ═══════════════════════════════════════════════════════════════════════════
-- Canonical populations and money actions, as read-only views
-- 2026-10-10 (S3 measurement, plan §2/§8, audit §3.1 and Appendix A)
--
-- APPLIED to production 2026-10-10. Apply BY NAME through MCP apply_migration
-- (name: analytics_canonical_views), never `supabase db push`. Apply AFTER
-- 20261010152745_profiles_acquisition_attribution.sql: account_labels reads
-- profiles.acquisition_* and public.acquisition_rank().
--
-- Read-only: creates a schema and views, writes nothing, changes no existing
-- object. The `analytics` schema is NOT exposed to PostgREST and nobody but
-- service_role (and the owner) can use it; the views are security_invoker so a
-- stray grant could never show a client another person's rows.
-- Definitions: docs/metrics/definitions.md. Scorecard queries: scripts/ops/scorecard/.
--
-- Rollback: drop schema analytics cascade;
--
-- ── Reconciling "263" (data pack) with "268" (audit) ─────────────────────────
--   auth.users                                   312
--   − anonymous (is_anonymous)                    26   → population 'anonymous'
--   = registered (non-anonymous)                 286
--   − no profiles row                              5   → 'registered_no_profile' (UNCERTAIN, kept)
--   = registered with a profile                  281
--   − profiles.is_internal                        18   → 'internal'
--   = registered, profile, not internal          263   → 'registered' (account_confidence 'confirmed'
--                                                          unless a reason below applies)
--   real_accounts = 'registered' + 'registered_no_profile' = 268, the audit's figure
--   (its Appendix A SQL LEFT JOINs profiles, so the 5 profile-less auth users stay in).
--   Nobody is dropped for geography: market is a label, never a filter.
-- scripts/ops/scorecard/population_reconcile.sql prints these counts live.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create schema if not exists analytics;
revoke all on schema analytics from public, anon, authenticated;
grant usage on schema analytics to service_role;

-- A profile time zone Postgres recognises, else UTC. Clients can write
-- profiles.timezone (length-checked only) and one unknown name would make
-- `at time zone` fail a whole query, so every local-day calculation goes
-- through this (same guard as scripts/metrics/uk_activation_week1.sql).
create or replace function analytics.safe_tz(p_tz text)
 returns text
 language sql
 stable
 set search_path to ''
as $function$
    select coalesce(
        (select n.name from pg_catalog.pg_timezone_names n where n.name = nullif(btrim(p_tz), '') limit 1),
        'UTC')
$function$;

revoke all on function analytics.safe_tz(text) from public, anon, authenticated;
grant execute on function analytics.safe_tz(text) to service_role;

-- ── 1. Every auth user, labelled. ────────────────────────────────────────────
create or replace view analytics.account_labels with (security_invoker = true) as
select
    u.id                                         as user_id,
    u.created_at                                 as auth_created_at,
    p.created_at                                 as profile_created_at,
    coalesce(u.is_anonymous, false)              as is_anonymous,
    (p.id is not null)                           as has_profile,
    coalesce(p.is_internal, false)               as is_internal,
    -- Same rule as public.is_internal_email() (20260923100200), inlined so this
    -- view does not depend on that function existing. Label only.
    coalesce(
        lower(coalesce(u.email, '')) ~ '(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com)'
        or lower(coalesce(u.email, '')) ~ '(@example\.com$|@stashai-qa\.test$|^simverify|^aimmatrix)'
        or lower(coalesce(u.email, '')) ~ '@(stashai|astraai)\.co\.uk$',
        false)                                   as email_matches_internal_rule,
    coalesce(p.full_name ilike 'Alex Carter', false) as is_demo_persona,
    case
        when coalesce(u.is_anonymous, false) then 'anonymous'
        when p.id is null                    then 'registered_no_profile'
        when coalesce(p.is_internal, false)  then 'internal'
        else 'registered'
    end                                          as population,
    -- 'confirmed' = nothing doubtful; 'uncertain' = kept in real_accounts but
    -- reported separately (sensitivity view). Reasons are labels, not exclusions.
    case
        when coalesce(u.is_anonymous, false) or coalesce(p.is_internal, false) then 'n/a'
        when p.id is null or e.email_hit or coalesce(p.full_name ilike 'Alex Carter', false) then 'uncertain'
        else 'confirmed'
    end                                          as account_confidence,
    array_remove(array[
        case when p.id is null then 'no_profile_row' end,
        case when p.id is not null and not coalesce(p.is_internal, false) and e.email_hit
             then 'internal_email_pattern_not_flagged' end,
        case when coalesce(p.full_name ilike 'Alex Carter', false) and not coalesce(p.is_internal, false)
             then 'demo_persona_name' end
    ], null)                                     as uncertain_reasons,
    p.has_completed_onboarding,
    p.platform,
    p.app_version,
    upper(nullif(btrim(p.currency_code), ''))    as currency_code,
    -- Market: lib/market.ts marketFor() ('uk' | 'other' | 'unknown') and a finer
    -- label that names Nigeria. The first known of timezone, region, currency decides.
    case
        when g.tz is not null then case when g.tz in ('Europe/London','Europe/Belfast','Europe/Jersey','Europe/Guernsey','Europe/Isle_of_Man') then 'uk' else 'other' end
        when g.region is not null then case when g.region = 'GB' then 'uk' else 'other' end
        when g.currency is not null and g.currency <> 'GBP' then 'other'
        else 'unknown'
    end                                          as market,
    case
        when g.tz is not null then case when g.tz in ('Europe/London','Europe/Belfast','Europe/Jersey','Europe/Guernsey','Europe/Isle_of_Man') then 'uk'
                                        when g.tz = 'Africa/Lagos' then 'ng' else 'other' end
        when g.region is not null then case when g.region = 'GB' then 'uk' when g.region = 'NG' then 'ng' else 'other' end
        when g.currency is not null then case when g.currency = 'NGN' then 'ng' when g.currency = 'GBP' then 'unknown' else 'other' end
        else 'unknown'
    end                                          as market_detail,
    case when g.tz is not null then 'timezone' when g.region is not null then 'region'
         when g.currency is not null and g.currency <> 'GBP' then 'currency' else 'none' end as market_basis,
    analytics.safe_tz(p.timezone)                as tz_effective,
    -- Attribution as recorded by the app (record_acquisition) ...
    p.acquisition_source, p.acquisition_medium, p.acquisition_campaign,
    p.acquisition_method, p.acquisition_confidence, p.acquisition_captured_at,
    -- ... and what older accounts can be derived from, so history is not all 'unknown'.
    d.derived_source, d.derived_method,
    case
        when d.derived_method is not null
         and public.acquisition_rank(d.derived_method, 'high')
             > coalesce(public.acquisition_rank(p.acquisition_method, p.acquisition_confidence), -1)
            then d.derived_source
        else coalesce(p.acquisition_source, 'unknown')
    end                                          as source_effective,
    case
        when d.derived_method is not null
         and public.acquisition_rank(d.derived_method, 'high')
             > coalesce(public.acquisition_rank(p.acquisition_method, p.acquisition_confidence), -1)
            then d.derived_method
        else coalesce(p.acquisition_method, 'unknown')
    end                                          as method_effective,
    case
        when d.derived_method is not null
         and public.acquisition_rank(d.derived_method, 'high')
             > coalesce(public.acquisition_rank(p.acquisition_method, p.acquisition_confidence), -1) then 'derived'
        when p.acquisition_source is not null then 'recorded'
        else 'none'
    end                                          as attribution_origin
from auth.users u
left join public.profiles p on p.id = u.id
cross join lateral (
    -- Same rule as public.is_internal_email() (20260923100200), inlined so this
    -- view does not depend on that function existing. A label only.
    select coalesce(
        lower(coalesce(u.email, '')) ~ '(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com)'
        or lower(coalesce(u.email, '')) ~ '(@example\.com$|@stashai-qa\.test$|^simverify|^aimmatrix)'
        or lower(coalesce(u.email, '')) ~ '@(stashai|astraai)\.co\.uk$',
        false) as email_hit
) e
cross join lateral (
    select nullif(btrim(p.timezone), '')                as tz,
           nullif(upper(btrim(p.region_code)), '')      as region,
           nullif(upper(btrim(p.currency_code)), '')    as currency
) g
cross join lateral (
    select
        case when exists (select 1 from public.creator_promo_redemptions r where r.user_id = u.id) then 'creator'
             when p.referred_by is not null
               or exists (select 1 from public.referral_redemptions rr where rr.referee_id = u.id) then 'referral'
             when exists (select 1 from public.web_audits wa where wa.claimed_by = u.id) then 'web_money_check'
        end as derived_source,
        case when exists (select 1 from public.creator_promo_redemptions r where r.user_id = u.id) then 'creator_code'
             when p.referred_by is not null
               or exists (select 1 from public.referral_redemptions rr where rr.referee_id = u.id) then 'referral_code'
             when exists (select 1 from public.web_audits wa where wa.claimed_by = u.id) then 'web_handoff'
        end as derived_method
) d;

comment on view analytics.account_labels is
    'One row per auth.users row with population / account_confidence labels, market (a label, never a filter) and effective attribution. See 20261010152821 header for the 312 → 263 → 268 reconciliation.';

-- ── 2. Registered accounts that count as people. ────────────────────────────
-- Anonymous sessions and is_internal are out. Uncertain accounts STAY, labelled.
create or replace view analytics.real_accounts with (security_invoker = true) as
select * from analytics.account_labels
where population in ('registered', 'registered_no_profile');

comment on view analytics.real_accounts is
    'Registered, non-internal accounts (268 on 10 Oct = 263 confirmed + 5 without a profile row). Filter account_confidence = ''confirmed'' for the strict view.';

-- Anonymous sessions: not accounts, but they belong in pre-sign-up funnel denominators.
create or replace view analytics.anonymous_sessions with (security_invoker = true) as
select a.*, exists (select 1 from public.web_audits w where w.created_by = a.user_id) as has_web_audit
from analytics.account_labels a
where a.population = 'anonymous';

-- ── 3. Every candidate money action, classified. ─────────────────────────────
-- One row per transaction / plan save of a real account, with WHY it is excluded
-- (excluded_reason) or what kind of deliberate action it is (action_kind).
-- Time is recorded_at (database clock when Stash stored the row), never
-- created_at: scans and plans backdate created_at. Weeks are LOCAL ISO weeks
-- (Monday start) in the account's profile time zone, so a Sunday-night entry in
-- Lagos or London lands in the week the person lived it.
--   counts_strict  = deliberate and persisted (the definition in docs/metrics/definitions.md)
--   counts_lenient = strict + rows written inside the onboarding batch / setup plan save
--                    (the sensitivity view: the person typed them, but the flow asked them to)
-- is_inferred = the exclusion is a rule of thumb, not a certainty (labelled, not hidden).
create or replace view analytics.money_action_candidates with (security_invoker = true) as
with setup as (
    select t.user_id, min(t.recorded_at) as setup_at
    from public.transactions t
    where t.category = 'Initial Setup' or t.merchant = 'Starting Balance'
    group by t.user_id
),
actions as (
    -- Transactions.
    select
        t.user_id,
        t.recorded_at                                  as action_at,
        'transactions'::text                           as source_table,
        t.id::text                                     as source_id,
        case
            when t.source in ('statement_scan', 'statement_import') then 'scan_import'
            when t.category = 'Adjustment'                          then 'balance_correction'
            when t.category = 'Goal' and t.type = 'expense'         then 'goal_contribution'
            when t.category = 'Goal'                                then 'goal_withdrawal'
            when t.category = 'Manual Stash'                        then 'pot_move'
            when t.type = 'income'                                  then 'money_in'
            when t.type = 'expense'                                 then 'money_out'
            else 'transfer_other'
        end                                            as action_kind,
        case
            when coalesce(t.is_sample, false)                                                  then 'sample_row'
            when t.category = 'Initial Setup' or t.merchant = 'Starting Balance'               then 'setup_balance'
            when t.external_id like 'subscr%'                                                  then 'auto_billed_subscription'
            when t.external_id like 'split:%'                                                  then 'auto_split_ledger'
            -- lib/paydayTrigger.ts credits payday on open: merchant 'Income', no external_id,
            -- is_one_off false. A typed "add money" (AddCashModal) carries an external_id.
            when t.type = 'income' and t.category = 'Income' and t.merchant = 'Income'
                 and t.external_id is null and coalesce(t.is_one_off, false) = false           then 'auto_payday_income'
            when t.type = 'income' and t.category = 'Goal' and t.merchant like 'Refunded from%' then 'auto_goal_refund'
            when t.bank_account_id is not null
                 and (t.external_id is null or t.external_id not like 'local:%')               then 'bank_sync_import'
            -- Onboarding (lib/plan/planPersist.ts) writes the Starting Balance and the spend
            -- step's rows in one go: anything stored within 10 minutes of it is setup, not a habit.
            when s.setup_at is not null and t.merchant is distinct from 'Balance check-in'
                 and t.recorded_at between s.setup_at - interval '10 minutes' and s.setup_at + interval '10 minutes'
                                                                                               then 'onboarding_entry'
        end                                            as excluded_reason
    from public.transactions t
    left join setup s on s.user_id = t.user_id

    union all
    -- The weekly plan (one row per user: only the LATEST save is stored).
    select w.user_id, w.saved_at, 'weekly_plans', w.user_id::text, 'plan_save',
           case when (s.setup_at is not null and w.saved_at <= s.setup_at + interval '10 minutes')
                  or (s.setup_at is null and w.saved_at <= pr.created_at + interval '1 hour')
                then 'setup_plan_save' end
    from public.weekly_plans w
    left join setup s on s.user_id = w.user_id
    left join public.profiles pr on pr.id = w.user_id

    union all
    -- A planned big day or comeback the person started.
    select sp.user_id, sp.created_at, 'spend_plans', sp.id::text, 'spend_plan', null
    from public.spend_plans sp

    union all
    -- A goal plan the person accepted (only the latest acceptance is stored).
    select gp.user_id, gp.accepted_at, 'goal_plans', gp.id::text, 'goal_plan', null
    from public.goal_plans gp
)
select
    x.user_id,
    r.account_confidence,
    r.market,
    r.market_detail,
    x.action_at,
    (x.action_at at time zone r.tz_effective)::date                                   as action_local_date,
    date_trunc('week', x.action_at at time zone r.tz_effective)::date                 as week_start,
    x.source_table,
    x.source_id,
    x.action_kind,
    x.excluded_reason,
    (x.excluded_reason in ('auto_payday_income', 'bank_sync_import', 'onboarding_entry',
                           'auto_goal_refund', 'setup_plan_save'))                    as is_inferred,
    (x.excluded_reason is null)                                                       as counts_strict,
    (x.excluded_reason is null or x.excluded_reason in ('onboarding_entry', 'setup_plan_save')) as counts_lenient
from actions x
join analytics.real_accounts r on r.user_id = x.user_id;

comment on view analytics.money_action_candidates is
    'Every transaction / plan save of a real account with action_kind and excluded_reason. counts_strict is the scorecard definition; counts_lenient adds onboarding-batch rows as a sensitivity view.';

-- ── 4. The deliberate, persisted actions the scorecard counts. ──────────────
create or replace view analytics.money_actions with (security_invoker = true) as
select * from analytics.money_action_candidates where counts_strict;

-- One row per account per local ISO week with at least one deliberate action.
create or replace view analytics.weekly_value_activity with (security_invoker = true) as
select user_id, week_start, account_confidence, market_detail,
       count(*)                          as actions,
       count(distinct action_local_date) as active_days,
       array_agg(distinct action_kind)   as kinds
from analytics.money_actions
group by user_id, week_start, account_confidence, market_detail;

-- A returning weekly value user: a row here whose is_returning is true = a deliberate
-- action this week AND in an earlier week. The in-progress week is incomplete: the
-- scorecard marks it immature.
create or replace view analytics.returning_weekly_value_users with (security_invoker = true) as
select w.*,
       min(w.week_start) over (partition by w.user_id)                         as first_value_week,
       (w.week_start > min(w.week_start) over (partition by w.user_id))        as is_returning
from analytics.weekly_value_activity w;

-- First deliberate action after the account was created (the funnel's "first value").
create or replace view analytics.account_first_value with (security_invoker = true) as
select r.user_id,
       r.account_confidence, r.market, r.market_detail, r.platform, r.app_version,
       r.source_effective, r.method_effective, r.tz_effective,
       r.auth_created_at,
       (r.auth_created_at at time zone r.tz_effective)::date    as signup_local_date,
       fv.first_value_at,
       (fv.first_value_at at time zone r.tz_effective)::date    as first_value_local_date,
       fvl.first_value_lenient_at
from analytics.real_accounts r
left join lateral (
    select min(m.action_at) as first_value_at
    from analytics.money_actions m
    where m.user_id = r.user_id and m.action_at >= r.auth_created_at
) fv on true
left join lateral (
    select min(m.action_at) as first_value_lenient_at
    from analytics.money_action_candidates m
    where m.user_id = r.user_id and m.counts_lenient and m.action_at >= r.auth_created_at
) fvl on true;

grant select on analytics.account_labels, analytics.real_accounts, analytics.anonymous_sessions,
                analytics.money_action_candidates, analytics.money_actions,
                analytics.weekly_value_activity, analytics.returning_weekly_value_users,
                analytics.account_first_value
    to service_role;

commit;
