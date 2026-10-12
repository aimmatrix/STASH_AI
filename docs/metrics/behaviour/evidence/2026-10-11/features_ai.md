# Behaviour intelligence audit: feature matrix, exposure and AI surfaces

Scope: feature registry vs routes, eligibility/visibility gates, exposure/open/start/complete/fail events for the
listed surfaces, AI telemetry, onboarding and activation.
Code read ONLY from `the behaviour-intel worktree` (origin/main f1dcad5b, clean).
All paths below are repo-relative to that worktree. No PostHog / Supabase queries were run in this phase, so every
number about real usage is a lead from the dated 2026-10-09 audit, not re-verified.

Legend
- **[V]** verified in code (path:line cited)
- **[I]** inferred (reasoning from code, not observed at runtime or in data)
- "missing data" = the app never records it; "no observed use" = recorded but nobody did it (data question);
  "feature unavailable" = the surface is switched off or gated so users cannot reach it.

Helper scripts I wrote (scratchpad only): `routes.js` (route → feature resolver mirror), `methods.js`
(Analytics builder → event name), `event_sites.tsv`, `direct_track.txt`.

---

## 1. Feature registry vs routes

### 1.1 How the registry works [V]
- `lib/analyticsFeatures.json` holds `areas`, `features`, `events` (event → feature) and `screens` (prefix rules) plus
  `screensIgnored` (`lib/analyticsFeatures.json:685-691`).
- `track()` stamps `feature` + `feature_area` on every custom event (`lib/analytics.ts:120-129`), and `screen()` stamps
  them on every `$screen` (`lib/analytics.ts:143-160`, using `screenFeatureProps(normalizeScreenPath(pathname))`).
- Longest-prefix matching; rules ending `-` or `/` are open prefixes (`lib/analyticsFeatures.ts:27-62`).
- Dashboards resolve feature with the same registry in HogQL: property `feature` first, then the event map, then the
  `$screen_name` prefix, then `other` (`scripts/posthog/lib.cjs:150-159`).

### 1.2 What the jest guard enforces (`__tests__/analyticsFeatures.test.ts`) [V]
- Every literal `track('x')` / `posthog.capture('x')` in `lib|app|components|hooks` is registered (`:54`, `:109-112`).
  `context/` and `utils/` are NOT scanned (`:35`).
- No stale mapping: every registered event appears as a literal somewhere, except SDK lifecycle events and an
  allowlist of "dynamic" events (`:118-145`).
- No direct `posthog.capture` outside `lib/analytics.ts` (`:147-149`).
- Every `app/**/*.tsx` route (groups stripped, `index` → parent) resolves to a feature or is in `screensIgnored`
  (`:73-88`, `:156-160`). `.ts` route files (e.g. `app/+native-intent.ts`) are skipped.

Gaps in the guard [V]:
1. **Dead builders are invisible to the stale check.** The literal event name lives inside `lib/analytics.ts`, which
   is itself scanned, so a builder nobody calls still counts as "captured somewhere". Builders with zero callers in
   my scope: `onboardingMoneySourcesSelected` (`lib/analytics.ts:226`), `onboardingLoginExit` (`:248`),
   `onboardingAskAtlas` (`:813`), `onboardingAtlasAutostart` (`:818`), `onboardingAffordabilityAutostart` (`:824`),
   `budgetViewed` (`:834`), `auditViewed` (`:835`), `smartImportCompleted` (`:867`), `subscriptionCancelled` (`:735`),
   `goalCoachFeedback` (`:1219`), plus the plain `activated`/`signUp` builders (`:288`, `:208`) which are superseded by
   the direct-capture helpers (`:1247-1298`). (Callers searched across app/components/hooks/lib/context.)
2. **`feature_nudge_shown` is a stale mapping masked by the allowlist.** It is in `DYNAMIC_EVENTS`
   (`__tests__/analyticsFeatures.test.ts:136`) and the registry (`lib/analyticsFeatures.json:368`), but nothing emits it:
   `lib/featureNudges.ts` has no track/capture, and the only dynamic emitter is `components/CoachMarks.tsx:392,423`,
   which only produces `atlas_*_coachmark_*`.
3. The route test checks file-path placeholders (`/shopping-lists/[id]`), not runtime paths. The rule
   `["/shopping-lists/[id]", ...]` (`lib/analyticsFeatures.json:648-651`) can never match a real pathname
   (`normalizeScreenPath` turns ids into `:id`, `lib/screenTimer.ts:49-72`); it is harmless only because `/shopping-lists`
   catches it.

