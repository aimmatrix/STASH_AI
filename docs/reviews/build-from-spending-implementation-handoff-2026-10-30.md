# Build from spending: implementation handoff

**30 October 2026 · implements [the review and proposal](build-from-spending-review-and-proposal-2026-10-30.md)**

## Where the work is

| | |
| --- | --- |
| Worktree | `/Users/ammad/Downloads/Projects/stash-wt-build-spending` |
| Branch | `fix/build-from-spending-s1-s2` (new, from `origin/main` at `a8f359d2`). The original branch `feat/build-from-spending-commitments` was merged as PR aimmatrix/STASH_AI#197 at 14:55 UTC on 31 Oct; its history was not touched. |
| Base | `origin/main` at `a8f359d2` (fetched 31 Oct; that merge is the newest commit on main touching these files) |
| State | **S1 and S2 from "Re-review — 36dbc074" fixed and tested on `fix/build-from-spending-s1-s2`, plus a save-time check for the dashboard Rebalance pre-fill; committed locally, not pushed, no PR. Earlier work: implemented, stress-tested, reviewed four times; merged to main in PR #197. No OTA, no backend deploy, no production data touched.** |

The shared primary checkout (`STASH_AI-main`, `feat/monthly-paid-intro-399`, with its own uncommitted work) was not changed. The worktree's `node_modules` is a symlink to `stash-wt-ota-weekly`'s install.

## Independent review of PR #198 (31 Oct): four findings fixed

An independent read of the PR diff found four issues; each was confirmed in the code, reproduced by a test that fails without its fix, and fixed.

| Finding | Fix | Test |
| --- | --- | --- |
| **Medium: reading 36 months moved a re-filed bill into its old category.** Each bill's category is a majority vote over its matched payments, so a bill filed under Housing for years and under Bills lately was planned in Housing, while its payments came out of Bills. | New `rebalanceCommitmentsFromInputs` (lib/budgetInputs): bills are planned from the same 12 months Build reads, so both screens give a bill the same category; payments are also matched over the full history read, and `chargeIds` holds both, so older payments still leave the forecasts. This also keeps a 36-month amount-only ambiguity from un-matching a bill that the 12 months match. | `rebalanceSeasonalCommitments` "a bill re-filed from Housing to Bills eight months ago…" → Bills £150, Housing £0. |
| **Low: pennies of goal drift crossing a half showed a false changed line** (card £245.50 → form £246; £245.49 at Save → £245). | The proposal check measures the move on the unrounded fresh amount; the line, if any, still shows and fills whole amounts. | `rebalanceProposalSaveCheck` "pennies of drift across a half…" → saves, no review. |
| **Low: a goal that could not be converted hid an unresolved bill** (the refactor ran the goal need before the bill check). | The bill check runs first again; beside an unresolved bill a failed goal conversion leaves the need unknown, and an unknown need is not compared. | "a bill that cannot be checked beside a goal that cannot be converted…" → "Some bills need checking: Streaming…". |
| **Low: a rebuild with no learned spending left offered "→ £0" lines.** | An empty proposal is `empty`: the card hides (as before), the editor shows the failed-check card. | "a rebuild with no learned spending left…" → failed card, no £0 lines. |

Full Jest after these: 34,778 passed, 2 failed (the same pre-existing `attributionKeys` and `auditStorage`); `tsc` clean; ESLint 0 errors. Noted, not changed: the card and a Rebalance save read up to 36 months of history (sequential 1,000-row pages), so the check can take several seconds for bank-linked accounts.

## Rebalance pre-fill checked at save (31 Oct, after S1–S2)

**Problem (pre-existing, found while tracing S1).** The dashboard Rebalance card opens the editor with its proposal (`proposedCategoryLimits`); Save wrote it with no fresh read. The proposal is as old as the card's last refresh, which happens when the dashboard regains focus, not while it stays open, so a changed income, goal or bill since then was saved unseen.

