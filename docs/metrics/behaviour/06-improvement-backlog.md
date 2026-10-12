# 06 · Improvement backlog

Stash AI · behaviour intelligence handoff · 11 October 2026

This is the list of things to fix, test or start measuring. It has three separate groups:

- **A. Code defects.** Verified bugs, each with file and line, impact, fix and how it ships.
- **B. Product hypotheses.** What the data suggests but does not prove, each with a way to test it.
- **C. Measurement gaps.** Questions we still cannot answer after this branch, and what would close each one.

**Status on 12 Oct 2026.** The measurement work is implemented in worktree `STASH_AI-behaviour-intel` on branch
`feat/behaviour-intelligence-2026-10` and tested locally only (type check 0 errors, full jest green). It is not
committed, not deployed and not in any OTA. Nothing live has changed: no PostHog settings or dashboards, no Supabase
rows or migrations, no edge functions.

- New instrumentation in this branch is **prepared in this branch; it collects data only after an OTA or build
  reaches users**.
- "Fixed in branch" and "prepared" mean the change is in the branch's working tree (uncommitted). Users keep the bug
  until it ships.
- Preparing a fix does not authorise publishing it.

---

## How to read this

**Evidence labels**

- **[OBS]** observed: in code at the cited line, or in live data.
- **[SELF]** self-reported by users.
- **[HYP]** hypothesis: our explanation, not yet shown.
- **[I]** inferred from code; not seen in data or on a device.

**Three kinds of absence, never mixed**

- *Missing data*: the app never sends it.
- *No observed use*: the app can send it, but nobody did.
- *Feature unavailable*: the path cannot fire (for example, Android push today).

**Live numbers.** All are read-only pulls on 2026-10-11, about 17:00 UTC.

- **PH** = PostHog HogQL, project 156279, non-internal persons unless stated.
- **DB** = Supabase SQL, real accounts (not internal, not anonymous) unless stated.
- Windows are the 30 or 90 days up to 11 Oct.
- Sources: the audit notes `evidence/2026-10-11/live.md` and `evidence/2026-10-11/critic.md`.

**Code lines** are at `origin/main` f1dcad5b, the branch base. The branch edits some of these files, so if a line
has moved, find it again by the code quoted.

**IDs.** `B1`–`B15` are product-defect IDs from the final design (§D.4). They are not group B. Other defects keep
their audit IDs (for example `GM-03`). Hypotheses are `H1`… and gaps are `G0`….

### Priority score

**Score = Reach × Severity × Confidence ÷ Effort.** Each factor is scored 1–3, so the maximum is 27. These are
judgement scores, not data. Each one shows its reasoning, so you can disagree with a single factor.

| Factor | 1 | 2 | 3 |
|---|---|---|---|
| Reach | Rare path or few people | One segment (Android, payers, one feature) | Everyone, or every use of a core flow |
| Severity | Cosmetic or low | Wrong decision metric, or a visible failure | Data loss, wrong money, privacy or legal, core metric unusable |
| Confidence | Inferred | Verified in code | Verified in code and seen in live data |
| Effort | Hours of JS, or one owner setting | A day or two, device testing, or a server deploy | Native build, migration, legal process, or many emitters |

For hypotheses (group B), Confidence is the strength of today's evidence and Effort is the cost of testing it.
Code-only evidence caps Confidence at 2, even for a gap that is certain in code.

This is a one-off ranking. Once v2 data exists, re-score product fixes with real people counts, using the weekly
formula in `05-weekly-review.md` (Step 6).

**Ship via**

- **OTA**: JS only. Run `npm run test:release`, then `npm run ota:prepare` and `npm run ota:publish`, then test on a
  release device. Never a bare `eas update`.
- **Store build**: a native change.
- **Server**: an edge function or migration, run by the owner.
- **Owner setting**: PostHog, RevenueCat, App Store Connect or Play.
- **Legal**: needs a legal review or decision.

**Owner type**: code / owner setting / legal / research.

---

## If you read one screen

| # | Item | Score | Owner type |
|---|---|---|---|
| 1 | **G1** Fix who counts as a real user. About half of app events come from internal devices (PH 30d). | 18 | owner setting |
| 2 | **G2** Supply the RevenueCat and store-download exports weekly. PostHog saw 0 `subscription_started` in 90 days. | 18 | owner setting |
| 3 | **A5 GeoIP** Drop city, postcode and latitude/longitude at PostHog ingestion, and update the policy. | 18 | owner setting, legal |
| 4 | **G0** Ship this branch by OTA per runtime. Nothing new is measured until then. | 13.5 | owner, code |
| 5 | **G3** Turn on the prepared "how did you hear about Stash" question. All 3 attribution events seen were "unknown". | 13.5 | owner, research |
| 6 | **H1** Read the RevenueCat history of recent Pro users. There were 0 in-app purchase taps in 90 days. | 12 | research |
| 7 | **H7** Separate store-review and pre-launch devices from real installs. 83% of 30-day installers were never identified. | 12 | research |
| 8 | **B2** Make the online Quick Expense save durable before the sheet says "Saved". | 9 | code (OTA) |
| 9 | **LIVE-01** Check that webhook v60 records the next real purchase; fix non-UUID ids and missing event types. | 9 | code (server) |
| 10 | **B13, ID-02** Build gate and person deletion: cheap insurance and a privacy promise. | 9 each | code, owner setting |

Also at 9: the paywall journey (G4), the dashboard tiles that only get a LEGACY label (A4) and H3. The privacy manifest
(B15) and opt-out (G10) score 6: serious, but code-only evidence and costly to fix.

**One OTA could carry** these JS-only fixes:

- B2;
- the sign-out bundle (B1, B10, B11, B12);
- B6, B7, B9 and B14;
- EXP-14;
- GM-13 push routes;
- ONB-1, EXPO-1 and GM-17.

Product fixes change behaviour, so each needs its own brief and device test (`05-weekly-review.md`, Step 7).

**These need a store build:**

- Android push (GM-03);
- removing the tracking library (B15);
- Android app links for email (G3).

---

## A. Code defects

Where B1–B15 appear in this section:

- B2–B9 and B14: A2.
- B1, B10, B11 and B12: the A2 sign-out bundle.
- B13: A3.
- B15: A5.

### A1. Fixed in this branch (not live until an OTA)

Owner type for all of these: code. They ship by OTA, after the release checks above.

