# Build summary (as of 10 Nov 2026, run 2 stopped)

Branch `feat/stash-assistant-product` (local only, not pushed), tip after this file is committed. Gates at 30b48bce: typecheck 0; vitest 0, 2,355 passed, 1 skipped; e2e 0, 0 problems.

| Phase | State | Commit | Tests passed | Rework |
|---|---|---|---|---|
| 0 one codebase | done | c697246a | 1,771 | 2 rounds (memory merge) |
| 1 real time | done | 7c401a86 | 1,942 | up to 2 rounds per task |
| 2.1 bank sync | done | 80232a0e | 2,045 | 2 rounds + fixer + 2nd reviewer + 1 extra |
| 2.2 bank feed mapping | **parked** | 3d917e37 / 8f70eb35 | 2,242 | 2 rounds + fixer + 2nd reviewer (+1 extra in run 1), then fixer + 2nd reviewer in run 2 |
| 2.3 income edge cases | **parked** | 9b2fd448 / 30b48bce | 2,355 | 2 rounds + fixer + 2nd reviewer |
| 2.4 naira and currency | not started | | | |
| 2.5 category library | not started | | | |
| 3–7 | not started | | | |

## Failed, parked
Defects and suggested fixes: `reports/PHASE-2.md`, "Run 2", and the PARKED commit messages (8f70eb35, 30b48bce). The most serious is 2.2 open defect 1: an "own account" answer on one plain "FASTER PAYMENT …" transfer stops other payees' transfers being counted or asked about.

## Open owner questions
- Run 2: `reports/PHASE-2.md`, "New owner questions (run 2)", 1–6.
- Run 1 Phase 2: `reports/PHASE-2.md`, "Questions for the owner", 1–12 (the resume brief set defaults for them).
- Phase 1: `reports/PHASE-1.md`, 1–6. Phase 0: `reports/PHASE-0.md`, 1–11.

## Still needed before real users
- Phases 2.4 to 7: naira and currency, category safety, lock-down (admin auth, webhook signatures, tokens), parsing and memory fixes, billing and STOP, SQLite and analytics, the plan rewrite.
- A sandbox check of Mono date formats, TrueLayer's `to` boundary and Mono re-link signals (UNVERIFIED in code).
- Real keys (Twilio, LoopMessage, TrueLayer, Mono, Stripe, a model), hosting, WhatsApp template approval, and moving the live server on 4400 to this code.
