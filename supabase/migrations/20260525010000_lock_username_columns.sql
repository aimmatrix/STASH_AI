-- ============================================================================
-- Lock direct writes to username columns — funnel through set_username RPC
-- ============================================================================
-- The pre-existing "Users can update own profile" RLS policy is a blanket FOR
-- UPDATE with no column-level restriction. Without this hardening, an
-- authenticated user can call:
--   supabase.from('profiles').update({ username: 'admin', username_last_changed_at: null })
-- and bypass the set_username RPC's reserved-name and cooldown checks.
--
-- The CHECK constraint on username only enforces format (^[A-Za-z0-9_]{3,20}$),
-- not the reserved table.
--
-- Because `authenticated` and `anon` have a broad table-level GRANT ALL on
-- profiles, a column-level REVOKE has no effect. The correct approach is:
--   1. Revoke table-level UPDATE entirely.
--   2. Re-grant UPDATE on every column EXCEPT username and username_last_changed_at.
--
-- The SECURITY DEFINER set_username RPC runs as the function owner (postgres)
-- and is unaffected by table-level grants — it continues to work.
-- ============================================================================

-- Step 1: Revoke table-level UPDATE
REVOKE UPDATE ON profiles FROM authenticated;
REVOKE UPDATE ON profiles FROM anon;
REVOKE UPDATE ON profiles FROM PUBLIC;

-- Step 2: Re-grant UPDATE on all other columns (all 52 columns except username
-- and username_last_changed_at)
GRANT UPDATE (
    id,
    full_name,
    income_amount,
    daily_budget_goal,
    created_at,
    updated_at,
    region,
    currency_code,
    currency_symbol,
    monthly_budget,
    last_surplus_check,
    pay_frequency,
    base_pay_day,
    adjust_for_weekends,
    pay_day,
    working_days_only,
    next_payday,
    monthly_income,
    last_income_processed_at,
    primary_intent,
    wallet_balance,
    is_frozen,
    manual_wallet_balance,
    default_currency,
    age,
    gender,
    living_situation,
    occupation,
    budget_type,
    monthly_income_estimate,
    primary_goal,
    has_dependents,
    risk_tolerance,
    dependents,
    is_pro,
    budget_limits,
    current_account_balance,
    has_completed_onboarding,
    stripe_subscription_id,
    subscription_status,
    subscription_current_period_end,
    stripe_fc_account_id,
    bank_connected,
    bank_connected_at,
    atlas_messages_this_month,
    atlas_messages_reset_at,
    subscription_tier,
    subscription_expires_at,
    stretch_horizon_days,
    region_code,
    region_source,
    region_updated_at
) ON profiles TO authenticated;

GRANT UPDATE (
    id,
    full_name,
    income_amount,
    daily_budget_goal,
    created_at,
    updated_at,
    region,
    currency_code,
    currency_symbol,
    monthly_budget,
    last_surplus_check,
    pay_frequency,
    base_pay_day,
    adjust_for_weekends,
    pay_day,
    working_days_only,
    next_payday,
    monthly_income,
    last_income_processed_at,
    primary_intent,
    wallet_balance,
    is_frozen,
    manual_wallet_balance,
    default_currency,
    age,
    gender,
    living_situation,
    occupation,
    budget_type,
    monthly_income_estimate,
    primary_goal,
    has_dependents,
    risk_tolerance,
    dependents,
    is_pro,
    budget_limits,
    current_account_balance,
    has_completed_onboarding,
    stripe_subscription_id,
    subscription_status,
    subscription_current_period_end,
    stripe_fc_account_id,
    bank_connected,
    bank_connected_at,
    atlas_messages_this_month,
    atlas_messages_reset_at,
    subscription_tier,
    subscription_expires_at,
    stretch_horizon_days,
    region_code,
    region_source,
    region_updated_at
) ON profiles TO anon;