| Defect | What was wrong (f1dcad5b) | What the branch changes |
|---|---|---|
| **No-op client crash** (CORE-08) | The fallback client at `lib/posthog.ts:36-57` has no `debug()` or `autocapture()`. If `new PostHog()` ever throws, `PostHogProvider` throws into the root ErrorBoundary (`app/_layout.tsx:1387-1439`). The whole app shows "Something went wrong", and "Try again" throws again. This path had no test. [OBS] | A complete no-op client, wrapped in a Proxy so unknown members are no-ops too, plus a provider test with a constructor that throws (final design §D.3). |
| **`sign_up` missing for onboarding email sign-ups** (CORE-09, ID-01, D10) | `components/onboarding/plan/screens/SavePlanScreen.tsx:268-290` calls `signUp()` without `markSignUpOnce`. The fallback fires only if the confirm link is used within 60 s (`lib/analytics.ts:1309-1322`). [OBS] DB 30d: 12 real sign-ups (email 1). PH 30d: `sign_up` 13 (email 0). | `markSignUpOnce('email')` after a successful `signUp()`. After the OTA, email `sign_up` counts will rise. That is missing data appearing, not growth. Historic note: 16 persons fired email `sign_up` twice within 3 s on binaries 2.0.6 and 2.1.3 (PH 90d). |
| **`sign_out` missing for Profile sign-out** (ID-07, critic §3.2) | Profile → Sign out (`app/(tabs)/profile.tsx:418-433`) bypasses `AuthContext.signOut`, where `sign_out` lives (`context/AuthContext.tsx:741`). [OBS] PH 90d: `sign_out` 2 events against `sign_in` 58. | `sign_out{surface, clears_local_data}` is sent, and `identity_reset{cause}` comes before every PostHog reset of a signed-in person. Counts will rise; this is a code-path fix. **Not fixed:** the RevenueCat logout and notification cancel (B11, A2). |
| **Privacy leaks C1–C13** (CORE-03/04/05, ID-03/04/05/06, PRIV-1/2, GM-22, EC-15, EXP-19, ID-19, LIVE-07) | Exact money amounts, a goal invite code that works as a key, free text and merchant names were sent to PostHog (list below). [OBS] PH 30d, all persons: 11 of 11 `goal_reserve_notice` events carried exact per-day amounts. | Amount bands plus `currency_iso`, booleans in place of text, a closed `error_code`, `ph-label`-only autocapture, normalised routes and a category clamp. Guarded by `__tests__/analyticsForbiddenKeys.test.ts` (a static scan plus two poison values) and a sanitiser backstop in `track()`. |

The privacy fixes, by call site (final design §C):

- **C1** `goal_reserve_notice`: exact per-day amounts become bands plus `currency_iso`. `days_left` is unchanged.
  Builder `lib/analytics.ts:362-368`; caller `app/(tabs)/goals/new.tsx:481-487`.
- **C2** `goal_invite_shared`: the raw invite code is no longer sent (`app/(tabs)/goals/new.tsx:565`).
- **C3** `product_discovery_view`: the Atlas item query becomes `query_source` (`app/assistant/[id].tsx:2956-2970`).
- **C4** Exit surveys: free text becomes `has_detail` (`lib/exitSurvey.ts:46-59`).
- **C5** `bnpl_marked`: the typed provider becomes `has_provider` (`components/QuickSubscriptionModal.tsx:229`).
- **C6** `checkin_opened`: the merchant is no longer sent. `checkin_advised`: the saving becomes a band
  (`app/assistant/[id].tsx:3446-3450`, `:3258-3263`).
- **C7** `selfclaim_finalized`: exact amounts become bands (`app/split-bill/[id].tsx:746`).
- **C8** Raw error text becomes `error_code`/`error_status` (`lib/notificationService.ts:170-172`,
  `app/assistant/[id].tsx:3277-3281`, `lib/referral.ts:343`, `components/onboarding/OfferStep.tsx:193`).
- **C9** The Sentry tag `ai_error_code` becomes a closed code (`lib/gemini_v2.ts:237,250,740,744`).
- **C10** Autocapture keeps `ph-label` only. testIDs held database ids and other users' ids
  (`lib/posthogAutocapture.ts:10`).
- **C11** `paywall_viewed.route` becomes `route_pattern` (`components/ProPaywallModal.tsx:100-107,199`).
- **C12** The reversible `merchant_hash` is removed
  (`components/ScanSubscriptionReconcile.tsx:185,206,248,285`).
- **C13** `transaction_logged.category` is clamped to the built-in category list.

The same package also changes identity and host (final design §D.1, §D.3):

- reset PostHog on a direct account switch (ID-14);
- call `identify` only when the distinct id differs (CORE-15);
- default to the EU ingest host when none is set (half of CORE-07).

What an OTA cannot fix: values already stored in PostHog, the server-side merchant field (C14, prepared but needs a
server deploy) and person deletion (C15, a prepared script the owner runs). See A5.

**Check on a release device after the OTA** (final design §G.1):

- `goal_reserve_notice` carries bands only;
- `elements_chain` has no `attr__testID`;
- Profile sign-out sends `sign_out{surface:'profile'}`, then `offline_queue_discarded` if unsynced rows were waiting,
  then `identity_reset{cause:'user_sign_out'}` (code order; the design listed the discard first).

### A2. Open product defects (users are affected)

Sorted by score. The branch **measures** most of these (B1–B10 and B12) but does not change their behaviour.

