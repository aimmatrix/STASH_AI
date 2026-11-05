# Full test: STASH goals saving journey

Test the goals saving journey end to end and report what really happens. You are a tester: do NOT edit source files. Report bugs with exact steps; someone else fixes them.

## What you are testing
- Code: worktree `/Users/ammad/Downloads/Projects/stash-wt-goals-saving`, branch `feat/goals-saving-journey`, on latest main at 0209065d. All the work is UNCOMMITTED, so never run git write commands there.
- Read first: `docs/plans/goals-saving-plan-2026-11-05.md`, `docs/plans/goals-saving-reminders-contract.md`, `AGENTS.md`, `docs/design/PRINCIPLES.md`.
- Stash tracks savings. It never moves money. Recording a saving raises the goal total and lowers the in-app Stash balance.

## Production state (do not change it)
- Live: migration `goal_saving_reminders` (schema, off switch, delivery log, nightly prune).
- NOT live: the `goal-saving-reminders` function, migration `20261105120100_goal_saving_reminders_cron.sql`, the app update, and the secret `GOAL_SAVING_REMINDERS_ENABLED`.

## Hard rules
- LOCAL ONLY. No production reads or writes, no Supabase MCP tools, no `--linked`, no `supabase db push`, no function deploys, no `eas`, no OTA, no secrets, no commits or pushes.
- Before opening the app, confirm the served bundle contains neither `inilmwnucqhxdnznlidt` nor `appl_`: `curl -s 'http://127.0.0.1:<port>/index.bundle?platform=ios&dev=true' | grep -a -c <pattern>` must give 0 for each.
- Use your own simulator or emulator and your own Metro port with its own TMPDIR. Check `lsof` first. Never touch a device another session has booted, and never sign out on a shared simulator.
- The local stack `stash-business-local` (ports 5562x) belongs to another session. Leave it alone. Yours is `stash-qa-1025` on 54321/54322.
- Only use the fake users in `~/.stash-qa/sbl-1025/test-user*.json`. If you are blocked from typing a password, report it instead of working around it.
- The worktree has no `.env`. If you make one for the local stack, delete it and any `.env.local` before you finish. A leftover `.env` can crash a later release. RevenueCat keys must be absent, not blank.
- Capture `git status --short` at the start. It must match at the end.
- Never send a push to a real device token. Use a fake token in the local database.

## Setup
1. Read `env_local_qa_stack_and_dev_env_leaks_2026-10-01.md` and `project_wide_goals_fold_2026-10-26.md` in `~/.claude/projects/-Users-ammad-Downloads-Projects-STASH-AI-main/memory/`.
2. Start the stack with `~/.stash-qa/sbl-1025/up.sh`.
3. The local DB can lag. Apply what's missing to the LOCAL DB only, including `20261105120000_goal_saving_reminders.sql`, and both new migrations if testing the sender locally.
4. Seed balances, pay schedules, spending history, a second member for shared goals and the Pro state shared goals need, using local SQL.
5. Check every money result with SQL, not only on screen: `goals.current_amount`, `goal_contributions`, `profiles.manual_wallet_balance`, `goal_plans`.

## What to test
For each step, screenshot to `/tmp/goals-full-test/` and watch Metro for errors.

**1. New goal and plan offer.** Dated and undated goals, with the keyboard up and down, on the smallest and largest iPhones.
- The goal saves first, then the plan offer shows amount, frequency, first date, reminder line and spending effect. "Set up later" is in the header with no scrolling.
- "Use this plan", "Set up later" and swiping the sheet down all exit cleanly, and the screen never gets stuck.
- The "Your daily number just changed" notice never sits on top of the open sheet.
- One goal row per creation, including double taps and retapping Create.
- The weekly figure on the create screen matches "Needed to reach" on the sheet, including a date exactly 182 days away.

**2. Recording savings from every entry point.** List +, Home +, goal screen, reminder tap.
- Same review sheet, nothing recorded until confirm, exactly one contribution, and the balance falls by exactly that amount.
- Over-balance, zero and huge amounts, a reached goal, an archived goal.
- Check Home alongside the newly merged Money Stretch work on the same screen.

**3. Lost connection.** Cut the network during Record savings (Network Link Conditioner, or stop the local API).
- The sheet says it couldn't confirm and locks the amount.
- Retrying records once. Try both a request that landed and one that didn't. No double counting.
- Reopen the sheet afterwards and confirm a new saving gets a new request.

