# Growth and money instrumentation: notifications, acquisition, referral, paywall and purchases

Audit date: 2026-10-11. Code read only from `the behaviour-intel worktree`
(clean worktree, origin/main f1dcad5b). All paths below are relative to the repo root. Read-only: nothing in the
repo was edited, and PostHog, Supabase and RevenueCat were not queried or changed.

Labels used:
- **VERIFIED**: read in code at the cited line.
- **INFERRED**: follows from code plus SDK or platform behaviour, but was not observed in data.
- **LEAD**: a claim from the stale 2026-10-09 audit (`STASH_AI-main/docs/audits/full-system-audit-2026-10-09/REPORT.md`) or from memory. It has not been re-checked against live data.

Three different situations are kept apart throughout:
- **missing data**: the event or field exists, but values are absent or null.
- **no observed use**: the code exists, but data does not show anyone using it. This needs a data pull, which was not done here.
- **feature unavailable**: the code path cannot fire at all.

---

## 0. Plumbing

| Topic | Evidence | Status |
|---|---|---|
| All client events go through `track()`, which calls `posthog.capture(event, {...props, ...featureProps(event)})` and swallows errors | lib/analytics.ts:120-129 | VERIFIED |
| Client options: `flushAt` 20, `flushInterval` 10s, `maxQueueSize` 1000. `captureAppLifecycleEvents` is not set, so the SDK default applies | lib/posthog.ts:20-33 | VERIFIED |
| SDK default for `captureAppLifecycleEvents` is **true**. It emits `Application Installed`, `Application Updated`, `Application Opened` (with the `url` of the launch link), `Application Became Active` and `Application Backgrounded` | node_modules/posthog-react-native/dist/posthog-rn.d.ts:22-28; posthog-rn.js (`captureAppLifecycleEvents`: Installed fires when no stored previous build exists) | VERIFIED (SDK) |
| `before_send` strips `url`, `$deeplink` and `referring_application` from `Application *` events | lib/posthogAutocapture.ts:22-37; lib/posthog.ts:32 | VERIFIED |
| Touch autocapture is on, sending only `testID` and `ph-label` | lib/posthogAutocapture.ts:5-15; app/_layout.tsx:1390-1393 | VERIFIED |
| Identify uses the Supabase user id only, and is skipped for anonymous sessions. RevenueCat `appUserID` is the same id | context/AuthContext.tsx:261-278; lib/subscription.ts:132,152 | VERIFIED |
| Server-side PostHog capture exists only in `revenuecat-webhook` (plus atlas-checkin, which is out of scope) | `grep posthog.com supabase/functions` returns revenuecat-webhook/index.ts:50 and atlas-checkin | VERIFIED |

Implication (INFERRED): `Application Installed` means "first launch with empty PostHog storage". A reinstall, or a new
device, fires it again. It is not a store install.

---

## 1. Notifications

### 1.1 Permission prompt (requested, granted, denied)

There is no single "permission requested / granted / denied" event. Each surface does something different:

| Surface | OS prompt call | Analytics | Evidence |
|---|---|---|---|
| Dashboard pre-prompt | `requestPermissionsInteractively()` | `notif_preprompt_shown`, `notif_preprompt_action` {action: enable/dismiss}, `notif_permission_result` {status: granted/denied/undetermined, state: none/quiet/full/denied} | app/(tabs)/index.tsx:1405,1419-1424,1443; lib/notificationService.ts:67-79 |
| Split-bill notify row | `requestFullPermission()` | `notif_permission_result` {status: **NotificationPermissionState** (full/none/quiet/denied), source: 'split_bill'} | components/SplitNotifyRow.tsx:62-71 |
| Onboarding reminder step | quiet (provisional) ask, then `requestFullPermission()` | `onboarding_reminder_step` {action: allow/not_now/skipped, state} | components/onboarding/ReminderStep.tsx:80-82,128,141,162-180 |
| Logging reminder editor | `requestFullPermission()` when `opts.prompt` | `logging_reminder_set` {enabled, source, state} | lib/loggingReminder.ts:201,211 |
| Giveaway hub pre-prompt | `requestPermissionsInteractively()` | **none** | app/giveaway/index.tsx:243-266 |
| Profile → Notifications banner | `requestPermissionsInteractively()` | **none** | app/profile/notifications.tsx:263-276 |
| Bill and subscription reminders | `requestFullPermission()` through `requestNotificationPermissions()` | **none** | lib/subscriptionNotifications.ts:34-36; lib/obligationNotifications.ts:163 |
| iOS quiet (provisional) authorisation | `requestQuietPermission()` | **none** (state appears only later, inside onboarding_reminder_step) | lib/notificationPermission.ts:82-92; lib/loggingReminder.ts:401 |

