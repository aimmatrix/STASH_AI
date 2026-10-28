# Weekly safe-to-spend OTA code review — 28 October 2026

## Fixes for R1–R5 — branch `fix/weekly-sts-remaining-findings` (off `1b631870`)

**Status: R1–R5 fixed in source and regression-tested. Not merged, not published.** No OTA was prepared, published or rolled back. The fixes change what users see (bill reserves, the Monday line, the unavailable state), so they reach users only through a separately authorised release from main.

Worktree: `/Users/ammad/Downloads/Projects/stash-wt-sts-findings`, base `1b631870` (the reviewed release commit, equal to `origin/main` when work started). The month-boundary history read from PR #190 is unchanged: on Monday the missing previous-week days are still read, and a failed read still means no Monday line.

### Summary

| Finding | Status | Before (`1b631870`) | After |
| --- | --- | --- | --- |
| R1 — end-date onboarding estimate | **Fixed** | £0 reserved, £538.46 a week | £500 reserved, £269.23 a week |
| R2 — bill with no exchange rate | **Fixed** (one shared fail-closed policy) | Loader resolves with the bill excluded; £0 reserved; fresh dashboard figure and widget write | Loader rejects with `CommitmentInventoryIncompleteError`; no fresh figure anywhere |
| R3 — duplicate bill loses pot funding | **Fixed** | £500 more reserved | £100 more reserved |
| R4 — no-record Monday recap | **Fixed** (the fallback is removed, not adjusted) | £24.50 kept, then £10.50 over after a £100 card refund or a paired transfer | No line without a saved allowance; with one, £24.50 kept in every case |
| R5 — saved allowance has no currency | **Fixed** | $7 kept | Convert: $30.625, shown as $30.63; relabel or untagged record: no line |

### R1 — onboarding estimates dated at the plan end

**Change.** `lib/commitmentInventory.ts` marks a planned cashflow whose `origin_key` starts with `weekly-plan:estimate:` as a `windowEstimate`. Its date is the last day of the plan window it covers, not a payment date. `rawCommitmentOccurrences` reserves a window estimate in any window that reaches that day, including a window whose exclusive end is that day. The standard engine's payday and stretch horizon are such windows. An ordinary dated bill, obligation or planned expense on that day keeps the exclusive boundary and stays in the next window. Expiry is unchanged: `pendingCashflows` drops an estimate the day after its date. Weekly-plan Home already included the end date, so both paths now reserve the same estimate.

**Evidence.** The reviewer's fixture (19 October; irregular income; £1,000 wallet and cash; 13-day horizon; £500 estimate dated 1 November) through the real `loadSafeToSpendInputs`:

- Before: £0 reserved; £538.46 a week.
- After: £500 reserved; £269.23 a week. The probe `/tmp/weekly-review2-probes.cjs`, pointed at this worktree, prints `reserve: 500, weekly: 269.2307…`.
- Both paths reserve £500 on 19 October, 20 October and 1 November. The standard engine reserves £0 on 2 November.
- A non-estimate planned row dated 1 November in the same stretch fixture still reserves £0. In budget mode, an obligation and a dated planned row on payday still reserve £0. An estimate on that payday reserves £500.
- Hook parity: a 28-day plan with the estimate at its end date gives Home £700 left and £25 a day. The standard loader over the same rows gives a £500 reserve and £25 a day.

**Limitation.** The rule applies to every `weekly-plan:estimate:` row, including vNext `bill-est:` rows, which can carry a bill's own assumed date. Such a row dated exactly on a window's exclusive end (payday, or the stretch horizon end) is now held for that whole window rather than from the next one. Example: an estimated £800 rent dated on a 1 November payday is held from 20 to 31 October as well. This is conservative and matches weekly-plan Home, which includes its end date. It is a visible drop in the figure for those rows. The two paths use different spreading windows: the engine's stretch horizon rolls, while Home uses a fixed end date. Their daily figures therefore agree on creation day and drift afterwards, as they did before. Only the reserved bills are now identical.

### R2 — failed currency conversion

**Change.** There is now one incomplete-data policy, `assertCommitmentsResolved` in `lib/commitmentInventory.ts`. A required bill excluded as `needs_exchange_rate` is unknown, not zero. The same applies to a subscription that the plan path cannot convert.

- `loadCommitmentInventory` now rejects with `CommitmentInventoryIncompleteError` instead of returning an inventory without the bill. Null and rejected rate lookups behave the same.
- The standard loader and every `loadSafeToSpendInputs` consumer reject, as they already do when a bill table cannot be read. These consumers include the assistant, audit, calendar, goal coach, plan sheet, Solon and export.
- The dashboard takes its existing failed-read path. It shows the last complete cached snapshot, flagged stale when that snapshot is from an earlier day, or else the error message. It writes no widget snapshot, so the widget keeps its last complete one.
- Weekly-plan Home uses the same assertion and shows its error state, as before.
- `hooks/useChatContext.ts` previously treated any bill failure as "subscriptions only". It now withholds the figure, and the prompt says safe-to-spend is unavailable without giving a number.

**Evidence.** GBP home currency; standalone manual USD 500 bill due 25 October:

- Before: the loader resolved to `commitments: []` with one `needs_exchange_rate` exclusion; £0 was reserved. Through the real dashboard hook, the hero still produced a fresh figure with `upcomingBillsReserve: 0`.
- After, with the rate lookup returning null or rejecting: `loadCommitmentInventory`, `loadSafeToSpendInputs` and `loadSafeToSpend` reject. The dashboard hook returns `data: null` with "Unable to load your data…", and `writeWidgetSnapshot` is not called.
- After, with a valid rate of 0.8: £400 is reserved, the hero's bill list shows `Tuition £400 due 2026-10-25`, and the widget is written.

**Limitations.**