### 1.3 Route → feature table [V] (computed by mirroring `featureForScreen`)
All 131 `.tsx` routes resolve (no unmapped route, no rule that matches no file, no ignored entry without a file).
Semantic problems in scope:

| Route (file) | Resolves to | Problem |
|---|---|---|
| `/spending` (`app/(tabs)/spending.tsx:233`, the **Pots** screen: `fetchPots` `:273`, Home pots card `app/(tabs)/index.tsx:3806`) | `budgets` (`lib/analyticsFeatures.json:448-451`) | Pots screen reach is booked to Budgets; pot events go to `pots`. |
| `/two` (`app/(tabs)/two.tsx:1-8`, a redirect to `/(tabs)/chat`) | `budgets` (`:452-455`) | A redirect emits a `$screen` booked as budgets. |
| `/simulator` (`app/simulator.tsx`, Gemini `simulate` via `lib/simulator.ts:304-305`; entry `app/(tabs)/chat.tsx:384-387`) | `budgets` (`:628-631`) | An AI surface counted in `core`, not `ai`. |
| `/goal-chat/[id]` (group chat that summons @atlas/@solon, `app/goal-chat/[id].tsx:715-735`) | `goals` (`:540-543`) | AI summons booked to `save`. |
| `/region-tax-chat` (AI tax chat) | `tax` (`:612-615`) | AI surface in `help`; and the route is switched off (see 2.1). |
| `/profile/atlas-memory` | `profile` (`/profile` rule `:444-447`) | Atlas memory settings booked to settings. |
| `/net-worth` | `bank_linking` (`:576-579`) | Net worth reach shows as "bank linking" while Open Banking is off (`app.config.js:77`). |
| `/solon-bench` (`app/solon-bench.tsx:61-66`, `__DEV__` only, Redirect `/` in release) | `solon_voice` via `/solon-` (`:640-643`) | Dev route not in `screensIgnored`; a prod deep link would add solon_voice reach. |
| `/money-plan` ("Your money dates", `app/money-plan.tsx:1-6`) | `calendar` (`:376-379`) | OK semantically; noted because "budgets/planning" users may expect it under budgets. |
| `/pro-welcome-preview` | ignored | NOT `__DEV__`-gated (`app/pro-welcome-preview.tsx:10-30`), reachable by deep link; emits no custom events (it uses `ProWelcomeModal` directly, not `ProWelcomeHost` where `pro_welcome_shown` lives, `components/pro/ProWelcomeHost.tsx:170`). |
| `/dev-budget-stress`, `/dev-shopping-stress` | ignored | `__DEV__`-gated with Redirect (`app/dev-budget-stress.tsx:50`, `app/dev-shopping-stress.tsx:22`). OK. |
| finexer routes | n/a | `app/finexer-*.tsx` exist only as untracked files in the stale STASH_AI-main checkout; absent from origin/main. |

Event-level mis-bookings that matter for dashboards [V]:
- `copy_mode_active` → `budgets` (`lib/analyticsFeatures.json:135`), fired once per income-mode resolution for every
  signed-in user (`hooks/useIncomeMode.ts:151-159`). Budgets reach therefore approaches "all active users".
- `uk_tax_card_hidden` → `tax` (`:322`), fired for non-UK users who had seen the card (`app/(tabs)/index.tsx:893-901`),
  while the tax feature itself is unavailable (`lib/featureGates.ts:26-33`, `app.config.js:104`).
- `coach_style_set`, `coach_style_prompt_shown`, `notif_preprompt_*` → `profile` (`:82-85`, `:341-343`): Solon tone and
  notification prompts land in settings.

### 1.4 Events emitted from outside this repo [I]
The 2026-10-09 audit lists `lab_*` events (lab_swipe, lab_step_viewed, lab_flow_started …) in project 156279
(`STASH_AI-main/docs/audits/full-system-audit-2026-10-09/REPORT.md:1348`). Nothing in this worktree emits them
(repo-wide grep incl. git history: no hits). Some other client writes to the same project; those rows resolve to
`other` and land in the "Unmapped events" tile (`scripts/posthog/setup.mjs:514-516`). Needs a data check.

---

## 2. Eligibility / visibility gates and exposure coverage

