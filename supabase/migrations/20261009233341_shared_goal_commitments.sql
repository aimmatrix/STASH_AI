-- ═══════════════════════════════════════════════════════════════════════════
-- Shared goal planning: members' explicitly shared commitments + an
-- idempotent shared-goal contribution
-- 2026-10-09
--
-- APPLIED 2026-10-10 as version 20261009233341. Apply BY NAME through MCP apply_migration
-- (name: shared_goal_commitments), never `supabase db push`. Requires
-- 20261008220034_goal_plans (applied 2026-10-08). Rehearse first:
--   PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
--     node scripts/audit/shared-goal-commitments-smoke.mjs
-- Release order: this migration → app OTA (no edge-function dependency; the
-- gemini-proxy shared-plan rules are optional and the client degrades).
--
-- What a shared commitment is: a member's OWN goal_plans row on a shared goal
-- with shared_with_group = true. It REUSES goal_plans instead of adding a
-- parallel table, which gives three guarantees for free:
--   • one row per (member, goal) → a member can never hold both a private plan
--     and a shared commitment, so the dashboard can never reserve twice;
--   • the canonical reservation rule (lib/goalReserve.ts ReservableGoal.plan,
--     mirrored in cashflow-summary) already reads the VIEWER's own row only, so
--     a commitment holds back only that member's own amount, under the cap;
--   • revision + request-id idempotency, membership revocation and owner-only
--     row RLS are unchanged.
--
-- What other members can see: ONLY through get_shared_goal_plan below, and
-- only these columns: user_id, amount, currency_code, cadence, first_due_date,
-- revision, accepted_at, updated_at (+ a derived recorded total). Never the
-- private reason, constraint note, checkpoint, reminders, snooze or
-- assumptions. A plan that was never explicitly shared is never returned.
--
-- Accepting or revising a commitment records no money and moves no money.
--
-- Rollback (nothing else depends on these until the app ships):
--   drop function if exists public.record_shared_goal_contribution(uuid, numeric, numeric, text, numeric, numeric, text, uuid, uuid);
--   drop function if exists public.get_shared_goal_plan(uuid);
--   drop function if exists public.save_shared_goal_commitment(uuid, numeric, text, date, int, uuid);
--   -- then re-run the save_goal_plan / clear_goal_plan bodies from 20261008220034_goal_plans.sql
--   alter table public.goal_plans drop column if exists shared_at;
--   alter table public.goal_plans drop column if exists shared_with_group;
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE public.goal_plans ADD COLUMN IF NOT EXISTS shared_with_group boolean NOT NULL DEFAULT false;
ALTER TABLE public.goal_plans ADD COLUMN IF NOT EXISTS shared_at timestamptz;

CREATE INDEX IF NOT EXISTS goal_plans_shared_goal_idx
    ON public.goal_plans (goal_id) WHERE status = 'active' AND shared_with_group;

