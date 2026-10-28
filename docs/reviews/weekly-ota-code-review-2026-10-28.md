# Weekly safe-to-spend OTA code review — 28 October 2026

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