| ID · score | Defect and impact | Fix · ship via · owner type |
|---|---|---|
| **B2** · 9 | Online Quick Expense shows "Saved" and closes before any write. The insert then runs as an unguarded background step (`components/QuickExpenseModal.tsx:473-490`). Non-network failures and every card expense get only an Alert. If the app is killed in that step, the expense is lost with no event [I]. Core flow: every online typed save. | Write-ahead: enqueue first, send, dequeue on server success. Or ship the staged atomic save. **OTA · code.** Measured in branch: a reconstructed `expense_journey_ended{outcome:'unconfirmed', last_stage:'saving_server'}`. (R3 S3 C2 ÷ E2) |
| **Sign-out bundle** · 6 | Profile sign-out runs `AsyncStorage.clear()` **before** `supabase.auth.signOut()` (`app/(tabs)/profile.tsx:418-433`; account deletion `:512`). Four defects follow; see the list under this table. | One safe sign-out path: (1) a bounded flush; (2) if rows remain, ask "N expenses haven't synced. Sign out anyway?"; (3) sign out first, falling back to local scope; (4) remove only user-scoped keys; (5) route through `AuthContext.signOut`. B12 needs a product decision: make the gates per user. **OTA · code (+ owner decision).** Measured in branch: `offline_queue_discarded` ÷ `sign_out`, and `sign_out` with no following `identity_reset`. (R2 S3 C2 ÷ E2) |
| **GM-03** · 6 | **Android push cannot work.** There is no FCM config: no `googleServicesFile`, no `google-services.json`, and the `expo-notifications` plugin has no Firebase settings (`app.json:270`). `registerPushToken` calls `getExpoPushTokenAsync` on every platform (`lib/notificationService.ts:139-176`). [OBS] DB: 63 non-internal users have push tokens, all iOS; 0 Android. Android users get no server-sent pushes, such as goal-chat messages and lifecycle pushes (*feature unavailable*). Reminders the app schedules on the phone itself do not use FCM, so they are probably unaffected [I]. | Set up a Firebase project and FCM credentials (`googleServicesFile` plus the EAS FCM key). Add a `push_token_registered{platform}` event. **Store build · code + owner (Firebase/EAS credentials).** (R2 S3 C3 ÷ E3) |
| **GM-13** · 6 | **Push taps that go nowhere.** The tap handler reports a destination only for lifecycle pushes (`app/_layout.tsx:448-454`); other typed pushes that do open a screen still record `destination='typed'`. These types have no route at all: referral reward, runway daily, merchant nudge, payday auto-save, challenges, shared goal contribution, summer week close, goal payout, large transaction and the August promo. The local trial-ending reminder sends `{action:'upgrade'}` (`lib/notificationService.ts:902`), which routes to 'none' (`lib/notificationTap.ts:106-121`). That is a trial-to-paid nudge that opens nowhere. Subscription reminders carry no action or type (`lib/subscriptionNotifications.ts:144,164,244,263`). [OBS] PH 90d: `destination='typed'` on 7 of 10 `notification_opened`. | Return a route from every typed branch. Send 'upgrade' to the paywall. Add `notification_tap_dropped{reason}`. **OTA · code.** (R2 S2 C3 ÷ E2) |
| **SN-09 / D07** · 4 | `is_real_expense` counts automatic rows as the user's own expense: auto-billed subscriptions (run on app open, `lib/subscriptionBilling.ts:29-37`), split paybacks and bank imports (`supabase/migrations/20260923100450_lifecycle_activation_real_expense.sql:127-136`). It drives lifecycle activation flags, cohort emails, referral qualification and the reward trigger (`supabase/migrations/20261008150000_free_access_hardening.sql:176-178,485-501`). A referee could qualify a referrer's reward without logging anything [I]. It also inflates "logged within 48 h" after a push that only opened the app (`scripts/metrics/lifecycle_message_effect.sql:59-67`). | One shared deliberate-action predicate: exclude `subscription:` and `split:` external ids and `eb_`/`tl_` bank ids. Do not also exclude `statement_import` unless the analytics views change too: they count those rows as `scan_import` (SN-09 skeptic correction). **Server (migration) · code.** (R2 S2 C2 ÷ E2) |
| **B6** · 4 | The Quick Expense network-failure fallback enqueues but never starts a flush (`components/QuickExpenseModal.tsx:526-560`). The scanner does (`lib/scanTransactions.ts:549-556`). Rows wait for the next connectivity change or token refresh. | Call `void flushQueueSafe(...)` after the fallback enqueue. **OTA · code.** Measured: `queue_age` for origin `qe_net_fallback`. (R1 S2 C2 ÷ E1) |
| **B7** · 4 | A flush is skipped silently when `auth.getUser()` fails (`lib/offlineQueue.ts:464-470`). That call goes over the network. | Use `getSession()` for identity. **OTA · code.** Measured: a stuck `queue_age`. (R1 S2 C2 ÷ E1) |
| **B9** · 4 | Scan and statement function calls have no client timeout (`lib/functionAuth.ts:70-85`). A slow server leaves the spinner running. | Pass the functions-js timeout, under 60 s. **OTA · code.** Measured: `extract_ms` and `error_code:'timeout'`. (R1 S2 C2 ÷ E1) |
| **EXP-14** · 4 | Quick Subscription has no double-tap guard (`components/QuickSubscriptionModal.tsx:142-239`). A fast double tap would make the second insert hit the unique constraint and show a false "Couldn't save" [I]. Offline, the save fails on `getUser` (`lib/subscriptionDetector.ts:270-271`). | Wrap the save in `useSingleFlight` and use `getSession()`. **OTA · code.** (R1 S2 C2 ÷ E1) |
| **Goal sheet** (critic §2) · 4 | Goals created from Atlas chat or the Simulator (`components/GoalBottomSheet.tsx:164`) skip `goal_created`, activation and the referrer-reward claim. The main form does all three (`app/(tabs)/goals/new.tsx:391-412`). Effect on rewards [I]. | Share the post-create step. **OTA · code.** (R1 S2 C2 ÷ E1) |
| **EXP-11** · 3 | Add cash keeps the income row when the follow-up write fails. The pot branch throws at `components/AddCashModal.tsx:243` and the wallet branch at `:254`; only the bank-account branch rolls back (`:228-230`). The `external_id` is minted per tap (`:156-159`), so a retry adds a second income row [I]. The pot update is also a client read-modify-write of `amount_locked`. | Delete the row on failure, or do income plus pot/wallet in one RPC. Keep the `external_id` across retries. **OTA (+ server RPC if chosen) · code.** (R1 S3 C2 ÷ E2) |
| **B5** · 3 | Offline queue changes are unlocked read-modify-writes on one storage key (`lib/offlineQueue.ts:134-160,193-206,330-349`). An enqueue that interleaves with a flush can be lost [I]. | A module-level promise mutex. **OTA · code.** (R1 S3 C1 ÷ E1) |
| **B4** · 2 | The receipt's printed date is ignored. The reader sets only merchant and amount (`components/QuickExpenseModal.tsx:201-204`), so an old receipt is saved as today and lands in the wrong week. | Offer the receipt's day when it is not today. **OTA · code.** Measured: `source_date_delay`. (R1 S2 C2 ÷ E2) |
| **B3** · 2 | The scanner save has no synchronous single-flight (`app/scan-expenses.tsx:331-397`). A same-frame double tap could save the batch twice with new `external_id`s, giving duplicate rows [I]. | Wrap the save in `useSingleFlight`. **OTA · code.** Measured: `expense_save_result.concurrent`. (R1 S2 C1 ÷ E1) |
| **B8** · 2 | An empty scan and an unreadable model reply show the same message (`lib/scanParsing.ts:130-150`). | Different copy for the unreadable case ("try clearer screenshots"). **OTA · code.** Measured: capture `outcome`. (R1 S1 C2 ÷ E1) |
| **GM-04 (adhoc)** · 2 | adhoc-push releases send claims only when the whole run fails (`supabase/functions/adhoc-push/index.ts:136-166`). Users whose tickets all errored keep a "sent" row, so they count as sent. | Release each user's claim based on that user's own tickets. **Server · code.** (R1 S2 C2 ÷ E2) |
| **B14** · 1 | `trial_length` uses `Math.ceil` over milliseconds (`components/ProPaywallModal.tsx:419-420`), and the same value schedules the trial-ending reminder (`:441`). The design files it as the known clock-change off-by-one pattern (UK clocks change on 25 Oct). That effect is unconfirmed [I]: the value is the gap between two fixed instants, which a clock change does not move. | Use `utils/calendarDays` anyway, for one day-count rule. Jest runs in UTC, so a test must set `TZ` in the file. **OTA · code.** (R1 S1 C1 ÷ E1) |

