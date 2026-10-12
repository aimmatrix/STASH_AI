
# core  (events=307, findings=24)

- CORE-01 high coverage_gap [partly]: No OS / platform on any PostHog event (iOS vs Android cannot be split)
    CORR: No client event carries $os, $os_version, $device_name/$device_manufacturer or $is_emulator, and nothing registers a platform super prop. iOS and Android can still be told apart, but only roughly: $app_build comes from expo-application, and the iOS buildNumber (146) and Android versionCode (22) are in ranges that do not overlap. Server-side RevenueCat events carry `store`. For signed-in users, Supabase profiles.platform can be joined in. So there is no clean OS field. Severity is closer to mediu
- CORE-02 high coverage_gap [confirmed]: No OTA update id, channel, runtime version or environment on events; dev builds write to prod
- CORE-03 high privacy_risk [confirmed]: Exact money amounts and a bearer invite code are sent to PostHog
- CORE-04 medium privacy_risk [confirmed]: Free text derived from user input is sent unscrubbed
- CORE-05 medium privacy_risk [confirmed]: Touch autocapture ships database ids, dates and another user's id via testID
- CORE-06 medium reliability_risk [confirmed]: Batches are dropped permanently on HTTP errors; queue overflow is silent
- CORE-07 medium reliability_risk [partly]: PostHog host/token can ship missing in native builds; SDK default host is US while project is EU
    CORR: POSTHOG_HOST and POSTHOG_PROJECT_TOKEN are still TEMPORARY optional exemptions in the native build gate, so a store build can ship without them. With no token, analytics are silently disabled. With a token but no host, the SDK sends to the US default instead of EU. The OTA path does require both. The claimed mechanism, that an EU key on the US host gets a 4xx so CORE-06 drops every batch, is unverified. [I] PostHog's capture endpoint usually accepts any well-formed project token with 200 and dro
- CORE-08 medium reliability_risk [confirmed]: No-op fallback client crashes PostHogProvider (the failure it was built to survive)
- CORE-09 high coverage_gap [partly]: sign_up likely missed for onboarding email sign-ups and is once per install
    CORR: The core gap is real. The onboarding SavePlanScreen email path calls signUp() without markSignUpOnce, and confirm-email/verify-email fire nothing. So email sign-ups through onboarding record sign_up only if the user taps the confirmation link within 60 s of creating the account. signup.tsx's own comment admits verification usually takes longer. The 'never cleared' part is wrong for the common case: Profile → Sign out and account deletion run AsyncStorage.clear(), which wipes analytics:signup_v1,
- CORE-10 medium semantics [partly]: activated is once per install, flagged before capture, and counts one Atlas message
    CORR: Confirmed mechanics: the flag is written before capture, the first_action triggers include atlas_message, affordability_check, solon_call, goal_created, balance_checkin and transaction_logged, and the comment citing smart import is stale. Two corrections. First, the flag is not 'never cleared on sign-out': in-app sign-out and account deletion run AsyncStorage.clear(), so after a sign-out and sign-in the same person can fire `activated` again. It is neither once per install nor once per person. I
- CORE-11 medium dashboard_misleading [confirmed]: Amount bands are currency-blind and two banding vocabularies coexist
- CORE-12 medium dashboard_misleading [confirmed]: Mount-time events carry the previous screen's $screen_name
- CORE-13 medium semantics [partly]: identified_only is effectively 'always' after first launch; early events personless
    CORR: Core confirmed. personProfiles defaults to identified_only. The first install-attribution commit calls setPersonProperties, which persists EnablePersonProcessing=true, so on a fresh install every event after about 3.8 s is person-processed. Earlier events (Application Installed/Opened, first screens) go out with $process_person_profile=false. [I] Their $set/$set_once is ignored. Corrections: the commit happens only when no attribution record is stored (first launch) or a new touch arrives, not o
- CORE-14 medium duplicate [partly]: subscription_started (and subscription_cancelled) used by both client and RevenueCat webhook
    CORR: subscription_started is emitted by both the client (paywall and onboarding offer) and the RevenueCat webhook, so the same purchase can produce two events per person. subscription_cancelled is not a duplicate today: the client builder Analytics.subscriptionCancelled has no call sites, so only the webhook emits it. Server events already carry source='revenuecat_webhook', so the two are separable now by filtering on `source`. Client events carry no source. The deterministic uuid dedupes only webhoo