### 2.1 Gate mechanisms [V]
- **Build-time flags (OTA-flippable)** in `app.config.js:76-118` read by `lib/featureFlags.ts:94-139`. Production values:
  `openBanking/bankLinking/enableBanking/saltEdge/plaid=false`, `summerChallenge=false`, `giveaway=false`,
  `offThesisFeatures=false`, `unprovenNav=false`, `swipeOnboarding=true` unless `STASH_SWIPE_ONBOARDING=0`.
- **Off-thesis gate** (`lib/featureGates.ts:26-54`): tax, complaints, creditHealth, summerChallenge, debtHelp,
  openBanking render `<FeatureUnavailable/>` (`components/FeatureUnavailable.tsx:17-48`). Routes that do so:
  `app/region-tax-chat.tsx:731`, `app/region-tax.tsx`, `app/uk-tax.tsx`, `app/complaints/*`, `app/credit-health.tsx`,
  `app/debt-help.tsx`, `app/summer/*`, bank provider connect/callback routes.
  `FeatureUnavailable` emits no event, so a deep link lands as a `$screen` stamped with the feature
  (e.g. `tax`) although the user saw "taking a break". **Feature unavailable is indistinguishable from use.**
- **Unproven-nav gate** (`lib/featureGates.ts:36-61`): family, moneyPersonality, autoSave hidden from nav; splitBill,
  getMoney, pots always shown (`:59`).
- **Native-version gate for Home**: Focused Home only on native binary ≥ 2.3.3 (`lib/homeFocused.ts:11-54`), read from
  `expo-application` not the JS bundle. Home slot events only exist on that variant
  (`app/(tabs)/index.tsx:2519`, `:2566`). No event or super property says which Home variant a user saw (grep for
  `focused_home|home_variant`: none).
- **Pro / quota gates**: `canUseAtlas` (5 free Atlas messages per rolling window, `lib/subscription.ts:681-755`),
  `canUseSolonCall` (`:789`), `canCreateNewConversation` (`:821`), `FREE_LIMITS` pots 3 / goals 3 (`:1138-1173`),
  sub-goals and full group-chat history Pro-only (`:1185-1199`), `canCreateChallenge` (`app/challenges/new.tsx:135`,
  `app/challenges/index.tsx:54`), `ProGate` wrappers (net worth `app/net-worth.tsx:287`, runway history
  `app/runway.tsx:352-372`, region-tax-chat `app/region-tax-chat.tsx:11`). `ProGate` fires `pro_gate_viewed` once per
  mount for non-Pro (`components/ProGate.tsx:57-61`), with `gated_feature = featureKey ?? feature ?? title`
  (`:55`), so a caller without `featureKey` sends a display title.
- **First-days quiet period** (`inQuietDays`, `app/(tabs)/index.tsx:537`; AIWhisper `inFirstDays`
  `components/AIWhisper.tsx:278`) suppresses several prompts.
- **Region / market**: `market` person property after sign-in and `market_device` super property at launch
  (`lib/analyticsTraits.ts:86-125`). Not a feature gate in scope except the tax set.
- **PostHog feature flags / remote config**: not used for features. `isFeatureEnabled/getFeatureFlag` appear only in
  the no-op client (`lib/posthog.ts:49-51`); `app_config` is read only for update prompts
  (`lib/appUpdate.ts`, `lib/softUpdatePrompt.ts`, `components/UpdateAvailableBanner.tsx`).
- **Eligibility state on events** [V]: no `is_pro`, flag set, Home variant or quota state is registered as a super or
  person property (`setPersonProps` callers: `lib/analyticsTraits.ts:96`, `lib/notificationPermission.ts:179`,
  `lib/installAttributionCapture.ts:129`; identify sets only `first_seen_at` / `income_mode`,
  `context/AuthContext.tsx:271-273`, `lib/analytics.ts:81-94`). Only individual events carry `isPro`/`is_pro`
  (`atlas_message_sent`, `affordability_check`). Exposure denominators ("who was eligible") cannot be computed.

### 2.2 Screen tracking and retained tabs [V]
- `$screen` is manual and pathname-driven (`app/_layout.tsx:1170-1184`); SDK screen autocapture is off
  (`lib/posthogAutocapture.ts:5-6`). A hidden-but-mounted tab cannot emit `$screen` because only the visible pathname
  is tracked.