**The sign-out bundle, in detail.** The trigger is the order in `app/(tabs)/profile.tsx:418-433` (and `:512` for
account deletion).

- **B1. Unsynced expenses are destroyed.** The clear wipes the offline queue and dead letter (`lib/offlineQueue.ts:97-98`)
  after `transaction_logged` and `activated` already fired at enqueue (`components/QuickExpenseModal.tsx:437-441`).
  The user loses data, and an event exists with no row.
- **B10. Offline sign-out can wipe state without signing out [I].** If `signOut()` then fails, the user stays signed in
  with wiped local state.
- **B11. RevenueCat and reminders are skipped.** Profile sign-out skips the RevenueCat logout and the cancel of
  scheduled notifications that `AuthContext.signOut` does (`context/AuthContext.tsx:740-764`).
- **B12. Per-install gates come back.** Activation, the PMF survey, first-days quiet and the rating push all re-arm
  (`lib/activationFlag.ts:10`, `lib/pmfSurvey.ts:30-45`, `lib/firstDaysGate.ts:136-137`,
  `lib/notificationService.ts:976-986`). [OBS] PH 90d: 3 of 49 persons fired `activated` twice.

### A3. Open analytics and data defects (product behaviour unaffected)

| ID · score | Defect and impact | Fix · ship via · owner type |
|---|---|---|
| **LIVE-01** (+ SN-03/04/05) · 9 | **Purchases do not reach PostHog.** [OBS] PH 90d: 0 `subscription_started` from any source (the last client event was 2026-06-29); 0 `paywall.purchase` taps. DB 90d: 4 real users gained the `stash_pro` marker, and that marker also counts trials (critic §3.4). 2 real users show paid store evidence on 10–11 Oct. Causes in code: (1) offer, creator and promo code paths send no client purchase event (GM-26); (2) the webhook skips app user ids that are not UUIDs (`supabase/functions/revenuecat-webhook/index.ts:438-447`); (3) UNCANCELLATION, SUBSCRIPTION_EXTENDED, TEMPORARY_ENTITLEMENT_GRANT and TRANSFER are unmapped (`supabase/functions/_shared/revenueCatAnalytics.ts:87-121`); (4) a failed capture is only logged with `console.warn`, yet the ledger marks the event done, so it is never retried (`index.ts:56-62`, completed at `:476-478`). Webhook v60 was deployed 2026-10-10 16:30 UTC; its ledger has 1 row ever (a RENEWAL). | Confirm that the next real INITIAL_PURCHASE lands server-side. Resolve aliases or `original_app_user_id` for non-UUID ids. Map the missing types. Record capture status on the ledger row. Prepared in branch: client purchase events gain `source:'client'`, `is_trial`, `period_type`, `store` and `environment`. Payer truth stays RevenueCat. **Server · code.** (R2 S3 C3 ÷ E2) |
| **B13** · 9 | `scripts/check-env.js:69-83` still marks `POSTHOG_HOST` and `POSTHOG_PROJECT_TOKEN` "TEMPORARY" optional for native builds. A store build could ship with analytics silently off (`lib/posthog.ts:8-14`). Latent: the OTA gate requires both. | Make both required for production native builds. The branch's EU host default removes the wrong-region half of the risk. **Owner (build gate) · code.** (R3 S3 C1 ÷ E1) |
| **ONB-1** · 8 | `onboarding_completed` fires after `savePlan` whatever the result, including `saved===false`. A thrown save sends nothing (`components/onboarding/plan/PlanOnboardingFlow.tsx:906-923`). `onboarding_drop_off` fires on every background, not once at the end (`:370-377`). A failed save looks like success. | Add `saved` and `spends_count`, plus an `onboarding_save_failed` event. Rename drop-off to a background event. **OTA · code.** (R2 S2 C2 ÷ E1) |
| **EXPO-1** · 8 | Some Home prompt impressions are not tied to the Home tab being in focus: `roast_prompt_shown`, `coach_style_prompt_shown`, `notif_preprompt_shown` and `pmf_survey_shown` (`app/(tabs)/index.tsx:1508-1517,1559-1565,1398-1405,1215-1231`). `first_wins_card_shown` re-fires on every mount; `aha_cta_shown` fires once per install. These names also feed the new feedback prompt's "asked recently" rule, which then suppresses more often (the safe direction). | Gate them on `useIsFocused()` and AppState active. **OTA · code.** (R2 S2 C2 ÷ E1) |
| **GM-10 / LIVE-02** · 6 | **Sandbox purchases reach the production PostHog project.** The webhook tags `environment` but sends every event, sandbox included (`supabase/functions/_shared/revenueCatAnalytics.ts:24-29,50`). [OBS] Server billing events before 10 Oct carry no `source` or `environment`, and one `subscription_expired` has `store=PROMOTIONAL` (a promo grant, not a paid sub). | Filter every revenue insight on `source='revenuecat_webhook' AND environment='production' AND store!='PROMOTIONAL'`, or skip sandbox capture. The branch's v2 tile "Paid and trial starts by product" (C7) filters paid starts on source, production and `period_type` NORMAL/INTRO, and trials on production, but neither on `store`; other insights and ad-hoc queries must add the whole filter. **Script or server · code.** (R1 S2 C3 ÷ E1) |
| **CORE-06** · 6 | After 3 retries, the SDK drops a batch of up to 100 events on any HTTP error except 413. At 1,000 queued events it silently drops the oldest (`node_modules/@posthog/core/dist/posthog-core-stateless.js:627,478-481`). Partly addressed: the branch adds `analytics_delivery_issue`, which measures drops; the SDK config is unchanged. | Watch the H2 "Measurement health" tile first. Tune retries only if drops appear. **OTA · code.** (R3 S2 C2 ÷ E2) |
| **GM-17** · 4 | Every fresh install or reinstall `$set`s `acquisition_source='unknown'` (`lib/installAttributionCapture.ts:104-137,201-216`). That can overwrite a stronger source on the merged PostHog person [I]. `profiles` keeps the stronger value. | Use `$set_once` for the baseline, or never set person properties from an unknown touch. **OTA · code.** (R1 S2 C2 ÷ E1) |
| **EC-06** · 4 | `statement_scan_failed` fires before the quota branch, so hitting the 402 free-scan wall counts as a failure (`components/BankImportScreen.tsx:1002,1075`). `scripts/ops/scorecard/health_failures.hogql:16` counts all of them. This is *no observed use* so far: the event did not appear in the 9 Oct inventory. | Add a separate gate event, or filter on the code (correction C29, not in v1). **OTA or script · code.** (R1 S2 C2 ÷ E1) |
| **CORE-12** · 4 | Events fired as a new screen mounts carry the **previous** screen's `$screen_name`: the SDK sets the name only after an `await`, so same-flush mount events miss it (`posthog-react-native` `screen()`; root effect `app/_layout.tsx:1171-1184`). | Do not attribute events by `$screen_name`; stamp the current normalised route in `track()`. **OTA · code.** (R2 S1 C2 ÷ E1) |
| **GM-09** · 2 | Creator gifts send `subscription_started`, plus `trial_started` when the period is a trial (`supabase/functions/revenuecat-webhook/index.ts:452-465`). Events have no offering, offer code or gift flag. | Add `is_gift` and the offering; send a gift event instead. **Server · code.** (R1 S2 C2 ÷ E2) |
| **GM-20** · 2 | `referral_redeemed` fires when a referee is merely linked (`lib/referral.ts:366-370`). `referral_referrer_rewarded` lands on the referee's person, carrying the referrer's count (`:404-449`). | Rename to `referral_linked`; send the referrer event from the server. **OTA + server · code.** (R1 S2 C2 ÷ E2) |
| **GM-18** · 2 | The device attribution record survives a sign-out through `AuthContext` (Profile sign-out wipes it) and is synced to the next account (`lib/installAttributionCapture.ts:224-249`). | Mark it consumed after the first account. **OTA · code.** (R1 S1 C2 ÷ E1) |
| **GM-14** · 2 | A lifecycle push tap fires both `lifecycle_push_tapped` (raw key) and `notification_opened` (canonical key) (`app/_layout.tsx:448-453`). | Keep `notification_opened`; never sum the two. **OTA · code.** (R1 S1 C2 ÷ E1) |
| **EXP-18** · 2 | `quick_expense_category_suggested` fires inside a React state updater, so it can count twice [I] (`components/QuickExpenseModal.tsx:337-342`). | Fire it outside the updater. **OTA · code.** (R2 S1 C1 ÷ E1) |

