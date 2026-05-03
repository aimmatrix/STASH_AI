# Goal Withdrawals & Shared-Goal Payout Consent — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add tracking-only withdraw + per-contribution undo for personal & shared goals, plus an all-or-nothing consent-based group payout flow that pays each member's share back to their wallet when a shared goal hits 100%.

**Architecture:** One Supabase migration adds 3 tables (`goal_withdrawals`, `goal_payout_requests`, `goal_payout_responses`) + extends `goal_contributions` with withdrawal-tracking columns + adds 7 SECURITY DEFINER RPCs. One new edge function (`notify-goal-payout`) fans out push notifications. The React Native client gets 6 new components, 1 new hook, modifications to `useGoals`/goal detail/dashboard/root layout. FIFO partial withdraws preserve each contribution's frozen exchange rate so cross-region members get back exactly what they put in.

**Tech Stack:** Supabase (Postgres + plpgsql + RLS), Deno (edge function), Expo / React Native, `@gorhom/bottom-sheet`, expo-notifications, Jest.

**Source spec:** `docs/superpowers/specs/2026-05-03-goal-withdrawals-design.md` (commit `fef8086`). All 9 design decisions in section 0 are locked — do not re-litigate.

**Cerebrum rules to obey** (from `.wolf/cerebrum.md`):
- `KeyboardDoneBar` must be a SIBLING of any `<BottomSheet>`, not a child.
- `manual_wallet_balance` MUST NOT be touched on refund/backdated transactions — only insert into `transactions`.
- `cycle` column writes must use literal `'yearly'` (irrelevant here but a reminder of strict-string-discipline pattern).
- Currency conversions must use `lib/exchangeRates.ts::convertAmount` — never reimplement.
- Supabase writes must destructure `{ error }` and not silently swallow.
- `useState` + `useRef` synchronous lock pattern for any handler with multiple awaits.

---

## File Structure

### New files
| Path | Responsibility |
|------|----------------|
| `supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql` | Schema + 7 RPCs (atomic transactional surface) |
| `supabase/functions/notify-goal-payout/index.ts` | Push fan-out for payout events (mirror of `notify-goal-contribution`) |
| `lib/goalWithdrawals.ts` | Pure-JS FIFO-slice preview helper (so UI can show "this withdraw will touch contributions X, Y, Z" before submit; SQL is authoritative) |
| `hooks/usePendingPayouts.ts` | Realtime hook returning unresponded payout requests for the viewer + creator-side request lists |
| `components/WithdrawGoalBottomSheet.tsx` | Personal-goal free-amount withdraw input |
| `components/WithdrawSharedContributionBottomSheet.tsx` | Shared-goal source-currency withdraw input |
| `components/PayoutInitiateModal.tsx` | Celebratory 100%-reached prompt (creator only) |
| `components/PayoutConsentSheet.tsx` | Member's accept/decline UI |
| `components/PayoutResponseSheet.tsx` | Creator's view of in-flight request (response list + cancel) |
| `components/PendingPayoutBanner.tsx` | Dashboard banner linking to pending consent |
| `__tests__/goalWithdrawals.test.ts` | FIFO slicing math + currency round-trip + hook contracts |

### Modified files
| Path | Why |
|------|-----|
| `hooks/useGoals.ts` | `addSavings` swap to RPC; expose `withdrawSavings`, `undoContribution`, `withdrawSharedContribution`, `undoSharedContribution` |
| `app/(tabs)/goals/[id].tsx` | Header buttons, per-row undo, payout flow integration, deep-link param handling, member-removal RPC swap |
| `app/(tabs)/index.tsx` | Mount `<PendingPayoutBanner/>` |
| `app/_layout.tsx` | `stashai://goal-payout/{request_id}` deep link |
| `lib/goals.ts` | (if exists — emit appropriate events on withdrawal completion) |
| `.wolf/anatomy.md`, `.wolf/cerebrum.md`, `.wolf/memory.md` | OpenWolf bookkeeping |

---

## Task 1: Migration foundation — schema + indexes + RLS

**Files:**
- Create: `supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql`

- [ ] **Step 1: Create the migration file with schema only (no RPCs yet)**

```sql
-- ============================================================================
-- Migration: Goal Withdrawals & Payout Consent
-- ============================================================================
-- Adds:
--  • withdrawal-tracking columns on goal_contributions
--  • goal_payout_requests + goal_payout_responses tables (consent flow)
--  • goal_withdrawals audit log
--  • 7 SECURITY DEFINER RPCs (added in subsequent migration sections)
--
-- ORDERING: tables with forward references must come first.
--   1. goal_contributions ALTER
--   2. goal_payout_requests CREATE         (referenced by goal_withdrawals)
--   3. goal_withdrawals CREATE             (FKs to contributions + requests)
--   4. goal_payout_responses CREATE
--   5. RLS policies, indexes
--   6. RPC functions
-- ============================================================================


-- ── 1. goal_contributions: withdrawal-tracking columns ────────────────────

ALTER TABLE goal_contributions
    ADD COLUMN IF NOT EXISTS withdrawn_amount        NUMERIC NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS withdrawn_source_amount NUMERIC NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS fully_withdrawn_at      TIMESTAMPTZ NULL;

COMMENT ON COLUMN goal_contributions.withdrawn_amount IS
    'Sum of all goal-currency withdrawals against this contribution. '
    'Row is fully refunded when withdrawn_amount >= amount.';

COMMENT ON COLUMN goal_contributions.withdrawn_source_amount IS
    'Sum of source-currency withdrawals against this contribution. '
    'Mirror of withdrawn_amount in source_currency for round-trip accounting.';

CREATE INDEX IF NOT EXISTS idx_goal_contributions_goal_contributor_created
    ON goal_contributions (goal_id, contributor_id, created_at);


-- ── 2. goal_payout_requests ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS goal_payout_requests (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id              UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    initiator_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status               TEXT NOT NULL CHECK (status IN ('pending','cancelled','declined','completed')),
    declined_by          UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    notifications_sent   JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at          TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_goal_payout_requests_one_pending_per_goal
    ON goal_payout_requests (goal_id) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_goal_payout_requests_goal_created
    ON goal_payout_requests (goal_id, created_at DESC);

ALTER TABLE goal_payout_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "goal_payout_requests_select_member"
    ON goal_payout_requests FOR SELECT
    USING (
        EXISTS (SELECT 1 FROM goals g WHERE g.id = goal_id AND g.user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM goal_contributors gc WHERE gc.goal_id = goal_payout_requests.goal_id AND gc.user_id = auth.uid())
    );


-- ── 3. goal_withdrawals (audit log) ───────────────────────────────────────

CREATE TABLE IF NOT EXISTS goal_withdrawals (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id            UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    withdrawer_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    contribution_id    UUID NOT NULL REFERENCES goal_contributions(id) ON DELETE CASCADE,
    amount             NUMERIC NOT NULL CHECK (amount > 0),
    source_amount      NUMERIC NOT NULL CHECK (source_amount > 0),
    source_currency    TEXT    NOT NULL,
    exchange_rate      NUMERIC NOT NULL CHECK (exchange_rate > 0),
    payout_request_id  UUID NULL REFERENCES goal_payout_requests(id) ON DELETE SET NULL,
    note               TEXT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_goal_withdrawals_goal       ON goal_withdrawals (goal_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_goal_withdrawals_withdrawer ON goal_withdrawals (withdrawer_id, created_at DESC);

ALTER TABLE goal_withdrawals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "goal_withdrawals_select_self"
    ON goal_withdrawals FOR SELECT
    USING (withdrawer_id = auth.uid());

-- INSERT/UPDATE/DELETE: no policy → only SECURITY DEFINER RPCs can write.


-- ── 4. goal_payout_responses ──────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS goal_payout_responses (
    request_id    UUID NOT NULL REFERENCES goal_payout_requests(id) ON DELETE CASCADE,
    user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    response      TEXT NULL CHECK (response IS NULL OR response IN ('accepted','declined')),
    responded_at  TIMESTAMPTZ NULL,
    PRIMARY KEY (request_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_goal_payout_responses_user_pending
    ON goal_payout_responses (user_id) WHERE response IS NULL;

ALTER TABLE goal_payout_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "goal_payout_responses_select_member"
    ON goal_payout_responses FOR SELECT
    USING (
        EXISTS (
            SELECT 1
              FROM goal_payout_requests r
              JOIN goals g ON g.id = r.goal_id
             WHERE r.id = request_id
               AND (g.user_id = auth.uid()
                    OR EXISTS (SELECT 1 FROM goal_contributors gc WHERE gc.goal_id = g.id AND gc.user_id = auth.uid()))
        )
    );
```

- [ ] **Step 2: Apply the migration locally**

Run: `npx supabase db push` (or `supabase migration up` if a local stack is running).
Expected: `Applied migration 20260504000000_goal_withdrawals_and_payouts`.

If push fails with "function gen_random_uuid() does not exist", prepend `CREATE EXTENSION IF NOT EXISTS pgcrypto;` to the migration.

- [ ] **Step 3: Verify schema**

Run via the Supabase MCP `execute_sql` tool or `psql`:
```sql
SELECT column_name, data_type FROM information_schema.columns
 WHERE table_name = 'goal_contributions' AND column_name LIKE 'withdrawn%' OR column_name = 'fully_withdrawn_at';
```
Expected: 3 rows (`withdrawn_amount NUMERIC`, `withdrawn_source_amount NUMERIC`, `fully_withdrawn_at TIMESTAMPTZ`).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql
git commit -m "feat(goals): schema for withdrawals + payout consent (no RPCs yet)"
```

---

## Task 2: Migration RPCs — `add_personal_goal_savings` + `withdraw_personal_goal`

**Files:**
- Modify: `supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql` (append)

- [ ] **Step 1: Append both RPCs**

```sql
-- ── 5. add_personal_goal_savings — wrap UPDATE+INSERT atomically ──────────

