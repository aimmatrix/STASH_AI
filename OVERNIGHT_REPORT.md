# Overnight report — RUN 20261001-0131

BASE = origin/main @ 9e5f427640973544667e23e81a0aee101c8091e6
(release/2.3.1-all e36add18 is 36 commits ahead and ships next; see the conflict check in step 3 below.)

## 1. Swipe onboarding variant — ⚠️ built, gate green, last 2 review findings fixed but not re-reviewed

**Review:** Codex ran the 3 passes the workflow allows; none returned `approve`. Every finding was checked against the code, found genuine, and fixed:
- **Pass 1:**
  - One statement row wiped every estimate of its kind.
  - A chosen due date was scheduled backwards.
  - Dates were saved that the user never saw.
- **Pass 2:**
  - One statement bill lowered every month's estimate.
  - Undated rent could be counted once when due twice → we now ask the due date.
- **Pass 3** (fixed after the last pass, so **not re-reviewed by Codex**):
  - A resumed draft re-anchored rent on today and dropped a payment → the confirmed date is now a permanent anchor; overdue occurrences are kept.
  - Statement rent was projected monthly regardless of its frequency → rent now reconciles per month like bills; nothing is projected.

**Gate** (in the worktree):
- tsc: 0 errors.
- lint: 0 errors. 1 warning, which is pre-existing in `app/goal-chat/[id].tsx`.
- Full jest: 605/607 suites, 14314 tests pass. The 5 failures are pre-existing on base.
- I re-ran tsc and the 9 onboarding suites myself: 477/477 pass.
- `package.json` and the lockfile are unchanged.

**Size:** 16 tracked files changed (+699/−53) and 11 new files (lib/plan/swipeCards.ts, 4 UI files, strings, 4 test files). Flag off = the live flow is unchanged, and tests pin this.

- Worktree: `/Users/ammad/Downloads/Projects/STASH_AI-overnight-20261001-0131-1`
- Branch: `overnight/20261001-0131-1` (nothing committed)
- Off by default. Nothing changes for users until you switch it on.

### What it is
It is a port of the swipe game from the onboarding lab (stash-onboarding-lab), cut from 12 cards to **5**. It lives inside the existing plan onboarding as a branch, so sign-up, the offer ("the sale"), the reminder and `savePlan` are all reused unchanged.

Flow:
1. Welcome
2. Money in the bank (1 of 3)
3. Payday (2 of 3)
4. **5 swipe cards** (3 of 3)
5. **Anything else?**
6. Your number
7. Sign up → offer → reminder

The 5 cards each change the saved plan:

| Card | Kind | Saved as |
|---|---|---|
| 🏠 Rent (£529/mo default) | payment | planned payments. A YES asks **"When is it next due?"**, then repeats monthly up to payday |
| 💡 Bills & phone (£84/mo) | payment | same as Rent |
| 🛒 Food shopping (£146/mo) | spending | Food budget line, scaled to the plan length |
| 🚌 Getting around (£67/mo) | spending | Transport budget line |
| 🎉 Eating out & nights out (£110/mo) | spending | Entertainment budget line |

- Subscriptions are deliberately **not** a card, because the statement scan finds them. The goal question isn't a card either; it's never saved.
- **Swiping:** right = yes, left = no, or tap the ✕ / ✓ buttons under the card. There's a quiet Undo, haptics, and Reduce Motion is respected.
- **Hints:** "Students spend about £X" shows only in GBP. In other currencies, each YES asks for the amount on the next screen.
- **"Anything else?"** lists the YES lines, each tappable to edit. Payment lines show their due date and "estimate".
  - Two quiet rows: **Upload a bank statement** ("Finds subscriptions and checks your numbers"), which uses the existing scan unchanged, and **Add something else**.
  - One button: **See my number**.
- **Statement as a check:** subscriptions found are added.
  - A rent or bill found on the statement replaces our estimate **for that month only**. There's no double counting, and the screen says so in one line, e.g. "Your statement found £30 of bills due 12 Oct, so our estimate for that month is now £54."
  - A rescan restores the estimates.
- **Analytics:** events are stamped `flow_version = v7_swipe`. No new event names.

### How to switch it on
- **Simulator:** a `__DEV__`-only link **"Try swipe setup (dev)"** on the Welcome screen.
- **Any build:** set `STASH_SWIPE_ONBOARDING=1` at bundle time. This turns on flag `swipeOnboarding` in `app.config.js` / `lib/featureFlags.ts`.