Further points:
- `notif_permission_result.status` uses two different vocabularies for the same property name: dashboard 'granted' versus split 'full'. **VERIFIED** (index.tsx:1424 vs SplitNotifyRow.tsx:65).
- `notif_permission_result` fires even when no OS dialog appeared. If permission was already denied, `requestPermissionsAsync` returns 'denied' without prompting. "Result" therefore does not mean "the user answered a prompt". **INFERRED** (iOS behaviour) plus lib/notificationService.ts:70-74.
- Permission state truth comes from the person property `notification_state` and from `profiles.notification_state`. Both are set by `syncNotificationStateToProfile` on every foreground for real users, but only when the state changed versus a per-user cache and the profile update succeeded. **VERIFIED**: lib/notificationPermission.ts:144-183; context/AuthContext.tsx:571-590.

### 1.2 Token registration
- `registerPushToken` calls `getExpoPushTokenAsync` and upserts into `push_tokens` (user_id, token, platform, updated_at). It retries once, then fires `push_token_register_failed` {reason: raw error message}. **No success event.** **VERIFIED**: lib/notificationService.ts:139-176.
- It is called from AuthContext (cold start), a foreground refresh with a 6h throttle, the dashboard, giveaway, profile, split row and onboarding (context/AuthContext.tsx:279,587; lib/notificationService.ts:208-222; others listed in grep).
- **Android FCM is not configured.** There is no `googleServicesFile` in app.json or app.config.js, and no google-services.json in the repo. **VERIFIED** (absence). On Android, Expo push tokens need FCM credentials, so `getExpoPushTokenAsync` most likely throws on Android and every Android user ends up with no token and a `push_token_register_failed` event. **INFERRED.** The stale audit reported tokens on iOS only, none on Android, and 88 failures from 6 people. **LEAD**, consistent with this.

### 1.3 Received and opened handlers
- Foreground presentation handler only: app/_layout.tsx:123-133. There is **no `addNotificationReceivedListener`** anywhere (grep returns nothing). **VERIFIED.** Delivery or receipt is never measured on the client.
- Tap handling: cold start via `getLastNotificationResponseAsync`, warm taps via `addNotificationResponseReceivedListener`, both feeding one `createResponseHandler` with a once-gate (app/_layout.tsx:931-963; lib/notificationTap.ts:215-375).
- `notification_opened` {action, kind, cold_start, destination, touch_key} fires after routing is decided (lib/notificationTap.ts:261-340; app/_layout.tsx:923).
  - `destination` is the **intended** target, not "the screen was reached". For every typed server push other than lifecycle, `handleTypedNotificationTap` returns void, so `destination` is the literal 'typed' (lib/notificationTap.ts:320-335; app/_layout.tsx:314-533). **VERIFIED.**
  - Taps that are dropped send nothing: another account's reminder (notificationTap.ts:268-269), a server push once auth settles signed out (350-352, 369), and held taps older than 30 minutes (367). **VERIFIED.**
- **Pushes with no client route** (a tap opens the app and lands nowhere specific): `referral_reward`, `runway_daily`, `merchant_nudge`, `payday_autosave`, `challenge_invite`, `challenge_self_report`, `shared_goal_contribution`, `summer_week_close`, `goal_payout*`, `large_transaction` and `promo_all_pro_aug2026`. None has a branch in `handleTypedNotificationTap` (`goal_payout` and `large_transaction` appear only in the type union, app/_layout.tsx:168-170). **VERIFIED.**
- The **local trial-ending reminder** sends `data: {action:'upgrade'}` (lib/notificationService.ts:902). `decideNotificationRoute` has no 'upgrade' case and returns 'none' (lib/notificationTap.ts:106-121). The tap routes nowhere and is tracked as destination 'none' and touch_key 'unknown'. **VERIFIED.**
- Local subscription and trial reminders send `{subscriptionId, merchant, amount[, kind]}` with no action or type (lib/subscriptionNotifications.ts:144,164,244,263). They are routed as 'typed', `isNotificationData` rejects them, and the result is destination 'typed' with no route. These taps are also classed as "server push" for the signed-out drop rule. **VERIFIED.**
- **Duplicate on lifecycle and adhoc pushes:** `lifecycle_push_tapped` {touch: raw `data.touch`} fires at app/_layout.tsx:452, and `notification_opened` fires for the same tap. Their keys differ: the raw touch (for example `adhoc_push:no_log:2026-10`) versus the canonical touch_key (`adhoc_push:no_log`). `kind` is `lifecycle:<raw touch>` clipped to 40 characters (lib/notificationTap.ts:155). **VERIFIED.**