**Superseded or measured by the branch** (after the OTA and cutover):

- **EXP-06** `log_sheet_opened` counted opens hidden behind Face ID. `expense_journey_started` counts only visible
  starts.
- **EC-01, EC-08, EXP-08** Scanner, receipt and validation outcomes are now covered by `expense_capture_result` and
  `expense_save_result`.
- **EXP-02** Offline sync outcomes are now covered by `offline_record_resolved` and `offline_queue_discarded`.
- **EXP-01** Transaction edits and deletes are now covered by `expense_record_changed`. Goals, pots and other records
  stay in G7.
- **EC-02, EXP-03, EXP-12** `transaction_logged` gains `direction`, `currency_iso`, `persistence` and `journey_id`.
- **EXP-16** Siri and voice saves that could not be confirmed now end with the journey outcome `unconfirmed`.
- **CORE-01/LIVE-03** (no OS) and **CORE-02/LIVE-04** (no OTA id or environment): events gain `$os_name`,
  `$is_emulator`, `ota_update_id`, `app_environment` and `analytics_schema`.
- **CORE-14/GM-01** Duplicate `subscription_started`: client events gain `source:'client'`.
- **ID-11, CORE-19** No central property allowlist: the catalogue, the never-throwing sanitiser in `track()` and
  `__tests__/analyticsForbiddenKeys.test.ts` replace the hand-picked privacy test.
- **D06, D09** Three activation definitions, and an "Activation funnel" tile whose last step needs a second expense:
  the weekly page uses one definition, A2.v2 (`activation_v2.sql`). The old tiles are only labelled LEGACY.
- **SN-07/D08, SN-08, SN-13, SN-14, critic §3.6** DB rows booked as the wrong kind of action (payday auto-save, goal
  withdrawals, family chore income, debt payments, bank rows after an account delete): classification v2 rules R1–R8
  re-classify them in read-only SQL for the weekly page. No migration; the live views are unchanged.

### A4. Dashboard and script defects

| Group · score | What | Status |
|---|---|---|
| **Fixed in branch (dashboard scripts)** | C1 (D15): any unknown flag wrote to PostHog; now exactly one mode is required and a bad flag exits before anything runs. C2/C3 (D16): `--apply` flipped a project default (now only `--apply --project-filters` touches it), and the name-matching upsert overwrote same-named insights (now only managed insights are updated). C6 (D03): "paid_rate" divided unjoined populations. C7 (D01, D02, GM-02): trials were read as paid, and the funnel was in the wrong order. C11 (D13): server and web events showed as "unmapped". C17 (D05): features that are unavailable got a "Remove" verdict. | In code, not applied. The owner runs `node scripts/posthog/setup.mjs --dry-run`, `--verify` (needs a new personal API key: 403 on 12 Oct), then `--apply` (final design §G.3). **Owner setting.** |
| **Labelled LEGACY only (dashboard scripts)** · 9 | C4 (D04, LIVE-05): "active users" includes lifecycle, server and web events; [OBS] PH 30d, 72 of 275 "active" persons were web-only Lab visitors. C5 (D11): unlabelled persons. C8 (D17): immature cohorts counted as non-returners. C15 (MAP-1): route-to-feature mis-bookings. C16 (D18): onboarding % from unjoined counts. C22 (D12): labels summed across rows. C23 (D24): all-zero weeks hidden. C27 (D10): sign-up funnel order. C28 (D19): current build read as sign-up build. C29 (EC-06): the scan wall counted as a failure. | Still misleading if read. Apply the remaining corrections from `design/metrics.md` §5, or stop reading these tiles. **Code (scripts).** (R3 S2 C3 ÷ E2) |

### A5. Privacy items the branch cannot finish (owner or legal)

