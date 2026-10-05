# Likely duplicate payday credits in prod (read-only finding, 2026-09-29)

Cause: pre-existing bug (not this branch) — saving the income screen on payday AFTER
the day's credit rewrote next_payday to today, and the next open credited it again.
Fixed on this branch (lib/paydayTrigger.ts marker + income.tsx refetch/compare-and-swap).

| user_id | first credit | duplicate credit | amount | duplicate txn id | description |
|---|---|---|---|---|---|
| e7b7366e-eae0-4dea-9f83-69d915806027 | 2026-06-20 | 2026-06-22 | 1000.00 | 4f2e0fb1-6413-4a7d-b13a-9db7d90ffc19 | Monthly Income - Payday |
| c5b2d630-3cc4-48ec-80dc-acf0645d84dd | 2026-07-04 | 2026-07-05 | 5000.00 | baa5c789-68a5-4c8f-ad9c-2994a87f1a7b | Monthly Income - Payday |
| a4fc2d64-c5aa-4c9a-a55a-2ff3b967348d | 2026-08-30 | 2026-08-31 | 32386.82 | df1a3ce1-4be4-46a9-a70c-784b609697ed | Monthly Income - Payday (catch-up 2x) |
| a4fc2d64-c5aa-4c9a-a55a-2ff3b967348d | 2026-08-31 | 2026-09-02 | 32386.82 | 9cefa8f5-8f32-45d7-bf01-0a1641914f45 | Monthly Income - Payday |

Before correcting: check each user's pay_day / pay_frequency history (a legitimate pay-day
change can produce two credits close together) and whether they later ran a balance
check-in ('Adjustment' row) that already corrected the wallet. A correction means deleting
the duplicate income row AND reversing its wallet effect (adjust_wallet_balance), in one
transaction — owner decision, not done.