- The failure is deliberately coarse, and wider than one bill:
  - `lib/exchangeRates.ts` caches a rate for only 15 minutes, in memory and on disk. Expired rates are dropped and not used as a fallback.
  - `recurring_payments` is read without an active filter, so any foreign row counts, whatever its date.
  - Fully offline, the dashboard's other reads already fail, so offline behaviour is unchanged.
  - What is new: while the device is online but the rate service is down or failing for more than 15 minutes, a user with any foreign recurring row loses fresh dashboard figures. With no same-day snapshot they see the error message.
  - Before this change, that bill was silently priced at £0.
  - A last-known-rate fallback, or a narrower "hero unavailable, rest of dashboard live" state, is the follow-up.
- A restored same-day cache is shown without a stale flag, as for any other failed read.
- Any unconverted required bill fails the load, even one due after the current window.
- **Separate, pre-existing gap, not changed here:** the standard engine skips foreign-currency *subscriptions* entirely (`listUpcomingBills`, documented). Weekly-plan Home converts them. This differs from R2's reproduction, which uses a recurring payment. Recorded as a follow-up.

### R3 — subscription/obligation deduplication keeps pot funding

**Change.**

- Reconciliation still drops the duplicate obligation, but its `associated_pot_id` now moves to the surviving subscription (`CommitmentInventory.subscriptionFunding`, keyed by `subscriptionCommitmentId`).
- Pot allocation is now one shared function, `allocatePotFunding`: earliest due first, each pot spent once. The engine runs it once over the subscriptions' own walk and the other commitments' occurrences together (`listWindowBills`).
- The subscription walk is unchanged, including charge-day settlement, finite BNPL installments and the foreign-currency rule. Weekly-plan Home applies the same link through `withSubscriptionFunding` before its combined allocation.
- Engine subscriptions now carry an optional `id`, and the assistant's subscription read selects `id`.

**Evidence.** Monthly Rent of £500 due 25 October, duplicated as an obligation with a pot holding £400; £600 wallet:

- Before: £500 reserved.
- After: £100 reserved by both the standard engine (through the real loader) and Home.

Combined cases, asserting the remaining cash reserve:

| Case | Reserve |
| --- | ---: |
| Fully funded (£500 in the pot) | £0, with no bill line |
| Weekly £100 duplicate with £150 in the pot (occurrences on 21 and 28 October) | £50 (one £50 line on 28 October) |
| Pot shared with another obligation (£450 covers £100 Council tax on 22 October first, then Rent on 25 October) | £150 |
| Finite BNPL, 2 of 3 £50 installments left, £60 in the pot | £40 |
| Duplicate with no pot | £500, as before |

The Home hook test covers the same rows: £1,100 left from £1,200.

**Limitation.** If two duplicate obligations of one subscription name different pots, only the first link is kept. A caller that loads subscriptions without `id` falls back to list position. Both paths receive the same array, so that position is consistent. A duplicate of a foreign-currency subscription is still dropped while the engine skips the subscription itself. This is the pre-existing foreign-subscription gap noted under R2.

### R4 — Monday recap without a saved allowance

**Change.** The fallback is removed. `deriveLastWeekResult` (`lib/safeToSpendTrend.ts`) no longer reconstructs Sunday's cash from today's liquid cash minus gross positive rows; `inflowToday` is deleted. The line is stated only from evidence about last week. The allowance is the total recorded during that week, in the current currency. Spending comes from last week's transactions, so a late-logged purchase still counts and PR #190's missing-history read still applies. With no usable record there is no Monday line.

**Evidence.** Monday 19 October; monthly cadence; next payday 1 November; no budget; £200 cash; £10 a day from 12 to 18 October:

- Before, with no record: £24.50 kept. After a £100 credit-card refund with unchanged cash, £10.50 over. A paired £100 current-account transfer gave the same result. Through the dashboard hook, with no linked cash account: £9.03 over.
- After, with no record: no line in the baseline, refund and transfer cases. The dashboard hook gives `lastWeek: null`.
- After, with Sunday's saved £94.50 allowance: £24.50 kept in the baseline and after a refund, a transfer or a Monday balance edit from £200 to £400. A £30 purchase logged late for last week gives £5.50 over. Through the dashboard hook, £24.50 kept before and after the refund, and last week's record is preserved when today's is written.

**Limitation.** This trades a wrong line for no line. The Monday line now appears only on a device that opened the dashboard during the previous week after receiving this code. It does not appear on a new device or after storage loss. The record is still the *last observed* allowance, and unlogged days still use today's assumed pace (both pre-existing, documented in `lib/weekAllowanceRecord.ts`). Server-side persistence of the completed week would make the line available on every device. That is separate product work.

### R5 — saved allowances carry their currency

**Change.**

- `lib/weekAllowanceRecord.ts` entries now store `currency`. `rememberWeekTotal` requires one, and `recordedWeekTotal(record, weekStartDay, currency)` returns a total only for the matching currency.
- Records written before this change have no currency and are never read, because their denomination cannot be proven. The next dashboard load of that week replaces such a record with a tagged one.
- The currency switch's Convert path (`context/CurrencyContext.tsx`) calls `convertSavedWeekTotals` after the balances and transactions convert. It rescales entries in the old currency at the same rate. It never throws; if it cannot run, the entries stay in the old currency and are unread.
- "Keep Original" (relabel only) leaves the entries in the old currency, so they are unread.
- The dashboard reads and writes the record in its home currency.

**Evidence.** Sunday's saved £94.50; £70 spent last week; conversion from GBP to USD at the test rate 1.25:

- Before: the raw 94.50 was read as dollars, giving **$7 kept**.
- After Convert, through AsyncStorage: the record reads $118.125 and the recap is **$30.625**, shown as **$30.63**. The same result comes through the real dashboard hook with a USD profile and converted transactions.
- After a relabel-only switch, or with an untagged legacy record: no line. A GBP record is never subtracted from USD spending.

