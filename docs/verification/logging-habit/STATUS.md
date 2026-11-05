# Logging habit: implementation status (4 Nov 2026)

Branch `feat/logging-habit` off origin/main 810cd4a3, worktree `../stash-wt-logging-habit`. **Uncommitted, not pushed, no OTA, migration not applied.**

## Built
- Check-in facts: `lib/checkIns.ts` (local-first, per-user queue, idempotent op ids, undo, sign-out keeps unsynced work); migration `supabase/migrations/20261104120000_logging_checkins.sql` (NOT APPLIED).
- Exact-date "Nothing today" exemption from the unlogged-day assumption (owner decision 5): `lib/unloggedDays.ts`, `lib/runway.ts`, `lib/safeToSpend.ts`, `lib/safeToSpendTrend.ts`.
- Catch-up sheet, Home row, freshness line, factual toast, reminder cadence (daily/weekly/off), spending-catch-up reminder copy and tap routing. All behind flag `loggingCatchUp` (bundle env `STASH_LOGGING_CATCHUP=1`, default off).
- Translations: `constants/i18n/catchUpStrings.ts` (new, registered) and additions to `reminderStrings.ts`, 7 languages, guarded by tests.
- **Not flagged (correctness fixes for everyone):** older purchases no longer debit the balance again after a balance update (scan, Quick Expense, offline queue); bill payment matching (one charge settles one occurrence, early payments release the reserve, last month's bill can't pay this month's). See `gate-report.md`.

## Verified
- Full jest: 1181/1184 suites pass. The 3 remaining (`splitNotifyRow`, two `stress/*`) fail only under full-suite load and pass when rerun; `splitNotifyRow` fails the same way on clean origin/main.
- tsc 0 errors; eslint 0 errors on changed files.
- An independent review found 5 defects (4 money, 1 data loss); all are fixed and covered by tests.
- **Not yet seen on a simulator or device.**

## Still open
- Deferred money defects 4 (planned/Obligations bills paid by a typed or scanned expense) and 6 (bill paid more than half a cycle early).
- A weekly reminder opens a single-day sheet.
- Bill dates are stored as noon UTC, so a user at UTC+12 or more is billed one local day later.
- Bill settlement memory is per device.
- Bot coupling (decision 6), Apple Pay, widgets, Android FCM and Solon thin-data mode are out of this slice.