- A resumed app re-sends the current screen with `resumed: true` (`app/_layout.tsx:1193-1207`). Dashboards do not
  filter `resumed` (`scripts/posthog/lib.cjs:133-135`, `:313-331`), so leaving the app on `/solon-transcripts` and
  reopening it counts as Solon voice use.
- Tabs use default bottom-tab behaviour (no `lazy`, `freezeOnBlur`, `unmountOnBlur` options,
  `app/(tabs)/_layout.tsx:26-130`), so Home and Chat stay mounted after their first visit [I: React Navigation default].
- Custom impression events on retained tabs:
  - Focus-guarded (check `isFocusedRef` + `AppState`): `scan_gift_shown` (`app/(tabs)/index.tsx:1603-1609`),
    `feature_tour_shown` (`:1063-1068`), `whats_new_shown` (`:1086-1091`), `weekly_sts_intro_shown` (`:2305-2311`).
  - **Not focus-guarded**: `roast_prompt_shown` (`:1508-1517`, 1.8 s timer), `coach_style_prompt_shown`
    (`:1559-1565`), `notif_preprompt_shown` (`:1398-1405`), `pmf_survey_shown` (`:1215-1231`), `home_slot_shown`
    (`:2611-2624`; `slotEnabled` uses `focusedHome`, which is the **design-variant flag**, not navigation focus,
    `:2519`, `:2566`), card impressions inside Home (`friend_request_card_shown`
    `components/dashboard/FriendRequestHomeCard.tsx:118-124`, `reminders_off_banner_shown`
    `components/dashboard/RemindersOffBanner.tsx:157-161`, `habit_change_shown` `components/HabitChangeCard.tsx:76-77`,
    `budget_rebalance_shown` `components/BudgetRebalanceCard.tsx:181-184`, `runway_widget_viewed`
    `components/RunwayWidget.tsx:124-130`, `first_wins_card_shown` `components/FirstWinsCard.tsx:204-209`,
    `aha_cta_shown` `components/AIWhisper.tsx:280-290`). [I] These can fire while Home is not the visible screen if
    their data resolves or changes after the user navigates away.
  - Chat tab: `solon_free_call_badge_shown` once per mount, not per focus (`app/(tabs)/chat.tsx:336-349`).
- `dashboard_viewed` fires on every Home focus (`app/(tabs)/index.tsx:1749`), including returns from pushed screens,
  but not on app resume; it is not the same count as `$screen /`.

### 2.3 Dedupe of exposure events [V]
| Event | Dedupe scope | Evidence |
|---|---|---|
| `home_slot_shown` | once per candidate per Home mount (`slotFiredRef` Set) | `app/(tabs)/index.tsx:2545`, `:2619-2623` |
| `home_slot_dismissed` | no dedupe; two meanings: user X (`:2626-2630`) and automatic loss of eligibility (`:2613-2617`) | same |
| `aha_cta_shown` | once per **install** (`@stashai:aha_cta_shown_v1`, not user-scoped) | `components/AIWhisper.tsx:87`, `:280-290` |
| `roast_prompt_shown`, `coach_style_prompt_shown` | once per user per device (AsyncStorage seen-key) | `app/(tabs)/index.tsx:1504-1517`, `:1550-1565` |
| `goal_coach_shown` | once per goal per session (`claimCoachExposure`) | `app/(tabs)/goals/[id].tsx:1973-1983` |
| `atlas_memory_prompt_shown` | once per session per user | `hooks/useAtlasMemoryPrompt.ts:83-93` |
| `first_wins_card_shown` + `first_wins_row_completed{row:'account'}` | once per **mount**, so every cold start re-fires both | `components/FirstWinsCard.tsx:105`, `:204-209` |
| `runway_widget_viewed`, `pro_gate_viewed`, `solon_free_call_badge_shown`, `solon_free_call_offered` | once per mount | `components/RunwayWidget.tsx:124-130`; `components/ProGate.tsx:57-61`; `app/(tabs)/chat.tsx:343-345`; `app/assistant/[id].tsx:1137-1141` |
| `friend_request_card_shown` | once per request per launch (module Set) | `components/dashboard/FriendRequestHomeCard.tsx:118-124` |
| `reminders_off_banner_shown` | each time it becomes visible (re-fires after foregrounds) | `components/dashboard/RemindersOffBanner.tsx:157-161` |
| `budget_rebalance_shown` | once per appearance | `components/BudgetRebalanceCard.tsx:178-188` |

