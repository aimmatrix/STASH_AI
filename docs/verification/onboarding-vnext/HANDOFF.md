# Onboarding vNext — HANDOFF

For Ammad. Status: a local candidate on its own branch, built and checked on iOS simulators.
**Nothing has been pushed, merged, deployed, migrated or published.** No production account was created and no production data was written.

## What is implemented

- **New onboarding (vNext)**: Welcome → Money → Date → Bills → Your plan → Save, then straight to Home (no username/offer/bank/reminder steps in between).
  - Money accepts 0, has a "My account is overdrawn" switch, and an optional "Keep money outside this plan" reserve.
  - Date uses an accessible calendar with a "Before bills: about £X a day" preview. "I don't know yet" sets a 4-week period.
  - Bills come as Rent / Bills / Subscriptions / Other payment rows. Each has an amount (or "Not sure yet"), a typical GBP estimate clearly labelled as one, a due date and an optional monthly repeat. You can also choose "Nothing due before …", "I'll add bills later", or "Find bills from a statement".
  - Your plan shows one outcome: positive, estimated, before remaining bills, zero, or shortfall. Every number comes from the same `computePlan` that Save and Home use, plus a "How it's worked out" sheet.
  - Save says "Keep your plan." with an unsaved summary. Signup, recovery, codes and referral are the existing paths.
- **Home first use** (vNext accounts, first 7 days): one card in the next-step slot, under the number. It offers "Scan bank screenshot" when online with scans available. While scan access is still being checked, it says so and promises no count. When offline or out of free scans, it offers "Enter an expense".
  - After a save it reports what changed, then offers an inline daily-reminder choice with the time visible.
  - The scan-gift popup, the automatic pre-prompt and the default reminder are held back while the card is up.
  - The Pro `PromoBanner` stays above the number, as before.
- **Scanner first-use reconciliation** (`/scan-expenses?from=first_use`):
  - Rows before the balance anchor are saved as balance-neutral history.
  - Rows after it are normal expenses.
  - Rows on the anchor day are asked about once.
  - No double subtraction.
- **Home number for vNext plans**: carries its qualifier ("Includes estimated bills" / "Before remaining bills" / short), with no flash of the cash figure while loading.

