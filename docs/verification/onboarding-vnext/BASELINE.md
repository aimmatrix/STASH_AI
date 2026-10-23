# Onboarding vNext — BASELINE (Phase A)

Recorded 2026-10-23. Source facts are from the implementation base below, read in this worktree.
Line numbers are at the base revision and will drift as the candidate changes.

## Base and freshness

| Item | Value |
|---|---|
| Implementation base | `origin/main` = `3edfb2c4bca40298e4024256624d09d7af9e94fd` (Merge PR #161, 2026-10-22 21:32 BST), re-fetched 2026-10-23: no newer commits |
| Brief's assessed source | `ab9aca90…` / cached `3edfb2c4`. `git diff ab9aca90 3edfb2c4` over onboarding, plan, route, flags, attribution, scanner, `usePlanWeek`, FirstWinsCard: only 3 added lines in `app/(tabs)/index.tsx` (Stash Bot widget) |
| Worktree / branch | `/Users/ammad/Downloads/Projects/stash-wt-onboarding-vnext`, `feat/onboarding-vnext` |
| Shared checkout | `STASH_AI-main` on `feat/monthly-paid-intro-399` @ `077d69ae` (4 Oct), ~50 modified files + many untracked. **Not touched.** Its `node_modules` lacks `react-native-webview` (origin/main dependency), so this worktree has its own `npm ci` install |
| Served production bundle | Not verified (no production/OTA reads performed). Memory notes say iOS 2.3.4 is live with OTAs from `045e784f`; the candidate is not intended for that runtime without a separate release decision |
| Reference docs | Copied untracked research/brief files from the shared checkout (same relative paths, originals unchanged): improvement plan (22 Oct), consolidated research (21 Oct), Duolingo + Notion teardowns, scan brief (14 Oct), activation extract (10 Oct), retention plan (27 Sep), workflow guide, launcher notes, this brief. `interaction-principles.md` and `PRINCIPLES.md` come from origin/main (origin/main's interaction principles are newer than the shared checkout's) |

## Current flags and variant selection

- `lib/featureFlags.ts`: `swipeOnboarding` default **true**; `app.config.js` bakes `STASH_SWIPE_ONBOARDING !== '0'`. Fresh drafts get `variant: 'swipe', swipeVersion: 3` (six habit cards). Questions flow is the rollback; legacy swipe v2 drafts resume their own steps.
- `PlanOnboardingFlow` chooses the variant once at draft creation; `readPlanDraft` maps unknown `variant` values to Questions and validates screen names against `PLAN_SCREEN_ORDER`.
- Dev-only `DevSwipeLink` (rendered only under `__DEV__`) switches the Questions welcome to swipe for one run.
- `deferOnboardingPaywall` true. `openBanking`/`bankLinking` false → BankLinkStep never shows.

## Observed journey (source; no fresh-install device walkthrough yet)

Swipe v3 (default): intro "Let's learn how you spend." → six habit cards → currency → balance → payday calendar → "Here's your plan." (habit rows with GBP typical estimates, sliders) → save → username → offer → bank → reminder → Home.

- Reveal leads with **"You can spend £X a day"**; a shortfall still renders **£0.00 a day** with an amber line "Your bills are more than you have right now." (`SwipeV3Screens.tsx:162-164`).
- Estimates are named `"Rent (Estimate)"` in payment rows; saved as `planned_cashflows` rows with origin prefix `weekly-plan:estimate:` dated at the end date (`planPersist.ts:218-237`).
- Six-habit category lines write a non-zero `monthly_budget`; `resolveHeroFigure` prefers a positive monthly budget over the plan figure (`heroFigure.ts:79`), so swipe v3 accounts may see the budget figure, not the plan figure, on Home. Recorded, not changed.

## State machine and persistence

- Draft: AsyncStorage `plan_draft_v1`, `version: 1`. One owner (`PlanOnboardingFlow`), debounced writes (immediate on `save`, swipe v3, and scan rows). `readPlanDraft` sanitises optional fields individually; malformed core fields null the draft.
- Save: auth (Apple/Google/email) → session lands → `savePlan(userId, draft)`. Separate failure states: auth failed, awaiting email confirmation (address + resend survive restart), save failed ("Account created · plan not saved yet", retry). `autoSaveOnSignIn` survives a navigator remount. Anonymous statement-scan sessions are signed out before sign-up.
- `savePlan` (`lib/plan/planPersist.ts`): completed-account guard (returning account → `false`, nothing written); Starting Balance row (= balance + pre-auth spends) check-before-insert; spends by `external_id`; `planned_cashflows` upsert by `origin_key` + stale removal; `category_budgets`; `weekly_plans` (`end_date, date_mode, payments_mode ∈ {added,none,later} (CHECK), protected_amount, saved_at`) via `savePlanHomeToServer`; profile last (`manual_wallet_balance`, `next_payday` only for a chosen date, `stretch_horizon_days`, `income_mode/pay_frequency 'irregular'`, `has_completed_onboarding`).
- Home number: `hooks/usePlanWeek.ts` recomputes with `computePlan` from the live wallet, `recurring_payments`, pending `planned_cashflows` and the `weekly_plans` marker (`recoverPlanHome`: server wins, local `plan_home_v1` marker cached). `paymentsMode` on Home = `'added'` whenever any payment exists, else the marker's.

## Ledger semantics (scanner and manual)

- The visible wallet is `profiles.manual_wallet_balance` (+ `wallet_balance`), moved by the `adjust_wallet_balance` RPC; the insert trigger only touches a dead column.
- The post-signup screenshot scanner (`app/scan-expenses.tsx` → `applyScannedTransactions`) **always** debits the wallet (or a manual account via RPC) for every saved row. There is no balance-neutral option. "Match my bank" (post-save) can set the wallet absolutely from a scanned balance.
- The only balance-neutral history import is `source: 'statement_import'` (statement backfill); edit/delete skip balance moves for that source (`lib/transactionEdit.ts`).
- Onboarding's own pre-auth spends avoid double subtraction by raising the Starting Balance by their total (`planPersist.ts:13-17,147`).
- Consequence: sending a just-typed balance's history through the scanner subtracts it twice. A first-use scan needs explicit reconciliation.
- Scanner idempotency: single-flight save, per-visit `handledIds`; `external_id` minted per apply call; same-day history duplicates unticked by default. Offline queue flush honours `skipWalletAdjust`.
- Manual Quick Expense: write-ahead offline queue, `Save offline`, wallet moved on flush.

## Home on first open (Focused Home is on for app version ≥ 2.3.3; app.json is 2.3.5)

- Order: update banner → PromoBanner (renders nothing today: promo phase over) → `PlanHomeSection` (PlanProCard "Keep your plan current with Pro" / trial, 7-day snooze) → BalanceHeader hero ("a day until {date}") → PlanHomeRow "Improve your plan" → runway widget → tip → **next-step slot** (one card; quiet days allow only income_question, plan_check, runway_setup, friend_request) → chips → goals → "Your money" pills (Add income, **Scan transactions**, **Analyse statement**, Debt) → … → Add expense button.
- `FirstWinsCard` is **retired** (`lib/dashboardWidgets.ts:191-202`): never rendered. There is no first-use task today.
- While the plan loads, `usePlanWeek` reports `isPlanAccount: false`, so the hero shows the **cash-engine figure** (`data.safeToSpend`) rather than a placeholder (`homePlanHero.test.tsx` pins this). The "Working out your number…" card is unreachable.
- Focused hero never shows the "Before rent and bills" qualifier (only the classic caption does).
- Auto-presented on a new free account despite quiet days: **"3 free scans" popup** (2 s, not quiet-gated) and the **notification pre-prompt** (after the first logged spend, unless the onboarding reminder step already recorded an ask). Dashboard handoffs (split/challenge invites, web money check) run on focus.
- Reminders: ReminderStep requests iOS provisional permission and schedules a 20:30 daily default for new accounts; Home's first-72h `syncLoggingReminderOnHome` does the same if the step was skipped/killed. A full time picker exists at `app/logging-reminder.tsx`; the pre-prompt path is `requestPermissionsInteractively` → `registerPushToken` → `enableReminderFromPrompt`. Today's slot is skipped after a check-in.
- Offer: OfferStep (RevenueCat store price/trial; skips for already-onboarded, Pro, no catalogue). Trial-ending notices are scheduled from OfferStep purchases, ProPaywallModal purchases and referral offers. Nothing in the post-save steps touches referral/creator redemption; `handleComplete` redeems the pending referral and stamps What's New.
- Username: optional post-save step; social sharing prompts for one when missing (`lib/usernamePrompt.ts`).

## Analytics

- Flow variant/version are module-level (`setOnboardingFlowVariant('swipe'|null)`, `v6_uk_spend` / `v8_swipe3`). All `onboarding_*`/`signup_*` events are legacy (generic sanitiser); new event names must be canonical (catalogue entry + features map).
- `onboarding_completed` fires after `savePlan` for new AND already-onboarded accounts, before the post-save steps and Home — not evidence of first Home or first use (confirmed).
- `first_home_visit` fires once per account per device on first Home visit (route-level, not plan-visible). Expense journey canonical events carry `entry_point` (closed enum).
- Install attribution (`lib/installAttribution*.ts`) captures Play referrer, deep link UTM, web handoff, creator/referral codes; never stores raw referrers. Coverage in production not measured here.

## Baseline checks

| Command | Result |
|---|---|
| `NODE_ENV=test npx jest --silent --json` (full suite, untouched base) | 1036 / 1037 suites pass, 30061 tests pass. **Pre-existing failure:** `__tests__/storeBilledI18n.test.ts` ("via {store}" not rendered via `translateUiString`) — unrelated to onboarding |

## Unknowns (not verified here)

- What production users are actually served (runtime/OTA head) and live flag values.
- Real-user funnel, attribution coverage, scan allowance usage — no PostHog/RevenueCat/Supabase reads were made under this brief.
- Native rendering of any current screen on this base (no device walkthrough yet; see QA.md for what was later captured).
- Whether the shared simulators hold production accounts (they may: memory says the demo account writes to prod). Any native check must use an isolated/erased simulator and must not sign out the shared demo account.
