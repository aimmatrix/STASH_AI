# Run 8 — final review handoff

Checkout: `/Users/ammad/Downloads/Projects/stash-wt-assistant-product`
Branch: `feat/stash-assistant-product`
Run base: `7ae26dc1`; committed implementation tip: `6e78de3b`.
Review must include the uncommitted candidate files (`git diff` and untracked
files), not just the committed tip. No push or deployment is authorized here.

The owner asked on 14 November: do the remaining work, then review at the end.
No new review agents were started in this continuation. Phase 18's earlier
review results remain unresolved and must be covered in the final review.

## Candidate changes after 6e78de3b

- Search benchmark: `EVAL_SEARCH_SEND_CAP=0` forwards the cap-off option to
  the real find pipeline and Parallel-only requests. Production defaults
  unchanged. Regression failed before the implementation and passes after it.
- `test/run8-e2e.spec.ts`: combined router journeys with every feature on,
  plus a flags-off baseline journey. Uses the real linking path with an
  injected fake bank, recorded messaging, no model key and blocked networking.
- `PLAN.md`, `REPORT.md`, phase 15–19 reports, build summary and resume state:
  current feature descriptions, validation evidence, live-check limitations.

## Acceptance coverage to inspect

| Area | Coverage |
| --- | --- |
| Combined routing, confirmation interrupted by spend | run8-e2e, run8Memory |
| Split + owe accounting, STOP/START pages, per-user isolation | run8-e2e, run8SplitPages, run8SplitPaid, run8Owe |
| Bank grace gate and urgent delivery | run8-e2e, run8BankRequired |
| Runway, blocked searches, no plan/spend mutation when on | run8-e2e, run8PlanSettings, shopping/find specs |
| Price evidence, formats, tax, personal labels | run8PriceBook, run8SearchedPrices, receipt specs |
| Shared-price/find reuse and off switch | run8SearchedPrices, run8FindReuse |
| Small automatic moves, send refusal, undo, category block | run8PlanAuto |
| Plaid fixture mapping, errors, tokens and fallback | run8Plaid |
| Whole older behavior and demo | full Vitest, e2e and byte comparison |

The new combined test supplements the task suites. It was written by the
current implementation session, so it is not the independent Sonnet test
or the final review specified in the original overnight brief.

## Explicit legacy baseline limit

With all switches off, “I've got £120 until the 15th” is parsed as a £120
spend. Reproduced against `7ae26dc1` in an archive copy, through the same
fake-bank/router journey. The initial new test wrongly expected no spend;
its assertion was corrected to the observed baseline and annotated. No
existing test was removed or weakened, and production parser code was not
changed. When RUNWAY_ENABLED=1 the new combined test verifies no spend.
Carry this pre-existing unsafe parser behavior into the final review openly.

## Live validation limits

All 150 authorized Parallel requests have been used. No further live calls
in this run. 19.2 is PARTIAL: full cap comparison, additional comparison-site
trial, five-item live reuse, timeout breakdown and model token/cost accounting
are unproven. See PHASE-19 and the two raw text outputs. Offline reuse tests
do not establish real-provider behavior.

## Review focus and release limits

Review the full diff from 7ae26dc1, including phase 18 reworks. Check deterministic
money figures, off-mode behavior, no double counting, no cross-user data,
private fields staying out of shared prices/model inputs/logs, and no token
leaks. Check all off switches stop both reads and writes where required.

Privacy draft has owner gaps. Plaid has no live credentials. Billing during
broken bank links remains an owner decision. STOP closes split pages but does
not revoke the bank connection. Schema v3 needs a backup before deployment.

Template submission is deferred until review passes; no real message, template
submission, bank-provider call, billing change or deployment was performed.


## Final offline validation

Isolated candidate snapshot: typecheck 0; full Vitest 0 (143 files, 7,342 passed,
2 skipped); e2e 0, all personas zero problems; eval:plan 0. All five generated
demo files byte-identical to a fresh e2e run of base 7ae26dc1. No dependencies
changed. Documentation-only edits after that snapshot do not change tested code.