### 2.4 Surface coverage matrix (exposure / open / start / complete / failure) [V unless marked]
| Surface | Gate(s) | Exposure | Open | Start | Complete | Failure |
|---|---|---|---|---|---|---|
| Onboarding (`app/(auth)/onboarding.tsx` → `PlanOnboardingFlow`) | swipe flag `lib/featureFlags.ts:208-210` | `onboarding_step_viewed` | `onboarding_started` (fresh draft only, `PlanOnboardingFlow.tsx:240-243`) | `onboarding_step_completed` | `onboarding_completed` (`:920`) | `onboarding_spend_scan_finished{outcome}`; save failure `setSaveFailed` emits nothing (`:922-923`) |
| Home / dashboard | Focused Home ≥2.3.3; quiet days | many `*_shown` (2.2) | `dashboard_viewed`, `$screen /` | n/a | n/a | none |
| Budgets / planning (`EditBudgetModal`, `/money-plan`, `/calendar`) | none | `budget_rebalance_shown` | `budget_viewed` is **dead** (`lib/analytics.ts:834`) | none | **no budget-set/edit event** (0 analytics calls in `components/EditBudgetModal.tsx`, `components/plan/*`, `app/money-plan.tsx`) | none |
| Goals | `canCreateGoal` 3 free | `goal_coach_shown` | `$screen` only | none | `goal_created` (`app/(tabs)/goals/new.tsx:391`), `goal_savings_added` (4 sites) | none |
| Pots | 3 free (`canCreatePot`) | none | `$screen /spending` (booked to budgets) | none | `pot_created`, `pot_deposited`, `pot_withdrawn` | none |
| Goal chat (group) | Pro for nearby / history | none | `$screen` | **no summon event** | none | none (empty reply banner `app/goal-chat/[id].tsx:743-748` untracked) |
| Goal journal | none | none | `$screen` | none | none | none |
| Join goal | none | none | `$screen` | none | **no join event** (`components/JoinGoalSheet.tsx`, `app/join-goal/[code].tsx` have 0 analytics) | none |
| Goal coach (AI note) | `noteWorthFetching` | `goal_coach_shown` | n/a | none | **no success event** | `goal_coach_fallback{cause}` (`hooks/useGoalCoachNote.ts:57-75`); `goal_coach_feedback` dead |
| Atlas chat (`/assistant/[id]`) | `canUseAtlas`, `canCreateNewConversation` | none | `atlas_chat_opened` (once per mount) | **none at intent** | `atlas_reply_received`, `atlas_message_sent` (both on success) | **none**; `chat_retry_tapped` only on retry |
| Region tax chat | **unavailable** (`app/region-tax-chat.tsx:731`) + ProGate | none | `$screen` (booked `tax`) | none | none | none |
| Simulator | ProGate inside `SimulationScreen` (`components/ProGate.tsx:13`) | none | `$screen` (booked budgets) | none | none | none |
| Solon voice | `canUseSolonCall` (Pro or one free call) | `solon_free_call_offered/badge_shown` | `solon_call_started` (screen mount) | same | `solon_call_ended{turns,duration_sec,end_reason}` | `error_count`, `end_reason:'fatal'`; `solon_call_blocked` |
| Solon transcripts | none (device-local, `lib/solonTranscript.ts:37`, `:87-92`) | none | `$screen` | n/a | n/a | n/a |
| Atlas memory settings | none | `atlas_memory_prompt_shown` (in chat) | `$screen` | none | `atlas_memory_prompt_answered` (prompt only); **settings toggles untracked** (`app/profile/atlas-memory.tsx`: 0 analytics) | none |
| Split bill | always in nav (`lib/featureGates.ts:59`); scan ProGate | none | `$screen` | `split_items_created` | `split_bill_created`, `split_finalized`, `selfclaim_*`, `iou_created`, `settle_*` | none |
| Challenges | `canCreateChallenge` | none | `$screen` | none | `challenge_created/joined/left/completed/day_result` (after server ok, `hooks/useChallenges.ts:198-231`) | none |
| Shopping lists | none | none | `$screen`; Atlas header button `ph-label="atlas.shopping-lists"` autocapture | none | none (0 analytics in `lib/shopping*.ts`, `hooks/useShoppingLists.ts`, `app/shopping-lists/*`) | none |
| Net worth | ProGate (`app/net-worth.tsx:287`) | `pro_gate_viewed` | `$screen` (booked bank_linking) | none | none | none |
| Runway | ProGate for history | `runway_widget_viewed` | `$screen` | none | `runway_created/topup/completed/abandoned` | none |
| Notifications settings (`/profile/notifications`) | none | `notif_preprompt_shown` (Home) | `$screen` | none | `logging_reminder_set` (`lib/loggingReminder.ts:209-215`); **category toggles untracked** (profile columns `app/profile/notifications.tsx:133-150`) | `push_token_register_failed` |

