# Phase 19 — validation and release paperwork (in progress)

## Resume on 14 November 2026

Checkout: `/Users/ammad/Downloads/Projects/stash-wt-assistant-product`, branch
`feat/stash-assistant-product`, starting tip `6e78de3b`.

Phase 18's builds and reworks are committed, but their last reviewer results
were not included in the provider handoff. They remain pending review; passing
regression tests alone is not a final review verdict.

## 19.2 benchmark preparation

`scripts/eval-search.ts` accepts `EVAL_SEARCH_SEND_CAP=0` to omit budget bounds
from Parallel queries, while the service continues to enforce those bounds on
returned offers. Unset or `1` sends the caps. This option affects the benchmark
only. Explicit stated bounds were already sent by the production pipeline;
forwarding the comparison override was the missing benchmark capability.

The regression test failed before the change (findOptions received no options)
and passed afterwards. Tests cover the real-service call arguments and the
Parallel-only search payload. Uncapped sentences remain uncapped.

Validation with model keys unset:

- Typecheck: exit 0.
- Full Vitest suite: exit 0, 142 files, 7,336 passed, 2 skipped (before the
  additional payload test was added).
- Final targeted benchmark tests: exit 0, 10 passed across two files.
- E2E demo: exit 0, all four personas report zero problems; tracked `out/`
  files unchanged.
- No package or lockfile changes relative to run 8's base `7ae26dc1`.

The baseline live check uses only the authorized Parallel and OpenAI keys,
passed to an isolated child environment. It bypasses the npm wrapper because
that wrapper sources unrelated local environment files. No keys are copied to
the worktree. No messages, bank calls, billing calls or deployments are made.
The live check finished at exactly **150/150 Parallel requests**:

- Baseline cap-on: 100 requests, 9 product finds attempted, 8 prices passed
  the page checks; 3 further finds were skipped at the request limit.
- Grocery follow-up: 40 requests, all 20 items attempted, 9 checked prices;
  no Clubcard prices extracted from the 10 candidates listed when the
  benchmark was drafted. This does not prove current Clubcard availability.
- Cap-off follow-up: 10 requests, one find attempted and priced; 11 skipped.

The only paired product was running shoes. One pair with unequal request
budgets cannot establish that sending caps is no worse. SEND_CAP_TO_SEARCH
and the grocery comparison-site defaults are unchanged. The below-15 grocery
result calls for an additional-site trial under the brief, but the authorized
request budget is now exhausted. No extra calls were made.

Raw outputs: `reports/run8-search-cap-on.txt` and
`reports/run8-search-followup.txt`. Both processes exited 0. A benchmark exit
of 0 means the harness finished, not that every acceptance item passed.

19.2 remains PARTIAL. The five-item live stored-price check, full cap
comparison and extra-site trial are not proven. This version of the harness
also did not capture model token usage or individual timeout causes; those
cannot be reconstructed from elapsed seconds or generic failure labels.
No token-based basket cost estimate is claimed.
## Offline acceptance preparation (14 November, 19:10)

Added `test/run8-e2e.spec.ts`: five combined-feature router journeys, including
all flags on, all flags off, real link completion against the injected fixture
bank, confirmation interruption, split/owe accounting, STOP/START expiry,
runway non-mutation, cross-user isolation and the post-grace urgent gate.
Task-specific run8 suites remain in the full run; coverage is mapped in
`RUN8-REVIEW-HANDOFF.md`. The current implementation session wrote the new
journeys; no independent tester or final review is claimed.

An initial test expectation was wrong: with flags off, the old parser logs
“I've got £120 until the 15th” as a £120 spend. The same probe reproduces this
on `7ae26dc1`. The new assertion now explicitly preserves that legacy baseline
and documents it for review. No existing test was weakened or removed. With
RUNWAY_ENABLED on, the combined test verifies that the sentence logs nothing.

Final code snapshot gates, model keys unset, run from an isolated archive of
`6e78de3b` with the candidate edits overlaid and existing dependencies linked:

- Typecheck: exit 0.
- Full Vitest: exit 0; 143 files, **7,342 passed, 2 skipped**.
- E2E: exit 0; all four personas have zero problems.
- Independently generated E2E output on run-8 base `7ae26dc1`: exit 0;
  all five output files match the candidate byte-for-byte.
- `npm run eval:plan`: exit 0, reports 4-, 6- and 20-week horizons.
- No package/lockfile changes relative to `7ae26dc1`; whitespace check clean.

PLAN and REPORT now describe run-8 sharing, switches, grace, plan automation,
minimum history, owe records and Plaid instead of the superseded run-7 defaults.
`.env.example` documents the new benchmark setting and the consent grace clock.
Phase reports, build summary and review handoff are prepared. No new review
was started, per the owner's request to review at the end.

## Review and external work still required

- Final review of the full run-8 candidate, including phase 18's unresolved
  review outcomes and the legacy parser limit above.
- Independent acceptance review of the new test coverage; this is not the
  separate Sonnet test specified by the original overnight brief.
- Unproven portions of live 19.2 require a separately authorized request
  allowance. The run-8 limit is exhausted.
- Privacy draft retains owner gaps. Real Plaid validation needs credentials.
- Template policy check and 19.6 submission remain held until review passes.

The candidate is local and uncommitted beyond `6e78de3b`. No production
release has been prepared or published.
