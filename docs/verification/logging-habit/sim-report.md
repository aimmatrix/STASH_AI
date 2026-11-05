# Logging habit: simulator test report (4 Nov 2026)

Test only. No code changed, no commit, no push, no OTA, no migration, no edge function deploy.

## Setup
- Simulator: iPhone 17 Pro (spare), iOS 26.4, UDID C18070D5-A4AF-4BA3-B34C-C85DC33DB43F. STASH-bot-onboarding was booted and another session had a `simctl spawn` attached to it, so I did not touch it.
- App: the installed dev client (2.3.5, build 150), copied from STASH-bot-onboarding onto the spare sim with `simctl install`. It was already signed in as the demo account.
- Account: **demo account (Alex Carter, Pro, UK, GBP), writing to PRODUCTION.** Revolut £1,115.83 at the start.
- Metro: port 8082 (8081 was free but I kept 8082), started from `/Users/ammad/Downloads/Projects/stash-wt-logging-habit` (confirmed with `lsof -a -p <pid> -d cwd`). Flag run: `STASH_LOGGING_CATCHUP=1 npx expo start --dev-client --clear --port 8082`. Flag-off run: same command without the variable (K).
- The worktree had no `.env` (gitignored), so the first bundle red-boxed with "Missing EXPO_PUBLIC_SUPABASE_URL…". I copied the main checkout's `.env` into the worktree (untracked and ignored; no git change). It is still there.
- Migration `20261104120000_logging_checkins.sql` not applied, as intended. Check-ins stayed on the phone. I saw no error from that.
- Screenshots: `docs/verification/logging-habit/sim/` (59 files, named by test letter). I first saved them inside the worktree, which made Metro show "Refreshing…", so later ones were written elsewhere and copied in at the end.
- Dead taps: the first tap after a scroll was sometimes swallowed and a few taps landed on the wrong row because scroll offsets drift. This was the tool, not the app. One mis-aimed tap opened the edit sheet of an existing row (Tesco Express £18.42); I closed it with X without saving, and the row is unchanged.

## Results