---

## 3. AI surfaces

### 3.1 Product events (PostHog) [V]
- **Request initiated: missing.** `atlas_message_sent` fires after the reply is saved, at the end of the success path
  (`app/assistant/[id].tsx:3019`), immediately after `atlas_reply_received` (`:2720`). Both mean "a reply arrived".
  The AI features funnel `atlas_chat_opened → atlas_message_sent` (`scripts/posthog/setup.mjs:449-451`) therefore
  measures successful replies, not sends.
- **Failure: missing.** Error replies (`isAtlasErrorReply`, `app/assistant/[id].tsx:2670-2697`), quota throws
  (`:3044-3049`), timeouts / network / unknown (`:3050-3077`) and conversation/save failures (`:2465-2479`) emit no event.
  `chat_retry_tapped` (`:3700`) records only the retry tap.
- **Interruption: missing by design.** "Stop waiting" → `handleStoppedWait`, comment "nothing reported"
  (`:2434-2446`, `:2490`, `:3042`).
- **Latency: missing in PostHog.** No client timing anywhere (grep for `latency|ttfb|first_response|performance.now`
  in app/components/hooks/lib: nothing AI-related).
- **Helpfulness feedback: exists but not in PostHog.** Thumbs `ReplyFeedback` (`components/chat/ReplyFeedback.tsx:36-81`)
  writes to Supabase `ai_feedback` via `lib/aiFeedback.ts:64-110`; mounted only on Atlas chat replies
  (`app/assistant/[id].tsx:4729-4735`) and AIWhisper (`components/AIWhisper.tsx:706-711`). Surfaces
  `solon_call`, `tax_chat`, `statement` are declared (`lib/aiFeedback.ts:21-26`, CHECK constraint
  `supabase/migrations/20260902120000_ai_telemetry_and_refund.sql:57`) but never mounted. `goal_coach_feedback`
  builder exists with zero callers (`lib/analytics.ts:1219`). Ratings use `supabase.auth.getUser()` (network) and
  revert when it fails (`lib/aiFeedback.ts:74-75`, `ReplyFeedback.tsx:44-46`).
- **Downstream actions:** `transaction_logged{surface:'atlas_proposal'|'atlas_affordability'}`
  (`lib/afterExpenseLogged.ts:32-38`, `components/chat/ActionProposalCard.tsx:361`,
  `components/chat/AffordabilityResultCard.tsx:85`), `plan_day_created{source}` (`lib/spendPlanStore.ts:224`),
  `affordability_check`, `product_discovery_view`, `product_card_tap`, `affiliate_link_click`, `save_plan_created`
  (`app/assistant/[id].tsx:2918`, `:2970`, `:4474-4490`), `goal_reserve_atlas_handoff`, `sts_why_atlas_opened`,
  `money_form_atlas_deep_dive`. Gaps: `ActionProposalCard` has 0 analytics calls; proposals of kind
  `create_goal`, `create_pot`, `contribute_to_goal`, `set_category_budget`, `edit/delete_transaction`,
  `add_planned_bill` (`components/chat/ActionProposalCard.tsx:358-406`, `:546-552`) emit nothing (no shown / accepted /
  dismissed). The "add planned expense" path logs `transaction_logged` with no `surface` and a currency **symbol**
  (`app/assistant/[id].tsx:1841`).
- **Solon voice:** `solon_call_started` at screen mount (`app/solon-call.tsx:1021-1023`, before any turn), and it also
  marks activation. `solon_call_ended` only from the unmount cleanup (`:1106-1113`) [I: lost if the OS kills the app
  mid-call]. No per-turn, latency or interruption events; the screen has no speak-to-interrupt (`:17`, `:638`).
- **Goal chat AI (@atlas/@solon), simulator, region tax chat:** no request/response/failure events at all
  (`app/goal-chat/[id].tsx` only `halal_search_shown` `:740`; `app/simulator.tsx`, `app/region-tax-chat.tsx` 0 calls).