**Fix.**
- `lib/rebalanceProposal.ts` (new): `buildRebalanceFromFreshData` is the card's build moved out of the component unchanged (server baselines, the shared loader over the forecasts' 36 months, matched bills, residual forecasts, goals need, `buildRestructureProposal`). It returns the proposal with a `RebalanceCheckState` (the budgets it was built against, income, goals need, over income, bills and goals covered, unresolved bills), or `unavailable` / `empty` / `unresolved` / `stale`. `rebalanceCheckChanges` compares two states with the suggestion check's tolerances.
- `BudgetRebalanceCard` builds with it (same reads, same order, stops when focus is lost) and passes the state as `onApply`'s third argument. The dashboard keeps it with the proposal and hands it to the editor as `proposalCheck`. The weekly report's "cap this category" uses the same handler with no state: it is the user's own figure and is not checked.
- `EditBudgetModal`: a proposal with `proposalCheck` is kept as `AppliedProposal` (same `limits` / `changed` / `inForm` rules as a suggestion, S1). While a line it changed still holds its amount, **every** Save builds the proposal again against the same budgets, with the income read fresh from the profile and goals read fresh (`loadPersonalGoals`), and shows the existing review card for: a moved line ("£X → £Y", Use updated limits / Keep mine), a changed income or goals need, a bill that cannot be checked, or a plan that newly does not fit or cover the bills or goals (the fresh proposal's own sentence). Accepting records the fresh state; a failed or impossible rebuild shows the existing "We couldn't check…" card with Save without checking. No new strings.

**Tests.** `__tests__/rebalanceProposalSaveCheck.test.tsx` (10, the real editor, pipeline, loader and restructure engine behind a fake Supabase; baselines from the server's `computeBaselines` + `attachSpendingForecasts`): nothing changed → one fresh read, saves the proposal; income £2,000 → £1,500 → no write, the income line, announced, Keep → saves; a new £120 council tax → "£X → £X+120", Use updated limits → saves it; a new dated goal → reviewed; an unconvertible bill → named; a failed read → no write, Save without checking writes; Keep then Save → no loop; every proposed line typed over → saves with no read; a pre-filled form without a check (weekly report cap) → saves with no read. With only the editor change reverted, 7 of the 10 fail (the fixture check and the two "no read" preservation cases pass). Card tests: `onApply` now asserted with its third argument. Related suites (55, including every stress suite): 2,681 passed. Full Jest suite: 1,120 suites passed, 1 skipped; 34,774 tests passed, 54 skipped, 2 failed, the same pre-existing `attributionKeys` and `auditStorage` failures. `tsc --noEmit` clean; ESLint 0 errors (the existing `require()` warning in `budgetRebalanceCard.test.tsx`).

**Changes on the dashboard.** The card's refresh is unchanged in reads and results; the card uses its props' income and goals as before. Saving a Rebalance proposal now shows "Checking your spending, bills and balances…" for one load (personality bundle, bills, up to 36 months of history, profile, goals).

**Limits.** The check rebuilds against the budgets saved when the card built the proposal; if the budgets were changed elsewhere meanwhile, that is not itself reported (the proposal's lines are still compared). After Use updated limits the banner above the form keeps the card's original explanation. Not checked on a device (same reasons as S1–S2): opening a proposal from the card, changing data, and seeing the review card at large text, in Arabic and with VoiceOver.

## Re-review S1–S2 (31 Oct, against `36dbc074`): two findings fixed

Review: `STASH_AI-main/docs/reviews/build-from-spending-code-review-2026-10-31.md`, section "Re-review — 36dbc074". Both reproduced on `origin/main` (`a8f359d2`, which contains `36dbc074`): the reviewer's S1 editor probe (`/tmp/budget-review36-ui`) wrote the budget, and the S2 calculation probe (`/tmp/budget-review36.cjs`) gave Bills **£260**. The new regressions were run against a clean `origin/main` in a scratch worktree: **25 of the 46 new or changed S1/S2 tests fail there** (15 of 32 in the save-check file, 10 of 14 in the seasonal file); every one that passes there is a preservation check (the engine's own forecast, a quarterly bill whose payment is in the recent months, a new bill, a cancelled bill, and the R1/R2 cases).

| Finding | Resolution | Regression tests |
| --- | --- | --- |
| **S1. P1 Accepting a warning let later changes through for ten minutes** | The `accepted: { at, form }` bypass is gone. `AppliedSuggestion` now keeps `inForm`: the amount the suggestion put in each changed line, or that a review left there (Use updated limits fills it; Keep keeps it). While any changed line still holds that amount the suggestion is in the form, and **every** Save loads income, goals, bills and balances again (`buildPlan`) and compares them with `check`, the state the user last saw or accepted (`planCheckChanges`). Accepting a review records that fresh state, never a time. So an unchanged accepted warning is not asked again (no loop), and any later change (income, goals, a new or worse shortfall, a bill that cannot be checked, an unreadable balance, a suggested line moving again) is shown before anything is written. A line kept after a review is compared with what the suggestion last said there, so it is asked about again only when the suggestion moves once more. A failed refresh records nothing: Save tries again, and **Save without checking** stays the deliberate way past. Typed-over lines stay the user's own; when every changed line is typed over, Save writes without a check, as before. | `buildFromSpendingSaveCheck.test.tsx` "S1" (16, real editor, loader and planner): **the review's exact case** (apply at £2,300, cash → £100, review the shortfall, Keep these limits, income → £900 with no field edited, Save → no write, "Your income is now £900.00 a month, not £2,300.00." plus the over-income note, the accepted shortfall not listed again, announced to VoiceOver; Keep these limits → one fresh read, one write); accepted warning unchanged → one read, saves; worse shortfall (£100 → £20), a new goal, an unconvertible bill, an unreadable balance → each reviewed, no write; refresh fails → no write twice, Save without checking → one write with no read; failed refresh then income change → reviewed; 11 minutes later unchanged → saves after a fresh read, changed → reviewed; every line typed over → saves with no read; two taps with a change → one read, one review, no write; two taps unchanged → one read, one write; Use updated limits then income change → reviewed; Use updated alone → one read, saves £180; Keep mine, council tax up again → "£150.00 → £200.00", Keep mine → saves £150 (no loop). |
| **S2. P2 Yearly bills with no recent payment entered Rebalance twice** | The card now matches bills over the **same history the server's forecasts learn from**: with any forecast among the baselines it reads 36 months (`forecastHistoryStart`), not 3. `residualSpendingForecasts` mirrors `attachSpendingForecasts` (up to 36 complete months; a month with counted spending **or pay** is observed) and returns a residual forecast only for categories holding a matched payment there, computed with those payments removed, so a seasonal category keeps its everyday season and loses only the bills. `buildRestructureProposal` takes a new `variableForecastsComplete`: true when the history read reached the forecasts' start (from `inputs.historyStart`). Per category: residual forecast if there is one; else, with bill payments in the recent months, the aligned average (as before); else the category's own forecast when the history was checked in full; **else, when it was not and the category holds a commitment, its recent average**: the explicit fallback, which holds none of the bill's payments, instead of a forecast that may. | `rebalanceSeasonalCommitments.test.ts` (14; server `computeBaselines` + `attachSpendingForecasts`, the real matcher, planner and engine): **the review's exact inputs** (seasonal £240, £20 a month, no recent charges, no residual) → **Bills £20** (was £260); a yearly-only category end to end → 4 payments matched over 36 months, £20; quarterly £90 → £30; yearly bill + £10 a month + an untracked £60 October boiler service → residual seasonal £70, Bills **£90** (was £330); new yearly bill, no payments → added on top (£70); price rise £200 → £240 → £20; yearly bill filed under Other → Other £0, Bills £20; cancelled bill no longer listed → £240 once, not twice; history read from January only → £20 via the fallback, Food keeps its forecast; the same with the boiler service → £30 (fallback, season not known); 36-month window and pay-only months; entries only for charged categories. `budgetRebalanceCard.test.tsx` (+2, real card): reads from 1 Oct 2023, passes `variableForecastsComplete: true`, Bills £20; a read that stopped short → `false`, still £20. |

**Preserved.** The reviewer's probe still gives Bills £150 for the rising bill (R3) and Subscriptions £25 for two Apple subscriptions (finding 3); `rebalanceForecastDecomposition.test.ts` (12) and `buildFromSpendingReview31Fixes.test.ts` still pass.

**Tests changed on purpose (S1 removes the skip-the-reload rule):**
- `buildFromSpendingSaveCheck.test.tsx` "keeping the limits after reading the income change…" and "keeping the monthly plan despite the shortfall…": Save after Keep these limits now makes one fresh read (was none) and still saves without a second review.
- `buildFromSpendingEditor.test.tsx` "keeping the reviewed limits…" and "right after Use updated limits…" (renamed "after Use updated limits, Save checks once more…"): one fresh read (was none), no review, same saved amounts.
- `rebalanceForecastDecomposition.test.ts`: a category with no bill payment no longer gets a residual entry (its own forecast stands); the helper passes `variableForecastsComplete` when its transactions are the forecast's whole history.
- The reviewer's harness copies of the two save-check tests above fail for the same reason (they assert no read); its S1 probe passes.

**Behaviour that ships with the next OTA (on top of PR #197):**
- **Editor.** Saving a form that still holds a suggestion now always shows "Checking your spending, bills and balances…" for the length of one load, including straight after Keep these limits, Keep mine or Use updated limits (before, those saved at once for ten minutes).
- **Rebalance card.** For Pro users whose baselines carry a forecast, each refresh reads up to 36 months of transactions (was about 4): typically a few thousand rows, at most 100 pages of 1,000. Proposals fall for users with yearly or quarterly bills in a seasonal forecast. A bill's category in Rebalance now comes from its payments over that longer history (Build uses 12 months), so a bill re-filed more than a year ago can be categorised differently in the two.

**Commits (31 Oct, branch `fix/build-from-spending-s1-s2`):** see the commit list in the final report of this session (code and tests, then this handoff).

**Files changed:** `components/EditBudgetModal.tsx`, `components/BudgetRebalanceCard.tsx`, `lib/budgetInputs.ts`, `lib/budgetRestructure.ts`; new `__tests__/rebalanceSeasonalCommitments.test.ts`; updated `__tests__/buildFromSpendingSaveCheck.test.tsx`, `__tests__/buildFromSpendingEditor.test.tsx`, `__tests__/budgetRebalanceCard.test.tsx`, `__tests__/rebalanceForecastDecomposition.test.ts`. No strings, translations, migrations or edge functions changed.

**Tests run (31 Oct, in the worktree):**
- New and changed: `buildFromSpendingSaveCheck` 32/32, `rebalanceSeasonalCommitments` 14/14, `rebalanceForecastDecomposition` 12/12, `budgetRebalanceCard` 31/31, `buildFromSpendingEditor` 18/18. Against `origin/main`: 25 of the 46 S1/S2 tests fail (see above).
- Reviewer's evidence: `/tmp/budget-review36-ui` S1 probe passes (its two copied pre-S1 tests fail on the intended extra read); `/tmp/budget-review36.cjs` gives Bills £20 for the yearly bill, £150 for the rising bill, £25 for the two Apple subscriptions.
- 54 related suites, **2,671 tests**: budget, editor, Rebalance, planner, loader, inventory, safe-to-spend, personality, i18n guards, screen overlay, and every suite in `__tests__/stress/` (charge matching, reconciliation, payment window, spending evidence, budget builder, personas, editor/card UI). All pass after the two editor tests above were updated.
- **Full Jest suite:** 1,119 suites passed, 1 skipped, 2 failed; 34,764 tests passed, 54 skipped, 2 failed. The two are `attributionKeys.test.ts` and `auditStorage.test.ts`, the same pre-existing failures as before; both fail identically on a clean `origin/main` (checked in a scratch worktree).
- `npx tsc --noEmit`: clean. ESLint on every changed file: 0 errors, 1 warning (the existing `require()` in a `jest.mock` factory in `budgetRebalanceCard.test.tsx`).

**Device checks still needed.** No isolated environment was available: Docker is not running (no local Supabase stack), no simulator is booted, and the shared simulators use the production demo account, so a balance or income change mid-edit cannot be staged without changing production data. On a device: the "Check before saving" card after an accepted review, at the largest Dynamic Type size with three lines (Save budget must stay reachable); Arabic right to left; VoiceOver reading it (the renderer test confirms the announcement); the "Checking…" line on a Save straight after Keep. No new UI or strings were added.

**Remaining after S1–S2.**
- ~~**Rebalance pre-fill is not checked at save.**~~ Done: see "Rebalance pre-fill checked at save".
- **Cancelled bills (outstanding 7) now matter for seasons too.** A yearly bill whose record is gone stays in its category's seasonal forecast. It is counted once (not twice), but it is still planned.
- **The fallback loses seasons.** When the history read did not reach the forecasts' start (a read cut at 100 pages, or no forecast-length history), a category holding a commitment plans its recent average, so seasonal everyday spending there is not planned. The card always asks for the full window, so this needs an unusually large account.
- **Client and server histories still differ slightly.** The server's forecast counts sample rows and raw foreign linked rows; the client's history drops both. The decomposition removes only payments the client can see.
- The dashboard Rebalance card still takes `monthlyIncome` and goals from its props when it builds the proposal (unchanged); the editor's save check reads both fresh and reports a difference.

## Re-review R1–R3 (31 Oct, against `5662b5c9`): three findings fixed

Review: `STASH_AI-main/docs/reviews/build-from-spending-code-review-2026-10-31.md`, section "Re-review — 5662b5c9". All three findings reproduced on `5662b5c9`: the reviewer's three editor probes (`/tmp/budget-rereview-ui`) failed their "no write before review" assertion, and the calculation probe (`/tmp/budget-rereview-31.cjs`) gave Bills **£170**. The new regression tests were also run against a clean checkout of `5662b5c9` (a temporary worktree in the session scratchpad): 24 of the 28 fail there, including every R1, R2 and R3 reproduction. The 4 that pass are preservation checks (a stale gross forecast, nothing changed at save, a shared/archived goal ignored, the engine's own £150 forecast).

| Finding | Resolution | Regression tests |
| --- | --- | --- |
| **R1. P1 Save's check used the income and goals from when the editor opened** | `loadBudgetBuildInputs` now reads `profiles.monthly_income` in the same profile read as payday and wallet (`BudgetBuildInputs.monthlyIncome`, `null` when the profile cannot be read). New `loadPersonalGoals` reads the user's own top-level goals (`select('*')` like the Goals tab, archived ones dropped, shared ones left to `personalGoalsMonthlyNeed`, which skips them) in parallel with the inputs; it throws on a failed read. The editor's `buildPlan` uses only these. An unreadable income or goal list throws, so Get suggestions shows the failed note and Save's check shows its existing "We couldn't check…" card with Save again / Save without checking. Nothing falls back to the old figures. The footer's "of £X income" line follows the income the plan used. The `goals` prop stays, only to make a waiting preview stale when the dashboard's goals change. | `buildFromSpendingSaveCheck.test.tsx` "R1" (real editor, loader and planner): apply at £2,300, profile income → £900, Save → **no write**, "Check before saving", "Your income is now £900.00 a month, not £2,300.00.", the over-income explanation, form unchanged, footer shows £900; Keep these limits → one save, no second reload; a new dated goal → no write, "Your goals now need £19x/£20x a month, not £0.00." plus the changed Savings line; shared and archived goals → no review; profile read fails → failed card, no write; goals read fails → failed card, no write; Get suggestions after the income changed → plans at £900 (over income, nothing to apply). |
| **R2. P1 The check compared limits only** | A suggestion now keeps what its checks concluded (`PlanCheckState` in `lib/budgetPlan.ts`: status, income, goals need, unresolved bills, whether the balance was known, the shortfall before payday). Save compares a fresh plan's state with it (`planCheckChanges`): a changed income; a goals need moved by at least one unit and 5% (it drifts by pence a day); a plan that no longer fits; a newly unresolved required bill; a balance that could be read and now cannot; a shortfall that is new, earlier or bigger by more than one unit and 5%. Improvements need no review. Any of them, or a changed suggested line, stops the save and shows the review card. With no changed limits the card is headed **Check before saving**, says "Nothing is saved yet. Keep these limits, or change them first.", lists each consequence in plain words (the fresh plan's own shortfall line, "Some bills need checking: …", or "We couldn't read your balance just now, so the bills due before payday aren't checked. Tap Save budget to try again."), and offers one neutral **Keep these limits**. Save budget stays the only filled button. Accepting (Keep these limits, Keep mine or Use updated limits) records the fresh state as the yardstick and `accepted: { at, form }`. The next Save writes straight away while the form is unchanged and the acceptance is under 10 minutes old. After an edit or 10 minutes, Save checks again **against what was accepted**: the same warning is not raised again (no loop), and a different, later change is reviewed. Typed-over lines are never touched. | `buildFromSpendingSaveCheck.test.tsx` "R2": cash £3,000 → £100 → no write, "Short by £… on …: Flat payment is due before payday.", no Use updated limits, Bills still 150; Keep these limits → one save, no reload; bank accounts read fails → no write, balance-unchecked line; read restored, Save → checks and saves; a EUR subscription with no rate appears → no write, "Some bills need checking: Streaming…"; Food typed 260 survives the review and is saved; accepted shortfall, then an edit and income → £2,000 → reviewed again with only the income line; accepted shortfall, edit, Save → one check, saves (no loop); acceptance 11 minutes old → checked again, saves; nothing changed → saves without a review. |
| **R3. P2 Rebalance took a historical bill average out of a forecast** | `buildRestructureProposal` no longer subtracts the bills' average from a forecast. For a category holding matched bill payments, the spending besides them is either a **residual forecast** (new `residualSpendingForecasts` in `lib/budgetInputs`: each category's monthly totals with the matched payments set to zero, over the same complete months the baselines and `commitmentChargesByCategory` use, through the same `forecastMonthlySpending` engine), or, when there is none or it is stale or malformed, the **aligned average** (`mean_monthly` minus the payments' average over the same months). The forecast miss rule is applied to the residual too. Categories with no bill payments keep their own forecast. Every commitment is then added once at its current amount. The Rebalance card passes `variableForecasts` alongside `commitmentChargesMonthly`. | `rebalanceForecastDecomposition.test.ts` with the real forecast engine: the exact review inputs (forecast £150, charges £130, bill £150) → **Bills £150** (was £170), also through the card's inputs with and without the residual forecast; a falling £160/£150/£140 bill (now £130) plus £100 of other spending in Bills → £230 (was £210); a seasonal £240 October bill with three years of history (engine picks `seasonal`, ~£270) → Bills £50 = the bills' own monthly amounts; groceries rising £100/£120/£140 plus a £30 meal box → Food £190 (rise kept), £150 on the aligned fallback; stale residual or gross forecasts ignored; a new commitment with no history → added on top (£150); a steady bill already in history → once. |

**Combined with the PR review fixes.** While this work ran, the session that owns PR aimmatrix/STASH_AI#197 (the PR review of 31 Oct) fixed six more issues in the same worktree, uncommitted: Rebalance reads unreviewed linked rows (`includeUnreviewed`), differences under one whole unit are drift (not a review), a same-name manual bill at a different amount is reserved and listed, same-price bills at different payees no longer share payments, Save skips the reload straight after Use updated limits, and Save offline does nothing (the offline line explains). Those are kept. Its `checkedAt` one-minute skip is replaced by the `accepted` rule above, which covers the same case (its test still passes). Both sets are in `7dde87de`; that session reviews the combined tree, then pushes and merges.

**Commits (31 Oct, branch `feat/build-from-spending-commitments`):**
- `7dde87de` R1–R3 plus the PR #197 review fixes (code and tests).
- The commit after it: this handoff update.

**Files changed:** `components/EditBudgetModal.tsx`, `components/BudgetRebalanceCard.tsx`, `lib/budgetInputs.ts`, `lib/budgetPlan.ts`, `lib/budgetRestructure.ts`, `constants/i18n/budgetEditStrings.ts`; new tests `__tests__/buildFromSpendingSaveCheck.test.tsx` (16) and `__tests__/rebalanceForecastDecomposition.test.ts` (12); mocks updated so the mocked loader returns an income, as the real one now does: `__tests__/editBudgetModal.test.tsx`, `__tests__/stress/buildFromSpendingUi.stress.test.tsx`. The PR review session's own changes are in `lib/commitmentInventory.ts`, `lib/budgetInputs.ts`, `components/BudgetRebalanceCard.tsx`, `components/EditBudgetModal.tsx` and four test files.

**Tests run (31 Oct, in the worktree, combined tree):**
- New regressions: `buildFromSpendingSaveCheck` 16/16, `rebalanceForecastDecomposition` 12/12. Against `5662b5c9`: 24 of 28 fail (see above).
- The reviewer's harness `/tmp/budget-rereview-ui` (its config points at this worktree): 18/18, including the three "review probe" cases that failed before. The calculation probe `/tmp/budget-rereview-31.cjs`: trending bill → Bills £150; the insurance pair, two Apple subscriptions and the new-subscription example are unchanged.
- 25 related suites, **2,048 tests passed**: the two above, `buildFromSpendingEditor`, `editBudgetModal`, `budgetRebalanceCard`, `budgetRestructure`, `budgetPlan`, `budgetInputsLoader`, `buildFromSpendingReview31Fixes`, `buildFromSpendingReviewFixes`, `budgetNotesI18n`, `budgetUnspentLines`, `budgetRealism`, `adaptiveBudgetStress`, `commitmentInventory`, `i18nFeatureModuleGenericKeys`, `i18nGapfill`, `screenOverlay`, and the stress suites `budgetBuilder`, `budgetPersonas`, `buildFromSpendingUi`, `chargeMatching`, `commitmentReconcile`, `paymentWindow`, `spendingEvidence`.
- `npx tsc --noEmit`: clean. ESLint on every changed and new file: 0 errors, 1 warning (the existing `require()` in a `jest.mock` factory in `buildFromSpendingUi.stress.test.tsx`).
- The full Jest suite was **not** run in this session; the PR session runs it before merging.
- The pre-commit React Doctor scan reports the warnings already recorded for these files (component size and complexity, state read only in handlers, the reset-on-open effect), plus `rn-no-dimensions-get` on `lib/budgetInputs.ts`, a file that has no `Dimensions` call.

**Device checks still needed** (no simulator run: the shared simulators use the production demo account, a balance or income change mid-edit cannot be staged without changing production data, and Metro is serving this worktree): the "Check before saving" card in the footer at the largest Dynamic Type size with three consequence lines (the footer grows; Save budget must stay reachable); Arabic right to left; VoiceOver reading the card (a live region; the announcement is "Check before saving" when no limit changed). New strings are translated in all 7 languages in `budgetEditStrings.ts`.

**Remaining limits.**
- ~~The residual forecast uses the client's 3-month window, so it can find a level or trend but never a season.~~ Resolved in S2: it now uses the forecasts' own 36 months.
- Save's check now also reads the goals table (one more small read alongside the existing full reload).
- The dashboard Rebalance card still takes `monthlyIncome` and goals from its props (out of scope for R1, which is the editor's save check).
- An unreadable profile also hides payday and wallet, as before; the plan's check treats it as a failed check rather than an unchecked window.

## Code review 2 (31 Oct): four findings fixed

Review: `STASH_AI-main/docs/reviews/build-from-spending-code-review-2026-10-31.md`, against HEAD `d76d06c7`. All four findings were still present at `d76d06c7`; none had been addressed. Each was first reproduced by a regression test that fails on the reviewed code (checked by running the new tests with the fix stashed), then fixed.

| Finding | Resolution | Regression tests |
| --- | --- | --- |
| **1. P1 Overlapping names merged separate bills** (`isRenamedCopy`) | The tables share no link column (no `obligation_id` or similar on `recurring_payments` / `planned_cashflows`), and there is no stored user confirmation, so a near match is never proof. Across the user's own tables only an **exact copy** merges: same name key, amount and cadence, **and** due within 3 days. The obligation survives and keeps its pot. Anything that only looks alike (same amount and cadence, one name inside the other, or the same name on another day) is **reserved twice** and returned in the new `CommitmentInventory.possibleDuplicates`. Build lists each pair under "Check before saving": "{first} and {second} look like they could be one bill. Both are counted. If they are the same bill, delete one." (translated in all 7 languages). Safe-to-spend reads the same inventory, so it reserves both too. The subscription rules are unchanged: an exact copy of a subscription (pre-branch rule) still merges and its pot funds the subscription. | `buildFromSpendingReview31Fixes.test.ts` "finding 1": Insurance + Car insurance, £50 each on 2 Nov → both kept, £100 held by `commitmentOccurrences`, pair listed, Build `committedMonthly.Bills` = 100; exact Rent copy → one bill, pot £300 still applied (£500 held); same name on other days → both kept, listed; subscription copy keeps its pot. |
| **2. P1 Rebalance hid new commitments inside history** | Rebalance now decomposes its baselines. `commitmentChargesByCategory` (lib/budgetInputs) averages the matched bill payments over the same window the server baselines use (`computeBaselines`: last 3 complete UTC months with any spending, or the projected current month), keyed by the same raw category. `buildRestructureProposal` takes them as `commitmentChargesMonthly`, subtracts them from each baseline, and then **adds** every commitment (`commitmentsSeparateFromSpending`), the same rule as Build. A bill paid under Other is taken out of Other and added to its own category. The card reads history from the start of that 3-month window (was the last 92 days) and passes the charges. Callers that do not pass `commitmentChargesMonthly` keep the old floor rule. | Parity tests drive Build (`planBudgetFromSpending`) and Rebalance (server `computeBaselines` over the same transactions → `buildRestructureProposal`): £120 groceries + new £30 Food subscription → **Food £150 in both**; the same subscription already paid in history → £150 in both; price rise £25 → £30 → £150 in both; rent paid under Other → Housing £400 in both, Other equal. Card tests (`budgetRebalanceCard.test.tsx`) check the history window and Food £150 through the real wiring. |
| **3. P2 One match locked the whole merchant** | The matcher now claims **payments**, not payees. A payee's unclaimed payments stay open for its other bills; each transaction belongs to at most one bill. Bills of one payee at the same price and cadence share its payments (each takes its part of every month, so which is which does not change any total). When a 25% band would mix two bills of the same payee (£10 and £12), the match falls back to the bill's own price. Amount-only matches are contested per payment, not per payee. A payee already paying a bill is never taken as another bill's "previous payee". The hot loop precomputes name tokens: the 36k-transaction × 5k-payee scale test runs in about 340 ms (budget 1 s). | £20 + £5 Apple, both paid → Subscriptions **£25** (was £30), both matched; no transaction in two matches; £4 → £5 price change still matches both; two £5 subscriptions with two £5 charges a month → 4 + 4 payments, £10 planned; two £5 subscriptions with one paid → £10 planned, one match; weekly £30 Tesco shopping is still not "Tesco Mobile". |
| **4. P2 Applied suggestions lost their freshness before saving** | "Use these limits" now keeps the suggestion's provenance in the editor (`AppliedSuggestion`: the form it started from, every suggested limit, and which lines it changed). While at least one changed line still holds its suggested amount, **Save rebuilds the same plan from freshly loaded bills, balances, income and goals** before writing, every time (a timer cannot see a changed bill). Only lines still holding the suggested amount are compared; lines typed over are the user's and are never touched. Same result → it saves. Different → a review card above Save shows each line ("Bills £150.00 → £180.00"), saves nothing, and offers **Use updated limits** (outlined; fills only the compared lines) or **Keep mine** (neutral; the next Save saves the form as it is). A plan that no longer fits shows the builder's own explanation instead. A failed check keeps the form and says so; Save tries again, and a quiet **Save without checking** link lets the user proceed. Fields are read-only for the few seconds of the check. Save budget stays the only filled button. Without an applied suggestion, or once every suggested line is typed over, Save does not reload anything. The 10-minute rule at "Use these limits" is unchanged. | `buildFromSpendingEditor.test.tsx` (real loader and planner behind a fake Supabase): apply, move the clock 11 minutes, save → bills re-read, saved unchanged; council tax £120 → £150 between preview and save → difference shown, nothing saved, Use updated → £180 saved; a typed-over Housing stays 950 through Use updated; Keep mine → saved as is with no second check; failed reload → message, no save, retry saves; Save without checking → saved; every suggested line typed over → no reload; no suggestion → no reload. |

**Commits (31 Oct, branch `feat/build-from-spending-commitments`, not pushed):**
- `6c2ac087` findings 1–3: shared inventory, Rebalance decomposition, per-payment matching.
- `0eee486f` finding 4: save-time check of an applied suggestion.
- `36a4e922` follow-up from the pre-commit React Doctor scan: the applied suggestion is a ref (read only when saving), and one lookup set at save. Its remaining warnings on `EditBudgetModal.tsx` (component size and complexity, `legacyCategoryNames` read only in handlers, the reset-on-open effect) predate this work.
- This handoff update is the commit after `36a4e922`.

Files changed by the 31 Oct fixes: `lib/commitmentInventory.ts`, `lib/budgetInputs.ts`, `lib/budgetPlan.ts`, `lib/budgetPlanNotes.ts`, `lib/budgetRestructure.ts`, `components/BudgetRebalanceCard.tsx`, `components/EditBudgetModal.tsx`, `constants/i18n/budgetNotesStrings.ts`, `constants/i18n/budgetEditStrings.ts`; tests `__tests__/buildFromSpendingReview31Fixes.test.ts` (new, 17), `__tests__/buildFromSpendingEditor.test.tsx` (+8), `__tests__/budgetRebalanceCard.test.tsx` (+3), and three stress tests updated on purpose:
- `commitmentReconcile.stress.test.ts`: "a duplicate always merges whatever the day" became "merges only within a few days; otherwise both stay, listed for review", and the exact-copy invariant now includes the date.
- `buildFromSpendingUi.stress.test.tsx`: the card's history read is pinned to the start of the 3-month baseline window instead of 92 days.

### Tests run for the 31 Oct fixes (31 Oct 2026, in the worktree)

- New and changed suites: `buildFromSpendingReview31Fixes` 17/17, `buildFromSpendingEditor` 15/15, `budgetRebalanceCard` 29/29, `budgetRestructure` + `adaptiveBudgetStress` pass, `commitmentInventory` + `commitmentReconcile` stress + `budgetNotesI18n` pass, `chargeMatching` stress + `commitmentReconcile` stress 414/414, `editBudgetModal` + `buildFromSpendingUi` stress 158/158.
- The three directly affected suites also pass with `TZ=UTC` and `TZ=America/New_York` (61/61 each).
- Full Jest suite: see "Test results" below for the final run.
- `npx tsc --noEmit`: clean (exit 0).
- ESLint on every changed and new file: 0 errors; 2 warnings, both the pre-existing `require()` inside a `jest.mock` factory in the two card test files.

### Limits and checks still needed after the 31 Oct fixes

- **Exact copies on different dates are now both reserved.** A legacy recurring row that copies an obligation but whose `next_due_date` was never advanced no longer merges with it; both are held and the pair is listed in Build. Safe-to-spend does not show that list (it only reserves both, which is the cautious side). On `main` there was no cross-table merging at all, so no live figure gets worse than today; it is less generous than this branch's earlier rule. Linking the tables (or a "these are the same bill" choice) would need a migration and a writer.
- **Rebalance decomposition is an approximation of the server window.** It mirrors `computeBaselines` (UTC months, months with any countable spending), but the client history excludes unreviewed linked rows and sample rows that the server may count, and a forecast-based baseline has the 3-month charge average taken out of a forecast. A bill the client cannot match is still added on top of a baseline that contains it, exactly as in Build.
- **Save-time check costs a full reload** (up to 12 months of history) whenever a suggestion is still in the form. Typical accounts load in a second or two; very large histories will take longer. A lighter "has anything changed" read would need its own loader.
- **The dashboard Rebalance proposal** (opened from the card, pre-filled through `proposedCategoryLimits`) is not covered by the save-time check; it is built from fresh data at the moment it opens. Finding 4 was about "Use these limits", and that path is covered.
- **Device check needed** for the new review card and failed-check line in the editor footer: large text / Dynamic Type (the footer grows while the card is shown), Arabic right-to-left, VoiceOver (the card is a live region and announces "These suggestions have changed"), and the keyboard (fields are read-only during the check). No simulator run was made, for the same reason as before.

## Findings checked against the source

All six findings were confirmed at `b5a7e788`. None had been fixed on `main` since the review. Where the fix differs from the proposal, the reason is below.

| Finding | Confirmed in source | Notes on the fix |
| --- | --- | --- |
| 1. Incomplete commitments | Yes. The editor read `calculate_monthly_obligation_need` plus a subscriptions-only loader (`lib/budgetCommitments.ts`); foreign subscriptions were dropped from the floor. The editor converted the RPC's `monthly_needed` by each obligation's `currency_code`, while Convert (`context/CurrencyContext.tsx`) rescales `total_amount` and keeps that tag, so a switched account converted twice. | As proposed. The RPC is no longer used by the budget editor or the rebalance card. `useObligations` still uses it and is unchanged. |
| 2. Max-of-floors reconciliation | Yes (`buildBudgetFromAudit` took the larger of spending, the obligation floors and the subscription floors). | As proposed, plus exact cross-table duplicates now count once in the shared inventory (see "Compatibility"). |
| 3. Goal takes unlogged Food | Yes (`needsFlex`). | Saved essential limits never give way to goals, savings or income. Over income, the plan reports the gap instead. |
| 4. Confidence measures activity | Yes. Empty months after the first record were £0 samples; a lone £1,000 Housing payment became £83.33. | Housing as proposed. **Bills differs:** a lone large Bills payment is still spread over a year, because the owner's 29 Sep rule says one big Bills entry must not become a monthly floor (`budgetBuildRespectsSavedPlan.test.ts`). It is now listed for the user to confirm. |
| 5. Monthly averages vs dates | Yes. | As proposed: a monthly plan plus a separate before-payday check. The obligations RPC's due-date catch-up rule now applies to every irregular bill, net of its pot, but only to occurrences after payday. |
| 6. Income, history, goal policy | Yes. Build passed the full goal need, while Rebalance capped it at 25% of income. History started at account creation. | The profile has no column recording when income was confirmed, so the UI shows the income source but no confirmation date. **JPY is not an app currency:** `SUPPORTED_CURRENCIES` has none, and `currencyFractionDigits` gives every currency 2 decimal places except OMR. The JPY check therefore does not apply; OMR (3 decimal places) is tested. |

## What changed

**Shared input service: `lib/budgetInputs.ts` (new).** `loadBudgetBuildInputs` reads the following in parallel:
- Profile: payday fields and wallet.
- Subscriptions: the safe-to-spend filter plus `category`.
- Bank accounts.
- The four inventory tables, through `fetchCommitmentSources`.
- Twelve calendar months of spending, with no sign-up cutoff and with sample rows, foreign linked rows and unreviewed linked rows removed.
- Exchange rates for foreign currencies only.

A failed read of a bill table, the subscriptions or the history rejects. A failed read of the profile or balance means "unknown". Pure helpers:
- `collectCommitments`: the inventory plus subscriptions, with each unconvertible or undated bill named.
- `matchCommitmentCharges`: links past payments to bills, in a fixed order (largest bill first, payees by key), so the result never depends on row order. A payee is one merchant across all categories.
  - **By name:** the payee shares a word with the bill and is paid like a bill (no more of the cadence's payments in a month than allowed, a quarter of months may have one extra) within 25% of the amount. A payee holding the bill's whole name matches in any category. One whose name is only part of the bill's ("PureGym" for "PureGym membership") matches in any category only at one steady price. A partial overlap ("Home Bargains" for "Home insurance") matches only where bills are filed: Housing, Bills, Subscriptions, the bill's own category, or Other.
  - **By amount:** the only such payee within 2% of the amount, paid like the bill. Its payments within 25% are then the bill's too (a price rise). Several candidates produce "possible". Weekly and fortnightly bills are allowed a week's worth of payments a month.
  - **Previous payee:** for a matched bill, a regular payee in the same category at roughly its amount whose payments all stopped before the bill's own began (a new landlord, a new supplier) is the payee it replaced. Its payments are taken out too and listed in "Check before saving".
- `planCommitments`: assigns each bill a category and a monthly amount.
- `budgetCommitmentsFromInputs`: what Build and Rebalance both start from.
- `personalGoalsMonthlyNeed`.
- `buildPaymentWindow`: what is due before payday.

**Planner: `lib/budgetPlan.ts` + `lib/budgetPlanNotes.ts` (new).** `planBudgetFromSpending` is pure and deterministic. It turns loaded inputs into:
- limits, with a reason for each;
- things to check before saving;
- one line about money before payday;
- the "How this was worked out" detail;
- a status of `ready`, `over_income`, `need_more_history` or `no_history`;
- `validated` (false while any required bill is unresolved, which removes every "fits" or "spare" claim).

**`lib/spendingAudit.ts`.**
- `auditSpending` changes:
  - `commitmentChargeIds`: matched bill payments leave category spending. A month holding only such payments is **unknown** for everyday spending, not a logged month of £0 (changed in the stress test). Refunds up to the size of a bill payment are the bill's and are not netted against other spending; a bigger refund from the same payee is an ordinary refund.
  - Months with no records at all are unknown, not £0.
  - `coverage`: window, observed and unknown months, last record, and stale after 45 days.
  - Confidence requires recent records and at least 75% month coverage for "high"; stale history is always low.
  - `incomeBasis`: a month observed with no income counts as £0, so irregular income is averaged over every observed month. Income is "regular" only when paid in at least 75% of observed months **and** steady (the typical month at least 80% of the average month); otherwise it is averaged and labelled irregular.
  - `provisionalCharges`: a lone large Housing payment stays monthly; a lone large Bills payment is spread over a year and flagged.
- `buildBudgetFromAudit` changes:
  - `commitmentsSeparateFromSpending`: commitments add to spending rather than acting as floors.
  - Needs never give way.
  - `savingsAimPct`. A Savings limit the person set replaces the 15% aim, lower or higher.
  - Two new notes: one names a cut deeper than 25% made to fund a goal, the other explains the 15% savings aim.
  - `commitmentCategoryFromName` is now the one category rule; Rebalance's `obligationBudgetCategory` delegates to it.
  - Currency-correct rounding.

**`lib/commitmentInventory.ts` (shared with safe-to-spend).**
- An exact copy of a bill across the user's own tables (obligation, standalone recurring row, planned one-off) is reserved once. The new exclusion reason is `duplicate_commitment`.
- Conversions and pot allocations round in the home currency's minor unit, so OMR keeps baisa.

**`lib/budgetRestructure.ts`.** Rebalance passes the full personal goal need (the 25%-of-income cap is gone). Bill coverage is checked against every commitment. The legacy obligation options are marked deprecated.

**`components/EditBudgetModal.tsx`.**
- Loading and planning:
  - Loads through `loadBudgetBuildInputs` and plans with `planBudgetFromSpending`.
  - Loading shows "Checking your spending, bills and balances…" with **Cancel**, and the draft is kept.
  - Offline, suggestions are disabled with a one-line explanation; manual entry still works.
  - A suggestion older than 10 minutes, or built from an older saved plan or income, is rebuilt before it can fill the form.
- Preview:
  - Each changed line shows *current → suggested* and a reason.
  - Shows the before-payday line, including the balance used.
  - Lists **Check before saving** items, with **Try again** when an exchange rate or read failed.
  - Shows the builder's note.
  - Adds a **How this was worked out** disclosure listing income, every bill (monthly amount and next or last date), matched payments, month coverage, balance and exchange rates.
  - With no changes, the heading reads "No changes suggested from the information available."
- Over income: lists the essentials and bills that make up the gap.
- Hierarchy: **Save budget** stays the only filled button. **Use these limits** stays outlined and does not save.

**`components/BudgetRebalanceCard.tsx`.** Reads bills through the same loader and helpers, using 92 days of history only to give each bill the category its past payments use. It shows nothing when a bill is unresolved or a read fails.

**Deleted:** `lib/budgetCommitments.ts`, the subscriptions-only loader.

**i18n.** 46 new English sources, each translated into ar, de, fr, es, it, nl and tr (`constants/i18n/budgetNotesStrings.ts`). Placeholders are checked. The German text uses informal "du", which passes `i18nInformalRegister`. The retired string "Your limits already match your spending." was removed.

**Website bundle.** `marketing-site/js/money-score.js` was regenerated with `node scripts/site/build-site-bundles.js`, because the site bundles `lib/spendingAudit` and `siteBundles.test.ts` checks parity. **The website was not deployed.**

## Stress test (30 Oct, seven Sonnet agents)

Seven agents each wrote an adversarial Jest suite in `__tests__/stress/`, asserting the review's intent rather than the current output. Between them they used several hundred seeded random cases per area, and the date suites were run in UTC and Europe/London. They found 114 failing cases (about 60 distinct issues). Each one was checked against the code. Real bugs were fixed. Tests that pinned old behaviour, or assumed a rule the code deliberately does not follow, were rewritten, with the reason in the test.

| Suite | Area | Tests |
| --- | --- | --- |
| `commitmentReconcile.stress.test.ts` | Bill list: duplicates, Stash Pro, BNPL, cadences, pots, currency, bad rows, scale | 260 |
| `chargeMatching.stress.test.ts` | Past payments ↔ bills, refunds, the loader, 36k-row histories | 137 |
| `spendingEvidence.stress.test.ts` | Coverage, staleness, income, spikes, dates (UTC and London) | 144 |
| `budgetBuilder.stress.test.ts` | Essentials, goals, savings, cuts, rounding, Build vs Rebalance | 144 |
| `paymentWindow.stress.test.ts` | Payday window, pots, renewals, BNPL, shortfalls (UTC and London) | 155 |
| `budgetPersonas.stress.test.ts` | Ten realistic UK users end to end through the loader and planner | 94 |
| `buildFromSpendingUi.stress.test.tsx` | Editor and Rebalance card: taps, cancel, drafts, offline, stale, a11y | 128 |

### Fixed

**Money figures (high).**
- A one-word overlap no longer matches the wrong payee. Tesco groceries were taken as "Tesco Mobile", and Home Bargains shopping as "Home insurance".
- A landlord filed under two categories is one payee, so Housing is not £1,800 for £900 rent.
- Rent paid to a person and filed under Other is matched by amount and listed to check, so it is not counted in Housing and in Other.
- A moved flat or a switched supplier (old payee stopped before the new one started) is not counted on top of the new bill. Before, a £2,400 earner was told they were over income.
- Imported statement rows (`source = 'statement_import'`) no longer make an unset wallet a known £0. That had produced a false "Short by…".
- A student's loan instalments count: varied income is averaged, not reduced to its median month.
- A goal due within weeks needs what is left (£600), not that amount scaled up to a month (£1,860). This matters now that Rebalance has no cap.

**Reconciliation and data (medium).**
- Renamed copies across tables ("Rent" and "Rent (flat)", same amount, cadence and date) are one bill.
- Non-Latin names ("الإيجار") and symbol-only names ("🏠") are recognised as copies.
- Cadence spellings with spaces are read.
- A one-penny difference means a different bill, without float noise.
- An undated active subscription is named under "Check before saving" and no longer silently drops a dated manual copy of itself.
- A planned expense still tagged with another currency is named instead of vanishing.
- A Savings-category subscription no longer blocks validation.
- OMR pot allocations keep baisa in safe-to-spend and the plan week.

**Evidence and planner (medium).**
- Months holding only bill payments are unknown, not £0 of everyday spending.
- A failed profile read makes the money now unknown.
- An irregular earner's leftover pay day is not a payday.
- A bills-only plan no longer claims the spending fits, money is spare, or "about £0 for essentials".
- An over-income plan lists every line that makes up the gap (essentials and committed bills), and still shows a before-payday shortfall.
- No-history plans can still warn about a bill before payday.
- An overdraft shows as "-£120", not £0.

**Builder rules (medium).**
- A Savings limit the person set replaces the 15% aim.
- "Kept the limits you set" is not shown when Savings changed.
- A lowered Savings line or saved limit says "Lower than the £X you set…" instead of "below your usual spending".
- Cuts just over 25% are named, and Rebalance names them too.
- Saving a bills-only plan no longer bypasses the thin-history gate.
- "Current account fee" and "Parents allowance" are Bills, not Housing.
- A yearly bill due today plans £100, not £100.08, now that calendar months are used.
- A finite plan's end date is its real last payment, even past a year.

**Text and dates (low).**
- Money in sentences keeps its pennies ("£86.20").
- The rate and stale dates use the person's own day.
- A payment with no payee names its date.
- A catch-up amount says what it is for ("…so the £1,150 still to pay is ready by 4 Jan").
- Duplicate row ids count once.
- An empty merchant falls back to the description.
- Months with a non-UTC offset are bucketed by instant.
- `constructor` and `__proto__` category names are Other.
- No `Math.min(...rows)` stack overflow.
- Tie order no longer depends on input order.
- Refund allocation is indexed by payee, so a full plan over 36k rows with 5–8% refunds takes under a second.

**Editor and card.**
- A value typed while suggestions load is what the plan keeps, so no unexplained line appears and Use cannot revert it.
- The preview's Try again is disabled offline, with the offline line.
- The over-income card's screen-reader label includes its list.
- "Suggestions added" is announced on iOS and is a live region on Android.
- The focused Rebalance card's label includes the change count and the over-income warning.

### Accepted and pinned

Each of these has a passing test that pins the current behaviour.
- **Two-month mean.** A one-off £900 laptop in a two-month Shopping history averages to £510, a pre-existing rule. A wider spike rule would also catch two months of rent. Marking it one-off fixes it, and three months use the median.
- **No regular records.** The coverage window stays the configured 12 months, because the one-off reserve spreads over it.
- **Penny rounding.** One penny can differ under a different row order. The loader always orders by date and then id.
- **Payday bills.** A bill due on payday belongs to the next window (inventory rule R1).

## Code review (30 Oct, after the stress test)

An extra-high-effort review of the whole diff found 14 issues. All 14 are fixed, and each has a regression test (`__tests__/buildFromSpendingReviewFixes.test.ts`, plus updated card, loader and stress tests).

| # | Finding | Fix |
| --- | --- | --- |
| 1 | The editor dropped the payday warning for plans that do not fit income or have no history. | Kept in the advice card, shown in amber and read out by screen readers. |
| 2 | The Rebalance card kept an old proposal on screen when a refresh found a bill it could not check. | The proposal is cleared. A failed read still leaves it alone. |
| 3 | The undated-subscription and foreign planned-expense fixes were Build-only; safe-to-spend still lost those bills. | Moved into the shared `reconcileCommitments` (see "Compatibility"). |
| 4 | A history over 100,000 rows was cut off silently, losing the newest rows. | Read newest first: a cut drops the oldest rows, and the audit starts where the read stopped. |
| 5 | A partial-name payee after a price rise ("PureGym" £30 then £33) was not matched, so the gym counted twice. | Accepted at one price at a time: one change per six payments, four payments minimum. |
| 6 | The previous-payee rule could take a stopped transfer filed under Other as the old landlord. | Only for bills matched in Housing, Bills or Subscriptions, and never a payee another bill could be. |
| 7 | "Car rental" was filed under Housing. | Car, van, vehicle, bike, scooter, equipment, tool and TV names are Bills. |
| 8 | A one-off saved toward over several months read "this month, last payment". | The saving sentence comes first. |
| 9 | Editing a goal did not make a waiting suggestion stale. | The editor's staleness check now includes each goal's amount, date, currency and shared flag. |
| 10 | The deep-cut note blamed goals for the part of a cut that only fitted income. | Measured from the line after fitting income, so the percentage and the amounts describe the same cut. |
| 11 | A NaN legacy bills figure reached Rebalance's floors. | Coerced to 0. |
| 12 | Every Rebalance refresh read bank balances it never uses. | The loader's `cash: false` option skips them. |
| 13 | The name-separator rule was copied in three files. | One definition in `lib/nameSeparators.ts` (import-free; the website bundle includes it). |
| 14 | Month and day maths was duplicated. | `calendarMonthsBetween` in `utils/calendarDays.ts` is shared by the bill catch-up and the goal need. Local day keys use the same file. |

## Required outcomes

| # | Outcome | Status |
| --- | --- | --- |
| 1 | Complete commitment coverage (subscriptions incl. Stash Pro, obligations, standalone recurring, planned, finite BNPL, pot funding) | Done |
| 2 | Correct reconciliation (once per liability, distinct bills add, history matched first, ambiguous kept visible) | Done |
| 3 | Essential living costs protected; unmet goal shown | Done; saved needs limits act as the confirmed amounts (see outstanding 6) |
| 4 | Honest evidence (missing vs zero, stale, irregular income, pre-sign-up history, first large essential, confidence) | Done (Bills spike: see finding 4) |
| 5 | Payment timing and funding (monthly vs payday window, renewals, final BNPL, overdue, pots once) | Done; no buffer (none exists in safe-to-spend) |
| 6 | Currency and goal rules (storage contract, foreign subscriptions, unresolved blocks claims, minor units, same priorities in Build and Rebalance) | Done; JPY not applicable |
| 7 | Presentation (preview-before-apply, draft protection, reasons, protected costs, gaps, dated shortfall, one primary action, states) | Done in code and tests; **device check outstanding** |

## Acceptance checks → tests

| Check | Test |
| --- | --- |
| £120 bill + £30 subscription in Bills → £150 | `budgetPlan.test.ts` "£120 of bills and a separate £30…"; `buildFromSpendingEditor.test.tsx` preview test |
| Rent in history + obligation + companion → one rent | `budgetPlan.test.ts` "rent in history…"; `commitmentInventory.test.ts` "one bill in two of the user's own tables" |
| GBP plan with EUR subscription | `budgetPlan.test.ts` "converts it…" and "never silently absent…"; editor test "a foreign bill without a rate…" |
| Currency switched after creating an obligation | `budgetPlan.test.ts` "tag still says USD…"; `budgetRebalanceCard.test.tsx` currency change |
| £1,200 renewal, £900 reserved, next week | `budgetPlan.test.ts` "an annual £1,200 renewal…" |
| One £50 BNPL installment left | `budgetPlan.test.ts` "one £50 BNPL installment left…" |
| Saved Food £300, no logs, £300 goal | `budgetPlan.test.ts` "saved Food £300…"; `budgetUnspentLines.test.ts` updated cases |
| 3 logged months, 6 unknown | `budgetPlan.test.ts` "three logged months…"; `budgetBuildRespectsSavedPlan.test.ts` updated case |
| First large Housing payment | `budgetPlan.test.ts` "a first large Housing payment…" |
| Imported history before sign-up | `budgetInputsLoader.test.ts` (no sign-up cutoff in the query); `budgetPlan.test.ts` "statements imported…" |
| Irregular income | `budgetPlan.test.ts` two income tests |
| Plan fits, bill before payday | `budgetPlan.test.ts` "the monthly plan fits but…"; editor test "a bill before payday…" |
| Same inputs in Build and Rebalance | `budgetPlan.test.ts` "Build and Rebalance follow the same rules" |
| Bill paid, refunded, cancelled, changed | `budgetPlan.test.ts` "bills that were paid, refunded, cancelled or changed" |
| Draft edited / data changed while loading | `editBudgetModal.test.tsx` "previewed against what was typed meanwhile"; editor tests "can be cancelled" and "older than ten minutes" |
| GBP/OMR minor units; offline; failed save | `budgetPlan.test.ts` OMR; `commitmentInventory.test.ts` OMR; editor offline test; existing failed-save tests |

## Test results

**Final full Jest run after the 31 Oct review fixes (31 Oct 2026):** 1,116 suites passed, 1 skipped; 34,697 tests passed, 54 skipped. 2 suites failed, the same two pre-existing, unrelated failures as before: `attributionKeys.test.ts` (attribution allowlist vs server senders) and `auditStorage.test.ts` (sign-out listener). Neither imports anything this branch changes. An earlier full run in the same session also caught three things now fixed: the 92-day pin in `buildFromSpendingUi` stress, an order assumption in my rewritten reconcile stress test, and the matcher's 36k scale test at 1,019 ms against its 1 s budget (now about 340 ms).

Run in the worktree on 30 Oct 2026:
- **Targeted suites:** 22 suites passed, including the original 10 from the review (207 tests), safe-to-spend loader and guard, `usePlanWeek`, statement import, both i18n guards and the new suites. New: `budgetPlan.test.ts` (27), `budgetInputsLoader.test.ts` (5), `buildFromSpendingEditor.test.tsx` (7), plus 3 inventory tests.
- **Stress suites (after the fixes):** all seven pass, 1,062 tests. The two date-sensitive suites (`spendingEvidence`, `paymentWindow`) also pass with `TZ=Europe/London` and `TZ=UTC`.
- **Full Jest suite (final run, after the code-review fixes, 31 Oct):** 1,115 suites passed and 1 was skipped; 34,662 tests passed and 54 were skipped. The site bundle `--check` is up to date. 2 suites failed: `auditStorage.test.ts` and `attributionKeys.test.ts`. Both fail the same way on the untouched base `b5a7e788` (checked in `stash-wt-ota-weekly`), so they are unrelated pre-existing failures.
- **Website bundle parity:** `siteBundles.test.ts` (47 tests) passes after regenerating the bundle. Before that it caught both the stale bundle and a local variable named `window` in the audit that the browser-safety check rejects.
- **`npx tsc --noEmit`:** clean.
- **ESLint on every changed and new file:** 0 errors. The remaining warnings are on lines this change did not touch (`import/first` in `commitmentInventory.test.ts`, a `require` inside a mock in two card tests, one `ReadonlyArray` in `safeToSpend.ts`) or unused `eslint-disable` lines in a stress file.

Tests changed on purpose, each with its reason in the test name or comment:
- In `budgetBuildRespectsSavedPlan.test.ts`, an empty month after logging began is now unknown, and a new case keeps a real £0 when other spending was logged that month.
- In `budgetUnspentLines.test.ts`, untracked essential limits are kept and the shortfall is reported, and the savings aim no longer cuts a saved Food limit.
- In `budgetRebalanceCard.test.tsx` and `editBudgetModal.test.tsx`, the mocks now stub the shared loader instead of the RPC and the deleted loader.
- After the stress test:
  - `budgetPlan.test.ts` expects calendar months for a yearly catch-up (2 + 30/31 months, not 91/30.44).
  - `budgetRestructure.test.ts` expects an urgent £300 goal to need £300 this month, not more than £1,000.

## Compatibility and migrations

- **No database migration and no edge function change.** Nothing new is written. Reads use existing tables and columns that safe-to-spend already selects, plus `subscriptions.category`, `transactions.is_one_off`, `transactions.is_sample` and (since the stress test) `transactions.source`. Shipped code already reads `source` (`lib/transactionEdit.ts`), so the column is live.
- **Behaviour that ships with the next OTA:**
  - **Safe-to-spend.** A bill entered identically in two of the user's own tables (obligation and standalone recurring row, or obligation and planned one-off) is now reserved once: same name (non-Latin and symbol-only names and cadences written with spaces included), amount and cadence, due within 3 days. **Since the 31 Oct review, renamed copies ("Rent" / "Rent (flat)") and same-named copies on other dates are no longer merged:** both are reserved, as on `main` today, and Build lists them to check. Figures can rise only for users with exact copies. OMR pot allocations keep baisa. A non-Latin recurring row named like an active subscription is now treated as that subscription's companion, as Latin names already were. All existing inventory and safe-to-spend tests pass.
  - **Safe-to-spend, since the code review.**
    - A subscription with no usable billing date no longer shadows a dated manual copy of itself, so that copy is now reserved.
    - A pending planned expense still tagged with another currency (Convert does not rescale planned rows) is converted at the fetched rate. Without a rate it is unresolved, so safe-to-spend reports its usual "incomplete" state instead of silently leaving the bill out. Expect a few accounts that switched currency to see a planned bill appear, or the incomplete state while rates are unavailable.
  - **Spending keys.** `lib/spendingAudit` merchant keys now keep letters of every script, so refunds and recurring payees group for Arabic and Cyrillic payees too. Accented Latin keeps its accent ("café", not "caf"), consistently on every row.
  - **Build from spending.** More plans will say "more than comes in" instead of quietly cutting a saved Food or Transport limit. Gaps in logging no longer pull limits down. Stale history is labelled as an early estimate.
  - **Rebalance.** A dated goal is funded from flexible spending, with no 25%-of-income cap, so proposals can ask for deeper cuts. Any cut over 25% is named, and essentials are never cut.
  - **Rebalance card network.** Each refresh (Pro users, when not snoozed) now reads the bill tables and the transactions since the start of the third complete month back (up to about 4 months; since the 31 Oct fix, was 92 days). It skips the balance. Previously it made one RPC call and read subscriptions.
  - **Rebalance amounts (31 Oct).** A new bill with no past payments is now added on top of the category's spending, and a bill already paid is taken out of the history first, so Rebalance agrees with Build. Proposals rise for users with new bills.
  - **Editor save (31 Oct).** Saving a form that still holds a suggestion reloads the plan first (a short wait, then either saves or shows what changed).
- **OTA.** Not prepared or published. This branch is based on `b5a7e788`, the last recorded iOS 2.3.5 head. Before any OTA, follow `docs/deploy/ota-safety.md`: check the served manifest is an ancestor, run `npm run test:release`, and test on a release device. **The owner must authorise publishing.**
- **Website.** `marketing-site/js/money-score.js` changed with the audit and now includes the import-free `lib/nameSeparators` module (12 modules of the 16 allowed; `siteBundles.test.ts` pins the list). Deploying the site is a separate decision.
- **History reads.** The transactions page order is now newest first (`created_at desc, id desc`), and rows are returned oldest first. Only the order of the reads changes.

## Outstanding work

1. **Device check (not done; still unavailable on 31 Oct, see S1–S2).** Check the editor on a phone in these states (add: the review card after an accepted review, and the check on Save straight after Keep):
   - default, empty and loading (including Cancel);
   - exchange rate missing (Try again);
   - over income;
   - offline;
   - "How this was worked out" expanded;
   - large text / Dynamic Type, Arabic right-to-left, and VoiceOver reading the preview rows and the payday line.

   No simulator run was made: the shared simulators use the production demo account, and running Metro from this worktree would disturb other sessions.
2. **Scan bank app from the bills-only state.** The note says "Scan your bank app to fill in the rest", but there is no button yet; it needs navigation out of the modal.
3. **Review missing bill.** Unresolved bills are named with "Try again" (for rates and failed reads) or "Add its date in Bills", but there is no link to Bills from the modal.
4. **Income confirmation date.** No column stores it. It needs a migration (for example `profiles.monthly_income_confirmed_at`) and a writer. None was created.
5. **Shared goals.** No member share is stored, so shared goals are still excluded rather than counted at the user's own contribution.
6. **Essential minimums distinct from limits.** Saved Food, Transport, Health, Housing and Bills limits are treated as confirmed essential amounts. The review also asks for user-marked essentials independent of category, such as work software, or flexible spending inside Food. That needs a data model.
7. **Cancelled subscriptions.** Inactive subscriptions are not loaded (since S2 a cancelled yearly bill also stays in its category's seasonal forecast, counted once). Their past charges are now taken out only when a later bill in the same category replaced them (the previous-payee rule); otherwise they still inform the baseline until they age out of the 12-month window.
8. **Rebalance evidence.** Resolved on 31 Oct (Code review 2, finding 2; R3; S2): the bills' past payments are taken out of the server baselines and forecasts, matched over the forecasts' own 36 months, and every commitment is added once, as in Build. See the limits listed under S1–S2.
9. **Payday window simplifications.** There is no buffer, because safe-to-spend has none. Variable Housing and Bills money not tied to a bill is spread evenly per day.
10. **A lone large Health payment** is still spread over a year without a prompt. Only Housing and Bills are asked about.
11. **Analytics** for outcomes (reversals, raised essentials, shortfalls resolved) were not added.
12. **Copy.** The disclosure summary "Stash looks at up to 12 months of spending…" is unchanged; it could mention bills. Changing it means updating 7 translations.
13. **PR and review.** PR #197 merged 31 Oct. The S1–S2 fixes are on `fix/build-from-spending-s1-s2`, committed locally, not pushed; they need another review and their own PR.
14. **Owner decision: yearly bills due soon.** A yearly bill after payday is planned as a catch-up (what is still to pay ÷ calendar months left), so a £1,200 renewal with no pot due in 20–35 days makes a £2,400 earner "over income" this month. The review's alternative is to plan the £100 average and show the gap and its deadline separately. The catch-up is kept (and now explained in "How this was worked out"); switching is a small change in `planCommitments` plus a new check line.
15. **A new payee not paid yet.** If the user moved and the new rent has not been paid yet, the old landlord's payments still count in Housing next to the new bill, because there is no new payee to compare the old one against. The 30-day check and "Check before saving" do not flag it.
16. **Stash Pro only in `recurring_payments`.** The app writes Stash Pro to both tables. The webhook alone writes only `recurring_payments` (source `stash_pro`), which the inventory treats as a companion and skips, so a user whose app has not synced since the webhook has no Stash Pro bill in the plan until it does. This is the same in safe-to-spend.
17. **Rebalance with thin history.** Rebalance still proposes everyday limits from one month of history, while Build plans bills only. This is pinned in `budgetBuilder.stress.test.ts`.
18. **Rebalance pre-fill checked at save.** Done on 31 Oct (see that section).
