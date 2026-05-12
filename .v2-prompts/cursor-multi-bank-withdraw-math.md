# Cursor task — Multi-bank manual tracking + per-account safe-to-spend + withdrawal math gate

## Repo
`/Users/ammad/Downloads/Projects/STASH_AI-v2` — branch `v2-deploy`. Expo / React Native app with Supabase edge functions in Deno. Supabase project ref: `inilmwnucqhxdnznlidt`.

## What's broken / missing (user-reported)

1. **(#2) Multi-bank manual tracking** is Pro-only and only partly built today. Manual *credit cards* land (just shipped — see `ManualCreditCardForm.tsx`), but manual *bank accounts* (Halifax current, Barclays savings, etc.) don't have an entry path. The user wants to:
   - Add a manual bank/account (Pro only): pick the bank (Halifax, Barclays, Monzo, Lloyds, NatWest, Santander, HSBC, RBS, Nationwide, Starling, Other), name the account ("Halifax Joint", "Barclays Savings"), set the currency and starting balance.
   - See **daily safe-to-spend** broken out per account. The dashboard's current safe-to-spend is wallet-only — extend it to show one row per account when the user swipes the dashboard card.
   - When the user logs spending against an account (Codex is adding the picker), that account's balance decreases AND the **total balance** displayed on the dashboard reflects the new sum, AND each account's safe-to-spend recalculates.

2. **(#4) Debit card missing from Recent Activity**. During testing, no debit-card row appeared on the dashboard "Recent Activity" feed. Likely cause: the dashboard fetch filters by `account_type='CREDIT_CARD'` only or by transaction type that excludes debit-card outflows. Pull the live feed query in `hooks/useDashboardData.ts` and verify it surfaces transactions tied to non-credit `bank_accounts` too. Fix.

3. **(#8) Withdrawal math gate**
   - **Pots withdrawals**: the simple-math question (e.g. "What is 3 + 5?") is not shown before confirming a withdrawal. The `WithdrawConfirmSheet.tsx` exists and the reason step exists, but the math step is absent.
   - **Goals withdrawals**: there's no withdrawal flow at all on goal detail (personal or shared). The `GoalWithdrawModal.tsx` + `useGoalWithdrawals.ts` + `lib/sharedGoalWithdraw.ts` exist but aren't reachable. Add a "Withdraw" CTA to `app/(tabs)/goals/[id].tsx` (personal & shared), open the modal, and gate it with the same simple-math step you add to pots.

## Files you own (no one else is touching these)
- `hooks/useDashboardData.ts` — full ownership (#4 + #2 per-account safe-to-spend)
- `hooks/useBankConnections.ts` — full ownership
- `app/(tabs)/index.tsx` — **ONLY**: the safe-to-spend tile and its swipe-paginated state, the Recent Activity section. DO NOT touch the Cashflow tile (Codex), DO NOT touch DebtSummaryCard import/usage (Codex), DO NOT touch the credit-card tile.
- `app/(tabs)/goals/[id].tsx` — full ownership for the Withdraw CTA
- `components/WithdrawConfirmSheet.tsx` — full ownership (add math step)
- `components/GoalWithdrawModal.tsx` — full ownership (add math step)
- `lib/withdrawalReasons.ts` — full ownership (export a `MathChallenge` helper)
- New file `components/ManualBankAccountForm.tsx` (mirrors `ManualCreditCardForm` shape)
- New screen `app/connected-accounts/manual-bank/new.tsx` (or similar — see route convention in `app/credit-card/manual/`)
- New file `lib/manualBankAccounts.ts` (mirrors `lib/manualCreditCards.ts`)
- New migration `supabase/migrations/20260519000000_manual_bank_accounts.sql` if needed (most likely just relaxes the `bank_accounts` insert path — the table already supports it, see below)

## Files you must NOT touch
- `components/ManualCreditCardForm.tsx` (just landed)
- `lib/web/bottomSheetShim.ts` (just landed)
- `components/DebtSummaryCard.tsx`, `components/DebtBottomSheet.tsx` (Codex)
- `components/TransactionBottomSheet.tsx` (Codex — adding card picker)
- `supabase/functions/cashflow-summary/index.ts` (Codex)
- `lib/manualCreditCards.ts` (don't extend — copy the shape into the new file)
- Anything under `app/credit-card/` (already shipped)

## Required behaviour

### 1. Manual bank accounts (#2)
- The `bank_accounts` table already supports non-credit accounts (`account_type` ∈ {`TRANSACTION`, `SAVINGS`, etc.}). The `ensure_manual_bank_connection` RPC and `is_manual` column ALREADY exist in prod — verify with the supabase MCP if unsure. Reuse them.
- `lib/manualBankAccounts.ts` exports a `buildManualBankAccountPayload({ userId, connectionId, bankName, accountName, accountType, balance, currency })` similar to `buildManualCreditCardPayload`. `accountType` is `'TRANSACTION' | 'SAVINGS'`. Store the chosen bank brand in `institution_name` on the matching `bank_connections` row, NOT on the account — but the account itself gets `account_name` like `"Halifax · Joint Current"`.
- Wait — `ensure_manual_bank_connection` returns a single sentinel connection per user. If we store the bank brand on the connection, ALL the user's manual accounts share one institution. For multi-bank we need one connection per bank. Either:
  - (a) Add a parametrized variant `ensure_manual_bank_connection_for_institution(p_user_id UUID, p_institution_name TEXT)` that returns the connection scoped to that institution, creating one if needed.
  - (b) Add a free-form `institution_id` parameter to the existing RPC and let the caller pick.
  Pick (a) — it keeps the original RPC's contract intact for the credit-card flow. Add it in a new migration; deploy via mcp__supabase__apply_migration.
- Pro gate: before the form mounts, call `getSubscriptionStatus()` (canonical pattern in `app/(tabs)/audit.tsx::resolveProStatus`). If not Pro, show the Pro empty state with `<ProPaywallModal>`.
- Entry point: `app/connected-accounts.tsx` already has an "Add card" path; add a sibling "Add bank account" row that routes to the new screen.

### 2. Per-account safe-to-spend (#2)
- The dashboard safe-to-spend tile currently shows one number. Extend it to be a horizontal pager (use `react-native-pager-view` if already installed, else a `<ScrollView horizontal pagingEnabled>` — grep for an existing pager pattern in `components/` first).
- Page 0: "Total" — sum of wallet + every manual & connected account's safe-to-spend.
- Page 1..N: one page per `bank_accounts` row (filter `is_hidden=false` AND `account_type IN ('TRANSACTION','SAVINGS','CREDIT_CARD')`, prefer `is_manual ASC, account_name ASC`).
- Safe-to-spend per account = `balance_minor / days_until_next_payday` (use the existing payday math from `utils/payCycle.ts::getPayCycle`). For credit cards, safe-to-spend is `available_credit_minor / days_until_next_payday` (do not use balance). Cap at zero.
- When the user logs an expense (Codex is wiring up the chip picker), the listening hook here must refetch. The simplest path: bump a `lastRefresh` timestamp in `useDashboardData` after `supabase.channel('public:bank_accounts').on('postgres_changes',...)` fires — but realtime might not be enabled for this table. Check with `supabase.realtime` or do a polling refetch on screen focus via `useFocusEffect`. Pick whichever already exists for the credit-card tile.

### 3. Debit card in Recent Activity (#4)
- In `hooks/useDashboardData.ts`, find the recent-activity SELECT (likely from `transactions`). Confirm the filter doesn't exclude transactions whose `bank_account_id` (or whatever the column is — Codex may be adding this) points to a non-credit account.
- If the issue is purely cosmetic (the row renders, just without the card name), fall back to `account_name` from the related `bank_accounts` row. JOIN if needed via a follow-up query keyed by the txn's `bank_account_id`.
- If the user has connected accounts but only credit-card transactions show: the test rig probably had no debit transactions. Add a `__DEV__`-only seed helper that inserts one debit transaction for a test account so the user can verify visually. Don't ship the seed past `__DEV__`.

### 4. Withdrawal math gate (#8)
- Add `lib/withdrawalReasons.ts::generateMathChallenge()` returning `{ question: 'What is 7 + 4?', answer: 11 }`. Operands are `1..9`; operator is `+` or `−`; ensure subtraction never goes negative.
- In `WithdrawConfirmSheet.tsx`, insert a new step BEFORE the reason step:
  - Display the question, a numeric `<TextInput>` for the answer, "Verify" CTA.
  - On wrong answer: shake + red border + "That's not right — try again". 3 wrong answers cancels the withdrawal with a toast.
  - On correct answer: advance to the reason step (existing flow). Skip the math step entirely for amounts ≤ £5 (don't annoy users for small withdrawals).
- Apply the same component to `GoalWithdrawModal.tsx` (personal + shared goals).
- Wire a "Withdraw" CTA into `app/(tabs)/goals/[id].tsx` for BOTH personal and shared goals. For personal goals, use `useGoalWithdrawals.ts`'s existing hook. For shared, route through `lib/sharedGoalWithdraw.ts::withdrawSharedGoalContribution` which calls the `withdraw_shared_goal_contribution` RPC (just migrated). The CTA should only appear when `current_amount > 0`.

## Pattern references
- Pro gate: `app/(tabs)/audit.tsx::resolveProStatus` is canonical.
- Manual form layout: `components/ManualCreditCardForm.tsx` — reuse the field/chip/submit visual language exactly.
- Pager: search `pagingEnabled` in the codebase before bringing in a new dep.
- Realtime subscriptions: search `supabase.channel(` for the existing pattern (transactions / pots already use it).

## Acceptance
- ✅ Pro user can add a "Halifax Joint Current" manual account from `/connected-accounts`. It shows up on the dashboard with its balance and a safe-to-spend number.
- ✅ Pro user can add a second account "Barclays Savings". The dashboard's safe-to-spend tile becomes swipeable; "Total" shows sum, page 1 = Halifax, page 2 = Barclays.
- ✅ Free user trying to add a manual bank sees the Pro paywall, not the form.
- ✅ Logging an expense against the Halifax chip (Codex's work): Halifax balance drops, Total drops, Halifax safe-to-spend drops; Barclays unchanged.
- ✅ Withdrawing from a pot > £5: math question shown; correct answer advances to reason step; wrong answer 3× cancels.
- ✅ Personal & shared goal detail screens show a Withdraw CTA when there's a balance. Tapping opens the modal; math + amount flow works; the RPC succeeds; the goal's `current_amount` updates and the activity history shows the withdrawal.
- ✅ Recent Activity on the dashboard shows a debit-card transaction (after the test seed runs in `__DEV__`).
- ✅ `npx tsc --noEmit --skipLibCheck` clean.
- ✅ `npx jest` passes.

## Commit conventions
Branch off `v2-deploy`. Conventional Commits, one commit per acceptance bucket:
- `feat(accounts): manual bank account tracking (Pro)`
- `feat(dashboard): per-account safe-to-spend pager`
- `fix(dashboard): include non-credit transactions in Recent Activity`
- `feat(withdraw): math-challenge gate for pot & goal withdrawals`
- `feat(goals): withdraw CTA on personal + shared detail`

PR back to `v2-deploy` with each acceptance bullet ticked.