**Limitation.** A recap is lost once for users whose last-week record predates this change and was not rewritten that week. If the device's record write fails during Convert, that week's line is withheld rather than converted. A switch whose rate is exactly 1 converts nothing (the app skips the Convert offer), so the old entries stay unread. The dashboard re-reads the record just before writing today's total, so a Convert that runs mid-load is not undone, except in the few milliseconds between that read and the write. In every one of these cases the line is withheld; no wrong figure is shown.

### Tests

New:

- `__tests__/weeklyStsRemainingFindings.test.ts` (23 tests). Covers R1–R5 through `loadSafeToSpendInputs` / `loadCommitmentInventory` / `loadLastWeekResult` with a fake database client, compared with the weekly-plan Home allocation. R5 also goes through AsyncStorage and the conversion helper.
- `__tests__/dashboardStsRemainingFindings.test.ts` (7 tests). Covers R2 (null, rejected and valid rates) and R4/R5 (no record, saved record with a Monday refund, wrong-currency and untagged records, converted record) through the real `useDashboardData` hook, including the widget write.

Added to existing suites:

- `__tests__/usePlanWeek.test.ts`: R1 and R3 parity between the real hook and the real standard loader.
- `__tests__/chatNetWorthContext.test.ts`: the assistant prompt's unavailable state, plus a source guard.

**Run against the original source.** The new tests were run on an untouched `1b631870` worktree, with no-op stand-ins for the two new helpers. **16 of 23 and 5 of 7 fail there** with the values in the tables above. The tests that pass on the original are the preserved-behaviour guards: estimate expiry, the dated-bill boundary, a valid rate, a duplicate with no pot, the saved-record cases and the converted-record dashboard case.

**Changed expectations, and why.** These existing tests asserted a Monday line without any saved allowance, which is the fallback R4 removes:

- `weeklyStsStress` "P2: still speaks with the whole week loaded" and "P2: income that arrives on Monday" now pass the week's recorded total. The income case also asserts there is no line without a record.
- "P3: matches the reconstruction" now compares the recorded result with yesterday's own week when nothing changed. It also asserts that there is no line without a record.
- The `weekAllowanceRecord` unit tests pass a currency.
- `__tests__/lastWeekHistory.test.ts` passes the Sunday total recorded over the whole week. It also gains a test showing that the history read still matters: with the same record and only 1 November loaded, the line would say "kept".
- `weeklyAiContext`'s source guard now expects the assistant's conditional weekly line.

No expected bill or allowance value was changed to accept a wrong result.

**Results** (all with `TZ=Europe/London`):

- Baseline before any change: the 14 focused suites, **439/439** passed.
- After: those 14 suites plus the two new suites and the updated `chatNetWorthContext`, **17 suites, 481/481** passed.
- `npx tsc --noEmit` is clean.
- ESLint on the changed files: no errors. The new test files show only the repository's usual `import/first` warnings for jest-mock-before-import.
- `npm run test:release`: 3 suites, 25/25 passed.
- Full Jest run: 1,101 suites passed, 1 skipped, and 1 failed. The failure is `__tests__/attributionKeys.test.ts`, which also fails on the untouched `1b631870` (the server-sender allowlist; unrelated). In the first full run, `splitNotifyRow.test.tsx` timed out once under parallel load; it passes alone and in the second full run.

### Not verified

This is source-level verification with the real loaders, hooks and storage helpers under Jest. It is not a simulator or release-device test, and it does not cover the visual Monday line, the dashboard error/stale presentation or the widget. The production OTA manifest was not checked.

Before any release, follow `docs/deploy/ota-safety.md`:

- `ota:prepare` / `ota:publish` only;
- `npm run test:release`;
- a native-runtime compatibility check;
- a compatible release-device test.

The changes are JavaScript only: no `app.json`, `eas.json`, native or widget Swift changes.

### Follow-ups recorded, not done here

- Standard engine: convert foreign-currency subscriptions, matching weekly-plan Home, or fail them closed like R2, instead of skipping them.
- A narrower "safe-to-spend unavailable" hero state, so that a missing exchange rate does not take the whole dashboard onto its failed-read path.
- Server-side persistence of each completed week's allowance, so that the Monday line works on a new device and after storage loss.

## Latest re-review — `1b631870` (PR #190)

**Result: no new actionable defect identified in the missing-history change; the five previously reported issues remain open or partially fixed.** This commit completes the historical transaction fetch for the original month-boundary finding. It does not address R1–R5 from the two preceding re-reviews.

Reviewed clean release checkout `/Users/ammad/Downloads/Projects/stash-wt-ota-weekly`, HEAD `1b631870799f3d3d09d42ea181a71beca834c284`, against `476a5d94`. The intervening changes are the PR #188 release note and PR #190's missing-history loader, dashboard wiring, date helpers and regression tests. Local `origin/main` also points to this commit. No application code or deployment was changed; only this review document was updated.

### The month-boundary fix is verified

`loadLastWeekResult` (`lib/safeToSpendInputs.ts:385–413`) now reads the missing transaction interval from the preceding week's start up to the dashboard's existing lower bound. The upper bound is exclusive, so the two windows do not overlap. It reconstructs yesterday with the combined transaction history before producing the recap. The dashboard calls this loader at `hooks/useDashboardData.ts:1267–1270`.

The four added tests verify:

- For Monday 2 November, the extra query covers 26 October through the start of 1 November. The original fixture now reports approximately **£121 over**, matching a calculation supplied with full history from the outset.
- A failed extra read yields no recap rather than presenting missing spending as money kept.
- No extra query occurs when the preceding week is already covered.
- No extra query occurs on Tuesday.

This closes the original history-coverage behavior that was previously only suppressed. It does not make the remaining reconstruction assumptions accurate, and it does not change the bill inventory.

### Previously reported issues, rerun on this commit

