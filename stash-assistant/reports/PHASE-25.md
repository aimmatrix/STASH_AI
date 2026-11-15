# Phase 25: review, PR, deploy (run 9)

## 25.1 Independent review (fresh Opus reviewer, wrote none of the code)
Scope: whole diff f7aced62..9ab85bfe plus run 8 tasks 18.1, 18.2, 18.3.
- Round 1: CHANGES. Two findings, both reproduced with probes:
  1. `src/bank/sync.ts landBank`: folding a second record of the same bank whose new consent gives new ids counted its payments twice.
  2. `src/bank/sync.ts runSync`: with several banks, one credential that cannot be opened paused every bank of the user.
- Fixed in 5a02dd4e, with two tests that fail on 9ab85bfe and pass after.
- Round 2: **PASS**. Probes showed fix 1 never matches another bank's payment. 18.1, 18.2, 18.3 met.
- Accepted limits (reviewer): a second login at the same bank replaces the first (brief rule); large-payment note silent for a
  same-amount same-merchant repeat within 5 days; with STOP_BANK off and LARGE_PAYMENT on, a "yesterday" note can follow START; the 90-day
  estimate is not reset when re-approved at the bank with no provider date; lost key with several banks retries locally each sync.

## 25.2 PR
origin/feat/stash-assistant-product moved f7aced62 -> 507426d1 during the run; merged in as 30e0f559 (clean).
Gates on 30e0f559 (scratch copy, keys unset, each alone): typecheck 0; vitest 0, 159 files, 7,730 passed, 2 skipped; e2e 0, every
persona 0 problems, guard.log 4 rejected, `out/` identical to 507426d1; eval:plan 0.
(One earlier vitest run on 5a02dd4e failed 10 files with ENOSPC, disk full while a reviewer ran; not a test failure, re-run green.)