### Not done tonight (needs you)
- **Simulator run.** Copying `.env` (Supabase keys) into the worktree was blocked by the permission classifier, so I couldn't start Metro for this worktree. Nothing was run on a simulator: layout and swipe feel are checked by tests only. To try it:
  1. `cp /Users/ammad/Downloads/Projects/STASH_AI-main/.env /Users/ammad/Downloads/Projects/STASH_AI-overnight-20261001-0131-1/.env`
  2. `cd /Users/ammad/Downloads/Projects/STASH_AI-overnight-20261001-0131-1 && npx expo start --dev-client --port 8100`
     Add `STASH_SWIPE_ONBOARDING=1` in front to skip the dev link.
  3. Use a **fresh** simulator so the app opens on onboarding. Don't sign out of the demo sim: sign-out is global. Run Metro from **this worktree only**, and don't press `r` in another Metro.
     - `xcrun simctl create "Swipe onboarding" "iPhone 17 Pro"` (prints a new UDID)
     - `xcrun simctl boot <UDID> && open -a Simulator`
     - `xcrun simctl install <UDID> /Users/ammad/Library/Developer/CoreSimulator/Devices/C18070D5-A4AF-4BA3-B34C-C85DC33DB43F/data/Containers/Bundle/Application/3E446A70-CBF4-45E7-839D-61C7347FB4DF/StashAI.app`
       That is the dev client from the iPhone 17 Pro sim, b111.
     - `xcrun simctl openurl <UDID> "stashai://expo-development-client/?url=http://localhost:8100"`
     - If b111 red-boxes on a native mismatch, build a fresh dev client from the worktree (Xcode / xcodebuild, with Sentry upload disabled).
  4. Stop at the sign-up screen unless you want a real account. The statement scan uses the one free scan on a prod anonymous user.

### Checked tonight beyond tests
- **iOS bundle:** `npx expo export --platform ios --dev` with the flag on builds cleanly. The swipe strings are in the bundle, so Reanimated and the gesture code compile.
- **What `monthly_budget` does after a swipe sign-up:**
  - savePlan writes a non-zero `monthly_budget` (budget lines + payments, e.g. £852), where today's plan users get 0.
  - **The dashboard's safe-to-spend hero is unaffected.** Plan users are `pay_frequency: irregular`, so they run in stretch mode, which ignores `monthly_budget` (`lib/safeToSpend.ts:532-580`).
  - What **does** change, the same as the dormant budget-builder path would: the forecast card's basis becomes "budget" (`lib/forecastCard.ts:339`), the dashboard's page naming switches (`hooks/useDashboardData.ts:981`), and category budgets exist. Worth a look on the sim after a test sign-up.

### Decisions I made (say if you want them changed)
- "Five important ones" = 5 swipe cards. Balance and payday stay as the two typed questions, because the plan can't work without them.
- The due-date question on Rent and Bills was added after review. Guessing the date either missed a second rent payment or, played safe, doubled rent for most monthly paydays. It costs one extra tap per YES on Rent or Bills.
- Spending lines are budget tracking limits; they don't change "your number". The hero number is still the app's own `computePlan`.
- The variant has no "what did you spend today" step, so first-transaction activation and the logging streak don't fire at onboarding. This is a trade-off against the activation hook.
- `savePlan` skips the "category lines must add up to what's left" check **for the swipe variant only**.

### Morning commands (in order)
1. Review:
   `git -C /Users/ammad/Downloads/Projects/STASH_AI-overnight-20261001-0131-1 status --short`
   then `git -C /Users/ammad/Downloads/Projects/STASH_AI-overnight-20261001-0131-1 diff 9e5f427640973544667e23e81a0aee101c8091e6`
   (11 new files are untracked; status shows them.)
2. Optional: run one more `~/.claude/bin/codex-adversarial-review --model gpt-6-sol --base 9e5f4276` from the worktree, to cover the pass-3 fixes.
3. Commit:
   `git -C /Users/ammad/Downloads/Projects/STASH_AI-overnight-20261001-0131-1 add -A && git -C /Users/ammad/Downloads/Projects/STASH_AI-overnight-20261001-0131-1 commit -m "feat(onboarding): dormant swipe variant: 5 cards + anything-else/statement step"`
   Do **not** commit `.env` if you copied it in for the sim. It is gitignored, but check `status` first.
4. Integrate: from the checkout it should land in, run `git merge overnight/20261001-0131-1`, then run the gate there.
   **On release/2.3.1-all (or a branch built on it), `PlanOnboardingFlow.tsx` WILL conflict.** I trial-applied it. `autoStrings.ts` and `analytics.ts` apply cleanly. Merging into main is clean.
5. Clean up, only after the merge succeeded:
   `git worktree remove /Users/ammad/Downloads/Projects/STASH_AI-overnight-20261001-0131-1 && git branch -d overnight/20261001-0131-1`

Nothing was committed, pushed, deployed or OTA'd. No database was touched.

### Follow-ups
- Statement `observed_spending` (food, transport etc. monthly averages) could also check the 3 spending cards. It isn't wired; the scan only feeds payments today.
- The default amounts are UK student averages (GBP). Other currencies type their own.
- Real-thumb swipe feel and small-screen (SE) fit are unchecked.
- 5 jest failures are pre-existing on base (`giveawayHubScreen` ×4, `onboardingOfferStep` ×1). They fail the same way at 9e5f4276.
- The Codex reviewer needs `--model gpt-6-sol`; the default `gpt-6.1-sol` errors on a ChatGPT account.
