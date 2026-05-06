# Goal Withdrawals & Shared-Goal Payout Consent — Design

**Status:** Approved (sections 1–2 explicitly; 3–7 implicitly via "yes to all")
**Author:** Claude
**Date:** 2026-05-03
**Related:** `supabase/migrations/20260503000000_goal_multi_currency.sql`, `hooks/useGoals.ts`, `app/(tabs)/goals/[id].tsx`, `supabase/functions/notify-goal-contribution/index.ts`

---

## 0. Problem & Locked Decisions

Users currently can only **add** money to a goal. There is no way to undo an accidental save, withdraw a contribution from a shared goal, or close out a completed shared goal back to members' wallets. This spec adds:

1. Personal-goal withdraw (free-amount + per-contribution undo).
2. Shared-goal pre-100% per-contributor withdraw (each member can take back what they put in).
3. Shared-goal at-100% group payout, initiated by creator, requiring consent from every member (all-or-nothing).

**Decisions locked during brainstorming (verbatim user answers):**

| # | Question | Decision |
|---|----------|----------|
| Q1 | Real bank payout vs. tracking-only? | **A** — tracking-only reversal. App never holds funds; "withdraw" returns the amount to safe-to-spend via a positive `transactions` row + decrements `goals.current_amount`. |
| Q2 | Personal-goal UX | **C** — both free-amount field AND per-contribution undo list. Requires personal-goal contribution log. |
| Q3 | Shared cross-region withdraw rate | **A** — give back exactly the original `source_amount` at the original frozen rate (not today's rate). |
| Q4 | At-100% consent resolution | **A** — all-or-nothing. One decline cancels the whole payout. Decliner identity surfaced to creator. |
| Q5a | Creator's own share at payout | **A** — implicit self-approval (initiating = approving). |
| Q5b | Removed member's share | **A** — silent auto-refund to their wallet on removal. |
| Q5c | Notification surface | **A** — push + dashboard banner + in-screen "Pending Payout" section. |
| Q6a | Partial withdraw of a single contribution | **B** — allow partial. FIFO-slice across the caller's contribution rows oldest-first; each slice uses its own frozen rate. |
| Q6b | How creator triggers payout | **A** — auto-prompt celebratory modal at 100% **and** persistent button on detail screen. |

**Out of scope (explicitly NOT shipped):**
- Real ACH / Stripe Payouts integration.
- Backfill of pre-existing personal-goal saves into `goal_contributions`. Old top-ups (recorded only as `transactions`) are not undoable. Going forward, every save writes a contribution row.
- "Cancel my own pending response" — once a member responds (accept/decline), the response is final until the request resolves.
- Per-member share visibility for non-creators — non-creator members see only their own share in the consent UI, not other members' amounts.
- Withdraw notifications to other shared-goal members for sub-100% withdraws (only the at-100% payout flow notifies others).

---

## 1. Data Model & Migration

**One new migration:** `supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql`

**Migration ordering** — the SQL below is presented logically (contributions → withdrawals → payout requests → responses) but must be **executed** as: contributions ALTER → `goal_payout_requests` CREATE → `goal_withdrawals` CREATE (forward ref to requests) → `goal_payout_responses` CREATE → all RLS / indexes / RPCs. The plan must enforce this ordering inside the single migration file.

### 1.1 — `goal_contributions` becomes the unified per-save log (personal + shared)

Add columns:

```sql
ALTER TABLE goal_contributions
    ADD COLUMN IF NOT EXISTS withdrawn_amount        NUMERIC NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS withdrawn_source_amount NUMERIC NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS fully_withdrawn_at      TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_goal_contributions_goal_contributor_created
    ON goal_contributions (goal_id, contributor_id, created_at);
```

Semantics:
- `withdrawn_amount` is in **goal currency** (matches `amount`).
- `withdrawn_source_amount` is in **`source_currency`** (matches `source_amount`).
- A row is fully withdrawn when `withdrawn_amount >= amount`. `fully_withdrawn_at` is set on the final slice.
- Available for undo: `withdrawn_amount < amount`.
- Backfill is a no-op (defaults zero out correctly for historical rows).

### 1.2 — `goal_withdrawals` (new audit log)

```sql
CREATE TABLE goal_withdrawals (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id            UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    withdrawer_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    contribution_id    UUID NOT NULL REFERENCES goal_contributions(id) ON DELETE CASCADE,
    amount             NUMERIC NOT NULL CHECK (amount > 0),         -- goal currency
    source_amount      NUMERIC NOT NULL CHECK (source_amount > 0),  -- withdrawer's wallet currency
    source_currency    TEXT    NOT NULL,                             -- 3-letter ISO
    exchange_rate      NUMERIC NOT NULL CHECK (exchange_rate > 0),   -- frozen at original contribution time
    payout_request_id  UUID NULL REFERENCES goal_payout_requests(id) ON DELETE SET NULL,
    note               TEXT NULL,                                    -- 'auto-refund (member removed)' etc.
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_goal_withdrawals_goal       ON goal_withdrawals (goal_id, created_at DESC);
CREATE INDEX idx_goal_withdrawals_withdrawer ON goal_withdrawals (withdrawer_id, created_at DESC);

ALTER TABLE goal_withdrawals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "goal_withdrawals_select_self"
    ON goal_withdrawals FOR SELECT
    USING (withdrawer_id = auth.uid());

-- INSERT/UPDATE/DELETE: no policy → only SECURITY DEFINER RPCs can write.
```

### 1.3 — `goal_payout_requests`

```sql
CREATE TABLE goal_payout_requests (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id       UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    initiator_id  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status        TEXT NOT NULL CHECK (status IN ('pending','cancelled','declined','completed')),
    declined_by   UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at   TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_goal_payout_requests_one_pending_per_goal
    ON goal_payout_requests (goal_id) WHERE status = 'pending';

ALTER TABLE goal_payout_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "goal_payout_requests_select_member"
    ON goal_payout_requests FOR SELECT
    USING (
        EXISTS (SELECT 1 FROM goals g WHERE g.id = goal_id AND g.user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM goal_contributors gc WHERE gc.goal_id = goal_payout_requests.goal_id AND gc.user_id = auth.uid())
    );
```

### 1.4 — `goal_payout_responses`

```sql
CREATE TABLE goal_payout_responses (
    request_id    UUID NOT NULL REFERENCES goal_payout_requests(id) ON DELETE CASCADE,
    user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    response      TEXT NULL CHECK (response IN ('accepted','declined') OR response IS NULL),
    responded_at  TIMESTAMPTZ NULL,
    PRIMARY KEY (request_id, user_id)
);

ALTER TABLE goal_payout_responses ENABLE ROW LEVEL SECURITY;

-- Any member can see all responses for a request they're part of (so the
-- creator can see who declined and members can see overall progress).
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

---

## 2. Personal-Goal Withdraw Flow

### 2.1 — Backwards-compat: `addSavings` writes a contribution row

`hooks/useGoals.ts::addSavings` currently does three writes (`goals.current_amount` UPDATE, `transactions` INSERT, optional notification). Add a third write to `goal_contributions` so future personal saves are undoable.

**Move the writes into a new RPC `add_personal_goal_savings(p_goal_id, p_amount)` (SECURITY DEFINER):**
- Validates caller owns the goal AND `is_shared = false`.
- Updates `goals.current_amount`.
- Inserts a `goal_contributions` row: `contributor_id = caller`, `amount = p_amount`, `source_amount = p_amount`, `source_currency = goal.currency_code`, `exchange_rate = 1`.
- Returns `{ success, new_total, contribution_id }`.

The `transactions` INSERT and notification stay client-side in `addSavings` (atomicity at the goal layer is what matters; the wallet txn is recoverable from the contribution row if it fails).

### 2.2 — `withdraw_personal_goal(p_goal_id, p_amount, p_contribution_id NULL)` RPC

Two modes:

**Free-amount mode (`p_contribution_id IS NULL`):**
1. Validate `p_amount > 0` AND `p_amount <= goals.current_amount` AND caller owns the goal.
2. Loop over caller's `goal_contributions` rows (ordered `created_at ASC`) where `withdrawn_amount < amount`:
   - `available := amount - withdrawn_amount`
   - `take := LEAST(available, p_amount - already_taken)`
   - Update the contribution: `withdrawn_amount += take`, set `fully_withdrawn_at = now()` if reaches `amount`.
   - Insert `goal_withdrawals` row: `amount = take`, `source_amount = take * 1` (rate=1 for personal), `source_currency = goal.currency_code`, `exchange_rate = 1`, `contribution_id = <row>`.
   - Stop when `already_taken == p_amount`.
3. `goals.current_amount -= p_amount`.
4. Return `{ success, new_total, refunded_amount: p_amount, refunded_source_currency: goal.currency_code }`.

**Specific-row mode (`p_contribution_id IS NOT NULL`):**
1. Load the contribution row, validate it belongs to caller and goal.
2. `remaining := amount - withdrawn_amount`. Refund `remaining` (one slice).
3. Insert `goal_withdrawals` row, set `fully_withdrawn_at`, decrement `goals.current_amount` by `remaining`.
4. Return same shape.

**Client follow-up:** insert a positive `transactions` row in the user's wallet currency. Category `Goal`, merchant `Refunded from {goal.name}`. Mirrors how `addSavings` handles the wallet txn.

### 2.3 — UI: `app/(tabs)/goals/[id].tsx` (personal-goal branch)

- **Header buttons row** — current "Add Savings" stays; add "Withdraw" button (icon `arrow.down.to.line`, secondary style) next to it. Disabled when `current_amount === 0`.
- **New "Saved entries" list** — render below progress card when contributions exist. Each row: amount, date, trailing "Undo" pressable. Fully-withdrawn rows hidden behind a `"Show withdrawn"` collapsed disclosure.
- **New `components/WithdrawGoalBottomSheet.tsx`** — mirrors `AddSavingsBottomSheet.tsx`. Single amount input with Max button. Submit calls free-amount RPC mode. Mounts `<KeyboardDoneBar/>` as a sibling per the 2026-05-03 cerebrum rule.
- **Per-row undo** — `Alert.alert` confirm ("Refund {currency.symbol}{amount} to your spending balance?") → calls specific-row RPC mode.

### 2.4 — UI: list cards & dashboard

- **`components/GoalCard.tsx` / `components/GoalProgressCard.tsx` / `app/(tabs)/goals/index.tsx`** — no changes. Withdraw is detail-screen-only to reduce accidental tap risk.

---

## 3. Shared-Goal Pre-100% Per-Member Withdraw

### 3.1 — `withdraw_shared_contribution(p_goal_id, p_source_amount, p_contribution_id NULL)` RPC

Caller can withdraw up to the sum of their own contributions to a shared goal. Cross-region: the input is in `source_currency` (the contributor's currency at the time of contribution), not goal currency, so refunds round-trip exactly to what the user typed.

**Free-amount mode (`p_contribution_id IS NULL`):**
1. Validate caller is the goal creator OR a member in `goal_contributors`.
2. Compute `total_available_source := SUM((amount - withdrawn_amount) / exchange_rate)` for caller's contributions on this goal. (Note: each contribution's source-currency remainder = `(amount - withdrawn_amount) / exchange_rate` because frozen rate is `source → goal`.)
3. Validate `p_source_amount > 0` AND `<= total_available_source`. **Caveat:** if the caller has multiple contributions in *different* source currencies (rare — same user, same wallet — usually all one currency), the operation is rejected with `error: 'mixed_source_currencies'` and the user must use specific-row mode. We log this case to telemetry; expected frequency is near-zero.
4. FIFO-slice across caller's contribution rows oldest-first:
   - `available_source := (amount - withdrawn_amount) / exchange_rate`
   - `take_source := LEAST(available_source, p_source_amount - already_taken_source)`
   - `take_goal := take_source * exchange_rate` (using THIS row's frozen rate)
   - Update contribution row: `withdrawn_amount += take_goal`, `withdrawn_source_amount += take_source`.
   - Insert `goal_withdrawals` row with this slice's frozen rate.
5. `goals.current_amount -= SUM(take_goal)`.
6. Return `{ success, refunded_source_amount: p_source_amount, refunded_source_currency, new_total }`.

**Specific-row mode:** load row, refund `(amount - withdrawn_amount) / exchange_rate` source units, decrement goal by `(amount - withdrawn_amount)` goal units. One slice.

### 3.2 — UI: `app/(tabs)/goals/[id].tsx` (shared-goal branch)

The contribution history list already exists. Augment it:
- **Per-row "Undo" button** — visible only on rows where `contributor_id === viewer_id` AND `withdrawn_amount < amount` AND no pending payout request. Disabled with tooltip "Locked while group payout is pending" otherwise.
- **"Withdraw" button on header** — visible when caller has any non-fully-withdrawn contribution to this goal AND no pending payout request.
- **New `components/WithdrawSharedContributionBottomSheet.tsx`** — single source-currency amount input (defaulted to `source_currency` of caller's most recent contribution; toggleable if caller has contributions in multiple source currencies). Max button = total available source. Validates against the mixed-currency case before submit (client-side check, RPC is the authoritative gate).
- **History row "Withdrawn" pill** — show "Refunded $50 on May 3" pill on contribution rows where `withdrawn_amount > 0`. Full-withdrawn rows: pill says "Fully refunded". Partial: "Partially refunded ($30 of $50)".

### 3.3 — Wallet-txn client follow-up

Same pattern as personal: client inserts a positive `transactions` row in viewer wallet currency after RPC success. If `viewer_currency !== refunded_source_currency`, convert via `lib/exchangeRates.ts::convertAmount`. Merchant: `Refunded from {goal.name}`, category `Goal`.

---

## 4. Shared-Goal At-100% Group Payout (All-or-Nothing)

### 4.1 — `initiate_goal_payout(p_goal_id)` RPC

1. Caller must be goal creator. Goal must have `current_amount >= target_amount` AND `is_shared = true`.
2. Reject if any pending request exists for this goal (partial unique index enforces).
3. Insert `goal_payout_requests` row: status `'pending'`, `initiator_id = caller`.
4. For each member (creator + every `goal_contributors` row), insert a `goal_payout_responses` row.
5. Pre-set creator's response: `response = 'accepted'`, `responded_at = now()` (Q5a-A — implicit self-approval).
6. Return `{ success, request_id, member_count }`.

### 4.2 — `respond_to_goal_payout(p_request_id, p_accept BOOLEAN)` RPC

1. Validate caller has a row in `goal_payout_responses` for this request AND `response IS NULL`.
2. UPDATE the response row: `response = 'accepted' | 'declined'`, `responded_at = now()`.
3. **If declined:** UPDATE request `status = 'declined'`, `resolved_at = now()`, `declined_by = caller`. Return `{ success, resolution: 'declined' }`.
4. **If accepted:** check if every response row now has `response = 'accepted'`. If yes, **execute the payout in the same transaction**:
   - For each member (including creator):
     - Compute their available source amount = `SUM((amount - withdrawn_amount) / exchange_rate)` over their contributions on this goal.
     - If any member has mixed source currencies, abort with `error: 'mixed_source_currencies'` and log — same caveat as §3.1.
     - For each contribution row (oldest-first), insert `goal_withdrawals` for the full remaining slice with `payout_request_id = p_request_id`, `note = 'group payout'`. Update contribution `withdrawn_amount = amount`, `fully_withdrawn_at = now()`.
   - Set `goals.current_amount = 0`.
   - UPDATE request `status = 'completed'`, `resolved_at = now()`.
   - Return `{ success, resolution: 'completed', refunds: [{ user_id, source_amount, source_currency }, …] }` so the notify edge function can fan out per-user push messages.
5. Return `{ success, resolution: 'pending', remaining_responders: N }` if not yet complete.

**Wallet-txn follow-up for completed payouts** is handled by the `notify-goal-payout` edge function (or a separate `apply-goal-payout-wallet-txns` invocation) — clients don't write transactions for *other* members. The function uses the service role to insert positive `transactions` rows for every refunded member at the rate they originally locked in (converted to viewer wallet currency at refund time via exchange rate fetched server-side; for same-currency wallets this is just `source_amount`).

### 4.3 — `cancel_goal_payout(p_request_id)` RPC

Creator can cancel their own pending request. UPDATE status to `'cancelled'`, `resolved_at = now()`. Triggers a "request cancelled" push to all responders.

### 4.4 — Member-removal silent auto-refund (Q5b-A)

When the creator calls the existing remove-contributor flow (`app/(tabs)/goals/[id].tsx:241`), wrap the existing `DELETE FROM goal_contributors` in a new RPC `remove_goal_contributor(p_goal_id, p_user_id)`:
1. Caller must be goal creator.
2. **If a pending payout request exists**, abort with `error: 'pending_payout'` — creator must cancel the payout first. (Otherwise the payout's response set would be stale.)
3. **Refund the removed member's full available source amount** by FIFO-slicing all their contributions to zero. Insert `goal_withdrawals` rows with `note = 'auto-refund (member removed)'`, `payout_request_id = NULL`.
4. Decrement `goals.current_amount` accordingly.
5. **Server-inserted `transactions` row** for the removed member (service-role write, since they're losing access at the same time): positive amount in their wallet currency, category `Goal`, merchant `Refunded from {goal.name}`.
6. DELETE from `goal_contributors`.
7. Push notification to the removed member: "You were removed from {goal.name}. Your contribution of {source_amount} was returned to your spending balance."

### 4.5 — UI: creator-side initiation

- **Auto-prompt at 100% (Q6b-A)** — extend existing `goalJustReached` branch in `app/(tabs)/goals/[id].tsx::handleAddContribution`: if shared, show celebratory `PayoutInitiateModal.tsx` with "Initiate group payout" CTA + "Maybe later". Only the creator sees this (other members get the standard goal-reached UX).
- **Persistent button** — when `current_amount >= target_amount`, `is_shared`, caller is creator, no pending request: render an "Initiate payout" pinned button on the goal detail screen header.
- **Creator's view of pending request** — replace the initiate button with a "Pending payout — N of M responded" card. Tap → opens `PayoutResponseSheet.tsx` showing the response list (with each member's name + status + decline timestamp if applicable). "Cancel request" button at the bottom.

### 4.6 — UI: member-side consent

- **Consent prompt** — `PayoutConsentSheet.tsx`, presented from three entry points (push tap, dashboard banner tap, in-screen pending card tap). Shows: goal name, amount being returned to *this* member (in their wallet currency, computed from their source contributions), "Approve" + "Decline" buttons. Approve → `respond_to_goal_payout(id, true)`. Decline → confirmation alert, then `respond_to_goal_payout(id, false)`.
- **Dashboard banner** — `components/PendingPayoutBanner.tsx`, mounted in `app/(tabs)/index.tsx` near the existing offline banner. Polls `goal_payout_responses` for rows where `user_id = viewer AND response IS NULL`. Tappable, opens the consent sheet.
- **In-screen pending card** — on the shared-goal detail screen, when caller has an unresponded row, show a pinned "Action needed: respond to payout request" card above the contribution history.

---

## 5. Notifications

### 5.1 — New edge function `notify-goal-payout`

Modeled directly on `supabase/functions/notify-goal-contribution/index.ts` (claim-stamp idempotency, push token lookup, Expo push API).

Three event modes via `event` field in payload:
- `'initiated'` — payload `{ event, request_id }`. Sends push to every member except the creator: title `"💰 {goal.name} hit 100%!"`, body `"{creator.display_name} wants to return your share of {source_amount} {source_currency}. Tap to respond."`, deep link `stashai://goal-payout/{request_id}`.
- `'responded'` — payload `{ event, request_id, responder_id, response }`. Sends push to creator: title `"{responder.display_name} {accepted|declined}"`, body if declined: `"The payout was cancelled. Tap to view."`, body if accepted: `"{N} of {M} responded so far."`. **If response triggered completion**, also sends per-member success pushes (title `"💸 Your share of {goal.name} was refunded"`, body `"{source_amount} {source_currency} added to your spending balance."`).
- `'cancelled'` — payload `{ event, request_id }`. Sends push to every responder (excluding creator): title `"Payout request cancelled"`, body `"{creator.display_name} cancelled the payout for {goal.name}."`
- `'member_removed'` — payload `{ event, goal_id, removed_user_id, refund_source_amount, refund_source_currency }`. Single push to removed member.

Client invokes via `lib/functionAuth.ts::invokeAuthedFunction('notify-goal-payout', { body: {...} })` — fire-and-forget after each RPC success. Edge function uses claim-stamp pattern to avoid duplicate fan-outs on retries.

### 5.2 — Deep link handling

Add to `app/_layout.tsx::handleDeepLink`: `stashai://goal-payout/{request_id}` → push the goal detail screen with a `?openPayout={request_id}` query param. Goal detail mounts `PayoutConsentSheet` when the param is present and the viewer has a pending response row.

### 5.3 — Notification permission

Already granted via `lib/notificationService.ts::requestNotificationPermissions`. No new permission flow needed.

---

## 6. Edge Cases & Error Handling

| Case | Behavior |
|------|----------|
| Caller withdraws an amount that exceeds available | RPC returns `error: 'insufficient_balance'` with current available. Client shows alert. |
| Caller has zero non-withdrawn contributions to a shared goal | Withdraw button hidden. Specific-row undo button hidden on fully-withdrawn rows. |
| Two members race to respond at the same time | Postgres row-level locking via `SELECT … FOR UPDATE` on the request row inside `respond_to_goal_payout`. The losing transaction retries against the new state and may find the request already completed/declined — returns `error: 'request_already_resolved'`. |
| Creator cancels payout while a member is mid-tap | UPDATE in `respond_to_goal_payout` filters on `status = 'pending'`; cancelled request returns `error: 'request_already_resolved'`. UI refreshes and dismisses the sheet. |
| Goal deleted while pending payout exists | `ON DELETE CASCADE` removes the request and responses. Members get a "Goal deleted" push (caught client-side from a realtime channel; out of scope to implement). |
| Member's source-currency rows are mixed (rare) | RPC returns `error: 'mixed_source_currencies'`. UI prompts user to undo specific rows instead. Telemetry-logged. |
| Member is offline when consent push arrives | Standard push delivery — Expo will retry per its own logic. Banner + in-screen card cover the gap when they next open the app. |
| Network error during withdraw | Same offline-queue pattern as `TransactionBottomSheet` (cerebrum 2026-04-23 BUILD-26 rule about `isOnline` not being trustworthy). RPC failure → don't insert the wallet txn either; show retry alert. |
| Withdrawer's `manual_wallet_balance` | NOT touched (cerebrum 2026-05-03 rule re. backdated/refund txns). Only the `transactions` row is inserted. Safe-to-spend math reflects the refund via the existing transactions pipeline. |
| Withdraw triggers goal back below 100% mid-payout | Impossible — payout RPC takes a row lock on the goal AND withdraws are blocked when a pending request exists (UI gates + RPC checks pending_request_for_goal()). |
| Caller is no longer authenticated | All RPCs `SECURITY DEFINER` use `auth.uid()`; null caller → returns `error: 'not_authenticated'`. |
| Idempotency on edge-function retry | `notify-goal-payout` uses a `notifications_sent JSONB NOT NULL DEFAULT '{}'::jsonb` column on `goal_payout_requests`. The function claims an event by atomically updating with `WHERE NOT notifications_sent ? p_event_key` and `notifications_sent = notifications_sent \|\| jsonb_build_object(p_event_key, now())`. Event keys are `'initiated'`, `'cancelled'`, `'completed'`, and `'response:<responder_id>'` for the per-response pings. The `member_removed` event is idempotency-keyed differently — use a `removed_member_notified_at` column on `goal_contributors` set in the same transaction as the row delete (or a `notifications_log` row keyed on `(goal_id, removed_user_id)`). Plan picks one. |
| Old client (pre-migration) tries to call `addSavings` directly | The old SQL path (UPDATE goals + INSERT transactions, no contribution row) keeps working — it just produces an un-undoable save. We swap `useGoals.ts::addSavings` to call the new RPC at the same time as the migration ships, so this only affects users on stale builds. Acceptable degradation. |

---

## 7. File-Level Change Inventory

### New files
- `supabase/migrations/20260504000000_goal_withdrawals_and_payouts.sql`
- `supabase/functions/notify-goal-payout/index.ts`
- `components/WithdrawGoalBottomSheet.tsx`
- `components/WithdrawSharedContributionBottomSheet.tsx`
- `components/PayoutInitiateModal.tsx`
- `components/PayoutConsentSheet.tsx`
- `components/PayoutResponseSheet.tsx`
- `components/PendingPayoutBanner.tsx`
- `hooks/usePendingPayouts.ts` — fetches pending response rows for the dashboard banner + realtime subscription
- `__tests__/goalWithdrawals.test.ts` — unit tests for FIFO slicing + currency round-tripping

### Modified files
- `hooks/useGoals.ts` — `addSavings` calls new RPC; expose `withdrawSavings(goalId, amount)` and `undoContribution(contributionId)`.
- `app/(tabs)/goals/[id].tsx` — withdraw header button (personal + shared), per-row undo, payout initiation/consent integration, deep-link handling for `openPayout` param.
- `app/(tabs)/index.tsx` — mount `PendingPayoutBanner`.
- `app/_layout.tsx` — `stashai://goal-payout/{request_id}` deep link.
- `components/GoalProgressCard.tsx` / `components/GoalCard.tsx` — no functional change; just verify tests still pass.

### OpenWolf bookkeeping
- `.wolf/anatomy.md` — add new files.
- `.wolf/cerebrum.md` — Key Learning entry on the unified `goal_contributions` log + FIFO-with-frozen-rate withdraw semantics.
- `.wolf/memory.md` — append session lines.

---

## 8. Acceptance Criteria

A reasonable QA pass should verify:

1. Personal goal: `addSavings` followed by free-amount withdraw equal to the same amount returns the goal to zero, leaves a contribution row with `withdrawn_amount = amount` and `fully_withdrawn_at` set, and inserts one positive `transactions` row.
2. Personal goal: undo-specific-row leaves earlier contributions intact.
3. Shared goal cross-region: a $50 contribution at rate 1.27 (becomes £39.37) followed by an undo returns exactly $50 to the contributor's wallet, decrements the goal by exactly £39.37, and leaves zero drift.
4. Shared goal partial: $50 contribution → withdraw $30 leaves the contribution row with `withdrawn_source_amount = 30`, `withdrawn_amount = 30 * 1.27 = 38.10`. A subsequent $20 withdraw closes the row out (within rounding tolerance).
5. Shared goal payout: 3-member goal at 100%, creator initiates, 2 members accept, 1 declines → request status `'declined'`, `declined_by` set, no withdrawals created, all contributions intact.
6. Shared goal payout: 3-member goal at 100%, all 3 accept → request status `'completed'`, `goals.current_amount = 0`, every contribution fully withdrawn, three positive `transactions` rows inserted (one per member).
7. Member removal: removed member's full source contribution returns to their wallet via a server-inserted txn; receives push notification; goal current_amount decremented exactly.
8. Cannot initiate two pending payouts on the same goal (partial unique index enforces).
9. Cannot withdraw or initiate during a pending payout (UI gates + RPC checks).
10. Push notifications fire exactly once per event (claim-stamp idempotency holds).
