# anatomy.md

> Auto-maintained by OpenWolf. Last scanned: 2026-05-11T14:28:39.372Z
> Files: 644 tracked | Anatomy hits: 0 | Misses: 0

## ../../.claude/skills/impeccable/

- `SKILL.md` — Context Gathering Protocol (~5271 tok)

## ../STASH_AI-payouts/components/

- `PayoutConsentBanner.tsx` — Non-creator payout consent banner — shows **only** the viewer's formatted share (spec Q5c privacy). (~1316 tok)
- `PayoutResponseModal.tsx` — Full-sheet payout consent confirmation — matches goals accent (#10B981) + surface (#1F2937). (~1777 tok)

## ../STASH_AI-payouts/hooks/

- `useSharedGoalPayouts.ts` — Shared-goal payout consent + initiation helpers (spec §4). (~3398 tok)

## ../STASH_AI-payouts/supabase/functions/notify-goal-payout/

- `deno.json` (~25 tok)
- `index.ts` — Sends payout-consent / payout-result pushes — patterned after notify-goal-contribution. (~4713 tok)

## ../STASH_AI-payouts/supabase/migrations/

- `20260514000000_shared_goal_payouts.sql` — ============================================================================ (~9422 tok)

## ../STASH_AI-pis/docs/

- `M5-pis-setup.md` — M5 — TrueLayer PIS (Payment Initiation) — Setup (~962 tok)

## ../STASH_AI-splitbill/app/join-split/

- `[code].tsx` — app/join-split/[code].tsx (~2717 tok)

## ../STASH_AI-splitbill/app/split-bill/

- `[id].tsx` — app/split-bill/[id].tsx (~3369 tok)
- `create.tsx` — app/split-bill/create.tsx (~3865 tok)
- `index.tsx` — app/split-bill/index.tsx (~1856 tok)

## ../STASH_AI-splitbill/hooks/

- `useSplitBills.ts` — hooks/useSplitBills.ts (~1087 tok)

## ../STASH_AI-splitbill/lib/

- `splitBill.ts` — Initiates a TrueLayer PIS payment for a participant. Opens the bank's (~996 tok)

## ../STASH_AI-splitbill/supabase/functions/splitbill-create/

- `index.ts` — supabase/functions/splitbill-create/index.ts (~1673 tok)

## ../STASH_AI-splitbill/supabase/functions/splitbill-mark-paid/

- `index.ts` — supabase/functions/splitbill-mark-paid/index.ts (~1311 tok)

## ../STASH_AI-splitbill/supabase/functions/splitbill-respond/

- `index.ts` — supabase/functions/splitbill-respond/index.ts (~1311 tok)

## ../STASH_AI-splitbill/supabase/migrations/

- `20260513000000_split_bills.sql` — ============================================================================ (~1958 tok)

## ./

- `.DS_Store` (~1640 tok)
- `.gitignore` — Git ignore rules (~142 tok)
- `@astraiai__stash-ai.bak.jks` (~558 tok)
- `APP_REVIEW_RESPONSE.md` — App Review Response — Stash AI: Finance Tracker (~2002 tok)
- `APP_STORE_LISTING.md` — Stash AI — App Store & Google Play Listing Copy (~1689 tok)
- `app.config.js` — app.config.js — extends app.json with runtime environment variable support. (~135 tok)
- `app.json` (~665 tok)
- `babel.config.js` — Babel configuration (~50 tok)
- `CLAUDE.md` — OpenWolf (~57 tok)
- `CODE_REVIEW_REPORT.md` — Stash AI – Apple App Store Compliance Review (~4385 tok)
- `DEPLOYMENT_ENV.md` — Deployment environment variables (~515 tok)
- `eas.json` (~878 tok)
- `eslint.config.js` — ESLint flat configuration (~147 tok)
- `expo-env.d.ts` — / <reference types="expo/types" /> (~32 tok)
- `global.css` — Styles: 3 rules (~17 tok)
- `jest.config.js` — Jest test configuration (~130 tok)
- `jest.expo.setup.js` — Local copy of the Expo Jest setup with a compatibility fix for newer (~1710 tok)
- `jest.preset.js` — Declares preset (~94 tok)
- `jest.setup.js` — Define React Native globals for the test environment (~23 tok)
- `LAUNCH_ASSETS.md` — Stash AI — Launch Assets (~4513 tok)
- `LAUNCH_CHECKLIST.md` — Launch checklist (~834 tok)
- `LAUNCH_ROADMAP.md` — Stash AI — Launch Roadmap (~1986 tok)
- `LEGAL_SUBPROCESSORS.md` — Stash AI — Subprocessors (~739 tok)
- `list_models.js` — fs: listModels (~393 tok)
- `MARKETING_PLAN.md` — Stash AI — 30-Day User Acquisition Plan (~5459 tok)
- `models_list.txt` (~606 tok)
- `nativewind-env.d.ts` — / <reference types="nativewind/types" /> (~13 tok)
- `package-lock.json` — npm lock file (~187872 tok)
- `package.json` — Node.js package manifest (~872 tok)
- `posthog-setup-report.md` — PostHog post-wizard report (~1099 tok)
- `PRIVACY_POLICY.md` — PRIVACY POLICY (~2799 tok)
- `ROADMAP_V2.md` — Stash AI — V2 Roadmap (~635 tok)
- `stash-context.txt` (~118 tok)
- `tailwind.config.js` — Tailwind CSS configuration (~92 tok)
- `TERMS_OF_SERVICE.md` — TERMS OF SERVICE (~3109 tok)
- `test-gemini.ts` — Manual .env parsing (~554 tok)
- `TIKTOK_SCRIPTS.md` — Stash AI — TikTok Scripts (Batch 1) (~3302 tok)
- `tsconfig.json` — TypeScript configuration (~83 tok)
- `V2.0.md` — Stash AI — V2.0 Build Plan (~4844 tok)

## .claude/

- `launch.json` (~130 tok)
- `settings.json` (~441 tok)
- `settings.local.json` — Declares f (~2291 tok)

## .claude/rules/

- `openwolf.md` (~313 tok)

## .claude/skills/integration-expo/

- `SKILL.md` — PostHog integration for Expo (~713 tok)

## .claude/skills/integration-expo/references/

- `basic-integration-1.0-begin.md` — Status (~549 tok)
- `basic-integration-1.1-edit.md` — Status (~635 tok)
- `basic-integration-1.2-revise.md` — Status (~235 tok)
- `basic-integration-1.3-conclude.md` — PostHog post-wizard report (~404 tok)
- `EXAMPLE.md` — PostHog Expo Example Project (~9056 tok)
- `identify-users.md` — Identify users - Docs (~2079 tok)
- `react-native.md` — React Native - Docs (~11234 tok)

## .expo/

- `devices.json` (~6 tok)
- `README.md` — Project documentation (~189 tok)

## .expo/cache/eslint/

- `.cache_1r6mg3e` (~14975 tok)

## .expo/prebuild/

- `cached-packages.json` (~38 tok)

## .expo/types/

- `router.d.ts` — Exports __routes (~2740 tok)

## .planning/

- `BUILD-25-FIXES-PLAN.md` — Build #25 Fixes — Plan (~1934 tok)
- `BUILD-26-FIXES-PLAN.md` — Build #26 Fixes — Plan (~2445 tok)
- `INVESTIGATION-bank-import.md` — Bank Import Regression Investigation (~3476 tok)
- `INVESTIGATION-subscription.md` — Subscription / Pro / Atlas Bug Investigation (~3229 tok)
- `POST_LAUNCH_FIXES_PLAN.md` — Post-Launch Fixes — Plan (Build #23 → #24) (~3479 tok)

## .planning/debug/

- `pdf-import-subscription-dates.md` — Debug Session: pdf-import-subscription-dates (~2110 tok)

## .planning/phases/01-shake-improvements/

- `01-CONTEXT.md` — Phase 01: Shake Improvements — Context (~1174 tok)

## __tests__/

- `cardAlerts.test.ts` — Pure unit tests for `notify-card-alerts` helpers: utilizationBucket (floor(ratio*10)), ISO year-week key (YYYY-WW Monday-anchored), sub-price-increase detection (≥3 prior occurrences + ≥thresholdPct), dedupe-key shapes for utilization/sub_price_increase/overdue_payment, and body composition for all three. Inline reference impls until Codex's PR lands (TODO(import)). (~4792 tok)
- `creditCard.test.ts` — Tests for the credit-card helpers exported by `lib/banking/trueLayer.ts`. (~1040 tok)
- `featureNudges.test.ts` — featureNudges round-trip tests. (~931 tok)
- `importBillingSchedule.test.ts` — __tests__/importBillingSchedule.test.ts (~2494 tok)
- `irregularIncome.test.ts` (~735 tok)
- `notifyCardPayments.test.ts` — Tests for the `notify-card-payments` daily cron edge function. (~2278 tok)
- `payCycle.test.ts` — Declares cycle (~1697 tok)
- `paydayTrigger.test.ts` — __tests__/paydayTrigger.test.ts (~3297 tok)
- `reviewPrompt.test.ts` — reviewPrompt gating tests. (~1582 tok)
- `subscriptionDetector.test.ts` — __tests__/subscriptionDetector.test.ts (~2388 tok)
- `useCardInsights.test.ts` — Coverage for useCardInsights: cache hit, different bankAccountId, different window, 5-min cache expiry (fake timers), error preserves previous data. (~2144 tok)
- `useCashflowSummary.test.ts` — Coverage for useCashflowSummary: idle when not logged in, cache hit, different cycle, different userId, 5-min cache expiry (fake timers), error preserves previous data, thrown exception preserves data. Mocks useAuth with a mutable holder. (~2557 tok)
- `useNetWorth.test.ts` — Coverage for useNetWorth: idle when not logged in, cache hit, different window, different userId, 5-min cache expiry (fake timers), error preserves previous data, {error} response path. Mocks useAuth with a mutable holder. (~2508 tok)
- `wallet.test.ts` — __tests__/wallet.test.ts (~2232 tok)

## app/

- `_layout.tsx` — Discriminated union of `data.type` payloads sent by our push notifications. (~6342 tok)
- `+html.tsx` — This file is web-only and used to configure the root HTML for every (~397 tok)
- `+not-found.tsx` — NotFoundScreen (~241 tok)
- `cashflow.tsx` — Response shape from the `cashflow-summary` edge function. (~7284 tok)
- `connected-accounts.tsx` — app/connected-accounts.tsx (~9412 tok)
- `customer-center.tsx` — CustomerCenterScreen — uses useRouter, useEffect (~268 tok)
- `modal.tsx` — ModalScreen (~264 tok)
- `net-worth.tsx` — Approximate Y position (px from top) for net-worth = 0 inside chart-kit LineChart (~180px). (~7006 tok)
- `quick-subscription.tsx` — Mirrors app/quick-expense.tsx — Siri Shortcut deep-link landing route. (~334 tok)
- `roadmap.tsx` — RoadmapPage (~95 tok)
- `upgrade.tsx` — UpgradeScreen — uses useRouter, useState, useEffect (~774 tok)

## app/(auth)/

- `_layout.tsx` — AuthLayout (~148 tok)
- `forgot-password.tsx` — INPUT_ACCESSORY_ID — uses useState (~2344 tok)
- `login.tsx` — INPUT_ACCESSORY_ID — uses useState, useCallback (~2013 tok)
- `onboarding.tsx` — OnboardingScreen — uses useRouter (~276 tok)
- `signup.tsx` — INPUT_ACCESSORY_ID — uses useState, useRouter, useCallback (~3459 tok)
- `verify-email.tsx` — VerifyEmailScreen — uses useRouter, useState (~1769 tok)

## app/(tabs)/

- `_layout.tsx` — TabLayout (~694 tok)
- `audit.tsx` — FIX (BUG-26-4a): resolve Pro status from three sources so a Pro user (~4581 tok)
- `billing.tsx` — BillingCalendar — uses useState, useMemo, useCallback (~7742 tok)
- `calendar.tsx` — PaydayCalendar (~8362 tok)
- `chat.tsx` — 60-second cache for the `cashflow-summary` edge function so re-opening (~22902 tok)
- `import.tsx` — ImportTab (~49 tok)
- `index.tsx` — NET_WORTH_CACHE_TTL_MS (~22468 tok)
- `profile.tsx` — PAY_FREQUENCIES (~27017 tok)
- `simulator.tsx` — SimulatorTab (~50 tok)
- `spending.tsx` — INPUT_ACCESSORY_ID — uses useState, useEffect (~8248 tok)
- `two.tsx` — DEPRECATED: Atlas Planner functionality has been merged into chat.tsx (~2583 tok)

## app/(tabs)/goals/

- `_layout.tsx` — GoalsLayout (~150 tok)
- `[id].tsx` — ISO 4217 code the goal is denominated in. All target/current amounts are in this. (~15534 tok)
- `index.tsx` — GoalsScreen (~7569 tok)
- `new.tsx` — INPUT_ACCESSORY_ID (~7942 tok)

## app/credit-card/

- `[id].tsx` — Mirrors bank_accounts.* + nested bank_connections(...) from Supabase. (~15737 tok)

## app/join-goal/

- `[code].tsx` — ISO 4217 — what the goal is denominated in. (~5723 tok)

## assets/animations/

- `coin-drop.json` (~1255 tok)
- `confetti.json` (~4576 tok)
- `payday-success.json` (~2628 tok)
- `piggy-bank.json` (~9118 tok)

## components/

- `ActivityModal.tsx` — screenWidth — renders chart, modal (~2619 tok)
- `AddCashModal.tsx` — AddCashModal — renders modal — uses useState, useEffect (~4318 tok)
- `AddSavingsBottomSheet.tsx` — SAVINGS_INPUT_ACCESSORY_ID — renders modal (~4611 tok)
- `AIAuditCarousel.tsx` — CARD_WIDTH — uses useState, useRef (~1175 tok)
- `AIWhisper.tsx` — Force-refresh the whisper. Pass `silent: true` for pull-to-refresh (~5358 tok)
- `AnimatedSplashScreen.tsx` — AnimatedSplashScreen — uses useEffect (~1283 tok)
- `AtlasIndicator.tsx` — AtlasIndicator — uses useEffect (~584 tok)
- `AuthTimeoutBanner.tsx` — Shown when the initial session check hit its timeout. The app is still (~1129 tok)
- `BackfillTransactionsCard.tsx` — Manual last-30-days transaction backfill UI mounted in the dashboard's Import History modal. Inserts into `transactions` with a backdated `created_at` (midday anchored). Does NOT touch `manual_wallet_balance`. DateTimePicker constrained to today-30..today. Available to free + Pro. (~6346 tok)
- `BalanceHeader.tsx` — BALANCE_HIDDEN_KEY (~1681 tok)
- `BankImportScreen.tsx` — YYYY-MM-DD of the most recent observed statement entry. (~14802 tok)
- `BiometricVault.tsx` — Called once each time the vault transitions from locked → unlocked. (~2940 tok)
- `BudgetWidget.tsx` — INPUT_ACCESSORY_ID — uses useState, useEffect (~2258 tok)
- `CascadeCard.tsx` — components/CascadeCard.tsx (~1656 tok)
- `CategoryBudgetProgress.tsx` — CategoryBudgetProgress (~1571 tok)
- `ComingSoonCarousel.tsx` — WAITLIST_STORAGE_KEY — uses useEffect (~3230 tok)
- `CompactTransactionList.tsx` — Dummy data for testing (~1375 tok)
- `ConversationDrawer.tsx` — DRAWER_WIDTH — uses useRef, useEffect (~2173 tok)
- `CurrencyToggle.tsx` — CurrencyToggle (~539 tok)
- `DashboardTutorial.tsx` — TUTORIAL_KEY — uses useState, useEffect, useRef (~2365 tok)
- `DebtPlanner.tsx` — Enable LayoutAnimation on Android (~3118 tok)
- `EarlyAccessBanner.tsx` — BANNER_DISMISSED_KEY — uses useState, useRouter, useEffect (~1162 tok)
- `EditBudgetModal.tsx` — EditBudgetModal — renders modal — uses useState, useEffect (~4196 tok)
- `EditScreenInfo.tsx` — EditScreenInfo (~583 tok)
- `EditWalletModal.tsx` — INPUT_ACCESSORY_ID — renders modal — uses useState, useRef, useEffect (~3718 tok)
- `ErrorBoundary.tsx` — styles (~933 tok)
- `ExportModal.tsx` — RANGES — renders table, modal — uses useState (~4840 tok)
- `ExternalLink.tsx` — ExternalLink (~218 tok)
- `FeatureCard.tsx` — FeatureCard — uses useState (~1008 tok)
- `FeatureGate.tsx` — FeatureGate (~2145 tok)
- `FeatureNudgeCard.tsx` — FeatureNudgeCard (~1225 tok)
- `GoalBottomSheet.tsx` — GOAL_INPUT_ACCESSORY_ID (~6563 tok)
- `GoalCard.tsx` — GoalCard (~1762 tok)
- `GoalProgressCard.tsx` — Viewer's currency — kept for backwards-compat / fallback only. The (~1394 tok)
- `JoinGoalSheet.tsx` — Pass a pre-filled code (e.g. from a deep link) to skip manual entry. (~6554 tok)
- `KeyboardDoneBar.tsx` — Legacy prop kept for backwards compatibility with the previous (~1041 tok)
- `MonthlyReviewCardNew.tsx` — SLIDE_CONFIG (~5548 tok)
- `NotificationPrePrompt.tsx` — Contextual pre-prompt shown BEFORE the OS notification permission dialog. (~1340 tok)
- `OfflineBanner.tsx` — OfflineBanner — uses useState, useEffect (~640 tok)
- `PaydaySuccessModal.tsx` — PaydaySuccessModal — renders modal (~2042 tok)
- `PotBottomSheet.tsx` — POT_INPUT_ACCESSORY_ID (~2978 tok)
- `ProGate.tsx` — ProGate — uses useRouter (~404 tok)
- `ProPaywallModal.tsx` — PRO_FEATURES — renders modal (~6794 tok)
- `ProWaitlistModal.tsx` — FEATURE_META — renders modal — uses useRef, useEffect (~3867 tok)
- `QuickExpenseModal.tsx` — INPUT_ACCESSORY_ID — renders modal (~4041 tok)
- `QuickSubscriptionModal.tsx` — INPUT_ACCESSORY_ID — renders modal (~5757 tok)
- `ReviewQueue.tsx` — REVIEW_INPUT_ACCESSORY_ID — uses useState, useEffect (~6876 tok)
- `ReviewTransactionsBtn.tsx` — ReviewTransactionsBtn — uses useRef (~808 tok)
- `RoadmapScreen.tsx` — ROADMAP_ACCESSORY_ID — renders chart, modal — uses useState, useEffect (~4480 tok)
- `SavingGoalProgress.tsx` — SavingGoalProgress — uses useState, useEffect (~1060 tok)
- `SimulationCard.tsx` — These props match the JSON structure Atlas will return (~623 tok)
- `SimulationScreen.tsx` — SIMULATION_INPUT_ACCESSORY_ID — uses useState, useEffect (~4453 tok)
- `SiriShortcutSetupSheet.tsx` — COPY — renders modal (~2475 tok)
- `SkeletonCarousel.tsx` — CARD_WIDTH — uses useRef, useEffect (~715 tok)
- `SmartImportModal.tsx` — Called when a free user tries to use the feature — show your paywall here (~1930 tok)
- `SocialAuthButtons.tsx` — SocialAuthButtons — uses useState (~753 tok)
- `StyledText.tsx` — MonoText (~50 tok)
- `SubscriptionAuditCard.tsx` — AUDIT_CACHE_KEY — uses useState, useRef, useEffect, useCallback (~5511 tok)
- `SubscriptionBilledModal.tsx` — SubscriptionBilledModal — renders modal — uses useRef, useEffect (~2595 tok)
- `SubscriptionCarousel.tsx` — INPUT_ACCESSORY_ID (~17327 tok)
- `SubscriptionConfirmModal.tsx` — CYCLE_OPTIONS — renders modal (~6155 tok)
- `SubscriptionToast.tsx` — SubscriptionToast — uses useRef, useEffect (~1232 tok)
- `SuccessAnimation.tsx` — MESSAGES — uses useState, useRef, useEffect (~1330 tok)
- `SwipeQueue.tsx` — SWIPE_THRESHOLD — uses useState, useRef, useEffect, useCallback (~6464 tok)
- `Themed.tsx` — Learn more about Light and Dark modes: (~380 tok)
- `TransactionBottomSheet.tsx` — TXN_INPUT_ACCESSORY_ID (~6041 tok)
- `TransactionList.tsx` — TXN_LIST_ACCESSORY_ID — uses useState (~3037 tok)
- `useClientOnlyValue.ts` — This function is web-only as native doesn't currently support server (or build-time) rendering. (~55 tok)
- `useClientOnlyValue.web.ts` — `useEffect` is not invoked during server rendering, meaning (~106 tok)
- `useColorScheme.ts` (~14 tok)
- `useColorScheme.web.ts` — NOTE: The default React Native styling doesn't support server rendering. (~135 tok)
- `WealthGrowthChart.tsx` — WealthGrowthChart — renders chart — uses useMemo (~1754 tok)
- `WeeklyRecapModal.tsx` — startOfWeek — renders modal — uses useState, useEffect (~4126 tok)

## components/__tests__/

- `StyledText-test.js` — Declares tree (~84 tok)

## components/achievements/

- `BadgeGrid.tsx` — BadgeGrid — renders modal (~2448 tok)
- `NewBadgeModal.tsx` — NewBadgeModal — renders modal — uses useState, useEffect (~2085 tok)

## components/onboarding/

- `OnboardingFlow.tsx` — YYYY-MM-DD of the most recent observed statement entry. (~27034 tok)

## components/ui/

- `CustomDrawerContent.tsx` — CustomDrawerContent — renders modal (~458 tok)
- `Header.tsx` — Header — uses useRouter (~584 tok)

## constants/

- `Categories.ts` — Single source of truth for spending categories across the app. (~453 tok)
- `Colors.ts` — Declares tintColorLight (~109 tok)
- `Currencies.ts` — Exports SUPPORTED_CURRENCIES, CurrencyCode, CURRENCY_LIST, isBankLinkSupported + 2 more (~944 tok)
- `Legal.ts` — Central location for all legal / support URLs. (~222 tok)

## context/

- `AuthContext.tsx` — True if the initial session check hit both bootstrap timeouts before Supabase (~4286 tok)
- `BiometricUnlockContext.tsx` — Lightweight pub/sub for BiometricVault locked→unlocked events. Exports BiometricUnlockProvider + useBiometricUnlock (subscribe/notifyUnlock). (~519 tok)
- `CurrencyContext.tsx` — Increments each time a balance conversion occurs — use to trigger dashboard refresh (~4084 tok)
- `NetworkContext.tsx` — NetworkContext — provides app-wide connectivity state & offline queue status. (~1659 tok)

## docs/

- `STRIPE_GO_LIVE_CHECKLIST.md` — Stripe Go-Live Checklist (~1350 tok)
- `terms-of-service.md` — TERMS OF SERVICE (~3285 tok)

## docs/superpowers/plans/

- `2026-05-06-irregular-income.md` — Irregular Income — Implementation Plan (~11054 tok)

## docs/superpowers/specs/

- `2026-05-03-feature-discovery-design.md` — Feature Discovery & Review-Prompt System — Design (~3707 tok)
- `2026-05-03-goal-withdrawals-design.md` — Goal Withdrawals & Shared-Goal Payout Consent — Design (~7283 tok)
- `2026-05-06-irregular-income-design.md` — Irregular Income (Freelancers + Students) — Design (~5860 tok)

## graphify-out/

- `cost.json` — Cumulative graphify token-cost ledger (AST-only run = 0 tokens) (~50 tok)
- `GRAPH_REPORT.md` — Knowledge-graph audit report for app/+components/+lib/ (501 nodes, 590 edges, 95 communities) (~6500 tok)
- `manifest.json` — File hash manifest for `/graphify --update` incremental re-extraction (~1700 tok)

## hooks/

- `useAchievements.ts` — Evaluate which achievements should be unlocked based on real user data. (~2109 tok)
- `useActivityFeed.ts` — Exports ActivityItem, CategorySpending, useActivityFeed (~1830 tok)
- `useBankConnections.ts` — Fetches/realtime-subscribes bank_connections + bank_accounts, including credit-card columns for connected accounts. (~1080 tok)
- `useCardInsights.ts` — Shared hook for credit-card detail + cards-glance screens. Invokes `card-insights` edge function, caches by (bankAccountId, window) for 5 min, preserves last good data on error. Exports the canonical CardInsights type. (~1789 tok)
- `useCashflowSummary.ts` — Shared hook for the Cashflow Hub screen (`app/cashflow.tsx`) + dashboard tile. Invokes `cashflow-summary` edge function, args `cycle: 'current' | 'previous'`, caches by (userId, cycle) for 5 min, preserves last good data on error. Exports the canonical CashflowSummary type. (~1963 tok)
- `useChatContext.ts` — Module-level 60-second cache for the `cashflow-summary` edge function so (~9270 tok)
- `useDashboardData.ts` — Exports DashboardData, CreditSummary, CategoryBudgetStatus, Transaction, useDashboardData (~7682 tok)
- `useFeatureNudge.ts` — Exports useFeatureNudge (~506 tok)
- `useGoals.ts` — ISO 4217 code the goal is denominated in. Set from creator's profile at create time. (~3980 tok)
- `useNetWorth.ts` — Shared hook for the Net Worth Hub screen (`app/net-worth.tsx`) + dashboard tile. Invokes `net-worth` edge function, args `window: '30d' | '90d' | '365d'`, caches by (userId, window) for 5 min, idles when logged out, preserves last good data on error. Exports the canonical NetWorthResponse type. (~2138 tok)
- `useSubscription.ts` — Exports useSubscription (~321 tok)
- `useWaitlist.ts` — Whether the current user is already on the waitlist for this feature (~1449 tok)

## ios/

- `.gitignore` — Git ignore rules (~86 tok)
- `.xcode.env` — This `.xcode.env` file is versioned and is used to source the environment (~129 tok)
- `.xcode.env.local` (~11 tok)
- `Podfile` (~673 tok)
- `Podfile.properties.json` (~30 tok)
- `sentry.properties` (~58 tok)

## ios/Pods/Local Podspecs/

- `EXApplication.podspec.json` (~270 tok)
- `EXConstants.podspec.json` (~338 tok)
- `EXJSONUtils.podspec.json` — /*.{h,m,swift}", (~256 tok)
- `EXManifests.podspec.json` — /*.{h,m,swift}", (~358 tok)
- `EXNotifications.podspec.json` — /*.{h,m,swift}", (~322 tok)
- `expo-dev-client.podspec.json` (~226 tok)
- `expo-dev-launcher.podspec.json` — /*.{h,m,mm,swift,cpp}", (~1062 tok)
- `expo-dev-menu-interface.podspec.json` (~230 tok)
- `expo-dev-menu.podspec.json` — /*.{h,m,mm,swift}", (~1192 tok)
- `Expo.podspec.json` — /*.{h,m,mm,swift}", (~613 tok)
- `ExpoAppleAuthentication.podspec.json` (~227 tok)
- `ExpoAsset.podspec.json` (~222 tok)
- `ExpoBlur.podspec.json` (~229 tok)
- `ExpoCalendar.podspec.json` (~218 tok)
- `ExpoCrypto.podspec.json` (~214 tok)
- `ExpoDocumentPicker.podspec.json` (~237 tok)
- `ExpoFileSystem.podspec.json` (~230 tok)
- `ExpoFont.podspec.json` (~202 tok)
- `ExpoHaptics.podspec.json` (~235 tok)
- `ExpoHead.podspec.json` (~236 tok)
- `ExpoKeepAwake.podspec.json` (~265 tok)
- `ExpoLinearGradient.podspec.json` (~212 tok)
- `ExpoLinking.podspec.json` (~191 tok)
- `ExpoLocalAuthentication.podspec.json` (~260 tok)
- `ExpoLocalization.podspec.json` — Declares for (~243 tok)
- `ExpoModulesCore.podspec.json` — /*.{h,m,mm,swift,cpp}", (~726 tok)
- `ExpoSecureStore.podspec.json` (~226 tok)
- `ExpoSharing.podspec.json` (~212 tok)
- `ExpoSplashScreen.podspec.json` (~237 tok)
- `ExpoWebBrowser.podspec.json` (~470 tok)
- `EXUpdatesInterface.podspec.json` — /*.{h,m,swift}", (~312 tok)
- `FBLazyVector.podspec.json` (~111 tok)
- `hermes-engine.podspec.json` — /*.h", (~720 tok)
- `lottie-react-native.podspec.json` — /*.{h,m,mm,swift}", (~472 tok)
- `RCTDeprecation.podspec.json` (~191 tok)
- `RCTRequired.podspec.json` (~110 tok)
- `RCTTypeSafety.podspec.json` (~207 tok)
- `React-callinvoker.podspec.json` (~112 tok)
- `React-Core-prebuilt.podspec.json` — /*.{h,hpp}", (~546 tok)
- `React-Core.podspec.json` — /*.h", (~1381 tok)
- `React-CoreModules.podspec.json` (~549 tok)
- `React-cxxreact.podspec.json` (~419 tok)
- `React-debug.podspec.json` (~140 tok)
- `React-defaultsnativemodule.podspec.json` (~292 tok)
- `React-domnativemodule.podspec.json` (~368 tok)
- `React-Fabric.podspec.json` — /*.{h}", (~1873 tok)
- `React-FabricComponents.podspec.json` — /*.h", (~1476 tok)
- `React-FabricImage.podspec.json` — /*.h", (~512 tok)
- `React-featureflags.podspec.json` (~188 tok)
- `React-featureflagsnativemodule.podspec.json` (~257 tok)
- `React-graphics.podspec.json` (~248 tok)
- `React-hermes.podspec.json` (~387 tok)
- `React-idlecallbacksnativemodule.podspec.json` (~308 tok)
- `React-ImageManager.podspec.json` (~323 tok)
- `React-jserrorhandler.podspec.json` (~258 tok)
- `React-jsi.podspec.json` (~239 tok)
- `React-jsiexecutor.podspec.json` (~310 tok)
- `React-jsinspector.podspec.json` (~353 tok)
- `React-jsinspectorcdp.podspec.json` (~201 tok)
- `React-jsinspectornetwork.podspec.json` (~250 tok)
- `React-jsinspectortracing.podspec.json` (~212 tok)
- `React-jsitooling.podspec.json` (~300 tok)
- `React-jsitracing.podspec.json` (~190 tok)
- `React-logger.podspec.json` (~166 tok)
- `React-Mapbuffer.podspec.json` (~239 tok)
- `React-microtasksnativemodule.podspec.json` (~260 tok)
- `react-native-netinfo.podspec.json` — /*.{h,m}", (~167 tok)
- `react-native-safe-area-context.podspec.json` — /*.{h,m,mm}", (~602 tok)
- `react-native-slider.podspec.json` — /*.{h,m,mm}", (~469 tok)
- `React-NativeModulesApple.podspec.json` — /*.{h}", (~392 tok)
- `React-oscompat.podspec.json` (~141 tok)
- `React-perflogger.podspec.json` (~189 tok)
- `React-performancetimeline.podspec.json` (~238 tok)
- `React-RCTActionSheet.podspec.json` (~196 tok)
- `React-RCTAnimation.podspec.json` (~380 tok)
- `React-RCTAppDelegate.podspec.json` (~801 tok)
- `React-RCTBlob.podspec.json` (~404 tok)
- `React-RCTFabric.podspec.json` — /*.{h}", (~1018 tok)
- `React-RCTFBReactNativeSpec.podspec.json` — /*.{h}", (~747 tok)
- `React-RCTImage.podspec.json` (~413 tok)
- `React-RCTLinking.podspec.json` — Declares to (~399 tok)
- `React-RCTNetwork.podspec.json` (~433 tok)
- `React-RCTRuntime.podspec.json` (~426 tok)
- `React-RCTSettings.podspec.json` (~394 tok)
- `React-RCTText.podspec.json` (~224 tok)
- `React-RCTVibration.podspec.json` (~373 tok)
- `React-rendererconsistency.podspec.json` (~166 tok)
- `React-renderercss.podspec.json` (~206 tok)
- `React-rendererdebug.podspec.json` (~202 tok)
- `React-RuntimeApple.podspec.json` (~494 tok)
- `React-RuntimeCore.podspec.json` — /*.{cpp,h}" (~394 tok)
- `React-runtimeexecutor.podspec.json` (~294 tok)
- `React-RuntimeHermes.podspec.json` (~385 tok)
- `React-runtimescheduler.podspec.json` (~336 tok)
- `React-timing.podspec.json` (~179 tok)
- `React-utils.podspec.json` (~243 tok)
- `React.podspec.json` (~470 tok)
- `ReactAppDependencyProvider.podspec.json` (~185 tok)
- `ReactCodegen.podspec.json` (~747 tok)
- `ReactCommon.podspec.json` — /*.h", (~670 tok)
- `ReactNativeDependencies.podspec.json` — /*.{h,hpp}", (~618 tok)
- `RNCAsyncStorage.podspec.json` — /*.{h,m,mm}", (~511 tok)
- `RNDateTimePicker.podspec.json` — /*.{h,m,mm,cpp}", (~439 tok)
- `RNGestureHandler.podspec.json` — /*.{h,m,mm}", (~468 tok)
- `RNPaywalls.podspec.json` — /*.{h,m,swift}", (~180 tok)
- `RNPurchases.podspec.json` — /*.{h,m,swift}", (~227 tok)
- `RNReanimated.podspec.json` — /*.{cpp,h}", (~1034 tok)
- `RNScreens.podspec.json` — /*.{h,m,mm,cpp,swift}" (~602 tok)
- `RNSentry.podspec.json` — /*.{h,m,mm}", (~464 tok)
- `RNSVG.podspec.json` — /*.{h,m,mm}", (~692 tok)
- `RNWorklets.podspec.json` — /*.{cpp,h}", (~816 tok)
- `Yoga.podspec.json` — /*.h", (~739 tok)

## ios/Pods/hermes-engine/

- `LICENSE` — Project license (~291 tok)

## ios/Pods/hermes-engine/destroot/Library/Frameworks/macosx/hermes.framework/Versions/0/Resources/

- `Info.plist` (~231 tok)

## ios/Pods/hermes-engine/destroot/Library/Frameworks/universal/hermes.xcframework/

- `Info.plist` (~887 tok)

## ios/Pods/hermes-engine/destroot/Library/Frameworks/universal/hermes.xcframework/ios-arm64/hermes.framework/

- `Info.plist` (~230 tok)

## ios/Pods/hermes-engine/destroot/Library/Frameworks/universal/hermes.xcframework/ios-arm64_x86_64-maccatalyst/hermes.framework/Versions/0/Resources/

- `Info.plist` (~231 tok)

## ios/Pods/hermes-engine/destroot/Library/Frameworks/universal/hermes.xcframework/ios-arm64_x86_64-simulator/hermes.framework/

- `Info.plist` (~231 tok)

## ios/Pods/hermes-engine/destroot/Library/Frameworks/universal/hermes.xcframework/tvos-arm64/hermes.framework/

- `Info.plist` (~230 tok)

## ios/Pods/hermes-engine/destroot/Library/Frameworks/universal/hermes.xcframework/tvos-arm64_x86_64-simulator/hermes.framework/

- `Info.plist` (~232 tok)

## ios/Pods/hermes-engine/destroot/Library/Frameworks/universal/hermes.xcframework/xros-arm64/hermes.framework/

- `Info.plist` (~228 tok)

## ios/Pods/hermes-engine/destroot/Library/Frameworks/universal/hermes.xcframework/xros-arm64_x86_64-simulator/hermes.framework/

- `Info.plist` (~230 tok)

## ios/Pods/hermes-engine/destroot/bin/

- `hermes-lit` — This source code is licensed under the MIT license found in the (~128 tok)

## ios/Pods/hermes-engine/destroot/include/hermes/

- `AsyncDebuggerAPI.h` — ifndef HERMES_ASYNCDEBUGGERAPI_H (~3214 tok)
- `CompileJS.h` — ifndef HERMES_COMPILEJS_H (~592 tok)
- `DebuggerAPI.h` — ifndef HERMES_DEBUGGERAPI_H (~4318 tok)
- `hermes_tracing.h` — ifndef HERMES_HERMES_TRACING_H (~616 tok)
- `hermes.h` — ifndef HERMES_HERMES_H (~3912 tok)
- `RuntimeTaskRunner.h` — ifndef HERMES_RUNTIMETASKRUNNER_H (~728 tok)
- `SynthTrace.h` — ifndef HERMES_SYNTHTRACE_H (~13584 tok)
- `SynthTraceParser.h` — ifndef HERMES_SYNTHTRACEPARSER_H (~290 tok)
- `ThreadSafetyAnalysis.h` — Based on mutex.h from https://clang.llvm.org/docs/ThreadSafetyAnalysis.html (~787 tok)
- `TimerStats.h` — pragma once (~152 tok)
- `TraceInterpreter.h` — pragma once (~3100 tok)
- `TracingRuntime.h` — ifndef HERMES_TRACINGRUNTIME_H (~3020 tok)

## ios/Pods/hermes-engine/destroot/include/hermes/Public/

- `Buffer.h` — ifndef HERMES_PUBLIC_BUFFER_H (~228 tok)
- `CrashManager.h` — ifndef HERMES_PUBLIC_CRASHMANAGER_H (~1184 tok)
- `CtorConfig.h` — ifndef HERMES_PUBLIC_CTORCONFIG_H (~2102 tok)
- `DebuggerTypes.h` — ifndef HERMES_PUBLIC_DEBUGGERTYPES_H (~1671 tok)
- `GCConfig.h` — ifndef HERMES_PUBLIC_GCCONFIG_H (~3178 tok)
- `GCTripwireContext.h` — ifndef HERMES_PUBLIC_GCTRIPWIRECONTEXT_H (~339 tok)
- `HermesExport.h` — ifndef HERMES_EXPORT (~116 tok)
- `JSOutOfMemoryError.h` — ifndef HERMES_PUBLIC_JSOUTOFMEMORYERROR_H (~215 tok)
- `RuntimeConfig.h` — ifndef HERMES_PUBLIC_RUNTIMECONFIG_H (~2122 tok)
- `SamplingProfiler.h` — ifndef HERMES_PUBLIC_SAMPLINGPROFILER_H (~2739 tok)

## ios/Pods/hermes-engine/destroot/include/hermes/cdp/

- `CallbackOStream.h` — ifndef HERMES_CDP_CALLBACKOSTREAM_H (~814 tok)
- `CDPAgent.h` — ifndef HERMES_CDP_CDPAGENT_H (~1286 tok)
- `CDPDebugAPI.h` — ifndef HERMES_CDP_CDPDEBUGAPI_H (~568 tok)
- `ConsoleMessage.h` — ifndef HERMES_CDP_CDPCONSOLEMESSAGESTORAGE_H (~1082 tok)
- `DebuggerDomainAgent.h` — ifndef HERMES_CDP_DEBUGGERDOMAINAGENT_H (~3824 tok)
- `DomainAgent.h` — ifndef HERMES_CDP_DOMAINAGENT_H (~942 tok)
- `DomainState.h` — ifndef HERMES_CDP_DOMAINSTATE_H (~1492 tok)
- `HeapProfilerDomainAgent.h` — ifndef HERMES_CDP_HEAPPROFILERDOMAINAGENT_H (~677 tok)
- `JSONValueInterfaces.h` — ifndef HERMES_CDP_JSONVALUEINTERFACES_H (~332 tok)
- `MessageConverters.h` — ifndef HERMES_CDP_MESSAGECONVERTERS_H (~574 tok)
- `MessageInterfaces.h` — ifndef HERMES_CDP_MESSAGEINTERFACES_H (~584 tok)
- `MessageTypes.h` — @generated SignedSource<<1284c402aedd087ebdf70e9e76596f1c>> (~13347 tok)
- `MessageTypesInlines.h` — ifndef HERMES_CDP_MESSAGETYPESINLINES_H (~2314 tok)
- `ProfilerDomainAgent.h` — ifndef HERMES_CDP_PROFILERDOMAINAGENT_H (~311 tok)
- `RemoteObjectConverters.h` — ifndef HERMES_CDP_REMOTEOBJECTCONVERTERS_H (~628 tok)
- `RemoteObjectsTable.h` — Objects created as a result of the Debugger.paused notification (e.g. scope (~1242 tok)
- `RuntimeDomainAgent.h` — ifndef HERMES_CDP_RUNTIMEDOMAINAGENT_H (~1640 tok)

## ios/Pods/hermes-engine/destroot/include/hermes/inspector/

- `RuntimeAdapter.h` — RuntimeAdapter encapsulates a HermesRuntime object. The underlying Hermes (~742 tok)

## ios/Pods/hermes-engine/destroot/include/hermes/inspector/chrome/

- `CallbackOStream.h` — pragma once (~804 tok)
- `CDPHandler.h` — using include guards instead of #pragma once due to compile issues (~1591 tok)
- `JSONValueInterfaces.h` — pragma once (~320 tok)
- `MessageConverters.h` — pragma once (~597 tok)
- `MessageInterfaces.h` — pragma once (~563 tok)
- `MessageTypes.h` — @generated SignedSource<<3ebea508f76e06269045891097f89eb5>> (~12308 tok)
- `MessageTypesInlines.h` — pragma once (~2308 tok)
- `RemoteObjectConverters.h` — pragma once (~437 tok)
- `RemoteObjectsTable.h` — Objects created as a result of the Debugger.paused notification (e.g. scope (~1160 tok)

## ios/Pods/hermes-engine/destroot/include/jsi/

- `decorator.h` — pragma once (~8925 tok)
- `instrumentation.h` — pragma once (~1493 tok)
- `jsi-inl.h` — pragma once (~3173 tok)
- `jsi.h` — pragma once (~19127 tok)
- `JSIDynamic.h` — pragma once (~182 tok)
- `jsilib.h` — pragma once (~366 tok)
- `threadsafe.h` — pragma once (~481 tok)

## ios/Pods/lottie-ios/

- `LICENSE` — Project license (~3026 tok)
- `README.md` — Project documentation (~2052 tok)

## ios/Pods/lottie-ios/Sources/

- `PrivacyInfo.xcprivacy` (~160 tok)

## ios/Pods/lottie-ios/Sources/Private/

- `RootAnimationLayer.swift` — Created by Cal Stephens on 12/13/21. (~550 tok)

## ios/Pods/lottie-ios/Sources/Private/CoreAnimation/

- `CompatibilityTracker.swift` — Created by Cal Stephens on 5/4/22. (~1046 tok)
- `CoreAnimationLayer.swift` — Created by Cal Stephens on 12/13/21. (~5836 tok)
- `ValueProviderStore.swift` — Created by Cal Stephens on 1/13/22. (~1539 tok)

## ios/Pods/lottie-ios/Sources/Private/CoreAnimation/Animations/

- `CAAnimation+TimingConfiguration.swift` — Created by Cal Stephens on 1/6/22. (~1028 tok)
- `CALayer+addAnimation.swift` — Created by Cal Stephens on 12/14/21. (~4850 tok)
- `CombinedShapeAnimation.swift` — Created by Cal Stephens on 1/28/22. (~622 tok)
- `CustomPathAnimation.swift` — Created by Cal Stephens on 12/21/21. (~649 tok)
- `DropShadowAnimation.swift` — Created by Cal Stephens on 8/15/23. (~1541 tok)
- `EllipseAnimation.swift` — Created by Cal Stephens on 12/21/21. (~386 tok)
- `GradientAnimations.swift` — Created by Cal Stephens on 1/7/22. (~2110 tok)
- `LayerProperty.swift` — Created by Cal Stephens on 1/11/22. (~3616 tok)
- `OpacityAnimation.swift` — Created by Cal Stephens on 5/17/22. (~391 tok)
- `RectangleAnimation.swift` — Created by Cal Stephens on 12/21/21. (~493 tok)
- `ShapeAnimation.swift` — Created by Cal Stephens on 1/7/22. (~2476 tok)
- `StarAnimation.swift` — Created by Cal Stephens on 1/10/22. (~991 tok)
- `StrokeAnimation.swift` — Created by Cal Stephens on 2/10/22. (~700 tok)
- `TransformAnimations.swift` — Created by Cal Stephens on 12/17/21. (~3242 tok)
- `VisibilityAnimation.swift` — Created by Cal Stephens on 12/21/21. (~694 tok)

## ios/Pods/lottie-ios/Sources/Private/CoreAnimation/Extensions/

- `CALayer+fillBounds.swift` — Created by Cal Stephens on 12/15/21. (~287 tok)
- `KeyframeGroup+exactlyOneKeyframe.swift` — Created by Cal Stephens on 1/11/22. (~258 tok)
- `Keyframes+combined.swift` — Created by Cal Stephens on 1/28/22. (~3583 tok)
- `Keyframes+timeRemapping.swift` — Created by Cal Stephens on 1/8/24. (~507 tok)

## ios/Pods/lottie-ios/Sources/Private/CoreAnimation/Layers/

- `AnimationLayer.swift` — Created by Cal Stephens on 12/14/21. (~1915 tok)
- `BaseAnimationLayer.swift` — Created by Cal Stephens on 1/27/22. (~219 tok)
- `BaseCompositionLayer.swift` — Created by Cal Stephens on 12/20/21. (~991 tok)
- `CALayer+setupLayerHierarchy.swift` — Created by Cal Stephens on 1/11/22. (~1624 tok)
- `GradientRenderLayer.swift` — Created by Cal Stephens on 1/10/22. (~984 tok)
- `ImageLayer.swift` — Created by Cal Stephens on 1/10/22. (~551 tok)
- `InfiniteOpaqueAnimationLayer.swift` — Created by Cal Stephens on 10/10/22. (~464 tok)
- `LayerModel+makeAnimationLayer.swift` — Created by Cal Stephens on 12/20/21. (~494 tok)
- `MaskCompositionLayer.swift` — Created by Cal Stephens on 1/6/22. (~1001 tok)
- `PreCompLayer.swift` — Created by Cal Stephens on 12/14/21. (~1051 tok)
- `RepeaterLayer.swift` — Created by Cal Stephens on 8/1/22. (~730 tok)
- `ShapeItemLayer.swift` — Created by Cal Stephens on 12/13/21. (~3075 tok)
- `ShapeLayer.swift` — Created by Cal Stephens on 12/14/21. (~5892 tok)
- `SolidLayer.swift` — Created by Cal Stephens on 12/13/21. (~556 tok)
- `TextLayer.swift` — Created by Cal Stephens on 2/9/22. (~1258 tok)
- `TransformLayer.swift` — Created by Cal Stephens on 12/21/21. (~104 tok)

## ios/Pods/lottie-ios/Sources/Private/EmbeddedLibraries/EpoxyCore/Diffing/

- `Collection+Diff.swift` — Created by Laura Skelton on 11/25/16. (~2158 tok)
- `Diffable.swift` — Created by Laura Skelton on 5/11/17. (~157 tok)
- `DiffableSection.swift` — Created by eric_horacek on 12/9/20. (~143 tok)
- `IndexChangeset.swift` — Created by Laura Skelton on 11/25/16. (~1754 tok)
- `SectionedChangeset.swift` — Created by Laura Skelton on 5/11/17. (~240 tok)

## ios/Pods/lottie-ios/Sources/Private/EmbeddedLibraries/EpoxyCore/Logging/

- `EpoxyLogger.swift` — Created by eric_horacek on 12/9/20. (~783 tok)

## ios/Pods/lottie-ios/Sources/Private/EmbeddedLibraries/EpoxyCore/Model/

- `CallbackContextEpoxyModeled.swift` — Created by eric_horacek on 12/15/20. (~88 tok)
- `EpoxyModelArrayBuilder.swift` — Created by eric_horacek on 3/15/21. (~310 tok)
- `EpoxyModeled.swift` — Created by eric_horacek on 11/18/20. (~522 tok)
- `EpoxyModelProperty.swift` — Created by eric_horacek on 11/18/20. (~1302 tok)
- `EpoxyModelStorage.swift` — Created by eric_horacek on 11/18/20. (~864 tok)
- `ViewEpoxyModeled.swift` — Created by eric_horacek on 12/4/20. (~93 tok)

## ios/Pods/lottie-ios/Sources/Private/EmbeddedLibraries/EpoxyCore/Model/Internal/

- `AnyEpoxyModelProperty.swift` — Created by eric_horacek on 12/1/20. (~285 tok)
- `ClassReference.swift` — Created by Cal Stephens on 10/15/21. (~241 tok)

## ios/Pods/lottie-ios/Sources/Private/EmbeddedLibraries/EpoxyCore/Model/Providers/

- `AnimatedProviding.swift` — Created by eric_horacek on 12/16/20. (~103 tok)
- `DataIDProviding.swift` — Created by eric_horacek on 12/1/20. (~460 tok)
- `DidDisplayProviding.swift` — Created by eric_horacek on 1/6/21. (~364 tok)
- `DidEndDisplayingProviding.swift` — Created by eric_horacek on 12/15/20. (~396 tok)
- `DidSelectProviding.swift` — Created by eric_horacek on 12/2/20. (~307 tok)
- `ErasedContentProviding.swift` — Created by eric_horacek on 12/2/20. (~484 tok)
- `MakeViewProviding.swift` — Created by eric_horacek on 12/1/20. (~564 tok)
- `SetBehaviorsProviding.swift` — Created by eric_horacek on 12/2/20. (~360 tok)
- `SetContentProviding.swift` — Created by eric_horacek on 12/1/20. (~351 tok)
- `StyleIDProviding.swift` — Created by eric_horacek on 12/1/20. (~252 tok)
- `TraitCollectionProviding.swift` — Created by eric_horacek on 12/16/20. (~116 tok)
- `ViewDifferentiatorProviding.swift` — Created by Bryan Keller on 12/17/20. (~301 tok)
- `ViewProviding.swift` — Created by eric_horacek on 12/16/20. (~111 tok)
- `WillDisplayProviding.swift` — Created by eric_horacek on 12/15/20. (~367 tok)

## ios/Pods/lottie-ios/Sources/Private/EmbeddedLibraries/EpoxyCore/SwiftUI/

- `EpoxyableView+SwiftUIView.swift` — Created by eric_horacek on 9/13/21. (~1321 tok)
- `EpoxySwiftUIIntrinsicContentSizeInvalidator.swift` — Created by matthew_cheok on 11/19/21. (~341 tok)
- `EpoxySwiftUILayoutMargins.swift` — Created by eric_horacek on 10/8/21. (~373 tok)
- `SwiftUIView.swift` — Created by eric_horacek on 9/8/22. (~1235 tok)
- `UIView+SwiftUIView.swift` — Created by eric_horacek on 3/3/22. (~332 tok)
- `UIViewConfiguringSwiftUIView.swift` — Created by eric_horacek on 3/4/22. (~435 tok)

## ios/Pods/lottie-ios/Sources/Private/EmbeddedLibraries/EpoxyCore/SwiftUI/LayoutUtilities/

- `MeasuringViewRepresentable.swift` — Created by eric_horacek on 6/22/22. (~1034 tok)
- `SwiftUIMeasurementContainer.swift` — Created by Bryn Bodayle on 1/24/22. (~4647 tok)

## ios/Pods/lottie-ios/Sources/Private/EmbeddedLibraries/EpoxyCore/Views/

- `BehaviorsConfigurableView.swift` — Created by Tyler Hedrick on 5/26/20. (~469 tok)
- `ContentConfigurableView.swift` — Created by Laura Skelton on 5/30/17. (~404 tok)
- `EpoxyableView.swift` — Created by eric_horacek on 1/13/21. (~75 tok)
- `StyledView.swift` — Created by Laura Skelton on 4/14/16. (~468 tok)
- `ViewType.swift` — Created by Cal Stephens on 6/26/23. (~436 tok)

## ios/Pods/lottie-ios/Sources/Private/EmbeddedLibraries/LRUCache/

- `LRUCache.swift` — LRUCache.swift (~1684 tok)

## ios/Pods/lottie-ios/Sources/Private/EmbeddedLibraries/ZipFoundation/

- `Archive.swift` — Archive.swift (~4612 tok)
- `Archive+BackingConfiguration.swift` — Archive+BackingConfiguration.swift (~1283 tok)
- `Archive+Helpers.swift` — Archive+Helpers.swift (~3607 tok)
- `Archive+MemoryFile.swift` — Archive+MemoryFile.swift (~1340 tok)
- `Archive+Progress.swift` — Archive+Progress.swift (~558 tok)
- `Archive+Reading.swift` — Archive+Reading.swift (~1515 tok)
- `Archive+ReadingDeprecated.swift` — Archive+ReadingDeprecated.swift (~297 tok)
- `Archive+Writing.swift` — Archive+Writing.swift (~4475 tok)
- `Archive+WritingDeprecated.swift` — Archive+WritingDeprecated.swift (~632 tok)
- `Archive+ZIP64.swift` — Archive+ZIP64.swift (~1923 tok)
- `Data+Compression.swift` — Data+Compression.swift (~4433 tok)
- `Data+CompressionDeprecated.swift` — Data+CompressionDeprecated.swift (~349 tok)
- `Data+Serialization.swift` — Data+Serialization.swift (~1166 tok)
- `Entry.swift` — Entry.swift (~3415 tok)
- `Entry+Serialization.swift` — Entry+Serialization.swift (~2520 tok)
- `Entry+ZIP64.swift` — Entry+ZIP64.swift (~1587 tok)
- `FileManager+ZIP.swift` — FileManager+ZIP.swift (~4104 tok)
- `URL+ZIP.swift` — URL+ZIP.swift (~231 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/LayerContainers/

- `MainThreadAnimationLayer.swift` — MainThreadAnimationLayer.swift (~2490 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/LayerContainers/CompLayers/

- `CompositionLayer.swift` — LayerContainer.swift (~1352 tok)
- `ImageCompositionLayer.swift` — ImageCompositionLayer.swift (~348 tok)
- `MaskContainerLayer.swift` — MaskContainerLayer.swift (~1218 tok)
- `NullCompositionLayer.swift` — NullCompositionLayer.swift (~178 tok)
- `PreCompositionLayer.swift` — PreCompositionLayer.swift (~1071 tok)
- `ShapeCompositionLayer.swift` — ShapeLayerContainer.swift (~415 tok)
- `SolidCompositionLayer.swift` — SolidCompositionLayer.swift (~448 tok)
- `TextCompositionLayer.swift` — TextCompositionLayer.swift (~1605 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/LayerContainers/Utility/

- `CachedImageProvider.swift` — Created by Jianjun Wu on 2022/5/12. (~478 tok)
- `CompositionLayersInitializer.swift` — CompositionLayersInitializer.swift (~955 tok)
- `CoreTextRenderLayer.swift` — TextLayer.swift (~3305 tok)
- `InvertedMatteLayer.swift` — InvertedMatteLayer.swift (~322 tok)
- `LayerFontProvider.swift` — LayerFontProvider.swift (~202 tok)
- `LayerImageProvider.swift` — LayerImageProvider.swift (~336 tok)
- `LayerTextProvider.swift` — LayerTextProvider.swift (~194 tok)
- `LayerTransformNode.swift` — LayerTransformPropertyMap.swift (~1299 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/Extensions/

- `ItemsExtension.swift` — ItemsExtension.swift (~1115 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/NodeProperties/

- `NodeProperty.swift` — NodeProperty.swift (~337 tok)
- `ValueContainer.swift` — ValueContainer.swift (~211 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/NodeProperties/Protocols/

- `AnyNodeProperty.swift` — AnyNodeProperty.swift (~342 tok)
- `AnyValueContainer.swift` — AnyValueContainer.swift (~156 tok)
- `KeypathSearchable.swift` — KeypathSettable.swift (~146 tok)
- `NodePropertyMap.swift` — NodePropertyMap.swift (~211 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/NodeProperties/ValueProviders/

- `GroupInterpolator.swift` — KeyframeGroupInterpolator.swift (~287 tok)
- `SingleValueProvider.swift` — SingleValueProvider.swift (~180 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/Nodes/LayerEffectNodes/

- `DropShadowNode.swift` — Created by Lan Xu on 2024/6/7. (~879 tok)
- `LayerEffectNode.swift` — Created by Lan Xu on 2024/6/8. (~136 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/Nodes/ModifierNodes/

- `RoundedCornersNode.swift` — RoundedCornersNode.swift (~579 tok)
- `TrimPathNode.swift` — TrimPathNode.swift (~2517 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/Nodes/OutputNodes/

- `GroupOutputNode.swift` — TransformNodeOutput.swift (~468 tok)
- `PassThroughOutputNode.swift` — PassThroughOutputNode.swift (~280 tok)
- `PathOutputNode.swift` — PathNodeOutput.swift (~624 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/Nodes/OutputNodes/Renderables/

- `FillRenderer.swift` — FillRenderer.swift (~299 tok)
- `GradientFillRenderer.swift` — GradientFillRenderer.swift (~1502 tok)
- `GradientStrokeRenderer.swift` — GradientStrokeRenderer.swift (~386 tok)
- `LegacyGradientFillRenderer.swift` — LegacyGradientFillRenderer.swift (~1027 tok)
- `StrokeRenderer.swift` — StrokeRenderer.swift (~841 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/Nodes/PathNodes/

- `EllipseNode.swift` — EllipseNode.swift (~992 tok)
- `PolygonNode.swift` — PolygonNode.swift (~1414 tok)
- `RectNode.swift` — RectNode.swift (~1910 tok)
- `ShapeNode.swift` — PathNode.swift (~402 tok)
- `StarNode.swift` — StarNode.swift (~2053 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/Nodes/RenderContainers/

- `GroupNode.swift` — GroupNode.swift (~1484 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/Nodes/RenderNodes/

- `FillNode.swift` — FillNode.swift (~537 tok)
- `GradientFillNode.swift` — GradientFillNode.swift (~787 tok)
- `GradientStrokeNode.swift` — GradientStrokeNode.swift (~1384 tok)
- `StrokeNode.swift` — StrokeNode.swift (~1563 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/Nodes/Text/

- `TextAnimatorNode.swift` — TextAnimatorNode.swift (~2507 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/Protocols/

- `AnimatorNode.swift` — AnimatorNode.swift (~1727 tok)
- `PathNode.swift` — PathNode.swift (~74 tok)
- `RenderNode.swift` — RenderNode.swift (~369 tok)

## ios/Pods/lottie-ios/Sources/Private/MainThread/NodeRenderSystem/RenderLayers/

- `ShapeContainerLayer.swift` — ShapeContainerLayer.swift (~432 tok)
- `ShapeRenderLayer.swift` — RenderLayer.swift (~625 tok)

## ios/Pods/lottie-ios/Sources/Private/Model/

- `DictionaryInitializable.swift` — DictionaryInitializable.swift (~390 tok)

## ios/Pods/lottie-ios/Sources/Private/Model/Assets/

- `Asset.swift` — Asset.swift (~320 tok)
- `AssetLibrary.swift` — AssetLibrary.swift (~596 tok)
- `ImageAsset.swift` — ImageAsset.swift (~1008 tok)
- `PrecompAsset.swift` — PrecompAsset.swift (~271 tok)

## ios/StashAI/

- `PrivacyInfo.xcprivacy` (~852 tok)

## lib/

- `aiService.ts` — Deterministic 50/30/20 budget from profile fields. Used as a fallback when (~1593 tok)
- `biometricPrefs.ts` — User preference for Face ID / Touch ID vault lock. (~329 tok)
- `dashboardEvents.ts` — Exports requestImportHistoryOpen, clearImportHistoryOpenRequest, subscribeToImportHistoryRequests (~157 tok)
- `demoData.ts` — Demo data for App Store screenshots. (~2437 tok)
- `exchangeRates.ts` — Get the conversion rate from `from` to `to`. (~1538 tok)
- `exchangeRates.ts` — Single source for fiat exchange-rate fetching/conversion. Wraps open.er-api.com with 12h AsyncStorage cache + in-memory mirror + in-flight dedupe. Exports `getExchangeRate(from, to)` and `convertAmount(amount, from, to)`. Used by `context/CurrencyContext` (wallet conversion on currency switch) and `app/(tabs)/goals/[id].tsx` (cross-region shared-goal contributions). Returns null on total failure — callers must treat as "no rate available" not "rate=1". (~1500 tok)
- `featureNudges.ts` — Exports NUDGE_KEYS, NudgeKey, hasSeenNudge, markNudgeSeen + 2 more (~493 tok)
- `functionAuth.ts` — Exports getFunctionAuthHeaders, invokeAuthedFunction (~493 tok)
- `gemini_v2.ts` — Strip any JSON structure from a model reply so raw JSON never leaks to the UI. (~10030 tok)
- `importBillingSchedule.ts` — lib/importBillingSchedule.ts (~1441 tok)
- `notificationService.ts` — Request notification permissions. Must only be called AFTER the user has (~5281 tok)
- `paydayTrigger.ts` — Checks if today is the user's payday and processes income if so. (~2008 tok)
- `posthog.ts` — Exports posthog, isPostHogEnabled (~523 tok)
- `quickSubscriptionEvents.ts` — Exports requestQuickSubscriptionOpen, clearQuickSubscriptionOpenRequest, subscribeToQuickSubscriptio (~176 tok)
- `reviewPrompt.ts` — Note this externally if a Sentry/Crashlytics error fires; reviewPrompt (~1295 tok)
- `shakeDetector.ts` — Send a local notification when the user shakes the phone outside the app (~1358 tok)
- `subscription.ts` — Forces a Supabase profile + billing-row sync from the live RevenueCat state. (~7984 tok)
- `subscriptionBilling.ts` — Calculates the next billing date after a given date. (~2177 tok)
- `subscriptionDetector.ts` — Scans the last 60 days of transactions for recurring payments. (~3001 tok)
- `subscriptionNotifications.ts` — Request notification permissions. (~3146 tok)

## lib/api/

- `geminiWrapper.ts` — Scrub any JSON envelope from a reply so the UI never shows raw structure. (~1289 tok)

## lib/banking/

- `trueLayer.ts` — Client TrueLayer connect/sync wrapper plus bank account types and credit-card helpers/utilization. (~1760 tok)

## lib/cascade/

- `cascadeLogic.ts` — Validates a cascade returned by the model. Returns a sanitised version (~988 tok)

## lib/solon/

- `loadSpendContext.ts` — Fetches profile, wallet, locked funds, and recent spending to mirror (~1040 tok)
- `reactiveScan.ts` — Scans the last 7 days of outflows and writes `solon_flags` (+ syncs `transactions` (~2092 tok)

## plugins/

- `withQuickExpenseAppIntent.js` — fs: withQuickExpenseSwiftFile, withQuickExpenseAppDelegate, withQuickExpenseXcodeProject, withQuickE (~1399 tok)

## supabase/functions/_shared/

- `trueLayerClient.ts` — Shared TrueLayer AIS client for accounts, cards, balances, and transactions. (~3050 tok)

## supabase/functions/analyze-bank-statement/

- `index.ts` — Maximum allowed size per file (10 MB) (~15106 tok)

## supabase/functions/card-insights/

- `index.ts` — User-facing Pro endpoint: computes 30d/90d spend analytics, category rollups, top merchants/transactions, utilization trend from snapshots, and statement delta for one credit-card account. (~5120 tok)

## supabase/functions/cashflow-summary/

- `index.ts` — Pro-only pay-cycle cashflow snapshot API: reimplements getPayCycle logic server-side, returns income/expense/category/merchant aggregates for current or previous cycle, recurring/subscription due items, previous-cycle comparison, and safe-to-spend per-day. (~8200 tok)

## supabase/functions/delete-user/

- `index.ts` — supabase/functions/delete-user/index.ts (~1447 tok)

## supabase/functions/gemini-proxy/

- `index.ts` — supabase/functions/gemini-proxy/index.ts (~12797 tok)

## supabase/functions/net-worth/

- `index.ts` — Pro-only net-worth API: computes current liquid/debt/net values from active non-hidden accounts, builds carry-forward historical net-worth series from balance snapshots, returns 7d/30d/90d change metrics, and includes institution/account liquid+debt breakdowns. (~7600 tok)

## supabase/functions/notify-card-alerts/

- `index.ts` — Cron-protected smart card alert worker: evaluates utilization threshold breaches (weekly bucket dedupe), detects subscription price increases per merchant/card, flags overdue minimum payments, writes `card_alerts` history, and fanouts Expo pushes. (~8200 tok)

## supabase/functions/notify-card-payments/

- `index.ts` — Daily cron: fans out push notifications for credit-card payments coming due within any of the user's `card_due_lead_days`; batches Expo pushes, dedupes via `notified_card_payments`, and emits `{ type: 'card_due', accountId, leadDays }`. (~7350 tok)

## supabase/functions/revenuecat-webhook/

- `index.ts` — API routes: GET (4 endpoints) (~1027 tok)

## supabase/functions/truelayer-callback/

- `index.ts` — OAuth callback: stores encrypted TrueLayer tokens and seeds bank_accounts rows for accounts/cards. (~2410 tok)

## supabase/functions/truelayer-sync/

- `index.ts` — supabase/functions/truelayer-sync/index.ts (~5414 tok)

## supabase/migrations/

- `20260421000001_subscriptions_pro_dedup_and_unique.sql` — Dedup existing duplicate (user_id, merchant) rows in subscriptions, keeping only the oldest. (~155 tok)
- `20260423000001_goal_preview_by_code_rpc.sql` — ============================================================================ (~665 tok)
- `20260423000002_reset_stale_atlas_windows.sql` — FIX D — BUG-4: Atlas "24h limit reached" shown on brand-new / untouched-free (~255 tok)
- `20260423000003_normalize_subscription_cycle.sql` — FIX E — BUG-7: existing rows in the `subscriptions` table may store the (~247 tok)
- `20260423000004_reset_expired_atlas_windows.sql` — BUG-26-5: reset any Atlas quota window whose reset_at is in the past. (~205 tok)
- `20260501000000_subscriptions_free_trial.sql` — Add free-trial tracking to user-managed subscriptions. (~183 tok)
- `20260501000000_subscriptions_user_writes_rls.sql` — bug-160: subscriptions table needs user-scoped INSERT/UPDATE/DELETE policies. (~773 tok)
- `20260503000000_goal_multi_currency.sql` — Adds `goals.currency_code` (denomination, set from creator's profile, backfilled to creator's currency) + `goal_contributions.{source_amount,source_currency,exchange_rate}` (per-contribution provenance for cross-region groups). Updates `add_shared_goal_contribution` (back-compat new optional source params), `get_shared_goal_detail`, `get_goal_preview_by_code`, `join_shared_goal` to surface goal currency. (~2700 tok)
- `20260503000000_goal_multi_currency.sql` — ============================================================================ (~4561 tok)
- `20260506000000_profiles_stretch_horizon.sql` — Adds the stretch_horizon_days column used by irregular-income users (~223 tok)
- `20260511000000_bank_accounts_credit_cards.sql` — Extends bank_accounts with nullable credit-card fields, due-date index, and credit-card currency check. (~360 tok)
- `20260512000000_credit_card_due_prefs.sql` — Ensures the notification prefs table exists with owner RLS, adds card-due reminder settings, and creates the `notified_card_payments` dedupe table keyed by (bank_account_id, payment_due_date, lead_days). (~1260 tok)
- `20260512000001_notify_card_payments_cron.sql` — Registers the daily 14:00 UTC pg_cron job that invokes `/notify-card-payments` with the shared cron bearer secret. (~344 tok)
- `20260513000000_bank_account_balance_snapshots.sql` — Adds `bank_account_balance_snapshots` (daily account/card balances + credit limit), user/date index, and owner SELECT RLS. (~380 tok)
- `20260514000000_smart_card_alerts.sql` — Extends `user_notification_prefs` with smart-card thresholds/toggles and creates `card_alerts` dedupe+history table (owner SELECT/UPDATE RLS, unique `(bank_account_id, alert_type, dedupe_key)`). (~760 tok)
- `20260514000001_notify_card_alerts_cron.sql` — Registers a pg_cron `*/30 * * * *` job that POSTs `/notify-card-alerts` with the shared cron bearer secret via pg_net. (~370 tok)

## utils/

- `payCycle.ts` — Exports PaydayProfile, PayCycle, daysUntilPayday, getPayCycle, calculateDailySafeToSpend (~1491 tok)
- `paydayLogic.ts` — Matches both the app value 'ondemand' and the DB value 'irregular' (case-insensitive). (~1921 tok)
