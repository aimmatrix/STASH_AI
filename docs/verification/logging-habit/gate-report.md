# Logging-habit pre-pilot gate report

Verified 4 Nov 2026 against `origin/main` 810cd4a3 plus the working-tree edits other agents had made to `lib/runway.ts`,
`lib/safeToSpend.ts`, `lib/safeToSpendTrend.ts` and `lib/unloggedDays.ts` at the time (none of them touch the paths checked here;
line numbers below are the working tree as read). No production file was edited. No device, network or database was used.

Labels: **confirmed in source** (read the code), **confirmed by test** (a jest case pins it), **unverified** (not checked).
Verdicts: PASS, DEFECT, UNCLEAR.

## Summary in plain English

**Gate 1, "a bill paid early is never counted twice": FAIL.** It is fine when Stash itself pays the bill (auto-billing), and fine when
you type or scan the bill on the due day (or up to 2 days early) and it is a tracked subscription. It breaks, with the £100 sitting
both in "spent" and still "held back for bills", in these cases:

- a typed or scanned payment 3 or more days before the due date (the bill date is never moved, so Stash also posts a second charge on the due date);
- any payment saved offline, or any scanned row that was queued, because the queue never moves the bill date;
- any bill that lives in the Obligations screen (rent, insurance, council tax) or in Money plan as a planned bill: only a manual
  "Find match" on Money plan ever marks them paid, and nothing else does;
- the runway screen, which does not match typed payments to bills at all (the main figure does, for same-day payments only).

There is also the opposite error: a scanned bank statement that includes last month's rent can mark this month's unpaid rent as paid,
so the reserve disappears and the number is too high. Catch-ups make all of these more likely, which is why the plan made this a gate.
The plan's interim rule (a saved batch shows only what was saved, with no money consequence if any row may be a bill) must stay until fixed.

**Gate 2, "old history vs new spending": FAIL for everything except statement import.** A returning user's scan, "Yesterday" quick
expense and offline-queued entry all take the wallet down by the full amount whatever the purchase date. Entering £200 after a £20
purchase and then scanning that purchase gives £180, not £200. The protection (the anchor question and the "history, no balance move"
save) exists and works, but is wired only to `/scan-expenses?from=first_use`. Statement import is balance-neutral by design and passes.

14 defects were pinned as known-defect tests when this report was written; 9 are fixed (see "Fixes (4 Nov)" at the end) and 5 remain pinned.

## Gate 1: early bill payment

Behaviour model (confirmed in source). A subscription is reserved while `next_billing_date` is in the window
(`lib/safeToSpend.ts:662-722`, `lib/billReserves.ts:15-48`). It stops being reserved only when (1) the row's date advances, or (2) for
safe-to-spend only, a charge that posted **today** matches it by merchant and billing day +-2 days (`chargeBelongsToSub` 872,
`settledToday` 1190, `SETTLED_TODAY_TOLERANCE_DAYS` 768). Auto-billing runs only when `next_billing_date <= today`
(`lib/subscriptionBilling.ts:58`; `bill_subscription` refuses a future date, migration `20260908140000`), so an early payment is always
a typed or scanned row. The only code that moves a bill date for a typed or scanned row is `advanceSubscriptionIfMatch`
(`lib/subscriptionBilling.ts:188`), which compares merchant only and only acts within 3 days before the due date (`isWithinBillingWindow` 170, used at 214).
QuickExpense calls it without a date (`components/QuickExpenseModal.tsx:1229`); live scan saves call it with the date
(`lib/scanTransactions.ts:704-706`); the offline queue never calls it (`lib/offlineQueue.ts` has no reference; queued scan rows never reach
`advancedRows`, `lib/scanTransactions.ts:657`).