- **Persona naming:** Solon text chat uses `atlas_*` event names with `persona:'solon'` (`lib/analytics.ts:499-511`).

### 3.2 Content in AI events [V]
- Lengths only: `atlas_reply_received{wordCount, sentenceCount, responseType, verdict}` (`lib/analytics.ts:504-511`,
  `app/assistant/[id].tsx:2713-2726`).
- **Content that does reach PostHog:**
  - `product_discovery_view.query` = model-extracted item from the user's affordability question
    (`app/assistant/[id].tsx:2956`, `:2970`, `lib/analytics.ts:1008-1009`).
  - `checkin_opened.merchant` = raw subscription merchant name (`app/assistant/[id].tsx:3446-3450`), against the stated
    "never a merchant" rule (`lib/analytics.ts:97-99`).
  - `checkin_advised.est_monthly_saving` = exact amount, not banded (`app/assistant/[id].tsx:3258-3263`).
  - `checkin_error.reason` = raw error message (`:3277-3281`).
  - `checkin_*` carry `checkin_id` (row uuid) (`:3140`, `:3156`, `:3187`, `components/AtlasCheckinCard.tsx:71`, `:80`).
  - `goal_invite_shared.invite_code` = the shared goal's join code (`app/(tabs)/goals/new.tsx:565`,
    `lib/analytics.ts:371-372`).
  - `selfclaim_finalized.unclaimed`, `.unclaimed_total` = exact amounts (`app/split-bill/[id].tsx:746`,
    `lib/splitBill.ts:485-494`).
  - None of these are covered by `__tests__/analyticsPrivacy.test.ts:88+` (it tests builders such as
    transactionLogged/pot/goal/event/subscription/merchant nudge).
- Supabase (not PostHog): `ai_feedback.reply_excerpt` keeps the first 500 chars of the rated reply
  (`lib/aiFeedback.ts:46-53`, `:77-84`); Atlas replies quote the user's own figures [I]. `chat_history` stores full
  messages (product data). Solon call transcripts stay on device (`lib/solonTranscript.ts:37`, `:63-92`).

### 3.3 Model / token / cost telemetry (server) [V]
- Table `public.ai_calls` (`supabase/migrations/20260902120000_ai_telemetry_and_refund.sql:11-51`): user_id, action,
  model, provider, latency_ms, ok, error_class, fallback_used, parse_ok, prompt_chars, output_chars, input/output
  tokens, meta; service-role only; 90-day retention cron. Live columns noted in
  `supabase/functions/_shared/aiTelemetry.ts:11-15`.
- One row **per model attempt** (retries/fallbacks add rows) via `timedAiCall` in `generateWithModelFallback`
  (`supabase/functions/_shared/geminiCall.ts:146-147`, `:191-230`). Meta: thinking/cached tokens, finish reason,
  model version (`aiTelemetry.ts:142-163`), client build + user agent (`:181-197`), Atlas shape flags
  (`supabase/functions/gemini-proxy/index.ts:2107-2121`). TTS rows record time-to-first-byte per attempt
  (`supabase/functions/tts-stream/index.ts:205-224`); STT rows in `supabase/functions/whisper-stt/index.ts:175`.
- **No cost column**; cost must be derived from tokens × price. No request id shared with PostHog, so joining a client
  event to its model calls is by user_id + time only [I]. `ai_calls.latency_ms` is model time, not what the user waited
  (excludes context build, persistence, network) [I].
- Accepted Atlas actions are recorded server-side in `atlas_plan_action_receipts`
  (`supabase/migrations/20260913162000_atlas_plan_actions.sql:2-14`).
- `ai_feedback` (same migration `:53-79`) is client-written, own-rows RLS.

---

## 4. Onboarding and activation

### 4.1 Onboarding events [V]
- Every `onboarding_*`/`signup_*` event carries `flow_variant` + `flow_version` (`lib/analytics.ts:25-33`, `:219-274`).
  The constants' comments are stale: swipe is described as "dormant" (`:26-27`) and "v7_swipe" (`:215`), but the swipe
  flag defaults on (`lib/featureFlags.ts:105`, `app.config.js:117`) and stamps `v8_swipe3`.
- Step views: one per screen change, deduped by a module-level `lastTrackedScreen` (`PlanOnboardingFlow.tsx:204-208`,
  `:345-356`). Step completion only on forward moves (`:358-368`).
- `onboarding_drop_off` fires on **every** background while onboarding is unfinished (`:369-376`), so it is
  "backgrounded during step", not a terminal drop-off.