- CORE-15 low duplicate: identifyUser defeats SDK $set dedupe and gives first_seen_at two meanings
- CORE-16 low dashboard_misleading: Touch autocapture is noisy and hard to interpret
- CORE-17 low coverage_gap: Ten events defined but impossible to fire (no caller)
- CORE-18 low semantics: Session and screen-view semantics inflate counts
- CORE-19 low privacy_risk: No central property allowlist; 153 builders pass caller objects through
- CORE-20 low reliability_risk: Synchronous full-file persistence on every event
- CORE-21 low privacy_risk: No user-facing analytics opt-out; SDK optOut would not purge the queue
- CORE-22 low privacy_risk: Smaller identifiers shipped raw (request ids, reversible merchant hash, creator code)
- CORE-23 low naming: Duplicate route normaliser and stale naming
- CORE-24 low ok: Route normalisation, deep-link attribution and non-blocking design are sound

# identity  (events=39, findings=21)

- ID-01 high coverage_gap [partly]: sign_up never fires for email sign-ups in the live onboarding flow
    CORR: In the live plan onboarding flow, sign_up almost never fires for email sign-ups, though 'never' is too strong. SavePlanScreen's email path sends only signup_method_selected and never calls markSignUpOnce. The only remaining path is trackSignUpIfNew on SIGNED_IN, which fires only if the confirm link is opened and the session exchanged within 60s of signUp. That is possible but rare. 'Email confirmation is on in production' is backed only by a code comment, not by config in the repo. If confirmati
- ID-02 high privacy_risk [confirmed]: Account deletion leaves the PostHog person and all events; policy promises removal
- ID-03 high privacy_risk [confirmed]: Exit-survey free text sent to PostHog under the identified user
- ID-04 medium privacy_risk [confirmed]: Raw merchant names in check-in events (client and server)
- ID-05 medium privacy_risk [confirmed]: Exact money amounts in goal_reserve_notice, checkin_advised, selfclaim_finalized
- ID-06 medium privacy_risk [confirmed]: User-typed or user-derived strings: product query, BNPL provider, goal invite code
- ID-07 medium coverage_gap [confirmed]: Main Profile sign-out sends no sign_out event and skips RevenueCat logout
- ID-08 medium semantics [partly]: AsyncStorage.clear() on sign-out/delete wipes per-install analytics guards and attribution
    CORR: The core is right. Both Profile sign-out and delete-account cleanup run AsyncStorage.clear(). That wipes analytics:activated_v1, analytics:signup_v1, attribution:v1, attribution:referrer_read_v1 and attribution:synced_v1, so activated can fire again for the same person after re-sign-in. Conversely, AuthContext.signOut and server-side sign-outs keep these flags. A second account on the device then never fires activated and gets the device's attribution synced to its profile, because the synced ke
- ID-09 medium privacy_risk [confirmed]: No user-facing analytics opt-out; analytics starts before any notice
- ID-10 medium privacy_risk [partly]: iOS privacy manifest still declares tracking/third-party advertising; ATT library still linked
    CORR: Core confirmed. The iOS privacy manifest declares UserID, DeviceID, PurchaseHistory and ProductInteraction as Tracking:true with purpose ThirdPartyAdvertising. Commit 59a891ec says this was added because these 'reach AppsFlyer against the IDFA'. Yet NSPrivacyTracking is false, AppsFlyer is gone (no lockfile entry), and the policy says there is no advertising. expo-tracking-transparency is still a dependency, and with no autolinking exclude it is linked into both native builds. One detail is over
- ID-11 medium coverage_gap [partly]: analyticsPrivacy.test.ts guards 13 calls only; no generic guard over all events
    CORR: Core confirmed: the privacy test checks exact shapes for a hand-picked set of builders, and nothing forces new builders or direct track() calls into it. The counts are off. It has 14 builder test cases covering 12 distinct builders, not 13 calls: transactionLogged, potDeposited, potWithdrawn, goalCreated x2, eventCreated, eventCompleted, subscriptionStarted x2, merchantNudgeShown, savePlanCreated, roundupSwept, splitClaimMade, moneyFormAtlasDeepDive. The Analytics object has about 254 builders, 
- ID-12 medium duplicate [confirmed]: subscription_started sent by both client and RevenueCat webhook for the same person
- ID-13 low semantics: Every install becomes a PostHog person before sign-in; persons ≠ accounts
- ID-14 low semantics: No PostHog reset on a direct account switch (no SIGNED_OUT in between)
- ID-15 low naming: identify on every token refresh/launch: extra $set and flag reloads; first_seen_at naming
- ID-16 low naming: Subprocessor doc says hashed PostHog id and Sentry user id; code sends raw uuid and no Sentry user
- ID-17 low coverage_gap: Crashes cannot be joined to behaviour (no Sentry user, PostHog error tracking off)
- ID-18 low privacy_risk: Raw error messages as event/tag values
- ID-19 low privacy_risk: Pseudonymous ids leak via autocapture testIDs, reversible merchant hash, weak paywall route normaliser
- ID-20 low reliability_risk: Native builds may ship with analytics silently disabled (PostHog pair still optional in check-env)
- ID-21 low ok: Verified OK: AppsFlyer removed, no other ad/analytics SDKs, Sentry scrubbing, anonymous-session identity, screen/URL scrubbing