### 1.4 touch_key handling
- The allowlist is lib/attributionKeys.ts:22-147: `canonicalTouchKey` keeps `<family>` or `<family>:<known campaign>` and returns null otherwise. `cleanAttributionKey` maps null to 'other' (lib/deepLinkAttribution.ts:58-62). `notificationTouchKey` checks `touch_key`, then `touch`, `type`, `kind`, else 'unknown' (lib/notificationTap.ts:133-138). Recipient ids are never shipped. **VERIFIED** (privacy OK).
- Server senders that set `touch_key`: lifecycle-push (index.ts:356), adhoc-push (index.ts:152-157) and notify-friend-request-reminder. All other `sendPushAndReconcile` senders rely on the `data.type` fallback. **VERIFIED** (grep counts).

### 1.5 Server senders and send records
- Shared sender: supabase/functions/_shared/expoPush.ts.
  - Ticket 'ok' means Expo accepted the message. A 200 response with an unparseable body counts every message as ok (expoPush.ts:100-107).
  - DeviceNotRegistered tokens are pruned (130-137). Ok tickets go into `push_tickets` {ticket_id, token, source_fn}, with **no user_id and no touch_key** (153-159; migrations/20260721100000_push_tickets.sql:11-17).
  - The receipt sweep runs only from the hourly lifecycle-push cron. It prunes only DeviceNotRegistered and then **deletes** resolved rows (168-229). **No delivery or receipt outcome is retained.** **VERIFIED.**
- `lifecycle_messages` {user_id, touch_key, channel, sent_at, email_class, provider_message_id, opened_at, clicked_at} (migrations/20260615000000_lifecycle_push.sql:34-41; 20260923100400:62-65).
  - **lifecycle-push** claims before sending and keeps the claim if at least one ticket was accepted (lifecycle-push/index.ts:338-374). The push row therefore means "Expo accepted at least one ticket", not "delivered".
  - **adhoc-push** claims each user, then releases **all** claims only on total failure (adhoc-push/index.ts:136-166). With partial failures, users whose tickets all errored keep a "sent" row. **VERIFIED.**
- notify-* senders write no shared send log. Some keep per-feature dedupe tables (app_update_nudge_log, merchant_nudge_log, notified_card_payments, notified_transactions, promo_announce_log, runway_daily_push_log, split_reminder_log). **VERIFIED** (grep).
- Provider acceptance versus delivery: **not distinguished anywhere**. The only proxy is Expo ticket ok. APNs/FCM receipts are not stored, and device delivery is unknowable without a received listener.