-- ── save_shared_goal_commitment ─────────────────────────────────────────────
-- Create, revise or share the CALLER's own commitment on a shared goal. The
-- owner cannot write another member's commitment: the row is always the
-- caller's (user_id = auth.uid()), there is no user parameter.
--   p_expected_revision: the revision the member reviewed (NULL = expects no
--     active plan). Mismatch → revision_conflict with the caller's own row.
--   p_request_id: one per "Share my commitment" tap; a replay returns the
--     stored row (duplicate = true) and changes nothing.
-- The caller's private fields (reason, constraint note, checkpoint,
-- reminders) are kept untouched and are never returned to anyone else.
CREATE OR REPLACE FUNCTION public.save_shared_goal_commitment(
    p_goal_id            uuid,
    p_amount             numeric,
    p_cadence            text,
    p_first_due_date     date,
    p_expected_revision  int,
    p_request_id         uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid  uuid := auth.uid();
    v_goal goals%ROWTYPE;
    v_plan goal_plans%ROWTYPE;
BEGIN
    IF v_uid IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
    IF p_request_id IS NULL THEN RETURN jsonb_build_object('error', 'request_id_required'); END IF;

    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id;
    IF NOT FOUND OR NOT public.is_goal_member(p_goal_id) THEN
        RETURN jsonb_build_object('error', 'goal_not_found');
    END IF;
    IF COALESCE(v_goal.is_shared, false) = false THEN RETURN jsonb_build_object('error', 'not_shared'); END IF;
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
    IF p_first_due_date IS NOT NULL AND (p_first_due_date < current_date - 1 OR p_first_due_date > current_date + 400) THEN
        RETURN jsonb_build_object('error', 'invalid_first_due_date');
    END IF;

    SELECT * INTO v_plan FROM goal_plans WHERE goal_id = p_goal_id AND user_id = v_uid FOR UPDATE;

    IF FOUND AND v_plan.last_request_id = p_request_id THEN
        RETURN jsonb_build_object('success', true, 'duplicate', true, 'commitment', public.shared_commitment_json(v_plan));
    END IF;

    IF FOUND AND v_plan.status = 'active' THEN
        IF p_expected_revision IS DISTINCT FROM v_plan.revision THEN
            RETURN jsonb_build_object('error', 'revision_conflict', 'commitment',
                CASE WHEN v_plan.shared_with_group THEN public.shared_commitment_json(v_plan) ELSE NULL END,
                'revision', v_plan.revision);
        END IF;
    ELSIF p_expected_revision IS NOT NULL THEN
        RETURN jsonb_build_object('error', 'revision_conflict', 'commitment', NULL,
            'revision', CASE WHEN FOUND THEN v_plan.revision ELSE NULL END);
    END IF;

    INSERT INTO goal_plans AS gp (
        goal_id, user_id, amount, currency_code, cadence, first_due_date, checkpoint_amount,
        reason, constraint_note, reminders, snoozed_until, status, revision, last_request_id,
        assumptions, accepted_at, updated_at, shared_with_group, shared_at
    ) VALUES (
        p_goal_id, v_uid, p_amount, COALESCE(NULLIF(v_goal.currency_code, ''), 'GBP'), p_cadence,
        p_first_due_date, NULL, NULL, NULL, 'in_app', NULL, 'active', 1, p_request_id,
        '{}'::jsonb, now(), now(), true, now()
    )
    ON CONFLICT (goal_id, user_id) DO UPDATE SET
        amount            = EXCLUDED.amount,
        currency_code     = EXCLUDED.currency_code,
        cadence           = EXCLUDED.cadence,
        first_due_date    = EXCLUDED.first_due_date,
        -- A checkpoint above a changed target would be invalid; keep it only if it still fits.
        checkpoint_amount = CASE WHEN gp.checkpoint_amount IS NOT NULL
                                  AND gp.checkpoint_amount <= GREATEST(COALESCE(v_goal.target_amount, 0), 0)
                                 THEN gp.checkpoint_amount ELSE NULL END,
        snoozed_until     = NULL,
        status            = 'active',
        revision          = gp.revision + 1,
        last_request_id   = EXCLUDED.last_request_id,
        accepted_at       = now(),
        updated_at        = now(),
        shared_with_group = true,
        shared_at         = now()
    RETURNING * INTO v_plan;

    RETURN jsonb_build_object('success', true, 'duplicate', false, 'commitment', public.shared_commitment_json(v_plan));
END;
$function$;

-- The ONLY projection of a goal_plans row other members may see.
CREATE OR REPLACE FUNCTION public.shared_commitment_json(p goal_plans)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT jsonb_build_object(
        'user_id', p.user_id,
        'amount', p.amount,
        'currency_code', p.currency_code,
        'cadence', p.cadence,
        'first_due_date', p.first_due_date,
        'revision', p.revision,
        'accepted_at', p.accepted_at,
        'updated_at', p.updated_at
    );
$function$;

-- ── get_shared_goal_plan ────────────────────────────────────────────────────
-- Everything a member needs to see the same persisted group plan, without an
-- AI call: verified roster (owner once, then members), explicitly shared
-- commitments of CURRENT members only, each with the member's net recorded
-- amount since that commitment was accepted (contributions − withdrawals, goal
-- currency), and a group-level 30-day activity summary that keeps additions
-- and withdrawals apart. Read-only; the caller must be a member right now.
CREATE OR REPLACE FUNCTION public.get_shared_goal_plan(p_goal_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid  uuid := auth.uid();
    v_goal goals%ROWTYPE;
    v_members jsonb;
    v_commitments jsonb;
    v_activity jsonb;
BEGIN
    IF v_uid IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND COALESCE(is_shared, false) = true;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'goal_not_found'); END IF;
    IF NOT public.is_goal_member(p_goal_id) THEN RETURN jsonb_build_object('error', 'not_a_member'); END IF;

    WITH roster AS (
        SELECT v_goal.user_id AS uid, true AS is_owner, v_goal.created_at AS joined_at
        UNION
        SELECT gc.user_id, false, NULL::timestamptz
        FROM goal_contributors gc
        WHERE gc.goal_id = p_goal_id AND gc.user_id <> v_goal.user_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('user_id', r.uid, 'is_owner', r.is_owner)
                              ORDER BY r.is_owner DESC, r.uid), '[]'::jsonb)
    INTO v_members
    FROM roster r;

    SELECT COALESCE(jsonb_agg(
        public.shared_commitment_json(gp) || jsonb_build_object(
            'recorded_net_since_accept',
            COALESCE((SELECT SUM(c.amount) FROM goal_contributions c
                      WHERE c.goal_id = gp.goal_id AND c.contributor_id = gp.user_id AND c.created_at >= gp.accepted_at), 0)
          - COALESCE((SELECT SUM(w.amount) FROM goal_withdrawals w
                      WHERE w.goal_id = gp.goal_id AND w.withdrawer_id = gp.user_id AND w.created_at >= gp.accepted_at), 0)
        ) ORDER BY gp.accepted_at), '[]'::jsonb)
    INTO v_commitments
    FROM goal_plans gp
    WHERE gp.goal_id = p_goal_id
      AND gp.status = 'active'
      AND gp.shared_with_group
      AND (gp.user_id = v_goal.user_id
           OR EXISTS (SELECT 1 FROM goal_contributors gc WHERE gc.goal_id = p_goal_id AND gc.user_id = gp.user_id));

    SELECT jsonb_build_object(
        'window_days', 30,
        'added', COALESCE((SELECT SUM(amount) FROM goal_contributions
                           WHERE goal_id = p_goal_id AND created_at >= now() - interval '30 days'), 0),
        'contributions_count', (SELECT COUNT(*) FROM goal_contributions
                                WHERE goal_id = p_goal_id AND created_at >= now() - interval '30 days'),
        'withdrawn', COALESCE((SELECT SUM(amount) FROM goal_withdrawals
                               WHERE goal_id = p_goal_id AND created_at >= now() - interval '30 days'), 0),
        'withdrawals_count', (SELECT COUNT(*) FROM goal_withdrawals
                              WHERE goal_id = p_goal_id AND created_at >= now() - interval '30 days'),
        'last_contribution_at', (SELECT MAX(created_at) FROM goal_contributions WHERE goal_id = p_goal_id)
    ) INTO v_activity;

    RETURN jsonb_build_object(
        'goal', jsonb_build_object(
            'id', v_goal.id,
            'user_id', v_goal.user_id,
            'target_amount', v_goal.target_amount,
            'current_amount', v_goal.current_amount,
            'target_date', v_goal.target_date,
            'currency_code', v_goal.currency_code,
            'archived_at', v_goal.archived_at
        ),
        'members', v_members,
        'commitments', v_commitments,
        'activity', v_activity,
        'caller_id', v_uid,
        'generated_at', now()
    );
