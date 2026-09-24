# Build spec (final): UK student activation (PLAN v3, Phases 0–3, hide Open Banking, quiet first days)

- **Worktree:** `/Users/ammad/Downloads/Projects/STASH_AI-uk-activation`, branch `feat/uk-activation-2026-09`.
- **Base:** the worktree sits at `ce17c926`, which is **4 commits behind `main`** (`599c205c`). Those 4 commits add currency stamping (`lib/walletCurrency.ts`) to `planPersist.ts`, `scanTransactions.ts`, `QuickExpenseModal.tsx` and `TransactionBottomSheet.tsx`. **W0's first action is `git merge --ff-only main`**, recorded as `BASE`. Every line anchor below is on `599c205c`. Where main added lines, anchors drift by up to +8, so find the quoted code rather than trusting the number.
- **Plan:** `docs/audits/posthog-deep-audit-2026-09-22/PLAN.md` (with REPORT.md and 2 tsv files) is already in this worktree, untracked. W11 commits it.
- **Migrations:** the latest one, local and live, is `20260922234020_transactions_currency_stamp_trigger`. The new files are `20260923100000` to `20260923100500`.
- **Concurrent work:** the `STASH_AI-main` checkout has uncommitted changes in `components/plan/PlanWeekCard.tsx`, `components/plan/PlanHomeSection.tsx`, `components/RunwayWidget.tsx`, `lib/analyticsFeatures.json` and the shopping files. Do not touch that checkout. W5's `PlanWeekCard` change (hero, l104–120) and W0's `analyticsFeatures.json` additions don't overlap its hunks. W11 lists them for the merge.

---

## 0. Read first