| Finding | Status | Current reproduction |
| --- | --- | --- |
| R1 — onboarding end-date estimate omitted | **Open, P1** | The £500 rent estimate still reserves £0 and produces £538.46 weekly instead of £269.23. |
| R2 — required bill dropped after FX lookup failure | **Open, P1** | A USD 500 bill with no conversion rate still produces an empty commitment list and £0 reserve. |
| R3 — duplicate bill loses pot funding | **Open, P2** | A £500 bill with £400 already in its linked pot still reserves another £500 instead of £100. |
| R4 — no-record Monday recap counts non-cash credits | **Partly fixed; fallback still open, P2** | Without a saved allowance, a £100 card refund with unchanged liquid cash still changes £24.50 kept to £10.50 over. With the saved record, the fully logged fixture stays at £24.50 kept. |
| R5 — saved allowance lacks currency | **Open, P2** | The deterministic GBP-to-USD conversion fixture still reports $7 kept instead of $30.63. |

These are reverified existing findings, not five new defects introduced by PR #190. Their explanations, source locations and recommended corrections are retained in the review sections below.

### Validation for `1b631870`

**14 focused suites / 439 tests passed** in one run (12.091 seconds), including all 13 prior suites and the new `lastWeekHistory.test.ts`. Log: `/tmp/weekly-review4-tests.log`.

The missing-history tests use a fake database client to check the actual loader's query boundaries and behavior; they are not production database tests. The existing standalone reproductions were rerun against the latest TypeScript source with `TZ=Europe/London`: `/tmp/weekly-review2-probes.cjs` and `/tmp/weekly-review3-record-probes.cjs`. They reproduce the R1–R5 results above. No new actionable regression was found in the inspected PR #190 diff.

Final HEAD and the clean application worktree were checked after validation. This review does not independently verify the production OTA manifest or release-device behavior. No update was prepared, published or rolled back.

## Previous re-review — `476a5d94` (PR #188)

**Result: the persisted recap is an improvement, but this is not a clean review.** One new currency defect was reproduced. The three bill-reservation findings R1–R3 below remain unchanged. R4 is fixed for the tested fully logged week when a saved allowance exists, but still reproduces when that record is absent.

Reviewed clean release checkout `/Users/ammad/Downloads/Projects/stash-wt-ota-weekly`, HEAD `476a5d9499e79c75a9dd9753498f983ac7e758a0`, against `6af811d1`. The change adds a two-slot, per-user AsyncStorage record of the latest weekly allowance observed on this device and uses it as Monday's historical allowance. It does not modify the commitment inventory or its standard-engine reservation boundaries. No application code or deployment was changed; this document is the only workspace edit made by this review.

### R5. [P2, new] Persisted weekly allowances have no currency

**Locations:** `lib/weekAllowanceRecord.ts:22–25`, `:33`, `:55–57`; subtraction at `lib/safeToSpendTrend.ts:212–214`.

The record stores only a week-start day and a numeric total, under a key containing the user ID. A currency change neither converts nor invalidates this record. The app's Convert flow does convert historical manual transactions (`context/CurrencyContext.tsx:581–601`), so the Monday calculation can subtract spending in the new currency from an allowance in the old currency. The UI then formats the result in the current currency (`components/BalanceHeader.tsx:914`).

**Reproduction using the actual engine and recap functions:**

1. Use the existing monthly-cadence fixture: no monthly budget, £10 spending on each day from 12–18 October, next payday 1 November, no bills or goals.
2. On Sunday 18 October at 09:00, with £210 cash and the six earlier transactions, the weekly total saved is **£94.50**.
3. On Monday, £200 cash and £70 historical spending produce **£24.50 kept** with that record.
4. Convert GBP to USD at a fixture rate of **1.25**: cash is $250 and the seven historical transactions become $12.50 each. The storage lookup still returns the raw number 94.50.
5. Actual recap: **$7 kept** (94.50 − 87.50). Correct conversion of the recorded outcome: **$30.625**, displayed as **$30.63** (118.125 − 87.50).

The rate above is a deterministic test input, not a claim about market exchange rates.

**Recommended change:** persist the denomination with the allowance and require a matching currency before using it. Either convert both sides consistently under the app's currency-switch contract or invalidate/suppress an incompatible historical result. Define how legacy records without a currency are handled rather than assuming they are in the current currency.

**Regression checks:** save a record, run the currency-conversion data changes, reload storage and derive the Monday result. Cover both Convert and any relabel-only flow; verify there is no mixed-denomination subtraction. A test of the arithmetic alone will not prove storage and currency-switch integration.

### Status of the preceding review's findings

| Finding | Latest status | Reverified evidence |
| --- | --- | --- |
| R1 — end-date onboarding estimate omitted | **Open, P1** | £500 estimate still reserves £0; standard weekly amount remains £538.46 instead of £269.23. |
| R2 — missing exchange rate drops required bill | **Open, P1** | A USD 500 bill with a null conversion rate still resolves as an empty inventory and a successful £0 reserve. |
| R3 — duplicate bill loses pot funding | **Open, P2** | Matching £500 subscription/obligation with £400 pot funding still reserves £500 rather than £100. |
| R4 — Monday credits rewrite the recap | **Partly fixed, P2 remains on fallback** | With the saved £94.50 allowance, a £100 card refund leaves £24.50 kept unchanged. Without a record, the same refund still changes £24.50 kept to £10.50 over. |
| R5 — currency mismatch in persisted allowance | **New, P2** | Converted spending is subtracted from an unconverted saved allowance; $7 is reported instead of $30.63. |

The no-record fallback is a reachable product path: first Monday after this update, a device that did not open the prior week, storage loss/failure, or a different device. It still uses the gross-positive-credit reconstruction. The code's documented acceptance of this fallback does not make the result historically accurate. The checked-in statement that the original recap finding is “complete” is therefore too strong.

### What the new record fixes, and its limits