| ID · score | Issue | Fix · ship via · owner type |
|---|---|---|
| **GeoIP** (LIVE-21, critic §3.11) · 18 | [OBS] PostHog GeoIP adds city and latitude/longitude to every app event, and a postcode to about half (PH 7d). The policy lists no IP, device or location data (`PRIVACY_POLICY.md:51-89`). | Add an ingestion property filter that drops `$geoip_city_name`, `$geoip_postal_code`, `$geoip_latitude`, `$geoip_longitude` and their `$initial_*` copies, keeping country. Update the policy. Fallback: `disableGeoip: true` by OTA. **Owner setting + legal.** (R3 S2 C3 ÷ E1) |
| **ID-02 / C15** · 9 | `delete-user` removes DB rows and the auth user, but the PostHog person and all events survive (`supabase/functions/delete-user/index.ts:178-213`). The policy promises deletion or anonymisation within 30 days (`PRIVACY_POLICY.md:159`) and removal from active systems within 30 days (`:195`). [OBS] PH 90d: `account_deletion_survey` 24 events from 23 persons. Those are attempts. | Prepared: `scripts/posthog/delete-deleted-persons.mjs`, which is dry-run by default. The owner creates `POSTHOG_DELETE_API_KEY`, confirms the persons-API parameters, then runs it weekly (§G.8). **Owner setting.** (R2 S3 C3 ÷ E2) |
| **B15** · 6 | The iOS privacy manifest marks UserID, DeviceID, PurchaseHistory and ProductInteraction as tracking for third-party advertising (`app.json:99-136`). That was added for AppsFlyer, which is gone. `expo-tracking-transparency` is still linked (`package.json:70`), though no app code calls it; on Android it pulls in the ads-identifier library (AD_ID permission [I]). `LEGAL_SUBPROCESSORS.md:24-25` says PostHog gets a hashed id and Sentry a user id; the code sends the raw uuid and no Sentry user. A 9 Oct audit lead says the App Store label reads "used to track you"; not re-checked, so confidence is code-only. | Set the four entries to Tracking:false. Remove the package. Update the App Store Connect privacy answers, Play Data safety and the subprocessor doc. **Store build + legal.** (R3 S3 C2 ÷ E3) |
| **Historic values** · 6 | Already stored in PostHog: invite codes, merchants, exact amounts, survey text and testIDs. Also raw ids in `$screen` names from pre-2.3.1 binaries. [OBS] PH 90d, all persons: for example `/goals/:uuid` 107 events, last seen 2026-10-07. No client change can remove them. | Decide whether to leave them or file a data-deletion request (§G.5). **Owner + legal.** (R2 S2 C3 ÷ E2) |
| **C14** · 4 | Server `checkin_pushed` sends a merchant key, with no timeout or uuid (`supabase/functions/atlas-checkin/index.ts:492-520,726-730`). The function is off by default behind `ATLAS_CHECKIN_ENABLED`. | Prepared in branch. First confirm whether it is live, then deploy (§G.6). **Server · owner.** (R1 S2 C2 ÷ E1) |
| **D26** · 2 | Account ids and email fragments are committed in analytics files (`scripts/email/build-cohort.mjs:58-71`, `scripts/metrics/uk_activation_week1.sql:22-24`, `scripts/posthog/lib.cjs:22-23`). | Use synthetic ids, and read `is_internal` instead of a hard-coded list. **Code.** (R1 S1 C2 ÷ E1) |

---

## B. Product hypotheses [HYP]

Each one is a guess that the data supports but does not prove. None is encoded in events; they live only here and in
briefs. Read counts, not rates: the numbers are small.

### H1 · 12 · Payers convert outside the in-app paywall [HYP]

- **Evidence [OBS]:**
  - PH 90d: 0 `paywall.purchase` taps; `onboarding_offer` only viewed (3) and "not now" (2); 0
    `free_trial_started`; 0 `subscription_started` from any source.
  - DB 90d: 4 real users gained the `stash_pro` marker (a trial also sets it). 2 real users show paid store evidence
    on 10–11 Oct.
  - Code: offer, creator and promo code paths send no client purchase event (GM-26).
- **Why it is not proof:** the numbers are tiny, the marker also counts trials, and the current server billing
  mapping (webhook v60) only went live on 10 Oct.
- **Test:** the owner reads the RevenueCat history for those users (read-only): store, offer code, period type. From
  now on, webhook v60 events carry `store` and `period_type`, and offer codes go to the store-offer ledger.
- **Decision:** paywall design, or offer-code distribution?
- **Owner type:** research. (R2 S3 C2 ÷ E1)

### H7 · 12 · Most never-identified installs are review or pre-launch devices [HYP]

- **Evidence [OBS]:**
  - PH 30d: 104 persons sent `Application Installed`, and 86 of them (83%) never identified.
  - App persons by country (identified in brackets): US 59 (5), GB 70 (30), NG 47 (22).
  - Android 2.3.2 build 20 is on the Play alpha track only, yet shows 7 non-internal persons, all US, none
    identified.
- **Why it is not proof:** country comes from GeoIP, `Application Installed` also fires on reinstall, and there is no
  emulator flag yet.
- **Test:** after the OTA, filter on `$is_emulator` and `app_environment`. Compare with the store-download export.
- **Decision:** is onboarding and sign-up the real bottleneck, or is the drop mostly test devices?
- **Owner type:** research. (R3 S2 C2 ÷ E1)

### H3 · 9 · Itemised expense logging is a habit for very few people [HYP]

- **Evidence [OBS]:**
  - DB 30d: logged spend was 43 rows from 8 accounts. One account holds 27 of 56 manual expense rows (48%). The median
    is 2 rows per account, and 5 accounts logged once.
  - Strict actions 30d: 247 of 328 (75%) are scan-import rows (statement imports) from 2 accounts.
- **Why it is not proof:** 30 days and tiny numbers. The DB drops deleted accounts. PostHog sees about half the rows.
- **Test:** WMTU v2 by task, with new, retained and reactivated, over at least 4 complete local weeks
  (`weekly_money_task_users_v2.sql`, in the branch). Its first run (12 Oct, `04-baseline` §12) found 0 to 4 accounts
  with an expense-family task in each complete week since 24 Aug, and at most 2 typing expenses on 2+ days in a week:
  counts that fit the hypothesis but cannot test it yet. Add `expense_log.intent` answers [SELF] once there are 20 or
  more.
- **Decision:** which job to make first-class: logging, check-in or the weekly plan.
- **Owner type:** research. (R3 S3 C2 ÷ E2)

### H2 · 6 · Account deletion is a large churn route [HYP]

- **Evidence [OBS]:**
  - PH 90d: `account_deletion_survey` 24 events from 23 persons.
  - DB 90d: 27 `account_delete` rows in `exit_surveys`. These are anonymous by design.
  - DB 90d: 52 real sign-ups.
- **Why it is not proof:** the survey fires before the server call, so it counts attempts, including people talked out
  of it. Deleted accounts vanish from DB counts. PostHog persons and DB accounts are different units, so no rate is
  computed here.
- **Test:**
  - The prepared `account_deletion_result` gives confirmed outcomes after the OTA.
  - The owner can read `delete-user` function logs now.
  - Exit-survey reason codes give the why [SELF].
- **Decision:** do deletion reasons point at a fixable product problem?
- **Owner type:** research. (R2 S3 C1 ÷ E1)

### H4 · 6 · Balance check-in reaches more people than itemised logging [HYP]

- **Evidence [OBS]:** DB 30d strict actions:
  - balance correction: 25 actions from 12 accounts;
  - money out: 34 from 5;
  - goal contribution: 10 from 7;
  - money in: 7 from 3.
