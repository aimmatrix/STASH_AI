# Identity, consent, privacy and other vendors (behaviour-intel audit)

Code read from `the behaviour-intel worktree` at `f1dcad5b` (origin/main, clean).
SDK read from `node_modules` (symlink to `../STASH_AI-atlas-memory-v2/node_modules`): posthog-react-native 4.41.1, @posthog/core 1.25.2 (source in `node_modules/@posthog/core/src`).
Read-only. No PostHog/Sentry/Supabase live query was made in this pass, so every "observed use" number below is a lead from the dated 9-10 Oct audit (`STASH_AI-main/docs/audits/full-system-audit-2026-10-09/REPORT.md`), not re-verified.

Legend: **[V]** verified in code, **[I]** inferred (reasoned, not executed or not observed live), **[L]** lead from the earlier audit, unverified.
Kept separate: *missing data* (event exists but data is absent or wrong), *no observed use* (event fires correctly, nobody uses the feature), *feature unavailable* (no code path exists).

---

## 1. Identity lifecycle (PostHog)

### 1.1 Client setup
- [V] One shared client, `new PostHog(token, { host, disabled: !token, flushAt 20, ... before_send: scrubLifecycleUrls })` — `lib/posthog.ts:20-33`. No `personProfiles`, no `defaultOptIn`, no `enableSessionReplay`, no `errorTracking`, no `captureAppLifecycleEvents:false` option.
  - Defaults that therefore apply [V in SDK source]: `personProfiles = 'identified_only'` (`@posthog/core/src/posthog-core.ts:85`); lifecycle events on (`Application Installed/Updated/Opened/Became Active/Backgrounded`); session replay off; PostHog error autocapture off (`posthog-react-native/dist/error-tracking/index.js` `resolveAutocaptureOptions` default false); persistence = file via expo-file-system (`.posthog-rn.json` in documents), **not** AsyncStorage (`posthog-react-native/dist/native-deps.js buildOptimisticAsyncStorage`; `expo-file-system` is in `package.json:52`).
- [V] Init failure → no-op client (`lib/posthog.ts:36-65`). `optIn`/`optOut` exist only on the no-op stub (`lib/posthog.ts:52-53`); the real client's opt-out is never called anywhere (grep `optOut|optIn|opt_out|analytics_enabled` in app/components/hooks/lib/context finds only merchant-nudge opt-outs).
- [V] `PostHogProvider client={posthog} autocapture={POSTHOG_AUTOCAPTURE_OPTIONS}` — `app/_layout.tsx:1390-1393`; options `captureScreens:false, captureTouches:true, propsToCapture:['testID','ph-label'], ignoreLabels:['PostHogProvider']` — `lib/posthogAutocapture.ts:5-15`. SDK confirms only listed props are copied (no `children` text, no `accessibilityLabel`) — `posthog-react-native/dist/autocapture.js` propsToCapture filter.
- [V] `registerDeviceMarket()` runs at module load of the root layout (`app/_layout.tsx:1129`) and after every reset (`context/AuthContext.tsx:473`); it is the only `posthog.register` call (`lib/analyticsTraits.ts:115-125`).
- [V] No PostHog feature flags are read anywhere (no `getFeatureFlag/isFeatureEnabled/useFeatureFlag` outside the stub). `alias()` and `group()` are never called.