END;
$function$;

-- ── save_goal_plan (replaces 20261008220034) ────────────────────────────────
-- Unchanged except: a SHARED commitment cannot be edited through the private
-- path (that would change what the group sees without the "what members will
-- see" review), and a private save always leaves shared_with_group off.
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

    IF FOUND AND v_plan.status = 'active' AND v_plan.shared_with_group THEN
        RETURN jsonb_build_object('error', 'shared_commitment', 'plan', to_jsonb(v_plan));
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
        assumptions, accepted_at, updated_at, shared_with_group, shared_at
    ) VALUES (
        p_goal_id, v_uid, p_amount, COALESCE(NULLIF(v_goal.currency_code, ''), 'GBP'), p_cadence,
        p_first_due_date, p_checkpoint_amount, v_reason, v_note, p_reminders, NULL, 'active', 1,
        p_request_id, COALESCE(p_assumptions, '{}'::jsonb), now(), now(), false, NULL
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
        updated_at        = now(),
        shared_with_group = false,
        shared_at         = NULL
    RETURNING * INTO v_plan;

    RETURN jsonb_build_object('success', true, 'duplicate', false, 'plan', to_jsonb(v_plan));
END;
$function$;

-- ── clear_goal_plan (replaces 20261008220034) ───────────────────────────────
-- Ending a plan also stops sharing it: a later private plan never reappears
-- in the group plan by accident. Recorded savings and history are untouched.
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
    UPDATE goal_plans
    SET status = 'cleared', revision = revision + 1, updated_at = now(), shared_with_group = false, shared_at = NULL
    WHERE id = v_plan.id;
    RETURN jsonb_build_object('success', true, 'cleared', true);
END;
$function$;

-- ── record_shared_goal_contribution ─────────────────────────────────────────
-- Atomic, idempotent "Add contribution" for a SHARED goal. Replaces the
-- client's add_shared_goal_contribution → sub-goal follow-up UPDATE →
-- adjust_wallet_balance → transactions insert sequence, where a lost response
-- and a retry could record the contribution or debit the wallet twice, and a
-- failed wallet step left the money counted in both places. Here every step
-- happens in ONE transaction keyed by p_request_id: a replay returns the
-- stored contribution (duplicate = true) and touches nothing.
--
--   p_goal_amount   — what lands on the goal, in the GOAL currency
--   p_source_amount / p_source_currency / p_exchange_rate — what was typed
--   p_wallet_amount — the wallet debit, in the caller's PROFILE currency
CREATE OR REPLACE FUNCTION public.record_shared_goal_contribution(
    p_goal_id         uuid,
    p_goal_amount     numeric,
    p_source_amount   numeric,
    p_source_currency text,
    p_exchange_rate   numeric,
    p_wallet_amount   numeric,
    p_note            text,
    p_sub_goal_id     uuid,
    p_request_id      uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid uuid := auth.uid();
    v_goal goals%ROWTYPE;
    v_existing goal_contributions%ROWTYPE;
    v_profile_currency text;
    v_goal_currency text;
    v_contribution_id uuid;
    v_new_total numeric;
    v_note text := NULLIF(left(btrim(COALESCE(p_note, '')), 80), '');
BEGIN
    IF v_uid IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
    IF p_request_id IS NULL THEN RETURN jsonb_build_object('error', 'request_id_required'); END IF;
    IF p_goal_amount IS NULL OR NOT (p_goal_amount = p_goal_amount) OR p_goal_amount <= 0 OR p_goal_amount > 10000000
       OR p_source_amount IS NULL OR NOT (p_source_amount = p_source_amount) OR p_source_amount <= 0 OR p_source_amount > 10000000
       OR p_wallet_amount IS NULL OR NOT (p_wallet_amount = p_wallet_amount) OR p_wallet_amount <= 0 OR p_wallet_amount > 10000000
       OR p_exchange_rate IS NULL OR NOT (p_exchange_rate = p_exchange_rate) OR p_exchange_rate <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Contribution amount must be greater than zero.');
    END IF;

    -- Replay of a request that already landed: report it, change nothing.
    SELECT * INTO v_existing FROM goal_contributions WHERE contributor_id = v_uid AND request_id = p_request_id;
    IF FOUND THEN
        SELECT current_amount INTO v_new_total FROM goals WHERE id = v_existing.goal_id;
        RETURN jsonb_build_object('success', true, 'duplicate', true,
            'contribution_id', v_existing.id, 'recorded_amount', v_existing.amount, 'new_total', v_new_total);
    END IF;

    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND COALESCE(is_shared, false) = true FOR UPDATE;
    IF NOT FOUND OR NOT public.is_goal_member(p_goal_id) THEN
        RETURN jsonb_build_object('error', 'goal_not_found', 'message', 'Shared goal not found.');
    END IF;
    IF v_goal.archived_at IS NOT NULL THEN
        RETURN jsonb_build_object('error', 'goal_archived', 'message', 'This goal is archived.');
    END IF;
    v_goal_currency := upper(COALESCE(NULLIF(v_goal.currency_code, ''), 'GBP'));

    SELECT upper(COALESCE(NULLIF(currency_code, ''), 'GBP')) INTO v_profile_currency FROM profiles WHERE id = v_uid;
    IF upper(COALESCE(p_source_currency, '')) = v_goal_currency
       AND (abs(p_goal_amount - p_source_amount) > 0.001 OR p_exchange_rate <> 1) THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Amounts in the same currency must match.');
    END IF;
    IF upper(COALESCE(p_source_currency, '')) = v_profile_currency AND abs(p_wallet_amount - p_source_amount) > 0.001 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Amounts in the same currency must match.');
    END IF;
    IF upper(COALESCE(p_source_currency, '')) NOT IN (v_goal_currency, v_profile_currency) THEN
        RETURN jsonb_build_object('error', 'currency_mismatch', 'message', 'Your currency changed. Please review the amount again.');
    END IF;

    IF p_sub_goal_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM goals s WHERE s.id = p_sub_goal_id AND s.parent_goal_id = p_goal_id
    ) THEN
        RETURN jsonb_build_object('error', 'invalid_sub_goal', 'message', 'That part of the goal no longer exists.');
    END IF;

    INSERT INTO goal_contributions (goal_id, contributor_id, amount, note, source_amount, source_currency,
                                    exchange_rate, sub_goal_id, request_id)
    VALUES (p_goal_id, v_uid, p_goal_amount, v_note, p_source_amount, upper(p_source_currency),
            p_exchange_rate, p_sub_goal_id, p_request_id)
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

    -- Wallet debit in the caller's profile currency, with adjust_wallet_balance's locking.
    PERFORM 1 FROM profiles WHERE id = v_uid FOR UPDATE;
    UPDATE profiles
    SET manual_wallet_balance = COALESCE(manual_wallet_balance, 0) - p_wallet_amount,
        wallet_balance        = COALESCE(wallet_balance, 0)        - p_wallet_amount
    WHERE id = v_uid;

    -- Audit mirror row (category 'Goal' is excluded from spend), deduped by external_id.
    INSERT INTO transactions (user_id, amount, merchant, category, type, created_at, external_id, currency_code)
    VALUES (v_uid, -p_wallet_amount, 'Contributed to ' || COALESCE(NULLIF(v_goal.name, ''), 'Goal'), 'Goal', 'expense',
            now(), 'goalsave:' || p_request_id::text, v_profile_currency)
    ON CONFLICT (user_id, external_id) WHERE external_id IS NOT NULL DO NOTHING;

    RETURN jsonb_build_object(
        'success', true,
        'duplicate', false,
        'contribution_id', v_contribution_id,
        'recorded_amount', p_goal_amount,
        'new_total', v_new_total,
        'goal_currency', v_goal_currency,
        'goal_reached', COALESCE(v_goal.target_amount, 0) > 0
                        AND v_new_total >= v_goal.target_amount
                        AND COALESCE(v_goal.current_amount, 0) < v_goal.target_amount
    );
END;
$function$;

-- PUBLIC execute leaks to anon (repo gotcha). Authenticated + service_role only.
REVOKE ALL ON FUNCTION public.save_shared_goal_commitment(uuid, numeric, text, date, int, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.shared_commitment_json(goal_plans) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_shared_goal_plan(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_goal_plan(uuid, numeric, text, date, numeric, text, text, text, int, uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.clear_goal_plan(uuid, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_shared_goal_contribution(uuid, numeric, numeric, text, numeric, numeric, text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_shared_goal_commitment(uuid, numeric, text, date, int, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.shared_commitment_json(goal_plans) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_shared_goal_plan(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_goal_plan(uuid, numeric, text, date, numeric, text, text, text, int, uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.clear_goal_plan(uuid, int) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_shared_goal_contribution(uuid, numeric, numeric, text, numeric, numeric, text, uuid, uuid) TO authenticated, service_role;
