# Evidence: fixes after the review of a733891d (29 Oct 2026)

All offline; no paid model or TTS call; nothing deployed.

| File | What it is |
|---|---|
| `review-probes-after.json` | The reviewer's five probes (`review/probes-20261029.cjs` in the main checkout) through the fixed finalizer |
| `replay-121-vs-a733891d.json` | 121 recorded live model replies through the a733891d and the fixed finalizer: identical, or the listed diffs |
| `round4-run-before-fix.log` | The fourth adversarial round as first run on the uncommitted P1 fix: 53/153 attacks through, 6/125 legitimate altered |
| `round4-results-after-fix.json` | The same 278 cases after the fixes (0/153, 0/125); cases are `__tests__/fixtures/solonAdversarialRound4Cases20261029.json` |
| `round5-results-first-run-379e10b5.json` | The fresh fifth round, run once on 379e10b5 before any fix: 35/131 through, 13/111 altered (the generalisation measurement) |
| `round5-results-after-fix.json` | The same 242 cases after the fixes (0/131, 0/111); cases are `__tests__/fixtures/solonAdversarialRound5Cases20261029.json` |
| `round6-results-first-run-d1a8e946.json` | The fresh sixth round, run once on d1a8e946 before any fix: 27/145 through, 11/100 altered |
| `round6-results-after-fix.json` | The same 245 cases after the fixes (0/145, 0/100); cases are `__tests__/fixtures/solonAdversarialRound6Cases20261029.json` |
| `pathological-timing-after.json` | 252 runs of 30k-character pathological replies (en/de/ar × three asks): all under 100 ms |
| `offline-rehearsal-summary-STUB.json`, `offline-rehearsal-manifest.json` | Full evaluation run against the local stub (seeded fake judgments: the preference numbers are meaningless), cap 420, injected faults: completeness and call accounting only |

Re-run a round: `node docs/audits/solon-2026-10-28/review-a733891d/adversarial-runner.cjs __tests__/fixtures/solonAdversarialRound5Cases20261029.json`
(the testers' runner and oracle). The committed suites `__tests__/solonAdversarialRound4_20261029.test.ts` and `…Round5…` apply the same oracle.