CREATE OR REPLACE FUNCTION add_personal_goal_savings(
    p_goal_id UUID,
    p_amount  NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_caller          UUID := auth.uid();
    v_goal            goals%ROWTYPE;
    v_new_total       NUMERIC;
    v_contribution_id UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error','not_authenticated');
    END IF;

    SELECT * INTO v_goal FROM goals
     WHERE id = p_goal_id AND user_id = v_caller AND COALESCE(is_shared,false) = false
     FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error','goal_not_found','message','Personal goal not found.');
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object('error','invalid_amount','message','Amount must be positive.');
    END IF;

    UPDATE goals SET current_amount = current_amount + p_amount
     WHERE id = p_goal_id RETURNING current_amount INTO v_new_total;

    INSERT INTO goal_contributions (goal_id, contributor_id, amount, source_amount, source_currency, exchange_rate)
    VALUES (p_goal_id, v_caller, p_amount, p_amount, v_goal.currency_code, 1)
    RETURNING id INTO v_contribution_id;

    RETURN jsonb_build_object(
        'success', true,
        'new_total', v_new_total,
        'contribution_id', v_contribution_id
    );
END;
$$;

GRANT EXECUTE ON FUNCTION add_personal_goal_savings(UUID, NUMERIC) TO authenticated;


-- ── 6. withdraw_personal_goal — free-amount + specific-row modes ─────────

CREATE OR REPLACE FUNCTION withdraw_personal_goal(
    p_goal_id         UUID,
    p_amount          NUMERIC,
    p_contribution_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_caller          UUID := auth.uid();
    v_goal            goals%ROWTYPE;
    v_remaining       NUMERIC;
    v_taken           NUMERIC := 0;
    v_take            NUMERIC;
    v_contrib         RECORD;
    v_pending_payout  BOOLEAN;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error','not_authenticated');
    END IF;

    SELECT * INTO v_goal FROM goals
     WHERE id = p_goal_id AND user_id = v_caller AND COALESCE(is_shared,false) = false
     FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error','goal_not_found');
    END IF;

    -- block during pending payout (defensive — personal goals never have one,
    -- but the same RPC shape is used for shared in the next task)
    SELECT EXISTS (SELECT 1 FROM goal_payout_requests WHERE goal_id = p_goal_id AND status = 'pending')
      INTO v_pending_payout;
    IF v_pending_payout THEN
        RETURN jsonb_build_object('error','pending_payout');
    END IF;

    IF p_contribution_id IS NOT NULL THEN
        -- specific-row mode
        SELECT * INTO v_contrib FROM goal_contributions
         WHERE id = p_contribution_id AND goal_id = p_goal_id AND contributor_id = v_caller
         FOR UPDATE;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('error','contribution_not_found');
        END IF;

        v_remaining := v_contrib.amount - v_contrib.withdrawn_amount;
        IF v_remaining <= 0 THEN
            RETURN jsonb_build_object('error','already_withdrawn');
        END IF;

        UPDATE goal_contributions
           SET withdrawn_amount        = amount,
               withdrawn_source_amount = source_amount,
               fully_withdrawn_at      = now()
         WHERE id = v_contrib.id;

        INSERT INTO goal_withdrawals
            (goal_id, withdrawer_id, contribution_id, amount, source_amount, source_currency, exchange_rate)
        VALUES
            (p_goal_id, v_caller, v_contrib.id, v_remaining, v_remaining, v_goal.currency_code, 1);

        UPDATE goals SET current_amount = current_amount - v_remaining WHERE id = p_goal_id;

        RETURN jsonb_build_object('success', true,
            'refunded_amount', v_remaining,
            'refunded_source_amount', v_remaining,
            'refunded_source_currency', v_goal.currency_code,
            'new_total', v_goal.current_amount - v_remaining);
    END IF;

    -- free-amount mode
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object('error','invalid_amount');
    END IF;
    IF p_amount > v_goal.current_amount THEN
        RETURN jsonb_build_object('error','insufficient_balance','available',v_goal.current_amount);
    END IF;

    FOR v_contrib IN
        SELECT * FROM goal_contributions
         WHERE goal_id = p_goal_id AND contributor_id = v_caller
           AND withdrawn_amount < amount
         ORDER BY created_at ASC
         FOR UPDATE
    LOOP
        EXIT WHEN v_taken >= p_amount;
        v_remaining := v_contrib.amount - v_contrib.withdrawn_amount;
        v_take      := LEAST(v_remaining, p_amount - v_taken);

        UPDATE goal_contributions
           SET withdrawn_amount        = withdrawn_amount + v_take,
               withdrawn_source_amount = withdrawn_source_amount + v_take,  -- rate=1 personal
               fully_withdrawn_at      = CASE WHEN withdrawn_amount + v_take >= amount THEN now() ELSE fully_withdrawn_at END
         WHERE id = v_contrib.id;

        INSERT INTO goal_withdrawals
            (goal_id, withdrawer_id, contribution_id, amount, source_amount, source_currency, exchange_rate)
        VALUES
            (p_goal_id, v_caller, v_contrib.id, v_take, v_take, v_goal.currency_code, 1);

        v_taken := v_taken + v_take;
    END LOOP;

    IF v_taken < p_amount THEN
        -- shouldn't happen given current_amount check, but defensive
        RETURN jsonb_build_object('error','insufficient_contributions','filled',v_taken);
    END IF;

    UPDATE goals SET current_amount = current_amount - p_amount WHERE id = p_goal_id;

    RETURN jsonb_build_object('success', true,
        'refunded_amount', p_amount,
        'refunded_source_amount', p_amount,
        'refunded_source_currency', v_goal.currency_code,
        'new_total', v_goal.current_amount - p_amount);
END;
$$;

GRANT EXECUTE ON FUNCTION withdraw_personal_goal(UUID, NUMERIC, UUID) TO authenticated;
```

- [ ] **Step 2: Apply migration**

Run: `npx supabase db push`
Expected: applied without error.

- [ ] **Step 3: Smoke test via SQL**

```sql
-- Create a fake test user via auth.users (use service role console)
-- Then in the SQL editor:
-- SELECT add_personal_goal_savings('<goal_uuid>', 50);
-- SELECT withdraw_personal_goal('<goal_uuid>', 30, NULL);
-- SELECT current_amount FROM goals WHERE id = '<goal_uuid>';  -- should be 20
-- SELECT amount, withdrawn_amount FROM goal_contributions WHERE goal_id='<goal_uuid>';  -- should show 50, 30
```
Expected: numbers match.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql
git commit -m "feat(goals): personal-goal add+withdraw RPCs (FIFO)"
```

---

## Task 3: Migration RPCs — `withdraw_shared_contribution` (FIFO with frozen rate)

**Files:**
- Modify: `supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql` (append)

- [ ] **Step 1: Append RPC**

```sql
-- ── 7. withdraw_shared_contribution — free-amount + specific-row ──────────
--
-- Caller withdraws up to the sum of THEIR OWN contributions to a shared goal.
-- Input is in source_currency (what they originally typed). FIFO-slices
-- across their contribution rows oldest-first, each slice using its own
-- frozen exchange_rate so refunds round-trip exactly.

CREATE OR REPLACE FUNCTION withdraw_shared_contribution(
    p_goal_id          UUID,
    p_source_amount    NUMERIC,
    p_contribution_id  UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_caller             UUID := auth.uid();
    v_goal               goals%ROWTYPE;
    v_is_member          BOOLEAN := false;
    v_pending_payout     BOOLEAN;
    v_contrib            RECORD;
    v_taken_source       NUMERIC := 0;
    v_taken_goal         NUMERIC := 0;
    v_avail_source       NUMERIC;
    v_take_source        NUMERIC;
    v_take_goal          NUMERIC;
    v_source_currency    TEXT;
    v_currency_seen      TEXT;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('error','not_authenticated'); END IF;

    SELECT * INTO v_goal FROM goals
     WHERE id = p_goal_id AND COALESCE(is_shared,false) = true
     FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','goal_not_found'); END IF;

    IF v_goal.user_id = v_caller THEN
        v_is_member := true;
    ELSE
        SELECT EXISTS (SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = v_caller)
          INTO v_is_member;
    END IF;
    IF NOT v_is_member THEN RETURN jsonb_build_object('error','not_a_member'); END IF;

    SELECT EXISTS (SELECT 1 FROM goal_payout_requests WHERE goal_id = p_goal_id AND status = 'pending')
      INTO v_pending_payout;
    IF v_pending_payout THEN RETURN jsonb_build_object('error','pending_payout'); END IF;

    -- ── Specific-row mode ────────────────────────────────────────────────
    IF p_contribution_id IS NOT NULL THEN
        SELECT * INTO v_contrib FROM goal_contributions
         WHERE id = p_contribution_id AND goal_id = p_goal_id AND contributor_id = v_caller
         FOR UPDATE;
        IF NOT FOUND THEN RETURN jsonb_build_object('error','contribution_not_found'); END IF;

        v_avail_source := v_contrib.source_amount - v_contrib.withdrawn_source_amount;
        v_take_goal    := v_contrib.amount        - v_contrib.withdrawn_amount;
        IF v_avail_source <= 0 THEN RETURN jsonb_build_object('error','already_withdrawn'); END IF;

        UPDATE goal_contributions
           SET withdrawn_amount        = amount,
               withdrawn_source_amount = source_amount,
               fully_withdrawn_at      = now()
         WHERE id = v_contrib.id;

        INSERT INTO goal_withdrawals
            (goal_id, withdrawer_id, contribution_id, amount, source_amount, source_currency, exchange_rate)
        VALUES
            (p_goal_id, v_caller, v_contrib.id, v_take_goal, v_avail_source, v_contrib.source_currency, v_contrib.exchange_rate);

        UPDATE goals SET current_amount = current_amount - v_take_goal WHERE id = p_goal_id;

        RETURN jsonb_build_object('success', true,
            'refunded_amount', v_take_goal,
            'refunded_source_amount', v_avail_source,
            'refunded_source_currency', v_contrib.source_currency,
            'new_total', v_goal.current_amount - v_take_goal);
    END IF;

    -- ── Free-amount mode ────────────────────────────────────────────────
    IF p_source_amount IS NULL OR p_source_amount <= 0 THEN
        RETURN jsonb_build_object('error','invalid_amount');
    END IF;

    -- Detect mixed source currencies in caller's contributions
    SELECT MIN(source_currency), MAX(source_currency)
      INTO v_source_currency, v_currency_seen
      FROM goal_contributions
     WHERE goal_id = p_goal_id AND contributor_id = v_caller AND withdrawn_amount < amount;

    IF v_source_currency IS NULL THEN
        RETURN jsonb_build_object('error','nothing_to_withdraw');
    END IF;
    IF v_source_currency <> v_currency_seen THEN
        RETURN jsonb_build_object('error','mixed_source_currencies',
            'message','You have contributions in multiple currencies. Use the per-row undo instead.');
    END IF;

    -- Total available in source currency
    DECLARE v_total_avail NUMERIC;
    BEGIN
        SELECT COALESCE(SUM(source_amount - withdrawn_source_amount),0) INTO v_total_avail
          FROM goal_contributions
         WHERE goal_id = p_goal_id AND contributor_id = v_caller AND withdrawn_amount < amount;
        IF p_source_amount > v_total_avail + 0.005 THEN
            RETURN jsonb_build_object('error','insufficient_balance','available',v_total_avail);
        END IF;
    END;

    FOR v_contrib IN
        SELECT * FROM goal_contributions
         WHERE goal_id = p_goal_id AND contributor_id = v_caller AND withdrawn_amount < amount
         ORDER BY created_at ASC
         FOR UPDATE
    LOOP
        EXIT WHEN v_taken_source >= p_source_amount;
        v_avail_source := v_contrib.source_amount - v_contrib.withdrawn_source_amount;
        v_take_source  := LEAST(v_avail_source, p_source_amount - v_taken_source);
        v_take_goal    := ROUND(v_take_source * v_contrib.exchange_rate, 2);

        UPDATE goal_contributions
           SET withdrawn_amount        = withdrawn_amount + v_take_goal,
               withdrawn_source_amount = withdrawn_source_amount + v_take_source,
               fully_withdrawn_at      = CASE WHEN withdrawn_source_amount + v_take_source >= source_amount THEN now() ELSE fully_withdrawn_at END
         WHERE id = v_contrib.id;

        INSERT INTO goal_withdrawals
            (goal_id, withdrawer_id, contribution_id, amount, source_amount, source_currency, exchange_rate)
        VALUES
            (p_goal_id, v_caller, v_contrib.id, v_take_goal, v_take_source, v_contrib.source_currency, v_contrib.exchange_rate);

        v_taken_source := v_taken_source + v_take_source;
        v_taken_goal   := v_taken_goal + v_take_goal;
    END LOOP;

    UPDATE goals SET current_amount = current_amount - v_taken_goal WHERE id = p_goal_id;

    RETURN jsonb_build_object('success', true,
        'refunded_amount', v_taken_goal,
        'refunded_source_amount', v_taken_source,
        'refunded_source_currency', v_source_currency,
        'new_total', v_goal.current_amount - v_taken_goal);
END;
$$;

GRANT EXECUTE ON FUNCTION withdraw_shared_contribution(UUID, NUMERIC, UUID) TO authenticated;
```

- [ ] **Step 2: Apply + smoke-test cross-region scenario**

Run: `npx supabase db push`. Then via SQL editor with seed data: a $50 contribution at rate 1.27 → `SELECT withdraw_shared_contribution('<goal>', 30, NULL);` → expect `refunded_source_amount=30, refunded_amount=38.10`. Verify `goal_contributions.withdrawn_source_amount=30, withdrawn_amount=38.10`.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql
git commit -m "feat(goals): shared-goal withdraw RPC with FIFO frozen-rate slicing"
```

---

## Task 4: Migration RPCs — payout request lifecycle (`initiate`, `respond`, `cancel`)

**Files:**
- Modify: `supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql` (append)

- [ ] **Step 1: Append all three RPCs**

```sql
-- ── 8. initiate_goal_payout ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION initiate_goal_payout(p_goal_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_caller     UUID := auth.uid();
    v_goal       goals%ROWTYPE;
    v_request_id UUID;
    v_member_count INT;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('error','not_authenticated'); END IF;

    SELECT * INTO v_goal FROM goals
     WHERE id = p_goal_id AND user_id = v_caller AND COALESCE(is_shared,false) = true
     FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','not_creator'); END IF;
    IF v_goal.current_amount < v_goal.target_amount THEN
        RETURN jsonb_build_object('error','goal_not_complete');
    END IF;

    INSERT INTO goal_payout_requests (goal_id, initiator_id, status)
    VALUES (p_goal_id, v_caller, 'pending')
    RETURNING id INTO v_request_id;

    -- Seed responses for creator + every member
    INSERT INTO goal_payout_responses (request_id, user_id, response, responded_at)
    SELECT v_request_id, m.uid,
           CASE WHEN m.uid = v_caller THEN 'accepted' ELSE NULL END,
           CASE WHEN m.uid = v_caller THEN now()       ELSE NULL END
      FROM (
        SELECT v_caller AS uid
         UNION
        SELECT user_id FROM goal_contributors WHERE goal_id = p_goal_id
      ) m;

    SELECT COUNT(*) INTO v_member_count FROM goal_payout_responses WHERE request_id = v_request_id;

    RETURN jsonb_build_object('success', true, 'request_id', v_request_id, 'member_count', v_member_count);
EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('error','already_pending');
END;
$$;

GRANT EXECUTE ON FUNCTION initiate_goal_payout(UUID) TO authenticated;


-- ── 9. respond_to_goal_payout ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION respond_to_goal_payout(
    p_request_id UUID,
    p_accept     BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_caller   UUID := auth.uid();
    v_request  goal_payout_requests%ROWTYPE;
    v_goal     goals%ROWTYPE;
    v_response goal_payout_responses%ROWTYPE;
    v_remaining INT;
    v_refunds JSONB := '[]'::jsonb;
    v_member RECORD;
    v_contrib RECORD;
    v_member_currency TEXT;
    v_member_other_currency TEXT;
    v_member_total_source NUMERIC;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('error','not_authenticated'); END IF;

    SELECT * INTO v_request FROM goal_payout_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND OR v_request.status <> 'pending' THEN
        RETURN jsonb_build_object('error','request_already_resolved');
    END IF;

    SELECT * INTO v_response FROM goal_payout_responses
     WHERE request_id = p_request_id AND user_id = v_caller FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','not_a_responder'); END IF;
    IF v_response.response IS NOT NULL THEN
        RETURN jsonb_build_object('error','already_responded');
    END IF;

    UPDATE goal_payout_responses
       SET response = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END,
           responded_at = now()
     WHERE request_id = p_request_id AND user_id = v_caller;

    IF NOT p_accept THEN
        UPDATE goal_payout_requests
           SET status = 'declined', resolved_at = now(), declined_by = v_caller
         WHERE id = p_request_id;
        RETURN jsonb_build_object('success', true, 'resolution', 'declined');
    END IF;

    SELECT COUNT(*) INTO v_remaining FROM goal_payout_responses
     WHERE request_id = p_request_id AND response IS NULL;
    IF v_remaining > 0 THEN
        RETURN jsonb_build_object('success', true, 'resolution', 'pending', 'remaining_responders', v_remaining);
    END IF;

    -- Everyone accepted — execute the payout
    SELECT * INTO v_goal FROM goals WHERE id = v_request.goal_id FOR UPDATE;

    FOR v_member IN
        SELECT user_id FROM goal_payout_responses WHERE request_id = p_request_id
    LOOP
        -- mixed-currency check per member
        SELECT MIN(source_currency), MAX(source_currency)
          INTO v_member_currency, v_member_other_currency
          FROM goal_contributions
         WHERE goal_id = v_goal.id AND contributor_id = v_member.user_id AND withdrawn_amount < amount;

        IF v_member_currency IS NULL THEN
            CONTINUE;  -- member has nothing left to withdraw
        END IF;
        IF v_member_currency <> v_member_other_currency THEN
            -- abort entire payout — leave responses but reset request to pending
            UPDATE goal_payout_responses SET response = NULL, responded_at = NULL
             WHERE request_id = p_request_id AND user_id <> v_request.initiator_id;
            RETURN jsonb_build_object('error','mixed_source_currencies',
                'message','One or more members have multi-currency contributions. Group payout not supported in this case — ask them to undo manually first.');
        END IF;

        v_member_total_source := 0;

        FOR v_contrib IN
            SELECT * FROM goal_contributions
             WHERE goal_id = v_goal.id AND contributor_id = v_member.user_id AND withdrawn_amount < amount
             ORDER BY created_at ASC FOR UPDATE
        LOOP
            INSERT INTO goal_withdrawals
                (goal_id, withdrawer_id, contribution_id, amount, source_amount, source_currency, exchange_rate, payout_request_id, note)
            VALUES
                (v_goal.id, v_member.user_id, v_contrib.id,
                 v_contrib.amount - v_contrib.withdrawn_amount,
                 v_contrib.source_amount - v_contrib.withdrawn_source_amount,
                 v_contrib.source_currency, v_contrib.exchange_rate,
                 p_request_id, 'group payout');

            v_member_total_source := v_member_total_source + (v_contrib.source_amount - v_contrib.withdrawn_source_amount);

            UPDATE goal_contributions
               SET withdrawn_amount = amount,
                   withdrawn_source_amount = source_amount,
                   fully_withdrawn_at = now()
             WHERE id = v_contrib.id;
        END LOOP;

        v_refunds := v_refunds || jsonb_build_object(
            'user_id', v_member.user_id,
            'source_amount', v_member_total_source,
            'source_currency', v_member_currency
        );
    END LOOP;

    UPDATE goals SET current_amount = 0 WHERE id = v_goal.id;
    UPDATE goal_payout_requests SET status = 'completed', resolved_at = now() WHERE id = p_request_id;

    RETURN jsonb_build_object('success', true, 'resolution', 'completed', 'refunds', v_refunds);
END;
$$;

GRANT EXECUTE ON FUNCTION respond_to_goal_payout(UUID, BOOLEAN) TO authenticated;


-- ── 10. cancel_goal_payout ────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION cancel_goal_payout(p_request_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_request goal_payout_requests%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('error','not_authenticated'); END IF;
    SELECT * INTO v_request FROM goal_payout_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND OR v_request.initiator_id <> v_caller THEN
        RETURN jsonb_build_object('error','not_initiator');
    END IF;
    IF v_request.status <> 'pending' THEN
        RETURN jsonb_build_object('error','not_pending');
    END IF;
    UPDATE goal_payout_requests SET status = 'cancelled', resolved_at = now() WHERE id = p_request_id;
    RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION cancel_goal_payout(UUID) TO authenticated;
```

- [ ] **Step 2: Apply migration**

Run: `npx supabase db push`. Expected: success.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql
git commit -m "feat(goals): payout request lifecycle RPCs (initiate/respond/cancel)"
```

---

## Task 5: Migration RPCs — `remove_goal_contributor` (silent auto-refund)

**Files:**
- Modify: `supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql` (append)

- [ ] **Step 1: Append RPC**

```sql
-- ── 11. remove_goal_contributor — silent auto-refund + DELETE ─────────────

CREATE OR REPLACE FUNCTION remove_goal_contributor(
    p_goal_id UUID,
    p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_goal   goals%ROWTYPE;
    v_pending BOOLEAN;
    v_contrib RECORD;
    v_refund_total NUMERIC := 0;
    v_refund_currency TEXT := NULL;
    v_other_currency TEXT;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('error','not_authenticated'); END IF;
    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND user_id = v_caller FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','not_creator'); END IF;
    IF p_user_id = v_caller THEN RETURN jsonb_build_object('error','cannot_remove_self'); END IF;

    SELECT EXISTS (SELECT 1 FROM goal_payout_requests WHERE goal_id = p_goal_id AND status = 'pending')
      INTO v_pending;
    IF v_pending THEN RETURN jsonb_build_object('error','pending_payout'); END IF;

    -- Detect mixed-currency for the removed member
    SELECT MIN(source_currency), MAX(source_currency)
      INTO v_refund_currency, v_other_currency
      FROM goal_contributions
     WHERE goal_id = p_goal_id AND contributor_id = p_user_id AND withdrawn_amount < amount;
    IF v_refund_currency IS NOT NULL AND v_refund_currency <> v_other_currency THEN
        RETURN jsonb_build_object('error','mixed_source_currencies',
            'message','This member has multi-currency contributions. Ask them to undo first.');
    END IF;

    FOR v_contrib IN
        SELECT * FROM goal_contributions
         WHERE goal_id = p_goal_id AND contributor_id = p_user_id AND withdrawn_amount < amount
         ORDER BY created_at ASC FOR UPDATE
    LOOP
        INSERT INTO goal_withdrawals
            (goal_id, withdrawer_id, contribution_id, amount, source_amount, source_currency, exchange_rate, note)
        VALUES
            (p_goal_id, p_user_id, v_contrib.id,
             v_contrib.amount - v_contrib.withdrawn_amount,
             v_contrib.source_amount - v_contrib.withdrawn_source_amount,
             v_contrib.source_currency, v_contrib.exchange_rate,
             'auto-refund (member removed)');

        v_refund_total := v_refund_total + (v_contrib.source_amount - v_contrib.withdrawn_source_amount);

        UPDATE goal_contributions
           SET withdrawn_amount = amount,
               withdrawn_source_amount = source_amount,
               fully_withdrawn_at = now()
         WHERE id = v_contrib.id;

        UPDATE goals SET current_amount = current_amount - (v_contrib.amount - v_contrib.withdrawn_amount)
         WHERE id = p_goal_id;
    END LOOP;

    -- Server-inserted wallet transaction (service-role write — definer)
    IF v_refund_total > 0 THEN
        INSERT INTO transactions (user_id, amount, merchant, category, created_at)
        VALUES (p_user_id, v_refund_total,
                'Refunded from ' || COALESCE(v_goal.name,'Goal'),
                'Goal', now());
    END IF;

    DELETE FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = p_user_id;

    RETURN jsonb_build_object('success', true,
        'refund_source_amount', v_refund_total,
        'refund_source_currency', v_refund_currency);
END;
$$;

GRANT EXECUTE ON FUNCTION remove_goal_contributor(UUID, UUID) TO authenticated;
```

- [ ] **Step 2: Apply + commit**

```bash
npx supabase db push && \
git add supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql && \
git commit -m "feat(goals): remove_goal_contributor with silent refund"
```

---

## Task 6: Pure-JS FIFO preview helper + tests

**Files:**
- Create: `lib/goalWithdrawals.ts`
- Create: `__tests__/goalWithdrawals.test.ts`

- [ ] **Step 1: Write the failing tests first**

```ts
// __tests__/goalWithdrawals.test.ts
import { previewFifoSlice, isMixedCurrency, type ContributionLite } from '../lib/goalWithdrawals';

const c = (id: string, source_amount: number, withdrawn_source_amount: number, exchange_rate: number, source_currency = 'USD', created_at = '2026-05-01'): ContributionLite => ({
    id, source_amount, withdrawn_source_amount, exchange_rate, source_currency,
    amount: source_amount * exchange_rate, withdrawn_amount: withdrawn_source_amount * exchange_rate,
    created_at,
});

describe('previewFifoSlice', () => {
    it('takes from a single contribution when amount fits', () => {
        const slices = previewFifoSlice([c('a', 50, 0, 1.27)], 30);
        expect(slices).toEqual([{ contribution_id: 'a', take_source: 30, take_goal: 38.10 }]);
    });

    it('FIFO across two contributions oldest-first', () => {
        const slices = previewFifoSlice([
            c('old', 50, 0, 1.27, 'USD', '2026-05-01'),
            c('new', 50, 0, 1.30, 'USD', '2026-05-05'),
        ], 70);
        // first slice fills 'old' completely (50 source), second takes 20 from 'new'
        expect(slices).toEqual([
            { contribution_id: 'old', take_source: 50, take_goal: 63.50 },
            { contribution_id: 'new', take_source: 20, take_goal: 26.00 },
        ]);
    });

    it('skips fully-withdrawn rows', () => {
        const slices = previewFifoSlice([
            c('done', 50, 50, 1.27, 'USD', '2026-05-01'),
            c('open', 30, 0, 1.30, 'USD', '2026-05-05'),
        ], 20);
        expect(slices).toEqual([{ contribution_id: 'open', take_source: 20, take_goal: 26.00 }]);
    });

    it('returns empty when nothing is requested', () => {
        expect(previewFifoSlice([c('a', 50, 0, 1.27)], 0)).toEqual([]);
    });

    it('caps at total available', () => {
        const slices = previewFifoSlice([c('a', 50, 0, 1.27)], 100);
        expect(slices).toEqual([{ contribution_id: 'a', take_source: 50, take_goal: 63.50 }]);
    });
});

describe('isMixedCurrency', () => {
    it('false for single-currency rows', () => {
        expect(isMixedCurrency([c('a', 50, 0, 1.27, 'USD'), c('b', 30, 0, 1.27, 'USD')])).toBe(false);
    });
    it('true when source_currency differs', () => {
        expect(isMixedCurrency([c('a', 50, 0, 1.27, 'USD'), c('b', 30, 0, 1.0, 'EUR')])).toBe(true);
    });
    it('false when only one row', () => {
        expect(isMixedCurrency([c('a', 50, 0, 1.27, 'USD')])).toBe(false);
    });
    it('ignores fully-withdrawn rows', () => {
        expect(isMixedCurrency([
            c('a', 50, 50, 1.27, 'USD'),
            c('b', 30, 0, 1.0, 'EUR'),
        ])).toBe(false);
    });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest __tests__/goalWithdrawals.test.ts`
Expected: FAIL with "Cannot find module '../lib/goalWithdrawals'".

- [ ] **Step 3: Implement the helper**

```ts
// lib/goalWithdrawals.ts

/**
 * Pure-JS preview of the SQL FIFO-slice logic in `withdraw_shared_contribution`.
 * Used by the UI to show "this withdraw will touch these contributions" before
 * the user submits. The SQL RPC is the authoritative implementation; this
 * mirror exists for UX preview only.
 */

export interface ContributionLite {
    id: string;
    amount: number;                    // goal currency
    withdrawn_amount: number;          // goal currency
    source_amount: number;             // contributor currency
    withdrawn_source_amount: number;   // contributor currency
    exchange_rate: number;             // source → goal
    source_currency: string;
    created_at: string;
}

export interface SlicePreview {
    contribution_id: string;
    take_source: number;
    take_goal: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Slice `requestedSourceAmount` across the open contributions FIFO, oldest-first.
 * Caps at total available; returns [] when input is 0 or no rows are open.
 */
export function previewFifoSlice(
    contributions: ContributionLite[],
    requestedSourceAmount: number,
): SlicePreview[] {
    if (requestedSourceAmount <= 0) return [];
    const open = contributions
        .filter((c) => c.withdrawn_source_amount < c.source_amount)
        .sort((a, b) => a.created_at.localeCompare(b.created_at));

    const slices: SlicePreview[] = [];
    let taken = 0;
    for (const c of open) {
        if (taken >= requestedSourceAmount) break;
        const availSource = c.source_amount - c.withdrawn_source_amount;
        const takeSource = round2(Math.min(availSource, requestedSourceAmount - taken));
        const takeGoal = round2(takeSource * c.exchange_rate);
        slices.push({ contribution_id: c.id, take_source: takeSource, take_goal: takeGoal });
        taken = round2(taken + takeSource);
    }
    return slices;
}

/**
 * Returns true if open contributions span more than one source_currency.
 */
export function isMixedCurrency(contributions: ContributionLite[]): boolean {
    const open = contributions.filter((c) => c.withdrawn_source_amount < c.source_amount);
    if (open.length <= 1) return false;
    const first = open[0].source_currency;
    return open.some((c) => c.source_currency !== first);
}

/**
 * Total available source amount across all open contributions for a contributor.
 */
export function totalAvailableSource(contributions: ContributionLite[]): number {
    return round2(
        contributions
            .filter((c) => c.withdrawn_source_amount < c.source_amount)
            .reduce((sum, c) => sum + (c.source_amount - c.withdrawn_source_amount), 0),
    );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest __tests__/goalWithdrawals.test.ts`
Expected: All 9 tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/goalWithdrawals.ts __tests__/goalWithdrawals.test.ts
git commit -m "feat(goals): pure-JS FIFO slice preview helper + tests"
```

---

## Task 7: `useGoals` — swap `addSavings` to RPC + add withdraw methods

**Files:**
- Modify: `hooks/useGoals.ts`
- Modify: `__tests__/goalWithdrawals.test.ts` (add hook contract tests)

- [ ] **Step 1: Add the failing hook tests**

Append to `__tests__/goalWithdrawals.test.ts`:

```ts
import { withdrawSavingsImpl, undoContributionImpl } from '../hooks/useGoals';

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: jest.fn(),
        from: jest.fn(),
        auth: { getUser: jest.fn() },
    },
}));
const { supabase } = require('../lib/supabase') as any;

describe('withdrawSavingsImpl', () => {
    beforeEach(() => jest.resetAllMocks());

    it('calls withdraw_personal_goal RPC and inserts a positive transaction', async () => {
        supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
        supabase.rpc.mockResolvedValue({ data: { success: true, refunded_amount: 30, refunded_source_currency: 'GBP', new_total: 20 }, error: null });
        const insertMock = jest.fn().mockResolvedValue({ error: null });
        supabase.from.mockReturnValue({ insert: insertMock });

        const ok = await withdrawSavingsImpl('g1', 30, 'My Goal');
        expect(ok).toBe(true);
        expect(supabase.rpc).toHaveBeenCalledWith('withdraw_personal_goal', { p_goal_id: 'g1', p_amount: 30, p_contribution_id: null });
        expect(insertMock).toHaveBeenCalledWith(expect.objectContaining({
            user_id: 'u1', amount: 30, category: 'Goal', merchant: 'Refunded from My Goal',
        }));
    });

    it('returns false on RPC error', async () => {
        supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
        supabase.rpc.mockResolvedValue({ data: { error: 'insufficient_balance' }, error: null });
        expect(await withdrawSavingsImpl('g1', 999, 'My Goal')).toBe(false);
    });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `npx jest __tests__/goalWithdrawals.test.ts`
Expected: FAIL — `withdrawSavingsImpl` not exported.

- [ ] **Step 3: Modify `hooks/useGoals.ts`**

Replace the existing `addSavings` body (currently writes UPDATE + INSERT directly) with an RPC call, and add new methods. Read the file first via Read tool, then apply this Edit:

Find the `addSavings` callback (lines 180-248). Replace its body with:

```ts
const addSavings = useCallback(async (goalId: string, amount: number): Promise<boolean> => {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return false;

        const { data, error } = await supabase.rpc('add_personal_goal_savings', { p_goal_id: goalId, p_amount: amount });
        if (error || !data?.success) {
            console.error('Error adding savings:', error || data);
            return false;
        }

        // Get goal name for the txn merchant
        const goal = goals.find((g) => g.id === goalId);
        const goalName = goal?.name || 'Goal';

        const { error: txError } = await supabase.from('transactions').insert({
            user_id: user.id,
            amount: -Math.abs(amount),
            merchant: `Saved to ${goalName}`,
            category: 'Goal',
            created_at: new Date().toISOString(),
        });
        if (txError) console.error('Error creating goal txn:', txError);

        // Goal-reached notification
        if (goal && amount + goal.current_amount >= goal.target_amount && goal.current_amount < goal.target_amount) {
            scheduleGoalReachedNotification(goal.name, goal.emoji, goalId).catch(() => {});
        }

        await fetchGoals(true);
        return true;
    } catch (e) {
        console.error('Error adding savings:', e);
        return false;
    }
}, [fetchGoals, goals]);
```

After the existing `setTopGoal` callback, add three new ones:

```ts
const withdrawSavings = useCallback(async (goalId: string, amount: number): Promise<boolean> => {
    const goalName = goals.find((g) => g.id === goalId)?.name || 'Goal';
    const ok = await withdrawSavingsImpl(goalId, amount, goalName);
    if (ok) await fetchGoals(true);
    return ok;
}, [fetchGoals, goals]);

const undoContribution = useCallback(async (goalId: string, contributionId: string): Promise<boolean> => {
    const goalName = goals.find((g) => g.id === goalId)?.name || 'Goal';
    const ok = await undoContributionImpl(goalId, contributionId, goalName);
    if (ok) await fetchGoals(true);
    return ok;
}, [fetchGoals, goals]);
```

Then below the hook function (module scope), export the impls so tests can mock them:

```ts
export async function withdrawSavingsImpl(goalId: string, amount: number, goalName: string): Promise<boolean> {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return false;
        const { data, error } = await supabase.rpc('withdraw_personal_goal', { p_goal_id: goalId, p_amount: amount, p_contribution_id: null });
        if (error || !data?.success) { console.error('[withdraw] rpc error', error || data); return false; }
        const { error: txError } = await supabase.from('transactions').insert({
            user_id: user.id,
            amount: Math.abs(data.refunded_amount),
            merchant: `Refunded from ${goalName}`,
            category: 'Goal',
            created_at: new Date().toISOString(),
        });
        if (txError) console.error('[withdraw] tx insert error', txError);
        return true;
    } catch (e) { console.error('[withdraw] unexpected', e); return false; }
}

export async function undoContributionImpl(goalId: string, contributionId: string, goalName: string): Promise<boolean> {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return false;
        const { data, error } = await supabase.rpc('withdraw_personal_goal', { p_goal_id: goalId, p_amount: 0, p_contribution_id: contributionId });
        if (error || !data?.success) { console.error('[undo] rpc error', error || data); return false; }
        const { error: txError } = await supabase.from('transactions').insert({
            user_id: user.id,
            amount: Math.abs(data.refunded_amount),
            merchant: `Refunded from ${goalName}`,
            category: 'Goal',
            created_at: new Date().toISOString(),
        });
        if (txError) console.error('[undo] tx insert error', txError);
        return true;
    } catch (e) { console.error('[undo] unexpected', e); return false; }
}
```

Finally, expand the hook return:

```ts
return { goals, loading, refreshing, currencySymbol, currencyCode, refetch, addSavings, deleteGoal, setTopGoal, withdrawSavings, undoContribution };
```

- [ ] **Step 4: Run tests**

Run: `npx jest __tests__/goalWithdrawals.test.ts`
Expected: All tests pass.

- [ ] **Step 5: Commit**

```bash
git add hooks/useGoals.ts __tests__/goalWithdrawals.test.ts
git commit -m "feat(goals): useGoals withdraw + undo + RPC-backed addSavings"
```

---

## Task 8: New `usePendingPayouts` hook + tests

**Files:**
- Create: `hooks/usePendingPayouts.ts`
- Modify: `__tests__/goalWithdrawals.test.ts` (append hook tests)

- [ ] **Step 1: Implement the hook**

```ts
// hooks/usePendingPayouts.ts
import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';

export interface PendingPayout {
    request_id: string;
    goal_id: string;
    goal_name: string;
    goal_emoji: string;
    initiator_name: string;
    your_share_source: number;
    your_share_currency: string;
}

/**
 * Returns the list of payout requests the viewer has not yet responded to.
 * Mounted on the dashboard banner + the goal detail screen pending card.
 */
export function usePendingPayouts() {
    const [pending, setPending] = useState<PendingPayout[]>([]);
    const [loading, setLoading] = useState(true);
    const [userId, setUserId] = useState<string | null>(null);

    const fetchPending = useCallback(async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { setPending([]); setLoading(false); return; }
            setUserId(user.id);

            // Pull responses where this viewer hasn't responded yet,
            // joined to the request + goal + initiator name + viewer's share.
            const { data, error } = await supabase
                .from('goal_payout_responses')
                .select(`
                    request_id,
                    response,
                    goal_payout_requests!inner (
                        id, status, initiator_id,
                        goals!inner ( id, name, emoji )
                    )
                `)
                .eq('user_id', user.id)
                .is('response', null);
            if (error) { console.error('[pending-payouts] fetch error', error); setLoading(false); return; }

            // For each request, compute viewer's share by summing their open contributions
            const enriched = await Promise.all((data || []).map(async (row: any) => {
                const goalId = row.goal_payout_requests.goals.id;
                const { data: contribs } = await supabase
                    .from('goal_contributions')
                    .select('source_amount, withdrawn_source_amount, source_currency')
                    .eq('goal_id', goalId)
                    .eq('contributor_id', user.id);
                const open = (contribs || []).filter((c: any) => c.withdrawn_source_amount < c.source_amount);
                const total = open.reduce((s: number, c: any) => s + (c.source_amount - c.withdrawn_source_amount), 0);
                const currency = open[0]?.source_currency || 'GBP';

                // Initiator display name — fetch from auth.users via a lightweight RPC or fallback
                let initiatorName = 'A member';
                try {
                    const { data: nameRow } = await supabase
                        .from('profiles')
                        .select('full_name')
                        .eq('id', row.goal_payout_requests.initiator_id)
                        .maybeSingle();
                    if (nameRow?.full_name) initiatorName = nameRow.full_name;
                } catch {}

                return {
                    request_id: row.request_id,
                    goal_id: goalId,
                    goal_name: row.goal_payout_requests.goals.name,
                    goal_emoji: row.goal_payout_requests.goals.emoji,
                    initiator_name: initiatorName,
                    your_share_source: Math.round(total * 100) / 100,
                    your_share_currency: currency,
                } as PendingPayout;
            }));
            setPending(enriched);
            setLoading(false);
        } catch (e) {
            console.error('[pending-payouts]', e);
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchPending(); }, [fetchPending]);

    // Realtime: refetch when viewer's response rows change
    useEffect(() => {
        if (!userId) return;
        const channel = supabase
            .channel(`pending-payouts-${userId}`)
            .on('postgres_changes',
                { event: '*', schema: 'public', table: 'goal_payout_responses', filter: `user_id=eq.${userId}` },
                () => fetchPending())
            .subscribe();
        return () => { supabase.removeChannel(channel); };
    }, [userId, fetchPending]);

    return { pending, loading, refetch: fetchPending };
}
```

- [ ] **Step 2: Manual smoke test**

Build the app (`npm start` then run on simulator). Mount the hook in a temporary debug screen or just confirm via TS that it compiles. We'll exercise it for real in Task 13.

- [ ] **Step 3: Commit**

```bash
git add hooks/usePendingPayouts.ts
git commit -m "feat(goals): usePendingPayouts hook + realtime backstop"
```

---

## Task 9: Edge function `notify-goal-payout`

**Files:**
- Create: `supabase/functions/notify-goal-payout/index.ts`

- [ ] **Step 1: Implement the edge function**

```ts
// supabase/functions/notify-goal-payout/index.ts
// Push fan-out for goal-payout lifecycle events. Mirrors notify-goal-contribution
// idempotency pattern via goal_payout_requests.notifications_sent JSONB key.

import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

const cors = (req?: Request) => {
    const origin = req?.headers.get('Origin') ?? '';
    return {
        'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
};

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

type Event =
    | { event: 'initiated'; request_id: string }
    | { event: 'cancelled'; request_id: string }
    | { event: 'responded'; request_id: string; responder_id: string; response: 'accepted' | 'declined'; resolution: 'pending' | 'declined' | 'completed'; refunds?: Array<{ user_id: string; source_amount: number; source_currency: string }> }
    | { event: 'member_removed'; goal_id: string; removed_user_id: string; refund_source_amount: number; refund_source_currency: string };

async function pushTo(serviceClient: any, userIds: string[], title: string, body: string, data: any) {
    if (userIds.length === 0) return;
    const { data: tokens } = await serviceClient.from('push_tokens').select('token').in('user_id', userIds);
    const messages = (tokens || []).map((t: any) => ({ to: t.token, title, body, data, sound: 'default' }));
    if (messages.length === 0) return;
    try {
        await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(messages),
        });
    } catch (e) { console.error('[notify-goal-payout] expo push failed', e); }
}

async function claimEventOnce(serviceClient: any, requestId: string, eventKey: string): Promise<boolean> {
    // Atomic claim: returns true if we are the first to claim this event.
    const { data, error } = await serviceClient
        .rpc('claim_payout_notification_event', { p_request_id: requestId, p_event_key: eventKey });
    if (error) { console.error('[notify-goal-payout] claim error', error); return false; }
    return !!data;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });

    try {
        const authCtx = await requireAuthenticatedUser(req);
        const serviceClient = authCtx.serviceClient;
        const payload = await req.json() as Event;

        if (payload.event === 'initiated') {
            if (!await claimEventOnce(serviceClient, payload.request_id, 'initiated')) return json({ skipped: 'duplicate' }, 200, req);
            // Fetch request + goal + members
            const { data: req_row } = await serviceClient.from('goal_payout_requests').select('*, goals(*)').eq('id', payload.request_id).single();
            if (!req_row) return json({ error: 'not_found' }, 404, req);
            const { data: members } = await serviceClient.from('goal_payout_responses').select('user_id').eq('request_id', payload.request_id).neq('user_id', req_row.initiator_id);
            const initiator = (await serviceClient.from('profiles').select('full_name').eq('id', req_row.initiator_id).maybeSingle()).data;
            const initiatorName = initiator?.full_name || 'A member';
            await pushTo(serviceClient, (members || []).map((m: any) => m.user_id),
                `💰 ${req_row.goals.name} hit 100%!`,
                `${initiatorName} wants to return your share. Tap to respond.`,
                { type: 'goal_payout', request_id: payload.request_id, deepLink: `stashai://goal-payout/${payload.request_id}` });
            return json({ sent: members?.length || 0 }, 200, req);
        }

        if (payload.event === 'cancelled') {
            if (!await claimEventOnce(serviceClient, payload.request_id, 'cancelled')) return json({ skipped: 'duplicate' }, 200, req);
            const { data: req_row } = await serviceClient.from('goal_payout_requests').select('*, goals(*)').eq('id', payload.request_id).single();
            if (!req_row) return json({ error: 'not_found' }, 404, req);
            const { data: members } = await serviceClient.from('goal_payout_responses').select('user_id').eq('request_id', payload.request_id).neq('user_id', req_row.initiator_id);
            const initiator = (await serviceClient.from('profiles').select('full_name').eq('id', req_row.initiator_id).maybeSingle()).data;
            await pushTo(serviceClient, (members || []).map((m: any) => m.user_id),
                'Payout request cancelled',
                `${initiator?.full_name || 'The creator'} cancelled the payout for ${req_row.goals.name}.`,
                { type: 'goal_payout_cancelled', request_id: payload.request_id });
            return json({ sent: members?.length || 0 }, 200, req);
        }

        if (payload.event === 'responded') {
            const eventKey = `response:${payload.responder_id}`;
            if (!await claimEventOnce(serviceClient, payload.request_id, eventKey)) return json({ skipped: 'duplicate' }, 200, req);
            const { data: req_row } = await serviceClient.from('goal_payout_requests').select('*, goals(*)').eq('id', payload.request_id).single();
            if (!req_row) return json({ error: 'not_found' }, 404, req);
            const responder = (await serviceClient.from('profiles').select('full_name').eq('id', payload.responder_id).maybeSingle()).data;
            const responderName = responder?.full_name || 'A member';

            // Tell creator
            const creatorTitle = `${responderName} ${payload.response === 'accepted' ? 'accepted' : 'declined'}`;
            const creatorBody = payload.resolution === 'declined'
                ? 'The payout was cancelled.'
                : payload.resolution === 'completed'
                    ? 'Payout complete — refunds are on their way.'
                    : 'Waiting on remaining responders.';
            await pushTo(serviceClient, [req_row.initiator_id], creatorTitle, creatorBody, { type: 'goal_payout_response', request_id: payload.request_id });

            // If completed, fan out per-member success pushes (claim under separate keys to avoid double-send)
            if (payload.resolution === 'completed' && payload.refunds) {
                if (await claimEventOnce(serviceClient, payload.request_id, 'completed')) {
                    for (const r of payload.refunds) {
                        await pushTo(serviceClient, [r.user_id],
                            `💸 Your share of ${req_row.goals.name} was refunded`,
                            `${r.source_amount} ${r.source_currency} added to your spending balance.`,
                            { type: 'goal_payout_completed', request_id: payload.request_id });
                    }
                    // Server-inserted wallet txns for each refund (the RPC didn't write these for non-callers)
                    for (const r of payload.refunds) {
                        const goalName = req_row.goals.name;
                        await serviceClient.from('transactions').insert({
                            user_id: r.user_id,
                            amount: r.source_amount,
                            merchant: `Refunded from ${goalName}`,
                            category: 'Goal',
                            created_at: new Date().toISOString(),
                        });
                    }
                }
            }
            return json({ ok: true }, 200, req);
        }

        if (payload.event === 'member_removed') {
            // No claim-stamp here — server caller is the SECURITY DEFINER RPC, single-shot.
            await pushTo(serviceClient, [payload.removed_user_id],
                'You were removed from a shared goal',
                `Your contribution of ${payload.refund_source_amount} ${payload.refund_source_currency} was returned to your spending balance.`,
                { type: 'goal_member_removed' });
            return json({ ok: true }, 200, req);
        }

        return json({ error: 'unknown_event' }, 400, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors(req));
        console.error('[notify-goal-payout] error', err);
        return json({ error: 'internal' }, 500, req);
    }
});
```

- [ ] **Step 2: Add the `claim_payout_notification_event` RPC to the migration**

Append to `supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql`:

```sql
-- ── 12. claim_payout_notification_event — atomic notification idempotency ──

