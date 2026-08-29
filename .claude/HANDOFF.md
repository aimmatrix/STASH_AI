# HANDOFF — onboarding statement batch (2026-08-29)

## Task state
**DONE + PUSHED @bdc86cdd on main** — 5-item onboarding statement batch, all green (tsc, eslint, jest 246 suites / 3672 tests):
1. Income placeholder `e.g. 50` (was clipping) — [OnboardingFlow.tsx:2599-area] + feedbackStrings keys trimmed ×7 langs. **Sim-verified.**
2. Weak-password signup: `context/AuthContext.tsx` signUp now console.warn (was console.error → dev red-box); `OnboardingSignupStep.tsx` exports `friendlySignUpError()` mapping weak-password/duplicate-email to actionable copy.
3. Statements picked pre-wall now **auto-scan when the session lands**: seeding effect calls `handleSmartImportAnalyse(seeded)` (handler takes `filesOverride` — state commit hasn't landed inside the effect).
4. In-place scan results on smart_import step: `smartImportDone` state → `renderSmartImportResults()` = shared `renderScanScoreSection()` (extracted from renderPlanStep) + subs toggles + "Add {n} & continue" (onPress=handleNext → identity). Detected rows matching standing bills/rent default OFF with "Already added" tag (`alreadyTracked`). Header title/subtitle override on the smart_import step per analyzing/done state.
5. "Which bank are these from?" on both pick surfaces (`statement_bank_name` in formData, drafted automatically) → final save creates dedupe-checked manual account via `ensure_manual_bank_connection_for_institution` + `buildManualBankAccountPayload` (balance '0'), spreads `source_bank_account_id` into recurring_payments + subscriptions rows. **Standing-step field sim-verified.**

New i18n module: `constants/i18n/scanReviewStrings.ts` (10 keys ×7 langs), merged as step 16 in autoStrings. Machine-translated — human review with the rest.

## Exact next step
- **EAS build** (this batch rides with 2.1.10 prep — see memory `project_release_2.1.10_prep_2026-08-29`; user runs `eas build`).
- **One fresh-signup E2E** of the post-wall path (auto-scan fires on wall-open → results view → bank account at final save). NOT automatable: deep link `stashai://onboarding` is walkable signed-in only up to the wall (wall effect evicts completed accounts to /(tabs)); Supabase confirm-email is ON.

## Decisions made
- True pre-signup scanning rejected deliberately: analyze-bank-statement requires auth (anon Gemini endpoint = abuse hole). Auto-scan-at-signup is the chosen design; user has NOT pushed back on this yet — if they do, options are anon rate-limited access or Supabase anonymous sign-in (both bigger jobs).
- Plan-step "Review Your Import" section kept as-is (same shared state as the new in-place review; acts as final confirmation).
- Bank question is ONE free-text field for all files (not per-file like BankImportScreen) — onboarding statements are ~always one bank.

## Live gotchas (this session)
- **Concurrent session** has uncommitted `components/AIWhisper.tsx` redesign in this worktree — DO NOT stage/commit/checkout it. Its mid-edit HMR saves red-boxed the sim ("fetchFailed doesn't exist") — transient, not a repo bug.
- Sim Files app **Recents has GLOBAL TEST BANK PDFs** (Statement_January/February/March_2026) for statement testing.
- iPhone 17 Pro sim (C18070D5) signed in as "Tester" (completed onboarding, Pro). Metro :8081 serves THIS worktree (verified via lsof).
- Jest source-contract test slices OnboardingFlow by literal `'const handleSmartImportAnalyse = async ('` — keep needle in sync.
- Draft-restore mid-flow after a scan re-runs the auto-scan (results state isn't drafted) — burns one onboarding scan, server quota caps it; accepted.

## Verification status
- PASSED: tsc clean · eslint (1 pre-existing unused-var warning, not mine) · jest full suite · sim visual for items 1 + 5-standing-field · standing/income/nickname steps walk correctly.
- NOT RUN: post-wall auto-scan + results view + account-creation E2E (needs fresh confirmed signup); i18n visual pass on new strings.