Tests: `__tests__/loggingGate.earlyBill.test.ts`. "Double count" = the £100 is in spend and the reserve still holds it
(safe-to-spend: `upcomingBillsReserve`, tomorrow's allowance £20 not £30; runway: `spendableRemaining` £200 not £300).

| # | Case (£100 monthly Rent, due 26 Oct) | Safe-to-spend | Runway | Evidence |
|---|---|---|---|---|
| 1 | Auto-billed on the due date (row advanced, or marker row not yet advanced) | PASS | PASS (also not charged to the day) | confirmed by test; source `safeToSpend.ts:875` the marker proves origin |
| 2 | Typed or scanned on the due date, row not yet advanced | PASS (23 Oct M04 fix) | **DEFECT**: reserved and spent | confirmed by test; runway `billReserves.ts:44` only knows auto-billed or planned-recorded rows |
| 3 | Typed 2 days early, row not yet advanced | PASS | **DEFECT** (same as 2) | confirmed by test (safe-to-spend); runway by same logic, unverified separately |
| 4 | Typed 3 or more days early, row not advanced (the plain "paid rent early" case) | **DEFECT** | **DEFECT** | confirmed by test; `billingDateMatches` 3 days off = no match (`subscriptionReconcile.ts:52`); advance declines outside 3 days |
| 5 | Same, and the row is later billed on the due date | **DEFECT** (real second ledger row and wallet debit) | same | confirmed in source only: `subscriptionBilling.ts:123-134` only looks for a same-day matching row; not run end to end |
| 6 | Payment dated an earlier day than today, row not advanced | **DEFECT** (released only for charges posted today, `safeToSpend.ts:1181-1190`) | **DEFECT** | confirmed by test |
| 7 | Typed early and the row WAS advanced (within the 3-day grace, or by auto) | no reserve double; PASS on reserve | PASS on reserve | confirmed by test |
| 8 | ...same, but payment is not recognised as the bill (more than 2 days off billing day) | **DEFECT (smaller)**: hero reads £0 today; budget-mode unlogged-day pace is not net of the bill (assumed £387 vs £323 for the same £100) | the bill is charged to today as everyday spend (`runway.ts:647`) | confirmed by test (budget mode); runway part by test |
| 9 | Overdue then paid by hand | PASS (overdue sub reserves nothing; biller posts it) | **DEFECT** if row not advanced | confirmed by test |
| 10 | Planned once-off bill, marked recorded with its transaction | PASS | PASS (also `paidToday`) | confirmed by test; `plannedCashflows.ts:66` |
| 11 | Planned once-off bill paid by a typed or scanned expense, never linked | **DEFECT** | **DEFECT** | confirmed by test; only writer of "recorded" is `app/money-plan.tsx:137` (manual Find match) |
| 12 | Obligation (rent, insurance) paid by a typed or scanned expense, on or before the due day | **DEFECT** | not checked (runway reads obligations through the same `reserveBills`) | confirmed by test; `commitmentInventory.ts:68-72` says nothing advances these rows on payment |
| 13 | Ordinary unrelated expense (Tesco, or a £20 "Rent" purchase on another day) | PASS (reserve neither released nor doubled) | PASS | confirmed by test |
| 14 | Opposite error: scan includes LAST month's rent (26 Sep) while October is unpaid | **DEFECT**: October marked paid, reserve vanishes, number too high | same | confirmed by test; `subscriptionBilling.ts:205` skip only fires if the row already moved past that charge; amount never compared; skip is timezone dependent (NZ skips) |
| 15 | Any queued / offline save (QuickExpense offline, scan offline or retried) of a bill | **DEFECT** (bill date never advances) | same | confirmed in source (source-pin test) |

Also confirmed by test: `advanceSubscriptionIfMatch` advances for due-today, due in 2 days and overdue, and does not for due in 5 or 10 days; the
3-day edge flips with device timezone (`new Date('YYYY-MM-DD')` is UTC midnight), so it is left out of the pinned table.

Cases the task listed but this gate did not run end to end: scan "subscription reconcile" sheet (`app/scan-expenses.tsx:947-985`,
`lib/scanSubscriptionActions.ts`). It only appears for rows the scanner flags as subscriptions; a "match" is silent, a "mismatch" calls
`fixSubscriptionDate` which re-anchors the bill after the scanned charge (correct for a charge near the due date). Not covered by a test (**unverified**). The scanner's own flagging of rent as a subscription is not verified either.

### Proposed fixes (not implemented), smallest first

1. **Release by amount and merchant, not by billing-day and same-day.** In `deriveSafeToSpend`, treat any posted charge since the
   previous occurrence (cycleStart is enough) whose merchant matches and amount is within `absorbTolerance` as settling the nearest
   upcoming occurrence of that subscription (extend `settledToday`/`chargeBelongsToSub` from "today, +-2 days of billing day" to "since
   the last occurrence"). Fixes cases 4, 6, 8 for safe-to-spend.
2. **Move the date on payment, safely.** In `advanceSubscriptionIfMatch`: compare amount (within tolerance), accept a charge anywhere in
   the cycle before `next_billing_date` (drop the 3-day grace when the amount matches), refuse a charge dated before the previous
   occurrence (fixes case 14), pass the charge date from QuickExpense. Call it from the offline-queue flush after a successful insert and
   from `queueRow` rows. Also make the due-date biller's existing-row check look back one cycle, not just today (case 5).
3. **Runway parity.** Give `reserveBills` the same match: drop an occurrence when a matching posted charge exists and count that charge
   in `paidToday` (cases 2, 3, 6, 8, 9, 11).
4. **Planned and obligation bills.** When a saved expense matches an open planned bill (label fuzzy-match, amount exact) mark it
   `recorded` with `transaction_id` via `savePlannedCashflow`, or ask once on the review screen ("Is this your rent?"); for obligations,
   advance `next_due_date` one cadence on the same confirmation. This one needs a product decision, so until then keep the interim rule.

## Gate 2: old history vs new spending

Tests: `__tests__/loggingGate.balanceHistory.test.ts` (an in-memory wallet behind the mocked `adjust_wallet_balance` RPC).

| Route | Verdict | Evidence |
|---|---|---|
| Scan, returning user: £200 typed after a £20 purchase, then the purchase is scanned | **DEFECT** wallet becomes £180 | confirmed by test; `lib/scanTransactions.ts:650` (`walletDelta`) debits every non-history expense whatever its date; `alreadyCountedIds` only set when `firstUse` (`app/scan-expenses.tsx:330,339,782-787`, `from === 'first_use'`) |
| Scan, first use | PASS in principle | `lib/plan/firstUseScan.ts` rules (later of plan balance and check-in, before/same-day/after split, same-day asked) confirmed by test; but returns no anchor when there is no plan marker (`firstUseScan.ts:92`), so no protection for non-plan users even in first-use mode |
| Scan, purchase after the check-in | PASS (£200 to £180 is right) | confirmed by test |
| Mitigation after the fact | UNCLEAR | the "Match my bank" card sets the balance to the screenshot's bank balance (`app/scan-expenses.tsx:1038-1045`), which would repair it when a balance is visible and the person taps; not run on a device |
| QuickExpense "Yesterday" (only today/yesterday exist, no date picker) | **DEFECT** | confirmed in source and test: `QuickExpenseModal.tsx:725` files at now minus 24h, `:1151` debits the wallet unconditionally; the file has no reference to any check-in or anchor |
| Offline queue replay of a row queued after the check-in but dated before it | **DEFECT** | confirmed by test: `lib/offlineQueue.ts:953-958,985-990` debit by amount and ignore `created_at` |
| Offline queue, rows queued BEFORE the check-in | PASS | confirmed in source: `lib/balanceCheckInSave.ts:83-86` flushes first and refuses (`PendingSpendsError`) while spends are pending |
| Scan rows queued with the history flag | PASS | confirmed by test: `skipWalletAdjust: true`, `source: 'statement_import'` |
| Statement import ("Add to Recent Activity") | PASS | confirmed in source and by test: `components/BankImportScreen.tsx:1387-1443` writes `source: 'statement_import'`, no wallet call; DB trigger skips that source (migration `20260810100000`). `logPassedCharge` (user says "not in my history yet") intentionally moves the balance |
| Multiple accounts (`bank_account_id` rows) | **DEFECT by the same path** (account RPC replaces the wallet RPC, no date check) | confirmed in source (`scanTransactions.ts:619-627`), not tested |
| Refunds, pending vs posted, transfers, credit-card repayments between tracked accounts | UNVERIFIED | not examined; no scan-side transfer detection was found while reading `applyScannedTransactions` |
| Editing a transaction's date, assistant `log_manual_transaction` (`components/chat/ActionProposalCard.tsx`) | UNVERIFIED | not examined |
| Same purchase both labelled by the check-in "What was it on?" and then scanned | UNVERIFIED | `labelCheckInSpend` turns the adjustment row into spend; a later scan of the same purchase would add a second ledger row (duplicate check not read) |

### Proposed fixes (not implemented)

1. **Use the anchor for every entry, not just first use.** In `app/scan-expenses.tsx` drop the `firstUse` condition on the anchor
   effect, `anchorSplit` and `anchorQuestionOpen`; in `loadBalanceAnchor` return the check-in-only anchor when no plan marker exists
   (`pickAnchor(null, checkInAt)` already supports it). The existing same-day question and `alreadyCountedIds` then apply unchanged.
2. **Quick expense "Yesterday".** Read `fetchLastCheckInAt`; when the entry's date is before that check-in's local day, save it with
   `source: 'statement_import'` and skip the wallet RPC; when it is the same day, ask the existing one question.
3. **Offline queue.** Make the decision at enqueue time (the queue has no UI): stamp `skipWalletAdjust` and `source: 'statement_import'` on
   rows dated before the last check-in; the replay then needs no change.

## Reproduce

```
npx jest __tests__/loggingGate.earlyBill.test.ts __tests__/loggingGate.balanceHistory.test.ts
LOGGING_GATE_SHOW_DEFECTS=1 npx jest __tests__/loggingGate.earlyBill.test.ts __tests__/loggingGate.balanceHistory.test.ts   # 14 red = the defects
```

Normal run: 75 passed, exit 0. With `LOGGING_GATE_SHOW_DEFECTS=1`: 14 failed, 61 passed, exit 1 (the 14 are every `defect(...)` case). Run in
UTC, Europe/London and Asia/Kolkata (both files) and America/Los_Angeles and Pacific/Auckland (earlier run) with the same result. Defect tests use
`it.failing`: when someone fixes one, jest reports it red ("expected to fail") and they flip it to `it`.


## Fixes (4 Nov)

Worktree `feat/logging-habit` off `origin/main` 810cd4a3. Correctness fixes for everyone, not behind the catch-up flag. No migration, no new `transactions.source` value (history rows use the existing `statement_import`), no client write to `bank_connections`.

### The one rule behind the bill fixes (revised after independent review)
`lib/subscriptionReconcile.ts` `settleRank` / `pickSettlingCharge` / `pickSubscriptionForCharge` are the ONE definition the reserve (`lib/safeToSpend.ts`, `lib/billReserves.ts`), the date mover (`advanceSubscriptionIfMatch`) and the auto-biller share. A posted charge can pay the occurrence due on D only if it is dated on or after half a cycle before D (`settleWindowStart`, always after the previous occurrence). Two strengths:
- **Near** (dated 3 days before D or later, including any late payment): the long-standing rule, fuzzy merchant match and **any amount**. That is what origin/main's mover did and what `sumTrackedSubscriptionCharges` absorbs, so a £9.99 payment against a tracked £10.99 still advances and releases the reserve. Consequence kept from origin/main: a small unrelated purchase at the same merchant within 3 days of the due date also counts (the auto-biller, which would otherwise under-bill, additionally requires the amount within tolerance).
- **Early** (further ahead, the widened window): stricter. Strong merchant match (`merchantsMatchStrict`: equal after normalising and dropping generic words such as com/uk/ltd, so "Uber" is not "Uber One") AND amount within `absorbTolerance` either way (max(1 unit, 10%)).
Ranking when several charges or bills fit: closest amount, then closest date, then array order; each charge is used once. Pure helpers: `getPreviousCycleDate` in `lib/subscriptionCycle.ts`.

### One charge settles at most one occurrence (review item 1)
A late payment (rent due the 3rd, paid the 7th) moves the date to the 10th, and the 7th then looks like an early payment of the 10th. Nothing in the data tells them apart, so the settlement is written down: new `lib/billSettlements.ts` keeps a small device-local list (normalised merchant + amount + local day, pruned after 120 days, held in memory for the synchronous readers and saved to AsyncStorage; no migration, no new column). `advanceSubscriptionIfMatch` and the biller's earlier-day path record the charge after a successful write and skip a charge already recorded; the reserve in safe-to-spend and the runway seed their "already used" set from it. Applying the same charge twice (live save, then the offline flush or the `qe_net_fallback` retry) is therefore a no-op, and the date moves one cycle only. The biller's own `auto-billed subscription` rows never settle an occurrence in the reserve (they advance the date themselves), and in safe-to-spend a biller charge stamped on a late open day no longer releases a not-yet-due occurrence two days ahead. **Limit:** the list is per device. A second device that never saw the settlement falls back to the stateless window rule, so on it a charge in the overlap of two windows can still be read as paying the next occurrence.

### Review round, 4 Nov (items 1 to 4)
- **1 (late payment):** above. Tests: `__tests__/billSettlementReview.test.ts` "a late payment settles ONE occurrence" (weekly £20 due Mon 3 Nov paid Fri 7 Nov: date moves to 10 Nov, reserve and runway keep 10 Nov, the biller debits on 10 Nov, double advance is a no-op; monthly paid 20 days late; biller catch-up charge on a late open day).
- **2 (lower payment):** near-the-due-date merchant match advances regardless of amount; the reserve agrees (near rule); the biller no longer debits £10.99 on top of a £9.99 already logged: its look-up is no longer amount-exact, it takes a tolerated amount and only moves the date when the charge is not an exact match from today. Tests: "a lower-than-tracked payment near the due date still advances".
- **3 (loose match):** early window needs the strong merchant match and the amount; one shared ranking (closest amount, then date) in the reserve, the runway and the mover. Tests: "Uber" £6.50 vs "Uber One" £5.99 (reserve, runway, mover), two similar subscriptions.
- **4 (biller earlier-day path):** settles only the occurrence the charge pays (one cycle on from the date it read, the rest left to the next pass), with `.eq('next_billing_date', <value read>)` and a check that a row was actually updated; a row another device moved is left alone. Tests: "the biller's earlier-day path settles only the occurrence the charge pays".
- Behaviour changes versus the first fix: `advanceSubscriptionIfMatch` moves one cycle (it no longer loops forward past every missed occurrence); a £5 same-merchant purchase within 3 days of the due date advances the bill again (as on origin/main), where the first fix refused it. A device 12 or more hours ahead of UTC (NZ) sees a date written by the mover as due one local day later, because dates are stored as 12:00 UTC of the calendar day.

### Defect 7, balance history (done)
- **Scan:** `app/scan-expenses.tsx` now loads the anchor for every entry (was `?from=first_use` only) and holds the save until it is known; rows before the anchor day save as history (`alreadyCountedIds`, existing path), rows on the anchor day use the existing question card (`ScanAnchorCard`), later rows move the balance. Outside first use only wallet rows are placed (a row paid from a card/account is not the wallet the anchor describes). `lib/plan/firstUseScan.ts` `loadBalanceAnchor` returns a check-in-only anchor when there is no plan marker. First-use wording is unchanged; for a returning user the done step shows the "already in your balance" line only when some rows were history.
- **Quick Expense:** `components/QuickExpenseModal.tsx`. A wallet entry dated on a day before the last check-in's day is inserted with `source: 'statement_import'` and the wallet RPC is skipped; on the check-in's own day a native two-button alert asks "Was this before or after you updated your balance?" (Before / After) once; today's entries never read or ask. The last check-in comes from the server row or this phone's record (bounded 3 s, falls back to the phone). Offline and write-ahead queue copies carry the same stamp. `lib/balanceCheckIn.ts`: `placeAgainstCheckIn` (pure), `readLocalCheckInAt`.
- **Offline queue:** `lib/offlineQueue.ts` `enqueue` stamps `source: 'statement_import'` + `skipWalletAdjust` on a wallet expense dated before this phone's last check-in day (decided at enqueue; rows that already carry a decision, card rows, income and today's rows are untouched).
- Tests now passing as plain `it`: scan returning-user case (wallet stays £200), mixed batch, same-day question, queue replay, Quick Expense source pins. `__tests__/quickExpenseModal.test.tsx` gained 7 behaviour cases (before / after / none / today / own-day Before and After / offline stamp); `__tests__/scanFirstUseAnchor.test.tsx` gained 8.

### Defects 1, 3, 5 (bills, done)
- **1 and 3:** `advanceSubscriptionIfMatch(userId, merchant, chargeDateISO?, chargeAmount?)` in `lib/subscriptionBilling.ts` now matches by merchant AND amount, accepts a charge anywhere from the window start up to the due date (the 3-day grace is gone when the amount is passed), and moves `next_billing_date` one cycle on from the saved due date (stored as 12:00 UTC so the day is the same in every timezone). Callers pass the date and amount: QuickExpense, live scan save (`lib/scanTransactions.ts`, expense rows only), and the offline queue flush.
- **Also:** a charge dated before the window (last month's rent, including a late payment of it) is refused, in any timezone (the old UTC-midnight comparison is bypassed on the amount path). The call is idempotent per charge, so a live save followed by the flush is a no-op the second time.
- **5:** `processSubscriptionBilling` looks back to the start of the occurrence's settle window instead of today only; a payment from an earlier day just moves the date on (nothing charged, nothing debited, since `bill_subscription` only accepts a match from yesterday on). Last cycle's charge is outside the window, so October is still billed when only September was paid.
- **Offline flush:** `advanceBillAfterSync` runs after a successful insert and after the already-on-server path.
- Safe-to-spend (`lib/safeToSpend.ts` `listUpcomingBills`) releases an occurrence a posted charge paid, whichever day it was dated.

### Defect 2, runway (done)
`lib/billReserves.ts` `reserveBills` applies the same rule (earliest occurrence first, one charge per occurrence, overdue included) and counts the paying charge in `paidToday`, so a paid bill is not reserved and also charged to the day. The runway's reserve for a paid bill drops to 0 and `spendableRemaining` is £300, not £200, in the gate cases.

### Tests
`loggingGate.earlyBill` and `loggingGate.balanceHistory`: 96 pass after the review round (67 + 29); new `__tests__/billSettlementReview.test.ts` has 15 more; with `LOGGING_GATE_SHOW_DEFECTS=1` 5 fail, which are exactly the deferred ones below. New `__tests__/subscriptionBillerEarlyPayment.test.ts` (5, biller). New negative controls: last cycle's rent, a late payment of last cycle, a £5 "Rent", one charge paying one weekly occurrence. Gate files pass in UTC, Europe/London, Asia/Kolkata, America/Los_Angeles and Pacific/Auckland.

### Step 5: catch-up check-in
When `isLoggingCatchUpEnabled()` is true, a scan batch that saved (or queued) at least one row calls `recordCheckIn({ userId, kind: 'scan_reviewed' })`, fire-and-forget, errors swallowed; flag off, or nothing saved, records nothing. Both modules are required lazily so the scanner's other suites still load without expo-constants.

### Still deferred / unverified
- **Defect 4** (planned once-off bill or Obligation paid by a typed or scanned expense): needs a product decision about linking. Still pinned as three `defect` cases (safe-to-spend planned, safe-to-spend obligation due day, obligation 5 days early) plus the runway planned case.
- **Defect 6** beyond what the match covers: a payment more than half a cycle early, or a different amount, is still read as everyday spend; pinned as one `defect` (budget mode, row already advanced, unlogged-day pace).
- Not changed or tested: BNPL plans are not matched by hand; amounts in another currency; weekly/biweekly bills paid more than half a cycle early; a check-in made on another device is not seen by the offline-queue stamp (it reads this phone's record only); Quick Expense bank-account entries; multiple-account scan rows still debit by the account RPC with no anchor (outside first use); refunds, transfers, card repayments, edits to a transaction's date, assistant `log_manual_transaction`, and the check-in "What was it on?" then scanned duplicate remain unexamined as before. The scan "subscription reconcile" sheet is untested. No device run, no network, no database was used; the earlier plan interim rule (a saved batch shows no money consequence if a row may be a bill) should stay until the pilot owner has seen the device behaviour.