- In the fully logged fixture, the saved record preserves £24.50 kept after a Monday cash edit from £200 to £400, a £100 card refund, or addition of a £100 future bill.
- The added regression test confirms a late-logged £30 historical purchase still reduces the recorded result by £30.
- Record rotation retains the previous week when the current week is first written; the tests for same-week replacement and invalid values pass.
- This saves the **last observed allowance**, not an immutable completed-week result. It still depends on reconstructed spending, present-day subscription classification and unlogged-day assumptions. The source explicitly acknowledges the last-observation and unlogged-pace limitations. These are not being reported here as newly introduced defects, but they limit the claim that the completed week is frozen.
- No-record, incomplete-history and changed-currency cases need explicit behavior before this can be described as a reliable historical result on every device.

### Validation for `476a5d94`

**13 focused suites / 435 tests passed** in one run (12.065 seconds), including the new record tests and all 13 suites used for the previous review. Log: `/tmp/weekly-review3-tests.log`.

Reproductions ran against the actual source with `TZ=Europe/London`: `/tmp/weekly-review2-probes.cjs` rechecked R1–R4; `/tmp/weekly-review3-record-probes.cjs` checked the saved-record path and R5. The latter derives Sunday's saved numeric allowance from the engine and passes it through the same recap API the dashboard uses; it does not exercise AsyncStorage or the currency UI itself. The missing currency metadata and missing conversion/invalidation integration were verified by source inspection.

Source HEAD and clean application worktree were checked again at the end. This is not verification of the production OTA manifest or a compatible release-device installation. No update was prepared, published or rolled back.

## Previous re-review — `6af811d1` (PRs #186 and #187)

**Result: further changes are needed.** The original planned-day overstatement is fixed, incomplete-history recaps are suppressed, and the shared commitment inventory is now wired into the standard and weekly-plan paths. Four reproduced issues remain below. The previous review is retained after this section as historical evidence; its statement that the inventory is absent no longer describes the latest source.

Reviewed clean release checkout `/Users/ammad/Downloads/Projects/stash-wt-ota-weekly`, final HEAD `6af811d11ed782e941bf25076b006129fc953069`, against `96ff4c5d`. This includes the weekly fixes in `c9d13c0f` and commitment changes in `493bd6b9` / `8da04c6a`. The latest commitment merge was included when it became available during this review. No application code or release was changed. Only this review document and temporary reproduction/log files were written.

### R1. [P1] Onboarding estimates at the end date are not reserved by the standard engine

**Location:** `lib/safeToSpend.ts:1206–1210`; the same exclusive-boundary issue applies at `:1283–1286` in budget mode. Estimate identity is lost when `lib/commitmentInventory.ts:388–391` turns a planned estimate into an ordinary dated occurrence.

Onboarding deliberately stores undated rent/bill estimates at the plan end date. That date identifies the window the estimate covers, not proof the payment happens after the window. See `lib/plan/planPersist.ts:243–263` and `lib/plannedCashflows.ts`. The standard engine now loads these rows but uses an exclusive horizon end. On the day the plan is created, the estimated bill sits exactly on that boundary and is omitted. Weekly-plan Home includes the end date using `afterEnd`, so the supposedly shared inventory still produces different protection across surfaces.

**Reproduction:** 19 October 2026; irregular income, no income/budget, £1,000 wallet and liquid cash, 13-day horizon ending 1 November; one pending £500 rent estimate with `origin_key: weekly-plan:estimate:rent`, dated 1 November. No transactions, pots or other bills.

| Result | Actual | Required for that accepted plan |
| --- | ---: | ---: |
| Standard engine bill reserve | £0 | £500 |
| Standard weekly allowance | £538.46 | £269.23 |
| Weekly-plan occurrence reserve | £500 | £500 |

**Recommended change:** retain the distinction between a window estimate and an actual payment date. Reserve accepted estimates throughout their intended window, including on the first day. Define shared window semantics for both callers without indiscriminately moving every real payday bill into the preceding cycle.

**Regression checks:** build inputs from the actual onboarding persist shape; compare standard engine, widget/assistant inputs and weekly-plan Home on creation day, the following day and estimate expiry. Include dated bills that genuinely fall on payday so the correction does not change their semantics accidentally.

### R2. [P1] A failed currency conversion silently removes a known bill

**Location:** `lib/commitmentInventory.ts:531–536`, with exclusion at `:358–359`. Consumers include `lib/safeToSpendInputs.ts:423`, `hooks/useDashboardData.ts:943` and `hooks/useChatContext.ts:435`.

`fetchCommitmentRates` catches rate lookup failures. `reconcileCommitments` then excludes a foreign recurring payment with `needs_exchange_rate`, and `loadCommitmentInventory` returns successfully. The standard callers pass the incomplete inventory into the engine without checking this exclusion. Weekly-plan Home explicitly rejects the same condition (`hooks/usePlanWeek.ts:278–280`). Consequently a network/rate failure can turn a known mandatory cost into spendable cash on one surface while the other reports an error.

**Reproduction:** GBP home currency; standalone manual recurring payment for USD 500 due 25 October; rate provider returns `null`. Calling the real loader with supplied source rows resolves to an empty commitment list and one `needs_exchange_rate` exclusion. The standard engine reserves £0. In the £1,000-cash, 19-October fixture it still offers £538.46 this week. The correct conversion amount is unknown; £0 is not a valid substitute.

**Recommended change:** make incomplete required-currency coverage a shared loading failure or an explicit state that prevents presenting the result as safe. Reuse the existing last-complete-data/error behavior where appropriate. Do not let each UI choose a different policy.

**Regression checks:** run the standard loader and dashboard path with null, rejected and valid exchange-rate results; verify that an unresolved required bill cannot yield a fresh successful allowance. Check parity with weekly-plan Home.

### R3. [P2] Subscription deduplication discards the bill's pot funding

**Location:** `lib/commitmentInventory.ts:395–398`.

