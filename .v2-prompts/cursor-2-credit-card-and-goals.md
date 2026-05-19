# Cursor task 2 — Credit-card manual tracking + Goals withdraw flow

## Repo
`/Users/ammad/Downloads/Projects/STASH_AI-v2` — branch `v2-deploy`. Expo / React Native + Supabase.

## What's broken (user-reported)

### 1. Credit cards can only be tracked by linking a bank
Currently the only way to add a credit card is via TrueLayer bank linking (`app/connected-accounts.tsx::handleConnect` → `lib/banking/trueLayer.ts`). Users without a TrueLayer-supported bank (or who simply don't want to link) are stuck. They want to **track a card manually** — enter balance, limit, APR, due date, minimum payment — and have it show up everywhere a linked card does (dashboard Credit tile, Atlas context, alerts, etc.).

### 2. Goals need a withdraw flow + activity view (single AND shared goals)
- **Personal goals**: `useGoalWithdrawals` already exists at `hooks/useGoalWithdrawals.ts` and `GoalWithdrawModal` is wired in `app/(tabs)/goals/[id].tsx::PersonalGoalDetail` (search for `withdrawFree`). But the entry point (button) may be hidden or hard to find. Verify it shows alongside "Add Cash" prominently.
- **Shared goals**: NO withdraw exists today. The shared variant in `[id].tsx` only has "add contribution" (`add_shared_goal_contribution` RPC). Need a parallel `withdraw_shared_goal_contribution` flow.
- **Activity view**: Both variants should render the contribution + withdrawal history visibly. The shared variant already renders contribution history (~line 686 of `[id].tsx`). Personal variant should also render its own history; check what's in place.

## Files you own (no overlap with sibling agents)
- `app/(tabs)/goals/[id].tsx` — full ownership of goal detail screen edits
- `hooks/useGoalWithdrawals.ts` — extend as needed (already exists)
- `components/GoalWithdrawModal.tsx` — extend / reuse for shared goals
- New file(s) allowed: `app/credit-card/manual/new.tsx` (entry route), `app/credit-card/manual/[id].tsx` (edit route), `components/ManualCreditCardSheet.tsx`, RPC migrations for shared-goal withdraw
- `app/connected-accounts.tsx` — to add a "Track a card manually" CTA alongside the existing "Connect a bank" button
- `components/CreditCardDashboardCard.tsx` — if it gates on linkage, allow manual-tracked cards too
- `supabase/migrations/` — new migration(s) for any schema additions
- `supabase/functions/` — only NEW functions, OR existing functions if they need to handle manual cards (be cautious — confirm with the user before editing `card-insights`, `notify-card-payments`, `notify-card-alerts`)

## Files you must NOT touch
- `hooks/useDashboardData.ts`, `components/DebtSummaryCard.tsx`, `components/DebtBottomSheet.tsx` — debt rework already shipped
- `app/(tabs)/index.tsx` — sibling agents are mid-edit
- `app/(tabs)/spending.tsx` — Cursor 1
- `app/(tabs)/goals/index.tsx` — Cursor 1 (delete handler)
- `app/_layout.tsx` — Cursor 1 (web shim)
- `app/cashflow.tsx`, `supabase/functions/cashflow-summary/` — Codex

## Implementation

### Part A — Manual credit-card tracking

**Schema decision (read this first):**
`bank_accounts` already carries every credit-card column you need: `balance_minor`, `credit_limit_minor`, `available_credit_minor`, `last_statement_balance_minor`, `last_statement_date`, `minimum_payment_minor`, `payment_due_date`, `apr`, `card_network`, `card_name`, `currency`, `is_hidden`. The discriminator is `account_type = 'CREDIT_CARD'`. Cards are joined to `bank_connections` by `connection_id`.

Don't create a new `manual_credit_cards` table. Instead, create a SENTINEL `bank_connections` row per user with `provider = 'manual'` and `status = 'active'`, then attach manual cards to it as normal `bank_accounts` rows. This way every existing downstream consumer (dashboard Credit summary, Atlas context, alerts, card-insights) works WITHOUT modification.

**Migration `supabase/migrations/20260518000001_manual_credit_cards.sql`:**
- Loosen the `bank_connections.provider` check constraint to also allow `'manual'` (look at the existing migration for `bank_connections` to see the current constraint shape — probably a `CHECK (provider IN (...))`).
- Add a helper RPC `ensure_manual_bank_connection(user_id uuid) RETURNS uuid` that returns the existing manual connection_id for the user, creating one if missing. Idempotent. SECURITY DEFINER, `search_path = public`.
- RLS: confirm `bank_accounts` RLS allows users to INSERT/UPDATE/DELETE their own rows (it does for linked accounts — verify it doesn't gate on `connection.provider`).
- Add a column `bank_accounts.is_manual BOOLEAN NOT NULL DEFAULT false`. Backfill TRUE for any row whose connection's provider is `'manual'`. This makes downstream filtering ("don't sync this card with TrueLayer") explicit.

**Client flow:**
- `app/connected-accounts.tsx`: add a second footer button "Track a card manually" → routes to `app/credit-card/manual/new.tsx`.
- `app/credit-card/manual/new.tsx`: form with these fields (mirror the spec from `cerebrum.md`'s "Credit cards live in `bank_accounts`" note):
  - Card name (e.g. "Barclaycard Platinum")
  - Card network (chip select: Visa / Mastercard / Amex / Other)
  - Balance owed (major units, required, > 0)
  - Credit limit (optional)
  - APR (optional, 0–100)
  - Statement balance (optional)
  - Statement date (optional date)
  - Minimum payment (optional)
  - Payment due date (optional date)
  - Currency (default from profile)
- On save: call `ensure_manual_bank_connection` RPC, then `INSERT INTO bank_accounts ({ user_id, connection_id, account_type: 'CREDIT_CARD', is_manual: true, ...minor-unit conversions })`. All `*_minor` columns are minor units (pence/cents) — convert balance from major × 100, round to int.
- Show success toast, route to `/credit-card/[id]` to view the new card.
- `app/credit-card/[id].tsx`: when `is_manual === true`, add an "Edit details" button that opens an edit form (could be the same component as new.tsx, prefilled). Hide the TrueLayer-specific "Sync now" CTA.

**Sanity rules:**
- Manual cards must NEVER be touched by `truelayer-sync` — the new `is_manual` flag is the gate. Search `supabase/functions/truelayer-sync/` (DON'T edit it without confirming with the user) and confirm it filters on `is_manual = false` or only processes connections where `provider != 'manual'`. If it doesn't filter, surface that as a follow-up; don't silently change the cron behaviour.
- `notify-card-payments` and `notify-card-alerts` (cron edge functions) — these scan `bank_accounts` for `account_type = 'CREDIT_CARD'`. Manual cards SHOULD get reminders if the user set `payment_due_date`. Don't filter them out. Confirm both functions don't already filter on `bank_connections.status = 'active'` excluding manual — manual connections have `status = 'active'` so this should work.
- `card-insights` edge function — manual cards have NO transactions (`transactions` table only gets rows from TrueLayer sync). So insights like "top spend category" will be empty. The function should return its `CardInsights` shape with empty arrays and zeros rather than 500ing. Audit and harden if needed (small change in the function — confirm with user before deploying).

### Part B — Goals withdraw + activity

**Personal goals (already mostly wired):**
- Audit `app/(tabs)/goals/[id].tsx::PersonalGoalDetail` (the second component in the file, ~line 940 onwards). The `withdrawFree` from `useGoalWithdrawals` is imported and wired (~line 967). Confirm the "Withdraw" button is visible — if it's hidden behind a long-press, or inside a kebab menu, surface it as a peer to "Add Cash". Both should be prominent buttons under the progress card.
- Render personal goal contribution + withdrawal history. The shared variant has a `historyList` view (~line 699). Build the same for personal goals — read from `goal_savings` and `goal_withdrawals` tables (or whatever `useGoalWithdrawals` exposes — check the hook). One feed, sorted by `created_at desc`, with a sign + label (`+£20 deposited`, `−£15 withdrawn`).

**Shared goals (NEW):**
- Create a `withdraw_shared_goal_contribution` RPC. Mirror the shape of `add_shared_goal_contribution` — search for its definition (`grep -rn "add_shared_goal_contribution" supabase/migrations/`) and base the new RPC on it.
- Rules:
  - Only contributors (members) can withdraw, AND only down to a floor of zero (no negative `current_amount`).
  - Withdraw amount cannot exceed the contributor's OWN net contribution to the goal (so member A can't withdraw member B's money). Compute net = sum(deposits) − sum(withdrawals) for `(goal_id, user_id)`.
  - Insert a row into `goal_contributions` with negative amount (or whatever the existing history table is — match the shape used by `add_shared_goal_contribution`).
  - Update `goals.current_amount` atomically.
  - Return `{ new_total, withdrawn }`.
  - SECURITY DEFINER with `search_path = public`. RLS-friendly.
- Client: in the shared variant, add a "Withdraw" button alongside the contribute button. Use the same `GoalWithdrawModal` component — extend it to take a `mode: 'personal' | 'shared'` prop if the UI needs to differ (e.g. shared shows "You can withdraw up to £X of your own contributions"). Re-use `useGoalWithdrawals` if it already supports shared goals; otherwise add a `withdrawShared(goalId, amount, opts)` method.
- After withdraw: emit `emitGoalsChanged({ reason: 'contribution_changed', goalId })` (already imported elsewhere in the file).
- History list already renders these rows because `goal_contributions` is the source of truth; just confirm negative-amount rows are displayed as `−£X withdrawn` not `+−£X`.

### Edge cases & polish
- Currency: manual cards must respect the user's `profile.currency_code`. Don't hardcode GBP.
- Manual card form — input components: prefer the existing `BottomSheetTextInput` if you put it in a sheet (after Cursor 1 lands the web shim, BSI will work on Web). If you use a regular screen with `<TextInput>`, no shim needed.
- Goal withdraw confirmation: mirror the pattern Cursor 1 is adding to pot withdrawals (a "Reason / are you sure?" step) — `confirmAction` from `lib/webConfirm.ts` (Cursor 1 ships this) is fine for the second-pass yes/no on Web. If `lib/webConfirm.ts` doesn't exist yet, use `Alert.alert` and add a TODO comment.
- The user told me v2 is the launch — don't roll your own UI conventions. Mirror `app/credit-card/[id].tsx` visual language for any new credit-card screen, and the existing `[id].tsx` goal-detail visual language for goal additions.

## Acceptance
- ✅ "Track a card manually" button on `/connected-accounts`. Tap → form → save → manual card appears in dashboard Credit summary (`useDashboardData.creditSummary`).
- ✅ Manual card with a `payment_due_date` set ~3 days out triggers a push notification via the existing `notify-card-payments` cron (verify locally by setting the date and waiting for next cron, OR manually invoke the function — don't deploy a new cron schedule).
- ✅ Personal goal detail: Withdraw button visible next to Add Cash. Withdraw flow → confirmation → updates `current_amount` → history row appears.
- ✅ Shared goal detail: Withdraw button visible. Member A can only withdraw their own contributions, not anyone else's. Withdraw → history shows `−£X withdrawn by [member]`.
- ✅ Atlas context (`hooks/useChatContext.ts`) sees manual cards same as linked cards — confirm by sending Atlas a message about credit card debt after adding a manual card.
- ✅ `npx tsc --noEmit --skipLibCheck` clean.
- ✅ Native (iOS sim) regression: linked cards still work as before.

## Pattern references
- Manual entry flow style: mirror the `DebtBottomSheet` UX for tone (terse fields, sensible defaults, inline validation alerts).
- Shared-goal RPC: look at `supabase/migrations/20260514000000_shared_goal_payouts.sql` and the `add_shared_goal_contribution` RPC definition for the shape and security model.
- Withdraw modal: `components/GoalWithdrawModal.tsx` exists — extend, don't duplicate.

## Commit conventions
Branch off `v2-deploy`. Conventional Commits. Suggested:
- `feat(credit-card): manual entry + tracking`
- `feat(goals): personal withdraw button + history`
- `feat(goals): shared withdraw flow + RPC`