### 1.2 identify
- [V] `warmAuthenticatedServices` → `posthog.identify(authUser.id, { $set_once: { first_seen_at: authUser.created_at } })` — `context/AuthContext.tsx:261-277`. Skipped for `is_anonymous === true` (`:268`).
- [V] It runs from `applySession` for **every** auth event that carries a user (`:341`): cold-start session restore, `SIGNED_IN`, `TOKEN_REFRESHED` (hourly), `USER_UPDATED`. There is no identity check before calling it.
- [V in SDK] Same-id re-identify is cheap: core `identify()` only sends `$identify` when the distinct id changes; otherwise it becomes `setPersonProperties({}, {first_seen_at})`, deduped by an in-memory hash (`posthog-core.ts:307-358`, `:1372-1406`). Net effect [I]: one extra `$set` event per app launch per signed-in user, plus a feature-flag reload request each time (`setPersonPropertiesForFlags` → `reloadFeatureFlags`), even though no flags are used.
- [V] Second identify path: `setIncomeModeProperty` → `identifyUser(user.id, {income_mode})` with `$set_once: { first_seen_at: new Date() }` — `lib/analytics.ts:65-94`, called from `hooks/useIncomeMode.ts:152` and `:250`; anonymous users skipped (`lib/analytics.ts:88`); stale reads guarded by `readSeq` bumped on sign-out (`hooks/useIncomeMode.ts:102-105`).
  - [V] `first_seen_at` therefore has two meanings: account `created_at` (AuthContext) vs "now" (identifyUser). `$set_once` means whichever lands first wins; AuthContext normally lands first. Naming issue: it is "account created at", not "first seen".
- [V] distinct_id = raw Supabase auth uuid. Server-side captures use the same id (`supabase/functions/revenuecat-webhook/index.ts:241` with `app_user_id`, non-uuid ids skipped `:411-446`; `supabase/functions/atlas-checkin/index.ts:726`). So client and server events join on one person.
  - [V] `LEGAL_SUBPROCESSORS.md:24` says PostHog receives a "Hashed user ID". The code sends the raw uuid. Doc is wrong.

### 1.3 Anonymous sessions
- [V] The onboarding spend scan signs in anonymously: `lib/plan/statementScan.ts:69`. Anonymous Supabase sessions are never identified (`context/AuthContext.tsx:268`), never get push tokens / RevenueCat / last-active (`:262-283`, `:574-575`).
- [V] Signing out of an anonymous session keeps the PostHog device id so pre-sign-up events merge on the later identify (`context/AuthContext.tsx:462-474`, test `__tests__/authContextTokenRefresh.test.tsx:419`). An anonymous session upgraded in place is identified on its next `USER_UPDATED`/`SIGNED_IN` (test `:465`).
- [V in SDK] With `identified_only`, anonymous events are person-less **until something calls `setPersonProperties`**, which permanently sets `EnablePersonProcessing=true` for that device id (`posthog-core.ts:1303-1312`, `:1384`).
- [V] `lib/installAttributionCapture.ts:129-137` calls `setPersonProps(acquisition_*)` on the first launch of every install (via `initInstallAttribution` committing `UNKNOWN_TOUCH`, `:189-205`), before any sign-in. [I] So effectively every install becomes a PostHog person even if it never signs up; "persons" ≠ accounts. [L] Earlier audit: 371 real app persons = 264 identified + 107 anonymous (`REPORT.md:167`) — consistent with this.

### 1.4 Sign-out / reset
- [V] `posthog.reset()` only in the `SIGNED_OUT` handler, only when the session being left was not anonymous — `context/AuthContext.tsx:459-474`. RN `reset()` keeps `InstalledAppBuild/InstalledAppVersion/DeviceId` (`posthog-react-native/dist/posthog-rn.js` `reset`), so no fake "Application Installed" after sign-out [V].
- [V] Core `reset()` clears every other persisted key (`posthog-core.ts:159-176`), including any future `OptedOut` flag — an opt-out added later must be re-applied after reset [I].
- [V] **Two sign-out paths:**
  1. `AuthContext.signOut()` — fires `Analytics.signOut()` (`context/AuthContext.tsx:740-764`), logs out RevenueCat, cancels notifications. Only consumer: `components/UsernameGateHost.tsx:82,94`.
  2. Profile "Sign out" button → `_doSignOut` — `app/(tabs)/profile.tsx:418-433`: `resetProSyncState(); AsyncStorage.clear(); supabase.auth.signOut()`. **No `sign_out` event, no RevenueCat logOut, no notification cancel.** This is the path almost every user takes.
