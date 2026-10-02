# MASTER PROMPT for Codex: Home always shows the circle; delete the plan card

You are working on STASH (React Native / Expo, iOS-first). Owner decision, 1 Oct 2026.
Read `docs/design/PRINCIPLES.md` first and hold every screen to it: one number on screen,
one primary action, tappable things look tappable, delete before you add.

## The change in one sentence
The Home dashboard must ALWAYS show the safe-to-spend circle (the `BalanceHeader` hero) for
every account. Delete the "Your plan, at a glance" card. Keep the Pro upgrade card, but put it
at the TOP of Home, ABOVE the circle.

## Why it is wrong today
When an account has a weekly plan (`components/plan/PlanHomeSection.tsx` -> `usePlanWeek`
status `ready` / `expired` / `error`), `app/(tabs)/index.tsx` sets `planHomeReady` and hides
the circle (`{planHomeReady ? null : (<View style={styles.hero}><BalanceHeader ...`). It draws
`PlanWeekCard` instead ("Your plan, at a glance." / "You can spend £X a day", a Timeline, a
Next payment row, an Update balance button, an Add a spend link, an Improve your plan row)
and `PlanProCard` under it. The owner wants none of that.

## Required
1. **The circle always renders.** Remove the `planHomeReady ? null :` swap, the `planHomeReady`
   state and `onReadyChange` plumbing, and the `planCustomizeRow` (the "Customize dashboard"
   button the card needed because the hero normally hosts it). The hero's own sliders button
   is the only one.
2. **A plan account's circle shows the plan's number.** Feed `usePlanWeek`'s `daily` (balance
   plus upcoming payments to the plan's end date) into the single hero resolver
   `lib/heroFigure.ts` (`resolveHeroFigure`), which the home-screen widget also uses, so the
   circle and the widget can never disagree. Do not compute a second number in a component.
   Precedence: an active runway or a real budget figure keeps today's behaviour; the plan
   figure applies when none exists. Check this against real plan data in the simulator and
   write the rule down in your report.
3. **Plan states map onto existing circle states, not new UI.**
   - Shortfall ("Short by £X") becomes the circle's zero / amber state.
   - Error becomes `allowanceUnavailable` ("Pull down to retry").
   - Expired ("Your plan ran to {date}") becomes ONE quiet row under the circle,
     "Your plan ended {date} · Set a new date", opening the existing `DateSheet`
     (`components/onboarding/plan/sheets/DateSheet`).
4. **Delete from the card:** the heading, the panel, the Timeline, the "Next payment" row, the
   "Add a spend" link and the "Update balance" button.
5. **Keep `PlanProCard` and move it to the TOP of Home, above the circle** (below the existing
   banners: update / promo / reminders-off). Owner: "we want people to click on it". Keep its
   audience and its Pro / trial logic exactly as today (plan accounts). Make it compact (one
   short headline and one button), so the circle is still fully visible WITHOUT scrolling on
   a small phone (375x667, iPhone SE class). Screenshot that size.
6. **Keep the "Improve your plan" row** (to `/money-plan`) as the single quiet row under the
   circle. Balance check-in stays reachable through the circle's balance row
   (`handleEditWallet` -> `requestBalanceCheckInOpen('home_balance')`).
7. **Remove retention-plan S4:** `setPlanCheckInDue` hides the "Add expense" "+" until a plan
   student checks in. The card that justified it is gone, so the "+" is always visible. Keep
   `'plan_card'` in `balanceCheckInOpened`'s source union so nothing else breaks. List every
   analytics event you stop emitting (PostHog dashboards read some).
8. **i18n:** strings are source-keyed plain English (no template literals), wired into
   `autoStrings.ts`, eight languages including Arabic (RTL). Remove strings only the deleted
   card used. The guard `i18nFeatureModuleGenericKeys` must stay green.
9. **Tests.** Update or delete `__tests__/planWeekCardCheckIn.test.tsx`,
   `planHomeSectionCheckInDue.test.tsx`, `dashboardEditMode.test.tsx` (and
   `homeActivationI18n.test.ts` if affected). Add tests for: the Pro card renders above the
   circle; the circle renders for a plan account; circle number equals `plan.daily` when no
   budget exists; shortfall / expired / error states; widget-vs-circle parity; a non-plan
   account's dashboard is unchanged.

## Where to work (read carefully)
- Build 143 (2.3.1, in App Review) ships from `release/2.3.1-all`, so this change goes out as
  an OTA on runtime 2.3.1 after 2.3.1 is released. Base on that lineage.
- Another Codex session is building "safe-to-spend plans" in
  `/Users/ammad/Downloads/Projects/STASH_AI-sts-plans` (branch `feat/sts-day-plans`, off
  `release/2.3.1-all`, UNCOMMITTED). It edits `app/(tabs)/index.tsx` and
  `components/BalanceHeader.tsx`, the same files you need. **Never run two sessions on those
  files at once.** Work in that same worktree AFTER that task is finished, and do not
  overwrite or revert its work.
- Because both changes will sit uncommitted in one tree, before you start run
  `git diff > /tmp/before-plan-card.patch`, and when you finish write only your own changes to
  `/tmp/plan-card-to-ring.patch` (`git diff` between the two states, or a separate worktree
  if the other task has been committed). The owner must be able to separate them.

## Constraints
- JS/TS only. No change to `package.json`, `app.json`, plugins or native code (it must stay
  OTA-safe). No new dependencies.
- Never commit, push, publish or deploy. Never run bare `eas update`. Leave changes
  uncommitted.
- Gates: `npx tsc --noEmit`; eslint on changed files (macOS has no `mapfile`; use
  `tr '\n' '\0' | xargs -0 npx eslint`); full `npx jest`; run date logic under `TZ=`
  variants. Two suites already fail on origin/main because they are date-pinned:
  `giveawayHubScreen`, `onboardingOfferStep`. Do not "fix" those here.
- Simulator: use a dedicated simulator. Never sign out the shared demo account (simulator
  sign-out is global). Screenshot (a) a plan account, (b) a non-plan account (must look as it
  does today), (c) shortfall, (d) expired, (e) offline/error, (f) the 375x667 size with the
  Pro card on top.

## Done means
- On every account Home shows the circle; no "at a glance" card anywhere.
- The Pro card is at the top and the circle is still fully visible on a small phone.
- Circle number = the plan's daily number for a plan account, and the widget matches.
- All gates green (apart from the two known date-pinned suites).

## Report back
Files changed; how the plan number reaches the circle; the precedence rule; anything you
dropped; events no longer emitted; the patch path; screenshots.
