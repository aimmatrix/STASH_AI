# Codex task — Debt card pivot + cashflow column fix + log-expense card picker

## Repo
`/Users/ammad/Downloads/Projects/STASH_AI-v2` — branch `v2-deploy`. Expo / React Native app with Supabase edge functions in Deno. The Supabase project is `inilmwnucqhxdnznlidt`.

## What's broken (user-reported)

1. **(#6) Cashflow prediction error**: `cashflow-summary: Failed to fetch profile: column profiles.income_estimate does not exist`. The function SELECTs `income_estimate` but that column was never migrated. Result: every Pro user opening Cashflow gets a hard 500.
2. **(#5) Debt popup card has no avalanche/snowball selector** — when the user opens the "Add debt" bottom sheet (DebtBottomSheet) there's no toggle for the payoff strategy. There IS a per-debt toggle on the dashboard `DebtSummaryCard` (set after the debt exists), but on creation the user can't pick — and the new `pots.strategy` column is NOT NULL for `goal_type='debt_payoff'`, so create silently fails. Add the chip-row to the create sheet.
3. **(#7) Debt card "just has issues" — review, pivot, and fix**. The user says there are buttons that don't do anything. Walk every interactive element on `DebtSummaryCard` and `DebtBottomSheet` and either wire each one to a real action or delete it. Document what you removed in the PR description.
4. **(#3) Log expense — no card picker**. When logging an expense in `TransactionBottomSheet`, the user can't select which card (Amex / Halifax / etc.) they used. Add an account/card picker that defaults to the wallet, lists all `bank_accounts` rows the user has (manual + connected), and persists the selection on the transaction. After save, the selected account's `balance_minor` decreases by the expense amount (or use the existing reconciliation flow if one exists — grep `balance_minor` first).

## Files you own (no one else is touching these)
- `supabase/functions/cashflow-summary/index.ts` — full ownership
- `components/DebtBottomSheet.tsx` — full ownership
- `components/DebtSummaryCard.tsx` — full ownership
- `components/TransactionBottomSheet.tsx` — full ownership (#3 card picker)
- A new migration for adding an `account_id` column to `transactions` if it doesn't already exist — check first with `\d transactions` via mcp__supabase__execute_sql before writing.
- New tests in `__tests__/` for any logic helpers you extract.

## Files you must NOT touch
- `components/ManualCreditCardForm.tsx` (just landed)
- `lib/web/bottomSheetShim.ts` (just landed)
- `hooks/useDashboardData.ts` — Cursor is mid-edit
- `hooks/useBankConnections.ts` — Cursor is mid-edit
- `app/(tabs)/index.tsx::DebtSummaryCard import line` — leave alone; you can edit the component itself
- Anything under `app/(tabs)/goals/` — Cursor #8
- `lib/sharedGoalWithdraw.ts`, `hooks/useGoalWithdrawals.ts`, `components/GoalWithdrawModal.tsx`, `components/WithdrawConfirmSheet.tsx` — Cursor #8

## Required behaviour

### 1. Cashflow column fix (#6)
- In `supabase/functions/cashflow-summary/index.ts` the SELECT at ~line 559 reads `'id, pay_day, next_payday, working_days_only, pay_frequency, monthly_income, stretch_horizon_days, income_estimate, currency_code'`. The column `income_estimate` does NOT exist on `profiles` (verified via `information_schema.columns` against project `inilmwnucqhxdnznlidt`).
- Drop `income_estimate` from the SELECT and from the `ProfileRow` type at ~line 44. The fallback at ~line 600 (`profile.monthly_income != null ? profile.monthly_income : profile.income_estimate`) should become just `profile.monthly_income ?? 0`.
- Deploy the function: `npx supabase functions deploy cashflow-summary --project-ref inilmwnucqhxdnznlidt --no-verify-jwt` (jwt is verified inside the fn; the flag avoids the gateway-level check that older versions of the CLI insist on).
- Acceptance: a Pro user with `monthly_income=null` opens `/cashflow` and the function returns 200 with zeros, not a 500 with the column-not-found error.

### 2. Avalanche/snowball selector on Debt create (#5)
- The migration `pots_debt_strategy` is already applied — `pots.strategy` exists with a CHECK constraint and is NOT NULL for `goal_type='debt_payoff'`. The current insert in `DebtBottomSheet` (verify the function name — look for the `.insert(...)` call in the file) needs to include `strategy: 'avalanche' | 'snowball'`.
- Add a chip row above the Save CTA, default `avalanche`. Pattern: mirror the `NETWORKS` chip row in `components/ManualCreditCardForm.tsx` for visual consistency (emerald active chip with a Check icon).
- Copy: "Payoff strategy" label. Two chips: "Avalanche — Highest APR first" and "Snowball — Smallest balance first". The active chip uses `#10B981` background, white text.
- After successful insert, refetch the dashboard (the existing onSave callback should do that — verify).

### 3. Debt card audit (#7)
- Open both `DebtSummaryCard.tsx` and `DebtBottomSheet.tsx`. For every `<Pressable>` / `<TouchableOpacity>` / button:
  - Confirm the `onPress` actually does something the user can see (navigates, opens a sheet, updates a row, etc.).
  - If a button's only effect is a console.log, an unused state setter, or a TODO comment — **delete the button**.
  - If a button's intent is real but the wiring is broken (e.g. it sets `selectedDebtId` but no sheet ever opens), wire it through end-to-end OR delete it. Don't leave half-wired UI.
- The "Pay Min" pill should: (a) prompt for the minimum payment amount (already on `pots.target_amount` or in card balance), (b) deduct from `wallet_balance` via the existing `record_pot_deposit` RPC pattern, (c) increment the debt pot's `current_amount`, (d) close the card. If any of those steps don't have a code path, document it in the commit message and either implement or remove "Pay Min" entirely.
- The strategy toggle (avalanche / snowball) on the existing card should still PATCH `pots.strategy` for that row — leave that alone if it works, fix it if it doesn't.

### 4. Card picker in Add Expense (#3)
- Above the amount input in `TransactionBottomSheet`, add a horizontal scroll of account chips:
  - First chip: "Wallet" (current behaviour — no `account_id` on the transaction).
  - Then one chip per row in `bank_accounts` for the user, ordered by `is_manual ASC, account_name ASC`. Show `card_name ?? account_name` with the network label (e.g. "Halifax Reward · debit", "Barclaycard · credit"). Active chip uses emerald like elsewhere.
- Selected chip's `id` is stored on the transaction. CHECK whether `transactions.account_id` already exists:
  ```
  SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='transactions' AND column_name IN ('account_id','bank_account_id');
  ```
  via the supabase MCP. If neither exists, add a migration:
  ```sql
  ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS bank_account_id UUID
      REFERENCES bank_accounts(id) ON DELETE SET NULL;
  CREATE INDEX IF NOT EXISTS idx_transactions_bank_account_id
    ON transactions(bank_account_id)
    WHERE bank_account_id IS NOT NULL;
  ```
  Use the existing v1 column name if one already exists — don't introduce a duplicate.
- On save, if the user picked an account chip, also decrement that account's `balance_minor` by the transaction amount (debit) — wrap in a transaction or do it as an RPC. There's no existing RPC for this; the cleanest path is a tiny RPC `apply_transaction_to_account(p_account_id UUID, p_amount_minor BIGINT)` that locks the row `FOR UPDATE`, subtracts, and updates `last_balance_at`. Add the migration alongside.
- If the user picks "Wallet" (no account), keep the existing wallet-balance decrement path untouched.
- Note: Cursor is adding multi-bank manual accounts in this same window. Your picker MUST work for both manual (`is_manual=true`) and connected accounts. Filter by `is_hidden=false` so deleted/hidden cards don't appear.

## Pattern references
- Chip rows: `components/ManualCreditCardForm.tsx` `NETWORKS.map(...)` block.
- Edge function deploy: `git log --oneline -- supabase/functions/cashflow-summary/index.ts` to see the prior style of deploy commits.
- Account fetch: `hooks/useDashboardData.ts` already SELECTs from `bank_accounts` with the right filters. Reuse the query.

## Acceptance
- ✅ `/cashflow` returns 200 for a Pro user with no `monthly_income` set; no 500, no column-not-found.
- ✅ Adding a debt from `DebtBottomSheet` succeeds (no CHECK constraint violation) and the strategy chip selection persists to `pots.strategy`.
- ✅ Every button on the Debt UI does something visible. No dead buttons left.
- ✅ Logging an expense with the "Barclaycard" chip selected: the transaction stores the account id; the card's `balance_minor` decreases by the expense amount; the dashboard credit-card row reflects the new balance after refresh.
- ✅ Logging an expense with "Wallet" selected behaves exactly as it did before this change.
- ✅ `npx tsc --noEmit --skipLibCheck` clean.
- ✅ Existing jest tests still pass: `npx jest`.

## Commit conventions
Branch off `v2-deploy`. Conventional Commits. Examples:
- `fix(cashflow): drop dead income_estimate column from profile select`
- `feat(debt): strategy picker on create + audit dead buttons`
- `feat(expense): account chip picker reflects spend per card`

Commit each issue separately. PR back to `v2-deploy` with acceptance bullets ticked.
