-- ═══════════════════════════════════════════════════════════════════════════
-- Goal coach V1: accepted goal plans + an idempotent personal-goal saving RPC
-- 2026-10-08
--
-- APPLIED 2026-10-08 as version 20261008220034. Apply BY NAME through MCP apply_migration
-- (name: goal_plans), never `supabase db push` (local migrations without a
-- remote row). Release order:
--   1. this migration
--   2. deploy cashflow-summary (reads goal_plans for the plan-aware reserve)
--   3. deploy gemini-proxy (goal_coach_note action + saving-advice rules)
--   4. the app OTA
-- The app tolerates every step being missing: no table → plan activation is
-- disabled with an explanation; no record_personal_goal_saving → the legacy
-- add_personal_goal_savings path.
--
-- What a plan is: the user's own agreement for ONE goal ("£20 every Friday"),
-- kept apart from chat text so clearing a chat never erases it. Accepting a
-- plan records no money and moves no money. Its only financial effect is the
-- documented reservation rule in lib/goalReserve.ts (ReservableGoal.plan): an
-- accepted plan replaces that goal's deadline-derived hold in the daily
-- spending number with the plan's own schedule.
--
-- Privacy invariants:
--   • One row per (user, goal). Rows are readable by their OWNER only, and only
--     while the owner can still see the goal (owner or member). A member's
--     reason/constraint on a SHARED goal is never visible to other members or
--     to the group chat AI (lib/groupChatAiContext.ts never reads this table).
--   • Membership revoked → the row stops being readable and writable at once
--     (RLS calls is_goal_member at query time).
--   • No client INSERT/UPDATE/DELETE: every write goes through the SECURITY
--     DEFINER functions below, which check membership, validate amounts and
--     enforce revision + request-id idempotency.
--
-- Rollback (nothing else depends on these until the app ships):
--   drop function if exists public.record_personal_goal_saving(uuid, numeric, numeric, text, numeric, uuid);
--   drop function if exists public.clear_goal_plan(uuid, int);
--   drop function if exists public.set_goal_plan_snooze(uuid, date);
--   drop function if exists public.save_goal_plan(uuid, numeric, text, date, numeric, text, text, text, int, uuid, jsonb);
--   drop table if exists public.goal_plans;
--   drop index if exists public.goal_contributions_request_id_uniq;
--   alter table public.goal_contributions drop column if exists request_id;
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.goal_plans (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id           uuid NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
    user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    amount            numeric(14,3) NOT NULL CHECK (amount > 0 AND amount <= 10000000),
    currency_code     text NOT NULL,
    cadence           text NOT NULL CHECK (cadence IN ('weekly', 'fortnightly', 'monthly', 'when_paid')),
    first_due_date    date,
    checkpoint_amount numeric(14,3) CHECK (checkpoint_amount IS NULL OR checkpoint_amount > 0),
    reason            text CHECK (reason IS NULL OR char_length(reason) <= 140),
    constraint_note   text CHECK (constraint_note IS NULL OR char_length(constraint_note) <= 140),
    reminders         text NOT NULL DEFAULT 'in_app' CHECK (reminders IN ('in_app', 'off')),
    snoozed_until     date,
    status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cleared')),
    revision          int  NOT NULL DEFAULT 1,
    last_request_id   uuid,
    assumptions       jsonb NOT NULL DEFAULT '{}'::jsonb,
    accepted_at       timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT goal_plans_one_per_user_goal UNIQUE (goal_id, user_id),
    CONSTRAINT goal_plans_schedule_shape CHECK (
        (cadence = 'when_paid' AND first_due_date IS NULL)
        OR (cadence <> 'when_paid' AND first_due_date IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS goal_plans_user_idx ON public.goal_plans (user_id) WHERE status = 'active';

ALTER TABLE public.goal_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS goal_plans_select_own ON public.goal_plans;
CREATE POLICY goal_plans_select_own ON public.goal_plans
    FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()) AND public.is_goal_member(goal_id));

REVOKE ALL ON public.goal_plans FROM anon, authenticated;
GRANT SELECT ON public.goal_plans TO authenticated;
GRANT ALL ON public.goal_plans TO service_role;

-- ── save_goal_plan ──────────────────────────────────────────────────────────
-- Create or revise the caller's plan for a goal.
--   p_expected_revision: the revision the user reviewed (NULL = expects no
--     active plan). A mismatch returns revision_conflict with the current row,
--     so two devices cannot silently overwrite each other.
--   p_request_id: one per "Use this plan" tap. Replaying the same id returns
--     the stored row (duplicate = true) and changes nothing.
-- The currency is taken from the goal row, never from the client.
CREATE OR REPLACE FUNCTION public.save_goal_plan(
    p_goal_id            uuid,
    p_amount             numeric,
    p_cadence            text,
    p_first_due_date     date,
    p_checkpoint_amount  numeric,
    p_reason             text,
    p_constraint_note    text,
    p_reminders          text,
    p_expected_revision  int,
    p_request_id         uuid,
    p_assumptions        jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid   uuid := auth.uid();
    v_goal  goals%ROWTYPE;
    v_plan  goal_plans%ROWTYPE;
    v_reason text := NULLIF(btrim(COALESCE(p_reason, '')), '');
    v_note   text := NULLIF(btrim(COALESCE(p_constraint_note, '')), '');
BEGIN
    IF v_uid IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
    IF p_request_id IS NULL THEN RETURN jsonb_build_object('error', 'request_id_required'); END IF;

    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id;
    IF NOT FOUND OR NOT public.is_goal_member(p_goal_id) THEN
        RETURN jsonb_build_object('error', 'goal_not_found');
    END IF;
    IF v_goal.archived_at IS NOT NULL THEN RETURN jsonb_build_object('error', 'goal_archived'); END IF;

    IF p_amount IS NULL OR NOT (p_amount = p_amount) OR p_amount <= 0 OR p_amount > 10000000 THEN
        RETURN jsonb_build_object('error', 'invalid_amount');
    END IF;
    IF p_cadence NOT IN ('weekly', 'fortnightly', 'monthly', 'when_paid') THEN
        RETURN jsonb_build_object('error', 'invalid_cadence');
    END IF;
    IF (p_cadence = 'when_paid') <> (p_first_due_date IS NULL) THEN
        RETURN jsonb_build_object('error', 'invalid_schedule');
    END IF;
    -- One day of slack either side of the server's date for time zones.
    IF p_first_due_date IS NOT NULL AND (p_first_due_date < current_date - 1 OR p_first_due_date > current_date + 400) THEN
        RETURN jsonb_build_object('error', 'invalid_first_due_date');
    END IF;
    IF p_checkpoint_amount IS NOT NULL AND (p_checkpoint_amount <= 0 OR p_checkpoint_amount > GREATEST(COALESCE(v_goal.target_amount, 0), 0)) THEN
        RETURN jsonb_build_object('error', 'invalid_checkpoint');
    END IF;
    IF p_reminders NOT IN ('in_app', 'off') THEN RETURN jsonb_build_object('error', 'invalid_reminders'); END IF;
    IF char_length(COALESCE(v_reason, '')) > 140 OR char_length(COALESCE(v_note, '')) > 140 THEN
        RETURN jsonb_build_object('error', 'text_too_long');
    END IF;

    SELECT * INTO v_plan FROM goal_plans WHERE goal_id = p_goal_id AND user_id = v_uid FOR UPDATE;

    IF FOUND AND v_plan.last_request_id = p_request_id THEN
        RETURN jsonb_build_object('success', true, 'duplicate', true, 'plan', to_jsonb(v_plan));
    END IF;

    IF FOUND AND v_plan.status = 'active' THEN
        IF p_expected_revision IS DISTINCT FROM v_plan.revision THEN
            RETURN jsonb_build_object('error', 'revision_conflict', 'plan', to_jsonb(v_plan));
        END IF;
    ELSIF p_expected_revision IS NOT NULL THEN
        RETURN jsonb_build_object('error', 'revision_conflict', 'plan', CASE WHEN FOUND THEN to_jsonb(v_plan) ELSE NULL END);
    END IF;

    INSERT INTO goal_plans AS gp (
        goal_id, user_id, amount, currency_code, cadence, first_due_date, checkpoint_amount,
        reason, constraint_note, reminders, snoozed_until, status, revision, last_request_id,
        assumptions, accepted_at, updated_at
    ) VALUES (
        p_goal_id, v_uid, p_amount, COALESCE(NULLIF(v_goal.currency_code, ''), 'GBP'), p_cadence,
        p_first_due_date, p_checkpoint_amount, v_reason, v_note, p_reminders, NULL, 'active', 1,
        p_request_id, COALESCE(p_assumptions, '{}'::jsonb), now(), now()
    )
    ON CONFLICT (goal_id, user_id) DO UPDATE SET
        amount            = EXCLUDED.amount,
        currency_code     = EXCLUDED.currency_code,
        cadence           = EXCLUDED.cadence,
        first_due_date    = EXCLUDED.first_due_date,
        checkpoint_amount = EXCLUDED.checkpoint_amount,
        reason            = EXCLUDED.reason,
        constraint_note   = EXCLUDED.constraint_note,
        reminders         = EXCLUDED.reminders,
        snoozed_until     = NULL,
        status            = 'active',
        revision          = gp.revision + 1,
        last_request_id   = EXCLUDED.last_request_id,
        assumptions       = EXCLUDED.assumptions,
        accepted_at       = now(),
        updated_at        = now()
    RETURNING * INTO v_plan;

    RETURN jsonb_build_object('success', true, 'duplicate', false, 'plan', to_jsonb(v_plan));
END;
$function$;

-- ── set_goal_plan_snooze ────────────────────────────────────────────────────
-- Hide the plan's due prompt until a day (NULL = show again). Changes nothing
-- about money, balances, reservations or the plan's dates.
CREATE OR REPLACE FUNCTION public.set_goal_plan_snooze(p_goal_id uuid, p_until date)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_uid uuid := auth.uid(); v_plan goal_plans%ROWTYPE;
BEGIN
    IF v_uid IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
    IF NOT public.is_goal_member(p_goal_id) THEN RETURN jsonb_build_object('error', 'goal_not_found'); END IF;
    IF p_until IS NOT NULL AND p_until > current_date + 120 THEN RETURN jsonb_build_object('error', 'invalid_date'); END IF;
    UPDATE goal_plans SET snoozed_until = p_until, updated_at = now()
    WHERE goal_id = p_goal_id AND user_id = v_uid AND status = 'active'
    RETURNING * INTO v_plan;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'plan_not_found'); END IF;
    RETURN jsonb_build_object('success', true, 'plan', to_jsonb(v_plan));
END;
$function$;

-- ── clear_goal_plan ─────────────────────────────────────────────────────────
-- Stop using a plan. The row is kept as 'cleared' so the revision keeps
-- counting (a stale device cannot resurrect it with an old revision).
CREATE OR REPLACE FUNCTION public.clear_goal_plan(p_goal_id uuid, p_expected_revision int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_uid uuid := auth.uid(); v_plan goal_plans%ROWTYPE;
BEGIN
    IF v_uid IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
    IF NOT public.is_goal_member(p_goal_id) THEN RETURN jsonb_build_object('error', 'goal_not_found'); END IF;
    SELECT * INTO v_plan FROM goal_plans WHERE goal_id = p_goal_id AND user_id = v_uid FOR UPDATE;
    IF NOT FOUND OR v_plan.status <> 'active' THEN RETURN jsonb_build_object('success', true, 'cleared', false); END IF;
    IF p_expected_revision IS DISTINCT FROM v_plan.revision THEN
        RETURN jsonb_build_object('error', 'revision_conflict', 'plan', to_jsonb(v_plan));
    END IF;
    UPDATE goal_plans SET status = 'cleared', revision = revision + 1, updated_at = now()
    WHERE id = v_plan.id;
    RETURN jsonb_build_object('success', true, 'cleared', true);
END;
$function$;

-- ── record_personal_goal_saving ─────────────────────────────────────────────
-- Atomic, idempotent "Add savings" for a PERSONAL goal. Replaces the
-- three-call client sequence (add_personal_goal_savings → adjust_wallet_balance
-- → transactions insert) whose retry after a lost response could record the
-- contribution or debit the wallet twice. Here all three happen in ONE
-- transaction keyed by p_request_id: a replay returns the stored contribution
-- (duplicate = true) and touches nothing.
--
-- Also fixes provenance: source_amount / source_currency / exchange_rate are
-- what the user actually typed, not a copy of the goal amount.
ALTER TABLE public.goal_contributions ADD COLUMN IF NOT EXISTS request_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS goal_contributions_request_id_uniq
    ON public.goal_contributions (contributor_id, request_id) WHERE request_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.record_personal_goal_saving(
    p_goal_id        uuid,
    p_goal_amount    numeric,
    p_source_amount  numeric,
    p_source_currency text,
    p_exchange_rate  numeric,
    p_request_id     uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid uuid := auth.uid();
    v_goal goals%ROWTYPE;
    v_profile_currency text;
    v_contribution_id uuid;
    v_existing goal_contributions%ROWTYPE;
    v_new_total numeric;
BEGIN
    IF v_uid IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
    IF p_request_id IS NULL THEN RETURN jsonb_build_object('error', 'request_id_required'); END IF;
    IF p_goal_amount IS NULL OR NOT (p_goal_amount = p_goal_amount) OR p_goal_amount <= 0 OR p_goal_amount > 10000000
       OR p_source_amount IS NULL OR NOT (p_source_amount = p_source_amount) OR p_source_amount <= 0 OR p_source_amount > 10000000
       OR p_exchange_rate IS NULL OR NOT (p_exchange_rate = p_exchange_rate) OR p_exchange_rate <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Saving amount must be greater than zero.');
    END IF;

    -- Replay of a request that already landed: report it, change nothing.
    SELECT * INTO v_existing FROM goal_contributions
    WHERE contributor_id = v_uid AND request_id = p_request_id;
    IF FOUND THEN
        SELECT current_amount INTO v_new_total FROM goals WHERE id = v_existing.goal_id;
        RETURN jsonb_build_object('success', true, 'duplicate', true,
            'contribution_id', v_existing.id, 'recorded_amount', v_existing.amount, 'new_total', v_new_total);
    END IF;

    SELECT * INTO v_goal FROM goals
    WHERE id = p_goal_id AND user_id = v_uid AND COALESCE(is_shared, false) = false
    FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'goal_not_found', 'message', 'Personal goal not found or not owned by you.');
    END IF;
    IF v_goal.archived_at IS NOT NULL THEN
        RETURN jsonb_build_object('error', 'goal_archived', 'message', 'This goal is archived.');
    END IF;

    SELECT COALESCE(NULLIF(currency_code, ''), 'GBP') INTO v_profile_currency FROM profiles WHERE id = v_uid;
    IF upper(COALESCE(p_source_currency, '')) <> upper(COALESCE(v_profile_currency, '')) THEN
        RETURN jsonb_build_object('error', 'currency_mismatch', 'message', 'Your currency changed. Please review the amount again.');
    END IF;
    IF upper(p_source_currency) = upper(COALESCE(NULLIF(v_goal.currency_code, ''), v_profile_currency))
       AND (abs(p_goal_amount - p_source_amount) > 0.001 OR p_exchange_rate <> 1) THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Amounts in the same currency must match.');
    END IF;

    INSERT INTO goal_contributions (goal_id, contributor_id, amount, note, source_amount, source_currency, exchange_rate, request_id)
    VALUES (p_goal_id, v_uid, p_goal_amount, NULL, p_source_amount, upper(p_source_currency), p_exchange_rate, p_request_id)
    ON CONFLICT (contributor_id, request_id) WHERE request_id IS NOT NULL DO NOTHING
    RETURNING id INTO v_contribution_id;

    IF v_contribution_id IS NULL THEN
        -- Lost a race with a concurrent replay of the same request.
        SELECT * INTO v_existing FROM goal_contributions WHERE contributor_id = v_uid AND request_id = p_request_id;
        RETURN jsonb_build_object('success', true, 'duplicate', true,
            'contribution_id', v_existing.id, 'recorded_amount', v_existing.amount, 'new_total', v_goal.current_amount);
    END IF;

    UPDATE goals SET current_amount = COALESCE(current_amount, 0) + p_goal_amount
    WHERE id = p_goal_id
    RETURNING current_amount INTO v_new_total;

    -- Wallet debit in the typed (profile) currency, with adjust_wallet_balance's locking.
    PERFORM 1 FROM profiles WHERE id = v_uid FOR UPDATE;
    UPDATE profiles
    SET manual_wallet_balance = COALESCE(manual_wallet_balance, 0) - p_source_amount,
        wallet_balance        = COALESCE(wallet_balance, 0)        - p_source_amount
    WHERE id = v_uid;

    -- Audit mirror row (category 'Goal' is excluded from spend), deduped by external_id.
    INSERT INTO transactions (user_id, amount, merchant, category, type, created_at, external_id, currency_code)
    VALUES (v_uid, -p_source_amount, 'Saved to ' || COALESCE(NULLIF(v_goal.name, ''), 'Goal'), 'Goal', 'expense',
            now(), 'goalsave:' || p_request_id::text, upper(p_source_currency))
    ON CONFLICT (user_id, external_id) WHERE external_id IS NOT NULL DO NOTHING;

    RETURN jsonb_build_object(
        'success', true,
        'duplicate', false,
        'contribution_id', v_contribution_id,
        'recorded_amount', p_goal_amount,
        'new_total', v_new_total,
        'goal_reached', v_new_total >= v_goal.target_amount AND COALESCE(v_goal.current_amount, 0) < v_goal.target_amount
    );
END;
$function$;

-- PUBLIC execute leaks to anon (repo gotcha). Authenticated + service_role only.
REVOKE ALL ON FUNCTION public.save_goal_plan(uuid, numeric, text, date, numeric, text, text, text, int, uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_goal_plan_snooze(uuid, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.clear_goal_plan(uuid, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_personal_goal_saving(uuid, numeric, numeric, text, numeric, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_goal_plan(uuid, numeric, text, date, numeric, text, text, text, int, uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_goal_plan_snooze(uuid, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.clear_goal_plan(uuid, int) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_personal_goal_saving(uuid, numeric, numeric, text, numeric, uuid) TO authenticated, service_role;