| # | Result | What I saw |
|---|---|---|
| A | **PASS** (see bug 6) | "Catch up today" row with a chevron, tappable, opens the sheet. It sits far down Home (below the hero, the Loan card and the tip card), well below the first screen. Screenshots: `B1-sheet-open`, `K3-flag-off-scrolled` (for scale). |
| B | **PASS**, partly not tested | Title "Anything to add from today?" with the date line "Wednesday 4 November". "Scan a screenshot" is the one green button. Type a spend, Nothing today (with its one-line explainer) and Update balance sit below as quiet green text. Closing by tapping the dim area above the sheet works (first attempt missed, later ones reliable). The open state has no visible Close control; only the done state has a Close button. **Not tested:** small-screen clipping and scrolling (only an iPhone 17 Pro was available; I did not try large text). |
| C | **PASS** for save, Undo and persistence; **not tested** for the exact-date exemption | "No spending today, noted" with "Saved on this phone, will sync", then Close, Undo, Add more. Row becomes "Today's catch-up done / Add more". After a cold relaunch the row still reads "done" (confirmed in the accessibility tree). Figures before and after: page 1 £88.72 of £88.72, bills £559.47; runway page £246.56 of £264.56, about £49.31 a day until Sunday; balance £1,115.83. All identical after Nothing today. That is expected for today. The exemption only changes how a past day is counted, so I can't see it until tomorrow. Bugs 1, 2 and 4. |
| D | **PASS** | Type a spend from the sheet, £0.37 "ZZ TEST logging-habit D", Food. Toast "Expense saved" with Undo (factual, no amount). Revolut £1,115.83 → £1,115.46 (exactly −£0.37, once); left this week £88.72 → £88.35. Metro log "Pay cycle spent 18 → 18.37". |
| E | **PASS** | Update balance from the sheet. Sheet closed first, balance sheet opened (placeholder "Last time: £1,115.46"), I saved the same figure 1115.46. Result screen "Balance updated / Same as last time / Close". Returned cleanly. Balance unchanged. |
| F (before the update) | **PASS** | Quick Expense £0.43 dated Yesterday (3 Nov), which is before today's balance update. Saved, no prompt. Revolut stayed £1,115.05 (it had only moved by the £0.41 below). It still counts in this week's spending (£87.61 of £88.82). Deleting it later left the total balance unchanged (£1,860.63 before and after). |
| F (same day as the update) | **NOT TESTED** | A Today entry after a balance update made today saved with no prompt and moved the balance (£1,115.46 → £1,115.05, −£0.41). That matches the gate report ("today's entries never ask"). The Before/After question is only reachable when the update was on an earlier day, which I could not create honestly. See observation 5. |
| G | **NOT TESTED** | I did not inject a scan image. It needs a realistic bank screenshot, a Gemini call against production and driving the system photo picker. No scan was run. |
| H | **NOT TESTED** | The freshness line needs a balance a week old. I had just made a balance check-in, and I did not edit data. The line was not on the runway page or under the Revolut figure, which is correct for a fresh balance but proves nothing about day 7. |
| I | **PASS** for settings; notification parts **NOT TESTED** | Screen "Your reminder". Daily is preselected (20:30), Weekly shows "Which day?" with Sun–Sat chips, Off removes the time picker. Wording is about spending: "Logging what you spent takes a few seconds"; the existing-reminder note reads "This reminder now asks if you have anything to add from today, not your balance. Choose Off if you would rather not get it." I saved Weekly (Sun) and reopened: it persisted. I saved Off and reopened: it persisted. **Daily was never saved explicitly.** Not fired: notification tap routing and the "a check-in skips that day's reminder" rule (I did not fire a notification). Bugs 7 and 8. **Left at Off.** |
| J | **NOT TESTED** | The language picker offers English, German, French, Spanish, Italian, Dutch and Turkish. **Arabic is not in the list** on this account (UK region), although `constants/i18n/languages.ts` has `ar` with `rtl: true`. So I could not check right-to-left layout or missing translations. Language was not changed. See bug 9. |
| K | **PASS** | Metro restarted without the variable (confirmed `STASH_LOGGING_CATCHUP` unset). The accessibility tree for the whole Home page has no "Catch up today" row, no "catch-up" element and no "Balance checked" line. Home matches the old layout (the "1 day logging streak" flame is an existing feature). Figures matched. The always-on money fix from F also applied with the flag off. |
| L | **NOT TESTED** | I did not create a test bill on the production demo account. The jest cases in `billSettlementReview.test.ts` and `loggingGate.earlyBill.test.ts` cover it, but I saw nothing on the simulator. |

## Principles check (PRINCIPLES.md)
- One main action: yes on the sheet (Scan a screenshot) and on the done state (Close). The row has no competing button.
- Tappable looks tappable: the row has a chevron; "Add more" is green text. The three options under the main button are plain green text with no chevron. This is the quiet-link pattern, but it relies on colour alone.
- Plain words: good. "Saved on this phone, will sync" is the only technical phrase and it only shows while the server is behind.
- Delete before you add: the reminder screen stacks two intro paragraphs (bug 7).

## Bugs and observations