**4. Goal screen.** States: no plan, due today, missed, on track, just recorded, money tight, reached.
- One filled button per state.
- "More goal options" is closed by default and holds every secondary tool (priority, target, sub-goals, journal, make shared, withdraw, delete), all working.
- "Adjust plan" keeps the plan amount when simply due, and only suggests a smaller amount when tight or missed.
- Activity list: deposits, withdrawals and undo.
- Move between goals by link and by list, across personal and shared goals. Each goal shows only its own data.

**5. Reminder taps.** `xcrun simctl openurl <sim> "<scheme>://goals/<id>?record=1"`, cold and warm, for personal and shared goals.
- Due: review sheet prefilled, nothing recorded until confirm, and it doesn't reopen after dismissing.
- Not due, complete, deleted, or membership lost: the normal screen or goals list, no wrong sheet, no crash.

**6. Reminder settings.**
- Plan sheet switch: on by default, turning it off saves `push_reminders=false`, survives adjusting the plan, and a re-created plan follows the sheet.
- Profile > Notifications > Goal saving reminders saves `notify_goal_reminders`.
- OS notifications denied: one plain line, and the plan still saves.

**7. The sender, locally.** Run `supabase/functions/goal-saving-reminders` with `supabase functions serve` against the local stack, with the flag set in a local env file only. Use a fake push token and set `profiles.timezone` so the local hour is 09.
- Flag off: sends nothing.
- Due: one push. A second run the same day: nothing (`goal_reminder_deliveries`).
- Several goals due: one bundled push with no goal names or amounts in the text.
- Already recorded, snoozed, plan accepted today, reminders off, master switch off, archived, reached: nothing.
- Any other local hour: nothing.
- A timezone with a :30 offset, and a daylight-saving date.

**8. Shared goals.** Two members. Contribution review, group plan and reminder tap. A contribution by one member must not count as the other's.

**9. Overdue goals.** "Date passed" tab and "New date".
- The suggestion uses the plan or real saving pace, and doesn't claim a pace without enough history.
- The "How was it?" card shows on Active but not on Date passed.
- Picking a date moves the goal back to Active.

**10. Goals list.**
- After recording on a due day the plan line moves to the next date, and stays there after restart.
- Long plan lines stay clear of the floating +.

**11. Money edge cases.** A goal in another currency: conversion shown, correct amounts in SQL, rate unavailable. Free, expired and Pro access: a refusal changes nothing. Offline: clear behaviour, nothing lost or doubled.

**12. Saving through Atlas chat.** Needs the AI proxy. If you can't reach a `contribute_to_goal` card locally without production, mark it NOT RUN and say what you'd need. If you can: over-balance is refused in the card, and a double tap records once.

**13. Android.** On an emulator, repeat 1, 2, 5 and 6. Note anything that differs from iOS, especially the keyboard with bottom sheets and the back button.

**14. Accessibility and languages.** VoiceOver labels and order on the plan sheet and review sheet. Largest text size: nothing clipped and every button reachable. Arabic right-to-left layout. Spot check all 8 languages for English leftovers and raw tokens like `{amount}`.

**15. Automated gates.** Each with its real exit code, never through a pipe:
- `npx tsc --noEmit -p .`
- `npm run test:release`
- `PGLITE_MODULE=/tmp/pglite-scratch/node_modules/@electric-sql/pglite/dist/index.js node scripts/audit/goal-saving-reminders-smoke.mjs` (install PGlite to a scratch folder if it's gone)
- `npx jest`

## Already known, so don't report these as new
- In a full `npx jest` run, 3 timing limits in `__tests__/stress/` fail. They fail the same way on clean main, and pass when those two files run alone. Any other failure is new.
- After "Set up later" on a dated goal, the "Your daily number just changed" notice appears. That is intended. Do report it if the figures look wrong.
- The goal card's weekly pace can differ from the plan figure by a week's count when there is no accepted plan.
- Real push delivery and a physical device need the function deployed, so they are outside this test. Mark them NOT RUN.

## Report
1. Verdict: ready to release, or not, and why.
2. Bugs, most severe first: exact steps, expected, actual, screenshot, SQL evidence. Money bugs first.
3. A table of all 15 sections: PASS, FAIL or NOT RUN, with a one-line reason.
4. Anything you could not run and what it needs.
5. Cleanup confirmation: Metro stopped, your devices shut down, `.env` gone, only `stash-qa-1025` stopped, `git status --short` unchanged, production untouched.

Never call something passed unless you saw it pass.
