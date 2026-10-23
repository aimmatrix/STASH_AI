# Onboarding vNext — STATE

Resume from here after a context loss. Keep this current.

- Worktree: `/Users/ammad/Downloads/Projects/stash-wt-onboarding-vnext`
- Branch: `feat/onboarding-vnext`, base `3edfb2c4` (origin/main, fetched 2026-10-23)
- Own `node_modules` from `npm ci` (the shared checkout's install lacks `react-native-webview`).
- Executor: claude-opus-5-5, effort `xhigh` (verified from session metadata).
- **Committed locally** on `feat/onboarding-vnext` at Ammad's request (one commit, using the file list below). Nothing has been pushed, deployed or published, and no migration has been applied. The branch tracks `origin/main`, so any later push must be explicit: `-u origin feat/onboarding-vnext`.

## Phases

- [x] A — Establish truth (`BASELINE.md`)
- [x] B — Specify (`DESIGN.md`, `DECISIONS.md` D1–D8)
- [x] C — Core vertical slice: domain, screens, flow wiring, save, route handoff, i18n
- [x] D — Home first-use card, scanner first-use reconciliation, reminder sheet, Home analytics, popup/default-reminder suppression
- [x] E — Native craft/accessibility pass:
  - Screens: SE 375×667 and iPhone 17 402×874.
  - States: keyboard, AX XXXL, Reduce Motion A/B, auth failure, dev preview, OMR, Arabic.
  - Fixes: D11–D14 plus the late native fixes in D15.
- [x] F — Independent review: nine findings, all fixed with tests (D15). Final checks are in `QA.md`; the handoff is in `HANDOFF.md`.
- [x] G — Calmer visual pass (D16), committed locally as a second commit. Not pushed. Not re-checked on the SE simulator, at AX XXXL, in Arabic or with Reduce Motion.

## Final checks (final source)

- `npx tsc --noEmit`: exit 0.
- eslint on changed source: 0 errors. The 5 warnings in `useDashboardData.ts` are pre-existing on base.
- Full jest: 1 043 / 1 044 suites, 31 431 tests pass. The only failure is `storeBilledI18n.test.ts`, which also fails on the untouched base.

## Files in this change (committed exactly these; never `git add -A`)

Use this pathspec list from the worktree root:

```
__tests__/applyScannedTransactions.test.ts __tests__/firstUseHome.test.tsx __tests__/firstUseScan.test.ts
__tests__/homeNextStep.test.ts __tests__/loggingReminder.test.ts __tests__/onboardingVNextFlow.test.tsx
__tests__/onboardingVNextI18n.test.ts __tests__/onboardingVNextUnits.test.ts __tests__/planBills.test.ts
__tests__/planFlowWiring.test.ts __tests__/planHomeDateSheet.test.tsx __tests__/planPersistVNext.test.ts
__tests__/planSwipeFlow.test.tsx __tests__/scanFirstUseAnchor.test.tsx __tests__/swipeLiveContracts.test.tsx
__tests__/usePlanWeek.test.ts
app/(auth)/onboarding.tsx app/(tabs)/index.tsx app/scan-expenses.tsx
components/onboarding/plan/ components/plan/FirstMoneyActionCard.tsx components/plan/PlanHomeRow.tsx
components/plan/ReminderChoiceSheet.tsx components/scan/
constants/i18n/autoStrings.ts constants/i18n/onboardingSpendStrings.ts constants/i18n/onboardingVNextStrings.ts
docs/analytics/catalogue.json docs/verification/onboarding-vnext/
hooks/useDashboardData.ts hooks/useFirstUse.ts hooks/usePlanWeek.ts
lib/analytics.ts lib/analyticsCatalogue.ts lib/featureFlags.ts lib/homeNextStep.ts lib/scanTransactions.ts
lib/plan/firstUse.ts lib/plan/firstUseReminder.ts lib/plan/firstUseScan.ts lib/plan/onboardingFlow.ts
lib/plan/planBills.ts lib/plan/planDraft.ts lib/plan/planHome.ts lib/plan/planMath.ts lib/plan/planPersist.ts
lib/plan/planRecovery.ts
supabase/migrations/20261023120000_weekly_plans_vnext_fields.sql
```

**Not part of the change**: reference copies from the shared checkout, kept untracked for reading. Leave these unstaged:
- `.claude/stash-ai-workflow.md`
- `docs/audits/full-system-audit-2026-10-09/`
- `docs/audits/retention-dau-plan-2026-09-27/`
- `docs/design/claude-prompts/`
- `docs/design/onboarding-opus-5-5-build-brief-2026-10-23.md`
- `docs/development/`
- `docs/research/`

## Environment left running / created

- **Metro** on port 8113, from the worktree (preview "Onboarding vNext Metro").
- **Isolated simulators**: `STASH-vnext SE` `9CC0AB8F…` (language restored to en-GB) and `STASH-vnext 17` `3C21F142…`. Both have the development client installed.
- **Shared checkout**: a launch entry was added to `STASH_AI-main/.claude/launch.json`. The worktree has a copy of `.env` (gitignored).

## Gotchas found

- **NetInfo in tests**: importing `context/NetworkContext` or `context/LanguageContext` into onboarding screens loads NetInfo's native module and breaks the flow tests. Use `ui/useIsRtl` and lazy requires instead.
- **Dev preview import**: a static import of the dev preview pulled notification modules into every flow test ("SourceCode" suite failures). It is now lazy-required.
- **Double "Done"**: React Native adds its own "Done" toolbar to number pads when `returnKeyType` is `'done'` (the app TextInput's default), on top of the footer's Done row.
- **Capped text**: `maxFontSizeMultiplier` does not cap a style's fixed `lineHeight` on iOS Fabric, which gives tall, top-heavy rows. Drop the fixed `lineHeight` where text is capped.
- **AXe typing**: AXe `type` sends hardware keyboard events, so iOS hides the software keyboard afterwards. Tap the on-screen keys for keyboard evidence.
- **zsh**: zsh does not word-split `$VAR` commands. Use a shell function for helpers.