CREATE OR REPLACE FUNCTION claim_payout_notification_event(
    p_request_id UUID,
    p_event_key  TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_updated INT;
BEGIN
    UPDATE goal_payout_requests
       SET notifications_sent = notifications_sent || jsonb_build_object(p_event_key, now())
     WHERE id = p_request_id
       AND NOT (notifications_sent ? p_event_key);
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    RETURN v_updated > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION claim_payout_notification_event(UUID, TEXT) TO authenticated, service_role;
```

- [ ] **Step 3: Apply migration + deploy edge function**

```bash
npx supabase db push
npx supabase functions deploy notify-goal-payout --no-verify-jwt=false
```
Expected: function deployed.

- [ ] **Step 4: Commit**

```bash
git add supabase/functions/notify-goal-payout/index.ts supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql
git commit -m "feat(goals): notify-goal-payout edge function + idempotency RPC"
```

---

## Task 10: Personal-goal `WithdrawGoalBottomSheet` component

**Files:**
- Create: `components/WithdrawGoalBottomSheet.tsx`

- [ ] **Step 1: Implement (mirror `AddSavingsBottomSheet.tsx`)**

Read `components/AddSavingsBottomSheet.tsx` first to copy the structure (header, single amount input, KeyboardDoneBar SIBLING, Submit button). Then write:

```tsx
// components/WithdrawGoalBottomSheet.tsx
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetView } from '@gorhom/bottom-sheet';
import { formatCurrency } from '../constants/Currencies';
import KeyboardDoneBar from './KeyboardDoneBar';

