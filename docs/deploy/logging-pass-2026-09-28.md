# Launch logging pass: what is done, what you fire (28 Sep 2026)

Executes `docs/audits/launch-review-2026-09-27/REPORT.md` sections 5.1–5.4, 7.6, 7.7 and 2.1,
on top of the retention plan (`docs/deploy/retention-plan-2026-09-28.md`, 1953ec76).
Branch `feat/logging-pass-2026-09-28` in `../STASH_AI-logging`. JS only: no native, package or
app.json change, so an OTA to runtime 2.3.0 is compatible. Nothing here has touched prod.

## What changed in the app

**Logging is one form (5.2).**
- Home's "Add expense", the plan card's "Add a spend", the weekly recap and the review queue
  open Quick Expense. `components/TransactionBottomSheet.tsx` (863 lines) is deleted.
- The amount is the only thing Save needs. An unnamed spend is filed under its category.
- "When: Today / Yesterday" catches up yesterday's spending.
- "3.5k bolt" / "£4.50 Greggs" typed into the name fills both fields (ported from the old sheet).
- Split with others, subscription date bookkeeping and the Expense | Add money switch moved over.
- Save closes the sheet at once and commits in the background (it already did). A new root
  toast at the TOP of the screen says "£3.20 logged", adds "You can spend £X a day until …"
  for plan accounts, and offers Undo (dismisses any impulse flag and its push, then
  `deleteTransaction` reverses the balance and deletes the row). It hides while Face ID is
  locked and the moment the app leaves the foreground. Undo does not reverse a round-up sweep
  or a subscription's advanced billing date (same as deleting any expense today).
- An amount-only spend is saved under its category's name; it never becomes a recent chip, a
  detected subscription or a tracked subscription (lib/unnamedSpend.ts).
- "Split this with others" opens the split after the expense is saved, never for a failed one.
- A typed save cancels today's 20:30 reminder, not just a check-in.

**Deleted (5.1).**
- The "Over your tracked balance … Log it anyway?" alert (it lived in the deleted sheet).
- The 30% "Enable shake to add?" overlay on the log sheet. Shake stays in Profile settings.
- The post-log "Heads up" push for free accounts and for accounts in their first weeks
  (under 14 active days, unless the account is 14+ days old and has logged). The in-app
  Solon flag card still appears for everyone.
- The 3.8 s splash on every cold start. The full animation plays once per install; every later
  launch uses the existing 450 ms static lockup.

**Reward (5.3).** The plan card's "Balance updated today" becomes "Balance updated today ·
3 days this week" from the second check-in day of the week.

**Measurement (5.4).**
- `log_sheet_opened { entry }` on every open. `entry` = home, plan_card, weekly_recap, offline,
  shake, push, siri_widget, whisper, check_in, scanner, unknown.
- `transaction_logged` from Quick Expense also carries `entry`, `named` and `backdated`.
- `transaction_log_undone { entry }` on Undo.
- `paywall_viewed` carries `route` (ids stripped). 491 of 509 views since April had no trigger.
- `purchases_restored { surface, result }` at all three Restore buttons.
- Not done on purpose: a new `transactions.source` value. The live CHECK constraint allows only
  manual / statement_import / statement_scan, and a client that writes a new value before the
  migration is live fails every typed save with a silent 23514. The events above answer the
  same question without a migration.

**Elsewhere.**
- Friends is out of the tab bar (Home, Goals, Chat, Profile). The route stays; Profile's Friends
  row opens it; the pending-request badge moved to the Profile tab. Pots was not added: the
  22 Sep audit also says to merge pots into goals.
- Atlas's empty thread leads with a "Can I afford…" starter that fills the composer.
- "How STASH compares" no longer opens the paywall for someone already Pro.

## You fire, in this order

1. **OTA — superseded:** publish `../STASH_AI-promo-offer/dist/ota-nLyDgZ` (main ec661c9d, a superset of this one) instead; see `docs/deploy/retention-plan-2026-09-28.md`. Original note: candidate `../STASH_AI-logging/dist/ota-yu2LuF`, prepared
   on 28 Sep from main 10061eb9 with `npm run ota:prepare -- --platform ios` (runtime 2.3.0, EAS
   production variables, launch bundle checked, sealed; source maps already in Sentry).
   `npm run test:release` passed 20/20. It carries everything on main: the first-session change
   (cd97759f), the balance check-in (25bd4e68), the retention plan (up to 1953ec76) and this pass.
   It is the only candidate; the retention session deleted its older one.
   - Cold-launch it on TestFlight build 140 and run the checks in step 3.
   - Then publish **from `../STASH_AI-logging`**, not STASH_AI-main. The receipt hashes this
     checkout's app.json, app.config.js and plugins, so a publish from another checkout fails
     the check:
     ```bash
     cd ../STASH_AI-logging
     ```
     ```bash
     npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-logging/dist/ota-yu2LuF' 'Logging pass + retention plan + check-in'
     ```
   - Keep the `../STASH_AI-logging` worktree until the publish is done.
2. **gemini-proxy deploy (optional, server).** `supabase/functions/_shared/atlasPrompt.ts` changed:
   Atlas's app knowledge no longer lists a Friends tab. The OTA does not ship server code, so
   Atlas keeps describing a Friends tab until gemini-proxy (which imports that file) is
   deployed. The "Can I afford…" starter itself is client-side and ships with the OTA. The
   prompt is eval-gated, so re-run the Atlas eval before deploying, and diff the live
   gemini-proxy against main first (local functions have drifted from live before):
   ```bash
   supabase functions deploy gemini-proxy --project-ref inilmwnucqhxdnznlidt
   ```
3. **TestFlight checks for this pass** (plus the retention runbook's):
   - Cold launch twice: the first shows the full splash, the second the short one.
   - Home "Add expense": the sheet opens on the amount; type 3; Save is enabled; save.
     The toast shows at the top, "£3.00 logged", and Undo removes it (the balance goes back).
     Log a second spend straight away: the Add expense button is not covered.
   - "When" → Yesterday, save: the row is dated yesterday in Activity.
   - Expense | Add money: Add money opens the add-cash sheet.
   - Friends is not a tab; Profile → Friends opens it.
   - Atlas → new chat: "Can I afford…" puts the words in the composer and does not send.

## Rollback

Republish the previous group. No data migration is involved. Rows logged with "Yesterday"
are ordinary rows with an earlier `created_at`.