Design: `DESIGN.md`. Decisions: `DECISIONS.md` (D1–D15; D15 = the independent review's nine findings, all fixed with tests). Baseline: `BASELINE.md`. Evidence: `QA.md`.

## Where

| | |
|---|---|
| Worktree | `/Users/ammad/Downloads/Projects/stash-wt-onboarding-vnext` |
| Branch | `feat/onboarding-vnext` (base `origin/main` @ `3edfb2c4`) |
| Commit | one local commit on `feat/onboarding-vnext`, **not pushed**. The branch tracks `origin/main`; when it's time for a PR, push explicitly with `-u origin feat/onboarding-vnext`, never a bare `git push`. The copied reference docs in the worktree are untracked and not part of it |
| Shared checkout | `STASH_AI-main` was not reset or switched. One addition: a launch configuration called "Onboarding vNext Metro" in its `.claude/launch.json`, which already had local edits. Remove that entry if you don't want it |

Inspect the change:

```bash
git -C /Users/ammad/Downloads/Projects/stash-wt-onboarding-vnext show --stat HEAD
```

## How to run it

The worktree has its own `node_modules` (`npm ci`; the shared checkout's install lacks `react-native-webview`) and a copy of the shared `.env` (gitignored, never committed).

1. Start Metro from the worktree, either with the app's preview "Onboarding vNext Metro" or with this:

```bash
cd /Users/ammad/Downloads/Projects/stash-wt-onboarding-vnext && npx expo start --dev-client --clear --port 8113
```

2. Use the isolated simulators created for this work. They hold no account:
   - **STASH-vnext SE**: `9CC0AB8F-8456-4157-840A-73231ED17FD5`
   - **STASH-vnext 17**: `3C21F142-A3D4-4F58-A6EF-C3F2719E10C0`

   Both already have the development client (build 150) installed. Do **not** use the shared `iPhone 17` simulator (`D127E655…`): it may hold the production demo account.

```bash
xcrun simctl boot 9CC0AB8F-8456-4157-840A-73231ED17FD5 && open -a Simulator
```

```bash
xcrun simctl openurl 9CC0AB8F-8456-4157-840A-73231ED17FD5 "exp+stash-ai://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8113"
```

3. On Welcome (development builds only) the **Dev flow** row offers:
   - **New**: start a fresh vNext draft.
   - **Swipe** / **Questions**: start a fresh draft on today's flows, for comparison.
   - **Preview**: the signed-in states with synthetic data: Home card modes, scanner question, save summaries, reminder sheet.

   The row renders nothing outside `__DEV__`.

**Reset.** Choosing a Dev flow chip starts a new draft. For a clean slate, uninstall the app from the isolated simulator and reinstall it. The relevant AsyncStorage keys:
- `plan_draft_v1`: the draft
- `dev_onboarding_flow_v1`: the dev choice
- `plan_home_v1`: the saved-plan marker
- `first_use_v1:<userId>`: Home first-use state

**Reproduce states** (all synthetic):
- Positive: 500 available, 100 kept, date 7 days out, Rent 250 with a date.
- Estimated: 1 200 available, Rent 650 with no date, then Bills using the typical £84.
- Shortfall: Rent 600 against 500 available.
- Before remaining bills: "I'll add bills later".
- Sign-in failure: "Continue with Apple" on the simulator (it has no Apple ID), then Close.

## Flags and selection

- Fresh drafts choose their flow in this order:
  1. The `__DEV__` override (AsyncStorage `dev_onboarding_flow_v1`).
  2. `featureFlags.onboardingVNext` (default **false**, deliberately not wired to any env var, so no build can switch it on by accident).
  3. The existing swipe/Questions logic.
- A resumed draft keeps the flow it started on.
- **The production default is unchanged.** A fresh install opens the swipe flow (`p17-00-default-swipe.png`).
- Turning vNext on for real users needs a code change to how the flag is set (for example, wiring it to remote config), plus a release.

## Compatibility

- **Draft**: vNext uses only existing screen names and keeps the old `payments`/`paymentsMode` in sync. An older bundle that resumes a vNext draft continues it in the Questions flow with the same balance, date and bills.
- **Backend**: no new RPCs and no edge-function changes. `supabase/migrations/20261023130000_weekly_plans_vnext_fields.sql` (nullable `onboarding_flow`, `bills_unknown default false`) is **prepared, not applied**.
  - Until it is applied, the client retries without those columns (PGRST204/42703) and keeps them on the device. Numbers are identical either way; only the partial-bills qualifier is device-local.
  - Never apply it with `supabase db push` (see memory: 221 local migrations have no remote row).
- **Native**: no new native dependencies. `package.json`, `app.json`, `app.config.js` and `eas.json` are unchanged. The JS uses modules already in the base runtime (datetimepicker, netinfo, haptics, reanimated, apple-authentication).

## Shared code touched (legacy flows feel these)

- The plan `MonthGrid` now gives days spoken labels; the ISO key moved to `testID` `plan-day-<iso>`.
- `DateSheet` says Today/Tomorrow instead of "in 0 days".
- Timeline axis labels are capped at large text sizes.
- The vNext `StageHeader` mirrors for Arabic (vNext only).
- `SavePlanScreen`:
  - It takes an optional title, summary and draft-kept/offline props.
  - A social sign-in failure no longer shows the provider's raw, untranslated message under the translated line.
  - Two now-unused strings were removed from `onboardingSpendStrings.ts`.
- `computePlan` takes an optional `currencyCode` (vNext only). Without it, results are byte-identical. With it, sums use the currency's minor unit and the daily is floored to two decimals.
- `useDashboardData`'s recent feed also selects `type, source`, so Home can tell a logged expense from a balance adjustment or a pot move. Both are additive fields on `Transaction`.
- `scanTransactions` gains an opt-in `alreadyCountedIds`.
- `homeNextStep` adds a `first_money_action` candidate.

Each of these has a test (QA.md), except the Arabic header mirroring, which has a native capture (`se-63`).

## Known limitations

- **Not verified natively**: signed-in Home, a real screenshot scan, reminder permission, Google and email sign-up, and Android. Reaching any of them needs an account on the production backend. They are covered by integration tests and the dev preview (QA.md).
- **Translations** (ar, de, fr, es, it, nl, tr; 182 vNext sources) are a first pass written during the build. They need a native speaker's review before release.
- **Analytics**:
  - Additive properties: `outcome`, `plan_result`, `bills_state`, `has_reserve`, `extra`, plus `flow_version v9_vnext` and `entry_point/log_sheet_entry first_use`.
  - These are carried on legacy `onboarding_*` events. The catalogue's `LEGACY_CHANGED` list is pinned by `analyticsCatalogue.test.ts`, so they are **not** recorded there yet. Decide whether to add catalogue rows; no private amounts are sent.
- **Estimate wording**: an undated bill with an entered amount is counted once "to be safe" and listed under "Includes estimated bills" (its timing is the estimate). Usability sessions should check whether people read that correctly.
- **Copy**: "Save current picture" on shortfall/zero comes from the brief. Worth checking in sessions.
- **OMR** amounts display at two decimals in the plan screens (like the existing plan UI). The maths keeps three. The daily is floored to two decimals, so it is never shown rounded up.
- **Arabic**: all copy is translated and the stage header is mirrored. Layouts are otherwise left-to-right, as everywhere else in the app (it doesn't force RTL). Money uses Arabic-Indic digits in the monospaced face while dates and day counts use Western digits; this needs native review.
- **First-use scan anchor**: the moment the balance was typed lives on the device that saved the plan. On another device, or before this build, the anchor falls back to the plan's save time.
- **Each anchor read waits at most 8 s**, after which this phone's copy is used. If the check-in read times out, a check-in made on another device can be missed, and a few rows could then be treated as new spending.

## Release prerequisites (not started)

1. Review and merge through a PR. Rebase onto the then-current `origin/main` first; check that `app/(tabs)/index.tsx` and `PlanOnboardingFlow.tsx` have not moved under you.
2. A native review of the seven translations.
3. Decide on analytics catalogue rows; decide whether and when to apply the migration (via the normal migration process, never `db push`).
4. Run Android and a signed-in device pass, using a test account on a non-production backend, or an account you choose.
5. Formative usability sessions (script below).
6. Any OTA follows `docs/deploy/ota-safety.md`:
   - Use `npm run ota:prepare` / `npm run ota:publish`, and `npm run test:release`.
   - The served manifest commit must be an ancestor of HEAD.
   - The runtime must be compatible, and the candidate must be tested on a compatible release device.
   - Even with all that, the flag stays off unless separately decided.

## Housekeeping after review

- Stop Metro on port 8113.
- Optionally delete the two `STASH-vnext` simulators.
- Remove the launch entry from the shared checkout.
- The worktree's `.env` copy is gitignored; delete it along with the worktree when done.

## Formative usability script (for Ammad to run; nobody has been contacted)

With consent, five people/scenarios: payday, irregular income, shortfall, non-GBP, screenshot reluctance. Synthetic figures are fine. Ask without naming buttons:

1. "Work out what you can spend until you next get money."
2. "Tell me what this number includes and what Stash is still assuming."
3. "Keep the plan so you can return tomorrow."
4. "Add these recent bank-app transactions."
5. "What would you come back here to do tomorrow?"

Record hesitation, first wrong turn, recovery, completion and explanation. Target: four of five complete and explain unaided (a design acceptance bar, not statistical proof).