const WITHDRAW_INPUT_ACCESSORY_ID = 'withdrawGoalAmountInput';

interface Props {
    isVisible: boolean;
    onClose: () => void;
    onSubmit: (amount: number) => Promise<boolean>;
    goalName: string;
    available: number;        // current_amount in goal currency
    currencyCode: string;
    currencySymbol: string;
}

export default function WithdrawGoalBottomSheet({ isVisible, onClose, onSubmit, goalName, available, currencyCode, currencySymbol }: Props) {
    const sheetRef = useRef<BottomSheet>(null);
    const [amount, setAmount] = useState('');
    const submitLockRef = useRef(false);
    const [submitting, setSubmitting] = useState(false);

    const snapPoints = useMemo(() => ['45%'], []);

    React.useEffect(() => {
        if (isVisible) sheetRef.current?.expand();
        else sheetRef.current?.close();
    }, [isVisible]);

    const handleMax = useCallback(() => setAmount(available.toFixed(2)), [available]);

    const handleSubmit = useCallback(async () => {
        if (submitLockRef.current) return;
        submitLockRef.current = true;
        const amt = parseFloat(amount);
        if (isNaN(amt) || amt <= 0) {
            Alert.alert('Enter an amount', 'Please enter an amount greater than zero.');
            submitLockRef.current = false; return;
        }
        if (amt > available) {
            Alert.alert('Too much', `You can only withdraw up to ${formatCurrency(available, currencyCode)}.`);
            submitLockRef.current = false; return;
        }
        Keyboard.dismiss();
        setSubmitting(true);
        try {
            const ok = await onSubmit(amt);
            if (ok) { setAmount(''); onClose(); }
            else Alert.alert('Error', 'Could not withdraw. Please try again.');
        } finally {
            setSubmitting(false);
            submitLockRef.current = false;
        }
    }, [amount, available, currencyCode, onSubmit, onClose]);

    return (
        <>
            <BottomSheet
                ref={sheetRef}
                snapPoints={snapPoints}
                enablePanDownToClose
                index={isVisible ? 0 : -1}
                onClose={onClose}
                backdropComponent={(p) => <BottomSheetBackdrop {...p} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" />}
            >
                <BottomSheetView style={styles.container}>
                    <Text style={styles.title}>Withdraw from {goalName}</Text>
                    <Text style={styles.subtitle}>Returns to your spending balance. App doesn't move real money — your bank stays untouched.</Text>

                    <View style={styles.amountRow}>
                        <Text style={styles.symbol}>{currencySymbol}</Text>
                        <TextInput
                            style={styles.amountInput}
                            value={amount}
                            onChangeText={setAmount}
                            keyboardType="decimal-pad"
                            placeholder="0.00"
                            inputAccessoryViewID={Platform.OS === 'ios' ? WITHDRAW_INPUT_ACCESSORY_ID : undefined}
                            autoFocus
                        />
                        <TouchableOpacity onPress={handleMax} style={styles.maxBtn}>
                            <Text style={styles.maxText}>Max</Text>
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.availableLabel}>Available: {formatCurrency(available, currencyCode)}</Text>

                    <TouchableOpacity
                        style={[styles.submit, (submitting || !amount) && styles.submitDisabled]}
                        onPress={handleSubmit}
                        disabled={submitting || !amount}
                    >
                        <Text style={styles.submitText}>{submitting ? 'Withdrawing…' : 'Withdraw'}</Text>
                    </TouchableOpacity>
                </BottomSheetView>
            </BottomSheet>
            <KeyboardDoneBar nativeID={WITHDRAW_INPUT_ACCESSORY_ID} />
        </>
    );
}