- **Why it is not proof:** v1 definitions and small numbers. Both reminders default to 20:30, so prompts may drive it.
- **Test:** WMTU v2 by task (a hand query on the v2 rules: the file prints totals and the expense family only).
  `timing_v2.sql` splits tasks done within ±60 minutes of the user's own reminder from the rest; its first run
  (12 Oct) had 5 such tasks out of 79, an insufficient sample.
- **Decision:** is the check-in the core habit to design around?
- **Owner type:** research. (R3 S2 C2 ÷ E2)

### H6 · 4 · Most "manual income" rows are automatic payday credits [HYP]

- **Evidence [OBS]:**
  - DB 30d: manual income was 72 rows from 30 accounts, against manual expense 56 from 13.
  - Code: the client payday credit writes with the default source 'manual' (SN-10).
- **Why it is not proof:** `source='manual'` means "not a statement import", not "typed by the user".
- **Test:** aggregate-only SQL that splits income rows by writer (external id prefix, category).
- **Decision:** is income logging a real user job worth its own surface?
- **Owner type:** research. (R2 S2 C1 ÷ E1)

### H8 · 4 · Android users return less because they get no push [HYP]

- **Evidence [OBS]:** DB: 63 non-internal users have push tokens, all iOS, and none on Android, so Android push is
  *feature unavailable*. No
  retention split by OS exists yet.
- **Why it is not proof:** there is no OS split, and Android persons are polluted by pre-launch devices (H7).
- **Test:** a hand query can split WMTU by `profiles.platform` now (CORE-01 correction); the v2 file splits by
  market only. After FCM ships, compare Android
  before and after by calendar, with at least 2 complete weeks on each side.
- **Decision:** how urgent is the FCM store build?
- **Owner type:** research. (R2 S2 C1 ÷ E1)

### H9 · 3 · The App Store privacy label costs installs [HYP]

- **Evidence:**
  - Code [OBS]: the manifest declares four data types as advertising tracking (`app.json:99-136`).
  - The "used to track you" label text is a lead from the 9 Oct audit, not re-checked.
- **Why it is not proof:** there is no conversion data, and any before/after is confounded.
- **Test:** the owner checks the live label. After B15 ships, compare product-page conversion in App Store Connect
  before and after.
- **Owner type:** research + legal. (R3 S2 C1 ÷ E2)

### H5 · 2 · Quick Expense opens that end without a save mean friction [HYP]

- **Evidence [OBS]:** PH 30d, Home entry: `log_sheet_opened` 30 events from 7 persons, then `transaction_logged` 18
  from 4.
- **Why it is not proof:** opens include sheets hidden behind Face ID (EXP-06). Online save failures send nothing
  (EXP-07). People may open the sheet just to look.
- **Test:** after the OTA and cutover, read the journey dashboards J1/J2: outcome, `exit_via`, `had_amount` and
  `last_stage` per `user_open` journey. Read at 20 or more people.
- **Decision:** fix the form, or fix reliability?
- **Owner type:** research. (R2 S2 C1 ÷ E2)

---

## C. Measurement gaps that remain after this branch

What we still cannot answer, why, and what closes each gap. The branch's own new events count only after the OTA
(G0).