- `onboarding_completed` fires after `savePlan` regardless of its result, including `saved === false` (account already
  onboarded, nothing written), and with no `living_situation/primary_goal` props (`:906-921`; builder `lib/analytics.ts:220-221`).
  It is "plan save call returned", not a value outcome.
- Value outcome inside onboarding: `onboarding_spends_saved{count,scanned,typed}` (`:912-916`) only when spends were
  written. No event says the reveal/number was understood or acted on.
- Pre-auth events go to the device's anonymous PostHog person; the anonymous Supabase session is never identified
  (`context/AuthContext.tsx:261-273`), and `posthog.reset()` is skipped when leaving an anonymous session
  (`:461-470`), so the device person merges into the real account on identify.

### 4.2 Activation [V]
- `markActivatedOnce(firstAction)` (`lib/analytics.ts:1247-1267`) gates on AsyncStorage key `analytics:activated_v1`
  (`lib/activationFlag.ts:10`); sends `activated{first_action}` plus `$set_once activated_at, activation_action`.
- Call sites (= what counts as activation): `transaction_logged` (`components/QuickExpenseModal.tsx:440,551,639`,
  `lib/afterExpenseLogged.ts:61`, `lib/scanTransactions.ts:531`, onboarding spends `PlanOnboardingFlow.tsx:917`),
  `atlas_message` (after a successful reply, `app/assistant/[id].tsx:3023`), `affordability_check` (`:2927`),
  `solon_call` (call **screen mount**, `app/solon-call.tsx:1023`), `goal_created` (`app/(tabs)/goals/new.tsx:412`),
  `balance_checkin` (`lib/balanceCheckInSave.ts:114`). `smart_import` was removed (commit 2f4ced12), so historical
  `first_action` values differ from current ones.
- **Scope: per install, reset by explicit sign-out.** The key is not user-scoped; Profile sign-out and account deletion
  call `AsyncStorage.clear()` (`app/(tabs)/profile.tsx:421-423`, `:510-512`), which clears it (and
  `analytics:signup_v1`, `lib/analytics.ts:1271`). Effects [I]: a second account on the same device without an explicit
  sign-out never activates; a user who signs out and back in activates again (repeat `activated` events; `$set_once`
  keeps the first person values). The activation timestamp is also product state: PMF survey eligibility
  (`lib/pmfSurvey.ts:30-45`, duplicating the key literal), first-days gate (`lib/firstDaysGate.ts:136-137`),
  notification scheduling (`lib/notificationService.ts:976-986`), PMF days-since-activation (`app/(tabs)/index.tsx:1268`).
- `activation_action` is never passed to `recordPmfResponse` from Home (`app/(tabs)/index.tsx:1260-1283`), so
  `pmf_survey_answered.activation_action` is unset on that path.
- No `first_value` / `aha` activation logic beyond the above; `aha_cta_*` is the AIWhisper "Ask Atlas" bridge.

---

## 5. Earlier audit (2026-10-09) leads re-checked against code
| Lead | Code status |
|---|---|
| "`activated` is mostly 'sent one Atlas message'" (`REPORT.md:181`, `:332`) | Consistent with code: Atlas reply success counts (`app/assistant/[id].tsx:3023`); so does opening the Solon call screen. Share not re-verified (needs data). |
| `ai_calls` only from 2 Sep (`REPORT.md:558`) | Consistent with migration date `20260902120000`. |
| `ai_feedback` 1 row (`REPORT.md:1316`) | Plausible: only 2 surfaces mount thumbs; rows also need a successful `getUser()`. Data not re-verified. |
| `lab_*` events in project | Not emitted from this repo (see 1.4). |
| `onboarding_atlas_autostart` / `onboarding_affordability_autostart` last seen 27 Aug | Builders still exist, zero callers now (dead). |
| `home_slot_shown` 3 people | Only Focused Home (≥2.3.3 binaries) can emit it. "Low" may be "not eligible" rather than "no use". |

## 6. Open questions
- Is RevenueCat's PostHog integration (if any) setting a Pro person property? Nothing in app code does.
- Which client sends `lab_*` into project 156279?
- Is `ai_feedback` applied in prod (migration says "STAGED — apply only after explicit go", `:9`), and what share of
  ratings fail because `getUser()` returns null?
- Do retained Home prompts actually fire while another tab is visible (runtime check needed)?