const styles = StyleSheet.create({
    container: { padding: 24, gap: 16 },
    title: { fontSize: 20, fontWeight: '700' },
    subtitle: { fontSize: 13, color: '#666', lineHeight: 18 },
    amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#e5e5e5' },
    symbol: { fontSize: 28, fontWeight: '300', color: '#999' },
    amountInput: { flex: 1, fontSize: 28, fontWeight: '600' },
    maxBtn: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#f3f4f6', borderRadius: 8 },
    maxText: { fontSize: 13, fontWeight: '600', color: '#111' },
    availableLabel: { fontSize: 13, color: '#666' },
    submit: { backgroundColor: '#111', paddingVertical: 16, borderRadius: 12, alignItems: 'center' },
    submitDisabled: { opacity: 0.4 },
    submitText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no new errors in WithdrawGoalBottomSheet.tsx.

- [ ] **Step 3: Commit**

```bash
git add components/WithdrawGoalBottomSheet.tsx
git commit -m "feat(goals): WithdrawGoalBottomSheet component"
```

---

## Task 11: Personal-goal detail screen integration (header button + saved entries list + per-row undo)

**Files:**
- Modify: `app/(tabs)/goals/[id].tsx`

- [ ] **Step 1: Read the file to find the personal-goal branch**

Use Read tool on `app/(tabs)/goals/[id].tsx` — it's ~600 lines. Locate:
- Where personal vs shared rendering branches (look for `goal.is_shared` checks).
- The header button area (currently has "Add Savings" button).
- Where the goal `current_amount` is displayed.

- [ ] **Step 2: Add imports + state**

At the top of the file, add:
```tsx
import WithdrawGoalBottomSheet from '../../../components/WithdrawGoalBottomSheet';
```

Inside the component, add state near other useState calls:
```tsx
const [withdrawSheetVisible, setWithdrawSheetVisible] = useState(false);
const [showWithdrawnEntries, setShowWithdrawnEntries] = useState(false);
const [personalContributions, setPersonalContributions] = useState<Array<{ id: string; amount: number; withdrawn_amount: number; created_at: string; fully_withdrawn_at: string | null; }>>([]);
```

Add a fetch helper inside the component, called from useFocusEffect / load function:
```tsx
const loadPersonalContributions = useCallback(async () => {
    if (!goal || goal.is_shared) return;
    const { data, error } = await supabase
        .from('goal_contributions')
        .select('id, amount, withdrawn_amount, created_at, fully_withdrawn_at')
        .eq('goal_id', goal.id)
        .order('created_at', { ascending: false });
    if (!error && data) setPersonalContributions(data as any);
}, [goal]);

useEffect(() => { loadPersonalContributions(); }, [loadPersonalContributions]);
```

- [ ] **Step 3: Add Withdraw button next to Add Savings (personal-goal branch)**

Find the personal-goal action row (likely `<View style={styles.headerActions}>` or similar containing `<AddSavingsBottomSheet>` trigger). Append a Withdraw button:

```tsx
<TouchableOpacity
    style={[styles.actionBtn, styles.withdrawAction]}
    onPress={() => setWithdrawSheetVisible(true)}
    disabled={goal.current_amount <= 0}
>
    <Text style={styles.actionBtnText}>Withdraw</Text>
</TouchableOpacity>
```

Use existing `styles.actionBtn` style if present, or copy from `app/(tabs)/spending.tsx::styles.withdrawButton` for visual consistency with the pots withdraw UX.

- [ ] **Step 4: Render the saved entries list under the progress card (personal goals only)**

```tsx
{!goal.is_shared && personalContributions.length > 0 && (
    <View style={styles.savedSection}>
        <Text style={styles.sectionTitle}>Saved entries</Text>
        {personalContributions
            .filter((c) => showWithdrawnEntries || !c.fully_withdrawn_at)
            .map((c) => {
                const remaining = c.amount - c.withdrawn_amount;
                const isWithdrawn = remaining <= 0;
                return (
                    <View key={c.id} style={styles.savedRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.savedAmount}>
                                {formatCurrency(c.amount, goal.currency_code)}
                            </Text>
                            <Text style={styles.savedMeta}>
                                {new Date(c.created_at).toLocaleDateString()}
                                {c.withdrawn_amount > 0 && !isWithdrawn ? `  ·  ${formatCurrency(remaining, goal.currency_code)} left` : ''}
                                {isWithdrawn ? '  ·  Refunded' : ''}
                            </Text>
                        </View>
                        {!isWithdrawn && (
                            <TouchableOpacity
                                onPress={() => {
                                    Alert.alert('Refund this entry?',
                                        `${formatCurrency(remaining, goal.currency_code)} will return to your spending balance.`,
                                        [
                                            { text: 'Cancel', style: 'cancel' },
                                            { text: 'Refund', style: 'destructive', onPress: async () => {
                                                const ok = await undoContribution(goal.id, c.id);
                                                if (ok) await loadPersonalContributions();
                                                else Alert.alert('Error', 'Could not refund. Try again.');
                                            }},
                                        ]);
                                }}
                                style={styles.undoBtn}
                            >
                                <Text style={styles.undoBtnText}>Undo</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                );
            })}
        {personalContributions.some((c) => !!c.fully_withdrawn_at) && (
            <TouchableOpacity onPress={() => setShowWithdrawnEntries((v) => !v)} style={styles.disclosureBtn}>
                <Text style={styles.disclosureText}>{showWithdrawnEntries ? 'Hide refunded' : 'Show refunded'}</Text>
            </TouchableOpacity>
        )}
    </View>
)}
```

- [ ] **Step 5: Mount the WithdrawGoalBottomSheet (personal-goal branch)**

Inside the JSX root for personal goals (ideally as a sibling of the existing AddSavingsBottomSheet mount), add:

```tsx
{!goal.is_shared && (
    <WithdrawGoalBottomSheet
        isVisible={withdrawSheetVisible}
        onClose={() => setWithdrawSheetVisible(false)}
        onSubmit={async (amt) => {
            const ok = await withdrawSavings(goal.id, amt);
            if (ok) await loadPersonalContributions();
            return ok;
        }}
        goalName={goal.name}
        available={goal.current_amount}
        currencyCode={goal.currency_code}
        currencySymbol={currencySymbol}
    />
)}
```

Where `withdrawSavings, undoContribution` come from `useGoals()` — destructure from the existing `useGoals` call at the top of the component.

- [ ] **Step 6: Add styles**

In the StyleSheet, append:
```tsx
savedSection: { marginTop: 24, paddingHorizontal: 16 },
sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 12, color: '#111' },
savedRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e5e5e5' },
savedAmount: { fontSize: 15, fontWeight: '600', color: '#111' },
savedMeta: { fontSize: 12, color: '#666', marginTop: 2 },
undoBtn: { paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#fee2e2', borderRadius: 6 },
undoBtnText: { fontSize: 12, fontWeight: '600', color: '#dc2626' },
disclosureBtn: { paddingVertical: 10 },
disclosureText: { fontSize: 13, color: '#666' },
withdrawAction: { backgroundColor: '#f3f4f6' },
```

- [ ] **Step 7: Type-check + manual smoke test**

Run: `npx tsc --noEmit` — expect no new errors.

Manual: `npm start`, open a personal goal, tap "Add Savings" → save £10. Verify a row appears in "Saved entries". Tap "Undo" → confirm → verify goal current_amount goes to 0 and a positive `transactions` row was inserted (check via SQL).

- [ ] **Step 8: Commit**

```bash
git add app/(tabs)/goals/[id].tsx
git commit -m "feat(goals): personal-goal withdraw + saved-entries undo UI"
```

---

## Task 12: Shared-goal `WithdrawSharedContributionBottomSheet` component

**Files:**
- Create: `components/WithdrawSharedContributionBottomSheet.tsx`

- [ ] **Step 1: Implement**

```tsx
// components/WithdrawSharedContributionBottomSheet.tsx
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetView } from '@gorhom/bottom-sheet';
import { formatCurrency, getCurrencySymbol } from '../constants/Currencies';
import KeyboardDoneBar from './KeyboardDoneBar';
import { previewFifoSlice, isMixedCurrency, totalAvailableSource, type ContributionLite } from '../lib/goalWithdrawals';

const WITHDRAW_SHARED_INPUT_ID = 'withdrawSharedAmountInput';

interface Props {
    isVisible: boolean;
    onClose: () => void;
    onSubmit: (sourceAmount: number) => Promise<boolean>;
    goalName: string;
    contributions: ContributionLite[];   // caller's own contributions
}

export default function WithdrawSharedContributionBottomSheet({ isVisible, onClose, onSubmit, goalName, contributions }: Props) {
    const sheetRef = useRef<BottomSheet>(null);
    const [amount, setAmount] = useState('');
    const submitLockRef = useRef(false);
    const [submitting, setSubmitting] = useState(false);

    const snapPoints = useMemo(() => ['55%'], []);
    const mixed = useMemo(() => isMixedCurrency(contributions), [contributions]);
    const available = useMemo(() => totalAvailableSource(contributions), [contributions]);
    const sourceCurrency = contributions.find((c) => c.withdrawn_source_amount < c.source_amount)?.source_currency || 'GBP';
    const sourceSymbol = getCurrencySymbol(sourceCurrency as any) || sourceCurrency;

    const slices = useMemo(() => {
        const amt = parseFloat(amount);
        if (isNaN(amt) || amt <= 0 || mixed) return [];
        return previewFifoSlice(contributions, amt);
    }, [amount, contributions, mixed]);

    React.useEffect(() => {
        if (isVisible) sheetRef.current?.expand();
        else sheetRef.current?.close();
    }, [isVisible]);

    const handleMax = useCallback(() => setAmount(available.toFixed(2)), [available]);

    const handleSubmit = useCallback(async () => {
        if (submitLockRef.current) return;
        submitLockRef.current = true;
        if (mixed) {
            Alert.alert('Use specific undo', 'You have contributions in multiple currencies. Tap Undo on a specific entry instead.');
            submitLockRef.current = false; return;
        }
        const amt = parseFloat(amount);
        if (isNaN(amt) || amt <= 0) { Alert.alert('Enter an amount'); submitLockRef.current = false; return; }
        if (amt > available + 0.005) { Alert.alert('Too much', `You can only withdraw up to ${formatCurrency(available, sourceCurrency)}.`); submitLockRef.current = false; return; }

        Keyboard.dismiss();
        setSubmitting(true);
        try {
            const ok = await onSubmit(amt);
            if (ok) { setAmount(''); onClose(); }
            else Alert.alert('Error', 'Could not withdraw. Please try again.');
        } finally {
            setSubmitting(false);
            submitLockRef.current = false;
        }
    }, [amount, available, mixed, sourceCurrency, onSubmit, onClose]);

    return (
        <>
            <BottomSheet ref={sheetRef} snapPoints={snapPoints} enablePanDownToClose
                index={isVisible ? 0 : -1} onClose={onClose}
                backdropComponent={(p) => <BottomSheetBackdrop {...p} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" />}>
                <BottomSheetView style={styles.container}>
                    <Text style={styles.title}>Withdraw from {goalName}</Text>
                    <Text style={styles.subtitle}>You'll get back exactly what you put in, at the rate you contributed.</Text>

                    {mixed ? (
                        <View style={styles.warning}>
                            <Text style={styles.warningTitle}>Multiple currencies</Text>
                            <Text style={styles.warningBody}>Your past contributions span more than one currency. Use the Undo button on a specific entry instead.</Text>
                        </View>
                    ) : (
                        <>
                            <View style={styles.amountRow}>
                                <Text style={styles.symbol}>{sourceSymbol}</Text>
                                <TextInput
                                    style={styles.amountInput}
                                    value={amount}
                                    onChangeText={setAmount}
                                    keyboardType="decimal-pad"
                                    placeholder="0.00"
                                    inputAccessoryViewID={Platform.OS === 'ios' ? WITHDRAW_SHARED_INPUT_ID : undefined}
                                    autoFocus
                                />
                                <TouchableOpacity onPress={handleMax} style={styles.maxBtn}><Text style={styles.maxText}>Max</Text></TouchableOpacity>
                            </View>
                            <Text style={styles.available}>Available: {formatCurrency(available, sourceCurrency)}</Text>

                            {slices.length > 0 && (
                                <View style={styles.preview}>
                                    <Text style={styles.previewTitle}>This will undo:</Text>
                                    {slices.map((s, i) => (
                                        <Text key={i} style={styles.previewLine}>
                                            • {formatCurrency(s.take_source, sourceCurrency)} from your contribution on {new Date(contributions.find((c) => c.id === s.contribution_id)!.created_at).toLocaleDateString()}
                                        </Text>
                                    ))}
                                </View>
                            )}

                            <TouchableOpacity
                                style={[styles.submit, (submitting || !amount) && styles.submitDisabled]}
                                onPress={handleSubmit}
                                disabled={submitting || !amount}
                            >
                                <Text style={styles.submitText}>{submitting ? 'Withdrawing…' : 'Withdraw'}</Text>
                            </TouchableOpacity>
                        </>
                    )}
                </BottomSheetView>
            </BottomSheet>
            <KeyboardDoneBar nativeID={WITHDRAW_SHARED_INPUT_ID} />
        </>
    );
}

const styles = StyleSheet.create({
    container: { padding: 24, gap: 14 },
    title: { fontSize: 20, fontWeight: '700' },
    subtitle: { fontSize: 13, color: '#666', lineHeight: 18 },
    amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#e5e5e5' },
    symbol: { fontSize: 28, fontWeight: '300', color: '#999' },
    amountInput: { flex: 1, fontSize: 28, fontWeight: '600' },
    maxBtn: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#f3f4f6', borderRadius: 8 },
    maxText: { fontSize: 13, fontWeight: '600', color: '#111' },
    available: { fontSize: 13, color: '#666' },
    preview: { backgroundColor: '#f9fafb', padding: 12, borderRadius: 8, gap: 4 },
    previewTitle: { fontSize: 12, fontWeight: '600', color: '#374151' },
    previewLine: { fontSize: 12, color: '#4b5563' },
    submit: { backgroundColor: '#111', paddingVertical: 16, borderRadius: 12, alignItems: 'center' },
    submitDisabled: { opacity: 0.4 },
    submitText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    warning: { backgroundColor: '#fef3c7', padding: 14, borderRadius: 10, gap: 6 },
    warningTitle: { fontSize: 14, fontWeight: '700', color: '#92400e' },
    warningBody: { fontSize: 13, color: '#92400e', lineHeight: 18 },
});
```

- [ ] **Step 2: Type-check + commit**

```bash
npx tsc --noEmit && \
git add components/WithdrawSharedContributionBottomSheet.tsx && \
git commit -m "feat(goals): WithdrawSharedContributionBottomSheet component"
```

---

## Task 13: Shared-goal detail screen integration (per-row undo, header withdraw, withdrawn pills)

**Files:**
- Modify: `app/(tabs)/goals/[id].tsx`

- [ ] **Step 1: Add imports + state**

```tsx
import WithdrawSharedContributionBottomSheet from '../../../components/WithdrawSharedContributionBottomSheet';
import { type ContributionLite } from '../../../lib/goalWithdrawals';
```

State (alongside existing shared-goal state):
```tsx
const [sharedWithdrawSheetVisible, setSharedWithdrawSheetVisible] = useState(false);
```

- [ ] **Step 2: Build the `myContributions` derived list**

After the existing `contributions` (from `get_shared_goal_detail`) state, add:
```tsx
const myContributions: ContributionLite[] = useMemo(() => {
    if (!user) return [];
    return contributions
        .filter((c: any) => c.contributor_id === user.id)
        .map((c: any) => ({
            id: c.id,
            amount: Number(c.amount),
            withdrawn_amount: Number(c.withdrawn_amount || 0),
            source_amount: Number(c.source_amount || c.amount),
            withdrawn_source_amount: Number(c.withdrawn_source_amount || 0),
            exchange_rate: Number(c.exchange_rate || 1),
            source_currency: c.source_currency || goal!.currency_code,
            created_at: c.created_at,
        }));
}, [contributions, user, goal]);
```

**Note:** `get_shared_goal_detail` RPC currently doesn't return `withdrawn_amount` / `withdrawn_source_amount`. Update the RPC to include those columns. Edit the existing migration `20260503000000_goal_multi_currency.sql` is risky (can't re-run). Instead, append to `20260504000000_goal_withdrawals_and_payouts.sql`:

```sql
-- ── 13. Update get_shared_goal_detail to surface withdraw state ────────────

CREATE OR REPLACE FUNCTION get_shared_goal_detail(p_goal_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_caller            UUID := auth.uid();
    v_goal              goals%ROWTYPE;
    v_caller_is_creator BOOLEAN;
    v_is_member         BOOLEAN;
    v_contributors      JSONB;
    v_contributions     JSONB;
    v_pending_request   JSONB;
BEGIN
    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND is_shared = true;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','goal_not_found'); END IF;

    v_caller_is_creator := (v_goal.user_id = v_caller);
    IF NOT v_caller_is_creator THEN
        SELECT EXISTS (SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = v_caller) INTO v_is_member;
    ELSE v_is_member := true; END IF;
    IF NOT v_is_member THEN RETURN jsonb_build_object('error','not_a_member'); END IF;

    SELECT jsonb_agg(jsonb_build_object(
        'user_id', m.uid,
        'display_name', COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''), NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''), SPLIT_PART(u.email,'@',1)),
        'is_creator', (m.uid = v_goal.user_id),
        'joined_at', m.joined_at
    ) ORDER BY (m.uid = v_goal.user_id) DESC, m.joined_at ASC NULLS FIRST)
    INTO v_contributors
    FROM (
        SELECT v_goal.user_id AS uid, v_goal.created_at AS joined_at
        UNION ALL
        SELECT user_id, joined_at FROM goal_contributors WHERE goal_id = p_goal_id
    ) AS m(uid, joined_at)
    JOIN auth.users u ON u.id = m.uid;

    SELECT jsonb_agg(jsonb_build_object(
        'id', c.id, 'contributor_id', c.contributor_id,
        'display_name', COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''), NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''), SPLIT_PART(u.email,'@',1)),
        'is_creator', (c.contributor_id = v_goal.user_id),
        'amount', c.amount,
        'source_amount', COALESCE(c.source_amount, c.amount),
        'source_currency', COALESCE(c.source_currency, v_goal.currency_code),
        'exchange_rate', COALESCE(c.exchange_rate, 1),
        'withdrawn_amount', COALESCE(c.withdrawn_amount, 0),
        'withdrawn_source_amount', COALESCE(c.withdrawn_source_amount, 0),
        'fully_withdrawn_at', c.fully_withdrawn_at,
        'note', c.note, 'created_at', c.created_at
    ) ORDER BY c.created_at DESC)
    INTO v_contributions
    FROM goal_contributions c
    JOIN auth.users u ON u.id = c.contributor_id
    WHERE c.goal_id = p_goal_id
      AND c.created_at >= COALESCE(v_goal.share_history_start_at, v_goal.created_at);

    SELECT jsonb_build_object('id', r.id, 'status', r.status, 'initiator_id', r.initiator_id, 'created_at', r.created_at)
      INTO v_pending_request
      FROM goal_payout_requests r WHERE r.goal_id = p_goal_id AND r.status = 'pending' LIMIT 1;

    RETURN jsonb_build_object(
        'goal', jsonb_build_object(
            'id', v_goal.id, 'user_id', v_goal.user_id, 'name', v_goal.name, 'emoji', v_goal.emoji,
            'target_amount', v_goal.target_amount, 'current_amount', v_goal.current_amount,
            'currency_code', v_goal.currency_code, 'invite_code', v_goal.invite_code,
            'target_date', v_goal.target_date, 'created_at', v_goal.created_at,
            'share_history_start_at', v_goal.share_history_start_at
        ),
        'contributors', COALESCE(v_contributors, '[]'::JSONB),
        'contributions', COALESCE(v_contributions, '[]'::JSONB),
        'pending_payout_request', v_pending_request,
        'caller_is_creator', v_caller_is_creator,
        'caller_id', v_caller
    );
END;
$$;
```

Apply: `npx supabase db push`.

- [ ] **Step 3: Add per-row Undo + Withdrawn pill in the contributions history**

Find the contribution-row rendering (likely a `.map()` call in the JSX). For each row where `c.contributor_id === user.id`, append:

```tsx
{c.contributor_id === user?.id && (() => {
    const remaining = c.source_amount - (c.withdrawn_source_amount || 0);
    const isFully = c.fully_withdrawn_at != null || remaining <= 0;
    const partial = (c.withdrawn_source_amount || 0) > 0 && !isFully;
    if (isFully) return <Text style={styles.refundedPill}>Refunded</Text>;
    if (partial) return <Text style={styles.partialPill}>Partial refund</Text>;
    return (
        <TouchableOpacity
            disabled={!!detail?.pending_payout_request}
            onPress={() => {
                Alert.alert('Refund this contribution?',
                    `${formatCurrency(remaining, c.source_currency)} will return to your spending balance.`,
                    [{ text: 'Cancel', style: 'cancel' },
                     { text: 'Refund', style: 'destructive', onPress: async () => {
                        const { data, error } = await supabase.rpc('withdraw_shared_contribution', {
                            p_goal_id: goal!.id, p_source_amount: 0, p_contribution_id: c.id,
                        });
                        if (error || !data?.success) { Alert.alert('Error', data?.message || 'Could not refund.'); return; }
                        // Insert positive wallet txn
                        await supabase.from('transactions').insert({
                            user_id: user!.id,
                            amount: Math.abs(Number(data.refunded_source_amount)),
                            merchant: `Refunded from ${goal!.name}`,
                            category: 'Goal',
                            created_at: new Date().toISOString(),
                        });
                        await loadDetail(true);
                    }}]);
            }}
            style={[styles.undoBtn, !!detail?.pending_payout_request && styles.undoBtnDisabled]}
        >
            <Text style={styles.undoBtnText}>Undo</Text>
        </TouchableOpacity>
    );
})()}
```

- [ ] **Step 4: Add header Withdraw button (shared)**

Above the contribution list / next to the existing contribute button:
```tsx
{goal.is_shared && myContributions.some((c) => c.withdrawn_source_amount < c.source_amount) && !detail?.pending_payout_request && (
    <TouchableOpacity style={[styles.actionBtn, styles.withdrawAction]} onPress={() => setSharedWithdrawSheetVisible(true)}>
        <Text style={styles.actionBtnText}>Withdraw mine</Text>
    </TouchableOpacity>
)}
```

And mount the sheet:
```tsx
{goal.is_shared && (
    <WithdrawSharedContributionBottomSheet
        isVisible={sharedWithdrawSheetVisible}
        onClose={() => setSharedWithdrawSheetVisible(false)}
        goalName={goal.name}
        contributions={myContributions}
        onSubmit={async (sourceAmt) => {
            const { data, error } = await supabase.rpc('withdraw_shared_contribution', {
                p_goal_id: goal.id, p_source_amount: sourceAmt, p_contribution_id: null,
            });
            if (error || !data?.success) { Alert.alert('Error', data?.message || 'Could not withdraw.'); return false; }
            await supabase.from('transactions').insert({
                user_id: user!.id,
                amount: Math.abs(Number(data.refunded_source_amount)),
                merchant: `Refunded from ${goal.name}`,
                category: 'Goal',
                created_at: new Date().toISOString(),
            });
            await loadDetail(true);
            return true;
        }}
    />
)}
```

- [ ] **Step 5: Append styles**

```tsx
refundedPill: { fontSize: 11, fontWeight: '600', color: '#6b7280', backgroundColor: '#e5e7eb', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
partialPill: { fontSize: 11, fontWeight: '600', color: '#92400e', backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
undoBtnDisabled: { opacity: 0.4 },
actionBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 },
actionBtnText: { fontSize: 14, fontWeight: '600', color: '#111' },
```

- [ ] **Step 6: Type-check + manual smoke**

`npx tsc --noEmit`. Manual: open a shared goal as the creator, observe Undo on creator's contribution rows; tap Withdraw mine → enter amount → verify FIFO preview list shows; submit → verify goal current_amount decreases.

- [ ] **Step 7: Commit**

```bash
git add app/(tabs)/goals/[id].tsx supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql
git commit -m "feat(goals): shared-goal per-row undo + header withdraw + pills"
```

---

## Task 14: Payout flow — `PayoutInitiateModal`, `PayoutConsentSheet`, `PayoutResponseSheet`

**Files:**
- Create: `components/PayoutInitiateModal.tsx`
- Create: `components/PayoutConsentSheet.tsx`
- Create: `components/PayoutResponseSheet.tsx`

- [ ] **Step 1: PayoutInitiateModal (creator-side celebratory prompt)**

```tsx
// components/PayoutInitiateModal.tsx
import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { formatCurrency } from '../constants/Currencies';

interface Props {
    visible: boolean;
    onClose: () => void;
    onConfirm: () => Promise<void>;
    goalName: string;
    goalEmoji: string;
    targetAmount: number;
    currencyCode: string;
}

export default function PayoutInitiateModal({ visible, onClose, onConfirm, goalName, goalEmoji, targetAmount, currencyCode }: Props) {
    const [submitting, setSubmitting] = React.useState(false);
    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Text style={styles.emoji}>{goalEmoji}</Text>
                    <Text style={styles.title}>{goalName} hit 100%! 🎉</Text>
                    <Text style={styles.body}>
                        You can ask the group to close this goal out and return everyone's share to their spending balance. Each member must approve their own share — one decline cancels the whole payout.
                    </Text>
                    <Text style={styles.amount}>{formatCurrency(targetAmount, currencyCode)}</Text>

                    <TouchableOpacity style={styles.primaryBtn} disabled={submitting}
                        onPress={async () => { setSubmitting(true); try { await onConfirm(); } finally { setSubmitting(false); } }}>
                        <Text style={styles.primaryText}>{submitting ? 'Sending requests…' : 'Initiate group payout'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={onClose} style={styles.secondaryBtn}><Text style={styles.secondaryText}>Maybe later</Text></TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
    card: { backgroundColor: '#fff', borderRadius: 16, padding: 24, gap: 12, alignItems: 'center' },
    emoji: { fontSize: 48 },
    title: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
    body: { fontSize: 14, color: '#444', textAlign: 'center', lineHeight: 20 },
    amount: { fontSize: 32, fontWeight: '700', color: '#10b981', marginVertical: 8 },
    primaryBtn: { backgroundColor: '#111', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 12, marginTop: 8, width: '100%', alignItems: 'center' },
    primaryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    secondaryBtn: { paddingVertical: 10 },
    secondaryText: { color: '#6b7280', fontSize: 14 },
});
```

- [ ] **Step 2: PayoutConsentSheet (member-side accept/decline)**

```tsx
// components/PayoutConsentSheet.tsx
import React, { useMemo, useRef } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetView } from '@gorhom/bottom-sheet';
import { formatCurrency } from '../constants/Currencies';

interface Props {
    isVisible: boolean;
    onClose: () => void;
    onAccept: () => Promise<void>;
    onDecline: () => Promise<void>;
    goalName: string;
    goalEmoji: string;
    yourShareSource: number;
    yourShareCurrency: string;
    initiatorName: string;
}

export default function PayoutConsentSheet({ isVisible, onClose, onAccept, onDecline, goalName, goalEmoji, yourShareSource, yourShareCurrency, initiatorName }: Props) {
    const sheetRef = useRef<BottomSheet>(null);
    const snapPoints = useMemo(() => ['50%'], []);
    React.useEffect(() => { if (isVisible) sheetRef.current?.expand(); else sheetRef.current?.close(); }, [isVisible]);

    return (
        <BottomSheet ref={sheetRef} snapPoints={snapPoints} enablePanDownToClose
            index={isVisible ? 0 : -1} onClose={onClose}
            backdropComponent={(p) => <BottomSheetBackdrop {...p} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" />}>
            <BottomSheetView style={styles.container}>
                <Text style={styles.emoji}>{goalEmoji}</Text>
                <Text style={styles.title}>{goalName} hit 100%</Text>
                <Text style={styles.body}>{initiatorName} wants to close this goal and return your share to your spending balance.</Text>
                <Text style={styles.amount}>{formatCurrency(yourShareSource, yourShareCurrency)}</Text>
                <Text style={styles.warning}>If anyone declines, the payout is cancelled and everyone keeps their share in the goal.</Text>

                <View style={styles.btnRow}>
                    <TouchableOpacity style={styles.declineBtn} onPress={() => {
                        Alert.alert('Decline payout?', 'This cancels the payout for everyone. Continue?', [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Decline', style: 'destructive', onPress: onDecline },
                        ]);
                    }}><Text style={styles.declineText}>Decline</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.acceptBtn} onPress={onAccept}><Text style={styles.acceptText}>Approve</Text></TouchableOpacity>
                </View>
            </BottomSheetView>
        </BottomSheet>
    );
}

const styles = StyleSheet.create({
    container: { padding: 24, gap: 12, alignItems: 'center' },
    emoji: { fontSize: 40 },
    title: { fontSize: 20, fontWeight: '700' },
    body: { fontSize: 14, color: '#444', textAlign: 'center', lineHeight: 20 },
    amount: { fontSize: 32, fontWeight: '700', color: '#10b981', marginVertical: 4 },
    warning: { fontSize: 12, color: '#92400e', backgroundColor: '#fef3c7', padding: 10, borderRadius: 8, textAlign: 'center' },
    btnRow: { flexDirection: 'row', gap: 12, marginTop: 12, width: '100%' },
    declineBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: '#fee2e2', alignItems: 'center' },
    declineText: { color: '#dc2626', fontSize: 16, fontWeight: '600' },
    acceptBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: '#10b981', alignItems: 'center' },
    acceptText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
```

- [ ] **Step 3: PayoutResponseSheet (creator's view of in-flight responses)**

```tsx
// components/PayoutResponseSheet.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetView } from '@gorhom/bottom-sheet';
import { supabase } from '../lib/supabase';

interface ResponseRow { user_id: string; response: string | null; responded_at: string | null; display_name: string; }

interface Props {
    isVisible: boolean;
    onClose: () => void;
    requestId: string;
    onCancelled: () => Promise<void>;
}

export default function PayoutResponseSheet({ isVisible, onClose, requestId, onCancelled }: Props) {
    const sheetRef = useRef<BottomSheet>(null);
    const [rows, setRows] = useState<ResponseRow[]>([]);
    const [cancelling, setCancelling] = useState(false);
    const snapPoints = useMemo(() => ['65%'], []);

    useEffect(() => {
        if (!isVisible) return;
        sheetRef.current?.expand();
        (async () => {
            const { data } = await supabase
                .from('goal_payout_responses')
                .select(`user_id, response, responded_at`)
                .eq('request_id', requestId);
            if (!data) return;
            const userIds = data.map((r: any) => r.user_id);
            const { data: profiles } = await supabase.from('profiles').select('id, full_name').in('id', userIds);
            const byId = new Map((profiles || []).map((p: any) => [p.id, p.full_name]));
            setRows(data.map((r: any) => ({ ...r, display_name: byId.get(r.user_id) || 'Member' })));
        })();
    }, [isVisible, requestId]);

    const handleCancel = async () => {
        setCancelling(true);
        try {
            const { data, error } = await supabase.rpc('cancel_goal_payout', { p_request_id: requestId });
            if (error || !data?.success) { Alert.alert('Error', 'Could not cancel.'); return; }
            await onCancelled();
            onClose();
        } finally { setCancelling(false); }
    };

    return (
        <BottomSheet ref={sheetRef} snapPoints={snapPoints} enablePanDownToClose
            index={isVisible ? 0 : -1} onClose={onClose}
            backdropComponent={(p) => <BottomSheetBackdrop {...p} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" />}>
            <BottomSheetView style={styles.container}>
                <Text style={styles.title}>Payout request status</Text>
                <FlatList
                    data={rows}
                    keyExtractor={(r) => r.user_id}
                    renderItem={({ item }) => (
                        <View style={styles.row}>
                            <Text style={styles.name}>{item.display_name}</Text>
                            <Text style={[styles.status, item.response === 'accepted' && styles.accepted, item.response === 'declined' && styles.declined]}>
                                {item.response === 'accepted' ? '✓ Accepted' : item.response === 'declined' ? '✗ Declined' : 'Pending'}
                            </Text>
                        </View>
                    )}
                />
                <TouchableOpacity style={styles.cancelBtn} disabled={cancelling}
                    onPress={() => Alert.alert('Cancel payout request?', 'Members who already accepted will be told it was cancelled.', [
                        { text: 'Keep waiting', style: 'cancel' },
                        { text: 'Cancel request', style: 'destructive', onPress: handleCancel },
                    ])}>
                    <Text style={styles.cancelText}>{cancelling ? 'Cancelling…' : 'Cancel request'}</Text>
                </TouchableOpacity>
            </BottomSheetView>
        </BottomSheet>
    );
}

const styles = StyleSheet.create({
    container: { padding: 24, flex: 1 },
    title: { fontSize: 20, fontWeight: '700', marginBottom: 16 },
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e5e5e5' },
    name: { fontSize: 15 },
    status: { fontSize: 13, color: '#6b7280' },
    accepted: { color: '#059669' },
    declined: { color: '#dc2626' },
    cancelBtn: { marginTop: 16, paddingVertical: 14, alignItems: 'center', borderRadius: 12, backgroundColor: '#fee2e2' },
    cancelText: { color: '#dc2626', fontSize: 16, fontWeight: '600' },
});
```

- [ ] **Step 4: Type-check + commit**

```bash
npx tsc --noEmit && \
git add components/PayoutInitiateModal.tsx components/PayoutConsentSheet.tsx components/PayoutResponseSheet.tsx && \
git commit -m "feat(goals): payout initiate/consent/response sheet components"
```

---

## Task 15: Wire payout flow into goal detail screen + dashboard banner

**Files:**
- Modify: `app/(tabs)/goals/[id].tsx`
- Create: `components/PendingPayoutBanner.tsx`
- Modify: `app/(tabs)/index.tsx`

- [ ] **Step 1: PendingPayoutBanner**

```tsx
// components/PendingPayoutBanner.tsx
import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { usePendingPayouts } from '../hooks/usePendingPayouts';
import { formatCurrency } from '../constants/Currencies';

export default function PendingPayoutBanner() {
    const { pending } = usePendingPayouts();
    const router = useRouter();
    if (pending.length === 0) return null;
    const first = pending[0];
    return (
        <TouchableOpacity
            style={styles.banner}
            onPress={() => router.push({ pathname: `/goals/${first.goal_id}`, params: { openPayout: first.request_id } } as any)}
        >
            <Text style={styles.emoji}>{first.goal_emoji}</Text>
            <View style={{ flex: 1 }}>
                <Text style={styles.title}>{first.goal_name} is ready to pay out</Text>
                <Text style={styles.body}>
                    Your share: {formatCurrency(first.your_share_source, first.your_share_currency)} — tap to respond
                </Text>
            </View>
            {pending.length > 1 && <Text style={styles.count}>+{pending.length - 1}</Text>}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    banner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fef3c7', paddingHorizontal: 16, paddingVertical: 12, marginHorizontal: 16, marginTop: 8, borderRadius: 12 },
    emoji: { fontSize: 24 },
    title: { fontSize: 14, fontWeight: '700', color: '#92400e' },
    body: { fontSize: 12, color: '#92400e', marginTop: 2 },
    count: { fontSize: 13, fontWeight: '700', color: '#92400e', backgroundColor: '#fde68a', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
});
```

- [ ] **Step 2: Mount banner in dashboard**

In `app/(tabs)/index.tsx`, find the offline-banner area (it's near the top of the rendered tree per the cerebrum note). Add:
```tsx
import PendingPayoutBanner from '../../components/PendingPayoutBanner';
```
And place `<PendingPayoutBanner />` just below `<OfflineBanner />` (or wherever the offline banner is mounted).

- [ ] **Step 3: Wire payout flow into `app/(tabs)/goals/[id].tsx`**

Add imports:
```tsx
import PayoutInitiateModal from '../../../components/PayoutInitiateModal';
import PayoutConsentSheet from '../../../components/PayoutConsentSheet';
import PayoutResponseSheet from '../../../components/PayoutResponseSheet';
import { invokeAuthedFunction } from '../../../lib/functionAuth';
```

Add state:
```tsx
const [payoutInitiateVisible, setPayoutInitiateVisible] = useState(false);
const [payoutConsentVisible, setPayoutConsentVisible] = useState(false);
const [payoutResponseVisible, setPayoutResponseVisible] = useState(false);
const params = useLocalSearchParams<{ id: string; openPayout?: string }>();
```

Auto-trigger consent sheet from deep link:
```tsx
useEffect(() => {
    if (params.openPayout && detail?.pending_payout_request?.id === params.openPayout) {
        setPayoutConsentVisible(true);
    }
}, [params.openPayout, detail]);
```

Add the celebratory branch in `handleAddContribution` after the existing `goalJustReached` block — when shared and caller is creator and goal just reached:
```tsx
if (goalJustReached && goal.is_shared && user?.id === goal.user_id) {
    setPayoutInitiateVisible(true);
}
```

Render persistent button (creator, 100%, no pending):
```tsx
{goal.is_shared && user?.id === goal.user_id && goal.current_amount >= goal.target_amount && !detail?.pending_payout_request && (
    <TouchableOpacity style={styles.payoutBtn} onPress={() => setPayoutInitiateVisible(true)}>
        <Text style={styles.payoutBtnText}>Initiate group payout</Text>
    </TouchableOpacity>
)}
{goal.is_shared && user?.id === goal.user_id && detail?.pending_payout_request && (
    <TouchableOpacity style={styles.payoutPendingBtn} onPress={() => setPayoutResponseVisible(true)}>
        <Text style={styles.payoutPendingText}>Pending payout — tap to view</Text>
    </TouchableOpacity>
)}
{goal.is_shared && user?.id !== goal.user_id && detail?.pending_payout_request &&
    contributors.some((m: any) => m.user_id === user?.id) && (
    <TouchableOpacity style={styles.payoutPendingBtn} onPress={() => setPayoutConsentVisible(true)}>
        <Text style={styles.payoutPendingText}>Action needed: respond to payout request</Text>
    </TouchableOpacity>
)}
```

Mount the three sheets:
```tsx
<PayoutInitiateModal
    visible={payoutInitiateVisible}
    onClose={() => setPayoutInitiateVisible(false)}
    onConfirm={async () => {
        const { data, error } = await supabase.rpc('initiate_goal_payout', { p_goal_id: goal!.id });
        if (error || !data?.success) { Alert.alert('Error', data?.message || 'Could not initiate.'); return; }
        invokeAuthedFunction('notify-goal-payout', { body: { event: 'initiated', request_id: data.request_id } }).catch(() => {});
        setPayoutInitiateVisible(false);
        await loadDetail(true);
    }}
    goalName={goal?.name || ''} goalEmoji={goal?.emoji || '🎯'}
    targetAmount={goal?.target_amount || 0} currencyCode={goal?.currency_code || 'GBP'}
/>

<PayoutConsentSheet
    isVisible={payoutConsentVisible}
    onClose={() => setPayoutConsentVisible(false)}
    goalName={goal?.name || ''} goalEmoji={goal?.emoji || '🎯'}
    initiatorName={
        contributors.find((m: any) => m.user_id === detail?.pending_payout_request?.initiator_id)?.display_name || 'A member'
    }
    yourShareSource={(() => {
        const open = myContributions.filter((c) => c.withdrawn_source_amount < c.source_amount);
        return Math.round(open.reduce((s, c) => s + (c.source_amount - c.withdrawn_source_amount), 0) * 100) / 100;
    })()}
    yourShareCurrency={myContributions.find((c) => c.withdrawn_source_amount < c.source_amount)?.source_currency || goal?.currency_code || 'GBP'}
    onAccept={async () => {
        const { data, error } = await supabase.rpc('respond_to_goal_payout', { p_request_id: detail!.pending_payout_request!.id, p_accept: true });
        if (error || !data?.success) { Alert.alert('Error', data?.message || 'Could not respond.'); return; }
        invokeAuthedFunction('notify-goal-payout', { body: {
            event: 'responded',
            request_id: detail!.pending_payout_request!.id,
            responder_id: user!.id,
            response: 'accepted',
            resolution: data.resolution,
            refunds: data.refunds,
        } }).catch(() => {});
        setPayoutConsentVisible(false);
        await loadDetail(true);
    }}
    onDecline={async () => {
        const { data, error } = await supabase.rpc('respond_to_goal_payout', { p_request_id: detail!.pending_payout_request!.id, p_accept: false });
        if (error || !data?.success) { Alert.alert('Error', data?.message || 'Could not respond.'); return; }
        invokeAuthedFunction('notify-goal-payout', { body: {
            event: 'responded', request_id: detail!.pending_payout_request!.id,
            responder_id: user!.id, response: 'declined', resolution: 'declined',
        } }).catch(() => {});
        setPayoutConsentVisible(false);
        await loadDetail(true);
    }}
/>

<PayoutResponseSheet
    isVisible={payoutResponseVisible}
    onClose={() => setPayoutResponseVisible(false)}
    requestId={detail?.pending_payout_request?.id || ''}
    onCancelled={async () => {
        invokeAuthedFunction('notify-goal-payout', { body: { event: 'cancelled', request_id: detail!.pending_payout_request!.id } }).catch(() => {});
        await loadDetail(true);
    }}
/>
```

- [ ] **Step 4: Append styles**

```tsx
payoutBtn: { backgroundColor: '#10b981', paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginHorizontal: 16, marginVertical: 8 },
payoutBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
payoutPendingBtn: { backgroundColor: '#fef3c7', paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginHorizontal: 16, marginVertical: 8 },
payoutPendingText: { color: '#92400e', fontSize: 14, fontWeight: '600' },
```

- [ ] **Step 5: Type-check + manual smoke test**

`npx tsc --noEmit`. Manual: simulate via two real user accounts on two devices/simulators. Account A creates a shared goal, both contribute to 100%, A taps "Initiate group payout", B sees the consent sheet from the dashboard banner, B accepts, verify both wallets receive positive transactions, goal reaches current_amount=0, request status='completed'.

- [ ] **Step 6: Commit**

```bash
git add app/(tabs)/goals/[id].tsx app/(tabs)/index.tsx components/PendingPayoutBanner.tsx
git commit -m "feat(goals): payout flow wiring + dashboard pending banner"
```

---

## Task 16: Deep link `stashai://goal-payout/{request_id}` + member-removal RPC swap

**Files:**
- Modify: `app/_layout.tsx`
- Modify: `app/(tabs)/goals/[id].tsx` (handleRemoveContributor)

- [ ] **Step 1: Deep link**

Read `app/_layout.tsx::handleDeepLink` (cerebrum reference: existing case for `stashai://quick-expense`). Add a new branch:

```tsx
if (url.startsWith('stashai://goal-payout/')) {
    const requestId = url.replace('stashai://goal-payout/', '').split('?')[0];
    if (!requestId) return;
    // Look up goal_id for the request to know where to navigate
    try {
        const { data } = await supabase.from('goal_payout_requests').select('goal_id').eq('id', requestId).maybeSingle();
        if (data?.goal_id) {
            router.push({ pathname: `/goals/${data.goal_id}`, params: { openPayout: requestId } } as any);
        }
    } catch { /* swallow */ }
    return;
}
```

(Place alongside the quick-expense / quick-subscription handlers.)

- [ ] **Step 2: Replace `handleRemoveContributor` body to use the new RPC**

In `app/(tabs)/goals/[id].tsx`, locate `handleRemoveContributor` (line ~241). Replace the inner `supabase.from('goal_contributors').delete()` chain with:

```tsx
const { data, error } = await supabase.rpc('remove_goal_contributor', {
    p_goal_id: goal!.id, p_user_id: contributor.user_id,
});
if (error || !data?.success) {
    Alert.alert('Could not remove member', data?.message || 'Try again.');
    return;
}
// Notify the removed member
invokeAuthedFunction('notify-goal-payout', { body: {
    event: 'member_removed',
    goal_id: goal!.id,
    removed_user_id: contributor.user_id,
    refund_source_amount: data.refund_source_amount || 0,
    refund_source_currency: data.refund_source_currency || goal!.currency_code,
} }).catch(() => {});
emitGoalsChanged({ reason: 'membership_changed', goalId: goal!.id });
await loadDetail(true);
```

- [ ] **Step 3: Type-check + commit**

```bash
npx tsc --noEmit && \
git add app/_layout.tsx app/(tabs)/goals/[id].tsx && \
git commit -m "feat(goals): payout deep link + member-removal RPC swap"
```

---

## Task 17: Run all tests + final QA + OpenWolf bookkeeping

- [ ] **Step 1: Run the full test suite**

```bash
npx jest
```
Expected: all existing tests still pass; new `goalWithdrawals.test.ts` passes.

If anything fails: read the failure, fix, re-run, do not commit until green.

- [ ] **Step 2: Type-check the whole project**

```bash
npx tsc --noEmit
```
Expected: zero errors.

- [ ] **Step 3: Visual QA via OpenWolf designqc**

```bash
openwolf designqc --routes / /goals
```
Read the generated screenshots from `.wolf/designqc-captures/` and visually check:
- New "Withdraw" buttons render cleanly
- Saved entries list is readable
- Pending payout banner styling matches the offline banner aesthetic
- Payout sheets render without overflow

- [ ] **Step 4: Update `.wolf/cerebrum.md`**

Append under `## Key Learnings`:

```markdown
- **Goal withdrawals & payout consent (2026-05-04)** — Tracking-only reversal of goal contributions: `withdraw_personal_goal` and `withdraw_shared_contribution` RPCs FIFO-slice across the caller's `goal_contributions` rows, each slice using its frozen `exchange_rate` so refunds round-trip to the original `source_amount`. `goal_contributions.{withdrawn_amount, withdrawn_source_amount, fully_withdrawn_at}` track per-row state. `goal_payout_requests` enforces one in-flight request per goal via partial unique index `WHERE status='pending'`. `respond_to_goal_payout` is the only RPC that closes a goal out — when every member's response is `'accepted'` it executes the payout in the same transaction (each member's contributions fully drained, `goals.current_amount = 0`, all withdrawals tagged with `payout_request_id`). The `notify-goal-payout` edge function inserts the per-member positive `transactions` rows for completed payouts (service-role write — RPC only handles goal/contribution math, not other members' wallet txns). Idempotency via `notifications_sent JSONB` keyed by event-type. Mixed-currency contributions (single user, multiple `source_currency` values on one goal) abort group payout and free-amount withdraw with `error: 'mixed_source_currencies'` — user must use per-row undo. Personal `addSavings` now goes through `add_personal_goal_savings` RPC so a contribution row is written for every save (otherwise undo wouldn't have a row to consume). `manual_wallet_balance` is NEVER touched by withdrawals (cerebrum 2026-05-03 rule applies — only the positive `transactions` insert reflects the refund into safe-to-spend math).
```

Append under `## Decision Log`:

```markdown
- **Tracking-only reversal vs real bank payout (2026-05-03 design Q1).** Considered Stripe Treasury / ACH for real money movement; rejected because the app never holds funds (it just tracks user-provided savings allocations against their own bank balance). Real payout would need money-transmitter licensing (FCA in UK), KYC, custody — months of work for a feature whose user expectation ("undo my accidental save") is fully satisfied by a tracking reversal that returns the amount to the safe-to-spend calculation via a positive `transactions` row.
```

- [ ] **Step 5: Update `.wolf/anatomy.md`**

The OpenWolf daemon will scan and auto-add new files. If the scan hasn't run, manually add entries for the new components/hook/edge function/migration in their respective sections.

- [ ] **Step 6: Append session line to `.wolf/memory.md`**

```markdown
| HH:MM | Implemented goal withdrawals & shared-goal payout consent end-to-end. 1 migration (3 tables + 7 RPCs), 1 edge function, 6 components, 1 hook, useGoals expansion. FIFO slicing tested. | supabase/migrations/20260504000000_*.sql, supabase/functions/notify-goal-payout/, components/Withdraw*Sheet.tsx, components/Payout*.tsx, hooks/use{Goals,PendingPayouts}.ts, app/(tabs)/goals/[id].tsx, app/(tabs)/index.tsx, app/_layout.tsx | feature complete | ~12000 |
```

- [ ] **Step 7: Final commit**

```bash
git add .wolf/cerebrum.md .wolf/memory.md .wolf/anatomy.md
git commit -m "chore(openwolf): record goal-withdrawals learnings + session log"
```

- [ ] **Step 8: Report status**

Tell the user: "Feature complete. Migration applied, edge function deployed, all tests green, type-check clean. Manual QA recommended: the 3-member 100%-payout flow needs two real accounts on two devices to fully exercise."

---

## Self-Review

Verified against spec sections 1–8:
- **§1 (Data model)**: All schema in Task 1; columns, indexes, RLS match spec exactly.
- **§2 (Personal withdraw)**: Tasks 2, 6, 7, 10, 11. Free-amount + per-row covered.
- **§3 (Shared pre-100% withdraw)**: Tasks 3, 6, 12, 13. FIFO + frozen rate + mixed-currency error path covered.
- **§4 (Group payout)**: Tasks 4, 5, 14, 15. All-or-nothing logic in `respond_to_goal_payout`; member removal in `remove_goal_contributor`.
- **§5 (Notifications)**: Task 9 (edge function) + Task 16 (deep link).
- **§6 (Edge cases)**: All cases addressed in RPC bodies (`for update`, status filters, `request_already_resolved` errors, `pending_payout` block, mixed-currency abort).
- **§7 (File inventory)**: All new + modified files have a task.
- **§8 (Acceptance criteria)**: Covered by unit tests in Task 6, 7 + manual smoke in Tasks 11, 13, 15.

No placeholders remain. Type names consistent (`ContributionLite`, `PendingPayout`, `SlicePreview` defined once and reused). RPC parameter names consistent across SQL and JS call sites (`p_goal_id`, `p_amount`, `p_contribution_id`, `p_source_amount`, `p_request_id`, `p_accept`, `p_user_id`).