| ID · score | What we can't answer, and why | What closes it · owner type |
|---|---|---|
| **G1** · 18 | **Who is a real user.** Internal devices make up about half of app events: [OBS] PH 30d, 8 internal persons sent 21,878 events against 21,713 from 203 non-internal persons. The internal flag misses devices that never signed in. "Active users" includes 72 web-only Lab persons out of 275. Events from before schema 2 cannot be split by environment (*missing data*). | The owner runs `mark-internal.mjs` (dry run, then apply) for the App Review demo account. After the OTA, add `app_environment = production AND $is_emulator != true` to the PostHog test-account filter (§G.3, §G.11). **Owner setting.** (R3 S2 C3 ÷ E1) |
| **G2** · 18 | **Payer and revenue truth.** [OBS] PH 90d: 0 `subscription_started`. Server billing events carry `source` and `environment` only from webhook v60 (10 Oct), and still miss non-UUID ids and four event types (LIVE-01). The founder page expects `revenue.json` and `store_downloads.json` (*missing data* until supplied). | The owner supplies both files weekly (§G.11). RevenueCat stays the payer truth. **Owner setting.** (R2 S3 C3 ÷ E1) |
| **G0** · 13.5 | **Nothing new is collected until users run the new bundle.** `$app_version` is the binary, so OTA reach is invisible today (LIVE-04). [OBS] PH 30d: JS from 29 Sep (`screen_time`) reached 1 of 85 persons on the 2.2.6 binary, against 39 of 42 on 2.3.1. The cutover needs at least 80% of signed-in weekly actives on schema 2, per OS. | Check native modules in the live binaries, run `test:release` and the release-device QA, then OTA per runtime (§G.1, §G.2). Read coverage on Measurement health tile H1, which needs a new PostHog personal API key first (the local one got 403 on 12 Oct, so no v2 HogQL has been validated). **Owner + code.** (R3 S3 C3 ÷ E2) |
| **G3** · 13.5 | **Where users come from.** [OBS] PH: `attribution_recorded` 3 events, all "unknown" (10–11 Oct); `acquisition_source` on 4 of 501 persons; `deep_link_opened` 0 in 90d (*no observed use*). Lifecycle and marketing email CTAs cannot open the app (*feature unavailable*, GM-05); some transactional links such as `/join` and `/add-friend` can. iOS App Store campaigns are invisible to apps by design. "Source" means the strongest evidence ever, not first touch (GM-16). | (1) The prepared `account.discovery` question [SELF]: disabled; the owner stages it after device QA (§G.7). (2) The store-download export. (3) Forward UTMs from `marketing-site/log-today.html:147,167`, and add CTA paths to AASA and the Android intent filters (store build). **Research + owner + code.** (R3 S3 C3 ÷ E2) |
| **G4** · 9 | **The paywall journey.** `paywall_viewed` fires only after offerings load and is lost on a fast close; it cannot say if a trial was offered (GM-07). The main paywall sends nothing for cancel, failure or pending (GM-06). The generic 402 handler loses the gated feature for server-side 402s (GM-08). [OBS] PH 90d: `trigger` set on 17 of 46 views. The experiment arm can be the lifetime offering (GM-24). *Missing data.* | `paywall_opened` and `purchase_outcome`, plus an `experiment_offering` property. All are deferred from v1. **Code, OTA.** (R2 S3 C3 ÷ E2) |
| **G10** · 6 | **Analytics opt-out and consent.** There is no opt-out, and analytics starts at module load before any notice (ID-09). The SDK's `optOut` would not purge the queue, and `reset()` clears the opt-out flag, so it would need re-applying (CORE-21). | An owner and legal decision (§G.9). If built: a Profile switch whose gate fails closed and is re-applied after every reset. **Legal, then code.** (R3 S3 C2 ÷ E3) |
| **G5** · 6 | **Where Pro came from.** Server grant paths (referral, promo, win-back, creator gift days, retention, family) send no PostHog event, and no person property holds the access source. Some client events hint at it (`referral_redeemed`, `creator_code_redeemed`, `retention_grant_result`), but nothing durable. The client knows `revenuecat` vs `profile` but never sends it (GM-12, corrected). Gifts look like purchases (GM-09). *Missing data.* | `entitlement_state` or `pro_access_source` (deferred), plus a server `pro_access_granted` from the grant RPCs. **Code + server.** (R2 S2 C3 ÷ E2) |
| **G7** · 6 | **Money tasks outside expenses.** Nothing is sent for: budgets, shopping lists, net worth, goal journal, joining a goal, notification preferences (COV-1); income, payday credit and manual balances (EXP-09); edits and deletes of goals, pots, debts, cards, bills, subscriptions and split bills (critic §2); Atlas create-goal, create-pot, update-budget and planned-bill proposals; applying a statement import (EC-03). Net counts can't be derived: [OBS] 30d, PH `goal_created` 16 events from 9 persons, against DB 12 goals from 8 creators. | `money_task_completed` (deferred; it needs an emitter and an owner per task). Until then the DB is the only source. **Code.** (R3 S2 C3 ÷ E3) |
| **G8** · 6 | **The feature exposure framework.** Reach counts exposure, system and resumed-screen events as use (DASH-1, D04). `FeatureUnavailable` sends nothing, and there is no `is_pro` or `home_variant` (GATE-1). Some routes map to the wrong feature: `/spending` is Pots but maps to budgets (MAP-1). The registry guard cannot see dead builders (TEST-1). | Registry `kinds`, `feature_unavailable_viewed`, `entitlement_state` and `home_variant` (all deferred), plus corrections C4 and C15. Until then, do not read feature-reach tiles as use. **Code.** (R3 S2 C3 ÷ E3) |
| **G11** · 6 | **Deleted accounts in DB rates.** `delete-user` leaves no record, so DB rates exclude deleted accounts and lean upward, while PostHog keeps them (critic §3.3). | An aggregate deletion counter in Supabase (a migration), next to the prepared `account_deletion_result`. **Code + server.** (R2 S2 C3 ÷ E2) |
| **G6** · 4 | **The AI ladder.** Atlas sends events only on success: nothing for send intent, error, timeout, network, stop-waiting or latency (AI-1). Quota is the exception. Simulator, Atlas memory, goal-coach success and most Atlas proposals send nothing (AI-2). Thumbs ratings live only in Supabase `ai_feedback` (AI-3). `ai_calls` has no request id or cost (AIOPS-1). Solon funnel steps come from different screens (SOLON-1). *Missing data*; region tax chat is *feature unavailable*. | `ai_request_outcome` and `ai_reply_rated` (deferred), plus a client request id in `ai_calls.meta`. **Code + server.** (R2 S2 C2 ÷ E2) |
| **G12** · 4 | **No self-reported answers yet.** The feedback card (intent and discovery) ships disabled, so there are no [SELF] answers until the owner turns it on. Read it only at 20 or more answers, and only for established users (72 h or older). | Owner stages 0 (no row) → 1 (internal) → 2 (all) with `supabase/manual/feedback_prompt_v1.sql`, after device QA, including VoiceOver, TalkBack, Arabic and large text (§G.7). **Owner setting.** (R2 S2 C2 ÷ E2) |
| **G13** · 4 | **Statement import outcomes.** `statement_scan_started` has no outcome event on several exits (EC-05). Applying a Money Scan result sends nothing (EC-03). The statement review toggles are untracked (EC-13). | `statement_scan_finished{outcome}` and `statement_import_applied`. **Code, OTA.** (R1 S2 C2 ÷ E1) |
| **G14** · 4 | **Plan history.** `weekly_plans` keeps one row per user, so earlier weekly saves leave no trace (SN-12). | An append-only plan-save log (a migration). **Code + server.** (R2 S2 C2 ÷ E2) |
| **G9** · 4 | **Notification delivery.** `push_tickets` starts on 11 Oct (58 rows) and has no user id or touch key. Receipts are deleted after the sweep. There is no client receive listener, and many notify-* senders keep no send record (GM-04). Permission events use two vocabularies, and there is no token-success event (GM-15). [OBS] PH 90d: `notification_opened.kind` unknown on 4 of 10. Email "delivered" events are ignored. Android is *feature unavailable*. | A `push_sends` table written by the shared sender (migration + server). A per-send id echoed on `notification_opened` (SN-19). One wrapper for permission events. The owner checks the Resend webhook settings. **Code + server + owner.** (R2 S2 C3 ÷ E3) |
| **G15** · 3 | **Bulk history rewrites.** Currency "Convert" re-multiplies every money row with no audit row or event (`context/CurrencyContext.tsx:463`). Retroactive rules rewrite categories; [OBS] 0 real users have rules (*no observed use*). | An audit row per bulk rewrite (migration) or a `currency_converted` event. **Code.** (R1 S2 C3 ÷ E2) |
| **G16** · 2 | **Crashes cannot be joined to behaviour.** There is no Sentry user, and PostHog error tracking is off (ID-17). | A `fatal_error` event that carries the error type only. **Code.** (R2 S1 C2 ÷ E2) |
| **G17** · 2 | **In-app language.** Only the device `$locale` is sent (critic §3.12). | Add a language property. **Code.** (R1 S1 C2 ÷ E1) |

**Deferred by design, with no action now** (final design §0):

- install activation A1;
- habit segments and payday analysis;
- the feature decision matrix and value linkage;
- `offline_queue_flushed` and `offline_dead_letter_restored`;
- the scanner done-step feedback placement;
- the Atlas legacy "planned expense" surface.

**Reading rule for late events (LIVE-17).** About 1% of last-day events arrive late, and lifecycle and screen events
have a tail of several days. Read week W−1 as provisional and re-read W−2 as final (final design §F.3).

**Reading rule for older DB weeks (SN-11).** `recorded_at` was back-filled from the client-supplied `created_at` for
rows written before its migration reached production, so older weekly DB series use a different clock (backdated for
scans and imports). The file prefix says 18 Aug, but the real boundary is the production apply time: check it in the
DB before comparing trends across it.

---

Sources: `design/final_design.md` (it wins where the inputs differ), `evidence/2026-10-11/findings-index.md` (the corrected
text is used where a verdict was "partly"), `evidence/2026-10-11/live.md`, `evidence/2026-10-11/critic.md`, `evidence/2026-10-11/growth_money.md`
and the other audit notes in `evidence/2026-10-11/`. Related handoff documents:
`03-privacy-identity-data-quality.md`, `04-baseline-2026-10-11.md` and `05-weekly-review.md`.