### 0.1 Blocker: an OTA cannot change a fresh install's first session
`app.json` has `"updates": { "fallbackToCacheTimeout": 0 }` and the runtime policy is `appVersion`. A new App Store install runs the embedded 2.2.6 bundle (today's onboarding) on its first launch. The OTA only applies from the second cold start. Creator traffic on 1 Oct will be fresh installs, so this branch ships twice:
1. An **OTA to runtime 2.2.6**, published while `app.json` still says 2.2.6. This reaches existing users, and new users from their second launch.
2. A **native 2.2.7 build** that embeds the same JS, approved before 1 Oct. Only the user can do this (§9).

Do not work around this with `Updates.reloadAsync()`: RN 0.81.5 has a reload deadlock. D0 is decided at ship time.

### 0.2 Team rules (one shared worktree, parallel agents)
- Edit only files you own (§4). Never run `git add -A`, `reset`, `stash`, `checkout -- <file>` or `restore` on files you don't own. Stage with `git add <your paths>`.
- Commit locally as `feat(uk-activation): Wn <summary>`. End the message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do not push or merge.
- Never touch `package.json` or the lockfile. Subagents have silently bumped deps before, so W11 checks this.
- **Nothing outward-facing.** No `supabase db push`, `apply_migration`, `deploy_edge_function`, `eas update` or `npm run ota:*`. No emails or pushes sent. No changes to PostHog, AppsFlyer, Resend or Vercel settings. The only thing allowed against live systems is **read-only SELECT** through Supabase MCP `execute_sql`, to pull live definitions.
- Code against the contracts in §5. Until the owning item lands, tsc errors in *other* items' files are expected. An item is done when files it owns have no tsc errors and the jest suites it owns pass.
- W0 is the exception: it must leave the whole tree green (tsc, lint, jest) before W1–W8 start.

### 0.3 Repo rules every item follows
- Auto-presented prompts use `components/ScreenOverlay.tsx`, never `<Modal transparent>` (`__tests__/screenOverlay.test.tsx`).
- Client `profiles` writes use `.update({...}).eq('id', userId)`, never an upsert that merges. A new client-written column needs `grant update (col) on public.profiles to authenticated`.
- **No new `transactions.source` values in this build.** Scanned rows use `'statement_scan'` and typed rows use `'manual'`. Every client transaction insert carries `...currencyCodeField(code)` from `lib/walletCurrency.ts`.
- User-facing strings go through `t()`, `tf()` or `translateUiString` with `{placeholders}`, never template-literal labels. Each item keeps its strings in its own module (§5.8), and W11 registers the modules. An English source string lives in **exactly one** module. `"What did you spend today?"` belongs to W2's module; W4 uses it without redeclaring it.
- Never label a confirm button "Done". Pass `doneAccessory={false}` on money inputs. Focus styling is border-only. `KeyboardAvoidingView` behaviour is never undefined.
- Key effects on `user?.id`, `user?.created_at` or `user?.is_anonymous`, never on the `user` object.
- Never put `flex: 1` on a ScrollView `contentContainerStyle`; use `flexGrow`.
- Analytics props carry counts and states only: no amount, merchant, price or email. Every new event and route goes in `lib/analyticsFeatures.json`.
- Read `docs/design/PRINCIPLES.md` before any UI item (W2, W3, W4, W5, W6): one primary action, delete before you add.

---

## 1. Definitions

| Term | Definition |
|---|---|
| **Real expense** | `type = 'expense' AND coalesce(category,'') NOT IN ('Initial Setup','Adjustment','Manual Stash','Goal') AND NOT coalesce(is_sample,false)`. Defined once in SQL as `public.is_real_expense(p_type text, p_category text, p_is_sample boolean)` (migration 100300). The cohort, the backlog RPC and the metric all use it. |
| **First days** | `now − auth user.created_at < 72h`. A missing or unparseable `created_at` means **not** first days. Re-evaluated whenever the app becomes active. |
| **Active day** | A distinct local `YYYY-MM-DD` on which a signed-in, non-anonymous user opened the app. Stored per install in AsyncStorage `@stashai:active_days_v1` (newest 30). |
| **Notification state** | `'none' \| 'quiet' \| 'full' \| 'denied'`. iOS `ios.status` 3 (PROVISIONAL) or 4 (EPHEMERAL) maps to `quiet`. `full` and `quiet` can deliver. |
| **Free scan** | Each auth user id gets `public.free_scan_cap()` lifetime screenshot scans; the cap is **1**. The anonymous onboarding session and the real account are different ids, which gives "1 in onboarding + 1 after sign-up". Pro users never use it up. Stored in `free_action_usage` as `action = 'scan_free_lifetime'` and never reset. The server refunds the scan when it finds no transactions or throws. |
| **Log-entry target** | Where a "log today" tap lands: the scanner if the user is Pro (live or cached) or has a free scan left, otherwise quick add. Unknown or error means quick add. It **never** lands on a paywall. If the scanner is reached with `?from=log` but can't scan, it redirects to quick add. |
| **Market** | `uk` if the timezone is one of `Europe/London`, `Europe/Belfast`, `Europe/Jersey`, `Europe/Guernsey`, `Europe/Isle_of_Man`. Any other known timezone is `other`. Otherwise region `GB` is `uk` and any other known region is `other`. Otherwise a currency other than GBP is `other`. Anything else is `unknown`. GBP alone never means UK. |
| **Balance semantics (D1 = A)** | The money step asks what the student has **now**, which already has today's spending taken off. Spends are shown but not subtracted again. The Starting Balance row = balance + spends, so the ledger ends at the typed balance. |

---

## 2. Decisions built in (defaults; the user can flip them)

| # | Decision | What's built | Cost to flip |
|---|---|---|---|
| D0 | `fallbackToCacheTimeout` for 2.2.7 | Not changed here | `app.json` edit during `/ship` |
| **D1 (needs your call)** | Balance semantics | **A:** "How much is in your bank right now? Include what's left of your loan." PLAN step 2 literally says "this term's loan amount" (B). A mid-term student would then enter the full term and get a daily number 2–3× too high, so A is recommended. | B changes W1 planMath and planPersist (subtract spends, wallet = balance − spends) plus W2 copy |
| D2 | StudentVerificationPanel in the first session | Dropped (student pricing is off). It stays at `/student-verification`. | 1 line in `app/(auth)/onboarding.tsx` |
| D3 | First-wins card | Retired globally (`retired: true`) | 1 line |
| **D4** | One reminder per user | **New accounts** get the daily 8:30pm reminder from the sign-up step. **Existing accounts** keep today's one-off 8:30pm reminder, which skips days they've already logged; only its copy changes. Each user has exactly one, because the one-off already stands down when a daily reminder is stored. This avoids nagging today's active loggers every day. | Call `ensureDefaultLoggingReminder` on Home focus (W5) |
| D5 | Quiet first days | Off in days 0–2: coach walkthrough, feature tour and What's New, the Ask Atlas CTA, Roast, coach-style, the weekly-recap auto-popup, the bank-name sheet and the shake prompt. **Pro welcome backfill is retired** for accounts under 72h (promo/gift users); a real purchase still celebrates. Still shown: the notification pre-prompt, the update banner and wall, and the promo banner. | Remove a guard; drop the retire call to make Pro welcome a delay instead |
| **D6** | Per-university links (PLAN 0.6 `?src=`) | **Not built.** AppsFlyer OneLink matching with tracking denied is unverified, and D16 removes the prompt. Sources are creator code, referral and organic, plus market. | The user tests one OneLink install first; the design is in Appendix B |
| D7 | Backlog email date | Thu **9 Oct**. 103 of ~197 are in the 1 Oct winback send, and the 7-day cap lifts 8 Oct 10:00 UTC. | Send 7 Oct and accept the skips |
| D8 | Welcome emails | Keep the trigger welcome (`email:welcome`), exempt from the cap and not counted. Delete the drip `email_welcome` and `email_d1_setup`. | Re-add catalog entries |
| D9 | Email opens | The webhook records opened and clicked. Recommendation: **clicks only** (the pixel raises a PECR question), so "opened" in PLAN Phase 3's done-when won't be measured. | Resend setting |
| D10 | The one live Enable Banking user | Grandfathered: can see the list, sync and disconnect; reconnect copy is neutral | Filter the list to manual accounts |
| D11 | Referrer reward from onboarding spends | No | 1 call in W2 |
| D12 | Free-scan cap | 1 | One SQL constant |
| D13 | 68 legacy email/password accounts auto-confirmed at insert | Count as confirmed | Add a provider/5s rule |
| **D14 (needs your call)** | Full notification ask at the sign-up step | **Built as PLAN step 7:** quiet permission first, then one "Allow notifications" button. Risk: "Don't Allow" turns quiet into denied and stops the reminder. Option A: no full ask in the first session. | Delete the primary button in `ReminderStep` |
| **D15** | Pushes in the first 72h | Delete `d0_intro` ("Your AI money team is ready") and `d0_solon` (Solon is frozen). `d1_log` goes out only 08:00–10:59 UTC, so "yesterday" is true and it never stacks with the 8:30pm reminder. | Re-add catalog entries |
| **D16** | Tracking (ATT) prompt | **Removed.** Today it pops over the Welcome screen at splash end. AppsFlyer still starts, without IDFA. There's no paid acquisition, and D6 is deferred. | Restore 1 line in `lib/appsflyer.ts` |
| **D17** | Username gate | Only accounts created before 2026-05-18, which was its documented purpose. Today it shows a non-dismissable full-screen username form to new plan-flow sign-ups: 4 of 7 recent completions have a NULL username. | 1 constant |
| **D18** | First-session deletions | Step 1 asks one question (the budget question is removed). The date step loses the weeks slider and weekly preview. The reveal shows one number, with no breakdown card or secondary button. Welcome is unchanged. | Revert W2 hunks |

---


> **User decisions, 23 Sep (all match the defaults above):** D1 = A ("what's in your bank now, including what's left of your loan"); D14 = ask for full notifications at the sign-up step; D15 = delete `d0_intro` and `d0_solon`; D16 = remove the tracking (ATT) prompt; D17 = username gate only for pre-2026-05-18 accounts; D18 = simplify the onboarding screens. Still open at ship time: D0, D7, D9.

## 3. Order and dependencies

```
W0 (ff-merge main, contracts; whole tree green) ──► W1 W2 W3 W4 W5 W7 W8 (parallel) ──► W11 (integration + gate)
W6, W9, W10 start immediately (independent of W0 except analyticsFeatures.json entries W0 adds)
```
Consumers code against the producer's contract before it lands:
- W2 consumes W1 (`planSpend`, `spendScan`, `computePlan().daily`).
- W5 consumes W1 (`daily`) and W4 (`loadLoggingReminder`).
- W4 and W5 consume W0 (`notificationPermission`, `notificationPrePromptState`).
- W7 consumes W8 (`syncAnalyticsTraits`) and W0 (`logEntryTarget`, `scanAllowance`).

Target schedule:
- W0 by the end of 23 Sep.
- Parallel items by 25 Sep.
- W11 gate and sim checks on 26 Sep.
- The user submits 2.2.7 on 26–27 Sep.

---

## 4. File ownership (complete; each file has exactly one owner; N = new)

| Owner | Files |
|---|---|
| **W0 Contracts** | `lib/analytics.ts`, `lib/analyticsFeatures.json`, `lib/posthog.ts`, `lib/subscription.ts` (one additive export), `components/onboarding/plan/types.ts`, `lib/notificationPermission.ts` N, `lib/notificationPrePromptState.ts` N, `lib/scanAllowance.ts` N, `hooks/useScanAccess.ts` N, `lib/firstDaysGate.ts` N, `hooks/useInFirstDays.ts` N, `lib/logEntryTarget.ts` N, `lib/market.ts` N; tests `__tests__/notificationPermission.test.ts` N, `notificationPrePromptState.test.ts` N, `scanAllowance.test.ts` N, `firstDaysGate.test.ts` N, `logEntryTarget.test.ts` N, `market.test.ts` N |
| **W1 Onboarding data** | `lib/plan/planDraft.ts`, `lib/plan/planMath.ts`, `lib/plan/planPersist.ts`, `lib/plan/planSpend.ts` N, `lib/plan/spendScan.ts` N, `lib/scanTransactions.ts`; tests `planDraft.test.ts`, `planMath.test.ts`, `planPersist.test.ts`, `planSpend.test.ts` N, `spendScan.test.ts` N, `applyScannedTransactions.test.ts` (only if the picker split breaks it) |
| **W2 Onboarding UI** | `components/onboarding/plan/PlanOnboardingFlow.tsx`, `…/screens/SpendTodayScreen.tsx` N, `…/screens/RevealScreen.tsx`, `…/screens/SavePlanScreen.tsx`, `…/screens/PaymentsScreen.tsx`, `…/screens/MoneyTodayScreen.tsx`, `…/screens/DateToReachScreen.tsx`, `…/sheets/SpendReviewSheet.tsx` N, `…/sheets/TypeSpendSheet.tsx` N, `…/sheets/AddUpSheet.tsx`, `…/sheets/HowSheet.tsx`, `constants/i18n/onboardingSpendStrings.ts` N; tests `planSpendScreen.test.tsx` N, `planFlowWiring.test.ts` N, `onboardingSpendI18n.test.ts` N, `planSaveScreen.test.tsx`, `planMoneyTodayScreen.test.tsx`, `planOnboardingControls.test.tsx`, `planKeyboardFooter.test.tsx` |
| **W3 Scanner access** | `app/scan-expenses.tsx`, `components/ExpenseEntry.tsx`, `components/QuickExpenseModal.tsx`, `components/TransactionBottomSheet.tsx`, `constants/i18n/scanAccessStrings.ts` N; tests `scanExpensesAccess.test.tsx` N, `scanAccessI18n.test.ts` N, `quickExpenseModal.test.tsx`, `transactionEntry.test.tsx`, `expenseEntry.test.tsx` |
| **W4 Reminders and permission** | `lib/loggingReminder.ts`, `lib/notificationService.ts`, `lib/subscriptionNotifications.ts`, `app/logging-reminder.tsx`, `app/(auth)/onboarding.tsx`, `components/onboarding/ReminderStep.tsx` N, `context/AuthContext.tsx`, `supabase/migrations/20260923100100_profiles_notification_state.sql` N, `constants/i18n/reminderStrings.ts` N; tests `loggingReminder.test.ts`, `subscriptionNotifications.test.ts`, `authContextTokenRefresh.test.tsx`, `onboardingReminderStep.test.tsx` N, `notificationStateMigration.test.ts` N, `reminderI18n.test.ts` N, and (only if their mocks break) `weeklyPushBody.test.ts`, `ratingPush.test.ts`, `hourlyNotifications.test.ts`, `obligationNotifications.test.ts`, `giveawayHubScreen.test.tsx` |
| **W5 Home and first days** | `app/(tabs)/index.tsx`, `components/AIWhisper.tsx`, `components/pro/ProWelcomeHost.tsx`, `lib/reviewPrompt.ts`, `lib/pmfSurvey.ts`, `lib/dashboardWidgets.ts`, `hooks/usePlanWeek.ts`, `components/plan/PlanWeekCard.tsx`, `components/dashboard/RemindersOffBanner.tsx` N, `constants/i18n/homeActivationStrings.ts` N; tests `reviewPrompt.test.ts`, `reviewPromptRating.test.ts`, `pmfSurvey.test.ts`, `usePlanWeek.test.ts`, `remindersOffBanner.test.tsx` N, `homeActivationI18n.test.ts` N, and (only if they break) `firstWins.test.ts`, `dashboardLayout*.test.ts`, `dashboardPinnedWidgets.test.ts`, `aiWhisperPrompt.test.ts` |
| **W6 Hide Open Banking** | `lib/featureFlags.ts`, `lib/featureGates.ts`, `app.config.js`, `app/truelayer-callback.tsx`, `app/enablebanking-callback.tsx`, `app/enablebanking-connect.tsx`, `app/plaid-callback.tsx`, `app/plaid-connect.tsx`, `app/connected-accounts.tsx`, `constants/faqContent.ts`, `components/CreditCardDashboardCard.tsx`, `constants/i18n/openBankingHideStrings.ts` N; tests `openBankingGate.test.ts` N, `openBankingHideI18n.test.ts` N, `faqScreen.test.tsx` (only if it breaks) |
| **W7 App root and taps** | `app/_layout.tsx`, `lib/notificationTap.ts` N, `lib/usernameGate.ts` N, `app/log-today.tsx` N; tests `notificationTap.test.ts` N, `usernameGate.test.ts` N, `rootLayoutGuards.test.ts` N |
| **W8 Analytics and attribution** | `scripts/posthog/lib.cjs`, `scripts/posthog/setup.mjs`, `scripts/posthog/README.md`, `scripts/posthog/mark-internal.mjs` N, `scripts/metrics/uk_activation_week1.sql` N, `lib/analyticsTraits.ts` N, `lib/appsflyer.ts`, `components/CreatorPromoCard.tsx`, `supabase/migrations/20260923100200_profiles_is_internal.sql` N; tests `posthogSetupLib.test.ts`, `analyticsTraits.test.ts` N, `isInternalMigration.test.ts` N, `creatorPromoCard.test.tsx`, `profilesClientUpsertGuard.test.ts`, `appsflyerEvents.test.ts`, `appsflyerNativeGuard.test.ts` |
| **W9 Server: free scan and Atlas** | `supabase/migrations/20260923100000_free_scan_allowance.sql` N, `supabase/functions/gemini-proxy/index.ts`; tests `geminiProxyGuards.test.ts`, `freeScanAllowanceMigration.test.ts` N (`geminiVisionTimeout.test.ts` must pass unchanged) |
| **W10 Server: lifecycle** | `supabase/migrations/20260923100300_lifecycle_activation_real_expense.sql` N, `…100400_lifecycle_messages_email_class.sql` N, `…100500_no_expense_backlog_cohort.sql` N, `supabase/functions/_shared/email.ts`, `supabase/functions/_shared/emailPolicy.ts` N, `supabase/functions/_shared/lifecycleTouches.ts`, `supabase/functions/lifecycle-push/index.ts`, `supabase/functions/lifecycle-push/README.md`, `supabase/functions/adhoc-email/index.ts`, `supabase/functions/resend-webhook/index.ts`, `supabase/functions/lifecycle-unsubscribe/index.ts`, `scripts/lifecycle/no-expense-backlog.sql` N, `marketing-site/log-today.html` N, `marketing-site/vercel.json`, `marketing-site/_redirects`; tests `lifecyclePush.test.ts`, `emailPolicy.test.ts` N, `lifecycleMigrations.test.ts` N |
| **W11 Integration** | `constants/i18n/autoStrings.ts`, `__tests__/i18nModuleCollisions.test.ts` N, `docs/audits/posthog-deep-audit-2026-09-22/*` (commit as-is), `docs/deploy/uk-activation-2026-09.md` N |

Not changed, on purpose: `app/(tabs)/profile.tsx` and `app/profile/notifications.tsx` (fixed through W4's `getNotificationStatus` mapping), `WelcomeScreen.tsx`, `emailTemplates.ts`, `send-account-email`, the AASA file, `lib/proFeatures.ts`.

---

## 5. Shared interfaces (contracts)

W0 creates §5.1–§5.6. W1 creates §5.7. Each item creates its own §5.8 module. W4, W8 and W7 produce §5.9.

### 5.1 `components/onboarding/plan/types.ts` (W0)
```ts
export type PlanScreen = 'welcome' | 'money' | 'date' | 'spend' | 'payments' | 'budget' | 'reveal' | 'save';
/** Canonical order: analytics `index` and the draft whitelist. payments/budget are optional detours reached from reveal. */
export const PLAN_SCREEN_ORDER: readonly PlanScreen[] =
  ['welcome', 'money', 'date', 'spend', 'reveal', 'payments', 'budget', 'save'];

export type PlanSpendSource = 'scan' | 'typed';
export interface PlanSpend {
  /** mintTxnExternalId() ('local:<uuid>'), minted when the row enters the draft; written as transactions.external_id. */
  id: string;
  /** Trimmed, 1..120 chars, never 'Starting Balance'. Typed rows store the chip's English label, e.g. 'Food & groceries'. */
  merchant: string;
  /** > 0 and <= 10_000_000, plan currency. */
  amount: number;
  /** One of SCAN_CATEGORIES (lib/scanParsing.ts). */
  category: string;
  /** Local YYYY-MM-DD, today or yesterday. */
  dateISO: string;
  source: PlanSpendSource;
}
// PlanDraft — add (all optional so legacy drafts stay readable):
  /** Reviewed or typed expenses from the spend step. Missing = []. Never holds images. */
  spends?: PlanSpend[];
  /** True once the server has consumed (or refused) this draft's onboarding scan; hides the scan button for good. */
  spendScanUsed?: boolean;
  /** Every spend id ever handed to savePlan; lets a retry delete rows the student has since removed. */
  spendIdsSent?: string[];
  /** Set by handleBeforeAuth; the save screen auto-saves when a real session lands, even after a navigator remount. */
  autoSaveOnSignIn?: boolean;
// PlanResult — add (optional only so W0 compiles before W1 sets it):
  /** floor(left / days) to the penny; null unless kind === 'estimate'. */
  daily?: number | null;
```
Update the header comment (l5–6) to: welcome → money (1 of 3) → date (2 of 3) → spend (3 of 3) → reveal → save. Payments and budget are optional detours.

### 5.2 `lib/analytics.ts` and `lib/analyticsFeatures.json` (W0)
```ts
export const ONBOARDING_FLOW_VERSION = 'v6_uk_spend'; // replaces all 6 'v5_deferred_auth' literals (l160-176)
export type SpendScanOutcomeKind =
  'rows' | 'empty' | 'cancelled' | 'unavailable' | 'pro_required' | 'busy' | 'auth' | 'unreadable';
/** posthog.setPersonProperties wrapper; never throws. */
export function setPersonProps(set: Record<string, string | number | boolean | null>, setOnce?: Record<string, string | number | boolean | null>): void;

// Analytics additions (every onboarding_* and signup_* event stamps flow_version: ONBOARDING_FLOW_VERSION)
onboardingRevealViewed(p: { framing: string; has_rent: boolean; has_overdraft: boolean; has_spends?: boolean })
onboardingSpendScanStarted(p: { screenshots: number })                                     // 'onboarding_spend_scan_started'
onboardingSpendScanFinished(p: { outcome: SpendScanOutcomeKind; rows: number; seconds: number }) // 'onboarding_spend_scan_finished'
onboardingSpendTyped()                                                                      // 'onboarding_spend_typed'
onboardingSpendSkipped()                                                                    // 'onboarding_spend_skipped'
onboardingSpendsSaved(p: { count: number; scanned: number; typed: number })                 // 'onboarding_spends_saved'
onboardingReminderStep(p: { action: 'allow' | 'not_now' | 'skipped'; state: NotificationPermissionState }) // 'onboarding_reminder_step'
loggingReminderSet(p: { enabled: boolean; source: 'default' | 'settings'; state: NotificationPermissionState }) // 'logging_reminder_set'
notificationOpened(p: { action: string; kind: string; cold_start: boolean; destination: string }) // 'notification_opened'
remindersOffBannerShown()                                                                   // 'reminders_off_banner_shown'
remindersOffBannerTapped(p: { action: 'settings' | 'hide' })                                // 'reminders_off_banner_tapped'
scanUpsellTapped(p: { surface: 'quick_add' | 'log_sheet' })                                 // 'scan_upsell_tapped'
creatorCodeRedeemed(p: { code: string; status: 'pending' | 'confirmed' })                   // 'creator_code_redeemed'
```
- **Delete** `onboardingNotifPrimer` and its json entry. It has no call sites; `onboarding_reminder_step` replaces it.
- `NotificationPermissionState` is an `import type` from `lib/notificationPermission.ts`.
- In `analyticsFeatures.json`, map each new event to the feature its nearest existing sibling already uses (look them up, don't invent names):
  - `onboarding_*` → the same feature as `onboarding_step_viewed`
  - reminder and notification events → the same as `lifecycle_push_tapped`
  - `scan_upsell_tapped` → the paywall feature
  - `creator_code_redeemed` → the referral feature
- Add the screen route `"/log-today"`, mapped like `"/scan-expenses"`.

### 5.3 `lib/posthog.ts` (W0)
Add `setPersonProperties: () => {}` to `createNoopClient` (l33–52).

### 5.4 `lib/notificationPermission.ts` (W0)
Must not import `lib/notificationService.ts` (that would create a cycle).
```ts
export type NotificationPermissionState = 'none' | 'quiet' | 'full' | 'denied';
export const NOTIFICATION_PERMISSION_STATES = ['none', 'quiet', 'full', 'denied'] as const;
/** Pure. full if granted===true || status==='granted'; else quiet if ios?.status is 3 or 4 (compare numbers, do not import the enum);
 *  else denied if status==='denied'; else none. undefined/null → none. */
export function permissionStateOf(p: { status?: string; granted?: boolean; ios?: { status?: number | null } | null } | null | undefined): NotificationPermissionState;
export function canDeliver(s: NotificationPermissionState): boolean; // full || quiet
/** getPermissionsAsync → permissionStateOf; 'none' on web, unsupported or any error. Never throws. */
export function getNotificationPermissionState(): Promise<NotificationPermissionState>;
/** iOS only, and only when the state is 'none': requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true,
 *  allowProvisional: true } }), which shows no pop-up. Other platforms and states: returns the current state, never prompts. Never throws. */
export function requestQuietPermission(): Promise<NotificationPermissionState>;
/** When the state is 'none' or 'quiet': requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } })
 *  (Android: requestPermissionsAsync()). Returns the mapped state. Never throws. */
export function requestFullPermission(): Promise<NotificationPermissionState>;
/** Best-effort write of profiles.notification_state and notification_state_at, plus logging_reminder_minutes when opts has it.
 *  No-op when the session is missing, anonymous or a different user (checks supabase.auth.getSession()).
 *  Skips when AsyncStorage `notif-state:v1:<userId>` already holds the same values. Uses .update({...}).eq('id', userId).
 *  On success writes the cache and calls setPersonProps({ notification_state }). Swallows errors (including column
 *  missing before migration 100100) without writing the cache. Never throws. */
export function syncNotificationStateToProfile(userId: string, opts?: { reminderMinutes?: number | null }): Promise<void>;
```

### 5.5 `lib/notificationPrePromptState.ts` (W0)
Copy `app/(tabs)/index.tsx:300-352` exactly, including the legacy `notif_preprompt_seen = '1'` → `{count:1,last:0}` migration.
```ts
export const PREPROMPT_STATE_KEY = 'notif_preprompt_state';
export const PREPROMPT_LEGACY_KEY = 'notif_preprompt_seen';
export const PREPROMPT_MAX_COUNT = 3;
export const PREPROMPT_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
export interface PrepromptState { count: number; last: number }
export function getPrepromptState(): Promise<PrepromptState>;
export function recordPrepromptShown(now?: number): Promise<void>;
export function isPrepromptDue(s: PrepromptState, now?: number): boolean; // count < MAX && (last === 0 || now - last >= SNOOZE)
```

### 5.6 Free scan, first days, log target, market, cached Pro (W0)
```ts
// lib/scanAllowance.ts — cache key `scan-allowance:v1:<userId>`; every AsyncStorage call in try/catch
export interface ScanAllowance { remaining: number; cap: number; fetchedAt: string }
export function scanAllowanceKey(userId: string): string;
export function readCachedScanAllowance(userId: string): Promise<ScanAllowance | null>;
/** supabase.rpc('get_free_scan_allowance') → first row { used_count, cap_count, remaining }; writes the cache.
 *  On any error (including the RPC missing before migration 100000) returns readCachedScanAllowance. Never throws. */
export function refreshScanAllowance(userId: string): Promise<ScanAllowance | null>;

// hooks/useScanAccess.ts
export interface ScanAccess { loading: boolean; isPro: boolean; freeLeft: number | null; canScan: boolean; refresh: () => Promise<void> }
/** userId = useAuth().user?.id; an anonymous user or no user gives { loading:false, isPro:false, freeLeft:null, canScan:false }.
 *  isPro = useProStatus().viewerIsPro; loading = proStatusLoading || (!isPro && allowance not yet settled).
 *  Settles on a cache hit, then refreshes. canScan = isPro || (freeLeft ?? 0) > 0. Effects keyed on userId only; `alive` guard. */
export function useScanAccess(): ScanAccess;

// lib/firstDaysGate.ts — AsyncStorage only, no posthog or native imports (jest-safe like lib/activationFlag.ts)
export const FIRST_DAYS_MS = 72 * 60 * 60 * 1000;
export const ACTIVE_DAYS_KEY = '@stashai:active_days_v1';
export const MIN_ACTIVE_DAYS_FOR_ASKS = 5;
export function isInFirstDays(createdAt: string | null | undefined, now?: number): boolean;
export function localDayKey(d?: Date): string;
export function recordActiveDay(now?: Date): Promise<void>;        // distinct days, keep newest 30, never throws
export function getActiveDayCount(): Promise<number>;              // 0 on error
export function hasEnoughActiveDays(min?: number): Promise<boolean>; // false on error (fail closed)

// hooks/useInFirstDays.ts — state from isInFirstDays(user?.created_at); recomputed when user?.created_at changes
// and on AppState 'active'. No timers.
export function useInFirstDays(): boolean;

// lib/market.ts — pure
export type Market = 'uk' | 'other' | 'unknown';
export const UK_TIMEZONES: readonly string[]; // the 5 in §1
export function isUkTimezone(tz: string | null | undefined): boolean;
export function marketFor(i: { timezone?: string | null; regionCode?: string | null; currencyCode?: string | null }): Market;

// lib/subscription.ts — additive, reuses getUserProCacheKey and the same '1' | {expiresAt} semantics as l388-393
export async function readLastKnownPro(userId: string): Promise<boolean>; // false on any error

// lib/logEntryTarget.ts
export type LogEntryTarget = 'scanner' | 'quick_add';
export function decideLogTarget(i: { isPro: boolean; freeLeft: number | null }): LogEntryTarget; // pure
/** No user → quick_add. readLastKnownPro → scanner. Cached allowance remaining > 0 → scanner (the scanner re-checks via ?from=log).
 *  Otherwise isProUser() raced against opts.proTimeoutMs (default 2500): true → scanner. Any failure or timeout → quick_add. Never throws. */
export function resolveLogTarget(userId: string | null | undefined, opts?: { proTimeoutMs?: number }): Promise<LogEntryTarget>;
```

### 5.7 Onboarding data (W1 creates; W2 consumes)
```ts
// lib/plan/planSpend.ts — pure; imports only scanParsing, txnIdempotency, planMath, plannedCashflows(planDate) and the planBudgetBuilder type
export const MAX_PLAN_SPENDS = 60;
/** id starts 'local:' (<= 80 chars); merchant trimmed 1..120 and not /^starting balance$/i; amount finite, > 0, <= 10_000_000;
 *  category in SCAN_CATEGORIES and not 'Initial Setup'; planDate(dateISO) and dateISO <= today when today is given; source 'scan'|'typed'. */
export function isValidPlanSpend(value: unknown, today?: string): value is PlanSpend;
/** direction === 'expense' && dateISO between addDaysIso(today, -1) and today, inclusive. */
export function spendRowsForReview(rows: readonly ScannedTransaction[], today: string): ScannedTransaction[];
export function defaultIncluded(row: ScannedTransaction): boolean; // !row.duplicate
/** Rows whose id is in includedIds → PlanSpend: id via mintTxnExternalId(), merchant trimmed and clamped to 120,
 *  category outside SCAN_CATEGORIES → 'Other'; invalid rows dropped; capped at MAX_PLAN_SPENDS. */
export function scannedToSpends(rows: readonly ScannedTransaction[], includedIds: ReadonlySet<string>, today: string): PlanSpend[];
/** merchant = label (English STARTER_CATEGORIES label), dateISO = today, source 'typed'. */
export function typedSpend(i: { amount: number; category: StarterCategory; label: string; today: string }): PlanSpend;
export function spendsTotal(spends: readonly PlanSpend[]): number; // minor-unit sum / 100
/** Sums rows dated today or yesterday; label 'today' when every counted row is today, else 'since_yesterday'; null when the total is 0. */
export function spendSummary(spends: readonly PlanSpend[], today: string): { total: number; label: 'today' | 'since_yesterday' } | null;
/** 'replace_scanned' first drops existing source === 'scan'; result capped at MAX_PLAN_SPENDS. */
export function mergeSpends(existing: readonly PlanSpend[], incoming: readonly PlanSpend[], mode: 'replace_scanned' | 'append'): PlanSpend[];

// lib/plan/spendScan.ts — never opens a paywall and never keeps images
/** ensureScanSession() (statementScan.ts:65); false if it throws. W2 calls this BEFORE the picker. */
export function prepareSpendScan(): Promise<boolean>;
export type PickSpendResult =
  | { kind: 'picked'; images: PickedScreenshot[] } | { kind: 'cancelled' } | { kind: 'unavailable' } | { kind: 'error'; code: 'unreadable' };
export function pickSpendScreenshots(): Promise<PickSpendResult>;
export type SpendScanResult =
  | { kind: 'rows'; rows: ScannedTransaction[] }            // = spendRowsForReview(all rows, today), non-empty
  | { kind: 'empty'; consumed: boolean }                     // consumed = the server returned >= 1 row of any kind
  | { kind: 'error'; code: 'pro_required' | 'busy' | 'auth' | 'unreadable' };
/** getSession() uid → scanTransactionScreenshots(uid, images, currencyCode). Afterwards, success or failure, best-effort
 *  FileSystem.deleteAsync(uri, { idempotent: true }) for each image whose uri starts with FileSystem.cacheDirectory. */
export function scanSpendScreenshots(images: PickedScreenshot[], currencyCode: string, today: string): Promise<SpendScanResult>;
/** 'PRO_REQUIRED'→pro_required; 'RATE_LIMIT' | 'SERVICE_UNAVAILABLE' | message contains '429' → busy;
 *  'AUTH_ERROR' or StatementScanError('auth') → auth; else unreadable. */
export function mapScanError(err: unknown): 'pro_required' | 'busy' | 'auth' | 'unreadable';

// lib/scanTransactions.ts — additive
export type PickScreenshotsStatus =
  | { status: 'picked'; images: PickedScreenshot[] } | { status: 'cancelled' } | { status: 'unavailable' };
/** No requestMediaLibraryPermissionsAsync call: the system photo picker needs no library permission on iOS 11+ or the
 *  Android photo picker. Missing native module → 'unavailable'. Still throws on read or size errors. */
export function pickTransactionScreenshotsWithStatus(): Promise<PickScreenshotsStatus>;
// pickTransactionScreenshots() keeps its signature and delegates (picked → images, else []).

// planMath.computePlan: the estimate branch sets daily = Math.floor(leftMinor / days) / 100; other branches set daily: null.
// planPersist.savePlan: signature and Promise<boolean> return UNCHANGED.
```

### 5.8 i18n modules (each owner creates its own; W11 registers them)
```ts
// constants/i18n/<name>Strings.ts
import type { LanguageCode } from './languages';
export const <NAME>_UI_STRINGS = [ /* exact English sources */ ] as const;
export const <NAME>_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = { ar, de, es, fr, it, nl, tr };
```
| Module | Owner | Prefix |
|---|---|---|
| `onboardingSpendStrings.ts` | W2 | `ONBOARDING_SPEND_` |
| `scanAccessStrings.ts` | W3 | `SCAN_ACCESS_` |
| `reminderStrings.ts` | W4 | `REMINDER_` |
| `homeActivationStrings.ts` | W5 | `HOME_ACTIVATION_` |
| `openBankingHideStrings.ts` | W6 | `OPEN_BANKING_HIDE_` |

Each owner adds a test modelled on `__tests__/creatorPromoI18n.test.ts`: every UI string has a non-empty translation in all 7 languages, with `{placeholders}` kept verbatim. Brand names (Stash, Pro, App Store, Monzo, Starling, Revolut, Santander) are never translated.

### 5.9 Contracts produced by W4, W8 and W7
```ts
// lib/loggingReminder.ts (W4)
export interface LoggingReminder { enabled: boolean; hour: number; minute: number; source?: 'default' | 'settings' }
export const REMINDER_CONTENT_VERSION = 2;
export const DEFAULT_REMINDER = { hour: 20, minute: 30 } as const;
export function loadLoggingReminder(userId: string): Promise<LoggingReminder | null>;
export function saveLoggingReminder(userId: string, value: LoggingReminder, opts?: { prompt?: boolean }): Promise<void>;
export function restoreLoggingReminder(userId: string): Promise<void>;
/** Never throws; returns the resulting permission state. */
export function ensureDefaultLoggingReminder(userId: string, opts: { askQuiet: boolean }): Promise<NotificationPermissionState>;
// lib/notificationService.ts (W4): getNotificationStatus() now returns 'granted' for quiet (deliverable) permission;
// scheduleDailyCheckInReminder and cancelDailyCheckInReminder keep their signatures.

// lib/analyticsTraits.ts (W8)
/** Once per launch per real user (the caller guarantees it). Never throws. */
export function syncAnalyticsTraits(userId: string): Promise<void>;

// app/_layout.tsx (W7): the log-entry navigation pushes '/scan-expenses?from=log'. W3's scanner honours `from=log`.
```

---

## 6. Work items

### W0: Base and shared contracts (serial; everything else waits for it)
0. In the worktree: `git merge --ff-only main`. If it is not a fast-forward, stop and report. Put `BASE=<sha>` in the W0 commit message.
1. Implement §5.1–§5.6 exactly.
2. `lib/analytics.ts`: use `ONBOARDING_FLOW_VERSION` in `onboardingStepViewed`, `onboardingRevealViewed`, `signupPromptViewed`, `signupMethodSelected` and `onboardingLoginExit`. Delete `onboardingNotifPrimer`.
3. `syncNotificationStateToProfile`:
   - Cache payload is `{ state, reminderMinutes? }`. When `opts.reminderMinutes` is `undefined`, compare the state only and keep the cached minutes.
   - Update payload: `{ notification_state, notification_state_at: new Date().toISOString(), ...(opts?.reminderMinutes !== undefined ? { logging_reminder_minutes: opts.reminderMinutes } : {}) }`.

**Edge cases:**
- `permissionStateOf(undefined)` returns `'none'`.
- The mocks `{status:'granted'}` and `{granted:true}` return `'full'`.
- `{granted:false,status:'undetermined',ios:{status:3}}` returns `'quiet'`.
- `isInFirstDays('garbage')` returns false.
- Two `recordActiveDay` calls on the same day count as 1.
- `resolveLogTarget` when `isProUser` never resolves returns `'quick_add'` after the timeout.
- `marketFor({timezone:null, regionCode:null, currencyCode:'GBP'})` returns `'unknown'`.

**Tests (all new):**
- notificationPermission: mapping table; `requestQuietPermission` is a no-op on Android and when the state isn't `'none'`; the sync skips anonymous users, skips unchanged values and swallows update errors.
- prePromptState: legacy migration, snooze, max count.
- scanAllowance: RPC row mapping, cache fallback on error.
- firstDaysGate: the 72h boundary, dedupe, cap of 30, fail-closed.
- logEntryTarget: decide table; resolve with cached Pro, cached allowance, live Pro, timeout and no user.
- market: the table (W8's SQL must match it).

**Acceptance:**
- `npx tsc --noEmit`, `npm run lint` and `npx jest` are green on the whole tree.
- `analyticsFeatures.test.ts` and `analyticsPrivacy.test.ts` pass.
- `grep -c "v5_deferred_auth" lib/analytics.ts` is 0.

---

### W1: Onboarding data layer (Phase 1 persistence and maths)
1. **`lib/plan/planDraft.ts`**
   - l81: whitelist is `PLAN_SCREEN_ORDER.includes(parsed.screen)`.
   - After the payments check (l88–90):
     - `parsed.spends = Array.isArray(parsed.spends) ? parsed.spends.filter(s => isValidPlanSpend(s)).slice(0, MAX_PLAN_SPENDS) : []`
     - `parsed.spendScanUsed = parsed.spendScanUsed === true`
     - `parsed.spendIdsSent = Array.isArray(parsed.spendIdsSent) ? parsed.spendIdsSent.filter(x => typeof x === 'string' && x.startsWith('local:')).slice(0, 200) : []`
     - `parsed.autoSaveOnSignIn = parsed.autoSaveOnSignIn === true`
   - None of these ever null the draft.
   - `emptyDraft` (l35–63): `buildBudget: false`, `spends: []`, `spendScanUsed: false`.
2. **`lib/plan/planMath.ts#computePlan`** (l82–154): add `daily` as in §5.7. Days keep their current definition (`max(1, daysBetweenIso(today, endDate))`), so the reveal and the Home plan card agree.
3. **`lib/plan/planSpend.ts` and `lib/plan/spendScan.ts`**: new, as §5.7.
4. **`lib/scanTransactions.ts`** (l58–90): split out `pickTransactionScreenshotsWithStatus` as §5.7, with no library-permission request. The legacy function delegates. This also removes the Photos prompt from `/scan-expenses` (intended). Nothing else in the file changes.
5. **`lib/plan/planPersist.ts#savePlan`** (on BASE, which already imports `currencyCodeField` and `rememberWalletCurrency`):
   - After validation: `const spends = (draft.spends ?? []).filter(s => isValidPlanSpend(s, today)).slice(0, MAX_PLAN_SPENDS);`. Invalid rows are dropped with a `console.warn`, never thrown.
   - **Starting Balance block:**
     - `const startingAmount = Math.round((balance + spendsTotal(spends)) * 100) / 100;`
     - `startingRow.amount = startingAmount`
     - `type: startingAmount < 0 ? 'expense' : 'income'`
     - When spends exist, `created_at: new Date(`${earliestSpendDate}T00:00:00`).toISOString()`, so the row sorts before the spends in Activity.
     - The insert condition becomes `startingAmount !== 0`. The retry update path uses the same `startingRow`.
   - **New block after Starting Balance, before `planned_cashflows`:**
     ```ts
     const currentIds = new Set(spends.map(s => s.id));
     const stale = (draft.spendIdsSent ?? []).filter(id => !currentIds.has(id));
     if (stale.length) {
       const { error } = await supabase.from('transactions').delete().eq('user_id', userId).in('external_id', stale);
       if (error) throw error;
     }
     if (spends.length) {
       const { data: have, error: readErr } = await supabase.from('transactions')
         .select('external_id').eq('user_id', userId).in('external_id', spends.map(s => s.id));
       if (readErr) throw readErr;
       const present = new Set((have ?? []).map(r => r.external_id));
       const rows = spends.filter(s => !present.has(s.id)).map(s => ({
         user_id: userId, amount: -s.amount, type: 'expense', merchant: s.merchant, category: s.category,
         created_at: new Date(`${s.dateISO}T12:00:00`).toISOString(),
         source: s.source === 'scan' ? STATEMENT_SCAN_SOURCE : 'manual', external_id: s.id, is_verified: true,
         ...currencyCodeField(draft.currencyCode) }));
       if (rows.length) {
         const { error } = await supabase.from('transactions').insert(rows);
         if (error) {
           if (!isDuplicateTxnInsertError(error, { sentExternalId: true })) throw error;
           for (const row of rows) {
             const { error: e } = await supabase.from('transactions').insert(row);
             if (e && !isDuplicateTxnInsertError(e, { sentExternalId: true })) throw e;
           }
         }
       }
     }
     ```
   - The final profile update and `rememberWalletCurrency` are unchanged (`manual_wallet_balance: balance`; completion stays last).
   - Never upsert with `onConflict` (the index is partial, so it fails with 42P10).
   - Never call `applyScannedTransactions` (it would take the spends off the wallet a second time and run side effects).

**Edge cases:**
- Retry with everything present inserts nothing.
- Balance 0 with £12 of spends: a +£12 Starting Balance row, and the ledger nets to 0.
- A spend removed after a failed first save is deleted on retry through `spendIdsSent`.
- The delete touches only ids this draft minted, and runs only after the completed-account guard.
- Live triggers: the insert trigger moves `current_account_balance`, then the seed trigger on completion resets it to `manual_wallet_balance`. Balance > 0 ends consistent.

**Tests:**
- planDraft: resume on `'spend'`; a legacy draft without spends reads as `[]`; malformed spends are dropped while the draft is kept; `buildBudget` defaults to false; the new flags parse.
- planMath: 100 over 3 days gives 33.33; shortfall and missing give null.
- planPersist: extend the chain mock with `.in()`, array `insert` and `delete`. Cover:
  - spends inserted once with exact fields including `currency_code`
  - a retry inserts 0
  - batch 23505 falls back to per-row inserts
  - `startingAmount` = balance + spends, with a backdated `created_at`
  - a stale id is deleted
  - an invalid spend is dropped and the save still succeeds
  - the profile update is the last call, with `manual_wallet_balance === balance`
- planSpend: every function, including the labels, the 60-row cap and rejection of `'Starting Balance'`.
- spendScan: mocks for the session, picker, scan and FileSystem. Checks the outcome mapping, income filtered out, `consumed` on an income-only result, and cache files deleted.

**Acceptance:** owned suites pass. `grep -n "applyScannedTransactions\|onConflict: 'user_id,external_id'" lib/plan/planPersist.ts` is empty.

---

### W2: Onboarding UI (Phase 1 flow, Phase 0.5 tracking)
Read `docs/design/PRINCIPLES.md` first. The new order is welcome → money → date → **spend** → reveal → save; payments and budget are detours from reveal.

**`PlanOnboardingFlow.tsx`**
- **l96:** `SheetName` adds `'spendscan' | 'typespend'`.
- **Hydrate (l130):**
  ```ts
  const currency = isUkTimezone(getDeviceTimezone()) ? { code: 'GBP', symbol: '£' } : detectDefaultCurrency();
  ```
  This makes UK-based international students default to £; the currency chip still changes it.
- **Step tracking (0.5):**
  - Delete the analytics call in `goTo` (l183–185).
  - Add:
    ```ts
    const tracked = useRef<PlanScreen | null>(null);
    const revealInfo = useRef({ framing: 'missing', has_rent: false, has_overdraft: false, has_spends: false });
    useEffect(() => {
      const s = draft?.screen; if (!s || tracked.current === s) return; tracked.current = s;
      try {
        Analytics.onboardingStepViewed({ step: s, index: PLAN_SCREEN_ORDER.indexOf(s), pre_auth: s !== 'save' });
        if (s === 'reveal') Analytics.onboardingRevealViewed(revealInfo.current);
        if (s === 'save') Analytics.signupPromptViewed();
      } catch { /* best-effort */ }
    }, [draft?.screen]);
    ```
  - Update `revealInfo.current` on every render from `result`, `balance` and `draft.spends`.
- **Keep the order the source guards slice on:** `const handleLogIn` before `const handleBeforeAuth`, and the literal `const runSave = useCallback`.
- **Welcome `onStart` (l477):** `patch({ goal, screen: 'money' })`. Drop the `aside` budgetText seeding.
- **Money (l483–501):**
  - Remove the budget props.
  - `onContinue`: `if (balance !== null) { patch({ ...(budget === null ? { budgetText: undefined } : {}) }); goTo('date'); } else setContinueRefused(true);`
- **Date (l504–529):** new props (see DateToReachScreen below).
  - `onPickDate` → `setSheet('date')`.
  - `onNotSure` → `setSheet(null); patch({ dateMode: 'target', endDate: targetEndDate(today), screen: 'spend' })`.
  - `onContinue` → `daysBetweenIso(todayIso(), draft.endDate) > 0 ? goTo('spend') : setSheet('date')`.
  - `untilLabel` target branch drops " · a target you chose": `tf('For the next {period}', …)`.
- **New `spend` block after date.** `onBack` → `goTo('date')`. Continue and Nothing yet:
  ```ts
  const leaveSpend = (extra: Partial<PlanDraft>) => { setSheet(null); patch({ ...extra, paymentsMode: draft.paymentsMode ?? 'later', screen: 'reveal' }); };
  ```
  - `onContinue` → `leaveSpend({})`
  - `onNothingYet` → `Analytics.onboardingSpendSkipped(); leaveSpend({ spends: [] })`
  - `onRemoveSpend(id)` → `patch({ spends: (draft.spends ?? []).filter(s => s.id !== id) })`
  - `onTypeInstead` → `setSheet('typespend')`
- **Spend scan state is local only:** `spendPhase: 'scanning' | 'review'`, `spendRows`, `spendIncluded: Set<string>`, `spendMessage`, `spendBusy`, plus a mounted ref.

  **`runSpendScan`:**
  1. Return if busy. `await writePlanDraft(draft).catch(() => {})`.
  2. `if (!(await prepareSpendScan()))` → message auth, track finished `auth`, return. This runs **before** the picker.
  3. `pickSpendScreenshots()`:
     - cancelled → track and return
     - unavailable → message unavailable
     - error → message unreadable
  4. `onboardingSpendScanStarted({ screenshots })`, `setSheet('spendscan')` with phase scanning, note the start time.
  5. `scanSpendScreenshots(images, draft.currencyCode, today)`. Ignore the result if unmounted.
     - `rows` → `patch({ spendScanUsed: true })`; `spendRows = res.rows`; `spendIncluded = ids where defaultIncluded`; phase review.
     - `empty` → close the sheet; message empty; if `consumed`, `patch({ spendScanUsed: true })`.
     - `error` → close the sheet; message by code; if `pro_required`, `patch({ spendScanUsed: true })`. busy, auth and unreadable leave the button (the server did not consume, or refunded).
     - Always fire `onboardingSpendScanFinished({ outcome, rows, seconds })`.
  6. Review primary → `patch({ spends: mergeSpends(draft.spends ?? [], scannedToSpends(spendRows, spendIncluded, today), 'replace_scanned') })` and close the sheet. The user stays on spend.
- **Typed spend:** `patch({ spends: mergeSpends(draft.spends ?? [], [typedSpend({ amount, category, label, today })], 'append') })`, then `Analytics.onboardingSpendTyped()` and close the sheet.
- **Payments (l534–570):**
  - `onBack` → `setSheet(null); patch({ paymentsMode: draft.paymentsMode ?? 'later', screen: 'reveal' })`.
  - `onRemovePayment` → `paymentsMode: payments.length ? 'added' : 'later'`.
  - The show, none and later handlers stay (buildBudget is false, so they go to reveal).
- **Budget (l574–579):** `onBack` → `goTo('reveal')`. Budget is reachable only from legacy drafts and reveal's existing "Adjust my budget".
- **Reveal (l581–599):**
  - `onBack` → `goTo(draft.categoryBudget ? 'budget' : 'spend')`.
  - `onSave` → `if (draft.paymentsMode === null) patch({ paymentsMode: 'later' });` then the existing `goTo(…)`.
  - New props `spentLabel`, `untilShort`:
    ```ts
    const spent = spendSummary(draft.spends ?? [], today);
    const spentLabel = spent ? tf(spent.label === 'today' ? 'You spent {amount} today' : 'You spent {amount} since yesterday',
        { '{amount}': formatMoney(spent.total, draft.currencySymbol) }) : null;
    const untilShort = tf('until {date}', { '{date}': endShort });
    ```
- **Save:** `dailyLabel={result.kind === 'shortfall' ? formatMoney(result.shortBy, sym) : formatMoney(result.daily ?? null, sym)}` replaces `weeklyLabel`.
- **`handleBeforeAuth` (l409–421):** the write becomes `writePlanDraft({ ...draft, screen: 'save', autoSaveOnSignIn: true })`, and also `patch({ autoSaveOnSignIn: true })`.
- **Auto-save effect (l399–407):** the condition becomes `if (!draft.signupAwaitingConfirm && !draft.autoSaveOnSignIn && !pendingAutoSave.current) return;`.
- **`runSave` (l347–379):** before `savePlan`:
  ```ts
  const sent = Array.from(new Set([...(draft.spendIdsSent ?? []), ...(draft.spends ?? []).map(s => s.id)]));
  const toSave = { ...draft, spendIdsSent: sent }; patch({ spendIdsSent: sent });
  ```
  Then `await savePlan(userId, toSave, …)`. After success, if there are spends:
  - `Analytics.onboardingSpendsSaved({ count, scanned, typed })`
  - `void markActivatedOnce('transaction_logged')`
  - `void bumpLoggingStreak(userId).catch(() => {})`

  No `claimReferrerRewardOnce` (D11).
- **Statement-scan pre-auth paywall (l293–296):** inside `runScan`, `const anon = !session?.user || session.user.is_anonymous === true;`, and add `session` to the deps. Do not reference `isAnonymous`: it's declared at l384, and using it in the deps array hits a TDZ error. If anon, `setScanBusyMessage(t("You've used your free statement check. Add what you pay below."))`; otherwise keep `openGlobalPaywall`.
- **HowSheet:** pass `daysLabel={tf('{days} days', {'{days}': String(result.days)})}` and `dailyLabel`.

**`screens/SpendTodayScreen.tsx` (new)**
```ts
export interface SpendTodayScreenProps {
  currencySymbol: string; languageCode: string; today: string; spends: PlanSpend[];
  scanAvailable: boolean /* !draft.spendScanUsed */; busy: boolean; message: string | null;
  onScan(): void; onTypeInstead(): void; onRemoveSpend(id: string): void; onNothingYet(): void; onContinue(): void; onBack(): void;
}
```
- `StepHeader step={3}`. H1 "What did you spend today?"
- **No spends, scan available:**
  - Body "Screenshot your banking app: Monzo, Starling, Revolut, Santander or any bank. Up to 6."
  - Privacy label "Stash reads the payments, then deletes the screenshots. We keep only the amount, merchant and date." plus a quiet "Privacy" link (`Linking.openURL(LEGAL_URLS.privacy)`).
  - Primary "Choose screenshots" (disabled while busy). Quiet links "Type it instead" and "Nothing yet".
- **No spends, scan used or unavailable:** body "Type what you spent today or yesterday." Primary "Type it instead". Quiet "Nothing yet".
- **With spends:**
  - A list: merchant, "Today"/"Yesterday", amount, and a remove icon (a11y `tf('Remove {merchant}', …)`).
  - "Total {amount}".
  - Primary "See my daily number". Quiet "Add one by hand".
- `message` shows under the body in label-danger style.
- ScrollView uses `flexGrow`; footer via `PlanFooter`.

**`sheets/SpendReviewSheet.tsx` (new; `ScanSheet` structure in a `PlanSheet`)**
- **Scanning phase:** spinner plus staged text: "Reading your screenshots…" from 0s, "Finding each payment…" from 8s, "Almost there. Long lists can take up to a minute." from 25s. `onClose` is a no-op while scanning. There is **no cancel link**, because cancelling would still use the scan.
- **Review phase:** a row per expense with a checkbox, merchant, "Today"/"Yesterday" and amount. Duplicates say "Looks like a repeat". Primary `tf(count === 1 ? 'Add this one' : 'Add these {count}')`, disabled at 0. Quiet "None of these" closes the sheet.

**`sheets/TypeSpendSheet.tsx` (new)**
- Four chips from `STARTER_CATEGORIES`, showing the translated label; Food selected by default.
- Amount parsed with `parseMoneyInput` (`MoneyTodayScreen` rules).
- Primary "Add spending", enabled only when 0 < amount ≤ 10,000,000.

**Existing screens**
- **`MoneyTodayScreen`:**
  - Delete the budget block (l176–213) and its props.
  - Body "How much is in your bank right now? Include what's left of your loan."
  - Label and a11y "Money you have now".
  - `PlanButton off={balance === null}`.
- **`AddUpSheet`:** row 1 "Current account" → "Bank accounts". Nothing else changes.
- **`DateToReachScreen`:**
  - Delete the weekly preview, the slider and the closing "For now…" line (l106–131, l146–148) and their props (`currencySymbol`, `balance`, `days`, `onChangeWeeks`).
  - New props `picked: boolean` (`dateMode === 'date'`) and `onPickDate`.
  - H1 "When does your next student loan land?" Body "Your money needs to last until then."
  - Panel kicker "Next loan lands"; big text = `picked ? '{endShort} {yyyy}' : t('Pick the date')`; sub text only when picked.
  - Grey "I'm not sure" with the trailing "Plan for the next 4 weeks" calls `onNotSure`.
  - Footer primary: `picked ? 'Continue' : 'Pick the date'`.
- **`RevealScreen` estimate branch (l170–255):**
  - H1 "Here's your number."
  - `spentLabel` line (`translate={false}`) when set.
  - Hero: `MoneyCountUp value={result.daily}` with unit "a day" (replaces "/ week"), then `untilShort`, `supportLine`, Timeline.
  - **Delete:** the BEFORE RENT pill, the secondary "Add upcoming payments" button, the breakdown card and the "Based on what you entered…" line.
  - Keep "For food, everyday spending…", the categoryBudget block and "How this is worked out".
  - Add a quiet text link `t(result.beforeBills ? 'Add rent or bills' : 'Change rent or bills')` → `onGoPayments`.
  - Shortfall and missing branches are unchanged.
- **`SavePlanScreen` (l270–272):** prop `weeklyLabel` → `dailyLabel`; unit `tf('a day until {date}', …)`; shortfall branch unchanged. Fire `Analytics.signupMethodSelected({ method })` just before `onBeforeAuth` in the social handler (~l187) and email handler (~l210).
- **`PaymentsScreen`:** remove `step={3}` from its StepHeader. The primary label becomes "Show my daily number" (the buildBudget label stays for legacy drafts).
- **`HowSheet`:** add a row "÷ {days}" → "{daily} a day" after the last row.

**Error strings** (in `onboardingSpendStrings.ts`, together with all new and changed onboarding copy):
- pro_required: "Your free scan has been used. Type it instead."
- empty: "We couldn't find spending from today or yesterday in those screenshots. Type it instead."
- busy: "Scanning is busy. Try again in a minute, or type it instead."
- auth and unreadable: "We couldn't read those screenshots. Try again, or type it instead."
- unavailable: "Scanning isn't available on this phone. Type it instead."

**Tests:**
- `planSpendScreen.test.tsx` (new): the three SpendTodayScreen states and their handlers; TypeSpendSheet enables only on a valid amount; no "Done" label; `KeyboardAvoidingView` behaviour defined.
- `planFlowWiring.test.ts` (new source guards):
  - `goTo` has no `Analytics` call, and an effect is keyed on `draft?.screen`
  - `handleBeforeAuth` writes `autoSaveOnSignIn: true`
  - `prepareSpendScan` is called before `pickSpendScreenshots`
  - the `pro_required` branch of `runScan` checks anonymity
  - `runSave` passes `spendIdsSent`
- Update `planOnboardingControls.test.tsx`: replace the slider case (l33–47) with "Pick the date opens the sheet" and "I'm not sure advances".
- Update `planMoneyTodayScreen`, `planSaveScreen` (unit text; the runSave guard must still pass) and `planKeyboardFooter` where they assert changed text.
- `__tests__/authRoute.test.ts` must pass unchanged.

**Acceptance:**
- On a **spare** sim with a fresh install, the flow runs welcome → money → date → spend → reveal → save.
- "Nothing yet" gives a reveal with no spent line.
- Typing £4.50 Food shows "You spent £4.50 today" and "£X a day until …".
- Killing the app on spend resumes on spend with the answers intact.
- After Apple sign-in the plan saves with no extra tap.
- `onboarding_step_viewed` fires once per screen change, with `flow_version: 'v6_uk_spend'`.

---

### W3: Scanner access and the Pro upsell (Decision 1, Phase 2 upsell)
1. **`app/scan-expenses.tsx`:**
   - `const access = useScanAccess(); const { from } = useLocalSearchParams<{ from?: string }>();`
   - `access.loading` → spinner.
   - `from === 'log' && !access.canScan` → effect: `router.replace('/(tabs)')` then `requestQuickExpenseOpen()` (the reminder never lands on a lock card).
   - Otherwise `<ProGate featureKey="scanReceipts" isPro={access.canScan}>`, replacing l349. Passing `isPro` disables ProGate's own spinner, which is why the page renders its own.
   - On the pick step, when `!access.isPro && (access.freeLeft ?? 0) > 0`: "1 free scan left", or `tf('{count} free scans left')` above 1.
   - After any scan attempt for a non-Pro user: `void access.refresh()` (the server may have refunded).
   - In the catch (l165–169), `'PRO_REQUIRED'` for a non-Pro user → `await access.refresh()`, back to pick, `openPaywall('scanReceipts')` (an explicit attempt, so the paywall is intended). A Pro user keeps today's alert.
2. **`components/ExpenseEntry.tsx`:** new prop `scanLocked?: boolean`. When true:
   - Do **not** render the scan row (both cards).
   - Render one quiet text link directly below the Save button: "Tired of typing? Screenshot it with Pro", calling `onScanBankApp`.
   - The dictation link stays.
3. **`components/QuickExpenseModal.tsx` (near l501–505) and `components/TransactionBottomSheet.tsx` (near l560–564):**
   - `const access = useScanAccess()`; pass `scanLocked={!access.loading && !access.canScan}`.
   - `onScanBankApp`: if locked → `Analytics.scanUpsellTapped({ surface })` and `openGlobalPaywall('scanReceipts')`; otherwise today's behaviour.
   - Keep BASE's `currencyCodeField` lines and the `cancelDailyCheckInReminder` call (l432).

**Edge cases:**
- Offline with no cache: `freeLeft` is null, so free users see the upsell link and Pro users are unchanged.
- Before migration 100000 is applied, the RPC errors; the cache is empty, so behaviour is the same as today for Pro users.
- `QuickExpenseModal` sits inside `ProStatusProvider` (`_layout.tsx:1147`); nothing to change there.

**Tests:**
- `scanExpensesAccess.test.tsx` (new): spinner; one free scan left → pick step plus copy; 0 left → lock card; `from=log` with no access → replace plus quick add; `PRO_REQUIRED` → refresh plus `openPaywall`.
- Update `expenseEntry`, `quickExpenseModal` and `transactionEntry`: locked hides both cards and shows the link that opens the paywall; unlocked is unchanged.
- `scanAccessI18n.test.ts`.

**Acceptance:** a free account with its scan used sees no scan cards in quick add, only the link. `/scan-expenses?from=log` never shows the lock card.

---

### W4: Reminders, permission state, sign-up reminder step (Phases 2 and 0.3)
1. **`lib/loggingReminder.ts`** (§5.9):
   - **`saveLoggingReminder`:**
     1. Validate the time (unchanged).
     2. If enabled: `state = await getNotificationPermissionState()`. If `!canDeliver(state) && (opts?.prompt ?? true) && state === 'none'`, set `state = await requestFullPermission()`. If still not deliverable, throw today's message.
     3. Schedule `daily-log:<uid>`, DAILY trigger, content `{ title: translateUiString('What did you spend today?'), body: translateUiString('Log it in 10 seconds.'), sound: 'default', data: { action: 'scan_expenses', v: REMINDER_CONTENT_VERSION } }`. The action stays `scan_expenses` because W7 routes it at tap time.
     4. Then `Notifications.cancelScheduledNotificationAsync('daily_checkin').catch(() => {})` (use the literal ID, no import).
     5. Disabled → cancel.
     6. Write AsyncStorage.
     7. `void syncNotificationStateToProfile(userId, { reminderMinutes: enabled ? hour * 60 + minute : null })`.
     8. `Analytics.loggingReminderSet({ enabled, source: value.source ?? 'settings', state })`.
   - **`restoreLoggingReminder`:** requires stored, enabled and `canDeliver`. Reschedule with `{ prompt: false }` when the item is missing **or** `content.data?.v !== REMINDER_CONTENT_VERSION`.
   - **`ensureDefaultLoggingReminder`** (try/catch returns `'none'`):
     1. Stored → `restoreLoggingReminder`, return the current state.
     2. Otherwise `state = askQuiet ? await requestQuietPermission() : await getNotificationPermissionState()`.
     3. If `canDeliver(state)`: `saveLoggingReminder(userId, { enabled: true, ...DEFAULT_REMINDER, source: 'default' }, { prompt: false })`.
     4. Return the state.
2. **`lib/notificationService.ts`:**
   - `getNotificationStatus` (l79–86) returns `'granted'` when `canDeliver(permissionStateOf(p))`. Document this. It fixes the Profile row "Off" and the "Notifications are off" banner for quiet users without touching those screens.
   - `hasPermission` (l193–197) → `supportsLocalNotifications() && canDeliver(await getNotificationPermissionState())`.
   - `registerPushToken` (l126–128): return false when `!canDeliver(...)` **or** the current session user is anonymous (check `supabase.auth.getSession()`).
   - `refreshPushTokenIfGranted` uses the same check.
   - `scheduleDailyCheckInReminder` keeps its logic (D4), with copy `title: translateUiString('What did you spend today?')` and `body: translateUiString('Log it in 10 seconds.')`.
3. **`lib/subscriptionNotifications.ts`:** `areNotificationsEnabled` (l34) → `canDeliver(state)`; `requestNotificationPermissions` (l23) → `canDeliver(await requestFullPermission())`.
4. **`app/logging-reminder.tsx`:**
   - Deps `[user, reload]` → `[user?.id, reload]`.
   - With nothing stored: show 20:30, and enabled = `canDeliver(state)`.
   - Body copy (l48) → "Pick a time that suits you. Logging what you spent takes a few seconds."
   - Keep "repeats even after you log an expense" (still true).
5. **`context/AuthContext.tsx`:**
   - `warmAuthenticatedServices` (l242–257): run `posthog.identify` and `registerPushToken` only when `authUser.is_anonymous !== true`.
   - Add `lastSessionAnonymousRef`, set in `applySession`. In `SIGNED_OUT` (l416–420), skip `posthog.reset()` when it's true, so the device's pre-sign-up events merge into the real user.
   - Effect at l486–494: deps `[user?.id, user?.is_anonymous]`. For non-anonymous users, on mount and AppState `'active'`, add `void recordActiveDay()` and `void syncNotificationStateToProfile(uid)`.
6. **`app/(auth)/onboarding.tsx`:**
   - `const [step, setStep] = useState<'plan' | 'remind'>('plan')`.
   - `PlanOnboardingFlow onComplete={() => setStep('remind')}`; `'remind'` → `<SafeAreaView style={{ flex: 1 }}><ReminderStep onFinish={handleComplete} /></SafeAreaView>`.
   - Remove StudentVerificationPanel (D2). `handleComplete` is unchanged.
7. **`components/onboarding/ReminderStep.tsx` (new).** Props `{ onFinish(): void }`; `userId = useAuth().user?.id`.
   - **If `!userId`:** call `onFinish()` once.
   - **Mount effect `[userId]`:**
     1. `await recordPrepromptShown()`
     2. `s = await ensureDefaultLoggingReminder(userId, { askQuiet: true })`
     3. `'full'` or `'denied'` → track `skipped`, then `onFinish()`
     4. Otherwise render. Until resolved, a blank `#0b1220` view.
   - **UI** (`planStyles`, `PlanButton`, `PlanFooter`):
     - H1 `tf('We’ll remind you at {time} to log today.', { '{time}': new Date(2000, 0, 1, 20, 30).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) })`
     - Body: quiet → "Allow notifications so the reminder shows on your lock screen. You can change the time in Profile."; none → "Allow notifications so we can remind you."
     - Primary **"Allow notifications"** (D14):
       1. `s = await requestFullPermission()`
       2. If `canDeliver(s)`: `await ensureDefaultLoggingReminder(userId, { askQuiet: false })` and `void registerPushToken(userId)`
       3. `void syncNotificationStateToProfile(userId)`
       4. Track `allow`
       5. `onFinish()`
     - Quiet **"Not now"** → track `not_now`, then `onFinish()`. The quiet reminder stays.
8. **Migration 100100** (§7).

**Edge cases:**
- Android has no quiet permission: the state stays `'none'` and "Allow" shows the Android 13 prompt.
- "Don't Allow" after quiet gives `'denied'`, and the quiet reminder stops (D14). W5's banner is the way back after 72h.
- Never register a push token for an anonymous session.
- Sign-out clears OS schedules; `restoreLoggingReminder` brings the reminder back on the next Home focus.

**Tests:**
- `loggingReminder.test.ts`:
  - a provisional mock schedules without `requestPermissionsAsync`
  - `ensureDefault` writes 20:30 only when nothing is stored
  - a stored `enabled:false` is never overridden
  - Android never prompts
  - an old-content reminder (no `v`) is rescheduled
  - data is `{ action: 'scan_expenses', v: 2 }`
  - `daily_checkin` is cancelled on enable
- `subscriptionNotifications.test.ts` passes with quiet counted as allowed.
- `authContextTokenRefresh.test.tsx`: mocks for `lib/firstDaysGate` and `lib/notificationPermission`; anonymous sessions skip identify and the push token; an anonymous `SIGNED_OUT` skips `reset`.
- `onboardingReminderStep.test.tsx` (new): quiet renders; full auto-finishes; Allow calls `requestFullPermission` and `registerPushToken`; Not now finishes; no userId finishes.
- `notificationStateMigration.test.ts` (new): the CHECK list equals `NOTIFICATION_PERMISSION_STATES`; the `grant update` line is present.
- `reminderI18n.test.ts`.

**Acceptance:**
- Release device: sign-up gives quiet permission with no pop-up; the 8:30pm reminder lands in Notification Center; Profile shows notifications "On"; Allow shows the prompt.
- `profiles.notification_state` and `logging_reminder_minutes` are written once migration 100100 is applied.

---

### W5: Home and quiet first days (Phase 1 "remove from the first days", Phase 2 banner)
Add `const inFirstDays = useInFirstDays();` in `app/(tabs)/index.tsx`. Every guard goes **before** any latch or seen-stamp, and `inFirstDays` joins each deps array.
1. **Walkthrough (l1102–1113):** `if (!heroJustCompleted || !user?.id || inFirstDays) return;`. Keep `setFirstRunReadyUserId`; removing it would block every prompt (l448, l687, l1024).
2. **Tour and What's New (l1182):** `if (!user || !isFocused || inFirstDays) return;`. Deps at l1233.
3. **Bank-name sheet (l1246):** `if (!user?.id || !isFocused || inFirstDays) return;`
4. **Weekly-recap auto-popup (l1559–1589):** return before the `weekly_recap_shown_week` write (l1576) when `inFirstDays`.
5. **Roast (l1606) and coach-style (l1647):** `if (!userId || !data || inFirstDays) return;`. Deps at l1639 and l1687.
6. **Shake (l2178):** `if (!inFirstDays && !alreadyShown && !alreadyEnabled && Math.random() < 0.3)`.
7. **The one-off reminder block (l2123–2136) stays (D4).**
8. **Pre-prompt:**
   - Delete the private helpers (l300–352) and import them from `lib/notificationPrePromptState.ts`.
   - Eligibility (l1503–1507): `if (!isPrepromptDue(state)) return; const s = await getNotificationPermissionState(); if (s !== 'none' && s !== 'quiet') return;`
   - `handleNotifEnable` (l1538–1551): keep `requestPermissionsInteractively()`. Then:
     1. `const state = await getNotificationPermissionState()`
     2. `track('notif_permission_result', { status, state })`. Keep `status` so existing insights still work.
     3. If `canDeliver(state)`: `registerPushToken` and `rescheduleSavedIncomeNotification` (existing).
     4. `void syncNotificationStateToProfile(user.id)`
9. **Banner:** after `<PromoBanner />` (l2961), `{user ? <RemindersOffBanner userId={user.id} hidden={notifPromptVisible || inFirstDays} /> : null}`.

**Other files:**
- **`components/dashboard/RemindersOffBanner.tsx` (new, inline, not an overlay).** Props `{ userId: string; hidden?: boolean }`.
  - Show only when all of these hold: `getNotificationPermissionState() === 'denied'`, `!hidden`, `(await loadLoggingReminder(userId))?.enabled !== false`, and now is past AsyncStorage `reminders-off-banner:hidden-until:v1:<userId>`.
  - Re-check on `useFocusEffect` and AppState `'active'`.
  - Title "Reminders are off"; body "Turn them on in Settings so Stash can remind you to log."
  - One primary "Open Settings" (`Linking.openSettings()`, tapped `settings`) and a close icon labelled "Hide for now" (14-day snooze, tapped `hide`).
  - `remindersOffBannerShown()` fires once per time it becomes visible.
- **`components/AIWhisper.tsx` (l233):** `const showAskCta = !inFirstDays && askCtaEligible && !loading && !!insight && !showUpgradePrompt;`
- **`components/pro/ProWelcomeHost.tsx` (l80–92)**, after the `!enabled || !userId || !viewerIsPro` return and before the latch:
  ```ts
  if (inFirstDays) { backfillCheckedRef.current = true; void markProWelcomeSeen(userId, 'dismissed').catch(() => {}); return; }
  ```
  Add `inFirstDays` to the deps. The purchase and deferred paths (l61–76, l134–143) are untouched.
- **`lib/reviewPrompt.ts`:**
  - Add `'too_new'` to `SkipReason` (l35–41).
  - In `maybeRequestReview`, after the OS-availability check: `if (!(await hasEnoughActiveDays())) { fireSkipped(trigger, 'too_new'); return; }`
  - `shouldScheduleRatingPush` (l215–231) returns false without 5 active days.
  - `openReviewFlow` stays ungated.
- **`lib/pmfSurvey.ts` (l61–67):** after the activation-age check and before the DB read: `if (!(await hasEnoughActiveDays())) return false;`
- **`lib/dashboardWidgets.ts` (l185–191):** `retired: true` on `firstWins` (D3).
- **`hooks/usePlanWeek.ts`:** add `daily: number | null` to `UsePlanWeek` (l43) and its empty value (l69). Set it from `result.daily` (l231); null on shortfall or an expired period.
- **`components/plan/PlanWeekCard.tsx` (l104–120 only):**
  - h1 "Your plan, at a glance."
  - Label `shortfall ? 'Short this period' : 'Each day'`
  - Money `shortfall ? shortBy : plan.daily`
  - Unit `shortfall ? 'short by' : 'a day'`

  This hunk doesn't overlap the uncommitted add-spend edits in the main checkout (l31–167 region around the button).

**Tests:**
- `reviewPrompt`, `reviewPromptRating`, `pmfSurvey`: seed `@stashai:active_days_v1` or mock `lib/firstDaysGate`; add under-5-days cases.
- `usePlanWeek`: `daily`.
- `remindersOffBanner.test.tsx` (new): denied → visible; none or quiet → hidden; `enabled:false` → hidden; hide snoozes; `hidden` wins.
- `homeActivationI18n.test.ts`.
- `screenOverlay.test.tsx` must pass untouched.

**Acceptance:**
- A fresh account on day 0 gets no auto-popup except the one-time hero, and no "Welcome to Pro" at any time (unless it buys Pro).
- An account created 4 days ago behaves as before, except the review ask and PMF, which now need 5 active days.
- The Home plan card shows "£X a day", matching the reveal.

---

### W6: Hide Open Banking (Decision 3, client)
1. **`lib/featureFlags.ts`:**
   - Add `openBanking: boolean` to the interface (l12–74), `openBanking: false` to `DEFAULT_FLAGS` (l76–86), and resolve it like the other flags.
   - `export function isOpenBankingEnabled() { return FLAGS.openBanking; }`. Not forced on in `__DEV__`; see `isSummerChallengeEnabled` (l147–151).
   - AND the master flag into all four getters:
     - `isBankLinkingEnabled = FLAGS.openBanking && FLAGS.bankLinking`
     - `isEnableBankingEnabled = FLAGS.openBanking && (FLAGS.enableBanking || __DEV__)`
     - the same shape for `isSaltEdgeEnabled` and `isPlaidEnabled`.
   - Do not touch `lib/proFeatures.ts`.
2. **`app.config.js` `extra.featureFlags` (near l79–92):** `openBanking: false, // hidden per PLAN Decision 3 (22 Sep 2026); restore = true AND the provider flag`.
3. **`lib/featureGates.ts`:** add `'openBanking'` to `OFF_THESIS_FEATURES`. `isFeatureAvailable(id)`: `if (id === 'openBanking') return isOpenBankingEnabled(); return areOffThesisFeaturesEnabled();`. Update the header comment.
4. **Five provider routes** (default exports at `truelayer-callback:36`, `enablebanking-callback:24`, `enablebanking-connect:49`, `plaid-callback:26`, `plaid-connect:30`): rename each to `*Inner` and add a wrapper default export that returns `<FeatureUnavailable />` when `!isFeatureAvailable('openBanking')` (pattern: `app/uk-tax.tsx:928-931`). Never return early inside a component that has hooks.
5. **`app/connected-accounts.tsx` (D10):**
   - When `!isOpenBankingEnabled()`, replace the copy at l627 and l642 with "Bank sync has ended. Your past transactions stay in Stash."
   - The list, sync, disconnect, the manual buttons (l754–762, l821–838) and `MainAccountCard` stay.
   - The connect buttons and security footer hide through the getters.
6. **`constants/faqContent.ts`:**
   - l49 → "Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked."
   - l121 → "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile."
7. **`components/CreditCardDashboardCard.tsx` (l107):** "Track balances, utilization, and payment dates. Enter the details yourself."
8. **Dashboard sync is unchanged**: it only syncs live connections.

**Tests:**
- `openBankingGate.test.ts` (new; `jest.isolateModules` with an `expo-constants` mock):
  - `openBanking:false` with all provider flags true → all four getters false, including in `__DEV__`, and `isFeatureAvailable('openBanking')` false.
  - `openBanking:true` → each getter follows its own flag.
  - A source scan that each of the 5 routes contains `isFeatureAvailable('openBanking')` and `FeatureUnavailable`.
- `proFeaturesCatalog.test.ts` passes unchanged.
- `openBankingHideI18n.test.ts` covers the new FAQ, reconnect and card strings.

**Acceptance:** on the sim (dev build), Your accounts has no connect buttons; `stashai://enablebanking-connect` shows "This part of Stash is taking a break"; manual add still works.

---

### W7: App root, tap routing, log-today route (Phases 0.4, 2 and 3)
1. **`lib/notificationTap.ts` (new, pure, unit-tested):**
   ```ts
   export type NotificationRoute = { kind: 'log' } | { kind: 'quick_add' } | { kind: 'weekly_summary' }
     | { kind: 'rate_app' } | { kind: 'hourly_hours_prompt' } | { kind: 'typed' } | { kind: 'none' };
   /** action 'scan_expenses' | 'log_today' → log; 'quick_expense' → quick_add; 'weekly_summary'; 'rate_app'; 'hourly_hours_prompt';
    *  no action with an object → typed; else none. */
   export function decideNotificationRoute(data: unknown): NotificationRoute;
   export function notificationResponseKey(r: { notification: { date: number; request: { identifier: string } } }): string; // `${identifier}:${date}`
   /** 'daily-log:*' → 'logging_reminder'; 'daily_checkin' → 'checkin'; data.type 'lifecycle' → `lifecycle:${touch}`; else data.action ?? data.type ?? 'unknown'; clipped to 40. */
   export function notificationKind(identifier: string, data: unknown): string;
   export interface TapDeps {
     getUserId(): string | null; openLog(): Promise<'scanner' | 'quick_add'>; openQuickAdd(): void; markWeeklyRecap(): void;
     openReview(): void; hourlyPrompt(): void; typed(data: Record<string, unknown>): void; clearLast(): void;
     track(p: { action: string; kind: string; cold_start: boolean; destination: string }): void;
   }
   /** handle(): no user → queue (max 5, deduped by key); otherwise process. flush(): process the queue.
    *  Process: once-gate (remembers last 50 keys) → deps.clearLast() → route → track after the destination is known. */
   export function createResponseHandler(deps: TapDeps): { handle(response: unknown, coldStart: boolean): void; flush(): void };
   ```
2. **`app/_layout.tsx`:**
   - **Vault (l946–951):** `const vaulted = !!user && user.is_anonymous !== true; if (vaulted) return <BiometricVault …>`. An anonymous session must not flip the root element, because that remounts the navigator mid-scan and loses the onboarding flow's state.
   - **`UsernameGateMount` (l529–557):** `if (!shouldShowUsernameGate({ createdAt: user.created_at, hasCompletedOnboarding, username })) return null;`
   - **`lib/usernameGate.ts` (new):** `export const USERNAME_GATE_CUTOFF = '2026-05-18T00:00:00Z'`; `shouldShowUsernameGate(i)` is true only when `hasCompletedOnboarding === true && !username && Date.parse(createdAt) < Date.parse(CUTOFF)` (D17).
   - **Log entry:**
     ```ts
     async function openLogEntry(): Promise<LogEntryTarget> {
       const { data } = await supabase.auth.getSession();
       const u = data.session?.user; const uid = u && u.is_anonymous !== true ? u.id : null;
       const target = await resolveLogTarget(uid);
       if (target === 'scanner') { try { router.push('/scan-expenses?from=log'); } catch { void Linking.openURL('stashai:///scan-expenses?from=log'); } }
       else requestQuickExpenseOpen();
       return target;
     }
     ```
     Put it next to `navigateToScanExpenses` (l496–502).
   - **`routeLifecycleTarget` (l226):** `if (target === 'log') { void openLogEntry(); return; }` before the dashboard fall-through.
   - **Tap effect (l775–856):**
     - Build one handler per `RootLayoutNav` instance (`useRef(createResponseHandler(depsRef-backed))`). Deps read from a ref that is updated every render: `openQuickExpense` only when not already visible, `AsyncStorage.setItem('pending_weekly_recap_open','1')`, `openReviewFlow`, `emitHourlyHoursPrompt`, `handleTypedNotificationTap`, `Notifications.clearLastNotificationResponse` (guard with `typeof === 'function'`), and `Analytics.notificationOpened`.
     - Register the listener and do the cold-start `getLastNotificationResponseAsync()` pickup in an effect with `[]` deps.
     - A separate effect `[user?.id]` calls `handler.flush()`.
     - **Delete the 30-second stale rule** (l783–784).
     - Keep the `pending_quick_expense_open` and `pending_quick_subscription_open` pickups (in their own `[openQuickExpense, openQuickSubscription]` effect) and `lifecyclePushTapped`.
   - **Per-user launch effect (l640–651):** deps `[user?.id, user?.is_anonymous]`. For non-anonymous users, next to `syncProfileTimezone`: `void refreshScanAllowance(user.id); void syncAnalyticsTraits(user.id);`
   - **Stack:** add `<Stack.Screen name="log-today" options={{ headerShown: false }} />` next to `quick-expense` (l901).
3. **`app/log-today.tsx` (new):** dark `#0b1220` view with an `ActivityIndicator`. Effect `[user?.id]`: no user → nothing (the route guard handles it). Otherwise `resolveLogTarget(user.id)`:
   - scanner → `router.replace('/scan-expenses?from=log')`
   - quick_add → `router.replace('/(tabs)')` then `requestQuickExpenseOpen()`

   No visible strings.

**Edge cases:**
- Already-scheduled old reminders carry `scan_expenses` and route through the log target.
- Old binaries receiving lifecycle target `'log'` fall back to the dashboard.
- The launch tap is delivered by both paths but handled once.
- A tap that arrives before auth is queued, then routed.
- A token refresh no longer re-registers the listener.

**Tests:**
- `notificationTap.test.ts`: route table; the once-gate plus eviction; queue until user then flush; `clearLast` is called; track fires for every branch, with the destination after `openLog` resolves.
- `usernameGate.test.ts`.
- `rootLayoutGuards.test.ts` (source): the vault branch checks `is_anonymous`; there is no `ageMs > 30000`; the listener effect has `[]` deps.

**Acceptance:** on a release device with the app killed, tapping the 8:30pm reminder minutes after delivery opens quick add (free, no scan left) or the scanner (Pro, or a scan left). It never lands on a paywall or the lock card, and `notification_opened` fires once. A new plan-flow account never sees the username form.

---

### W8: Analytics and attribution (Phases 0.1, 0.2 and 0.6)
1. **Migration 100200** (§7).
2. **`scripts/posthog/lib.cjs`:**
   - Add `INTERNAL_FLAG_KEY = 'is_internal'`.
   - `notInternalSql()` (l148–150) → `person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')`. This is safe for historical events.
   - Move `mergeTestAccountFilters()` here from `setup.mjs:682-687`, with the filter `{ key: 'is_internal', type: 'person', operator: 'is_not', value: ['true'] }`. It dedupes and never removes the old email filter.
   - Add `internalSetBatch(ids)`, returning `{ event: '$set', distinct_id: id, properties: { $set: { is_internal: true } } }[]`.
   - Keep `INTERNAL_EMAIL_REGEX` exported.
3. **`setup.mjs`:** use the lib versions (l51, l670–687). README l29–32 describes the flag.
4. **`scripts/posthog/mark-internal.mjs` (new):**
   - `--dry-run` by default.
   - Ids from `--ids-file`, or from `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (`select id from profiles where is_internal`; never printed).
   - POSTs `internalSetBatch` to `${POSTHOG_HOST}/batch/` with the project token from `H.readEnvValue`, only with `--apply`. The team never runs `--apply`.
5. **`scripts/metrics/uk_activation_week1.sql` (new, read-only).** The header notes:
   - It needs migrations 100200 and 100300.
   - For a baseline run before they're applied, swap in the inline predicate and the internal-email rule.
   - Expected baseline (strict UK, since 15 Apr, as of 23 Sep): 27 sign-ups, 1 with 2+ days, 3.7%.
   ```sql
   -- replace {{SINCE}} (e.g. '2026-04-15')
   with signups as (
     select u.id, u.created_at, coalesce(p.timezone,'Europe/London') as tz,
       case when p.timezone in ('Europe/London','Europe/Belfast','Europe/Jersey','Europe/Guernsey','Europe/Isle_of_Man') then 'uk'
            when p.timezone is not null then 'other'
            when upper(p.region_code) = 'GB' then 'uk' when p.region_code is not null then 'other'
            when p.currency_code is not null and p.currency_code <> 'GBP' then 'other' else 'unknown' end as market,
       case when exists (select 1 from public.creator_promo_redemptions r where r.user_id = u.id) then 'creator'
            when p.referred_by is not null or exists (select 1 from public.referral_redemptions rr where rr.referee_id = u.id) then 'referral'
            else 'organic' end as source
     from auth.users u join public.profiles p on p.id = u.id
     where not coalesce(u.is_anonymous,false) and not p.is_internal
       and u.created_at >= {{SINCE}} and u.created_at < now() - interval '7 days'),
   logs as (
     select s.id, (t.recorded_at at time zone s.tz)::date as local_day,
            (t.recorded_at at time zone s.tz)::date - (s.created_at at time zone s.tz)::date as day_index
     from signups s join public.transactions t on t.user_id = s.id
     where public.is_real_expense(t.type, t.category, t.is_sample)),
   per_user as (
     select s.id, s.market, s.source, coalesce(bool_or(l.day_index = 0), false) as day0,
            count(distinct l.local_day) filter (where l.day_index between 0 and 6) as w1_days
     from signups s left join logs l on l.id = s.id group by 1,2,3)
   select market, source, count(*) as signups, count(*) filter (where day0) as day0_loggers,
          count(*) filter (where w1_days >= 2) as w1_2plus,
          round(100.0 * count(*) filter (where w1_days >= 2) / nullif(count(*),0), 1) as pct_w1_2plus
   from per_user group by rollup(market, source) order by 1 nulls first, 2 nulls first;
   ```
   Add a second query with the same CTEs, grouped by the sign-up local date (the daily chart). Always use `recorded_at`, because scans backdate `created_at`.
6. **`lib/analyticsTraits.ts` (new):** `syncAnalyticsTraits(userId)`:
   1. Best-effort `select('is_internal, timezone, region_code, currency_code').eq('id', userId).maybeSingle()`. On failure (before 100200), use nulls.
   2. `market = marketFor({ timezone: p?.timezone ?? getDeviceTimezone(), regionCode: p?.region_code ?? Localization.getLocales()[0]?.regionCode ?? null, currencyCode: p?.currency_code ?? null })`, falling back field by field.
   3. `setPersonProps({ market, ...(typeof p?.is_internal === 'boolean' ? { is_internal: p.is_internal } : {}) })`. Never throws.
7. **`components/CreatorPromoCard.tsx#accept` (l77–101):** only for `source === 'action'` with status `pending` or `confirmed`, call `Analytics.creatorCodeRedeemed({ code, status })` and `setPersonProps({ acquisition_source: 'creator', acquisition_ref: code })`. Never on `'mount'`.
8. **`lib/appsflyer.ts` (D16):** remove the `await requestTrackingPermission()` call (l181) and its now-unused import. The SDK still inits and starts. Check `appsflyerNativeGuard` and `appsflyerEvents` still pass (update them if they pin the ATT call).
9. **`__tests__/profilesClientUpsertGuard.test.ts:25`:** `SCAN_DIRS` `'contexts'` → `'context'`. If that surfaces a violation in a file you don't own, report it to W11; don't fix it.

**Tests:**
- `posthogSetupLib` (l163–170 rewritten): the `is_internal` predicate, no `email` in `notInternalSql`, merge dedupe, `internalSetBatch` shape.
- `analyticsTraits`: fallback per field, payload.
- `isInternalMigration`: no `grant update … is_internal`; both guards assign `is_internal`; the seed includes the 5 adhoc ids.
- `creatorPromoCard`: the event fires on action accept, not on mount.

**Acceptance:** `node scripts/posthog/setup.mjs --dry-run` prints `is_internal` filters. The metric SQL runs read-only through MCP (inline variant) and reproduces the baseline.

---

### W9: Server free scan and Atlas knowledge (Decisions 1 and 3; staged only)
1. **Migration 100000** (§7).
2. **`supabase/functions/gemini-proxy/index.ts`:**
   - Remove `'scan_transactions'` from `PRO_ACTIONS` (l241). `scan_receipt_items` stays Pro.
   - **Module scope:** extract the image validation now in the scan case (l2619–2642) into:
     ```ts
     function parseScanImages(payload: unknown): { ok: true; imageParts: { inlineData: { mimeType: string; data: string } }[] } | { ok: false; error: string }
     ```
     The case calls it and returns 400 with the same messages. The case must keep `timeout: GEMINI_VISION_TIMEOUT_MS` (guarded by `geminiVisionTimeout.test.ts`).
   - **Request scope:** next to `refundAtlasMessage`, `let refundFreeScan: (() => Promise<void>) | null = null;`
   - Burst limits (l466–485) are **unchanged and stay first**.
   - **Replace the gate (l487–495)** with exactly this shape:
     ```ts
     if (action === 'scan_transactions') {
       const scanIsPro = await reconcileProEntitlement(authContext.serviceClient, authContext.user.id);
       if (!scanIsPro) {
         const images = parseScanImages(payload);
         if (!images.ok) return json({ error: images.error }, 400, req);        // validate BEFORE consuming
         if (authContext.user.is_anonymous === true) {
           const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
           if (ip) {
             const limited = await assertUserRateLimit(authContext.serviceClient, `anon-ip:${ip}`,
               [{ bucket: 'ai:scan:anon-ip:hour', limit: 40, windowSecs: 3600 }], getCorsHeaders(req));
             if (limited) return limited;
           }
         }
         const { data: rows, error } = await authContext.serviceClient.rpc('consume_free_scan', { p_user_id: authContext.user.id });
         const row = Array.isArray(rows) ? rows[0] : null;
         if (error || !row) return json({ error: 'quota_check_unavailable' }, 503, req);
         if (!row.allowed) return json({ error: 'free_scan_used', code: 'pro_required' }, 402, req);
         let refunded = false;
         refundFreeScan = async () => { if (refunded) return; refunded = true;
           const { error: e } = await authContext.serviceClient.rpc('refund_free_scan', { p_user_id: authContext.user.id });
           if (e) console.warn('[gemini-proxy] refund_free_scan failed', e.message); };
         // Counts only allowed scans: bounds the refund-on-empty loop.
         const loopLimited = await assertUserRateLimit(authContext.serviceClient, authContext.user.id,
           [{ bucket: 'ai:scan:free:month', limit: 5, windowSecs: 30 * 24 * 3600 }], getCorsHeaders(req));
         if (loopLimited) { await refundFreeScan(); return loopLimited; }
       }
     } else if (PRO_ACTIONS.has(action)) {
       if (!(await reconcileProEntitlement(authContext.serviceClient, authContext.user.id))) throw new AuthError(402, 'Pro subscription required');
     } else if (!FREE_ACTIONS.has(action)) {
       return json({ error: `Unknown action: ${action}` }, 400, req);
     }
     ```
   - **End of `case 'scan_transactions'`** (after `result = …`): `if (refundFreeScan) { let n = -1; try { const t = JSON.parse(result).transactions; n = Array.isArray(t) ? t.length : -1; } catch {} if (n <= 0) await refundFreeScan(); }`
   - **Final catch (~l3666):** `if (refundFreeScan) { try { await refundFreeScan(); } catch {} }` next to `refundAtlasMessage`.
   - **Atlas APP KNOWLEDGE:**
     - Module scope: `const OPEN_BANKING_ENABLED = Deno.env.get('OPEN_BANKING_ENABLED') === 'true';`
     - l1542 becomes `${OPEN_BANKING_ENABLED ? <existing line> : NO_OB_LINE}` with `NO_OB_LINE = '- YOUR ACCOUNTS: Stash does not connect to banks right now. Add accounts and cards by hand: Profile → Connected accounts → "Add another account", "Track a credit card manually" or "Track a debit card manually". To log spending fast, type it, or screenshot your banking app (Scan). If asked about linking a bank, Open Banking or auto-sync, say it is not available yet.'`
     - Append to SCAN EXPENSES (l1556): ` Every account gets one free screenshot scan (plus one while signing up); after that screenshot scanning is part of Stash Pro. Typing a spend is always free.`
     - Append to NOTIFICATIONS (l1538): ` New accounts get a daily logging reminder at 8:30pm; change it or turn it off in Profile → Notifications → Daily logging reminder.`

**Tests:**
- `geminiProxyGuards.test.ts` (static):
  - `scan_transactions` is not in `PRO_ACTIONS`
  - the gate reads `if (action === 'scan_transactions') {` … `} else if (PRO_ACTIONS.has(action))` … `} else if (!FREE_ACTIONS.has(action))`, so a Pro scan can never reach "Unknown action"
  - `parseScanImages(` appears before `consume_free_scan`
  - `refundFreeScan` is called in the final catch
  - the 402 carries `free_scan_used`
  - the `anon-ip:` bucket has limit 40
  - the `OPEN_BANKING_ENABLED` conditional is present
- `freeScanAllowanceMigration.test.ts` (new):
  - `free_scan_cap()` returns 1
  - consume and refund are granted only to `service_role`
  - `get_free_scan_allowance` is granted to `authenticated` and revoked from `anon` and `public`
  - the action literal is `'scan_free_lifetime'`
  - `consume_free_action` is not redefined
- If `deno` is installed: `deno check supabase/functions/gemini-proxy/index.ts`.

**Acceptance:** the SQL is based on the live `free_action_usage` definition, pulled read-only. Nothing is deployed.

---

### W10: Server lifecycle messages (Phases 3 and 0.4 email measurement, backlog; staged only)
1. **Migrations 100300, 100400 and 100500** (§7). First pull live, read-only: `select distinct touch_key from lifecycle_messages where channel='email'`, and `grep -rn "emailClass: 'transactional'\|'transactional'" supabase/functions`. Confirm the transactional list below covers every transactional sender.
2. **`_shared/emailPolicy.ts` (new; pure, no Deno APIs, jest-importable):**
   ```ts
   export const CAP_WINDOW_DAYS = 7;
   export const CAP_EXEMPT_TOUCH_KEYS: readonly string[] = ['email:welcome'];
   export const TRANSACTIONAL_TOUCH_KEYS = ['email:password_changed','email:pro_thanks','email:subscription_cancelled','email:account_deleted'] as const;
   export const TRANSACTIONAL_TOUCH_PREFIXES = ['friend_request:','split_bill_invite:','iou_mirror:','adhoc:crash_apology:'] as const;
   export function classifyEmailTouch(touchKey: string): 'marketing' | 'transactional';
   export function resendTagValue(touchKey: string): string; // [^A-Za-z0-9_-] → '_', max 256
   ```
3. **`_shared/email.ts#sendRawProductEmail` (l143–282):**
   - `SendResult` (l28–36) adds `'capped' | 'unconfirmed'`. Grep every caller (the functions listed in §9) and make sure exhaustive switches and counters handle them.
   - New arg `claimed?: boolean`: the caller already inserted the `lifecycle_messages` row.
   - **Check order:**
     1. key → `disabled`
     2. address → `unsendable`
     3. suppression → `suppressed`
     4. marketing consent → `opted_out`
     5. marketing only: `auth.admin.getUserById(userId)`; an error → `send_failed`; no `email_confirmed_at` → `unconfirmed`
     6. `once` (skipped when `claimed`) → `already_sent`
     7. marketing and not exempt: select 1 from `lifecycle_messages` where `user_id`, `channel='email'`, `email_class='marketing'`, `sent_at > now()-7d`, `touch_key <> args.touchKey` (this excludes the caller's own claim row) and `touch_key` not in `CAP_EXEMPT_TOUCH_KEYS`. Found → `capped`; a query error → `send_failed` (fail closed).
     8. unsubscribe link (unchanged)
     9. Resend POST with `tags: [{ name: 'touch', value: resendTagValue(touchKey) }]`; read `id` from the JSON body.
     10. Log with `.upsert({ user_id, touch_key, channel: 'email', sent_at: new Date().toISOString(), provider_message_id }, { onConflict: 'user_id,touch_key,channel' })`, used for both modes, so a repeat key refreshes `sent_at`. `email_class` is set by the 100400 trigger.
4. **`_shared/lifecycleTouches.ts`:**
   - `TouchRequirement` (l30) adds `'no_expense' | 'has_expense'`. `LifecycleTarget` (l33) adds `'log'`. `CohortUser` (l58–75) adds `has_expense?: boolean`. `LifecycleTouch` adds `sendHoursUtc?: [number, number]` (start inclusive, end exclusive).
   - `meetsRequirements` (l140): `no_expense` ⇔ `user.has_expense === false`; `has_expense` ⇔ `=== true`. The strict comparison fails closed while the column is missing.
   - `selectDueTouches`: when `nowUtcHour` is given, drop touches whose `sendHoursUtc` doesn't contain it.
   - **`PUSH_TOUCHES`:**
     - Delete `d0_intro` and `d0_solon` (D15) and `d2_no_aha`.
     - Insert `{ key: 'd1_log', channel: 'push', minAgeHours: 20, maxAgeHours: 44, requires: ['no_expense'], target: 'log', sendHoursUtc: [8, 11] }` before `d1_audit`.
     - `d1_audit` gets `requires: ['has_expense']`.
   - **`EMAIL_TOUCHES`:**
     - Delete `email_welcome` and `email_d1_setup` (D8).
     - Add `{ key: 'email_d3_no_log', channel: 'email', minAgeHours: 68, maxAgeHours: 96, requires: ['has_email', 'no_expense'] }`.
     - `email_d3_trial` → `requires: ['has_email', 'not_pro', 'has_expense']`.
   - **English copy:**
     - Push `d1_log`: `{ title: 'Takes 10 seconds', body: "Log yesterday's spending." }`
     - Email `email_d3_no_log`: `{ subject: "We noticed you haven't logged anything yet", heading: 'Your first log takes 10 seconds', body: ['Type what you spent, or screenshot your banking app. Stash turns it into how much you have a day.'], cta: "Log today's spending" }`
     - Delete the copy entries for the removed touches in every locale.
   - **`getEmailCopy` (l545–556):** a missing locale key falls back to English; an unknown key returns `null`. Never throws.
   - Before changing any export, grep the other importers (`notify-app-update`, `notify-split-reminder`, `promo-announce*`, `promo-expiry`) and leave everything they use untouched.
5. **`lifecycle-push/index.ts`:**
   - Delete `renderEmailHtml`, `sendResendEmail` and `buildUnsubscribeUrl` (l196–275), and the unsubscribe-secret `requireEnv` throw (l339).
   - `trySendEmail` (l411): keep `claimTouch`. `getEmailCopy` null → release and return. Otherwise `sendRawProductEmail({ …existing arg names…, touchKey: touch.key, emailClass: 'marketing', claimed: true, ctaUrl })`.
     - Keep the claim on `sent`, `suppressed`, `opted_out`, `unsendable` and `unconfirmed`.
     - Release it on `send_failed`, `disabled`, `no_unsubscribe` and `capped`.
     - Only `sent` counts.
   - `buildEmailCtaUrl` (l51–60): `email_d3_no_log` → `https://stashai.co.uk/log-today?utm_source=lifecycle&utm_medium=email&utm_campaign=email_d3_no_log`. The others are unchanged.
   - Keep `verify_jwt = false`.
6. **`README.md`:** the cron step becomes `Authorization: public.cron_bearer('lifecycle-push')`.
7. **`adhoc-email/index.ts`:** add to `CAMPAIGNS` (l87–141), in the `Campaign` shape (l70–76):
   ```ts
   no_expense_backlog: {
     touchKey: 'adhoc:no_expense_backlog:2026-10', emailClass: 'marketing',
     build: (r) => ({
       subject: "We noticed you haven't logged anything yet",
       heading: 'Your first log takes 10 seconds',
       paragraphs: [`${greeting(r)} Stash now works out how much you have a day. Type what you spent, or screenshot your banking app.`,
                    'Update the app, log today, and see how much you have a day until your next payment.', SIGNATURE],
       cta: 'Update Stash', ctaUrl: APP_STORE_URL }),
   },
   ```
   No dry-run changes: the recipient ids are computed at send time by the same SQL statement (step 10), so they're re-checked by construction.
8. **`resend-webhook/index.ts` (~l111):**
   - `email.opened` → `update lifecycle_messages set opened_at = coalesce(opened_at, <event created_at>) where provider_message_id = data.email_id`.
   - `email.clicked` → the same with `clicked_at`.
   - Bounce and complaint handling is unchanged.
9. **`lifecycle-unsubscribe/index.ts` (l111):** "onboarding emails" → "emails like this from Stash".
10. **`scripts/lifecycle/no-expense-backlog.sql` (new, staged).** Two blocks (chunk 1 offset 0, chunk 2 offset 100; add blocks while the count is over 200), each using the reach-repair invoke pattern:
    ```sql
    select net.http_post(
      url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-email',
      headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('adhoc-email')),
      body := jsonb_build_object('campaign','no_expense_backlog','dry_run',true,'user_ids',
        (select coalesce(jsonb_agg(user_id), '[]'::jsonb) from (select user_id from public.get_no_expense_backlog(now()) order by user_id limit 100 offset 0) s)),
      timeout_milliseconds := 300000);
    -- then: select status_code, content::text from net._http_response order by created desc limit 1;
    ```
    Plus a header count query: `select count(*) from public.get_no_expense_backlog(now());`. `dry_run` stays `true` in the file; the user flips it on the send date.
11. **Marketing site:**
    - `marketing-site/log-today.html` (new): copy the `join.html:310-322` pattern. **One** "Open Stash" button; on click, `stashai://log-today` with an App Store fallback after 1.5s. A secondary "Get Stash on the App Store" link. It never auto-fires the scheme. No analytics.
    - `vercel.json`: rewrite `{ "source": "/log-today", "destination": "/log-today.html" }`, and the equivalent line in `_redirects`.
    - **Do not add `/log-today` to the AASA file** in this release: older binaries have no route (§9 says when to add it).

**Tests:**
- `lifecyclePush.test.ts`:
  - Remove the `d0_*` and `d2_no_aha` assertions (l55–59) and update the catalog lists (l133–150). Switch the locale tests (l171–200) from `email_welcome` to `email_d7_invite`. Keep "every email touch requires has_email".
  - Add: `d1_log` is chosen before `d1_audit`; `has_expense:true` → `d1_audit` and never `d1_log`; `has_expense: undefined` → neither; `d1_log` only at 08–10 UTC; `email_d3_trial` needs `has_expense`; `getEmailCopy` falls back to English and returns null for an unknown key.
- `emailPolicy.test.ts` (new): classification, tag sanitising, and every transactional key and prefix appears in migration 100400's SQL text.
- `lifecycleMigrations.test.ts` (new, SQL text):
  - 100300 keeps `DEFAULT false`, `STABLE SECURITY DEFINER` and `SET search_path TO ''`
  - every relation in 100300 and 100500 is `public.`- or `auth.`-qualified
  - `has_expense` is the last RETURNS column
  - 100500 joins `public.user_notification_prefs`
- If `deno` is installed, `deno check` each edited function.

**Acceptance:** all SQL is written against live definitions pulled read-only (the 100300 header carries the pulled body as the rollback). Nothing is deployed or sent.

---

### W11: Integration, gate and runbook (serial, last)
1. **`constants/i18n/autoStrings.ts`:** import the 5 `*_TRANSLATIONS` and add `Object.assign(table, X_TRANSLATIONS[code])` lines next to the `CREATOR_PROMO_TRANSLATIONS` line (~l209).
2. **`__tests__/i18nModuleCollisions.test.ts` (new):** no English key may appear in two of the 5 new modules.
3. `git add docs/audits/posthog-deep-audit-2026-09-22/` (already present; commit as-is).
4. **`docs/deploy/uk-activation-2026-09.md`:** turn §9 into a runbook with a verification SQL or curl for every step, including:
   - the anonymous scan probe, which signs up anonymously with the anon key, then POSTs `gemini-proxy` `scan_transactions` with one small screenshot and expects 200 (not 402)
   - the backlog SQL
   - the merge note for the main checkout's uncommitted `PlanWeekCard`, `PlanHomeSection`, `RunwayWidget` and `analyticsFeatures.json` edits
5. Run §8. Report failures to the owning item; don't fix files you don't own. `git diff --name-only $BASE` must be a subset of §4.
6. **Sim checks.** Use a spare sim, never the demo sim, and never sign out on the demo sim. First confirm Metro's cwd is this worktree with `lsof -a -p <metro-pid> -d cwd`. Check:
   - the new flow with Nothing yet, typed, and scan (402 path before the server deploy: shows "Your free scan has been used. Type it instead.", with no paywall)
   - kill and resume on spend
   - Apple or email sign-up auto-saves
   - ReminderStep in the quiet state
   - no username form after completion
   - day 0 has no popups and the Home card reads "a day"
   - no connect buttons in Your accounts
   - `stashai:///log-today` routes
   - `/scan-expenses` spinner, lock and `from=log` states

---

## 7. Migrations
All staged. The user applies them **by name** through MCP `apply_migration`, never `supabase db push`. Before writing each file, pull the live objects read-only and paste the pulled definition into the file header as the rollback reference.

| File | Owner | Pull first | Contents |
|---|---|---|---|
| `20260923100000_free_scan_allowance.sql` | W9 | `free_action_usage` columns; `pg_get_functiondef('public.consume_free_action(uuid,text,integer)'::regprocedure)` for style | `free_scan_cap()` (sql, immutable, `select 1`). `consume_free_scan(p_user_id uuid) returns table(allowed boolean, used_count int, cap_count int)`: plpgsql, SECURITY DEFINER, `set search_path = public`; null id or no `profiles` row → `(false, 0, cap)` (fail closed); `insert … (user_id, action, used, reset_at) values (p_user_id, 'scan_free_lifetime', 0, null) on conflict (user_id, action) do nothing`; `select … for update`; `used >= cap` → false, else increment; qualify every column. `refund_free_scan(p_user_id uuid) returns void`: `used = greatest(0, used - 1)`. `get_free_scan_allowance() returns table(used_count int, cap_count int, remaining int)`: sql stable SECURITY DEFINER, keyed on `auth.uid()`; `(0, cap, cap)` when there's no row. Grants: consume and refund revoked from public, anon and authenticated, execute to `service_role`; `get_free_scan_allowance` execute to `authenticated`, revoked from public and anon. `consume_free_action` untouched. |
| `20260923100100_profiles_notification_state.sql` | W4 | `profiles` columns and `column_privileges` (confirm absent) | Add `notification_state text`, `notification_state_at timestamptz`, `logging_reminder_minutes smallint`. Guarded DO-block CHECKs: `notification_state is null or notification_state in ('none','quiet','full','denied')`; `logging_reminder_minutes is null or logging_reminder_minutes between 0 and 1439`. `grant update (notification_state, notification_state_at, logging_reminder_minutes) on public.profiles to authenticated;` |
| `20260923100200_profiles_is_internal.sql` | W8 | `pg_get_functiondef` of `guard_profile_insert_columns` and `guard_profile_entitlement_columns` (both `search_path=public, pg_temp`) | `add column if not exists is_internal boolean not null default false`; **no** update grant. `CREATE OR REPLACE` both guards from the live body, adding one line each **inside their existing role check**: `new.is_internal := false;` (insert) and `new.is_internal := old.is_internal;` (update). Seed: `update public.profiles p set is_internal = true from auth.users u where u.id = p.id and (lower(u.email) ~ '<INTERNAL_EMAIL_REGEX from scripts/posthog/lib.cjs:16>' or lower(u.email) ~ '(@example\.com$\|@stashai-qa\.test$\|^simverify\|^aimmatrix)' or lower(u.email) ~ '@(stashai\|astraai)\.co\.uk$' or u.id in (<the 5 ids in adhoc-email/index.ts:41-47>))`. The header says to expect about 17 rows and gives the read-only count query. |
| `20260923100300_lifecycle_activation_real_expense.sql` | W10 | `pg_get_functiondef('public.get_lifecycle_cohort(timestamptz,boolean)'::regprocedure)`. Live: LANGUAGE sql, STABLE SECURITY DEFINER, `SET search_path TO ''`, `p_include_dormant boolean DEFAULT false`. | `create or replace function public.is_real_expense(p_type text, p_category text, p_is_sample boolean) returns boolean language sql immutable set search_path = '' as $$ select p_type = 'expense' and coalesce(p_category,'') not in ('Initial Setup','Adjustment','Manual Stash','Goal') and not coalesce(p_is_sample,false) $$;` with execute granted to `authenticated` and `service_role`. Then `DROP FUNCTION public.get_lifecycle_cohort(timestamptz, boolean);` and CREATE it from the **live** body with the same signature (including the DEFAULT), the same attributes, and the same columns plus `has_expense boolean` **last**. Every name is qualified. `has_expense := EXISTS (SELECT 1 FROM public.transactions tx WHERE tx.user_id = p.id AND public.is_real_expense(tx.type, tx.category, tx.is_sample))`. `activated := <has_expense expr> OR EXISTS (SELECT 1 FROM public.chat_history ch JOIN public.conversations c ON c.id = ch.conversation_id WHERE ch.user_id = p.id AND ch.role = 'user' AND c.persona = 'atlas')`. `email := CASE WHEN COALESCE(np.notify_lifecycle_email, true) AND u.email_confirmed_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.email_suppressions s WHERE s.email = lower(u.email::text)) THEN u.email::text END`. The final WHERE email disjunct adds `AND u.email_confirmed_at IS NOT NULL`. Re-apply `REVOKE ALL … FROM PUBLIC, anon, authenticated; GRANT EXECUTE … TO service_role;`. |
| `20260923100400_lifecycle_messages_email_class.sql` | W10 | `lifecycle_messages` columns, indexes, triggers (live: `id, user_id, touch_key, channel, sent_at`; UNIQUE `(user_id,touch_key,channel)`; no trigger) | Add `email_class text` (guarded CHECK `null or in ('marketing','transactional')`), `provider_message_id text`, `opened_at timestamptz`, `clicked_at timestamptz`. `public.lifecycle_message_email_class(p_touch_key text) returns text language sql immutable set search_path = ''`, returning `'transactional'` for exactly `emailPolicy.ts`'s keys and prefixes and `'marketing'` otherwise. BEFORE INSERT trigger `trg_lifecycle_messages_classify`: `if new.channel = 'email' and new.email_class is null then new.email_class := public.lifecycle_message_email_class(new.touch_key)`. This classifies rows written by functions that haven't been redeployed yet. Backfill existing email rows the same way. Indexes: `(user_id, channel, sent_at desc)` and partial `(provider_message_id) where provider_message_id is not null`. |
| `20260923100500_no_expense_backlog_cohort.sql` | W10 | none. Needs 100200 and 100300 applied. | `public.get_no_expense_backlog(p_now timestamptz) returns table(user_id uuid)`, sql stable SECURITY DEFINER, `set search_path to ''`, execute to `service_role` only. `FROM public.profiles p JOIN auth.users u ON u.id = p.id LEFT JOIN public.user_notification_prefs np ON np.user_id = p.id WHERE NOT coalesce(u.is_anonymous,false) AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL AND NOT p.is_internal AND coalesce(np.notify_lifecycle_email, true) AND NOT EXISTS (suppression) AND u.created_at <= p_now - interval '18 days' AND NOT EXISTS (SELECT 1 FROM public.transactions t WHERE t.user_id = p.id AND public.is_real_expense(t.type, t.category, t.is_sample)) ORDER BY p.id`. |

**Apply and deploy order (safe):**
1. `100000`, then deploy `gemini-proxy`.
2. `100100` and `100200`, any time.
3. **`100400`** (additive), then deploy `lifecycle-push`, `lifecycle-unsubscribe` and `resend-webhook`. The new catalog fails closed while `has_expense` is missing.
4. Then **`100300`**. Applying 100300 while the *old* lifecycle-push is live would start firing `d2_no_aha` and `email_d1_setup` at almost every new user.
5. `100500` before the backlog dry run.

---

## 8. Gate (W11 runs all of it; each item runs the parts for its files)
Never pipe a gate command into `tail` or `grep`: the pipe hides the real exit code.
```bash
cd /Users/ammad/Downloads/Projects/STASH_AI-uk-activation
BASE=<sha recorded by W0>
npx tsc --noEmit;            echo "tsc exit=$?"
npm run lint;                echo "lint exit=$?"
npx jest --silent;           echo "jest exit=$?"
npm run test:release;        echo "test:release exit=$?"
git diff --quiet $BASE -- package.json package-lock.json && echo "deps unchanged" || echo "DEPS CHANGED — revert"
git diff --name-only $BASE    # must be a subset of §4
command -v deno >/dev/null && for f in gemini-proxy lifecycle-push adhoc-email resend-webhook lifecycle-unsubscribe send-account-email; do deno check supabase/functions/$f/index.ts; echo "$f exit=$?"; done
```
Done means every command exits 0 **and** the W11 sim checks pass. Anything skipped or failing is reported with its output, not rounded up. The release-device checks in W4 and W7 remain owed to the user.

---

## 9. What the user must do or fire (in order)

| When | Action |
|---|---|
| 24 Sep | Review §2. **D1, D14, D15, D16 and D17 need your call**; D0, D7 and D9 too. |
| 24–25 Sep | Scanner test on real UK bank screenshots (Monzo, Starling, Revolut, Santander, HSBC, NatWest, Lloyds, Barclays, Nationwide) with a Pro test account on today's scanner. Also confirm which Gemini API tier the key is on and whether prompts are retained, because the onboarding privacy line promises the screenshots aren't kept. |
| After W9 | Apply `20260923100000`, check it by name in `supabase_migrations.schema_migrations`, **then** deploy `gemini-proxy`. **Hard gate:** the runbook's anonymous scan probe returns 200. Do not publish the OTA or submit 2.2.7 until it does. On a **spare** sim: a fresh onboarding scan works, and a second attempt shows "Type it instead" with no paywall. |
| After W4 and W8 | Apply `100100`. Run the read-only count of the is_internal seed rule (about 17 expected), then apply `100200`. |
| **27 or 29 Sep** (not the 28 or 30 Sep promo-expiry days), **before 1 Oct** | 1. Apply `100400`. 2. Deploy `lifecycle-push`, `lifecycle-unsubscribe` and `resend-webhook`. 3. Apply `100300`. 4. Run `select count(*) filter (where has_expense), count(*) from public.get_lifecycle_cohort(now(), false);`. This must happen before the promo ends, or no-expense users get the trial pitch from 1 Oct. |
| **1 Oct**, after the 30 Sep promo-expiry send | Redeploy the other gate users so they get the confirmed check and the cap: `adhoc-email, delete-user, finish-signup-email, notify-friend-request, notify-split-bill-invite, promo-announce-email, review-ask-email, revenuecat-webhook, send-account-email, splitbill-create, tips-announce-email, winback-monthly, winback-adhoc-7d, winback-feedback`. Rows they write before the redeploy are already classified by the 100400 trigger. |
| Same window | In Resend: subscribe the webhook to `email.clicked` (plus `email.opened` if you accept the pixel, D9) and turn on click tracking for the sending domain. |
| Same window | Deploy the marketing site (`log-today.html` plus the rewrites; **no AASA change**) from a copy outside git, because the `@gmial.com` author email makes `vercel --prod` hang. Check that `https://stashai.co.uk/log-today` shows the Open Stash button. |
| After W8 | `node scripts/posthog/mark-internal.mjs` (dry run), then `--apply`. `node scripts/posthog/setup.mjs --dry-run`, then apply, then `--verify`. Check that your own usage disappears from the dashboards. |
| 26 Sep | **OTA to runtime 2.2.6**, while `app.json` still says 2.2.6. Follow `docs/deploy/ota-safety.md` exactly: `npm run test:release`, then `npm run ota:prepare -- --platform ios` (do **not** source a local `.env`; production values come from EAS). Test the candidate on a compatible **release device**: quiet permission with no pop-up; no Photos or tracking prompt in onboarding; the 8:30pm reminder arrives; tapping it from a killed app minutes later opens quick add or the scanner; declining the full prompt after quiet permission shows the banner from day 3. Then run the exact `npm run ota:publish -- <dir> "<msg>"` that prepare printed. |
| **Submit by 26–27 Sep** | **Native 2.2.7** via `/ship` from the same commit (version bump in its own commit, after the OTA), so fresh installs from 1 Oct get the new first session (§0.1). ASC needs your login for "Submit for Review". Decide D0 before building. |
| 1 Oct | JSMCC starts. Watch `onboarding_step_viewed` (v6), `onboarding_spends_saved`, `logging_reminder_set` and `notification_opened`. |
| 8 Oct | Backlog dry run: run `scripts/lifecycle/no-expense-backlog.sql` as-is (`dry_run: true`) and review `would_send` and `sample_copy` (about 197 expected). |
| **9 Oct** (D7) | Flip `dry_run` to `false` in each chunk and send. Check with `select count(*) from lifecycle_messages where touch_key = 'adhoc:no_expense_backlog:2026-10';`. |
| 13 Oct | Run `scripts/metrics/uk_activation_week1.sql` through MCP: the first read of the number for UK sign-ups, by source. |
| When 2.2.7 is the minimum build | Add `"/log-today", "/log-today/*"` to the AASA file and redeploy the site, so email links open the app directly. |

**Not built on purpose** (so nobody builds it by accident): the Phase 4 Home redesign (only the plan card's unit changes), skipping the reminder on days already logged, a server kill switch on `*-auth-url`, renaming Profile "Connected accounts", Atlas chat coach marks, `?src=` and university links (D6), Android.

---

## Appendix A: review findings rejected or adopted differently
- **One-prompt-per-session coordinator (B#4): rejected.** Each auto prompt already re-checks `hasBlockingDashboardModal()` / `deferSecondaryPrompts()` when its timer fires, and skips while another is up (index.tsx l1105–1108, l1580, l1606+). Only one opens per mount. The real day-3 surprise (Pro welcome) is retired instead (D5).
- **Gate on the later of `created_at` and onboarding completion (B#4): rejected.** It only matters for the 55 stale half-onboarded accounts, and it would make the synchronous hook async.
- **Remove the Welcome goal question (B#11): rejected.** PLAN step 1 is "Welcome." The goal rows are a single tap, and once the `aside` budget seeding is gone they only change the money H1.
- **Seed active days for existing users (A#18): rejected.** It under-asks for 5 active days after the OTA, which is the safe direction.
- **Returning users' onboarding spends dropped (A#33): accepted as designed.** `savePlan` never writes onboarding answers onto a completed account (l63–66); the spends follow the same rule as the balance.
- **Credit health and giveaway OB copy (B#20): not changed.** Both sit behind flags that are off.
- **Starting Balance shows a number the user never typed (B#21): partly adopted.** The row is backdated so it sorts before the spends. The amount itself follows D1-A.
- **Banner stacking with PromoBanner (B#23): not changed.** The promo banner only shows to pre-1-Oct accounts, and its phases end in early October.
- **D8 "classify the welcome as transactional" (B#24): not adopted.** The welcome goes out under marketing rules (consent plus unsubscribe) and is simply cap-exempt.
- **Draft items deleted:**
  - `markFreeScanUsed` and `markFreeScansExhausted`, plus the proxy's `free_scan` response field (replaced by `refreshScanAllowance`).
  - The `denied` picker state (no permission request any more).
  - The "Stop and type it instead" link (A#17/B#8).
  - Deleting `scheduleDailyCheckInReminder` and the Home-focus default reminder (B#5 → D4).
  - The welcome email `ctaPath` change and the `/log-today` AASA entry (B#15).
  - The node backlog script (A#14; `adhoc-email` only accepts `public.cron_bearer`, so it's SQL now).
  - `has_expense_now` in adhoc dry runs (A#13; ids are computed in the sending statement).
  - AppsFlyer OneLink capture, `lib/acquisition.ts` and the `profiles_acquisition` migration (B#19 → D6).
  - The payments StepHeader step.

### A.2 Build deviations and open questions, recorded at integration (W11, 23 Sep)
Each item's commit message has the detail. "Beyond spec" means added, not contradicting it.

**Open questions for the user** (also in the runbook, `docs/deploy/uk-activation-2026-09.md` §0.1):
- **N1, ship blocker for 2.2.7 (W8/D16).** The ATT prompt is gone, but `app.json` still declares tracking (`NSPrivacyTracking: true`, the AppsFlyer `NSPrivacyTrackingDomains`, `NSUserTrackingUsageDescription`) and `app.config.js` still loads `expo-tracking-transparency`. On iOS 17+ requests to declared tracking domains are blocked without ATT, so AppsFlyer attribution from new installs is expected to stop (2.2.6 binaries too, once the OTA lands), and declaring tracking without asking is a common App Review rejection. Either stop declaring tracking in 2.2.7 or undo D16. `appsflyerNativeGuard.test.ts` fails as soon as `app.json` is past 2.2.6 until one is done. Not fixed here: native config and privacy answers are a product call.
- **N2 (W5).** Plan accounts keep the runway card and the Home Screen widget tip under the plan card (W5 reverted its own `!planHomeReady` gates: out of scope, and they hid every number when the plan read failed). "One number for plan accounts" is a new decision.
- **N3 (W3).** A free account's quick add and log sheet still show the receipt scan card, which opens the paywall (receipt scanning stays Pro on the server), next to the free bank-app screenshot scan. W3 kept it as specified; keep or remove is the user's call.
- **N4.** Sign-off on the W4 and W6 departures below.

**W1 (onboarding data):**
- Undated scan rows reach review dated today and can be unticked (dropping them lost the free scan on a screenshot with no visible "Today" header). `consumed` = the scan returned at least one row (§5.7).
- A spend's `created_at` is local noon or now, whichever is earlier (never in the future). Repeated spend ids keep the first row; `spendIdsSent` keeps the newest 200. Beyond spec.
- `lib/scanTransactions.ts` exports `deletePickerCacheCopies` for W2's abandoned picks.

**W2 (onboarding UI), beyond spec:** a run token drops a half-started scan when the student leaves the spend step (the picker never opens over another step; abandoned screenshots are deleted); a scan that cannot start says "We couldn't start the scan…"; the review sheet closes only through Add or None of these; typed amounts are judged after penny rounding; `runSave` counts, activates and bumps the streak only for spends `savePlan` wrote. HowSheet is one sum ending on the daily number.

**W3 (scanner access):**
- `?from=log`: the hand-off to quick add re-arms whenever the pick step is back on screen. `PRO_REQUIRED` from the server on the log path opens the paywall with the quick-add hand-off behind it (an explicit scan attempt, per §6 W3), never the lock card.
- The scanner keeps a local ceiling on free scans from what the scan itself proved, so a failed re-read can't bring back "Scan more" or "1 free scan left". Quick add and the log sheet read the cached allowance on each open before the live read.
- The done step's exit says "Close", never "Done".

**W4 (reminders), departures from §6 W4.1/W4.6/W4.7 for sign-off:**
- `ReminderStep` finishes at once, tracked `skipped`, for an account past its first days (a returning user whose `savePlan` returned false, D4), one with a reminder already stored on this device, or an anonymous session (an anonymous id must never own a reminder or a push token).
- `ReminderStep` registers the push token as soon as the device can deliver (quiet), so a quiet user who taps "Not now" is in `push_tokens` for `d1_log`.
- `restoreLoggingReminder` does not send `logging_reminder_set` (Home calls it on every focus; the event counts choices only). §5.9 routes the restore through `saveLoggingReminder`.
- The settings screen's Save only saves: no quiet → full OS ask on Save (a "Don't Allow" there turned a working quiet reminder into denied). Denied shows "Notifications are off for Stash" with one Open Settings button.
- A push token is registered only when the session user exists, is not anonymous and is the id being registered.
- `app/(auth)/onboarding.tsx` wraps the step in a top-edge-only SafeAreaView (PlanFooter pads the bottom).

**W5 (Home and first days):**
- Beyond D5: the dashboard edit hint and hero-colour hint also wait out the first days. A refresh never opens the paywall (`fetchAIWhisper` used to pop ProPaywallModal on a free account's first logged spend through the realtime listener); only the "Upgrade to Pro" tap does. In the first days the daily-cap branch keeps the insight instead of the upsell.
- The coach walkthrough follows the spec guard (only the hero arms it, never in the first days; arming consumes the trigger).
- `readNotificationAsk()` splits 'ask' / 'settings' / 'on': the pre-prompt runs on 'ask' (including Android 13+'s never-asked `denied` with `canAskAgain`), the reminders-off banner on 'settings'.
- `ProWelcomeHost`: the first-days retire is unconditional, written locally first, latched per account.
- Three test files outside §4: `aiWhisperRefreshPaywall.test.tsx`, `homeFirstDaysGuards.test.ts`, `proWelcomeHostFirstDays.test.tsx` (new tests only).

**W6 (Open Banking hidden):**
- Kept the pre-expiry note "Bank sync ends {date}." while the consent is still live (§6 W6 step 5 would say "has ended" early). Needs sign-off.
- The sync icon hides once the consent has lapsed; a sync that hits a lapsed consent shows "Bank sync has ended…". The FAQ question "Do I need to link my bank?" became "Does Stash need access to my bank?" (same answer).

**W7 (app root and taps):**
- Quick add and quick subscription render inside `BiometricVault` and show only while it is unlocked (the overlay used to draw over "Vault Locked", giving a working expense form without Face ID after a reminder tap).
- Taps with no real user are held until sign-in (action taps and logging reminders; a reminder opens only for its own account). Server pushes wait only while the launch restores the session and are dropped once it settles signed out. Held taps expire after 30 minutes.
- `lib/usernameGate.ts` keeps the spec contract; the root layout also waits for a server read that confirms there is no username (38 legacy accounts have one that a cache-answered launch never reads).
- `/log-today` goes Home with `router.dismissTo('/(tabs)')`, then pushes the scanner or opens quick add.

**W8 (analytics and attribution):**
- Migration 100200 also creates `public.is_internal_email()` (execute revoked from clients) and `trg_mark_internal_account` on **`auth.users`** (AFTER INSERT OR UPDATE OF email, SECURITY DEFINER, errors swallowed), so new QA/sim accounts are flagged at sign-up instead of by re-running the seed. §7 specified the seed only.
- Metric baseline: no internal rule reproduces the spec's 27 UK sign-ups; the full rule gives 26 / 1 / 3.8%. Compare later reads against that.
- `requestTrackingPermission` is kept, uncalled, so undoing D16 is one line. See N1 for the native config.
- `syncAnalyticsTraits` sets nothing unless the session still belongs to `userId` after the profile read. `CreatorPromoCard` records a claim found on load as seen and no longer re-reads before a redeem (after a failed load, re-entering an existing code is reported once).

**W9 (server free scan):**
- Refund rule: a scan is refunded when no row survives the app's own parser (`countUsableScanRows` mirrors `lib/scanParsing.ts`), not only when `transactions.length <= 0`. Guarded by parity tests.
- When the `ai:scan:free:month` loop cap trips, the scan stays spent and the answer is 402 `free_scan_used` (the spec refunded and returned the helper's 429 with Retry-After 60 on a 30-day window). Only a limiter outage (503) refunds.
- `get_free_scan_allowance` returns `(0, cap, 0)` for an account with no profiles row (the rule `consume_free_scan` fails closed on).
- The Atlas free-scan and 8:30pm-reminder facts are unconditional, as specified. Trade-off: until the OTA or 2.2.7 reaches them, users on older binaries hear Atlas describe a free scan their app still paywalls.

**W10 (server lifecycle):**
- `email_d7_invite` runs 264–312h and needs `has_expense` (at 168–216h the day-3 email's 7-day cap made it unreachable, and its "nice work this week" copy is only true for loggers).
- `email_d14_winback` copy is a first-log ask (CTA `/log-today`); after 100300 its audience has logged nothing, so "Atlas noticed a few things in your spending" was false. Its 7 locale entries are dropped (English fallback).
- The backlog SQL chunks by fixed `user_id` ranges (uuid quarters), with per-chunk counts that must be ≤ 100 and no `limit`, instead of OFFSET pages over a live list.
- A failed suppression, consent or once lookup is `send_failed` (releases the lifecycle claim), not `suppressed` / `opted_out`. The pre-send decisions live in the pure `runPreSendChecks` (`emailPolicy.ts`).
- The retired drip keys `email_welcome` and `email_d1_setup` are cap-exempt, so sign-ups from before the deploy still get their day-3 email.
- `log-today.html` has no `apple-itunes-app` meta (its Smart App Banner was a second open-app action that skipped `/log-today`).

**W11 (integration):**
- The five modules are registered after `RELEASE_CHECK_TRANSLATIONS`, last in the merge, so nothing overrides them. None of their keys existed in the table before (checked 23 Sep), so registration changes no existing screen's text. `i18nModuleCollisions.test.ts` also asserts every module is registered and not overridden.
- `deno check` ran with Deno 1.30.3 (`/Users/ammad/.supabase/deno`), which needs `--unstable` for `Deno.serve`. The five changed entrypoints pass. Of the other functions that import `_shared/email.ts`, `notify-split-bill-invite` (TS2345, `sound: string` vs `'default'`) and `splitbill-create` (TS7034/TS7005, implicit-any `ctx`) fail with the identical error set on `599c205c`; their files are unchanged. The W10 README's step-0 note now records the run.
- The §6 W11 sim checks were not run: each one needs a new account or a sign-in on a simulator that writes to the prod database. They are owed, listed in the runbook.

### A.3 Cross-review round 1 (W11, 23 Sep): behaviour changed after the build
Fixed on the branch; everything below supersedes the matching text above.
- **Migration 100300 is now `20260923100450_lifecycle_activation_real_expense`** (same SQL plus `AND NOT p.is_internal`), so it sorts after 100400. Read "100300" above as 100450. Its cohort leaves out internal accounts, as 100200's column comment promises.
- **Lifecycle catalog:** `d1_audit` needs `is_pro` as well as `has_expense` (a free account's audit tab is an upgrade card, D5); `d6_checkin`, `d8_winback` and `inactive_21d` need `has_expense` (their copy assumes spending). `email_d3_trial` copy talks about the daily number and logging, with no Solon and no "free audit"; its 7 locale entries are dropped (English until re-translated). `email_d14_winback` keeps the site-home CTA until 2.2.7 is the minimum build (runbook §8).
- **Email gate:** a claim kept without a send (suppressed, opted out, unconfirmed, unsendable) gets `email_class = NULL`, so it neither holds the 7-day cap nor counts as a send. A missing `email_class` column reads as "not capped" (logged), not `send_failed`. The adhoc-email dry run also reports `opted_out` and `would_be_capped`.
- **Free scan, server:** the per-IP cap covers every non-Pro free scan (not only anonymous), reads the Cloudflare client IP (`_shared/clientIp.ts`, never the first XFF hop), keys on a salted hash, and is 6/min + 120/hour (was 40/hour). The 5-per-30-days refund-loop bucket is unchanged. Runbook N6 asks the founder to confirm the numbers.
- **Free scan, client:** a missing `get_free_scan_allowance` (before 100000, or after its rollback) reads and caches as 0 left; a 402 on the scanner caches 0 at once; the cache is trusted for 7 days. Picker and camera cache copies are deleted on every path, in the full scanner as well as onboarding, including read failures and assets past the 6-image limit.
- **Onboarding:** scanned rows under review are written to the draft at once (`pendingSpendRows`, no image data) and a resumed draft reopens the review. A legacy v1 draft's `budgetText` / `buildBudget` are dropped unless the budget builder produced them (`categoryBudget`). The reminder step's "none" heading is a question ("Want a reminder at {time} to log today?"). The privacy line says the AI reads the payments and that the category is kept too. The busy-scan copy no longer promises "a minute".
- **Reminders:** Home sets up the sign-up default reminder for a first-days account with none stored (an app killed on the reminder step), stamps What's New seen in the first days, and re-sends the stored reminder time to the profile. The streak nudge's tap goes to the log-entry target.
- **Active days:** counted per user id, and an account created 14+ days ago that is activated on the install is past the 5-day gate (the counter only starts with this build).
- **Anonymous onboarding session:** it never redeems or claims a referral, and the income-mode provider never identifies it to PostHog or AppsFlyer.
- **Quick add under the vault:** a vault re-lock suspends the quick-add and quick-subscription sheets instead of closing them, so a typed draft survives Face ID.
- **Analytics:** `onboarding_started`, `onboarding_completed`, `onboarding_step_completed` and `onboarding_money_sources_selected` carry `flow_version`.
- **Measurement:** `scripts/metrics/lifecycle_message_effect.sql` (sent / opened / clicked / logged within 48h, per touch, channel and market); the webhook's event mapping is `_shared/emailEngagement.ts` with jest coverage; the PGlite smoke now also executes 100450 and 100500.

### A.4 Cross-review round 2 (W11, 23 Sep): behaviour changed after round 1
Fixed on the branch; supersedes the matching text above.
- **D16 (no tracking prompt) follows the binary.** `lib/appsflyer.ts` asks for tracking only on a binary at or below `LAST_TRACKING_DECLARED_NATIVE_VERSION` (`2.2.6`, read from `expo-application`'s native version), whose config declares tracking; from 2.2.7 it never asks. 2.2.7 must drop `NSUserTrackingUsageDescription`, `NSPrivacyTracking`, `NSPrivacyTrackingDomains` and the `expo-tracking-transparency` plugin (runbook 4.2); `appsflyerNativeGuard` fails until it does.
- **Face ID vault:** the default lock (never chosen in Profile) waits out onboarding and the first 72h (`lib/vaultLockPolicy.ts`): no "Unlock Stash AI" prompt or lock card on the save or reminder step or in front of a first-week reminder tap. An explicit choice in Profile still wins.
- **Username after D17:** an invite or referral share with no username opens a "Pick a username" sheet (`lib/usernamePrompt.ts`, `components/UsernamePromptHost.tsx`) and carries on with the share once it is saved.
- **Reminder step:** it skips only when `savePlan` wrote nothing (the account was already onboarded) or a reminder is stored, never on account age; the ask counts against Home's pre-prompt budget only once answered.
- **Notification permission:** Android 13+ "denied" with `canAskAgain` is `none` (the OS dialog can still show). Quiet (provisional) permission covers amount-free notifications only; payday, bank-transaction, Solon-flag and budget notifications, and the weekly summary's numbers, need full permission. Home registers the push token when quiet permission first arrives there. The cohort's `has_push` is false for `notification_state = 'denied'`.
- **Free scan, server:** the per-IP limit runs after `consume_free_scan` (refunded when over), and an IPv6 address counts as its /64.
- **Copy:** `d1_log` says "Log what you spent." (quick add dates an entry now, so "yesterday" was wrong). The spend step's privacy line says Stash doesn't keep the screenshots (only the picker's copies are deleted; the originals stay in Photos). The camera and the bank-statement import delete every cached copy they drop.
- **Lifecycle:** `email_d3_no_log` links to `/log-today` only for accounts created from `LOG_TODAY_ROUTE_SIGNUPS_FROM` (the OTA plus two days); older ones get the site home. lifecycle-push has a `dry_run` mode, used by the runbook before the cron is re-enabled. The 100400 backfill runs on the first apply only. `log-today.html` never jumps to the App Store by itself and shows a note on desktop. The adhoc dry run lists ids, not addresses.
- **Anonymous onboarding session:** no RevenueCat customer, last-active stamp or timezone write. A retention job for these users is not built (runbook, owed).
- **Measurement:** `market_device` super property on every event (device market, set at launch); `acquisition_source = referral` set once on a granted referral; the week-1 SQL has a per-creator-code statement; `scripts/metrics/reminder_setup.sql` reads Phase 2's reminder share.

### A.5 Verification round (W11, 23 Sep): behaviour changed after round 2
Fixed on the branch; supersedes the matching text above.
- **Merged with `main` at `6ce968b6`** (the app-switcher privacy cover). The cover follows the lock policy: no cover while the lock does not apply, so none during a quiet start with the default lock.
- **Notification permission:** subscription, free-trial and bill reminders show a merchant, an amount and an account name, so they need full permission too (`areNotificationsEnabled` / `requestNotificationPermissions` are full-only). This reverses W4's "quiet counts as allowed" for these three; Home's once-per-session reschedule picks them up after a yes.
- **Face ID vault:** `useInFirstDays` answers a new account in the render that first sees it, so a new sign-up's vault mounts unlocked (no lock card flash). `refreshProfile` keeps the current profile when its read fails, instead of reading it as "not onboarded" (which bounced a finished account into onboarding and turned off the vault's re-lock). Profile → App & security shows what the vault does: the default lock reads Off during the quiet start, with "Turns on by itself after your first 3 days."
- **`log-today.html`:** iPadOS (a Mac user agent with touch) counts as a phone, so iPad users get the Open button.
- **Runbook:** every free-path demote pauses the promo top-up cron (it re-promotes a demoted row within 10 minutes); 100450 is applied only after a lifecycle-push preview answered `dry_run: true`.

## Appendix B: D6 design, if the user's OneLink test attributes an install with tracking denied
- AppsFlyer OneLink per university (`deep_link_value=uni`, `deep_link_sub1=<slug>`). Extend the `AppsFlyerSdk` type (`lib/appsflyer.ts:67-77`) with `registerConversionListener` and `registerDeepLinkListener`, and register them between `init` (l177) and `registerSessionReadyListener` (l191).
- Persist a first touch in AsyncStorage `acquisition:first_touch_v1` (first write wins).
- A migration adds `profiles.acquisition_source` (CHECK `in ('uni','paid')`), `acquisition_ref` (≤ 64 chars) and `acquisition_captured_at`, with a column update grant. The client writes once, with `.update(...).eq('id', uid).is('acquisition_source', null)`.
- The metric's source CASE adds `p.acquisition_source` between creator and referral.