# Onboarding identity + clear questions — issue → evidence matrix

Branch `codex/onboarding-identity`, worktree `../STASH_AI-onboarding-identity`,
base `origin/main` 3a9cca39 (fetched 2026-10-14). Orchestrator: Opus 5.5.
Builders/testers: Sonnet subagents. Status words: implemented → tested →
integrated (this branch) → prepared (OTA export) → deployed → live.
Nothing in this session is prepared, deployed or live.

## Root causes (confirmed in code and the live DB, read-only)

1. **No name or username step in the active flow.** Commit 2f4ced12
   (2026-09-07) deleted the 13-stage OnboardingFlow and with it the pre-auth
   "What should we call you?" step and the post-auth identity step. The plan
   flow that replaced it never asks. `lib/usernameGate.ts` (D17, 2026-09-23)
   then limited the legacy username gate to accounts created before 18 May, so
   new sign-ups are never asked anywhere.
2. **Atlas/Solon never see the preferred name.** `lib/atlasContext.ts:393` and
   `app/assistant/[id].tsx:1757` send the first word of `profiles.full_name`;
   `nickname` is ignored. Goals header and Pro welcome each pick their own order.
3. **First nickname burns the 7-day cooldown.** Live `set_nickname` stamps
   `nickname_last_changed_at = NOW()` on the first set (live `set_username`
   does not). A typo at onboarding would be locked for a week.
4. **Dining card** (`HABIT_CARDS[0]`, first card of the default v3 deck):
   "Do you eat out or order in?" / nl "Eet je buiten de deur of bestel je
   eten?" — an either/or that reads as a habit ("always"), with Yes/No only.
   The answer feeds only the Going-out category budget (`habitCategoryBudget`),
   never the daily number, so there is no scoring for a frequency scale.

## Matrix

| # | Report / criterion | Code path | Cause | Owner | Acceptance | Deps | Status |
|---|---|---|---|---|---|---|---|
| 1 | New users not asked what to be called | `SavePlanScreen.tsx`, `planDraft.ts`, `PlanOnboardingFlow.tsx` runSave | RC1 | Builder A | Optional field on Save screen; held in draft; written via `set_nickname` only after a NEW account's plan saves; blank = neutral greeting; no email inference | — | open |
| 2 | Name save fails / offline / interrupted | `lib/preferredNameSync.ts` (new) | — | Builder A | Pending value keyed by user id, retried on next profile load; never applied to another account; never overwrites an existing nickname | 1 | open |
| 3 | Existing account signs in with guest draft | `savePlan` returns false → no write | — | Builder A | Test: existing account's identity untouched; draft cleared | 1 | open |
| 4 | First nickname burns cooldown | `supabase/migrations/…_nickname_first_set_no_cooldown.sql` | RC3 | Builder A | Migration file + PGlite test; NOT applied. Client correct either way | — | open |
| 5 | Not asked for a public username | `app/(auth)/onboarding.tsx` step `username`, `UsernameForm` skippable mode | RC1 | Builder B | After a NEW account saves, before the offer: optional step explaining the public handle; Skip/Later always available; offline never blocks; server `set_username` is authoritative (taken races, stale checks); no prefill from preferred name | 1 (strings module) | open |
| 6 | Existing nameless users | `app/personal-details.tsx` rows | — | Builder B | Non-blocking: existing rows reachable; labels say what each is for; no new gate | — | open |
| 7 | Atlas/Solon/dashboard use one name | `lib/preferredName.ts` (new resolver), atlasContext, assistant, complaints, ProWelcomeHost, goals header | RC2 | Builder C | One resolver: nickname → first word of full_name → null. Never username/email. Sanitised (controls, bidi, newlines stripped, capped) before any prompt | — | open |
| 8 | Dining question awkward / implies always | `swipeV3.ts`, `SwipeV3Screens.tsx` fan card, `onboardingSwipeV3Strings.ts` | RC4 | Builder C | Copy asks about "sometimes"; line says even now-and-then counts → Yes; binary kept (no enum change); 7 translations; nl flagged for language-owner review | — | open |
| 9 | Regression: budgeting/sign-in in flight | whole branch | — | Tester | Existing plan/swipe/auth suites green; `npm run test:release` | 1–8 | open |
| 10 | Native: small + large phone, large text, keyboard | iOS sim | — | Tester | Screenshots in this folder | 1–8 | open |

## Shared-file notes for integration (Session 09)

- `app/(auth)/onboarding.tsx` is also edited by `codex/onboarding-bank-invite`
  (adds `bank` after `offer`). This branch adds `username` between `plan` and
  `offer`. Final order: plan → username → offer → bank → remind. Only the step
  union and the `plan` onComplete line overlap.
- `components/onboarding/plan/PlanOnboardingFlow.tsx` is also edited by
  `codex/three-free-scans` (hunks near lines 174 and 841–856, scan code). This
  branch stays out of those hunks.
- `constants/i18n/autoStrings.ts`: every branch adds one `Object.assign` line.
