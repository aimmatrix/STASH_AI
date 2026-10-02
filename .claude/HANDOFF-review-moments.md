# Handoff: App Store review asks at win moments (2026-10-01)

**Where:** worktree `../STASH_AI-review-moments`, branch `feat/review-win-moments` off origin/main 9e5f4276.
UNCOMMITTED (owner asked for it overnight; the global rule says no auto-commit). JS-only, so it ships in the next OTA. No migration, no native build.

## What it does
- New win triggers in `lib/reviewPrompt.ts`:
  - `expenses_logged_10`: the 10th logged expense. Counted per user in `lib/reviewMoments.ts` from Quick Expense, Siri/dictation/Atlas (`afterExpenseLogged`) and voice-expense. Asked 6.5s later, after the Undo toast.
  - `first_split_paid_back`: the organiser marks a participant paid, or confirms their proof, on an `owed_to_me` bill. Not at creation, which opens a share sheet.
- Win triggers need **2** active days instead of 5. `streak_7d` keeps 5. `firstDaysGate.ts` only gained a `getActiveAccountId()` export.
- A win skipped as `too_new` is stored as pending (per account) and retried on the next launch from the existing streak_7d effect in `app/_layout.tsx`.
- Guards:
  - Single-flight across triggers.
  - Undo cancels the ask at Undo start.
  - The split path in Quick Expense counts but doesn't ask.
  - Only asks if the app is foregrounded and the same account is active.
  - Transient skips retry on the next log.
- Storage keys:
  - `@stashai:review_expense_count_v1:<uid>`
  - `@stashai:review_expense_asked_v1:<uid>`
  - `@stashai:review_pending_trigger` (JSON {trigger,userId})

## Verified
- `tsc` passes (exit 0).
- The review suites pass (66 tests).
- Full jest: 602 of 604 suites pass. The 2 failures (`giveawayHubScreen`, `onboardingOfferStep`) also fail on clean main.
- `package.json` is unchanged.
- NOT checked on a device or simulator. Before the OTA, log 10 expenses on a TestFlight build with 2 or more active days and check the sheet appears after the toast.

## Codex review: 3 passes; 7 findings fixed. 2 left (judged low-impact):
1. If someone signs out within ~6.5s of their 10th expense (or ~1.8s of a split paid back), the sheet can still show. `getActiveAccountId` reads the last recorded account, which sign-out doesn't clear. Fix: check `supabase.auth.getSession()` user id just before asking, or clear timers on sign-out.
2. If Undo is tapped before the counter's AsyncStorage write finishes (milliseconds), the ask timer can still be scheduled afterwards. Fix: mark the expense as cancelled before counting and check that mark before scheduling.

## Owner decisions
- Commit, merge into the next release/OTA branch, and publish via `npm run ota:prepare` / `ota:publish` (docs/deploy/ota-safety.md).
- Optional: check PostHog `review_prompt_skipped` by `reason` after release to confirm `too_new` drops.
