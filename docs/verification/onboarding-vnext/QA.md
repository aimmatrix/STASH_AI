# Onboarding vNext — QA

Evidence for the candidate on `feat/onboarding-vnext` (worktree `/Users/ammad/Downloads/Projects/stash-wt-onboarding-vnext`).
All data is synthetic. No production account was created, no production write was made, nothing was published.

Screenshots: `docs/verification/onboarding-vnext/screenshots/` (`se-*` = iPhone SE 3rd gen 375×667 pt, `p17-*` = iPhone 17 402×874 pt; isolated iOS simulators running this worktree's JS through Metro on port 8113 in the development client).
Walkthrough: `screenshots/walkthrough-se.mp4` (48 s, SE): Welcome → Money → Date → Bills (rent typed, Bills left without an amount) → "Before remaining bills" reveal with Save my estimate / Add bills.

**Index**
- **Small-screen walkthrough:**
  - `se-01` Welcome
  - `se-02` Money empty
  - `se-03` Money error
  - `se-04` Money filled with reserve
  - `se-05` overdrawn
  - `se-06` reserve over balance
  - `se-07` Date error
  - `se-08` 4-week period
  - `se-09` date picked + preview
  - `se-10` Bills resumed after app kill
  - `se-12` bill expanded
  - `se-13` due-date sheet
  - `se-14/15` estimated reveal
  - `se-16/17` bill collapsed/dated
  - `se-18` positive reveal
  - `se-19/20` shortfall
  - `se-21` bills later
  - `se-22` how-it's-worked-out
  - `se-23` Save
  - `se-24/25` Apple failure + recovery
  - `se-26` partial reveal
  - `se-27` overdrawn shortfall reveal
- `se-30…35` dev preview: Home card modes, scanner question, save summaries, reminder sheet
- `se-40…44` Accessibility XXXL text
- `se-50/51` Reduce Motion A/B
- `se-61` OMR reveal
- `se-62…64` Arabic
- `p17-00` fresh install opens on the swipe default
- `p17-01…08` vNext on iPhone 17, including the keyboard

Screens captured before a later fix are noted where it matters:
- `se-10/16/17/19` show the old stray divider above the first bill (fixed: `se-12`).
- `se-62` shows the stage header before RTL mirroring (fixed: `se-63`).

## Commands and results (final source)

| Check | Command (from the worktree) | Result |
|---|---|---|
| Types | `npx tsc --noEmit` | exit 0 |
| Lint, changed source files | ``{ git diff --name-only; git ls-files --others --exclude-standard; } \| grep -E '\.(ts\|tsx\|js)$' \| grep -v '^__tests__/' \| tr '\n' '\0' \| xargs -0 npx eslint`` | 0 errors. The only warnings are 5 in `hooks/useDashboardData.ts`; the same 5 exist on base (unused imports and `Array<T>` on lines this change does not touch) |
| Lint, changed test files | same, `__tests__/` only | 0 errors. Modified tests carry exactly their base warnings (17 `import/first`, 10 `no-require-imports`). New tests use the repo's `jest.mock`-before-import pattern (`import/first`) |
| Full jest | `npx jest --silent` | see "Final full run" below |
| The 17 affected suites | `npx jest <suites below>` | 2 177 / 2 177 pass |

**Final full run** (after every fix, `npx jest --silent`, exit 1 because of the base failure):
- 1 043 / 1 044 suites (1 skipped) and 31 431 tests pass (54 skipped).
- The only failure is `__tests__/storeBilledI18n.test.ts`, which fails identically on the untouched base (BASELINE.md: "via {store}" not rendered through `translateUiString`). It is unrelated to this change.

Under load (Metro + two simulators), earlier full runs also showed timing failures in `expenseJourneyFaultInjection`, `summerLeaderboardScreen`, `plansStressLoad` and `splitNotifyRow`. All four pass in isolation and in the final runs.

### Suites added or changed

| Suite | Tests | Covers |
|---|---|---|
| `planBills.test.ts` (new) | 27 | bill occurrences, monthly clamps, undated/unpriced bills, bills-state enum, minor units, reserve (incl. 3-decimal reserve kept to its 2-decimal column), overdrawn, date problems incl. the clock change, outcome kinds, retune on currency change |
| `onboardingVNextFlow.test.tsx` (new) | 22 | flow selection, the journey with one shared number, save paths, sign-in failure, statement rescan, draft compatibility — breakdown below |
| `planPersistVNext.test.ts` (new) | 11 | what save writes, estimate rows, edge cases, retry safety, the migration adapter — breakdown below |
| `firstUseScan.test.ts` (new) | 11 | anchor choice (stated balance vs save vs later check-in), before/same-day/after split, the unanswered question blocks save, slow server read settles on the phone's marker, never another account's marker |
| `scanFirstUseAnchor.test.tsx` (new) | 2 | scanner screen in first-use mode: Save off while the anchor loads, older rows passed as already counted; "Scan more" re-reads the anchor (proven to fail without the fix) |
| `firstUseHome.test.tsx` (new) | 19 | eligibility window, modes (scan/checking/offline/no scans/done), offline cold start, manual action counted once, `countLoggedSince` (only real expenses), reminder ask, dismissal, analytics once |
| `onboardingVNextUnits.test.ts` (new) | 8 | flow selection precedence and dev-only override, recovery adapter before/after the migration (and a re-saved plan not inheriting stale extras), minor units: 2-decimal unchanged, 3-decimal sums with the daily floored to two decimals |
| `onboardingVNextI18n.test.ts` (new) | 1 278 | every vNext source translated in 7 languages with matching placeholders, rendered by an owning file, no untranslatable literal, no "Done" button |
| `usePlanWeek.test.ts` (+1) | 38 | Home's "before remaining bills" holds until a bill is added on Home |
| `applyScannedTransactions.test.ts` (+4) | 37 | `alreadyCountedIds` → `statement_import`, no wallet/account move, no round-up, queued offline path |
| Pins updated: `homeNextStep`, `loggingReminder`, `planFlowWiring`, `swipeLiveContracts` | 15 / 59 / 33 / 22 | slot priority, vNext reminder default, wiring pins, the `'home'` handoff calls `handleComplete` |
| `planHomeDateSheet.test.tsx` (+1, 2 updated) | 4 | spoken day labels (not ISO), Today/Tomorrow, Arabic calendar |
| `planSwipeFlow.test.tsx` (1 updated) | 48 | legacy swipe flow unchanged with the new day `testID` |
| `onboardingSpendI18n.test.ts` (unchanged) | 543 | still green after two strings the save screen no longer renders were removed |

**`onboardingVNextFlow.test.tsx` covers:**
- Selection: the default stays swipe; the dev override; the flag; resumed drafts keep their flow.
- The journey with one shared number, and Back keeps answers.
- The balance moment is recorded.
- Save for a new account, an already-onboarded account, and a failure followed by a retry.
- Apple sign-in failure keeps answers and shows one translated line.
- A statement rescan never duplicates an edited bill, and ids stay valid (proven to fail without the fix).
- Draft compatibility.

**`planPersistVNext.test.ts` covers:**
- What save writes: balance, reserve, dated bills, profile last.
- Estimate and undated rows; a past-dated estimate is saved as due today.
- An overdrawn balance is never clamped.
- A chosen period is not saved as a payday.
- It refuses unsaveable states, and an already-onboarded account gets no write.
- A retry adds no second Starting Balance.
- When the balance was stated is kept, never later than the save.
- The vNext columns are dropped while missing and written once migrated.

## Requirement → evidence

| Area | Scenario | Evidence | Status |
|---|---|---|---|
| Main journey | Welcome → Money → Date → Bills → Your plan → Save, one number throughout | flow test (b); native `p17-01…08`, `se-04, se-09, se-12, se-18, se-23`; walkthrough | ✅ |
| | Genuine zero / nothing left | `planBills.test.ts` (zero), save-summary preview `se-33` | ✅ (tests + preview) |
| | No bills ("Nothing due before …") | `planBills.test.ts`, flow test (c), native `se-61` | ✅ |
| | Bills later / unknown → "Before remaining bills" | native `se-21`, `se-22` | ✅ |
| | Partial (one bill without an amount) → "Not included yet: Bills" | native `se-26`, walkthrough | ✅ |
| | Estimated (typical GBP figure; an undated bill counted to be safe) | native `se-14`, `p17-06`, `p17-07` | ✅ |
| | Shortfall ("£200 short for the bills and money kept aside"; Review bills / Save current picture) | native `se-19`, `se-20` | ✅ |
| Inputs | Empty/invalid balance, overdrawn ("£750 short: your account is overdrawn"), reserve over balance (error above the field so the footer can't hide it), no date chosen, 4-week period | native `se-02, se-03, se-05, se-06, se-07, se-08, se-27` | ✅ |
| Draft recovery | App killed on Bills → reopened on Bills with answers | native `se-10` (after an unplanned app quit) | ✅ |
| | Back keeps answers; legacy/older-bundle drafts; malformed bill; unknown screen; expired date | flow test (b), compatibility block; `planBills` date problems | ✅ (tests) |
| Money/dates | Minor units, rounding down, reserve, monthly repeat, due today/end, clock change | `planBills`, `onboardingVNextUnits`. Native maths checks below the table | ✅ |
| Signup | Apple failure → answers kept, one translated line, "Try Apple again" / "Use a different method" | native `se-25` (simulator with no Apple ID); flow test | ✅ |
| | Apple cancel | `AuthContext` returns no error for `ERR_REQUEST_CANCELED` → nothing shown (source) | ✅ (source) |
| | Google, email confirmation after restart, account exists | existing SavePlanScreen paths unchanged; not exercised natively (would create a production account) | ⚠️ not native |
| | Already-onboarded account | flow test (d), `planPersistVNext` | ✅ (tests) |
| Save | Failure keeps the draft and retries; double tap; offline line | flow test (d), `planPersistVNext.test.ts`; existing single-flight save | ✅ (tests) |
| Home continuity | Card modes, saved notice, reminder ask, done states, offline cold start | `firstUseHome.test.tsx`; dev preview `se-30…se-35` (real components, synthetic props, not the live Home) | ⚠️ live Home not native |
| | Same number as the reveal (past estimates, 3-decimal reserve/daily) | `planPersistVNext`, `planBills`, `onboardingVNextUnits` (review findings 6) | ✅ (tests) |
| | Qualifier lifecycle ("before remaining bills" until a bill is added on Home) | `usePlanWeek.test.ts` | ✅ (test) |
| | Pro CTA stays above the card | source order (DECISIONS D9) + `homeNextStep.test.ts` | ✅ (source/test) |
| Scan | Before/same-day/after reconciliation; save blocked until answered and while the anchor loads; re-anchored after "Scan more" | `firstUseScan`, `scanFirstUseAnchor`, `applyScannedTransactions`; anchor card preview `se-33` | ⚠️ no real screenshot scanned natively |
| | Quota/entitlement | the scanner's own access gate is unchanged (checking mode only opens the scanner) | ✅ (source) |
| Offline logging | Card offline mode → Enter an expense (existing Quick Expense offline queue) | `firstUseHome.test.tsx`; preview `se-31` | ⚠️ not native |
| Notifications | Reminder sheet with visible time, Change time, Set reminder / Cancel; permission result tracked; denied → Settings; auto asks held while the card may show | `firstUseHome`, `loggingReminder`; native `se-34`, `se-35` | ⚠️ permission prompt not exercised natively |
| Offers/codes | Pro route user-initiated only; "Have a code?" on Save; referral redemption on `handleComplete` | flow test (d), `swipeLiveContracts`; native `se-23`, `p17-08` | ✅ (no purchase made) |
| Accessibility | Largest text (AX XXXL) | native `se-40…se-44` after fixes (D13) | ✅ |
| | Keyboard: one Done, button above the pad, heading stays visible | native `p17-02`, `p17-05` | ✅ |
| | Reduce Motion | native A/B: `se-50` (on: final state 50 ms after mount) vs `se-51` (off: mid-animation) | ✅ |
| | Screen-reader labels | accessibility tree reads correctly. See below the table | ✅ (tree, no VoiceOver audio) |
| | Arabic (device language) | native `se-62…64`: translated throughout, stage header mirrored. Layout otherwise unmirrored, like the rest of the app (no forced RTL) | ⚠️ partial |
| | Other currency (OMR, 3 decimals) | native `se-61` | ✅ |
| Experiment/compat | Flag off by default; fresh install opens on swipe | native `p17-00-default-swipe`; flow test (a) | ✅ |
| | Old backend schema (columns missing) | `planPersistVNext` adapter tests | ✅ (test) |

**Native maths checks** (Money/dates row):
- (500 − 100 − 250) / 7 = £21.42
- 1 200 / 14 = £85.71
- (1 200 − 734) / 14 = £33.28
- 250 / 28 = £8.92
- OMR 100.555 / 7 = 14.365, shown floored as 14.36

**Accessibility tree** (Screen-reader labels row):
- The stage reads "Your money, step 1 of 3".
- Checkbox and radio states are announced.
- Calendar days are spoken as dates.
- The plan picture is one image label.

**OMR** (`se-61`):
- The currency chosen on Welcome is kept.
- The daily is floored to 14.36.
- Balances still display at two decimals (100.555 → 100.56): display only, the maths uses three.

## Fixes made during the native pass and the review (all re-checked)

**Native pass** (DECISIONS D11–D14):
- Duplicate keyboard Done (React Native's toolbar).
- Footer inset with the keyboard up.
- Empty money bar.
- Calendar pushed below the fold on SE.
- "Bills £0" while unanswered.
- "Left to spend" shown before bills were asked.
- Stray divider on the bill card.
- Monospaced placeholder.
- Tiles breaking words at AX XXXL.
- Header wrapping to three lines.
- Timeline labels overlapping.
- Calendar days read as ISO.
- "in 0 days".
- Raw provider error under the sign-in failure line.
- Reserve error hidden by the footer.
- Dev flow restart dropping the chosen currency.
- Arabic header pointing Back the wrong way.

**Independent review** (DECISIONS D15): nine findings, all fixed with tests.
- The scan anchor's time; re-anchoring on "Scan more"; Save while the anchor loads.
- Non-expense rows counted as first use.
- Prompts racing the card.
- Home/reveal number drift.
- A qualifier that never cleared.
- Statement bill ids.
- The offline cold start.

## Not verified (and why)

- **Signed-in Home, a real scan, real reminder permission, offline Quick Expense on a device**:
  - Reaching any of them natively needs an account, and creating one would write to the production Supabase project.
  - They are covered by integration tests and the `__DEV__` preview harness, which shows the real components with synthetic props, not the live Home wiring.
- **Google and email sign-up natively**: same reason. Apple was exercised only to its failure path (the simulator has no Apple ID).
- **Android**: no emulator run. The code paths are cross-platform, but the keyboard Done row and `KeyboardAvoidingView 'height'` behaviour are unverified there.
- **VoiceOver audio; full RTL mirroring; Dynamic Type mid-sizes**: only default size and AX XXXL were captured.
- **Real usability sessions**: script in HANDOFF.md; none run.
- **Live analytics**: no PostHog reads or writes were made; the additive props are unit-tested only.