### 1.6 Email
- `withEmailAttribution` adds `utm_source=email`, `utm_medium=email` and `utm_campaign=<canonical touch>` only to stashai.co.uk links (_shared/emailPolicy.ts:240-299; _shared/email.ts:287-289). Lifecycle builds `utm_source=lifecycle` (lifecycle-push/index.ts:56-64).
- **These utm links cannot open the app with the utm attached** (VERIFIED):
  - The iOS AASA claims only /join, /add-friend, /reset-password and /audit/* (marketing-site/.well-known/apple-app-site-association).
  - Android intent filters claim only /join, /add-friend and /reset-password (app.json:179-245).
  - `marketing-site/log-today.html:147,167` opens `stashai://log-today` **without** the utm.
  - Email CTAs default to the site home (lifecycleTouches.ts:244-266).
  - Result: `deep_link_opened` with `utm_source` email or lifecycle is effectively a feature that cannot fire. The repo's own docs/metrics/attribution-findings-2026-10.md §3 agrees.
- resend-webhook stamps `opened_at` and `clicked_at` on email.opened and email.clicked, and suppresses on hard bounce or complaint. It **ignores email.delivered**, and nothing is sent to PostHog (resend-webhook/index.ts:131-160,182-188; _shared/emailEngagement.ts:13-16). Email delivery therefore has no record. Opens and clicks depend on the Resend dashboard webhook and tracking settings. The stale audit reported 0 of 1,176 rows stamped and webhook invocations at 0. **LEAD.**

---

## 2. Acquisition and deep links

- Install record (lib/installAttribution.ts, lib/installAttributionCapture.ts):
  - One device record in AsyncStorage `attribution:v1`. On the first launch after the splash, a baseline `UNKNOWN_TOUCH` is committed when no record exists (installAttributionCapture.ts:201-216; app/_layout.tsx:704-709).
  - **Every commit, including the 'unknown' baseline, fires `attribution_recorded` and `$set`s person properties** `acquisition_source`, `_medium`, `_campaign`, `_method`, `_confidence`, plus `acquisition_ref` for creator codes (installAttributionCapture.ts:104-143). **VERIFIED.**
- What 'unknown' looks like: `{source:'unknown', medium:null, campaign:null, method:'unknown', confidence:'unknown'}` (installAttribution.ts:83-89).
  - profiles: `acquisition_* = 'unknown'` means capture ran and saw nothing. `NULL` means the account predates capture (migration 20261010152745 header).
  - analytics.account_labels.source_effective `coalesce(p.acquisition_source,'unknown')` folds NULL into 'unknown'. `attribution_origin` still separates them ('none' versus 'recorded') (migration 20261010152821:116-139). **VERIFIED.**
- Merge rule: **strongest evidence wins, ties keep the first** (installAttribution.ts:212-243). This is neither pure first-touch nor last-touch. Deep links count as acquisition only within 7 days of the install time (`acquisitionOnly`, 156-158; installAttribution.ts:67-68,245-250). Engagement sources (email, push, lifecycle) never count (64-65,171-185). Codes and web handoff have **no window**: a long-standing user who later redeems a creator code or opens a money-check link gets a high-confidence acquisition record (installAttributionCapture.ts:163-165; app/_layout.tsx:1281; lib/referral.ts:369,385; components/CreatorPromoCard.tsx:100). `capture_lag_days` flags this, but the person property and `profiles.acquisition_*` do not carry it. **VERIFIED.**
- Android Play Install Referrer is read once per install with a 5s timeout. A timeout is retried and an empty result is stored (installAttributionCapture.ts:176-193). `google-play` with `organic` gives low confidence (installAttribution.ts:149-165). iOS App Store campaign links are invisible to the app, so most iOS installs stay 'unknown' by design (installAttribution.ts:7-18). **VERIFIED.**
- `record_acquisition` RPC: SECURITY DEFINER, own row only, refuses anonymous callers, validates input shape, replaces only on a strictly higher rank (migration 20261010152745:96-188). The client syncs once per (user, record content) (installAttributionCapture.ts:224-249). **VERIFIED.**
- The device record is never cleared on sign-out. A second account on the same device inherits the device's source (no reset call; grep shows only the capture module touches the keys). **VERIFIED.**
- Person-property regression risk: a reinstall or a second device writes a new 'unknown' baseline and `$set`s `acquisition_source='unknown'`, which can overwrite a stronger value on the merged person. The profile keeps the stronger value through its rank check. **INFERRED** (depends on PostHog merge and $set ordering).
- `deep_link_opened` {path (normalised), utm_source/medium (allowlisted), utm_campaign, touch_key} fires for links carrying utm or touch_key, deduped within 5s (app/_layout.tsx:1211-1232; lib/deepLinkAttribution.ts:93-155). No current link that opens the app carries a utm (see 1.6; invite and referral links carry `?ref=`, `join.html` and `invite-friend.html` add no utm). It is near zero by construction.
- `app/+native-intent.ts` only rewrites the reset-password and confirm-email fragments and `/audit/<code>` to `/web-audit/<code>`. It has no analytics (app/+native-intent.ts:39-79).
- Web money-check handoff fires `web_audit_handoff` {stage, via} at app/_layout.tsx:1277; lib/webAudit.ts:576,610; PlanOnboardingFlow.tsx:609,677,687; SavePlanScreen.tsx:215.

---

## 3. Referral

- Capture:
  - A deep link stores `?ref` from add-friend links at the root without firing any event (app/_layout.tsx:1295-1300). The add-friend screen fires `referral_link_opened {via:'add_friend_screen'}` on mount (app/add-friend/[username].tsx:51-58). The `'deeplink'` value of `via` has **no call site**.
  - A typed code fires `referral_code_entered {valid, kind:'referral'}` (lib/referral.ts:255-258, called from SavePlanScreen.tsx:232). The 'goal' and 'split' kinds are never sent. **VERIFIED.**
- Redeem (lib/referral.ts:307-394):
  - status 'linked' fires `referral_redeemed {reward_days:0, referrer_rewarded:false, source}` and `recordCodeTouch('referral')`. It means the referee was linked and offered the store trial, not that any reward was given.
  - status 'granted' (legacy) fires `referral_redeemed` with reward_days > 0.
  - Failures fire `referral_redeem_failed {reason}`. The reason is a raw RPC error message (≤80 chars) or a server status.
  - Transient states ('profile_pending', 'verification_required') send nothing. **VERIFIED.**
- Referrer reward: `claim_referrer_reward` is called from the **referee's** device on activation, and `referral_referrer_rewarded {status, reward_days, referral_count}` fires under the **referee's distinct_id** with the referrer's count (lib/referral.ts:404-449). The referrer's own person never gets an event. **VERIFIED.**
- Share: `referral_link_shared {context, has_code}` fires only on `Share.sharedAction` (lib/referral.ts:519-521,570,615). React Native on Android always resolves `sharedAction`, so on Android this counts sheet opens. **INFERRED** (RN behaviour).
- Offer-code trial after referral: `referral_offer_trial_detected` and `free_trial_started {trigger:'referral_offer_code'}` fire when any running TRIAL is seen after returning from the redemption sheet. It is polled 6 times plus a cold-launch recovery (lib/referralOfferRedeem.ts:24-108; components/referral/PendingReferralRedemptionHost.tsx:14-25). A user who already had a trial and cancelled the sheet would re-fire it. **INFERRED.**
- Push to referrer: `notify-referral` sends `data:{type:'referral_reward', referrer_id}` (notify-referral/index.ts:91-99). The client has no route for it (see 1.3).
- Other invites:
  - `goal_invite_shared {invite_code}` sends the **raw goal invite code** and fires on tap, before Share (app/(tabs)/goals/new.tsx:563-569; lib/analytics.ts:371-372). **VERIFIED: privacy issue.**
  - `challenge_invite_shared` (app/challenges/new.tsx:218; components/InviteFriendsToChallengeSheet.tsx:95,112), `compare_invite_tapped` (app/compare.tsx:64) and `giveaway_invite_tapped` (app/(tabs)/index.tsx:1169; app/giveaway/index.tsx:215).
- Server truth: `referral_redemptions` (referee_id PK, referrer_id, redeemed_at, referee_reward_days, referrer_rewarded_at, referrer_reward_days) in migrations/20260917155206:41-48, plus screening columns in 20261008150000:127-128. Nothing from the server goes to PostHog.

---

## 4. Monetisation

### 4.1 Paywall exposure
- One root `ProPaywallModal` is mounted by `ProStatusProvider` (context/ProStatusContext.tsx:55-87), and there are 14 inline mounts (grep).
  - `paywall_viewed {trigger, route, arm, offering, offering_status, has_student_package, default_package}` fires **once, after RevenueCat offerings resolve** (components/ProPaywallModal.tsx:188-205,212-263,266-289).
  - The cleanup `offeringLoadRef.current += 1` (line 288) drops the callback if the paywall closes first, so **fast dismissals and slow networks are never counted as views**. **VERIFIED.**
  - Trial eligibility resolves after the view fires (lines 230-235), so `paywall_viewed` cannot say whether a free trial was offered. **VERIFIED.**
- Experiment arm = `offering.identifier`. `loadOffering` prefers `offerings.all.lifetime` whenever it holds a purchasable Lifetime package, otherwise `offerings.current` (lib/subscription.ts:524-536). If a lifetime offering still exists, the arm is 'lifetime' and the RevenueCat experiment is bypassed. **VERIFIED** (code). Current RevenueCat config is unknown.
- No `paywall_dismissed` event exists. The close tap is autocaptured as ph-label `paywall.close` (ProPaywallModal.tsx:582).
- Gates:
  - `pro_gate_viewed {gated_feature}` fires from ProGate (components/ProGate.tsx:57-61). Its fallback is `feature ?? title`, a display string.
  - ProUpsellSheet sends the paywall trigger key (components/ProUpsellSheet.tsx:113-117), and BreakdownLocked sends `'scoreBreakdown'` (components/score/BreakdownLocked.tsx:362-368). These are mixed vocabularies.
  - **The generic 402 handler shows an Alert with no event** and routes to `/upgrade` (hooks/useEdgeFunctionError.ts:79-97; used by cashflow and the split-bill screens). `/upgrade` opens the paywall with trigger `'upgrade'` (app/upgrade.tsx:53), so the gated feature is lost. promo_expiry's fallback and connected-accounts also use `/upgrade` (app/_layout.tsx:467; app/connected-accounts.tsx:399). **VERIFIED.**
  - Quota gates: `atlas_limit_reached` (app/assistant/[id].tsx:2253,3545,3926), `solon_call_blocked` (app/_layout.tsx:272,280; app/(tabs)/index.tsx:2409) and `complaint_paywall_hit` (app/complaints/new.tsx:175).

### 4.2 Client purchase flow (react-native-purchases)
- `purchasePackage` / `purchaseSubscriptionOption` return {success, isPro, userCancelled, error, isTrial, isPaidIntro, trialEndsAt} (lib/subscription.ts:607-657).
- Paywall success (isPro) fires `subscription_started {product_id, arm, offering, trigger, trial_length, plan, paid_intro}`, plus `free_trial_started` when it is a trial, plus `pro_welcome_shown` (ProPaywallModal.tsx:413-450). No price is sent.
- Paywall **cancel** returns silently (line 414). **Failure** shows an Alert only (453). **Pending** (success but not Pro) does nothing. Thrown errors show an Alert only (455-456). Intent exists only as the autocaptured `paywall.purchase` tap (line 806). **VERIFIED.**
- The onboarding OfferStep does track `viewed`, `start_tapped`, `purchased`, `cancelled`, `failed {reason: raw store error}` and `skipped`, and it also fires `subscription_started` and `free_trial_started` (components/onboarding/OfferStep.tsx:115-200). It does **not** fire `paywall_viewed`.
- Restore: `purchases_restored {surface, result}` fires from the paywall (471,486), /upgrade (app/upgrade.tsx:63) and customer center (app/customer-center.tsx:274,295). 'restored' only means "Pro after restore", which can be true for someone who was already Pro.
- `addCustomerInfoUpdateListener` only syncs to Supabase, with no analytics (lib/subscription.ts:157-159).
- `subscriptionCancelled()` client helper (lib/analytics.ts:735) has **no call site**. Its name collides with the server event.
- Paths with no client purchase event:
  - Promo code (STAYWITHSTASH) via App Store sends `promo_offer_redeem_tapped` then `promo_offer_returned {entitled}`. `entitled` can be true for a user who was already Pro (lib/promoOffer.ts:108-158).
  - Creator codes (lib/creatorPromo.ts) and referral offer codes (free_trial_started only).
- Trial vs direct vs promo:
  - Client: `trial_length` is non-null for a trial and `paid_intro` is true for the £3.99 intro.
  - Server: `period_type` (TRIAL / INTRO / NORMAL).
  - Free or promo Pro (server-granted windows: referral, all-Pro promo, win-back, creator gift days, retention, points, family) produces **no PostHog event and no person property**. The client knows `source:'revenuecat'|'profile'` (lib/subscription.ts:437-460) but never sends it. **VERIFIED.**

### 4.3 Server truth
- revenuecat-webhook (supabase/functions/revenuecat-webhook/index.ts):
  - Bearer auth fails closed (386-399). `claim_revenuecat_webhook_event` gives exactly-once side effects (349-371,420-431).
  - Entitlement is re-read from RevenueCat on every state event (204-230,432-466).
  - `fireSubscriptionAnalytics` posts to `https://eu.posthog.com/capture/` with distinct_id = app_user_id (the Supabase uuid). Non-uuid ids are skipped (240-245,443-447,465).
- Event map (_shared/revenueCatAnalytics.ts:87-121):
  - INITIAL_PURCHASE / NON_RENEWING_PURCHASE → `trial_started` (for a TRIAL) + `subscription_started`
  - RENEWAL → `subscription_renewed` (+ `trial_converted`)
  - CANCELLATION → `subscription_cancelled`, or `subscription_refunded` when CUSTOMER_SUPPORT
  - EXPIRATION → `subscription_expired`
  - BILLING_ISSUE → `subscription_billing_issue`
  - PRODUCT_CHANGE → `subscription_product_changed`
  - **Not mapped:** UNCANCELLATION, SUBSCRIPTION_EXTENDED, TEMPORARY_ENTITLEMENT_GRANT, TRANSFER, SUBSCRIPTION_PAUSED. **VERIFIED.**
- Properties: source='revenuecat_webhook', rc_event_type, environment, rc_event_id, product_id, plan, new_product_id, store, period_type, price+currency (a deliberate exception to the no-price rule), is_trial_conversion, cancel_reason, expiration_reason (46-73).
  - **Missing:** presented_offering_id (experiment arm), offer_code, and a creator-gift flag.
  - Sandbox events **are** sent, tagged only `environment:'sandbox'`. **VERIFIED.**
- Dedupe: deterministic uuid `${event_id}:${name}:${distinct_id}` plus the store event timestamp (129-166). PostHog collapses same-uuid rows at merge time; this is eventual, not at ingest. **INFERRED.** The ledger also blocks replays, except when it degrades to 'untracked' (361-369).
- A creator **gift** (an offer code that is "not a purchase") still emits `subscription_started` (and `trial_started`): analytics fire regardless of `creatorGiftConfirmed` (index.ts:452-465). **VERIFIED.**
- Ledger `revenuecat_webhook_events` stores event_id, type, user_id, app_user_id_kind, product, store, environment, period_type, price, currency, event_at, received_at, attempts and processed_at (migrations/20261010152555_billing_truth.sql:39-62). It has no cancel_reason, is_trial_conversion, offering or offer_code.
- `store_subscription_evidence` holds **one row per user**: the current snapshot (period_type trial/intro/normal, paid, active_until), not a history (migrations/20261008150000:111-121).
- `sync-entitlement` re-verifies with RevenueCat, may backfill `is_pro`, and logs only (sync-entitlement/index.ts:49-68). It emits no analytics.

### 4.4 Duplicate client and server events
- `subscription_started` fires on the client (ProPaywallModal.tsx:422; OfferStep.tsx:158) **and** on the server (revenueCatAnalytics.ts:96 via index.ts:465). They share a distinct_id and the only difference is `source`, which is absent on client events. **VERIFIED.**
- `free_trial_started` (client) and `trial_started` (server) are the same fact under different names.
- One paywall trial start produces: client subscription_started, client free_trial_started, server trial_started, server subscription_started, pro_welcome_shown, plus onboarding_offer 'purchased' if it came from onboarding.
- Dashboards defined in the repo count `subscription_started` without filtering on `source`, and they treat it as "paid" (scripts/posthog/setup.mjs:443-446 Monetisation funnel; 552-557 by trigger; 560-570 "Paid conversions by product"; 580-588 promo-expiry funnel; scripts/posthog/lib.cjs:283-290 sellFunnel 'paid'). The funnels require `free_trial_started` before `subscription_started`, so direct (no-trial) purchases never complete the funnel. On the client, trial users complete it at the moment the trial starts. **VERIFIED.**

---

## 5. Stale-audit leads (to re-check against live data, not facts)
- "PostHog subscription_started last fired 29 Jun while the DB shows payers 9 Sep and 3 Oct" (REPORT.md:66,177). This is consistent with code paths that emit no client event (offer codes, promo code) and with server capture being added later. Re-check after the webhook deploy.
- "Push tokens all iOS, none Android; 88 push_token_register_failed from 6 people" (REPORT.md:707). Consistent with the missing FCM config.
- "Email opens/clicks: 0 of 1,176; resend-webhook invoked 0 times" (REPORT.md:176,701,791).
- "sync-entitlement calls fell 134 → 4/day after the 8 Oct redeploy" (REPORT.md:773).
- "0 of 441 install/sign-up events carry a source" (REPORT.md:252). Expected for iOS until the new attribution code ships. Which bundle carries `attribution_recorded` is unverified.
- "Paywall A/B has 12 exposed, 1 in the second arm" (REPORT.md:66). `paywall_viewed` under-counts exposure (4.1), so this number is a floor.
