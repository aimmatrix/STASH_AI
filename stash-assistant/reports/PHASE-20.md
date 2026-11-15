# Phase 20: fixes from the review (run 9)

| Task | Commit | Switch | Tests |
|---|---|---|---|
| 20.1 bare "undo" only undoes the automatic budget change when it is the last thing | f7f71db2 | always (reachable only with `PLAN_AUTO_ENABLED=1`) | `test/run8PlanAuto.spec.ts` (both repros: event then undo, question then undo; Sunday-then-undo still reverts) |
| 20.2 shared search prices only when `SHARE_SEARCH_PRICES` is exactly `1` | 6eafece7 | always | `test/run8SearchedPrices.spec.ts`, `run8FindReuse.spec.ts`, `searchQuota.spec.ts`, `searchSettings.spec.ts` |
| 20.3 a locked person gets only the reconnect messages; billing notes settle | 67ccda5e | `BANK_REQUIRED=1` | `test/run9Locked.spec.ts` |

20.1 shares one rule (`src/brain/lastThing.ts isLastTurn`) between the router's `isLastThing` and `planAutoTurn`. A change saved before run 9
has no turn mark, so a bare "undo" goes to the router (fail-safe). Naming the budget keeps working for 7 days.

Gates on the run tip: see RUN9-STATE.md. Independent review: task 25.1.