When an obligation is identified as the same bill as a subscription, the obligation is dropped. Its `fundingPotId` is dropped with it. The surviving subscription has no pot link and reserves the full amount, even though moving money into that pot already reduced the wallet. The current tests cover deduplication and pot funding separately, so they miss their interaction.

**Reproduction:** a £500 monthly Rent subscription and matching £500 Rent obligation due 25 October; obligation linked to a pot holding £400; liquid wallet is £600 after that transfer. The reconciler removes the obligation, keeps the £400 funding map with no commitment referencing it, and the engine reserves **£500 instead of the £100 still unfunded**. Weekly-plan Home also loses the funding link because it uses the same reconciliation.

**Recommended change:** merge proven duplicate identities while retaining their funding evidence. Allocate the pot once to the surviving bill occurrence. Preserve the subscription's charge matching and finite schedule where applicable.

**Regression checks:** combine duplicate subscription/obligation rows with partial and full pot funding, multiple occurrences and a pot shared by multiple bills. Assert the remaining cash reserve, not only the number of inventory rows.

### R4. [P2] Monday recap treats credits outside spendable cash as new cash

**Location:** `lib/safeToSpendTrend.ts:161–167` and `:199–201`.

`inflowToday` sums every positive home-currency row, regardless of which account supplies the liquid-cash balance. It subtracts these rows from today's liquid cash to reconstruct Sunday. Credit-card refunds reduce card debt rather than increasing liquid cash; transfers between two included current accounts have no net cash effect. Both nevertheless reduce the reconstructed historical balance. The dashboard loads transactions across accounts, while `deriveLiquidCash` excludes credit-card balances.

**Reproduction:** Monday 19 October; monthly cadence, next payday 1 November, no monthly budget, £200 liquid cash, £10 spent on each of 12–18 October, complete history. Baseline recap: **£24.50 kept**. Add a £100 credit-card refund on Monday, keeping liquid cash at £200: recap becomes **£10.50 over**. A £100 transfer between two current accounts, with both legs recorded and combined cash unchanged, produces the same false reversal. Genuine £200 cash income accompanied by cash increasing from £200 to £400 correctly leaves the recap at £24.50 kept.

**Recommended change:** reconstruct historical cash from net movements in the accounts actually included in that cash measure, with transfer pairing and coverage checks, or persist the completed weekly result. Gross credits are not a reliable cash delta. Suppress the recap when its historical basis is not established.

**Regression checks:** genuine cash income, card refunds/repayments, savings-only credits, paired current-account transfers, pot movements and balance corrections. Also retain the earlier requirement that changing bills/goals on Monday must not rewrite a completed week: adding a new £100 bill in this fixture still changes the recap to £10.50 over. This latter current-settings limitation predates the new inflow adjustment and remains unresolved.

### Verified improvements and validation

- **Original F1 fixed in the reproduced case:** on 28 October, after the planned £100 purchase, cash and weekly remaining both equal £184; the weekly total remains £285 throughout 26–31 October. The new cap prevents positive weekly permission exceeding its pool.
- **Original F2 guarded:** the new history boundary test suppresses the month-start recap when the previous week is not fully loaded. This prevents the false result; it does not fetch the missing history.
- **Original F3 partly fixed:** genuine Monday income no longer rewrites the tested recap. R4 and retrospective setting changes remain.
- **Original F4 substantially implemented:** obligations, standalone legacy recurring payments and pending planned expenses now reach the shared inventory; subscription companions, finite BNPL and pot allocation have dedicated tests. R1–R3 prevent treating the inventory work as complete protection in every case.
- **13 focused suites / 427 tests passed:** 329 across weekly engine/pace/stress, BalanceHeader, widget, spend plans, safe-to-spend and OTA-script tests; 98 across commitment inventory, standard input loader and weekly-plan hook tests. All 13 were rerun together against final HEAD `6af811d1` and passed (10.878 seconds; `/tmp/weekly-review2-final-tests.log`). These tests passed despite the four external probes above, so regression coverage must expand.
- Temporary executable probes: `/tmp/weekly-review2-probes.cjs`; original planned-day probe: `/tmp/weekly-review-probes.cjs`. Logs: `/tmp/weekly-review2-tests.log` and `/tmp/weekly-review2-inventory-tests.log`. Probes load the actual TypeScript modules with TypeScript transpilation and stub only `expo-calendar`; no application implementation is replaced. Run with `TZ=Europe/London`.

This is source-level verification, not confirmation of the bytes served by production OTA or a release-device test. No OTA was prepared, published or rolled back. The earlier full audit also describes broader essentials and durable recovery behavior; passing this narrower re-review would not by itself establish that entire product specification is implemented.

## Historical review — `96ff4c5d`

The following section records the first review and its then-current findings.

## Scope and result