# expense_capture  (events=36, findings=21)

- EC-01 high coverage_gap [confirmed]: Screenshot scanner has no funnel events for start, result, failure, review or save
- EC-02 high semantics [confirmed]: Each scan batch adds N transaction_logged events with no surface, income rows included, queued rows dropped
- EC-03 high coverage_gap [confirmed]: Applying a statement import (subscriptions + budget) fires no event; smart_import_completed has no caller
- EC-04 medium dashboard_misleading [confirmed]: Historical smart_import events and 'smart import' activation read as a live drop
- EC-05 medium reliability_risk [confirmed]: statement_scan_started has no outcome event on several exits
- EC-06 medium dashboard_misleading [confirmed]: statement_scan_failed counts the 402 free-scan wall as a health failure
- EC-07 medium coverage_gap [partly]: No method or input-kind property anywhere, so bank-app screenshots and paper photos cannot be told apart
    CORR: The core point holds: no event property records the capture method or the file kind. Bank-app screenshots, paper-statement photos and library photos picked through the camera's escape hatch all arrive as the same 'screenshots' or row events, and CSV, TXT and PDF share one 'files' count. Some details are wrong. On /scan-expenses, library-versus-camera intent is visible through $autocapture taps (scan.choose versus scan.camera), but the camera path's library escape hatch is not. The StashCamera ci