1. **Tip card contradicts the catch-up row (medium-low).** Steps: tap Nothing today, close the sheet, look at Home. Expected: tip and row agree. Actual: row says "Today's catch-up done" while the tip card above it still says "Nothing logged yet today. If you've been to Inpay A/S, log it so today's number stays right." It stayed stale after I logged an expense too (later it switched to "I'm temporarily unavailable…", an unrelated tip-service failure). Screenshots `C2-after-p1`, `D3-after-save`.
2. **"Nothing today" can be recorded twice, and can't be undone once the sheet is closed (medium).** Steps: Nothing today, Close, tap Add more, Nothing today again, tap Undo. Expected: back to "not done". Actual: Undo removes only the latest one; the row still says "done". Add more reopens the default sheet (no Undo), so after closing there is no way to take a mistaken "Nothing today" back from Home. I did not test whether logging a spend afterwards cancels it for the day's figures. Screenshots `C3`–`C6`.
3. **No visible way to close the open sheet (low).** The only exit is tapping the dim area. The Close button exists only after something is saved. I did not test swiping the sheet down.
4. **Subtitle crowds the Close button (low).** In the done state "Saved on this phone, will sync" sits almost against the green Close button (`C1-nothing-today`).
5. **Spec F2 can't be reached on the same day (observation).** The Before/After question only appears for an entry dated on the check-in's own day, and a Today entry never asks. So "dated the same day as the update → asks" is only true when the update was on an earlier day.
6. **Row is far below the fold (medium for the habit).** On an iPhone 17 Pro the row is more than a screen down on Home. A person has to scroll past the hero, the Loan card and the tip card.
7. **Reminder screen wording (low).** An older reminder shows two intro paragraphs back to back. With Off selected it still says "This reminder uses this device's local time and skips a day…". Saving gives no confirmation; the screen just closes. The time wheel shows bare numbers (20 | 30) with no hour/minute labels.
8. **Weekly reminder (known).** STATUS.md already notes a weekly reminder opens a single-day sheet. Not tested.
9. **Arabic missing from the language picker (medium, needs a decision).** See J.

No money defect found. Every figure I checked moved by exactly the expected amount.

## Rows and data I added

| Row | Amount | Date | Removed? |
|---|---|---|---|
| "ZZ TEST logging-habit D" (Food) | £0.37 | 4 Nov | Yes, deleted in the app |
| "ZZ TEST logging-habit F same-day" (Food) | £0.41 | 4 Nov | Yes, deleted in the app |
| "ZZ TEST logging-habit F yesterday" (Food, saved as history) | £0.43 | 3 Nov | Yes, deleted in the app |

After deleting, Revolut was £1,115.83, total balance £1,860.63 and left this week £88.72 of £88.72, the same as the start. Recent activity shows the original rows (FITNESS FIRST GYM, Amazon Prime Student, …).

Things I could not remove or that are left behind:
- Check-ins on the sim only (local, never synced because the migration is not applied): two "Nothing today" for 4 Nov (one undone), one balance check-in (same value £1,115.46). The app has no screen to delete these.
- Logging streak flame "1 day" appeared on Home after the first save (existing feature).
- Reminder is saved as **Off** on this sim.
- I declined two existing prompts that appeared on relaunch ("Not Now" on the rating prompt, "Not now" on the Solon style prompt) and tapped the tip refresh once by accident.
- Metro is stopped. The spare simulator is still booted with the app installed. `.env` is still in the worktree (gitignored).

