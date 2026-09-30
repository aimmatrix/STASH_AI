# Budget learning and shopping stress test — 19 September 2026

> Forecasting follow-up (20 September): the rolling-average limitation described
> below is now addressed locally. The simulator verifies £300 → £450 → £600
> produces a £750 forecast/budget, plus repeated December spending produces a
> seasonal budget. See [forecast implementation and verification](forecasting-2026-09-20.md).

## Result

Three agents tested budgeting, shopping domain/storage, and shopping UI while the
main task exercised the iPhone 17 Pro simulator (iOS 26.4). Reproduced failures
were fixed and regression-tested. This is bounded verification, not a guarantee
of perfection or proof of forecasting accuracy on real households.

## Budget learning

The actual learning/proposal engines ran on local dummy history in the simulator.
Income was £3,000/month, rent £1,000, bills £200, transport £100 and shopping £100.

| Food history | Learned/suggested Food | Complete months | Suggested savings |
| --- | ---: | ---: | ---: |
| June £300 | £300 | 1 | £450 |
| June £300, July £450 | £375 | 2 | £450 |
| June £300, July £450, August £600 | £450 | 3 | £450 |

The engine adapts as the rolling three-month history changes. More complete
history increases confidence; sparse history should not erase an existing plan.
It does **not** forecast a rising trend or seasonality: the last scenario still
suggests £450 despite the latest month costing £600. Drift changes the explanation,
not the future allocation. A trend/seasonal forecasting model with held-out
accuracy evaluation remains separate work.

Fixed learning/proposal failures:

- Provisional history was treated as three full months; the dashboard also
  discarded the real sample count before building proposals.
- Excluded expenses, transfers, linked-card repayments, foreign linked currencies
  and future-dated transactions could contaminate learning.
- Marked one-off purchases were learned as recurring spending.
- Missing latest-month data could falsely indicate a spending reduction.
- Low-confidence blending could understate a known rent increase.
- Rent obligations could be reserved twice under Housing and Bills. Clearly named
  rent/mortgage obligations now floor Housing; other names retain the Bills fallback.
- Canonical folding discarded pence; three-decimal currency totals could disagree.

## Shopping fixes and native checks

- Concurrent local creation retained only one of 25 lists; serialization now
  protects create/edit/delete/complete operations and revision checks.
- Exact retry and stale create handling could fail or overwrite newer changes.
- Bought items with unknown costs incorrectly allowed more budget allocation.
- Reusing paid totals rounded too early: £10 across three units became £9.99,
  and £1 across 999 units became £0. Line totals now preserve the paid amount.
- Editing a reused item name no longer overwrites its precise unit estimate.
- Completion errors were behind the modal; they now appear inside it.
- Submitted prices, consent and dismissal lock while saving. Late responses
  cannot replace another account/route's data.
- Completion drafts survive closing/reopening and loyalty-field toggles.
- Missing-list recovery now has one dominant action.

Native fixture: £30 budget, 10% buffer, two milk at estimated £1.65 each, rice £8,
unpriced fruit, and two coffee at £9 each. Confirmed incomplete-price messaging,
buffer/over-budget display, missing-paid-total validation, retained £3.50 draft,
successful completion, and reuse with learned milk price £1.75 each (£29.50
overall known estimate). All shopping fixture writes stayed in local dummy-owner
storage, not the signed-in account.

Reviewed the item editor at accessibility-medium text size with software keyboard;
keyboard dismissal exposed the save action. Text size was restored. Component
tests cover empty/loading/error/retry/busy states, 100-item capacity, overflow,
and disabled accessibility semantics. Full VoiceOver traversal, every device size,
and live backend concurrency remain unverified. No remaining competing-primary
action conflict was observed in the exercised shopping states.

## Reproduce

Start the local Expo development server, load it in the simulator, and open:

- `stashai://dev-budget-stress` — advance through the three histories.
- `stashai://dev-shopping-stress` — create a fresh local dummy shopping list.

These routes are gated by `__DEV__`; the exact dummy owner is routed locally only
in development, with release/isolation regression tests. The budget fixture calls
the shared pure engines locally; it does not seed account transactions or save
account budgets.

## Validation and rollout boundary

The combined shopping/budget run passed 223 tests in 15 suites, including 200
generated household scenarios. Four additional dashboard wiring tests passed
using the real proposal engine (227 distinct tests across 16 suites). TypeScript
and `git diff --check` passed. Focused lint has no errors; an existing unused
`WANTS_CATEGORIES` warning remains in `lib/spendingAudit.ts`.

Changes are local. Nothing was published. The personality-engine backend fixes
require a separately reviewed deployment before production learning changes.
Existing production baseline rows will also need recalculation after deployment.
The simulator exercises local storage and mocked failure regression tests, not
the live database RPC/anonymous-price contribution lifecycle end to end.