Reviewed commit `96ff4c5d` (merge of PR #185), including `83f18d98` and `31289bde`, against parent baseline `ad044b6e`. The clean release checkout is `/Users/ammad/Downloads/Projects/stash-wt-ota-weekly`; the nested checkout in the main repository has the same HEAD. The main workspace itself is on an older branch and is not the reviewed release source.

**Result: changes are needed.** One new calculation defect can offer more weekly spending money than the user holds. Two new Monday-recap defects can misreport the previous week's result. The complete reserve/recovery model in the earlier audit has not been implemented by this change.

This was a read-only application review. No application code, tests, schema, release configuration or deployments were changed. This report is the only repository file added by the review. Reproduction scripts and test output were written to temporary files.

## 1. [P1] Past planned days create additional spending permission

**Location:** `lib/weeklySafeToSpend.ts:164–175`, particularly `pastPlanDelta`; wired by `lib/safeToSpend.ts:1538–1554`.

The reconstructed weekly rate already adds the actual spending earlier in the week back to the remaining pool. The new code then adds `planned amount − rate` for each past planned day, without funding that extra allowance from the other days. This can increase the week's total after the planned purchase and can make `weekly.left` exceed `weekly.poolLeft` and actual cash.

### Reproduced scenario

Use GBP, monthly income £2,000, monthly budget £310, pay day 1, next payday 1 November 2026. No bills or goals. The wallet and liquid cash reflect every recorded expense. Record £1 per day on 1–26 October and a £100 purchase on 27 October. An active big-day plan allocates £100 to 27 October.

| Reference time | Cash remaining | Weekly headline | Weekly total |
| --- | ---: | ---: | ---: |
| 26 October, before that day's £1 purchase | £285 | £285 | £285 |
| 27 October, before the planned £100 purchase | £284 | £284 | £285 |
| 28 October, after the £100 purchase | £184 | **£236.50** | **£337.50** |
| 31 October, after another £1 on each preceding day | £181 | **£233.50** | **£337.50** |

The last week ends at payday, so there is no later part of the cycle from which this extra £52.50 can legitimately be borrowed. The current stress test checks that the day after a planned big day is not negative; it does not check that the result is funded.

**Recommended correction:** reconstruct a conserved weekly allocation that accounts for how the big day was funded by reductions to other days. Do not add the full historical premium to an already reconstructed pool. Enforce the invariant that positive remaining spend permission cannot exceed available unreserved money. Add tests for the last week before payday, high and low planned days, partially spent planned days, and total stability across the planned day's boundary. A cash cap alone prevents the worst consequence but does not repair the allocation arithmetic.

## 2. [P2] Monday recap can omit most of last week at a month boundary

**Location:** the new calls in `hooks/useDashboardData.ts:1235–1238`; transaction read lower bound at `:741–744`; `lib/safeToSpendTrend.ts:171–181`.

The new recap reuses transactions fetched for the current calendar month, current pay cycle and current week. It now also runs for stretch users, whose synthetic cycle begins at the month boundary. On Monday 2 November, that read starts on 1 November. Reconstructing Sunday 1 November requires the previous Monday–Sunday history, but 26–31 October is absent.

### Reproduced scenario

Stretch mode, no income or budget, a 30-day horizon and £500 current cash. The user spent £50 on each day from 26–31 October and £10 on 1 November. Evaluate on Monday 2 November.

- With the complete history, the recap says **£121 over**.
- With the dashboard's actual 1-November-onward history window, it says **£109 kept**.

These results use the same current cash and same engine; only history coverage differs. The new message turns an overspent week into a congratulatory one.

**Recommended correction:** fetch a complete preceding-week window when computing the Monday result, or suppress the result when coverage is not established. The current week being fully loaded is not sufficient. Add a hook/loader integration test for a Monday immediately after month start, rather than only pure-engine tests with complete fixtures.

## 3. [P2] Monday's income or balance change rewrites last week's result

**Location:** `lib/safeToSpendTrend.ts:174–184`, especially `liquidCash: today.startOfDayLiquid`; new use as historical fact at `hooks/useDashboardData.ts:1238`.

`deriveYesterday` was designed for a like-for-like daily trend using today's settings and cash basis. That approximation is now used to state how much the user actually kept last week. Monday's income, manual balance correction, newly added bill or goal change can therefore alter the supposedly completed result.

### Reproduced scenario

Monthly cadence, next payday 1 November, no monthly spending budget, cash known, and £10 spent on each day from 12–18 October. Evaluate on Monday 19 October.

- With £200 cash, recap: **£24.50 kept**.
- Receive £200 on Monday, leaving the previous week's transactions unchanged. With £400 cash, recap: **£94.50 kept**.

The £70 increase in reported savings belongs to neither last week's spending nor its agreed allowance. The existing refund stress test changes the transaction list without updating cash, so it does not exercise this issue.

**Recommended correction:** persist the completed weekly outcome, or reconstruct it from historical balance and allocation revisions with explicit coverage. Do not reuse the trend's current-input counterfactual as a factual recap. Suppress uncertain historical claims if the required evidence is unavailable. Test income, refunds with balance updates, bill edits, pot transfers and balance corrections on Monday.

## 4. [P1, existing gap] The original bill-protection requirement remains incomplete

**Locations:** `lib/safeToSpendInputs.ts:383–407`, the standard engine input contract, and `hooks/usePlanWeek.ts:187–197`.

This is not introduced by PR #185, but it matters when treating this OTA as completion of the earlier audit:

- Standard daily/weekly engine inputs still load subscriptions, not the full obligations and planned-cashflow inventory.
- Student/weekly-plan Home still loads legacy `recurring_payments` and planned cashflows, not subscriptions and obligations directly.
- Consequently, an expense stored only in an omitted table cannot be reserved by that path.
- The new diff does not introduce the canonical commitment identity/funding model, separately protected living essentials or persistent recovery revisions described in the audit.

**Recommended next step:** implement the shared inventory and allocation contract before describing the product as protecting all known required costs. Resolve proven subscription shadows, finite BNPL schedules and dedicated pot funding before combining sources; adding all rows without reconciliation would create double reservations.

## What improved

- Pace-based ring colour avoids routinely marking an evenly paced weekend as tight.
- The colour change preserves fill semantics and has a fallback for older snapshots.
- Future-calendar-day transactions no longer drain today's/this week's amount in the standard engine.
- The new recap has guards for payday boundaries, short partial weeks, no-allowance states and some unlogged-spending cases.
- The new native widget snapshot field is optional for old readers; JavaScript does not require that the widget already understand it.

## Validation performed

Ran the tests from the release checkout with its installed dependencies:

```text
npm test -- --runInBand
  __tests__/weeklySafeToSpend.test.ts
  __tests__/weeklySafeToSpendPace.test.ts
  __tests__/weeklyStsStress.test.ts
  __tests__/balanceHeaderWeekly.test.tsx
  __tests__/widgetSnapshot.test.ts
  __tests__/spendPlansEngine.test.ts
  __tests__/safeToSpend.test.ts
  __tests__/otaVerifyBundle.test.ts
  __tests__/otaRelease.test.ts
  __tests__/sentryBootstrapGuard.test.ts
```

**10 suites passed, 323 tests passed**, including the three suites in `test:release`. Additional pure-function probes reproduced findings 1–3 using the reviewed source. No regression tests were added to the application during this review.

An initial attempt in the nested same-commit checkout could not run because that checkout had no `node_modules`; rerunning in the actual release checkout resolved the environment issue. That initial failure was not an application-test failure.

## OTA/runtime verification limits

The reviewed change has no `package.json`, `app.json`, `app.config.js`, `eas.json`, `ios` or `android` diff relative to `ad044b6e`. It does contain a change to `targets/widget/index.swift`. That widget colour change requires a native build and cannot be delivered by a JavaScript OTA; this is already acknowledged in the implementation notes. The additive snapshot field is backward compatible with the previous widget reader, so this review did not identify a new mandatory-native-module dependency in the JavaScript change.

The checkout targets app-version runtime **2.3.5**. A read-only request for the public iOS production manifest returned **HTTP 403**, so this review could not independently establish which update ID/bytes are currently served. Findings apply to source commit `96ff4c5d`; they should be matched to the actual served OTA before choosing a production response.

The implementation's checked-in note records a Metro simulator check and explicitly says it was not checked on a compatible release device. No newer release-device evidence was found in the inspected checkout. This is a verification gap, not proof that no device test occurred elsewhere. Passing release-script unit tests does not verify the exported candidate or a device installation.

**Recommended priority:** correct and regression-test finding 1 first, then repair or suppress the inaccurate recap paths. Treat the outstanding reserve inventory as separate unfinished product work. Any follow-up publication or rollback requires its own authorised release procedure; none was performed by this review.

## Resolution (28 October 2026, branch `fix/weekly-sts-review-2026-10-28`)

- **Finding 1, fixed.** `buildWeeklyFigure` now keeps only the share of a past planned day's premium that days *after* this week paid for (`cycleDaysAfter ÷ other cycle days`, matching how `spreadPlannedPool` funds a plan). The share this week's own days paid is already inside the rewound rate. `left` is also capped at `poolLeft`. In the reviewer's scenario the total stays at £285 across 26, 27, 28 and 31 October, and `left` on 28 October is £184. The old stress test that expected a user who ignored the plan's lower days to read "not over" was locking the bug in. It now checks that a user who followed the plan is not over, and that one who ignored it is over by exactly this week's share.
- **Finding 2, suppressed.** The new `deriveLastWeekResult` returns null when last week (Monday, or the cycle start if later) begins before the dashboard's transaction read. Stretch users get no Monday line on the first Monday after a month start, rather than a wrong one.
- **Finding 3, partly fixed.** For the Monday line only, yesterday is derived again with today's inflows (positive home-currency rows: income, refunds, transfers in) taken off the cash basis. The trend arrow is unchanged. A balance typed in by hand on Monday leaves no row, so it can still move the recap. Persisting the finished week is the complete fix and is still open.
- **Finding 4, not addressed on this branch.** It needs separate product work.

Regression tests are in `__tests__/weeklyStsStress.test.ts` under "review 2026-10-28". The P1 tests fail on the old source and pass on the fix.

## Follow-up resolution (28 October 2026)

- **Finding 4, inventory part fixed** (PR #187, main `6af811d1`, live in iOS 2.3.5 OTA group `ce05b66a`). Both safe-to-spend paths now reserve from one reconciled inventory, `lib/commitmentInventory.ts`. That inventory covers subscriptions, legacy recurring rows, obligations net of their pot, and planned cashflows, with companions and shadow copies dropped. Still open from the audit: separately protected living essentials and persistent recovery revisions.
- **Finding 3, complete** (branch `fix/persist-finished-week`). Every time the dashboard shows a weekly figure, it records that week's allowance on the device (`lib/weekAllowanceRecord.ts`). It keeps two slots, this week and last week. On Monday the line reads *kept = last week's recorded allowance − what was spent against it*. Spending still comes from last week's transactions, so a late-logged purchase still counts. A balance typed in by hand on Monday, a new bill or a goal change no longer moves the result. With no record (the week was never opened on this device, or the first Monday after the update), the earlier reconstruction with today's inflows removed stands. Tests are under "P3: the allowance recorded last week" and "weekAllowanceRecord" in `__tests__/weeklyStsStress.test.ts`.
- **Finding 3 shipped.** Merged as PR #188 (main `476a5d94`). Published on 28 October at 22:51 UTC as iOS 2.3.5 OTA group `32e03005` (iOS update `01a184b5`), after a release-device test of the candidate prepared with `ota:prepare`. The served manifest was checked. The rollback target is `ce05b66a`.
- **Finding 2, complete** (branch `fix/monday-line-history`). On the first day of a week, the dashboard now reads any of last week's days that fall before its transaction read (`loadLastWeekResult` in `lib/safeToSpendInputs.ts`). It then works out yesterday again over the whole week. In the reviewer's scenario (stretch user on Monday 2 November) the line now says **£121 over**, the same result as with full history, where it would have said £109 kept. The extra read only happens on the first day of a week, and only when days are missing. If it fails, the earlier rule still applies: no Monday line rather than a wrong one. Tests are in `__tests__/lastWeekHistory.test.ts`. They drive the loader through a fake Supabase read covering the read range, a failed read, a week already inside the window, and other weekdays.
- **Finding 2 shipped.** Merged as PR #190 (main `1b631870`). Published on 28 October at about 23:10 UTC as iOS 2.3.5 OTA group `d260723c` (iOS update `01a184c4`), after a release-device test of the candidate prepared with `ota:prepare`. The served manifest was checked, and its launch bundle hash matches the sealed candidate. The rollback target is `32e03005`.