## Fixes made after this run (same day, uncommitted, not re-checked on the simulator)
Covered by jest, `tsc` and `eslint` only (0 errors); the new behaviour has not been seen on a device.
- **Bug 1 (tip contradicts the row):** once today's catch-up is done, the Home tip card hides a "log a spend" tip (`AIWhisper` prop `quietLogNudge`, set from `catchUp.rowState === 'done'`). Other tips still show. The server still writes that text; this only keeps it off screen.
- **Bug 2 (double "Nothing today", Undo leaves it done):** the sheet is given the day's recorded declaration (`useCatchUp().declared`). Tapping Nothing today again shows that fact and its Undo instead of writing a second one, so one Undo clears the day. After closing, the way to retract is Add more → Nothing today → Undo.
- **Bug 3 (no visible close):** the open sheet has a small X in its header (label "Close").
- **Bug 4 (crowded subtitle):** space added between "Saved on this phone, will sync" and Close.
- **Bug 7 (reminder screen):** an existing reminder shows only the notice (not the generic intro too), and the "uses this device's local time…" paragraph is hidden while Off is selected. Flag-off screen unchanged.
- **Left alone:** bug 6 (row far down Home) and bug 9 (no Arabic in the picker) need a product decision; bug 5 (a hint when the weekday/time is saved, hour/minute labels on the iOS wheel) was not changed.
- New tests: `catchUpSheet` (recorded declaration reused, up_to_date doesn't stand in for Nothing today, X closes), `loggingReminderScreen` (notice replaces intro, Off hides explainer), `aiWhisperCard` (quiet log tip, other tips still show). 88 tests pass across the touched suites.

## Re-check of the fixes on the simulator (same sim, flag on, 4 Nov, evening)
Screenshots `R*`, `S*`, `T1-reminder-off`.
- **Bug 1 (tip contradicts the row): confirmed.** With the row on "Today's catch-up done", the "Nothing logged yet today… Log Inpay A/S" tip card is no longer on Home (it was between the Loan card and the row before). Accessibility tree agrees. Only this "log" tip is hidden; the rest of Home is unchanged.
- **Bug 3 (no visible close): confirmed.** The open sheet shows an X beside the title (`R5-sheet-x`).
- **Bug 4 (crowded subtitle): confirmed.** "Saved on this phone, will sync" now has a clear gap above Close (`R6-nothing-again`).
- **Bug 2 (double Nothing today): partly confirmed.** Add more → Nothing today shows "No spending today, noted" with Undo for the recorded one instead of writing a new one; Undo returns to the default sheet (`R6`, `S1`, `S2`). I could **not** show the row going back to "Catch up today": it stayed "done" after two Undos. Cause: my earlier test spends each left an `expense_saved` check-in credit for today, and I removed those rows from Activity (edit → Delete), which does not take the credit back (only the toast Undo does). That is a separate, existing gap: deleting an expense from Activity leaves its check-in credit, so the day can still read "done" with nothing logged. Not fixed.
- **Bug 7 (reminder screen): confirmed.** With an existing reminder set to Off the screen shows only the notice, the three choices and Save; the generic intro and the "uses this device's local time…" paragraph are gone (`T1-reminder-off`).
- Side effects: no money rows added; balance still £1,115.83 (total £1,860.63); the sim's check-in store still holds the extra local facts from earlier. One mis-aimed tap opened the Subscriptions sheet; I closed it with X and changed nothing (still £559.47, 6 active). Metro stopped.
- New open item: **deleting an expense from Activity leaves its check-in credit** (above).

## Fix: deleting an expense now takes back its catch-up credit (jest only, not seen on the simulator)
`deleteTransaction` (`lib/transactionEdit.ts`, used by the Activity edit sheet, the chat card, voice undo and the toast Undo) now calls `undoExpenseSavedCheckIn(userId, transactionId)` after a delete that landed. The credit's id is the transaction id. A failed delete leaves the credit alone, a failing credit never fails the delete, and with the flag off it does nothing. Tests: `transactionEditRollback` (credit undone on success; not on failure; a rejecting credit still resolves the delete). 87 tests pass across the touched suites; `tsc` clean; eslint 0 errors. The toast Undo now undoes the credit twice, which is harmless (the second is a no-op).

### Simulator check of the credit-on-delete fix (4 Nov, evening)
Added one marked spend (£0.29 "ZZ TEST credit delete", Food, today), read the sim's check-in store (`RCTAsyncLocalStorage_V1`) before and after. Saving it created an `expense_saved` fact (opId 0768ea01…, not undone). Deleting it from Activity (edit sheet → Delete transaction) set that same fact to undone, immediately. The earlier credits from the pre-fix test spends (3 `expense_saved`) are still not undone, as expected, which is why Home still reads "done" today. All three "Nothing today" facts are undone, so Undo on the declaration works. The £0.29 row is deleted; Activity shows only the original rows. Screenshots `U1`–`U5`. Metro stopped.