- [V] `AsyncStorage.clear()` (profile sign-out `:423`, account deletion `:512`) wipes the per-install analytics guards `analytics:activated_v1` (`lib/activationFlag.ts:10`), `analytics:signup_v1` (`lib/analytics.ts:1271`) and the attribution record `attribution:v1`, `attribution:referrer_read_v1`, `attribution:synced_v1` (`lib/installAttributionCapture.ts:39-43`). PostHog's own file storage is untouched.
  - [I] Consequences: `activated` fires again for the same person after a sign-out/sign-in (`lib/analytics.ts:1247-1267`); next launch re-records attribution as `unknown` (or re-reads the Play referrer with a large `capture_lag_days`) and `$set`s `acquisition_source/medium/campaign` on the new anonymous person, which merges into whoever signs in next.
  - [V] A server-side sign-out (expired/revoked session) does not clear AsyncStorage, so a second account on that device never fires `activated` (flag is per install, not per account) and inherits the device's attribution record via `syncAttributionToProfile` (`lib/installAttributionCapture.ts:213-240`).

### 1.5 Account switch without sign-out
- [V] AuthContext tolerates a different user arriving with no `SIGNED_OUT` in between (`__tests__/authContextTokenRefresh.test.tsx:488`), but PostHog is not reset in that case; core `identify(B)` stores A as the "anonymous" id and sends `$identify` with `$anon_distinct_id = A` (`posthog-core.ts:336-345`). [I] PostHog's server refuses to merge an already-identified person, so A and B are not merged, but any events in the gap and super properties carry over. Rare path (deep-link session swap). Low.

### 1.6 sign_up / sign_in correctness
- [V] `sign_up` is captured only by `markSignUpOnce` (`lib/analytics.ts:1281-1298`), once per install (AsyncStorage flag). Callers:
  - `app/(auth)/signup.tsx:84` — the standalone email screen, which is now deep-link-only (`app/(auth)/login.tsx:161`; nothing in app/components/lib navigates to `/signup`).
  - `trackSignUpIfNew` on `SIGNED_IN` (`context/AuthContext.tsx:526-527`) — fires only if `last_sign_in_at` is within 60 s of `created_at` (`lib/analytics.ts:1309-1322`).
- [V] The live onboarding sign-up (`app/(auth)/onboarding.tsx:49` → `PlanOnboardingFlow` → `components/onboarding/plan/screens/SavePlanScreen.tsx:268-290`) calls `signUp(email)` and fires only `signup_method_selected`; it never calls `markSignUpOnce`. Email confirmation is required (comment `:281-283`), so the first `SIGNED_IN` is normally minutes after `created_at` → `trackSignUpIfNew` returns early.
  - **[V] → missing data:** email sign-ups from the main flow almost never produce `sign_up`. OAuth (Apple/Google) sign-ups do. Any install→sign_up funnel undercounts email sign-ups (~24% of accounts per `[L] REPORT.md:45`: 64 email of 268).