- EC-08 medium coverage_gap [confirmed]: Receipt-to-expense: no link from read to save, and failures untracked
- EC-09 medium coverage_gap [partly]: Connected-bank imports: zero events, synced rows stored as source 'manual', feature off by default
    CORR: Bank linking and syncing fire no client or server analytics event, and synced rows default to source 'manual'. Two parts are wrong. First, truelayer-sync uses its own TransactionInsertRow interface (no source), not EbTransactionRow; only enablebanking-sync uses EbTransactionRow, and truelayer-cron-sync also inserts with no source. Second, 'feature off by default' only blocks linking new banks. Existing active or error connections are still synced on every Home focus (throttled to once per 5 minu
- EC-10 medium semantics [confirmed]: DB transactions.source conflates capture methods
- EC-11 medium coverage_gap [confirmed]: Money Scan opened from Home is a modal with no $screen and no entry or surface property
- EC-12 medium reliability_risk [partly]: Scan failures reach neither Sentry nor PostHog; no client timeout; ai_calls misses CSV and cache paths
    CORR: The core is right. No scan or statement path reports to Sentry. invokeAuthedFunction passes no timeout, although functions-js supports one. The analyze-bank-statement cache hit (checked before the Pro gate, for PDF or image uploads only) and the deterministic CSV path return with no model call, so they write no ai_calls rows, and ai_calls is per model attempt. One detail is wrong: reportAiError is not used only in chat mapping. It also covers ai_insights (lib/gemini_v2.ts:740, :744) and atlas_ch
- EC-13 medium coverage_gap [confirmed]: No extraction-quality signal from the review step
- EC-14 low coverage_gap: Onboarding statement scan tracks only its start
- EC-15 low privacy_risk: merchant_hash on scan_subscription_* is a reversible pseudonym of the merchant
- EC-16 low naming: Naming collisions and dead values in scan analytics
- EC-17 low dashboard_misleading: Feature registry puts CSV export under 'scanner' and spreads the scan journey over five features
- EC-18 low semantics: transaction_logged 'currency' mixes symbols and ISO codes
- EC-19 low semantics: Subscription reconcile: cancel and skip-all untracked; Fix with no match logs 'declined'
- EC-20 low ok: Onboarding spend scan funnel is complete (OK, with one caveat)
- EC-21 low ok: Privacy guardrails hold on capture events (OK)

# expense_manual  (events=23, findings=21)

- EXP-01 high coverage_gap [confirmed]: Transaction edits and deletes are invisible in both PostHog and the DB
- EXP-02 high coverage_gap [confirmed]: Offline sync outcomes are untracked; queued expenses count as logged even if later parked
- EXP-03 high dashboard_misleading [partly]: transaction_logged mixes expense and income and excludes most money entries; the '12 vs 85' gap is definitional
    CORR: The core is right. transaction_logged has no type or direction property and fires for income from the statement scanner and from Atlas proposals. Add cash, payday and onboarding spends never fire it. Check-in and check-in labelling don't fire it either, but they have their own events: balance_checkin_saved and balance_checkin_labelled. So they are tracked, just under different names, and the proposed fix of firing transaction_logged on labelling would double-count against balance_checkin_labelle
- EXP-04 medium duplicate [partly]: Voice and Siri saves emit two events per expense, and replays re-emit both
    CORR: Confirmed: each committed voice or Siri expense emits both transaction_logged (surface siri or dictation) and voice_expense_logged. That is by design: voice_expense_logged is the voice-only companion event, so it duplicates only if someone sums the two. Also confirmed: log_siri_expense returns only a uuid, with no inserted flag, on a duplicate request id. Not supported: the claim that a siri-action remount replays the side effects and events. performSiriAction runs afterVoiceExpenseLogged only a
- EXP-05 medium naming [confirmed]: Surface and entry tags mislabel where an expense came from
- EXP-06 medium semantics [confirmed]: log_sheet_opened counts opens hidden behind the Face ID vault
- EXP-07 medium reliability_risk [confirmed]: Online Quick Expense shows 'Saved' and closes before any server write; lost saves and failures are silent in analytics
- EXP-08 medium coverage_gap [confirmed]: Validation and failure funnels are entirely uninstrumented
- EXP-09 medium coverage_gap [confirmed]: Income, payday credit and manual account balance changes have no analytics
- EXP-10 medium reliability_risk [partly]: Offline queue read-modify-write has no lock, and fallback rows can wait for the next connectivity change
    CORR: The core is confirmed. enqueue, dequeue, park, markSettled, recordAttempt and restoreDeadLetter all do unlocked getQueue→modify→setItem on the same AsyncStorage key, and syncInProgress serialises only flushes, so an enqueue that interleaves with a flush's dequeue or recordAttempt can be lost (inferred). The Quick Expense network-failure fallback never kicks a flush, while the scanner does. Overstated: 'nothing flushes on foreground' is not quite true. There is no explicit AppState trigger, but t
- EXP-11 medium reliability_risk [partly]: Add cash pot path keeps the income row when the pot update fails; a retry mints a new key
    CORR: The defect is broader than stated. Both the pot branch and the plain wallet branch of Add cash keep the inserted income row when their follow-up write fails: the pot update throws at :243 and the wallet RPC throws at :254, and neither deletes the row. Only the bank-account branch rolls back (:228-230). The finding's 'account and wallet branches do roll back or throw' wrongly implies the wallet path is safe. With external_id minted per tap, a retry after either failure inserts a second income row
- EXP-12 medium dashboard_misleading [confirmed]: transaction_logged.currency mixes currency symbols and ISO codes
- EXP-13 low semantics: activated and logging-streak signals fire for non-logs and for unconfirmed saves
- EXP-14 low naming: subscription_detected fires for manual adds, and Quick Subscription has no double-tap guard
- EXP-15 low coverage_gap: Logged-expense events lack prefill attribution and undo linkage; voice Undo is untracked
- EXP-16 low reliability_risk: Siri/voice saves that committed but could not be confirmed fire no analytics
- EXP-17 low semantics: Backdated expense time is synthetic and Siri cannot backdate
- EXP-18 low reliability_risk: quick_expense_category_suggested fires inside a React state updater
- EXP-19 low privacy_risk: bnpl_marked sends a user-typed provider string
- EXP-20 low ok: Amounts banded, no merchants, autocapture and screen params privacy-safe
- EXP-21 low ok: Quick Expense and Atlas idempotency prevent duplicate rows and duplicate transaction_logged

# features_ai  (events=182, findings=20)

- AI-1 high semantics [partly]: Atlas AI events only fire on success; no request, failure, interruption or latency events
    CORR: Atlas success events (atlas_reply_received at app/assistant/[id].tsx:2720, atlas_message_sent at :3019) fire only on a successful reply. No event marks send intent, error replies, timeouts, network failures, Stop waiting, or latency, and the 'AI features funnel' treats atlas_message_sent as 'sent'. Quota refusals are the exception. The client-side quota gate fires atlas_limit_reached (:3545 in sendMessage, :2253 in startNewChat). A server ATLAS_QUOTA in the catch (:3048-3051) opens the paywall, 
- DASH-1 high dashboard_misleading [partly]: Feature-reach dashboards count exposure, session-start and resumed-screen events as feature use
    CORR: Confirmed: reach, stickiness and retention-by-first-feature all use featureExpr over every non-$ event plus $screen, with no filter on resumed. They therefore count exposure, system and resumed-screen rows as feature use. The mechanisms are slightly different from what was claimed. copy_mode_active fires once per IncomeModeProvider lifetime per mode, so once per app launch for each signed-in, non-anonymous user whose profile read succeeds. It does not fire on every resolution. It still inflates 
- PRIV-1 high privacy_risk [confirmed]: Atlas check-in and split-bill events send a raw merchant name and exact money amounts to PostHog
- PRIV-2 medium privacy_risk [confirmed]: AI-derived and user-derived strings and tokens in event properties (product query, invite code, raw error text)
- ACT-1 high semantics [partly]: Activation is per install, wiped on sign-out, and counts opening the Solon call screen
    CORR: All the [V] points hold. Activation is gated on a non-user-scoped AsyncStorage key. Profile sign-out and account deletion wipe all AsyncStorage. solon_call activation fires on call-screen mount. The key also gates the PMF survey, the first-days gate and the rating push. smart_import activation was removed in 2f4ced12. The [I] point is imprecise. Profile sign-out clears the flag, so the next account to sign in after it, whether the same account or a different one, activates again. A second accoun
- ONB-1 medium semantics [confirmed]: onboarding_completed is not a value outcome; onboarding_drop_off is per-background, not terminal
- GATE-1 medium coverage_gap [partly]: No eligibility state on people or events; unavailable surfaces look like use or no-use
    CORR: Core confirmed. FeatureUnavailable emits no event, and the gated route's $screen still carries the gated feature. There is no is_pro person or super property, no home_variant or flag property, and no PostHog feature-flag reads in app code. Three details are wrong. (1) Person properties are not limited to the listed set. acquisition_source, acquisition_medium, acquisition_campaign, acquisition_method, acquisition_confidence and acquisition_ref are also set (lib/installAttributionCapture.ts:129-13
- AI-2 medium coverage_gap [partly]: Several AI surfaces have no product events at all
    CORR: Mostly confirmed. The group-goal AI summon emits only halal_search_shown. app/simulator.tsx, lib/simulator.ts and app/profile/atlas-memory.tsx have no analytics. useGoalCoachNote fires only goal_coach_fallback and never a success event. ActionProposalCard has no analytics for create_goal, create_pot, add_planned_bill, update_budget, contribute_to_goal, set_category_budget, edit_transaction, delete_transaction or plan_day. One correction: region tax chat is behind FeatureUnavailable while offThes
- AI-3 medium coverage_gap [confirmed]: Helpfulness feedback stored only in Supabase, on two surfaces; goal_coach_feedback never fires
- EXPO-1 medium reliability_risk [confirmed]: Home impression events are not tied to navigation focus on a retained tab; mixed dedupe
- MAP-1 medium dashboard_misleading [confirmed]: Route-to-feature mappings book Pots, Net worth and AI screens to the wrong feature or area
- COV-1 medium coverage_gap [partly]: Budgets, shopping lists, net worth, goal journal, joining a goal and notification categories have no task events
    CORR: The core is confirmed. The listed budget, plan, calendar, shopping-list, net-worth, goal-journal and join-goal files contain no analytics calls. budget_viewed has no emitter. goal_created fires only from the goals form, not from Atlas create_goal (ActionProposalCard → atlas_apply_plan_action RPC). The notification detail is wrong. The toggles are debounce-upserted to the user_notification_prefs table at app/profile/notifications.tsx:281-319 (upsert at :307-309), not to profile columns. Lines 133
- SOLON-1 medium dashboard_misleading [confirmed]: Solon funnel steps fire from different surfaces; duplicate and attempt-level events
- SOLON-2 low reliability_risk: solon_call_ended only from unmount cleanup; no per-turn latency
- AIOPS-1 medium coverage_gap [confirmed]: ai_calls has tokens and model latency but no cost, no request id and is per-attempt
- TEST-1 medium reliability_risk [confirmed]: Registry guard cannot detect dead builders; feature_nudge_shown stale but allowlisted
- SEM-1 low semantics: Mixed timing under one event name (settle_submitted, split_claim_made, goal_invite_shared)
- NAME-1 low naming: Naming inconsistencies across AI events and Atlas-logged transactions
- EXT-1 low dashboard_misleading: lab_* events in the PostHog project are not emitted by this repo
- OK-1 low ok: Screen tracking, param privacy, autocapture and server AI telemetry are sound

# growth_money  (events=51, findings=28)

- GM-01 high duplicate [partly]: subscription_started is emitted by both client and RevenueCat webhook under the same distinct_id
    CORR: In code, both the client (components/ProPaywallModal.tsx:422, components/onboarding/OfferStep.tsx:158, via lib/analytics.ts:724-734, with no `source` prop) and the RevenueCat webhook (revenueCatAnalytics.ts:91-96, sent from revenuecat-webhook/index.ts:235-242 and called at :465) send `subscription_started` under the same distinct_id (Supabase user id). They carry different UUIDs, so PostHog keeps both. The impact is narrower than stated. Funnels count people, not events, so setup.mjs:443-446, 55
- GM-02 high dashboard_misleading [confirmed]: "Paid" funnels and the paid-conversions chart measure trial starts, and drop direct purchases
- GM-03 high reliability_risk [confirmed]: Android push likely impossible: no FCM google-services config
- GM-04 high coverage_gap [confirmed]: Push sends are recorded only as 'Expo accepted', never as delivered
- GM-05 high coverage_gap [partly]: Email UTM links never open the app, so email → app attribution is impossible
    CORR: Lifecycle and marketing email CTAs can't open the app, so email → app attribution is not possible for them. That covers the site home (lifecycle-push/index.ts:56-64, lifecycleTouches.ts:243-266), /log-today (marketing-site/log-today.html:147,167 opens stashai://log-today and drops the UTMs), /paywall, /scanner and /support template paths, and Instagram or App Store links. However, 'cannot fire for email' is too absolute. Transactional emails whose CTA is a universal-link path go through withEmai
- GM-06 medium coverage_gap [confirmed]: Purchase cancel, failure and pending are not tracked on the main paywall
- GM-07 medium reliability_risk [confirmed]: paywall_viewed is lost when the paywall closes before RevenueCat offerings load, and it can't say whether a trial was offered
- GM-08 medium semantics [partly]: Generic 402 handler and /upgrade erase which feature gated the user
    CORR: The core claim holds. useEdgeFunctionError handles pro_required/402 with an Alert, sends no event, then router.push('/upgrade'), and /upgrade opens the paywall with trigger 'upgrade'. Callers are app/cashflow.tsx:159, app/split-bill/iou.tsx:102, create.tsx:369 and scan.tsx:586,689, so the gated feature is lost for these server-side 402s. The scope is wrong in one place. app/connected-accounts.tsx:399 (and app/plaid-connect.tsx:55, app/enablebanking-connect.tsx:103) first call openGlobalPaywall('
- GM-09 medium semantics [partly]: Server billing events mislabel gifts and lack the offering, offer code and gift flag
    CORR: In PostHog the finding holds. fireSubscriptionAnalytics runs whatever creatorGiftConfirmed says (index.ts:452-465), so a creator gift sends subscription_started (and trial_started if period_type is TRIAL). analyticsProps has no presented_offering_id, offer_code or gift flag. 'The ledger has none of these' is true only of revenuecat_webhook_events. Every App Store and Play event's offer_code is written by record_store_offer_event (recordStoreOfferEvent at revenuecat-webhook/index.ts:324-333, payl
- GM-10 medium dashboard_misleading [confirmed]: Sandbox RevenueCat events go to the production PostHog project
- GM-11 low coverage_gap: Webhook does not map UNCANCELLATION, SUBSCRIPTION_EXTENDED, TEMPORARY_ENTITLEMENT_GRANT, TRANSFER or PAUSED
- GM-12 medium coverage_gap [partly]: No PostHog signal for where Pro came from: paid, trial, promo, referral, creator, win-back
    CORR: The specific gaps are real. The client works out source 'revenuecat' vs 'profile' (server grant) and never sends it. There is no pro_access_source person prop. Server grant paths send no PostHog event; the only server captures are revenuecat-webhook and atlas-checkin. 'No PostHog signal for where Pro came from' overstates it, though. Event-level signals exist: client subscription_started/free_trial_started with trial_length/paid_intro; server events with period_type; referral_redeemed {reward_da
- GM-13 medium reliability_risk [confirmed]: notification_opened.destination is mostly 'typed', and many push types and local reminders route nowhere
- GM-14 low duplicate: Lifecycle and adhoc push taps fire both lifecycle_push_tapped and notification_opened, with different keys
- GM-15 medium semantics [confirmed]: Notification permission events are fragmented and use two vocabularies for `status`
- GM-16 medium semantics [confirmed]: Install source means 'strongest evidence ever', not first touch; codes and links can rewrite it at any account age
- GM-17 medium dashboard_misleading [confirmed]: Every install sends an 'unknown' baseline that can overwrite a stronger install source on the PostHog person
- GM-18 low semantics: Device attribution record survives sign-out and is written to the next account
- GM-19 low dashboard_misleading: analytics.account_labels.source_effective folds NULL (before capture existed) into 'unknown'
- GM-20 medium semantics [confirmed]: referral_redeemed means 'linked', and referral_referrer_rewarded lands on the referee's profile
- GM-21 low reliability_risk: Referral link 'shared' and 'opened' counts are unreliable
- GM-22 medium privacy_risk [confirmed]: goal_invite_shared sends the raw goal invite code, and fires on tap before the share happens
- GM-23 low privacy_risk: Free-text error messages are sent as event properties
- GM-24 low semantics: Experiment arm can be the 'lifetime' offering instead of RevenueCat's current (experiment) offering
- GM-25 low naming: Trial and promo naming: free_trial_started vs trial_started, and an unused client subscription_cancelled
- GM-26 low coverage_gap: Code-redemption paths emit no client purchase event, and promo_offer_returned.entitled is ambiguous
- GM-27 low ok: Positive: server billing capture has an exactly-once ledger and fixed event ids
- GM-28 low ok: Positive: touch keys, UTMs and screen params are allowlisted before they leave the device

# server_native  (events=13, findings=21)

- SN-01 high duplicate [partly]: subscription_started is emitted by both client and server for the same purchase; dashboard counts totals
    CORR: In code, one in-app purchase can produce two subscription_started events under the same distinct_id: one from the client on local success (trials included) and one from the revenuecat-webhook for INITIAL_PURCHASE/NON_RENEWING_PURCHASE (trials and sandbox included; only the main revision tags sandbox). Only the trend tile 'Paid conversions by product (90d)' (math 'total') counts both. The funnels and the sellFunnel HogQL count unique persons, so the duplicate does not inflate them. Server events 
- SN-02 medium semantics [confirmed]: 'subscription_started' means any new subscription including free trials, but funnels treat it as paid
- SN-03 high reliability_risk [confirmed]: Deployed revenuecat-webhook revision is unknown; main and the likely-deployed version emit different events and props
- SN-04 medium coverage_gap [confirmed]: Server billing events missing for anonymous RevenueCat ids, TRANSFER and UNCANCELLATION
- SN-05 medium reliability_risk [confirmed]: Server capture failures and missing key are near-silent; atlas-checkin has no timeout, uuid or warning
- SN-06 medium privacy_risk [confirmed]: checkin_pushed (server) and checkin_opened (client) send a raw merchant key
- SN-07 medium semantics [confirmed]: Server cron payday auto-save rows counted as deliberate pot moves in analytics.money_actions
- SN-08 medium semantics [confirmed]: Deliberate client goal withdrawals excluded as auto_goal_refund
- SN-09 medium semantics [confirmed]: is_real_expense counts automatic/server rows and diverges from money_actions; drives activation, cohorts and referral rewards
- SN-10 medium naming [confirmed]: transactions.source='manual' is the default for every automatic writer; not a provenance field
- SN-11 medium semantics [confirmed]: recorded_at back-filled from created_at before 18 Aug 2026: weekly series changes time basis
- SN-12 medium semantics [confirmed]: Plan actions keep only the latest save, so past plan activity is invisible
- SN-13 low semantics: Family chore/send-money income counted as the member's own action; removed-member refund counted as their contribution
- SN-14 low semantics: Debt payments from an account misclassified as bank_sync_import
- SN-15 low semantics: Round-up sweeps and statement backfills inflate action counts
- SN-16 low coverage_gap: Entry surface not recorded in DB; widget opens unattributed
- SN-17 low reliability_risk: Internal-account rule duplicated in several places with hard-coded ids
- SN-18 low semantics: Attribution is client-asserted via record_acquisition; equal-rank recorded touch beats DB-derived evidence
- SN-19 low coverage_gap: Server-side sends are DB-only; push→open join needs user_id+touch_key across stores
- SN-20 low ok: No native or background producer bypasses lib/analytics.ts
- SN-21 low ok: Canonical analytics views: sound access model and labelled exclusions

# dashboards  (events=48, findings=28)

- D01 high dashboard_misleading [confirmed]: subscription_started is read as 'paid' but includes free trials (and will be double-captured once the webhook capture is live)
- D02 high dashboard_misleading [partly]: Paywall -> trial -> subscription funnels have a structurally ~0 last step
    CORR: The funnel is mis-ordered and excludes non-trial purchases, but calling the last step 'structurally ~0' is too strong. A non-trial purchase never fires free_trial_started, so it can never get past step 2. For a trial, subscription_started is captured synchronously just before free_trial_started. PostHog timestamps each capture at call time to the millisecond, so the two events often share a timestamp. If PostHog matches same-timestamp events in step order, some trials will complete step 3. A lat
- D03 high dashboard_misleading [confirmed]: 'Feature -> gate -> paywall -> paid' table divides unjoined populations and labels it paid_rate
- D04 high semantics [confirmed]: Feature 'use' counts exposure (screen views, resumes, *_shown/_viewed/_offered events)
- D05 high dashboard_misleading [confirmed]: Digest 'Remove' rule treats unavailable features as unused; small-sample tag uses the wrong n
- D06 high semantics [confirmed]: Three incompatible definitions of activation / 'logged'; the documented north star uses the weakest
- D07 high semantics [confirmed]: is_real_expense counts subscriptions auto-billed on app open as user-logged expenses
- D08 medium semantics [confirmed]: Strict 'deliberate' money action includes the payday auto-save cron
- D09 high dashboard_misleading [confirmed]: 'Activation funnel' tile measures a mix of onboarding batch, chat and screen opens, then a second logged expense
- D10 high coverage_gap [confirmed]: sign_up missing for onboarding e-mail sign-ups; scorecard funnel step order is wrong
- D11 medium dashboard_misleading [confirmed]: Dashboards keep unlabelled persons (anonymous devices, App Review, internal phones pre-sign-in)
- D12 medium dashboard_misleading [confirmed]: Scorecard HogQL uses event-time person properties for is_internal/has_market and sums uniq persons across label rows
- D13 medium dashboard_misleading [confirmed]: Server-side events make people 'active' and pollute the Unmapped-events tile
- D14 medium privacy_risk [confirmed]: checkin_pushed sends a merchant key to PostHog, contradicting the documented privacy rule
- D15 medium reliability_risk [confirmed]: setup.mjs writes to PostHog on any unrecognised flag; docs disagree on --verify
- D16 medium reliability_risk [confirmed]: Insight upsert matches by exact name across the whole project and flips a project-wide default
- D17 medium dashboard_misleading [confirmed]: Retention-by-first-week-feature and the digest baseline count immature cohorts as non-returners
- D18 medium dashboard_misleading [confirmed]: Onboarding completion % is an unjoined ratio; 'biggest step loss' compares branches
- D19 medium semantics [partly]: Build/platform split in registered funnels uses the CURRENT app_version (survivorship)
    CORR: The mechanism is right: build = profiles.app_version, rewritten on every foreground, so it is the current build, not the sign-up build. The SQL rows are split by it, so a per-build reading of funnel_registered/value_retention_w4 has survivorship bias built in. But the rendered scorecard does not show per-build rates. It groups by cohort×market and prints the set of builds as a 'Platform / build' label, so the rendered 'newer build converts better' claim does not arise. The real rendered problem 
- D20 low dashboard_misleading: 'Push, email and links to app' counts any auto-fired event as 'did something'
- D21 low semantics: Session/time/retention tiles treat lifecycle and resume events as activity
- D22 low naming: Reminder -> check-in tile labels and step-1 definition
- D23 low naming: README/test claim '$app_opened' is excluded; RN lifecycle events are 'Application …' and count
- D24 low reliability_risk: Scorecard renderer hides all-zero weeks; smoke test silently skips value checks after 1 Dec
- D25 low reliability_risk: POSTHOG_HOST means the ingest host in the app and the API host in setup/digest
- D26 low privacy_risk: Account UUIDs and personal e-mail handle fragments committed in analytics files
- D27 low semantics: First opens include returning users installing on a new device
- D28 low ok: Read-only modes, mark-internal safety and scorecard maturity are sound

# live  (events=275, findings=22)

- LIVE-01 high coverage_gap: Purchases never reach PostHog: subscription_started 0 in 90d while DB shows 4 new payers
- LIVE-02 medium semantics: Pre-10-Oct server subscription events lack environment/source and include promotional grants; cancellation missing
- LIVE-03 high coverage_gap: No OS, device model or emulator flag on any app event (expo-device not installed)
- LIVE-04 medium coverage_gap: $app_version is the binary, not the JS bundle; OTA reach and new-event coverage cannot be measured
- LIVE-05 medium dashboard_misleading: Dashboard denominators include web Lab visitors and review/pre-launch devices
- LIVE-06 medium reliability_risk: Internal traffic is ~50% of app events; the filter depends on a person flag that misses never-signed-in internal devices
- LIVE-07 medium privacy_risk: goal_reserve_notice sends exact per-day money amounts
- LIVE-08 low privacy_risk: Raw ids in $screen_name / previous_screen from pre-29-Sep JS (stopped on 2.3.1+)
- LIVE-09 medium semantics: transaction_logged mixes scan-import rows (incl. income) with typed logs; currency mixes symbols and ISO codes
- LIVE-10 low duplicate: Apparent transaction_logged duplicates are scan bursts, not double fires
- LIVE-11 medium coverage_gap: PostHog sees about half of logged-spend rows; goal contributions are stored as type='expense'
- LIVE-12 medium dashboard_misleading: Most app persons never identify; installs are dominated by anonymous devices
- LIVE-13 low reliability_risk: $autocapture is half of all events, mostly unlabelled, and bypasses person-processing flags
- LIVE-14 medium coverage_gap: Attribution and deep-link events give no usable signal yet
- LIVE-15 medium coverage_gap: notification_opened: kind/touch_key often unknown, Android has no push tokens, no send baseline
- LIVE-16 low duplicate: sign_up historically double-fired for email sign-ups
- LIVE-17 low reliability_risk: Late-arriving events: p50 ~5 s but a multi-day tail on lifecycle and screens
- LIVE-18 low coverage_gap: paywall_viewed lacks trigger on most views; no purchase intent event
- LIVE-19 low dashboard_misleading: High-frequency low-signal events dominated by internal devices
- LIVE-20 low naming: Lifecycle events are 'Application …', not $app_*
- LIVE-21 low privacy_risk: PostHog GeoIP stores city, postal code and lat/long on every app event
- LIVE-22 low ok: Clean signals: web Lab lag, server-event dedupe, quick-expense counting, no money text in autocapture