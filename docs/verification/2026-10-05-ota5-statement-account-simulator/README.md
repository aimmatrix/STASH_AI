# OTA 4 (runtime 2.3.1) — statement account inheritance — simulator check

Code: branch `ota/2.3.1-statement-account-u5` = live OTA 3 (a9f4d14a, group 9da9c8f8)
+ 701e2f69 (batch account inheritance) + cd05770c (fallback only for upload-origin results).

Host: simulator "wishlist-verify" (B8CCB23C), StashAI 2.3.1 dev client (build copied from
plans-qa), Metro :8094 from this worktree, signed in to a test account. Dev client, NOT a
release build. No analysis / import / account creation was run (no writes).

| Check | Result |
|---|---|
| Cold launch → dashboard renders | pass |
| July picked "Sim Test Savings" → August added pre-filled | pass (1-august-inherits.png) |
| July corrected to "Sim Renamed" → August follows | pass (2-correction-carries.png) |
| Remove both → September starts "Pick an account…" | pass (3-new-batch-starts-blank.png) |
| Background → foreground keeps screen state | pass |

Gates: tsc 0; jest 8 suites / 203 tests; `npm run test:release` 20/20; no package.json /
lockfile change vs a9f4d14a (no native delta).