- [V] `Analytics.signUp` (`lib/analytics.ts:208`) and `Analytics.activated` (`:288`) builders are unused; the real `sign_up`/`activated` go through raw `posthog.capture` with `$set_once` (`:1253-1260`, `:1287-1291`).
- [V] `sign_in` fires after a successful email/Google/Apple sign-in (`context/AuthContext.tsx:628, 702, 728`). It is after identify (applySession runs synchronously inside supabase-js' awaited `_notifyAllSubscribers`, and `warmAuthenticatedServices` is called before the first `await` in `applySession`). A new OAuth user gets both `sign_up` and `sign_in`. A confirm-email deep-link session gets neither.

### 1.7 Person properties (complete list found)
| Property | Set by | Kind |
|---|---|---|
| `first_seen_at` | `context/AuthContext.tsx:271-273` (account created_at), `lib/analytics.ts:71` (now) | set_once |
| `income_mode` | `lib/analytics.ts:90` via `hooks/useIncomeMode.ts:152,250` | set |
| `market`, `is_internal` | `lib/analyticsTraits.ts:96-99` (once per launch per real user, `app/_layout.tsx:749-765`; guarded against sign-out mid-read `:50-57`, `:90`) | set |
| `market_device` (super prop, not person) | `lib/analyticsTraits.ts:115-125` | register |
| `acquisition_source/medium/campaign/method/confidence`, `acquisition_ref` (creator code) | `lib/installAttributionCapture.ts:129-137` | set (anonymous too) |
| `notification_state` | `lib/notificationPermission.ts:179` | set |
| `activated_at`, `activation_action` | `lib/analytics.ts:1255-1258` | set_once |
| `signed_up_at`, `signup_method` | `lib/analytics.ts:1289` | set_once |
- [V] All values are states/enums/timestamps; none is an amount, merchant or email. `lib/analyticsTraits.ts:12` documents that rule and `__tests__/analyticsTraits.test.ts:150` checks it for traits only.
- [V] Not present: Pro/plan status as a person property on the client (server events carry `plan` as an event property only, `supabase/functions/_shared/revenueCatAnalytics.ts:46-73`), onboarding-completed flag, app version cohort. Coverage gap for segmentation, low.

---

## 2. Account deletion
- [V] Flow: `app/(tabs)/profile.tsx:572+` (`handleDeleteAccount`: intent → typed DELETE → exit survey) → `performAccountDeletion` (`:497-560`) → `recordDeleteSurveyOnce` (`:439-447`, fires **before** the server call, so it also fires when deletion then fails) → `invokeAuthedFunction('delete-user')` (`:524`) → local cleanup `AsyncStorage.clear()` + `signOut({scope:'local'})` (`:507-515`) → `SIGNED_OUT` → `posthog.reset()`.
- [V] `supabase/functions/delete-user/index.ts` (storage → `delete_user_account` RPC `:178-186` → admin deleteUser `:196-213`) makes **no** call to PostHog, RevenueCat or Sentry (grep for posthog/revenuecat/sentry in the file: nothing).
  - [V] No PostHog person/event deletion anywhere in `supabase/functions` (only `/capture/` POSTs in revenuecat-webhook and atlas-checkin).
  - [V] No `account_deleted` (server_success) event exists. Only `account_deletion_survey` (intent).
- [V] `lib/exitSurvey.ts:13-17` says deletion survey rows are written without a user id so nothing points back to a deleted account, and the Supabase row is anonymous (`:66-80`). But the same call sends `reason` **and the free-text `detail`** to PostHog under the identified distinct id (`:46-59` → `lib/analytics.ts:753-754`). Same for the cancel survey (`lib/analytics.ts:751-752`).
- [V] Policy text: "Upon deletion, your data will be removed from our active systems within 30 days" (`PRIVACY_POLICY.md:195`). PostHog keeps the person, all events and the free-text survey indefinitely (project retention setting not checked).
- [I] RevenueCat customer for the deleted uuid also persists (not analytics, noted for completeness).

---

## 3. Consent, opt-out, ATT
- [V] No user-facing analytics control: no toggle in Profile (`app/(tabs)/profile.tsx` footer has only Privacy policy `:843` and Terms `:847-861` links), none in `app/profile/*` (app-security, notifications, atlas-memory etc.), no analytics/tracking copy in `lib/i18n`. Privacy policy links appear on sign-up surfaces (`app/(auth)/signup.tsx:166`, `components/onboarding/plan/screens/SavePlanScreen.tsx:387`, `SpendTodayScreen.tsx:120`, `components/onboarding/OfferStep.tsx:315`, `components/ProPaywallModal.tsx:839`).
- [V] Analytics starts before any notice: client constructed at module load (`lib/posthog.ts:59-65`), super property registered at module load (`app/_layout.tsx:1129`), lifecycle events on first open.
- [V] Policy basis: "Legitimate Interests — for crash reporting and app improvement" (`PRIVACY_POLICY.md:110`), rights via email only (`:191`). Product analytics is not listed as a purpose in section 2 (`PRIVACY_POLICY.md:93-101`). [I] UK PECR (device storage/access) and the 2025 analytics exemption both expect at least a simple in-product way to object; there is none. Legal review owed, not a legal conclusion.
- [V] ATT: no `requestTrackingPermissionsAsync` call anywhere; `app.config.js:49-51` says the plugin was removed in 2.2.7 and AppsFlyer removed in Oct 2026. But `expo-tracking-transparency ~6.0.8` is still a dependency (`package.json:70`) and is autolinked:
  - iOS module imports `AdSupport` and reads IDFA (`node_modules/expo-tracking-transparency/ios/TrackingTransparencyModule.swift:2,14`).
  - Android module depends on `com.google.android.gms:play-services-ads-identifier:18.0.1` (`node_modules/expo-tracking-transparency/android/build.gradle:18`). [I] That library merges the `com.google.android.gms.permission.AD_ID` permission into the release manifest unless removed; `app.json` `android.blockedPermissions` does not block it (only ACTIVITY_RECOGNITION, WRITE_CALENDAR). Play's Data safety "advertising ID" answer must match. No prebuilt `android/` folder to confirm the merged manifest.
- [V] iOS privacy manifest (`app.json:43-150`) still declares `UserID`, `DeviceID`, `PurchaseHistory`, `ProductInteraction` as `NSPrivacyCollectedDataTypeTracking: true` with purpose `ThirdPartyAdvertising` (`app.json:99-136`), added in commit `59a891ec` explicitly **because of AppsFlyer** (commit message: user id, price and product events "reach AppsFlyer against the IDFA"). AppsFlyer is gone, `NSPrivacyTracking` is `false` (`app.json:44`), there are no tracking domains and no ATT prompt. The manifest (and, per [L] `REPORT.md:994`, the App Store "Data used to track you" label) contradicts `PRIVACY_POLICY.md:207` ("does not run advertising and does not share data with advertising networks"). `NSPrivacyAccessedAPITypes` is empty (`app.json`, printed via python) — not investigated further.

---

## 4. AppsFlyer and other vendors
- [V] AppsFlyer removed from code: no match for `appsflyer|af_subscribe|onelink` in `package.json`, `package-lock.json`, `app.json`, `app.config.js` plugins, `eas.json`, `scripts/`, `lib/` (no `lib/appsflyer*`), `app/`, `components/`, `hooks/`, `context/`. Remnants are comments only: `app.config.js:50-51`, `plugins/withAndroidSecureStoreBackupRules.js:1-75` (still required for SecureStore backup rules per its header), and historical docs.
  - [V] `node_modules/react-native-appsflyer` and `node_modules/@appsflyer-sdk` exist only because node_modules is a symlink to another worktree's older install; EAS builds install from the lockfile, which has no AppsFlyer.
- [V] No other analytics/ads SDK: dependency scan of `package.json` (91 deps) finds only `@sentry/react-native ~7.2.0` (`:33`), `posthog-react-native ^4.41.1` (`:77`), `react-native-purchases(-ui) ^9.15.0` (`:86-87`) and the dead `expo-tracking-transparency`. No Firebase, Meta/Facebook SDK, Branch, Adjust, Mixpanel, Amplitude, Segment, Clarity, OneSignal, Braze, Intercom imports (matches for "facebook"/"amplitude" are UI text only).
- [V] RevenueCat: `Purchases.configure({ appUserID: userId })` (`lib/subscription.ts:153`), `logIn` on switch (`:132`), `enableAdServicesAttributionTokenCollection()` on iOS (`:166-168`, Apple Search Ads attribution, no ATT needed). No subscriber attributes (`setEmail/setAttributes/setPostHogUserId`) are set. `logOutRevenueCat` only on the AuthContext sign-out path (`context/AuthContext.tsx:762`), not on the Profile sign-out path.
- [V] Server-side PostHog: `revenuecat-webhook` sends billing events incl. `price` + `currency` by design (`supabase/functions/_shared/revenueCatAnalytics.ts:6-10`, `:65-66`); `atlas-checkin` sends `checkin_pushed` with `merchant: candidate.merchantKey` (`supabase/functions/atlas-checkin/index.ts:726-730`).
- [V] `subscription_started` is fired twice for one purchase: client (`components/ProPaywallModal.tsx:422`, `components/onboarding/OfferStep.tsx:158` → `lib/analytics.ts:724-734`) and server (`supabase/functions/_shared/revenueCatAnalytics.ts:96`), same distinct id, different uuids. Server events carry `source: 'revenuecat_webhook'` (`:48`); client ones don't carry `source`. Any count not filtered on `source` double counts. (Monetisation scope should confirm dashboards.)

---

## 5. Sentry
- [V] Init in `lib/sentry.ts:215-265`, imported first by `index.js:4`. `enabled: !__DEV__`, `tracesSampleRate: 0`, `sendDefaultPii: false`, `environment` corrected to `simulator` for simulator events (`:81-98`).
- [V] `beforeBreadcrumb` (`:225-237`): drops all `console` breadcrumbs, drops the NetworkContext REST-root probe, redacts `message`, strips query/hash from `data.url`; fails closed (drops) on error.
- [V] `beforeSend` = `sentryBeforeSend` (`:199-213`) → `scrubSentryEvent` (`:102-113`): redacts `message`, exception `value`s, breadcrumb messages/urls (covers native breadcrumbs merged into JS events); deletes request headers/cookies/data/query. On scrubber failure keeps a metadata-only event (`:144-196`).
  - Redactors (`:16-27`): JWTs, Bearer, token-named query/JSON keys, Google/OpenAI-style keys, emails. Not covered: uuids, merchant names, amounts, invite/referral codes inside messages; event `tags`, `extra`, `contexts` are not scrubbed on the normal path.
  - [V] One tag carries raw text: `ai_error_code: msg` (the error message) in `lib/gemini_v2.ts:233-240`. [I] Usually a code like `SERVICE_UNAVAILABLE`; unknown errors pass their message verbatim.
- [V] No `Sentry.setUser` anywhere; `PRIVACY_POLICY.md:173` says no user id is set (true). `LEGAL_SUBPROCESSORS.md:25` says Sentry receives "user ID" (wrong). [V] Consequence: crashes cannot be joined to PostHog persons or to churn (coverage gap for behaviour intelligence).
- [V] No navigation integration (`reactNavigationIntegration`/expo-router) and no `Sentry.wrap` → no JS navigation or touch breadcrumbs. HTTP breadcrumbs keep the path (Supabase table/function names; storage object paths can contain the user uuid) but not the query.
- [V] Only three capture sites: `app/_layout.tsx:566`, `components/ErrorBoundary.tsx:31` (extra `componentStack`), `lib/gemini_v2.ts:233`.
- [V] `verifySentryNow` re-inits Sentry with no scrubbers (`lib/sentryDebug.ts:50-60`) but is only reachable from the `__DEV__` block (`app/(tabs)/profile.tsx:889-897`). The release long-press uses `sendReleaseSentryTest` through the real client (`lib/sentryDebug.ts:107-132`, `app/(tabs)/profile.tsx:850-855`). OK.
- [I] Native (iOS/Android) crash events are sent by the native SDK and do not pass through the JS `beforeSend`; native http breadcrumbs on those events could carry full Supabase REST URLs with query filters. Not verified against the Sentry project.

---

## 6. Risky event properties (user-supplied or financial strings)
Policy in code: "Exact monetary amounts intentionally never leave the device" (`lib/analytics.ts:39-48`); "never an amount, merchant, price or email" (`:96-99`).

### Violations [V]
| Event | Call site | What flows in |
|---|---|---|
| `checkin_opened` | `app/assistant/[id].tsx:3446-3450` (direct `track`) | **raw `merchant`** name of the subscription being checked in on, + `checkin_id`, `cadence` |
| `checkin_pushed` (server) | `supabase/functions/atlas-checkin/index.ts:726-730` | **`merchant: candidate.merchantKey`** |
| `checkin_advised` | `app/assistant/[id].tsx:3258-3263` | **exact `est_monthly_saving`** (money) |
| `goal_reserve_notice` | `app/(tabs)/goals/new.tsx:481-487` → `lib/analytics.ts:362-368` | **exact `reserved_per_day`, `required_per_day`** (money) + exact `days_left` ⇒ goal target ≈ required × days |
| `selfclaim_finalized` | `app/split-bill/[id].tsx:746` | **exact `unclaimed`, `unclaimed_total`** (money, `lib/splitBill.ts:485-493`) |
| `account_deletion_survey`, `subscription_cancelled_survey` | `lib/exitSurvey.ts:46-59` → `lib/analytics.ts:751-754` | **free-text `detail`** typed by the user |
| `product_discovery_view` | `app/assistant/[id].tsx:2957`, `:2970` → `lib/analytics.ts:1008-1009` | **`query`** = AI-extracted item from the user's "can I afford X" message (`affData.item_query || item_label`) |
| `bnpl_marked` | `components/QuickSubscriptionModal.tsx:229` (TextInput `:429-430`), `components/SubscriptionCarousel.tsx:531` → `lib/analytics.ts:1137-1138` | **free-text `provider`** typed by the user |
| `goal_invite_shared` | `app/(tabs)/goals/new.tsx:565` → `lib/analytics.ts:371-372` | **raw `invite_code`**; `join_shared_goal(p_invite_code)` joins with the code alone (`supabase/migrations/20260416010000_goals_visibility_and_shared_goal_reliability.sql:81`) |

### Raw error strings (low) [V]
- `push_token_register_failed.reason` = `secondErr.message` — `lib/notificationService.ts:170-172`.
- `checkin_error.reason` = `error.message` — `app/assistant/[id].tsx:3277-3281`.
- `referral_redeem_failed.reason` = RPC `error.message.slice(0,80)` — `lib/referral.ts:343` (other branch sends server status enum, `:361`).
- `onboarding_offer.reason` = purchase `result.error` — `components/onboarding/OfferStep.tsx:193`.
- `statement_scan_failed.code` = parsed code/status — `components/BankImportScreen.tsx:1002, 1075` (fine).

### Pseudonymous identifiers (low) [V]
- `friend_request_card_shown/responded.request_id` (`components/dashboard/FriendRequestHomeCard.tsx:123`, `hooks/useFriends.ts:280`); `checkin_*.checkin_id`.
- `scan_subscription_*.merchant_hash` = unsalted djb2 of the normalised merchant (`lib/analytics.ts:1222-1229`); merchant names are low-entropy, so a dictionary reverses it.
- Autocapture `attr__testID` includes record ids and, in the hidden family feature, another user's id: `app/family/index.tsx:808` (`family-add-friend-${f.user_id}`), `components/ActivityModal.tsx:99,128,138` (transaction ids), `app/profile/atlas-memory.tsx:404-455` (memory ids). 60 dynamic testIDs in total. Also fragments element-level tap analysis.
- `creator_code_redeemed.code` and `acquisition_ref` — public creator codes, only after a successful redeem (`components/CreatorPromoCard.tsx:96-100`). OK.

### Checked and OK [V]
- `transaction_logged` / `voice_expense_logged`: `category` + `amount_band` + `currency` symbol (`lib/analytics.ts:294-314`, `lib/afterExpenseLogged.ts:33`, `lib/voiceExpenseEffects.ts:19`, `lib/scanTransactions.ts:500`, `components/QuickExpenseModal.tsx:437,545,635`, `app/assistant/[id].tsx:1841`). [I] `category` comes from the app's category set / scanner taxonomy; no client-side enum guard before `track()`; no user-defined category feature found (grep `custom_categor|createCategory` empty).
- `pot_deposited/withdrawn` drop `pot_name`; `split_claim_made` drops `item`; `subscription_started` drops price; `merchant_nudge_shown` bands saving (all covered by the privacy test).
- `$screen` / `screen_time` / `deep_link_opened.path`: `normalizeScreenPath` (`lib/screenTimer.ts:25-72`) replaces ids, invite codes and handles; route param values never sent, only keys (`lib/analytics.ts:143-160`). `Application *` events lose `url`, `$deeplink`, `referring_application` (`lib/posthogAutocapture.ts:22-37`).
- `paywall_viewed.route` uses a **weaker** normaliser, `routePatternFrom` (uuid/all-digit only) — `components/ProPaywallModal.tsx:84-107`, `:197-199`. [I] If a paywall opens over `/join/<CODE>`, `/add-friend/<handle>` or `/web-audit/<code>`, the code/handle ships. Duplicate of `normalizeScreenPath`; low.
- `notification_opened.destination` values are fixed strings (`lib/notificationTap.ts:280-338`, typed handler returns route kinds `app/_layout.tsx:314-520`); `touch_key` mapped onto a static list (`lib/notificationTap.ts:126-137`).
- `faq_question_opened.question`, `coach_empty_prompt_tapped.chip`, `credit_health_resource_tapped.name`, `debt_resource_tapped.name`: static English source strings.
- Person properties: states only (section 1.7).

---

## 7. `__tests__/analyticsPrivacy.test.ts` — what it guarantees
Guarantees (with `lib/posthog` mocked, so only the wrapper's own logic runs, `:18-28`):
1. `screen()` turns a handle and invite code into `:code`, a uuid into `:id`, drops a query string, keeps a plain route, and never sends param values (only sorted keys) — 3 cases (`:43-69`).
2. `amountBand` bucket boundaries incl. negatives (`:71-86`).
3. Exact output shape (after stripping `feature`/`feature_area`) for 13 builder calls: `transactionLogged`, `potDeposited`, `potWithdrawn`, `goalCreated` ×2, `eventCreated`, `eventCompleted`, `subscriptionStarted` ×2, `merchantNudgeShown`, `savePlanCreated`, `roundupSwept`, `splitClaimMade`, `moneyFormAtlasDeepDive` (`:88-244`).

Does **not** guarantee:
- Anything about the other ~280 events: the ~200 other `Analytics.*` builders (incl. `goalReserveNotice`, `goalInviteShared`, `productDiscoveryView`, `bnplMarked`, both survey builders), the ~55 direct `track()` call sites (incl. `checkin_opened` merchant, `checkin_advised` saving, `selfclaim_finalized` amounts), the two raw `posthog.capture` calls (`activated`, `sign_up`), or server-side captures.
- That call sites pass safe values: `category: 'Food'` is asserted as passed through verbatim, so any string a caller puts in `category` ships.
- New builders: nothing forces a new event into this test (unlike `__tests__/analyticsFeatures.test.ts`, which forces registry coverage).
- There is no generic guard (deny-list of keys such as `merchant|name|title|email|query|detail|note|code|amount|price|balance`, or "no raw number under a money-ish key") over every event.
- The real SDK path: `before_send`, autocapture element props, identify / person properties, reset behaviour (partly covered elsewhere: `__tests__/posthogAutocapture.test.ts`, `__tests__/analyticsTraits.test.ts`, `__tests__/authContextTokenRefresh.test.tsx:391-476`).

---

## 8. Reliability notes
- [V] `scripts/check-env.js:69-83` still lists `POSTHOG_HOST` and `POSTHOG_PROJECT_TOKEN` as "TEMPORARY" optional for native builds (TODO dated 2026-08-10); a build without them ships with analytics silently disabled (`lib/posthog.ts:8-14,23`: only a `__DEV__` warning). The OTA gate does require them (`scripts/ota-release.js:12,26`). [I] If only the host were missing, the SDK default (US cloud) would reject the EU project token: silent loss rather than a residency breach.
- [V] Exit-survey and `account_deletion_survey` fire before the deletion call; a failed deletion still records a churn reason.

## 9. Events in scope (summary)
See the structured return for per-event call sites and timing. Key misfires: `sign_up` (missing for main-flow email), `sign_out` (missing for the Profile button), `activated` (re-fires after sign-out, not per account), `subscription_started` (client + server duplicate).

## 10. Open questions
- PostHog project data retention and whether a person-deletion process exists outside the code (e.g. manual via support email).
- Whether the App Store privacy answers were already changed after AppsFlyer removal (manifest in repo was not).
- Whether the Android release manifest contains `AD_ID` (needs a prebuild or the Play Console's merged manifest).
- Live: how many `account_deletion_survey`/`subscription_cancelled_survey` events carry `detail`, how many `checkin_opened` carry `merchant` — needs an aggregate HogQL count (no content read).
- Who owns the web Lab `lab_*` events in the same PostHog project (`[L] REPORT.md:1348`); its consent handling is outside this repo.
